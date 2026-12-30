/* What is due, and what each day was: the one reading of the routine against the calendar. Where a rotation stands, which
   workout Today offers, what is planned on a date, and for any date what it was, is or will be (dayStatesIn). Today, the
   week bar, This Week, the calendar, Plan, Stats and Pick for Me all ask here, so none of them works a day out for
   itself. */

import type { Model, PlansBegun } from './model';
import { activeRoutineIn, freeModeIn, isRestWeekIn, restDayIn, weekFromIn, weekStartIn } from './model';
import type { Day, Routine, Session } from './types';
import { dateIndexIn, IDXIn } from './logindex';
import { skipsIn, spanOn, spansOf } from './breaks';
import { sessCmp } from './records';
import { dayParts, dayWorkout, daySets, keptWeekOf, nextTrainIdx, partOf, planOf, sessDayIdx } from './routines';
import { addDays, dayOfWeek, daysBetween, SUNDAY, WEEK_DAYS, weekPlace } from './util';
import { setsDoneIn } from './setkinds';

/* ---------- where a rotation stands ---------- */

/* Where the lifter is in the cycle. Next up is the first training day after
   the last one logged, so a missed day moves with them instead of being
   skipped. A rest day right after the last session counts as scheduled only
   while the calendar says they are inside it. asOf reads the cycle as it
   stood on a past date (sessions up to that day), which is what a past
   workout entered late was due to be. */
/** A routine's cycle: the day last logged and its date, the next day due, the days done this time round, and a rest day due today. */
export function cycleStateIn(
  M: Model,
  R: Routine,
  asOf?: string | null
): {
  last: number;
  lastDate: string | null;
  next: number;
  done: Set<number>;
  restToday: boolean;
  restIdx: number;
  skipped: boolean;
  skips: Set<number>;
  /** A workout of it is done on that date: the next one waits for the day after. */
  trained: boolean;
} {
  const n = R.days.length;
  const T = asOf || M.today();
  /* A workout skipped (breaks.ts) moves the cycle on as one done on its date does, at the moment it was skipped among
     the day's sessions, so the next one is ready the same day and a workout done or skipped after it moves the cycle on
     from there. */
  const mine: { s: { date: string; t?: number | null | undefined; id: string }; i: number; skip?: true }[] = [
    ...M.s.sessions
      .filter(x => x.routineId === R.id && (!asOf || x.date <= asOf))
      .map(x => ({ s: x, i: sessDayIdx(R, x) })),
    ...skipsIn(M.s.breaks, R.id, '', T).map(k => ({
      s: { date: k.on, t: k.t, id: k.day },
      i: R.days.findIndex(d => d.id === k.day),
      skip: true as const
    }))
  ]
    .filter(x => x.i >= 0)
    .sort((a, b) => sessCmp(a.s, b.s));
  const L = mine[mine.length - 1];
  if (!L)
    return {
      last: -1,
      lastDate: null,
      next: nextTrainIdx(R, -1),
      done: new Set(),
      restToday: false,
      restIdx: -1,
      skipped: false,
      skips: new Set(),
      trained: false
    };
  const next = nextTrainIdx(R, L.i);
  const done = new Set<number>();
  // The days of this round let go with Skip It rather than done, said as skipped.
  const skips = new Set<number>();
  if (next > L.i) {
    done.add(L.i);
    if (L.skip) skips.add(L.i);
    let prev = L.i;
    for (let k = mine.length - 2; k >= 0; k--) {
      const m = mine[k];
      if (!m) break;
      if (m.i < prev) {
        done.add(m.i);
        if (m.skip) skips.add(m.i);
        prev = m.i;
      } else break;
    }
  }
  let run = 0;
  for (let k = 1; k < n; k++) {
    const d = R.days[(L.i + k) % n];
    if (d && d.rest) run++;
    else break;
  }
  const since = daysBetween(L.s.date, T);
  const restToday = since >= 1 && since <= run;
  return {
    last: L.i,
    lastDate: L.s.date,
    next,
    done,
    restToday,
    restIdx: restToday ? (L.i + since) % n : -1,
    skipped: !!L.skip,
    skips,
    trained: mine.some(x => !x.skip && x.s.date === T)
  };
}

