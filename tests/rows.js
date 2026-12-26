// The account's rows, which hold the log, one row a record (the only way of saving since 2.96; tests/saving.js holds how an
// account comes onto them). Run in Node: phones made of the app's own modules (tests/sim.js) against the SQL
// of SUPABASE.md, Part 8, on PGlite (tests/rowsdb.js), through whole histories (tests/simlib.js).
//   1. The rows, case by case: what they hold after each thing a lifter does, on one phone and on two.
//   2. What the rows never do: ask anything of an account with no table, write when nothing changed.
//   3. The cost at three years of training.
//   4. Histories written from seeds, on two and on three phones, checked against the lifter's rules.
//   6. Once the rows decide (2.79): the cases of the design, each a history held to the strict rules, histories
//      from seeds on two phones, three, with the account switching midway and with two tabs of one phone, and a
//      copy of the rows' sync with one rule broken that must fail a case.
//   5. The histories are trusted because they find, on the source of 2.76, the losses the reviews of 2.76 and 2.77
//      found by hand (tests/sim-cases.json keeps the shortest history of each), and because a copy of the rows
//      module with one rule broken fails. The strict rules (simlib.js), which the rows must keep once they decide,
//      find on the source of 2.78 the workout's losses no document sync can decide, by script and from seeds.
//   ROWS_SEEDS=200 node tests/rows.js     more histories (default 40 with rows, 120 without)
//   9. The reviews' probes and histories: the histories reviews of the sync wrote by hand (sim-probes.js) and the
//      shortest failing ones their sweeps found (sim-histories.json), each held to the strict rules on the rows; those
//      with a phone on 2.78.2 also beside it, which stops and says to update.
//   ROWS_PART=mirror|cost|seeds|old|broken|decide|edges|tabs|walks|probes node tests/rows.js     one part alone (or several: decide,probes); none named, every
//      part, each a run of its own beside the others
//   10. The sweep a review runs, on request only (ROWS_PART=sweep): strict histories from seeds in one configuration
//      (SWEEP_CFG), each failure saved, shrunk if asked, and replayed. ROWS_CFG=<name> (prefix midst- for the lifter
//      acting inside a request), ROWS_FROM=<first seed>, ROWS_SEEDS=<how many>, ROWS_STEPS=<actions, 60>,
//      ROWS_WTS="del=18,restore=16" (each action's weight), ROWS_SRC=<dir> (the source tested), ROWS_OUT=<dir> (where
//      failures are saved, a temporary folder by default), ROWS_SHRINK=1 (each failure shrunk to its shortest),
//      ROWS_REPLAY=<file.json> (one saved history, its configuration its own) and ROWS_TRACE=s4,k2 (where each phone
//      and the account hold those records after each action of a replay).
//   ROWS_PART=mirror ROWS_CASE=workout node tests/rows.js         the cases whose name holds the text
//   ROWS_PART=decide ROWS_SRC=<dir> node tests/rows.js        the edges of the rows deciding on another source (src/app
//      under <dir>): the build before, to show a new case fails there
const fs = require('fs');
const os = require('os');
const path = require('path');
const { execFile } = require('child_process');
const { history, told, mkSession } = require('./simlib');
const { phoneOf, accountOf, sourceAt, tabGroup } = require('./sim');
const { rowsDb, LIST } = require('./rowsdb');
const ROOT = path.join(__dirname, '..');
const PART = process.env.ROWS_PART || '';
const part = name => !PART || PART.split(',').includes(name);
const fails = [];
const ok = (c, m, x) => { if (!c) fails.push(m); console.log((c ? 'ok   ' : 'FAIL ') + m + (c || x === undefined ? '' : ' ' + JSON.stringify(x).slice(0, 900))); return !!c; };
// The source of 2.76 (build r122), the last build before a session's move between documents was handled.
const OLD = '13f77cdf1d6c1d993b4a7edd9d35104dd65d69e5';
// The source of 2.78.2 (build r127), the last build on which the documents decide every account.
const DOCS_DECIDE = '4094416377777222f458ddd4524b55980232eb19';
// The level this build asks an account for (rowsnotes.ts LEVEL): a build below it stops and says to update.
const LEVEL = 4;
// The source of 2.95.9 (build r153), the build before 2.96: an account of it may still be in its documents, its rows copied beside them.
const LAST = 'b30f55c4b23d8f5197dc610dbe8836ced615b4d4';
/** A history whose account starts on the build before, still in its documents, and is moved to its rows by the action 'switch' (simlib.js o.from). */
const crossing = () => ({ switchable: true, from: sourceAt(LAST) });
/** A copy of this checkout's source with `from` replaced by `to` wherever a module of src/app/ holds it: the rows with one rule broken. A rule kept in two places is broken in both (`from` a list of pairs). */
function brokenCopy(name, from, to) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ironlog-broken-'));
  fs.cpSync(path.join(ROOT, 'src', 'app'), path.join(dir, 'src', 'app'), { recursive: true });
  const app = path.join(dir, 'src', 'app');
  const files = fs.readdirSync(app).filter(f => /\.ts$/.test(f));
  const text = new Map(files.map(f => [f, fs.readFileSync(path.join(app, f), 'utf8')]));
  for (const [a, b] of Array.isArray(from) ? from : [[from, to]]) {
    const holds = files.filter(f => text.get(f).includes(a));
    if (!holds.length) throw new Error(`no module holds the text the broken copy "${name}" replaces: ${a.slice(0, 50)}`);
    for (const f of holds) text.set(f, text.get(f).split(a).join(b));
  }
  for (const f of files) fs.writeFileSync(path.join(app, f), text.get(f));
  return dir;
}
/** A copy of the source at `dir` with each pattern of `pairs` replaced in the rows' modules (a build of another level). */
function copyWith(dir, pairs) {
  const to = fs.mkdtempSync(path.join(os.tmpdir(), 'ironlog-copy-'));
  fs.cpSync(path.join(dir, 'src', 'app'), path.join(to, 'src', 'app'), { recursive: true });
  const app = path.join(to, 'src', 'app');
  for (const f of fs.readdirSync(app).filter(x => /^rows\w*\.ts$/.test(x))) {
    let text = fs.readFileSync(path.join(app, f), 'utf8');
    for (const [a, b] of pairs) text = text.replace(a, b);
    fs.writeFileSync(path.join(app, f), text);
  }
  return to;
}
let accounts = 0;
const acct = () => 'a' + ++accounts;
const S6 = (p, op, more) => ({ p, op, ...more });
/* The rows deciding, case by case (design part 1, 3 to 4): each a history on an account switched to its rows from the
   start, held to the strict rules (simlib.js); each answers with what went wrong, nothing when right. */
const DECIDE = {
  // A delete sent, its answer lost after the account applied it, then put back by Undo: the phone's own write is known as its own, and the session stays.
  'a write whose answer was lost is this phone\'s own': [S6(0, 'drop', { kind: 'rows-push', when: 'after' }), S6(0, 'del', { id: 's2' }), S6(0, 'undo'), S6(1, 'note', { id: 's1', v: 'typed on B' }), S6(0, 'check')],
  // Two different workouts, each kept on the phone that started it, each saved whole when finished.
  'two different workouts each stay on their own phone': [S6(0, 'start', { id: 'k1', v: '2026-11-20' }), S6(1, 'start', { id: 'k2', v: '2026-11-20' }), S6(0, 'tick', { i: 0 }), S6(1, 'tick', { i: 1 }), S6(0, 'check'), S6(1, 'finish'), S6(0, 'tick', { i: 2 }), S6(0, 'check')],
  // One workout ticked on two phones with no signal, Finish tapped on both: one session with every set.
  'one workout finished on two phones keeps every set': [S6(0, 'start', { id: 'k1', v: '2026-11-20' }), S6(0, 'check'), S6(1, 'off'), S6(0, 'tick', { i: 0 }), S6(1, 'tick', { i: 1 }), S6(0, 'finish'), S6(1, 'finish'), S6(1, 'on'), S6(0, 'check')],
  // The saved session edited on one phone while the other, not caught up, ticks: both kept.
  'the saved session edited while the other phone ticks': [S6(0, 'start', { id: 'k1', v: '2026-11-20' }), S6(0, 'check'), S6(0, 'tick', { i: 0 }), S6(0, 'finish'), S6(1, 'off'), S6(1, 'tick', { i: 1 }), S6(0, 'note', { id: 'k1', v: 'typed after' }), S6(1, 'on'), S6(0, 'check')],
  // A date and a note changed alone on the phone behind join the session finished elsewhere.
  // A date and a note changed alone on the phone behind, which saw none of the sets, join the session finished elsewhere.
  'a date or a note changed on the phone behind joins the session': [S6(0, 'start', { id: 'k1', v: '2026-11-20' }), S6(1, 'check'), S6(1, 'off'), S6(0, 'tick', { i: 0 }), S6(0, 'finish'), S6(1, 'redate', { v: '2026-11-16' }), S6(1, 'wnote', { v: 'typed on B' }), S6(1, 'on'), S6(0, 'check')],
  // Deleted on A, edited on B (not caught up), restored on A: the restore only puts a copy back, and B's edit stands.
  'a copy only put back never beats an edit made elsewhere': { expect: { s1: 'edited on B' }, script: [S6(1, 'off'), S6(0, 'del', { id: 's1' }), S6(0, 'sync'), S6(1, 'note', { id: 's1', v: 'edited on B' }), S6(0, 'restore', { id: 's1' }), S6(1, 'on'), S6(0, 'check')] },
  // The other way round: B's edit reaches the account first, then A's restore, made offline, is read against it.
  'a put-back that meets an edit it had not seen keeps the edit': { expect: { s1: 'edited on B' }, script: [S6(1, 'off'), S6(0, 'del', { id: 's1' }), S6(0, 'sync'), S6(1, 'note', { id: 's1', v: 'edited on B' }), S6(1, 'on'), S6(1, 'sync'), S6(0, 'off'), S6(0, 'restore', { id: 's1' }), S6(0, 'on'), S6(0, 'check')] },
  // The edit reaches the account between A's read and A's write of its restore: A's write replaces it unseen, and the answer says so.
  'a put-back written over an edit it had not seen gives the edit back': { expect: { s1: 'edited on B' }, script: [S6(1, 'off'), S6(0, 'del', { id: 's1' }), S6(0, 'sync'), S6(1, 'note', { id: 's1', v: 'edited on B' }), S6(1, 'on'), S6(0, 'off'), S6(0, 'restore', { id: 's1' }), S6(0, 'on'), S6(0, 'squeeze', { q: 1, then: { op: 'sync' } }), S6(0, 'check')] },
  // A workout finished on A, which then starts another that follows nothing (a past day), while B still ticks the first: B's late set joins the session, and B closes it.
  'a workout finished elsewhere joins its session whatever opens next': [S6(1, 'start', { id: 'k1', v: '2026-11-16' }), S6(1, 'tick', { i: 2 }), S6(0, 'check'), S6(1, 'off'), S6(0, 'finish'), S6(0, 'start', { id: 'k2', v: '2026-11-03' }), S6(1, 'tick', { i: 0 }), S6(1, 'on'), S6(0, 'check')],
  /* Two different workouts, this phone's kept apart while the account holds the other's: Finish tapped here while this
     phone's sync is on its way never closes the other phone's workout (found by the histories with the lifter acting
     inside a request). */
  'a workout kept apart, finished while its sync is on its way, leaves the other phone\'s open': { open: { 0: 'k5', 1: 'k5' }, script: [S6(1, 'start', { id: 'k5', v: '2026-10-27' }), S6(1, 'tick', { i: 1 }), S6(0, 'start', { id: 'k6', v: '2026-11-20' }), S6(0, 'tick', { i: 3 }), S6(0, 'midst', { then: { op: 'finish' }, kind: '*', when: 'after' }), S6(0, 'check')] },
  /* The phone that finished a workout edits the saved session while the other, behind, ticks a set late: the late set
     and the edit both stand, whichever reaches the account first, and a date moved too (REV37-2). */
  'a set ticked late joins the session the other phone edited since': [S6(0, 'start', { id: 'k1', v: '2026-11-20' }), S6(0, 'check'), S6(0, 'tick', { i: 0 }), S6(0, 'check'), S6(1, 'off'), S6(1, 'tick', { i: 2 }), S6(0, 'finish'), S6(0, 'sync'), S6(1, 'on'), S6(1, 'sync'), S6(0, 'off'), S6(0, 'wait', { ms: 60000 }), S6(0, 'note', { id: 'k1', v: 'typed on A' }), S6(0, 'on'), S6(0, 'check')],
  'an edit of the saved session made before the late set reached the account stands': [S6(0, 'start', { id: 'k1', v: '2026-11-20' }), S6(0, 'check'), S6(0, 'tick', { i: 0 }), S6(0, 'check'), S6(1, 'off'), S6(1, 'tick', { i: 2 }), S6(0, 'finish'), S6(0, 'sync'), S6(0, 'off'), S6(0, 'note', { id: 'k1', v: 'typed on A' }), S6(0, 'wait', { ms: 60000 }), S6(1, 'on'), S6(1, 'sync'), S6(0, 'on'), S6(0, 'check')],
  'a date moved on the saved session while the other phone ticks late': [S6(1, 'start', { id: 'k2', v: '2026-11-20' }), S6(1, 'tick', { i: 3 }), S6(0, 'check'), S6(1, 'finish'), S6(0, 'tick', { i: 2 }), S6(1, 'move', { id: 'k2', v: '2026-11-16' }), S6(0, 'check')],
  /* A workout finished on A and its session deleted there, while B, offline, changed the workout's date: B reads its
     workout as finished, so it closes there and the next workout A started opens (found by the histories with the
     lifter acting inside a request, seed 35130 shrunk, on three phones; two are enough). */
  'a workout finished and its session deleted elsewhere closes on the phone behind': [S6(0, 'start', { id: 'k3', v: '2026-11-16' }), S6(0, 'tick', { i: 3 }), S6(0, 'check'), S6(1, 'off'), S6(0, 'finish'), S6(0, 'del', { id: 'k3' }), S6(1, 'redate', { v: '2026-10-17' }), S6(0, 'start', { id: 'k15', v: '2026-10-27' }), S6(1, 'on'), S6(1, 'check')],
  /* Undo of Delete for good on A after A took in B's restore of the same session: the session moved since the step, so
     it stays where B put it, in the log; Undo puts back only what its step did (found by the histories with the
     lifter acting inside a request, seed 36055 shrunk). */
  'Undo of Delete for good leaves a session restored elsewhere since in the log': [S6(1, 'del', { id: 's2' }), S6(1, 'check'), S6(0, 'forgood', { id: 's2' }), S6(0, 'start', { id: 'k5', v: '2026-10-27' }), S6(1, 'undo'), S6(0, 'wnote', { v: 'w12' }), S6(0, 'undo'), S6(0, 'check')],
  /* Two tabs of one phone and a second phone: a set ticked in each tab, the workout finished in one. The last tick is
     made in the moment before its tab hears of the finish, and the pull in the moment before the other tab hears of
     that tick (now), so each tab's sync reads what the other stored without its storage event. */
  'two tabs of one phone tick and finish one workout': { tabs: { 1: 0 }, dirs: 3, script: [S6(2, 'start', { id: 'k5', v: '2026-11-20' }), S6(0, 'sync'), S6(0, 'tick', { i: 3 }), S6(1, 'check'), S6(1, 'finish'), S6(2, 'tick', { i: 1 }), S6(0, 'tick', { i: 0, now: true }), S6(1, 'pull', { now: true }), S6(2, 'check')] }
};
/** Runs the cases of DECIDE on the source at `dir`: what failed, by case. */
async function decideCases(dir, R, only) {
  const out = [];
  for (const [name, c] of Object.entries(DECIDE)) {
    if (only && !only.includes(name)) continue;
    const o = Array.isArray(c) ? { script: c } : c;
    const n = o.dirs || 2;
    const r = await history({ dirs: Array(n).fill(dir), tabs: o.tabs, rows: R, name: acct(), strict: true, switched: true, script: o.script });
    for (const f of [...said(r)]) out.push(`${name}: ${f}`);
    // What a lifter expects of a record the rules above do not name: its note on every phone.
    // The workout open on each phone named, as the lifter sees it there.
    for (const [p, id] of Object.entries(o.open || {})) { const d = r.phones[+p].state().draft; if (!d || d.id !== id) out.push(`${name}: ${r.phones[+p].name} shows ${d ? 'workout ' + d.id : 'no workout'}, not ${id}`); }
    for (const [id, note] of Object.entries(o.expect || {})) for (const P of r.phones) { const x = P.state().sessions.find(q => q.id === id); if (!x || x.notes !== note) out.push(`${name}: ${id} on ${P.name} holds ${x ? JSON.stringify(x.notes) : 'nothing'}, not ${JSON.stringify(note)}`); }
  }
  return out;
}
const said = r => [...r.fails.map(f => f.rule + ': ' + f.said), ...r.errors];
/** What Settings says of the rows once a day's check found nothing wrong. */
const CLEAN = /^Saving by rows since .+, 0 differences$/;
const diag = P => (P.E.rowsDiag() || { line: '', findings: [] });
const pushesOf = (C, who, from = 0) => C.calls.slice(from).filter(c => c.who === who && c.name === 'push').flatMap(c => c.keys);

