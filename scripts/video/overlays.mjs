// Ready-made overlays: graphics that sit OVER or INSTEAD OF the screen recording for
// a few seconds, to explain an idea the app's screen can't show at a glance.
// Each factory returns { html(dur) } for an overlay entry in video.config.mjs:
//
//   export default ({ flowIntoOne, devices, stepsCard, phoneScreen }) => ({ ...
//   overlays: [
//     { id: 'channels', start: (c) => c.vo('vo-l04-inbox').start + 2.3, dur: 6, sfx: [{ file: 'pop', at: 0.3, vol: 0.18 }],
//       ...flowIntoOne({ title: 'Everything arrives in one place', items: [...], target: 'Inbox', sub: 'one list' }) },
//   ]
//
// Rules: every overlay has its own id (= composition id and file name), keeps text inside 1728x972
// (90% safe box), uses the brand font and colours below, fades in <= 0.4 s and out ~0.35 s before
// its end, and is timed to the exact words it illustrates (start: from a voice clip, see build-video).
// Check each one in a snapshot: text overflowing a box is the most common defect.
const r = (n) => Math.round(n * 1000) / 1000;
export const BRAND = { name: '', logo: '', font: 'Poppins', ink: '#0f172a', accent: '#2563eb', accentDark: '#1d4ed8', accentLight: '#93c5fd', deep: '#1e3a8a', ground: '#f4f7fa', muted: '#475569' };
export const setBrand = (b) => Object.assign(BRAND, b); // brand: in video.config.mjs

// Lucide icon paths (24x24, stroke). Add more from lucide.dev as needed.
export const ICON = {
  phone: '<path d="M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6 19.79 19.79 0 0 1-3.07-8.67A2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72 12.84 12.84 0 0 0 .7 2.81 2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45 12.84 12.84 0 0 0 2.81.7A2 2 0 0 1 22 16.92z"/>',
  text: '<path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/>',
  mail: '<rect x="2" y="4" width="20" height="16" rx="2"/><path d="m22 7-8.97 5.7a1.94 1.94 0 0 1-2.06 0L2 7"/>',
  chat: '<path d="M7.9 20A9 9 0 1 0 4 16.1L2 22Z"/>',
  inbox: '<polyline points="22 12 16 12 14 15 10 15 8 12 2 12"/><path d="M5.45 5.11 2 12v6a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2v-6l-3.45-6.89A2 2 0 0 0 16.76 4H7.24a2 2 0 0 0-1.79 1.11z"/>',
  user: '<path d="M19 21v-2a4 4 0 0 0-4-4H9a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/>',
  users: '<path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M22 21v-2a4 4 0 0 0-3-3.87"/><path d="M16 3.13a4 4 0 0 1 0 7.75"/>',
  check: '<path d="M20 6 9 17l-5-5"/>',
  sparkles: '<path d="m12 3-1.9 5.8a2 2 0 0 1-1.3 1.3L3 12l5.8 1.9a2 2 0 0 1 1.3 1.3L12 21l1.9-5.8a2 2 0 0 1 1.3-1.3L21 12l-5.8-1.9a2 2 0 0 1-1.3-1.3Z"/>',
  calendar: '<rect x="3" y="4" width="18" height="18" rx="2"/><path d="M16 2v4M8 2v4M3 10h18"/>',
  settings: '<path d="M12.22 2h-.44a2 2 0 0 0-2 2v.18a2 2 0 0 1-1 1.73l-.43.25a2 2 0 0 1-2 0l-.15-.08a2 2 0 0 0-2.73.73l-.22.38a2 2 0 0 0 .73 2.73l.15.1a2 2 0 0 1 1 1.72v.51a2 2 0 0 1-1 1.74l-.15.09a2 2 0 0 0-.73 2.73l.22.38a2 2 0 0 0 2.73.73l.15-.08a2 2 0 0 1 2 0l.43.25a2 2 0 0 1 1 1.73V20a2 2 0 0 0 2 2h.44a2 2 0 0 0 2-2v-.18a2 2 0 0 1 1-1.73l.43-.25a2 2 0 0 1 2 0l.15.08a2 2 0 0 0 2.73-.73l.22-.39a2 2 0 0 0-.73-2.73l-.15-.08a2 2 0 0 1-1-1.74v-.5a2 2 0 0 1 1-1.74l.15-.09a2 2 0 0 0 .73-2.73l-.22-.38a2 2 0 0 0-2.73-.73l-.15.08a2 2 0 0 1-2 0l-.43-.25a2 2 0 0 1-1-1.73V4a2 2 0 0 0-2-2z"/><circle cx="12" cy="12" r="3"/>',
  tag: '<path d="M12.586 2.586A2 2 0 0 0 11.172 2H4a2 2 0 0 0-2 2v7.172a2 2 0 0 0 .586 1.414l8.704 8.704a2.426 2.426 0 0 0 3.42 0l6.58-6.58a2.426 2.426 0 0 0 0-3.42z"/><circle cx="7.5" cy="7.5" r=".5" fill="currentColor"/>',
};
export const svg = (k, c) => `<svg viewBox="0 0 24 24" fill="none" stroke="${c}" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${ICON[k]}</svg>`;

