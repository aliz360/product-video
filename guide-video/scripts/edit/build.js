// Builds the Cap edit for a video, from its recorded scenes, voice lines and edit.json.
//   node build.js <videoDir> [--join]
// --join (first time, and after any re-recording) joins the scene clips into one source video, so source time
// = video time. Then it writes <videoDir>/edit.cap (zooms, voice, sounds, labels, corner picture, end card),
// <videoDir>/timing.json and <videoDir>/stem.wav (the voice alone, for the talking avatar and the checks).
// Cap is driven by its command line only: the Cap window never opens.
const { execFileSync } = require('child_process');
const fs = require('fs');
const path = require('path');
const DIR = path.resolve(process.argv[2] || '');
const JOIN = process.argv.includes('--join');
const SKILL = path.resolve(__dirname, '../..');
const CAP = process.env.CAP_BIN || `${process.env.HOME}/.cap/bin/cap`;
const P = path.join(DIR, 'edit.cap');
const rd = (f) => JSON.parse(fs.readFileSync(path.join(DIR, f), 'utf8'));
const S = rd('settings.json'), E = rd('edit.json'), D = rd('voice/durs.json');
const LINES = fs.readFileSync(path.join(DIR, 'lines.tsv'), 'utf8').trim().split('\n').map((l) => l.split('\t')[0]);
const run = (...a) => JSON.parse(execFileSync(CAP, [...a, '--json'], { stdio: ['ignore', 'pipe', 'pipe'], maxBuffer: 5e7 }).toString());
const ff = (...a) => execFileSync('ffmpeg', ['-v', 'error', '-y', ...a], { maxBuffer: 5e7 });
const probe = (f) => +execFileSync('ffprobe', ['-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', f]).toString();
const FR = 1 / 30, r3 = (x) => +x.toFixed(4), snap = (x) => Math.round(x * 30) / 30;
const XF = E.crossfade ?? 0.3;

// ---- scenes, their marks and the parts kept
const ORDER = E.order.map((o) => (typeof o === 'string' ? { scene: o } : o));
const M = {}; for (const { scene } of ORDER) M[scene] = rd(`clips/${scene}.json`);
const mk = (s, n, i = 0) => { if (typeof n === 'number') return n; const e = M[s].ev.filter((e) => e.n === n)[i]; if (!e) throw Error(`no mark "${n}" in scene ${s}`); return e.t; };
const cutsOf = (s) => ((E.cut || {})[s] || []).map((c) => (Array.isArray(c) ? c : [mk(s, c.from) + (c.fromOff || 0), mk(s, c.to) + (c.toOff || 0)]));
const keep = (s) => { const dur = snap(M[s].dur - 0.1 - ((E.trim || {})[s] || 0)); let a = 0; const o = []; for (const [f, t] of cutsOf(s)) { o.push([a, snap(f)]); a = snap(t); } o.push([a, dur]); return o; };
const loc = (s, t) => { let o = 0; for (const [a, b] of keep(s)) { if (t < a) return o; if (t <= b) return o + t - a; o += b - a; } return o; };
const baseLen = (s) => keep(s).reduce((x, [a, b]) => x + b - a, 0);
// hold: freeze a scene's last frame so its last line ends before the crossfade (edit.json "hold" overrides;
// lines listed in "span" may run on into the next scene on purpose)
const DV = rd('voice/durs.json');
const holdOf = (s) => { if ((E.hold || {})[s] !== undefined) return E.hold[s]; let end = 0;
  for (const e of M[s].ev) if (e.n.startsWith('L:') && !(E.span || []).includes(e.n.slice(2))) end = Math.max(end, loc(s, e.t) + (DV[e.n.slice(2)] || 0));
  return Math.max(0, snap(end + 0.12 + XF - baseLen(s))); };
const len = (s) => baseLen(s) + holdOf(s);
const ST = {}; let t = 0;
ORDER.forEach(({ scene }, i) => { if (i) t = snap(t - XF); ST[scene] = t; t = snap(t + len(scene)); });
const bodyEnd = t;
const at = (s, x) => ST[s] + loc(s, x);
const m = (s, n, d = 0) => at(s, mk(s, n) + d);

