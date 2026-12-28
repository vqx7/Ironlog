/* Rewards: what a lifter's own training has earned, and what is close. All of it is counted from the log each time it
   is asked, so an edit, a deletion or an import changes it and two phones always agree; the one thing saved is a
   goal's day and a goal reached and since replaced (types.ts LiftGoal, GoalMet). Only what a lifter controls is
   rewarded: weeks trained to plan, PRs, a lift's own gain, plates on the bar, goals. Never the weight lifted in all
   or the number of workouts. Reached stays reached: a lift's percent and plates are its best ever, its start never
   moves, and nothing is earned twice. Every function takes the model first (model.ts). */

import type { Unit } from './types';
import type { Earned, ExPoint, Exposure, ExerciseLike, InSight, LogRewards, Model } from './model';
import { EXIn, UIn, everySet, exInjuryIn, exOnIn, liftModelIn, machinesOf, weekStartIn } from './model';
import { BEST_WEEKS, statedE1 } from './formulas';
import { IDXIn, liftReadIn } from './logindex';
import { LINE } from './trend';
import { prReadIn } from './prs';
import { exBarKgIn } from './gym';
import { LB } from './units';
import { loadMode } from './library';
import { goalOk, goalReachedIn, goalStateIn } from './goals';
import { weekMetByIn, weekNeedIn, weekStreakIn, weeksWasIn } from './weeks';
import { EPS_SAME, PERCENT, WEEK_DAYS, addDays } from './util';

/* The steps are choices. A streak's first steps come fast and its later ones are a quarter, a half and a year, then
   each year more; a count of PRs widens as PRs slow; a lift's gain starts at 10% because under it a quarter of lifters
   who test themselves now and then would be told of one with none. */
/** A ladder of steps: the ones named, then one every `then` more. */
interface Ladder {
  at: readonly number[];
  then: number;
}
/** Weeks in a row trained to plan. */
export const STREAK_STEPS: Ladder = { at: [4, 8, 12, 26, 52], then: 52 };
/** Counted PRs. */
export const PR_STEPS: Ladder = { at: [1, 10, 25, 50, 100], then: 100 };
/** A lift's best estimate over its start's, in percent: none past the last. */
export const UP_STEPS: readonly number[] = [10, 25, 50, 100];
/** The titles, by the weeks trained to plan in all, not in a row: a gap never takes one away. Three years for the last, since a year of training makes nobody a veteran. */
export const TITLES: readonly { name: string; at: number }[] = [
  { name: 'Regular', at: 4 },
  { name: 'Seasoned', at: 12 },
  { name: 'Dedicated', at: 52 },
  { name: 'Veteran', at: 156 }
];
/** The plate lifters count a side by, in each unit. */
const PLATE: Readonly<Record<Unit, number>> = { lb: 45, kg: 20 };
/** The weeks the streak's strip shows before this one. */
const STRIP_BEFORE = 7;
/** The rewards in sight shown: the closest ones, one of each kind. */
const IN_SIGHT = 3;

/** The steps of a ladder up to `n`. */
function stepsTo(L: Ladder, n: number): number[] {
  const last = L.at[L.at.length - 1] ?? 0;
  const out = L.at.filter(x => x <= n);
  for (let x = last + L.then; x <= n; x += L.then) out.push(x);
  return out;
}
/** The first step of a ladder past `n`. */
function stepAfter(L: Ladder, n: number): number {
  const named = L.at.find(x => x > n);
  if (named !== undefined) return named;
  const last = L.at[L.at.length - 1] ?? 0;
  return last + (Math.floor((n - last) / L.then) + 1) * L.then;
}

/** A week on the streak's strip: trained to plan, asked nothing or was looked after, fell short, before the log, or this week with its count. */
export interface StripWeek {
  ws: string;
  was: 'met' | 'none' | 'short' | 'before' | 'now';
  done?: number;
  need?: number;
}
/** Everything the Rewards page shows. */
export interface Rewards {
  streak: ReturnType<typeof weekStreakIn>;
  strip: StripWeek[];
  /** Every step crossed, with the workout that crossed it (the recap's, and a lift's own page). */
  all: Earned[];
  /** What the page lists: every streak and PR step, each goal, and for a lift its highest step of each kind; the newest first. */
  earned: Earned[];
  next: InSight[];
  /** The streak's own next step. */
  nextStreak: InSight;
  title: { name: string | null; weeks: number; next: { name: string; at: number } | null };
  prs: number;
  goals: { reached: number; set: number };
}

/* ---------- a lift's gain ---------- */

