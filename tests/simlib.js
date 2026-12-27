// Whole histories of the sync, for tests/rows.js: a history is a list of the lifter's actions on two or three
// phones (tests/sim.js) with the network coming and going, written from a seed or read from a case file, and what
// a lifter would say of the log afterwards is checked each time every phone has synced. The reference is the
// lifter's rules, not the sync's own:
//   same    - every phone holds the same log;
//   quiet   - one more sync by every phone writes nothing;
//   once    - no session or cardio entry is in a log twice;
//   kept    - a session no one ever deleted is in the log;
//   back    - a session restored after its last delete, on a phone that had seen that delete, is in the log;
//   deleted - a session whose last action was a delete, with nothing done to it on another phone meanwhile, is not;
//   held    - a session ever made is in the log, in Recently deleted, or was deleted for good by an action;
//   edit    - a note edited last on a phone, with no other phone touching the session meanwhile, is the note kept;
//   date    - the date a session or workout was last given, with no other phone doing more to it meanwhile than
//             tick its sets, is its date;
//   sets    - every set ticked on any phone is in the workout's session or the open workout, once;
//   open    - (strict) a workout started on a phone and not yet finished or discarded on any phone is still open there;
//   same1   - the workout open on a phone, its exercises and its sets are the same ones after a save, a sync, another phone's
//             change or an Undo as before it (2.97, NEW-467), so a question or an Undo that holds one acts on the one on screen;
//   closed  - (strict) a workout finished on a phone is open on no phone once all have synced;
//   rows    - where the account has rows: they say what the log says, record by record, and no row ever went back
//             to an earlier version.
// With o.strict, what the documents cannot decide is failed like anything else, as the rows must decide it: every set
// ticked on any phone is in its session or an open workout once, two different workouts open on two phones each end
// whole, and a date or note given to a workout on a phone that had not seen it finished is the one kept. Strict
// histories also Undo, type a workout's note, and keep two workouts open on two phones (each on its own phone: the
// account holds one workout at a time, and a phone keeps its own until it is finished).
const path = require('path');
const { phoneOf, accountOf, rng, tabGroup } = require('./sim');
/* Two copies are the same when the app's own comparison says so (merge.ts canon: the order of fields and a unit its
   number gives are no difference). Always this checkout's, whatever build a phone of the history runs. */
let ref = null;
const canon = v => (ref = ref || phoneOf(path.join(__dirname, '..'), { name: 'ref' }).E).canon(v);

const LATER = "one phone's whole copy of a saved workout kept over a set ticked on another";
const DATES = ['2026-10-17', '2026-10-27', '2026-11-03', '2026-11-10', '2026-11-16', '2026-11-20', '2025-12-30'];
const mkSession = (id, date, note = 'start') => ({ id, date, dayIdx: 0, dayName: 'Day 1', notes: note, ex: [{ exId: 'bench', sets: [{ w: 60, r: 8, rir: 2 }, { w: 60, r: 7, rir: 2 }] }] });
/** A text of a value that is the same whatever order its fields came in. */
const stable = v => JSON.stringify(v, (k, x) => (x && typeof x === 'object' && !Array.isArray(x) ? Object.fromEntries(Object.keys(x).sort().map(q => [q, x[q]])) : x));
const byId = a => [...a].sort((x, y) => (x.id < y.id ? -1 : x.id > y.id ? 1 : 0));
/** What a lifter sees of a log: its lists, Recently deleted, the open workout and one setting. */
const view = S => ({ sessions: byId(S.sessions), cardio: byId(S.cardio), bodyweights: byId(S.bodyweights), trash: byId(S.trash.map(t => ({ id: t.id, kind: t.kind, date: t.date, clash: !!t.clash, data: t.data }))), draft: S.draft || null, userName: S.settings.userName || '' });

/** What each action does on phone `P`; true when it changed the log (an action that does not apply does nothing). */
const DO = {
  note(P, o) { const ok = P.state().sessions.some(s => s.id === o.id); if (ok) P.edit(S => { S.sessions.find(s => s.id === o.id).notes = o.v; }); return ok; },
  move(P, o) { const s = P.state().sessions.find(x => x.id === o.id); if (!s || s.date === o.v) return false; P.edit(S => { S.sessions.find(x => x.id === o.id).date = o.v; }); return true; },
  del(P, o) { const ok = P.state().sessions.some(s => s.id === o.id); if (ok) P.E.act(() => { const S = P.state(); const s = S.sessions.find(x => x.id === o.id); P.E.toTrash('session', s); S.sessions = S.sessions.filter(x => x.id !== o.id); }, { undo: true }); return ok; },
  restore(P, o) {
    const x = P.state().trash.find(t => t.id === o.id && t.kind === 'session' && !t.clash); if (!x || P.state().sessions.some(s => s.id === o.id)) return false;
    P.E.act(() => { const S = P.state(); P.E.setState(P.E.normalize({ ...S, trash: S.trash.filter(y => y !== x), sessions: [...S.sessions, x.data] })); }, { undo: true }); return true;
  },
  forgood(P, o) { const x = P.state().trash.find(t => t.id === o.id && t.kind === 'session' && !t.clash); if (!x) return false; P.E.act(() => { const S = P.state(); S.trash = S.trash.filter(y => y !== x); }, { undo: true }); return true; },
  add(P, o) { if (P.state().sessions.some(s => s.id === o.id) || P.state().trash.some(t => t.id === o.id)) return false; P.E.act(() => { const S = P.state(); P.E.setState(P.E.normalize({ ...S, sessions: [...S.sessions, mkSession(o.id, o.v, 'new')] })); }); return true; },
  bw(P, o) { P.E.act(() => { const S = P.state(); const b = S.bodyweights.find(x => x.id === o.id); if (b) b.kg = o.v; else P.E.setState(P.E.normalize({ ...S, bodyweights: [...S.bodyweights, { id: o.id, date: o.d, kg: o.v, demo: false }] })); }); return true; },
  cardio(P, o) { const ok = P.state().cardio.some(c => c.id === o.id); if (ok) P.edit(S => { S.cardio.find(c => c.id === o.id).note = o.v; }); return ok; },
  set(P, o) { P.edit(S => { S.settings.userName = o.v; }); return true; },
  // Each set with a row id of its own, as the app gives every set of a workout (session.ts), which is what two phones' copies of one workout are joined by.
  start(P, o) {
    if (P.state().draft || P.state().sessions.some(s => s.id === o.id) || P.state().trash.some(t => t.id === o.id)) return false;
    P.edit(S => { S.draft = P.E.normalize({ draft: { id: o.id, date: o.v, dayIdx: 0, dayName: 'Day 1', routineId: '', ex: [{ exId: 'squat', bid: o.id + 'b', sets: [11, 12, 13, 14].map((r, i) => ({ w: 100, r, rir: 2, rid: o.id + 'r' + i })) }] } }).draft; }); return true;
  },
  tick(P, o) { const d = P.state().draft; const s = d && d.ex[0] && d.ex[0].sets[o.i]; if (!s || s.done) return false; P.edit(S => { S.draft.ex[0].sets[o.i].done = true; }); return true; },
  redate(P, o) { const d = P.state().draft; if (!d || d.date === o.v) return false; P.edit(S => { S.draft.date = o.v; }); return true; },
  /* As the app's own Finish (workfinish.ts): the session takes the place of one of its id already in the log, and of its
     copy in Recently Deleted. Its fields in the order normalize writes them, as Finish builds it: a copy in another
     order is another text of the same session, which two tabs would each write over the other's. */
  finish(P) {
    const d = P.state().draft; const s = d && P.E.draftSession(d); if (!s) return false;
    P.edit(S => { const sess = P.E.normalize({ sessions: [P.E.draftSession(S.draft)] }).sessions[0]; const i = S.sessions.findIndex(x => x.id === sess.id); if (i >= 0) S.sessions[i] = sess; else S.sessions.push(sess); S.trash = S.trash.filter(t => !(t.kind === 'session' && t.id === sess.id)); S.draft = null; });
    return true;
  },
  discard(P) { if (!P.state().draft) return false; P.edit(S => { S.draft = null; }); return true; },
  // A tick taken back: the set is no longer one the lifter says he did.
  untick(P, o) { const d = P.state().draft; const s = d && d.ex[0] && d.ex[0].sets[o.i]; if (!s || !s.done) return false; P.edit(S => { S.draft.ex[0].sets[o.i].done = false; }); return true; },
  wnote(P, o) { const d = P.state().draft; if (!d || d.notes === o.v) return false; P.edit(S => { S.draft.notes = o.v; }); return true; },
  // A step a case writes itself (a connection that fails part way, Undo): `o.fn(P)` says whether it did anything.
  fn(P, o) { return o.fn(P); }
};
/* Undo of the last change on phone P that kept an Undo step (del, restore, forgood), read as the change it makes: an
   Undo of a delete is a restore, of a restore a delete, of "Deleted for good" the entry back in Recently Deleted, so
   the rules above check it as they check those. */
