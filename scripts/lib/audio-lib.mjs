// Shared audio helpers for build-video.mjs, build-vtt.mjs, check-voice.mjs and finish-voice.mjs.
// PCM in and out through ffmpeg, levels, BS.1770 loudness, word times (Parakeet, cached),
// script-to-transcript word alignment, WebVTT read/write.
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { spawnSync } from 'node:child_process';

export const SR = 48000;
const BIG = 1 << 30;

// ---------- PCM ----------
// Decode any audio/video file to float32. ch=1 gives mono, ch=2 interleaved stereo.
export function decode(file, { sr = SR, ch = 1, ss, t, af } = {}) {
  const args = ['-nostdin', '-v', 'error'];
  if (ss !== undefined) args.push('-ss', String(ss));
  if (t !== undefined) args.push('-t', String(t));
  args.push('-i', file, '-vn');
  if (af) args.push('-af', af);
  args.push('-ac', String(ch), '-ar', String(sr), '-f', 'f32le', '-');
  const r = spawnSync('ffmpeg', args, { maxBuffer: BIG });
  if (r.status !== 0) throw new Error(`ffmpeg decode failed for ${file}: ${r.stderr}`);
  const b = r.stdout;
  return new Float32Array(b.buffer, b.byteOffset, b.length / 4).slice();
}
// Split interleaved stereo into [L, R].
export function deinterleave(x) {
  const n = x.length / 2, L = new Float32Array(n), R = new Float32Array(n);
  for (let i = 0; i < n; i++) { L[i] = x[2 * i]; R[i] = x[2 * i + 1]; }
  return [L, R];
}
// 32-bit float WAV (no clipping or rounding in intermediate files).
export function writeWav(file, data, { sr = SR, ch = 1 } = {}) {
  const bytes = data.length * 4, h = Buffer.alloc(44);
  h.write('RIFF', 0); h.writeUInt32LE(36 + bytes, 4); h.write('WAVE', 8); h.write('fmt ', 12);
  h.writeUInt32LE(16, 16); h.writeUInt16LE(3, 20); h.writeUInt16LE(ch, 22); h.writeUInt32LE(sr, 24);
  h.writeUInt32LE(sr * ch * 4, 28); h.writeUInt16LE(ch * 4, 32); h.writeUInt16LE(32, 34);
  h.write('data', 36); h.writeUInt32LE(bytes, 40);
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, Buffer.concat([h, Buffer.from(data.buffer, data.byteOffset, bytes)]));
}
export function duration(file) {
  const r = spawnSync('ffprobe', ['-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', file]);
  return Number(String(r.stdout).trim());
}
export const db = (x) => 20 * Math.log10(Math.max(x, 1e-9));
// RMS level (dBFS) of x[a..b).
export function rmsDb(x, a, b) {
  a = Math.max(0, Math.floor(a)); b = Math.min(x.length, Math.floor(b));
  let s = 0; for (let i = a; i < b; i++) s += x[i] * x[i];
  return b > a ? 10 * Math.log10(Math.max(s / (b - a), 1e-18)) : -180;
}
// Level of 10 ms frames, dBFS.
export function frames(x, sr = SR, f = 0.01) {
  const n = Math.round(sr * f), out = new Float32Array(Math.floor(x.length / n));
  for (let k = 0; k < out.length; k++) out[k] = rmsDb(x, k * n, k * n + n);
  return out;
}
// Loudest 10 ms frame within +-w seconds of t (seconds): "is this point silent?".
export function levelAround(x, t, w = 0.04, sr = SR) {
  const n = Math.round(sr * 0.01); let m = -180;
  for (let a = Math.round((t - w) * sr); a + n <= Math.round((t + w) * sr); a += Math.round(n / 2)) m = Math.max(m, rmsDb(x, a, a + n));
  return m;
}
// Quietest point (seconds) in [lo, hi]: centre of the quietest 20 ms window.
export function quietest(x, lo, hi, sr = SR) {
  const n = Math.round(sr * 0.02); let best = lo, bl = 999;
  for (let a = Math.round(lo * sr); a + n <= Math.round(hi * sr); a += Math.round(sr * 0.0025)) {
    const l = rmsDb(x, a, a + n); if (l < bl) { bl = l; best = (a + n / 2) / sr; }
  }
  return { t: best, level: bl };
}
// Longest run (seconds) of 10 ms frames under `thr` dBFS between t0 and t1.
export function longestQuiet(fr, t0, t1, thr) {
  let best = 0, run = 0, bestEnd = t0;
  for (let k = Math.max(0, Math.floor(t0 * 100)); k < Math.min(fr.length, Math.ceil(t1 * 100)); k++) {
    run = fr[k] < thr ? run + 1 : 0;
    if (run > best) { best = run; bestEnd = (k + 1) / 100; }
  }
  return { dur: best / 100, start: bestEnd - best / 100, end: bestEnd };
}
// Linear fades in place (seconds).
export function fade(x, fin = 0.008, fout = 0.025, sr = SR) {
  const a = Math.round(fin * sr), b = Math.round(fout * sr);
  for (let i = 0; i < a && i < x.length; i++) x[i] *= i / a;
  for (let i = 0; i < b && i < x.length; i++) x[x.length - 1 - i] *= i / b;
  return x;
}

