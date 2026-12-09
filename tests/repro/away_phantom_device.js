// RC50-4: more than a week after the update, signed in, the documents deciding (the account not yet switched to its
// rows): one start on which the log's database does not open. That visit has no notes of its own (the old ones went
// with the old save), so it signs in as a new device, writes a device row of its own, and is never seen again. Does
// the account still switch to its rows once this phone has its clean days?
//   node tests/repro/away_phantom_device.js [source dir] [away|control]
// `control`: the same days with no such start. The live app's count of clean days (three) applies.
const path = require('path');
const STACK = path.join(__dirname, '..', '..');
const { phoneOf, accountOf } = require(path.join(STACK, 'tests', 'sim'));
const { mkSession } = require(path.join(STACK, 'tests', 'simlib'));
const dir = process.argv[2] && process.argv[2] !== '-' ? path.resolve(process.argv[2]) : STACK;
const HOW = process.argv[3] || 'away';
const DAY = 86400000;
let fails = 0;
const ok = (c, what, extra) => { if (!c) fails++; console.log((c ? 'ok   ' : 'FAIL ') + what + (c || extra === undefined ? '' : '  -> ' + JSON.stringify(extra))); return !!c; };
const note = (...a) => console.log('note', ...a);
(async () => {
  const { rowsDb } = require(path.join(STACK, 'tests', 'rowsdb')); const R = await rowsDb();
  const C = accountOf({ rows: { R, name: 'rc50p' } });
  const clock = { t: Date.UTC(2026, 11, 1, 10) };
  const sync = async P => { for (let i = 0; i < 3; i++) { clock.t += 61000; await P.tick(); await P.sync(); await P.settle(); } };
  const devs = async () => (await C.rows()).filter(r => r.kind === 'device').map(r => r.id);
  let A = await phoneOf(dir, { name: 'A', clock, seed: 1 }).start(S => { S.sessions.push(mkSession('s1', '2026-11-20'), mkSession('s2', '2026-11-25')); S.settings.onboarded = true; });
  A.signIn(C); await A.sync(); clock.t += 2000; await A.tick(); await A.settle();
  A.edit(S => { S.sessions.push(mkSession('s9', '2026-12-01')); }); await sync(A);
  clock.t += 8 * DAY;
  A = await phoneOf(dir, { name: 'A', clock, seed: 11, storage: A.ls }).start(); A.signIn(C); await sync(A);
  ok(!A.ls.has(A.E.KEY), '(setup) more than a week after the update: the old one-text save was let go');
  const me = A.E.cloud.devId;
  note('(setup) devices of the account:', JSON.stringify(await devs()));
  if (HOW === 'away') {
    clock.t += 3600000;
    const B = await phoneOf(dir, { name: 'A', clock, seed: 2, storage: A.ls, dbFails: true }).start(); B.signIn(C); await sync(B);
    note('the start with the database not opened signs in as', B.E.cloud.devId === me ? 'this phone\'s own device' : 'another device (' + B.E.cloud.devId + ')');
  }
  // The days after: the app opened once a day, its daily check run, as a lifter training does.
  let switched = false, gate = null;
  for (let d = 0; d < 6 && !switched; d++) {
    clock.t += DAY;
    A = await phoneOf(dir, { name: 'A', clock, seed: 20 + d, storage: A.ls }).start(); A.signIn(C); await sync(A); await sync(A);
    gate = A.E.gateNow ? A.E.gateNow() : null;
    switched = !!(A.E.rowsDecideHere && A.E.rowsDecideHere());
    note(`day ${d + 1}:`, switched ? 'the account has switched to its rows' : 'not switched; ' + JSON.stringify(gate));
  }
  const all = await devs();
  note('devices of the account at the end:', JSON.stringify(all));
  ok(all.length === 1, 'the account counts one device, this phone', all);
  ok(switched, 'the account switched to its rows once this phone had its clean days', gate);
  console.log(fails ? `${fails} FAILED on ${dir} (${HOW})` : `ALL PASS on ${dir} (${HOW})`);
  process.exit(fails ? 1 : 0);
})().catch(e => { console.log('crashed', e && e.stack || e); process.exit(2); });
