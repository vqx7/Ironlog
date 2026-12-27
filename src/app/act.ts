/* The one way to change the log (ARCHITECTURE.md). An action on a moved screen hands its change to `act`,
   which does every step a change needs, always in this order: the check,
   the Undo step, the change, the caches dropped, the save on this device and
   the edit noted for the sync (the save does both, saveNow; the app's own change, `app`, is
   noted as no edit), and the sessions the
   change would move to another machine named where they were (keepMachines). A change that
   fails halfway is put back whole, with no save and no Undo step. Placed by hand in
   each action, one left out would be found only when it lost something;
   tests/hygiene.js refuses a write to the log in a screen outside `act`, and
   tests/r57.js reads every step on the page after each action's tap. */

import {
  CLOSED_KEY,
  LIFTED_KEY,
  log,
  prefDel,
  prefGet,
  prefSet,
  snapshot,
  stepDocs,
  undoKeepsNow,
  undoPersist,
  undoStack
} from './storage';
import type { StepDocs, UndoStep } from './storage';
import { assemble, baseOf, mergeChunk, saveNow, saveSoon } from './sync';
import { checkFrom, checkTouched, docsNow, kept } from './logstore';
import { editsNoted, laterThanSeen, seenAsIs } from './edits';
import { canon, mergeDraft } from './merge';
import { CORE_ARR, CORE_FIELDS, chunkOf, chunksOf, emptyChunk, isChunkId } from './chunks';
import { normChunk } from './syncnotes';
import { arr } from './records';
import type { Rec } from './records';
import { invalidate, weekStart } from './live';
import { asideOf, keepMachines, machineReadings, normalize, plainTemplate, trashKept } from './normalize';
import { begunIn, clockStart } from './session';
import { TRASH_DAYS, parseJson, rec } from './records';
import type { Trashed } from './records';
import type { State } from './store';
import { fx, putWorkout, setState, state } from './store';
import { addDays, today, WEEK_DAYS } from './util';
import { planOf } from './routines';
import { keptWeekOf } from './weeks';
import type { WeekPlan } from './types';

/** How a change is made: its check, and the Undo step it keeps. */
interface ActOpts {
  /** Read first: false refuses the change, and nothing is kept, changed or written. */
  check?: (() => boolean) | undefined;
  /** An Undo step: true keeps the log as it was before the change, a function reverses the change in place (snapshot's `inv`, for a change a later one may touch). Absent, there is none, as for an edit. */
  undo?: boolean | (() => boolean) | undefined;
  /** Saves once the typing pauses (400 ms, saveSoon), for a change made on every keystroke; the caches are still dropped at once. */
  soon?: boolean | undefined;
  /** The change puts another log in place of this one (a backup restored, Erase everything): it is taken as it is, no
      session named to stay where this log had it. */
  whole?: boolean | undefined;
  /** The change touches only the session in progress, which nothing cached reads (the index, the bests, the pace are built from saved sessions): the caches stay, through every keystroke and tick. */
  inProgress?: boolean | undefined;
  /** The change touches only what the log keeps beside its dated records (its settings, lifts, routines, injuries,
      breaks and Recently deleted, the core document) and the workout in progress, never a saved session, cardio entry,
      weigh-in or measurement: its save, its Undo step and its copy for a failure cover those two documents alone, at
      the cost of them whatever the length of the log. */
  core?: true | undefined;
  /** The app's own change, not the lifter's (a fix of a log an older build saved, made once at start): saved at once
      and sent as any change is, it moves no document's edit time, so it never outranks a lifter's edit made before it
      on another phone (sync.ts editsNoted, seenAsIs). Inside another change it is part of that one. */
  app?: true | undefined;
}

/* A change made inside another one (a helper that changes the log, called
   from an action's change: Settings' Apply re-plans the session's exercises
   not started) is part of it. Its own Undo step, caches and save are the
   outer change's: the log is saved once, when the whole change is made. Run
   as its own change, it would save half the action, and Undo, which takes
   the first save after its step as the action's result, keep the rest as if
   made after it (tests/r44.js, Apply then Undo). Whether a change
   inside drops the caches is kept for the outer one. */
let depth = 0;
let dropInside = false;
/* The log as it was before the first change made inside an outer change that names the documents it touches (the
   workout alone, or the core and the workout) and touches others: the outer change copied only its own, so a failure
   puts the rest back from this, and its Undo step reads the rest from it. */
