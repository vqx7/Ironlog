/* Plans with more than one kind of set, weeks and percentages: the rules alone, with no log in them (V, 2026-12-27). A
   lift's plan is lines of sets (types.ts SetLine). A line's load comes from one of three places: its own reps, by the
   next-load rule (nextload.ts); a share of the heaviest line's load; or a share of the lift's training max. So only a line on
   its own reps, and the max, have a number that moves; every other set is worked out from one of them each workout. No
   rating is needed anywhere.
   What is evidence and what is a choice: docs/EVIDENCE.md, Plans with more than one kind of set. */

import type { PlanWeek, SetLine, SetStyle } from './types';
import type { Done } from './model';
import type { Lift } from './nextload';

import { E1_MAX_REPS, e1At, floorOf, leadOf, sourceOf } from './formulas';
import { EPS, EPS_SAME } from './util';
import { BACK_OFF, FAILED_DAYS, gives, lands, lighterThan, nearest, PAST, shareOf, STUCK_RUN, under } from './nextload';

/** How much lighter a line on the way up is for each line it is away from the heaviest (practice: 5 to 15%). */
export const LINE_OFF = 0.1;
/** The training max found for a lift, as a share of its estimate (practice: 85 to 90%, room to add weight each round). */
export const MAX_START = 0.9;
/** How far a max goes up after a good round, as a share of it, in whole steps (a choice near the usual 5 and 10 lb). */
const MAX_UP = 0.025;
/** How far over a lift's max its all-out sets must be for the higher one to be offered (a choice). */
const MAX_OFFER = 1.1;
/** The reps kept back from a set done today that a line of fewer reps is guessed from (a choice: the reps to spare in that set aren't in its number). */
const GUESS_SPARE = 2;
/** The sets a plan on percentages finds its max from, each heavier, and the reps of each. */
export const FIND = { sets: 3, reps: 5 } as const;

/** The reps of a line. */
type Range = Pick<SetLine, 'lo' | 'hi'>;
/** What these rules read of a lift's loads: the next one either way, and the reps one gives from another. */
export type Loads = Pick<Lift, 'body' | 'reads' | 'below' | 'above'>;

/* ---------- the lines a style fills in ---------- */

/** What a style fills in from the lift's own sets and reps, one entry a week. One heavy set at the plan's floor before them, or on fives and under the same reps with the rest 10% lighter; four sets of two reps fewer each; or three weeks of percentages, the last set of each all-out. */
export function fillStyle(style: SetStyle, { n, lo, hi }: SetLine): PlanWeek[] {
  const one = (r: number, more: Partial<SetLine> = {}): SetLine => ({ n: 1, lo: r, hi: r, ...more });
  if (style === 'heavy')
    return [
      {
        lines: lo <= HEAVY_SAME ? [one(lo), { n, lo, hi, off: LINE_OFF }] : [one(floorOf(lo)), { n, lo, hi }]
      }
    ];
  if (style === 'pyramid') {
    const end = Math.max(Math.min(lo, PYRAMID.least), lo - PYRAMID.by);
    return [{ lines: PYRAMID.up.map(k => one(end + k * PYRAMID.by)) }];
  }
  return WEEKS_531.map(week => ({
    lines: week.map(([r, pc], i) => one(r, { pc, ...(i === week.length - 1 ? { out: true } : {}) }))
  }));
}
/** At this many reps and under, a heavy set has no lower number worth doing: it has the plan's own. */
const HEAVY_SAME = 5;
/** A pyramid: how many reps fewer each set is, the sets by how far over the last one's they are, and the fewest reps it ends at unless the plan has fewer. */
const PYRAMID = { by: 2, up: [3, 2, 1, 0], least: 3 } as const;
/** 5/3/1's three weeks: reps and share of the max (Wendler's own table). */
const WEEKS_531: readonly (readonly (readonly [number, number])[])[] = [
  [
    [5, 0.65],
    [5, 0.75],
    [5, 0.85]
  ],
  [
    [3, 0.7],
    [3, 0.8],
    [3, 0.9]
  ],
  [
    [5, 0.75],
    [3, 0.85],
    [1, 0.95]
  ]
];

