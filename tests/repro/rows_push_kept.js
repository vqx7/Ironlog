// RC61: a rows push whose answer comes after the other tab signed out, the account having kept another copy than the
// one pushed (the other tab's later edit of the same record), so the answer carries the account's copy (rowsync.ts
// answers, its `kept` rows decided by takeRows). The rows decide.
// In tab B the lifter types a note on s3 ("typed in B"); B's pass pushes it, the push on its way (not yet at the account)
// when the lifter leaves B (frozen). In tab A the lifter types a note on s3 ("typed in A"), saved to the account, then
// taps Sign Out (the log removed). With inagain: A signs in again (its first read done), then, with no signal, deletes s3
// (what=del) or types another note on s3 (what=note). Back in B (hearing what it missed, or deaf), B's push reaches the
// account, which keeps A's later copy and answers with it.
// Asked: signed out (no inagain), the phone holds none of the account's sessions in either tab, and with editdel a session
// noted and deleted there while signed out stays deleted once the lifter signs in again; with inagain, after A's signal
// is back and both tabs sync, s3 deleted in A stays deleted (what=del) or keeps the note typed last in A (what=note), in
// both tabs and the account, and nothing is said of two devices.
//   node rows_push_kept.js <source dir|-> [deaf] [inagain] [what=del|note] [editdel] [lat=60]
const path = require('path');
const HEAD = path.join(__dirname, '..', '..');
const L = require(path.join(HEAD, 'tests', 'repro', 'signlib'));
const src0 = process.argv[2] && process.argv[2] !== '-' ? path.resolve(process.argv[2]) : HEAD;
const arg = k => process.argv.includes(k);
const opt = Object.fromEntries(process.argv.slice(3).filter(a => a.includes('=')).map(a => a.split('=')));
const LAT = Number(opt.lat || 60), DEAF = arg('deaf'), INAGAIN = arg('inagain'), EDITDEL = arg('editdel'), WHAT = opt.what || 'del';
const dir = L.sourceOf(src0, 262144);
(async () => {
  const R = await require(path.join(HEAD, 'tests', 'rowsdb')).rowsDb();
  const C = L.accountOf({ rows: { R, name: 'rc61pk' } });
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
  const rowOf = async id => (await C.rows()).find(x => x.kind === 'session' && x.id === id) || null;
  const rowNote = async id => { const r = await rowOf(id); if (!r) return null; const gone = r.gone_saw !== null && r.gone_saw === r.t && r.gone_saw_dev === r.dev; return gone || r.body == null ? null : JSON.parse(r.body).notes; };
  L.note('build', A.E.DISPLAY_VERSION, DEAF ? 'B deaf' : 'B hears', INAGAIN ? 'inagain what=' + WHAT : 'signed out', 'lat', LAT, 'rows', JSON.stringify(before));
  L.ok(before.length === 4, '(setup) the account holds s1..s4', before);
  // A in the background; in B the lifter types a note on s3; B's push held before it reaches the account.
  A.vis('hidden'); await until(A, A.settle()); await L.turns(30); A.freeze();
  B.vis('visible');
  let held = false, open; const gate = new Promise(r => { open = r; });
  B.hook = async (kind, when) => { await slow(); if (!held && kind === 'rows-push' && when === 'before') { held = true; await gate; } };
  B.edit(S => { S.sessions.find(x => x.id === 's3').notes = 'typed in B'; });
  clock.t += 2000; B.fire();
  for (let i = 0; i < 3000 && !held; i++) { await L.turn(); if (i % 100 === 99) { clock.t += 1000; B.fire(); } }
  L.ok(held, "(setup) B's push of s3 is on its way, not yet at the account");
  B.vis('hidden'); await L.turns(5); B.freeze();
  clock.t += 3000;
  // A: shown; the lifter types a note on s3, saved to the account (before B's push lands).
  A.thaw(); A.show(); await L.turns(60); await until(A, A.settle());
  A.edit(S => { S.sessions.find(x => x.id === 's3').notes = 'typed in A'; });
  clock.t += 2000; await until(A, A.tick()); await until(A, A.sync()); await L.turns(40);
  L.note('A typed a note on s3, synced:', JSON.stringify({ status: A.E.cloud.status, acct3: await rowNote('s3') }));
  // A: Sign Out (the log removed).
  clock.t += 5000;
  const gone = await (async () => { let r; await until(A, (async () => { r = await L.signOut(A, true); })()); return r; })();
  await L.turns(60);
  L.note('A signed out:', gone ? 'the log removed' : 'the log kept', JSON.stringify(L.ids(A)));
  L.ok(gone, '(setup) the sign-out removed the log');
  if (INAGAIN) {
    clock.t += 20000;
    await until(A, L.signIn(A, 'u')); A.starting = null; await until(A, A.settle());
    for (let i = 0; i < 2; i++) { clock.t += 3000; await until(A, A.tick()); await L.turns(40); }
    L.note('A signed in again:', JSON.stringify({ log: L.ids(A), status: A.E.cloud.status }));
    A.off = true;
    if (WHAT === 'del') A.E.act(() => { const S = A.state(); const s = S.sessions.find(x => x.id === 's3'); A.E.toTrash('session', s); S.sessions = S.sessions.filter(x => x.id !== 's3'); }, { undo: true });
    else A.edit(S => { const s = S.sessions.find(x => x.id === 's3'); if (s) s.notes = 'typed in A again'; });
    clock.t += 3000; await until(A, A.tick()); await L.turns(40);
    L.note('A changed s3 with no signal:', JSON.stringify({ status: A.E.cloud.status, log: L.ids(A) }));
  }
  // The lifter goes to B: thawed (hearing what it missed, unless deaf), shown; its push reaches the account.
  A.vis('hidden'); await L.turns(10); A.freeze();
  clock.t += 4000;
  if (DEAF) B.heard.length = 0;
  B.thaw(); B.show(); await L.turns(20);
  open();
  await L.turns(400);
  if (B.starting) await until(B, B.starting);
  await until(B, B.settle()); await L.turns(60);
  const pushes = C.calls.filter(c => c.who === 'B' && c.name === 'push').map(c => c.keys.join(','));
  L.note('B shown, its push answered:', JSON.stringify({ on: B.E.cloud.on, status: B.E.cloud.status, logB: L.ids(B), B3: (B.state().sessions.find(x => x.id === 's3') || {}).notes, logA: L.ids(A), pushesB: pushes.slice(-2), toastsB: B.toasts.slice(-2) }));
  // A tab whose sync stopped (signed out in the other tab) never says it is saved to the account.
  L.ok(B.E.cloud.on || B.E.cloud.status !== 'synced', 'B, signed out, does not read as saved to the account', { on: B.E.cloud.on, status: B.E.cloud.status });
  if (!INAGAIN) {
    // Signed out with the log removed: nothing of the account's is on the phone.
    const stored = JSON.parse(G.ls.get(A.E.KEY + '.notes') || 'null');
    L.ok(L.ids(A).length === 0 && L.ids(B).length === 0, 'signed out, the log removed: no session of the account in either tab', { A: L.ids(A), B: L.ids(B) });
    const B2 = L.wire(await L.phoneOf(dir, { name: 'B2', clock, seed: 1712, storage: G.ls }).start(), C);
    L.ok(L.ids(B2).length === 0, 'signed out, the log removed: no session of the account in the app opened again', L.ids(B2));
    L.note('notes as stored:', JSON.stringify({ acct: stored && stored.acct, docs: stored ? Object.keys(stored.meta || {}).length : null }));
    if (EDITDEL && L.ids(B).includes('s3')) {
      // Signed out, in B: a note typed on s3, then s3 deleted; then signed in again.
      B.edit(S => { const s = S.sessions.find(x => x.id === 's3'); if (s) s.notes = 'signed out'; });
      clock.t += 2000; await until(B, B.tick());
      B.E.act(() => { const S = B.state(); const s = S.sessions.find(x => x.id === 's3'); B.E.toTrash('session', s); S.sessions = S.sessions.filter(x => x.id !== 's3'); }, { undo: true });
      clock.t += 2000; await until(B, B.tick()); await L.turns(40);
      L.note('signed out, in B: s3 noted and deleted:', JSON.stringify({ logB: L.ids(B), trashB: B.state().trash.map(t => t.id) }));
      clock.t += 5000;
      await until(B, L.signIn(B, 'u')); B.starting = null; await until(B, B.settle());
      for (let i = 0; i < 3; i++) { clock.t += 61000; await until(B, B.tick()); await until(B, B.sync()); await L.turns(40); }
      L.note('signed in again in B:', JSON.stringify({ logB: L.ids(B), account: await L.rowIds(C), toastsB: B.toasts.slice(-2) }));
      L.ok(!L.ids(B).includes('s3'), 's3, deleted on the phone while signed out, stays deleted once signed in again', L.ids(B));
    }
  } else {
    // Back to A: the signal back; then both tabs shown and synced in turn.
    B.vis('hidden'); await until(B, B.settle()); await L.turns(30); B.freeze();
    clock.t += 5000; A.thaw(); A.hook = slow; A.show(); await L.turns(60);
    await A.online(); await L.turns(60);
    B.thaw(); B.show(); await L.turns(60);
    for (let i = 0; i < 4; i++) { clock.t += 61000; for (const T of [A, B]) { await until(T, T.tick()); await until(T, T.sync()); await L.turns(40); } }
    const after = await L.rowIds(C);
    const n3 = await rowNote('s3');
    const two = [...A.toasts, ...B.toasts].filter(t => /two devices/.test(t));
    L.note('the end:', JSON.stringify({ account: after, s3: n3, A: L.ids(A), B: L.ids(B), trashA: A.state().trash.map(t => t.id), statusA: A.E.cloud.status, statusB: B.E.cloud.status, toastsA: A.toasts.slice(-3), toastsB: B.toasts.slice(-3) }));
    if (WHAT === 'del') {
      L.ok(!after.includes('s3'), 's3, deleted in A, stays deleted in the account', after);
      L.ok(!L.ids(A).includes('s3') && !L.ids(B).includes('s3'), 's3, deleted in A, stays deleted in both tabs', [L.ids(A), L.ids(B)]);
    } else {
      L.ok(n3 === 'typed in A again', 's3 keeps the note typed last in A, in the account', n3);
      const nA = (A.state().sessions.find(x => x.id === 's3') || {}).notes, nB = (B.state().sessions.find(x => x.id === 's3') || {}).notes;
      L.ok(nA === 'typed in A again' && nB === 'typed in A again', 's3 keeps the note typed last in A, in both tabs', [nA, nB]);
    }
    L.ok(two.length === 0, 'nothing is said of edits on two devices', two);
  }
  console.log(L.failed() ? `${L.failed()} FAILED on ${src0}` : `ALL PASS on ${src0}`);
  process.exit(L.failed() ? 1 : 0);
})().catch(e => { console.log('crashed', e && e.stack || e); process.exit(2); });
