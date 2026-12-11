// Builds a video's HyperFrames composition from the recorded take and a config file.
//   node build-video.mjs <project-dir>
// <project-dir>/video.config.mjs describes the video (the template is assets/project/video.config.mjs).
// Writes <video>/index.html and <video>/compositions/{cards,captions,<overlays>}.html, plus
// <project-dir>/rec/timing.json (what plays when; build-vtt.mjs turns it into captions + transcript).
// Edit the config, never the generated HTML: the next build overwrites it.
// Audio rules it enforces (it stops with an error rather than build a faulty mix):
//  - every piece cut (from/to inside a clip) lands in silence: nothing above -40 dBFS within 40 ms of it;
//  - every piece is written as its own WAV under assets/<voice>/pieces/ with an 8 ms fade-in and 25 ms fade-out;
//  - every sentence break is at least 0.2 s, between pieces and inside them (word times from process-voice.sh);
//  - the music bed covers the whole film without dropping out (music-bed.sh loops before the track's real end).
// The final encode (2 s keyframes, faststart) is encode-final.sh, after the HyperFrames render.
import fs from 'node:fs';
import path from 'node:path';
import { execSync } from 'node:child_process';
import { pathToFileURL } from 'node:url';
import * as AL from '../lib/audio-lib.mjs';

const PROJ = path.resolve(process.argv[2] || '.');
// The config's default export is a function that receives the overlay library (overlays.mjs).
const lib = await import(new URL('./overlays.mjs', import.meta.url).href);
const cfgExport = (await import(pathToFileURL(path.join(PROJ, 'video.config.mjs')).href)).default;
const C = typeof cfgExport === 'function' ? cfgExport(lib) : cfgExport;
// Brand: colours and font for the cards, labels and overlays. logo: a file in video/assets/, or leave it out.
const B = lib.setBrand(C.brand ?? {});
const logo = B.logo ? `assets/${B.logo}` : null;
AL.loadSpoken(PROJ); // spoken.json: names spelled for the ear -> as captions show them
const VID = path.join(PROJ, C.video ?? 'video');
const TAKE = path.join(PROJ, C.take ?? 'rec/take');
const FOOTAGE = C.footage ?? 'assets/footage/tour.mp4';
const VDIR = C.voiceDir ?? 'voice';
const RATE = C.rate ?? 1.2; // footage speed (data-playback-rate). The voice is made at its final speed, never time-stretched
const XF = C.crossfade ?? 0.3; // crossfade at each cut
const T0 = C.titleLength ?? 4.1; // the title card runs 0..T0, footage starts at T0
const r = (n) => Math.round(n * 1000) / 1000;
const read = (f, d) => (fs.existsSync(f) ? JSON.parse(fs.readFileSync(f, 'utf8')) : d);
const sh = (cmd) => execSync(cmd, { stdio: ['ignore', 'pipe', 'pipe'] }).toString().trim();

const marks = read(path.join(TAKE, 'marks.json'));
const M = (k) => { if (marks[k] === undefined) throw new Error(`missing mark ${k} in ${TAKE}/marks.json`); return marks[k]; };
const footDur = Number(sh(`ffprobe -v error -show_entries format=duration -of csv=p=0 "${path.join(VID, FOOTAGE)}"`));
// Kept pieces of the capture in source seconds. Cut stalls (missed locators, loading flashes, idle holds).
const SEGS = read(path.join(TAKE, 'segs.json'), [[Math.max(0.1, M(C.scenes[0].mark)), footDur - 0.1]]);
let acc = T0;
const segs = SEGS.map(([a, b]) => { const s = { a, b, out: acc }; acc += (b - a) / RATE; s.end = acc; return s; });
const FOOT_END = r(acc);
const map = (t) => { for (const s of segs) if (t >= s.a - 1e-6 && t <= s.b + 1e-6) return r(s.out + (t - s.a) / RATE); return null; };
const mapNear = (t) => { const m = map(t); if (m !== null) return m; for (const s of segs) if (t < s.a) return s.out; return FOOT_END; };
const at = (k, d = 0) => r(mapNear(M(k)) + d); // film time of a mark

// Voice files and their spoken text (voice-lines.tsv: id <tab> model <tab> text, phonetic spelling).
const VO = Object.fromEntries(fs.readdirSync(path.join(VID, 'assets', VDIR)).filter((f) => f.endsWith('.wav'))
  .map((f) => [f.slice(0, -4), Number(sh(`ffprobe -v error -show_entries format=duration -of csv=p=0 "${path.join(VID, 'assets', VDIR, f)}"`))]));
