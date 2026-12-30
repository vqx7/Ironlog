/* The week as the screens count it: the weekly averages every flag, the coach and Muscles read, each
   muscle's status against its target and the region balance, the
   routine a past week was trained on and what it asked for, what kind of week each was (weekReadIn, the one
   place that decides it), the streak and why it stands at 0, the
   newest lighter session, and this week's numbers on Today. */

import type { MuscleKey, PlanItem, Routine, Session, WeekPlan } from './types';
import type { Exposure, Model, WeekRead } from './model';
import {
  activeRoutineIn,
  deloadDayIn,
  isRestWeekIn,
  pushesIn,
  restDayIn,
  restDaysOfWeekIn,
  sortedSessionsIn,
  spansIn,
  weekStartIn
} from './model';
import { skipsIn } from './breaks';
import { plansBegunIn } from './due';
import { addDays, andList, dayOfWeek, daysBetween, EPS, WEEK_DAYS, SUNDAY, PERCENT } from './util';
import { BACK_DAYS, DELOAD_GAP_DAYS, LIGHTER_SET_SHARE } from './formulas';
import { sessCmp } from './records';
import { firstDate } from './charts';
import { fmtDateFrom, workoutName } from './format';
import { IDXIn, dateIndexIn, weekSessionsIn } from './logindex';
import { MK, REGIONS } from './library';
import { BLOCK_WEEKS_DEFAULT } from './layout';
import { isOver, isShort, measureIn, planNowIn, targetOnIn, targetNowIn } from './targets';
import type { MuscleSets, Target } from './targets';
import {
  DAYS,
  dayCreditIn,
  dayParts,
  dayWorkout,
  keptWeekOf,
  lighterItem,
  nextTrainIdx,
  planCreditIn,
  planSets,
  planSetsPerWeekIn,
  planOf,
  plannedPerWeek,
  plannedSetsIn,
  sessDayIdx,
  partOf,
  workoutsAWeek
} from './routines';

/** What an average says about itself, kept beside the muscles' numbers and left
    out when they are listed: the full weeks it averages, the weeks missed,
    the weeks asked for, how far back it reached, the lighter and rest weeks
    left out, whether the log's first week cut it short, the share of the
    sets whose RIR was logged, per muscle, the muscles on plan though
    short of their target (cycleMixIn), what its weeks asked of each muscle
    (weeksAskIn), and the workouts a week it averages and those its weeks
    asked, null with a Freestyle week among them. */
interface AvgMeta {
  _sess: number;
  _need: number | null;
  _ask: MuscleSets;
  _weeks: number;
  _missed: number;
  _n: number;
  _span: number;
  _light: number;
  _rest: number;
  /** Weeks with a rest day or a workout skipped, left out. */
  _brk: number;
  _ff: boolean;
  _back: boolean;
  _conf: Record<string, number>;
  /** Every working set done, however easy it was rated. */
  _done: Record<string, number>;
  /** What the plan held in those weeks, as it was then. */
  _held: Record<string, number>;
  _mix: Record<string, boolean>;
}

/** A weekly average: sets a week per muscle, with what it says about itself (AvgMeta). */
export type WeeklyAvg = Record<string, number> & AvgMeta;

/* Where the weeks are counted from: the log's first session, or the first
   after its last break of more than BACK_DAYS with nothing logged (else a
   lifter who brought old bests in from June, as Today invites, reads "You
   trained in 2 of the last 4 weeks" and 50% adherence in the third week of
   using the app, the weeks between counted as missed). A lift back
   after such a break starts lighter, with reps in reserve (BACK_DAYS), so the
   first week back is the week loads are found again, as a first week is. */
/** The first session the weekly counts start from: the log's first, or the first after its last break of more than 4 weeks. */
export function logStartIn(M: Model): string | null {
  let start: string | null = null,
    prev: string | null = null;
  // The index's dates are in order: it is built from the sessions sorted.
  for (const d of Object.keys(dateIndexIn(M).byDate)) {
    if (!prev || daysBetween(prev, d) > BACK_DAYS) start = d;
    prev = d;
  }
  return start;
}

/** Whether the weeks are counted from after a break, with sessions logged before it (logStartIn). */
export function logBackIn(M: Model): boolean {
  const s = logStartIn(M);
  return !!s && s !== firstDate(M.s.sessions);
}

/* The first week adherence counts: the week the log started in counts only
   if it started on that week's first day: someone who began on a
   Saturday with one session would read as "19 flagged" and a "1-week
   average" the following Monday. The weekly averages start a week later
   (avgFirstWeekIn). The log starts after a break of more than 4 weeks
   (logStartIn). */
export function firstFullWeekIn(M: Model): string | null {
  const f = logStartIn(M);
  if (!f) return null;
  const w = weekStartIn(M, f),
    first = f > w ? addDays(w, WEEK_DAYS) : w,
    held = heldNowIn(M);
  return held > first ? held : first;
}

/* The weekly averages leave out the week the log starts in, however it
   started: it is the week loads are found, when sets end well short of
   failure while the weight is felt out, so a lifter doing every planned set
   from then on would read below target, and be told to add sets, for the
   month it stayed in the average. */
/** Why the first week is left out of the averages, in the Guide's words. */
export const FIRST_WEEK_REASON = 'the week you find your weights, so most sets end early';

/** The same, as the coach, the radar's tip and Volume say it. */
const FIRST_WEEK_WHY = `Your first week isn't in the averages. It's ${FIRST_WEEK_REASON}.`;

/** The same for a first week back after a break of more than 4 weeks (logStartIn). */
const BACK_WEEK_WHY = `Your first week back after more than ${BACK_DAYS / WEEK_DAYS} weeks off isn't in the averages. Like a first week, it's ${FIRST_WEEK_REASON}.`;

/** The first week the weekly averages count, or null with nothing logged. */
export function avgFirstWeekIn(M: Model): string | null {
  const f = logStartIn(M);
  return f ? addDays(weekStartIn(M, f), WEEK_DAYS) : null;
}

/** This many weeks in a row with nothing trained, none marked as rest, are a break once training starts again; one alone is a week missed (a convention). */
const BREAK_WEEKS = 2;
/* After a break the weeks are judged from the return. A lifter back two full weeks after three off has trained in both
   the weeks there are to judge: counted as 2 of 4, the shorter break read worse than one of five weeks, after which
   the counts start over (logStartIn). Until the return, weeks with nothing trained are weeks missed. */
/** The first week judged since the last break of BREAK_WEEKS or more, among the weeks from `from` on; `from` with none. */
function judgedFromIn(M: Model, from: string): string {
  let back: string | null = null,
    empty = 0;
  for (let w = weekStartIn(M, M.today()); w >= from; w = addDays(w, -WEEK_DAYS)) {
    if (weekKindIn(M, w) === 'empty') {
      empty++;
      if (back && empty >= BREAK_WEEKS) return back;
    } else {
      empty = 0;
      if (weekSessionsIn(M, w)) back = w;
    }
  }
  return from;
}

/* The weeks an average covers, in words: "your last 4 full weeks", or
   "the 1 week you trained of the last 4" when weeks were missed. */
/* Says the span the weeks really came from, and a lighter week left out
   (not "3 full weeks logged so far" for a deload and a missed week inside
   the window of a 9-week log). */
/* An average cut short by the log's first week, left out while loads are
   found (avgFirstWeekIn), says so, as the radar's label does (not "the 1
   week with training in the last 4" in a log's third week). */
export function avgWeeksTxt(
  avg: Pick<AvgMeta, '_weeks' | '_missed' | '_light' | '_rest' | '_span' | '_n' | '_ff' | '_back'> & { _brk?: number }
): string {
  const w = avg._weeks,
    m = avg._missed || 0,
    l = avg._light || 0,
    r = avg._rest || 0,
    b = avg._brk || 0;
  if (!m && !l && !r && !b)
    return avg._ff && w < avg._n
      ? `the ${w} full week${w === 1 ? '' : 's'} after your first week${avg._back ? ' back' : ''}`
      : `your last ${w} full week${w === 1 ? '' : 's'}`;
  const out = leftOutTxt(l, r, b);
  return `the ${w} week${w === 1 ? '' : 's'} you trained of the last ${avg._span || Math.min(avg._n || AVG_WEEKS, w + m)}${out ? `, ${out}` : ''}`;
}

