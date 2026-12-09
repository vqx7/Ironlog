// RC50 (d): two tabs that write at the same moment, each before hearing the other (the case logstore.ts's lostWrites is
// for), where the first tab's database write is dropped as the browser suspends it, and the second tab's write takes the
// write-ahead copy past its size, so it is tidied. Is the first tab's write, now in neither the copy nor the database,
// still written again once the tab is back?
//   node tests/repro/tabs_same_number.js <page|-> [also: none|edit]
// Injected, as tests/repro/tabs_dropped_write.js injects: tab A's database writes fail while it is "suspended" and it
// hears no storage event; tab B's read of the write-ahead copy does not yet see tab A's write (the copy is put back as
// tab B last saw it in the same task as tab B's change: what a read a moment too early returns).
// The lifter: corrects a note on an old session in tab A as it goes to the background; logs a session in tab B; comes
// back to tab A and changes a setting; `edit`: then corrects a note on a session of the same fortnight as tab B's.
const { H, FILE, which, wait, ok, note, done, stored } = require('./fault.js');
const ALSO = process.argv[3] || 'none';
const sess = (id, date, notes = '') => ({ id, date, dayIdx: 0, dayId: null, dayName: 'Session', routineId: '', notes, free: true, ex: [{ exId: 'bench', note: '', rr: null, sets: [{ w: 60, r: 8, rir: 2, warm: false, drop: false, done: true }] }] });
(async () => {
  const setup = async ctx => {
    await ctx.addInitScript(() => {
      window.__deaf = false;
      window.addEventListener('storage', e => { if (window.__deaf) e.stopImmediatePropagation(); }, true);
      window.__dbDown = false;
      const put = IDBObjectStore.prototype.put;
      IDBObjectStore.prototype.put = function (v, k) {
        if (window.__dbDown && /-log$/.test(this.transaction.db.name)) throw new DOMException('dropped', 'AbortError');
        return put.call(this, v, k);
      };
    });
  };
  const P = await H.open(FILE, { clock: '2026-12-08T10:00:00', check: false, setup });
  const { browser } = P;
  const A = P.page;
  const wal = page => page.evaluate(() => { const L = window.__ironlog; const t = localStorage.getItem(L.WAL_KEY); if (t == null) return null; const w = JSON.parse(t); return { n: w.n, from: w.from, ids: Object.keys(w.d).sort().join(' '), len: t.length }; });
  /** The phone as it is, read by a connection of its own (not a tab's view of it): each document's write and what it holds of a1, a2 and b1. */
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
        for (const id of ['s-2026-11-1', 's-2026-12-1']) {
          const e = top[id]; const d = e && e.t ? JSON.parse(e.t) : { sessions: [] };
          out[id] = { n: e ? e.n : null, in: (docs[id] && docs[id].n === (e && e.n)) ? 'database' : 'copy', holds: Object.fromEntries(d.sessions.map(x => [x.id, String(x.notes).slice(0, 22)])) };
        }
        res(out);
      };
    };
  }));
  const notesOf = page => page.evaluate(() => Object.fromEntries(window.__ironlog.state.sessions.filter(x => /^[ab]\d$/.test(x.id)).map(x => [x.id, x.notes])));
  await A.evaluate(([list]) => {
    const L = window.__ironlog;
    localStorage.setItem(L.KEY + '.installLater', '1');
    localStorage.setItem(L.KEY + '.tipWake', '1');
    // The sessions as the app keeps them (read through normalize, as a restore or an import reads what it takes in), so a tab that reads them back holds the same text.
    const N = L.normalize({ ...JSON.parse(JSON.stringify(L.state)), sessions: list });
    L.act(() => { L.state.settings.onboarded = true; L.state.settings.lastExport = '2026-12-07'; for (const x of N.sessions) L.state.sessions.push(x); });
    L.ui.tab = 'today'; L.render();
  }, [[sess('a1', '2026-11-10', 'typed first'), sess('a2', '2026-12-01', 'typed first')]]);
  await wait(500);
  await A.reload(); await wait(700);
  // Weeks of use: older fortnights written one by one, until the write-ahead copy is near its size (it is tidied past 262,144 characters).
  for (let i = 0; i < 40; i++) {
    const w = await wal(A);
    if (w && w.len > 236000) break;
    await A.evaluate(([x]) => { const L = window.__ironlog; const y = L.normalize({ ...JSON.parse(JSON.stringify(L.state)), sessions: [x] }).sessions[0]; L.act(() => { L.state.sessions.push(y); }); }, [sess('h' + i, new Date(Date.UTC(2025, 0, 3) + i * 16 * 864e5).toISOString().slice(0, 10), 'n'.repeat(12000))]);
    await wait(150);
  }
  await wait(600);
  const B = (await H.tab(P, FILE)).page;
  await wait(900);
  const w0 = await wal(B);
  note('the write-ahead copy, both tabs open and in step:', JSON.stringify(w0));
  ok(!!w0 && w0.len > 200000 && w0.len <= 262144 && JSON.stringify(await notesOf(A)) === JSON.stringify(await notesOf(B)), '(setup) both tabs hold the same log; the write-ahead copy is near its size, not yet tidied', w0);
  const W0 = await B.evaluate(() => localStorage.getItem(window.__ironlog.WAL_KEY));

  // Tab A: a note corrected on a1 (November's first fortnight) as the tab goes to the background: its write is in the
  // write-ahead copy, its database write dropped, and it hears nothing from then.
  await A.evaluate(() => { window.__dbDown = true; window.__deaf = true; });
  // Tab B has not heard tab A's write when it makes its own (the same moment): its storage event is held back until then.
  await B.evaluate(() => { window.__deaf = true; });
  await A.evaluate(() => { const L = window.__ironlog; L.act(() => { L.state.sessions.find(x => x.id === 'a1').notes = 'corrected in tab A'; }); });
  await wait(300);
  const wA = await wal(A);
  note('after tab A\'s correction:', JSON.stringify({ n: wA.n, from: wA.from, len: wA.len }));
  // Tab B, at that moment, not yet seeing tab A's write: a session logged.
  await B.evaluate(([b1, was]) => {
    const L = window.__ironlog;
    localStorage.setItem(L.WAL_KEY, was);
    const x = L.normalize({ ...JSON.parse(JSON.stringify(L.state)), sessions: [b1] }).sessions[0];
    L.act(() => { L.state.sessions.push(x); });
    window.__deaf = false;
  }, [sess('b1', '2026-12-08', 'logged in tab B ' + 'n'.repeat(30000)), W0]);
  await wait(900);
  const wB = await wal(B);
  note('after tab B\'s session (same write number, tab A\'s write not in it), once the database took it:', JSON.stringify(wB));
  // Tab B's write, as the database holds it: the number tab A wrote at. The copy may already hold a later write of tab A's
  // (a save of its own, made as its timers run on, which reads tab B's write in first).
  const ph0 = await phone(B);
  note('the phone, read by a connection of its own:', JSON.stringify(ph0));
  ok(ph0['s-2026-12-1'].n === wA.n && wB.from >= wA.n, '(setup) the two tabs wrote at one number; tab B\'s write was tidied out of the copy', { a: wA.n, b: ph0['s-2026-12-1'].n, from: wB.from });
  const st0 = await stored(B);
  ok(st0.sessions.some(x => x.id === 'b1'), '(setup) on the phone now: tab B\'s session');
  note('a1 on the phone now (tab A\'s write is in neither the copy nor the database until tab A saves again):', st0.sessions.find(x => x.id === 'a1').notes);

  // Back to tab A: it is shown again, its database works, and the lifter changes a setting there.
  await A.evaluate(() => {
    window.__dbDown = false; window.__deaf = false;
    Object.defineProperty(document, 'visibilityState', { value: 'visible', configurable: true });
    document.dispatchEvent(new Event('visibilitychange'));
  });
  await wait(2600);
  note('the phone once tab A is shown again:', JSON.stringify(await phone(B)));
  note('tab A, shown again:', JSON.stringify({ notes: await notesOf(A), errors: await A.evaluate(() => window.__ironlog.logBuf.slice(-3).map(e => e.a + ': ' + e.m.slice(0, 70))) }));
  await A.evaluate(() => { window.__ironlog.ACT.prio({ dataset: { m: 'chest' } }); });
  await wait(900);
  if (ALSO === 'edit') {
    await A.evaluate(() => { const L = window.__ironlog; L.act(() => { L.state.sessions.find(x => x.id === 'a2').notes = 'a2 corrected in tab A'; }); });
    await wait(900);
  }
  note('after the tap in tab A: tab A shows', JSON.stringify(await notesOf(A)), 'tab B shows', JSON.stringify(Object.fromEntries(Object.entries(await notesOf(B)).map(([k, v]) => [k, v.slice(0, 24)]))));
  const ph = await phone(B);
  note('the phone after the tap in tab A:', JSON.stringify(ph));
  // The phone as a connection of its own reads it, not as either tab counts it stored.
  ok(ph['s-2026-11-1'].holds.a1 === 'corrected in tab A', 'tab A\'s correction of a1 is on the phone', ph['s-2026-11-1']);
  ok('b1' in ph['s-2026-12-1'].holds, 'tab B\'s session is on the phone', ph['s-2026-12-1']);
  ok('b1' in (await notesOf(A)), 'and tab A has taken tab B\'s session in', Object.keys(await notesOf(A)).join());
  // What a reload of each tab reads.
  await A.reload(); await wait(800);
  const ra = await notesOf(A);
  ok(ra.a1 === 'corrected in tab A', 'after a reload, a1 holds tab A\'s correction', ra.a1);
  ok(typeof ra.b1 === 'string', 'after a reload, tab B\'s session is in History', Object.keys(ra).join());
  if (ALSO === 'edit') ok(ra.a2 === 'a2 corrected in tab A', 'and a2 holds its correction', ra.a2);
  await done(browser);
})().catch(e => {
  console.log('FAIL script error', e);
  process.exit(1);
});
