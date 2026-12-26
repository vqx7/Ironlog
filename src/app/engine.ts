/* The load engine: what to lift next for one
   exercise (suggest and its cases), a start borrowed from a close variation, and timed holds. The steps a load moves
   in are loadsteps.ts. Each function that reads
   the log, the date or a cache takes the model as its first parameter
   (model.ts). */

import type { Plan, Target } from './types';
import type { Ask, ExPoint, Exposure, ExerciseLike, Model, Suggestion, Why } from './model';
import { statsUpToIn } from './bests';
import type { LiftBests } from './bests';
import { EXIn, UIn, easingIn, exInjuryIn, holdsIn, liftModelIn, liftUIn, newMachineNameIn, pushesIn } from './model';
import { IDXIn, brokeAfterIn, lastOf, liftOffIn, liftReadIn, sinceLongBreakOnIn } from './analytics';
import { atCapOfIn, capOfIn, gymRackIn, loadFloorIn } from './gym';
import { DEFAULT_STEP, inUnitIn, kgOfIn, loadReadIn } from './units';
import { typedLabelIn } from './loads';
import { addDays, daysBetween, isDate, r1, EPS, EPS_SAME, WEEK_DAYS } from './util';
import {
  BACK_DAYS,
  afterBreak,
  E1_MAX_RIR,
  LIGHT_SHARE,
  atLoad,
  e1inv,
  bestFit,
  fitE,
  FIT_MAX_RTF,
  jumpCap,
  lighter,
  offTarget,
  rtfAt,
  sameRR,
  workLoad,
  TREND_DAYS,
  EARLY_SESSIONS,
  RIR_CALL_TOP,
  e1At,
  BACK_RIR,
  CLEARLY_OFF,
  FATIGUE_RIR,
  lighterSets
} from './formulas';
import { KIN_UNI, isCompound, loadMode, noE1, onMachines, patternOf, rackKind } from './library';
import { wordedIn } from './askwords';
import {
  BIG_STEP_REPS,
  heavierLoadIn,
  incOfIn,
  lighterLoadIn,
  halfUpIn,
  loadGridIn,
  lowerToIn,
  nearestLowerIn,
  offGrid,
  progStepIn,
  rackStepIn,
  snapUnitIn,
  unitGridIn,
  unitOfIn
} from './loadsteps';
import { bwRefLoadIn } from './setread';
import { builtOn, countedAt, triedAt } from './usual';
import {
  BACK_OFF,
  badDay,
  buildingTo,
  doneUnder,
  loweredAfterStep,
  noneReached,
  stuckRun,
  tooBig,
  tooHeavy,
  triesOf
} from './nextload';
import type { Try } from './nextload';

/* ---------- the engine's conventions ----------
   Each is a convention (docs/EVIDENCE.md), named once here and read by the
   rule it belongs to, below. */

/** Reps maxed where the load cannot go up (the heaviest load available, a fixed load, bodyweight alone): every set past the top by REPS_MAXED.share of it, at least REPS_MAXED.min reps, is told to make each rep harder instead. */
const REPS_MAXED = { min: 3, share: 0.4 } as const;
/** A hold on a deload or a lighter day: about this share of last time's seconds (a convention; its words say "about two thirds"). */
const LIGHT_HOLD = 2 / 3;
/** A rep range narrower than this is a fixed-rep plan (5 x 5): the load steps up whatever the step costs. */
export const FIXED_RANGE = 3;
/** Reps built before a large step: up to BUILD_PAST.share of the top of the range past it, at least BUILD_PAST.min. */
export const BUILD_PAST = { min: 2, share: 0.25 } as const;
/** The most reps built at a load whose next step is too big, before each rep is made harder instead: as far as an estimate reads. */
export const BUILD_TOP = FIT_MAX_RTF;
/** A first session borrowed from a close variation: one trained in the last KIN.days days, its estimate times KIN.compound or KIN.isolation, to err light. */
export const KIN = { days: 120, compound: 0.8, isolation: 0.9 } as const;
/* ---------- progression suggestion ---------- */
/* Double progression. Returns text (the full sentence, used on the Today
   preview), plus last/target (the same thing split into two lines for the
   logger) and tgt, a small object the logger uses to score the session live:
   {kind:'reps', w, total} means beat `total` reps at load w;
   {kind:'load', w, repMin} means hit repMin+ reps in every set at the new load w. */
/* A lighter day or a deload is worked out from the normal day's
   prescription: 90% of the load the normal day
   would ask for (or of last time's working load, if lower), in whole steps,
   with grey reps at the bottom of the range.
   90% of last time's top load at last time's reps would ask about 125 after
   140 x 4, 3, 3 (normal day: drop to 122.5), and after 100 x 15 one tap would
   log 90 x 15 on a "3 or more in reserve" day. Injury, a first session and timed holds keep their own lines. */
/** How a suggestion is asked for: for a past session's date (`before`), as a deload, or as a lighter day, one eased
    back into after an injury (Ease Back In) among them; `backOff`, about 10% lighter where the lift has stalled. */
type SuggestOpts = {
  before?: string | null | undefined;
  deload?: boolean | undefined;
  light?: boolean | undefined;
  ease?: boolean | undefined;
  backOff?: boolean | undefined;
};
/** A lighter session's name in the engine's lines: a deload, a lift easing back after an injury, else a lighter day. */
const lightWord = (o: SuggestOpts): string => (o.deload ? 'Deload' : o.ease ? 'Ease Back In' : 'Lighter Day');

/** What suggestCore works out once for a lift and hands to each of its cases in turn. */
interface SuggestCtx {
  ex: ExerciseLike;
  exId: string;
  plan: Plan;
  opts: SuggestOpts;
  T: string;
  all: Exposure[];
  every: Exposure[];
  exps: Exposure[];
  done: Exposure[];
  seen: Exposure[];
  inRR: boolean;
  injM: string | null;
  last: Exposure;
  ws: ExPoint[];
  stx: Partial<LiftBests>;
  top: number;
  step: number;
  noAdd: boolean;
  abW: boolean;
  cap: number | null;
  atCap: boolean;
  capW: (w: number) => number;
  topPts: ExPoint[];
  planPts: ExPoint[];
  noHelp: boolean;
  lastR: number[];
  lastS: string;
  basis: string | null;
  prevBest: number | null;
  tgtRir: number;
  early: boolean;
  tp: ExPoint[];
  /** Its workouts since the last break as the next-load rules read them (nextload.ts), one with sets left out only where a set reached the range. */
  tries: Try[];
}

/* Days since a lift was last done, by its newest session of any kind up to
   the date being logged. */
export function daysOffIn(M: Model, exId: string, opts?: SuggestOpts | null): number {
  const T = opts && opts.before && isDate(opts.before) ? opts.before : M.today();
  const xs = (IDXIn(M).byEx[exId] || []).filter(x => x.date <= T);
  if (!xs.length) return 0;
  return daysBetween(xs[xs.length - 1].date, T);
}

/* A lift is back after a break (BACK_DAYS) until a session since the break
   sets its target: the length of the break, from its session before it to
   the first after it, or to the date being logged when nothing came after;
   else 0. The first session back is the lift's new start and sets the next
   target, so the lift stops being back once it is done, unless it was
   done lighter (a Lighter day or a deload, tapped on coming back), so the
   session after it does not ask for the load from before the break. */
export function backDaysIn(M: Model, exId: string, plan: Plan, opts: SuggestOpts): number {
  const T = opts.before && isDate(opts.before) ? opts.before : M.today();
  // After a long break the lift starts fresh, so only its sessions since are a way back from anything.
  const all = sinceLongBreakOnIn(M, exId, liftReadIn(M, exId, T), T);
  /* A lift trained in two rep ranges restarts each on its own first session
     back (else a light day eased after a break ends the heavy day's return
     too, and the heavy day's first session back asks for the load from
     before the break). The break is read from the sessions
     in the plan's range when that range is in use, as the target is
     (suggestCoreIn), and from all of them otherwise. */
  const want: [number, number] = [+plan.repMin, +plan.repMax];
  const xs = rangeInUse(
    all.filter(x => !offTarget(x)),
    want
  )
    ? all.filter(x => sameRR(x.rr, want))
    : all;
  if (!xs.length) return 0;
  // The break's length is the time the lift was off, another machine's sessions filling the rest (liftOffIn).
  const last = xs[xs.length - 1];
  if (brokeAfterIn(M, exId, last, T)) return liftOffIn(M, exId, last.mk, last.date, T);
  for (let i = xs.length - 1; i > 0 && offTarget(xs[i]); i--)
    if (brokeAfterIn(M, exId, xs[i - 1], xs[i].date)) return liftOffIn(M, exId, xs[i].mk, xs[i - 1].date, xs[i].date);
  return 0;
}

/* A close variation's rack spacing is borrowed for a lift with no sessions of its own (its dumbbells are likely the
   same rack) only when both are in one unit: a spacing read in lb (5 lb) is no step of kg's dumbbells, so a lift in the
   other unit from its variation starts on its own equipment's steps, as it would with every lift in its unit. */
