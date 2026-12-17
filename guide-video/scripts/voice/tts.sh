#!/usr/bin/env bash
# Narration with Kokoro, a free voice that runs on this computer: one WAV per line of voice-lines.tsv.
#   bash tts.sh <voice-lines.tsv> <outdir> [speed=1.1]
# voice-lines.tsv: id <TAB> voice <TAB> text. Ids sort in film order (l01-intro, l02-...).
# Change the pace here, with the voice's own speed: ffmpeg's atempo makes it sound like another voice.
# Existing clips are skipped: delete a clip to make it again.
set -uo pipefail
TSV="$1"; OUT="$2"; SPEED="${3:-1.1}"
VENV="$HOME/.cache/product-video/voice"
PY="$VENV/bin/python"; [ -x "$PY" ] || PY="$VENV/Scripts/python.exe"
[ -x "$PY" ] || { echo "the voice is not installed: run setup-voice.sh"; exit 1; }
export HYPERFRAMES_PYTHON="$PY"
mkdir -p "$OUT"; FAILED=0
while IFS=$'\t' read -r name voice text || [ -n "$name" ]; do
  [ -z "$name" ] && continue
  [ -s "$OUT/$name.wav" ] && { echo "skip $name"; continue; }
  # Made under a temp name, kept only if it is a playable clip.
  PART="$OUT/.$name.part.wav"; LINE="$OUT/.$name.txt"; rm -f "$PART"; printf '%s\n' "${text%$'\r'}" > "$LINE"
  msg=$(npx --yes hyperframes@0.10.19 tts --text-file "$LINE" --voice "$voice" --speed "$SPEED" --output "$PART" --json < /dev/null 2>&1); rc=$?
  rm -f "$LINE"
  dur=$(ffprobe -v error -show_entries format=duration -of csv=p=0 "$PART" 2>/dev/null)
  if [ "$rc" = 0 ] && awk -v d="${dur:-0}" 'BEGIN{exit !(d > 0.2)}'; then mv -f "$PART" "$OUT/$name.wav"; echo "$name ${dur}s"
  else FAILED=$((FAILED + 1)); echo "$name failed: $(printf '%s' "$msg" | tail -1 | head -c 300)"; rm -f "$PART"; fi
done < "$TSV"
echo "TTS_DONE, $FAILED failed"; [ "$FAILED" = 0 ]
