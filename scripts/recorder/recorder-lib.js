// Screen recorder. It drives a web app in headless Chromium at 1920x1080, saves the screencast with a
// drawn cursor and click rings, and writes the scene marks that the video builder syncs the voice to.
// new-project.sh copies this file into <project>/rec/. A clip file (rec/clip-<name>.js) only describes
// its scenes; see clip-template.js. Run it with:  node rec/clip-<name>.js
//
// Output, in rec/clips/<name>/:
//   tour-1080p.mp4   the footage, 30 fps
//   marks.json       seconds of every mark and click
//   events.json      log of misses and possible empty screens
//   sheet.png        contact sheet of the whole clip
//   frames/          one picture 0.6 s after every mark
const { chromium } = require('playwright');
const { execFileSync } = require('child_process');
const fs = require('fs');
const path = require('path');

const SETTINGS = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'project.json'), 'utf8'));
const BASE = SETTINGS.baseUrl.replace(/\/$/, '');
const STATE = path.join(__dirname, '.auth', 'state.json'); // the signed-in session saved by login.js
const W = 1920, H = 1080;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const firstLine = (e) => e.message.split('\n')[0];

// Headless Chrome draws no cursor, so the page draws one, plus a ring on every click.
const cursorScript = (accent) => {
  const install = () => {
    if (document.getElementById('__rec_cursor')) return;
    const cur = document.createElement('div');
    cur.id = '__rec_cursor';
    cur.innerHTML = '<svg width="30" height="30" viewBox="0 0 24 24"><path d="M4 2.5 L4 19.5 L8.6 15.2 L11.9 21.6 L14.9 20.2 L11.7 13.9 L18 13.9 Z" fill="#0f172a" stroke="#ffffff" stroke-width="1.6" stroke-linejoin="round"/></svg>';
    Object.assign(cur.style, { position: 'fixed', left: '0', top: '0', zIndex: '2147483647', pointerEvents: 'none', transform: 'translate(955px,597px)', filter: 'drop-shadow(0 2px 3px rgba(0,0,0,.35))' });
    const ring = document.createElement('div');
    Object.assign(ring.style, { position: 'fixed', width: '44px', height: '44px', marginLeft: '-22px', marginTop: '-22px', borderRadius: '50%', border: `3px solid ${accent}`, background: `${accent}2e`, zIndex: '2147483646', pointerEvents: 'none', opacity: '0' });
    document.documentElement.append(ring, cur);
    document.addEventListener('mousemove', (e) => { cur.style.transform = `translate(${e.clientX - 5}px,${e.clientY - 3}px)`; }, true);
    document.addEventListener('mousedown', (e) => {
      ring.style.left = `${e.clientX}px`; ring.style.top = `${e.clientY}px`;
      ring.animate([{ transform: 'scale(.35)', opacity: 1 }, { transform: 'scale(1.5)', opacity: 0 }], { duration: 520, easing: 'cubic-bezier(.2,.7,.3,1)', fill: 'forwards' });
    }, true);
  };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', install); else install();
};

// Hides the elements listed under "hide" in project.json (a chat bubble, a banner) on every page.
const hideScript = (selectors) => {
  const add = () => { const s = document.createElement('style'); s.textContent = `${selectors.join(',')}{visibility:hidden!important}`; document.head.append(s); };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', add); else add();
};