/** The rack spacing a lift with no sessions borrows from a close variation `kin`, or null when it has none to borrow. */
function kinRackStepIn(M: Model, ex: ExerciseLike, kin: ExerciseLike): number | null {
  return rackKind(ex) && rackKind(kin) && liftUIn(M, kin) === UIn(M) ? rackStepIn(M, kin) : null;
}

/** What to lift next for one exercise on a plan, in words and numbers. */
export function suggestIn(M: Model, exId: string, plan: Plan, opts?: SuggestOpts | null): Suggestion {
  M = liftModelIn(M, EXIn(M, exId));
  return wordedIn(M, EXIn(M, exId), plan, askIn(M, exId, plan, opts));
}

/* Back from an injury with Ease Back In (model.ts easingIn): a lift that loads the area starts its first session since
   lighter (half the sets, about 90%), unless the session already is a deload or a lighter day. */
/** Whether lift `exId` starts lighter as it eases back after an injury, on the session's date or today. */
export function easesBackIn(M: Model, exId: string, opts?: SuggestOpts | null): boolean {
  return !(opts?.deload || opts?.light) && !!easingIn(M, EXIn(M, exId), opts?.before || M.today());
}

/** A lift as a session begins it: whether it eases back (above), its plan, at its lighter sets then, and what it is asked.
    The workout, Today, Stats and the coach all ask here, so they say one target. A deload's fewer sets are the caller's. */
export function askForIn<P extends Plan>(
  M: Model,
  exId: string,
  plan: P,
  opts?: SuggestOpts | null
): { ease: boolean; plan: P; sg: Suggestion } {
  const ease = easesBackIn(M, exId, opts);
  const p = ease ? { ...plan, sets: lighterSets(+plan.sets) } : { ...plan };
  return { ease, plan: p, sg: suggestIn(M, exId, p, ease ? { ...opts, light: true, ease: true } : opts) };
}

/** Whether an ask is at more load than the lift's last working load, less help on an assisted lift: what a screen reads
    before it says a lift is due more load, so none says it beside a target at the same load. */
export const raisesLoad = (a: Ask): boolean => a.w != null && a.top != null && a.w > a.top + EPS_SAME;

/** The load of a lighter day, a deload or a first session back on a lift whose working load is `w0`: LIGHT_SHARE of what is lifted, as a load the lifter can make. */
function easedLoadIn(M: Model, ex: ExerciseLike, plan: Plan, w0: number): number {
  const step = incOfIn(M, ex, plan);
  const bl = bwRefLoadIn(M, ex);
  /* Assisted: LIGHT_SHARE of the lifted load means more help, rounded up to the
     machine's step so it never lands back on the full load; with no weigh-in
     to read the lifted load from, the help goes up by the share the load
     would go down (2 - LIGHT_SHARE times it). */
  const hs = step > 0 ? inUnitIn(M, step) : DEFAULT_STEP[UIn(M)];
  const dw = ex.assist
    ? -kgOfIn(
        M,
        Math.ceil(inUnitIn(M, bl > 0 ? bl - (w0 + bl) * LIGHT_SHARE : -w0 * (2 - LIGHT_SHARE)) / hs - EPS) * hs
      )
    : ex.bw
      ? (w0 + bl) * LIGHT_SHARE - bl > 0
        ? lighterLoadIn(M, ex, plan, w0, (w0 + bl) * LIGHT_SHARE - bl)
        : 0
      : lighterLoadIn(M, ex, plan, w0, w0 * LIGHT_SHARE);
  return w0 > 0 || ex.assist ? dw : w0;
}

/* What to lift next for one exercise on a plan: the normal prescription
   (coreAskIn), or a lighter day, a deload, or a lift back after a break
   worked out from it (above). A close variation's start, a lighter one, is
   given only when it set a load. */
/** What suggestIn words: the ask, on a load the lifter can make. */
function askIn(M: Model, exId: string, plan: Plan, opts?: SuggestOpts | null): Ask {
  opts = opts || {};
  const ex = EXIn(M, exId);
  const off = !(opts.deload || opts.light) && !ex.timed ? backDaysIn(M, exId, plan, opts) : 0;
  const back = off > BACK_DAYS;
  if (!(opts.deload || opts.light || back) || ex.timed) {
    const core = coreAskIn(M, exId, plan, opts);
    // The load lifted earlier today is asked as it was, in the unit it was logged in (not 60 kg read as 135 lb).
    return core.same ? core : snapUnitIn(M, ex, plan, core);
  }
  const base = coreAskIn(M, exId, plan, { ...opts, deload: false, light: false, backOff: false });
  /* A close variation's first session on a Lighter day or deload: 90% of the start, like any lighter day; back after a
     long break, said as the time away, as its first session is. */
  if (base.kin && base.w != null && base.w > 0) {
    const ks = !gymRackIn(M, ex, plan) ? kinRackStepIn(M, ex, EXIn(M, base.kin)) : null;
    const lw = ks
      ? kgOfIn(M, Math.floor(inUnitIn(M, base.w * LIGHT_SHARE) / inUnitIn(M, ks) + EPS) * inUnitIn(M, ks))
      : lighterLoadIn(M, ex, plan, base.w, base.w * LIGHT_SHARE);
    return {
      ...base,
      w: lw,
      lastR: Array<number>(Math.max(1, +plan.sets || 1)).fill(+plan.repMin),
      lastW: lw,
      why: { k: 'kin', light: lightWord(opts) }
    };
  }
  if (!base.last || base.w == null) return base;
  // Never above last time's working load either: after 25 lb x 12 the normal day may ask 30, and a deload at 25 is not lighter.
  const w = easedLoadIn(M, ex, plan, base.top != null ? Math.min(base.w, base.top) : base.w);
  // Grey reps at the bottom of the range: at about 90% of the load that is 3 or more in reserve for anyone in the range last time.
  const n = Math.max(1, (base.lastR || []).length || +plan.sets || 1);
  /* An injury flag keeps these rules: the lift is held at or below the
     lower of last time's load and the day's or the return's, in the injury's
     words, nothing to beat. Returning first, the flag would let a flagged
     bench back after six weeks ask its 195 from before the break, and on a
     Lighter day or deload keep flagged lifts at full loads while the others
     drop to about 90%. */
  if (base.inj) {
    const lw = Math.min(base.w, w);
    return snapUnitIn(
      M,
      ex,
      plan,
      {
        ...base,
        w: lw,
        ...(lw < base.w - EPS ? { lastR: Array<number>(n).fill(+plan.repMin), lastW: lw } : {}),
        ...(back ? { back: Math.round(off / WEEK_DAYS) } : {})
      },
      true
    );
  }
  return snapUnitIn(
    M,
    ex,
    plan,
    {
      top: base.top,
      prev: base.prev,
      prevOff: base.prevOff,
      w,
      why: opts.deload || opts.light ? { k: 'light', name: lightWord(opts) } : { k: 'back' },
      lastR: Array<number>(n).fill(+plan.repMin),
      lastW: w,
      basis: base.basis,
      last: base.last,
      tgt: null,
      ...(back ? { back: Math.round(off / WEEK_DAYS) } : {})
    },
    true
  );
}

/* Whether the plan's rep range is in use for a lift: the lift was
   trained for no more than the trend window (TREND_DAYS) since the range's newest
   full session. A lift on two days at two ranges then reads each from its own
   sessions; a range left for another while training went on (a lift back on
   8-12 after months on 5-8), or never logged, reads them all. A break of more
   than four weeks (afterBreak) is time not trained, so it does not count
   toward the window, and a range trained just before a break is still its
   own after it (counting the break, a heavy day six weeks off would read
   the light day's eased session as its start). The target
   (suggestCoreIn) and the return after a break (backDaysIn) read it alike. */
function rangeInUse(full: readonly Exposure[], want: readonly [number, number]): boolean {
  const last = full.filter(x => !!x.rr && x.rr[0] === want[0] && x.rr[1] === want[1]).pop();
  if (!last) return false;
  let prev: Exposure = last,
    span = 0;
  for (const x of full) {
    if (x.date <= last.date) continue;
    if (!afterBreak(prev, x.date)) span += daysBetween(prev.date, x.date);
    prev = x;
  }
  return span <= TREND_DAYS;
}

/* Two sessions of a lift on one day (V's ruling of 2026-11-02, "match the morning"). A
   lift's sessions on one day are read as one: the day's best stands for it (the heavier working load, then more
   reps at it, the later on a tie), so the next day's target comes from the better of a morning and an evening,
   not simply the later one, and a second session the same day does not step up from the first (bench 140 x 10 x 3
   at 8:00 asking 145 at 17:00). */
