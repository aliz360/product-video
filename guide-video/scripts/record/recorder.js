// Records a video's scenes in a HIDDEN browser (headless Chromium). Nothing opens on the user's screen.
//   node recorder.js <videoDir> <scene> [scene ...]       -> <videoDir>/clips/<scene>.mp4 + .json
//   node recorder.js <videoDir> --look <path|url> [...]    -> <videoDir>/out/look-NN.png (check screens first)
// The scenes are in <videoDir>/scenes.js (see guides/recording.md). Voice line lengths come from
// <videoDir>/voice/durs.json, so each scene holds its screen as long as its line needs.
const { chromium } = require('playwright');
const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');

const DIR = path.resolve(process.argv[2] || '');
const NAMES = process.argv.slice(3);
if (!fs.existsSync(path.join(DIR, 'settings.json')) || !NAMES.length) { console.error('usage: node recorder.js <videoDir> <scene> [scene ...]'); process.exit(2); }
const SKILL = path.resolve(__dirname, '../..');
const S = JSON.parse(fs.readFileSync(path.join(DIR, 'settings.json'), 'utf8'));
const APP = S.app || {};
if (APP.login_env && fs.existsSync(APP.login_env)) process.loadEnvFile(APP.login_env); // demo login; never printed
const DURS = fs.existsSync(path.join(DIR, 'voice/durs.json')) ? JSON.parse(fs.readFileSync(path.join(DIR, 'voice/durs.json'), 'utf8')) : {};
const { scenes: SCENES } = require(path.join(DIR, 'scenes.js'));

const W = 1440, H = 810, Z = (S.browser && S.browser.zoom) || 1.5; // page laid out at 1440x810, captured at 2160x1215
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// The sandbox serves plain http, where browsers hide crypto.randomUUID.
const uuidPolyfill = () => { if (window.crypto && !crypto.randomUUID) crypto.randomUUID = () => '10000000-1000-4000-8000-100000000000'.replace(/[018]/g, (c) => (c ^ (crypto.getRandomValues(new Uint8Array(1))[0] & (15 >> (c / 4)))).toString(16)); };
// Headless Chrome draws no cursor: draw one, plus a ring on every click.
const cursorScript = (accent) => {
  const install = () => {
    if (document.getElementById('__gv_cursor')) return;
    const cur = document.createElement('div'); cur.id = '__gv_cursor';
    cur.innerHTML = '<svg width="30" height="30" viewBox="0 0 24 24"><path d="M4 2.5 L4 19.5 L8.6 15.2 L11.9 21.6 L14.9 20.2 L11.7 13.9 L18 13.9 Z" fill="#0f172a" stroke="#ffffff" stroke-width="1.6" stroke-linejoin="round"/></svg>';
    Object.assign(cur.style, { position: 'fixed', left: '0', top: '0', zIndex: '2147483647', pointerEvents: 'none', transform: 'translate(955px,597px)', filter: 'drop-shadow(0 2px 3px rgba(0,0,0,.35))' });
    const ring = document.createElement('div');
    Object.assign(ring.style, { position: 'fixed', width: '44px', height: '44px', marginLeft: '-22px', marginTop: '-22px', borderRadius: '50%', border: `3px solid ${accent}`, background: `${accent}2e`, zIndex: '2147483646', pointerEvents: 'none', opacity: '0' });
    document.documentElement.appendChild(ring); document.documentElement.appendChild(cur);
    document.addEventListener('mousemove', (e) => { cur.style.transform = `translate(${e.clientX - 5}px,${e.clientY - 3}px)`; }, true);
    document.addEventListener('mousedown', (e) => { ring.style.left = `${e.clientX}px`; ring.style.top = `${e.clientY}px`; ring.animate([{ transform: 'scale(.35)', opacity: 1 }, { transform: 'scale(1.5)', opacity: 0 }], { duration: 520, easing: 'cubic-bezier(.2,.7,.3,1)', fill: 'forwards' }); }, true);
  };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', install); else install();
};