/* ---------- 1. the mirror, case by case: each answers with what went wrong, nothing when right ---------- */
/** The row a phone on 2.95.9 keeps about itself in the account: a row this build reads and never writes. */
const olderPhone = (R, name, t) => R.call(name, 'records', 'push', [[{ kind: 'device', id: 'dev-old', body: '{"build":"2.95.9"}', t, dev: 'dev-old', a: 0 }]]);
const CASES = {
  /* Everything a lifter does on two phones, with the rows compared with the log each time both have synced
     (simlib's rule `rows`), across a night so the daily check runs twice. */
  async 'the rows say what the log says after each thing a lifter does'(dir, R) {
    const S = (p, op, more) => ({ p, op, ...more });
    const r = await history({ dirs: [dir, dir], rows: R, name: acct(), strict: true, switched: true, script: [
      S(0, 'check'), S(0, 'note', { id: 's1', v: 'typed on A' }), S(0, 'check'),
      S(0, 'del', { id: 's2' }), S(0, 'check'), S(0, 'restore', { id: 's2' }), S(0, 'check'),
      S(1, 'del', { id: 's3' }), S(1, 'forgood', { id: 's3' }), S(1, 'check'),
      S(0, 'start', { id: 'k1', v: '2026-11-20' }), S(0, 'tick', { i: 0 }), S(1, 'check'), S(1, 'tick', { i: 1 }), S(0, 'check'), S(0, 'finish'), S(0, 'check'),
      S(1, 'note', { id: 's4', v: 'typed on B' }), S(1, 'move', { id: 's1', v: '2026-10-27' }), S(0, 'check'),
      S(0, 'bw', { id: 'w9', v: 81.5, d: '2026-11-20' }), S(0, 'cardio', { id: 'c1', v: 'easy' }), S(1, 'set', { v: 'V' }), S(0, 'add', { id: 'x1', v: '2025-12-30' }), S(1, 'check'),
      S(0, 'del', { id: 's4' }), S(0, 'check'), S(0, 'wait', { ms: 26 * 3600000 }),
      // The next day, with no signal: put back and deleted again. Recently deleted shows the new day, and so must the row.
      S(0, 'off'), S(0, 'restore', { id: 's4' }), S(0, 'del', { id: 's4' }), S(0, 'on'), S(0, 'check')
    ] });
    const out = said(r);
    for (const P of r.phones) {
      const d = diag(P);
      if (!CLEAN.test(d.line)) out.push(`${P.name} says "${d.line}" after two days with nothing wrong`);
      if (d.findings.length) out.push(`${P.name} recorded ${d.findings.length} findings: ${d.findings[0].why}`);
    }
    const rows = await r.C.rows();
    if (!rows.some(x => x.kind === 'meta' && x.id === 'layout' && /"decides":"rows"/.test(x.body) && x.body.includes('"level":' + LEVEL))) out.push('the account has no layout row that says its rows decide');
    for (const P of r.phones) if (!P.state().sessions.some(x => x.id === 'k1' && x.ex[0].sets.filter(q => q.done !== false).length === 2)) out.push(`${P.name} does not hold both phones' sets of the workout`);
    if (rows.some(x => x.kind === 'device')) out.push('a phone wrote a row about itself: nothing reads one since 2.96');
    return out;
  },
  /* A second phone reads the account, finds its log already there, and sends nothing. */
  async 'a second phone finds the log already in the rows and sends none of it again'(dir, R) {
    const r = await history({ dirs: [dir, dir], rows: R, name: acct(), script: [{ p: 0, op: 'check' }] });
    const out = said(r), sent = pushesOf(r.C, 'B');
    if (sent.length) out.push('phone B sent rows the account already held: ' + sent.slice(0, 4).join(', '));
    // A third phone, later, with a session in Recently deleted and one deleted for good in the account by then.
    for (const x of [{ p: 0, op: 'del', id: 's2' }, { p: 0, op: 'del', id: 's3' }, { p: 0, op: 'forgood', id: 's3' }, { p: 0, op: 'check' }]) await r.run(x);
    const from = r.C.calls.length;
    const C3 = await phoneOf(dir, { name: 'C', clock: r.clock, seed: 9 }).start(); C3.signIn(r.C); await C3.sync(); await C3.sync();
    const late = pushesOf(r.C, 'C', from);
    if (late.length) out.push('the third phone sent rows the account already held: ' + late.slice(0, 4).join(', '));
    if (!CLEAN.test(diag(C3).line)) out.push(`the third phone says "${diag(C3).line}"`);
    out.push(...said(r));
    return out;
  },
  /* A session added on A. B, which has not read it, saves a change of its own, and its pass reads A's new row, which its
     log does not hold: it takes it in, and never marks it deleted. */
  async "a session just added on one phone is taken in by the other, never marked deleted"(dir, R) {
    const r = await history({ dirs: [dir, dir], rows: R, name: acct(), script: [{ p: 0, op: 'check' }] });
    const [A, B] = r.phones, out = [];
    await r.run({ p: 0, op: 'add', id: 'x9', v: '2026-11-20' }); await A.flush();
    const from = r.C.calls.length;
    await r.run({ p: 1, op: 'note', id: 's4', v: 'typed on B' }); await B.flush();
    const sent = pushesOf(r.C, 'B', from), row = (await r.C.rows()).find(x => x.kind === 'session' && x.id === 'x9');
    if (!sent.includes('session/s4')) out.push("phone B did not send its own edit's row");
    if (sent.includes('session/x9')) out.push('phone B sent a row for the session it has not read yet');
    if (!row || row.body === null || row.gone_saw !== null) out.push('the new session\'s row is not as phone A wrote it');
    await r.check();
    out.push(...said(r));
    for (const P of r.phones) if (diag(P).findings.length) out.push(`${P.name} ends with "${diag(P).line}" and ${diag(P).findings.length} findings`);
    return out;
  },
  /* The same row, read by a pass that then stops before it compares: the lifter typed again while the rows were
     being read. The rows are in the notes all the same, and the next pass (a send of that second change) must still
     leave the other phone's new session alone (REV32-2). */
  async 'a row read by a pass that stopped early is still left alone by the next pass'(dir, R) {
    const r = await history({ dirs: [dir, dir], rows: R, name: acct(), script: [{ p: 0, op: 'check' }] });
    const [A, B] = r.phones, out = [];
    const x9 = async () => (await r.C.rows()).find(x => x.kind === 'session' && x.id === 'x9');
    await r.run({ p: 1, op: 'add', id: 'x9', v: '2025-12-30' }); await B.flush();
    let once = true;
    A.hook = async (kind, when) => { if (kind === 'rows-pull' && when === 'after' && once) { once = false; A.edit(S => { S.sessions.find(s => s.id === 's2').notes = 'typed while the rows were read'; }); } };
    await r.run({ p: 0, op: 'note', id: 's1', v: 'typed on A' });
    A.hook = null;
    if (once) return ['phone A read no rows'];
    r.clock.t += 1500; await A.tick(); await A.flush();
    let row = await x9();
    if (!row || row.body === null || row.gone_saw !== null) out.push('phone A marked the session it has not read yet as deleted');
    // The same by the workout's row: its write is refused as stale, the rows are read again, and that read brings another new session in.
    await r.check();
    for (const x of [{ p: 0, op: 'start', id: 'k1', v: '2026-11-20' }, { p: 0, op: 'check' }, { p: 1, op: 'tick', i: 0 }, { p: 1, op: 'add', id: 'x8', v: '2026-11-20' }]) await r.run(x);
    await B.flush();
    await r.run({ p: 0, op: 'tick', i: 1 }); await r.run({ p: 0, op: 'tick', i: 2 });
    row = (await r.C.rows()).find(x => x.kind === 'session' && x.id === 'x8');
    if (!row || row.body === null || row.gone_saw !== null) out.push('after the workout row\'s second try, phone A marked a session it has not read yet as deleted');
    await r.check();
    out.push(...said(r));
    for (const P of r.phones) if (diag(P).findings.length) out.push(`${P.name} recorded a difference: ${diag(P).findings[0].why}`);
    return out;
  },
  /* The account's layout asks for a build newer than this one (a level above this build's, or a layer it does not know):
     this build stops syncing, says to update, writes nothing more to the account, and keeps the lifter's changes. */
  async 'an account that asks for a newer build: the phone stops syncing and says to update'(dir, R) {
    const out = [];
    for (const want of [{ decides: 'docs', level: LEVEL + 1 }, { decides: 'cubes', level: 1 }]) {
      const name = acct(), r = await history({ dirs: [dir, dir], rows: R, name, outside: true, script: [{ p: 0, op: 'check' }] });
      const [A, B] = r.phones, tag = JSON.stringify(want) + ': ';
      const layout = JSON.parse((await r.C.rows()).find(x => x.kind === 'meta').body);
      await R.call(name, 'records', 'push', [[{ kind: 'meta', id: 'layout', body: JSON.stringify({ ...layout, ...want, gen: 2 }), t: r.clock.t + 1000, dev: 'dev-new', a: 0 }]]);
      const writes = r.C.writes.length, rows = JSON.stringify(await r.C.rows());
      await r.run({ p: 0, op: 'note', id: 's1', v: 'typed after the switch' });
      r.clock.t += 61000; await A.tick(); await A.sync(); await A.sync(); await B.sync(); await B.sync();
      for (const P of [A, B]) if (P.E.cloud.status !== 'offline' || P.E.cloud.err !== P.E.ROWS_UPDATE) out.push(`${tag}phone ${P.name} reads "${P.E.cloud.status}: ${P.E.cloud.err}", not that it must be updated`);
      const after = r.C.writes.length;
      await r.run({ p: 0, op: 'note', id: 's2', v: 'typed later' }); r.clock.t += 61000; await A.tick(); await A.sync();
      if (r.C.writes.length !== after) out.push(tag + 'a document was written after the phone said to update');
      if (JSON.stringify(await r.C.rows()) !== rows) out.push(tag + 'a row was written by a build the account asks more of');
      if (A.state().sessions.find(s => s.id === 's2').notes !== 'typed later') out.push(tag + 'the change made after the stop is not in the log on the phone');
      if (after !== writes) out.push(tag + `${after - writes} documents were written after the layout changed`);
      if (!/needs a newer version/.test(diag(A).line)) out.push(tag + `Settings says "${diag(A).line}"`);
      /* The app closed and opened again, three times, a change made each time: the phone knows from what it kept
         that it must not sync, and writes no document and takes none in (REV32-5). */
      let store = A.ls, last = A;
      for (let n = 1; n <= 3; n++) {
        last.E.cloudStop();
        const P = await phoneOf(dir, { name: 'A', clock: r.clock, storage: store, seed: 20 + n }).start(); P.signIn(r.C);
        const w = r.C.writes.length, reads = r.C.calls.length, docs = r.C.reads.length;
        P.edit(S => { S.sessions.find(s => s.id === 's2').notes = 'typed at open ' + n; }); r.clock.t += 3000; await P.tick(); await P.sync();
        if (r.C.writes.length !== w) out.push(tag + `app opened again (${n}): ${r.C.writes.length - w} documents written`);
        if (P.E.cloud.status !== 'offline' || P.E.cloud.err !== P.E.ROWS_UPDATE) out.push(tag + `app opened again (${n}): the phone reads "${P.E.cloud.status}: ${P.E.cloud.err}"`);
        if (r.C.calls.slice(reads).some(c => c.name !== 'pull')) out.push(tag + `app opened again (${n}): the phone wrote to the rows`);
        if (r.C.reads.length !== docs) out.push(tag + `app opened again (${n}): the phone read the account's documents ${r.C.reads.length - docs} times`);
        last = P; store = P.ls;
      }
      // The account goes back to a layout this build knows: the phone syncs again at the second try, and what was typed meanwhile goes out.
      await R.call(name, 'records', 'push', [[{ kind: 'meta', id: 'layout', body: JSON.stringify({ ...layout, gen: 3 }), t: r.clock.t + 5000, dev: 'dev-new', a: 0 }]]);
      r.clock.t += 61000; await last.tick(); await last.sync(); await last.settle(); await last.sync();
      if (last.E.cloud.status !== 'synced') out.push(tag + `with the layout back, the phone reads "${last.E.cloud.status}: ${last.E.cloud.err}"`);
      if (!JSON.stringify(await r.C.rows()).includes('typed at open 3')) out.push(tag + 'with the layout back, what was typed meanwhile did not reach the account');
    }
    {
      // A layout whose level cannot be read is read as more than this build knows, not as nothing asked.
      const name = acct(), r = await history({ dirs: [dir, dir], rows: R, name, outside: true, script: [{ p: 0, op: 'check' }] });
      const A = r.phones[0], layout = JSON.parse((await r.C.rows()).find(x => x.kind === 'meta').body);
      await R.call(name, 'records', 'push', [[{ kind: 'meta', id: 'layout', body: JSON.stringify({ ...layout, level: 'two' }), t: r.clock.t + 1000, dev: 'dev-new', a: 0 }]]);
      r.clock.t += 61000; await A.tick(); await A.sync(); await A.sync();
      if (A.E.cloud.err !== A.E.ROWS_UPDATE) out.push(`a layout whose level is not a number: the phone reads "${A.E.cloud.status}: ${A.E.cloud.err}"`);
    }
    return out;
  },
  /* The notes the phone keeps of the account's rows are wrong (here: a row of another phone gone from them): the
     daily check finds it by the account's one checksum, makes the notes again from the account, and says so. No row changes. */
  async 'notes that are not what the account holds are found by the daily check and made again'(dir, R) {
    const name = acct(), r = await history({ dirs: [dir, dir], rows: R, name, script: [{ p: 0, op: 'check' }] });
    const out = [], A = r.phones[0];
    // Phone A reads the rows again (it has a change to send), so its notes hold the row a phone on 2.95.9 keeps about itself.
    await olderPhone(R, name, r.clock.t); await r.run({ p: 0, op: 'note', id: 's1', v: 'typed' }); await A.sync();
    const N = A.rowNotes(), other = 'device/dev-old';
    if (!N.rows[other]) return ['phone A holds no note of the older phone\'s row'];
    delete N.rows[other];
    // The app closed and opened again on the changed notes, the next day: the same storage and database.
    A.E.cloudStop();
    for (const k of [...A.ls.keys()]) if (k.endsWith('.rows') || k.endsWith('.rownotes')) A.ls.set(k, JSON.stringify(N));
    const A2 = await phoneOf(dir, { name: 'A', clock: r.clock, storage: A.ls, seed: 7 }).start();
    const before = JSON.stringify((await r.C.rows()));
    r.clock.t += 26 * 3600000; A2.signIn(r.C); await A2.sync(); await A2.sync();
    const d = diag(A2);
    if (!d.findings.some(f => /notes were not what the account holds; they were made again/.test(f.why))) out.push('the daily check did not find the notes wrong: ' + d.line);
    if (JSON.stringify((await r.C.rows())) !== before) out.push('a row changed while the notes were made again');
    if (!A2.rowNotes().rows[other]) out.push('the notes made again do not hold the row that was missing');
    r.clock.t += 26 * 3600000; await A2.sync(); await A2.sync();
    if (!/^Saving by rows since .+, 1 difference$/.test(diag(A2).line)) out.push(`the day after, Settings says "${diag(A2).line}"`);
    return out;
  },
  /* Another phone writes a row at the very moment this phone writes its own, after this phone last read the rows.
     The phone's next read must start before that row, not after its own write: else its notes never hold it, and
     the next daily check finds the notes wrong. */
  async 'a row another phone wrote while this phone was writing is read at the next pass'(dir, R) {
    const name = acct(), r = await history({ dirs: [dir, dir], rows: R, name, outside: true, script: [{ p: 0, op: 'check' }] });
    const out = [], A = r.phones[0];
    let once = true;
    A.hook = async (kind, when) => {
      if (kind !== 'rows-push' || when !== 'before' || !once) return;
      once = false;
      await R.call(name, 'records', 'push', [[{ kind: 'device', id: 'dev-third', body: '{"build":"a third phone"}', t: r.clock.t, dev: 'dev-third', a: 0 }]]);
    };
    await r.run({ p: 0, op: 'note', id: 's1', v: 'typed' }); await A.flush();
    A.hook = null;
    if (once) return ['phone A wrote no row'];
    r.clock.t += 26 * 3600000; await A.sync(); await A.sync();
    if (!CLEAN.test(diag(A).line)) out.push(`the next day phone A says "${diag(A).line}"`);
    if (!A.rowNotes().rows['device/dev-third']) out.push("phone A's notes do not hold the third phone's row");
    return out;
  },
  /* Two tabs of one phone hold one set of notes. A tab that read them before the other tab recorded a difference
     must not write its own, older ones over that: it acts on the notes as stored. Here the second tab is a second
     page on the same storage, behind by a day. */
  async 'a second tab of the phone never writes its older notes over what the first recorded'(dir, R) {
    const name = acct(), r = await history({ dirs: [dir, dir], rows: R, name, outside: true, script: [{ p: 0, op: 'check' }] });
    const out = [], A = r.phones[0];
    const A2 = await phoneOf(dir, { name: 'A', clock: r.clock, storage: A.ls, seed: 8 }).start(); A2.signIn(r.C); await A2.sync();
    if (!CLEAN.test(diag(A2).line)) return [`the second tab starts with "${diag(A2).line}"`];
    // The first tab's check, the next day, finds the notes wrong (the case above: a row gone from them), and records the difference.
    await olderPhone(R, name, r.clock.t); await r.run({ p: 0, op: 'note', id: 's1', v: 'typed' }); await A.sync();
    const N = A.rowNotes();
    if (!N.rows['device/dev-old']) return ['phone A holds no note of the older phone\'s row'];
    delete N.rows['device/dev-old'];
    A.ls.set(A.E.KEY + '.rownotes', JSON.stringify(N));
    r.clock.t += 26 * 3600000; await A.sync(); await A.sync();
    if (!/, 1 difference$/.test(diag(A).line)) return [`the first tab did not record the difference: "${diag(A).line}"`];
    // The next day the second tab syncs and runs its daily check.
    r.clock.t += 26 * 3600000; await A2.sync(); await A2.sync();
    const kept = A2.rowNotes();
    if (!/, 1 difference$/.test(diag(A2).line)) out.push(`the second tab says "${diag(A2).line}"`);
    if (kept.chk.diffs !== 1 || kept.find.length !== 1) out.push(`the notes on the phone hold ${kept.chk.diffs} differences and ${kept.find.length} findings after the second tab's pass`);
    return out;
  },
  /* What the review's own broken copies showed unchecked (REV32): a mark that names another device's copy of the same
     millisecond deletes nothing; a write the app makes on its own, with the record's time unmoved, reaches the row;
     an account whose rows were lost and begun again is filled again; the profile photo has its row. */
  async 'a mark of another copy, the app\'s own write, an account begun again, and the photo'(dir, R) {
    const name = acct(), r = await history({ dirs: [dir, dir], rows: R, name, outside: true, script: [{ p: 0, op: 'check' }] });
    const out = [], A = r.phones[0];
    // The row of s1 as another phone wrote it in the same millisecond, with a mark that names this phone's copy of that millisecond, not the one kept: in the log.
    const s1 = (await r.C.rows()).find(x => x.kind === 'session' && x.id === 's1');
    await R.call(name, 'records', 'push', [[{ kind: 'session', id: 's1', body: s1.body, t: s1.t, dev: 'dev-b', a: 0, gone_saw: s1.t, gone_saw_dev: 'dev-a', gone_t: s1.t + 10, gone_dev: 'dev-a', gone_day: '2026-11-22' }]]);
    await r.run({ p: 0, op: 'note', id: 's2', v: 'typed on A' }); await r.check();
    out.push(...said(r));
    if (r.phones.some(P => diag(P).findings.length)) out.push('a mark that names another device\'s copy was read as deleting the copy kept: ' + r.phones.map(P => diag(P).line).join(' | '));
    // The app's own write: the note changed with the record's time unmoved (act's `app`), to a text before the old one by bytes.
    const t0 = (await r.C.rows()).find(x => x.id === 's3').t;
    A.E.act(() => { A.state().sessions.find(s => s.id === 's3').notes = 'app wrote'; }, { app: true });
    r.clock.t += 1500; await A.tick(); await r.check();
    const s3 = (await r.C.rows()).find(x => x.kind === 'session' && x.id === 's3');
    if (JSON.parse(s3.body).notes !== 'app wrote' || s3.t !== t0 || s3.a !== 1) out.push(`the app's own write: the row holds "${JSON.parse(s3.body).notes}" at time ${s3.t === t0 ? 'unmoved' : 'moved'}, written ${s3.a} times by the app`);
    out.push(...said(r));
    // The profile photo: a row of its own, its copy the photo, written once.
    const photo = 'data:image/jpeg;base64,' + Buffer.from('a small picture '.repeat(40)).toString('base64');
    A.ls.set(A.E.KEY + '.photo', photo); A.ls.set(A.E.KEY + '.photoSync', JSON.stringify({ uid: 'u', et: r.clock.t, up: true }));
    await A.E.cq(A.E.photoFlush); await A.settle(); r.clock.t += 5000; await A.sync(); await A.sync();
    const ph = (await r.C.rows()).find(x => x.kind === 'photo');
    if (!ph || JSON.parse(ph.body) !== photo) out.push('the photo has no row holding it' + (A.E.photoPending() ? ' (the photo was never sent as a document)' : ''));
    const from = r.C.calls.length; r.clock.t += 5000; await A.sync();
    if (pushesOf(r.C, 'A', from).length) out.push('the photo\'s row was written again with nothing changed');
    // The account's rows lost and begun again (a restore from a copy made before them): the phone reads that its number is past the account's, and fills the rows again.
    await R.admin(`delete from public.records where user_id = $1`, [R.uuidOf(name)]);
    r.versions.clear();
    await r.run({ p: 0, op: 'note', id: 's2', v: 'typed after the rows were lost' }); await r.check();
    out.push(...said(r));
    if (!(await r.C.rows()).some(x => x.kind === 'meta' && x.id === 'layout')) out.push('the account begun again has no layout row');
    return out;
  },
  /* "Sign out", then signed in again: the phone reads the list, finds its log there, and nothing in the account changes. */
  async '"Sign out" then signed in again changes nothing in the account'(dir, R) {
    const r = await history({ dirs: [dir, dir], rows: R, name: acct(), script: [{ p: 0, op: 'note', id: 's1', v: 'typed' }, { p: 0, op: 'check' }] });
    const out = [], A = r.phones[0];
    // The phone's own device row aside: it says how the phone's checks stand, which "Sign out" forgets.
    const kept = async () => JSON.stringify((await r.C.rows()));
    const rows = await kept(), docs = JSON.stringify(r.C.all('u')), from = r.C.calls.length;
    A.E.cloudStop(true);
    if (A.rowNotes()) out.push('the rows\' notes are still on the phone after "Sign out"');
    r.clock.t += 5000; A.signIn(r.C); await A.sync(); await A.sync();
    if ((await kept()) !== rows) out.push('a row changed');
    if (JSON.stringify(r.C.all('u')) !== docs) out.push('a document changed');
    const sent = pushesOf(r.C, 'A', from);
    if (sent.length) out.push('the phone sent rows: ' + sent.slice(0, 4).join(', '));
    if (!r.C.calls.slice(from).some(c => c.who === 'A' && c.name === 'pull')) out.push('the phone did not read the account');
    await r.check(); out.push(...said(r));
    return out;
  },
  /* A build writes an account's first layout at its own level, as it raises any layout below it (raiseLevel): a phone
     on a build that would drop what this one keeps as records stops before it writes the account. */
  async 'the first layout says the level of the build that writes it'(dir, R) {
    const lv7 = copyWith(dir, [[/(export )?const LEVEL = \d+;/, 'export const LEVEL = 7;']]);
    try {
      const name = acct(), r = await history({ dirs: [lv7, lv7], rows: R, name, script: [{ p: 0, op: 'check' }] });
      const L = JSON.parse(((await r.C.rows()).find(x => x.kind === 'meta' && x.id === 'layout') || { body: 'null' }).body);
      return L && L.level === 7 && L.decides === 'rows' && L.gen === 1 ? [] : [`the first layout a build of level 7 writes is ${JSON.stringify(L)}`];
    } finally { fs.rmSync(lv7, { recursive: true, force: true }); }
  },
  /* A request that gets no answer, before the account applied it or after: the rows end right all the same, and the rows are not switched off. */
  async 'a write or a read of the rows that gets no answer is made again at the next sync'(dir, R) {
    const out = [];
    for (const [kind, when] of [['rows-push', 'before'], ['rows-push', 'after'], ['rows-pull', 'before'], ['rows-pull', 'after']]) {
      const r = await history({ dirs: [dir, dir], rows: R, name: acct(), script: [{ p: 0, op: 'check' }, { p: 0, op: 'drop', kind, when }, { p: 0, op: 'note', id: 's1', v: 'typed' }, { p: 0, op: 'del', id: 's2' }, { p: 0, op: 'check' }] });
      out.push(...said(r).map(x => `${kind} dropped ${when}: ${x}`));
      if (/off/.test(diag(r.phones[0]).line)) out.push(`${kind} dropped ${when}: the rows are off: ${diag(r.phones[0]).line}`);
    }
    return out;
  }
};

/* ---------- the edges of the rows deciding (REV36): each answers with what went wrong, nothing when right ---------- */