/** The best estimate among sets read with `base` (the bodyweight part moved) and the load of the set it came from; only sets of `from` kg or more. A set past the reps a 1RM is stated from gives none. */
function bestOf(sets: readonly ExPoint[], base: number, from = 0): { e: number; w: number } | null {
  let b: { e: number; w: number } | null = null;
  for (const p of sets) {
    const e = p.w >= from - EPS_SAME ? statedE1(base + p.w, p.r) : null;
    if (e != null && (!b || e > b.e)) b = { e, w: p.w };
  }
  return b;
}
/* A lift's start is its first 12 weeks, or its first 6 workouts where that is later: the trend's own two numbers
   (trend.ts LINE). Three workouts told most lifters who start light of a gain they never made. Only a set at least as
   heavy as the start's best set counts, because an estimate reads higher at 8 to 12 reps than at 5, so a change of reps
   alone would read as a gain. A bodyweight lift's two sets are read at one bodyweight, as a PR is (prs.ts prReadIn),
   so weight put on is no gain; with no weigh-in, or on a lift no estimate is stated for, there is no percent. */
/** A lift's workouts on one machine, read for its gain: the sets of its start, and each workout after it with its percent over the start's best estimate (null where no set counts). */
function gainsIn(M: Model, ex: ExerciseLike, part: readonly Exposure[]): { x: Exposure; pct: number | null }[] {
  // Drop sets alone feed no estimate, as in Records.
  const xs = part.filter(x => !x.dropOnly);
  const first = xs[0];
  if (!first) return [];
  const until = addDays(first.date, LINE.days);
  const k0 = Math.max(LINE.workouts, xs.filter(x => x.date < until).length);
  const start = xs.slice(0, k0).flatMap(everySet);
  const starts = new Map<number, { e: number; w: number } | null>();
  return xs.slice(k0).map(x => {
    const read = prReadIn(M, ex, x.date);
    if (!read.scored) return { x, pct: null };
    if (!starts.has(read.base)) starts.set(read.base, bestOf(start, read.base));
    const b0 = starts.get(read.base);
    const b = b0 ? bestOf(everySet(x), read.base, b0.w) : null;
    return { x, pct: b0 && b ? (b.e / b0.e - 1) * PERCENT : null };
  });
}

/* ---------- plates a side ---------- */

/* By the bar the lift is loaded on, not by total weight: with a 35 lb bar a plate a side is 125 lb, and a 60 lb trap
   bar needs 150. In the unit the set was logged in, with that unit's plate and the bar as that unit's equipment has it.
   Where the lift's number is typed per side, the number typed. Barbell lifts only: a Smith machine's bar, a landmine and
   a machine's sleeves weigh what nobody compares. */
/** Whether plates a side are counted on a lift: a barbell lift, not bodyweight, assisted or timed. */
const platesCount = (ex: ExerciseLike): boolean => ex.equip === 'barbell' && !ex.bw && !ex.assist && !ex.timed;
/** The weight (kg) that puts `k` plates on each side of lift `ex`, on unit `u`'s equipment. */
function platesLoadIn(M: Model, ex: ExerciseLike, u: Unit, k: number): number {
  const plate = PLATE[u] * (u === 'lb' ? LB : 1);
  return loadMode(ex) === 'side' ? k * plate : exBarKgIn(M, { ...ex, unit: u }) + 2 * k * plate;
}
/** The whole plates on each side a set of `w` kg had on lift `ex`, logged in unit `u`. */
function platesOfIn(M: Model, ex: ExerciseLike, u: Unit, w: number): number {
  const none = platesLoadIn(M, ex, u, 0),
    one = platesLoadIn(M, ex, u, 1) - none;
  return Math.max(0, Math.floor((w - none) / one + EPS_SAME));
}

/* ---------- what the lifts have earned ---------- */

