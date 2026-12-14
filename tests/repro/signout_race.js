// RC56 probe: Sign Out (the log removed from the phone, the notes forgotten: account.ts acctSignOut, sync.ts cloudStop(true))
// in tab A at the moment tab B has just saved its log and its sync notes, before tab A has heard either. The documents
// deciding, two tabs of one phone both running (two windows side by side), the write-ahead copy small (cap=4096, so tab
// A reads tab B's documents from the database). Tab A's continuation after Sign Out's answer runs before the storage
// events of tab B's writes reach it: a race of milliseconds between two running windows, not taps a person makes.
// Asked: the notes stored after the sign-out are the forgotten ones (they name no account), so the app opened again and
// signed in to the account deletes nothing there.
//   node signout_race.js <source dir|-> [cap=4096] [noread] [bquiet]
// noread: the copy at its shipped size, so tab A never reads the database (the control).
// bquiet: tab B is not told of the sign-out (its own notes are not written again after it).
const path = require('path');
const STACK = path.join(__dirname, '..', '..');
const L = require(path.join(STACK, 'tests', 'repro', 'rc55lib'));
const { phoneOf, accountOf, tabGroup, mkSession, turn, turns, ok, note } = L;
const src0 = process.argv[2] && process.argv[2] !== '-' ? path.resolve(process.argv[2]) : STACK;
const NOREAD = process.argv.includes('noread'), BQUIET = process.argv.includes('bquiet');
const capArg = process.argv.find(a => a.startsWith('cap='));
const dir = L.sourceOf(src0, NOREAD ? 262144 : Number(capArg ? capArg.slice(4) : 4096));
(async () => {
  const { rowsDb } = require(path.join(STACK, 'tests', 'rowsdb'));
  const R = await rowsDb();
  const C = accountOf({ rows: { R, name: 'rc56so' + (NOREAD ? 'n' : 'r') } });
  const clock = { t: Date.UTC(2026, 11, 8, 10) };
  const until = L.untilOf(clock);
  const G = tabGroup();
  const A = await phoneOf(dir, { name: 'A', clock, seed: 611, group: G }).start(S => { for (const [id, d] of [['s1', '2026-11-16'], ['s2', '2026-11-03'], ['s3', '2026-10-27'], ['s4', '2026-10-20']]) S.sessions.push(mkSession(id, d)); S.settings.onboarded = true; S.settings.userName = 'start'; });
  clock.t += 2000; await A.tick(); A.signIn(C); await A.sync(); await A.settle();
  const B = await phoneOf(dir, { name: 'B', clock, seed: 612, group: G }).start(); B.signIn(C); await B.sync();
  for (let i = 0; i < 2; i++) { clock.t += 61000; for (const T of [A, B]) { await until(T, T.tick()); await until(T, T.sync()); } await turns(30); }
  const acctIds = () => { const all = C.all('u'); return Object.entries(all).filter(([k, d]) => k.startsWith('s-') && d && Array.isArray(d.sessions)).flatMap(([, d]) => d.sessions).map(s => s.id).sort(); };
  note('build', A.E.DISPLAY_VERSION, NOREAD ? 'copy at its shipped size' : 'copy small (tab A reads the database)');
  // Tab B logs three sessions with long notes and saves each to the account; tab A has not heard them yet (its events wait).
  A.freeze();
  for (let i = 1; i <= 3; i++) {
    B.E.act(() => { const S = B.state(); B.E.setState(B.E.normalize({ ...S, sessions: [...S.sessions, mkSession('b' + i, '2026-12-0' + i, 'logged in B ' + 'n'.repeat(1500))] })); });
    clock.t += 2000; await until(B, B.tick()); await until(B, B.sync()); await turns(30);
  }
  const before = acctIds();
  note('the account holds', JSON.stringify(before));
  ok(before.length === 7, '(setup) the account holds the four sessions and the three logged in tab B', before);
  // Tab A's Sign Out goes through before its storage events from tab B arrive: the notes forgotten, then the log emptied (acctSignOut).
  A.thaw();
  A.E.cloudStop(true);
  A.E.act(() => { A.E.setState(A.E.normalize(null)); }, { whole: true });
  await turns(200);
  // Tab B hears the sign-out (account.ts: SIGNED_OUT stops the sync, keeping its notes), and tab A's empty log.
  if (!BQUIET) B.E.cloudStop();
  await turns(200);
  const stored = A.notes();
  note('notes stored after the sign-out:', JSON.stringify({ acct: stored && stored.acct, ep: stored && stored.ep, docs: stored && stored.meta ? Object.keys(stored.meta).length : null }));
  ok(!stored || !stored.acct, 'the notes stored after the sign-out name no account', stored && stored.acct);
  // The app opened again later and signed in to the same account (the phone's log is empty after Sign Out).
  clock.t += 3600000;
  const A2 = await phoneOf(dir, { name: 'A2', clock, seed: 613, storage: G.ls }).start();
  A2.signIn(C);
  for (let i = 0; i < 3; i++) { clock.t += 61000; await until(A2, A2.tick()); await until(A2, A2.sync()); await turns(30); }
  const after = acctIds();
  note('the account holds, after the app signed in again:', JSON.stringify(after));
  ok(JSON.stringify(after) === JSON.stringify(before), 'signing in again deletes nothing in the account', after);
  ok(A2.state().sessions.length === 7, 'the app signed in again holds every session', A2.state().sessions.map(s => s.id));
  console.log(L.failed() ? `${L.failed()} FAILED on ${src0}` : `ALL PASS on ${src0}`);
  process.exit(L.failed() ? 1 : 0);
})().catch(e => { console.log('crashed', e && e.stack || e); process.exit(2); });
