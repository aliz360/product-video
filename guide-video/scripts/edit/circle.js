// Makes the round corner picture (<videoDir>/out/corner.png) from settings.corner.image: a photo or Zeke.
// The picture is only cropped to a circle and given a white ring; the face is never changed.
//   node circle.js <videoDir>
const { chromium } = require('playwright');
const fs = require('fs'), path = require('path');
const DIR = path.resolve(process.argv[2] || '');
const SKILL = path.resolve(__dirname, '../..');
const S = JSON.parse(fs.readFileSync(path.join(DIR, 'settings.json'), 'utf8'));
const c = S.corner || {};
const src = path.isAbsolute(c.image || '') ? c.image : path.join(SKILL, c.image || 'assets/zeke-presenting.png');
const bg = (S.brand && S.brand.circle_bg) || '#E8F6FB';
(async () => {
  const b = await chromium.launch({ headless: true }); const p = await b.newPage({ viewport: { width: 600, height: 600 } });
  const data = 'data:image/png;base64,' + fs.readFileSync(src).toString('base64');
  const fit = c.fit || (/zeke/.test(src) ? 'contain' : 'cover');
  await p.setContent(`<body style="margin:0;background:transparent"><div style="width:540px;height:540px;margin:30px;border-radius:50%;overflow:hidden;background:${bg};border:14px solid #fff;box-sizing:border-box;box-shadow:0 8px 24px rgba(15,39,71,.25)"><img src="${data}" style="width:100%;height:100%;object-fit:${fit};object-position:50% ${c.y ?? 22}%"></div></body>`);
  fs.mkdirSync(path.join(DIR, 'out'), { recursive: true });
  await p.screenshot({ path: path.join(DIR, 'out/corner.png'), omitBackground: true }); await b.close(); console.log('corner.png ok');
})();
