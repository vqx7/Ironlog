// RC54, RC55: walks of two tabs of one phone (and, with P=1, another phone), in the three ways the log is kept in step:
// on the phone alone (local), the account's documents deciding (docs), the account's rows deciding (rows).
// Unlike tests/repro/tabs_walk.js: one tab is in front at a time, as on a phone (tabs=phone), the lifter acts only in
// the tab in front, the tab left is frozen (at once, with whatever it had on its way, or once settled), the phone's
// clock moves between taps (stepms), and the event loop turns after each tap (pace), so a database read or write
// has ended before the next tap, as it has on a phone, unless pace=0.
// The lifter: corrects notes, logs and deletes and restores sessions, weighs in, changes a setting (a change that names
// the core document, 2.87), starts a workout, ticks sets (each a change that names the workout's document alone, 2.86),
// types the workout's note, finishes it, and takes back a delete with Undo.
// Asked at the end, every tab shown and synced: every session logged and not deleted is in both tabs, the account and
// the app opened again; each note is the one typed last; a deleted session is in Recently Deleted and not in the log;
// every set ticked is in its workout or its session, once; the setting and the weigh-ins are the last given.
//   node tests/repro/paced_walk.js <source dir|-> <local|docs|rows> <first seed> <count> [steps=50] [cap=4096] [pace=60] [stepms=1000]
//                 [tabs=phone|desk] [P=0|1] [fast=0..1] [log=1] [stop=<n>]
const path = require('path');
const fs = require('fs');
const os = require('os');
const STACK = path.join(__dirname, '..', '..');
const { phoneOf, accountOf, tabGroup, rng } = require(path.join(STACK, 'tests', 'sim'));
const { mkSession } = require(path.join(STACK, 'tests', 'simlib'));
const src = process.argv[2] && process.argv[2] !== '-' ? path.resolve(process.argv[2]) : STACK;
const MODE = process.argv[3] || 'rows';
const from = Number(process.argv[4] || 1), count = Number(process.argv[5] || 10);
const opt = Object.fromEntries(process.argv.slice(6).map(a => a.split('=')));
const STEPS = Number(opt.steps || 50), CAP = Number(opt.cap || 4096), PACE = Number(opt.pace ?? 60), STEP_MS = Number(opt.stepms ?? 1000);
const TABS = opt.tabs || 'phone', WITH_P = opt.P === '1', FAST = Number(opt.fast ?? 0.3), LOG = opt.log === '1';
// deaf=1: a tab frozen in the background is never told of the storage events it missed (sync.ts onVisibility: "a hidden page may hear none of it").
// served=1: a tab left at once had its request taken by the account before it was frozen; the answer reaches it once thawed (else the request itself waits for the thaw).
const DEAF = opt.deaf === '1', SERVED = opt.served === '1';
// lat=<n>: every request takes n turns of the event loop each way (a database read takes about as many turns as the log has documents, so with n past that an answer never comes during a read, as on a phone, where a request takes a tenth of a second and a read a few thousandths).
const LAT = Number(opt.lat || 0);
// The source with the write-ahead copy's size as asked (4096: tidied often, as tests/repro/tabs_walk.js has it).
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'rc54-walk2-'));
fs.cpSync(path.join(src, 'src', 'app'), path.join(dir, 'src', 'app'), { recursive: true });
if (fs.existsSync(path.join(dir, 'src', 'app', 'logstore.ts'))) {
  const f = path.join(dir, 'src', 'app', 'logstore.ts');
  const t = fs.readFileSync(f, 'utf8');
  if (!/const WAL_CAP = 262_144;/.test(t)) throw new Error('no WAL_CAP of 262_144 in logstore.ts');
  fs.writeFileSync(f, t.replace('const WAL_CAP = 262_144;', `const WAL_CAP = ${CAP};`));
}
process.on('exit', () => fs.rmSync(dir, { recursive: true, force: true }));
// WATCHDOG=1: a stretch of work that queues microtasks without end (the page would hang) is stopped, and where it was queued from is said.
if (process.env.WATCHDOG) {
  const qm = globalThis.queueMicrotask; let count = 0;
  globalThis.queueMicrotask = f => { if (++count > 20000) { const e = new Error('microtasks without end'); require('fs').writeSync(1, 'WATCHDOG: ' + e.stack + '\n'); process.exit(3); } return qm(f); };
  const tick = () => { count = 0; setImmediate(tick); }; setImmediate(tick);
}
// EXIT_MS: a real timer that says whether the event loop still turns, and stops the run.
if (process.env.EXIT_MS) setTimeout(() => { fs.writeSync(1, 'REAL TIMER FIRED: the event loop turns\n'); process.exit(5); }, Number(process.env.EXIT_MS));
const turn = () => new Promise(r => setImmediate(r));
const turns = async n => { for (let i = 0; i < n; i++) await turn(); };
(async () => {
  const { rowsDb } = require(path.join(STACK, 'tests', 'rowsdb'));
  let R = MODE === 'local' ? null : await rowsDb();
  let bad = 0;
  for (let seed = from; seed < from + count; seed++) {
    const rnd = rng(seed); const pick = a => a[Math.floor(rnd() * a.length)];
    const C = MODE === 'local' ? null : accountOf({ rows: { R, name: 'w2' + MODE + seed } });
    const clock = { t: Date.UTC(2026, 11, 8, 10) };
    const G = tabGroup();
    const A = await phoneOf(dir, { name: 'A', clock, seed: 500 + seed, group: G }).start(S => { for (const [id, d] of [['s1', '2026-11-16'], ['s2', '2026-11-03'], ['s3', '2026-10-27'], ['s4', '2026-10-20']]) S.sessions.push(mkSession(id, d)); S.settings.onboarded = true; S.settings.userName = 'start'; });
    if (C) { clock.t += 2000; await A.tick(); A.signIn(C); await A.sync(); await A.settle(); }
    if (MODE === 'rows') { if (!(await A.E.switchNow())) throw new Error('no switch'); await A.sync(); }
    const B = await phoneOf(dir, { name: 'B', clock, seed: 900 + seed, group: G }).start(); if (C) { B.signIn(C); await B.sync(); }
    const P = WITH_P ? await phoneOf(dir, { name: 'P', clock, seed: 1300 + seed }).start() : null; if (P) { P.signIn(C); await P.sync(); }
    await turns(40);
    const slow = async () => { for (let i = 0; i < LAT; i++) await turn(); };
    if (LAT) for (const Q of [A, B, ...(P ? [P] : [])]) Q.hook = slow;
    const tabs = { A, B };
    // What the lifter expects: each session's note typed last (null: none typed), the sessions deleted, the sets ticked by workout, the setting, the weigh-ins.
    const want = new Map([['s1', 'start'], ['s2', 'start'], ['s3', 'start'], ['s4', 'start']]);
    const gone = new Set(); const ticked = {}; let userName = 'start'; const weighed = new Map(); const finished = new Set(); let open = null; let wnote = null;
    const log = []; let n = 0; const early = [];
    let front = A, back = B; // the tab in front, and the other
    const say = s => { log.push(s); if (LOG) fs.writeSync(1, `  [${seed}] ${log.length - 1} ${s}  (A.n=${(A.E.kept || {}).n} B.n=${(B.E.kept || {}).n}${A.frozen ? ' A frozen' : ''}${B.frozen ? ' B frozen' : ''})\n`); };
    const pace = async () => { if (PACE) await turns(PACE); };
    const heard = async () => { for (let i = 0; i < 12 && [A, B].some(Q => Q.heard.length && !Q.frozen); i++) await turn(); };
    /* A sync of one tab waits for the other tab's when that one holds the rows' lock; a tab frozen with the lock holds
       it until thawed, and the waiting tab gives up after its own wait (rowsync.ts LOCK_MS) and syncs without it. Here
       the phone's clock is moved past that wait and the tab's due timers run (sim.js P.fire) whenever a step stalls. */
    const until = async (Q, p) => {
      let done = false, err = null; p.then(() => { done = true; }, e => { done = true; err = e; });
      for (let i = 0; i < 400 + 60 * LAT && !done; i++) { await turn(); if (i % (25 + 8 * LAT) === 24 + 8 * LAT && !done) { clock.t += 11000; Q.fire(); } }
      if (!done) throw new Error(`a step of tab ${Q.name} never ended (seed ${seed}, after: ${log[log.length - 1]})`);
      if (err) throw err;
    };
    const sync1 = async Q => { if (!C || Q.frozen) return; await until(Q, Q.tick()); await until(Q, Q.sync()); };
    const lost = () => A.E.device.away || B.E.device.away;
    const t00 = Date.now();
    const mark = m => { if (process.env.MARK) fs.writeSync(1, `    . ${m}  [A.n=${A.E.kept.n} B.n=${B.E.kept.n} sessions A ${A.E.state.sessions.length} B ${B.E.state.sessions.length} trash A ${A.E.state.trash.length} B ${B.E.state.trash.length} at ${Date.now() - t00} ms]\n`); };
    for (let step = 0; step < STEPS && !lost(); step++) {
      clock.t += STEP_MS;
      mark('step ' + step + ' begins');
      const op = pick(['note', 'note', 'note', 'note', 'add', 'add', 'del', 'restore', 'undo', 'bw', 'set', 'start', 'tick', 'tick', 'tick', 'wnote', 'finish', 'switch', 'switch', 'switch', 'sync', 'sync', 'wait', 'pnote', 'padd']);
      const T = front;
      mark('op ' + op + ' in ' + T.name + '; waiting for what was heard');
      await heard();
      mark('heard');
      if (op === 'note') {
        const ids = [...want.keys()].filter(id => !gone.has(id) && T.state().sessions.some(x => x.id === id)); if (!ids.length) continue;
        const id = pick(ids); const v = 'n' + ++n + T.name;
        T.edit(S => { const s = S.sessions.find(x => x.id === id); if (s) s.notes = v; }); want.set(id, v); say(`${T.name} note ${id} ${v}`);
      } else if (op === 'add') {
        const id = 'x' + ++n + T.name;
        T.E.act(() => { const S = T.state(); T.E.setState(T.E.normalize({ ...S, sessions: [...S.sessions, mkSession(id, pick(['2026-12-01', '2026-12-08', '2026-11-20', '2025-06-10']), 'logged ' + 'n'.repeat(Math.floor(rnd() * 3000)))] })); });
        want.set(id, null); say(`${T.name} add ${id}`);
      } else if (op === 'del') {
        const ids = [...want.keys()].filter(id => !gone.has(id) && T.state().sessions.some(x => x.id === id)); if (ids.length < 3) continue;
        const id = pick(ids);
        T.E.act(() => { const S = T.state(); const s = S.sessions.find(x => x.id === id); T.E.toTrash('session', s); S.sessions = S.sessions.filter(x => x.id !== id); }, { undo: true });
        gone.add(id); T.lastDel = id; say(`${T.name} del ${id}`);
      } else if (op === 'restore') {
        const ids = [...gone].filter(id => T.state().trash.some(t => t.id === id && t.kind === 'session' && !t.clash) && !T.state().sessions.some(s => s.id === id)); if (!ids.length) continue;
        const id = pick(ids); const x = T.state().trash.find(t => t.id === id && t.kind === 'session' && !t.clash);
        T.E.act(() => { const S = T.state(); T.E.setState(T.E.normalize({ ...S, trash: S.trash.filter(y => y !== x), sessions: [...S.sessions, x.data] })); }, { undo: true });
        gone.delete(id); T.lastDel = null; say(`${T.name} restore ${id}`);
      } else if (op === 'undo') {
        // Undo of the delete just made in this tab (nothing else done to that session since).
        const id = T.lastDel; if (!id || !gone.has(id) || log[log.length - 1] !== `${T.name} del ${id}`) continue;
        const r = T.E.undoStep(); T.lastDel = null;
        if (r && typeof r === 'object') { gone.delete(id); say(`${T.name} undo (del ${id})`); } else say(`${T.name} undo -> ${JSON.stringify(r)}`);
      } else if (op === 'bw') {
        const id = 'w' + ++n; const kg = 70 + Math.floor(rnd() * 20);
        T.E.act(() => { const S = T.state(); T.E.setState(T.E.normalize({ ...S, bodyweights: [...S.bodyweights, { id, date: pick(['2026-12-01', '2026-12-02', '2026-12-03', '2026-12-04', '2026-12-05', '2026-12-06', '2026-12-07']), kg, demo: false }] })); });
        weighed.set(id, kg); say(`${T.name} bw ${id} ${kg}`);
      } else if (op === 'set') {
        const v = 'u' + ++n + T.name;
        T.E.act(() => { T.state().settings.userName = v; }, { core: true }); userName = v; say(`${T.name} set ${v}`);
      } else if (op === 'start') {
        if (open || T.state().draft) continue;
        const id = 'k' + ++n + T.name;
        T.E.act(() => { const S = T.state(); S.draft = T.E.normalize({ draft: { id, date: '2026-12-08', dayIdx: 0, dayName: 'Day 1', routineId: '', ex: [{ exId: 'squat', sets: [11, 12, 13, 14, 15, 16].map((r, i) => ({ w: 100, r, rir: 2, rid: id + 'r' + i })) }] } }).draft; });
        if (T.state().draft && T.state().draft.id === id) { open = id; ticked[id] = []; wnote = null; say(`${T.name} start ${id}`); }
      } else if (op === 'tick') {
        const d = T.state().draft; if (!d || d.id !== open) continue;
        const i = d.ex[0].sets.findIndex(x => !x.done); if (i < 0) continue;
        T.E.act(() => { T.state().draft.ex[0].sets[i].done = true; }, { inProgress: true }); ticked[open].push(d.ex[0].sets[i].r); say(`${T.name} tick ${open} set ${i}`);
      } else if (op === 'wnote') {
        const d = T.state().draft; if (!d || d.id !== open) continue;
        const v = 'wn' + ++n + T.name; T.E.act(() => { T.state().draft.notes = v; }, { inProgress: true }); wnote = v; say(`${T.name} wnote ${open} ${v}`);
      } else if (op === 'finish') {
        const d = T.state().draft; if (!d || d.id !== open || !ticked[open].length) continue;
        // The tab in front must hold the sets ticked so far: a workout with none ticked there cannot be finished, and is a loss already.
        if (!T.E.draftSession(d)) { early.push(`workout ${open}: tab ${T.name}, in front, holds none of its ${ticked[open].length} ticked sets (step ${log.length})`); continue; }
        T.E.act(() => { const S = T.state(); const sess = T.E.normalize({ sessions: [T.E.draftSession(S.draft)] }).sessions[0]; const i = S.sessions.findIndex(x => x.id === sess.id); if (i >= 0) S.sessions[i] = sess; else S.sessions.push(sess); S.trash = S.trash.filter(t => !(t.kind === 'session' && t.id === sess.id)); S.draft = null; });
        finished.add(open); want.set(open, wnote === null ? undefined : wnote); say(`${T.name} finish ${open}`); open = null;
      } else if (op === 'switch') {
        if (TABS === 'desk') {
          // Two windows side by side: the lifter only moves to the other; both run and hear.
          [front, back] = [back, front]; say(`to ${front.name} (both shown)`);
        } else {
          const fast = rnd() < FAST;
          const order = pick(['vis', 'vis', 'events', 'answer']);
          T.vis('hidden');
          // Left at once with whatever it had on its way (its hide's send), or once all it began has ended.
          if (fast && SERVED && C) {
            // Its requests go on until one has been taken by the account; the answer waits for the thaw.
            let heldAt = false; let openGate; const gate = new Promise(r => { openGate = r; });
            T.hook = async (kind, when) => { await slow(); if (!heldAt && when === 'after') { heldAt = true; await gate; } };
            for (let i = 0; i < 300 + 20 * LAT && !heldAt; i++) { await turn(); if (i % (25 + 8 * LAT) === 24 + 8 * LAT) { clock.t += 11000; T.fire(); } }
            T.freeze(); T.openGate = () => { T.hook = LAT ? slow : null; openGate(); };
          } else if (fast) T.freeze(); else { await until(T, T.settle()); await pace(); if (C && rnd() < 0.5) { clock.t += 2000; await until(T, T.tick()); await pace(); } T.freeze(); }
          clock.t += pick([3000, 8000, 30000, 90000]);
          const U = back;
          // The tab coming to the front: shown first, or its queued storage events first, or an answer that was on its way first.
          if (U.frozen) {
            if (DEAF) U.heard.length = 0;
            U.thaw();
            if (U.openGate) { U.openGate(); U.openGate = null; }
            if (order === 'events') { await turn(); await turn(); }
            if (order === 'answer') { for (let i = 0; i < 30; i++) await null; }
          }
          U.vis('visible');
          [front, back] = [back, front]; say(`${T.name} left${fast ? ' at once' : ''}; ${U.name} to the front (${order})`);
        }
      } else if (op === 'sync') { if (C) { await sync1(T); say(`${T.name} sync`); } }
      else if (op === 'wait') { clock.t += 61000; for (const Q of [A, B]) if (!Q.frozen) await until(Q, Q.tick()); say('wait'); }
      else if (op === 'pnote' && P) {
        // The other phone corrects one of its own sessions (never one this phone touches) and saves it to the account.
        const ids = [...want.keys()].filter(id => /^p/.test(id) && P.state().sessions.some(x => x.id === id)); if (!ids.length) continue;
        const id = pick(ids); const v = 'n' + ++n + 'P'; P.edit(S => { const s = S.sessions.find(x => x.id === id); if (s) s.notes = v; }); want.set(id, v); await P.tick(); await P.sync(); say(`P note ${id} ${v}`);
      } else if (op === 'padd' && P) {
        const id = 'p' + ++n; P.E.act(() => { const S = P.state(); P.E.setState(P.E.normalize({ ...S, sessions: [...S.sessions, mkSession(id, pick(['2026-12-01', '2026-11-20', '2025-06-10']), 'from P')] })); }); want.set(id, null); await P.tick(); await P.sync(); say(`P add ${id}`);
      } else continue;
      mark('done; pacing');
      await pace();
      mark('paced');
      if (process.env.TRASHAT) { const id = process.env.TRASHAT; const at = Q => { const t = Q.state().trash.find(x => x.id === id); return (t ? 'trash@' + (t.at || 0) % 1000000 : Q.state().sessions.some(x => x.id === id) ? 'log' : '-'); }; const inAcct = () => { if (!C) return ''; if (MODE === 'rows') return ''; const all = C.all('u'); const live = Object.entries(all).filter(([k, d]) => k.startsWith('s-') && d && Array.isArray(d.sessions)).flatMap(([, d]) => d.sessions).some(x => x.id === id); const tr = ((all.core || {}).trash || []).some(t => t.id === id); return `; account ${live ? 'log' : ''}${tr ? ' trash' : ''}${!live && !tr ? '-' : ''}`; }; fs.writeSync(1, `      ${id}: A ${at(A)} B ${at(B)}${inAcct()}; toasts A ${A.toasts.length} B ${B.toasts.length}; n ${A.E.kept.n} ${B.E.kept.n}\n`); }
      if (opt.stop && log.length >= Number(opt.stop)) break;
    }
    // The end: every tab thawed and shown in turn, every tab synced, with the event loop turning.
    for (const Q of [A, B]) if (Q.frozen) { clock.t += 25000; mark('the end: thawing ' + Q.name); if (DEAF) Q.heard.length = 0; Q.thaw(); if (Q.openGate) { Q.openGate(); Q.openGate = null; } mark('thawed; showing'); Q.vis('visible'); mark('shown'); await turns(60); mark('turned'); }
    const where = why => { if (!process.env.TRASHAT) return; const id = process.env.TRASHAT; const at = Q => { const t = Q.state().trash.find(x => x.id === id); return (t ? 'trash' : Q.state().sessions.some(x => x.id === id) ? 'log' : '-'); }; let acc = ''; if (C && MODE !== 'rows') { const all = C.all('u'); const live = Object.entries(all).filter(([k, d]) => k.startsWith('s-') && d && Array.isArray(d.sessions)).flatMap(([, d]) => d.sessions).some(x => x.id === id); const tr = ((all.core || {}).trash || []).some(t => t.id === id); acc = `; account ${live ? 'log' : ''}${tr ? ' trash' : ''}${!live && !tr ? '-' : ''}`; } fs.writeSync(1, `      end, ${why}: ${id}: A ${at(A)} B ${at(B)}${acc}; toasts A ${JSON.stringify(A.toasts.slice(-1))} B ${JSON.stringify(B.toasts.slice(-1))}; n ${A.E.kept.n} ${B.E.kept.n}\n`); };
    where('both tabs thawed and shown');
    if (process.env.WATCHEND) {
      // Turn by turn: where the record is, and what each tab did (the diagnostic copy's own lines), until nothing has changed for 300 turns.
      globalThis.RC54DBG = (m, c) => fs.writeSync(1, '        [' + (c === A.E.cloud || c === A.E.kept ? 'A' : c === B.E.cloud || c === B.E.kept ? 'B' : '?') + '] ' + m + '\n');
      const id = process.env.TRASHAT; const at = Q => { const t = Q.state().trash.find(x => x.id === id); return (t ? 'trash' : Q.state().sessions.some(x => x.id === id) ? 'log' : '-'); };
      const acc = () => { if (!C || MODE === 'rows') return ''; const all = C.all('u'); const live = Object.entries(all).filter(([k, d]) => k.startsWith('s-') && d && Array.isArray(d.sessions)).flatMap(([, d]) => d.sessions).some(x => x.id === id); const tr = ((all.core || {}).trash || []).some(t => t.id === id); return `${live ? 'log' : ''}${tr ? ' trash' : ''}${!live && !tr ? '-' : ''}`; };
      let last = '', quiet = 0;
      for (let i = 0; i < 3000 && quiet < 300; i++) { await turn(); const now = `A ${at(A)} B ${at(B)} account ${acc()} n ${A.E.kept.n} ${B.E.kept.n} writes ${C ? C.writes.length : 0}`; if (now !== last) { fs.writeSync(1, `      turn ${i}: ${now}\n`); last = now; quiet = 0; } else quiet++; if (i % 100 === 99) { clock.t += 1500; for (const Q of [A, B]) Q.fire(); } }
      globalThis.RC54DBG = null;
    }
    for (let i = 0; i < 6; i++) { clock.t += 61000; for (const Q of [A, B, ...(P ? [P] : [])]) { await turns(40); mark('the end: round ' + i + ' tick ' + Q.name); await until(Q, Q.tick()); mark('ticked'); where(`round ${i}, tab ${Q.name} ticked`); if (C) await until(Q, Q.sync()); await turns(40); where(`round ${i}, tab ${Q.name} synced`); } }
    mark('the end: checks');
    if (process.env.PINGPONG) {
      // Do the two tabs still write, with nothing done? What differs between the logs they hold?
      const n0 = [A.E.kept.n, B.E.kept.n]; await turns(20); const n1 = [A.E.kept.n, B.E.kept.n];
      const still = n1[0] !== n0[0] || n1[1] !== n0[1];
      const diffs = [];
      const SA = A.state(), SB = B.state();
      for (const k of new Set([...Object.keys(SA), ...Object.keys(SB)])) if (JSON.stringify(SA[k]) !== JSON.stringify(SB[k])) diffs.push(k + (A.E.canon(SA[k]) === A.E.canon(SB[k]) ? ' (same by canon)' : ' (DIFFERENT by canon)'));
      fs.writeSync(1, `PINGPONG seed ${seed}: writes with nothing done: ${still} (${n0} -> ${n1}); fields that differ between the tabs: ${JSON.stringify(diffs)}\n`);
      if (still && process.env.PINGPONG === 'show') {
        for (const k of ['trash', 'sessions']) { fs.writeSync(1, `  ${k} A: ${JSON.stringify(SA[k].map(x => x.id + (x.at ? '@' + x.at : '') + (x.clash ? ' clash' : '') + (x.date ? ' ' + x.date : '')))}\n  ${k} B: ${JSON.stringify(SB[k].map(x => x.id + (x.at ? '@' + x.at : '') + (x.clash ? ' clash' : '') + (x.date ? ' ' + x.date : '')))}\n`); }
        fs.writeSync(1, `  toasts A ${JSON.stringify(A.toasts.slice(-3))} B ${JSON.stringify(B.toasts.slice(-3))} (${A.toasts.length}, ${B.toasts.length} in all)\n  errors A ${JSON.stringify(A.errors().slice(-3))} B ${JSON.stringify(B.errors().slice(-3))}\n`);
      }
      if (still) { fs.writeSync(1, `   ${log.join(', ')}\n`); process.exit(7); }
    }
    const fails = [...early];
    if (lost()) fails.push(`a tab shows the line (A ${A.E.device.away} B ${B.E.device.away})`);
    const A2 = await phoneOf(dir, { name: 'A2', clock, seed: 1700 + seed, storage: G.ls }).start();
    const views = [[A, 'tab A'], [B, 'tab B'], [A2, 'the app opened again'], ...(P ? [[P, 'the other phone']] : [])];
    const acct = !C ? null : MODE === 'rows' ? await C.rows() : C.all('u');
    const acctSession = id => {
      if (!C) return undefined;
      if (MODE === 'rows') { const r = acct.find(x => x.kind === 'session' && x.id === id); if (!r) return null; const placed = r.gone_saw !== null && r.gone_saw === r.t && r.gone_saw_dev === r.dev ? (r.gone_good ? 'good' : 'trash') : 'log'; return placed === 'log' && r.body != null ? JSON.parse(r.body) : { gone: placed }; }
      const s = Object.entries(acct).filter(([k, d]) => k.startsWith('s-') && d && Array.isArray(d.sessions)).flatMap(([, d]) => d.sessions).find(x => x.id === id);
      if (s) return s;
      const t = ((acct.core || {}).trash || []).find(t => t.id === id && t.kind === 'session');
      return t ? { gone: 'trash' } : null;
    };
    for (const [id, v] of want) {
      for (const [Q, name] of views) {
        const S = Q.state(); const s = S.sessions.find(x => x.id === id); const inTrash = S.trash.some(t => t.id === id && t.kind === 'session');
        if (gone.has(id)) { if (s) fails.push(`${id}, deleted, is in the log in ${name}`); else if (!inTrash) fails.push(`${id}, deleted, is not in Recently Deleted in ${name}`); continue; }
        if (!s) fails.push(`${id} not in ${name}${inTrash ? ' (Recently Deleted)' : ''}`);
        else if (v != null && s.notes !== v) fails.push(`${id} note in ${name} is ${String(s.notes).slice(0, 14)}, typed last ${v}`);
        if (S.sessions.filter(x => x.id === id).length > 1) fails.push(`${id} twice in ${name}`);
      }
      const a = acctSession(id);
      if (a !== undefined) {
        if (gone.has(id)) { if (a && !a.gone) fails.push(`${id}, deleted, is live in the account`); }
        else if (!a || a.gone) fails.push(`${id} ${a ? 'deleted' : 'missing'} in the account`);
        else if (v != null && a.notes !== v) fails.push(`${id} note in the account is ${String(a.notes).slice(0, 14)}, typed last ${v}`);
      }
    }
    for (const w of Object.keys(ticked)) for (const [Q, name] of views) {
      const S = Q.state();
      const reps = [...S.sessions.filter(s => s.id === w || s.id.startsWith(w + '-')).flatMap(s => s.ex.flatMap(b => b.sets.map(x => x.r))), ...(S.draft && S.draft.id === w ? S.draft.ex.flatMap(b => b.sets.filter(x => x.done).map(x => x.r)) : [])];
      if (gone.has(w)) continue;
      for (const r of ticked[w]) { const k = reps.filter(x => x === r).length; if (k !== 1) fails.push(`workout ${w}: the set of ${r} reps, ticked, is ${k ? k + ' times' : 'not'} in its session or the open workout in ${name}`); }
      if (finished.has(w) && S.draft && S.draft.id === w) fails.push(`workout ${w}, finished, is open in ${name}`);
      if (open === w && !(S.draft && S.draft.id === w) && Q !== P) fails.push(`workout ${w}, not finished, is not open in ${name}`);
    }
    for (const [Q, name] of views) {
      if (Q.state().settings.userName !== userName) fails.push(`the setting in ${name} is ${Q.state().settings.userName}, set last ${userName}`);
      for (const [id, kg] of weighed) { const b = Q.state().bodyweights.find(x => x.id === id); if (!b) fails.push(`weigh-in ${id} not in ${name}`); else if (b.kg !== kg) fails.push(`weigh-in ${id} in ${name} is ${b.kg}, given ${kg}`); }
    }
    if (C && (A.E.cloud.status !== 'synced' || B.E.cloud.status !== 'synced')) fails.push(`status A ${A.E.cloud.status} (${A.E.cloud.err || ''}) B ${B.E.cloud.status} (${B.E.cloud.err || ''})`);
    if (fails.length) { bad++; console.log(`FAIL seed ${seed}: ${JSON.stringify(fails.slice(0, 5))}\n   ${log.join(', ')}\n   toasts A ${JSON.stringify(A.toasts.slice(-3))} B ${JSON.stringify(B.toasts.slice(-3))}`); }
    if (R && (seed - from) % 25 === 24) { await R.close(); R = await rowsDb(); }
  }
  console.log(`${count} walks from seed ${from} on ${src} (${MODE}, ${JSON.stringify({ STEPS, CAP, PACE, STEP_MS, TABS, WITH_P, FAST, DEAF, SERVED, LAT })}): ${bad ? bad + ' failed' : 'ALL PASS'}`);
  process.exit(bad ? 1 : 0);
})().catch(e => { console.log('crashed', e && e.stack || e); process.exit(2); });
