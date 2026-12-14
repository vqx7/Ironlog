// RC54 probe: what a send takes in from the account, joined with the other tab's unheard save (save.ts writeTakenIn,
// NEW-306's join), where both changed ONE record.
//   node join_stamp.js <source dir> [phone|tabs|control] [docs]
// phone:   another phone corrected s4 a minute ago (in the account). Tab B corrects s3 and sends: its flush reads the
//          account's copy of the half-month; while that read is on its way tab A corrects s4 too (the later edit, on a
//          copy that had not seen the other phone's). The read answers before tab A's storage event reaches tab B.
// tabs:    no other phone. Tab A corrects s3 and goes to the background with its send on its way (frozen). Tab B
//          corrects s4, sends it, then corrects s4 again (the last edit, not yet sent). Tab A comes back: its send's
//          answer reaches it before tab B's storage events.
// control: as `phone`, but tab A's correction is heard by tab B before tab B's flush reads the account.
// Asked: the later correction of s4 is the one kept, in both tabs, the account and the app opened again.
const path = require('path');
const STACK = path.join(__dirname, '..', '..');
const { phoneOf, accountOf, tabGroup } = require(path.join(STACK, 'tests', 'sim'));
const { mkSession } = require(path.join(STACK, 'tests', 'simlib'));
const dir = (process.argv[2] && process.argv[2] !== '-' ? path.resolve(process.argv[2]) : STACK);
const HOW = process.argv[3] || 'phone';
let fails = 0;
const ok = (c, what, extra) => { if (!c) fails++; console.log((c ? 'ok   ' : 'FAIL ') + what + (c || extra === undefined ? '' : '  -> ' + JSON.stringify(extra))); return !!c; };
const note = (...a) => console.log('note', ...a);
const turn = () => new Promise(r => setImmediate(r));
const turns = async n => { for (let k = 0; k < n; k++) await turn(); };
const { untilOf } = require(path.join(STACK, 'tests', 'repro', 'rc55lib'));
(async () => {
  const { rowsDb } = require(path.join(STACK, 'tests', 'rowsdb'));
  const R = await rowsDb();
  const C = accountOf({ rows: { R, name: 'rc54js' + HOW } });
  const clock = { t: Date.UTC(2026, 11, 8, 10) };
  const G = tabGroup();
  const A = await phoneOf(dir, { name: 'A', clock, seed: 511, group: G }).start(S => { S.sessions.push(mkSession('s1', '2026-11-16'), mkSession('s3', '2026-10-27'), mkSession('s4', '2026-10-28')); S.settings.onboarded = true; });
  clock.t += 2000; await A.tick(); A.signIn(C); await A.sync(); await A.settle();
  const B = await phoneOf(dir, { name: 'B', clock, seed: 512, group: G }).start();
  B.signIn(C); await B.sync();
  const P = await phoneOf(dir, { name: 'P', clock, seed: 513 }).start();
  P.signIn(C); await P.sync();
  for (let i = 0; i < 2; i++) { clock.t += 61000; for (const T of [A, B, P]) { await T.tick(); await T.sync(); } await turn(); }
  await turns(20);
  const nt = (T, id) => (T.state().sessions.find(x => x.id === id) || {}).notes;
  const acctNote = id => { const all = C.all('u'); const s = Object.values(all).filter(d => d && Array.isArray(d.sessions)).flatMap(d => d.sessions).find(x => x.id === id); return s ? s.notes : null; };
  note('build', A.E.DISPLAY_VERSION, 'how:', HOW, 's4 at the start:', nt(A, 's4'), nt(B, 's4'), nt(P, 's4'), acctNote('s4'));
  let LATER;
  if (HOW === 'phone' || HOW === 'control') {
    LATER = 'in tab A, later';
    // The other phone corrects s4 and saves it to the account.
    clock.t += 3000;
    P.edit(S => { S.sessions.find(x => x.id === 's4').notes = 'from the other phone, earlier'; });
    await P.tick(); await P.sync(); await P.settle();
    note('the account holds the other phone\'s correction:', acctNote('s4'));
    // A minute later: tab B corrects s3 (its half-month is then to be sent).
    clock.t += 60000;
    B.edit(S => { S.sessions.find(x => x.id === 's3').notes = 'in tab B'; });
    await turns(10);
    let done = false;
    const editA = () => { done = true; clock.t += 1000; A.edit(S => { S.sessions.find(x => x.id === 's4').notes = LATER; }); note('tab A corrected s4 at', clock.t, '(the other phone corrected it', 61, 's before)'); };
    if (HOW === 'control') { editA(); await turns(10); note('tab B heard tab A\'s correction before its flush:', nt(B, 's4')); }
    // The answer reaches tab B's code 50 ms after tab A's edit, its storage event not yet delivered.
    else B.hook = async (kind, when) => { if (!done && kind === 'get' && when === 'after') { editA(); clock.t += 50; } };
    clock.t += 3000; await B.tick(); await B.sync();
    B.hook = null;
  } else {
    LATER = 'tab B, third and last';
    // Tab A corrects s3; tab B hears it. Tab A goes to the background with its send on its way.
    clock.t += 3000;
    A.edit(S => { S.sessions.find(x => x.id === 's3').notes = 'in tab A'; });
    await turns(10);
    ok(nt(B, 's3') === 'in tab A', '(setup) tab B heard tab A\'s correction of s3', nt(B, 's3'));
    A.vis('hidden');
    A.freeze();
    const sent = A.E.cq(A.E.cloudFlush); // on its way: frozen before the account answers
    await turns(5);
    // Tab B corrects s4 and sends it.
    clock.t += 5000;
    B.edit(S => { S.sessions.find(x => x.id === 's4').notes = 'tab B, second'; });
    await turns(5);
    // From 2.91 tab B's account work waits for frozen tab A's under the one lock, for at most 10 s (gate.ts LOCK_MS): the
    // clock runs on until tab B goes on, and the gate keeps tab A from writing or taking in what it read before.
    const until = untilOf(clock);
    clock.t += 3000; await until(B, B.tick()); await until(B, B.sync()); await B.settle();
    note('tab B sent its correction:', acctNote('s4'));
    // Tab B corrects s4 again: the last edit, saved on the phone, not yet sent.
    clock.t += 20000;
    B.edit(S => { S.sessions.find(x => x.id === 's4').notes = LATER; });
    await turns(5);
    note('tab B corrected s4 again at', clock.t, 'on the phone as stored:', JSON.stringify(Object.values(JSON.parse(G.ls.get(A.E.KEY + '.wal')).d).filter(e => e.t && e.t.includes(LATER)).length ? LATER : '(not in the copy)'));
    // The lifter goes back to tab A 10 s later: its send's answer reaches it before tab B's storage events.
    clock.t += 10000;
    A.thaw(); A.vis('visible');
    await sent; await A.settle();
  }
  note('just after:', JSON.stringify({ s4: [nt(A, 's4'), nt(B, 's4')], account: acctNote('s4'), toasts: [A.toasts.slice(-2), B.toasts.slice(-2)] }));
  await turns(40);
  for (let i = 0; i < 3; i++) { clock.t += 61000; for (const T of [A, B, P]) { await T.tick(); await T.sync(); await turns(20); } }
  note('then:', JSON.stringify({ s4: [nt(A, 's4'), nt(B, 's4'), nt(P, 's4')], account: acctNote('s4'), s3: [nt(A, 's3'), nt(B, 's3')] }));
  ok(nt(A, 's4') === LATER && nt(B, 's4') === LATER, 'both tabs keep the later correction of s4', [nt(A, 's4'), nt(B, 's4')]);
  ok(acctNote('s4') === LATER, 'the account keeps it', acctNote('s4'));
  ok(nt(P, 's4') === LATER, 'the other phone holds it', nt(P, 's4'));
  const A2 = await phoneOf(dir, { name: 'A2', clock, seed: 514, storage: G.ls }).start();
  A2.signIn(C); await A2.sync(); clock.t += 61000; await A2.tick(); await A2.sync();
  ok(nt(A2, 's4') === LATER, 'the app opened again holds it', nt(A2, 's4'));
  console.log(fails ? `${fails} FAILED on ${dir} (${HOW})` : `ALL PASS on ${dir} (${HOW})`);
  process.exit(fails ? 1 : 0);
})().catch(e => { console.log('crashed', e && e.stack || e); process.exit(2); });
