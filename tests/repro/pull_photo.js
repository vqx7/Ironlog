// RC60: a pull whose read came back before the other tab's Sign Out, but whose profile photo write
// (photoReconcile, between the read's check and the take-in) was still on its way.
// The documents deciding. Tab A and tab B signed in and synced. In A the lifter picks a profile photo (kept on the phone,
// to be sent: photo.ts photoSet), and A syncs: its read of the account comes back, then its photo write is on its way
// when the lifter leaves A. In tab B (which hears all of it) the lifter taps Sign Out (the log removed): as account.ts
// out() does, the log is sent, the photo change sent (photoFlush), then the sign-out. Back in A (hearing what it missed,
// or deaf), the photo write's answer comes and A's pull goes on.
// Asked: the phone, signed out with its log removed, holds none of the account's sessions in either tab; a session
// deleted while signed out stays deleted once the lifter signs in again.
//   node rc60_pull_photo.js <source dir|-> [deaf] [lat=60] [nodel] [editdel] [inagain [note]]
// note (with inagain): signed in again, the lifter types a note on s1 in B, saved to the account, before going back to A.
// editdel: signed out, a note typed on s3 first, then s3 deleted (as RC59-1's editdel).
// inagain: after the sign-out B signs in again (its first read done) before the lifter goes back to A.
const path = require('path');
const LIB = './signlib';
const L = require(LIB);
const src0 = process.argv[2] && process.argv[2] !== '-' ? path.resolve(process.argv[2]) : path.join(__dirname, '..', '..');
const arg = k => process.argv.includes(k);
const opt = Object.fromEntries(process.argv.slice(3).filter(a => a.includes('=')).map(a => a.split('=')));
const LAT = Number(opt.lat || 60), DEAF = arg('deaf'), NODEL = arg('nodel'), INAGAIN = arg('inagain');
const dir = L.sourceOf(src0, 262144);
const PHOTO = 'data:image/jpeg;base64,' + 'QUJD'.repeat(40);
(async () => {
  const C = L.accountOf({});
  const clock = { t: Date.UTC(2026, 11, 8, 10) };
  const until = L.untilOf(clock, LAT);
  const G = L.tabGroup();
  const A = L.wire(await L.phoneOf(dir, { name: 'A', clock, seed: 811, group: G }).start(S => { for (const [id, d] of [['s1', '2026-11-16'], ['s2', '2026-11-03'], ['s3', '2026-10-27'], ['s4', '2026-10-20']]) S.sessions.push(L.mkSession(id, d)); S.settings.onboarded = true; S.settings.userName = 'start'; }), C);
  clock.t += 2000; await A.tick();
  await until(A, L.signIn(A, 'u')); await until(A, A.sync()); await until(A, A.settle());
  const B = L.wire(await L.phoneOf(dir, { name: 'B', clock, seed: 812, group: G }).start(), C);
  B.show(); if (B.starting) await until(B, B.starting); await until(B, B.sync());
  for (let i = 0; i < 2; i++) { clock.t += 61000; for (const T of [A, B]) { await until(T, T.tick()); await until(T, T.sync()); } await L.turns(30); }
  const slow = async () => { for (let i = 0; i < LAT; i++) await L.turn(); };
  for (const T of [A, B]) T.hook = slow;
  const before = L.acctIds(C);
  L.note('build', A.E.DISPLAY_VERSION, DEAF ? 'A deaf' : 'A hears', 'lat', LAT, 'account', JSON.stringify(before));
  L.ok(before.length === 4, '(setup) the account holds s1..s4', before);
  // B in the background (frozen); in A the lifter picks a profile photo (photo.ts photoSet: kept, and noted to be sent).
  B.vis('hidden'); await until(B, B.settle()); await L.turns(30); B.freeze();
  clock.t += 5000;
  A.localStorage.setItem(A.E.KEY + '.photo', PHOTO);
  A.localStorage.setItem(A.E.KEY + '.photoSync', JSON.stringify({ uid: 'u', et: clock.t, up: true }));
  // A syncs: its read comes back; its photo write (the first write after the read) is held on its way.
  let read = false, held = false, open; const gate = new Promise(r => { open = r; });
  A.hook = async (kind, when) => { await slow(); if (kind === 'list' && when === 'after') read = true; if (read && !held && kind === 'set' && when === 'before') { held = true; await gate; } };
  const pulling = A.E.cq(A.E.cloudPull);
  for (let i = 0; i < 3000 && !held; i++) { await L.turn(); if (i % 30 === 29) { clock.t += 1000; A.fire(); } }
  L.ok(held, "(setup) A's read came back and its photo write is on its way");
  // The lifter goes to B: shown, synced; then Sign Out (the log removed), as account.ts out(true): flush, photo, sign-out.
  A.vis('hidden'); await L.turns(10); A.freeze();
  clock.t += 4000;
  B.thaw(); B.show(); await L.turns(60);
  if (B.starting) await until(B, B.starting);
  await until(B, B.settle());
  clock.t += 5000;
  await until(B, B.E.cq(B.E.cloudFlush));
  if (B.E.photoPending()) await until(B, B.E.cq(B.E.photoFlush));
  const goneB = await (async () => { let r; await until(B, (async () => { r = await L.signOut(B, true); })()); return r; })();
  // photo.ts photoSignOut(false): the photo goes from the phone with the sign-out.
  if (goneB) for (const k of ['.photo', '.photoSync', '.photoAsked']) B.localStorage.removeItem(B.E.KEY + k);
  await L.turns(60);
  L.note('B signed out, the log removed:', goneB, 'log', JSON.stringify(L.ids(B)), 'signed in:', L.sessionIn(G.ls));
  L.ok(goneB === true, '(setup) B signed out with the log removed', goneB);
  if (INAGAIN) {
    clock.t += 20000;
    await until(B, L.signIn(B, 'u')); B.starting = null; await until(B, B.settle());
    L.note('B signed in again:', JSON.stringify({ log: L.ids(B), on: B.E.cloud.on }));
    // note: signed in again, the lifter types a note on s1 in B, saved to the account.
    if (arg('note')) {
      B.edit(S => { const s = S.sessions.find(x => x.id === 's1'); if (s) s.notes = 'typed in B'; });
      clock.t += 3000; await until(B, B.tick()); await until(B, B.sync()); await until(B, B.settle());
      L.note('B typed a note on s1:', JSON.stringify({ status: B.E.cloud.status, inAccount: ((Object.values(C.all('u')).flatMap(d => (d && Array.isArray(d.sessions) ? d.sessions : [])).find(x => x.id === 's1') || {}).notes) }));
    }
  }
  // The lifter goes back to A: it hears what it missed (unless deaf); then the photo write's answer comes.
  B.vis('hidden'); await until(B, B.settle()); await L.turns(30); B.freeze();
  clock.t += 5000;
  if (DEAF) A.heard.length = 0;
  A.thaw(); A.show(); await L.turns(20);
  open(); A.hook = slow;
  try { await until(A, pulling); } catch (e) { L.note('A pull ended with', String(e && e.message)); }
  await L.turns(60); await until(A, A.settle());
  for (let i = 0; i < 2; i++) { clock.t += 3000; await until(A, A.tick()); await L.turns(40); }
  const atA = { on: A.E.cloud.on, status: A.E.cloud.status, acct: A.E.cloud.acct, log: L.ids(A), signedIn: L.sessionIn(G.ls), notes: (() => { const n = A.notes() || {}; return { acct: n.acct || null, docs: Object.keys(n.meta || {}).length }; })(), toasts: A.toasts.slice(-2) };
  L.note('A shown, its photo write answered:', JSON.stringify(atA));
  if (!INAGAIN) {
    L.ok(atA.log.length === 0, "the phone, signed out with the log removed, holds none of the account's sessions in A", atA.log);
    L.ok(atA.notes.docs === 0, 'the notes stored, signed out, list no document of the account as agreed', atA.notes);
  } else L.ok(JSON.stringify(atA.log) === JSON.stringify(before), 'A, signed in again, holds s1..s4', atA.log);
  A.vis('hidden'); await until(A, A.settle()); await L.turns(30); A.freeze();
  B.thaw(); B.show(); await L.turns(60); await until(B, B.settle());
  L.note('B shown again:', JSON.stringify({ log: L.ids(B) }));
  if (!INAGAIN) L.ok(L.ids(B).length === 0, "tab B, signed out with the log removed, holds none of the account's sessions", L.ids(B));
  if (INAGAIN) {
    for (let i = 0; i < 4; i++) { clock.t += 61000; for (const T of [A, B]) { T.thaw(); T.show(); await L.turns(30); if (T.starting) { await until(T, T.starting); T.starting = null; } await until(T, T.tick()); await until(T, T.sync()); await L.turns(40); } }
    const end = L.acctIds(C);
    const n1 = (Object.values(C.all('u')).flatMap(d => (d && Array.isArray(d.sessions) ? d.sessions : [])).find(x => x.id === 's1') || {}).notes;
    L.note('the end:', JSON.stringify({ account: end, s1: n1, A: L.ids(A), B: L.ids(B), A1: (A.state().sessions.find(x => x.id === 's1') || {}).notes, B1: (B.state().sessions.find(x => x.id === 's1') || {}).notes, toastsA: A.toasts.slice(-3), toastsB: B.toasts.slice(-3) }));
    L.ok(JSON.stringify(end) === JSON.stringify(before), 'the account keeps s1..s4', end);
    if (arg('note')) L.ok(n1 === 'typed in B' && (A.state().sessions.find(x => x.id === 's1') || {}).notes === 'typed in B' && (B.state().sessions.find(x => x.id === 's1') || {}).notes === 'typed in B', "s1 keeps the note typed in B, in the account and both tabs", n1);
    console.log(L.failed() ? `${L.failed()} FAILED on ${src0}` : `ALL PASS on ${src0}`); process.exit(L.failed() ? 1 : 0);
  }
  // Signed out, in B: the lifter deletes s3 (if shown) and types a note on s1; then signs in again.
  let deleted = false;
  if (!NODEL && B.state().sessions.some(s => s.id === 's3')) {
    if (arg('editdel')) { B.edit(S => { S.sessions.find(x => x.id === 's3').notes = 'typed then deleted'; }); await L.turns(20); clock.t += 2000; }
    B.E.act(() => { const S = B.state(); const s = S.sessions.find(x => x.id === 's3'); B.E.toTrash('session', s); S.sessions = S.sessions.filter(x => x.id !== 's3'); }, { undo: true });
    deleted = true;
  }
  await L.turns(40);
  L.note('signed out in B:', deleted ? 's3 deleted' : 's3 not shown');
  clock.t += 60000;
  await until(B, L.signIn(B, 'u')); B.starting = null;
  for (let i = 0; i < 3; i++) { clock.t += 61000; await until(B, B.tick()); await until(B, B.sync()); await L.turns(40); }
  const end = L.acctIds(C);
  L.note('signed in again in B:', JSON.stringify({ account: end, log: L.ids(B), trash: B.state().trash.map(t => t.id), toasts: B.toasts.slice(-3) }));
  if (deleted) L.ok(!end.includes('s3') && !L.ids(B).includes('s3'), 's3, deleted while signed out, stays deleted after signing in again', { account: end, log: L.ids(B) });
  console.log(L.failed() ? `${L.failed()} FAILED on ${src0}` : `ALL PASS on ${src0}`);
  process.exit(L.failed() ? 1 : 0);
})().catch(e => { console.log('crashed', e && e.stack || e); process.exit(2); });
