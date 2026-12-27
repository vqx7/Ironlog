/* How long a session takes: the time model for a day's
   plan, the same model for the sets a past session logged, and your pace,
   the median of how long your timed sessions took against that model. They
   call each other (a day's minutes scale by the pace, which reads past
   sessions' minutes), so they share one module. */

import type { Plan, Session } from './types';
import type { Model } from './model';
import { EXIn, activeRoutineIn, sortedSessionsIn } from './model';
import { lighterSets, PACE_DAYS, PACE_HI, PACE_LO, PACE_MIN, PACE_N, setSecs, setupSecs } from './formulas';
import { isCompound } from './library';
import { basePlanIn, weeksOf } from './routines';
import { addDays, MINUTE_S } from './util';
import { isMain } from './setkinds';

/** A planned exercise as the time model reads it: its sets, range, rest and superset link; `on`, the next line of the exercise above it, which needs no setting up again. */
type TimedItem = Pick<Plan, 'sets' | 'repMin' | 'repMax' | 'rest' | 'sp'> & {
  exId: string;
  ss?: string | null | undefined;
  on?: boolean | undefined;
};

/* half: a lighter or deload session, which runs half the sets (rounded up).
   raw: the model alone, without your pace (pace() compares with it). */
/** The minutes a day's plan takes by the time model, at your pace unless raw. */
export function dayMinutesIn(M: Model, day: { items: readonly TimedItem[] }, half?: boolean, raw?: boolean): number {
  if (!day.items.length) return 0;
  let s = 0,
    cN = 0;
  day.items.forEach((it, i) => {
    const ex = EXIn(M, it.exId);
    const nx = day.items[i + 1];
    const rest = it.ss && nx && nx.ss === it.ss ? 0 : +it.rest;
    // Weeks that differ take their average.
    const weeks = weeksOf(it);
    for (const p of weeks.flat()) {
      const n = half ? lighterSets(p.n) : p.n;
      s += (n * (setSecs(ex, { repMin: p.lo, repMax: p.hi }) + (rest && (p.rest ?? rest)))) / weeks.length;
    }
    if (it.on) return;
    s += setupSecs(ex, cN);
    if (isCompound(ex)) cN++;
  });
  const lastRest = +day.items[day.items.length - 1].rest || 0;
  return Math.round((Math.max(0, s - lastRest) * (raw ? 1 : paceIn(M))) / MINUTE_S);
}

/* Your own pace (V): how long your sessions take against the time model,
   so every estimate (Today, Plan, a session's minutes left, Short on time,
   Pick for me, the recap) follows what your sessions actually take. Each
   timed session in the last PACE_DAYS days is compared with the model for
   the sets it logged (its own rep ranges, the plan's rest), newest first, up
   to PACE_N of them; the median ratio is the pace, so one long or short day
   does not move it. A session at under a third or over three times its model
   is a clock left running or stopped early and is left out. Fewer than
   PACE_MIN usable sessions: the model as is (1). Conventions, not measured
   numbers: the model itself is one. A session with no minutes never counts;
   a past workout counts by the minutes typed for it. A drop set is read
   with the set before it: it is done straight after that set, with no rest of
   its own, so it adds no set and no rest (read as a full set and a full
   rest, an honest session of drops would be saved untimed). */
/** The minutes the time model gives for the sets a session logged, at its own ranges and the plan's rest. */
export function sessModelMinIn(M: Model, ss: Session): number {
  const R = M.s.routines.find(r => r.id === ss.routineId) || activeRoutineIn(M);
  // Superset links come from the day's plan, so partners rest once, as every
  // estimate counts them (without it a lifter who supersets
  // read about 30% faster than the model and every estimate came out short).
  const day = ss.dayId ? R.days.find(d => d.id === ss.dayId) : null;
  const link = (id: string): string | null => {
    const it = day && day.items.find(i => i.exId === id);
    return (it && it.ss) || null;
  };
  // plain: a goal set later must not change how long a past session is read to have taken.
  const items = ss.ex
    .map(b => {
      const p = basePlanIn(M, b.exId, R, ss.dayId, true);
      const rr = Array.isArray(b.rr) ? b.rr : [p.repMin, p.repMax];
      return {
        ...p,
        exId: b.exId,
        ss: link(b.exId),
        repMin: rr[0],
        repMax: rr[1],
        rest: +p.rest || 0,
        sets: b.sets.filter(isMain).length,
        sp: undefined,
        on: b.ln?.i != null
      };
    })
    .filter(it => it.sets > 0);
  return items.length ? dayMinutesIn(M, { items }, false, true) : 0;
}

/* Each timed session's minutes against its model, newest first, the ones the
   pace reads. A session with no time is skipped: Number reads an absent
   time as NaN or 0, neither 1 or more. */
export function paceRatiosIn(M: Model): number[] {
  const from = addDays(M.today(), -PACE_DAYS);
  const out: number[] = [];
  const sameDay: Record<string, number> = {};
  for (const x of M.s.sessions) sameDay[x.date] = (sameDay[x.date] || 0) + 1;
  for (const ss of sortedSessionsIn(M).slice().reverse()) {
    if (out.length >= PACE_N || ss.date < from) break;
    const dur = Number(ss.durMin);
    if (ss.demo || !(dur >= 1)) continue;
    const m = sessModelMinIn(M, ss);
    if (m < 1) continue;
    // Cardio done before or after lifting is timed with the session but is not
    // in the model; taken off when the day had one session.
    const cm =
      sameDay[ss.date] === 1
        ? M.s.cardio
            .filter(c => c.date === ss.date && (c.when === 'pre' || c.when === 'post'))
            .reduce((a, c) => a + (+c.min || 0), 0)
        : 0;
    const r = (dur - cm) / m;
    if (r >= PACE_LO && r <= PACE_HI) out.push(r);
  }
  return out;
}

/** Your pace: the median ratio of your timed sessions to the model, or 1 with too few; built once per change. */
export function paceIn(M: Model): number {
  if (M.c._pace != null) return M.c._pace;
  const r = paceRatiosIn(M).sort((a, b) => a - b);
  if (r.length < PACE_MIN) return (M.c._pace = 1);
  const k = r.length >> 1;
  return (M.c._pace = r.length % 2 ? r[k] : (r[k - 1] + r[k]) / 2);
}