const TEXT = {};
const tsv = path.join(PROJ, C.voiceLines ?? 'voice-lines.tsv');
if (fs.existsSync(tsv)) for (const line of fs.readFileSync(tsv, 'utf8').split(/\r?\n/)) { const [id, , text] = line.split('\t'); if (id && text) TEXT[id] = AL.written(text.trim()); }
const need = (f) => { if (VO[f] === undefined) throw new Error(`no voice file assets/${VDIR}/${f}.wav`); return VO[f]; };
const VPATH = (f) => path.join(VID, 'assets', VDIR, `${f}.wav`);
const PCM = {}; const pcmOf = (file) => (PCM[file] ??= AL.decode(file));
// Word times per clip (written by process-voice.sh with the lines file), only if they match the clip as it is now.
const WORDS = {};
const wordsOf = (f) => {
  if (f in WORDS) return WORDS[f];
  const wf = path.join(VID, 'assets', VDIR, `${f}.words.json`);
  let w = null;
  if (fs.existsSync(wf)) { const j = JSON.parse(fs.readFileSync(wf, 'utf8')); if (j.sha === sh(`shasum "${VPATH(f)}"`).slice(0, 16)) w = j; }
  return (WORDS[f] = w);
};
const QUIET = C.cutQuietDb ?? -40; // a cut needs every 10 ms within +-40 ms under this level
const GAP = C.pieceGap ?? 0.2; // silence added between two pieces (sentence breaks need >= 0.2 s)
const errors = [];

const SCENES = C.scenes.map((s) => ({ ...s, t: mapNear(M(s.mark)) }));
SCENES[0].t = T0;

