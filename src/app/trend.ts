/* Which way a lift is going: one line through its workouts and one word for it, read by every screen, the coach and the
   workout, so no two can disagree (the calculation review, 2026-12-26; docs/EVIDENCE.md, "Looking back"). It reads weight
   and reps alone, for every lifter, whether they rate their sets or not. The same line reads the weigh-ins. */

import type { Exposure, ExerciseLike, ExPoint, Model, Trend, TrendWord } from './model';
import { addDays, daysBetween, mean, upFirst, EPS_SAME, PERCENT, WEEK_DAYS } from './util';
import { BACK_DAYS, atLoad, lighter, scoreOf, sameAsked } from './formulas';
import { bwLoadIn, bwRefLoadIn, scoredIn } from './setread';

/** A lift's line, in days and workouts (tried on lifters of known change; the exact numbers are choices): its last `days`
    (12 weeks; at 8 a lifter who gains reads up far less often, at 16 a turn shows later), a word from `workouts` over
    `from` days, no gain only from `hold` days, and up or down only while the last `hold` days go on at `pace` of the
    line's own or more (a third keeps a lift that has stopped at up longer, two thirds takes it from more who still gain). */
export const LINE = { days: 84, workouts: 6, from: 28, hold: 56, pace: 0.5 } as const;
/** The least change over a lift's line that is said to be one, in percent (a choice): a tested 1RM repeats to about 4% from one test to the next (Grgic 2020, the median of 32 studies), one worked out from reps to 2 to 3% (Sigvaldsen 2023), and a line through many workouts is steadier than either. */
export const REAL_PCT = 3;

/** How far a workout reads from the ones beside it to be an odd one (a choice): past a day's swing, the share under its usual at which a workout is read as a lighter one. */
export const ODD = 0.07;

/* Student's t at 0.95 by degrees of freedom, for a two-sided 90% range (a choice), so a line through few workouts is
   read with the width few workouts deserve; past the table, near enough its limit. */
const T95: readonly number[] = [
  NaN,
  6.31,
  2.92,
  2.35,
  2.13,
  2.02,
  1.94,
  1.9,
  1.86,
  1.83,
  1.81,
  1.8,
  1.78,
  1.77,
  1.76,
  1.75,
  1.75,
  1.74,
  1.73,
  1.73,
  1.72
];
const T95_PAST = 1.7;

/** One reading on a line: its day, its value, and the level it sits at (a rep range on a machine; one level where all compare). */
interface Dot {
  d: number;
  v: number;
  k?: string;
}
/** A line through readings: percent a week, with its 90% margin, over so many days, and each reading's height on it in percent, the levels brought together. */
export interface Line {
  week: number;
  margin: number;
  days: number;
  heights: number[];
}

/* One slope through the readings by day, each level at its own height, so a heavy day and a light day, a block of 10s
   then 5s, or a new machine need no fresh start: only what changed within a level moves the line. A level read once says
   nothing of a change. */
/** The line through readings in date order, or null when there are too few to have a margin. */
function lineOf(p: readonly Dot[]): Line | null {
  const levels = new Map<string, Dot[]>();
  for (const q of p) levels.set(q.k ?? '', [...(levels.get(q.k ?? '') ?? []), q]);
  const at = new Map(
    [...levels].map(([k, a]) => [k, { n: a.length, d: mean(a.map(q => q.d)), v: mean(a.map(q => q.v)) }])
  );
  const seen = p.flatMap(q => {
    const m = at.get(q.k ?? '');
    return m && m.n > 1 && m.v > 0 ? [{ x: q.d - m.d, y: (PERCENT * q.v) / m.v - PERCENT }] : [];
  });
  const df = seen.length - [...at.values()].filter(m => m.n > 1).length - 1,
    xx = seen.reduce((s, q) => s + q.x * q.x, 0);
  if (df < 1 || !(xx > 0)) return null;
  const b = seen.reduce((s, q) => s + q.x * q.y, 0) / xx,
    rss = seen.reduce((s, q) => s + (q.y - b * q.x) ** 2, 0);
  const mid = mean(p.map(q => q.d));
  return {
    week: WEEK_DAYS * b,
    margin: WEEK_DAYS * (T95[df] ?? T95_PAST) * Math.sqrt(rss / df / xx),
    days: p[p.length - 1].d - p[0].d,
    heights: p.map(q => {
      const m = at.get(q.k ?? '');
      return m && m.v > 0 ? (PERCENT * q.v) / m.v - PERCENT + b * (m.d - mid) : 0;
    })
  };
}

