/* The plan a lift is done at, read with the analytics, and Finish's offer
   to change the routine (from routines.ts: under the analytics, it
   could read a lift's own sessions only from the records, by their labels,
   so a session the analytics read as done lighter, or short of its usual,
   set a lift's plan there). */

import type { LineMark, Plan, Routine, Day, PlanItem, Session } from './types';
import { cardsOf } from './session';
import type { ExPoint, Exposure, Model } from './model';
import { EXIn, freeModeIn, itemNameIn } from './model';
import { andList, isDate, count, EPS_SAME, median } from './util';
import { atLoad, offTarget, WORK_FLOOR, workLoad } from './formulas';
import { IDXIn } from './logindex';
import { dayWorkout, defPlanIn, profRuleIn, routinePlanIn, DEFAULT_PLAN, fixSupersets, partOf } from './routines';
import { setsSaid } from './linewords';

/* An exercise added mid-session borrows its settings from wherever it
   already sits in the routine (the active one unless given), the day being
   trained first, instead of a generic 3 x 8-12. In freestyle mode no routine
   is followed, so a workout of no routine day borrows nothing from the one in
   use: its lifts read their own sessions, as Do again does. A lift on no day of it
   starts from its own last full session (V 2026-10-18: "tied at
   exercise level"), read as the analytics read it, by V's one rule:
   the newest of its sessions up to the date being logged (`before`, a past
   workout's; today else) not done lighter nor short of its usual, and not
   a sample. Its working sets, and the range it was done at where the
   training profile sets none for the lift. Read from the records by the
   day's label, at any date, a deload logged without its button would set
   the plan, a lift done at its usual level on a lighter day would not, a
   session stopped at half its sets would, and an exercise added to a past
   workout would read sessions after it. Never done in full, the default. plain (the pace model) reads past sessions
   without this, as without the profile. */
/* The sets and reps a lift was done for, read from its workouts where none kept them, as in a log brought in from another
   app. The last one alone says too little: 8s right after the weight went up belong to 8 to 12, and one heavy single is no
   plan. So its last DONE_FOR.last full workouts are read, each by its middle set: one number where all of them but one came
   to it (a miss is part of such a plan), else the narrowest range lifters write that holds them all, else all but one.
   Where none does, the oldest is left out and the rest are read again, so a plan changed weeks ago isn't read into the new
   one. Its sets are those of the latest workout done for them, but for warm-ups nobody marked: a set under WORK_FLOOR of the
   day's heaviest, and one on the way up to sets at one weight, lighter than NEAR of it or for fewer reps than they were
   (135 x 5, 185 x 3 and 205 x 1 before 225 for 3 x 5). All of it a convention. */
/** How many of a lift's last workouts are read for its reps, how many it takes to tell a number or an odd one out, the most reps a plan is made of, the numbers lifters write on one, and the ranges, by how wide and each one's fewest, the narrowest first (2: 1 to 3, 3 to 5). */
const DONE_FOR: {
  last: number;
  tell: number;
  most: number;
  one: readonly number[];
  ranges: readonly (readonly [number, readonly number[]])[];
} = {
  last: 6,
  tell: 3,
  most: 30,
  one: [3, 5, 6, 8, 10, 12, 15, 20],
  ranges: [
    [2, [1, 3, 4, 6, 8, 10]],
    [3, [5, 12]],
    [4, [6, 8]],
    [5, [10, 15]],
    [10, [20]]
  ]
};
/** How near its working weight a set before it is done as one of the working sets. */
const NEAR = 0.9;
/** A workout's sets of a lift without the warm-ups nobody marked (above). */
function workDone(pts: readonly ExPoint[]): ExPoint[] {
  const top = Math.max(...pts.map(p => p.load)),
    sets = atLoad(pts, workLoad(pts)),
    from = sets.length > 1 ? pts.indexOf(sets[0]) : 0,
    few = Math.min(...sets.map(p => p.r));
  return pts.filter(
    (p, i) =>
      (!(top > 0) || p.load >= top * WORK_FLOOR - EPS_SAME) &&
      (i >= from || p.load >= sets[0].load || (p.load >= sets[0].load * NEAR - EPS_SAME && p.r >= few))
  );
}
/** The sets and the reps a lift was done for by its workouts `xs`, oldest first (above), and the workout its sets are of; null with none. */
export function doneFor(xs: readonly Exposure[]): { sets: number; repMin: number; repMax: number; x: Exposure } | null {
  const full = xs.filter(x => !offTarget(x));
  const days = (full.length ? full : xs).slice(-DONE_FOR.last).flatMap(x => {
    const at = workDone(x.pts),
      r = median(at.map(p => p.r));
    return r ? [{ x, r: Math.min(r, DONE_FOR.most), sets: at.length }] : [];
  });
  const one = DONE_FOR.one.map(n => ({ lo: n, hi: n })),
    ranges = DONE_FOR.ranges.flatMap(([wide, from]) => from.map(lo => ({ lo, hi: lo + wide })));
  for (let i = 0; i < days.length; i++) {
    const of = days.slice(i),
      n = of.length,
      told = n >= DONE_FOR.tell;
    const holding = (q: { lo: number; hi: number }): typeof of => of.filter(x => x.r >= q.lo && x.r <= q.hi);
    const best =
      (told && one.find(q => holding(q).length >= n - 1)) ||
      ranges.find(q => holding(q).length === n) ||
      (told && ranges.find(q => holding(q).length === n - 1));
    if (best) {
      const { x, sets } = holding(best)[holding(best).length - 1];
      return { sets, repMin: best.lo, repMax: best.hi, x };
    }
  }
  return null;
}

