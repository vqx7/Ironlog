/* Plans with more than one kind of set, and percentages: the rules alone, with no log in them (V, 2026-12-27). An
   exercise holds one or more lines of sets. One leads and moves by the next-load rule (nextload.ts); every other either
   follows its weight, or moves by the same rule on its own sets. Percentages are the same thing with a max in the leading
   line's place. No rating is needed anywhere. No screen uses it yet.
   What is evidence and what is a choice: docs/EVIDENCE.md, Plans with more than one kind of set. */

import type { Lift } from './nextload';

import { EPS, EPS_SAME } from './util';
import { gives, lands, lighterThan, nearest, PAST, shareOf, STUCK_RUN, under } from './nextload';

/** How much lighter a line that follows is for each line it is away from the leading one (practice: 5 to 15%). */
const LINE_OFF = 0.1;
/** The max a plan on percentages starts at, as a share of the estimate (practice: 85 to 90%, room to add weight each round). */
const MAX_START = 0.9;
/** How far a max goes up after a good round, as a share of it, in whole steps (a choice near the usual 5 and 10 lb). */
const MAX_UP = 0.025;
/** What a max goes back to after two rounds in a row with a set short, as a share of it (a rule of thumb). */
const MAX_BACK = 0.9;
/** A set on the way up says the day is a bad one from this share of its reps down (a choice: 3 of 5, 8 of 12). */
const SHORT_SHARE = 0.75;
/** How far under every other week's heaviest set a light week's is, in shares of the max (a choice). */
const LIGHT_UNDER = 0.15;
/** The reps to spare that make a light week's sets easy (a choice). */
const LIGHT_SPARE = 5;
/** The days after which a day of the plan isn't waited for at the end of a round (a choice). */
const ROUND_AWAY = 28;

/** The reps of one line of sets. */
interface Range {
  lo: number;
  hi: number;
}
/** What the rules read of a lift's loads: the next one either way, and the reps one gives from another. */
type Loads = Pick<Lift, 'body' | 'reads' | 'below' | 'above'>;

/* ---------- which line leads, and what follows ---------- */

/** The line that leads: the one with the fewest reps, the first of them on a tie. */
export const leadOf = (lines: readonly Range[]): number => lines.reduce((b, p, i) => (p.hi < lines[b].hi ? i : b), 0);

/* A line before the leading one can't move alone: each light set would climb until it was hard, and tire the heavy one.
   One after it with more reps should: a fixed 10% leaves many plans out of their reps. */
/** Whether a line moves by its own reps; else it follows the leading line's load. `lead`, the leading line. */
export const ownLine = (lines: readonly Range[], i: number, lead = leadOf(lines)): boolean =>
  i === lead || (i > lead && lines[i].lo > lines[lead].lo);

/** The load of a line that follows a leading one at `w` done for `top` reps, `away` lines from it: lighter by `off`, else a tenth a line, to the nearest load there is; and a step lighter again while its reps would be out of reach there, unless that leaves it far past its top. */
export function followAt(
  L: Loads,
  lead: { w: number; top: number },
  p: Range,
  away: number,
  off: number | null = null
): number {
  const { w, top } = lead;
  const reps = (y: number): number | null => {
    const n = lands(L, w, top, y);
    return n == null ? null : n - 1;
  };
  let x = nearest(L, w, shareOf(w, L.body, 1 - (off ?? LINE_OFF * away)));
  for (let y = L.below(x); p.hi > top && y != null && !gives(reps(x), p.lo - 1); y = L.below(x)) {
    if ((reps(y) ?? 0) > p.hi + PAST + EPS) break;
    x = y;
  }
  return x;
}

/** The load the other lines follow today: the leading line's, or, where it came out too heavy, the heaviest its best set gives its own reps at. */
export function leadToday(L: Lift, w: number, reps: readonly number[]): number {
  const best = Math.max(...reps);
  return under(best, L.lo) ? (lighterThan(L, w, x => gives(lands(L, w, best, x), L.lo)) ?? w) : w;
}

/** The most a later set for `then` reps may be today after one of `reps` at `w` that was for `num`: what those reps still give it at; null, no limit, where it was less than a quarter short, since a set stopped a rep early says little. */
export function heldTo(L: Loads, w: number, reps: number, num: number, then: number): number | null {
  if (reps > num * SHORT_SHARE + EPS) return null;
  const fits = (x: number): boolean => gives(lands(L, w, reps, x), then) && (reps > 0 || x < w - EPS_SAME);
  if (!fits(w)) return lighterThan(L, w, fits) ?? w;
  let x = w;
  for (let y = L.above(x); y != null && fits(y); y = L.above(x)) x = y;
  return x;
}

