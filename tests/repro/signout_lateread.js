// RC59-1: Sign Out (remove) and Sign In again in tab A, A's first read of the account held on its way; the lifter goes to
// tab B (which hears all of it and syncs: signed in), and there taps Sign Out (remove). Back in A, A hears B's sign-out,
// then A's first read comes back. Asked: the phone, signed out with its log removed, holds no log of the account; and a
// session deleted while signed out stays deleted once the lifter signs in again.
//   node signout_lateread.js <source dir|-> [deaf] [rows] [lat=60] [nodel]
const path = require('path');
const L = require('./signlib');
const src0 = process.argv[2] && process.argv[2] !== '-' ? path.resolve(process.argv[2]) : path.join(__dirname, '..', '..');
const arg = k => process.argv.includes(k);
const opt = Object.fromEntries(process.argv.slice(3).filter(a => a.includes('=')).map(a => a.split('=')));
const LAT = Number(opt.lat || 60), DEAF = arg('deaf'), ROWS = arg('rows'), NODEL = arg('nodel');
const dir = L.sourceOf(src0, 262144);
(async () => {
  const R = ROWS ? await require(path.join(__dirname, '..', 'rowsdb')).rowsDb() : null;
  const C = L.accountOf(R ? { rows: { R, name: 'rc59lr' } } : {});
  const clock = { t: Date.UTC(2026, 11, 8, 10) };
  const until = L.untilOf(clock, LAT);
  const G = L.tabGroup();
  const A = L.wire(await L.phoneOf(dir, { name: 'A', clock, seed: 811, group: G }).start(S => { for (const [id, d] of [['s1', '2026-11-16'], ['s2', '2026-11-03'], ['s3', '2026-10-27'], ['s4', '2026-10-20']]) S.sessions.push(L.mkSession(id, d)); S.settings.onboarded = true; S.settings.userName = 'start'; }), C);
  clock.t += 2000; await A.tick();
  await until(A, L.signIn(A, 'u')); await until(A, A.sync()); await until(A, A.settle());
  if (ROWS) { if (!(await A.E.switchNow())) throw new Error('no switch'); await until(A, A.sync()); }
  const B = L.wire(await L.phoneOf(dir, { name: 'B', clock, seed: 812, group: G }).start(), C);
  B.show(); if (B.starting) await until(B, B.starting); await until(B, B.sync());
  for (let i = 0; i < 2; i++) { clock.t += 61000; for (const T of [A, B]) { await until(T, T.tick()); await until(T, T.sync()); } await L.turns(30); }
  const slow = async () => { for (let i = 0; i < LAT; i++) await L.turn(); };
  for (const T of [A, B]) T.hook = slow;
  const acct = async () => (ROWS ? L.rowIds(C) : L.acctIds(C));
  const before = await acct();
  L.note('build', A.E.DISPLAY_VERSION, DEAF ? 'A deaf' : 'A hears', ROWS ? 'rows' : 'docs', 'lat', LAT, 'account', JSON.stringify(before));
  // B in the background (frozen); the lifter in A: Sign Out (the log removed), then Sign In, its first read held.
  B.vis('hidden'); await until(B, B.settle()); await L.turns(30); B.freeze();
  clock.t += 5000;
  const gone = await (async () => { let r; await until(A, (async () => { r = await L.signOut(A, true); })()); return r; })();
  await L.turns(60);
  L.note('A signed out, the log removed:', gone, 'log', JSON.stringify(L.ids(A)));
  clock.t += 20000;
  let held = false, open; const gate = new Promise(r => { open = r; });
  A.hook = async (kind, when) => { await slow(); if (!held && kind === (ROWS ? 'rows-pull' : 'list') && when === 'before') { held = true; await gate; } };
  const signing = L.signIn(A, 'u');
  for (let i = 0; i < 3000 && !held; i++) { await L.turn(); if (i % 30 === 29) { clock.t += 1000; A.fire(); } }
  L.ok(held, "(setup) A's first read of the account is on its way");
  // The lifter goes to B: it hears A's sign-out and sign-in, its sync starts and takes the account's log.
  A.vis('hidden'); await L.turns(10); A.freeze();
  clock.t += 4000;
  B.thaw(); B.show(); await L.turns(60);
  if (B.starting) await until(B, B.starting);
  for (let i = 0; i < 2; i++) { clock.t += 3000; await until(B, B.tick()); await L.turns(40); }
  await until(B, B.settle());
  L.note('B shown and synced:', JSON.stringify({ on: B.E.cloud.on, status: B.E.cloud.status, log: L.ids(B) }));
  // In B: Sign Out (the log removed).
  clock.t += 5000;
  const goneB = await (async () => { let r; await until(B, (async () => { r = await L.signOut(B, true); })()); return r; })();
  await L.turns(60);
  L.note('B signed out, the log removed:', goneB, 'log', JSON.stringify(L.ids(B)), 'signed in:', L.sessionIn(G.ls));
  // The lifter goes to A: it hears B's sign-out (unless deaf), then its first read comes back.
  B.vis('hidden'); await until(B, B.settle()); await L.turns(30); B.freeze();
  clock.t += 5000;
  if (DEAF) A.heard.length = 0;
  A.thaw(); A.show(); await L.turns(20);
  open(); A.hook = slow;
  try { await until(A, signing); } catch (e) { L.note('A sign-in ended with', String(e && e.message)); }
  await L.turns(60); await until(A, A.settle());
  for (let i = 0; i < 2; i++) { clock.t += 3000; await until(A, A.tick()); await L.turns(40); }
  const atA = { on: A.E.cloud.on, status: A.E.cloud.status, acct: A.E.cloud.acct, log: L.ids(A), signedIn: L.sessionIn(G.ls), toasts: A.toasts.slice(-2) };
  L.note('A shown, its read come back:', JSON.stringify(atA));
  L.ok(atA.log.length === 0, 'the phone, signed out with the log removed, holds none of the account\'s sessions in A', atA.log);
  // B shown again: what does it hold?
  A.vis('hidden'); await until(A, A.settle()); await L.turns(30); A.freeze();
  B.thaw(); B.show(); await L.turns(60); await until(B, B.settle());
  L.note('B shown again:', JSON.stringify({ log: L.ids(B) }));
  L.ok(L.ids(B).length === 0, 'tab B, signed out with the log removed, holds none of the account\'s sessions', L.ids(B));
  // Signed out, in B: the lifter deletes s3 (if shown) and types a note on s1; then signs in again.
  let deleted = false;
  if (!NODEL && B.state().sessions.some(s => s.id === 's3')) {
    // editdel: a note typed on s3 first, then s3 deleted (as sign walk 5039 did).
    if (arg('editdel')) { B.edit(S => { S.sessions.find(x => x.id === 's3').notes = 'typed then deleted'; }); await L.turns(20); clock.t += 2000; }
    B.E.act(() => { const S = B.state(); const s = S.sessions.find(x => x.id === 's3'); B.E.toTrash('session', s); S.sessions = S.sessions.filter(x => x.id !== 's3'); }, { undo: true });
    deleted = true;
  }
  const typed = B.state().sessions.some(s => s.id === 's1');
  if (typed) B.edit(S => { S.sessions.find(x => x.id === 's1').notes = 'typed signed out'; });
  await L.turns(40);
  L.note('signed out in B:', deleted ? 's3 deleted,' : 's3 not shown,', typed ? 's1 noted' : 's1 not shown');
  clock.t += 60000;
  await until(B, L.signIn(B, 'u')); B.starting = null;
  for (let i = 0; i < 3; i++) { clock.t += 61000; for (const T of [B]) { await until(T, T.tick()); await until(T, T.sync()); await L.turns(40); } }
  const end = await acct();
  const s1 = ROWS ? null : ((Object.values(C.all('u')).flatMap(d => (d && Array.isArray(d.sessions) ? d.sessions : [])).find(x => x.id === 's1') || {}).notes);
  const trash = B.state().trash.map(t => t.id + (t.clash ? '*' : ''));
  L.note('signed in again in B:', JSON.stringify({ account: end, log: L.ids(B), s1InAccount: s1, s1InLog: (B.state().sessions.find(x => x.id === 's1') || {}).notes, trash, toasts: B.toasts.slice(-3) }));
  if (deleted) L.ok(!end.includes('s3') && !L.ids(B).includes('s3'), 's3, deleted while signed out, stays deleted after signing in again', { account: end, log: L.ids(B) });
  if (typed) L.ok((B.state().sessions.find(x => x.id === 's1') || {}).notes === 'typed signed out', "s1's note typed while signed out is the log's after signing in", (B.state().sessions.find(x => x.id === 's1') || {}).notes);
  console.log(L.failed() ? `${L.failed()} FAILED on ${src0}` : `ALL PASS on ${src0}`);
  process.exit(L.failed() ? 1 : 0);
})().catch(e => { console.log('crashed', e && e.stack || e); process.exit(2); });
