// RC58-2: Sign Out (the log removed) and Sign In again to the same account in tab A, A's first read still on its
// way; tab B, in the background since before the sign-out and hearing none of it, is shown. B's sync takes the notes
// A stored (notesMoved): a first sign-in's, with none agreed. Asked: the account's routines are the ones it held (no
// second copy of the ready-made starter the sign-out left on the phone), B says nothing of edits made on two devices,
// and B never says synced while showing none of the account's sessions.
//   node signin_moved.js <source dir|-> <reading|quick|demo> [lat=60]
// reading: the write-ahead copy small (cap=4096, a larger log), so B reads A's documents from the database as shown.
// quick:   the copy as shipped; B shown within 20 s of its last pull (no pull on show), the lifter logs a weigh-in in B.
const path = require('path');
const L = require('./signlib');
const src0 = process.argv[2] && process.argv[2] !== '-' ? path.resolve(process.argv[2]) : path.join(__dirname, '..', '..');
const MODE = process.argv[3] || 'reading';
const opt = Object.fromEntries(process.argv.slice(4).filter(a => a.includes('=')).map(a => a.split('=')));
const LAT = Number(opt.lat || 60);
const CAP = MODE === 'quick' ? 262144 : 4096;
const dir = L.sourceOf(src0, CAP);
(async () => {
  const C = await L.accountNew('rc58mv' + MODE);
  const clock = { t: Date.UTC(2026, 11, 8, 10) };
  const until = L.untilOf(clock, LAT);
  const G = L.tabGroup();
  const A = L.wire(await L.phoneOf(dir, { name: 'A', clock, seed: 811, group: G }).start(S => { for (const [id, d] of [['s1', '2026-11-16'], ['s2', '2026-11-03'], ['s3', '2026-10-27'], ['s4', '2026-10-20']]) S.sessions.push(L.mkSession(id, d)); S.settings.onboarded = true; S.settings.userName = 'start'; }), C);
  clock.t += 2000; await A.tick();
  await until(A, L.signIn(A, 'u')); await until(A, A.sync()); await until(A, A.settle());
  const B = L.wire(await L.phoneOf(dir, { name: 'B', clock, seed: 812, group: G }).start(), C);
  B.show(); await until(B, B.starting); await until(B, B.sync());
  for (let i = 0; i < 2; i++) { clock.t += 61000; for (const T of [A, B]) { await until(T, T.tick()); await until(T, T.sync()); } await L.turns(30); }
  const slow = async () => { for (let i = 0; i < LAT; i++) await L.turn(); };
  for (const T of [A, B]) T.hook = slow;
  const routines = async () => ((await L.held(C)).core.routines || []).map(r => r.name + ' ' + r.id.slice(0, 6));
  const before = await routines();
  L.note('build', A.E.DISPLAY_VERSION, MODE, 'the account holds the routines', JSON.stringify(before), 'sessions', JSON.stringify(await L.rowIds(C)));
  // B pulls last, then the lifter goes to A (B hidden, frozen, deaf).
  await until(B, B.pull());
  B.vis('hidden'); await until(B, B.settle()); await L.turns(30); B.freeze();
  clock.t += MODE === 'quick' ? 3000 : 5000;
  await until(A, L.signOut(A, true)); await L.turns(60);
  if (MODE === 'demo') {
    // Signed out, the lifter loads the demo data in A (demo.ts demoLoad: the notes forgotten, sessions tagged demo).
    A.E.act(() => { if (!A.E.cloud.on) A.E.cloudStop(true); for (const [id, d] of [['d1', '2026-11-24'], ['d2', '2026-11-26'], ['d3', '2026-12-01']]) A.state().sessions.push({ ...L.mkSession(id, d, 'demo'), demo: true }); });
    await L.turns(40);
    L.note('A, signed out, holds the demo:', JSON.stringify(L.ids(A)));
  }
  clock.t += MODE === 'quick' ? 5000 : 30000;
  // Sign In again in A; its first read held on its way.
  let held = false, open; const gate = new Promise(r => { open = r; });
  A.hook = async (kind, when) => { await slow(); if (!held && kind === 'rows-pull' && when === 'before') { held = true; await gate; } };
  const signing = L.signIn(A, 'u');
  for (let i = 0; i < 2000 && !held; i++) { await L.turn(); if (i % 30 === 29) { clock.t += 1000; A.fire(); } }
  L.ok(held, "(setup) A's first read of the account is on its way");
  A.vis('hidden'); await L.turns(10); A.freeze();
  // The lifter goes to B.
  clock.t += 4000;
  B.heard.length = 0; B.thaw(); B.show(); await L.turns(40);
  if (B.starting) await until(B, B.starting);
  if (MODE === 'quick') {
    L.note('B shown (before any tap):', JSON.stringify({ status: B.E.cloud.status, log: L.ids(B), sinceLastPull: clock.t - B.E.cloud.lastPull }));
    B.E.act(() => { B.state().bodyweights.push({ id: 'wB', date: '2026-12-08', kg: 81, demo: false }); });
  }
  for (let i = 0; i < 3; i++) { clock.t += 3000; await until(B, B.tick()); await L.turns(40); }
  await until(B, B.settle());
  const shown = { status: B.E.cloud.status, log: L.ids(B), routines: B.state().routines.map(r => r.name + ' ' + r.id.slice(0, 6)), toasts: B.toasts.slice(), wrote: C.calls.filter(c => c.who === 'B' && c.name === 'push').flatMap(c => c.keys) };
  L.note('B shown and settled:', JSON.stringify(shown), 'account routines', JSON.stringify(await routines()));
  L.ok(!(shown.status === 'synced' && shown.log.length === 0), 'B does not say synced while it shows none of the account\'s sessions', shown);
  // Back to A: its read comes back; then both tabs synced in turn.
  B.vis('hidden'); await until(B, B.settle()); await L.turns(30); B.freeze();
  clock.t += 5000; A.thaw(); open(); A.hook = slow; A.show(); await until(A, signing); await L.turns(60);
  B.thaw(); B.show(); await L.turns(60);
  for (let i = 0; i < 4; i++) { clock.t += 61000; for (const T of [A, B]) { await until(T, T.tick()); await until(T, T.sync()); await L.turns(40); } }
  const after = await routines();
  L.note('the end:', JSON.stringify({ account: await L.rowIds(C), A: L.ids(A), B: L.ids(B), routinesAccount: after, routinesA: A.state().routines.map(r => r.name + ' ' + r.id.slice(0, 6)), toastsA: A.toasts, toastsB: B.toasts }));
  L.ok(JSON.stringify(await L.rowIds(C)) === '["s1","s2","s3","s4"]', 'the account keeps s1..s4 (and holds no demo session)', await L.rowIds(C));
  L.ok(JSON.stringify(after) === JSON.stringify(before), 'the account holds its own routines and no copy of the starter the sign-out left', after);
  L.ok(!B.toasts.some(t => /two devices/.test(t)), 'B says nothing of edits made on two devices (one phone, nothing edited twice)', B.toasts);
  console.log(L.failed() ? `${L.failed()} FAILED on ${src0} (${MODE})` : `ALL PASS on ${src0} (${MODE})`);
  process.exit(L.failed() ? 1 : 0);
})().catch(e => { console.log('crashed', e && e.stack || e); process.exit(2); });