let logBefore: State | null = null;
// The documents the outer change being made names as all it touches (scopeOf); null for the whole log.
let outerScope: ReadonlySet<string> | null = null;
// Whether a change made inside the outer one touched documents the outer one does not name (above).
let wideInside = false;
// Whether the change being made keeps an Undo step: one asked for inside a change that keeps none cannot be taken (the log is half changed by then), so it is said in the error log rather than lost unsaid.
let outerUndo = false;
/* The Undo step the newest change kept, until its message names it: the toast that reports a change is
   shown just after it, and its words are what Undo says it took back. A change that keeps no step clears it, so a
   message never names an older change's step. */
let lastStep: (typeof undoStack)[number] | undefined;
// The workout in progress as the outer change being made found it (begunBefore): its clock is started against it.
let outerBegun: ReturnType<typeof begunBefore> = null;
/** The one document a change to the workout alone touches (chunks.ts: the workout in progress's). */
const WORKOUT_DOC: ReadonlySet<string> = new Set(['draft']);
/** The documents a change to the log's core touches: core, and the workout, which a setting often changes too. */
const CORE_DOCS: ReadonlySet<string> = new Set(['core', 'draft']);
/** The documents a change names as all it touches (ActOpts inProgress and core); null for the whole log. */
const scopeOf = (opts: ActOpts): ReadonlySet<string> | null =>
  opts.inProgress ? WORKOUT_DOC : opts.core ? CORE_DOCS : null;
/** The log's fields the core document and the workout's hold (chunks.ts chunksOf). */
const CORE_KEYS: readonly string[] = ['settings', ...CORE_FIELDS, ...CORE_ARR, 'draft'];
/** A copy of the fields of log `s` the core document and the workout's hold, for a change to them alone to fail back to
    (put back by putCore): such a change leaves every dated list as it is (the suites check it, logstore.ts checkTouched). */
function coreCopy(s: State): Rec {
  const c: Rec = {};
  for (const k of CORE_KEYS) if (k in s) c[k] = structuredClone(s[k]);
  return c;
}
/** Puts the fields copied by coreCopy back on the log, a field the copy did not hold taken off. */
function putCore(c: Rec): void {
  const draftNow = state.draft;
  for (const k of CORE_KEYS)
    if (k in c) state[k] = c[k];
    else delete state[k];
  const draftWas = state.draft;
  state.draft = draftNow;
  putWorkout(draftWas);
}

