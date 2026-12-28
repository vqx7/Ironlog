/* What a PR is called, and the PR scorer. A record is what was lifted (V, 2026-12-26): weight and reps make a PR, and a
   rating never makes one nor takes one away. */

import { E1_MAX_REPS, REP_PR_SHARE, prSameLoad, scoreOf, seeLoads } from './formulas';
import type { ExPoint, Exposure, ExerciseLike, Model, Pr } from './model';
import type { Unit } from './types';
import { EXIn, everySet } from './model';
import { EPS_SAME, EPS } from './util';
import { bwKnownAtIn, bwLoadIn, scoredIn } from './setread';

/** What a best estimate is called, in the list and in the recap. */
export const PR_BEST = 'Best Estimate';

/* ---------- the PR scorer ----------
   One rule for the PR list (idxPRsIn, a session at a time over a lift's
   stretch) and the toast as a set is ticked (livePR in worksets.ts, the set
   alone against the lift's sessions before), so the two read the same
   sessions and a drop set the same way. Sets are compared by their score, weight and reps alone (formulas.ts scoreOf). */

/** How a lift's sets are judged on a day: whether a score compares its loads (setread.ts scoredIn), and the part of its
    lifter's bodyweight they move, as weighed by that day (0 on any other lift). The sets before are read at the same
    bodyweight, so a kilogram gained is no PR; and a weigh-in made since changes no record. A day before the lifter's
    first weigh-in was judged with no bodyweight known, on weight added and reps alone, and stays so: the first weigh-in
    takes no PR of an earlier day away. */
interface PrRead {
  scored: boolean;
  base: number;
}
/** How lift `ex`'s sets of `date` are judged (above). */
export function prReadIn(M: Model, ex: ExerciseLike, date: string): PrRead {
  const weighed = !ex.bw || bwKnownAtIn(M, date) != null;
  return { scored: weighed && scoredIn(M, ex), base: weighed ? bwLoadIn(M, ex, date) : 0 };
}

/** What a lift's sessions so far are, as the next session's sets are judged against them. */
interface PrSoFar {
  /** The sets no other set matched on both load and reps (the rep PR frontier): the strongest is always one of them. */
  front: Pick<ExPoint, 'w' | 'r'>[];
  /** The heaviest load done so far, as logged, and the unit it was entered in. */
  prevMaxW: number;
  prevMaxU: Unit | null;
  /** Every load logged so far, with the unit it was entered in, for prSameLoad. */
  seen: Map<number, Unit | null>;
  /** Whether no session has been added yet: a lift's first session makes no PR. */
  none: boolean;
}

/** A lift with nothing logged yet, to judge sets against. */
export function prSoFar(): PrSoFar {
  return { front: [], prevMaxW: -Infinity, prevMaxU: null, seen: new Map<number, Unit | null>(), none: true };
}

const dominated = (h: PrSoFar, p: Pick<ExPoint, 'w' | 'r'>): boolean =>
  h.front.some(q => q.w >= p.w - EPS_SAME && q.r >= p.r);

/** Adds a session's sets to what later sets are judged against. */
export function prAdd(h: PrSoFar, x: Pick<Exposure, 'pts' | 'all'>): void {
  for (const p of everySet(x)) {
    if (p.r > 0 && p.w > h.prevMaxW) {
      h.prevMaxW = p.w;
      h.prevMaxU = p.u ?? null;
    }
    /* A rep PR is a set no earlier set matched on both load and reps. Only the sets no other matched can ever match a
       later one, so only those are kept: the same answers, and the list stays small over years of logs. */
    if (dominated(h, p)) continue;
    for (let k = h.front.length - 1; k >= 0; k--)
      if (p.w >= h.front[k].w - EPS_SAME && p.r >= h.front[k].r) h.front.splice(k, 1);
    h.front.push(p);
  }
  seeLoads(h.seen, everySet(x));
  h.none = false;
}

/** A PR as the scorer makes it, before the list gives it its date, session and lift: each kind of Pr without those three. */
export type PrMade = Each<Pr>;
/** Each member of a union of PRs without its date, session and lift (distributed, so each kind keeps its own fields). */
type Each<P> = P extends Pr ? Omit<P, 'date' | 'sid' | 'exId'> : never;

/* A longer set beside one of few enough reps to state a 1RM from is read as if it had stopped there (E1_MAX_REPS): past
   it the formulas spread too far to say which of the two is the stronger. So 80 x 10 after 75 x 15 is a PR, as All-Time
   Bests shows its estimate as the best, and 100 x 18 after 120 x 8 is not (V, 2026-11-04). Two longer sets are compared
   rep for rep. */
