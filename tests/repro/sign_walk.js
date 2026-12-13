// RC57 sign walks: two tabs of one phone, one in front at a time (the other frozen, deaf with deaf=1), the lifter
// signing out (Sign Out, or Sign Out keeping a copy) and back in to the same account between corrections, new sessions,
// deletions and syncs, sometimes leaving a tab while its sign-out's request or its sign-in's first read is on its way
// (its answer then reaches it as it comes back, before what it missed: the 'answer' order). The sign-in modelled as
// the app meets it (signlib.js): the real cloudInit and takeAccount, the sign-out as account.ts makes it.
// Asked at the end, the phone signed in and every tab synced: every session logged and not deleted is in the account,
// both tabs and the app opened again; no deleted session is live anywhere; each note typed last while signed in is kept;
// the account holds the one routine it began with, and nothing is said of two devices.
//   node sign_walk.js <source dir|-> <docs|rows> <first seed> <count> [steps=30] [lat=60] [cap=4096] [deaf=1] [log=1] [noin=1]
// noin=1: the lifter never leaves a tab while its sign-in's first read is on its way (keeps RC57-1's known window out).
const path = require('path');
const fs = require('fs');
const L = require('./signlib');
const src0 = process.argv[2] && process.argv[2] !== '-' ? path.resolve(process.argv[2]) : path.join(__dirname, '..', '..');
const MODE = process.argv[3] || 'docs';
const from = Number(process.argv[4] || 1), count = Number(process.argv[5] || 10);
const opt = Object.fromEntries(process.argv.slice(6).map(a => a.split('=')));
const STEPS = Number(opt.steps || 30), LAT = Number(opt.lat ?? 60), CAP = Number(opt.cap || 4096), DEAF = opt.deaf === '1', LOG = opt.log === '1', NOIN = opt.noin === '1';
const INSTR = opt.instr === '1';
// instr=1: a copy whose saveMeta says each time the wait RC55-3 added (before RC56-1's fix) would have held the notes back
// and the narrowed one does not, and how the notes stored then stand against this tab's (their ep and account).
const PATCH = INSTR ? [['syncnotes.ts', `    const stored = notesStored();
    const theirs = rec(parseJson(stored || 'null'));
`, `    const stored = notesStored();
    const theirs = rec(parseJson(stored || 'null'));
    if (stored != null && stored !== notesSeen && !(theirs && epOf(theirs) === notesEp && (typeof theirs.acct === 'string' ? theirs.acct : null) === cloud.acct) && storedElsewhere() != null) {
      const g = globalThis as unknown as { RC57?: (m: string) => void };
      if (g.RC57) g.RC57('ep ' + (theirs ? (epOf(theirs) < notesEp ? 'earlier' : epOf(theirs) === notesEp ? 'same' : 'later') : 'none') + ', account ' + (theirs ? ((typeof theirs.acct === 'string' ? theirs.acct : null) === cloud.acct ? 'same' : 'other') : '-') + ', theirs ' + (theirs && typeof theirs.acct === 'string' ? 'named' : 'none') + ', mine ' + (cloud.acct ? 'named' : 'none'));
    }
`]] : [];
const skips = {};
globalThis.RC57 = m => { skips[m] = (skips[m] || 0) + 1; };
const dir = L.sourceOf(src0, CAP, PATCH);
const turn = L.turn, turns = L.turns;
const mark = m => { if (process.env.MARK) fs.writeSync(1, `    . ${m} at ${Date.now() % 100000}\n`); };
// WATCHDOG=1 (as tests/repro/paced_walk.js): work that queues microtasks without end (the page would hang) is stopped, with where it was queued from.
if (process.env.WATCHDOG) {
  const qm = globalThis.queueMicrotask; let cnt = 0;
  globalThis.queueMicrotask = f => { if (++cnt > 20000) { const e = new Error('microtasks without end'); fs.writeSync(1, 'WATCHDOG: ' + e.stack + '\n'); process.exit(3); } return qm(f); };
  const tick = () => { cnt = 0; setImmediate(tick); }; setImmediate(tick);
}
(async () => {
  let R = MODE === 'rows' ? await require(path.join(__dirname, '..', 'rowsdb')).rowsDb() : null;
  let bad = 0;
  for (let seed = from; seed < from + count; seed++) {
    const rnd = L.rng(seed * 7919 + 13); const pick = a => a[Math.floor(rnd() * a.length)];
    const C = L.accountOf(R ? { rows: { R, name: 'rc57sw' + seed } } : {});
    const clock = { t: Date.UTC(2026, 11, 8, 10) };
    const until = L.untilOf(clock, LAT);
    const G = L.tabGroup();
    const slow = async () => { for (let i = 0; i < LAT; i++) await turn(); };
    const A = L.wire(await L.phoneOf(dir, { name: 'A', clock, seed: 500 + seed, group: G }).start(S => { for (const [id, d] of [['s1', '2026-11-16'], ['s2', '2026-11-03'], ['s3', '2026-10-27'], ['s4', '2026-10-20']]) S.sessions.push(L.mkSession(id, d)); S.settings.onboarded = true; S.settings.userName = 'start'; }), C);
    clock.t += 2000; await A.tick();
    await until(A, L.signIn(A, 'u')); await until(A, A.sync()); await until(A, A.settle());
    if (MODE === 'rows') { if (!(await A.E.switchNow())) throw new Error('no switch'); await until(A, A.sync()); }
    const B = L.wire(await L.phoneOf(dir, { name: 'B', clock, seed: 900 + seed, group: G }).start(), C);
    B.show(); if (B.starting) await until(B, B.starting); await until(B, B.sync());
    for (const T of [A, B]) T.hook = LAT ? slow : null;
    const want = new Map([['s1', 'start'], ['s2', 'start'], ['s3', 'start'], ['s4', 'start']]);
    const gone = new Set(), unsure = new Set();
    const log = []; let n = 0; let front = A, back = B;
    const say = s => { log.push(s); if (LOG) fs.writeSync(1, `  [${seed}] ${s}\n`); if (process.env.TRACE) fs.writeSync(1, `      A ${JSON.stringify(L.ids(A))} ${A.E.cloud.on ? 'on' : 'off'} acct=${A.E.cloud.acct} ep=${A.E.notesEpNow() % 1e6} | B ${JSON.stringify(L.ids(B))} ${B.E.cloud.on ? 'on' : 'off'} acct=${B.E.cloud.acct} ep=${B.E.notesEpNow() % 1e6} | stored ${JSON.stringify((() => { const n = JSON.parse(G.ls.get(A.E.KEY + '.notes') || 'null') || {}; return [n.acct, (n.ep || 0) % 1e6, Object.keys(n.meta || {}).length]; })())} session=${L.sessionIn(G.ls)} | account ${JSON.stringify(L.acctIds(C))}\n`); };
    const signedIn = () => L.sessionIn(G.ls) != null;
    const pend = { A: null, B: null }; // a sign-out or sign-in on its way in that tab: { p, open, kind }
    let outPending = false;
    const heard = async () => { for (let i = 0; i < 12 && [A, B].some(Q => Q.heard.length && !Q.frozen); i++) await turn(); };
    /** The lifter goes to the other tab: this one hidden and frozen (at once, or once settled), the other thawed and shown. */
    const toOther = async fast => {
      const T = front, U = back;
      T.vis('hidden');
      if (!fast && !pend[T.name]) { await until(T, T.settle()); await turns(30); }
      T.freeze();
      clock.t += pick([3000, 8000, 30000, 90000]);
      const order = pick(['vis', 'events', 'answer']);
      if (DEAF) U.heard.length = 0;
      U.thaw();
      const P = pend[U.name];
      if (order === 'answer' && P) { P.open(); for (let i = 0; i < 30; i++) await null; }
      if (order === 'events') { await turn(); await turn(); }
      U.show();
      if (order !== 'answer' && P) { await turns(8); P.open(); }
      if (P) { await until(U, P.p); pend[U.name] = null; if (P.kind === 'out') outPending = false; }
      if (U.starting) { await until(U, U.starting); U.starting = null; }
      [front, back] = [U, T];
      say(`to ${U.name} (${order}${fast ? ', left at once' : ''}${P ? ', its ' + P.kind + ' answered' : ''})`);
    };
    for (let step = 0; step < STEPS; step++) {
      clock.t += 1000;
      const T = front;
      await heard();
      if (T.starting) { await until(T, T.starting); T.starting = null; }
      const op = pick(['note', 'note', 'note', 'add', 'add', 'del', 'sync', 'sync', 'wait', 'switch', 'switch', 'switch', 'out', 'out', 'in', 'in']);
      const live = T.state().sessions.map(s => s.id).filter(id => want.has(id));
      if (op === 'note') {
        if (!live.length) continue;
        const id = pick(live), v = 'n' + ++n + T.name;
        T.edit(S => { const s = S.sessions.find(x => x.id === id); if (s) s.notes = v; });
        want.set(id, v);
        // A note typed while a sign-out is on its way in the other tab, or while signed out, is a first link's to decide.
        if (outPending || !signedIn()) unsure.add(id); else unsure.delete(id);
        say(`${T.name} note ${id} ${v}`);
      } else if (op === 'add') {
        const id = 'x' + ++n + T.name;
        T.E.act(() => { const S = T.state(); T.E.setState(T.E.normalize({ ...S, sessions: [...S.sessions, L.mkSession(id, pick(['2026-12-01', '2026-12-08', '2026-11-20']), 'logged ' + 'n'.repeat(Math.floor(rnd() * 3000)))] })); });
        want.set(id, null); say(`${T.name} add ${id}`);
      } else if (op === 'del') {
        if (live.length < 2) continue;
        const id = pick(live);
        T.E.act(() => { const S = T.state(); const s = S.sessions.find(x => x.id === id); T.E.toTrash('session', s); S.sessions = S.sessions.filter(x => x.id !== id); }, { undo: true });
        want.delete(id); gone.add(id); say(`${T.name} del ${id}`);
      } else if (op === 'sync') {
        if (!T.E.cloud.on) continue;
        await until(T, T.tick()); await until(T, T.sync()); say(`${T.name} sync`);
      } else if (op === 'wait') {
        clock.t += 61000; await until(T, T.tick()); say('wait');
      } else if (op === 'switch') {
        await toOther(rnd() < 0.4);
      } else if (op === 'out') {
        if (!T.E.cloud.on || !signedIn() || pend[T.name]) continue;
        const remove = rnd() < 0.7, leave = rnd() < 0.5;
        let reached = false, open; const gate = new Promise(r => { open = r; });
        const p = L.signOut(T, remove, leave ? async () => { reached = true; await gate; } : null);
        if (leave) {
          for (let i = 0; i < 2000 && !reached; i++) { await turn(); if (i % 200 === 199) { clock.t += 1000; T.fire(); } }
          // Not held after all: it goes on when it gets there (from 2.91 it holds the account's lock while it waits, gate.ts).
          if (!reached) { open(); say(`${T.name} sign-out never reached its request`); continue; }
          pend[T.name] = { p, open, kind: 'out' }; outPending = true;
          say(`${T.name} sign out${remove ? '' : ' (keep)'}, left during its request`);
          await toOther(true);
        } else { await until(T, p); const removed = await p; say(`${T.name} sign out${removed ? '' : ' (keep)'}`); }
      } else if (op === 'in') {
        if (signedIn() || pend[T.name] || pend[front === A ? 'B' : 'A']) continue;
        const leave = !NOIN && rnd() < 0.5;
        let held = false, open; const gate = new Promise(r => { open = r; });
        if (leave) T.hook = async (kind, when) => { if (LAT) await slow(); if (!held && kind === 'list' && when === 'before') { held = true; T.hook = LAT ? slow : null; await gate; } };
        const p = L.signIn(T, 'u');
        if (leave) {
          for (let i = 0; i < 3000 && !held; i++) { await turn(); if (i % 200 === 199) { clock.t += 1000; T.fire(); } }
          if (!held) { open(); await until(T, p); T.starting = null; say(`${T.name} sign in (read never held)`); continue; }
          pend[T.name] = { p, open, kind: 'in' };
          say(`${T.name} sign in, left during its first read`);
          await toOther(true);
        } else { await until(T, p); T.starting = null; say(`${T.name} sign in`); }
      }
      await turns(LAT ? 60 : 20);
    }
    if (process.env.WATCHW) { const cnt = {}; globalThis.RC57W = (who, k, n) => { const key = who + ' ' + k.replace(A.E.KEY, ''); cnt[key] = (cnt[key] || 0) + 1; }; await turns(300); fs.writeSync(1, 'writes in 300 turns after the last step: ' + JSON.stringify(cnt) + ' | A ' + JSON.stringify(L.ids(A)) + ' ' + A.E.cloud.status + ' B ' + JSON.stringify(L.ids(B)) + ' ' + B.E.cloud.status + ' frozen ' + [A.frozen ? 'A' : '', B.frozen ? 'B' : ''].join('') + '\n'); globalThis.RC57W = null; }
    // The end: every tab thawed and shown in turn, its answers in; signed in if not; synced.
    for (const Q of [back, front]) {
      mark('end: ' + Q.name);
      if (Q.frozen) { clock.t += 25000; if (DEAF) Q.heard.length = 0; Q.thaw(); }
      const P = pend[Q.name]; if (P) { mark('pending ' + P.kind); P.open(); await until(Q, P.p); pend[Q.name] = null; }
      mark('show'); const cnt2 = {}; if (process.env.MARK) globalThis.RC57W = (who, k, n) => { const key = who + ' ' + k.replace(A.E.KEY, ''); cnt2[key] = (cnt2[key] || 0) + 1; }; Q.show(); await turns(60); globalThis.RC57W = null; mark('writes ' + JSON.stringify(cnt2)); if (process.env.MARK && Object.keys(cnt2).length > 1) { const snap = () => { const a = A.state(), b = B.state(); const d = []; for (const k of new Set([...Object.keys(a), ...Object.keys(b)])) { if (A.E.canon(a[k]) !== A.E.canon(b[k])) d.push(k + ' canon'); else if (JSON.stringify(a[k]) !== JSON.stringify(b[k])) d.push(k + ' order'); } return d; }; for (let k = 0; k < 3; k++) { await turn(); fs.writeSync(1, '      differ: ' + JSON.stringify(snap()) + '\n        routines A ' + JSON.stringify(A.state().routines.map(r => r.id + ':' + r.name)) + '\n        routines B ' + JSON.stringify(B.state().routines.map(r => r.id + ':' + r.name)) + ' active A ' + A.state().activeRoutineId + ' B ' + B.state().activeRoutineId + '\n        order A ' + A.state().sessions.map(x => x.id).join(',') + ' B ' + B.state().sessions.map(x => x.id).join(',') + ' trash A ' + A.state().trash.map(x => x.id).join(',') + ' B ' + B.state().trash.map(x => x.id).join(',') + '\n'); const sa = A.state().sessions, sb = B.state().sessions; for (const x of sa) { const y = sb.find(z => z.id === x.id); if (y && JSON.stringify(x) !== JSON.stringify(y)) fs.writeSync(1, '        ' + x.id + ' A ' + JSON.stringify(x).slice(0, 400) + '\n        ' + x.id + ' B ' + JSON.stringify(y).slice(0, 400) + '\n'); } } for (let k = 0; k < 0; k++) { await turn(); const v = T2 => JSON.stringify({ s: T2.state().sessions.map(x => x.id + ':' + String(x.notes).slice(0, 6) + '@' + x.date).sort(), t: T2.state().trash.map(x => x.id + (x.clash ? '*' : '') + '@' + (x.at || 0) % 1e6).sort(), n: T2.E.kept && T2.E.kept.n }); fs.writeSync(1, `      turn ${k}: A ${v(A)}\n              B ${v(B)}\n`); } } mark('shown; logBuf A ' + A.E.logBuf.length + ' B ' + B.E.logBuf.length + ' last B ' + JSON.stringify(B.E.logBuf.slice(-3).map(x => x.a + ': ' + String(x.m).slice(0, 80))) + ' last A ' + JSON.stringify(A.E.logBuf.slice(-3).map(x => x.a + ': ' + String(x.m).slice(0, 80))) + ' heard A ' + A.heard.length + ' B ' + B.heard.length + ' ls keys ' + G.ls.size + ' wal ' + String(G.ls.get(A.E.KEY + '.wal') || '').length); if (Q.starting) { await until(Q, Q.starting); Q.starting = null; }
    }
    mark('signed in? ' + signedIn());
    if (!signedIn()) { await until(front, L.signIn(front, 'u')); front.starting = null; say(`${front.name} sign in (the end)`); }
    for (const Q of [A, B]) { Q.show(); await turns(30); if (Q.starting) { await until(Q, Q.starting); Q.starting = null; } }
    for (let i = 0; i < 5; i++) { clock.t += 61000; for (const Q of [A, B]) { mark('round ' + i + ' ' + Q.name); await turns(40); await until(Q, Q.tick()); mark('ticked'); await until(Q, Q.sync()); } }
    mark('rounds done');
    const fails = [];
    const A2 = L.wire(await L.phoneOf(dir, { name: 'A2', clock, seed: 1700 + seed, storage: G.ls }).start(), C);
    A2.show(); if (A2.starting) await until(A2, A2.starting); await until(A2, A2.sync());
    const acct = MODE === 'rows' ? null : C.all('u');
    const rows = MODE === 'rows' ? await C.rows() : null;
    const acctSession = id => {
      if (rows) { const r = rows.find(x => x.kind === 'session' && x.id === id); if (!r) return null; const placed = r.gone_saw !== null && r.gone_saw === r.t && r.gone_saw_dev === r.dev ? 'gone' : 'log'; return placed === 'log' && r.body != null ? JSON.parse(r.body) : { gone: placed }; }
      const s = Object.entries(acct).filter(([k, d]) => k.startsWith('s-') && d && Array.isArray(d.sessions)).flatMap(([, d]) => d.sessions).find(x => x.id === id);
      return s || null;
    };
    for (const [id, v] of want) {
      for (const [Q, name] of [[A, 'tab A'], [B, 'tab B'], [A2, 'the app opened again']]) {
        const s = Q.state().sessions.find(x => x.id === id);
        if (!s) fails.push(`${id} not in ${name}`);
        else if (v != null && !unsure.has(id) && s.notes !== v) fails.push(`${id} note in ${name} is ${String(s.notes).slice(0, 12)}, typed last ${v}`);
      }
      const a = acctSession(id);
      if (!a || a.gone) fails.push(`${id} ${a ? 'deleted' : 'missing'} in the account`);
      else if (v != null && !unsure.has(id) && a.notes !== v) fails.push(`${id} note in the account is ${String(a.notes).slice(0, 12)}, typed last ${v}`);
    }
    for (const id of gone) {
      for (const [Q, name] of [[A, 'tab A'], [B, 'tab B'], [A2, 'the app opened again']]) if (Q.state().sessions.some(x => x.id === id)) fails.push(`${id}, deleted, is in the log in ${name}`);
      const a = acctSession(id); if (a && !a.gone) fails.push(`${id}, deleted, is live in the account`);
    }
    if (A.E.cloud.status !== 'synced' || B.E.cloud.status !== 'synced') fails.push(`status A ${A.E.cloud.status} B ${B.E.cloud.status}`);
    // RC58-2: the walk makes no routine, so the account holds the one it began with, and one phone never hears of two devices.
    const rn = rows ? rows.filter(r => r.kind === 'routine' && r.body != null && !(r.gone_saw !== null && r.gone_saw === r.t && r.gone_saw_dev === r.dev)).map(r => JSON.parse(r.body).name) : ((acct.core || {}).routines || []).map(r => r.name);
    if (rn.length !== 1) fails.push(`routines in the account: ${rn.length} (${rn.join(' | ').slice(0, 80)})`);
    const two = [...A.toasts, ...B.toasts].filter(t => /two devices/.test(t));
    if (two.length) fails.push(`said: ${two[0]}`);
    if (fails.length) { bad++; console.log(`FAIL seed ${seed}: ${JSON.stringify(fails.slice(0, 6))}${fails.length > 6 ? ' (+' + (fails.length - 6) + ')' : ''}\n   ${log.join(', ')}`); }
    else if (LOG) console.log(`ok seed ${seed}`);
    if (R && (seed - from) % 20 === 19) { await R.close(); R = await require(path.join(__dirname, '..', 'rowsdb')).rowsDb(); }
  }
  if (INSTR) console.log('narrowed-out waits (saveMeta writes where the wait before the fix held back):', JSON.stringify(skips));
  console.log(`${count} sign walks from seed ${from} on ${src0} (${MODE}, ${JSON.stringify({ STEPS, LAT, CAP, DEAF, NOIN })}): ${bad ? bad + ' failed' : 'ALL PASS'}`);
  process.exit(bad ? 1 : 0);
})().catch(e => { console.log('crashed', e && e.stack || e); process.exit(2); });
