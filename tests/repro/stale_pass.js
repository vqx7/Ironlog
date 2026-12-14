// RC54 probe: the rows deciding, two tabs of one phone, one in front at a time.
// Tab A: a note corrected; the lifter goes to tab B while tab A's send is on its way (the account takes it; its answer
// has not reached the tab, which is frozen with the rows' lock, as iOS freezes a tab in the background).
// Tab B: s3's note corrected and saved to the account (its sync waits out tab A's lock, 10 s, and goes without it),
// then corrected again, and the lifter goes back to tab A within those 10 s, so the last correction is on the phone and
// not yet in the account.
// Tab A, back in front: the answer of its send arrives; it reads tab B's save from the phone; it syncs.
// Asked: s3 keeps the correction typed last, in both tabs, the account and the app opened again.
//   node stale_pass.js <source dir> [deaf|hears] [inflight|settled]
// deaf: a tab frozen in the background is never told of the storage events it missed (sync.ts onVisibility's own
// reason: "a hidden page may hear none of it"); hears: they are delivered once it is thawed.
// settled: tab A had nothing on its way when it was left (a control).
const path = require('path');
const STACK = path.join(__dirname, '..', '..');
const { phoneOf, accountOf, tabGroup } = require(path.join(STACK, 'tests', 'sim'));
const { mkSession } = require(path.join(STACK, 'tests', 'simlib'));
const src0 = (process.argv[2] && process.argv[2] !== '-' ? path.resolve(process.argv[2]) : STACK);
// cap=<n>: the write-ahead copy's size (logstore.ts WAL_CAP, 262144 as shipped): with a small one the copy is tidied at every write, so a tab coming back is behind and reads the database (as it is on a phone whose copy has passed its size).
const CAP = Number((process.argv.find(a => /^cap=/.test(a)) || 'cap=262144').slice(4));
const fs = require('fs'), os = require('os');
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'rc54-sp-'));
fs.cpSync(path.join(src0, 'src', 'app'), path.join(dir, 'src', 'app'), { recursive: true });
{ const f = path.join(dir, 'src', 'app', 'logstore.ts'); const t = fs.readFileSync(f, 'utf8'); if (!/const WAL_CAP = 262_144;/.test(t)) throw new Error('no WAL_CAP'); fs.writeFileSync(f, t.replace('const WAL_CAP = 262_144;', `const WAL_CAP = ${CAP};`)); }
process.on('exit', () => fs.rmSync(dir, { recursive: true, force: true }));
const DEAF = (process.argv[3] || 'deaf') === 'deaf';
const INFLIGHT = (process.argv[4] || 'inflight') === 'inflight';
// nosignal: tab A had nothing on its way (settled), and the phone has no signal while tab B makes its last correction and is left, so it is not sent; the signal is back when tab A comes to the front.
// phone: as nosignal, and another phone corrects s3 in between (after tab B's second correction, before its third) and saves it to the account: the third, typed last, is the later edit.
const PHONE = process.argv[4] === 'phone';
const NOSIGNAL = process.argv[4] === 'nosignal' || PHONE;
let fails = 0;
const ok = (c, what, extra) => { if (!c) fails++; console.log((c ? 'ok   ' : 'FAIL ') + what + (c || extra === undefined ? '' : '  -> ' + JSON.stringify(extra))); return !!c; };
const note = (...a) => console.log('note', ...a);
const turn = () => new Promise(r => setImmediate(r));
const turns = async n => { for (let k = 0; k < n; k++) await turn(); };
(async () => {
  const { rowsDb } = require(path.join(STACK, 'tests', 'rowsdb'));
  const R = await rowsDb();
  const C = accountOf({ rows: { R, name: 'rc54sp' + (DEAF ? 'd' : 'h') + (INFLIGHT ? 'i' : 's') } });
  const clock = { t: Date.UTC(2026, 11, 8, 10) };
  const G = tabGroup();
  const A = await phoneOf(dir, { name: 'A', clock, seed: 811, group: G }).start(S => { S.sessions.push(mkSession('s1', '2026-11-16'), mkSession('s3', '2026-10-27'), mkSession('s4', '2026-10-28', 'n'.repeat(CAP < 262144 ? 5000 : 5)), mkSession('h1', '2026-11-17', 'n'.repeat(CAP < 262144 ? 5000 : 5))); S.settings.onboarded = true; });
  clock.t += 2000; await A.tick(); A.signIn(C); await A.sync(); await A.settle();
  ok(await A.E.switchNow(), '(setup) the account switched to its rows'); await A.sync();
  const B = await phoneOf(dir, { name: 'B', clock, seed: 812, group: G }).start(); B.signIn(C); await B.sync();
  // filled: weeks of use have filled the write-ahead copy near its size as shipped (262,144 characters), as tests/repro/tidy_consumes.js fills it; the next writes take it past, and it is tidied.
  if (process.argv.includes('filled')) {
    const walLen = () => (G.ls.get(A.E.KEY + '.wal') || '').length;
    for (let i = 0; i < 40 && walLen() <= 240000; i++) { A.E.act(() => { const S = A.state(); A.E.setState(A.E.normalize({ ...S, sessions: [...S.sessions, mkSession('f' + i, new Date(Date.UTC(process.argv.includes('late') ? 2025 : 2026, process.argv.includes('late') ? 0 : 11, 3) + i * 16 * 864e5).toISOString().slice(0, 10), 'n'.repeat(12000))] })); }); await turns(8); }
    clock.t += 5000; await A.tick(); await A.sync(); await A.settle(); await turns(60);
    for (let i = 0; i < 2; i++) { clock.t += 61000; for (const T of [A, B]) { await T.tick(); await T.sync(); } await turns(40); }
    console.log('note the write-ahead copy holds', walLen(), 'characters');
  }
  const P = PHONE ? await phoneOf(dir, { name: 'P', clock, seed: 815 }).start() : null; if (P) { P.signIn(C); await P.sync(); }
  for (let i = 0; i < 2; i++) { clock.t += 61000; for (const T of [A, B, ...(P ? [P] : [])]) { await T.tick(); await T.sync(); } await turns(20); }
  const nt = (T, id) => (T.state().sessions.find(x => x.id === id) || {}).notes;
  const row = async id => { const r = (await C.rows()).find(x => x.kind === 'session' && x.id === id); return r ? (r.body == null ? 'deleted' : JSON.parse(r.body).notes + ' @' + r.t + ' a' + r.a) : 'none'; };
  /* A step of a tab that waits for the other tab's lock gives up after its own wait (rowsync.ts LOCK_MS): the clock is moved past it and the tab's due timers run. */
  const until = async (Q, p) => { let done = false; p.then(() => { done = true; }, e => { done = true; console.log('  (a step failed:', e && e.message, ')'); }); for (let i = 0; i < 600 && !done; i++) { await turn(); if (i % 30 === 29 && !done) { clock.t += 11000; Q.fire(); } } if (!done) throw new Error('a step never ended'); };
  /* A request takes time: its answer comes some turns of the event loop after it is sent (here four), so a storage
     event already queued for a tab is delivered before the answer of a request the tab makes after it (in a browser a
     request takes a tenth of a second or more; the simulated account answers within the same turn). */
  const slow = async () => { for (let i = 0; i < 4; i++) await turn(); };
  for (const T of [A, B, ...(P ? [P] : [])]) T.hook = slow;
  // The lifter is in tab A; tab B is in the background, frozen, with nothing on its way.
  B.vis('hidden'); await until(B, B.settle()); await turns(60); B.freeze();
  note('build', A.E.DISPLAY_VERSION, DEAF ? 'a frozen tab hears none of what it missed' : 'a frozen tab hears what it missed once thawed', INFLIGHT ? '' : '(control: nothing on its way)');
  // Tab A: s1's note corrected. The lifter goes to tab B at once: tab A's send goes out as it is hidden.
  clock.t += 5000;
  A.edit(S => { S.sessions.find(x => x.id === 's1').notes = 'in tab A'; });
  await turns(60);
  let gate = null, open = null, held = false;
  if (INFLIGHT) {
    gate = new Promise(r => { open = r; });
    A.hook = async (kind, when) => { await slow(); if (!held && kind === 'rows-push' && when === 'after') { held = true; note('tab A\'s send reached the account; its answer is on its way'); await gate; } };
    A.vis('hidden');
    for (let i = 0; i < 400 && !held; i++) await turn();
    ok(held, '(setup) tab A was left with its send on its way');
    A.freeze();
  } else { clock.t += 3000; await until(A, A.tick()); await until(A, A.sync()); A.vis('hidden'); await until(A, A.settle()); await turns(60); A.freeze(); }
  note('the account holds s1 as:', await row('s1'));
  // Tab B in front.
  clock.t += 4000; B.thaw(); B.vis('visible'); await turns(80);
  ok(nt(B, 's1') === 'in tab A', '(setup) tab B, in front, holds tab A\'s correction', nt(B, 's1'));
  // s3 corrected in tab B and saved to the account (its sync waits out tab A's lock).
  clock.t += 5000;
  B.edit(S => { S.sessions.find(x => x.id === 's3').notes = 'tab B, second'; if (process.argv.includes('filled')) S.sessions.find(x => x.id === 's4').notes = 'm'.repeat(30000); });
  await turns(60);
  clock.t += 2000; await until(B, B.tick()); await until(B, B.sync()); await turns(60);
  note('tab B saved its correction to the account:', await row('s3'), 'status', B.E.cloud.status);
  // s3 corrected again in tab B; the lifter goes back to tab A a few seconds later, before tab B's next sync has gone.
  if (P) { clock.t += 10000; await P.tick(); await P.sync(); P.edit(S => { S.sessions.find(x => x.id === 's3').notes = 'on the other phone, in between'; }); clock.t += 2000; await P.tick(); await P.sync(); await turns(40); note('the other phone corrected s3 and saved it to the account:', await row('s3')); }
  clock.t += 30000;
  if (NOSIGNAL) { A.off = true; B.off = true; }
  B.edit(S => { S.sessions.find(x => x.id === 's3').notes = 'tab B, third and last'; });
  await turns(60);
  clock.t += 3000;
  B.vis('hidden'); await turns(30); B.freeze();
  note('tab B left; the account holds s3 as:', await row('s3'), '; the phone holds it as:', JSON.stringify(((JSON.parse(G.ls.get(A.E.KEY + '.wal')).d['s-2026-10-2'] || { t: '' }).t || '').includes('third and last') ? 'tab B, third and last' : '(in the database)'));
  const peek = why => { if (!process.env.PEEK) return; const N = A.rowNotes() || {}; const ra = Object.values(A.E.cloud.recAt).map(d => d['sessions/s3']).filter(x => x !== undefined), rb = Object.values(B.E.cloud.recAt).map(d => d['sessions/s3']).filter(x => x !== undefined); const sn = A.notes() || {}; const rs = Object.values(sn.recAt || {}).map(d => d['sessions/s3']).filter(x => x !== undefined); console.log('  peek', why + ':', JSON.stringify({ rowsNotes: { n: N.n, s3: (N.rows || {})['session/s3'] }, recAt: { tabA: ra, tabB: rb, stored: rs } })); };
  peek('before tab A is thawed');
  if (process.env.PEEK) { const ord = A.state().sessions.map(x => x.date).join(); const sorted = [...A.state().sessions].map(x => x.date).sort().join(); console.log('  peek tab A holds its sessions', ord === sorted ? 'in the order of the stored documents (by date)' : 'in another order than the stored documents'); }
  if (process.env.PEEK) { const w = JSON.parse(G.ls.get(A.E.KEY + '.wal')); console.log('  peek the copy: n', w.n, 'from', w.from, '; tab A last read write', A.E.kept.n, w.from > A.E.kept.n ? '(tab A is behind: it must read the database)' : '(tab A can read what it missed from the copy)'); }
  // Tab A back in front.
  clock.t += 2000;
  if (NOSIGNAL) { A.off = false; B.off = false; }
  if (DEAF) A.heard.length = 0;
  A.thaw();
  if (open) { A.hook = slow; open(); for (let i = 0; i < 40; i++) await null; }
  peek('after the answer of tab A\'s send');
  A.vis('visible');
  await turns(120);
  peek('after tab A is shown');
  note('tab A in front again:', JSON.stringify({ s3: nt(A, 's3'), account: await row('s3'), status: A.E.cloud.status }));
  clock.t += 3000; await until(A, A.tick()); await until(A, A.sync()); await turns(80);
  note('tab A synced:', JSON.stringify({ s3: nt(A, 's3'), account: await row('s3'), toasts: A.toasts.slice(-2) }));
  // The end: both tabs thawed, shown and synced.
  clock.t += 20000; if (DEAF) B.heard.length = 0; B.thaw(); B.vis('visible'); await turns(120);
  for (let i = 0; i < 4; i++) { clock.t += 61000; for (const T of [A, B, ...(P ? [P] : [])]) { await until(T, T.tick()); await until(T, T.sync()); await turns(60); } }
  const LAST = 'tab B, third and last';
  note('then:', JSON.stringify({ s3: [nt(A, 's3'), nt(B, 's3')], account: await row('s3'), toasts: [A.toasts.slice(-2), B.toasts.slice(-2)] }));
  ok(nt(A, 's3') === LAST && nt(B, 's3') === LAST, 'both tabs keep the correction typed last', [nt(A, 's3'), nt(B, 's3')]);
  ok((await row('s3')).startsWith(LAST + ' @'), 'the account keeps it', await row('s3'));
  ok(nt(A, 's1') === 'in tab A' && nt(B, 's1') === 'in tab A', 'tab A\'s correction of s1 is kept', [nt(A, 's1'), nt(B, 's1')]);
  const A2 = await phoneOf(dir, { name: 'A2', clock, seed: 813, storage: G.ls }).start(); A2.signIn(C); await A2.sync(); clock.t += 61000; await A2.tick(); await A2.sync();
  ok(nt(A2, 's3') === LAST, 'the app opened again holds it', nt(A2, 's3'));
  console.log(fails ? `${fails} FAILED on ${src0} (${DEAF ? 'deaf' : 'hears'}, ${INFLIGHT ? 'send on its way' : 'settled'}, copy ${CAP})` : `ALL PASS on ${src0} (${DEAF ? 'deaf' : 'hears'}, ${INFLIGHT ? 'send on its way' : 'settled'}, copy ${CAP})`);
  process.exit(fails ? 1 : 0);
})().catch(e => { console.log('crashed', e && e.stack || e); process.exit(2); });