/* ---------- what is planned on a date ---------- */

/* The cycle day that falls on each date from today on. After a session the
   calendar walks the cycle one day per day, rest days included; a missed day
   waits (Today offers the next training day, whatever the date). A rest day
   taken (Take a Break, or a rest week an older build marked) holds the cycle where
   it is: its date has no day, and the day after it goes on where the cycle
   stood, as the lifter's next session will (329's look-ahead, V 2026-10-25:
   "do what is sensible"). A workout skipped today moves the cycle on today, so
   the next one is ready now. */
/** The cycle's day index on each of the next `days` dates (a cycle routine), none on a rest day, the cycle held through it. */
export function cycleProjectionIn(M: Model, R: Routine, days?: number): Record<string, number> {
  const n = R.days.length;
  const t = M.today();
  const cs = cycleStateIn(M, R);
  const out: Record<string, number> = {};
  let idx: number, start: string;
  if (cs.trained) {
    idx = (cs.last + 1) % n;
    start = addDays(t, 1);
  } else if (cs.restToday) {
    idx = cs.restIdx;
    start = t;
  } else {
    idx = cs.next;
    start = t;
  }
  for (let k = 0; k < (days || WEEK_DAYS); k++) {
    const d = addDays(start, k);
    if (restDayIn(M, d)) continue;
    out[d] = idx;
    idx = (idx + 1) % n;
  }
  return out;
}

/** A routine's day planned on a date: its index and the day. */
interface PlannedDay {
  di: number;
  day: Day;
}
/** Whether a workout was brought in from another app: a lift logged here keeps the reps it was asked, one from a file has none (importflow.ts), also with a lift added to that workout here since. */
const broughtIn = (s: Session): boolean => s.ex.some(b => !b.rr);
/** Where plans begin in this log: the date of the first workout on one, '' for none yet, and the first done here with one in use, and that plan. */
export function plansBegunIn(M: Model): PlansBegun {
  const I = IDXIn(M);
  if (I.plansBegun) return I.plansBegun;
  const inUse = new Map((M.s.weekPlans || []).map(p => [keptWeekOf(p.id, d => weekStartIn(M, d)), p.r])),
    out: PlansBegun = { from: '', here: null };
  for (const x of M.s.sessions) {
    const done = !broughtIn(x),
      r = (!x.free && x.routineId) || (done ? (inUse.get(weekStartIn(M, x.date)) ?? planOf(M.s).r) : '');
    if (!r) continue;
    if (!out.from || x.date < out.from) out.from = x.date;
    if (done && (!out.here || x.date < out.here.date)) out.here = { date: x.date, r };
  }
  return (I.plansBegun = out);
}
/* A plan owes nothing from before it was begun: one picked on a Wednesday starts with its first workout, and Monday was
   never missed. So the days of that week before it are plain days, and what they hold is today's to do, in the plan's
   order, not left over; to a lifter with years of workouts brought in as to one with none. */
/** The day routine `R` was begun: of its first workout, or of the first one done here, whatever it was, with it in use; '' for not yet. */
function begunOn(M: Model, R: Routine): string {
  const { here } = plansBegunIn(M),
    own = M.s.sessions.filter(s => s.routineId === R.id && !s.free).map(s => s.date);
  return [...own, ...(here?.r === R.id ? [here.date] : [])].sort()[0] ?? '';
}
/** Whether routine `R` was begun (above). */
export const planBegunIn = (M: Model, R: Routine): boolean => !!begunOn(M, R);
/** Whether this week's day `di` (Monday 0) was due by routine `R`, of fixed weekdays, when it came: today and on, or since the plan was begun. */
export const wasDueIn = (M: Model, R: Routine, di: number): boolean => {
  const cur = weekStartIn(M, M.today()),
    d = addDays(cur, (di - dayOfWeek(cur) + WEEK_DAYS) % WEEK_DAYS),
    on = begunOn(M, R);
  return d >= M.today() || (!!on && d >= on);
};

