# Pre-registration 048: anchor the pass conditions, and report answer and format separately

Written before any run of this arm. Committed before a number exists.

## The defect this fixes

Two of the four pass conditions were not anchored to the whole answer:

- date passed on any text containing `14 march 2027`, `march 14 2027` or `2027-03-14`
- arithmetic passed on any text containing the number 19

Both prompts ask for the answer and nothing else ("answer with the date only", "answer with the number
only"), so a model that wrote "Answer: 19" inside a paragraph passed a test whose own instruction it had
broken. The copy and label conditions were already anchored and could not be passed this way.

This is a defect in the grader, not a change of ambition for the card. bench-047 recorded the 360M at 2 of 4
under the looser conditions; the erratum beside that file records what the two passes actually were.

## What the conditions become

**Format axis (`pass`).** The whole answer, trimmed, must match the accepted written form with at most one
trailing period. One trailing period is tolerated because a full stop at the end of a sentence is not a
format failure; nothing else is.

| test | accepted as a whole answer |
| --- | --- |
| copy | `the quick brown fox` with an optional trailing period, case-insensitive |
| date | `14 March 2027`, `14 of March 2027`, `March 14 2027` or `2027-03-14`, optional trailing period |
| label | `negative`, optional trailing period |
| arithmetic | `19`, optional trailing period |

**Answer axis (`content`).** The right content appears anywhere in the answer, and for the label test no
competing label does. Naming two labels is not naming the right one even though the right one is in there.

A row passes only when both hold. A row that has the answer but not the format is reported as a near miss
naming the format failure, not as a bare FAIL.

## Two arms, one change each

- **Arm A: anchored conditions at cap 24.** The like-for-like comparison against bench-047, which ran the
  looser conditions at cap 24 on the same artifact. Answers "did anchoring alone move the score".
- **Arm B: anchored conditions at cap 192.** The real grading run, where a row has room to finish.

The cap does not change in either arm. A single arm that changed both would not say which change moved the
number.

## What is measured

For each arm and each artifact: rows passed (both axes), rows with the right answer, rows in the format
asked for, and the per-row answer text. Environment, engine, decode settings, cap and wall time travel with
the numbers, as they do for every bench in this lane.

## Disclosed in advance

The anchored conditions, applied offline to the answer text already recorded in bench-047 (that is
arithmetic on existing strings, not a run), give 0 of 4 passed for the 360M and 0 of 4 for the 135M, with
4 of 4 and 1 of 4 respectively on the answer axis. That is disclosed here so that when the runs report the
same thing it is a confirmation and not a surprise.

## What would make this arm not count

- If the control stops accepting a right answer or stops rejecting a one-character change, the conditions are
  wrong and the run does not count.
- If the answer axis cannot credit a right answer in the wrong shape, the split is decoration and the run
  does not count.
- If arm A's cap differs from bench-047's in any way, the comparison is void.
