// stop-then-load.mjs - the one assertion this lane could run without Playwright.
//
// scripts/browser-smoke.mjs encodes the same sequence for Playwright, which is not installed in
// this environment. This drives the identical sequence with puppeteer-core against a real Chrome
// so the assertion has actually executed at least once: load chat135, send a reply, press Stop,
// then press Load again and require the card to report "ready in".
//
// Status on 2026-12-12: PASSED against the live page (load 16.9s, stop reported the unload,
// recovery 16.9s). It was ALSO run with the suspected defect deliberately restored, and it still
// passed - so it has not yet been shown able to fail, and the memoised-worker-promise theory is
// not confirmed as the cause of the LOADING-forever state seen earlier that day.
//
// Requires: npm i puppeteer-core, and a Chrome at /usr/bin/google-chrome.
// Run the smoke's stop-then-load assertion for real, in a real Chrome, against the live page.
// The repo's scripts/browser-smoke.mjs encodes this sequence for Playwright; this is the same
// sequence driven by puppeteer-core so it can be executed where Chrome exists but Playwright does
// not. It prints the same pass/fail lines the smoke would.
import puppeteer from 'puppeteer-core';
import {mkdtempSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';

const BASE = 'https://aeiouvcode.github.io/edge-ai/';
const fails = [];
const log = m => console.log(m);

const profile = mkdtempSync(join(tmpdir(), 'edgeai-'));
const browser = await puppeteer.launch({
  executablePath: '/usr/bin/google-chrome',
  headless: 'new',
  userDataDir: profile,
  args: ['--no-sandbox', '--disable-dev-shm-usage', '--window-size=390,844'],
});
const page = await browser.newPage();
await page.setViewport({width: 390, height: 844});
page.on('console', m => { if (m.type() === 'error') log('  console: ' + m.text().slice(0, 160)); });

await page.goto(BASE, {waitUntil: 'domcontentloaded'});
// The page installs a service worker that adds COOP/COEP and reloads once so the document is
// cross-origin isolated. Loads before that lands fail; wait for it, as the Playwright smoke does.
let iso = false;
for (let i = 0; i < 30; i++) {
  iso = await page.evaluate(() => !!(window.crossOriginIsolated && navigator.serviceWorker.controller)).catch(() => false);
  if (iso) break;
  await new Promise(r => setTimeout(r, 1000));
}
log('isolated=' + iso);
await new Promise(r => setTimeout(r, 1500));

await page.evaluate(() => {
  const s = document.getElementById('sessionbtn');
  if (s && getComputedStyle(document.getElementById('lock')).display !== 'none') s.click();
});
await new Promise(r => setTimeout(r, 800));
await page.evaluate(() => [...document.querySelectorAll('.tabbar button')].find(b => b.textContent.trim().toLowerCase() === 'models').click());
await new Promise(r => setTimeout(r, 400));

const note = () => page.evaluate(() => (document.querySelector('.card[data-mid=chat135] .loadnote') || {}).textContent || '');
const load = async (timeoutMs, label) => {
  await page.evaluate(() => document.querySelector('.card[data-mid=chat135] .loadbtn').dispatchEvent(new MouseEvent('click', {bubbles: true, cancelable: true, view: window})));
  const t0 = Date.now();
  while (Date.now() - t0 < timeoutMs) {
    const t = (await note()).trim();
    if (/ready in/i.test(t)) { log('ok   ' + label + ': ' + t); return true; }
    if (/could not|not compatible|does not fit|missing|failed|interrupted|stopped reporting/i.test(t)) { log('FAIL ' + label + ': ' + t); return false; }
    await new Promise(r => setTimeout(r, 2000));
  }
  log('FAIL ' + label + ': no ready after ' + Math.round(timeoutMs / 1000) + 's, note="' + (await note()).trim() + '"');
  return false;
};

if (!await load(420000, 'initial load')) { fails.push('initial load'); }
else {
  // send, then Stop, then Load again - the sequence that used to leave the page on LOADING forever
  await page.evaluate(() => [...document.querySelectorAll('.tabbar button')].find(b => b.textContent.trim().toLowerCase() === 'work').click());
  await new Promise(r => setTimeout(r, 500));
  await page.evaluate(() => {
    const ta = document.getElementById('chatin');
    ta.value = 'Write a long paragraph about the sea.';
    ta.dispatchEvent(new Event('input', {bubbles: true}));
    document.getElementById('chatsend').click();
  });
  await new Promise(r => setTimeout(r, 3000));
  const label = await page.evaluate(() => document.getElementById('chatsend').textContent.trim());
  if (!/stop/i.test(label)) { fails.push('send never became Stop (got "' + label + '")'); log('FAIL send never became Stop (got "' + label + '")'); }
  else {
    await page.evaluate(() => document.getElementById('chatsend').click());
    await new Promise(r => setTimeout(r, 2500));
    const stopped = await page.evaluate(() => document.getElementById('chatstats').textContent.trim());
    if (!/unloaded/i.test(stopped)) { fails.push('stop did not report unload: ' + stopped); log('FAIL stop did not report unload: ' + stopped); }
    else {
      log('ok   stop reported: ' + stopped.slice(0, 70));
      await page.evaluate(() => [...document.querySelectorAll('.tabbar button')].find(b => b.textContent.trim().toLowerCase() === 'models').click());
      await new Promise(r => setTimeout(r, 400));
      if (!await load(180000, 'stop-then-load recovery')) fails.push('stop-then-load recovery');
    }
  }
}

await browser.close();
console.log(fails.length ? '\nFAILURES: ' + fails.join(' | ') : '\nstop-then-load assertion PASSED');
process.exit(fails.length ? 1 : 0);