/** The weeks an average or a block leaves out, in words ("a lighter week and 2 rest weeks left out"), or '' with none. */
export function leftOutTxt(light: number, rest: number, brk: number): string {
  const out = [
    light ? (light === 1 ? 'a deload week' : `${light} deload weeks`) : '',
    rest ? (rest === 1 ? 'a rest week' : `${rest} rest weeks`) : '',
    brk ? (brk === 1 ? 'a week with a break' : `${brk} weeks with a break`) : ''
  ].filter(Boolean);
  return out.length ? `${andList(out)} left out` : '';
}

/* Why there is no weekly average yet, said one way by the coach, Stats'
   summary, Volume's Recent average and a muscle's headline (from the
   review: Stats said to finish a full week beside the coach's after your
   second week, and Recent average said no sessions in the previous 4 full
   weeks of a log in its second week). Back: something logged before,
   nothing in the last 4 weeks. Second: the log's first week, or the week
   after it until it ends, since the averages leave the first week out
   (avgFirstWeekIn). Otherwise a full week of training brings one. Read
   only where there is no average. */
/** What brings a weekly average where there is none yet, with a lead sentence for a lifter back from a break, and why the first week waits. */
export function avgWaitIn(M: Model): {
  kind: 'back' | 'second' | 'full';
  lead: string;
  after: string;
  why: string;
} {
  const ago = addDays(weekStartIn(M, M.today()), -WEEK_DAYS * AVG_WEEKS);
  const af = avgFirstWeekIn(M);
  if (M.s.sessions.some(x => x.date < ago) && !M.s.sessions.some(x => x.date >= ago))
    return {
      kind: 'back',
      lead: `Nothing logged in the last ${AVG_WEEKS} weeks. `,
      after: 'a full week of training',
      why: ''
    };
  // Back after a break, the week the averages wait for is the second week back (logStartIn).
  if (!af || weekStartIn(M, M.today()) <= af)
    return logBackIn(M)
      ? { kind: 'second', lead: '', after: 'your second week back', why: BACK_WEEK_WHY }
      : { kind: 'second', lead: '', after: 'your second week', why: FIRST_WEEK_WHY };
  return { kind: 'full', lead: '', after: 'a full week of training', why: '' };
}

/** The weeks the average every flag, the coach and Muscles read covers. */
export const AVG_WEEKS = 4;

/* The AVG_WEEKS-week average every flag, the coach and Muscles read. The
   radar on Stats can choose 2 or 8 weeks instead (avgWeeks); nothing
   else does, so a flag never changes with that choice. */
export function actualAvg4In(M: Model, lightToo?: boolean): WeeklyAvg | null {
  return avgWeeksIn(M, AVG_WEEKS, lightToo);
}

/** The weekly average of hard sets per muscle over the last n full weeks (below), or null with none trained. */
export function avgWeeksIn(M: Model, n: number, lightToo?: boolean): WeeklyAvg | null {
  const I = IDXIn(M);
  const cur = weekStartIn(M, M.today());
  let weeks = 0;
  const tot: Record<string, number> = {},
    con: Record<string, number> = {},
    all: Record<string, number> = {};
  const ff = avgFirstWeekIn(M),
    begins = heldNowIn(M);
  const back = judgedFromIn(M, addDays(cur, -WEEK_DAYS * 2 * n));
  /* The last n weeks, but a lighter week among them is skipped and the
     week before them takes its place, up to twice as far back: a
     deload halves the sets on purpose, and averaging it in read as below
     target for a month after every deload. Weeks with no training are
     skipped without a replacement, so the average is per week trained; they
     are counted in _missed and said wherever the average is, so one
     week trained out of four never reads as on track without saying so. */
  let extra = 0,
    missed = 0,
    span = 0,
    ffHit = false,
    rest = 0,
    brk = 0,
    light = 0;
  const used: string[] = [];
  for (let k = 1; k <= Math.min(2 * n, n + extra); k++) {
    const wk = addDays(cur, -WEEK_DAYS * k);
    if (ff && wk < ff) {
      ffHit = true;
      continue;
    }
    // Weeks before the plan in use was held to are averaged too while it has none of its own yet, against no target.
    if (wk < back || (wk < begins && used.some(w => w >= begins))) break;
    span = k;
    const { kind } = weekReadIn(M, wk);
    if (kind === 'rest') {
      extra++;
      rest++;
      continue;
    }
    // A week eased by its rest days or a workout let go is left out as a lighter week is.
    if ((kind === 'eased' || kind === 'lighter') && !lightToo) {
      extra++;
      if (kind === 'eased') brk++;
      else light++;
      continue;
    }
    const ws = I.weekSets[wk];
    if (!ws) {
      // A week taken off on purpose is never one missed.
      if (kind === 'eased') brk++;
      else if (k <= n) missed++;
      continue;
    }
    weeks++;
    used.push(wk);
    for (const m in ws) tot[m] = (tot[m] || 0) + ws[m];
    const wc = I.weekConf[wk] || {};
    for (const m in wc) con[m] = (con[m] || 0) + wc[m];
    const wa = I.weekDone[wk] || {};
    for (const m in wa) all[m] = (all[m] || 0) + wa[m];
  }
  // Only lighter weeks in reach: those, rather than nothing.
  if (!weeks && extra && !lightToo) return avgWeeksIn(M, n, true);
  if (!weeks) return null;
  // average over the weeks that actually have training, not a flat 4.
  // dividing by 4 when only 2 weeks were logged halved every muscle and
  // produced false "under band" flags after any break.
  const out: Record<string, number> = {},
    conf: Record<string, number> = {},
    done: Record<string, number> = {};
  for (const m in tot) out[m] = tot[m] / weeks;
  for (const m in con) conf[m] = con[m] / weeks;
  for (const m in all) done[m] = all[m] / weeks;
  // Workouts a week over the same weeks, and those the weeks asked: read before how the sets were done (setsAdviceIn).
  const sess = used.reduce((a, wk) => a + weekSessionsIn(M, wk), 0) / weeks;
  const need = used.every(wk => weekPlanIn(M, wk).r) ? used.reduce((a, wk) => a + weekNeedIn(M, wk), 0) / weeks : null;
  const free = used.every(wk => wk < begins),
    ask = weeksAskIn(M, used);
  const held: Record<string, number> = {};
  for (const m of MK)
    held[m] = used.reduce((a, wk) => a + (weekPlannedIn(M, wk)?.[m] ?? 0) * weekShareIn(M, wk), 0) / weeks;
  Object.defineProperty(out, '_sess', { value: sess, enumerable: false });
  Object.defineProperty(out, '_need', { value: need, enumerable: false });
  Object.defineProperty(out, '_free', { value: free, enumerable: false });
  Object.defineProperty(out, '_ask', { value: free ? undefined : ask, enumerable: false });
  Object.defineProperty(out, '_weeks', { value: weeks, enumerable: false });
  Object.defineProperty(out, '_missed', { value: missed, enumerable: false });
  Object.defineProperty(out, '_n', { value: n, enumerable: false });
  Object.defineProperty(out, '_span', { value: span, enumerable: false });
  // Rest weeks are said as rest weeks, not lighter weeks.
  Object.defineProperty(out, '_light', { value: light, enumerable: false });
  Object.defineProperty(out, '_rest', { value: rest, enumerable: false });
  Object.defineProperty(out, '_brk', { value: brk, enumerable: false });
  Object.defineProperty(out, '_ff', { value: ffHit, enumerable: false });
  // Cut short by a first week back after a break, not the log's first.
  Object.defineProperty(out, '_back', { value: ffHit && logBackIn(M), enumerable: false });
  Object.defineProperty(out, '_conf', { value: conf, enumerable: false });
  Object.defineProperty(out, '_done', { value: done, enumerable: false });
  Object.defineProperty(out, '_held', { value: held, enumerable: false });
  Object.defineProperty(out, '_mix', { value: free ? {} : cycleMixIn(M, used, out, ask), enumerable: false });
  // The sixteen defineProperty calls above add what an average says about itself, which TypeScript cannot see; the cast names them.
  return out as WeeklyAvg;
}

