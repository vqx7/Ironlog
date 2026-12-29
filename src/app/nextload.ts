/* The next load of a lift, and the load of the sets left in a workout: one rule, with no log in it (V, 2026-12-26). It
   reads a lift (`Lift`: its plan, the loads it really has, how far it usually goes up) and its workouts (`Try`), and
   picks among those loads. Reps are the measure: a load suits a plan while it gives from two thirds of the bottom of the
   plan (`floorOf`) to PAST reps over its top. No more reps than the plan's top are ever asked for: past it they are the
   lifter's to choose, and the number the next load comes at is only said.
   What the reps allow at another load is read from the two formulas every estimate uses (`lands`); a hold's seconds, and
   a lift with no estimate, are read against the plan alone.
   What is evidence and what is a choice: docs/EVIDENCE.md, Loads going up. */

import type { Plan } from './types';
import type { ExPoint, Worked } from './model';

import { addDays, daysBetween, EPS, EPS_SAME } from './util';
import { CLEARLY_EASY, CLEARLY_OFF, E1_MAX_REPS, e1At, fineAtFirst, floorOf, rtfAt, sameRR } from './formulas';
import { triedAt } from './usual';

/** How far past the top of the plan the reps that bring the next load may be; further, it is a big jump and no number is given (a choice). */
export const PAST = 5;
/** Workouts in a row that end the same at one load, after which the next asks for something else (a convention). */
export const STUCK_RUN = 3;
/** What a stuck lift goes back to, as a share of the load moved: about 10% off (a rule of thumb). */
export const BACK_OFF = 0.9;
/** The most a load goes up at once from reps past the plan, as a multiple of it (a choice). */
export const MOST_UP = 1.25;
/** The days a step up that came back down is remembered (a choice). */
export const FAILED_DAYS = 28;
/** The workouts a load done in the plan is looked for among (a choice): a load too heavy never goes under one. */
export const HELD_RUN = 8;
/** The rep a set left in the workout is allowed for tiredness (a choice). */
export const TIRED = 1;

/** A lift as the rule reads it: its plan, and the loads it has one at a time, the next one either way or null at the end. */
export interface Lift {
  lo: number;
  hi: number;
  /** What is moved besides the load: body weight, on a lift that moves it, 0 where it is not known. */
  body: number;
  /** Whether its reps say what another load allows: not on a hold, nor where what is moved is not known. */
  reads: boolean;
  below(w: number): number | null;
  above(w: number): number | null;
  /** How far the load usually goes up from `w`, the biggest first: the sizes to try, each smaller where the one before is too far. None where the next load there is comes next. */
  sizes(w: number): readonly number[];
  /** The biggest jump asked without its reps saying the next load can be done, on a free weight; null on a stack, where a set lost is safe. */
  free: number | null;
}

/** One workout of a lift as the rule reads it: its load, and the reps of its planned sets there, a missed one as 0. */
export interface Try {
  x: Worked;
  w: number;
  reps: number[];
  /** The same with the reps left beyond the plan's reserve, on a set rated clearly easy (spareOver). */
  felt: number[];
  /** The load asked for that no set reached the floor at, where the sets left came down from it. */
  over: number | null;
  /** A set was stopped short of the plan with the plan's reps still in it, as it was rated (stoppedEarly). */
  early: boolean;
  /** Every set there was in the plan, but the workout was under the lifter's usual or not all of it was there (triesOf). */
  part: boolean;
  /** Done for other reps than the plan asks now: under them is no miss of this plan. */
  other: boolean;
}

const same = (a: number, b: number): boolean => Math.abs(a - b) < EPS_SAME;
const most = (a: readonly number[]): number => Math.max(...a);
const least = (a: readonly number[]): number => Math.min(...a);
const sum = (a: readonly number[]): number => a.reduce((t, r) => t + r, 0);

/** Whether `r` reps are too few for the plan: under the floor, or none. */
export const under = (r: number, lo: number): boolean => r < 1 || r < floorOf(lo);

/** The reps the same effort gives at load `x` as `r` reps at `w`, or null with nothing to read them by. No reps read as one, since the most a lifter can lift once is under that load. */
export function lands(L: Pick<Lift, 'body' | 'reads'>, w: number, r: number, x: number): number | null {
  if (!L.reads || !(w + L.body > 0) || !(x + L.body > 0)) return null;
  return rtfAt(e1At(w + L.body, Math.max(1, r)), x + L.body);
}
/** Whether reps read at a load come to `r`; with none to read, the plan is taken at its word. */
export const gives = (n: number | null, r: number): boolean => n == null || n >= r - EPS;

