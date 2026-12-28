/* A lift's bests: its bests up to a date (a past session's, read as it was then),
   the sessions a set is judged a PR against, its all-time bests, and the lifts a new one is within reach of. Each takes
   the model first (model.ts) and reads the index of the log. */

import type { ExPoint, ExStat, Exposure, ExerciseLike, Model, Pr } from './model';
import { EPS_SAME, daysBetween } from './util';
import { EXIn, everySet, onMachine, exOnIn } from './model';
import { REACH_REPS, prSameLoad, sameRR, scoreOf, seeLoads, statedE1 } from './formulas';
import type { Unit } from './types';
import { prAdd, prOfSet, prReadIn, prSoFar } from './prs';
import { IDXIn, liftReadIn } from './logindex';

/* The bests a lift had up to a date, for a past session entered after later
   ones: the same fields exStats gives for the whole log. No "easier"
   read, since that is about the lift now. */
export function statsUpToIn(M: Model, exId: string, exps: readonly Exposure[]): LiftBests {
  const now: Partial<ExStat> = IDXIn(M).exStats[exId] || {};
  return { ...bestsOf(exps, now.rr), rr: now.rr, easier: null };
}
/** The best estimate among a lift's sessions, in the rep range given and in any. */
function bestsOf(
  exps: readonly Exposure[],
  rr: ExStat['rr'] | undefined
): { best: number | null; bestAll: number | null } {
  const top = (xs: readonly Exposure[]): number | null =>
    xs.reduce<number | null>((a, x) => (x.best != null && (a == null || x.best > a) ? x.best : a), null);
  return { best: top(exps.filter(x => sameRR(x.rr, rr))), bestAll: top(exps) };
}

/** A lift's bests as the engine reads them: the whole log's (exStats), or those up to a date (statsUpTo). */
export type LiftBests = Pick<ExStat, 'best' | 'bestAll'> & {
  rr?: ExStat['rr'] | undefined;
  easier?: ExStat['easier'] | undefined;
};

/* The sessions a set being logged is judged against: the lift's up to its day (a past workout entered after later ones
   reads only those up to it), or null when it has none yet. */
/** The sessions of a lift a set being logged on `date` is judged against for a PR (above). */
export function prBeforeIn(M: Model, exId: string, date: string): Exposure[] | null {
  /* A set in a saved workout open for editing (History's Edit) is judged against the sessions before it, as the PR
     list judges it once saved, never against its own saved copy (its 100 x 8 would lose the Weight PR the list
     counts). Only this judgement leaves the copy out; the lift's history, bests and trend still show the workout as
     saved until the edit is (left out of every reader, the history sheet's best set would disagree with the PR list
     during an edit). */
  const ed = M.s.draft && M.s.draft.editingId;
  const read = liftReadIn(M, exId, date || undefined);
  const exps = ed ? read.filter(x => x.sid !== ed) : read;
  return exps.length ? exps : null;
}

/** One record on the bests board: the set, the day it was first reached and the session it was in (the recap's). */
type BestAt = { p: ExPoint; date: string; sid: string };

/* All-time bests, judging sets as the PR list does (prs.ts): per lift, its best set and the best of those a 1RM is
   stated from, its heaviest set, and the rep records, for every load the most reps where no heavier set did
   as many. The same rules, so the board and the PR feed agree, on a load typed in the other unit too (155 lb after 70
   kg is no new heaviest or best estimate: each set is judged at
   the earlier load it stands for (prSameLoad), and shown as logged). Each
   record carries the date it was first reached, and on a bodyweight lift the total of that day, so no later weigh-in
   changes it; up to a date, the sessions
   on or before it only (a past workout's Heaviest line never names a set
   from after its day). */
/** A lift's records: its best set by its score, the best a 1RM is stated from with that estimate (`v`), its heaviest set, its rep records and the newest of their dates. */
export interface Records {
  top: BestAt | null;
  est: (BestAt & { v: number }) | null;
  heavy: BestAt | null;
  front: BestAt[];
  last: string | undefined;
}
/** A lift's records (above) up to a date, or null with nothing logged. */
export function allTimeBestsIn(M: Model, id: string, upTo?: string): (Records & { ex: ExerciseLike }) | null {
  const all = IDXIn(M).byEx[id];
  // On the machine in use (picked in the workout open, else the one last done on): another machine's loads are no record here.
  const exps = all ? liftReadIn(M, id, upTo || undefined) : all;
  if (!exps || !exps.length) return null;
  const ex = EXIn(M, id);
  return { ex, ...recordsOfIn(M, ex, exps) };
}

/** A lift's records on one of its machines, whichever is in use; null with nothing logged on it. */
export function bestsOnIn(M: Model, id: string, mk: string): Records | null {
  const exps = onMachine(IDXIn(M).byEx[id] || [], mk);
  return exps.length ? recordsOfIn(M, exOnIn(M, id, mk), exps) : null;
}

/* The best since you came back (V 2026-11-10: an old best is never denied, never made a goal, and the
   lifter sees when they hit new numbers): a lift's records over its sessions since its last long break, read as the
   board reads them (since a new machine or gym too), with the day it came back. None when it has had no long break,
   so a lift trained on through deloads and short breaks shows its bests as before. */