/** What a lift's sets have earned and what is in sight on it. */
type LiftRewards = Pick<LogRewards, 'all' | 'next'>;
/** One lift's rewards: plates a side, its gain over its start, its goals. */
function liftRewardsIn(M: Model, exId: string, since: string): LiftRewards {
  const ex = EXIn(M, exId),
    every = IDXIn(M).byEx[exId] || [],
    all: Earned[] = [],
    next: InSight[] = [];
  const u = UIn(liftModelIn(M, ex));
  if (platesCount(ex)) {
    let top = 0,
      late = 0;
    for (const [i, x] of every.entries()) {
      for (const p of everySet(x)) {
        if (!(p.r >= 1)) continue;
        if (x.date >= since) late = Math.max(late, p.w);
        const k = platesOfIn(M, ex, p.u ?? u, p.w);
        for (let n = top + 1; n <= k; n++)
          all.push({ kind: 'plates', n, exId, date: x.date, sid: x.sid, ...(i ? {} : { first: true as const }) });
        top = Math.max(top, k);
      }
    }
    // From the last one reached to the next, by the heaviest set of late: an old best is never made the thing to beat.
    const from = platesLoadIn(M, ex, u, top),
      to = platesLoadIn(M, ex, u, top + 1);
    const share = (late - from) / (to - from);
    if (late > 0 && share > 0)
      next.push({ kind: 'plates', n: top + 1, exId, share: Math.min(share, 1), now: late, load: to });
  }
  // One machine at a time: a new machine or gym starts the lift over, and what another earned stays.
  const reached = new Map<number, Earned>();
  for (const part of machinesOf(every)) {
    const on = exOnIn(M, exId, part[0]?.mk ?? null);
    for (const g of gainsIn(M, on, part))
      for (const n of UP_STEPS)
        if (g.pct != null && g.pct >= n - EPS_SAME) {
          const was = reached.get(n);
          if (!was || g.x.date < was.date) reached.set(n, { kind: 'up', n, exId, date: g.x.date, sid: g.x.sid });
        }
  }
  all.push(...reached.values());
  const last = Math.max(0, ...reached.keys()),
    step = UP_STEPS.find(n => n > last);
  if (step !== undefined) {
    // On the machine in use, by its best of late.
    const now = gainsIn(M, ex, liftReadIn(M, exId)).reduce<number | null>(
      (b, g) => (g.x.date >= since && g.pct != null && (b == null || g.pct > b) ? g.pct : b),
      null
    );
    const share = now == null ? 0 : (now - last) / (step - last);
    if (now != null && share > 0) next.push({ kind: 'up', n: step, exId, share: Math.min(share, 1), now });
  }
  // A goal reached and since replaced keeps what it earned; one set again is the same goal, earned once.
  const goals = [
    ...(ex.goalsMet || []),
    ...(ex.goal && goalOk(ex) ? [{ w: ex.goal.w, r: ex.goal.r, u: ex.goalU, on: ex.goal.on }] : [])
  ];
  const seen = new Set<string>();
  for (const g of goals) {
    const by = goalReachedIn(M, exId, g),
      key = `${g.w}x${g.r}`;
    if (!by || seen.has(key)) continue;
    seen.add(key);
    all.push({ kind: 'goal', n: 0, exId, goal: { w: g.w, r: g.r, u: g.u }, date: by.date, sid: by.sid });
  }
  // Nothing to work toward on a lift that loads an injury.
  if (exInjuryIn(M, ex)) next.length = 0;
  const s = exInjuryIn(M, ex) ? null : goalStateIn(M, exId);
  if (ex.goal && s && !s.hit && s.pct != null)
    next.push({
      kind: 'goal',
      n: 0,
      exId,
      goal: { w: ex.goal.w, r: ex.goal.r, u: ex.goalU },
      share: s.pct / PERCENT,
      now: s.pct
    });
  return { all, next };
}
/* Read once a change of the log and a day, with the analytics: every lift's sets are gone through. The streak and the
   titles are not kept here, since last week can wait on the workout open (weeks.ts). */
/** What every lift's sets and the PRs have earned, and each lift's rewards in sight. */
function logRewardsIn(M: Model): LogRewards {
  const on = M.today();
  if (M.c._rewards && M.c._rewards.on === on) return M.c._rewards;
  const I = IDXIn(M),
    since = addDays(on, -WEEK_DAYS * BEST_WEEKS),
    all: Earned[] = [],
    next: InSight[] = [];
  // The counted PRs, the same ones Records and the recap name, oldest first.
  const prs = I.prs.filter(p => p.big).reverse();
  for (const n of stepsTo(PR_STEPS, prs.length)) {
    const p = prs[n - 1];
    if (p) all.push({ kind: 'prs', n, date: p.date, sid: p.sid });
  }
  for (const exId of Object.keys(I.byEx)) {
    const r = liftRewardsIn(M, exId, since);
    all.push(...r.all);
    next.push(...r.next);
  }
  M.c._rewards = { on, all, next, prs: prs.length };
  return M.c._rewards;
}

/* ---------- the whole ---------- */

