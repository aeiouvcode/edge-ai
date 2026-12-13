/* Secret scan: does any tracked file carry a credential?

   Scoped on purpose. It looks for the shapes a credential has when it is pasted into a file: a
   provider's token prefix, a private-key block, an assignment of a long literal to a name that says
   key, secret, token or password, and the path of the sandbox vault. It does not scan history, it
   does not look for credentials that are merely weak, and it has no advisory database, so it says
   nothing about dependency vulnerabilities.

   It never prints the matched text. A scanner that echoes the secret into a deploy log has published
   the secret, and the log is what gets forwarded. It names the file, the line and the shape.

   It skips itself: the pattern sources below contain the very prefixes it looks for, so scanning this
   file would fail every run. That exclusion is the one hole in it, and it is why the file is 100
   lines rather than a framework. */
import {readFileSync} from 'node:fs';
import {execFileSync} from 'node:child_process';

const SHAPES = [
  {name: 'github token', re: /\b(ghp|gho|ghu|ghs|ghr)_[A-Za-z0-9]{30,}/},
  {name: 'github fine-grained token', re: /\bgithub_pat_[A-Za-z0-9_]{30,}/},
  {name: 'aws access key id', re: /\bAKIA[0-9A-Z]{16}\b/},
  {name: 'private key block', re: /-----BEGIN (RSA |EC |OPENSSH |PGP )?PRIVATE KEY-----/},
  {name: 'openai-style key', re: /\bsk-[A-Za-z0-9]{32,}/},
  {name: 'google api key', re: /\bAIza[0-9A-Za-z_-]{30,}/},
  {name: 'slack token', re: /\bxox[baprs]-[0-9A-Za-z-]{10,}/},
  {name: 'literal assigned to a secret name', re: /(api[_-]?key|secret|token|passwd|password)\s*[:=]\s*['"][A-Za-z0-9_\-.]{16,}['"]/i},
  {name: 'sandbox vault path', re: /\/home\/sandbox\/\.vault\//},
];
const SKIP = new Set(['scripts/check-secrets.mjs']);

const files = execFileSync('git', ['ls-files', '-z'], {encoding: 'utf8'}).split('\0').filter(Boolean);
let scanned = 0, binary = 0, big = 0;
const hits = [];

for (const file of files) {
  if (SKIP.has(file)) continue;
  let buf;
  try { buf = readFileSync(file); } catch (_) { continue; }        // a deleted-but-tracked path
  if (buf.length > 2_000_000) { big++; continue; }
  if (buf.subarray(0, 8000).includes(0)) { binary++; continue; }    // vendor blobs, icons, the gz engine
  const text = buf.toString('utf8');
  scanned++;
  const lines = text.split('\n');
  for (const shape of SHAPES) {
    for (let i = 0; i < lines.length; i++) {
      if (shape.re.test(lines[i])) hits.push({file, line: i + 1, shape: shape.name});
    }
  }
}

if (hits.length) {
  console.error('secret scan FAIL: ' + hits.length + ' match(es). The matched text is not printed on purpose.');
  for (const h of hits) console.error('  ' + h.file + ':' + h.line + '  looks like a ' + h.shape);
  console.error('Remove the credential, rotate it, and re-run. If a match is a false positive, narrow the shape in scripts/check-secrets.mjs and say why in the commit.');
  process.exit(1);
}
console.log('secret scan PASS: ' + scanned + ' tracked text files, ' + binary + ' binary and ' + big + ' over 2 MB skipped, 0 matches');
console.log('secret scan scope: shapes only. Dependency advisories are not scanned: there is no dependency manifest in this repo and no advisory database on this machine.');
