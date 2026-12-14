// RC56-1: Sign Out (the default, the log removed from the phone: account.ts acctSignOut, which ends in sync.ts
// cloudStop(true), the notes forgotten, then an empty log saved) in tab A, its answer still on its way when the lifter
// goes to tab B. The documents deciding, two tabs of one phone, one in front at a time (the other frozen, as iOS freezes
// a tab in the background); the write-ahead copy small (cap=4096, as tests/repro/paced_walk.js has it), so tab A, back,
// reads tab B's documents from the database.
//   Tab A: the lifter taps Sign Out; the log is sent first (out(): cloudFlush), then the sign-out's request goes out; the
//   lifter goes to tab B before it is answered (tab A frozen with it on its way).
//   Tab B: the lifter logs three sessions; tab B saves them to the account.
//   Back to tab A: the sign-out's answer reaches it as it comes back, before the storage events it missed (the 'answer'
//   order of the paced walks): the notes are forgotten and the empty log saved; then the page is told it is shown.
//   Later the lifter goes to tab B, which hears the sign-out first (SIGNED_OUT: cloudStop, account.ts), then tab A's
//   empty log; so tab B sends nothing more.
//   Days later the app is opened again and signed in to the same account.
// Asked: the notes on the phone after the sign-out name no account, and signing in again deletes nothing in the
// account: every session is still there and comes back to the phone.
//   node signout_answer.js <source dir|-> [cap=<n>] [vis] [deaf] [rows]
// rows: the account's rows decide (switched at the start), where the account is read by its rows.
// editA: the lifter logs a weigh-in in tab A after the sign-out, before anything else (a control: that save writes the notes).
// cap: the write-ahead copy's size (4096 by default; 262144 as shipped, where tab A reads no database: the control).
// vis: the page is told it is shown before the answer arrives (the 'vis' order). deaf: tab A never hears the events it missed.
const path = require('path');
const STACK = path.join(__dirname, '..', '..');
const L = require(path.join(STACK, 'tests', 'repro', 'rc55lib'));
const { phoneOf, accountOf, tabGroup, mkSession, turn, turns, ok, note } = L;
const src0 = process.argv[2] && process.argv[2] !== '-' ? path.resolve(process.argv[2]) : STACK;
const capArg = process.argv.find(a => a.startsWith('cap='));
const CAP = Number(capArg ? capArg.slice(4) : 4096);
const VIS = process.argv.includes('vis'), DEAF = process.argv.includes('deaf'), ROWS = process.argv.includes('rows'), EDIT_A = process.argv.includes('editA');
const dir = L.sourceOf(src0, CAP);
(async () => {
  const { rowsDb } = require(path.join(STACK, 'tests', 'rowsdb'));
  const R = await rowsDb();
  const C = accountOf({ rows: { R, name: 'rc56sa' + CAP + VIS + DEAF + ROWS } });
  const clock = { t: Date.UTC(2026, 11, 8, 10) };
  const until = L.untilOf(clock);
  const G = tabGroup();
  const A = await phoneOf(dir, { name: 'A', clock, seed: 711, group: G }).start(S => { for (const [id, d] of [['s1', '2026-11-16'], ['s2', '2026-11-03'], ['s3', '2026-10-27'], ['s4', '2026-10-20']]) S.sessions.push(mkSession(id, d)); S.settings.onboarded = true; S.settings.userName = 'start'; });
  clock.t += 2000; await A.tick(); A.signIn(C); await A.sync(); await A.settle();
  if (ROWS) { if (!(await A.E.switchNow())) throw new Error('no switch'); await A.sync(); }
  const B = await phoneOf(dir, { name: 'B', clock, seed: 712, group: G }).start(); B.signIn(C); await B.sync();
  for (let i = 0; i < 2; i++) { clock.t += 61000; for (const T of [A, B]) { await until(T, T.tick()); await until(T, T.sync()); } await turns(30); }
  let rowsNow = [];
  const acctIds = () => {
    if (ROWS) return rowsNow.filter(r => r.kind === 'session' && !(r.gone_saw !== null && r.gone_saw === r.t && r.gone_saw_dev === r.dev)).map(r => r.id).sort();
    const all = C.all('u'); return Object.entries(all).filter(([k, d]) => k.startsWith('s-') && d && Array.isArray(d.sessions)).flatMap(([, d]) => d.sessions).map(s => s.id).sort();
  };
  const readRows = async () => { if (ROWS) rowsNow = await C.rows(); };
  note('build', A.E.DISPLAY_VERSION, 'copy', CAP, VIS ? 'shown before the answer' : 'the answer first', DEAF ? 'deaf' : 'hears');
  // Tab B in the background, frozen; tab A in front.
  B.vis('hidden'); await until(B, B.settle()); await turns(30); B.freeze();
  // Tab A: Sign Out. The log is sent first (out(): cloudFlush), then the sign-out's request goes out and the lifter leaves.
  clock.t += 3000; await until(A, A.flush()); await turns(20);
  A.vis('hidden'); await until(A, A.settle()); await turns(30); A.freeze();
  // Tab B: three sessions logged and saved to the account.
  clock.t += 5000; B.thaw(); B.vis('visible'); await turns(60);
  for (let i = 1; i <= 3; i++) {
    B.E.act(() => { const S = B.state(); B.E.setState(B.E.normalize({ ...S, sessions: [...S.sessions, mkSession('b' + i, '2026-12-0' + i, 'logged in tab B ' + 'n'.repeat(1500))] })); });
    clock.t += 2000; await until(B, B.tick()); await until(B, B.sync()); await turns(30);
  }
  await readRows(); const before = acctIds();
  note('the account holds', JSON.stringify(before));
  ok(before.length === 7, '(setup) the account holds the four sessions and the three logged in tab B', before);
  B.vis('hidden'); await until(B, B.settle()); await turns(30); B.freeze();
  // Back to tab A: the sign-out's answer, on its way since before, reaches it as it comes back (account.ts out(), after
  // `await A.signOut()`: cloudStop(remove), then the empty log saved).
  clock.t += 5000;
  if (DEAF) A.heard.length = 0;
  A.thaw();
  const answer = () => { A.E.cloudStop(true); A.E.act(() => { A.E.setState(A.E.normalize(null)); }, { whole: true }); };
  if (VIS) { A.vis('visible'); await turns(8); answer(); }
  else { answer(); for (let i = 0; i < 30; i++) await null; A.vis('visible'); }
  await turns(200);
  if (EDIT_A) { clock.t += 5000; A.E.act(() => { const S = A.state(); A.E.setState(A.E.normalize({ ...S, bodyweights: [...S.bodyweights, { id: 'wA', date: '2026-12-08', kg: 80, demo: false }] })); }); clock.t += 2000; await until(A, A.tick()); await turns(60); }
  // Later, tab B: it hears the sign-out first (the account library's session, removed before the notes were forgotten,
  // is the first of tab A's writes; account.ts: SIGNED_OUT stops its sync, keeping its notes), then tab A's empty log.
  A.vis('hidden'); await turns(30); A.freeze();
  clock.t += 60000; B.thaw(); B.E.cloudStop(); B.vis('visible'); await turns(200);
  const stored = A.notes();
  note('the notes on the phone after the sign-out:', JSON.stringify({ acct: stored && stored.acct, ep: stored && stored.ep, docs: stored && stored.meta ? Object.keys(stored.meta).length : null }));
  ok(!stored || !stored.acct, 'the notes on the phone after the sign-out name no account', stored && stored.acct);
  // Days later: the app opened again and signed in to the same account.
  clock.t += 3 * 86400000;
  const A2 = await phoneOf(dir, { name: 'A2', clock, seed: 713, storage: G.ls }).start();
  A2.signIn(C);
  for (let i = 0; i < 3; i++) { clock.t += 61000; await until(A2, A2.tick()); await until(A2, A2.sync()); await turns(30); }
  await readRows(); const after = acctIds();
  note('the account holds, after the app signed in again:', JSON.stringify(after));
  ok(JSON.stringify(after) === JSON.stringify(before), 'signing in again deletes nothing in the account', after);
  ok(A2.state().sessions.length === 7, 'the app signed in again holds every session', A2.state().sessions.map(s => s.id));
  console.log(L.failed() ? `${L.failed()} FAILED on ${src0}` : `ALL PASS on ${src0}`);
  process.exit(L.failed() ? 1 : 0);
})().catch(e => { console.log('crashed', e && e.stack || e); process.exit(2); });
