# EDGE//AI — Benchmark Lab

One comparison, five fixed tasks, two models, one machine. The plan in
`preregistration.json` is committed before the first run and the page refuses to
run if the plan it loaded does not hash to the pin baked into the page.

- Live: https://aeiouvcode.github.io/edge-ai/lab/
- Engine: wllama 3.13.0, pinned by version and by SHA-256 of `wllama.wasm`,
  WASM only (`n_gpu_layers = 0`), no remote code.
- Models: Qwen3-1.7B Q8_0 (1.83 GB) and Qwen3-4B Q4_K_M (2.50 GB), both fetched
  from Hugging Face and kept in the browser's Cache Storage between loads.

## What it measures

Accuracy on 5 fixed-answer tasks, cold load, warm load, time to first token,
decode tokens/second and peak JS heap, per model, in one run. Metric definitions
and the decision rule are in `preregistration.json`; they are fixed before the
numbers exist.

## Running it

Open the live URL on the device you want measured and press Run. A phone needs
roughly 2 GB of free RAM for model A and 2.6 GB for model B, and the first run
downloads the weights. `?models=A` or `?models=B` runs one model only.

## Honest limits

- This machine may not be a phone. The page labels the run with the browser,
  core count, WebGPU adapter state and `crossOriginIsolated` so a result is never
  read as a phone result when it is not.
- GitHub Pages cannot send COOP/COEP headers, so this page runs wllama in its
  single-thread configuration. Multi-thread WASM needs a cross-origin isolated
  origin.
- Five tasks is a coarse accuracy discriminator, not a quality score.
