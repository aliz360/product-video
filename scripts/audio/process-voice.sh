#!/usr/bin/env bash
# Trim silence at both ends (keeping 25 ms before the first sound and 30 ms after the last, so no word
# loses its start or end), 48 kHz mono, fade in 8 ms and out 25 ms (raw TTS clips end at -30 to -40 dB,
# and a hard clip edge ticks). Then finish-voice.mjs sets each clip to -16 LUFS with a measured gain and a
# fast limiter at -1.5 dBFS (single-pass loudnorm left short clips 2-6 LU low: the "one quiet line" fault),
# and, with the lines file,
# widens every sentence break inside a clip to at least 0.2 s of silence and saves the clip's word times
# (Parakeet, once per clip) as <outdir>/<id>.words.json for build-video.mjs and build-vtt.mjs.
# Last, it prints each clip's length and the middle of each pause (>= 80 ms under -40 dBFS): split a line
# into pieces there (video.config.mjs from/to), so each phrase starts on its own screen. build-video.mjs
# refuses a from/to with sound within 40 ms of it.
#   bash process-voice.sh <rawdir> <outdir> <voice-lines.tsv>
set -uo pipefail
RAW="$1"; OUT="$2"; TSV="${3:-}"; HERE="$(cd "$(dirname "$0")" && pwd)"; mkdir -p "$OUT"
TRIM='silenceremove=start_periods=1:start_threshold=-45dB:start_silence=0.025,areverse,silenceremove=start_periods=1:start_threshold=-45dB:start_silence=0.03,areverse'
FADE='afade=t=in:d=0.008,areverse,afade=t=in:d=0.025,areverse'
for f in "$RAW"/*.wav; do
  n=$(basename "$f")
  ffmpeg -y -v error -i "$f" -af "aresample=48000,$TRIM,$FADE" -ar 48000 -ac 1 "$OUT/$n" || { echo "ffmpeg failed on $n"; continue; }
  node "$HERE/finish-voice.mjs" "$OUT/$n" $TSV || echo "  finish-voice failed on $n"
  d=$(ffprobe -v error -show_entries format=duration -of csv=p=0 "$OUT/$n")
  cuts=$(ffmpeg -v info -i "$OUT/$n" -af silencedetect=n=-40dB:d=0.08 -f null - 2>&1 | grep -oE 'silence_(start|end): [0-9.]+' | awk '/start/{s=$2} /end/{if (s>0.05) printf "%.2f ", (s+$2)/2}')
  printf '%-22s %6.2fs   cut points (pause middles): %s\n' "${n%.wav}" "$d" "$cuts"
done
