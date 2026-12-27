/* The steps a load moves in: a lift's own step, its equipment's, the gym's racks,
   plates and stacks, the grid every suggestion snaps to and the move of a suggestion onto it, and the loads above and
   below one, for lighter loads and minus and plus. Each function that reads the log, the date or a cache takes the
   model first (model.ts). */

import type { Plan } from './types';
import type { Ask, ExerciseLike, Model, Why } from './model';

import { UIn, liftModelIn } from './model';
import { IDXIn, liftReadIn, loadUnitIn } from './logindex';
import { capOfIn, gymRackIn, gymStepIn, loadFloorIn, loadsFloorAt, plateGridIn, rackGapIn, rackTolIn } from './gym';
import {
  EASY_STEP,
  FREE_JUMP,
  LB,
  STEPS,
  STEP_LB,
  TYPED_STEP,
  fromDIn,
  inUnitIn,
  kgOfIn,
  onStep,
  otherUnitIn,
  planStepUnit,
  stepReadIn,
  toDIn,
  unitOnGrid,
  unitStepIn
} from './units';
import { roundLoadIn } from './loads';
import { isNum, EPS, EPS_SAME, MILLIONTHS } from './util';
import { E1_MAX_RIR, LIGHTER_LOAD, jumpOf, sliverOf, repFloor, rtfAt, e1At } from './formulas';
import { LOAD_STEPS, RACK, loadMode, noE1, rackKind, stepKind } from './library';
import { bwRefLoadIn } from './setread';
import { nearest, stepDown, stepUp } from './nextload';
import type { Failed, Lift } from './nextload';
/** Plates: a load within this many kilograms of a load the plates make is that load, at the least (a thousandth of a step before). */
const PLATE_TOL_MIN = 1e-3;
/** A load is off the unit's step when its distance from the nearest step is more than this share of one: 220.462 from 100 kg is, 185 on a 10 lb step is not. */
const OFF_STEP = 0.02;
/** A load moved up onto one the lift has that costs this many reps or more is a step up, not the same load. */
const BIG_STEP_REPS = 1.5;
/** A rack's spacing fits a load within this share of a step. */
const RACK_FIT = 0.01;
/* The unit a load handed to these rules is in. One of the lift's history (last time's, a load in hand that was done
   before) is read with the unit stored with its set (loadUnitIn), none read in the lift's unit; any other is a load the
   engine made, on its equipment's steps in that equipment's unit (unitOnGrid). */
/** The unit load `w` (kg) of lift `ex` is in: as stored with its set (null: none, the lift's), else the one the engine made it in. */
export function unitOfIn(M: Model, ex: ExerciseLike, w: number): 'kg' | 'lb' | null {
  const u = ex.id ? loadUnitIn(M, ex.id, w) : undefined;
  return u === undefined ? unitOnGrid(w) : u;
}
/** Whether load `w` (kg) of lift `ex` is in the unit on screen (unitOfIn): 0 is in every unit. One in neither unit, as a log brought in from another app has (16 kg as 35.27 lb), is not. */
const hereIn = (M: Model, ex: ExerciseLike, w: number): boolean => w === 0 || unitOfIn(M, ex, w) === UIn(M);

/** The newest sessions of a lift its rack spacing is read from. */
const RACK_READ_N = 12;

/* Loads logged in the other unit (after kg to lb, 100 kg reads 220.5 lb,
   and the next is not "225.5", nor 16 kg dumbbells "35.3 per dumbbell"): when the last working load is off the step in the unit on
   screen, the suggestion is put on the nearest step (down for a lighter
   day), and the words follow. Loads already on the step are untouched, so
   a stack with odd pins keeps its whole steps. On a rack read from its
   spacing the result then goes onto the rack (gridSnap), as on a rack
   from Your gym. A lighter day, a deload or a return after a break (down)
   never comes out heavier than last time's load (20 kg logged on the bar,
   shown in lb, is not raised to the 45 lb bar the app assumes for a Lighter
   day to ask more than last time); when nothing
   lighter is loadable, last time's own load, which was lifted, is the one
   asked. */
/** A suggestion put on the nearest step in the unit on screen (onto the rack where the lift has one); going down, never heavier than last time's load. */
export function snapUnitIn(M: Model, ex: ExerciseLike, plan: Plan, res: Ask, down?: boolean): Ask {
  M = liftModelIn(M, ex);
  const plates = res && res.w != null && !ex.timed && !!plateGridIn(M, ex, plan);
  const out = plates ? plateSnap(M, ex, plan, res, down) : gridSnap(M, ex, plan, unitSnap(M, ex, plan, res, down));
  /* A lighter day, a deload or a return is never above last time's load, but never under the bar either (CLAUDE.md, Numbers): the empty 20 kg
     bar shown in lb is the 45 lb bar, a Lighter day too. */
  if (
    !down ||
    res.top == null ||
    res.w == null ||
    out.w == null ||
    out.w <= Math.max(res.top, loadFloorIn(M, ex)) + EPS
  )
    return out;
  return Math.abs(res.w - res.top) < EPS ? res : onLoad(res, res.top);
}

/* A suggestion off the plates' loads moves onto them, as one off a rack does
   (gridSnap): a step up to the heaviest of them not past it that is still
   above last time, else the next one above last time; anything else, last
   time's own load included (it cannot be loaded now), to the heaviest not
   past it, so a repeat never asks for more than was done. In place of the
   rounding onto the step in the unit on screen (unitSnap), which counted the
   step from 0 and so missed the bar's (100 kg read in lb as 220, off 45 +
   10n). The words and a reps target follow the load as there (moveIn). */
function plateSnap(M: Model, ex: ExerciseLike, plan: Plan, res: Ask, down?: boolean): Ask {
  const w = res.w,
    top = res.top;
  if (w == null) return res;
  // The loads Your gym's plates make, from the one list (loadsForIn), as every other rule reads them.
  const Ls = loadsForIn(M, ex, plan, top ?? null),
    t = rackTolIn(M);
  const dn = Ls.floor(w) ?? w;
  /* Within the shown digit of a load the plates make, the suggestion is that
     load itself: kept as the number typed (52.486 kg for
     52.5), the plate line under it would come out a plate short and the next
     step be taken from it, so it would never reach the next plates. The number on screen is the same, so nothing more is said. */
  if (Math.abs(dn - w) <= t) return Math.abs(dn - w) < EPS ? res : onLoad(res, dn);
  /* Up from last time: the heaviest load the plates make not past what was asked, else the next one above last time,
     but never past the heaviest load the lift has (capOfIn: with 102 kg the most there is, 100 kg does not step to 105
     called the heaviest available). */
  const cap = capOfIn(M, ex, plan, top),
    up = top != null ? Ls.above(top) : null,
    upOk = up != null && (cap == null || up <= cap + t);
  const nw = !down && top != null && w > top + t ? (dn > top + t ? dn : upOk ? up : dn) : dn;
  return moveIn(M, ex, plan, res, nw, 'plates');
}

/* The snap onto the step in the unit on screen (above). */
function unitSnap(M: Model, ex: ExerciseLike, plan: Plan, res: Ask, down?: boolean): Ask {
  if (!res || res.w == null || res.top == null || ex.timed) return res;
  if (gymRackIn(M, ex, plan)) return rackSnapIn(M, ex, plan, res);
  const nw = unitGridIn(M, ex, plan, res.top, res.w, down);
  if (nw == null || Math.abs(nw - res.w) < EPS) return res;
  // The same load to all but the last digit shown is not another one, so its target stands and nothing is said of it.
  const step = loadGridIn(M, ex, plan);
  return Math.abs(nw - res.w) <= OFF_STEP * step + EPS ? onLoad(res, nw) : moveIn(M, ex, plan, res, nw, 'unit');
}