/** The lift's readings with one a day: on a day with more than one, the best of them, in date order. */
function oneADay(xs: Exposure[] | undefined, repMin: number): Exposure[] | undefined {
  if (!xs || xs.length < 2) return xs;
  const score = (x: Exposure): [number, number] => {
    const w = builtOn(x, repMin);
    return [w, triedAt(x, w).reduce((t, p) => t + p.r, 0)];
  };
  const out: Exposure[] = [];
  for (const x of xs) {
    const prev = out[out.length - 1];
    if (!prev || prev.date !== x.date) {
      out.push(x);
      continue;
    }
    const [a0, a1] = score(prev),
      [b0, b1] = score(x);
    if (b0 > a0 + EPS_SAME || (Math.abs(b0 - a0) <= EPS_SAME && b1 >= a1)) out[out.length - 1] = x;
  }
  return out;
}
/* A second session of a lift on a day it was already done in full: the same load and reps as the day's best
   session so far, no step up, nothing set to beat (a load progresses across days, not within one; the lifter
   can still type more). The next day reads the day's sessions as one (oneADay). Only for a session asked for on
   its date (opts.before: one being started or logged, and Today's card for the session Start would begin); a
   lift's next session elsewhere (Stats) is a later day, so the day's best sets it there. */
function sgSameDayIn(M: Model, C: SuggestCtx): Ask | null {
  const { ex, last, T, top, planPts, lastR, lastS, basis, opts, plan } = C;
  if (!opts.before || last.date !== T || !(planPts.length > 0)) return null;
  /* Earlier that day in another rep range (a heavy morning, a light evening), or in one not on record (an import):
     that range's own rules read it. */
  if (!(last.rr && sameRR(last.rr, [+plan.repMin, +plan.repMax]))) return null;
  const sets = last.pts.map(p => `${typedLabelIn(M, ex, p.w, p.u)}×${p.r}`).join(', ');
  return {
    top,
    w: top,
    why: { k: 'same', sets, today: T === M.today() },
    lastR,
    basis,
    last: lastS,
    tgt: null,
    same: true
  };
}

/* The workouts a lift held at its weight (holdsIn) repeats, the last of them. Each is one the lifter did as they chose:
   not one the app made lighter (a deload, a lighter day, easing back in), nor one held back for an injury, nor the first
   after a break at the lighter load the app asked for then, done as asked. So a break or a light week never becomes the
   weight it stays at, while a load the lifter goes down to by themselves is theirs, and is repeated. */
function repeatsIn(M: Model, ex: ExerciseLike, plan: Plan, all: Exposure[]): Exposure[] {
  const want: [number, number] = [+plan.repMin, +plan.repMax];
  const own = all.filter(x => !x.deload && !x.light && !x.held);
  const inRange = rangeInUse(own, want) ? own.filter(x => sameRR(x.rr, want)) : own;
  const xs = oneADay(inRange, want[0]) ?? [];
  const back = xs[xs.length - 1],
    before = xs[xs.length - 2];
  if (before && back && brokeAfterIn(M, ex.id, before, back.date)) {
    const was = builtOn(before, want[0]),
      w = builtOn(back, want[0]);
    const less = easedLoadIn(M, ex, plan, was);
    // On a hold, or a lift done at bodyweight alone, the app asked for less time or fewer reps at the same load.
    const eased = ex.timed || (w >= less - EPS_SAME && (w < was - EPS_SAME || less >= was - EPS_SAME));
    if (eased && !triedAt(back, w).some(p => p.missed || (!ex.timed && p.r < want[0]))) return xs.slice(0, -1);
  }
  return xs.length ? xs : all;
}

/* A lift held (holdsIn): those sets at that load, with nothing to beat. An injury, a lighter day and the first session
   back after a break come first, as for any lift. */
function sgHeldIn(M: Model, C: SuggestCtx): Ask | null {
  const { exId, plan, last, top, lastS, basis } = C;
  if (!holdsIn(M, exId)) return null;
  return { top, w: top, ...heldIn(M, last, +plan.repMin), basis, last: lastS, tgt: null };
}
/** What every lift held is asked: the reps of the workout it repeats, and why. */
const heldIn = (M: Model, x: Exposure, repMin?: number): { why: Why; lastR: number[] } => ({
  why: { k: 'held', all: !pushesIn(M) },
  lastR: lastOf([x], x, () => '', M.today(), repMin).lastR
});

/** The normal ask of one lift, whatever the day, in words and numbers. */
export function suggestCoreIn(M: Model, exId: string, plan: Plan, opts?: SuggestOpts | null): Suggestion {
  M = liftModelIn(M, EXIn(M, exId));
  return wordedIn(M, EXIn(M, exId), plan, coreAskIn(M, exId, plan, opts));
}

/* The load engine's prescription for one lift, in its cases, each below and
   tried in order. A lift with
   sessions has them under its id in IDX (byEx); with none, every, all, seen
   and exps are absent, and the first of the cases answers. */