/** The heaviest load under `w` that `ok` allows, else the lightest there is; null with none. */
export function lighterThan(L: Pick<Lift, 'below'>, w: number, ok: (x: number) => boolean): number | null {
  let last: number | null = null;
  for (let x = L.below(w); x != null; x = L.below(x)) {
    if (ok(x)) return x;
    last = x;
  }
  return last;
}
/** The heaviest load over `w` and at or under `top` that `ok` allows, or null. */
function heaviestTo(L: Pick<Lift, 'above'>, w: number, top: number, ok: (x: number) => boolean): number | null {
  let best: number | null = null;
  for (let x = L.above(w); x != null && x <= top + EPS; x = L.above(x)) if (ok(x)) best = x;
  return best;
}
/** The load over `w` nearest `at`, the heavier on a tie, or null: a step from a load typed in the other unit lands beside one the lifter has. */
function upTo(L: Lift, w: number, at: number): number | null {
  let x = L.above(w);
  for (let y = x; y != null && x != null && Math.abs(y - at) <= Math.abs(x - at) + EPS; y = L.above(y)) x = y;
  return x;
}

/** A share of what a lift moves at load `w`, as a load. With no body weight to read an assisted lift by, its help goes up by the share a load goes down. */
export const shareOf = (w: number, body: number, share: number): number =>
  w < 0 && !(body > 0) ? w * (2 - share) : (w + body) * share - body;

/** The load nearest `want` at or under `w`, the lighter on a tie; `w` itself where nothing lighter is as near. */
export function nearest(L: Pick<Lift, 'below'>, w: number, want: number): number {
  let best = w;
  for (let x: number | null = w; x != null; x = x > want ? L.below(x) : null)
    if (Math.abs(x - want) <= Math.abs(best - want) + EPS) best = x;
  return best;
}

/** What a lift is asked next. `beat`: last time's reps, at this load. `back`: the plan again, after one bad day at a load
    done for it. `heavy`, `stuck`: down, because the load was too heavy, or about 10% off to build back up. `up`: the next
    load (`past`: more than a step, by reps well past the plan; `run`: because every set reached the top STUCK_RUN workouts
    in a row, though its reps say it gives fewer than the floor). `more`: this load for the top of the plan or more, the
    `next` load coming once every set reaches `at` (null: too big a jump to say), after `left` more workouts like the last
    or, where it came back down, from the day `until`; `far`, one a free weight is asked for by its reps alone; or none
    heavier (`next` null). `big`, a jump no reps near the plan's say can be done. */
type Step =
  | { k: 'beat' | 'back' | 'stuck'; w: number }
  | { k: 'up'; w: number; past: boolean; run: boolean; big: boolean }
  | { k: 'heavy'; w: number; r: number }
  | {
      k: 'more';
      w: number;
      next: number | null;
      at: number | null;
      left: number | null;
      until: string | null;
      far: boolean;
    };

/** A step up that came back down: the loads it was from and to, the reps every set had before it, and the day it came down. */
export interface Failed {
  from: number;
  to: number;
  reps: number;
  date: string;
}

/* ---------- one table ---------- */

/* What a lift is asked next is one table (V, 2026-12-27). A workout ends one of three ways at its load, against the plan,
   and the answer is read from that ending and from whether it is the third in a row there to end so:

                         once or twice                                   the third in a row
     missed              the same again; far too few reps, lighter now   one number of reps: about 10% off;
                                                                         a range, no rep gained: the load its reps suit
     made (in the plan)  the same again, one rep more in all             the same reps each time: one rep more a set
     top (every set)     the next load, once the reps say it fits        the next load

   `comeDown`, `oneMore` and `goOn` are its three rows. A plan of one number is missed by any set under it, a range only
   where even the best set is. */
