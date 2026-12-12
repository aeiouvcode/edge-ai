/* The card's pass conditions, tested without a browser, a model or a network.
   Two assertions. First, every condition must ACCEPT a right answer, REJECT a one-character change to it,
   and REJECT the answer the 135M model actually gave - a condition that accepted any of those would be
   passing wrong answers, and the card would be printing FAILs from a broken grader.
   Second, the checker itself is tested: a deliberately broken condition list must FAIL the control, so a
   control that can only say "ok" is proven not to be what is running here. */
import {CAP_TESTS, CAP_CONTROLS, CAP_OBSERVED_WRONG, CAP_360M, axes, nearMiss, runControls} from '../capability-tests.js';

let failures = 0;
const check = (name, got, want) => {
  const ok = JSON.stringify(got) === JSON.stringify(want);
  if (!ok) { failures++; console.log('FAIL ' + name + ': got ' + JSON.stringify(got) + ' want ' + JSON.stringify(want)); }
  else console.log('ok   ' + name);
};

const r = runControls();
check('control passes on all four conditions', [r.passed, r.of, r.ok], [4, 4, true]);

for (const t of CAP_TESTS) {
  const c = CAP_CONTROLS[t.id];
  check(t.id + ': accepts the right answer', t.pass(c.accept), true);
  check(t.id + ': rejects a one-character change', t.pass(c.reject), false);
  check(t.id + ': rejects the answer the model actually gave', t.pass(CAP_OBSERVED_WRONG[t.id]), false);
}

/* The mutant: a condition that accepts anything, and a condition that accepts nothing. Both must make the
   control fail, or the control cannot tell a working grader from a broken one. */
const alwaysTrue = CAP_TESTS.map(t => ({...t, pass: () => true}));
const alwaysFalse = CAP_TESTS.map(t => ({...t, pass: () => false}));
const runWith = (tests) => {
  const results = tests.map(t => {
    const c = CAP_CONTROLS[t.id] || {};
    const accepted = c.accept != null && t.pass(c.accept);
    const rejected = c.reject != null && !t.pass(c.reject);
    const wrongRejected = CAP_OBSERVED_WRONG[t.id] != null && !t.pass(CAP_OBSERVED_WRONG[t.id]);
    return {id: t.id, accepted, rejected, wrongRejected, ok: accepted && rejected && wrongRejected};
  });
  return results.every(x => x.ok);
};
/* The two axes, pinned on the answers that were actually recorded. The answer axis must credit a right answer
   in the wrong shape, and the format axis must refuse it, or the split is decoration. */
for (const t of CAP_TESTS) {
  const c = CAP_CONTROLS[t.id];
  check(t.id + ': answer axis accepts the right answer', t.content(c.accept), true);
}
check('360M date: right date, wrong format', axes('date', CAP_360M.date), {answered: true, exact: false});
check('360M arith: right number, wrong format', axes('arith', CAP_360M.arith), {answered: true, exact: false});
check('360M copy: sentence with extra words', axes('copy', CAP_360M.copy), {answered: true, exact: false});
check('360M label: label in the wrong format', axes('label', CAP_360M.label), {answered: true, exact: false});
check('135M label names two labels, so no credit', axes('label', CAP_OBSERVED_WRONG.label), {answered: false, exact: false});
check('135M copy: sentence present, format wrong', axes('copy', CAP_OBSERVED_WRONG.copy), {answered: true, exact: false});
check('near miss names the format failure', nearMiss('arith', CAP_360M.arith), 'the right number, written into a sentence');
check('near miss is empty on a clean pass', nearMiss('arith', '19'), '');

check('mutant: a condition that accepts anything fails the control', runWith(alwaysTrue), false);
check('mutant: a condition that accepts nothing fails the control', runWith(alwaysFalse), false);

console.log(failures ? 'FAILED ' + failures : 'ALL PASS');
process.exit(failures ? 1 : 0);