const DAY = 24 * 3600000;
/** Every phone of `r` (or those of `who`) opened and synced `n` times, a minute apart. */
const rounds = async (r, n = 3, who = r.phones) => { for (let i = 0; i < n; i++) { r.clock.t += 61000; for (const P of who) { await P.tick(); await P.sync(); } } };
/** Where phone P holds record `id`: the log, Recently deleted, the open workout or nowhere. */
const whereIs = (P, id) => { const S = P.state(); return S.sessions.some(x => x.id === id) ? 'log' : S.trash.some(t => t.id === id) ? 'trash' : S.draft && S.draft.id === id ? 'open' : 'nowhere'; };
const noteOf = (P, id) => { const x = P.state().sessions.find(q => q.id === id); return x ? x.notes : null; };
const layoutIn = async r => { const L = (await r.C.rows()).find(x => x.kind === 'meta' && x.id === 'layout'); return L ? JSON.parse(L.body) : null; };
const repsOf = (P, id) => { const x = P.state().sessions.find(q => q.id === id); return x ? x.ex[0].sets.map(q => q.r) : null; };
/** Each phone of `r` that holds `id` otherwise than `want` (a place and, in the log, a note), as failures. */
const holds = (r, id, want, note) => r.phones.flatMap(P => (whereIs(P, id) !== want || (note !== undefined && noteOf(P, id) !== note) ? [`${id} on ${P.name} is ${whereIs(P, id)}${noteOf(P, id) !== null ? ' (' + JSON.stringify(noteOf(P, id)) + ')' : ''}, not ${want}${note !== undefined ? ' (' + JSON.stringify(note) + ')' : ''}`] : []));
const toldOf = (r, re) => r.phones.flatMap(P => P.toasts.filter(t => re.test(t)).map(t => `${P.name} was told "${t}"`));
const EDGE = {
  /* A phone still on the documents moves a session across the 15th, or deletes it, just before the switch, its rows
     not yet written: the look reads each record from every document at once and sends it once, in either order the
     account lists its documents. */
  async 'what a phone still on the documents moved or deleted just before the switch crosses once'(dir, R) {
    const out = [];
    for (const what of ['move', 'del'])
      for (const reversed of [false, true]) {
        const r = await history({ dirs: [dir, dir], rows: R, name: acct(), strict: true, ...crossing(), script: [S6(0, 'check')] });
        const [A, B] = r.phones;
        if (reversed) for (const P of r.phones) { const col = P.E.cloud.db.collection; P.E.cloud.db.collection = q => ({ async get() { const x = await col(q).get(); return { docs: [...x.docs].reverse() }; } }); }
        B.drop = { kind: 'rows-push', when: 'before', n: 5 };
        await r.run(what === 'move' ? S6(1, 'move', { id: 's3', v: '2026-11-16' }) : S6(1, 'del', { id: 's3' }));
        B.drop = null; B.off = true;
        const sw = await A.switch();
        B.off = false;
        const tag = `${what}${reversed ? ', listed the other way' : ''}: `;
        if (!sw) { out.push(tag + 'the account did not switch'); continue; }
        await r.run(S6(0, 'note', { id: 's1', v: 'typed on A after the switch' }));
        await r.check();
        out.push(...[...said(r), ...holds(r, 's1', 'log', 'typed on A after the switch'), ...holds(r, 's3', what === 'move' ? 'log' : 'trash'), ...r.phones.filter(P => P.E.cloud.status !== 'synced').map(P => `${P.name} is ${P.E.cloud.status}: ${P.errors().slice(-1)}`)].map(x => tag + x));
      }
    return out;
  },
  // One workout open on two phones, a set ticked on B just before A switches, B's document written and its row not: the look crosses the workout's document too.
  async 'a set ticked on the other phone just before the switch, its row not written, is kept'(dir, R) {
    const r = await history({ dirs: [dir, dir], rows: R, name: acct(), strict: true, ...crossing(), script: [S6(0, 'check')] });
    const [A, B] = r.phones;
    await r.run(S6(0, 'start', { id: 'k1', v: '2026-11-20' })); await r.run(S6(0, 'tick', { i: 0 })); await r.run(S6(0, 'check'));
    B.drop = { kind: 'rows-push', when: 'before', n: 5 };
    await r.run(S6(1, 'tick', { i: 1 }));
    B.drop = null; B.off = true;
    const sw = await A.switch();
    B.off = false;
    if (!sw) return ['the account did not switch'];
    await rounds(r);
    await r.run(S6(0, 'finish'));
    await r.check();
    return [...said(r), ...r.phones.flatMap(P => (JSON.stringify(repsOf(P, 'k1')) === '[11,12]' ? [] : [`k1 on ${P.name} holds reps ${JSON.stringify(repsOf(P, 'k1'))}, not [11,12]`]))];
  },
  // A phone with a routine and a lift built on it, nothing logged yet, signs in to an account whose rows decide: both are kept beside the account's log.
  async 'a first sign-in keeps a routine and a lift built on the phone'(dir, R) {
    const r = await history({ dirs: [dir], rows: R, name: acct(), strict: true, switched: true, script: [S6(0, 'check')] });
    const [A] = r.phones;
    const C = await phoneOf(dir, { name: 'C', clock: r.clock, seed: 777 }).start(St => {
      St.exercises.push({ id: 'myLift', name: 'My own lift', primary: 'chest', secondary: [], equip: 'machine', bw: false, rare: false, perSide: false, note: '', custom: true, archived: false, inc: null, plates: null });
      St.routines.push({ id: 'myRoutine', name: 'My own routine', schedule: 'cycle', days: [{ id: 'd1', name: 'Day A', rest: false, items: [{ uid: 'i1', exId: 'myLift', sets: 3, repMin: 8, repMax: 12, rir: 1, rest: 120, inc: 2.5, ss: null }] }] });
    });
    C.signIn(r.C); await C.sync();
    await rounds(r, 3, [A, C]);
    return [A, C].flatMap(P => [...(P.state().routines.some(x => x.id === 'myRoutine') ? [] : [`${P.name} holds no routine built on C`]), ...(P.state().exercises.some(x => x.id === 'myLift') ? [] : [`${P.name} holds no lift built on C`]), ...(P.state().sessions.length >= 4 ? [] : [`${P.name} lost the account's sessions`])]);
  },
  /* Demo data on a phone that signs in to an account whose rows decide never goes into the account: with nothing of
     the lifter's beside it, the account's log is taken as it is; with a weigh-in of the lifter's, that is joined alone. */
  async 'a first sign-in puts no demo data into the account'(dir, R) {
    const out = [];
    for (const own of [false, true]) {
      const r = await history({ dirs: [dir], rows: R, name: acct(), strict: true, switched: true, script: [S6(0, 'check')] });
      const [A] = r.phones;
      const C = await phoneOf(dir, { name: 'C', clock: r.clock, seed: 778 }).start(St => {
        St.sessions.push({ id: 'demo1', date: '2026-11-10', dayIdx: 0, dayName: 'Demo day', notes: 'demo', demo: true, ex: [{ exId: 'bench', sets: [{ w: 100, r: 5, rir: 1 }] }] });
        St.bodyweights.push({ id: 'demoW', date: '2026-11-10', kg: 99, demo: true });
        if (own) St.bodyweights.push({ id: 'ownW', date: '2026-11-12', kg: 81, demo: false });
      });
      C.signIn(r.C); await C.sync();
      await rounds(r, 3, [A, C]);
      const tag = own ? 'with a weigh-in of the lifter\'s: ' : 'demo data alone: ';
      const rows = (await r.C.rows()).filter(x => /^demo/.test(x.id) && x.body);
      out.push(...rows.map(x => `${tag}the account holds ${x.kind}/${x.id}`));
      if (own) out.push(...[A, C].flatMap(P => (P.state().bodyweights.some(x => x.id === 'ownW') ? [] : [`${tag}${P.name} holds no weigh-in of the lifter's`])));
      else out.push(...[A, C].flatMap(P => (P.state().routines.length === 1 ? [] : [`${tag}${P.name} holds ${P.state().routines.length} routines`])));
    }
    return out;
  },
  /* Two different workouts; B keeps its own, finishes it and starts another before its next sync: the new one is held
     too, and A's workout and its ticked sets stay. */
  async 'a workout kept on its own phone, then the next one, never takes the other phone\'s'(dir, R) {
    const r = await history({ dirs: [dir, dir], rows: R, name: acct(), strict: true, switched: true, script: [S6(0, 'check')] });
    const [A, B] = r.phones;
    B.off = true;
    await r.run(S6(0, 'start', { id: 'k1', v: '2026-11-20' })); await r.run(S6(0, 'tick', { i: 0 })); await r.run(S6(0, 'tick', { i: 1 }));
    await A.sync();
    await r.run(S6(1, 'start', { id: 'k2', v: '2026-11-20' })); await r.run(S6(1, 'tick', { i: 0 }));
    B.off = false; r.clock.t += 5000; await B.tick(); await B.sync();
    B.off = true;
    await r.run(S6(1, 'finish'));
    r.clock.t += 3600000;
    await r.run(S6(1, 'start', { id: 'k3', v: '2026-11-20' })); await r.run(S6(1, 'tick', { i: 3 }));
    B.off = false; r.clock.t += 5000; await B.tick(); await B.sync();
    await rounds(r);
    const out = [...said(r)];
    if (!A.state().draft || A.state().draft.id !== 'k1') out.push(`A's open workout is ${A.state().draft ? A.state().draft.id : 'none'}, not k1`);
    if (!B.state().draft || B.state().draft.id !== 'k3') out.push(`B's open workout is ${B.state().draft ? B.state().draft.id : 'none'}, not k3`);
    out.push(...holds(r, 'k2', 'log'));
    return out;
  },
  // A phone that edited a session while it had not yet learnt of the switch keeps its edit's time: the later edit wins on every phone.
  async 'a later edit made before a phone crossed beats an earlier one'(dir, R) {
    const r = await history({ dirs: [dir, dir], rows: R, name: acct(), strict: true, ...crossing(), script: [S6(0, 'note', { id: 's1', v: 'first' }), S6(0, 'check')] });
    const [A, B] = r.phones;
    B.off = true;
    if (!(await A.switch())) return ['the account did not switch'];
    await A.sync();
    A.off = true;
    await r.run(S6(0, 'note', { id: 's1', v: 'A, the earlier edit' }));
    await r.run(S6(1, 'note', { id: 's1', v: 'B, the later edit' }));
    B.off = false; r.clock.t += 5000; await B.tick(); await B.sync();
    A.off = false; r.clock.t += 5000; await A.tick(); await A.sync();
    await rounds(r);
    return holds(r, 's1', 'log', 'B, the later edit');
  },
  // An edit made before a phone crossed, of a session another phone then deleted for good, is kept and reaches the account once.
  async 'an edit kept against Delete for good reaches the account once'(dir, R) {
    const r = await history({ dirs: [dir, dir], rows: R, name: acct(), strict: true, ...crossing(), script: [S6(0, 'note', { id: 's1', v: 'first' }), S6(0, 'check')] });
    const [A, B] = r.phones;
    B.off = true;
    await r.run(S6(1, 'note', { id: 's1', v: 'typed on B with no signal' }));
    if (!(await A.switch())) return ['the account did not switch'];
    await A.sync();
    await r.run(S6(0, 'del', { id: 's1' })); await r.run(S6(0, 'forgood', { id: 's1' }));
    await rounds(r, 2, [A]);
    B.off = false; r.clock.t += 5000; await B.tick(); await B.sync();
    await rounds(r, 2);
    const p0 = r.C.calls.length;
    await rounds(r, 2);
    const again = r.C.calls.slice(p0).filter(c => c.name === 'push' && c.keys.includes('session/s1')).length;
    return [...holds(r, 's1', 'log', 'typed on B with no signal'), ...(again ? [`s1 still sent ${again} times after it was saved`] : []), ...r.phones.filter(P => P.E.hasUnsent()).map(P => `${P.name} still has something unsent`)];
  },
  // A delete made before a phone crossed, of a session another phone edited since: the edit is kept, the recoverable mistake.
  async 'an edit made elsewhere beats a delete made before a phone crossed'(dir, R) {
    const r = await history({ dirs: [dir, dir], rows: R, name: acct(), strict: true, ...crossing(), script: [S6(0, 'check')] });
    const [A, B] = r.phones;
    B.off = true;
    if (!(await A.switch())) return ['the account did not switch'];
    await A.sync();
    await r.run(S6(0, 'note', { id: 's1', v: 'edited on A' }));
    await rounds(r, 2, [A]);
    await r.run(S6(1, 'del', { id: 's1' }));
    B.off = false; r.clock.t += 5000; await B.tick(); await B.sync();
    await rounds(r);
    return holds(r, 's1', 'log', 'edited on A');
  },
  // A delete written over an edit it had not seen (the edit reaching the account between the phone's read and its write): the edit is kept.
  async 'a delete written over an edit it had not seen keeps the edit'(dir, R) {
    const out = [];
    for (const forgood of [false, true]) {
      const r = await history({ dirs: [dir, dir], rows: R, name: acct(), strict: true, switched: true, script: [S6(0, 'off'), S6(1, 'off'), S6(0, 'del', { id: 's1' }), ...(forgood ? [S6(0, 'forgood', { id: 's1' })] : []), S6(1, 'note', { id: 's1', v: 'edited on B' }), S6(0, 'on'), S6(1, 'on'), S6(0, 'squeeze', { q: 1, then: { op: 'sync' } }), S6(0, 'check')] });
      out.push(...holds(r, 's1', 'log', 'edited on B').map(x => (forgood ? 'deleted for good: ' : 'deleted: ') + x));
    }
    return out;
  },
  // One workout open on two phones and discarded on one: something only typed on the other, or nothing done there, never brings it back.
  async 'a discarded workout never comes back as a session'(dir, R) {
    const out = [];
    for (const first of [0, 1]) {
      const r = await history({ dirs: [dir, dir], rows: R, name: acct(), strict: true, switched: true, script: [S6(0, 'check')] });
      const [A, B] = r.phones;
      await r.run(S6(0, 'start', { id: 'k1', v: '2026-11-20' }));
      for (const i of [0, 1, 2]) await r.run(S6(0, 'tick', { i }));
      await r.run(S6(0, 'check'));
      A.off = true; B.off = true;
      await r.run(S6(0, 'discard'));
      await r.run(S6(1, 'wnote', { v: 'a note typed on B' }));
      const P1 = first ? B : A, P2 = first ? A : B;
      P1.off = false; r.clock.t += 5000; await P1.tick(); await P1.sync();
      P2.off = false; r.clock.t += 5000; await P2.tick(); await P2.sync();
      await rounds(r);
      out.push(...holds(r, 'k1', 'nowhere').map(x => `${P1.name} synced first: ${x}`));
    }
    {
      const r = await history({ dirs: [dir, dir], rows: R, name: acct(), strict: true, ...crossing(), script: [S6(0, 'check')] });
      const [A, B] = r.phones;
      await r.run(S6(0, 'start', { id: 'k1', v: '2026-11-20' })); await r.run(S6(0, 'tick', { i: 0 })); await r.run(S6(0, 'tick', { i: 1 })); await r.run(S6(0, 'check'));
      B.off = true;
      if (!(await A.switch())) return [...out, 'the account did not switch'];
      await r.run(S6(1, 'discard'));
      B.off = false; r.clock.t += 5000; await B.tick(); await B.sync();
      await rounds(r);
      out.push(...holds(r, 'k1', 'nowhere').map(x => `discarded before B crossed: ${x}`));
    }
    return out;
  },
  // A note typed on A and saved, then B's own later note kept over it, the clash said: Undo on B goes back to A's note, not past it.
  async 'Undo after a clash goes back to the other phone\'s copy'(dir, R) {
    const r = await history({ dirs: [dir, dir], rows: R, name: acct(), strict: false, switched: true, script: [S6(0, 'check')] });
    const [A, B] = r.phones;
    B.off = true;
    await r.run(S6(0, 'note', { id: 's1', v: 'typed on A' }));
    await A.sync();
    r.clock.t += 60000;
    // B changes the same session later, by an action that keeps an Undo step, as the app's own edits of a saved record do.
    B.E.act(() => { B.state().sessions.find(x => x.id === 's1').notes = 'typed on B, later'; }, { undo: true });
    r.clock.t += 1500; await B.tick();
    B.off = false; r.clock.t += 5000; await B.tick(); await B.sync();
    B.E.undoStep();
    r.clock.t += 1500; await B.tick();
    await rounds(r);
    return holds(r, 's1', 'log', 'typed on A');
  },
  // A delete whose write never reached the account, taken back by Undo: nothing is left to send, Switch back can go ahead, and another phone's later delete stands.
  async 'a write with no answer, then taken back, leaves nothing unsent'(dir, R) {
    const r = await history({ dirs: [dir, dir], rows: R, name: acct(), strict: true, switched: true, script: [S6(0, 'check')] });
    const [A, B] = r.phones;
    A.drop = { kind: 'rows-push', when: 'before', n: 1 };
    await r.run(S6(0, 'del', { id: 's2' }));
    await r.run(S6(0, 'undo'));
    await rounds(r, 2);
    const out = A.E.hasUnsent() ? ['A still has something unsent'] : [];
    await r.run(S6(1, 'del', { id: 's2' }));
    await rounds(r, 3);
    return [...out, ...holds(r, 's2', 'trash')];
  },
  // A machine name the app kept on a session (the session that began its machine deleted), and an edit of it on another phone that had not seen the name: the name stays and no clash is said.
  async 'a machine name the app kept is no one\'s edit'(dir, R) {
    const r = await history({ dirs: [dir, dir], rows: R, name: acct(), strict: false, switched: true, script: [S6(0, 'check')] });
    const [A, B] = r.phones;
    const sess = (id, date, nw) => ({ id, date, dayIdx: 0, dayName: 'Day 1', notes: 'start', ex: [{ exId: 'pecDeck', ...(nw ? { nw: true } : {}), sets: [{ w: 50, r: 10, rir: 2 }, { w: 50, r: 9, rir: 2 }] }] });
    A.E.act(() => { const St = A.state(); A.E.setState(A.E.normalize({ ...St, sessions: [...St.sessions, sess('m1', '2026-10-01'), sess('m2', '2026-10-08', true), sess('m3', '2026-10-15')] })); });
    r.clock.t += 1500; await A.tick();
    await r.run(S6(0, 'check'));
    B.off = true;
    await r.run(S6(0, 'del', { id: 'm2' }));
    const kept = (A.state().sessions.find(x => x.id === 'm3').ex[0] || {}).mc;
    await r.run(S6(1, 'note', { id: 'm3', v: 'typed on B' }));
    B.off = false; r.clock.t += 5000; await B.tick(); await B.sync();
    await rounds(r);
    const out = kept ? [] : ['the app kept no name on m3 (the case set itself up wrong)'];
    for (const P of r.phones) { const b = P.state().sessions.find(x => x.id === 'm3').ex[0]; if (b.mc !== kept) out.push(`m3 on ${P.name} names ${JSON.stringify(b.mc)}, not the kept ${JSON.stringify(kept)}`); }
    return [...out, ...holds(r, 'm3', 'log', 'typed on B'), ...toldOf(r, /edited on two devices/)];
  },
  // A session finished on A, both in step; its note then typed on both, A's later: A's note is kept on both and the clash said.
  async 'the later edit of a session lately a workout is kept, and said'(dir, R) {
    const r = await history({ dirs: [dir, dir], rows: R, name: acct(), strict: false, switched: true, script: [S6(0, 'check')] });
    const [A, B] = r.phones;
    await r.run(S6(0, 'start', { id: 'k1', v: '2026-11-20' })); await r.run(S6(0, 'tick', { i: 0 })); await r.run(S6(0, 'check'));
    await r.run(S6(0, 'tick', { i: 1 })); await r.run(S6(0, 'finish')); await r.run(S6(0, 'check'));
    B.off = true;
    await r.run(S6(1, 'note', { id: 'k1', v: 'typed on B, earlier' }));
    await r.run(S6(0, 'note', { id: 'k1', v: 'typed on A, the later edit' }));
    await A.sync();
    B.off = false; await B.tick(); await B.sync();
    await rounds(r);
    return [...holds(r, 'k1', 'log', 'typed on A, the later edit'), ...(toldOf(r, /edited on two devices/).length ? [] : ['no phone said the clash'])];
  },
  /* A record the account holds deleted for good, brought back on a phone that then signs in for the first time (a
     backup restored there): the lifter's own, kept beside the account's log and saved to it (REV31-B5). */
  async 'a first sign-in keeps a record the account deleted for good and saves it'(dir, R) {
    const r = await history({ dirs: [dir], rows: R, name: acct(), strict: false, switched: true, script: [S6(0, 'check')] });
    const [A] = r.phones;
    const s2 = JSON.parse(JSON.stringify(A.state().sessions.find(x => x.id === 's2')));
    await r.run(S6(0, 'del', { id: 's2' })); await r.run(S6(0, 'forgood', { id: 's2' })); await r.run(S6(0, 'check'));
    const C = await phoneOf(dir, { name: 'C', clock: r.clock, seed: 779 }).start(St => { St.sessions.push({ ...s2, notes: 'from the backup' }); });
    C.signIn(r.C); await C.sync();
    await rounds(r, 3, [A, C]);
    const row = (await r.C.rows()).find(x => x.kind === 'session' && x.id === 's2');
    return [...[A, C].flatMap(P => (noteOf(P, 's2') === 'from the backup' ? [] : [`s2 on ${P.name} is ${whereIs(P, 's2')}, not in the log as the backup held it`])), ...(row && row.body ? [] : ['the account holds no copy of s2'])];
  },
  // "Sign out" keeping the log, then signed in again, while the rows decide: nothing in the account changes, and a change made after is saved.
  async '"Sign out" then signed in again while the rows decide changes nothing in the account'(dir, R) {
    const r = await history({ dirs: [dir, dir], rows: R, name: acct(), strict: true, switched: true, script: [S6(0, 'note', { id: 's1', v: 'typed' }), S6(0, 'check')] });
    const [A] = r.phones;
    const kept = async () => JSON.stringify((await r.C.rows()).map(x => [x.kind, x.id, x.body, x.t, x.dev, x.gone_saw, x.gone_good]));
    const rows = await kept(), from = r.C.calls.length;
    A.E.cloudStop(true);
    r.clock.t += 5000; A.signIn(r.C); await A.sync(); await A.sync();
    const out = (await kept()) !== rows ? ['a row changed at the sign-in'] : [];
    const sent = pushesOf(r.C, 'A', from);
    if (sent.length) out.push('the phone sent rows at the sign-in: ' + sent.slice(0, 4).join(', '));
    await r.run(S6(0, 'note', { id: 's2', v: 'typed after signing in again' }));
    await r.check();
    return [...out, ...said(r), ...holds(r, 's2', 'log', 'typed after signing in again'), ...holds(r, 's1', 'log', 'typed')];
  },
  /* Recently deleted keeps 20 entries: once the rows decide, the one that falls out on one phone falls out on every
     phone and leaves the account for good, so a new phone shows the same 20 (REV31-S5). */
  async 'Recently deleted\'s limit is the same on every phone and in the account'(dir, R) {
    const r = await history({ dirs: [dir, dir], rows: R, name: acct(), strict: false, switched: true, script: [S6(0, 'check')] });
    const [A] = r.phones;
    for (let i = 0; i < 21; i++) await r.run(S6(0, 'add', { id: 'z' + String(i).padStart(2, '0'), v: '2026-10-' + String(1 + i).padStart(2, '0') }));
    await r.run(S6(0, 'check'));
    for (let i = 0; i < 21; i++) { r.clock.t += 60000; await r.run(S6(0, 'del', { id: 'z' + String(i).padStart(2, '0') })); }
    await rounds(r, 3);
    const C = await phoneOf(dir, { name: 'C', clock: r.clock, seed: 780 }).start(); C.signIn(r.C); await C.sync();
    await rounds(r, 2, [...r.phones, C]);
    const lists = [...r.phones, C].map(P => [P.name, P.state().trash.map(t => t.id).filter(id => id.startsWith('z')).sort().join(',')]);
    const out = lists.filter(([, l]) => l !== lists[0][1]).map(([n, l]) => `Recently deleted on ${n} (${l.split(',').length}) differs from ${lists[0][0]}'s (${lists[0][1].split(',').length})`);
    if (lists[0][1].split(',').length > 20) out.push(`Recently deleted holds ${lists[0][1].split(',').length} entries`);
    const kept = (await r.C.rows()).filter(x => x.kind === 'session' && x.id.startsWith('z') && x.body != null).length;
    if (kept > 20) out.push(`the account holds ${kept} copies of deleted sessions`);
    return out;
  }
  ,
  /* A session added on C before the switch, taken in from the documents by B as it comes back online after the switch
     (that read's write refused, so never agreed in B's base), and deleted on C since: B's crossing reads its copy as the
     documents' own, no change of B's, so C's delete stands on every phone (found by the histories with the lifter
     acting inside a request, seed 38087 shrunk). */
  async 'a copy taken in from the documents as a phone comes back after the switch is no change of its own'(dir, R) {
    const r = await history({ dirs: [dir, dir, dir], rows: R, name: acct(), strict: true, ...crossing(), script: [S6(2, 'add', { id: 'x5', v: '2026-11-03' }), S6(1, 'off'), S6(0, 'midst', { then: { op: 'bw', id: 'w1', v: 61.2, d: '2026-10-17' }, kind: 'list', when: 'after' }), S6(1, 'move', { id: 's1', v: '2026-11-10' }), S6(0, 'switch'), S6(2, 'del', { id: 'x5' }), S6(2, 'check')] });
    return [...said(r), ...holds(r, 'x5', 'trash')];
  },
  /* One workout on two phones, the documents deciding: a set ticked on B that A had not seen when it tapped Finish, then
     a workout note typed on B, which reads the workout closed beside A's session from before A joined that set: B's
     join keeps the set, so no phone loses it (found by the histories with the lifter acting inside a request, seed
     32075 shrunk; a regression of 2.79 on 2.78.2, whose join dropped the set and lost only the note). */
  async 'a set the finishing phone had not seen stays when the documents join the other phone\'s copy'(dir, R) {
    const r = await history({ dirs: [dir, dir], rows: R, name: acct(), strict: true, ...crossing(), script: [S6(1, 'start', { id: 'k8', v: '2026-11-10' }), S6(0, 'race', { q: 1 }), S6(0, 'tick', { i: 2 }), S6(1, 'tick', { i: 0 }), S6(0, 'finish'), S6(1, 'wnote', { v: 'w9' }), S6(0, 'check')] });
    return [...said(r), ...r.phones.flatMap(P => (JSON.stringify((repsOf(P, 'k8') || []).slice().sort()) === '[11,13]' ? [] : [`k8 on ${P.name} holds reps ${JSON.stringify(repsOf(P, 'k8'))}, not 11 and 13`]))];
  },
  /* Two tabs of one phone, the documents deciding: two sessions deleted on one day, in an order their ids sort against,
     leave Recently deleted in one order in both tabs, so the tabs stop writing the core document over each other
     (REV37-9). */
  async 'two tabs hold Recently deleted in one order and stop writing'(dir, R) {
    const r = await history({ dirs: [dir, dir, dir], tabs: { 1: 0 }, rows: R, name: acct(), strict: true, switched: true, script: [S6(2, 'del', { id: 's1' }), S6(0, 'check'), S6(0, 'del', { id: 's4' }), S6(0, 'check')] });
    const order = P => P.state().trash.map(t => t.id).join(',');
    return [...said(r), ...(order(r.phones[0]) === order(r.phones[1]) ? [] : [`the tabs hold Recently deleted as ${order(r.phones[0])} and ${order(r.phones[1])}`])];
  },
  /* What "Sign Out" goes by (hasUnsent): the log on this phone, whichever tab saved it, never how the last sync ended. Tab B
     saves a correction with no signal; tab A, whose own sync ended well, has not read that save yet and must not take the
     log off the phone as saved in the account. A sync that then finds no signal in tab A changes nothing of the answer (NEW-472). */
  async 'a change another tab saved and this one has not read counts as not sent'(dir, R) {
    const out = [], C = accountOf({ rows: { R, name: acct() } }), clock = { t: Date.UTC(2026, 11, 8, 10) }, G = tabGroup();
    const turn = async n => { for (let k = 0; k < n; k++) await new Promise(r => setImmediate(r)); };
    const A = await phoneOf(dir, { name: 'A', clock, seed: 313, group: G }).start(S => { S.sessions.push(mkSession('s1', '2026-11-16')); S.settings.onboarded = true; });
    clock.t += 2000; await A.tick(); A.signIn(C); await A.sync();
    const B = await phoneOf(dir, { name: 'B', clock, seed: 314, group: G }).start(); B.signIn(C); await B.sync();
    for (let i = 0; i < 2; i++) { clock.t += 61000; for (const P of [A, B]) { await P.tick(); await P.sync(); } await turn(5); }
    if (A.E.hasUnsent() || B.E.hasUnsent()) out.push('(setup) a tab holds something not sent');
    A.off = B.off = true; clock.t += 5000; await A.sync();
    if (A.E.cloud.status !== 'offline' || A.E.hasUnsent()) out.push(`everything sent, a sync that found no signal: ${A.E.cloud.status}, ${A.E.hasUnsent() ? 'said to hold something not sent' : ''}`);
    A.off = false; clock.t += 61000; await A.tick(); await A.sync(); await turn(5);
    if (A.E.cloud.status !== 'synced') out.push('(setup) tab A did not sync again: ' + A.E.cloud.status);
    A.freeze(); clock.t += 5000;
    B.edit(S => { S.sessions.find(x => x.id === 's1').notes = 'corrected in tab B'; }); await turn(5);
    if (!A.E.hasUnsent()) out.push('tab A says everything is in the account, with a change of tab B\'s not sent');
    A.thaw(); B.off = false;
    for (let i = 0; i < 3; i++) { clock.t += 61000; for (const P of [A, B]) { await P.tick(); await P.sync(); } await turn(20); }
    const row = (await C.rows()).find(x => x.kind === 'session' && x.id === 's1');
    if (A.E.hasUnsent() || B.E.hasUnsent() || JSON.parse(row.body).notes !== 'corrected in tab B') out.push('once sent, a tab still says something is not: ' + JSON.stringify([A.E.hasUnsent(), B.E.hasUnsent(), JSON.parse(row.body).notes]));
    return out;
  },
  /* Two tabs of one phone, the rows deciding, the write-ahead copy near its size. Tab A sits in the background; in tab B
     the lifter corrects a note and logs a session, whose write tidies the copy, so tab A is behind; tab B syncs. Tab A
     comes back to the front 30 s later: it reads the other tab's documents from the database and, its last pull over
     20 s old, starts a pull. Its rows' pass must decide and send nothing until that read is in: deciding on its own
     log, which lacks tab B's saves, it sent tab B's session as deleted for good and the note's older copy, everywhere
     (RC52-1, the read failing as the database connection was lost; RC52-3, the read succeeding a moment later). */
  async 'a tab behind as it comes back decides and sends nothing on its older log'(dir, R) {
    const out = [];
    const turn = () => new Promise(r => setImmediate(r));
    for (const how of ['lost', 'control']) {
      const C = accountOf({ rows: { R, name: acct() } });
      const clock = { t: Date.UTC(2026, 11, 8, 10) };
      const G = tabGroup();
      const A = await phoneOf(dir, { name: 'A', clock, seed: 311, group: G }).start(S => { S.sessions.push(mkSession('s1', '2026-11-16'), mkSession('s2', '2026-11-03')); S.settings.onboarded = true; });
      clock.t += 2000; await A.tick(); A.signIn(C); await A.sync();
      if (!A.E.rowsDecideHere()) { out.push(`${how}: the account is not on its rows`); continue; }
      const walLen = () => (G.ls.get(A.E.KEY + '.wal') || '').length;
      for (let i = 0; i < 40 && walLen() <= 236000; i++) {
        A.E.act(() => { const S = A.state(); A.E.setState(A.E.normalize({ ...S, sessions: [...S.sessions, mkSession('h' + i, new Date(Date.UTC(2025, 0, 3) + i * 16 * 864e5).toISOString().slice(0, 10), 'n'.repeat(12000))] })); });
        for (let k = 0; k < 5; k++) await turn();
      }
      clock.t += 5000; await A.tick(); await A.sync(); await A.settle();
      const B = await phoneOf(dir, { name: 'B', clock, seed: 312, group: G }).start(); B.signIn(C); await B.sync();
      for (let i = 0; i < 2; i++) { clock.t += 61000; for (const P of [A, B]) { await P.tick(); await P.sync(); } await turn(); }
      const row = async id => { const r = (await C.rows()).find(x => x.kind === 'session' && x.id === id); return r ? (r.body == null ? 'deleted' : (JSON.parse(r.body).notes || '').slice(0, 24)) : 'none'; };
      A.freeze();
      if (how === 'lost') A.E.kept.db.transaction = () => { throw new DOMException('Connection to Indexed Database server lost. Refresh the page to try again', 'UnknownError'); };
      clock.t += 5000;
      B.edit(S => { S.sessions.find(x => x.id === 's1').notes = 'corrected in tab B'; });
      for (let k = 0; k < 5; k++) await turn();
      B.E.act(() => { const S = B.state(); B.E.setState(B.E.normalize({ ...S, sessions: [...S.sessions, mkSession('b1', '2026-12-08', 'logged in tab B ' + 'n'.repeat(30000))] })); });
      for (let k = 0; k < 20; k++) await turn();
      clock.t += 5000; await B.tick(); await B.sync(); await B.settle();
      if ((await row('s1')) !== 'corrected in tab B' || (await row('b1')) === 'none') { out.push(`${how}: (setup) tab B's changes did not reach the account`); continue; }
      clock.t += 30000;
      A.thaw(); A.vis('visible');
      for (let k = 0; k < 50; k++) await turn();
      await A.settle();
      for (let k = 0; k < 50; k++) await turn();
      const now = { s1: await row('s1'), b1: await row('b1') };
      if (now.s1 !== 'corrected in tab B' || now.b1 === 'deleted') out.push(`${how}: right after tab A came back the account holds ${JSON.stringify(now)}`);
      for (let i = 0; i < 2; i++) { clock.t += 61000; await B.tick(); await B.sync(); await turn(); }
      const s1B = (B.state().sessions.find(x => x.id === 's1') || {}).notes;
      if (s1B !== 'corrected in tab B' || !B.state().sessions.some(x => x.id === 'b1')) out.push(`${how}: tab B holds s1 ${s1B} and ${B.state().sessions.some(x => x.id === 'b1') ? '' : 'no '}b1`);
      const end = { s1: await row('s1'), b1: await row('b1') };
      if (end.s1 !== 'corrected in tab B' || end.b1 === 'deleted') out.push(`${how}: the account holds ${JSON.stringify(end)}`);
    }
    return out;
  },
  /* The log moved into the phone's database, a session logged and saved to the account since; at the next start the
     database will not open (iOS losing its connection to it, a full disk). That visit starts no further than one line
     saying the log did not open, so it writes nothing on the phone or to the account, and nothing can be done there;
     where a build lets the lifter act on that visit (a session added, one deleted), the phone holds it. The start
     after, the database open again, holds every session the database held and the account every one it held, with no
     account, the documents deciding and the rows (NEW-301: the notes of the log in the database read beside the older
     copy took the session out of the account, and with the rows deciding out of the phone's log for good; RC50: a
     visit that saved took its older copy's records over the log's; RC51: a visit that showed the older copy kept a
     workout set aside and Undo's steps from it). */
  async 'a start with the log\'s database refused writes nothing and loses nothing'(dir, R) {
    const out = [];
    for (const mode of ['no account', 'documents', 'rows']) {
      const C = mode === 'no account' ? null : accountOf(mode === 'rows' ? { rows: { R, name: acct() } } : {});
      const clock = { t: Date.UTC(2026, 11, 1, 10) };
      const sync = async P => { for (let i = 0; i < 3; i++) { clock.t += 61000; await P.tick(); if (C) await P.sync(); } };
      const A = await phoneOf(dir, { name: 'A', clock, seed: 1 }).start(S => { S.sessions.push(mkSession('s1', '2026-11-20'), mkSession('s2', '2026-11-25')); S.settings.onboarded = true; });
      if (C) { A.signIn(C); await A.sync(); }
      clock.t += 2000; await A.tick();
      if (mode === 'rows' && !A.E.rowsDecideHere()) out.push('rows: the account is not on its rows');
      if (!A.inDb()) out.push(`${mode}: the log is not in the database`);
      A.edit(S => { S.sessions.push(mkSession('s9', '2026-12-01')); });
      await sync(A);
      const held = [...A.ls.entries()].filter(([k]) => !/\.log$/.test(k)).sort().map(([k, v]) => k + '=' + v).join('\n');
      const sent = C ? C.writes.length + C.calls.filter(c => c.name === 'push').length : 0;
      const B = await phoneOf(dir, { name: 'A', clock, seed: 2, storage: A.ls, dbFails: true }).start();
      if (!B.E.device.away) out.push(`${mode}: the visit with the database refused is not marked as one whose log did not open`);
      if (C) B.signIn(C);
      await sync(B);
      B.edit(S => { S.sessions.push(mkSession('s10', '2026-12-02')); });
      await sync(B);
      if (!B.lost) B.E.act(() => { const S = B.state(); const x = S.sessions.find(y => y.id === 's1'); if (x) { B.E.toTrash('session', x); S.sessions = S.sessions.filter(y => y.id !== 's1'); } }, { undo: true });
      await sync(B);
      const now = [...A.ls.entries()].filter(([k]) => !/\.log$/.test(k)).sort().map(([k, v]) => k + '=' + v).join('\n');
      if (now !== held) out.push(`${mode}: the visit with the database refused wrote on the phone`);
      if (C && C.writes.length + C.calls.filter(c => c.name === 'push').length !== sent) out.push(`${mode}: the visit with the database refused wrote to the account`);
      const A2 = await phoneOf(dir, { name: 'A', clock, seed: 3, storage: A.ls }).start();
      if (C) A2.signIn(C);
      await sync(A2);
      const ids = A2.state().sessions.map(x => x.id).sort().join(), bin = A2.state().trash.map(x => x.id).join();
      if (ids !== 's1,s2,s9' || bin) out.push(`${mode}: the next start holds ${ids} and ${bin || 'nothing'} in Recently deleted, not s1, s2 and s9, and nothing`);
      if (C) {
        const has = mode === 'rows' ? new Set((await C.rows()).filter(r => r.kind === 'session').map(r => r.id)) : new Set(Object.values(C.all('u')).flatMap(d => (d.sessions || []).map(x => x.id)));
        for (const id of ['s1', 's2', 's9']) if (!has.has(id)) out.push(`${mode}: the account lost ${id}`);
      }
    }
    return out;
  },
  /* The log moved into the phone's database, a session logged and saved to the account since, then more written than
     the write-ahead copy keeps; then the database is gone and localStorage stays (a browser that dropped the one and
     not the other). The start moves the log's old text in again with the notes that pair with it: the session comes
     back from the account, and the account keeps it, the documents deciding and the rows (NEW-302: with this build's
     notes beside the old text, the session left the log, and with the documents deciding the account). */
  async 'a phone whose log\'s database is gone, localStorage kept, loses nothing the account holds'(dir, R) {
    const out = [];
    for (const mode of ['documents', 'rows']) {
      const C = accountOf(mode === 'rows' ? { rows: { R, name: acct() } } : {});
      const clock = { t: Date.UTC(2026, 11, 1, 10) };
      const sync = async P => { for (let i = 0; i < 3; i++) { clock.t += 61000; await P.tick(); await P.sync(); } };
      const A = await phoneOf(dir, { name: 'A', clock, seed: 1 }).start(S => { S.sessions.push(mkSession('s1', '2026-11-20'), mkSession('s2', '2026-11-25')); S.settings.onboarded = true; });
      A.signIn(C); await A.sync(); clock.t += 2000; await A.tick();
      if (mode === 'rows' && !A.E.rowsDecideHere()) out.push('rows: the account is not on its rows');
      A.edit(S => { S.sessions.push(mkSession('s9', '2026-12-01')); });
      await sync(A);
      for (let i = 0; i < 30; i++) { A.edit(S => { const x = mkSession('f' + i, '2025-' + String(1 + (i % 12)).padStart(2, '0') + '-0' + (1 + (i % 9))); x.notes = 'n'.repeat(12000); S.sessions.push(x); }); clock.t += 2000; await A.tick(); }
      await sync(A);
      const B = await phoneOf(dir, { name: 'A', clock, seed: 2, storage: A.ls, dbLost: true }).start();
      B.signIn(C); await sync(B);
      const has = mode === 'rows' ? new Set((await C.rows()).filter(r => r.kind === 'session').map(r => r.id)) : new Set(Object.values(C.all('u')).flatMap(d => (d.sessions || []).map(x => x.id)));
      const log = new Set(B.state().sessions.map(x => x.id));
      for (const id of ['s1', 's2', 's9', 'f0', 'f29']) { if (!log.has(id)) out.push(`${mode}: the phone's log lost ${id}`); if (!has.has(id)) out.push(`${mode}: the account lost ${id}`); }
    }
    return out;
  },
  /* A phone of a switched account opened with its save unreadable starts from an empty log, its notes forgotten with
     everything the rows kept of the old log (the small key too): it reads the account afresh, and the other phone's
     open workout stays open, its sets kept, with nothing said of edits on two devices (REV37-7). The save is the log's
     one text, so the phones have no database (a browser without one; the database's documents are read one by one,
     an unreadable one kept aside: logstore.ts readDocs). */
  async 'a phone opened with its save unreadable leaves the other phone\'s workout open'(dir, R) {
    const r = await history({ dirs: [dir, dir], rows: R, name: acct(), strict: true, switched: true, noDb: true, script: [S6(0, 'start', { id: 'k1', v: '2026-11-20' }), S6(0, 'tick', { i: 0 }), S6(0, 'check')] });
    const [A, B] = r.phones;
    B.ls.set(B.E.KEY, '{"sessions": [ this is not a log');
    const B2 = await phoneOf(dir, { name: 'B', storage: B.ls, clock: r.clock, seed: 202, noDb: true }).start();
    if (B2.ls.has(B2.E.KEY + '.rownow') || B2.ls.has(B2.E.KEY + '.rows.now')) return ['the small key of the old log was kept'];
    B2.signIn(r.C);
    await B2.sync();
    await rounds(r, 3, [A, B2]);
    const out = [];
    for (const P of [A, B2]) { const d = P.state().draft; if (!d || d.id !== 'k1' || !d.ex[0].sets[0].done) out.push(`${P.name} shows ${d ? 'workout ' + d.id + ' with set 1 ' + (d.ex[0].sets[0].done ? 'ticked' : 'not ticked') : 'no workout'}, not k1 with set 1 ticked`); }
    out.push(...toldOf({ phones: [B2] }, /edited on two devices|closed on another device/));
    return out;
  },
  /* A write the account takes over a copy the phone had not seen (an edit landing between the phone's read and its
     write) is decided by the one rule, as a row read in is: the session one workout became, a set ticked late on B and
     a note typed on A inside B's write, keeps both on both phones; a note typed on A inside B's write of a deletion
     brings the session back with the note (an edit beats a deletion), and nothing typed is lost (REV38-5). B's clock
     runs a second ahead, so the account takes B's write over A's note whatever the order of the two phones' device
     names: of two writes in one moment, the account keeps the device named later. */
  async 'a write taken over a copy the phone had not seen is decided by the one rule'(dir, R) {
    const out = [];
    {
      const r = await history({ dirs: [dir, dir], skews: [0, 1000], rows: R, name: acct(), strict: true, switched: true, script: [S6(0, 'start', { id: 'k1', v: '2026-11-20' }), S6(0, 'tick', { i: 0 }), S6(0, 'check'), S6(1, 'off'), S6(1, 'tick', { i: 2 }), S6(0, 'finish'), S6(0, 'sync'), S6(1, 'on'), S6(1, 'squeeze', { q: 0, then: { op: 'note', id: 'k1', v: 'typed on A during B write' } }), S6(0, 'check')] });
      out.push(...[...said(r), ...holds(r, 'k1', 'log', 'typed on A during B write'), ...r.phones.flatMap(P => (JSON.stringify(repsOf(P, 'k1')) === '[11,13]' ? [] : [`k1 on ${P.name} holds reps ${JSON.stringify(repsOf(P, 'k1'))}, not [11,13]`]))].map(x => 'a late set and a note: ' + x));
    }
    {
      const r = await history({ dirs: [dir, dir], skews: [0, 1000], rows: R, name: acct(), strict: true, switched: true, script: [S6(0, 'check'), S6(1, 'off'), S6(1, 'del', { id: 's1' }), S6(1, 'on'), S6(1, 'squeeze', { q: 0, then: { op: 'note', id: 's1', v: 'typed on A during B write' } }), S6(0, 'check')] });
      out.push(...[...said(r), ...holds(r, 's1', 'log', 'typed on A during B write')].map(x => 'a deletion and a note: ' + x));
    }
    return out;
  },
  /* Two tabs of one phone that change one session in the same moment (a change in one before it has heard the other's
     save), their copies holding different sets, join it set by set and field by field against the last save both
     shared, as the rows join two phones' copies of a session lately a workout: a set ticked late on another phone and
     joined in one tab, and a note typed in the other, are both kept (NEW-226). Any other change of one session in two
     tabs at once is one record edited in two tabs (S-6, tests/storage-sync.js). */
  async 'two tabs changing one session in the same moment keep every set'(dir, R) {
    const out = [];
    {
      // A set ticked late on phone C and joined in tab A, a note typed in tab B; between phones only the rows join.
      const r = await history({ dirs: [dir, dir, dir], tabs: { 1: 0 }, rows: R, name: acct(), strict: true, switched: true, script: [S6(2, 'start', { id: 'k8', v: '2026-11-20' }), S6(2, 'tick', { i: 3 }), S6(1, 'sync'), S6(1, 'finish'), S6(2, 'tick', { i: 0 }), S6(0, 'sync'), { p: 1, op: 'note', id: 'k8', v: 'typed in tab B', now: true }, S6(0, 'check')] });
      out.push(...[...said(r), ...holds(r, 'k8', 'log', 'typed in tab B'), ...r.phones.flatMap(P => (repsOf(P, 'k8').length === 2 ? [] : [`k8 on ${P.name} holds reps ${JSON.stringify(repsOf(P, 'k8'))}, two sets ticked`]))].map(x => 'a late set and a note, the rows deciding: ' + x));
    }
    return out;
  },
  /* A's deletion of s4 lands with its answer lost, A restores s4, and B reads in between: s4 stays in the log on both phones. */
  async 'a copy put back is never left in no place by a deletion it had not seen'(dir, R) {
    const r = await history({ dirs: [dir, dir], rows: R, name: acct(), strict: true, switched: true, script: [{ p: 0, op: 'drop', kind: 'rows-push', when: 'after' }, S6(0, 'del', { id: 's4' }), S6(0, 'restore', { id: 's4' }), S6(1, 'pull'), S6(0, 'check')] });
    return [...said(r), ...holds(r, 's4', 'log')];
  },
  /* A workout finished with more than one push's rows waiting (REV31-N1): its session and the workout's row go in the
     first push together, so no answer between two pushes can leave the account holding the workout closed and its
     session missing, or the session saved and the workout still open. A workout started and ticked, its row on the
     account; then, with no signal, 250 cardio entries typed and the workout finished; then the signal back. */
  async 'a workout finished with more than a push of rows waiting goes with its session in the first push'(dir, R) {
    const out = [];
    const r = await history({ dirs: [dir], rows: R, name: acct(), strict: true, switched: true, script: [S6(0, 'check')] });
    const [A] = r.phones;
    await r.run(S6(0, 'start', { id: 'k1', v: '2026-11-20' }));
    await r.run(S6(0, 'tick', { i: 0 }));
    await r.run(S6(0, 'check'));
    if (!(await r.C.rows()).some(x => x.kind === 'draft' && x.body && x.body !== 'null')) out.push('the workout open never reached the account: the case does not test its row');
    A.off = true;
    A.edit(S => { for (let i = 0; i < 250; i++) S.cardio.push({ id: 'cx' + i, date: '2026-11-05', kind: 'run', min: 20 + (i % 9), hr: null, when: 'solo', note: '', demo: false }); });
    await r.run(S6(0, 'finish'));
    const pushes = [];
    const Rw = A.E.cloud.db.rows, was = Rw.push.bind(Rw);
    Rw.push = (rows, top) => { pushes.push(rows.map(x => x.kind + '/' + x.id)); return was(rows, top); };
    await A.online();
    for (let i = 0; i < 4; i++) { r.clock.t += 61000; await A.tick(); }
    const first = pushes.find(p => p.includes('session/k1')) || [];
    const at = pushes.indexOf(first);
    if (pushes.length < 2) out.push(`the rows went in ${pushes.length} push(es), not more than one: the case does not reach the limit`);
    if (first[0] !== 'session/k1' || first[1] !== 'draft/draft') out.push(`the push holding the session (push ${at + 1} of ${pushes.length}) begins ${JSON.stringify(first.slice(0, 3))}, not the session then the workout's row`);
    if (at !== 0) out.push(`the session went in push ${at + 1}, not the first`);
    const rows = await r.C.rows();
    if (!rows.some(x => x.kind === 'session' && x.id === 'k1')) out.push('the account holds no row of the session finished');
    if (rows.filter(x => x.kind === 'cardio' && /^cx/.test(x.id)).length !== 250) out.push(`the account holds ${rows.filter(x => x.kind === 'cardio' && /^cx/.test(x.id)).length} of the 250 cardio entries`);
    return out;
  },
  /* Two phones that delete one session on two days, neither having heard the other, hold one entry of it in Recently
     deleted: the later deletion, as the account keeps it (its mark, SUPABASE.md Part 8), dated its day on every phone,
     and the phones stop writing (REV40). */
  async 'two deletions of one session on two days agree on one entry and stop writing'(dir, R) {
    const out = [];
    for (const first of [0, 1]) {
      const r = await history({ dirs: [dir, dir], rows: R, name: acct(), strict: true, switched: true, script: [S6(first, 'off'), S6(first, 'del', { id: 's4' }), S6(1 - first, 'wait', { ms: 93600000 }), S6(1 - first, 'del', { id: 's4' }), S6(0, 'check')] });
      const tag = `deleted first on ${'AB'[first]}, offline, and a day later on ${'AB'[1 - first]}: `;
      const days = r.phones.map(P => (P.state().trash.find(t => t.id === 's4') || {}).date);
      if (days.some(d => d !== days[1 - first]) || !days[1 - first]) out.push(tag + `Recently deleted dates s4 ${days.join(' and ')}, not the later deletion's day on both`);
      out.push(...[...said(r), ...holds(r, 's4', 'trash'), ...toldOf(r, /edited on two devices/)].map(x => tag + x));
    }
    return out;
  },
  /* The documents deciding: A's deletion of s4 lands half (Recently deleted written and answered, then no signal, the
     half-month not written), and B, which had changed s4 and changed it back unseen (deleted it and tapped Undo, or
     typed a note and typed it back), reads the account in that state: B's copy is the one it last agreed, so no
     restore of B's, and the deletion stands on both phones (REV40-2). The same for a cardio entry. */
  async 'a deletion half landed stands against a copy changed and changed back unseen'(dir, R) {
    const out = [];
    const cut = p => S6(p, 'fn', { fn: P => { let n = 0; P.hook = async (kind, when) => { if (kind === 'set' && when === 'after') n++; else if (n >= 1 && when === 'before') { P.off = true; P.hook = null; } }; return true; } });
    const undo = p => S6(p, 'fn', { fn: P => P.E.undoStep() !== 'unchanged' });
    const delCardio = (p, id) => S6(p, 'fn', { fn: P => { const c = P.state().cardio.find(x => x.id === id); if (!c) return false; P.E.act(() => { const St = P.state(); P.E.toTrash('cardio', c); St.cardio = St.cardio.filter(x => x.id !== id); }, { undo: true }); return true; } });
    const ways = {
      'deleted and Undo': ['s4', [S6(0, 'del', { id: 's4' }), S6(1, 'del', { id: 's4' }), undo(1)]],
      'a note typed and typed back': ['s4', [S6(0, 'del', { id: 's4' }), S6(1, 'note', { id: 's4', v: 'x' }), S6(1, 'note', { id: 's4', v: 'start' })]],
      'a cardio entry deleted and Undo': ['c1', [delCardio(0, 'c1'), delCardio(1, 'c1'), undo(1)]]
    };
    for (const [way, [id, steps]] of Object.entries(ways)) {
      const r = await history({ dirs: [dir, dir], strict: true, script: [S6(1, 'off'), cut(0), ...steps, S6(1, 'on'), S6(1, 'pull'), S6(0, 'check')] });
      for (const P of r.phones) if (!P.state().trash.some(t => t.id === id)) out.push(`${way}: ${id} on ${P.name} is ${P.state().sessions.concat(P.state().cardio).some(x => x.id === id) ? 'in the log' : 'nowhere'}, not in Recently deleted`);
      out.push(...said(r).map(x => way + ': ' + x));
    }
    return out;
  },
  /* NEW-241's actions, both phones then reading the account in the same moment (B's whole read falls just before A's
     first write of what A read): every phone reading the same documents decides an entry beside its live copy alike,
     so the restore stands on both and the session is never left in no place. */
  async 'a restore and a deletion it undid, read by both phones at once, decided alike'(dir, R) {
    const r = await history({ dirs: [dir, dir], strict: true, script: [S6(1, 'del', { id: 's2' }), S6(1, 'check'), S6(0, 'forgood', { id: 's2' }), S6(0, 'start', { id: 'k5', v: '2026-10-27' }), S6(1, 'undo'), S6(0, 'wnote', { v: 'w12' }), S6(0, 'undo')] });
    const [A, B] = r.phones;
    let once = true;
    A.hook = async (kind, when) => { if (once && kind === 'set' && when === 'before') { once = false; A.hook = null; await B.sync(); } };
    await r.run(S6(0, 'pull'));
    if (once) return ['A wrote nothing'];
    await r.run(S6(0, 'check'));
    return [...said(r), ...holds(r, 's2', 'log')];
  },
  /* The documents deciding: A types a note on s4; B, not having seen it, deletes s4, the edit revives it on B (an edit
     beats a deletion), and B loses its signal before its write of that. A then deletes s4 and deletes it for good.
     B, back online, never puts s4 back: it was no put-back of B's (REV40-3). */
  async 'a record deleted for good never comes back from a phone whose deletion met an edit'(dir, R) {
    const noSignal = (p, nth) => S6(p, 'fn', { fn: P => { let n = 0; P.hook = async (kind, when) => { if (kind === 'set' && when === 'before' && ++n === nth) { P.off = true; P.hook = null; } }; return true; } });
    const online = p => S6(p, 'fn', { fn: P => { P.off = false; if (P.E.cloud.status === 'offline') { P.E.cloud.retry = 0; P.E.cq(P.E.cloudPull); } return true; } });
    const r = await history({ dirs: [dir, dir], strict: true, script: [S6(0, 'note', { id: 's4', v: 'edited on A' }), noSignal(1, 2), S6(1, 'del', { id: 's4' }), S6(0, 'pull'), S6(0, 'del', { id: 's4' }), S6(0, 'forgood', { id: 's4' }), S6(0, 'sync'), online(1), S6(0, 'check')] });
    return [...said(r), ...holds(r, 's4', 'nowhere')];
  },
  /* Two tabs each save an edit of one session saved before sets had row ids, in the same moment, neither having heard
     the other: its sets are never held twice. Each tab's edit gives the sets ids of its own, so the two copies' sets
     cannot be told apart: the later copy is kept whole, and that is said (REV40-5). */
  async 'two tabs editing a session from before row ids never hold its sets twice'(dir, R) {
    const out = [];
    const r = await history({ dirs: [dir, dir], tabs: { 1: 0 }, rows: R, name: acct(), strict: false, script: [S6(0, 'check')] });
    const editOf = (P, tag, change) => { const i = P.state().sessions.findIndex(x => x.id === 's1'); P.edit(St => { const s = St.sessions[i]; const next = { ...s, ex: s.ex.map(b => ({ ...b, sets: b.sets.map((x, j) => ({ ...x, rid: x.rid || tag + j })) })) }; change(next); St.sessions[i] = P.E.normalize({ sessions: [next] }).sessions[0]; }); };
    const [A, B] = r.phones;
    const n0 = A.state().sessions.find(x => x.id === 's1').ex[0].sets.length;
    if (A.state().sessions.find(x => x.id === 's1').ex[0].sets.some(x => x.rid)) out.push('s1 already has row ids');
    await r.run(S6(0, 'fn', { fn: () => { editOf(A, 'a', s => { s.notes = 'a note'; }); editOf(B, 'b', s => { s.ex[0].sets[0].r = 9; }); return true; } }));
    await r.run(S6(0, 'check'));
    for (const P of r.phones) { const s = P.state().sessions.find(x => x.id === 's1'); const n = s ? s.ex[0].sets.length : 0; if (n !== n0) out.push(`s1 on ${P.name} holds ${n} sets, not ${n0}`); }
    if (!r.phones.some(P => P.toasts.some(t => /two tabs/.test(t)))) out.push('nothing was said of the edit made in two tabs at once');
    return [...out, ...r.errors];
  },
  /* The documents deciding: B restores s2 by Undo of its delete while A, not yet having heard it, takes back its own
     Delete for good of s2. The restore is later than the deletion it undid, so s2 stays in the log on both phones,
     as the rows decide it (NEW-241; NEW-238's case). A deletion still landing across two documents is later than
     its copy's last edit, and stands. */
  async 'a restore stands against an older deletion its documents still hold'(dir, R) {
    const r = await history({ dirs: [dir, dir], strict: true, script: [S6(1, 'del', { id: 's2' }), S6(1, 'check'), S6(0, 'forgood', { id: 's2' }), S6(0, 'start', { id: 'k5', v: '2026-10-27' }), S6(1, 'undo'), S6(0, 'wnote', { v: 'w12' }), S6(0, 'undo'), S6(0, 'check')] });
    return [...said(r), ...holds(r, 's2', 'log')];
  },
  /* Two tabs of a phone beside another phone, the documents deciding: once the log in a tab compares equal to what is
     stored, it is what is stored, so nothing is sent again and again; an Undo with nothing left to take back changes
     nothing (REV39-4, the strict rule quiet; found beside a phone on 2.78.2, which stops beside this build). */
  async 'two tabs beside another phone stop writing once every copy agrees'(dir, R) {
    const docs = dir;
    const script = [{ p: 1, op: 'del', id: 's1' }, { p: 1, op: 'restore', id: 's1' }, { p: 2, op: 'set', v: 'u3' }, { p: 1, op: 'move', id: 's1', v: '2026-10-27' }, { p: 0, op: 'move', id: 's2', v: '2026-10-27' }, { p: 1, op: 'add', id: 'x4', v: '2026-11-10' }, { p: 2, op: 'check', now: true }, { p: 0, op: 'del', id: 'x4' }, { p: 0, op: 'move', id: 's2', v: '2026-11-20' }, { p: 1, op: 'undo' }, { p: 0, op: 'check' }];
    const r = await history({ dirs: [dir, dir, docs], tabs: { 1: 0 }, rows: R, name: acct(), strict: true, script });
    const n = r.C.writes.length;
    await rounds(r, 5);
    const out = [...said(r), ...(r.C.writes.length > n ? [`${r.C.writes.length - n} documents written in five more rounds once every copy agreed`] : [])];
    /* The same history to its Undo: an Undo answered "unchanged" leaves the log as it was, in its order. Its tabs are
       without a database, as the history was found: what each tab read of the other then is what reaches the rule. */
    const r2 = await history({ dirs: [dir, dir, docs], tabs: { 1: 0 }, rows: R, name: acct(), strict: false, noDb: true, script: script.slice(0, -2) });
    const B = r2.phones[1];
    const was = JSON.stringify(B.state());
    const said2 = B.E.undoStep();
    if (said2 === 'unchanged' && JSON.stringify(B.state()) !== was) out.push('an Undo answered "unchanged" changed the log in memory');
    if (said2 !== 'unchanged') out.push(`the Undo answered ${JSON.stringify(said2)}, not "unchanged", so its rule was not reached`);
    return out;
  },
  /* The rows deciding, a phone that takes something in keeps the moment of every entry of Recently deleted it does not
     take: both phones hold one day's entries newest deleted first, and with Recently deleted full the one that leaves,
     on every phone and in the account, is the first deleted (REV39-2). */
  async 'a take keeps the moment of every deletion, and the limit drops the oldest'(dir, R) {
    const out = [];
    {
      const r = await history({ dirs: [dir, dir], rows: R, name: acct(), strict: true, switched: true, script: [S6(0, 'del', { id: 's1' }), S6(0, 'check'), S6(0, 'del', { id: 's2' }), S6(0, 'check'), S6(1, 'note', { id: 's3', v: 'x' }), S6(0, 'check')] });
      for (const P of r.phones) {
        const T = P.state().trash.filter(t => t.id === 's1' || t.id === 's2');
        for (const t of T) if (!(t.at > 0)) out.push(`${t.id} holds no moment on ${P.name}`);
        const order = P.state().trash.map(t => t.id).filter(id => id === 's1' || id === 's2').join(' ');
        if (order !== 's2 s1') out.push(`Recently deleted on ${P.name} reads ${order}, not s2 s1`);
      }
    }
    {
      const ids = ['s1', 's2', 's3', 's4', ...Array.from({ length: 17 }, (_, i) => 'x' + (100 + i))];
      const DATES = ['2026-10-17', '2026-10-27', '2026-11-03', '2026-11-10', '2026-11-16', '2026-11-20', '2025-12-30'];
      const r = await history({ dirs: [dir, dir], rows: R, name: acct(), strict: false, switched: true, script: [...Array.from({ length: 17 }, (_, i) => S6(0, 'add', { id: 'x' + (100 + i), v: DATES[i % DATES.length] })), S6(0, 'check'), ...ids.slice(0, 10).map(id => S6(0, 'del', { id })), S6(0, 'check'), S6(1, 'note', { id: 'x116', v: 'b' }), S6(0, 'check'), ...ids.slice(10).map(id => S6(0, 'del', { id })), S6(0, 'check')] });
      await rounds(r, 2);
      for (const P of r.phones) {
        const left = ids.filter(id => !P.state().trash.some(t => t.id === id) && !P.state().sessions.some(s => s.id === id));
        if (left.join(' ') !== 's1') out.push(`with Recently deleted full, ${left.join(' ') || 'none'} left it on ${P.name}, not s1, the first deleted`);
      }
      const good = (await r.C.rows()).filter(x => x.kind === 'session' && x.gone_good).map(x => x.id).sort();
      if (good.join(' ') !== 's1') out.push(`the account deleted for good ${good.join(' ') || 'none'}, not s1`);
    }
    return out;
  },
  /* Undo of an action on a copy put aside in Recently deleted (a restore, a Delete for good, an Empty), after the session
     it is a copy of changed place on the other phone, brings the copy back where it was, on both phones (REV39-1). The
     copy was put aside by the documents' sync, on the build before; both phones are then updated. */
  async 'Undo of an action on a copy put aside brings it back after the session changed elsewhere'(dir, R) {
    const out = [];
    const asideOf = (P, id) => P.state().trash.filter(t => t.clash && t.id.startsWith(id + '-dup'));
    const ACTS = {
      'a restore': P => { const x = asideOf(P, 's1')[0]; P.E.act(() => { const St = P.state(); P.E.setState(P.E.normalize({ ...St, trash: St.trash.filter(y => y !== x), sessions: [...St.sessions, x.data] })); }, { undo: true }); },
      'a Delete for good': P => { const x = asideOf(P, 's1')[0]; P.E.act(() => { const St = P.state(); St.trash = St.trash.filter(y => y !== x); }, { undo: true }); },
      'an Empty of Recently deleted': P => { P.E.act(() => { P.state().trash = []; }, { undo: true }); }
    };
    for (const [name, act] of Object.entries(ACTS)) {
      const tag = `${name} of the copy put aside: `;
      const r = await history({ dirs: [dir, dir], rows: R, name: acct(), strict: false, ...crossing(), script: [S6(0, 'off'), S6(0, 'move', { id: 's1', v: '2026-11-03' }), S6(1, 'note', { id: 's1', v: 'b edit' }), S6(0, 'on'), S6(0, 'sync'), S6(1, 'sync'), S6(0, 'check'), S6(0, 'switch'), S6(0, 'check')] });
      const [A, B] = r.phones;
      const copy = asideOf(A, 's1').map(t => t.id)[0];
      if (!copy) { out.push(tag + 'no copy was put aside'); continue; }
      act(A);
      await rounds(r, 1);
      await r.run(S6(1, 'del', { id: 's1' }));
      await rounds(r, 1);
      const said = A.E.undoStep();
      await rounds(r, 3);
      for (const P of r.phones) {
        const n = P.state().trash.filter(t => t.id === copy).length + P.state().sessions.filter(s => s.id === copy).length;
        if (!P.state().trash.some(t => t.id === copy)) out.push(tag + `${copy} is not back in Recently deleted on ${P.name} (Undo answered ${JSON.stringify(said)})`);
        if (n > 1) out.push(tag + `${copy} is held ${n} times on ${P.name}`);
      }
    }
    return out;
  },
  /* Two tabs of one phone: a note typed in one tab is kept when the other tab, not yet having
     heard that save, takes in a change from the account (REV38-10). */
  async 'a pull in one tab keeps what the other tab saved before it was heard'(dir, R) {
    const r = await history({ dirs: [dir, dir, dir], tabs: { 1: 0 }, rows: R, name: acct(), strict: true, switched: true, script: [S6(0, 'off'), S6(2, 'add', { id: 'x13', v: '2025-12-30' }), S6(0, 'note', { id: 's4', v: 'n15' }), { p: 1, op: 'sync', now: true }, S6(0, 'check')] });
    return [...said(r), ...holds(r, 's4', 'log', 'n15'), ...holds(r, 'x13', 'log')];
  },
  /* Undo of a delete after the session was moved across the 15th on the other phone: the session stays once, on its
     new date, and nothing of it is left in Recently deleted (REV38-9). */
  async 'Undo of a delete after a move elsewhere leaves no copy in Recently deleted'(dir, R) {
    const r = await history({ dirs: [dir, dir], rows: R, name: acct(), strict: true, switched: true, script: [S6(1, 'off'), S6(0, 'del', { id: 's1' }), S6(1, 'move', { id: 's1', v: '2026-11-03' }), S6(1, 'on'), S6(1, 'sync'), S6(0, 'sync'), S6(0, 'undo'), S6(0, 'check')] });
    return [...said(r), ...holds(r, 's1', 'log'), ...r.phones.flatMap(P => [...P.state().sessions.filter(x => x.id === 's1' && x.date !== '2026-11-03').map(x => `s1 on ${P.name} is on ${x.date}, not 2026-11-03`), ...P.state().trash.filter(t => t.id.startsWith('s1')).map(t => `${t.id} is in Recently deleted on ${P.name}`)])];
  },
  /* A copy the rule keeps over a later one is timed just past it, never as now: B's edit kept over A's restore stays
     earlier than the note A typed after the restore, offline, so A's later note stands on both phones (REV38-3). */
  async 'a copy kept over a later one never beats an edit made after it elsewhere'(dir, R) {
    const r = await history({ dirs: [dir, dir], rows: R, name: acct(), strict: true, switched: true, script: [S6(1, 'off'), S6(0, 'del', { id: 's1' }), S6(1, 'note', { id: 's1', v: 'b (typed first)' }), S6(0, 'restore', { id: 's1' }), S6(0, 'off'), S6(0, 'note', { id: 's1', v: 'a2 (typed last)' }), S6(1, 'on'), S6(1, 'sync'), S6(0, 'on'), S6(0, 'sync'), S6(0, 'check')] });
    return [...said(r), ...holds(r, 's1', 'log', 'a2 (typed last)')];
  },
  /* The moment of a deletion is the app's own, no one's edit: a Delete for good made on a phone just before it learns of
     the switch stands at its crossing, whichever phone deleted the session first (REV38-7); two phones that delete one
     session unseen hold it in Recently deleted at one moment on every phone, and no clash is said (REV38-8). */
  async 'the moment of a deletion is no edit, at a crossing and between two phones'(dir, R) {
    const out = [];
    for (const first of [1, 0]) {
      const r = await history({ dirs: [dir, dir], rows: R, name: acct(), strict: true, ...crossing(), script: [S6(first, 'del', { id: 's1' }), S6(0, 'check'), S6(1, 'off'), S6(0, 'switch'), S6(1, 'forgood', { id: 's1' }), S6(1, 'on'), S6(1, 'sync'), S6(0, 'check')] });
      if (r.switchedAt === undefined || r.switchedAt === null) out.push(`deleted first on ${'AB'[first]}: the account did not switch`);
      out.push(...[...said(r), ...holds(r, 's1', 'nowhere')].map(x => `deleted first on ${'AB'[first]}, for good on B as it crossed: ${x}`));
    }
    {
      const r = await history({ dirs: [dir, dir], rows: R, name: acct(), strict: true, switched: true, script: [S6(0, 'off'), S6(1, 'off'), S6(0, 'del', { id: 's1' }), S6(1, 'del', { id: 's1' }), S6(0, 'on'), S6(0, 'sync'), S6(1, 'on'), S6(1, 'sync'), S6(0, 'check')] });
      const tag = 'deleted on both unseen: ';
      const at = r.phones.map(P => (P.state().trash.find(t => t.id === 's1') || {}).at);
      if (new Set(at).size !== 1) out.push(tag + `Recently deleted holds s1 at ${at.join(' and ')}`);
      out.push(...[...said(r), ...holds(r, 's1', 'trash'), ...toldOf(r, /edited on two devices/)].map(x => tag + x));
    }
    return out;
  },
  /* A write of the rows that gets no answer in time goes on and reaches the account only after the phone's next whole
     read, the lifter having taken the change back with Undo meanwhile: what the lifter left stands on every phone, and
     nothing is left unsent (REV37-3). Each of a delete, Delete for good, a note, and a session added. */
  async 'a write that lands after the next read never undoes what the lifter did since'(dir, R) {
    const out = [];
    const want = { del: ['s2', 'log'], forgood: ['s2', 'trash'], note: ['s2', 'log', 'start'], add: ['x8', 'nowhere'] };
    for (const what of Object.keys(want)) {
      const r = await history({ dirs: [dir, dir], rows: R, name: acct(), strict: false, switched: true, script: what === 'forgood' ? [S6(0, 'del', { id: 's2' }), S6(0, 'check')] : [S6(0, 'check')] });
      const [A] = r.phones;
      let held = null, letGo = null;
      A.hook = async (kind, when) => { if (!held && kind === 'rows-push' && when === 'before') { held = new Promise(res => { letGo = res; }); await held; } };
      const sync = A.sync();
      for (let i = 0; i < 50 && !held; i++) await new Promise(q => setImmediate(q));
      const E = A.E;
      if (what === 'del') E.act(() => { const St = E.state; E.toTrash('session', St.sessions.find(x => x.id === 's2')); St.sessions = St.sessions.filter(x => x.id !== 's2'); }, { undo: true });
      if (what === 'forgood') E.act(() => { const St = E.state; St.trash = St.trash.filter(t => t.id !== 's2'); }, { undo: true });
      if (what === 'note') E.act(() => { E.state.sessions.find(x => x.id === 's2').notes = 'typed on A, then taken back'; }, { undo: true });
      if (what === 'add') E.act(() => { const St = E.state; E.setState(E.normalize({ ...St, sessions: [...St.sessions, { id: 'x8', date: '2026-11-22', dayIdx: 0, dayName: 'Day 1', notes: 'new', ex: [{ exId: 'bench', sets: [{ w: 60, r: 8, rir: 2 }] }] }] })); }, { undo: true });
      r.clock.t += 1500; A.fire();
      for (let i = 0; i < 200 && !held; i++) await new Promise(q => setImmediate(q));
      if (!held) { out.push(what + ': no write was held'); continue; }
      // The phone's wait for an answer runs out, and the lifter takes the change back.
      r.clock.t += 21000; A.fire();
      for (let i = 0; i < 200; i++) await new Promise(q => setImmediate(q));
      await sync.catch(() => {});
      await E.cloud.chain;
      if (!E.undoStep()) { out.push(what + ': Undo did nothing'); continue; }
      r.clock.t += 1500; A.fire();
      A.hook = null;
      for (let i = 0; i < 4; i++) { r.clock.t += 61000; await A.tick(); await A.sync(); }
      // Before it lands, as if it never would: nothing waits on it.
      if (A.E.hasUnsent()) out.push(what + ': A still waits on a write that may never land');
      letGo();
      for (let i = 0; i < 200; i++) await new Promise(q => setImmediate(q));
      await rounds(r);
      const [id, place, note] = want[what];
      out.push(...[...holds(r, id, place, note), ...r.phones.filter(P => P.E.hasUnsent()).map(P => `${P.name} still has something unsent`)].map(x => what + ': ' + x));
    }
    return out;
  },
  /* The same, the write that supersedes the late one going in one request with the workout's row, which the account
     refuses whole because the other phone saved the workout first: the late write is still known and the record sent
     again, so the lifter's Undo stands when it lands (REV38-4). */
  async 'a write that lands late after a refused request never undoes the lifter\'s Undo'(dir, R) {
    const r = await history({ dirs: [dir, dir], rows: R, name: acct(), strict: false, switched: true, script: [S6(0, 'start', { id: 'k1', v: '2026-11-20' }), S6(0, 'tick', { i: 0 }), S6(0, 'check')] });
    const [A, B] = r.phones;
    const E = A.E;
    const turns = async n => { for (let i = 0; i < n; i++) await new Promise(q => setImmediate(q)); };
    let held = null, letGo = null;
    A.hook = async (kind, when) => { if (!held && kind === 'rows-push' && when === 'before') { held = new Promise(res => { letGo = res; }); await held; } };
    E.act(() => { const St = E.state; E.toTrash('session', St.sessions.find(x => x.id === 's2')); St.sessions = St.sessions.filter(x => x.id !== 's2'); }, { undo: true });
    r.clock.t += 1500; A.fire();
    await turns(200);
    if (!held) return ['no write was held'];
    r.clock.t += 21000; A.fire(); await turns(200);
    await E.cloud.chain;
    if (!E.undoStep()) return ['Undo did nothing'];
    E.act(() => { E.state.draft.ex[0].sets[1].done = true; }, { inProgress: true });
    let once = true;
    A.hook = async (kind, when) => { if (once && kind === 'rows-push' && when === 'before') { once = false; B.edit(S2 => { S2.draft.ex[0].sets[2].done = true; }); await B.flush(); } };
    r.clock.t += 61000; await A.tick(); await A.sync();
    A.hook = null;
    if (once) return ['B saved no workout inside A\'s write'];
    for (let i = 0; i < 3; i++) { r.clock.t += 61000; await A.tick(); await A.sync(); await B.tick(); await B.sync(); }
    letGo(); await turns(200);
    await rounds(r, 4);
    return holds(r, 's2', 'log');
  },
  /* One session's note typed on two phones, neither having seen the other's: the later edit is kept on both and the
     clash is said, whichever phone syncs first (REV31-S4). */
  async 'a clash is said whichever phone syncs first'(dir, R) {
    const out = [];
    for (const laterFirst of [false, true]) {
      const r = await history({ dirs: [dir, dir], rows: R, name: acct(), strict: false, switched: true, script: [S6(0, 'check')] });
      const [A, B] = r.phones;
      A.off = true; B.off = true;
      await r.run(S6(1, 'note', { id: 's1', v: 'typed on B, earlier' }));
      r.clock.t += 60000;
      await r.run(S6(0, 'note', { id: 's1', v: 'typed on A, later' }));
      const [P, Q] = laterFirst ? [A, B] : [B, A];
      P.off = false; r.clock.t += 5000; await P.tick(); await P.sync();
      Q.off = false; r.clock.t += 5000; await Q.tick(); await Q.sync();
      await rounds(r);
      const tag = `${P.name} synced first: `;
      out.push(...holds(r, 's1', 'log', 'typed on A, later').map(x => tag + x));
      if (!toldOf(r, /edited on two devices/).length) out.push(tag + 'no phone said the clash');
    }
    return out;
  }
};
/* ---------- the one rule, wherever two copies of a record meet ---------- */
/* The ways two copies of a record meet once the rows decide (rowsrule.ts decides them all): B is the phone whose
   path decides, A the other side. `before` is agreed everywhere first. Then each step is made in turn, a minute
   apart: A's reach the account at once (on the rows, or once switched back on the documents), B's are made with no
   signal. Then B syncs and every phone catches up. The look at the switch meets only a change the documents made
   and the rows did not, so its case is the edge above. */