/* What is planned on each date of this week: {di, day}, or nothing for a
   past day of a cycle. */
/** This week's planned day on each of its dates. */
export function weekPlanIn(M: Model, R: Routine): Record<string, PlannedDay> {
  const cur = weekStartIn(M, M.today());
  const out: Record<string, PlannedDay> = {};
  if (R.schedule === 'weekly') {
    for (let i = 0; i < WEEK_DAYS; i++) {
      // A fixed-weekday routine's day is the date's weekday, wherever the lifter's week starts.
      const d = addDays(cur, i),
        di = dayOfWeek(d),
        day = R.days[di];
      // A rest day plans nothing, as a rest week does.
      if (day && !restDayIn(M, d)) out[d] = { di, day };
    }
    return out;
  }
  // A week from tomorrow at the latest, where the projection starts after a session today.
  const pj = cycleProjectionIn(M, R, WEEK_DAYS + 1);
  for (let i = 0; i < WEEK_DAYS; i++) {
    const d = addDays(cur, i);
    const di = pj[d];
    const day = di == null ? undefined : R.days[di];
    if (di != null && day) out[d] = { di, day };
  }
  return out;
}

/* A fixed-weekday routine's week, slot by slot (V's rulings of 2026-11-02): each weekday's
   workouts in order (a day's first, then its second), each with the date it was done on this week, or null. A
   session fills the slot of the day and workout it was started from, whatever date it was done on, so Monday's
   Push done on Tuesday fills Monday's slot; one session fills one slot, the earliest first. A rest week plans
   none (weekPlan), and a cycle has no slots (it walks on instead, cycleState). */
/** One planned workout of this week on a fixed-weekday routine, and when it was done. */
interface WeekSlot {
  di: number;
  part: 1 | 2;
  day: Day;
  doneOn: string | null;
}
/** This week's slots on a fixed-weekday routine (above), up to today: none on a cycle or in a rest week. */
export function weekSlotsIn(M: Model, R: Routine): WeekSlot[] {
  if (R.schedule !== 'weekly') return [];
  const cur = weekStartIn(M, M.today());
  const plan = weekPlanIn(M, R);
  // A workout skipped is not owed this week: it has no slot, so it is neither offered nor missed.
  const sk = weekSkippedIn(M, R);
  const out: WeekSlot[] = [];
  for (let i = 0; i < WEEK_DAYS; i++) {
    const p = plan[addDays(cur, i)];
    if (!p) continue;
    for (const part of dayParts(p.day))
      if (!sk.has(`${p.di}:${part}`)) out.push({ di: p.di, part, day: dayWorkout(p.day, part), doneOn: null });
  }
  const end = addDays(cur, WEEK_DAYS - 1);
  const mine = M.s.sessions
    .filter(s => s.routineId === R.id && !s.free && s.date >= cur && s.date <= end)
    .slice()
    .sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : (a.t || 0) - (b.t || 0)));
  for (const s of mine) {
    const di = sessDayIdx(R, s),
      part = partOf(s);
    const slot = out.find(x => x.di === di && x.part === part && !x.doneOn);
    if (slot) slot.doneOn = s.date;
  }
  return out;
}

/** This week's workouts skipped on a fixed-weekday routine, each as its day and workout ("2:1"); none on a cycle. */
export function weekSkippedIn(M: Model, R: Routine): Set<string> {
  const out = new Set<string>();
  if (R.schedule !== 'weekly') return out;
  const cur = weekStartIn(M, M.today());
  for (const k of skipsIn(M.s.breaks, R.id, cur, addDays(cur, SUNDAY))) {
    const di = R.days.findIndex(d => d.id === k.day);
    if (di >= 0) out.add(`${di}:${k.part || 1}`);
  }
  return out;
}

