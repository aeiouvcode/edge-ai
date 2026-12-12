// Rewrite the CSP script hash to match index.html's inline module. Run after any edit to that
// script, then check-surface.mjs to confirm. The hash is a pin: the browser refuses to execute an
// inline script whose hash is not listed, and the failure looks like an empty page, not an error.
import {readFileSync, writeFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
const path = new URL('../index.html', import.meta.url);
let html = readFileSync(path, 'utf8');
const body = html.match(/<script type="module">([\s\S]*?)<\/script>/)[1];
const hash = createHash('sha256').update(body).digest('base64');
const before = html;
html = html.replace(/'sha256-[A-Za-z0-9+/=]+'/g, `'sha256-${hash}'`);
writeFileSync(path, html);
console.log(before === html ? `unchanged sha256-${hash}` : `rewrote CSP hash to sha256-${hash}`);
