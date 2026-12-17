#!/usr/bin/env node
// The voice check on a final video. Parakeet transcribes it on this computer, and the words are
// aligned one by one against the captions (VTT). Word times come from the voice without its music, where
// they are more exact. A misheard word is a WARN. It FAILs when:
//   MISSING   two or more script words in a row are never heard
//   OUTSIDE   a word is outside its own cue (by 0.35 s in the voice, or by 1 s in the finished video)
//   PAUSE     0.35 s or more of silence inside a sentence (at a comma: more than 1.0 s, a voice cut)
//   BREAK     a sentence break has less than 0.2 s of silence (two sentences glued together)
//   LOUDNESS  a narrator cue is 3 LU or more off its neighbours (median of up to two cues each side)
//   EDGE      a voice clip edge leaves a waveform step (3 dB over the voice's own steps 1-6 ms inside): the largest sample step within 1 ms of the edge is
//             above -40 dBFS and 12 dB above the steps on the silent side of it (a tick; fade the clip)
// Joined or split words ("log in" = "login") are not faults.
//
//   node check-voice.mjs <final.mp4> <captions.vtt> --project <dir> | --stem <voice.wav>
//        [--edges <edges.json> | --edges vtt] [--out <dir>]
// --project  the video's project folder: rec/timing.json gives the clip edges and a voice-only stem
//            (exact pauses).
// --stem     a voice-only WAV aligned with the video, for a video without its project.
// --edges    JSON [{ t, kind: 'start'|'end', id }] of clip edges; `vtt` takes them from the caption file
//            (each gap between cues is a clip edge).
// Writes <out>/check-voice.json (default: next to the video) and exits 1 on any FAIL.
import fs from 'node:fs';
import path from 'node:path';
import * as L from '../lib/audio-lib.mjs';

const argv = process.argv.slice(2);
const opt = (k) => { const i = argv.indexOf(k); return i >= 0 ? argv[i + 1] : undefined; };
const [VIDEO, VTT] = argv.filter((a, i) => !a.startsWith('--') && !(i > 0 && argv[i - 1].startsWith('--')));
if (!VIDEO || !VTT || !(opt('--project') || opt('--stem'))) { console.error('usage: node check-voice.mjs <final.mp4> <captions.vtt> --project dir|--stem wav [--edges json|vtt] [--out dir]'); process.exit(2); }
const OUT = opt('--out') ?? path.dirname(path.resolve(VIDEO));
const CACHE = path.join(OUT, '.voice-check-cache');
const TOL = 0.35, MIN_BREAK = 0.2, COMMA_CUT = 1.0, LU_STEP = 3, EDGE_ABS = -40, EDGE_REL = 12;
const mmss = (t) => `${Math.floor(t / 60)}:${(t % 60).toFixed(2).padStart(5, '0')}`;
const fails = [], warns = [], notes = [];
const fail = (cue, t, kind, msg) => fails.push({ cue, t, kind, msg });

// ---------- inputs ----------
if (opt('--project')) L.loadSpoken(path.resolve(opt('--project')));
const cues = L.parseVtt(VTT);
const isCall = L.callCues(cues); // call audio, not the narrator: no pause/break/loudness checks there
const speech = L.speechOf; // drop "[Call recording] Jamie:", "AI:"
const ref = [], owner = [];
cues.forEach((c, ci) => L.tokens(speech(c.text)).forEach((t) => { ref.push(t); owner.push(ci); }));
const H = L.hypTokens(L.hear(VIDEO, CACHE));
const al = L.align(ref, H);

const [mL, mR] = L.deinterleave(L.decode(VIDEO, { ch: 2 }));
const mid = new Float32Array(mL.length); for (let i = 0; i < mid.length; i++) mid[i] = (mL[i] + mR[i]) / 2;