const UNDONE = { del: 'restore', restore: 'del', forgood: 'unforgood' };
const NET = new Set(['off', 'on', 'flush', 'pull', 'sync', 'race', 'wait', 'drop', 'check', 'freeze', 'thaw', 'switch', 'squeeze', 'midst', 'switchback', 'reopen', 'update']);

/* One history. o.switched: the account's rows decide from the start (the first phone switches it); o.switchable: a
   phone may switch it during the history (the action 'switch'); o.outside: the caller writes rows of the account itself; o.dirs: the build of each phone; o.tabs: { i: j }, phone i a tab of phone j (one storage and its locks); o.rows: the rows' database (rowsdb.js) or 'missing' or null;
   o.script: the actions to replay, or o.seed and o.steps to write them from; o.name: the account's name in the
   rows' database; o.noDb: every phone without a database (sim.js), as a history found before 2.89 ran. For the sweeps a review runs (rows.js, ROWS_PART=sweep): o.noswitch, no phone switches the account
   by the action 'switch' (it may still switch by itself at its daily check); o.backs, **Switch back** is one of the
   actions written; o.wts, the weight of each action written ({ del: 18 }); o.notabbed, nothing two tabs did at once
   is counted apart, to see what that still covers. Answers { script, fails: [{ rule, id, said }], acts, C, phones, counts }. */
