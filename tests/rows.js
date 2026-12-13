// The account's rows, first phase (2.78): the documents decide what the log is and the app makes the account's rows
// say the same, record by record. Run in Node: phones made of the app's own modules (tests/sim.js) against the SQL
// of SUPABASE.md, Part 8, on PGlite (tests/rowsdb.js), through whole histories (tests/simlib.js).
//   1. The mirror, case by case: what the rows hold after each thing a lifter does, on one phone and on two.
//   2. What the rows never do: change the log or the documents, ask anything of an account with no table, write
//      when nothing changed.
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
//   7. The switch by itself at the daily check (decision 4): what counts toward it, what holds it, Forget it, each
//      with a copy of the gate with one rule broken that must fail a case.
//   8. Switch back: the documents written back, the layout with `made` kept and `hold`, every other phone crossing back.
//   9. The reviews' probes and histories: the histories reviews of the sync wrote by hand (sim-probes.js) and the
//      shortest failing ones their sweeps found (sim-histories.json), each held to the strict rules in the
//      configuration it was found in. What fails while the documents decide is named by the tracker's row that holds
//      it, and the same actions with the rows deciding keep every rule.
//   ROWS_PART=mirror|cost|seeds|old|broken|decide|gate|back|probes node tests/rows.js     one part alone (or several: back,probes)
//   10. The sweep a review runs, on request only (ROWS_PART=sweep): strict histories from seeds in one configuration
//      (SWEEP_CFG), each failure saved, shrunk if asked, and replayed. ROWS_CFG=<name> (prefix midst- for the lifter
//      acting inside a request), ROWS_FROM=<first seed>, ROWS_SEEDS=<how many>, ROWS_STEPS=<actions, 60>,
//      ROWS_WTS="del=18,restore=16" (each action's weight), ROWS_SRC=<dir> (the source tested), ROWS_OUT=<dir> (where
//      failures are saved, a temporary folder by default), ROWS_SHRINK=1 (each failure shrunk to its shortest),
//      ROWS_REPLAY=<file.json> (one saved history, its configuration its own) and ROWS_TRACE=s4,k2 (where each phone
//      and the account hold those records after each action of a replay).
//   ROWS_PART=mirror ROWS_CASE=workout node tests/rows.js         the mirror's cases whose name holds the text (the switch's
//      cases too, with ROWS_PART=gate)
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
// The source of 2.77.1 (build r124), the build before the rows: a phone that has not updated yet.
const BEFORE = 'a90bfabc59c70793de70a0137cf3885f8f3c7e53';
// The source of 2.82 (build r131), the build before this one.
const PREV = '49e6708c6dcc120a8dde94f1b86f20f888e00984';
// The source of 2.78.2 (build r127), the last build on which the documents decide every account.
const DOCS_DECIDE = '4094416377777222f458ddd4524b55980232eb19';
// The level this build asks an account for (rowsnotes.ts LEVEL): a build below it stops and says to update.
const LEVEL = 4;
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
const diag = P => (P.E.rowsDiag() || { line: '', findings: [] });
const pushesOf = (C, who, from = 0) => C.calls.slice(from).filter(c => c.who === who && c.name === 'push').flatMap(c => c.keys);

