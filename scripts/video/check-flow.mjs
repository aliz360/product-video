#!/usr/bin/env node
// Voice cuts and dead air: run it before and after the draft render.
//
//   node check-flow.mjs <project> [render.mp4]
//
// Reads <project>/rec/timing.json (written by build-video.mjs) and the voice WAVs in
// <project>/video/assets/voice/. Without a render it checks the plan; with a render (the draft) it
// also listens to the mixed audio and watches the picture. Prints FAIL / WARN lines with film times
// and exits 1 if anything FAILs. Fix every FAIL before the final render; judge every WARN.
//
// What it catches:
//   1. DROPPED    part of a voice line is in no piece (the pieces' from/to leave a hole or stop early).
//   2. MID-WORD   a piece starts or ends while the voice is still speaking (a clipped word).
//   3. PAUSE      a line's pieces wait > 1.0 s for their marks: the voice stops mid-sentence.
//   4. SILENCE    nobody speaks for > 1.6 s between lines (title card and end tail excepted).
//   5. DROPOUT    (render) the voice is planned but the mixed audio is missing it for >= 0.25 s.
//   6. DEAD AIR   (render) the picture is frozen while nobody speaks, >= 1.2 s.
//   7. STILL      (render, WARN) the picture is frozen >= 4 s even with voice: add a zoom or cut.
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

const [PROJ, RENDER] = process.argv.slice(2);
if (!PROJ) { console.error('usage: node check-flow.mjs <project> [render.mp4]'); process.exit(2); }
const T = JSON.parse(fs.readFileSync(path.join(PROJ, 'rec/timing.json'), 'utf8'));
const VDIR = path.join(PROJ, 'video/assets', process.env.VOICE_DIR ?? 'voice');
const LIM = { pause: 1.0, silence: 1.6, dropout: 0.25, dead: 1.2, still: 4.0 };
const r = (x) => Math.round(x * 100) / 100;
const mmss = (t) => `${Math.floor(t / 60)}:${(t % 60).toFixed(1).padStart(4, '0')}`;
const out = { FAIL: [], WARN: [] };
const say = (lvl, t, msg) => out[lvl].push([t, `${lvl.padEnd(4)} ${mmss(t).padStart(6)}  ${msg}`]);

// --- audio helpers: mono 16 kHz float PCM, 20 ms RMS windows in dBFS ---
const SR = 16000, WIN = 0.02, WS = SR * WIN;
const pcm = (file, ss, dur) => {
  const args = ['-v', 'error'];
  if (ss !== undefined) args.push('-ss', String(ss));
  args.push('-i', file);
  if (dur !== undefined) args.push('-t', String(dur));
  args.push('-ac', '1', '-ar', String(SR), '-f', 'f32le', '-');
  const b = execFileSync('ffmpeg', args, { maxBuffer: 1 << 30 });
  return new Float32Array(b.buffer, b.byteOffset, b.length / 4);
};
const rms = (s) => {
  const n = Math.floor(s.length / WS), o = new Float32Array(n);
  for (let i = 0; i < n; i++) { let a = 0; for (let j = i * WS; j < (i + 1) * WS; j++) a += s[j] * s[j]; o[i] = 10 * Math.log10(a / WS + 1e-12); }
  return o;
};
const SPEECH = -32; // dBFS: a 20 ms window louder than this in a voice WAV is speech (TTS breaths sit at -36..-48)
const wavs = {};
const wav = (f) => (wavs[f] ??= (() => { const p = path.join(VDIR, `${f}.wav`); const s = pcm(p); return { s, w: rms(s), len: s.length / SR }; })());
const speaks = (w, a, b) => { // longest run of speech windows in [a, b) seconds of a WAV
  let run = 0, best = 0;
  for (let i = Math.max(0, Math.floor(a / WIN)); i < Math.min(w.length, Math.ceil(b / WIN)); i++) { run = w[i] > SPEECH ? run + 1 : 0; best = Math.max(best, run); }
  return best * WIN;
};

// --- 1-3: the voice pieces against their WAVs ---
const pieces = T.voice.filter((v) => v.file);
for (const f of [...new Set(pieces.map((v) => v.file))]) {
  const W = wav(f);
  const ps = pieces.filter((v) => v.file === f).sort((a, b) => a.mediaStart - b.mediaStart);
  let cur = 0;
  for (const p of ps) {
    const a = p.mediaStart, b = p.mediaStart + p.dur;
    if (a > cur + 0.03 && speaks(W.w, cur, a) >= 0.06) say('FAIL', p.start, `DROPPED  ${f} ${r(cur)}-${r(a)} s is in no piece: those words are never heard. Make the pieces' from/to meet.`);
    cur = Math.max(cur, b);
    for (const [edge, t] of [['starts', a], ['ends', b]]) {
      if (t < 0.03 || t > W.len - 0.03) continue;
      if (speaks(W.w, t - 0.02, t + 0.02) >= 0.04) say('FAIL', edge === 'starts' ? p.start : p.start + p.dur, `MID-WORD ${p.id} ${edge} at ${r(t)} s of ${f} while the voice is speaking: move that from/to into the nearest pause (process-voice.sh lists them).`);
    }
  }
  if (cur < W.len - 0.03 && speaks(W.w, cur, W.len) >= 0.06) say('FAIL', ps.at(-1).start + ps.at(-1).dur, `DROPPED  ${f} ${r(cur)}-${r(W.len)} s (the end of the line) is in no piece. Extend the last piece's "to".`);
  for (let i = 1; i < ps.length; i++) {
    const gap = r(ps[i].start - (ps[i - 1].start + ps[i - 1].dur));
    if (gap > LIM.pause) say('FAIL', ps[i - 1].start + ps[i - 1].dur, `PAUSE    ${gap} s silence mid-line before ${ps[i].id} (it waits for its mark): cut the footage before that mark (segs.json) or start the piece earlier.`);
  }
}