/** How strong set `p` is against set `q`, 1 being as strong. Against a set of no load (reps alone, or help on a lift not scored), any load is stronger and none is as strong. */
const besideIn = (read: PrRead, p: Pick<ExPoint, 'w' | 'r'>, q: Pick<ExPoint, 'w' | 'r'>): number => {
  const upTo = Math.min(p.r, q.r) > E1_MAX_REPS ? Infinity : E1_MAX_REPS,
    of = (x: Pick<ExPoint, 'w' | 'r'>): number => scoreOf(read.base + x.w, Math.min(x.r, upTo));
  return of(q) > 0 ? of(p) / of(q) : 1 + Math.sign(of(p));
};

/** Judges a session's sets against what came before (h): the PR it makes, one a session, the biggest news first; null with none. */
function prJudge(
  ex: ExerciseLike,
  h: PrSoFar,
  read: PrRead,
  sets: readonly ExPoint[],
  heaviestHere = -Infinity
): PrMade | null {
  if (h.none) return null;
  const score = (q: Pick<ExPoint, 'w' | 'r'>): number => scoreOf(read.base + q.w, q.r);
  /* Each set at the load its PRs judge it at (prSameLoad: changing
     units or gyms is not a PR), and as logged (at), which the PR list
     shows. The earlier sets stay as logged: a set is only ever judged
     lighter, so this can take a PR away and never make one. */
  const judged = sets.map(at => ({ at, w: prSameLoad(at.w, at.u ?? null, h.seen), r: at.r }));
  type Judged = (typeof judged)[number];
  // How strong a set is against the strongest before it, as the two are measured beside each other.
  const against = (p: Pick<ExPoint, 'w' | 'r'>): number => Math.min(...h.front.map(q => besideIn(read, p, q)));
  const strongest = (a: readonly Judged[]): Judged | undefined =>
    [...a].sort((p, q) => score(q) - score(p) || q.w - p.w || q.r - p.r)[0];
  /* A weight PR: more weight than any earlier working set of the lift, as logged (added load on a bodyweight lift, less
     help on an assisted one). It is a rep PR by definition too, but shows as a weight PR (V: "a new weight and rep PR in
     the same set marks it as a rep PR"). `heaviestHere`: the heaviest set of the session before the one judged alone
     (prOfSet). A set lighter than it is no Weight PR however heavy against the sessions before, and is named by its next
     kind (145 x 10 after 155 x 7: a best estimate); one as heavy is, so the session's weight PR is its strongest set at
     its new heaviest weight. */
  const heavy = ex.timed
    ? []
    : judged.filter(p => p.r > 0 && p.w > h.prevMaxW + EPS_SAME && p.w + EPS_SAME >= heaviestHere);
  const wTop = Math.max(...heavy.map(p => p.w));
  const wPR = strongest(heavy.filter(p => p.w >= wTop - EPS_SAME));
  // A best estimate: a set stronger than every one before it, of the reps a 1RM is stated from.
  const top = read.scored ? strongest(judged.filter(p => p.r > 0 && p.r <= E1_MAX_REPS)) : undefined;
  const est = top && against(top) > 1 + EPS_SAME ? top : undefined;
  const bestStated = Math.max(0, ...h.front.map(q => scoreOf(read.base + q.w, Math.min(q.r, E1_MAX_REPS))));
  /* A rep PR: more reps at its load than any earlier set as heavy did, counted only when the set is at least 90% as
     strong as the strongest before it, a convention. Were any new load and rep pairing to count, 40 kg x 10 after
     95 kg x 5 would be a PR and the demo would show 54 PRs in 14 days. */
  const repPR = strongest(judged.filter(p => p.r > 0 && !dominated(h, p) && against(p) >= REP_PR_SHARE - EPS));
  /* big: a PR that is counted and announced (not "8 new PRs" in a fifth session, every load step a weight PR and every
     added rep a rep PR): on a lift a score compares, a set stronger than every earlier one, or as strong with more reps
     than any set as heavy. A heavier set or more reps that is not stays in the list, the heavier set named in the recap
     as Heaviest yet. A lift with no score (a hold, a lift that turns about a joint, a bodyweight lift before any
     weigh-in) keeps every kind. A PR is a PR whatever the day is called (V 2026-10-18). */
  const big = !read.scored || judged.some(q => against(q) > 1 + EPS || (against(q) >= 1 - EPS && !dominated(h, q)));
  // What the estimate of a set shows, as logged, and what it beat.
  const shown = (p: Judged): number => score(p.at);
  if (wPR) {
    const own = est && est === wPR;
    return {
      type: 'Weight PR',
      w: wPR.at.w,
      u: wPR.at.u ?? null,
      r: wPR.r,
      prevW: h.prevMaxW,
      prevU: h.prevMaxU,
      value: own ? shown(wPR) : null,
      prev: own ? bestStated : null,
      big
    };
  }
  if (est)
    return { type: 'e1RM', w: est.at.w, u: est.at.u ?? null, r: est.r, value: shown(est), prev: bestStated, big };
  if (repPR)
    return {
      type: 'Rep PR',
      w: repPR.at.w,
      u: repPR.at.u ?? null,
      r: repPR.r,
      prevR: Math.max(0, ...h.front.filter(q => q.w >= repPR.w - EPS_SAME).map(q => q.r)),
      big
    };
  return null;
}