/** Changes the log with every step a change needs, in order; false when its check refused it. Inside another change it is part of that one. */
export function act(change: () => void, opts: ActOpts = {}): boolean {
  if (opts.check && !opts.check()) return false;
  if (depth > 0) {
    // A change touching more than the outer one names: the log as it was before it is kept for the outer change to put back if it fails.
    const inner = scopeOf(opts);
    if (outerScope && !(inner && [...inner].every(id => outerScope?.has(id)))) {
      if (!logBefore) logBefore = structuredClone(state);
      wideInside = true;
    }
    if (!opts.inProgress) dropInside = true;
    if (opts.undo && !outerUndo) log('act', 'an Undo step was asked inside a change that keeps none');
    change();
    /* Here too, against the workout as the outer change found it, so a screen drawn before the outer change ends (a
       tick inside the tap's change, after the tap took the grey reps) shows the clock started. */
    clockAfter(outerBegun);
    return true;
  }
  /* A toast's Undo takes back the change it reports. Once another change is
     made after it, the newest step is no longer that change alone (a set
     ticked on a lift just swapped in, Undo would put the old lift back and
     move the new one, its set with it, to the end), so
     the toast goes; a change that keeps a step shows its own after this.
     Settings' Undo last delete or reset still takes back the steps kept. */
  fx.undoToastHide();
  // Where the sessions that name no machine read before the change, so the change moves none of them (keepMachines).
  const readings = opts.inProgress || opts.whole ? null : machineReadings(state);
  // The plan before the change, so a change to it is kept with this week (keepWeekPlan).
  const planWas = opts.inProgress ? null : planOf(state);
  let named = false;
  const top0 = undoStack[undoStack.length - 1];
  const scope = scopeOf(opts);
  /* The step keeps only the documents the change changes: those before it, made from the log now (those it names alone,
     for a change that names them), are compared with those it leaves as it ends (stepDocs). */
  if (opts.undo)
    snapshot(typeof opts.undo === 'function' ? opts.undo : null, new Map(Object.entries(docsNow(state, scope))));
  // In the suites, the documents before a change that names those it touches, to check it changed no other (logstore.ts).
  const checkBase = scope ? checkFrom(state) : null;
  // The step this change keeps: a new entry on top, none when the snapshot could not be taken.
  const top = undoStack[undoStack.length - 1];
  const step = opts.undo && top !== top0 ? top : undefined;
  lastStep = step;
  /* A step is named only by the message shown with its own change, in the same turn (not Settings' Your gym in kg
     showing its message with Undo after making no change, naming an older change's step). A message shown later leaves its step unnamed, which reads "Undone", never wrong words. */
  if (step)
    queueMicrotask(() => {
      if (lastStep === step) lastStep = undefined;
    });
  /* What a change that fails halfway is put back to: an exact copy of the workout in progress for a
     change to it alone, of the core and the workout for one to them, else of the whole log, so the next change never
     saves a half-changed log. */
  const draftWas = opts.inProgress ? structuredClone(state.draft) : null;
  const coreWas = scope === CORE_DOCS ? coreCopy(state) : null;
  const logWas = scope ? null : structuredClone(state);
  outerUndo = !!opts.undo;
  outerScope = scope;
  wideInside = false;
  depth++;
  let inside = false;
  outerBegun = begunBefore();
  // The lifter's edits made before an app's own change keep their own times (editsNoted).
  if (opts.app) editsNoted();
  // Whether kept names were written and the log taken as seen with them (below): put back as seen if the change fails.
  let seen = false;
  // The log as it was before a change made inside this one touched documents it does not name (logBefore).
  let wideFrom: State | null = null;
  // The log's documents as a change that names its documents found them before it named sessions it does not (below).
  const namedFrom: { docs: Record<string, string> | null } = { docs: null };
  let wide = false;
  try {
    change();
    /* A session the change would move to another machine stays where it was (normalize.ts keepMachines); for a change
       to the workout that changed the whole log inside it, against the log it found. The names it writes are the
       app's, into sessions the change may not have touched, so they move no edit time: the change is noted
       before the first is written (editsNoted), and the log is taken as seen with them at once (seenAsIs), before
       anything more of the change (its clock) is made. */
    const was = readings || (logBefore && !opts.whole ? machineReadings(logBefore) : null);
    /* Sessions named are documents a change that names its own did not: the log's documents are made, as the first is
       about to be written, for its Undo step to read the rest from (the change touched none of them). */
    if (was)
      named = keepMachines(state, was, () => {
        editsNoted();
        if (scope && !logBefore && opts.undo && !namedFrom.docs) namedFrom.docs = docsNow(state);
      });
    if (named) {
      seenAsIs();
      seen = true;
    }
    if (planWas) keepWeekPlan(planWas);
    wideFrom = logBefore;
    // The workout's clock starts with the change that begins it, whichever tap began it (session.ts).
    clockAfter(outerBegun);
    followsAfter(outerBegun);
  } catch (e) {
    if (logWas) setState(logWas);
    else {
      // The dated lists as they were before a change made inside touched them, then this change's own documents.
      if (logBefore) setState(logBefore);
      if (coreWas) putCore(coreWas);
      else putWorkout(draftWas);
    }
    // The log put back is the one last taken as seen, not the one with the names.
    if (seen) seenAsIs();
    // The step kept for a change that was not made is taken back with it.
    if (step && undoStack[undoStack.length - 1] === step) {
      undoStack.pop();
      undoPersist();
    }
    invalidate();
    throw e;
  } finally {
    // Read and cleared whether or not the change threw, so the next change starts clean.
    depth--;
    inside = dropInside;
    dropInside = false;
    wide = wideInside;
    wideInside = false;
    outerScope = null;
    logBefore = null;
  }
  if (!opts.inProgress || inside || named) invalidate();
  // A change that names the documents it touches touched those alone: its save writes them (sync.ts saveNow).
  const only = scope && !wide && !named ? scope : undefined;
  /* The step finds what the change changed from the documents the change left, which its save then writes, so the log
     is made into documents once. */
  let next: Record<string, string> | undefined;
  if (step && !('pre' in step) && step.base) {
    /* A change to the workout that changed the whole log inside it (or named sessions to stay on their machine): every
       document before it is the log's as it stood before that inner change, which the workout's change had not touched,
       with the workout's as the step began. Such a change is made inside one only after logBefore is kept; were it not,
       the documents as last saved stand in, so no document reads as new to the change and is taken away by its Undo. */
    if (!only && scope)
      step.base = new Map([
        ...(wideFrom ? Object.entries(docsNow(wideFrom)) : namedFrom.docs ? Object.entries(namedFrom.docs) : kept.docs),
        ...step.base
      ]);
    next = docsNow(state, only);
    stepDocs(step, next, !only);
  }
  if (only) checkTouched(checkBase, state, only);
  if (opts.soon && !opts.app) saveSoon(only);
  else saveNow(only, next);
  // Saved, the app's own change is taken as seen: no edit time moves (seenAsIs).
  if (opts.app) seenAsIs();
  return true;
}

