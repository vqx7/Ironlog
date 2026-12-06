// Scripted histories a review of the sync wrote by hand, by name (tests/rows.js part 'probes' runs each and holds it to
// the strict rules of simlib.js): a deletion half landed (NEW-248), a deletion still landing read by a phone timed later
// (REV40-2), a record deleted for good put back (REV40-3), two tabs saving one session (REV40-5), and this build beside
// 2.78.2 (NEW-241). Each is a script of simlib.js's actions; `fn` steps act on the phones themselves (a connection cut
// part way, Undo, a read between two writes). `mixed` names each phone's build: 'this' (the tree tested) or 'docs'
// (2.78.2, the last build on which the documents decide). `mode` 'rows' runs it with the rows deciding from the start;
// any other, the documents deciding (no switch asked). `ids` names the records the sweep's replay shows.
const S = (p, op, more) => ({ p, op, ...more });
const notes = [];
const F = {
  /* The phone's next flush lands its first document and is answered, then the phone has no signal: the rest of the
     flush never reaches the account (a deletion half landed: Recently deleted written, the half-month not). */
  cutAfterFirstWrite: p => S(p, 'fn', { what: 'no signal once its next first write is answered', fn: P => { let n = 0; P.hook = async (kind, when) => { if (kind === 'set' && when === 'after') n++; else if (n >= 1 && when === 'before') { P.off = true; P.hook = null; } }; return true; } }),
  /* The same, but the phone keeps its signal and only that flush's later requests get no answer (a flaky connection): the app retries by its own timer. */
  failAfterFirstWrite: (p, k = 2) => S(p, 'fn', { what: `its next flush fails after its first write (${k} requests dropped)`, fn: P => { let n = 0, left = k; P.hook = async (kind, when) => { if (kind === 'set' && when === 'after') n++; else if (n >= 1 && when === 'before' && left > 0) { left--; if (!left) P.hook = null; throw Object.assign(new Error('offline'), { code: 'unavailable' }); } }; return true; } }),
  undo: p => S(p, 'fn', { what: 'Undo', fn: P => { const r = P.E.undoStep(); notes.push(`${P.name}: Undo answered ${JSON.stringify(r)}`); return true; } }),
  say: (p, what, f) => S(p, 'fn', { what, fn: P => { notes.push(`${P.name} ${what}: ${f(P)}`); return false; } }),
  // Comes back online as the app does: the 'online' event resumes with a pull (account.ts resume) where the sync said offline.
  online: p => S(p, 'fn', { what: 'back online (the app pulls)', fn: P => { P.off = false; const st = P.E.cloud.status; notes.push(`${P.name} back online, sync status was ${st}`); if (st === 'offline') { P.E.cloud.retry = 0; P.E.cq(P.E.cloudPull); } return true; } })
};
module.exports = { notes, S, F };
const add = (name, p) => { module.exports[name] = p; };

