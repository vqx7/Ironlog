// RC50, an edge seen while writing away_phantom_device.js: the log moved into the database and nothing saved since (no
// write-ahead copy yet), the old one-text save let go after its week, then a start on which the database does not
// open. logstore.ts notOpened reads "no write-ahead copy" as "the log never moved in", so the visit is not marked as
// one whose log did not open.
//   node tests/repro/away_no_wal.js [source dir]
const path = require('path');
const STACK = path.join(__dirname, '..', '..');
const { phoneOf } = require(path.join(STACK, 'tests', 'sim'));
const { mkSession } = require(path.join(STACK, 'tests', 'simlib'));
const dir = process.argv[2] && process.argv[2] !== '-' ? path.resolve(process.argv[2]) : STACK;
(async () => {
  const clock = { t: Date.UTC(2026, 11, 1, 10) };
  let A = await phoneOf(dir, { name: 'A', clock, seed: 1 }).start(S => { S.sessions.push(mkSession('s1', '2026-11-20'), mkSession('s2', '2026-11-25')); S.settings.onboarded = true; });
  console.log('note after the update: in the database', A.inDb(), '; write-ahead copy', A.ls.has(A.E.KEY + '.wal'), '; sessions', A.state().sessions.length);
  clock.t += 8 * 86400000;
  A = await phoneOf(dir, { name: 'A', clock, seed: 2, storage: A.ls }).start();
  console.log('note eight days on, nothing saved since: old save kept', A.ls.has(A.E.KEY), '; write-ahead copy', A.ls.has(A.E.KEY + '.wal'), '; sessions', A.state().sessions.length);
  const B = await phoneOf(dir, { name: 'A', clock, seed: 3, storage: A.ls, dbFails: true }).start();
  const away = B.E.device.away, n = B.state().sessions.length, onb = !!B.state().settings.onboarded;
  console.log('note the start with the database not opened:', JSON.stringify({ markedAsNotOpened: away, sessions: n, setUpDone: onb }));
  const ok = away === true || n === 2;
  console.log((ok ? 'ok   ' : 'FAIL ') + 'the visit shows the two sessions, or is marked as one whose log did not open (so it says so and shows no Set Up)');
  console.log(ok ? `ALL PASS on ${dir}` : `1 FAILED on ${dir}`);
  process.exit(ok ? 0 : 1);
})().catch(e => { console.log('crashed', e && e.stack || e); process.exit(2); });