async function history(o) {
  const C = accountOf(o.rows && o.rows.missing ? { rows: o.rows } : o.rows ? { rows: { R: o.rows, name: o.name || 'h' } } : {});
  const clock = { t: Date.UTC(2026, 10, 22, 10) };
  const rnd = rng(o.seed || 1);
  const pick = a => a[Math.floor(rnd() * a.length)];
  const skews = o.skews || [0, 0, 0];
  const phones = [];
  /** A phone as a script holds it: whichever page of it is open now (openedAgain opens it anew). */
  const heldOpen = (i, P) => {
    const box = { P };
    return new Proxy({}, {
      get: (_, k) => (k === 'page' ? box.P : k === 'reopenedAs' ? U => { box.P = U; } : k === 'switch' ? () => onRows(i) : box.P[k]),
      set: (_, k, v) => { box.P[k] = v; return true; }
    });
  };
  // The tabs of one phone share its storage (o.tabs).
  const groups = {};
  for (const j of Object.values(o.tabs || {})) groups[j] = groups[j] || tabGroup();
  const groupOf = i => groups[i] || (o.tabs && o.tabs[i] !== undefined ? groups[o.tabs[i]] : undefined);
  // The first phone's log, read as the app reads any log (normalize), before it ever signs in.
  const dirs = o.dirs.map(d => o.from || d), updated = [];
  const A = await phoneOf(dirs[0], { name: 'A', clock, seed: 101, skew: skews[0], group: groupOf(0), env: o.env, noDb: o.noDb }).start(S => {
    S.sessions.push(mkSession('s1', '2026-11-16'), mkSession('s2', '2026-11-03'), mkSession('s3', '2026-10-27'), mkSession('s4', '2026-10-20'));
    S.bodyweights.push({ id: 'w1', date: '2026-11-01', kg: 80, demo: false });
    S.cardio.push({ id: 'c1', date: '2026-11-04', kind: 'run', min: 20, hr: null, when: 'solo', note: 'start', demo: false });
    S.settings.userName = 'start'; S.settings.onboarded = true;
  });
  clock.t += 2000; await A.tick(); A.signIn(C); await A.sync(); phones.push(heldOpen(0, A));
  // o.switched: the account switched to its rows by the first phone once it synced; the others then sign in to it.
  // On a build that has one way of saving (2.96) the account is on its rows from its first sync.
  if (o.switched) { await A.settle(); if (A.E.switchNow ? !(await A.E.switchNow()) : !A.E.rowsDecideHere()) throw new Error('the account is not on its rows'); await A.sync(); }
  for (let i = 1; i < o.dirs.length; i++) { const P = await phoneOf(dirs[i], { name: 'ABC'[i], clock, seed: 101 + i, skew: skews[i], group: groupOf(i), env: o.env, noDb: o.noDb }).start(); P.signIn(C); await P.sync(); phones.push(heldOpen(i, P)); }
  // What the lifter did, by record: every action that changed a log, with the phone, its place in the history and the round (the stretch between two moments when every phone had synced).
  const starter = {};
  /* Two tabs of one phone hold one log, so one workout at a time: a second workout started in the other tab, or one
     workout or its session changed in both before either heard the other, is decided by the tabs' own merge, which
     keeps the later change whole. Counted apart (known) and not failed: PENDING NEW-226. With the storage events
     delivered between taps (heardAll), "before either heard" is an action taken in that moment (x.now). */
  const TABS_TWICE = 'one open workout changed in two tabs of one phone at once, or two started there';
  const tabbed = o.notabbed ? { add() {}, has: () => false } : new Set();
  const sameGroup = (i, j) => i !== j && !!o.tabs && ((o.tabs[i] !== undefined ? o.tabs[i] : i) === (o.tabs[j] !== undefined ? o.tabs[j] : j));
  const acts = {}; const made = new Set(['s1', 's2', 's3', 's4']); const forgood = new Map(); const raced = new Set(); const ticked = {}; const known = {}; const closed = {}; const fails = []; let round = 0, seq = 0, n = 0;
  const strict = !!o.strict, undos = phones.map(() => []);
  let switchedAt = o.switched ? 0 : -1, switchSeq = o.switched ? 0 : -1, autoSwitched = false, backDone = false;
  const backs = [];
  /* The strict rules hold a record only where the rows decided all it went through: from the start (o.switched), or
     for a record no action touched before a switch made during the history; what the documents decided before it is
     held to the documents' rules. */
  const sid = id => strict && (!o.switchable || (switchSeq >= 0 && (acts[id] || []).every(x => x.seq > switchSeq)));
  const rowsNow = () => strict && (!o.switchable || switchSeq >= 0);
  const said = (id, p, op) => { (acts[id] = acts[id] || []).push({ p, op, round, seq: ++seq }); };
  const versions = new Map(); const seenFindings = new Set();
  const pushes = () => C.calls.filter(c => c.name === 'push').length;
  /* A phone on a build the account asks more of says to update and stops (raiseLevel, 2.83): in a mixed fleet
     (o.update, the source of this build) the lifter updates it before the rules are read, and it syncs again from what
     it kept, what it did while stopped included. */
  /** Phone `i`'s page closed: it does nothing more, and hears no other tab. */
  const closed1 = i => { const P = phones[i].page, G = groupOf(i); P.frozen = new Promise(() => {}); if (G) G.tabs = G.tabs.filter(T => T !== P); };
  /** Phone `i`'s page opened again on what its storage holds, by the build at `dir`. */
  const openedAgain = async (i, dir) => {
    const P = phones[i].page;
    closed1(i);
    const U = await phoneOf(dir, { name: P.name, clock, storage: P.ls, seed: 151 + i + 7 * ++openings, skew: skews[i], group: groupOf(i), env: o.env, noDb: o.noDb }).start();
    U.off = P.off; U.signIn(C); phones[i].reopenedAs(U); undos[i] = [];
    if (dirs[i] !== dir) { dirs[i] = dir; updated.push(P.name); }
  };
  /* The account put on its rows by phone `i`. With o.from (the build before, whose accounts may still be in documents):
     every phone is updated to its own build of o.dirs, as each lifter's phones are once a release is out, and phone `i`
     syncs, which moves the account; a phone with no signal crosses when it is back. Answers whether the rows decide. */
  const onRows = async i => {
    if (o.from && switchSeq < 0) {
      for (const Q of phones) await Q.settle();
      for (let j = 0; j < phones.length; j++) if (dirs[j] !== o.dirs[j]) closed1(j);
      for (let j = 0; j < phones.length; j++) if (dirs[j] !== o.dirs[j]) await openedAgain(j, o.dirs[j]);
      await phones[i].sync();
      switchedNow();
    }
    await phones[i].settle();
    return !!phones[i].E.rowsDecideHere && phones[i].E.rowsDecideHere();
  };
  let openings = 0;
  const updateStopped = async () => {
    if (!o.update) return;
    // A build that knows no rows at all (2.77 and older) cannot say so: its writes are refused once the rows decide, and its lifter updates it.
    const moved = phones.some(Q => Q.E.rowsDecideHere && Q.E.rowsDecideHere());
    for (let i = 0; i < phones.length; i++) {
      const P = phones[i];
      if (dirs[i] === o.update || !(/^Update the app/.test((P.E.cloud && P.E.cloud.err) || '') || (moved && !P.E.rowsDecideHere))) continue;
      await openedAgain(i, o.update);
    }
  };
  /* One entry of phone P's database left as a torn write or a bad block leaves it, chosen by number `k`: only where
     everything the phone holds is in the account, since a change held nowhere else is lost with the entry whatever the
     app does. */
  const hurt = async (P, k) => {
    const db = P.E.kept && P.E.kept.db;
    if (!db || P.off || (P.drop && P.drop.n > 0) || !P.E.rowsDecideHere) return;
    await P.sync();
    if (P.E.hasUnsent() || P.E.cloud.status !== 'synced') return;
    const ids = await new Promise(res => { const q = db.transaction('docs').objectStore('docs').getAllKeys(); q.onsuccess = () => res(q.result); });
    if (!ids.length) return;
    await new Promise(res => { const tx = db.transaction('docs', 'readwrite'); tx.objectStore('docs').put({ t: '{"sessions":[{"id"', n: 5, b: '' }, ids[k % ids.length]); tx.oncomplete = res; });
    hurts.push(ids[k % ids.length]);
  };
  const hurts = [];
  /** Every phone online and synced until a whole round of syncs writes nothing; false when that never came. */
  const settle = async () => {
    for (const P of phones) { P.off = false; P.drop = null; if (P.frozen) P.thaw(); }
    for (let i = 0; i < 9; i++) {
      const w = C.writes.length, r = pushes();
      clock.t += 61000;
      for (const P of phones) { await heardAll(); await P.tick(); await P.sync(); switchedNow(); }
      await updateStopped();
      if (i > 0 && C.writes.length === w && pushes() === r) return true;
    }
    return false;
  };
  const check = async () => {
    await updateStopped();
    const quiet = await settle();
    const fail = (rule, id, text) => { if (!fails.some(f => f.rule === rule && f.id === id)) fails.push({ rule, id, said: text, round }); };
    if (!quiet) fail('quiet', '', 'the phones never stopped writing');
    // Strict: each phone's open workout is its own (two different workouts each stay on their own phone); one workout open on two phones is checked by `sets`.
    const V = phones.map(P => (rowsNow() ? { ...view(P.state()), draft: null } : view(P.state()))), T = V.map(canon);
    for (let i = 1; i < phones.length; i++) if (T[i] !== T[0]) {
      const part = Object.keys(V[0]).find(k => canon(V[0][k]) !== canon(V[i][k]));
      fail('same', part, `phone A and phone ${phones[i].name} hold a different log (${part})`);
    }
    for (const P of phones) {
      const S = P.state(), live = new Set(S.sessions.map(s => s.id));
      for (const list of ['sessions', 'cardio']) { const ids = S[list].map(x => x.id); if (new Set(ids).size !== ids.length) fail('once', list, `${list} holds an id twice on ${P.name}`); }
      for (const id of made) {
        const a = acts[id] || [], dels = a.filter(x => x.op === 'del' || x.op === 'discard'), last = a[a.length - 1];
        const inTrash = S.trash.some(t => t.id === id || t.id.startsWith(id + '-'));
        if (!live.has(id) && !inTrash && !forgood.has(id) && !(S.draft && S.draft.id === id)) fail('held', id, `${id} is in no log and not in Recently Deleted on ${P.name}, and no one deleted it for good`);
        if (closed[id] === 'open' || closed[id] === 'discarded' || (!sid(id) && raced.has(id))) continue;
        if (!dels.length && !live.has(id)) fail('kept', id, `${id} was never deleted and is not in the log on ${P.name}`);
        const lastDel = dels[dels.length - 1], rest = [...a].reverse().find(x => x.op === 'restore');
        if (lastDel && rest && rest.seq > lastDel.seq && !forgood.has(id)) {
          // The restore saw the delete: made in a later round, or on the phone that made it, with no delete on another phone in that round.
          const saw = rest.round > lastDel.round || dels.filter(x => x.round === rest.round).every(x => x.p === rest.p);
          const after = a.filter(x => x.seq > rest.seq && (x.op === 'del' || x.op === 'forgood'));
          if (saw && !after.length && !live.has(id)) fail('back', id, `${id} was restored after its last delete and is not in the log on ${P.name}`);
        }
        if (last && last.op === 'del' && live.has(id) && !a.some(x => x.round === last.round && x.p !== last.p)) fail('deleted', id, `${id} was deleted last, with no other phone touching it, and is in the log on ${P.name}`);
        const dated = a.filter(x => x.op === 'move' || x.op === 'redate' || x.op === 'start' || x.op === 'add'), ld = dated[dated.length - 1];
        const busy = x => x.op !== 'tick' && !(sid(id) && (x.op === 'finish' || x.op === 'wnote'));
        if (ld && ld.v && live.has(id) && !a.some(x => x.round >= ld.round && x.p !== ld.p && busy(x)) && !a.some(x => x.seq > ld.seq && (x.op === 'del' || x.op === 'restore'))) {
          const got = S.sessions.find(s => s.id === id).date;
          // A saved workout moved on one phone while another, not caught up, ticked a set of it: one of the two things the documents cannot decide (below).
          if (!sid(id) && got !== ld.v && ld.op === 'move' && a.some(x => x.op === 'tick' && x.p !== ld.p && x.round === ld.round)) known[LATER] = (known[LATER] || 0) + 1;
          else if (got !== ld.v && tabbed.has(id)) known[TABS_TWICE] = (known[TABS_TWICE] || 0) + 1;
          else if (got !== ld.v) fail('date', id, `${id}: the date given last (${ld.v}) is not its date on ${P.name} (${got})`);
        }
        const notes = a.filter(x => x.op === 'note' || x.op === 'wnote'), ln = notes[notes.length - 1];
        const touched = x => x.op !== 'note-seen' && !(sid(id) && (x.op === 'tick' || x.op === 'untick' || x.op === 'finish' || x.op === 'redate'));
        if (ln && live.has(id) && !a.some(x => x.round >= ln.round && x.p !== ln.p && touched(x)) && !a.some(x => x.seq > ln.seq && x.op !== 'move' && !(sid(id) && (x.op === 'tick' || x.op === 'untick' || x.op === 'finish' || x.op === 'redate')))) {
          const got = S.sessions.find(s => s.id === id).notes;
          if (got !== ln.v && tabbed.has(id)) known[TABS_TWICE] = (known[TABS_TWICE] || 0) + 1;
          else if (got !== ln.v) fail('edit', id, `${id}: the note typed last (${ln.v}) is not the one kept on ${P.name} (${got})`);
        }
      }
      for (const w of Object.keys(ticked)) {
        if (closed[w] === 'discarded' || (acts[w] || []).some(x => x.op === 'del' || x.op === 'forgood')) continue;
        /* Two things the documents cannot decide, counted apart and not failed (known). They hold one open workout
           an account. And once a workout is a session
           on one phone, they hold it as that phone's copy: when the other phone, not caught up, changes the workout
           again, each phone ends with a whole copy of its own and the later one is kept, so a set only the other
           copy held is dropped (the app says "The later edit was kept."), or, the session moved to another
           half-month meanwhile, the fuller copy stays on its old date and the moved one is put aside in Recently
           deleted. That happens when the phone that tapped Finish had not seen a set the other had ticked and that
           phone ticks again before it syncs; when Finish is tapped on both; when the saved session is edited or
           moved, or the open workout's date changed, on one phone while the other ticks; and when a third phone
           ticks, or the phone that ticked late, the workout finished on the other meanwhile, edits or moves the saved
           session before it syncs. The rows of the release after hold each record, and the workout, as a row of its own. */
        const a = acts[w] || [];
        const fin = a.find(x => x.op === 'finish');
        const late = fin ? new Set(a.filter(x => x.op === 'tick' && x.round === fin.round && x.p !== fin.p).map(x => x.p)) : new Set();
        const both = fin && a.some(x => x.op === 'tick' && x.p !== fin.p && x.round === fin.round && x.seq < fin.seq && a.some(y => y.op === 'tick' && y.p === x.p && y.round === fin.round && y.seq > fin.seq));
        const why = tabbed.has(w) ? TABS_TWICE : sid(w) ? '' : raced.has(w) ? 'two workouts started on two phones at once'
          : late.size > 1 || both || new Set(a.filter(x => x.op === 'finish').map(x => x.p)).size > 1 || a.some(x => x.op === 'tick' && a.some(y => y.round === x.round && (y.p !== x.p || (fin && fin.p !== x.p && fin.round === x.round && y.seq > fin.seq)) && (y.op === 'note' || y.op === 'move' || y.op === 'restore' || y.op === 'redate'))) ? LATER
          : '';
        // Strict: the workout open on any phone counts, once (a workout held on one phone is open there alone).
        const open = S.draft && S.draft.id === w ? S.draft : rowsNow() ? (phones.map(Q => Q.state().draft).find(d => d && d.id === w) || null) : null;
        const reps = [...S.sessions.filter(s => s.id === w || s.id.startsWith(w + '-')).flatMap(s => s.ex.flatMap(b => b.sets.map(x => x.r))), ...(open ? open.ex.flatMap(b => b.sets.filter(x => x.done).map(x => x.r)) : [])];
        for (const r of ticked[w]) {
          const k = reps.filter(x => x === r).length;
          if (k === 1) continue;
          if (why) known[why] = (known[why] || 0) + 1;
          else fail('sets', w, `workout ${w}: the set of ${r} reps, ticked, is ${k ? k + ' times' : 'not'} in its session or the open workout on ${P.name}`);
        }
      }
    }
    for (const w of Object.keys(starter).filter(sid)) {
      if (tabbed.has(w) || backDone) continue;
      const on = phones.filter(Q => Q.state().draft && Q.state().draft.id === w).map(Q => Q.name);
      if (closed[w] === 'finished' && on.length) fail('closed', w, `workout ${w}, finished, is still open on ${on.join(' and ')}`);
      const Q = phones[starter[w]], d = Q.state().draft;
      if (closed[w] === 'open' && !(d && d.id === w)) fail('open', w, `workout ${w}, started on ${Q.name} and not finished or discarded, is not open there (${d ? d.id + ' is' : 'none is'})`);
    }
    // An account no phone of which knows rows holds none to read.
    if (C.has && !(o.rows && o.rows.missing) && phones.some(Q => Q.E.rowsDiag)) {
      const P = phones[0], S = P.state(), E = P.E, rows = await C.rows();
      const want = new Map();
      const KIND = { sessions: 'session', cardio: 'cardio', bodyweights: 'bodyweight', measurements: 'measurement', routines: 'routine', exercises: 'exercise', injuries: 'injury' };
      for (const list of Object.keys(KIND)) for (const x of S[list] || []) want.set(KIND[list] + '/' + x.id, { place: 'log', body: E.canon(x) });
      for (const t of S.trash) if (!want.has(t.kind + '/' + t.id)) want.set(t.kind + '/' + t.id, { place: 'trash', body: E.canon(t.data), day: t.date, clash: !!t.clash });
      for (const k of Object.keys(S.settings)) want.set('setting/' + k, { place: 'log', body: E.canon(S.settings[k]) });
      for (const k of ['activeRoutineId', 'deloadWeek']) want.set('core/' + k, { place: 'log', body: E.canon(S[k] ?? null) });
      // Where the rows decide (the account's layout says so), the order of the lists the lifter orders is a row of its own; where the documents decide, it is none.
      const lay = rows.find(r => r.kind === 'meta' && r.id === 'layout');
      if (lay && /"decides":"rows"/.test(lay.body || '')) want.set('core/order', { place: 'log', body: E.canon({ routines: S.routines.map(x => x.id), exercises: S.exercises.map(x => x.id), injuries: S.injuries.map(x => x.id) }) });
      const mirrored = new Set([...Object.values(KIND), 'setting', 'core']);
      // The times the documents hold for each record, on any phone, and the records a phone sent over the account's copy (a finding says so).
      const LIST = Object.fromEntries(Object.entries(KIND).map(([l, k]) => [l, k]));
      const times = new Map(), over = new Set();
      for (const Q of phones) {
        for (const doc of Object.keys(Q.E.cloud.recAt)) for (const rk of Object.keys(Q.E.cloud.recAt[doc])) {
          const cut = rk.indexOf('/'), list = rk.slice(0, cut), id = rk.slice(cut + 1);
          const k = list === 'settings' ? 'setting/' + id : list === '' ? 'core/' + id : LIST[list] ? LIST[list] + '/' + id : null;
          if (k && Q.E.cloud.recAt[doc][rk] > 0) (times.get(k) || times.set(k, new Set()).get(k)).add(Q.E.cloud.recAt[doc][rk]);
        }
        for (const f of (Q.E.rowsDiag && Q.E.rowsDiag() ? Q.E.rowsDiag().findings : [])) over.add(f.key);
      }
      const placeOf = r => (r.gone_saw !== null && r.gone_saw === r.t && r.gone_saw_dev === r.dev ? (r.gone_good ? 'good' : 'trash') : 'log');
      const seen = new Set();
      for (const r of rows) {
        const k = r.kind + '/' + r.id; seen.add(k);
        const was = versions.get(k), now = [r.t, r.dev, r.a];
        if (was && (was[0] > now[0] || (was[0] === now[0] && (was[1] > now[1] || (was[1] === now[1] && was[2] > now[2]))))) fail('rows', k, `the row ${k} went back from version ${was.join(' ')} to ${now.join(' ')}`);
        versions.set(k, now);
        if (r.kind === 'draft') {
          // Strict: the account's workout is the one open on a phone that keeps none of its own apart, so it is open on some phone, or none is open.
          const bodies = rowsNow() ? phones.map(Q => (Q.state().draft ? E.canon(Q.state().draft) : 'null')) : [S.draft ? E.canon(S.draft) : 'null'];
          if (!bodies.includes(r.body) && !(rowsNow() && r.body === 'null')) fail('rows', k, 'the row of the open workout is not the open workout');
          continue;
        }
        if (!mirrored.has(r.kind)) continue;
        const w = want.get(k), place = placeOf(r);
        if (!w) { if (place !== 'good') fail('rows', k, `the account holds a row for ${k} (${place}) and the log holds no such record`); continue; }
        if (place !== w.place) fail('rows', k, `${k} is in ${w.place === 'log' ? 'the log' : 'Recently Deleted'} on the phone and the row says ${place}`);
        else if (r.body !== w.body) fail('rows', k, `the row of ${k} holds another copy than the log`);
        // While the documents decide, a row is timed as they time its record; once the rows decide, the row's own version is the record's time.
        else if (!rowsNow() && place === 'log' && r.t !== 0 && !over.has(k) && times.has(k) && !times.get(k).has(r.t)) fail('rows', k, `the row of ${k} is timed ${r.t}, which is not the time the documents hold for it (${[...times.get(k)].join(', ')})`);
        else if (w.place === 'trash' && (r.gone_day !== w.day || r.gone_clash !== w.clash)) fail('rows', k, `the row of ${k} holds another day in Recently Deleted than the log (${r.gone_day} against ${w.day})`);
      }
      for (const k of want.keys()) if (!seen.has(k)) fail('rows', k, `the log holds ${k} and the account has no row for it`);
      if (S.draft && !seen.has('draft/draft') && !rowsNow()) fail('rows', 'draft/draft', 'a workout is open and the account has no row for it');
      for (const Q of phones) for (const f of (Q.E.rowsDiag && Q.E.rowsDiag() ? Q.E.rowsDiag().findings : [])) {
        if (/notes were not|another checksum/.test(f.why)) fail('rows', f.key, `${Q.name}: ${f.why}`);
        /* A difference is recorded when the documents kept a copy against the order of the times, which takes two
           phones changing one record with no sync between (a clash the documents decide by their own rule). One
           recorded for a record only one phone touched in a round is the rows' own fault (unless the caller writes
           rows itself, from outside the phones: o.outside). */
        const id = f.key.slice(f.key.indexOf('/') + 1), a = acts[id] || [];
        const clash = a.some(x => a.some(y => y.round === x.round && y.p !== x.p));
        if (!clash && !o.outside && !seenFindings.has(Q.name + f.at + f.key)) fail('rows', f.key, `${Q.name} recorded a difference for ${f.key}, which no two phones changed between two syncs: ${f.why} (${f.mine} | ${f.theirs})`);
        seenFindings.add(Q.name + f.at + f.key);
      }
      for (const Q of phones) { const d = Q.E.rowsDiag && Q.E.rowsDiag(); if (d && /off \(/.test(d.line)) fail('rows', '', `${Q.name}: ${d.line}`); }
    }
    round++;
  };
  /* A browser hands a tab the other tab's writes as storage events, a moment after each write: a lifter's tap, made
     seconds apart, comes after the events already queued. Each action waits for them (a turn of the event loop for
     each tab that has one, until none is left), so a tab acts on what the other tab last wrote, as it would on a phone.
     x.now: the action is taken in that moment, before the tab has heard, the one way two tabs change one record at once. */
  const heardAll = async () => {
    for (let i = 0; i < 8 && phones.some(Q => Q.heard.length && !Q.frozen); i++) await new Promise(q => setImmediate(q));
  };
  /** The parts of each phone's open workout, by their ids. */
  const partsOf = Q => { const d = Q.state().draft, m = new Map(); if (d) { m.set('workout', d); for (const b of d.ex) { if (b.bid) m.set('exercise ' + b.bid, b); for (const s of b.sets) if (s.rid) m.set('set ' + s.rid, s); } } return { id: d && d.id, m }; };
  /** One action of the script, and what it left of each phone's open workout: a part still there is the one it was (a page opened anew aside, and a build before the rule). */
  const run = async x => {
    const was = phones.map(Q => [Q.page, partsOf(Q)]);
    await runs(x);
    phones.forEach((Q, i) => {
      const [page, a] = was[i], b = partsOf(Q);
      if (Q.page !== page || !a.id || a.id !== b.id || dirs[i] !== (o.update || o.dirs[i])) return;
      const other = [...a.m].find(([k, v]) => b.m.has(k) && b.m.get(k) !== v);
      if (other && !fails.some(f => f.rule === 'same1')) fails.push({ rule: 'same1', id: a.id, said: `after ${x.op} on ${phones[x.p % phones.length].name}, the ${other[0]} open on ${Q.name} is another copy than the one it was`, round });
    });
  };
  const runs = async x => {
    const P = phones[x.p % phones.length];
    if (!x.now) await heardAll();
    if (x.op === 'check') return check();
    if (x.op === 'off') { P.off = true; return; }
    if (x.op === 'on') { P.off = false; return; }
    if (x.op === 'freeze') { P.freeze(); return; }
    /* Two phones at the same moment: while this phone syncs, just before it writes its rows, the other phone does
       x.then and sends it, so the account holds a copy this phone's write is made over unseen. */
    /* The lifter acts on this phone while one of its own requests is on its way (x.kind, or any; before the account
       applies it or after, x.when): the change lands between the request and its answer, as a tap made at the gym
       while the app saves does. Then the phone syncs on. */
    if (x.op === 'midst') {
      let once = true;
      P.hook = async (kind, when) => { if (once && (x.kind === '*' || kind === x.kind) && when === x.when) { once = false; P.hook = null; await run({ ...x.then, p: x.p, inside: true }); } };
      try { await P.sync(); } finally { P.hook = null; }
      return;
    }
    if (x.op === 'squeeze') {
      const Q = phones[x.q % phones.length]; let once = true;
      P.hook = async (kind, when) => { if (once && kind === 'rows-push' && when === 'before') { once = false; await run({ ...x.then, p: x.q }); await Q.flush(); } };
      try { await P.sync(); } finally { P.hook = null; }
      return;
    }
    // The account switched to its rows by this phone, where it may (its log in step with the account): every other phone learns of it and crosses.
    if (x.op === 'switch') { if (o.from) await onRows(x.p % phones.length); else if (switchSeq < 0 && P.E.switchNow && (await P.E.switchNow())) { switchedAt = round; switchSeq = seq; } clock.t += 1500; await P.tick(); return; }
    /* **Switch back** from this phone (rowsswitch.ts), where the rows decide: what it answered is kept (backs). Once it is
       done the documents decide again, which hold one open workout an account, so the rules of a workout open or
       closed on each phone (decision 3) are the rows' alone and are checked no more. */
    if (x.op === 'switchback') { if (P.E.switchBack && P.E.rowsDecideHere && P.E.rowsDecideHere()) { const got = await P.E.switchBack(); backs.push(got); if (got === 'done') backDone = true; } clock.t += 1500; await P.tick(); return; }
    if (x.op === 'thaw') { P.thaw(); await P.tick(); return; }
    /* The page closed and opened again: on the same build, or updated to o.update; with x.hurt, one entry of its log
       damaged in between (hurt). A tab of a phone with another tab open is left alone. */
    if (x.op === 'reopen' || x.op === 'update') {
      const i = x.p % phones.length;
      if (P.frozen || groupOf(i)) return;
      await P.settle();
      // Never where the build before opens it again: it takes what a damaged entry held as deleted, the fault this build ends.
      if (x.hurt && (x.op === 'update' || !o.update || dirs[i] === o.update)) await hurt(P, x.hurt);
      await openedAgain(i, x.op === 'update' ? o.update : dirs[i]);
      clock.t += 1500; await phones[i].tick(); await phones[i].sync(); switchedNow();
      return;
    }
    if (x.op === 'drop') { P.drop = { kind: x.kind, when: x.when, n: 1 }; return; }
    if (x.op === 'wait') { clock.t += x.ms; for (const Q of phones) await Q.tick(); return; }
    if (x.op === 'flush' || x.op === 'pull' || x.op === 'sync') { await P[x.op](); return; }
    if (x.op === 'race') {
      // Two phones read the account at nearly the same moment: the other's whole read runs while this one's is between reading and its first write.
      const Q = phones[x.q % phones.length]; let once = Q !== P;
      P.hook = async (kind, when) => { if (kind === 'set' && when === 'before' && once) { once = false; await Q.pull(); } };
      try { await P.pull(); } finally { P.hook = null; }
      return;
    }
    if (x.op === 'undo') {
      const p = x.p % phones.length, last = undos[p].pop();
      if (!last) return;
      const r = P.E.undoStep();
      if (r && typeof r === 'object') {
        const op = UNDONE[last.op];
        said(last.id, p, op);
        // An Undo takes back this phone's Delete for good only: one made on another phone stands.
        if (op === 'unforgood') { const by = forgood.get(last.id); if (by) { by.delete(p); if (!by.size) forgood.delete(last.id); } }
      }
      if (x.inside) { clock.t += 300; return; }
      clock.t += 1500; await P.tick();
      return;
    }
    const d0 = P.state().draft, did = DO[x.op](P, x);
    if (did) {
      const id = x.op === 'tick' || x.op === 'untick' || x.op === 'redate' || x.op === 'finish' || x.op === 'discard' || x.op === 'wnote' ? d0.id : x.id;
      if (x.op === 'del' || x.op === 'restore' || x.op === 'forgood') undos[x.p % phones.length].push({ op: x.op, id: x.id });
      if (id) said(id, x.p % phones.length, x.op), (acts[id][acts[id].length - 1].v = x.v);
      // Ticks join set by set between tabs too, and a saved session field by field; what the tabs' merge keeps whole is a change of the open workout itself, made in the moment before its tab heard the other's.
      const whole = ['finish', 'note', 'move', 'redate', 'wnote', 'start'];
      if (x.now && id && whole.includes(x.op) && id in starter && !closed[id] && (acts[id] || []).some(y => y.round === round && whole.includes(y.op) && sameGroup(y.p, x.p % phones.length))) tabbed.add(id);
      if (x.op === 'set') said('userName', x.p % phones.length, x.op);
      if (x.op === 'add') made.add(x.id);
      if (x.op === 'forgood') forgood.set(x.id, (forgood.get(x.id) || new Set()).add(x.p % phones.length));
      if (x.op === 'start') {
        /* Two workouts open on two phones at once (started on both, or one phone finished the workout and started
           the next while the other still shows the first): the documents hold one open workout an account, each
           phone's later change takes the place, and the copy that loses it is saved to History while the same
           workout is open again on the other phone. Which sets are where is then not asked of either. */
        const other = phones.filter(Q => Q !== P && Q.state().draft && Q.state().draft.id !== x.id).map(Q => Q.state().draft.id);
        if (other.length) for (const w of [...other, x.id]) raced.add(w);
        for (let j = 0; j < phones.length; j++) { const d = phones[j].state().draft; if (sameGroup(x.p % phones.length, j) && d && d.id !== x.id) { tabbed.add(d.id); tabbed.add(x.id); } }
        closed[x.id] = 'open';
        starter[x.id] = x.p % phones.length;
      }
      if (x.op === 'tick') (ticked[d0.id] = ticked[d0.id] || new Set()).add(d0.ex[0].sets[x.i].r);
      if (x.op === 'untick' && ticked[d0.id]) ticked[d0.id].delete(d0.ex[0].sets[x.i].r);
      if (x.op === 'finish') {
        made.add(d0.id); if (closed[d0.id] !== 'discarded') closed[d0.id] = 'finished';
        if ((acts[d0.id] || []).some(y => y.op === 'finish' && sameGroup(y.p, x.p % phones.length))) tabbed.add(d0.id);
      }
      if (x.op === 'discard') closed[d0.id] = 'discarded';
    }
    // The edit is noted and, with signal, sent, as the app does a moment after a save; made inside a request, the phone's own sync does that once the request is answered.
    if (x.inside) { clock.t += 300; return; }
    clock.t += 1500 + (x.ms || 0); await P.tick();
    switchedNow();
  };
  /* The account switches by itself at a daily check once every device has had its clean days (rowsgate.ts): the
     moment it did is noted as if by the switch op, so the rules hold records from then by the rows' rules. */
  const switchedNow = () => {
    if (switchSeq >= 0 || !phones.some(Q => Q.E.rowsDecideHere && Q.E.rowsDecideHere())) return;
    switchSeq = seq; switchedAt = round; autoSwitched = true;
  };
  const script = [];
  if (o.script) for (const x of o.script) await run(x);
  else {
    const W = [['note', 14], ['move', 12], ['del', 8], ['restore', 9], ['forgood', 2], ['add', 3], ['bw', 3], ['cardio', 3], ['set', 3], ['start', 5], ['tick', 12], ['redate', 4], ['finish', 6], ['discard', 1], ['off', 4], ['on', 5], ['flush', 5], ['pull', 9], ['sync', 4], ['race', 3], ['wait', 5], ['drop', 3], ['check', 3], ...(strict ? [['undo', 4], ['wnote', 3]] : []), ...(o.switchable && !o.noswitch ? [['switch', 3]] : []), ...(o.midst ? [['midst', 8]] : []), ...(o.backs ? [['switchback', 2]] : []), ...(o.reopens ? [['reopen', 5]] : []), ...(o.updates ? [['update', 3]] : []), ['untick', 0]];
    // Weights given (o.wts) write histories that dwell on one kind of action; an untick is written only where weighted.
    if (o.wts) for (const w of W) if (o.wts[w[0]] !== undefined) w[1] = o.wts[w[0]];
    const total = W.reduce((s, w) => s + w[1], 0);
    for (let step = 0; step < (o.steps || 60); step++) {
      let r = rnd() * total, op = W[0][0];
      for (const [name, w] of W) { if (r < w) { op = name; break; } r -= w; }
      const p = Math.floor(rnd() * phones.length), P = phones[p], S = P.state();
      // A phone showing an open workout mostly works on it: sets ticked, its date changed, Finish, and both phones caught up now and then, so two phones hold one workout between them.
      if (S.draft && rnd() < 0.4) op = pick(strict ? ['tick', 'tick', 'tick', 'redate', 'wnote', 'finish', 'pull', 'check', 'check'] : ['tick', 'tick', 'tick', 'redate', 'finish', 'pull', 'check', 'check']);
      const x = { p, op };
      const live = S.sessions.map(s => s.id), bin = S.trash.filter(t => t.kind === 'session' && !t.clash).map(t => t.id);
      // A hot record is picked more often, so the phones change the same one with no signal between them.
      const hot = a => (a.length && rnd() < 0.5 ? a[0] : pick(a));
      /** The lifter's action `y` made whole from the phone's log as it is now; false where it has nothing to act on. */
      const fill = y => {
        const op = y.op;
        if (op === 'note') { if (!live.length) return false; y.id = hot(live.sort()); y.v = 'n' + ++n; }
        else if (op === 'move') { if (!live.length) return false; y.id = hot(live.sort()); y.v = pick(DATES); }
        else if (op === 'del') { if (live.length < 2) return false; y.id = hot(live.sort()); }
        else if (op === 'restore' || op === 'forgood') { if (!bin.length) return false; y.id = pick(bin); }
        else if (op === 'add') { y.id = 'x' + ++n; y.v = pick(DATES); }
        else if (op === 'bw') { y.id = rnd() < 0.5 ? 'w1' : 'w' + ++n; y.v = 60 + (++n % 400) / 10; y.d = pick(DATES); }
        else if (op === 'cardio') { y.id = 'c1'; y.v = 'c' + ++n; }
        else if (op === 'set') { y.v = 'u' + ++n; }
        else if (op === 'start') { if (S.draft) return false; y.id = 'k' + ++n; y.v = pick(DATES.slice(0, 6)); }
        else if (op === 'tick' || op === 'untick') { if (!S.draft) return false; y.i = Math.floor(rnd() * 4); }
        else if (op === 'redate') { if (!S.draft) return false; y.v = pick(DATES.slice(0, 6)); }
        else if (op === 'finish' || op === 'discard') { if (!S.draft) return false; }
        else if (op === 'wnote') { if (!S.draft) return false; y.v = 'w' + ++n; }
        return true;
      };
      if (!fill(x)) continue;
      if (op === 'midst') {
        const t = { op: pick(['note', 'note', 'move', 'del', 'restore', 'add', 'bw', 'tick', 'tick', 'finish', 'wnote', 'redate', 'start', ...(strict ? ['undo'] : [])]) };
        if (!fill(t)) continue;
        x.then = t; x.kind = pick(['*', '*', '*', 'list', 'set', 'rows-pull', 'rows-push']); x.when = pick(['before', 'after']);
      }
      else if (op === 'reopen' || op === 'update') { if (rnd() < 0.6) x.hurt = 1 + Math.floor(rnd() * 40); }
      else if (op === 'race') { x.q = (p + 1 + Math.floor(rnd() * (phones.length - 1))) % phones.length; }
      else if (op === 'wait') { x.ms = pick([2000, 20000, 61000, 90000, 90000, 26 * 3600000]); }
      else if (op === 'drop') { x.kind = pick(['*', 'set', 'list', 'rows-push', 'rows-pull']); x.when = pick(['before', 'after']); }
      // Now and then a tab acts in the moment another tab writes, before it has heard (x.now).
      if (o.tabs && rnd() < 0.15) x.now = true;
      script.push(x); await run(x);
    }
    // Every phone is updated before the last look, where the history is of phones updating.
    for (const end of [...(o.updates ? phones.map((_, p) => ({ p, op: 'update' })) : []), { p: 0, op: 'check' }]) { script.push(end); await run(end); }
  }
  // What the app logs of a dropped connection, of a write another phone won, and of a record it put back is no error.
  // A document refused once the rows decide is how a phone not yet told of the switch learns of it.
  const errors = phones.flatMap(P => P.errors().filter(e => !/offline|unavailable|no answer|raced|Another device|^sync-kept|docs_frozen/.test(e)).map(e => `${P.name}: ${e}`));
  return { script: o.script || script, fails, known, acts, C, phones, errors, clock, run, check, versions, switchedAt, autoSwitched, backs, updated, hurts, counts: { writes: C.writes.length, calls: C.calls.length, rounds: round } };
}
/** The shortest script found that still fails as `still` asks of its result (a rule's name, or a test of the result): actions taken out one at a time until none can go. */
async function shrink(o, script, still) {
  const bad = typeof still === 'function' ? still : r => r.fails.some(f => f.rule === still);
  let cur = script, cut = true;
  while (cut) {
    cut = false;
    for (let i = cur.length - 1; i >= 0; i--) {
      const tryS = cur.filter((_, j) => j !== i);
      if (!tryS.some(x => x.op === 'check')) continue;
      if (bad(await history({ ...o, script: tryS }))) { cur = tryS; cut = true; }
    }
  }
  return cur;
}
/** A script as one line a person can read. */
const told = script => script.map(x => `${x.op === 'wait' || x.op === 'check' ? '' : 'ABC'[x.p] + ' '}${x.op === 'race' ? 'pull, ' + 'ABC'[x.q] + ' pulling inside it' : x.op}${x.id ? ' ' + x.id : ''}${x.v !== undefined ? ' ' + x.v : ''}${x.i !== undefined ? ' set ' + (x.i + 1) : ''}${x.ms ? ' ' + x.ms / 1000 + 's' : ''}${x.kind ? ' ' + x.kind + ' ' + x.when : ''}`).join(', ');
module.exports = { history, shrink, told, view, stable, mkSession };