/* ---------- NEW-248: a deletion half landed, then restored on the phone that deleted ---------- */
// The tracker's five-action form (fixed in b68f497) and its six-action form (open).
add('n248-five', { ids: ['s4'], script: [S(0, 'drop', { kind: 'set', when: 'after' }), S(0, 'del', { id: 's4' }), S(0, 'restore', { id: 's4' }), S(1, 'pull'), S(0, 'check')] });
add('n248-six', { ids: ['s4', 's1'], script: [S(0, 'drop', { kind: 'set', when: 'after' }), S(0, 'del', { id: 's4' }), S(0, 'restore', { id: 's4' }), S(1, 'pull'), S(0, 'del', { id: 's1' }), S(0, 'check')] });
// The six-action form with any other change to the core document in place of the second deletion: a setting.
add('n248-six-setting', { ids: ['s4'], script: [S(0, 'drop', { kind: 'set', when: 'after' }), S(0, 'del', { id: 's4' }), S(0, 'restore', { id: 's4' }), S(1, 'pull'), S(0, 'set', { v: 'renamed' }), S(0, 'check')] });
// The write of Recently deleted answered, the half-month never sent (no signal), the other phone reads, then the restore, back online by the app's own pull.
add('n248-cut-pullfirst', { ids: ['s4'], script: [F.cutAfterFirstWrite(0), S(0, 'del', { id: 's4' }), S(1, 'pull'), S(0, 'restore', { id: 's4' }), F.online(0), S(0, 'check')] });
// The same, the phone keeping its signal (a flaky connection): the restore is sent by the app's own flush, 1.2 s after it.
add('n248-flaky', { ids: ['s4'], script: [F.failAfterFirstWrite(0), S(0, 'del', { id: 's4' }), S(1, 'pull'), S(0, 'restore', { id: 's4' }), S(0, 'check')] });
// The same with Undo of the deletion in place of a restore from Recently deleted.
add('n248-flaky-undo', { ids: ['s4'], script: [F.failAfterFirstWrite(0), S(0, 'del', { id: 's4' }), S(1, 'pull'), S(0, 'undo'), S(0, 'check')] });
// The same, with no other phone reading in between: nothing lost.
add('n248-flaky-alone', { ids: ['s4'], script: [F.failAfterFirstWrite(0), S(0, 'del', { id: 's4' }), S(0, 'restore', { id: 's4' }), S(0, 'check')] });
// No signal at the restore, back online through the harness's own sync (a flush first, then a pull).
add('n248-cut-flushfirst', { ids: ['s4'], script: [F.cutAfterFirstWrite(0), S(0, 'del', { id: 's4' }), S(1, 'pull'), S(0, 'restore', { id: 's4' }), S(0, 'on'), S(0, 'flush'), S(0, 'check')] });

/* ---------- restoresKept: a deletion still landing across two documents, read by a phone whose copy is timed later ---------- */
// A deletes s4 and the deletion half lands (Recently deleted written and answered, the half-month never sent). B, which had
// deleted s4 too and tapped Undo, both unseen and after A's deletion by the clock, reads the account in that state.
add('rk-del-undo', { ids: ['s4'], script: [S(1, 'off'), F.cutAfterFirstWrite(0), S(0, 'del', { id: 's4' }), S(1, 'del', { id: 's4' }), S(1, 'undo'), S(1, 'on'), S(1, 'pull'), S(0, 'check')] });
// The same with the deletion whole (both documents written): the deletion stands on every build.
add('rk-del-undo-whole', { ids: ['s4'], script: [S(1, 'off'), S(0, 'del', { id: 's4' }), S(1, 'del', { id: 's4' }), S(1, 'undo'), S(1, 'on'), S(1, 'pull'), S(0, 'check')] });
// B's clock two hours ahead: B deletes s4 and taps Undo first (unseen), then A deletes it and the deletion half lands.
add('rk-skew', { ids: ['s4'], skews: [0, 7200000, 0], script: [S(1, 'off'), S(1, 'del', { id: 's4' }), S(1, 'undo'), F.cutAfterFirstWrite(0), S(0, 'del', { id: 's4' }), S(1, 'on'), S(1, 'pull'), S(0, 'check')] });
// The same with no skew (B's delete and Undo before A's deletion by the clock): the deletion is the later, and stands.
add('rk-noskew', { ids: ['s4'], script: [S(1, 'off'), S(1, 'del', { id: 's4' }), S(1, 'undo'), F.cutAfterFirstWrite(0), S(0, 'del', { id: 's4' }), S(1, 'on'), S(1, 'pull'), S(0, 'check')] });
// A note typed and typed back on B (two saves), after A's deletion by the clock.
add('rk-there-back', { ids: ['s4'], script: [S(1, 'off'), F.cutAfterFirstWrite(0), S(0, 'del', { id: 's4' }), S(1, 'note', { id: 's4', v: 'x' }), S(1, 'note', { id: 's4', v: 'start' }), S(1, 'on'), S(1, 'pull'), S(0, 'check')] });
// Cardio: the same as rk-del-undo for a cardio entry.
const delCardio = (p, id) => S(p, 'fn', { what: `delete cardio ${id}`, fn: P => { const c = P.state().cardio.find(x => x.id === id); if (!c) return false; P.E.act(() => { const St = P.state(); P.E.toTrash('cardio', c); St.cardio = St.cardio.filter(x => x.id !== id); }, { undo: true }); return true; } });
add('rk-cardio', { ids: ['c1'], script: [S(1, 'off'), F.cutAfterFirstWrite(0), delCardio(0, 'c1'), delCardio(1, 'c1'), F.undo(1), S(1, 'on'), S(1, 'pull'), S(0, 'check')] });

