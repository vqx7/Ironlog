// REV49-1, with an account: the same taps as refused-then-named.js on a phone signed in. The finished workout reaches
// the account from the open app; the phone's notes are then written saying the account's copy is the phone's, while
// the phone does not hold the session; opened again, the phone reads the session as deleted here and takes it out of
// the account.
const { H, FILE, which, wait, ok, note, done, stored, cloudOf, synced } = require('./phone.js');
(async () => {
  const C = cloudOf();
  const P = await H.open(FILE, { clock: '2026-12-08T10:00:00', check: false, setup: C.setup('u1') });
  const { page, browser, ctx } = P;
  const menu = () =>
    page.evaluate(() => {
      const el = document.getElementById('saveState');
      return (el.getAttribute('aria-label') || '').replace(/^Menu\. /, '');
    });
  await page.evaluate(() => {
    const L = window.__ironlog;
    localStorage.setItem(L.KEY + '.installLater', '1');
    localStorage.setItem(L.KEY + '.tipWake', '1');
    L.act(() => {
      L.state.settings.onboarded = true;
    });
    L.ui.tab = 'today';
    L.render();
    window.__full = false;
    const set = Storage.prototype.setItem;
    Storage.prototype.setItem = function (k, v) {
      if (window.__full && /^ironlog\.v1(\.wal)?$/.test(k)) {
        const e = new Error('The quota has been exceeded.');
        e.name = 'QuotaExceededError';
        e.code = 22;
        throw e;
      }
      return set.call(this, k, v);
    };
    const put = IDBObjectStore.prototype.put;
    IDBObjectStore.prototype.put = function (v, k) {
      if (window.__full && /-log$/.test(this.transaction.db.name)) throw new DOMException('The quota has been exceeded.', 'QuotaExceededError');
      return put.call(this, v, k);
    };
  });
  ok(await synced(page), '(setup) the phone is signed in and synced');
  await page.click('#view .hero [data-act="startSession"]:not([data-light])');
  await wait(300);
  if (await page.evaluate(() => !!window.__ironlog.ui.modal)) await page.evaluate(() => window.__ironlog.ACT.mClose());
  for (const s of [0, 1]) {
    await page.fill(`#view input[data-f="w"][data-b="0"][data-s="${s}"]`, '100');
    await page.fill(`#view input[data-f="r"][data-b="0"][data-s="${s}"]`, '8');
    await page.click(`#view [data-act="sDone"][data-b="0"][data-s="${s}"]`);
    await wait(200);
  }
  const wid = await page.evaluate(() => window.__ironlog.state.draft.id);
  await wait(2500);
  ok(await synced(page), '(setup) the workout open is saved to the account');

  await page.evaluate(() => {
    window.__full = true;
  });
  await page.click('#view [data-act="finish"]');
  await wait(300);
  for (let k = 0; k < 5; k++) {
    const m = await page.evaluate(() => (window.__ironlog.ui.modal ? window.__ironlog.ui.modal.kind : null));
    if (!m) break;
    if (m === 'confirm') await page.click('#modal [data-act="mOk"]');
    else await page.evaluate(() => window.__ironlog.ACT.mClose());
    await wait(250);
  }
  await wait(3000);
  ok(C.sessionsIn('u1').some(x => x.id === wid), '(setup) the finished workout reached the account from the open app, the phone refusing its own save', { menu: await menu(), account: C.sessionsIn('u1').map(x => x.id) });

  await page.evaluate(() => {
    window.__full = false;
  });
  await page.click('#tabs [data-tab="settings"]');
  await wait(200);
  await page.evaluate(() => document.querySelectorAll('#view details').forEach(d => (d.open = true)));
  await wait(150);
  await page.selectOption('#view select[data-bind="theme"]', 'light');
  await wait(3500);
  const st = await stored(page);
  const notes = await page.evaluate(() => {
    const L = window.__ironlog;
    const t = localStorage.getItem(L.KEY + '.notes') || localStorage.getItem(L.KEY + '.sync') || 'null';
    const m = JSON.parse(t);
    return m && m.meta ? Object.keys(m.meta).sort() : null;
  });
  note('after the setting: menu', JSON.stringify(await menu()), '; stored sessions', st.sessions.length, '; the notes on the phone name the documents', JSON.stringify(notes), '; account sessions', C.sessionsIn('u1').length);
  ok(st.sessions.some(x => x.id === wid), 'the finished workout is on the phone once the menu says saved', { menu: await menu(), stored: st.sessions.map(x => x.id) });

  // The app ended with no hide, then opened again, signed in as before.
  /* What a crashed page writes is nothing: its writes are refused from here, then it goes, so its hide handlers write
     nothing either (Chromium's Page.crash did this; WebKit has no such call). */
  await page.evaluate(() => {
    const no = () => { throw new DOMException('the page has ended', 'QuotaExceededError'); };
    Storage.prototype.setItem = no; Storage.prototype.removeItem = no;
    IDBObjectStore.prototype.put = no; IDBObjectStore.prototype.delete = no; IDBObjectStore.prototype.add = no;
  });
  await page.close();
  await wait(500);
  const N = await H.tab(P, FILE, C.setup('u1'));
  await wait(500);
  ok(await synced(N.page), '(setup) opened again, the phone syncs with its account');
  await N.page.evaluate(() => window.__ironlog.flush());
  await wait(2500);
  const back = await N.page.evaluate(id => {
    const L = window.__ironlog;
    return { inHistory: L.state.sessions.some(x => x.id === id), sessions: L.state.sessions.length, cloud: L.cloudState().status };
  }, wid);
  ok(back.inHistory, 'opened again: the finished workout is in History on the phone', back);
  ok(C.sessionsIn('u1').some(x => x.id === wid), 'and still in the account', { account: C.sessionsIn('u1').map(x => x.id), docs: C.ids('u1') });
  await done(browser);
})().catch(e => {
  console.log('FAIL script error', e);
  process.exit(1);
});
