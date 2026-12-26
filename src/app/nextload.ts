/* When a lift's load is too heavy, when it is stuck, and how large its next step may be: read from its workouts, one
   rule each (V, 2026-12-25), which the cases of the ask (engine.ts) decide by, a timed hold's too. None of them picks a
   load; the engine does, on the loads the lift has. Leaving early is not failing: a workout whose sets were left out is
   read only where one of them reached the range, which says the load can be done. */

import type { Plan } from './types';
import type { ExPoint, Exposure } from './model';

import { EPS, EPS_SAME } from './util';
import { triedAt } from './usual';

/** Reps under the bottom of the range that are out of reach (a convention): a step up that would land this far under is too big, and one that did was too heavy. */
export const FAR_UNDER = 3;
/** A tenth of a hold's time stands for a rep (a convention). */
const HOLD_REP = 0.1;
/** Workouts in a row with every set under what was asked and under the range that make a load too heavy. */
export const HEAVY_RUN = 2;
/** Workouts in a row with reps missed at one load, on a plan of one number of reps, that make a lift stuck (a convention). */
export const STUCK_RUN = 3;
/** What a stuck lift goes back to, as a share of the load moved: about 10% off (a rule of thumb). */
export const BACK_OFF = 0.9;

/** One workout of a lift as these rules read it: its working load, its planned sets there as tried, and how they stand against the range. */
export interface Try {
  x: Exposure;
  w: number;
  sets: (ExPoint & { missed?: true })[];
  /** Every set there, those past the plan's count too. */
  every: (ExPoint & { missed?: true })[];
  /** The most reps of a set there. */
  best: number;
  /** Every set there under the bottom of the range. */
  under: boolean;
  /** A planned set under it. */
  missed: boolean;
}

/** A lift's workouts since `from` as tried, oldest first; `loadOf` reads a workout's working load. */
export function triesOf(xs: readonly Exposure[], plan: Plan, from: string, loadOf: (x: Exposure) => number): Try[] {
  const lo = +plan.repMin;
  return xs.flatMap(x => {
    if (x.date < from) return [];
    const w = loadOf(x),
      every = triedAt(x, w),
      sets = every.slice(0, Math.max(1, +plan.sets || Infinity)),
      best = Math.max(...every.map(p => p.r)),
      left = x.short === 'sets';
    if (!sets.length || (left && best < lo)) return [];
    return [{ x, w, sets, every, best, under: best < lo, missed: !left && sets.some(p => p.r < lo) }];
  });
}

const same = (a: number, b: number): boolean => Math.abs(a - b) < EPS_SAME;

/* Whether a workout reached what it was asked. One saved before the goal was kept is read against the one before it at
   that load, as its target was: more reps over the same sets. */
function beatAsk(a: Try, before: Try | undefined): boolean {
  if (a.x.goal) return !!a.x.reached;
  if (!before || !same(before.w, a.w)) return false;
  const sum = (s: readonly ExPoint[]): number => s.reduce((t, p) => t + p.r, 0);
  return sum(a.sets.slice(0, before.sets.length)) > sum(before.sets);
}

/** Whether every set fell short of what was asked: under the reps asked of each, or the reps in total not reached. */
const shortOfAsk = (a: Try, before: Try | undefined): boolean =>
  a.x.goal?.kind === 'load' ? a.sets.every(p => p.r < (a.x.goal?.r ?? 0)) : !beatAsk(a, before);

/** Whether `r` reps (or seconds) are far under `bottom`. */
const farUnder = (r: number, bottom: number, timed: boolean): boolean =>
  r <= bottom - FAR_UNDER * (timed ? bottom * HOLD_REP : 1) + EPS;

/** Whether the load of the workout at `i` was done before it, with no planned set under the range, there or heavier. */
const doneBefore = (T: readonly Try[], i: number): boolean =>
  T.slice(0, Math.max(0, i)).some(t => t.w >= T[i].w - EPS_SAME && !t.missed);

/** Whether workout `x` was one bad day: every set under the range at a load done before. */
export function badDay(T: readonly Try[], x: Exposure): boolean {
  const i = T.findIndex(t => t.x === x);
  return i >= 0 && T[i].under && doneBefore(T, i);
}

/** Whether a lift's load is too heavy: every set short of both what was asked and the range twice in a row, or once by far at a load just stepped up to, never done before. */
export function tooHeavy(T: readonly Try[], repMin: number, timed = false): boolean {
  const run = T.slice(-HEAVY_RUN),
    a = run[run.length - 1];
  const fails = (t: Try): boolean => t.under && shortOfAsk(t, T[T.indexOf(t) - 1]);
  if (!a || !fails(a)) return false;
  const before = T[T.length - 2],
    g = a.x.goal;
  if (before && a.w > before.w + EPS_SAME && !doneBefore(T, T.length - 1)) {
    const asked = g && g.kind === 'load' ? Math.min(g.r, repMin) : repMin;
    if (farUnder(a.best, asked, timed)) return true;
  }
  return run.length === HEAVY_RUN && run.every(fails);
}

/** The heaviest load under `w` done in the range, no reps missed at it (or lighter) since: what a load too heavy comes down to at the least, as a load done says more than an estimate. Null where there is none. */
export function doneUnder(T: readonly Try[], w: number): number | null {
  let held: number | null = null;
  for (const t of T) {
    if (t.missed && held != null && t.w <= held + EPS_SAME) held = null;
    if (!t.missed && t.w < w - EPS_SAME && (held == null || t.w > held)) held = t.w;
  }
  return held;
}

/** Whether a lift on one number of reps is stuck: reps missed at one load, STUCK_RUN workouts in a row. */
export function stuckRun(T: readonly Try[], plan: Plan): boolean {
  const run = T.slice(-STUCK_RUN);
  return +plan.repMin === +plan.repMax && run.length === STUCK_RUN && run.every(t => t.missed && same(t.w, run[0].w));
}

/** Whether not one set reached the bottom of the range, STUCK_RUN workouts in a row. */
export const noneReached = (T: readonly Try[]): boolean =>
  T.length >= STUCK_RUN && T.slice(-STUCK_RUN).every(t => t.under);

/** The load a lift taken down about 10% is building back to, or null once it is back there (or was never taken down). */
export function buildingTo(T: readonly Try[]): number | null {
  return T.reduce<number | null>((to, t) => {
    const goal = t.x.goal?.to ?? to;
    return goal != null && t.w < goal - EPS_SAME ? goal : null;
  }, null);
}

/** Whether the lift was brought down, reps missed, from a load it had gone up to by a full step (`full` gives the usual step from a load). */
export function loweredAfterStep(T: readonly Try[], full: (w: number) => number): boolean {
  return T.some((t, j) => {
    const high = T[j - 1];
    if (!high || !high.missed || !(t.w < high.w - EPS_SAME)) return false;
    let i = j - 1;
    while (i > 0 && T[i - 1].w >= high.w - EPS_SAME) i--;
    return i > 0 && T[i].w - T[i - 1].w >= full(T[i - 1].w) - EPS_SAME;
  });
}

/** Whether a load that allows `reps` (by the lift's estimate) is too big a step: far under the bottom of the range, or not one rep. */
export const tooBig = (reps: number, repMin: number): boolean => reps < 1 || farUnder(reps, repMin, false);