// ---------- Loudness (ITU-R BS.1770, 48 kHz) ----------
function kweight(x) {
  const st = [[1.53512485958697, -2.69169618940638, 1.19839281085285, -1.69065929318241, 0.73248077421585],
    [1.0, -2.0, 1.0, -1.99004745483398, 0.99007225036621]];
  let y = x;
  for (const [b0, b1, b2, a1, a2] of st) {
    const o = new Float64Array(y.length); let x1 = 0, x2 = 0, y1 = 0, y2 = 0;
    for (let i = 0; i < y.length; i++) { const v = y[i]; const w = b0 * v + b1 * x1 + b2 * x2 - a1 * y1 - a2 * y2; x2 = x1; x1 = v; y2 = y1; y1 = w; o[i] = w; }
    y = o;
  }
  return y;
}
// Gated integrated loudness (LUFS) of channels [L, R] (or [mono]) over [t0, t1] seconds.
// A mono signal is counted on both channels, as a centred voice is in a stereo mix.
export function loudness(chans, t0 = 0, t1 = Infinity, sr = SR) {
  const a = Math.max(0, Math.round(t0 * sr)), b = Math.min(chans[0].length, Math.round(t1 * sr));
  if (b - a < 0.4 * sr) return null;
  const kw = chans.map((c) => kweight(c.subarray(a, b)));
  const blk = Math.round(0.4 * sr), hop = Math.round(0.1 * sr), z = [];
  for (let s = 0; s + blk <= b - a; s += hop) {
    let sum = 0; for (const k of kw) { let q = 0; for (let i = s; i < s + blk; i++) q += k[i] * k[i]; sum += q / blk; }
    z.push(chans.length === 1 ? 2 * sum : sum);
  }
  const L = (v) => -0.691 + 10 * Math.log10(Math.max(v, 1e-18));
  let g = z.filter((v) => L(v) > -70); if (!g.length) return null;
  const rel = L(g.reduce((s, v) => s + v, 0) / g.length) - 10;
  g = g.filter((v) => L(v) > rel);
  return L(g.reduce((s, v) => s + v, 0) / g.length);
}
// Whole-file integrated loudness and true peak from ffmpeg's ebur128 (the reference numbers).
export function ebur128(file) {
  const r = spawnSync('ffmpeg', ['-nostdin', '-v', 'info', '-i', file, '-vn', '-af', 'ebur128=peak=true', '-f', 'null', '-'], { maxBuffer: BIG });
  const s = String(r.stderr), sum = s.slice(s.lastIndexOf('Summary:'));
  const num = (re) => { const m = sum.match(re); return m ? Number(m[1]) : null; };
  return { I: num(/I:\s+(-?[\d.]+) LUFS/), LRA: num(/LRA:\s+(-?[\d.]+) LU/), TP: num(/Peak:\s+(-?[\d.]+) dBFS/) };
}