/* The plan a past week had. A routine is kept as it is now, not as it was, but every workout keeps the sets planned for
   each of its lifts (SessionEx.ps): a lift asks of a past week what its newest workout by that week's end recorded,
   on the same day of the routine where it was done there, and nothing where it was first done later, as it was added
   since. A lift never done yet is read as planned all along. Else raising a plan from 6 sets to 10 reads as four
   weeks of sets skipped, to a lifter who did every one. */
/** The hard sets per muscle the plan of the week starting `ws` held (weekPlanIn) at the pace trained, or null for a Freestyle week. */
function weekPlannedIn(M: Model, ws: string): MuscleSets | null {
  const had = M.c._plans.get(ws);
  if (had !== undefined) return had;
  const P = weekPlanIn(M, ws);
  let was: MuscleSets | null = null;
  if (P.r) {
    const R = planRoutineIn(M, P, ws);
    const { byEx } = IDXIn(M);
    const end = addDays(ws, SUNDAY);
    const dayOf = new Map(M.s.sessions.map(x => [x.id, x.dayId]));
    // Of a lift of several lines, the sets of them all: each line keeps its own, and the first of them says how many there were.
    const exOf = new Map(M.s.sessions.map(x => [x.id, x.ex]));
    const planned = (x: Exposure, exId: string): number | undefined => {
      const parts = (exOf.get(x.sid) ?? []).filter(y => y.exId === exId && y.ln?.all);
      if (!parts.length) return x.ps;
      return Math.max(
        parts[0].ln?.all?.[0] ?? 0,
        parts.reduce((t, y) => t + (y.ps ?? 0), 0)
      );
    };
    const setsThen = (day: string, it: PlanItem): number => {
      const all = byEx[it.exId] || [];
      const by = all.filter(x => x.date <= end);
      if (!by.length) return all.length ? 0 : planSets(it);
      const on = by.filter(x => dayOf.get(x.sid) === day);
      return (on.length ? on : by).reduce((a, x) => planned(x, it.exId) ?? a, planSets(it));
    };
    const all = plannedSetsIn(M, {
      ...R,
      days: R.days.map(d => ({ ...d, items: d.items.map(it => ({ ...it, sp: undefined, sets: setsThen(d.id, it) })) }))
    });
    const held = paceShare(R, weekSessionsIn(M, ws));
    was = Object.fromEntries(Object.entries(all).map(([m, n]) => [m, n * held]));
  }
  M.c._plans.set(ws, was);
  return was;
}

/** The share of its plan a week asked: a lighter week's, or the workouts left after its rest days and skips. */
function weekShareIn(M: Model, ws: string): number {
  const kind = weekKindIn(M, ws);
  if (kind === 'lighter') return LIGHTER_SET_SHARE;
  return kind === 'eased' ? weekNeedIn(M, ws) / weekPlanIn(M, ws).n : 1;
}

/** What weeks asked of each muscle, averaged: each week its target on the plan it had (weekPlannedIn, targets.ts), and never more than the target now. */
function weeksAskIn(M: Model, weeks: readonly string[]): MuscleSets {
  const out: Record<string, number> = {};
  for (const m of MK) {
    const now = targetNowIn(M, m);
    if (!now) continue;
    const asked = weeks.map(w => (targetOnIn(M, m, weekPlannedIn(M, w))?.lo ?? 0) * weekShareIn(M, w));
    out[m] = Math.min(now.lo, asked.reduce((a, n) => a + n, 0) / weeks.length);
  }
  return out;
}

/* A weekly schedule comes round once a week however many of its workouts were made. A cycle comes round as often as the
   lifter trains: Strength 5 x 5 done on Monday, Wednesday and Friday is three workouts a week, not the 3.5 of training
   every other day, so what it holds for a muscle is read at the pace trained, from the fewest its weeks ask up to a day
   of it every calendar day. */
/** The share of its average week (workoutsAWeek) a routine holds at `sess` workouts a week. */
function paceShare(R: Routine, sess: number): number {
  const most = workoutsAWeek(R);
  return most ? Math.min(most, Math.max(plannedPerWeek(R), sess)) / most : 1;
}
/** The workouts a week a cycle in use holds its sets at, `sess` done, where that is under the average Plan counts by; null where Plan's number is the one to reach. */
export function slowerPaceIn(M: Model, sess: number): number | null {
  const R = activeRoutineIn(M);
  return paceShare(R, sess) < 1 ? Math.max(plannedPerWeek(R), sess) : null;
}
/** The hard sets a week the plan in use holds for a muscle at `sess` workouts a week, or null with no plan followed. */
export function planAtPaceIn(M: Model, m: MuscleKey, sess: number): number | null {
  const plan = planNowIn(M);
  return plan && (plan[m] || 0) * paceShare(activeRoutineIn(M), sess);
}
/** Whether the plan in use, every set of it done at `sess` workouts a week, reaches `lo` sets of a muscle: always where the target is the plan's own. */
export function planReachesIn(M: Model, m: MuscleKey, lo: number, sess: number): boolean {
  const held = planAtPaceIn(M, m, sess);
  return held != null && (targetNowIn(M, m)?.by === 'plan' || !isShort(held, lo));
}

/* A cycle's weeks are not alike when its turn is not a whole number of
   weeks: Strength 5 x 5, two days alternating three times a week, has two
   A days one week and one the next, so its chest sets go 10, 5, 10. The
   plan's sets a week are the average over a turn (weekFactor), so an average
   of 1 or 3 weeks can fall short of a target the plan reaches (else in a
   lifter's third week five muscles read below target and the coach says to
   do every planned set, to someone doing every one). A muscle
   is short only by that, on plan, when every week averaged had the workouts
   the plan asks for, the sets logged reach what the days due in those weeks
   plan (the day after the one last trained, as Today offers it,
   nextTrainIdx), and the plan reaches the target (planReachesIn). A day trained out of turn,
   a set or a workout skipped, or a week on another routine still reads
   below. Never on a weekly schedule, whose weeks are all alike, nor in
   Freestyle, where the plan is not followed. */
/** The muscles an average of the given weeks leaves short of what they asked only by which days of a cycle fell in them. */
function cycleMixIn(M: Model, weeks: readonly string[], avg: MuscleSets, ask: MuscleSets): Record<string, boolean> {
  const out: Record<string, boolean> = {};
  const R = activeRoutineIn(M);
  const need = plannedPerWeek(R);
  if (!weeks.length || R.schedule === 'weekly' || !planNowIn(M) || !need) return out;
  const short = MK.filter(m => isShort(avg[m] || 0, ask[m] || 0));
  if (!short.length) return out;
  const wk = new Set(weeks);
  const per: Record<string, number> = {},
    due: Record<string, number> = {};
  let prev = -1;
  for (const s of sortedSessionsIn(M)) {
    if (s.routineId !== R.id) continue;
    const i = sessDayIdx(R, s);
    if (i < 0) continue;
    const d = nextTrainIdx(R, prev);
    prev = i;
    const w = weekStartIn(M, s.date);
    if (!wk.has(w)) continue;
    per[w] = (per[w] || 0) + 1;
    const c = dayCreditIn(M, R.days[d]);
    for (const m in c) due[m] = (due[m] || 0) + c[m];
  }
  if (weeks.some(w => (per[w] || 0) < need)) return out;
  const sess = weeks.reduce((a, w) => a + per[w], 0) / weeks.length;
  for (const m of short)
    if (!isShort(avg[m] || 0, (due[m] || 0) / weeks.length) && planReachesIn(M, m, ask[m], sess)) out[m] = true;
  return out;
}

/* The radar's fallback when no recent week was trained (regionSrc): the last
   weeks trained, however long ago, averaged as they stand, with the muscles
   on plan in them (cycleMixIn), as every average carries. */
