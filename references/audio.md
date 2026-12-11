# Voice and music

## Voice lines

`$PROJ/voice-lines.tsv`: one line per scene, with tabs between id, voice and text. Ids sort in film order.
```
l01-intro	af_heart	Adding a teammate takes less than a minute.
l02-settings	af_heart	Open Settings from the menu. Then choose Billing.
l09-end	af_heart	That's it. Next, set up your profile.
```
The voice is Kokoro: free, on this computer, with no account or key. Use one voice for the whole video.
`af_heart` is the default; `npx --yes hyperframes@0.10.19 tts --list` shows the others. For a person's own
voice, save each line as `raw/<id>.wav` and skip `tts.sh`.

- Short sentences, with the words that are on screen.
- End the sentence wherever the screen changes: a line can only be split at a sentence break. A phrase
  after a comma that needs its own screen gets its own line (`l05-open-1`, `l05-open-2`).
- Spell names for the ear, then list them in `$PROJ/spoken.json` so captions show the real spelling:
  `{ "Acme C R M": "AcmeCRM" }`.
- A single word can be read as a command with a pause after it ("Hold", "Save"). Write it into a phrase:
  "Select Save to finish."

## Make it

```bash
V=$PROJ/video/assets/voice
bash $SKILL/scripts/audio/tts.sh $PROJ/voice-lines.tsv $V/raw 1.1
bash $SKILL/scripts/audio/process-voice.sh $V/raw $V $PROJ/voice-lines.tsv
```
`process-voice.sh` evens out the loudness, trims and fades each clip, and puts at least 0.2 s between
sentences. For each clip it prints:
- its **length**, for the scene's `minSeconds` (length × 1.2 + 1);
- its **cut points**, the only places a line may be split;
- any words the transcription **heard differently**: re-voice or rephrase those.

To redo a line, delete its WAV in `raw/`, edit the text, and run both again. To change the pace, delete
all of `raw/` and change the speed.

## Music

```bash
bash $SKILL/scripts/audio/music-bed.sh $PROJ/video/assets/bgm/bed.wav 120     # seconds: the video's length + 5
```
The default track is free for commercial use (Mixkit Free License). For another one, add its URL as the third
argument, and check its licence. Levels are in `video.config.mjs`: 0.26 on the title card, 0.05 under the
voice, 0.2 on the end card. `music: false` leaves it out.

## Sound effects

Clicks and card sounds are added for you. An overlay can have its own: `sfx: [{ file: 'pop', at: 0.3 }]`
(`pop`, `whoosh`, `sparkle` or `click`).