type Ending = 'missed' | 'made' | 'top';
/** How a workout ended at its load (the table). One the load failed outright on is missed. */
export function endingOf(L: Pick<Lift, 'lo' | 'hi'>, t: Try): Ending {
  if (t.over == null && least(t.felt) >= L.hi) return 'top';
  return t.over != null || (L.lo === L.hi ? least(t.reps) : most(t.felt)) < L.lo ? 'missed' : 'made';
}
/** Whether a lift's last workout is the third in a row at load `w` to end as it did; one done for other reps is no miss. */
function third(L: Pick<Lift, 'lo' | 'hi'>, T: readonly Try[], w: number): boolean {
  const run = T.slice(-STUCK_RUN),
    end = endingOf(L, run[run.length - 1]);
  return (
    run.length === STUCK_RUN &&
    run.every(t => same(t.over ?? t.w, w) && endingOf(L, t) === end && !(end === 'missed' && t.other))
  );
}

/* Missed. Lighter now is not for one bad day at a load that made the plan the time before, in one set at least, also
   where the sets left that day were lowered: it is asked once more, but never at the third miss in a row. A load too
   heavy never goes under one done in the plan the last time it was used, since what was lifted says more than an estimate.
   A set the lifter stopped early, by its own rating, says nothing of the load being too heavy. */
/** The ask when a lift's load is too heavy for its plan or stuck there, or null when it is neither; `T`, its workouts since its last break, oldest first; `changed`, that the last of them was done under another plan. */
export function comeDown(L: Lift, T: readonly Try[], changed = false): Step | null {
  const a = T[T.length - 1];
  if (!a || (a.early && a.over == null) || endingOf(L, a) !== 'missed') return null;
  const { lo, hi } = L,
    w = a.over ?? a.w,
    best = a.over != null ? 0 : most(a.felt),
    before = T.slice(0, -1),
    last = before[before.length - 1],
    stuck = third(L, T, w);
  // With every set in the plan then, any day under it is a bad one; with some, only one no set reached the floor on.
  if (last && last.over == null && same(last.w, w)) {
    const bad = madeAll(last, lo) ? best < lo : most(last.reps) >= lo && under(best, lo) && !(lo === hi && stuck);
    if (bad) return { k: 'back', w };
  }
  // Where the sets left came down that day and suited the plan, the lift goes on from them, short of the load that was too heavy.
  const from = a.over != null ? a.w : w,
    on = a.over != null && !under(most(a.felt), lo) ? goOn(L, a).w : null,
    suits = on != null && on > w - EPS_SAME ? a.w : on;
  const fits = suits ?? lighterThan(L, from, x => gives(lands(L, from, most(a.felt), x), lo)),
    held = before
      .slice(-HELD_RUN)
      .filter((t, i, all) => t.w < w - EPS_SAME && madeAll(t, lo) && !all.slice(i + 1).some(u => same(u.w, t.w)))
      .map(t => t.w),
    to = fits == null ? null : Math.max(fits, ...held);
  // The reps the load that was too heavy says of the lighter one, within the plan: 25 lb for 5 is 20 lb for 11, not for 8.
  const down = (x: number): Step => ({
    k: 'heavy',
    w: x,
    r: Math.max(lo, Math.min(hi, Math.floor((lands(L, from, most(a.felt), x) ?? lo) + EPS)))
  });
  if (under(best, lo)) return to == null ? null : down(to);
  if (stuck && lo === hi) {
    const off = nearest(L, w, shareOf(w, L.body, BACK_OFF));
    return off < w - EPS_SAME ? { k: 'stuck', w: off } : null;
  }
  // Nothing gained since the first of the three, against as many of its sets as the last did there; the reps at a load that failed outright are not kept.
  const first = T[T.length - STUCK_RUN],
    low = stuck && first.over == null && sum(a.reps) <= sum(first.reps.slice(0, a.reps.length));
  return to != null && best < lo && (changed || low) && (lands(L, w, best, to) ?? 0) <= hi + PAST + EPS
    ? down(to)
    : null;
}

/* One step a lift (V, 2026-12-27): how far its load goes up from `w`, read by the target and by the plus button, so the
   two can't differ. The biggest usual size that lands within a rep of the plan's bottom and on the floor or better; where
   it is too far, or just came back down, the next size down; and with none, the next load there is. It never goes past a
   load that came back down of late from any load under this one: 380 failed from 360, so 370 goes to 380, not 390. */