/** What suggestCoreIn words: the ask of the first case that fits. */
function coreAskIn(M: Model, exId: string, plan: Plan, opts?: SuggestOpts | null): Ask {
  opts = opts || {};
  /* opts.before: the date of a past session being logged. Only what was
     logged up to that date counts, so a workout entered after later ones
     gets the target and "Last" it would have had on the day. */
  const T = opts.before && isDate(opts.before) ? opts.before : M.today();
  const every = IDXIn(M).byEx[exId];
  // Since a new machine or gym, if one is marked (liftReadIn): with none since, it is a first session.
  const read = every ? liftReadIn(M, exId, T) : every;
  /* And since the lift's last long break: with none since, it starts fresh, as a first session, saying the
     time away (away, in days, from its last session before). */
  const all = read ? sinceLongBreakOnIn(M, exId, read, T) : read;
  // The time away is the lift's, another machine's sessions filling it (liftOffIn).
  const lastRead = read && read.length ? read[read.length - 1] : null;
  const away = lastRead && all && !all.length ? liftOffIn(M, exId, lastRead.mk, lastRead.date, T) : 0;
  const ex = EXIn(M, exId);
  const injM = exInjuryIn(M, ex);
  // The last full session sets the target: not one done lighter, nor one short of its usual (V's one rule). If there is nothing else, use them.
  const full = all ? all.filter(x => !offTarget(x)) : [];
  /* The same lift can sit on two days with different rep ranges (heavy 4-6,
     light 10-12). Each day progresses from its own sessions in its own range.
     That holds while the range is in use: the newest session in it
     within the trend window (42 days) of the newest full session. A range not
     used lately (a lift back on 8-12 after months on 5-8) or never logged
     reads every full session, so the newest load is the starting point.
     Sessions with no range on record (saved before r13, imported or demo) go
     along with the range when it is in use. */
  const want: [number, number] = [+plan.repMin, +plan.repMax];
  const inRR = rangeInUse(full, want);
  const fullRR = inRR ? full.filter(x => sameRR(x.rr, want)) : [];
  const exps =
    all && all.length && !injM && holdsIn(M, exId)
      ? repeatsIn(M, ex, plan, all)
      : oneADay(all && all.length ? (fullRR.length ? fullRR : full.length ? full : all) : all, want[0]);
  /* The same sessions with those short of their usual (V's one rule):
     a short session sets no target, but it was done, so a case that reads
     the session before last time's (two sessions under the range in a row,
     reps rising after a step) reads it among these. */
  const done =
    oneADay(
      all && all.length
        ? fullRR.length
          ? all.filter(x => !lighter(x) && sameRR(x.rr, want))
          : full.length
            ? all.filter(x => !lighter(x))
            : all
        : [],
      want[0]
    ) ?? [];
  const seen = oneADay(inRR && all ? all.filter(x => sameRR(x.rr, want)) : all, want[0]);
  /* Ab work on bodyweight with no load ever added (a hanging leg raise, a
     crunch) progresses by reps, then harder reps (from the third
     review: a leg raise at 15 reps was told "BW+2.5 for 10+"). Once a load
     has been logged, it progresses like any loaded lift. */
  /* Every bodyweight lift never done with added load, not only ab work
     (else push-ups done on bodyweight for 6 weeks are asked for BW+10 every
     session and counted as missed targets). A load typed once makes it a
     loaded lift. Read from the whole log in any range, and so for a hold too
     (read from its range's sessions alone, a plank loaded on its heavy day
     would pass for one never loaded). */
  const noAdd = !!ex.bw && !ex.assist && !(all || []).some(x => x.pts.some(p => p.w > EPS_SAME));
  /* The first 3 sessions of a lift find its load (a convention): the
     cap on a jump is 25% there, so a first guess well under what the
     lifter can do moves up by what the estimate allows, not a step at a
     time; a set rated RIR_CALL_TOP or more in reserve is read as
     E1_MAX_RIR, which errs low, so from such sets it moves about a step a
     session. A lift's first
     sessions are counted since its last break or New machine or gym (all
     is read from that mark), whatever their rep range (counted in the plan's
     range only, a bench with 11 sessions whose range changed would be allowed
     25%, 200 to 240, where 10% gives 220). */
  let since = (all ?? []).length - 1;
  while (all && since > 0 && !brokeAfterIn(M, exId, all[since - 1], all[since].date)) since--;
  const early = !!all && all.length - since <= EARLY_SESSIONS;
  /* Its workouts since then as the next-load rules read them, one short of its usual among them: a bad day is one of the
     workouts a load is found too heavy by. */
  const tries = triesOf(done, plan, all?.[since]?.date ?? '', x =>
    ex.timed ? Math.max(...x.pts.map(p => p.w)) : builtOn(x, +plan.repMin)
  );
  if (ex.timed) return suggestTimedIn(M, ex, plan, exps, opts, injM, seen, noAdd, away, early ? [] : tries);
  if (!every || !all || !seen || !exps || !exps.length) return sgFirstIn(M, ex, plan, T, injM, away);
  const last = exps[exps.length - 1],
    ws = last.pts;
  const stx: Partial<LiftBests> = all.length < every.length ? statsUpToIn(M, exId, all) : IDXIn(M).exStats[exId] || {};
  const top = builtOn(last, +plan.repMin);
  const step = incOfIn(M, ex, plan, top);
  const abW = ['abs', 'obliques'].includes(ex.primary);
  // Heaviest available load (top of the stack or rack), if set.
  const cap = capOfIn(M, ex, plan, top);
  /* An assisted lift at no help is at the most the machine gives (not
     "take 2.5 kg of help off" at BW, BW+2.5): reps, as at
     the heaviest load of a rack. */
  const noHelp = !!ex.assist && top >= -EPS;
  const atCap = atCapOfIn(M, ex, plan, top, cap) || noHelp;
  const capW = (w: number): number => (cap != null ? Math.min(w, cap) : w);
  // Only the sets at the top load decide progression: ramp-up sets at lighter
  // loads would otherwise block every load increase unless they also reached repMax.
  // As tried, a missed set among them with its 0 reps (triedAt).
  const topPts = triedAt(last, top);
  /* The planned sets among them decide a step, as they set the rep target
     (tp, below): a set past the plan's count is left out (else 80 x 10 x 4
     and a fifth set of 8 hold the load and ask 41+ reps over 4). */
  const planPts = topPts.slice(0, Math.max(1, +plan.sets || topPts.length));
  const L0 = lastOf(seen, last, p => `${typedLabelIn(M, ex, p.w, p.u)}×${p.r}`, M.today(), +plan.repMin);
  const lastR = L0.lastR,
    lastS = L0.line,
    basis = L0.basis;
  const prevBest = stx.best == null ? null : stx.best;
  /* Injured area: no target to chase, load capped at last time, and a reminder
     to stop short. No target is set, so nothing in this session reads as
     "beaten" or "missed". */
  if (injM)
    return {
      top,
      prev: L0.prev,
      prevOff: L0.prevOff,
      w: top,
      why: { k: 'injury' },
      lastR,
      lastW: L0.lastW,
      basis,
      last: lastS,
      tgt: null,
      inj: injM
    };
  /* A lighter day is a one-day deload: lighter loads, 3 or more in
     reserve, half the sets, no target. suggest() works it out from this
     function's normal prescription. */
  /* Recalibrate when every top set was logged with RIR at least 2 above the
     target. It uses the same e1() estimate as everything else,
     and the new load is what leaves the middle of the rep range at the target
     RIR. It moves in whole steps from the last load, so machine stacks with odd
     offsets stay on real pin positions, and never jumps more than 10% (see
     jumpCap). A set called past 4 RIR is read as 4 here only, which errs low. */
  const tgtRir = +plan.rir || 0;
  /* The reps a target is set from: last time's sets at the working load over the plan's sets, as done (V
     2026-11-04: "practical, realistic, helpful, not confusing"). One set under the range read as the bottom of it
     would make 185 x 10, 10, 5 (25 reps) ask more than 185 x 10, 9, 8 (27), "Beat 28 ... (a set
     under 8 counts as 8)". The grey reps of the next session still show the bottom of the range for that one set
     (repFloor in analytics.ts), so one bad set is not next time's plan. Sets the app raised are among them (countedAt). */
  const counted = countedAt(last, top);
  const tp = counted.slice(0, Math.max(1, +plan.sets || counted.length));
  const C: SuggestCtx = {
    ex,
    exId,
    plan,
    opts,
    T,
    all,
    every,
    exps,
    done,
    seen,
    inRR,
    injM,
    last,
    ws,
    stx,
    top,
    step,
    noAdd,
    abW,
    cap,
    atCap,
    capW,
    topPts,
    planPts,
    noHelp,
    lastR,
    lastS,
    basis,
    prevBest,
    tgtRir,
    early,
    tp,
    tries
  };
  // The sets of the session shown as Last, for the Last column in the session: each case's result carries them.
  const usual =
    sgSameDayIn(M, C) ||
    sgHeldIn(M, C) ||
    sgAfterReturnIn(M, C) ||
    sgEasyIn(M, C) ||
    sgPastRangeIn(M, C) ||
    sgTooHeavyIn(M, C) ||
    sgStuckIn(M, C) ||
    sgNoStep(C) ||
    sgTopOfRangeIn(M, C) ||
    sgBadDay(C) ||
    sgReps(C);
  const res = (opts.backOff && sgBackOffIn(M, C, usual)) || usual;
  // A target for every set counts no fewer sets than last time's, as one of reps in total does.
  const tgt = res.tgt && res.tgt.kind === 'load' ? { ...res.tgt, n: tp.length } : res.tgt;
  return res.last ? { ...res, tgt, prev: L0.prev, prevOff: L0.prevOff, lastW: L0.lastW } : { ...res, tgt };
}

/* The way back after a break (V's decision 1 of 2026-10-27). The first session back
   asks about LIGHT_SHARE of the load from before the break with BACK_RIR or
   more in reserve (suggestIn). Until the lift is back at that load, each
   full session's next load is what that session's own estimate gives for
   the lift's usual reps (the middle of its sets at its load before the
   break) at the planned reserve, in whole steps on its rack or plates (or
   the step in the unit on screen, unitGridIn), never past the load from
   before the break; when that is no more than the current load, the usual
   cases below decide, which never lower a load done as asked. Once a
   session since the break is done at that load, the usual rules alone. On
   the first session back a set left unrated reads as BACK_RIR in reserve,
   what it asked, here as in the next sets (nextSetsIn). Done as asked: every
   planned set at its load reached the bottom of the range; a session under
   it is read by the usual cases. Run on the session after the return only,
   the usual one step at the top of the range would take over from the second
   session and keep a full-strength lifter at 175 x 9 for weeks, never back to
   185. No study gives a per-session rate of return for trained
   lifters, so the climb is a convention (docs/EVIDENCE.md, Back after a
   break, Loads going up). */
function sgAfterReturnIn(M: Model, C: SuggestCtx): Ask | null {
  const { ex, plan, all, exps, last, top, cap, planPts, lastR, lastS, basis, prevBest, tgtRir } = C;
  if (C.injM || C.noAdd || ex.assist || noE1(ex) || !(top > 0)) return null;
  // The first session after the lift's latest break up to its last full session (all is read since a New machine or gym).
  const i = all.indexOf(last);
  let j = i;
  while (j > 0 && !brokeAfterIn(M, C.exId, all[j - 1], all[j].date)) j--;
  if (j < 1) return null;
  // The load from before the break: the last full session before it that the target reads (exps).
  const pre = exps.filter(x => x.date < all[j].date).pop();
  if (!pre) return null;
  const preTop = builtOn(pre, +plan.repMin);
  const backAt = all.slice(j, i + 1).filter(x => x.topW >= preTop - EPS_SAME);
  if (backAt.length) {
    /* Back at the load from before the break in this session alone, at fewer
       of the planned sets (the next sets moved up within it: 165, 175, 185 x
       8): every planned set at that load next, for the fewest reps done
       there, then the usual rules (V's choice of 2026-10-27; else the reps
       target asks to beat 8 reps in one set with three planned). */
    const at = triedAt(last, top);
    const fewest = Math.min(...at.map(p => p.r));
    if (
      backAt.length > 1 ||
      backAt[0] !== last ||
      !(top >= preTop - EPS_SAME) ||
      at.length >= +plan.sets ||
      at.some(p => p.missed) ||
      !(fewest >= +plan.repMin)
    )
      return null;
    return {
      top,
      w: top,
      why: { k: 'returned', reps: fewest },
      lastR,
      basis,
      last: lastS,
      tgt: { kind: 'load', w: top, repMin: fewest, prevBest }
    };
  }
  if (triedAt(last, top).some(p => p.missed || p.r < +plan.repMin)) return null;
  const bw = bwRefLoadIn(M, ex);
  if (ex.bw && !(bw > 0)) return null;
  const est =
    bestFit(planPts, p => {
      const q = p.rir != null ? p.rir : i === j ? BACK_RIR : p.rq;
      return q == null ? q : Math.min(q, E1_MAX_RIR);
    })?.est ?? 0;
  if (!(est > 0)) return null;
  // The reps the lift was done for before the break: the middle of its sets at that session's load.
  const rs = pre.pts
    .filter(p => Math.abs(p.w - preTop) < EPS_SAME)
    .map(p => p.r)
    .sort((a, b) => a - b);
  if (!rs.length) return null;
  const preR = Math.max(+plan.repMin, Math.min(+plan.repMax, rs[Math.floor((rs.length - 1) / 2)]));
  const want = Math.min(loadForIn(M, ex, est, preR, tgtRir), preTop);
  const up = heavierLoadIn(M, ex, plan, top, cap != null ? Math.min(want, cap) : want);
  if (up == null) return null;
  const g = unitGridIn(M, ex, plan, top, up, true);
  const nw = g == null ? up : g > top + EPS_SAME ? g : null;
  if (nw == null) return null;
  return {
    top,
    w: nw,
    why: { k: 'returning', reps: preR, to: preTop },
    lastR,
    basis,
    last: lastS,
    tgt: { kind: 'load', w: nw, repMin: +plan.repMin, prevBest }
  };
}