/* ---------- keepLastCopies with putBackSince: a record another phone deleted for good ---------- */
// A edits s4; B, not having seen the edit, deletes s4: the edit revives it on B (an edit beats a deletion), and B's write
// taking its entry out of Recently deleted gets no answer and B loses its signal. A then deletes s4 and deletes it for good.
const failNthSet = (p, nth) => S(p, 'fn', { what: `no signal from its write number ${nth} on`, fn: P => { let n = 0; P.hook = async (kind, when) => { if (kind === 'set' && when === 'before' && ++n === nth) { P.off = true; P.hook = null; } }; return true; } });
add('klc-forgood', { ids: ['s4'], script: [S(0, 'note', { id: 's4', v: 'edited on A' }), failNthSet(1, 2), S(1, 'del', { id: 's4' }), F.say(1, 'after its deletion met the edit', P => `s4 in the log: ${P.state().sessions.some(s => s.id === 's4')}, in Recently deleted: ${P.state().trash.some(t => t.id === 's4')}, agreed Recently deleted names s4: ${!!(((P.E.cloud.meta.core || {}).b || {}).a || {}).trash && 's4' in P.E.cloud.meta.core.b.a.trash}`), S(0, 'pull'), S(0, 'del', { id: 's4' }), S(0, 'forgood', { id: 's4' }), S(0, 'sync'), F.say(0, 'after Delete for good', P => `s4 in the log: ${P.state().sessions.some(s => s.id === 's4')}, in Recently deleted: ${P.state().trash.some(t => t.id === 's4')}`), F.online(1), S(0, 'check')] });
// The phones by name, for a step on one phone that another phone acts inside.
const PH = {};
const reg = p => S(p, 'fn', { what: 'noted', fn: P => { PH[P.name] = P; return false; } });
module.exports.PH = PH; module.exports.reg = reg;
/* No request fails: B's whole read falls between A's two writes of its deletion (Recently deleted written, the half-month
   on its way). B's clock is two hours ahead, and B had deleted s4 and tapped Undo before. */
const readBetweenWrites = (p, q) => S(p, 'fn', { what: `${'ABC'[q]} reads the account between its next two writes`, fn: P => { let n = 0; P.hook = async (kind, when) => { if (kind === 'set' && when === 'before' && ++n === 2) { P.hook = null; await PH['ABC'[q]].pull(); } }; return true; } });
add('rk-window-skew', { ids: ['s4'], skews: [0, 7200000, 0], script: [reg(0), reg(1), S(1, 'off'), S(1, 'del', { id: 's4' }), S(1, 'undo'), S(1, 'on'), readBetweenWrites(0, 1), S(0, 'del', { id: 's4' }), S(0, 'check')] });
add('rk-window-noskew', { ids: ['s4'], script: [reg(0), reg(1), S(1, 'off'), S(1, 'del', { id: 's4' }), S(1, 'undo'), S(1, 'on'), readBetweenWrites(0, 1), S(0, 'del', { id: 's4' }), S(0, 'check')] });
// The window alone, B having done nothing to s4: the deletion stands.
add('rk-window-plain', { ids: ['s4'], script: [reg(0), reg(1), readBetweenWrites(0, 1), S(0, 'del', { id: 's4' }), S(0, 'check')] });

