/* Gate 1: does this build beat the live build on every axis, with no regressions?

   Two arms, one question. First the cheap and decisive check: if every file the page loads is
   byte-identical to the copy the live site serves, there is no build difference and no axis can have
   moved. That covers the common case, a deploy that touches scripts or lab records and not the page.

   When the bytes do differ, both builds run the same four-row capability suite in the same browser at
   the same viewport, and the three axes are compared row by row: did the row clear its condition, was
   the right answer there, was it the whole answer. The live arm is the baseline, so a local arm that
   is lower on any axis fails the gate.

   The tolerance, stated rather than implied: each axis is ONE sample per arm. Two single samples that
   agree are not evidence of equality and two that differ are not evidence of a regression - they are
   the difference between two single samples. So a failure here means "re-run before believing it", and
   the line it prints says so. What the gate can honestly catch is a build that has plainly lost a
   row, not a one-row wobble.

   Exit 0 pass, 1 fail, 3 unavailable (no browser or puppeteer). */
import fs from 'node:fs';
import {createHash} from 'node:crypto';
import {spawn} from 'node:child_process';
import {mkdtempSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join, resolve} from 'node:path';
import {createRequire} from 'node:module';
import {pathToFileURL} from 'node:url';

const ROOT = process.cwd();
const LIVE = 'https://aeiouvcode.github.io/edge-ai/';
const SHELL = ['index.html', 'chat-worker.js', 'artifact-note.js', 'capability-tests.js', 'sw.js', '404.html', 'favicon.svg'];
const AXES = ['passed', 'answered', 'exact'];

const sha = buf => createHash('sha256').update(buf).digest('hex');

/* Byte comparison first. One fetch per file, no browser, and when it passes there is nothing else to
   say: identical bytes cannot render differently. */
let identical = 0;
const differing = [];
for (const file of SHELL) {
  const local = fs.readFileSync(join(ROOT, file));
  let live = null;
  try {
    const res = await fetch(LIVE + file, {cache: 'no-store'});
    if (res.ok) live = Buffer.from(await res.arrayBuffer());
  } catch (_) { /* no network: fall through to the browser arms, which will fail the same way */ }
  if (!live) { differing.push(file + ' (not fetched)'); continue; }
  if (sha(local) === sha(live)) identical++; else differing.push(file);
}
if (!differing.length) {
  console.log('gate 1 PASS: ' + identical + ' of ' + SHELL.length + ' shell files are byte-identical to the live build (index.html sha256 ' + sha(fs.readFileSync(join(ROOT, 'index.html'))).slice(0, 12) + '). Identical bytes cannot render differently, so no axis moved.');
  process.exit(0);
}
console.log('gate 1: ' + differing.length + ' file(s) differ from the live build (' + differing.join(', ') + '); running both builds');

let puppeteer;
for (const dir of [ROOT, process.env.EDGE_PUPPETEER, '/tmp/smoke', '/tmp/smoke/node_modules']) {
  if (!dir) continue;
  try { puppeteer = (await import(pathToFileURL(createRequire(join(dir, 'noop.js')).resolve('puppeteer-core')).href)).default; break; } catch (_) {}
}
if (!puppeteer) { console.log('gate 1 UNAVAILABLE: puppeteer-core not found (set EDGE_PUPPETEER)'); process.exit(3); }
const CHROME = process.env.EDGE_CHROME || '/usr/bin/google-chrome';
if (!fs.existsSync(CHROME)) { console.log('gate 1 UNAVAILABLE: no browser at ' + CHROME); process.exit(3); }

const port = 20000 + Math.floor(Math.random() * 20000);
const server = spawn('python3', ['-m', 'http.server', String(port), '--bind', '127.0.0.1'], {cwd: ROOT, stdio: 'ignore'});
await new Promise(r => setTimeout(r, 1500));

