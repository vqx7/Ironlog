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
import { CLEARLY_EASY, CLEARLY_OFF, E1_MAX_REPS, e1At, fineAtFirst, floorOf, rtfAt, workLoad } from './formulas';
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

/* Whether the load has to come down. `T` is the lift's workouts since its last break, oldest first; `changed`, that the
   last of them was done under another plan. Too heavy is not one set reaching the floor. One bad day at a load that made
   the plan the time before, in one set at least, is asked once more, also where the sets left that day were lowered; and
   a load too heavy never goes under one done in the plan the last time it was used, since what was lifted says more than
   an estimate.
   A set the lifter stopped early, by its own rating, says nothing of the load being too heavy. */
/** The ask when a lift's load is too heavy for its plan or stuck there, or null when it is neither. */
export function comeDown(L: Lift, T: readonly Try[], changed = false): Step | null {
  const a = T[T.length - 1];
  if (!a || (a.early && a.over == null)) return null;
  const { lo, hi } = L,
    w = a.over ?? a.w,
    best = a.over != null ? 0 : most(a.felt),
    before = T.slice(0, -1),
    last = before[before.length - 1];
  const done = (t: Try): boolean => madeAll(t, lo);
  // A day the load failed outright is one of the run, also where the sets left were lowered.
  const run = T.slice(-STUCK_RUN),
    stuck = run.length === STUCK_RUN && run.every(t => same(t.over ?? t.w, w)),
    missed = lo === hi && stuck && run.every(t => t.over != null || least(t.reps) < lo);
  // With every set in the plan then, any day under it is a bad one; with some, only one no set reached the floor on, and never the third miss in a row.
  if (
    last &&
    last.over == null &&
    same(last.w, w) &&
    (done(last) ? best < lo : !missed && most(last.reps) >= lo && under(best, lo))
  )
    return { k: 'back', w };
  // Where the sets left came down that day and suited the plan, the lift goes on from them, short of the load that was too heavy.
  const from = a.over != null ? a.w : w,
    on = a.over != null && !under(most(a.felt), lo) ? goOn(L, a).w : null,
    suits = on != null && on > w - EPS_SAME ? a.w : on;
  const fits = suits ?? lighterThan(L, from, x => gives(lands(L, from, most(a.felt), x), lo)),
    held = before
      .slice(-HELD_RUN)
      .filter((t, i, all) => t.w < w - EPS_SAME && done(t) && !all.slice(i + 1).some(u => same(u.w, t.w)))
      .map(t => t.w),
    to = fits == null ? null : Math.max(fits, ...held);
  const down = (x: number): Step => ({
    k: 'heavy',
    w: x,
    r: suits != null || x > (fits ?? x) ? lo : expected(L, from, most(a.felt), x)
  });
  if (under(best, lo)) return to == null ? null : down(to);
  if (missed) {
    const off = nearest(L, w, shareOf(w, L.body, BACK_OFF));
    if (off < w - EPS_SAME) return { k: 'stuck', w: off };
  }
  // Nothing gained since the first of them, against as many of its sets as the last did there; the reps at a load that failed outright are not kept.
  const low =
    stuck &&
    lo < hi &&
    run.every((t, i) => (t.over != null ? i > 0 : most(t.reps) < lo)) &&
    sum(a.reps) <= sum(run[0].reps.slice(0, a.reps.length));
  if (to != null && best < lo && (changed || low) && (lands(L, w, best, to) ?? 0) <= hi + PAST + EPS) return down(to);
  return null;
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

/* One rep more (V, 2026-12-27). Gray is last time's reps, so a tap saves nothing that wasn't done; that is also why a
   lifter who only taps repeats 9, 9, 8 for good. On a rep range, the same reps at one load STUCK_RUN workouts in a row,
   and the next asks for one rep more on the first set with the fewest; and when it comes, the workout after asks for the
   next one, on the set that is then the lowest. When it doesn't, the gray is back until three are the same again. Read
   from the log: nothing is saved for it. */
/** The planned set (from 0) that asks for one rep more than last time, or null; `T`, the lift's workouts since its last break, oldest first. */
export function oneMore(L: Lift, T: readonly Try[]): number | null {
  const run = T.slice(-STUCK_RUN),
    a = run[run.length - 1],
    b = run[run.length - 2];
  if (!a || a.over != null || L.lo === L.hi || !a.reps.length) return null;
  const low = least(a.reps);
  if (low >= L.hi || comeDown(L, T) || goOn(L, a).k !== 'beat') return null;
  if (run.length === STUCK_RUN && alike(run)) return a.reps.indexOf(low);
  const was = b && b.over == null && same(b.w, a.w) ? oneMore(L, T.slice(0, -1)) : null;
  return b && was != null && (a.reps[was] ?? 0) > b.reps[was] ? a.reps.indexOf(low) : null;
}

/** Whether workouts are the same: one load, none of them failed outright, and the same reps set by set. */
const alike = (run: readonly Try[]): boolean =>
  run.every(t => t.over == null && same(t.w, run[0].w) && t.reps.join() === run[0].reps.join());

/** Whether every set of a workout at its load was in the plan. */
export const madeAll = (t: Try, lo: number): boolean => t.over == null && least(t.reps) >= lo;

/** Whether the last STUCK_RUN workouts of a lift ended the same way, every set at the top of the plan `hi` or the same reps in each: they count then, also where the lifter left before the last sets. */
export function endedAlike(T: readonly Try[], hi: number): boolean {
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
   2026-12-27, on 225 lb for 5, 4 and stop: at the third such day in a row the load comes down). Left early with every rep
   made, a workout says the load can be done, and counts with the others where at least half the planned sets were. Fewer
   say nothing, nor does one heavy set beyond what was asked, nor sets at lighter loads done by choice, but where the whole
   workout was done (lighterAfter). */
/** A workout with every set at the load asked for in the plan and lighter ones by choice after them: it is read at the load asked for, never at the lighter one. `counts`, as one left early after its sets there does: at least half the planned sets were done there, or in all with none under the plan (12 at 55, then 12 and 12 at 50); else it says `nothing`. Null: any other workout, one whose sets are mostly there and under the top among them. */
export function lighterAfter(
  x: Pick<Worked, 'pts' | 'miss' | 'goal'>,
  plan: Plan,
  want: number
): 'counts' | 'nothing' | null {
  const g = x.goal?.w,
    n = +plan.sets,
    lo = +plan.repMin,
    all = [...x.pts, ...(x.miss ?? [])];
  if (g == null) return null;
  const at = all.filter(p => same(p.w, g)),
    after = all.filter(p => !same(p.w, g));
  if (!at.length || at.length >= n || !after.length) return null;
  if (at.some(p => p.r < lo) || after.some(p => p.w > g)) return null;
  if (same(workLoad(x.pts), g) && !at.every(p => feltOf(p, want) >= +plan.repMax)) return null;
  return at.length * 2 >= n || (all.length * 2 >= n && after.every(p => p.r >= lo)) ? 'counts' : 'nothing';
}
/** A lift's workouts since `from`, oldest first, those that say something of its load (above); `loadOf` reads the load a workout is built on, `want` is the reserve its plan asks. */
export function triesOf(
  xs: readonly Worked[],
  plan: Plan,
  want: number,
  from: string,
  loadOf: (x: Worked) => number
): Try[] {
  const lo = +plan.repMin;
  const read = (x: Worked, w: number): (ExPoint & { missed?: true })[] =>
    triedAt(x, w).slice(0, Math.max(1, +plan.sets || Infinity));
  const heavy = (ps: readonly ExPoint[]): boolean =>
    ps.every(p => under(feltOf(p, want), lo) && !stoppedEarly(p, want, lo));
  return xs.flatMap(x => {
    const lighter = lighterAfter(x, plan, want);
    if (x.date < from || lighter === 'nothing') return [];
    const w = loadOf(x),
      sets = read(x, w),
      reps = sets.map(p => p.r);
    if (!sets.length) return [];
    const g = x.goal && x.goal.w > w + EPS_SAME ? read(x, x.goal.w) : [];
    const over = g.length && heavy(g) ? (x.goal?.w ?? null) : null;
    if (over == null && x.short === 'sets' && !lighter) {
      const made = least(reps) >= lo,
        off = x.goal != null && (heavy(sets) ? w > x.goal.w + EPS_SAME : w < x.goal.w - EPS_SAME);
      if (off || (made ? sets.length * 2 < +plan.sets : heavy(sets) && !x.goal)) return [];
    }
    return [
      { x, w, reps, felt: sets.map(p => feltOf(p, want)), over, early: sets.some(p => stoppedEarly(p, want, lo)) }
    ];
  });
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
