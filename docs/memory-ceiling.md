# The memory ceiling, and what it decides

**Measured (bench-028, 2026-12-12).** A loaded chat model costs about **4.3 times its weight file**
in resident memory: SmolLM2 135M q4 (180.6 MB of weights) held **768 MiB** on the live page, measured
with `performance.measureUserAgentSpecificMemory()` across four phases. The cost is paid when the
model becomes ready, is flat six seconds later, and does not grow with a generation.

**And it is not a single ratio (bench-029).** Three sizes measured the same way:

| model | weights | resident | of which WASM heap | outside the heap |
|---|---|---|---|
| MobileNetV4 classifier | ~4 MB | **54 MiB** | 23 MiB | 31 MiB |
| DistilBERT sentiment | ~65 MB | **217 MiB** | 184 MiB | 33 MiB |
| SmolLM2 135M q4 | 180.6 MB | **768 MiB** | 725 MiB | 43 MiB |

The heap dominates and grows in coarse steps; what sits outside it is roughly constant at 31-43 MiB.
That is the runtime's own JS and DOM cost, and it is where the "50 MiB floor" comes from.

The marginal cost per weight-MB **rises** with size - about 2.7 MiB per weight-MB between 4 and 65 MB,
about 4.8 between 65 and 180.6 MB - so a flat 4.3x understates large models rather than overstating
them, and extrapolating 360M from the 135M point is the optimistic end. Even the 4 MB classifier
costs 54 MiB, so roughly 50 MiB is the floor for having a runtime loaded at all.

**What that decides.**

| model | weights | resident at 4.3x | phone verdict |
|---|---|---|---|
| SmolLM2 135M q4 | 180.6 MB | **768 MiB (measured)** | phone-class, but a fifth of a 4 GB device for one tab |
| SmolLM2 360M | ~390 MB | 1.6-1.7 GiB (arithmetic, both extrapolations) | **desktop-only** until the ratio comes down |

The 360M figure is arithmetic from the measured ratio, not a measurement. It is included because the
decision it drives does not need more precision: 1.6 GiB is the regime where a mobile OS discards a
tab, and this build already shows "Model unloaded to free the phone" in practice. That message is not
a quirk - it is the OS acting on a footprint that is over budget.

**So: 135M is the phone-class model. 360M is desktop-only unless the ratio changes.** Nobody should
plan a phone release around the 360M path without a new measurement showing a lower multiplier.

**Where the copies are.** The page's own code holds no copy of the weights: it fetches the engine
(582 KB gunzipped), builds a blob worker, and transformers.js fetches the weights from Cache Storage
itself. So the multiplier is inside the runtime - a fetched buffer plus the WASM heap the session
copies into - not in application code that could simply drop a reference. That is why the lever is a
runtime-level experiment (hand the session a pre-fetched buffer and release it before instantiate, or
a runtime option that avoids the intermediate copy) rather than a small edit here.

**What would move the number.** A change that removes one copy would take the multiplier toward 2 and
change what fits on a phone: 360M at 2x is ~780 MiB, which is a tab a phone can hold. That is worth
more than any throughput number in this lane, and it is measurable with the same script.
