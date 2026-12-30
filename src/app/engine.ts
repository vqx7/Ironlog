/* The load engine: what to lift next for one
   exercise (suggest and its cases), a start borrowed from a close variation, and timed holds. The steps a load moves
   in are loadsteps.ts. Each function that reads
   the log, the date or a cache takes the model as its first parameter
   (model.ts). */

import type { Plan, Target, WarmUp } from './types';
import type { Ask, End, ExPoint, Exposure, ExerciseLike, Model, Suggestion, Why, Worked } from './model';
import { statsUpToIn } from './bests';
import type { LiftBests } from './bests';
import { EXIn, UIn, easingIn, exInjuryIn, holdsIn, liftModelIn, liftUIn, newMachineNameIn, pushesIn } from './model';
import { behind } from './trend';
import {
  IDXIn,
  brokeAfterIn,
  lastOf,
  lastSets,
  liftOffIn,
  liftReadIn,
  missedReadIn,
  sinceLongBreakOnIn
} from './logindex';
import { capOfIn, gymRackIn } from './gym';
import { inUnitIn, kgOfIn, loadReadIn } from './units';
import { doneSaidIn } from './loads';
import { addDays, daysBetween, isDate, r1, EPS, EPS_SAME, WEEK_DAYS } from './util';
import {
  BACK_DAYS,
  afterBreak,
  E1_MAX_RIR,
  LIGHT_SHARE,
  LONG_BREAK_DAYS,
  atLoad,
  e1inv,
  bestFit,
  fineAtFirst,
  lighter,
  repStep,
  askedOf,
  offTarget,
  sameAsked,
  sameRR,
  workLoad,
  BACK_RIR,
  FATIGUE_RIR
} from './formulas';
import { isCompound, loadMode, noE1, onMachines, rackKind } from './library';
import { wordedIn } from './askwords';
import {
  heavierLoadIn,
  nearestTo,
  neverMovesIn,
  rackStepIn,
  ruleLiftIn,
  startLoadIn,
  onOwnLoadIn,
  stepLoadIn,
  unitOfIn,
  usualStepIn
} from './loadsteps';
import { bwRefLoadIn } from './setread';
import { builtOn, countedAt, triedAt } from './usual';
import {
  BACK_OFF,
  buildingTo,
  comeDown,
  endingOf,
  expected,
  failsOf,
  feltOf,
  goOn,
  heard,
  oneMore,
  rowAt,
  sameThree,
  shareOf,
  triesOf
} from './nextload';
import type { Failed, Lift, Try } from './nextload';
import { heldDays, outSays } from './lines';

/* ---------- the engine's conventions ----------
   Each is a convention (docs/EVIDENCE.md), named once here and read by the
   rule it belongs to, below. */

/** A hold on a deload or a lighter day: about this share of last time's seconds (a convention; its words say "about two thirds"). */
const LIGHT_HOLD = 2 / 3;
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
    back into after an injury (Ease Back In) among them; `backOff`, about 10% lighter where the lift shows no gain or a fall. */
export type SuggestOpts = {
  before?: string | null | undefined;
  deload?: boolean | undefined;
  light?: boolean | undefined;
  ease?: boolean | undefined;
  backOff?: boolean | undefined;
};
/** A lighter workout's name in the engine's lines: a deload, a lift easing back after an injury, else a workout made lighter. */
export const lightWord = (o: SuggestOpts): string =>
  o.deload ? 'Deload' : o.ease ? 'Ease Back In' : 'Lighter Workout';

/** What coreAskIn works out once for a lift and hands to each of its cases in turn. */
interface SuggestCtx extends NextCtx {
  exId: string;
  opts: SuggestOpts;
  all: Exposure[];
  exps: Exposure[];
  cap: number | null;
}

/* Days since a lift was last done, by its newest session of any kind up to
   the date being logged. */
export function daysOffIn(M: Model, exId: string, opts?: SuggestOpts | null): number {
  const T = opts && opts.before && isDate(opts.before) ? opts.before : M.today();
  const xs = (IDXIn(M).byEx[exId] || []).filter(x => x.date <= T);
  if (!xs.length) return 0;
  return daysBetween(xs[xs.length - 1].date, T);
}

/** The day of a workout the ask is read from, where the lift was done again after it (a day that sets no target), or null: "last time" would name the wrong one. */
const doneSinceIn = (M: Model, exId: string, date: string, T: string): string | null =>
  daysBetween(date, T) > daysOffIn(M, exId, { before: T }) ? date : null;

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
  const all = sinceLongBreakOnIn(M, exId, liftReadIn(M, exId, T), T).map(x => lineFor(x, plan));
  /* A lift trained in two rep ranges restarts each on its own first session
     back (else a light day eased after a break ends the heavy day's return
     too, and the heavy day's first session back asks for the load from
     before the break). The break is read from the sessions
     in the plan's range when that range is in use, as the target is
     (suggestCoreIn), and from all of them otherwise. */
  const own = ownOf(
    all.filter(x => !offTarget(x)),
    plan
  );
  const xs = own ? all.filter(own) : all;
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