/** Hard sets a week per muscle over the given weeks, carrying what they asked as `_ask` and the muscles on plan in them as `_mix`. */
export function weeksAvgIn(M: Model, wks: readonly string[]): Record<string, number> {
  const I = IDXIn(M);
  const out: Record<string, number> = {};
  for (const w of wks) {
    const ws = I.weekSets[w] || {};
    for (const m in ws) out[m] = (out[m] || 0) + ws[m] / wks.length;
  }
  // Weeks on no plan are read against no plan's targets: the lifter's own, and the usual ranges (regionBalanceIn).
  const free = wks.every(w => !weekPlanIn(M, w).r),
    ask = weeksAskIn(M, wks);
  Object.defineProperty(out, '_free', { value: free, enumerable: false });
  Object.defineProperty(out, '_ask', { value: free ? undefined : ask, enumerable: false });
  Object.defineProperty(out, '_mix', { value: free ? {} : cycleMixIn(M, wks, out, ask), enumerable: false });
  return out;
}

/* On plan, as the screens say it: short only by which days of a cycle
   fell in the weeks averaged (cycleMixIn). */
/** Why a muscle reads on plan though short of its target, behind an i on the map, Volume, Muscles and the coach. */
export const ON_PLAN_TIP =
  'Your routine runs as a cycle, so some weeks have fewer days for a muscle. You did everything it had due, and it hits its target over the full cycle.';

/** Weekly sets as the screens hand them on: an average carries what its weeks asked and the muscles on plan in it. */
export type WeeklySets = MuscleSets & {
  readonly _ask?: MuscleSets | undefined;
  readonly _mix?: Readonly<Record<string, boolean>>;
  readonly _free?: boolean;
};

/** A muscle's weekly hard sets against its target as every screen reads it: its sets, the sets to reach, the most, whose number it is, and its status. */
export interface MuscleStatus {
  v: number;
  lo: number;
  hi: number;
  by: Target['by'] | null;
  st: 'track' | 'none' | 'under' | 'part' | 'plan' | 'over' | 'in';
}

/* The one reading of a muscle's status, for the coach, Stats, Volume, the
   radar and the map. A muscle with no target is tracked ('track'). An
   average is read against what its weeks asked (weeksAskIn), a week so far
   against the target now. soFar: the week is still going, so a muscle short
   of its target is under way ('part'), not below target; amber on a Tuesday
   read as behind for training that had not happened yet. With no sets a
   muscle is 'none' where nothing was asked: one whose least number is 0
   showed green before a single set (V). On plan ('plan'): short only by
   which days of a cycle fell in the weeks averaged (cycleMixIn). `targets`:
   those of another plan, for Plan showing a routine not in use. */
/** Each muscle's status against its weekly target, from an average (with what its weeks asked and its on-plan muscles) or a week's sets so far. */
export function muscleStatusIn(
  M: Model,
  src: WeeklySets | null,
  soFar?: boolean,
  targets: (m: MuscleKey) => Target | null = m => (src?._free ? targetOnIn(M, m, null) : targetNowIn(M, m))
): Record<string, MuscleStatus> {
  const out: Record<string, MuscleStatus> = {};
  for (const m of MK) {
    const v = src?.[m] || 0;
    const t = targets(m);
    const lo = src?._ask?.[m] ?? t?.lo ?? 0;
    const read = (): MuscleStatus['st'] => {
      if (!t) return 'track';
      if (src?._mix?.[m]) return 'plan';
      if (v <= 0 && (soFar || !src || lo <= 0)) return 'none';
      if (isShort(v, lo)) return soFar ? 'part' : 'under';
      return isOver(v, t) ? 'over' : 'in';
    };
    out[m] = { v, lo, hi: t?.hi ?? 0, by: t?.by ?? null, st: read() };
  }
  return out;
}

/* Region balance: hard sets in a region against what its muscles are
   weighed by together: each one's target, or its usual range where it has
   none (targets.ts measureIn), so a region the plan leaves out reads as left
   out. A muscle only counted is on neither side. Against the least, so 100%
   is on target: against the middle of the range, a region at its least would
   sit well inside the ring and read as behind (V). */
/** The body's regions, each with the muscles weighed in it, their hard sets, and those sets against the least they are weighed by, in percent. */
export function regionBalanceIn(M: Model, sets: WeeklySets) {
  const st = muscleStatusIn(M, sets);
  return REGIONS.map(([label, all]) => {
    const ms = all.filter(m => measureIn(M, m));
    const sum = (f: (m: MuscleKey) => number): number => ms.reduce((a, m) => a + f(m), 0);
    const got = sum(m => sets[m] || 0),
      lo = sum(m => (st[m].by ? st[m].lo : (measureIn(M, m)?.lo ?? 0)));
    return { label, ms, got, lo, pct: lo > 0 ? (got / lo) * PERCENT : 0 };
  });
}

/* What a past week asked for: the routine most of its sessions were logged
   against, so switching from a 3-day to a 6-day routine does not rescore the
   weeks done on the 3-day one. A week without routine sessions reads
   the active routine. A week also keeps the sessions a week that routine
   planned, as its newest session recorded it (pwOf), so a routine
   changed or deleted since does not rescore it either. */
export function weekRoutineIn(M: Model, ws: string): Routine {
  // Built once per change and kept with the other analytics, so a streak over two years reads it, not every session per week.
  const I = IDXIn(M);
  if (!I.weekRid) {
    const by: Record<string, Record<string, number>> = {};
    const rec: Record<string, Record<string, Session>> = {};
    for (const x of M.s.sessions) {
      if (!x.routineId || x.free) continue;
      const w = weekStartIn(M, x.date);
      const c = by[w] || (by[w] = {});
      c[x.routineId] = (c[x.routineId] || 0) + 1;
      const r = rec[w] || (rec[w] = {});
      const was = r[x.routineId];
      if (x.pw && (!was || sessCmp(x, was) > 0)) r[x.routineId] = x;
    }
    I.weekRid = {};
    const pw: Record<string, number> = {};
    for (const w in by) {
      let id: string | null = null;
      for (const k in by[w]) if (id == null || by[w][k] > by[w][id]) id = k;
      I.weekRid[w] = id;
      const s = id && rec[w] ? rec[w][id] : undefined;
      if (s && s.pw) pw[w] = s.pw;
    }
    I.weekPw = pw;
  }
  const id = I.weekRid[ws];
  return (id && M.s.routines.find(r => r.id === id)) || activeRoutineIn(M);
}

/* A plan judges only the weeks it was there for. Workouts brought in from another app, and those done before the first
   plan was picked, were on none, so the weeks up to the first workout on a plan are read as Freestyle's are: any workout
   counts. A workout of the lifter's own done here with a plan in use is one on it, as it counts toward the plan's week. So
   is the week a plan is first followed in here, begun as it may be on a Thursday, where the log is older: an
   old log with the days made from it too. A log that begins on a plan is read as it was (firstFullWeekIn), and a change
   from one plan followed here to another is too: a week by the plan it ended with. */
/** The first day after every day there is: where a plan no workout was done on yet is held to from. */
const NEVER = '9999-12-31';
/** The first week a plan can be held to, by its first day: the one after the first workout on any; '' where the log began on a plan. */
function heldFromIn(M: Model): string {
  const { from } = plansBegunIn(M);
  if (from === (firstDate(M.s.sessions) ?? '')) return '';
  return from ? addDays(weekStartIn(M, from), WEEK_DAYS) : NEVER;
}
/** The same with a plan in use, '' in Freestyle, which holds a week to nothing. */
const heldNowIn = (M: Model): string => (planOf(M.s).r ? heldFromIn(M) : '');
/** Whether the week starting `ws` is held to no plan: one before any, or the one a plan is first followed in here, with older workouts behind it and none of them on that plan. */
function unheldIn(M: Model, ws: string): boolean {
  if (ws < heldFromIn(M)) return true;
  const { here } = plansBegunIn(M),
    on = here?.date ?? M.today(),
    r = here ? here.r : planOf(M.s).r;
  return ws === weekStartIn(M, on) && !!r && newPlanIn(M, r, on);
}
/** Whether routine `r` was new on date `on` to a log that was not: older workouts, none of them on it. */
function newPlanIn(M: Model, r: string, on: string): boolean {
  const old = M.s.sessions.filter(x => x.date < on);
  return old.length > 0 && !old.some(x => x.routineId === r && !x.free);
}

/* The plan a week is read against (V, 2026-12-08: a week is judged against the plan you ended it with, whatever the
   plan is now): this week's is the plan in use now; a past week's the one it is known to have ended with
   (weekPlanKnownIn), else the routine its sessions were logged against as it is now, else the plan in use now, which
   it was read against while it ran: a change of plan keeps that one with it (act.ts keepWeekPlan). */
