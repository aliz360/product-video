#!/usr/bin/env bash
# Makes a new video folder with starter files.
#   bash new-video.sh <folder>        e.g. ~/guide-videos/belmont-family-dental
set -euo pipefail
HERE="$(cd "$(dirname "$0")" && pwd)"; D="${1:?folder}"; [ -e "$D/settings.json" ] && { echo "already exists: $D"; exit 1; }
mkdir -p "$D"/{voice/raw,clips,out,final}; cp "$HERE/../templates/"* "$D/"; echo "made $D"; ls "$D"