/** Whether an ask is at more load than the lift's last working load, less help on an assisted lift: what a screen reads
    before it says a lift is due more load, so none says it beside a target at the same load. */
export const raisesLoad = (a: Ask): boolean => a.w != null && a.top != null && a.w > a.top + EPS_SAME;

/** The load of a lighter day, a deload or a first session back on a lift whose working load is `w0`: the lift's load
    nearest LIGHT_SHARE of what is lifted (nearestTo), the same one where that is nearest, its fewer sets and reps to
    spare making it easier. With no weigh-in to read an assisted lift from, its help goes up by the share a load goes down. */
function easedLoadIn(M: Model, ex: ExerciseLike, plan: Plan, w0: number): number {
  if (!(w0 > 0 || ex.assist)) return w0;
  const want = shareOf(w0, bwRefLoadIn(M, ex), LIGHT_SHARE);
  // Added load whose share is under bodyweight alone comes off whole.
  return ex.bw && !ex.assist && want <= 0 ? 0 : nearestTo(M, ex, plan, w0, want);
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
    return core.same ? core : onOwnLoadIn(M, ex, plan, core);
  }
  const base = coreAskIn(M, exId, plan, { ...opts, deload: false, light: false, backOff: false });
  /* A close variation's first session on a Lighter day or deload: 90% of the start, like any lighter day; back after a
     long break, said as the time away, as its first session is. */
  if (base.kin && base.w != null && base.w > 0) {
    const ks = !gymRackIn(M, ex, plan) ? kinRackStepIn(M, ex, EXIn(M, base.kin)) : null;
    const lw = ks
      ? // The variation's rack: the dumbbell nearest it, the lighter of two as near, never under the first.
        kgOfIn(M, Math.max(1, Math.round(inUnitIn(M, base.w * LIGHT_SHARE) / inUnitIn(M, ks) - EPS)) * inUnitIn(M, ks))
      : easedLoadIn(M, ex, plan, base.w);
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
    return onOwnLoadIn(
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
  return onOwnLoadIn(
    M,
    ex,
    plan,
    {
      top: base.top,
      ...lastSets(base),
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

/** A lift's rep range is in use while it was trained this many days or fewer since a full session in it: six weeks, room for a range that comes round once in a rotation (a convention). */
export const IN_USE_DAYS = 42;
/* Whether the plan's rep range is in use for a lift: the lift was
   trained for no more than IN_USE_DAYS since the range's newest
   full session. A lift on two days at two ranges then reads each from its own
   sessions; a range left for another while training went on (a lift back on
   8-12 after months on 5-8), or never logged, reads them all. A break of more
   than four weeks (afterBreak) is time not trained, so it does not count
   toward the window, and a range trained just before a break is still its
   own after it (counting the break, a heavy day six weeks off would read
   the light day's eased session as its start). The target
   (suggestCoreIn) and the return after a break (backDaysIn) read it alike. */
function inUse(full: readonly Exposure[], own: (x: Worked) => boolean): boolean {
  const last = full.filter(x => !!x.rr && own(x)).pop();
  if (!last) return false;
  let prev: Exposure = last,
    span = 0;
  for (const x of full) {
    if (x.date <= last.date) continue;
    if (!afterBreak(prev, x.date)) span += daysBetween(prev.date, x.date);
    prev = x;
  }
  return span <= IN_USE_DAYS;
}
/* Whose weight a plan goes by (formulas.ts sameAsked): the workouts asked the same thing, where that is in use; one asked
   for the first time (another set count on another day, an all-out last set) starts from the lift's own at those reps;
   and with neither, from all of them. */
/** Which of a lift's full workouts a plan's target is read from, or null for all of them (above). */
function ownOf(full: readonly Exposure[], plan: Plan): ((x: Worked) => boolean) | null {
  const asked = askedOf(plan);
  const own = (x: Worked): boolean => sameAsked(x, asked),
    reps = (x: Worked): boolean => !x.share && sameRR(x.rr, asked.rr);
  return inUse(full, own) ? own : inUse(full, reps) ? reps : null;
}
/** A lift's workout as a plan reads it: where it was done in more than one line of sets, the line the plan's weight comes from. */
function lineFor(x: Exposure, plan: Plan): Exposure {
  if (!x.others?.length) return x;
  const asked = askedOf(plan),
    lines = [x, ...x.others];
  return lines.find(o => sameAsked(o, asked)) ?? lines.find(o => !o.share && sameRR(o.rr, asked.rr)) ?? x;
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
  const { ex, last, T, top, planPts, was, opts, plan } = C;
  if (!opts.before || last.date !== T || !(planPts.length > 0)) return null;
  /* Earlier that day in another rep range (a heavy morning, a light evening), or in one not on record (an import):
     that range's own rules read it. */
  if (!(last.rr && sameRR(last.rr, [+plan.repMin, +plan.repMax]))) return null;
  const sets = last.pts.map(p => doneSaidIn(M, ex, p)).join(', ');
  return { ...was, w: top, why: { k: 'same', sets, today: T === M.today() }, tgt: null, same: true };
}

/* The workouts a lift held at its weight (holdsIn) repeats, the last of them. Each is one the lifter did as they chose:
   not one the app made lighter (a deload, a lighter day, easing back in), nor one held back for an injury, nor the first
   after a break at the lighter load the app asked for then, done as asked. So a break or a light week never becomes the
   weight it stays at, while a load the lifter goes down to by themselves is theirs, and is repeated. */
function repeatsIn(M: Model, ex: ExerciseLike, plan: Plan, all: Exposure[]): Exposure[] {
  const want: [number, number] = [+plan.repMin, +plan.repMax];
  const own = all.filter(x => !x.deload && !x.light && !x.held);
  const mine = ownOf(own, plan);
  const inRange = mine ? own.filter(mine) : own;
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
  const { exId, plan, last, top, was } = C;
  if (!holdsIn(M, exId)) return null;
  return { ...was, w: top, ...heldIn(M, last, +plan.repMin), tgt: null };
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

/** A lift's log as its ask reads it (readLiftIn). */
interface LiftRead {
  /** Its workouts since a new machine or its last long break, or undefined for one never logged. */
  all: Exposure[] | undefined;
  /** Those its ask is worked out from, the last of them its last time; and the same with the lighter and the shorter ones. */
  exps: Exposure[] | undefined;
  seen: Exposure[] | undefined;
  /** Its workouts as the next-load rule reads them. */
  tries: Try[];
  /** The days since its last workout where that was before a long break, else 0. */
  away: number;
  /** The reserve its plan asks, which a set's rating is read against; none on a hold. */
  spare: number;
  /** A bodyweight lift never loaded. */
  noAdd: boolean;
}

/* What is read of a lift before anything is asked of it, by its ask and by minus and plus on its sets, so the two read
   the same workouts. A lift with sessions has them under its id in IDX (byEx); with none, all, seen and exps are absent. */
/** A lift's workouts up to date `T`, as an ask under `plan` reads them. */
function readLiftIn(M: Model, exId: string, plan: Plan, T: string): LiftRead {
  const every = IDXIn(M).byEx[exId];
  // Since a new machine or gym, if one is marked (liftReadIn): with none since, it is a first session.
  const read = every ? liftReadIn(M, exId, T) : every;
  /* And since the lift's last long break: with none since, it starts fresh, as a first session, saying the
     time away (away, in days, from its last session before). */
  const all = read ? sinceLongBreakOnIn(M, exId, read, T).map(x => lineFor(x, plan)) : read;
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
  const own = ownOf(full, plan);
  const fullRR = own ? full.filter(own) : [];
  const held = !injM && holdsIn(M, exId);
  let exps =
    all && all.length && held
      ? repeatsIn(M, ex, plan, all)
      : oneADay(all && all.length ? (fullRR.length ? fullRR : full.length ? full : all) : all, want[0]);
  /* The same sessions with those short of their usual (V's one rule):
     a short session sets no target, but it was done, so a case that reads
     the session before last time's (two sessions under the range in a row,
     reps rising after a step) reads it among these. */
  const done =
    oneADay(
      all && all.length
        ? own
          ? all.filter(x => !lighter(x) && own(x))
          : full.length
            ? all.filter(x => !lighter(x))
            : all
        : [],
      want[0]
    ) ?? [];
  const seen = oneADay(own && all ? all.filter(own) : all, want[0]);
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
  /* Its workouts since its last break or New machine or gym (all is read from that mark), in the plan's range where that is
     in use, as the next-load rule reads them, one short of its usual among them: a bad day is one of the workouts a load
     is found too heavy by. */
  let since = (all ?? []).length - 1;
  while (all && since > 0 && !brokeAfterIn(M, exId, all[since - 1], all[since].date)) since--;
  // A hold's effort is its seconds: a rating beside it is not reps left.
  const spare = ex.timed ? Infinity : +plan.rir || 0;
  // Those with every set missed are among them, on a day the lift was not done again.
  const none = missedReadIn(M, exId, T).filter(x => (!own || own(x)) && !done.some(d => d.date === x.date));
  const worked: Worked[] = [...done, ...none].sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0));
  // With none done since a long break, those missed since then alone.
  const from = all?.[since]?.date ?? addDays(lastRead?.date ?? addDays(T, -LONG_BREAK_DAYS), 1);
  const read1 = triesOf(worked, plan, spare, from, x =>
    ex.timed && x.pts.length ? Math.max(...x.pts.map(p => p.w)) : builtOn(x, want[0])
  );
  const said = heldDays(
    read1.map(t => ({ ...t, held: !!t.x.ln?.held })),
    want[0]
  );
  /* A workout done in part, or too little of it to say anything, sets no target: the ask before it stands. The third in a
     row done in part that ended the same sets it (nextload.ts heard). */
  const tries = heard(said, want[1]),
    last = tries[tries.length - 1];
  if (exps && last && !held) {
    const cut = done.filter(x => x.date > last.x.date);
    exps = exps.filter(x => !cut.includes(x));
    const x = last.part && tries.length > 1 && seen?.find(q => q.sid === last.x.sid);
    if (x && !exps.includes(x)) exps.push(x);
  }
  return { all, exps, seen, tries, away, spare, noAdd };
}

/** The steps up of a lift that came back down of late, as its ask on date `T` reads them (nextload.ts failsOf). */
function failsIn(M: Model, ex: ExerciseLike, plan: Plan, T: string): Failed[] {
  const { tries, noAdd } = readLiftIn(M, ex.id, plan, T),
    a = tries[tries.length - 1];
  return a ? failsOf(liftAtIn(M, { ex, plan, noAdd }, a.w), tries, T) : [];
}

/** A lift's step up from the load of its last workout (kg), as its Load Step field and menu say it (loadsteps.ts usualStepIn). */
export function liftStepIn(M: Model, ex: ExerciseLike, plan: Plan): number {
  M = liftModelIn(M, ex);
  const T = M.today(),
    { tries } = readLiftIn(M, ex.id, plan, T);
  return usualStepIn(M, ex, plan, tries[tries.length - 1]?.w ?? null, failsIn(M, ex, plan, T));
}

/** The load minus (`dir` -1) or plus (1) takes a set of a lift from `from` (kg) on date `T`: the step its target would take from there (loadsteps.ts stepLoadIn); null when there is nothing further that way. */
export function tapLoadIn(M: Model, ex: ExerciseLike, plan: Plan, from: number, dir: 1 | -1, T: string): number | null {
  M = liftModelIn(M, ex);
  return stepLoadIn(M, ex, plan, from, dir, dir > 0 ? failsIn(M, ex, plan, T) : []);
}

/* The load engine's prescription for one lift, in its cases, each below and
   tried in order; with no sessions (readLiftIn), the first of the cases answers. */
/** What suggestCoreIn words: the ask of the first case that fits. */
function coreAskIn(M: Model, exId: string, plan: Plan, opts?: SuggestOpts | null): Ask {
  opts = opts || {};
  /* opts.before: the date of a past session being logged. Only what was
     logged up to that date counts, so a workout entered after later ones
     gets the target and "Last" it would have had on the day. */
  const T = opts.before && isDate(opts.before) ? opts.before : M.today();
  const every = IDXIn(M).byEx[exId],
    ex = EXIn(M, exId),
    injM = exInjuryIn(M, ex);
  const { all, exps, seen, tries, away, spare, noAdd } = readLiftIn(M, exId, plan, T);
  // A lift never done but missed, every set of it, goes down from there: not a first time again, nor a guess from another lift.
  const unread = { lastR: [], last: '' };
  const missed = injM || exps?.length ? null : sgDownIn(M, { ex, plan, noAdd, prevBest: null, was: unread }, tries);
  if (missed) return missed;
  if (ex.timed) return suggestTimedIn(M, ex, plan, exps, opts, injM, seen, noAdd, away, tries, T);
  if (!every || !all || !seen || !exps || !exps.length) return sgFirstIn(M, ex, plan, T, injM, away);
  const last = exps[exps.length - 1];
  const stx: Partial<LiftBests> = all.length < every.length ? statsUpToIn(M, exId, all) : IDXIn(M).exStats[exId] || {};
  const top = builtOn(last, +plan.repMin);
  // Only the sets at the top load decide progression: ramp-up sets at lighter
  // loads would otherwise block every load increase unless they also reached repMax.
  // As tried, a missed set among them with its 0 reps (triedAt).
  const topPts = triedAt(last, top);
  /* The planned sets among them decide a step, as they set the rep target
     (tp, below): a set past the plan's count is left out (else 80 x 10 x 4
     and a fifth set of 8 hold the load and ask 41+ reps over 4). */
  const planPts = topPts.slice(0, Math.max(1, +plan.sets || topPts.length));
  const L0 = lastOf(seen, last, p => doneSaidIn(M, ex, p), M.today(), +plan.repMin);
  const was = { top, lastR: L0.lastR, basis: L0.basis, last: L0.line };
  /* Injured area: no target to chase, load capped at last time, and a reminder
     to stop short. No target is set, so nothing in this session reads as
     "beaten" or "missed". */
  if (injM)
    return {
      ...was,
      ...lastSets(L0),
      w: top,
      why: { k: 'injury' },
      lastW: L0.lastW,
      tgt: null,
      inj: injM
    };
  /* A lighter day is a one-day deload: lighter loads, 3 or more in
     reserve, half the sets, no target. suggest() works it out from this
     function's normal prescription. */
  /* The reps a target is set from: last time's sets at the working load over the plan's sets, as done (V
     2026-11-04: "practical, realistic, helpful, not confusing"). One set under the range read as the bottom of it
     would make 185 x 10, 10, 5 (25 reps) ask more than 185 x 10, 9, 8 (27), "Beat 28 ... (a set
     under 8 counts as 8)". The grey reps of the next session still show the bottom of the range for that one set
     (repFloor in logindex.ts), so one bad set is not next time's plan. Sets the app raised are among them (countedAt). */
  const counted = countedAt(last, top);
  const tp = counted.slice(0, Math.max(1, +plan.sets || counted.length));
  const C: SuggestCtx = {
    ex,
    exId,
    plan,
    opts,
    T,
    all,
    exps,
    last,
    tries,
    top,
    at: top,
    planPts,
    tp,
    spare,
    noAdd,
    // Heaviest available load (top of the stack or rack), if set.
    cap: capOfIn(M, ex, plan, top),
    prevBest: stx.best ?? null,
    was,
    drift: stx.easier || null
  };
  // The sets of the session shown as Last, for the Last column in the session: each case's result carries them.
  const usual = sgSameDayIn(M, C) || sgHeldIn(M, C) || sgAfterReturnIn(M, C) || sgNextIn(M, C);
  const res = (opts.backOff && sgBackOffIn(M, C, usual)) || usual;
  // A target for every set counts no fewer sets than last time's, as one of reps in total does.
  const tgt = res.tgt && res.tgt.kind === 'load' ? { ...res.tgt, n: tp.length } : res.tgt;
  return res.last ? { ...res, tgt, ...lastSets(L0), lastW: L0.lastW } : { ...res, tgt };
}

/* The way back after a break (V's decision 1 of 2026-10-27). The first session back
   asks about LIGHT_SHARE of the load from before the break with BACK_RIR or
   more in reserve (suggestIn). Until the lift is back at that load, each
   full session's next load is what that session's own estimate gives for
   the lift's usual reps (the middle of its sets at its load before the
   break) at the planned reserve, on a load the lift has (heavierLoadIn),
   never past the load from before the break; when that is no more than the current load, the usual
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
  const { ex, plan, all, exps, last, top, cap, planPts, was, prevBest, spare } = C;
  if (C.noAdd || ex.assist || noE1(ex) || !(top > 0)) return null;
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
      ...was,
      w: top,
      why: { k: 'returned', reps: fewest },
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
  const want = Math.min(loadForIn(M, ex, est, preR, spare), preTop);
  const nw = heavierLoadIn(M, ex, plan, top, cap != null ? Math.min(want, cap) : want);
  if (nw == null) return null;
  return {
    ...was,
    w: nw,
    why: { k: 'returning', reps: preR, to: preTop },
    tgt: { kind: 'load', w: nw, repMin: +plan.repMin, prevBest }
  };
}

/** The load, as typed (kg), that the lift's estimate fits to `reps` with `spare` in reserve. */
function loadForIn(M: Model, ex: ExerciseLike, est: number, reps: number, spare: number): number {
  return e1inv(est, reps + Math.min(spare, E1_MAX_RIR)) - bwRefLoadIn(M, ex);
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

/** What the next-load rule needs of a lift done before, a hold's or any other's: its last workout, its workouts as the rule reads them, and what every ask of it says of last time. */
interface NextCtx {
  ex: ExerciseLike;
  plan: Plan;
  /** The date asked for. */
  T: string;
  last: Exposure;
  tries: Try[];
  /** The load it was last done at, and as it is on the lift's equipment (`at`: a hold's is read there first). */
  top: number;
  at: number;
  /** The planned sets at that load, a missed one with its 0 reps, and those a target of reps counts. */
  planPts: readonly ExPoint[];
  tp: readonly ExPoint[];
  /** The reserve the plan asks, which a set's rating is read against; none on a hold. */
  spare: number;
  noAdd: boolean;
  prevBest: number | null;
  was: Omit<Ask, 'w' | 'why' | 'tgt'>;
  /** The note that its reps are getting easier at that load, or null. */
  drift: Ask['drift'];
}

/** Why a lift at load `w` has none to go up to (End). */
function endOfIn(M: Model, C: Pick<NextCtx, 'ex' | 'plan' | 'noAdd'>, w: number): End {
  if (C.noAdd) return ['abs', 'obliques'].includes(C.ex.primary) ? 'core' : 'bodyweight';
  if (C.ex.assist && w >= -EPS) return 'unhelped';
  return neverMovesIn(M, C.ex, C.plan) ? 'fixed' : 'heaviest';
}

/** A lift as the next-load rule reads it at load `w` (ruleLiftIn). A bodyweight lift never loaded has no other load, whatever a gym has: a load typed once makes it a loaded lift. */
const liftAtIn = (M: Model, C: Pick<NextCtx, 'ex' | 'plan' | 'noAdd'>, w: number): Lift => ({
  ...ruleLiftIn(M, C.ex, C.plan, w),
  ...(C.noAdd ? { below: () => null, above: () => null } : {})
});

/** The target of every set at load `w`: the bottom of the plan. Where only `r` reps are expected there at first, a range asks for the floor; a plan of one number still asks for that number, but after a jump taken for want of any other way up (`run`). */
const atLoadOf = (plan: Plan, w: number, r: number, prevBest: number | null, run = false): Target => ({
  kind: 'load',
  w,
  repMin: r < +plan.repMin && (run || +plan.repMin < +plan.repMax) ? fineAtFirst(+plan.repMin) : +plan.repMin,
  ...(r < +plan.repMin ? { r } : {}),
  prevBest
});

/* The ask of a lift whose load has to come down, or is asked once more after one bad day there (nextload.ts comeDown). A
   change of plan is read from the last workout, done under the other: with every set under the new plan the load comes
   down at once, not after three workouts of it. */
/** The ask that takes a lift's load down, or repeats it after one bad day; null when it suits the plan. */
function sgDownIn(M: Model, C: Pick<NextCtx, 'ex' | 'plan' | 'noAdd' | 'prevBest' | 'was'>, tries: Try[]): Ask | null {
  const { plan, prevBest, was } = C;
  const a = tries[tries.length - 1];
  if (!a) return null;
  const lo = +plan.repMin,
    top = a.over ?? a.w;
  const at = a.other && a.x.rr ? a.x.rr : undefined;
  const down = comeDown(liftAtIn(M, C, top), tries, !a.x.rr || !!at);
  if (!down) return null;
  const { w } = down;
  if (down.k === 'back') return { ...was, top, w, why: { k: 'bad day' }, tgt: atLoadOf(plan, w, lo, prevBest) };
  const stuck = down.k === 'stuck';
  return {
    ...was,
    top,
    w,
    why: stuck ? { k: 'stuck' } : { k: 'heavy', at },
    tgt: {
      ...atLoadOf(plan, w, down.k === 'heavy' ? down.r : lo, prevBest),
      ...(down.k === 'heavy' && down.r > lo ? { repMin: down.r } : {}),
      ...(stuck ? { to: top } : {})
    },
    down: true
  };
}

/* What a lift done before is asked, once nothing of the day decides it: the next-load rule (nextload.ts), given the
   loads the lift has and its workouts, and its answer made an ask. */
function sgNextIn(M: Model, C: NextCtx): Ask {
  const { ex, plan, T, last, tries, at, planPts, spare, noAdd, prevBest, was } = C;
  const lo = +plan.repMin,
    hi = +plan.repMax,
    a = tries[tries.length - 1];
  // An all-out last set, once done, says how far to go, where every set made the plan; its reps are all there were.
  const all = last.out && (last.share || planPts.length >= (last.ps ?? +plan.sets)),
    says = all
      ? outSays(
          planPts.map(p => p.r),
          hi
        )
      : null;
  const L = liftAtIn(M, C, at),
    felt = says?.out ? says.reps : planPts.map(p => feltOf(p, spare)),
    least = Math.min(...(says?.out ? says.reps : planPts.map(p => p.r)));
  const to = buildingTo(tries),
    fails = failsOf(L, tries, T),
    s = goOn(L, { w: at, felt: [...felt] }, { to, fails, row: rowAt(tries, at, hi), out: says?.out ? spare : null });
  // A bad day that sets no target leaves the one before it to repeat, where that is at this load too.
  const down = sgDownIn(M, C, tries),
    repeats = down?.why.k === 'bad day' && last !== a?.x && s.k !== 'up' && Math.abs(at - (down.w ?? at)) < EPS_SAME;
  if (down && !repeats) return down;
  /* A day since that fell short of the plan sets no target either, but it takes back the step up: the load done before
     it is asked again, or the one it fell short at where that is more. */
  const missed =
      a && a.x.date > last.date && a.over == null && !a.early && !a.other && endingOf(L, a) === 'missed' ? a : null,
    again = missed == null ? null : Math.max(at, missed.w);
  if (missed && again != null && (s.k === 'more' || (s.k === 'up' && s.w > again + EPS_SAME))) {
    const on = missed.x.date;
    return {
      ...was,
      top: missed.w,
      w: again,
      why: { k: 'missed', on: doneSinceIn(M, ex.id, on, T) },
      tgt: atLoadOf(plan, again, lo, prevBest)
    };
  }
  // The reserve the sets were rated, where that and not their reps brought them to the top of the range.
  const rir = least < hi ? r1(planPts.reduce((t, p) => t + (p.rir ?? 0), 0) / planPts.length) : null;
  if (s.k === 'more')
    return {
      ...was,
      w: at,
      why: {
        k: 'more',
        next: s.next,
        at: s.at,
        left: s.left,
        until: s.until,
        far: s.far,
        end: s.next == null ? endOfIn(M, C, at) : null,
        rir
      },
      tgt: { kind: 'load', w: at, repMin: hi, prevBest },
      capped: s.next == null && !noAdd
    };
  if (s.k === 'up')
    return {
      ...was,
      w: s.w,
      why:
        rir != null && !s.run
          ? { k: 'easy', rir }
          : s.past && rir == null
            ? { k: 'past', reps: least, ...(says?.out ? { out: true as const } : {}) }
            : {
                k: 'up',
                cap: capOfIn(M, ex, plan, at),
                run: s.run ? (sameThree(tries) ?? []) : null,
                on: s.run && a ? doneSinceIn(M, ex.id, a.x.date, T) : null,
                big: s.big,
                rir
              },
      tgt: atLoadOf(plan, s.w, to != null ? lo : expected(L, at, Math.min(...felt), s.w), prevBest, s.run)
    };
  const beat = beatIn(C, L.above(at) == null ? endOfIn(M, C, at) : null),
    capped = L.above(at) == null && !noAdd,
    // The last workout's reps say what to add only at the load asked: a day that sets no target (one heavy set, say) may be at another.
    more = !!a && Math.abs(a.w - at) < EPS_SAME && oneMore(L, tries),
    // What the same rule asks after a workout with every planned set at the top.
    full = goOn(L, { w: at, felt: Array.from({ length: +plan.sets }, () => hi) }, { to, fails }),
    brings = full.k === 'up' ? { brings: full.w } : {};
  if (!more || !a || beat.why.k !== 'beat') return { ...was, w: at, ...beat, ...brings, capped };
  return {
    ...was,
    w: at,
    ...beat,
    ...brings,
    why: { ...beat.why, more: { reps: a.reps, run: !!sameThree(tries), on: doneSinceIn(M, ex.id, a.x.date, T) } },
    tgt: beat.tgt && { ...beat.tgt, more: a.reps.map(r => Math.max(r, Math.min(r + repStep(ex), hi))) },
    capped
  };
}

/* Beat last time's reps at the same load. The target covers the same number of sets as last time, so an extra set can
   never count as progress on its own. A set past the top counts as the top (a convention; else 70 x 11, 11, 9 and 10 on
   6 to 10 asks 42+ reps over 4 sets, more than 10 a set can make, and 10 x 4 then reads as missed while it moves the
   load up): every set at the top is what moves the load, so reps past it make up for no short set. A target just beaten
   is never followed by the same one or a lower: the next asks at least one more than it did. */
function beatIn(C: NextCtx, end: End | null): Pick<Ask, 'why' | 'tgt' | 'drift'> {
  const { plan, last, at, tp, prevBest, drift } = C;
  const hi = +plan.repMax;
  const rs = tp.map(p => Math.min(p.r, hi)),
    sum = rs.reduce((t, r) => t + r, 0);
  const g = last.reached && last.goal,
    beat = g && g.kind === 'reps' && Math.abs(g.w - at) < EPS_SAME && rs.length >= g.n ? g.r : 0;
  return {
    why: { k: 'beat', over: tp.some(p => p.r > hi), end },
    tgt: {
      kind: 'reps',
      w: at,
      total: Math.max(sum, Math.min(beat, hi * rs.length - 1)),
      n: rs.length,
      rs,
      prevBest
    },
    drift
  };
}

/* On a rep range, about 10% off only where the lifter takes it (the workout card's "Back Off"): a lift that shows no gain
   or a fall and would be asked for more reps at its load. */
function sgBackOffIn(M: Model, C: SuggestCtx, usual: Ask): Ask | null {
  const { ex, exId, plan, top, noAdd, prevBest, was } = C;
  if (usual.why.k !== 'beat' || noAdd || +plan.repMin === +plan.repMax) return null;
  if (!behind(IDXIn(M).exStats[exId]?.trend)) return null;
  const w = nearestTo(M, ex, plan, top, shareOf(top, bwRefLoadIn(M, ex), BACK_OFF));
  if (!(w < top - EPS_SAME)) return null;
  return {
    ...was,
    w,
    why: { k: 'back off' },
    tgt: { kind: 'load', w, repMin: +plan.repMin, prevBest, to: top },
    down: true
  };
}

/* A first session of a close variation (a swap from DB curl to hammer
   curl does not start from nothing). A lift with no
   history borrows a start from a related lift trained in the last 120 days:
   the one it was made from (Make a Variation, Separate), or one of its own group
   (KIN_GROUPS). The newest such lift's last full session gives an estimate from
   its working sets; the start is 90% of it (80% on a compound lift, where
   variations differ more: a front squat is well under a back squat), for the
   middle of the range with one more rep in reserve than planned, rounded
   down to the step (the related lift's rack for dumbbells). Conventions,
   meant to err light; the next session works out from what was done. Every other
   lift asks the lifter to pick a load. */
/** The library's lifts whose loads are near enough to lend each other a start, group by group (coaching judgment, not measured): one kind of
    equipment and one way of entering the load in each. Movement alone is not enough: a power clean borrowed from a deadlift opened at 235 lb. */
const KIN_GROUPS: readonly (readonly string[])[] = [
  ['bench', 'declineBench', 'floorPress', 'incBench', 'pauseBench'],
  ['dbBench', 'incDb'],
  ['dbFly', 'incDbFly'],
  ['bbRow', 'pendlayRow', 'sealRow'],
  ['rdl', 'sldl'],
  ['deadlift', 'sumoDl', 'trapBarDl'],
  ['hipThrust', 'gluteBridge'],
  ['backSquat', 'frontSquat', 'pauseSquat'],
  ['bss', 'revLunge', 'stepUp'],
  ['ohp', 'zPress'],
  ['arnold', 'seatedDbPress'],
  ['dbCurl', 'hammer', 'inclineCurl', 'spiderCurl'],
  ['bbCurl', 'dragCurl', 'ezCurl', 'preacher']
];
/** The related lift a lift with no history starts from, and its newest full session (above); null with none. */
function kinOfIn(M: Model, ex: ExerciseLike | null | undefined, T: string): { ex: ExerciseLike; x: Exposure } | null {
  if (!ex || ex.bw || ex.assist || ex.timed || noE1(ex)) return null;
  const from = addDays(T, -KIN.days);
  /** The newest full session of lift `id`, where its load is entered as this lift's is, on the same equipment. */
  const newest = (id: string): { ex: ExerciseLike; x: Exposure } | null => {
    const e = EXIn(M, id);
    if (e.id !== id || e.bw || e.assist || e.timed || noE1(e)) return null;
    if (e.equip !== ex.equip || loadMode(e) !== loadMode(ex) || !!e.perSide !== !!ex.perSide) return null;
    const x = (IDXIn(M).byEx[id] || []).filter(q => q.date <= T && !offTarget(q)).pop();
    return x && x.date >= from ? { ex: e, x } : null;
  };
  // Made from a lift, it is like that one on the lifter's own word.
  const own = ex.from && !onMachines(ex) ? newest(ex.from) : null;
  if (own) return own;
  const group = KIN_GROUPS.find(g => g.includes(ex.id)) ?? [];
  return group.reduce<{ ex: ExerciseLike; x: Exposure } | null>((best, id) => {
    const k = id === ex.id || EXIn(M, id).archived ? null : newest(id);
    return k && (!best || k.x.date > best.x.date) ? k : best;
  }, null);
}

/* The start a close variation gives a lift with no history (above): the
   related lift and the load, said as a guess from that lift. toD and fromD
   of a number are numbers, as the ! say. */
function kinStartIn(M: Model, ex: ExerciseLike, plan: Plan, T: string): { ex: ExerciseLike; w: number } | null {
  const k = kinOfIn(M, ex, T);
  if (!k) return null;
  const x = k.x;
  const wl = workLoad(x.pts);
  const at = atLoad(x.pts, wl);
  const best = bestFit(at, p => p.rq);
  if (best == null) return null;
  const { est } = best;
  const mid = Math.round((+plan.repMin + +plan.repMax) / 2);
  const q = Math.min((+plan.rir || 0) + FATIGUE_RIR, E1_MAX_RIR);
  const want = e1inv(est * (isCompound(ex) ? KIN.compound : KIN.isolation), mid + q);
  // Never under the empty bar: not a bench borrowed from an incline bench at the bar, opening at 15 kg on a 20 kg bar.
  const w = startLoadIn(M, ex, plan, want, kinRackStepIn(M, ex, k.ex) ?? undefined);
  if (w == null || !(w > 0)) return null;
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
  tries: Try[],
  T: string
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
  const L0 = lastOf(all, last, p => doneSaidIn(M, ex, p), M.today());
  // What every case of a hold done before says of last time, and the load it was held at.
  const was = {
    top,
    ...lastSets(L0),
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
      why: { k: 'same', sets: ws.map(p => doneSaidIn(M, ex, p)).join(', '), today: opts.before === M.today() },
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
  // Then as any lift, its seconds read as reps are (nextload.ts): the planned holds decide, one past the plan's count never.
  const planPts = triedAt(last, top).slice(0, Math.max(1, +plan.sets || topPts.length));
  const next = sgNextIn(M, {
    ex,
    plan,
    T,
    last,
    tries,
    top,
    at,
    planPts,
    tp: planPts,
    spare: Infinity,
    noAdd,
    prevBest: null,
    was,
    drift: null
  });
  return next.tgt?.kind === 'load' ? { ...next, tgt: { ...next.tgt, n: planPts.length } } : next;
}

/* ---------- warm-ups ---------- */

/* A lift's warm-ups are the lifter's own habit, so they come back as they were, from the workout its Last column reads: the
   ones logged there and the ones only left (SessionEx.wu), the lightest first. Skipping them once loses nothing, and
   one taken out is gone. No percent of today's load is worked out: 135 is 135 the next week too. */
/** The warm-ups a lift had in its last workout (above), and the load of the first set they led to; null with none. */
export function lastWarmsIn(M: Model, exId: string, plan: Plan, T: string): { list: WarmUp[]; first: number } | null {
  const seen = readLiftIn(M, exId, plan, T).seen ?? [],
    of = seen.length ? seen : liftReadIn(M, exId, T),
    sid = of[of.length - 1]?.sid,
    e = M.s.sessions.find(s => s.id === sid)?.ex.find(b => b.exId === exId),
    first = e?.sets.find(x => !x.warm && !x.drop && x.r > 0);
  if (!e || !first) return null;
  const hard = EXIn(M, exId).assist ? -1 : 1,
    list: WarmUp[] = [
      ...e.sets.filter(x => x.warm).map(x => ({ w: x.w, ...(x.r > 0 ? { r: x.r } : {}), ...(x.u ? { u: x.u } : {}) })),
      ...(e.wu ?? [])
    ];
  return list.length ? { list: list.sort((a, b) => hard * (a.w - b.w)), first: first.w } : null;
}
