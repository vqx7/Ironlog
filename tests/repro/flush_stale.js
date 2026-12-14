// RC55-1, both tabs running (two windows, or a tab left that runs on), the documents deciding, a poor signal. In tab B the
// lifter corrects s4; tab B's send reads s4's half-month from the account. While that read is on its way (the account
// has answered; the answer has not reached the tab), the lifter corrects s3 (the same half-month) in tab A and tab A
// saves it to the account. Asked: both corrections stay, in both tabs, the account and the app opened again.
//   node flush_stale.js <source dir>
const path = require('path');
const L = require('./rc55lib');
const { phoneOf, accountOf, tabGroup, mkSession, turn, turns, ok, note, nt } = L;
const src0 = process.argv[2] && process.argv[2] !== '-' ? path.resolve(process.argv[2]) : L.STACK;
const N = 1;
const dir = L.sourceOf(src0, 262144);
(async () => {
  const { rowsDb } = require(path.join(L.STACK, 'tests', 'rowsdb'));
  const R = await rowsDb();
  const C = accountOf({ rows: { R, name: 'rc55p3' + N } });
  const clock = { t: Date.UTC(2026, 11, 8, 10) };
  const until = L.untilOf(clock);
  const G = tabGroup();
  const A = await phoneOf(dir, { name: 'A', clock, seed: 311, group: G }).start(S => { S.sessions.push(mkSession('s1', '2026-11-16'), mkSession('s3', '2026-10-27'), mkSession('s4', '2026-10-28'), mkSession('s5', '2026-09-12')); S.settings.onboarded = true; });
  clock.t += 2000; await A.tick(); A.signIn(C); await A.sync(); await A.settle();
  const B = await phoneOf(dir, { name: 'B', clock, seed: 312, group: G }).start(); B.signIn(C); await B.sync();
  for (let i = 0; i < 2; i++) { clock.t += 61000; for (const T of [A, B]) { await T.tick(); await T.sync(); } await turns(20); }
  const acct = () => L.docsView(C);
  note('build', A.E.DISPLAY_VERSION, 'reads of tab B that a save of tab A falls into:', N);
  clock.t += 30000;
  // Each whole read of tab B: answered by the account, then held until tab A has saved one correction.
  let gate = null, open = null, reads = 0, holding = false;
  B.hook = async (kind, when) => { if (kind === 'get' && when === 'after') { reads++; if (reads <= N) { holding = true; gate = new Promise(r => { open = r; }); await gate; } } };
  B.edit(S => { S.sessions.find(x => x.id === 's4').notes = 'corrected in tab B'; }); await turns(10);
  const pull = B.E.cq(B.E.cloudFlush);
  const ids = ['s3', 's1', 's5'];
  for (let k = 0; k < N; k++) {
    for (let i = 0; i < 300 && !holding; i++) await turn();
    if (!holding) { note('tab B made no read number', k + 1); break; }
    clock.t += 2000;
    A.edit(S => { S.sessions.find(x => x.id === ids[k]).notes = 'corrected in tab A'; });
    await turns(10);
    // From 2.91 tab A's account work waits for tab B's under the one lock, for at most 10 s (gate.ts LOCK_MS): the clock runs
    // on until tab A goes on, and the gate keeps tab B from taking in or writing what it read before.
    clock.t += 2000; await until(A, A.tick()); await until(A, A.sync()); await A.settle(); await turns(30);
    note(`read ${k + 1} of tab B on its way; tab A corrected ${ids[k]} and saved it to the account:`, acct().note(ids[k]));
    clock.t += 3000; holding = false; open();
    await turns(6);
  }
  await pull; await B.settle(); await turns(60);
  note('tab B read the account', reads, 'times');
  const view = () => JSON.stringify({ tabA: ids.slice(0, N).map(id => nt(A, id)), tabB: ids.slice(0, N).map(id => nt(B, id)), account: ids.slice(0, N).map(id => acct().note(id)) });
  note('once tab B\'s pull has ended:', view());
  for (let i = 0; i < 4; i++) { clock.t += 61000; for (const T of [A, B]) { await T.tick(); await T.sync(); await turns(40); } }
  note('then:', view(), JSON.stringify([A.toasts.slice(-2), B.toasts.slice(-2)]));
  for (const id of ids.slice(0, N)) ok(nt(A, id) === 'corrected in tab A' && nt(B, id) === 'corrected in tab A' && acct().note(id) === 'corrected in tab A', `${id} keeps the correction made in tab A`, [nt(A, id), nt(B, id), acct().note(id)]);
  ok(nt(A, 's4') === 'corrected in tab B' && nt(B, 's4') === 'corrected in tab B' && acct().note('s4') === 'corrected in tab B', "s4 keeps tab B's correction", [nt(A, 's4'), nt(B, 's4'), acct().note('s4')]);
  const A2 = await phoneOf(dir, { name: 'A2', clock, seed: 313, storage: G.ls }).start(); A2.signIn(C); await A2.sync(); clock.t += 61000; await A2.tick(); await A2.sync();
  ok(ids.slice(0, N).every(id => nt(A2, id) === 'corrected in tab A'), 'the app opened again holds them', ids.slice(0, N).map(id => nt(A2, id)));
  console.log(L.failed() ? `${L.failed()} FAILED on ${src0} (${N})` : `ALL PASS on ${src0} (${N})`);
  process.exit(L.failed() ? 1 : 0);
})().catch(e => { console.log('crashed', e && e.stack || e); process.exit(2); });
