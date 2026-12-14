// RC50: a workout in progress, its first set saved to the account, the next sets ticked with no signal; the app is
// closed (iOS drops it in the background), and at the next start the log's database does not open, with signal back.
// Closed and reopened as the app says: are the sets ticked with no signal still in the workout?
//   node tests/repro/away_workout.js [source dir] [mode: documents|rows] [state: week1|later] [act: none|tick]
// `tick`: in the visit with the database not opened the lifter ticks a set too, where that visit shows the workout.
const path = require('path');
const STACK = path.join(__dirname, '..', '..');
const { phoneOf, accountOf } = require(path.join(STACK, 'tests', 'sim'));
const { mkSession } = require(path.join(STACK, 'tests', 'simlib'));
const dir = process.argv[2] && process.argv[2] !== '-' ? path.resolve(process.argv[2]) : STACK;
const MODE = process.argv[3] || 'documents';
const STATE = process.argv[4] || 'week1';
const ACT = process.argv[5] || 'none';
const DAY = 86400000;
let fails = 0;
const ok = (c, what, extra) => { if (!c) fails++; console.log((c ? 'ok   ' : 'FAIL ') + what + (c || extra === undefined ? '' : '  -> ' + JSON.stringify(extra))); return !!c; };
const note = (...a) => console.log('note', ...a);
const ticked = S => (S.draft ? S.draft.ex[0].sets.map((x, i) => (x.done ? i + 1 : 0)).filter(Boolean) : null);
const everywhere = S => { const d = ticked(S) || []; const s = S.sessions.filter(x => /^k1/.test(x.id) || x.id === 'k1').flatMap(x => x.ex[0].sets.map(q => q.r)); return { workout: d, inHistory: s }; };

(async () => {
  let R = null;
  if (MODE === 'rows') { const { rowsDb } = require(path.join(STACK, 'tests', 'rowsdb')); R = await rowsDb(); }
  const C = accountOf(MODE === 'rows' ? { rows: { R, name: 'rc50w' } } : {});
  const clock = { t: Date.UTC(2026, 11, 1, 10) };
  const sync = async P => { for (let i = 0; i < 3; i++) { clock.t += 61000; await P.tick(); await P.sync(); } };

  let A = await phoneOf(dir, { name: 'A', clock, seed: 1 }).start(S => { S.sessions.push(mkSession('s1', '2026-11-20'), mkSession('s2', '2026-11-25')); S.settings.onboarded = true; });
  A.signIn(C); await A.sync(); clock.t += 2000; await A.tick();
  if (MODE === 'rows') { await A.settle(); ok(await A.E.switchNow(), '(setup) the account switched to its rows'); await A.sync(); }
  ok(A.inDb(), '(setup) the log is in the database');
  if (STATE === 'later') {
    clock.t += 8 * DAY;
    A = await phoneOf(dir, { name: 'A', clock, seed: 11, storage: A.ls }).start();
    A.signIn(C); await sync(A);
    ok(!A.ls.has(A.E.KEY), '(setup) the old one-text save was let go');
  }
  // At the gym door, with signal: the workout started and its first set ticked, saved to the account.
  A.edit(S => { S.draft = A.E.normalize({ draft: { id: 'k1', date: '2026-12-01', dayIdx: 0, dayName: 'Day 1', routineId: '', ex: [{ exId: 'squat', sets: [11, 12, 13, 14].map((r, i) => ({ w: 100, r, rir: 2, rid: 'k1r' + i })) }] } }).draft; });
  A.edit(S => { S.draft.ex[0].sets[0].done = true; });
  await sync(A);
  // No signal: sets 2 and 3 ticked. Then the app is closed.
  A.off = true;
  for (const i of [1, 2]) { clock.t += 180000; A.edit(S => { S.draft.ex[0].sets[i].done = true; }); clock.t += 2000; await A.tick(); }
  ok(JSON.stringify(ticked(A.state())) === '[1,2,3]', '(setup) three sets ticked on the phone, two of them with no signal', ticked(A.state()));

  // The next start: the database does not open; signal is back.
  clock.t += 120000;
  const B = await phoneOf(dir, { name: 'A', clock, seed: 2, storage: A.ls, dbFails: true }).start();
  B.signIn(C); await sync(B);
  note('the visit with the database not opened shows', JSON.stringify({ away: B.E.device.away, ...everywhere(B.state()) }));
  // The visit shows the log as an older build left it, saves nothing and says so as it starts: a set ticked there is not
  // kept (a known limit of that visit, PENDING NEW-301), so what is asked below is what was saved before it.
  let tickedAway = false;
  if (ACT === 'tick' && B.state().draft) { tickedAway = true; B.edit(S => { S.draft.ex[0].sets[3].done = true; }); await sync(B); note('the lifter ticks set 4 there', JSON.stringify(everywhere(B.state()))); }
  else if (ACT === 'tick') note('the visit shows no workout to tick a set in');

  // Closed and reopened, as the app says.
  clock.t += 60000;
  const A2 = await phoneOf(dir, { name: 'A', clock, seed: 3, storage: A.ls }).start();
  const now = everywhere(A2.state());
  note('reopened, before any sync', JSON.stringify({ ...now, told: A2.toasts }));
  const want = [1, 2, 3];
  const has = v => want.every(n => v.workout.includes(n)) || [12, 13].every(r => v.inHistory.includes(r));
  ok(has(now), `reopened, sets 2 and 3 are still in the workout (or in History)`, now);
  A2.signIn(C); await sync(A2);
  const after = everywhere(A2.state());
  ok(has(after), 'after syncing, they still are', after);
  if (tickedAway) note('set 4, ticked on the visit that saved nothing:', after.workout.includes(4) ? 'kept' : 'not kept (the visit said it saves nothing)');
  note('errors', JSON.stringify(A2.errors().slice(-5)));
  console.log(fails ? `${fails} FAILED on ${dir} (${MODE}, ${STATE}, ${ACT})` : `ALL PASS on ${dir} (${MODE}, ${STATE}, ${ACT})`);
  process.exit(fails ? 1 : 0);
})().catch(e => { console.log('crashed', e && e.stack || e); process.exit(2); });
