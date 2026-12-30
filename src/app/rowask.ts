/* What each set of a workout is asked, as its row shows it in gray: the load (oddloads.ts greyWIn) and the reps at that
   load. A gray load and its reps always belong together, since one tap saves both: reps done at another load are never
   shown beside this one (205 x 5 then 175 x 10 last time showed "205 x 10"). Everything that shows, fills, scores or saves
   a set's gray numbers reads them here. Each function that reads the log takes the model first. */

import type { DraftBlock, DraftSet, OpenWorkout, Session } from './types';
import type { Model } from './model';
import { EXIn, liftModelIn } from './model';
import { effWIn, oddLoadIn, oddRepsIn, repeatedIn } from './oddloads';
import { bwRefLoadIn, rirEstIn } from './setread';
import type { ReadDay } from './setread';
import { E1_MAX_REPS, E1_MAX_RIR, fitE, rtfAt } from './formulas';
import { noE1 } from './library';
import { sessCmp } from './records';
import { lastDup } from './session';
import { EPS_SAME } from './util';
import { isMain } from './setkinds';

const sameLoad = (a: number, b: number): boolean => Math.abs(a - b) < EPS_SAME;

/* Last time's reps for row si. lastR lists last session's working sets in
   order (no warm-ups, no drop sets), so a row's number is found by counting
   the working rows above it. Indexing by row put a warm-up added at the top
   on last time's first set, and shifted every set below it by one. A later
   block of the same lift: last time's reps are one merged list and the
   split is not recorded, so none is offered; the grey reps fall back to the
   set above or the bottom of the range, as the Last column shows dashes. */
/** Last time's reps for working row si of a block, whatever the load, or null. */
export function lastRForIn(M: Model, b: DraftBlock, si: number): number | null {
  const s = b.sets[si];
  if (!s || !isMain(s) || !Array.isArray(b.lastR)) return null;
  const d = M.s.draft;
  const bi = d && d.ex ? d.ex.indexOf(b) : -1;
  if (d && bi > 0 && lastDup(d, bi)) return null;
  const v = b.lastR[b.sets.slice(0, si).filter(isMain).length];
  return v != null && v > 0 ? v : null;
}

/** The load last time's reps (lastR) are for: as the suggestion says it (lastW), or in a workout begun before it was kept, the load they were shown for then. */
const lastLoadOf = (b: DraftBlock): number | null =>
  b.lastW ?? (b.tgt && b.tgt.kind === 'load' ? null : (b.tgt?.w ?? b.sw ?? null));

/* The reps in gray, which the checkmark, auto-mark and the keyboard's Done take as the set's reps. For a working set at
   the load its row holds or shows, the first of these there is:
   - under a set the app moved the next ones from, at the load it moved them to: the reps done there since, else what the
     estimate expects there (nextSetsIn);
   - a plan that names one number (5 x 5) shows that number (V, 2026-12-25), at a new load too, or last time's where they
     went past it at the same load;
   - at the load a target asks for in every set: last time's reps for that set where they were done at that load and
     reached it, else the set above's there, else the reps expected (Target's r), or the target's own. Last
     time's at another load are not shown, as a tick would log reps never done at this one;
   - last time's reps for that set, at last time's load only; on a day with nothing to beat (a deload, a lighter day, a
     return, an injury) the reps asked, whatever the load, since those sets are kept easy and say nothing of what a load allows;
   - the reps of the nearest set above done at this load;
   - at any other load, typed by the lifter: what the last set done says it allows at the same effort (atLoadIn);
   - with no estimate to read (a hold, a first session, bodyweight unknown): last time's, the set above's, the bottom of the range.
   Reps typed and not yet ticked that the app would ask about (oddRepsIn) stay in their own row, as a load far off does
   (greyWIn), until fixed or logged as typed. Warm-ups and drop sets have their own (warmDropRIn). */
/** The reps row `si` of block `b` shows in gray, or null. */
export function greyRIn(M: Model, b: DraftBlock | null | undefined, si: number): number | null {
  const s = b && b.sets[si];
  if (!b || !s) return null;
  if (!isMain(s)) return warmDropRIn(M, b, si);
  const w = effWIn(M, b, si, dateOf(M)),
    mine = repeatedIn(M, b, si);
  // A load typed over the repeated one is read as any typed load is.
  if (mine?.r != null && (w == null || mine.w == null || sameLoad(w, mine.w))) return mine.r;
  return repsAtIn(M, b, si, w);
}

