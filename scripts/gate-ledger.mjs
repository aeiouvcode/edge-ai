/* The bar, as five gates, printed before anything is pushed.

   Why this exists. deploy.sh checked the cache version, the CSP surface and the served bytes, and
   reported success, while three of the five gates the bar names were never asked: no comparison
   against the live build, no design review, no real-touch run. A path that enforces a subset while
   looking like it enforces the whole thing is the defect, not the missing gate. So the five gates are
   declared here, each prints its own line, and the push stops on a gate that is missing, marked
   failed, or left unrun.

   Two verdicts are allowed:

     pass            with evidence - what was run, or what was read, and where the result lives
     not-applicable  with the reason - the gate cannot be evaluated for this change, and why

   "not run" is not a verdict. It is the absence of one, and it stops the push. That is the difference
   between a gate that was waived on the record and a gate nobody asked.

   The ledger must be updated in the deploy it describes: a stale file describing an older change is
   the same silence with more words. */
import {readFileSync} from 'node:fs';
import {execFileSync} from 'node:child_process';

const LEDGER = 'lab/gates/deploy-gates.json';

const GATES = [
  {id: 'live_build', name: 'beats the live build on every axis, no regressions'},
  {id: 'security_secrets', name: 'clean security and secret scans'},
  {id: 'design_reviews', name: 'phone and desktop design reviews'},
  {id: 'measured_numbers', name: 'measured numbers only'},
  {id: 'real_touch_core_loop', name: 'real-touch core loop at Pixel portrait'},
];

const git = (...args) => execFileSync('git', args, {encoding: 'utf8'}).trim();

let ledger;
try {
  ledger = JSON.parse(readFileSync(LEDGER, 'utf8'));
} catch (err) {
  console.error('gate ledger MISSING or unreadable: ' + LEDGER);
  console.error('Every deploy carries its own ledger. Write one with all five gates declared, commit it, and run again.');
  for (let i = 0; i < GATES.length; i++) console.error('  gate ' + (i + 1) + '/5 ' + GATES[i].name + ': NOT RUN');
  process.exit(1);
}

/* Freshness, twice: the file must be clean in the working tree, and it must have changed in the diff
   this deploy is about to push. Either check alone lets an old ledger ride along. */
const dirty = git('status', '--porcelain', '--', LEDGER);
const changedInDeploy = git('diff', '--name-only', 'origin/main...HEAD', '--', LEDGER);

let failed = false;
if (!changedInDeploy) {
  console.error('gate ledger STALE: ' + LEDGER + ' has not changed in the commits this deploy pushes.');
  console.error('A ledger describes one deploy. Update it for this change or the gates below describe a different one.');
  failed = true;
}
if (dirty) {
  console.error('gate ledger UNCOMMITTED: ' + LEDGER + ' has working-tree changes. Commit it, so the record matches what was pushed.');
  failed = true;
}

console.log('gate ledger: ' + LEDGER + ' (change: ' + (ledger.change || 'unnamed') + ')');
for (let i = 0; i < GATES.length; i++) {
  const gate = GATES[i];
  const entry = (ledger.gates || {})[gate.id];
  const label = 'gate ' + (i + 1) + '/5 ' + gate.name + ': ';
  if (!entry) {
    console.error(label + 'NOT RUN - not declared in the ledger');
    failed = true;
  } else if (entry.verdict === 'pass' && entry.evidence) {
    console.log(label + 'PASS - ' + entry.evidence);
  } else if (entry.verdict === 'not-applicable' && entry.reason) {
    console.log(label + 'NOT APPLICABLE - ' + entry.reason);
  } else if (entry.verdict === 'not-run' || !entry.verdict) {
    console.error(label + 'NOT RUN - ' + (entry.reason || 'no reason given'));
    failed = true;
  } else {
    console.error(label + 'REFUSED - a verdict needs evidence (pass) or a reason (not-applicable); got ' + JSON.stringify(entry.verdict));
    failed = true;
  }
}

/* The checks. A gate declared pass may name a script, and naming it is not running it: the script runs
   here, prints its own line, and its exit code is the gate's result. A gate that names a check and does
   not run it is the same silence this file exists to stop, so an unavailable check refuses too - the
   ledger can say not-applicable with a reason instead of pointing at something that never happened. */
const checks = GATES.filter(g => (ledger.gates || {})[g.id] && (ledger.gates[g.id] || {}).check);
if (checks.length) console.log('gate ledger: running ' + checks.length + ' declared check(s)');
for (let i = 0; i < GATES.length; i++) {
  const gate = GATES[i];
  const entry = (ledger.gates || {})[gate.id] || {};
  if (!entry.check) continue;
  const label = 'gate ' + (i + 1) + '/5 ' + gate.name + ': CHECK ';
  let code = 1;
  try {
    execFileSync('node', [entry.check], {stdio: 'inherit'});
    code = 0;
  } catch (err) {
    code = typeof err.status === 'number' ? err.status : 1;
  }
  if (code === 0) console.log(label + 'PASS - ' + entry.check);
  else if (code === 3) { console.error(label + 'UNAVAILABLE - ' + entry.check + ' could not run here; declare the gate not-applicable with a reason instead of naming a check that cannot run'); failed = true; }
  else { console.error(label + 'FAIL - ' + entry.check + ' exited ' + code); failed = true; }
}

if (failed) {
  console.error('gate ledger: REFUSING TO PUSH');
  process.exit(1);
}
console.log('gate ledger: all five gates declared, none left unrun');
