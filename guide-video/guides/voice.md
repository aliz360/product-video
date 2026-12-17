# Voice

Only the person's own voice, or a voice they have consent to use.

## Cartesia (cloned voice)
1. `list_voices` and show the person their voices; they pick one. Put its id and name in `settings.json` › `voice`.
2. **Test:** `text_to_speech` with one line from the script, the chosen voice, normal speed. Download the file to
   `~/Desktop/<video name> - voice test.wav` and ask them to listen. Wait for an OK.
3. **All lines:** for each line in `lines.tsv`, `text_to_speech`, then
   `bash scripts/voice/finish.sh <dir> --get <id> <download_url>`.
4. `bash scripts/voice/finish.sh <dir>`: trims, evens loudness, writes `voice/durs.json`.
5. Listen check: `node scripts/check/check-voice.mjs` runs during checks; fix a line by making it again.
- Pro (fine-tuned) voices ignore speed and volume settings. Use the model the voice was made for.

## No cloned voice yet
- **Clone (about 20 s of clear speech):** in play.cartesia.ai › Voices › Clone, record or upload, name it, then use it as above.
- **Stock Cartesia voice:** pick one from `list_voices`.
- **Free, no account:** `bash scripts/voice/tts.sh` (Kokoro). Write "Z three-sixty" for Z360.
