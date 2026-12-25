/* The session in progress, set by set (from workout.ts): the loads and
   reps a row shows in grey, a set ticked and what it changes (its load
   taken, the next sets adjusted, a PR, the rest timer, the fold), a load or
   reps far off asked about first, a tick waiting for its weight, the
   exercises' order after a first tick, the minutes left, and an exercise
   added or re-read when its plan changes. Every change to the log goes
   through act; the screen is drawn again through redraw (workstate.ts). */

import { act } from './act';
import { isCompound } from './library';
import { planItemOf, move, fixSupersets, partOf, DEFAULT_PLAN } from './routines';
import { min5, rangeWords } from './format';
import { e1, lighterSets, prSameLoad, BACK_DAYS, isMissed, longBreak, seeLoads } from './formulas';
import type { ReadDay } from './setread';
import { dayOf } from './setread';
import { KM_MI, unitOnGrid } from './units';
import { addDays, today, uid, numIn, EPS, EPS_SAME, WEEK_DAYS, r3 } from './util';
import { loadWords } from './loads';
import { BAND_WORDS, prAdd, prOfSet, prSoFar } from './prs';
import type { PrMade } from './prs';
import {
  activeRoutine,
  appU,
  bwRefLoad,
  calStats,
  dayMinutes,
  daysOff,
  EX,
  fmtWOf,
  fromDOf,
  IDX,
  invalidate,
  liftRead,
  liftU,
  effU,
  effW,
  greyU,
  greyW,
  lightZero,
  loadLabel,
  liftOf,
  loadOf,
  nextSets,
  noBody,
  oddLoad,
  prFrame,
  prLoad,
  rirEff,
  rirEst,
  sessLeftMin,
  stepLoad,
  suggest,
  suggestCore,
  trimPlan,
  typedLabel,
  listLabel,
  itemName
} from './live';
import { sessionShown, state, ui } from './store';
import {
  lastDup,
  effTarget,
  newRow,
  newSetAt,
  rowForNew,
  blockDone,
  madeLoad,
  nextSet,
  notWarm,
  setLoad
} from './session';
import { LOAD_MAX, LOAD_MIN } from './normalize';
import type { BlkRef } from './session';
import type { DraftBlock, DraftSet, Routine, PlanItem, Session, Target, Unit } from './types';
import type { ExPoint, ExerciseLike } from './model';
import { unitAt } from './model';
import { easesBack, fmtE, setShort, rirShow, wasE } from './display';
import { drawing } from './view';
import {
  W,
  adjSrc,
  blkIdx,
  blkIsOpen,
  blkIsShut,
  blkRef,
  keepOpen,
  mixSeen,
  heldAt,
  ordBack,
  orderQ,
  redraw,
  FOLD_MS,
  unloaded
} from './workstate';
import type { Draft } from './workstate';

/** A remainder of plates this light, per unit of the gym's plates, is conversion dust when the app shows the other unit: not said. */
/** The calibration set is offered once CAL_OFFER.sessions sessions have rated sets, and again CAL_OFFER.weeks weeks after the last (or after Later). */
export const CAL_OFFER = { sessions: 3, weeks: 3 } as const;
/** Reps past ODD_REPS, and more than ODD_REPS_TIMES the top of the range and anything logged on the lift, are asked about first: a slipped digit (a convention). */
export const ODD_REPS = 30,
  ODD_REPS_TIMES = 2;
/** The pattern the phone buzzes to a PR, where it can. */
const PR_BUZZ = [30, 50, 30];
/** The effort strip, or the set to do next, is scrolled into view when its bottom is within BAR_ROOM_PX.edge of the bars along the bottom, leaving BAR_ROOM_PX.gap. */
const BAR_ROOM_PX = { edge: 8, gap: 16 } as const;
/** A load under MIX_RANGE[0] or over MIX_RANGE[1] of last time's is asked about once: a per-dumbbell or per-side mix-up (a convention). */
const MIX_RANGE = [0.6, 1.4] as const;
/** A ticked exercise moves up this many milliseconds after the tick, and tries again after ORDER_MS.again while something is being typed or open. */
const ORDER_MS = { soon: 900, again: 1500 } as const;
import { LIMITS, sessCmp } from './records';
import { readSets } from './importing';
import type { TypedSet } from './importing';
import { say, sayWith, toastTakeBack } from './toast';
import { confirmBox, rerenderKeepScroll } from './page';
import { bottomBarsTop, restSays, startTimer, timer } from './timer';
import { copyName, unname } from './machines';
import { frameTop, pageBy, pageMost, pageTo, pageY } from './frame';
import { wordsOf } from './messages';
import type { MsgVals } from './messages';

/* ---------- rows and blocks ---------- */

/* Loads. Filled-in loads made every row look already decided, and a
   row the lifter had not touched could not be told from one they had. So by
   default a working set's load stays empty and shows, in grey, the load of
   the working set above it (typed, or taken when that set was ticked), else
   the app's suggestion. Ticking the set, auto-mark and quick entry take the
   grey load; typing replaces it and is never overwritten. Settings > Logging
   > "Fill In Suggested Loads" (settings.loadFill 'fill') puts them in the
   rows as before. Warm-up and drop rows get their loads when added. */
/** Whether suggested loads are filled into the rows (a setting), rather than shown in grey. */
export const fillLoads = (): boolean => state.settings.loadFill === 'fill';

/** Whether the next sets move after a set clearly off its plan (on unless turned off in Settings). */
export function adjOn(): boolean {
  return state.settings.autoAdj !== false;
}

/** Whether a row's load is one the app put there (filled in, carried down, a warm-up's or a drop set's), not the lifter's: any other load is theirs, whatever its number. */
export const appMade = (x: DraftSet): boolean => x.w != null && x.w === x.ap;

/* A row that holds nothing of the lifter's: not ticked, no reps, no RIR, and
   a load that is empty or only the app's (the suggestion, or carried down).
   Everything that removes or rebuilds rows (− Set, Short on time, a swap)
   takes only these, so typed work is never dropped as a side effect. */
/** Whether a row holds nothing of the lifter's. */
export function rowBlank(x: DraftSet): boolean {
  return !x.done && x.r == null && x.rir == null && (x.w == null || appMade(x));
}

/** Short on time's trim of the session in progress to so many minutes, taking only blank rows (pick.ts, trimPlanIn). */
export function shortPlan(d: { ex: DraftBlock[] }, mins: number): ReturnType<typeof trimPlan> {
  return trimPlan(
    d,
    mins,
    d.ex.map(b => b.sets.map(x => rowBlank(x)))
  );
}

/* Last time's reps for row si. lastR lists last session's working sets in
   order (no warm-ups, no drop sets), so a row's number is found by counting
   the working rows above it. Indexing by row put a warm-up added at the top
   on last time's first set, and shifted every set below it by one. A later
   block of the same lift: last time's reps are one merged list and the
   split is not recorded, so none is offered; the grey reps fall back to the
   set above or the bottom of the range, as the Last column shows dashes. */
/** Last time's reps for working row si of a block, or null. */
export function lastRFor(b: DraftBlock, si: number): number | null {
  const s = b.sets[si];
  if (!s || s.warm || s.drop || !Array.isArray(b.lastR)) return null;
  const d = state.draft;
  const bi = d && d.ex ? d.ex.indexOf(b) : -1;
  if (d && bi > 0 && lastDup(d, bi)) return null;
  let k = 0;
  for (let i = 0; i < si; i++) {
    const x = b.sets[i];
    if (!x.warm && !x.drop) k++;
  }
  const v = b.lastR[k];
  return v != null && v > 0 ? v : null;
}

/* The grey number in an empty reps field, which the checkmark, auto-mark and
   the keyboard's Done take as the set's reps: last time's reps for that set;
   with none (a new or just-swapped exercise, or more sets than last time),
   the reps of the working set above it in this session; else the bottom of
   the planned range. Warm-ups and drop sets have their own (warmDropR). When the target is a
   new load (up a step, down after missing the range, or a range change),
   last time's reps were at the old load, so a tick without typing would log
   reps never done there. Then the grey number is the set above, else
   the target's minimum. Under an adjusted set: reps done since at the
   new load, else what the estimate expects there. Reps typed and not yet
   ticked that the app would ask about (oddReps) stay in their own row, as a
   load far off does (greyWIn), until fixed or logged as typed. */
/** The grey reps of row si, or null. */
export function greyR(b: DraftBlock | null | undefined, si: number): number | null {
  const s = b && b.sets[si];
  if (!b || !s) return null;
  if (s.warm || s.drop) return warmDropR(b, si);
  if (b.adj && si > b.adj.at) {
    for (let i = si - 1; i > b.adj.at; i--) {
      const x = b.sets[i];
      if (!x.warm && !x.drop && +(x.r ?? 0) > 0 && (x.done || !oddReps(b, x))) return +(x.r ?? 0);
    }
    return b.adj.r;
  }
  const loadT = !!(b.tgt && b.tgt.kind === 'load');
  const lr = loadT ? null : lastRFor(b, si);
  if (lr != null) return lr;
  for (let i = si - 1; i >= 0; i--) {
    const x = b.sets[i];
    if (!x.warm && !x.drop && +(x.r ?? 0) > 0 && (x.done || !oddReps(b, x))) return +(x.r ?? 0);
  }
  const m = +(loadT && b.tgt && +(b.tgt.repMin ?? 0) > 0 ? (b.tgt.repMin ?? 0) : b.plan.repMin);
  return m > 0 ? m : null;
}

/* The grey reps of a warm-up or a drop set (V's decision 3 of 2026-10-27;
   with none, their checkmark would ask for reps): what that row did last time, the warm-up or drop in the same place
   among the lift's warm-ups or drops in the last session that did it. With
   none, a drop takes the set before it (its reps, else its grey reps), and a
   warm-up the top of the range. A lift done twice in this session has no
   last time of its own, as its working rows have none (lastDup). */
function warmDropR(b: DraftBlock, si: number): number | null {
  const s = b.sets[si];
  if (!s) return null;
  const warm = !!s.warm;
  const same = (x: { warm?: boolean | undefined; drop?: boolean | undefined }) =>
    warm ? !!x.warm : !x.warm && !!x.drop;
  let k = 0;
  for (let i = 0; i < si; i++) {
    const x = b.sets[i];
    if (x && same(x)) k++;
  }
  const d = state.draft;
  const bi = d ? d.ex.indexOf(b) : -1;
  const lr = d && !(bi > 0 && lastDup(d, bi)) ? lastRowR(b.exId, d, same, k) : null;
  if (lr != null) return lr;
  if (!warm) {
    const x = si > 0 ? b.sets[si - 1] : undefined;
    if (!x) return null;
    return +(x.r ?? 0) > 0 ? +(x.r ?? 0) : greyR(b, si - 1);
  }
  const top = +b.plan.repMax;
  return top > 0 ? top : null;
}

/* The reps of row k among the rows `same` picks, in the last session before
   this one that did the lift (its blocks of the lift in order), or null. */