// Voice envelope for pauses: the voice on its own.
let stem = null, edges = [];
const P = opt('--project') ? path.resolve(opt('--project')) : null;
const timing = P ? JSON.parse(fs.readFileSync(path.join(P, 'rec/timing.json'), 'utf8')) : null;
if (opt('--stem')) stem = L.decode(opt('--stem'));
else if (timing) {
  stem = new Float32Array(mid.length);
  for (const v of timing.voice) {
    const pf = path.join(P, timing.vdir ?? 'video/assets/voice', 'pieces', `${v.id}.wav`);
    const x = fs.existsSync(pf) ? L.decode(pf) : L.decode(path.join(P, timing.vdir ?? 'video/assets/voice', `${v.file}.wav`), { ss: v.mediaStart, t: v.dur });
    const o = Math.round(v.start * L.SR); for (let i = 0; i < x.length && o + i < stem.length; i++) stem[o + i] += x[i] * (v.vol ?? 1);
  }
}
// fr: 10 ms frame levels; isQ[k]: frame k is quiet (no voice).
const fr = L.frames(stem), isQ = Array.from(fr, (v) => v < -40);
// Word times: each clip's own (from process-voice.sh), placed where it plays; with --stem, heard in the stem.
let W = [];
if (opt('--stem')) W = L.hear(opt('--stem'), CACHE);
else for (const v of timing.voice) {
  if (!v.file) continue;
  const dir = path.join(P, timing.vdir ?? 'video/assets/voice'), f = path.join(dir, `${v.file}.words.json`);
  const words = fs.existsSync(f) ? JSON.parse(fs.readFileSync(f, 'utf8')).words : L.hear(path.join(dir, `${v.file}.wav`), CACHE);
  for (const w of words) { const c = (w.s + w.e) / 2; if (c >= v.mediaStart && c <= v.mediaStart + v.dur) W.push({ ...w, s: v.start + Math.max(0, w.s - v.mediaStart), e: v.start + Math.min(v.dur, w.e - v.mediaStart) }); }
}
W.sort((a, b) => a.s - b.s);
const T = L.hypTokens(W), at = L.align(ref, T);
const quiet = (t0, t1) => { let best = 0, run = 0; for (let k = Math.max(0, Math.floor(t0 * 100)); k < Math.min(isQ.length, Math.ceil(t1 * 100)); k++) { run = isQ[k] ? run + 1 : 0; best = Math.max(best, run); } return best / 100; };
// A transcript's word end often runs into the silence after it: end the word where 60 ms of quiet starts.
const clampEnd = (s, e) => { let run = 0; for (let k = Math.floor((s + 0.1) * 100); k < Math.ceil(e * 100) && k < isQ.length; k++) { run = isQ[k] ? run + 1 : 0; if (run >= 6) return Math.max(s + 0.05, (k - 5) / 100); } return e; };
const eArg = opt('--edges');
if (eArg === 'vtt') {
  cues.forEach((c, i) => { if (i === 0 || Math.abs(cues[i - 1].end - c.start) > 0.002) edges.push({ t: c.start, kind: 'start', id: `cue ${i + 1}` }); if (i === cues.length - 1 || Math.abs(cues[i + 1].start - c.end) > 0.002) edges.push({ t: c.end, kind: 'end', id: `cue ${i + 1}` }); });
  notes.push('clip edges taken from the VTT cue gaps (character-share captions)');
} else if (eArg) edges = JSON.parse(fs.readFileSync(eArg, 'utf8'));
else if (timing) for (const v of timing.voice) edges.push({ t: v.start, kind: 'start', id: v.id }, { t: v.start + v.dur, kind: 'end', id: v.id });
else notes.push('clip edges not checked: give --edges <json> or --edges vtt');

