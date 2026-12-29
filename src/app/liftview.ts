/* What a lift's own page shows of it: which of its machines, and what its chart draws there, a point a workout. Its page
   (liftpage.ts) and its chart (graphs.ts) read this one reading, so a number on the page is the chart's. One line is one
   machine's: a weight on another says nothing of this one. */

import { html, nothing } from 'lit-html';
import type { ExPoint, Exposure } from './model';
import { onMachine } from './model';
import { IDX, exOn, machineKey, fmtWOf, liftU, listLabel, scored, toDApp, tonnage } from './live';
import { estSaid, loadNote } from './loads';
import { lighter, scoreOf } from './formulas';
import { ui, state } from './store';
import { fmtE, setShort, setsFromTo, topSetOf } from './display';
import { fmtDate } from './format';
import { isWork } from './setkinds';
import { EPS_SAME, WEEK_DAYS, addDays, today } from './util';
import { LINE } from './trend';
import type { LoggedSet } from './types';
import { rangeKey } from './view';
import type { Part } from './view';

/** What a lift's chart can draw of each workout: its best set, its heaviest weight, all its reps, or all it lifted. */
export type LiftWhat = 'best' | 'heavy' | 'reps' | 'lifted';
/** A workout as a lift's chart draws it: its height, and the set that made it. */
interface LiftPoint {
  x: Exposure;
  set: ExPoint;
  v: number;
}
/** What a lift's chart draws (chartReads): what its best set is read by, whether its heights are numbers a lifter knows, each workout's point, and a point in words. */
export interface LiftReads {
  by: 'estimate' | 'reps' | 'strength';
  numbers: boolean;
  points: LiftPoint[];
  said(p: LiftPoint): string;
}

/** The machine of a lift its page shows: the one picked there, else the one it was last done on. */
export function liftMachineShown(exId: string): string {
  const all = IDX().byEx[exId] ?? [],
    picked = ui.liftMk?.[exId];
  return picked && all.some(x => x.mk === picked) ? picked : (all[all.length - 1]?.mk ?? machineKey(exId));
}

/** The sets of a workout that moved a lift, its drop sets too, as logged. */
const workOf = (x: Exposure, exId: string): LoggedSet[] =>
  (state.sessions.find(s => s.id === x.sid)?.ex ?? []).filter(b => b.exId === exId).flatMap(b => b.sets.filter(isWork));

/* A workout's best set, by what says it best. Where a 1RM is said of the lift, and most of its workouts have one, its
   height is that estimate. On the lifter's own body, or where no score compares its loads (a hold), it is the reps or
   seconds, at the load it is on now. Else it is weight and reps as one score, which has no unit a lifter knows, so its
   point is said as the set. */
/** What a lift's chart draws on machine `mk` (above), each workout by `what`. */
export function chartReads(exId: string, mk = liftMachineShown(exId), what: LiftWhat = 'best'): LiftReads {
  const ex = exOn(exId, mk),
    all = onMachine(IDX().byEx[exId] ?? [], mk),
    own = !!ex.bw && all.every(x => Math.abs(x.topW) < EPS_SAME),
    est = estSaid(ex) && all.filter(x => x.best != null).length * 2 >= all.length,
    byScore = scored(ex) && !own,
    now = all[all.length - 1]?.topW ?? 0,
    by = est ? 'estimate' : byScore ? 'strength' : 'reps',
    u = ` ${liftU(ex)}${loadNote(ex)}`,
    s = ex.timed ? 's' : ' reps';
  const at = (f: (x: Exposure, set: ExPoint) => number): LiftPoint[] =>
    all.flatMap(x => {
      const set = topSetOf(ex, x);
      return set && set.r > 0 ? [{ x, set, v: f(x, set) }] : [];
    });
  switch (what) {
    case 'heavy':
      return {
        by,
        numbers: true,
        points: at(x => +fmtWOf(ex, x.topW)),
        said: p => listLabel(ex, p.x.topW, null, true)
      };
    case 'reps':
      return {
        by,
        numbers: true,
        points: at(x => workOf(x, exId).reduce((n, q) => n + Number(q.r), 0)),
        said: p => `${p.v}${s}`
      };
    case 'lifted':
      return {
        by,
        numbers: true,
        points: at(x => Math.round(toDApp(workOf(x, exId).reduce((n, q) => n + tonnage(ex, q, x.date), 0)) ?? 0)),
        said: p => `${p.v.toLocaleString()} ${state.settings.unit}`
      };
    default:
      return {
        by,
        numbers: by !== 'strength',
        points: at((x, set) =>
          est ? +fmtE(ex, x.best ?? scoreOf(set.load, set.r)) : byScore ? scoreOf(set.load, set.r) : set.r
        ).filter(p => byScore || est || Math.abs(p.x.topW - now) < EPS_SAME),
        said: p => (est ? `${p.v}${u}` : setShort(ex, p.set))
      };
  }
}

/* A fact in the lifter's own sets, never a verdict the app isn't sure of: "Up" only where the lift's trend says so, with
   the sets it goes by; any other lift, its first and its latest best set since its last long break. Doing worse is said
   where something can be done about it, on the card of what is next. */
