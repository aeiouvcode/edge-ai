/* The workbench line that says which artifact is running.
   Pure on purpose: it is the part of the page most able to mislead, so it can be tested in node with
   no browser, no network and no model. The first version pasted whatever string arrived into
   "X unavailable on this path", which turned a harness argument in the wrong position into the
   confident sentence "60 unavailable on this path". */
export const KNOWN_DTYPES = ['q4', 'q8', 'fp16', 'fp32', 'q4f16', 'int8', 'uint8', 'bnb4'];

/* Which dtype a resolved filename actually is. Comparing the requested dtype against the FILENAME is
   not the same test: asking for q8 loads model_quantized.onnx, and the page was reporting "q8
   unavailable on this path - loaded model_quantized.onnx" for a request that had been served exactly.
   The mapping is explicit so an unknown file falls back to the substring test rather than to a guess. */
const FILE_DTYPE = {
  'model.onnx': 'fp32', 'model_fp16.onnx': 'fp16', 'model_q4.onnx': 'q4',
  'model_q4f16.onnx': 'q4f16', 'model_quantized.onnx': 'q8', 'model_int8.onnx': 'int8',
  'model_uint8.onnx': 'uint8', 'model_bnb4.onnx': 'bnb4',
};
export function resolvedDtype(artifact) {
  return FILE_DTYPE[String(artifact || '').split('/').pop()] || '';
}

export function artifactNote(repo, device, artifact, requested) {
  const got = String(artifact || '');
  const asked = String(requested || 'q4').toLowerCase();
  let note = '';
  const resolved = resolvedDtype(got);
  if (!KNOWN_DTYPES.includes(asked)) note = ' (unrecognised dtype request - loaded ' + got + ')';
  else if (resolved ? resolved !== asked : (got && !got.includes(asked))) note = ' (' + asked + ' unavailable on this path - loaded ' + got + ')';
  const where = device === 'webgpu' ? 'WebGPU' : 'WASM CPU';
  return repo + ' - ' + where + ' - ' + got + note;
}