/* A week is read against the plan it ended with (weeks.ts weekPlanIn), as part of the change that moves the plan
   (another routine, days added or taken off, Freestyle on or off), so a week reads the same on the Sunday it ends, the
   Monday after and every day since, on every phone. This week, once trained in, keeps the new plan. Each past week that
   recorded no plan of its own (no workout of a routine in it: Blank Sessions alone, or nothing) was read against the plan
   in use until now, so it keeps that one; a week of a routine's workouts keeps the plan they recorded (`pw`). */
/** Keeps the plans weeks ended with when the change just made moved the plan in use from `was`. */
function keepWeekPlan(was: Omit<WeekPlan, 'id'>): void {
  const now = planOf(state);
  if ((now.r === was.r && now.n === was.n) || !state.sessions.length) return;
  const cur = weekStart(today());
  // Each kept plan by the week it belongs to (weeks.ts keptWeekOf), so a change of the day the week starts keeps them.
  const kept = new Map((state.weekPlans || []).map(p => [keptWeekOf(p.id, weekStart), p]));
  const routine = new Set<string>();
  let first = cur;
  for (const s of state.sessions) {
    const w = weekStart(s.date);
    if (w < first) first = w;
    if (s.routineId && !s.free) routine.add(w);
  }
  for (let w = first; w < cur; w = addDays(w, WEEK_DAYS))
    if (!routine.has(w) && !kept.has(w)) kept.set(w, { id: w, r: was.r, n: was.n });
  const end = addDays(cur, WEEK_DAYS - 1);
  if (state.sessions.some(x => x.date >= cur && x.date <= end)) kept.set(cur, { id: cur, r: now.r, n: now.n });
  state.weekPlans = [...kept.values()].sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
}

/* The workout in progress before a change, for its clock after it (session.ts clockStart): which workout, and whether
   it had begun. The clock starts only at the change that begins it, so a workout that arrives begun (another tab's or
   phone's on a build that keeps no start, a backup restored) keeps the start it came with, or none. */
/** The workout in progress before a change: its id, whether it had begun, whether it is one being lifted (not a past workout or an edit), and the one it follows. */
function begunBefore(): {
  id: string;
  begun: boolean;
  live: boolean;
  follows?: string | undefined;
  lifted: number;
} | null {
  const d = state.draft;
  return d
    ? { id: d.id, begun: begunIn(d), live: !d.past && !d.editingId, follows: d.follows, lifted: liftedIn(d) }
    : null;
}
/** How much of a workout is done: its sets ticked, its sets with reps entered and its cardio minutes, added up. A
    change that raises it is lifting (a set ticked or entered); one that lowers it (a tick taken back) or leaves it (a
    note, a reorder, reps corrected) is not. */
function liftedIn(d: {
  ex: { sets: { done?: boolean | undefined; r?: unknown }[] }[];
  cardio?: { min?: number | null | undefined }[] | undefined;
}): number {
  let n = 0;
  for (const b of d.ex) for (const x of b.sets) n += (x.done ? 1 : 0) + (x.r != null ? 1 : 0);
  for (const c of d.cardio || []) n += c.min && c.min > 0 ? c.min : 0;
  return n;
}
/** The newest workouts whose last lifting this phone keeps (LIFTED_KEY): one open and one set aside, with room. */
const LIFTED_KEPT = 4;
/* A workout's time runs from its first set ticked or entered to its last (V, 2026-12-20): Finish tapped late, or after
   the app was closed and opened again, adds nothing. Each change that is lifting notes its moment by the workout's id,
   on the phone, the newest few kept; Finish reads it (workfinish.ts saveSession). */
