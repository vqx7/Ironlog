/* The week as the screens count it: the weekly averages every flag, the coach and Muscles read, each
   muscle's status against its target and the region balance, the
   routine a past week was trained on and what it asked for, the streak, the
   newest lighter session, and this week's numbers on Today. */

import type { Routine, Session, WeekPlan } from './types';
import type { Model } from './model';
import {
  activeRoutineIn,
  deloadDayIn,
  freeModeIn,
  isRestWeekIn,
  restDayIn,
  restDaysOfWeekIn,
  sortedSessionsIn,
  spansIn,
  weekStartIn
} from './model';
import { skipsIn } from './breaks';
import { addDays, dayOfWeek, daysBetween, WEEK_DAYS, SUNDAY, PERCENT } from './util';
import { BACK_DAYS, DELOAD_GAP_DAYS, lighterSets } from './formulas';
import { sessCmp } from './records';
import { firstDate } from './charts';
import { IDXIn, dateIndexIn, lighterTally, weekSessionsIn } from './analytics';
import { MK, REGIONS } from './library';
import { BLOCK_WEEKS_DEFAULT } from './layout';
import { hasTargetIn } from './profile';
import { aboveMax, belowMin } from './volume';
import {
  dayCreditIn,
  dayParts,
  dayWorkout,
  nextTrainIdx,
  planCreditIn,
  planSetsPerWeekIn,
  planOf,
  plannedPerWeek,
  plannedSetsIn,
  sessDayIdx
} from './routines';

/** What an average says about itself, kept beside the muscles' numbers and left
    out when they are listed: the full weeks it averages, the weeks missed,
    the weeks asked for, how far back it reached, the lighter and rest weeks
    left out, whether the log's first week cut it short, the share of the
    sets whose RIR was logged, per muscle, and the muscles on plan though
    under their minimum (cycleMixIn), and the sessions a week it averages. */
interface AvgMeta {
  _sess: number;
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
  _mix: Record<string, boolean>;
}

/** A weekly average: hard sets a week per muscle, with what it says about itself (AvgMeta). */
type WeeklyAvg = Record<string, number> & AvgMeta;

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
  const w = weekStartIn(M, f);
  return f > w ? addDays(w, WEEK_DAYS) : w;
}

/* The weekly averages leave out the week the log starts in, however it
   started: it is the week loads are found, when sets end well short of
   failure while the weight is felt out, so a lifter doing every planned set
   from then on would read below target, and be told to add sets, for the
   month it stayed in the average. */
/** Why the first week is left out of the averages, in the Guide's words. */
export const FIRST_WEEK_REASON = 'the week your loads are found, when sets usually end well short of failure';

/** The same, as the coach, the radar's tip and Volume say it. */
const FIRST_WEEK_WHY = `Your first week is left out of the weekly averages: it is ${FIRST_WEEK_REASON}.`;

/** The same for a first week back after a break of more than 4 weeks (logStartIn). */
const BACK_WEEK_WHY = `Your first week back after a break of more than ${BACK_DAYS / WEEK_DAYS} weeks is left out of the weekly averages: like a first week, it is ${FIRST_WEEK_REASON}.`;

