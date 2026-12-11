// Learn the screens before planning: opens each page, saves a screenshot, and lists what is on it
// (buttons, links, tabs, headings, fields, with positions).
//   node rec/explore.js / /settings "/settings#click:Billing"      "#click:Text" clicks that text first
//   node rec/explore.js --phone / /settings                        phone-sized (390x844) screenshots
// Output, in rec/explore/: one PNG per page and explore.json. Prints EMPTY? for empty-looking screens.
const { chromium } = require('playwright');
const fs = require('fs');
const path = require('path');
const { BASE, newContext, settlePage, findEmptyStates } = require('./recorder-lib');

(async () => {
  const args = process.argv.slice(2), phone = args.includes('--phone');
  const pages = args.filter((a) => a !== '--phone');
  const OUT = path.join(__dirname, phone ? 'explore-phone' : 'explore');
  fs.mkdirSync(OUT, { recursive: true });
  const browser = await chromium.launch();
  const context = await newContext(browser, phone ? { viewport: { width: 390, height: 844 }, deviceScaleFactor: 3, isMobile: true, hasTouch: true } : {});
  const page = await context.newPage();
  page.setDefaultTimeout(15000);
  const report = [];
  let failed = 0;
  for (const entry of pages.length ? pages : ['/']) {
    const [p, action] = entry.split('#click:');
    const name = entry.replace('#click:', '-').replace(/[^a-z0-9]+/gi, '-').replace(/^-|-$/g, '') || 'home';
    try {
      await page.goto(BASE + p);
      await settlePage(page);
      if (action) { await page.getByText(action, { exact: true }).first().click(); await settlePage(page); }
      await page.screenshot({ path: path.join(OUT, `${name}.png`) });
      const items = await page.evaluate(() => [...document.querySelectorAll('button, a[href], [role="tab"], [role="menuitem"], [role="button"], h1, h2, h3, input:not([type="password"]), textarea, select, [aria-label]')].map((el) => {
        const b = el.getBoundingClientRect();
        if (!b.width || !b.height || b.bottom < 0 || b.top > innerHeight) return null;
        const text = (el.getAttribute('aria-label') || el.innerText || el.getAttribute('placeholder') || '').trim().replace(/\s+/g, ' ').slice(0, 80);
        return text ? { tag: el.tagName.toLowerCase(), role: el.getAttribute('role') || undefined, text, x: Math.round(b.x + b.width / 2), y: Math.round(b.y + b.height / 2) } : null;
      }).filter(Boolean));
      const empties = await page.evaluate(findEmptyStates);
      report.push({ name, url: page.url(), empties, items });
      console.log(`ok ${name}  ${page.url()}  (${items.length} items)`);
      for (const e of empties) console.log(`EMPTY? ${name}: "${e}"`);
    } catch (e) { failed++; console.log(`FAILED ${name}: ${e.message.split('\n')[0]}`); }
  }
  fs.writeFileSync(path.join(OUT, 'explore.json'), JSON.stringify(report, null, 1));
  await browser.close();
  process.exit(failed ? 1 : 0);
})();