/** What readings in date order say: their word (TrendWord), the line through them, and the readings themselves. */
interface Said<D extends Dot> {
  word: TrendWord;
  f: Line | null;
  use: readonly D[];
}
/** Whether a line rules out a real gain: at the top of its margin it still climbs less than a real change over the whole stretch. */
const noGain = (f: { week: number; margin: number }): boolean => f.week + f.margin < REAL_PCT / (LINE.days / WEEK_DAYS);
/** What a stretch of readings says on its own. */
function stretchSays<D extends Dot>(use: readonly D[]): Said<D> {
  const f = use.length >= LINE.workouts ? lineOf(use) : null;
  const word = ((): TrendWord => {
    if (!f || f.days < LINE.from) return 'early';
    if (f.week - f.margin > 0) return 'up';
    if (f.week + f.margin < 0 && (-f.week * f.days) / WEEK_DAYS >= REAL_PCT) return 'down';
    return f.days >= LINE.hold && noGain(f) ? 'flat' : 'unclear';
  })();
  return { word, f, use };
}
/** The same for a lift's readings as they stand now. Where the last `hold` days went on at under `pace` of a rise or a
    fall, it is over: those days are read alone, and the word and the weeks said are theirs, so a lift that climbed and
    has stood still since is not still up. */
function readingsSay<D extends Dot>(use: readonly D[]): Said<D> {
  const all = stretchSays(use);
  if (!all.f || (all.word !== 'up' && all.word !== 'down')) return all;
  // From the last reading as old as that, and never fewer than a word needs.
  const since = use[use.length - 1].d - LINE.hold,
    n = Math.max(use.filter(x => x.d > since).length + 1, LINE.workouts);
  const late = n < use.length ? stretchSays(use.slice(-n)) : all;
  return late.f && late.f.week / all.f.week < LINE.pace ? late : all;
}
/* One bad day, or one lucky one, is no trend, and one far point widens a line's range for weeks: a lift gaining since
   summer stopped reading up for seven workouts after a single bad one. So a workout ODD or more off the one before it and
   the one after, the same way, isn't on the line. The latest has none after it: a bad one waits for the next, a good one
   counts at once, since a lift that made a PR today isn't going down. Two in a row count. */
/** Readings in date order without the odd ones, each beside its neighbors at its own level. */
function steady<D extends Dot>(p: readonly D[]): D[] {
  const off = (a: Dot, b: Dot): number => (Math.abs(a.v / b.v - 1) >= ODD - EPS_SAME ? Math.sign(a.v - b.v) : 0);
  const odd = new Set<D>();
  for (const k of new Set(p.map(q => q.k))) {
    let last: D | null = null;
    const level = p.filter(q => q.k === k);
    for (const [i, q] of level.entries()) {
      const by = last ? off(q, last) : 0,
        next = level[i + 1];
      if (by && (next ? off(q, next) === by : by < 0)) odd.add(q);
      else last = q;
    }
  }
  return p.filter(q => !odd.has(q));
}
/** A lift's readings as said. One workout never makes it up or down: the word has to hold without the latest one too. */
function trendSays<D extends Dot>(use: readonly D[]): Said<D> {
  const now = readingsSay(use);
  if (now.word !== 'up' && now.word !== 'down') return now;
  const before = readingsSay(use.slice(0, -1)).word;
  return before === now.word ? now : { ...now, word: before === 'early' ? 'early' : 'unclear' };
}