function lastRowR(
  exId: string,
  d: Draft,
  same: (x: { warm?: boolean | undefined; drop?: boolean | undefined }) => boolean,
  k: number
): number | null {
  let last: Session | null = null;
  for (const x of state.sessions)
    if (x.id !== d.id && x.date <= d.date && x.ex.some(e => e.exId === exId) && (!last || sessCmp(last, x) < 0))
      last = x;
  if (!last) return null;
  const rows = last.ex.filter(e => e.exId === exId).flatMap(e => e.sets.filter(same));
  const r = rows[k] ? +(rows[k].r ?? 0) : 0;
  return r > 0 ? r : null;
}

/* Anything the lifter put into a session: a ticked set, typed reps or a
   typed load, an RIR, cardio minutes, a note on an exercise, or session notes
   other than the text the app wrote itself. The grey numbers and prefilled
   loads are the app's. A typed load counts too: with grey loads, a load
   in the row is the lifter's. */
/** Whether the lifter has put anything into a session in progress. */
export function draftEntered(d: Draft | null | undefined): boolean {
  if (!d) return false;
  if (
    d.ex.some(
      b =>
        (b.note && b.note.trim()) ||
        (b.pics && b.pics.length) ||
        b.sets.some(x => x.done || +(x.r ?? 0) > 0 || !rowBlank(x))
    )
  )
    return true;
  // A picture added is something entered too: Discard asks first.
  if ((d.pics && d.pics.length) || (d.cardio || []).some(c => (c.min || 0) > 0)) return true;
  const n = (d.notes || '').trim();
  if (!n) return false;
  return typeof d.note0 === 'string' ? n !== d.note0.trim() : true;
}

/* ---------- PRs as a set is logged ---------- */

/* The PR a set makes as it is logged: the PR list's own rule (prs.ts prOfSet),
   the set judged against the lift's sessions before it and this session's
   sets before it. Only sets logged up to the session's date count,
   so a past session entered late is judged against what came before it, at
   its load as the list judges it (prSameLoad: changing units or gyms is
   not a PR); since a New machine or gym, against the sessions there. Said
   only when the list counts it (big: stronger than ever by the rep PR score; any kind on a lift with no estimate, timed, or with no load known),
   one label, the biggest news first: more weight than any earlier working
   set, a new best estimate (in its band of reps to failure, or past
   every earlier estimate as its band's first), more reps at a load
   (90% or more of the strongest set before it). A blank effort is read
   as every estimate reads it (rirEst). */
/* The set judged, with its lift, after the session's working sets before it (none for a set judged alone): what livePR
   and rowPR name and prBeat words, by the list's own rule (prs.ts prOfSet). */
function liveMade(
  exId: string,
  s: DraftSet | null | undefined,
  at: ReadDay,
  before: readonly DraftSet[] = []
): { ex: ExerciseLike; pr: PrMade | null } | null {
  if (!s || s.warm || s.drop || !(+(s.r ?? 0) > 0)) return null;
  const date = dayOf(at);
  const f = prFrame(exId, s, date);
  if (!f) return null;
  const { ex, exps } = f;
  const h = prSoFar();
  // As the list reads them: a block of drop sets alone feeds no PR.
  for (const x of exps) if (!x.dropOnly) prAdd(h, x);
  // A set as the index reads a logged one: its load, its PR load, its reps, its load as typed and its effort.
  const point = (x: DraftSet): ExPoint => {
    const own = prLoad(ex, x, date);
    return {
      load: ex.bw ? own : loadOf(ex, x, date),
      pl: own,
      r: +(x.r ?? 0),
      w: Number(x.w) || 0,
      rir: rirEff(x, ex, at),
      rq: rirEst(x, ex, at),
      u: x.u ?? null
    };
  };
  return { ex, pr: prOfSet(ex, h, before.map(point), point(s), noBody(ex)) };
}

/** How a PR is named on its row and in its message: Weight PR, Best (a best estimate), or a Rep PR (Time PR on a timed hold). */
const prWord = (ex: ExerciseLike, pr: PrMade): string =>
  pr.type === 'Weight PR' ? 'Weight PR' : pr.type === 'e1RM' ? 'Best' : ex.timed ? 'Time PR' : 'Rep PR';

/** The PR a set being logged makes against the log up to its day, judged alone, or null; read as a row of the workout given, or as a set saved on the date given. */
export function livePR(
  exId: string,
  s: DraftSet | null | undefined,
  at: ReadDay,
  before: readonly DraftSet[] = []
): string | null {
  const m = liveMade(exId, s, at, before);
  return m && m.pr ? prWord(m.ex, m.pr) : null;
}

/* The PR row si of a block shows and says: the set judged after this session's working sets before it, the lift's
   earlier cards in the workout included, by the list's rule (prOfSet), so the row, its message and the PR the list
   counts once saved are one judgement. Read every draw, not only when a set is ticked (a redraw judging the set alone
   marked 100 x 9 a PR again after 100 x 10). */
/** The PR row si of a block shows, or null. */
export function rowPR(b: DraftBlock, si: number, at: ReadDay): string | null {
  const s = b.sets[si];
  if (!s || !s.done) return null;
  const m = liveMade(b.exId, s, at, earlierSets(b, si));
  return m && m.pr ? prWord(m.ex, m.pr) : null;
}

/** The working sets ticked before row si of a block, with reps, its lift's earlier cards in the workout included (the
    session reads them as one, prs.ts): this session's sets a PR said at row si comes after. */
const earlierSets = (b: DraftBlock, si: number): DraftSet[] => {
  const ex = state.draft ? state.draft.ex : [];
  const at = ex.indexOf(b);
  const cards = at > 0 ? ex.slice(0, at).filter(x => x.exId === b.exId && !!x.light === !!b.light) : [];
  return [...cards.flatMap(x => x.sets), ...b.sets.slice(0, si)].filter(
    x => x.done && !x.warm && !x.drop && +(x.r ?? 0) > 0
  );
};

/* What a live PR beat, as a short tail for the toast: the old best estimate
   in the set's band, or the most reps done at this load or heavier, judged as
   livePR judges it and shown as logged, as the PR list shows it. The
   estimate a set beats is the best from sets of a similar number of reps
   (its band), so the toast names the band: "new best estimate 279"
   read as wrong beside an overall best of 301 from heavier sets. The overall
   best before the set is named, so "was" never names a band's best that
   reads as lower than the bests board. */
/** The tail of a PR toast: what the set beat. */
export function prBeat(exId: string, s: DraftSet, at: ReadDay, pr: string, before: readonly DraftSet[] = []): string {
  // The words come from the same judgement the label does, so a toast never names a number the list does not.
  const m = liveMade(exId, s, at, before);
  const j = m && m.pr;
  if (!m || !j) return '';
  const { ex } = m;
  const bandW = (j.type !== 'Rep PR' && j.bb != null && BAND_WORDS[j.bb]) || '';
  if (pr === 'Best' && (j.type === 'e1RM' || j.type === 'Weight PR')) {
    if (j.value == null) return '';
    if (!isCompound(ex)) return ` (your best for ${bandW})`;
    const all = j.prevAll;
    return all == null || j.value > all + EPS_SAME
      ? ` (estimated 1RM ${fmtE(ex, j.value)} ${liftU(ex)}${wasE(ex, j.value, all) ? `; was ${wasE(ex, j.value, all)}` : ''})`
      : ` (your best for ${bandW}, ${fmtE(ex, j.value)} ${liftU(ex)})`;
  }
  if (pr === 'Weight PR' && j.type === 'Weight PR') {
    const was = ex.assist ? `less help than ever` : `heaviest before ${listLabel(ex, j.prevW, j.prevU, !ex.bw)}`;
    return ` (${was}${isCompound(ex) && j.value != null ? `; best estimate for ${bandW} now ${fmtE(ex, j.value)}` : ''})`;
  }
  if (j.type === 'Rep PR') return j.prevR ? ` (was ${j.prevR} ${ex.timed ? 's' : 'reps'})` : ' (heaviest yet)';
  return '';
}

/* ---------- loads as shown ---------- */

/* An assisted lift keeps its sets as bodyweight minus the help, below 0, so
   every estimate, target and record works unchanged; the field shows and
   takes the help as a plain number, since phone number pads have no minus. */
/** A load as its field shows it: the help on an assisted lift, blank for none. */
export const loadIn = (ex: ExerciseLike | null | undefined, w: number | null | undefined): string =>
  w == null ? '' : fmtWOf(ex, ex && ex.assist ? -w : w);
/** A load a lifter gave, in kilograms, as a set keeps it: the help below 0 on an assisted lift, a load never under 0 on
    any other, within the bounds a save keeps. Everything that takes a set's load from the lifter goes through it. */
export function loadOut(ex: { assist?: boolean | undefined }, given: number | null): number | null {
  if (given == null) return null;
  const w = ex.assist ? -Math.min(Math.abs(given), -LOAD_MIN) : Math.min(Math.max(given, 0), LOAD_MAX);
  return w === 0 ? 0 : w;
}

/** Seconds a timed hold's minus and plus step by: one second is too fine a step to tap toward a 30 to 60 s hold. */
const STEP_SECONDS = 5;

/** Where minus (`dir` -1) or plus (1) takes row si's load: the lift's next load that way from what the row holds or
    shows in grey, on the workout's date; null where there is none (the lightest, or the heaviest the lift has). The
    one place the step strip's buttons, what they say and what a tap does, read it. */
export function stepTo(b: DraftBlock, si: number, dir: 1 | -1, date: string): number | null {
  return stepLoad(EX(b.exId), b.plan, effW(b, si, date) ?? 0, dir);
}

/* ---------- progress, time, the calibration set ---------- */

/* What the app did with a block's loads in this session is read from the rows, never from what is pending: each set keeps
   the load it was asked for as it was ticked (sg), and a set still to come shows its load. The adjustment (adj) only says
   why the sets to come moved: it goes once the set it came from is rated after the last one, and stays when the lifter
   types another load over it. */
/** The load the next set to come is at, typed or gray, or null with none left. */
export function loadAhead(b: DraftBlock): number | null {
  const i = nextSet(b, x => !x.warm && !x.drop && !x.done);
  return i < 0 ? null : effW(b, i, state.draft?.date ?? today());
}
/** Whether the app raised a block's sets above its target's load: a set was asked for more and done at more, or the next
    one is asked for more and still at more. Every rep at the target's load or heavier then counts toward the target. */
export function raisedByApp(b: DraftBlock): boolean {
  if (!b.tgt) return false;
  const tw = Number(b.tgt.w);
  const over = (w: number | null | undefined): boolean => w != null && w > tw + EPS_SAME;
  if (b.sets.some(x => x.done && !x.warm && !x.drop && over(x.sg?.[0]) && over(x.w))) return true;
  return !!b.adj && b.adj.up && over(b.adj.w) && over(loadAhead(b));
}

/* The reps a list of sets puts toward a reps target, the one count: today's score reads the sets done with it, and the
   mark of the rep still missing (extraRepAt) reads every row as it would be logged.
   Every set done at one load heavier than the target's counts, since a heavier set is at least as hard as the same reps
   at the target's load, and the next target is then read at that load (else leg press 1,000 x 15, 15, 14 against 990 for
   37+ reads "Nothing logged at 990 yet", since the estimate the heavier sets are judged by stops at 12 reps to
   failure). With loads the lifter mixed (1,000 x 13, then 990 x 12 twice) the next target reads only the sets at the
   target's load, so this does too, and a heavier set is judged by its estimate (counting it would say Beaten while the
   next target repeated).
   Once the app itself has raised the sets (raisedByApp), every rep at the target's load or heavier counts, those past
   the top of the range too: the set that went past it is what raised them, and taking the app's own advice never makes
   a target harder to reach (V, 2026-12-23).
   Only the first n sets count, n being last time's set count, and reps past the top count as the top, as the target
   counted them (not for a target set past the range on purpose). */
