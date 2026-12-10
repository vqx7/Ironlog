// RC60: a rows send in more than one part (rowsync.ts sendOut: WRITE_ROWS rows a push), the first part's answer
// coming after the other tab signed out and in. The rows decide. In tab B the lifter brings in 210 sessions at once
// (one change, as an import does); B's pass sends them in two pushes, the first taken by the account and its answer on
// its way when the lifter leaves B. In tab A the lifter signs out (the log removed) and in again, A's first read (its
// crossing) done; A then, with no signal, deletes s3. Back in B (hearing what it missed, or deaf), the answer comes and
// B's send goes on. Then A, the signal back, syncs, and both tabs sync in turn.
// Asked: s3 deleted in A stays deleted in the account and both tabs; the 210 sessions are in the account and both tabs;
// nothing is said of two devices; the rows' small key stored is for the log the notes describe.
//   node rc60_rows_parts.js <source dir|-> [deaf] [lat=60] [what=del|note]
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
  const C = L.accountOf({ rows: { R, name: 'rc60pt' } });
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
  const many = Array.from({ length: 210 }, (_, i) => 'm' + String(i).padStart(3, '0'));
  const rowNote = async id => { const r = (await C.rows()).find(x => x.kind === 'session' && x.id === id); if (!r) return null; const gone = r.gone_saw !== null && r.gone_saw === r.t && r.gone_saw_dev === r.dev; return gone || r.body == null ? null : JSON.parse(r.body).notes; };
  const keys = () => { const rn = JSON.parse(G.ls.get(A.E.KEY + '.rownotes') || 'null'), rw = JSON.parse(G.ls.get(A.E.KEY + '.rownow') || 'null'), dn = JSON.parse(G.ls.get(A.E.KEY + '.notes') || 'null'); return { docsEp: dn && dn.ep, rowNotesEp: rn && rn.ep, rowNowEp: rw && rw.ep, crossed: rw && rw.crossed }; };
  L.note('build', A.E.DISPLAY_VERSION, DEAF ? 'B deaf' : 'B hears', 'what', WHAT, 'lat', LAT, 'rows', JSON.stringify(before));
  // A in the background; in B the lifter brings in 210 sessions at once; B's first push held after the account took it.
  A.vis('hidden'); await until(A, A.settle()); await L.turns(30); A.freeze();
  B.vis('visible');
  let pushes = 0, held = false, open; const gate = new Promise(r => { open = r; });
  B.hook = async (kind, when) => { await slow(); if (kind === 'rows-push' && when === 'after') { pushes++; if (!held && pushes === 1) { held = true; await gate; } } };
  B.E.act(() => { const S = B.state(); B.E.setState(B.E.normalize({ ...S, sessions: [...S.sessions, ...many.map((id, i) => L.mkSession(id, '2026-0' + (1 + (i % 9)) + '-1' + (i % 9), 'brought in'))] })); });
  clock.t += 2000; B.fire();
  for (let i = 0; i < 4000 && !held; i++) { await L.turn(); if (i % 100 === 99) { clock.t += 1000; B.fire(); } }
  const callsB = C.calls.filter(c => c.who === 'B' && c.name === 'push');
  L.ok(held, "(setup) B's first push of the 210 sessions is on its way, the account having taken it", { pushes: callsB.map(c => c.n) });
  L.note('B pushed so far (rows a push):', JSON.stringify(callsB.map(c => c.n)));
  B.vis('hidden'); await L.turns(5); B.freeze();
  clock.t += 3000;
  A.thaw(); A.show(); await L.turns(60); await until(A, A.settle());
  // A: Sign Out (the log removed), Sign In again, its first read (the crossing) done.
  clock.t += 5000;
  const gone = await (async () => { let r; await until(A, (async () => { r = await L.signOut(A, true); })()); return r; })();
  await L.turns(60);
  L.note('A signed out, the log removed:', gone, 'sessions', L.ids(A).length);
  clock.t += 20000;
  await until(A, L.signIn(A, 'u')); A.starting = null; await until(A, A.settle());
  for (let i = 0; i < 2; i++) { clock.t += 3000; await until(A, A.tick()); await L.turns(40); }
  L.note('A signed in again:', JSON.stringify({ sessions: L.ids(A).length, status: A.E.cloud.status, keys: keys() }));
  A.off = true;
  if (WHAT === 'del') A.E.act(() => { const S = A.state(); const s = S.sessions.find(x => x.id === 's3'); A.E.toTrash('session', s); S.sessions = S.sessions.filter(x => x.id !== 's3'); }, { undo: true });
  else A.edit(S => { const s = S.sessions.find(x => x.id === 's3'); if (s) s.notes = 'typed in A'; });
  clock.t += 3000; await until(A, A.tick()); await L.turns(40);
  L.note('A changed s3 with no signal:', JSON.stringify({ status: A.E.cloud.status, has3: L.ids(A).includes('s3'), keys: keys() }));
  // The lifter goes to B: thawed (hearing what it missed, unless deaf), shown; its push's answer comes.
  A.vis('hidden'); await L.turns(10); A.freeze();
  clock.t += 4000;
  if (DEAF) B.heard.length = 0;
  B.thaw(); B.show(); await L.turns(20);
  const k0 = keys();
  open();
  await L.turns(300);
  if (B.starting) await until(B, B.starting);
  await until(B, B.settle());
  L.note('B shown, its answer in:', JSON.stringify({ status: B.E.cloud.status, sessions: L.ids(B).length, has3: L.ids(B).includes('s3'), keysBefore: k0, keysAfter: keys(), toastsB: B.toasts.slice(-2) }));
  // Back to A: the signal back; then both tabs shown and synced in turn.
  B.vis('hidden'); await until(B, B.settle()); await L.turns(30); B.freeze();
  clock.t += 5000; A.thaw(); A.hook = slow; A.show(); await L.turns(60);
  await A.online(); await L.turns(60);
  B.thaw(); B.show(); await L.turns(60);
  for (let i = 0; i < 4; i++) { clock.t += 61000; for (const T of [A, B]) { await until(T, T.tick()); await until(T, T.sync()); await L.turns(40); } }
  const after = await L.rowIds(C);
  const two = [...A.toasts, ...B.toasts].filter(t => /two devices/.test(t));
  const n3 = await rowNote('s3');
  L.note('the end:', JSON.stringify({ account: after.length, acct3: after.includes('s3'), s3: n3, A: L.ids(A).length, B: L.ids(B).length, A3: L.ids(A).includes('s3'), B3: L.ids(B).includes('s3'), statusA: A.E.cloud.status, statusB: B.E.cloud.status, toastsA: A.toasts.slice(-3), toastsB: B.toasts.slice(-3) }));
  const wantIds = [...before, ...many].filter(x => WHAT !== 'del' || x !== 's3').sort();
  L.ok(JSON.stringify(after) === JSON.stringify(wantIds), WHAT === 'del' ? 'the account holds s1, s2, s4 and the 210 sessions, s3 deleted' : 'the account holds s1..s4 and the 210 sessions', { missing: wantIds.filter(x => !after.includes(x)).slice(0, 5), extra: after.filter(x => !wantIds.includes(x)).slice(0, 5) });
  L.ok(JSON.stringify(L.ids(A)) === JSON.stringify(wantIds) && JSON.stringify(L.ids(B)) === JSON.stringify(wantIds), 'both tabs hold the same sessions as the account should', { A: L.ids(A).length, B: L.ids(B).length, A3: L.ids(A).includes('s3'), B3: L.ids(B).includes('s3') });
  if (WHAT !== 'del') L.ok(n3 === 'typed in A', 's3 keeps the note typed in A, in the account', n3);
  L.ok(two.length === 0, 'nothing is said of edits on two devices', two);
  console.log(L.failed() ? `${L.failed()} FAILED on ${src0}` : `ALL PASS on ${src0}`);
  process.exit(L.failed() ? 1 : 0);
})().catch(e => { console.log('crashed', e && e.stack || e); process.exit(2); });