/** The load, as typed (kg), that the lift's estimate fits to `reps` with `spare` in reserve, moving no more than `most` with its bodyweight share. */
function loadForIn(M: Model, ex: ExerciseLike, est: number, reps: number, spare: number, most = Infinity): number {
  return Math.min(e1inv(est, reps + Math.min(spare, E1_MAX_RIR)), most) - bwRefLoadIn(M, ex);
}

/* No history yet: an injury note, a start from a close variation, or the first-time line. */
function sgFirstIn(M: Model, ex: ExerciseLike, plan: Plan, T: string, injM: string | null, away: number): Ask {
  /* An assisted lift's help is the lifter's to set the first time (the text
     says so): with none shown, a set ticked untyped is one Finish asks about,
     where a help of 0 shown saved it at full bodyweight, and the next
     session, with help typed, read as lighter. Bodyweight alone is a bodyweight lift's start. */
  const w0 = ex.bw && !ex.assist ? 0 : null;
  const none = { lastR: [], last: '', tgt: null };
  if (injM) return { w: w0, why: { k: 'injury' }, ...none, inj: injM };
  const kin = !ex.bw ? kinStartIn(M, ex, plan, T) : null;
  /* Back after a long break, it is said as the time away, not as new; on a machine or equipment new to a lift done
     before, as the first time on it, by the name given it (390 C: no load from another machine compares; item
     171). The words after it are a first session's, since that is how it starts. The time away is kept on the
     ask for the screens (away). */
  const d = M.s.draft;
  const newMachine =
    !away && !!d && d.ex.some(b => b.exId === ex.id && b.nw) && (IDXIn(M).byEx[ex.id] || []).some(x => x.date <= T);
  const on = newMachine
    ? { on: newMachineNameIn(M, ex.id) || (onMachines(ex) ? 'a new machine' : 'new equipment') }
    : {};
  const was = away ? { away } : {};
  if (kin) return { ...was, w: kin.w, why: { k: 'kin', ...on }, ...none, kin: kin.ex.id };
  return { ...was, w: w0, why: { k: 'first', ...on }, ...none };
}

/* Every top set 2 or more over the target reserve: the load from the estimate.
   Every top set has a RIR here (the test below), as the ! say. */
function sgEasyIn(M: Model, C: SuggestCtx): Ask | null {
  const { ex, plan, top, step, noAdd, atCap, capW, topPts, planPts, lastR, lastS, basis, prevBest, tgtRir, early } = C;
  /* A bodyweight lift with no weigh-in has no total load for the estimate to
     read (BW+5 x 10 is not a 5 kg lift), so its load is
     never set from one. */
  if (
    step > 0 &&
    !atCap &&
    !noAdd &&
    !noE1(ex) &&
    !(ex.bw && !(bwRefLoadIn(M, ex) > 0)) &&
    planPts.length &&
    planPts.every(p => p.rir != null && p.rir >= tgtRir + CLEARLY_OFF && p.r >= plan.repMin)
  ) {
    // Every point here has a rating: the condition above reads p.rir != null for each.
    const est = bestFit(topPts, p => Math.min(p.rir!, E1_MAX_RIR))?.est ?? null;
    const bwNow = bwRefLoadIn(M, ex);
    const topLoad = top + bwNow;
    if (est != null && topLoad > 0) {
      const mid = Math.round((+plan.repMin + +plan.repMax) / 2);
      const want = loadForIn(M, ex, est, mid, tgtRir, topLoad * jumpCap(ex, topLoad, early));
      let k = Math.floor((want - top) / step + EPS_SAME);
      /* Every set at 5 or more in reserve, the top of the scale: the estimate
         is a floor, so at least one real step, even past the cap (else 20 lb
         curls at 5+ in reserve are asked to build reps for weeks, a 5 lb
         dumbbell step being more than the cap allows). */
      const easy5 = planPts.every(p => p.rir! >= RIR_CALL_TOP);
      if (k < 1 && easy5) k = 1;
      /* From a load off a rack read from its spacing: the heaviest of
         its weights the estimate allows, the next one up at least when every
         set was 5 or more in reserve (12 lb to 15). */
      const onR = offGrid(M, ex, plan, top) != null;
      const rk = onR ? (heavierLoadIn(M, ex, plan, top, want) ?? (easy5 ? top + step : null)) : null;
      if (onR ? rk != null : k >= 1) {
        const nw = rk != null ? capW(rk) : ex.assist && top < 0 ? Math.min(0, top + k * step) : capW(top + k * step);
        /* The reserve said is that of the sets the rule read, the plan's (a set past them, at 0 in reserve, would make 4 read 3).
           Each has an RIR: the test above holds every one to a number. */
        const rr = r1(planPts.reduce((a, p) => a + p.rir!, 0) / planPts.length);
        return {
          top,
          w: nw,
          why: { k: 'easy', rir: rr },
          lastR,
          basis,
          last: lastS,
          tgt: { kind: 'load', w: nw, repMin: +plan.repMin, prevBest }
        };
      }
    }
  }
  return null;
}

/* Every top set 2 or more reps over the top of the range. */
function sgPastRangeIn(M: Model, C: SuggestCtx): Ask | null {
  const { ex, plan, top, step, noAdd, atCap, capW, topPts, lastR, lastS, basis, prevBest, tgtRir, early } = C;
  /* Well past the range: every top set at least 2 reps over repMax, which is
     what happens when the range is moved down (12s, then a 4 to 6 plan). One
     step a session would take weeks to reach a load that fits, so the same
     e1RM estimate the drop below the range uses sets the load for the middle
     of the new range at the target RIR, capped like a recalibration (jumpCap)
     and in whole steps. Above 12 reps there is no estimate, so the usual
     one step applies. */
  if (
    step > 0 &&
    !atCap &&
    !noAdd &&
    !noE1(ex) &&
    topPts.length &&
    topPts.every(p => p.r >= +plan.repMax + CLEARLY_OFF)
  ) {
    const est = bestFit(topPts, p => p.rq)?.est ?? null;
    const bwNow = bwRefLoadIn(M, ex);
    const topLoad = top + bwNow;
    if (est != null && topLoad > 0) {
      const mid = Math.round((+plan.repMin + +plan.repMax) / 2);
      const want = loadForIn(M, ex, est, mid, tgtRir, topLoad * jumpCap(ex, topLoad, early));
      const k = Math.floor((want - top) / step + EPS_SAME);
      const one = progStepIn(M, ex, plan, topLoad, top);
      // From a load off a rack read from its spacing: the heaviest of its weights the estimate allows, when more than the usual step.
      const onR = offGrid(M, ex, plan, top) != null;
      const rk = onR ? heavierLoadIn(M, ex, plan, top, want) : null;
      if (onR ? rk != null && rk - top > one + EPS_SAME : k >= 1 && k * step > one + EPS_SAME) {
        const nw = rk != null ? capW(rk) : ex.assist && top < 0 ? Math.min(0, top + k * step) : capW(top + k * step);
        const minR = Math.min(...topPts.map(p => p.r));
        return {
          top,
          w: nw,
          why: { k: 'past', reps: minR },
          lastR,
          basis,
          last: lastS,
          tgt: { kind: 'load', w: nw, repMin: +plan.repMin, prevBest }
        };
      }
    }
  }
  return null;
}

/* Too heavy (nextload.ts tooHeavy): the load the estimate of its last sets fits to the bottom of the range at the planned
   effort, in whole steps down from it, so a stack stays on real pins, and only ever lighter: where the estimate says the
   load fits, the sets were stopped early, and the usual rep target follows. Never under a load done in the range since
   the last break, unless reps were missed there after it (doneUnder): one bad workout after 185 x 8, 8, 8 goes back to
   185, not to the 170 its own sets come to. In a range not trained yet, and in a lift's
   first workouts, whose load is still being found, one workout with every set CLEARLY_OFF or more under is enough, but for
   one bad day at a load done in the range before
   (history at 5 x 5 under a 6 to 10 plan would ask for 122.5 x 16 reps over 3 sets, under the plan's own minimum). */