/** What a list of sets puts toward a reps target: the reps, and whether any was at a heavier load; null when none of them counts. */
function repsToward(
  b: DraftBlock,
  t: Target,
  sets: readonly Pick<DraftSet, 'w' | 'r'>[]
): { n: number; heavier: boolean } | null {
  const tw = t.w ?? 0,
    loadOf = (x: Pick<DraftSet, 'w'>): number => +(x.w ?? 0) || 0;
  const did = sets.filter(x => +(x.r ?? 0) > 0);
  const raised = raisedByApp(b),
    w0 = did[0] ? loadOf(did[0]) : 0;
  const oneUp = w0 > tw + EPS_SAME && did.every(x => Math.abs(loadOf(x) - w0) < EPS_SAME);
  const at = did.filter(x => (raised || oneUp ? loadOf(x) > tw - EPS_SAME : Math.abs(loadOf(x) - tw) < EPS_SAME));
  if (!at.length) return null;
  const tn = t.n ?? 0,
    cnt = tn > 0 ? at.slice(0, tn) : at,
    hi = +b.plan.repMax;
  const cap = !raised && hi > 0 && (t.total ?? 0) < hi * (tn > 0 ? tn : cnt.length) ? hi : Infinity;
  return {
    n: cnt.reduce((a, x) => a + Math.min(+(x.r ?? 0), cap), 0),
    heavier: cnt.some(x => loadOf(x) > tw + EPS_SAME)
  };
}

/** How much one tap on plus adds to a set's reps, or to a hold's seconds. */
export const repStep = (ex: { timed?: boolean | undefined }): number => (ex.timed ? STEP_SECONDS : 1);

/* The rep a target asks past last time's (V, 2026-12-23). The gray reps are last time's, which is what the checkmark
   saves, so they add up to one short of the target and nothing said where the other rep goes. It is marked beside the
   gray number of the set with the fewest reps, the last of them on a tie, and is saved only by plus or by typing: in the
   gray number itself, a lifter who checks sets without looking would log a rep never done each week, until the load
   went up on them. Only while one tap there reaches the target, so a set gone better takes it away and a set gone worse
   does not ask for its reps back; never on a set at the top of the range. */
/** The row where one more rep (or a hold's step) reaches the block's target, or -1 with none to mark. */
export function extraRepAt(d: Pick<Draft, 'date' | 'editingId' | 'past'>, b: DraftBlock): number {
  const t = b.tgt;
  // Trimmed to fewer sets than the target counts, nothing is beaten (blockProgress), so nothing is asked past them.
  if (!t || t.kind !== 'reps' || d.editingId || d.past || effTarget(b) !== t) return -1;
  const step = repStep(EX(b.exId)),
    hi = +b.plan.repMax,
    total = t.total ?? 0;
  const rows = b.sets.flatMap((x, i) =>
    x.warm || x.drop ? [] : [{ i, open: !x.done && x.r == null, w: effW(b, i, d.date), r: x.r ?? greyR(b, i) }]
  );
  const reaches = (at: number): boolean =>
    (repsToward(
      b,
      t,
      rows.map(x => (x.i === at ? { w: x.w, r: +(x.r ?? 0) + step } : x))
    )?.n ?? 0) > total;
  if (reaches(-1)) return -1;
  let best: { i: number; r: number } | null = null;
  for (const x of rows) {
    const r = +(x.r ?? 0);
    if (x.open && r > 0 && !(hi > 0 && r >= hi) && (!best || r <= best.r) && reaches(x.i)) best = { i: x.i, r };
  }
  return best ? best.i : -1;
}

/* Live score for one block against its target. Only sets marked done, not
   warm-up, with reps, at or above the target load count. Reps are compared
   only at the target load; anything heavier is judged on estimated 1RM
   against your previous best, each set at the load it stands for, as PRs are
   judged (prSameLoad: the same load in the other unit beats nothing).
   Estimates in whole pounds, and on an isolation lift the set itself, never
   a 1RM. The reps that count are repsToward's. With
   fewer sets than last time, nothing is beaten: the one rule repeats the
   target. Drop sets are extra work after the working sets,
   never part of the target; nor a set past the plan's count. */
/** How a block stands against its target, or null when it has none. */
export function blockProgress(b: DraftBlock): { text: string; beat: boolean } | null {
  const t0 = b.tgt;
  const t = effTarget(b);
  if (!t0 || !t) return null;
  const ex = EX(b.exId);
  const bw = bwRefLoad(ex);
  const done = b.sets.filter(s => s.done && !s.warm && !s.drop && +(s.r ?? 0) > 0);
  if (!done.length) return { text: '', beat: false };
  const tw = t.w ?? 0,
    raised = raisedByApp(b);
  const heavier = done.filter(s => (+(s.w ?? 0) || 0) > tw + EPS_SAME);
  let heavyBeat = false,
    heavyTxt = '';
  if (heavier.length && t.prevBest != null && !ex.timed) {
    let best: number | null = null,
      bs: DraftSet | null = null;
    const seen = new Map<number, Unit | null>();
    for (const x of liftRead(b.exId)) seeLoads(seen, x.pts);
    for (const s of heavier) {
      // Read as a row of the workout open, as once saved; a block with none open, as of today.
      const v = e1(
        bw + prSameLoad(+(s.w ?? 0) || 0, s.u ?? null, seen),
        +(s.r ?? 0),
        rirEst(s, ex, state.draft || today())
      );
      if (v != null && (best == null || v > best)) {
        best = v;
        bs = s;
      }
    }
    if (best != null) {
      /* A best beaten by less than the rounding shows the same number as the one before, so the previous best is said only
         when it reads differently, as the recap and the PR message say it (wasE). */
      heavyBeat = best > t.prevBest + EPS_SAME;
      const iso = !isCompound(ex);
      const setW = bs ? setShort(ex, { w: +(bs.w ?? 0) || 0, r: +(bs.r ?? 0), u: bs.u }) : '';
      // "Your best yet" only of a set the PR rule names one (rowPR), as its row and message do: the target's best is the current range's alone.
      const yet = !!bs && !!rowPR(b, b.sets.indexOf(bs), state.draft || today());
      heavyTxt = iso
        ? heavyBeat
          ? `Beaten by load: ${setW}${yet ? ', your best yet' : ''}`
          : raised
            ? ''
            : `Heavier than target: ${setW}`
        : heavyBeat
          ? `Beaten by load: ${fmtE(ex, best)} ${liftU(ex)} estimated${wasE(ex, best, t.prevBest) ? `, previous best ${wasE(ex, best, t.prevBest)}` : ''}`
          : raised
            ? ''
            : `Heavier than target, ${fmtE(ex, best)} ${liftU(ex)} estimated against a best of ${fmtE(ex, t.prevBest)}`;
    }
  }
  if (t.kind === 'reps') {
    const got = repsToward(b, t, done);
    if (!got) return { text: heavyTxt || `Nothing logged at ${loadLabel(ex, tw)} yet`, beat: heavyBeat };
    const tn = t.n ?? 0,
      total = t.total ?? 0,
      n = got.n;
    // Raised by the app, the target's own line says the load its reps count at.
    const where = raised ? '' : got.heavier ? ' at that load or heavier' : ' at that load';
    const sx = ex.timed ? 's' : '',
      u = ex.timed ? 's' : ' reps';
    const fewer = t !== t0,
      base =
        fewer && n > total
          ? `${n}${u} over ${tn} set${tn === 1 ? '' : 's'}, last time ${total}${sx} over those. Fewer sets than usual: the target stays for next time`
          : n > total
            ? `Beaten: ${n}${u}${where}, last time ${total}${sx}`
            : `${n}${sx} of ${total + 1}${u} so far${where}`;
    return { text: heavyTxt ? `${base}. ${heavyTxt}` : base, beat: !fewer && (n > total || heavyBeat) };
  }
  const rows = b.sets.filter(s => !s.warm && !s.drop),
    planned = Math.min(rows.length, +b.plan.sets || rows.length);
  const rm = t.repMin ?? 0;
  const hit = rows
    .slice(0, planned)
    .filter(s => s.done && +(s.r ?? 0) > 0 && (+(s.w ?? 0) || 0) >= tw - EPS_SAME && +(s.r ?? 0) >= rm).length;
  const base = `${hit} of ${planned} sets hit ${rm}${ex.timed ? 's' : ''}+${raised ? '' : ' at that load'}`;
  return { text: heavyTxt ? `${base}. ${heavyTxt}` : base, beat: (planned > 0 && hit >= planned) || heavyBeat };
}

/* Minutes of lifting left in the session: the one count Short on time trims against (sessLeftMinIn, pick.ts). */
/** Minutes of lifting left in a session, at the lifter's pace. */
export function remainMin(d: Draft): number {
  return sessLeftMin(d);
}

/* Minutes left for the header: none once every set is done (min5 shows at least 1, so 0 left read "about 1 min left"). */
export function leftMin(d: Draft): number {
  if (!d || d.editingId || d.free || d.past) return 0;
  const m = remainMin(d);
  return m > 0 ? min5(m) : 0;
}

/* The whole session's planned minutes as it stands, with every set it has
   now: after Short on time the recap compared the time taken with the
   untrimmed routine day ("planned about 77" after trimming to 45). */
/** The session's planned minutes with the sets it has now. */
export function draftPlanMin(d: Draft | null | undefined): number {
  if (!d || !d.ex.length) return 0;
  return dayMinutes(
    {
      items: d.ex.map(b => ({
        ...b.plan,
        exId: b.exId,
        sets: b.sets.filter(x => !x.warm).length,
        rest: +b.plan.rest || 0
      }))
    },
    false
  );
}

/* The first machine, cable or Smith exercise in a session is offered a
   calibration set when none was done in the last 3 weeks, RIR is on, and
   you have rated working sets in at least 3 real sessions: it measures your
   RIR calls, so it never asks a lifter who makes none for a set to failure.
   Not now waits another 3 weeks. Not on a
   day meant to be easy: a deload, a lighter day, or two or more low
   check-in answers; nor on a lift's first session back after weeks off:
   a set to failure is the last thing it needs. */
/** The block offered a calibration set, or -1. */
export function calDueIdx(d: Draft): number {
  if (state.settings.rirMode === 'off') return -1;
  if (
    state.sessions.filter(s => !s.demo && s.ex.some(b => b.sets.some(x => x.rir != null && !x.warm))).length <
    CAL_OFFER.sessions
  )
    return -1;
  const cut = addDays(today(), -WEEK_DAYS * CAL_OFFER.weeks);
  if (state.settings.calSnooze && state.settings.calSnooze > cut) return -1;
  const c = calStats();
  if (c.lastDate && c.lastDate > cut) return -1;
  if (d.ex.some(b => b.sets.some(x => x.cal))) return -1;
  const chk = d.chk;
  if (d.deload || d.light || d.past || (chk && ['sleep', 'energy', 'joints'].filter(k => chk[k] === 1).length >= 2))
    return -1;
  return d.ex.findIndex(b => {
    const ex = EX(b.exId);
    return (
      !ex.timed &&
      ['machine', 'cable', 'smith'].includes(ex.equip) &&
      !b.inj &&
      !b.light &&
      daysOff(b.exId) <= BACK_DAYS
    );
  });
}

