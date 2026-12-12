# Pre-registration: the voice path, measured by a closed loop

Written before the code, so the numbers are not chosen after the result.

## What the voice path is meant to demonstrate

Two panels on this page claim on-device speech: Whisper transcribes recorded audio, Kokoro synthesises
speech. Neither has ever been measured. The claim each one makes is not "it exists" - it is that a phone can
do speech locally, in reasonable time, at usable accuracy.

The measurement that shows it needs no microphone and no user: **synthesise a known sentence, transcribe it,
and compare the transcription to the sentence that was spoken.** The page can do both halves itself, so the
loop runs on the device, unattended, and produces two numbers per sentence - word error rate and the time each
stage took.

This is a round trip, not a field test. What it measures is whether the pair works together on this device and
how fast; what it does not measure is how either handles a real human voice in a real room. That distinction
belongs in the same sentence as the number.

## The measurement, fixed now

- Corpus: five fixed sentences, chosen for the failure modes speech models actually have - a number, a proper
  noun, a homophone pair, a short sentence, and a long one with a clause.
- Per sentence: `tts` produces audio at Kokoro's sampling rate; the page resamples to 16 kHz (Whisper's rate);
  `asr` transcribes it; WER is computed against the input sentence (substitutions + deletions + insertions over
  the reference word count, case- and punctuation-insensitive).
- Reported: WER per sentence, corpus WER, synthesis time and seconds of audio produced, transcription time and
  real-time factor (audio seconds / wall seconds), model ids for both stages, device and environment.
- Both whisper-tiny and whisper-base.en, so the numbers can be compared against each other rather than against
  a threshold invented in advance.

## Pass conditions

1. **The loop runs unattended.** One button, no microphone permission, no user input after the click.
2. **Every sentence produces a number or a stated failure.** A stage that throws is reported as a failure for
   that sentence, never silently dropped from the average.
3. **The identity of both models is on the result**, by repo id and dtype, exactly as the capability card names
   its artifact.
4. **WER is reported, not graded** - until a threshold is justified by the tiny-versus-base comparison, the card
   states the number and the model pair and does not print a pass or a fail. A threshold chosen before the
   comparison would be a guess dressed as a standard.

## What would make this measurement fail, stated in advance

- **Agreement is not accuracy.** If both models share a bias - a common mispronunciation, a number read the
  same wrong way - the loop will score it as correct because synthesis and recognition agree. The WER here is
  an upper bound on quality, not a measurement of it.
- **Synthetic speech is easier than human speech.** A TTS voice is clean, consistent and free of accent,
  background noise and disfluency. A good number here does not transfer to a phone in a room.
- **Resampling is mine, not theirs.** A linear resample from Kokoro's rate to 16 kHz can cost accuracy, and if
  it does, the number blames the models for my conversion. The resampler is recorded as part of the material.
- **Whisper hallucinates on quiet or clipped audio**, producing fluent text that was never spoken. A sentence
  whose transcription is longer than its reference is flagged, not averaged in.
- **The first run is not the run.** Both models compile on first use; the first sentence is reported separately
  from the steady-state ones.

## Out of scope

Microphone capture, streaming transcription, and any claim about a phone. Those wait for the device this page
is for, and the row stays absent until it is measured there - the same rule the 360M row follows.
