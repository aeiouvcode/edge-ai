# Pre-registration: the local-file model tier

Written before the code, so the pass conditions are not chosen after the first result.

## What this tier is

A second way to fill the model slot: the user supplies a browser-ready ONNX package as files on their
own disk. The page reads those files, loads them into the same worker the remote tier uses, and the
scored card grades them exactly as it grades the built-in model. Nothing is uploaded. There is no
backend, and this tier adds none.

## The package, as measured

A real package is on disk in the container to build and test against, pulled from the public HF CDN:

| file | bytes |
| --- | --- |
| `onnx/model_quantized.onnx` | 135,658,354 |
| `tokenizer.json` | 3,522,656 |
| `tokenizer_config.json` | 3,794 |
| `config.json` | 976 |
| `generation_config.json` | 132 |
| `special_tokens_map.json` | 655 |

weights sha256 `0fab87142e3eb1fcacb881f8282e7473e62ad66920c347b81f088da6fda2da37`, ONNX magic
confirmed, config reports llama, hidden 576, 30 layers. This is the 135M q8 the page already loads
remotely, so the local tier can be compared against a known artifact rather than an unknown one.

## Pass conditions, fixed now

1. **A user file is not one file.** The input accepts a multi-file selection or a directory drop, and
   the page says so in those words next to the control. Dropping a single `.onnx` is a named refusal,
   not a failed load.
2. **Validate before loading, name what is missing.** On drop, the page lists what it received, checks
   for every required member (weights under `onnx/` or at the root, tokenizer, config, tokenizer
   config), and refuses with a sentence naming the absent member. Refusal happens at the drop, not
   after a load that fails at the end.
3. **Hash off the main thread, with progress.** The weights hash is computed in the worker over the
   whole file, chunked, and the page shows bytes hashed against bytes total. The main thread must stay
   responsive: a measured frame gap above 100 ms during hashing is a failure of this condition.
4. **Identity on every result.** Each card result and each arena column names the graded model. Built-in
   tiers by repo id and dtype; a user file by sha256 and byte size. A filename is never identity.
5. **Nothing leaves the browser.** With a user file loaded, `allowRemoteModels` is off and the network
   panel shows no request carrying weights or tokens. One request to any host during a local-tier
   generation is a failure.
6. **The card grades it.** The four tests run unchanged, and a user file that passes where the built-in
   model fails is reported as exactly that, with the hash on the row.

## What would make this measurement fail, stated in advance

- A package whose tokenizer files are present but unusable, so validation passes and the load dies late.
  The validation list above is a presence check, not a usability check; the card result is the usability
  check, and a load failure must be reported as a load failure rather than as a model that cannot answer.
- A hash that is fast only because the file was already in the page cache, making the progress bar a
  formality. The timing is recorded but is not the claim; responsiveness is.
- A local load that silently falls back to a remote fetch, which would make the privacy sentence false
  while the card still shows four rows. Condition 5 exists to catch exactly this.

## Out of scope for this step

The API-key tier and any headline copy. The slot works first.