/** A lift's trend with nothing to read. */
const NO_TREND: Trend = { word: null, weeks: 0, week: null, margin: null, n: 0, line: [], ends: null };
/** The same, with how its training max went over the last 12 weeks where the lift is done by percents of one alone. */
function maxTrend(all: readonly Exposure[]): Trend {
  const last = all[all.length - 1],
    by = last ? all.filter(x => x.ln?.max != null && x.date >= addDays(last.date, -LINE.days)) : [],
    [a, z] = [by[0]?.ln?.max, by[by.length - 1]?.ln?.max];
  if (a == null || z == null) return NO_TREND;
  return { ...NO_TREND, max: [a, z], weeks: Math.round(daysBetween(by[0].date, by[by.length - 1].date) / WEEK_DAYS) };
}

/* The workouts a lift's line reads: those since its last break, of its last 12 weeks, on every machine and in every rep
   range. Left out: one done lighter on purpose, on the way back to a load the lift was taken down from, held for an
   injury, or of drop sets alone. One with fewer sets counts (V's one rule).
   Where no score compares its loads (a hold, a lift that turns about a joint, a bodyweight lift before any weigh-in),
   only the workouts at the load it is on now, read by their reps or seconds. */
function workoutsRead(all: readonly Exposure[], scored: boolean): Exposure[] {
  let from = 0;
  for (let i = 1; i < all.length; i++) if (daysBetween(all[i - 1].date, all[i].date) > BACK_DAYS) from = i;
  // Of sets at a percent of a training max only the all-out ones say how strong the lifter is: the plan itself moves the rest.
  const says = (x: Exposure): boolean => !x.share || (!!x.out && x.ln?.max != null);
  const real = all.slice(from).filter(x => !lighter(x) && !x.held && !x.building && !x.dropOnly && says(x));
  const last = real[real.length - 1];
  if (!last) return [];
  const since = addDays(last.date, -LINE.days);
  return real.filter(x => x.date >= since && (scored || Math.abs(x.topW - last.topW) < EPS_SAME));
}

