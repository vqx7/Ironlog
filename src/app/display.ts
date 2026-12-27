/* Words and numbers more than one screen shows, imported by every screen
   that shows them, so each is said one way. */

import { IN, KM_MI, FT_IN } from './units';
import { NIL, fmtDate, fmtWith, missedTag, hardSets } from './format';
import { bestFit, fitE, scoreOf, E1_MAX_REPS, RECENT_DAYS, BEST_WEEKS, TAPE_WEEKS } from './formulas';
import { BODY, TREND_SAID, bodyRate, trendSaid } from './trend';
import type { Line } from './trend';
import { MK, ML, isCommon, loadMode, nameMatch } from './library';
import { dayParts, dayWorkout, partOf, routineEmpty, routineSig, sessDayIdx } from './routines';
import { rec } from './records';
import { REGION_WKS, REGION_WK_DEFAULT } from './layout';
import {
  addDays,
  andList,
  daysBetween,
  r1,
  today,
  uid,
  EPS,
  EPS_SAME,
  HUNDREDTHS,
  PERCENT,
  pctOf,
  WEEK_DAYS,
  SUNDAY,
  dayOfWeek,
  weekPlace
} from './util';
import { estSaid, loadNote } from './loads';
import { MAX_START } from './lines';
import { MAX_BLANK } from './linewords';
import { goalOk } from './goals';
import { avgWeeksTxt } from './weeks';
import { undoNext } from './act';
import { SIZE_MAP } from './coach';
import { REGION_KEY, prefGet } from './storage';
import { effShow, rirOff, rirScale } from './effort';
import {
  activeRoutine,
  allTimeBests,
  appU,
  avgFirstWeek,
  avgWeeks,
  bodyU,
  bwRef,
  bwRefLoad,
  cycleState,
  dateIndex,
  dayMinutes,
  defPlan,
  draftMachine,
  EX,
  IDX,
  isRestWeek,
  liftMachines,
  liftRead,
  liftU,
  listLabel,
  loadLabel,
  loadReadOf,
  maxFill,
  logBack,
  muscleStatus,
  restDay,
  scored,
  sortedSessions,
  toDApp,
  toDBody,
  toDOf,
  weeksAvg,
  weekFrom,
  weekStart
} from './live';
import { state, ui } from './store';
import { skipsIn } from './breaks';
import { metSt } from './targets';
import { NEW_MACHINE, machineOf, everySet } from './model';
import type { ExPoint, Exposure, ExerciseLike, Pr } from './model';
import type { Day, Exercise, LoggedSet, Measurement, Plan, PlanItem, Routine, Session, Unit } from './types';
import { isMain } from './setkinds';

/** The words on an Undo button (Settings, and the first page after Erase everything): the change it takes back, named as its message named it, not "Undo last delete or reset (N available)". */
export function undoLabel(): string {
  const said = undoNext();
  return said === null ? 'Nothing to Undo' : said ? `Undo: ${said}` : 'Undo the Last Change';
}

/** Whether nothing is logged yet. */
export function noLog(): boolean {
  return !state.sessions.length;
}

/** The sessions logged on a date, in the order done. */
export const sessionsOn = (d: string): Session[] => dateIndex().byDate[d] || [];

/** A load lifted is written in thousands (12k) from K_FROM, whole below it. */
const K_FROM = 10000,
  K = 1000;
/** A load lifted, in the unit on screen: whole, and in thousands from K_FROM. */
export function fmtK(kg: number): string {
  const v = Math.round(toDApp(kg) ?? 0);
  return v >= K_FROM ? Math.round(v / K) + 'k' : v.toLocaleString();
}

/** The unit cardio distances are shown in: km with kg, miles with lb. */
export const distU = (): 'km' | 'mi' => (appU() === 'kg' ? 'km' : 'mi');

/** A distance kept in km, in the unit on screen, to two places. */
export const distShow = (km: number): number =>
  Math.round((appU() === 'kg' ? km : km / KM_MI) * HUNDREDTHS) / HUNDREDTHS;

/** One set, short: the load and reps (185×8), or the hold (BW for 45s), its load as entered in its unit; with `named`, the load's unit said in any unit. */
export function setShort(
  ex: Pick<Exercise, 'bw' | 'timed' | 'unit'>,
  x: { w: number | string | null | undefined; r: number | string | null; u: Unit | null | undefined },
  named?: boolean
): string {
  // A set is quoted as entered (225 lb), its unit named when it is not the app's (listLabelIn), in any screen's list.
  const l = listLabel(ex, +(x.w ?? 0) || 0, x.u, named);
  return ex.timed ? `${l} for ${x.r}s` : `${l}×${x.r}`;
}

/** The effort called on a set and whether it was a calibration set, after its reps; nothing while reps in reserve is off, the rating kept with the set for when it is on. */
function calledStr(
  ex: Pick<Exercise, 'timed'>,
  x: Pick<LoggedSet, 'cal'> & { rir?: number | string | null | undefined }
): string {
  if (rirOff()) return '';
  const said = ex.timed ? '' : effShow(x.rir);
  return `${said ? ` @${rirScale() === 'rpe' ? 'RPE ' : ''}${said}` : ''}${x.cal ? ' (RIR Check)' : ''}`;
}

/** One saved set as History lists it: its mark, load and reps, missed, the effort called and a calibration set. */
export function setStr(
  ex: Pick<Exercise, 'bw' | 'timed'>,
  x: Pick<LoggedSet, 'w' | 'warm' | 'drop' | 'cal' | 'u'> & {
    r: number | string | null;
    rir?: number | string | null | undefined;
  }
): string {
  return `${x.warm ? '(W) ' : x.drop ? '(D) ' : ''}${setShort(ex, { w: x.w, r: x.r, u: x.u })}${missedTag(x)}${calledStr(ex, x)}`;
}

/* ---------- moved with Plan and Stats ---------- */

/** The number for a tile, or a dash before anything is logged. */
export const nz = (v: number | string): number | string => (noLog() ? NIL : v);

/** Whether a lift's sets take an RIR: RIR is on and it is not a timed hold. */
export const rirShow = (ex: { timed?: boolean | undefined } | null | undefined): boolean =>
  state.settings.rirMode !== 'off' && !(ex && ex.timed);