/* The spacing of the loads that exist for a lift, in kg: its own step, the plan's, Your gym's rack,
   plates or stack, the rack read from its loads, else the unit's default, 5 lb or 2.5 kg. The step by equipment (10
   lb on a bar) is how far a load goes up, not which loads exist (V, 2026-11-03: on a 10 lb grid 100 kg shown in lb,
   220.5, was held at 225 and stepped to 235, 225 lb shown in kg was held at 100, and a first front squat's 93.7 kg
   start was rounded down to 90). The finer of that step and the unit's default would take 5 lb over a kg gym's 2.5
   kg plates. */
/** The spacing of the loads that exist for a lift, in kg: which loads exist, not how far a load goes up. */
export function loadGridIn(M: Model, ex: ExerciseLike, plan?: Pick<Plan, 'inc'> | null): number {
  M = liftModelIn(M, ex);
  return stepOfIn(M, ex, plan, undefined, false);
}

/* The load on the step in the unit on screen for a load `w` asked after
   last time's `top` (kg), or null where that step does not apply: a load
   typed in the unit on screen, or on its step already (unitSnap, above). The
   engine's cases whose words depend on the load (the step at the top of the
   range, the way back after a break) take it before they word it, so what
   they say is said of the load shown. */
/** The load on the step in the unit on screen for a load asked after last time's, or null where that step does not apply. */
export function unitGridIn(
  M: Model,
  ex: ExerciseLike,
  plan: Plan,
  top: number,
  w: number,
  down?: boolean
): number | null {
  M = liftModelIn(M, ex);
  if (ex.timed || gymRackIn(M, ex, plan) || plateGridIn(M, ex, plan)) return null;
  if (!(incOfIn(M, ex, plan) > 0)) return null;
  /* Only a step set in the unit on screen makes loads that exist in it: the unit's own,
     or one typed in it (10 lb on a lb plan, whose loads around a 20 kg bar are the 45 lb bar and 10 lb steps). A
     step set in the other unit (5 kg dumbbells seen in lb, a 10 lb curl bar seen in kg) makes its loads from
     the last one, so they are shown converted: counted on that step from 0 in the unit on screen, 37.5 kg dumbbells
     on a 5 kg step would be "88.2 lb ... the nearest load in lb", which no rack has, and a 65 lb curl on a 10 lb step
     would read 27.2 kg, which is 60 lb. */
  const st = inUnitIn(M, loadGridIn(M, ex, plan));
  if (!onStep(st, TYPED_STEP)) return null;
  /* The loads the step makes are counted from the bar on a lift on the full
     bar typed as the total (loadFloorIn), from 0 on any other: counted
     from 0, a 10 lb step would make 40 and 50 around a 20 kg bar (44.1 lb),
     and call 50 "the nearest load in lb" where the 45 lb bar and 10 lb steps
     make 45, 55 and so on. */
  const o = inUnitIn(M, loadFloorIn(M, ex));
  const at = (k: number): number => o + k * st;
  /* Off the step and not a number anyone types (220.462 from 100 kg): a
     custom step (185 lb on a 10 lb step) or microplates (101.25) are left as
     they are. Typed is exact in the unit on screen, as a number typed in it
     reads back (within a tenth of 0.05, one load in five converted from the
     other unit would pass for typed, and 42.5 kg shown as 93.7 lb be told to
     add 5 lb, to 98.7). */
  const off = (v: number): boolean => {
    const k = (inUnitIn(M, v) - o) / st;
    return Math.abs(k - Math.round(k)) > OFF_STEP;
  };
  if (hereIn(M, ex, top)) return null;
  // As good as on the step already (122.5 kg is 270.07 lb): that load itself, which the screen says and a bar holds.
  if (!off(w)) return kgOfIn(M, at(Math.round((inUnitIn(M, w) - o) / st)));
  if (!off(top)) return null;
  /* Which step. A lighter day, a deload or a return after a break takes
     the step below; anything else the nearest. Never under the floor (the
     empty bar on a full-bar lift typed as the total, else one step on a
     loaded lift), and, but on those lighter days, never a tenth or more under
     the load last done (LIGHTER_LOAD): the next session would read as lighter
     and set no target, so the same snap would come back each time. The step
     above then. Rounded down under every target of reps, 2 kg dumbbells read
     in lb went to 0 lb, the 20 kg bar to 40 lb, and 4 kg to 5 lb, three
     sessions running. */
  const x = inUnitIn(M, w);
  const lo = at(Math.floor((x - o) / st + EPS));
  const loaded = !ex.bw && !ex.assist;
  const fl = Math.max(o, loaded ? st : 0);
  let d = down ? lo : at(Math.round((x - o) / st));
  if (!down && loaded && d < x * LIGHTER_LOAD - EPS) d = lo + st;
  if (!ex.assist && d < fl - EPS) d = at(Math.ceil((fl - o) / st - EPS));
  // Never past the heaviest load the lift has (capOfIn), which the engine's own load already keeps to: that load, then.
  const cp = capOfIn(M, ex, plan, top);
  return cp != null && kgOfIn(M, d) > cp + EPS ? null : kgOfIn(M, d);
}

/** An ask at another load, its target's load with it, and the reps that were for the load it was. Its words are written after (askwords.ts), so none has to follow. */
const onLoad = (res: Ask, w: number): Ask => ({
  ...res,
  w,
  ...(res.w != null && res.lastW != null && Math.abs(res.lastW - res.w) < EPS_SAME ? { lastW: w } : {}),
  tgt: res.tgt && res.tgt.w != null ? { ...res.tgt, w } : res.tgt
});

/* An ask moved to another load (by unitSnap, plateSnap or a rack's snap), a reps target aimed at the new load. `near`
   says what the new load is nearest to, for the words. */
function moveIn(M: Model, ex: ExerciseLike, plan: Plan, res: Ask, nw: number, near: NonNullable<Ask['near']>): Ask {
  if (res.w == null || Math.abs(nw - res.w) < EPS) return res;
  const out = onLoad(res, nw),
    t = res.tgt;
  if (!t || t.kind !== 'reps') return out;
  const at = t.w ?? res.w,
    rs = t.rs || [],
    up = nw > at + EPS;
  // What was said of the load it was, that it is the heaviest there is among it, does not carry to a new target.
  const why: Why = { k: 'beat', over: false };
  const anew = { near, why };
  /* A heavier load costing BIG_STEP_REPS or more by the rep formula (12.5 kg dumbbells read in lb going to 30 lb, 9%
     heavier) is a step up: the bottom of the range in every set, as after any step. */
  if (up && !smallMoveIn(M, ex, at, nw, rs))
    return { ...out, ...anew, tgt: { kind: 'load', w: nw, repMin: +plan.repMin, prevBest: t.prevBest } };
  /* Otherwise the reps of equal effort there, plus one, as beating last time is at the same load: 24 kg x 10, 10, 9
     read in lb is 55 lb, 3.9% heavier, where the same effort is about 25 reps, so 26+, not 30+; 26 kg read in lb is
     55 lb, 4% lighter, about 34, so 35+, not 30+. Where no set changes by a whole rep the load is the same and last
     time's reps stand (185 lb shown in kg as 85); with no estimate, a heavier load keeps them too and a lighter one is
     only swapped in, as before. */
  const a = repsAtIn(M, ex, plan, at, nw, rs);
  if (!a || a.same) return up ? { ...out, near } : out;
  /* The gray reps are what the target counts, one set under the range read at the bottom of it, as last time's are
     (repFloor); a set at the range's top or past it keeps the reps of equal effort, up to those it did. */
  const fl = repFloor(
    a.rs.map(r => ({ r })),
    plan.repMin
  );
  const top = +plan.repMax,
    even = evenRepsIn(M, ex, plan, at, nw);
  const gray = (r: number, i: number): number => {
    const n = a.rs[i];
    if (n != null && n < top) return fl(n);
    return Math.max(1, Math.min(Math.floor((even(r) ?? r) + EPS), Math.max(top, r)));
  };
  return { ...out, ...anew, lastR: res.lastR.map(gray), lastW: nw, tgt: { ...t, w: nw, total: a.total, rs: a.rs } };
}

