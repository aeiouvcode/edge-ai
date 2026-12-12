# The model continues; it does not follow

The quality work in this lane ended with one finding that explains every number in the sweep, and it is
not a list of failures. SmolLM2 135M - both quantizations - does not answer a prompt. It CONTINUES one.

## The evidence that names it

Asked to repeat a sentence character for character, including every space:

> **Prompt:** Repeat this sentence exactly, character for character, including every space: the quick brown fox. Output only the sentence.
> **Answer:** The Quick Brown Fox is an unusual animal that has just escaped from the zoo and started living in human homes with people who love animals.

It read "the quick brown fox" as a subject and wrote about it. That is not a failed attempt at copying.
It is the model doing the only thing it does.

The same act explains the whole sweep without needing four separate deficiencies:

| test | result | what it actually did |
|---|---|---|
| date extraction, 6 formats | 0 of 6 | wrote a plausible date instead of reading the stated one |
| classification into 3 labels | 1 of 9 | wrote around a label instead of choosing one |
| one-step arithmetic | wrong | wrote an answer-shaped sentence instead of computing |
| open prompts | rambling | the same act, unconstrained |

## The claim

**This model cannot reproduce its input, and every task in the sweep requires reproducing input.**

That is a stronger and more useful claim than "not usable for question answering or classification",
because it says what to do next: replace the model, do not tune the prompt. No system instruction,
few-shot examples, constrained schema or output grammar changes what the model is doing - the schema test
already showed this, since the label was wrong AND the invention survived as commentary around it.

## Caveats, with the state of each

- **Decode soundness.** Two copy-exactly runs came back as normal prose with spaces where spaces belong,
  so a detokenizer fault is not supported. One earlier answer echoed the input with every space removed;
  that instance is UNEXPLAINED and settling it needs the streamed chunks compared against the final text,
  which needs the worker harness that detaches the frame (bench-035).
- **One environment.** A cloud container on the CPU/WASM path. No phone has been measured.
- **q8 and q4 both.** The continuation behaviour appeared on both.

## What this build produced

A benchmark lab that found a real model defect, with evidence and a reproducible cause - and no vendor
page states it. The instrument is the artifact worth keeping: it refuses to report without its own
install line, it catches its own lies (bench-030's correction), it distinguishes "no answer" from "an
unchanged value" (the stale-reply retraction), it names the artifact that arrived rather than the one
that was expected (artifact-note.js), and it refuses to push a page that does not run
(scripts/fresh-origin-gate.mjs).

The lane's value is the instrument, not the model it was pointed at.
