#!/usr/bin/env bash
# After every line of <videoDir>/lines.tsv has a raw WAV in <videoDir>/voice/raw/<id>.wav:
# trims, fades and evens out each line (process-voice.sh), then writes <videoDir>/voice/durs.json
# (each line's length, which sets how long its screen stays up).
#   bash finish.sh <videoDir>
#   bash finish.sh <videoDir> --get <id> <download_url>     save one line's audio from a Cartesia link first
set -uo pipefail
HERE="$(cd "$(dirname "$0")" && pwd)"; D="$(cd "${1:?videoDir}" && pwd)"
if [ "${2:-}" = "--get" ]; then
  mkdir -p "$D/voice/raw"; curl -fsSL "${4:?url}" -o "$D/voice/raw/$3.tmp" || { echo "download failed: $3"; exit 1; }
  ffmpeg -v error -y -i "$D/voice/raw/$3.tmp" -ar 48000 -ac 1 "$D/voice/raw/$3.wav" && rm -f "$D/voice/raw/$3.tmp" && echo "got $3"; exit
fi
[ -s "$D/lines.tsv" ] || { echo "no lines.tsv"; exit 1; }
missing=$(cut -f1 "$D/lines.tsv" | while read -r id; do [ -s "$D/voice/raw/$id.wav" ] || echo "$id"; done)
[ -z "$missing" ] || { echo "missing raw audio for: $missing"; exit 1; }
rm -rf "$D/voice/clean"; bash "$HERE/process-voice.sh" "$D/voice/raw" "$D/voice/clean" "$D/lines.tsv"
python3 - "$D" <<'E'
import json,subprocess,sys,os
d=sys.argv[1]; out={}
for l in open(f'{d}/lines.tsv'):
    i=l.split('\t')[0].strip()
    if not i: continue
    f=f'{d}/voice/clean/{i}.wav'
    out[i]=round(float(subprocess.run(['ffprobe','-v','error','-show_entries','format=duration','-of','csv=p=0',f],capture_output=True,text=True).stdout),3)
json.dump(out,open(f'{d}/voice/durs.json','w'),indent=1); print('durs.json:',len(out),'lines,',round(sum(out.values()),1),'s of voice')
E