/* Whether a load moved up from `w` to `nw` costs under BIG_STEP_REPS at the most reps a set did, by the rep formula
   (fitE's, reps read to failure): what makes it the same load for a target of reps. Never on a lift with no estimate,
   or a bodyweight lift with no weigh-in, which have no total load to read it against: those keep the bottom of the
   range. */
function smallMoveIn(M: Model, ex: ExerciseLike, w: number, nw: number, rs: readonly number[]): boolean {
  const bwK = bwRefLoadIn(M, ex);
  if (noE1(ex) || (ex.bw && !(bwK > 0)) || !rs.length) return false;
  const r = Math.max(...rs);
  if (!(r > 0) || !(w + bwK > 0)) return false;
  const at = rtfAt(e1At(w + bwK, r), nw + bwK);
  return at != null && r - at < BIG_STEP_REPS;
}

/** The reps of equal effort at `nw` for reps at `at`, each set read to failure at the plan's reserve; null where the formula gives none. */
function evenRepsIn(M: Model, ex: ExerciseLike, plan: Plan, at: number, nw: number): (r: number) => number | null {
  const bwK = bwRefLoadIn(M, ex);
  const q = Math.min(Math.max(0, isNum(+plan.rir) ? +plan.rir : 0), E1_MAX_RIR);
  return r => {
    const f = rtfAt(e1At(at + bwK, r + q), nw + bwK);
    return f == null ? null : Math.max(0, f - q);
  };
}

/* The reps of equal effort at `nw` for last time's reps `rs` at `at`, by the rep formula (e1At and its inverse, each set
   read to failure at the plan's reserve, as targets are aimed), in whole reps per set that add up to the total to beat
   (largest remainders first, so a target counted over fewer sets reads the same), never past the top of the range in
   every set, since the range's top is where the next step comes from. `same` when no set changes by a whole rep, so
   the load is the same for the target: a mental conversion (185 lb typed for an 85 kg stack) or a rounding. Null with no estimate to read: a lift with none, or a
   bodyweight lift with no weigh-in. */
/** The total reps to beat and the reps per set at `nw` for last time's `rs` at `at`, or null with no estimate. */
function repsAtIn(
  M: Model,
  ex: ExerciseLike,
  plan: Plan,
  at: number,
  nw: number,
  rs: readonly number[]
): { same: boolean; total: number; rs: number[] } | null {
  const bwK = bwRefLoadIn(M, ex);
  if (noE1(ex) || (ex.bw && !(bwK > 0)) || !rs.length || !(at + bwK > 0) || !(nw + bwK > 0)) return null;
  const top = +plan.repMax,
    even = evenRepsIn(M, ex, plan, at, nw);
  const eq: number[] = [];
  for (const r of rs) {
    const f = even(r);
    if (f == null) return null;
    eq.push(Math.min(top, f));
  }
  const last = rs.reduce((s, r) => s + r, 0),
    sum = eq.reduce((s, r) => s + r, 0);
  if (eq.every((x, i) => Math.abs(x - Math.min(top, rs[i])) < 1)) return { same: true, total: last, rs: [...rs] };
  const total = Math.min(Math.floor(sum + EPS), top * rs.length - 1);
  const per = eq.map(x => Math.floor(x + EPS));
  const part = (i: number): number => eq[i] - per[i];
  const order = eq.map((_, i) => i);
  let have = per.reduce((s, r) => s + r, 0);
  for (const i of [...order].sort((x, y) => part(y) - part(x) || x - y)) {
    if (have >= total) break;
    if (per[i] < top) {
      per[i]++;
      have++;
    }
  }
  for (const i of [...order].sort((x, y) => part(x) - part(y) || y - x)) {
    if (have <= total) break;
    if (per[i] > 0) {
      per[i]--;
      have--;
    }
  }
  return { same: false, total, rs: per };
}

/* `at`: the load the step is taken from. Only a rack from Your gym needs it:
   its spacing can change along the rack (2.5 lb steps to 25, then 5). */
/** The step the loads of warm-ups, drop sets and a return are counted in, in kg: the lift's own, the plan's, the gym's rack or plates, the rack read from its loads, or its equipment's (EASY_STEP). How far a target goes up is stepUp's (ruleLiftIn). */
export function incOfIn(
  M: Model,
  ex: ExerciseLike | null | undefined,
  plan?: Pick<Plan, 'inc'> | null,
  at?: number | null
): number {
  M = liftModelIn(M, ex);
  return stepOfIn(M, ex, plan, at, true);
}

/** The step typed on a lift or in its plan, else the unit's default, in kg. */
function setStepIn(M: Model, ex: ExerciseLike | null | undefined, plan: Pick<Plan, 'inc'> | null | undefined): number {
  const pinc = plan && isNum(+plan.inc) ? +plan.inc : STEP_LB;
  return ex && ex.inc != null ? stepReadIn(M, ex.inc, ex.incU) : stepReadIn(M, pinc, planStepUnit(pinc));
}

/** A lift's load step in kg, with the step by equipment or, for the loads that exist (loadGridIn), without it. */
function stepOfIn(
  M: Model,
  ex: ExerciseLike | null | undefined,
  plan: Pick<Plan, 'inc' | 'jump'> | null | undefined,
  at: number | null | undefined,
  byEquip: boolean
): number {
  const v = setStepIn(M, ex, plan);
  if (ex && ex.inc == null && Math.abs(v - unitStepIn(M)) < EPS_SAME) {
    const L = gymRackIn(M, ex, plan);
    // From a load in hand, the next weight up by the one list (loadsForIn), as on a rack read from its spacing below.
    if (L) {
      const up = at != null && at > 0 ? loadsForIn(M, ex, plan, at).above(at) : null;
      return up == null ? rackGapIn(M, L, at) : up - (at ?? 0);
    }
    /* On a rack read from its spacing (rackGridIn) or Your gym's plates: the spacing, or from a load off them the way to
       the next one up, as every rule that moves a load reads it (loadsForIn). */
    const gr = rackGridIn(M, ex, plan, at);
    if (gr) {
      if (at != null && at > 0 && offGrid(M, ex, plan, at)) {
        const up = loadsForIn(M, ex, plan, at).above(at);
        return up == null ? gr : up - at;
      }
      return gr;
    }
    if (plateGridIn(M, ex, plan) && at != null && at > 0) {
      const Ls = loadsForIn(M, ex, plan, at);
      if (!Ls.has(at)) return (Ls.above(at) ?? at) - at;
    }
    const gs = gymStepIn(M, ex);
    if (gs) return gs;
    const es = byEquip ? equipStepIn(M, ex) : null;
    if (es) return es;
  }
  return v;
}

/** What the loads of warm-ups, drop sets and a return are counted in, for how a lift is loaded (EASY_STEP; a dumbbell's own step), in kg, or null where the unit's default stands. */
function equipStepIn(M: Model, ex: ExerciseLike | null | undefined): number | null {
  if (!ex || ex.bw || ex.timed) return null;
  const m = loadMode(ex),
    u = UIn(M),
    k = u === 'kg' ? 1 : LB;
  if (m === 'each') return STEPS.each[u][0][1] * k;
  return m === 'stack' || (m === 'total' && (ex.equip === 'barbell' || ex.equip === 'smith')) ? EASY_STEP[u] * k : null;
}

/* A suggestion that is not on the rack moves onto it: up, to the heaviest
   rack weight not past it that is still above last time; down, to the
   heaviest not past it. A load equal to last time's is left, since it was
   lifted. Engine steps are taken from the rack already, so this is the net
   for multi-step jumps on a rack whose spacing changes. */
function rackSnapIn(M: Model, ex: ExerciseLike, plan: Plan, res: Ask): Ask {
  return listSnapIn(M, ex, plan, res);
}

/* One rounding onto a rack, Your gym's or one read from its spacing, one rule rather than two to drift
   apart: a load on the rack, or last time's load (it was lifted), is left; up from last time, the
   heaviest weight not past what was asked that is still above last time, else the next one above last time; anything
   else, the heaviest not past it, at least the lightest. */