/** When the workout with this id last had a set ticked or entered on this phone, or null where none is kept. */
export function liftedAt(id: string): number | null {
  const t = liftedKept()[id];
  return typeof t === 'number' && t > 0 ? t : null;
}
/** The moments kept (LIFTED_KEY), by workout id; none where nothing, or nothing readable, is kept. */
function liftedKept(): Rec {
  const t = prefGet(LIFTED_KEY);
  if (!t) return {};
  try {
    return rec(parseJson(t)) || {};
  } catch (e) {
    // Damaged storage: the time then ends at Finish, as before anything was kept.
    log('lifted', e);
    return {};
  }
}
/** Notes now as the last lifting of the workout with this id, keeping the newest few (LIFTED_KEPT). */
function liftedNote(id: string): void {
  const keep: [string, number][] = [];
  for (const [k, t] of Object.entries(liftedKept())) if (k !== id && typeof t === 'number') keep.push([k, t]);
  keep.sort((a, b) => b[1] - a[1]);
  prefSet(LIFTED_KEY, JSON.stringify(Object.fromEntries([[id, Date.now()], ...keep.slice(0, LIFTED_KEPT - 1)])));
}
/* The workout this phone closed last (finished or discarded), for the next one started here, which notes it
   (follows): a merge with a copy of the closed one that another phone kept working in then knows this phone moved on
   from it, and keeps the next workout open rather than bringing the closed one back (sync.ts mergeChunk). Kept on the
   phone (CLOSED_KEY), and for the visit when storage refuses it: a workout finished, the app closed, and the next
   started later is the usual order, and known for the visit alone the finished workout would come back open on both
   phones. */
let closedHere: string | null = null;
/** Notes a workout closed here, or gives the next one started here the one it follows; after an outer change (act). */
function followsAfter(
  before: { id: string; begun: boolean; live: boolean; follows?: string | undefined } | null
): void {
  const d = state.draft;
  if (before && before.live && !d) {
    /* A workout closed before it began (the wrong day tapped, then discarded) moved the phone on from nothing: the
       next one follows what that one followed, so a merge still knows the phone moved on from the workout before it. */
    const id = !before.begun && before.follows ? before.follows : before.id;
    closedHere = id;
    prefSet(CLOSED_KEY, id);
    return;
  }
  if (before || !d) return;
  const closed = prefGet(CLOSED_KEY) || closedHere;
  if (closed && !d.past && !d.editingId && !d.follows && !begunIn(d)) {
    d.follows = closed;
    closedHere = null;
    prefDel(CLOSED_KEY);
  }
}
/** Starts or stops the clock of the workout in progress after a change, given what it was before (begunBefore). */
function clockAfter(before: { id: string; begun: boolean; lifted: number } | null): void {
  const d = state.draft;
  clockStart(d, !before || !d || before.id !== d.id ? true : before.begun);
  // Lifting in the workout in progress: its time ends here until the next (liftedAt).
  if (d && !d.past && !d.editingId && d.begunAt && liftedIn(d) > (before && before.id === d.id ? before.lifted : 0))
    liftedNote(d.id);
}

/** Puts a copy of a deleted session, routine or cardio entry into Recently deleted, newest first, within its count and size; a ready-made routine left as it came is not kept. Called inside a change given to `act`. */
export function toTrash(kind: Trashed['kind'], data: { id: string }): void {
  if (kind === 'routine' && plainTemplate(data)) return;
  const copy = rec(parseJson(JSON.stringify(data))) ?? {};
  const cutoff = trashCutoff();
  // In Recently deleted's one order and limits (trashKept), the order reading the log gives, so two tabs hold one list.
  /* Its moment is after every one the list holds, so a deletion here is the newest here whatever the clock did (a
     phone whose clock was set back), and after every time this phone has seen, as every time it writes is. */
  const at = Math.max(laterThanSeen(Date.now()), ...state.trash.map(t => (t.at || 0) + 1));
  state.trash = trashKept([
    { id: data.id, kind, date: today(), data: copy, at },
    ...state.trash.filter(t => !(t.id === data.id && t.kind === kind) && (t.clash || t.date >= cutoff))
  ]);
}

/* Recently deleted keeps a deletion TRASH_DAYS days by this phone's date. The days are counted where they are shown
   (trashShown) and when something is deleted (toTrash, a change the lifter makes), never where the log is read
   (normalize), which must read every log the same way on every phone, and never as a change the app makes by
   itself: one at open would mark the whole core document as edited then, so an older edit kept on this phone would
   beat a later one made on another. */