/** The first week the weekly averages count, or null with nothing logged. */
export function avgFirstWeekIn(M: Model): string | null {
  const f = logStartIn(M);
  return f ? addDays(weekStartIn(M, f), WEEK_DAYS) : null;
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
  const out = [
    l ? `${l === 1 ? 'a lighter week' : l + ' lighter weeks'}` : '',
    r ? `${r === 1 ? 'a rest week' : r + ' rest weeks'}` : '',
    b ? `${b === 1 ? 'a week with a break' : b + ' weeks with a break'}` : ''
  ].filter(Boolean);
  return `the ${w} week${w === 1 ? '' : 's'} you trained of the last ${avg._span || Math.min(avg._n || AVG_WEEKS, w + m)}${out.length ? `, ${out.join(' and ')} left out` : ''}`;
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
export function avgWaitIn(M: Model): { kind: 'back' | 'second' | 'full'; lead: string; after: string; why: string } {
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
    con: Record<string, number> = {};
  const ff = avgFirstWeekIn(M);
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
    span = k;
    if (isRestWeekIn(M, wk)) {
      extra++;
      rest++;
      continue;
    }
    // A week whose rest days or skipped workouts take something off what it asks is left out as a lighter week is; rest
    // on days with nothing planned asks no less.
    if (breakWeekIn(M, wk) && !lightToo) {
      extra++;
      brk++;
      continue;
    }
    const ws = I.weekSets[wk];
    if (!ws) {
      if (k <= n) missed++;
      continue;
    }
    if (I.lightWk[wk] && !lightToo) {
      extra++;
      light++;
      continue;
    }
    weeks++;
    used.push(wk);
    for (const m in ws) tot[m] = (tot[m] || 0) + ws[m];
    const wc = I.weekConf[wk] || {};
    for (const m in wc) con[m] = (con[m] || 0) + wc[m];
  }
  // Only lighter weeks in reach: those, rather than nothing.
  if (!weeks && extra && !lightToo) return avgWeeksIn(M, n, true);
  if (!weeks) return null;
  // average over the weeks that actually have training, not a flat 4.
  // dividing by 4 when only 2 weeks were logged halved every muscle and
  // produced false "under band" flags after any break.
  const out: Record<string, number> = {},
    conf: Record<string, number> = {};
  for (const m in tot) out[m] = tot[m] / weeks;
  for (const m in con) conf[m] = con[m] / weeks;
  // Sessions a week over the same weeks: the coach reads them against the plan before it reads how sets were done.
  const sess = used.reduce((a, wk) => a + weekSessionsIn(M, wk), 0) / weeks;
  Object.defineProperty(out, '_sess', { value: sess, enumerable: false });
  Object.defineProperty(out, '_weeks', { value: weeks, enumerable: false });
  Object.defineProperty(out, '_missed', { value: missed, enumerable: false });
  Object.defineProperty(out, '_n', { value: n, enumerable: false });
  Object.defineProperty(out, '_span', { value: span, enumerable: false });
  // Rest weeks are said as rest weeks, not lighter weeks.
  Object.defineProperty(out, '_light', { value: lightToo ? 0 : light, enumerable: false });
  Object.defineProperty(out, '_rest', { value: rest, enumerable: false });
  Object.defineProperty(out, '_brk', { value: lightToo ? 0 : brk, enumerable: false });
  Object.defineProperty(out, '_ff', { value: ffHit, enumerable: false });
  // Cut short by a first week back after a break, not the log's first.
  Object.defineProperty(out, '_back', { value: ffHit && logBackIn(M), enumerable: false });
  Object.defineProperty(out, '_conf', { value: conf, enumerable: false });
  Object.defineProperty(out, '_mix', { value: cycleMixIn(M, used, out), enumerable: false });
  // The eleven defineProperty calls above add what an average says about itself, which TypeScript cannot see; the cast names them.
  return out as WeeklyAvg;
}

/* A cycle's weeks are not alike when its turn is not a whole number of
   weeks: Strength 5 x 5, two days alternating three times a week, has two
   A days one week and one the next, so its chest sets go 10, 5, 10. The
   plan's sets a week are the average over a turn (dayShare), so an average
   of 1 or 3 weeks can fall short of a target the plan reaches (else in a
   lifter's third week five muscles read below target and the coach says to
   do every planned set, to someone doing every one). A muscle
   is short only by that, on plan, when every week averaged had the sessions
   the plan asks for, the sets logged reach what the days due in those weeks
   plan (the day after the one last trained, as Today offers it,
   nextTrainIdx), and the plan reaches the target. A day trained out of turn,
   a set or a session skipped, or a week on another routine still reads
   below. Never on a weekly schedule, whose weeks are all alike, nor in
   Freestyle, where the plan is not followed. */
/** The muscles an average of the given weeks leaves under their minimum only by which days of a cycle fell in them. */
function cycleMixIn(
  M: Model,
  weeks: readonly string[],
  avg: Readonly<Record<string, number>>
): Record<string, boolean> {
  const out: Record<string, boolean> = {};
  const R = activeRoutineIn(M);
  const need = plannedPerWeek(R);
  if (!weeks.length || R.schedule === 'weekly' || freeModeIn(M) || !need) return out;
  const bands = M.s.settings.bands;
  const plan = plannedSetsIn(M, R);
  const short = MK.filter(m => hasTargetIn(M, m) && belowMin(avg[m], bands[m][0]) && !belowMin(plan[m], bands[m][0]));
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
  for (const m of short) if (!belowMin(avg[m], (due[m] || 0) / weeks.length)) out[m] = true;
  return out;
}