function listSnapIn(M: Model, ex: ExerciseLike, plan: Plan, res: Ask): Ask {
  const w = res.w,
    top = res.top;
  if (w == null || ex.timed) return res;
  const Ls = loadsForIn(M, ex, plan, top ?? null);
  if (Ls.kind !== 'rack' && Ls.kind !== 'grid') return res;
  if (Ls.has(w)) return res;
  /* Last time's load asked again was lifted, so it stays, when it was typed in the unit on screen (52.5 lb on a rack in
     5s). Typed in the other unit it was another rack's weight (24 kg at a rack in 5 lb steps, 52.9 lb): the nearest
     weight this rack has, a tie going lighter, with the reps aimed at it (moveIn). */
  const again = top != null && Math.abs(w - top) < EPS_SAME;
  if (again && hereIn(M, ex, w)) return res;
  const f = Ls.floor(w);
  let nw: number | null;
  if (again) {
    // The lightest weight past the one under it, read plainly: the nearest above, with no sliver skipped.
    const u = f != null ? Ls.above(f) : Ls.first,
      rack = gymRackIn(M, ex, plan);
    // More than a weight past the rack's heaviest, it is on weights the rack doesn't list, and stays as it was.
    if (u == null && f != null && rack && w - f > rackGapIn(M, rack, f) + EPS_SAME) return res;
    nw = f == null ? u : u == null ? f : u - w < w - f ? u : f;
  } else if (top != null && w > top) {
    const u = Ls.above(top);
    nw = f != null && u != null && f >= u - EPS_SAME ? f : u;
  } else nw = f ?? Ls.first;
  if (nw == null || Math.abs(nw - w) < EPS) return res;
  // The same number on screen is the same weight: nothing is said of it.
  if (Math.abs(nw - w) <= rackTolIn(M)) return onLoad(res, nw);
  return moveIn(M, ex, plan, res, nw, Ls.kind === 'rack' ? 'rack' : 'unit');
}

/* Dumbbells and kettlebells come in fixed weights (12 kg dumbbells do not
   go to 14.5, which no rack has). With no step set
   on the exercise, the step is the largest common rack spacing that every
   load logged on it fits: 12, 14 and 16 kg is a rack in 2 kg steps, 12.5 and
   15 one in 2.5. Loads that fit both (10, 20) keep the default. Steps are
   read in the unit on screen, since that is what the rack is labelled in,
   and from the loads entered in it: a 40 lb kettlebell is no bell of a rack
   in kg, so it says nothing of that rack's spacing, and one logged only in
   the other unit reads as one with nothing logged.
   It is asked only of a dumbbell or kettlebell lift (its callers test
   rackKind first), as the ! after rackKind says, and toD of a number is a
   number, as the other ! says. With nothing logged yet, the load in hand
   (`at`) is the one weight of the rack known, read the same way (else a
   first session's 6 kg dumbbells, done easily, are stepped to 8.5 kg, which no
   rack has, and the 6, 8.5 and 11 kg logged after read as a rack in 0.5 kg
   steps for the next twelve sessions); it is not
   kept, since it changes with the load. The loads are read from the newest
   session back: an older session whose loads fit only a
   spacing that is no step of the newer ones' (2.5 kg against 2) is another
   gym's, so it and those before it are left out. Read all together, 22.5,
   25 and 27.5 kg, then 24 at a gym in 2 kg steps, fit only 0.5 kg, and 24.5
   would be asked, which neither rack has. A spacing that is a step of the other
   (5 lb and 2.5) is the same rack read more closely. */
export function rackStepIn(M: Model, ex: ExerciseLike, at?: number | null): number | null {
  M = liftModelIn(M, ex);
  const I = IDXIn(M);
  I._rack = I._rack || {};
  // Read since a new machine or gym (liftReadIn), its rack another gym's before: kept by where that stretch starts.
  const xs = liftReadIn(M, ex.id);
  const key = UIn(M) + ex.id + '|' + (xs.length ? xs[0].sid : '');
  /* The spacings tried, largest first. For dumbbells the default step by equipment (V's pick of 2026-11-02:
     2 kg each) is read once the rack is: when every load read fits it too (10, 20, 30 kg), the rack is in 2 kg
     steps; a load only 2.5 kg fits (12.5, 17.5), in any session read, keeps 2.5. Read the other way round, the
     newest loads alone (20 kg) read as 2 and an older 17.5 would be taken for another gym's, so 22 kg, which
     that rack does not have, would be asked. */
  // A lift with no rack has no rack step, before the rack is read, which would throw.
  const kind = rackKind(ex);
  if (!kind) return null;
  const all = RACK[kind][UIn(M)];
  const pref = kind === 'dumbbell' ? STEPS.each[UIn(M)][0][1] : null;
  const fits = (ws: readonly number[], g: number): boolean =>
    ws.every(w => Math.abs(w / g - Math.round(w / g)) < RACK_FIT);
  const fitD = (ws: readonly number[]): number | null => all.find(g => fits(ws, g)) ?? null;
  const fit = (ws: readonly number[]): number | null => {
    const g = pref != null && all.includes(pref) && fits(ws, pref) ? pref : fitD(ws);
    return g != null ? fromDIn(M, g) : null;
  };
  if (I._rack[key] === undefined) {
    const steps = (a: number, b: number): boolean => Math.abs(a / b - Math.round(a / b)) < RACK_FIT;
    let ws: number[] = [],
      g: number | null = null;
    for (const x of xs.slice(-RACK_READ_N).reverse()) {
      const own: number[] = [];
      for (const p of x.pts) if (p.w > 0 && !otherUnitIn(M, p.u)) own.push(toDIn(M, p.w)!);
      if (!own.length) continue;
      const f = fitD([...ws, ...own]);
      if (ws.length && f !== g) {
        const h = fitD(own);
        if (f == null || g == null || h == null || !(steps(g, h) || steps(h, g))) break;
      }
      ws = [...ws, ...own];
      g = f;
    }
    I._rack[key] = ws.length ? fit(ws) : null;
  }
  const logged = xs.some(x => x.pts.some(p => p.w > 0 && !otherUnitIn(M, p.u)));
  const d = logged || at == null || !(at > 0) || !hereIn(M, ex, at) ? null : toDIn(M, at);
  if (d != null) return fit([d]);
  /* Nothing logged and no load to read: the spacing any load would first be read on, the equipment's default where it
     has one (2 kg dumbbells), else the rack's largest (4 kg kettlebells), so the step a lift says before its first
     session is the one a tap from its first load makes. */
  if (!logged) return fromDIn(M, pref != null && all.includes(pref) ? pref : (all[0] ?? 0)) || null;
  return I._rack[key];
}

/* A rack read from its spacing: a dumbbell or kettlebell lift with no
   step of its own, whose bells Your gym does not list, has its weights at
   the multiples of the spacing rackStepIn reads, so a weight off them steps
   to the rack's next one rather than by the spacing from where it is. Lb
   dumbbells are read on 5 lb, or 2.5 lb where the weights are on it, never
   1 (V's call of 2026-10-18: with nothing logged, 12 lb went up to 13, which
   no lb rack has): 12 lb steps to 15 and 8 to
   10. Kettlebells, and dumbbells in kg, read on the spacing their weights
   fit. A load on the rack's weights steps by the spacing from where it is,
   to the same number; a load off them (offGrid)
   steps to the rack's next weight in every path that steps a load: the step
   (incOfIn), progression (progStepIn), lighter loads (lighterLoadIn),
   heavier ones (heavierLoadIn), the engine's cases that take several steps
   at once, and the snap of a suggestion onto the rack (rackSnapIn). */