(async () => {
  if (APP.front === 'z360-daytona') await require(path.join(SKILL, 'z360/front.js'))(DIR);
  const prof = fs.mkdtempSync(path.join(DIR, '.prof-'));
  fs.mkdirSync(path.join(prof, 'Default'), { recursive: true });
  fs.writeFileSync(path.join(prof, 'Default/Preferences'), JSON.stringify({ partition: { default_zoom_level: { x: Math.log(Z) / Math.log(1.2) } }, credentials_enable_service: false, profile: { password_manager_enabled: false } }));
  const args = ['--disable-features=HttpsUpgrades,HttpsFirstBalancedMode', '--password-store=basic', '--use-mock-keychain'];
  if (APP.front === 'z360-daytona') args.push('--host-resolver-rules=MAP proxy:80 127.0.0.1:18080');
  const ctx = await chromium.launchPersistentContext(prof, { headless: true, timezoneId: (S.browser && S.browser.timezone) || 'America/Chicago', viewport: { width: W * Z, height: H * Z }, args });
  await ctx.addInitScript(uuidPolyfill);
  await ctx.addInitScript(`(${cursorScript})(${JSON.stringify((S.brand && S.brand.accent) || '#1FADD3')})`);
  const page = await ctx.newPage(); page.setDefaultTimeout(9000);
  const close = async () => { await ctx.close(); fs.rmSync(prof, { recursive: true, force: true }); };

  const settle = async (ms = 700) => {
    await page.waitForLoadState('networkidle', { timeout: 9000 }).catch(() => {}); await sleep(ms);
    for (const t of (S.browser && S.browser.dismiss) || ['Got it']) { const b = page.getByRole('button', { name: new RegExp(`^${t}$`, 'i') }); if (await b.first().isVisible().catch(() => false)) { await b.first().click().catch(() => {}); await sleep(400); } }
  };
  // App sign-in (Z360 demo). The email and password come from the login file, never from the chat.
  let org = '';
  if (APP.login === 'z360') {
    await page.goto(`${APP.base}/login`, { waitUntil: 'networkidle' });
    await page.locator('input[type="email"]').first().fill(process.env.Z360_EMAIL || '');
    await page.locator('input[type="password"]').first().fill(process.env.Z360_PASSWORD || '');
    await page.getByRole('button', { name: /^log in$/i }).click();
    await page.waitForURL((u) => !u.pathname.startsWith('/login'));
    org = new URL(page.url()).pathname.replace(/\/$/, ''); await settle();
  }
  const go = async (p) => { await page.goto(/^https?:/.test(p) ? p : `${APP.base}${org}${p}`); await settle(); };

  // ---- helpers the scenes use
  let cx = 900, cy = 600, T0 = 0, ev = []; const L = {};
  const now = () => Date.now() / 1000 - T0;
  const box = async (l) => { await l.waitFor(); const q = await l.boundingBox(); if (!q) throw Error('no box'); return q; };
  const mark = async (n, b) => { if (b && typeof b.boundingBox === 'function') b = await box(b); ev.push({ n, t: +now().toFixed(3), b }); };
  const say = (id) => { L[id] = now(); ev.push({ n: 'L:' + id, t: +now().toFixed(3) }); };
  const till = async (id, x = 0.25) => { if (!(id in DURS)) throw Error('no voice length for ' + id); const w = L[id] + DURS[id] + x - now(); if (w > 0) await sleep(w * 1000); };
  const at = async (id, x) => { const w = L[id] + x - now(); if (w > 0) await sleep(w * 1000); };
  const move = async (x, y, ms = 750) => { const sx = cx, sy = cy, t0 = Date.now(); for (;;) { const k = Math.min(1, (Date.now() - t0) / ms), e = k * k * k * (k * (k * 6 - 15) + 10); await page.mouse.move(sx + (x - sx) * e, sy + (y - sy) * e); if (k >= 1) break; await sleep(14); } cx = x; cy = y; };
  const to = async (l, ms = 750, dx) => { const q = await box(l); await move(q.x + (dx ?? q.width / 2), q.y + q.height / 2, ms); return q; };
  const click = async (n) => { ev.push({ n: 'click:' + (n || ''), t: +now().toFixed(3), b: [cx, cy] }); await page.mouse.down(); await sleep(80); await page.mouse.up(); };
  const park = async (x, y) => { cx = x; cy = y; await page.mouse.move(x, y); };
  const scroll = async (dy, ms = 1100) => { await page.evaluate(([d, t]) => window.scrollBy({ top: d, behavior: 'smooth' }), [dy, ms]); await sleep(ms); };
  const row = (t) => page.getByText(t).first();
  const h = { page, ctx, go, settle, sleep, move, to, click, park, mark, say, till, at, box, row, scroll, W, H, now, seed: (f) => runSeed(f) };

  const runSeed = (f) => {
    if (!APP.seed_cmd) throw Error('settings.app.seed_cmd is not set');
    const cmd = APP.seed_cmd.replace('{skill}', SKILL).replace('{file}', path.join(DIR, f));
    const out = execFileSync('bash', ['-c', cmd], { stdio: ['ignore', 'pipe', 'pipe'] }).toString();
    if (!/_OK\b/.test(out)) throw Error('seed did not print *_OK: ' + out.slice(-300));
  };

  // ---- look mode: screenshots only, to check the demo data and labels before recording
  if (NAMES[0] === '--look') {
    fs.mkdirSync(path.join(DIR, 'out'), { recursive: true }); let i = 0;
    for (const p of NAMES.slice(1)) { i++; try { await go(p); await sleep(800); const f = path.join(DIR, `out/look-${String(i).padStart(2, '0')}.png`); await page.screenshot({ path: f }); console.log('look', p, '->', path.basename(f)); } catch (e) { console.log('look', p, 'FAILED', e.message.split('\n')[0]); } }
    await close(); process.exit(0);
  }

  // ---- capture: CDP screencast frames -> mp4 (limited-range bt709 yuv420p, which Cap needs)
  const cdp = await ctx.newCDPSession(page); let fr = null, fdir = '';
  cdp.on('Page.screencastFrame', ({ data, metadata, sessionId }) => { cdp.send('Page.screencastFrameAck', { sessionId }).catch(() => {}); if (!fr) return; const f = `${fdir}/${String(fr.length).padStart(5, '0')}.jpg`; fr.push([f, metadata.timestamp]); fs.writeFileSync(f, Buffer.from(data, 'base64')); });
  fs.mkdirSync(path.join(DIR, 'clips'), { recursive: true }); fs.mkdirSync(path.join(DIR, 'out'), { recursive: true });
  let bad = 0;
  for (const name of NAMES) {
    const sc = SCENES[name]; if (!sc) { console.log('no scene', name); bad++; continue; }
    try {
      if (sc.seed) runSeed(sc.seed);
      await sc.prep(h); await sleep(800);
      fdir = path.join(DIR, `.frames-${name}`); fs.rmSync(fdir, { recursive: true, force: true }); fs.mkdirSync(fdir);
      ev = []; fr = [];
      await cdp.send('Page.startScreencast', { format: 'jpeg', quality: 94, everyNthFrame: 1, maxWidth: W * Z, maxHeight: H * Z }); await sleep(500);
      T0 = Date.now() / 1000;
      let err = null; try { await sc.act(h); } catch (e) { err = e; await page.screenshot({ path: path.join(DIR, `out/fail-${name}.png`) }); }
      const tEnd = Date.now() / 1000; await cdp.send('Page.stopScreencast'); await sleep(500);
      const k = Math.max(0, fr.findLastIndex((f) => f[1] <= T0)); const use = fr.slice(k).filter((f) => f[1] <= tEnd);
      if (!use.length) throw Error('no frames captured');
      let o = ''; use.forEach((f, i) => { const a = i ? f[1] : T0, b = i + 1 < use.length ? use[i + 1][1] : tEnd; o += `file '${f[0]}'\nduration ${(b - a).toFixed(6)}\n`; }); o += `file '${use.at(-1)[0]}'\n`;
      const list = path.join(fdir, 'list.txt'); fs.writeFileSync(list, o);
      execFileSync('ffmpeg', ['-v', 'error', '-y', '-f', 'concat', '-safe', '0', '-i', list, '-vf', `fps=30,crop=${2 * Math.floor(W * Z / 2)}:${2 * Math.floor(W * Z * 9 / 32)}:0:0,scale=in_range=full:out_range=tv:out_color_matrix=bt709,format=yuv420p`, '-colorspace', 'bt709', '-color_primaries', 'bt709', '-color_trc', 'bt709', '-color_range', 'tv', '-c:v', 'libx264', '-preset', 'fast', '-crf', '14', '-g', '30', path.join(DIR, `clips/${name}.mp4`)]);
      fs.writeFileSync(path.join(DIR, `clips/${name}.json`), JSON.stringify({ dur: tEnd - T0, ev }, null, 1));
      fr = null; fs.rmSync(fdir, { recursive: true, force: true }); if (err) bad++;
      console.log(name, (tEnd - T0).toFixed(1) + 's', use.length + ' frames', err ? 'FAILED ' + err.message.split('\n')[0] : 'ok', ev.map((e) => e.n + '@' + e.t.toFixed(1)).join(' '));
    } catch (e) { bad++; fr = null; console.log(name, 'PREP FAILED', e.message.split('\n')[0]); await page.screenshot({ path: path.join(DIR, `out/fail-${name}.png`) }).catch(() => {}); }
  }
  await close(); process.exit(bad ? 1 : 0);
})().catch((e) => { console.log('ERR', e.message.split('\n')[0]); process.exit(1); });