/** The reps asked of working row `si` at load `w` (above), whatever load the row holds. */
function repsAtIn(M: Model, b: DraftBlock, si: number, w: number | null): number | null {
  const ex = EXIn(M, b.exId),
    date = dateOf(M);
  // With no load to compare (a first session, nothing typed), reps are read as at one load.
  const here = (at: number | null | undefined): boolean => w == null || (at != null && sameLoad(w, at));
  /** The reps of the nearest working set above, from row `from` on, that has some, at this row's load only when `same`. */
  const above = (from: number, same: boolean): number | null => {
    for (let i = si - 1; i >= from; i--) {
      const x = b.sets[i];
      if (hasReps(M, b, x) && (!same || here(effWIn(M, b, i, date)))) return Number(x.r);
    }
    return null;
  };
  const t = b.tgt,
    toLoad = !!t && t.kind === 'load',
    lo = +b.plan.repMin,
    last = lastRForIn(M, b, si),
    there = last != null && here(lastLoadOf(b));
  const asked = toLoad && +(t.repMin ?? 0) > 0 ? +(t.repMin ?? 0) : lo > 0 ? lo : null;
  // Under the app's own move, or after a step up that gives fewer reps than the plan's at first: the row to look above from, and the reps expected there.
  const byApp =
    b.adj && si > b.adj.at && here(b.adj.w)
      ? { from: b.adj.at + 1, r: b.adj.r }
      : toLoad && t.r != null && here(t.w)
        ? { from: 0, r: t.r }
        : null;
  const next = byApp ? (above(byApp.from, true) ?? byApp.r) : null;
  // One rep more than last time (nextload.ts oneMore).
  const more = there ? t?.more?.[b.sets.slice(0, si).filter(isMain).length] : undefined;
  if (more) return more;
  // On a jump taken for want of any other way up, a plan of one number is asked for the fewest reps fine there.
  const few = next != null && toLoad && +(t.repMin ?? 0) < lo;
  // A hold with nothing to beat (a deload, a return) is asked for less than its plan says, which last time's seconds hold (suggestTimedIn).
  if (!few && lo > 0 && lo === +b.plan.repMax && (!ex.timed || t)) {
    return there && t && !byApp ? Math.max(lo, last) : lo;
  }
  if (next != null) return next;
  if (toLoad && here(t.w)) return there && last >= (asked ?? 0) ? last : (above(0, true) ?? asked);
  if (there || (!t && last != null)) return last;
  return above(0, true) ?? atLoadIn(M, b, si, w, last) ?? (toLoad ? null : last) ?? above(0, false) ?? asked;
}

const dateOf = (M: Model): string => M.s.draft?.date ?? M.today();
/** Whether a row above is a working set with reps the rows under it may repeat: done, or typed and not far off. */
const hasReps = (M: Model, b: DraftBlock, x: DraftSet): boolean =>
  isMain(x) && +(x.r ?? 0) > 0 && (!!x.done || !oddRepsIn(M, b, x));

/* What a load allows by the set nearest to it in time, the last one done above it, else last time's set for this row:
   the reps that load leaves at that set's own effort, by the estimate every load is found with (fitE), to the nearest
   rep, 1 at the least. Never past the top of the range, the reps an estimate can be trusted to (E1_MAX_REPS) and the reps
   that set had, so a far lighter load typed is not met with thirty. Null where nothing can be estimated, or the load is far off and about to be
   asked about. */
