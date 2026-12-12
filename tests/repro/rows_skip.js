// RC61, a check of RC60-5's skip (rowsync.ts takeRows: a row read before the copy its note holds is left to a later
// read). The rows decide. Tab A's pass reads the rows: its read reaches the account after tab B saved a first note on
// s3 ("first in B"), and its answer is held on its way while B saves a second note on s3 ("second in B"), noted in the
// rows' notes. Back in A (hearing B's saves, unless deaf), the lifter deletes s3 (what=del), types a note on it
// (what=note) or changes the name (what=setting, with B's notes typed on the name instead); then A's answer comes,
// carrying B's first copy, older than the note.
// Asked: what the lifter did last in A stands in both tabs and the account once both tabs sync; the skipped row is read
// again (nothing left unsent or unread: both tabs synced, the account and both tabs agree); nothing is said of two
// devices.
//   node rows_skip.js <source dir|-> [deaf] [what=del|note|setting] [lat=60]
const path = require('path');
const HEAD = path.join(__dirname, '..', '..');
const L = require(path.join(HEAD, 'tests', 'repro', 'signlib'));
const src0 = process.argv[2] && process.argv[2] !== '-' ? path.resolve(process.argv[2]) : HEAD;
const arg = k => process.argv.includes(k);
const opt = Object.fromEntries(process.argv.slice(3).filter(a => a.includes('=')).map(a => a.split('=')));
const LAT = Number(opt.lat || 60), DEAF = arg('deaf'), WHAT = opt.what || 'del';
const dir = L.sourceOf(src0, 262144);
(async () => {
  const R = await require(path.join(HEAD, 'tests', 'rowsdb')).rowsDb();
  const C = L.accountOf({ rows: { R, name: 'rc61sk' } });
  const clock = { t: Date.UTC(2026, 11, 8, 10) };
  const until = L.untilOf(clock, LAT);
  const G = L.tabGroup();
  const A = L.wire(await L.phoneOf(dir, { name: 'A', clock, seed: 811, group: G }).start(S => { for (const [id, d] of [['s1', '2026-11-16'], ['s2', '2026-11-03'], ['s3', '2026-10-27'], ['s4', '2026-10-20']]) S.sessions.push(L.mkSession(id, d)); S.settings.onboarded = true; S.settings.userName = 'start'; }), C);
  clock.t += 2000; await A.tick();
  await until(A, L.signIn(A, 'u')); await until(A, A.sync()); await until(A, A.settle());
  if (!(await A.E.switchNow())) throw new Error('no switch');
  await until(A, A.sync());
  const B = L.wire(await L.phoneOf(dir, { name: 'B', clock, seed: 812, group: G }).start(), C);
  B.show(); if (B.starting) await until(B, B.starting); await until(B, B.sync());
  for (let i = 0; i < 2; i++) { clock.t += 61000; for (const T of [A, B]) { await until(T, T.tick()); await until(T, T.sync()); } await L.turns(30); }
  const slow = async () => { for (let i = 0; i < LAT; i++) await L.turn(); };
  for (const T of [A, B]) T.hook = slow;
  const before = await L.rowIds(C);
  const rowNote = async id => { const r = (await C.rows()).find(x => x.kind === 'session' && x.id === id); if (!r) return null; const gone = r.gone_saw !== null && r.gone_saw === r.t && r.gone_saw_dev === r.dev; return gone || r.body == null ? null : JSON.parse(r.body).notes; };
  const setting = async () => { const r = (await C.rows()).find(x => x.kind === 'setting' && x.id === 'userName'); return r && r.body != null ? JSON.parse(r.body) : null; };
  const change = (T, v) => WHAT === 'setting' ? T.E.act(() => { T.state().settings.userName = v; }, { core: true }) : T.edit(S => { S.sessions.find(x => x.id === 's3').notes = v; });
  L.note('build', A.E.DISPLAY_VERSION, DEAF ? 'A deaf' : 'A hears', 'what', WHAT, 'lat', LAT);
  // B in the background; A syncs, its read of the rows held before it reaches the account.
  B.vis('hidden'); await until(B, B.settle()); await L.turns(30); B.freeze();
  let stage = 0, open1, open2; const gate1 = new Promise(r => { open1 = r; }), gate2 = new Promise(r => { open2 = r; });
  A.hook = async (kind, when) => { await slow(); if (kind === 'rows-pull' && when === 'before' && stage === 0) { stage = 1; await gate1; } else if (kind === 'rows-pull' && when === 'after' && stage === 2) { stage = 3; await gate2; } };
  clock.t += 30000;
  const syncing = A.E.cq(A.E.cloudPull);
  for (let i = 0; i < 3000 && stage < 1; i++) { await L.turn(); if (i % 100 === 99) { clock.t += 1000; A.fire(); } }
  L.ok(stage === 1, "(setup) A's pass has its read of the rows on its way");
  A.vis('hidden'); await L.turns(5); A.freeze();
  clock.t += 3000;
  // B: the first change, saved to the account.
  B.thaw(); B.show(); await L.turns(60); await until(B, B.settle());
  change(B, 'first in B'); clock.t += 3000; await until(B, B.tick()); await until(B, B.settle()); await L.turns(40);
  B.vis('hidden'); await until(B, B.settle()); await L.turns(30); B.freeze();
  // A's read reaches the account now (it holds B's first change); its answer is held on its way.
  stage = 2; A.thaw(); open1();
  for (let i = 0; i < 3000 && stage < 3; i++) { await L.turn(); if (i % 100 === 99) { clock.t += 1000; A.fire(); } }
  L.ok(stage === 3, "(setup) A's read answered by the account, its answer on its way");
  A.freeze();
  // B: the second change, saved to the account and noted.
  B.thaw(); B.show(); await L.turns(60); await until(B, B.settle());
  change(B, 'second in B'); clock.t += 3000; await until(B, B.tick()); await until(B, B.settle()); await L.turns(40);
  L.note('B saved twice:', JSON.stringify({ status: B.E.cloud.status, acct: WHAT === 'setting' ? await setting() : await rowNote('s3') }));
  B.vis('hidden'); await until(B, B.settle()); await L.turns(30); B.freeze();
  clock.t += 4000;
  // Back to A: hears B's saves (unless deaf); the lifter changes s3 at once; then A's answer comes.
  if (DEAF) A.heard.length = 0;
  A.thaw(); A.show(); await L.turns(20);
  if (WHAT === 'del') A.E.act(() => { const S = A.state(); const s = S.sessions.find(x => x.id === 's3'); A.E.toTrash('session', s); S.sessions = S.sessions.filter(x => x.id !== 's3'); }, { undo: true });
  else change(A, 'typed in A');
  open2(); A.hook = slow;
  try { await until(A, syncing); } catch (e) { L.note('A sync:', String(e && e.message)); }
  await L.turns(100); await until(A, A.settle());
  A.vis('hidden'); await until(A, A.settle()); await L.turns(30); A.freeze();
  B.thaw(); B.show(); await L.turns(60);
  A.thaw(); A.show(); await L.turns(60);
  for (let i = 0; i < 4; i++) { clock.t += 61000; for (const T of [A, B]) { await until(T, T.tick()); await until(T, T.sync()); await L.turns(40); } }
  const after = await L.rowIds(C);
  const two = [...A.toasts, ...B.toasts].filter(t => /two devices/.test(t));
  const end = { account: after, s3: await rowNote('s3'), name: await setting(), A: L.ids(A), B: L.ids(B), nameA: A.state().settings.userName, nameB: B.state().settings.userName, nA: (A.state().sessions.find(x => x.id === 's3') || {}).notes, nB: (B.state().sessions.find(x => x.id === 's3') || {}).notes, statusA: A.E.cloud.status, statusB: B.E.cloud.status, toasts: [...A.toasts, ...B.toasts].slice(-3) };
  L.note('the end:', JSON.stringify(end));
  if (WHAT === 'del') {
    L.ok(!after.includes('s3') && !end.A.includes('s3') && !end.B.includes('s3'), 's3, deleted in A, stays deleted in the account and both tabs', end);
  } else if (WHAT === 'note') {
    L.ok(end.s3 === 'typed in A' && end.nA === 'typed in A' && end.nB === 'typed in A', 's3 keeps the note typed last, in A, everywhere', end);
  } else {
    L.ok(end.name === 'typed in A' && end.nameA === 'typed in A' && end.nameB === 'typed in A', 'the name typed last, in A, stands everywhere', end);
  }
  L.ok(end.statusA === 'synced' && end.statusB === 'synced', 'both tabs synced', [end.statusA, end.statusB]);
  L.ok(two.length === 0, 'nothing is said of edits on two devices', two);
  console.log(L.failed() ? `${L.failed()} FAILED on ${src0}` : `ALL PASS on ${src0}`);
  process.exit(L.failed() ? 1 : 0);
})().catch(e => { console.log('crashed', e && e.stack || e); process.exit(2); });