// ---------- word checks ----------
// A heard word can also start early, in the silence before it: start it where the sound starts, and end it where it stops.
const clampStart = (s, e) => { let k = Math.floor(s * 100); const end = Math.floor(e * 100) - 5; while (k < end && isQ[k]) k++; return k < end ? Math.max(s, k / 100) : s; }; // all silent: heard a little late, so leave it
const sp = (a) => { if (!a) return null; const x = L.span(a, T), s = clampStart(x.s, x.e); return { s, e: clampEnd(s, x.e) }; };
const out = (x, c) => x.s < c.start - TOL || x.s > c.end + TOL || x.e > c.end + TOL;
for (let k = 0; k < ref.length; k++) {
  const c = cues[owner[k]], ci = owner[k] + 1, a = al[k], d = sp(at[k]), m = a && L.span(a, H);
  if (d && out(d, c)) fail(ci, d.s, 'OUTSIDE', `"${ref[k].raw}" heard at ${d.s.toFixed(2)}-${d.e.toFixed(2)} s, its cue is ${c.start.toFixed(2)}-${c.end.toFixed(2)} s`);
  else if (m && (m.e < c.start - 1 || m.s > c.end + 1)) fail(ci, m.s, 'OUTSIDE', `"${ref[k].raw}" heard in the video at ${m.s.toFixed(2)} s, its cue is ${c.start.toFixed(2)}-${c.end.toFixed(2)} s`);
  if (!a || !a.exact) warns.push(`MISHEARD cue ${ci} "${ref[k].raw}": heard ${a ? `"${a.heard ?? H[a.j0].w}"` : 'nothing'}`);
}
// two or more script words in a row that nobody says
for (let k = 0; k < ref.length; k++) {
  if (al[k]) continue;
  let j = k; while (j < ref.length && !al[j]) j++;
  if (j - k >= 2) fail(owner[k] + 1, cues[owner[k]].start, 'MISSING', `"${ref.slice(k, j).map((x) => x.raw).join(' ')}" is never heard`);
  k = j;
}
// pauses and sentence breaks, between consecutive script words both heard
for (let k = 0; k + 1 < ref.length; k++) {
  const a = sp(at[k]), b = sp(at[k + 1]); if (!a || !b) continue;
  const ci = owner[k] + 1;
  if (isCall[owner[k]] || isCall[owner[k + 1]]) continue;
  // from just after the first word's start (transcript end times run into the pause) to the next word's middle
  const q = quiet(a.s + 0.05, (b.s + b.e) / 2);
  if (ref[k].eos) { if (q < MIN_BREAK - 0.02 && b.s - a.e < 1.5) fail(ci, a.e, 'BREAK', `only ${q.toFixed(2)} s of silence after "${ref[k].raw}" before "${ref[k + 1].raw}" (needs ${MIN_BREAK} s)`); }
  else if (ref[k].comma) { if (q > COMMA_CUT) fail(ci, a.e, 'PAUSE', `${q.toFixed(2)} s of silence at the comma after "${ref[k].raw}" (a voice cut)`); }
  else if (q >= TOL) fail(ci, a.e, 'PAUSE', `${q.toFixed(2)} s of silence inside a sentence, after "${ref[k].raw}" before "${ref[k + 1].raw}"`);
}

// ---------- loudness of neighbouring narrator cues ----------
const lu = cues.map((c, i) => {
  if (isCall[i]) return null;
  const ks = owner.map((o, k) => (o === i ? k : -1)).filter((k) => k >= 0).map((k) => sp(at[k])).filter(Boolean);
  return ks.length ? L.cueLevel([stem], ks, fr) : L.loudness([stem], c.start, c.end); // the line from its first word to its last
});
// Each narrator cue against the median of its neighbours (up to two narrator cues each side): one short
// stressed phrase varies +-2 LU, a line that steps 3 LU or more off its neighbours is a fault.
const nar = cues.map((c, i) => i).filter((i) => lu[i] !== null && lu[i] !== undefined);
nar.forEach((i, n) => {
  const nb = [...nar.slice(Math.max(0, n - 2), n), ...nar.slice(n + 1, n + 3)].map((j) => lu[j]).sort((a, b) => a - b);
  if (!nb.length) return;
  const med = nb.length % 2 ? nb[nb.length >> 1] : (nb[nb.length / 2 - 1] + nb[nb.length / 2]) / 2;
  if (Math.abs(lu[i] - med) >= LU_STEP) fail(i + 1, cues[i].start, 'LOUDNESS', `cue ${i + 1} is ${lu[i].toFixed(1)} LUFS, its neighbours ${med.toFixed(1)} (${(lu[i] - med).toFixed(1)} LU)`);
});

