// RC50: a start on which the log's database does not open ("away"), signed in and online, then a normal start.
// What the phone had not yet sent to the account before the away visit: is it there after?
//   node tests/repro/away_unsent.js [source dir] [mode: documents|rows] [state: week1|later]
// Phones of the app in Node (tests/sim.js of the stack), one storage and database carried across the three starts.
const path = require('path');
const STACK = path.join(__dirname, '..', '..');
const { phoneOf, accountOf } = require(path.join(STACK, 'tests', 'sim'));
const { mkSession } = require(path.join(STACK, 'tests', 'simlib'));
const dir = process.argv[2] && process.argv[2] !== '-' ? path.resolve(process.argv[2]) : STACK;
const MODE = process.argv[3] || 'documents';
const STATE = process.argv[4] || 'week1';
const DAY = 86400000;
let fails = 0;
const ok = (c, what, extra) => { if (!c) fails++; console.log((c ? 'ok   ' : 'FAIL ') + what + (c || extra === undefined ? '' : '  -> ' + JSON.stringify(extra))); return !!c; };
const note = (...a) => console.log('note', ...a);

(async () => {
  let R = null;
  if (MODE === 'rows') { const { rowsDb } = require(path.join(STACK, 'tests', 'rowsdb')); R = await rowsDb(); }
  const C = accountOf(MODE === 'rows' ? { rows: { R, name: 'rc50a' } } : {});
  const clock = { t: Date.UTC(2026, 11, 1, 10) };
  const sync = async P => { for (let i = 0; i < 3; i++) { clock.t += 61000; await P.tick(); await P.sync(); } };
  const bodyOf = r => (r && r.body != null ? (typeof r.body === 'string' ? JSON.parse(r.body) : r.body) : undefined);
  const acctSession = async id => (MODE === 'rows' ? bodyOf((await C.rows()).find(r => r.kind === 'session' && r.id === id)) : Object.values(C.all('u')).flatMap(d => d.sessions || []).find(x => x.id === id));

  // The phone as it updates to this build: two sessions, signed in, synced. The log moves into the database.
  let A = await phoneOf(dir, { name: 'A', clock, seed: 1 }).start(S => { S.sessions.push(mkSession('s1', '2026-11-20'), mkSession('s2', '2026-11-25')); S.settings.onboarded = true; });
  A.signIn(C); await A.sync(); clock.t += 2000; await A.tick();
  if (MODE === 'rows') { await A.settle(); ok(await A.E.switchNow(), '(setup) the account switched to its rows'); await A.sync(); }
  ok(A.inDb(), '(setup) the log is in the database');
  if (STATE === 'later') {
    // More than a week on: the next start lets the log's old text go.
    clock.t += 8 * DAY;
    A = await phoneOf(dir, { name: 'A', clock, seed: 11, storage: A.ls }).start();
    A.signIn(C); await sync(A);
    ok(!A.ls.has(A.E.KEY), '(setup) the old one-text save was let go');
  }
  // Online: a note typed on s2, saved to the account.
  A.edit(S => { S.sessions.find(x => x.id === 's2').notes = 'v1 typed online'; });
  await sync(A);
  ok(((await acctSession('s2')) || {}).notes === 'v1 typed online', '(setup) the account holds the note typed online');
  // No signal (a gym basement): the note corrected, a set changed on s1, and the app closed.
  A.off = true;
  clock.t += 60000;
  A.edit(S => { S.sessions.find(x => x.id === 's2').notes = 'v2 corrected with no signal'; });
  clock.t += 5000; await A.tick();
  A.edit(S => { S.sessions.find(x => x.id === 's1').ex[0].sets[0].w = 62.5; });
  clock.t += 5000; await A.tick();
  ok(A.state().sessions.find(x => x.id === 's2').notes === 'v2 corrected with no signal', '(setup) the phone holds the correction, not yet sent');

  // The next start: the database does not open. Signal is back.
  clock.t += 3600000;
  const B = await phoneOf(dir, { name: 'A', clock, seed: 2, storage: A.ls, dbFails: true }).start();
  B.signIn(C); await sync(B);
  note('the visit with the database not opened shows', JSON.stringify({ away: B.E.device.away, s2: (B.state().sessions.find(x => x.id === 's2') || {}).notes, s1w: ((B.state().sessions.find(x => x.id === 's1') || { ex: [{ sets: [{}] }] }).ex[0].sets[0].w), sessions: B.state().sessions.map(x => x.id).sort() }));

  // Closed and reopened, as the app says: the database opens.
  clock.t += 60000;
  const A2 = await phoneOf(dir, { name: 'A', clock, seed: 3, storage: A.ls }).start();
  const s2a = (A2.state().sessions.find(x => x.id === 's2') || {}).notes, s1a = ((A2.state().sessions.find(x => x.id === 's1') || { ex: [{ sets: [{}] }] }).ex[0].sets[0].w);
  note('reopened, before any sync', JSON.stringify({ s2: s2a, s1w: s1a, told: A2.toasts }));
  ok(s2a === 'v2 corrected with no signal', 'reopened, the phone shows the note as corrected with no signal', s2a);
  ok(s1a === 62.5, 'reopened, the phone shows the set as changed with no signal (62.5)', s1a);
  A2.signIn(C); await sync(A2);
  const s2b = (A2.state().sessions.find(x => x.id === 's2') || {}).notes, s1b = ((A2.state().sessions.find(x => x.id === 's1') || { ex: [{ sets: [{}] }] }).ex[0].sets[0].w);
  ok(s2b === 'v2 corrected with no signal', 'after syncing, the phone still shows the correction', s2b);
  ok(s1b === 62.5, 'after syncing, the phone still shows the set changed', s1b);
  const as2 = ((await acctSession('s2')) || {}).notes, as1 = (((await acctSession('s1')) || { ex: [{ sets: [{}] }] }).ex[0].sets[0].w);
  ok(as2 === 'v2 corrected with no signal', 'and the account holds the correction', as2);
  ok(as1 === 62.5, 'and the account holds the set changed', as1);
  note('errors', JSON.stringify(A2.errors().slice(-5)));
  console.log(fails ? `${fails} FAILED on ${dir} (${MODE}, ${STATE})` : `ALL PASS on ${dir} (${MODE}, ${STATE})`);
  process.exit(fails ? 1 : 0);
})().catch(e => { console.log('crashed', e && e.stack || e); process.exit(2); });
