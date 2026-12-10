// RC55 probe P5b: the documents deciding, two tabs of one phone, one in front at a time.
// Tab B: the lifter corrects s4 and goes to tab A at once: tab B's send has asked the account for s4's half-month; the
// account has answered; the answer has not reached the tab, which is frozen.
// Tab A: the lifter corrects s3 (the same half-month); tab A saves it to the account (with tab B's s4, which it heard).
// Back to tab B: the page is told it is shown (and, with `hears`, of the storage events it missed), then the answer of
// its read, on its way since before tab A's save, arrives.
// Asked: both corrections stay, in both tabs, the account and the app opened again.
//   node flush_stale_frozen.js <source dir> [hears|deaf] [vis|answer] [toA]
// toA: the lifter, seeing tab B, goes to tab A again a few seconds later (before tab B has read the account again).
const path = require('path');
const L = require('./rc55lib');
const { phoneOf, accountOf, tabGroup, mkSession, turn, turns, ok, note, nt } = L;
const src0 = process.argv[2] && process.argv[2] !== '-' ? path.resolve(process.argv[2]) : L.STACK;
const DEAF = process.argv[3] === 'deaf';
const ORDER = process.argv[4] || 'vis';
const dir = L.sourceOf(src0, 262144);
(async () => {
  const { rowsDb } = require(path.join(L.STACK, 'tests', 'rowsdb'));
  const R = await rowsDb();
  const C = accountOf({ rows: { R, name: 'rc55fsf' + DEAF + ORDER } });
  const clock = { t: Date.UTC(2026, 11, 8, 10) };
  const until = L.untilOf(clock);
  const G = tabGroup();
  const A = await phoneOf(dir, { name: 'A', clock, seed: 411, group: G }).start(S => { S.sessions.push(mkSession('s1', '2026-11-16'), mkSession('s3', '2026-10-27'), mkSession('s4', '2026-10-28')); S.settings.onboarded = true; });
  clock.t += 2000; await A.tick(); A.signIn(C); await A.sync(); await A.settle();
  const B = await phoneOf(dir, { name: 'B', clock, seed: 412, group: G }).start(); B.signIn(C); await B.sync();
  for (let i = 0; i < 2; i++) { clock.t += 61000; for (const T of [A, B]) { await T.tick(); await T.sync(); } await turns(20); }
  const acct = () => L.docsView(C);
  note('build', A.E.DISPLAY_VERSION, DEAF ? 'a frozen tab hears none of what it missed' : 'a frozen tab hears what it missed once thawed', '; at the thaw:', ORDER === 'vis' ? 'shown first, then the answer' : 'the answer first');
  // The lifter is in tab B; tab A is in the background, frozen.
  A.vis('hidden'); await until(A, A.settle()); await turns(40); A.freeze();
  clock.t += 5000;
  B.edit(S => { S.sessions.find(x => x.id === 's4').notes = 'corrected in tab B'; });
  await turns(20);
  let open = null, held = false; const gate = new Promise(r => { open = r; });
  B.hook = async (kind, when) => { if (!held && kind === 'get' && when === 'after') { held = true; await gate; } };
  B.vis('hidden');
  for (let i = 0; i < 300 && !held; i++) await turn();
  ok(held, "(setup) tab B was left with its send's read on its way");
  B.freeze();
  // Tab A in front: s3 corrected and saved to the account.
  clock.t += 3000; A.thaw(); A.vis('visible'); await turns(60);
  ok(nt(A, 's4') === 'corrected in tab B', "(setup) tab A, in front, holds tab B's correction", nt(A, 's4'));
  clock.t += 4000;
  A.edit(S => { S.sessions.find(x => x.id === 's3').notes = 'corrected in tab A'; });
  await turns(20);
  clock.t += 2000; await until(A, A.tick()); await until(A, A.sync()); await turns(40);
  note('tab A saved to the account:', JSON.stringify({ s3: acct().note('s3'), s4: acct().note('s4') }));
  A.vis('hidden'); await until(A, A.settle()); await turns(40); A.freeze();
  // Back to tab B.
  clock.t += 5000;
  if (DEAF) B.heard.length = 0;
  B.thaw(); B.hook = null;
  if (ORDER === 'vis') { B.vis('visible'); await turns(8); open(); }
  else { open(); for (let i = 0; i < 60; i++) await null; B.vis('visible'); }
  await turns(120);
  const view = () => JSON.stringify({ s3: [nt(A, 's3'), nt(B, 's3'), acct().note('s3')], s4: [nt(A, 's4'), nt(B, 's4'), acct().note('s4')] });
  note('tab B in front again (tab A, tab B, the account):', view(), JSON.stringify(B.toasts.slice(-2)));
  if (process.argv.includes('toA')) {
    clock.t += 4000; B.vis('hidden'); await until(B, B.settle()); await turns(40); B.freeze();
    if (DEAF) A.heard.length = 0; A.thaw(); A.vis('visible'); await turns(80);
    note('tab A in front again:', view(), JSON.stringify(A.toasts.slice(-2)));
    clock.t += 3000; await until(A, A.tick()); await until(A, A.sync()); await turns(60);
    note('tab A synced:', view());
    clock.t += 20000; if (DEAF) B.heard.length = 0; B.thaw(); B.vis('visible'); await turns(80);
  } else {
    clock.t += 3000; await until(B, B.tick()); await until(B, B.sync()); await turns(60);
    clock.t += 20000; if (DEAF) A.heard.length = 0; A.thaw(); A.vis('visible'); await turns(80);
  }
  for (let i = 0; i < 4; i++) { clock.t += 61000; for (const T of [A, B]) { await until(T, T.tick()); await until(T, T.sync()); await turns(40); } }
  note('then:', view(), JSON.stringify([A.toasts.slice(-2), B.toasts.slice(-2)]));
  ok(nt(A, 's3') === 'corrected in tab A' && nt(B, 's3') === 'corrected in tab A' && acct().note('s3') === 'corrected in tab A', "s3 keeps tab A's correction", [nt(A, 's3'), nt(B, 's3'), acct().note('s3')]);
  ok(nt(A, 's4') === 'corrected in tab B' && nt(B, 's4') === 'corrected in tab B' && acct().note('s4') === 'corrected in tab B', "s4 keeps tab B's correction", [nt(A, 's4'), nt(B, 's4'), acct().note('s4')]);
  const A2 = await phoneOf(dir, { name: 'A2', clock, seed: 413, storage: G.ls }).start(); A2.signIn(C); await A2.sync(); clock.t += 61000; await A2.tick(); await A2.sync();
  ok(nt(A2, 's3') === 'corrected in tab A' && nt(A2, 's4') === 'corrected in tab B', 'the app opened again holds both', [nt(A2, 's3'), nt(A2, 's4')]);
  const tag = `${DEAF ? 'deaf' : 'hears'}, ${ORDER}${process.argv.includes('toA') ? ', toA' : ''}`;
  console.log(L.failed() ? `${L.failed()} FAILED on ${src0} (${tag})` : `ALL PASS on ${src0} (${tag})`);
  process.exit(L.failed() ? 1 : 0);
})().catch(e => { console.log('crashed', e && e.stack || e); process.exit(2); });