/** The oldest date Recently deleted still keeps, by this phone's date. */
const trashCutoff = (): string => addDays(today(), -TRASH_DAYS);
/** Recently deleted as it is shown: the entries within its days, and every copy put aside from a session or cardio entry held twice (Trashed's clash, kept until the lifter acts on it), newest first. */
export function trashShown(): Trashed[] {
  const cutoff = trashCutoff();
  return state.trash.filter(t => t.clash || t.date >= cutoff);
}

/* ---------- Undo ----------
   Only the action is reversed, not the whole state put back from before it,
   which would throw away every session, weigh-in or set logged since then: its own reversal while the session it changed is open
   (an Undo step given a function), else a three-way merge with the state
   right after the action as the base, what is here now as one side and the
   state before the action as the other. Records changed since the action
   keep their newer version. */
/** Names the Undo step the newest change kept with the words of the message reporting it; nothing when that change kept none or it was named already. */
export function nameLastStep(said: string): void {
  if (!lastStep || lastStep.said || !undoStack.includes(lastStep)) return;
  lastStep.said = said;
  lastStep = undefined;
  undoPersist();
}

/** What the next Undo would take back, in the words of the message that reported it: null when nothing is kept, '' when the step was kept unnamed (by a build before 2.30). */
export function undoNext(): string | null {
  const e = undoStack[undoStack.length - 1];
  return e ? e.said || '' : null;
}

/* The merge above reads each document of the log on its own, so a session, cardio entry or routine that moved between
   Recently deleted and its list since the step (restored or deleted there, on another phone or in another tab) would
   be read twice: its entry put back by the step's own reversal, its new copy kept as changed since, and the log's
   reading then taking one for the other. Read per record instead, as the step's rule says: a record whose place
   (its list, Recently deleted, or nowhere) changed since the step keeps its place and copy now. */
/** The kinds Recently deleted keeps, each also kept in a list of the log. */
const MOVING: readonly Trashed['kind'][] = ['session', 'cardio', 'routine'];
/** Where a log keeps the records of the kinds Recently deleted keeps, by id: their lists, and Recently deleted. */
interface Placed {
  sessions: readonly { id: string }[];
  cardio: readonly { id: string }[];
  routines: readonly { id: string }[];
  trash: readonly { id: string; kind: string }[];
}
/** The list of log `S` that keeps records of `kind`. */
const liveOf = (S: Placed, kind: Trashed['kind']): readonly { id: string }[] =>
  kind === 'session' ? S.sessions : kind === 'cardio' ? S.cardio : S.routines;
/** Where record `id` of `kind` is in log `S`. */
function placeIn(S: Placed, kind: Trashed['kind'], id: string): 'log' | 'trash' | 'good' {
  if (liveOf(S, kind).some(x => x.id === id)) return 'log';
  return S.trash.some(t => t.kind === kind && t.id === id) ? 'trash' : 'good';
}
/** The undone log `out`, each record that moved since the step (`post`, right after it) put where it is now (above). */
function movedSince(pre: Placed, post: Placed, out: State): State {
  let next = out;
  for (const kind of MOVING) {
    const ids = new Set<string>();
    for (const S of [pre, post, state]) {
      for (const x of liveOf(S, kind)) ids.add(x.id);
      for (const t of S.trash) if (t.kind === kind) ids.add(t.id);
    }
    for (const id of ids) {
      const now = placeIn(state, kind, id);
      if (now === placeIn(post, kind, id)) continue;
      /* Its copy now alone: a copy of it that this Undo's own reading of the log put aside (the record held twice, in
         the documents of its date before and after a move) goes too. A copy put aside that a log this step knows holds
         in Recently deleted (before it, after it, or now) is the lifter's, and Undo puts it back as any record. */
      const aside = (t: Trashed): boolean =>
        asideOf(t, id) && ![pre, post, state].some(S => S.trash.some(x => x.id === t.id));
      const trash = [
        ...next.trash.filter(t => !(t.kind === kind && (t.id === id || aside(t)))),
        ...(now === 'trash' ? state.trash.filter(t => t.kind === kind && t.id === id) : [])
      ];
      /* Its copy now, where the undone log keeps it: a record the merge kept in its list stays at its place there, so
         the log is stored in the order it was, and one not there goes at the end. */
      const keep = <X extends { id: string }>(was: readonly X[], here: readonly X[]): X[] => {
        const mine = now === 'log' ? here.find(x => x.id === id) : undefined;
        const at = was.findIndex(x => x.id === id);
        const rest = was.filter(x => x.id !== id);
        if (!mine) return rest;
        return at < 0 ? [...rest, mine] : [...rest.slice(0, at), mine, ...rest.slice(at)];
      };
      next =
        kind === 'session'
          ? { ...next, trash, sessions: keep(next.sessions, state.sessions) }
          : kind === 'cardio'
            ? { ...next, trash, cardio: keep(next.cardio, state.cardio) }
            : { ...next, trash, routines: keep(next.routines, state.routines) };
    }
  }
  return next;
}
/* A step that took a workout away (one open before it, none after: a Discard) cannot put it back while another workout
   is open: two are never open at once, and the merge would keep the open one and read the step as taken. It waits, kept,
   until that workout is finished or discarded. A step whose state after it was never saved is read as before. */