/* ---------- the suggestion a block holds ---------- */

/* The most recent non-empty note you left on this exercise in a saved session:
   seat height, pin, grip, which station. Shown when the exercise comes up again. */
/** The newest note left on a lift in a saved session, up to a date, or null. */
export function lastNoteOf(exId: string, before?: string | null): { date: string; text: string } | null {
  let best: { date: string; text: string } | null = null;
  for (const ss of state.sessions)
    if (!before || ss.date <= before)
      for (const b of ss.ex)
        if (b.exId === exId && b.note && b.note.trim() && (!best || ss.date > best.date))
          best = { date: ss.date, text: b.note.trim() };
  return best;
}

/* sw is the load the app suggested, kept so a later refresh can tell a row
   still on the suggestion from one the lifter typed (refreshBlock). */
/* A variation that counts with another lift is that lift in the block, named by the variation (model.ts liftOfIn): picked
   by its own id, or planned as the lift with the variation it is done as (`vr`), kept only while it still counts with it. */
/** A new block for a lift in a session, its rows and its suggestion. */
export function newBlock(
  pick: string,
  plan: DraftBlock['plan'],
  opts?: { deload?: boolean; light?: boolean; before?: string | null } | null,
  vr?: string
): DraftBlock {
  const L = vr ? (liftOf(vr).exId === pick ? { exId: pick, vr } : { exId: pick }) : liftOf(pick);
  const exId = L.exId;
  const ease = easesBack(exId, opts);
  const p = ease ? { ...plan, sets: lighterSets(plan.sets) } : { ...plan };
  const sg = suggest(exId, p, ease ? { ...opts, light: true, ease: true } : opts);
  return {
    bid: uid(),
    exId,
    // Easing back: lighter, its full count kept, so a lift added this way goes into the routine at its own sets.
    ...(ease ? { light: true, full: +plan.sets } : {}),
    plan: p,
    note: '',
    lastNote: lastNoteOf(exId, opts && opts.before),
    inj: sg.inj || null,
    hint: sg.text,
    hintAgain: sg.again || undefined,
    last: sg.last,
    prev: sg.prev || undefined,
    prevOff: sg.prevOff || undefined,
    target: sg.target,
    tgt: sg.tgt,
    easier: sg.easier || null,
    lastR: sg.lastR,
    basis: sg.basis || undefined,
    sw: sg.w == null ? null : sg.w,
    sets: Array.from({ length: +p.sets || DEFAULT_PLAN.sets }, () => {
      const row = newRow();
      madeLoad(row, fillLoads() ? (sg.w ?? null) : null);
      return row;
    }),
    ...(L.vr ? { vr: L.vr } : {})
  };
}

/* A lift is on one machine in a workout, whichever of its cards holds the mark (a machine picked, mc, or added, nw):
   a card taken out first hands its mark to the lift's cards left, so their sets stay on that machine, and the change's
   Undo, putting the card back, takes the handed marks back (takeBackMachine), so a later Undo of the pick finds them as
   it left them. */
/** Hands the machine marks of the cards in `gone` to the cards of the same lifts left in workout `d` (above); the cards given one. */
export function keepLiftMachine(d: { ex: DraftBlock[] }, gone: readonly DraftBlock[]): DraftBlock[] {
  const handed: DraftBlock[] = [];
  for (const g of gone) {
    if (!g.mc && !g.nw) continue;
    for (const b of d.ex)
      if (b.exId === g.exId && !gone.includes(b) && !b.mc && !b.nw) {
        if (g.mc) copyName(b, g);
        else b.nw = true;
        handed.push(b);
      }
  }
  return handed;
}

/** Takes off the marks keepLiftMachine handed to `cards` from workout `d`, as a removal's Undo puts the card that held them back. */
export function takeBackMachine(d: { ex: DraftBlock[] }, cards: readonly DraftBlock[]): void {
  for (const c of cards) {
    // By the card's id: an Undo or a merge in between draws the workout's cards again, as other objects.
    const b = (c.bid && d.ex.find(x => x.bid === c.bid)) || (d.ex.includes(c) ? c : null);
    if (!b) continue;
    unname(b);
    delete b.nw;
  }
}

/* Re-run the suggestion for one block, for example after its heaviest
   available load changes. Only untouched sets take the new load. A row is
   untouched when it still holds the load the app suggested (b.sw, null when
   there was none). Drafts saved before r24 have no b.sw and fall back to
   the first undone row's load. Called inside a change given to act. */
/** A block's suggestion read again, its untouched rows taking the new load. */
export function refreshBlock(b: DraftBlock): void {
  const d = state.draft;
  if (!d || !b) return;
  const sg = suggest(b.exId, b.plan, { deload: !!d.deload, light: !!d.light || !!b.light, before: d.date });
  Object.assign(b, {
    inj: sg.inj || null,
    hint: sg.text,
    hintAgain: sg.again || undefined,
    last: sg.last,
    prev: sg.prev || undefined,
    prevOff: sg.prevOff || undefined,
    target: sg.target,
    tgt: sg.tgt,
    easier: sg.easier || null,
    lastR: sg.lastR,
    basis: sg.basis || undefined,
    lastNote: lastNoteOf(b.exId, d.date),
    sw: sg.w == null ? null : sg.w
  });
  refill(b);
}

/* A workout set aside comes back to a log that may have changed while it waited: the session edited saved, a past
   workout logged, a lift's unit picked in the edit. It reads them as a workout open reads a change to a lift
   (refreshEx, the unit picked in a lift's sheet): a lift not started reads its target again, its rows not typed in
   taking the new load; one with a set done keeps what it started with, its words said again. */
/** The workout just brought back from being set aside, read again against the log as it is now; inside the change that brings it back (unpark). */
export function draftBack(): void {
  const d = state.draft;
  if (!d || d.editingId) return;
  for (const b of d.ex) {
    if (b.sets.some(x => x.done)) blockWords(b);
    else refreshBlock(b);
  }
}

/* A change to an exercise or its plan reaches the session in progress:
   an exercise not started yet re-reads its target, so a new load step, rep
   range or heaviest load shows at once instead of next session. Exercises
   with a set done keep what they started with, and typed loads are never
   touched. Called after the change to the exercise, which saved the log. */
/** The session's blocks of a lift not started yet, read again after a change to the lift. */
export function refreshEx(exId: string): void {
  const d = state.draft;
  if (!d || d.editingId) return;
  const todo = d.ex.filter(b => b.exId === exId && !b.sets.some(x => x.done));
  if (todo.length) act(() => todo.forEach(refreshBlock), { inProgress: true });
}

/** A plan item's change carried into the session in progress: the blocks of its lift not started yet take its range, effort, rest and step, when the item is the one the session's lift took its plan from (planFor's order, so a blank session's follows it too). */
export function syncDraftPlan(f: { r: Routine; di: number; it: PlanItem }): void {
  const d = state.draft;
  if (!d || !f || d.editingId) return;
  if (
    f.r !== (state.routines.find(r => r.id === d.routineId) || activeRoutine()) ||
    planItemOf(f.r, f.it.exId, d.dayId, partOf(d)) !== f.it
  )
    return;
  const it = f.it;
  const todo = d.ex.filter(b => b.exId === it.exId && !b.sets.some(x => x.done));
  if (!todo.length) return;
  act(
    () => {
      for (const b of todo) {
        b.plan.repMin = it.repMin;
        b.plan.repMax = it.repMax;
        b.plan.rir = it.rir;
        b.plan.rest = it.rest;
        b.plan.inc = it.inc;
        if (it.jump != null) b.plan.jump = it.jump;
        else delete b.plan.jump;
        refreshBlock(b);
      }
    },
    { inProgress: true }
  );
}

/* After a unit change, a session in progress says its targets and last time
   in the new unit (not "at 60 kg" beside fields in lb).
   Only the words: the loads are stored in kg and stay as they are, and a
   suggestion is re-read without the unit's rounding so it names the same
   load the rows hold. */
/** The session's targets and last time worded again in the unit just chosen. */
export function unitWords(): void {
  const d = state.draft;
  if (!d) return;
  invalidate();
  act(
    () => {
      for (const b of d.ex) blockWords(b);
    },
    { inProgress: true }
  );
}

/** One block's target and last time worded again in its unit, its loads as they are (unitWords); inside a change. */
export function blockWords(b: DraftBlock): void {
  const d = state.draft;
  if (!d || d.deload || d.light || b.light || b.inj) return;
  const sg = suggestCore(b.exId, b.plan, { before: d.date });
  if (b.sw != null && sg.w != null && Math.abs(sg.w - b.sw) > EPS_SAME) return;
  Object.assign(b, {
    hint: sg.text,
    hintAgain: sg.again || undefined,
    last: sg.last,
    prev: sg.prev || undefined,
    prevOff: sg.prevOff || undefined,
    target: sg.target,
    easier: sg.easier || null
  });
}

/* ---------- the next sets adjusted (the rule is nextSetsIn's) ---------- */

/** After a block's rows are added, removed, moved or change kind: its adjustment stays on the set it came from (or goes, when that set is gone, undone or no longer a working set), and the rows the app fills in follow. Called inside a change given to act. */
export function adjSync(b: DraftBlock | null | undefined): void {
  if (!b) return;
  const adj = b.adj;
  const src = adj && (adjSrc.get(b) || (typeof adj.rid === 'string' ? b.sets.find(x => x.rid === adj.rid) : undefined));
  if (adj && src) {
    const i = b.sets.indexOf(src);
    if (i < 0 || src.warm || src.drop || !src.done) {
      delete b.adj;
      adjSrc.delete(b);
    } else {
      adjSrc.set(b, src);
      adj.at = i;
    }
  }
  refill(b);
}

/* A workout begun on an older build doesn't say whose its loads are. Its rows still to come are read once, as the app
   starts, as that build read them: filled in, a load that is the suggestion or the adjusted one is the app's, any other the
   lifter's; marked either way, no later start reads them again. */
/** The rows of the workout in progress holding a load an older build left unmarked, and whether each is the app's; null when there are none. */
export function oldFilled(): (readonly [DraftSet, boolean])[] | null {
  if (!fillLoads() || !state.draft) return null;
  const rows = state.draft.ex.flatMap(b =>
    b.sets.flatMap(x =>
      x.w == null || x.ap !== undefined || x.done || x.warm || x.drop
        ? []
        : [[x, x.w === b.sw || (!!b.adj && Math.abs(x.w - b.adj.w) < EPS)] as const]
    )
  );
  return rows.length ? rows : null;
}

/* The one rule of a load the app fills in: a row holds what it would show in gray (greyWIn), so whatever changes that (a
   load typed, stepped or cleared, a set ticked, rated or corrected, Keep, a new suggestion) ends here. Only a load the
   app put there moves (appMade), or, with "Fill In Suggested Loads" on, a row nothing was put in; the lifter's
   never does, nor a row they emptied, which shows gray. */
