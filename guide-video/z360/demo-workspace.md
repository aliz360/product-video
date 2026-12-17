# Z360 demo workspace

The demo runs in a Daytona sandbox with a copy of Z360 and made-up data. Never use a real customer workspace.

## On this Mac
- Sandbox tool: `daytona-v0` (add `~/.config/z360/hv-bin` to PATH). Sandbox id goes in `SANDBOX_ID`.
  Use only a sandbox that is yours. Stop it when done (`bash z360/sandbox.sh down`).
- The sandbox's `.env` must keep `AGENT_GATEWAY_BASE_URL=http://mock-aegra:8000/` (the mock), never staging.
- Demo login: a `.recording.env` file with `Z360_EMAIL` and `Z360_PASSWORD`, one folder above the video folder.
  Set its path in `settings.json` › `app.login_env`. Never print or read it; the recorder loads it.
- Links: `sandbox.sh links <dir>` writes signed preview links for ports 8080 and 7361 into the video folder;
  `z360/front.js` serves them to the hidden browser as `http://proxy`. Links expire; make new ones each session.

## Someone without a sandbox
Ask the Z360 team for a demo sandbox and its login. Without one, the video can't show the app.

## Known quirks
- No live AI: Zeke's replies come from the seed. A panel can stay on "Submitting answers…"; move to the answered card instead.
- Phone › Availability: the floating phone button covers "Save changes"; scroll so it's clear.
- Close any "Details" side panel before recording an Inbox scene.