/* A cycle's week was once asked for its average workouts, rounded down, and that is the count its weeks kept. Where
   the routine still comes to that average it is the plan those weeks had, so they are read by the ask of today. */
/** The workouts a week kept as `n` of routine `id` asked for. */
function askedOf(M: Model, id: string, n: number): number {
  const R = M.s.routines.find(x => x.id === id);
  const was = R && R.schedule !== 'weekly' ? Math.max(1, Math.floor(workoutsAWeek(R) + EPS)) : 0;
  return R && n === was ? plannedPerWeek(R) : n;
}
/** What a week with no plan to hold it to asks: one workout. */
const NO_PLAN = { r: '', n: 1 } as const;
/** The plan a past week starting `ws` is known to have ended with: the one kept with it (the week plans act.ts keeps;
    the later if two), else as its routine's workouts recorded it, or null. */
function weekPlanKnownIn(M: Model, ws: string): Omit<WeekPlan, 'id'> | null {
  if (unheldIn(M, ws)) return NO_PLAN;
  const kept = (M.s.weekPlans || []).filter(p => keptWeekOf(p.id, d => weekStartIn(M, d)) === ws).pop();
  if (kept) return { r: kept.r, n: askedOf(M, kept.r, kept.n) };
  const R = weekRoutineIn(M, ws);
  // weekRoutineIn has just built the week marks, weekRid and weekPw among them.
  const I = IDXIn(M);
  const pw = I.weekRid && I.weekRid[ws] && I.weekPw ? I.weekPw[ws] : undefined;
  if (pw) return { r: R.id, n: askedOf(M, R.id, pw) };
  return null;
}
/** The plan the week starting `ws` is read against. */
function weekPlanIn(M: Model, ws: string): Omit<WeekPlan, 'id'> {
  if (ws >= weekStartIn(M, M.today())) return unheldIn(M, ws) ? NO_PLAN : planOf(M.s);
  const P = weekPlanKnownIn(M, ws);
  if (P) return P;
  const I = IDXIn(M);
  if (!(I.weekRid && I.weekRid[ws])) return planOf(M.s);
  const R = weekRoutineIn(M, ws);
  return { r: R.id, n: Math.max(1, plannedPerWeek(R)) };
}
/** The routine plan `P` of the week starting `ws` names, or the week's own when that routine is gone. */
const planRoutineIn = (M: Model, P: Omit<WeekPlan, 'id'>, ws: string): Routine =>
  M.s.routines.find(x => x.id === P.r) || weekRoutineIn(M, ws);

/** The sessions the week starting `ws` asks for: its plan (weekPlanIn) less its breaks; in Freestyle one, none in a week all rest. */
export function weekNeedIn(M: Model, ws: string): number {
  const P = weekPlanIn(M, ws);
  if (!P.r) return isRestWeekIn(M, ws) ? 0 : 1;
  const off = weekOffIn(M, planRoutineIn(M, P, ws), ws, P.n);
  return Math.max(0, P.n - off.rest - off.skips);
}

/* A week's planned hard sets with its breaks: on fixed weekdays the sets of each workout still asked, a
   deload day's at its lighter share, a rest day's and a skipped workout's none; on a cycle, which has no days to name,
   what its workouts hold on average for each one still asked, each of the week's deload days a seventh of it at the
   lighter share. A whole number. */
/** The hard sets routine `R` plans in the week starting `ws`, for the `planDays` workouts still asked. */
function weekPlanSetsIn(M: Model, R: Routine, ws: string, planDays: number): number {
  if (R.schedule === 'weekly') {
    const end = addDays(ws, SUNDAY);
    const skipped = new Set(
      skipsIn(M.s.breaks, R.id, ws, end).map(k => `${R.days.findIndex(d => d.id === k.day)}:${k.part || 1}`)
    );
    let n = 0;
    for (let i = 0; i < WEEK_DAYS; i++) {
      // A fixed-weekday routine's day is the date's weekday, wherever the lifter's week starts.
      const date = addDays(ws, i),
        wd = dayOfWeek(date),
        d = R.days[wd];
      if (!d || d.rest || restDayIn(M, date)) continue;
      const light = deloadDayIn(M, date);
      for (const part of dayParts(d))
        if (!skipped.has(`${wd}:${part}`))
          for (const it of dayWorkout(d, part).items) n += planCreditIn(M, it) * planSets(light ? lighterItem(it) : it);
    }
    return Math.round(n);
  }
  let deloadDays = 0;
  for (let i = 0; i < WEEK_DAYS; i++) if (deloadDayIn(M, addDays(ws, i))) deloadDays++;
  const share = deloadDays / WEEK_DAYS;
  const all = planSetsPerWeekIn(M, R, false) * (1 - share) + planSetsPerWeekIn(M, R, true) * share;
  const n = workoutsAWeek(R);
  return n ? Math.round((all / n) * planDays) : 0;
}

/* What a week's breaks take off what it asks (V, 2026-12-07: a break never counts against you). On a fixed-weekday
   routine, each workout planned on a rest day, and each skipped on another day; on a cycle, its sessions a week in
   proportion to the rest days, rounded, and each workout skipped. */
/** The sessions the breaks of the week starting `ws` take off the `base` it asks for: by its rest days, and by its workouts skipped. */
function weekOffIn(M: Model, R: Routine, ws: string, base: number): { rest: number; skips: number } {
  const end = addDays(ws, SUNDAY);
  const skips = skipsIn(M.s.breaks, R.id, ws, end).filter(x => !restDayIn(M, x.on)).length;
  if (R.schedule === 'weekly') {
    let rest = 0;
    for (let i = 0; i < WEEK_DAYS; i++) {
      const date = addDays(ws, i),
        d = R.days[dayOfWeek(date)];
      if (d && restDayIn(M, date) && !d.rest && d.items.length) rest += dayParts(d).length;
    }
    return { rest, skips };
  }
  return { rest: Math.round((base * restDaysOfWeekIn(M, ws)) / WEEK_DAYS), skips };
}

/** What the lifter took off the week starting `ws`, as its word on the charts, or null when nothing was: a rest day on a day with nothing planned asks no less. In Freestyle, which plans no day, any rest day or skip. */
function weekEasedIn(M: Model, ws: string): 'Rest' | 'Skipped' | null {
  const rests = restDaysOfWeekIn(M, ws),
    skips = skipsInWeekIn(M, ws);
  if (!rests && !skips) return null;
  const P = weekPlanIn(M, ws);
  const off = P.r ? weekOffIn(M, planRoutineIn(M, P, ws), ws, P.n) : { rest: rests, skips };
  return off.rest ? 'Rest' : off.skips ? 'Skipped' : null;
}

/** The workouts skipped in the week starting `ws`, of any routine. */
function skipsInWeekIn(M: Model, ws: string): number {
  const end = addDays(ws, SUNDAY);
  return (M.s.breaks || []).filter(b => b.k === 'skip' && b.on >= ws && b.on <= end).length;
}

/* What kind of week it was (V, 2026-12-22: "propose one fix for each, used everywhere"). Decided here, once,
   and read by everything that treats weeks apart: the weekly averages, This Block vs Last, the word under a week on the
   charts, Consistency's last lighter week, and the lighter week Today and the coach offer. Each put its own answer
   together before, so a deload begun on a Friday was a deload to the charts, a full week to the averages and no lighter
   week to Consistency, and Today asked for another on the Monday. In this order:
     rest      all seven days marked as rest (isRestWeekIn), trained in or not;
     lighter   more than half its sessions lighter, two or more deload sessions done lighter at its end, or one done
               lighter in a deload of 2 days or more the lifter set (idxLightWeeks); the week under way from its second
               lighter session, or that deload's first;
     eased     something let go on purpose: a workout skipped, or a rest day where one was planned;
     empty     nothing trained;
     ordinary  the rest, a week with a workout missed included.
   Whether a week met its plan is another question, answered once too (weekDoneIn). The weeks before the averages begin are
   a matter of where they are in the log, not of what was done in them, and stay with avgFirstWeekIn. Worked out once a
   week and change of the log: read afresh by each, Today drew eight times slower. */
