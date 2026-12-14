// RC50-2: more than a week after the update (the old one-text save let go), no account (or no signal): at one start
// the log's database does not open (or answers late). The app opens on an empty log with a starter routine of its own
// and says "Your log did not open: close and reopen the app". Anything saved in that visit is joined in at the next
// start as an older build's save, against nothing: what does that do to the lifter's routine and settings?
//   node tests/repro/away_empty_start.js <page|-> [fault: fail | ms late | hang] [act: workout | setting | none]
// The lifter: three sessions, a routine of their own in use ("My Split"), then the faulty start, in which they start
// the workout the card offers and tick a set (workout), or change one setting (setting), or do nothing (none); then
// close and reopen. Expected: the routine in use is still My Split, and the log holds everything from both visits.
const { H, FILE, which, wait, ok, note, done, dbFault, sess, menuOf, closeSheets } = require('./fault.js');
const FAULT = process.argv[3] || 'fail';
const ACT = process.argv[4] || 'workout';
(async () => {
  const P = await H.open(FILE, { clock: '2026-12-08T10:00:00', check: false, setup: async ctx => { await dbFault(ctx); } });
  const { browser } = P;
  let page = P.page;
  await page.evaluate(([list]) => {
    const L = window.__ironlog;
    localStorage.setItem(L.KEY + '.installLater', '1');
    localStorage.setItem(L.KEY + '.tipWake', '1');
    localStorage.setItem(L.KEY + '.obAcct', '1');
    L.act(() => {
      const S = L.state;
      S.settings.onboarded = true; S.settings.lastExport = '2026-12-07'; S.settings.unit = 'kg'; S.settings.userName = 'V';
      for (const x of list) S.sessions.push(x);
      // The lifter's own routine, in use: the starter's days under another name.
      const r = S.routines[0];
      r.name = 'My Split';
    });
    L.ui.tab = 'today'; L.render();
  }, [[sess('m1', '2026-11-20'), sess('m2', '2026-11-24'), sess('m3', '2026-12-01')]]);
  await wait(600);
  const hasDb = await page.evaluate(() => !!(window.__ironlog.logKept && window.__ironlog.logKept.db));
  if (hasDb) {
    await page.evaluate(() => new Promise(res => { const r = indexedDB.open(window.__ironlog.LOG_DB); r.onsuccess = () => { const tx = r.result.transaction('meta', 'readwrite'); tx.objectStore('meta').put(Date.now() - 8 * 864e5, 'movedAt'); tx.oncomplete = () => { r.result.close(); res(); }; }; }));
    await page.reload(); await wait(700);
  }
  const before = await page.evaluate(() => { const S = window.__ironlog.state; return { routines: S.routines.map(r => r.name), active: (S.routines.find(r => r.id === S.activeRoutineId) || {}).name, unit: S.settings.unit, userName: S.settings.userName, onboarded: S.settings.onboarded, sessions: S.sessions.length, draft: !!S.draft, oldSave: localStorage.getItem(window.__ironlog.KEY) != null }; });
  ok(before.active === 'My Split' && before.sessions === 3 && (!hasDb || !before.oldSave), '(setup) three sessions, My Split in use, kg; the old one-text save let go', before);
  await page.evaluate(how => localStorage.setItem('rc50.logdb', how), FAULT);
  await page.close();
  // The faulty start.
  page = (await H.tab(P, FILE)).page;
  await page.waitForFunction(() => !!window.__ironlog || !!document.getElementById('lost'), null, { timeout: 20000 }).catch(() => {});
  await wait(900);
  // A build that stops where its log cannot be reached shows one line over the page and starts no app (page.ts lostShow).
  const lostText = await page.evaluate(() => { const el = document.getElementById('lost'); return el ? el.innerText.replace(/\s+/g, ' ').trim() : ''; });
  const started = await page.evaluate(() => !!window.__ironlog);
  const seen = !started ? { started } : await page.evaluate(() => { const L = window.__ironlog; const S = L.state; const t = document.getElementById('toast'); return { sessions: S.sessions.length, active: (S.routines.find(r => r.id === S.activeRoutineId) || {}).name, unit: S.settings.unit, firstRun: L.obActive(), said: t && !t.hidden ? t.innerText.replace(/\s+/g, ' ').trim() : '', screen: document.getElementById('view').innerText.replace(/\s+/g, ' ').trim().slice(0, 150) }; });
  const said = started ? await menuOf(page) : lostText;
  note('the faulty start shows:', JSON.stringify({ ...seen, menu: said }));
  // From 2.85's recheck: a visit whose log did not open shows an older copy, keeps nothing and syncs nothing, and says so.
  if (FAULT === 'fail') ok(/did not open/.test(said), 'the faulty visit says the log did not open, for as long as it lasts', said);
  if (!started) note('the faulty visit starts no app: nothing can be tapped there');
  else if (ACT === 'workout') {
    await page.click('#tabs [data-tab="today"]'); await wait(200);
    await page.click('#view .hero [data-act="startSession"]:not([data-light])'); await wait(400);
    await closeSheets(page);
    await page.fill('#view input[data-f="w"][data-b="0"][data-s="0"]', '100');
    await page.fill('#view input[data-f="r"][data-b="0"][data-s="0"]', '8');
    await page.click('#view [data-act="sDone"][data-b="0"][data-s="0"]');
    await wait(700);
    await closeSheets(page);
    note('the lifter starts the workout offered and ticks a set:', JSON.stringify(await page.evaluate(() => { const d = window.__ironlog.state.draft; return d ? { day: d.dayName, ticked: d.ex[0].sets.filter(x => x.done).length } : null; })));
  } else if (ACT === 'setting') {
    // One setting changed by its own control: the rest timer's sound, in Settings.
    await page.evaluate(() => { const L = window.__ironlog; L.act(() => { L.state.settings.timerSound = !L.state.settings.timerSound; }); });
    await wait(600);
    note('the lifter changes one setting (the timer sound)');
  }
  await wait(800);
  if (started) note('saved under the old key in that visit:', JSON.stringify(await page.evaluate(() => { const t = localStorage.getItem(window.__ironlog.KEY); return t == null ? null : t.length + ' characters'; })));
  await page.evaluate(() => localStorage.removeItem('rc50.logdb'));
  await page.close();
  // Closed and reopened.
  page = (await H.tab(P, FILE)).page;
  await wait(1200);
  const after = await page.evaluate(() => { const S = window.__ironlog.state; const t = document.getElementById('toast'); return { routines: S.routines.map(r => r.name), active: (S.routines.find(r => r.id === S.activeRoutineId) || {}).name, unit: S.settings.unit, userName: S.settings.userName, onboarded: S.settings.onboarded, sessions: S.sessions.length, draft: S.draft ? { day: S.draft.dayName, routine: (S.routines.find(r => r.id === S.draft.routineId) || {}).name, ticked: S.draft.ex[0].sets.filter(x => x.done).length } : null, said: t && !t.hidden ? t.innerText.replace(/\s+/g, ' ').trim() : '' }; });
  note('reopened:', JSON.stringify(after));
  ok(after.sessions === 3, 'reopened: the three sessions are there', after.sessions);
  ok(after.active === 'My Split', 'the routine in use is still My Split', { active: after.active, routines: after.routines });
  ok(after.routines.length === 1, 'and Plan holds the one routine the lifter has', after.routines);
  ok(after.unit === 'kg' && after.userName === 'V' && after.onboarded === true, 'the settings are the lifter\'s (kg, the name, set up done)', { unit: after.unit, userName: after.userName, onboarded: after.onboarded });
  // A slow open waits for the log, so its visit is a normal one and keeps what it did; a visit whose log did not open keeps
  // nothing, as it said: its set is not joined over the log.
  if (ACT === 'workout' && FAULT !== 'fail') ok(!!after.draft && after.draft.ticked === 1, 'and the set ticked in that visit is kept', after.draft);
  if (ACT === 'workout' && FAULT === 'fail') ok(!after.draft, 'and the workout the visit that did not open showed is not joined over the log', after.draft);
  await done(browser);
})().catch(e => {
  console.log('FAIL script error', e);
  process.exit(1);
});
