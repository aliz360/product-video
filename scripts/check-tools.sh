#!/usr/bin/env bash
# What this computer still needs before making a video.   bash check-tools.sh
MISSING=0
need() { if command -v "$1" >/dev/null 2>&1; then echo "ok       $1"; else echo "MISSING  $1: $2"; MISSING=1; fi; }
need node "install Node 22 or newer (nodejs.org)"
need ffmpeg "macOS: brew install ffmpeg. Windows: winget install Gyan.FFmpeg"
need ffprobe "comes with ffmpeg"
need curl "comes with macOS and Windows"
need uv "macOS: brew install uv. Windows: winget install astral-sh.uv"
if [ -d "$HOME/.cache/product-video/voice" ]; then echo "ok       voice"; else echo "MISSING  voice: run setup-voice.sh"; MISSING=1; fi
[ "$MISSING" = 0 ] && echo "TOOLS_OK"; exit "$MISSING"