/* The radar's fallback when no recent week was trained (regionSrc): the last
   weeks trained, however long ago, averaged as they stand, with the muscles
   on plan in them (cycleMixIn), as every average carries. */
/** Hard sets a week per muscle over the given weeks, carrying the muscles on plan in them as `_mix`. */
export function weeksAvgIn(M: Model, wks: readonly string[]): Record<string, number> {
  const I = IDXIn(M);
  const out: Record<string, number> = {};
  for (const w of wks) {
    const ws = I.weekSets[w] || {};
    for (const m in ws) out[m] = (out[m] || 0) + ws[m] / wks.length;
  }
  Object.defineProperty(out, '_mix', { value: cycleMixIn(M, wks, out), enumerable: false });
  return out;
}

/* On plan, as the screens say it: under the minimum only by which
   days of a cycle fell in the weeks averaged (cycleMixIn). */
/** Why a muscle reads on plan though under its minimum, behind an i on the map, Volume, Muscles and the coach. */
export const ON_PLAN_TIP =
  'Your routine runs as a cycle, so some weeks hold fewer of the days that train a muscle. Every session and set it had due in these weeks was done, and over the whole cycle it reaches the target.';

/** A muscle's weekly hard sets against its target as every screen reads it: its sets, minimum and maximum, and status. */
export interface MuscleStatus {
  v: number;
  lo: number;
  hi: number;
  st: 'track' | 'none' | 'under' | 'part' | 'plan' | 'over' | 'in';
}

/* A muscle with no target (hasTargetIn) is tracked ('track').
   soFar: the week is still going, so a muscle short of its minimum is
   under way ('part'), not below target; amber on a Tuesday read as behind
   for training that had not happened yet. With no sets a muscle is 'none'
   whatever its target: one whose minimum was brought down to 0 (a routine
   that does not train it) showed green before a single set (V). On an
   average, a muscle with a minimum and no sets is below target, and shows so
   on the map, in its legend and in the summary alike. On plan ('plan'):
   under its minimum only by which days of a cycle fell in the weeks averaged
   (cycleMixIn). The one reading of a muscle's status for the coach, Stats'
   summary, Volume, Muscles, the radar and the map, so none judges it with
   belowMin itself. */
/** Each muscle's status against its weekly target, from an average (with its on-plan muscles) or a week's sets so far. */
export function muscleStatusIn(
  M: Model,
  src: (Readonly<Record<string, number>> & { readonly _mix?: Readonly<Record<string, boolean>> }) | null,
  soFar?: boolean
): Record<string, MuscleStatus> {
  const b = M.s.settings.bands;
  const mix = (src && src._mix) || {};
  const out: Record<string, MuscleStatus> = {};
  for (const m of MK) {
    const v = src ? src[m] || 0 : 0;
    const [lo, hi] = b[m];
    out[m] = {
      v,
      lo,
      hi,
      st: !hasTargetIn(M, m)
        ? 'track'
        : mix[m]
          ? 'plan'
          : v <= 0
            ? !soFar && src && lo > 0
              ? 'under'
              : 'none'
            : belowMin(v, lo)
              ? soFar
                ? 'part'
                : 'under'
              : aboveMax(v, hi)
                ? 'over'
                : 'in'
    };
  }
  return out;
}

/* Region balance: hard sets in a region against that region's combined
   minimum, not the midpoint of the band. 100 means the region has
   reached its target. This is relative to the bands you set, not an
   absolute standard. A region short of its minimum only through muscles on
   plan (muscleStatusIn) is on plan, not low. */
