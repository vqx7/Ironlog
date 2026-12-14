// REV49-4 (in part the build chat's NEW-301): the log's database fails to open for one visit, or never answers (a browser fault, made here
// by an init script: indexedDB.open of the log's database throws, or returns a request that never fires).
//   node db-noopen.js stack|before fail     the open fails: what log does the app start from, and does it say so?
//   node db-noopen.js stack|before hang     the open never answers: does the page say so, and does the next visit open?
// The lifter: three sessions on 2.83; the phone updates (stack only); a workout done since.
const { H, FILE, FILES, which, wait, ok, note, done } = require('./phone.js');
const OLD = FILES.before;
const mode = process.argv[3] === 'hang' ? 'hang' : 'fail';
// `fail-late`: the same failed open more than a week after the update, once the old one-text save is let go.
const LATE = process.argv[3] === 'fail-late';
const sess = (id, date) => ({ id, date, dayIdx: 0, dayId: null, dayName: 'Session', routineId: '', notes: '', free: true, ex: [{ exId: 'bench', note: '', rr: null, sets: [{ w: 60, r: 8, rir: 2, warm: false, drop: false, done: true }] }] });
(async () => {
  const setup = async ctx => {
    await ctx.addInitScript(() => {
      const open = IDBFactory.prototype.open;
      IDBFactory.prototype.open = function (name, v) {
        const how = localStorage.getItem('rev49.logdb');
        if (how && /-log$/.test(String(name))) {
          if (how === 'fail') throw new DOMException('The database could not be opened.', 'UnknownError');
          // A request that never fires: neither success nor error.
          return { set onsuccess(f) {}, set onerror(f) {}, set onupgradeneeded(f) {}, set onblocked(f) {} };
        }
        return v === undefined ? open.call(this, name) : open.call(this, name, v);
      };
    });
  };
  const P = await H.open(OLD, { clock: '2026-12-08T10:00:00', check: false, setup });
  const { browser } = P;
  let page = P.page;
  await page.evaluate(([list]) => {
    const L = window.__ironlog;
    localStorage.setItem(L.KEY + '.installLater', '1');
    localStorage.setItem(L.KEY + '.tipWake', '1');
    L.act(() => { L.state.settings.onboarded = true; L.state.settings.lastExport = '2026-12-07'; for (const x of list) L.state.sessions.push(x); });
  }, [[sess('m1', '2026-11-20'), sess('m2', '2026-11-24'), sess('m3', '2026-12-01')]]);
  await wait(400);
  await page.close();
  // The phone updates (stack) and a workout is done on the build under test.
  let T = await H.tab(P, FILE);
  page = T.page;
  await wait(600);
  await page.click('#tabs [data-tab="today"]');
  await wait(200);
  await page.click('#view .hero [data-act="startSession"]:not([data-light])');
  await wait(300);
  if (await page.evaluate(() => !!window.__ironlog.ui.modal)) await page.evaluate(() => window.__ironlog.ACT.mClose());
  await page.fill('#view input[data-f="w"][data-b="0"][data-s="0"]', '100');
  await page.fill('#view input[data-f="r"][data-b="0"][data-s="0"]', '8');
  await page.click('#view [data-act="sDone"][data-b="0"][data-s="0"]');
  await wait(200);
  await page.click('#view [data-act="finish"]');
  await wait(300);
  for (let k = 0; k < 5; k++) {
    const m = await page.evaluate(() => (window.__ironlog.ui.modal ? window.__ironlog.ui.modal.kind : null));
    if (!m) break;
    if (m === 'confirm') await page.click('#modal [data-act="mOk"]');
    else await page.evaluate(() => window.__ironlog.ACT.mClose());
    await wait(250);
  }
  await wait(800);
  ok((await page.evaluate(() => window.__ironlog.state.sessions.length)) === 4, '(setup) four sessions on the phone, the last done on the build under test');
  if (LATE && (await page.evaluate(() => !!(window.__ironlog.logKept && window.__ironlog.logKept.db)))) {
    // Eight days pass since the update (the move's date set back, as in db-gone.js): the old save is let go at the next start.
    await page.evaluate(
      () =>
        new Promise(res => {
          const r = indexedDB.open(window.__ironlog.LOG_DB);
          r.onsuccess = () => {
            const tx = r.result.transaction('meta', 'readwrite');
            tx.objectStore('meta').put(Date.now() - 8 * 864e5, 'movedAt');
            tx.oncomplete = () => {
              r.result.close();
              res();
            };
          };
        })
    );
    await page.reload();
    await wait(700);
    ok((await page.evaluate(() => localStorage.getItem(window.__ironlog.KEY))) === null && (await page.evaluate(() => window.__ironlog.state.sessions.length)) === 4, '(setup) eight days after the update the old one-text save is let go, the four sessions on the phone');
  }
  // The next visit: the log's database does not open.
  await page.evaluate(how => localStorage.setItem('rev49.logdb', how), mode);
  await page.close();
  const N = await P.ctx.newPage();
  const errs = [];
  N.on('pageerror', e => errs.push(e.message));
  await N.route('**/*', r => (r.request().url().startsWith('file:') ? r.continue() : r.abort()));
  await N.goto('file://' + FILE);
  await wait(mode === 'hang' ? 9000 : 2500);
  const seen = await N.evaluate(() => {
    const L = window.__ironlog;
    const view = document.getElementById('view');
    const toast = document.getElementById('toast');
    return {
      started: !!L,
      drawn: !!view && view.innerText.trim().length > 0,
      text: view ? view.innerText.replace(/\s+/g, ' ').trim().slice(0, 120) : '',
      sessions: L ? L.state.sessions.length : null,
      // The first pages a new install sees (Today's Set Up), not the setting a log with none reads as unset.
      firstRun: L ? L.obActive() : null,
      menu: (document.getElementById('saveState') || { getAttribute: () => '' }).getAttribute('aria-label'),
      said: toast && !toast.hidden ? toast.innerText.replace(/\s+/g, ' ').trim() : '',
      log: L ? L.logBuf.slice(-3).map(e => e.a + ': ' + e.m.slice(0, 70)) : null
    };
  });
  note(`the visit with the database ${mode === 'hang' ? 'never answering' : 'failing to open'}:`, JSON.stringify(seen));
  if (mode === 'hang') {
    /* An open that does not answer may still answer (a slow phone): the page waits for it, says so after a few seconds,
       and starts on the log once it answers (tests/repro/slow_open_workout.js). One that never answers leaves that
       line, and nothing is shown or saved that the log in the database does not hold; the next visit opens it. */
    ok(seen.drawn && /Opening your log/.test(seen.text) && /close and reopen the app/.test(seen.text), 'the page says the log is opening, and to close and reopen the app if that stays', seen.text);
    await N.evaluate(() => localStorage.removeItem('rev49.logdb'));
    await N.close();
    const T2 = await H.tab(P, FILE);
    await wait(900);
    const back = await T2.page.evaluate(() => ({ sessions: window.__ironlog.state.sessions.length, firstRun: window.__ironlog.obActive() }));
    note('the visit after, the database opening again:', JSON.stringify(back));
    ok(back.sessions === 4 && !back.firstRun, 'closed and reopened: the four sessions are there', back);
    await done(browser);
    return;
  }
  /* A log in a database that would not open is not read on that visit: the page says so in one line over everything
     and takes no taps (page.ts lostShow), or, on a build that showed an older copy, said so on its menu. Either way it
     is no new phone, and the next visit, the database opening again, has the log. */
  const lost = await N.evaluate(() => { const el = document.getElementById('lost'); return el ? el.innerText.replace(/\s+/g, ' ').trim() : ''; });
  note('the line over the page:', JSON.stringify(lost));
  ok(seen.drawn || !!lost, 'the page shows something');
  ok(seen.sessions === 4 || /could not be (opened|read)|not opened|did not open/i.test(lost + ' ' + seen.said + ' ' + seen.menu), 'and shows the four sessions, or says that it cannot read its log', { sessions: seen.sessions, lost, said: seen.said, menu: seen.menu });
  ok(!seen.firstRun, 'and it does not open on the first-run Set up screen as if the phone were new', { firstRun: seen.firstRun, sessions: seen.sessions });
  await N.evaluate(() => localStorage.removeItem('rev49.logdb'));
  await N.close();
  const T2 = await H.tab(P, FILE);
  await wait(900);
  const back = await T2.page.evaluate(() => ({ sessions: window.__ironlog.state.sessions.length, firstRun: window.__ironlog.obActive() }));
  note('the visit after, the database opening again:', JSON.stringify(back));
  ok(back.sessions === 4 && !back.firstRun, 'the visit after: the four sessions are back', back);
  await done(browser);
})().catch(e => {
  console.log('FAIL script error', e);
  process.exit(1);
});
