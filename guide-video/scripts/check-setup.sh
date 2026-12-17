#!/usr/bin/env bash
# What this computer still needs before making a guide video. Prints one line per item and SETUP_OK at the end.
#   bash check-setup.sh
HERE="$(cd "$(dirname "$0")" && pwd)"; MISS=0
ok(){ echo "ok       $1"; }; miss(){ echo "MISSING  $1: $2"; MISS=1; }
[ "$(uname)" = Darwin ] && ok "Mac" || miss "Mac" "Cap editing is only tested on a Mac"
for c in node ffmpeg ffprobe python3 curl; do command -v $c >/dev/null && ok $c || miss $c "macOS: brew install $( [ $c = ffprobe ] && echo ffmpeg || echo $c)"; done
command -v uv >/dev/null && ok uv || miss uv "brew install uv (needed once for the listening tool)"
[ -x "${CAP_BIN:-$HOME/.cap/bin/cap}" ] && ok "Cap ($("${CAP_BIN:-$HOME/.cap/bin/cap}" version 2>/dev/null | head -1))" || miss "Cap" "run: curl -fsSL https://cap.so/install-cli.sh | sh   (installs Cap; the Mac may ask the user to allow it)"
[ -d "$HERE/node_modules/playwright" ] && ok "hidden browser (playwright)" || miss "hidden browser" "run: cd $HERE && npm install && npx playwright install chromium"
[ -d "$HOME/.cache/product-video/voice" ] && ok "listening tool (Parakeet) and free voice" || miss "listening tool" "run: bash $HERE/voice/setup-voice.sh   (once, about 1.1 GB)"
[ "$MISS" = 0 ] && echo SETUP_OK; exit $MISS
