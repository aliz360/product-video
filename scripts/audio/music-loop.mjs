#!/usr/bin/env node
// Where to loop a music track: prints "<end> <in>" in seconds.
// end = the track's real end, before its fade-out (the last second whose level is within 2 dB of the
//       track's median); in = the point near 8 s whose beat lines up with the 4 s before `end`, so the
//       crossfade from end-4..end into in..in+4 keeps the rhythm.
//   node music-loop.mjs <track.wav> [xfade=4]
import * as L from '../lib/audio-lib.mjs';
const [file, xf = '4'] = process.argv.slice(2);
const X = Number(xf), SR = 8000;
const x = L.decode(file, { sr: SR });
const win = (a) => L.rmsDb(x, a * SR, (a + 1) * SR);
const lv = []; for (let t = 0; t + 1 <= x.length / SR; t += 0.25) lv.push([t, win(t)]);
const med = [...lv].map((v) => v[1]).sort((a, b) => a - b)[Math.floor(lv.length / 2)];
let end = 0; for (const [t, l] of lv) if (l >= med - 2) end = t + 1;
// Onset envelope (10 ms frames, rectified level rise) to match the beat.
const env = (a, b) => { const fr = L.frames(x.subarray(Math.round(a * SR), Math.round(b * SR)), SR); const o = new Float64Array(fr.length); for (let k = 1; k < fr.length; k++) o[k] = Math.max(0, fr[k] - fr[k - 1]); return o; };
const A = env(end - X, end);
let best = 8, bc = -Infinity;
for (let s = 6; s <= 12; s += 0.01) {
  const B = env(s, s + X); let c = 0, na = 0, nb = 0;
  for (let k = 0; k < Math.min(A.length, B.length); k++) { c += A[k] * B[k]; na += A[k] * A[k]; nb += B[k] * B[k]; }
  c /= Math.sqrt(na * nb) || 1; if (c > bc) { bc = c; best = s; }
}
console.log(`${end.toFixed(2)} ${best.toFixed(2)}`);
console.error(`track ${(x.length / SR).toFixed(1)} s, level median ${med.toFixed(1)} dB, real end ${end.toFixed(2)} s, loop in at ${best.toFixed(2)} s (beat match ${bc.toFixed(2)})`);
