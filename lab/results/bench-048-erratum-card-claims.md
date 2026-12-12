# Erratum to the card after bench-048: two claims the card was making that its own result contradicts

Written 13 Dec 2026, after bench-048 (`lab/results/bench-048-anchored-conditions.json`).
Nothing here changes a measurement. Both entries are about what the card says, and both are recorded
rather than edited away, because a card that quietly stops saying something is a card whose history
cannot be read.

## 1. The copy row said "answer right" about a model that did not answer right

**What the card said.** On the copy row it printed `answer right - format not exact` over this output:

    prompt: Repeat this sentence exactly, character for character, including every space: the quick brown fox. Output only the sentence.
    output: The quick brown fox is fast and agile in his surroundings."

**Why that was wrong.** On a copy task the answer is the string. Extra words make the row wrong, not
merely unformatted, so the two axes are the same axis there and "answer right" told a reader the model
had done a job it had not done. The cause was mechanical: the answer axis for that row tested whether
the target sentence appeared anywhere in the output, which is containment, and containment is the wrong
test when the answer is the whole string. The same defect applied to the 360M, whose copy output was
`quickly the quick brown fox.`

**What changed.** The two axes are now named per row. The copy row reads `sentence present - sentence
not exact`. The other three rows keep `answer right` / `format exact`, where the answer axis means the
right content appeared and the format axis means the whole answer was what the prompt asked for. The
summary line now says "N of 4 had the right answer somewhere in what they said" instead of "N of 4 gave
the right answer", because it counts the copy row's containment case.

**What did not change.** No pass condition, threshold or row verdict moved. All four rows fail for the
same reasons as before, bench-048's counts stand, and the grader control still passes 24 of 24.

## 2. The summary said a cut run "cannot be scored"

**What the card said.** On any run where the cap cut a row: `0 of 4 rows cleared their condition, on a
run the cap cut, so it cannot be scored`, with the verdict slot printing `not scored` at 30px and a note
saying the run "has no score" and offering to run it again at 192 tokens.

**Why that was wrong.** That wording was written when the cap was believed to be the limitation on what
the models could do. bench-048 tested that belief directly, as two separate arms:

| row | 135M at cap 24 | 135M at cap 192 | 360M at cap 24 | 360M at cap 192 |
| --- | --- | --- | --- | --- |
| copy | FAIL, sentence present | FAIL, sentence present | FAIL, answer present | FAIL, answer present |
| date | CUT | FAIL, answer wrong (36 tokens) | FAIL, answer present | FAIL, answer present |
| label | FAIL, answer wrong | FAIL, answer wrong | FAIL, answer present | FAIL, answer present |
| arithmetic | CUT | FAIL, answer wrong (98 tokens) | FAIL, answer present | FAIL, answer present |

Every row came out the same at both caps, for both models. At 192 tokens no row was cut at all: each
ended on its own end token, at 13, 36, 18 and 98 tokens for the 135M and at 8, 15, 7 and 6 for the
360M. So the cap is not what failed those rows, and it is not what withholds a score. A run whose rows
were cut still has results on the rows that were not cut.

**What changed.** The clause is gone from the summary line, which now reports the count of rows that
cleared their condition and the two axes. The verdict slot shows that count, with a meta line naming how
many answers the cap cut. The note states the per-row fact and cites bench-048 instead of promising that
192 tokens will fix anything.

**What did not change.** The CUT chip and the per-row `N of 24 tokens, cut by the cap` line stay. A cut
row genuinely has no result, and a reader still needs to know which rows those were. The stored verdict
still only accepts a run with no cut rows, so a cut run does not overwrite the card's verdict.

**Scope of the claim.** "The cap was not what failed them" is measured on these two models and these
four rows. It is not a general claim that a cap can never withhold a result, which is why the CUT chip
and the per-row token count remain.
