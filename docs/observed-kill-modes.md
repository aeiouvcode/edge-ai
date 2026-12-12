# Observed kill modes

Failures this page has actually been seen to die of, as distinct from failures that have been
reasoned about. Each entry says what was observed, how, and what it does and does not establish.

## 1. Renderer detached while a 175 MB model was resident (2026-12-12)

**Observed.** Three times, in a headless Chrome container: load `chat135` (175.6 MB q4 weights) in
the page, then set `Emulation.setCPUThrottlingRate` and issue a generation. The page's frame detached
mid-run - `Attempted to use detached Frame` from the CDP layer - and a retry wrapper that re-acquired
the frame did not recover. The second attempt was made because the first had happened; the third used
a persistent browser profile, confirmed to serve the weights from Cache Storage ("CACHED" on the
card, no live download), and it detached as well.

**What it establishes.** A renderer holding this model can be killed outright under memory pressure,
with no error reaching the page's own error paths. The page's diagnostics slot shows nothing,
because the thing that would have written to it is the thing that died.

**What it does not establish.** That this is the cause of the LOADING-forever state seen earlier on
the same day. That state has not been reproduced. This is a kill mode consistent with it, observed
under a harsher condition (a throttled renderer competing with a resident model), not a
reproduction of it.

**Why it matters anyway.** It converts the open item from "unexplained hang" into "hang with an
observed kill mode, not yet reproduced in the load path". Those are different problems, and only the
second has a direction.

**The third observation narrows the direction.** The first two attempts were consistent with the
download buffer and the model being resident at the same time, which suggested reducing peak memory
during load. The third ran from a warm cache with no download competing for memory and detached
anyway, so that hypothesis is weakened: the kill correlates with a resident model plus a throttled
renderer, not with the download. Reducing peak load memory is still worth doing, but it is no longer
the explanation this evidence points at.

**Instrumentation now in place for the next occurrence.** The worker records creation, `onerror`,
`onmessageerror` and every termination with a reason; the page quotes the last three entries in its
45-second stall message along with the age of the last worker heartbeat. A worker that dies leaves
a timestamped record instead of silence.

## 2. Renderer detached during a 360M load (2026-12-12)

**Observed.** Same container, same warm profile: asked for `chat360` (390 MB of weights) through the
page's own Load button. At **91 seconds** the renderer detached and the load never reported ready.
`performance.measureUserAgentSpecificMemory()` returned null for every sample during the attempt, so
there is no peak figure for 360M - only the fact that this environment could not hold the load.

**What it establishes.** Loading 360M is not merely slow here; it kills the renderer. That is
consistent with the measured 4.3x ratio (about 1.6 GiB for 360M) and with the ceiling in
`docs/memory-ceiling.md`.

**What it does not establish.** Where the limit is. This container is not a phone and its headroom is
not the phone's; a machine with more memory might hold 360M at 1.6 GiB, while a 4 GB phone almost
certainly will not.