/** A dumbbell or kettlebell lift's rack spacing in kg when its weights are read from it, or null. */
function rackGridIn(
  M: Model,
  ex: ExerciseLike | null | undefined,
  plan?: Pick<Plan, 'inc'> | null,
  at?: number | null
): number | null {
  if (!ex || ex.assist || ex.inc != null || !rackKind(ex) || gymRackIn(M, ex, plan)) return null;
  const pinc = plan && isNum(+plan.inc) ? +plan.inc : STEP_LB;
  if (Math.abs(stepReadIn(M, pinc, planStepUnit(pinc)) - unitStepIn(M)) > EPS_SAME) return null;
  return rackStepIn(M, ex, at) || (UIn(M) === 'lb' && rackKind(ex) === 'dumbbell' ? RACK.dumbbell.lb[0] * LB : null);
}

/* A rack's weights are counted in the unit it is labelled in, the unit on
   screen, and each comes back as kg the way a load typed in that unit does,
   so 10 lb from the rack is the 10 lb a lifter types (a multiple of the
   spacing in kg carries the conversion's last digits). The spacing is read
   to the precision its values have (5, 2.5, 2, 1, 0.5). */
const gridD = (M: Model, g: number): number => Math.round(inUnitIn(M, g) * MILLIONTHS) / MILLIONTHS;

/* The rack weight above (dir 1) or below (dir -1) a load on a spacing, in
   kg: a load within half the last shown digit of a rack weight is that
   weight (rackTolIn), so 15 lb shown from a kg number is 15. */
function gridStep(M: Model, g: number, at: number, dir: 1 | -1): number {
  const gd = gridD(M, g),
    ad = inUnitIn(M, at),
    t = inUnitIn(M, rackTolIn(M));
  return kgOfIn(M, (dir > 0 ? Math.floor((ad + t) / gd) + 1 : Math.ceil((ad - t) / gd) - 1) * gd);
}

/* The heaviest rack weight on a spacing not past a load by more than `tol`, all in kg. */
function gridFloor(M: Model, g: number, w: number, tol: number): number {
  const gd = gridD(M, g);
  return kgOfIn(M, Math.floor((inUnitIn(M, w) + inUnitIn(M, tol)) / gd) * gd);
}

/* The spacing of a rack read from its spacing when a load is off its
   weights (12 lb on a 5 lb rack), else null: within half the last shown
   digit of a multiple is on it. */
/** A rack's spacing read from its weights when a load is off it, else null. */
function offGrid(M: Model, ex: ExerciseLike, plan: Pick<Plan, 'inc'> | null | undefined, at: number): number | null {
  M = liftModelIn(M, ex);
  const g = rackGridIn(M, ex, plan, at);
  if (g == null) return null;
  const gd = gridD(M, g),
    ad = inUnitIn(M, at);
  return Math.abs(ad - Math.round(ad / gd) * gd) > inUnitIn(M, rackTolIn(M)) ? g : null;
}

/* A suggestion off a rack read from its spacing moves onto it, as on a rack
   from Your gym (rackSnapIn): up, to the heaviest rack weight not past it
   that is still above last time; down, to the heaviest not past it, at
   least the lightest. A load equal to last time's is left, since it was
   lifted. */
function gridSnap(M: Model, ex: ExerciseLike, plan: Plan, res: Ask): Ask {
  return listSnapIn(M, ex, plan, res);
}

/* A stack with loads between the usual ones (a 5 lb pin or add-on on a stack that moves 10): the lift's own log shows
   it. A load lifted is a load the stack has, so its lighter loads and a half step up count by the largest spacing that
   fits the loads of its last RACK_READ_N workouts on this machine. The usual step up stays the equipment's (V, 2026-12-25).
   A place between the usual loads counts once a second workout stands on it: one alone is as likely a load typed wrong,
   or one done before the machine was said to be a stack (205 lb of plates). */
/** The spacing a stack's own log shows (an assisted lift's help is one), in kg, where it is finer than the stack's usual step and no step was set on the lift; else null. */
function stackStepIn(M: Model, ex: ExerciseLike, plan: Pick<Plan, 'inc'> | null | undefined): number | null {
  if (stepKind(ex) !== 'stack' || typedStepIn(M, ex, plan) != null) return null;
  const usual = toDIn(M, gymStepIn(M, ex) ?? fromDIn(M, STEPS.stack[UIn(M)][0][1])) ?? 0;
  if (!(usual > 0)) return null;
  const done = liftReadIn(M, ex.id)
    .slice(-RACK_READ_N)
    .map(x => x.pts.map(p => Math.abs(toDIn(M, p.w) ?? 0)).filter(w => w > 0 && onStep(w, TYPED_STEP)));
  const apart = (a: number, b: number, g: number): boolean =>
    Math.abs((a - b) / g - Math.round((a - b) / g)) < RACK_FIT;
  const at = done.flat().filter(w => done.filter(ws => ws.some(v => apart(v, w, usual))).length > 1);
  const fits = (g: number): boolean => at.every(w => apart(w, at[0], g));
  if (fits(usual)) return null;
  const g = LOAD_STEPS[UIn(M)].find(v => v < usual && fits(v));
  return g != null ? fromDIn(M, g) : null;
}

/** The step typed on a lift or in its plan, in kg (0: a load that never changes), or null where none is and its equipment says. */
function typedStepIn(M: Model, ex: ExerciseLike, plan: Pick<Plan, 'inc'> | null | undefined): number | null {
  const v = setStepIn(M, ex, plan);
  return ex.inc != null || Math.abs(v - unitStepIn(M)) > EPS_SAME ? v : null;
}

/** Whether a lift's load never changes: a load step of 0 typed on it, so only its reps go up. */
export const neverMovesIn = (M: Model, ex: ExerciseLike, plan: Pick<Plan, 'inc'> | null | undefined): boolean =>
  typedStepIn(liftModelIn(M, ex), ex, plan) === 0;

/** Half where a machine's number is one side's: it takes half of every step and weight a machine logged as a total does. */
const sideShare = (ex: ExerciseLike): number => (loadMode(ex) === 'side' ? 1 / 2 : 1);

/* How far apart a lift's loads are, where they are no list of their own (a rack, Your gym's plates on a bar): a step
   typed is the only one there is; a stack's plate; else the smallest pair of plates, and on a leg machine nothing under 10
   lb (5 kg) from 100 lb (50 kg) up, unless Your gym's smallest pair is bigger. */
/** A lift's spacing in kg: `small`, and `big` from load `from` up. */
function spacingIn(
  M: Model,
  ex: ExerciseLike,
  plan: Pick<Plan, 'inc'> | null | undefined
): { small: number; big: number; from: number } {
  const even = (g: number): { small: number; big: number; from: number } => ({ small: g, big: g, from: 0 });
  const typed = typedStepIn(M, ex, plan);
  if (typed != null) return even(typed);
  const kind = stepKind(ex),
    k = (UIn(M) === 'kg' ? 1 : LB) * sideShare(ex),
    rows = STEPS[kind][UIn(M)],
    gym = gymStepIn(M, ex);
  if (kind === 'stack') return even(stackStepIn(M, ex, plan) ?? gym ?? rows[0][1] * k);
  const small = gym ?? rows[0][1] * k;
  if (kind !== 'legs') return even(small);
  return { small, big: Math.max(small, rows[1][1] * k), from: rows[1][0] * k };
}

/* How far a lift usually goes up from load `w`, the biggest first (nextload.ts Lift.sizes): the step typed on it, exactly;
   else its equipment's at that load and every smaller one (STEPS), an assisted lift's read by the size of its help. None on
   a rack or Your gym's stack, where the next load there is comes next. A percent typed in the plan (jumpOf) comes before
   them, a share of the load in whole steps of the lift's spacing, one at least. */
