// RC52-2: the line over a tab that cannot reach its log mid-visit (logLost) takes taps, not the keyboard or a screen
// reader (VoiceOver and Switch Control press an element directly). Two tabs, one workout: set 1 ticked in tab A, then
// tab A to the background (deaf) and its database connection lost; in tab B sets 2 and 3 ticked and a session logged
// (tab B's write tidies the write-ahead copy, so tab A is behind). Tab A comes back: the line. There, by the keyboard,
// History, a past session, Edit: the open workout (tab A's copy, one set) is set aside (park.ts). Tab A closed. In tab B
// the lifter finishes the workout (three sets). Asked: History holds it with three sets, and nothing of tab A comes back.
//   node tests/repro/lost_keys.js <page|->
const path = require('path');
const F = require('./fault.js');
const { H, wait, ok, note, done, closeSheets } = F;
const sess = (id, date, notes = '') => ({ id, date, dayIdx: 0, dayId: null, dayName: 'Session', routineId: '', notes, free: true, ex: [{ exId: 'bench', note: '', rr: null, sets: [{ w: 60, r: 8, rir: 2, warm: false, drop: false, done: true }] }] });
const FILE = process.argv[2] && process.argv[2] !== '-' ? path.resolve(process.argv[2]) : F.FILE;
const tickedOf = pg => pg.evaluate(() => { const d = window.__ironlog.state.draft; return d ? { id: d.id, editing: d.editingId || null, ticked: d.ex[0].sets.map((x, i) => (x.done ? i + 1 : 0)).filter(Boolean) } : null; });
const histOf = pg => pg.evaluate(() => window.__ironlog.state.sessions.filter(s => !/^(m\d|h\d+|b1)$/.test(s.id)).map(s => ({ id: s.id, sets: s.ex.reduce((a, b) => a + b.sets.filter(x => x.done !== false).length, 0) })));
(async () => {
  const setup = async ctx => { await ctx.addInitScript(() => { window.__deaf = false; window.addEventListener('storage', e => { if (window.__deaf) e.stopImmediatePropagation(); }, true); }); };
  const P = await H.open(FILE, { clock: '2026-12-08T10:00:00', check: false, setup });
  const { browser } = P;
  const A = P.page;
  await A.evaluate(([list]) => {
    const L = window.__ironlog;
    localStorage.setItem(L.KEY + '.installLater', '1');
    localStorage.setItem(L.KEY + '.tipWake', '1');
    L.act(() => { L.state.settings.onboarded = true; L.state.settings.lastExport = '2026-12-07'; for (const x of list) L.state.sessions.push(x); });
    L.ui.tab = 'today'; L.render();
  }, [[sess('m1', '2026-11-20'), sess('m2', '2026-11-24')]]);
  await wait(500);
  const tick = async (pg, i) => {
    await pg.fill(`#view input[data-f="w"][data-b="0"][data-s="${i}"]`, '100');
    await pg.fill(`#view input[data-f="r"][data-b="0"][data-s="${i}"]`, '8');
    await pg.click(`#view [data-act="sDone"][data-b="0"][data-s="${i}"]`);
    await wait(700);
    await closeSheets(pg);
  };
  await A.evaluate(() => { const L = window.__ironlog; L.ui.tab = 'today'; L.render(); }); await wait(300);
  await A.click('#view .hero [data-act="startSession"]:not([data-light])'); await wait(300);
  await closeSheets(A);
  await tick(A, 0);
  await wait(800);
  // Weeks of use: older fortnights written one by one, until the write-ahead copy is near its size.
  const walLen = pg => pg.evaluate(() => (localStorage.getItem(window.__ironlog.WAL_KEY) || '').length);
  for (let i = 0; i < 40 && (await walLen(A)) <= 236000; i++) {
    await A.evaluate(([x]) => { const L = window.__ironlog; const y = L.normalize({ ...JSON.parse(JSON.stringify(L.state)), sessions: [x] }).sessions[0]; L.act(() => { L.state.sessions.push(y); }); }, [sess('h' + i, new Date(Date.UTC(2025, 0, 3) + i * 16 * 864e5).toISOString().slice(0, 10), 'n'.repeat(12000))]);
    await wait(120);
    if (process.env.DBG) console.log('fill', i, await walLen(A));
  }
  if (process.env.DBG) { await wait(1000); console.log('after fill', await walLen(A)); }
  const B = (await H.tab(P, FILE, setup)).page;
  await wait(900);
  await closeSheets(B);
  note('both tabs open:', JSON.stringify({ A: await tickedOf(A), B: await tickedOf(B), wal: await walLen(B) }));
  // Tab A to the background (deaf), its database connection lost.
  await A.evaluate(() => { window.__deaf = true; window.__ironlog.logKept.db.transaction = () => { throw new DOMException('Connection to Indexed Database server lost. Refresh the page to try again', 'UnknownError'); }; });
  // Tab B: sets 2 and 3 ticked, and a session logged (its write tidies the write-ahead copy).
  await B.evaluate(() => { const L = window.__ironlog; L.ui.tab = 'today'; L.render(); }); await wait(300);
  await tick(B, 1); await tick(B, 2);
  await B.evaluate(([b1]) => { const L = window.__ironlog; const x = L.normalize({ ...JSON.parse(JSON.stringify(L.state)), sessions: [b1] }).sessions[0]; L.act(() => { L.state.sessions.push(x); }); }, [sess('b1', '2026-12-07', 'logged in tab B ' + 'n'.repeat(30000))]);
  await wait(1200);
  note('tab B:', JSON.stringify({ B: await tickedOf(B) }));
  // Tab A back to the front: the page is shown again (sync.ts onVisibility reads what tab B saved).
  await A.evaluate(() => { window.__deaf = false; document.dispatchEvent(new Event('visibilitychange')); });
  await wait(1000);
  const lostA = await A.evaluate(() => { const el = document.getElementById('lost'); return el ? el.innerText.trim() : ''; });
  note('tab A shows:', JSON.stringify(lostA));
  // By the keyboard under the line: History, the session m2 opened, Edit.
  const press = async sel => { const f = await A.evaluate(s => { const b = document.querySelector(s); if (!b) return false; b.focus(); return document.activeElement === b; }, sel); if (f) { await A.keyboard.press('Enter'); await wait(500); } return f; };
  const steps = [await press('#tabs [data-tab="history"]'), await press('#view [data-act="histToggle"][data-id="m2"]'), await press('#view [data-act="histEdit"][data-id="m2"]')];
  for (let k = 0; k < 3; k++) { const m = await A.evaluate(() => (window.__ironlog.ui.modal ? window.__ironlog.ui.modal.kind : null)); if (m !== 'confirm') break; await press('#modal [data-act="mOk"]'); }
  const parked = await A.evaluate(() => { const t = localStorage.getItem(window.__ironlog.KEY + '.parked'); return t ? JSON.parse(t).draft.ex[0].sets.filter(x => x.done).length + ' set(s) ticked, id ' + JSON.parse(t).draft.id : null; });
  note('by the keyboard in tab A under the line:', JSON.stringify({ pressed: steps, setAside: parked }));
  await A.close();
  // Tab B: the lifter finishes the workout.
  await B.evaluate(() => { const L = window.__ironlog; if (L.ui.modal) L.ACT.mClose(); L.ui.tab = 'today'; L.render(); }); await wait(300);
  await B.click('#view [data-act="finish"]').catch(() => {});
  await wait(500); await closeSheets(B); await wait(1200);
  const h1 = await histOf(B), o1 = await tickedOf(B);
  note('finished in tab B:', JSON.stringify({ history: h1, open: o1 }));
  ok(JSON.stringify(h1.map(x => x.sets)) === '[3]', 'History holds the workout with its three sets', h1);
  ok(o1 === null, 'and nothing of tab A comes back open', o1);
  if (o1) {
    await B.evaluate(() => { const L = window.__ironlog; if (L.ui.modal) L.ACT.mClose(); L.ui.tab = 'today'; L.render(); }); await wait(300);
    await B.click('#view [data-act="wkResume"]', { timeout: 3000 }).catch(() => {}); await wait(500); await closeSheets(B);
    await B.click('#view [data-act="finish"]', { timeout: 3000 }).catch(() => {}); await wait(500);
    for (let k = 0; k < 6; k++) { const m = await B.evaluate(() => (window.__ironlog.ui.modal ? window.__ironlog.ui.modal.kind : null)); if (!m) break; if (m === 'confirm') await B.click('#modal [data-act="mOk"]'); else await B.evaluate(() => window.__ironlog.ACT.mClose()); await wait(400); }
    await wait(1200);
    const h2 = await histOf(B);
    note('the lifter finishes the workout that came back:', JSON.stringify({ history: h2, open: await tickedOf(B) }));
    ok(JSON.stringify(h2.map(x => x.sets)) === '[3]', 'History\'s session still holds its three sets', h2);
  }
  await done(browser);
})().catch(e => { console.log('FAIL script error', e); process.exit(1); });
