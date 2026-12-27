// RC58-3: a phone signed out (its log removed, a fresh starter routine left), a workout begun on that starter with a
// set ticked, then Sign In to the account (a first sign-in) mid-workout. Asked: the workout and its ticked set are kept,
// and the workout's routine is still in the log (an untouched starter with no session or workout on it is left out).
//   node signin_workout.js <source dir|->
const path = require('path');
const L = require('./signlib');
const src0 = process.argv[2] && process.argv[2] !== '-' ? path.resolve(process.argv[2]) : path.join(__dirname, '..', '..');
const dir = L.sourceOf(src0, 262144);
(async () => {
  const C = await L.accountNew('rc58wk');
  const clock = { t: Date.UTC(2026, 11, 8, 10) };
  const until = L.untilOf(clock, 0);
  const G = L.tabGroup();
  const A = L.wire(await L.phoneOf(dir, { name: 'A', clock, seed: 1011, group: G }).start(S => { S.sessions.push(L.mkSession('s1', '2026-11-16')); S.settings.onboarded = true; }), C);
  clock.t += 2000; await A.tick();
  await until(A, L.signIn(A, 'u')); await until(A, A.sync()); await until(A, A.settle());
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
  L.note('after the first sign-in:', JSON.stringify({ draft: d ? d.id : null, ticked: d ? d.ex.flatMap(b => b.sets).filter(x => x.done).length : 0, draftRoutine: d ? d.routineId.slice(0, 6) : null, routineInLog: there, routines: S.routines.map(r => r.id.slice(0, 6) + ' ' + r.name), active: S.activeRoutineId.slice(0, 6), account: await L.rowIds(C), acctRoutines: ((await L.held(C)).core.routines || []).map(r => r.id.slice(0, 6)) }));
  L.ok(d && d.id === 'wk1' && d.ex.flatMap(b => b.sets).filter(x => x.done).length === 1, 'the workout and its ticked set are kept');
  L.ok(JSON.stringify(await L.rowIds(C)) === '["s1"]', 'the account keeps s1', await L.rowIds(C));
  L.ok(there, "the workout's routine is in the log");
  console.log(L.failed() ? `${L.failed()} FAILED on ${src0}` : `ALL PASS on ${src0}`);
  process.exit(L.failed() ? 1 : 0);
})().catch(e => { console.log('crashed', e && e.stack || e); process.exit(2); });