/** A plan's target effort as the lifter enters effort: "1 RIR", or "RPE 9" in RPE mode. */
export function effTgt(rir: number | string | null | undefined): string {
  return rirScale() === 'rpe' ? `RPE ${effShow(rir)}` : `${effShow(rir)} RIR`;
}

/* Estimates (1RM, PR toasts, the bests board) are good to a few percent at
   best, so they show whole pounds or half kilos: 293.8 next to 294 and
   301 read as precision the numbers do not have. Loads keep their decimals. */
/** An estimate for a lift in its unit: whole pounds or half kilos, or '' for none. */
export function fmtE(ex: Pick<Exercise, 'unit'> | null | undefined, kg: number | null | undefined): string {
  if (kg == null || isNaN(kg)) return '';
  const v = toDOf(ex, kg) ?? 0;
  return String(liftU(ex) === 'lb' ? Math.round(v) : Math.round(v * 2) / 2);
}

/* A best estimate a little above the one before it can show as the same
   number ("Best estimate 8 lb per dumbbell (was 8)"): the PR stands, and a "was" that reads the same number is left
   out, in the recap and the toast alike. */
/** What an estimate was before, as shown, or '' when it shows as the same number now. */
export function wasE(
  ex: Pick<Exercise, 'unit'> | null | undefined,
  now: number | null | undefined,
  before: number | null | undefined
): string {
  const b = fmtE(ex, before);
  return b && b !== fmtE(ex, now) ? b : '';
}

/** The unit tape measurements are shown in: inches with lb, cm with kg. */
export const LU = (): 'in' | 'cm' => (appU() === 'lb' ? 'in' : 'cm');
/** A tape entry's site in cm, or undefined when it was not measured. */
export function measAt(m: Measurement, k: string): number | undefined {
  const v = rec(m)?.[k];
  return typeof v === 'number' ? v : undefined;
}
/** A length as typed in the unit on screen, in cm. */
export const lenFrom = (v: number): number => (appU() === 'lb' ? v * IN : v);

/** A length kept in cm, in the unit on screen, to one place, or '' for none. */
export const lenD = (cm: number | null | undefined): string =>
  cm == null ? '' : String(r1(appU() === 'lb' ? cm / IN : cm));

/** A load lifted, whole, with thousands separated (295,403). */
export const fmtBig = (kg: number): string => Math.round(toDApp(kg) ?? 0).toLocaleString();

/* What a lift's load column holds, said once for every place that says it (390's Release B, V 2026-11-14): the
   exercise's badge is its unit alone ("lb"), the one thing it changes; the column's heading says what the number is in
   one word, a lifter's word (Total, Each, Stack, Per side, Added, Assist), one line at every width; the exercise's
   sheet says what to enter in a few words and nothing more (V, 2026-11-14: explaining there confused more than it
   helped). */
// The sheet's words for a load mode; a mode not listed falls to the equipment's words.
const LOAD_LONG: Readonly<Record<string, string>> = {
  each: 'Weight of one dumbbell.',
  side: 'Plates on one side.',
  stack: 'Weight on the stack.',
  bw: 'Weight you add. 0 for bodyweight.'
};

/** What to enter in a lift's load column, in a few words: its sheet's words. */
export function loadLong(ex: ExerciseLike): string {
  if (ex.assist) return 'Assistance on the machine.';
  return (
    LOAD_LONG[loadMode(ex)] ||
    (ex.equip === 'barbell'
      ? 'Total weight, bar included.'
      : ex.equip === 'dumbbell'
        ? 'Weight of the dumbbell.'
        : ex.equip === 'machine' || ex.equip === 'cable'
          ? 'Total of the plates on it.'
          : 'Total weight.')
  );
}

/** A load column's heading, in a session and in All-Time Bests: what the number is, in a lifter's word, never its unit, since one column can hold two (a session drops Per from Per side under 360 px). */
export function loadColWord(ex: ExerciseLike): string {
  if (ex.assist) return 'Assist';
  const m = loadMode(ex);
  return m === 'bw' ? 'Added' : m === 'each' ? 'Each' : m === 'side' ? 'Per side' : m === 'stack' ? 'Stack' : 'Total';
}

