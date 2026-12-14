// RC55 probe P2: the documents deciding, two tabs of one phone, one in front at a time (the other frozen, as iOS
// freezes a tab in the background).
// Tab A: s1's note corrected; the lifter goes to tab B at once: tab A's send has reached the account, its answer has
// not reached the tab, which is frozen.
// Tab B: s3's note corrected and saved to the account; then corrected again (the last correction), with no signal, so
// it is on the phone and not in the account. The lifter goes back to tab A; tab B is frozen.
// Tab A, back in front, signal back: [answer] the answer of its send reaches it before the page is told it is shown
// (and before the storage events it missed); [vis] the page is told first. Then it syncs.
// Asked: s3 keeps the correction typed last, in both tabs, the account and the app opened again.
//   node notes_clobber.js <source dir> [answer|vis] [cap=262144] [send=fast] [deaf=1]
// deaf=1: a tab frozen in the background is never told of the storage events it missed (sync.ts onVisibility: "a hidden page may hear none of it").
// send=fast: instead of no signal, tab B is left at once after its last correction (its send frozen before the account takes it).
const path = require('path');
const L = require('./rc55lib');
const { phoneOf, accountOf, tabGroup, mkSession, turn, turns, ok, note, nt } = L;
const src0 = process.argv[2] && process.argv[2] !== '-' ? path.resolve(process.argv[2]) : L.STACK;
const ORDER = process.argv[3] || 'answer';
const opt = Object.fromEntries(process.argv.slice(4).map(a => a.split('=')));
const CAP = Number(opt.cap || 262144);
const dir = L.sourceOf(src0, CAP);
(async () => {
  const { rowsDb } = require(path.join(L.STACK, 'tests', 'rowsdb'));
  const R = await rowsDb();
  const C = accountOf({ rows: { R, name: 'rc55nc' + ORDER + CAP } });
  const clock = { t: Date.UTC(2026, 11, 8, 10) };
  const until = L.untilOf(clock);
  const G = tabGroup();
  const big = CAP < 262144 ? 5000 : 5;
  const A = await phoneOf(dir, { name: 'A', clock, seed: 911, group: G }).start(S => { S.sessions.push(mkSession('s1', '2026-11-16'), mkSession('s3', '2026-10-27'), mkSession('s4', '2026-10-28', 'n'.repeat(big)), mkSession('h1', '2026-11-17', 'n'.repeat(big))); S.settings.onboarded = true; });
  clock.t += 2000; await A.tick(); A.signIn(C); await A.sync(); await A.settle();
  const B = await phoneOf(dir, { name: 'B', clock, seed: 912, group: G }).start(); B.signIn(C); await B.sync();
  for (let i = 0; i < 2; i++) { clock.t += 61000; for (const T of [A, B]) { await T.tick(); await T.sync(); } await turns(20); }
  const acct = () => L.docsView(C);
  // A request takes time: its answer comes some turns after it is sent.
  const slow = async () => { for (let i = 0; i < 4; i++) await turn(); };
  for (const T of [A, B]) T.hook = slow;
  note('build', A.E.DISPLAY_VERSION, 'documents deciding; order at thaw:', ORDER, '; copy size', CAP);
  // The lifter is in tab A; tab B is in the background, frozen.
  B.vis('hidden'); await until(B, B.settle()); await turns(60); B.freeze();
  // Tab A: s1 corrected; the lifter leaves at once: the send goes out as the page is hidden.
  clock.t += 5000;
  A.edit(S => { S.sessions.find(x => x.id === 's1').notes = 'in tab A'; });
  await turns(60);
  let open = null, held = false; const gate = new Promise(r => { open = r; });
  A.hook = async (kind, when) => { await slow(); if (!held && kind === 'set' && when === 'after') { held = true; note("tab A's send reached the account; its answer is on its way"); await gate; } };
  A.vis('hidden');
  for (let i = 0; i < 400 && !held; i++) await turn();
  ok(held, '(setup) tab A was left with its send on its way');
  A.freeze();
  note('the account holds s1 as:', acct().note('s1'));
  // Tab B in front.
  clock.t += 4000; B.thaw(); B.vis('visible'); await turns(80);
  ok(nt(B, 's1') === 'in tab A', "(setup) tab B, in front, holds tab A's correction", nt(B, 's1'));
  clock.t += 5000;
  B.edit(S => { S.sessions.find(x => x.id === 's3').notes = 'tab B, second'; if (CAP < 262144) S.sessions.find(x => x.id === 's4').notes = 'm'.repeat(30000); });
  await turns(60);
  clock.t += 2000; await until(B, B.tick()); await until(B, B.sync()); await turns(60);
  note('tab B saved its correction to the account:', acct().note('s3'), '; status', B.E.cloud.status);
  // The last correction, 30 s later.
  clock.t += 30000;
  if (opt.send !== 'fast') { A.off = true; B.off = true; }
  B.edit(S => { S.sessions.find(x => x.id === 's3').notes = 'tab B, third and last'; });
  await turns(60);
  clock.t += 3000;
  if (opt.send === 'fast') { B.vis('hidden'); B.freeze(); await turns(30); }
  else { B.vis('hidden'); await turns(30); B.freeze(); }
  const w = JSON.parse(G.ls.get(A.E.KEY + '.wal'));
  note('tab B left; the account holds s3 as:', acct().note('s3'), '; the copy: n', w.n, 'from', w.from, '; tab A last read write', A.E.kept.n, w.from > A.E.kept.n ? '(tab A is behind)' : '(tab A can read what it missed from the copy)');
  const sn = B.notes() || {}; const rs = Object.values(sn.recAt || {}).map(d => d['sessions/s3']).filter(x => x !== undefined);
  note("the notes on the phone hold s3's edit time:", JSON.stringify(rs));
  // Tab A back in front.
  clock.t += 2000;
  A.off = false; B.off = false;
  if (opt.deaf === '1') A.heard.length = 0;
  A.thaw();
  if (ORDER === 'answer') { A.hook = slow; open(); for (let i = 0; i < 40; i++) await null; await turns(12); A.vis('visible'); }
  else { A.vis('visible'); A.hook = slow; open(); }
  await turns(160);
  const sn2 = A.notes() || {}; const rs2 = Object.values(sn2.recAt || {}).map(d => d['sessions/s3']).filter(x => x !== undefined);
  note('tab A in front again:', JSON.stringify({ s3: nt(A, 's3'), account: acct().note('s3'), status: A.E.cloud.status, "the notes' time for s3": rs2, toasts: A.toasts.slice(-2) }));
  clock.t += 3000; await until(A, A.tick()); await until(A, A.sync()); await turns(80);
  note('tab A synced:', JSON.stringify({ s3: nt(A, 's3'), account: acct().note('s3'), toasts: A.toasts.slice(-2) }));
  // The end: both tabs thawed, shown and synced.
  clock.t += 20000; if (opt.deaf === '1') B.heard.length = 0; B.thaw(); B.vis('visible'); await turns(120);
  for (let i = 0; i < 4; i++) { clock.t += 61000; for (const T of [A, B]) { await until(T, T.tick()); await until(T, T.sync()); await turns(60); } }
  const LAST = 'tab B, third and last';
  note('then:', JSON.stringify({ s3: [nt(A, 's3'), nt(B, 's3')], account: acct().note('s3'), toasts: [A.toasts.slice(-2), B.toasts.slice(-2)] }));
  ok(nt(A, 's3') === LAST && nt(B, 's3') === LAST, 'both tabs keep the correction typed last', [nt(A, 's3'), nt(B, 's3')]);
  ok(acct().note('s3') === LAST, 'the account keeps it', acct().note('s3'));
  ok(nt(A, 's1') === 'in tab A' && nt(B, 's1') === 'in tab A', "tab A's correction of s1 is kept", [nt(A, 's1'), nt(B, 's1')]);
  const A2 = await phoneOf(dir, { name: 'A2', clock, seed: 913, storage: G.ls }).start(); A2.signIn(C); await A2.sync(); clock.t += 61000; await A2.tick(); await A2.sync();
  ok(nt(A2, 's3') === LAST, 'the app opened again holds it', nt(A2, 's3'));
  console.log(L.failed() ? `${L.failed()} FAILED on ${src0} (${ORDER}, copy ${CAP}${opt.deaf === '1' ? ', deaf' : ''}${opt.send === 'fast' ? ', left at once' : ''})` : `ALL PASS on ${src0} (${ORDER}, copy ${CAP}${opt.deaf === '1' ? ', deaf' : ''}${opt.send === 'fast' ? ', left at once' : ''})`);
  process.exit(L.failed() ? 1 : 0);
})().catch(e => { console.log('crashed', e && e.stack || e); process.exit(2); });
