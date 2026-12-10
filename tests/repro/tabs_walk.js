// RC53-2: random walks of two tabs of one phone and the account, the rows deciding, built to reach a tab behind
// (save.ts 'reading'), which the sweeps of tests/rows.js do not: tab A goes to the background (frozen) and comes back
// (shown), tab B writes meanwhile, and the write-ahead copy is tidied often (the walk runs on a copy of the source whose
// WAL_CAP is 4096, so a tab misses writes the copy dropped). The lifter changes notes and logs sessions in either tab
// (never in a frozen one), each change made after the tab has heard what was saved before. At the end every tab is
// shown and synced. Asked: every session logged is in both tabs and the account; each session's note is the one typed
// last; nothing is deleted. Seed 30 found NEW-307.
//   node tests/repro/tabs_walk.js <source dir|-> [first seed] [how many] [steps] [paced]
const path = require('path');
const fs = require('fs');
const os = require('os');
const STACK = path.join(__dirname, '..', '..');
const { phoneOf, accountOf, tabGroup, rng } = require(path.join(STACK, 'tests', 'sim'));
const { mkSession } = require(path.join(STACK, 'tests', 'simlib'));
const src = process.argv[2] && process.argv[2] !== '-' ? path.resolve(process.argv[2]) : STACK;
// The source with the write-ahead copy's size made small, so the walks tidy it often.
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ironlog-walk-'));
fs.cpSync(path.join(src, 'src', 'app'), path.join(dir, 'src', 'app'), { recursive: true });
{
  const f = path.join(dir, 'src', 'app', 'logstore.ts');
  const t = fs.readFileSync(f, 'utf8');
  if (!/const WAL_CAP = 262_144;/.test(t)) throw new Error('no WAL_CAP of 262_144 in logstore.ts');
  fs.writeFileSync(f, t.replace('const WAL_CAP = 262_144;', 'const WAL_CAP = 4096;'));
}
process.on('exit', () => fs.rmSync(dir, { recursive: true, force: true }));
const from = Number(process.argv[3] || 1), count = Number(process.argv[4] || 10), STEPS = Number(process.argv[5] || 40);
/* `paced`: a second passes between two steps and each tab not frozen runs its timers due (the edit tracker notes edits
   once the taps pause), as for a person; without it the clock stands still between taps, so two edits in a row carry
   one time and the tracker never runs. */
