---
name: guide-video
description: Make a narrated Z360 screen-recorded video, Loom style, with a cloned voice and a talking corner picture. Option A pitches Z360 to one client from their website or notes; option B is a general use-case guide (for example "Z360 for customer support at a dental practice"). Use when someone asks for a guide video, a pitch video, a demo video or a walkthrough video of Z360.
---

# Guide video

The person asking may know nothing about how videos are made. Ask only what you can't decide yourself,
explain how to get anything that's missing, and do the rest: setup, demo data, voice, recording, editing.

Everything runs hidden. Never open a browser window, Cap, Finder or any app on the person's screen.

## Steps

1. **Setup.** Run `bash scripts/check-setup.sh`. Fix what it reports with [guides/setup.md](guides/setup.md).
2. **Ask, in one message** (skip anything already given):
   - **A** (pitch to one client) or **B** (general guide)?
   - A: the client's website, name, and any files or notes. B: the use case and the kind of business.
   - **Voice:** list their Cartesia voices and let them pick. No voices: [guides/voice.md](guides/voice.md) gives the choices.
   - **Corner picture:** Zeke (default), their photo, their HeyGen avatar, or none.
3. **New folder:** `bash scripts/new-video.sh <folder>`. Put it next to the demo login file (see [z360/demo-workspace.md](z360/demo-workspace.md)), not in a temp folder.
4. **Brief:** read all the material and write `brief.md` ([guides/client-brief.md](guides/client-brief.md)).
5. **Script:** write `script.md` and `lines.tsv` ([guides/script.md](guides/script.md)).
6. **Stop. Show the brief and script and wait for approval.** Change and show again until they say yes.
7. **Voice test:** one test sentence, saved to the Desktop. Wait for their OK. Then make every line ([guides/voice.md](guides/voice.md)).
8. **Demo data and recording** ([guides/demo-data.md](guides/demo-data.md), [guides/recording.md](guides/recording.md)).
9. **Edit and corner picture** ([guides/editing.md](guides/editing.md), [guides/corner-picture.md](guides/corner-picture.md)).
10. **Check** ([guides/checks.md](guides/checks.md)), copy the video and captions to the Desktop, and ask them to watch it.
11. **Never send, upload or share the video** without a fresh yes. A video showing someone else's face or voice also needs that person's OK first.
12. Stop the demo workspace when done.

## Pace (the most common complaint)

Too fast feels rushed; too slow loses people. Both have happened. Aim for a calm, normal pace:

- Voice at normal speaking speed. Never slow it down.
- The voice covers at least **75%** of the video body. No pause between lines longer than **2.5 s**;
  most are under 1 s. `build.js` fails the build if either rule is broken.
- Cursor moves take about 0.6–0.9 s. After a result appears, hold about 1 s, not 2–3 s.
- The next line can start while an action happens, if it talks about that action.
- Cut waiting (spinners, saving, page loads) in the edit.
- Zoom only after an action has finished. Hold while the result is read, then zoom out. Never zoom mid-action.

## Rules

- Patients, customers and team members in the demo are made up. Only the client's public details may appear on screen. Private notes shape the script but never appear.
- No invented numbers (no "save 10 hours a week"). Problems are written as "could", tied to what you saw.
- Only real Z360 features ([z360/features.md](z360/features.md)). If unsure whether something exists, leave it out.
- A cloned voice or avatar is used only with that person's consent.
- If you find a Z360 bug while recording, work around it and tell the person. Don't fix Z360 code.
