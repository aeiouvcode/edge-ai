/* Pre-push gate: does the document actually RUN?
   Twice now a diagnostics edit has killed the served page - once by a CSP hash mismatch, once by a
   temporal-dead-zone ReferenceError at module evaluation - and both times the page was pushed and
   live before anything noticed. A 200 and a grep of the served HTML both pass on a page that throws
   before it renders, so the only gate worth having loads the document the way a first-time visitor
   does: a random local origin, no service worker, no cache, and a hard requirement that the page's
   own install line appears, the model cards render and no page error fired.
   Exit 0 pass, 1 fail (deploy refuses), 3 unavailable (no browser or puppeteer here). */
import http from 'node:http'; import fs from 'node:fs'; import path from 'node:path';
import {mkdtempSync} from 'node:fs'; import {tmpdir} from 'node:os'; import {join} from 'node:path';
import {spawn} from 'node:child_process';

const ROOT = process.cwd();
import {createRequire} from 'node:module'; import {pathToFileURL} from 'node:url';
let puppeteer;
for (const dir of [ROOT, process.env.EDGE_PUPPETEER, '/tmp/smoke', '/tmp/smoke/node_modules']) {
  if (!dir) continue;
  try {
    const req = createRequire(path.join(dir, 'noop.js'));
    const entry = req.resolve('puppeteer-core');
    puppeteer = (await import(pathToFileURL(entry).href)).default;
    break;
  } catch (_) {}
}
if (!puppeteer) { console.log('GATE UNAVAILABLE: puppeteer-core not found (set EDGE_PUPPETEER to its directory)'); process.exit(3); }
const CHROME = process.env.EDGE_CHROME || '/usr/bin/google-chrome';
if (!fs.existsSync(CHROME)) { console.log('GATE UNAVAILABLE: no browser at ' + CHROME + ' (set EDGE_CHROME)'); process.exit(3); }

/* The same server the measurement harness uses: a plain python http.server on a random port. It is
   deliberately dumb - no caching headers, no rewrite rules - so the only thing being tested is the
   document. The page registers its own worker to supply COOP/COEP and reloads once for isolation. */
/* Disk headroom first. A workspace at 84% of its cap is how a build fails for a reason that looks like
   a code bug - this gate needs room for a browser profile, and a refusal with a number in it is better
   than a mysterious failure later. The floor is 2 GiB free: one fresh Chrome profile here measured at
   about 0.5 GiB during a model load, so 2 GiB leaves room for a profile plus a retry. */
import {statfsSync} from 'node:fs';
try {
  const fsStat = statfsSync(process.cwd());
  const freeGiB = (fsStat.bavail * fsStat.bsize) / 1073741824;
  const FLOOR_GIB = 2;
  if (freeGiB < FLOOR_GIB) {
    console.log(`GATE REFUSED: ${freeGiB.toFixed(2)} GiB free, floor is ${FLOOR_GIB} GiB - a browser profile needs about 0.5 GiB and a full disk fails in ways that look like code bugs`);
    process.exit(1);
  }
  console.log(`disk: ${freeGiB.toFixed(1)} GiB free (floor ${FLOOR_GIB} GiB)`);
} catch (e) { console.log('disk check unavailable: ' + String(e && e.message || e).slice(0, 80)); }

const port = 20000 + Math.floor(Math.random() * 20000);
const server = spawn('python3', ['-m', 'http.server', String(port), '--bind', '127.0.0.1'], {cwd: ROOT, stdio: 'ignore'});
await new Promise(r => setTimeout(r, 1500));
const fails = [];
const browser = await puppeteer.launch({executablePath: CHROME, headless: 'new',
  userDataDir: mkdtempSync(join(tmpdir(), 'edgeai-gate-')), args: ['--no-sandbox', '--disable-dev-shm-usage']});
try {
  const page = await browser.newPage();
  const errs = [];
  page.on('pageerror', e => errs.push(String(e && e.message || e).slice(0, 200)));
  const noise = [];
  page.on('console', m => { if (m.type() === 'error') noise.push(m.text().slice(0, 200)); });
  await page.setViewport({width: 411, height: 914, deviceScaleFactor: 2.625});
  await page.goto(`http://127.0.0.1:${port}/index.html?diag=1&v=${Date.now()}`, {waitUntil: 'domcontentloaded', timeout: 30000});
  for (let i = 0; i < 25; i++) {
    const iso = await page.evaluate(() => !!(window.crossOriginIsolated && navigator.serviceWorker.controller)).catch(() => false);
    if (iso) break;
    await new Promise(r => setTimeout(r, 800));
  }
  await new Promise(r => setTimeout(r, 2000));
  const st = await page.evaluate(() => ({
    cards: document.querySelectorAll('.card').length,
    getter: typeof window.__edgeHeapMiB,
    diag: (document.getElementById('diag') || {}).textContent || '',
    iso: !!window.crossOriginIsolated,
    bodyText: (document.body.innerText || '').length
  })).catch(e => ({error: String(e)}));
  if (st.error) fails.push('page unreadable: ' + st.error);
  if (errs.length) fails.push('page error: ' + errs[0]);
  const thrown = noise.filter(t => /uncaught|referenceerror|syntaxerror|typeerror|is not defined|before initialization/i.test(t));
  if (thrown.length) fails.push('script threw: ' + thrown[0].slice(0, 160));
  if (!st.cards) fails.push('no model cards rendered (document did not run)');
  if (st.getter !== 'function') fails.push('heap getter absent (diagnostics block never executed)');
  if (!/wasm wrapper installed=/.test(st.diag || '')) fails.push('install line absent from diagnostics slot');
  if (!st.iso) fails.push('not cross-origin isolated after 20s');
  if (!st.bodyText) fails.push('empty body');
  if (!fails.length) console.log(`GATE PASS: fresh origin :${port} rendered ${st.cards} cards, install line present, no uncaught errors` + (noise.length ? ` (${noise.length} console error line(s), none uncaught)` : ''));
} catch (e) {
  fails.push('gate threw: ' + String(e && e.message || e).slice(0, 200));
} finally {
  await browser.close().catch(() => {});
  try { server.kill(); } catch (_) {}
}
if (fails.length) { console.log('GATE FAIL: ' + fails.join('; ')); process.exit(1); }
process.exit(0);