/** The step of a ladder under `n` (0 with none) and the one after, and the share of the way between them `n` is. */
function between(L: Ladder, n: number): { next: number; share: number } {
  const next = stepAfter(L, n),
    last = stepsTo(L, n).pop() ?? 0;
  return { next, share: (n - last) / (next - last) };
}
/** What the log has earned, what is in sight, the streak with its last weeks, the title and the counts. */
export function rewardsIn(M: Model): Rewards {
  const log = logRewardsIn(M),
    streak = weekStreakIn(M),
    cur = weekStartIn(M, M.today()),
    was = weeksWasIn(M);
  const weeks = [...was, ...(streak.done ? [{ ws: cur, was: 'met' as const }] : [])];
  const all = [...log.all];
  // Each step of the streak the first time a run reached it, and each title as the weeks trained to plan reach it.
  const got = new Set<number>();
  let run = 0,
    met = 0;
  for (const w of weeks) {
    if (w.was === 'none' || w.was === 'waits') continue;
    run = w.was === 'met' ? run + 1 : 0;
    if (w.was !== 'met') continue;
    met++;
    const by = weekMetByIn(M, w.ws);
    if (!by) continue;
    if (!got.has(run) && stepsTo(STREAK_STEPS, run).includes(run)) {
      got.add(run);
      all.push({ kind: 'streak', n: run, ...by });
    }
    if (TITLES.some(t => t.at === met)) all.push({ kind: 'title', n: met, ...by });
  }
  // A lift's highest step of each kind; the ones under it are the lift's own page's.
  const top = new Map<string, Earned>();
  for (const e of all) {
    if (e.kind !== 'up' && e.kind !== 'plates') continue;
    const k = `${e.kind}:${e.exId}`,
      t = top.get(k);
    if (!t || e.n > t.n) top.set(k, e);
  }
  const earned = all
    .filter(
      e => e.kind !== 'title' && ((e.kind !== 'up' && e.kind !== 'plates') || top.get(`${e.kind}:${e.exId}`) === e)
    )
    .sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : b.n - a.n));
  /* In sight: the closest of each kind, then the closest of those, results alone: the streak has its own bar under its
     number, counted from 0 since each run starts again. A reward nothing was done toward yet is not in sight. */
  const afterBest = stepAfter(STREAK_STEPS, streak.best),
    pr = between(PR_STEPS, log.prs);
  const kinds: InSight[] = log.prs ? [{ kind: 'prs', n: pr.next, share: pr.share, now: log.prs }] : [];
  for (const kind of ['plates', 'up', 'goal'] as const) {
    const best = log.next.filter(x => x.kind === kind && x.share > 0).sort((a, b) => b.share - a.share)[0];
    if (best) kinds.push(best);
  }
  const next = kinds
    .map((x, i) => ({ x, i }))
    .sort((a, b) => b.x.share - a.x.share || a.i - b.i)
    .slice(0, IN_SIGHT)
    .map(q => q.x);
  const title = [...TITLES].reverse().find(t => t.at <= met) ?? null;
  const first = was[0]?.ws ?? cur;
  const strip: StripWeek[] = Array.from({ length: STRIP_BEFORE }, (_, i): StripWeek => {
    const ws = addDays(cur, -WEEK_DAYS * (STRIP_BEFORE - i));
    const w = was.find(q => q.ws === ws);
    return { ws, was: ws < first || !w ? 'before' : w.was === 'waits' ? 'none' : w.was };
  });
  strip.push({ ws: cur, was: streak.done ? 'met' : 'now', done: streak.thisWeek, need: weekNeedIn(M, cur) });
  const goalsSet = M.s.exercises.filter(e => (e.goal && goalOk(e)) || e.goalsMet?.length).length;
  return {
    streak,
    strip,
    all,
    earned,
    next,
    nextStreak: { kind: 'streak', n: afterBest, share: streak.weeks / afterBest, now: streak.weeks },
    title: { name: title?.name ?? null, weeks: met, next: TITLES.find(t => t.at > met) ?? null },
    prs: log.prs,
    goals: { reached: all.filter(e => e.kind === 'goal').length, set: goalsSet }
  };
}
/** What the workout `sid` crossed: the highest step of each reward it reached, but for what a lift's first workout already held. */
export function crossedIn(M: Model, sid: string): Earned[] {
  const top = new Map<string, Earned>();
  for (const e of rewardsIn(M).all) {
    if (e.sid !== sid || e.first) continue;
    const k = e.kind === 'goal' ? `goal:${e.exId}:${e.goal?.w}x${e.goal?.r}` : `${e.kind}:${e.exId ?? ''}`,
      t = top.get(k);
    if (!t || e.n > t.n) top.set(k, e);
  }
  return [...top.values()];
}
