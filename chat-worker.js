const BASE = self.__EDGE_BASE__ || self.location.href;
const ENGINE_GZ_URL = new URL('./vendor/transformers-4.3.0/transformers.min.js.gz', BASE).href;
const ENGINE_SHA384 = 'qgXJ7dcf8bYoYbel57c9rhOd7qRdLSraaF9XvjXERQll0Pf5e/HV8CDccvn3xgTp';
const ORT_DIR = new URL('./vendor/ort-1.31.0-dev.20260914-8d85527a0/', BASE).href;
let runtime, pipe, model, device, current;

/* A worker that dies silently is undiagnosable from the page: the page only learns that the worker
   stopped, not why. These two traps report the worker's own uncaught failure before it goes down.
   They stay in permanently - the next failure will be a different one. */
self.addEventListener('error', e => {
  try { self.postMessage({kind:'fatal', error:(e && (e.name||'Error'))+': '+(e && e.message || 'worker error')}); } catch(_){}
});
self.addEventListener('unhandledrejection', e => {
  try { const r=e && e.reason; self.postMessage({kind:'fatal', error:((r && r.name)||'UnhandledRejection')+': '+((r && r.message)||String(r))}); } catch(_){}
});

/* Proves the module evaluated at all: if this line never arrives under isolation, the worker script
   itself failed to load and nothing below it ever ran. */
try { self.postMessage({kind:'diag', text:'module evaluated'}); } catch(_){}
const send = (id, kind, data = {}) => self.postMessage({id, kind, ...data});
const errorText = e => String(e?.message || e || 'Unknown engine error').slice(0, 500);

const stage = t => { try { self.postMessage({kind:'diag', text:'stage: '+t}); } catch(_) {} };

/* WebAssembly memory accounting. The heap the runtime holds is not visible from the page and Chrome
   folds it into "JavaScript" in measureUserAgentSpecificMemory's breakdown, so the only way to see
   it is here: wrap the Memory constructor before the engine is imported, keep the instances, and
   report their byte lengths. Pages never shrink, so this is the granularity the runtime actually
   asks the platform for. */
/* Which growth step belongs to which file. A step that lands on a weight file arriving is the fetched
   buffer living beside the copy in the heap; a step that continues after the last file is the runtime
   sizing its own arena. One clock, taken at module evaluation, so both series can be read together. */
const T0 = Date.now();
const FETCH_LOG = [];
(function wrapFetch(){
  try{
    const rf = self.fetch;
    self.fetch = async function(input, init){
      const url = String((input && input.url) || input);
      const short = url.slice(-70);
      FETCH_LOG.push({t: Date.now()-T0, url: short, phase: 'start'});
      const res = await rf(input, init);
      const len = Number((res.headers && res.headers.get('content-length')) || 0);
      FETCH_LOG.push({t: Date.now()-T0, url: short, phase: 'headers', len});
      return res;
    };
  }catch(_){}
})();
/* ---------- user-supplied local package ----------
   A local model is files on the user's disk, not a repo id. The page hands the buffers here, and this
   worker answers transformers.js's file requests from blob URLs under a host that cannot exist on the
   network, with remote fetching switched off for the runtime. Nothing about a local load can reach a
   server: there is no remote path left to take, and every request the engine makes is answered below. */
/* The runtime treats an http(s) path as REMOTE and a plain path as local, so the local package is
   addressed with a relative path. Anything matching LOCAL_TAG is answered here from the user's files. */
