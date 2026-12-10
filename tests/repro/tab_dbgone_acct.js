// RC51 probe, tab_dbgone.js signed in: two tabs on one account, tab A's database connection lost while it is in the
// background, tab B logs a session (its write tidies the write-ahead copy) whose send to the account has not gone yet
// (no answer). Back in tab A the lifter corrects a session's note; tab A syncs. Then both tabs are closed and the app
// opened again. Found: tab A sent the correction and noted the account agreed, while the phone never held it, so the
// next start sent the older copy over it. Asked: tab A says its log did not open and syncs nothing more; the log and
// the account agree, and tab B's session is in both.
//   node tests/repro/tab_dbgone_acct.js <page|->
const path = require('path');
const F = require('./fault.js');
// The page under test: the one given, or the repo's (fault.js FILE).
const FILE0 = F.FILE;
const { H, wait, ok, note, done, menuOf, cloudOf, synced, settle } = F;
const FILE = FILE0;
const sess = (id, date, notes = '') => ({ id, date, dayIdx: 0, dayId: null, dayName: 'Session', routineId: '', notes, free: true, ex: [{ exId: 'bench', note: '', rr: null, sets: [{ w: 60, r: 8, rir: 2, warm: false, drop: false, done: true }] }] });
(async () => {
  const C = cloudOf();
  const setup = async (ctx, page) => {
    await C.setup('u1')(ctx, page);
    await page.addInitScript(() => { window.__deaf = false; window.addEventListener('storage', e => { if (window.__deaf) e.stopImmediatePropagation(); }, true); });
  };
  const P = await H.open(FILE, { clock: '2026-12-08T10:00:00', check: false, setup });
  const { browser } = P;
  const A = P.page;
  const wal = page => page.evaluate(() => { const L = window.__ironlog; const t = localStorage.getItem(L.WAL_KEY); if (t == null) return null; const w = JSON.parse(t); return { n: w.n, from: w.from, ids: Object.keys(w.d).length, len: t.length }; });
  const notesOf = page => page.evaluate(() => Object.fromEntries(window.__ironlog.state.sessions.filter(x => /^[ab]\d$/.test(x.id)).map(x => [x.id, x.notes.slice(0, 30)])));
  /** The phone's log as stored, read by a connection of its own: the database with the write-ahead copy on top. */
  const phone = page => page.evaluate(() => new Promise(res => {
    const L = window.__ironlog;
    const r = indexedDB.open(L.LOG_DB);
    r.onsuccess = () => {
      const q = r.result.transaction('docs').objectStore('docs').openCursor();
      const docs = {};
      q.onsuccess = () => {
        const c = q.result;
        if (c) { docs[c.key] = c.value; c.continue(); return; }
        r.result.close();
        const w = JSON.parse(localStorage.getItem(L.WAL_KEY) || '{"d":{}}');
        const top = { ...docs };
        for (const id in w.d) if (!top[id] || w.d[id].n > top[id].n || (w.d[id].n === top[id].n && w.d[id].b > top[id].b)) top[id] = w.d[id];
        const out = {};
        for (const id in top) if (id.startsWith('s-2026')) { const e = top[id]; const d = e && e.t ? JSON.parse(e.t) : { sessions: [] }; for (const x of d.sessions) if (/^[ab]\d$/.test(x.id)) out[x.id] = x.notes.slice(0, 30); }
        res(out);
      };
    };
  }));
  const acctNotes = () => Object.fromEntries(C.sessionsIn('u1').filter(x => /^[ab]\d$/.test(x.id)).map(x => [x.id, x.notes.slice(0, 30)]));
  await A.evaluate(([list]) => {
    const L = window.__ironlog;
    localStorage.setItem(L.KEY + '.installLater', '1');
    localStorage.setItem(L.KEY + '.tipWake', '1');
    const N = L.normalize({ ...JSON.parse(JSON.stringify(L.state)), sessions: list });
    L.act(() => { L.state.settings.onboarded = true; L.state.settings.lastExport = '2026-12-07'; for (const x of N.sessions) L.state.sessions.push(x); });
    L.ui.tab = 'today'; L.render();
  }, [[sess('a1', '2026-11-10', 'typed first'), sess('a2', '2026-12-01', 'typed first')]]);
  ok(await synced(A), '(setup) signed in and synced');
  await settle(A);
  for (let i = 0; i < 40; i++) {
    const w = await wal(A);
    if (w && w.len > 236000) break;
    await A.evaluate(([x]) => { const L = window.__ironlog; const y = L.normalize({ ...JSON.parse(JSON.stringify(L.state)), sessions: [x] }).sessions[0]; L.act(() => { L.state.sessions.push(y); }); }, [sess('h' + i, new Date(Date.UTC(2025, 0, 3) + i * 16 * 864e5).toISOString().slice(0, 10), 'n'.repeat(12000))]);
    await wait(150);
  }
  await settle(A);
  const B = (await H.tab(P, FILE, setup)).page;
  await wait(900);
  await settle(B);
  note('both tabs open and synced:', JSON.stringify({ wal: await wal(B), account: acctNotes() }));
  // Tab A to the background: deaf, and its database connection lost.
  await A.evaluate(() => {
    window.__deaf = true;
    window.__ironlog.logKept.db.transaction = () => { throw new DOMException('Connection to Indexed Database server lost. Refresh the page to try again', 'UnknownError'); };
  });
  // Tab B: a session logged with no signal for its send (the account does not answer tab B's writes).
  await B.evaluate(() => { window.__dbSet = () => new Promise(() => {}); });
  await B.evaluate(([b1]) => { const L = window.__ironlog; const x = L.normalize({ ...JSON.parse(JSON.stringify(L.state)), sessions: [b1] }).sessions[0]; L.act(() => { L.state.sessions.push(x); }); }, [sess('b1', '2026-12-08', 'logged in tab B ' + 'n'.repeat(30000))]);
  await wait(1500);
  note('after tab B\'s session:', JSON.stringify({ wal: await wal(B), phone: await phone(B), account: acctNotes() }));
  // Tab A is back: a2's note corrected, and tab A syncs.
  await A.evaluate(() => { window.__deaf = false; });
  await A.evaluate(() => { const L = window.__ironlog; L.act(() => { L.state.sessions.find(x => x.id === 'a2').notes = 'a2 corrected in tab A'; }); });
  await wait(1500);
  await A.evaluate(() => window.__ironlog.sync()).catch(() => {});
  await wait(2500);
  await A.evaluate(() => window.__ironlog.flush()).catch(() => {});
  await wait(2500);
  const lostA = await A.evaluate(() => { const el = document.getElementById('lost'); return el ? el.innerText.replace(/\s+/g, ' ').trim() : ''; });
  ok(/did not open/.test(lostA), 'tab A, which can no longer read the log, says its log did not open, over its page', lostA);
  note('tab A after its correction and a sync:', JSON.stringify({ tabA: await notesOf(A), menuA: await menuOf(A), phone: await phone(B), account: acctNotes(), tabB: await notesOf(B) }));
  // Both tabs closed; the app opened again.
  await A.close();
  await B.close();
  const Cp = (await H.tab(P, FILE, setup)).page;
  await wait(1200);
  await settle(Cp);
  await wait(1500);
  const end = { app: await notesOf(Cp), phone: await phone(Cp), account: acctNotes() };
  note('the app opened again and synced:', JSON.stringify(end));
  ok(end.app.a2 === end.account.a2, 'the log and the account agree on a2: no older copy went over a newer one', { app: end.app.a2, account: end.account.a2 });
  ok(typeof end.app.b1 === 'string' && typeof end.account.b1 === 'string', 'tab B\'s session is in the log and the account', { app: Object.keys(end.app), account: Object.keys(end.account) });
  ok(end.app.a1 === 'a1 corrected in tab A' || end.app.a1 === 'typed first', '(a1 untouched here)', end.app.a1);
  await done(browser);
})().catch(e => { console.log('FAIL script error', e); process.exit(1); });