/** Gives each row still to come that the app fills in the load it shows in gray now, or none with loads shown in gray. Called inside a change given to act. */
export function refill(b: DraftBlock): void {
  const date = state.draft?.date ?? today(),
    fill = fillLoads();
  b.sets.forEach((x, i) => {
    if (x.done || x.warm || x.drop || !(x.w == null ? fill && x.ap !== null : appMade(x))) return;
    if (fill) setLoad(x, greyW(b, i, date), greyU(b, i, date), 'app');
    else setLoad(x, null, null, 'app');
  });
}

/* After a set is ticked, unticked or changed: judged again. Which rows are
   still the app's is read before the old adjustment goes: with "Fill in
   suggested loads" on they hold its load, and reading them after it is
   dropped would put them back at once. Called inside a
   change given to act. */
export function assessSet(bi: number, si: number): void {
  const d = state.draft;
  const b = d && d.ex[bi];
  const s = b && b.sets[si];
  if (!d || !b || !s) return;
  // The next sets follow the last set that moved them: one above it, rated or corrected since, leaves them as they are.
  if (b.adj && b.adj.at > si) {
    refill(b);
    return;
  }
  const rest = b.sets.some((x, i) => i > si && !x.done && !x.warm && !x.drop && (x.w == null || appMade(x)));
  if (b.adj && b.adj.at === si) {
    delete b.adj;
    adjSrc.delete(b);
  }
  const off =
    !adjOn() ||
    b.adjOff ||
    !s.done ||
    s.warm ||
    s.drop ||
    !rest ||
    d.past ||
    d.editingId ||
    d.deload ||
    d.light ||
    b.light;
  if (!off) {
    const a = nextSets(b, si, lastRFor(b, si));
    if (a) {
      b.adj = a;
      adjSrc.set(b, s);
    }
  }
  refill(b);
}

/* ---------- a set done ---------- */

/** Whether reps are far past anything logged on the lift and its range (a typo: 105 for 10), asked about before they count (not 100 x 105 saved with a gold "Rep PR" and next time asked to beat 124 reps). */
export function oddReps(b: DraftBlock, s: DraftSet): boolean {
  const r = +(s.r ?? 0);
  if (!(r > ODD_REPS)) return false;
  // Logged once on this exercise in this workout, at as many reps or more, it is no longer far off (V, 2026-12-20).
  if (b.sets.some(x => x !== s && x.done && +(x.r ?? 0) >= r)) return false;
  let best = 0;
  for (const x of IDX().byEx[b.exId] || []) for (const p of x.pts) best = Math.max(best, p.r);
  return r > ODD_REPS_TIMES * Math.max(+b.plan.repMax || 0, best);
}

/* A saved set never has an empty load (the invariant; V: a barbell squat set
   with no weight must not be ticked and sit at 0 lb through the workout). A lift that takes a load has none for a row
   when nothing is typed and nothing shows in grey (a first session of the
   lift, with no suggestion yet). A bodyweight lift (its load is the added
   weight, often none), an assisted lift (the help, which Finish asks about)
   and a timed hold keep their rules. */
/** Whether row si of a lift that takes a load has no load typed and none in grey, so it cannot be ticked yet. */
function noLoadYet(b: DraftBlock, si: number, date: string): boolean {
  const s = b.sets[si];
  const ex = EX(b.exId);
  return !!s && !ex.bw && !ex.timed && s.w == null && greyW(b, si, date) == null;
}

/* What the app asked of a set, kept with it as it is ticked (391; V 2026-11-12: kept, and shown only when asked for):
   the load it asked of that row (an adjustment's for the rows under the set it came from, else the exercise's
   suggestion) and its grey reps, so a later engine can read how a lifter answers what is asked. Each tick keeps what
   was asked then. A warm-up, a drop set and a RIR check are asked nothing, a workout typed in afterwards was not done
   to what was asked, and an edit keeps what was asked when the set was first ticked; so does a checkmark taken off and
   put back on a set still at the load it was asked for. */
/** Keeps on row si what the app asked of it, as it is ticked. */
export function noteAsked(d: Pick<Draft, 'editingId' | 'past'>, b: DraftBlock, si: number): void {
  const s = b.sets[si];
  if (!s || d.editingId || d.past) return;
  if (s.sg?.[0] != null && s.w != null && Math.abs(s.w - s.sg[0]) < EPS && !(s.warm || s.drop || s.cal)) return;
  const w = s.warm || s.drop || s.cal ? null : b.adj && si > b.adj.at ? b.adj.w : (b.sw ?? null);
  const r = s.warm || s.drop || s.cal ? null : greyR(b, si);
  if (w == null && r == null) delete s.sg;
  else s.sg = [w, r];
}

/* A set being ticked takes its grey load, so a saved set never has an empty
   load that would be stored as 0. Called inside a change given to act. */
/** A row about to be ticked takes the load it shows in grey, which is still the app's (freeLoad reads that on an untick). */
export function settleLoad(b: DraftBlock | null | undefined, si: number, date: string): void {
  const s = b && b.sets[si];
  // Taken as it is shown, with the unit of the row it is carried from or the one the app made it in.
  if (s && s.w == null) setLoad(s, greyW(b, si, date), greyU(b, si, date), 'app');
}
/* A set unticked: a load the app gave that is still what the row would show goes back to the app, gray or filled in, so a
   tick by mistake leaves nothing behind. One the lifter typed stays, and so does one the set was done at that the row
   would no longer show: both are theirs. Called inside a change given to act. */
/** The load of a row just unticked, given back to the app or kept as the lifter's (above). */
export function freeLoad(b: DraftBlock, si: number, date: string): void {
  const s = b.sets[si];
  if (!s || s.w == null || s.ap === null) return;
  const g = greyW(b, si, date);
  if (g != null && Math.abs(s.w - g) < EPS) setLoad(s, null, null, 'app');
  else setLoad(s, s.w, s.u, 'me');
  refill(b);
}

/* One place that marks a set done or not done, so the checkmark and
   auto-done paths cannot drift apart. The rest timer starts here only in
   Auto mode. A set far off (a load, or reps) is asked about first, and so is
   a 0 at a weight well under today's working load (V 2026-10-19):
   Fix it goes back to the field; Log it ticks it, its rest not started over
   when it was ticked before (again, the second review). In a superset
   the rest is taken after the last exercise of the group: no rest while a
   partner after this one still has a set to do; once the partners are
   through (a pair of 5 and 3 sets), every set rests. The effort strip
   opens by itself only if asked for in Settings > Effort. The first set
   ticked on an exercise below untouched ones moves it up. A set with no
   load to take (noLoadYet) is not ticked, whichever way the tick came (the
   checkmark, auto-mark, the grey reps): its load field is focused and marked,
   and the tick is made when a weight is typed there (workoutChange). */
/** Marks a set done or not done, with every effect a tick has. */
/** Ticks or unticks a set. A set far off is asked about first (Log it or Fix it); `then` runs once it is logged
    after that question, so Finish carries on from where the question stopped it. */
export function setDone(bi: number, si: number, val: boolean, again?: boolean, then?: () => void): void {
  const d = state.draft;
  const b = d && d.ex[bi];
  const s = b && b.sets[si];
  if (!d || !b || !s) return;
  if (val && noLoadYet(b, si, d.date)) {
    W.needAt = { b: blkRef(bi), s: si };
    redraw();
    say('addWeightFirst');
    const f = document.querySelector<HTMLInputElement>(`.sg input[data-f="w"][data-b="${bi}"][data-s="${si}"]`);
    if (f) f.focus();
    return;
  }
  // A set its cleared load unticked is ticked again as the same set: its rest is not started over.
  if (val && unloaded.has(s)) {
    unloaded.delete(s);
    again = true;
  }
  /* The set the question is about, where it is as it is answered: another phone can move or take off its exercise
     while the question is open, and the set now in its place is not the one asked about. */
  const held = (): { bi: number; si: number } | null => {
    const at = state.draft ? state.draft.ex.indexOf(b) : -1,
      k = b.sets.indexOf(s);
    return at >= 0 && k >= 0 ? { bi: at, si: k } : null;
  };
  const load = effW(b, si, d.date),
    reps = s.r;
  const okKey = `${bi}:${si}:${reps}:${load}`;
  const far = val && W.oddOk !== okKey && !oddReps(b, s) ? oddLoad(b, si, d.date) : null;
  const lz = val && W.oddOk !== okKey && !far && lightZero(b, si, d.date);
  if (val && W.oddOk !== okKey && (far || oddReps(b, s) || lz)) {
    const ex = EX(b.exId);
    const fix = far ? 'w' : 'r';
    confirmBox(
      `${setShort(ex, { w: effW(b, si, d.date), r: s.r, u: effU(b, si, d.date) }, !ex.bw)}?`,
      lz
        ? `0 ${ex.timed ? 'seconds' : 'reps'} at a weight well under today's working weight. Log it as missed, or go back and fix it.`
        : `${far || `${s.r} ${ex.timed ? 'seconds' : 'reps'} is far past your ${rangeWords(b.plan)} and anything logged on this exercise.`} Log it as typed, or go back and fix it.`,
      lz ? 'Log It as Missed' : 'Log It',
      () => {
        const at = held();
        if (!at) {
          rerenderKeepScroll();
          say('doneChanged');
          return;
        }
        // Yes to the numbers the question named: others typed since are asked about again.
        W.oddOk = `${at.bi}:${at.si}:${reps}:${load}`;
        setDone(at.bi, at.si, true, again);
        rerenderKeepScroll();
        if (then && s.done) then();
      },
      false,
      {
        label: 'Fix It',
        only: true,
        fn: () => {
          const at = held();
          if (!at) return;
          if (again) ui.refix = { b: blkRef(at.bi), s: at.si };
          const f = document.querySelector<HTMLInputElement>(
            `.sg input[data-f="${fix}"][data-b="${at.bi}"][data-s="${at.si}"]`
          );
          if (f) {
            f.focus();
            f.select();
          }
        }
      }
    );
    return;
  }
  const wasPR = rowPR(b, si, d);
  act(
    () => {
      if (val) {
        settleLoad(b, si, d.date);
        noteAsked(d, b, si);
      }
      s.done = val;
      assessSet(bi, si);
    },
    { inProgress: true }
  );
  if (val && isMissed(s) && !s.warm && !s.drop) say('loggedMissed');
  if (val && !d.editingId && blockDone(b) && !blkIsOpen(bi, b)) W.foldWait.add(b);
  onLiftDraw(bi, redraw);
  if (!wasPR) prMoment(bi, si);
  let autoRest =
    val && !again && !s.warm && !d.editingId && !d.past && +b.plan.rest > 0 && state.settings.timerMode === 'auto';
  if (autoRest && b.plan.ss) {
    const grp = d.ex.filter(x => x.plan && x.plan.ss === b.plan.ss);
    const k = grp.indexOf(b);
    if (grp.slice(k + 1).some(x => x.sets.some(y => !y.done && !y.warm && !y.drop))) autoRest = false;
  }
  // A drop set waiting under this set is done straight after it, with no rest between.
  const nx = b.sets[si + 1];
  if (autoRest && !s.drop && nx && nx.drop && !nx.done) autoRest = false;
  if (autoRest) startTimer(+b.plan.rest, restNext(bi), b.bid);
  if (W.foldT) clearTimeout(W.foldT);
  W.foldT = null;
  const askRir =
    val &&
    state.settings.rirAsk === true &&
    !s.warm &&
    s.rir == null &&
    rirShow(EX(b.exId)) &&
    !!document.querySelector(`.rirb[data-b="${bi}"][data-s="${si}"]`);
  if (askRir) rirShowStrip(bi, si);
  else if (!val) rirClose();
  if (val && !again && !askRir && !d.editingId && b.plan.ss && !(nx && nx.drop && !nx.done)) ssNext(b);
  else if (val && !again && !askRir && !d.editingId && !b.plan.ss && !blockDone(b)) nextSetClear(bi);
  if (val && !askRir && !d.editingId && blockDone(b)) {
    const rf = blkRef(bi);
    W.foldT = setTimeout(() => autoFold(rf), FOLD_MS.tick);
  }
  if (val && b.sets.filter(x => x.done).length === 1 && orderAt(b) >= 0) orderSoon(b);
}