// Several things flow into one (e.g. Calls, Texts, Emails, Live chat -> Inbox). Right half of the
// frame, so the app stays visible on the left. items: [{ icon, label, color, at }] (at = seconds
// into the overlay, matched to when the voice names each one); up to 4 items fit.
export function flowIntoOne({ id = 'flow', title, items, target, targetIcon = 'inbox', sub = '', mergeAt = 3.3 }) {
  return {
    html: (dur) => `<template>
  <style>
    #root { position: absolute; inset: 0; font-family: "${BRAND.font}", sans-serif; color: ${BRAND.ink}; pointer-events: none; }
    #f-card { position: absolute; left: 1010px; top: 310px; width: 760px; height: 420px; border-radius: 28px; background: #ffffff; box-shadow: 0 30px 80px rgba(15, 23, 42, 0.22), 0 0 0 1px rgba(15, 23, 42, 0.06); }
    #f-title { position: absolute; left: 44px; top: 30px; font-weight: 600; font-size: 28px; color: ${BRAND.muted}; }
    .chip { position: absolute; left: 44px; width: 300px; height: 64px; border-radius: 18px; background: ${BRAND.ground}; display: flex; align-items: center; gap: 16px; padding: 0 18px; font-weight: 600; font-size: 28px; white-space: nowrap; }
    .chip i { width: 42px; height: 42px; border-radius: 12px; display: flex; align-items: center; justify-content: center; }
    .chip svg { width: 24px; height: 24px; }
${items.map((_, i) => `    #f-${i + 1} { top: ${94 + i * 76}px; }`).join('\n')}
    #f-arrow { position: absolute; left: 372px; top: 205px; width: 70px; height: 70px; }
    #f-target { position: absolute; left: 468px; top: 130px; width: 250px; height: 220px; border-radius: 24px; background: ${BRAND.deep}; color: #ffffff; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 14px; font-weight: 700; font-size: 34px; }
    #f-target svg { width: 72px; height: 72px; }
    #f-sub { font-weight: 500; font-size: 28px; color: ${BRAND.accentLight}; }
  </style>
  <div id="root" data-composition-id="${id}" data-width="1920" data-height="1080">
    <div id="f-card" class="clip" data-start="0" data-duration="${dur}" data-layout-allow-overflow>
      <div id="f-title">${title}</div>
${items.map((it, i) => `      <div id="f-${i + 1}" class="chip"><i style="background: ${it.color}1f">${svg(it.icon, it.color)}</i>${it.label}</div>`).join('\n')}
      <svg id="f-arrow" viewBox="0 0 24 24" fill="none" stroke="#94a3b8" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12h14"/><path d="m12 5 7 7-7 7"/></svg>
      <div id="f-target">${svg(targetIcon, '#ffffff')}${target}${sub ? `<span id="f-sub">${sub}</span>` : ''}</div>
    </div>
  </div>
  <script>
    const tl = gsap.timeline({ paused: true });
    tl.fromTo("#f-card", { opacity: 0, y: 40, scale: 0.96 }, { opacity: 1, y: 0, scale: 1, duration: 0.4, ease: "power3.out" }, 0);
${items.map((it, i) => `    tl.fromTo("#f-${i + 1}", { opacity: 0, x: -40 }, { opacity: 1, x: 0, duration: 0.3, ease: "back.out(1.6)" }, ${it.at ?? 0.2 + i * 0.5});`).join('\n')}
    tl.fromTo("#f-arrow", { opacity: 0, x: -20 }, { opacity: 1, x: 0, duration: 0.3, ease: "power2.out" }, ${mergeAt});
    tl.fromTo("#f-target", { opacity: 0, scale: 0.8 }, { opacity: 1, scale: 1, duration: 0.4, ease: "back.out(1.8)" }, ${r(mergeAt + 0.3)});
    tl.to(${JSON.stringify(items.map((_, i) => `#f-${i + 1}`))}, { x: 380, opacity: 0, duration: 0.45, ease: "power2.in", stagger: 0.07 }, ${r(mergeAt + 1.0)});
    tl.to("#f-target", { scale: 1.06, duration: 0.2, ease: "power2.out", yoyo: true, repeat: 1 }, ${r(mergeAt + 1.5)});
    tl.to("#f-card", { opacity: 0, y: 30, duration: 0.3, ease: "power2.in" }, ${r(dur - 0.35)});
    window.__timelines["${id}"] = tl;
  </script>
</template>
`,
  };
}

// Full-frame "works everywhere": a browser window plus an iPhone and an Android phone showing real
// screens: web = one 1920x1080 picture, ios and android = one or two pictures each, as paths under
// assets/. Take the phone ones with explore.js --phone.
export function devices({ id = 'platforms', kicker = 'Works everywhere', title = 'Web, iPhone and Android', web, ios, android }) {
  return {
    html: (pd) => `<template>
  <style>
    #root { position: absolute; inset: 0; font-family: "${BRAND.font}", sans-serif; color: ${BRAND.ink}; pointer-events: none; }
    #pl-bg { position: absolute; inset: 0; background: radial-gradient(1200px 700px at 30% 10%, ${BRAND.accent}22 0%, ${BRAND.ground} 60%); }
    #pl-head { position: absolute; left: 192px; top: 96px; }
    #pl-kicker { font-weight: 500; font-size: 30px; color: ${BRAND.accentDark}; }
    #pl-title { margin-top: 4px; font-weight: 700; font-size: 64px; letter-spacing: -0.02em; }
    .dev { position: absolute; }
    .label { position: absolute; left: 0; right: 0; bottom: -64px; text-align: center; font-weight: 600; font-size: 28px; color: #334155; }
    #web { left: 150px; top: 330px; width: 900px; height: 560px; border-radius: 18px; background: #ffffff; box-shadow: 0 30px 70px rgba(15, 23, 42, 0.18), 0 0 0 1px rgba(15, 23, 42, 0.08); }
    #web-bar { height: 40px; border-radius: 18px 18px 0 0; background: #eef2f6; display: flex; align-items: center; gap: 9px; padding-left: 18px; }
    #web-bar b { width: 13px; height: 13px; border-radius: 50%; background: #cbd5e1; }
    #web-url { margin-left: 18px; width: 420px; height: 24px; border-radius: 12px; background: #ffffff; }
    #web-screen { position: absolute; left: 0; top: 40px; width: 900px; height: 520px; overflow: hidden; border-radius: 0 0 18px 18px; }
    #web-screen img { width: 900px; height: 506px; }
    .phone { width: 300px; border-radius: 52px; background: ${BRAND.ink}; padding: 14px; box-shadow: 0 30px 70px rgba(15, 23, 42, 0.28); }
    .screen { position: relative; width: 272px; overflow: hidden; border-radius: 40px; background: #ffffff; }
    .screen img { position: absolute; left: 0; width: 272px; }
    .sbar { position: absolute; left: 0; right: 0; top: 0; height: 34px; z-index: 2; background: #ffffff; display: flex; align-items: center; justify-content: space-between; padding: 0 24px; font-weight: 600; font-size: 14px; }
    #ios { left: 1120px; top: 250px; } #ios .screen { height: 589px; } #ios .screen img { top: 34px; height: 589px; }
    #ios-notch { position: absolute; left: 50%; top: 8px; width: 92px; height: 24px; margin-left: -46px; border-radius: 14px; background: ${BRAND.ink}; z-index: 3; }
    #android { left: 1480px; top: 236px; border-radius: 40px; } #android .screen { height: 604px; border-radius: 28px; } #android .screen img { top: 30px; height: 604px; }
    #android .sbar { height: 30px; }
    #and-cam { position: absolute; left: 50%; top: 9px; width: 14px; height: 14px; margin-left: -7px; border-radius: 50%; background: ${BRAND.ink}; z-index: 3; }
  </style>
  <div id="root" data-composition-id="${id}" data-width="1920" data-height="1080">
    <div id="pl-wrap" class="clip" data-start="0" data-duration="${pd}" data-layout-allow-overflow data-layout-allow-overlap>
      <div id="pl-bg"></div>
      <div id="pl-head"><div id="pl-kicker">${kicker}</div><div id="pl-title">${title}</div></div>
      <div id="web" class="dev"><div id="web-bar"><b></b><b></b><b></b><span id="web-url" data-layout-ignore></span></div><div id="web-screen"><img src="${web}" alt="Web browser" /></div><div class="label">Web browser</div></div>
      <div id="ios" class="dev phone"><div class="screen"><div id="ios-notch"></div><div class="sbar" data-layout-ignore><span>9:41</span><span>5G ▮</span></div><img id="ios-a" src="${ios[0]}" alt="iPhone" />${ios[1] ? `<img id="ios-b" src="${ios[1]}" alt="iPhone, next screen" />` : ''}</div><div class="label">iPhone</div></div>
      <div id="android" class="dev phone"><div class="screen"><div id="and-cam"></div><div class="sbar" data-layout-ignore><span>9:41</span><span>▮</span></div><img id="and-a" src="${android[0]}" alt="Android" />${android[1] ? `<img id="and-b" src="${android[1]}" alt="Android, next screen" />` : ''}</div><div class="label">Android</div></div>
    </div>
  </div>
  <script>
    const tl = gsap.timeline({ paused: true });
    tl.fromTo("#pl-bg", { opacity: 0 }, { opacity: 1, duration: 0.35, ease: "power2.out" }, 0);
    tl.fromTo("#pl-head", { opacity: 0, y: 24 }, { opacity: 1, y: 0, duration: 0.4, ease: "power3.out" }, 0.15);
    tl.fromTo("#web", { opacity: 0, y: 70 }, { opacity: 1, y: 0, duration: 0.5, ease: "power3.out" }, 0.25);
    tl.fromTo("#ios", { opacity: 0, y: 90 }, { opacity: 1, y: 0, duration: 0.5, ease: "power3.out" }, 0.6);
    tl.fromTo("#android", { opacity: 0, y: 90 }, { opacity: 1, y: 0, duration: 0.5, ease: "power3.out" }, 0.95);
${ios[1] ? `    tl.fromTo("#ios-b", { x: 272 }, { x: 0, duration: 0.45, ease: "power3.inOut" }, 2.0);\n    tl.fromTo("#ios-a", { x: 0 }, { x: -90, duration: 0.45, ease: "power3.inOut" }, 2.0);` : ''}
${android[1] ? `    tl.fromTo("#and-b", { x: 272 }, { x: 0, duration: 0.45, ease: "power3.inOut" }, 2.8);\n    tl.fromTo("#and-a", { x: 0 }, { x: -90, duration: 0.45, ease: "power3.inOut" }, 2.8);` : ''}
    tl.fromTo("#web-screen img", { y: 0 }, { y: -14, duration: ${r(pd)}, ease: "none" }, 0);
    tl.to("#pl-wrap > *", { opacity: 0, duration: 0.35, ease: "power2.in" }, ${r(pd - 0.4)});
    window.__timelines["${id}"] = tl;
  </script>
</template>
`,
  };
}

// A numbered steps card on the right (for how-to videos: "1 Open Settings  2 Buy a number  3 ...").
// steps: [{ text, at }] (at = seconds into the overlay); up to 4 steps of <= 26 characters fit.
export function stepsCard({ id = 'steps', title, steps }) {
  return {
    html: (dur) => `<template>
  <style>
    #root { position: absolute; inset: 0; font-family: "${BRAND.font}", sans-serif; color: ${BRAND.ink}; pointer-events: none; }
    #s-card { position: absolute; left: 1090px; top: 250px; width: 680px; border-radius: 28px; background: #ffffff; padding: 36px 44px 44px; box-shadow: 0 30px 80px rgba(15, 23, 42, 0.22), 0 0 0 1px rgba(15, 23, 42, 0.06); }
    #s-title { font-weight: 600; font-size: 28px; color: ${BRAND.muted}; }
    .s-item { margin-top: 24px; display: flex; align-items: center; gap: 20px; font-weight: 600; font-size: 34px; line-height: 1.2; white-space: nowrap; }
    .s-num { flex: none; width: 54px; height: 54px; border-radius: 50%; background: ${BRAND.deep}; color: #ffffff; display: flex; align-items: center; justify-content: center; font-size: 28px; }
  </style>
  <div id="root" data-composition-id="${id}" data-width="1920" data-height="1080">
    <div id="s-card" class="clip" data-start="0" data-duration="${dur}">
      <div id="s-title">${title}</div>
${steps.map((s, i) => `      <div id="s-${i + 1}" class="s-item"><span class="s-num">${i + 1}</span>${s.text}</div>`).join('\n')}
    </div>
  </div>
  <script>
    const tl = gsap.timeline({ paused: true });
    tl.fromTo("#s-card", { opacity: 0, y: 40, scale: 0.96 }, { opacity: 1, y: 0, scale: 1, duration: 0.4, ease: "power3.out" }, 0);
${steps.map((s, i) => `    tl.fromTo("#s-${i + 1}", { opacity: 0, x: -30 }, { opacity: 1, x: 0, duration: 0.3, ease: "back.out(1.6)" }, ${s.at ?? 0.4 + i * 0.9});`).join('\n')}
    tl.to("#s-card", { opacity: 0, y: 30, duration: 0.3, ease: "power2.in" }, ${r(dur - 0.35)});
    window.__timelines["${id}"] = tl;
  </script>
</template>
`,
  };
}

// A phone on the right of the frame, for "do this from your own phone" moments (texting or calling
// a business). The app stays visible on the left, so what arrives there can be seen at the same time.
//   mode 'text': a thread with `to`; `typed` is typed into the box from typeAt and sent as a bubble at
//     sendAt; replies: [{ text, at }] arrive as grey bubbles.
//   mode 'call': a call screen to `to`, "Calling..." until answerAt, then a running timer.
// All times are seconds into the overlay. Keep bubbles short (<= ~60 characters).
export function phoneScreen({ id = 'phone', mode = 'text', label = 'Your phone', to = BRAND.name, number = '', typed = '', typeAt = 0.5, sendAt = 2.0, replies = [], answerAt = 1.6 }) {
  const ticks = (dur) => { const out = []; for (let s = 1; answerAt + s < dur; s++) out.push(s); return out; };
  return {
    html: (dur) => `<template>
  <style>
    #root { position: absolute; inset: 0; font-family: "${BRAND.font}", sans-serif; color: ${BRAND.ink}; pointer-events: none; }
    #p-wrap { position: absolute; left: 1430px; top: 112px; width: 380px; height: 860px; }
    #p-label { position: absolute; left: 0; right: 0; top: 0; display: flex; justify-content: center; }
    #p-label span { display: inline-flex; align-items: center; gap: 10px; height: 46px; padding: 0 22px; border-radius: 23px; background: ${BRAND.deep}; color: #ffffff; font-weight: 600; font-size: 22px; white-space: nowrap; }
    #p-label svg { width: 22px; height: 22px; }
    #p-phone { position: absolute; left: 0; top: 66px; width: 380px; height: 790px; border-radius: 58px; background: ${BRAND.ink}; padding: 14px; box-shadow: 0 34px 90px rgba(15, 23, 42, 0.32); }
    #p-screen { position: relative; width: 352px; height: 762px; border-radius: 46px; overflow: hidden; background: #ffffff; }
    #p-notch { position: absolute; left: 50%; top: 10px; width: 104px; height: 28px; margin-left: -52px; border-radius: 16px; background: ${BRAND.ink}; z-index: 3; }
    #p-sbar { position: absolute; left: 0; right: 0; top: 0; height: 46px; display: flex; align-items: center; justify-content: space-between; padding: 0 30px; font-weight: 600; font-size: 15px; }
    #p-head { position: absolute; left: 0; right: 0; top: 46px; height: 118px; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 6px; border-bottom: 1px solid #e2e8f0; background: #f8fafc; }
    .p-av { width: 56px; height: 56px; border-radius: 50%; background: linear-gradient(135deg, ${BRAND.accent}, ${BRAND.deep}); color: #ffffff; display: flex; align-items: center; justify-content: center; font-weight: 700; font-size: 24px; }
    #p-name { font-weight: 600; font-size: 17px; white-space: nowrap; }
    #p-thread { position: absolute; left: 0; right: 0; top: 176px; bottom: 86px; padding: 0 18px; display: flex; flex-direction: column; gap: 12px; }
    .b { max-width: 250px; padding: 12px 16px; border-radius: 22px; font-size: 18px; line-height: 1.35; }
    .b-me { align-self: flex-end; background: #1d8cf8; color: #ffffff; border-bottom-right-radius: 6px; }
    .b-them { align-self: flex-start; background: #e9edf2; color: ${BRAND.ink}; border-bottom-left-radius: 6px; }
    #p-time { align-self: center; font-size: 13px; color: #94a3b8; font-weight: 500; }
    #p-comp { position: absolute; left: 16px; right: 16px; bottom: 22px; height: 52px; border-radius: 26px; border: 1.5px solid #cbd5e1; display: flex; align-items: center; padding: 0 8px 0 18px; font-size: 17px; }
    #p-typed { flex: 1; white-space: nowrap; overflow: hidden; color: ${BRAND.ink}; }
    #p-ph { position: absolute; left: 18px; color: #94a3b8; }
    #p-send { width: 36px; height: 36px; border-radius: 50%; background: #1d8cf8; display: flex; align-items: center; justify-content: center; }
    #p-send svg { width: 18px; height: 18px; }
    #c-bg { position: absolute; inset: 0; background: linear-gradient(180deg, #16324a 0%, #0f172a 100%); color: #ffffff; }
    #c-av { position: absolute; left: 50%; top: 150px; margin-left: -56px; width: 112px; height: 112px; font-size: 44px; }
    #c-name { position: absolute; left: 0; right: 0; top: 284px; text-align: center; font-weight: 600; font-size: 30px; white-space: nowrap; }
    #c-num { position: absolute; left: 0; right: 0; top: 328px; text-align: center; font-size: 18px; color: #cbd5e1; }
    .c-st { position: absolute; left: 0; right: 0; top: 362px; text-align: center; font-size: 19px; color: #93c5fd; font-weight: 500; }
    #c-btns { position: absolute; left: 44px; right: 44px; top: 470px; display: grid; grid-template-columns: repeat(3, 1fr); row-gap: 30px; justify-items: center; }
    #c-btns i { width: 70px; height: 70px; border-radius: 50%; background: rgba(255, 255, 255, 0.14); display: flex; align-items: center; justify-content: center; }
    #c-btns svg { width: 28px; height: 28px; }
    #c-end { position: absolute; left: 50%; bottom: 60px; margin-left: -38px; width: 76px; height: 76px; border-radius: 50%; background: #ef4444; display: flex; align-items: center; justify-content: center; }
    #c-end svg { width: 32px; height: 32px; transform: rotate(135deg); }
    #c-wave { position: absolute; left: 50%; top: 404px; margin-left: -40px; width: 80px; height: 30px; display: flex; gap: 6px; align-items: center; justify-content: center; }
    #c-wave b { width: 6px; height: 10px; border-radius: 3px; background: #93c5fd; }
  </style>
  <div id="root" data-composition-id="${id}" data-width="1920" data-height="1080">
    <div id="p-wrap" class="clip" data-start="0" data-duration="${dur}" data-layout-allow-overflow data-layout-allow-overlap>
      <div id="p-label"><span>${svg(mode === 'call' ? 'phone' : 'text', '#ffffff')}${label}</span></div>
      <div id="p-phone"><div id="p-screen">
        <div id="p-notch"></div>
${mode === 'call' ? `        <div id="c-bg">
          <div id="p-sbar" data-layout-ignore><span>9:41</span><span>5G ▮</span></div>
          <div id="c-av" class="p-av">${to.slice(0, 1)}</div>
          <div id="c-name">${to}</div>
          <div id="c-num">${number}</div>
          <div id="c-calling" class="c-st">Calling...</div>
${ticks(dur).map((s) => `          <div id="c-t${s}" class="c-st">0:${String(s).padStart(2, '0')}</div>`).join('\n')}
          <div id="c-wave">${[0, 1, 2, 3, 4].map((i) => `<b id="c-w${i}"></b>`).join('')}</div>
          <div id="c-btns">${['user', 'settings', 'users', 'chat', 'phone', 'calendar'].map((k) => `<i>${svg(k, '#ffffff')}</i>`).join('')}</div>
          <div id="c-end">${svg('phone', '#ffffff')}</div>
        </div>` : `        <div id="p-sbar" data-layout-ignore><span>9:41</span><span>5G ▮</span></div>
        <div id="p-head"><div class="p-av">${to.slice(0, 1)}</div><div id="p-name">${to}${number ? ` · ${number}` : ''}</div></div>
        <div id="p-thread"><span id="p-time">Today 9:41 AM</span>
          <div id="p-me" class="b b-me">${typed}</div>
${replies.map((rp, i) => `          <div id="p-r${i}" class="b b-them">${rp.text}</div>`).join('\n')}
        </div>
        <div id="p-comp"><span id="p-ph">Text Message</span><span id="p-typed">${typed}</span><span id="p-send"><svg viewBox="0 0 24 24" fill="none" stroke="#ffffff" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="m5 12 7-7 7 7"/><path d="M12 19V5"/></svg></span></div>`}
      </div></div>
    </div>
  </div>
  <script>
    const tl = gsap.timeline({ paused: true });
    tl.fromTo("#p-wrap", { opacity: 0, x: 80 }, { opacity: 1, x: 0, duration: 0.4, ease: "power3.out" }, 0);
${mode === 'call' ? `    tl.set(${JSON.stringify(ticks(dur).map((s) => `#c-t${s}`))}, { opacity: 0 }, 0);
    tl.set("#c-calling", { opacity: 0 }, ${r(answerAt)});
${ticks(dur).map((s) => `    tl.set("#c-t${s}", { opacity: 1 }, ${r(answerAt + s - 1 + 0.001)}); tl.set("#c-t${s}", { opacity: 0 }, ${r(answerAt + s)});`).join('\n')}
    tl.set("#c-t${Math.max(1, ticks(dur).length)}", { opacity: 1 }, ${r(answerAt + Math.max(1, ticks(dur).length))});
    tl.fromTo("#c-wave", { opacity: 0 }, { opacity: 1, duration: 0.2 }, ${r(answerAt)});
${[0, 1, 2, 3, 4].map((i) => `    tl.to("#c-w${i}", { height: ${[22, 14, 28, 16, 24][i]}, duration: 0.18, ease: "sine.inOut", yoyo: true, repeat: ${Math.max(1, Math.floor((dur - answerAt) / 0.18) - 1)} }, ${r(answerAt + i * 0.06)});`).join('\n')}` : `    tl.set("#p-me", { opacity: 0 }, 0);
${replies.map((_, i) => `    tl.set("#p-r${i}", { opacity: 0 }, 0);`).join('\n')}
    tl.set("#p-typed", { clipPath: "inset(0 100% 0 0)" }, 0);
    tl.to("#p-ph", { opacity: 0, duration: 0.1 }, ${r(typeAt)});
    tl.to("#p-typed", { clipPath: "inset(0 0% 0 0)", duration: ${r(Math.max(0.4, sendAt - typeAt - 0.25))}, ease: "none" }, ${r(typeAt)});
    tl.set("#p-typed", { opacity: 0 }, ${r(sendAt)});
    tl.set("#p-ph", { opacity: 1 }, ${r(sendAt)});
    tl.fromTo("#p-me", { opacity: 0, y: 24, scale: 0.9 }, { opacity: 1, y: 0, scale: 1, duration: 0.3, ease: "back.out(1.6)" }, ${r(sendAt)});
${replies.map((rp, i) => `    tl.fromTo("#p-r${i}", { opacity: 0, y: 24, scale: 0.9 }, { opacity: 1, y: 0, scale: 1, duration: 0.3, ease: "back.out(1.6)" }, ${r(rp.at)});`).join('\n')}`}
    tl.to("#p-wrap", { opacity: 0, x: 60, duration: 0.3, ease: "power2.in" }, ${r(dur - 0.35)});
    window.__timelines["${id}"] = tl;
  </script>
</template>
`,
  };
}
