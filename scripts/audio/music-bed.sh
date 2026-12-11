#!/usr/bin/env bash
# A music bed of any length from one track.   bash music-bed.sh <out.wav> <seconds> [track URL]
# Default track: Mixkit "Raising Me Higher" by Ahjay Stelino (Mixkit Free License).
# A track fades out before its end, so the bed loops before that fade: music-loop.mjs finds the real end and
# a loop-in point on the same beat, and each loop crossfades 4 s (equal power).
# Levels are set in video.config.mjs (music:).
set -uo pipefail
OUT="$1"; SECS="${2:-150}"; URL="${3:-https://assets.mixkit.co/music/34/34.mp3}"; HERE="$(cd "$(dirname "$0")" && pwd)"
T="$(dirname "$OUT")/music-src"; mkdir -p "$T"
[ -s "$T/track.mp3" ] || curl -sSL -o "$T/track.mp3" "$URL" || { echo "download failed"; exit 1; }
ffmpeg -y -v error -i "$T/track.mp3" -ar 48000 -ac 2 "$T/track.wav"
read -r END IN < <(node "$HERE/music-loop.mjs" "$T/track.wav" 4)
# Segments: the track up to END, then (IN..END) repeated, each joined by a 4 s crossfade.
N=$(awk -v s="$SECS" -v e="$END" -v i="$IN" 'BEGIN{ n=0; len=e; while (len < s + 1) { len += (e - i) - 4; n++ } print n }')
F="[0]atrim=0:$END,asetpts=PTS-STARTPTS[a0]"
for k in $(seq 1 "$N"); do F="$F;[0]atrim=$IN:$END,asetpts=PTS-STARTPTS[s$k]"; done
PREV=a0
for k in $(seq 1 "$N"); do F="$F;[$PREV][s$k]acrossfade=d=4:c1=qsin:c2=qsin[a$k]"; PREV="a$k"; done
F="$F;[$PREV]atrim=0:$SECS[out]"
ffmpeg -y -v error -i "$T/track.wav" -filter_complex "$F" -map "[out]" -ar 48000 "$OUT"
echo "bed: $OUT ($(ffprobe -v error -show_entries format=duration -of csv=p=0 "$OUT") s, loops at ${END}s -> ${IN}s x$N)"