function sgTooHeavyIn(M: Model, C: SuggestCtx): Ask | null {
  const { ex, plan, tries, inRR, early, step, noAdd, tgtRir } = C;
  const a = tries[tries.length - 1],
    before = tries[tries.length - 2],
    lo = +plan.repMin;
  if (!a || !(step > 0) || noAdd || !a.under) return null;
  const finding =
    !inRR || (early && lo - a.best >= CLEARLY_OFF && !(before && a.w > before.w + EPS_SAME) && !badDay(tries, a.x));
  if (!finding && !tooHeavy(tries, lo)) return null;
  /* The estimate every other load is found with (fitE): read with e1, which gives none past 12 reps
     to failure, 100 x 12 x 3 at RIR 2 on 15 to 20 would have no estimate and hold at 100 where the same sets at
     RIR 0 drop, so rating more in reserve on a set three reps short would keep the load. */
  const est = bestFit(a.every, p => p.rq)?.est ?? null;
  // With every set missed there is nothing to read it from: back to the load before.
  const fits = est != null ? loadForIn(M, ex, est, lo, tgtRir) : before && before.w < a.w ? before.w : a.w;
  return lighterFor(C, a, downToIn(M, C, a.w, Math.max(fits, doneUnder(tries, a.w) ?? fits), finding));
}

/** The ask at the lighter load `w`, for a load workout `a` found too heavy; null with no lighter one. */
function lighterFor(C: SuggestCtx, a: Try, w: number | null): Ask | null {
  const { plan, lastR, lastS, basis, prevBest } = C;
  if (w == null) return null;
  return {
    top: a.w,
    w,
    why: { k: 'heavy', reps: a.best },
    lastR,
    basis,
    last: lastS,
    tgt: { kind: 'load', w, repMin: +plan.repMin, prevBest },
    down: true
  };
}

/** The heaviest load at or under `want` and under `w`, or null where the lift has none (or `want` is `w`): in whole steps while its load is being found (`whole`), else by the loads it has. */
function downToIn(M: Model, C: Pick<SuggestCtx, 'ex' | 'plan'>, w: number, want: number, whole = false): number | null {
  const { ex, plan } = C;
  if (!(want < w - EPS_SAME)) return null;
  const step = incOfIn(M, ex, plan, w);
  // More help on an assisted lift has no list of its own.
  const nw =
    ex.assist && w <= 0
      ? w - Math.ceil((w - want) / step - EPS_SAME) * step
      : (whole ? lighterLoadIn : lowerToIn)(M, ex, plan, w, Math.max(0, want));
  return nw < w - EPS_SAME && (nw > 0 || (!!ex.bw && (nw >= 0 || !!ex.assist))) ? nw : null;
}

/* Stuck on one number of reps (nextload.ts stuckRun): about 10% off the load moved, then built back up (a rule of
   thumb, as its words say). The load to get back to is kept with the target (`to`), so the lift is not called stalled on
   the way. On bodyweight alone there is nothing to take off, so its reps go on being built. Where no load is near 10% off
   (light dumbbells) the lift stays while a set still makes the reps, and once none does the load is too heavy for it. */
function sgStuckIn(M: Model, C: SuggestCtx): Ask | null {
  const { plan, tries, step, noAdd } = C;
  if (!(step > 0) || noAdd || !stuckRun(tries, plan)) return null;
  const a = tries[tries.length - 1];
  return (
    backOffFrom(M, C, a.w, 'stuck') ?? (noneReached(tries) ? lighterFor(C, a, downToIn(M, C, a.w, a.w - step)) : null)
  );
}

/* The same on a rep range, only where the lifter takes it (the workout card's "Back Off"): a lift that reads as stalled
   and would be asked for more reps at its load. */
function sgBackOffIn(M: Model, C: SuggestCtx, usual: Ask): Ask | null {
  const { exId, plan, top } = C;
  if (!['beat', 'build'].includes(usual.why.k) || +plan.repMin === +plan.repMax) return null;
  return IDXIn(M).exStats[exId]?.stalled ? backOffFrom(M, C, top, 'back off') : null;
}

/** About 10% off load `w`, to build back to it; null where the lift has no load near it (nearestLowerIn). */
function backOffFrom(M: Model, C: SuggestCtx, w: number, k: 'stuck' | 'back off'): Ask | null {
  const { ex, plan, lastR, lastS, basis, prevBest } = C;
  const bw = bwRefLoadIn(M, ex),
    to = (w + bw) * BACK_OFF - bw;
  if (ex.bw && !ex.assist && !(w > EPS_SAME)) return null;
  const nw = nearestLowerIn(M, ex, plan, w, to);
  if (nw == null) return null;
  return {
    top: w,
    w: nw,
    why: { k },
    lastR,
    basis,
    last: lastS,
    tgt: { kind: 'load', w: nw, repMin: +plan.repMin, prevBest, to: w },
    down: true
  };
}

/* A lift with no load to go up to, by where its sets stand: under the range, in it, or so far past it (REPS_MAXED) that
   harder reps come next. */
type RepsOnly = Extract<Why, { k: 'reps only' }>;
const repsOnly = (plan: Plan, pts: readonly ExPoint[], how: Pick<RepsOnly, 'at' | 'unhelped' | 'bare'>): RepsOnly => {
  const most = +plan.repMax + Math.max(REPS_MAXED.min, Math.round(+plan.repMax * REPS_MAXED.share));
  const stage = pts.every(p => p.r >= most) ? 'past' : pts.every(p => p.r < +plan.repMin) ? 'under' : 'in';
  return { k: 'reps only', ...how, stage, most };
};

/* At the heaviest load available, a fixed load, or bodyweight never loaded: reps. */
function sgNoStep(C: SuggestCtx): Ask | null {
  const { plan, top, step, noAdd, abW, atCap, noHelp, topPts, lastR, lastS, basis, prevBest, tp } = C;
  /* At the heaviest load available: keep adding reps past the top of the range.
     Once every set reaches about 40% past it, the next step is harder reps
     rather than more load. A load step of 0 means the load never changes (a
     fixed dumbbell, say), so it reads the same way instead of "add 0 lb". */
  /* The rep target counts as many sets as the plan has: five sets of
     history under a three-set plan read "26+ reps over your first 5 sets". */
  if (atCap || !(step > 0) || noAdd) {
    return {
      top,
      w: top,
      why: repsOnly(plan, topPts, {
        at: atCap ? 'heaviest' : noAdd ? 'bodyweight' : 'fixed',
        unhelped: noHelp,
        bare: noAdd && !abW
      }),
      lastR,
      basis,
      last: lastS,
      tgt: {
        kind: 'reps',
        w: top,
        total: tp.reduce((a, p) => a + p.r, 0),
        n: tp.length,
        rs: tp.map(p => p.r),
        prevBest
      },
      capped: atCap
    };
  }
  return null;
}

/* Every planned set at the top of the range: one step up, or more reps first where the step is large for the load.
   Where the usual step would land far under the range (nextload.ts tooBig), or the lift has already had to come down from
   one, half of it is taken instead, on a lift that has a load there; on one with none (dumbbells 5 lb apart, a stack) the
   step waits and the reps go on building until it lands well enough, to BUILD_TOP, and then each rep is made harder, as
   at the heaviest load. Where a step lands is read from the best set, in reps alone. A lift's first workouts, whose load
   is still being found, take the usual step. */
