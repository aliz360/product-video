# Building and rendering

The film is a HyperFrames project in `$PROJ/video/`. `build-video.mjs` writes it from `video.config.mjs`
and the footage, so edit the config and build again.

```bash
HF="npx --yes hyperframes@0.10.19"
```

## The film

1. Title card, about 4 s.
2. The recording at 1.2×, with a label as each section starts.
3. Overlays, where an idea is bigger than one screen.
4. End card with the next steps.

## Config

`$PROJ/video.config.mjs` starts as a working example. Replace everything in it.

- `scenes`, in film order: `{ mark, vo, cap }`. `cap: null` for a scene with no label.
- `pieces`, when one line covers several screens. Each piece's `from` is the previous one's `to`, at a cut
  point printed by `process-voice.sh`.
- `end.vo` is the closing line. `end.items[].at` is when the voice names each item, in seconds.
- `overlays`: `start` can follow the voice, as in `(c) => c.vo('vo-l02-settings').start + 1`. A split
  line's pieces are `vo-<line>-1`, `vo-<line>-2`.

| Overlay | Shows |
|---|---|
| `stepsCard` | Numbered steps, on the right |
| `flowIntoOne` | Up to four things flowing into one, on the right |
| `phoneScreen` | A phone sending a text or making a call, on the right |
| `devices` | The app in a browser, on an iPhone and on Android, full screen |

Each one's settings are in the comment above it in `scripts/video/overlays.mjs`. New overlays go in that file.

## Build

```bash
node $SKILL/scripts/video/build-video.mjs $PROJ
node $SKILL/scripts/video/check-flow.mjs $PROJ
(cd $PROJ/video && $HF check)
```
Fix every error and every line starting with `!`. A voice line running past its scene means recording that
scene longer, or shortening the line. From `check`, `canvas_covered`, `timeline_track_too_dense` and
`duplicate_media_discovery_risk` are expected.

`check-flow.mjs` finds:

| Finding | Fix |
|---|---|
| `PAUSE`: the voice waits over 1 s mid-line for its screen | Cut the footage before that mark, or start the piece earlier |
| `SILENCE`: over 1.6 s with nobody speaking | Cut idle footage, or start the next line sooner |
| `MID-WORD`, `DROPPED`: a piece clips or skips words | Move `from`/`to` to a cut point, and make them meet |
| `DEAD AIR`: a still picture and no voice | Cut it |
| `STILL` (warning): no movement for 4 s | Add a zoom or a cursor move |
| `DROPOUT`: voice missing from the render | Build and render again |

## Captions

```bash
node $SKILL/scripts/video/build-vtt.mjs $PROJ $PROJ/captions.en.vtt $PROJ/transcript.md
```
Read them against the script for spelling.

## Review, then render once

```bash
cd $PROJ/video
$HF snapshot --review -o snaps
$HF render -q draft -f 10 -o renders/draft.mp4
node $SKILL/scripts/video/check-flow.mjs $PROJ renders/draft.mp4
```
Look at every snapshot: the title card, each scene, each label, the start and end of each zoom and overlay,
and the end card. Fix what is wrong, build again, and look again at what changed. To re-check one stretch,
add `--start 41 --end 58` to the draft render.

Once nothing is open and `check-flow` ends `0 FAIL`, run the final render in the background:
```bash
$HF render -q delivery --video-frame-format png -o renders/final.mp4
bash $SKILL/scripts/video/encode-final.sh renders/final.mp4 $PROJ/<name>.mp4
node $SKILL/scripts/video/check-flow.mjs $PROJ $PROJ/<name>.mp4
node $SKILL/scripts/video/check-voice.mjs $PROJ/<name>.mp4 $PROJ/captions.en.vtt --project $PROJ
```
`check-voice.mjs` transcribes the finished video and compares it with the captions. It must end `0 FAIL`. For a `MISHEARD`
warning, make that line again; if it happens twice and isn't a name, rephrase it.

| Finding | Fix |
|---|---|
| `MISSING` | Build and render again |
| `OUTSIDE`, `PAUSE`, `BREAK` | Split the line at a sentence break, and run `process-voice.sh` again |
| `LOUDNESS`, `EDGE` | Run `process-voice.sh` on that clip again |

For a smaller file, add a higher quality number to `encode-final.sh`: `26` or `28` (the default is 24).