/** The plan a lift is done at: the routine's, else its own last full session's sets and range, else its default. */
export function planForIn(
  M: Model,
  exId: string,
  R?: Routine | null,
  dayId?: string | null,
  plain?: boolean,
  before?: string | null,
  part?: 1 | 2
): Plan {
  // A freestyler follows no routine (freeModeIn), so on a workout of no routine day the one in use gives nothing.
  const inR = !dayId && freeModeIn(M) ? null : routinePlanIn(M, exId, R, dayId, part);
  if (inR) return inR;
  const base = defPlanIn(M, exId, plain);
  if (plain) return base;
  const T = before && isDate(before) ? before : M.today();
  const demo = new Set(M.s.sessions.filter(s => s.demo).map(s => s.id));
  const xs = (IDXIn(M).byEx[exId] || []).filter(x => x.date <= T && !offTarget(x) && !demo.has(x.sid));
  const x = xs[xs.length - 1];
  if (!x) return base;
  // Of a lift done in more than one line of sets, the line of the most: sets at a share of another load are none of its own.
  const own = [x, ...(x.others ?? [])].filter(o => !o.share),
    most = own.reduce<Exposure | null>((a, o) => (a && a.pts.length >= o.pts.length ? a : o), null);
  if (!most) return base;
  // Its workouts since the last that kept its reps kept none: they say them, and its sets.
  const did = most.rr || EXIn(M, exId).timed ? null : doneFor(xs.slice(xs.reduce((k, q, i) => (q.rr ? i + 1 : k), 0)));
  const [repMin, repMax] = most.rr ?? (did ? [did.repMin, did.repMax] : [base.repMin, base.repMax]);
  return { ...base, ...(profRuleIn(M, EXIn(M, exId)) ? {} : { repMin, repMax }), sets: did?.sets ?? most.pts.length };
}

/** The last workouts of a day read for a lift skipped on it, and how many times out of them say so (conventions). */
const SKIP_WINDOW = 6,
  SKIP_LEAST = 2;
/* A planned lift left out again and again (V's item 34) is said where the plan is edited, never on Today or in Stats,
   and is no stall. Read from the workouts of that very day since it was first done there, as the log doesn't say when a
   lift joined the plan. One done in its place, a lift of the same muscle the day doesn't plan, is a swap, not a skip. */
/** How many of a day's last workouts left a planned lift out, or null while it is done as a rule. */
export function skippedIn(M: Model, R: Routine, day: Day, it: PlanItem): { n: number; of: number } | null {
  const planned = new Set(day.items.map(x => x.exId)),
    muscle = EXIn(M, it.exId).primary;
  const all = M.s.sessions
    .filter(s => s.routineId === R.id && s.dayId === day.id && partOf(s) === (it.pm ? 2 : 1))
    .sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : (a.t ?? 0) - (b.t ?? 0)));
  const has = (s: Session): boolean => s.ex.some(b => b.exId === it.exId),
    first = all.findIndex(has);
  if (first < 0) return null;
  const last = all.slice(first).slice(-SKIP_WINDOW),
    n = last.filter(s => !has(s) && !s.ex.some(b => !planned.has(b.exId) && EXIn(M, b.exId).primary === muscle)).length;
  return n >= SKIP_LEAST ? { n, of: last.length } : null;
}

/** The parts of a finished session that Finish's offer reads: the routine day
    it was logged against, its marks, and each exercise's plan and sets. */
