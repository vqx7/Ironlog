/* Words and numbers as the screens and the engine's sentences say them:
   dates, times, durations, rep ranges and counts, and the date words the
   engine uses. Durations are worded only by estMin, which tests/hygiene.js
   enforces. Layer 2, beside the engine whose sentences use it; a few words here read the clock (fmtDateRow and
   todayEye) and so may never be reached from the engine (tests/hygiene.js). */

import type { Plan } from './types';
import { WEEK_DAYS, dayOfWeek, daysBetween, parse, today, yearOf, r1, r3 } from './util';
import { EFFORT_TOP } from './records';
import { isMissed } from './setkinds';

/* ---------- a workout's name ---------- */

/** A workout's name as a screen says it. Older builds wrote "(deload)" or "(lighter)" after the day's name; the workout's own marks say that, as a tag. */
export const workoutName = (s: { dayName?: string | null | undefined }, none = 'Workout'): string =>
  (s.dayName || none).replace(/ \((?:lighter|deload)\)$/i, '');
/** The tag beside it: a deload workout, or one made lighter. */
export const easyTag = (s: { deload?: boolean | undefined; light?: boolean | undefined }): string =>
  s.deload ? 'Deload' : s.light ? 'Lighter' : '';

/* ---------- dates and times ---------- */

// History rows sit under a week header, so the year only shows when it is not this one.
export const fmtDateRow = (s: string): string =>
  parse(s).toLocaleDateString(undefined, {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
    ...(yearOf(s) === yearOf(today()) ? {} : { year: 'numeric' })
  });

/* Today's date without the comma (V): "Mon Oct 12". Built from two
   parts so every locale keeps its own day and month words. */
export function todayEye(): string {
  const d = new Date();
  return (
    d.toLocaleDateString(undefined, { weekday: 'short' }) +
    ' ' +
    d.toLocaleDateString(undefined, { month: 'short', day: 'numeric' })
  );
}

/* A session's start time, for telling two sessions on one day apart. */
export function sessTm(x: { t?: number | null | undefined }): string {
  try {
    return x.t ? new Date(x.t).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }) : '';
  } catch (e) {
    // A guard only: with these options a number does not make it throw (a time
    // out of range gives "Invalid Date" instead); if an engine
    // did throw, the session shows no time rather than breaking History.
    return '';
  }
}

/** How long ago, in days: today, yesterday, or "N days ago". */
export function agoTxt(k: number): string {
  return k === 0 ? 'today' : k === 1 ? 'yesterday' : `${k} days ago`;
}

/** The week bar's day labels, Monday first (dayOfWeek's order). */
export const WD2: readonly string[] = ['Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa', 'Su'];
/** The weekdays' full names, Monday first (dayOfWeek's order). */
export const WEEKDAYS: readonly string[] = [
  'Monday',
  'Tuesday',
  'Wednesday',
  'Thursday',
  'Friday',
  'Saturday',
  'Sunday'
];

/** The month names, for the month calendar. */
export const MONTHS: readonly string[] = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December'
];

/* ---------- durations ---------- */

/* Rounded to MIN_STEP minutes, as in the routine picker (from the third
   review: the picker said 55 to 75 min and Today "about 77 min" for the same
   day), and so is the time left in a session; under MIN_STEP_FROM minutes, to
   the minute. The budget is compared before rounding. */
/** The step estimated minutes are rounded to, and the minutes from which they are. */
const MIN_STEP = 5,
  MIN_STEP_FROM = 10;
/** Estimated minutes, rounded as above (at least 1). */
export const min5 = (m: number): number =>
  m >= MIN_STEP_FROM ? Math.round(m / MIN_STEP) * MIN_STEP : Math.max(1, Math.round(m));

/* Every estimated duration on screen is written here and nowhere else (V:
   "~75 min", never "about"). Callers round first; this only words the
   number. tests/hygiene.js fails on the wording typed
   anywhere else in the source. */
export const estMin = (n: number): string => `~${n} min`;

/** Where a time in ISO form (YYYY-MM-DDTHH:MM:SS) holds its month, day, hour and minute, MM-DDTHH:MM. */
const STAMP_FROM = 5,
  STAMP_TO = 16;