/** The load a lift goes up to from `w`, or null with none heavier; `fails`, its steps up that came back down (failsOf). */
export function stepUp(L: Lift, w: number, fails: readonly Failed[] = []): number | null {
  const need = L.lo > 0 ? Math.max(L.lo - 1, floorOf(L.lo)) : 0;
  for (const s of L.sizes(w)) {
    const x = upTo(L, w, w + s);
    if (x != null && !isOut(x, w, fails) && gives(lands(L, w, L.hi, x), need)) return x;
  }
  return L.above(w);
}
/** Whether load `x` is out of reach from `w` for now: at or past one that came back down from `w`, or past one that did from another load. */
const isOut = (x: number, w: number, fails: readonly Failed[]): boolean =>
  fails.some(f => (same(f.from, w) ? x >= f.to - EPS_SAME : f.to > w + EPS_SAME && x > f.to + EPS_SAME));

/** Where minus goes from `w`: the load whose plus comes back to it, else the next lighter one; null with none lighter. */
export function stepDown(L: Lift, w: number): number | null {
  const next = L.below(w),
    most = Math.max(0, ...L.sizes(w));
  for (let x = next; x != null && w - x <= most + EPS_SAME; x = L.below(x)) {
    const u = stepUp(L, x);
    if (u != null && same(u, w)) return x;
  }
  return next;
}

/* What a lift is asked once its load suits the plan. Every planned set at the top of the plan brings the next load
   (stepUp), once the reps say it lands on the floor or better; until then the load stays, for the top of the plan or more,
   and the reps it comes at are said where they are near. Reps well past the plan go straight to the load they give the
   middle of the plan at. A step that came back down is out, and anything heavier with it: a smaller one is taken, or one
   more rep a set than last time first. A lift taken down goes back up by its steps.
   Not everyone goes past the reps shown, and no lift is left waiting (V, 2026-12-27): every set at the top STUCK_RUN
   workouts in a row, and the next load is asked for however few reps it may give, one set to find out and the rest back
   down if it is too heavy; but not one that just came back down, nor one far over a free weight (Lift's free) that the
   reps don't say can be done. */
/** The ask of a lift whose last workout was `t`; `to`, the load a lift taken down goes back up to; `fails`, its steps up that came back down (failsOf); `row`, how many workouts in a row reached the top there (rowAt); `out`, where the reps are an all-out set's, the reserve its plan asks. */
export function goOn(
  L: Lift,
  t: Pick<Try, 'w' | 'felt'>,
  {
    to = null,
    fails = [],
    row = 1,
    out = null
  }: { to?: number | null; fails?: readonly Failed[]; row?: number; out?: number | null } = {}
): Step {
  const { lo, hi } = L,
    w = t.w,
    have = least(t.felt),
    fl = floorOf(lo);
  if (have < hi) return { k: 'beat', w };
  const x = stepUp(L, w, fails);
  if (x == null) return { k: 'more', w, next: null, at: null, left: null, until: null, far: false };
  if (to != null && w < to - EPS_SAME) return { k: 'up', w: Math.min(to, x), past: false, run: false, big: false };
  const again = fails.find(f => isOut(x, w, [f])) ?? null,
    far = L.free != null && x - w > L.free + EPS_SAME,
    first = Math.max(hi, again ? Math.floor(again.reps) + 1 : hi);
  let at = first;
  while (at <= hi + PAST && !gives(lands(L, w, at, x), fl)) at++;
  const near = at <= hi + PAST,
    ready = near ? have >= at - EPS : have >= first && gives(lands(L, w, have, x), fl);
  if (!ready && (again || far || row < STUCK_RUN))
    return {
      k: 'more',
      w,
      next: x,
      at: near ? at : null,
      left: again || far ? null : STUCK_RUN - row,
      until: again && !far ? addDays(again.date, FAILED_DAYS + 1) : null,
      far
    };
  // An all-out set's reps are all there were: read at most to E1_MAX_REPS, less the plan's reserve and one for tiredness.
  const all = out == null ? have : Math.min(have, Math.max(E1_MAX_REPS, hi)),
    less = out == null ? 0 : out + TIRED;
  const past =
    L.reads && (out != null || have >= hi + CLEARLY_OFF)
      ? heaviestTo(L, w, w * MOST_UP, y => {
          const n = lands(L, w, all, y);
          return !isOut(y, w, fails) && gives(n == null ? null : n - less, (lo + hi) / 2);
        })
      : null;
  return { k: 'up', w: Math.max(x, past ?? x), past: past != null && past > x + EPS_SAME, run: !ready, big: !near };
}