// ---------- Listening (cached by file content) ----------
const sha = (file) => crypto.createHash('sha1').update(fs.readFileSync(file)).digest('hex').slice(0, 16);
// Words [{w, s, e}] heard in an audio or video file, by Parakeet on this computer (free, no key).
export function hear(file, cacheDir) {
  const out = path.join(cacheDir, `heard-${sha(file)}.json`);
  if (!fs.existsSync(out)) {
    fs.mkdirSync(cacheDir, { recursive: true });
    const dir = fs.mkdtempSync(path.join(cacheDir, 'tmp-'));
    const r = spawnSync('bash', ['-c', 'npx --yes hyperframes@0.10.19 transcribe "$IN" -d "$DIR" --engine parakeet --json < /dev/null'],
      { env: { ...process.env, IN: path.resolve(file), DIR: dir }, maxBuffer: BIG });
    const made = path.join(dir, 'transcript.json');
    const ok = r.status === 0 && fs.existsSync(made);
    if (ok) fs.renameSync(made, out);
    fs.rmSync(dir, { recursive: true, force: true });
    if (!ok) throw new Error(`could not listen to ${path.basename(file)} (run setup-voice.sh if it is not set up): ${(String(r.stdout) + String(r.stderr)).trim().slice(-300)}`);
  }
  return JSON.parse(fs.readFileSync(out, 'utf8')).map((x) => ({ w: x.text.trim(), s: x.start, e: x.end })).filter((x) => x.w && !/^[[(♪]/.test(x.w));
}

// ---------- Words: normalise and align script to transcript ----------
const SPOKEN = [['okay', 'ok'],
  // number words 0-10 compare as digits ("press 1" heard as "press one"; "10DLC" heard as "ten DLC" or "10 DLC"
  // joins to "10dlc"), on both the script and the transcript side
  ...['zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten'].map((w, i) => [w, String(i)])].map(([a, b]) => [a.split(' '), b]);
// Names the voice needs spelled for the ear. <project>/spoken.json: { "Acme C R M": "AcmeCRM" }, the way
// voice-lines.tsv spells it -> the way captions show it.
const NAMES = [];
export function loadSpoken(projectDir) {
  const f = path.join(projectDir, 'spoken.json');
  if (NAMES.length || !fs.existsSync(f)) return;
  const norm = (t) => t.toLowerCase().replace(/[^a-z0-9 ]/g, '').trim();
  for (const [said, shown] of Object.entries(JSON.parse(fs.readFileSync(f, 'utf8')))) { NAMES.push([said, shown]); SPOKEN.unshift([norm(said).split(/\s+/), norm(shown).replace(/ /g, '')]); }
}
export const written = (t) => NAMES.reduce((s, [said, shown]) => s.replaceAll(said, shown), t);
// Script or transcript text -> normalised tokens with flags from the punctuation that followed them.
export function tokens(text) {
  const out = [];
  for (const raw of String(text).replace(/[’‘]/g, "'").replace(/…/g, '.').split(/\s+/)) {
    if (!raw) continue;
    const parts = raw.split(/[-–—/]/).filter(Boolean);
    parts.forEach((p, k) => {
      const w = p.toLowerCase().replace(/'/g, '').replace(/[^a-z0-9]/g, '');
      if (!w) return;
      const last = k === parts.length - 1;
      out.push({ w, raw, eos: last && /[.?!]["')\]]*$/.test(raw), comma: last && /[,;:]["')\]]*$/.test(raw) });
    });
  }
  // Spoken forms of names and numbers.
  for (const [pat, rep] of SPOKEN)
    for (let i = 0; i + pat.length <= out.length; i++)
      if (pat.every((p, k) => out[i + k].w === p)) out.splice(i, pat.length, { ...out[i + pat.length - 1], w: rep });
  return out;
}
// Transcript words [{w, s, e}] -> normalised tokens [{w, s, e}] (punctuation off, spoken forms joined).
export function hypTokens(words) {
  const out = [];
  for (const x of words) { const w = String(x.w).toLowerCase().replace(/[\u2019']/g, '').replace(/[^a-z0-9]/g, ''); if (w) out.push({ w, s: x.s, e: x.e }); }
  for (const [pat, rep] of SPOKEN)
    for (let i = 0; i + pat.length <= out.length; i++)
      if (pat.every((p, k) => out[i + k].w === p)) out.splice(i, pat.length, { w: rep, s: out[i].s, e: out[i + pat.length - 1].e });
  return out;
}
// Align reference tokens (each {w, s, e}). Joins split forms both ways
// ("acme" "crm" = "acmecrm"). Returns per reference token { j0, j1, exact } or null (missing).
export function align(ref, hyp) {
  const R = ref.map((t) => t.w), H = hyp.map((t) => t.w), n = R.length, m = H.length;
  const D = Array.from({ length: n + 1 }, () => new Float64Array(m + 1).fill(Infinity));
  const P = Array.from({ length: n + 1 }, () => new Array(m + 1));
  D[0][0] = 0;
  for (let i = 0; i <= n; i++) for (let j = 0; j <= m; j++) {
    const d = D[i][j]; if (d === Infinity) continue;
    const step = (ii, jj, c, op) => { if (ii <= n && jj <= m && d + c < D[ii][jj]) { D[ii][jj] = d + c; P[ii][jj] = [i, j, op]; } };
    if (i < n && j < m) step(i + 1, j + 1, R[i] === H[j] ? 0 : 1, R[i] === H[j] ? 'eq' : 'sub');
    if (i < n) step(i + 1, j, 1, 'del');
    if (j < m) step(i, j + 1, 1, 'ins');
    for (let k = 2; k <= 5; k++) { // up to 5 pieces: "10 d l c" = "10dlc"
      if (i < n && j + k <= m && H.slice(j, j + k).join('') === R[i]) step(i + 1, j + k, 0, 'joinH');
      if (j < m && i + k <= n && R.slice(i, i + k).join('') === H[j]) step(i + k, j + 1, 0, 'joinR');
    }
  }
  const res = new Array(n).fill(null);
  let i = n, j = m;
  while (i > 0 || j > 0) {
    const [pi, pj, op] = P[i][j];
    if (op === 'eq' || op === 'joinH') res[pi] = { j0: pj, j1: j - 1, exact: true };
    else if (op === 'sub') res[pi] = { j0: pj, j1: j - 1, exact: false, heard: H[pj] };
    else if (op === 'joinR') for (let k = pi; k < i; k++) res[k] = { j0: pj, j1: pj, exact: true };
    i = pi; j = pj;
  }
  return res;
}
// Start/end of an aligned token in hypothesis time.
export const span = (a, hyp) => (a ? { s: hyp[a.j0].s, e: hyp[a.j1].e } : null);

// ---------- WebVTT ----------
export const ts = (t) => {
  const ms = Math.max(0, Math.round(t * 1000));
  const h = Math.floor(ms / 3600000), m = Math.floor((ms % 3600000) / 60000), s = Math.floor((ms % 60000) / 1000);
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}.${String(ms % 1000).padStart(3, '0')}`;
};
export function parseVtt(file) {
  const cues = [], lines = fs.readFileSync(file, 'utf8').replace(/\r/g, '').split('\n');
  const sec = (s) => s.trim().split(':').reverse().reduce((a, x, k) => a + Number(x) * 60 ** k, 0);
  for (let i = 0; i < lines.length; i++) {
    if (!lines[i].includes('-->')) continue;
    const [a, b] = lines[i].split('-->').map((x) => sec(x.split(' ').filter(Boolean)[0]));
    const text = []; i++;
    while (i < lines.length && lines[i].trim()) text.push(lines[i].trim()), i++;
    cues.push({ start: a, end: b, text: text.join(' ') });
  }
  return cues;
}
export function formatVtt(cues) {
  return 'WEBVTT\n\n' + cues.map((c, i) => `${i + 1}\n${ts(c.start)} --> ${ts(c.end)}\n${c.text}\n`).join('\n');
}
// A cue whose text is a call recording, briefing or other non-narrator audio.
export const isNonNarrator = (text) => /^\[/.test(text.trim()) || SPEAKER.test(text.trim());
// A speaker label: "Jamie:", "AI:", "Dr. Priya Nair:" (up to 3 capitalised words), after an optional "[Call]".
const SPEAKER = /^(?:\[[^\]]*\]\s*)?[A-Z][\w.'’-]*(?:\s[A-Z][\w.'’-]*){0,2}:\s/;
// Which cues are call audio (not the narrator): "[...]"-tagged or speaker-labelled cues, and unlabelled cues
// that run on from one with no gap (one call clip split over several cues).
export const callCues = (cues) => { const o = []; cues.forEach((c, i) => { o[i] = isNonNarrator(c.text) || (i > 0 && o[i - 1] && Math.abs(c.start - cues[i - 1].end) < 0.01); }); return o; };
// The spoken words of a cue: tag and speaker label dropped.
export const speechOf = (text) => text.trim().replace(/^(?:\[[^\]]*\]\s*)?(?:[A-Z][\w.'’-]*(?:\s[A-Z][\w.'’-]*){0,2}:\s+)?/, '');
// Loudness of one line: from its first word's start to its last word's end (BS.1770 gating drops the pause a
// transcript's last word runs into); at least 0.5 s.
export function cueLevel(chans, words) {
  if (!words.length) return null;
  let a = Math.min(...words.map((w) => w.s)), b = Math.max(...words.map((w) => w.e));
  if (b - a < 0.5) { const m = (a + b) / 2; a = m - 0.25; b = m + 0.25; }
  return loudness(chans, a, b);
}
// Split a line into caption cues: sentences, then a long sentence at the comma nearest its middle (<= 84 chars).
export function chunkText(text, max = 84) {
  const split = (s) => {
    if (s.length <= max) return [s];
    const mid = s.length / 2; let best = -1;
    for (let i = s.indexOf(','); i !== -1; i = s.indexOf(',', i + 1)) if (best === -1 || Math.abs(i - mid) < Math.abs(best - mid)) best = i;
    if (best === -1) { best = s.lastIndexOf(' ', mid); return [s.slice(0, best), ...split(s.slice(best + 1))]; }
    return [...split(s.slice(0, best + 1)), ...split(s.slice(best + 2))];
  };
  return (text.match(/[^.?!]+[.?!]+|[^.?!]+$/g) || [text]).map((s) => s.trim()).filter(Boolean).flatMap(split);
}
// Time cue texts from real word times. cues: [{ text, lo, hi }] in order, where lo/hi bound where the
// cue's words may be (seconds; the piece or segment they belong to). words: [{ w, s, e }] in film time.
// Each cue runs from its first word's start - lead to its last word's end + tail, never into the next
// cue. Returns cues with start/end and `timedBy` ('words' or 'share' when no word matched).
export function timeCues(cues, words, { lead = 0.05, tail = 0.15 } = {}) {
  const ref = [], owner = [];
  cues.forEach((c, ci) => tokens(speechOf(c.text)).forEach((t) => { ref.push(t); owner.push(ci); })); // tags and speaker labels aren't spoken
  words = hypTokens(words);
  const al = align(ref, words);
  const out = cues.map((c) => ({ ...c, s: null, e: null }));
  al.forEach((a, k) => {
    if (!a) return; const o = out[owner[k]], sp = span(a, words);
    if (sp.s < (o.lo ?? -Infinity) - 0.3 || sp.e > (o.hi ?? Infinity) + 0.3) return; // matched a word somewhere else
    o.s = o.s === null ? sp.s : Math.min(o.s, sp.s); o.e = o.e === null ? sp.e : Math.max(o.e, sp.e);
  });
  // Fallback: the cue's own `fallback` {start, end}, else share of characters inside lo..hi.
  for (const o of out) {
    if (o.s !== null) { o.timedBy = 'words'; continue; }
    if (o.fallback) { o.timedBy = 'share'; o.s = o.fallback.start; o.e = o.fallback.end; continue; }
    o.timedBy = 'share';
    const grp = out.filter((x) => x.lo === o.lo && x.hi === o.hi), tot = grp.reduce((s, x) => s + x.text.length, 0);
    let t = o.lo; for (const x of grp) { const d = (o.hi - o.lo) * x.text.length / tot; if (x === o) { o.s = t; o.e = t + d; } t += d; }
  }
  for (let i = 0; i < out.length; i++) {
    const o = out[i], nx = out[i + 1];
    o.start = Math.max(0, o.s - (o.timedBy === 'words' ? lead : 0));
    o.end = o.e + (o.timedBy === 'words' ? tail : 0);
    if (nx) { const ns = nx.s - (nx.timedBy === 'words' ? lead : 0); if (o.end > ns) o.end = Math.max(o.e, ns); }
  }
  for (let i = 1; i < out.length; i++) if (out[i].start < out[i - 1].end) out[i].start = out[i - 1].end;
  return out.map(({ s, e, lo, hi, fallback, ...c }) => c);
}