/** The reps load `w` allows in row `si`, or null; `last` is last time's reps for the row. */
function atLoadIn(M: Model, b: DraftBlock, si: number, w: number | null, last: number | null): number | null {
  M = liftModelIn(M, EXIn(M, b.exId));
  const ex = EXIn(M, b.exId),
    date = dateOf(M);
  if (w == null || ex.timed || noE1(ex)) return null;
  // A load typed in the row and not ticked, far off: about to be asked about.
  const own = b.sets[si];
  if (own && !own.done && own.w != null && sameLoad(w, own.w) && oddLoadIn(M, b, si, date) != null) return null;
  const bw = bwRefLoadIn(M, ex);
  if (ex.bw && !(bw > 0)) return null;
  // Read as a row of the workout open, as once it is saved; a block of none, as of today.
  const at: ReadDay = M.s.draft && M.s.draft.ex.includes(b) ? M.s.draft : M.today();
  let from: { w: number; r: number; rir: DraftSet['rir'] } | null = null;
  for (let i = si - 1; i >= 0 && !from; i--) {
    const x = b.sets[i],
      xw = hasReps(M, b, x) ? effWIn(M, b, i, date) : null;
    if (xw != null && (x.done || oddLoadIn(M, b, i, date) == null)) from = { w: xw, r: Number(x.r), rir: x.rir };
  }
  const lw = lastLoadOf(b);
  if (!from && last != null && lw != null) from = { w: lw, r: last, rir: null };
  if (!from) return null;
  const q = Math.min(rirEstIn(M, { rir: from.rir }, ex, at) ?? 0, E1_MAX_RIR);
  const est = fitE(from.w + bw, from.r, q);
  const f = est == null ? null : rtfAt(est, w + bw);
  return f == null
    ? null
    : Math.max(1, Math.min(Math.round(f - q), Math.max(+b.plan.repMax || 0, E1_MAX_REPS, from.r)));
}

/* The grey reps of a warm-up or a drop set (V's decision 3 of 2026-10-27;
   with none, their checkmark would ask for reps): what that row did last time, the warm-up or drop in the same place
   among the lift's warm-ups or drops in the last session that did it. With
   none, a drop takes the set before it (its reps, else its grey reps), and a
   warm-up the top of the range. A lift done twice in this session has no
   last time of its own, as its working rows have none (lastDup). */
function warmDropRIn(M: Model, b: DraftBlock, si: number): number | null {
  const s = b.sets[si];
  if (!s) return null;
  const warm = !!s.warm;
  if (warm && s.wr) return s.wr;
  const same = (x: Pick<DraftSet, 'warm' | 'drop'>): boolean => (warm ? !!x.warm : !x.warm && !!x.drop);
  const k = b.sets.slice(0, si).filter(same).length;
  const d = M.s.draft;
  const bi = d ? d.ex.indexOf(b) : -1;
  const lr = d && !(bi > 0 && lastDup(d, bi)) ? lastRowRIn(M, b.exId, d, same, k) : null;
  if (lr != null) return lr;
  if (!warm) {
    const x = si > 0 ? b.sets[si - 1] : undefined;
    if (!x) return null;
    return +(x.r ?? 0) > 0 ? +(x.r ?? 0) : greyRIn(M, b, si - 1);
  }
  const top = +b.plan.repMax;
  return top > 0 ? top : null;
}

/** The reps of row k among the rows `same` picks, in the last session before this one that did the lift (its blocks of the lift in order), or null. */
function lastRowRIn(
  M: Model,
  exId: string,
  d: Pick<OpenWorkout, 'id' | 'date'>,
  same: (x: { warm?: boolean | undefined; drop?: boolean | undefined }) => boolean,
  k: number
): number | null {
  let last: Session | null = null;
  for (const x of M.s.sessions)
    if (x.id !== d.id && x.date <= d.date && x.ex.some(e => e.exId === exId) && (!last || sessCmp(last, x) < 0))
      last = x;
  if (!last) return null;
  const rows = last.ex.filter(e => e.exId === exId).flatMap(e => e.sets.filter(same));
  const r = rows[k] ? +(rows[k].r ?? 0) : 0;
  return r > 0 ? r : null;
}

/* The load the app itself last asked of a row: where it moved the sets under one to (adj), which every set after keeps
   being asked (each set done holds what it was asked, sg) until it moves them again, else the suggestion. A load the
   lifter typed is theirs, and the sets under it that repeat it were still asked the app's. */
/** The load the app asks of row `si`, or null with none. */
function askedLoad(b: DraftBlock, si: number): number | null {
  for (let i = si - 1; i >= 0; i--) {
    const x = b.sets[i];
    if (!x || !isMain(x)) continue;
    if (b.adj && b.adj.at === i) return b.adj.w;
    if (x.sg?.[0] != null) return x.sg[0];
  }
  return b.sw ?? null;
}

/** What the app asks of working row `si`: its load and the reps asked at that load, whatever load the lifter typed there. */
export function askedIn(M: Model, b: DraftBlock, si: number): [number | null, number | null] {
  const w = askedLoad(b, si);
  return [w, repsAtIn(M, b, si, w)];
}