/** Of the leading line's workouts, oldest first, those that say something of its load: one the app itself held lower that day (`held`), its reps made, says nothing until the third in a row. */
export function heldDays<T extends { held: boolean; reps: readonly number[] }>(days: readonly T[], lo: number): T[] {
  let run = 0;
  return days.filter(d => {
    const quiet = d.held && Math.min(...d.reps) >= lo;
    run = quiet ? run + 1 : 0;
    return !quiet || run >= STUCK_RUN;
  });
}

/** Which reps say what comes next, where the last set is an all-out one: its own, once it and every set before it reached the top; else every set's, as on any plan. */
export const outSays = (reps: readonly number[], hi: number): { reps: readonly number[]; out: boolean } => {
  const top = Math.min(...reps) >= hi;
  return { reps: top ? reps.slice(-1) : reps, out: top };
};

/* ---------- percentages ---------- */

/** `x` down to whole steps of `unit`, one at least. */
const whole = (x: number, unit: number): number => Math.max(1, Math.floor(x / unit + EPS)) * unit;

/** The max a plan on percentages starts at, from the lift's estimate, in whole steps of `unit` (5 lb or 2.5 kg). */
export const maxStart = (est: number, unit: number): number => whole(est * MAX_START, unit);

/** The load of a set at share `p` of a max: the nearest one there is, the lighter on a tie. */
export function shareLoad(L: Pick<Lift, 'below' | 'above'>, max: number, p: number): number {
  const want = max * p,
    under = L.below(want),
    over = L.above(want);
  // A load that is `want` itself is the one over what is under it, or under what is over it.
  const near = [under, over, under != null ? L.above(under) : null, over != null ? L.below(over) : null].filter(
    x => x != null
  );
  return near.reduce((b, x) => {
    const d = Math.abs(x - want) - Math.abs(b - want);
    return d < -EPS_SAME || (d < EPS_SAME && x < b) ? x : b;
  }, near[0] ?? want);
}

/** How far a max goes up after a good round, in whole steps of `unit`, one at least. */
export const maxUp = (max: number, unit: number): number => Math.max(1, Math.round((max * MAX_UP) / unit)) * unit;

/** The max of the next round. `made`: for each finished round since the max was typed or last went back, oldest first, whether every set that counts made its reps; `by`, the step typed. */
export function maxNext(max: number, made: readonly boolean[], unit: number, by: number | null = null): number {
  if (made[made.length - 1]) return max + (by ?? maxUp(max, unit));
  return made.length > 1 && !made[made.length - 2] ? whole(max * MAX_BACK, unit) : max;
}

/** One planned set of a round: its share of the max, and its reps. */
interface ShareSet {
  p: number;
  reps: number;
}
/* A week lighter than the plan around it: its heaviest share is LIGHT_UNDER or more under every other week's (weeks that
   far under the round's heaviest aside, so two light weeks don't hide each other), and every set leaves LIGHT_SPARE
   reps. 7 x 5 at 75% is never one, nor is a round of one week. */
/** Whether week `i` of a round is a light one. */
export function lightWeek(round: readonly (readonly ShareSet[])[], i: number): boolean {
  const top = (week: readonly ShareSet[]): number => Math.max(...week.map(s => s.p)),
    mine = top(round[i]),
    deep = Math.max(...round.map(top)) - LIGHT_UNDER + EPS;
  const all: Pick<Lift, 'body' | 'reads'> = { body: 0, reads: true };
  return (
    round.length > 1 &&
    mine <= deep &&
    round.every((week, j) => j === i || top(week) <= deep || mine <= top(week) - LIGHT_UNDER + EPS) &&
    round[i].every(s => gives(lands(all, 1, 1, s.p), s.reps + LIGHT_SPARE))
  );
}

/** Whether a round over several days is finished: every day waited for did its last week (`last`). Not waited for: a day out of the routine (`on` false), or not trained in ROUND_AWAY days (`ago`). */
export const roundOver = (days: readonly { on: boolean; ago: number; last: boolean }[]): boolean =>
  days.some(d => d.last) && days.every(d => d.last || !d.on || d.ago > ROUND_AWAY);
