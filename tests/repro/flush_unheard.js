// Two tabs of one phone, the documents deciding. Another phone corrects s3's note in the account. Tab B corrects s3's
// note too and sends it: the flush reads the account's copy first (sync.ts cloudFlush), and while that read is on its
// way, tab A logs a session, x1, in s3's half-month. The read answers before tab A's storage event reaches tab B: the
// flush joins the account's copy into tab B's log and writes it on the phone (writeTakenIn).
// With the rows deciding, the other phone's later correction of s3 is the account's answer to tab B's send.
// Asked: x1 stays in both tabs, on the phone and in the account (NEW-306).
//   node flush_unheard.js <source dir|-> [docs|rows] [nodb]
// `nodb`: a browser that refuses the database, the log one text in localStorage, as the live app keeps it.
const path = require('path');
const STACK = /tests[\\/]repro$/.test(__dirname) ? path.join(__dirname, '..', '..') : (process.env.IRONLOG_STACK || '/home/claude/ironlog');
const { phoneOf, accountOf, tabGroup } = require(path.join(STACK, 'tests', 'sim'));
const { mkSession } = require(path.join(STACK, 'tests', 'simlib'));
const HOW = process.argv[3] || 'docs';
const dir = process.argv[2] && process.argv[2] !== '-' ? path.resolve(process.argv[2]) : STACK;
const NODB = process.argv[4] === 'nodb';
let fails = 0;
const ok = (c, what, extra) => { if (!c) fails++; console.log((c ? 'ok   ' : 'FAIL ') + what + (c || extra === undefined ? '' : '  -> ' + JSON.stringify(extra))); return !!c; };
const note = (...a) => console.log('note', ...a);
const turn = () => new Promise(r => setImmediate(r));
const turns = async n => { for (let k = 0; k < n; k++) await turn(); };
(async () => {
  const { rowsDb } = require(path.join(STACK, 'tests', 'rowsdb'));
  const R = await rowsDb();
  const C = accountOf({ rows: { R, name: 'n306' } });
  const clock = { t: Date.UTC(2026, 11, 8, 10) };
  const G = tabGroup();
  const A = await phoneOf(dir, { name: 'A', clock, seed: 511, noDb: NODB, group: G }).start(S => { S.sessions.push(mkSession('s1', '2026-11-16'), mkSession('s3', '2026-10-27'), mkSession('s4', '2026-10-28')); S.settings.onboarded = true; });
  clock.t += 2000; await A.tick(); A.signIn(C); await A.sync(); await A.settle();
  if (HOW === 'rows') { ok(await A.E.switchNow(), '(setup) the account switched to its rows'); await A.sync(); }
  const B = await phoneOf(dir, { name: 'B', clock, seed: 512, noDb: NODB, group: G }).start();
  B.signIn(C); await B.sync();
  const P = await phoneOf(dir, { name: 'P', clock, seed: 513, noDb: NODB }).start();
  P.signIn(C); await P.sync();
  for (let i = 0; i < 2; i++) { clock.t += 61000; for (const T of [A, B, P]) { await T.tick(); await T.sync(); } await turn(); }
  await turns(20);
  const nt = (T, id) => (T.state().sessions.find(x => x.id === id) || {}).notes;
  const has = (T, id) => T.state().sessions.some(x => x.id === id);
  note('build', A.E.DISPLAY_VERSION, 'tabs hold s3:', has(A, 's3'), has(B, 's3'), 'the other phone:', has(P, 's3'));
  let logged = false;
  const logX1 = () => {
    logged = true;
    A.E.act(() => { const S = A.state(); A.E.setState(A.E.normalize({ ...S, sessions: [...S.sessions, mkSession('x1', '2026-10-29', 'logged in tab A')] })); });
    note('tab A wrote', (A.E.kept || {}).n, 'tab B at', (B.E.kept || {}).n);
  };
  if (HOW !== 'rows') {
    // The other phone corrects s4's note in the account.
    clock.t += 3000;
    P.edit(S => { S.sessions.find(x => x.id === 's4').notes = 'from the other phone'; });
    await P.tick(); await P.sync(); await P.settle();
    // Tab B corrects s3; while its flush reads the account's copy of their half-month, tab A logs x1 in it.
    clock.t += 3000;
    B.edit(S => { S.sessions.find(x => x.id === 's3').notes = 'in tab B'; });
    B.hook = async (kind, when) => { if (!logged && kind === 'get' && when === 'after') logX1(); };
  } else {
    /* The rows deciding: tab B corrects s3; the other phone corrects s4 in the same half-month and s3 later, its write
       landing between tab B's read and its send, so the account answers tab B's send with the other phone's s3; while
       that send is on its way, tab A logs x1. */
    clock.t += 3000;
    B.edit(S => { S.sessions.find(x => x.id === 's3').notes = 'in tab B'; });
    let pDone = false;
    B.hook = async (kind, when) => {
      if (!pDone && kind === 'rows-pull' && when === 'after') {
        pDone = true;
        clock.t += 1000;
        P.edit(S => { S.sessions.find(x => x.id === 's4').notes = 'from the other phone'; S.sessions.find(x => x.id === 's3').notes = 'from the other phone, later'; });
        await P.tick(); await P.sync();
      }
      if (!logged && kind === 'rows-push' && when === 'after') logX1();
    };
  }
  const hear0 = B.hear; B.hear = () => { if (B.heard.length) note('tab B hears', B.heard.length, 'event(s) at', (B.E.kept || {}).n, 'x1 there:', has(B, 'x1')); return hear0(); };
  clock.t += 3000; await B.tick(); await B.sync();
  B.hook = null;
  note('tab A logged x1 during tab B\'s read:', logged, JSON.stringify({ A: has(A, 'x1'), B: has(B, 'x1') }));
  await turns(40);
  for (let i = 0; i < 3; i++) { clock.t += 61000; for (const T of [A, B, P]) { await T.tick(); await T.sync(); await turns(20); } }
  const inAcct = async id => { if (HOW === 'rows') { const r = (await C.rows()).find(x => x.kind === 'session' && x.id === id); return r ? (r.body == null ? 'deleted' : 'held') : 'none'; } const all = C.all('u'); const s = Object.values(all).filter(d => d && Array.isArray(d.sessions)).flatMap(d => d.sessions).find(x => x.id === id); return s ? 'held' : 'none'; };
  const acc = await inAcct('x1');
  note('then:', JSON.stringify({ A: has(A, 'x1'), B: has(B, 'x1'), P: has(P, 'x1'), account: acc, s3: [nt(A, 's3'), nt(B, 's3')], s4: [nt(A, 's4'), nt(B, 's4'), nt(P, 's4')] }));
  ok(has(A, 'x1'), 'tab A keeps the session it logged', A.state().trash.some(t => t.id === 'x1') ? 'in Recently deleted' : 'gone');
  ok(has(B, 'x1'), 'tab B holds it too', B.state().trash.some(t => t.id === 'x1') ? 'in Recently deleted' : 'gone');
  ok(acc === 'held', 'the account holds x1', acc);
  ok(nt(A, 's4') === 'from the other phone' && nt(B, 's4') === 'from the other phone', "both tabs hold the other phone's correction", [nt(A, 's4'), nt(B, 's4')]);
  const s3Is = HOW === 'rows' ? 'from the other phone, later' : 'in tab B';
  ok(nt(A, 's3') === s3Is && nt(B, 's3') === s3Is, 'both tabs hold the later correction of s3', [nt(A, 's3'), nt(B, 's3')]);
  const A2 = await phoneOf(dir, { name: 'A2', clock, seed: 514, storage: G.ls, noDb: NODB }).start();
  A2.signIn(C); await A2.sync(); clock.t += 61000; await A2.tick(); await A2.sync();
  ok(has(A2, 'x1'), 'the app opened again holds x1', has(A2, 'x1'));
  console.log(fails ? `${fails} FAILED on ${dir} (${HOW}${NODB ? ', no database' : ''})` : `ALL PASS on ${dir} (${HOW}${NODB ? ', no database' : ''})`);
  process.exit(fails ? 1 : 0);
})().catch(e => { console.log('crashed', e && e.stack || e); process.exit(2); });