/** Whether the newest step would bring back a workout while another is open (above). */
function waitsForWorkout(e: UndoStep): boolean {
  const d = state.draft;
  const sides =
    'pre' in e
      ? e.post == null
        ? null
        : [e.pre, e.post]
      : e.docs?.pre['draft']
        ? [e.docs.pre['draft'], e.docs.post['draft'] ?? null]
        : null;
  if (!d || !sides) return false;
  const was = rec(rec(parseJson(sides[0] ?? 'null'))?.['draft']);
  const after = rec(rec(parseJson(sides[1] ?? 'null'))?.['draft']);
  return !!was && typeof was['id'] === 'string' && was['id'] !== d.id && !after;
}
/* A step that keeps the documents its change changed (storage.ts DocsStep) is read as the log before and after it with
   every other document as it is now: the change left them as they were, and the merge below then keeps them as they are,
   as it does every record the step did not change. A record one of the step's documents holds is read there alone, so
   one moved since into a document the step did not change is not read twice. A record Recently deleted held before or
   after the step was in no list then (a record is in one place), and the step did not change the document of its date,
   so it was in no list on either side: read there from the log now, one restored since (on another phone, in another
   tab) would read as in its list right after the step, and the step's own reversal would put it back in Recently
   deleted over that restore. */
/** A step's documents as Undo's merge reads them (`P` before, `Q` after; the workout's normalized, as the log's are),
    the documents' ids, and where each side keeps the records Recently deleted can hold (movedSince). */
function stepSides(d: StepDocs): {
  ids: string[];
  P: Record<string, Rec | null>;
  Q: Record<string, Rec | null>;
  pre: Placed;
  post: Placed;
} {
  const ids = Object.keys(d.pre).filter(isChunkId);
  const read = (id: string, t: string | null | undefined): Rec | null => {
    const v = t == null ? null : rec(parseJson(t));
    return id === 'draft' && v ? normChunk(id, v) : v;
  };
  const P: Record<string, Rec | null> = {},
    Q: Record<string, Rec | null> = {};
  for (const id of ids) {
    P[id] = read(id, d.pre[id]);
    Q[id] = read(id, d.post[id]);
  }
  const idsIn = (list: unknown): { id: string }[] =>
    (arr(list) || []).flatMap(x => {
      const id = rec(x)?.['id'];
      return typeof id === 'string' ? [{ id }] : [];
    });
  const days = ids.filter(id => id.startsWith('s-'));
  const held = new Set<string>();
  for (const side of [P, Q])
    for (const id of days) for (const k of ['sessions', 'cardio']) for (const x of idsIn(side[id]?.[k])) held.add(x.id);
  const trashOf = (side: Record<string, Rec | null>): { id: string; kind: string }[] =>
    (arr(side['core']?.['trash']) || []).flatMap(x => {
      const t = rec(x);
      return t && typeof t['id'] === 'string' && typeof t['kind'] === 'string'
        ? [{ id: t['id'], kind: t['kind'] }]
        : [];
    });
  // Each record Recently deleted held on either side, by kind and id: in no list then (above).
  const binned = new Set([...trashOf(P), ...trashOf(Q)].map(t => t.kind + ' ' + t.id));
  const placed = (side: Record<string, Rec | null>): Placed => {
    const dated = (k: 'sessions' | 'cardio'): { id: string }[] => [
      ...days.flatMap(id => idsIn(side[id]?.[k])),
      ...state[k].filter(
        x =>
          !days.includes(chunkOf(x.date)) &&
          !held.has(x.id) &&
          !binned.has((k === 'sessions' ? 'session' : 'cardio') + ' ' + x.id)
      )
    ];
    const core = ids.includes('core') ? side['core'] || {} : null;
    return {
      sessions: dated('sessions'),
      cardio: dated('cardio'),
      routines: core ? idsIn(core['routines']) : state.routines,
      trash: core ? trashOf(side) : state.trash
    };
  };
  return { ids, P, Q, pre: placed(P), post: placed(Q) };
}

