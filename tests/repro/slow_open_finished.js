// RC50-1, the workout finished with no signal: a workout started and its first set ticked with signal (saved to the
// account); two more sets ticked and the workout finished with no signal; the app is dropped in the background and
// opened again with signal back, and that one time the log's database answers late (or fails). The app says "Your log
// did not open: close and reopen the app"; the lifter does. Expected: the session is in History with its three sets
// and no workout is open. Then, where one is open, the lifter finishes it: History's session should still hold three.
//   node tests/repro/slow_open_finished.js <page|-> [fault: ms the open answers late (6000) | fail | hang] [state: later|week1]
const { H, FILE, FILES, which, wait, ok, note, done, synced, cloudOf, dbFault, sess, settle, menuOf, closeSheets } = require('./fault.js');
const FAULT = process.argv[3] || '6000';
const STATE = process.argv[4] || 'later';
const tickedOf = pg => pg.evaluate(() => { const d = window.__ironlog.state.draft; return d ? d.ex[0].sets.map((x, i) => (x.done ? i + 1 : 0)).filter(Boolean) : null; });
(async () => {
  const C = cloudOf();
  const setup = async (ctx, page) => { await C.setup('u1')(ctx, page); };
  // week1: the phone starts on 2.83 (the live build) and updates; later: more than a week after the update.
  const P = await H.open(STATE === 'week1' ? FILES.before : FILE, { clock: '2026-12-08T10:00:00', check: false, setup: async (ctx, page) => { await dbFault(ctx); await setup(ctx, page); } });
  const { browser, ctx } = P;
  let page = P.page;
  await page.evaluate(([list]) => {
    const L = window.__ironlog;
    localStorage.setItem(L.KEY + '.installLater', '1');
    localStorage.setItem(L.KEY + '.tipWake', '1');
    L.act(() => { L.state.settings.onboarded = true; L.state.settings.lastExport = '2026-12-07'; for (const x of list) L.state.sessions.push(x); });
    L.ui.tab = 'today'; L.render();
  }, [[sess('m1', '2026-11-20'), sess('m2', '2026-11-24'), sess('m3', '2026-12-01')]]);
  ok(await synced(page), '(setup) signed in and synced');
  await settle(page);
  if (STATE === 'week1') {
    await page.close();
    page = (await H.tab(P, FILE, setup)).page;
    await wait(700);
    await settle(page);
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
  await wait(800);
  await page.click('#view [data-act="finish"]'); await wait(400);
  await closeSheets(page);
  await wait(1200);
  const setsOf = pg => pg.evaluate(() => window.__ironlog.state.sessions.filter(s => !/^m\d$/.test(s.id)).map(s => s.ex.reduce((a, b) => a + b.sets.filter(x => x.done !== false).length, 0)));
  ok((await tickedOf(page)) === null && JSON.stringify(await setsOf(page)) === '[3]' && acctTicked() === 1, '(setup) finished with no signal: the session is in History with three sets; the account still holds the workout open with one', { open: await tickedOf(page), history: await setsOf(page), account: acctTicked(), menu: await menuOf(page) });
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
  note('reopened:', JSON.stringify({ open: first, history: await setsOf(page), said, menu: await menuOf(page) }));
  ok(JSON.stringify(await setsOf(page)) === '[3]', 'reopened: the session is in History with its three sets', await setsOf(page));
  ok(first === null, 'and no workout is open', first);
  await settle(page);
  const open2 = await tickedOf(page);
  ok(JSON.stringify(await setsOf(page)) === '[3]' && open2 === null, 'after the sync: the session with three sets, no workout open', { open: open2, history: await setsOf(page) });
  if (open2) {
    // The lifter finishes the workout that is open again (Today's card offers it).
    await page.evaluate(() => { const L = window.__ironlog; if (L.ui.modal) L.ACT.mClose(); L.ui.tab = 'today'; L.render(); });
    await wait(300);
    await page.click('#view [data-act="finish"]').catch(() => {});
    await wait(400);
    await closeSheets(page);
    await wait(1500);
    const hist = await setsOf(page);
    note('the lifter finishes the workout that came back open:', JSON.stringify({ open: await tickedOf(page), history: hist }));
    ok(hist.length === 1 && hist[0] === 3, 'History\'s session still holds the three sets logged', hist);
  }
  await done(browser);
})().catch(e => {
  console.log('FAIL script error', e);
  process.exit(1);
});
