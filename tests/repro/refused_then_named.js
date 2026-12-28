// REV49-1: a save the phone refuses, then a change that names its documents: the menu stops saying "Not saving" while
// the refused documents are still not on the phone.
// The lifter: a workout with two sets done; the phone has no room at the moment Finish is tapped (the save is
// refused, as tests/storage-sync.js S-3 makes a full phone refuse it); room comes back; the next tap is a setting
// (Settings > Appearance > Theme). The rule the suite holds (S-3): "once a save succeeds, every change made meanwhile
// is saved", and the menu says Not saving until then.
// Then the app is ended with no hide (a crash, or the system ending it) and opened again.
const { H, FILE, which, wait, ok, note, done, stored } = require('./phone.js');
(async () => {
  const P = await H.open(FILE, { clock: '2026-12-08T10:00:00', check: false });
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
    // The phone's storage, refusing the log's writes while window.__full is set (tests/storage-sync.js STORAGE_WATCH).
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
  await wait(300);
  // The routine's first day, started from Today's card, and two sets ticked, by taps.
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
  ok((await stored(page)).draft.ex[0].sets.filter(x => x.done).length === 2, '(setup) a workout with two sets done is on the phone');

  // The phone refuses the save as Finish is tapped.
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
  const inMem = await page.evaluate(id => window.__ironlog.state.sessions.some(x => x.id === id) && !window.__ironlog.state.draft, wid);
  ok(inMem, '(setup) the workout is finished in the open app: a session in History, no workout open');
  const m1 = await menu();
  ok(m1 === 'Not saving: back up to a file', 'the save the phone refused is said: "Not saving: back up to a file"', m1);

  // Room comes back, and the lifter changes a setting: Settings > Appearance > Theme.
  await page.evaluate(() => {
    window.__full = false;
  });
  if (process.argv[3] === 'workout') {
    // The other next tap (argument `workout`): the next workout started from Today's card, and a set ticked.
    await page.click('#tabs [data-tab="today"]');
    await wait(200);
    await page.click('#view .hero [data-act="startSession"]:not([data-light])');
    await wait(300);
    if (await page.evaluate(() => !!window.__ironlog.ui.modal)) await page.evaluate(() => window.__ironlog.ACT.mClose());
    await page.fill('#view input[data-f="w"][data-b="0"][data-s="0"]', '100');
    await page.fill('#view input[data-f="r"][data-b="0"][data-s="0"]', '8');
    await page.click('#view [data-act="sDone"][data-b="0"][data-s="0"]');
    await wait(400);
  } else {
    await page.click('#tabs [data-tab="settings"]');
    await wait(200);
    await page.evaluate(() => document.querySelectorAll('#view details').forEach(d => (d.open = true)));
    await wait(150);
    await page.selectOption('#view select[data-bind="theme"]', 'light');
    await wait(400);
  }
  const m2 = await menu();
  const st2 = await stored(page);
  const on2 = !!st2 && st2.sessions.some(x => x.id === wid);
  note('after the next tap: the menu says', JSON.stringify(m2), '; stored theme', st2 && st2.settings.theme, '; stored sessions', st2 ? st2.sessions.length : null, '; stored workout open', !!(st2 && st2.draft));
  ok(m2 !== 'Not saving: back up to a file', '(setup) the menu no longer says Not saving once a save went through', m2);
  ok(on2, 'S-3\'s rule: once a save succeeds, every change made meanwhile is saved: the finished workout is on the phone', {
    menu: m2,
    storedSessions: st2 ? st2.sessions.map(x => x.id) : null,
    storedDraft: st2 && st2.draft ? st2.draft.id : null
  });

  if (process.argv[3] === 'hide') {
    // The other ending (argument `hide`): the lifter leaves the app, the phone taking writes again, before it is ended.
    await page.evaluate(() => {
      Object.defineProperty(document, 'visibilityState', { value: 'hidden', configurable: true });
      document.dispatchEvent(new Event('visibilitychange'));
    });
    await wait(500);
    const st3 = await stored(page);
    note('after the page is hidden with room on the phone: stored sessions', st3.sessions.length);
  }
  if (process.argv[3] === 'hidefull') {
    // A third ending (argument `hidefull`): the phone has no room again as the lifter leaves the app (the one save that
    // went through was a small one); the page is hidden, which is when the stack writes the whole log once more.
    await page.evaluate(() => {
      window.__full = true;
      Object.defineProperty(document, 'visibilityState', { value: 'hidden', configurable: true });
      document.dispatchEvent(new Event('visibilitychange'));
      window.dispatchEvent(new Event('pagehide'));
    });
    await wait(500);
    const st3 = await stored(page);
    const m3 = await menu();
    note('after the page is hidden with no room on the phone: stored sessions', st3.sessions.length, '; the menu says', JSON.stringify(m3));
    ok(st3.sessions.some(x => x.id === wid) || m3 === 'Not saving: back up to a file', 'hidden with no room: the finished workout is on the phone, or the menu says Not saving again', { menu: m3, storedSessions: st3.sessions.length });
  }
  // The app ended with no hide (the page crashes; nothing runs), then opened again.
  await wait(1200);
  /* What a crashed page writes is nothing: its writes are refused from here, then it goes, so its hide handlers write
     nothing either (Chromium's Page.crash did this; WebKit has no such call). */
  await page.evaluate(() => {
    const no = () => { throw new DOMException('the page has ended', 'QuotaExceededError'); };
    Storage.prototype.setItem = no; Storage.prototype.removeItem = no;
    IDBObjectStore.prototype.put = no; IDBObjectStore.prototype.delete = no; IDBObjectStore.prototype.add = no;
  });
  await page.close();
  await wait(500);
  const N = await H.tab(P, FILE);
  await wait(600);
  const back = await N.page.evaluate(id => {
    const L = window.__ironlog;
    return { inHistory: L.state.sessions.some(x => x.id === id), open: L.state.draft ? L.state.draft.id : null, theme: L.state.settings.theme, sessions: L.state.sessions.length };
  }, wid);
  ok(back.inHistory, (process.argv[3] === 'hidefull' ? 'opened again after that hide' : 'opened again after the app was ended without a hide') + ': the finished workout is in History', back);
  await done(browser);
})().catch(e => {
  console.log('FAIL script error', e);
  process.exit(1);
});