/** The share of its reps or seconds a lift with no estimate keeps at a share of its load: that share to the power 2.5, a rule of thumb: by the formula of reps, 3 at 15 reps and 2.5 at 20; a hold's seconds, about 2 (Frey Law 2010: 1.6 for the grip, 2.3 for the trunk). By a square root, which every browser works out to the same last digit, as a power of a fraction isn't. */
const repsFor = (share: number): number => share * share * Math.sqrt(share);
/** A lift's trend (Trend) from its sessions in date order. The index says its word only of a lift being trained now (logindex.ts idxLiftIn). */
export function liftTrendIn(M: Model, ex: ExerciseLike, all: readonly Exposure[]): Trend {
  const scored = scoredIn(M, ex);
  const reads = workoutsRead(all, scored);
  const worth = (p: ExPoint): number => (scored ? scoreOf(p.load, p.r) : p.r);
  // One level for each thing asked, on each machine (formulas.ts sameAsked).
  const levelOf = (x: Exposure): number =>
    reads.findIndex(
      y => y.mk === x.mk && ((!x.rr && !y.rr) || sameAsked({ ...y, share: undefined }, { ...x, share: undefined }))
    );
  /* A workout's reading is the average of its first planned sets at its working load, not its best set: a lifter who has
     set 1 at the top of the range and keeps adding reps to the sets after it is getting stronger. Where the planned sets
     changed, as many as the smaller plan, since a fourth or fifth set is done tired. A planned set left out is read at
     what it usually is beside the sets done, for the same reason: skipping the last set is no rise. */
  const says = (of: (p: ExPoint, x: Exposure) => number): Said<Dot & { x: Exposure }> => {
    const did = reads.map(x => atLoad(x.pts, x.topW).map(p => of(p, x)));
    const sets = Math.min(Math.max(...did.map(v => v.length)), ...reads.map(x => x.ps ?? x.topN)),
      whole = did.flatMap(v => (v.length >= sets ? [v.slice(0, sets)] : []));
    const ofWhole = (n: number): number => mean(whole.map(v => mean(v) / mean(v.slice(0, n))));
    const dots = reads.flatMap((x, i) => {
      const own = did[i].slice(0, sets),
        v = own.length ? mean(own) * (own.length < sets ? ofWhole(own.length) : 1) : 0;
      return v > 0 ? [{ x, d: daysBetween(reads[0].date, x.date), v, k: String(levelOf(x)) }] : [];
    });
    // A reading by reps alone, or by seconds, swings by more than that from one day to the next: every workout stays.
    return trendSays(scored ? steady(dots) : dots);
  };
  const latest = says(worth),
    ref = bwRefLoadIn(M, ex);
  /* A bodyweight lift is read at the latest weigh-in, so the scale alone never makes it go up (V). Read so alone, a
     lifter gaining weight at the same strength does fewer reps and is told it falls. So it is read once more, each
     workout at its own day's bodyweight, and one not going up is said by the kinder of the two. */
  const own =
    ref > 0
      ? says((p, x) => {
          const share = p.load > 0 ? (p.load - ref + bwLoadIn(M, ex, x.date)) / p.load : 1;
          return worth(p) * (scored ? Math.max(share, 0) : repsFor(Math.max(share, 0)));
        })
      : latest;
  const kinder = latest.word !== 'up' && !!own.f && !!latest.f && own.f.week > latest.f.week,
    word = kinder && own.word === 'up' ? 'unclear' : kinder ? own.word : latest.word,
    { f, use } = kinder ? own : latest,
    // Reps or seconds alone, by a rule of thumb, are at most level.
    week = f && (kinder && !scored ? Math.min(f.week, Math.max(latest.f?.week ?? 0, 0)) : f.week),
    // Beside other lifts, the scale's part is left out: pull-ups that go up as the lifter gets lighter leave no curl behind.
    beside = own.f && latest.f && (scored ? own.f.week : Math.min(own.f.week, latest.f.week));
  if (!use.length) return maxTrend(all);
  /* What a change is said in: the better set of the first two workouts and of the last two, never pounds of an estimated
     1RM, and only where the second is the better one of a rise, the lesser one of a fall, on one machine. */
  const best = (two: readonly (typeof use)[number][]): { p: ExPoint; mk: string } =>
    two.flatMap(q => q.x.pts.map(p => ({ p, mk: q.x.mk }))).reduce((a, b) => (worth(b.p) > worth(a.p) ? b : a));
  const a = best(use.slice(0, 2)),
    z = best(use.slice(-2));
  const d = worth(z.p) - worth(a.p);
  const agrees = a.mk === z.mk && (word === 'up' ? d > EPS_SAME : word === 'down' ? d < -EPS_SAME : false);
  return {
    word,
    weeks: Math.round((use[use.length - 1].d - use[0].d) / WEEK_DAYS),
    week,
    beside,
    margin: f && f.margin,
    n: use.length,
    line: f ? f.heights : [],
    ends: agrees ? [a.p, z.p] : null
  };
}

/* "No gain in 12 weeks", with 10% off to go with it, is false to the lifter who set a PR last week, though one workout
   alone moves no line. So the weeks with no gain start at the lift's last counted PR: said of those weeks, once there are
   as many as no gain takes. Made-up lifters who hold still are told so nearly as often: 29 of 100 of their lifts for 32. */
/** Trend `t` of a lift last done on `last` that made its last counted PR on `pr`. */
export function sincePR(t: Trend, last: string, pr: string): Trend {
  const days = daysBetween(pr, last);
  if (days < LINE.hold) return { ...t, won: true, word: t.word === 'flat' ? 'unclear' : t.word };
  return t.word === 'flat' ? { ...t, weeks: Math.min(t.weeks, Math.round(days / WEEK_DAYS)) } : t;
}

/* A lift logged the same every time has no swing, yet its strength is known no better for it: tests a few days apart differ
   by 2 to 3% (docs/EVIDENCE.md, Sigvaldsen 2023). At 2%, a lift done twice a week for 12 weeks has this margin. Far under
   it, one light lift logged the same for months outweighs every other lift of its muscle, and hides that they fall. */