/* ---------- tabsJoin: two tabs of one phone ---------- */
const setsShow = id => async r => r.phones.map(Q => { const s = Q.state().sessions.find(x => x.id === id); return `${Q.name}: ${id} sets ${s ? s.ex.map(b => b.sets.map(x => x.r + (x.rid ? '(' + x.rid + ')' : '')).join(' ')).join(' | ') : 'none'} note=${s ? JSON.stringify(s.notes) : ''}`; });
/* An edit of a saved session, saved, as History's Edit saves it (actsstart.ts histEdit, session.ts newRow and savedEx): every
   set that had no row id (a session saved before sets had ids) gets one, made on the phone or tab that edits. */
const editSaved = (p, id, tag, change, more = {}) => S(p, 'fn', { ...more, what: `edits saved session ${id} and saves it${more.now ? ' in the same moment' : ''}`, fn: P => { const i = P.state().sessions.findIndex(x => x.id === id); if (i < 0) return false; P.edit(St => { const s = St.sessions[i]; const next = { ...s, ex: s.ex.map(b => ({ ...b, sets: b.sets.map((x, j) => ({ ...x, rid: x.rid || tag + j })) })) }; change(next); St.sessions[i] = P.E.normalize({ sessions: [next] }).sessions[0]; }); return true; } });
// Two tabs each save an edit of one old session in the same moment: A types a note, B corrects the first set's reps.
add('tabs-edit-old-both', { dirs: 2, tabs: { 1: 0 }, ids: ['s1'], show: setsShow('s1'), script: [editSaved(0, 's1', 'a', s => { s.notes = 'a note'; }), editSaved(1, 's1', 'b', s => { s.ex[0].sets[0].r = 9; }, { now: true }), S(0, 'check')] });
// The same a moment apart (the storage event heard first): the second edit is made on the first's copy.
add('tabs-edit-old-apart', { dirs: 2, tabs: { 1: 0 }, ids: ['s1'], show: setsShow('s1'), script: [editSaved(0, 's1', 'a', s => { s.notes = 'a note'; }), editSaved(1, 's1', 'b', s => { s.ex[0].sets[0].r = 9; }), S(0, 'check')] });
// The same in the same moment on a session whose sets have ids already (saved since r56.1): both edits kept, sets once.
const giveIds = (p, id) => S(p, 'fn', { what: `${id} given row ids, as a session saved since r56.1 has`, fn: P => { P.edit(St => { const i = St.sessions.findIndex(x => x.id === id); const s = St.sessions[i]; St.sessions[i] = P.E.normalize({ sessions: [{ ...s, ex: s.ex.map(b => ({ ...b, sets: b.sets.map((x, j) => ({ ...x, rid: 'r' + j })) })) }] }).sessions[0]; }); return true; } });
add('tabs-edit-new-both', { dirs: 2, tabs: { 1: 0 }, ids: ['s1'], show: setsShow('s1'), script: [giveIds(0, 's1'), S(0, 'check'), editSaved(0, 's1', 'a', s => { s.notes = 'a note'; }), editSaved(1, 's1', 'b', s => { s.ex[0].sets[0].r = 9; }, { now: true }), S(0, 'check')] });
/* The same moment for two tabs: both changes made in one turn, the second tab's before it has heard the first's save. */
const editOf = (id, tag, change) => P => { const i = P.state().sessions.findIndex(x => x.id === id); if (i < 0) return false; P.edit(St => { const s = St.sessions[i]; const next = { ...s, ex: s.ex.map(b => ({ ...b, sets: b.sets.map((x, j) => ({ ...x, rid: x.rid || tag + j })) })) }; change(next); St.sessions[i] = P.E.normalize({ sessions: [next] }).sessions[0]; }); return true; };
const sameMoment = (p, q, what, fa, fb) => S(p, 'fn', { what, fn: P => { fa(P); fb(PH['ABC'[q]]); return true; } });
add('tabs-edit-old-moment', { dirs: 2, tabs: { 1: 0 }, ids: ['s1'], show: setsShow('s1'), script: [reg(0), reg(1), sameMoment(0, 1, 'saves an edit of s1 (a note) as B saves an edit of s1 (first set 9 reps), the same moment', editOf('s1', 'a', s => { s.notes = 'a note'; }), editOf('s1', 'b', s => { s.ex[0].sets[0].r = 9; })), S(0, 'check')] });
add('tabs-edit-new-moment', { dirs: 2, tabs: { 1: 0 }, ids: ['s1'], show: setsShow('s1'), script: [reg(0), reg(1), giveIds(0, 's1'), S(0, 'check'), sameMoment(0, 1, 'saves an edit of s1 (a note) as B saves an edit of s1 (first set 9 reps), the same moment', editOf('s1', 'a', s => { s.notes = 'a note'; }), editOf('s1', 'b', s => { s.ex[0].sets[0].r = 9; })), S(0, 'check')] });
// Both tabs correct a set of one session with row ids in the same moment: A the first set, B the second.
add('tabs-two-sets-moment', { dirs: 2, tabs: { 1: 0 }, ids: ['s1'], show: setsShow('s1'), script: [reg(0), reg(1), giveIds(0, 's1'), S(0, 'check'), sameMoment(0, 1, 'corrects the first set (9) as B corrects the second (6)', editOf('s1', 'a', s => { s.ex[0].sets[0].r = 9; }), editOf('s1', 'b', s => { s.ex[0].sets[1].r = 6; })), S(0, 'check')] });
// Both tabs correct the same set, and one types a note.
add('tabs-same-set-moment', { dirs: 2, tabs: { 1: 0 }, ids: ['s1'], show: setsShow('s1'), script: [reg(0), reg(1), giveIds(0, 's1'), S(0, 'check'), sameMoment(0, 1, 'corrects the first set (9) and types a note as B corrects the first set (10) and the second (6)', editOf('s1', 'a', s => { s.ex[0].sets[0].r = 9; s.notes = 'a note'; }), editOf('s1', 'b', s => { s.ex[0].sets[0].r = 10; s.ex[0].sets[1].r = 6; })), S(0, 'check')] });

