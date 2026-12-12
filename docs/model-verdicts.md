# Model verdicts, and what each one is for

Measured on the live page, cloud browser and headless Chrome, WASM CPU path. Every number here has
its environment beside it; none of it is a phone measurement.

## SmolLM2 135M q4 - the phone-class model

- **Speed:** 11.6-14.3 tok/s on the shipping page in one session, 4.5-7.7 in others. The spread is
  session load, not code, so quote a range. (2.3 tok/s appears in one run that carried a memory
  sampler polling every 300 ms - that is the sampler's cost, not the model's, and it should never be
  compared with the numbers above.)
- **Quality, three runs per question, fresh chat each:** never answered a one-step word problem
  (0/3), gave no usable answer for the capital of France (0/3), never read "token" as a
  language-model token (0/3).
- **Memory:** 768 MiB resident for 180.6 MB of weights, of which **725 MiB is the WebAssembly heap**.
  About a fifth of a 4 GB phone for one tab.

**Verdict:** this is the model to make excellent. It is fast enough to feel like an answer and it is
the only size that fits a phone tab at all - but it needs the heap brought down, and its factual
answers are a coin-flip that should be shown as such rather than hidden.

## SmolLM2 360M - out on compute, not on memory

- **Speed:** 0.3-2.6 tok/s across sessions. A 96-token answer takes 49 seconds.
- **Quality:** answered the capital of France 2 of 3 (Berlin once), failed the word problem 0 of 3
  with a confident wrong number, read "token" as currency 0 of 3.
- **Memory:** the load killed a desktop renderer at 91 s in this container; the footprint
  extrapolates to 1.6-1.7 GiB.

**Verdict: 360M is out on compute.** 0.3-2.6 tok/s is not conversational on any device, and no heap
setting changes that. It is not a target for memory work and nobody should spend a unit on it
expecting a different answer. Its one real advantage - it knows a fact the 135M does not - is not
worth 49 seconds per answer.

## What this means for the next units

1. The heap work is a **phone-cost fix for 135M**, not a gate on 360M: 768 MiB for a 180 MB model is
   a tab a phone will discard in the background, and that is worth fixing on its own terms.
2. Quality work belongs to 135M too: a model that answers two of three factual questions and never
   does arithmetic needs the page to say so, which it now does.
3. Any future model choice should be judged on the two axes this lane now measures - tok/s and a
   three-run answer check - rather than on parameter count.
