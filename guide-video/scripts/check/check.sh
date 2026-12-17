#!/usr/bin/env bash
# Checks the finished video before it is handed over.
#   bash check.sh <videoDir>
# Prints: loudness and peak, black frames, long silences, the voice check (every word heard, in its caption,
# no broken pauses), and makes a contact sheet of stills (<videoDir>/final/sheet.png) to look at.
set -uo pipefail
HERE="$(cd "$(dirname "$0")" && pwd)"; D="$(cd "${1:?videoDir}" && pwd)"
SLUG=$(python3 -c "import json,os,sys; s=json.load(open(sys.argv[1]+'/settings.json')); print(s.get('slug') or os.path.basename(sys.argv[1]))" "$D")
V="$D/final/$SLUG.mp4"; VTT="$D/final/$SLUG.en.vtt"; [ -s "$V" ] || { echo "no $V"; exit 1; }
DUR=$(ffprobe -v error -show_entries format=duration -of csv=p=0 "$V")
echo "== $SLUG.mp4  $(printf '%.1f' "$DUR") s, $(ffprobe -v error -select_streams v:0 -show_entries stream=width,height,r_frame_rate -of csv=p=0 "$V")"
ffmpeg -nostdin -v info -i "$V" -vn -af ebur128=peak=true -f null - 2>&1 | awk '/Summary/{s=1} s&&/ I:/{i=$2} s&&/Peak:/{p=$2} END{printf "loudness %s LUFS (aim -14 to -16), true peak %s dBFS (aim below -1)\n", i, p}'
B=$(ffmpeg -nostdin -v info -i "$V" -vf blackdetect=d=0.3:pix_th=0.08 -an -f null - 2>&1 | grep -c black_start); echo "black stretches over 0.3 s: $B (aim 0)"
ffmpeg -nostdin -v info -i "$V" -vn -af silencedetect=n=-45dB:d=2.5 -f null - 2>&1 | grep -oE 'silence_start: [0-9.]+' | sed 's/^/long silence (over 2.5 s) at /' || true
node "$HERE/check-voice.mjs" "$V" "$VTT" --stem "$D/stem.wav" --edges vtt --out "$D/out" 2>&1 | tail -25
N=16; STEP=$(python3 -c "print($DUR/($N+1))"); rm -f "$D/final/sheet.png"
ffmpeg -nostdin -v error -i "$V" -vf "fps=1/$STEP,scale=480:-2,tile=4x4:padding=6:color=white" -frames:v 1 "$D/final/sheet.png" && echo "sheet: $D/final/sheet.png (look at it)"