const MEET_PATHS = {
  async 'a row read in on the rows'(dir, R, before, steps) {
    const r = await history({ dirs: [dir, dir], rows: R, name: acct(), strict: false, switched: true, script: [...before, S6(0, 'check')] });
    return [r, r.phones[0], r.phones[1]];
  },
  async 'a phone crossing from its documents'(dir, R, before) {
    const r = await history({ dirs: [dir, dir], rows: R, name: acct(), strict: false, ...crossing(), script: [...before, S6(0, 'check')] });
    const [A, B] = r.phones;
    B.off = true;
    if (!(await A.switch())) return 'the account did not switch';
    await A.sync();
    return [r, A, B];
  },
};
const saidTwo = r => (toldOf(r, /edited on two devices/).length ? [] : ['no phone said the two edits']);
/** Each behaviour of the one rule, by the steps that stage it and what every phone then holds. */
const MEET_WAYS = {
  'a change made on one side only stands': {
    variants: [
      { steps: [[1, 'del', { id: 's1' }]], want: r => holds(r, 's1', 'trash') },
      { steps: [[1, 'note', { id: 's1', v: 'typed on B' }]], want: r => holds(r, 's1', 'log', 'typed on B') }
    ]
  },
  'an edit beats a delete made on the other side': {
    variants: [
      { steps: [[0, 'note', { id: 's1', v: 'the edit' }], [1, 'del', { id: 's1' }]], want: r => holds(r, 's1', 'log', 'the edit') },
      { steps: [[1, 'note', { id: 's1', v: 'the edit' }], [0, 'del', { id: 's1' }]], want: r => holds(r, 's1', 'log', 'the edit') }
    ]
  },
  'the later of two edits stands, and is said': {
    variants: [
      { steps: [[0, 'note', { id: 's1', v: 'typed on A, earlier' }], [1, 'note', { id: 's1', v: 'typed on B, later' }]], want: r => [...holds(r, 's1', 'log', 'typed on B, later'), ...saidTwo(r)] },
      { steps: [[1, 'note', { id: 's1', v: 'typed on B, earlier' }], [0, 'note', { id: 's1', v: 'typed on A, later' }]], want: r => [...holds(r, 's1', 'log', 'typed on A, later'), ...saidTwo(r)] }
    ]
  },
  // A session in Recently deleted on both, put back on both, and edited on one: the edit stands, whichever was put back later.
  'a copy only put back never beats an edit': {
    before: [S6(0, 'del', { id: 's1' })],
    variants: [
      { steps: [[0, 'restore', { id: 's1' }], [0, 'note', { id: 's1', v: 'edited on A' }], [1, 'restore', { id: 's1' }]], want: r => holds(r, 's1', 'log', 'edited on A') },
      { steps: [[1, 'restore', { id: 's1' }], [1, 'note', { id: 's1', v: 'edited on B' }], [0, 'restore', { id: 's1' }]], want: r => holds(r, 's1', 'log', 'edited on B') }
    ]
  }
};
/** Every behaviour of MEET_WAYS on every path of MEET_PATHS, as cases by name ("path: behaviour"). */
const MEETS = {};
for (const [path, open] of Object.entries(MEET_PATHS))
  for (const [way, W] of Object.entries(MEET_WAYS))
    MEETS[`${path}: ${way}`] = async (dir, R) => {
      const out = [];
      for (const [i, v] of W.variants.entries()) {
        const got = await open(dir, R, W.before || []);
        if (typeof got === 'string') { out.push(got); continue; }
        const [r, A, B] = got;
        B.off = true;
        for (const [p, op, more] of v.steps) {
          await r.run(S6(p, op, more));
          if (p === 0) await rounds(r, 3, [A]);
          r.clock.t += 60000;
        }
        B.off = false; r.clock.t += 5000; await B.tick(); await B.sync();
        await rounds(r);
        const errs = r.phones.flatMap(P => P.errors().filter(e => !/offline|unavailable|no answer|raced|Another device|^sync-kept|docs_frozen/.test(e)).map(e => `${P.name}: ${e}`));
        out.push(...[...v.want(r), ...errs].map(x => `variant ${i + 1}: ${x}`));
      }
      return out;
    };
