// RC54 probe (NEW-305's early publish): one tab, the log on the phone alone. The phone's database refuses writes (a
// full phone; WebKit dropping a transaction): a correction of s3's note is saved in the write-ahead copy alone and the
// app says it is saved. Then a change too long for localStorage (many sessions logged, as a long import) goes to the
// database alone (logstore.ts bulkWrite), and the database refuses that too: Not saving. The app is closed and opened
// again.
// Asked: the correction made before, which the app said was saved, is still there.
//   node bulk_refused.js <source dir> [one|kill]
// kill: the database is healthy; the page is closed in the moment the large write is on its way (its transaction never
// ends), a correction saved a moment before it not yet taken by the database.
const path = require('path');
const STACK = path.join(__dirname, '..', '..');
const { phoneOf, tabGroup } = require(path.join(STACK, 'tests', 'sim'));
const { mkSession } = require(path.join(STACK, 'tests', 'simlib'));
const dir = (process.argv[2] && process.argv[2] !== '-' ? path.resolve(process.argv[2]) : STACK);
const HOW = process.argv[3] || 'one';
let fails = 0;
const ok = (c, what, extra) => { if (!c) fails++; console.log((c ? 'ok   ' : 'FAIL ') + what + (c || extra === undefined ? '' : '  -> ' + JSON.stringify(extra))); return !!c; };
const note = (...a) => console.log('note', ...a);
const turn = () => new Promise(r => setImmediate(r));
const turns = async n => { for (let k = 0; k < n; k++) await turn(); };
(async () => {
  const clock = { t: Date.UTC(2026, 11, 8, 10) };
  const G = tabGroup();
  const A = await phoneOf(dir, { name: 'A', clock, seed: 611, group: G }).start(S => { S.sessions.push(mkSession('s1', '2026-11-16'), mkSession('s3', '2026-10-27'), mkSession('s4', '2026-10-28')); S.settings.onboarded = true; });
  // A first change, so the log is in the database and the copy.
  A.edit(S => { S.sessions.find(x => x.id === 's1').notes = 'first'; });
  await turns(60);
  const nt = (T, id) => (T.state().sessions.find(x => x.id === id) || {}).notes;
  const wal = () => { const t = G.ls.get(A.E.KEY + '.wal'); const w = t ? JSON.parse(t) : null; return w ? { len: t.length, n: w.n, from: w.from, docs: Object.keys(w.d).map(id => id + '@' + w.d[id].n) } : null; };
  note('build', A.E.DISPLAY_VERSION, 'log in a database:', A.inDb(), 'copy:', JSON.stringify(wal()));
  // The database's writes: refused (aborted a turn after they begin), or never ending.
  let down = false, hang = false;
  const db = A.E.kept.db; const tr = db.transaction.bind(db);
  db.transaction = (stores, mode) => {
    // A write that never ends (the page is closed before the database takes it): nothing of it reaches the database, and neither its end nor its refusal is ever told.
    if (hang && mode === 'readwrite') return { objectStore: () => ({ openCursor: () => ({}), put: () => ({}) }), abort() {}, set oncomplete(f) {}, set onabort(f) {} };
    const tx = tr(stores, mode);
    if (down && mode === 'readwrite') setImmediate(() => { try { tx.abort(); } catch (e) { /* ended already */ } });
    return tx;
  };
  if (HOW === 'one') down = true;
  if (HOW === 'kill') hang = true;
  // The correction: saved in the copy; the app says saved.
  clock.t += 5000;
  A.edit(S => { S.sessions.find(x => x.id === 's3').notes = 'corrected, and saved'; });
  if (HOW === 'one') await turns(30);
  ok(A.E.device.ok === true, '(setup) after the correction the app says its log is saved', A.E.device.ok);
  note('copy after the correction:', JSON.stringify(wal()));
  {
    const A1 = await phoneOf(dir, { name: 'A1', clock, seed: 612, storage: new Map(G.ls) }).start();
    // A copy of the phone's storage as it stands, opened: what a reopen now would read (its database is the phone's own, read only here).
    note('(a reopen at this point would read s3 as:', JSON.stringify(nt(A1, 's3')) + ')');
  }
  // The change too long for localStorage: 30 sessions in s3's half-month and others, about 400,000 characters.
  clock.t += 5000;
  A.full = 200000;
  A.E.act(() => { const S = A.state(); const more = []; for (let i = 0; i < 30; i++) more.push(mkSession('h' + i, i % 2 ? '2026-10-29' : '2026-09-0' + (1 + (i % 9)), 'n'.repeat(13000))); A.E.setState(A.E.normalize({ ...S, sessions: [...S.sessions, ...more] })); });
  note('just after the large change: saved?', A.E.device.ok, 'copy:', JSON.stringify(wal()));
  await turns(60);
  note('once its transaction ended: saved?', A.E.device.ok, 'copy:', JSON.stringify(wal()));
  if (HOW === 'one') ok(A.E.device.ok === false, 'the large change, refused by the database, says Not saving', A.E.device.ok);
  ok(nt(A, 's3') === 'corrected, and saved', '(the tab itself still shows the correction)', nt(A, 's3'));
  // The app closed and opened again (the database healthy).
  const A2 = await phoneOf(dir, { name: 'A2', clock, seed: 613, storage: G.ls }).start();
  note('the app opened again: s3 is', JSON.stringify(nt(A2, 's3')), 'sessions:', A2.state().sessions.length, 'copy:', JSON.stringify(wal()));
  ok(nt(A2, 's3') === 'corrected, and saved', 'the app opened again holds the correction it said was saved', nt(A2, 's3'));
  console.log(fails ? `${fails} FAILED on ${dir} (${HOW})` : `ALL PASS on ${dir} (${HOW})`);
  process.exit(fails ? 1 : 0);
})().catch(e => { console.log('crashed', e && e.stack || e); process.exit(2); });
