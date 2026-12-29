/* Finish and save (from workout.ts): the questions Finish asks first
   (sets not done, ramp-up sets, reps with no checkmark, loads or help
   missing), the session saved as the log keeps it, and the recap. */

import { act, liftedAt, toTrash } from './act';
import { unpark } from './park';
import { isCompound, noE1 } from './library';
import { withPlanSets, pwOf } from './routines';
import { rtfAt, longBreak, RIR_CALL_TOP, PACE_LO } from './formulas';
import { putById, today, iso, uid, EPS_SAME, MINUTE_S, SECOND_MS } from './util';
import { cleanCardio, keepExtra } from './normalize';
import { KNOWN_BLOCK, KNOWN_SESS, KNOWN_SET, cleanChk } from './records';
import type { Rec } from './records';
import { stripDemo } from './chunks';
import { demoRestore } from './storage';
import {
  activeRoutine,
  bwLoad,
  freeMode,
  IDX,
  invalidate,
  effU,
  effW,
  lightZero,
  machineToSave,
  oddLoad,
  rirEff,
  routineUpdates,
  sessModelMin,
  sinceBack,
  itemName,
  shownEx,
  oddReps
} from './live';
import { state, ui, showTab } from './store';
import {
  cardsOf,
  joinAdjacent,
  savedEx,
  draftCardio,
  withNew,
  lastFields,
  setLoad,
  typedMin,
  draftSession
} from './session';
import type { DraftSet, CardioEntry, SessionEx, Session, Unit } from './types';
import { setShort } from './display';
import type { Draft } from './workstate';
import { blockProgress, calDueIdx, draftPlanMin, noteAsked, setDone, settleLoad } from './worksets';
import { confirmBox, openModal, render } from './page';
import { stopTimer, wakeOff } from './timer';
import { say, undoToastHide } from './toast';
import { keyed } from './plans';
import type { RoutineUpdate } from './plans';
import { pageTo } from './frame';
import { isMain, hasReps } from './setkinds';
import { recapOf } from './recap';
import { showWorkout } from './history';

/** An unmarked set lighter than a session's first top set reads as a warm-up at Finish under this share of the top load, when neither its RIR nor the best estimate says (a convention). */
const WARM_SHARE = { compound: 0.75, isolation: 0.8 } as const;
/** A session open longer than this many minutes was left open, so it is not timed. */
const TIMED_MAX_MIN = 360;

/* ---------- Finish ---------- */

/** A set with reps and no tick (a typed 0, a missed set, among them): kept only when marked done. */
export const typedNotDone = (s: DraftSet): boolean => !s.done && hasReps(s);

/* Each set with reps and no tick is ticked in turn; one far off asks first, and once it is logged the rest are ticked
   and the session saved, with no second tap on Finish. Fix it leaves the workout open there. */
/** Marks the sets with reps and no tick done, then saves (above). */
export function markAll(shown?: Map<DraftSet, { w: number | null; u: Unit | null }>): void {
  const dd = state.draft;
  if (!dd) return;
  /* The load each row shows is read once, as Mark them done is tapped, as Done for the rest reads it: a set asked about
     and logged as typed moves the grey loads under it, and Fill in's rows with them, and the lifter saved what was on
     the screen, not what that set changed it to. */
  const seen =
    shown ??
    new Map(
      dd.ex.flatMap(b =>
        b.sets.flatMap((s, si) =>
          typedNotDone(s) ? [[s, { w: effW(b, si, dd.date) ?? null, u: effU(b, si, dd.date) }] as const] : []
        )
      )
    );
  for (const [bi, b] of dd.ex.entries())
    for (const [si, s] of b.sets.entries())
      if (typedNotDone(s)) {
        if (oddReps(b, s) || oddLoad(b, si, dd.date) || lightZero(b, si, dd.date)) {
          setDone(bi, si, true, false, () => markAll(seen));
          if (!s.done) return;
        } else
          act(
            () => {
              const x = seen.get(s);
              if (x && x.w != null) setLoad(s, x.w, x.u, s.ap === null ? 'me' : 'app');
              else settleLoad(b, si, dd.date);
              noteAsked(dd, b, si);
              s.done = true;
            },
            { inProgress: true }
          );
      }
  saveAfterRamps();
}