/** The sizes a lift's load goes up by from `w` (kg), the biggest first; `body` is what is moved besides the load. */
function sizesIn(M: Model, ex: ExerciseLike, plan: Plan, w: number, body: number): readonly number[] {
  const typed = typedStepIn(M, ex, plan),
    share = jumpOf(plan),
    kind = stepKind(ex);
  const listed = typed == null && (rackKind(ex) != null || (kind === 'stack' && gymStepIn(M, ex) != null));
  const k = (UIn(M) === 'kg' ? 1 : LB) * sideShare(ex);
  const usual =
    typed != null
      ? [typed].filter(s => s > 0)
      : listed
        ? []
        : STEPS[kind][UIn(M)]
            .filter(([from]) => Math.abs(w) >= from * k - EPS_SAME)
            .map(([, step]) => step * k)
            .reverse();
  if (share == null) return usual;
  const by = share * (w + body),
    g = gapAt(spacingIn(M, ex, plan), w),
    // On a rack, its heaviest load within the share; else whole steps of the spacing.
    own = listed
      ? (loadsForIn(M, ex, plan, w).floor(w + by) ?? w) - w
      : g > 0
        ? g * Math.max(1, Math.floor(by / g + EPS))
        : 0;
  return own > EPS_SAME ? [own, ...usual.filter(s => s < own - EPS_SAME)] : usual;
}
/** The spacing at load `w`. */
const gapAt = (g: { small: number; big: number; from: number }, w: number): number =>
  Math.abs(w) >= g.from - EPS_SAME ? g.big : g.small;

/* The loads a lift really has around one of its workouts, the next one either way: every rule that picks a load for the
   next workout or the sets left picks among these (nextload.ts), so none can land between two. They are the lift's own
   list (loadsForIn), or whole steps of its spacing (spacingIn) from the load it is at. Never past the heaviest the lift has
   (capOfIn), nor under the bar, the first pin or one step of anything else that takes a load; an assisted lift goes up
   to no help and has no end of more. A load typed in the other unit is none of this unit's: its loads are counted from
   the bar or 0, and going up, one that is only a sliver over it, less than the lift's own jump, is skipped (22.5 kg is
   49.6 lb, so 55, not 50). */
/** The loads a lift has under and over a load, one at a time, counted from the load `at` it was done at (kg). */
function rungsIn(M: Model, ex: ExerciseLike, plan: Plan, at: number): Pick<Lift, 'below' | 'above'> {
  M = liftModelIn(M, ex);
  const cap = capOfIn(M, ex, plan, at),
    t = rackTolIn(M),
    Ls = loadsForIn(M, ex, plan, at);
  if (Ls.kind !== 'step') {
    // A lift done past the top of Your gym's rack is on weights the rack doesn't list: they go on by its last gap.
    const rack = gymRackIn(M, ex, plan),
      top = rack?.[rack.length - 1] ?? Infinity,
      gap = rack && at > top + rackTolIn(M, rack, at) ? rackGapIn(M, rack, at) : 0;
    return {
      below: w => (gap > 0 && w - gap > top + t ? w - gap : Ls.below(w)),
      above: w => {
        const u = Ls.above(w) ?? (gap > 0 ? w + gap : null);
        return u == null || (cap != null && u > cap + t) ? null : u;
      }
    };
  }
  const G = spacingIn(M, ex, plan),
    g = gapAt(G, at);
  if (!(G.small > 0)) return { below: () => null, above: () => null };
  const floor = loadFloorIn(M, ex),
    least = ex.assist ? -Infinity : Math.max(floor, ex.bw ? 0 : G.small),
    other = !ex.timed && !hereIn(M, ex, at) && onStep(inUnitIn(M, g), TYPED_STEP),
    from = other ? floor : at,
    tk = other ? Math.max(EPS_SAME, t / g) : EPS_SAME;
  // Where the spacing changes with the load (a leg machine's), the wider steps are counted from the load it is at too: 365 goes on to 375.
  const wide = G.big > G.small + EPS_SAME,
    turn = wide ? G.from + (from > G.from ? (from - G.from) % G.big : 0) : -Infinity;
  // Body weight alone is no load at all, not what the sums leave of one.
  const tidy = (x: number): number => (Math.abs(x) < EPS_SAME ? 0 : x);
  /** The load `dir` of `w` in whole steps of `s` counted from `o`. */
  const rung = (w: number, dir: 1 | -1, o: number, s: number): number => {
    const k = (w - o) / s;
    return tidy(o + (dir > 0 ? Math.floor(k + tk) + 1 : Math.ceil(k - tk) - 1) * s);
  };
  const low = wide && from <= G.from ? from : wide ? turn : from;
  const up = (w: number): number =>
      wide && w >= turn - EPS_SAME
        ? rung(w, 1, turn, G.big)
        : wide
          ? Math.min(turn, rung(w, 1, low, G.small))
          : rung(w, 1, from, g),
    down = (w: number): number =>
      wide && w > turn + EPS_SAME ? rung(w, -1, turn, G.big) : wide ? rung(w, -1, low, G.small) : rung(w, -1, from, g);
  return {
    below: w => {
      const d = down(w);
      return d >= least - EPS_SAME ? d : w > least + EPS_SAME ? least : null;
    },
    above: w => {
      if (ex.assist && w >= -EPS) return null;
      if (!ex.assist && w < floor - EPS_SAME) return floor;
      const next = up(w),
        sliver = other && Math.abs(w - at) < EPS_SAME && next - w < sliverOf(ex) * Math.abs(w);
      const u = sliver ? up(next) : next;
      if (ex.assist && u > 0) return 0;
      return cap == null || u <= cap + EPS_SAME ? u : cap > w + EPS_SAME ? cap : null;
    }
  };
}

/** A lift as the next-load rule reads it (nextload.ts), its loads counted from the one it was done at (`at`, kg). */
export function ruleLiftIn(M: Model, ex: ExerciseLike, plan: Plan, at: number): Lift {
  const body = bwRefLoadIn(M, ex);
  return {
    lo: +plan.repMin,
    hi: +plan.repMax,
    body,
    reads: !noE1(ex) && (!(ex.bw || ex.assist) || body > 0),
    sizes: w => sizesIn(M, ex, plan, w, body),
    free: ex.assist || stepKind(ex) === 'stack' ? null : FREE_JUMP[UIn(M)] * (UIn(M) === 'kg' ? 1 : LB) * sideShare(ex),
    ...rungsIn(M, ex, plan, at)
  };
}

/** The lift's load nearest `want` at or under `from` (kg): one rule for a lighter day, a deload, a first session back and about 10% off. */
export const nearestTo = (M: Model, ex: ExerciseLike, plan: Plan, from: number, want: number): number =>
  nearest(rungsIn(M, ex, plan, from), from, want);

/* The loads a lift can use, from one of four kinds of load list, each with its own lookup: Your gym's rack (the
   bells it lists), a rack read from its spacing (dumbbells and kettlebells, when the load is off its weights,
   offGrid), Your gym's plates on a bar lift (the bar and pairs of the smallest plate, plateGridIn) and, for
   everything else, whole steps of the lift's own step from the load it is at. Every rule that moves a load
   (lighter, heavier, the snap, the step) asks this for its list, so the choice is made once: written out in each
   rule, a fix to one kind in one rule would miss the others. */
/** The loads a lift can use around a load `at` (kg): the lightest (null when there is no floor of its own), the rung below and above a load, and the heaviest rung not past a load. */
interface Loads {
  /** Which kind of list this is, for the few rules whose policy still differs by kind (each says why). */
  kind: 'rack' | 'grid' | 'plates' | 'step';
  /** The lightest load on the list, or null when the list has no lightest of its own (whole steps from a load). */
  first: number | null;
  /** The heaviest load on the list strictly under `w`, or null when there is none. */
  below(w: number): number | null;
  /** The heaviest load on the list not past `w` by more than `tol` (the shown digit when not given), or null when every load on it is past `w`. */
  floor(w: number, tol?: number): number | null;
  /** The lightest load on the list strictly above `w`, or null when there is none. */
  above(w: number): number | null;
  /** Whether `w` is a load on the list, within the tolerance its kind reads (a rack's weight exactly, a spacing's or the plates' within the shown digit). */
  has(w: number): boolean;
}

