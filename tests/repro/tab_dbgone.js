// RC51: two tabs, and the database connection of one of them lost while the page stays open (WebKit's
// "Connection to Indexed Database server lost": every transaction of that connection throws until the page is
// loaded again; logstore.ts dbWrite already expects "the database closed under the page"). The other tab saves and its
// write tidies the write-ahead copy (past its size). Then the lifter corrects a session's note in the first tab, which
// can no longer read the other tab's documents. Found: that tab saved nothing more while its menu said saved. Asked: it
// says its log did not open, over its page, and nothing of it goes over the log; what was saved before stays.
//   node tests/repro/tab_dbgone.js <page|->
const path = require('path');
const F = require('./fault.js');
// The page under test: the one given, or the repo's (fault.js FILE).
const FILE0 = F.FILE;
const { H, wait, ok, note, done, menuOf } = F;
const FILE = FILE0;
const sess = (id, date, notes = '') => ({ id, date, dayIdx: 0, dayId: null, dayName: 'Session', routineId: '', notes, free: true, ex: [{ exId: 'bench', note: '', rr: null, sets: [{ w: 60, r: 8, rir: 2, warm: false, drop: false, done: true }] }] });
(async () => {
  // Tab A can be made deaf to storage events, as a tab in the background is: it hears the other tab's writes only
  // as it reads the storage again.
  const setup = async ctx => { await ctx.addInitScript(() => { window.__deaf = false; window.addEventListener('storage', e => { if (window.__deaf) e.stopImmediatePropagation(); }, true); }); };
  const P = await H.open(FILE, { clock: '2026-12-08T10:00:00', check: false, setup });
  const { browser } = P;
  const A = P.page;
  const wal = page => page.evaluate(() => { const L = window.__ironlog; const t = localStorage.getItem(L.WAL_KEY); if (t == null) return null; const w = JSON.parse(t); return { n: w.n, from: w.from, ids: Object.keys(w.d).length, len: t.length, a2: (() => { const e = w.d['s-2026-12-1']; return e && e.t ? (JSON.parse(e.t).sessions.find(x => x.id === 'a2') || {}).notes : null; })() }; });
  const notesOf = page => page.evaluate(() => Object.fromEntries(window.__ironlog.state.sessions.filter(x => /^[ab]\d$/.test(x.id)).map(x => [x.id, x.notes.slice(0, 30)])));
  await A.evaluate(([list]) => {
    const L = window.__ironlog;
    localStorage.setItem(L.KEY + '.installLater', '1');
    localStorage.setItem(L.KEY + '.tipWake', '1');
    const N = L.normalize({ ...JSON.parse(JSON.stringify(L.state)), sessions: list });
    L.act(() => { L.state.settings.onboarded = true; L.state.settings.lastExport = '2026-12-07'; for (const x of N.sessions) L.state.sessions.push(x); });
    L.ui.tab = 'today'; L.render();
  }, [[sess('a1', '2026-11-10', 'typed first'), sess('a2', '2026-12-01', 'typed first')]]);
  await wait(500);
  await A.reload(); await wait(700);
  // Weeks of use: older fortnights written one by one, until the write-ahead copy is near its size.
  for (let i = 0; i < 40; i++) {
    const w = await wal(A);
    if (w && w.len > 236000) break;
    await A.evaluate(([x]) => { const L = window.__ironlog; const y = L.normalize({ ...JSON.parse(JSON.stringify(L.state)), sessions: [x] }).sessions[0]; L.act(() => { L.state.sessions.push(y); }); }, [sess('h' + i, new Date(Date.UTC(2025, 0, 3) + i * 16 * 864e5).toISOString().slice(0, 10), 'n'.repeat(12000))]);
    await wait(150);
  }
  await wait(600);
  const B = (await H.tab(P, FILE)).page;
  await wait(900);
  note('the write-ahead copy, both tabs open:', JSON.stringify(await wal(B)));
  // Tab A's connection to the database is lost (the page stays open).
  await A.evaluate(() => {
    const db = window.__ironlog.logKept.db;
    db.transaction = () => { throw new DOMException('Connection to Indexed Database server lost. Refresh the page to try again', 'UnknownError'); };
  });
  // Tab A: a1's note corrected (written to the write-ahead copy; its database write fails).
  await A.evaluate(() => { const L = window.__ironlog; L.act(() => { L.state.sessions.find(x => x.id === 'a1').notes = 'a1 corrected in tab A'; }); });
  await wait(600);
  note('after tab A\'s first correction:', JSON.stringify(await wal(A)));
  // Tab A goes to the background: it hears nothing more until it is back.
  await A.evaluate(() => { window.__deaf = true; });
  // Tab B: a session logged; its write takes the copy past its size, so it is tidied.
  await B.evaluate(([b1]) => { const L = window.__ironlog; const x = L.normalize({ ...JSON.parse(JSON.stringify(L.state)), sessions: [b1] }).sessions[0]; L.act(() => { L.state.sessions.push(x); }); }, [sess('b1', '2026-12-08', 'logged in tab B ' + 'n'.repeat(30000))]);
  await wait(1200);
  note('after tab B\'s session:', JSON.stringify(await wal(B)));
  // Tab A is back (its connection to the database still lost, as WebKit leaves it after a suspension).
  await A.evaluate(() => { window.__deaf = false; });
  // Tab A: a2's note corrected.
  await A.evaluate(() => { const L = window.__ironlog; L.act(() => { L.state.sessions.find(x => x.id === 'a2').notes = 'a2 corrected in tab A'; }); });
  await wait(1500);
  const w2 = await wal(A);
  note('after tab A\'s second correction:', JSON.stringify({ wal: w2, tabA: await notesOf(A), menuA: await menuOf(A), errorsA: await A.evaluate(() => window.__ironlog.logBuf.slice(-3).map(e => e.a + ': ' + e.m.slice(0, 70))) }));
  const lostA = await A.evaluate(() => { const el = document.getElementById('lost'); return el ? el.innerText.replace(/\s+/g, ' ').trim() : ''; });
  ok(/did not open/.test(lostA), 'tab A, which can no longer read the log, says its log did not open, over its page', { lost: lostA, menu: await menuOf(A) });
  // More taps in tab A, then its page is hidden and closed (the lifter leaves the app).
  await A.evaluate(() => { const L = window.__ironlog; L.act(() => { L.state.settings.userName = 'set in tab A'; }, { core: true }); });
  await wait(1200);
  await A.evaluate(() => { Object.defineProperty(document, 'visibilityState', { value: 'hidden', configurable: true }); document.dispatchEvent(new Event('visibilitychange')); window.dispatchEvent(new Event('pagehide')); });
  await wait(600);
  await A.close();
  await B.reload(); await wait(900);
  const after = await notesOf(B);
  const name = await B.evaluate(() => window.__ironlog.state.settings.userName || null);
  note('the phone, read by a fresh start:', JSON.stringify({ notes: after, userName: name }));
  ok(after.a1 === 'a1 corrected in tab A', 'a1\'s correction is on the phone', after.a1);
  note('a2 and the setting, changed in tab A as it could no longer read the log (it said so):', JSON.stringify({ a2: after.a2, userName: name }));
  ok(typeof after.b1 === 'string', 'tab B\'s session is on the phone', Object.keys(after).join());
  await done(browser);
})().catch(e => { console.log('FAIL script error', e); process.exit(1); });