/** Asks about done sets that look like ramp-ups (finish says which); true when it asked. */
function askRamps(d: Draft): boolean {
  const ramps: { bi: number; x: DraftSet; name: string; txt: string }[] = [];
  for (const b of d.ex) {
    const e = shownEx(b);
    const wk = b.sets.filter(x => x.done && isMain(x) && +(x.r ?? 0) > 0);
    if (wk.length < 2) continue;
    const L = (x: DraftSet): number => bwLoad(e, d.date) + (+(x.w ?? 0) || 0);
    const top = Math.max(...wk.map(L));
    if (!(top > 0)) continue;
    const firstTop = b.sets.findIndex(x => x.done && isMain(x) && +(x.r ?? 0) > 0 && Math.abs(L(x) - top) < EPS_SAME);
    const bi = d.ex.indexOf(b);
    const st = IDX().exStats[b.exId];
    /* The lift's strength as its targets read it: after a long break it starts fresh, so its best from before
       is no measure of how easy today's lighter sets were; with sessions since, their best is (sinceBack). */
    const back = sinceBack(b.exId);
    const est = st && longBreak(st.last, d.date) ? undefined : back ? back.est?.v : st ? st.bestAll : undefined;
    const thr = isCompound(e) ? WARM_SHARE.compound : WARM_SHARE.isolation;
    const easy = (x: DraftSet): boolean => {
      if (!(L(x) < top - EPS_SAME)) return false;
      const q = rirEff(x, e, d);
      if (q != null) return q >= RIR_CALL_TOP;
      if (est && !noE1(e)) {
        const rtf = rtfAt(est, L(x));
        if (rtf != null) return rtf - +(x.r ?? 0) >= RIR_CALL_TOP;
      }
      return L(x) < top * thr;
    };
    /* One done at the load the app asked, or the one whose reps made it raise the next, is a working set. Each set keeps
       what it was asked (sg): a load that is not the suggestion's was the app's move, up from the set done before it. */
    const kg = (x: DraftSet): number => +(x.w ?? 0) || 0;
    const askedFor = (x: DraftSet): boolean => x.sg?.[0] != null && Math.abs(kg(x) - x.sg[0]) < EPS_SAME;
    const appSet = (x: DraftSet): boolean => {
      if (askedFor(x) || (b.sw != null && Math.abs(kg(x) - b.sw) < EPS_SAME)) return true;
      const y = wk[wk.indexOf(x) + 1];
      return !!y && askedFor(y) && (b.sw == null || Math.abs(kg(y) - b.sw) > EPS_SAME) && kg(y) > kg(x) + EPS_SAME;
    };
    b.sets.forEach((x, si) => {
      if (
        si < firstTop &&
        x.done &&
        !x.warm &&
        !x.drop &&
        +(x.r ?? 0) > 0 &&
        (e.bw || +(x.w ?? 0) > 0) &&
        !appSet(x) &&
        easy(x)
      )
        ramps.push({ bi, x, name: e.name, txt: setShort(e, { w: +(x.w ?? 0) || 0, r: x.r, u: x.u }) });
    });
  }
  if (ramps.length) {
    const done = (): void => {
      const dd = state.draft;
      if (!dd) return;
      act(
        () => {
          dd._rampAsked = true;
        },
        { inProgress: true }
      );
      saveAfterRamps();
    };
    confirmBox(
      'These look like warm-up sets.',
      `${[...new Set(ramps.map(r => r.bi))]
        .map(bi => {
          const rs = ramps.filter(r => r.bi === bi);
          return `${rs[0].name}: ${rs.map(r => r.txt).join(', ')}`;
        })
        .join(
          '; '
        )}. Lighter and easy, before your top set. Mark ${ramps.length > 1 ? 'them' : 'it'} as warm-up${ramps.length > 1 ? 's' : ''}?`,
      `Mark as Warm-Up${ramps.length > 1 ? 's' : ''}`,
      () => {
        const dd = state.draft;
        if (!dd) return;
        act(
          () => {
            for (const { x } of ramps)
              if (dd.ex.some(b => b.sets.includes(x))) {
                x.warm = true;
                x.drop = false;
              }
          },
          { inProgress: true }
        );
        done();
      },
      false,
      { label: 'Keep as Working Sets', fn: done }
    );
    return true;
  }
  return false;
}

/* Ramp-up sets are asked about last, once the sets to save are settled (one just marked done among them), and then the
   session is saved. */