function sgTopOfRangeIn(M: Model, C: SuggestCtx): Ask | null {
  const { ex, plan, top, cap, capW, topPts, planPts, lastR, lastS, basis, prevBest, tgtRir, tp, early, tries } = C;
  if (!planPts.every(p => p.r >= plan.repMax)) return null;
  const bw = bwRefLoadIn(M, ex),
    lo = +plan.repMin,
    hi = +plan.repMax;
  const usualFrom = (w: number): number => progStepIn(M, ex, plan, w + bw, w);
  const usual = capW(top + usualFrom(top));
  if (ex.assist) {
    const aw = top < 0 ? Math.min(0, usual) : usual;
    return {
      top,
      w: aw,
      why: { k: 'up', big: false, cap: null },
      lastR,
      basis,
      last: lastS,
      tgt: { kind: 'load', w: aw, repMin: lo, prevBest }
    };
  }
  // On the step in the unit on screen before it is worded (unitGridIn), so the reps aimed for are those of the load shown.
  const shown = (w: number): number => capW(unitGridIn(M, ex, plan, top, w, false, true) ?? w);
  // More reps at this load first, to `to` a set, before the load `next`.
  const build = (next: number, to: number): Ask => ({
    top,
    w: top,
    why: { k: 'build', next },
    lastR,
    basis,
    last: lastS,
    tgt: {
      kind: 'reps',
      w: top,
      total: tp.reduce((a, p) => a + p.r, 0),
      n: tp.length,
      rs: tp.map(p => p.r),
      prevBest
    },
    buildTo: to
  });
  /* No estimate on a bodyweight lift with no weigh-in, which has no total load to read the step against (as sgEasyIn),
     and none to go by when every set was rated 5 or more in reserve, where it is only a floor. */
  const reads = !noE1(ex) && !(ex.bw && !(bw > 0)) && !topPts.every(p => p.rir != null && p.rir >= RIR_CALL_TOP);
  const best = Math.max(...topPts.map(p => p.r));
  /** The reps `r` reps at this load say load `w` allows, in reps alone. */
  const lands = (w: number, r: number): number | null => {
    const est = reads ? fitE(top + bw, r, 0) : null;
    return est == null ? null : rtfAt(est, w + bw);
  };
  /* Building back to a load it was taken down from, a lift has done every load on the way: the usual step, never past
     that load, whatever failed before. */
  const to = buildingTo(tries);
  let nw = shown(to != null ? Math.min(usual, to) : usual);
  /* A range under 3 reps wide (5 x 5, 3 x 3-5) is a fixed-rep plan: the
     load goes up a step and the reps are repeated, as those programs say
     (not reps past 5 at 50 kg instead of 52.5), but for a step that is too big (above). */
  const wide = hi - lo >= FIXED_RANGE,
    q = Math.min(tgtRir, E1_MAX_RIR);
  const far = (w: number, r = best): boolean => {
    const n = lands(w, r);
    return n != null && tooBig(n, lo);
  };
  /* The reps a set to build to at this load before load `w`, one number whatever asks for it, so it is the same until it
     is reached (told 13, then 15 once there): those from which the step is no longer too big, and, on a range, those that
     make the new load reachable for its bottom at the planned RIR, by the same estimate, at most a quarter of the top of
     the range past it (at least 2). With an estimate the reps it gives are a number, as the cast says. */
  const buildFor = (w: number): number => {
    let r = hi;
    while (r < BUILD_TOP && far(w, r)) r++;
    if (!wide || !(w + bw > 0 && top + bw > 0)) return r;
    const past = hi + Math.max(BUILD_PAST.min, Math.round(hi * BUILD_PAST.share));
    return Math.max(r, Math.min(past, Math.ceil((rtfAt(e1At(w + bw, lo + q), top + bw) as number) - q - EPS)));
  };
  const least = Math.min(...topPts.map(p => p.r));
  // The first workouts take the step on one number of reps; on a range they build to the number the ones after them will ask.
  if (!early || wide) {
    const failed = !early && to == null && loweredAfterStep(tries, usualFrom);
    // Too big as the lift stands, or too big from the top of the range and still more reps away: the half it was building to.
    if (failed || far(nw) || (far(nw, hi) && buildFor(nw) > least)) {
      const half = early ? null : halfUpIn(M, ex, plan, top, usual);
      const next = half != null ? shown(half) : nw;
      if (far(next)) {
        if (best >= BUILD_TOP)
          return {
            ...build(next, best),
            why: {
              ...repsOnly(plan, topPts, { at: 'step', unhelped: false, bare: false }),
              stage: 'past',
              most: BUILD_TOP
            },
            buildTo: undefined
          };
        return build(next, buildFor(next));
      }
      nw = next;
    }
  }
  /* A step that is large for the load (5 lb on a 35 lb dumbbell is 14%)
     costs more reps than the range has room for (found by a
     simulated lifter following the app: 35 x 12 asked 40 for 8+, and 7
     was all there was). The target at the new load is then what the
     estimate says that load allows at the planned RIR, said as such, and
     the reps build back up from there. */
  let aim = lo;
  const est = reads ? (bestFit(topPts, p => p.rq)?.est ?? null) : null;
  /* Only a step that costs 1.5 reps or more is large for the load (about
     5% or more): a 5 lb step on a 5 x 5 at 225 costs under one, and
     a fixed-rep plan goes up and repeats the reps. Read against the planned RIR alone, a 5 x 5
     at 335 with no RIR rated (read as 0) made 5 lb (1.5%) look like two
     reps. */
  const f = est ? rtfAt(est, nw + bw) : null;
  // f is read only from an estimate, so est is there, as the ! says; with one, the reps it gives are a number (the cast).
  const cost = f != null ? (rtfAt(est!, top + bw) as number) - f : 0;
  if (f != null && cost >= BIG_STEP_REPS && wide) {
    const can = Math.floor(f - q + EPS);
    if (can < aim) aim = Math.max(1, can);
  }
  const big = aim < lo;
  /* Before such a step, a few more reps at this load first (not a cable
     fly asked "20 kg for 9+" on a 10-15 plan, the app aiming under its own
     range). Once there, the step is taken, with the lower aim if the estimate still says so. */
  if (big) {
    const Z = buildFor(nw);
    if (Z > least) return build(nw, Z);
  }
  return {
    top,
    w: nw,
    why: { k: 'up', big, cap },
    lastR,
    basis,
    last: lastS,
    tgt: { kind: 'load', w: nw, repMin: aim, prevBest }
  };
}

/* One bad day at a load already done in the range since the lift's last break: the bottom of the range in every set
   again, not one rep more than the bad day ("19+ reps" with 5, 5, 4, 4 in grey after 7, 7, 6, 6). A second in a row is
   too heavy (above). */
function sgBadDay(C: SuggestCtx): Ask | null {
  const { plan, last, tries, top, lastR, lastS, basis, prevBest } = C;
  if (!badDay(tries, last)) return null;
  return {
    top,
    w: top,
    why: { k: 'bad day' },
    lastR,
    basis,
    last: lastS,
    tgt: { kind: 'load', w: top, repMin: +plan.repMin, prevBest }
  };
}

/* Otherwise: beat last time's reps at the same load. */
function sgReps(C: SuggestCtx): Ask {
  const { plan, stx, top, last, lastR, lastS, basis, prevBest, tp } = C;
  /* The rep target covers the same number of sets as last time, so an extra
     set can never count as progress on its own. A set past the top counts
     as the top (a convention; else 70 x 11, 11, 9 and 10 on 6 to 10 asks
     42+ reps over 4 sets, more than 10 a set can make, and 10 x 4 then reads
     as missed while it moves the load up): every set at the
     top is what moves the load, so reps past it make up for no short set.
     A target just beaten is never followed by the same one or a lower: the next asks at least one more than it did. */
  const hi = +plan.repMax;
  const tc = tp.map(p => ({ ...p, r: Math.min(p.r, hi) })),
    sum = tc.reduce((a, p) => a + p.r, 0);
  const g = last.reached && last.goal,
    beat = g && g.kind === 'reps' && Math.abs(g.w - top) < EPS_SAME && tc.length >= g.n ? g.r : 0;
  return {
    top,
    w: top,
    why: { k: 'beat', over: tp.some(p => p.r > hi) },
    lastR,
    basis,
    last: lastS,
    tgt: { kind: 'reps', w: top, total: Math.max(sum, beat), n: tc.length, rs: tc.map(p => p.r), prevBest },
    drift: stx.easier || null
  };
}

/* A first session of a close variation (a swap from DB curl to hammer
   curl does not start from nothing). A lift with no
   history borrows a start from a related lift trained in the last 120 days:
   same equipment, load meaning (per dumbbell, total, stack), one side or two,
   main muscle and movement, neither on bodyweight, timed or without an
   estimate. Machines and cables are left out: two machines' numbers do not
   compare. The newest such lift's last full session gives an estimate from
   its working sets; the start is 90% of it (80% on a compound lift, where
   variations differ more: a front squat is well under a back squat), for the
   middle of the range with one more rep in reserve than planned, rounded
   down to the step (the related lift's rack for dumbbells). Conventions,
   meant to err light; the next session works out from what was done. Each
   id read from IDX's byEx comes from its own keys, so it is there, as the !
   says. */
function kinOfIn(M: Model, ex: ExerciseLike | null | undefined, T: string): { ex: ExerciseLike; x: Exposure } | null {
  if (
    !ex ||
    ex.bw ||
    ex.assist ||
    ex.timed ||
    noE1(ex) ||
    !['barbell', 'dumbbell', 'kettlebell', 'landmine', 'other'].includes(ex.equip)
  )
    return null;
  const I = IDXIn(M);
  const from = addDays(T, -KIN.days);
  /* A variation made from a lift (Make a Variation, Separate) starts from that lift, the lifter's own word for what it is
     like, when its loads read the same way (equipment, how the load is entered, one side or both); the app never decides
     two lifts are alike on its own there. */
  const own = ex.from ? EXIn(M, ex.from) : null;
  if (
    own &&
    own.id === ex.from &&
    !own.bw &&
    !own.assist &&
    !own.timed &&
    !noE1(own) &&
    own.equip === ex.equip &&
    loadMode(own) === loadMode(ex) &&
    !!own.perSide === !!ex.perSide
  ) {
    const xs = (I.byEx[own.id] || []).filter(x => x.date <= T && !offTarget(x));
    const x = xs[xs.length - 1];
    if (x && x.date >= from) return { ex: own, x };
  }
  const pat = patternOf(ex);
  if (!pat) return null;
  let best: { ex: ExerciseLike; x: Exposure } | null = null;
  for (const id of Object.keys(I.byEx)) {
    if (id === ex.id) continue;
    const e = EXIn(M, id);
    if (
      !e ||
      e.archived ||
      e.bw ||
      e.assist ||
      e.timed ||
      noE1(e) ||
      e.equip !== ex.equip ||
      loadMode(e) !== loadMode(ex) ||
      !!e.perSide !== !!ex.perSide ||
      KIN_UNI.test(e.name) !== KIN_UNI.test(ex.name) ||
      e.primary !== ex.primary ||
      patternOf(e) !== pat
    )
      continue;
    const xs = I.byEx[id]!.filter(x => x.date <= T && !offTarget(x));
    const x = xs[xs.length - 1];
    if (!x || x.date < from) continue;
    if (!best || x.date > best.x.date) best = { ex: e, x };
  }
  return best;
}