/* A fixed-weekday routine adapts (V, 2026-11-02) to a slipped day. A workout done on another day fills
   its own slot (weekSlots), so its day stops reading missed, and Today offers the earliest workout this week still
   to do, else today's; once today's is done, today or earlier, the next one this week ("show what is up next if
   something was completed already"). A rest day with nothing behind keeps its card. Today's own workout is a tap
   away on the note (and in the week bar), for a lifter who would rather move on. */
/** The week's workout Today offers on a fixed-weekday routine, and why; null for the card as before. */
function weekOfferIn(
  M: Model,
  R: Routine,
  wd: number
): { di: number; part: 1 | 2; kind: 'behind' | 'today' | 'ahead' } | null {
  const slots = weekSlotsIn(M, R);
  const todo = slots.filter(x => !x.doneOn);
  // Earlier and later in the lifter's week, which can start on any day.
  const from = weekFromIn(M),
    at = (di: number): number => weekPlace(di, from);
  const behind = todo.find(x => at(x.di) < at(wd));
  if (behind) return { di: behind.di, part: behind.part, kind: 'behind' };
  const mine = todo.find(x => x.di === wd);
  if (mine) return { di: wd, part: mine.part, kind: 'today' };
  // A rest day with nothing behind keeps its card; today's workout skipped moves on as one done would.
  const skippedToday = [...weekSkippedIn(M, R)].some(k => k.startsWith(`${wd}:`));
  if (!slots.some(x => x.di === wd) && !skippedToday) return null;
  const next = todo.find(x => at(x.di) > at(wd));
  return next ? { di: next.di, part: next.part, kind: 'ahead' } : null;
}
/* The workout Today offers with none picked, one rule for every screen that names it: the card, the line under Today
   that says a hidden Workout preview has something to show, and Stats' Next session. On a fixed-weekday routine the
   week's workout due (weekOffer: one still to do, else today's, else the next), outside a rest week; else today's
   weekday; on a cycle, its next day. */
/** The day Today offers with none picked (above), the workout of it, and why when it is the week's due one. */
export function offeredDayIn(M: Model, R: Routine): { di: number; part: 1 | 2; offer: ReturnType<typeof weekOfferIn> } {
  const wd = dayOfWeek(M.today());
  if (R.schedule !== 'weekly') return { di: R.days.length ? cycleStateIn(M, R).next : 0, part: 1, offer: null };
  const offer = isRestWeekIn(M, weekStartIn(M, M.today())) ? null : weekOfferIn(M, R, wd);
  return { di: offer ? offer.di : wd, part: offer ? offer.part : 1, offer };
}

/* Looking ahead (329, V 2026-10-20: "future days, and the coming weeks and
   months, show the planned workout, and a tap opens it"): what the routine
   in use plans on each date after today up to a date, by weekday on a weekly
   routine, and on a cycle by walking it from today as the week bar does
   (cycleProjection: every day in turn, rest days included, as if each were
   done). A rest day taken ahead plans nothing, and a cycle waits through
   it. */
/** The routine in use's planned day on each date from tomorrow to `to`, rest days taken left out. */
export function planAheadIn(M: Model, to: string): Record<string, PlannedDay> {
  const R = activeRoutineIn(M);
  const t = M.today();
  const out: Record<string, PlannedDay> = {};
  const n = to > t ? daysBetween(t, to) : 0;
  if (!n || !R.days.length) return out;
  const pj = R.schedule === 'weekly' ? null : cycleProjectionIn(M, R, n + 2);
  for (let k = 1; k <= n; k++) {
    const d = addDays(t, k);
    if (restDayIn(M, d)) continue;
    const di = pj ? pj[d] : dayOfWeek(d);
    const day = di == null ? undefined : R.days[di];
    if (di != null && day) out[d] = { di, day };
  }
  return out;
}

/* ---------- what a day was, is or will be ---------- */

