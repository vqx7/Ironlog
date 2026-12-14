// RC52: two tabs of one phone, the rows deciding. Tab A in the background (frozen, hearing nothing) loses its
// database connection (WebKit's "Connection to Indexed Database server lost"). Tab B corrects s1's note and saves enough
// that its write tidies the write-ahead copy (so tab A is behind), and syncs. Tab A comes back to the front: its
// visibility handler finds it behind and reads the database (which fails: storage.ts logLost), and, its last pull over
// 20 s old, starts a pull (sync.ts onVisibility). Does anything of tab A reach the account after it can no longer read
// its log, and does tab B's correction stand?
//   node tests/repro/lost_inflight.js <source dir|-> [lost|control]   (control: tab A's connection kept)
const path = require('path');
const STACK = path.join(__dirname, '..', '..');
const { phoneOf, accountOf, tabGroup } = require(path.join(STACK, 'tests', 'sim'));
const { mkSession } = require(path.join(STACK, 'tests', 'simlib'));
const dir = process.argv[2] && process.argv[2] !== '-' ? path.resolve(process.argv[2]) : STACK;
const HOW = process.argv[3] || 'lost';
let fails = 0;
const ok = (c, what, extra) => { if (!c) fails++; console.log((c ? 'ok   ' : 'FAIL ') + what + (c || extra === undefined ? '' : '  -> ' + JSON.stringify(extra))); return !!c; };
const note = (...a) => console.log('note', ...a);
const turn = () => new Promise(r => setImmediate(r));
const big = (i) => mkSession('h' + i, new Date(Date.UTC(2025, 0, 3) + i * 16 * 864e5).toISOString().slice(0, 10), 'n'.repeat(12000));
(async () => {
  const { rowsDb } = require(path.join(STACK, 'tests', 'rowsdb'));
  const R = await rowsDb();
  const C = accountOf({ rows: { R, name: 'rc52a' } });
  const clock = { t: Date.UTC(2026, 11, 8, 10) };
  const G = tabGroup();
  const A = await phoneOf(dir, { name: 'A', clock, seed: 301, group: G }).start(S => { S.sessions.push(mkSession('s1', '2026-11-16'), mkSession('s2', '2026-11-03')); S.settings.onboarded = true; });
  clock.t += 2000; await A.tick(); A.signIn(C); await A.sync();
  await A.settle(); ok(await A.E.switchNow(), '(setup) the account switched to its rows'); await A.sync();
  const B = await phoneOf(dir, { name: 'B', clock, seed: 302, group: G }).start(); B.signIn(C); await B.sync();
  for (let i = 0; i < 3; i++) { clock.t += 61000; for (const P of [A, B]) { await P.tick(); await P.sync(); } await turn(); }
  const s1 = P => (P.state().sessions.find(x => x.id === 's1') || {}).notes;
  const rowS1 = async () => { const r = (await C.rows()).find(x => x.kind === 'session' && x.id === 's1'); return r ? (JSON.parse(r.body || 'null') || {}).notes : null; };
  ok(s1(A) === 'start' && s1(B) === 'start' && (await rowS1()) === 'start', '(setup) both tabs and the account hold s1 as it started', [s1(A), s1(B), await rowS1()]);
  // Tab A to the background, and its database connection lost.
  A.freeze();
  if (HOW === 'lost') A.E.kept.db.transaction = () => { throw new DOMException('Connection to Indexed Database server lost. Refresh the page to try again', 'UnknownError'); };
  // Tab B: s1's note corrected, then weeks of sessions written one by one (its writes go past the write-ahead copy's size, so it is tidied).
  clock.t += 5000;
  B.edit(S => { S.sessions.find(x => x.id === 's1').notes = 'corrected in tab B'; });
  await turn(); await B.tick();
  for (let i = 0; i < 30; i++) { B.E.act(() => { const S = B.state(); B.E.setState(B.E.normalize({ ...S, sessions: [...S.sessions, big(i)] })); }); for (let k = 0; k < 5; k++) await turn(); }
  for (let k = 0; k < 20; k++) await turn();
  clock.t += 5000; await B.tick(); await B.sync(); await B.settle();
  const wal = JSON.parse(G.ls.get(B.E.KEY + '.wal'));
  note('the write-ahead copy after tab B\'s writes:', JSON.stringify({ n: wal.n, from: wal.from, docs: Object.keys(wal.d).length, tabA_n: A.E.kept.n }));
  ok(s1(B) === 'corrected in tab B' && (await rowS1()) === 'corrected in tab B', '(setup) tab B\'s correction is in tab B and the account', [s1(B), await rowS1()]);
  const pushesA0 = C.calls.filter(c => c.who === 'A' && c.name === 'push').length;
  const seenPush = [];
  { const rws = A.E.cloud.db.rows; const p0 = rws.push; rws.push = async (rows, top) => { const ans = await p0(rows, top); seenPush.push({ rows: rows.filter(r => r.id === 's1' || r.id === 'h0').map(r => ({ id: r.id, body: r.body == null ? null : (JSON.parse(r.body).notes || '').slice(0, 20), t: r.t, a: r.a, over_t: r.over_t, gone_good: r.gone_good, gone_t: r.gone_t })), ans: JSON.stringify(ans).slice(0, 300) }); return ans; }; }
  // Tab A back to the front, 30 s after its last pull: its visibility handler runs (sync.ts onVisibility).
  clock.t += 30000;
  A.thaw();
  A.vis('visible');
  for (let k = 0; k < 50; k++) await turn();
  await A.settle();
  for (let k = 0; k < 50; k++) await turn();
  const pushesA = C.calls.filter(c => c.who === 'A' && c.name === 'push').slice(pushesA0);
  note('tab A after it came back:', JSON.stringify({ away: A.E.device.away, ok: A.E.device.ok, boot: A.E.device.boot, s1: s1(A), errors: A.errors().slice(-3), pushes: pushesA.map(p => p.keys) }));
  note('tab A\'s pushes (s1, h0):', JSON.stringify(seenPush));
  { const rn = JSON.parse(G.ls.get(A.E.KEY + '.rownotes') || 'null'); note('the rows\' notes as stored after tab A came back:', JSON.stringify({ n: rn && rn.n, s1: rn && rn.rows && String(rn.rows['session/s1']).slice(0, 60), h0: rn && rn.rows && String(rn.rows['session/h0']).slice(0, 60) })); }
  if (HOW === 'lost') ok(A.E.device.away === true, '(setup) tab A cannot read its log and is marked so (logLost)', A.E.device.away);
  ok(!pushesA.length, 'tab A, which could not read its log, sends nothing to the account after it came back', pushesA.map(p => p.keys));
  // Tab B syncs again; then the app is opened again (both tabs closed).
  for (let i = 0; i < 2; i++) { clock.t += 61000; await B.tick(); await B.sync(); await turn(); }
  const hB = B.state().sessions.filter(x => /^h\d+$/.test(x.id)).length;
  const hTrashB = B.state().trash.filter(t => /^h\d+$/.test(t.id)).length;
  const hRows = (await C.rows()).filter(x => x.kind === 'session' && /^h\d+$/.test(x.id));
  note('after tab B synced again:', JSON.stringify({ tabB: s1(B), account: await rowS1(), sessionsB_h: hB, trashB_h: hTrashB, rows_h: hRows.length, rows_h_withBody: hRows.filter(x => x.body != null).length, toastsB: B.toasts.slice(-2) }));
  ok(hB === 30, 'tab B keeps the 30 sessions it logged', { sessions: hB, inRecentlyDeleted: hTrashB });
  ok(s1(B) === 'corrected in tab B', 'tab B keeps its correction of s1', s1(B));
  ok((await rowS1()) === 'corrected in tab B', 'the account keeps tab B\'s correction of s1', await rowS1());
  const P2 = await phoneOf(dir, { name: 'A2', clock, seed: 303, storage: G.ls }).start(); P2.signIn(C); await P2.sync(); clock.t += 61000; await P2.tick(); await P2.sync();
  ok(s1(P2) === 'corrected in tab B', 'the app opened again holds tab B\'s correction', s1(P2));
  const h2 = P2.state().sessions.filter(x => /^h\d+$/.test(x.id)).length;
  ok(h2 === 30, 'the app opened again holds the 30 sessions logged in tab B', { sessions: h2, inRecentlyDeleted: P2.state().trash.filter(t => /^h\d+$/.test(t.id)).length });
  console.log(fails ? `${fails} FAILED on ${dir} (${HOW})` : `ALL PASS on ${dir} (${HOW})`);
  process.exit(fails ? 1 : 0);
})().catch(e => { console.log('crashed', e && e.stack || e); process.exit(2); });
