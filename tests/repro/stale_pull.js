// RC54 probe: the documents deciding, two tabs of one phone. Tab B reads the account (a pull, as it does when it comes to
// the front); the account has answered, and the answer is slow to reach the tab (a poor signal), or the tab is left and
// frozen before it does. Meanwhile, in tab A, the lifter corrects s3's note, deletes s4 and weighs in, and tab A saves
// all three to the account. Then tab B's answer arrives.
// Asked: what was done in tab A, and saved to the account, stays: in both tabs, the account and the app opened again.
//   node stale_pull.js <source dir> [slow|frozen|control]
// slow: both tabs run (two windows, or a tab left that runs on); tab B hears tab A's saves and notes as they are made.
// frozen: tab B is frozen as it is left, and hears what it missed once thawed, before the answer is delivered.
// control: tab B's answer arrives before tab A does anything.
const path = require('path');
const STACK = path.join(__dirname, '..', '..');
const { phoneOf, accountOf, tabGroup } = require(path.join(STACK, 'tests', 'sim'));
const { mkSession } = require(path.join(STACK, 'tests', 'simlib'));
const dir = (process.argv[2] && process.argv[2] !== '-' ? path.resolve(process.argv[2]) : STACK);
const HOW = process.argv[3] || 'slow';
let fails = 0;
const ok = (c, what, extra) => { if (!c) fails++; console.log((c ? 'ok   ' : 'FAIL ') + what + (c || extra === undefined ? '' : '  -> ' + JSON.stringify(extra))); return !!c; };
const note = (...a) => console.log('note', ...a);
const turn = () => new Promise(r => setImmediate(r));
const turns = async n => { for (let k = 0; k < n; k++) await turn(); };
const { untilOf } = require(path.join(STACK, 'tests', 'repro', 'rc55lib'));
(async () => {
  const { rowsDb } = require(path.join(STACK, 'tests', 'rowsdb'));
  const R = await rowsDb();
  const C = accountOf({ rows: { R, name: 'rc54pull' + HOW } });
  const clock = { t: Date.UTC(2026, 11, 8, 10) };
  const until = untilOf(clock);
  const G = tabGroup();
  const A = await phoneOf(dir, { name: 'A', clock, seed: 311, group: G }).start(S => { S.sessions.push(mkSession('s1', '2026-11-16'), mkSession('s3', '2026-10-27'), mkSession('s4', '2026-10-28')); S.settings.onboarded = true; });
  clock.t += 2000; await A.tick(); A.signIn(C); await A.sync(); await A.settle();
  const B = await phoneOf(dir, { name: 'B', clock, seed: 312, group: G }).start(); B.signIn(C); await B.sync();
  for (let i = 0; i < 2; i++) { clock.t += 61000; for (const T of [A, B]) { await T.tick(); await T.sync(); } await turns(20); }
  const nt = (T, id) => (T.state().sessions.find(x => x.id === id) || {}).notes;
  const place = (T, id) => (T.state().sessions.some(x => x.id === id) ? 'in the log' : T.state().trash.some(t => t.id === id) ? 'in Recently Deleted' : 'nowhere');
  const acct = () => { const all = C.all('u'); const ss = Object.entries(all).filter(([k, d]) => k.startsWith('s-') && d && Array.isArray(d.sessions)).flatMap(([, d]) => d.sessions); return { s3: (ss.find(x => x.id === 's3') || {}).notes, s4: ss.some(x => x.id === 's4') ? 'in the log' : ((all.core || {}).trash || []).some(t => t.id === 's4') ? 'in Recently Deleted' : 'nowhere', w1: Object.entries(all).filter(([k]) => k.startsWith('b-')).flatMap(([, d]) => (d && d.bodyweights) || []).some(x => x.id === 'w1') }; };
  note('build', A.E.DISPLAY_VERSION, 'how:', HOW);
  // Tab B reads the account; the account answers; the answer is on its way.
  clock.t += 30000;
  let gate, open, held = false;
  gate = new Promise(r => { open = r; });
  B.hook = async (kind, when) => { if (!held && kind === 'list' && when === 'after') { held = true; await gate; } };
  const pull = B.E.cq(B.E.cloudPull);
  for (let i = 0; i < 200 && !held; i++) await turn();
  ok(held, '(setup) the account has answered tab B\'s read; the answer is on its way');
  if (HOW === 'control') { B.hook = null; open(); await pull; await B.settle(); await turns(40); }
  if (HOW === 'frozen') { B.vis('hidden'); B.freeze(); }
  // Tab A: s3 corrected, s4 deleted, a weigh-in; all saved to the account.
  clock.t += 2000;
  A.edit(S => { S.sessions.find(x => x.id === 's3').notes = 'corrected in tab A'; });
  await turns(10);
  clock.t += 2000;
  A.E.act(() => { const S = A.state(); const s = S.sessions.find(x => x.id === 's4'); A.E.toTrash('session', s); S.sessions = S.sessions.filter(x => x.id !== 's4'); }, { undo: true });
  await turns(10);
  clock.t += 2000;
  A.E.act(() => { const S = A.state(); A.E.setState(A.E.normalize({ ...S, bodyweights: [...S.bodyweights, { id: 'w1', date: '2026-12-08', kg: 81, demo: false }] })); });
  await turns(10);
  // From 2.91 tab A's account work waits for tab B's under the one lock, for at most 10 s (gate.ts LOCK_MS): the clock runs
  // on until tab A goes on, and the gate keeps tab B from taking in or writing what it read before.
  clock.t += 2000; await until(A, A.tick()); await until(A, A.sync()); await A.settle(); await turns(40);
  note('tab A saved them to the account:', JSON.stringify(acct()));
  ok(acct().s3 === 'corrected in tab A' && acct().s4 === 'in Recently Deleted' && acct().w1, '(setup) the account holds what was done in tab A', acct());
  if (HOW === 'slow') ok(nt(B, 's3') === 'corrected in tab A' && place(B, 's4') === 'in Recently Deleted', '(setup) tab B has heard tab A\'s saves', [nt(B, 's3'), place(B, 's4')]);
  // Tab B's answer arrives (4 s after tab A's save).
  clock.t += 4000;
  if (HOW === 'frozen') { B.thaw(); B.vis('visible'); await turns(60); }
  if (HOW !== 'control') { B.hook = null; open(); await pull; await B.settle(); }
  await turns(60);
  note('once tab B\'s answer is in:', JSON.stringify({ tabB: { s3: nt(B, 's3'), s4: place(B, 's4'), w1: B.state().bodyweights.some(x => x.id === 'w1') }, tabA: { s3: nt(A, 's3'), s4: place(A, 's4'), w1: A.state().bodyweights.some(x => x.id === 'w1') }, account: acct(), toasts: [A.toasts.slice(-2), B.toasts.slice(-2)] }));
  for (let i = 0; i < 4; i++) { clock.t += 61000; for (const T of [A, B]) { await T.tick(); await T.sync(); await turns(40); } }
  note('then:', JSON.stringify({ tabA: { s3: nt(A, 's3'), s4: place(A, 's4'), w1: A.state().bodyweights.some(x => x.id === 'w1') }, tabB: { s3: nt(B, 's3'), s4: place(B, 's4'), w1: B.state().bodyweights.some(x => x.id === 'w1') }, account: acct(), toasts: [A.toasts.slice(-2), B.toasts.slice(-2)] }));
  ok(nt(A, 's3') === 'corrected in tab A' && nt(B, 's3') === 'corrected in tab A' && acct().s3 === 'corrected in tab A', 's3 keeps the correction made in tab A', [nt(A, 's3'), nt(B, 's3'), acct().s3]);
  ok(place(A, 's4') === 'in Recently Deleted' && place(B, 's4') === 'in Recently Deleted' && acct().s4 === 'in Recently Deleted', 's4 stays deleted', [place(A, 's4'), place(B, 's4'), acct().s4]);
  ok(A.state().bodyweights.some(x => x.id === 'w1') && B.state().bodyweights.some(x => x.id === 'w1') && acct().w1, 'the weigh-in is kept', [A.state().bodyweights.some(x => x.id === 'w1'), B.state().bodyweights.some(x => x.id === 'w1'), acct().w1]);
  const A2 = await phoneOf(dir, { name: 'A2', clock, seed: 313, storage: G.ls }).start(); A2.signIn(C); await A2.sync(); clock.t += 61000; await A2.tick(); await A2.sync();
  ok(nt(A2, 's3') === 'corrected in tab A' && place(A2, 's4') === 'in Recently Deleted' && A2.state().bodyweights.some(x => x.id === 'w1'), 'the app opened again holds all three', { s3: nt(A2, 's3'), s4: place(A2, 's4'), w1: A2.state().bodyweights.some(x => x.id === 'w1') });
  console.log(fails ? `${fails} FAILED on ${dir} (${HOW})` : `ALL PASS on ${dir} (${HOW})`);
  process.exit(fails ? 1 : 0);
})().catch(e => { console.log('crashed', e && e.stack || e); process.exit(2); });