/* One rep more (V, 2026-12-27; every set, 2026-12-29). Gray is last time's reps, so a tap saves nothing that wasn't done;
   that is also why a lifter who only taps would do the same for good. So on a rep range every set short of the top asks for
   one rep more, each workout for as long as they come, as a range is climbed in the programs lifters run. It starts at the
   first workout up at a load that gave fewer reps than the plan, and after the same reps STUCK_RUN workouts in a row.
   Read from the log: nothing is saved for it. */
/** Whether a lift's sets ask for one rep more than last time; `T`, its workouts since its last break, oldest first. */
export function oneMore(L: Lift, T: readonly Try[]): boolean {
  const a = T[T.length - 1],
    b = T[T.length - 2];
  if (!a || a.over != null || L.lo === L.hi || !a.reps.length || least(a.reps) >= L.hi) return false;
  if (comeDown(L, T) || goOn(L, a).k !== 'beat') return false;
  if (sameThree(T)) return true;
  if (!b || b.w < a.w - EPS_SAME) return !!b && most(a.felt) < L.lo;
  return same(b.w, a.w) && oneMore(L, T.slice(0, -1)) && a.reps.every((r, i) => r >= L.hi || r > (b.reps[i] ?? 0));
}

/** The reps of each of a lift's last STUCK_RUN workouts where they were the same in all of them, or null. */
export function sameThree(T: readonly Try[]): readonly number[] | null {
  const run = T.slice(-STUCK_RUN);
  return run.length === STUCK_RUN && alike(run) ? run[0].reps : null;
}
/** Whether workouts are the same: one load, none of them failed outright, and the same reps set by set. */
const alike = (run: readonly Try[]): boolean =>
  run.every(t => t.over == null && same(t.w, run[0].w) && t.reps.join() === run[0].reps.join());

/** Whether every set of a workout at its load was in the plan. */
const madeAll = (t: Try, lo: number): boolean => t.over == null && madeThere(t, lo);
/** The same of the sets at its load alone, whatever load failed before them that day. */
const madeThere = (t: Try, lo: number): boolean => least(t.reps) >= lo;

/** Whether the last STUCK_RUN workouts of a lift ended the same way, every set at the top of the plan `hi` or the same reps in each: they count then, also where the lifter left before the last sets. */
function endedAlike(T: readonly Try[], hi: number): boolean {
  const run = T.slice(-STUCK_RUN);
  return (
    run.length === STUCK_RUN &&
    (alike(run) || run.every(t => t.over == null && same(t.w, run[0].w) && least(t.felt) >= hi))
  );
}

/** The reps to expect the first time at load `x`, after `r` reps at `w`: the bottom of the plan where it lands within a rep of it, since one rep is noise; else what it gives, never under the floor. */
export function expected(L: Lift, w: number, r: number, x: number): number {
  const n = lands(L, w, r, x);
  return n == null || n >= L.lo - 1 - EPS ? L.lo : Math.max(fineAtFirst(L.lo), Math.floor(n + EPS));
}

/** The reps left beyond the reserve a plan asks that count as reps: only where the set was rated clearly easy (CLEARLY_EASY). None for a set not rated. */
export const spareOver = (spare: number | null | undefined, want: number): number =>
  spare != null && spare > want && spare >= Math.min(CLEARLY_EASY.top, want + CLEARLY_EASY.over) ? spare - want : 0;

/* The sets left in a workout, after a set of `r` reps at `w` with `spare` left in reserve (null: not rated), on a plan
   that leaves `want`; `aimed` is the reps this load is known to give, so a set that did what was asked never brings
   it down, or null the first time at a new one, where the floor and up is fine. Down, to the plan's bottom with a rep for tiredness, and no lower than `back`, a lighter load still good
   today: the one asked for, where a heavier one was typed, or one a set of this workout reached the plan at; up, to the middle of the plan, else the next load where
   it lands on the floor. */
