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

## Plans

- `?plan=002` runs the current plan, `bench-002`: Qwen3-1.7B Q8_0 against
  Qwen3-0.6B Q8_0. It exists because `bench-001` paired 1.7B with 4B Q4_K_M and
  the 2.50 GB file crashed the renderer on a container reporting 4 GB of device
  memory, so that run produced a measurement for one model and no comparison.
  `preregistration-002.json` states the pair and the reason, and was committed
  before any 0.6B number existed.
- The default (`?plan=001`) is kept as the record of that first run.
- Every run is kept in `localStorage` in the browser that ran it and can be
  committed under `results/`.

## Quality round (`?plan=003&mode=quality`)

The committed accuracy figures in `bench-002` and `bench-003` were taken at
temperature 0, which is greedy and therefore deterministic: one run and ten runs
give the same answer at that setting, so a single run cannot say how often a
model gets a task right. `?mode=quality` re-runs the same five tasks ten times
per model at temperature 0.7, top_k 40, top_p 0.95, seeds 1000-1009 (the same
seeds for both models), 96 max tokens, and reports the pass rate per task rather
than a total out of five. `preregistration-004.json` states the design, the task
classes and the decision rule, and is pinned by SHA-256 in the page; the page
refuses to run the quality round if the addendum does not hash to the pin.

The pass rate is per task on purpose. The five tasks are not the same kind of
question: recall (capital), one-step inference (logic), multi-step arithmetic,
constrained extraction (json), and a tokenisation probe (letter count in
"strawberry", where the model sees tokens and not letters). A model that can
extract a JSON object but cannot count letters is a different product from one
that can hold a conversation.

Progress is written to `localStorage` after every generation, so a run that is
interrupted keeps the generations it completed.

## Extractor round (`?plan=003&mode=extract`)

`preregistration-005.json` sets the bar before the validator existed: the
accepted set must contain zero corrupted fields (a well-formed value that is
wrong), the validator must reject at least 90 percent of injected corruptions,
and it must not reject more than 10 percent of known-correct records. Coverage
is reported, not traded against corruption.

The run uses 40 constructed listings in six registered classes (clean, similar
names, digits inside names, case and homoglyph, competing numbers, value
absent) with per-field ground truth from the generator that wrote each input.
A deterministic validator checks the key set, the price against the
currency-marked number in the input, the model number against the input text,
and the product against the supplied catalog. A record that fails is rejected
with a reason; a rejected record is not a corrupted one. The validator's own
false accept and false reject rates are measured on a 40-record control set.

## History

This lab is a fresh build written on 2026-12-10, not a continuation of the
November EDGE//AI tree: the build sandbox that held that tree was reset, so
nothing here inherits its code, its measurements or its assumptions. The root
app at https://aeiouvcode.github.io/edge-ai/ is the earlier build and is
untouched by anything in `lab/`.