/* ---------- 1. the mirror, case by case: each answers with what went wrong, nothing when right ---------- */
const CASES = {
  /* Everything a lifter does on two phones, with the rows compared with the log each time both have synced
     (simlib's rule `rows`), across a night so the daily check runs twice. */
  async 'the rows say what the log says after each thing a lifter does'(dir, R) {
    const S = (p, op, more) => ({ p, op, ...more });
    const r = await history({ dirs: [dir, dir], rows: R, name: acct(), script: [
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
    /* Phone B deleted a session for good: on phone A it left the log by a sync, and B's mark deleting it explains it, so
       it is no difference (decision 2, V 2026-11-27): only a record gone with no device deleting it is counted. */
    for (const P of r.phones) {
      const d = diag(P);
      if (d.line !== 'Rows check: 2 of 3 clean days, 0 differences, 0 removed with no delete') out.push(`${P.name} says "${d.line}" after two days with nothing wrong`);
      if (d.findings.length) out.push(`${P.name} recorded ${d.findings.length} findings: ${d.findings[0].why}`);
    }
    const rows = await r.C.rows();
    if (!rows.some(x => x.kind === 'meta' && x.id === 'layout' && /"decides":"docs"/.test(x.body) && x.body.includes('"level":' + LEVEL))) out.push('the account has no layout row that says the documents decide');
    if (rows.filter(x => x.kind === 'device').length !== 2) out.push('the account does not hold one device row a phone');
    return out;
  },
  /* A second phone reads the account's list, finds its log already there, and sends its own device row and nothing else. */
  async 'a second phone finds the log already in the rows and sends none of it again'(dir, R) {
    const r = await history({ dirs: [dir, dir], rows: R, name: acct(), script: [{ p: 0, op: 'check' }] });
    const out = said(r), sent = pushesOf(r.C, 'B');
    if (!r.C.calls.some(c => c.who === 'B' && c.name === 'list')) out.push('phone B never read the list');
    if (sent.some(k => !k.startsWith('device/'))) out.push('phone B sent rows the account already held: ' + sent.filter(k => !k.startsWith('device/')).slice(0, 4).join(', '));
    // A third phone, later, with a session in Recently deleted and one deleted for good in the account by then.
    for (const x of [{ p: 0, op: 'del', id: 's2' }, { p: 0, op: 'del', id: 's3' }, { p: 0, op: 'forgood', id: 's3' }, { p: 0, op: 'check' }]) await r.run(x);
    const from = r.C.calls.length;
    const C3 = await phoneOf(dir, { name: 'C', clock: r.clock, seed: 9 }).start(); C3.signIn(r.C); await C3.sync(); await C3.sync();
    const late = pushesOf(r.C, 'C', from).filter(k => !k.startsWith('device/'));
    if (late.length) out.push('the third phone sent rows the account already held: ' + late.slice(0, 4).join(', '));
    if (diag(C3).line !== 'Rows check: 1 of 3 clean days, 0 differences, 0 removed with no delete') out.push(`the third phone says "${diag(C3).line}"`);
    out.push(...said(r));
    return out;
  },
  /* A session added on A: A writes its document, then its row. B, whose documents are behind (no read since), saves
     a change of its own, and its pass reads A's new row, which its log does not hold. B must leave it alone: a row
     the account just changed may be ahead of the documents B holds. Marked deleted, it would stay so for a minute. */
  async "a row ahead of the documents a phone holds is left alone"(dir, R) {
    const r = await history({ dirs: [dir, dir], rows: R, name: acct(), script: [{ p: 0, op: 'check' }] });
    const [A, B] = r.phones, out = [];
    await r.run({ p: 0, op: 'add', id: 'x9', v: '2026-11-20' }); await A.flush();
    const from = r.C.calls.length;
    await r.run({ p: 1, op: 'note', id: 's4', v: 'typed on B' }); await B.flush();
    const sent = pushesOf(r.C, 'B', from), row = (await r.C.rows()).find(x => x.kind === 'session' && x.id === 'x9');
    if (!sent.includes('session/s4')) out.push("phone B did not send its own edit's row");
    if (sent.includes('session/x9')) out.push('phone B sent a row for the session it has not read yet');
    if (!row || row.body === null || row.gone_saw !== null) out.push('the new session\'s row is not as phone A wrote it');
    if (!/1 waiting$/.test(diag(B).line)) out.push(`phone B says "${diag(B).line}", not that one record waits`);
    await r.check();
    out.push(...said(r));
    for (const P of r.phones) if (diag(P).findings.length || / waiting$/.test(diag(P).line)) out.push(`${P.name} ends with "${diag(P).line}" and ${diag(P).findings.length} findings`);
    return out;
  },
  /* The same row, read by a pass that then stops before it compares: the lifter typed again while the rows were
     being read. The rows are in the notes all the same, and the next pass (a send of that second change, with no
     read of the documents since) must still leave the other phone's new session alone (REV32-2). */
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
    if (!/1 waiting$/.test(diag(A).line)) out.push(`phone A says "${diag(A).line}", not that one record waits`);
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
  /* A record leaves the log by a sync while the phone's own pass over the rows is under way: it is still noted, though
     the pass writes the notes after the note was written (REV32-4); the mark B sent deleting it then explains it, so
     it is no difference (decision 2). */
  async 'a record a sync removed while a pass was under way is still counted'(dir, R) {
    const r = await history({ dirs: [dir, dir], rows: R, name: acct(), script: [{ p: 0, op: 'check' }] });
    const [A, B] = r.phones;
    B.E.act(() => { const S = B.state(); S.bodyweights = S.bodyweights.filter(b => b.id !== 'w1'); }); r.clock.t += 1500; await B.tick(); await B.flush();
    let once = true;
    A.hook = async (kind, when) => { if (kind === 'rows-pull' && when === 'after' && once) { once = false; await A.E.cq(A.E.cloudPull); } };
    await r.run({ p: 0, op: 'note', id: 's1', v: 'typed on A' });
    A.hook = null; await A.settle();
    if (once || A.state().bodyweights.some(b => b.id === 'w1')) return ['the read of the documents did not run inside the pass'];
    r.clock.t += 61000; await A.tick(); await A.sync(); await A.sync();
    return /, 0 differences, 0 removed with no delete/.test(diag(A).line) && A.rowNotes().chk.removed === 1 ? [] : [`phone A says "${diag(A).line}" and its notes hold ${A.rowNotes().chk.removed}`];
  },
  /* The account holds a later version of a session than the documents kept (as if the documents had decided against
     the order of the times). The phone waits a minute and a whole read of the documents, then sends the log's copy
     over it with a new time, and records the difference. */
  async "a row the documents decided against is sent over, and the difference recorded"(dir, R) {
    const name = acct(), r = await history({ dirs: [dir, dir], rows: R, name, outside: true, script: [{ p: 0, op: 'check' }] });
    const out = [], A = r.phones[0];
    await R.call(name, 'records', 'push', [[{ kind: 'session', id: 's1', body: '{"id":"s1","notes":"not what the documents hold"}', t: r.clock.t + 5000, dev: 'dev-other', a: 0 }]]);
    await r.run({ p: 0, op: 'note', id: 's2', v: 'typed on A' }); await A.flush();
    // A second change a few seconds on: the row has waited less than a minute and is still left alone.
    await r.run({ p: 0, op: 'note', id: 's2', v: 'typed again on A' }); await A.flush();
    const row = (await r.C.rows()).find(x => x.id === 's1');
    if (!/not what the documents hold/.test(row.body)) out.push('the phone wrote over the later row with no wait');
    await r.check();
    out.push(...said(r));
    const f = r.phones.flatMap(P => diag(P).findings).filter(x => x.key === 'session/s1');
    if (f.length !== 1 || !/sent over it/.test(f[0].why)) out.push('the difference was not recorded once: ' + JSON.stringify(f.map(x => x.why)));
    if (!r.phones.some(P => /1 difference,/.test(diag(P).line))) out.push('no phone counts the difference: ' + r.phones.map(P => diag(P).line).join(' | '));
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
      /* A's change may go out with the sync during which the layout was read; nothing is written after that sync. */
      const after = r.C.writes.length;
      await r.run({ p: 0, op: 'note', id: 's2', v: 'typed later' }); r.clock.t += 61000; await A.tick(); await A.sync();
      if (r.C.writes.length !== after) out.push(tag + 'a document was written after the phone said to update');
      if (JSON.stringify(await r.C.rows()) !== rows) out.push(tag + 'a row was written by a build the account asks more of');
      if (A.state().sessions.find(s => s.id === 's2').notes !== 'typed later') out.push(tag + 'the change made after the stop is not in the log on the phone');
      if (after - writes > 1) out.push(tag + `${after - writes} documents were written after the layout changed`);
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
      await R.call(name, 'records', 'push', [[{ kind: 'meta', id: 'layout', body: JSON.stringify({ ...layout, decides: 'docs', level: 1, gen: 3 }), t: r.clock.t + 5000, dev: 'dev-new', a: 0 }]]);
      r.clock.t += 61000; await last.tick(); await last.sync(); await last.settle(); await last.sync();
      if (last.E.cloud.status !== 'synced') out.push(tag + `with the layout back, the phone reads "${last.E.cloud.status}: ${last.E.cloud.err}"`);
      if (!JSON.stringify(r.C.all('u')).includes('typed at open 3')) out.push(tag + 'with the layout back, what was typed meanwhile did not reach the account');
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
    const r = await history({ dirs: [dir, dir], rows: R, name: acct(), script: [{ p: 0, op: 'check' }] });
    const out = [], A = r.phones[0];
    // Phone A reads the rows again (it has a change to send), so its notes hold phone B's device row.
    await r.run({ p: 0, op: 'note', id: 's1', v: 'typed' }); await A.flush();
    const N = A.rowNotes(), other = Object.keys(N.rows).find(k => k.startsWith('device/') && !k.endsWith(A.E.cloud.devId));
    if (!other) return ['phone A holds no note of the other phone\'s device row'];
    delete N.rows[other];
    // The app closed and opened again on the changed notes, the next day: the same storage and database.
    A.E.cloudStop();
    for (const k of [...A.ls.keys()]) if (k.endsWith('.rows') || k.endsWith('.rownotes')) A.ls.set(k, JSON.stringify(N));
    const A2 = await phoneOf(dir, { name: 'A', clock: r.clock, storage: A.ls, seed: 7 }).start();
    const before = JSON.stringify((await r.C.rows()).filter(x => x.kind !== 'device'));
    r.clock.t += 26 * 3600000; A2.signIn(r.C); await A2.sync(); await A2.sync();
    const d = diag(A2);
    if (!d.findings.some(f => /notes were not what the account holds; they were made again/.test(f.why))) out.push('the daily check did not find the notes wrong: ' + d.line);
    if (JSON.stringify((await r.C.rows()).filter(x => x.kind !== 'device')) !== before) out.push('a row changed while the notes were made again');
    if (!A2.rowNotes().rows[other]) out.push('the notes made again do not hold the row that was missing');
    r.clock.t += 26 * 3600000; await A2.sync(); await A2.sync();
    if (!/Rows check: 1 of 3 clean days, 1 difference,/.test(diag(A2).line)) out.push(`the day after, Settings says "${diag(A2).line}"`);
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
    if (diag(A).line !== 'Rows check: 2 of 3 clean days, 0 differences, 0 removed with no delete') out.push(`the next day phone A says "${diag(A).line}"`);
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
    if (diag(A2).line !== 'Rows check: 1 of 3 clean days, 0 differences, 0 removed with no delete') return [`the second tab starts with "${diag(A2).line}"`];
    // The first tab meets a row the documents decided against, and records the difference (the case above).
    await R.call(name, 'records', 'push', [[{ kind: 'session', id: 's1', body: '{"id":"s1","notes":"not what the documents hold"}', t: r.clock.t + 5000, dev: 'dev-other', a: 0 }]]);
    await r.run({ p: 0, op: 'note', id: 's2', v: 'typed in the first tab' }); await A.flush();
    await r.check();
    if (!/1 difference,/.test(diag(A).line)) return [`the first tab did not record the difference: "${diag(A).line}"`];
    // The next day the second tab syncs and runs its daily check.
    r.clock.t += 26 * 3600000; await A2.sync(); await A2.sync();
    const kept = A2.rowNotes();
    if (!/1 difference,/.test(diag(A2).line)) out.push(`the second tab says "${diag(A2).line}"`);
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
    if (r.phones.some(P => diag(P).findings.length || / waiting$/.test(diag(P).line))) out.push('a mark that names another device\'s copy was read as deleting the copy kept: ' + r.phones.map(P => diag(P).line).join(' | '));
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
    const kept = async () => JSON.stringify((await r.C.rows()).filter(x => x.kind !== 'device'));
    const rows = await kept(), docs = JSON.stringify(r.C.all('u')), from = r.C.calls.length;
    A.E.cloudStop(true);
    if (A.rowNotes()) out.push('the rows\' notes are still on the phone after "Sign out"');
    r.clock.t += 5000; A.signIn(r.C); await A.sync(); await A.sync();
    if ((await kept()) !== rows) out.push('a row changed');
    if (JSON.stringify(r.C.all('u')) !== docs) out.push('a document changed');
    const sent = pushesOf(r.C, 'A', from).filter(k => !k.startsWith('device/'));
    if (sent.length) out.push('the phone sent rows: ' + sent.slice(0, 4).join(', '));
    if (!r.C.calls.slice(from).some(c => c.who === 'A' && c.name === 'list')) out.push('the phone did not read the list');
    await r.check(); out.push(...said(r));
    return out;
  },
  /* A request that gets no answer, before the account applied it or after: the rows end right all the same, and the rows are not switched off. */
  /* The account switches to its rows while this phone still mirrors, with the same workout open there and on the
     phone the rows decide on, which ticks set 2 after the switch. This phone ticks set 3: its write of the workout's
     row is refused (it was made over a copy the account no longer holds), and the read that follows says the rows
     decide. The mirror stops there: it never writes the row over the copy it just read. */
  async 'a phone still mirroring never writes the workout over the account\'s once the rows decide'(dir, R) {
    const out = [], name = acct();
    const r = await history({ dirs: [dir, dir], rows: R, name, outside: true, script: [{ p: 0, op: 'start', id: 'k1', v: '2026-11-22' }, { p: 0, op: 'tick', i: 0 }, { p: 0, op: 'check' }] });
    const B = r.phones[1];
    const draft = async () => (await r.C.rows()).find(x => x.kind === 'draft');
    const ticks = body => { const d = JSON.parse(body); return d ? d.ex[0].sets.map(x => (x.done ? 1 : 0)).join('') : 'closed'; };
    let row = await draft();
    const layout = JSON.parse((await r.C.rows()).find(x => x.kind === 'meta').body);
    await R.call(name, 'records', 'push', [[{ kind: 'meta', id: 'layout', body: JSON.stringify({ ...layout, decides: 'rows', level: 2, gen: 2 }), t: r.clock.t + 1000, dev: 'dev-S', a: 0 }]]);
    const w = JSON.parse(row.body); w.ex[0].sets[1].done = true;
    await R.call(name, 'records', 'push', [[{ kind: 'draft', id: 'draft', body: B.E.canon(w), t: r.clock.t + 2000, dev: 'dev-S', a: 0, over_t: row.t, over_dev: row.dev }]]);
    const calls = r.C.calls.length;
    await r.run({ p: 1, op: 'tick', i: 2 });
    await B.settle();
    row = await draft();
    const pushes = r.C.calls.slice(calls).filter(c => c.who === 'B' && c.name === 'push' && c.keys.includes('draft/draft')).length;
    if (ticks(row.body)[1] !== '1') out.push(`set 2, ticked after the switch on the phone the rows decide on, is no longer in the account's workout (${ticks(row.body)}, written by ${row.dev})`);
    if (pushes > 1) out.push(`the mirroring phone wrote the workout's row ${pushes} times, the second after the read that said the rows decide`);
    return out;
  },
  /* A build writes an account's first layout at its own level, as it raises any layout below it (raiseLevel): a phone
     on a build that would drop what this one keeps as records stops before it writes the account. */
  async 'the first layout says the level of the build that writes it'(dir, R) {
    const lv7 = copyWith(dir, [[/(export )?const LEVEL = \d+;/, 'export const LEVEL = 7;']]);
    try {
      const name = acct(), r = await history({ dirs: [lv7, lv7], rows: R, name, script: [{ p: 0, op: 'check' }] });
      const L = JSON.parse(((await r.C.rows()).find(x => x.kind === 'meta' && x.id === 'layout') || { body: 'null' }).body);
      return L && L.level === 7 && L.decides === 'docs' && L.gen === 1 ? [] : [`the first layout a build of level 7 writes is ${JSON.stringify(L)}`];
    } finally { fs.rmSync(lv7, { recursive: true, force: true }); }
  },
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
        const r = await history({ dirs: [dir, dir], rows: R, name: acct(), strict: true, switchable: true, script: [S6(0, 'check')] });
        const [A, B] = r.phones;
        if (reversed) for (const P of r.phones) { const col = P.E.cloud.db.collection; P.E.cloud.db.collection = q => ({ async get() { const x = await col(q).get(); return { docs: [...x.docs].reverse() }; } }); }
        B.drop = { kind: 'rows-push', when: 'before', n: 5 };
        await r.run(what === 'move' ? S6(1, 'move', { id: 's3', v: '2026-11-16' }) : S6(1, 'del', { id: 's3' }));
        B.drop = null; B.off = true;
        const sw = await A.E.switchNow();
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
    const r = await history({ dirs: [dir, dir], rows: R, name: acct(), strict: true, switchable: true, script: [S6(0, 'check')] });
    const [A, B] = r.phones;
    await r.run(S6(0, 'start', { id: 'k1', v: '2026-11-20' })); await r.run(S6(0, 'tick', { i: 0 })); await r.run(S6(0, 'check'));
    B.drop = { kind: 'rows-push', when: 'before', n: 5 };
    await r.run(S6(1, 'tick', { i: 1 }));
    B.drop = null; B.off = true;
    const sw = await A.E.switchNow();
    B.off = false;
    if (!sw) return ['the account did not switch'];
    await rounds(r);
    await r.run(S6(0, 'finish'));
    await r.check();
    return [...said(r), ...r.phones.flatMap(P => (JSON.stringify(repsOf(P, 'k1')) === '[11,12]' ? [] : [`k1 on ${P.name} holds reps ${JSON.stringify(repsOf(P, 'k1'))}, not [11,12]`]))];
  },
  /* After Switch back, a session saved to the documents whose row was not written (that phone's rows' write got no
     answer): the next phone to learn of Switch back reads the documents into its log, and never writes over them. */
  async 'a session saved to the documents after Switch back stays, its row not yet written'(dir, R) {
    const r = await history({ dirs: [dir, dir], rows: R, name: acct(), strict: false, switched: true, script: [S6(0, 'check')] });
    const [A, B] = r.phones;
    B.off = true;
    const back = await A.E.switchBack();
    if (back !== 'done') return ['Switch back answered ' + back];
    await A.E.cq(A.E.cloudPull); await A.settle();
    r.clock.t += 3600000;
    A.drop = { kind: 'rows-push', when: 'before', n: 9 };
    await r.run(S6(0, 'add', { id: 'x9', v: '2026-11-20' }));
    B.off = false; r.clock.t += 5000; await B.tick(); await B.sync();
    A.drop = null;
    await rounds(r, 4);
    const docs = Object.values(r.C.all('u')).flatMap(d => (d && d.sessions) || []).some(x => x.id === 'x9');
    return [...holds(r, 'x9', 'log'), ...(docs ? [] : ['the account\'s documents no longer hold x9'])];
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
  // Switch back from a phone that first signed in after the switch: the layout keeps `made` and `hold`, and the account never switches forward again by itself.
  async 'Switch back from a phone that signed in after the switch holds'(dir, R) {
    const r = await history({ dirs: [dir], rows: R, name: acct(), strict: true, switched: true, script: [S6(0, 'check')] });
    const [A] = r.phones;
    const made = (await layoutIn(r)).made;
    const C = await phoneOf(dir, { name: 'C', clock: r.clock, seed: 555 }).start(); C.signIn(r.C); await C.sync();
    await rounds(r, 2, [A, C]);
    const back = await C.E.switchBack();
    if (back !== 'done') return ['Switch back answered ' + back];
    await C.E.cq(C.E.cloudPull); await C.settle();
    for (let d = 1; d <= 5; d++) { r.clock.t += DAY; await rounds(r, 4, [C]); const g = C.E.gateNow(); if (g && g.holder) await C.E.forgetDevice(g.holder.dev); }
    const L = await layoutIn(r);
    return L.made === made && L.hold === true && L.decides === 'docs' ? [] : [`the layout after Switch back and five days: ${JSON.stringify(L)}`];
  },
  // Switch back holds on a later visit whose first read of the layout gets no answer.
  async 'Switch back holds when a later visit\'s first read of the layout has no answer'(dir, R) {
    const r = await history({ dirs: [dir], rows: R, name: acct(), strict: true, switched: true, script: [S6(0, 'check')] });
    let [A] = r.phones;
    if ((await A.E.switchBack()) !== 'done') return ['Switch back did not finish'];
    await A.E.cq(A.E.cloudPull); await A.settle();
    for (let d = 0; d < 4; d++) { r.clock.t += DAY; await rounds(r, 4, [A]); }
    r.clock.t += 3600000;
    const A2 = await phoneOf(dir, { name: 'A', clock: r.clock, storage: A.ls, seed: 9 }).start();
    A2.signIn(r.C);
    A2.drop = { kind: 'rows-pull', when: 'before', n: 1 };
    await A2.pull();
    for (let i = 0; i < 2; i++) { r.clock.t += 61000; await A2.tick(); await A2.sync(); }
    const L = await layoutIn(r);
    return L.decides === 'docs' && L.hold === true ? [] : [`the layout after that visit: ${JSON.stringify(L)}`];
  },
  // A phone that edited a session while it had not yet learnt of the switch keeps its edit's time: the later edit wins on every phone.
  async 'a later edit made before a phone crossed beats an earlier one'(dir, R) {
    const r = await history({ dirs: [dir, dir], rows: R, name: acct(), strict: true, switchable: true, script: [S6(0, 'note', { id: 's1', v: 'first' }), S6(0, 'check')] });
    const [A, B] = r.phones;
    B.off = true;
    if (!(await A.E.switchNow())) return ['the account did not switch'];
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
    const r = await history({ dirs: [dir, dir], rows: R, name: acct(), strict: true, switchable: true, script: [S6(0, 'note', { id: 's1', v: 'first' }), S6(0, 'check')] });
    const [A, B] = r.phones;
    B.off = true;
    await r.run(S6(1, 'note', { id: 's1', v: 'typed on B with no signal' }));
    if (!(await A.E.switchNow())) return ['the account did not switch'];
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
    const r = await history({ dirs: [dir, dir], rows: R, name: acct(), strict: true, switchable: true, script: [S6(0, 'check')] });
    const [A, B] = r.phones;
    B.off = true;
    if (!(await A.E.switchNow())) return ['the account did not switch'];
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
      const r = await history({ dirs: [dir, dir], rows: R, name: acct(), strict: true, switchable: true, script: [S6(0, 'check')] });
      const [A, B] = r.phones;
      await r.run(S6(0, 'start', { id: 'k1', v: '2026-11-20' })); await r.run(S6(0, 'tick', { i: 0 })); await r.run(S6(0, 'tick', { i: 1 })); await r.run(S6(0, 'check'));
      B.off = true;
      if (!(await A.E.switchNow())) return [...out, 'the account did not switch'];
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
  // A profile photo changed while the rows decide is the one every phone holds after Switch back.
  async 'the profile photo stays after Switch back'(dir, R) {
    const r = await history({ dirs: [dir, dir], rows: R, name: acct(), strict: true, switchable: true, script: [S6(0, 'check')] });
    const [A, B] = r.phones;
    const pic = n => 'data:image/jpeg;base64,' + Buffer.from(('photo ' + n + ' ').repeat(20)).toString('base64');
    const set = async (P, n) => { P.ls.set(P.E.KEY + '.photo', pic(n)); const was = JSON.parse(P.ls.get(P.E.KEY + '.photoSync') || 'null'); P.ls.set(P.E.KEY + '.photoSync', JSON.stringify({ uid: 'u', et: Math.max(r.clock.t, was ? was.et + 1 : 0), up: true })); await P.E.cq(P.E.photoFlush); await P.settle(); r.clock.t += 5000; await P.sync(); await P.sync(); };
    await set(A, 1); await rounds(r, 2);
    if (!(await A.E.switchNow())) return ['the account did not switch'];
    await rounds(r, 2);
    await set(A, 2); await rounds(r, 2);
    if ((await A.E.switchBack()) !== 'done') return ['Switch back did not finish'];
    await A.E.cq(A.E.cloudPull); await A.settle();
    await rounds(r);
    return r.phones.filter(P => P.ls.get(P.E.KEY + '.photo') !== pic(2)).map(P => `${P.name} holds another photo than the one set last`);
  },
  // A phone that reads the account's list afresh after Switch back does not wait for good on the row of the lists' order: its daily check runs.
  async 'a phone that reads the account afresh after Switch back runs its daily check'(dir, R) {
    const r = await history({ dirs: [dir], rows: R, name: acct(), strict: true, switched: true, script: [S6(0, 'check')] });
    const [A] = r.phones;
    if ((await A.E.switchBack()) !== 'done') return ['Switch back did not finish'];
    await A.E.cq(A.E.cloudPull); await A.settle();
    const C = await phoneOf(dir, { name: 'C', clock: r.clock, seed: 556 }).start(); C.signIn(r.C); await C.sync();
    r.clock.t += DAY; await rounds(r, 4, [A, C]);
    const N = C.rowNotes() || {};
    return [...Object.keys(N.wait || {}).map(k => `C waits on ${k}`), ...(N.chk && N.chk.day ? [] : ['C\'s daily check never ran'])];
  }
  ,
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
    const kept = async () => JSON.stringify((await r.C.rows()).filter(x => x.kind !== 'device').map(x => [x.kind, x.id, x.body, x.t, x.dev, x.gone_saw, x.gone_good]));
    const rows = await kept(), from = r.C.calls.length;
    A.E.cloudStop(true);
    r.clock.t += 5000; A.signIn(r.C); await A.sync(); await A.sync();
    const out = (await kept()) !== rows ? ['a row changed at the sign-in'] : [];
    const sent = pushesOf(r.C, 'A', from).filter(k => !k.startsWith('device/'));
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
  /* A session's date moved across the 15th on a phone still on the documents, the account switched by the other phone
     between that phone's two document writes: the documents hold it twice, the old copy unchanged since the switch's
     frozen copy. The look takes the copy the documents changed, so the move is kept, in either listing order (REV37-4). */
  async 'a session moved across the 15th as the account switches between its two writes keeps the move'(dir, R) {
    const out = [];
    for (const [id, to] of [['s1', '2026-11-03'], ['s2', '2026-11-20']])
      for (const reversed of [false, true]) {
        const r = await history({ dirs: [dir, dir], rows: R, name: acct(), strict: true, switchable: true, script: [S6(0, 'check')] });
        const [A, B] = r.phones;
        if (reversed) for (const P of r.phones) { const col = P.E.cloud.db.collection; P.E.cloud.db.collection = q => ({ async get() { const x = await col(q).get(); return { docs: [...x.docs].reverse() }; } }); }
        let switched = null;
        B.hook = async (kind, when) => { if (switched === null && kind === 'set' && when === 'after') { switched = false; switched = await A.E.switchNow(); } };
        await r.run(S6(1, 'move', { id, v: to }));
        B.hook = null;
        const tag = `${id} to ${to}${reversed ? ', listed the other way' : ''}: `;
        if (!switched) { out.push(tag + 'the account did not switch between the two writes'); continue; }
        await r.run(S6(0, 'check'));
        const row = (await r.C.rows()).find(x => x.kind === 'session' && x.id === id);
        const rowDate = row && row.body ? JSON.parse(row.body).date : null;
        out.push(...[...said(r), ...r.phones.flatMap(P => { const x = P.state().sessions.find(q => q.id === id); return x && x.date === to ? [] : [`${id} on ${P.name} is dated ${x ? x.date : '(none)'}`]; }), ...(rowDate === to ? [] : [`the account's row of ${id} is dated ${rowDate}`])].map(x => tag + x));
      }
    return out;
  },
  /* A session added on C before the switch, taken in from the documents by B as it comes back online after the switch
     (that read's write refused, so never agreed in B's base), and deleted on C since: B's crossing reads its copy as the
     documents' own, no change of B's, so C's delete stands on every phone (found by the histories with the lifter
     acting inside a request, seed 38087 shrunk). */
  async 'a copy taken in from the documents as a phone comes back after the switch is no change of its own'(dir, R) {
    const r = await history({ dirs: [dir, dir, dir], rows: R, name: acct(), strict: true, switchable: true, script: [S6(2, 'add', { id: 'x5', v: '2026-11-03' }), S6(1, 'off'), S6(0, 'midst', { then: { op: 'bw', id: 'w1', v: 61.2, d: '2026-10-17' }, kind: 'list', when: 'after' }), S6(1, 'move', { id: 's1', v: '2026-11-10' }), S6(0, 'switch'), S6(2, 'del', { id: 'x5' }), S6(2, 'check')] });
    return [...said(r), ...holds(r, 'x5', 'trash')];
  },
  /* One workout on two phones, the documents deciding: a set ticked on B that A had not seen when it tapped Finish, then
     a workout note typed on B, which reads the workout closed beside A's session from before A joined that set: B's
     join keeps the set, so no phone loses it (found by the histories with the lifter acting inside a request, seed
     32075 shrunk; a regression of 2.79 on 2.78.2, whose join dropped the set and lost only the note). */
  async 'a set the finishing phone had not seen stays when the documents join the other phone\'s copy'(dir, R) {
    const r = await history({ dirs: [dir, dir], rows: R, name: acct(), strict: true, switchable: true, script: [S6(1, 'start', { id: 'k8', v: '2026-11-10' }), S6(0, 'race', { q: 1 }), S6(0, 'tick', { i: 2 }), S6(1, 'tick', { i: 0 }), S6(0, 'finish'), S6(1, 'wnote', { v: 'w9' }), S6(0, 'check')] });
    return [...said(r), ...r.phones.flatMap(P => (JSON.stringify((repsOf(P, 'k8') || []).slice().sort()) === '[11,13]' ? [] : [`k8 on ${P.name} holds reps ${JSON.stringify(repsOf(P, 'k8'))}, not 11 and 13`]))];
  },
  /* Two tabs of one phone, the documents deciding: two sessions deleted on one day, in an order their ids sort against,
     leave Recently deleted in one order in both tabs, so the tabs stop writing the core document over each other
     (REV37-9). */
  async 'two tabs hold Recently deleted in one order and stop writing'(dir, R) {
    const r = await history({ dirs: [dir, dir, dir], tabs: { 1: 0 }, rows: R, name: acct(), strict: true, switchable: true, script: [S6(2, 'del', { id: 's1' }), S6(0, 'check'), S6(0, 'del', { id: 's4' }), S6(0, 'check')] });
    const order = P => P.state().trash.map(t => t.id).join(',');
    return [...said(r), ...(order(r.phones[0]) === order(r.phones[1]) ? [] : [`the tabs hold Recently deleted as ${order(r.phones[0])} and ${order(r.phones[1])}`])];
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
      await A.settle(); if (!(await A.E.switchNow())) { out.push(`${how}: the account did not switch`); continue; } await A.sync();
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
      if (mode === 'rows') { await A.settle(); if (!(await A.E.switchNow())) out.push('rows: the account did not switch'); await A.sync(); }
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
      if (mode === 'rows') { await A.settle(); if (!(await A.E.switchNow())) out.push('rows: the account did not switch'); await A.sync(); }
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
  /* Two different workouts, each kept on its own phone, when one phone taps Switch back: the documents hold one
     workout, so the other phone's crossing back keeps the later one open and saves the other's sets in History, as
     the documents do with two workouts; neither loses a set (REV37-5). */
  async 'two different workouts at Switch back keep every set'(dir, R) {
    const r = await history({ dirs: [dir, dir], rows: R, name: acct(), strict: false, switched: true, script: [S6(1, 'off'), S6(0, 'start', { id: 'w1', v: '2026-11-20' }), S6(0, 'tick', { i: 0 }), S6(0, 'sync'), S6(1, 'start', { id: 'w2', v: '2026-11-20' }), S6(1, 'tick', { i: 3 }), S6(1, 'on'), S6(1, 'sync'), S6(0, 'sync'), S6(1, 'sync')] });
    const [A, B] = r.phones;
    if (!B.state().draft || B.state().draft.id !== 'w2' || !A.state().draft || A.state().draft.id !== 'w1') return ['the two workouts are not each on their own phone before Switch back'];
    if ((await A.E.switchBack()) !== 'done') return ['Switch back failed'];
    await r.run(S6(1, 'sync')); await r.run(S6(0, 'sync'));
    await rounds(r);
    // A set is kept where it is open with that set ticked, or in its session in History.
    const kept = (P, id, reps) => { const d = P.state().draft; if (d && d.id === id && d.ex[0].sets.some(x => x.done && x.r === reps)) return true; const x = P.state().sessions.find(q => q.id === id); return !!x && x.ex.some(e => e.sets.some(q => q.r === reps)); };
    return r.phones.flatMap(P => [['w1', 11], ['w2', 14]].flatMap(([id, reps]) => (kept(P, id, reps) ? [] : [`${id}'s set of ${reps} reps is in no open workout or session on ${P.name}`])));
  },
  /* Switch back stopped half way, its documents written and its layout's write unanswered, the rows still deciding:
     the look at a later phone's crossing leaves Switch back's documents alone, so a session deleted since stays deleted
     (REV37-8). */
  async 'a Switch back stopped half way brings back nothing deleted since'(dir, R) {
    const r = await history({ dirs: [dir, dir], rows: R, name: acct(), strict: true, switched: true, script: [S6(0, 'check')] });
    const [A, B] = r.phones;
    // The phone that taps Switch back sorts after the other, so the documents' copy is written as by the later device.
    const [P, Q] = A.E.cloud.devId > B.E.cloud.devId ? [A, B] : [B, A];
    const qi = r.phones.indexOf(Q);
    await r.run(S6(qi, 'note', { id: 's2', v: 'edited after the switch' }));
    await r.run(S6(0, 'check'));
    let docs = 0;
    P.hook = async (kind, when) => { if (kind === 'set' && when === 'after') docs++; if (kind === 'rows-push' && when === 'before' && docs > 0) throw Object.assign(new Error('offline'), { code: 'unavailable' }); };
    const back = await P.E.switchBack();
    P.hook = null;
    if (back === 'done' || !docs) return [`Switch back was not stopped half way (${back}, ${docs} documents written)`];
    await r.run(S6(qi, 'del', { id: 's2' })); await r.run(S6(0, 'check'));
    await r.run(S6(qi, 'forgood', { id: 's2' })); await r.run(S6(0, 'check'));
    const C = await phoneOf(dir, { name: 'C', clock: r.clock, seed: 303 }).start();
    C.signIn(r.C); await C.sync();
    await rounds(r, 3, [A, B, C]);
    return [...said(r), ...[A, B, C].flatMap(X => (whereIs(X, 's2') === 'nowhere' ? [] : [`s2 on ${X.name} is ${whereIs(X, 's2')}`]))];
  },
  /* A Switch back stopped after its documents and before its layout leaves the rows deciding; the next phone to cross
     (one signing in, or one on the documents offline since before the switch) reads Switch back's documents as none
     of the documents' own, so every record stays where it was on every phone: none to Recently deleted, none deleted
     for good, on a log longer than Recently deleted keeps (REV38-1). */
  async 'a Switch back stopped half way leaves every record where it was, whichever phone crosses next'(dir, R) {
    const DATES = ['2026-10-17', '2026-10-27', '2026-11-03', '2026-11-10', '2026-11-16', '2026-11-20', '2025-12-30'];
    const out = [];
    for (const who of ['a phone signing in', 'a phone on the documents']) {
      const adds = Array.from({ length: 26 }, (_, i) => S6(0, 'add', { id: 'x' + (100 + i), v: DATES[i % DATES.length] }));
      const docsPhone = who === 'a phone on the documents';
      const r = await history({ dirs: docsPhone ? [dir, dir, dir] : [dir, dir], rows: R, name: acct(), strict: true, switchable: true, script: [...adds, S6(0, 'check'), ...(docsPhone ? [S6(2, 'off')] : []), S6(0, 'switch'), S6(0, 'sync'), S6(1, 'sync')] });
      const [A, B] = r.phones;
      if (!A.E.rowsDecideHere()) { out.push(who + ': the account did not switch'); continue; }
      const held = A.state().sessions.map(x => x.id).sort();
      let docs = 0;
      A.hook = async (kind, when) => { if (kind === 'set' && when === 'after') docs++; if (kind === 'rows-push' && when === 'before' && docs > 0) throw Object.assign(new Error('offline'), { code: 'unavailable' }); };
      const back = await A.E.switchBack();
      A.hook = null;
      if (back === 'done' || !docs) { out.push(`${who}: Switch back was not stopped half way (${back}, ${docs} documents written)`); continue; }
      let C;
      if (docsPhone) { C = r.phones[2]; C.off = false; r.clock.t += 61000; await C.tick(); await C.sync(); }
      else { C = await phoneOf(dir, { name: 'C', clock: r.clock, seed: 303 }).start(); C.signIn(r.C); await C.sync(); }
      const all = docsPhone ? r.phones : [A, B, C];
      await rounds(r, 3, all);
      for (const X of all) {
        const have = X.state().sessions.map(x => x.id).sort();
        const gone = held.filter(id => !have.includes(id));
        if (gone.length) out.push(`${who}: ${gone.length} of ${held.length} sessions left the log on ${X.name} (${gone.slice(0, 4).join(', ')}${gone.length > 4 ? ', ...' : ''}), ${X.state().trash.filter(t => t.kind === 'session').length} in Recently deleted`);
      }
      const good = (await r.C.rows()).filter(x => x.kind === 'session' && x.gone_good).length;
      if (good) out.push(`${who}: ${good} sessions deleted for good on the account`);
      out.push(...said(r).map(x => who + ': ' + x));
    }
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
  /* The documents deciding: A's deletion of s4 lands with its answer lost, A restores s4, and B, reading the deletion
     half landed (its entry in Recently deleted, the session still in its half-month), completes it. A's restore took
     the entry out and B's deletion the session: a copy put back here is never left in no place by a deletion it had
     not seen, so s4 stays in the log on both phones, as the rows decide a put-back against a deletion. */
  async 'a copy put back is never left in no place by a deletion it had not seen'(dir, R) {
    const r = await history({ dirs: [dir, dir], rows: R, name: acct(), strict: true, script: [{ p: 0, op: 'drop', kind: 'set', when: 'after' }, S6(0, 'del', { id: 's4' }), S6(0, 'restore', { id: 's4' }), S6(1, 'pull'), S6(0, 'check')] });
    return [...said(r), ...holds(r, 's4', 'log')];
  },
  /* A tab that has not yet heard that another tab of its phone switched the account reads the notes the other tab
     crossed with as they are, never as a Switch back: a set ticked in each tab of one workout in the same moment is
     joined, the workout stays open in both, and nothing is saved to History or said of it (REV40). */
  async 'a tab that has not heard the switch never crosses back'(dir, R) {
    const r = await history({ dirs: [dir, dir, dir], tabs: { 1: 0 }, rows: R, name: acct(), strict: true, switchable: true, script: [S6(1, 'switch'), S6(1, 'start', { id: 'k2', v: '2026-10-17' }), S6(1, 'tick', { i: 0 }), S6(0, 'tick', { i: 2 }), S6(0, 'check')] });
    const out = [...said(r), ...toldOf(r, /workout/i)];
    if (r.switchedAt === undefined || r.switchedAt === null) out.push('the account did not switch');
    for (const P of r.phones) {
      const d = P.state().draft;
      const reps = d && d.id === 'k2' ? d.ex[0].sets.filter(x => x.done).map(x => x.r) : null;
      if (JSON.stringify(reps) !== '[11,13]') out.push(`the workout open on ${P.name} holds ${JSON.stringify(reps)}, not [11,13]`);
      if (P.state().sessions.some(x => x.id === 'k2')) out.push(`a session k2 is in History on ${P.name}`);
    }
    return out;
  },
  /* A tab crosses back only on the account's own word, asked as it crosses, never on a reading of the layout it holds,
     which can be older than the account's: its read answered just before another phone switches the account and
     taken in just after (that phone's crossing reaches this tab's phone through the other tab), or the layout kept on
     the phone, met as the app opens, written for another account or left unreadable, with a set ticked and not yet
     sent when the app was closed. The open workout keeps every set ticked, it is never saved to History while open,
     and nothing is said of it. */
  async 'a tab never crosses back on a reading of the layout older than the account\'s'(dir, R) {
    const out = [];
    const layoutKey = P => P.E.KEY + '.rows.layout';
    const openWith = (r, want) => {
      const got = [...said(r), ...toldOf(r, /workout/i)];
      for (const P of r.phones) {
        const d = P.state().draft;
        const reps = d && d.id === 'k2' ? d.ex[0].sets.filter(x => x.done).map(x => x.r) : null;
        if (JSON.stringify(reps) !== JSON.stringify(want)) got.push(`the workout open on ${P.name} holds ${JSON.stringify(reps)}, not ${JSON.stringify(want)}`);
        if (P.state().sessions.some(x => x.id === 'k2')) got.push(`a session k2 is in History on ${P.name}`);
      }
      return got;
    };
    {
      const r = await history({ dirs: [dir, dir, dir], tabs: { 1: 0 }, rows: R, name: acct(), strict: true, switchable: true, script: [S6(0, 'check')] });
      const [A, B, C] = r.phones;
      let inside = null;
      A.hook = async (kind, when) => { if (kind === 'rows-pull' && when === 'after') { A.hook = null; inside = await C.E.switchNow(); await C.tick(); await B.sync(); } };
      await r.run(S6(0, 'sync'));
      const got = inside === true ? [] : ['the account did not switch inside A\'s read'];
      for (const x of [S6(1, 'start', { id: 'k2', v: '2026-10-17' }), S6(1, 'tick', { i: 0 }), S6(0, 'tick', { i: 2 }), S6(0, 'sync'), S6(0, 'check')]) await r.run(x);
      got.push(...openWith(r, [11, 13]));
      if (got.length) out.push('a read answered before the switch, taken in after: ' + got.slice(0, 3).join('; '));
    }
    for (const [way, text] of [['the app opened with the kept layout another account\'s', JSON.stringify({ acct: 'v', decides: 'docs', level: 1 })], ['the app opened with the kept layout unreadable', '{"acct":']]) {
      const r = await history({ dirs: [dir, dir], rows: R, name: acct(), strict: true, switched: true, script: [S6(1, 'start', { id: 'k2', v: '2026-10-17' }), S6(1, 'tick', { i: 0 }), S6(0, 'check')] });
      const A = r.phones[0];
      A.ls.set(layoutKey(A), text);
      A.off = true;
      await r.run(S6(0, 'tick', { i: 2 }));
      await r.run(S6(1, 'tick', { i: 1 }));
      const A2 = await phoneOf(dir, { name: 'A', clock: r.clock, seed: 101, storage: A.ls }).start();
      A2.signIn(r.C);
      r.phones[0] = A2;
      await A2.pull();
      await r.run(S6(0, 'check'));
      const got = openWith(r, [11, 12, 13]);
      if (got.length) out.push(way + ': ' + got.slice(0, 3).join('; '));
    }
    return out;
  },
  /* A crossing back asks the account first (above). Where that ask gets no answer, or an answer with no layout this
     build reads, the sync says so and tries again, as for any request that fails, and what the lifter typed is sent
     once it can be, never left on the phone with nothing said: after another phone's Switch back, the ask lost once
     with signal; two tabs, the other switching the account, this one with no signal until it comes back; and the
     account's rows lost, where nothing is crossed and every log keeps what it holds. */
  async 'a crossing back whose ask fails says so and tries again'(dir, R) {
    const out = [];
    const docNote = (r, id) => { const D = r.C.all('u'); for (const d of Object.values(D)) for (const x of (d && d.sessions) || []) if (x.id === id) return x.notes; return null; };
    const rowNote = async (r, id) => { const x = (await r.C.rows()).find(y => y.kind === 'session' && y.id === id); return x ? JSON.parse(x.body).notes : null; };
    const crossed = P => { try { return !!(P.rowNow() || {}).crossed; } catch (e) { return 'unreadable'; } };
    const noAnswer = () => Object.assign(new Error('offline'), { code: 'unavailable' });
    {
      const r = await history({ dirs: [dir, dir], rows: R, name: acct(), strict: true, switched: true, script: [S6(0, 'check')] });
      const [A, B] = r.phones;
      const got = [];
      if ((await A.E.switchBack()) !== 'done') got.push('Switch back did not finish');
      let heard = false, lost = false;
      B.hook = async (kind, when) => {
        if (heard && !lost && when === 'before') { lost = true; throw noAnswer(); }
        if (kind === 'rows-pull' && when === 'after') heard = true;
      };
      await r.run(S6(1, 'note', { id: 's1', v: 'typed on B' }));
      if (!lost) got.push('no request of B went unanswered');
      if (B.E.cloud.status !== 'offline') got.push(`B says "${B.E.cloud.status}" once its ask got no answer`);
      for (let i = 0; i < 10; i++) { r.clock.t += 61000; await B.tick(); }
      B.hook = null;
      if (docNote(r, 's1') !== 'typed on B') got.push(`ten minutes on, the account's documents hold s1's note ${JSON.stringify(docNote(r, 's1'))}`);
      if (crossed(B) !== false) got.push('B has not crossed back');
      await r.run(S6(0, 'check'));
      got.push(...said(r));
      if (got.length) out.push('after a Switch back, the ask lost once: ' + got.slice(0, 3).join('; '));
    }
    {
      const r = await history({ dirs: [dir, dir, dir], tabs: { 1: 0 }, rows: R, name: acct(), strict: true, switchable: true, script: [S6(0, 'check')] });
      const [A, B] = r.phones;
      const got = [];
      if (!(await B.E.switchNow())) got.push('the account did not switch');
      await B.tick();
      A.off = true; B.off = true;
      await r.run(S6(0, 'note', { id: 's1', v: 'typed in tab A, no signal' }));
      if (A.E.cloud.status !== 'offline') got.push(`tab A says "${A.E.cloud.status}" with no signal`);
      B.off = false;
      await A.online();
      for (let i = 0; i < 3; i++) { r.clock.t += 61000; await A.tick(); }
      if ((await rowNote(r, 's1')) !== 'typed in tab A, no signal') got.push(`with the signal back, the account's row of s1 holds note ${JSON.stringify(await rowNote(r, 's1'))}`);
      await r.run(S6(0, 'check'));
      got.push(...said(r));
      if (got.length) out.push('two tabs, no signal: ' + got.slice(0, 3).join('; '));
    }
    {
      const name = acct();
      const r = await history({ dirs: [dir, dir], rows: R, name, strict: true, switched: true, script: [S6(1, 'note', { id: 's1', v: 'typed before the loss' }), S6(0, 'check')] });
      const [A, B] = r.phones;
      const got = [];
      const kept = await R.admin(`select * from public.records where user_id = $1`, [R.uuidOf(name)]);
      await R.admin(`delete from public.records where user_id = $1`, [R.uuidOf(name)]);
      r.versions.clear();
      await r.run(S6(1, 'note', { id: 's2', v: 'typed after the loss' }));
      for (let i = 0; i < 10; i++) { r.clock.t += 61000; await B.tick(); }
      await A.sync();
      for (const P of r.phones) {
        if (P.E.cloud.status !== 'offline') got.push(`${P.name} says "${P.E.cloud.status}" with the account's rows gone`);
        // REV41-5: not "Offline", which waiting never ends, but the account needing attention, with why.
        if (!P.E.cloud.err || !/account/.test(P.E.cloud.err)) got.push(`${P.name} reads "${P.E.cloud.status}: ${P.E.cloud.err}", as offline, not as the account needing attention`);
        const n1 = (P.state().sessions.find(x => x.id === 's1') || {}).notes;
        if (n1 !== 'typed before the loss') got.push(`${P.name}'s s1 holds note ${JSON.stringify(n1)}`);
      }
      const n2 = (B.state().sessions.find(x => x.id === 's2') || {}).notes;
      if (n2 !== 'typed after the loss') got.push(`B's s2 holds note ${JSON.stringify(n2)}`);
      /* The rows put back as they were (a restore by the account's owner, the account's own rules off so they land as
         kept): with nothing tapped, each phone asks again on its own and is saving again within ten minutes (REV43-F4:
         said once, the phones stopped asking and said the account needed attention until the app was opened again). */
      const gen = (await R.admin(`select column_name from information_schema.columns where table_schema='public' and table_name='records' and (is_generated='ALWAYS' or column_default is not null and identity_generation is not null)`)).map(x => x.column_name);
      const cols = Object.keys(kept[0] || {}).filter(c => !gen.includes(c));
      await R.admin(`set session_replication_role = replica`);
      for (const row of kept) await R.admin(`insert into public.records (${cols.join(',')}) values (${cols.map((_, i) => '$' + (i + 1)).join(',')})`, cols.map(c => row[c]));
      await R.admin(`set session_replication_role = origin`);
      for (let i = 0; i < 10; i++) { r.clock.t += 61000; for (const P of r.phones) await P.tick(); }
      for (const P of r.phones) if (P.E.cloud.status !== 'synced') got.push(`${P.name} reads "${P.E.cloud.status}: ${P.E.cloud.err}" ten minutes after the rows are back, nothing tapped`);
      if (got.length) out.push('the account\'s rows lost: ' + got.slice(0, 3).join('; '));
    }
    return out;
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
      const r = await history({ dirs: [dir, dir], rows: R, name: acct(), strict: true, script: [S6(1, 'off'), cut(0), ...steps, S6(1, 'on'), S6(1, 'pull'), S6(0, 'check')] });
      for (const P of r.phones) if (!P.state().trash.some(t => t.id === id)) out.push(`${way}: ${id} on ${P.name} is ${P.state().sessions.concat(P.state().cardio).some(x => x.id === id) ? 'in the log' : 'nowhere'}, not in Recently deleted`);
      out.push(...said(r).map(x => way + ': ' + x));
    }
    return out;
  },
  /* NEW-241's actions, both phones then reading the account in the same moment (B's whole read falls just before A's
     first write of what A read): every phone reading the same documents decides an entry beside its live copy alike,
     so the restore stands on both and the session is never left in no place. */
  async 'a restore and a deletion it undid, read by both phones at once, decided alike'(dir, R) {
    const r = await history({ dirs: [dir, dir], rows: R, name: acct(), strict: true, script: [S6(1, 'del', { id: 's2' }), S6(1, 'check'), S6(0, 'forgood', { id: 's2' }), S6(0, 'start', { id: 'k5', v: '2026-10-27' }), S6(1, 'undo'), S6(0, 'wnote', { v: 'w12' }), S6(0, 'undo')] });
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
    const r = await history({ dirs: [dir, dir], rows: R, name: acct(), strict: true, script: [S6(0, 'note', { id: 's4', v: 'edited on A' }), noSignal(1, 2), S6(1, 'del', { id: 's4' }), S6(0, 'pull'), S6(0, 'del', { id: 's4' }), S6(0, 'forgood', { id: 's4' }), S6(0, 'sync'), online(1), S6(0, 'check')] });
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
    const r = await history({ dirs: [dir, dir], rows: R, name: acct(), strict: true, script: [S6(1, 'del', { id: 's2' }), S6(1, 'check'), S6(0, 'forgood', { id: 's2' }), S6(0, 'start', { id: 'k5', v: '2026-10-27' }), S6(1, 'undo'), S6(0, 'wnote', { v: 'w12' }), S6(0, 'undo'), S6(0, 'check')] });
    return [...said(r), ...holds(r, 's2', 'log')];
  },
  /* After a Switch back stopped half way (or not tried), a session C restored offline on the documents, against B's
     restore and edit on the rows, is only put back: B's edit stands on every phone when C crosses, read from what C
     last knew of the row, though Switch back wrote over the documents (REV39-5). */
  async 'a copy only put back never beats an edit at a crossing after a Switch back stopped half way'(dir, R) {
    const out = [];
    const offline = () => Object.assign(new Error('offline'), { code: 'unavailable' });
    for (const stop of ['none', 'core', 'all']) {
      const r = await history({ dirs: [dir, dir, dir], rows: R, name: acct(), strict: true, switchable: true, script: [S6(0, 'del', { id: 's3' }), S6(0, 'check'), S6(2, 'off'), S6(0, 'switch'), S6(0, 'sync'), S6(1, 'sync'), S6(1, 'restore', { id: 's3' }), S6(1, 'note', { id: 's3', v: 'b edit on the rows' }), S6(1, 'sync'), S6(0, 'sync'), S6(2, 'restore', { id: 's3' })] });
      const [A, , C] = r.phones;
      if (stop !== 'none') {
        let docs = 0;
        const lim = stop === 'core' ? 1 : Infinity;
        A.hook = async (kind, when) => { if (kind === 'set' && when === 'before' && docs >= lim) throw offline(); if (kind === 'set' && when === 'after') docs++; if (kind === 'rows-push' && when === 'before' && docs > 0) throw offline(); };
        const back = await A.E.switchBack();
        A.hook = null;
        if (back === 'done' || !docs) { out.push(`Switch back stopped ${stop}: it was not stopped half way (${back})`); continue; }
      }
      C.off = false;
      r.clock.t += 61000;
      await C.tick();
      await C.sync();
      await rounds(r, 3);
      out.push(...[...holds(r, 's3', 'log', 'b edit on the rows'), ...toldOf(r, /edited on two devices/)].map(x => `Switch back ${stop === 'none' ? 'not tried' : 'stopped after ' + (stop === 'core' ? 'its first document' : 'every document')}: ${x}`));
    }
    return out;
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
  /* A phone that synced on a build that fingerprinted each entry of Recently deleted with its moment (the preview of
     2026-11-28, 4189e9c) and is then opened on this build: its stored bases name those entries as it saved them, so a
     restore or a Delete for good made on the other phone stands on both, the documents deciding (REV39-3). */
  async 'a phone updated from the preview of 2026-11-28 reads its stored bases of Recently deleted'(dir, R) {
    const out = [];
    const early = sourceAt('4189e9c50c8bb3d2759008e2a714c1b9779cb760');
    for (const [what, want] of [['restore', 'log'], ['forgood', 'nowhere']]) {
      const r = await history({ dirs: [early, dir], rows: R, name: acct(), script: [S6(0, 'del', { id: 's2' }), S6(0, 'check')] });
      const A = await phoneOf(dir, { name: 'A', storage: r.phones[0].ls, clock: r.clock, seed: 111 }).start();
      A.signIn(r.C);
      r.phones[0] = A;
      await A.sync();
      A.off = true;
      await r.run(S6(0, 'set', { v: 'typed on A' }));
      await r.run(S6(1, what, { id: 's2' }));
      await r.phones[1].sync();
      A.off = false;
      r.clock.t += 61000;
      await A.tick();
      await A.sync();
      await rounds(r, 3);
      out.push(...[...holds(r, 's2', want), ...r.phones.flatMap(P => (P.state().settings.userName === 'typed on A' ? [] : [`the name on ${P.name} is ${P.state().settings.userName}`]))].map(x => `a ${what === 'restore' ? 'restore' : 'Delete for good'} on B: ${x}`));
    }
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
     it is a copy of changed place on the other phone, brings the copy back where it was, on both phones, the
     documents deciding or the rows (REV39-1). */
  async 'Undo of an action on a copy put aside brings it back after the session changed elsewhere'(dir, R) {
    const out = [];
    const asideOf = (P, id) => P.state().trash.filter(t => t.clash && t.id.startsWith(id + '-dup'));
    const ACTS = {
      'a restore': P => { const x = asideOf(P, 's1')[0]; P.E.act(() => { const St = P.state(); P.E.setState(P.E.normalize({ ...St, trash: St.trash.filter(y => y !== x), sessions: [...St.sessions, x.data] })); }, { undo: true }); },
      'a Delete for good': P => { const x = asideOf(P, 's1')[0]; P.E.act(() => { const St = P.state(); St.trash = St.trash.filter(y => y !== x); }, { undo: true }); },
      'an Empty of Recently deleted': P => { P.E.act(() => { P.state().trash = []; }, { undo: true }); }
    };
    for (const rows of [false, true])
      for (const [name, act] of Object.entries(ACTS)) {
        const tag = `${name} of the copy put aside, the ${rows ? 'rows' : 'documents'} deciding: `;
        const r = await history({ dirs: [dir, dir], rows: R, name: acct(), strict: false, switchable: rows, script: [S6(0, 'off'), S6(0, 'move', { id: 's1', v: '2026-11-03' }), S6(1, 'note', { id: 's1', v: 'b edit' }), S6(0, 'on'), S6(0, 'sync'), S6(1, 'sync'), S6(0, 'check'), ...(rows ? [S6(0, 'switch'), S6(0, 'check')] : [])] });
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
  /* Two tabs of one phone, the documents deciding: a note typed in one tab is kept when the other tab, not yet having
     heard that save, takes in a change from the account (REV38-10). */
  async 'a pull in one tab keeps what the other tab saved before it was heard'(dir, R) {
    const r = await history({ dirs: [dir, dir, dir], tabs: { 1: 0 }, rows: R, name: acct(), strict: true, switchable: true, script: [S6(0, 'off'), S6(2, 'add', { id: 'x13', v: '2025-12-30' }), S6(0, 'note', { id: 's4', v: 'n15' }), { p: 1, op: 'sync', now: true }, S6(0, 'check')] });
    return [...said(r), ...holds(r, 's4', 'log', 'n15'), ...holds(r, 'x13', 'log')];
  },
  /* Undo of a delete after the session was moved across the 15th on the other phone: the session stays once, on its
     new date, and nothing of it is left in Recently deleted, the rows deciding or the documents (REV38-9). */
  async 'Undo of a delete after a move elsewhere leaves no copy in Recently deleted'(dir, R) {
    const out = [];
    for (const rows of [true, false]) {
      const r = await history({ dirs: [dir, dir], rows: R, name: acct(), strict: true, ...(rows ? { switched: true } : {}), script: [S6(1, 'off'), S6(0, 'del', { id: 's1' }), S6(1, 'move', { id: 's1', v: '2026-11-03' }), S6(1, 'on'), S6(1, 'sync'), S6(0, 'sync'), S6(0, 'undo'), S6(0, 'check')] });
      const tag = `the ${rows ? 'rows' : 'documents'} deciding: `;
      out.push(...[...said(r), ...holds(r, 's1', 'log'), ...r.phones.flatMap(P => [...P.state().sessions.filter(x => x.id === 's1' && x.date !== '2026-11-03').map(x => `s1 on ${P.name} is on ${x.date}, not 2026-11-03`), ...P.state().trash.filter(t => t.id.startsWith('s1')).map(t => `${t.id} is in Recently deleted on ${P.name}`)])].map(x => tag + x));
    }
    return out;
  },
  /* A copy the rule keeps over a later one is timed just past it, never as now: B's edit kept over A's restore stays
     earlier than the note A typed after the restore, offline, so A's later note stands on both phones (REV38-3). */
  async 'a copy kept over a later one never beats an edit made after it elsewhere'(dir, R) {
    const r = await history({ dirs: [dir, dir], rows: R, name: acct(), strict: true, switched: true, script: [S6(1, 'off'), S6(0, 'del', { id: 's1' }), S6(1, 'note', { id: 's1', v: 'b (typed first)' }), S6(0, 'restore', { id: 's1' }), S6(0, 'off'), S6(0, 'note', { id: 's1', v: 'a2 (typed last)' }), S6(1, 'on'), S6(1, 'sync'), S6(0, 'on'), S6(0, 'sync'), S6(0, 'check')] });
    return [...said(r), ...holds(r, 's1', 'log', 'a2 (typed last)')];
  },
  /* The moment of a deletion is the app's own, no one's edit: a Delete for good made on a phone just before it learns of
     the switch stands at its crossing, whichever phone deleted the session first (REV38-7); two phones that delete one
     session unseen hold it in Recently deleted at one moment on every phone, and no clash is said, the documents
     deciding or the rows (REV38-8). */
  async 'the moment of a deletion is no edit, at a crossing and between two phones'(dir, R) {
    const out = [];
    for (const first of [1, 0]) {
      const r = await history({ dirs: [dir, dir], rows: R, name: acct(), strict: true, switchable: true, script: [S6(first, 'del', { id: 's1' }), S6(0, 'check'), S6(1, 'off'), S6(0, 'switch'), S6(1, 'forgood', { id: 's1' }), S6(1, 'on'), S6(1, 'sync'), S6(0, 'check')] });
      if (r.switchedAt === undefined || r.switchedAt === null) out.push(`deleted first on ${'AB'[first]}: the account did not switch`);
      out.push(...[...said(r), ...holds(r, 's1', 'nowhere')].map(x => `deleted first on ${'AB'[first]}, for good on B as it crossed: ${x}`));
    }
    for (const rows of [false, true]) {
      const r = await history({ dirs: [dir, dir], rows: R, name: acct(), strict: true, ...(rows ? { switched: true } : {}), script: [S6(0, 'off'), S6(1, 'off'), S6(0, 'del', { id: 's1' }), S6(1, 'del', { id: 's1' }), S6(0, 'on'), S6(0, 'sync'), S6(1, 'on'), S6(1, 'sync'), S6(0, 'check')] });
      const tag = `deleted on both unseen, the ${rows ? 'rows' : 'documents'} deciding: `;
      const at = r.phones.map(P => (P.state().trash.find(t => t.id === 's1') || {}).at);
      if (new Set(at).size !== 1) out.push(tag + `Recently deleted holds s1 at ${at.join(' and ')}`);
      out.push(...[...said(r), ...holds(r, 's1', 'trash'), ...toldOf(r, /edited on two devices/)].map(x => tag + x));
    }
    return out;
  },
  /* What the lifter does on a phone while its crossing back after Switch back reads the documents is kept on every
     phone: a weigh-in, a new session and a note; and, with a workout open, a set ticked and Finish (REV37-1). */
  async 'what the lifter does while a phone crossing back reads the documents is kept'(dir, R) {
    const out = [];
    for (const workout of [false, true]) {
      const r = await history({ dirs: [dir, dir], rows: R, name: acct(), strict: true, switched: true, script: [...(workout ? [S6(1, 'start', { id: 'k1', v: '2026-11-20' }), S6(1, 'tick', { i: 0 })] : []), S6(0, 'check')] });
      const [A, B] = r.phones;
      const tag = workout ? 'a set ticked and Finish: ' : 'a weigh-in, a session and a note: ';
      if ((await A.E.switchBack()) !== 'done') { out.push(tag + 'Switch back failed'); continue; }
      let once = true;
      B.hook = async (kind, when) => {
        if (!once || kind !== 'list' || when !== 'before') return;
        once = false;
        const steps = workout ? [S6(1, 'tick', { i: 1 }), S6(1, 'finish')] : [S6(1, 'bw', { id: 'w9', v: 81.5, d: '2026-11-22' }), S6(1, 'add', { id: 'x7', v: '2026-11-22' }), S6(1, 'note', { id: 's2', v: 'typed on B' })];
        for (const x of steps) await r.run({ ...x, inside: true });
      };
      await B.sync();
      B.hook = null;
      if (once) out.push(tag + 'B read no documents as it crossed back');
      await r.run(S6(0, 'check'));
      const got = workout
        ? [...holds(r, 'k1', 'log'), ...r.phones.flatMap(P => (JSON.stringify(repsOf(P, 'k1')) === '[11,12]' ? [] : [`k1 on ${P.name} holds reps ${JSON.stringify(repsOf(P, 'k1'))}, not [11,12]`]))]
        : [...holds(r, 'x7', 'log'), ...holds(r, 's2', 'log', 'typed on B'), ...r.phones.flatMap(P => (P.state().bodyweights.some(b => b.id === 'w9') ? [] : [`the weigh-in w9 is gone on ${P.name}`]))];
      out.push(...[...said(r), ...got].map(x => tag + x));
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
    const r = await history({ dirs: [dir, dir], rows: R, name: acct(), strict: false, switchable: true, script: [...before, S6(0, 'check')] });
    const [A, B] = r.phones;
    B.off = true;
    if (!(await A.E.switchNow())) return 'the account did not switch';
    await A.sync();
    return [r, A, B];
  },
  // After Switch back the other phone's log still reaches the rows too, so the phone behind reads it there first.
  async 'a phone crossing back, the other\'s change on the rows too'(dir, R, before) {
    const r = await history({ dirs: [dir, dir], rows: R, name: acct(), strict: false, switched: true, script: [...before, S6(0, 'check')] });
    const [A, B] = r.phones;
    B.off = true;
    const back = await A.E.switchBack();
    if (back !== 'done') return 'Switch back answered ' + back;
    await A.E.cq(A.E.cloudPull); await A.settle();
    return [r, A, B];
  },
  // The other phone's change reached the documents and not the rows (its rows' writes got no answer): the crossing back decides.
  async 'a phone crossing back, the other\'s change on the documents alone'(dir, R, before) {
    const got = await MEET_PATHS['a phone crossing back, the other\'s change on the rows too'](dir, R, before);
    if (typeof got !== 'string') got[1].drop = { kind: 'rows-push', when: 'before', n: 99 };
    return got;
  }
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
  midway: { dirs: 2, switchable: true }, midway3: { dirs: 3, switchable: true },
  tabs: { dirs: 3, tabs: { 1: 0 }, switched: true }, tabsmid: { dirs: 3, tabs: { 1: 0 }, switchable: true },
  skew: { dirs: 2, switched: true, skews: [0, -3600000, 0] }, skewmid: { dirs: 2, switchable: true, skews: [0, 7200000, 0] },
  back: { dirs: 2, switched: true, backs: true }, back3: { dirs: 3, switched: true, backs: true }, backmid: { dirs: 2, switchable: true, backs: true },
  docs: { dirs: 2, switchable: true, noswitch: true }, docs3: { dirs: 3, switchable: true, noswitch: true },
  docstabs: { dirs: 3, tabs: { 1: 0 }, switchable: true, noswitch: true },
  docsskew: { dirs: 2, switchable: true, noswitch: true, skews: [0, 7200000, 0] }, docsskewb: { dirs: 2, switchable: true, noswitch: true, skews: [0, -3600000, 0] },
  mix: { mixed: ['this', 'docs'] }, mixr: { mixed: ['docs', 'this'] }, mix3: { mixed: ['this', 'docs', 'this'] }, mixtabs: { mixed: ['this', 'this', 'docs'], tabs: { 1: 0 } }
};
/** The options of a strict history in configuration `cfg`, its phones on the source at `src` or, in a mixed fleet, on `docs()` (2.78.2). */
function cfgOpts(cfg, src, docs) {
  const o = SWEEP_CFG[cfg.replace(/^midst-/, '')];
  if (!o) throw new Error(`no configuration ${cfg}; the configurations: ${Object.keys(SWEEP_CFG).join(', ')}`);
  const base = o.mixed
    ? { dirs: o.mixed.map(x => (x === 'this' ? src : docs())), tabs: o.tabs, switchable: true, noswitch: true, update: src }
    : { dirs: Array(o.dirs).fill(src), tabs: o.tabs, switched: o.switched, switchable: o.switchable, noswitch: o.noswitch, backs: o.backs, skews: o.skews };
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

(async () => {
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
    const runs = {};
    for (const [how, rows] of [['none', null], ['missing', 'missing'], ['rows', R]]) runs[how] = await history({ dirs: [ROOT, ROOT], rows, name: acct(), script });
    const logs = r => JSON.stringify(r.phones.map(P => r.phones[0].E.canon({ ...P.state(), undo: null })));
    const docs = r => JSON.stringify(r.C.all('u'));
    ok(said(runs.rows).length === 0 && said(runs.none).length === 0, 'one history of 50 actions on two phones, with rows and without: the lifter\'s rules hold in both', [said(runs.rows), said(runs.none)]);
    ok(logs(runs.rows) === logs(runs.none) && docs(runs.rows) === docs(runs.none), 'with rows and without, the same history leaves the same log on each phone and the same documents in the account: the rows change neither');
    ok(logs(runs.missing) === logs(runs.none) && docs(runs.missing) === docs(runs.none), 'the same on an account whose rows\' SQL was never run');
    const asked = runs.missing.C.calls;
    ok(asked.length === 2 && asked.every(c => c.name === 'pull') && runs.missing.phones.every(P => P.E.rowsDiag() === null) && runs.missing.phones.every(P => !P.rowNotes()), 'an account with no rows table is asked once by each phone, then never again this visit; Settings shows no line and the phone keeps no notes', asked.map(c => c.who + ' ' + c.name));
    ok(runs.none.C.calls.length === 0 && runs.none.phones.every(P => P.E.rowsDiag() === null), 'a backend that knows no rows is never asked');
    {
      const r = runs.rows, [A, B] = r.phones, from = r.C.calls.length;
      r.clock.t += 5000; await A.sync(); await B.sync();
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
    ok(/Rows check: 1 of 3 clean days, 0 differences, 0 removed with no delete$/.test(diag(A).line), `three years of training (624 sessions, 1,000 weigh-ins, 150 cardio entries): ${rows.length} rows written in ${pushes.length} writes, ${Math.round(sent / 1024)} KB of copies, ${first} ms here; the first check is clean`, diag(A));
    ok(notes > 0 && notes <= 150000, `the notes the phone keeps of them are ${Math.round(notes / 1024)} KB (150 KB at most), beside a log of ${Math.round(log / 1024)} KB`, notes);
    ok(pushes.every(c => c.n <= 200), 'no write holds more than 200 rows');
    const from = C.calls.length; clock.t += 5000; const t1 = Date.now(); await A.sync(); const idle = Date.now() - t1;
    ok(C.calls.slice(from).every(c => c.name === 'pull') && C.calls.length - from === 1, `a sync with nothing changed then asks once for the layout and writes nothing (${idle} ms here for the whole sync)`, C.calls.slice(from).map(c => c.name));
    const B = await phoneOf(ROOT, { name: 'B', clock, seed: 6 }).start(); B.signIn(C); const at = C.calls.length; await B.sync();
    const b = C.calls.slice(at).filter(c => c.who === 'B');
    ok(b.filter(c => c.name === 'list').length === Math.ceil((rows.length + 1) / 500) + (rows.length % 500 === 0 ? 0 : 0) && pushesOf(C, 'B', at).every(k => k.startsWith('device/')), `a second phone reads the list in ${b.filter(c => c.name === 'list').length} reads of 500 rows, with no copies, and sends only its own device row`, b.map(c => c.name + ':' + c.n));
    // Once the rows decide (2.79): the switch at three years, then what a phone asks and writes (the design's part 2, 11).
    {
      await A.settle();
      const ts = Date.now(), sw = await A.E.switchNow(), switchMs = Date.now() - ts;
      const swPush = C.calls.filter(c => c.name === 'push').slice(-3);
      ok(sw === true && swPush.every(c => c.n <= 200), `the switch at three years: ${switchMs} ms here, its writes ${swPush.map(c => c.n).join(' and ')} rows`, { sw, n: swPush.map(c => c.n) });
      const num = () => A.E.rowsNumbers();
      clock.t += 5000; await A.sync();
      let n0 = num(), c0 = C.calls.length;
      clock.t += 5000; await A.pull();
      let n1 = num();
      const idle = C.calls.slice(c0);
      ok(idle.length === 1 && idle[0].name === 'pull' && n1.pullBytes - n0.pullBytes < 1024, `a sync with nothing changed, the rows deciding: one request, ${n1.pullBytes - n0.pullBytes} characters back (under 1 KB)`, idle.map(c => c.name));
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
        const r = await history({ dirs: Array(n).fill(ROOT), seed, steps: 60, rows, name: rows ? acct() : undefined, skews: seed % 3 === 0 ? [0, -40000, 90000] : [0, 0, 0] });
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
      /* A phone still on 2.77.1 beside one on this build, on an account with rows: the older phone knows no rows and
         syncs as before; what it changes reaches the rows through the newer phone, which mirrors the documents'
         log whichever phone made the change. Checked with the newer phone first and with the older one first. */
      let before = null;
      try { before = sourceAt(BEFORE); } catch (e) { ok(false, 'the source of 2.77.1 could not be read from git', String((e && e.message) || e).slice(0, 300)); }
      const S = (p, op, more) => ({ p, op, ...more });
      for (const older of before ? [1, 0] : []) {
        const o = older, n = 1 - older;
        const r = await history({ dirs: older ? [ROOT, before] : [before, ROOT], rows: R, name: acct(), script: [
          S(n, 'check'), S(o, 'note', { id: 's1', v: 'typed on the older phone' }), S(o, 'del', { id: 's2' }), S(o, 'add', { id: 'x1', v: '2026-11-20' }), S(n, 'check'),
          S(o, 'restore', { id: 's2' }), S(o, 'del', { id: 's3' }), S(o, 'forgood', { id: 's3' }), S(n, 'note', { id: 's4', v: 'typed on the newer phone' }), S(o, 'move', { id: 's4', v: '2026-11-10' }), S(n, 'check'),
          S(o, 'start', { id: 'k1', v: '2026-11-20' }), S(o, 'tick', { i: 0 }), S(n, 'check'), S(n, 'tick', { i: 1 }), S(o, 'check'), S(o, 'finish'), S(n, 'check')
        ] });
        const sent = r.C.calls.filter(c => c.who === 'AB'[o]);
        ok(said(r).length === 0 && sent.length === 0 && r.phones[o].E.rowsDiag === undefined && (await r.C.rows()).filter(x => x.kind === 'device').length === 1, `a phone still on 2.77.1 beside this build (${older ? 'this build signed in first' : 'the older phone signed in first'}): the lifter's rules hold, the older phone asks nothing of the rows, and what it changed is in the rows as the log holds it`, { said: said(r), asked: sent.length });
      }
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
  let lockCase;
  if (part('decide')) {
    /* ---------- 6. the rows decide ---------- */
    for (const name of Object.keys(DECIDE)) { if (process.env.ROWS_CASE && !name.includes(process.env.ROWS_CASE)) continue; const out = await decideCases(HERE, R, [name]); ok(out.length === 0, `the rows decide: ${name}`, out.slice(0, 3)); }
    for (const [name, f] of Object.entries(EDGE)) { if (process.env.ROWS_CASE && !name.includes(process.env.ROWS_CASE)) continue; const out = await f(HERE, R).catch(e => ['crashed: ' + String((e && e.stack) || e).slice(0, 300)]); ok(out.length === 0, `the rows decide: ${name}`, out.slice(0, 4)); }
    for (const [name, f] of Object.entries(MEETS)) { if (process.env.ROWS_CASE && !name.includes(process.env.ROWS_CASE)) continue; const out = await f(HERE, R).catch(e => ['crashed: ' + String((e && e.stack) || e).slice(0, 300)]); ok(out.length === 0, `the one rule where copies meet, ${name}`, out.slice(0, 4)); }
    if (process.env.ROWS_SRC) { console.log(fails.length ? `${fails.length} failed on ${HERE}` : 'ALL PASS'); process.exit(fails.length ? 1 : 0); }
    /* A copy of the rows' modules with one rule of the edges broken fails its case. */
    const BROKEN_EDGE = [
      ['a copy the account holds as this phone does weighed by its time here', `    restoresKept(parts, (doc, list, x) => heldWith(remote[doc]?.data, remote[doc]?.rt ?? null, list, x));`, `    restoresKept(parts, () => undefined);`, ['a deletion half landed stands against a copy changed and changed back unseen']],
      ['a put-back read from the Recently deleted agreed alone', `      return ids.has(id) && there.has(id);`, `      return ids.has(id);`, ['a record deleted for good never comes back from a phone whose deletion met an edit']],
      ['two tabs\' copies of a session with no row ids joined set by set', `    if (!o.ex.every(e => e.sets.every(x => typeof x.rid === 'string'))) continue;\n`, ``, ['two tabs editing a session from before row ids never hold its sets twice']],
      ['a crossing back made on the reading this tab holds, not on the account\'s word asked then', `    docs = await docsDecideNow();\n`, `    docs = true;\n`, ['a tab that has not heard the switch never crosses back', 'a tab never crosses back on a reading of the layout older than the account\'s']],
      ['a crossing back whose ask gets no answer leaves the sync as it was', `    log('rows-gate', e);\n    S.fail(e);\n    return;\n  }\n  /* An answer`, `    log('rows-gate', e);\n    return;\n  }\n  /* An answer`, ['a crossing back whose ask fails says so and tries again']],
      ['a crossing back whose answer holds no layout stops with nothing said', `  if (docs === null) {\n`, `  if (docs === undefined) {\n`, ['a crossing back whose ask fails says so and tries again']],
      ['a Finish\'s session and workout row sent after the rest', `  return [...first, d, ...out.filter(r => keyOf(r.kind, r.id) !== closed)];`, `  return [...out.filter(r => keyOf(r.kind, r.id) !== closed), d, ...first];`, ['a workout finished with more than a push of rows waiting goes with its session in the first push']],
      ['lost rows said as offline, which waiting never ends', `    S.fail(Object.assign(new Error(ROWS_LOST), { code: 'denied' }));\n`, `    S.fail(new Error('rows-layout'));\n`, ['a crossing back whose ask fails says so and tries again']],
      ['lost rows said once and never asked again', `    S.fail(Object.assign(new Error(ROWS_LOST), { code: 'denied' }));\n`, `    S.status('offline', ROWS_LOST);\n`, ['a crossing back whose ask fails says so and tries again']],
      ['two deletions of one record decided by its version alone, not by their marks', `    if (x.marks) return later(x.mineVer, x.theirsVer) || markLater(x.marks.mine, x.marks.theirs) ? KEEP : TAKE;`, ``, ['two deletions of one session on two days agree on one entry and stop writing']],
      ['a record\'s copy read from the last document the look read, not from all of them', `    const sides = d.id === 'draft' ? new Map<string, DocSide>() : docSides(d.id, D);\n`, `    const sides = d.id === 'draft' ? new Map<string, DocSide>() : docSides(d.id, D);\n    out.copies.clear();\n`, ['what a phone still on the documents moved or deleted just before the switch crosses once']],
      ['the workout\'s document left out of the look', `      if (!kept) draftRow = draftCrossed(D, frozen.get('draft') ?? null, rows.get(DRAFT_KEY), at, writer);\n`, ``, ['a set ticked on the other phone just before the switch, its row not written, is kept']],
      ['the documents taken as agreed at a crossing back, the log kept as it was', `  return { log: withTaken(D, takes, order), clashes, agreed: W.held ? null : W.draft ? W.draft.copy : null };`, `  return { log: withTaken(state, takes, order), clashes, agreed: W.held ? null : W.draft ? W.draft.copy : null };`, ['a session saved to the documents after Switch back stays, its row not yet written']],
      ['the photo left out of Switch back\'s write', `  if (pd || url !== null) {`, `  if (false) {`, ['the profile photo stays after Switch back']],
      ['a first sign-in that counts only sessions as the lifter\'s', `  if (!madeHere(state)) {\n    setState(normalize({ ...theirs, draft: draftCopy(T) }));`, `  if (!state.sessions.length) {\n    setState(normalize({ ...theirs, draft: draftCopy(T) }));`, ['a first sign-in keeps a routine and a lift built on the phone']],
      ['demo data joined at a first sign-in', `  const mine = normalize({ ...state, draft: null });\n  stripDemo(mine); // demo data never goes into an account\n`, `  const mine = normalize({ ...state, draft: null });\n`, ['a first sign-in puts no demo data into the account']],
      ['the next workout sent over the account\'s once a held one closes', `    return M ? draftWay(null, M, T, { ...W, held: null }) : way(T, false, { held: null });`, `    return M ? way(M, true, { held: null }) : way(T, false, { held: null });`, ['a workout kept on its own phone, then the next one, never takes the other phone\'s']],
      ['Switch back\'s layout made with this phone\'s own id for the rows', `    const made = typeof L['made'] === 'string' ? L['made'] : N.made;`, `    const made = N.made;`, ['Switch back from a phone that signed in after the switch holds']],
      ['hold read only from this visit\'s answers, and not at the switch', [[`  // Switched back since (\`hold\`, read in the answer just taken): never switched again by this build.\n  if (rowsHeld()) return false;\n`, ``], [`      ...(held ? { hold: true } : {})\n`, ``]], null, ['Switch back holds when a later visit\'s first read of the layout has no answer']],
      ['a crossing that gives every record the row\'s time', `!MIRRORED.has(m.kind) || !inStep(m, h)) continue;`, `!MIRRORED.has(m.kind)) continue;`, ['a later edit made before a phone crossed beats an earlier one', 'an edit kept against Delete for good reaches the account once']],
      ['a copy in Recently deleted read as live at a crossing', `  const mineLive = x.mine === 'log',\n    theirsLive = x.theirs === 'log';`, `  const mineLive = x.mine !== 'good',\n    theirsLive = x.theirs !== 'good';`, ['an edit made elsewhere beats a delete made before a phone crossed']],
      ['a copy the documents hold read at a crossing as this phone\'s change', `      mineAsAgreed: sameSide(c, b) || asDocs(c, docs.copies.get(k), docs.unread),`, `      mineAsAgreed: sameSide(c, b),`, ['a copy taken in from the documents as a phone comes back after the switch is no change of its own']],
      ['a join on the documents read against a copy the finishing phone may not have held', `    const base = agreedSession && !agreedThere ? heldBoth(agreedSession, have) : agreedSession;`, `    const base = agreedSession;`, ['a set the finishing phone had not seen stays when the documents join the other phone\'s copy']],
      ['the small key forgotten only through what the rows\' sync registered', `  prefDel(ROWS_KEY);\n  prefDel(NOW_KEY);\n`, `  prefDel(ROWS_KEY);\n`, ['a phone opened with its save unreadable leaves the other phone\'s workout open']],
      ['a workout kept apart crossing back read as an edit of the other phone\'s', `agreed: W.held ? null : W.draft ? W.draft.copy : null };`, `agreed: W.draft ? W.draft.copy : null };`, ['two different workouts at Switch back keep every set']],
      ['Switch back\'s documents read by the look as changes made before the switch', `    if (b['back'] === true) {\n      out.unread = true;\n      continue;\n    }\n`, ``, ['a Switch back stopped half way brings back nothing deleted since']],
      ['a copy kept or joined timed as now', `  const at = over + 1;\n`, `  const at = Math.max(laterThanSeen(Date.now()), over + 1);\n`, ['a copy kept over a later one never beats an edit made after it elsewhere']],
      ['a refused request\'s rows taken off the writes waiting for an answer', `      for (const [k, o] of was)\n        if (o) W.out[k] = o;\n        else delete W.out[k];\n`, `      for (const [k] of was) delete W.out[k];\n`, ['a write that lands late after a refused request never undoes the lifter\'s Undo']],
      ['a write\'s answer that names a copy replaced decided by its own branch', `    const d = rule(m, was, prev, W);\n`, `    const d = putBack(m, was) ? ({ v: 'take', clash: false } as const) : ({ v: 'keep', clash: true } as const);\n`, ['a write taken over a copy the phone had not seen is decided by the one rule']],
      ['a copy Undo\'s own reading put aside of a record it places left in Recently deleted', `(t.id === id || aside(t))`, `(t.id === id)`, ['Undo of a delete after a move elsewhere leaves no copy in Recently deleted']],
      // Kept in two places: the pull joins the other tab's save before it reads, and what it took in is written with that save joined (save.ts writeTakenIn).
      ['a pull in one tab written over the other tab\'s save not yet heard', [[`  if (other != null) mergeIn(other, false);\n  notesCatchUp();\n`, `  notesCatchUp();\n`], [`  if (o && joinTaken) joinTaken(o);\n`, ``]], null, ['a pull in one tab keeps what the other tab saved before it was heard']],
      ['a copy put aside that the step itself moved read as Undo\'s own', `asideOf(t, id) && ![pre, post, state].some(S => S.trash.some(x => x.id === t.id));`, `asideOf(t, id) && !state.trash.some(x => x.id === t.id);`, ['Undo of an action on a copy put aside brings it back after the session changed elsewhere']],
      ['a take rebuilding Recently deleted without each entry\'s moment', `            ...(typeof at === 'number' && Number.isFinite(at) && at > 0 ? { at } : {})\n`, ``, ['a take keeps the moment of every deletion, and the limit drops the oldest']],
      ['a stored base read only as saved now', `  return !!R && deletedAt(R, 'at') && typeof R.at === 'number' && bh === hashStr(canonOf(unkept(x), true));`, `  return false;`, ['a phone updated from the preview of 2026-11-28 reads its stored bases of Recently deleted']],
      ['an Undo that takes back nothing leaving the log changed in memory', `    setState(normalize(parseJson(was)));\n`, ``, ['two tabs beside another phone stop writing once every copy agrees']],
      ['a rows pass that decides while the other tab\'s documents are being read', `  if (other === 'reading') return false;`, `  if (other === 'reading') return true;`, ['a tab behind as it comes back decides and sends nothing on its older log']],
      ['a start with the log\'s database refused read as any other start', `    device.away = inDbHere();`, `    device.away = false;`, ['a start with the log\'s database refused writes nothing and loses nothing']],
      ['the log moved in again after its database was gone, with the notes of the log it held', `        notesBack();\n`, ``, ['a phone whose log\'s database is gone, localStorage kept, loses nothing the account holds']],
      ['a put-back at a crossing read from the documents alone', `    const known = h && placeOf(h) === 'trash' ? h : undefined;`, `    const known = false ? h : undefined;`, ['a copy only put back never beats an edit at a crossing after a Switch back stopped half way']],
      ['an entry of Recently deleted beside its copy always read as the deletion', `    if (!c || c.t === undefined || typeof at !== 'number' || !(c.t > at)) return true;`, `    return true;`, ['a restore stands against an older deletion its documents still hold']],
      ['two tabs\' copies of one session kept whole', `    const J = tabsJoin(base, state, incoming, other, stat);`, `    const J = { mine: state, theirs: incoming, joined: [] };`, ['two tabs changing one session in the same moment keep every set']],
      ['a copy put back here left in no place by a deletion it had not seen', `    return (back0.has(k) || state.trash.some(of)) && !state.trash.some(t => t.kind === kind && t.id === h.x.id);`, `    return state.trash.some(of) && !state.trash.some(t => t.kind === kind && t.id === h.x.id);`, ['a copy put back is never left in no place by a deletion it had not seen']],
      ['the moment of a deletion compared as an edit', `.filter(k => f[k] !== undefined && !givenUnit(f, k) && (moments || !deletedAt(f, k)))`, `.filter(k => f[k] !== undefined && !givenUnit(f, k))`, ['the moment of a deletion is no edit, at a crossing and between two phones']],
      ['the account\'s moment of a deletion never taken by a phone in step with its row', `  if (!m || m.place !== 'trash' || placeOf(X) !== 'trash' || m.s !== X.s) return;`, `  return;`, ['the moment of a deletion is no edit, at a crossing and between two phones']],
      ['Switch back\'s documents read by the look as holding nothing', `    if (b['back'] === true) {\n      out.unread = true;\n      continue;\n    }\n`, `    if (b['back'] === true) continue;\n`, ['a Switch back stopped half way leaves every record where it was, whichever phone crosses next']],
      ['a record held twice read from the first document listed', `      if (!was || readOver(read, was)) out.copies.set(k, read);`, `      if (!was || (was.place !== 'log' && read.place === 'log')) out.copies.set(k, read);`, ['a session moved across the 15th as the account switches between its two writes keeps the move']],
      ['a record held twice read as the earlier copy', ` ? false : a.t > b.t;`, ` ? false : a.t < b.t;`, ['a session moved across the 15th as the account switches between its two writes keeps the move']],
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
      ['the row of the lists\' order waited on by the first phase', [[`      if (MIRRORED.has(X['kind']) && k !== ORDER_ROW) N.wait[k] ??= Date.now();`, `      if (MIRRORED.has(X['kind'])) N.wait[k] ??= Date.now();`], [`    if (o && placeOf(o) !== 'good')\n      rows.push({`, `    if (false)\n      rows.push({`]], null, ['a phone that reads the account afresh after Switch back runs its daily check']],
      ['a first sign-in\'s join sent with no time of its own', `  stampAll();\n`, ``, ['a first sign-in keeps a record the account deleted for good and saves it']],
      ['nothing deleted for good sent once the rows decide', `    if (!h || placeOf(h) === 'good') return null;\n    // Gone from the log and from Recently deleted:`, `    if (true) return null;\n    // Gone from the log and from Recently deleted:`, ['Recently deleted\'s limit is the same on every phone and in the account']],
      ['a clash the rule finds left unsaid', `    if (d.clash) sd.clashes++;\n`, ``, ['a clash is said whichever phone syncs first']]
    ];
    if (!process.env.ROWS_CASE)
      for (const [name, from, to, which] of BROKEN_EDGE) {
        let out = [];
        const dir = brokenCopy(name, from, to);
        try { for (const c of which) out.push(...(await EDGE[c](dir, R))); } catch (e) { out = ['crashed: ' + String((e && e.message) || e).slice(0, 120)]; }
        ok(out.length > 0, `the edges fail on the rows' modules with one rule broken: ${name}`, 'nothing failed');
        fs.rmSync(dir, { recursive: true, force: true });
      }
    /* The one rule broken once, in rowsrule.ts alone: what it decides then fails on every path where two copies meet,
       together, so no path keeps a copy of the rule. On the rows a row is read in only once it changed, so a change on
       one side alone is decided there where the account's row moved by the app's own writes. */
    const ON_ALL = way => Object.fromEntries(Object.keys(MEET_PATHS).map(p => [p, [`${p}: ${way}`]]));
    const BROKEN_RULE = [
      ['the other side\'s copy read as changed where it is the one agreed', `  if (x.theirsAsAgreed) return KEEP;\n`, ``, { ...ON_ALL('a change made on one side only stands'), 'a row read in on the rows': ['a machine name the app kept is no one\'s edit'], 'the look at the switch': ['what a phone still on the documents moved or deleted just before the switch crosses once'] }],
      ['a delete beats an edit', `  if (mineLive !== theirsLive) return mineLive ? KEEP : TAKE;`, `  if (mineLive !== theirsLive) return mineLive ? TAKE : KEEP;`, ON_ALL('an edit beats a delete made on the other side')],
      ['the earlier of two edits stands', `  return later(x.theirsVer, x.mineVer) ? { v: 'take', clash: true } : { v: 'keep', clash: true };`, `  return later(x.mineVer, x.theirsVer) ? { v: 'take', clash: true } : { v: 'keep', clash: true };`, ON_ALL('the later of two edits stands, and is said')],
      ['two edits left unsaid', `  return later(x.theirsVer, x.mineVer) ? { v: 'take', clash: true } : { v: 'keep', clash: true };`, `  return later(x.theirsVer, x.mineVer) ? { v: 'take', clash: false } : { v: 'keep', clash: false };`, ON_ALL('the later of two edits stands, and is said')],
      ['a copy only put back read as an edit', `  if (x.mineBack && theirsLive && !x.theirsBack) return TAKE;\n  if (x.theirsBack && mineLive && !x.mineBack) return KEEP;\n`, ``, ON_ALL('a copy only put back never beats an edit')]
    ];
    const CASES_ALL = { ...EDGE, ...MEETS };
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
      // The switch is written only over the account as this phone read it: another phone's write in between refuses it whole, and nothing changed.
      const name = acct();
      const r = await history({ dirs: [ROOT, ROOT], rows: R, name, strict: true, script: [S6(0, 'check')] });
      const [A, B] = r.phones;
      let fired = false;
      A.hook = async (kind, when) => { if (!fired && kind === 'rows-push' && when === 'before') { fired = true; await r.run(S6(1, 'note', { id: 's2', v: 'written during the switch' })); } };
      const first = await A.E.switchNow(); A.hook = null;
      const layout = JSON.parse((await r.C.rows()).find(x => x.kind === 'meta' && x.id === 'layout').body);
      ok(first === false && layout.decides === 'docs', 'a switch that another phone wrote a row ahead of is refused whole', { first, layout });
      await r.check();
      const again = await A.E.switchNow();
      await r.check();
      ok(again === true && said(r).length === 0, 'and the next one, made in step, switches, nothing lost', said(r));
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
    lockCase = async dir => {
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
    /* The rows' rules that need a whole sequence of taps, each shown by a script of tests/repro/ that passes here and
       fails with the rule broken. Run two at a time, as tests/integrity.js runs its scripts: one after another they took
       this suite past its 15 minutes on GitHub.
       - Two tabs of one phone, one frozen mid-pass and shown again once the other's pass moved the notes on (paced walks
         80 and 137): each row's note is joined, never written over, so a session restored after the other tab deleted
         it stays (NEW-309).
       - A tab signed in while the other, shown, signed in, crossed and made a change: its own crossing, read before that
         change, stops once it finds that tab crossed (sign walk 38; NEW-313).
       - The rows' notes and small key of a later log are never written over by a pass or a refused push answered after
         the other tab signed out and in (rows_digest, rows_draft_stale and rows_switch_moved; RC60-2, RC62-1).
       - A pass decides the rows it reads with the notes the other tab's pass wrote meanwhile joined in (frozen_pass,
         sign walks 9290 and 10039; RC60-5), and leaves a row read before the copy its note holds to a later read: decided,
         paced walk 40 took an older copy over a deletion and a setting made since.
       - A pass resumed after the other tab signed out and in takes that tab's emptied log in and stops, its notes being
         of the log before (sign walk 76; NEW-314).
       - A push answered after the other tab signed out, or out and in, takes nothing of its answer in and sends no more,
         and the pass stops without saying the phone is saved to the account (rows_push_kept, rows_parts and
         rows_pass_moved; RC59-2, RC60-4, RC61-1); a row read before the copy its note holds, left to a later read, is
         read again and the lifter's change since stands (rows_skip). */
    {
      const broken = {
        joined: brokenCopy('the rows\' notes written over', [
          [`      rowsJoined(N, other, written === null ? null : notesIn(N.acct, N.ep, written));\n`, ``],
          [`  if (other) rowsJoined(N, other, written === null ? null : notesIn(N.acct, N.ep, written));\n`, ``]
        ]),
        crossed: brokenCopy('a crossing made again over another tab\'s', `  if (crossedStored(W.acct, W.ep)) return 'elsewhere';\n`, ``),
        laterNotes: brokenCopy('notes written over a later log\'s', `  if (ofLaterLog(rowsStored(), N.ep)) return;\n`, ``),
        asRead: brokenCopy('rows decided on the notes as the pass read them', `  notesJoined(N);\n`, ``),
        stale: brokenCopy('a row read before its note decided', `    if (h && heldLater(h, X)) continue;\n`, ``),
        goingOn: brokenCopy('a pass going on with the notes of the log before', `  return ep === undefined || (notesEpNow() === ep && storedEp() <= ep);\n`, `  return true;\n`),
        laterNow: brokenCopy('a small key written over a later log\'s', `  if (ofLaterLog(nowStored(), W.ep)) return;\n`, ``),
        answerTaken: brokenCopy('a push\'s answer taken in on notes that moved', `    if (!otherTab(N.ep)) return false;\n`, ``),
        answerAndNow: brokenCopy('a push\'s answer taken in on notes that moved, and a small key written over a later log\'s', [
          [`    if (!otherTab(N.ep)) return false;\n`, ``],
          [`  if (ofLaterLog(nowStored(), W.ep)) return;\n`, ``]
        ]),
        passOn: brokenCopy('a pass going on after a send whose notes moved', `    // The notes moved while it was on its way (above sendOut): the pass stops, and says nothing of the account.\n    if (!otherTab(ep)) return;\n`, ``)
      };
      const paced = seed => ['paced_walk.js', ['rows', String(seed), '1', 'lat=60']];
      const sign = (seed, ...more) => ['sign_walk.js', ['rows', String(seed), '1', 'steps=30', ...more]];
      const script = (name, ...args) => [name, args];
      // [the source, the script and its arguments, whether it passes, what it says]
      const jobs = [
        [ROOT, paced(80), true, "a tab frozen mid-pass keeps the other tab's rows' notes (walk seed 80)"],
        [ROOT, paced(137), true, "a tab frozen mid-pass keeps the other tab's rows' notes (walk seed 137)"],
        [broken.joined, paced(80), false, "walk 80 fails with the rows' notes written over"],
        [broken.joined, paced(137), false, "walk 137 fails with the rows' notes written over"],
        [ROOT, sign(38, 'lat=30', 'deaf=1'), true, 'a crossing another tab made while this one read stands (sign walk seed 38)'],
        [broken.crossed, sign(38, 'lat=30', 'deaf=1'), false, 'the walk fails with the crossing made again'],
        [ROOT, script('rows_digest.js', 'what=del'), true, 'a deletion made in the later log stays deleted after a daily check answered late'],
        [ROOT, script('rows_digest.js', 'what=note'), true, 'nothing is said of two devices after a daily check answered late'],
        [ROOT, script('rows_parts.js', 'what=note'), true, 'a send in two pushes answered late keeps the note typed in the later log'],
        [broken.laterNotes, script('rows_digest.js', 'what=del'), false, "rows_digest.js what=del fails with the notes written over a later log's"],
        [broken.laterNotes, script('rows_digest.js', 'what=note'), false, "rows_digest.js what=note fails with the notes written over a later log's"],
        [ROOT, script('rows_pass_moved.js'), true, 'a pass answered after the other tab signed out and in keeps the notes typed in both tabs'],
        [ROOT, script('frozen_pass.js'), true, 'a pass resumed after the other tab saved keeps a deletion made meanwhile (a session)'],
        [ROOT, script('frozen_pass.js', 'what=edit'), true, 'a pass resumed after the other tab saved keeps a deletion made meanwhile (what=edit)'],
        [ROOT, sign(9290, 'lat=60'), true, 'sign walk 9290 (rows, lat 60) passes'],
        [ROOT, sign(10039, 'lat=60'), true, 'sign walk 10039 (rows, lat 60) passes'],
        [broken.asRead, script('frozen_pass.js'), false, 'frozen_pass.js fails with the rows decided on the notes as read'],
        [broken.asRead, script('frozen_pass.js', 'what=edit'), false, 'frozen_pass.js what=edit fails with the rows decided on the notes as read'],
        [broken.asRead, sign(9290, 'lat=60'), false, 'sign walk 9290 fails with the rows decided on the notes as read'],
        [broken.asRead, sign(10039, 'lat=60'), false, 'sign walk 10039 fails with the rows decided on the notes as read'],
        [ROOT, paced(40), true, 'paced walk 40 (rows) keeps the deletion and the setting made last'],
        [broken.stale, paced(40), false, 'paced walk 40 fails with a row read before its note decided'],
        [ROOT, sign(76, 'lat=30', 'deaf=1'), true, 'a pass resumed after the other tab signed out and in sends nothing on the notes before (sign walk seed 76)'],
        [broken.goingOn, sign(76, 'lat=30', 'deaf=1'), false, 'the walk fails with the pass going on'],
        [ROOT, script('rows_push_kept.js'), true, 'a push answered after the other tab signed out puts nothing of the account back on the phone'],
        [ROOT, script('rows_push_kept.js', 'inagain', 'what=del'), true, 'a push answered after the other tab signed out and in undoes no deletion made there'],
        [broken.answerTaken, script('rows_push_kept.js'), false, "rows_push_kept.js fails with a push's answer taken in on notes that moved"],
        [broken.answerTaken, script('rows_push_kept.js', 'inagain', 'what=del'), false, "rows_push_kept.js inagain what=del fails with a push's answer taken in on notes that moved"],
        [broken.answerAndNow, script('rows_parts.js', 'what=note'), false, "rows_parts.js what=note fails with a push's answer taken in on notes that moved and the small key written over a later log's (either alone holds it)"],
        [broken.passOn, script('rows_push_kept.js'), false, 'rows_push_kept.js fails with the pass going on after its send: signed out, it reads as saved'],
        [ROOT, script('rows_draft_stale.js', 'what=note'), true, 'a refused push answered after the other tab signed out and in keeps the note typed in the later log'],
        [ROOT, script('rows_switch_moved.js', 'order=answer'), true, 'the switch answered after the other tab signed out and in writes no small key over the later log\'s'],
        [broken.laterNow, script('rows_draft_stale.js', 'what=note'), false, "rows_draft_stale.js what=note fails with the small key written over a later log's"],
        [broken.laterNow, script('rows_switch_moved.js', 'order=answer'), false, "rows_switch_moved.js order=answer fails with the small key written over a later log's"],
        [ROOT, script('rows_skip.js'), true, 'a row read before the copy its note holds is read again, and a deletion made since stands'],
        [ROOT, script('rows_skip.js', 'what=note'), true, 'the same with a note typed since: it stands, and nothing is said of two devices'],
        [broken.stale, script('rows_skip.js'), false, 'rows_skip.js fails with a row read before its note decided'],
        [broken.stale, script('rows_skip.js', 'what=note'), false, 'rows_skip.js what=note fails with a row read before its note decided']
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
    // A set ticked on B just before A switches the account: A switches only once the workout's row says what its own workout says, so the set is kept.
    const tickCase = async dir => {
      const r = await history({ dirs: [dir, dir], rows: R, name: acct(), strict: true, switchable: true, script: [S6(0, 'start', { id: 'k8', v: '2026-11-20' }), S6(0, 'check'), S6(1, 'tick', { i: 3 }), S6(0, 'switch'), S6(0, 'check')] });
      return said(r);
    };
    {
      const out = await tickCase(ROOT);
      ok(out.length === 0, 'a set ticked on the other phone just before the switch is kept', out.slice(0, 3));
      const dir = brokenCopy('the switch made with the workout\'s row not in step', `  if (d ? d.s !== sumOf(state.draft ? bodyOf(state.draft) : 'null') : !!state.draft) return false;\n`, ``);
      const bad = await tickCase(dir).catch(e => ['crashed ' + e.message]);
      ok(bad.length > 0, 'the case fails with the switch made while the workout\'s row is not in step', 'nothing failed');
      fs.rmSync(dir, { recursive: true, force: true });
    }
    const lookCase = async dir => {
      /* A document written just before the switch, its row not yet written (that phone's push lost): the one look at the
         switch crosses it, records first and the frozen rows after, so a look stopped between the two writes is crossed
         again; frozen first, the record's change would be taken as crossed and lost. */
      const r = await history({ dirs: [dir, dir], rows: R, name: acct(), strict: true, switchable: true, script: [S6(0, 'check')] });
      const [A, B] = r.phones;
      B.drop = { kind: 'rows-push', when: 'before', n: 5 };
      await r.run(S6(1, 'note', { id: 's3', v: 'from B before the switch' }));
      B.drop = null; B.off = true;
      let n = 0;
      A.hook = async (kind, when) => { if (kind === 'rows-push' && when === 'before' && ++n === 3) throw new Error('rows: no answer in time'); };
      const sw = await A.E.switchNow();
      A.hook = null; B.off = false;
      if (!sw) return ['the account did not switch'];
      await r.check();
      const out = [];
      for (const P of r.phones) { const s3 = P.state().sessions.find(x => x.id === 's3'); if (!s3 || s3.notes !== 'from B before the switch') out.push(`${P.name} lost what B wrote just before the switch (${s3 && s3.notes})`); }
      return out;
    };
    {
      const out = await lookCase(ROOT);
      ok(out.length === 0, 'a document written just before the switch, its look stopped half way, still reaches the rows', out.slice(0, 3));
      const dir = brokenCopy('the frozen rows written before their records', `  for (let i = 0; i < out.length; i += WRITE_ROWS)
    if (!rec(await soon(R.push(out.slice(i, i + WRITE_ROWS))))) return false;
  // The workout alone:`, `  for (let i = 0; i < moved.length; i += WRITE_ROWS)
    if (!rec(await soon(R.push(moved.slice(i, i + WRITE_ROWS))))) return false;
  for (let i = 0; i < out.length; i += WRITE_ROWS)
    if (!rec(await soon(R.push(out.slice(i, i + WRITE_ROWS))))) return false;
  // The workout alone:`);
      const bad = await lookCase(dir).catch(e => ['crashed ' + e.message]);
      ok(bad.length > 0, 'the case fails with the frozen rows written before their records', 'nothing failed');
      fs.rmSync(dir, { recursive: true, force: true });
    }
    {
      // An account whose documents are not guarded never switches.
      const name = acct();
      const r = await history({ dirs: [ROOT, ROOT], rows: R, name, strict: true, script: [S6(0, 'check')] });
      const A = r.phones[0];
      const g = A.E.cloud.db.rows.guarded; A.E.cloud.db.rows.guarded = async () => null;
      const sw = await A.E.switchNow(); A.E.cloud.db.rows.guarded = g;
      ok(sw === false, 'an account whose documents are not guarded is never switched', sw);
    }
    {
      // Histories from seeds once the rows decide: two phones, three, the account switching midway, two tabs of one phone.
      const N = Number(process.env.ROWS_SEEDS || 40);
      const runs = [['two phones', { dirs: 2, switched: true, from: 1, n: N }], ['three phones', { dirs: 3, switched: true, from: 5001, n: Math.ceil(N / 2) }], ['the account switched midway on two phones', { dirs: 2, switchable: true, from: 101, n: N }], ['two tabs of one phone and a second phone', { dirs: 3, tabs: { 1: 0 }, switched: true, from: 201, n: Math.ceil(N / 2) }]];
      for (const [what, o] of runs) {
        let bad = 0, first = null, sw = 0; const known = {}; const t0 = Date.now();
        for (let seed = o.from; seed < o.from + o.n; seed++) {
          const r = await history({ dirs: Array(o.dirs).fill(ROOT), tabs: o.tabs, seed, steps: 60, rows: R, name: acct(), strict: true, switched: o.switched, switchable: o.switchable });
          if (r.switchedAt >= 0) sw++;
          for (const k of Object.keys(r.known)) known[k] = (known[k] || 0) + 1;
          if (said(r).length) { bad++; if (!first) first = { seed, said: said(r).slice(0, 2), script: told(r.script).slice(0, 400) }; }
        }
        ok(bad === 0, `${o.n} strict histories once the rows decide, ${what}${o.switchable ? ` (${sw} switched)` : ''}: the lifter's rules hold (${Math.round((Date.now() - t0) / 1000)} s)`, first);
        if (Object.keys(known).length) console.log('     counted apart, not failed: ' + Object.keys(known).map(k => `${k} (${known[k]} histories)`).join('; '));
      }
    }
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
  if (part('gate')) {
    /* ---------- 7. the switch by itself (decision 4), and what holds it ---------- */
    const DAY = 24 * 3600000;
    const layoutOf = async r => { const L = (await r.C.rows()).find(x => x.kind === 'meta' && x.id === 'layout'); return L ? JSON.parse(L.body) : null; };
    const decides = async r => ((await layoutOf(r)) || {}).decides;
    const line = P => { const d = P.E.rowsDiag(); return d ? d.line + (d.hold ? ' | ' + d.hold.text : '') : ''; };
    /** A day on which the phones given are opened: the clock moved on a day, then every phone given syncs until quiet. */
    const day = async (r, on) => { r.clock.t += DAY; for (const P of r.phones) P.off = !on.includes(P.name); for (let i = 0; i < 4; i++) { r.clock.t += 61000; for (const P of r.phones) if (on.includes(P.name)) { await P.tick(); await P.sync(); } } for (const P of r.phones) P.off = false; };
    const gateCases = {
      // One phone, its daily checks clean on three days: the account switches by itself at the third, not before.
      async 'one phone switches by itself at its third clean day'(dir) {
        const out = [];
        const r = await history({ dirs: [dir], rows: R, name: acct(), strict: true, switchable: true, script: [S6(0, 'check')] });
        const [A] = r.phones;
        const seen = [line(A)];
        if ((await decides(r)) !== 'docs') out.push('switched at the first check');
        await day(r, ['A']); seen.push(line(A));
        if ((await decides(r)) !== 'docs') out.push('switched at the second clean day');
        await day(r, ['A']); seen.push(line(A));
        if ((await decides(r)) !== 'rows') out.push('did not switch at the third clean day: ' + seen.join(' / '));
        if (!/1 of 3 clean days/.test(seen[0]) || !/2 of 3 clean days/.test(seen[1])) out.push('the line does not count the days: ' + seen.join(' / '));
        if (!/^Saving by rows since /.test(line(A))) out.push('after the switch the line says: ' + line(A));
        await r.run(S6(0, 'note', { id: 's1', v: 'after the switch' })); await r.check();
        out.push(...said(r));
        return out;
      },
      // On the preview no clean days are needed: the first daily check switches.
      async 'the preview switches at its first daily check'(dir) {
        const r = await history({ dirs: [dir], rows: R, name: acct(), strict: true, switchable: true, env: 'preview', script: [S6(0, 'check')] });
        return (await decides(r)) === 'rows' ? said(r) : ['not switched: ' + line(r.phones[0])];
      },
      // A second phone not opened for three days holds the switch (its clean days are not recent); Forget it lets it go.
      async 'a device not opened lately holds the switch until it is forgotten'(dir) {
        const out = [];
        const r = await history({ dirs: [dir, dir], rows: R, name: acct(), strict: true, switchable: true, script: [S6(0, 'check')] });
        const [A, B] = r.phones;
        await day(r, ['A']); await day(r, ['A']); await day(r, ['A']);
        if ((await decides(r)) !== 'docs') out.push('switched while B had not been opened for three days');
        const d = A.E.rowsDiag();
        if (!d || !d.hold || d.hold.dev !== B.E.cloud.devId || !/^Waiting for another device, 0 of 3 clean days, last seen /.test(d.hold.text)) out.push('the line does not name B: ' + line(A));
        if (!(await A.E.forgetDevice(B.E.cloud.devId))) out.push('Forget it was not written');
        await day(r, ['A']);
        if ((await decides(r)) !== 'rows') out.push('not switched once B was forgotten: ' + line(A));
        await r.check();
        out.push(...said(r));
        return out;
      },
      // B's three clean days are long past (it has not been opened for three days): they no longer count.
      async 'clean days long past do not count'(dir) {
        const out = [];
        const name = acct();
        const r = await history({ dirs: [dir, dir], rows: R, name, strict: false, outside: true, switchable: true, script: [S6(0, 'check')] });
        const [A, B] = r.phones;
        // Day 2: a difference on A alone (its row of s3 changed from outside while B is not opened), so A's count restarts and B's does not.
        r.clock.t += DAY; B.off = true;
        await R.call(name, 'records', 'push', [[{ kind: 'session', id: 's3', body: '{"id":"s3","notes":"not what the documents hold"}', t: r.clock.t + 5000, dev: 'dev-other', a: 0 }]]);
        for (let i = 0; i < 4; i++) { r.clock.t += 61000; await A.tick(); await A.pull(); }
        B.off = false;
        for (let i = 0; i < 3; i++) { r.clock.t += 61000; await B.tick(); await B.sync(); }
        await day(r, ['A', 'B']);
        if (!/3 of 3 clean days/.test(line(B))) out.push('B has not its three clean days: ' + line(B));
        if ((await decides(r)) !== 'docs') out.push('switched while A had a difference');
        await day(r, ['A']); await day(r, ['A']); await day(r, ['A']);
        if ((await decides(r)) !== 'docs') out.push('switched on clean days of B three days old');
        return out;
      },
      // Both phones opened each day: three clean days on each, and the account switches; nothing either holds is lost.
      async 'two phones each clean three days switch, nothing lost'(dir) {
        const out = [];
        const r = await history({ dirs: [dir, dir], rows: R, name: acct(), strict: true, switchable: true, script: [S6(0, 'check')] });
        await day(r, ['A', 'B']); await r.run(S6(1, 'note', { id: 's2', v: 'from B on day 2' }));
        await day(r, ['A', 'B']);
        if ((await decides(r)) !== 'rows') out.push('not switched: ' + line(r.phones[0]) + ' / ' + line(r.phones[1]));
        await r.run(S6(0, 'note', { id: 's1', v: 'after' })); await r.check();
        for (const P of r.phones) { const s = P.state().sessions.find(x => x.id === 's2'); if (!s || s.notes !== 'from B on day 2') out.push(P.name + ' lost the note of day 2'); }
        out.push(...said(r));
        return out;
      },
      /* The account keeps the later of two versions of a row by its time, then its device, so a write of the layout
         timed by a clock behind the time the row holds was not taken, and nothing said so (NEW-296). A phone on this
         build whose clock runs a minute behind the phone on 2.78.2 that wrote the account's first layout still raises
         the account's level as it signs in: the older phone stops and writes nothing more. */
      async 'a phone whose clock runs behind raises the level, and a phone on 2.78.2 stops'(dir) {
        const r = await history({ dirs: [sourceAt(DOCS_DECIDE), dir], skews: [0, -60000], rows: R, name: acct(), script: [] });
        const out = [], O = r.phones[0];
        const level = ((await layoutOf(r)) || {}).level;
        if (level !== LEVEL) out.push(`the account's level is ${level}, not this build's ${LEVEL}`);
        const byOld = () => r.C.writes.filter(x => x.who === 'A').length + r.C.calls.filter(c => c.who === 'A' && c.name === 'push').length;
        const was = byOld();
        await r.run(S6(1, 'del', { id: 's2' })); await r.run(S6(0, 'del', { id: 's1' })); await rounds(r, 2);
        if (!/^Update the app/.test(O.E.cloud.err || '')) out.push(`the phone on 2.78.2 reads "${O.E.cloud.status}: ${O.E.cloud.err}", not that it must be updated`);
        if (byOld() !== was) out.push(`the phone on 2.78.2 wrote to the account ${byOld() - was} times once this build had signed in`);
        return out;
      },
      // The same for Switch back made on a phone whose clock runs an hour behind the phone that switched the account.
      async 'Switch back on a phone whose clock runs behind the switch is made'(dir) {
        const r = await history({ dirs: [dir, dir], skews: [0, -3600000], rows: R, name: acct(), strict: true, switched: true, script: [S6(1, 'check')] });
        const got = await r.phones[1].E.switchBack();
        await r.check();
        const out = [];
        if (got !== 'done' || (await decides(r)) !== 'docs') out.push(`Switch back said ${got}, and the account's layout says ${await decides(r)} decide`);
        out.push(...said(r));
        return out;
      },
      /* A phone on 2.78.2 that synced the account (its own row at level 1) holds the switch as a device on an older
         version, though it stops syncing once a phone updated to this build raises the account's level: until it is
         updated, or forgotten. */
      async 'a device on 2.78 holds the switch'(dir) {
        const r = await history({ dirs: [sourceAt(PREV), sourceAt(DOCS_DECIDE)], rows: R, name: acct(), strict: false, script: [] });
        await day(r, ['A', 'B']); await day(r, ['A', 'B']);
        const A = await phoneOf(dir, { name: 'A', clock: r.clock, storage: r.phones[0].ls, seed: 103 }).start(); A.signIn(r.C); r.phones[0] = A;
        await day(r, ['A', 'B']); await day(r, ['A', 'B']); await day(r, ['A', 'B']);
        const d = A.E.rowsDiag(), out = [];
        if (!/^Update the app/.test(r.phones[1].E.cloud.err || '')) out.push('the phone on 2.78 still syncs: ' + r.phones[1].E.cloud.status);
        if ((await decides(r)) !== 'docs') out.push('switched while a phone on 2.78 had synced the account');
        if (!d || !d.hold || !/^Waiting for a device on an older version, last seen /.test(d.hold.text)) out.push('the line does not say so: ' + line(A));
        return out;
      },
      // A phone on 2.77.1, which writes no row of its own, is seen by the documents it writes, and holds the switch.
      async 'a device that writes no row of its own holds the switch'(dir) {
        const before = sourceAt(BEFORE);
        const r = await history({ dirs: [dir, before], rows: R, name: acct(), strict: false, script: [S6(0, 'check')] });
        await day(r, ['A', 'B']); await r.run(S6(1, 'note', { id: 's2', v: 'from 2.77' }));
        await day(r, ['A', 'B']); await day(r, ['A', 'B']);
        const d = r.phones[0].E.rowsDiag();
        const out = [];
        if ((await decides(r)) !== 'docs') out.push('switched while a phone on 2.77 writes the documents');
        if (!d || !d.hold || !/^Waiting for a device on an older version/.test(d.hold.text)) out.push('the line does not say so: ' + line(r.phones[0]));
        return out;
      },
      // A difference found later on a day already checked clean is written to the device's row the same day: no other phone reads that device as clean that day.
      async 'a difference found after the day was checked holds the switch that day'(dir) {
        const out = [];
        const name = acct();
        const r = await history({ dirs: [dir, dir], rows: R, name, strict: false, outside: true, switchable: true, script: [S6(0, 'check')] });
        const [A, B] = r.phones;
        await day(r, ['A', 'B']);
        r.clock.t += DAY; A.off = true;
        for (let i = 0; i < 3; i++) { r.clock.t += 61000; await B.tick(); await B.sync(); }
        /* B's day 3 is checked clean and its row written; then the account's row of s3 is changed from outside the
           phones, which B's next pass (after a change on B) records as a difference and puts right, so A, reading
           later, finds the rows in step and knows of it only by B's row. */
        await R.call(name, 'records', 'push', [[{ kind: 'session', id: 's3', body: '{"id":"s3","notes":"not what the documents hold"}', t: r.clock.t + 5000, dev: 'dev-other', a: 0 }]]);
        await r.run(S6(1, 'note', { id: 's2', v: 'a note on B, read by its next pass' }));
        for (let i = 0; i < 4; i++) { r.clock.t += 61000; await B.tick(); await B.pull(); }
        if (!/1 difference/.test(line(B))) out.push('B found no difference: ' + line(B));
        A.off = false;
        for (let i = 0; i < 4; i++) { r.clock.t += 61000; await A.tick(); await A.sync(); }
        if ((await decides(r)) !== 'docs') out.push('A switched on the day B found a difference');
        return out;
      },
      // Decision 2: a record another phone deleted is no difference; one the documents lost with no device deleting it is.
      async 'a record deleted on another phone keeps the count; one gone with no delete restarts it'(dir) {
        const out = [];
        const name = acct();
        const r = await history({ dirs: [dir, dir], rows: R, name, strict: false, outside: true, switchable: true, script: [S6(0, 'check')] });
        const [A] = r.phones;
        await r.run(S6(1, 'bw', { id: 'w9', v: 81.5, d: '2026-11-10' })); await r.check();
        await day(r, ['A', 'B']);
        await r.run(S6(1, 'del', { id: 's4' })); await r.run(S6(1, 'forgood', { id: 's4' })); await r.check();
        if (!/2 of 3 clean days/.test(line(A))) out.push('a delete on B held the count: ' + line(A));
        // The documents lose s1 with no device deleting it: its document written again without it, as from A.
        const k = [...r.C.store.keys()].find(x => { const d = JSON.parse(r.C.store.get(x)); return typeof d.json === 'string' && JSON.parse(d.json).sessions && JSON.parse(d.json).sessions.some(z => z.id === 's1'); });
        const d = JSON.parse(r.C.store.get(k)), j = JSON.parse(d.json);
        j.sessions = j.sessions.filter(z => z.id !== 's1');
        r.C.store.set(k, JSON.stringify({ ...d, json: JSON.stringify(j), at: r.clock.t, w: A.E.cloud.devId + '.zzzz' }));
        await r.check(); await r.check();
        if (!/1 difference, 1 removed with no delete/.test(line(A))) out.push('a record gone with no delete is not a difference: ' + line(A));
        await day(r, ['A', 'B']);
        if ((await decides(r)) !== 'docs') out.push('switched although a record went with no delete two days ago');
        return out;
      }
    };
    /* Once the rows decide, the line says since when and counts what was found since then: a difference found before
       the switch is no difference since it, and stays listed with its time; one found after it is counted. */
    gateCases['after the switch the line counts the differences found since it'] = async dir => {
      const out = [];
      const name = acct();
      const r = await history({ dirs: [dir], rows: R, name, strict: false, outside: true, switchable: true, script: [S6(0, 'check')] });
      const [A] = r.phones;
      // The account's row of s3 changed from outside the phone: A's next pass records it as a difference and puts it right.
      await R.call(name, 'records', 'push', [[{ kind: 'session', id: 's3', body: '{"id":"s3","notes":"not what the documents hold"}', t: r.clock.t + 5000, dev: 'dev-other', a: 0 }]]);
      await r.run(S6(0, 'note', { id: 's2', v: 'a note on A, read by its next pass' }));
      for (let i = 0; i < 4; i++) { r.clock.t += 61000; await A.tick(); await A.sync(); }
      if (!/1 difference/.test(line(A))) out.push('A found no difference before the switch: ' + line(A));
      for (let i = 0; i < 5 && (await decides(r)) !== 'rows'; i++) await day(r, ['A']);
      if ((await decides(r)) !== 'rows') return [...out, 'never switched: ' + line(A)];
      const d = A.E.rowsDiag();
      if (!/^Saving by rows since \w+ \d+, 0 differences$/.test(d.line)) out.push('a difference found before the switch counted after it: ' + d.line);
      const listed = d.findings.length;
      if (!listed) out.push('the difference found before the switch is no longer listed');
      /* The account's row of s1 drifts with no change numbered (its writer's name changed with the table's triggers
         off, a fault no phone can make): the next day's check finds the notes not what the account holds. */
      await R.admin(`set session_replication_role = replica`);
      await R.admin(`update public.records set dev = 'drift' where user_id = $1 and kind = 'session' and id = 's1'`, [R.uuidOf(name)]);
      await R.admin(`set session_replication_role = origin`);
      await day(r, ['A']);
      const d2 = A.E.rowsDiag();
      if (d2.findings.length !== listed + 1) out.push('the check after the switch found nothing: ' + JSON.stringify(d2.findings.map(f => f.why)));
      if (!/^Saving by rows since \w+ \d+, 1 difference$/.test(d2.line)) out.push('a difference found after the switch not counted as the only one since it: ' + d2.line);
      /* Twenty more found since, as a pass writes them: only the newest are kept, so the list holds every one since
         the switch and the count can no longer say how many were dropped. The line says there may be more. */
      // The rows' notes under their own key from 2.85, where builds before kept them before.
      const K = A.E.KEY + (A.ls.has(A.E.KEY + '.rownotes') ? '.rownotes' : '.rows');
      const N = JSON.parse(A.ls.get(K));
      const last = N.find[N.find.length - 1];
      const more = Array.from({ length: 20 }, (_, i) => ({ ...last, why: last.why + ' ' + i }));
      N.find = [...N.find, ...more].slice(-20);
      N.chk.diffs += more.length;
      A.ls.set(K, JSON.stringify(N));
      r.clock.t += 61000; await A.tick(); await A.sync();
      if (!/^Saving by rows since \w+ \d+, 20 or more differences$/.test(A.E.rowsDiag().line)) out.push('findings dropped from the list read as none: ' + A.E.rowsDiag().line);
      out.push(...said(r));
      return out;
    };
    /* Deleted for good on B while A has not yet read the documents that say so: A's copy in Recently deleted is the very
       copy B's mark names, so A leaves the row alone until its documents catch up, and nothing is a difference. */
    gateCases['a record deleted for good on one phone, the other not yet caught up, is no difference'] = async dir => {
      const r = await history({ dirs: [dir, dir], rows: R, name: acct(), strict: true, switchable: true, script: [S6(1, 'del', { id: 's3' }), S6(1, 'check'), S6(1, 'forgood', { id: 's3' }), S6(0, 'add', { id: 'x10', v: '2026-11-03' }), S6(0, 'check')] });
      const out = said(r);
      for (const P of r.phones) if (!/, 0 differences, /.test(line(P))) out.push(`${P.name}: ${line(P)}`);
      return out;
    };
    // The same, with the documents read inside the phone's own pass: the record gone is still noted, and still a difference (REV32-4).
    gateCases['a record gone with no delete during a pass is still a difference'] = async dir => {
      const r = await history({ dirs: [dir, dir], rows: R, name: acct(), strict: false, outside: true, switchable: true, script: [S6(0, 'check')] });
      const [A] = r.phones;
      const k = [...r.C.store.keys()].find(x => { const d = JSON.parse(r.C.store.get(x)); return typeof d.json === 'string' && JSON.parse(d.json).sessions && JSON.parse(d.json).sessions.some(z => z.id === 's1'); });
      const d = JSON.parse(r.C.store.get(k)), j = JSON.parse(d.json);
      j.sessions = j.sessions.filter(z => z.id !== 's1');
      r.C.store.set(k, JSON.stringify({ ...d, json: JSON.stringify(j), at: r.clock.t, w: A.E.cloud.devId + '.zzzz' }));
      let once = true;
      A.hook = async (kind, when) => { if (kind === 'rows-pull' && when === 'after' && once) { once = false; await A.E.cq(A.E.cloudPull); } };
      await r.run(S6(0, 'note', { id: 's2', v: 'typed on A' }));
      A.hook = null; await A.settle();
      if (once || A.state().sessions.some(x => x.id === 's1')) return ['the read of the documents did not run inside the pass'];
      await r.check(); await r.check();
      return /1 difference, 1 removed with no delete/.test(line(A)) ? [] : ['not a difference: ' + line(A)];
    };
    // The same, read by the other tab of the phone while this tab's pass is under way: the pass keeps what that tab noted.
    gateCases['a record gone with no delete, read by the other tab during a pass, is still a difference'] = async dir => {
      const r = await history({ dirs: [dir, dir, dir], tabs: { 1: 0 }, rows: R, name: acct(), strict: false, outside: true, switchable: true, script: [S6(0, 'check')] });
      const [A, B] = r.phones;
      const k = [...r.C.store.keys()].find(x => { const d = JSON.parse(r.C.store.get(x)); return typeof d.json === 'string' && JSON.parse(d.json).sessions && JSON.parse(d.json).sessions.some(z => z.id === 's1'); });
      const d = JSON.parse(r.C.store.get(k)), j = JSON.parse(d.json);
      j.sessions = j.sessions.filter(z => z.id !== 's1');
      r.C.store.set(k, JSON.stringify({ ...d, json: JSON.stringify(j), at: r.clock.t, w: A.E.cloud.devId + '.zzzz' }));
      let once = true;
      A.hook = async (kind, when) => { if (kind === 'rows-pull' && when === 'after' && once) { once = false; await B.E.cq(B.E.cloudPull); } };
      await r.run(S6(0, 'note', { id: 's2', v: 'typed on A' }));
      A.hook = null; await A.settle();
      if (once || B.state().sessions.some(x => x.id === 's1')) return ['the other tab did not read the documents during the pass'];
      await r.check(); await r.check();
      return /1 difference, 1 removed with no delete/.test(line(A)) ? [] : ['not a difference: ' + line(A)];
    };
    const gateRun = async (dir, only) => { const out = []; for (const [n, f] of Object.entries(gateCases)) { if (only && !only.includes(n)) continue; for (const x of await f(dir)) out.push(n + ': ' + x); } return out; };
    for (const n of Object.keys(gateCases).filter(n => n.includes(process.env.ROWS_CASE || ''))) { const out = await gateRun(ROOT, [n]); ok(out.length === 0, `the switch: ${n}`, out.slice(0, 3)); }
    {
      // On 2.78.2 an account never switches by itself.
      const out = await gateRun(sourceAt(DOCS_DECIDE), ['one phone switches by itself at its third clean day']);
      ok(out.some(x => /did not switch at the third clean day/.test(x)), 'on 2.78.2 the same phone never switches (the case fails there)', out.slice(0, 2));
    }
    const BROKEN_GATE = [
      ['a device not on a build that lets the rows decide counted', `if (!D || D.level < SWITCH_LEVEL) holders.push`, `if (!D) holders.push`, ['a device on 2.78 holds the switch']],
      ['a device seen only by its documents not counted', `if (!holders.some(x => x.dev === w.dev)) holders.push`, `if (false) holders.push`, ['a device that writes no row of its own holds the switch']],
      ['clean days counted however long ago', `    if (n === 0 && daysBetween(D.d, day) > RECENT_DAYS) return 0;\n`, ``, ['clean days long past do not count']],
      ['a device row not written again after a difference', `  if (gone) D.gone++;\n  N.devDay = null;`, `  if (gone) D.gone++;`, ['a difference found after the day was checked holds the switch that day']],
      ['a record gone noted by the other tab written over by the pass', `      for (const k in other.gone) N.gone[k] ??= other.gone[k] ?? 0;\n`, ``, ['a record gone with no delete, read by the other tab during a pass, is still a difference']],
      ['a record gone during a pass not known to the pass', `    for (const k of keys) notes.gone[k] ??= now;`, `    for (const k of keys) void k;`, ['a record gone with no delete during a pass is still a difference']],
      ['a stale copy sent over a mark that names it', `      const stale = !!m && !!h && placeOf(h) !== 'log' && (m.s === h.s || m.s === h.gs) && m.place !== placeOf(h);`, `      const stale = false;`, ['a record deleted for good on one phone, the other not yet caught up, is no difference']],
      ['a record gone with no delete sent as a plain delete', `      if (!m && N.gone[k] !== undefined) N.wait[k] ??= N.gone[k] ?? now;\n`, ``, ['a record deleted on another phone keeps the count; one gone with no delete restarts it']],
      ['every difference ever found counted once the rows decide', `const diffs = notes.find.filter(f => Date.parse(f.at) >= since).length;`, `const diffs = notes.chk.diffs;`, ['after the switch the line counts the differences found since it']],
      ['findings dropped from the list read as none', `const more = diffs === notes.find.length && notes.chk.diffs > notes.find.length;`, `const more = false;`, ['after the switch the line counts the differences found since it']]
    ];
    for (const [name, from, to, which] of BROKEN_GATE) {
      let out = [];
      const dir = brokenCopy(name, from, to);
      try { out = await gateRun(dir, which); } catch (e) { out = ['crashed: ' + String((e && e.message) || e).slice(0, 120)]; }
      ok(out.length > 0, `the switch's cases fail with one rule broken: ${name}`, 'nothing failed');
      fs.rmSync(dir, { recursive: true, force: true });
    }
  }
  if (part('back')) {
    /* ---------- 8. Switch back (5.1, 5.2) ---------- */
    const DAY = 24 * 3600000;
    const layoutOf = async r => { const L = (await r.C.rows()).find(x => x.kind === 'meta' && x.id === 'layout'); return L ? JSON.parse(L.body) : null; };
    const day = async r => { r.clock.t += DAY; for (let i = 0; i < 4; i++) { r.clock.t += 61000; for (const P of r.phones) { await P.tick(); await P.sync(); } } };
    const backCases = {
      // A switches back; B, offline then, had typed a note: it reaches the documents, both logs end the same, nothing lost, and the account never switches again by itself.
      async 'switched back from one phone, the other crosses back with what it typed'(dir) {
        const out = [];
        const r = await history({ dirs: [dir, dir], rows: R, name: acct(), strict: true, switched: true, script: [S6(0, 'note', { id: 's1', v: 'after the switch' }), S6(0, 'check'), S6(1, 'off'), S6(1, 'note', { id: 's2', v: 'typed on B offline' })] });
        const [A, B] = r.phones;
        const before = await layoutOf(r);
        const got = await A.E.switchBack();
        if (got !== 'done') return ['Switch back said ' + got];
        const L = await layoutOf(r);
        if (L.decides !== 'docs' || L.level !== LEVEL || L.hold !== true || L.made !== before.made || L.gen !== before.gen + 1) out.push('the layout written back is ' + JSON.stringify(L));
        const docs = r.C.all('u');
        const inDocs = id => Object.values(docs).flatMap(d => (d && d.sessions) || []).find(x => x.id === id);
        if (!inDocs('s1') || inDocs('s1').notes !== 'after the switch') out.push('the documents do not hold what the rows decided');
        await r.run(S6(1, 'on')); await r.check();
        for (const P of r.phones) { const s2 = P.state().sessions.find(x => x.id === 's2'); if (!s2 || s2.notes !== 'typed on B offline') out.push(P.name + ' lost what B typed offline'); }
        if (B.E.rowsDecideHere() || A.E.rowsDecideHere()) out.push('a phone still lets the rows decide');
        await day(r); await day(r); await day(r);
        if ((await layoutOf(r)).decides !== 'docs') out.push('the account switched again by itself after Switch back');
        out.push(...said(r));
        return out;
      },
      /* A phone on 2.78.2, stopped by the switch, stays stopped after Switch back, which writes this build's level: it
         writes nothing, keeps what it typed and leaves the layout as written; updated, what it typed reaches the account. */
      async 'after Switch back a phone on 2.78.2 stays stopped until it is updated'(dir) {
        const out = [];
        const old = sourceAt(DOCS_DECIDE);
        const r = await history({ dirs: [dir, dir, old], rows: R, name: acct(), strict: false, switched: true, script: [S6(0, 'note', { id: 's1', v: 'after the switch' }), S6(0, 'check')] });
        const [A, , O] = r.phones;
        if (O.E.cloud.status !== 'offline') out.push('the phone on 2.78.2 did not stop at the switch: ' + O.E.cloud.status);
        if ((await A.E.switchBack()) !== 'done') return ['Switch back failed'];
        const L = await layoutOf(r);
        const w = r.C.writes.length, pushed = r.C.calls.filter(c => c.who === 'C' && c.name === 'push').length;
        await r.run(S6(2, 'add', { id: 'x9', v: '2026-11-12' }));
        await rounds(r, 3);
        if (O.E.cloud.status !== 'offline' || !/^Update the app/.test(O.E.cloud.err || '')) out.push(`after Switch back the phone on 2.78.2 reads "${O.E.cloud.status}: ${O.E.cloud.err}", not that it must be updated`);
        if (r.C.writes.slice(w).some(x => x.who === 'C') || r.C.calls.filter(c => c.who === 'C' && c.name === 'push').length !== pushed) out.push('the phone on 2.78.2 wrote to the account after Switch back');
        if (!O.state().sessions.some(s => s.id === 'x9')) out.push('the phone on 2.78.2 does not keep what it typed while stopped');
        // Updated, the same phone with what it kept.
        const U = await phoneOf(dir, { name: 'C', clock: r.clock, storage: O.ls, seed: 211 }).start();
        U.signIn(r.C); r.phones[2] = U;
        await r.check();
        for (const P of r.phones) for (const [id, v] of [['s1', 'after the switch'], ['x9', null]]) { const s = P.state().sessions.find(x => x.id === id); if (!s || (v !== null && s.notes !== v)) out.push(`${P.name} does not hold ${id}${v ? ` "${v}"` : ''}`); }
        if (JSON.stringify(await layoutOf(r)) !== JSON.stringify(L)) out.push('the layout is not as Switch back wrote it: ' + JSON.stringify(await layoutOf(r)));
        return out;
      }
    };
    // A phone on 2.77.1 after the switch: its writes refused by the guard, its log kept; once it updates, what it typed reaches the account.
    backCases['a phone on 2.77.1 after the switch keeps its log, and what it typed reaches the account once it updates'] = async dir => {
      const out = [];
      const r = await history({ dirs: [dir, sourceAt(BEFORE)], rows: R, name: acct(), strict: false, switched: true, script: [S6(0, 'check')] });
      const [A, O] = r.phones;
      const before = r.C.writes.length;
      await r.run(S6(1, 'note', { id: 's2', v: 'typed on 2.77.1 after the switch' }));
      for (let i = 0; i < 3; i++) { r.clock.t += 61000; await O.tick(); await O.sync(); }
      if (r.C.writes.slice(before).some(w => w.who === 'B')) out.push('a document write of the phone on 2.77.1 went through after the switch');
      if (O.state().sessions.find(x => x.id === 's2').notes !== 'typed on 2.77.1 after the switch') out.push('the phone on 2.77.1 lost what it typed');
      if (O.E.cloud.status === 'synced') out.push('the phone on 2.77.1 says its log is saved');
      const U = await phoneOf(dir, { name: 'B', clock: r.clock, storage: O.ls, seed: 31 }).start(); U.signIn(r.C);
      for (let i = 0; i < 3; i++) { r.clock.t += 61000; await U.tick(); await U.sync(); await A.tick(); await A.sync(); }
      for (const P of [A, U]) { const s2 = P.state().sessions.find(x => x.id === 's2'); if (!s2 || s2.notes !== 'typed on 2.77.1 after the switch') out.push(`${P === A ? 'A' : 'the updated phone'} does not hold what was typed on 2.77.1`); }
      return out;
    };
    const backRun = async (dir, only) => { const out = []; for (const [n, f] of Object.entries(backCases)) { if (only && !only.includes(n)) continue; for (const x of await f(dir)) out.push(n + ': ' + x); } return out; };
    for (const n of Object.keys(backCases)) { const out = await backRun(ROOT, [n]); ok(out.length === 0, `Switch back: ${n}`, out.slice(0, 3)); }
    const BROKEN_BACK = [
      ['Switch back without made', `      made,\n      decides: 'docs',`, `      made: null,\n      decides: 'docs',`, ['switched back from one phone, the other crosses back with what it typed', 'after Switch back a phone on 2.78.2 stays stopped until it is updated']],
      ['Switch back without hold', `      at: top,\n      hold: true\n`, `      at: top\n`, ['switched back from one phone, the other crosses back with what it typed']],
      ['Switch back at a level below this build\'s', `      decides: 'docs',\n      level: LEVEL,`, `      decides: 'docs',\n      level: 1,`, ['switched back from one phone, the other crosses back with what it typed', 'after Switch back a phone on 2.78.2 stays stopped until it is updated']],
      ['the other phone not crossing back', `  if (!(await S.crossBack())) return;\n`, ``, ['switched back from one phone, the other crosses back with what it typed']]
    ];
    for (const [name, from, to, which] of BROKEN_BACK) {
      let out = [];
      const dir = brokenCopy(name, from, to);
      try { out = await backRun(dir, which); } catch (e) { out = ['crashed: ' + String((e && e.message) || e).slice(0, 120)]; }
      ok(out.length > 0, `Switch back's cases fail with one rule broken: ${name}`, 'nothing failed');
      fs.rmSync(dir, { recursive: true, force: true });
    }
  }
  if (part('broken')) {
    const BROKEN = [
      ['a row a read brought in waits only for the pass that read it', `      if (MIRRORED.has(X['kind']) && k !== ORDER_ROW) N.wait[k] ??= Date.now();`, ``, ['a row read by a pass that stopped early is still left alone by the next pass']],
      ['a count written during a pass is written over by the pass', `    if (own) written = text;
    return;
  }
  if (prefSet(ROWS_KEY, text) && own) written = text;`, `    written = text;
    return;
  }
  if (prefSet(ROWS_KEY, text)) written = text;`, ['a record a sync removed while a pass was under way is still counted']],
      ['the layout is forgotten when the app is closed', `  const mine = !!L && L['acct'] === cloud.uid;`, `  const mine = false && !!L;`, ['an account that asks for a newer build: the phone stops syncing and says to update']],
      ['a level that is not a number is read as the first', `typeof lv === 'number' && Number.isFinite(lv) && lv >= 1 ? lv : Infinity`, `typeof lv === 'number' && Number.isFinite(lv) && lv >= 1 ? lv : 1`, ['an account that asks for a newer build: the phone stops syncing and says to update']],
      ['a record gone from the log is not marked in its row', `    if (!h) return null;
    const cut = k.indexOf('/');`, `    if (h) return null;
    const cut = k.indexOf('/');`, ['the rows say what the log says after each thing a lifter does']],
      ['a copy is sent with the time of the pass, not the time the documents hold', `  const t = cloud.recAt[m.doc]?.[m.rk];
  return t !== undefined && t > 0 ? t : 0;`, `  return Date.now();`, ['the rows say what the log says after each thing a lifter does']],
      ['the daily check reads the whole checksum where the notes keep twelve characters', `            h.s,
            h.saw === null ? '' : h.saw,`, `            h.s + '0',
            h.saw === null ? '' : h.saw,`, ['the rows say what the log says after each thing a lifter does']],
      ['the day shown in Recently deleted is not compared', `  return h.day === (m.day || '') && h.clash === (m.clash === true);`, `  return true;`, ['the rows say what the log says after each thing a lifter does']],
      ['the workout in progress is not written', `    if (h ? h.s === sumOf(body) : !state.draft) return;`, `    if (h || !h) return;`, ['the rows say what the log says after each thing a lifter does']],
      ['the layout is not heeded', `  blocked = needsNewer(L);`, `  blocked = false && needsNewer(L);`, ['an account that asks for a newer build: the phone stops syncing and says to update']],
      ['a row the documents decided against is never sent over', `      const ripe = since !== undefined && now - since >= WAIT_MS && C.pulledAt() > since;`, `      const ripe = false && since !== undefined && now - since >= WAIT_MS && C.pulledAt() > since;`, ["a row the documents decided against is sent over, and the difference recorded"]],
      ['a row is sent over the account\'s at once, with no wait', `      const ripe = since !== undefined && now - since >= WAIT_MS && C.pulledAt() > since;`, `      const ripe = true;`, ["a row the documents decided against is sent over, and the difference recorded", "a row ahead of the documents a phone holds is left alone"]],
      ['every read starts after the phone\'s own last write, whatever another phone wrote before it', `    if (top - N.n === own) N.n = top;`, `    N.n = top;`, ['a row another phone wrote while this phone was writing is read at the next pass']],
      ['a tab writes the notes it read before over what another tab has stored since', [[`notes.ep !== ep || stored !== written) {`, `notes.ep !== ep) {`], [`if (stored !== null && stored !== written) {`, `if (stored === 'never') {`]], '', ['a second tab of the phone never writes its older notes over what the first recorded']],
      ['a mark read by its time alone, not its device', `  if (h.saw === null || h.saw !== h.t || h.sawDev !== h.dev) return 'log';`, `  if (h.saw === null || h.saw !== h.t) return 'log';`, ['a mark of another copy, the app\'s own write, an account begun again, and the photo']],
      ['the app\'s own write sent with its count unmoved', `  if (h && t === h.t) return { t: h.t, dev: h.dev, a: h.a + 1 };`, `  if (h && t === h.t) return { t: h.t, dev: h.dev, a: h.a };`, ['a mark of another copy, the app\'s own write, an account begun again, and the photo']],
      ['an account begun again is not noticed', `  if (!none() && (ansNum(p['top']) < N.n || (N.made !== null && (!L || L.made !== N.made)))) {`, `  if (!none() && ansNum(p['top']) < -1) {`, ['a mark of another copy, the app\'s own write, an account begun again, and the photo']],
      ['the photo has no row', `  if (photo && (photoHeld() !== null || N.rows['photo/photo'])) mine.set('photo/photo', photo);`, ``, ['a mark of another copy, the app\'s own write, an account begun again, and the photo']],
      ['the mirror writes the workout again after a read that says the rows decide', `      if (rowsDecide()) return;
    }`, `    }`, ['a phone still mirroring never writes the workout over the account\'s once the rows decide']],
      ['the first layout written at level 1', `level: LEVEL, gen: 1`, `level: 1, gen: 1`, ['the first layout says the level of the build that writes it']],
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
      const dirs = P.mixed ? P.mixed.map(x => (x === 'this' ? ROOT : docsTree())) : Array(P.dirs || 2).fill(ROOT);
      const r = await history({ dirs, tabs: P.tabs, skews: P.skews, rows: R, name: acct(), strict: true, script: script(), ...(P.mode === 'rows' ? { switched: true } : { switchable: true, noswitch: true }), ...(P.mixed ? { update: ROOT } : {}) });
      PROBES.notes.splice(0); n++;
      /* A phone on 2.78.2 stops beside this build and says to update (raiseLevel, 2.83). Updated, it fails no rule
         beyond its row's: a limit of the documents beside 2.78.2 (P.rules) is still reached where the base the older
         phone wrote before it stopped is read after its update (mixr-n241, NEW-241), and with the rows deciding below,
         none. */
      if (P.mixed) {
        const got = rulesOf(r);
        ok(r.errors.length === 0 && r.updated.length > 0 && got.every(x => (P.rules || []).includes(x)), `probe ${name} beside 2.78.2: the older phone stops and says to update; updated, it fails no rule beyond its row's (${P.row || 'none'}: ${(P.rules || []).join(', ') || 'no rule'})`, { said: said(r), updated: r.updated });
        if (!P.rules) continue;
      } else if (!P.rules) { ok(said(r).length === 0, `probe ${name}, the documents deciding: the strict rules hold`, said(r)); continue; }
      else {
        const got = rulesOf(r);
        ok(r.errors.length === 0 && got.join() === [...P.rules].sort().join(), `probe ${name}, the documents deciding: fails ${P.rules.join(', ')} and no other rule, the documents' limit ${P.row} holds`, { got, errors: r.errors.slice(0, 2) });
      }
      const w = await history({ dirs: Array(dirs.length).fill(ROOT), tabs: P.tabs, skews: P.skews, rows: R, name: acct(), strict: true, switched: true, script: script() });
      PROBES.notes.splice(0);
      ok(said(w).length === 0, `probe ${name} with the rows deciding${P.mixed ? ', every phone on this build' : ''}: the strict rules hold (${P.row})`, said(w));
    }
    console.log(`     ${n} probes in ${Math.round((Date.now() - t0) / 1000)} s`);
    const H = JSON.parse(fs.readFileSync(path.join(__dirname, 'sim-histories.json'), 'utf8'));
    const rowName = id => (/^\d+$/.test(id) ? 'PENDING ' + id : id);
    for (const c of H) {
      const r = await history({ ...cfgOpts(c.cfg, ROOT, docsTree), rows: R, name: acct(), script: c.script });
      if (/^(midst-)?mix/.test(c.cfg)) ok(r.errors.length === 0 && r.updated.length > 0 && rulesOf(r).every(x => c.rules.includes(x)), `${c.name} (${c.from}; ${rowName(c.row)}): the phone on 2.78.2 stops and says to update; updated, it fails no rule beyond its row's (${c.rules.join(', ') || 'no rule'})`, { said: said(r), updated: r.updated });
      else if (!c.rules.length) {
        ok(said(r).length === 0, `${c.name} (${c.from}; ${rowName(c.row)}): the strict rules hold`, said(r));
        // A limit that no longer holds is held to the rules on phones with no database too, as it was found (asFound).
        if (c.asFound) {
          const r0 = await history({ ...cfgOpts(c.cfg, ROOT, docsTree), rows: R, name: acct(), script: c.script, noDb: true });
          ok(r0.errors.length === 0 && said(r0).length === 0, `${c.name} (${c.from}), no database as found: the strict rules hold`, { said: said(r0), errors: r0.errors.slice(0, 2) });
        }
        continue;
      }
      else {
        /* A limit pinned by the history that found it, on phones with no database as it was found (before 2.89): what
           each tab read of another then is what reaches it. With each phone's database, it fails no rule beyond its row's. */
        const r0 = await history({ ...cfgOpts(c.cfg, ROOT, docsTree), rows: R, name: acct(), script: c.script, noDb: true });
        ok(r0.errors.length === 0 && rulesOf(r0).join() === [...c.rules].sort().join(), `${c.name} (${c.from}), no database as found: fails ${c.rules.join(', ')} and no other rule, the limit ${rowName(c.row)} holds`, { got: rulesOf(r0), errors: r0.errors.slice(0, 2) });
        ok(r.errors.length === 0 && rulesOf(r).every(x => c.rules.includes(x)), `${c.name} (${c.from}), each phone with its database: fails no rule beyond ${c.rules.join(', ')}`, { got: rulesOf(r), errors: r.errors.slice(0, 2) });
      }
      // After a Switch back the documents decide again, so the rows deciding throughout is another history.
      if (c.script.some(x => x.op === 'switchback')) continue;
      const w = await history({ ...rowsOpts(c.cfg, ROOT, Math.max(...c.script.map(x => x.p + 1))), rows: R, name: acct(), script: c.script });
      ok(said(w).length === 0, `${c.name}, every phone on this build and the rows deciding: the strict rules hold (${rowName(c.row)})`, said(w));
    }
    /* **Switch back** in one tab while the other tab, not yet having heard of it, ticks a set: before the tap and
       while it is on its way. The workout stays open in both tabs with every set ticked, and nothing fails. */
    for (const when of ['before', 'during']) {
      const r = await history({ dirs: [ROOT, ROOT, ROOT], tabs: { 1: 0 }, rows: R, strict: true, switched: true, name: acct(), script: [{ p: 1, op: 'start', id: 'k2', v: '2026-10-17' }, { p: 1, op: 'tick', i: 0 }, { p: 0, op: 'check' }] });
      const [A, B] = r.phones; let back;
      if (when === 'before') { await r.run({ p: 0, op: 'tick', i: 2, now: true }); back = await B.E.switchBack(); }
      else { const going = B.E.switchBack(); await r.run({ p: 0, op: 'tick', i: 2, now: true }); back = await going; }
      await r.run({ p: 1, op: 'tick', i: 3 }); await r.check();
      const open = [A, B].map(P => P.state().draft).map(d => (d ? d.id + ' ' + d.ex[0].sets.map(x => (x.done ? 'x' : '-')).join('') : 'none'));
      ok(back === 'done' && said(r).length === 0 && open.every(x => x === 'k2 x-xx'), `Switch back in one tab ${when === 'before' ? 'after' : 'while'} the other ticks a set: done, the workout open in both tabs with the three sets ticked, and the strict rules hold`, { back, open, said: said(r) });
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
      let bad = 0, switched = 0, backs = 0; const rules = {}, known = {}; const t0 = Date.now();
      for (let seed = from; seed < from + count; seed++) {
        await fresh();
        const o = { ...cfgOpts(cfg, HERE, docsTree), rows: R, name: acct(), seed, steps, wts };
        let r;
        try { r = await history(o); } catch (e) { bad++; console.log(`CRASH ${cfg} seed ${seed}: ${String((e && e.stack) || e).split('\n').slice(0, 3).join(' | ')}`); continue; }
        if (r.switchedAt >= 0) switched++;
        if (r.backs.length) backs++;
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
      console.log(`${cfg}${wts ? ' ' + process.env.ROWS_WTS : ''} on ${HERE}: ${count} histories of ${steps} actions from seed ${from}, ${bad} failed, ${switched} switched, ${backs} with a Switch back tried, ${Math.round((Date.now() - t0) / 1000)} s; by rule ${JSON.stringify(rules)}; counted apart ${JSON.stringify(known)}; failures in ${out}`);
      ok(true, 'the sweep ran; each failure is listed above, saved, and sorted by hand (CLAUDE.md, How work is done 10 and 11)');
    }
  }
  await R.close();
  console.log(fails.length ? `${fails.length} FAILED` : 'ALL PASS'); process.exit(fails.length ? 1 : 0);
})().catch(e => { console.log('FAIL crash', e); process.exit(1); });
