#!/usr/bin/env python3
"""Exports the finished video: Cap renders the edit, then (for a HeyGen talking avatar) the avatar is put in
its round corner, then the delivery encode and the captions.
   python3 export.py <videoDir> [--reuse-raw]
Output: <videoDir>/final/<slug>.mp4 and <slug>.en.vtt. Needs `node build.js` first, and for a talking
avatar <videoDir>/out/avatar.mp4 (HeyGen video made from stem.wav, so it lines up from 0 s)."""
import json, os, subprocess, sys
D = os.path.abspath(sys.argv[1]); HERE = os.path.dirname(os.path.abspath(__file__))
CAP = os.environ.get('CAP_BIN', os.path.expanduser('~/.cap/bin/cap'))
S = json.load(open(f'{D}/settings.json')); T = json.load(open(f'{D}/timing.json'))
slug = S.get('slug') or os.path.basename(D); os.makedirs(f'{D}/final', exist_ok=True)
def sh(*a): subprocess.run(a, check=True)
raw = f'{D}/out/raw.mp4'
REUSE = '--reuse-raw' in sys.argv and os.path.exists(raw)  # skip the Cap render when only the avatar changed
r = subprocess.CompletedProcess([], 0, '', '') if REUSE else subprocess.run([CAP, 'export', f'{D}/edit.cap', '-o', raw, '--format', 'mp4', '--fps', '30', '--resolution', '1920x1080', '--quality', 'maximum', '--json'], capture_output=True, text=True)
if r.returncode or not os.path.exists(raw): sys.exit('CAP EXPORT FAILED ' + (r.stdout + r.stderr)[-800:])
src = raw; corner = S.get('corner', {})
if corner.get('type') == 'heygen':
    av = f'{D}/out/avatar.mp4'
    if not os.path.exists(av): sys.exit('no out/avatar.mp4: make the talking avatar from stem.wav first (guides/corner-picture.md)')
    W, H, cy = 1920, 1080, corner.get('crop_y', 0.12)
    sizes = sorted({round(c['d'] * H) // 2 * 2 for c in T['corner']}); parts = []
    # square crop around the face, then one round copy (with a white ring) per size
    fc = corner.get('face')  # optional tight crop: {"x": centre x, "y": top, "s": side} as fractions (x of width; y, s of height)
    crop = f"crop=ih*{fc['s']}:ih*{fc['s']}:iw*{fc['x']}-ih*{fc['s']}/2:ih*{fc['y']}" if fc else f"crop='min(iw,ih)':'min(iw,ih)':'(iw-min(iw,ih))/2':'(ih-min(iw,ih))*{cy}'"
    parts.append(f"[1:v]{crop},setpts=PTS-STARTPTS,split={len(sizes)}" + ''.join(f'[s{i}]' for i in range(len(sizes))))
    for i, px in enumerate(sizes):
        ring = max(6, px // 36)
        parts.append(f"[s{i}]scale={px}:{px},format=rgba,geq=r='if(lte(hypot(X-W/2,Y-H/2),W/2-{ring}),r(X,Y),255)':g='if(lte(hypot(X-W/2,Y-H/2),W/2-{ring}),g(X,Y),255)':b='if(lte(hypot(X-W/2,Y-H/2),W/2-{ring}),b(X,Y),255)':a='if(lte(hypot(X-W/2,Y-H/2),W/2),255,0)'[c{px}]")
    use = {px: sum(1 for c in T['corner'] if round(c['d'] * H) // 2 * 2 == px) for px in sizes}
    for px in sizes:
        if use[px] > 1: parts.append(f'[c{px}]split={use[px]}' + ''.join(f'[c{px}_{k}]' for k in range(use[px])))
    cur, k = '0:v', {px: 0 for px in sizes}
    for j, c in enumerate(T['corner']):
        px = round(c['d'] * H) // 2 * 2; lab = f'c{px}' if use[px] == 1 else f'c{px}_{k[px]}'; k[px] += 1
        if c.get('end'): x, y = round(0.2 * W - px / 2), round(0.5 * H - px / 2)
        elif c['side'] == 'right': x, y = round(W - 0.035 * H - px), round(H - 0.045 * H - px)
        else: x, y = round(0.035 * H), round(H - 0.045 * H - px)
        parts.append(f"[{cur}][{lab}]overlay={x}:{y}:enable='between(t,{c['from']},{c['to']})':eof_action=pass[o{j}]"); cur = f'o{j}'
    src = f'{D}/out/with-avatar.mp4'
    sh('ffmpeg', '-v', 'error', '-y', '-i', raw, '-i', av, '-filter_complex', ';'.join(parts), '-map', f'[{cur}]', '-map', '0:a', '-c:v', 'libx264', '-preset', 'fast', '-crf', '14', '-c:a', 'copy', src)
out = f'{D}/final/{slug}.mp4'
sh('ffmpeg', '-v', 'error', '-y', '-i', src, '-af', 'volume=2dB,alimiter=limit=0.84:level=disabled', '-c:v', 'libx264', '-preset', 'slow', '-crf', '19', '-pix_fmt', 'yuv420p', '-g', '60', '-c:a', 'aac', '-b:a', '192k', '-movflags', '+faststart', out)
sh('python3', f'{HERE}/captions.py', D, f'{D}/final/{slug}.en.vtt')
print('EXPORT_OK', out)
