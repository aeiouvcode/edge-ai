# Console on the isolated configuration

What the page actually logs when it runs cross-origin isolated and loads a model, captured rather than
recalled. Cloud container, headless Chrome, fresh profile, a random local origin (no service worker or
cache from an earlier run can supply the document), 411x914 at dpr 2.625, SmolLM2 135M on the CPU path.

## Capture

Twelve console lines across the whole load, from navigation to ready:

| count | type | message | what it is |
|---|---|---|---|
| 6 | verbose | `[DOM] Password field is not contained in a form` | The vault passphrase inputs are not inside a `<form>`, which is deliberate - submitting is a button, not a form post. Chrome notes it; nothing is wrong. |
| 2 | warn | `No available adapters.` | `navigator.gpu.requestAdapter()` on a headless Chrome with no GPU. On a device with WebGPU this does not appear; the probe reports the adapter it found. |
| 2 | error | `The Content Security Policy directive 'frame-ancestors' is ignored when delivered via a <meta> element.` | **A real defect, now fixed.** See below. |
| 1 | harness | `isolated=true sab=function` | The harness's own record that the document was cross-origin isolated with SharedArrayBuffer available before anything was measured. |
| 1 | harness | `load: ready in 23.6s on CPU (WASM)` | End of the load. |

No page errors. No failed requests. Nothing from the worker's own traps.

## The defect this found

The policy declared `frame-ancestors 'self'` inside a `<meta>` tag. Browsers ignore that directive in
meta, and Chrome logs an error saying so on every load - so the page carried a protection it did not
have, and every visitor's console showed a red error that was ours.

It is removed. `SECURITY.md` already said GitHub Pages cannot send headers and that framing protection
is enforced in script; the guard at the top of the module refuses to run inside a cross-origin frame,
and that is what actually protects the page. The comment left where the directive was says so, so the
next person does not add it back.

After the change the same capture has no `error` lines at all, and the pre-push gate reports "no
uncaught errors" without its console-error count.

## What this capture does not cover

A phone, WebGPU, or a cold network. The timings here are this container's; the log content is the part
that generalises, because every line above is emitted by the browser or by our own code, not by the
hardware path.