/* The start a close variation gives a lift with no history (above): the
   related lift and the load, said as a guess from that lift. toD and fromD
   of a number are numbers, as the ! say. */
function kinStartIn(M: Model, ex: ExerciseLike, plan: Plan, T: string): { ex: ExerciseLike; w: number } | null {
  const k = kinOfIn(M, ex, T);
  if (!k) return null;
  const x = k.x;
  const wl = workLoad(x.pts, +plan.repMin || 0);
  const at = atLoad(x.pts, wl);
  const best = bestFit(at, p => p.rq);
  if (best == null) return null;
  const { est } = best;
  const mid = Math.round((+plan.repMin + +plan.repMax) / 2);
  const q = Math.min((+plan.rir || 0) + FATIGUE_RIR, E1_MAX_RIR);
  const want = e1inv(est * (isCompound(ex) ? KIN.compound : KIN.isolation), mid + q);
  const L = gymRackIn(M, ex, plan);
  let w: number;
  if (L) {
    const c = L.filter(x => x <= want + EPS_SAME);
    if (!c.length) return null;
    w = c[c.length - 1];
  } else {
    const rs = kinRackStepIn(M, ex, k.ex);
    const st = inUnitIn(M, rs || loadGridIn(M, ex, plan));
    if (!(st > 0)) return null;
    w = kgOfIn(M, Math.floor(inUnitIn(M, want) / st + EPS) * st);
  }
  /* Never under the empty bar (not a bench borrowed from an incline
     bench at the bar opening at 15 kg on a 20 kg bar): the
     bar is the lightest a lift on it can start at. */
  const floor = loadFloorIn(M, ex);
  if (floor > 0 && w < floor - EPS) w = floor;
  if (!(w > 0)) return null;
  return { ex: k.ex, w };
}

/* Timed holds: double progression on seconds. Beat the total time at the same
   load; when every hold reaches the top of the range, add the load step. */
function suggestTimedIn(
  M: Model,
  ex: ExerciseLike,
  plan: Plan,
  exps: Exposure[] | null | undefined,
  opts: SuggestOpts | null | undefined,
  injM: string | null,
  all: Exposure[] | null | undefined,
  noAdd: boolean,
  away: number,
  tries: readonly Try[]
): Ask {
  opts = opts || {};
  if (!exps || !exps.length) {
    const none = { w: ex.bw ? 0 : null, lastR: [], last: '', tgt: null };
    if (injM) return { ...none, why: { k: 'injury' }, inj: injM };
    // Back after a long break, a hold starts fresh as any lift does, said as the time away.
    return { ...(away ? { away } : {}), ...none, why: { k: 'first' } };
  }
  const last = exps[exps.length - 1],
    ws = last.pts;
  const top = Math.max(...ws.map(p => p.w));
  const topPts = ws.filter(p => Math.abs(p.w - top) < EPS_SAME);
  /* The load held, read on the equipment of the lift's unit as any lift's is (P-42): 50 lb a hand held, the lift in
     kg, is 22.5 kg, never 22.7; typed in the lift's unit it is as typed. Last time is still quoted as typed. */
  const at = loadReadIn(M, top, unitOfIn(M, ex, top));
  const held = (p: ExPoint): string => `${typedLabelIn(M, ex, p.w, p.u)} for ${p.r}s`;
  const L0 = lastOf(all, last, held, M.today());
  // What every case of a hold done before says of last time, and the load it was held at.
  const was = {
    top,
    prev: L0.prev,
    prevOff: L0.prevOff,
    w: at,
    lastR: L0.lastR,
    lastW: Math.abs(L0.lastW - top) < EPS_SAME ? at : L0.lastW,
    basis: L0.basis,
    last: L0.line,
    tgt: null
  };
  const shorter = (share: number): number[] => L0.lastR.map(r => Math.max(1, Math.round(r * share)));
  if (injM) return { ...was, why: { k: 'injury' }, inj: injM };
  // Held about LIGHT_HOLD as long, as its words say, so the gray seconds are that too.
  if (opts.deload || opts.light)
    return { ...was, why: { k: 'light', name: lightWord(opts) }, lastR: shorter(LIGHT_HOLD) };
  // Held again the same day: what it held earlier today, as any lift is (sgSameDayIn).
  if (opts.before && last.date === opts.before && last.rr && sameRR(last.rr, [+plan.repMin, +plan.repMax]))
    return {
      ...was,
      why: { k: 'same', sets: ws.map(held).join(', '), today: opts.before === M.today() },
      same: true
    };
  /* Back after a break, as any lift is (not a plank seven weeks off asked
     to beat its last time): the same load, holds about
     90% as long (the lighter day's 90%, a convention), nothing to beat,
     and the next session picks up from this one. */
  const off = backDaysIn(M, ex.id, plan, opts);
  if (off > BACK_DAYS)
    return {
      ...was,
      why: { k: 'back' },
      lastR: shorter(LIGHT_SHARE),
      back: Math.round(off / WEEK_DAYS)
    };
  if (holdsIn(M, ex.id)) return { ...was, ...heldIn(M, last) };
  const step = incOfIn(M, ex, plan, at);
  const cap = capOfIn(M, ex, plan, at);
  const lo = +plan.repMin;
  const goTo = (w: number, why: Why, more?: Partial<Target>): Ask => ({
    ...was,
    w,
    why,
    tgt: {
      kind: 'load',
      w,
      repMin: lo,
      n: Math.min(topPts.length, +plan.sets || topPts.length),
      prevBest: null,
      ...more
    }
  });
  /* As any lift's reps are read, a tenth of the time for a rep (nextload.ts), its workouts after the first ones: too
     heavy, one step down, since a hold has no estimate to fit it by; stuck on one number of seconds, about 10% off. */
  const a = tries[tries.length - 1];
  if (a && step > 0 && !noAdd) {
    const lower = (to: number): number | null => {
      const w = ex.assist && a.w <= 0 ? a.w - step : lowerToIn(M, ex, plan, a.w, Math.max(0, to));
      return w < a.w - EPS_SAME && (w > 0 || ex.bw) ? w : null;
    };
    const heavy = tooHeavy(tries, lo, true) ? lower(a.w - step) : null;
    if (heavy != null) return { ...goTo(heavy, { k: 'heavy', reps: a.best }), top: a.w, down: true };
    const off = stuckRun(tries, plan) ? nearestLowerIn(M, ex, plan, a.w, a.w * BACK_OFF) : null;
    if (off != null) return { ...goTo(off, { k: 'stuck' }, { to: a.w }), top: a.w, down: true };
    const less = stuckRun(tries, plan) && noneReached(tries) ? lower(a.w - step) : null;
    if (less != null) return { ...goTo(less, { k: 'heavy', reps: a.best }), top: a.w, down: true };
  }
  // The planned holds decide a step and set the time to beat: one past the plan's count never holds either back.
  const planned = triedAt(last, top).slice(0, Math.max(1, +plan.sets || topPts.length));
  /* A hold at bodyweight, never loaded (noAdd, read by the caller from the whole log), builds time as a bodyweight
     lift builds reps: asked to add a plate at the top of its range, a plank held at
     bodyweight missed its target every session. */
  if (step > 0 && !noAdd && planned.every(p => p.r >= plan.repMax) && !atCapOfIn(M, ex, plan, at, cap))
    return goTo(cap != null ? Math.min(at + step, cap) : at + step, { k: 'up', big: false, cap });
  // One bad day at a load held for the range before: the bottom of the range again (sgBadDay).
  if (!noAdd && badDay(tries, last)) return goTo(at, { k: 'bad day' });
  // As the reps on bodyweight read (sgNoStep): build to the range, past its top, then a harder hold once well past it.
  return {
    ...was,
    why: noAdd ? repsOnly(plan, topPts, { at: 'bodyweight', unhelped: false, bare: true }) : { k: 'beat', over: false },
    tgt: {
      kind: 'reps',
      w: at,
      total: planned.reduce((t, p) => t + p.r, 0),
      n: planned.length,
      rs: planned.map(p => p.r),
      prevBest: null
    }
  };
}
