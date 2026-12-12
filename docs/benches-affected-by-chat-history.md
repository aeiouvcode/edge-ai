# Which benches sent multiple prompts in one chat

The page includes the last twelve history turns in every generate request, by design. Any bench that
sent several prompts in one conversation therefore measured the model continuing a conversation, not
answering each prompt. bench-040 caught this when its first sweep produced answers like "My previous
suggestions were not working properly" and "the rules above" - the model answering the exchange rather
than the prompt.

## Affected

- **bench-037** - four prompts in one chat. Only the first (capital) is clean. The date, arithmetic and
  colour cells are contaminated and are recorded there as such.
- **bench-038** - four prompts in one chat per dtype. Only the capital row is clean; the date, arithmetic
  and colour cells were conditioned on the earlier turns.
- **bench-036** - two prompts in one chat. The second answer is conditioned on the first. It was a
  product test (does a second question work), not a quality measurement, so it stands as a test and
  not as evidence about quality.

## Not affected

- **bench-039** - the same question three times, but each run's answer is the first in its chat only if a
  new chat was started; that sweep did NOT start one, so its three runs are also conditioned on each
  other. Read it as three answers from one conversation about the capital of France, which is still
  enough to say the question is reliable but is not three independent samples.
- **bench-040 and bench-041** - a new chat before every prompt, using the page's own New chat and its
  confirm. These are the only multi-prompt benches in the lane where each cell is independent.

## The rule

A fresh chat before every prompt, or the bench measures conversation. Starting one is two clicks in the
page - New chat, then confirm - and it is now part of every sweep in this lane.
