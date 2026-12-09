// NEW-307: two tabs of one phone, signed in. Weeks of use have filled the write-ahead copy near its size. Tab A goes to
// the background (frozen, hearing nothing). In tab B the lifter corrects s1's note and logs a session (b1); tab B's
// write tidies the copy, so tab A is behind, and tab B syncs. Tab A comes back to the front: it reads tab B's documents
// from the database (save.ts 'reading'), and the lifter corrects s1's note there before that read is in. Tab B's
// storage events come meanwhile, its notes among them.
// Asked: tab A's correction, the later, is kept in both tabs, the account and the app opened again, as the later of two
// edits made in two tabs always is; tab B's session stays.
// `hide` (NEW-308): tab A goes to the background again before its read is in, and the lifter corrects s1 in tab B after
// it, then goes back to tab A: tab B's correction, now the later, is kept.
//   node tests/repro/notes_before_log.js <source dir|-> [rows|docs] [hide]
const path = require('path');
const STACK = path.join(__dirname, '..', '..');
const { phoneOf, accountOf, tabGroup } = require(path.join(STACK, 'tests', 'sim'));
const { mkSession } = require(path.join(STACK, 'tests', 'simlib'));
const dir = process.argv[2] && process.argv[2] !== '-' ? path.resolve(process.argv[2]) : STACK;
const HOW = process.argv[3] || 'rows';
const HIDE = process.argv[4] === 'hide';
let fails = 0;
const ok = (c, what, extra) => { if (!c) fails++; console.log((c ? 'ok   ' : 'FAIL ') + what + (c || extra === undefined ? '' : '  -> ' + JSON.stringify(extra))); return !!c; };
const note = (...a) => console.log('note', ...a);
const turn = () => new Promise(r => setImmediate(r));
(async () => {
  const { rowsDb } = require(path.join(STACK, 'tests', 'rowsdb'));
  const R = await rowsDb();
  const C = accountOf({ rows: { R, name: 'n307' + HOW } });
  const clock = { t: Date.UTC(2026, 11, 8, 10) };
  const G = tabGroup();
  const A = await phoneOf(dir, { name: 'A', clock, seed: 711, group: G }).start(S => { S.sessions.push(mkSession('s1', '2026-11-16'), mkSession('s2', '2026-11-03')); S.settings.onboarded = true; });
  clock.t += 2000; await A.tick(); A.signIn(C); await A.sync();
  await A.settle(); if (HOW === 'rows') { ok(await A.E.switchNow(), '(setup) the account switched to its rows'); await A.sync(); }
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
  // Tab A to the background.
  A.freeze();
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
  // Tab A back to the front, 30 s later; the lifter corrects s1 there before its read of tab B's documents is in.
  clock.t += 30000;
  A.thaw();
  A.vis('visible');
  A.edit(S => { S.sessions.find(x => x.id === 's1').notes = 'corrected in tab A, later'; });
  if (HIDE) {
    // Tab A to the background again at once; 30 s later tab B corrects s1 again, the later edit now.
    A.vis('hidden'); A.freeze();
    clock.t += 30000;
    B.edit(S => { S.sessions.find(x => x.id === 's1').notes = 'corrected in tab B, last'; });
    // The lifter leaves tab B for tab A (not synced meanwhile: a tab frozen holding the rows' lock holds it until thawed, as iOS does).
    clock.t += 3000; B.vis('hidden');
    for (let k = 0; k < 50; k++) await turn();
    clock.t += 30000; A.thaw(); A.vis('visible'); B.vis('visible');
  }
  for (let k = 0; k < 50; k++) await turn();
  clock.t += 2000; await A.tick(); await A.settle();
  for (let k = 0; k < 50; k++) await turn();
  note('tab A after it came back:', JSON.stringify({ s1: [s1(A), s1(B)], b1: [has(A, 'b1'), has(B, 'b1')], toastsA: A.toasts.slice(-2) }));
  // Tab B syncs on; then both tabs are closed and the app opened again.
  for (let i = 0; i < 2; i++) { clock.t += 61000; await B.tick(); await B.sync(); await turn(); }
  note('tab B synced on:', JSON.stringify({ s1: s1(B), b1: has(B, 'b1'), olderSessions: nH(B), inRecentlyDeleted: B.state().trash.map(t => t.id).slice(0, 5), account: { s1: await row('s1'), b1: await row('b1'), h0: await row('h0') }, toastsB: B.toasts.slice(-2) }));
  const LATER = HIDE ? 'corrected in tab B, last' : 'corrected in tab A, later';
  ok(s1(A) === LATER && s1(B) === LATER, 'both tabs keep the later correction', [s1(A), s1(B)]);
  ok(has(A, 'b1') && has(B, 'b1'), 'both tabs keep the session tab B logged', [has(A, 'b1'), has(B, 'b1')]);
  if (HOW === 'rows') ok((await row('s1')) === LATER.slice(0, 24) && (await row('b1')) !== 'deleted', 'the account keeps them', { s1: await row('s1'), b1: await row('b1') });
  const P2 = await phoneOf(dir, { name: 'A2', clock, seed: 713, storage: G.ls }).start(); P2.signIn(C); await P2.sync(); clock.t += 61000; await P2.tick(); await P2.sync();
  ok(s1(P2) === LATER && has(P2, 'b1'), 'the app opened again holds them', { s1: s1(P2), b1: has(P2, 'b1') });
  console.log(fails ? `${fails} FAILED on ${dir} (${HOW}${HIDE ? ', hidden again' : ''})` : `ALL PASS on ${dir} (${HOW}${HIDE ? ', hidden again' : ''})`);
  process.exit(fails ? 1 : 0);
})().catch(e => { console.log('crashed', e && e.stack || e); process.exit(2); });