interface FinishedDraft {
  routineId: string;
  dayId: string | null;
  part?: 2 | undefined;
  date?: string | undefined;
  limited?: boolean | undefined;
  deload?: boolean | undefined;
  light?: boolean | undefined;
  ex: {
    exId: string;
    vr?: string | undefined;
    swappedFrom?: string | null | undefined;
    full?: number | undefined;
    light?: boolean | undefined;
    ln?: LineMark | undefined;
    plan: Partial<Plan> & { ss?: string | null | undefined };
    sets: { done?: boolean | undefined; warm?: boolean | undefined }[];
  }[];
}

/** What a workout changed of its routine day, each for the recap to ask about by itself: lifts added, swapped and supersetted, with what each did in words. */
export interface RoutineUpdate {
  rid: string;
  dayId: string;
  /** The day's second workout, when the session was it: the change goes there. */
  part?: 2 | undefined;
  dayName: string;
  add: { exId: string; vr?: string | undefined; plan: Partial<Plan> & { sets: number }; uid: string; said: string }[];
  swap: {
    from: string;
    to: string;
    vr?: string | undefined;
    plan: Partial<Pick<Plan, 'repMin' | 'repMax' | 'rir' | 'rest' | 'inc' | 'jump'>>;
    said: string;
  }[];
  ss: { ids: string[]; uid: string; said: string }[];
}
/** The changes as read from the log: each lift added and each pairing without the id it goes in under, which is given once by whoever takes them up (keyed). */
type RoutineRead = Omit<RoutineUpdate, 'add' | 'ss'> & {
  add: Omit<RoutineUpdate['add'][number], 'uid'>[];
  ss: Omit<RoutineUpdate['ss'][number], 'uid'>[];
};
/** The changes read, each lift added and each pairing given an id from `id`: given once, so the same changes make the same day (changedDay). */
export const keyed = (u: RoutineRead, id: () => string): RoutineUpdate => ({
  ...u,
  add: u.add.map(x => ({ ...x, uid: id() })),
  ss: u.ss.map(x => ({ ...x, uid: id() }))
});
/** A routine day's lifts with some of a workout's changes made to them, each lift added or paired under the id it was given, so the same changes make the same day. */
export function changedDay(
  day: Day,
  u: Pick<RoutineUpdate, 'part' | 'add' | 'swap' | 'ss'>,
  timed: (exId: string) => boolean
): PlanItem[] {
  // The workout it was done as: the day's second, or its first, so an exercise added in the second goes into the second.
  const pm = u.part === 2,
    mine = (i: PlanItem): boolean => !!i.pm === pm;
  let items = day.items.map(i => ({ ...i }));
  for (const x of u.swap) {
    const it = items.find(i => i.exId === x.from && mine(i));
    if (!it) continue;
    // Lines of reps, and an all-out last set, are nothing a hold can be done for, nor the other way round.
    if (timed(x.from) !== timed(x.to)) {
      delete it.sp;
      delete it.out;
    }
    it.exId = x.to;
    if (x.vr) it.vr = x.vr;
    else delete it.vr;
    // At the plan it was done at.
    Object.assign(it, x.plan);
    if (x.plan.jump == null) delete it.jump;
  }
  // A session's plan is whole; the default under it only fills what the type allows to be missing, as normalize would.
  for (const x of u.add)
    if (!items.some(i => i.exId === x.exId && mine(i)))
      items.push({
        ...DEFAULT_PLAN,
        ...x.plan,
        uid: x.uid,
        exId: x.exId,
        ss: null,
        ...(pm ? { pm: true as const } : {}),
        ...(x.vr ? { vr: x.vr } : {})
      });
  // Each superset kept: its exercises side by side, in the order done, under one link.
  for (const { ids, uid } of u.ss) {
    const its = ids.flatMap(id => items.filter(i => i.exId === id && mine(i)).slice(0, 1));
    if (its.length < 2) continue;
    const at = Math.min(...its.map(i => items.indexOf(i)));
    items = items.filter(i => !its.includes(i));
    items.splice(at, 0, ...its);
    for (const i of its) i.ss = uid;
  }
  fixSupersets(items);
  return items;
}

/* Exercises added or swapped in a session, relative to the routine day it was
   logged against, so Finish can offer to make the change permanent. An
   exercise added on a lighter day or in a deload had half its sets, so
   the day gets the sets it would have on a normal day, the count that was
   halved (V 2026-10-18: added after a lighter day, it came back with
   half its sets every time after): the block's own (`full`, kept when its
   sets were halved: Pick for me's count, or Do again's), else the lift's
   plan, so Pick for me's 2 sets go in as 2 on a lighter day as on a normal
   one. */