/** What Undo's merge reads of step `e` (stepSides), with `C`, the log's documents now. */
function sidesOf(e: UndoStep, C: Record<string, Rec | null>): ReturnType<typeof stepSides> {
  if ('pre' in e) {
    const pre = normalize(parseJson(e.pre));
    const post = e.post ? normalize(parseJson(e.post)) : state;
    const P = chunksOf(pre),
      Q = chunksOf(post);
    return { ids: [...new Set([...Object.keys(P), ...Object.keys(Q), ...Object.keys(C)])], P, Q, pre, post };
  }
  if (!e.docs) throw new Error('an Undo step whose change was not finished');
  return stepSides(e.docs);
}
/** Takes back the newest Undo step: 'none' when there is none, 'open' when it waits for the workout open now (waitsForWorkout), 'failed' when it could not be read, 'unchanged' when nothing it changed is left to undo, else what it took back, in the words of the message that reported the change ('' for a step kept unnamed). */
export function undoStep(): 'none' | 'open' | 'failed' | 'unchanged' | { said: string } {
  // A merge may still be giving older steps the copies they go back to (storage.ts undoKeeps): finished first.
  undoKeepsNow();
  const top = undoStack[undoStack.length - 1];
  if (top && waitsForWorkout(top)) return 'open';
  const e = undoStack.pop();
  if (!e) return 'none';
  lastStep = undefined;
  undoPersist();
  /* The log as it is stored: read as every build reads it, in its documents' order, so an Undo that only wrote a session
     in normalize's form or put it in date order took back nothing. */
  const read = (): string => canon(chunksOf(normalize(parseJson(JSON.stringify(state)))));
  const before = read();
  // The log as it is now, kept whole: an Undo that takes back nothing leaves it exactly so, its order included.
  const was = JSON.stringify(state);
  let done = false;
  if (e.inv) {
    try {
      done = e.inv() === true;
    } catch (x) {
      log('undo', x);
      done = false;
    }
    if (done) setState(normalize(state));
  }
  if (!done)
    try {
      const C = chunksOf(state);
      /* Every document a step changed is merged; a step that keeps only those (DocsStep) leaves every other as it is now,
         where a step that keeps whole logs reads each from the merge, which gives the same. */
      const { ids, P, Q, pre, post } = sidesOf(e, C);
      const parts: Record<string, Rec | null> = 'pre' in e ? {} : { ...C };
      const stat = { conflicts: 0 };
      for (const id of ids) {
        const q = Q[id] || emptyChunk(id);
        /* The session in progress compared in one form, all three normalized,
           as a reload leaves it: the live one compared raw would read every
           exercise as changed since, and nothing would go back (Undo after
           Make it lighter). */
        const qd = Q['draft'],
          pd = P['draft'];
        parts[id] =
          id === 'draft'
            ? {
                draft: mergeDraft(
                  qd && qd['draft'],
                  normalize(parseJson(JSON.stringify(state))).draft,
                  pd && pd['draft'],
                  id => state.sessions.some(x => x.id === id)
                )
              }
            : mergeChunk(id, q ? baseOf(id, q) : null, C[id] || emptyChunk(id), P[id] || emptyChunk(id), false, stat);
      }
      setState(normalize(movedSince(pre, post, assemble(parts))));
    } catch (x) {
      log('undo', x);
      return 'failed';
    }
  // If the step below never saw a save of its own, its result is the state
  // before the step just undone, not what this undo is about to save.
  const below = undoStack[undoStack.length - 1];
  // A step that keeps documents found them as its own change ended (stepDocs), so it is never without them here.
  if (below && 'pre' in below && below.post == null && 'pre' in e) below.post = e.pre;
  if (read() === before) {
    setState(normalize(parseJson(was)));
    return 'unchanged';
  }
  invalidate();
  saveNow();
  return { said: e.said || '' };
}