// --- 4: silence between lines ---
const spans = T.voice.map((v) => [v.start, v.start + v.dur, v]).sort((a, b) => a[0] - b[0]);
for (let i = 1; i < spans.length; i++) {
  const [, end, prev] = spans[i - 1], [start, , next] = spans[i];
  const gap = r(start - Math.max(...spans.slice(0, i).map((s) => s[1])));
  if (prev.file === next.file && prev.file) continue; // same line: covered by PAUSE
  if (gap > LIM.silence) say('FAIL', end, `SILENCE  ${gap} s with no voice between ${prev.id} and ${next.id}: cut idle footage, or let the next line start sooner.`);
}

// --- 5-7: the render ---
if (RENDER) {
  const mix = rms(pcm(RENDER));
  for (const v of pieces) { // voice planned here, is it in the mix?
    const W = wav(v.file), i0 = Math.floor(v.mediaStart / WIN), n = Math.floor(v.dur / WIN), f0 = Math.round(v.start / WIN);
    let run = 0, at = 0;
    const flush = () => { if (run * WIN >= LIM.dropout) say('FAIL', at, `DROPOUT  ${r(run * WIN)} s of ${v.id} is missing from the mixed audio (voice planned, silence heard). Check that clip's data-start/duration and render again.`); run = 0; };
    for (let k = 0; k < n; k++) {
      const src = W.w[i0 + k];
      if (!(src > SPEECH + 6)) { flush(); continue; }
      const m = Math.max(mix[f0 + k - 1] ?? -120, mix[f0 + k] ?? -120, mix[f0 + k + 1] ?? -120);
      if (m < src - 14) { if (!run) at = v.start + k * WIN; run++; } else flush();
    }
    flush();
  }
  // ffmpeg logs to stderr; spawnSync keeps it whatever the exit code
  const { spawnSync } = await import('node:child_process');
  const log = spawnSync('ffmpeg', ['-v', 'info', '-i', RENDER, '-an', '-vf', 'scale=480:-2,freezedetect=n=-55dB:d=0.8', '-f', 'null', '-'], { encoding: 'utf8', maxBuffer: 1 << 28 }).stderr ?? '';
  const starts = [...log.matchAll(/freeze_start: ([\d.]+)/g)].map((m) => +m[1]);
  const ends = [...log.matchAll(/freeze_end: ([\d.]+)/g)].map((m) => +m[1]);
  const first = spans[0][0], tail = Math.max(...spans.map((s) => s[1]));
  for (const [i, a] of starts.entries()) {
    const b = ends[i] ?? T.DUR;
    const lo = Math.max(a, first), hi = Math.min(b, tail); // title card and the end-card tail may hold
    if (hi - lo <= 0) continue;
    let quiet = 0, qAt = lo, t = lo; // longest stretch inside the freeze with no voice
    const talking = (x) => spans.some(([s, e]) => x >= s && x < e);
    let run = 0;
    for (; t < hi; t += 0.05) { if (!talking(t)) { if (!run) qAt = t; run += 0.05; quiet = Math.max(quiet, run); } else run = 0; }
    if (quiet >= LIM.dead) say('FAIL', qAt, `DEAD AIR ${r(quiet)} s: the picture is still and nobody speaks (${mmss(a)}-${mmss(b)} frozen). Cut it, or move the voice onto it.`);
    else if (hi - lo >= LIM.still) say('WARN', lo, `STILL    ${r(hi - lo)} s with no movement at all under the voice: add a punch-in zoom or a cursor move, or trim it.`);
  }
}

const all = [...out.FAIL, ...out.WARN].sort((a, b) => a[0] - b[0]).map((x) => x[1]);
console.log(all.length ? all.join('\n') : 'OK: no voice cuts, mid-line pauses, silences or dead air.');
console.log(`\n${out.FAIL.length} FAIL, ${out.WARN.length} WARN  (${pieces.length} voice pieces${RENDER ? `, render ${path.basename(RENDER)}` : ', no render given: plan checks only'})`);
process.exit(out.FAIL.length ? 1 : 0);