// ---- voice: each line at its say() mark; end-card lines one after another
const V = {};
for (const { scene } of ORDER) for (const e of M[scene].ev) if (e.n.startsWith('L:')) { const id = e.n.slice(2); if (id in V) throw Error(`line ${id} said twice`); V[id] = at(scene, e.t) + ((E.shift || {})[id] || 0); }
const END_LINES = (E.end && E.end.lines) || [];
let et = bodyEnd + 0.7; for (const id of END_LINES) { V[id] = et; et += D[id] + 0.35; }
const END = snap(Math.max(et - 0.35 + ((E.end && E.end.hold) ?? 2.4), bodyEnd + 2));
const missing = LINES.filter((id) => !(id in V)); if (missing.length) throw Error('lines never said: ' + missing.join(' '));
const vk = Object.keys(V).sort((a, b) => V[a] - V[b]);
vk.forEach((k, i) => { if (i < vk.length - 1 && V[k] + D[k] > V[vk[i + 1]] + 0.02) throw Error(`voice overlap: ${k} runs ${(V[k] + D[k] - V[vk[i + 1]]).toFixed(2)} s into ${vk[i + 1]} (hold that scene longer, or cut its idle part)`); });
// ---- pace: the user found long quiet stretches slow. Gaps between lines over MAXGAP s fail the build unless
// edit.json "allow_gap" names the line before the gap; voice must cover at least MINSHARE of the body.
const MAXGAP = E.max_gap ?? 2.5, MINSHARE = 0.75;
const slow = []; let voiced = 0;
vk.forEach((k, i) => { if (V[k] >= bodyEnd) return; voiced += Math.min(D[k], bodyEnd - V[k]); const nx = vk[i + 1]; const g = (nx !== undefined && V[nx] < bodyEnd ? V[nx] : bodyEnd) - (V[k] + D[k]); if (g > MAXGAP && !(E.allow_gap || []).includes(k)) slow.push(`${k}→${nx ?? 'end'} ${g.toFixed(1)} s`); });
const first = V[vk[0]]; if (first > 1.5) slow.push(`silent start ${first.toFixed(1)} s`);
const share = voiced / bodyEnd;
console.log(`PACE voice ${(share * 100).toFixed(0)}% of body (need ${MINSHARE * 100}%+), gaps over ${MAXGAP} s: ${slow.length ? slow.join(', ') : 'none'}`);
if (slow.length || share < MINSHARE) throw Error('too slow: cut idle time (edit.json cut/trim) or shorten waits in scenes.js, then build again');
console.log('scenes', Object.entries(ST).map(([k, v]) => `${k}@${v.toFixed(1)}`).join(' '), '| body', bodyEnd.toFixed(2), '| END', END.toFixed(2));

// ---- one source video
if (JOIN || !fs.existsSync(path.join(P, 'content/segments/segment-0/display.mp4'))) {
  const inp = [], fc = [];
  ORDER.forEach(({ scene }, i) => { inp.push('-i', path.join(DIR, `clips/${scene}.mp4`)); const k = keep(scene); k.forEach(([a, b], j) => fc.push(`[${i}:v]trim=${a}:${b},setpts=PTS-STARTPTS[p${i}_${j}]`)); fc.push(k.map((_, j) => `[p${i}_${j}]`).join('') + `concat=n=${k.length}:v=1:a=0,fps=30,settb=1/30` + (holdOf(scene) > 0 ? `,tpad=stop_mode=clone:stop_duration=${holdOf(scene).toFixed(4)}` : '') + `[s${i}]`); });
  let cur = 's0', o = len(ORDER[0].scene);
  for (let i = 1; i < ORDER.length; i++) { fc.push(`[${cur}][s${i}]xfade=transition=fade:duration=${XF}:offset=${snap(o - XF).toFixed(4)}[x${i}]`); cur = 'x' + i; o = snap(o - XF + len(ORDER[i].scene)); }
  fc.push(`[${cur}]tpad=stop_mode=clone:stop_duration=${(END - bodyEnd + 0.2).toFixed(4)}[v]`);
  fs.mkdirSync(path.join(P, 'content/segments/segment-0'), { recursive: true });
  ff(...inp, '-filter_complex', fc.join(';'), '-map', '[v]', '-colorspace', 'bt709', '-color_primaries', 'bt709', '-color_trc', 'bt709', '-color_range', 'tv', '-c:v', 'libx264', '-preset', 'fast', '-crf', '14', '-g', '30', '-pix_fmt', 'yuv420p', '-r', '30', '-movflags', '+faststart', path.join(P, 'content/segments/segment-0/display.mp4'));
  const meta = JSON.parse(fs.readFileSync(path.join(SKILL, 'assets/recording-meta.json'), 'utf8')); meta.pretty_name = S.name || path.basename(DIR);
  fs.writeFileSync(path.join(P, 'recording-meta.json'), JSON.stringify(meta, null, 1));
  const got = probe(path.join(P, 'content/segments/segment-0/display.mp4')); console.log('joined', got.toFixed(2), 's (want', (END + 0.2).toFixed(2) + ')');
  if (Math.abs(got - (END + 0.2)) > 0.1) throw Error('joined length is off');
  fs.rmSync(path.join(P, 'assets-map.json'), { force: true });
}

