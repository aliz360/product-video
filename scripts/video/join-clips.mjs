#!/usr/bin/env node
// Joins the recorded clips, in film order, into the one take the builder reads.
//
// Usage:  node join-clips.mjs <PROJ> [spec.json]          (spec default: <PROJ>/rec/clips/join.json)
// Each clip lives in <PROJ>/rec/clips/<clip>/ with tour-1080p.mp4 + marks.json (from the recorder).
// spec.json: the clips in film order; from/to are source seconds or a mark name (default: whole clip)
//   [
//     { "clip": "c01-search",   "from": "c01_open", "to": 24.5 },
//     { "clip": "c03-contacts", "rename": { "c03_row": "s4_row" } },
//     { "clip": "take-s5" }
//   ]
// Writes <PROJ>/video/assets/footage/tour.mp4 and <PROJ>/rec/take/marks.json (every clip's marks and
// clicks shifted to the joined timeline; capture_* marks dropped) and rec/take/clips-map.json.
// Mark names must be unique across the clips: give each clip's marks its prefix (c01_...) or rename.
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';

const [PROJ, specArg] = process.argv.slice(2);
if (!PROJ) { console.error('usage: node join-clips.mjs <PROJ> [spec.json]'); process.exit(1); }
const spec = JSON.parse(fs.readFileSync(specArg ?? path.join(PROJ, 'rec/clips/join.json'), 'utf8'));
const out = path.join(PROJ, 'video/assets/footage/tour.mp4');
const takeDir = path.join(PROJ, 'rec/take');
fs.mkdirSync(path.dirname(out), { recursive: true });
fs.mkdirSync(takeDir, { recursive: true });

const r3 = (t) => +t.toFixed(3);
const marks = {};
const clicks = [];
const map = [];
const inputs = [];
const filters = [];
let offset = 0;

spec.forEach((s, i) => {
  const dir = path.join(PROJ, 'rec/clips', s.clip);
  const m = JSON.parse(fs.readFileSync(path.join(dir, 'marks.json'), 'utf8'));
  const at = (v, dflt) => {
    if (v === undefined) return dflt;
    if (typeof v === 'number') return v;
    if (m[v] === undefined) throw new Error(`${s.clip}: no mark ${v}`);
    return m[v];
  };
  const from = at(s.from, 0);
  const to = at(s.to, m.duration);
  if (!(to > from)) throw new Error(`${s.clip}: to (${to}) must be after from (${from})`);
  inputs.push('-i', path.join(dir, 'tour-1080p.mp4'));
  filters.push(`[${i}:v]trim=start=${from}:end=${to},setpts=PTS-STARTPTS,fps=30,format=yuv420p[v${i}]`);
  for (const [k, t] of Object.entries(m)) {
    if (typeof t !== 'number' || k === 'duration' || k.startsWith('capture_') || t < from || t > to) continue;
    const name = s.rename?.[k] ?? k;
    if (marks[name] !== undefined) throw new Error(`mark ${name} appears in two clips: rename one`);
    marks[name] = r3(offset + t - from);
  }
  for (const c of m.clicks || []) if (c >= from && c <= to) clicks.push(r3(offset + c - from));
  map.push({ clip: s.clip, from, to, at: r3(offset) });
  console.log(`${s.clip.padEnd(24)} ${from.toFixed(2)}-${to.toFixed(2)}s  ->  at ${offset.toFixed(2)}s`);
  offset += to - from;
});

filters.push(`${spec.map((_, i) => `[v${i}]`).join('')}concat=n=${spec.length}:v=1:a=0[out]`);
execFileSync('ffmpeg', ['-y', '-hide_banner', '-loglevel', 'error', ...inputs,
  '-filter_complex', filters.join(';'), '-map', '[out]',
  '-c:v', 'libx264', '-preset', 'medium', '-crf', '16', '-tune', 'animation', '-movflags', '+faststart', out],
  { stdio: 'inherit' });

const sorted = Object.fromEntries(Object.entries(marks).sort((a, b) => a[1] - b[1]));
const result = { capture_start: 0, ...sorted, capture_end: r3(offset), duration: r3(offset), clicks: clicks.sort((a, b) => a - b) };
fs.writeFileSync(path.join(takeDir, 'marks.json'), JSON.stringify(result, null, 1));
fs.writeFileSync(path.join(takeDir, 'clips-map.json'), JSON.stringify(map, null, 1));
console.log(`JOINED ${spec.length} clips, ${offset.toFixed(2)} s -> ${out}`);
