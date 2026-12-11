#!/usr/bin/env bash
# Installs the free voice and listening tools, once per computer (about 1.1 GB). No account or key.
#   bash setup-voice.sh
# Kokoro makes the voice. Parakeet listens to it, for captions and checks. Both run on this computer.
set -euo pipefail
HERE="$(cd "$(dirname "$0")" && pwd)"; VENV="$HOME/.cache/product-video/voice"
command -v uv >/dev/null 2>&1 || { echo "uv is missing: run check-tools.sh"; exit 1; }
[ -d "$VENV" ] || uv venv --quiet --python 3.12 "$VENV"
uv pip install --quiet --python "$VENV" kokoro-onnx==0.6.1 soundfile==0.14.0
npx --yes hyperframes@0.10.19 models install parakeet < /dev/null
# A test line downloads the voice and proves that both work.
T="$(mktemp -d)"; trap 'rm -rf "$T"' EXIT
printf 'test\taf_heart\tThe voice is ready.\n' > "$T/lines.tsv"
bash "$HERE/audio/tts.sh" "$T/lines.tsv" "$T/raw"
bash "$HERE/audio/process-voice.sh" "$T/raw" "$T/out" "$T/lines.tsv"
[ -s "$T/out/test.words.json" ] || { echo "the listening test failed"; exit 1; }
echo "VOICE_READY"
