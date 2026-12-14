// NEW-305: two tabs of one phone, the write-ahead copy near its size. Tab B's save is one localStorage cannot take (a
// value longer than it keeps): it goes to the database alone (logstore.ts bulkWrite). While it is on its way,
// tab A logs a session, x1, in the same half-month. Tab B's database write ends and it publishes its write in the copy
// (bulkDone), before tab A's storage event reaches it. Then the lifter corrects s3's note again in tab B.
// Asked: x1 stays in both tabs, on the phone and, signed in, in the account.
//   node bulk_consumes.js <source dir|-> [local|rows|docs] [noroom]
// `noroom`: storage refuses even the smaller copy the write is published in: the save says it is not saving, and is made
// once there is room, nothing lost.
const path = require('path');
const STACK = /tests[\\/]repro$/.test(__dirname) ? path.join(__dirname, '..', '..') : (process.env.IRONLOG_STACK || '/home/claude/rc53/wt-82f107b');
const { phoneOf, accountOf, tabGroup } = require(path.join(STACK, 'tests', 'sim'));
const { mkSession } = require(path.join(STACK, 'tests', 'simlib'));
const HOW = process.argv[3] || 'rows';
const dir = process.argv[2] && process.argv[2] !== '-' ? path.resolve(process.argv[2]) : STACK;
let fails = 0;
const ok = (c, what, extra) => { if (!c) fails++; console.log((c ? 'ok   ' : 'FAIL ') + what + (c || extra === undefined ? '' : '  -> ' + JSON.stringify(extra))); return !!c; };
const note = (...a) => console.log('note', ...a);
const turn = () => new Promise(r => setImmediate(r));
const turns = async n => { for (let k = 0; k < n; k++) await turn(); };
(async () => {
  const { rowsDb } = require(path.join(STACK, 'tests', 'rowsdb'));
  const R = await rowsDb();
  const C = accountOf({ rows: { R, name: 'rc54b' } });
  const clock = { t: Date.UTC(2026, 11, 8, 10) };
  const G = tabGroup();
  const A = await phoneOf(dir, { name: 'A', clock, seed: 411, group: G }).start(S => { S.sessions.push(mkSession('s1', '2026-11-16'), mkSession('s3', '2026-10-27')); S.settings.onboarded = true; });
  const acct = HOW !== 'local';
  if (acct) { clock.t += 2000; await A.tick(); A.signIn(C); await A.sync(); await A.settle(); }
  if (HOW === 'rows') { ok(await A.E.switchNow(), '(setup) the account switched to its rows'); await A.sync(); }
  const walLen = () => (G.ls.get(A.E.KEY + '.wal') || '').length;
  // Weeks of use: older fortnights written one by one, until the write-ahead copy is near its size (262,144 characters).
  for (let i = 0; i < 40 && walLen() <= 236000; i++) {
    A.E.act(() => { const S = A.state(); A.E.setState(A.E.normalize({ ...S, sessions: [...S.sessions, mkSession('h' + i, new Date(Date.UTC(2025, 0, 3) + i * 16 * 864e5).toISOString().slice(0, 10), 'n'.repeat(12000))] })); });
    await turns(5);
    if (!A.inDb()) break;
  }
  if (acct) { clock.t += 5000; await A.tick(); await A.sync(); await A.settle(); }
  const B = await phoneOf(dir, { name: 'B', clock, seed: 412, group: G }).start();
  if (acct) { B.signIn(C); await B.sync(); for (let i = 0; i < 2; i++) { clock.t += 61000; for (const P of [A, B]) { await P.tick(); await P.sync(); } await turn(); } }
  await turns(40);
  const nt = (P, id) => (P.state().sessions.find(x => x.id === id) || {}).notes;
  const has = (P, id) => P.state().sessions.some(x => x.id === id);
  note('build', A.E.DISPLAY_VERSION, 'log in a database:', A.inDb(), 'write-ahead copy:', walLen());
  // Tab B: s3's note corrected with a long note; localStorage refuses the copy, so the write goes to the database alone.
  clock.t += 3000;
  const noroom = process.argv[4] === 'noroom';
  B.full = noroom ? 20 : 240000;
  B.edit(S => { S.sessions.find(x => x.id === 's3').notes = 'first in tab B ' + 'm'.repeat(30000); });
  if (noroom) { ok(!B.E.device.ok, 'with no room for the copy, tab B says its log is not saving', B.E.device.ok); B.full = false; }
  note('copy after tab B\'s write (unchanged when it went to the database alone):', walLen(), 'saved state ok:', B.E.device.ok);
  // Tab A logs x1 in s3's half-month meanwhile.
  A.E.act(() => { const S = A.state(); A.E.setState(A.E.normalize({ ...S, sessions: [...S.sessions, mkSession('x1', '2026-10-29', 'logged in tab A')] })); });
  // Tab B's database answer comes before tab A's storage event: its storage events are held meanwhile.
  B.freeze();
  await turns(60);
  // `sent`: tab A saves x1 to the account before tab B's storage events come.
  if (process.argv[4] === 'sent' && acct) { clock.t += 2000; await A.tick(); await A.sync(); await turns(20); note('x1 sent from tab A:', await (async () => { const r = (await C.rows()).find(x => x.kind === 'session' && x.id === 'x1'); return HOW === 'rows' ? (r ? (r.body == null ? 'deleted' : 'held') : 'none') : 'docs'; })()); }
  note('tab A logged x1:', JSON.stringify({ wal: walLen(), A: has(A, 'x1'), B: has(B, 'x1') }));
  B.thaw();
  await turns(40);
  note('tab B heard tab A\'s save:', JSON.stringify({ B: has(B, 'x1') }));
  ok(/^first in tab B/.test(nt(A, 's3') || '') && /^first in tab B/.test(nt(B, 's3') || ''), 'tab B\'s first correction, written to the database alone, is in both tabs', [String(nt(A, 's3')).slice(0, 20), String(nt(B, 's3')).slice(0, 20)]);
  // The lifter corrects s3's note again in tab B.
  clock.t += 3000;
  B.edit(S => { S.sessions.find(x => x.id === 's3').notes = 'again in tab B'; });
  await turns(40);
  note('after tab B\'s second correction:', JSON.stringify({ A: has(A, 'x1'), B: has(B, 'x1'), s3: [String(nt(A, 's3')).slice(0, 20), String(nt(B, 's3')).slice(0, 20)] }));
  if (acct) for (let i = 0; i < 3; i++) { clock.t += 61000; for (const P of [A, B]) { await P.tick(); await P.sync(); await turns(20); } }
  const row = async id => { if (HOW === 'rows') { const r = (await C.rows()).find(x => x.kind === 'session' && x.id === id); return r ? (r.body == null ? 'deleted' : 'held') : 'none'; } const all = C.all('u'); const s = Object.values(all).filter(d => d && Array.isArray(d.sessions)).flatMap(d => d.sessions).find(x => x.id === id); return s ? 'held' : 'none'; };
  const acc = acct ? await row('x1') : 'n/a';
  note('then:', JSON.stringify({ A: has(A, 'x1'), B: has(B, 'x1'), account: acc, s3: [String(nt(A, 's3')).slice(0, 20), String(nt(B, 's3')).slice(0, 20)], inRecentlyDeleted: [A.state().trash.some(t => t.id === 'x1'), B.state().trash.some(t => t.id === 'x1')], toasts: [A.toasts.slice(-1), B.toasts.slice(-1)] }));
  ok(has(A, 'x1'), 'tab A keeps the session it logged', A.state().trash.some(t => t.id === 'x1') ? 'in Recently deleted' : 'gone');
  ok(has(B, 'x1'), 'tab B holds it too', B.state().trash.some(t => t.id === 'x1') ? 'in Recently deleted' : 'gone');
  ok(nt(A, 's3') === 'again in tab B' && nt(B, 's3') === 'again in tab B', 'both tabs hold s3 as last corrected', [String(nt(A, 's3')).slice(0, 20), String(nt(B, 's3')).slice(0, 20)]);
  if (acct) ok(acc === 'held', 'the account holds x1', acc);
  const P2 = await phoneOf(dir, { name: 'A2', clock, seed: 413, storage: G.ls }).start();
  if (acct) { P2.signIn(C); await P2.sync(); clock.t += 61000; await P2.tick(); await P2.sync(); }
  ok(has(P2, 'x1'), 'the app opened again holds x1', { x1: has(P2, 'x1'), s3: nt(P2, 's3') });
  console.log(fails ? `${fails} FAILED on ${dir} (${HOW})` : `ALL PASS on ${dir} (${HOW})`);
  process.exit(fails ? 1 : 0);
})().catch(e => { console.log('crashed', e && e.stack || e); process.exit(2); });