// ---------- clip edges: waveform steps ----------
const step = (a, b) => { const o = []; for (let n = Math.max(1, a); n < Math.min(mid.length, b); n++) o.push(Math.abs(mid[n] - mid[n - 1])); return o; };
const edgeRes = edges.map((e) => {
  const c = Math.round(e.t * L.SR), w = Math.round(0.001 * L.SR), r = Math.round(0.041 * L.SR);
  const at = Math.max(...step(c - w, c + w)), side = (e.kind === 'end' ? step(c + w, c + r) : step(c - r, c - w)).sort((p, q) => p - q);
  const p95 = side[Math.floor(side.length * 0.95)] || 1e-6, rel = L.db(at) - L.db(p95);
  // the voice's own steps just inside the edge: a fricative onset steps as much as a cut, and is no tick
  const v = Math.round(0.006 * L.SR), voiced = (e.kind === 'end' ? step(c - v, c - w) : step(c + w, c + v)).sort((p, q) => p - q);
  const vp95 = voiced[Math.floor(voiced.length * 0.95)] || 1e-6, overVoice = L.db(at) - L.db(vp95);
  const ci = cues.findIndex((q) => e.t >= q.start - 0.4 && e.t <= q.end + 0.4) + 1;
  if (L.db(at) > EDGE_ABS && rel > EDGE_REL && overVoice > 3) fail(ci || null, e.t, 'EDGE', `${e.id} ${e.kind} at ${e.t.toFixed(3)} s: step ${L.db(at).toFixed(1)} dBFS, ${rel.toFixed(1)} dB above the silent side (a tick: fade the clip)`);
  return { ...e, stepDb: +L.db(at).toFixed(1), aboveSideDb: +rel.toFixed(1) };
});

// ---------- report ----------
console.log(`check-voice ${path.basename(VIDEO)}: ${cues.length} cues, ${ref.length} script words, ${ref.filter((t, k) => al[k]?.exact).length} heard exactly; ${edges.length} clip edges`);
const luv = lu.filter((v) => v !== null && v !== undefined);
if (luv.length) console.log(`  narrator cues ${Math.min(...luv).toFixed(1)} to ${Math.max(...luv).toFixed(1)} LUFS (voice alone); worst edge step ${edgeRes.length ? Math.max(...edgeRes.map((e) => e.aboveSideDb)).toFixed(1) : '-'} dB above its silent side`);
for (const n of notes) console.log(`  note: ${n}`);
for (const w of warns) console.log(`  WARN ${w}`);
for (const f of fails.sort((a, b) => a.t - b.t)) console.log(`  FAIL ${mmss(f.t)} ${f.kind.padEnd(8)} cue ${f.cue ?? '-'}: ${f.msg}`);
console.log(`${fails.length} FAIL`);
fs.mkdirSync(OUT, { recursive: true });
fs.writeFileSync(path.join(OUT, 'check-voice.json'), JSON.stringify({ video: VIDEO, vtt: VTT, fails, warns, notes, cueLoudness: lu.map((v) => (v == null ? null : +v.toFixed(1))), edges: edgeRes,
  words: ref.map((t, k) => ({ w: t.w, cue: owner[k] + 1, heard: sp(at[k]), exact: !!al[k]?.exact })) }, null, 1));
process.exit(fails.length ? 1 : 0);
