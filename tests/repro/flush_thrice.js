// RC56 probe: RC55-1's read again in a send (sync.ts cloudFlush: `knew`, `continue`), overtaken on every try. The
// documents deciding, two tabs that both run (two windows, or a tab left that runs on), a poor signal. In tab B the
// lifter corrects s4; tab B's send reads s4's half-month. While each of its reads is on its way (the account has
// answered; the answer has not reached the tab), the lifter corrects another session of that half-month in tab A and tab
// A saves it to the account: on every one of the send's tries (WRITE_TRIES, 3), so the send gives up for now ('raced')
// and tries again after its wait.
// Asked: every correction stays, in both tabs, the account and the app opened again, and both tabs end saying synced.
//   node flush_thrice.js <source dir|-> [n=3]
const path = require('path');
const STACK = path.join(__dirname, '..', '..');
const L = require(path.join(STACK, 'tests', 'repro', 'rc55lib'));
const { phoneOf, accountOf, tabGroup, mkSession, turn, turns, ok, note, nt } = L;
const src0 = process.argv[2] && process.argv[2] !== '-' ? path.resolve(process.argv[2]) : STACK;
const nArg = process.argv.find(a => a.startsWith('n='));
const N = Number(nArg ? nArg.slice(2) : 3);
const dir = L.sourceOf(src0, 262144);
(async () => {
  const { rowsDb } = require(path.join(STACK, 'tests', 'rowsdb'));
  const R = await rowsDb();
  const C = accountOf({ rows: { R, name: 'rc56ft' + N } });
  const clock = { t: Date.UTC(2026, 11, 8, 10) };
  const until = L.untilOf(clock);
  const G = tabGroup();
  const ids = ['sa', 'sb', 'sc'];
  const A = await phoneOf(dir, { name: 'A', clock, seed: 811, group: G }).start(S => { for (const [id, d] of [['s1', '2026-11-16'], ['s4', '2026-10-20'], ['sa', '2026-10-21'], ['sb', '2026-10-22'], ['sc', '2026-10-23']]) S.sessions.push(mkSession(id, d)); S.settings.onboarded = true; });
  clock.t += 2000; await A.tick(); A.signIn(C); await A.sync(); await A.settle();
  const B = await phoneOf(dir, { name: 'B', clock, seed: 812, group: G }).start(); B.signIn(C); await B.sync();
  for (let i = 0; i < 2; i++) { clock.t += 61000; for (const T of [A, B]) { await T.tick(); await T.sync(); } await turns(20); }
  const acct = () => L.docsView(C);
  note('build', A.E.DISPLAY_VERSION, "tab B's reads that a save of tab A falls into:", N);
  clock.t += 30000;
  // Tab B: s4 corrected; its send's reads of the half-month are each held until tab A has saved one correction.
  let gate = null, open = null, reads = 0, holding = false;
  B.hook = async (kind, when) => { if (kind === 'get' && when === 'after') { reads++; if (reads <= N) { holding = true; gate = new Promise(r => { open = r; }); await gate; } } };
  B.edit(S => { S.sessions.find(x => x.id === 's4').notes = 'corrected in tab B'; });
  await turns(10);
  clock.t += 2000; B.E.trackEdits && B.E.trackEdits();
  const send = B.E.cq(B.E.cloudFlush);
  // From 2.91 a send stopped at the gate starts again from the log as stored, and may need no read: only the reads made can be overtaken.
  let made = 0;
  for (let k = 0; k < N; k++) {
    for (let i = 0; i < 300 && !holding; i++) await turn();
    if (!holding) { note('tab B made no read number', k + 1); break; }
    clock.t += 2000;
    A.edit(S => { S.sessions.find(x => x.id === ids[k]).notes = 'corrected in tab A'; });
    await turns(10);
    // From 2.91 tab A's account work waits for tab B's under the one lock, for at most 10 s (gate.ts LOCK_MS): the clock runs
    // on until tab A goes on, and the gate keeps tab B from taking in or writing what it read before.
    clock.t += 2000; await until(A, A.tick()); await until(A, A.sync()); await A.settle(); await turns(30);
    note(`read ${k + 1} of tab B's send on its way; tab A corrected ${ids[k]} and saved it to the account:`, acct().note(ids[k]));
    made++;
    clock.t += 1000; holding = false; open();
    await turns(6);
  }
  ok(made >= 1, "(setup) a save of tab A fell into a read of tab B's send", made);
  await send; await turns(60);
  B.hook = null;
  note("tab B's send ended: reads", reads, 'status', B.E.cloud.status, B.E.cloud.err || '');
  const all = ['s4', ...ids.slice(0, made)];
  const want = id => (id === 's4' ? 'corrected in tab B' : 'corrected in tab A');
  const view = () => JSON.stringify({ tabA: all.map(id => nt(A, id)), tabB: all.map(id => nt(B, id)), account: all.map(id => acct().note(id)) });
  note("once tab B's send has ended:", view());
  for (let i = 0; i < 4; i++) { clock.t += 61000; for (const T of [A, B]) { await until(T, T.tick()); await until(T, T.sync()); await turns(40); } }
  note('then:', view(), JSON.stringify([A.toasts.slice(-2), B.toasts.slice(-2)]));
  for (const id of all) ok(nt(A, id) === want(id) && nt(B, id) === want(id) && acct().note(id) === want(id), `${id} keeps its correction`, [nt(A, id), nt(B, id), acct().note(id)]);
  ok(A.E.cloud.status === 'synced' && B.E.cloud.status === 'synced', 'both tabs end saying synced', [A.E.cloud.status, B.E.cloud.status]);
  const A2 = await phoneOf(dir, { name: 'A2', clock, seed: 813, storage: G.ls }).start(); A2.signIn(C); await A2.sync(); clock.t += 61000; await A2.tick(); await A2.sync();
  ok(all.every(id => nt(A2, id) === want(id)), 'the app opened again holds them', all.map(id => nt(A2, id)));
  console.log(L.failed() ? `${L.failed()} FAILED on ${src0} (${N})` : `ALL PASS on ${src0} (${N})`);
  process.exit(L.failed() ? 1 : 0);
})().catch(e => { console.log('crashed', e && e.stack || e); process.exit(2); });
