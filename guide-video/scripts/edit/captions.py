#!/usr/bin/env python3
"""Captions (WebVTT) timed to the real voice: each line's sentences are split at its real pauses.
   python3 captions.py <videoDir> <out.vtt>
Names spelled for the ear in lines.tsv are shown with their real spelling from <videoDir>/spoken.json
({"Z three-sixty": "Z360"})."""
import json, os, re, subprocess, sys
D, OUT = sys.argv[1], sys.argv[2]
T = json.load(open(f'{D}/timing.json')); SP = json.load(open(f'{D}/spoken.json')) if os.path.exists(f'{D}/spoken.json') else {}
def pauses(f, parts, dur):
    """One real pause per sentence break: the pause nearest where that sentence should end (by its share of
    the characters), not just the longest ones (a long pause after "texts:" is not a sentence end)."""
    n = len(parts) - 1
    if n < 1: return []
    e = subprocess.run(['ffmpeg', '-hide_banner', '-i', f, '-af', 'silencedetect=n=-38dB:d=0.12', '-f', 'null', '-'], capture_output=True, text=True).stderr
    a = [float(x) for x in re.findall(r'silence_start: ([\d.]+)', e)]; b = [float(x) for x in re.findall(r'silence_end: ([\d.]+)', e)]
    g = sorted([(y - x, x, y) for x, y in zip(a, b) if x > .3 and y < dur - .2], key=lambda q: q[1])
    tot = sum(len(q) for q in parts); out = []; c = 0; lo = 0
    for j in range(n):
        c += len(parts[j]); want = dur * c / tot
        cand = [q for q in g if q[1] > lo]
        if not cand: return []
        best = min(cand, key=lambda q: abs((q[1] + q[2]) / 2 - want) - 0.5 * q[0]); out.append(best); lo = best[2]
    return out
ts = lambda x: '%02d:%02d:%06.3f' % (x // 3600, x % 3600 // 60, x % 60)
rows = []
for l in open(f'{D}/lines.tsv'):
    i, _, s = l.rstrip('\n').split('\t')[:3]
    for k, v in SP.items(): s = s.replace(k, v)
    a, d = T['V'][i], T['D'][i]
    parts = [p.strip() for p in re.split(r'(?<=[.!?])\s+', s) if p.strip()]
    G = pauses(f'{D}/voice/clean/{i}.wav', parts, d)
    if len(G) < len(parts) - 1:  # no clear pause found: one caption for the whole line
        parts, G = [' '.join(parts)], []
    x = a
    for j, p in enumerate(parts):
        last = j == len(parts) - 1
        e = a + d if last else a + G[j][1] + .08; nx = a + d if last else a + G[j][2] - .04
        if len(p) > 44:
            k = min((q for q, c in enumerate(p) if c == ' '), key=lambda q: abs(q - len(p) / 2)); p = p[:k] + '\n' + p[k + 1:]
        rows.append((x, e - .03, p)); x = nx
rows.sort()
open(OUT, 'w').write('WEBVTT\n\n' + ''.join(f'{ts(a)} --> {ts(b)}\n{p}\n\n' for a, b, p in rows))
print('captions:', len(rows), 'cues ->', OUT)
