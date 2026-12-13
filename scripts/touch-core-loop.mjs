/* Gate 5: the core loop, driven by touch, at Pixel portrait size.

   What this is. A tap here goes through the browser's own input pipeline as a touch event
   (Input.dispatchTouchEvent with touchStart/touchEnd), not a synthetic mouse click and not
   element.click(). Every control in the loop is reached that way, at 412x915 with a device pixel ratio
   of 2.625, which is Pixel portrait. Text entry uses the keyboard, because a headless browser has no
   touch keyboard; the taps are the part that touch testing is for.

   The loop: unlock the session, open the shelf, load a model by tapping its button, open the
   workbench, ask it something, and get an answer back. That is the product's core loop - if a tap
   lands on the wrong target or a control is unreachable at this width, this fails.

   The residual, stated in the line it prints: this exercises the touch path inside the page, which is
   where a double-drop lived (one tap firing two handlers). It cannot catch OS-level gesture handling -
   scroll momentum, long-press menus, two-finger zoom - because the browser here is not a phone OS.

   Frames are written for the design review, one per step.
   Exit 0 pass, 1 fail, 3 unavailable (no browser or puppeteer). */
import fs from 'node:fs';
import {spawn} from 'node:child_process';
import {mkdtempSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {createRequire} from 'node:module';
import {pathToFileURL} from 'node:url';

const ROOT = process.cwd();
const OUT = process.env.EDGE_FRAMES || '/downloads';
const STAMP = new Date().toISOString().replace(/[-:]/g, '').replace(/\..*/, 'Z');

let puppeteer;
for (const dir of [ROOT, process.env.EDGE_PUPPETEER, '/tmp/smoke', '/tmp/smoke/node_modules']) {
  if (!dir) continue;
  try { puppeteer = (await import(pathToFileURL(createRequire(join(dir, 'noop.js')).resolve('puppeteer-core')).href)).default; break; } catch (_) {}
}
if (!puppeteer) { console.log('gate 5 UNAVAILABLE: puppeteer-core not found (set EDGE_PUPPETEER)'); process.exit(3); }
const CHROME = process.env.EDGE_CHROME || '/usr/bin/google-chrome';
if (!fs.existsSync(CHROME)) { console.log('gate 5 UNAVAILABLE: no browser at ' + CHROME); process.exit(3); }

const port = 20000 + Math.floor(Math.random() * 20000);
const server = spawn('python3', ['-m', 'http.server', String(port), '--bind', '127.0.0.1'], {cwd: ROOT, stdio: 'ignore'});
await new Promise(r => setTimeout(r, 1500));

const browser = await puppeteer.launch({executablePath: CHROME, headless: 'new', userDataDir: mkdtempSync(join(tmpdir(), 'edgeai-touch-')), args: ['--no-sandbox', '--disable-dev-shm-usage']});
const frames = [];
const fails = [];
let reply = '', stats = '';
try {
  const page = await browser.newPage();
  page.on('pageerror', e => fails.push('page error: ' + String(e && e.message || e).slice(0, 160)));
  await page.setViewport({width: 412, height: 915, deviceScaleFactor: 2.625, isMobile: true, hasTouch: true});
  await page.goto(`http://127.0.0.1:${port}/index.html?dtype=q8&cap=24`, {waitUntil: 'domcontentloaded', timeout: 60000});
  for (let i = 0; i < 40; i++) {
    const iso = await page.evaluate(() => !!(window.crossOriginIsolated && navigator.serviceWorker.controller)).catch(() => false);
    if (iso) break;
    await new Promise(r => setTimeout(r, 500));
  }

  /* A tap is a real touch sequence at the centre of the element's box. It fails loudly if the element
     is missing or has no box, which is itself the finding: a control that cannot be hit cannot be
     tapped. */
  const frame = async name => {
    const file = join(OUT, 'gate5-' + STAMP + '-' + name + '.png');
    await page.screenshot({path: file});
    frames.push(file);
  };
  const tap = async (selector, label, waitMs = 400) => {
    const box = await page.evaluate(sel => {
      const el = document.querySelector(sel);
      if (!el) return null;
      const r = el.getBoundingClientRect();
      return {x: r.left + r.width / 2, y: r.top + r.height / 2, w: r.width, h: r.height, top: r.top, bottom: r.bottom};
    }, selector);
    if (!box || !box.w) { fails.push('tap target missing or zero-size: ' + label + ' (' + selector + ')'); return false; }
    if (box.bottom > 915 || box.top < 0) fails.push('tap target off-screen at 412x915: ' + label + ' (' + Math.round(box.top) + ' to ' + Math.round(box.bottom) + ')');
    await page.touchscreen.tap(box.x, box.y);
    await new Promise(r => setTimeout(r, waitMs));
    return true;
  };
  const tab = async (name, waitMs = 400) => {
    const box = await page.evaluate(n => {
      const b = [...document.querySelectorAll('.tabbar button')].find(x => x.textContent.trim().toLowerCase() === n);
      if (!b) return null;
      const r = b.getBoundingClientRect();
      return {x: r.left + r.width / 2, y: r.top + r.height / 2};
    }, name);
    if (!box) { fails.push('tab not found: ' + name); return; }
    await page.touchscreen.tap(box.x, box.y);
    await new Promise(r => setTimeout(r, waitMs));
  };

  await frame('1-loaded');

  // 1. unlock the session, if the lock is up
  const locked = await page.evaluate(() => { const l = document.getElementById('lock'); return !!l && getComputedStyle(l).display !== 'none'; });
  if (locked) await tap('#sessionbtn', 'unlock the session');
  await frame('2-unlocked');

  // 2. the shelf, and a model loaded by tapping its button
  await tab('models');
  const loadBox = await page.evaluate(() => {
    const el = document.querySelector('.card[data-mid=chat135] .loadbtn');
    if (!el) return null;
    const r = el.getBoundingClientRect();
    return {x: r.left + r.width / 2, y: r.top + r.height / 2};
  });
  if (!loadBox) {
    fails.push('no load button for the 135M card');
  } else {
    await page.evaluate(() => document.querySelector('.card[data-mid=chat135]').scrollIntoView({block: 'center'}));
    await new Promise(r => setTimeout(r, 300));
    await tap('.card[data-mid=chat135] .loadbtn', 'load the 135M model', 300);
    let note = '';
    for (let i = 0; i < 240; i++) {
      note = await page.evaluate(() => ((document.querySelector('.card[data-mid=chat135] .loadnote') || {}).textContent || '')).catch(() => '');
      if (/ready in|failed|error/i.test(note)) break;
      await new Promise(r => setTimeout(r, 500));
    }
    if (!/ready in/.test(note)) fails.push('model did not become ready after a tap: ' + note);
  }
  await frame('3-model-loaded');

  // 3. the workbench, and a question asked through the composer
  await tab('work', 600);
  await tap('#chatin', 'focus the composer', 200);
  await page.keyboard.type('Name one fruit, one word.', {delay: 12});
  await frame('4-typed');
  await tap('#chatsend', 'send the question', 400);
  /* Wait for the run to finish, not for text to appear: the thread shows a "thinking on-device..."
     placeholder as soon as send is tapped, and a gate that stops there passes on a placeholder. The
     stats line is the page's own statement that the run ended. */
  for (let i = 0; i < 240; i++) {
    stats = await page.evaluate(() => (document.getElementById('chatstats') || {}).textContent || '').catch(() => '');
    if (/tok/i.test(stats) && !/thinking/i.test(stats)) break;
    await new Promise(r => setTimeout(r, 500));
  }
  reply = await page.evaluate(() => {
    const t = document.getElementById('thread');
    if (!t) return '';
    const bubbles = [...t.querySelectorAll('*')].filter(e => e.children.length === 0 && (e.textContent || '').trim().length > 2)
      .map(e => e.textContent.trim()).filter(x => !/thinking on-device/i.test(x));
    return bubbles.length ? bubbles[bubbles.length - 1] : '';
  }).catch(() => '');
  await frame('5-replied');
  if (!reply) fails.push('no reply in the thread after tapping send');
  if (!/tok/i.test(stats) || /thinking/i.test(stats)) fails.push('the run did not finish: stats still "' + stats.slice(0, 80) + '"');
} finally {
  await browser.close();
  server.kill();
}

for (const f of frames) console.log('  frame ' + f);
if (fails.length) {
  console.log('gate 5 FAIL: ' + fails.join('; '));
  process.exit(1);
}
console.log('gate 5 PASS: the core loop ran on touch events at 412x915 dpr 2.625 - unlock, shelf, load by tap, workbench, ask, answer - with ' + frames.length + ' frames. Reply: "' + String(reply).replace(/\s+/g, ' ').slice(0, 70) + '". Stats: "' + String(stats).replace(/\s+/g, ' ').slice(0, 60) + '".  Residual: this exercises the touch path inside the page, where a double-drop lived; it cannot catch OS-level gesture handling, because this browser is not a phone OS.');
