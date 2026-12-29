/* Which week of a lift's plan comes next, and what its training max is now (V, 2026-12-27; the rules are lines.ts's). Both
   are read from the log each time and counted nowhere else, so a workout deleted, edited or logged on another phone is
   right by itself. The max is the lift's and the weeks are the day's: a lift with percentages on two days ends its round
   when both have done their last week, and until then the finished day does its last week again. */

import type { CountedBy, Done, ExerciseLike, MaxNow, Model } from './model';
import type { Plan, Session, SessionEx, SetPlan } from './types';
import type { Loads, Round } from './lines';

import { activeRoutineIn, deloadDayIn, holdsIn, liftModelIn, sortedSessionsIn } from './model';
import { bestOf, findMax, maxBack, maxNext, offerMax, outReps, roundOf, roundOver } from './lines';
import { ruleLiftIn } from './loadsteps';
import { planItemOf } from './routines';
import { isMain } from './setkinds';
import { BACK_DAYS } from './formulas';
import { unitStepIn } from './units';
import { daysBetween, EPS_SAME } from './util';

/** A workout must hold this share of its planned sets to have done its week. */
const WEEK_DONE = 0.5;

/** One counted set of a round: the week it was in, the reps asked, those it counts for at the load asked, and what was lifted. */
interface Counted extends Done {
  week: number;
  lo: number;
  did: number;
}
/** A workout of a lift done by its plan's weeks: its day of the routine, the week, the max it was at, its all-out sets and its others, and whether one was left out, of the all-out ones and of the rest. */
interface WeekDone {
  date: string;
  day: string;
  week: number;
  of: number;
  max: number | null;
  outs: Counted[];
  rest: Counted[];
  cut: { outs: boolean; rest: boolean };
}
/** A finished round: the max it was done at, how it ended (lines.ts roundOf), its counted sets, whether those are its all-out ones, whether one was left out, and its last day. */
interface RoundDone extends CountedBy {
  date: string;
  max: number | null;
  end: Round;
  none: boolean;
  sets: Counted[];
}
/** Where a lift's plan stands: the week that comes next, of how many; whether it starts a round (or the plan); and its max, null where it has none yet. */
export interface PlanNow {
  week: number;
  of: number;
  begins: boolean;
  max: MaxNow | null;
}

/** Whether a plan takes any set as a percent of the training max. */
export const onMax = (sp: SetPlan | undefined): boolean =>
  !!sp && [...sp.weeks.flatMap(w => w.lines), ...(sp.every ?? [])].some(l => l.pc != null);

const same = (a: number | null, b: number | null): boolean =>
  a == null || b == null ? a === b : Math.abs(a - b) < EPS_SAME;

/** The day of the routine in use whose plan a workout of a lift on `day` followed: that day, or, added to a day without it, the first day with it. */
function planDayIn(M: Model, exId: string, day: string | null | undefined): string {
  const R = activeRoutineIn(M),
    it = planItemOf(R, exId, day);
  return R.days.find(d => it && d.items.includes(it))?.id ?? day ?? '';
}

/** What a workout did of a lift's weeks, or null where it says nothing of them: a deload or a lighter day, fewer than half its sets, or no week and no max. */
function weekDoneIn(M: Model, L: Loads, ss: Session, parts: readonly SessionEx[]): WeekDone | null {
  const by = parts.filter(y => y.ln?.wk || y.ln?.max != null),
    all = by.find(y => y.ln?.all)?.ln?.all;
  if (!all || ss.deload || ss.light || deloadDayIn(M, ss.date)) return null;
  const planned = (y: SessionEx): number => y.ps ?? y.sets.length,
    mains = (y: SessionEx): SessionEx['sets'] => y.sets.filter(isMain);
  const [total, outsOf] = all,
    did = parts.reduce((t, y) => t + Math.min(planned(y), mains(y).length), 0);
  if (did < total * WEEK_DONE) return null;
  const [week, of] = by.find(y => y.ln?.wk)?.ln?.wk ?? [1, 1];
  const outs: Counted[] = [],
    rest: Counted[] = [];
  for (const y of by.filter(q => q.ln?.max != null)) {
    const n = planned(y),
      lo = y.rr?.[0] ?? 1;
    mains(y)
      .slice(0, n)
      .forEach((s, i) =>
        (y.ln?.out && i === n - 1 ? outs : rest).push({
          ...{ week, lo, w: +s.w || 0, did: +s.r },
          r: outReps(L, y.ln?.at ?? (+s.w || 0), { w: +s.w || 0, r: +s.r })
        })
      );
  }
  const cut = { outs: outs.length < outsOf, rest: did < total };
  return {
    ...{ date: ss.date, day: planDayIn(M, parts[0].exId, ss.dayId), week, of, outs, rest, cut },
    max: by.find(y => y.ln?.max != null)?.ln?.max ?? null
  };
}