/* Every screen with days on it says one thing about a day: the week bar, This Week and the calendar each worked it out,
   and one missed Monday read "missed", "Nothing logged" and nothing at all. So a day has one state, made here, and one
   set of words (display.ts daySaid).
   A fixed-weekday routine is read by its workouts (weekSlotsIn), each one done, let go, or still to do. One still to do
   from an earlier day is what Today offers (offeredDayIn), and the week shows where it and the ones behind it will fall
   (dueThisWeek). A rotation walks on by itself (cycleProjectionIn). A week gone by says only what was logged: the plan it had is not kept day by day. */

/** A workout planned on a day and what became of it: done (on `on`, this day or another), let go, offered today, still to do, or to come on this day. */
interface DayPart {
  di: number;
  part: 1 | 2;
  name: string;
  is: 'done' | 'skipped' | 'today' | 'waits' | 'ahead';
  /** The date it was done on. */
  on?: string;
}
/** What a date was, is or will be: what was done on it, what its plan became, and what is due on it. */
export interface DayState {
  d: string;
  /** Before today, today, or after it. */
  at: 'past' | 'today' | 'ahead';
  /** Its workouts logged, in the order done. */
  done: readonly Session[];
  /** Its cardio and mobility, in minutes; 0 for none. */
  cardio: number;
  /** The workout in progress is on it. */
  live: boolean;
  /** A rest day: one taken (Take a Break), or the plan's own; false for a day to train, and for a day nothing is known of. */
  rest: 'taken' | 'plan' | false;
  /** Its own workouts on a fixed-weekday routine, this week, and what became of each. */
  own: readonly DayPart[];
  /** What is due on it, today or ahead: its own workout, or one that moved on to it. */
  due: readonly DayPart[];
}

/* Where the week's workouts still to do will fall. Today takes the one Today offers. The days after it that the plan
   trains on take the earliest left, each as many as the plan gives it, so a workout that moves on lands on a training day
   and a rest day stays one; what is left when those run out goes on the free days after the last of them. None is moved
   to a day before its own. In a week with no day left for it, a workout of today or of a day to come stays on its own
   day, beside the one that moved there: the lifter picks. Today's own stays only until a workout is done today. */
/** The workouts of a fixed-weekday routine still to do this week, on the days they will fall (above); `first`, one the lifter put first today. */
function dueThisWeek(M: Model, R: Routine, first?: { di: number; part: 1 | 2 } | null): Record<string, DayPart[]> {
  const t = M.today(),
    from = weekFromIn(M),
    cur = weekStartIn(M, t);
  const plan = weekPlanIn(M, R);
  let left = weekSlotsIn(M, R).filter(x => !x.doneOn);
  const out: Record<string, DayPart[]> = {};
  const room = (d: string): number => (plan[d] ? dayParts(plan[d].day).length : 0);
  const owed = (d: string): WeekSlot[] => left.filter(x => weekPlace(x.di, from) <= weekPlace(dayOfWeek(d), from));
  const give = (d: string, got: readonly WeekSlot[]): void => {
    left = left.filter(x => !got.includes(x));
    const is = d === t ? 'today' : 'ahead';
    if (got.length)
      out[d] = [...(out[d] ?? []), ...got.map(x => ({ di: x.di, part: x.part, name: x.day.name, is }) as const)];
  };
  if (!restDayIn(M, t)) {
    const put = first && left.find(x => x.di === first.di && x.part === first.part);
    const n = Math.max(1, room(t)) - (dateIndexIn(M).byDate[t] || []).length;
    give(t, [...(put ? [put] : []), ...owed(t).filter(x => x !== put)].slice(0, Math.max(0, n)));
  }
  const days = Array.from({ length: WEEK_DAYS }, (_, i) => addDays(cur, i)).filter(d => d > t && !restDayIn(M, d));
  const train = days.filter(room),
    last = train[train.length - 1] || t;
  for (const d of train) give(d, owed(d).slice(0, room(d)));
  for (const d of days) if (d > last) give(d, owed(d).slice(0, 1));
  const own = dateIndexIn(M).byDate[t]?.length || restDayIn(M, t) ? train : [t, ...train],
    on = (d: string): WeekSlot[] => left.filter(x => x.di === dayOfWeek(d));
  for (const d of own) give(d, on(d));
  return out;
}

