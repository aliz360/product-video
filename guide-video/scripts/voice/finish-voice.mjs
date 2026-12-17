#!/usr/bin/env node
// Second step of process-voice.sh for one trimmed and faded clip:
//  0. -16 LUFS (BS.1770, the clip as a mono file): one gain plus a fast limiter at -1.5 dBFS.
//  1. (with the lines file) Parakeet word times for the clip (once; cached in <dir>/.heard/ by content).
//  2. Every sentence break inside the clip gets at least 0.2 s of silence (< -40 dBFS): where the TTS ran
//     two sentences together, silence is inserted at the quietest point between them. Sentence ends come
//     from the script line (voice-lines.tsv), not from the transcript's punctuation.
//  3. Saves <dir>/<id>.words.json: the script text and the word times in the final clip, for
//     build-video.mjs (sentence-break check) and build-vtt.mjs (captions timed from real words).
//   node finish-voice.mjs <clip.wav> [voice-lines.tsv]
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import * as L from '../lib/audio-lib.mjs';

const [clip, tsv] = process.argv.slice(2);
const id = path.basename(clip, '.wav'), dir = path.dirname(clip);
const { spawnSync } = await import('node:child_process');
const save = (data) => { // back to 16-bit PCM like the rest of the clips
  const tmp = clip + '.tmp.wav'; L.writeWav(tmp, data);
  spawnSync('ffmpeg', ['-nostdin', '-v', 'error', '-y', '-i', tmp, '-c:a', 'pcm_s16le', clip]); fs.rmSync(tmp);
};
{
  // Gain to -16 LUFS, then a fast limiter holds peaks at -1.5 dBFS (TTS peaks sit ~20 dB over the loudness,
  // so a plain gain can't reach -16). Two rounds: the limiter takes a little loudness back.
  const lufs = (f) => L.loudness([L.decode(f)]) - 3.0103; // mono-file loudness, as ffmpeg's ebur128 reports it
  const src = clip + '.src.wav'; fs.copyFileSync(clip, src);
  let g = -16 - lufs(src);
  for (let round = 0; round < 2 && Number.isFinite(g); round++) {
    spawnSync('ffmpeg', ['-nostdin', '-v', 'error', '-y', '-i', src, '-af', `volume=${g.toFixed(2)}dB,alimiter=limit=0.841:attack=1:release=40:level=false:latency=true`, '-ar', '48000', '-c:a', 'pcm_s16le', clip]);
    g += -16 - lufs(clip);
  }
  fs.rmSync(src);
}
if (!tsv) process.exit(0);
L.loadSpoken(path.dirname(path.resolve(tsv)));
const line = fs.readFileSync(tsv, 'utf8').split(/\r?\n/).map((l) => l.split('\t')).find((c) => c[0] === id);
if (!line) { console.log(`  ${id}: not in ${path.basename(tsv)}, no word times`); process.exit(0); }
const text = line[2];
const MIN = 0.2, QUIET = -40;

const x = L.decode(clip);
const heard = L.hear(clip, path.join(dir, '.heard'));
const words = L.hypTokens(heard);
const ref = L.tokens(text), al = L.align(ref, words);
const fr = L.frames(x);
// Sentence breaks: a script token that ends a sentence and has a matched next token.
const inserts = [];
for (let k = 0; k < ref.length - 1; k++) {
  if (!ref[k].eos || !al[k] || !al[k + 1]) continue;
  const a = L.span(al[k], words), b = L.span(al[k + 1], words);
  const lo = (a.s + a.e) / 2, hi = (b.s + b.e) / 2;
  const q = L.longestQuiet(fr, lo, hi, QUIET);
  if (q.dur >= MIN) continue;
  const at = q.dur > 0 ? (q.start + q.end) / 2 : L.quietest(x, Math.max(lo, a.e - 0.12), Math.min(hi, b.s + 0.12)).t;
  inserts.push({ at, add: MIN + 0.02 - q.dur, after: ref[k].raw });
}
let out = x;
if (inserts.length) {
  const parts = []; let prev = 0;
  for (const ins of inserts) {
    const c = Math.round(ins.at * L.SR), f = Math.round(0.003 * L.SR);
    const left = out.slice(prev, c);
    for (let j = 0; j < f && j < left.length; j++) left[left.length - 1 - j] *= j / f; // 3 ms fades either side of the gap
    parts.push(left, new Float32Array(Math.round(ins.add * L.SR)));
    const r0 = out.slice(c, c + f); for (let j = 0; j < r0.length; j++) r0[j] *= j / f; parts.push(r0);
    prev = c + f;
  }
  parts.push(out.slice(prev));
  const n = parts.reduce((s, p) => s + p.length, 0); out = new Float32Array(n);
  let o = 0; for (const p of parts) { out.set(p, o); o += p.length; }
  save(out);
  for (const ins of inserts) console.log(`  ${id}: sentence break after "${ins.after}" at ${ins.at.toFixed(2)} s widened by ${ins.add.toFixed(2)} s`);
}
// Word times in the final clip (shifted past each inserted gap).
const shift = (t) => inserts.reduce((s, ins) => s + (t >= ins.at ? ins.add : 0), t);
const sha = crypto.createHash('sha1').update(fs.readFileSync(clip)).digest('hex').slice(0, 16);
fs.writeFileSync(path.join(dir, `${id}.words.json`), JSON.stringify({ id, text, sha, words: heard.map((w) => ({ ...w, s: +shift(w.s).toFixed(3), e: +shift(w.e).toFixed(3) })) }, null, 1));
const miss = al.filter((a) => !a || !a.exact).length;
if (miss) console.log(`  ${id}: ${miss} script word(s) not heard as written: listen to this clip (re-voice or rephrase if it is wrong)`);