// ---- assets inside the Cap project
const cache = fs.existsSync(path.join(P, 'assets-map.json')) ? JSON.parse(fs.readFileSync(path.join(P, 'assets-map.json'), 'utf8')) : {};
const asset = (f, k) => { if (!cache[f]) { const r = run('project', 'asset', P, f, '--kind', k); cache[f] = r.path || r.relativePath || (r.asset && r.asset.path); if (!cache[f]) throw Error(JSON.stringify(r)); } return cache[f]; };
const A_ = (n) => path.join(SKILL, 'assets', n);
const brand = S.brand || {};

// ---- overlays
const img = [], text = [];
const still = (f, s, e, c, size, track, o = {}) => img.push({ path: asset(f, 'image'), name: path.basename(f), start: r3(s), end: r3(e), center: c, size, lockAspect: false, track, ...o });
const fadeStill = (f, s, e, c, size, track) => { const n = 10; for (let i = 0; i < n; i++) still(f, s + i * FR, s + (i + 1) * FR, c, size, track, { opacity: (i + 1) / n }); still(f, s + n * FR, e, c, size, track); };
const T = (content, s, e, x, y, w, size, o = {}) => text.push({ content, start: r3(s), end: r3(e), center: { x, y }, size: { x: w, y: 0.12 }, fontFamily: 'Avenir Next', fontSize: size, fontWeight: 700, color: brand.text || '#456D90', align: 'left', animationIn: 'slideUp', animationInDuration: 0.4, animationOut: 'none', track: 0, ...o });
const pill = (q, s, d = 3) => { const w = Math.min(0.6, 0.04 + q.length * 0.0108); T(q, s, s + d, 0.5, 0.955, w, 30, { align: 'center', color: '#FFFFFF', backgroundStyle: 'pill', backgroundColor: brand.dark || '#0F2747', animationIn: 'pop', animationInDuration: 0.3, animationOut: 'fade', animationOutDuration: 0.25, size: { x: w, y: 0.036 } }); };
for (const l of E.labels || []) pill(l.text, ST[l.scene] + (l.at ?? 0.4), l.dur ?? 3);

// end card: backdrop, title, subtitle (+ Zeke or the corner picture, big)
const endS = bodyEnd - 0.1;
fadeStill(A_(brand.backdrop || 'backdrop-clean.png'), endS, END + 0.2, { x: 0.5, y: 0.5 }, { x: 1.01, y: 1.01 }, 0);
const ec = E.end || {};
if (ec.title) T(ec.title, endS + 0.6, END + 0.2, 0.67, 0.43, 0.56, ec.title_size || 76);
if (ec.sub) T(ec.sub, endS + 0.9, END + 0.2, 0.67, 0.53, 0.56, 52, { color: brand.accent || '#4CC0DB', fontWeight: 600, track: 1 });
const corner = S.corner || { type: 'image', image: 'assets/zeke-presenting.png' };
const CIRC = path.join(DIR, 'out/corner.png');
const ar = 16 / 9, small = { d: 0.2 }, mid = { d: 0.32 }, big = { d: 0.42 }; // order entry corner: 'left' | 'right' | 'big' | 'big-left' (hook)
const sideX = (side, d) => (side === 'right' ? 1 - 0.035 - d / ar / 2 : 0.035 + d / ar / 2);
const cornerTimes = []; // [{from,to,side,size}] for the avatar overlay after export
ORDER.forEach(({ scene, corner: side }, i) => { const s = ST[scene], e = i + 1 < ORDER.length ? ST[ORDER[i + 1].scene] + XF / 2 : endS; const isBig = side === 'big' || side === 'big-left'; cornerTimes.push({ from: r3(i ? s + XF / 2 : 0), to: r3(e), side: side === 'big' ? 'right' : side === 'big-left' ? 'left' : side || 'left', d: isBig ? mid.d : small.d }); });
cornerTimes.push({ from: r3(endS), to: r3(END + 0.2), side: 'left', d: big.d, end: true });
if (corner.type === 'image') {
  if (!fs.existsSync(CIRC)) throw Error('make the corner picture first: node circle.js ' + DIR);
  for (const c of cornerTimes) still(CIRC, c.from, c.to, { x: c.end ? 0.2 : sideX(c.side, c.d), y: c.end ? 0.5 : 1 - 0.045 - c.d / 2 }, { x: c.d / ar, y: c.d }, 3);
}