/** A date written out: "Sat, Oct 24, 2026". */
export const fmtDateLong = (s: string): string =>
  fmtWith('l', { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric' }, s);

/** A session's best set, as a record is judged (bests.ts): the strongest by its score, or, where no score compares its loads, the heaviest, then the one of more reps. */
export function topSetOf(ex: ExerciseLike, x: Exposure): ExPoint | null {
  const by = scored(ex) ? (p: ExPoint): number => scoreOf(p.load, p.r) : (p: ExPoint): number => p.w;
  return everySet(x).reduce<ExPoint | null>((a, p) => {
    const d = a ? by(p) - by(a) : 1;
    return d > EPS_SAME || (a && d > -EPS_SAME && p.r > a.r) ? p : a;
  }, null);
}

/* What a lift's charts draw, on Stats and in its history sheet: a point a workout, its best set. Where a 1RM is said of
   the lift, and most of its workouts have one, the height is that estimate. Else it is weight and reps as one score,
   which has no unit a lifter knows, so the chart says the set in its place; and where no score compares its loads, the
   reps at the load it is on now. */
/** What a lift's charts draw (above): each workout's best set and its height, and whether the heights are its estimated 1RM. */
export function chartReads(exId: string): { est: boolean; reads: { x: Exposure; set: ExPoint; v: number }[] } {
  const ex = EX(exId),
    all = IDX().byEx[exId] || [];
  const est = estSaid(ex) && all.filter(x => x.best != null).length * 2 >= all.length,
    byScore = scored(ex),
    now = all.length ? all[all.length - 1].topW : 0;
  const reads = all.flatMap(x => {
    const set = byScore || Math.abs(x.topW - now) < EPS_SAME ? topSetOf(ex, x) : null;
    return set && set.r > 0
      ? [{ x, set, v: byScore ? ((est ? x.best : null) ?? scoreOf(set.load, set.r)) : set.r }]
      : [];
  });
  return { est, reads };
}

/* A lift's trend in words, the one line Stats, the coach, the workout and Pick for Me say it by (trend.ts): its word,
   the weeks, and the sets that show it. */
/** A lift's trend as said: "Up over 9 weeks: 185×8 to 195×9"; empty where nothing is said of it. */
export function trendLine(exId: string): string {
  const t = IDX().exStats[exId]?.trend;
  if (!t) return '';
  const ex = EX(exId),
    [a, z] = t.ends ?? [null, null];
  if (!t.word) {
    if (!t.max) return '';
    const [from, now] = t.max.map(w => loadLabel(ex, w)),
      unit = ex.bw ? '' : ` ${liftU(ex)}`;
    return from === now ? `Plan max ${now}${unit}` : `Plan max ${from} to ${now}${unit} over ${t.weeks} weeks`;
  }
  return a && z ? `${trendSaid(t)}: ${setShort(ex, a)} to ${setShort(ex, z)}` : trendSaid(t);
}

/* A lift can be in one workout as itself and as a variation that counts with it, and its record is one of the two's: a
   line that says who made it goes by the set, never by the first of them. */
/** The exercise of a workout that did lift `id` at the load and reps of `set`: the first whose working sets hold it, else the first of that lift. */
export function itemOfSet<
  X extends {
    exId: string;
    sets: readonly {
      w: number | null;
      r: number | string | null;
      warm?: boolean | undefined;
      drop?: boolean | undefined;
    }[];
  }
>(ex: readonly X[], id: string, set: { w: number; r: number } | null): X | undefined {
  const of = ex.filter(x => x.exId === id);
  const did = set
    ? of.find(x => x.sets.some(s => isMain(s) && Math.abs((+(s.w ?? 0) || 0) - set.w) < EPS && +(s.r ?? 0) === set.r))
    : undefined;
  return did || of[0];
}

/* The last 28 days, today included, and the 28 before: the one window for
   sessions and PRs on Today, the Stats tiles and Recent PRs. The 4
   weeks before are given only when the log covers all of them, so 2 days of
   a first month never read as a jump. Counted PRs only. */
/* The screens use recent4w; the suites reach for this one to check a window
   of their own. */
/** The counted PRs (the ones marked big) of the last days given. */
export function prsWithin(days: number): Pr[] {
  const from = addDays(today(), -days);
  return IDX().prs.filter(x => x.date >= from && x.big);
}
/* Muscles on target, as the map and Stats' Muscles both count them: of the muscles with a target (a tracked-only one has
   none, so it is in neither number), those whose weekly average meets it (metSt). */
/** The muscles with a target, and those of them on target, by the weekly average given. */
export function onTarget(avg: Readonly<Record<string, number>>): { n: number; of: number } {
  const tg = Object.values(muscleStatus(avg)).filter(x => x.st !== 'track');
  return { n: tg.filter(metSt).length, of: tg.length };
}
/** The lifts with a counted PR among the PRs given: a lift with three PRs in a window is one lift that moved, the count Today and Stats both show. */
export const liftsWithPR = (prs: readonly Pr[]): number => new Set(prs.map(p => p.exId)).size;
/** "lift" or "lifts" for a count of them, as the PR tiles say it. */
export const liftWord = (n: number): string => (n === 1 ? 'lift' : 'lifts');
/** Sessions and counted PRs in the last 4 weeks, and the lifts with one in the 4 before when the log covers them. */
export function recent4w(): { back: boolean; sess: number; prs: Pr[]; prsP: number } {
  // The window's days counted with today: RECENT_DAYS of them, and the RECENT_DAYS before.
  const d28 = addDays(today(), -(RECENT_DAYS - 1)),
    d56 = addDays(today(), -(2 * RECENT_DAYS - 1));
  const ss = sortedSessions();
  const first = ss[0];
  const back = !!first && first.date <= d56;
  const in28 = (d: string): boolean => d >= d28,
    in56 = (d: string): boolean => d >= d56 && d < d28;
  const P = IDX().prs.filter(p => p.big);
  return {
    back,
    sess: ss.filter(x => in28(x.date)).length,
    prs: P.filter(p => in28(p.date)),
    prsP: liftsWithPR(P.filter(p => in56(p.date)))
  };
}

/** The weight lifted in a week, to its day `upto` (0 Monday), or all of it. */
export function weekVolume(ws: string, upto?: number | null): number {
  const end = addDays(ws, upto == null ? SUNDAY : upto);
  let v = 0;
  for (const x of IDX().sessVol) if (x.date >= ws && x.date <= end) v += x.vol;
  return v;
}
/* This week so far against last week at the same point, so a Tuesday is
   never compared with a whole finished week. */
/** Weight lifted this week so far, last week to the same day and in full, and the change. */
export function tonnageNow(): { now: number; prev: number; prevFull: number; delta: number | null } {
  const cur = weekStart(today());
  const off = daysBetween(cur, today());
  const now = weekVolume(cur, off),
    prev = weekVolume(addDays(cur, -WEEK_DAYS), off),
    prevFull = weekVolume(addDays(cur, -WEEK_DAYS));
  return { now, prev, prevFull, delta: prev > 0 ? (now / prev - 1) * PERCENT : null };
}

/** The bodyweight's rate as the screens say it (trend.ts bodyRate), or why there is none yet: too few weigh-ins, or ones too scattered, to say (`early`), none lately (null). */
export function bwRate(): Line | 'early' | null {
  const ins = [...state.bodyweights].sort((a, b) => (a.date < b.date ? -1 : 1));
  const last = ins[ins.length - 1];
  if (!last || daysBetween(last.date, today()) > BODY.stale) return null;
  return bodyRate(ins, today()) ?? 'early';
}
/** Half the last digit the weekly rate shows (a tenth of a unit): less reads flat. */
const BW_FLAT = 0.05;
/** The bodyweight's weekly rate in words, in the scale's unit: "Down about 0.9 lb a week" with "give or take 0.3"; while
    its range still holds zero, a lift's own words, "No clear change", with "give or take 0.4 lb a week". */
export function bwRateSaid(r: Line): { rate: string; margin: string } {
  const inUnit = (pct: number): number => toDBody(((bwRef() ?? 0) * pct) / PERCENT) ?? 0;
  const v = inUnit(r.week),
    m = Math.max(Math.abs(inUnit(r.margin)), 2 * BW_FLAT);
  const margin = `give or take ${m.toFixed(1)}`,
    week = `${bodyU()} a week`;
  return Math.abs(r.week) <= r.margin || Math.abs(v) < BW_FLAT
    ? { rate: TREND_SAID.unclear, margin: `${margin} ${week}` }
    : { rate: `${v > 0 ? 'Up' : 'Down'} about ${Math.abs(v).toFixed(1)} ${week}`, margin };
}

/** A height kept in cm, as the lifter reads it: 5'10" with lb, 178 cm with kg. */
export function heightTxt(cm: number | null | undefined): string {
  if (cm == null) return '';
  if (appU() === 'kg') return `${Math.round(cm)} cm`;
  const i = Math.round(cm / IN);
  return `${Math.floor(i / FT_IN)}'${i % FT_IN}"`;
}

/* ---------- routines, as Plan reads them ---------- */

/** The routine Plan shows (ui.bRoutine), else the one in use. */
export function curRoutineB(): Routine {
  return state.routines.find(r => r.id === ui.bRoutine) || activeRoutine();
}
/** A plan item anywhere in the routines, with its routine, day and place, or null. */
export function findItem(uidv: string | undefined): { r: Routine; di: number; i: number; it: PlanItem } | null {
  for (const r of state.routines)
    for (let di = 0; di < r.days.length; di++) {
      const d = r.days[di];
      const i = d ? d.items.findIndex(x => x.uid === uidv) : -1;
      const it = d && i >= 0 ? d.items[i] : undefined;
      if (d && it) return { r, di, i, it };
    }
  return null;
}
/** What a lift's "Plan Max" is, by its field: every percent of its plan is of it, and about how much it is by the lift's best of late, or what to type where there is none. */
export function maxFillSaid(ex: ExerciseLike, plan: Plan): string {
  const fill = maxFill(ex.id, plan, today());
  return fill
    ? `Every percent is of this. About ${pctOf(MAX_START)}% of your best lately, ${fmtE(ex, fill.best)} ${liftU(ex)}.`
    : MAX_BLANK;
}
/** A new plan item for an exercise, at its default plan, its fields in the order normalize() writes them (no superset). */
export function newItem(exId: string): PlanItem {
  const { uid: _none, ...plan } = defPlan(exId);
  return { uid: uid(), exId, ...plan, ss: null };
}
/** Whether another routine already has this name, ignoring case and spaces at the ends. */
export const nameTaken = (nm: string, exceptId?: string): boolean =>
  state.routines.some(r => r.id !== exceptId && r.name.trim().toLowerCase() === nm.trim().toLowerCase());
/** Routines with no logged sessions that are empty or an exact copy of one before them, other than the one in use. */
export function routineClutter(): Routine[] {
  const used = new Set(state.sessions.map(x => x.routineId));
  const seen = new Set<string>();
  const out: Routine[] = [];
  for (const r of state.routines) {
    const sig = routineSig(r);
    const dup = seen.has(sig);
    seen.add(sig);
    if (r.id === state.activeRoutineId || used.has(r.id)) continue;
    if (routineEmpty(r) || dup) out.push(r);
  }
  return out;
}

/** The library's exercises a search, a muscle, a kind of equipment and a kind (common or less common) leave, by name; archived ones never. */
export function libFiltered(q: string | null | undefined, m: string, e: string, kind: string | false): Exercise[] {
  const t = (q || '').toLowerCase().trim();
  return state.exercises
    .filter(
      x =>
        !x.archived &&
        (!t || nameMatch(x.name, t, ML[x.primary])) &&
        (!m || x.primary === m || x.secondary.includes(m)) &&
        (!e || x.equip === e) &&
        (!kind || (kind === 'rare' ? x.rare : isCommon(x)))
    )
    .sort((a, b) => a.name.localeCompare(b.name));
}

/* ---------- where the cycle stands: cycleStateIn in pick.ts ---------- */

/** The timed sessions the average session needs (a convention). */
const AVG_SESSIONS = 3;

/* Session length measured from Start to Finish. Sessions logged for a past
   date, left open over six hours, or shorter than a minute are not timed. */
/** The average session in the last 4 weeks, in minutes, from 3 timed sessions or more, with the plan's for the same days, or null. */
export function sessionLength(): { avg: number; n: number; plan: number | null } | null {
  const from = addDays(today(), -RECENT_DAYS);
  const R = activeRoutine();
  const ss = state.sessions.filter(x => x.date >= from && x.durMin);
  // An average of one is not an average: shown from AVG_SESSIONS timed sessions.
  if (ss.length < AVG_SESSIONS) return null;
  const avg = Math.round(ss.reduce((a, x) => a + (x.durMin || 0), 0) / ss.length);
  const pl = ss
    .filter(x => x.routineId === R.id)
    .map(x => {
      const d = R.days[sessDayIdx(R, x)];
      return d ? dayMinutes(d, x.light || x.deload) : 0;
    })
    .filter(x => x > 0);
  return { avg, n: ss.length, plan: pl.length ? Math.round(pl.reduce((a, b) => a + b, 0) / pl.length) : null };
}

/* ---------- bests and goals, as Stats and the session say them ---------- */

/* A lift's heaviest set, in the words the bests board uses, so nothing new is
   invented and the two always read alike (V: "is it easy to see what your
   PR was during a today session"). "Heaviest" rather than "PR": in this app a
   PR is a record the moment it is set, while this is the standing best. The
   date is dropped when the heaviest set was the lift's last session, since
   the Last line beside it already carries that date. upTo reads it as of a
   past workout's date. */
/** "Heaviest 225×5, Oct 3": a lift's heaviest set, or '' before one. */
export function bestLine(exId: string, upTo?: string): string {
  const r = allTimeBests(exId, upTo);
  if (!r || !r.heavy) return '';
  const ex = r.ex;
  const exps = (IDX().byEx[exId] || []).filter(x => !upTo || x.date <= upTo);
  const last = exps[exps.length - 1];
  // Its year when not this one, as the board says it.
  const when = last && r.heavy.date === last.date ? '' : `, ${fmtDate(r.heavy.date)}`;
  return `Heaviest ${setShort(ex, r.heavy.p)}${loadNote(ex)}${when}`;
}

/** "Best 230×8, Oct 20": a lift's best set, as All-Time Bests has it, with its date; empty with nothing logged. */
export function bestSetLine(exId: string): string {
  const r = allTimeBests(exId);
  return r && r.top ? `Best ${setShort(r.ex, r.top.p)}${loadNote(r.ex)}, ${fmtDate(r.top.date)}` : '';
}

/* A goal is a load for a number of reps (225 x 5), as lifters say it. Where
   it stands: reached when a working set matched it (that load or more, those
   reps or more); otherwise the best estimate from the last 12 weeks against
   what the goal takes done to failure, by the same estimate the targets use
   (fitE), so a goal at any reps compares with sets at any reps. No
   date to reach it (V: guide, do not predict); on a lift whose estimate
   is a load anyone lifts, the gap is said as a load as well (goalLine). */
/** Where a lift's goal stands: the goal, the date a set reached it, how close the best estimate of 12 weeks is, and whether a weigh-in is missing; null with no goal. */
export function goalState(exId: string): {
  g: { w: number; r: number };
  hit: string | null;
  pct: number | null;
  cur: number | null;
  need: number | null;
  /** Whether `cur` comes from a set of few enough reps to state a 1RM from (E1_MAX_REPS). */
  stated: boolean;
  noBw: boolean;
} | null {
  const ex = EX(exId);
  const g0 = ex && ex.goal;
  if (!g0 || !goalOk(ex)) return null;
  // Set in the other unit, the goal is the load of this unit's equipment it reads as (loadReadIn): 100 kg is 220 lb.
  const g = { w: loadReadOf(ex, g0.w, ex.goalU), r: g0.r };
  // Since a new machine or gym (liftRead): a goal reached at another machine is not reached here.
  const exps = liftRead(exId);
  const bw = bwRefLoad(ex);
  // With no weigh-in a bodyweight lift has no load to compare: say so rather than a number read from the added load alone.
  const noBw = !!ex.bw && !((bwRef() ?? 0) > 0);
  /* Read on the other unit's equipment a goal can read heavier than it was set (225 lb reads 102.5 kg), so a set at it as
     set reaches it too: a change of unit never takes a goal reached away. */
  const reach = Math.min(g0.w, g.w) - EPS_SAME;
  let hit: string | null = null;
  for (const x of exps) {
    if (everySet(x).some(p => p.w >= reach && p.r >= g.r)) {
      hit = x.date;
      break;
    }
  }
  const need = fitE(g.w + bw, g.r, 0);
  const from = addDays(today(), -WEEK_DAYS * BEST_WEEKS);
  // Every set of the last BEST_WEEKS weeks, a lighter day's and a deload's too, by weight and reps alone as the bests read them.
  const best = bestFit(exps.filter(x => x.date >= from).flatMap(everySet), () => 0);
  const cur = best?.est ?? null;
  const pct = !noBw && need && cur ? Math.min(PERCENT, (cur / need) * PERCENT) : null;
  return { g, hit, pct, cur, need, stated: !!best && best.set.r <= E1_MAX_REPS, noBw };
}
/** A goal in words: "225 lb × 5", in the lift's own frame (its load entered in `u`, the lift's goal's unit unless given). */
export function goalWords(
  ex: ExerciseLike,
  g: { w: number; r: number },
  u: Unit | null | undefined = ex.goalU
): string {
  return `${loadLabel(ex, loadReadOf(ex, g.w, u))}${ex.bw ? '' : ' ' + liftU(ex)}${loadNote(ex)} × ${g.r}`;
}

/* ---------- Volume by region: what it reads ---------- */

/** The weeks Muscles averages: picked this visit, else as remembered on this phone, else REGION_WK_DEFAULT. */
export function regionWk(): number {
  const v: unknown = ui.regionWk != null ? ui.regionWk : prefGet(REGION_KEY);
  const n = v == null ? REGION_WK_DEFAULT : +String(v);
  return REGION_WKS.some(x => x[0] === n) ? n : REGION_WK_DEFAULT;
}

/** What By region draws from, and how it says so. */
interface RegionSrc {
  src: Readonly<Record<string, number>> & { readonly _mix?: Readonly<Record<string, boolean>>; readonly _ff?: boolean };
  n?: number;
  label: string;
  /** The average's name on the card ("4-week average"), the label then in its tip; absent where the label is the name. */
  short?: string;
  back?: boolean;
  week?: boolean;
  noFull?: boolean;
  old?: boolean;
  first?: boolean;
  end?: string;
  empty?: boolean;
}
/* Volume section, "By Region" mode: the balance radar and its table, the
   first view of Volume (V). It reads what you logged and nothing else (V:
   the routine's plan, read until a full week was logged, made every new
   person look behind): your recent average, else this week so far, else
   your last trained weeks however long ago, so the chart is always drawn
   from real sets (V: a blank card read as the chart being gone). With no sessions at all it still draws, empty, with the
   target ring. The chart and the table use this one source. */
/** The hard sets By region reads: the average of the weeks picked, else this week, else the last weeks trained. */
export function regionSrc(): RegionSrc {
  const n = regionWk();
  const avg = avgWeeks(n);
  if (avg)
    return {
      src: avg,
      n,
      back: avg._back,
      short: `${avg._weeks}-week average`,
      label:
        avg._missed || avg._light || avg._rest
          ? `your average over ${avgWeeksTxt(avg)}`
          : avg._weeks < n && avg._ff
            ? avgWeeksTxt(avg)
            : `your ${avg._weeks}-week average`
    };
  const I = IDX(),
    cur = weekStart(today());
  const wk = I.weekSets[cur] || {};
  if (MK.some(m => (wk[m] || 0) > 0)) return { src: wk, n, label: 'this week so far', week: true, noFull: true };
  const has = (w: string): boolean => {
    const x = I.weekSets[w];
    return !!x && MK.some(m => (x[m] || 0) > 0);
  };
  const ff = avgFirstWeek();
  const all = Object.keys(I.weekSets)
    .filter(w => w < cur && has(w))
    .sort();
  const full = all.filter(w => !ff || w >= ff);
  // With no full week, the first week (back, after a break: logStart) alone, not weeks before the break.
  const wks = (full.length ? full : all.filter(w => !ff || w >= addDays(ff, -WEEK_DAYS))).slice(-n);
  const lastWk = wks[wks.length - 1];
  if (lastWk) {
    const out = weeksAvg(wks);
    const end = addDays(lastWk, SUNDAY);
    return {
      src: out,
      n,
      label: full.length
        ? `your last ${wks.length === 1 ? 'trained week' : wks.length + ' trained weeks'}, to ${fmtDate(end)}`
        : `your first week${logBack() ? ' back' : ''}, to ${fmtDate(end)}`,
      old: !!full.length,
      first: !full.length,
      back: logBack(),
      end
    };
  }
  return { src: {}, label: '', empty: true };
}

/* ---------- size check ---------- */

/** A tape site's row: its muscles, the two measurements' dates and change, and the hard sets a week its muscles got
    in the weeks trained between them (`weeks`) of the weeks between them (`span`). */
interface SizeRow {
  k: string;
  mus: readonly string[];
  from: string;
  to: string;
  d: number;
  sets: number;
  weeks: number;
  span: number;
}

/** Each tape site measured TAPE_WEEKS.from to TAPE_WEEKS.to weeks apart: the change, the stretch, and the hard sets a week its muscles got in between. */
export function sizeRows(): SizeRow[] {
  const ms = [...state.measurements].sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0));
  const I = IDX();
  const out: SizeRow[] = [];
  const at = (m: Measurement, k: string): number => {
    const v = rec(m)?.[k];
    return typeof v === 'number' ? v : 0;
  };
  const pair = (k: string): { b: Measurement; L: Measurement } | null => {
    const has = ms.filter(m => at(m, k) > 0);
    const L = has[has.length - 1];
    if (has.length < 2 || !L) return null;
    const b = has.find(
      m =>
        daysBetween(m.date, L.date) >= WEEK_DAYS * TAPE_WEEKS.from &&
        daysBetween(m.date, L.date) <= WEEK_DAYS * TAPE_WEEKS.to
    );
    return b ? { b, L } : null;
  };
  for (const [k, mus] of SIZE_MAP) {
    const pr = pair(k);
    if (!pr) continue;
    const { b, L } = pr;
    let weeks = 0,
      span = 0,
      sum = 0;
    for (let wk = weekStart(b.date); wk <= weekStart(L.date); wk = addDays(wk, WEEK_DAYS)) {
      span++;
      const ws = I.weekSets[wk];
      if (!ws) continue;
      const v = mus.reduce((a, m) => a + (ws[m] || 0), 0);
      weeks++;
      sum += v;
    }
    out.push({ k, mus, from: b.date, to: L.date, d: at(L, k) - at(b, k), sets: weeks ? sum / weeks : 0, weeks, span });
  }
  return out;
}

