# Observed kill modes

Failures this page has actually been seen to die of, as distinct from failures that have been
reasoned about. Each entry says what was observed, how, and what it does and does not establish.

## 1. Renderer detached while a 175 MB model was resident (2026-12-12)

**Observed.** Twice, in the same session, in a headless Chrome container: load `chat135`
(175.6 MB q4 weights) in the page, then set `Emulation.setCPUThrottlingRate` and issue a generation.
The page's frame detached mid-run - `Attempted to use detached Frame` from the CDP layer - and a
retry wrapper that re-acquired the frame did not recover. The second attempt was made specifically
because the first had happened.

**What it establishes.** A renderer holding this model can be killed outright under memory pressure,
with no error reaching the page's own error paths. The page's diagnostics slot shows nothing,
because the thing that would have written to it is the thing that died.

**What it does not establish.** That this is the cause of the LOADING-forever state seen earlier on
the same day. That state has not been reproduced. This is a kill mode consistent with it, observed
under a harsher condition (a throttled renderer competing with a resident model), not a
reproduction of it.

**Why it matters anyway.** It converts the open item from "unexplained hang" into "hang with an
observed kill mode, not yet reproduced in the load path". Those are different problems, and only the
second has a direction: reduce **peak** memory during load rather than average. If the download
buffer and the instantiated model are held at the same time, releasing the buffer before
instantiating - or streaming to Cache Storage and loading from there - cuts the peak. That is the
next thing to look at, before another attempt at reproducing the hang.

**Instrumentation now in place for the next occurrence.** The worker records creation, `onerror`,
`onmessageerror` and every termination with a reason; the page quotes the last three entries in its
45-second stall message along with the age of the last worker heartbeat. A worker that dies leaves
a timestamped record instead of silence.
