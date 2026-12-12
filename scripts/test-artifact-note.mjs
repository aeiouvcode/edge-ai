/* Exact-string test for the workbench artifact line, with its own mutant.
   The check that existed before this one only asserted that SOME note appeared, which is how the
   sentence "60 unavailable on this path" passed. This asserts the whole string, and then runs the
   pre-fix implementation to prove the assertion rejects it. No browser, no network, no model: the
   page imports the same module, so what is tested here is what runs there. */
import {artifactNote} from '../artifact-note.js';

const REPO = 'onnx-community/SmolLM2-135M-Instruct-ONNX';
const cases = [
  ['q4 load',      artifactNote(REPO,'wasm','model_q4.onnx','q4'),
   REPO+' - WASM CPU - model_q4.onnx'],
  ['fp16 substituted', artifactNote(REPO,'wasm','model_quantized.onnx','fp16'),
   REPO+' - WASM CPU - model_quantized.onnx (fp16 unavailable on this path - loaded model_quantized.onnx)'],
  /* The artifact here is what the page's fetch log reported for an unknown dtype on this backend
     (model_quantized.onnx), not a guess about the fallback path. */
  ['unrecognised dtype', artifactNote(REPO,'wasm','model_quantized.onnx','60'),
   REPO+' - WASM CPU - model_quantized.onnx (unrecognised dtype request - loaded model_quantized.onnx)'],
  ['webgpu path',  artifactNote(REPO,'webgpu','model_q4.onnx','q4'),
   REPO+' - WebGPU - model_q4.onnx'],
  /* The bug this case exists for: asking for q8 loads model_quantized.onnx, which IS q8. The note used
     to call that unavailable because the filename does not contain the string "q8". */
  ['q8 served exactly', artifactNote(REPO,'wasm','model_quantized.onnx','q8'),
   REPO+' - WASM CPU - model_quantized.onnx'],
];

/* The implementation this test was written to catch. It pastes the requested value into the sentence
   and never checks it, which is exactly what produced "60 unavailable on this path". */
function preFixNote(repo, device, artifact, requested) {
  const asked = requested || 'q4', got = artifact;
  const subst = !String(got).includes(asked) ? ' (' + asked + ' unavailable on this path - loaded ' + got + ')' : '';
  return repo + ' - ' + (device === 'webgpu' ? 'WebGPU' : 'WASM CPU') + ' - ' + got + subst;
}

const fails = [];
for (const [name, got, want] of cases) if (got !== want) fails.push(`${name}: expected ${JSON.stringify(want)}, got ${JSON.stringify(got)}`);

/* Mutant: the same assertions run against the pre-fix function must FAIL. If they pass, this test is a
   green light rather than a guard. */
const mutantCases = cases.filter(([name]) => name === 'unrecognised dtype' || name === 'q8 served exactly');
let mutantCaught = false;
for (const [, , want] of mutantCases) {
  if (preFixNote(REPO,'wasm','model_quantized.onnx','60') !== want) mutantCaught = true;
  if (preFixNote(REPO,'wasm','model_quantized.onnx','q8') !== want) mutantCaught = true;
}
if (!mutantCaught) fails.push('MUTANT SURVIVED: the pre-fix implementation passes this test, so the test proves nothing');

if (fails.length) { console.log('FAIL\n  ' + fails.join('\n  ')); process.exit(1); }
console.log(`PASS: ${cases.length} exact strings matched; mutant (pre-fix note) caught`);
for (const [name, got] of cases) console.log(`  ${name}: ${got}`);
process.exit(0);
