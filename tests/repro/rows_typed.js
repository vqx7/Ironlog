// RC51 probe: RC50-6's class on the rows' read. A change typed in Plan or Settings is saved once the typing pauses
// (act's `soon`, 400 ms); until then the look for edits is not due (edits.ts editsPending reads its timer and
// cloud.pendAt only). The rows' sync reads the account, then looks for edits only `if (editsPending())`
// (rowsync.ts, after pullSince), takes the rows in and takes the log as seen. A number typed while that read is in
// flight: does it keep its own edit time, and stand against an earlier edit of the same record on another phone?
//   node rows_typed.js [source dir] [typed|plain]
// `plain`: the same change made by a tap (saved at once, so its look is due): the control.
// Phones of the app in Node (tests/sim.js): phone A, phone Q, one account whose rows decide.
const path = require('path');
const dir = process.argv[2] && process.argv[2] !== '-' ? path.resolve(process.argv[2]) : path.join(__dirname, '..', '..');
const HOW = process.argv[3] || 'typed';
// `documents`: the account's documents decide (no switch), the read being the documents' listing.
const MODE = process.argv[4] || 'rows';
const STACK = path.join(__dirname, '..', '..');
const { phoneOf, accountOf } = require(path.join(STACK, 'tests', 'sim'));
const { mkSession } = require(path.join(STACK, 'tests', 'simlib'));
let fails = 0;
const ok = (c, what, extra) => { if (!c) fails++; console.log((c ? 'ok   ' : 'FAIL ') + what + (c || extra === undefined ? '' : '  -> ' + JSON.stringify(extra))); return !!c; };
const note = (...a) => console.log('note', ...a);
const turn = () => new Promise(r => setImmediate(r));
(async () => {
  const { rowsDb } = require(path.join(STACK, 'tests', 'rowsdb'));
  const R = await rowsDb();
  const C = accountOf(MODE === 'rows' ? { rows: { R, name: 'rc51t' } } : {});
  const clock = { t: Date.UTC(2026, 10, 22, 10) };
  const A = await phoneOf(dir, { name: 'A', clock, seed: 201 }).start(S => { S.sessions.push(mkSession('s1', '2026-11-16')); S.settings.onboarded = true; });
  clock.t += 2000; await A.tick(); A.signIn(C); await A.sync();
  if (MODE === 'rows') { await A.settle(); ok(await A.E.switchNow(), '(setup) the account switched to its rows'); await A.sync(); }
  const Q = await phoneOf(dir, { name: 'Q', clock, seed: 203 }).start(); Q.signIn(C); await Q.sync();
  for (let i = 0; i < 3; i++) { clock.t += 61000; for (const P of [A, Q]) { await P.tick(); await P.sync(); } await turn(); }
  const chest = P => JSON.stringify((P.state().settings.bands || {}).chest);
  ok(chest(A) === chest(Q), '(setup) both phones hold the same chest target', [chest(A), chest(Q)]);
  const was = JSON.parse(chest(A));
  // The other phone: the chest target's top typed, saved to the account. The earlier edit.
  Q.E.act(() => { Q.state().settings.bands.chest[1] = was[1] + 4; }, { core: true });
  clock.t += 2000; await Q.tick(); await Q.sync();
  // A minute later, on this phone, which has not read the account since: its sync reads the rows, and while that
  // read is in flight the lifter types the chest target's bottom in Settings.
  clock.t += 60000;
  let typed = false;
  A.hook = async (kind, when) => {
    if (typed || kind !== (MODE === 'rows' ? 'rows-pull' : 'list') || when !== 'after') return;
    typed = true;
    A.E.act(() => { A.state().settings.bands.chest[0] = was[0] + 2; }, HOW === 'typed' ? { core: true, soon: true } : { core: true });
  };
  await A.E.cq(A.E.cloudPull); await A.settle();
  A.hook = null;
  ok(typed, '(setup) the lifter typed while the rows were read');
  note('this phone right after its read:', chest(A));
  clock.t += 2000; await A.tick(); await turn();
  for (let i = 0; i < 3; i++) { clock.t += 61000; for (const P of [A, Q]) { await P.tick(); await P.sync(); } await turn(); }
  note('after both phones synced:', JSON.stringify({ A: chest(A), Q: chest(Q), toastsA: A.toasts.slice(-2) }));
  const want = JSON.stringify([was[0] + 2, was[1] + 4]), mine = JSON.stringify([was[0] + 2, was[1]]);
  // A target is one record (settings/bands): the later edit stands whole. This phone's typing is the later edit.
  ok(chest(A) === mine || chest(A) === want, 'this phone keeps the chest target it typed, the later edit', { A: chest(A), typed: was[0] + 2 });
  ok(chest(Q) === chest(A), 'and the other phone holds the same', { A: chest(A), Q: chest(Q) });
  console.log(fails ? `${fails} FAILED on ${dir} (${HOW}, ${MODE})` : `ALL PASS on ${dir} (${HOW}, ${MODE})`);
  process.exit(fails ? 1 : 0);
})().catch(e => { console.log('crashed', e && e.stack || e); process.exit(2); });