/** A line's share of the heaviest line's load `w`, to the nearest load there is: lighter by its own percent, else a tenth for each line away. */
const shareAt = (L: Loads, lines: readonly SetLine[], i: number, w: number): number =>
  nearest(L, w, shareOf(w, L.body, 1 - (lines[i].off ?? LINE_OFF * Math.abs(i - leadOf(lines)))));
/** The load of line `i` where it takes a share of the heaviest line's, `w` (shareAt); and a step lighter again while its reps would be out of reach there, unless that leaves it far past its top. */
export function followAt(L: Loads, lines: readonly SetLine[], i: number, w: number): number {
  const lead = leadOf(lines),
    p = lines[i],
    top = lines[lead].hi;
  const reps = (y: number): number | null => {
    const n = lands(L, w, top, y);
    return n == null ? null : n - 1;
  };
  let x = shareAt(L, lines, i, w);
  for (let y = L.below(x); p.hi > top && y != null && !gives(reps(x), p.lo - 1); y = L.below(x)) {
    if ((reps(y) ?? 0) > p.hi + PAST + EPS) break;
    x = y;
  }
  return x;
}

/** The share's own load, where it is too heavy for the line's reps and followAt goes lighter; null where it isn't. */
export function easedFrom(L: Loads, lines: readonly SetLine[], i: number, w: number): number | null {
  const x = shareAt(L, lines, i, w);
  return followAt(L, lines, i, w) < x - EPS_SAME ? x : null;
}

/** The load nearest `want`, the lighter on a tie. */
function loadNear(L: Pick<Lift, 'below' | 'above'>, want: number): number {
  const down = L.below(want),
    up = L.above(want);
  // A load that is `want` itself is the one over what is under it, or under what is over it.
  const near = [down, up, down != null ? L.above(down) : null, up != null ? L.below(up) : null].filter(x => x != null);
  return near.reduce((b, x) => {
    const d = Math.abs(x - want) - Math.abs(b - want);
    return d < -EPS_SAME || (d < EPS_SAME && x < b) ? x : b;
  }, near[0] ?? want);
}
/** The load of a set at share `p` of a max, or of any load: the nearest one there is, the lighter on a tie. Body weight counts in the share. */
export const shareLoad = (L: Loads, max: number, p: number): number => loadNear(L, shareOf(max, L.body, p));

/* Each line's load for one workout, before anything is done. A line on its own reps after the heaviest never goes over
   it. A lighter week takes its share off every load, whatever it came from. */
/** The loads of a lift's lines: `own`, the number of a line on its own reps; `max`, the training max; `off`, how much lighter the week is. Null where nothing says one. */
export function loadsOf(
  L: Loads,
  lines: readonly SetLine[],
  { own, max = null, off = 0 }: { own: (i: number) => number | null; max?: number | null; off?: number | undefined }
): (number | null)[] {
  const lead = leadOf(lines),
    from = lines.map((_, i) => sourceOf(lines, i)),
    ofMax = (p: SetLine): number | null => (max == null ? null : shareLoad(L, max, p.pc ?? 1)),
    top = from[lead] === 'pc' ? ofMax(lines[lead]) : own(lead);
  return lines.map((p, i) => {
    const mine = i === lead ? top : from[i] === 'pc' ? ofMax(p) : from[i] === 'own' ? own(i) : null,
      w =
        from[i] === 'off'
          ? top == null
            ? null
            : followAt(L, lines, i, top)
          : from[i] === 'own' && mine != null && top != null
            ? Math.min(mine, top)
            : mine;
    return w == null || !off ? w : shareLoad(L, w, 1 - off);
  });
}

/** Whether two lines on their own reps ask the same thing: the same reps, and an all-out last set or none. */
export const sameAsk = (a: Pick<SetLine, 'lo' | 'hi' | 'out'>, b: Pick<SetLine, 'lo' | 'hi' | 'out'>): boolean =>
  a.lo === b.lo && a.hi === b.hi && !a.out === !b.out;