// Runs in the page: text that looks like an empty state ("No results yet"), and tables with no rows.
const findEmptyStates = () => {
  const RX = [/\bno [\w' -]{0,40}\b(yet|found|available|to show|to display|here|added|created|scheduled|data|results?|items?|records?|activity|history|messages?)\b/i,
    /\bnothing (here|to show|yet|found|to see)\b/i, /\b(is|are) empty\b/i, /^empty$/i, /\b0 (results|items|records)\b/i,
    /\bget started by\b/i, /\byou (don't|do not|haven't|have not) (have|added|created)\b/i];
  const vis = (el) => { const b = el.getBoundingClientRect(), cs = getComputedStyle(el); return b.width > 0 && b.height > 0 && b.bottom > 0 && b.top < innerHeight && b.right > 0 && b.left < innerWidth && cs.visibility !== 'hidden' && cs.opacity !== '0'; };
  const out = new Set();
  const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  for (let n = walker.nextNode(); n; n = walker.nextNode()) {
    const t = n.textContent.trim().replace(/\s+/g, ' ');
    if (t.length < 4 || t.length > 140 || !n.parentElement || !vis(n.parentElement)) continue;
    if (RX.some((rx) => rx.test(t))) out.add(t);
  }
  for (const tb of document.querySelectorAll('table')) if (vis(tb) && !tb.querySelector('tbody tr td')) out.add('[table with no rows]');
  return [...out].slice(0, 8);
};

async function newContext(browser, options = {}) {
  const context = await browser.newContext({ viewport: { width: W, height: H }, ...options, ...(fs.existsSync(STATE) ? { storageState: STATE } : {}) });
  if (SETTINGS.hide?.length) await context.addInitScript(hideScript, SETTINGS.hide);
  return context;
}

// Wait for the page to load, then close the tips listed under "dismiss" in project.json ("Got it").
async function settlePage(page) {
  await page.waitForLoadState('networkidle', { timeout: 5000 }).catch(() => {}); // apps that poll never go idle
  await sleep(500);
  for (const name of SETTINGS.dismiss ?? []) {
    const b = page.getByRole('button', { name, exact: true }).first();
    if (await b.isVisible().catch(() => false)) { await b.click().catch(() => {}); await sleep(400); }
  }
}

function encode(out, { events, clicks, frames }) {
  const ff = (...a) => execFileSync('ffmpeg', ['-nostdin', '-y', '-v', 'error', ...a], { stdio: ['ignore', 'inherit', 'inherit'] });
  const t0 = frames[0].t, end = events.find((e) => e.name === 'capture_end')?.t ?? frames.at(-1).t + 1;
  let list = '';
  frames.forEach((f, i) => { list += `file 'raw/${f.file}'\nduration ${Math.max((frames[i + 1]?.t ?? end) - f.t, 0.001).toFixed(6)}\n`; });
  fs.writeFileSync(path.join(out, 'frames.txt'), `${list}file 'raw/${frames.at(-1).file}'\n`);
  const mp4 = path.join(out, 'tour-1080p.mp4');
  ff('-f', 'concat', '-safe', '0', '-i', path.join(out, 'frames.txt'), '-vf', `fps=30,scale=${W}:${H}:flags=lanczos,format=yuv420p`,
    '-c:v', 'libx264', '-preset', 'medium', '-crf', '16', '-tune', 'animation', '-movflags', '+faststart', mp4);
  const at = (t) => Math.max(0, +(t - t0).toFixed(3));
  const marks = { ...Object.fromEntries(events.map((e) => [e.name, at(e.t)])), duration: at(end), clicks: clicks.map(at) };
  fs.writeFileSync(path.join(out, 'marks.json'), JSON.stringify(marks, null, 1));
  fs.rmSync(path.join(out, 'raw'), { recursive: true, force: true });
  fs.rmSync(path.join(out, 'frames.txt'));
  ff('-i', mp4, '-vf', 'fps=1/1.5,scale=480:-1,tile=6x8', '-frames:v', '1', path.join(out, 'sheet.png'));
  fs.mkdirSync(path.join(out, 'frames'), { recursive: true });
  for (const e of events) if (!e.name.startsWith('capture_')) ff('-ss', String(Math.max(0, Math.min(at(e.t) + 0.6, at(end) - 0.1))), '-i', mp4, '-frames:v', '1', '-vf', 'scale=1280:-1', path.join(out, 'frames', `${e.name}.png`));
  return marks;
}

async function run({ warm = [], minSeconds = {}, scenes }) {
  const name = path.basename(process.argv[1], '.js').replace(/^clip-/, '');
  const OUT = path.join(__dirname, 'clips', name), RAW = path.join(OUT, 'raw');
  const events = [], clicks = [], frames = [], log = [];
  let ok = false, page;
  fs.rmSync(OUT, { recursive: true, force: true });
  fs.mkdirSync(RAW, { recursive: true });

  const mark = (n) => {
    if (events.some((e) => e.name === n)) throw new Error(`mark ${n} is used twice`);
    events.push({ name: n, t: Date.now() / 1000 }); console.log(`mark ${n}`);
    if (!n.startsWith('capture_')) setTimeout(() => page.evaluate(findEmptyStates).then((e) => { if (e.length) log.push(`empty-state at ${n}: ${e.join(' | ')}`); }).catch(() => {}), 1200);
  };
  // Hold a scene until it has lasted minSeconds[scene], so its voice line fits over it.
  const padTo = async (n) => { const e = events.find((x) => x.name === n); const left = e && minSeconds[n] ? e.t + minSeconds[n] - Date.now() / 1000 : 0; if (left > 0) await sleep(left * 1000); };

  const browser = await chromium.launch();
  const context = await newContext(browser);
  await context.addInitScript(cursorScript, SETTINGS.accent ?? '#2563eb');
  page = await context.newPage();

  const moveXY = async (x, y, steps = 28) => { await page.mouse.move(x, y, { steps }); await sleep(120); };
  const moveTo = async (locator, steps = 28) => {
    await locator.scrollIntoViewIfNeeded();
    const b = await locator.boundingBox();
    if (!b) throw new Error('not on screen');
    await moveXY(b.x + Math.min(b.width / 2, 160), b.y + b.height / 2, steps);
  };
  const clickHere = async () => { clicks.push(Date.now() / 1000); await page.mouse.down(); await sleep(70); await page.mouse.up(); };
  const clickOn = async (locator, steps) => { await moveTo(locator, steps); await clickHere(); };
  // Optional actions: a miss is logged and costs 6 s of footage (cut it later), not the whole take.
  const attempt = (fn) => async (label, locator, steps = 24) => { try { await fn(locator, steps); return true; } catch (e) { log.push(`miss ${label}: ${firstLine(e)}`); return false; } };
  const tryClick = attempt(clickOn), tryMove = attempt(moveTo);
  const settle = () => settlePage(page);
  const open = async (p) => { await page.goto(BASE + p); await settle(); };
  const exact = (t) => page.getByText(t, { exact: true }).first();

  try {
    page.setDefaultTimeout(30000);
    for (const p of warm) await open(p); // load every page once, so nothing loads cold on camera
    if (warm.length > 1) await open(warm[0]);
    page.setDefaultTimeout(6000);
    const cdp = await context.newCDPSession(page);
    cdp.on('Page.screencastFrame', ({ data, metadata, sessionId }) => {
      const file = `f${String(frames.length + 1).padStart(5, '0')}.jpg`;
      fs.writeFileSync(path.join(RAW, file), Buffer.from(data, 'base64'));
      frames.push({ file, t: metadata.timestamp });
      cdp.send('Page.screencastFrameAck', { sessionId }).catch(() => {});
    });
    await cdp.send('Page.startScreencast', { format: 'jpeg', quality: 92, everyNthFrame: 1, maxWidth: W, maxHeight: H });
    await moveXY(960, 620, 2);
    await sleep(300);
    mark('capture_start');
    await scenes({ page, context, sleep, mark, padTo, moveXY, moveTo, clickHere, clickOn, tryClick, tryMove, settle, open, exact, log });
    await sleep(900);
    mark('capture_end');
    await cdp.send('Page.stopScreencast');
    await sleep(300);
    if (!frames.length) throw new Error('no frames captured');
    ok = true;
  } catch (e) {
    console.log(`FAILED: ${firstLine(e)}`);
    await page.screenshot({ path: path.join(OUT, 'failure.png') }).catch(() => {});
  }
  await browser.close().catch(() => {});
  fs.writeFileSync(path.join(OUT, 'events.json'), JSON.stringify({ events, clicks, log }, null, 1));
  if (log.length) console.log(log.join('\n'));
  if (ok) console.log(`CLIP_OK ${name}: ${encode(OUT, { events, clicks, frames }).duration} s -> ${OUT}`);
  else console.log(`CLIP_FAILED ${name}: see ${OUT}/failure.png`);
  process.exit(ok ? 0 : 1);
}

module.exports = { run, newContext, settlePage, findEmptyStates, SETTINGS, BASE, STATE };
