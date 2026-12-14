// RC62: the switch to the rows, answered after the other tab signed out and in. rowsswitch.ts trySwitch, its push of the
// layout answered, calls rowsSwitched, which takes the small key for `C.ep()` and writes it crossed (nowOut) with no check
// that the notes are still the log the switch read; RC60's guard in nowOut, which refused a small key of the log before
// over a later log's, was taken out in b12bbe6.
// The documents decide. Both tabs synced. In tab B the switch is made (switchNow, as the daily check makes it); its push
// of the layout is taken by the account, its answer on its way when the lifter leaves B. In tab A the lifter signs out
// (the log removed) and in again: the account's rows now decide, so A's first read is a crossing (a first read of the
// rows); A then, with no signal, types a note on s3 (what=note) or deletes s3 (what=del). Back in B (hearing what it
// missed, or deaf), the switch's answer comes. Then A, the signal back, syncs, and both tabs sync in turn.
// Asked: the switch is made; the note typed in A is kept (or s3 stays deleted) in the account and both tabs; nothing is
// said of two devices; no small key of an earlier log is written over the notes of a later one.
//   node rows_switch_moved.js <source dir|-> [deaf] [what=note|del] [order=shown|answer] [look=drop] [lat=60] [diag=guard|switched]
// order=answer: the switch's answer reaches B as it is thawed, before it is shown (and before its own sync, which the
// page shown starts, takes the notes the other tab moved).
const path = require('path');
const HEAD = path.join(__dirname, '..', '..');
const L = require(path.join(HEAD, 'tests', 'repro', 'signlib'));
const src0 = process.argv[2] && process.argv[2] !== '-' ? path.resolve(process.argv[2]) : HEAD;
const arg = k => process.argv.includes(k);
const opt = Object.fromEntries(process.argv.slice(3).filter(a => a.includes('=')).map(a => a.split('=')));
const LAT = Number(opt.lat || 60), DEAF = arg('deaf'), WHAT = opt.what || 'note', ORDER = opt.order || 'shown';
// diag=guard: a copy with RC60's guard in nowOut put back (a diagnostic, to show where the fault is).
// diag=switched: a copy whose rowsSwitched alone refuses to write a small key over a later log's (to show that
// lookAtSwitch's own write, with look=drop, does the same harm).
const DIAG = {
  guard: [['rowsync.ts', `  if (!logOnPhone()) return;\n  const text = JSON.stringify(W);\n`, `  if (!logOnPhone()) return;\n  { const t = nowStored(); const m = t ? (JSON.parse(t) as { ep?: number }) : null; if (m && typeof m.ep === 'number' && m.ep > W.ep) return; }\n  const text = JSON.stringify(W);\n`]],
  switched: [['rowsync.ts', `  N.n = top;\n  W.n = top;\n  nowOut(W);\n}`, `  N.n = top;\n  W.n = top;\n  { const t = nowStored(); const m = t ? (JSON.parse(t) as { ep?: number }) : null; if (m && typeof m.ep === 'number' && m.ep > W.ep) return; }\n  nowOut(W);\n}`]]
}[opt.diag] || [];
// look=drop: the look at the switch (lookAtSwitch) gets no answer to its first read, once the switch is answered.
const LOOK = opt.look || '';
const dir = L.sourceOf(src0, 262144, DIAG);
(async () => {
  const R = await require(path.join(HEAD, 'tests', 'rowsdb')).rowsDb();
  const C = L.accountOf({ rows: { R, name: 'rc62sw' } });
  const clock = { t: Date.UTC(2026, 11, 8, 10) };
  const until = L.untilOf(clock, LAT);
  const G = L.tabGroup();
  const A = L.wire(await L.phoneOf(dir, { name: 'A', clock, seed: 811, group: G }).start(S => { for (const [id, d] of [['s1', '2026-11-16'], ['s2', '2026-11-03'], ['s3', '2026-10-27'], ['s4', '2026-10-20']]) S.sessions.push(L.mkSession(id, d)); S.settings.onboarded = true; S.settings.userName = 'start'; }), C);
  clock.t += 2000; await A.tick();
  await until(A, L.signIn(A, 'u')); await until(A, A.sync()); await until(A, A.settle());
  const B = L.wire(await L.phoneOf(dir, { name: 'B', clock, seed: 812, group: G }).start(), C);
  B.show(); if (B.starting) await until(B, B.starting); await until(B, B.sync());
  for (let i = 0; i < 3; i++) { clock.t += 61000; for (const T of [A, B]) { await until(T, T.tick()); await until(T, T.sync()); } await L.turns(30); }
  const slow = async () => { for (let i = 0; i < LAT; i++) await L.turn(); };
  for (const T of [A, B]) T.hook = slow;
  const rowOf = async (kind, id) => (await C.rows()).find(x => x.kind === kind && x.id === id) || null;
  const rowNote = async id => { const r = await rowOf('session', id); if (!r) return null; const gone = r.gone_saw !== null && r.gone_saw === r.t && r.gone_saw_dev === r.dev; return gone || r.body == null ? null : JSON.parse(r.body).notes; };
  const keys = () => { const rn = A.rowNotes(), rw = A.rowNow(), dn = A.notes(); return { docsEp: dn && dn.ep, rowNotesEp: rn && rn.ep, rowNowEp: rw && rw.ep, crossed: rw && rw.crossed }; };
  // Every write of the rows' small key watched: one naming an earlier log than the notes as stored then is noted.
  const nowKey = A.nowKey(), notesKey = G.ls.has(A.E.KEY + '.notes') ? A.E.KEY + '.notes' : A.E.KEY + '.sync';
  const overs = [];
  const set0 = G.ls.set.bind(G.ls);
  G.ls.set = (k, v) => {
    if (k === nowKey) { try { const w = JSON.parse(v), n = JSON.parse(G.ls.get(notesKey) || 'null'), was = JSON.parse(G.ls.get(nowKey) || 'null'); if (w && n && typeof n.ep === 'number' && w.ep < n.ep) overs.push({ wrote: w.ep, crossed: w.crossed, notesEp: n.ep, over: was && was.ep }); } catch (e) { /* not JSON: not the app's */ } }
    return set0(k, v);
  };
  const before = await L.rowIds(C);
  L.note('build', A.E.DISPLAY_VERSION, DEAF ? 'B deaf' : 'B hears', 'what', WHAT, 'order', ORDER, 'look', LOOK || 'answered', 'lat', LAT, 'rows', JSON.stringify(before), 'rows decide', A.E.rowsDecideHere());
  L.ok(before.length === 4 && !A.E.rowsDecideHere(), '(setup) the account holds s1..s4 in its rows, the documents deciding', before);
  // A in the background; in B the switch is made, its push of the layout held after the account took it.
  A.vis('hidden'); await until(A, A.settle()); await L.turns(30); A.freeze();
  B.vis('visible'); await until(B, B.settle());
  let held = false, open; const gate = new Promise(r => { open = r; });
  B.hook = async (kind, when) => {
    await slow();
    if (!held && kind === 'rows-push' && when === 'after') {
      const c = C.calls.filter(x => x.who === 'B' && x.name === 'push').slice(-1)[0];
      if (c && c.keys.includes('meta/layout')) { held = true; await gate; }
    }
  };
  let switched = null;
  const sw = B.E.switchNow().then(r => { switched = r; });
  for (let i = 0; i < 3000 && !held && switched === null; i++) { await L.turn(); if (i % 100 === 99) { clock.t += 1000; B.fire(); } }
  L.ok(held, "(setup) B's switch is taken by the account, its answer on its way", { switched });
  B.vis('hidden'); await L.turns(5); B.freeze();
  clock.t += 3000;
  // A: shown; Sign Out (the log removed), Sign In again; the rows now decide, so its first read is a crossing.
  A.thaw(); A.show(); await L.turns(60); await until(A, A.settle());
  clock.t += 5000;
  const gone = await (async () => { let r; await until(A, (async () => { r = await L.signOut(A, true); })()); return r; })();
  await L.turns(60);
  L.note('A signed out:', gone ? 'the log removed' : 'the log kept', JSON.stringify(L.ids(A)));
  L.ok(gone, '(setup) the sign-out removed the log');
  clock.t += 20000;
  await until(A, L.signIn(A, 'u')); A.starting = null; await until(A, A.settle());
  for (let i = 0; i < 2; i++) { clock.t += 3000; await until(A, A.tick()); await until(A, A.sync()); await L.turns(40); }
  L.note('A signed in again:', JSON.stringify({ log: L.ids(A), status: A.E.cloud.status, rowsDecide: A.E.rowsDecideHere(), keys: keys() }));
  L.ok(A.E.rowsDecideHere() && keys().crossed === true, '(setup) A signed in again reads the rows, crossed', keys());
  A.off = true;
  if (WHAT === 'del') A.E.act(() => { const S = A.state(); const s = S.sessions.find(x => x.id === 's3'); A.E.toTrash('session', s); S.sessions = S.sessions.filter(x => x.id !== 's3'); }, { undo: true });
  else A.edit(S => { const s = S.sessions.find(x => x.id === 's3'); if (s) s.notes = 'typed in A'; });
  clock.t += 3000; await until(A, A.tick()); await L.turns(40);
  L.note('A changed s3 with no signal:', JSON.stringify({ status: A.E.cloud.status, has3: L.ids(A).includes('s3'), keys: keys() }));
  // The lifter goes to B: thawed (hearing what it missed, unless deaf), shown; the switch's answer comes.
  A.vis('hidden'); await L.turns(10); A.freeze();
  clock.t += 4000;
  if (DEAF) B.heard.length = 0;
  if (ORDER === 'answer') {
    // The answer reaches B as it is thawed, before it is shown (sign_walk.js's 'answer' order).
    B.thaw(); if (LOOK === 'drop') B.drop = { kind: 'rows-pull', when: 'before', n: 1 }; open(); await until(B, sw); await L.turns(30); B.show(); await L.turns(20);
  } else {
    B.thaw(); B.show(); await L.turns(20);
    open();
    await until(B, sw);
  }
  await L.turns(300);
  if (B.starting) await until(B, B.starting);
  await until(B, B.settle()); await L.turns(60);
  L.note('B shown, the switch answered:', JSON.stringify({ switched, on: B.E.cloud.on, status: B.E.cloud.status, logB: L.ids(B), keys: keys(), overs, toastsB: B.toasts.slice(-2) }));
  // From 2.91 the switch answered after the other tab signed out and in stops at the gate (gate.ts) and says it did not
  // switch; the account took it all the same, and every phone learns it from the layout at its next read.
  const lay = (await C.rows()).find(r => r.kind === 'meta' && r.id === 'layout');
  const decides = lay && lay.body ? JSON.parse(lay.body).decides : null;
  L.ok(decides === 'rows', '(setup) the account took the switch', { switched, decides });
  // Back to A: the signal back; then both tabs shown and synced in turn.
  B.vis('hidden'); await until(B, B.settle()); await L.turns(30); B.freeze();
  clock.t += 5000; A.thaw(); A.hook = slow; A.show(); await L.turns(60);
  await A.online(); await L.turns(60);
  L.note('A, the signal back:', JSON.stringify({ log: L.ids(A), status: A.E.cloud.status, keys: keys(), toastsA: A.toasts.slice(-2) }));
  B.thaw(); B.show(); await L.turns(60);
  for (let i = 0; i < 4; i++) { clock.t += 61000; for (const T of [A, B]) { await until(T, T.tick()); await until(T, T.sync()); await L.turns(40); } }
  const after = await L.rowIds(C);
  const n3 = await rowNote('s3');
  const two = [...A.toasts, ...B.toasts].filter(t => /two devices/.test(t));
  L.note('the end:', JSON.stringify({ account: after, s3: n3, A: L.ids(A), B: L.ids(B), trashA: A.state().trash.map(t => t.id), statusA: A.E.cloud.status, statusB: B.E.cloud.status, toastsA: A.toasts.slice(-3), toastsB: B.toasts.slice(-3) }));
  L.ok(!overs.length, 'no small key of an earlier log was written over the notes of a later one', overs);
  if (WHAT === 'del') {
    L.ok(!after.includes('s3'), 's3, deleted in A, stays deleted in the account', after);
    L.ok(!L.ids(A).includes('s3') && !L.ids(B).includes('s3'), 's3, deleted in A, stays deleted in both tabs', [L.ids(A), L.ids(B)]);
  } else {
    L.ok(n3 === 'typed in A', 's3 keeps the note typed in A, in the account', n3);
    const nA = (A.state().sessions.find(x => x.id === 's3') || {}).notes, nB = (B.state().sessions.find(x => x.id === 's3') || {}).notes;
    L.ok(nA === 'typed in A' && nB === 'typed in A', 's3 keeps the note typed in A, in both tabs', [nA, nB]);
  }
  L.ok(two.length === 0, 'nothing is said of edits on two devices', two);
  L.ok(A.E.cloud.status === 'synced' && B.E.cloud.status === 'synced', 'both tabs end saved to the account', [A.E.cloud.status, B.E.cloud.status]);
  console.log(L.failed() ? `${L.failed()} FAILED on ${src0}` : `ALL PASS on ${src0}`);
  process.exit(L.failed() ? 1 : 0);
})().catch(e => { console.log('crashed', e && e.stack || e); process.exit(2); });