/* What a tape row's muscles got between its two measurements. Like every weekly average (avgWeeksIn), it is
   per week trained, and when weeks went untrained it says so ("10 hard sets a week" over three weeks trained of
   seven would read as seven weeks of it). */
/** The hard sets a week a tape row's muscles got, with the weeks trained of the weeks between when any went untrained. */
export function sizeWhat(r: Pick<SizeRow, 'weeks' | 'span' | 'sets' | 'mus'>): string {
  if (!r.weeks) return 'no logged training in between';
  const base = `${hardSets(r.sets)} a week for ${andList(r.mus.map(m => ML[m] || m))}`;
  return r.weeks < r.span
    ? `${base}, in the ${r.weeks} week${r.weeks === 1 ? '' : 's'} you trained of ${r.span}`
    : base;
}

/* ---------- what is planned on a date (Today, the week bar and the calendar) ---------- */

/* The cycle day that falls on each date from today on. After a session the
   calendar walks the cycle one day per day, rest days included; a missed day
   waits (Today offers the next training day, whatever the date). A rest day
   taken (Take a Break, or a rest week an older build marked) holds the cycle where
   it is: its date has no day, and the day after it goes on where the cycle
   stood, as the lifter's next session will (329's look-ahead, V 2026-10-25:
   "do what is sensible"). A workout skipped today moves the cycle on today, so
   the next one is ready now. */