const HERE = process.env.ROWS_SRC || ROOT;

/* The configurations of the histories a review sweeps, by name: how many phones, which is a tab of another, whether the
   rows decide from the start (switched), may be switched by a phone (switchable) or only by the daily check
   (noswitch), the clocks' skews, whether **Switch back** is one of the actions, and for a mixed fleet each phone's build
   ('this', the source tested, or 'docs', 2.78.2). */
const SWEEP_CFG = {
  two: { dirs: 2, switched: true }, three: { dirs: 3, switched: true },
  midway: { dirs: 2, cross: true }, midway3: { dirs: 3, cross: true },
  tabs: { dirs: 3, tabs: { 1: 0 }, switched: true }, tabsmid: { dirs: 3, tabs: { 1: 0 }, cross: true },
  skew: { dirs: 2, switched: true, skews: [0, -3600000, 0] }, skewmid: { dirs: 2, cross: true, skews: [0, 7200000, 0] },
  mix: { mixed: ['this', 'docs'] }, mixr: { mixed: ['docs', 'this'] }, mix3: { mixed: ['this', 'docs', 'this'] }, mixtabs: { mixed: ['this', 'this', 'docs'], tabs: { 1: 0 } }
};
/** The options of a strict history in configuration `cfg`, its phones on the source at `src` or, in a mixed fleet, on `docs()` (2.78.2). */
function cfgOpts(cfg, src, docs) {
  const o = SWEEP_CFG[cfg.replace(/^midst-/, '')];
  if (!o) throw new Error(`no configuration ${cfg}; the configurations: ${Object.keys(SWEEP_CFG).join(', ')}`);
  const base = o.mixed
    ? { dirs: o.mixed.map(x => (x === 'this' ? src : docs())), tabs: o.tabs, switchable: true, noswitch: true, update: src }
    : { dirs: Array(o.dirs).fill(src), tabs: o.tabs, switched: o.switched, ...(o.cross ? crossing() : {}), skews: o.skews };
  return { ...base, strict: true, midst: cfg.startsWith('midst-') };
}
/** The same actions with every phone on `src` and the rows deciding from the start: a script's own switch has nothing left to do. */
function rowsOpts(cfg, src, phones) {
  const o = SWEEP_CFG[cfg.replace(/^midst-/, '')] || {};
  return { dirs: Array(Math.max(phones, o.mixed ? o.mixed.length : o.dirs || 2)).fill(src), tabs: o.tabs, skews: o.skews, strict: true, switched: true, midst: cfg.startsWith('midst-') };
}
/** Where phone state `St` holds record `id`: the log, Recently Deleted, the open workout, or nowhere. */
function whereIn(St, id) {
  const out = [];
  for (const s of St.sessions.filter(x => x.id === id || x.id.startsWith(id + '-'))) out.push(`log ${s.id === id ? '' : s.id + ' '}${s.date} note=${JSON.stringify(s.notes)} sets=${s.ex.map(b => b.sets.map(x => x.r).join('.')).join('|')}`);
  for (const c of (St.cardio || []).filter(x => x.id === id)) out.push(`log (cardio) ${c.date} note=${JSON.stringify(c.note)}`);
  for (const t of St.trash.filter(x => x.id === id || x.id.startsWith(id + '-'))) out.push(`Recently Deleted ${t.id === id ? '' : t.id + ' '}${t.date}${t.at ? ' at=' + t.at : ' no moment'}${t.clash ? ' clash' : ''}`);
  if (St.draft && St.draft.id === id) out.push(`open workout ${St.draft.ex[0].sets.map(x => (x.done ? x.r : '-')).join(',')} date=${St.draft.date} note=${JSON.stringify(St.draft.notes || '')}`);
  return out.length ? out.join(' + ') : 'nowhere';
}

