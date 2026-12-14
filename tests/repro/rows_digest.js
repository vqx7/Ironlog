// RC60: a rows pass whose daily check of the account (dailyCheck, after its send) is answered after the other tab
// signed out and in. The rows decide. On a new day tab B's pass is under way (a note typed on s1, pushed), its daily
// check held on its way when the lifter leaves B; in tab A the lifter signs out (the log removed) and in again, A's first
// read (its crossing) done; A then, with no signal, deletes s3 (what=del), types a note on s3 (what=note) or changes the
// name (what=setting). Back in B (hearing what it missed, or deaf), the check's answer comes. Then A, the signal back,
// syncs, and both tabs sync in turn.
// Asked: s3 deleted in A stays deleted in the account and both tabs (what=del); the note or name typed in A is kept;
// s1 keeps the note typed in B; nothing is said of two devices (the lifter made each change once, on this phone); the
// rows' notes stored are for the log the notes describe.
//   node rc60_rows_digest.js <source dir|-> [deaf] [what=del|note|setting] [quick] [lat=60]
// quick: A keeps its signal; the lifter leaves A the moment the change is made, before A sends it.
const path = require('path');
const STACK = path.join(__dirname, '..', '..');
const L = require(path.join(STACK, 'tests', 'repro', 'signlib'));
const src0 = process.argv[2] && process.argv[2] !== '-' ? path.resolve(process.argv[2]) : STACK;
const arg = k => process.argv.includes(k);
const opt = Object.fromEntries(process.argv.slice(3).filter(a => a.includes('=')).map(a => a.split('=')));
const LAT = Number(opt.lat || 60), DEAF = arg('deaf'), WHAT = opt.what || 'del';
const dir = L.sourceOf(src0, 262144);
(async () => {
  const R = await require(path.join(STACK, 'tests', 'rowsdb')).rowsDb();
  const C = L.accountOf({ rows: { R, name: 'rc60dc' } });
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
  const rowOf = async id => (await C.rows()).find(x => x.kind === 'session' && x.id === id) || null;
  const rowNote = async id => { const r = await rowOf(id); if (!r) return null; const gone = r.gone_saw !== null && r.gone_saw === r.t && r.gone_saw_dev === r.dev; return gone || r.body == null ? null : JSON.parse(r.body).notes; };
  const keys = () => { const rn = JSON.parse(G.ls.get(A.E.KEY + '.rownotes') || 'null'), rw = JSON.parse(G.ls.get(A.E.KEY + '.rownow') || 'null'), dn = JSON.parse(G.ls.get(A.E.KEY + '.notes') || 'null'); return { docsEp: dn && dn.ep, rowNotesEp: rn && rn.ep, rowNotesN: rn && rn.n, rowNowEp: rw && rw.ep, crossed: rw && rw.crossed }; };
  L.note('build', A.E.DISPLAY_VERSION, DEAF ? 'B deaf' : 'B hears', 'what', WHAT, 'lat', LAT, 'rows', JSON.stringify(before));
  L.ok(before.length === 4, '(setup) the account holds s1..s4', before);
  // A in the background; a new day; in B the lifter types a note on s1, and B's pass, its push answered, checks the account (held).
  A.vis('hidden'); await until(A, A.settle()); await L.turns(30); A.freeze();
  B.vis('visible');
  let held = false, open; const gate = new Promise(r => { open = r; });
  B.hook = async (kind, when) => { await slow(); if (!held && kind === 'rows-digest' && when === 'after') { held = true; await gate; } };
  clock.t += 86400000;
  B.edit(S => { S.sessions.find(x => x.id === 's1').notes = 'typed in B'; });
  clock.t += 2000; B.fire();
  for (let i = 0; i < 3000 && !held; i++) { await L.turn(); if (i % 100 === 99) { clock.t += 1000; B.fire(); } }
  L.ok(held, "(setup) B's daily check is on its way, s1 pushed");
  B.vis('hidden'); await L.turns(5); B.freeze();
  clock.t += 3000;
  A.thaw(); A.show(); await L.turns(60); await until(A, A.settle());
  // A: Sign Out (the log removed), Sign In again, its first read (the crossing) done.
  clock.t += 5000;
  const gone = await (async () => { let r; await until(A, (async () => { r = await L.signOut(A, true); })()); return r; })();
  await L.turns(60);
  L.note('A signed out, the log removed:', gone, JSON.stringify(L.ids(A)));
  clock.t += 20000;
  await until(A, L.signIn(A, 'u')); A.starting = null; await until(A, A.settle());
  for (let i = 0; i < 2; i++) { clock.t += 3000; await until(A, A.tick()); await L.turns(40); }
  L.note('A signed in again:', JSON.stringify({ log: L.ids(A), status: A.E.cloud.status, keys: keys() }));
  // A, with no signal: the change (its push fails). quick: A has its signal, and the lifter leaves A at once, before
  // its send (the change still to be sent when A is frozen).
  const QUICK = arg('quick');
  if (!QUICK) A.off = true;
  if (WHAT === 'del') A.E.act(() => { const S = A.state(); const s = S.sessions.find(x => x.id === 's3'); A.E.toTrash('session', s); S.sessions = S.sessions.filter(x => x.id !== 's3'); }, { undo: true });
  else if (WHAT === 'setting') A.edit(S => { S.settings.userName = 'typed in A'; });
  else A.edit(S => { const s = S.sessions.find(x => x.id === 's3'); if (s) s.notes = 'typed in A'; });
  if (!QUICK) { clock.t += 3000; await until(A, A.tick()); await L.turns(40); } else await L.turns(5);
  L.note(QUICK ? 'A changed, left at once:' : 'A changed with no signal:', JSON.stringify({ status: A.E.cloud.status, log: L.ids(A), keys: keys() }));
  // The lifter goes to B: thawed (hearing what it missed, unless deaf), shown; its check's answer comes.
  A.vis('hidden'); await L.turns(10); A.freeze();
  clock.t += 4000;
  if (DEAF) B.heard.length = 0;
  B.thaw(); B.show(); await L.turns(20);
  const k0 = keys();
  open();
  await L.turns(300);
  if (B.starting) await until(B, B.starting);
  await until(B, B.settle());
  L.note('B shown, its answer in:', JSON.stringify({ on: B.E.cloud.on, status: B.E.cloud.status, log: L.ids(B), keysBefore: k0, keysAfter: keys(), toastsB: B.toasts.slice(-2) }));
  // Back to A: the signal back; then both tabs shown and synced in turn.
  B.vis('hidden'); await until(B, B.settle()); await L.turns(30); B.freeze();
  clock.t += 5000; A.thaw(); A.hook = slow; A.show(); await L.turns(60);
  await A.online(); await L.turns(60);
  B.thaw(); B.show(); await L.turns(60);
  for (let i = 0; i < 4; i++) { clock.t += 61000; for (const T of [A, B]) { await until(T, T.tick()); await until(T, T.sync()); await L.turns(40); } }
  const after = await L.rowIds(C);
  const n1 = await rowNote('s1'), n3 = await rowNote('s3');
  const two = [...A.toasts, ...B.toasts].filter(t => /two devices/.test(t));
  L.note('the end:', JSON.stringify({ account: after, s1: n1, s3: n3, A: L.ids(A), B: L.ids(B), trashA: A.state().trash.map(t => t.id), nameA: A.state().settings.userName, nameB: B.state().settings.userName, statusA: A.E.cloud.status, statusB: B.E.cloud.status, toastsA: A.toasts.slice(-3), toastsB: B.toasts.slice(-3) }));
  if (WHAT === 'del') {
    const want = before.filter(x => x !== 's3');
    L.ok(JSON.stringify(after) === JSON.stringify(want), 's3, deleted in A, stays deleted in the account', after);
    L.ok(!L.ids(A).includes('s3') && !L.ids(B).includes('s3'), 's3, deleted in A, stays deleted in both tabs', [L.ids(A), L.ids(B)]);
  } else {
    L.ok(JSON.stringify(after) === JSON.stringify(before), 'the account keeps s1..s4', after);
    if (WHAT === 'setting') L.ok(A.state().settings.userName === 'typed in A' && B.state().settings.userName === 'typed in A', 'the name typed in A is kept in both tabs', [A.state().settings.userName, B.state().settings.userName]);
    else L.ok(n3 === 'typed in A', 's3 keeps the note typed in A, in the account', n3);
  }
  L.ok(n1 === 'typed in B', 's1 keeps the note typed in B', n1);
  L.ok(two.length === 0, 'nothing is said of edits on two devices', two);
  console.log(L.failed() ? `${L.failed()} FAILED on ${src0}` : `ALL PASS on ${src0}`);
  process.exit(L.failed() ? 1 : 0);
})().catch(e => { console.log('crashed', e && e.stack || e); process.exit(2); });
