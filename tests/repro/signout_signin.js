// RC57-1: Sign Out (remove) and Sign In again to the same account in tab A, while tab B, in the background, hears
// none of it (frozen deaf, the RC55/RC56 model), and the lifter goes to tab B while A's first read of the account after
// the sign-in is still on its way.
//   h1: B's sync was on all along (it never heard the sign-out): shown, it takes in A's emptied log and syncs.
//   h2: B was shown once while signed out (its read refused as Signed out, its sync off), then A signed in; shown
//       again, B starts its sync (account.ts) with the notes it held.
//   hears: B hears what it missed, in order (the control).
//   done: A's first read has come back before the lifter goes to B (the control).
// Asked: the account, both tabs and the app opened again hold s1..s4.
//   rows: the account's rows decide. fail: A's first read gets no answer, and the lifter goes to B a minute later.
//   node signout_signin.js <source dir|-> <h1|h2> [rows] [fail] [hears] [done] [cap=4096] [lat=60]
const path = require('path');
const L = require('./signlib');
const src0 = process.argv[2] && process.argv[2] !== '-' ? path.resolve(process.argv[2]) : path.join(__dirname, '..', '..');
const MODE = process.argv[3] || 'h1';
const arg = k => process.argv.includes(k);
const opt = Object.fromEntries(process.argv.slice(4).filter(a => a.includes('=')).map(a => a.split('=')));
const CAP = Number(opt.cap || 4096), LAT = Number(opt.lat || 60);
const HEARS = arg('hears'), DONE = arg('done'), ROWS = arg('rows'), FAILREAD = arg('fail');
const dir = L.sourceOf(src0, CAP);
(async () => {
  const R = ROWS ? await require(path.join(__dirname, '..', 'rowsdb')).rowsDb() : null;
  const C = L.accountOf(R ? { rows: { R, name: 'rc57sh' + MODE + HEARS + DONE } } : {});
  const acctNow = async () => (ROWS ? L.rowIds(C) : L.acctIds(C));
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
  L.note('build', A.E.DISPLAY_VERSION, ROWS ? 'rows decide' : 'documents decide', MODE, HEARS ? 'B hears' : 'B deaf', DONE ? "A's read back first" : "A's read on its way", 'lat', LAT);
  const before = await acctNow();
  L.ok(before.length === 4, '(setup) the account holds s1..s4', before);
  // The lifter in A; B in the background.
  B.vis('hidden'); await until(B, B.settle()); await L.turns(30); B.freeze();
  clock.t += 5000;
  await until(A, L.signOut(A, true)); await L.turns(60);
  L.note('A signed out: its log', JSON.stringify(L.ids(A)), 'notes', JSON.stringify({ acct: (A.notes() || {}).acct, ep: (A.notes() || {}).ep }));
  const toB = async () => {
    clock.t += 4000;
    if (!HEARS) B.heard.length = 0;
    B.thaw(); B.show(); await L.turns(40);
    if (B.starting) await until(B, B.starting);
    for (let i = 0; i < 3; i++) { clock.t += 3000; await until(B, B.tick()); await L.turns(40); }
    await until(B, B.settle());
  };
  if (MODE === 'h2') {
    // The lifter looks at tab B while signed out; then back to A.
    A.vis('hidden'); await L.turns(30); A.freeze();
    clock.t += 30000;
    await toB();
    L.note('B, shown while signed out:', JSON.stringify({ on: B.E.cloud.on, status: B.E.cloud.status, log: L.ids(B), acct: B.E.cloud.acct, ep: B.E.notesEpNow() }));
    B.vis('hidden'); await until(B, B.settle()); await L.turns(30); B.freeze();
    clock.t += 5000; A.thaw(); A.show(); await L.turns(60);
  }
  // Tab A: Sign In again to the same account, typed in.
  clock.t += 30000;
  let held = false, open; const gate = new Promise(r => { open = r; });
  A.hook = async (kind, when) => { await slow(); if (!DONE && !FAILREAD && !held && kind === 'list' && when === 'before') { held = true; await gate; } };
  // fail: A's first read gets no answer (a weak signal); the lifter goes to tab B a minute later.
  if (FAILREAD) { A.drop = { kind: 'list', when: 'before', n: 1 }; held = true; }
  const signing = L.signIn(A, 'u');
  if (FAILREAD) { await until(A, signing); clock.t += 60000; }
  for (let i = 0; i < 2000 && !held && !DONE; i++) { await L.turn(); if (i % 30 === 29) { clock.t += 1000; A.fire(); } }
  if (DONE) await until(A, signing);
  else L.ok(held, "(setup) A's first read of the account is on its way");
  L.note('A signing in: notes', JSON.stringify({ acct: (A.notes() || {}).acct, ep: (A.notes() || {}).ep, docs: Object.keys((A.notes() || {}).meta || {}).length }), 'log', JSON.stringify(L.ids(A)));
  // The lifter goes to tab B.
  A.vis('hidden'); await L.turns(10); A.freeze();
  B.hook = slow;
  await toB();
  L.note('B shown:', JSON.stringify({ on: B.E.cloud.on, status: B.E.cloud.status, log: L.ids(B), acct: B.E.cloud.acct, ep: B.E.notesEpNow(), account: await acctNow() }));
  // Back to A: its read comes back.
  B.vis('hidden'); await until(B, B.settle()); await L.turns(30); B.freeze();
  clock.t += 5000; A.thaw(); open(); A.hook = slow; A.show(); await until(A, signing); await L.turns(60);
  if (FAILREAD) L.note('A, its first read failed:', JSON.stringify({ status: A.E.cloud.status }));
  // The end: both tabs shown in turn and synced.
  B.thaw(); B.show(); await L.turns(60);
  for (let i = 0; i < 4; i++) { clock.t += 61000; for (const T of [A, B]) { await until(T, T.tick()); await until(T, T.sync()); await L.turns(40); } }
  const after = await acctNow();
  L.note('the end:', JSON.stringify({ account: after, A: L.ids(A), B: L.ids(B), statusA: A.E.cloud.status, statusB: B.E.cloud.status, errA: A.errors().slice(-3), errB: B.errors().slice(-3), toastsB: B.toasts.slice(-3) }));
  L.ok(JSON.stringify(after) === JSON.stringify(before), 'the account keeps s1..s4', after);
  L.ok(JSON.stringify(L.ids(A)) === JSON.stringify(before) && JSON.stringify(L.ids(B)) === JSON.stringify(before), 'both tabs hold s1..s4', [L.ids(A), L.ids(B)]);
  const A2 = L.wire(await L.phoneOf(dir, { name: 'A2', clock, seed: 813, storage: G.ls }).start(), C);
  A2.show(); if (A2.starting) await until(A2, A2.starting); await until(A2, A2.sync());
  L.ok(JSON.stringify(L.ids(A2)) === JSON.stringify(before), 'the app opened again holds s1..s4', L.ids(A2));
  const tag = `${MODE}${ROWS ? ', rows' : ''}${HEARS ? ', hears' : ''}${DONE ? ', done' : ''}${FAILREAD ? ', first read failed' : ''}`;
  console.log(L.failed() ? `${L.failed()} FAILED on ${src0} (${tag})` : `ALL PASS on ${src0} (${tag})`);
  process.exit(L.failed() ? 1 : 0);
})().catch(e => { console.log('crashed', e && e.stack || e); process.exit(2); });