/** The cycle's day index on each of the next `days` dates (a cycle routine), none on a rest day, the cycle held through it. */
export function cycleProjection(R: Routine, days?: number): Record<string, number> {
  const n = R.days.length;
  const t = today();
  const cs = cycleState(R);
  const out: Record<string, number> = {};
  let idx: number, start: string;
  if (cs.lastDate === t && !cs.skipped) {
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
    if (restDay(d)) continue;
    out[d] = idx;
    idx = (idx + 1) % n;
  }
  return out;
}

/** A routine's day planned on a date: its index and the day. */
export interface PlannedDay {
  di: number;
  day: Day;
}
/* What is planned on each date of this week: {di, day}, or nothing for a
   past day of a cycle. */
/** This week's planned day on each of its dates. */
export function weekPlan(R: Routine): Record<string, PlannedDay> {
  const cur = weekStart(today());
  const out: Record<string, PlannedDay> = {};
  if (R.schedule === 'weekly') {
    for (let i = 0; i < WEEK_DAYS; i++) {
      // A fixed-weekday routine's day is the date's weekday, wherever the lifter's week starts.
      const d = addDays(cur, i),
        di = dayOfWeek(d),
        day = R.days[di];
      // A rest day plans nothing, as a rest week does.
      if (day && !restDay(d)) out[d] = { di, day };
    }
    return out;
  }
  // A week from tomorrow at the latest, where the projection starts after a session today.
  const pj = cycleProjection(R, WEEK_DAYS + 1);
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
export function weekSlots(R: Routine): WeekSlot[] {
  if (R.schedule !== 'weekly') return [];
  const cur = weekStart(today());
  const plan = weekPlan(R);
  // A workout skipped is not owed this week: it has no slot, so it is neither offered nor missed.
  const sk = weekSkipped(R);
  const out: WeekSlot[] = [];
  for (let i = 0; i < WEEK_DAYS; i++) {
    const p = plan[addDays(cur, i)];
    if (!p) continue;
    for (const part of dayParts(p.day))
      if (!sk.has(`${p.di}:${part}`)) out.push({ di: p.di, part, day: dayWorkout(p.day, part), doneOn: null });
  }
  const end = addDays(cur, WEEK_DAYS - 1);
  const mine = state.sessions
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
export function weekSkipped(R: Routine): Set<string> {
  const out = new Set<string>();
  if (R.schedule !== 'weekly') return out;
  const cur = weekStart(today());
  for (const k of skipsIn(state.breaks, R.id, cur, addDays(cur, SUNDAY))) {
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
function weekOffer(R: Routine, wd: number): { di: number; part: 1 | 2; kind: 'behind' | 'today' | 'ahead' } | null {
  const slots = weekSlots(R);
  const todo = slots.filter(x => !x.doneOn);
  // Earlier and later in the lifter's week, which can start on any day.
  const from = weekFrom(),
    at = (di: number): number => weekPlace(di, from);
  const behind = todo.find(x => at(x.di) < at(wd));
  if (behind) return { di: behind.di, part: behind.part, kind: 'behind' };
  const mine = todo.find(x => x.di === wd);
  if (mine) return { di: wd, part: mine.part, kind: 'today' };
  // A rest day with nothing behind keeps its card; today's workout skipped moves on as one done would.
  const skippedToday = [...weekSkipped(R)].some(k => k.startsWith(`${wd}:`));
  if (!slots.some(x => x.di === wd) && !skippedToday) return null;
  const next = todo.find(x => at(x.di) > at(wd));
  return next ? { di: next.di, part: next.part, kind: 'ahead' } : null;
}
/* The workout Today offers with none picked, one rule for every screen that names it: the card, the line under Today
   that says a hidden Workout preview has something to show, and Stats' Next session. On a fixed-weekday routine the
   week's workout due (weekOffer: one still to do, else today's, else the next), outside a rest week; else today's
   weekday; on a cycle, its next day. */
/** The day Today offers with none picked (above), the workout of it, and why when it is the week's due one. */
export function offeredDay(R: Routine): { di: number; part: 1 | 2; offer: ReturnType<typeof weekOffer> } {
  const wd = dayOfWeek(today());
  if (R.schedule !== 'weekly') return { di: R.days.length ? cycleState(R).next : 0, part: 1, offer: null };
  const offer = isRestWeek(weekStart(today())) ? null : weekOffer(R, wd);
  return { di: offer ? offer.di : wd, part: offer ? offer.part : 1, offer };
}

/** The next day due that holds lift `exId`, in the order Today offers the days (offeredDay): on a fixed-weekday routine
    outside a rest week, this week's workouts still to do, earliest first, then next week's from its first day; else from
    the day Today offers, round the routine. */
export function nextDueWith(R: Routine, exId: string): Routine['days'][number] | null {
  const has = (d: Routine['days'][number] | undefined): boolean =>
    !!d && !d.rest && d.items.some(it => it.exId === exId);
  const n = R.days.length;
  if (!n) return null;
  if (R.schedule === 'weekly' && !isRestWeek(weekStart(today()))) {
    const from = weekFrom(),
      at = (di: number): number => weekPlace(di, from);
    const todo = [
      ...new Set(
        weekSlots(R)
          .filter(x => !x.doneOn)
          .map(x => x.di)
      )
    ].sort((a, b) => at(a) - at(b));
    const due = todo.map(di => R.days[di]).find(has);
    const first = R.days
      .map((d, di) => ({ d, di }))
      .sort((a, b) => at(a.di) - at(b.di))
      .find(x => has(x.d));
    return due || (first ? first.d : null);
  }
  const start = offeredDay(R).di;
  for (let k = 0; k < n; k++) {
    const d = R.days[(start + k) % n];
    if (has(d)) return d;
  }
  return null;
}

/** This week's days ahead on a fixed-weekday routine whose every workout was done on another day, each with the workouts
    and the day they were done, as the bar reads them (weekSlots): This week and the calendar say so rather than offer them
    again (not "Legs B, planned" under the bar's "Legs B, done Wed"). */
export function doneElsewhere(): Record<string, { name: string; on: string }[]> {
  const R = activeRoutine();
  const cur = weekStart(today());
  const out: Record<string, { name: string; on: string }[]> = {};
  if (R.schedule !== 'weekly' || isRestWeek(cur)) return out;
  const slots = weekSlots(R);
  for (let i = 0; i < WEEK_DAYS; i++) {
    const d = addDays(cur, i);
    const mine = slots.filter(x => x.di === dayOfWeek(d));
    if (d > today() && mine.length && !sessionsOn(d).length && mine.every(x => x.doneOn && x.doneOn !== d))
      out[d] = mine.map(x => ({ name: x.day.name, on: x.doneOn || '' }));
  }
  return out;
}

/* Looking ahead (329, V 2026-10-20: "future days, and the coming weeks and
   months, show the planned workout, and a tap opens it"): what the routine
   in use plans on each date after today up to a date, by weekday on a weekly
   routine, and on a cycle by walking it from today as the week bar does
   (cycleProjection: every day in turn, rest days included, as if each were
   done). A rest day taken ahead plans nothing, and a cycle waits through
   it. */
/** The routine in use's planned day on each date from tomorrow to `to`, rest days taken left out. */
export function planAhead(to: string): Record<string, PlannedDay> {
  const R = activeRoutine();
  const t = today();
  const out: Record<string, PlannedDay> = {};
  const n = to > t ? daysBetween(t, to) : 0;
  if (!n || !R.days.length) return out;
  const pj = R.schedule === 'weekly' ? null : cycleProjection(R, n + 2);
  for (let k = 1; k <= n; k++) {
    const d = addDays(t, k);
    if (restDay(d)) continue;
    const di = pj ? pj[d] : dayOfWeek(d);
    const day = di == null ? undefined : R.days[di];
    if (di != null && day) out[d] = { di, day };
  }
  return out;
}

/* A lift's machines by name (V, 2026-11-15: "a list of all my frequently used machines ... The dates will get confusing
   for people cuz u basically have to remember what machine u used"). A name the lifter gave a machine is how every screen
   says it; a machine with none is said by its last session ("Nov 7 · 140 lb × 10"). A machine marked new in the session
   in progress gets the session's own id as its key once saved (machineKeys), so a name given before then is kept under
   that id. */
/** The key the session in progress gives a machine it marks new (an edit's, the session's own); null with none open. */
export function newMachineKey(): string | null {
  const d = state.draft;
  return d ? d.editingId || d.id || null : null;
}

/* A lift's machine added in the session in progress and not saved yet: a workout marks the lift new (NEW_MACHINE); an
   edit puts the session on its own key, which is new while no session of the lift is on it. Its name is kept under the
   key it will have (newMachineKey). */
/** Whether the session in progress has lift `exId` on a machine added in it and not saved yet (above). */
export function pendingMachine(exId: string): boolean {
  const d = state.draft;
  const k = d ? draftMachine(exId) : null;
  if (k === NEW_MACHINE) return true;
  return !!d && !!d.editingId && k === d.editingId && !liftMachines(exId).some(x => x.key === k);
}

/* A machine is added only beside another the lift was done on, and only as one it has not got: a lift never done, or
   the edit of its only session, has one machine, the one in use, named by its pencil; while one added is not saved,
   there is no second; and in an edit a machine added takes the session's own key, so where that key is a machine of
   the lift already (the session began it) one added would be that machine again. */
/** Whether the Machine sheet offers to add a machine for lift `exId` in the session in progress (above). */
export function canAddMachine(exId: string): boolean {
  const d = state.draft;
  if (!d || pendingMachine(exId)) return false;
  const ed = d.editingId;
  if (!(IDX().byEx[exId] || []).some(x => x.sid !== ed)) return false;
  // Nor where that key's machine was joined with another: one added under it would count as that one.
  return !ed || (!liftMachines(exId).some(x => x.key === ed) && machineOf(storedEx(exId), ed) === ed);
}

/** The names of a lift's machines it has: those it was done on, and the one the session in progress marks new (a name
    kept from a workout discarded is no machine's, so it is never offered or said). */
function machineNamesOf(e: Exercise): Record<string, string> {
  if (!e.machines) return {};
  const has = new Set(liftMachines(e.id).map(x => x.key));
  const pend = newMachineKey();
  if (pend) has.add(pend);
  const out: Record<string, string> = {};
  for (const [k, v] of Object.entries(e.machines || {})) if (has.has(k)) out[k] = v;
  return out;
}

/** A lift's record as stored, or undefined where the log has none. */
const storedEx = (exId: string): Exercise | undefined => state.exercises.find(x => x.id === exId);
/** The name the lifter gave one of a lift's machines (NEW_MACHINE: the one the session in progress marks new), or null. */
export function machineName(exId: string, key: string): string | null {
  const e = state.exercises.find(x => x.id === exId);
  const k = key === NEW_MACHINE ? newMachineKey() : key;
  return (k && e && e.machines && e.machines[k]) || null;
}

/* A name is one machine's of a lift: typed again it is either that machine or one that needs a name of its own, and the
   lifter says which (V, 2026-12-22). The app only ever matches the whole name, and never joins two by itself. */
/** The key of lift `exId`'s machine named `name`, other than `but`, or null. */
export function machineNamed(exId: string, name: string, but: string): string | null {
  const n = name.toLowerCase();
  const own = but === NEW_MACHINE ? newMachineKey() : but;
  return (
    (n && liftMachines(exId).find(x => x.key !== own && machineName(exId, x.key)?.toLowerCase() === n)?.key) || null
  );
}
/** The machines the lifter joined with machine `key` of lift `exId`: each one's key and what it is called, its name or the day it was begun. */
export function machinesJoined(exId: string, key: string): { key: string; said: string }[] {
  return Object.entries(storedEx(exId)?.machineIs ?? {})
    .filter(([, to]) => to === key)
    .map(([k]) => {
      const from = state.sessions.find(q => q.id === k);
      return { key: k, said: machineName(exId, k) ?? (from ? `One begun ${fmtDate(from.date)}` : 'The first one') };
    });
}

/** The workouts machine `key` of lift `exId` has, with those of the ones joined with it. */
export const machineWorkouts = (exId: string, key: string): number =>
  (IDX().byEx[exId] || []).filter(x => x.mk === key).length;

/** How the lifter set one of a lift's machines (seat 4, wide handle; NEW_MACHINE: the one the session in progress marks
    new), or null. */
export function machineSetup(exId: string, key: string): string | null {
  const e = state.exercises.find(x => x.id === exId);
  const k = key === NEW_MACHINE ? newMachineKey() : key;
  return (k && e && e.machineSet && e.machineSet[k]) || null;
}

/* A lift's machines as a file names them (the CSV's machine column, which import reads back): by the name the lifter
   gave one, else by the day it was first used, as the Machine sheet says a machine with no name by a day; each label the
   lift's alone, a second of the same name or day taking "-2". */
/** Each of lift `exId`'s machines by key, with its label in a file (above), in the order first used. */
export function machineLabels(exId: string): Map<string, string> {
  const e = state.exercises.find(x => x.id === exId);
  const out = new Map<string, string>();
  const used = new Set<string>();
  for (const x of IDX().byEx[exId] || []) {
    if (out.has(x.mk)) continue;
    const base = (e && e.machines && e.machines[x.mk]) || x.date;
    let label = base;
    for (let n = 2; used.has(label); n++) label = `${base}-${n}`;
    used.add(label);
    out.set(x.mk, label);
  }
  return out;
}
/** Whether a file's machine label is a day, as one with no name is written (machineLabels): not a name to give it. */
export const isDayLabel = (label: string): boolean => /^\d{4}-\d{2}-\d{2}(-\d+)?$/.test(label);

/** The quick picks offered when a machine is named. */
const MACHINE_CHOICES = 6;
/** Names given to machines on other lifts, the most used first and then in order, without those this lift has (so a
    brand typed once, Hammer Strength, is one tap on the next lift); MACHINE_CHOICES at most. */
export function machineNameChoices(exId: string): string[] {
  const e0 = state.exercises.find(x => x.id === exId);
  const here = new Set(Object.values(e0 ? machineNamesOf(e0) : {}).map(n => n.toLowerCase()));
  const count = new Map<string, { name: string; n: number }>();
  for (const e of state.exercises)
    if (e.id !== exId)
      for (const name of Object.values(machineNamesOf(e))) {
        const k = name.toLowerCase();
        if (here.has(k)) continue;
        const c = count.get(k);
        if (c) c.n++;
        else count.set(k, { name, n: 1 });
      }
  return [...count.values()]
    .sort((a, b) => b.n - a.n || a.name.localeCompare(b.name))
    .slice(0, MACHINE_CHOICES)
    .map(c => c.name);
}
