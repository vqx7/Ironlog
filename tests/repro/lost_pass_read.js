// RC52-1 and RC52-3: two tabs of one phone, one account whose rows decide, the write-ahead copy near its size. Tab A
// goes to the background (frozen, hearing nothing); in tab B the lifter corrects s1's note and logs a session (b1); tab
// B's write tidies the write-ahead copy, so tab A is behind; tab B syncs. Tab A comes back to the front 30 s later: it
// finds itself behind and reads the other tab's documents from the database, and its last pull being over 20 s old,
// starts a pull. `lost`: tab A's database connection was lost, so that read fails (as tests/repro/lost_pass.js);
// `control`: the read succeeds, and the question is RC52-3's: does the pass decide and send before it is in?
// Asked: tab B's correction and session stay, in tab B, in the account (right after tab A comes back too) and at the
// next start.
//   node tests/repro/lost_pass_read.js <source dir|-> [lost|control]
const path = require('path');
const STACK = path.join(__dirname, '..', '..');
const { phoneOf, accountOf, tabGroup } = require(path.join(STACK, 'tests', 'sim'));
const { mkSession } = require(path.join(STACK, 'tests', 'simlib'));
const HOW = process.argv[3] || 'lost';
const dir = process.argv[2] && process.argv[2] !== '-' ? path.resolve(process.argv[2]) : STACK;
let fails = 0;
const ok = (c, what, extra) => { if (!c) fails++; console.log((c ? 'ok   ' : 'FAIL ') + what + (c || extra === undefined ? '' : '  -> ' + JSON.stringify(extra))); return !!c; };
const note = (...a) => console.log('note', ...a);
const turn = () => new Promise(r => setImmediate(r));
(async () => {
  const { rowsDb } = require(path.join(STACK, 'tests', 'rowsdb'));
  const R = await rowsDb();
  const C = accountOf({ rows: { R, name: 'rc52b' } });
  const clock = { t: Date.UTC(2026, 11, 8, 10) };
  const G = tabGroup();
  const A = await phoneOf(dir, { name: 'A', clock, seed: 311, group: G }).start(S => { S.sessions.push(mkSession('s1', '2026-11-16'), mkSession('s2', '2026-11-03')); S.settings.onboarded = true; });
  clock.t += 2000; await A.tick(); A.signIn(C); await A.sync();
  await A.settle(); ok(await A.E.switchNow(), '(setup) the account switched to its rows'); await A.sync();
  // Weeks of use: older fortnights written one by one, until the write-ahead copy is near its size.
  const walLen = () => (G.ls.get(A.E.KEY + '.wal') || '').length;
  for (let i = 0; i < 40 && walLen() <= 236000; i++) {
    A.E.act(() => { const S = A.state(); A.E.setState(A.E.normalize({ ...S, sessions: [...S.sessions, mkSession('h' + i, new Date(Date.UTC(2025, 0, 3) + i * 16 * 864e5).toISOString().slice(0, 10), 'n'.repeat(12000))] })); });
    for (let k = 0; k < 5; k++) await turn();
  }
  clock.t += 5000; await A.tick(); await A.sync(); await A.settle();
  const B = await phoneOf(dir, { name: 'B', clock, seed: 312, group: G }).start(); B.signIn(C); await B.sync();
  for (let i = 0; i < 2; i++) { clock.t += 61000; for (const P of [A, B]) { await P.tick(); await P.sync(); } await turn(); }
  const s1 = P => (P.state().sessions.find(x => x.id === 's1') || {}).notes;
  const has = (P, id) => P.state().sessions.some(x => x.id === id);
  const row = async id => { const r = (await C.rows()).find(x => x.kind === 'session' && x.id === id); return r ? (r.body == null ? 'deleted' : (JSON.parse(r.body).notes || '').slice(0, 24)) : 'none'; };
  const nH = P => P.state().sessions.filter(x => /^h\d+$/.test(x.id)).length;
  note('both tabs open and synced:', JSON.stringify({ wal: walLen(), A: nH(A), B: nH(B), s1: [s1(A), s1(B), await row('s1')] }));
  ok(s1(A) === 'start' && s1(B) === 'start' && (await row('s1')) === 'start', '(setup) both tabs and the account hold s1 as it started');
  // Tab A to the background, and its database connection lost.
  A.freeze();
  if (HOW === 'lost') A.E.kept.db.transaction = () => { throw new DOMException('Connection to Indexed Database server lost. Refresh the page to try again', 'UnknownError'); };
  // Tab B: s1's note corrected, and a session logged (its write takes the copy past its size, so it is tidied); then it syncs.
  clock.t += 5000;
  B.edit(S => { S.sessions.find(x => x.id === 's1').notes = 'corrected in tab B'; });
  for (let k = 0; k < 5; k++) await turn();
  B.E.act(() => { const S = B.state(); B.E.setState(B.E.normalize({ ...S, sessions: [...S.sessions, mkSession('b1', '2026-12-08', 'logged in tab B ' + 'n'.repeat(30000))] })); });
  for (let k = 0; k < 20; k++) await turn();
  clock.t += 5000; await B.tick(); await B.sync(); await B.settle();
  const wal = JSON.parse(G.ls.get(B.E.KEY + '.wal'));
  note('after tab B\'s changes:', JSON.stringify({ wal: { n: wal.n, from: wal.from, docs: Object.keys(wal.d).length }, tabA_n: A.E.kept.n, s1: [s1(B), await row('s1')], b1: [has(B, 'b1'), await row('b1')] }));
  ok(s1(B) === 'corrected in tab B' && (await row('s1')) === 'corrected in tab B' && has(B, 'b1') && (await row('b1')) !== 'none', '(setup) tab B\'s correction and session are in tab B and the account');
  // Tab A back to the front, 30 s later.
  const pushes0 = C.calls.filter(c => c.who === 'A' && c.name === 'push').length;
  clock.t += 30000;
  A.thaw();
  A.vis('visible');
  for (let k = 0; k < 50; k++) await turn();
  await A.settle();
  for (let k = 0; k < 50; k++) await turn();
  const pushes = C.calls.filter(c => c.who === 'A' && c.name === 'push').slice(pushes0).flatMap(c => c.keys);
  note('tab A after it came back:', JSON.stringify({ cannotReachItsLog: A.E.device.away === true, errors: A.errors().slice(-2), s1: s1(A), b1: has(A, 'b1'), sentToTheAccount: pushes.filter(k => !/^session\/h\d+$/.test(k)).concat(pushes.some(k => /^session\/h\d+$/.test(k)) ? [pushes.filter(k => /^session\/h\d+$/.test(k)).length + ' of the older fortnights\' sessions'] : []), account: { s1: await row('s1'), b1: await row('b1') } }));
  // RC52-3: right after tab A comes back, before either tab syncs again: the account holds tab B's correction and session.
  const now = { s1: await row('s1'), b1: await row('b1') };
  ok(now.s1 === 'corrected in tab B' && now.b1 !== 'deleted', 'right after tab A comes back, the account still holds tab B\'s correction and session: tab A sent nothing decided on its older log', now);
  // Tab B syncs on; then both tabs are closed and the app opened again.
  for (let i = 0; i < 2; i++) { clock.t += 61000; await B.tick(); await B.sync(); await turn(); }
  note('tab B synced on:', JSON.stringify({ s1: s1(B), b1: has(B, 'b1'), olderSessions: nH(B), inRecentlyDeleted: B.state().trash.map(t => t.id).slice(0, 5), account: { s1: await row('s1'), b1: await row('b1'), h0: await row('h0') }, toastsB: B.toasts.slice(-2) }));
  ok(s1(B) === 'corrected in tab B', 'tab B keeps its correction of s1', s1(B));
  ok(has(B, 'b1'), 'tab B keeps the session it logged', B.state().trash.some(t => t.id === 'b1') ? 'in Recently deleted' : 'gone');
  ok((await row('s1')) === 'corrected in tab B' && (await row('b1')) !== 'deleted', 'the account keeps them', { s1: await row('s1'), b1: await row('b1') });
  ok(nH(B) === nH(A) || nH(B) > 0, 'tab B keeps the older sessions', nH(B));
  const P2 = await phoneOf(dir, { name: 'A2', clock, seed: 313, storage: G.ls }).start(); P2.signIn(C); await P2.sync(); clock.t += 61000; await P2.tick(); await P2.sync();
  ok(s1(P2) === 'corrected in tab B' && has(P2, 'b1'), 'the app opened again holds them', { s1: s1(P2), b1: has(P2, 'b1'), olderSessions: nH(P2) });
  console.log(fails ? `${fails} FAILED on ${dir}` : `ALL PASS on ${dir}`);
  process.exit(fails ? 1 : 0);
})().catch(e => { console.log('crashed', e && e.stack || e); process.exit(2); });