/** The least margin a line is read with beside others, in percent a week. */
const MARGIN_LEAST = 0.2;
/** Several lifts' lines read as one: their rates (or, as the others a muscle is compared with, their rates `beside` it), each counting by how sure it is, as one slope through all their workouts would; null where none has a line. */
export function together(ts: readonly Trend[], beside?: true): { week: number; margin: number } | null {
  const of = ts.flatMap(t =>
    t.word && t.word !== 'early' && t.week != null && t.margin != null
      ? [{ week: (beside && t.beside) ?? t.week, by: 1 / Math.max(t.margin, MARGIN_LEAST) ** 2 }]
      : []
  );
  const all = of.reduce((s, t) => s + t.by, 0);
  return all > 0 ? { week: of.reduce((s, t) => s + t.week * t.by, 0) / all, margin: 1 / Math.sqrt(all) } : null;
}
/** How much wider than a lift's own margin a muscle must stand clear to be named at the top of Stats (a choice, tried on lifters of known change): a dozen muscles are read at once, and at the lift's margin one of them is always odd by chance. */
export const STANDS_OUT = 1.5;

/** A lift's word with the weeks it covers, "No gain in 10 weeks"; empty where the app can't tell, which its mark says. */
export const trendSaid = (t: Pick<Trend, 'word' | 'weeks'>): string =>
  t.word === 'up' || t.word === 'down'
    ? `${upFirst(t.word)} over ${t.weeks} weeks`
    : t.word === 'flat'
      ? `No gain in ${t.weeks} weeks`
      : '';
/** Whether a lift or a muscle shows no gain in months or a fall: what Back Off is offered for, a weak spot, and what Pick for Me and Short on Time read. */
export const behind = (x: { word: TrendWord | 'mixed' | null } | null | undefined): boolean =>
  x?.word === 'flat' || x?.word === 'down';

/** A muscle's word from its lifts' trends: any up and none down is up, any down and none up is down, both are mixed. Else no gain where a lift says it, none made a PR in those weeks, and the others don't leave it open: read as one line, a real gain is ruled out as for a lift, or they all say it. */
export const wordOfLifts = (ts: readonly Trend[]): TrendWord | 'mixed' => {
  const said = ts.map(t => t.word).filter(w => w !== 'early'),
    up = said.includes('up'),
    down = said.includes('down'),
    all = together(ts);
  if (up || down) return up && down ? 'mixed' : up ? 'up' : 'down';
  if (said.includes('flat') && !ts.some(t => t.won) && (said.every(w => w === 'flat') || (all && noGain(all))))
    return 'flat';
  return said.length ? 'unclear' : 'early';
};

/** The weigh-ins a bodyweight rate reads: the last `days`, at least `least` of them over `over` days, none when the last is more than `stale` days old, and no rate with a margin past `margin` percent a week (choices, tried on made-up weigh-ins). */
export const BODY = { days: 42, least: 5, over: 14, stale: 21, margin: 0.5 } as const;
/** The rate of bodyweight, in percent a week with its margin, from weigh-ins in date order, or null where they can't say one yet. */
export function bodyRate(ins: readonly { date: string; kg: number }[], today: string): Line | null {
  const last = ins[ins.length - 1];
  if (!last || daysBetween(last.date, today) > BODY.stale) return null;
  const from = addDays(last.date, -BODY.days);
  const p = ins.filter(x => x.date >= from);
  const f = p.length >= BODY.least ? lineOf(p.map(x => ({ d: daysBetween(p[0].date, x.date), v: x.kg }))) : null;
  return f && f.days >= BODY.over && f.margin <= BODY.margin ? f : null;
}
/** A rate this near its goal, in percent a week, is on it (a choice), or within its margin where that is wider. */
const ON_GOAL_PCT = 0.25;
/** Where a rate of bodyweight stands against the lifter's goal in percent a week; `early` while the range still holds zero, unless the goal is to hold. */
export const bodyGoal = (f: Line, goal: number): 'on' | 'above' | 'below' | 'early' =>
  Math.abs(f.week - goal) <= Math.max(ON_GOAL_PCT, f.margin)
    ? goal && Math.abs(f.week) <= f.margin
      ? 'early'
      : 'on'
    : f.week > goal
      ? 'above'
      : 'below';
