// RC54 probe (NEW-305's early publish): two tabs. Tab B comes to the front behind tab A's saves and begins to read the
// database (save.ts 'reading'). In that same moment tab A makes a write too long for localStorage (as its page is
// hidden: a change typed and not yet saved, on a phone with no room for the copy), which goes to the database alone
// (logstore.ts bulkWrite): it is published in the copy as its transaction begins. Tab B's read began before that
// transaction, so it does not hold tab A's documents; it reads the copy after the publishing.
// Asked: tab B ends with the sessions tab A logged in that write, and a correction made in tab B afterwards does not
// take them away from both tabs and the phone. With `tap` (RC55-4), the correction is made while tab B's read is still
// under way.
//   node bulk_early_tap.js <source dir> [tap]
const path = require('path');
const STACK = path.join(__dirname, '..', '..');
const { phoneOf, tabGroup } = require(path.join(STACK, 'tests', 'sim'));
const { mkSession } = require(path.join(STACK, 'tests', 'simlib'));
const dir = (process.argv[2] && process.argv[2] !== '-' ? path.resolve(process.argv[2]) : STACK);
let fails = 0;
const ok = (c, what, extra) => { if (!c) fails++; console.log((c ? 'ok   ' : 'FAIL ') + what + (c || extra === undefined ? '' : '  -> ' + JSON.stringify(extra))); return !!c; };
const note = (...a) => console.log('note', ...a);
const turn = () => new Promise(r => setImmediate(r));
const turns = async n => { for (let k = 0; k < n; k++) await turn(); };
(async () => {
  const clock = { t: Date.UTC(2026, 11, 8, 10) };
  const G = tabGroup();
  const A = await phoneOf(dir, { name: 'A', clock, seed: 711, group: G }).start(S => { S.sessions.push(mkSession('s1', '2026-11-16'), mkSession('s3', '2026-10-27')); S.settings.onboarded = true; });
  const walLen = () => (G.ls.get(A.E.KEY + '.wal') || '').length;
  // Weeks of use: the copy near its size.
  for (let i = 0; i < 40 && walLen() <= 240000; i++) { A.E.act(() => { const S = A.state(); A.E.setState(A.E.normalize({ ...S, sessions: [...S.sessions, mkSession('f' + i, new Date(Date.UTC(2026, 11, 3) + i * 16 * 864e5).toISOString().slice(0, 10), 'n'.repeat(12000))] })); }); await turns(8); }
  await turns(80);
  const B = await phoneOf(dir, { name: 'B', clock, seed: 712, group: G }).start();
  await turns(80);
  const has = (T, id) => T.state().sessions.some(x => x.id === id);
  const count = T => T.state().sessions.filter(x => /^big/.test(x.id)).length;
  note('build', A.E.DISPLAY_VERSION, 'copy:', walLen());
  // Tab B in the background; tab A corrects a long note: the copy goes past its size and is tidied, so tab B is behind.
  B.vis('hidden'); await turns(40); B.freeze();
  clock.t += 5000; A.edit(S => { S.sessions.find(x => x.id === 's1').notes = 'm'.repeat(30000); });
  await turns(80);
  const w = JSON.parse(G.ls.get(A.E.KEY + '.wal'));
  ok(w.from > B.E.kept.n, '(setup) tab B is behind: it must read the database', { from: w.from, tabB: B.E.kept.n });
  // The lifter goes to tab B: it begins to read. In the same moment tab A, being hidden, makes its large write.
  clock.t += 5000;
  B.thaw(); B.vis('visible');
  A.full = 200000;
  A.E.act(() => { const S = A.state(); const more = []; for (let i = 0; i < 30; i++) more.push(mkSession("big" + i, "2026-10-2" + (i % 9), 'logged in tab A ' + 'n'.repeat(12000))); A.E.setState(A.E.normalize({ ...S, sessions: [...S.sessions, ...more] })); });
  A.full = false;
  // RC55: the lifter corrects s3 in tab B at once, while its read is under way (a save that waits for the read).
  if (process.argv[3] === 'tap') { clock.t += 300; B.edit(S => { S.sessions.find(x => x.id === 's3').notes = 'corrected in tab B at once'; }); }
  note('tab A made its large write; saved yet?', A.E.device.ok, 'copy now:', JSON.stringify({ len: walLen(), n: JSON.parse(G.ls.get(A.E.KEY + '.wal')).n, from: JSON.parse(G.ls.get(A.E.KEY + '.wal')).from }));
  await turns(300);
  note('later: tab A holds', count(A), 'of the 30 sessions; tab B holds', count(B), '; tab B has read write', B.E.kept.n, 'of', JSON.parse(G.ls.get(A.E.KEY + '.wal')).n);
  ok(count(B) === 30, "tab B holds the 30 sessions tab A logged", count(B)); note('tab A holds', count(A));
  // The lifter corrects s3 in tab B (their half-month).
  clock.t += 5000; B.edit(S => { S.sessions.find(x => x.id === 's3').notes = 'corrected in tab B'; });
  await turns(300);
  note('after a correction in tab B: tab A holds', count(A), ', tab B', count(B));
  ok(count(A) === 30 && count(B) === 30, "both tabs still hold the 30 sessions", [count(A), count(B)]);
  const A2 = await phoneOf(dir, { name: 'A2', clock, seed: 713, storage: G.ls }).start();
  ok(count(A2) === 30, 'the app opened again holds them', count(A2));
  console.log(fails ? `${fails} FAILED on ${dir}` : `ALL PASS on ${dir}`);
  process.exit(fails ? 1 : 0);
})().catch(e => { console.log('crashed', e && e.stack || e); process.exit(2); });
