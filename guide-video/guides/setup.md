# Setup

`scripts/check-setup.sh` checks each item and prints `SETUP_OK` when all is well.

| Missing | Fix |
|---|---|
| node, ffmpeg, python3, uv | `brew install node ffmpeg python uv` (Homebrew: brew.sh). |
| Cap | The person installs it once from cap.so. The command-line tool is `~/.cap/bin/cap`. We only use that tool; the Cap window never opens. Personal use only: no Cap uploads, share links or Instant Mode without asking. |
| hidden browser | `cd scripts && npm install && npx playwright install chromium` |
| listening tool / free voice | `bash scripts/voice/setup-voice.sh` (one time, about 1 GB) |
| Cartesia (cloned voices) | Connect the Cartesia connector in Claude (Settings › Connectors), then start a new session. |
| HeyGen (talking avatar) | Optional. Connect the HeyGen connector in Claude, then start a new session. |
| Z360 demo | See [../z360/demo-workspace.md](../z360/demo-workspace.md). |

Tell the person what each fix does before running anything that installs software.