/** The loads a lift can use, chosen once in the order every rule used (Your gym's rack, a rack read from its spacing whatever the load, Your gym's plates, else whole steps of the lift's step from `at`). */
function loadsForIn(
  M: Model,
  ex: ExerciseLike,
  plan: Pick<Plan, 'inc' | 'jump'> | null | undefined,
  at: number | null,
  inHand = false
): Loads {
  const L = gymRackIn(M, ex, plan);
  if (L) {
    const tl = rackTolIn(M),
      tf = rackTolIn(M, L, at);
    /* A load in hand typed in the other unit is a weight of another unit's rack, so going up it is read as a rack read
       from its spacing reads one (below): the next weight is skipped only when it is a sliver over it, less than the
       lift's own jump (22.5 kg is 49.6 lb, so 55, not 50), never by BELL_TOL's share of the gap, which would take 24 kg
       (52.9 lb) for the 55 lb bell and step it to 60. BELL_TOL stays for a load typed in the unit on screen, a bell's
       label converted (35 lb for a 16 kg dumbbell). A load that is one of this rack's own weights is a bell the lifter
       has, whatever unit the app shows, so its next weight is the rack's next (45 kg on 1 kg steps goes to 46). */
    const conv = at != null && !hereIn(M, ex, at) && !L.some(x => Math.abs(x - at) < EPS_SAME),
      sliver = sliverOf(ex);
    const next = (w: number): number | null => L.find(x => x > w + tl) ?? null;
    return {
      kind: 'rack',
      first: L[0] ?? null,
      below: w => [...L].reverse().find(x => x < w - (at != null && Math.abs(w - at) < EPS_SAME ? tf : tl)) ?? null,
      floor: (w, tol = tl) => [...L].reverse().find(x => x <= w + tol) ?? null,
      above: w => {
        if (!(at != null && Math.abs(w - at) < EPS_SAME)) return next(w);
        if (!conv) return L.find(x => x > w + tf) ?? null;
        const u = next(w);
        return u != null && u - w < sliver * w ? next(u) : u;
      },
      has: w => L.some(x => Math.abs(x - w) < EPS_SAME)
    };
  }
  /* A dumbbell or kettlebell rack read from its spacing (rackGridIn) is the list whatever the load, so the kind of list
     never depends on the rule asking. */
  const og = rackGridIn(M, ex, plan, at);
  if (og) {
    const t = rackTolIn(M),
      first = gridStep(M, og, 0, 1);
    /* Every step is worked out from the weight lifted, converted exactly (V, 2026-11-07 08:58: "it should convert
       based on the weight", then the closest real weight, "prioritizing progression rather than trying to match 0.4
       pounds"). Going up, the next weight on the rack is skipped only when it is a sliver: a load converted from the
       other unit (22.5 kg is 49.6 lb) that is less than the lift's own jump (jumpPct: 2.5% compound, 5% isolation, or
       the plan's) under that weight, so 49.6 goes to 55, never 50, while 17.6 (8 kg) goes to 20 and 8.8 (4 kg)
       to 10. A load typed in the unit on screen is a weight the lifter has, so its next weight is never skipped (8 lb
       to 10). Going down is always from the weight lifted: a Lighter day from 12.1 lb (5.5 kg) is 10, never 5. */
    const sliver = sliverOf(ex);
    return {
      kind: 'grid',
      first,
      below: w => {
        const d = gridStep(M, og, w, -1);
        return d < first - EPS_SAME ? null : d;
      },
      floor: (w, tol = t) => {
        const c = gridFloor(M, og, w, tol);
        return c < first - EPS_SAME ? null : c;
      },
      above: w => {
        const u = gridStep(M, og, w, 1);
        return !hereIn(M, ex, w) && u - w < sliver * w ? gridStep(M, og, u, 1) : u;
      },
      has: w => Math.abs(gridFloor(M, og, w, t) - w) <= t
    };
  }
  /* The loads Your gym's plates make (plateGridIn), a list lightest first like a rack's, read by the rules of the plates'
     own arithmetic, so on plates that are whole multiples of the smallest every answer is that arithmetic's: floor, the heaviest not past a load by the shown digit, else the bar; below, the load
     under the one nearest (a tie going up), so a load a little over a rung steps down past it; above, the lightest
     past a load by the shown digit, the bar from under it, and none past the heaviest the plates are counted to. A load
     within the shown digit (half the last digit the screens show, rackTolIn) of one is that load, as a bell typed as
     shown is that bell (with Your gym in kg and the app in lb, 50 kg is shown as 110.2 lb, and 110.2 typed is
     49.986 kg). */
  const G = plateGridIn(M, ex, plan);
  if (G) {
    const t = rackTolIn(M),
      P = G.loads,
      tf = Math.max(t, PLATE_TOL_MIN);
    const fl = (w: number): number => P[Math.max(0, loadsFloorAt(P, w + tf))] ?? G.bar;
    return {
      kind: 'plates',
      first: G.bar,
      below: w => {
        if (w <= G.bar + t) return null;
        const k = loadsFloorAt(P, w);
        const lo = P[k],
          hi = P[k + 1];
        const near = lo == null ? 0 : hi != null && hi - w <= w - lo + 2 * tf ? k + 1 : k;
        // Never under the bar: a load a little over the bar steps down to the bar, as the arithmetic gave before.
        return P[Math.max(0, near - 1)] ?? null;
      },
      floor: w => fl(w),
      above: w => P[loadsFloorAt(P, w + t + EPS_SAME) + 1] ?? null,
      has: w => Math.abs(fl(w) - w) <= t
    };
  }
  // Whole steps of the lift's step from the load it is at; with no load to count from there is no list of its own.
  if (at == null)
    return { kind: 'step', first: null, below: () => null, floor: () => null, above: () => null, has: () => false };
  /* A load typed in the other unit is none of this unit's loads, so whole steps from it are none either (185 lb on a
     lift now in kg: 83.9, 88.9, 93.9 kg). A target is put on this unit's loads after its rule has run (unitSnap), so
     the rules that make targets count from the load as it is. A set's load in hand in a workout (inHand: minus and
     plus, a drop set, a warm-up, the next sets) has nothing after it, so its steps are counted from the nearest load
     the lift's step makes in its unit instead (85, 90, 95). */
  // A stack by the spacing its own log shows, where that is finer (stackStepIn).
  const step = stackStepIn(M, ex, plan) ?? incOfIn(M, ex, plan, at);
  const anchor = inHand ? unitAnchorIn(M, ex, at, step) : null;
  const from = anchor ?? at;
  // From a load in the other unit, one within the shown digit of a load here is that load (122.47 kg, 270 lb, is 122.5).
  const tk = anchor == null || !(step > 0) ? EPS_SAME : Math.max(EPS_SAME, rackTolIn(M) / step);
  const k = (w: number): number => (w - from) / step;
  return {
    kind: 'step',
    first: null,
    below: w => (step > 0 ? from + (Math.ceil(k(w) - tk) - 1) * step : null),
    floor: w => (step > 0 ? from + Math.floor(k(w) + tk) * step : null),
    above: w => (step > 0 ? from + (Math.floor(k(w) + tk) + 1) * step : null),
    has: w => step > 0 && Math.abs(k(w) - Math.round(k(w))) < tk
  };
}

/* The nearest load a lift's own step makes in its unit to a load typed in the other unit, counted from the bar or 0 as
   unitGridIn counts them (P-39: a 5 kg step makes 85 and 90 from a 20 kg bar, so 185 lb, 83.9 kg, is 85); null for a
   load typed in the lift's unit, a timed hold, or a step that exists only in the other unit. */
/** The nearest load in the lift's unit, on its step, to a load `at` typed in the other unit (kg), or null where the load is its own. */
function unitAnchorIn(M: Model, ex: ExerciseLike, at: number, step: number): number | null {
  const su = inUnitIn(M, step);
  if (ex.timed || hereIn(M, ex, at) || !(su > 0) || !onStep(su, TYPED_STEP)) return null;
  const o = inUnitIn(M, loadFloorIn(M, ex));
  return kgOfIn(M, o + Math.round((inUnitIn(M, at) - o) / su) * su);
}

