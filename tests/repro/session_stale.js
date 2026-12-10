// The read of RC55-1 in its other place: sync.ts `sessionFromCloud`, which reads the half-month a workout became a
// session in, on another phone, while this phone still had it open. The documents deciding, two tabs of one phone (A
// and B, one in front at a time) and another phone (P).
// A workout open on the phone and on P; P finishes it. In tab B the lifter ticks one more set and goes to tab A at once:
// tab B's send has found the workout finished elsewhere and asked the account for its half-month; the account has
// answered; the answer has not reached the tab, which is frozen.
// Tab A: the lifter corrects s3 (the same half-month); tab A saves it to the account.
// Back to tab B: shown, then the answer of its read, on its way since before tab A's save, arrives.
// Asked: s3 keeps tab A's correction and the session keeps every set ticked, in both tabs, the account and the app
// opened again, and tab B shows s3 corrected once that send has ended. (Traced: the older copy is taken in, and for the
// rest of that send tab B holds s3 as it read it; the copy read becomes the base, so the send's next read of the account
// takes the correction back. Nothing is lost on 2.81, 0e3a7e4 or since.)
//   node session_stale.js <source dir> [hears|deaf]
const path = require('path');
const L = require('./rc55lib');
const { phoneOf, accountOf, tabGroup, mkSession, turn, turns, ok, note, nt } = L;
const src0 = process.argv[2] && process.argv[2] !== '-' ? path.resolve(process.argv[2]) : L.STACK;
const DEAF = process.argv[3] === 'deaf';
const dir = L.sourceOf(src0, 262144);
(async () => {
  const { rowsDb } = require(path.join(L.STACK, 'tests', 'rowsdb'));
  const R = await rowsDb();
  const C = accountOf({ rows: { R, name: 'rc55ss' + DEAF } });
  const clock = { t: Date.UTC(2026, 11, 8, 10) };
  const until = L.untilOf(clock);
  const G = tabGroup();
  const A = await phoneOf(dir, { name: 'A', clock, seed: 511, group: G }).start(S => { S.sessions.push(mkSession('s1', '2026-11-16'), mkSession('s3', '2026-12-03')); S.settings.onboarded = true; });
  clock.t += 2000; await A.tick(); A.signIn(C); await A.sync(); await A.settle();
  const B = await phoneOf(dir, { name: 'B', clock, seed: 512, group: G }).start(); B.signIn(C); await B.sync();
  const P = await phoneOf(dir, { name: 'P', clock, seed: 513 }).start(); P.signIn(C); await P.sync();
  for (let i = 0; i < 2; i++) { clock.t += 61000; for (const T of [A, B, P]) { await T.tick(); await T.sync(); } await turns(20); }
  const acct = () => L.docsView(C);
  const reps = (T, id) => { const S = T.state(); const s = S.sessions.find(x => x.id === id); const d = S.draft && S.draft.id === id ? S.draft : null; return [...(s ? s.ex.flatMap(b => b.sets.map(x => x.r)) : []), ...(d ? d.ex.flatMap(b => b.sets.filter(x => x.done).map(x => x.r)) : [])].sort(); };
  const acctReps = id => { const all = acct().all; const ss = Object.entries(all).filter(([k, d]) => k.startsWith('s-') && d && Array.isArray(d.sessions)).flatMap(([, d]) => d.sessions); const s = ss.find(x => x.id === id); return s ? s.ex.flatMap(b => b.sets.map(x => x.r)).sort() : []; };
  note('build', A.E.DISPLAY_VERSION, DEAF ? 'a frozen tab hears none of what it missed' : 'a frozen tab hears what it missed once thawed');
  // The workout, started in tab A, one set ticked, saved to the account and seen on P.
  A.E.act(() => { A.state().draft = A.E.normalize({ draft: { id: 'k', date: '2026-12-08', dayIdx: 0, dayName: 'Day 1', routineId: '', ex: [{ exId: 'squat', sets: [11, 12, 13, 14].map((r, i) => ({ w: 100, r, rir: 2, rid: 'kr' + i })) }] } }).draft; });
  A.E.act(() => { A.state().draft.ex[0].sets[0].done = true; }, { inProgress: true });
  clock.t += 2000; await A.tick(); await A.sync(); await turns(40);
  clock.t += 2000; await P.tick(); await P.sync();
  ok(P.state().draft && P.state().draft.id === 'k', '(setup) the workout is open on P', P.state().draft && P.state().draft.id);
  // P ticks a set and finishes the workout.
  P.E.act(() => { P.state().draft.ex[0].sets[1].done = true; }, { inProgress: true });
  P.E.act(() => { const S = P.state(); const sess = P.E.normalize({ sessions: [P.E.draftSession(S.draft)] }).sessions[0]; S.sessions.push(sess); S.draft = null; });
  clock.t += 2000; await P.tick(); await P.sync();
  note('P finished the workout; the account holds k with sets', JSON.stringify(acctReps('k')));
  // The lifter in tab B; tab A in the background, frozen.
  A.vis('hidden'); await until(A, A.settle()); await turns(40); A.freeze();
  B.vis('visible'); await turns(20);
  clock.t += 5000;
  B.E.act(() => { B.state().draft.ex[0].sets[2].done = true; }, { inProgress: true });
  await turns(20);
  // Tab B's send: the workout's document read (closed on P), then the half-month's, whose answer is held.
  let gets = 0, open = null, held = false; const gate = new Promise(r => { open = r; });
  B.hook = async (kind, when) => { if (kind === 'get' && when === 'after' && ++gets === 2) { held = true; await gate; } };
  const sending = B.E.cq(B.E.cloudFlush);
  for (let i = 0; i < 300 && !held; i++) await turn();
  ok(held, "(setup) tab B was left with its read of the workout's half-month on its way", gets);
  B.vis('hidden'); B.freeze();
  // Tab A in front: s3 corrected and saved to the account.
  clock.t += 3000; A.thaw(); A.vis('visible'); await turns(60);
  clock.t += 4000;
  A.edit(S => { S.sessions.find(x => x.id === 's3').notes = 'corrected in tab A'; });
  await turns(20);
  clock.t += 2000; await until(A, A.tick()); await until(A, A.sync()); await turns(40);
  note('tab A saved to the account:', JSON.stringify({ s3: acct().note('s3'), k: acctReps('k') }));
  A.vis('hidden'); await until(A, A.settle()); await turns(40); A.freeze();
  // Back to tab B: shown, then its answer.
  clock.t += 5000;
  if (DEAF) B.heard.length = 0;
  B.thaw(); B.hook = null;
  B.vis('visible'); await turns(8); open();
  await sending; await turns(40);
  const atOnce = nt(B, 's3');
  note('tab B, its send ended: s3 reads', JSON.stringify(atOnce));
  await B.settle(); await turns(120);
  const view = () => JSON.stringify({ s3: [nt(A, 's3'), nt(B, 's3'), acct().note('s3')], k: [reps(A, 'k'), reps(B, 'k'), acctReps('k')] });
  note('tab B in front (tab A, tab B, the account):', view(), JSON.stringify(B.toasts.slice(-2)));
  for (let i = 0; i < 3; i++) { clock.t += 61000; await until(B, B.tick()); await until(B, B.sync()); await turns(40); await P.tick(); await P.sync(); }
  B.vis('hidden'); await until(B, B.settle()); await turns(40); B.freeze();
  A.thaw(); A.vis('visible'); await turns(60);
  for (let i = 0; i < 2; i++) { clock.t += 61000; await until(A, A.tick()); await until(A, A.sync()); await turns(40); }
  note('then:', view(), JSON.stringify([A.toasts.slice(-2), B.toasts.slice(-2)]));
  const want = ['11', '12', '13'].map(Number).sort();
  ok(nt(A, 's3') === 'corrected in tab A' && nt(B, 's3') === 'corrected in tab A' && acct().note('s3') === 'corrected in tab A', "s3 keeps tab A's correction", [nt(A, 's3'), nt(B, 's3'), acct().note('s3')]);
  ok([reps(A, 'k'), reps(B, 'k'), acctReps('k')].every(x => JSON.stringify(x) === JSON.stringify(want)), 'the session keeps every set ticked, once', [reps(A, 'k'), reps(B, 'k'), acctReps('k')]);
  const A2 = await phoneOf(dir, { name: 'A2', clock, seed: 514, storage: G.ls }).start(); A2.signIn(C); await A2.sync(); clock.t += 61000; await A2.tick(); await A2.sync();
  ok(nt(A2, 's3') === 'corrected in tab A' && JSON.stringify(reps(A2, 'k')) === JSON.stringify(want), 'the app opened again holds them', [nt(A2, 's3'), reps(A2, 'k')]);
  ok(atOnce === 'corrected in tab A', "tab B holds s3 corrected once its send has ended", atOnce);
  console.log(L.failed() ? `${L.failed()} FAILED on ${src0}` : `ALL PASS on ${src0}`);
  process.exit(L.failed() ? 1 : 0);
})().catch(e => { console.log('crashed', e && e.stack || e); process.exit(2); });
