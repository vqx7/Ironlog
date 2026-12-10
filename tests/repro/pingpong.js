// RC54 probe: two tabs of one phone that never stop saving, with nothing done.
// Each tab has logged a session since it was opened (so the order of its sessions in memory is not the order of the
// stored documents). In tab B the lifter deletes s1 and goes to tab A; there s1 is restored from Recently Deleted and
// deleted again (a change of mind), and the lifter goes back to tab B. Tab A is not frozen yet (a tab left runs on for
// some seconds on a phone; two windows on a desktop or an iPad run side by side).
// Asked: once both tabs have heard each other, neither writes the log again until the lifter does something.
//   node pingpong.js <source dir> [local|rows|docs] [cap=<n>] [frozen]
// cap: the write-ahead copy's size (logstore.ts WAL_CAP; 262144 as shipped). frozen: tab A is frozen as it is left,
// as a phone does in the end; the writes are then counted as the lifter goes from tab to tab.
const path = require('path');
const fs = require('fs');
const os = require('os');
const STACK = path.join(__dirname, '..', '..');
const { phoneOf, accountOf, tabGroup } = require(path.join(STACK, 'tests', 'sim'));
const { mkSession } = require(path.join(STACK, 'tests', 'simlib'));
const src = (process.argv[2] && process.argv[2] !== '-' ? path.resolve(process.argv[2]) : STACK);
const MODE = process.argv[3] || 'local';
const CAP = Number((process.argv.find(a => /^cap=/.test(a)) || 'cap=262144').slice(4));
const FROZEN = process.argv.includes('frozen');
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'rc54-pp-'));
fs.cpSync(path.join(src, 'src', 'app'), path.join(dir, 'src', 'app'), { recursive: true });
{ const f = path.join(dir, 'src', 'app', 'logstore.ts'); const t = fs.readFileSync(f, 'utf8'); if (!/const WAL_CAP = 262_144;/.test(t)) throw new Error('no WAL_CAP'); fs.writeFileSync(f, t.replace('const WAL_CAP = 262_144;', `const WAL_CAP = ${CAP};`)); }
process.on('exit', () => fs.rmSync(dir, { recursive: true, force: true }));
let fails = 0;
const ok = (c, what, extra) => { if (!c) fails++; console.log((c ? 'ok   ' : 'FAIL ') + what + (c || extra === undefined ? '' : '  -> ' + JSON.stringify(extra))); return !!c; };
const note = (...a) => console.log('note', ...a);
const turn = () => new Promise(r => setImmediate(r));
const turns = async n => { for (let k = 0; k < n; k++) await turn(); };
(async () => {
  const { rowsDb } = require(path.join(STACK, 'tests', 'rowsdb'));
  const R = MODE === 'local' ? null : await rowsDb();
  const C = R ? accountOf({ rows: { R, name: 'rc54pp' + MODE } }) : null;
  const clock = { t: Date.UTC(2026, 11, 8, 10) };
  const G = tabGroup();
  const A = await phoneOf(dir, { name: 'A', clock, seed: 911, group: G }).start(S => { S.sessions.push(mkSession('s1', '2026-11-16'), mkSession('s3', '2026-10-27')); S.settings.onboarded = true; });
  const until = async (Q, p) => { let done = false; p.then(() => { done = true; }, () => { done = true; }); for (let i = 0; i < 600 && !done; i++) { await turn(); if (i % 30 === 29 && !done) { clock.t += 11000; Q.fire(); } } };
  const sync = async Q => { if (C && !Q.frozen) { await until(Q, Q.tick()); await until(Q, Q.sync()); } };
  if (C) { clock.t += 2000; await A.tick(); A.signIn(C); await A.sync(); await A.settle(); }
  if (MODE === 'rows') { ok(await A.E.switchNow(), '(setup) the account switched to its rows'); await A.sync(); }
  // Tab A logs a session (a first save, so the log is in the database), then the app is opened in a second tab.
  clock.t += 5000; A.E.act(() => { const S = A.state(); A.E.setState(A.E.normalize({ ...S, sessions: [...S.sessions, mkSession('a1', '2026-12-01', 'logged in tab A')] })); });
  await turns(80); await sync(A);
  const B = await phoneOf(dir, { name: 'B', clock, seed: 912, group: G }).start(); if (C) { B.signIn(C); await B.sync(); }
  await turns(80);
  const n = () => [A.E.kept.n, B.E.kept.n];
  const at = (Q, id) => { const t = Q.state().trash.find(x => x.id === id); return t ? 'deleted at ' + new Date(t.at).toISOString().slice(11, 19) : Q.state().sessions.some(x => x.id === id) ? 'in the log' : 'nowhere'; };
  note('build', A.E.DISPLAY_VERSION, MODE, 'copy size', CAP, FROZEN ? '(a tab left is frozen)' : '(both tabs run)');
  // The lifter is in tab B: a session logged, and s1 deleted.
  A.vis('hidden'); await until(A, A.settle()); await turns(60); A.freeze();
  clock.t += 20000; B.E.act(() => { const S = B.state(); B.E.setState(B.E.normalize({ ...S, sessions: [...S.sessions, mkSession('b1', '2025-06-10', 'logged in tab B')] })); });
  await turns(80);
  clock.t += 20000; B.E.act(() => { const S = B.state(); const s = S.sessions.find(x => x.id === 's1'); B.E.toTrash('session', s); S.sessions = S.sessions.filter(x => x.id !== 's1'); }, { undo: true });
  await turns(80); await sync(B);
  // To tab A: s1 restored, then deleted again.
  B.vis('hidden'); await until(B, B.settle()); await turns(60); B.freeze();
  clock.t += 20000; A.thaw(); A.vis('visible'); await turns(80);
  ok(at(A, 's1').startsWith('deleted'), '(setup) tab A, in front, holds s1 in Recently Deleted', at(A, 's1'));
  clock.t += 20000; { const x = A.state().trash.find(t => t.id === 's1'); A.E.act(() => { const S = A.state(); A.E.setState(A.E.normalize({ ...S, trash: S.trash.filter(y => y !== x), sessions: [...S.sessions, x.data] })); }, { undo: true }); }
  await turns(80);
  clock.t += 20000; A.E.act(() => { const S = A.state(); const s = S.sessions.find(x => x.id === 's1'); A.E.toTrash('session', s); S.sessions = S.sessions.filter(x => x.id !== 's1'); }, { undo: true });
  await turns(80);
  // And an older session logged in tab A (a workout written down late): it is last in tab A's list and first in the stored documents.
  clock.t += 20000; A.E.act(() => { const S = A.state(); A.E.setState(A.E.normalize({ ...S, sessions: [...S.sessions, mkSession('a2', '2024-01-05', 'an older one, logged late')] })); });
  await turns(80); await sync(A);
  note('s1 in tab A:', at(A, 's1'), '; in tab B (in the background):', at(B, 's1'));
  const order = Q => Q.state().sessions.map(x => x.id).join(' ');
  note('the sessions in the order each tab holds them: tab A:', order(A), '; tab B:', order(B), '; the stored documents:', [...A.state().sessions].sort((x, y) => (x.date < y.date ? -1 : 1)).map(x => x.id).join(' '));
  // Back to tab B. Tab A runs on (or is frozen as it is left).
  A.vis('hidden'); await until(A, A.settle()); await turns(60); if (FROZEN) A.freeze();
  clock.t += 20000; B.thaw(); B.vis('visible');
  await turns(200);
  const n0 = n();
  note('both tabs have heard each other; writes so far:', n0.join(' and '), '; s1 in tab A:', at(A, 's1'), ', in tab B:', at(B, 's1'));
  // Nothing is done for a while (400 turns of the event loop here; a database write takes about ten).
  let saves = 0; const count = Q => { const k = Q.E.KEY + '.wal'; const set = Q.ls.set.bind(Q.ls); return set; };
  await turns(400);
  const n1 = n();
  note('after a while with nothing done:', n1.join(' and '), `(${n1[0] - n0[0]} and ${n1[1] - n0[1]} more writes)`);
  if (!FROZEN) ok(n1[0] === n0[0] && n1[1] === n0[1], 'with nothing done, neither tab writes the log again', { before: n0, after: n1 });
  else {
    // The lifter goes from tab to tab five times, doing nothing: each tab coming to the front may write once more.
    let front = B, back = A;
    for (let i = 0; i < 6; i++) { front.vis('hidden'); await until(front, front.settle()); await turns(60); front.freeze(); clock.t += 15000; back.thaw(); back.vis('visible'); await turns(120); [front, back] = [back, front]; }
    const n2 = n();
    note('after going from tab to tab six times, nothing done:', n2.join(' and '));
    ok(n2[0] === n1[0] && n2[1] === n1[1], 'going from tab to tab with nothing done writes nothing', { before: n1, after: n2 });
  }
  // The flush a save asks for (sync.ts cloudSoon) is put off by every save: does the account ever hear of a correction made now?
  if (C && !FROZEN) {
    clock.t += 5000; B.edit(S => { S.sessions.find(x => x.id === 's3').notes = 'corrected in tab B'; });
    await turns(60);
    // Half a minute passes; each tab's due timers run every second, as a browser runs them.
    for (let i = 0; i < 30; i++) { clock.t += 1000; for (const Q of [A, B]) Q.fire(); await turns(30); }
    const acct = MODE === 'rows' ? ((await C.rows()).find(x => x.kind === 'session' && x.id === 's3') || {}).body : JSON.stringify(Object.values(C.all('u')).flatMap(d => (d && d.sessions) || []).find(x => x.id === 's3'));
    ok(/corrected in tab B/.test(acct || ''), 'a correction made then is in the account half a minute later', (acct || '').slice(0, 80));
  }
  console.log(fails ? `${fails} FAILED on ${src} (${MODE}, copy ${CAP}${FROZEN ? ', frozen' : ''})` : `ALL PASS on ${src} (${MODE}, copy ${CAP}${FROZEN ? ', frozen' : ''})`);
  process.exit(fails ? 1 : 0);
})().catch(e => { console.log('crashed', e && e.stack || e); process.exit(2); });
