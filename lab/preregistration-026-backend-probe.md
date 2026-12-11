# Pre-registration 026 - backend choice by measurement

Committed before any number for this unit exists. Nothing in this file may be edited
once the first measurement is recorded; amendments go in a new file with a stated reason.

## The question

`devPick()` (index.html) returns `webgpu` whenever the probe finds a WebGPU adapter, and
`wasm` otherwise. That is the whole rule. It measures nothing. bench-018 measured WebGPU at
0.0965 tok/s against WASM at 2.63 on the same model, prompts and session, 27x the other way,
so in the one environment where both paths were timed the default rule chooses the slower one.
bench-017 also shows the fallback is silent: the page chose WebGPU, transformers.js fell back,
and the load reported "ready in 227.3s on CPU (WASM)".

This unit makes the choice on evidence the page already produces.

## What is established, and by what

- The executed backend is reported by the worker: `chat-worker.js` sends
  `{device, model, dtype}` on the `loaded` message, and index.html stores it as
  `S.engines[task].device`. bench-017's CPU label came from this path.
- The two paths differ by more than an order of magnitude where both were measured
  (bench-018: 2.63 vs 0.0965 tok/s; bench-023: 2.4 tok/s WASM).

## The rule, fixed before measuring

1. Record the backend that ACTUALLY RAN, taken from the worker's `loaded` message, never
   the backend that was requested. If the executed device cannot be read, the probe records
   no choice at all and says so; it must not assume.
2. Rate is measured from a real generation on this device: tokens produced divided by
   seconds from first token to last. No synthetic prompt, no lab-only harness.
3. FLOOR = 1.0 tok/s, fixed now. Justification: the measured fast path is 2.4 to 2.63 and
   the measured slow path is 0.0965, a 25x gap, so any floor between 0.5 and 1.5 separates
   them; 1.0 sits in the middle of that band and is stated here before any new number.
4. If the executed rate is below FLOOR, the executed path is webgpu, and wasm has not been
   tried for this device, then unload, load the same model on wasm once, and measure again.
   Keep the faster path. If the second load fails, keep the previous choice and say so.
5. Cache `{fingerprint, backend, tps, executedBy, measuredAt, expiresAt}` in localStorage.
   Fingerprint = userAgent + hardwareConcurrency + the adapter name the probe already reads.
   Expiry 14 days, plus a visible re-measure control. One bad minute - thermal throttle,
   another tab, low power - must not pin a device to the losing path.
6. Show the switch in one line with both numbers when it happens:
   "this device is faster on the CPU path, switched - 0.0965 vs 2.63 tok/s".
   A silent optimisation that changes what the user is running is the same class of defect
   as the silent fallback that produced the 227.3s record.
7. `executedBy` records how the path was established: `worker-report` where available,
   `timing-signature` only as a cross-check, and never `requested`.

## Pass condition

The probe passes if, on a device where both paths can run, the stored backend matches the
path with the higher measured rate, the record names the method used to establish it, and
the switch line shows both numbers. It fails if any record stores the requested device as
the executed one.

## What this cannot show

Whether a real phone behaves like this environment. The only real-device evidence in the
series is the Pixel 6 Mali-G78 report in chat-worker.js, and it contains no throughput
comparison. This unit makes the question unnecessary to guess; it does not answer it for
any phone that has not run the measurement.
