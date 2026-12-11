// Writes the WebVTT caption file and a plain transcript from <project>/rec/timing.json (made by build-video.mjs).
//   node build-vtt.mjs <project-dir> <out.vtt> <out-transcript.md>
// Text comes from each voice clip's `text` (voice-lines.tsv, with spoken.json names as captions show them,
// or the `text` given on a piece in video.config.mjs). Cues are <= ~84 characters, split at sentences and
// commas, and timed from real word times: each clip's heard words (<voice>/<id>.words.json from
// process-voice.sh, or heard here once per clip and cached), placed where the piece plays.
// A cue with no word times (a call recording, a failed transcript) falls back to character share; the
// script prints which.
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import * as L from '../lib/audio-lib.mjs';

const [proj, outVtt, outTxt] = process.argv.slice(2);
if (!outTxt) { console.error('usage: node build-vtt.mjs <project-dir> <out.vtt> <out-transcript.md>'); process.exit(2); }
const P = path.resolve(proj);
L.loadSpoken(P);
const timing = JSON.parse(fs.readFileSync(path.join(P, 'rec/timing.json'), 'utf8'));
const VDIR = path.join(P, timing.vdir ?? 'video/assets/voice');

// Word times of one clip, in clip seconds.
const cache = {};
const clipWords = (id) => {
  if (cache[id]) return cache[id];
  const wav = path.join(VDIR, `${id}.wav`), wf = path.join(VDIR, `${id}.words.json`);
  const sha = crypto.createHash('sha1').update(fs.readFileSync(wav)).digest('hex').slice(0, 16);
  if (fs.existsSync(wf)) { const j = JSON.parse(fs.readFileSync(wf, 'utf8')); if (j.sha === sha) return (cache[id] = j.words); }
  try { return (cache[id] = L.hear(wav, path.join(VDIR, '.heard'))); } catch (e) { console.warn(`! ${id}: no word times (${e.message}): character share`); return (cache[id] = []); }
};

const cues = [], words = [];
for (const v of timing.voice) {
  if (!v.text) { console.warn(`! ${v.id} has no text: no caption`); continue; }
  for (const text of L.chunkText(v.text)) cues.push({ text, lo: v.start, hi: v.start + v.dur });
  if (!v.file) continue; // a call recording or other non-narrator clip: character share
  for (const w of clipWords(v.file)) {
    const mid = (w.s + w.e) / 2; // heard times are good to about 0.1 s: the word's middle says which piece it is in
    if (mid < v.mediaStart || mid > v.mediaStart + v.dur) continue;
    words.push({ ...w, s: v.start + Math.max(0, w.s - v.mediaStart), e: v.start + Math.min(v.dur, w.e - v.mediaStart) });
  }
}
words.sort((a, b) => a.s - b.s);
const timed = L.timeCues(cues, words);
fs.writeFileSync(outVtt, L.formatVtt(timed));
const share = timed.filter((c) => c.timedBy === 'share');
for (const c of share) if (!L.isNonNarrator(c.text)) console.warn(`! cue "${c.text.slice(0, 40)}..." timed by character share (no word times matched)`);

// Transcript: one paragraph per scene (a call recording's line is left out of the prose).
const paras = [];
for (const v of timing.voice) {
  if (!v.text || v.text.startsWith('[')) continue;
  const last = paras[paras.length - 1];
  if (last && last.scene === v.scene) last.text += ' ' + v.text; else paras.push({ scene: v.scene, text: v.text });
}
fs.writeFileSync(outTxt, paras.map((p) => p.text).join('\n\n') + '\n');
console.log(`cues ${timed.length} (${timed.length - share.length} from word times, ${share.length} by character share), paragraphs ${paras.length}`);