/** A lift's first and latest best set since its last long break, lighter weeks aside, as its chart draws them. */
function firstLast(exId: string, mk: string): readonly [LiftPoint, LiftPoint, number] | null {
  const { points } = chartReads(exId, mk),
    since = points.slice(Math.max(0, points.map(p => !!p.x.lbr).lastIndexOf(true))),
    full = since.filter(p => !lighter(p.x)),
    of = full.length ? full : since;
  return of.length ? [of[0], of[of.length - 1], of.length] : null;
}
/** The workouts of a lift before its first and latest sets say anything: two are a start and a day. */
const GAIN_FROM = 3;
/* Reps alone are read as the strength they show, so 3 pull-ups to 6 stands with a squat that gained as much and not at
   twice as strong. A hold's seconds say no strength: it is named after the lifts that do. */
/** How much stronger a lift's latest best set is than its first, as a share of the first: what the row that names both shows. */
export function gainShown(exId: string): number {
  const mk = liftMachineShown(exId),
    ends = firstLast(exId, mk);
  if (!ends || ends[2] < GAIN_FROM || exOn(exId, mk).timed) return 0;
  const byReps = chartReads(exId, mk).by === 'reps',
    [a, z] = [ends[0], ends[1]].map(p => (byReps ? scoreOf(1, p.v) : p.v));
  return a > 0 ? z / a - 1 : 0;
}
/** How far a lift has come on machine `mk`, as its page and Stats' Strength say it. */
export function cameSaid(exId: string, mk = liftMachineShown(exId)): Part {
  const all = IDX().byEx[exId] ?? [],
    ex = exOn(exId, mk),
    t = IDX().exStats[exId]?.trend;
  const up = all[all.length - 1]?.mk === mk && t?.word === 'up',
    rose = (sets: readonly [ExPoint, ExPoint]): Part => html`<span class="up3">Up</span> · ${setsFromTo(ex, sets)}`;
  if (up && t.ends) return rose(t.ends);
  const [a, z] = firstLast(exId, mk) ?? [null, null];
  // Up, with no two sets of the last weeks that show it (the sets after the first gained the reps): its first and latest where those do, else the word alone, never a pair that reads as a fall.
  if (up)
    return a && z && z.v > a.v + EPS_SAME
      ? rose([a.set, z.set])
      : html`<span class="up3">Up</span> over ${t.weeks} weeks`;
  if (!a || !z) return nothing;
  const to = setShort(ex, z.set);
  if (a === z) return `${to} on ${fmtDate(z.x.date)}`;
  return setShort(ex, a.set) === to ? `${to}, same as ${fmtDate(a.x.date)}` : setsFromTo(ex, [a.set, z.set]);
}

/** What a lift's chart can show, in order: a weight only where one was ever used, and what was lifted only where it is a weight. */
export function liftWhats(exId: string, mk = liftMachineShown(exId)): LiftWhat[] {
  const ex = exOn(exId, mk),
    loaded = onMachine(IDX().byEx[exId] ?? [], mk).some(x => Math.abs(x.topW) > EPS_SAME);
  return [
    'best',
    ...(loaded ? (['heavy'] as const) : []),
    'reps',
    ...(ex.timed || !scored(ex) ? [] : (['lifted'] as const))
  ];
}
/** What a lift's chart shows: the one picked this visit, where the lift has it. */
export function liftWhatShown(exId: string, mk = liftMachineShown(exId)): LiftWhat {
  return liftWhats(exId, mk).find(w => w === ui.liftWhat) ?? 'best';
}
/** What a lift's chart shows, by name. */
export function whatWord(exId: string, mk: string, what: LiftWhat): string {
  const ex = exOn(exId, mk);
  if (what === 'heavy') return ex.assist ? 'Least Help' : 'Heaviest Weight';
  if (what === 'reps') return ex.timed ? 'Total Seconds' : 'Total Reps';
  if (what === 'lifted') return 'Weight Lifted';
  const { by } = chartReads(exId, mk);
  return by === 'estimate' ? 'Best Estimate' : by === 'strength' ? 'Best Set' : ex.timed ? 'Longest Hold' : 'Most Reps';
}

/** The chart of a lift's page, as its range is kept (rangeKey). */
export const LIFT_CHART = 'ex';
/** The ranges it can show, each its key, its name and its weeks. */
export const LIFT_RANGES: readonly (readonly [string, string, number])[] = [
  ['6w', '6 Weeks', 6],
  ['3m', '3 Months', 13],
  ['1y', 'Year', 52],
  ['all', 'All', Infinity]
];
/** The range a lift's chart shows: the one picked this visit, else the shortest that holds the workouts a trend needs. */
export function liftRange(dates: readonly string[]): string {
  const holds = LIFT_RANGES.find(([, , w]) => {
    const from = w === Infinity ? '' : addDays(today(), 1 - w * WEEK_DAYS);
    return dates.filter(d => d >= from).length >= Math.min(LINE.workouts, dates.length);
  });
  return rangeKey(LIFT_CHART, holds?.[0]);
}
