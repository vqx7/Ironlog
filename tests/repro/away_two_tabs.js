// RC50-2 in two tabs: the app open in one tab (its log in the database), and opened in a second tab whose open of the
// database fails (or answers late). The second tab shows an empty log with a starter routine and "Your log did not
// open"; a change saved there is heard by the first tab at once as an older build's save.
//   node tests/repro/away_two_tabs.js <page|-> [fault: fail | ms late]
// No account. More than a week after the update (no old one-text save). Expected: the first tab keeps the lifter's
// routine in use, whatever is tapped in the second.
const { H, FILE, which, wait, ok, note, done, dbFault, sess, menuOf } = require('./fault.js');
const FAULT = process.argv[3] || 'fail';
(async () => {
  const P = await H.open(FILE, { clock: '2026-12-08T10:00:00', check: false, setup: async ctx => { await dbFault(ctx); } });
  const { browser } = P;
  let A = P.page;
  await A.evaluate(([list]) => {
    const L = window.__ironlog;
    localStorage.setItem(L.KEY + '.installLater', '1'); localStorage.setItem(L.KEY + '.tipWake', '1'); localStorage.setItem(L.KEY + '.obAcct', '1');
    L.act(() => { const S = L.state; S.settings.onboarded = true; S.settings.lastExport = '2026-12-07'; S.settings.unit = 'kg'; for (const x of list) S.sessions.push(x); S.routines[0].name = 'My Split'; });
    L.ui.tab = 'today'; L.render();
  }, [[sess('m1', '2026-11-20'), sess('m2', '2026-11-24'), sess('m3', '2026-12-01')]]);
  await wait(600);
  await A.evaluate(() => new Promise(res => { const r = indexedDB.open(window.__ironlog.LOG_DB); r.onsuccess = () => { const tx = r.result.transaction('meta', 'readwrite'); tx.objectStore('meta').put(Date.now() - 8 * 864e5, 'movedAt'); tx.oncomplete = () => { r.result.close(); res(); }; }; }));
  await A.reload(); await wait(700);
  const view = pg => pg.evaluate(() => { const S = window.__ironlog.state; return { routines: S.routines.map(r => r.name), active: (S.routines.find(r => r.id === S.activeRoutineId) || {}).name, sessions: S.sessions.length, unit: S.settings.unit }; });
  const before = await view(A);
  ok(before.active === 'My Split' && before.sessions === 3 && (await A.evaluate(() => localStorage.getItem(window.__ironlog.KEY))) === null, '(setup) the first tab: three sessions, My Split in use; no old one-text save', before);
  // The second tab: its open of the database fails.
  await A.evaluate(how => localStorage.setItem('rc50.logdb', how), FAULT);
  const B = (await H.tab(P, FILE)).page;
  await B.waitForFunction(() => !!window.__ironlog || !!document.getElementById('lost'), null, { timeout: 20000 }).catch(() => {});
  await wait(900);
  await A.evaluate(() => localStorage.removeItem('rc50.logdb'));
  // A build that stops where its log cannot be reached shows one line over the second tab and starts no app there.
  const startedB = await B.evaluate(() => !!window.__ironlog);
  if (!startedB) {
    const lostB = await B.evaluate(() => { const el = document.getElementById('lost'); return el ? el.innerText.replace(/\s+/g, ' ').trim() : ''; });
    note('the second tab shows only:', JSON.stringify(lostB));
    if (FAULT === 'fail') ok(/did not open/.test(lostB), 'the second tab says its log did not open, and nothing can be tapped there', lostB);
  } else {
    note('the second tab shows:', JSON.stringify({ ...(await view(B)), menu: await menuOf(B) }));
    // One setting changed in the second tab.
    await B.evaluate(() => { const L = window.__ironlog; L.act(() => { L.state.settings.timerSound = !L.state.settings.timerSound; }); });
  }
  await wait(900);
  const after = await view(A);
  const said = await A.evaluate(() => { const t = document.getElementById('toast'); return t && !t.hidden ? t.innerText.replace(/\s+/g, ' ').trim() : ''; });
  note('the first tab, after a setting was changed in the second:', JSON.stringify({ ...after, said }));
  ok(after.active === 'My Split', 'the first tab still has My Split in use', after);
  ok(after.routines.length === 1, 'and its one routine', after.routines);
  ok(after.sessions === 3 && after.unit === 'kg', 'and its sessions and unit', after);
  await A.reload(); await wait(800);
  const re = await view(A);
  ok(re.active === 'My Split' && re.routines.length === 1, 'after a reload of the first tab: My Split in use, one routine', re);
  await done(browser);
})().catch(e => { console.log('FAIL script error', e); process.exit(1); });