/** What each date from `from` to `to` was, is or will be (above); `first`, a workout the lifter has put first today. */
export function dayStatesIn(
  M: Model,
  from: string,
  to: string,
  first?: { di: number; part: 1 | 2 } | null
): DayState[] {
  const R = activeRoutineIn(M),
    t = M.today(),
    cur = weekStartIn(M, t),
    end = addDays(cur, WEEK_DAYS - 1),
    weekly = R.schedule === 'weekly';
  const by = dateIndexIn(M).byDate,
    ahead = planAheadIn(M, to),
    slots = weekly ? weekSlotsIn(M, R) : [],
    skips = weekSkippedIn(M, R),
    due = weekly ? dueThisWeek(M, R, first) : {},
    cs = weekly || !R.days.length ? null : cycleStateIn(M, R),
    dr = M.s.draft;
  const nowDue = due[t] || [];
  const cardio: Record<string, number> = {};
  for (const c of M.s.cardio) cardio[c.date] = (cardio[c.date] || 0) + c.min;
  const out: DayState[] = [];
  for (let d = from; d <= to; d = addDays(d, 1)) {
    const di = dayOfWeek(d),
      here = weekly && d >= cur && d <= end,
      day = here ? R.days[di] : undefined,
      taken = restDayIn(M, d),
      done = by[d] || [];
    const own: DayPart[] = [];
    // Before the plan's first workout, an earlier day of the week was never owed (wasDueIn).
    if (day && !taken && wasDueIn(M, R, di))
      for (const part of dayParts(day)) {
        const name = dayWorkout(day, part).name,
          slot = slots.find(x => x.di === di && x.part === part);
        if (skips.has(`${di}:${part}`)) own.push({ di, part, name, is: 'skipped' });
        else if (slot?.doneOn) own.push({ di, part, name, is: 'done', on: slot.doneOn });
        else if (nowDue.some(x => x.di === di && x.part === part)) own.push({ di, part, name, is: 'today' });
        else own.push({ di, part, name, is: d < t ? 'waits' : 'ahead' });
      }
    const p = ahead[d];
    let next: DayPart[] = [];
    if (here) next = due[d] || [];
    else if (d === t && cs && !cs.restToday && !cs.trained && !taken) {
      const x = R.days[cs.next];
      if (x) next = [{ di: cs.next, part: 1, name: x.name, is: 'today' }];
    } else if (p && !p.day.rest && p.day.items.length)
      next = dayParts(p.day).map(part => ({ di: p.di, part, name: dayWorkout(p.day, part).name, is: 'ahead' }));
    const off = here ? !!day && (day.rest || !day.items.length) : d === t ? !!cs?.restToday : !!p && p.day.rest;
    out.push({
      d,
      at: d < t ? 'past' : d === t ? 'today' : 'ahead',
      done,
      cardio: cardio[d] || 0,
      live: !!dr && !dr.editingId && dr.date === d,
      rest: taken ? 'taken' : off && !next.length ? 'plan' : false,
      own,
      due: next
    });
  }
  return out;
}

/** The routine's day due on a past date (its weekday, or the rotation as it stood then), or -1 when that is a rest day or an empty one. */
export function dueThenIn(M: Model, R: Routine, date: string): number {
  const di = R.schedule === 'weekly' ? dayOfWeek(date) : cycleStateIn(M, R, date).next,
    d = R.days[di];
  return d && !d.rest && d.items.length ? di : -1;
}

/* ---------- what Today's card is about ---------- */

