#!/usr/bin/env bash
# The delivery file, from the HyperFrames render: H.264 1080p 30 fps, a keyframe every 2 s (fast seeking),
# AAC 128k, faststart. Prints its size, loudness and how close it looks to the render (SSIM).
#   bash encode-final.sh <render.mp4> <out.mp4> [crf=24]        a higher CRF makes a smaller file
set -uo pipefail
IN="$1"; OUT="$2"; CRF="${3:-24}"
ffmpeg -nostdin -y -v error -i "$IN" -map 0:v:0 -map 0:a:0 -c:v libx264 -preset slow -crf "$CRF" -pix_fmt yuv420p -r 30 \
  -g 60 -keyint_min 30 -c:a aac -b:a 128k -ar 48000 -ac 2 -movflags +faststart "$OUT" || { echo "encode failed"; exit 1; }
SIZE=$(wc -c < "$OUT" | tr -d ' ')
LOUD=$(ffmpeg -nostdin -v info -i "$OUT" -vn -af ebur128=peak=true -f null - 2>&1 | awk '/Summary/{s=1} s&&/ I:/{i=$2} s&&/Peak:/{p=$2} END{printf "%s LUFS, true peak %s dBFS", i, p}')
SSIM=$(ffmpeg -nostdin -v info -i "$OUT" -i "$IN" -filter_complex "[0:v][1:v]ssim" -an -f null - 2>&1 | grep -o 'All:[0-9.]*' | tail -1)
echo "$OUT: $(awk -v s="$SIZE" 'BEGIN{printf "%.1f MB", s/1e6}'), $LOUD, SSIM $SSIM"
