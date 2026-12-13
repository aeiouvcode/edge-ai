/* Gate 3, the capture half: the frames a design review is made of.

   A capture is not a review. This script does not judge anything - it puts the same four surfaces in
   front of a reviewer at two named viewports and prints where the files are. The verdict comes from
   main, and the ledger cites that verdict rather than asserting one.

   The two viewports are named on purpose, because "mobile and desktop" is not a size: 390x844 is the
   phone the card was designed on, 1280x800 is a laptop. A width that only exists in someone's memory
   is how a layout passes a review it never had.
   Exit 0 captures written, 1 a capture failed, 3 unavailable (no browser or puppeteer). */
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
const VIEWPORTS = [
  {name: 'phone-390x844', width: 390, height: 844, deviceScaleFactor: 2},
  {name: 'desktop-1280x800', width: 1280, height: 800, deviceScaleFactor: 1},
];

let puppeteer;
for (const dir of [ROOT, process.env.EDGE_PUPPETEER, '/tmp/smoke', '/tmp/smoke/node_modules']) {
  if (!dir) continue;
  try { puppeteer = (await import(pathToFileURL(createRequire(join(dir, 'noop.js')).resolve('puppeteer-core')).href)).default; break; } catch (_) {}
}
if (!puppeteer) { console.log('gate 3 UNAVAILABLE: puppeteer-core not found (set EDGE_PUPPETEER)'); process.exit(3); }
const CHROME = process.env.EDGE_CHROME || '/usr/bin/google-chrome';
if (!fs.existsSync(CHROME)) { console.log('gate 3 UNAVAILABLE: no browser at ' + CHROME); process.exit(3); }

const port = 20000 + Math.floor(Math.random() * 20000);
const server = spawn('python3', ['-m', 'http.server', String(port), '--bind', '127.0.0.1'], {cwd: ROOT, stdio: 'ignore'});
await new Promise(r => setTimeout(r, 1500));

const browser = await puppeteer.launch({executablePath: CHROME, headless: 'new', userDataDir: mkdtempSync(join(tmpdir(), 'edgeai-design-')), args: ['--no-sandbox', '--disable-dev-shm-usage']});
const written = [];
let failed = '';
try {
  for (const vp of VIEWPORTS) {
    const page = await browser.newPage();
    await page.setViewport(vp);
    await page.goto(`http://127.0.0.1:${port}/index.html?dtype=q8&cap=24`, {waitUntil: 'domcontentloaded', timeout: 60000});
    for (let i = 0; i < 40; i++) {
      const iso = await page.evaluate(() => !!(window.crossOriginIsolated && navigator.serviceWorker.controller)).catch(() => false);
      if (iso) break;
      await new Promise(r => setTimeout(r, 500));
    }
    await page.evaluate(() => { const s = document.getElementById('sessionbtn'); if (s && getComputedStyle(document.getElementById('lock')).display !== 'none') s.click(); });
    await new Promise(r => setTimeout(r, 400));

    const shot = async (label, selector) => {
      if (selector) {
        const found = await page.evaluate(sel => {
          const el = document.querySelector(sel);
          if (!el) return false;
          el.scrollIntoView({block: 'start'});
          return true;
        }, selector);
        if (!found) { failed = 'missing surface ' + selector; return; }
        await new Promise(r => setTimeout(r, 400));
      }
      const file = join(OUT, 'design-' + STAMP + '-' + vp.name + '-' + label + '.png');
      await page.screenshot({path: file});
      written.push(file);
    };

    await shot('1-top');
    await page.evaluate(() => [...document.querySelectorAll('.tabbar button')].find(x => x.textContent.trim().toLowerCase() === 'models').click());
    await new Promise(r => setTimeout(r, 400));
    await shot('2-models');
    await page.evaluate(() => [...document.querySelectorAll('.tabbar button')].find(x => x.textContent.trim().toLowerCase() === 'lab').click());
    await new Promise(r => setTimeout(r, 400));
    await shot('3-lab', '.labcard');
    await page.evaluate(() => [...document.querySelectorAll('.tabbar button')].find(x => x.textContent.trim().toLowerCase() === 'work').click());
    await new Promise(r => setTimeout(r, 400));
    await shot('4-work-empty');
    /* The work screen is empty until a model is loaded, and the composer - the thing a reader actually
       types into - only exists with one loaded. So the capture loads the smallest model and takes the
       screen a reviewer needs, rather than a frame of an empty state. */
    await page.evaluate(() => [...document.querySelectorAll('.tabbar button')].find(x => x.textContent.trim().toLowerCase() === 'models').click());
    await new Promise(r => setTimeout(r, 400));
    await page.evaluate(() => document.querySelector('.card[data-mid=chat135] .loadbtn').dispatchEvent(new MouseEvent('click', {bubbles: true, cancelable: true, view: window})));
    for (let i = 0; i < 240; i++) {
      const note = await page.evaluate(() => ((document.querySelector('.card[data-mid=chat135] .loadnote') || {}).textContent || '')).catch(() => '');
      if (/ready in|failed|error/i.test(note)) break;
      await new Promise(r => setTimeout(r, 500));
    }
    await page.evaluate(() => [...document.querySelectorAll('.tabbar button')].find(x => x.textContent.trim().toLowerCase() === 'work').click());
    await new Promise(r => setTimeout(r, 600));
    await shot('5-work-loaded');
    await page.close();
  }
} finally {
  await browser.close();
  server.kill();
}

if (failed) { console.log('gate 3 FAIL: ' + failed); process.exit(1); }
for (const f of written) console.log('  capture ' + f);
console.log('gate 3: ' + written.length + ' captures written at ' + VIEWPORTS.map(v => v.name).join(' and ') + '. These are frames, not a verdict: main reviews them, and the ledger cites that verdict with its date.');