const LOCAL_BASE = './local-pkg/';
const LOCAL_TAG = 'local-pkg/';
const LOCAL_ID = 'local-model';
let LOCAL_FILES = null;
const LOCAL_HITS = [];
const mimeFor = f => /\.json$/i.test(f) ? 'application/json' : /\.txt$/i.test(f) ? 'text/plain' : 'application/octet-stream';
(function installLocalShim(){
  try{
    const prev = self.fetch;
    self.fetch = async function(input, init){
      const url = String((input && input.url) || input);
      const at = url.indexOf(LOCAL_TAG);
      if (LOCAL_FILES && at >= 0) {
        const rel = decodeURIComponent(url.slice(at + LOCAL_TAG.length)).split('?')[0].replace(LOCAL_ID + '/', '');
        LOCAL_HITS.push('ASK ' + rel);
        const blob = LOCAL_FILES.get(rel) || LOCAL_FILES.get(rel.split('/').pop());
        if (!blob) { LOCAL_HITS.push('MISS ' + rel); return new Response('local package has no file: ' + rel, {status: 404, headers: {'content-type': 'text/plain'}}); }
        LOCAL_HITS.push(rel + ' ' + blob.size + 'B');
        return new Response(blob, {status: 200, headers: {'content-type': mimeFor(rel)}});
      }
      LOCAL_HITS.push('NET ' + url.slice(0, 90));
      return prev(input, init);
    };
  }catch(_){}
})();
const hexOf = buf => Array.from(new Uint8Array(buf)).map(b => b.toString(16).padStart(2, '0')).join('');

async function loadLocal(id, data) {
  if (pipe) await unload();
  const files = (data.files || []).map(f => ({name: String(f.name || ''), path: String(f.path || f.name || ''), bytes: f.bytes}));
  const weights = files.find(f => /\.onnx$/i.test(f.name));
  if (!weights) throw new Error('the selection has no .onnx weights');
  const total = weights.bytes.byteLength;
  const t0 = performance.now();
  /* WebCrypto has no streaming digest, so the hash is one digest of the whole buffer, computed here
     in the worker rather than on the page. The page gets the start, the byte total and the elapsed
     time, and its main thread never blocks. Preregistration amendment 2 records this deviation. */
  send(id, 'progress', {progress: {status: 'hashing', file: weights.name, loaded: 0, total}});
  const sha = hexOf(await crypto.subtle.digest('SHA-256', weights.bytes));
  const hashMs = Math.round(performance.now() - t0);
  send(id, 'progress', {progress: {status: 'hashed', file: weights.name, loaded: total, total}});
  LOCAL_FILES = new Map();
  for (const f of files) {
    const blob = new Blob([f.bytes]);
    LOCAL_FILES.set(f.path, blob);
    LOCAL_FILES.set(f.name, blob);
  }
  const rt = await loadRuntime();
  rt.env.allowRemoteModels = false;   // a local load has no remote path, by construction
  rt.env.allowLocalModels = true;
  rt.env.localModelPath = LOCAL_BASE;
  /* The HTTP cache cannot key a relative path - it tries to parse it as a URL and throws - and a local
     package has nothing to cache anyway, so the cache is off for this load and back on for a remote one. */
  rt.env.useBrowserCache = false;
  try {
    let tokenizer = null;
    try {
      tokenizer = await rt.AutoTokenizer.from_pretrained(LOCAL_ID, {local_files_only: true});
      LOCAL_HITS.push('TOK ok ' + (tokenizer && typeof tokenizer.getVocab === 'function' ? 'has getVocab' : 'built'));
    } catch (e) { LOCAL_HITS.push('TOK fail ' + errorText(e).slice(0, 80)); }
    pipe = await rt.pipeline('text-generation', LOCAL_ID, {
      device: 'wasm', dtype: 'q8',
      ...(tokenizer ? {tokenizer} : {}),
      progress_callback: p => send(id, 'progress', {progress: {status: p.status, file: String(p.file || '').slice(0, 180), loaded: p.loaded, total: p.total}})
    });
    const probe = await sanityProbe();
    if (!probe.ok) { await unload(); throw new Error('the local package loaded but produced no usable text' + (probe.err ? ' (' + probe.err + ')' : ' | probe said: ' + JSON.stringify(String(probe.text || '').slice(0, 60)))); }
    device = 'wasm'; model = 'local:' + sha.slice(0, 12);
    /* What was supplied against what the engine actually asked for. A file the user selected and the
       engine never wanted is the failure that cost a session: the tokenizer was resolved as a remote
       address, refused, and silently became null while the load still "succeeded". The page now says
       the split, so a package read incompletely cannot look complete. */
    const supplied = files.map(f => f.path);
    const asked = [...new Set(LOCAL_HITS.filter(h => h.indexOf('ASK ') === 0).map(h => h.slice(4)))];
    /* Matched by file name as well as by path: a browser file picker hands over flat names while the
       engine asks for onnx/..., and a weights file reported as "never requested" because of that would be
       a false alarm on the one file the load cannot do without. */
    const base = f => String(f).split('/').pop();
    const never = supplied.filter(f => !asked.some(a => a === f || base(a) === base(f)));
    send(id, 'loaded', {device: 'wasm', model: 'local file', dtype: 'q8',
      supplied, asked, never,
      artifact: sha + ' \u00b7 ' + total + ' bytes', sha256: sha, bytes: total, onnx: weights.name,
      hits: LOCAL_HITS.slice(-14), hashMs, ms: Math.round(performance.now() - t0)});
  } catch (e) { await unload(); throw new Error(errorText(e) + ' | local files served: ' + (LOCAL_HITS.slice(-10).join(' ; ') || 'none') + ' | remote fetch allowed: ' + (rt.env.allowRemoteModels)); }
}

