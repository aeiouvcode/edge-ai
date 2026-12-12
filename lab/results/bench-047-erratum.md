# Erratum for bench-047: its two passes were format violations

bench-047 ("360M on the capability card: the card discriminates (2 of 4)") is left exactly as recorded. This
note records what its two passes were, because the conditions that produced them have since been judged
wrong.

The date and arithmetic conditions were not anchored to the whole answer, so they passed on a match anywhere
in the text. The two rows that passed:

- date, answer "The meeting is on 14 March 2027." - the right date, written into a sentence, against a prompt
  that asks for the date only
- arithmetic, answer "Answer: 19" - the right number, written into a sentence, against a prompt that asks for
  the number only

Under conditions anchored to the whole answer (pre-registration 048) both are near misses, not passes, and
that run's 2 of 4 becomes 0 of 4 on the pass axis and 4 of 4 on the answer axis. The claim in bench-047's
title that the card discriminates is a claim about the looser conditions.

The recorded answers themselves are unaffected and are still the material bench-048 arm A is compared
against.