/** A time in ISO form as its date and time without the year: "10-25 18:44". */
export const stampShort = (t: string): string => t.slice(STAMP_FROM, STAMP_TO).replace('T', ' ');

/* ---------- numbers and ranges ---------- */

/* Nothing logged yet (V): a dash, not a row of zeros. A count of 0
   once there is a log is real and stays a number. */
export const NIL = '–';

/** A muscle's sets of a week in words: "3.5 weekly sets". */
export const weeklySets = (n: number): string => `${r1(n)} weekly set${r1(n) === 1 ? '' : 's'}`;

/** A missed set's mark after the set (V: "300 × 0, missed"), in
    History, the Last line and wherever a saved set is listed. */
export const missedTag = (s: { r: number | string | null; pt?: number | undefined }): string =>
  isMissed(s) ? ' missed' : '';

/** A number to at most three decimals, without trailing zeros. */
export const fmtG = (v: number): string => String(r3(v));

// A rep range in words and labels: "5" when both ends are the same (not "5-5", "5×5-5").
export const repSpan = (lo: number | string, hi: number | string, sep = ' to '): string =>
  +lo === +hi ? `${+lo}` : `${+lo}${sep}${+hi}`;

/** A plan's reps as an ask names them: how many sets, how many reps, and whether the last set is an all-out one. */
type RepsAsked = Pick<Plan, 'sets' | 'repMin' | 'repMax'> & Partial<Pick<Plan, 'out'>>;
/** The least reps an ask takes: "8+", and "5" where the plan is that one number, since "5+" says an all-out set. */
export const leastReps = (p: RepsAsked, n: number, timed = false): string =>
  `${n}${timed ? 's' : ''}${+p.repMin === +p.repMax && n === +p.repMin ? '' : '+'}`;
/** At least `n` reps asked of each set of a plan: "8+ reps in every set", "5 reps in every set", "5 reps a set, 5+ on the last". */
export function repsEach(p: RepsAsked, n: number, timed = false): string {
  const least = leastReps(p, n, timed),
    reps = timed ? '' : ' reps',
    each = timed ? 'hold' : 'set';
  if (p.out && !least.endsWith('+'))
    return +p.sets === 1 ? `${least}+${reps}` : `${least}${reps} a ${each}, ${least}+ on the last`;
  return `${least}${reps}${+p.sets === 1 ? '' : ` in every ${each}`}`;
}

/** The days in a year, on average over the leap years. */
const YEAR_DAYS = 365.25;
/** The months in a year: a month is a twelfth of YEAR_DAYS. */
const YEAR_MONTHS = 12;
/** Up to this many months a time away is said in months, so 18 months is not rounded to a year or two. */
const AWAY_MONTHS_MAX = 24;

/* The time a lift was away after a long break, as a lifter says it: months up to two years, then whole
   years, both read from the months rounded, so 23.5 months is 2 years and never "1 years". */
/** The days of a long break in words: "7 months", "2 years". */
export function awayWords(days: number): string {
  const months = Math.round((days * YEAR_MONTHS) / YEAR_DAYS);
  if (months < AWAY_MONTHS_MAX) return `${months} month${months === 1 ? '' : 's'}`;
  return `${Math.floor(months / YEAR_MONTHS)} years`;
}

/** A plan's reps as a phrase: "target of 5" or "8-12 range". */
export const rangeWords = (p: { repMin: number | string; repMax: number | string }): string =>
  +p.repMin === +p.repMax ? `target of ${+p.repMin}` : `${+p.repMin}-${+p.repMax} range`;

/* ---------- dates as the engine's sentences say them ---------- */

/* One Intl formatter per format, made once: toLocaleDateString builds a new
   one on every call, about a fifth of a Stats render. Same output. */
export const DTF: Record<string, Intl.DateTimeFormat> = {};

/** The kept formatter for a format, made on first use. */
const dtf = (k: string, o: Intl.DateTimeFormatOptions): Intl.DateTimeFormat =>
  DTF[k] || (DTF[k] = new Intl.DateTimeFormat(undefined, o));

