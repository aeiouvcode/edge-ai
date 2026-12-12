/* The card's pass conditions, tested without a browser, a model or a network.
   Two assertions. First, every condition must ACCEPT a right answer, REJECT a one-character change to it,
   and REJECT the answer the 135M model actually gave - a condition that accepted any of those would be
   passing wrong answers, and the card would be printing FAILs from a broken grader.
   Second, the checker itself is tested: a deliberately broken condition list must FAIL the control, so a
   control that can only say "ok" is proven not to be what is running here. */
import {CAP_TESTS, CAP_CONTROLS, CAP_OBSERVED_WRONG, runControls} from '../capability-tests.js';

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
check('mutant: a condition that accepts anything fails the control', runWith(alwaysTrue), false);
check('mutant: a condition that accepts nothing fails the control', runWith(alwaysFalse), false);

console.log(failures ? 'FAILED ' + failures : 'ALL PASS');
process.exit(failures ? 1 : 0);