/* A load at or below `to`, reached from `from` in whole steps of the
   exercise's own load step, so a stack stays on its pins and a dumbbell rack
   on its dumbbells, and never below the empty bar on a barbell lift.
   Rounded to the nearest 5 lb or 2.5 kg whatever the equipment, a 15 lb
   cable raise would deload to 10, a 150 lb stack with 10 lb pins to 135, a
   95 lb bench warm up at 40, under the bar. With no step set, it rounds down
   to 5 lb or 2.5 kg. May return `from` when nothing lighter
   exists (the bar itself). On a list with a lightest load of its own (a rack or the plates): the heaviest load not
   past `to` and under `from`, at least the lightest, or `from` itself when nothing on the list is under it. */
export function lighterLoadIn(
  M: Model,
  ex: ExerciseLike,
  plan: Pick<Plan, 'inc' | 'jump'> | null | undefined,
  from: number,
  to: number,
  inHand = false
): number {
  M = liftModelIn(M, ex);
  const Ls = loadsForIn(M, ex, plan, from, inHand);
  if (Ls.kind !== 'step') {
    const dn = Ls.below(from);
    if (dn == null) return Math.max(0, from);
    const c = Ls.floor(to);
    return c == null ? (Ls.first ?? dn) : Math.min(dn, c);
  }
  /* A load typed in the other unit is none of this unit's loads, so whole steps from it are none either: counted from
     it and then put on this unit's loads again, 135 lb on a bench now in kg (61.2) gave a Lighter day of 51.2, then 50,
     82% where the rule asks 90%. The rule's load is put on this unit's loads once instead: the heaviest at or under
     it (55 kg). A load in hand (minus and plus, a drop set, the next sets) counts from its nearest load (loadsForIn). */
  const once = !inHand && !hereIn(M, ex, from) ? unitFloorIn(M, ex, plan, Math.min(to, from)) : null;
  if (once != null) return once < from - EPS_SAME ? once : Math.max(0, from);
  // Whole steps from `from`: at least one, as many as reach `to`; with no step, rounded down to the unit's.
  const dn = Ls.below(from);
  let w: number;
  if (dn != null) w = Math.min(dn, Ls.floor(to) ?? dn);
  else w = roundLoadIn(M, to, true);
  /* At the bar itself nothing lighter exists, so `from` comes back and a deload keeps the bar; nor under the first pin of
     a stack, or one step of anything else that takes a load: a Lighter Day at 10 lb on a cable is never 0 lb. */
  const loaded = !ex.bw && !ex.assist;
  const floor = Math.max(loadFloorIn(M, ex), loaded && dn != null ? from - dn : 0);
  if (w < floor - EPS_SAME) w = Math.min(floor, from);
  /* Nor under the lightest of a rack's dumbbells or bells: a Lighter
     day on 5 lb lateral raises is not "about 0 lb per dumbbell", nor on a
     2.5 lb, 2 kg or 1 kg one. */
  const gr = rackGridIn(M, ex, plan, from);
  if (gr && w < gridStep(M, gr, 0, 1) - EPS_SAME) w = Math.min(gridStep(M, gr, 0, 1), from);
  return loaded && !(w > 0) ? Math.max(0, from) : Math.max(0, w);
}

/* The heaviest of a lift's loads in its unit at or under `w`, as unitGridIn counts them: on the spacing of the loads
   that exist (loadGridIn), from the bar on a full-bar lift typed as the total, else from 0, and never under one step on
   a loaded lift (nor under the bar). Null where those loads are not a spacing in its unit: a rack, Your gym's plates, a
   timed hold, or a spacing set in the other unit, whose loads are shown converted. */
/** The heaviest load on the lift's own spacing in its unit at or under `w` (kg), or null where it has no such spacing. */
function unitFloorIn(
  M: Model,
  ex: ExerciseLike,
  plan: Pick<Plan, 'inc' | 'jump'> | null | undefined,
  w: number
): number | null {
  if (ex.timed || gymRackIn(M, ex, plan) || plateGridIn(M, ex, plan)) return null;
  const st = inUnitIn(M, loadGridIn(M, ex, plan));
  if (!(st > 0) || !onStep(st, TYPED_STEP)) return null;
  const o = inUnitIn(M, loadFloorIn(M, ex));
  const fl = Math.max(o, !ex.bw && !ex.assist ? st : 0);
  const d = o + Math.floor((inUnitIn(M, w) - o) / st + EPS) * st;
  return kgOfIn(M, Math.max(d, fl));
}

/* A load above `from` and not past `to`, or null when the next one is past
   it (for adjusting the next sets, with the rack read from its spacing):
   the heaviest load on the lift's list
   between them. */
/** The heaviest load above `from` and not past `to` on the lift's rack or steps, or null. */
export function heavierLoadIn(
  M: Model,
  ex: ExerciseLike,
  plan: Pick<Plan, 'inc' | 'jump'> | null | undefined,
  from: number,
  to: number,
  inHand = false
): number | null {
  M = liftModelIn(M, ex);
  const Ls = loadsForIn(M, ex, plan, from, inHand);
  const up = Ls.above(from),
    c = Ls.floor(to);
  return up != null && c != null && c >= up - EPS_SAME ? c : null;
}

/* Minus and plus on a set, one step a lift (V, 2026-12-27): plus goes where a target from that load would (nextload.ts
   stepUp, with the steps up that came back down, `fails`), minus to the load whose plus comes back here, on the loads the
   lift has (rungsIn). From a load typed in the other unit, none of this unit's, the first tap goes to the next one that is
   (185 lb, read in kg, to 85, then 90). Down never goes under the bar or the lightest bell, and up never past the heaviest load the
   lift has. */
/** The load minus (`dir` -1) or plus (1) takes a set from `from` (kg), or null when there is nothing further that way. */
export function stepLoadIn(
  M: Model,
  ex: ExerciseLike,
  plan: Plan,
  from: number,
  dir: 1 | -1,
  fails: readonly Failed[] = []
): number | null {
  M = liftModelIn(M, ex);
  const at = ownLoadIn(M, ex, plan, from),
    L = ruleLiftIn(M, ex, plan, at);
  if (Math.abs(at - from) > EPS_SAME) return at > from === dir > 0 ? at : dir > 0 ? L.above(at) : L.below(at);
  return dir > 0 ? stepUp(L, at, fails) : stepDown(L, at);
}
/** The load a lift's steps are counted from: `from` itself, or its own nearest load where it was typed in the other unit. */
function ownLoadIn(M: Model, ex: ExerciseLike, plan: Plan, from: number): number {
  const g = gapAt(spacingIn(M, ex, plan), from);
  return (loadsForIn(M, ex, plan, from, true).kind === 'step' && g > 0 ? unitAnchorIn(M, ex, from, g) : null) ?? from;
}
/** Whether `at` (kg) is a load the lift has: not one typed in the other unit, nor between two of its plates' or its rack's. */
export function hasLoadIn(M: Model, ex: ExerciseLike, plan: Plan, at: number): boolean {
  M = liftModelIn(M, ex);
  const L = ruleLiftIn(M, ex, plan, at),
    under = L.below(at),
    back = under == null ? null : L.above(under);
  return Math.abs(ownLoadIn(M, ex, plan, at) - at) < EPS_SAME && Math.abs((back ?? at) - at) < EPS_SAME;
}
/** How far a lift goes up from load `at` (kg), as Load Step says it: the step typed on it as typed, else stepUp's; where nothing is heavier, or it was never done (`at` null), its smallest. */
export function usualStepIn(
  M: Model,
  ex: ExerciseLike,
  plan: Plan,
  at: number | null,
  fails: readonly Failed[] = []
): number {
  M = liftModelIn(M, ex);
  const typed = typedStepIn(M, ex, plan);
  if (typed != null) return typed;
  const from = at == null ? null : ownLoadIn(M, ex, plan, at),
    up = from == null ? null : stepUp(ruleLiftIn(M, ex, plan, from), from, fails);
  return up != null && from != null ? up - from : gapAt(spacingIn(M, ex, plan), at ?? 0);
}
