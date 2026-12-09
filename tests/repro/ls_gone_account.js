// REV49-2, signed in: the site's localStorage is cleared and its IndexedDB kept. The lifter:
// signed in and synced, a workout of six sets finished (the database's write numbers pass 6); localStorage cleared;
// the app opened (still signed in to the stand-in account); a second workout logged and saved to the account; the app
// reopened. What should happen: the second workout is in History and in the account.
const { H, FILE, which, wait, ok, note, done, cloudOf, synced } = require('./phone.js');
(async () => {
  const C = cloudOf();
  const P = await H.open(FILE, { clock: '2026-12-08T10:00:00', check: false, setup: C.setup('u1') });
  const { browser, ctx } = P;
  let page = P.page;
  const workout = async (pg, n) => {
    await pg.click('#tabs [data-tab="today"]'); await wait(200);
    await pg.click('#view .hero [data-act="startSession"]:not([data-light])'); await wait(300);
    if (await pg.evaluate(() => !!window.__ironlog.ui.modal)) await pg.evaluate(() => window.__ironlog.ACT.mClose());
    for (let s = 0; s < n; s++) {
      const b = Math.floor(s / 3), i = s % 3;
      await pg.fill(`#view input[data-f="w"][data-b="${b}"][data-s="${i}"]`, '100');
      await pg.fill(`#view input[data-f="r"][data-b="${b}"][data-s="${i}"]`, '8');
      await pg.click(`#view [data-act="sDone"][data-b="${b}"][data-s="${i}"]`);
      await wait(700);
    }
    await pg.click('#view [data-act="finish"]'); await wait(300);
    for (let k = 0; k < 5; k++) {
      const m = await pg.evaluate(() => (window.__ironlog.ui.modal ? window.__ironlog.ui.modal.kind : null));
      if (!m) break;
      if (m === 'confirm') await pg.click('#modal [data-act="mOk"]'); else await pg.evaluate(() => window.__ironlog.ACT.mClose());
      await wait(250);
    }
    await wait(600);
  };
  const settle = async pg => { await synced(pg); await pg.evaluate(() => window.__ironlog.flush()); await wait(2500); await synced(pg); };
  await page.evaluate(() => { const L = window.__ironlog; localStorage.setItem(L.KEY + '.installLater', '1'); localStorage.setItem(L.KEY + '.tipWake', '1'); L.act(() => { L.state.settings.onboarded = true; L.state.settings.lastExport = '2026-12-07'; }); L.ui.tab = 'today'; L.render(); });
  ok(await synced(page), '(setup) signed in and synced');
  await workout(page, 6);
  await settle(page);
  ok(C.sessionsIn('u1').length === 1, '(setup) a workout of six sets is finished, on the phone and in the account');
  await page.close();
  // localStorage cleared, IndexedDB kept.
  const B = await ctx.newPage();
  await B.goto('file://' + require('path').join(__dirname, 'blank.html'));
  note('cleared localStorage keys:', await B.evaluate(() => { const n = localStorage.length; localStorage.clear(); return n; }));
  await B.close();
  let T = await H.tab(P, FILE, C.setup('u1'));
  page = T.page;
  await wait(700);
  await page.evaluate(() => { const L = window.__ironlog; localStorage.setItem(L.KEY + '.installLater', '1'); localStorage.setItem(L.KEY + '.tipWake', '1'); if (L.ui.modal) L.ACT.mClose(); });
  await settle(page);
  ok((await page.evaluate(() => window.__ironlog.state.sessions.length)) === 1, '(setup) opened again and synced: the first workout is in History', await page.evaluate(() => window.__ironlog.state.sessions.length));
  await page.evaluate(() => { const L = window.__ironlog; if (L.ui.modal) L.ACT.mClose(); L.ui.tab = 'today'; L.render(); });
  await workout(page, 2);
  await settle(page);
  const menu = await page.evaluate(() => (document.getElementById('saveState').getAttribute('aria-label') || '').replace(/^Menu\. /, ''));
  ok((await page.evaluate(() => window.__ironlog.state.sessions.length)) === 2 && C.sessionsIn('u1').length === 2, '(setup) a second workout is finished and saved to the account', { menu, account: C.sessionsIn('u1').length });
  note('the menu says', JSON.stringify(menu));
  await page.close();
  T = await H.tab(P, FILE, C.setup('u1'));
  page = T.page;
  await wait(700);
  const first = await page.evaluate(() => window.__ironlog.state.sessions.length);
  await settle(page);
  const n2 = await page.evaluate(() => window.__ironlog.state.sessions.length);
  ok(first === 2, 'reopened: the second workout is in History as the app opens', { sessions: first });
  ok(n2 === 2 && C.sessionsIn('u1').length === 2, 'and after the sync it is on the phone and still in the account', { phone: n2, account: C.sessionsIn('u1').length });
  await done(browser);
})().catch(e => {
  console.log('FAIL script error', e);
  process.exit(1);
});