/* The PR moment, as a set is marked done and becomes a PR (a tick, quick entry, Log them as shown: one rule): its
   message, a short gold pulse on the row, and a buzz where the phone allows it (Android; iPhones give web apps no
   vibration). Nothing when the set is no PR. */
/** Says set si of lift bi's PR, if it is one (above). */
function prMoment(bi: number, si: number): void {
  const said = prValues(bi, si);
  if (!said) return;
  sayWith('pr', said);
  const btn = document.querySelector(`[data-act="sDone"][data-b="${bi}"][data-s="${si}"]`);
  const row = btn && btn.closest('.sg');
  // The pulse is the page's effect, not the screen's: lit-html keeps the row between draws, so the mark goes when the pulse ends.
  if (row instanceof HTMLElement) {
    row.classList.remove('prflash');
    void row.offsetWidth;
    row.classList.add('prflash');
    row.addEventListener('animationend', () => row.classList.remove('prflash'), { once: true });
  }
  try {
    if (navigator.vibrate) navigator.vibrate(PR_BUZZ);
  } catch (e) {
    // Vibration is optional; a browser that refuses it changes nothing.
  }
}
/* Sets marked done together (quick entry, Log them as shown): each is scored as a tick scores it (assessSet, the next
   sets adjusted), and the last of them that is a PR is said, the one a lifter ticking them in turn would see last. */
/** After sets `done` of lift bi, none done before, were marked done together, says the last PR among them. */
export function prOfBatch(bi: number, done: readonly DraftSet[]): void {
  const d = state.draft;
  const b = d && d.ex[bi];
  if (!d || !b) return;
  for (let k = done.length - 1; k >= 0; k--) {
    const si = b.sets.indexOf(done[k]);
    if (si >= 0 && rowPR(b, si, d)) {
      prMoment(bi, si);
      return;
    }
  }
}

/* A ticked set's load or reps changed, typed in its field or stepped (one rule for both): a load far off or a
   0 is asked about again, as at its tick (the set unticked and ticked again, `again`), else the set is scored again.
   A lift waiting to fold starts its moment over, so it does not fold away while its sets are being changed. True when
   it asked again. */
/** After a ticked set's load or reps change, typed or stepped: true when it asked about the set again, else it was scored again. */
export function doneChanged(bi: number, si: number, f: 'w' | 'r'): boolean {
  const d = state.draft;
  const b = d && d.ex[bi];
  const s = b && b.sets[si];
  if (!d || !b || !s || !s.done) return false;
  // The PR the set stood for as its field was focused: the number typed is in the set already.
  const said = saidAtFocus && saidAtFocus.s === s ? saidAtFocus.msg : prSaid(bi, si);
  saidAtFocus = null;
  if (W.foldT && W.foldWait.has(b)) {
    clearTimeout(W.foldT);
    const rf = blkRef(bi);
    W.foldT = setTimeout(() => autoFold(rf), FOLD_MS.tick);
  }
  if (f === 'w' ? !!oddLoad(b, si, d.date) : isMissed(s)) {
    setDone(bi, si, false);
    setDone(bi, si, true, true);
    return true;
  }
  act(() => assessSet(bi, si), { inProgress: true });
  prRetell(said, bi, si);
  return false;
}

/* A ticked set's PR as it stood when one of its fields was focused, so a number typed into it is told against what it
   was (doneChanged): the set holds the number as it is typed. */
let saidAtFocus: { s: DraftSet; msg: string | null } | null = null;
/** Notes the PR message row si of lift bi stands for as one of its fields is focused (above). */
export function notePrAtFocus(bi: number, si: number): void {
  const d = state.draft;
  const s = d && d.ex[bi] && d.ex[bi].sets[si];
  saidAtFocus = s && s.done ? { s, msg: prSaid(bi, si) } : null;
}

/** The PR message row si of lift bi of the workout open raises as it stands, or null when it is no PR. */
export function prSaid(bi: number, si: number): string | null {
  const v = prValues(bi, si);
  return v ? wordsOf('pr', v) : null;
}
/** What the PR message of row si of block bi says, as the registry's values (messages.ts, pr), or null when the row is not a PR. */
function prValues(bi: number, si: number): MsgVals['pr'] | null {
  const d = state.draft;
  const b = d && d.ex[bi];
  const s = b && b.sets[si];
  if (!d || !b || !s || !s.done) return null;
  const pr = rowPR(b, si, d);
  if (!pr) return null;
  const ex = EX(b.exId);
  return {
    kind: pr === 'Best' ? (isCompound(ex) ? 'New best estimate' : 'PR') : pr,
    lift: itemName(b),
    set: setShort(ex, { w: +(s.w ?? 0) || 0, r: s.r, u: s.u }),
    beat: prBeat(b.exId, s, d, pr, earlierSets(b, si))
  };
}

/* A ticked set changed after its PR was said (its effort rated, its load or reps typed again) is told again as it now
   stands, so a message never keeps a number no screen shows: the one said is taken back, and the one it is now, if
   any, said. */
/** After a ticked set changes: takes back the PR message `said` before the change when it no longer holds, and says the one row si raises now. */
export function prRetell(said: string | null, bi: number, si: number): void {
  const now = prValues(bi, si);
  if ((now && wordsOf('pr', now)) === said) return;
  if (said) toastTakeBack(said);
  if (now) sayWith('pr', now);
}

/* The lift the screen brings up after lift i: the next one below it not done, else the first not yet started (a lift
   skipped above is gone back to only when nothing below is left). One answer for the fold's glide (autoFold), the rest
   card's "next:" (restNext) and the pills (liftsOn), so the three never point at different lifts. */
/** The place of the lift that comes up after lift i, or -1 when none does. */
function nextLift(d: Draft, i: number): number {
  // A lift folded by hand is put away, so none of the three names it.
  const open = (x: DraftBlock, j: number): boolean => !blkIsShut(j, x);
  const nx = d.ex.findIndex((x, j) => j > i && !blockDone(x) && open(x, j));
  return nx >= 0 ? nx : d.ex.findIndex((x, j) => blockUntouched(x) && open(x, j));
}

/* The lift you are on (V 2026-11-09: "It will help reduce and avoid the overwhelm"), where minus and plus
   show: the one you last ticked a set of, typed a load or reps in, or stepped, while it is not done; once it is done,
   the lift the screen brings up after it (nextLift); with none, the first lift not done. A superset's lifts are done together, so each
   lift of its group with a set left is on with it. Held for this visit only (W.onLift): after a reload, the first lift
   with a set left. */
/** The lifts of the session that minus and plus show on now: the one you are on, or its superset's lifts with a set left. */
export function liftsOn(d: Draft): Set<DraftBlock> {
  // A lift is left while it is not done by the rule the screen folds it by (blockDone: a warm-up left unticked does
  // not keep it open), so the pills never go to a folded lift.
  const held = (x: DraftBlock): boolean => {
    const j = d.ex.indexOf(x);
    return j >= 0 && heldAt(j) >= 0 && (W.foldWait.has(x) || blkIsOpen(j, x));
  };
  /* Or while it holds the set you are on and is drawn open, done or not: reps typed in its last set tick it
     and finish it, and a minus or plus straight after is for that set, until the lift folds. */
  // A lift folded by hand is put away: the pills go on to the next one.
  const left = (x: DraftBlock): boolean => (!blockDone(x) || held(x)) && !blkIsShut(d.ex.indexOf(x), x);
  const i = blkIdx(W.onLift);
  const at = i >= 0 ? d.ex[i] : undefined;
  // Once it is done, the lift the screen brings up after it (nextLift, as the fold glides to it and the rest card
  // names it, not the first lift with a set left, which may be above and off screen), else the first.
  const nx = at && !left(at) ? nextLift(d, i) : -1;
  const b = at && left(at) ? at : nx >= 0 && left(d.ex[nx]) ? d.ex[nx] : d.ex.find(left);
  if (!b) return new Set();
  const ss = b.plan && b.plan.ss;
  return new Set(ss ? d.ex.filter(x => x.plan && x.plan.ss === ss && left(x)) : [b]);
}

/* The set minus and plus change (V, 2026-11-09: a minus or plus meant for the set just done must not change
   the next one, as reps typed in it tick it and the pills move on): the set you are on, the one you
   last typed in, touched, stepped or unticked, ticked or not, until your checkmark, a set added or another set logged
   moves you on (heldAt), to the set to do next (nextSet). Held for this visit only (W.onSet). */
/** The set of lift bi that minus and plus change: the one you are on when it is in this lift, else its next to do, or -1. */
export function stepAt(b: DraftBlock, bi: number): number {
  const i = heldAt(bi);
  return i >= 0 ? i : nextSet(b);
}

/* Making a lift the one you are on moves the pills to it, which takes their space from one lift and gives it to
   another; a tick or a load typed there must move nothing under the finger (a lift once jumped 93 px when the pills left
   the lift above it). So the lift tapped is held where it was on screen across
   the draw, by scrolling the page the height the pills took or gave above it. */
/** Makes lift bi the one you are on and draws the session with `draw`, keeping that lift where it was on screen when the pills move. */
export function onLiftDraw(bi: number, draw: () => void): void {
  const d = state.draft;
  const was = d ? liftsOn(d) : null;
  W.onLift = blkRef(bi);
  // The set you are on is on the lift you are on.
  if (W.onSet && blkIdx(W.onSet.b) !== bi) W.onSet = null;
  const ref = W.onLift;
  const el = document.getElementById('blk-' + bi);
  const top = el ? el.getBoundingClientRect().top : null;
  draw();
  const now = state.draft ? liftsOn(state.draft) : null;
  if (top == null || !was || !now || (was.size === now.size && [...was].every(x => now.has(x)))) return;
  const j = blkIdx(ref);
  const el2 = j >= 0 ? document.getElementById('blk-' + j) : null;
  if (el2) pageBy(el2.getBoundingClientRect().top - top);
}

/* What the rest card names as next, by the rules the screen
   already follows after a tick: the lift's next working set, numbered as its
   rows are; in a superset, whose rest comes after the group's last lift, the
   group's first lift with a set to do (ssNext); with the lift done, the one
   the screen brings up next (autoFold). Nothing when nothing is left. */
