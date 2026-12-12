# State

**Last updated:** 2026-12-12, by the EDGE//AI lane task agent.

## Live

- App: https://aeiouvcode.github.io/edge-ai/ · lab `/lab/` · write-up `/finding/` · tool `/check/`
- Everything below is pushed. Deploys go through `scripts/deploy.sh` (check → push → served-bytes
  smoke). The pre-push hook exists but this environment forces `core.hooksPath=/dev/null`, so
  `deploy.sh` is the gate that actually bites.

## Start here next run

1. **The measurement harness is the first unit.** `heap2.mjs` in the session workspace verifies that
   the deployed document is the one in the browser (it refuses to report if the instrument's own
   install line is missing) - that shape belongs in `scripts/`, and the old reload-chaining harness
   should go. Nothing this lane measures is trustworthy until the verifier is in the repo.
2. Then the remaining measurement: nothing outstanding on memory. The heap split is done for all
   three models.

## What is measured and settled

- **Isolation works** on the shipping page: `iso:true`, SAB available, threads on.
- **135M** 11.6-14.3 tok/s (one session), 4.5-7.7 in others; 768 MiB resident, 725 of it WASM heap.
- **360M** 0.3-2.6 tok/s; killed a desktop renderer at 91 s in this container. **Out on compute** -
  see `docs/model-verdicts.md`.
- **Quality, three runs per question, fresh chat:** 360M answered the capital of France 2/3 (Berlin
  once), 135M 0/3; both 0/3 on a one-step word problem; both 0/3 on "token" as a language-model token.
- **Memory is heap sizing, not copies.** 23/184/725 MiB of heap for 4/65/180.6 MB of weights, with
  31-43 MiB outside the heap in every case (`lab/results/bench-029-*.json`).

## Known open items

- **The original LOADING-forever hang is unexplained.** It has an observed kill mode (renderer
  detach under memory pressure, `docs/observed-kill-modes.md`), a stall watchdog that now reports
  instead of hanging, a worker log, and a heartbeat. It has not been reproduced.
- **The CPU-throttle bracket is unmeasured** - three attempts, three renderer detaches, including
  one from a warm cache. Recorded as unavailable in this environment.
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