/** Every part, each a run of its own with a database of its own, as many at once as the machine has cores (four at most): what each printed, in order. */
async function everyPart() {
  const parts = ['decide', 'edges', 'tabs', 'walks', 'probes', 'mirror', 'cost', 'seeds', 'old', 'broken'];
  const said = new Map();
  let bad = 0, next = 0;
  const one = async () => {
    for (let i = next++; i < parts.length; i = next++) {
      const p = parts[i], t0 = Date.now();
      said.set(p, await new Promise(res => execFile('node', [__filename], { env: { ...process.env, ROWS_PART: p }, maxBuffer: 64 << 20 }, (e, out, err) => { if (e) bad++; res(`--- ${p} (${Math.round((Date.now() - t0) / 1000)} s)\n${out}${e && !/FAILED\s*$/.test(out) ? `FAIL ${p} stopped: ${String(err || e.message).slice(0, 400)}\n` : ''}`); })));
    }
  };
  await Promise.all(Array.from({ length: Math.min(4, os.cpus().length) }, one));
  for (const p of parts) process.stdout.write(said.get(p).replace(/^ALL PASS$/m, `${p}: every check passed`));
  console.log(bad ? `${bad} parts FAILED` : 'ALL PASS');
  process.exit(bad ? 1 : 0);
}

