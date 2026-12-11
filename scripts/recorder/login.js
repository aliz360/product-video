// Saves a signed-in session for the recorder: opens a real browser window, the person signs in there,
// then closes the window. The session is saved to rec/.auth/state.json (git-ignored, readable only by
// this user); no password is stored.   node rec/login.js
const { chromium } = require('playwright');
const fs = require('fs');
const path = require('path');
const { BASE, STATE } = require('./recorder-lib');

(async () => {
  fs.mkdirSync(path.dirname(STATE), { recursive: true, mode: 0o700 });
  const opts = { headless: false };
  const browser = await chromium.launch({ ...opts, channel: 'chrome' }).catch(() => chromium.launch(opts)); // installed Chrome if there is one
  const context = await browser.newContext({ viewport: null });
  const page = await context.newPage();
  await page.goto(BASE);
  console.log('Sign in in the window that opened, then close the window.');
  let saved = false;
  const save = async () => { const s = await context.storageState(); fs.writeFileSync(STATE, JSON.stringify(s), { mode: 0o600 }); saved = s.cookies.length + s.origins.length > 0; };
  while (context.pages().length) { await save().catch(() => {}); await new Promise((r) => setTimeout(r, 1000)); }
  await browser.close().catch(() => {});
  console.log(saved ? 'LOGIN_SAVED' : 'LOGIN_NOT_SAVED: no session found');
})();