/** Asks about ramp-up sets once, then saves. */
export function saveAfterRamps(): void {
  const d = state.draft;
  if (!d) return;
  if (!d._rampAsked && askRamps(d)) return;
  finishNow();
}

/* "Complete Workout" saves at once when there is nothing left to say: every set done, each with its weight. Else its
   sheet (finishsheet.ts) lists what is done, filled in and left, one place to settle all of it (V, 2026-12-25), and
   ramp-up sets are asked about last. A past workout or an edit was done before it was typed in: sets left untouched
   there are no question, unless nothing at all is marked. Ramp-up sets logged as work
   count as hard sets and inflate weekly volume: a done working set before
   the first set at the exercise's top load is a likely warm-up when it was
   easy (logged at 5+ RIR, or with no RIR 5+ reps short of what the best
   estimate says that load allows; with neither, under 75% of the top load on
   a compound lift or 80% on isolation work), never one logged at 4 RIR or
   less (hard pyramid sets stay working sets), never a weighted set with no
   load, and never a set at the
   load the app suggested or one the app itself raised the load after.
   Asked once per workout; either answer moves on. Only sets marked done are saved. */
/** Whether the workout has something to settle before it is saved: sets filled in and not marked, done with no weight or help, or, in one being done, left. */
function toSettle(d: Draft): boolean {
  const sets = d.ex.flatMap(b => b.sets.map(s => ({ s, ex: shownEx(b) })));
  const lacks = ({ s, ex }: (typeof sets)[number]): boolean =>
    !!s.done && !s.warm && (ex.assist ? s.w == null : !ex.bw && Number(s.r) > 0 && !(Number(s.w) > 0));
  if (sets.some(x => typedNotDone(x.s) || lacks(x))) return true;
  const work = sets.filter(x => !x.s.warm);
  if (!sets.some(x => x.s.done)) return !!work.length && !draftCardio(d).length;
  return !d.past && !d.editingId && work.some(x => !x.s.done);
}
/** What the button that saves the workout is called, and the sheet it opens. */
export const finishName = (d: Draft): string =>
  d.editingId ? 'Save Changes' : d.past ? 'Save Workout' : 'Complete Workout';
/** "Complete Workout": saved, or its sheet first (above). */
export function finish(): void {
  const d = state.draft;
  if (!d) return;
  if (toSettle(d)) openModal({ kind: 'finish' });
  else saveAfterRamps();
}

/** The lifts of the workout as they are saved: the sets done, each lift with its plan's sets, machine and place. */
const liftsSaved = (d: Draft): ReturnType<typeof savedEx>[] =>
  lastFields(
    withNew(
      withPlanSets(joinAdjacent(d.ex.map(savedEx).filter(b => b.sets.length)), d, state.routines, {
        routineId: activeRoutine().id,
        freestyle: freeMode()
      }),
      d,
      machineToSave
    )
  );

/* A workout discarded, or replaced by another started or edited. Its sets done go to Recently Deleted as the workout they
   were, and its cardio as its entries, so no tap on Discard loses a set; Undo brings the workout back open, and takes
   them out of there again. An edit's changes go with none of this: its saved workout stays as it was. No Undo while a
   workout set aside waits to come back in its place (`undo` false): a step taken before it would put this one back
   over it. */
/** Takes the workout in progress off the log (above). */
export function letGo(undo = true): void {
  const d = state.draft;
  if (!d) return;
  act(
    () => {
      if (!d.editingId) {
        for (const c of draftCardio(d)) toTrash('cardio', cleanCardio(c));
        const s = draftSession(d);
        const it = s && { ...s, ex: liftsSaved(d), durMin: minutesOf(d).kept };
        if (it) toTrash('session', it);
      }
      state.draft = null;
    },
    { undo: undo && !d.editingId }
  );
}

/* Nothing is marked trimmed (V's one rule): an
   exercise with fewer sets than usual, stopped early, Short on time, typed
   in afterwards or edited, is read so from the log (logindex.ts, idxShort),
   so it sets no target and still counts toward its trend. savedEx
   (session.ts) is one source with a first link keeping another device's
   workout; side by side, the same lift is saved as one exercise
   (V), apart each stays where it was done; on a day of a routine each
   lift keeps the sets its plan gave it (withPlanSets). */
