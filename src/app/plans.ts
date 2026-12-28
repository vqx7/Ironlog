/* The plan a lift is done at, read with the analytics, and Finish's offer
   to change the routine (from routines.ts: under the analytics, it
   could read a lift's own sessions only from the records, by their labels,
   so a session the analytics read as done lighter, or short of its usual,
   set a lift's plan there). */

import type { LineMark, Plan, Routine } from './types';
import { cardsOf } from './session';
import type { Exposure, Model } from './model';
import { EXIn, freeModeIn, itemNameIn } from './model';
import { andList, isDate } from './util';
import { offTarget } from './formulas';
import { IDXIn } from './logindex';
import { dayWorkout, defPlanIn, profRuleIn, routinePlanIn, DEFAULT_PLAN } from './routines';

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
  const inR = R == null && !dayId && freeModeIn(M) ? null : routinePlanIn(M, exId, R, dayId, part);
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
  const range = most.rr && !profRuleIn(M, EXIn(M, exId)) ? { repMin: most.rr[0], repMax: most.rr[1] } : {};
  return { ...base, ...range, sets: most.pts.length };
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

/** Finish's offer to update the routine day: exercises to add, swaps, supersets, and the words for them. */
export interface RoutineUpdate {
  rid: string;
  dayId: string;
  /** The day's second workout, when the session was it: the change goes there. */
  part?: 2 | undefined;
  dayName: string;
  add: { exId: string; vr?: string | undefined; plan: Partial<Plan> & { sets: number } }[];
  swap: {
    from: string;
    to: string;
    vr?: string | undefined;
    plan: Partial<Pick<Plan, 'repMin' | 'repMax' | 'rir' | 'rest' | 'inc' | 'jump'>>;
  }[];
  ss: string[][];
  text: string;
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
export function routineUpdatesIn(M: Model, d: FinishedDraft): RoutineUpdate | null {
  const R = M.s.routines.find(r => r.id === d.routineId);
  if (!R) return null;
  const day0 = R.days.find(x => x.id === d.dayId);
  if (!day0) return null;
  // The workout of the day the session was: its second workout's exercises when it was that one.
  const day = dayWorkout(day0, d.part === 2 ? 2 : 1);
  const have = new Set(day.items.map(i => i.exId));
  const add: RoutineUpdate['add'] = [],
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
      swap.push({ from: b.swappedFrom, to: b.exId, ...(b.vr ? { vr: b.vr } : {}), plan });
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
      add.push({
        exId: b.exId,
        ...(b.vr ? { vr: b.vr } : {}),
        plan: { ...p, sets: Math.max(1, +(sets || 0) || DEFAULT_PLAN.sets) }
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
  const ss: string[][] = [];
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
    ss.push(u);
  }
  if (!add.length && !swap.length && !ss.length) return null;
  // Each by the name it is on the day or in the session as: a variation that counts with a lift by its own.
  const named = (list: readonly { exId: string; vr?: string | undefined }[], id: string): string =>
    itemNameIn(M, list.find(x => x.exId === id) || { exId: id });
  const bits = [
    ...swap.map(x => `${named(day.items, x.from)} → ${itemNameIn(M, { exId: x.to, vr: x.vr })}`),
    ...add.map(x => `add ${itemNameIn(M, x)}`),
    ...ss.map(u => `superset ${andList(u.map(id => named(d.ex, id)))}`)
  ];
  return {
    rid: R.id,
    dayId: day.id,
    ...(d.part === 2 ? { part: 2 as const } : {}),
    dayName: day.name,
    add,
    swap,
    ss,
    text: bits.join(', ')
  };
}