/** The words for what comes after the rest started on exercise bi: "next set N", "next: Lift", or empty. */
export function restNext(bi: number): string {
  const d = state.draft;
  const b = d && d.ex[bi];
  if (!d || !b) return '';
  const work = (y: DraftSet): boolean => !y.warm && !y.drop;
  const to = b.plan.ss ? d.ex.find(x => x.plan && x.plan.ss === b.plan.ss && nextSet(x, work) >= 0) || b : b;
  const si = nextSet(to, work);
  // No-break spaces keep "next set 2" on one line when the card's line wraps on a narrow phone.
  if (si >= 0)
    return to === b ? `next\u00a0set\u00a0${to.sets.slice(0, si + 1).filter(work).length}` : `next: ${itemName(to)}`;
  const i = d.ex.indexOf(to);
  const nx = nextLift(d, i);
  return nx >= 0 && nx !== i ? `next: ${itemName(d.ex[nx])}` : '';
}
/* The rest under way follows the workout: a lift removed, swapped or moved, a set added, taken off or unticked while it
   runs changes what comes next, and the card says it as it is now. With its own lift gone, that is the first one not
   done. Called at each draw of the session. */
/** Has the rest timer name what comes next as the session stands now. */
export function restFollow(): void {
  const d = state.draft;
  if (!d || !timer.of) return;
  const i = d.ex.findIndex(b => b.bid === timer.of);
  const j = i >= 0 ? -1 : nextLift(d, -1);
  restSays(i >= 0 ? restNext(i) : j >= 0 ? `next: ${itemName(d.ex[j])}` : '');
}

/* A superset's next set: after a set of one exercise in
   the group, the screen brings up the next exercise in the group with a set
   still to do, the first again after the last, so the lifter goes A1, A2,
   A1 without scrolling. Only the view moves: no field takes focus, so no
   keyboard comes up. */
function ssNext(b: DraftBlock): void {
  const d = state.draft;
  if (!d || !b.plan.ss) return;
  const grp = d.ex.filter(x => x.plan && x.plan.ss === b.plan.ss);
  const k = grp.indexOf(b);
  const order = [...grp.slice(k + 1), ...grp.slice(0, k + 1)];
  const to = order.find(x => nextSet(x, notWarm) >= 0);
  if (!to) return;
  const bi = d.ex.indexOf(to);
  const si = nextSet(to, notWarm);
  requestAnimationFrame(() => {
    const row = document.querySelector(`[data-act="sDone"][data-b="${bi}"][data-s="${si}"]`);
    const el = row && row.closest('.sg');
    if (el)
      try {
        el.scrollIntoView({ block: 'center', behavior: 'smooth' });
      } catch (e) {
        // Scrolling is best effort; the set is ticked either way.
      }
  });
}

/* The set to do next, after a tick, is lifted clear of the bars along the bottom when it sits under them, as the
   effort strip is: the rest timer rises with the tick, and the row it names would be under it, to be scrolled to before
   it can be read or tapped. Only the view moves, and only when the row is covered. */
function nextSetClear(bi: number): void {
  const b = state.draft && state.draft.ex[bi];
  const si = b ? nextSet(b, notWarm) : -1;
  if (si < 0) return;
  requestAnimationFrame(() => {
    const row = document.querySelector(`[data-act="sDone"][data-b="${bi}"][data-s="${si}"]`);
    const el = row && row.closest('.sg');
    if (!el) return;
    const lim = bottomBarsTop();
    const r = el.getBoundingClientRect();
    if (r.bottom > lim - BAR_ROOM_PX.edge) pageBy(r.bottom - lim + BAR_ROOM_PX.gap, true);
  });
}

/* Typed reps, then a tap on the same row's RIR box: auto-mark waits
   until the RIR strip closes, picked or not. Ticking at once started the
   rest timer, whose bar rose under the finger near the bottom of the
   screen, so the tap landed on the timer and the strip never opened. */
export function autoPending(): void {
  const p = W.pendAuto;
  W.pendAuto = null;
  const d = state.draft;
  if (!p || !d || !state.settings.autoDone) return;
  const bi = blkIdx(p.b);
  if (bi < 0) return;
  const s = d.ex[bi].sets[p.s];
  if (!s || s.done || !(+(s.r ?? 0) > 0 || isMissed(s))) return;
  W.lastAuto = { b: blkRef(bi), s: p.s, t: Date.now() };
  setDone(bi, p.s, true);
}

/** Opens the effort strip under a set, lifted into view above the rest bar and the tabs. */
export function rirShowStrip(bi: number, si: number): void {
  rirClose();
  const d = state.draft;
  if (!d || !d.ex[bi] || !d.ex[bi].sets[si]) return;
  if (!document.querySelector(`.rirb[data-b="${bi}"][data-s="${si}"]`)) return;
  W.stripAt = { b: blkRef(bi), s: si };
  redraw();
  // The tab bar, and the rest timer as the compact pill, which appears on the same tap, can cover the strip: lift it into view above them.
  requestAnimationFrame(() => {
    const st = document.querySelector('.rirstrip');
    if (!st) return;
    const lim = bottomBarsTop();
    const r = st.getBoundingClientRect();
    if (r.bottom > lim - BAR_ROOM_PX.edge) pageBy(r.bottom - lim + BAR_ROOM_PX.gap, true);
  });
}

/** Closes the effort strip, and runs an auto-mark that waited for it. */
export function rirClose(): void {
  if (!W.stripAt) return;
  W.stripAt = null;
  redraw();
  autoPending();
}

/* A load far from last time's (under MIX_RANGE[0] or over MIX_RANGE[1] of it) is the usual
   sign of a per-dumbbell or per-side mix-up. Said once per exercise per
   session, never blocking. Warm-ups and drop sets are expected to be lighter. */
/** Says once when a typed load is far from last time's, the usual sign of a per-dumbbell or per-side mix-up. */
export function mixCheck(bi: number, si: number): void {
  const d = state.draft;
  const b = d && d.ex[bi];
  const s = b && b.sets[si];
  if (!d || !b || !s || s.warm || s.drop || !(+(s.w ?? 0) > 0)) return;
  const ex = EX(b.exId);
  // Last time on the machine (or gym) in use, as the target reads it: one just added has none, so nothing is far off.
  const prev = liftRead(b.exId, d.date).filter(x => x.sid !== d.editingId && x.date <= d.date);
  const lastX = prev[prev.length - 1];
  const last = lastX ? lastX.topW : 0;
  // After a long break the lift starts fresh: a load far under one from years ago is no mix-up.
  if (!(last > 0) || longBreak(lastX, d.date)) return;
  const r = +(s.w ?? 0) / last;
  if (r >= MIX_RANGE[0] && r <= MIX_RANGE[1]) return;
  // A load its tick will ask about is said there, in the question, so no note goes over that question.
  if (!s.done && oddLoad(b, si, d.date) != null) return;
  const key = d.id + ':' + bi;
  if (mixSeen.has(key)) return;
  mixSeen.add(key);
  // Each load as entered, in its unit: one entered in the other unit from the lift's says its own (typedLabel).
  const said = (w: number, u: Unit | null | undefined): string =>
    u && u !== liftU(ex) ? typedLabel(ex, w, u) : fmtWOf(ex, w);
  const lu = unitAt(lastX.pts, last);
  sayWith('mixedLoad', {
    load: s.u && s.u !== liftU(ex) ? said(+(s.w ?? 0), s.u) : `${fmtWOf(ex, +(s.w ?? 0))} ${liftU(ex)}`,
    above: r > 1,
    last: said(last, lu),
    as: loadWords(ex)
  });
}

/* ---------- folds and order ---------- */

/* A done exercise brings up the next one not done below it or, with none
   below, the first one above not started yet; never one started and left
   (V, 2026-11-02): an earlier exercise left with a set not ticked is
   one the lifter moved on from, and in a blank session, where nothing is
   below until it is added, going back to it would take the screen up after
   every exercise finished. One not started is still to do (a past workout
   typed in out of order). Finish asks about the sets left. */
/** The exercise a done block folds to, after its moment: the next one not done below it, or the first not started above, is brought up, unless the thumb is already in it. */
export function autoFold(ref: BlkRef | null): void {
  W.foldT = null;
  if (W.blockDrag) return;
  const d = state.draft;
  if (!d || d.editingId || ui.modal || !sessionShown()) return;
  const bi = blkIdx(ref);
  const b = bi < 0 ? null : d.ex[bi];
  if (!b || !blockDone(b) || blkIsOpen(bi, b)) return;
  // Any open effort strip waits the fold, not only this exercise's (the rebuild would close a strip just opened on the next one).
  if (document.querySelector('.rirstrip')) {
    W.foldT = setTimeout(() => autoFold(ref), FOLD_MS.strip);
    return;
  }
  const nx = nextLift(d, bi);
  const a0 = nx >= 0 ? document.getElementById('blk-' + nx) : null;
  const top0 = a0 ? a0.getBoundingClientRect().top : null;
  rerenderKeepScroll();
  const a1 = nx >= 0 ? document.getElementById('blk-' + nx) : null;
  if (!a1 || top0 == null) return;
  const ae = document.activeElement;
  // The thumb in it already (a field focused): it stays where it is.
  if (ae && a1.contains(ae)) pageBy(a1.getBoundingClientRect().top - top0);
  else foldGlide(a1, top0);
}

/* The next exercise comes up in one glide from where it was to the top of the screen under the bar (V
   2026-11-04: "ensure scrolling is seamless"). The fold above it takes the done exercise's sets away at once.
   Scrolling to keep the next one where it was, then smoothly to it, fails where the fold takes away more than the
   page is scrolled (the first exercise of a session, always): that scroll stops at the top, so the screen jumps to
   the session's title and glides back down. Here the space the fold took away is held
   above the next exercise and given back over the glide while the page scrolls, so the next exercise moves only up
   the screen, from where it was to its place. The margin is worked out as the page moves, and taken off at the end;
   a touch or a wheel stops the glide where it is. */
/** The glide's ease out: the share of the way left falls as the cube of the time left (a curve's shape, not a measure). */
const GLIDE_EASE = 3;

function foldGlide(a1: HTMLElement, top0: number): void {
  const y0 = pageY(),
    a = a1.getBoundingClientRect().top;
  const cs = getComputedStyle(a1);
  const m0 = parseFloat(cs.marginTop) || 0,
    sm = parseFloat(cs.scrollMarginTop) || 0;
  // Where scrolling it into view puts it: its own scroll margin under the frame's top (the status bar's bottom), the
  // frame's own scroll padding too if it has one. a is on the screen, so the frame's top is taken off.
  const most = pageMost();
  const y1 = Math.max(0, Math.min(most, y0 + a - frameTop() - sm));
  const vEnd = y0 + a - y1;
  const held = Math.max(0, top0 - a);
  let calm = false;
  try {
    calm = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  } catch (e) {
    // A browser without matchMedia glides.
  }
  const clear = (): void => {
    a1.style.removeProperty('margin-top');
    if (!a1.getAttribute('style')) a1.removeAttribute('style');
  };
  if (calm) {
    pageTo(y1);
    return;
  }
  const t0 = performance.now();
  let stopped = false;
  /* A touch or a wheel stops it, the next exercise left where it is on the screen; where the page cannot leave it
     there without scrolling above its top (the glide's first frames), where the glide ends. */
  const stop = (): void => {
    if (stopped) return;
    stopped = true;
    const r = a1.getBoundingClientRect().top;
    clear();
    const keep = pageY() + a1.getBoundingClientRect().top - r;
    pageTo(keep < 0 ? y1 : keep);
    off();
  };
  const off = (): void => {
    window.removeEventListener('touchstart', stop);
    window.removeEventListener('wheel', stop);
  };
  window.addEventListener('touchstart', stop, { passive: true });
  window.addEventListener('wheel', stop, { passive: true });
  const frame = (now: number): void => {
    if (stopped) return;
    if (!a1.isConnected) {
      stopped = true;
      off();
      return;
    }
    // A frame's time can be a little before the glide began (it is when the frame started): never under 0, or the first frame moved it down.
    const k = Math.max(0, Math.min(1, (now - t0) / FOLD_MS.glide));
    const e = 1 - (1 - k) ** GLIDE_EASE;
    a1.style.marginTop = `${m0 + held * (1 - e)}px`;
    const v = top0 + (vEnd - top0) * e;
    pageTo(Math.max(0, pageY() + a1.getBoundingClientRect().top - v));
    if (k < 1) {
      requestAnimationFrame(frame);
      return;
    }
    stopped = true;
    clear();
    // Where it is now, so a draw during the glide (the timer, a tick) leaves no step at the end.
    pageTo(Math.max(0, pageY() + a1.getBoundingClientRect().top - vEnd));
    off();
  };
  frame(t0);
}