/** The load and the reps to expect of the sets left, or null where they stay as they are; the same load with reps to go is `hi` or more. */
export function setsLeft(
  L: Lift,
  s: {
    w: number;
    r: number;
    spare: number | null;
    want: number;
    aimed: number | null;
    back: { w: number; r: number } | null;
  }
): { w: number; r: number } | null {
  const { lo, hi } = L,
    { w, r, spare, want } = s;
  const extra = spareOver(spare, want),
    felt = r + extra;
  // The most reps that say the load is too heavy today.
  const few = s.aimed == null ? floorOf(lo) - 1 : Math.min(lo, s.aimed) - CLEARLY_OFF;
  const up = felt >= hi + CLEARLY_OFF || (extra > 0 && felt >= hi),
    // A set stopped early with the plan's reps still in it, as it was rated, is not one too heavy.
    down = r < 1 || (!extra && r + Math.max(0, (spare ?? want) - want) <= few);
  if (!up && !down) return null;
  const all = r < 1 ? 1 : r + (spare ?? want);
  const left = (x: number): number | null => {
    const n = lands(L, w, all, x);
    return n == null ? null : n - want - TIRED;
  };
  const told = (x: number): { w: number; r: number } => ({
    w: x,
    r: Math.max(1, Math.min(hi, Math.floor((left(x) ?? lo) + EPS)))
  });
  if (down) {
    const fits = lighterThan(L, w, y => gives(left(y), lo)),
      // A set that still made the floor doesn't drop to a load far too light: the next one up then, where it gives the floor.
      far = fits != null && !under(felt, lo) && (left(fits) ?? 0) > hi + PAST + EPS,
      nearer = far ? L.above(fits) : null,
      x = nearer != null && nearer < w - EPS_SAME && gives(left(nearer), floorOf(lo)) ? nearer : far ? null : fits;
    if (s.back && s.back.w < w - EPS_SAME && s.back.w > (x ?? 0) + EPS_SAME)
      return { w: s.back.w, r: Math.max(1, Math.min(hi, s.back.r)) };
    return x != null ? told(x) : null;
  }
  const far = L.reads ? heaviestTo(L, w, w * MOST_UP, y => gives(left(y), (lo + hi) / 2)) : null,
    next = L.above(w);
  const x = far ?? (next != null && gives(left(next), floorOf(lo)) ? next : null);
  return x != null ? told(x) : r < hi ? { w, r: hi } : null;
}

/* ---------- a lift's workouts, as the rule reads them ---------- */

/* A set under the plan is a miss of the load asked for, whatever came after it: the same load, lighter sets or leaving (V,
   2026-12-27, on 225 lb for 5, 4 and stop: at the third such day in a row the load comes down). Every set there in the plan
   but a workout under the lifter's usual, or fewer than planned because the rest were lighter by choice, says the load can
   be done and no more than that (`part`): it counts with the others where half the planned sets were done, there or in all
   with none under the plan. Fewer say nothing, nor do sets at a lighter load than was asked, nor one failed beyond it. */
/** A lift's workouts since `from`, oldest first, those that say something of its load (above); `loadOf` reads the load a workout is built on, `want` is the reserve its plan asks. */
export function triesOf(
  xs: readonly Worked[],
  plan: Plan,
  want: number,
  from: string,
  loadOf: (x: Worked) => number
): Try[] {
  const lo = +plan.repMin,
    n = +plan.sets || Infinity;
  const heavy = (ps: readonly ExPoint[]): boolean =>
    ps.every(p => under(feltOf(p, want), lo) && !stoppedEarly(p, want, lo));
  return xs.flatMap(x => {
    const w = loadOf(x),
      g = x.goal?.w ?? null,
      all = [...x.pts, ...(x.miss ?? [])],
      sets = triedAt(x, w).slice(0, Math.max(1, n)),
      reps = sets.map(p => p.r);
    if (x.date < from || !sets.length) return [];
    const asked = g != null && g > w + EPS_SAME ? triedAt(x, g).slice(0, Math.max(1, n)) : [];
    const over = asked.length && heavy(asked) ? g : null,
      short = x.short === 'sets' && over == null,
      made = over == null && least(reps) >= lo;
    // A set heavier than asked counts as one there. Fewer than planned is read against the lifter's usual (usual.ts idxShort), or one who always does fewer would never move.
    const there = all.filter(p => p.w > w - EPS_SAME).length,
      part = made && (x.short != null || (g != null && same(w, g) && there < Math.min(n, all.length)));
    const few = sets.length * 2 < n && !(all.length * 2 >= n && all.every(p => p.r >= lo));
    if (part && few) return [];
    if (short && (heavy(sets) ? g == null || w > g + EPS_SAME : g != null && w < g - EPS_SAME)) return [];
    const felt = sets.map(p => feltOf(p, want));
    return [
      {
        x,
        w,
        reps,
        felt,
        over,
        early: sets.some(p => stoppedEarly(p, want, lo)),
        part,
        other: !!x.rr && !sameRR(x.rr, [lo, +plan.repMax])
      }
    ];
  });
}
/** A lift's workouts without the last ones done in part: the ask before them stands, until the third in a row that ended the same (endedAlike), or a lifter always short of time would never move; `hi`, the top of the plan. */
export function heard(T: readonly Try[], hi: number): Try[] {
  let k = T.length;
  while (k > 1 && T[k - 1].part && !endedAlike(T.slice(0, k), hi)) k--;
  return T.slice(0, k);
}
/** Whether a set was stopped short of the plan with the plan's reps still in it, as it was rated: not one too heavy. */
const stoppedEarly = (p: Pick<ExPoint, 'r' | 'rir'>, want: number, lo: number): boolean =>
  p.r >= 1 && p.r < lo && p.r + Math.max(0, (p.rir ?? want) - want) >= lo;
