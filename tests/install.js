// The install offer in the installable build (dist/): shown only in a
// browser, never once installed; Android/desktop Chrome use the browser's own
// install prompt; an iPhone gets the Share > Add to Home Screen guide for its
// browser; Not now hides it on that device; on Today it is the one line a
// browser shows, the account line waiting behind it; nothing shows in the source file.
// 3.0: Today's lines are messages on its card, one at a time (#notice, its kind in data-k: install, signup), and the
// offer that stays is a row of Settings' "Help", "Put It on Your Home Screen".
const fs = require('fs'); const os = require('os'); const path = require('path');
const { engine } = require('./h');
const { start } = require('./fake-supabase');
const { open } = require('./h');
const fails = []; const ok = (c, m, x) => { if (!c) { fails.push(m); console.log('FAIL', m, x !== undefined ? JSON.stringify(x) : ''); } else console.log('ok  ', m); };
require('./h').build();
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'ironlog-inst-'));
fs.cpSync(path.join(__dirname, '..', 'dist'), tmp, { recursive: true });
const IPHONE_SAFARI = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1';
const IPHONE_SAFARI_26 = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_6 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/26.0 Mobile/15E148 Safari/604.1';
const IPHONE_CHROME = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) CriOS/129.0 Mobile/15E148 Safari/604.1';
(async () => {
  const fake = await start(tmp);
  const html = fs.readFileSync(path.join(tmp, 'index.html'), 'utf8');
  fs.writeFileSync(path.join(tmp, 'index.html'), require('./h').cspFix(html.replace(/"url":"https:\/\/[a-z0-9]+\.supabase\.co"/, `"url":"${fake.base}"`), fake.base));
  const APP = fake.base + '/ironlog/';
  const browser = await engine.launch();
  const all = [];
  async function dev(opts = {}) {
    const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, serviceWorkers: 'block', userAgent: opts.ua });
    if (opts.standalone) await ctx.addInitScript(() => { Object.defineProperty(navigator, 'standalone', { get: () => true }); });
    const page = await ctx.newPage(); const errors = [];
    page.on('pageerror', e => errors.push(e.message)); page.on('console', m => { if (m.type() === 'error' && !/Failed to load resource/.test(m.text())) errors.push(m.text()); });
    await page.goto(APP); await page.waitForFunction(() => window.__ironlog && window.__libs && window.__libs.chart, null, { timeout: 15000 });
    await page.evaluate(() => { const L = window.__ironlog; L.state.settings.onboarded = true; L.makeDemo(); L.state.sessions = []; L.invalidate(); L.ui.tab = 'today'; L.render(); });
    await page.waitForTimeout(500);
    const d = { ctx, page, errors, ev: (f, a) => page.evaluate(f, a) }; all.push(d); return d;
  }
  const sheetText = d => d.ev(() => { const m = document.getElementById('modal'); return m && !m.hidden ? m.innerText.replace(/\s+/g, ' ') : ''; });

  // Android or desktop Chrome: the browser's own install prompt.
  const A = await dev();
  ok(!!(await A.ev(() => document.querySelector('#notice[data-k="install"]'))), 'in a browser: Today offers Install');
  // One line at a time (V, 2026-11-25, over item 55's two): signed out in a browser, Get the app shows alone, above the
  // session card, and the account line waits behind it.
  ok(await A.ev(() => { const a = document.querySelector('#notice[data-k="signup"]'), i = document.querySelector('.hero #notice[data-k="install"]'), h = document.querySelector('.hero [data-act="startSession"]'); return !a && !!i && document.querySelectorAll('#view .msg').length === 1 && i.getBoundingClientRect().bottom <= h.getBoundingClientRect().top + 1; }), 'signed out in a browser: Get the app alone above the session card, the account line waiting behind it');
  await A.ev(() => { const e = new Event('beforeinstallprompt', { cancelable: true }); e.prompt = () => { window.__prompted = (window.__prompted || 0) + 1; }; e.userChoice = Promise.resolve({ outcome: 'accepted' }); window.dispatchEvent(e); });
  await A.page.waitForTimeout(200);
  await A.page.click('#notice[data-k="install"] [data-act="install"]'); await A.page.waitForTimeout(300);
  ok((await A.ev(() => window.__prompted)) === 1 && !(await sheetText(A)), 'Install opens the browser\'s own install prompt, once');
  ok(/Installing Ironlog/.test(await A.ev(() => document.getElementById('toast').innerText)), 'accepting says what happens next');
  // No prompt available (Firefox, or already dismissed): menu steps.
  await A.page.click('#notice[data-k="install"] [data-act="install"]'); await A.page.waitForTimeout(200);
  ok(/Install App/.test(await sheetText(A)) && /menu/.test(await sheetText(A)), 'without a browser prompt: the menu steps');
  await A.page.click('#modal [data-act="mClose"]');
  // Not now.
  await A.page.click('#notice[data-k="install"] [data-act="installLater"]'); await A.page.waitForTimeout(150);
  // Since 3.0 an account is asked for once there is a workout to keep (docs/RULES.md I): with none logged nothing takes its
  // place, and with the first one logged the account line is there, alone.
  const later = await A.ev(() => { const L = window.__ironlog; const said = () => [...document.querySelectorAll('#view .msg')].map(e => e.dataset.k).join(); const none = said();
    L.state.sessions.push({ id: 'own1', date: L.today(), dayIdx: 0, dayId: null, dayName: 'A', routineId: '', notes: '', ex: [{ exId: 'bench', sets: [{ w: 60, r: 8, rir: null, warm: false, drop: false }] }] }); L.invalidate(); L.render(); const one = said();
    L.state.sessions = L.state.sessions.filter(x => x.id !== 'own1'); L.invalidate(); L.render(); return { none, one }; });
  ok(later.none === '' && later.one === 'signup', 'Not now hides it, and the account line comes with the first workout logged, alone', later);
  await A.ev(() => { const L = window.__ironlog; L.ui.tab = 'settings'; L.ui.pages = []; L.render(); L.ACT.setOpen({ dataset: { g: 'help' } }); });
  ok(await A.ev(() => { const b = document.querySelector('#setPage[data-g="help"] #set-install [data-act="install"]'); return !!b && /^Put It on Your Home Screen/.test(b.innerText.trim()) && b.getBoundingClientRect().height >= 44; }), 'Settings > Help still offers Install');
  // NEW-140 (V, 2026-11-12): Not now says what it hid and where it stays, from where the lifter is, and that path leads there.
  await A.ev(() => { const L = window.__ironlog; L.ui.tab = 'today'; L.ui.pages = []; L.render(); });
  await A.ev(() => { const L = window.__ironlog; localStorage.removeItem(L.KEY + '.installLater'); L.render(); }); await A.page.waitForTimeout(150);
  await A.page.click('#notice[data-k="install"] [data-act="installLater"]'); await A.page.waitForTimeout(150);
  const said = await A.ev(() => document.getElementById('toast').innerText.replace(/\s+/g, ' ').trim());
  ok(said.startsWith('Hidden. Put It on Your Home Screen stays in Settings, under Help.'), 'Not Now says what it hid and where it stays: Settings, under Help (NEW-140)', said);
  await A.page.click('#tabs [data-tab="settings"]'); await A.page.waitForTimeout(250);
  await A.page.click('#view [data-act="setOpen"][data-g="help"]'); await A.page.waitForTimeout(300);
  ok(await A.ev(() => { const b = document.querySelector('#setPage[data-g="help"] #set-install [data-act="install"]'); return !!b && b.innerText.trim().startsWith('Put It on Your Home Screen'); }), 'and the path it names leads there: Settings, then Help, has Put It on Your Home Screen');

  // iPhone Safari: the Share > Add to Home Screen guide.
  const I = await dev({ ua: IPHONE_SAFARI });
  await I.page.click('#notice[data-k="install"] [data-act="install"]'); await I.page.waitForTimeout(200);
  let t = await sheetText(I);
  // Item 56: labelled Add to Home Screen, a picture of where Share is, two short steps, the reasons in a tip.
  ok(/^Add to Home Screen/.test(t) && /Share/.test(t) && /bottom/.test(t), 'iPhone Safari: the sheet is titled Add to Home Screen, Share at the bottom', t.slice(0, 160));
  ok(await I.ev(() => document.querySelectorAll('#modal .isteps li').length === 2 && !!document.querySelector('#modal .isteps svg') && !!document.querySelector('#modal svg.ipic[role="img"] .ip-hl')), 'two numbered steps with icons, and a picture with the Share button ringed');
  ok(await I.ev(() => { const tip = document.querySelector('#modal .sheet-h .tipi'); return !!tip && /Apple allows no install button/.test(tip.dataset.tip) && /back up to a file here and restore it there/.test(tip.dataset.tip); }), 'why there is no install button, and what happens to a browser log, sit in a tip');
  ok(t.length < 260, 'the sheet is short: ' + t.length + ' characters', t);
  ok(await I.ev(() => { const b = document.querySelector('#notice[data-k="install"] [data-act="install"]'); return b.textContent === 'Add to Home Screen' && b.getBoundingClientRect().right <= document.documentElement.clientWidth; }), 'the Today button reads Add to Home Screen and fits');
  await I.page.click('#modal [data-act="mClose"]');
  await I.page.click('#notice[data-k="install"] [data-act="installLater"]'); await I.page.waitForTimeout(150);
  const saidI = await I.ev(() => document.getElementById('toast').innerText.replace(/\s+/g, ' ').trim());
  ok(saidI.startsWith('Hidden. Put It on Your Home Screen stays in Settings, under Help.'), 'iPhone: Not Now names the row it stays on (NEW-140)', saidI);
  // A log of the lifter's own in the tab, signed out (REV33-2): installing does not carry it (the home-screen app keeps
  // its own storage) and an account does, so Create account is the one line, Get the app once it is dismissed, and the
  // install sheet offers the account where it says the log does not move.
  const IL = await dev({ ua: IPHONE_SAFARI });
  await IL.ev(() => { const L = window.__ironlog; L.makeDemo(); for (const x of L.state.sessions) delete x.demo; L.invalidate(); L.saveNow(); L.render(); });
  await IL.page.waitForTimeout(200);
  ok(await IL.ev(() => !!document.querySelector('#notice[data-k="signup"]') && !document.querySelector('#notice[data-k="install"]') && document.querySelectorAll('#view .msg').length === 1), "a log of the lifter's own in the tab, signed out: Create Account is the one line, not Get the app");
  await IL.page.click('#notice[data-k="signup"] [data-act="acctLater"]'); await IL.page.waitForTimeout(150);
  ok(await IL.ev(() => !document.querySelector('#notice[data-k="signup"]') && !!document.querySelector('#notice[data-k="install"]') && document.querySelectorAll('#view .msg').length === 1), 'dismissed, Get the app takes its place, alone');
  await IL.page.click('#notice[data-k="install"] [data-act="install"]'); await IL.page.waitForTimeout(200);
  const tl = await sheetText(IL);
  ok(/does not move by itself: create an account first, then sign in in the app/.test(tl) && !!(await IL.ev(() => document.querySelector('#modal [data-act="acctOpen"][data-mode="signup"]'))), "the install sheet says the tab's log does not move and offers Create Account", tl);
  await IL.page.click('#modal [data-act="acctOpen"][data-mode="signup"]'); await IL.page.waitForTimeout(300);
  ok(!!(await IL.ev(() => document.querySelector('#modal [data-abind="email"]'))) && !/Add to Home Screen/.test(await sheetText(IL)), 'Create Account there opens the account sheet in its place');
  // iOS 26 Safari: Share is behind ⋯ beside the address (the default compact bar).
  const I26 = await dev({ ua: IPHONE_SAFARI_26 });
  await I26.page.click('#notice[data-k="install"] [data-act="install"]'); await I26.page.waitForTimeout(200);
  t = await sheetText(I26);
  ok(/⋯/.test(t) && /address/.test(t) && /Share/.test(t) && !/bottom/.test(t), 'iPhone Safari 26: tap ⋯ beside the address, then Share', t.slice(0, 160));
  ok(await I26.ev(() => /⋯ button/.test(document.querySelector('#modal svg.ipic').getAttribute('aria-label'))), 'the picture shows the ⋯ button');
  // A log kept in this browser: one short line says it does not follow the app.
  await I26.page.click('#modal [data-act="mClose"]');
  await I26.ev(() => { const L = window.__ironlog; L.makeDemo(); L.invalidate(); L.state.sessions.forEach(x => { delete x.demo; }); L.render(); });
  // The account line comes first with a log of his own (REV33-2); Get the app is behind it.
  await I26.page.click('#notice[data-k="signup"] [data-act="acctLater"]'); await I26.page.waitForTimeout(150);
  await I26.page.click('#notice[data-k="install"] [data-act="install"]'); await I26.page.waitForTimeout(200);
  ok(/does not move by itself/.test(await sheetText(I26)), 'with a real log in this browser, the sheet says it does not move by itself');
  // iPhone Chrome.
  const C = await dev({ ua: IPHONE_CHROME });
  await C.page.click('#notice[data-k="install"] [data-act="install"]'); await C.page.waitForTimeout(200);
  t = await sheetText(C);
  ok(/address bar/.test(t) && /Add to Home Screen/.test(t), 'iPhone Chrome: the Share button in the address bar', t.slice(0, 120));
  // Installed: nothing.
  const S = await dev({ ua: IPHONE_SAFARI, standalone: true });
  ok(!(await S.ev(() => document.querySelector('#notice[data-k="install"]'))), 'installed (home screen): no install offer');
  const inHelp = await S.ev(() => { const L = window.__ironlog; const on = g => { L.ui.tab = 'settings'; L.ui.pages = []; L.render(); L.ACT.setOpen({ dataset: { g } }); return { drawn: !!document.querySelector(`#setPage[data-g="${g}"] .nav`), offer: !!document.querySelector('#view [data-act="install"]') }; }; return ['help', 'data'].map(on); });
  ok(inHelp.every(x => x.drawn && !x.offer), 'installed: none in Settings either', inHelp);

  // The source file (and the Claude artifact) never offer it.
  const P = await open('index.html', { touch: true, w: 390, h: 844 });
  await P.page.evaluate(() => { const L = window.__ironlog; L.state.settings.onboarded = true; L.makeDemo(); L.state.sessions = []; L.invalidate(); L.ui.tab = 'today'; L.render(); });
  ok(!(await P.page.evaluate(() => document.querySelector('#notice[data-k="install"]'))), 'the source file shows no install offer');
  await P.browser.close();

  for (const d of all) ok(!d.errors.length, 'no console errors', d.errors);
  console.log(fails.length ? `FAILURES ${fails.length}` : 'ALL PASS');
  await browser.close(); await fake.close(); fs.rmSync(tmp, { recursive: true, force: true });
  process.exit(fails.length ? 1 : 0);
})().catch(e => { console.log('FAIL crashed', e && e.stack || e); process.exit(1); });