/** What the week starting `ws` was, for every reader of it. */
function weekReadIn(M: Model, ws: string): WeekRead {
  const on = M.today();
  if (!M.c._weeks || M.c._weeks.on !== on) M.c._weeks = { on, at: new Map<string, WeekRead>() };
  const at = M.c._weeks.at;
  const had = at.get(ws);
  if (had) return had;
  const L = IDXIn(M).lightWk[ws];
  let read: WeekRead;
  if (isRestWeekIn(M, ws)) read = { kind: 'rest', word: 'Rest', last: null };
  else if (L && (ws < weekStartIn(M, on) || L.light >= 2 || L.set)) {
    const deload = Array.from({ length: WEEK_DAYS }, (_, i) => addDays(ws, i)).some(d => deloadDayIn(M, d));
    read = { kind: 'lighter', word: deload ? 'Deload' : 'Lighter', last: L.last };
  } else {
    const word = weekEasedIn(M, ws);
    read = { kind: word ? 'eased' : weekSessionsIn(M, ws) ? 'ordinary' : 'empty', word, last: null };
  }
  at.set(ws, read);
  return read;
}
/** The kind of the week starting `ws`. */
export const weekKindIn = (M: Model, ws: string): WeekRead['kind'] => weekReadIn(M, ws).kind;
/** The word under the week starting `ws` on the weekly charts, null for a week of training as any other. */
export const weekWordIn = (M: Model, ws: string): WeekRead['word'] => weekReadIn(M, ws).word;

/** The rest from training the week starting `ws` gave, or null for a week trained as usual: what ends a run of straight weeks for the deload ask, ends a block on Auto, and is Consistency's last lighter week. */
function weekLowIn(M: Model, ws: string): 'lighter' | 'rest' | 'off' | null {
  const { kind } = weekReadIn(M, ws);
  return kind === 'rest' || kind === 'lighter' ? kind : weekSessionsIn(M, ws) ? null : 'off';
}

/* Whether a week met its plan: what was done against what it asked, for adherence. A workout of last week still open
   makes its week wait, neither met nor short, where finishing it is all the week lacks: until the end of this week,
   when it counts as it stands. Never cached: a workout opened or closed changes no saved session. */
/** Whether the week starting `ws` had the sessions it asked for ('met'), asked none ('none'), fell short ('short'), or waits on a workout left open ('waits'). */
function weekDoneIn(M: Model, ws: string): 'met' | 'none' | 'short' | 'waits' {
  const need = weekNeedIn(M, ws),
    n = weekSessionsIn(M, ws);
  if (need <= 0) return 'none';
  if (n >= need) return 'met';
  const d = M.s.draft;
  const open = !!d && !d.editingId && weekStartIn(M, d.date) === ws;
  return open && n + 1 >= need && ws === addDays(weekStartIn(M, M.today()), -WEEK_DAYS) ? 'waits' : 'short';
}
/* The streak forgives what adherence counts: a short week with a day the lifter set as lighter, or a day an injury was
   being looked after, neither adds to it nor ends it. A deload, a rest and an injury never count against a lifter there;
   how many planned workouts were done is still said as it was (adherenceIn). */
/** What makes a week count, and what never ends the streak, as Rewards and Stats' Consistency both say it. */
export const STREAK_RULE =
  'Do as many workouts as your plan has, any kind, and the week counts. A deload, rest, or injury never ends your streak.';
/** The week starting `ws` as the streak reads it: weekDoneIn's answer, a short week with a lighter day or an injury looked after read as one that asked nothing. */
function weekForStreakIn(M: Model, ws: string): 'met' | 'none' | 'short' | 'waits' {
  const was = weekDoneIn(M, ws);
  if (was !== 'short') return was;
  const spared =
    hurtWeekIn(M, ws) || Array.from({ length: WEEK_DAYS }, (_, i) => addDays(ws, i)).some(x => deloadDayIn(M, x));
  return spared ? 'none' : 'short';
}
/** Whether an injury was being looked after on a day of the week starting `ws`: flagged by its end, and not cleared before it began. */
function hurtWeekIn(M: Model, ws: string): boolean {
  const end = addDays(ws, SUNDAY);
  return (M.s.injuries || []).some(j => !!j.date && j.date <= end && (j.to === undefined || j.to >= ws));
}

/** The sessions a past week planned as it is known to have ended (weekPlanKnownIn), or null when nothing says, or it was a
    Freestyle week, which asks one session and is said by its sessions alone. */
export function weekRecordedIn(M: Model, ws: string): number | null {
  const P = weekPlanKnownIn(M, ws);
  return P && P.r ? P.n : null;
}

/* Consecutive weeks in which you trained at least as many days as the routine
   plans (weekForStreakIn). The current week joins the streak once it is met, and does not break
   it before it is over. Rest weeks are skipped, and so is last week while it waits on a workout left open. */
export function weekStreakIn(M: Model): { weeks: number; best: number; need: number; thisWeek: number; done: boolean } {
  const need = planOf(M.s).n;
  const cur = weekStartIn(M, M.today());
  const thisWeek = weekSessionsIn(M, cur);
  // This week's own ask, less its breaks: met, it joins the streak; none (a week all rest), it neither joins nor breaks it.
  const needNow = weekNeedIn(M, cur);
  const done = needNow > 0 && thisWeek >= needNow;
  if (!M.s.sessions.length) return { weeks: 0, best: 0, need, thisWeek: 0, done: false };
  let cnt = 0,
    best = 0;
  for (const w of weeksWasIn(M)) {
    if (w.was === 'none' || w.was === 'waits') continue;
    cnt = w.was === 'met' ? cnt + 1 : 0;
    best = Math.max(best, cnt);
  }
  const weeks = cnt + (done ? 1 : 0);
  return { weeks, best: Math.max(best, weeks), need, thisWeek, done };
}

/** A week of the log as the streak reads it (weekForStreakIn). */
interface WeekWas {
  ws: string;
  was: 'met' | 'none' | 'short' | 'waits';
}
/* The whole log, not its last two years: a best run from three years back is still the lifter's best (Rewards). The
   weeks before last are read once a change of the log and a day, with the analytics; last week alone can wait on the
   workout open, so it is read each time. */
/** Every week of the log before this one, oldest first, as the streak reads each. */
export function weeksWasIn(M: Model): WeekWas[] {
  const on = M.today(),
    last = addDays(weekStartIn(M, on), -WEEK_DAYS);
  if (!M.c._was || M.c._was.on !== on) {
    const list: WeekWas[] = [];
    const day0 = M.s.sessions.reduce((d, s) => (!d || s.date < d ? s.date : d), '');
    if (day0)
      for (let ws = weekStartIn(M, day0); ws < last; ws = addDays(ws, WEEK_DAYS))
        list.push({ ws, was: weekForStreakIn(M, ws) });
    M.c._was = { on, list, from: day0 ? weekStartIn(M, day0) : '' };
  }
  const { list, from } = M.c._was;
  return from && from <= last ? [...list, { ws: last, was: weekForStreakIn(M, last) }] : list;
}
/** The workout that gave the week starting `ws` the workouts it asked for, its last one needed: its day and id; null for a week that did not have them. */
export function weekMetByIn(M: Model, ws: string): { date: string; sid: string } | null {
  const need = weekNeedIn(M, ws),
    end = addDays(ws, SUNDAY);
  const by = sortedSessionsIn(M).filter(x => x.date >= ws && x.date <= end)[need - 1];
  return need > 0 && by ? { date: by.date, sid: by.id } : null;
}

/** The planned sessions done and asked for over the last AVG_WEEKS full weeks, and how many of these weeks count, for adherence: each week's as it was, a short one with an injury or a lighter day too, its extra sessions not counted. */
export function adherenceIn(M: Model): { weeks: number; done: number; need: number } {
  const cur = weekStartIn(M, M.today());
  const first = firstFullWeekIn(M);
  // After a break, from the return, as the averages are.
  const back = judgedFromIn(M, addDays(cur, -WEEK_DAYS * 2 * AVG_WEEKS));
  const out = { weeks: 0, done: 0, need: 0 };
  for (let k = 1; k <= AVG_WEEKS; k++) {
    const ws = addDays(cur, -WEEK_DAYS * k);
    if (!first || ws < first || ws < back) break;
    const was = weekDoneIn(M, ws);
    // Only weeks held to a plan had workouts planned.
    if (was === 'none' || was === 'waits' || !weekPlanIn(M, ws).r) continue;
    const need = weekNeedIn(M, ws);
    out.weeks++;
    out.done += Math.min(weekSessionsIn(M, ws), need);
    out.need += need;
  }
  return out;
}