async function arm(browser, url, label) {
  const page = await browser.newPage();
  await page.setViewport({width: 390, height: 844, deviceScaleFactor: 2});
  await page.goto(url, {waitUntil: 'domcontentloaded', timeout: 60000});
  for (let i = 0; i < 40; i++) {
    const iso = await page.evaluate(() => !!(window.crossOriginIsolated && navigator.serviceWorker.controller)).catch(() => false);
    if (iso) break;
    await new Promise(r => setTimeout(r, 500));
  }
  await page.evaluate(() => { const s = document.getElementById('sessionbtn'); if (s && getComputedStyle(document.getElementById('lock')).display !== 'none') s.click(); });
  await new Promise(r => setTimeout(r, 300));
  await page.evaluate(() => [...document.querySelectorAll('.tabbar button')].find(x => x.textContent.trim().toLowerCase() === 'models').click());
  await new Promise(r => setTimeout(r, 300));
  await page.evaluate(() => document.querySelector('.card[data-mid=chat135] .loadbtn').dispatchEvent(new MouseEvent('click', {bubbles: true, cancelable: true, view: window})));
  let note = '';
  for (let i = 0; i < 240; i++) {
    note = await page.evaluate(() => ((document.querySelector('.card[data-mid=chat135] .loadnote') || {}).textContent || '')).catch(() => '');
    if (/ready in|failed|error/i.test(note)) break;
    await new Promise(r => setTimeout(r, 500));
  }
  if (!/ready in/.test(note)) throw new Error(label + ': model did not become ready (' + note + ')');
  await page.evaluate(() => [...document.querySelectorAll('.tabbar button')].find(x => x.textContent.trim().toLowerCase() === 'lab').click());
  await new Promise(r => setTimeout(r, 300));
  await page.evaluate(() => document.getElementById('caprun').click());
  for (let i = 0; i < 240; i++) {
    const s = await page.evaluate(() => (document.getElementById('capstatus') || {}).textContent || '').catch(() => '');
    if (/Done\./.test(s)) break;
    await new Promise(r => setTimeout(r, 500));
  }
  const rows = await page.evaluate(() => [...document.querySelectorAll('#capout .caprow')].map(r => ({
    name: (r.querySelector('.name') || {}).textContent || '',
    chip: (r.querySelector('.chip') || {}).textContent || '',
    axes: (r.querySelector('.capaxes') || {}).textContent || '',
  })));
  await page.close();
  return rows;
}

const browser = await puppeteer.launch({executablePath: CHROME, headless: 'new', userDataDir: mkdtempSync(join(tmpdir(), 'edgeai-gate1-')), args: ['--no-sandbox', '--disable-dev-shm-usage']});
let liveRows, localRows;
try {
  liveRows = await arm(browser, LIVE + '?dtype=q8&cap=24', 'live');
  localRows = await arm(browser, `http://127.0.0.1:${port}/index.html?dtype=q8&cap=24`, 'local');
} finally {
  await browser.close();
  server.kill();
}

const count = (rows, axis) => rows.filter(r => {
  if (axis === 'passed') return r.chip === 'PASS';
  if (axis === 'answered') return /answer right/.test(r.axes);
  return /format exact|sentence exact/.test(r.axes) && !/not exact/.test(r.axes);
}).length;

const table = AXES.map(a => a + ' live ' + count(liveRows, a) + '/4 vs local ' + count(localRows, a) + '/4');
const worse = AXES.filter(a => count(localRows, a) < count(liveRows, a));
const rowNote = liveRows.map((r, i) => r.name.slice(0, 22) + ' ' + r.chip + '/' + (localRows[i] || {}).chip).join(' | ');

console.log('gate 1: ' + table.join(', ') + ' (' + rowNote + ')');
if (worse.length) {
  console.log('gate 1 FAIL: the local build is lower on ' + worse.join(', ') + '. One sample per arm, so re-run once before calling it a regression; if it repeats, it is one.');
  process.exit(1);
}
console.log('gate 1 PASS: no axis is lower than the live build. One sample per arm: equal counts here are not a measurement of equality, they are the absence of a visible loss.');
