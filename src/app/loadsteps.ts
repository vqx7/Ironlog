/* The loads a lift has: one list of them (loadsIn), from its own step, its equipment's, the gym's racks, plates and
   stacks; and every rule that picks one: the next load, a lighter one, minus and plus, a warm-up, and an ask moved onto
   one. Each function that reads the log, the date or a cache takes the model first (model.ts). */

import type { Plan } from './types';
import type { Ask, ExerciseLike, Model } from './model';

import { UIn, liftModelIn, everySet, sortedSessionsIn } from './model';
import { IDXIn, liftReadIn, loadUnitIn } from './logindex';
import { capOfIn, gymRackIn, gymStepIn, loadFloorIn, loadsFloorAt, plateGridIn, rackTolIn } from './gym';
import {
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
import { isNum, EPS, EPS_SAME } from './util';
import { E1_MAX_RIR, jumpOf, sliverOf, repFloor } from './formulas';
import { LOAD_STEPS, RACK, loadMode, noE1, rackKind, stepKind } from './library';
import { bwRefLoadIn } from './setread';
import { MOST_UP, lands, nearest, stepDown, stepUp } from './nextload';
import type { Failed, Lift } from './nextload';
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
      for (const p of everySet(x)) {
        const w = p.w > 0 && !otherUnitIn(M, p.u) ? toDIn(M, p.w) : null;
        if (w != null) own.push(w);
      }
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
  const logged = xs.some(x => everySet(x).some(p => p.w > 0 && !otherUnitIn(M, p.u)));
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
   to the same number; a load off them steps to the rack's next weight
   (loadsIn). */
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

/** The step typed on a lift or in its plan, else the unit's default, in kg. */
function setStepIn(M: Model, ex: ExerciseLike | null | undefined, plan: Pick<Plan, 'inc'> | null | undefined): number {
  const pinc = plan && isNum(+plan.inc) ? +plan.inc : STEP_LB;
  return ex && ex.inc != null ? stepReadIn(M, ex.inc, ex.incU) : stepReadIn(M, pinc, planStepUnit(pinc));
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
    .map(x =>
      everySet(x)
        .map(p => Math.abs(toDIn(M, p.w) ?? 0))
        .filter(w => w > 0 && onStep(w, TYPED_STEP))
    );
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
  return { small, big: small * Math.ceil((rows[1][1] * k) / small - EPS_SAME), from: rows[1][0] * k };
}

/* "Load Jump %" is the lift's, on every day. Until it is typed on the lift, the days of its plans that have one say it, as
   the builds before it was the lift's kept it: where they differ, the day trained last. A blank day says nothing. */
/** What the days of a lift's plans say its load jump is, in percent: the one that stands, null with none, and each one there is. */
export function jumpOfDaysIn(M: Model, exId: string): { at: number | null; all: readonly number[] } {
  const I = IDXIn(M),
    kept = (I._jump ??= {})[exId];
  if (kept) return kept;
  const days = M.s.routines
    .flatMap(r => r.days)
    .flatMap(d => d.items.flatMap(it => (it.exId === exId && it.jump != null ? [{ id: d.id, jump: it.jump }] : [])));
  const of = (id: string | null | undefined): number | undefined => days.find(d => d.id === id)?.jump;
  const last = [...sortedSessionsIn(M)].reverse().find(s => of(s.dayId) != null),
    out = { at: of(last?.dayId) ?? days[0]?.jump ?? null, all: [...new Set(days.map(d => d.jump))] };
  I._jump[exId] = out;
  return out;
}
/** A lift's load jump in percent, typed on it or said by its plans' days; null where none is. */
export const jumpIn = (M: Model, ex: ExerciseLike): number | null => ex.jump ?? jumpOfDaysIn(M, ex.id).at;

/* How far a lift usually goes up from load `w`, the biggest first (nextload.ts Lift.sizes): the step typed on it, exactly;
   else its equipment's at that load and every smaller one (STEPS), an assisted lift's read by the size of its help. None on
   a rack or Your gym's stack, where the next load there is comes next. A percent typed (jumpIn) comes before
   them, a share of the load in whole steps of the lift's spacing, one at least. */
/** The sizes a lift's load goes up by from `w` (kg), the biggest first; `body` is what is moved besides the load. */
function sizesIn(
  M: Model,
  ex: ExerciseLike,
  plan: Plan,
  w: number,
  body: number,
  jump = jumpIn(M, ex) ?? plan.jump
): readonly number[] {
  const typed = typedStepIn(M, ex, plan),
    share = jumpOf(jump),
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
      ? (loadsIn(M, ex, plan, w).under(w + by) ?? w) - w
      : g > 0
        ? g * Math.max(1, Math.floor(by / g + EPS))
        : 0;
  return own > EPS_SAME ? [own, ...usual.filter(s => s < own - EPS_SAME)] : usual;
}
/** The spacing at load `w`. */
const gapAt = (g: { small: number; big: number; from: number }, w: number): number =>
  Math.abs(w) >= g.from - EPS_SAME ? g.big : g.small;

/* The loads a lift has, in its unit: one list, and every rule that picks a load picks from it, so none can land between
   two of them. It is Your gym's rack, or every load its plates make on the bar; else a ladder, whole steps of the lift's
   spacing (spacingIn, a rack read from its dumbbells) from the load it is at. A load typed in the other unit is none of
   this unit's, so then the ladder is counted from the bar or 0. Never past the heaviest the lift has (capOfIn), nor under
   the bar, the first pin or one step of anything else that takes a load; an assisted lift goes up to no help and has no
   end of more. */
/** A lift's loads: the one at or under `w`, the one over it, null where there is none; and how the words name them. */
interface Loads {
  under(w: number): number | null;
  over(w: number): number | null;
  kind: NonNullable<Ask['near']>;
  /** How near the load asked about a load of a list is that load (rackTolIn), in kg. */
  tol: number;
}
/** Whole steps from load `from`, all in the unit on screen: of `small`, and of `big` from `turn` up, none under `least` nor over `most`. */
function ladderIn(
  M: Model,
  { from, small, big, turn, least, most }: Record<'from' | 'small' | 'big' | 'turn' | 'least' | 'most', number>
): Pick<Loads, 'under' | 'over'> {
  const kg = (d: number): number => kgOfIn(M, Math.abs(d) < EPS_SAME ? 0 : d);
  const wide = (d: number): boolean => d >= turn - EPS_SAME;
  const rung = (d: number, up: 0 | 1): number => {
    const [o, s] = wide(d) ? [turn, big] : [from, small];
    const x = o + (Math.floor((d - o + EPS_SAME) / s) + up) * s;
    return wide(d) || !up ? x : Math.min(turn, x);
  };
  return {
    under: w => {
      const d = inUnitIn(M, w);
      return !(small > 0) || d < least - EPS_SAME ? null : kg(Math.min(Math.max(rung(d, 0), least), most));
    },
    over: w => {
      const d = inUnitIn(M, w);
      return !(small > 0) || d >= most - EPS_SAME ? null : kg(Math.min(Math.max(rung(d, 1), least), most));
    }
  };
}
/** The loads lift `ex` has around load `at` (kg; null: none yet). `step`, the steps of a ladder where they are not its spacing. */
function loadsIn(M: Model, ex: ExerciseLike, plan: Plan, at: number | null, step?: number): Loads {
  // The heaviest the lift has: no help on an assisted lift, and always what was done.
  const cap = Math.max(ex.assist ? 0 : (capOfIn(M, ex, plan, at) ?? Infinity), at ?? -Infinity),
    t = rackTolIn(M),
    rack = gymRackIn(M, ex, plan),
    plates = plateGridIn(M, ex, plan)?.loads,
    bar = loadFloorIn(M, ex),
    // Done under its bar's weight, a lift is on a lighter bar than the one set: its loads are its steps, with no bar under
    // them. A 20 kg bar read in lb is the 45 lb one.
    lightBar = at != null && at > 0 && at < bar - rackTolIn(M, plates ?? [bar, bar + spacingIn(M, ex, plan).small], at),
    list = rack ?? (lightBar ? null : plates);
  if (list) {
    const P = list.filter(x => x <= cap + t);
    // A lift done past the top of the rack is on weights the rack doesn't list: they go on by its last gap.
    const [top = 0, before = 0] = (rack ?? []).slice(-2).reverse(),
      gap = rack && at != null && at > top + rackTolIn(M, rack, at) ? top - before : 0;
    if (gap > 0 && at != null) {
      for (let x = at; x > top + t; x -= gap) P.push(x);
      for (let x = at + gap; x <= Math.min(cap, at * MOST_UP + gap) + t; x += gap) P.push(x);
      P.sort((a, b) => a - b);
    }
    return {
      under: w => P[loadsFloorAt(P, w)] ?? null,
      over: w => P[loadsFloorAt(P, w) + 1] ?? null,
      kind: rack ? 'rack' : 'plates',
      tol: rackTolIn(M, list, at)
    };
  }
  const bells = rackGridIn(M, ex, plan, at),
    G = bells ? { small: bells, big: bells, from: 0 } : spacingIn(M, ex, plan),
    floor = lightBar ? 0 : bar;
  const D = (kg: number): number => inUnitIn(M, kg);
  const small = D(step ?? G.small),
    big = D(step ?? G.big),
    from = D(!bells && at != null && (hereIn(M, ex, at) || !onStep(small, TYPED_STEP)) ? at : floor),
    turn = D(G.from);
  const help = ex.assist || (at ?? 0) < 0;
  const ladder = ladderIn(M, {
    from,
    small,
    big,
    // Where the spacing changes with the load (a leg machine's), the wider steps are counted from the load it is at too: 365 goes on to 375.
    turn: big > small + EPS_SAME ? turn + (from > turn ? (from - turn) % big : 0) : Infinity,
    least: help ? -Infinity : Math.max(D(floor), ex.bw ? 0 : small),
    most: D(cap)
  });
  return { ...ladder, kind: 'unit', tol: t };
}
/* A load typed for one of a list, as shown or nearer to it than to its neighbours (a 16 kg dumbbell typed as 35 lb, 250 lb
   on kilogram plates), is that one. Going up from a load typed in the other unit, one that is only a sliver over it, less
   than the lift's own jump, is skipped (22.5 kg is 49.6 lb, so 55, not 50), but on plates, where any load made is one. */
/** The loads a lift has under and over a load, one at a time, around the load `at` it was done at (kg; null: none yet). */
function rungsIn(M: Model, ex: ExerciseLike, plan: Plan, at: number | null): Pick<Lift, 'below' | 'above'> {
  M = liftModelIn(M, ex);
  const L = loadsIn(M, ex, plan, at),
    t = rackTolIn(M),
    other = at != null && !hereIn(M, ex, at) && Math.abs((L.under(at + t) ?? Infinity) - at) > t;
  const near = (w: number): number => (at == null || Math.abs(w - at) > EPS_SAME ? EPS_SAME : other ? t : L.tol);
  return {
    below: w => L.under(w - near(w) - EPS),
    above: w => {
      const u = L.over(w + near(w));
      const sliver =
        u != null && other && L.kind !== 'plates' && Math.abs(w - at) < EPS_SAME && u - w < sliverOf(ex) * Math.abs(w);
      return sliver ? (L.over(u) ?? u) : u;
    }
  };
}
/** The load of a lift that load `w` (kg) is: itself where it was typed in the lift's unit, but on Your gym's plates; else the nearest the lift has, the lighter on a tie. `down`, or on plates between two loads and near neither (Loads.tol), the one under it, so no more is asked than was done. */
function ownLoadIn(M: Model, ex: ExerciseLike, plan: Plan, w: number, down = false): number {
  M = liftModelIn(M, ex);
  const L = loadsIn(M, ex, plan, w);
  if (hereIn(M, ex, w) && L.kind !== 'plates') return w;
  const t = rackTolIn(M),
    lo = L.under(w + t),
    hi = L.over(w + t);
  if (lo == null || hi == null) return lo ?? hi ?? w;
  const up = L.kind === 'plates' ? hi - w <= L.tol : w - lo > Math.max(t, hi - w);
  return up && !down ? hi : lo;
}
/** The load a lift never done starts at: the heaviest it has at or under `most` (kg), the empty bar at the least; null with none. `step`, a rack's spacing known from elsewhere. */
export function startLoadIn(M: Model, ex: ExerciseLike, plan: Plan, most: number, step?: number): number | null {
  M = liftModelIn(M, ex);
  return loadsIn(M, ex, plan, null, step).under(most + EPS_SAME) ?? (loadFloorIn(M, ex) || null);
}

/** A lift as the next-load rule reads it (nextload.ts), its loads counted from the one it was done at (`at`, kg; null: none yet). */
export function ruleLiftIn(M: Model, ex: ExerciseLike, plan: Plan, at: number | null): Lift {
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
  nearest(rungsIn(M, ex, plan, from), ownLoadIn(M, ex, plan, from, true), want);

/* The loads of a warm-up, a drop set and the way back after a break are counted in the lift's own step up from the load
   in hand (sizesIn), so a bar takes no small plates for them; a stack's in the loads it has. */
/** The lift's loads around `from` (kg) in its own steps. */
function easyIn(M: Model, ex: ExerciseLike, plan: Plan, from: number): Loads {
  const [step] = stepKind(ex) === 'stack' ? [] : sizesIn(M, ex, plan, from, 0, 0);
  return loadsIn(M, ex, plan, from, neverMovesIn(M, ex, plan) ? unitStepIn(M) : step);
}
/** The lift's heaviest load at or under `to` and under `from` (kg), at least its lightest; `from` itself where nothing is lighter. */
export function lighterLoadIn(M: Model, ex: ExerciseLike, plan: Plan, from: number, to: number): number {
  M = liftModelIn(M, ex);
  const L = easyIn(M, ex, plan, from),
    below = L.under(from - rackTolIn(M) - EPS);
  return below == null ? from : (L.under(Math.min(to, below) + EPS_SAME) ?? L.over(0) ?? below);
}
/** The lift's heaviest load over `from` and not past `to` (kg), or null where the next one up (rungsIn) is past it. */
export function heavierLoadIn(M: Model, ex: ExerciseLike, plan: Plan, from: number, to: number): number | null {
  M = liftModelIn(M, ex);
  const x = easyIn(M, ex, plan, from).under(to + rackTolIn(M)),
    next = rungsIn(M, ex, plan, from).above(from);
  return x != null && next != null && x >= next - EPS_SAME ? x : null;
}

/* An ask at last time's load, where that was typed in the other unit or Your gym can't make it, moves onto a load the
   lift has. Every other ask is on one already. */
/** An ask on a load the lift has (ownLoadIn), its reps those of equal effort there; `down`, never a heavier one. */
export function onOwnLoadIn(M: Model, ex: ExerciseLike, plan: Plan, res: Ask, down = false): Ask {
  M = liftModelIn(M, ex);
  const w = res.w;
  if (w == null || ex.timed) return res;
  const own = ownLoadIn(M, ex, plan, w, down);
  // The same number on screen is the same weight: nothing is said of it.
  return Math.abs(own - w) <= rackTolIn(M) ? onLoad(res, own) : moveIn(M, ex, plan, res, own);
}

/** An ask at another load, its target's load with it, and the reps that were for the load it was. Its words are written after (askwords.ts), so none has to follow. */
const onLoad = (res: Ask, w: number): Ask => ({
  ...res,
  w,
  ...(res.w != null && res.lastW != null && Math.abs(res.lastW - res.w) < EPS_SAME ? { lastW: w } : {}),
  tgt: res.tgt && res.tgt.w != null ? { ...res.tgt, w } : res.tgt
});

/* An ask moved to another load, a reps target aimed there. A heavier load costing BIG_STEP_REPS or more (12.5 kg
   dumbbells read in lb going to 30 lb) is a step up: the bottom of the range in every set. Otherwise the reps of equal
   effort there, plus one, as beating last time is: 24 kg x 10, 10, 9 read in lb is 55 lb, the same effort about 25 reps,
   so 26 or more, not 30. Where no set changes by a whole rep, last time's reps stand. */
function moveIn(M: Model, ex: ExerciseLike, plan: Plan, res: Ask, nw: number): Ask {
  const out = onLoad(res, nw),
    { more: _more, ...t } = res.tgt ?? { kind: 'load' as const };
  if (res.w == null || t.kind !== 'reps') return out;
  const at = t.w ?? res.w,
    rs = t.rs || [],
    top = +plan.repMax,
    up = nw > at + EPS,
    near = loadsIn(M, ex, plan, at).kind;
  // What was said of the load it was, that it is the heaviest there is among it, does not carry to a new target.
  const anew: Pick<Ask, 'near' | 'why'> = { near, why: { k: 'beat', over: false } };
  const L = ruleLiftIn(M, ex, plan, at),
    spare = Math.min(Math.max(0, +plan.rir || 0), E1_MAX_RIR);
  /** The reps at the new load of a set of `r`, read to failure at the plan's reserve; null with nothing to read them by. */
  const even = (r: number): number | null => {
    const n = lands(L, at, r + spare, nw);
    return n == null ? null : Math.max(0, n - spare);
  };
  const best = Math.max(...rs);
  if (up && !(best - (lands(L, at, best, nw) ?? 0) < BIG_STEP_REPS))
    return { ...out, ...anew, tgt: { kind: 'load', w: nw, repMin: +plan.repMin, prevBest: t.prevBest } };
  const eq = rs.map(r => Math.min(top, even(r) ?? r));
  if (!eq.length || eq.every((x, i) => Math.abs(x - Math.min(top, rs[i])) < 1)) return up ? { ...out, near } : out;
  const to = wholeReps(eq, top);
  /* The gray reps are what the target counts, one set under the range read at the bottom of it, as last time's are
     (repFloor); a set at the range's top or past it keeps the reps of equal effort, up to those it did. */
  const fl = repFloor(
    to.map(r => ({ r })),
    plan.repMin
  );
  const gray = (r: number, i: number): number =>
    to[i] != null && to[i] < top
      ? fl(to[i])
      : Math.max(1, Math.min(Math.floor((even(r) ?? r) + EPS), Math.max(top, r)));
  const total = to.reduce((s, r) => s + r, 0);
  return { ...out, ...anew, lastR: res.lastR.map(gray), lastW: nw, tgt: { ...t, w: nw, total, rs: to } };
}
/** Reps per set in whole numbers that add up to what the parts do, the largest remainders first, one short of every set at `top` at the most. */
function wholeReps(eq: readonly number[], top: number): number[] {
  const out = eq.map(x => Math.floor(x + EPS)),
    left = eq.map((x, i) => x - out[i]);
  let more =
    Math.min(Math.floor(eq.reduce((s, r) => s + r, 0) + EPS), top * eq.length - 1) - out.reduce((s, r) => s + r, 0);
  const order = eq.map((_, i) => i).sort((a, b) => left[b] - left[a] || a - b);
  for (const i of order) if (more > 0 && out[i] < top) out[i]++, more--;
  for (const i of [...order].reverse()) if (more < 0 && out[i] > 0) out[i]--, more++;
  return out;
}

/* Minus and plus on a set, one step a lift (V, 2026-12-27): plus goes where a target from that load would (nextload.ts
   stepUp, with the steps up that came back down, `fails`), minus to the load whose plus comes back here. From a load that
   is none of the lift's (ownLoadIn), the first tap goes to the next one that is (185 lb, read in kg, to 85, then 90). */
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
  // A dumbbell's or a bell's next one up is counted from what was lifted (rungsIn): 22.5 kg, 49.6 lb, goes to 55, not 50.
  const at = rackKind(ex) || hereIn(M, ex, from) ? from : ownLoadIn(M, ex, plan, from),
    L = ruleLiftIn(M, ex, plan, at);
  if (Math.abs(at - from) > EPS_SAME) return at > from === dir > 0 ? at : dir > 0 ? L.above(at) : L.below(at);
  return dir > 0 ? stepUp(L, at, fails) : stepDown(L, at);
}
/** Whether `at` (kg) is a load the lift has: not one typed in the other unit, nor between two of its plates' or its rack's. */
export function hasLoadIn(M: Model, ex: ExerciseLike, plan: Plan, at: number): boolean {
  M = liftModelIn(M, ex);
  const t = rackTolIn(M),
    own = loadsIn(M, ex, plan, at).under(at + t);
  return own != null && Math.abs(own - at) <= t;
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
  if (up != null && from != null) return up - from;
  // Never done: dumbbells go by the rack's own step, not by the way from nothing to its lightest.
  return (at == null ? rackStepIn(M, ex) : null) ?? gapAt(spacingIn(M, ex, plan), at ?? 0);
}