/* A set's PR, as the gym says it and the list counts it: one rule for both (ruling 17 with the session's earlier sets,
   V 2026-11-17). Judged against the sessions before (prJudge), its kind named by the heaviest set done before it in
   the session (a set lighter than one before it is no Weight PR), and none where a set done before it in the session,
   itself a PR, is as strong: a higher score, or the same score with as many reps at as much load. So 100 x 9 after
   100 x 10 is no new best, and 102.5 x 8 after 100 x 10 is Heaviest yet, not a PR. Only counted news (big). */
/** The PR set `p` makes after the session's working sets `before` (in order), as said and counted (above), or null. */
export function prOfSet(
  ex: ExerciseLike,
  h: PrSoFar,
  read: PrRead,
  before: readonly ExPoint[],
  p: ExPoint
): PrMade | null {
  if (!(p.r > 0)) return null;
  // A set judged alone against the sessions before, after a session's sets as heavy as `heaviest`: counted news, or null.
  const alone = (q: ExPoint, heaviest: number): PrMade | null => {
    const pr = prJudge(ex, h, read, [q], heaviest);
    return pr && pr.big ? pr : null;
  };
  const done = before.filter(q => q.r > 0);
  const pr = alone(p, Math.max(-Infinity, ...done.map(q => q.w)));
  if (!pr) return null;
  const asStrong = (q: ExPoint): boolean => {
    const was = besideIn(read, q, p);
    return was > 1 + EPS || (was >= 1 - EPS && q.w >= p.w - EPS && q.r >= p.r);
  };
  return done.some(q => asStrong(q) && alone(q, -Infinity)) ? null : pr;
}

/* The PR a session counts, as its sets were said one by one (prOfSet): the biggest news among them, a weight PR first
   (the heaviest), then a best estimate (the highest), then a rep PR (the strongest). Judged as a whole, a session
   would name a best estimate from one set and count it by another set's strength, and the recap say Best estimate
   where the toast had said Rep PR. Null when no set counts one: the session's own judgement then names what it did
   (Heaviest yet), not counted. */
function prCounted(ex: ExerciseLike, h: PrSoFar, read: PrRead, sets: readonly ExPoint[]): PrMade | null {
  // The kinds, the smallest news first.
  const ORDER: readonly PrMade['type'][] = ['Rep PR', 'e1RM', 'Weight PR'];
  const rank = (t: PrMade['type']): number => ORDER.indexOf(t);
  let top: { pr: PrMade; key: readonly [number, number] } | null = null;
  for (const [i, p] of sets.entries()) {
    const pr = prOfSet(ex, h, read, sets.slice(0, i), p);
    if (!pr) continue;
    // Within a kind: the heaviest weight PR, then the strongest set.
    const key = [pr.type === 'Weight PR' ? pr.w : 0, scoreOf(read.base + p.w, p.r)] as const;
    const more = top ? rank(pr.type) - rank(top.pr.type) || key[0] - top.key[0] : 1;
    if (!top || more > EPS_SAME || (more >= -EPS_SAME && key[1] > top.key[1] + EPS_SAME)) top = { pr, key };
  }
  return top && top.pr;
}

/* Step 4: one lift's PRs, in order, into prs, each session judged against those
   before it in its stretch by the PR scorer above. Each PR keeps its session
   (sid), so two sessions on one day never share one. */
/** Adds one lift's PRs over its sessions on one machine to `prs`. */
export function idxPRsIn(M: Model, id: string, exps: readonly Exposure[], prs: Pr[]): void {
  const ex = EXIn(M, id);
  const h = prSoFar();
  for (const x of exps) {
    // Drop sets never feed a PR or a best (a block of drop sets alone is no Weight PR, in the list or the toast).
    if (x.dropOnly) continue;
    const read = prReadIn(M, ex, x.date);
    const whole = prJudge(ex, h, read, everySet(x));
    /* With no set counting one, the session's own judgement names what it did and is not counted: judged as a whole it
       would be counted when any set was stronger than ever, a set no toast announces. */
    const counted = prCounted(ex, h, read, everySet(x));
    const pr = counted ?? (whole ? { ...whole, big: false } : null);
    /* A set heavier than any before that is not the PR counted, after a stronger one (102.5 x 8 after 100 x 10): said
       once, quietly, as Heaviest yet, beside the PR (ruling 17). */
    const heavy =
      counted &&
      whole &&
      whole.type === 'Weight PR' &&
      !(counted.type === 'Weight PR' && counted.w >= whole.w - EPS_SAME)
        ? { w: whole.w, u: whole.u, r: whole.r }
        : null;
    if (pr) prs.push({ date: x.date, sid: x.sid, exId: id, ...pr, ...(heavy ? { heavy } : {}) });
    prAdd(h, x);
  }
}
