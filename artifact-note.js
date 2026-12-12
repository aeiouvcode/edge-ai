/* The workbench line that says which artifact is running.
   Pure on purpose: it is the part of the page most able to mislead, so it can be tested in node with
   no browser, no network and no model. The first version pasted whatever string arrived into
   "X unavailable on this path", which turned a harness argument in the wrong position into the
   confident sentence "60 unavailable on this path". */
export const KNOWN_DTYPES = ['q4', 'q8', 'fp16', 'fp32', 'q4f16', 'int8', 'uint8', 'bnb4'];

export function artifactNote(repo, device, artifact, requested) {
  const got = String(artifact || '');
  const asked = String(requested || 'q4').toLowerCase();
  let note = '';
  if (!KNOWN_DTYPES.includes(asked)) note = ' (unrecognised dtype request - loaded ' + got + ')';
  else if (got && !got.includes(asked)) note = ' (' + asked + ' unavailable on this path - loaded ' + got + ')';
  const where = device === 'webgpu' ? 'WebGPU' : 'WASM CPU';
  return repo + ' - ' + where + ' - ' + got + note;
}