/** The next workout due after today: its date, its day of the routine and which of that day's workouts. */
interface NextDue {
  d: string;
  di: number;
  part: 1 | 2;
  day: Day;
}
/** How far ahead the next workout is looked for, from tomorrow or the end of a rest: a routine with none in two weeks plans nothing. */
const NEXT_DAYS = 2 * WEEK_DAYS;
/** A day's workout as Start would begin it: on fixed weekdays the one asked for, on a cycle the whole day. */
const workoutOf = (R: Routine, di: number, part: 1 | 2): Day | undefined => {
  const d = R.days[di];
  return d && R.schedule === 'weekly' ? dayWorkout(d, part) : d;
};
/** The next workout due after today, a rest the lifter took passed over, or null when the routine plans none. */
function nextDueIn(M: Model): NextDue | null {
  const R = activeRoutineIn(M),
    t = M.today(),
    rest = spanOn(spansOf(M.s.breaks), t),
    from = addDays(rest?.k === 'rest' ? rest.to : t, 1);
  for (const x of dayStatesIn(M, from, addDays(from, NEXT_DAYS))) {
    const due = x.due[0],
      day = due && workoutOf(R, due.di, due.part);
    if (day) return { d: x.d, di: due.di, part: due.part, day };
  }
  return null;
}

/** The next workout due, today's too, with lift `exId` in it: its date and its day of the routine; one no day of the next weeks trains, by the first day that plans it, with no date. Null where the routine doesn't plan the lift, and for one who follows none (freeModeIn). */
export function nextWithIn(M: Model, exId: string): { d: string | null; day: Day } | null {
  if (freeModeIn(M)) return null;
  const R = activeRoutineIn(M),
    t = M.today(),
    has = (day: Day): boolean => day.items.some(it => it.exId === exId);
  if (!R.days.some(has)) return null;
  for (const x of dayStatesIn(M, t, addDays(t, NEXT_DAYS)))
    for (const p of x.due) {
      const day = workoutOf(R, p.di, p.part);
      if (day && has(day)) return { d: x.d, day };
    }
  const day = R.days.find(has);
  return day ? { d: null, day } : null;
}

/** The day a lifter put on Today's card, from Change: its day of the routine and which of its workouts. */
export interface Picked {
  di: number;
  part?: 1 | 2 | null | undefined;
}
/** What Today's card is about. */
export interface Card {
  /** A workout to start; a day picked with none; today's workout done; today's let go; the plan's rest day; a rest the lifter took; and, for one who follows no plan, a blank workout. */
  k: 'ready' | 'empty' | 'done' | 'skipped' | 'rest' | 'resting' | 'free';
  di: number;
  part: 1 | 2;
  /** The workout on the card, or the day today is. */
  day: Day;
  /** The day of the week a workout still to do was planned on, earlier this week. */
  from: number | null;
  /** The workouts done today. */
  done: readonly Session[];
  /** What comes after today, where the card has nothing to start. */
  next: NextDue | null;
}
/** What Today's card is about: the day `picked`, else what is due today, else what today was (due.ts dayStatesIn); `free`, for a lifter who follows no plan. */
export function cardIn(M: Model, picked: Picked | null, free: boolean): Card {
  const R = activeRoutineIn(M),
    t = M.today(),
    weekly = R.schedule === 'weekly',
    wd = dayOfWeek(t),
    [now] = dayStatesIn(M, t, t);
  const none: Day = { id: '', name: '', rest: true, items: [] };
  const card = (k: Card['k'], di: number, part: 1 | 2 = 1, more: Partial<Card> = {}): Card => ({
    k,
    di,
    part,
    day: workoutOf(R, di, part) ?? none,
    from: null,
    done: now.done,
    next: null,
    ...more
  });
  /** Whether a day holds a workout to start. */
  const train = (d: Day | undefined): boolean => !!d && !d.rest && d.items.length > 0;
  if (picked && R.days[picked.di]) {
    const { di } = picked,
      parts = weekly ? dayParts(R.days[di]) : [];
    // The workout asked for, else the day's first not done this week.
    const part =
      parts.find(p => p === picked.part) ??
      weekSlotsIn(M, R).find(x => x.di === di && !x.doneOn)?.part ??
      parts[0] ??
      1;
    return card(train(workoutOf(R, di, part)) ? 'ready' : 'empty', di, part);
  }
  const at = weekly ? wd : cycleStateIn(M, R).next,
    next = (): Card['next'] => (free ? null : nextDueIn(M));
  if (now.rest === 'taken') return card('resting', at, 1, { next: next() });
  if (free) return card(now.done.length ? 'done' : 'free', at);
  const due = now.due[0];
  if (due) {
    const late = weekly && due.di !== wd && wasDueIn(M, R, due.di);
    return card(train(workoutOf(R, due.di, due.part)) ? 'ready' : 'empty', due.di, due.part, {
      from: late ? due.di : null
    });
  }
  if (now.done.length) return card('done', at, 1, { next: next() });
  // Today's own workout done earlier in the week.
  const early = now.own.find(x => x.is === 'done');
  if (early)
    return card('done', early.di, early.part, {
      done: (dateIndexIn(M).byDate[early.on ?? ''] || []).filter(
        s => s.routineId === R.id && sessDayIdx(R, s) === early.di && partOf(s) === early.part
      ),
      next: next()
    });
  const gone = now.own.find(x => x.is === 'skipped');
  if (gone) return card('skipped', gone.di, gone.part, { next: next() });
  // Nothing due, done or let go: the plan rests today.
  return card('rest', at, 1, { next: next() });
}