/* ---------- the sets left today ---------- */

/** The load the other lines follow today: the heaviest line's, or, where it came out too heavy, the heaviest its best set gives its own reps at. */
export function leadToday(L: Lift, w: number, reps: readonly number[]): number {
  const best = Math.max(...reps);
  return under(best, L.lo) ? (lighterThan(L, w, x => gives(lands(L, w, best, x), L.lo)) ?? w) : w;
}

/** The most a later set for `then` reps may be today after one of `reps` at `w` that was for `num`: what those reps still give it at; null, no limit, where they were over the floor of `num`, since a set stopped a rep early says little. */
export function heldTo(L: Loads, w: number, reps: number, num: number, then: number): number | null {
  if (reps > floorOf(num)) return null;
  const fits = (x: number): boolean => gives(lands(L, w, reps, x), then) && (reps > 0 || x < w - EPS_SAME);
  if (!fits(w)) return lighterThan(L, w, fits) ?? w;
  // With no reps to read, as a pull-up has with no body weight given, nothing says more than the load it was done at.
  let x = w;
  for (let y = L.reads ? L.above(x) : null; y != null && fits(y); y = L.above(x)) x = y;
  return x;
}

/** Of the heaviest line's workouts, oldest first, those that say something of its load: one the app itself held lower that day (`held`), its reps made, says nothing until the third in a row. */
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

/* ---------- a lift with nothing logged ---------- */

/** What a set says of a one-rep max here: an estimate, 13 reps and more read as 12. */
const estOf = (L: Loads, s: Done): number => e1At(s.w + L.body, Math.min(s.r, E1_MAX_REPS));
/** The set of the best estimate, or null with no rep done. */
export const bestOf = (L: Loads, sets: readonly Done[]): Done | null =>
  sets.filter(s => s.r > 0).reduce<Done | null>((b, s) => (b == null || estOf(L, s) > estOf(L, b) ? s : b), null);

/** The load of a line on a lift never done before today, from the sets done today: what the best of them gives at the middle of its reps, the nearest lighter load, with reps kept back where it asks fewer than that set had. Never over `cap`, the heaviest line's. Null with no rep done, or on a hold. */
export function firstGuess(L: Loads, sets: readonly Done[], p: Range, cap: number | null = null): number | null {
  const b = bestOf(L, sets);
  if (!b || !L.reads) return null;
  const r = Math.min(b.r, E1_MAX_REPS),
    mid = Math.round((p.lo + p.hi) / 2),
    want = mid + (mid < b.r ? GUESS_SPARE : 0);
  const fits = (x: number): boolean => gives(lands(L, b.w, r, x), want);
  let x = fits(b.w) ? b.w : (lighterThan(L, b.w, fits) ?? b.w);
  for (let y = L.above(x); y != null && fits(y); y = L.above(x)) x = y;
  return cap == null ? x : Math.min(cap, x);
}

/* ---------- the training max ---------- */

/* A max is of all a lift moves, as every share is, and is kept as a load: less the body weight, where the lift moves it.
   So it can be help on an assisted lift, and never under none added on any other. */
/** Load `x` as a training max: down to whole steps of `unit` (5 lb or 2.5 kg). */
function wholeMax(L: Loads, x: number, unit: number): number {
  const m = Math.floor(x / unit + EPS) * unit;
  if (L.body > 0) return L.below(0) == null ? Math.max(0, m) : m;
  return Math.max(unit, m);
}
/** The training max a lift's estimate gives, `est` being of all that is moved. */
export const maxStart = (L: Loads, est: number, unit: number): number =>
  wholeMax(L, shareOf(est - L.body, L.body, MAX_START), unit);