/* ---------- This build beside 2.78.2, the documents deciding: the two builds read one state two ways ---------- */
// NEW-241's eight actions (B deletes s2; A deletes it for good; B taps Undo, restoring it; A taps Undo of its Delete for
// good, putting the entry back), then both phones read the account in the same moment: B's read falls just before A's
// write of what A read. A is on the build given; B on 2.78.2 (or on the same build, `same`).
const bothReadAtOnce = (p, q) => S(p, 'fn', { what: `${'ABC'[q]} syncs just before its next write lands`, fn: P => { let once = true; P.hook = async (kind, when) => { if (once && kind === 'set' && when === 'before') { once = false; P.hook = null; await PH['ABC'[q]].sync(); } }; return true; } });
const N241 = [S(1, 'del', { id: 's2' }), S(1, 'check'), S(0, 'forgood', { id: 's2' }), S(0, 'start', { id: 'k5', v: '2026-10-27' }), S(1, 'undo'), S(0, 'wnote', { v: 'w12' }), S(0, 'undo')];
add('mix-n241-at-once', { mixed: ['this', 'docs'], ids: ['s2'], script: [reg(0), reg(1), ...N241, bothReadAtOnce(0, 1), S(0, 'pull'), S(0, 'check')] });
add('same-n241-at-once', { ids: ['s2'], script: [reg(0), reg(1), ...N241, bothReadAtOnce(0, 1), S(0, 'pull'), S(0, 'check')] });
// The same with no race: each phone syncs in turn.
add('mix-n241', { mixed: ['this', 'docs'], ids: ['s2'], script: [...N241, S(0, 'check')] });
add('mixr-n241', { mixed: ['docs', 'this'], ids: ['s2'], script: [...N241, S(0, 'check')] });
// The other way round: the 2.78.2 phone takes back its Delete for good, the phone on this build restored.
const N241R = [S(0, 'del', { id: 's2' }), S(0, 'check'), S(1, 'forgood', { id: 's2' }), S(1, 'start', { id: 'k5', v: '2026-10-27' }), S(0, 'undo'), S(1, 'wnote', { v: 'w12' }), S(1, 'undo')];
add('mix-n241r', { mixed: ['this', 'docs'], ids: ['s2'], script: [...N241R, S(0, 'check')] });
add('mix-n241r-at-once', { mixed: ['this', 'docs'], ids: ['s2'], script: [reg(0), reg(1), ...N241R, bothReadAtOnce(1, 0), S(1, 'pull'), S(0, 'check')] });
// The deletion made on the phone on this build (its entry keeps its moment): A deletes s2 and deletes it for good, B restores it
// from its own Recently deleted before hearing of that, A takes back its Delete for good. Then both read at once.
const N241M = [S(0, 'del', { id: 's2' }), S(0, 'check'), S(0, 'forgood', { id: 's2' }), S(0, 'start', { id: 'k5', v: '2026-10-27' }), S(1, 'restore', { id: 's2' }), S(0, 'wnote', { v: 'w12' }), F.undo(0)];
add('mix-moment-at-once', { mixed: ['this', 'docs'], ids: ['s2'], script: [reg(0), reg(1), ...N241M, F.say(0, 'before the two reads', P => `s2 in the log ${P.state().sessions.some(s => s.id === 's2')}, in Recently deleted ${JSON.stringify((P.state().trash.find(t => t.id === 's2') || {}).at || P.state().trash.some(t => t.id === 's2'))}`), bothReadAtOnce(0, 1), S(0, 'pull'), S(0, 'check')] });
add('mix-moment', { mixed: ['this', 'docs'], ids: ['s2'], script: [...N241M, S(0, 'check')] });
add('same-moment-at-once', { ids: ['s2'], script: [reg(0), reg(1), ...N241M, bothReadAtOnce(0, 1), S(0, 'pull'), S(0, 'check')] });
// B reads first, alone (the 2.78.2 phone completes the deletion), then A.
add('mix-moment-b-first', { mixed: ['this', 'docs'], ids: ['s2'], script: [...N241M, S(1, 'sync'), S(0, 'check')] });
// NEW-248's five-action form in a mixed fleet: the phone that deletes and restores on this build (A), the reader on 2.78.2; and the other way round.
add('mix-n248-five', { mixed: ['this', 'docs'], ids: ['s4'], script: [S(0, 'drop', { kind: 'set', when: 'after' }), S(0, 'del', { id: 's4' }), S(0, 'restore', { id: 's4' }), S(1, 'pull'), S(0, 'check')] });
add('mixr-n248-five', { mixed: ['docs', 'this'], ids: ['s4'], script: [S(0, 'drop', { kind: 'set', when: 'after' }), S(0, 'del', { id: 's4' }), S(0, 'restore', { id: 's4' }), S(1, 'pull'), S(0, 'check')] });
// REV40-2's case in a mixed fleet: the reader (B) on this build, the deleter (A) on 2.78.2 (its entry has no moment); and the deleter on this build, the reader on 2.78.2.
add('mixr-rk-del-undo', { mixed: ['docs', 'this'], ids: ['s4'], script: [S(1, 'off'), F.cutAfterFirstWrite(0), S(0, 'del', { id: 's4' }), S(1, 'del', { id: 's4' }), S(1, 'undo'), S(1, 'on'), S(1, 'pull'), S(0, 'check')] });
add('mix-rk-del-undo', { mixed: ['this', 'docs'], ids: ['s4'], script: [S(1, 'off'), F.cutAfterFirstWrite(0), S(0, 'del', { id: 's4' }), S(1, 'del', { id: 's4' }), S(1, 'undo'), S(1, 'on'), S(1, 'pull'), S(0, 'check')] });
// REV40-2 with A back online as the app comes back (a pull first), not by the harness's own flush-then-pull.
add('rk-del-undo-online', { ids: ['s4'], script: [S(1, 'off'), F.cutAfterFirstWrite(0), S(0, 'del', { id: 's4' }), S(1, 'del', { id: 's4' }), S(1, 'undo'), S(1, 'on'), S(1, 'pull'), F.online(0), S(0, 'check')] });
/* ---------- keepLastCopies: a record this phone deleted again since it put it back ---------- */
add('klc-deleted-again', { ids: ['s4'], script: [S(0, 'drop', { kind: 'set', when: 'after' }), S(0, 'del', { id: 's4' }), S(0, 'restore', { id: 's4' }), S(0, 'off'), S(0, 'del', { id: 's4' }), S(1, 'pull'), S(0, 'on'), S(0, 'check')] });
add('klc-deleted-again-forgood', { ids: ['s4'], script: [S(0, 'drop', { kind: 'set', when: 'after' }), S(0, 'del', { id: 's4' }), S(0, 'restore', { id: 's4' }), S(0, 'off'), S(0, 'del', { id: 's4' }), S(0, 'forgood', { id: 's4' }), S(1, 'pull'), S(0, 'on'), S(0, 'check')] });
// The other phone deletes the session for good after completing the deletion (it never saw the restore): the copy put back stands, as a put-back does against any deletion it had not seen.
add('klc-other-forgood', { ids: ['s4'], script: [S(0, 'drop', { kind: 'set', when: 'after' }), S(0, 'del', { id: 's4' }), S(0, 'restore', { id: 's4' }), S(1, 'pull'), S(1, 'forgood', { id: 's4' }), S(0, 'check')] });
// The same with no half-landed deletion: a restore here against a Delete for good there, unseen.
add('restore-vs-forgood', { ids: ['s4'], script: [S(0, 'del', { id: 's4' }), S(0, 'check'), S(0, 'off'), S(0, 'restore', { id: 's4' }), S(1, 'forgood', { id: 's4' }), S(0, 'on'), S(0, 'check')] });