const PACED = process.argv.includes('paced');
const turn = () => new Promise(r => setImmediate(r));
const turns = async n => { for (let i = 0; i < n; i++) await turn(); };
(async () => {
  const { rowsDb } = require(path.join(STACK, 'tests', 'rowsdb'));
  let R = await rowsDb();
  let bad = 0;
  for (let seed = from; seed < from + count; seed++) {
    const rnd = rng(seed); const pick = a => a[Math.floor(rnd() * a.length)];
    const C = accountOf({ rows: { R, name: 'walk' + seed } });
    const clock = { t: Date.UTC(2026, 11, 8, 10) };
    const G = tabGroup();
    const A = await phoneOf(dir, { name: 'A', clock, seed: 500 + seed, group: G }).start(S => { for (const [id, d] of [['s1', '2026-11-16'], ['s2', '2026-11-03'], ['s3', '2026-10-27'], ['s4', '2026-10-20']]) S.sessions.push(mkSession(id, d)); S.settings.onboarded = true; });
    clock.t += 2000; await A.tick(); A.signIn(C); await A.sync(); await A.settle();
    if (!(await A.E.switchNow())) throw new Error('no switch'); await A.sync();
    const B = await phoneOf(dir, { name: 'B', clock, seed: 900 + seed, group: G }).start(); B.signIn(C); await B.sync();
    const tabs = { A, B };
    const want = new Map([['s1', 'start'], ['s2', 'start'], ['s3', 'start'], ['s4', 'start']]);
    const log = []; let n = 0;
    const heard = async () => { for (let i = 0; i < 12 && [A, B].some(Q => Q.heard.length && !Q.frozen); i++) await turn(); };
    for (let step = 0; step < STEPS; step++) {
      const op = pick(['note', 'note', 'note', 'add', 'add', 'hide', 'hide', 'show', 'sync', 'sync', 'wait', 'turns']);
      const P = A.frozen ? B : tabs[pick(['A', 'B'])];
      if (op === 'note' || op === 'add') {
        if (P.frozen) continue;
        await heard();
        if (op === 'note') { const id = pick([...want.keys()]); const v = 'n' + ++n + P.name; P.edit(S => { const s = S.sessions.find(x => x.id === id); if (s) s.notes = v; }); if (P.state().sessions.find(x => x.id === id)?.notes === v) want.set(id, v); log.push(`${P.name} note ${id} ${v}`); }
        else { const id = 'x' + ++n + P.name; P.E.act(() => { const S = P.state(); P.E.setState(P.E.normalize({ ...S, sessions: [...S.sessions, mkSession(id, pick(['2026-12-01', '2026-12-08', '2026-11-20', '2025-06-10']), 'logged ' + 'n'.repeat(Math.floor(rnd() * 3000)))] })); }); want.set(id, null); log.push(`${P.name} add ${id}`); }
      } else if (op === 'hide') { if (!A.frozen) { A.vis('hidden'); await A.settle(); A.freeze(); log.push('A hidden'); } }
      else if (op === 'show') { if (A.frozen) { clock.t += 25000; A.thaw(); A.vis('visible'); log.push('A shown'); } }
      else if (op === 'sync') { if (!P.frozen) { await P.tick(); await P.sync(); log.push(`${P.name} sync`); } }
      else if (op === 'wait') { clock.t += 61000; for (const Q of [A, B]) if (!Q.frozen) await Q.tick(); log.push('wait'); }
      else await turns(Math.floor(rnd() * 20));
      // WATCH=<id>: where record <id> is in each tab after each step.
      if (process.env.WATCH) { const id = process.env.WATCH; const w = Q => (Q.state().sessions.some(x => x.id === id) ? 'log' : Q.state().trash.some(t => t.id === id) ? 'trash' : '-'); console.log(`  step ${step} ${log[log.length - 1] || op}: ${id} A=${w(A)} B=${w(B)} frozenA=${!!A.frozen} A.n=${A.E.kept.n} B.n=${B.E.kept.n}`); }
      if (PACED) { clock.t += 1000; for (const Q of [A, B]) if (!Q.frozen) await Q.tick(); }
      if (A.E.device.away) break;
    }
    // The end: tab A shown, every tab synced, with the event loop turning (a read of the database answers).
    if (A.frozen) { clock.t += 25000; A.thaw(); A.vis('visible'); }
    for (let i = 0; i < 6; i++) { clock.t += 61000; for (const Q of [A, B]) { await turns(40); await Q.tick(); await Q.sync(); await turns(40); } }
    const rows = await C.rows();
    const fails = [];
    if (A.E.device.away) fails.push('tab A shows the line (its read failed)');
    for (const [id, v] of want) {
      for (const Q of [A, B]) { const s = Q.state().sessions.find(x => x.id === id); if (!s) fails.push(`${id} not in tab ${Q.name}${Q.state().trash.some(t => t.id === id) ? ' (Recently deleted)' : ''}`); else if (v && s.notes !== v) fails.push(`${id} note on ${Q.name} is ${s.notes}, typed last ${v}`); }
      const r = rows.find(x => x.kind === 'session' && x.id === id);
      if (!r || r.body == null) fails.push(`${id} ${r ? 'deleted' : 'missing'} in the account`); else if (v && JSON.parse(r.body).notes !== v) fails.push(`${id} note in the account is ${JSON.parse(r.body).notes}, typed last ${v}`);
    }
    if (!['synced'].includes(A.E.cloud.status) || B.E.cloud.status !== 'synced') fails.push(`status A ${A.E.cloud.status} B ${B.E.cloud.status}`);
    if (fails.length) { bad++; console.log(`FAIL seed ${seed}: ${JSON.stringify(fails.slice(0, 4))}\n   ${log.join(', ')}`); }
    if ((seed - from) % 25 === 24) { await R.close(); R = await rowsDb(); }
  }
  console.log(`${count} walks from seed ${from} on ${src}: ${bad ? bad + ' failed' : 'ALL PASS'}`);
  process.exit(bad ? 1 : 0);
})().catch(e => { console.log('crashed', e && e.stack || e); process.exit(2); });
