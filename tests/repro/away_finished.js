// RC50-1, the workout finished with no signal: started and its first set ticked with signal (saved to the account),
// the other sets ticked and the workout finished with no signal; then a start on which the log's database does not
// open, with signal back; then a normal start. Expected: the session is in History with its four sets, no workout open.
//   node tests/repro/away_finished.js [source dir] [documents|rows] [week1|later]
const path = require('path');
const STACK = path.join(__dirname, '..', '..');
const { phoneOf, accountOf } = require(path.join(STACK, 'tests', 'sim'));
const { mkSession } = require(path.join(STACK, 'tests', 'simlib'));
const dir = process.argv[2] && process.argv[2] !== '-' ? path.resolve(process.argv[2]) : STACK;
const MODE = process.argv[3] || 'documents';
const STATE = process.argv[4] || 'later';
const DAY = 86400000;
let fails = 0;
const ok = (c, what, extra) => { if (!c) fails++; console.log((c ? 'ok   ' : 'FAIL ') + what + (c || extra === undefined ? '' : '  -> ' + JSON.stringify(extra))); return !!c; };
const note = (...a) => console.log('note', ...a);
const view = S => ({ open: S.draft ? { id: S.draft.id, ticked: S.draft.ex[0].sets.filter(x => x.done).length } : null, k1: S.sessions.filter(x => x.id === 'k1').map(x => x.ex[0].sets.length + ' sets'), sessions: S.sessions.map(x => x.id).sort().join() });
(async () => {
  let R = null;
  if (MODE === 'rows') { const { rowsDb } = require(path.join(STACK, 'tests', 'rowsdb')); R = await rowsDb(); }
  const C = accountOf(MODE === 'rows' ? { rows: { R, name: 'rc50f' } } : {});
  const clock = { t: Date.UTC(2026, 11, 1, 10) };
  const sync = async P => { for (let i = 0; i < 3; i++) { clock.t += 61000; await P.tick(); await P.sync(); } };
  let A = await phoneOf(dir, { name: 'A', clock, seed: 1 }).start(S => { S.sessions.push(mkSession('s1', '2026-11-20'), mkSession('s2', '2026-11-25')); S.settings.onboarded = true; });
  A.signIn(C); await A.sync(); clock.t += 2000; await A.tick();
  if (MODE === 'rows') { await A.settle(); ok(await A.E.switchNow(), '(setup) the account switched to its rows'); await A.sync(); }
  if (STATE === 'later') {
    clock.t += 8 * DAY;
    A = await phoneOf(dir, { name: 'A', clock, seed: 11, storage: A.ls }).start();
    A.signIn(C); await sync(A);
    ok(!A.ls.has(A.E.KEY), '(setup) the old one-text save was let go');
  }
  A.edit(S => { S.draft = A.E.normalize({ draft: { id: 'k1', date: '2026-12-01', dayIdx: 0, dayName: 'Day 1', routineId: '', ex: [{ exId: 'squat', sets: [11, 12, 13, 14].map((r, i) => ({ w: 100, r, rir: 2, rid: 'k1r' + i })) }] } }).draft; });
  A.edit(S => { S.draft.ex[0].sets[0].done = true; });
  await sync(A);
  A.off = true;
  for (const i of [1, 2, 3]) { clock.t += 180000; A.edit(S => { S.draft.ex[0].sets[i].done = true; }); clock.t += 2000; await A.tick(); }
  // Finish, as the app's Finish saves it: the workout's session saved, the workout closed, in one change.
  clock.t += 30000;
  A.E.act(() => { const S = A.state(); const s = A.E.draftSession(S.draft); A.E.setState(A.E.normalize({ ...S, sessions: [...S.sessions, s], draft: null })); });
  clock.t += 2000; await A.tick();
  const want = view(A.state());
  ok(!want.open && want.k1.join() === '4 sets', '(setup) finished with no signal: k1 is in History with four sets, no workout open', want);

  clock.t += 120000;
  const B = await phoneOf(dir, { name: 'A', clock, seed: 2, storage: A.ls, dbFails: true }).start();
  B.signIn(C); await sync(B);
  note('the visit with the database not opened shows', JSON.stringify(view(B.state())));
  clock.t += 60000;
  const A2 = await phoneOf(dir, { name: 'A', clock, seed: 3, storage: A.ls }).start();
  const got = view(A2.state());
  note('reopened, before any sync', JSON.stringify({ ...got, told: A2.toasts }));
  ok(got.k1.join() === '4 sets', 'reopened: k1 is in History with its four sets', got);
  ok(!got.open, 'and no workout is open', got.open);
  A2.signIn(C); await sync(A2); await sync(A2);
  const end = view(A2.state());
  note('after syncing', JSON.stringify({ ...end, told: A2.toasts }));
  ok(end.k1.join() === '4 sets' && !end.open, 'after syncing: k1 in History with four sets, no workout open', end);
  console.log(fails ? `${fails} FAILED on ${dir} (${MODE}, ${STATE})` : `ALL PASS on ${dir} (${MODE}, ${STATE})`);
  process.exit(fails ? 1 : 0);
})().catch(e => { console.log('crashed', e && e.stack || e); process.exit(2); });
