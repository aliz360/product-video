---
name: product-video
description: Make a narrated screen-recording video of any web app, from script to finished MP4 with captions. It records the real app, generates the voiceover, and adds music, section labels, zooms, overlays, a title card and an end card. Use it whenever someone asks for a product demo, feature video, walkthrough, tutorial, how-to, onboarding or training video, release video, or a screen recording with voiceover. Also use it to fix, re-voice or re-record a video made this way.
---

# Product video

Turns "make a video that shows X" into a 1080p MP4 of the real app with a voiceover, plus a captions
file (VTT) and a transcript.

`$SKILL` is this folder. `$PROJ` is the video's project folder.

## Ground rules

- **Record a demo or test account.** No real customer, patient or employee details on screen, in the
  voice, or in the captions.
- **The person signs in themselves**, in the window `login.js` opens. The saved session
  (`rec/.auth/`) is a secret: use it through the scripts only.
- **Show the plan before recording** and go on once they agree.
- **Show the video before it is published or sent anywhere.**

## What good looks like

- Every phrase lands on the screen it describes.
- The voice never stops mid-sentence, and nobody waits through silence or a still picture.
- Every screen on camera is filled with realistic demo data and is the app's current version.
- Words match the buttons exactly. One idea per sentence, in plain language.
- Music stays well under the voice. Text fits its box.
- Length: a how-to 45-90 s, an overview 2-3 min.

## Steps

### 1. Set up
Ask for what isn't given: what the video shows, who will watch it, the app's URL, and the brand (name,
colours, logo).
```bash
bash $SKILL/scripts/check-tools.sh                         # lists anything missing and how to get it
bash $SKILL/scripts/setup-voice.sh                         # the first time on this computer: the free voice, a 1.1 GB download
bash $SKILL/scripts/new-project.sh <folder> <app URL>      # makes $PROJ
node $PROJ/rec/login.js                                    # only if the app needs a sign-in; run in the background
```
Put the logo in `$PROJ/video/assets/` and the brand in `$PROJ/video.config.mjs`.

### 2. Learn the app → `references/recording.md`
Run `explore.js` on every screen the video passes over and look at each picture. Note the exact labels.
List the screens that are empty or thin, and ask for demo data or fill them in the demo account.

### 3. Plan
Write `$PROJ/script.md`: one row per scene with the screen, the actions, the voice line, the section
label, and any zoom or overlay. Add the title card and end card. Show it and wait for a yes.

### 4. Voice → `references/audio.md`
Write `voice-lines.tsv`, then run `tts.sh` and `process-voice.sh`. Their output gives each line's length,
which sets how long its scene is held.

### 5. Record → `references/recording.md`
Write one clip per flow, run it, and look at its contact sheet and its picture at every mark. Join the
clips. Choose the cuts and zooms.

### 6. Build and check → `references/composition.md`
Make the music, fill in `video.config.mjs`, build, and fix every error and warning. Review snapshots and
a draft render before the final one.

### 7. Render and deliver → `references/composition.md`
Render, make the delivery file, and run both checks on it. Hand over the MP4, the captions and the
transcript. Say what was checked, and anything on screen that was staged.

## Changes afterwards

Find each timestamp they give in `rec/timing.json`, change only what they asked for, rebuild, look at
that moment again, and render. Re-record only when the screen itself must change. Re-voice only the lines
that change, with the same voice and speed.
