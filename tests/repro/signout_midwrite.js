// RC58-1: tab B frozen with a write of the documents on its way (its answer not yet back), tab A signing out (the
// log removed) and in again meanwhile; B thawed hears what it missed (the sign-out, the notes of the later logs, the
// emptied log, the sign-in) before its write's answer comes back. Asked: the account, both tabs and the app opened
// again keep s1..s4 (s1 with the note typed in B).
//   node signout_midwrite.js <source dir|-> [deaf] [rows] [aread=held|done] [lat=60] [cap=262144]
const path = require('path');
const L = require('./signlib');
const src0 = process.argv[2] && process.argv[2] !== '-' ? path.resolve(process.argv[2]) : path.join(__dirname, '..', '..');
const arg = k => process.argv.includes(k);
const opt = Object.fromEntries(process.argv.slice(3).filter(a => a.includes('=')).map(a => a.split('=')));
const LAT = Number(opt.lat || 60), CAP = Number(opt.cap || 262144), DEAF = arg('deaf'), AREAD = opt.aread || 'held', ROWS = arg('rows');
const dir = L.sourceOf(src0, CAP);
(async () => {
  const R = ROWS ? await require(path.join(__dirname, '..', 'rowsdb')).rowsDb() : null;
  const C = L.accountOf(R ? { rows: { R, name: 'rc58mw' } } : {});
  const clock = { t: Date.UTC(2026, 11, 8, 10) };
  const until = L.untilOf(clock, LAT);
  const G = L.tabGroup();
  const A = L.wire(await L.phoneOf(dir, { name: 'A', clock, seed: 811, group: G }).start(S => { for (const [id, d] of [['s1', '2026-11-16'], ['s2', '2026-11-03'], ['s3', '2026-10-27'], ['s4', '2026-10-20']]) S.sessions.push(L.mkSession(id, d)); S.settings.onboarded = true; S.settings.userName = 'start'; }), C);
  clock.t += 2000; await A.tick();
  await until(A, L.signIn(A, 'u')); await until(A, A.sync()); await until(A, A.settle());
  if (ROWS) { if (!(await A.E.switchNow())) throw new Error('no switch'); await until(A, A.sync()); }
  const B = L.wire(await L.phoneOf(dir, { name: 'B', clock, seed: 812, group: G }).start(), C);
  B.show(); await until(B, B.starting); await until(B, B.sync());
  for (let i = 0; i < 2; i++) { clock.t += 61000; for (const T of [A, B]) { await until(T, T.tick()); await until(T, T.sync()); } await L.turns(30); }
  const slow = async () => { for (let i = 0; i < LAT; i++) await L.turn(); };
  for (const T of [A, B]) T.hook = slow;
  const before = ROWS ? await L.rowIds(C) : L.acctIds(C);
  L.note('build', A.E.DISPLAY_VERSION, DEAF ? 'B deaf' : 'B hears', "A's first read", AREAD, 'lat', LAT, 'cap', CAP);
  L.ok(before.length === 4, '(setup) the account holds s1..s4', before);
  // A in the background; the lifter in B types a note on s1; B's send of it goes out and is held after the account took it.
  A.vis('hidden'); await until(A, A.settle()); await L.turns(30); A.freeze();
  B.vis('visible');
  let held = false, open; const gate = new Promise(r => { open = r; });
  B.hook = async (kind, when) => { await slow(); if (!held && kind === (ROWS ? 'rows-push' : 'set') && when === 'after') { held = true; await gate; } };
  B.edit(S => { const s = S.sessions.find(x => x.id === 's1'); s.notes = 'typed in B'; });
  clock.t += 2000; B.fire();
  for (let i = 0; i < 3000 && !held; i++) { await L.turn(); if (i % 100 === 99) { clock.t += 1000; B.fire(); } }
  L.ok(held, "(setup) B's write of s1's document is on its way, the account having taken it");
  const rowNote = async id => { const r = (await C.rows()).find(x => x.kind === 'session' && x.id === id); if (!r) return null; const gone = r.gone_saw !== null && r.gone_saw === r.t && r.gone_saw_dev === r.dev; return gone || r.body == null ? null : JSON.parse(r.body).notes; };
  const acctS1 = () => { if (ROWS) return lastRowS1; const all = C.all('u'); const s = Object.values(all).flatMap(d => (d && Array.isArray(d.sessions) ? d.sessions : [])).find(x => x.id === 's1'); return s ? s.notes : null; };
  let lastRowS1 = ROWS ? await rowNote('s1') : null;
  L.note('the account holds s1 as', JSON.stringify(acctS1()));
  // The lifter goes to A: B hidden and frozen with its answer on its way.
  B.vis('hidden'); await L.turns(5); B.freeze();
  clock.t += 3000;
  A.thaw(); A.show(); await L.turns(60);
  await until(A, A.settle());
  L.note('A shown:', JSON.stringify({ log: L.ids(A), s1: (A.state().sessions.find(x => x.id === 's1') || {}).notes }));
  // A: Sign Out (the log removed), then Sign In again.
  clock.t += 5000;
  A.hook = slow;
  const gone = await (async () => { let r; await until(A, (async () => { r = await L.signOut(A, true); })()); return r; })();
  await L.turns(60);
  L.note('A signed out, the log removed:', gone, 'its log', JSON.stringify(L.ids(A)), 'notes', JSON.stringify({ acct: (A.notes() || {}).acct, ep: (A.notes() || {}).ep }));
  clock.t += 20000;
  let aheld = false, aopen; const agate = new Promise(r => { aopen = r; });
  A.hook = async (kind, when) => { await slow(); if (AREAD === 'held' && !aheld && kind === 'list' && when === 'before') { aheld = true; await agate; } };
  const signing = L.signIn(A, 'u');
  if (AREAD === 'held') { for (let i = 0; i < 3000 && !aheld; i++) { await L.turn(); if (i % 30 === 29) { clock.t += 1000; A.fire(); } } L.ok(aheld, "(setup) A's first read is on its way"); }
  else { await until(A, signing); await until(A, A.settle()); }
  L.note('A signing in: notes', JSON.stringify({ acct: (A.notes() || {}).acct, ep: (A.notes() || {}).ep, docs: Object.keys((A.notes() || {}).meta || {}).length }), 'log', JSON.stringify(L.ids(A)));
  // The lifter goes to B: thawed (hearing what it missed, unless deaf), shown; its write's answer then comes back.
  A.vis('hidden'); await L.turns(10); A.freeze();
  clock.t += 4000;
  if (DEAF) B.heard.length = 0;
  B.thaw(); B.show();
  await L.turns(20);
  open();
  await L.turns(200);
  if (B.starting) await until(B, B.starting);
  for (let i = 0; i < 3; i++) { clock.t += 3000; await until(B, B.tick()); await L.turns(40); }
  await until(B, B.settle());
  L.note('B shown, its answer in:', JSON.stringify({ on: B.E.cloud.on, status: B.E.cloud.status, log: L.ids(B), acct: B.E.cloud.acct, notesDocs: Object.keys(B.E.cloud.meta), account: ROWS ? await L.rowIds(C) : L.acctIds(C) }));
  // Back to A: its read comes back; then both tabs shown and synced in turn.
  B.vis('hidden'); await until(B, B.settle()); await L.turns(30); B.freeze();
  clock.t += 5000; A.thaw(); if (aopen) aopen(); A.hook = slow; A.show(); await until(A, signing); await L.turns(60);
  B.thaw(); B.show(); await L.turns(60);
  for (let i = 0; i < 4; i++) { clock.t += 61000; for (const T of [A, B]) { await until(T, T.tick()); await until(T, T.sync()); await L.turns(40); } }
  if (ROWS) lastRowS1 = await rowNote('s1');
  const after = ROWS ? await L.rowIds(C) : L.acctIds(C);
  L.note('the end:', JSON.stringify({ account: after, s1: acctS1(), A: L.ids(A), B: L.ids(B), statusA: A.E.cloud.status, statusB: B.E.cloud.status, toastsA: A.toasts.slice(-3), toastsB: B.toasts.slice(-3) }));
  L.ok(JSON.stringify(after) === JSON.stringify(before), 'the account keeps s1..s4', after);
  L.ok(JSON.stringify(L.ids(A)) === JSON.stringify(before) && JSON.stringify(L.ids(B)) === JSON.stringify(before), 'both tabs hold s1..s4', [L.ids(A), L.ids(B)]);
  L.ok(acctS1() === 'typed in B', "s1 keeps the note typed in B", acctS1());
  const A2 = L.wire(await L.phoneOf(dir, { name: 'A2', clock, seed: 813, storage: G.ls }).start(), C);
  A2.show(); if (A2.starting) await until(A2, A2.starting); await until(A2, A2.sync());
  L.ok(JSON.stringify(L.ids(A2)) === JSON.stringify(before), 'the app opened again holds s1..s4', L.ids(A2));
  console.log(L.failed() ? `${L.failed()} FAILED on ${src0}` : `ALL PASS on ${src0}`);
  process.exit(L.failed() ? 1 : 0);
})().catch(e => { console.log('crashed', e && e.stack || e); process.exit(2); });
