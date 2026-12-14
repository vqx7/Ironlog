// RC59-3: Switch Back in one tab while the other signs out and in.
// The rows decide. In tab A the lifter taps Switch Back; its first document write is on its way (the account took it)
// when the lifter leaves A; in tab B the lifter signs out (the log removed) and in again (B's first read held on its way,
// or done); back in A (hearing what it missed, or deaf), the write's answer comes and Switch Back goes on; then both
// tabs sync. Asked: the account (documents and rows), both tabs and the app opened again keep s1..s4.
//   node switchback_moved.js <source dir|-> [deaf] [bread=held|done] [lat=60] [hold=set|read|push]
// hold=read: what is held is Switch Back's read of the documents; hold=push: the write of the layout (the documents
// already written). Otherwise the first document write.
const path = require('path');
const L = require('./signlib');
const src0 = process.argv[2] && process.argv[2] !== '-' ? path.resolve(process.argv[2]) : path.join(__dirname, '..', '..');
const arg = k => process.argv.includes(k);
const opt = Object.fromEntries(process.argv.slice(3).filter(a => a.includes('=')).map(a => a.split('=')));
const LAT = Number(opt.lat || 60), DEAF = arg('deaf'), BREAD = opt.bread || 'held', HOLD = opt.hold || 'set';
const dir = L.sourceOf(src0, 262144);
(async () => {
  const R = await require(path.join(__dirname, '..', 'rowsdb')).rowsDb();
  const C = L.accountOf({ rows: { R, name: 'rc59wb' } });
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
  L.note('build', A.E.DISPLAY_VERSION, DEAF ? 'A deaf' : 'A hears', "B's first read", BREAD, 'held', HOLD, 'lat', LAT, 'rows', JSON.stringify(before), 'rows decide', A.E.rowsDecideHere());
  // B in the background; in A the lifter taps Switch Back, its first document write held after the account took it.
  B.vis('hidden'); await until(B, B.settle()); await L.turns(30); B.freeze();
  let held = false, open; const gate = new Promise(r => { open = r; });
  let wrote = false;
  A.hook = async (kind, when) => {
    await slow();
    if (kind === 'set' && when === 'after') wrote = true;
    const at = HOLD === 'push' ? kind === 'rows-push' && wrote : HOLD === 'read' ? kind === 'list' : kind === 'set';
    if (!held && when === 'after' && at) { held = true; await gate; }
  };
  let backRes = null;
  const back = A.E.switchBack().then(r => { backRes = r; if (r === 'done') A.E.cq(A.E.cloudPull); return r; });
  for (let i = 0; i < 4000 && !held; i++) { await L.turn(); if (i % 100 === 99) { clock.t += 1000; A.fire(); } }
  L.ok(held, `(setup) A's Switch Back has ${HOLD === 'push' ? "the layout's write" : HOLD === 'read' ? 'its read of the documents' : 'a document write'} on its way`);
  A.vis('hidden'); await L.turns(5); A.freeze();
  clock.t += 3000;
  // The lifter goes to B: Sign Out (the log removed), Sign In again.
  B.thaw(); B.show(); await L.turns(60); await until(B, B.settle());
  clock.t += 5000;
  const gone = await (async () => { let r; await until(B, (async () => { r = await L.signOut(B, true); })()); return r; })();
  await L.turns(60);
  L.note('B signed out, the log removed:', gone, JSON.stringify(L.ids(B)));
  clock.t += 20000;
  let bheld = false, bopen = null; const bgate = new Promise(r => { bopen = r; });
  B.hook = async (kind, when) => { await slow(); if (BREAD === 'held' && !bheld && (kind === 'list' || kind === 'rows-pull') && when === 'before') { bheld = true; await bgate; } };
  const signing = L.signIn(B, 'u');
  if (BREAD === 'held') { for (let i = 0; i < 3000 && !bheld; i++) { await L.turn(); if (i % 30 === 29) { clock.t += 1000; B.fire(); } } L.ok(bheld, "(setup) B's first read is on its way"); }
  else { await until(B, signing); await until(B, B.settle()); }
  L.note('B signing in:', JSON.stringify({ log: L.ids(B), on: B.E.cloud.on }));
  // Back to A: thawed (hearing what it missed, unless deaf); its write's answer comes and Switch Back goes on.
  B.vis('hidden'); await L.turns(10); B.freeze();
  clock.t += 4000;
  if (DEAF) A.heard.length = 0;
  A.thaw(); A.show(); await L.turns(20);
  open(); A.hook = slow;
  try { await until(A, back); } catch (e) { L.note('switch back:', String(e && e.message)); }
  if (A.starting) { try { await until(A, A.starting); } catch (e) { L.note('A start:', String(e && e.message)); } }
  await L.turns(100); await until(A, A.settle());
  L.note('A, Switch Back ended:', backRes, JSON.stringify({ on: A.E.cloud.on, status: A.E.cloud.status, log: L.ids(A), rowsDecide: A.E.rowsDecideHere(), docs: L.acctIds(C), rows: await L.rowIds(C) }));
  // Then B: its first read comes back; both tabs shown and synced in turn.
  A.vis('hidden'); await until(A, A.settle()); await L.turns(30); A.freeze();
  clock.t += 5000; B.thaw(); if (bopen) bopen(); B.hook = slow; B.show();
  try { await until(B, signing); } catch (e) { L.note('B sign-in:', String(e && e.message)); }
  await L.turns(60);
  A.thaw(); A.show(); await L.turns(60);
  for (let i = 0; i < 4; i++) { clock.t += 61000; for (const T of [A, B]) { await until(T, T.tick()); await until(T, T.sync()); await L.turns(40); } }
  const docs = L.acctIds(C), rows = await L.rowIds(C);
  const decides = A.E.rowsDecideHere() ? 'rows' : 'docs';
  L.note('the end:', JSON.stringify({ switchBack: backRes, decides, docs, rows, A: L.ids(A), B: L.ids(B), statusA: A.E.cloud.status, statusB: B.E.cloud.status, trashA: A.state().trash.map(t => t.id), toastsA: A.toasts.slice(-3), toastsB: B.toasts.slice(-3) }));
  const acct = decides === 'rows' ? rows : docs;
  L.ok(JSON.stringify(acct) === JSON.stringify(before), `the account keeps s1..s4 (${decides} deciding)`, acct);
  L.ok(JSON.stringify(L.ids(A)) === JSON.stringify(before) && JSON.stringify(L.ids(B)) === JSON.stringify(before), 'both tabs hold s1..s4', [L.ids(A), L.ids(B)]);
  const A2 = L.wire(await L.phoneOf(dir, { name: 'A2', clock, seed: 813, storage: G.ls }).start(), C);
  A2.show(); if (A2.starting) await until(A2, A2.starting); await until(A2, A2.sync());
  L.ok(JSON.stringify(L.ids(A2)) === JSON.stringify(before), 'the app opened again holds s1..s4', L.ids(A2));
  console.log(L.failed() ? `${L.failed()} FAILED on ${src0}` : `ALL PASS on ${src0}`);
  process.exit(L.failed() ? 1 : 0);
})().catch(e => { console.log('crashed', e && e.stack || e); process.exit(2); });