/** A date (YYYY-MM-DD) in a kept format; empty for a date that does not parse. */
export const fmtWith = (k: string, o: Intl.DateTimeFormatOptions, s: string): string => {
  const d = parse(s);
  return isNaN(+d) ? '' : dtf(k, o).format(d);
};

// A date as "Oct 17", never with its year: the part of the rule below for a date in the year of now.
const fmtDay = (s: string): string => fmtWith('d', { month: 'short', day: 'numeric' }, s);

/** A date as "Oct 17", with its year when it is not the year of now ("Oct 20, 2025"), so a date a year away is not read as this year's. */
export const fmtDateFrom = (s: string, now: string): string =>
  yearOf(s) === yearOf(now) ? fmtDay(s) : fmtWith('dy', { month: 'short', day: 'numeric', year: 'numeric' }, s);

/** How long a day of the year names one day alone. */
const DAY_ALONE_DAYS = 300;
/** A date where a label holds one word of it: "Oct 17", or, too long ago for the day to say which year, the year alone. */
export const fmtDayBrief = (s: string, now: string): string =>
  daysBetween(s, now) > DAY_ALONE_DAYS ? String(yearOf(s)) : fmtDay(s);

/* Every date on screen follows that one rule, not fifty places each writing a date
   without its year, which read last year's Dec 15 as this year's. It reads the clock, so a function of the model
   says its dates with fmtDateFrom and the model's today instead. */
/** A date as "Oct 17", with its year when it is not this year's ("Dec 15, 2025"). */
export const fmtDate = (s: string): string => fmtDateFrom(s, today());

/* ---------- effort ---------- */

/* The effort scale a setting names: half points or RPE, else whole RIR. One
   rule for the screens (rirScale, src/app/effort.ts) and the engine's
   sentences (not, on the RPE scale, "RIR 4 at 40 kg against a target of 1"
   under a header reading @RPE 9). While reps in reserve is off the scale is
   reps to spare: whole reps, said in plain words, since a lifter who does not
   rate effort is not taught its terms by the app's sentences. */
/** The scale effort is said in: whole RIR, half points, RPE, or whole reps to spare while reps in reserve is off. */
export type EffScale = 'whole' | 'half' | 'rpe' | 'spare';

/** The effort scale a setting's value names. */
function effScale(v: unknown): 'whole' | 'half' | 'rpe' {
  return v === 'half' || v === 'rpe' ? v : 'whole';
}

/** The scale effort is said in for these settings: reps to spare while reps in reserve is off, else the one picked. */
export const effScaleOf = (s: { readonly rirMode?: unknown; readonly rirScale?: unknown }): EffScale =>
  s.rirMode === 'off' ? 'spare' : effScale(s.rirScale);

/* What is stored is always RIR; RPE is EFFORT_TOP less it. One decimal, so
   half points show as they were entered. */
/** An effort, stored as RIR, as shown in a scale. */
export function effAt(scale: EffScale, rir: number): string {
  return scale === 'rpe' ? String(r1(EFFORT_TOP - rir)) : String(r1(rir));
}

/* A lighter day, a deload and a flagged injury ask for 3 or more reps in
   reserve (a convention), said here once and in the lifter's scale
   (not the plan's 1 RIR in the session header beside the engine's "3 or
   more reps in reserve"). */
/** The reps in reserve a lighter day, a deload or an injury hold asks for at least. */
export const LIGHT_RIR = 3;

/** That effort or easier in a sentence: "3 or more reps in reserve", "RPE 7 or less", or "3 or more reps to spare". */
export const effLeast = (scale: EffScale, rir: number): string =>
  scale === 'rpe'
    ? `RPE ${effAt(scale, rir)} or less`
    : `${effAt(scale, rir)} or more reps ${scale === 'spare' ? 'to spare' : 'in reserve'}`;

/** A date ahead as a lifter says it: tomorrow, its weekday within the week, else written out. */
export function whenWords(d: string): string {
  const n = daysBetween(today(), d);
  if (n === 1) return 'tomorrow';
  return n < WEEK_DAYS
    ? WEEKDAYS[dayOfWeek(d)]
    : fmtWith('ahead', { weekday: 'long', month: 'long', day: 'numeric' }, d);
}
