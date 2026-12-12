# State

**Last updated:** 2026-12-12, by the EDGE//AI lane task agent.

## The finding that outlives this build

**SmolLM2 135M continues its input; it does not follow it.** Asked to repeat a sentence exactly, it wrote
a paragraph about the sentence's subject. That single behaviour explains 0 of 6 on date extraction, 1 of
9 on a three-label classification and the arithmetic failures without needing separate causes: the model
cannot reproduce its input, and every task in the sweep requires reproducing input. Replace the model;
do not tune the prompt. Full argument, evidence table and caveats: `docs/verdict-continuation.md`.

What this build produced is a benchmark lab that found a real model defect with evidence and a
reproducible cause. The instrument is the artifact worth keeping.

## Live

- App: https://aeiouvcode.github.io/edge-ai/ · lab `/lab/` · write-up `/finding/` · tool `/check/`
- The Probe now carries the download ask as a NEXT STEP card below its own read, once per visitor,
  shown only after the probe completes and never over the result. It uses the same explicit ask as the
  shelf card and starts nothing on its own.
- Build: `1c8108d`, shell cache `edge-shell-v45`. The workbench meta line now shows the onnx file that
  was actually fetched, and says so when a requested dtype resolved to a different file.
- Everything below is pushed. Deploys go through `scripts/deploy.sh` (check → push → served-bytes
  smoke). The pre-push hook exists but this environment forces `core.hooksPath=/dev/null`, so
  `deploy.sh` is the gate that actually bites.

## Start here next run

0. **Write the exact-string assertion for the dtype note, and prove it fails.** The current check only
   asserts that a note is present, which is how "60 unavailable" passed. Assert the exact expected
   string and feed it the wrong one first, the way the mutation harness does.
1. **The pre-push gate is in place.** `scripts/fresh-origin-gate.mjs` runs inside `deploy.sh` and
   refuses the push when the document does not run on a fresh origin (cards, install line, no
   uncaught error). It was proven to fail by reintroducing the ReferenceError that killed the page
   on 2026-12-12 before it was trusted to pass.
2. **The next probe is the graceful-failure carry-over.** Unload and crash both terminate the worker,
   so the only way a grown heap survives is a load that fails inside the worker's own try/catch and
   leaves it alive. Construct that (a repo that 404s, or the sanity-probe rejection), read the heap,
   then load the 135M in that same worker. Unmeasured until then.
3. **The buffer-versus-arena question is answered** (`lab/results/bench-031-*.json`): growth lands in
   one burst after both files have arrived, not during transfer, so it is the runtime's arena and not
   a retained network buffer. Amplification is 4.0x the weights and 3.6x all fetched bytes.
4. ~~The buffer-versus-arena question~~ superseded by 3; kept for the shape of the old plan: The heap is grown, not reserved
   (`lab/results/bench-030-*`), so the 725 MiB for 180 MB of weights is either the fetched weight
   buffer living alongside the copy in the heap, or the runtime sizing its own arena. Timestamp the
   eight growth steps against the worker's own fetch events; if each step lands on a file arriving it
   is the buffer, if the steps continue after the last file it is the arena. Instruments exist.

## What is measured and settled

- **Isolation works** on the shipping page: `iso:true`, SAB available, threads on.
- **135M** 11.6-14.3 tok/s (one session), 4.5-7.7 in others; 768 MiB resident, 725 of it WASM heap.
- **360M** 0.3-2.6 tok/s; killed a desktop renderer at 91 s in this container. **Out on compute** -
  see `docs/model-verdicts.md`.
- **Quality, three runs per question, fresh chat:** 360M answered the capital of France 2/3 (Berlin
  once), 135M 0/3; both 0/3 on a one-step word problem; both 0/3 on "token" as a language-model token.
- **Memory is heap sizing, not copies.** 23/184/725 MiB of heap for 4/65/180.6 MB of weights, with
  31-43 MiB outside the heap in every case (`lab/results/bench-029-*.json`).
- **The heap follows the quantization, not one fixed expansion.** q4 (`model_q4.onnx`, 180,581,125 B)
  grows to 725 MiB in eight steps; q8 (`model_quantized.onnx`, 135,658,354 B) grows to 415 MiB in
  seven. 415 is below the 514 MiB an fp32 array of these weights needs, so the q8 path is not
  dequantizing to fp32 - and the q4 path at 725 is above it. Single runs, not a distribution
  (`lab/results/bench-032-*`). In this repo q4 is LARGER on disk than q8: 1.33 bytes per weight, a
  mixed-precision recipe.
- **fp16 cannot be requested on the wasm path.** Asking for it silently fetches the 8-bit file, which
  is why the fp16 discriminator is unrun rather than answered (`bench-032`, fp16_attempt).
- **The heap is GROWN, not reserved.** The worker asks for 16 MiB of a 4096 MiB maximum and grows in
  eight steps to 725 (182/218/291/350/420/504/604/725), identical across five runs
  (`lab/results/bench-030-*.json`). Trimming the initial request would buy nothing.
- **Unload terminates the worker, and with it the heap.** CORRECTED 2026-12-12: an earlier reading in
  this lane said the heap survived an unload and was reused by the next load. That was an instrument
  artifact - the probe reported its last reply when the terminated worker sent none. With a probe that
  requires a fresh reply, the worker is gone after unload and still gone four seconds later
  (`lab/results/bench-030-*.json`, correction block). `stopChatEngine` terminates, clears the memoised
  promise and rejects pending work.

## Known open items

- **The original LOADING-forever hang is unexplained.** It has an observed kill mode (renderer
  detach under memory pressure, `docs/observed-kill-modes.md`), a stall watchdog that now reports
  instead of hanging, a worker log, and a heartbeat. It has not been reproduced.
- **The CPU-throttle bracket is unmeasured** - three attempts, three renderer detaches, including
  one from a warm cache. Recorded as unavailable in this environment.
- **OS-level reclaim after unload is unmeasured.** RSS after unload reads far below RSS at ready, but
  the baseline in the same runs read higher still, so the attribution is unsafe
  (`lab/results/bench-030-*.json`, os_reclaim_attempt).
- **The garbage gate's 0.6 is CHOSEN, not measured** (`lab/results/bench-027-*.json`). It logs every
  decision it makes, so the first real garbage event becomes the first data point.
- **A stale service worker has hidden deployed changes four times.** Mitigations in place: mechanical
  shell-version bump in `deploy.sh`, `updateViaCache:'none'` plus `update()` on every load, and a
  harness that refuses to measure a document without its own install line.

## Conventions this lane holds to

- A commit's subject is a promise about its contents; stage by path, read `git diff --cached --stat`.
- A number carries its environment, its denominator, and what it cannot show.
- An instrument is proven to fail before it is trusted to pass.
- A status line is recomputed from current state, never carried forward.
- A chosen number is labelled chosen.
