// RC59-2: a rows pass resumed after its push's answer, the other tab having signed out and in meanwhile.
// The rows decide. Tab B's push of a note is on its way (the account took it) when the lifter leaves B; in tab A the
// lifter signs out (the log removed) and in again, A's first read (its crossing) done; A then edits s3 with no signal
// (its push fails). Back in B, which hears what it missed (or not: deaf), its push's answer comes. Then A, the signal
// back, syncs. Asked: the account and both tabs keep s1..s4, s1's note typed in B and s3's typed in A; the rows' notes
// and small key stored are for the later log.
//   node rows_pass_moved.js <source dir|-> [deaf] [what=setting|routine] [lat=60] [noedit] [hold=push|digest]
// hold=digest: B's pass is on a new day, and what is held is its daily check of the account, after the push.
const path = require('path');
const L = require('./signlib');
const src0 = process.argv[2] && process.argv[2] !== '-' ? path.resolve(process.argv[2]) : path.join(__dirname, '..', '..');
const arg = k => process.argv.includes(k);
const opt = Object.fromEntries(process.argv.slice(3).filter(a => a.includes('=')).map(a => a.split('=')));
const LAT = Number(opt.lat || 60), DEAF = arg('deaf'), NOEDIT = arg('noedit'), HOLD = opt.hold || 'push';
const dir = L.sourceOf(src0, 262144);
(async () => {
  const R = await require(path.join(__dirname, '..', 'rowsdb')).rowsDb();
  const C = L.accountOf({ rows: { R, name: 'rc59rp' } });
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
  const rowNote = async id => { const r = (await C.rows()).find(x => x.kind === 'session' && x.id === id); if (!r) return null; const gone = r.gone_saw !== null && r.gone_saw === r.t && r.gone_saw_dev === r.dev; return gone || r.body == null ? null : JSON.parse(r.body).notes; };
  const keys = () => { const rn = JSON.parse(G.ls.get(A.E.KEY + '.rownotes') || 'null'), rw = JSON.parse(G.ls.get(A.E.KEY + '.rownow') || 'null'), dn = JSON.parse(G.ls.get(A.E.KEY + '.notes') || 'null'); return { docsEp: dn && dn.ep % 1e7, rowNotesEp: rn && rn.ep % 1e7, rowNotesN: rn && rn.n, rowNowEp: rw && rw.ep % 1e7, crossed: rw && rw.crossed, out: rw && Object.keys(rw.out || {}) }; };
  L.note('build', A.E.DISPLAY_VERSION, DEAF ? 'B deaf' : 'B hears', 'lat', LAT, 'rows', JSON.stringify(before));
  L.ok(before.length === 4, '(setup) the account holds s1..s4', before);
  // A in the background; in B the lifter types a note on s1, whose push is held after the account took it.
  A.vis('hidden'); await until(A, A.settle()); await L.turns(30); A.freeze();
  B.vis('visible');
  let held = false, open; const gate = new Promise(r => { open = r; });
  B.hook = async (kind, when) => { await slow(); if (!held && kind === (HOLD === 'digest' ? 'rows-digest' : 'rows-push') && when === 'after') { held = true; await gate; } };
  if (HOLD === 'digest') clock.t += 86400000;
  B.edit(S => { S.sessions.find(x => x.id === 's1').notes = 'typed in B'; });
  clock.t += 2000; B.fire();
  for (let i = 0; i < 3000 && !held; i++) { await L.turn(); if (i % 100 === 99) { clock.t += 1000; B.fire(); } }
  L.ok(held, HOLD === 'digest' ? "(setup) B's daily check is on its way, s1 pushed" : "(setup) B's push of s1 is on its way, the account having taken it");
  L.note('the account holds s1 as', JSON.stringify(await rowNote('s1')));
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
  L.note('A signed in again:', JSON.stringify({ log: L.ids(A), status: A.E.cloud.status, s1: (A.state().sessions.find(x => x.id === 's1') || {}).notes, keys: keys() }));
  if (!NOEDIT) {
    // A, with no signal: a note on s3 (its push fails).
    A.off = true;
    if (opt.what === 'setting') A.edit(S => { S.settings.userName = 'typed in A'; });
    else if (opt.what === 'routine') A.edit(S => { S.routines[0].name = 'Renamed in A'; });
    else A.edit(S => { const s = S.sessions.find(x => x.id === 's3'); if (s) s.notes = 'typed in A'; });
    clock.t += 3000; await until(A, A.tick()); await L.turns(40);
    L.note('A edited s3 with no signal:', JSON.stringify({ status: A.E.cloud.status, s3: (A.state().sessions.find(x => x.id === 's3') || {}).notes, keys: keys() }));
  }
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
  const k1 = keys();
  L.note('B shown, its answer in:', JSON.stringify({ on: B.E.cloud.on, status: B.E.cloud.status, log: L.ids(B), keysBefore: k0, keysAfter: k1 }));
  L.ok(k1.rowNotesEp == null || k1.rowNotesEp === k1.docsEp, "the rows' notes stored are for the log the notes describe", k1);
  L.ok(k1.rowNowEp == null || k1.rowNowEp === k1.docsEp, "the rows' small key stored is for the log the notes describe", k1);
  // Back to A: the signal back; then both tabs shown and synced in turn.
  B.vis('hidden'); await until(B, B.settle()); await L.turns(30); B.freeze();
  clock.t += 5000; A.thaw(); A.hook = slow; A.show(); await L.turns(60);
  await A.online(); await L.turns(60);
  L.note('A back online:', JSON.stringify({ status: A.E.cloud.status, s3: (A.state().sessions.find(x => x.id === 's3') || {}).notes, trash: A.state().trash.map(t => t.id + (t.clash ? '*' : '')), toasts: A.toasts.slice(-3), keys: keys() }));
  B.thaw(); B.show(); await L.turns(60);
  for (let i = 0; i < 4; i++) { clock.t += 61000; for (const T of [A, B]) { await until(T, T.tick()); await until(T, T.sync()); await L.turns(40); } }
  const after = await L.rowIds(C);
  const n1 = await rowNote('s1'), n3 = await rowNote('s3');
  L.note('the end:', JSON.stringify({ account: after, s1: n1, s3: n3, A: L.ids(A), B: L.ids(B), A3: (A.state().sessions.find(x => x.id === 's3') || {}).notes, trashA: A.state().trash.map(t => t.id + (t.clash ? '*' : '')), statusA: A.E.cloud.status, statusB: B.E.cloud.status, toastsA: A.toasts.slice(-3), toastsB: B.toasts.slice(-3) }));
  L.ok(JSON.stringify(after) === JSON.stringify(before), 'the account keeps s1..s4', after);
  L.ok(JSON.stringify(L.ids(A)) === JSON.stringify(before) && JSON.stringify(L.ids(B)) === JSON.stringify(before), 'both tabs hold s1..s4', [L.ids(A), L.ids(B)]);
  L.ok(n1 === 'typed in B', "s1 keeps the note typed in B", n1);
  if (!NOEDIT && opt.what === 'setting') {
    const acctName = ((await C.rows()).filter(r => r.kind === 'setting' || r.kind === 'core').map(r => r.kind + '/' + r.id + '=' + String(r.body).slice(0, 60)).filter(x => /userName/.test(x)));
    L.note('settings rows naming userName:', JSON.stringify(acctName));
    L.ok(A.state().settings.userName === 'typed in A' && B.state().settings.userName === 'typed in A', 'the name typed in A is kept in both tabs', [A.state().settings.userName, B.state().settings.userName]);
  } else if (!NOEDIT && opt.what === 'routine') {
    L.ok(A.state().routines.some(r => r.name === 'Renamed in A') && B.state().routines.some(r => r.name === 'Renamed in A'), 'the routine renamed in A keeps its name in both tabs', [A.state().routines.map(r => r.name), B.state().routines.map(r => r.name)]);
  } else if (!NOEDIT) {
    L.ok(n3 === 'typed in A', "s3 keeps the note typed in A, in the account", n3);
    L.ok((A.state().sessions.find(x => x.id === 's3') || {}).notes === 'typed in A' && (B.state().sessions.find(x => x.id === 's3') || {}).notes === 'typed in A', 's3 keeps the note typed in A, in both tabs');
  }
  console.log(L.failed() ? `${L.failed()} FAILED on ${src0}` : `ALL PASS on ${src0}`);
  process.exit(L.failed() ? 1 : 0);
})().catch(e => { console.log('crashed', e && e.stack || e); process.exit(2); });
