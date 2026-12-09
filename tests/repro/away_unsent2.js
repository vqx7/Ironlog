// RC50-1, other kinds of change: a session deleted, a setting changed, a routine renamed and a session added with no
// signal, none yet sent; then a start on which the log's database does not open, with signal back; then a normal start.
//   node tests/repro/away_unsent2.js [source dir] [mode: documents|rows] [state: week1|later]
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
const view = S => ({ sessions: S.sessions.map(x => x.id).sort().join(','), bin: S.trash.map(x => x.id).sort().join(','), userName: S.settings.userName || '', routine: (S.routines[0] || {}).name, routines: S.routines.length });

(async () => {
  let R = null;
  if (MODE === 'rows') { const { rowsDb } = require(path.join(STACK, 'tests', 'rowsdb')); R = await rowsDb(); }
  const C = accountOf(MODE === 'rows' ? { rows: { R, name: 'rc50b' } } : {});
  const clock = { t: Date.UTC(2026, 11, 1, 10) };
  const sync = async P => { for (let i = 0; i < 3; i++) { clock.t += 61000; await P.tick(); await P.sync(); } };
  let A = await phoneOf(dir, { name: 'A', clock, seed: 1 }).start(S => { S.sessions.push(mkSession('s1', '2026-11-20'), mkSession('s2', '2026-11-25')); S.settings.onboarded = true; });
  A.signIn(C); await A.sync(); clock.t += 2000; await A.tick();
  if (MODE === 'rows') { await A.settle(); ok(await A.E.switchNow(), '(setup) the account switched to its rows'); await A.sync(); }
  // After the update, with signal: the lifter's name set and the routine named (so the account's copies differ from the log as it moved in).
  A.edit(S => { S.settings.userName = 'Name set online'; S.routines[0].name = 'Named online'; });
  await sync(A);
  if (STATE === 'later') {
    clock.t += 8 * DAY;
    A = await phoneOf(dir, { name: 'A', clock, seed: 11, storage: A.ls }).start();
    A.signIn(C); await sync(A);
    ok(!A.ls.has(A.E.KEY), '(setup) the old one-text save was let go');
  }
  note('(setup) on the phone and in the account:', JSON.stringify(view(A.state())));
  // No signal: s1 deleted, the name and the routine's name changed, s9 logged.
  A.off = true; clock.t += 60000;
  A.E.act(() => { const S = A.state(); A.E.toTrash('session', S.sessions.find(x => x.id === 's1')); S.sessions = S.sessions.filter(x => x.id !== 's1'); }, { undo: true });
  clock.t += 5000; await A.tick();
  A.edit(S => { S.settings.userName = 'Name changed with no signal'; });
  clock.t += 5000; await A.tick();
  A.edit(S => { S.routines[0].name = 'Renamed with no signal'; });
  clock.t += 5000; await A.tick();
  A.edit(S => { S.sessions.push(mkSession('s9', '2026-12-01')); });
  clock.t += 5000; await A.tick();
  const want = view(A.state());
  note('with no signal the phone holds:', JSON.stringify(want));

  clock.t += 3600000;
  const B = await phoneOf(dir, { name: 'A', clock, seed: 2, storage: A.ls, dbFails: true }).start();
  B.signIn(C); await sync(B);
  note('the visit with the database not opened shows', JSON.stringify(view(B.state())));

  clock.t += 60000;
  const A2 = await phoneOf(dir, { name: 'A', clock, seed: 3, storage: A.ls }).start();
  const got = view(A2.state());
  note('reopened, before any sync', JSON.stringify({ ...got, told: A2.toasts }));
  ok(got.sessions === want.sessions, 'reopened: History holds s2 and s9, and s1 stays deleted', got.sessions);
  ok(got.bin === want.bin, 'Recently deleted holds s1', got.bin);
  ok(got.userName === want.userName, 'the name is the one changed with no signal', got.userName);
  ok(got.routine === want.routine && got.routines === want.routines, 'the routine keeps the name given with no signal', { routine: got.routine, routines: got.routines });
  A2.signIn(C); await sync(A2);
  const end = view(A2.state());
  ok(JSON.stringify(end) === JSON.stringify(want), 'after syncing, the phone holds what it held with no signal', end);
  note('errors', JSON.stringify(A2.errors().slice(-5)));
  console.log(fails ? `${fails} FAILED on ${dir} (${MODE}, ${STATE})` : `ALL PASS on ${dir} (${MODE}, ${STATE})`);
  process.exit(fails ? 1 : 0);
})().catch(e => { console.log('crashed', e && e.stack || e); process.exit(2); });