(async () => {
  if (!PART && !process.env.ROWS_CASE && !process.env.ROWS_SRC) return everyPart();
  const R = await rowsDb();
  if (part('mirror')) {
    {
      // The app's account code and the suites' database read the same columns of the list (a phone needs each to know a row).
      const asks = (/const LISTED = '([^']+)'/.exec(fs.readFileSync(path.join(ROOT, 'scripts', 'cloud-supabase.js'), 'utf8')) || [])[1];
      ok(asks === LIST, 'scripts/cloud-supabase.js reads the list with the columns the suites\' database gives a phone', { asks, LIST });
    }
    for (const name of Object.keys(CASES).filter(n => n.includes(process.env.ROWS_CASE || ''))) { const out = await CASES[name](ROOT, R); ok(out.length === 0, name, out.slice(0, 4)); }

    /* ---------- 2. what the rows never do ---------- */
    const script = (await history({ dirs: [ROOT, ROOT], seed: 77, steps: 50 })).script;
    const runs = {}, away = { R, name: acct(), missing: true };
    for (const [how, rows] of [['none', null], ['missing', away], ['rows', R]]) runs[how] = await history({ dirs: [ROOT, ROOT], rows, name: acct(), script, ...(how === 'rows' ? { strict: true, switched: true } : {}) });
    const logs = r => JSON.stringify(r.phones.map(P => r.phones[0].E.canon({ ...P.state(), undo: null })));
    ok(said(runs.rows).length === 0 && said(runs.none).length === 0, 'one history of 50 actions on two phones, with rows and without: the lifter\'s rules hold in both', [said(runs.rows), said(runs.none)]);
    ok(runs.rows.C.writes.length === 0, 'an account on its rows: the whole history writes no document', runs.rows.C.writes.length);
    {
      const r = runs.missing, [A, B] = r.phones, asked = r.C.calls, n = asked.length;
      ok(r.C.writes.length === 0 && asked.every(c => c.name === 'pull') && r.phones.every(P => P.E.cloud.status !== 'synced'), 'the same history while the server does not find the tables: no document written, nothing sent, and neither phone says it is saved', [r.C.writes.length, asked.filter(c => c.name !== 'pull').length, r.phones.map(P => P.E.cloud.status)]);
      r.clock.t += 5000; await A.pull(); await B.pull();
      ok(asked.length > n, 'and each phone goes on asking');
      const ids = P => P.state().sessions.map(s => s.id), before = [ids(A), ids(B)], put = P => new Set(P.state().trash.map(t => t.id)), out = [put(A), put(B)];
      away.missing = false;
      for (let i = 0; i < 4; i++) { r.clock.t += 60000; await A.pull(); await B.pull(); }
      const want = [...new Set([...before[0].filter(x => !out[1].has(x)), ...before[1].filter(x => !out[0].has(x))])];
      const kept = (await r.C.rows()).filter(x => x.kind === 'session' && x.body !== null && !(x.gone_saw !== null && x.gone_saw === x.t && x.gone_saw_dev === x.dev)).map(x => x.id).sort().join();
      ok(want.length > 3 && kept === ids(A).slice().sort().join() && want.every(x => ids(A).includes(x) && ids(B).includes(x)) && ids(A).slice().sort().join() === ids(B).slice().sort().join() && r.phones.every(P => P.E.cloud.status === 'synced') && r.C.writes.length === 0, 'once it finds them, every session either phone logged is on both and in the account, and still no document is written', { want: want.length, A: ids(A).length, B: ids(B).length, st: r.phones.map(P => P.E.cloud.status) });
    }
    ok(runs.none.C.calls.length === 0 && runs.none.phones.every(P => P.E.rowsDiag() === null), 'a backend that knows no rows is never asked');
    {
      const r = runs.rows, [A, B] = r.phones, from = r.C.calls.length;
      r.clock.t += 5000; await A.pull(); await B.pull();
      const idle = r.C.calls.slice(from);
      ok(idle.every(c => c.name === 'pull') && idle.length === 2, 'a sync with nothing changed asks the account for its layout once and writes no row', idle.map(c => c.who + ' ' + c.name));
      // No workout open on either phone first, so the one started here is the only one.
      for (const p of [0, 1]) await r.run({ p, op: 'discard' });
      await r.check();
      const at = r.C.calls.length;
      await r.run({ p: 0, op: 'start', id: 'kq', v: '2026-11-20' }); await r.run({ p: 0, op: 'tick', i: 0 }); await r.run({ p: 0, op: 'tick', i: 1 });
      const ticks = r.C.calls.slice(at).filter(c => c.who === 'A');
      ok(ticks.filter(c => c.name === 'push').length === 3 && ticks.filter(c => c.name === 'push').every(c => c.keys.join() === 'draft/draft') && !ticks.some(c => c.name === 'list' || c.name === 'digest'), 'a set ticked costs one write of the workout\'s row and no read of the rows', ticks.map(c => c.name + ' ' + c.keys.join()));
    }
  }

  /* ---------- 3. the cost at three years ---------- */
  if (part('cost')) {
    const clock = { t: Date.UTC(2026, 10, 22, 10) }, name = acct();
    const { accountOf } = require('./sim');
    const C = accountOf({ rows: { R, name } });
    const day = n => new Date(Date.UTC(2023, 10, 22) + n * 86400000).toISOString().slice(0, 10);
    const A = await phoneOf(ROOT, { name: 'A', clock, seed: 5 }).start(S => {
      for (let i = 0; i < 624; i++) S.sessions.push({ id: 'ses' + i.toString(36) + 'q7x2k', date: day(Math.floor(i * 1.75)), dayIdx: i % 4, dayName: 'Day ' + (1 + (i % 4)), notes: i % 9 ? '' : 'felt strong, slept well', ex: ['bench', 'backSquat', 'bbRow', 'dbCurl', 'cableFly', 'deadlift'].map((exId, k) => ({ exId, sets: [0, 1, 2].map(j => ({ w: 40 + ((i + k * 7) % 60), r: 6 + ((i + j) % 6), rir: 2 })) })) });
      for (let i = 0; i < 1000; i++) S.bodyweights.push({ id: 'bw' + i.toString(36) + 'm3p9z', date: day(i + 90), kg: 78 + (i % 40) / 10, demo: false });
      for (let i = 0; i < 150; i++) S.cardio.push({ id: 'car' + i.toString(36) + 'h4t8w', date: day(i * 7), kind: 'run', min: 20 + (i % 30), hr: null, when: 'solo', note: '', demo: false });
      S.settings.onboarded = true;
    });
    clock.t += 2000; await A.tick(); A.signIn(C);
    const t0 = Date.now(); await A.sync(); const first = Date.now() - t0;
    const rows = await C.rows(), notes = (A.ls.get(A.E.KEY + '.rownotes') ?? A.ls.get(A.E.KEY + '.rows') ?? '').length, log = (A.ls.get(A.E.KEY) || '').length;
    const pushes = C.calls.filter(c => c.name === 'push'), sent = rows.reduce((n, r) => n + (r.body ? r.body.length : 0), 0);
    ok(CLEAN.test(diag(A).line), `three years of training (624 sessions, 1,000 weigh-ins, 150 cardio entries): ${rows.length} rows written in ${pushes.length} writes, ${Math.round(sent / 1024)} KB of copies, ${first} ms here; the first check is clean`, diag(A));
    ok(notes > 0 && notes <= 150000, `the notes the phone keeps of them are ${Math.round(notes / 1024)} KB (150 KB at most), beside a log of ${Math.round(log / 1024)} KB`, notes);
    ok(pushes.every(c => c.n <= 200), 'no write holds more than 200 rows');
    const from = C.calls.length; clock.t += 5000; const t1 = Date.now(); await A.pull(); const idle = Date.now() - t1;
    ok(C.calls.slice(from).every(c => c.name === 'pull') && C.calls.length - from === 1, `a sync with nothing changed then asks once for the layout and writes nothing (${idle} ms here for the whole sync)`, C.calls.slice(from).map(c => c.name));
    const B = await phoneOf(ROOT, { name: 'B', clock, seed: 6 }).start(); B.signIn(C); const at = C.calls.length; await B.sync();
    const b = C.calls.slice(at).filter(c => c.who === 'B');
    ok(b.filter(c => c.name === 'pull').length <= Math.ceil((rows.length + 1) / 500) + 4 && B.state().sessions.length === 624 && pushesOf(C, 'B', at).every(k => k.startsWith('device/')), `a second phone reads the account in ${b.filter(c => c.name === 'pull').length} reads, 500 rows at most each, and sends only its own device row`, b.map(c => c.name + ':' + c.n));
    // Then what a phone asks and writes (the design's part 2, 11).
    {
      await A.settle();
      const num = () => A.E.rowsNumbers();
      clock.t += 5000; await A.sync();
      let n0 = num(), c0 = C.calls.length;
      clock.t += 5000; await A.pull();
      let n1 = num();
      const idle = C.calls.slice(c0);
      ok(idle.length === 1 && idle[0].name === 'pull' && n1.pullBytes - n0.pullBytes < 1024, `a sync with nothing changed: one request, ${n1.pullBytes - n0.pullBytes} characters back (under 1 KB)`, idle.map(c => c.name));
      n0 = num(); c0 = C.calls.length;
      A.edit(S => { S.sessions[5].notes = 'edited once the rows decide'; }); clock.t += 1500; await A.tick(); await A.flush();
      n1 = num();
      const ed = C.calls.slice(c0);
      ok(ed.filter(c => c.name === 'push').length === 1 && n1.pushBytes - n0.pushBytes < 4096, `one edited session sent: ${ed.map(c => c.name).join(', ')}, the write ${n1.pushBytes - n0.pushBytes} characters (about 2 KB), its pass ${n1.ms} ms here`, ed.map(c => c.name));
      A.edit(S => { S.draft = { id: 'kcost', date: '2026-11-22', ex: [{ exId: 'bench', sets: [{ w: 100, r: 5, rir: 2, done: false }, { w: 100, r: 5, rir: 2, done: false }, { w: 100, r: 5, rir: 2, done: false }] }] }; });
      clock.t += 1500; await A.tick(); await A.flush();
      n0 = num(); c0 = C.calls.length;
      const tt = Date.now();
      A.edit(S => { S.draft.ex[0].sets[0].done = true; }); clock.t += 1500; await A.tick(); await A.flush();
      const tickMs = Date.now() - tt;
      n1 = num();
      const tk = C.calls.slice(c0);
      ok(tk.filter(c => c.name === 'push').length === 1 && tk.filter(c => c.name === 'push')[0].keys.join() === 'draft/draft', `one set ticked: ${tk.map(c => c.name).join(', ')}, the workout's row ${n1.pushBytes - n0.pushBytes} characters, ${tickMs} ms here from the tick to its write's answer`, tk.map(c => c.keys));
      ok(n1.table <= 150000, `the table of the rows' notes is ${Math.round(n1.table / 1024)} KB (150 KB at most), the small key ${Math.round(n1.small / 1024 * 10) / 10} KB`, n1);
    }
  }

  /* ---------- 4. histories from seeds ---------- */
  if (part('seeds')) {
    const N = Number(process.env.ROWS_SEEDS || 40), plain = Number(process.env.ROWS_SEEDS || 40) * 3;
    const tally = async (count, from, n, rows) => {
      let bad = 0, first = null, hit = {}, acts = 0, rounds = 0;
      for (let seed = from; seed < from + count; seed++) {
        const r = await history({ dirs: Array(n).fill(ROOT), seed, steps: 60, rows, name: rows ? acct() : undefined, skews: seed % 3 === 0 ? [0, -40000, 90000] : [0, 0, 0], ...(rows ? { strict: true, switched: true } : {}) });
        acts += r.script.length; rounds += r.counts.rounds;
        for (const k of Object.keys(r.known)) hit[k] = (hit[k] || 0) + 1;
        if (said(r).length) { bad++; if (!first) first = { seed, n, said: said(r).slice(0, 2), script: told(r.script).slice(0, 500) }; }
      }
      return { bad, first, hit, acts, rounds };
    };
    const t0 = Date.now();
    const a = await tally(N, 1, 2, R), b = await tally(Math.ceil(N / 2), 3001, 3, R);
    ok(a.bad === 0 && b.bad === 0, `${N} histories on two phones and ${Math.ceil(N / 2)} on three, with rows, ${a.acts + b.acts} actions, checked ${a.rounds + b.rounds} times: the lifter's rules hold and the rows say what the log says (${Math.round((Date.now() - t0) / 1000)} s)`, a.first || b.first);
    const t1 = Date.now();
    const c = await tally(plain, 10001, 2, null), d = await tally(Math.ceil(plain / 2), 13001, 3, null);
    ok(c.bad === 0 && d.bad === 0, `${plain} histories on two phones and ${Math.ceil(plain / 2)} on three, documents alone, ${c.acts + d.acts} actions: the lifter's rules hold (${Math.round((Date.now() - t1) / 1000)} s)`, c.first || d.first);
    /* Strict histories with the rows deciding, the lifter acting now and then inside one of the phone's own requests
       (before the account applies it or after): what was done while the account answered is never lost. */
    const t2 = Date.now();
    let e = 0, efirst = null;
    for (let seed = 20001; seed < 20001 + N; seed++) {
      const r = await history({ dirs: [ROOT, ROOT], seed, steps: 60, rows: R, name: acct(), strict: true, switched: true, midst: true });
      if (said(r).length) { e++; if (!efirst) efirst = { seed, said: said(r).slice(0, 2), script: told(r.script).slice(0, 500) }; }
    }
    ok(e === 0, `${N} strict histories on two phones with the lifter acting while a request is on its way: the lifter's rules hold (${Math.round((Date.now() - t2) / 1000)} s)`, efirst);
    const hit = {}; for (const t of [a, b, c, d]) for (const k of Object.keys(t.hit)) hit[k] = (hit[k] || 0) + t.hit[k];
    console.log('     what the documents cannot decide, met and not failed: ' + (Object.keys(hit).map(k => `${k} (${hit[k]} histories)`).join('; ') || 'none'));
  }

  /* ---------- 5. the histories find what the reviews found, and fail on a rule broken ---------- */
  if (part('old')) {
    const cases = JSON.parse(fs.readFileSync(path.join(__dirname, 'sim-cases.json'), 'utf8'));
    let old = null;
    try { old = sourceAt(OLD); } catch (e) { ok(false, 'the source of 2.76 could not be read from git', String((e && e.message) || e).slice(0, 300)); }
    for (const c of cases.filter(x => !x.on)) {
      const now = await history({ dirs: [ROOT, ROOT], script: c.script });
      ok(said(now).length === 0, `${c.name}: right on this build (${told(c.script)})`, said(now));
      if (!old) continue;
      const was = await history({ dirs: [old, old], script: c.script });
      ok(was.fails.some(f => f.rule === c.rule), `the same history on the source of 2.76 fails the rule "${c.rule}": the histories find ${c.found}`, was.fails);
    }
    {
      /* The strict rules, calibrated: what the rows must keep once they decide fails on the build before them, each
         kept case by the rule it names and the seeds by themselves (two phones, with rows, as on V's account). */
      let docs = null;
      try { docs = sourceAt(DOCS_DECIDE); } catch (e) { ok(false, 'the source of 2.78.2 could not be read from git', String((e && e.message) || e).slice(0, 300)); }
      for (const c of cases.filter(x => x.on === '2.78')) {
        const now = await history({ dirs: [ROOT, ROOT], rows: R, name: acct(), strict: true, switched: true, script: c.script });
        ok(said(now).length === 0, `${c.name}: right on this build once the rows decide (${told(c.script)})`, said(now));
        if (!docs) continue;
        const was = await history({ dirs: [docs, docs], rows: R, name: acct(), strict: true, script: c.script });
        ok(was.fails.some(f => f.rule === c.rule), `${c.name}: on the source of 2.78.2 it fails the rule "${c.rule}" (${told(c.script)}): the strict histories find ${c.found}`, was.fails);
      }
      if (docs) {
        const rules = {}; let bad = 0;
        for (let seed = 1; seed <= 20; seed++) for (const n of [2, 3]) {
          const r = await history({ dirs: Array(n).fill(docs), seed: seed + (n === 3 ? 5000 : 0), steps: 60, rows: R, name: acct(), strict: true });
          if (r.fails.length) bad++;
          for (const f of r.fails) rules[f.rule] = (rules[f.rule] || 0) + 1;
        }
        ok(bad >= 3 && rules.sets > 0 && rules.date > 0, `40 strict histories from seeds on the source of 2.78.2 (20 on two phones, 20 on three): ${bad} fail a lifter's rule (${Object.keys(rules).map(k => k + ' ' + rules[k]).join(', ')})`, rules);
      }
    }
    {
      let docs = null;
      try { docs = sourceAt(DOCS_DECIDE); } catch (e) { ok(false, 'the source of 2.78.2 could not be read from git', String((e && e.message) || e).slice(0, 300)); }
      /* A phone on 2.78.2 holds the account, the documents deciding, and this build signs in beside it. This build asks
         the account for its own level before it writes (raiseLevel), so the older phone stops, says to update and
         writes nothing more, its log kept. Updated, what it did while stopped stands on both phones beside what this
         build did: 2.78.2 keeps no moment of a deletion, and its entries of Recently deleted, read here, are no edit
         (REV38-2), so a restore, an Undo of the delete and a Delete for good made on this build stand, nothing is said,
         and nothing more is written once the two agree. */
      const S = (p, op, more) => ({ p, op, ...more });
      const MIX = {
        'a restore after the older phone deleted another': [[S(1, 'del', { id: 's2' }), S(0, 'del', { id: 's1' }), S(1, 'restore', { id: 's2' })], 'log'],
        'a restore after the older phone synced': [[S(1, 'del', { id: 's2' }), S(1, 'sync'), S(0, 'sync'), S(1, 'restore', { id: 's2' })], 'log'],
        'an Undo of the delete after a setting changed on the older phone': [[S(1, 'del', { id: 's2' }), S(0, 'set', { v: 'renamed on A' }), S(1, 'undo')], 'log'],
        'a Delete for good after the older phone synced': [[S(1, 'del', { id: 's2' }), S(1, 'sync'), S(0, 'sync'), S(1, 'forgood', { id: 's2' })], 'nowhere']
      };
      for (const [name, [script, want]] of docs ? Object.entries(MIX) : []) {
        const r = await history({ dirs: [docs, ROOT], rows: R, name: acct(), script: [] });
        const O = r.phones[0], out = [];
        const byOld = () => r.C.writes.filter(x => x.who === 'A').length + r.C.calls.filter(c => c.who === 'A' && c.name === 'push').length;
        const was = byOld();
        for (const x of script) await r.run(x);
        await rounds(r, 2);
        if (O.E.cloud.status !== 'offline' || !/^Update the app/.test(O.E.cloud.err || '')) out.push(`the phone on 2.78.2 reads "${O.E.cloud.status}: ${O.E.cloud.err}", not that it must be updated`);
        if (byOld() !== was) out.push(`the phone on 2.78.2 wrote to the account ${byOld() - was} times once this build had signed in`);
        // Updated, the same phone with what it kept.
        const U = await phoneOf(ROOT, { name: 'A', clock: r.clock, storage: O.ls, seed: 201 }).start();
        U.signIn(r.C); r.phones[0] = U;
        await r.check();
        const n = r.C.writes.length;
        await rounds(r, 2);
        out.push(...said(r), ...holds(r, 's2', want), ...(r.C.writes.length > n ? [`${r.C.writes.length - n} more documents written once both phones agreed`] : []));
        ok(out.length === 0, `a phone on 2.78.2 beside this build stops, and updated, ${name} stands on both phones (${told(script)})`, out.slice(0, 4));
      }
    }
    if (old) {
      // Not only the kept cases: histories written from seeds find losses on 2.76 by themselves.
      let bad = 0; const rules = {};
      for (let seed = 1; seed <= 40; seed++) { const r = await history({ dirs: [old, old], seed, steps: 60 }); if (r.fails.length) bad++; for (const f of r.fails) rules[f.rule] = (rules[f.rule] || 0) + 1; }
      ok(bad >= 5 && rules.held > 0 && rules.back > 0, `40 histories from seeds on the source of 2.76: ${bad} fail a lifter's rule (${Object.keys(rules).map(k => k + ' ' + rules[k]).join(', ')}); the same seeds are clean on this build (part 4)`, rules);
    }
  }
  if (part('decide')) {
    /* ---------- 6. the rows decide ---------- */
    for (const name of Object.keys(DECIDE)) { if (process.env.ROWS_CASE && !name.includes(process.env.ROWS_CASE)) continue; const out = await decideCases(HERE, R, [name]); ok(out.length === 0, `the rows decide: ${name}`, out.slice(0, 3)); }
    for (const [name, f] of Object.entries(EDGE)) { if (process.env.ROWS_CASE && !name.includes(process.env.ROWS_CASE)) continue; const out = await f(HERE, R).catch(e => ['crashed: ' + String((e && e.stack) || e).slice(0, 300)]); ok(out.length === 0, `the rows decide: ${name}`, out.slice(0, 4)); }
    for (const [name, f] of Object.entries(MEETS)) { if (process.env.ROWS_CASE && !name.includes(process.env.ROWS_CASE)) continue; const out = await f(HERE, R).catch(e => ['crashed: ' + String((e && e.stack) || e).slice(0, 300)]); ok(out.length === 0, `the one rule where copies meet, ${name}`, out.slice(0, 4)); }
    if (process.env.ROWS_SRC) { console.log(fails.length ? `${fails.length} failed on ${HERE}` : 'ALL PASS'); process.exit(fails.length ? 1 : 0); }
  }
  if (part('edges')) {
    /* A copy of the rows' modules with one rule of the edges broken fails its case. */
    const CASES_ALL = { ...EDGE, ...MEETS };
    const BROKEN_EDGE = [
      ['a copy is sent with the time of the pass, not the time of the change', `  const t = cloud.recAt[m.doc]?.[m.rk];
  return t !== undefined && t > 0 ? t : 0;`, `  return Date.now();`, ['a row read in on the rows: the later of two edits stands, and is said']],
      ['a copy the account holds as this phone does weighed by its time here', `    restoresKept(parts, (doc, list, x) => heldWith(remote[doc]?.data, remote[doc]?.rt ?? null, list, x));`, `    restoresKept(parts, () => undefined);`, ['a deletion half landed stands against a copy changed and changed back unseen']],
      ['a put-back read from the Recently deleted agreed alone', `      return ids.has(id) && there.has(id);`, `      return ids.has(id);`, ['a record deleted for good never comes back from a phone whose deletion met an edit']],
      ['two tabs\' copies of a session with no row ids joined set by set', `    if (!o.ex.every(e => e.sets.every(x => typeof x.rid === 'string'))) continue;\n`, ``, ['two tabs editing a session from before row ids never hold its sets twice']],
      ['a Finish\'s session and workout row sent after the rest', `  return [...first, d, ...out.filter(r => keyOf(r.kind, r.id) !== closed)];`, `  return [...out.filter(r => keyOf(r.kind, r.id) !== closed), d, ...first];`, ['a workout finished with more than a push of rows waiting goes with its session in the first push']],
      ['two deletions of one record decided by its version alone, not by their marks', `    if (x.marks) return later(x.mineVer, x.theirsVer) || markLater(x.marks.mine, x.marks.theirs) ? KEEP : TAKE;`, ``, ['two deletions of one session on two days agree on one entry and stop writing']],
      ['a record\'s copy read from the last document the look read, not from all of them', `    const sides = d.id === 'draft' ? new Map<string, DocSide>() : docSides(d.id, D);\n`, `    const sides = d.id === 'draft' ? new Map<string, DocSide>() : docSides(d.id, D);\n    out.copies.clear();\n`, ['what a phone still on the documents moved or deleted just before the switch crosses once']],
      ['a first sign-in that counts only sessions as the lifter\'s', `  if (!madeHere(state)) {\n    setState(normalize({ ...theirs, draft: draftCopy(T) }));`, `  if (!state.sessions.length) {\n    setState(normalize({ ...theirs, draft: draftCopy(T) }));`, ['a first sign-in keeps a routine and a lift built on the phone']],
      ['demo data joined at a first sign-in', `  const mine = normalize({ ...state, draft: null });\n  stripDemo(mine); // demo data never goes into an account\n`, `  const mine = normalize({ ...state, draft: null });\n`, ['a first sign-in puts no demo data into the account']],
      ['the next workout sent over the account\'s once a held one closes', `    return M ? draftWay(null, M, T, { ...W, held: null }) : way(T, false, { held: null });`, `    return M ? way(M, true, { held: null }) : way(T, false, { held: null });`, ['a workout kept on its own phone, then the next one, never takes the other phone\'s']],
      ['a crossing that gives every record the row\'s time', `!MIRRORED.has(m.kind) || !inStep(m, h)) continue;`, `!MIRRORED.has(m.kind)) continue;`, ['a later edit made before a phone crossed beats an earlier one', 'an edit kept against Delete for good reaches the account once']],
      ['a copy in Recently deleted read as live at a crossing', `  const mineLive = x.mine === 'log',\n    theirsLive = x.theirs === 'log';`, `  const mineLive = x.mine !== 'good',\n    theirsLive = x.theirs !== 'good';`, ['an edit made elsewhere beats a delete made before a phone crossed']],
      ['the small key forgotten only through what the rows\' sync registered', `  prefDel(ROWS_KEY);\n  prefDel(NOW_KEY);\n`, `  prefDel(ROWS_KEY);\n`, ['a phone opened with its save unreadable leaves the other phone\'s workout open']],
      ['a copy kept or joined timed as now', `  const at = over + 1;\n`, `  const at = Math.max(laterThanSeen(Date.now()), over + 1);\n`, ['a copy kept over a later one never beats an edit made after it elsewhere']],
      ['a refused request\'s rows taken off the writes waiting for an answer', `      for (const [k, o] of was)\n        if (o) W.out[k] = o;\n        else delete W.out[k];\n`, `      for (const [k] of was) delete W.out[k];\n`, ['a write that lands late after a refused request never undoes the lifter\'s Undo']],
      ['a write\'s answer that names a copy replaced decided by its own branch', `    const d = rule(m, was, prev, W);\n`, `    const d = putBack(m, was) ? ({ v: 'take', clash: false } as const) : ({ v: 'keep', clash: true } as const);\n`, ['a write taken over a copy the phone had not seen is decided by the one rule']],
      ['a copy Undo\'s own reading put aside of a record it places left in Recently deleted', `(t.id === id || aside(t))`, `(t.id === id)`, ['Undo of a delete after a move elsewhere leaves no copy in Recently deleted']],
      ['a copy put aside that the step itself moved read as Undo\'s own', `asideOf(t, id) && ![pre, post, state].some(S => S.trash.some(x => x.id === t.id));`, `asideOf(t, id) && !state.trash.some(x => x.id === t.id);`, ['Undo of an action on a copy put aside brings it back after the session changed elsewhere']],
      ['a take rebuilding Recently deleted without each entry\'s moment', `            ...(typeof at === 'number' && Number.isFinite(at) && at > 0 ? { at } : {})\n`, ``, ['a take keeps the moment of every deletion, and the limit drops the oldest']],
      ['an Undo that takes back nothing leaving the log changed in memory', `    setState(normalize(parseJson(was)));\n`, ``, ['two tabs beside another phone stop writing once every copy agrees']],
      ['a rows pass that decides while the other tab\'s documents are being read', `  if (other === 'reading') return false;`, `  if (other === 'reading') return true;`, ['a tab behind as it comes back decides and sends nothing on its older log']],
      ['a start with the log\'s database refused read as any other start', `    device.away = inDbHere();`, `    device.away = false;`, ['a start with the log\'s database refused writes nothing and loses nothing']],
      ['the log moved in again after its database was gone, with the notes of the log it held', `        notesBack();\n`, ``, ['a phone whose log\'s database is gone, localStorage kept, loses nothing the account holds']],
      ['an entry of Recently deleted beside its copy always read as the deletion', `    if (!c || c.t === undefined || typeof at !== 'number' || !(c.t > at)) return true;`, `    return true;`, ['a restore stands against an older deletion its documents still hold']],
      ['the moment of a deletion compared as an edit', `.filter(k => f[k] !== undefined && !givenUnit(f, k) && !deletedAt(f, k))`, `.filter(k => f[k] !== undefined && !givenUnit(f, k))`, ['the moment of a deletion is no edit, at a crossing and between two phones']],
      ['the account\'s moment of a deletion never taken by a phone in step with its row', `  if (!m || m.place !== 'trash' || placeOf(X) !== 'trash' || m.s !== X.s) return;`, `  return;`, ['the moment of a deletion is no edit, at a crossing and between two phones']],
      ['a write\'s answer that holds another copy only noted', `    if (g.X['took'] !== true || g.body !== undefined) {`, `    if (g.X['took'] !== true) {`, ['a delete written over an edit it had not seen keeps the edit']],
      ['a losing workout copy kept whatever it changed', [[`    const k = changedSince(d.join.copy, d.join.agreed) ? joinClosed(d.join.copy, d.join.agreed) : null;`, `    const k = joinClosed(d.join.copy, d.join.agreed);`], [`  if (d.lost && changedSince(d.lost.copy, d.lost.agreed))`, `  if (d.lost)`]], null, ['a discarded workout never comes back as a session']],
      ['Undo not told of a copy the rule replaced', `    if (d.v === 'keep' && d.clash && h) lostOf(lost, g.k, h.s, g.body);\n`, ``, ['Undo after a clash goes back to the other phone\'s copy']],
      ['a write with no answer waited for for good', `      else o.lost = true;\n`, ``, ['a write with no answer, then taken back, leaves nothing unsent']],
      ['a write with no answer forgotten at the next read', `      else o.lost = true;\n`, `      else delete W.out[k];\n`, ['a write that lands after the next read never undoes what the lifter did since']],
      ['a copy in Recently deleted sent over a write that may still land with the note\'s version', `  return h && h.s === m.s && !lost ?`, `  return h && h.s === m.s ?`, ['a write that lands after the next read never undoes what the lifter did since']],
      ['a write superseded looked at only where the log or the notes hold its record', `  for (const k in W.out) if (W.out[k]?.lost) keys.add(k);\n`, ``, ['a write that lands after the next read never undoes what the lifter did since']],
      ['a record gone for good not marked over a write that may still land', `  if (!m && lost) {`, `  if (false) {`, ['a write that lands after the next read never undoes what the lifter did since']],
      ['a copy taken whole, the names the app kept dropped', `      if (i >= 0) L[i] = keptOn(data, L[i]);`, `      if (i >= 0) L[i] = data;`, ['a machine name the app kept is no one\'s edit']],
      ['the app\'s own write read as an edit', `(!!h && placeOf(h) === theirs && X.t === h.t && X.dev === h.dev) || asNote`, `asNote`, ['a machine name the app kept is no one\'s edit']],
      ['a field both phones changed in a join taken from this phone\'s copy whatever the times', `  const joined = mergeSession(base, have, T, theirsLater, stat);`, `  const joined = mergeSession(base, have, T, false, stat);`, ['the later edit of a session lately a workout is kept, and said']],
      ['a field both phones changed in a join left unsaid', `        sd.clashes += stat.conflicts;\n`, ``, ['the later edit of a session lately a workout is kept, and said']],
      ['a first sign-in\'s join sent with no time of its own', `  stampAll();\n`, ``, ['a first sign-in keeps a record the account deleted for good and saves it']],
      ['nothing deleted for good sent once the rows decide', `    if (!h || placeOf(h) === 'good') return null;\n    // Gone from the log and from Recently deleted:`, `    if (true) return null;\n    // Gone from the log and from Recently deleted:`, ['Recently deleted\'s limit is the same on every phone and in the account']],
      ['a clash the rule finds left unsaid', `    if (d.clash) sd.clashes++;\n`, ``, ['a clash is said whichever phone syncs first']]
    ];
    if (!process.env.ROWS_CASE)
      for (const [name, from, to, which] of BROKEN_EDGE) {
        let out = [];
        const dir = brokenCopy(name, from, to);
        try { for (const c of which) out.push(...(await CASES_ALL[c](dir, R))); } catch (e) { out = ['crashed: ' + String((e && e.message) || e).slice(0, 120)]; }
        ok(out.length > 0, `the edges fail on the rows' modules with one rule broken: ${name}`, 'nothing failed');
        fs.rmSync(dir, { recursive: true, force: true });
      }
    /* The one rule broken once, in rowsrule.ts alone: what it decides then fails on every path where two copies meet,
       together, so no path keeps a copy of the rule. On the rows a row is read in only once it changed, so a change on
       one side alone is decided there where the account's row moved by the app's own writes. */
    const ON_ALL = way => Object.fromEntries(Object.keys(MEET_PATHS).map(p => [p, [`${p}: ${way}`]]));
    const BROKEN_RULE = [
      ['the other side\'s copy read as changed where it is the one agreed', `  if (x.theirsAsAgreed) return KEEP;\n`, ``, { ...ON_ALL('a change made on one side only stands'), 'a row read in on the rows': ['a machine name the app kept is no one\'s edit'] }],
      ['a delete beats an edit', `  if (mineLive !== theirsLive) return mineLive ? KEEP : TAKE;`, `  if (mineLive !== theirsLive) return mineLive ? TAKE : KEEP;`, ON_ALL('an edit beats a delete made on the other side')],
      ['the earlier of two edits stands', `  return later(x.theirsVer, x.mineVer) ? { v: 'take', clash: true } : { v: 'keep', clash: true };`, `  return later(x.mineVer, x.theirsVer) ? { v: 'take', clash: true } : { v: 'keep', clash: true };`, ON_ALL('the later of two edits stands, and is said')],
      ['two edits left unsaid', `  return later(x.theirsVer, x.mineVer) ? { v: 'take', clash: true } : { v: 'keep', clash: true };`, `  return later(x.theirsVer, x.mineVer) ? { v: 'take', clash: false } : { v: 'keep', clash: false };`, ON_ALL('the later of two edits stands, and is said')],
      ['a copy only put back read as an edit', `  if (x.mineBack && theirsLive && !x.theirsBack) return TAKE;\n  if (x.theirsBack && mineLive && !x.mineBack) return KEEP;\n`, ``, ON_ALL('a copy only put back never beats an edit')]
    ];
    const appText = new Map(fs.readdirSync(path.join(ROOT, 'src', 'app')).filter(f => /\.ts$/.test(f)).map(f => [f, fs.readFileSync(path.join(ROOT, 'src', 'app', f), 'utf8')]));
    if (!process.env.ROWS_CASE)
      for (const [name, from, to, paths] of BROKEN_RULE) {
        const holds = [...appText].filter(([, t]) => t.includes(from)).map(([f]) => f);
        ok(holds.length === 1 && holds[0] === 'rowsrule.ts', `the rule broken is held in rowsrule.ts alone: ${name}`, holds);
        const dir = brokenCopy(name, from, to);
        for (const [p, cases] of Object.entries(paths)) {
          let out = [];
          try { for (const c of cases) out.push(...(await CASES_ALL[c](dir, R))); } catch (e) { out = ['crashed: ' + String((e && e.message) || e).slice(0, 120)]; }
          ok(out.length > 0, `the one rule broken once fails on every path: ${name}, on ${p}`, 'nothing failed');
        }
        fs.rmSync(dir, { recursive: true, force: true });
      }
  }
  if (part('decide')) {
    {
      // Each phone of an account switched to its rows says nothing of a clash where two phones made the same change.
      const r = await history({ dirs: [ROOT, ROOT], rows: R, name: acct(), strict: true, switched: true, script: [S6(0, 'off'), S6(1, 'off'), S6(0, 'note', { id: 's1', v: 'same' }), S6(1, 'note', { id: 's1', v: 'same' }), S6(0, 'on'), S6(1, 'on'), S6(0, 'check')] });
      const clash = r.phones.flatMap(P => P.toasts).filter(t => /edited on two devices/.test(t));
      ok(said(r).length === 0 && clash.length === 0, 'the same change made on two phones is no clash, and nothing is said', { said: said(r), clash });
    }
    {
      // A workout kept on this phone while the account holds another counts as not yet saved: "Sign out" and the rest send it first.
      const r = await history({ dirs: [ROOT, ROOT], rows: R, name: acct(), strict: true, switched: true, script: [S6(0, 'start', { id: 'k1', v: '2026-11-20' }), S6(1, 'start', { id: 'k2', v: '2026-11-20' }), S6(1, 'tick', { i: 0 }), S6(0, 'check')] });
      const held = r.phones.filter(P => ((P.rowNow() || {}).held || null) !== null);
      ok(held.length === 1 && held[0].E.hasUnsent() === true, 'a workout kept on its own phone counts as not yet saved there', held.map(P => P.name));
    }
    {
      // An account whose rows decide and whose layout then asks for a newer build: the phone stops and says to update, and sends nothing more.
      const name = acct();
      const r = await history({ dirs: [ROOT, ROOT], rows: R, name, outside: true, strict: true, switched: true, script: [S6(0, 'check')] });
      const [A] = r.phones;
      const L = JSON.parse((await r.C.rows()).find(x => x.kind === 'meta' && x.id === 'layout').body);
      await R.call(name, 'records', 'push', [[{ kind: 'meta', id: 'layout', body: JSON.stringify({ ...L, level: LEVEL + 1, gen: L.gen + 1 }), t: r.clock.t + 1000, dev: 'dev-new', a: 0 }]]);
      await r.run(S6(0, 'note', { id: 's1', v: 'typed after the account asked for more' }));
      await A.sync();
      const row = (await r.C.rows()).find(x => x.kind === 'session' && x.id === 's1');
      ok(A.E.cloud.status === 'offline' && A.E.cloud.err === A.E.ROWS_UPDATE && !/typed after/.test(row.body) && A.state().sessions.find(x => x.id === 's1').notes === 'typed after the account asked for more', 'once the rows decide, an account that asks for a newer build stops the phone, which says to update and keeps what it typed', { status: A.E.cloud.status, err: A.E.cloud.err, row: row.body.slice(0, 80) });
    }
    const lockCase = async dir => {
      // A tab frozen in the background while it holds the rows' lock never stops the other tab from saving: it waits LOCK_MS, then saves.
      const name = acct();
      const r = await history({ dirs: [dir, dir], tabs: { 1: 0 }, rows: R, name, strict: true, switched: true, script: [S6(0, 'check')] });
      const [A, B] = r.phones;
      let froze = false;
      A.hook = async (kind, when) => { if (!froze && kind === 'rows-pull' && when === 'before') { froze = true; A.freeze(); } };
      // Not waited for: the tab's own request waits until it is thawed.
      const aGoing = r.run(S6(0, 'note', { id: 's1', v: 'typed in the tab that froze' }));
      for (let i = 0; i < 2000 && !froze; i++) await new Promise(q => setImmediate(q));
      A.hook = null;
      if (!froze) return ['the first tab never froze in its pass'];
      B.edit(S => { S.sessions.find(x => x.id === 's2').notes = 'typed in the other tab'; });
      const going = B.flush();
      // The phone's clock on, its timers fired, until the sync that waited for the lock has saved (each wait is LOCK_MS).
      let done = false;
      void going.then(() => { done = true; });
      for (let i = 0; i < 12 && !done; i++) { r.clock.t += 6000; B.fire(); for (let j = 0; j < 200 && !done; j++) await new Promise(q => setImmediate(q)); }
      const row = (await r.C.rows()).find(x => x.kind === 'session' && x.id === 's2');
      const out = [];
      if (!done || !row || !/typed in the other tab/.test(row.body)) out.push('the other tab did not save while the frozen tab held the lock: ' + JSON.stringify({ done, row: row && row.body.slice(0, 60), status: B.E.cloud.status, errors: B.errors().slice(-3), note: B.state().sessions.find(x => x.id === 's2').notes }));
      A.thaw();
      await aGoing;
      await r.check();
      out.push(...said(r));
      return out;
    };
    {
      const out = await lockCase(ROOT);
      ok(out.length === 0, 'a tab frozen holding the rows\' lock never stops the other tab from saving', out.slice(0, 3));
      const dir = brokenCopy('the lock waited for without end', `    stop.abort();\n`, ``);
      const bad = await lockCase(dir).catch(e => ['crashed ' + e.message]);
      ok(bad.length > 0, 'the case fails with the lock waited for without end', 'nothing failed');
      fs.rmSync(dir, { recursive: true, force: true });
    }
  }
  if (part('tabs')) {
    /* The rows' rules that need a whole sequence of taps, each shown by a script of tests/repro/ that passes here and
       fails with the rule broken. Run two at a time, as tests/integrity.js runs its scripts: one after another they took
       this suite past its 15 minutes on GitHub.
       - From 2.91 one rule holds what each check did before (gate.ts): one copy of the app does account work at a time,
         under one lock that a copy frozen holding it gives up after 10 s, and every step checks the gate mark before
         each request and after each answer and commits only while it holds, so a step overtaken by the other tab's
         commit, a sign-out or a sign-in writes and takes in nothing it read before and starts again from the notes as
         stored. The scripts that showed each check: two tabs, one frozen mid-pass and shown again once the other's pass
         moved the notes on (paced walks 80 and 137; NEW-309); a pass or a refused push answered after the other tab
         signed out and in (rows_digest, rows_draft_stale; RC60-2, RC62-1); a pass resumed after
         the other tab saved (frozen_pass, sign walk 10039; RC60-5); a push answered after the other tab signed out, or
         out and in (rows_push_kept, rows_pass_moved; RC59-2, RC60-4, RC61-1). Each fails with the gate turned off, and
         those whose overtaking commit is a pass's own fail with commits that move no mark.
       - A tab signed in while the other, shown, signed in, crossed and made a change (sign walk 38; NEW-313), and a send
         in two pushes answered late (rows_parts): kept, and no longer reachable with the gate and the lock both off.
       - A row read before the copy its note holds is left to a later read, and the lifter's change since stands
         (paced walk 40, rows_skip): kept, and no longer reached with `heldLater` taken out (PENDING NEW-329; V,
         2026-12-13: the guard stays, these scripts no longer hold it). */
    {
      const gate = fs.readFileSync(path.join(ROOT, 'src', 'app', 'gate.ts'), 'utf8');
      const off = [['  gateCheck();\n  const r = await ask();\n  gateCheck();\n  return r;', '  return ask();'], ['  if (!inStep || stored() === held) return true;', '  return true;']];
      ok(off.every(([a]) => gate.includes(a)), 'the gate\'s checks are where the broken copies below take them out', off.map(([a]) => a.slice(0, 40)));
      const broken = {
        gate: brokenCopy('the gate turned off: no check at a request, an answer or a commit', off),
        marks: brokenCopy('a step\'s commits move no gate mark', '  if (!inStep && !always) return;', '  if (!always) return;')
      };
      const paced = seed => ['paced_walk.js', ['rows', String(seed), '1', 'lat=60']];
      const sign = (seed, ...more) => ['sign_walk.js', ['rows', String(seed), '1', 'steps=30', ...more]];
      const script = (name, ...args) => [name, args];
      // [the source, the script and its arguments, whether it passes, what it says]
      const jobs = [
        [ROOT, paced(80), true, "a tab frozen mid-pass keeps the other tab's rows' notes (walk seed 80)"],
        [ROOT, paced(137), true, "a tab frozen mid-pass keeps the other tab's rows' notes (walk seed 137)"],
        [broken.gate, paced(80), false, 'walk 80 fails with the gate off'],
        [broken.gate, paced(137), false, 'walk 137 fails with the gate off'],
        [broken.marks, paced(80), false, 'walk 80 fails with commits that move no mark'],
        [broken.marks, paced(137), false, 'walk 137 fails with commits that move no mark'],
        [ROOT, sign(38, 'lat=30', 'deaf=1'), true, 'a crossing another tab made while this one read stands (sign walk seed 38)'],
        [ROOT, script('rows_digest.js', 'what=del'), true, 'a deletion made in the later log stays deleted after a daily check answered late'],
        [ROOT, script('rows_digest.js', 'what=note'), true, 'nothing is said of two devices after a daily check answered late'],
        [ROOT, script('rows_parts.js', 'what=note'), true, 'a send in two pushes answered late keeps the note typed in the later log'],
        [broken.gate, script('rows_digest.js', 'what=del'), false, 'rows_digest.js what=del fails with the gate off'],
        [broken.gate, script('rows_digest.js', 'what=note'), false, 'rows_digest.js what=note fails with the gate off'],
        [ROOT, script('rows_pass_moved.js'), true, 'a pass answered after the other tab signed out and in keeps the notes typed in both tabs'],
        [broken.gate, script('rows_pass_moved.js'), false, 'rows_pass_moved.js fails with the gate off'],
        [ROOT, script('frozen_pass.js'), true, 'a pass resumed after the other tab saved keeps a deletion made meanwhile (a session)'],
        [ROOT, script('frozen_pass.js', 'what=edit'), true, 'a pass resumed after the other tab saved keeps a deletion made meanwhile (what=edit)'],
        [broken.gate, script('frozen_pass.js'), false, 'frozen_pass.js fails with the gate off'],
        [broken.gate, script('frozen_pass.js', 'what=edit'), false, 'frozen_pass.js what=edit fails with the gate off'],
        [broken.marks, script('frozen_pass.js'), false, 'frozen_pass.js fails with commits that move no mark'],
        [broken.marks, script('frozen_pass.js', 'what=edit'), false, 'frozen_pass.js what=edit fails with commits that move no mark'],
        [ROOT, sign(9290, 'lat=60'), true, 'sign walk 9290 (rows, lat 60) passes'],
        [ROOT, sign(10039, 'lat=60'), true, 'sign walk 10039 (rows, lat 60) passes'],
        [broken.gate, sign(10039, 'lat=60'), false, 'sign walk 10039 fails with the gate off'],
        [broken.marks, sign(10039, 'lat=60'), false, 'sign walk 10039 fails with commits that move no mark'],
        [ROOT, paced(40), true, 'paced walk 40 (rows) keeps the deletion and the setting made last'],
        [ROOT, sign(76, 'lat=30', 'deaf=1'), true, 'a pass resumed after the other tab signed out and in sends nothing on the notes before (sign walk seed 76)'],
        [ROOT, script('rows_push_kept.js'), true, 'a push answered after the other tab signed out puts nothing of the account back on the phone'],
        [ROOT, script('rows_push_kept.js', 'inagain', 'what=del'), true, 'a push answered after the other tab signed out and in undoes no deletion made there'],
        [broken.gate, script('rows_push_kept.js'), false, 'rows_push_kept.js fails with the gate off'],
        [broken.gate, script('rows_push_kept.js', 'inagain', 'what=del'), false, 'rows_push_kept.js inagain what=del fails with the gate off'],
        [ROOT, script('rows_draft_stale.js', 'what=note'), true, 'a refused push answered after the other tab signed out and in keeps the note typed in the later log'],
        [broken.gate, script('rows_draft_stale.js', 'what=note'), false, 'rows_draft_stale.js what=note fails with the gate off'],
        [ROOT, script('rows_skip.js'), true, 'a row read before the copy its note holds is read again, and a deletion made since stands'],
        [ROOT, script('rows_skip.js', 'what=note'), true, 'the same with a note typed since: it stands, and nothing is said of two devices'],
      ];
      // A script's failing lines, none where it passed: a script that fails prints one line saying so.
      const runOne = ([dir, [name, args]]) =>
        new Promise(res =>
          execFile('node', [path.join(ROOT, 'tests', 'repro', name), dir, ...args], { timeout: 300000, maxBuffer: 64 << 20 }, (e, stdout) =>
            res(e ? [String(stdout || e.message).split('\n').find(l => /FAIL|crashed/.test(l)) || 'failed'] : [])
          )
        );
      for (let k = 0; k < jobs.length; k += 2) {
        const batch = jobs.slice(k, k + 2);
        const outs = await Promise.all(batch.map(runOne));
        batch.forEach(([, , passes, what], n) => ok(passes ? outs[n].length === 0 : outs[n].length === 1, what, outs[n]));
      }
      for (const dir of Object.values(broken)) fs.rmSync(dir, { recursive: true, force: true });
    }
  }
  if (part('walks')) {
    // A set ticked on B just before A moves the account is kept.
    const tickCase = async dir => {
      const r = await history({ dirs: [dir, dir], rows: R, name: acct(), strict: true, ...crossing(), script: [S6(0, 'start', { id: 'k8', v: '2026-11-20' }), S6(0, 'check'), S6(1, 'tick', { i: 3 }), S6(0, 'switch'), S6(0, 'check')] });
      return said(r);
    };
    {
      const out = await tickCase(ROOT);
      ok(out.length === 0, 'a set ticked on the other phone just before the switch is kept', out.slice(0, 3));
    }
    {
      // Histories from seeds once the rows decide: two phones, three, the account switching midway, two tabs of one phone.
      const N = Number(process.env.ROWS_SEEDS || 40);
      const runs = [['two phones', { dirs: 2, switched: true, from: 1, n: N }], ['three phones', { dirs: 3, switched: true, from: 5001, n: Math.ceil(N / 2) }], ['the account switched midway on two phones', { dirs: 2, ...crossing(), src: crossing().from, from: 101, n: N }], ['two tabs of one phone and a second phone', { dirs: 3, tabs: { 1: 0 }, switched: true, from: 201, n: Math.ceil(N / 2) }]];
      for (const [what, o] of runs) {
        let bad = 0, first = null, sw = 0; const known = {}; const t0 = Date.now();
        for (let seed = o.from; seed < o.from + o.n; seed++) {
          const r = await history({ dirs: Array(o.dirs).fill(ROOT), tabs: o.tabs, seed, steps: 60, rows: R, name: acct(), strict: true, switched: o.switched, switchable: o.switchable, from: o.src });
          if (r.switchedAt >= 0) sw++;
          for (const k of Object.keys(r.known)) known[k] = (known[k] || 0) + 1;
          if (said(r).length) { bad++; if (!first) first = { seed, said: said(r).slice(0, 2), script: told(r.script).slice(0, 400) }; }
        }
        ok(bad === 0, `${o.n} strict histories once the rows decide, ${what}${o.switchable ? ` (${sw} switched)` : ''}: the lifter's rules hold (${Math.round((Date.now() - t0) / 1000)} s)`, first);
        if (Object.keys(known).length) console.log('     counted apart, not failed: ' + Object.keys(known).map(k => `${k} (${known[k]} histories)`).join('; '));
      }
    }
  }
  if (part('edges')) {
    /* A copy of the rows' sync with one rule broken fails a case. */
    const BROKEN_DECIDE = [
      ['a write whose answer was lost read as another phone\'s', `if (o && o.t === X.t && o.dev === X.dev && o.a === X.a && o.place === placeOf(X) && o.s === X.s) {`, `if (false && o) {`, ['a write whose answer was lost is this phone\'s own']],
      ['two copies of one workout\'s session decided by the later edit', `    join: mineLive && !!m && m.kind === 'session' && !!baseFor(W, m.id) && !!g.body\n`, `    join: false\n`, ['one workout finished on two phones keeps every set', 'the saved session edited while the other phone ticks', 'a set ticked late joins the session the other phone edited since', 'a date moved on the saved session while the other phone ticks late']],
      ['a workout whose session was deleted since read as never finished', `  state.sessions.some(s => s.id === id) || state.trash.some(t => t.kind === 'session' && t.id === id);`, `  state.sessions.some(s => s.id === id);`, ['a workout finished and its session deleted elsewhere closes on the phone behind']],
      ['Undo read document by document, a record moved since put back twice', `      if (now === placeIn(post, kind, id)) continue;`, `      continue;`, ['Undo of Delete for good leaves a session restored elsewhere since in the log']],
      ['Undo by document reading a session Recently deleted held around its step from the log now', `          !binned.has((k === 'sessions' ? 'session' : 'cardio') + ' ' + x.id)`, `          true`, ['Undo of Delete for good leaves a session restored elsewhere since in the log']],
      ['a different workout swapped into the account', `return way(M, false, { held: { id: M.id, copy: A && A.id === M.id ? A : null } });`, `return way(T, false, { held: null });`, ['two different workouts each stay on their own phone']],
      ['the join of a workout closed elsewhere kept to its ticked sets', `const kept = have ? draftSession(lost, true) : draftSession(lost),`, `const kept = draftSession(lost),`, ['a date or a note changed on the phone behind joins the session']],
      ['a copy only put back taken as an edit', `  if (x.mineBack && theirsLive && !x.theirsBack) return TAKE;\n`, ``, ['a put-back that meets an edit it had not seen keeps the edit', 'a copy only put back never beats an edit made elsewhere']],
      ['a put-back kept where the answer says it replaced an edit', `    if (d.v === 'take' || d.v === 'join') {`, `    if (false) {`, ['a put-back written over an edit it had not seen gives the edit back']],
      ['a hold no longer open here not let go by the table', `  if (W.held && (!M || M.id !== W.held.id))\n    return M ? draftWay(null, M, T, { ...W, held: null }) : way(T, false, { held: null });\n`, ``, ['a workout kept apart, finished while its sync is on its way, leaves the other phone\'s open']],
      ['the account\'s workout written while a hold is let go', `  if (W.held) return null;\n`, `  if (W.held && M && W.held.id === M.id) return null;\n`, ['a workout kept apart, finished while its sync is on its way, leaves the other phone\'s open']],
      ['a workout kept apart written over the account\'s', `      return way(W.held.copy ? mergeWorkout(W.held.copy, M, T, false, { conflicts: 0 }) : M, true, { held: null });\n    return way(M, false);`, `      return way(W.held.copy ? mergeWorkout(W.held.copy, M, T, false, { conflicts: 0 }) : M, true, { held: null });\n    return way(M, true, { held: null });`, ['two different workouts each stay on their own phone']],
      ['a workout this phone finished elsewhere not joined when the account opened another', `  if (M && !M.editingId && finishedAs(M.id) && (!T || T.id !== M.id)) {`, `  if (false && M) {`, ['a workout finished elsewhere joins its session whatever opens next']]
    ];
    for (const [name, from, to, which] of BROKEN_DECIDE) {
      let out = [];
      const dir = brokenCopy(name, from, to);
      try { out = await decideCases(dir, R, which); } catch (e) { out = ['crashed: ' + String((e && e.message) || e).slice(0, 120)]; }
      ok(out.length > 0, `the cases fail on the rows' sync with one rule broken: ${name}`, 'nothing failed');
      fs.rmSync(dir, { recursive: true, force: true });
    }
  }
  if (part('broken')) {
    const BROKEN = [
      ['a level that is not a number is read as the first', `typeof lv === 'number' && Number.isFinite(lv) && lv >= 1 ? lv : Infinity`, `typeof lv === 'number' && Number.isFinite(lv) && lv >= 1 ? lv : 1`, ['an account that asks for a newer build: the phone stops syncing and says to update']],
      ['a record gone from the log is not marked in its row', `    if (!h || placeOf(h) === 'good') return null;`, `    if (h) return null;`, ['the rows say what the log says after each thing a lifter does']],
      ['the daily check reads the whole checksum where the notes keep twelve characters', `            h.s,
            h.saw === null ? '' : h.saw,`, `            h.s + '0',
            h.saw === null ? '' : h.saw,`, ['the rows say what the log says after each thing a lifter does']],
      ['the day shown in Recently deleted is not compared', `  return m.place === 'log' || (h.day === (m.day || '') && h.clash === (m.clash === true));`, `  return true;`, ['the rows say what the log says after each thing a lifter does']],
      ['the workout in progress is not written', `  if (sameDraft(M, A) && (h || !M)) return null;`, `  return null;`, ['the rows say what the log says after each thing a lifter does']],
      ['the layout is not heeded', `  blocked = !!L && L.newer;`, `  blocked = false;`, ['an account that asks for a newer build: the phone stops syncing and says to update']],
      ['every read starts after the phone\'s own last write, whatever another phone wrote before it', `    layoutTaken(ans['layout']);\n    if (!rowsDecide()) {`, `    N.n = W.n = Number(ans['top']) || N.n;\n    layoutTaken(ans['layout']);\n    if (!rowsDecide()) {`, ['a row another phone wrote while this phone was writing is read at the next pass']],
      ['a tab writes the notes it read before over what another tab has stored since', `notes.ep !== ep || stored !== written) {`, `notes.ep !== ep) {`, ['a second tab of the phone never writes its older notes over what the first recorded']],
      ['a mark read by its time alone, not its device', `  if (h.saw === null || h.saw !== h.t || h.sawDev !== h.dev) return 'log';`, `  if (h.saw === null || h.saw !== h.t) return 'log';`, ['a mark of another copy, the app\'s own write, an account begun again, and the photo']],
      ['the app\'s own write sent with its count unmoved', `  return { t: h.t, dev: h.dev, a: h.a + 1 };`, `  return { t: h.t, dev: h.dev, a: h.a };`, ['a mark of another copy, the app\'s own write, an account begun again, and the photo']],
      ['the photo has no row', `  if (ph !== null || photoPending())`, `  if (false)`, ['a mark of another copy, the app\'s own write, an account begun again, and the photo']],
      ['the first layout written at level 1', [[`    level: LEVEL,\n`, `    level: 1,\n`], [`{ ...L, level: LEVEL }`, `{ ...L, level: 1 }`]], null, ['the first layout says the level of the build that writes it']],
      ['the rows\' notes are kept at "Sign out"', `  // Notes storage would not forget name the log they were for, and are not read for another.
  prefDel(ROWS_KEY);`, ``, ['"Sign out" then signed in again changes nothing in the account']]
    ];
    for (const [name, from, to, which] of BROKEN) {
      const dir = brokenCopy(name, from, to);
      let out = [];
      try { for (const w of which) { out = await CASES[w](dir, R); if (out.length) break; } } catch (e) { out = ['crashed: ' + String((e && e.message) || e).slice(0, 120)]; }
      ok(out.length > 0, `the cases fail on the rows module with one rule broken: ${name}`, 'nothing failed');
      fs.rmSync(dir, { recursive: true, force: true });
    }
  }
  /* ---------- 9. the reviews' probes and histories ---------- */
  if (part('probes')) {
    /* A database of its own: the parts before it have the account refuse thousands of writes, and PGlite runs out of
       stack after about 1,800 refused statements (rowsdb.js). */
    const R = await rowsDb();
    let docs = null;
    const docsTree = () => docs || (docs = sourceAt(DOCS_DECIDE));
    const rulesOf = r => [...new Set(r.fails.map(f => f.rule))].sort();
    const PROBES = require('./sim-probes');
    const t0 = Date.now(); let n = 0;
    for (const [name, P] of Object.entries(PROBES).filter(([, v]) => v && v.script)) {
      const script = () => (typeof P.script === 'function' ? P.script() : P.script);
      const how = { tabs: P.tabs, skews: P.skews, rows: R, strict: true };
      n++;
      /* A phone on 2.78.2 stops beside this build and says to update (raiseLevel, 2.83). Updated, it fails no rule
         beyond its row's: where the base the older phone wrote before it stopped is read after its update (mixr-n241,
         NEW-241); with every phone on this build, none. */
      if (P.mixed) {
        const r = await history({ ...how, dirs: P.mixed.map(x => (x === 'this' ? ROOT : docsTree())), name: acct(), script: script(), switchable: true, noswitch: true, update: ROOT });
        PROBES.notes.splice(0);
        ok(r.errors.length === 0 && r.updated.length > 0 && rulesOf(r).every(x => (P.rules || []).includes(x)), `probe ${name} beside 2.78.2: the older phone stops and says to update; updated, it fails no rule beyond its row's (${P.row || 'none'}: ${(P.rules || []).join(', ') || 'no rule'})`, { said: said(r), updated: r.updated });
      }
      const w = await history({ ...how, dirs: Array(P.mixed ? P.mixed.length : P.dirs || 2).fill(ROOT), name: acct(), switched: true, script: script() });
      PROBES.notes.splice(0);
      ok(said(w).length === 0, `probe ${name}${P.mixed ? ', every phone on this build' : ''}: the strict rules hold`, said(w));
    }
    console.log(`     ${n} probes in ${Math.round((Date.now() - t0) / 1000)} s`);
    const H = JSON.parse(fs.readFileSync(path.join(__dirname, 'sim-histories.json'), 'utf8'));
    const rowName = id => (/^\d+$/.test(id) ? 'PENDING ' + id : id);
    for (const c of H) {
      if (/^(midst-)?mix/.test(c.cfg)) {
        const r = await history({ ...cfgOpts(c.cfg, ROOT, docsTree), rows: R, name: acct(), script: c.script });
        ok(r.errors.length === 0 && r.updated.length > 0 && rulesOf(r).every(x => c.rules.includes(x)), `${c.name} (${c.from}; ${rowName(c.row)}): the phone on 2.78.2 stops and says to update; updated, it fails no rule beyond its row's (${c.rules.join(', ') || 'no rule'})`, { said: said(r), updated: r.updated });
      }
      const w = await history({ ...rowsOpts(c.cfg, ROOT, Math.max(...c.script.map(x => x.p + 1))), rows: R, name: acct(), script: c.script });
      ok(said(w).length === 0, `${c.name}, every phone on this build: the strict rules hold (${rowName(c.row)})`, said(w));
      // Found on phones with no database: held to the rules there too.
      if (c.asFound) {
        const w0 = await history({ ...rowsOpts(c.cfg, ROOT, Math.max(...c.script.map(x => x.p + 1))), rows: R, name: acct(), script: c.script, noDb: true });
        ok(said(w0).length === 0, `${c.name} (${c.from}), no database as found: the strict rules hold`, said(w0));
      }
    }
    await R.close();
  }

  /* ---------- 10. the sweep a review runs (on request only) ---------- */
  if (PART === 'sweep') {
    const { shrink } = require('./simlib');
    // A fresh database every 100 histories, so the refused writes of a long sweep never run PGlite out of stack (rowsdb.js).
    let R = await rowsDb(), since = 0;
    const fresh = async () => { if (++since < 100) return; await R.close(); R = await rowsDb(); since = 0; };
    const cfg = process.env.ROWS_CFG || 'two', from = Number(process.env.ROWS_FROM || 1), count = Number(process.env.ROWS_SEEDS || 20), steps = Number(process.env.ROWS_STEPS || 60);
    const out = process.env.ROWS_OUT || fs.mkdtempSync(path.join(os.tmpdir(), 'ironlog-sweep-'));
    fs.mkdirSync(out, { recursive: true });
    const wts = process.env.ROWS_WTS ? Object.fromEntries(process.env.ROWS_WTS.split(',').map(x => { const [a, b] = x.split('='); return [a, Number(b)]; })) : undefined;
    let docs = null;
    const docsTree = () => docs || (docs = sourceAt(DOCS_DECIDE));
    const rulesOf = r => [...new Set(r.fails.map(f => f.rule))];
    if (process.env.ROWS_REPLAY) {
      const F = JSON.parse(fs.readFileSync(process.env.ROWS_REPLAY, 'utf8'));
      const ids = (process.env.ROWS_TRACE || '').split(',').filter(Boolean);
      const r = await history({ ...cfgOpts(F.cfg || cfg, HERE, docsTree), rows: R, name: acct(), script: [] });
      const show = async what => { if (!ids.length) return; console.log(`-- after ${what}`); for (const id of ids) for (const Q of r.phones) console.log(`   ${id} on ${Q.name}: ${whereIn(Q.state(), id)}${Q.E.rowsDecideHere ? ' (rows decide: ' + Q.E.rowsDecideHere() + ')' : ''}`); };
      await show('the start');
      for (const x of F.script) { await r.run(x); await show(told([x])); }
      await r.check(); await show('the last check');
      for (const Q of r.phones) if (Q.toasts.length) console.log(`   ${Q.name} said: ${JSON.stringify(Q.toasts.slice(-4))}`);
      console.log(`replayed ${F.cfg || cfg} on ${HERE}: ${told(F.script)}`);
      await R.close();
      ok(said(r).length === 0, 'the strict rules hold', { said: said(r), known: r.known });
    } else {
      let bad = 0, switched = 0; const rules = {}, known = {}; const t0 = Date.now();
      for (let seed = from; seed < from + count; seed++) {
        await fresh();
        const o = { ...cfgOpts(cfg, HERE, docsTree), rows: R, name: acct(), seed, steps, wts };
        let r;
        try { r = await history(o); } catch (e) { bad++; console.log(`CRASH ${cfg} seed ${seed}: ${String((e && e.stack) || e).split('\n').slice(0, 3).join(' | ')}`); continue; }
        if (r.switchedAt >= 0) switched++;
        for (const [k, v] of Object.entries(r.known)) known[k] = (known[k] || 0) + v;
        if (!said(r).length) continue;
        bad++;
        for (const f of r.fails) rules[f.rule] = (rules[f.rule] || 0) + 1;
        const file = path.join(out, `fail-${cfg}-${seed}.json`);
        fs.writeFileSync(file, JSON.stringify({ cfg, seed, src: HERE, wts, script: r.script }));
        console.log(`FAIL ${cfg} seed ${seed}: ${JSON.stringify(said(r).slice(0, 3)).slice(0, 600)} (${file})`);
        if (process.env.ROWS_SHRINK) {
          const firstRule = r.fails.length ? r.fails[0].rule : null;
          const still = x => (firstRule ? x.fails.some(f => f.rule === firstRule) : said(x).length > 0);
          const small = await shrink({ ...cfgOpts(cfg, HERE, docsTree), rows: R, get name() { return acct(); } }, r.script, still);
          fs.writeFileSync(file.replace(/\.json$/, '-small.json'), JSON.stringify({ cfg, seed, src: HERE, script: small }));
          console.log(`     shrunk to ${small.length} actions: ${told(small)}`);
        }
      }
      await R.close();
      console.log(`${cfg}${wts ? ' ' + process.env.ROWS_WTS : ''} on ${HERE}: ${count} histories of ${steps} actions from seed ${from}, ${bad} failed, ${switched} switched, ${Math.round((Date.now() - t0) / 1000)} s; by rule ${JSON.stringify(rules)}; counted apart ${JSON.stringify(known)}; failures in ${out}`);
      ok(true, 'the sweep ran; each failure is listed above, saved, and sorted by hand (CLAUDE.md, How work is done 10 and 11)');
    }
  }
  await R.close();
  console.log(fails.length ? `${fails.length} FAILED` : 'ALL PASS'); process.exit(fails.length ? 1 : 0);
})().catch(e => { console.log('FAIL crash', e); process.exit(1); });