export function regionBalanceIn(
  M: Model,
  sets: Readonly<Record<string, number>> & { readonly _mix?: Readonly<Record<string, boolean>> }
) {
  const bands = M.s.settings.bands;
  const st = muscleStatusIn(M, sets);
  // A muscle with no target counts toward neither side (the one rule, hasTargetIn).
  return REGIONS.map(([label, all]) => {
    const ms = all.filter(m => hasTargetIn(M, m));
    const got = ms.reduce((a, m) => a + (sets[m] || 0), 0);
    const mid = ms.reduce((a, m) => a + (bands[m][0] + bands[m][1]) / 2, 0);
    const lo = ms.reduce((a, m) => a + bands[m][0], 0);
    const hi = ms.reduce((a, m) => a + bands[m][1], 0);
    const short = belowMin(got, lo);
    const plan = short && ms.some(m => st[m].st === 'plan') && !ms.some(m => st[m].st === 'under');
    /* Measured against the region's minimum: 100% is on target. Against the
       middle of the range, a region at its minimum would sit well inside the
       ring and read as behind (V). */
    return {
      label,
      ms,
      got,
      mid,
      lo,
      hi,
      pct: lo > 0 ? (got / lo) * PERCENT : 0,
      low: short && !plan,
      plan,
      high: aboveMax(got, hi)
    };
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

/* The plan a week is read against (V, 2026-12-08: a week is judged against the plan you ended it with, whatever the
   plan is now): this week's is the plan in use now; a past week's the one it is known to have ended with
   (weekPlanKnownIn), else the routine its sessions were logged against as it is now, else the plan in use now, which
   it was read against while it ran: a change of plan keeps that one with it (act.ts keepWeekPlan). */
/** The middle of a week's seven days, from its first. */
const KEPT_MID = Math.floor(WEEK_DAYS / 2);
/** The week a kept plan belongs to, given the week of a date: the one holding the middle of the seven days it was kept
    for, so a change of the day the week starts leaves each plan with the week it overlaps most. */
export const keptWeekOf = (id: string, weekOf: (d: string) => string): string => weekOf(addDays(id, KEPT_MID));
/** The plan a past week starting `ws` is known to have ended with: the one kept with it (the week plans act.ts keeps;
    the later if two), else as its routine's workouts recorded it, or null. */
function weekPlanKnownIn(M: Model, ws: string): Omit<WeekPlan, 'id'> | null {
  const kept = (M.s.weekPlans || []).filter(p => keptWeekOf(p.id, d => weekStartIn(M, d)) === ws).pop();
  if (kept) return kept;
  const R = weekRoutineIn(M, ws);
  // weekRoutineIn has just built the week marks, weekRid and weekPw among them.
  const I = IDXIn(M);
  const pw = I.weekRid && I.weekRid[ws] && I.weekPw ? I.weekPw[ws] : undefined;
  if (pw) return { r: R.id, n: pw };
  return null;
}
/** The plan the week starting `ws` is read against. */
function weekPlanIn(M: Model, ws: string): Omit<WeekPlan, 'id'> {
  if (ws >= weekStartIn(M, M.today())) return planOf(M.s);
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
  return Math.max(0, P.n - weekOffIn(M, planRoutineIn(M, P, ws), ws, P.n));
}

/* A week's planned hard sets with its breaks: on fixed weekdays the sets of each workout still asked, a
   deload day's at its lighter share, a rest day's and a skipped workout's none; on a cycle, which has no days to name,
   its week's sets in the share of its sessions still asked, each of the week's deload days a seventh of it at the
   lighter share. A whole number. */
/** The hard sets routine `R` plans in the week starting `ws`, its `full` sessions of which `planDays` are still asked. */
function weekPlanSetsIn(M: Model, R: Routine, ws: string, full: number, planDays: number): number {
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
          for (const it of dayWorkout(d, part).items)
            n += planCreditIn(M, it) * (light ? lighterSets(+it.sets) : +it.sets);
    }
    return Math.round(n);
  }
  let deloadDays = 0;
  for (let i = 0; i < WEEK_DAYS; i++) if (deloadDayIn(M, addDays(ws, i))) deloadDays++;
  const share = deloadDays / WEEK_DAYS;
  const all = planSetsPerWeekIn(M, R, false) * (1 - share) + planSetsPerWeekIn(M, R, true) * share;
  return Math.round(full > 0 ? (all * planDays) / full : all);
}

/* What a week's breaks take off what it asks (V, 2026-12-07: a break never counts against you). On a fixed-weekday
   routine, each workout planned on a rest day, and each skipped on another day; on a cycle, its sessions a week in
   proportion to the rest days, rounded, and each workout skipped. */
/** The sessions the breaks of the week starting `ws` take off the `base` it asks for. */
function weekOffIn(M: Model, R: Routine, ws: string, base: number): number {
  const end = addDays(ws, SUNDAY);
  const skips = skipsIn(M.s.breaks, R.id, ws, end).filter(x => !restDayIn(M, x.on));
  if (R.schedule === 'weekly') {
    let n = 0;
    for (let i = 0; i < WEEK_DAYS; i++) {
      const date = addDays(ws, i),
        d = R.days[dayOfWeek(date)];
      if (d && restDayIn(M, date) && !d.rest && d.items.length) n += dayParts(d).length;
    }
    return n + skips.length;
  }
  return Math.round((base * restDaysOfWeekIn(M, ws)) / WEEK_DAYS) + skips.length;
}

/** Whether the week starting `ws` asks less for its rest days or a workout skipped, so its averages read it as a break. */
function breakWeekIn(M: Model, ws: string): boolean {
  if (!restDaysOfWeekIn(M, ws) && !skipsInWeekIn(M, ws)) return false;
  const P = weekPlanIn(M, ws);
  return !P.r || weekOffIn(M, planRoutineIn(M, P, ws), ws, P.n) > 0;
}

/** The workouts skipped in the week starting `ws`, of any routine. */
function skipsInWeekIn(M: Model, ws: string): number {
  const end = addDays(ws, SUNDAY);
  return (M.s.breaks || []).filter(b => b.k === 'skip' && b.on >= ws && b.on <= end).length;
}

/** The sessions a past week planned as it is known to have ended (weekPlanKnownIn), or null when nothing says, or it was a
    Freestyle week, which asks one session and is said by its sessions alone. */
export function weekRecordedIn(M: Model, ws: string): number | null {
  const P = weekPlanKnownIn(M, ws);
  return P && P.r ? P.n : null;
}

/** The weeks the streak looks back over: two years of them. */
const STREAK_WEEKS = 104;

/* Consecutive weeks in which you trained at least as many days as the routine
   plans. The current week joins the streak once it is met, and does not break
   it before it is over. Rest weeks are skipped. */
export function weekStreakIn(M: Model): { weeks: number; best: number; need: number; thisWeek: number; done: boolean } {
  const need = planOf(M.s).n;
  const cur = weekStartIn(M, M.today());
  const thisWeek = weekSessionsIn(M, cur);
  // This week's own ask, less its breaks: met, it joins the streak; none (a week all rest), it neither joins nor breaks it.
  const needNow = weekNeedIn(M, cur);
  const done = needNow > 0 && thisWeek >= needNow;
  if (!M.s.sessions.length) return { weeks: 0, best: 0, need, thisWeek: 0, done: false };
  const first = weekStartIn(M, sortedSessionsIn(M)[0].date);
  let run: number | null = null,
    cnt = 0,
    best = 0;
  for (let k = 1; k <= STREAK_WEEKS; k++) {
    const wk = addDays(cur, -WEEK_DAYS * k);
    if (wk < first) break;
    const nw = weekNeedIn(M, wk);
    if (nw <= 0) continue;
    if (weekSessionsIn(M, wk) >= nw) {
      cnt++;
      best = Math.max(best, cnt);
    } else {
      if (run == null) run = cnt;
      cnt = 0;
    }
  }
  if (run == null) run = cnt;
  const weeks = run + (done ? 1 : 0);
  return { weeks, best: Math.max(best, weeks), need, thisWeek, done };
}

/* The newest session within the last `days` of a lighter week, or the end
   of a rest week or of a week marked as a deload with nothing trained in
   it, or null. The coach suggests no deload so soon after one. Read from
   what the lifts did, not from the day's label (V, 2026-10-18): a session
   is lighter when at least half its lifts were done lighter (still deload,
   lighter or read lighter once a lift at its usual level counts in full,
   idxTaggedFull), and a week is lighter when more than half its sessions
   were, once it has ended, or while it is under way from the second; or,
   for a deload begun mid-week, when its last two or more sessions were
   deloads done lighter: the coach's own Deload week button marks the week
   from the day it is tapped, and a lifter who trains four days and taps it
   on Wednesday deloads on two of four. Only deload
   sessions make that run, since lighter sessions late in a calendar week
   are otherwise no different from ones early in it: two Lighter days on
   Thursday and Friday after three normal days would hold the deload back
   where the same two on Monday and Tuesday do not, and a heavy and light
   programme with its light days late in the week never have one suggested.
   A deload session is one tagged deload, or any in the
   week marked as one: a blank or Freestyle session in a marked week is not
   tagged, so the week reads its mark, or a lifter in
   Freestyle mode who tapped Deload week on Wednesday would be asked for
   another deload the next week. Only the latest mark is kept, which is the one four weeks
   reach in practice.
   Not any one lighter session, or one lift read lighter: one Lighter day
   after a poor night would keep a deload the lifts needed away for four
   weeks. A deload begun mid-week, Wednesday and Friday after a normal Monday,
   is a lighter week, so the coach does not ask again the next week; one
   deload session after a normal Monday and Wednesday is not, as one Lighter
   day is not; a deload done at full for every lift is no deload; and a week
   marked as a deload counts on its own only with nothing trained in it,
   since a week tapped on a Saturday after normal training would hold the
   coach back for four weeks with no deload done. A week with nothing trained
   in it counts too, as the Stats line beside the suggestion counts it
   (lastLighterWeekIn): one reading of a lighter week for the averages, the
   suggestion and that line. */
export function recentLighterIn(M: Model, days: number): string | null {
  const from = addDays(M.today(), -days);
  let d: string | null = null;
  const I = IDXIn(M);
  const cur = weekStartIn(M, M.today());
  const { weeks: T, lighter } = lighterTally(
    sortedSessionsIn(M),
    I.byEx,
    d => deloadDayIn(M, d),
    d => weekStartIn(M, d)
  );
  // The lighter weeks the averages leave out (idxLightWeeks); the week in progress from its second lighter session.
  const week = (k: string): boolean => !!I.lightWk[k] && (k < cur || T[k].light >= 2);
  for (const x of M.s.sessions)
    if (x.date >= from && lighter(x.id) && week(weekStartIn(M, x.date)) && (!d || x.date > d)) d = x.date;
  // Weeks gone by since the log began with nothing trained in them, back to the first that ends inside the window.
  const off: string[] = [];
  const f = firstDate(M.s.sessions);
  if (f)
    for (
      let w = weekStartIn(M, f) > weekStartIn(M, from) ? weekStartIn(M, f) : weekStartIn(M, from);
      w < cur;
      w = addDays(w, WEEK_DAYS)
    )
      if (!T[w]) off.push(w);
  /* A rest week is recovery too, and so is a week with nothing trained in it: its last day, or today while it runs. */
  const rests: string[] = [];
  for (let w = weekStartIn(M, from); w <= cur; w = addDays(w, WEEK_DAYS)) if (isRestWeekIn(M, w)) rests.push(w);
  for (const w of [...rests, ...off]) {
    const e = addDays(w, SUNDAY) < M.today() ? addDays(w, SUNDAY) : M.today();
    if (e >= from && w <= M.today() && (!d || e > d)) d = e;
  }
  // So is a deload with nothing trained in it yet, a week tapped on a Saturday after normal training holding nothing back.
  for (const sp of spansIn(M))
    if (sp.k === 'deload' && sp.from <= M.today() && !M.s.sessions.some(x => x.date >= sp.from && x.date <= sp.to)) {
      const e = sp.to < M.today() ? sp.to : M.today();
      if (e >= from && (!d || e > d)) d = e;
    }
  return d;
}

/** What a lighter week is, in the words the Guide and Stats say it (idxLightWeeks, lighterTally). */
export const LIGHTER_WEEK_WORDS =
  'more than half its sessions done lighter, or two or more deload sessions done lighter at its end';

/** The tip beside Consistency's line on the last lighter week: what counts, and what reads it. */
export const LIGHTER_WEEK_TIP = `Lighter week: ${LIGHTER_WEEK_WORDS}. Rest weeks and weeks with nothing trained count too. Left out of weekly averages; no deload suggested within ${DELOAD_GAP_DAYS / WEEK_DAYS} weeks of one.`;

/* The last lighter week, said in Consistency on Stats, by the averages' and
   the deload suggestion's own reading, so it never names a week they count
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
  const I = IDXIn(M);
  const cur = weekStartIn(M, M.today());
  const ks: string[] = [];
  for (let k = 1; k <= LIGHTER_LOOK.weeks && addDays(cur, -WEEK_DAYS * k) >= weekStartIn(M, f); k++)
    ks.push(addDays(cur, -WEEK_DAYS * k));
  const trained = (w: string): boolean => weekSessionsIn(M, w) > 0;
  if (ks.filter(trained).length < LIGHTER_LOOK.trained) return null;
  if (ks.length >= 2 && !trained(ks[0]) && !trained(ks[1])) return null;
  for (let k = 0; k < ks.length; k++) {
    const w = ks[k];
    const kind = isRestWeekIn(M, w) ? 'rest' : !trained(w) ? 'off' : I.lightWk[w] ? 'lighter' : null;
    if (kind) return { weeks: k + 1, kind };
  }
  return { weeks: null };
}

/* The deload ask (a lifter V passed on, 2026-12-07, wanted to be asked "every 4-6 weeks" whether he needs a
   deload). Strength and physique athletes deload about every 5.6 weeks (Rogerson 2024, docs/EVIDENCE.md), so after
   DELOAD_ASK_WEEKS straight weeks of training, none of them lighter, a rest week or a week off, Today asks once. Nothing
   is asked while a deload or rest is on or planned. */
/** Straight weeks of training before Today asks about a deload. */
export const DELOAD_ASK_WEEKS = 6;
/** How far back the ask counts a run of weeks, said as that many or more. */
export const DUE_LOOK = 12;
/** The run of straight weeks of training before this one when it is DELOAD_ASK_WEEKS or more, else null. */
export function deloadDueIn(M: Model): { n: number } | null {
  const t = M.today();
  if (spansIn(M).some(sp => sp.to >= t)) return null;
  const f = firstDate(M.s.sessions);
  if (!f) return null;
  const I = IDXIn(M);
  const cur = weekStartIn(M, t);
  let n = 0;
  for (let k = 1; k <= DUE_LOOK; k++) {
    const w = addDays(cur, -WEEK_DAYS * k);
    if (w < weekStartIn(M, f) || !weekSessionsIn(M, w) || I.lightWk[w] || isRestWeekIn(M, w)) break;
    n++;
  }
  return n >= DELOAD_ASK_WEEKS ? { n } : null;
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
  const planDays = Math.max(0, full - weekOffIn(M, R, cur, full));
  /* Sets are counted once each here, the same way the Plan tab counts them.
     Per-muscle volume (direct 1, secondary half) stays in the muscle views,
     where the split matters; summed across muscles it double-counts. The
     numerator is hard sets only, so a set left at RIR 4 or more does not
     count toward the week, unless Count RIR 4 to 5 as half a set is on
     (hardCredit). Read from IDX's weekHard, the same table the
     recap, Volume and the muscle views count from, not a copy of its rule. */
  const got = IDXIn(M).weekHard[cur] || 0;
  const tgt = weekPlanSetsIn(M, R, cur, full, planDays);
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
   are read as every weekly average is: over full weeks trained, lighter and rest weeks left out (avgWeeksIn); the week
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
  /** Full weeks trained in it, lighter and rest weeks left out: what the averages divide by. */
  counted: number;
  /** Sessions a week over those weeks, or null with none. */
  sess: number | null;
  /** Hard sets a week over those weeks, or null with none. */
  hard: number | null;
  /** The lifts with a counted PR (one marked big) on any day of it: a lift with three PRs is one lift that moved. */
  prs: number;
  /** Full weeks in it with nothing trained (not rest weeks): said beside the averages, which leave them out. */
  missed: number;
  /** Full weeks in it read as lighter, left out of the averages and said. */
  light: number;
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
  const ends = (w: string): boolean => w < cur && (isRestWeekIn(M, w) || !weekSessionsIn(M, w) || !!I.lightWk[w]);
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
  const block = ([fk, tk]: [number, number]): Block | null => {
    const from = wk(fk) < first ? first : wk(fk);
    if (wk(tk) < first) return null;
    const to = tk === 0 ? M.today() : addDays(wk(tk), SUNDAY);
    let counted = 0,
      sess = 0,
      hard = 0,
      missed = 0,
      light = 0;
    for (let w = from; w <= wk(tk); w = addDays(w, WEEK_DAYS)) {
      const n = weekSessionsIn(M, w);
      if (w >= cur || w < c0 || isRestWeekIn(M, w)) continue;
      if (!n) {
        missed++;
        continue;
      }
      if (I.lightWk[w]) {
        light++;
        continue;
      }
      counted++;
      sess += n;
      hard += I.weekHard[w] || 0;
    }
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
      light
    };
  };
  const now = block(spans[0]);
  if (!now) return null;
  return { auto, len: auto ? null : len, now, last: spans[1] ? block(spans[1]) : null };
}
