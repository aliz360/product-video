#!/usr/bin/env bash
# Stills from the Cap edit at given times, as one contact sheet, without a full render.
#   bash frames.sh <videoDir> <name> "t1 t2 t3 ..."      -> <videoDir>/out/<name>.png
set -uo pipefail
D="$(cd "${1:?videoDir}" && pwd)"; N="${2:?name}"; CAP="${CAP_BIN:-$HOME/.cap/bin/cap}"
F=$(python3 -c "import sys; print(','.join(str(round(float(x)*30)) for x in sys.argv[1].split()))" "${3:?times}")
rm -f "$D/out/$N.png"; "$CAP" project frame "$D/edit.cap" --fps 30 --resolution 800x450 -o "$D/out/$N.png" --frames "$F" 2>&1 | tail -c 300; ls "$D/out/$N.png" 2>/dev/null
