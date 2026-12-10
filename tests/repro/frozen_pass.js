// RC60: a rows pass frozen with its read of the account on its way, resumed after the other tab added a session
// and the lifter deleted that session here. The rows decide. Tab A's pass is under way, its read of the rows (pullSince)
// held before it reaches the account, when the lifter leaves A (frozen). In tab B the lifter logs session x9 (saved to
// the account). Back in A (hearing B's save, unless deaf), the lifter deletes x9 at once; then A's read goes on.
// With signout: in B, after logging x9, the lifter signs out keeping a copy (as sign walk 9290 did), and A hears it.
// Asked: x9, deleted in A, stays deleted in both tabs and the account (after both tabs sync, signed in again where
// signed out).
// what=edit: in B the lifter types a note on s3 (saved) instead of logging x9, and in A deletes s3 (as sign walk 10039).
//   node rc60_frozen_pass.js <source dir|-> [deaf] [signout] [what=edit] [lat=60]
const path = require('path');
const STACK = path.join(__dirname, '..', '..');
const L = require(path.join(STACK, 'tests', 'repro', 'signlib'));
const src0 = process.argv[2] && process.argv[2] !== '-' ? path.resolve(process.argv[2]) : STACK;
const arg = k => process.argv.includes(k);
const opt = Object.fromEntries(process.argv.slice(3).filter(a => a.includes('=')).map(a => a.split('=')));
const LAT = Number(opt.lat || 60), DEAF = arg('deaf'), SIGNOUT = arg('signout'), EDIT = opt.what === 'edit', X = EDIT ? 's3' : 'x9';
const dir = L.sourceOf(src0, 262144);
(async () => {
  const R = await require(path.join(STACK, 'tests', 'rowsdb')).rowsDb();
  const C = L.accountOf({ rows: { R, name: 'rc60fp' } });
  const clock = { t: Date.UTC(2026, 11, 8, 10) };
  const until = L.untilOf(clock, LAT);
  const G = L.tabGroup();
  const A = L.wire(await L.phoneOf(dir, { name: 'A', clock, seed: 811, group: G }).start(S => { for (const [id, d] of [['s1', '2026-11-16'], ['s2', '2026-11-03'], ['s3', '2026-10-27'], ['s4', '2026-10-20']]) S.sessions.push(L.mkSession(id, d)); S.settings.onboarded = true; S.settings.userName = 'start'; }), C);
  clock.t += 2000; await A.tick();
  await until(A, L.signIn(A, 'u')); await until(A, A.sync()); await until(A, A.settle());
  if (!(await A.E.switchNow())) throw new Error('no switch');
  await until(A, A.sync());
  const B = L.wire(await L.phoneOf(dir, { name: 'B', clock, seed: 812, group: G }).start(), C);
  A.window.__name = 'A'; B.window.__name = 'B';
  B.show(); if (B.starting) await until(B, B.starting); await until(B, B.sync());
  for (let i = 0; i < 2; i++) { clock.t += 61000; for (const T of [A, B]) { await until(T, T.tick()); await until(T, T.sync()); } await L.turns(30); }
  const slow = async () => { for (let i = 0; i < LAT; i++) await L.turn(); };
  for (const T of [A, B]) T.hook = slow;
  const before = await L.rowIds(C);
  L.note('build', A.E.DISPLAY_VERSION, DEAF ? 'A deaf' : 'A hears', SIGNOUT ? 'B signs out keeping a copy' : '', 'lat', LAT, 'rows', JSON.stringify(before));
  // B in the background; A syncs, its read of the rows held before it reaches the account.
  B.vis('hidden'); await until(B, B.settle()); await L.turns(30); B.freeze();
  let held = false, open; const gate = new Promise(r => { open = r; });
  A.hook = async (kind, when) => { await slow(); if (!held && kind === 'rows-pull' && when === 'before') { held = true; await gate; } };
  clock.t += 30000;
  const syncing = A.E.cq(A.E.cloudPull);
  for (let i = 0; i < 3000 && !held; i++) { await L.turn(); if (i % 100 === 99) { clock.t += 1000; A.fire(); } }
  L.ok(held, "(setup) A's pass has its read of the rows on its way");
  A.vis('hidden'); await L.turns(5); A.freeze();
  clock.t += 3000;
  // The lifter goes to B: shown; logs x9, saved to the account; with signout, Sign Out keeping a copy.
  B.thaw(); B.show(); await L.turns(60); await until(B, B.settle());
  if (EDIT) B.edit(S => { S.sessions.find(x => x.id === 's3').notes = 'typed in B'; });
  else B.E.act(() => { const S = B.state(); B.E.setState(B.E.normalize({ ...S, sessions: [...S.sessions, L.mkSession('x9', '2026-12-08', 'logged in B')] })); });
  clock.t += 3000; await until(B, B.tick()); await until(B, B.settle());
  L.note(EDIT ? 'B typed a note on s3:' : 'B logged x9:', JSON.stringify({ status: B.E.cloud.status, rows: await L.rowIds(C) }));
  if (SIGNOUT) { const gone = await (async () => { let r; await until(B, (async () => { r = await L.signOut(B, false); })()); return r; })(); L.note('B signed out keeping a copy:', gone === false); }
  B.vis('hidden'); await until(B, B.settle()); await L.turns(30); B.freeze();
  clock.t += 4000;
  // Back to A: it hears B's save (unless deaf); the lifter deletes x9 at once; then A's read goes on.
  if (DEAF) A.heard.length = 0;
  A.thaw(); A.show(); await L.turns(20);
  const has9 = A.state().sessions.some(s => s.id === X);
  if (has9) A.E.act(() => { const S = A.state(); const s = S.sessions.find(x => x.id === X); A.E.toTrash('session', s); S.sessions = S.sessions.filter(x => x.id !== X); }, { undo: true });
  L.note('A deleted ' + X + ':', has9, EDIT ? 'its note in A: ' + JSON.stringify((A.state().trash.find(t => t.id === X) || {}).data?.notes) : '');
  open(); A.hook = slow;
  try { await until(A, syncing); } catch (e) { L.note('A sync:', String(e && e.message)); }
  await L.turns(100); await until(A, A.settle());
  L.note('A, its read answered:', JSON.stringify({ on: A.E.cloud.on, log: L.ids(A), trash: A.state().trash.map(t => t.id) }));
  // Signed in again where signed out; both tabs shown and synced in turn.
  if (SIGNOUT && !L.sessionIn(G.ls)) { await until(A, L.signIn(A, 'u')); A.starting = null; }
  A.vis('hidden'); await until(A, A.settle()); await L.turns(30); A.freeze();
  B.thaw(); B.show(); await L.turns(60); if (B.starting) { await until(B, B.starting); B.starting = null; }
  A.thaw(); A.show(); await L.turns(60); if (A.starting) { await until(A, A.starting); A.starting = null; }
  for (let i = 0; i < 4; i++) { clock.t += 61000; for (const T of [A, B]) { await until(T, T.tick()); await until(T, T.sync()); await L.turns(40); } }
  const after = await L.rowIds(C);
  L.note('the end:', JSON.stringify({ account: after, A: L.ids(A), B: L.ids(B), trashA: A.state().trash.map(t => t.id), statusA: A.E.cloud.status, statusB: B.E.cloud.status, toastsA: A.toasts.slice(-3), toastsB: B.toasts.slice(-3) }));
  if (has9) {
    L.ok(!after.includes(X), X + ', deleted in A, stays deleted in the account', after);
    L.ok(!L.ids(A).includes(X) && !L.ids(B).includes(X), X + ', deleted in A, stays deleted in both tabs', [L.ids(A), L.ids(B)]);
  } else L.ok(false, '(setup) A held ' + X + ' to delete');
  console.log(L.failed() ? `${L.failed()} FAILED on ${src0}` : `ALL PASS on ${src0}`);
  process.exit(L.failed() ? 1 : 0);
})().catch(e => { console.log('crashed', e && e.stack || e); process.exit(2); });