// Place voice. A scene's line starts 0.3 s after its scene; a line that covers several screens is
// split into pieces at its pauses (find them with process-voice.sh) and each piece waits for its mark.
// Nothing overlaps: a piece never starts before the previous one ended + 0.18 s.
const voice = [];
let prevEnd = 0;
const wantOf = (w, s) => (Array.isArray(w) ? at(w[0], w[1] ?? 0) : typeof w === 'number' ? s.t + w : s.t + 0.3);
for (const [si, s] of SCENES.entries()) {
  const pieces = s.pieces ?? [{ from: 0 }];
  for (const [pi, p] of pieces.entries()) {
    const want = si === 0 && pi === 0 && !p.at ? T0 + 0.4 : wantOf(p.at, s);
    if (p.src) { // a non-voice clip, e.g. a call recording playing in the app
      const start = r(Math.max(want, prevEnd + (p.gap ?? 0.25)));
      voice.push({ id: p.id, src: p.src, start, want: r(want), mediaStart: p.from ?? 0, dur: p.dur, vol: p.vol ?? 0.85, scene: s.mark, text: p.text });
      if (p.from) { const x = pcmOf(path.join(VID, p.src)), lvl = AL.levelAround(x, p.from, 0.04); if (lvl > QUIET) console.warn(`! ${p.id}: from ${p.from} s is inside sound (${lvl.toFixed(1)} dBFS); the 8 ms fade keeps it from ticking, but check the first word.`); }
      prevEnd = start + p.dur; continue;
    }
    const f = p.file ?? s.vo;
    const a = p.from ?? 0, b = p.to ?? need(f);
    for (const [edge, t] of [['from', a], ['to', b]]) { // a cut inside the clip must land in silence
      if (t <= 0.001 || t >= need(f) - 0.001) continue;
      const x = pcmOf(VPATH(f)), lvl = AL.levelAround(x, t, 0.04);
      if (lvl > QUIET) {
        const lo = AL.quietest(x, Math.max(0, t - 0.6), t), hi = AL.quietest(x, t, Math.min(need(f), t + 0.6));
        errors.push(`piece ${pieces.length > 1 ? `${f} #${pi + 1}` : f}: ${edge} ${t} s lands in sound (${lvl.toFixed(1)} dBFS within 40 ms). Quietest points nearby: ${lo.t.toFixed(2)} s (${lo.level.toFixed(0)} dB), ${hi.t.toFixed(2)} s (${hi.level.toFixed(0)} dB); a cut needs ${QUIET} dB.`);
      }
    }
    const wj = wordsOf(f);
    if (wj) { // sentence breaks inside this piece
      const ref = AL.tokens(wj.text), hw = AL.hypTokens(wj.words), al = AL.align(ref, hw), fr = AL.frames(pcmOf(VPATH(f)));
      for (let k = 0; k < ref.length - 1; k++) {
        if (!ref[k].eos || !al[k] || !al[k + 1]) continue;
        const x0 = AL.span(al[k], hw), x1 = AL.span(al[k + 1], hw);
        if (x0.e < a || x1.s > b) continue;
        const q = AL.longestQuiet(fr, (x0.s + x0.e) / 2, (x1.s + x1.e) / 2, QUIET);
        if (q.dur < 0.2) errors.push(`${f}: the sentence break after "${ref[k].raw}" (${x0.e.toFixed(2)} s) has ${q.dur.toFixed(2)} s of silence; it needs 0.2 s. Run process-voice.sh with the lines file (it widens it).`);
      }
    } else console.warn(`! ${f}: no current word times (${f}.words.json): sentence breaks inside it are not checked. Run process-voice.sh with the lines file.`);
    const start = r(Math.max(want, prevEnd + GAP));
    const id = p.id ?? (pieces.length > 1 ? `vo-${f}-${pi + 1}` : `vo-${f}`);
    voice.push({ id, file: f, start, want: r(want), mediaStart: a, dur: r(b - a), scene: s.mark, text: p.text ?? (pieces.length === 1 ? TEXT[f] : undefined) });
    prevEnd = start + (b - a);
  }
}
const END_START = FOOT_END; // the app shrinks into a card here; the end card takes the left
const endVo = C.end.vo;
const endStart = r(Math.max(END_START + 0.9, prevEnd + GAP));
voice.push({ id: `vo-${endVo}`, file: endVo, start: endStart, mediaStart: 0, dur: r(need(endVo)), scene: 'end', text: TEXT[endVo] });
const DUR = r(endStart + need(endVo) + 2.8);
for (const v of voice) if (v.file && !v.text) console.warn(`! no caption text for ${v.id}: add text: '...' to that piece`);
if (errors.length) { for (const e of errors) console.error(`✗ ${e}`); console.error(`\n${errors.length} voice error(s): nothing was built. Fix the config (from/to) or re-process the voice.`); process.exit(1); }

// Every piece becomes its own WAV with an 8 ms fade-in and 25 ms fade-out, so no clip edge leaves a waveform step.
const PDIR = path.join(VID, 'assets', VDIR, 'pieces');
fs.rmSync(PDIR, { recursive: true, force: true }); fs.mkdirSync(PDIR, { recursive: true });
for (const v of voice) {
  const src = v.file ? VPATH(v.file) : path.join(VID, v.src);
  const x = pcmOf(src), a = Math.round(v.mediaStart * AL.SR), b = Math.min(x.length, a + Math.round(v.dur * AL.SR));
  AL.writeWav(path.join(PDIR, `${v.id}.wav`), AL.fade(x.slice(a, b)));
  v.piece = `assets/${VDIR}/pieces/${v.id}.wav`;
}

// The music bed must cover the film and never drop out (a loop crossfaded into the track's own
// fade-out goes quiet).
if (C.music !== false) {
  const bedFile = path.join(VID, C.music?.src ?? 'assets/bgm/bed.wav');
  const bedLen = Number(sh(`ffprobe -v error -show_entries format=duration -of csv=p=0 "${bedFile}"`));
  if (bedLen < DUR) errors.push(`music bed ${path.basename(bedFile)} is ${bedLen.toFixed(1)} s, the film ${DUR} s: remake it with music-bed.sh (length >= film + 5 s).`);
  const m = AL.decode(bedFile, { sr: 8000, t: DUR }), lv = [];
  for (let k = 0; (k + 1) * 4000 <= m.length; k++) lv.push(AL.rmsDb(m, k * 4000, (k + 1) * 4000));
  const med = [...lv].sort((p, q) => p - q)[Math.floor(lv.length / 2)];
  lv.forEach((l, k) => { if (l < med - 15 && k * 0.5 >= 2 && k * 0.5 < DUR - 3) errors.push(`music bed drops out at ${(k * 0.5).toFixed(1)} s (${(l - med).toFixed(0)} dB under its median): remake it with music-bed.sh, which loops before the track's real end.`); });
  if (errors.length) { for (const e of [...new Set(errors)].slice(0, 5)) console.error(`✗ ${e}`); process.exit(1); }
}

// Context for overlays and timing callbacks.
const ctx = { at, mapNear, voice, vo: (id) => { const v = voice.find((x) => x.id === id); if (!v) throw new Error(`no voice clip ${id}`); return v; }, END_START, DUR, r };

// Captions: shown only as each section starts (3.2 s), never as running subtitles.
const capScenes = SCENES.filter((s) => s.cap);
const NF = capScenes.length - 1;
const caps = capScenes.map((s, i) => {
  const start = r(i === 0 ? T0 + 0.4 : s.t + 0.2);
  const k = SCENES.indexOf(s);
  const next = k + 1 < SCENES.length ? SCENES[k + 1].t : END_START;
  return { id: `cap-${i}`, start, dur: r(Math.min(3.2, next - 0.15 - start)), text: s.cap, n: i };
});

const clicks = (marks.clicks || []).map(map).filter((t) => t !== null).map((t) => r(t - 0.04)); // click sfx peak on the ring
const CAM = read(path.join(TAKE, 'cam.json'), []);
const cam = CAM.flatMap((c) => [
  { at: at(c.in, c.inD ?? 0), to: c.to, d: c.d ?? 0.7, note: c.note },
  { at: at(c.out, c.outD ?? 0), to: { scale: 1, x: 0, y: 0 }, d: 0.6 },
]);
const overlays = (C.overlays ?? []).map((o, i) => {
  const start = r(o.start(ctx));
  const dur = r(typeof o.dur === 'function' ? o.dur(ctx, start) : o.dur);
  return { ...o, start, dur, track: 10 + i };
});

// First and last stills (the title push-in and the end card show them).
fs.mkdirSync(path.join(VID, 'assets/stills'), { recursive: true });
const still = (name, t) => { const out = path.join(VID, 'assets/stills', name); if (!fs.existsSync(out)) sh(`ffmpeg -y -v error -ss ${t} -i "${path.join(VID, FOOTAGE)}" -frames:v 1 "${out}"`); };
still('first.png', segs[0].a);
still('last.png', Math.max(0, segs[segs.length - 1].b - 0.1));

// ---------- index.html ----------
const videoTags = segs.map((s, i) => `          <video id="tour-${i + 1}" class="shot clip" src="${FOOTAGE}" muted playsinline data-start="${r(s.out)}" data-duration="${r(s.end - s.out + (i < segs.length - 1 ? XF : 0))}" data-media-start="${s.a}" data-playback-rate="${RATE}" data-track-index="${2 + (i % 2)}"></video>`).join('\n');
const voTags = voice.map((v) => `      <audio id="${v.id}" class="clip" src="${v.piece}" data-start="${v.start}" data-duration="${v.dur}" data-volume="${v.vol ?? 1}" data-track-index="5"></audio>`).join('\n');
const clickTags = clicks.map((t, i) => `      <audio id="sfx-c${i + 1}" class="clip" src="assets/sfx/click.mp3" data-start="${t}" data-duration="0.366" data-volume="0.5" data-track-index="6"></audio>`).join('\n');
const SFXLEN = { click: 0.366, pop: 0.72, whoosh: 0.575, sparkle: 1.8 };
const ovSfx = overlays.flatMap((o) => (o.sfx ?? []).map((x, j) => `      <audio id="sfx-${o.id}-${j + 1}" class="clip" src="assets/sfx/${x.file}.mp3" data-start="${r(o.start + x.at)}" data-duration="${SFXLEN[x.file]}" data-volume="${x.vol ?? 0.2}" data-track-index="7"></audio>`)).join('\n');
const fadeIns = segs.slice(1).map((s, i) => `      tl.fromTo("#tour-${i + 2}", { opacity: 0 }, { opacity: 1, duration: ${XF}, ease: "none" }, ${r(s.out)});`).join('\n');
const camTweens = cam.map((c) => `      tl.to("#cam", { scale: ${c.to.scale}, x: ${c.to.x}, y: ${c.to.y}, duration: ${c.d}, ease: "power2.inOut" }, ${r(c.at)});${c.note ? ' // ' + c.note : ''}`).join('\n');
const mv = C.music || {};
// A first line that starts on the title card gets the under-voice level from its first word.
const early = voice[0].start < T0 + 0.4;
const duck0 = early ? r(Math.max(0.05, voice[0].start - 0.45)) : T0 - 0.2, duck1 = early ? r(Math.max(duck0 + 0.3, voice[0].start - 0.05)) : T0 + 0.4;
const music = { version: 1, lanes: [{ target: 'volume', points: [
  { t: 0, v: mv.title ?? 0.26 }, { t: duck0, v: mv.title ?? 0.26 }, { t: duck1, v: mv.underVoice ?? 0.05 },
  { t: r(DUR - 2.6), v: mv.underVoice ?? 0.05 }, { t: r(DUR - 2.0), v: mv.end ?? 0.2 }, { t: DUR, v: 0 },
] }] };
const ovHosts = overlays.map((o) => `      <div id="${o.id}" data-composition-id="${o.id}" data-composition-src="compositions/${o.id}.html" data-track-kind="graphics" data-start="${o.start}" data-duration="${o.dur}" data-track-index="${o.track}" data-width="1920" data-height="1080"></div>`).join('\n');

const index = `<!doctype html>
<html lang="en">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=1920, height=1080" />
    <script src="https://cdn.jsdelivr.net/npm/gsap@3.15.0/dist/gsap.min.js"></script>
    <style>
      :root { --ground: ${B.ground}; --ink: ${B.ink}; --accent: ${B.accent}; }
      * { margin: 0; padding: 0; box-sizing: border-box; }
      html, body { margin: 0; width: 1920px; height: 1080px; overflow: hidden; background: var(--ground); }
      #root { position: relative; width: 100%; height: 100%; overflow: hidden; background: var(--ground); font-family: "${B.font}", sans-serif; }
      #glow-a, #glow-b { position: absolute; width: 1400px; height: 1400px; border-radius: 50%; }
      #glow-a { left: -380px; top: -560px; background: radial-gradient(circle, ${B.accent}29 0%, ${B.accent}00 62%); }
      #glow-b { left: 900px; top: 260px; background: radial-gradient(circle, ${B.accent}1a 0%, ${B.accent}00 60%); }
      #cards, #captions { position: absolute; inset: 0; }
      #cards { z-index: 1; }
      #card { position: absolute; inset: 0; z-index: 2; overflow: hidden; border-radius: 24px; background: #ffffff; box-shadow: 0 30px 80px rgba(15, 23, 42, 0.18); opacity: 0; }
      #cam { position: absolute; left: 0; top: 0; width: 1920px; height: 1080px; }
      .shot { position: absolute; left: 0; top: 0; width: 1920px; height: 1080px; object-fit: cover; }
      #captions { z-index: 3; }
${overlays.map((o) => `      #${o.id} { position: absolute; inset: 0; z-index: 4; }`).join('\n')}
    </style>
  </head>
  <body>
    <div id="root" data-composition-id="main" data-start="0" data-duration="${DUR}" data-width="1920" data-height="1080">
      <div id="glow-a"></div>
      <div id="glow-b"></div>

      <div id="cards" data-composition-id="cards" data-composition-src="compositions/cards.html" data-track-kind="graphics" data-start="0" data-duration="${DUR}" data-track-index="1" data-width="1920" data-height="1080"></div>

      <div id="card">
        <div id="cam" data-layout-allow-overflow>
          <!-- Screen recording, ${segs.length} pieces with ${XF} s crossfades. Generated by build-video.mjs from video.config.mjs. -->
          <img id="still-first" class="shot clip" src="assets/stills/first.png" alt="" data-start="${r(T0 - 0.7)}" data-duration="0.7" data-track-index="2" />
${videoTags}
          <img id="still-last" class="shot clip" src="assets/stills/last.png" alt="" data-start="${END_START}" data-duration="${r(DUR - END_START)}" data-track-index="4" />
        </div>
      </div>

      <div id="captions" data-composition-id="captions" data-composition-src="compositions/captions.html" data-track-kind="captions" data-start="0" data-duration="${DUR}" data-track-index="9" data-width="1920" data-height="1080"></div>
${ovHosts}

      <!-- Voice: trimmed, -16 LUFS; each piece faded 8 ms in, 25 ms out. -->
${voTags}

      <!-- Clicks: 0.04 s before each click ring so the peak lands on it. -->
${clickTags}
      <audio id="sfx-pop-mark" class="clip" src="assets/sfx/pop.mp3" data-start="0.05" data-duration="0.72" data-volume="0.25" data-track-index="7"></audio>
      <audio id="sfx-whoosh-in" class="clip" src="assets/sfx/whoosh.mp3" data-start="${r(T0 - 0.7)}" data-duration="0.575" data-volume="0.22" data-track-index="7"></audio>
      <audio id="sfx-whoosh-out" class="clip" src="assets/sfx/whoosh.mp3" data-start="${END_START}" data-duration="0.575" data-volume="0.22" data-track-index="7"></audio>
      <audio id="sfx-sparkle-next" class="clip" src="assets/sfx/sparkle.mp3" data-start="${r(END_START + 1.15)}" data-duration="1.8" data-volume="0.2" data-track-index="7"></audio>
${ovSfx}

      <!-- Music: ${mv.credit ?? ''} -->
      ${C.music === false ? '' : `<audio id="music" class="clip" src="${mv.src ?? 'assets/bgm/bed.wav'}" data-start="0" data-duration="${DUR}" data-volume="1" data-track-index="8" data-automation='${JSON.stringify(music)}'></audio>`}
    </div>
    <script>
      const tl = gsap.timeline({ paused: true });
      tl.fromTo("#glow-a", { x: 0, y: 0 }, { x: 260, y: 120, duration: ${DUR}, ease: "sine.inOut" }, 0);
      tl.fromTo("#glow-b", { x: 0, y: 0 }, { x: -320, y: -140, duration: ${DUR}, ease: "sine.inOut" }, 0);

      // The app pushes in from the right as the title leaves, then lands full-bleed.
      tl.set("#card", { opacity: 1 }, ${r(T0 - 0.7)});
      tl.fromTo("#card", { x: 1400, scale: 0.82, borderRadius: 24 }, { x: 0, duration: 0.75, ease: "power3.out", immediateRender: false }, ${r(T0 - 0.7)});
      tl.fromTo("#card", { scale: 0.82, borderRadius: 24 }, { scale: 1, borderRadius: 0, duration: 0.6, ease: "power2.inOut", immediateRender: false }, ${r(T0 - 0.3)});

      // Crossfades where pauses were cut out of the capture.
${fadeIns}

      // Camera punch-ins (footage px, origin top-left), never moving during a click.
      tl.fromTo("#cam", { scale: 1, x: 0, y: 0, transformOrigin: "0px 0px" }, { scale: 1, x: 0, y: 0, duration: 0.01 }, 0);
${camTweens}

      // Close: the app becomes a card on the right; next steps take the left.
      tl.to("#card", { scale: 0.56, x: 365, borderRadius: 42, duration: 0.75, ease: "power2.inOut" }, ${END_START});

      window.__timelines["main"] = tl;
    </script>
  </body>
</html>
`;

// ---------- cards.html (title card + end card) ----------
const T = C.title, E = C.end;
const foot = E.footer ?? B.name;
const endItems = (E.items ?? []).map((it, i) => `      <div id="e-${i + 1}" class="e-item${i === 0 ? ' first' : ''}"><span class="e-num">${it.n}</span>${it.text}</div>`).join('\n');
const endTimes = [...(E.items ?? []).map((it, i) => [`#e-${i + 1}`, r(endStart + (it.at ?? 1.5 + i * 1.6))]), ...(foot ? [['#e-foot', r(endStart + (E.footAt ?? 1.5 + (E.items ?? []).length * 1.6))]] : [])];
const cards = `<template>
  <style>
    #root { position: absolute; inset: 0; font-family: "${B.font}", sans-serif; color: ${B.ink}; pointer-events: none; }
    #title-card { position: absolute; left: 192px; top: 300px; width: 1100px; }
    #t-mark { width: 132px; height: 132px; border-radius: 30px; box-shadow: 0 18px 40px rgba(15, 23, 42, 0.16); }
    #t-kicker { margin-top: 40px; font-weight: 500; font-size: 32px; color: ${B.accentDark}; }
    #t-title { margin-top: 8px; font-weight: 700; font-size: ${T.size ?? 120}px; line-height: 1.02; letter-spacing: -0.03em; }
    #t-sub { margin-top: 22px; font-weight: 500; font-size: 36px; color: ${B.muted}; }
    #end-card { position: absolute; left: 160px; top: 230px; width: 620px; }
    #e-kicker { font-weight: 500; font-size: 32px; color: ${B.accentDark}; }
    #e-title { margin-top: 6px; font-weight: 700; font-size: 72px; line-height: 1.08; letter-spacing: -0.02em; }
    .e-item { margin-top: 26px; display: flex; align-items: center; gap: 22px; font-weight: 600; font-size: 36px; line-height: 1.2; }
    .e-num { flex: none; width: 58px; height: 58px; border-radius: 50%; background: ${B.ink}; color: #ffffff; display: flex; align-items: center; justify-content: center; font-size: 28px; }
    .e-item.first .e-num { background: ${B.accentDark}; }
    #e-foot { margin-top: 54px; display: flex; align-items: center; gap: 18px; font-weight: 500; font-size: 28px; color: ${B.muted}; }
    #e-foot img { width: 56px; height: 56px; border-radius: 14px; }
  </style>
  <div id="root" data-composition-id="cards" data-width="1920" data-height="1080">
    <div id="title-card" class="clip" data-start="0" data-duration="${T0}">
${logo ? `      <img id="t-mark" src="${logo}" alt="${B.name}" />\n` : ''}${T.kicker ? `      <div id="t-kicker">${T.kicker}</div>` : ''}
      <div id="t-title">${T.title}</div>
${T.subtitle ? `      <div id="t-sub">${T.subtitle}</div>` : ''}
    </div>
    <div id="end-card" class="clip" data-start="${r(END_START + 0.3)}" data-duration="${r(DUR - END_START - 0.3)}">
      <div id="e-kicker">${E.kicker ?? ''}</div>
      <div id="e-title">${E.title}</div>
${endItems}
${foot ? `      <div id="e-foot">${logo ? `<img src="${logo}" alt="" />` : ''}${foot}</div>` : ''}
    </div>
  </div>
  <script>
    const tl = gsap.timeline({ paused: true });
    ${logo ? `tl.fromTo("#t-mark", { scale: 0.92 }, { scale: 1, duration: 0.6, ease: "back.out(1.7)" }, 0);` : ''}
    ${T.kicker ? `tl.fromTo("#t-kicker", { opacity: 0, y: 26 }, { opacity: 1, y: 0, duration: 0.4, ease: "power3.out" }, 0.6);` : ''}
    tl.fromTo("#t-title", { y: 14 }, { y: 0, duration: 0.6, ease: "power3.out" }, 0);
    ${T.subtitle ? `tl.fromTo("#t-sub", { opacity: 0, y: 26 }, { opacity: 1, y: 0, duration: 0.4, ease: "power3.out" }, 1.15);` : ''}
    tl.to("#title-card", { opacity: 0, x: -80, duration: 0.35, ease: "power2.in" }, ${r(T0 - 0.45)});
    tl.fromTo("#e-kicker", { opacity: 0, y: 20 }, { opacity: 1, y: 0, duration: 0.35, ease: "power3.out" }, ${r(END_START + 0.6)});
    tl.fromTo("#e-title", { opacity: 0, y: 34 }, { opacity: 1, y: 0, duration: 0.4, ease: "power3.out" }, ${r(END_START + 0.75)});
    ${JSON.stringify(endTimes)}.forEach(([sel, t]) => { tl.fromTo(sel, { opacity: 0, x: -30 }, { opacity: 1, x: 0, duration: 0.35, ease: "power3.out" }, t); });
    window.__timelines["cards"] = tl;
  </script>
</template>
`;

// ---------- captions.html (section labels) ----------
const numbered = C.numberedCaptions ?? NF > 1;
const pipRow = (n) => Array.from({ length: NF }, (_, k) => `<i class="pip${k < n ? ' on' : ''}"></i>`).join('');
const capTags = caps.map((c) => {
  const top = c.n === 0 ? (C.firstCaptionLabel ?? 'Overview') : numbered ? `${c.n} of ${NF}<span class="pips">${pipRow(c.n)}</span>` : (C.captionLabel ?? 'Step ' + c.n);
  return `    <div id="${c.id}" class="cap clip" data-start="${c.start}" data-duration="${c.dur}">
      <div class="cap-box"><span class="cap-bar"></span><span><span class="cap-top">${top}</span><span class="cap-text" data-var-text="cap${c.n}">${c.text}</span></span></div>
    </div>`;
}).join('\n');
const captions = `<template>
  <style>
    #root { position: absolute; inset: 0; font-family: "${B.font}", sans-serif; pointer-events: none; }
    .cap { position: absolute; left: 192px; bottom: 96px; }
    .cap-box { display: flex; align-items: stretch; gap: 22px; padding: 18px 34px 20px 22px; border-radius: 22px; background: ${B.ink}ed; color: #ffffff; box-shadow: 0 18px 50px rgba(15, 23, 42, 0.28); white-space: nowrap; }
    .cap-bar { width: 8px; border-radius: 4px; background: ${B.accent}; flex: none; }
    .cap-top { display: flex; align-items: center; gap: 16px; font-weight: 500; font-size: 28px; line-height: 1.3; color: ${B.accentLight}; }
    .pips { display: flex; gap: 6px; }
    .pip { width: 18px; height: 8px; border-radius: 4px; background: rgba(255, 255, 255, 0.22); }
    .pip.on { background: ${B.accent}; }
    .cap-text { display: block; font-weight: 600; font-size: 40px; line-height: 1.18; }
  </style>
  <div id="root" data-composition-id="captions" data-width="1920" data-height="1080">
${capTags}
  </div>
  <script>
    const tl = gsap.timeline({ paused: true });
    ${JSON.stringify(caps.map((c) => [`#${c.id}`, c.start, c.dur, numbered ? c.n : 0]))}.forEach(([id, start, dur, n]) => {
      const box = \`\${id} .cap-box\`;
      tl.fromTo(box, { opacity: 0, y: 24 }, { opacity: 1, y: 0, duration: 0.3, ease: "power3.out" }, start);
      if (n > 0) tl.fromTo(\`\${id} .pip:nth-child(\${n})\`, { scaleX: 0.2 }, { scaleX: 1, duration: 0.35, ease: "back.out(2)" }, start + 0.15);
      tl.to(box, { opacity: 0, duration: 0.133, ease: "power2.in" }, start + dur - 0.17);
    });
    window.__timelines["captions"] = tl;
  </script>
</template>
`;

fs.mkdirSync(path.join(VID, 'compositions'), { recursive: true });
fs.writeFileSync(path.join(VID, 'index.html'), index);
fs.writeFileSync(path.join(VID, 'compositions/cards.html'), cards);
fs.writeFileSync(path.join(VID, 'compositions/captions.html'), captions);
for (const o of overlays) fs.writeFileSync(path.join(VID, `compositions/${o.id}.html`), o.html(o.dur, ctx));
fs.writeFileSync(path.join(PROJ, 'rec/timing.json'), JSON.stringify({ DUR, END_START, vdir: path.relative(PROJ, path.join(VID, 'assets', VDIR)), segs, scenes: SCENES.map((s) => ({ mark: s.mark, t: s.t, cap: s.cap })), voice, caps, cam, overlays: overlays.map(({ id, start, dur }) => ({ id, start, dur })) }, null, 2));

// Report: check every voice piece starts on (or just after) its screen, and nothing runs long.
console.log(`DUR ${DUR}s  footage ends ${END_START}s  overlays ${overlays.map((o) => `${o.id}@${o.start}+${o.dur}`).join(' ')}`);
for (const s of SCENES) console.log(`scene ${s.mark.padEnd(16)} ${s.t}`);
for (const v of voice) {
  const late = v.want === undefined ? 0 : r(v.start - v.want); // pushed back by the line before it
  console.log(`voice ${v.id.padEnd(20)} ${v.start} → ${r(v.start + v.dur)}${late > 0.6 ? `   ! ${late}s later than its mark (the previous line runs long): lengthen the scene before it (minSeconds) or split/shorten that line` : ''}`);
}
for (const [i, s] of SCENES.entries()) {
  const next = i + 1 < SCENES.length ? SCENES[i + 1].t : END_START;
  const last = voice.filter((v) => v.scene === s.mark).reduce((m, v) => Math.max(m, v.start + v.dur), 0);
  if (last > next + 0.3) console.log(`! ${s.mark}: voice ends ${r(last - next)}s into the next scene. Lengthen the scene (minSeconds) and re-record, or shorten the line.`);
}
console.log(`pieces: ${voice.length} faded WAVs in assets/${VDIR}/pieces/. After the render: bash scripts/video/encode-final.sh <render.mp4> <slug>.mp4`);
