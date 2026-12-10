// RC59-4: a phone signed out (its log removed, a fresh starter routine left), a workout begun on that starter with a
// set ticked, Sign In to the account (a first sign-in) mid-workout, then Finish. Kept: the workout, its set and its
// routine (RC58-3). Shown in the notes only, not asked: the log and the account then hold two routines of one name, the
// phone's starter the workout was on and the account's own, as the live 2.81 does.
//   node signin_finish.js <source dir|-> [rows]
const path = require('path');
const L = require('./signlib');
const src0 = process.argv[2] && process.argv[2] !== '-' ? path.resolve(process.argv[2]) : path.join(__dirname, '..', '..');
const dir = L.sourceOf(src0, 262144);
(async () => {
  const ROWS = process.argv.includes('rows');
  const R = ROWS ? await require(path.join(__dirname, '..', 'rowsdb')).rowsDb() : null;
  const C = L.accountOf(R ? { rows: { R, name: 'rc59sf' } } : {});
  const clock = { t: Date.UTC(2026, 11, 8, 10) };
  const until = L.untilOf(clock, 0);
  const G = L.tabGroup();
  const A = L.wire(await L.phoneOf(dir, { name: 'A', clock, seed: 1011, group: G }).start(S => { S.sessions.push(L.mkSession('s1', '2026-11-16')); S.settings.onboarded = true; }), C);
  clock.t += 2000; await A.tick();
  await until(A, L.signIn(A, 'u')); await until(A, A.sync()); await until(A, A.settle());
  if (ROWS) { if (!(await A.E.switchNow())) throw new Error('no switch'); await until(A, A.sync()); }
  clock.t += 60000;
  await until(A, L.signOut(A, true)); await L.turns(40);
  const R0 = A.state().routines[0];
  // A workout begun on the starter the sign-out left, one set ticked.
  A.E.act(() => { A.state().draft = { id: 'wk1', date: '2026-12-08', routineId: R0.id, dayId: R0.days[0].id, dayIdx: 0, dayName: R0.days[0].name, ex: [{ exId: 'bench', sets: [{ w: 60, r: 8, rir: 2, done: true, rid: 'r1' }, { w: 60, r: null, rir: null, done: false, rid: 'r2' }], plan: { repMin: 6, repMax: 10, rir: 2, rest: 120 } }] }; });
  await L.turns(20);
  L.note('build', A.E.DISPLAY_VERSION, 'signed out, workout begun on routine', R0.id.slice(0, 6), JSON.stringify(R0.name), 'routines', JSON.stringify(A.state().routines.map(r => r.id.slice(0, 6))));
  clock.t += 60000;
  await until(A, L.signIn(A, 'u')); for (let i = 0; i < 3; i++) { clock.t += 61000; await until(A, A.tick()); await until(A, A.sync()); }
  const S = A.state();
  const d = S.draft;
  const there = d ? S.routines.some(r => r.id === d.routineId) : null;
  L.note('after the first sign-in:', JSON.stringify({ draft: d ? d.id : null, ticked: d ? d.ex.flatMap(b => b.sets).filter(x => x.done).length : 0, draftRoutine: d ? d.routineId.slice(0, 6) : null, routineInLog: there, routines: S.routines.map(r => r.id.slice(0, 6) + ' ' + r.name), active: S.activeRoutineId.slice(0, 6), account: L.acctIds(C), acctRoutines: ((C.all('u').core || {}).routines || []).map(r => r.id.slice(0, 6)) }));
  L.ok(d && d.id === 'wk1' && d.ex.flatMap(b => b.sets).filter(x => x.done).length === 1, 'the workout and its ticked set are kept');
  L.ok(JSON.stringify(L.acctIds(C)) === '["s1"]', 'the account keeps s1', L.acctIds(C));
  L.ok(there, "the workout's routine is in the log");
  // The workout finished (saved as a session, as Finish saves it), then synced.
  A.E.act(() => { const S = A.state(); const s = A.E.draftSession(S.draft); S.sessions.push(s); S.draft = null; });
  for (let i = 0; i < 3; i++) { clock.t += 61000; await until(A, A.tick()); await until(A, A.sync()); }
  const acctR = ROWS ? (await C.rows()).filter(r => r.kind === 'routine' && r.body != null && !(r.gone_saw !== null && r.gone_saw === r.t && r.gone_saw_dev === r.dev)).map(r => r.id.slice(0, 6) + ' ' + JSON.parse(r.body).name) : ((C.all('u').core || {}).routines || []).map(r => r.id.slice(0, 6) + ' ' + r.name);
  L.note('after Finish:', JSON.stringify({ sessions: L.ids(A), wk1On: ((A.state().sessions.find(x => x.id === 'wk1') || {}).routineId || '').slice(0, 6), active: A.state().activeRoutineId.slice(0, 6), routines: A.state().routines.map(r => r.id.slice(0, 6) + ' ' + r.name), accountRoutines: acctR }));
  console.log(L.failed() ? `${L.failed()} FAILED on ${src0}` : `ALL PASS on ${src0}`);
  process.exit(L.failed() ? 1 : 0);
})().catch(e => { console.log('crashed', e && e.stack || e); process.exit(2); });
