// RC60: a crossing back to the documents (rowsync.ts crossBackNow, sync.ts crossBack) whose read of the documents
// is answered after the other tab signed out. The rows decide. In tab A the lifter taps Switch Back (done); A's sync then
// crosses back, its read of the documents on its way when the lifter leaves A. In tab B (which hears all of it) the
// lifter taps Sign Out (the log removed), and with inagain signs in again (its first read done). Back in A (hearing what
// it missed, or deaf), the read's answer comes and the crossing goes on.
// Asked: signed out, the phone holds none of the account's sessions in either tab and its notes list no document as
// agreed, and a session deleted while signed out stays deleted once the lifter signs in again; with inagain, both tabs,
// the account and the app opened again hold s1..s4 and nothing is said of two devices.
//   node rc60_crossback_moved.js <source dir|-> [deaf] [inagain] [editdel] [lat=60]
const path = require('path');
const STACK = path.join(__dirname, '..', '..');
const L = require(path.join(STACK, 'tests', 'repro', 'signlib'));
const src0 = process.argv[2] && process.argv[2] !== '-' ? path.resolve(process.argv[2]) : STACK;
const arg = k => process.argv.includes(k);
const opt = Object.fromEntries(process.argv.slice(3).filter(a => a.includes('=')).map(a => a.split('=')));
const LAT = Number(opt.lat || 60), DEAF = arg('deaf'), INAGAIN = arg('inagain');
const dir = L.sourceOf(src0, 262144);
(async () => {
  const R = await require(path.join(STACK, 'tests', 'rowsdb')).rowsDb();
  const C = L.accountOf({ rows: { R, name: 'rc60cb' } });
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
  L.note('build', A.E.DISPLAY_VERSION, DEAF ? 'A deaf' : 'A hears', INAGAIN ? 'B signs in again' : 'B stays signed out', 'lat', LAT, 'rows', JSON.stringify(before), 'rows decide', A.E.rowsDecideHere());
  // B in the background; in A the lifter taps Switch Back.
  B.vis('hidden'); await until(B, B.settle()); await L.turns(30); B.freeze();
  let backRes = null;
  await until(A, A.E.switchBack().then(r => { backRes = r; }));
  L.ok(backRes === 'done', '(setup) Switch Back done in A', backRes);
  // A's sync crosses back: its read of the documents held on its way back.
  let held = false, open; const gate = new Promise(r => { open = r; });
  A.hook = async (kind, when) => { await slow(); if (!held && kind === 'list' && when === 'after') { held = true; await gate; } };
  const crossing = A.E.cq(A.E.cloudPull);
  for (let i = 0; i < 4000 && !held; i++) { await L.turn(); if (i % 100 === 99) { clock.t += 1000; A.fire(); } }
  L.ok(held, "(setup) A's crossing back has its read of the documents on its way");
  A.vis('hidden'); await L.turns(5); A.freeze();
  clock.t += 3000;
  // The lifter goes to B: shown, synced; Sign Out (the log removed); with inagain, Sign In again.
  B.thaw(); B.show(); await L.turns(60);
  if (B.starting) await until(B, B.starting);
  await until(B, B.settle());
  clock.t += 5000;
  const gone = await (async () => { let r; await until(B, (async () => { r = await L.signOut(B, true); })()); return r; })();
  await L.turns(60);
  L.note('B signed out, the log removed:', gone, JSON.stringify(L.ids(B)));
  L.ok(gone === true, '(setup) B signed out with the log removed', gone);
  if (INAGAIN) {
    clock.t += 20000;
    await until(B, L.signIn(B, 'u')); B.starting = null; await until(B, B.settle());
    L.note('B signed in again:', JSON.stringify({ log: L.ids(B), on: B.E.cloud.on, status: B.E.cloud.status }));
  }
  // Back to A: thawed (hearing what it missed, unless deaf); the read's answer comes and the crossing goes on.
  B.vis('hidden'); await until(B, B.settle()); await L.turns(30); B.freeze();
  clock.t += 4000;
  if (DEAF) A.heard.length = 0;
  A.thaw(); A.show(); await L.turns(20);
  open(); A.hook = slow;
  try { await until(A, crossing); } catch (e) { L.note('A crossing:', String(e && e.message)); }
  if (A.starting) { try { await until(A, A.starting); } catch (e) { L.note('A start:', String(e && e.message)); } }
  await L.turns(100); await until(A, A.settle());
  for (let i = 0; i < 2; i++) { clock.t += 3000; await until(A, A.tick()); await L.turns(40); }
  const notesA = (() => { const n = A.notes() || {}; return { acct: n.acct || null, docs: Object.keys(n.meta || {}).length }; })();
  L.note('A, its read answered:', JSON.stringify({ on: A.E.cloud.on, status: A.E.cloud.status, log: L.ids(A), notes: notesA, signedIn: L.sessionIn(G.ls), toasts: A.toasts.slice(-2) }));
  if (!INAGAIN) {
    L.ok(L.ids(A).length === 0, "the phone, signed out with the log removed, holds none of the account's sessions in A", L.ids(A));
    L.ok(notesA.docs === 0, 'the notes stored, signed out, list no document of the account as agreed', notesA);
    A.vis('hidden'); await until(A, A.settle()); await L.turns(30); A.freeze();
    B.thaw(); B.show(); await L.turns(60); await until(B, B.settle());
    L.ok(L.ids(B).length === 0, "tab B, signed out with the log removed, holds none of the account's sessions", L.ids(B));
    let deleted = false;
    if (B.state().sessions.some(s => s.id === 's3')) {
      if (arg('editdel')) { B.edit(S => { S.sessions.find(x => x.id === 's3').notes = 'typed then deleted'; }); await L.turns(20); clock.t += 2000; }
      B.E.act(() => { const S = B.state(); const s = S.sessions.find(x => x.id === 's3'); B.E.toTrash('session', s); S.sessions = S.sessions.filter(x => x.id !== 's3'); }, { undo: true });
      deleted = true;
    }
    await L.turns(40);
    clock.t += 60000;
    await until(B, L.signIn(B, 'u')); B.starting = null;
    for (let i = 0; i < 3; i++) { clock.t += 61000; await until(B, B.tick()); await until(B, B.sync()); await L.turns(40); }
    const docs = L.acctIds(C);
    L.note('signed in again in B:', JSON.stringify({ docs, rows: await L.rowIds(C), log: L.ids(B), trash: B.state().trash.map(t => t.id), toasts: B.toasts.slice(-3) }));
    if (deleted) L.ok(!docs.includes('s3') && !L.ids(B).includes('s3'), 's3, deleted while signed out, stays deleted after signing in again', { docs, log: L.ids(B) });
  } else {
    B.thaw(); B.show(); await L.turns(60);
    for (let i = 0; i < 4; i++) { clock.t += 61000; for (const T of [A, B]) { await until(T, T.tick()); await until(T, T.sync()); await L.turns(40); } }
    const docs = L.acctIds(C), rows = await L.rowIds(C);
    const decides = A.E.rowsDecideHere() ? 'rows' : 'docs';
    const two = [...A.toasts, ...B.toasts].filter(t => /two devices/.test(t));
    L.note('the end:', JSON.stringify({ decides, docs, rows, A: L.ids(A), B: L.ids(B), statusA: A.E.cloud.status, statusB: B.E.cloud.status, toastsA: A.toasts.slice(-3), toastsB: B.toasts.slice(-3) }));
    L.ok(JSON.stringify(decides === 'rows' ? rows : docs) === JSON.stringify(before), `the account keeps s1..s4 (${decides} deciding)`, decides === 'rows' ? rows : docs);
    L.ok(JSON.stringify(L.ids(A)) === JSON.stringify(before) && JSON.stringify(L.ids(B)) === JSON.stringify(before), 'both tabs hold s1..s4', [L.ids(A), L.ids(B)]);
    L.ok(two.length === 0, 'nothing is said of edits on two devices', two);
    const A2 = L.wire(await L.phoneOf(dir, { name: 'A2', clock, seed: 813, storage: G.ls }).start(), C);
    A2.show(); if (A2.starting) await until(A2, A2.starting); await until(A2, A2.sync());
    L.ok(JSON.stringify(L.ids(A2)) === JSON.stringify(before), 'the app opened again holds s1..s4', L.ids(A2));
  }
  console.log(L.failed() ? `${L.failed()} FAILED on ${src0}` : `ALL PASS on ${src0}`);
  process.exit(L.failed() ? 1 : 0);
})().catch(e => { console.log('crashed', e && e.stack || e); process.exit(2); });