/** The planned workouts of the week starting `ws` not done, skipped or on a rest day, on a routine with fixed weekdays as that week ended with it; null where no day can be named (a cycle, Freestyle, a routine changed since). */
function weekMissedIn(M: Model, ws: string): { name: string; date: string }[] | null {
  const P = weekPlanIn(M, ws);
  const R = planRoutineIn(M, P, ws);
  if (!P.r || R.id !== P.r || R.schedule !== 'weekly' || plannedPerWeek(R) !== P.n) return null;
  const end = addDays(ws, SUNDAY);
  const key = (di: number, part: number): string => `${di}:${part}`;
  const gone = new Set(
    skipsIn(M.s.breaks, R.id, ws, end).map(k =>
      key(
        R.days.findIndex(d => d.id === k.day),
        k.part || 1
      )
    )
  );
  for (const s of M.s.sessions)
    if (s.routineId === R.id && !s.free && s.date >= ws && s.date <= end) gone.add(key(sessDayIdx(R, s), partOf(s)));
  const out: { name: string; date: string }[] = [];
  for (let i = 0; i < WEEK_DAYS; i++) {
    const date = addDays(ws, i),
      di = dayOfWeek(date),
      d = R.days[di];
    if (!d || d.rest || !d.items.length || restDayIn(M, date)) continue;
    for (const part of dayParts(d)) if (!gone.has(key(di, part))) out.push({ name: dayWorkout(d, part).name, date });
  }
  return out;
}

/** Why the streak stands where it does: the reason in words, and the way on: a workout to open, or the day of the one missed, to mark as rest; null with neither. */
interface StreakWhy {
  text: string;
  open?: true;
  day?: string | undefined;
}
/** The reason to say beside the streak: last week's workout still open, or, at 0, what the week that ended it lacked; null when there is nothing to say, or when that week is the log's first, part of a week. A lifter who turned Push Me to Progress off is never told what was missed. */
export function streakWhyIn(M: Model): StreakWhy | null {
  const last = addDays(weekStartIn(M, M.today()), -WEEK_DAYS);
  const d = M.s.draft;
  if (d && weekDoneIn(M, last) === 'waits')
    return { text: `${workoutName(d, 'A workout')} from ${DAYS[dayOfWeek(d.date)]} is still open`, open: true };
  const first = firstFullWeekIn(M);
  if (!first || !pushesIn(M) || weekStreakIn(M).weeks > 0) return null;
  let ws = last;
  while (ws >= first && weekForStreakIn(M, ws) !== 'short') ws = addDays(ws, -WEEK_DAYS);
  if (ws < first) return null;
  const when = ws === last ? 'last week' : `the week of ${fmtDateFrom(ws, M.today())}`;
  const n = weekSessionsIn(M, ws),
    need = weekNeedIn(M, ws);
  if (!n) return { text: `Nothing logged ${when}` };
  const out = weekMissedIn(M, ws);
  if (!out || !out.length) return { text: `${n} of ${need} workouts done ${when}` };
  const short = need - n;
  const what = short > 1 ? `${short} workouts were` : `${out.length === 1 ? out[0].name : '1 workout'} was`;
  return { text: `${what} missed ${when}`, day: out[0].date };
}

/* The newest session within the last `days` of a lighter week (weekReadIn), or the end
   of a rest week, of a week with nothing trained since the log began, or of a deload with nothing trained in
   it, or null. The coach suggests no deload so soon after one. Read from
   what the lifts did, not from the day's label (V, 2026-10-18).
   Not any one lighter session, or one lift read lighter: one Lighter day
   after a poor night would keep a deload the lifts needed away for four
   weeks. A deload begun mid-week, Wednesday and Friday after a normal Monday,
   is a lighter week, so the coach does not ask again the next week, and so is
   one the lifter set for 2 days or more with one session done lighter in it;
   two Lighter days on Thursday and Friday after three normal days are not, as the same two on Monday
   and Tuesday are not; a deload done at full for every lift is no deload; and a
   deload with nothing trained in it holds the coach back by its own days, since one
   tapped on a Saturday after normal training would otherwise hold it back for four weeks
   with no deload done. */
export function recentLighterIn(M: Model, days: number): string | null {
  const t = M.today();
  const from = addDays(t, -days);
  const cur = weekStartIn(M, t);
  let d: string | null = null;
  const at = (e: string): void => {
    if (e >= from && (!d || e > d)) d = e;
  };
  const f = firstDate(M.s.sessions);
  for (let w = weekStartIn(M, from); w <= cur; w = addDays(w, WEEK_DAYS)) {
    const low = weekLowIn(M, w);
    const end = addDays(w, SUNDAY) < t ? addDays(w, SUNDAY) : t;
    if (low === 'lighter') at(weekReadIn(M, w).last || '');
    // A rest week is recovery too, and so is a week gone by with nothing trained in it: its last day, or today while it runs.
    else if (low === 'rest' || (low === 'off' && w < cur && f && w >= weekStartIn(M, f))) at(end);
  }
  for (const sp of spansIn(M))
    if (sp.k === 'deload' && sp.from <= t && !M.s.sessions.some(x => x.date >= sp.from && x.date <= sp.to))
      at(sp.to < t ? sp.to : t);
  return d;
}

/** What a lighter week is, in the words the Guide and Stats say it (idxLightWeeks, lighterTally). */
export const LIGHTER_WEEK_WORDS =
  'more than half of its workouts lighter, two or more lighter deload workouts in a row at its end, or a lighter workout in a deload of 2 days or more that you set';

/** The tip beside Consistency's line on the last lighter week: what counts, and what reads it. */
export const LIGHTER_WEEK_TIP = `A week counts as a deload when most of its workouts were lighter, or when you set one. The **Guide** has the full rule. Rest weeks and weeks off count here too. They stay out of your averages, and no deload is suggested within ${DELOAD_GAP_DAYS / WEEK_DAYS} weeks of one.`;

/* The last lighter week, said in Consistency on Stats, by the averages' and
   the offer of a lighter week's own reading, so it never names a week they count
   otherwise: a lighter week as the averages leave it out, a rest week, or a
   week with nothing trained.
   Completed weeks only, back to the week the log began, 12 at most; nothing
   until 4 of them were trained, nor just after two empty weeks, which are a
   break, not a lighter week. */
/** The last lighter week is looked for in the last LIGHTER_LOOK.weeks weeks, once LIGHTER_LOOK.trained of them were trained (a convention). */
const LIGHTER_LOOK = { weeks: 12, trained: 4 } as const;

/** How many weeks ago the last lighter week was and what kind it was, weeks null for none in 12, or null with nothing to say. */
export function lastLighterWeekIn(M: Model): { weeks: number | null; kind?: 'lighter' | 'rest' | 'off' } | null {
  const f = firstDate(M.s.sessions);
  if (!f) return null;
  const cur = weekStartIn(M, M.today());
  const ks: string[] = [];
  for (let k = 1; k <= LIGHTER_LOOK.weeks && addDays(cur, -WEEK_DAYS * k) >= weekStartIn(M, f); k++)
    ks.push(addDays(cur, -WEEK_DAYS * k));
  const trained = (w: string): boolean => weekSessionsIn(M, w) > 0;
  if (ks.filter(trained).length < LIGHTER_LOOK.trained) return null;
  if (ks.length >= 2 && !trained(ks[0]) && !trained(ks[1])) return null;
  for (let k = 0; k < ks.length; k++) {
    const kind = weekLowIn(M, ks[k]);
    if (kind) return { weeks: k + 1, kind };
  }
  return { weeks: null };
}

