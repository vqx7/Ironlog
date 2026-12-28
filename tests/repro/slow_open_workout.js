// RC50-1: a slow open of the log's database is read as "did not open" after 4 s, and what that visit takes from the
// account then wins over what the phone had not yet sent.
//   node tests/repro/slow_open_workout.js <page|-> [fault: ms the open answers late (6000) | fail | hang] [state: later|week1]
// The lifter, signed in, on one iPhone: a workout started and its first set ticked with signal (saved to the account);
// two more sets ticked with no signal (a gym basement); the app is dropped in the background and opened again with
// signal back, and that one time the database answers late (or fails). The app says "Your log did not open: close and
// reopen the app"; the lifter does. Expected: the three sets ticked are in the workout.
const { H, FILE, FILES, which, wait, ok, note, done, synced, cloudOf, dbFault, sess, settle, menuOf, closeSheets } = require('./fault.js');
const FAULT = process.argv[3] || '6000';
const STATE = process.argv[4] || 'later';
const tickedOf = pg => pg.evaluate(() => { const d = window.__ironlog.state.draft; return d ? d.ex[0].sets.map((x, i) => (x.done ? i + 1 : 0)).filter(Boolean) : null; });
(async () => {
  const C = cloudOf();
  const setup = async (ctx, page) => { await C.setup('u1')(ctx, page); };
  // week1: the phone starts on 2.83, its log one text, updates and signs in; later: more than a week after the update.
  const old = STATE === 'week1';
  const P = await H.open(old ? FILES.before : FILE, { clock: '2026-12-08T10:00:00', check: false, setup: async (ctx, page) => { await dbFault(ctx); if (!old) await setup(ctx, page); } });
  const { browser, ctx } = P;
  let page = P.page;
  await page.evaluate(([list]) => {
    const L = window.__ironlog;
    localStorage.setItem(L.KEY + '.installLater', '1');
    localStorage.setItem(L.KEY + '.tipWake', '1');
    L.act(() => { L.state.settings.onboarded = true; L.state.settings.lastExport = '2026-12-07'; for (const x of list) L.state.sessions.push(x); });
    L.ui.tab = 'today'; L.render();
  }, [[sess('m1', '2026-11-20'), sess('m2', '2026-11-24'), sess('m3', '2026-12-01')]]);
  if (old) {
    await wait(700);
    await page.close();
    page = (await H.tab(P, FILE, setup)).page;
    await wait(700);
  }
  ok(await synced(page), '(setup) signed in and synced');
  await settle(page);
  if (old) {
    ok(await page.evaluate(() => !!window.__ironlog.logKept.db && localStorage.getItem(window.__ironlog.KEY) != null), '(setup) updated: the log is in the database, the old save kept beside it');
  } else if (await page.evaluate(() => !!(window.__ironlog.logKept && window.__ironlog.logKept.db))) {
    // Eight days since the log moved into the database: the move's date set back, as tests/repro/db_noopen.js does.
    await page.evaluate(() => new Promise(res => { const r = indexedDB.open(window.__ironlog.LOG_DB); r.onsuccess = () => { const tx = r.result.transaction('meta', 'readwrite'); tx.objectStore('meta').put(Date.now() - 8 * 864e5, 'movedAt'); tx.oncomplete = () => { r.result.close(); res(); }; }; }));
    await page.close();
    page = (await H.tab(P, FILE, setup)).page;
    await wait(700);
    await settle(page);
    ok((await page.evaluate(() => localStorage.getItem(window.__ironlog.KEY))) === null, '(setup) more than a week after the update: no old one-text save on the phone');
  }
  // With signal: the workout started, its first set ticked, saved to the account.
  await page.evaluate(() => { const L = window.__ironlog; if (L.ui.modal) L.ACT.mClose(); L.ui.tab = 'today'; L.render(); });
  await page.click('#tabs [data-tab="today"]'); await wait(200);
  await page.click('#view .hero [data-act="startSession"]:not([data-light])'); await wait(300);
  if (await page.evaluate(() => !!window.__ironlog.ui.modal)) await page.evaluate(() => window.__ironlog.ACT.mClose());
  const tick = async i => {
    await page.fill(`#view input[data-f="w"][data-b="0"][data-s="${i}"]`, '100');
    await page.fill(`#view input[data-f="r"][data-b="0"][data-s="${i}"]`, '8');
    await page.click(`#view [data-act="sDone"][data-b="0"][data-s="${i}"]`);
    await wait(700);
    await closeSheets(page);
  };
  await tick(0);
  await settle(page);
  const acctTicked = () => { const d = C.doc('u1', 'draft'); return d && d.draft ? d.draft.ex[0].sets.filter(x => x.done).length : 0; };
  ok(JSON.stringify(await tickedOf(page)) === '[1]' && acctTicked() === 1, '(setup) the workout is open with set 1 ticked, on the phone and in the account', { phone: await tickedOf(page), account: acctTicked() });
  // No signal: sets 2 and 3 ticked.
  C.off = true; await ctx.setOffline(true);
  await tick(1); await tick(2);
  await wait(1500);
  ok(JSON.stringify(await tickedOf(page)) === '[1,2,3]' && acctTicked() === 1, '(setup) sets 2 and 3 ticked with no signal: three on the phone, one in the account', { phone: await tickedOf(page), account: acctTicked(), menu: await menuOf(page) });
  note('the menu with no signal says', JSON.stringify(await menuOf(page)));
  // The app is dropped in the background. Signal comes back. The next open of the database is slow (or fails).
  await page.evaluate(how => localStorage.setItem('rc50.logdb', how), FAULT);
  await page.close();
  C.off = false; await ctx.setOffline(false);
  const t0 = Date.now();
  page = (await H.tab(P, FILE, setup)).page;
  await page.waitForFunction(() => !!window.__ironlog, null, { timeout: 20000 }).catch(() => {});
  const started = await page.evaluate(() => !!window.__ironlog);
  note(`the visit with the database ${/^\d+$/.test(FAULT) ? 'answering ' + FAULT + ' ms late' : FAULT === 'fail' ? 'failing to open' : 'never answering'}: the app ${started ? 'started after ' + (Date.now() - t0) + ' ms' : 'never started'}`);
  if (started) {
    await wait(800);
    note('as it opens:', JSON.stringify({ menu: await menuOf(page), ticked: await tickedOf(page), sessions: await page.evaluate(() => window.__ironlog.state.sessions.length), db: await page.evaluate(() => !!(window.__ironlog.logKept && window.__ironlog.logKept.db)) }));
    await settle(page);
    await wait(/^\d+$/.test(FAULT) ? Math.max(0, Number(FAULT) - 4000) + 500 : 0);
    note('once it has reached the account:', JSON.stringify({ menu: await menuOf(page), ticked: await tickedOf(page), sessions: await page.evaluate(() => window.__ironlog.state.sessions.length), openAnsweredLate: await page.evaluate(() => !!window.__rc50OpenAnswered), log: await page.evaluate(() => window.__ironlog.logBuf.slice(-3).map(e => e.a + ': ' + e.m.slice(0, 60))) }));
  }
  // Closed and reopened, as the app says; the database opens as usual.
  await page.evaluate(() => localStorage.removeItem('rc50.logdb')).catch(() => {});
  await page.close();
  page = (await H.tab(P, FILE, setup)).page;
  await wait(900);
  const first = await tickedOf(page);
  const said = await page.evaluate(() => { const t = document.getElementById('toast'); return t && !t.hidden ? t.innerText.replace(/\s+/g, ' ').trim() : ''; });
  note('reopened:', JSON.stringify({ ticked: first, said, menu: await menuOf(page), sessions: await page.evaluate(() => window.__ironlog.state.sessions.length) }));
  ok(JSON.stringify(first) === '[1,2,3]', 'reopened: the workout holds the three sets ticked', first);
  await settle(page);
  const after = await tickedOf(page);
  const inHistory = await page.evaluate(() => window.__ironlog.state.sessions.filter(s => !/^m\d$/.test(s.id)).map(s => s.ex.map(b => b.sets.filter(x => x.done !== false).length)));
  ok(JSON.stringify(after) === '[1,2,3]', 'and after the sync it still does', { ticked: after, otherSessions: inHistory });
  ok(acctTicked() === 3, 'and the account holds the three sets', { account: acctTicked() });
  await done(browser);
})().catch(e => {
  console.log('FAIL script error', e);
  process.exit(1);
});