/** The training max that sets done stand for, by the best of them; null with no rep done. */
function maxOf(L: Loads, sets: readonly Done[], unit: number): number | null {
  const b = bestOf(L, sets);
  return b && maxStart(L, estOf(L, b), unit);
}
/** The training max of a lift that had none, from the workout that finds it: only once its sets are all done (FIND). */
export const findMax = (L: Loads, sets: readonly Done[], unit: number): number | null =>
  sets.length < FIND.sets ? null : maxOf(L, sets, unit);
/** The higher max to offer after a round, or null: what its all-out sets stand for, where that is far over the one there is. */
export function offerMax(L: Loads, max: number, outs: readonly Done[], unit: number): number | null {
  const m = maxOf(L, outs, unit);
  return m != null && m + L.body >= (max + L.body) * MAX_OFFER - EPS ? m : null;
}

/** How far a max goes up after a good round, in whole steps of `unit`, one at least. */
export const maxUp = (L: Loads, max: number, unit: number): number =>
  Math.max(1, Math.round(((max + L.body) * MAX_UP) / unit)) * unit;

/** A max about 10% lighter, after two short rounds or weeks away. */
export const maxBack = (L: Loads, max: number, unit: number): number =>
  wholeMax(L, shareOf(max, L.body, BACK_OFF), unit);

/** The reps an all-out set counts for at the load the plan asked: its own there; at another (no small plates, held lighter after a short set), what they are worth at it, 12 at most read. */
export function outReps(L: Loads, asked: number, s: Done): number {
  if (Math.abs(s.w - asked) < EPS_SAME || s.r <= 0) return Math.max(0, s.r);
  const n = lands(L, s.w, Math.min(s.r, E1_MAX_REPS), asked);
  return n == null ? s.r : Math.max(0, Math.floor(n + EPS));
}

/** How a finished round ended: one of its counted sets short of its reps; every one made; or, on one all-out set alone, exactly its reps and no more (`just`), which says less than one beaten. */
export type Round = 'short' | 'made' | 'just';
/** What a finished round says, from its counted sets: the all-out ones (`allOut`), or every set where it has none. `none`: there were two or more, and not one reached the floor of its reps. */
export function roundOf(sets: readonly { lo: number; r: number }[], allOut: boolean): { end: Round; none: boolean } {
  const made = sets.every(s => s.r >= s.lo),
    just = made && allOut && sets.length === 1 && sets[0].r === sets[0].lo;
  return {
    end: just ? 'just' : made ? 'made' : 'short',
    none: sets.length > 1 && sets.every(s => under(s.r, s.lo))
  };
}
/* The max for the next round, from every round done at this one. Beaten, up. Short, the same again: one bad day is asked
   once more; the second short round at this max, in a row or not, takes 10% off, and so does one where no set reached
   its floor. Just made, the same again, never counted as short, and the third in a row goes up. */
/** The max of the next round, and why. `rounds`, each finished round done at this max, oldest first; `none`, roundOf's of the last; `by`, the step typed. */
export function maxNext(
  L: Loads,
  max: number,
  rounds: readonly Round[],
  unit: number,
  { by = null, none = false }: { by?: number | null; none?: boolean } = {}
): { max: number; why: 'up' | 'again' | 'back' } {
  const run = rounds.slice(rounds.lastIndexOf('made') + 1),
    last = run[run.length - 1],
    up = { max: max + (by ?? maxUp(L, max, unit)), why: 'up' } as const,
    again = { max, why: 'again' } as const;
  if (!last) return rounds.length ? up : again;
  if (last === 'short')
    return none || run.filter(x => x === 'short').length > 1 ? { max: maxBack(L, max, unit), why: 'back' } : again;
  return run.length >= STUCK_RUN && run.slice(-STUCK_RUN).every(x => x === 'just') ? up : again;
}

/** Whether a round over several days is finished: every day waited for did its last week (`last`). Not waited for: a day out of the routine (`on` false), or not trained in FAILED_DAYS days (`ago`). */
export const roundOver = (days: readonly { on: boolean; ago: number; last: boolean }[]): boolean =>
  days.some(d => d.last) && days.every(d => d.last || !d.on || d.ago > FAILED_DAYS);
