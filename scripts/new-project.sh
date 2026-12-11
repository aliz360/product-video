#!/usr/bin/env bash
# Sets up a video project.   bash new-project.sh <folder> <app URL>
set -euo pipefail
PROJ="${1:?folder}"; URL="${2:?app URL, e.g. https://app.example.com}"; SKILL="$(cd "$(dirname "$0")/.." && pwd)"
[ -e "$PROJ/project.json" ] && { echo "$PROJ is already a project"; exit 1; }
mkdir -p "$PROJ/rec/clips" "$PROJ/rec/take"; PROJ="$(cd "$PROJ" && pwd)"
cp "$SKILL/scripts/recorder/"*.js "$PROJ/rec/"
cp "$SKILL/assets/project/video.config.mjs" "$PROJ/"
sed "s|__BASE_URL__|$URL|" "$SKILL/assets/project/project.json" > "$PROJ/project.json"
printf '.auth/\nnode_modules/\nvideo/\nrec/clips/\nrec/take/\nrec/explore*/\n*.mp4\n*.wav\n' > "$PROJ/.gitignore"
cd "$PROJ"
printf '{ "name": "product-video-project", "private": true }\n' > package.json
npm install --silent --no-fund --no-audit playwright
npx playwright install chromium
npx --yes hyperframes@0.10.19 init video --example blank --resolution landscape --non-interactive --skip-skills
mkdir -p video/assets/{footage,voice,bgm,sfx} video/compositions
cp "$SKILL/assets/sfx/"*.mp3 video/assets/sfx/
echo "PROJECT_READY $PROJ"