// ---- zooms: start when the thing is ready, end once its result has been seen
const z = (s, e, a, x, y) => ({ start: r3(s), end: r3(e), amount: a, mode: { manual: { x, y } }, inSpeed: 0.28, outSpeed: 0.28 });
const zooms = (E.zooms || []).map((q) => z(m(q.scene, q.from, q.fromOff || 0), q.to === '@next' ? (ORDER[ORDER.findIndex((o) => o.scene === q.scene) + 1] ? ST[ORDER[ORDER.findIndex((o) => o.scene === q.scene) + 1].scene] + 0.15 : bodyEnd - 0.2) : m(q.scene, q.to, q.toOff || 0), q.amount || 1.5, q.x, q.y)).sort((a, b) => a.start - b.start);
for (let i = 1; i < zooms.length; i++) if (zooms[i].start < zooms[i - 1].end - 1e-3) throw Error(`zooms overlap at ${zooms[i].start}s`);
for (const q of zooms) if (q.end <= q.start) throw Error(`zoom ends before it starts at ${q.start}s`);

// ---- sound
const aud = [];
const A = (f, s, d, db, tr, o = {}) => aud.push({ path: asset(f, 'audio'), start: r3(s), end: r3(s + d), volumeDb: db, fadeIn: 0, fadeOut: 0, track: tr, ...o });
for (const id of vk) A(path.join(DIR, `voice/clean/${id}.wav`), V[id], D[id], 0, 0);
if (S.music !== false) { const bed = path.join(DIR, 'out/bed.wav'); if (!fs.existsSync(bed) || Math.abs(probe(bed) - END) > 0.05) { ff('-stream_loop', '9', '-i', A_('music-loop.mp3'), '-t', String(END), '-ar', '48000', bed); delete cache[bed]; } A(bed, 0, END, -24, 1, { fadeIn: 0.8, fadeOut: 2.5 }); }
const cd = Math.min(0.3, probe(A_('click.mp3')));
for (const { scene } of ORDER) for (const e of M[scene].ev) if (e.n.startsWith('click:')) { const k = at(scene, e.t); if (k < bodyEnd) A(A_('click.mp3'), k, cd, -12, 2); }

// ---- voice-only stem (talking avatar + checks)
{ const inp = [], fc = []; vk.forEach((id, i) => { inp.push('-i', path.join(DIR, `voice/clean/${id}.wav`)); fc.push(`[${i}:a]adelay=${Math.round(V[id] * 1000)}|${Math.round(V[id] * 1000)}[a${i}]`); });
  fc.push(vk.map((_, i) => `[a${i}]`).join('') + `amix=inputs=${vk.length}:normalize=0:dropout_transition=0,apad=whole_dur=${END}[o]`);
  ff(...inp, '-filter_complex', fc.join(';'), '-map', '[o]', '-t', String(END), '-ar', '48000', '-ac', '1', path.join(DIR, 'stem.wav')); }

fs.writeFileSync(path.join(DIR, 'timing.json'), JSON.stringify({ V, D, ST, bodyEnd, END, corner: cornerTimes, zooms }, null, 1));
const ch = { set: { aspectRatio: 'wide', screenMotionBlur: 0.3,
  overlayOrder: [{ kind: 'text', track: 0 }, { kind: 'text', track: 1 }, { kind: 'image', track: 3 }, { kind: 'image', track: 2 }, { kind: 'image', track: 1 }, { kind: 'image', track: 0 }],
  background: { source: { type: 'gradient', from: brand.from || [143, 205, 240], to: brand.to || [110, 150, 245], angle: 135 }, padding: 7, paddingMode: 'even', rounding: 14, roundingType: 'squircle', shadow: 70, advancedShadow: { size: 22, opacity: 38, blur: 60 } },
  timeline: { segments: [{ recordingSegment: 0, start: 0, end: END, timescale: 1 }], transitions: [], zoomSegments: zooms, imageSegments: img, textSegments: text, audioSegments: aud } } };
fs.writeFileSync(path.join(DIR, 'out/changes.json'), JSON.stringify(ch)); fs.writeFileSync(path.join(P, 'assets-map.json'), JSON.stringify(cache));
try { run('project', 'edit', P, '--changes-file', path.join(DIR, 'out/changes.json')); console.log('EDIT_OK', zooms.length, 'zooms,', aud.length, 'sounds,', img.length, 'image pieces,', text.length, 'texts'); }
catch (e) { console.log('EDIT FAILED', (String(e.stdout) + String(e.stderr)).slice(0, 1500)); process.exit(1); }
