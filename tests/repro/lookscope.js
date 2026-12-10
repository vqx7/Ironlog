// RC50-6: REV49's suspicion about the look for edits' scope (edits.ts), tried: in one tab a change that names its documents is saved
// (its look for edits pending, 800 ms), then, before that look, a change to a saved session (it names none) is saved
// while another tab's save is not yet heard here. The save is put off to join the other tab's first (sync.ts
// saveWaiting, mergeIn), and mergeIn's look reads only the documents the first change named. Does the session's edit
// get its time, and does it then stand against an earlier edit of the same session made on another phone?
//   node tests/repro/lookscope.js [source dir] [named|plain] [documents|rows] [unheard|heard]
// `plain`: the same without the first, named change (nothing pending): the control.
// Phones of the app in Node (tests/sim.js): phone P with two tabs, phone Q, one account. The interleaving is made by
// the script (no turn of the event loop between tab B's save and tab A's change): a moment, not taps a person can time.
const path = require('path');
const STACK = path.join(__dirname, '..', '..');
const { phoneOf, accountOf, tabGroup } = require(path.join(STACK, 'tests', 'sim'));
const { mkSession } = require(path.join(STACK, 'tests', 'simlib'));
const dir = process.argv[2] && process.argv[2] !== '-' ? path.resolve(process.argv[2]) : STACK;
const HOW = process.argv[3] || 'named';
const MODE = process.argv[4] || 'documents';
let fails = 0;
const ok = (c, what, extra) => { if (!c) fails++; console.log((c ? 'ok   ' : 'FAIL ') + what + (c || extra === undefined ? '' : '  -> ' + JSON.stringify(extra))); return !!c; };
const note = (...a) => console.log('note', ...a);
const turn = () => new Promise(r => setImmediate(r));
(async () => {
  let R = null;
  if (MODE === 'rows') { const { rowsDb } = require(path.join(STACK, 'tests', 'rowsdb')); R = await rowsDb(); }
  const C = accountOf(MODE === 'rows' ? { rows: { R, name: 'rc50l' } } : {});
  const clock = { t: Date.UTC(2026, 10, 22, 10) };
  const G = tabGroup();
  const A = await phoneOf(dir, { name: 'A', clock, seed: 101, group: G }).start(S => { S.sessions.push(mkSession('s1', '2026-11-16'), mkSession('s2', '2026-11-03')); S.settings.userName = 'start'; S.settings.onboarded = true; });
  clock.t += 2000; await A.tick(); A.signIn(C); await A.sync();
  if (MODE === 'rows') { await A.settle(); ok(await A.E.switchNow(), '(setup) the account switched to its rows'); await A.sync(); }
  // `heard`: tab B open and synced from the start, so tab A has heard it write (then every save of tab A looks for
  // edits at once, sync.ts tabsHeard). Else tab B is opened later and has written nothing before the moment below.
  const HEARD = process.argv[5] === 'heard';
  let B = null;
  if (HEARD) { B = await phoneOf(dir, { name: 'B', clock, seed: 102, group: G }).start(); B.signIn(C); await B.sync(); }
  const Q = await phoneOf(dir, { name: 'Q', clock, seed: 103 }).start(); Q.signIn(C); await Q.sync();
  const all = HEARD ? [A, B, Q] : [A, Q];
  for (let i = 0; i < 3; i++) { clock.t += 61000; for (const P of all) { await P.tick(); await P.sync(); } await turn(); }
  const s1 = P => (P.state().sessions.find(x => x.id === 's1') || {}).notes;
  ok(all.every(P => s1(P) === 'start'), '(setup) the phone and the other phone hold s1 as it started', all.map(s1));
  if (!HEARD) {
    // The app opened in a second tab, which reads the log and writes nothing.
    B = await phoneOf(dir, { name: 'B', clock, seed: 102, group: G }).start(); B.signIn(C);
    await turn(); await turn();
    all.splice(1, 0, B);
  }

  // The other phone: s1's note typed, and saved to the account. This is the earlier edit.
  // `solo` (a sixth argument): the other phone changes nothing, so this phone's correction meets no other edit.
  const SOLO = process.argv[6] === 'solo';
  if (!SOLO) { Q.edit(S => { S.sessions.find(x => x.id === 's1').notes = 'typed on the other phone, earlier'; });
  clock.t += 2000; await Q.tick(); await Q.sync(); }
  // A minute later, on this phone, which has not read the account since:
  clock.t += 60000;
  if (HOW === 'named') {
    // Tab A: a setting changed (a change that names its documents: the core and the workout). Its look for edits is pending.
    A.E.act(() => { A.state().settings.userName = 'a setting changed in tab A'; }, { core: true });
    await turn(); await turn();
  }
  clock.t += 300;
  // Tab B saves something of its own (a weigh-in), and in the same moment, before tab A hears it, tab A's lifter corrects s1's note.
  B.E.act(() => { const S = B.state(); B.E.setState(B.E.normalize({ ...S, bodyweights: [...S.bodyweights, { id: 'w9', date: '2026-11-22', kg: 81, demo: false }] })); });
  A.edit(S => { S.sessions.find(x => x.id === 's1').notes = 'typed on this phone, later'; });
  await turn(); await turn(); await turn();
  ok(s1(A) === 'typed on this phone, later', '(setup) tab A holds its correction of s1', s1(A));
  clock.t += 2000; await A.tick(); await B.tick(); await turn();
  // The edit times this phone's notes hold for s1.
  const N = A.notes() || {};
  const doc = Object.keys(N.recAt || {}).find(d => (N.recAt[d] || {})['sessions/s1'] !== undefined);
  const t = doc ? N.recAt[doc]['sessions/s1'] : undefined;
  note('this phone\'s notes: s1 edited at', t === undefined ? 'no time' : new Date(Math.abs(t)).toISOString() + (t < 0 ? ' (not known)' : ''), '; its fortnight\'s document at', N.editAt && N.editAt['s-2026-11-2'] ? new Date(N.editAt['s-2026-11-2']).toISOString() : 'no time', '; now', new Date(clock.t).toISOString());
  ok(t !== undefined && t > clock.t - 10000, 'the correction of s1 has its own edit time in this phone\'s notes', t === undefined ? null : new Date(Math.abs(t)).toISOString());
  // This phone syncs: its later edit meets the other phone's earlier one.
  for (let i = 0; i < 3; i++) { clock.t += 61000; for (const P of all) { await P.tick(); await P.sync(); } await turn(); }
  note('after every phone synced:', JSON.stringify({ tabA: s1(A), tabB: s1(B), otherPhone: s1(Q), told: [...A.toasts, ...B.toasts].slice(-3) }));
  ok(s1(A) === 'typed on this phone, later' && s1(B) === 'typed on this phone, later', 'this phone keeps its later correction of s1', { tabA: s1(A), tabB: s1(B) });
  ok(s1(Q) === 'typed on this phone, later', 'and the other phone takes it', s1(Q));
  console.log(fails ? `${fails} FAILED on ${dir} (${HOW}, ${MODE})` : `ALL PASS on ${dir} (${HOW}, ${MODE})`);
  process.exit(fails ? 1 : 0);
})().catch(e => { console.log('crashed', e && e.stack || e); process.exit(2); });