/** Saves the workout: the sets done, and its cardio alone where no lift was done. */
export function finishNow(): void {
  const d = state.draft;
  if (!d) return;
  const ex = liftsSaved(d);
  const cardio = draftCardio(d).map(c => cleanCardio(c));
  if (!ex.length) {
    if (cardio.length && !d.editingId) {
      act(() => {
        putById(state.cardio, cardio);
        state.draft = null;
      });
      stopTimer();
      wakeOff();
      const back = unpark();
      ui.todayDay = null;
      pageTo(0);
      render();
      say('cardioOnlySaved');
      if (back) say('workoutBack');
      return;
    }
    say('markOneSet');
    return;
  }
  saveSession(d, ex, cardio);
}

/* Timed by the clock from when the lifting began (begunAt), or, begun on a build that keeps no begunAt, from
   when it was opened, as that build times it, to its last set ticked or entered (act.ts liftedAt); kept when it began on
   the day it is saved on (one set up the day before is moved to the day it begins, session.ts clockStart), so one that
   runs past midnight keeps its minutes, while a past workout logged later, or one moved to another date by hand, is not
   timed by it. A past workout and an edit from History take the minutes typed beside the date. */
/** A workout's minutes: `raw`, by the clock, whole, 0 when its sets went in within a minute, null when it is not timed or was left open; `kept`, those to save. */
function minutesOf(d: Draft): { raw: number | null; kept: number | null } {
  if (d.editingId || d.past) return { raw: null, kept: typedMin(d) };
  const began = beganAt(d);
  if (!d.startedAt || !began || iso(new Date(began)) !== d.date) return { raw: null, kept: null };
  const m = Math.round(((liftedAt(d.id) ?? Date.now()) - began) / (MINUTE_S * SECOND_MS)),
    raw = m >= 0 && m <= TIMED_MAX_MIN ? m : null;
  return { raw, kept: raw || null };
}
/** When a workout's lifting began, or when it was opened; 0 when neither is known. */
const beganAt = (d: Draft): number => d.begunAt || d.startedAt || 0;

/* The session saved, then the recap. Timed only when started and finished
   today in this app; an edit keeps whatever the original session measured.
   When it started: kept on an edit, else the start (or now, for a past
   workout entered later); and, new, what its routine planned a week.
   An RIR check offered and passed over waits 3 weeks, as Not now does,
   read before the session is saved, since the check counts sessions. An
   edit rebuilds the session from the screen, so fields a newer build stored
   on it, or on an exercise still in its place, are carried over (as
   normalize keeps them), each exercise matched by its lift in order. A new
   session goes in by id: the other phone's copy of this workout, kept at its
   first link, is replaced, never held twice. A real session saved
   while demo data is loaded takes the demo away, so stats never mix
   generated sessions with yours. Saving an edit of a session deleted while
   the edit was open brings it back: the save is the newer action. The recap
   is worked out before the session in progress is cleared, while its ticks
   exist: only exercises with a set done count toward targets, not one
   with fewer sets than its target's, and only the targets beaten are named,
   never a count of those not beaten (V, 2026-12-13: a target repeated is no
   failure); heavier than ever without a new
   best estimate is said once, quietly, not counted as a PR; the PR
   moment is its own gold block, each with what it beat. */