/** A set's reps, with the ones left beyond the reserve its plan asks where it was rated clearly easy (spareOver). */
export const feltOf = (p: Pick<ExPoint, 'r' | 'rir'>, want: number): number => p.r + spareOver(p.rir, want);

/** How many of a lift's last workouts in a row at load `w` had every planned set there at the top of the plan `hi` or past it. A step up from it missed since doesn't start the count again: the step is asked once more. */
export function rowAt(T: readonly Try[], w: number, hi: number): number {
  // Workouts at a heavier load tried since say nothing of this one.
  const at = T.filter(t => (t.over ?? t.w) < w + EPS_SAME);
  let n = 0;
  for (let i = at.length - 1; i >= 0 && same(at[i].w, w) && least(at[i].felt) >= hi; i--) n++;
  return n;
}

/** The load a lift taken down is building back to, or null once it is back there (or was never taken down). */
export function buildingTo(T: readonly Try[]): number | null {
  return T.reduce<number | null>((to, t) => {
    const goal = t.x.goal?.to ?? to;
    return goal != null && t.w < goal - EPS_SAME ? goal : null;
  }, null);
}

/* The steps up that came back down, each from its own load: the last one taken from it. It came back down where a set there
   fell under the plan's bottom and the lift was done lighter after; or where the lifter stayed at the load though the
   reps didn't say the next could be done (goOn's run): left alone on purpose, or tried without being asked for and under
   the floor as those reps said, it isn't asked for at every workout. One made since, in one set at least, is done with,
   also where the sets left were done lighter. */
/** A lift's steps up that came back down within FAILED_DAYS of `now`, by the load each was from. */
export function failsOf(L: Pick<Lift, 'lo' | 'body' | 'reads'>, T: readonly Try[], now: string): Failed[] {
  const out: Failed[] = [],
    seen: number[] = [];
  for (let i = T.length - 1; i > 0; i--) {
    const from = T[i - 1],
      done = T[i],
      goal = done.x.goal?.w ?? null;
    if (seen.some(w => same(w, from.w))) continue;
    // The next load it was asked for, or the lightest it tried by itself, that was not to be had.
    const over = [...(goal != null ? [goal] : []), ...done.x.pts.filter(p => under(p.r, L.lo)).map(p => p.w)].filter(
      w => w > from.w + EPS_SAME
    );
    const next = over.length ? least(over) : null;
    // One it tried by itself is judged by its latest reps, not by those of that day: a heavy single holds nothing back once they say it fits.
    const asked = goal != null && goal > from.w + EPS_SAME,
      by = asked ? from : T[T.length - 1];
    const stayed =
      done.over == null &&
      same(done.w, from.w) &&
      next != null &&
      !gives(lands(L, by.w, least(by.felt), next), floorOf(L.lo));
    const to = stayed ? next : (done.over ?? done.w);
    if (!(to > from.w + EPS_SAME)) continue;
    seen.push(from.w);
    let j = i;
    while (!stayed && j < T.length && T[j].over == null && T[j].w >= to - EPS_SAME) j++;
    const back = T[j],
      missed = stayed || done.over != null || least(T[j - 1].reps) < L.lo;
    const made = T.slice(j).some(t => t.x.pts.some(p => p.w >= to - EPS_SAME && p.r >= L.lo));
    if (back && missed && !made && daysBetween(back.x.date, now) <= FAILED_DAYS)
      out.push({ from: from.w, to, reps: least(from.felt), date: back.x.date });
  }
  return out;
}