/** A lift's records since it came back from its last long break, the day it came back and how many days it was away; null with no long break. */
export function sinceBackIn(
  M: Model,
  id: string
): (Pick<Records, 'top' | 'est' | 'heavy'> & { from: string; away: number; first: boolean }) | null {
  const all = IDXIn(M).byEx[id];
  const exps = all ? liftReadIn(M, id) : [];
  // Its last long break on the machine, read on every machine (markBreaks).
  const i = Math.max(0, exps.map(x => !!x.lbr).lastIndexOf(true));
  if (!i) return null;
  const back = exps.slice(i);
  const r = recordsOfIn(M, EXIn(M, id), back);
  return {
    from: back[0].date,
    away: daysBetween(exps[i - 1].date, back[0].date),
    top: r.top,
    est: r.est,
    heavy: r.heavy,
    first: back.length === 1
  };
}

/** A lift's records over some of its sessions (in date order), each dated when first reached. */
function recordsOfIn(M: Model, ex: ExerciseLike, exps: readonly Exposure[]): Records {
  type Kept = BestAt & { j: number };
  let top: Kept | null = null,
    est: (Kept & { v: number }) | null = null,
    heavy: Kept | null = null;
  const front: Kept[] = [];
  const seen = new Map<number, Unit | null>();
  for (const x of exps) {
    // Drop sets are left out, as the board's help says, a block of drop sets alone too.
    if (x.dropOnly) continue;
    const { scored, base } = prReadIn(M, ex, x.date);
    const at = { date: x.date, sid: x.sid };
    // Judged at the load it stands for (`j`): the same weight in the other unit is no heavier.
    const sets = everySet(x).map(p => ({ p, j: prSameLoad(p.w, p.u ?? null, seen), ...at }));
    // The stronger of two sets, both at this day's bodyweight; with no score to compare loads by, the heavier, then the one of more reps.
    const beats = (a: Kept, b: Kept | null): boolean => {
      if (!b) return true;
      const d = scored ? scoreOf(base + a.j, a.p.r) - scoreOf(base + b.j, b.p.r) : a.j - b.j;
      return Math.abs(d) > EPS_SAME ? d > 0 : a.p.r > b.p.r;
    };
    const fresh: Kept[] = [];
    for (const k of sets) {
      if (beats(k, top)) top = k;
      const v = scored ? statedE1(base + k.p.w, k.p.r) : null;
      if (v != null && beats(k, est)) est = { ...k, v };
      if (!heavy || k.j > heavy.j + EPS_SAME || (Math.abs(k.j - heavy.j) < EPS_SAME && k.p.r > heavy.p.r)) heavy = k;
      if (!front.some(q => q.j >= k.j - EPS_SAME && q.p.r >= k.p.r)) fresh.push(k);
    }
    for (const k of fresh) {
      if (front.some(q => q.j >= k.j - EPS_SAME && q.p.r >= k.p.r)) continue;
      for (let i = front.length - 1; i >= 0; i--)
        if (k.j >= front[i].j - EPS_SAME && k.p.r >= front[i].p.r) front.splice(i, 1);
      front.push(k);
    }
    seeLoads(seen, everySet(x));
  }
  front.sort((a, b) => b.j - a.j);
  const dates = [...front, top, est, heavy].flatMap(k => (k ? [k.date] : [])).sort();
  return { top, est, heavy, front, last: dates[dates.length - 1] };
}

/** A lift a PR is within reach of (withinReachIn): its last top set, and the reps more at that load that make one, with its kind. */
interface Reach {
  id: string;
  p: ExPoint;
  k: number;
  type: Pr['type'];
}
/* The lifts being trained now whose next session can set a PR with a rep or two more than their last top set, at its
   load and effort, judged by the one PR rule against the sessions on the machine in use (prOfSet): something to work
   toward that a set in the next session makes, never a prediction. A last session done lighter, a timed hold, a
   lift with no reps logged and one with fewer sessions than a trend needs are left out. Smallest gap first, then by name. */
/** Sessions of a lift before a PR is said to be near: its first ones set the record, every set a PR (a convention). */
const REACH_FROM = 3;
/** The lifts a PR is within REACH_REPS reps of, as Stats' Work Toward lists them. */
export function withinReachIn(M: Model): Reach[] {
  const I = IDXIn(M);
  const out: Reach[] = [];
  for (const [id, st] of Object.entries(I.exStats)) {
    const ex = EXIn(M, id);
    if (!st || !st.current || !st.fresh || ex.timed) continue;
    const xs = liftReadIn(M, id);
    // Within reach of a record needs a record to be near: a lift's first sessions set its baseline, every set a PR.
    if (xs.length < REACH_FROM) continue;
    const last = xs[xs.length - 1];
    if (!last || last.light || last.deload) continue;
    // The top set: the heaviest, then the most reps at it.
    const p = everySet(last)
      .filter(q => q.r > 0)
      .reduce<ExPoint | null>(
        (a, q) => (!a || q.w > a.w + EPS_SAME || (Math.abs(q.w - a.w) <= EPS_SAME && q.r > a.r) ? q : a),
        null
      );
    if (!p) continue;
    const h = prSoFar();
    for (const x of xs) if (!x.dropOnly) prAdd(h, x);
    for (let k = 1; k <= REACH_REPS; k++) {
      const pr = prOfSet(ex, h, prReadIn(M, ex, M.today()), [], { ...p, r: p.r + k });
      if (pr) {
        out.push({ id, p, k, type: pr.type });
        break;
      }
    }
  }
  return out.sort((a, b) => a.k - b.k || EXIn(M, a.id).name.localeCompare(EXIn(M, b.id).name));
}
