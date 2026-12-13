// RC62: a rows push carrying the workout's row, refused whole by the account because the workout was written there
// first (rows_draft_stale), its refusal coming after the other tab signed out and in. rowsync.ts sendOut's catch puts
// back the writes it had marked and writes the small key (nowOut) with no check that the notes are still its log's;
// RC60's guard in nowOut, which refused a small key of the log before over a later log's, was taken out in b12bbe6.
// The rows decide. A workout w1 is open and agreed in both tabs. In tab B the lifter ticks a set of w1; B's pass pushes
// the workout's row (over the copy agreed), the push on its way (not yet at the account) when the lifter leaves B. In
// tab A (hearing B's tick, as a tab shown does) the lifter ticks the next set and taps Sign Out: its send first writes the
// workout with both ticks, so the account's workout row moves on past the copy B's push names; the log is removed. A signs in again (its first read, the crossing, done),
// then, with no signal, deletes s3 (what=del) or types a note on s3 (what=note). Back in B (hearing what it missed, or
// deaf), B's push reaches the account and is refused as stale. Then A, the signal back, syncs, and both tabs sync in turn.
// Asked: s3 deleted in A stays deleted in the account and both tabs (what=del), or keeps the note typed in A (what=note);
// nothing is said of two devices; the rows' small key stored is for the log the notes describe, all along.
//   node rows_draft_stale.js <source dir|-> [deaf] [what=del|note] [lat=60] [trace=1] [diag=catch|guard]
const path = require('path');
const HEAD = path.join(__dirname, '..', '..');
const L = require(path.join(HEAD, 'tests', 'repro', 'signlib'));
const src0 = process.argv[2] && process.argv[2] !== '-' ? path.resolve(process.argv[2]) : HEAD;
const arg = k => process.argv.includes(k);
const opt = Object.fromEntries(process.argv.slice(3).filter(a => a.includes('=')).map(a => a.split('=')));
const LAT = Number(opt.lat || 60), DEAF = arg('deaf'), WHAT = opt.what || 'del';
// trace=1: a copy that says when sendOut's catch runs, and each small key written (its log and whether it crossed).
const TRACE = opt.trace === '1';
const PATCH = TRACE ? [['rowsync.ts', `      if (!/rows_draft_(stale|time)/.test(said(e))) throw e;\n`, `      { const g = globalThis as unknown as { RC62?: (m: string) => void }; if (g.RC62) g.RC62('sendOut push failed: ' + said(e) + ' W.ep ' + W.ep); }\n      if (!/rows_draft_(stale|time)/.test(said(e))) throw e;\n`], ['rowsync.ts', `  if (prefSet(NOW_KEY, text)) nowText = text;\n`, `  { const g = globalThis as unknown as { RC62?: (m: string) => void }; if (g.RC62) g.RC62('nowOut writes ep ' + W.ep + ' crossed ' + W.crossed + ' over stored ep ' + String((nowStored() || '').match(/"ep":(\\d+)/)?.[1])); }\n  if (prefSet(NOW_KEY, text)) nowText = text;\n`]] : [];
// diag=catch: a copy whose sendOut catch stops where the notes moved (otherTab), as its answer path does; diag=guard: a
// copy with RC60's guard in nowOut put back. Diagnostics only, to show where the fault is.
const DIAG = {
  catch: [['rowsync.ts', `      if (!/rows_draft_(stale|time)/.test(said(e))) throw e;\n`, `      if (!/rows_draft_(stale|time)/.test(said(e))) throw e;\n      if (!otherTab(N.ep)) return false;\n`]],
  guard: [['rowsync.ts', `  if (!logOnPhone()) return;\n  const text = JSON.stringify(W);\n`, `  if (!logOnPhone()) return;\n  { const t = nowStored(); const m = t ? (JSON.parse(t) as { ep?: number }) : null; if (m && typeof m.ep === 'number' && m.ep > W.ep) return; }\n  const text = JSON.stringify(W);\n`]]
}[opt.diag] || [];
globalThis.RC62 = m => console.log('trace', m);
const dir = L.sourceOf(src0, 262144, [...PATCH, ...DIAG]);
const startW = (P, id) => P.edit(S => { S.draft = P.E.normalize({ draft: { id, date: '2026-12-08', dayIdx: 0, dayName: 'Day 1', routineId: '', ex: [{ exId: 'squat', sets: [11, 12, 13, 14].map((r, i) => ({ w: 100, r, rir: 2, rid: id + 'r' + i })) }] } }).draft; });
const tick = (P, i) => P.edit(S => { S.draft.ex[0].sets[i].done = true; });
(async () => {
  const R = await require(path.join(HEAD, 'tests', 'rowsdb')).rowsDb();
  const C = L.accountOf({ rows: { R, name: 'rc62ds' } });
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
  // A workout begun in A, saved to the account and agreed in both tabs.
  startW(A, 'w1');
  for (let i = 0; i < 3; i++) { clock.t += 61000; for (const T of [A, B]) { await until(T, T.tick()); await until(T, T.sync()); } await L.turns(30); }
  const slow = async () => { for (let i = 0; i < LAT; i++) await L.turn(); };
  for (const T of [A, B]) T.hook = slow;
  const before = await L.rowIds(C);
  const rowOf = async (kind, id) => (await C.rows()).find(x => x.kind === kind && x.id === id) || null;
  const rowNote = async id => { const r = await rowOf('session', id); if (!r) return null; const gone = r.gone_saw !== null && r.gone_saw === r.t && r.gone_saw_dev === r.dev; return gone || r.body == null ? null : JSON.parse(r.body).notes; };
  // The notes under the keys each build keeps them (sim.js P.notes, P.rowNotes, P.rowNow: 2.85's own keys, else the older ones).
  const keys = () => { const rn = A.rowNotes(), rw = A.rowNow(), dn = A.notes(); return { docsEp: dn && dn.ep, rowNotesEp: rn && rn.ep, rowNowEp: rw && rw.ep, crossed: rw && rw.crossed }; };
  // Every write of the rows' small key watched: one naming an earlier log than the notes as stored then is noted.
  const nowKey = A.nowKey(), notesKey = G.ls.has(A.E.KEY + '.notes') ? A.E.KEY + '.notes' : A.E.KEY + '.sync';
  const overs = [];
  const set0 = G.ls.set.bind(G.ls);
  G.ls.set = (k, v) => {
    if (k === nowKey) { try { const w = JSON.parse(v), n = JSON.parse(G.ls.get(notesKey) || 'null'), was = JSON.parse(G.ls.get(nowKey) || 'null'); if (w && n && typeof n.ep === 'number' && w.ep < n.ep) overs.push({ wrote: w.ep, crossed: w.crossed, notesEp: n.ep, over: was && was.ep }); } catch (e) { /* not JSON: not the app's */ } }
    return set0(k, v);
  };
  // Each push the account refused, by the phone that sent it.
  const refusals = [];
  const call0 = R.call;
  R.call = async (...a) => { const at = C.calls.length - 1; try { return await call0(...a); } catch (e) { if (a[2] === 'push') refusals.push({ who: (C.calls[at] || {}).who, keys: ((C.calls[at] || {}).keys || []).join(','), why: String(e.message).slice(0, 40) }); throw e; } };
  const dRow = await rowOf('draft', 'draft');
  L.note('build', A.E.DISPLAY_VERSION, DEAF ? 'B deaf' : 'B hears', 'what', WHAT, 'lat', LAT, 'rows', JSON.stringify(before), 'workout row', dRow && JSON.parse(dRow.body || 'null') && JSON.parse(dRow.body).id, 'drafts', A.state().draft && A.state().draft.id, B.state().draft && B.state().draft.id);
  L.ok(before.length === 4 && dRow && dRow.body && JSON.parse(dRow.body).id === 'w1' && B.state().draft && B.state().draft.id === 'w1', '(setup) the account holds s1..s4 and the workout w1, open in both tabs', before);
  // A in the background; in B the lifter ticks a set of w1; B's push of the workout's row held before it reaches the account.
  A.vis('hidden'); await until(A, A.settle()); await L.turns(30); A.freeze();
  B.vis('visible');
  let held = false, open, landed = null; const gate = new Promise(r => { open = r; });
  B.hook = async (kind, when) => {
    await slow();
    if (!held && kind === 'rows-push' && when === 'before') {
      const last = C.calls.length;
      if (TRACE) console.log('trace held B push at call', last, new Error().stack.split('\n').slice(2, 9).join(' | '));
      held = true; await gate;
      landed = { at: last };
    }
  };
  tick(B, 0);
  clock.t += 2000; B.fire();
  for (let i = 0; i < 3000 && !held; i++) { await L.turn(); if (i % 100 === 99) { clock.t += 1000; B.fire(); } }
  L.ok(held, "(setup) B's push of the workout's row (a set ticked) is on its way, not yet at the account");
  B.vis('hidden'); await L.turns(5); B.freeze();
  clock.t += 3000;
  // A: shown (it hears B's tick); Sign Out: its send writes the workout first, then the log is removed.
  A.thaw(); A.show(); await L.turns(60); await until(A, A.settle());
  // In A the lifter ticks the next set, so A's send writes a copy of the workout other than the one B's push carries.
  tick(A, 1); clock.t += 2000;
  L.note('A shown, a set ticked there too:', JSON.stringify({ ticked: A.state().draft ? A.state().draft.ex[0].sets.filter(s => s.done).length : null }));
  clock.t += 5000;
  const gone = await (async () => { let r; await until(A, (async () => { r = await L.signOut(A, true); })()); return r; })();
  await L.turns(60);
  const dRow2 = await rowOf('draft', 'draft');
  L.note('A signed out:', gone ? 'the log removed' : 'the log kept', JSON.stringify({ log: L.ids(A), acctWorkoutTicked: dRow2 && dRow2.body && JSON.parse(dRow2.body) ? JSON.parse(dRow2.body).ex[0].sets.filter(s => s.done).length : null, acctWorkoutT: dRow2 && dRow2.t, wasT: dRow && dRow.t }));
  L.ok(gone, '(setup) the sign-out removed the log');
  L.ok(dRow2 && dRow && dRow2.t !== dRow.t, "(setup) the account's workout row moved on (A's send of B's tick)", { was: dRow && dRow.t, now: dRow2 && dRow2.t });
  clock.t += 20000;
  await until(A, L.signIn(A, 'u')); A.starting = null; await until(A, A.settle());
  for (let i = 0; i < 2; i++) { clock.t += 3000; await until(A, A.tick()); await L.turns(40); }
  L.note('A signed in again:', JSON.stringify({ log: L.ids(A), draft: A.state().draft && A.state().draft.id, status: A.E.cloud.status, keys: keys() }));
  A.off = true;
  if (WHAT === 'del') A.E.act(() => { const S = A.state(); const s = S.sessions.find(x => x.id === 's3'); A.E.toTrash('session', s); S.sessions = S.sessions.filter(x => x.id !== 's3'); }, { undo: true });
  else A.edit(S => { const s = S.sessions.find(x => x.id === 's3'); if (s) s.notes = 'typed in A'; });
  clock.t += 3000; await until(A, A.tick()); await L.turns(40);
  const kA = keys();
  L.note('A changed s3 with no signal:', JSON.stringify({ status: A.E.cloud.status, has3: L.ids(A).includes('s3'), keys: kA }));
  // The lifter goes to B: thawed (hearing what it missed, unless deaf), shown; its push reaches the account.
  A.vis('hidden'); await L.turns(10); A.freeze();
  clock.t += 4000;
  if (DEAF) B.heard.length = 0;
  B.thaw(); B.show(); await L.turns(20);
  const k0 = keys();
  open();
  await L.turns(400);
  if (B.starting) await until(B, B.starting);
  await until(B, B.settle()); await L.turns(60);
  const kB = keys();
  if (TRACE) L.note('B calls:', JSON.stringify(C.calls.map((c, i) => [i, c.who, c.name, c.keys.join(',')]).filter(x => x[1] === 'B')), 'held at', landed && landed.at, 'log', JSON.stringify(B.E.logBuf.slice(-5).map(x => x.a + ': ' + String(x.m).slice(0, 100))));
  L.note('B shown, its push answered:', JSON.stringify({ refusals, on: B.E.cloud.on, status: B.E.cloud.status, logB: L.ids(B), keysBefore: k0, keysAfter: kB, toastsB: B.toasts.slice(-2), errsB: B.errors().slice(-3) }));
  L.ok(refusals.some(r => r.who === 'B' && /draft\/draft/.test(r.keys) && /rows_draft_stale/.test(r.why)), "(setup) B's push of the workout's row was refused as stale", refusals);
  L.ok(!overs.length, 'no small key of an earlier log was written over the notes of a later one', overs);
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
