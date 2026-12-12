/* Browser smoke: load one non-chat model and one chat model on the DEPLOYED site,
   twice - once in a fresh profile and once in the same profile after a reload,
   which is the warm-cache case that served a broken worker to returning visitors.

   Needs a real browser, and it needs a network Hugging Face will serve. From a GitHub
   runner it does not work: HF answers 405 to the model config GET from those addresses
   (three runs on 2026-12-11, both model classes), while the same commit loads fine in a
   real browser. Run it by hand from a normal network.
   THIS HARNESS OPENS NO VAULT AND CLICKS NOTHING THAT REQUIRES VISIBILITY. Every
   interaction is a dispatched event. Three bugs on 2026-12-11 were all the same shape -
   a step that waited for an element to be visible inside a page still behind the vault
   gate - and each produced a red that looked like a product failure. The general form:
   the harness assumed a state it never established. Visibility, isolation, a service
   worker controller, a cache entry - if the harness did not set it up, it cannot need it.

   Usage: node scripts/browser-smoke.mjs [baseUrl] [profileDir]
*/
import {chromium} from 'playwright';
import {mkdtempSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';

const BASE = (process.argv[2] || 'https://aeiouvcode.github.io/edge-ai/').replace(/\/?$/, '/');
const PROFILE = process.argv[3] || mkdtempSync(join(tmpdir(), 'edge-profile-'));
const fails = [];
const log = m => console.log('  ' + m);

const ctx = await chromium.launchPersistentContext(PROFILE, {viewport: {width: 390, height: 844}});
const page = await ctx.newPage();
const consoleErrors = [];
page.on('console', m => { if (m.type() === 'error') consoleErrors.push(m.text().slice(0, 200)); });
page.on('pageerror', e => consoleErrors.push('pageerror: ' + String(e.message).slice(0, 200)));
const badResponses = [];
page.on('response', r => { if (r.status() >= 400) badResponses.push(r.request().method() + ' ' + r.status() + ' ' + r.url().slice(0, 160)); });
page.on('requestfailed', r => badResponses.push(r.method() + ' FAILED ' + (r.failure()?.errorText || '') + ' ' + r.url().slice(0, 160)));
const configHits = [];
page.on('request', r => { if (r.url().includes('/config.json')) configHits.push({at: Date.now(), method: r.method(), url: r.url().slice(0, 140)}); });

async function open(){
  await page.goto(BASE, {waitUntil: 'domcontentloaded'});
  // The page installs a service worker that adds COOP/COEP and reloads once so the
  // document is cross-origin isolated. Clicking Load before that reload lands fails
  // the load with a generic error, which is what the first CI run showed.
  for (let i = 0; i < 20; i++){
    const iso = await page.evaluate(() => !!(window.crossOriginIsolated && navigator.serviceWorker.controller)).catch(() => false);
    if (iso) break;
    await page.waitForTimeout(1000);
  }
  await page.waitForTimeout(1500);
  const session = page.getByRole('button', {name: /session only/i});
  if (await session.count()) { await session.first().click(); await page.waitForTimeout(500); }
  const models = page.locator('.tabbar button', {hasText: 'Models'});
  if (await models.count()) await models.first().click();
  await page.waitForTimeout(500);
}

async function loadModel(mid, timeoutMs){
  const card = page.locator('.card[data-mid="' + mid + '"]');
  await card.locator('.loadbtn').dispatchEvent('click');
  const note = card.locator('.loadnote');
  const started = Date.now();
  const seen = new Set();
  while (Date.now() - started < timeoutMs){
    // One fact, three indicators. While the weights are transferring, the banner and the card must
    // print the same string, and the card must not claim the model is cached. A download screen that
    // contradicts itself reads as broken at the moment someone is deciding whether to wait.
    // Regression cover for e52e1c3 (one progress value, one painter) and c6406e1 (cached means weights).
    const prog = await page.evaluate(() => {
      const q = s => document.querySelector(s);
      const c = q('.card[data-mid="chat135"]');
      if (!c) return null;
      const n = (c.querySelector('.loadnote') || {}).textContent || '';
      if (!/MB of/.test(n)) return null;
      return {
        banner: ((q('#warmtext') || {}).innerText || '').replace(/^Downloading once: /, '').trim(),
        card: n.replace(/^downloading \S+ - /, '').trim(),
        cached: c.classList.contains('iscached')
      };
    }).catch(() => null);
    if (prog){
      if (prog.banner !== prog.card && !seen.has('disagree')){
        seen.add('disagree');
        fails.push('progress disagrees: banner "' + prog.banner + '" vs card "' + prog.card + '"');
        log('FAIL progress disagrees: banner "' + prog.banner + '" vs card "' + prog.card + '"');
      }
      if (prog.cached && !seen.has('cached')){
        seen.add('cached');
        fails.push('card says CACHED while weights are still downloading: ' + prog.card);
        log('FAIL card says CACHED at ' + prog.card);
      }
    }
    const text = (await note.textContent() || '').trim();
    if (/ready in/i.test(text)) return {ok: true, text, seconds: Math.round((Date.now()-started)/1000)};
    if (/could not|not compatible|does not fit|missing|failed|interrupted/i.test(text)) return {ok: false, text};
    await page.waitForTimeout(2000);
  }
  const state = await page.evaluate(() => ({
    isolated: self.crossOriginIsolated,
    controlled: !!navigator.serviceWorker.controller,
    toast: (document.querySelector('#toast') || {}).textContent || ''
  })).catch(() => ({}));
  return {ok: false, text: (await note.textContent() || '').trim() || 'no status after ' + Math.round(timeoutMs/1000) + 's',
          state, errors: consoleErrors.slice(-4), bad: badResponses.slice(-6)};
}

/* Every terminal state has to be leavable by the action the reader will try next.
   STATUS: the Playwright path below has never run in this environment. The sequence it encodes was
   executed by hand in the cloud browser and then by scripts/stop-then-load.mjs (puppeteer-core,
   real Chrome, live page) on 2026-12-12 and passed; it has NOT been shown able to fail. Stop terminates
   the worker and unloads the model, and the next thing anyone does is press Load again. That path
   once handed back a dead worker - chatWorkerPromise stayed memoised - and the page sat on LOADING
   with no error and no way out. This asserts the recovery instead of trusting it: stop a reply,
   then load the same model again and require it to be ready. */
async function stopThenLoad(mid, timeoutMs){
  await page.locator('.tabbar button', {hasText: 'Work'}).first().click();
  await page.waitForTimeout(400);
  const input = page.locator('#chatin');
  if (!(await input.count())) return {ok: false, text: 'no chat input'};
  await input.fill('Write a long paragraph about the sea.');
  await page.locator('#chatsend').dispatchEvent('click');
  await page.waitForTimeout(2500);
  const btn = page.locator('#chatsend');
  const label = (await btn.textContent() || '').trim();
  if (!/stop/i.test(label)) return {ok: false, text: 'send button never became Stop (got "' + label + '")'};
  await btn.dispatchEvent('click');
  await page.waitForTimeout(2000);
  const stopped = await page.evaluate(() => (document.getElementById('chatstats') || {}).textContent || '');
  if (!/unloaded/i.test(stopped)) return {ok: false, text: 'stop did not report the unload: "' + stopped.trim() + '"'};
  await page.locator('.tabbar button', {hasText: 'Models'}).first().click();
  await page.waitForTimeout(400);
  const r = await loadModel(mid, timeoutMs);
  return r.ok ? {ok: true, text: 'stop then reload recovered: ' + r.text} : {ok: false, text: 'load after stop did not recover: ' + r.text};
}

for (const passName of ['fresh profile', 'same profile after reload']){
  if (passName !== 'fresh profile') { await page.reload({waitUntil: 'domcontentloaded'}); await page.waitForTimeout(2000); }
  await open();
  for (const [label, mid, timeout] of [['non-chat model', 'vis', 240000], ['chat model', 'chat135', 420000]]){
    const r = await loadModel(mid, timeout);
    if (r.ok) log('ok   ' + passName + ': ' + label + ' ' + r.text);
    else {
      fails.push(passName + ': ' + label + ' -> ' + r.text);
      log('FAIL ' + passName + ': ' + label + ' -> ' + r.text);
      log('     state: ' + JSON.stringify(r.state || {}));
      if (r.errors && r.errors.length) log('     console: ' + r.errors.join(' || '));
      if (r.bad && r.bad.length) log('     http: ' + r.bad.join(' || '));
    }
  }
}

{
  const r = await stopThenLoad('chat135', 180000);
  if (r.ok) log('ok   stop-then-load: ' + r.text);
  else { fails.push('stop-then-load: ' + r.text); log('FAIL stop-then-load: ' + r.text); }
}

await ctx.close();
if (configHits.length){
  const t0 = configHits[0].at;
  console.log('\nconfig.json requests: ' + configHits.length);
  for (const h of configHits) console.log('  +' + (h.at - t0) + 'ms ' + h.method + ' ' + h.url);
} else console.log('\nconfig.json requests: none seen');
const hf405 = badResponses.some(b => /405/.test(b) && /huggingface\.co/.test(b));
if (hf405) console.log('\nnote: Hugging Face answered 405 to this runner for a model config fetch. That is an upstream refusal to this network, not a fault in the served page.');
console.log(fails.length ? '\n' + fails.length + ' failure(s)' : '\nboth models loaded in both profiles');
process.exit(fails.length ? 1 : 0);
