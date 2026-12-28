// REV49-2: the site's localStorage is cleared and its IndexedDB kept (how often a current browser does the one
// without the other was not established). The log's database then holds each
// document under a write number far ahead of the write-ahead copy's, which starts again from 1.
// The lifter: a workout of six sets logged and finished (so the database's write numbers are past 6), localStorage
// cleared, the app opened: the log is there. A session is then logged (a workout of two sets); the menu says saved;
// the app is reopened. What should happen: the session logged after is in History.
// On the build before, the log itself is in localStorage, so clearing it loses the whole log at once (the old,
// known limit); it is run only to show that.
const { H, FILE, which, wait, ok, note, done, stored } = require('./phone.js');
(async () => {
  const P = await H.open(FILE, { clock: '2026-12-08T10:00:00', check: false });
  const { browser, ctx } = P;
  let page = P.page;
  const menu = pg => pg.evaluate(() => (document.getElementById('saveState').getAttribute('aria-label') || '').replace(/^Menu\. /, ''));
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
  await page.evaluate(() => { const L = window.__ironlog; localStorage.setItem(L.KEY + '.installLater', '1'); localStorage.setItem(L.KEY + '.tipWake', '1'); L.act(() => { L.state.settings.onboarded = true; L.state.settings.lastExport = '2026-12-07'; }); L.ui.tab = 'today'; L.render(); });
  await wait(300);
  // `twice` as a second argument: a first workout of twelve sets (more writes on the phone), then two workouts after
  // the clearing, the app reopened after each, to show the loss is not the first visit's alone.
  const TWICE = process.argv[3] === 'twice';
  await workout(page, TWICE ? 12 : 6);
  ok((await page.evaluate(() => window.__ironlog.state.sessions.length)) === 1, `(setup) a workout of ${TWICE ? 'twelve' : 'six'} sets is finished and in History`);
  if (await page.evaluate(() => !!window.__ironlog.logKept)) note('the newest write on the phone is number', await page.evaluate(() => window.__ironlog.logKept.n));
  await page.close();
  // localStorage cleared, IndexedDB kept.
  const B = await ctx.newPage();
  await B.goto('file://' + require('path').join(__dirname, 'blank.html'));
  note('cleared localStorage keys:', await B.evaluate(() => { const n = localStorage.length; localStorage.clear(); return n; }), '; databases kept:', JSON.stringify(await B.evaluate(async () => (await indexedDB.databases()).map(d => d.name).sort())));
  await B.close();
  let T = await H.tab(P, FILE);
  page = T.page;
  await wait(700);
  const n1 = await page.evaluate(() => window.__ironlog.state.sessions.length);
  note('opened again: sessions in History:', n1);
  if (n1 !== 1) {
    note('this build kept the log in localStorage: the whole log went with it (the limit before 2.85)');
    return done(browser);
  }
  await page.evaluate(() => { const L = window.__ironlog; localStorage.setItem(L.KEY + '.installLater', '1'); localStorage.setItem(L.KEY + '.tipWake', '1'); if (L.ui.modal) L.ACT.mClose(); });
  await workout(page, 2);
  const m = await menu(page);
  ok((await page.evaluate(() => window.__ironlog.state.sessions.length)) === 2 && m !== 'Not saving: back up to a file', '(setup) a second workout is finished; the menu does not say Not saving', { menu: m });
  await wait(800);
  await page.close();
  T = await H.tab(P, FILE);
  page = T.page;
  await wait(700);
  const n2 = await page.evaluate(() => window.__ironlog.state.sessions.length);
  ok(n2 === 2, 'reopened: the workout logged after is in History', { sessions: n2 });
  if (TWICE) {
    // The day after: another workout, the menu read, the app reopened.
    await page.evaluate(() => { const L = window.__ironlog; if (L.ui.modal) L.ACT.mClose(); });
    const before3 = n2;
    await workout(page, 2);
    const m3 = await menu(page);
    const had3 = await page.evaluate(() => window.__ironlog.state.sessions.length);
    note('a third workout is finished: sessions in History', had3, '; the menu says', JSON.stringify(m3), '; the newest write on the phone is number', await page.evaluate(() => (window.__ironlog.logKept ? window.__ironlog.logKept.n : null)));
    await wait(800);
    await page.close();
    T = await H.tab(P, FILE);
    page = T.page;
    await wait(700);
    const n3 = await page.evaluate(() => window.__ironlog.state.sessions.length);
    ok(n3 === before3 + 1, 'reopened again: the third workout is in History too', { sessions: n3, hadBeforeReopen: had3 });
  }
  await done(browser);
})().catch(e => {
  console.log('FAIL script error', e);
  process.exit(1);
});