/* What a probe fails while the documents decide, with the tracker's row that holds it: the same actions with the rows
   deciding keep every rule (tests/rows.js runs both). NEW-248: a deletion half landed, then restored or taken back
   on the phone that deleted, which the documents can leave in no place (OPEN until the account's switch). NEW-241:
   beside 2.78.2, a restore and an Undo of Delete for good read as a deletion; the session stays in Recently Deleted.
   NEW-249: the daily check counts a difference while the layers disagree; nothing is lost. */
const DOCS_LIMIT = {
  'n248-six': ['NEW-248', 'held', 'back', 'rows'], 'n248-six-setting': ['NEW-248', 'held', 'back', 'rows'],
  'n248-flaky': ['NEW-248', 'held', 'back', 'rows'], 'n248-flaky-undo': ['NEW-248', 'held', 'back', 'rows'],
  'n248-cut-flushfirst': ['NEW-248', 'held', 'back', 'rows'], 'n248-cut-pullfirst': ['NEW-249', 'rows'],
  'mix-n241-at-once': ['NEW-241', 'back'], 'mix-n241': ['NEW-241', 'back'], 'mixr-n241': ['NEW-241', 'back'],
  'mix-n241r': ['NEW-241', 'back'], 'mix-n241r-at-once': ['NEW-241', 'back'],
  'mix-n248-five': ['NEW-248', 'back'], 'mixr-n248-five': ['NEW-248', 'held', 'back']
};
for (const [name, [row, ...rules]] of Object.entries(DOCS_LIMIT)) Object.assign(module.exports[name], { row, rules });