/* ---------- what has been left alone ---------- */

/** A gap in the log worth asking about, in days. */
const GAP_DAYS = 2 * WEEK_DAYS;
/** The days since anything was logged and the last date it was, where that is GAP_DAYS or more with no break set in them and no workout open; else null. */
export function gapIn(M: Model): { last: string; days: number } | null {
  const last = [...M.s.sessions, ...M.s.cardio].reduce((d, x) => (x.date > d ? x.date : d), ''),
    t = M.today();
  if (!last || M.s.draft) return null;
  const days = daysBetween(last, t);
  return days >= GAP_DAYS && !spansOf(M.s.breaks).some(b => b.to > last && b.from <= t) ? { last, days } : null;
}

/** When a workout of the split is named as left alone: this many days since it was last done whole, a whole one having at least this share of its sets. Conventions; no study sets either. */
const LAPSE = { days: 3 * WEEK_DAYS, whole: 2 / 3 } as const;
/** The workout of a fixed-weekday routine longest without being done whole, LAPSE.days or more of training days in a row without a rest taken, and when it last was; null for none. A rotation holds a missed workout until it is done, so it needs no word. */
export function lapsedIn(M: Model): { di: number; part: 1 | 2; name: string; last: string; days: number } | null {
  const R = activeRoutineIn(M),
    t = M.today();
  if (R.schedule !== 'weekly') return null;
  const rests = spansOf(M.s.breaks).filter(b => b.k === 'rest');
  /** The days from `d` to today less those the lifter rested. */
  const since = (d: string): number =>
    daysBetween(d, t) -
    rests.reduce((n, b) => {
      const from = b.from > d ? b.from : addDays(d, 1),
        to = b.to < t ? b.to : t;
      return n + Math.max(0, daysBetween(from, to) + 1);
    }, 0);
  return (
    R.days
      .flatMap((d, di) =>
        d.rest || !d.items.length
          ? []
          : dayParts(d).flatMap(part => {
              const day = dayWorkout(d, part),
                whole = daySets(day) * LAPSE.whole;
              const last = M.s.sessions
                .filter(
                  s => s.routineId === R.id && sessDayIdx(R, s) === di && partOf(s) === part && setsDoneIn(s) >= whole
                )
                .reduce((a, s) => (s.date > a ? s.date : a), '');
              return last && since(last) >= LAPSE.days
                ? [{ di, part, name: day.name, last, days: daysBetween(last, t) }]
                : [];
            })
      )
      .sort((a, b) => b.days - a.days)[0] ?? null
  );
}
