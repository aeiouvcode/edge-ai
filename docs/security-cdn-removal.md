# Removing the CDN from the passphrase page

## The defect

`index.html` loaded `@huggingface/transformers@4.3.0` from `cdn.jsdelivr.net` through an
importmap and a `modulepreload`, and imported it statically at the top of the page module.
The static import ran on page load, before any model was used, on the same page that asks
for the vault passphrase. A compromised CDN or a poisoned package version would have
executed inside the tab that holds the key. The page's own CSP permitted the CDN, so the
policy was not a mitigation.

## The change

1. The engine is no longer imported at page load. `engine()` performs a dynamic import from
   this origin, `./vendor/transformers-4.3.0/transformers.min.js`, on first use only.
2. The importmap and the `modulepreload` link are gone.
3. `script-src` is now `'self'` plus the recomputed inline hash plus `wasm-unsafe-eval` and
   `blob:`. The CDN is gone from both `script-src` and `connect-src`.
4. `chat-worker.js` fetches the same-origin copy and still verifies its SHA-384 before
   importing it.
5. The service worker shell cache is `edge-shell-v24` and includes the vendored engine, so
   the unlock path works offline.

Until the vendored file lands, loading a model fails; the page itself, the probe and the
vault unlock work. Nothing off-origin runs on load.

## Provenance of the vendored file

Downloaded from `https://cdn.jsdelivr.net/npm/@huggingface/transformers@4.3.0/dist/transformers.min.js`
on 2026-12-11. 581,935 bytes. SHA-384
`qgXJ7dcf8bYoYbel57c9rhOd7qRdLSraaF9XvjXERQll0Pf5e/HV8CDccvn3xgTp`, identical to the hash
the page already pinned, so the file now served from this origin is the exact file the page
was already trusting.

## Secret-scanning false positive (2026-12-11)

GitHub rejected the push of that file: `Mistral AI API Key` detected at
`vendor/transformers-4.3.0/transformers.min.js` line 40, which is the minified bundle.

- Every `mistral` context in the file was read: model-type strings, export names and the
  model-class tables (`mistral`, `mistral3`, `mistral4`, `MinistralModel`,
  `MistralForCausalLM`, and so on). No key.
- The scanner matched a 32-character run inside a minified vendor bundle. It is a false
  positive in third-party code, not a secret in this repository.
- Applies to the served `index.html` sha256
  `e39a4cdcf1f4970fa60431ddb2e91b937b9afb2d0c5d569f700091da8866c915` (the version whose
  CSP still permitted the CDN) and to every later version that vendors the same bytes.
- Owner unblock link:
  https://github.com/aeiouvcode/edge-ai/security/secret-scanning/unblock-secret/3NJ9STeS05BVjPMszfAPktO4fjh

The bytes are not being altered to get past the scanner. Either the owner allows the file
once, or the file stays out of the repository and model loading stays down.
