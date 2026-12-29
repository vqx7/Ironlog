// RC50-5: a save the phone refuses (the menu says "Not saving: back up to a file"), room comes back, the
// page is hidden (the log is then written whole, sync.ts wholeOnHide) and shown again. What does the menu say?
//   node tests/repro/menu_after_hide.js <page|->
const { H, FILE, which, wait, ok, note, done } = require('./fault.js');
(async () => {
  const P = await H.open(FILE, { clock: '2026-12-08T10:00:00', check: false });
  const { page, browser } = P;
  await page.evaluate(() => {
    const L = window.__ironlog;
    localStorage.setItem(L.KEY + '.installLater', '1'); localStorage.setItem(L.KEY + '.tipWake', '1');
    L.act(() => { L.state.settings.onboarded = true; L.state.settings.lastExport = '2026-12-07'; });
    L.ui.tab = 'settings'; L.render();
    window.__full = false;
    const set = Storage.prototype.setItem;
    Storage.prototype.setItem = function (k, v) { if (window.__full && /^ironlog\.v1(\.wal)?$/.test(k)) { const e = new Error('The quota has been exceeded.'); e.name = 'QuotaExceededError'; e.code = 22; throw e; } return set.call(this, k, v); };
  });
  await wait(300);
  const label = () => page.evaluate(() => (document.getElementById('saveState').getAttribute('aria-label') || '').replace(/^Menu\. /, ''));
  const now = () => page.evaluate(() => window.__ironlog.saveStateNow().txt);
  // A setting changed (a change that names its documents) and saved; then one the phone refuses.
  await page.evaluate(() => { const L = window.__ironlog; L.act(() => { L.state.settings.userName = 'first'; }, { core: true }); });
  await wait(200);
  await page.evaluate(() => { window.__full = true; const L = window.__ironlog; L.act(() => { L.state.settings.userName = 'refused'; }, { core: true }); });
  await wait(200);
  ok((await label()) === 'Not saving: back up to a file', '(setup) the refused save is said: Not saving', await label());
  // Room comes back; the page is hidden and shown.
  await page.evaluate(() => {
    window.__full = false;
    Object.defineProperty(document, 'visibilityState', { value: 'hidden', configurable: true }); document.dispatchEvent(new Event('visibilitychange'));
  });
  await wait(300);
  await page.evaluate(() => { Object.defineProperty(document, 'visibilityState', { value: 'visible', configurable: true }); document.dispatchEvent(new Event('visibilitychange')); });
  await wait(500);
  const onPhone = await page.evaluate(() => JSON.parse(window.__stored()).settings.userName);
  note('shown again:', JSON.stringify({ onPhone, menuShown: await label(), menuWouldSay: await now() }));
  ok(onPhone === 'refused', 'the refused change is on the phone once the page was hidden with room', onPhone);
  ok(!/Not saving/.test(await label()), 'and the menu no longer says Not saving', await label());
  await done(browser);
})().catch(e => { console.log('FAIL script error', e); process.exit(1); });
