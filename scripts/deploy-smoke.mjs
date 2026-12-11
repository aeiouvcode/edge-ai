/* Deploy smoke: check the DEPLOYED site, not the working tree.

   Today's outage was not in the code that changed. The page and the chat worker
   both load the engine, they were fixed in different commits, and nothing checked
   that the two agree - so the worker kept asking for a file that was never shipped
   and every chat model failed. A second failure hid behind it: the service worker
   serves same-origin files cache-first, so a fix can be live and still not reach a
   returning visitor.

   This script answers three questions against the served bytes, in order:
     1. Does the deployed page pass its own CSP hash check? (catches a stale deploy)
     2. Does every same-origin file the page, the worker and the service worker
        reference actually return 200? (catches the missing-file class)
     3. Do the page and the worker load the SAME engine, by URL and by hash?
        (catches the two-paths-disagree class)

   It needs no browser. It is not a substitute for loading a model: run it on every
   deploy, then load one non-chat and one chat model by hand on the deployed URL.

   Usage: node scripts/deploy-smoke.mjs [baseUrl]
*/
import {createHash} from 'node:crypto';

const BASE = (process.argv[2] || 'https://aeiouvcode.github.io/edge-ai/').replace(/\/?$/, '/');
const fails = [];
const pass = m => console.log('  ok   ' + m);
const fail = m => { fails.push(m); console.log('  FAIL ' + m); };

async function get(path, tries = 4){
  const url = new URL(path.replace(/^\.\//,''), BASE).href;
  let last;
  for (let i = 0; i < tries; i++){
    try {
      const r = await fetch(url, {redirect:'follow', headers:{'cache-control':'no-cache'}});
      if (r.ok || r.status === 404) return {url, status:r.status, body: r.ok ? await r.text() : ''};
      last = 'HTTP ' + r.status;
    } catch (e) { last = e.message; }
    await new Promise(r => setTimeout(r, 4000));
  }
  return {url, status:0, body:'', error:last};
}

console.log('deploy smoke: ' + BASE);

// 1. the deployed page passes its own CSP hash check
const page = await get('index.html');
if (page.status !== 200) { fail('index.html did not load (' + (page.error || page.status) + ')'); }
else {
  const html = page.body;
  const csp = (html.match(/Content-Security-Policy" content="([^"]+)/) || [])[1];
  const inline = [...html.matchAll(/<script(?![^>]*\bsrc=)[^>]*>([\s\S]*?)<\/script>/g)].map(m => m[1]).filter(s => s.trim());
  if (!csp) fail('served page has no CSP');
  else {
    let ok = true;
    for (const s of inline) {
      const h = createHash('sha256').update(s).digest('base64');
      if (!csp.includes("'sha256-" + h + "'")) { ok = false; fail('inline script hash not in the served CSP - the deploy is stale or the hash was not recomputed'); }
    }
    if (ok) pass('served CSP matches its ' + inline.length + ' inline script(s)');
    if (!/script-src 'self'/.test(csp)) fail("script-src is not 'self' - a third party can run on this page");
    else pass("script-src is 'self' only");
  }
  // 2a. every same-origin reference in the page resolves
  const refs = [...new Set([...html.matchAll(/(?:href|src)="(\.\/[^"?#]+)"/g)].map(m => m[1]))]
    .filter(p => !p.endsWith('.html') && !p.endsWith('.svg'));
  for (const p of refs) {
    const r = await get(p);
    if (r.status === 200) pass('page reference ' + p + ' -> 200');
    else fail('page reference ' + p + ' -> ' + (r.error || r.status));
  }
  var pageEngine = (html.match(/ENGINE(?:_GZ)?_URL\s*=\s*new URL\('([^']+)'/) || [])[1] || '';
  var pageHash = (html.match(/ENGINE_SHA384\s*=\s*'([^']+)'/) || [])[1] || '';
}

// 2b + 3. the worker loads the same engine the page does
const worker = await get('chat-worker.js');
if (worker.status !== 200) fail('chat-worker.js did not load (' + (worker.error || worker.status) + ')');
else {
  const wPath = (worker.body.match(/ENGINE(?:_GZ)?_URL\s*=\s*new URL\('([^']+)'/) || [])[1] || '';
  const wHash = (worker.body.match(/ENGINE_SHA384\s*=\s*'([^']+)'/) || [])[1] || '';
  if (!wPath) fail('chat-worker.js does not name an engine path - the worker cannot start the engine');
  else {
    const r = await get(wPath);
    if (r.status === 200) pass('worker engine ' + wPath + ' -> 200');
    else fail('worker engine ' + wPath + ' -> ' + (r.error || r.status) + ' (this is today\'s outage: the worker asked for a file that was never shipped)');
  }
  if (pageEngine && wPath && pageEngine !== wPath) fail('page loads ' + pageEngine + ' and the worker loads ' + wPath + ' - two paths, nothing checks they agree');
  else if (pageEngine && wPath) pass('page and worker load the same engine path');
  if (pageHash && wHash && pageHash !== wHash) fail('page and worker pin different engine hashes');
  else if (pageHash && wHash) pass('page and worker pin the same engine hash');
}

// 2c. the service worker's shell list resolves, and it names the engine it must cache
const sw = await get('sw.js');
if (sw.status !== 200) fail('sw.js did not load');
else {
  const urls = [...sw.body.matchAll(/'(\.\/[^']+)'/g)].map(m => m[1]);
  const uniq = [...new Set(urls)].filter(u => u !== './');
  for (const u of uniq) {
    const r = await get(u);
    if (r.status === 200) pass('shell ' + u + ' -> 200');
    else fail('shell ' + u + ' -> ' + (r.error || r.status) + ' (the service worker install fails and offline is gone)');
  }
  if (pageEngine && !sw.body.includes(pageEngine)) fail('the shell cache does not include ' + pageEngine + ', so the unlock path is not offline-safe');
}

console.log(fails.length ? '\n' + fails.length + ' failure(s)' : '\nall checks passed');
process.exit(fails.length ? 1 : 0);