function saveSession(d: Draft, ex: ReturnType<typeof savedEx>[], cardio: CardioEntry[]): void {
  const { raw: rawMin, kept: durMin } = minutesOf(d);
  // Records carrying fields a newer build stored (keepExtra) are plain objects of their fields, as normalize builds them.
  const exR: (SessionEx & Rec)[] = ex.map(b => ({ ...b }));
  const sess: Session & Rec = {
    id: d.editingId || d.id,
    date: d.date,
    dayIdx: d.dayIdx,
    dayId: d.dayId || null,
    dayName: (d.dayName || '').trim() || 'Workout',
    routineId: d.routineId,
    ex: exR,
    notes: d.notes || '',
    durMin,
    /* Written on every session, as normalize writes it: left out, the next open added it, so every workout finished read
       as changed since it was saved, was sent to the account again, and counted as not sent with no signal. */
    demo: false,
    deload: !!d.deload,
    light: !!d.light,
    free: d.free ? true : undefined,
    chk: cleanChk(d.chk) || undefined
  };
  /* A session whose sets went in far faster than they can be lifted was
     entered after the workout, so its clock timed the typing, not the
     workout (V, 2026-11-02: 5 minutes for a whole session). It is saved
     untimed, by the bound the pace already uses to leave out such a session
     (under PACE_LO of what the time model gives its sets), and the recap says
     how to add its minutes. */
  let untimed = false;
  // All its sets ticked or entered within a minute (the clock ends at the last one) is the same: entered after.
  if (rawMin != null) {
    const model = sessModelMin(sess);
    if (model >= 1 && rawMin < PACE_LO * model) {
      sess.durMin = null;
      untimed = true;
    }
  }
  // The workout's pictures go last, after the start time and the plan's week Finish adds below, as normalize writes them.
  const sessPics = d.pics && d.pics.length ? [...d.pics] : undefined;
  let upd: RoutineUpdate | null = null,
    demoGone = false,
    beaten: string[] = [],
    pmDraft = 0;
  const editing = !!d.editingId;
  act(() => {
    const was = d.editingId ? state.sessions.find(x => x.id === d.editingId) : null;
    const t0 = was ? was.t : beganAt(d) || Date.now();
    if (t0) sess.t = t0;
    const pw = d.editingId || d.free ? undefined : pwOf(state.routines, d.routineId);
    if (pw) sess.pw = pw;
    if (sessPics) sess.pics = sessPics;
    // The day's second workout, last, as normalize writes it.
    if (d.part === 2) sess.part = 2;
    if (!d.editingId) putById(state.cardio, cardio);
    if (!d.editingId && calDueIdx(d) >= 0 && !d.ex.some(b => b.sets.some(x => x.cal && x.done)))
      state.settings.calSnooze = today();
    // Each lift added and each pairing gets its id here, once: the recap's choices then make the same day whichever are kept.
    const read = d.editingId ? null : routineUpdates(d);
    upd = read && keyed(read, uid);
    if (d.editingId) {
      const i = state.sessions.findIndex(s => s.id === d.editingId);
      if (i >= 0) {
        const o = state.sessions[i];
        sess.demo = !!o.demo;
        // Its pictures are the edit's to keep or take off, so they are not carried from the copy saved before.
        keepExtra(o, sess, KNOWN_SESS);
        const used = new Set<object>();
        exR.forEach(b => {
          const ob = o.ex.find(x => x.exId === b.exId && !used.has(x));
          if (ob) {
            used.add(ob);
            // Its own new-machine mark is the edit's to keep or take off, so it is not carried from the copy saved before.
            keepExtra(ob, b, KNOWN_BLOCK);
            // And each of its sets, by its row's id, so an edit here loses nothing another phone's build knows.
            const sets = new Map(ob.sets.flatMap(x => (x.rid ? [[x.rid, x] as const] : [])));
            for (const x of b.sets) keepExtra(sets.get(x.rid ?? ''), x, KNOWN_SET);
          }
        });
        state.sessions[i] = sess;
      } else state.sessions.push(sess);
    } else putById(state.sessions, [sess]);
    demoGone =
      !d.editingId &&
      (state.sessions.some(x => x.demo) || state.bodyweights.some(x => x.demo) || state.measurements.some(x => x.demo));
    if (demoGone) {
      stripDemo(state);
      demoRestore();
      invalidate();
    }
    state.trash = state.trash.filter(t => !(t.kind === 'session' && t.id === sess.id));
    beaten = cardsOf(d.ex)
      .filter(c => c.some(b => blockProgress(b)?.beat))
      .map(c => itemName(c[0]));
    pmDraft = draftPlanMin(d);
    state.draft = null;
  });
  stopTimer();
  wakeOff();
  // An Undo offered during the session (a trim, a removed set) has nothing left to undo once it is saved.
  undoToastHide();
  // A workout set aside for this one comes back now, offered on Today.
  const back = unpark();
  ui.todayDay = null;
  if (editing) {
    // Back where Edit was tapped: its card in History.
    showTab('history');
    showWorkout(sess.id);
    say('sessionUpdated');
    if (back) say('workoutBack');
    return;
  }
  pageTo(0);
  render();
  if (back) say('workoutBack');
  openModal(recapOf(d, sess, { cardio, beaten, planned: sess.free ? 0 : pmDraft, untimed, demoGone, upd }));
}
