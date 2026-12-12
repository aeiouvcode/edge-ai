# Driving generations from a non-chat view: what is known

On 2026-12-12 a capability-suite card in the Lab view ran four generations by calling `chatRequest`
directly. The run ended with the page's frame detached. The card was reverted unshipped.

## What is established

- **The page survives ten sequential generations through the chat UI** - every one completed, no page
  error, no crash, RSS oscillating with no trend, JS heap flat (bench-043). The product is not failing
  after a few questions.
- **The detach happens only on the direct path.** It reproduced twice from the Lab view and not once
  from the chat view, in the same session, on the same build.

## What is NOT established, and what would have been wrong to assume

`chatRequest` already registers its promise in `S.chatPending` and posts to the worker, so it is not a
bare post - a guard that refuses "a call without pending machinery" would not have caught this, because
the machinery is there. The cause of the detach is therefore unestablished. It is not recorded as a
known invariant, because it is not one yet.

## What to do next

1. Reproduce with one generation from the Lab view. If that detaches, the difference is the view, not the
   count.
2. If one generation is fine, add the second and so on, capturing `pageerror`, the worker's own `fatal`
   message and the browser's crash reason at the moment of detach.
3. Until then the card should drive the chat input the way a person does, which is the path that is
   known to work, and the reason should be written on the card rather than left for the next person.
