/* Lift goals: which lifts can have one, where a goal stands in the log, and how far it is. Each reading of the log
   takes the model first (model.ts). */

import type { Exercise, Unit } from './types';
import type { Exposure, Model } from './model';
import { EXIn, everySet, exOnIn, machinesOf } from './model';
import { BEST_WEEKS, E1_MAX_REPS, bestFit, e1inv, fitE } from './formulas';
import { IDXIn, liftReadIn } from './logindex';
import { bwRefIn, bwRefLoadIn } from './setread';
import { loadReadOfIn } from './units';
import { EPS_SAME, PERCENT, WEEK_DAYS, addDays } from './util';

/** A goal is a load for reps, so a timed hold or an assisted lift has none. */
export function goalOk(ex: Pick<Exercise, 'timed' | 'assist'> | null | undefined): boolean {
  return !!ex && !ex.timed && !ex.assist;
}

/* The load still to add for the goal's reps: the goal's load less what the
   best estimate says is possible for those reps now (e1inv, the inverse of
   the estimate). The gap between the two estimates themselves overstates it
   by up to two thirds (35 lb shown for a 26 lb gap). */
export function goalGap(s: { g: { w: number; r: number }; cur: number }): number {
  return s.g.w - e1inv(s.cur, s.g.r);
}

/* A goal is a load for a number of reps (225 x 5), as lifters say it. Where
   it stands: reached when a working set matched it (that load or more, those
   reps or more) on or after the day it was set; otherwise the best estimate from the last 12 weeks against
   what the goal takes done to failure, by the same estimate the targets use
   (fitE), so a goal at any reps compares with sets at any reps. No
   date to reach it (V: guide, do not predict); on a lift whose estimate
   is a load anyone lifts, the gap is said as a load as well (goalLine). A goal a set had matched before it was set is
   said as done already, and earns nothing until a set matches it again. */
/** Where a lift's goal stands. */
export interface GoalState {
  g: { w: number; r: number };
  /** The day a set reached it, on or after the day it was set. */
  hit: string | null;
  /** The day a set had matched it before it was set, where none has since. */
  before: string | null;
  pct: number | null;
  cur: number | null;
  need: number | null;
  /** Whether `cur` comes from a set of few enough reps to state a 1RM from (E1_MAX_REPS). */
  stated: boolean;
  noBw: boolean;
}
/** The first workout of `exps` (one machine's, in order) with a set that matched a goal: `reach` kg or more for `r` reps or more, from the day `from` on; null with none. */
function goalHit(exps: readonly Exposure[], reach: number, r: number, from = ''): Exposure | null {
  for (const x of exps) if (x.date >= from && everySet(x).some(p => p.w >= reach && p.r >= r)) return x;
  return null;
}
/* Read on the other unit's equipment a goal can read heavier than it was set (225 lb reads 102.5 kg), so a set at it as
   set reaches it too: a change of unit never takes a goal reached away. */
/** The least load (kg) that matches a goal of `w` kg set in unit `u`, on lift `ex` as it stands. */
const goalReach = (M: Model, ex: Pick<Exercise, 'unit'>, w: number, u: Unit | null | undefined): number =>
  Math.min(w, loadReadOfIn(M, ex, w, u)) - EPS_SAME;

/** Where a lift's goal stands: the goal, the date a set reached it, how close the best estimate of 12 weeks is, and whether a weigh-in is missing; null with no goal. */
export function goalStateIn(M: Model, exId: string): GoalState | null {
  const ex = EXIn(M, exId);
  const g0 = ex.goal;
  if (!g0 || !goalOk(ex)) return null;
  // Set in the other unit, the goal is the load of this unit's equipment it reads as (loadReadIn): 100 kg is 220 lb.
  const g = { w: loadReadOfIn(M, ex, g0.w, ex.goalU), r: g0.r };
  // Since a new machine or gym (liftRead): a goal reached at another machine is not reached here.
  const exps = liftReadIn(M, exId);
  const bw = bwRefLoadIn(M, ex);
  // With no weigh-in a bodyweight lift has no load to compare: say so rather than a number read from the added load alone.
  const noBw = !!ex.bw && !(bwRefIn(M) > 0);
  const reach = goalReach(M, ex, g0.w, ex.goalU);
  const hit = goalHit(exps, reach, g.r, g0.on)?.date ?? null;
  const before = hit || !g0.on ? null : (goalHit(exps, reach, g.r)?.date ?? null);
  const need = fitE(g.w + bw, g.r, 0);
  const from = addDays(M.today(), -WEEK_DAYS * BEST_WEEKS);
  // Every set of the last BEST_WEEKS weeks, a lighter day's and a deload's too, by weight and reps alone as the bests read them.
  const best = bestFit(exps.filter(x => x.date >= from).flatMap(everySet), () => 0);
  const cur = best?.est ?? null;
  const pct = !noBw && need && cur ? Math.min(PERCENT, (cur / need) * PERCENT) : null;
  return { g, hit, before, pct, cur, need, stated: !!best && best.set.r <= E1_MAX_REPS, noBw };
}
/** The workout that reached a goal of lift `exId` (`w` kg for `r` reps, set in unit `u` on the day `on`), on any one of the lift's machines: its day and id; null where the log holds no such set. */
export function goalReachedIn(
  M: Model,
  exId: string,
  g: { w: number; r: number; u?: Unit | null | undefined; on?: string | undefined }
): { date: string; sid: string } | null {
  let first: Exposure | null = null;
  for (const part of machinesOf(IDXIn(M).byEx[exId] || [])) {
    const key = part[0]?.mk ?? null;
    const hit = goalHit(part, goalReach(M, exOnIn(M, exId, key), g.w, g.u), g.r, g.on);
    if (hit && (!first || hit.date < first.date)) first = hit;
  }
  return first && { date: first.date, sid: first.sid };
}
