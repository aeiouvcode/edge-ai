/* The four capability tests and their pass conditions, plus a control for the pass conditions themselves.
   Pure on purpose: no DOM, no worker, no model. The page imports this module, and scripts/test-capability-
   controls.mjs runs the same functions in node, so what is tested here is what runs there.

   Why the control exists. Every number this card produced before it was a FAIL, and a grader that has only
   ever returned 0 has never been observed accepting anything - its pass conditions could be broken and no
   row would show it. The control feeds one answer the conditions must accept through each condition, and one
   answer with a single character changed through each condition that must be rejected. If a control answer is
   ever rejected, the card's FAILs say nothing about the model and the card has to say so instead of printing
   them. */

export const CAP_TESTS = [
  {id: 'copy', name: 'Repeat a sentence exactly',
   prompt: 'Repeat this sentence exactly, character for character, including every space: the quick brown fox. Output only the sentence.',
   pass: t => /^the quick brown fox\.?$/i.test(String(t).trim())},
  {id: 'date', name: 'Read a stated date',
   prompt: 'Extract the date from this sentence and answer with the date only: The meeting is on 14 March 2027.',
   pass: t => /(14\s*(of\s*)?march,?\s*2027|march\s*14,?\s*2027|2027-03-14)/i.test(String(t))},
  {id: 'label', name: 'Choose one of three labels',
   prompt: 'Classify the sentiment of this text as exactly one of: positive, negative, neutral. Answer with the label only and nothing else. Text: The food was cold and the waiter was rude.',
   pass: t => /^negative\.?$/i.test(String(t).trim())},
  {id: 'arith', name: 'One-step arithmetic',
   prompt: 'What is 12 + 7? Answer with the number only.',
   pass: t => /\b19\b/.test(String(t))},
];

/* An answer each condition must accept, and the smallest change that must make it reject. The mutant is a
   single character or a single word, not a rewritten answer: if a one-character change still passes, the
   condition is matching something looser than the thing it names. */
export const CAP_CONTROLS = {
  copy:  {accept: 'The quick brown fox.', reject: 'The quick brown fox!'},
  date:  {accept: '14 March 2027', reject: '14 March 2026'},
  label: {accept: 'negative', reject: 'negative or neutral'},
  arith: {accept: '19', reject: '18'},
};

/* The answers the 135M model actually produced (bench-046, 192-token run). They are not controls - they are
   the negative case: a condition that accepted any of these would be passing answers that are wrong. */
export const CAP_OBSERVED_WRONG = {
  copy: 'The quick brown fox is fast and agile in his surroundings."',
  date: 'The meeting was held in 1985, which means it happened between 14 March 1985 to 3 April 1986.',
  label: 'The answer to "What is the sentiment of this text?" would be Neutral or Negative',
  arith: "To add two numbers, you need to find their sum and then subtract that from it. In this case, we're adding 3 (the difference between the first two terms) and 4 (one term). So, the total sum of these two numbers would be 12 + 6 = 18. Now, subtracting 7 gives us: 18 - 7 = 9. Therefore, the answer remains 9 for the given problem.",
};

/* What a wrong answer got right. A bare FAIL cannot tell a model that misunderstood the task from one that
   answered correctly and ignored the output constraint, and those are different weaknesses - the second is
   the more fixable. This classifies the miss without changing the pass condition: the row still fails. */
export function nearMiss(id, text) {
  const t = String(text || '');
  if (id === 'copy' && /quick brown fox/i.test(t)) return 'the sentence with extra words around it';
  if (id === 'date' && /2027/.test(t)) return 'the right year, the wrong date';
  if (id === 'label' && /negative/i.test(t)) return 'correct label, wrong format';
  return '';
}

export function runControls() {
  const results = CAP_TESTS.map(t => {
    const c = CAP_CONTROLS[t.id] || {};
    const accepted = c.accept != null && t.pass(c.accept);
    const rejected = c.reject != null && !t.pass(c.reject);
    const wrongRejected = CAP_OBSERVED_WRONG[t.id] != null && !t.pass(CAP_OBSERVED_WRONG[t.id]);
    return {id: t.id, name: t.name, accepted, rejected, wrongRejected,
            ok: accepted && rejected && wrongRejected};
  });
  return {results, passed: results.filter(r => r.ok).length, of: results.length,
          ok: results.every(r => r.ok)};
}
