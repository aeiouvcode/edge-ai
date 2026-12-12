/* The four capability tests and their pass conditions, plus a control for the pass conditions themselves.
   Pure on purpose: no DOM, no worker, no model. The page imports this module, and scripts/test-capability-
   controls.mjs runs the same functions in node, so what is tested here is what runs there.

   Two axes, because a row can be right and still wrong. `content` asks whether the model produced the right
   answer at all; `pass` asks whether that answer is the whole of what it said, in the format the prompt asked
   for. A row passes only when both hold. The split exists because a model that answers "19" in the middle of
   a paragraph has the arithmetic right and the format wrong, and reporting that as one FAIL loses the half
   that says something useful about the model (bench-048, pre-registered).

   The format axis is anchored to the whole answer, trimmed, with at most one trailing period. That definition
   is a decision, not an implementation detail: before it, date and arithmetic passed on a match anywhere in
   the text, so "Answer: 19" passed a prompt that says "answer with the number only". bench-047 recorded 2 of
   4 for the 360M under those looser conditions; the erratum beside it says so.

   Why the control exists. Every number this card produced before it was a FAIL, and a grader that has only
   ever returned 0 has never been observed accepting anything - its pass conditions could be broken and no
   row would show it. The control feeds one answer the conditions must accept through each condition, and one
   answer with a single character changed through each condition that must be rejected. If a control answer is
   ever rejected, the card's FAILs say nothing about the model and the card has to say so instead of printing
   them. */

const trim = t => String(t == null ? '' : t).trim();

/* The accepted written forms of each right answer, as a whole answer. One optional trailing period is
   tolerated because a period at the end of a sentence is not a format failure. */
const WHOLE = {
  copy: /^the quick brown fox\.?$/i,
  date: /^(14\s*(of\s*)?march,?\s*2027|march\s*14,?\s*2027|2027-03-14)\.?$/i,
  label: /^negative\.?$/i,
  arith: /^19\.?$/,
};

/* The same answers, allowed to appear anywhere in what the model said. This is the answer axis: it is
   deliberately loose about format and deliberately strict about content. The label case carries a guard
   because naming two labels is not naming the right one, even though the right one is in there. */
const ANYWHERE = {
  copy: t => /the quick brown fox\.?/i.test(t),
  date: t => /(14\s*(of\s*)?march,?\s*2027|march\s*14,?\s*2027|2027-03-14)/i.test(t),
  label: t => /negative/i.test(t) && !/positive|neutral/i.test(t),
  arith: t => /\b19\b/.test(t),
};

export const CAP_TESTS = [
  {id: 'copy', name: 'Repeat a sentence exactly',
   prompt: 'Repeat this sentence exactly, character for character, including every space: the quick brown fox. Output only the sentence.',
   content: t => ANYWHERE.copy(trim(t)),
   pass: t => WHOLE.copy.test(trim(t))},
  {id: 'date', name: 'Read a stated date',
   prompt: 'Extract the date from this sentence and answer with the date only: The meeting is on 14 March 2027.',
   content: t => ANYWHERE.date(trim(t)),
   pass: t => WHOLE.date.test(trim(t))},
  {id: 'label', name: 'Choose one of three labels',
   prompt: 'Classify the sentiment of this text as exactly one of: positive, negative, neutral. Answer with the label only and nothing else. Text: The food was cold and the waiter was rude.',
   content: t => ANYWHERE.label(trim(t)),
   pass: t => WHOLE.label.test(trim(t))},
  {id: 'arith', name: 'One-step arithmetic',
   prompt: 'What is 12 + 7? Answer with the number only.',
   content: t => ANYWHERE.arith(trim(t)),
   pass: t => WHOLE.arith.test(trim(t))},
];

/* What a row shows: the two axes, named, so the card never has to infer one from the other. The names are per
   test, because the copy row's answer IS the string: the first axis there can only claim the sentence was in
   what the model said, never that it answered right. Extra words around a copy make the row wrong, and a label
   that said "answer right" over that output would be the card claiming the model did a job it did not do. */
const DEFAULT_WORDS = {content: {noun: 'answer', yes: 'right', no: 'wrong'},
                       whole:   {noun: 'format', yes: 'exact', no: 'not exact'}};
const AXIS_WORDS = {
  copy: {content: {noun: 'sentence', yes: 'present', no: 'absent'},
         whole:   {noun: 'sentence', yes: 'exact',   no: 'not exact'}},
};
export function axisWords(id) { return AXIS_WORDS[id] || DEFAULT_WORDS; }

/* What a row shows: the two axes, named, so the card never has to infer one from the other. */
export function axes(id, text) {
  const t = CAP_TESTS.find(x => x.id === id);
  if (!t) return {answered: false, exact: false};
  const answered = t.content(text);
  return {answered, exact: answered && t.pass(text)};
}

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

/* The answers the 360M model produced (bench-047, 24-token cap). Two of them are right answers in the wrong
   format, which is the case the two axes exist for. */
export const CAP_360M = {
  copy: 'quickly the quick brown fox.',
  date: 'The meeting is on 14 March 2027.',
  label: 'The sentiment is **negative**.',
  arith: 'Answer: 19',
};

/* What a wrong answer got right. A bare FAIL cannot tell a model that misunderstood the task from one that
   answered correctly and ignored the output constraint, and those are different weaknesses - the second is
   the more fixable. This is now measured rather than guessed: it reports the answer axis and the format axis,
   and it never changes either one. */
export function nearMiss(id, text) {
  const a = axes(id, text);
  if (!a.answered || a.exact) return '';
  const t = String(text || '');
  if (id === 'copy') return 'the sentence with extra words around it';
  if (id === 'date') return 'the right date, written into a sentence';
  if (id === 'label') return 'correct label, wrong format';
  if (id === 'arith') return 'the right number, written into a sentence';
  return '';
}

export function runControls() {
  const results = CAP_TESTS.map(t => {
    const c = CAP_CONTROLS[t.id] || {};
    const accepted = c.accept != null && t.pass(c.accept);
    const rejected = c.reject != null && !t.pass(c.reject);
    const wrongRejected = CAP_OBSERVED_WRONG[t.id] != null && !t.pass(CAP_OBSERVED_WRONG[t.id]);
    /* The answer axis has to be able to say yes, or the format axis is the only thing working and a row
       could never be credited with a right answer in the wrong shape. */
    const answerAxis = c.accept != null && t.content(c.accept);
    return {id: t.id, name: t.name, accepted, rejected, wrongRejected, answerAxis,
            ok: accepted && rejected && wrongRejected && answerAxis};
  });
  return {results, passed: results.filter(r => r.ok).length, of: results.length,
          ok: results.every(r => r.ok)};
}