/** The rounds `days` finished, oldest first, and the open one: the last week each day did in it. `on`, how many weeks each day waited for has; `T`, the day asked. */
function roundsOf(
  days: readonly WeekDone[],
  on: ReadonlyMap<string, number>,
  T: string
): { done: RoundDone[]; open: Map<string, WeekDone> } {
  const done: RoundDone[] = [],
    open = new Map<string, WeekDone>(),
    seen = new Map<string, string>();
  let sets: WeekDone[] = [];
  const last = (d: string): boolean => {
    const x = open.get(d);
    return !!x && x.week >= (on.get(d) ?? x.of);
  };
  const over = (date: string): boolean =>
    open.size > 0 &&
    roundOver(
      [...new Set([...open.keys(), ...on.keys()])].map(d => ({
        ...{ on: on.has(d), last: last(d) },
        ago: daysBetween(seen.get(d) ?? sets[0].date, date)
      }))
    );
  const close = (): void => {
    const end = sets[sets.length - 1],
      // A day that did its last week again counts as it last did it; only sets done at the round's own max count.
      mine = sets.filter(
        (x, i) => same(x.max, end.max) && !sets.slice(i + 1).some(y => y.day === x.day && y.week === x.week)
      ),
      outs = mine.flatMap(x => x.outs),
      all = outs.length ? outs : mine.flatMap(x => x.rest),
      said = roundOf(all, outs.length > 0);
    // One left out was not short, but the round was not all made either.
    const cut = mine.some(x => (outs.length ? x.cut.outs : x.cut.rest)),
      round = said.end === 'made' && cut ? 'just' : said.end;
    done.push({ date: end.date, max: end.max, end: round, none: said.none, sets: all, out: outs.length > 0, cut });
    open.clear();
    sets = [];
  };
  let before = '';
  for (const x of days) {
    if (before && daysBetween(before, x.date) > BACK_DAYS) {
      // Weeks away start the plan again: what was open is no round.
      open.clear();
      sets = [];
    } else if (over(x.date) || x.week < (open.get(x.day)?.week ?? 0)) close();
    sets.push(x);
    open.set(x.day, x);
    seen.set(x.day, x.date);
    before = x.date;
    if (over(x.date)) close();
  }
  if (over(T)) close();
  return { done, open };
}

/** Where the plan of a lift stands on day `T`: its next week and its max, from the workouts up to then. */
export function planNowIn(M: Model, ex: ExerciseLike, plan: Plan, T: string): PlanNow {
  M = liftModelIn(M, ex);
  const sp = plan.sp,
    of = sp?.weeks.length ?? 1,
    max = onMax(sp),
    day = planDayIn(M, ex.id, plan.day);
  const L = ruleLiftIn(M, ex, plan, null),
    unit = unitStepIn(M);
  const done: WeekDone[] = [];
  let found: { date: string; max: number; set: Done } | null = null,
    lately = '';
  for (const ss of sortedSessionsIn(M)) {
    if (ss.date > T) break;
    const parts = ss.ex.filter(y => y.exId === ex.id && !y.light);
    if (parts.length) lately = ss.date;
    const x = weekDoneIn(M, L, ss, parts);
    if (x && (max ? x.max != null : x.day === day)) done.push(x);
    const first = parts.filter(y => y.ln?.find).flatMap(y => y.sets.filter(isMain)),
      sets = first.map(s => ({ w: +s.w || 0, r: +s.r })),
      m = findMax(L, sets, unit),
      set = bestOf(L, sets);
    if (m != null && set) found = { date: ss.date, max: m, set };
  }
  // With a max, every day of the routine that has the lift at a percent is waited for; with none, the weeks are this day's alone.
  const on = new Map<string, number>([[day, of]]);
  if (max)
    for (const d of activeRoutineIn(M).days)
      for (const it of d.items) if (it.exId === ex.id && onMax(it.sp)) on.set(d.id, it.sp?.weeks.length ?? 1);
  const { done: rounds, open } = roundsOf(done, on, T);
  const typed = ex.pmaxOn ?? '',
    basis = lately > typed ? lately : typed,
    off = basis ? daysBetween(basis, T) : 0,
    away = off > BACK_DAYS;
  const k = open.get(day)?.week ?? 0,
    week = away ? 1 : Math.min(k + 1, of),
    begins = away || !open.size;
  if (!max) return { week, of, begins, max: null };
  // What was done since the max was typed; on the day itself, only what was done at it.
  const since = (date: string, m: number | null): boolean =>
    date > typed || (date === typed && (ex.pmax == null || same(m, ex.pmax)));
  const last = done.filter(x => since(x.date, x.max)).pop();
  const now = ((): MaxNow | null => {
    if (found && since(found.date, found.max) && !(last && last.date > found.date))
      return { w: found.max, why: { k: 'found', set: found.set }, offer: null };
    if (!last || last.max == null) return ex.pmax == null ? null : { w: ex.pmax, why: { k: 'typed' }, offer: null };
    const w = last.max;
    if (holdsIn(M, ex.id)) return { w, why: { k: 'held' }, offer: null };
    const at = rounds.slice(rounds.map(r => same(r.max, w) && since(r.date, r.max)).lastIndexOf(false) + 1),
      end = at[at.length - 1];
    if (open.size || !end) return { w, why: { k: 'open' }, offer: null };
    const next = maxNext(
      L,
      w,
      at.map(r => r.end),
      unit,
      { by: ex.pmaxBy ?? null, none: end.none }
    );
    const more =
        next.why === 'back' || !end.out
          ? null
          : offerMax(
              L,
              w,
              end.sets.map(s => ({ w: s.w, r: s.did })),
              unit
            ),
      short = end.sets.find(s => s.r < s.lo),
      by = { from: w, out: end.out, cut: end.cut };
    return {
      w: next.max,
      why:
        next.why !== 'again'
          ? { k: next.why, ...by }
          : end.end === 'just'
            ? { k: 'just', ...by }
            : { k: 'again', from: w, short: short ? { week: short.week, of, r: short.r, lo: short.lo } : null },
      offer: more != null && more > next.max + EPS_SAME ? more : null
    };
  })();
  return {
    ...{ week, of, begins },
    max:
      now && away && now.why.k !== 'held'
        ? { w: maxBack(L, now.w, unit), why: { k: 'away', from: now.w, days: off }, offer: null }
        : now
  };
}