const WASM_MEMS = [];
/* The size the heap ends at does not say whether it was asked for up front or grown into, and those
   are different problems: a fixed request is the engine's floor and can only be lowered by changing
   the engine, while growth means the weights decide the size. So record the constructor's own ask
   (initial pages, maximum) and count every grow call, rather than inferring the shape from the final
   number. */
const WASM_LEDGER = [];
(function wrapWasmMemory(){
  try{
    const Real = WebAssembly.Memory;
    const Wrapped = function(...args){
      const m = new Real(...args);
      const a = args[0] || {};
      const rec = {askedMiB: Math.round((a.initial||0)*65536/1048576),
                   maxMiB: (a.maximum===undefined||a.maximum===null)?null:Math.round(a.maximum*65536/1048576),
                   grows:0, steps:[]};
      WASM_LEDGER.push(rec);
      try{
        const g = m.grow.bind(m);
        m.grow = function(delta){ const r = g(delta); rec.grows++;
          if (rec.steps.length < 24) rec.steps.push({t: Date.now()-T0, mib: Math.round(m.buffer.byteLength/1048576)});
          return r; };
      }catch(_){}
      WASM_MEMS.push(m); return m;
    };
    Wrapped.prototype = Real.prototype;
    Object.setPrototypeOf(Wrapped, Real);
    WebAssembly.Memory = Wrapped;
  }catch(_){}
})();
function wasmHeapMiB(){
  try{
    let total = 0;
    for(const m of WASM_MEMS){ try{ total += m.buffer.byteLength; }catch(_){} }
    return Math.round(total/1048576);
  }catch(_){ return null; }
}
async function loadRuntime() {
  if (runtime) return runtime;
  stage('start');
  const response = await fetch(ENGINE_GZ_URL, {credentials: 'omit', cache: 'force-cache'});
  if (!response.ok) throw new Error('Engine file missing on this site (HTTP ' + response.status + '): the page and this worker must load the same vendored engine');
  if (typeof DecompressionStream !== 'function') throw new Error('Engine unavailable: this browser has no DecompressionStream');
  stage('fetched '+response.status);
  const bytes = await new Response(response.body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
  stage('gunzipped '+bytes.byteLength);
  const hash = btoa(String.fromCharCode(...new Uint8Array(await crypto.subtle.digest('SHA-384', bytes))));
  if (hash !== ENGINE_SHA384) throw new Error('Engine integrity check failed');
  stage('hash ok');
  const url = URL.createObjectURL(new Blob([bytes], {type: 'text/javascript'}));
  try { runtime = await import(url); stage('imported'); }
  finally { URL.revokeObjectURL(url); }
  const {env} = runtime;
  const w = env.backends?.onnx?.wasm;
  if (w?.wasmPaths && typeof w.wasmPaths === 'object') {
    for (const ext of ['mjs', 'wasm']) w.wasmPaths[ext] = String(w.wasmPaths[ext]).replace(/^https:\/\/cdn\.jsdelivr\.net\/npm\/onnxruntime-web@[^/]+\/dist\//, ORT_DIR);
  } else if (w) w.wasmPaths = ORT_DIR;
  env.allowLocalModels = false;
  env.allowRemoteModels = true;
  env.useBrowserCache = true;
  return runtime;
}

async function unload() {
  if (pipe?.dispose) await pipe.dispose();
  pipe = null; model = null; device = null;
}

async function load(id, data) {
  if (pipe) await unload();
  const rt = await loadRuntime();
  const {pipeline} = rt;
  /* What the runtime actually chose, recorded before the pipeline call so a failure is
     interpretable: isolation is the only difference between the run that works and the one that
     does not, and the only thing it changes here is whether threads can be spawned. */
  try {
    const w = rt.env.backends && rt.env.backends.onnx && rt.env.backends.onnx.wasm;
    if (data.numThreads && w) w.numThreads = Number(data.numThreads);
    self.postMessage({kind:'diag', text:'ort numThreads=' + (w ? w.numThreads : 'n/a')
      + ' simd=' + (w ? w.simd : 'n/a')
      + ' isolated=' + !!self.crossOriginIsolated
      + ' sab=' + (typeof SharedArrayBuffer)
      + ' cores=' + (navigator.hardwareConcurrency || '?')
      + ' requested=' + (data.numThreads || 'default')});
  } catch(_) {}
  const progress_callback = p => send(id, 'progress', {progress: {
    status: p.status, file: String(p.file || '').slice(0, 180), loaded: p.loaded, total: p.total
  }});
  // The CPU path used to ignore the requested dtype entirely and always fetch q4, which made the
  // page's own ?dtype= override silently do nothing on the path most devices take. It is honoured now,
  // with q4 as the fallback so an unavailable quantization still loads something.
  // q4 is the default on WebGPU. q4f16 (fp16 math) is opt-in only: on some phone GPUs
  // (garbage output reported on a Pixel 6 with Mali-G78; cause not confirmed on device) it loads fine but returns garbage tokens.
  const want = data.dtype || 'q4';
  const raw = data.device === 'webgpu' ? [
    ['webgpu', want],
    ...(data.custom ? [] : [['webgpu', 'q4'], ['wasm', 'q4']])
  ] : [['wasm', want], ['wasm', 'q4']];
  const choices = raw.filter((c, i) => raw.findIndex(d => d[0] === c[0] && d[1] === c[1]) === i);
  let last;
  for (const [dev, dtype] of choices) {
    try {
      pipe = await pipeline('text-generation', data.repo, {device: dev, dtype, progress_callback});
      try { self.postMessage({kind:'diag', text:'wasm heap after load: '+wasmHeapMiB()+' MiB across '+WASM_MEMS.length+' memory(ies) '+WASM_LEDGER.map(r=>'[asked '+r.askedMiB+'MiB '+(r.maxMiB===null?'max unset':'max '+r.maxMiB+'MiB')+' grew '+r.grows+'x to '+r.steps.map(x=>x.t+'ms:'+x.mib).join('>')+'MiB]').join(' ')+' | files: '+FETCH_LOG.slice(-14).map(f=>f.t+'ms '+f.phase+(f.len?' '+f.len+'B':'')+' '+f.url.split('/').slice(-2).join('/')).join(' ; ')}); } catch(_){}
      const probe = await sanityProbe();
      if (!probe.ok) {
        await unload();
        last = new Error('Output check failed on ' + dev + ' ' + dtype + ' (dtype not usable on this device)');
        continue;
      }
      device = dev; model = data.repo;
      /* The artifact that was actually fetched, not the dtype that was requested. transformers.js
         substitutes silently on this backend - asking for fp16 fetches the 8-bit file - so a page
         that reports only the requested dtype is publishing numbers about an unnamed artifact. */
      const onnxFiles = FETCH_LOG.filter(f => /\/onnx\/[^/]*\.onnx/.test(f.url));
      const artifact = (onnxFiles[onnxFiles.length - 1] || {}).url?.split('/').pop() || '';
      send(id, 'loaded', {device: dev, model, dtype, artifact, requested: want});
      return;
    } catch (e) { last = e; await unload().catch(() => {}); }
  }
  throw last;
}

// A broken GPU path can load fine and emit symbol soup. Run one short greedy reply and
// require it to be mostly letters before the model is declared ready.
const LOOKS_LOG=[];
function looksLikeText(s) {
  /* The 0.6 below is CHOSEN, not measured. It has never been set from a sample of the failure it
     exists to catch: no recorded artifact preserves the garbage text from the Mali-G78 Pixel 6, so
     the two distributions cannot be separated from the record. What is known is one-sided - real
     outputs measured on this page sit at 0.83 or above on this statistic, so 0.6 does not reject
     them. See lab/results/bench-027-garbage-gate-threshold.json for the measurement and for what
     would make the threshold measurable. */
  const t = String(s || '').replace(/\s+/g, '');
  if (t.length < 2) return false;
  const letters = (t.match(/\p{L}/gu) || []).length;
  const ratio = t.length ? letters / t.length : 0;
  const ok = letters >= 2 && ratio >= 0.6;
  /* Every decision is recorded so the gate measures itself over time: the first real garbage event
     becomes the first data point in the distribution the 0.6 threshold is supposed to separate,
     which is the only way it stops being a chosen number. Bounded, in memory, and posted through the
     existing diagnostics channel (off unless ?diag=1). Wrapped so the surface check, which builds
     this function standalone, still works. */
  try{
    LOOKS_LOG.push({ratio:Math.round(ratio*1000)/1000, ok, chars:t.length, prefix:String(s||'').slice(0,40)});
    if(LOOKS_LOG.length>20) LOOKS_LOG.shift();
    if(typeof self!=='undefined' && self.postMessage) self.postMessage({kind:'diag', text:'looksLikeText ratio='+(Math.round(ratio*1000)/1000)+' verdict='+(ok?'accept':'reject')+' chars='+t.length+' prefix='+JSON.stringify(String(s||'').slice(0,40))});
  }catch(_){}
  return ok;
}

async function sanityProbe() {
  try {
    const out = await pipe([{role: 'user', content: 'Reply with exactly one word: ready'}], {max_new_tokens: 8, do_sample: false});
    const g = out?.[0]?.generated_text;
    const text = Array.isArray(g) ? g[g.length - 1]?.content : g;
    return {ok: looksLikeText(text), text: String(text || '').slice(0, 40)};
  } catch (e) { return {ok: false, text: '', err: errorText(e)}; }
}

async function generate(id, data) {
  if (!pipe) throw new Error('Load a chat model first');
  const {TextStreamer} = await loadRuntime();
  let text = '', tokens = 0;
  const start = performance.now();
  current = id;
  /* The card used to print this counter as "tokens generated". It counts streamer chunks, which are text
     pieces, not tokens - so a run could report 11 "tokens" while the decoder had generated twice that.
     The token callback below is the decoder's own per-token signal, and the last id it reports is the
     only honest way to say whether the model stopped itself or the cap stopped it. */
  /* The end token, resolved once and passed to the decoder. The artifact declares eos_token_id 2
     (<|im_end|>) in both config.json and generation_config.json, so a null here is this lookup failing,
     not the model lacking an end token - and the candidates are reported so that distinction is visible. */
  const eosCandidates = (() => {
    const out = [];
    const add = (src, v) => { const id = Array.isArray(v) ? (v.length ? v[0] : null) : (v ?? null); if (typeof id === 'number') out.push(src + ':' + id); };
    try { add('tokenizer', pipe.tokenizer.eos_token_id); } catch(_) {}
    try { add('config', pipe.model.config.eos_token_id); } catch(_) {}
    try { add('generation', pipe.model.generation_config.eos_token_id); } catch(_) {}
    try { const t = pipe.tokenizer.eos_token; if (t) add('token', pipe.tokenizer.convert_tokens_to_ids(t)); } catch(_) {}
    return out;
  })();
  const eosId = (() => { const hit = eosCandidates.find(c => /:\d+$/.test(c)); return hit ? Number(hit.split(':').pop()) : null; })();
  let lastId = null, tokCount = 0;
  /* debugSpecial keeps special tokens in the streamed text, which is the only way to see whether the model
     emits its end token at all. It is a probe, not a mode the page offers a reader. */
  const debugSpecial = !!(data.options && data.options.debugSpecial);
  const streamer = new TextStreamer(pipe.tokenizer, {
    skip_prompt: true, skip_special_tokens: !debugSpecial,
    /* The ids arrive as BigInt on this backend, and BigInt === Number is always false - which is why every
       row reported no end token: the comparison could never match. Coerced here, once. */
    token_callback_function: ids => { if (ids && ids.length) { tokCount += ids.length; lastId = Number(ids[ids.length - 1]); } },
    callback_function: chunk => {
      text += chunk; tokens++;
      send(id, 'chunk', {text, tokens});
    }
  });
  try {
    const options = data.options || {};
    await pipe(data.messages, {
      ...(eosId !== null ? {eos_token_id: eosId} : {}),
      max_new_tokens: options.max_new_tokens,
      do_sample: options.do_sample !== undefined ? !!options.do_sample : options.temperature > 0,
      temperature: Math.max(options.temperature, .01),
      top_p: options.top_p,
      ...(options.top_k ? {top_k: options.top_k} : {}),
      repetition_penalty: 1.15,
      streamer
    });
    const seconds = (performance.now() - start) / 1000;
    /* The end token id, looked for where the runtime actually keeps it. Defaulting to "no end token seen
       means the cap cut it" is the confident-wrong direction: with eos unknown, every row would be labelled
       a cap cut, which is the same defect as counting chunks and calling them tokens. */
    const eos = eosId;
    send(id, 'result', {text, metrics: {
      tokens, chunks: tokens, decoderTokens: tokCount, lastTokenId: lastId, eosTokenId: eos, eosCandidates,
      lastTokenText: (() => { try { return lastId === null ? null : String(pipe.tokenizer.decode([lastId])); } catch(_) { return null; } })(),
      stoppedBy: (eos === null || lastId === null) ? 'unknown' : (lastId === eos ? 'eos' : 'length'),
      seconds: Number(seconds.toFixed(2)),
      tokens_per_second: Number((tokens / Math.max(seconds, .001)).toFixed(2)),
      engine: device, model
    }});
  } finally { current = null; }
}

/* Heartbeat. The compile gives no progress signal and the page cannot tell a slow compile from a
   dead worker. A worker that is alive keeps posting this while it works; a worker that has been
   killed stops. The page records the age of the last beat and quotes it in the stall message, so
   "45 seconds of silence" arrives with "the worker last spoke Ns ago" attached. Two seconds is
   chosen so a beat is visible inside any stall window without flooding the diagnostics ring. */
const HEARTBEAT_MS = 2000;
let heartbeatTimer = null, heartbeatCount = 0;
function startHeartbeat(what){
  stopHeartbeat();
  heartbeatCount = 0;
  heartbeatTimer = setInterval(() => {
    heartbeatCount++;
    try { self.postMessage({kind:'beat', what, n:heartbeatCount, at:Date.now(), heap:wasmHeapMiB()}); } catch(_) {}
  }, HEARTBEAT_MS);
}
function stopHeartbeat(){ if(heartbeatTimer){ clearInterval(heartbeatTimer); heartbeatTimer=null; } }

self.onmessage = async ({data}) => {
  const {id, action} = data;
  /* A heap probe that answers while a model is loaded. Without it the only moment the heap is ever
     reported is the end of a load, so "did unloading give the memory back" is unanswerable - which is
     exactly the question a memory ceiling turns on. */
  if (action === 'heap') { try { self.postMessage({id, kind:'heap', mib:wasmHeapMiB(), mems:WASM_MEMS.length, steps:WASM_LEDGER.map(r=>r.steps.join('>'))}); } catch(_){} return; }
  if (current) { send(id, 'error', {error: 'Engine is busy'}); return; }
  try {
    if (action === 'load') { startHeartbeat('load'); try { await load(id, data); } finally { stopHeartbeat(); } }
    else if (action === 'loadlocal') { startHeartbeat('load'); try { await loadLocal(id, data); } finally { stopHeartbeat(); } }
    else if (action === 'generate') await generate(id, data);
    else if (action === 'unload') { await unload(); send(id, 'unloaded'); }
  } catch (e) { send(id, 'error', {error: errorText(e)}); }
};