/** A full week, for the run of them a lighter week is offered after (coach.ts lighterOfferIn): this many workouts, and none more than one short of its plan (a convention). */
export const FULL_WEEK = { workouts: 3, short: 1 } as const;
/** How far back a run of full weeks is counted, said as that many or more. */
export const FULL_LOOK = 12;
/** The straight full weeks before this one, none of them a lighter week, FULL_LOOK at most. */
export function fullWeeksIn(M: Model): number {
  const cur = weekStartIn(M, M.today());
  let n = 0;
  for (; n < FULL_LOOK; n++) {
    const w = addDays(cur, -WEEK_DAYS * (n + 1)),
      did = weekSessionsIn(M, w);
    if (did < FULL_WEEK.workouts || did < weekNeedIn(M, w) - FULL_WEEK.short || weekLowIn(M, w)) break;
  }
  return n;
}

/** This week on Today: the routine, sessions done and planned, hard sets against the plan, cardio, a rest week. */
export function weekStatsIn(M: Model) {
  const R = activeRoutineIn(M);
  const cur = weekStartIn(M, M.today());
  const weekly = R.schedule === 'weekly';
  let cardioMin = 0,
    cardioN = 0;
  for (const c of M.s.cardio)
    if (c.date >= cur && c.date <= addDays(cur, SUNDAY)) {
      cardioMin += c.min;
      cardioN++;
    }
  const doneDays = weekSessionsIn(M, cur);
  // The week's sessions less what its breaks take off (weekOffIn), so a rest day lowers the ring's goal.
  const full = plannedPerWeek(R);
  const off = weekOffIn(M, R, cur, full);
  const planDays = Math.max(0, full - off.rest - off.skips);
  /* Sets are counted once each here, the same way the Plan tab counts them.
     Per-muscle volume (direct 1, secondary half) stays in the muscle views,
     where the split matters; summed across muscles it double-counts. The
     numerator is hard sets only, so a set left past HARD_RIR does not
     count toward the week, unless such sets count as half
     (hardCredit). Read from IDX's weekHard, the same table the
     recap, Volume and the muscle views count from, not a copy of its rule. */
  const got = IDXIn(M).weekHard[cur] || 0;
  const tgt = weekPlanSetsIn(M, R, cur, planDays);
  /* A rest week is said once, here, so the ring, the card and its body all
     follow (not "0 hard sets logged of 145 planned" under a rest week's
     ring and title). */
  const rest = isRestWeekIn(M, cur);
  return {
    R,
    weekly,
    planDays: rest ? 0 : planDays,
    doneDays,
    got,
    tgt: rest ? 0 : tgt,
    pct: !rest && tgt > 0 ? Math.min(PERCENT, (got / tgt) * PERCENT) : 0,
    cardioMin,
    cardioN,
    rest
  };
}

/* This block vs last on Stats (V, 2026-11-08: "backed up based on what people actually do in the real
   world"). Strength and physique athletes deload about every 5.6 weeks (Rogerson 2024, a survey of 246), so a block is
   6 weeks unless the lifter picks 4, 5 or 8, or Auto, which ends a block where a lighter, rest or missed week ends it,
   as a deload ends one in practice, and falls back to 6 weeks when there is none in BLOCK_AUTO_LOOK weeks. Averages
   are read as every weekly average is: over full weeks trained, the lighter, rest and eased weeks left out and said, or
   over those when the block holds no other (avgWeeksIn); the week
   in progress counts toward PRs only. Hard sets are weekHard, the count This week on Today reads. */
/** How far back Auto looks for the lighter, rest or missed week that ends a block, in weeks (twice the default). */
const BLOCK_AUTO_LOOK = 2 * BLOCK_WEEKS_DEFAULT;

/** One block on Stats: its first week, its last day shown, the full weeks averaged, and what was done. */
export interface Block {
  /** The block's first Monday. */
  from: string;
  /** Its last day: today for the block in progress, else the Sunday it ends on. */
  to: string;
  /** Calendar weeks it spans. */
  weeks: number;
  /** Full weeks trained in it, lighter, rest and eased weeks left out: what the averages divide by. */
  counted: number;
  /** Sessions a week over those weeks, or null with none. */
  sess: number | null;
  /** Hard sets a week over those weeks, or null with none. */
  hard: number | null;
  /** The lifts with a counted PR (one marked big) on any day of it: a lift with three PRs is one lift that moved. */
  prs: number;
  /** Full weeks in it with nothing trained (not rest weeks): said beside the averages, which leave them out. */
  missed: number;
  /** Full weeks in it left out of the averages, and said: lighter, rest, and eased by a rest day or a workout skipped. */
  light: number;
  rest: number;
  brk: number;
}

/** This block and the one before it, by the lifter's block length, or null before anything is logged. */
export function blocksIn(M: Model): { auto: boolean; len: number | null; now: Block; last: Block | null } | null {
  // From the log's start, or its first session after a break of more than 4 weeks; averages from the week after (avgFirstWeekIn).
  const f = logStartIn(M),
    c0 = avgFirstWeekIn(M);
  if (!f || !c0) return null;
  const I = IDXIn(M);
  const cur = weekStartIn(M, M.today());
  const first = weekStartIn(M, f);
  const wk = (k: number): string => addDays(cur, -WEEK_DAYS * k);
  const ends = (w: string): boolean => w < cur && !!weekLowIn(M, w);
  const pick = M.s.settings.blockWeeks;
  // Each block as the number of weeks back its first and last weeks are (0 is this week).
  let spans: [number, number][] | null = null;
  if (pick === 'auto') {
    const sep: number[] = [];
    for (let k = 1; k <= 2 * BLOCK_AUTO_LOOK && wk(k) >= first; k++) if (ends(wk(k))) sep.push(k);
    const a = sep[0];
    if (a !== undefined && a <= BLOCK_AUTO_LOOK) {
      // The block before runs back to the next week that ends one, past any that follow each other.
      let b = a;
      while (sep.includes(b + 1)) b++;
      const c = sep.find(k => k > b + 1);
      const lastTo = b + 1;
      // With no week ending it in reach, the block before runs the default length, as a block with none does.
      const lastFrom = c !== undefined ? c - 1 : b + BLOCK_WEEKS_DEFAULT;
      const before: [number, number][] = lastFrom >= lastTo ? [[lastFrom, lastTo]] : [];
      spans = [[a - 1, 0], ...before];
    }
  }
  const len = typeof pick === 'number' ? pick : BLOCK_WEEKS_DEFAULT;
  const auto = !!spans;
  if (!spans)
    spans = [
      [len - 1, 0],
      [2 * len - 1, len]
    ];
  // `eased`: with only lighter and eased weeks in it, a block averages those, as avgWeeksIn does.
  const block = ([fk, tk]: [number, number], eased = false): Block | null => {
    const from = wk(fk) < first ? first : wk(fk);
    if (wk(tk) < first) return null;
    const to = tk === 0 ? M.today() : addDays(wk(tk), SUNDAY);
    let counted = 0,
      sess = 0,
      hard = 0,
      missed = 0,
      light = 0,
      rest = 0,
      brk = 0;
    for (let w = from; w <= wk(tk); w = addDays(w, WEEK_DAYS)) {
      const n = weekSessionsIn(M, w);
      if (w >= cur || w < c0) continue;
      const { kind } = weekReadIn(M, w);
      if (kind === 'rest') {
        rest++;
        continue;
      }
      if (!eased && (kind === 'lighter' || kind === 'eased')) {
        if (kind === 'lighter') light++;
        else brk++;
        continue;
      }
      if (!n) {
        if (kind === 'eased') brk++;
        else missed++;
        continue;
      }
      counted++;
      sess += n;
      hard += I.weekHard[w] || 0;
    }
    if (!counted && light + brk && !eased) return block([fk, tk], true);
    const prs = new Set(I.prs.filter(p => p.big && p.date >= from && p.date <= to).map(p => p.exId)).size;
    return {
      from,
      to,
      weeks: Math.round(daysBetween(from, wk(tk)) / WEEK_DAYS) + 1,
      counted,
      sess: counted ? sess / counted : null,
      hard: counted ? hard / counted : null,
      prs,
      missed,
      light,
      rest,
      brk
    };
  };
  const now = block(spans[0]);
  if (!now) return null;
  return { auto, len: auto ? null : len, now, last: spans[1] ? block(spans[1]) : null };
}
