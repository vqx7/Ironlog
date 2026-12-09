// REV49-5: two tabs; a large save in one tab whose database write the browser drops as it suspends the tab (WebKit
// does: logstore.ts's own reason for the write-ahead copy), the app then opened in a second tab, a session logged
// there; back in the first tab, any tap. The session logged in the second tab should be in both tabs and on the phone.
// The first tab: its database writes fail from the large save on (the transaction dropped; S-36's own way to make
// "a write the database never took") and it hears nothing while it is in the background.
const { H, FILE, which, wait, ok, note, done, stored } = require('./phone.js');
const sess = (id, date, notes = '') => ({ id, date, dayIdx: 0, dayId: null, dayName: 'Session', routineId: '', notes, free: true, ex: [{ exId: 'bench', note: '', rr: null, sets: [{ w: 60, r: 8, rir: 2, warm: false, drop: false, done: true }] }] });
(async () => {
  const setup = async ctx => {
    // A tab in the background hears no storage event while window.__deaf is set (tests/storage-sync.js DEAF).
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
  const ids = page => page.evaluate(() => window.__ironlog.state.sessions.map(x => x.id).filter(id => !/^h/.test(id)).sort().join());
  const count = page => page.evaluate(() => window.__ironlog.state.sessions.length);
  await A.evaluate(([a1]) => {
    const L = window.__ironlog;
    localStorage.setItem(L.KEY + '.installLater', '1');
    localStorage.setItem(L.KEY + '.tipWake', '1');
    L.act(() => { L.state.settings.onboarded = true; L.state.settings.lastExport = '2026-12-07'; L.state.sessions.push(a1); });
    L.ui.tab = 'today';
    L.render();
  }, [sess('a1', '2026-12-01')]);
  await wait(600);
  // Tab A: a large change (as a backup restored or a long import: 160 sessions and a setting), the tab then put in
  // the background before the database took it.
  await A.evaluate(() => { window.__dbDown = true; });
  await A.evaluate(() => {
    const L = window.__ironlog;
    // The sessions as the app keeps them (read through normalize, as a restore or an import reads what it takes in).
    const more = [];
    for (let i = 0; i < 160; i++) more.push({ id: 'h' + i, date: new Date(Date.UTC(2023, 0, 3) + i * 7 * 864e5).toISOString().slice(0, 10), dayIdx: 0, dayId: null, dayName: 'Session', routineId: '', notes: 'n'.repeat(1800), free: true, ex: [{ exId: 'bench', note: '', rr: null, sets: [{ w: 60, r: 8, rir: 2, warm: false, drop: false, done: true }] }] });
    const N = L.normalize({ ...JSON.parse(JSON.stringify(L.state)), sessions: [...JSON.parse(JSON.stringify(L.state.sessions)), ...more] });
    L.act(() => {
      L.state.settings.userName = 'V';
      L.state.sessions = N.sessions;
    });
  });
  await A.evaluate(() => { window.__deaf = true; });
  await wait(500);
  ok((await count(A)) === 161, '(setup) tab A holds its 161 sessions');

  // The app opened in a second tab: it reads the log (the first tab's save is on the phone, in the write-ahead copy).
  const T = await H.tab(P, FILE);
  const B = T.page;
  await wait(900);
  ok((await count(B)) === 161, '(setup) tab B, opened after, reads all 161 sessions', await count(B));
  const walB = await B.evaluate(() => { const L = window.__ironlog; if (!L.WAL_KEY) return null; const w = JSON.parse(localStorage.getItem(L.WAL_KEY)); return { n: w.n, from: w.from, ids: Object.keys(w.d).length, len: localStorage.getItem(L.WAL_KEY).length }; });
  if (walB) note('the write-ahead copy once tab B has started:', JSON.stringify(walB));
  // A session logged in tab B.
  await B.evaluate(([b1]) => { const L = window.__ironlog; const x = L.normalize({ ...JSON.parse(JSON.stringify(L.state)), sessions: [b1] }).sessions[0]; L.act(() => { L.state.sessions.push(x); }); }, [sess('b1', '2026-12-08', 'logged in tab B')]);
  if (walB) note('the write-ahead copy after tab B logged its session:', JSON.stringify(await B.evaluate(() => { const L = window.__ironlog; const w = JSON.parse(localStorage.getItem(L.WAL_KEY)); return { n: w.n, from: w.from, ids: Object.keys(w.d) }; })));
  await wait(600);
  ok((await ids(B)) === 'a1,b1' && ((await stored(B)).sessions.some(x => x.id === 'b1')), '(setup) the session logged in tab B is on the phone', await ids(B));

  // Back to tab A: it comes to the front (its database works again), and the lifter taps a setting there.
  await A.evaluate(() => {
    window.__dbDown = false;
    window.__deaf = false;
    Object.defineProperty(document, 'visibilityState', { value: 'visible', configurable: true });
    document.dispatchEvent(new Event('visibilitychange'));
  });
  await wait(600);
  note('tab A, shown again, holds:', await ids(A), '(', await count(A), 'sessions )');
  if (walB) note('tab A counts as stored:', JSON.stringify(await A.evaluate(() => { const L = window.__ironlog; const k = L.logKept; return { documents: k.docs.size, core: k.docs.has('core'), errors: L.logBuf.slice(-4).map(e => e.a + ': ' + e.m.slice(0, 80)) }; })));
  await A.evaluate(() => { window.__ironlog.ACT.prio({ dataset: { m: 'chest' } }); });
  await wait(900);
  const inA = await ids(A), inB = await ids(B), st = await stored(A);
  const onPhone = st.sessions.map(x => x.id).filter(id => !/^h/.test(id)).sort().join();
  ok(onPhone === 'a1,b1' && st.sessions.length === 162, 'after a tap in tab A, the session logged in tab B is still on the phone', { onPhone, n: st.sessions.length });
  ok(inB === 'a1,b1', 'and still in tab B', inB);
  ok(inA === 'a1,b1', 'and tab A has taken it in', inA);
  // What a reload reads.
  await B.reload();
  await wait(700);
  ok((await ids(B)) === 'a1,b1' && (await count(B)) === 162, 'and after a reload the log holds every session', { ids: await ids(B), n: await count(B) });
  note('page errors in tab A (the dropped writes are expected ones):', JSON.stringify([...new Set(P.errors)].slice(0, 4)));
  await done(browser);
})().catch(e => {
  console.log('FAIL script error', e);
  process.exit(1);
});