export function routineUpdatesIn(M: Model, d: FinishedDraft): RoutineRead | null {
  const R = M.s.routines.find(r => r.id === d.routineId);
  if (!R) return null;
  const day0 = R.days.find(x => x.id === d.dayId);
  if (!day0) return null;
  // The workout of the day the session was: its second workout's exercises when it was that one.
  const day = dayWorkout(day0, d.part === 2 ? 2 : 1);
  const have = new Set(day.items.map(i => i.exId));
  const add: RoutineRead['add'] = [],
    swap: RoutineUpdate['swap'] = [];
  const seen = new Set<string>();
  const done = (b: FinishedDraft['ex'][number]): boolean => b.sets.some(s => s.done && !s.warm);
  for (const card of cardsOf(d.ex)) {
    const [b] = card;
    if (have.has(b.exId) || seen.has(b.exId) || !card.some(done)) continue;
    seen.add(b.exId);
    // Limited-equipment swaps are for that session only.
    if (d.limited && b.swappedFrom) continue;
    /* A swap takes the range, effort, rest and step it was done at into the
       day, its sets staying the slot's (else the day keeps the old lift's
       plan, and the next session asks other reps than this one). */
    if (b.swappedFrom && have.has(b.swappedFrom)) {
      const plan: RoutineUpdate['swap'][number]['plan'] = {};
      // A plan of several lines keeps its lines, each at its own reps and rest.
      for (const k of b.ln?.all
        ? (['rir', 'inc', 'jump'] as const)
        : (['repMin', 'repMax', 'rir', 'rest', 'inc', 'jump'] as const)) {
        const v = b.plan[k];
        if (v != null) plan[k] = v;
      }
      const was = day.items.find(i => i.exId === b.swappedFrom) ?? { exId: b.swappedFrom };
      swap.push({
        ...{ from: b.swappedFrom, to: b.exId, ...(b.vr ? { vr: b.vr } : {}), plan },
        said: `Swapped ${itemNameIn(M, was)} for ${itemNameIn(M, b)}`
      });
    } else {
      const asPlanned = planForIn(M, b.exId, R, d.dayId, false, d.date, d.part === 2 ? 2 : 1);
      // A plan of several lines goes in whole, with the weeks it has; one line as it was done.
      const {
        ss: _s,
        day: _d,
        ...p
      } = b.ln?.all ? { ...asPlanned, day: null } : { ...b.plan, ...(b.ln?.out ? { out: true as const } : {}) };
      // A lift done lighter (the session, or the lift easing back after an injury) goes in at its full count.
      const sets = !b.ln?.all && (d.deload || d.light || b.light) ? (b.full ?? asPlanned.sets) : p.sets;
      // A lift done as a variation that counts with it goes in as the lift named by the variation, as it was done.
      const n = Math.max(1, +(sets || 0) || DEFAULT_PLAN.sets),
        { repMin: lo, repMax: hi } = { ...DEFAULT_PLAN, ...p };
      add.push({
        ...{ exId: b.exId, ...(b.vr ? { vr: b.vr } : {}), plan: { ...p, sets: n } },
        said: `Added ${itemNameIn(M, b)}, ${b.ln?.all ? count(n, 'set') : setsSaid(EXIn(M, b.exId), { n, lo, hi })}`
      });
    }
  }
  /* A superset made in the session (V, as Strong and Hevy ask): pairs
     of exercises done linked that the day has, or will have after the
     change, but not linked there. */
  const after = new Set([
    ...day.items
      .map(i => i.exId)
      .map(id => {
        const sw = swap.find(x => x.from === id);
        return sw ? sw.to : id;
      }),
    ...add.map(x => x.exId)
  ]);
  const ss: RoutineRead['ss'] = [];
  const groups = new Map<string, string[]>();
  for (const b of d.ex) {
    const g = b.plan && b.plan.ss;
    if (!g || !done(b)) continue;
    let list = groups.get(g);
    if (!list) groups.set(g, (list = []));
    list.push(b.exId);
  }
  for (const ids of groups.values()) {
    const u = [...new Set(ids)].filter(id => after.has(id));
    if (u.length < 2) continue;
    const its = u.map(id => day.items.find(i => i.exId === id));
    const first = its[0];
    if (first && first.ss && its.every(i => !!i && i.ss === first.ss)) continue;
    ss.push({
      ids: u,
      // Each by the name it is on the day or in the session as: a variation that counts with a lift by its own.
      said: `Supersetted ${andList(u.map(id => itemNameIn(M, d.ex.find(b => b.exId === id) ?? { exId: id })))}`
    });
  }
  if (!add.length && !swap.length && !ss.length) return null;
  return {
    rid: R.id,
    dayId: day.id,
    ...(d.part === 2 ? { part: 2 as const } : {}),
    dayName: day.name,
    add,
    swap,
    ss
  };
}