/** Repairs the supersets of a session whose lifts changed (one left with no partner is a lift on its own), and gives what Undo calls to put them back as they were. */
export function repairSupersets(d: Draft): () => void {
  const was = d.ex.map(b => ({ b, ss: b.plan.ss }));
  fixSupersets(d.ex.map(b => b.plan));
  return () => {
    for (const { b, ss } of was) b.plan.ss = ss;
  };
}

/* One way to move an exercise in a session: the drag, the arrow keys on its
   handle and the ⋯ menu's Move up and Move down all come here. A superset
   split by the move is undone (its members are no longer next to each
   other, so the rest timer would never start), and a pending fold is dropped
   because the lifter is rearranging and should not have an exercise fold
   under them. */
/** Moves an exercise of the session from place a to place b; false when nothing moved. */
export function moveBlock(a: number, b: number): boolean {
  const d = state.draft;
  if (!d || b < 0 || b >= d.ex.length || a === b) return false;
  if (W.foldT) clearTimeout(W.foldT);
  W.foldT = null;
  act(
    () =>
      keepOpen(() => {
        move(d.ex, a, b);
        fixSupersets(d.ex.map(x => x.plan));
      }),
    { inProgress: true }
  );
  return true;
}

/* Starting an exercise ahead of ones not yet touched moves it up, to just
   after the last one touched (V, 2026-10-13: a lift done out of order stayed
   below empty ones). It waits until no field is being typed in, no effort
   strip or sheet is open, and a pending fold has run, so a draw never takes
   a field from under the thumb; the moved exercise stays where it is on the
   screen, and the untouched ones go below it. The block itself is
   remembered, not its place. Never in a superset, a past workout, or an
   edit from History, and never past the same lift (Last and grey reps read
   repeats of a lift by order), nor between two halves of a superset. */
const blockUntouched = (b: DraftBlock | undefined): boolean =>
  !!b && !b.sets.some(x => x.done) && b.sets.every(x => rowBlank(x));

/** Where a block whose first set was just ticked moves up to, or -1. */
export function orderAt(b: DraftBlock): number {
  const d = state.draft;
  if (!d || d.editingId || d.past || !b || (b.plan && b.plan.ss)) return -1;
  const bi = d.ex.indexOf(b);
  if (bi < 1 || !b.sets.some(x => x.done)) return -1;
  let j = bi;
  while (j > 0 && blockUntouched(d.ex[j - 1]) && d.ex[j - 1].exId !== b.exId) j--;
  while (
    j < bi &&
    j > 0 &&
    d.ex[j].plan &&
    d.ex[j].plan.ss &&
    d.ex[j - 1].plan &&
    d.ex[j - 1].plan.ss === d.ex[j].plan.ss
  )
    j++;
  return j < bi ? j : -1;
}

function orderSoon(b: DraftBlock): void {
  if (!orderQ.includes(b)) orderQ.push(b);
  if (W.orderT) clearTimeout(W.orderT);
  W.orderT = setTimeout(orderRun, ORDER_MS.soon);
}

/** Moves up the blocks waiting to (orderSoon), once nothing is being typed or open; the last one ticked stays where it is on the screen. */
export function orderRun(): void {
  W.orderT = null;
  const d = state.draft;
  if (!d) {
    orderQ.length = 0;
    return;
  }
  const ae = document.activeElement;
  const typing =
    !!ae && (/^(INPUT|TEXTAREA|SELECT)$/.test(ae.tagName) || (ae instanceof HTMLElement && ae.isContentEditable));
  if (
    sessionShown() &&
    (typing || W.blockDrag || drawing() || ui.modal || W.foldT != null || document.querySelector('.rirstrip'))
  ) {
    W.orderT = setTimeout(orderRun, ORDER_MS.again);
    return;
  }
  const q = orderQ.splice(0).filter(b => d.ex.includes(b));
  if (!q.length) return;
  const anchor = q[q.length - 1];
  const el0 = document.getElementById('blk-' + d.ex.indexOf(anchor));
  const top0 = sessionShown() && el0 ? el0.getBoundingClientRect().top : null;
  let moved = false;
  for (const b of q) {
    const bi = d.ex.indexOf(b),
      j = orderAt(b);
    if (j < 0) continue;
    // Only the focused field still carries a number, since it is markup; the set waiting to be confirmed, the pending auto-mark and the fold timer all hold the exercise itself.
    const mi = (i: number): number => (i === bi ? j : i >= j && i < bi ? i + 1 : i);
    if (ae instanceof HTMLElement && /^\d+$/.test(ae.dataset.b || '')) ae.dataset.b = String(mi(Number(ae.dataset.b)));
    if (!moveBlock(bi, j)) continue;
    moved = true;
    ordBack.set(b, { i: bi, t: Date.now() });
  }
  if (!moved || !sessionShown()) return;
  rerenderKeepScroll();
  const el1 = document.getElementById('blk-' + d.ex.indexOf(anchor));
  if (el1 && top0 != null) pageBy(el1.getBoundingClientRect().top - top0);
}

/* ---------- the grey reps taken ---------- */

/* Auto-mark and the grey reps. With auto-mark on, typing reps and leaving the
   field ticks the set (the change handler). Leaving an empty field whose grey
   number is last time's reps is the same confirmation without the typing, so
   it ticks the set with that number, like tapping the checkmark. The iPhone
   number pad has no Next key; its keyboard Done or a tap elsewhere is how a
   field is left there, so both routes land here. Moving to the same row's
   load or RIR is not leaving the set, a tap on a button does that button's
   job instead (the row's own checkmark already takes the grey number), and a
   locked or backgrounded phone blurs fields without the lifter doing anything. */
export function acceptGrey(bi: number, si: number): boolean {
  const d = state.draft;
  if (!d || !state.settings.autoDone || drawing()) return false;
  const b = d.ex[bi];
  const x = b && b.sets[si];
  /* The number the field shows is the one confirmed: reps already in the set (typed, or put there by minus and plus,
     which leave a set unticked), else its grey reps; a warm-up or a drop takes its grey reps here too. */
  if (!b || !x || x.done) return false;
  const lr = +(x.r ?? 0) > 0 ? +(x.r ?? 0) : greyR(b, si);
  if (lr == null || !(lr > 0)) return false;
  // The grey reps and the tick are one change, saved once (as sDone's).
  act(
    () => {
      x.r = Math.round(lr);
      W.lastAuto = { b: blkRef(bi), s: si, t: Date.now() };
      setDone(bi, si, true);
    },
    { inProgress: true }
  );
  return true;
}

/* ---------- the screen's actions ---------- */

/** Distance as typed, in the unit shown (miles to someone logging in lb), as kept: km, absent when none. */
export const distIn = (v: string): number | null => {
  const n = numIn(v);
  return n != null && n > 0 ? Math.min(r3(appU() === 'kg' ? n : n * KM_MI), LIMITS.distKm) : null;
};

/* ---------- typed sets ---------- */

/** Sets typed or dictated for a lift (importing.ts's readSets), the loads in the lift's unit unless conv says otherwise. */
export function parseSets(
  text: unknown,
  ex: { bw?: boolean | undefined; unit?: 'kg' | 'lb' | undefined },
  defW: number | null | undefined,
  conv?: ((v: number) => number) | null,
  rpe?: boolean,
  defU?: Unit | null
): TypedSet[] | null {
  /* A load typed is a number, which fromD always turns into one, in the lift's unit (kept as its unit); a load typed
     with its unit is read in that unit; a set with no load takes the default load with its unit (defU). */
  return readSets(
    text,
    ex,
    defW,
    conv || ((v: number) => Number(fromDOf(ex, v))),
    rpe,
    true,
    conv ? null : liftU(ex),
    defU
  );
}
/** The load the row a new set of a lift goes in (newSetAt) has or shows in grey, one to be added included, with its unit. */
export function newSetLoad(b: DraftBlock, date: string): { w: number | null; u: Unit | null } {
  const at = newSetAt(b);
  const to = at < b.sets.length ? b : { ...b, sets: [...b.sets, newRow()] };
  return { w: effW(to, at, date), u: effU(to, at, date) };
}
/* Sets typed for a lift each go in the row a new set goes in (rowForNew),
   ticked; a set far off is left for setDone's question, as a tick asks it
   (not 1000x8 saved as typed, a 1285 kg PR). On an
   assisted lift the numbers typed or said are the machine's help. */
/** Puts typed sets in a lift's free rows, ticked unless one is far off (then asked about); how many were typed, and how many of them were added as new rows. */
export function fillSets(bi: number, list: TypedSet[]): { n: number; added: number } {
  const d = state.draft;
  const b = d && d.ex[bi];
  if (!d || !b) return { n: 0, added: 0 };
  const ex = EX(b.exId);
  let far = -1,
    added = 0;
  const ticked: DraftSet[] = [];
  act(
    () => {
      for (const p of list) {
        const { at: si, row: x, added: isNew } = rowForNew(b);
        if (isNew) added++;
        // With the unit it was typed in (parseSets), else the one the app made it in.
        setLoad(x, loadOut(ex, p.w), p.u ?? (p.w ? unitOnGrid(p.w) : null), 'me');
        x.r = p.r;
        x.rir = p.rir;
        x.done = !oddLoad(b, si, d.date) && !oddReps(b, x);
        // Ticked here by the app, it keeps what was asked of it, and is scored, as a set ticked by its button is; one
        // far off is ticked, and keeps it, when its question is answered (setDone).
        if (x.done) {
          noteAsked(d, b, si);
          assessSet(bi, si);
          ticked.push(x);
        }
        if (!x.done && far < 0) far = si;
      }
    },
    // Many rows filled and ticked at once: Undo takes them all back (docs/RULES.md U).
    { inProgress: true, undo: true }
  );
  // Its PR said as a tick says it (prOfBatch).
  prOfBatch(bi, ticked);
  if (far >= 0) {
    rerenderKeepScroll();
    setDone(bi, far, true);
  }
  return { n: list.length, added };
}
