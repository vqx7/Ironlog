/* Loads and reps far off: a set ticked at a load far from the lift's own, under the bar, or at 0
   where the lift is loaded, asked about before it is logged; and the load a row of a workout shows in grey, which
   passes over a load far off. Each function that reads the log takes the model first. */

import type { DraftBlock, DraftSet, Unit } from './types';
import type { Model } from './model';

import { EXIn, UIn, liftModelIn, everySet } from './model';
import { IDXIn, liftReadIn } from './logindex';
import { liftMaxIn, loadFloorIn, rackTolIn } from './gym';
import { fmtWIn, loadLabelIn } from './loads';
import { EPS, pctOf, timesWord } from './util';
import { LIGHTER_LOAD, sinceLongBreak } from './formulas';
import { unitOnGrid } from './units';
import { bwAtIn, bwLoadIn } from './setread';
import { isMain, isMissed, isWork, mostReps } from './setkinds';

/* ---------- a row's grey load ---------- */

/* The load a row shows in grey while its load field is empty, and the load settleLoad writes in when the set is
   ticked or saved at Finish: the load of the nearest working set above that has one, else the block's suggestion;
   none on a warm-up or a drop set. A missed set's load (a lift tried and not made) is passed over, so the row under it
   shows the last load done, unless the app moved the sets under it from there, or was told to keep them. So is a load typed and not yet ticked that the app would ask about (oddLoadIn): a slipped
   digit stays in its own row, and the rows under it, the step strip on them and a set added keep what they showed
   until it is fixed, or logged as typed, when it is the session's own. After a set the app adjusted from (b.adj),
   the rows under it carry the adjusted load; after one the lifter tapped Keep under (nx), the load Keep named. */
/** The row of block `b` the grey load of row `si` comes from: an index, -1 for the block's suggestion, or null for
    none (a warm-up or a drop set). */
export function greyFromIn(M: Model, b: DraftBlock, si: number, date: string): number | null {
  const s = b.sets[si];
  if (!s || !isMain(s)) return null;
  for (let i = si - 1; i >= 0; i--) {
    const x = b.sets[i];
    if (!x || !isMain(x) || x.w == null) continue;
    if (isMissed(x) && b.adj?.at !== i && x.nx == null) continue;
    if (!x.done && oddLoadIn(M, b, i, date) != null) continue;
    return i;
  }
  return -1;
}
/* The lifter can have the gray repeat a set done instead of the app's ask, load and reps together: last time's, row by
   row as the Last column shows them ("Same as Last Time", on the block), or the last set done above it ("Mark All Done
   Fills In: My Last Set", a setting; V, 2026-12-25). What is seen is what a tap saves either way. A block is one kind of
   set, so a heavy set never fills in the lighter ones after it; a missed set is no set to repeat. */
/** The set whose numbers row `si` shows in gray by the lifter's choice, or null where it shows the app's (above). */
export function repeatedIn(
  M: Model,
  b: DraftBlock,
  si: number
): { w: number | null; u: Unit | null; r: number | null } | null {
  const s = b.sets[si];
  if (!s || !isMain(s)) return null;
  const past = b.prevL;
  if (b.same && past?.length) {
    const k = Math.min(b.sets.slice(0, si).filter(isMain).length, past.length - 1);
    return { w: past[k][0], u: past[k][1], r: b.prevR?.[k] ?? null };
  }
  if (M.s.settings.fillFrom !== 'mine') return null;
  for (let i = si - 1; i >= 0; i--) {
    const x = b.sets[i];
    if (x.done && isMain(x) && Number(x.r) > 0) return { w: x.w, u: x.u ?? null, r: Number(x.r) };
  }
  return null;
}
/** The load row `si` of block `b` shows in grey on a workout of `date` (above). */
export function greyWIn(M: Model, b: DraftBlock | null | undefined, si: number, date: string): number | null {
  if (!b) return null;
  const mine = repeatedIn(M, b, si);
  if (mine) return mine.w;
  const i = greyFromIn(M, b, si, date);
  if (i == null) return null;
  if (i < 0) return b.sw == null ? null : b.sw;
  const x = b.sets[i];
  if (!x) return null;
  return b.adj && b.adj.at === i ? b.adj.w : (x.nx ?? x.w);
}
/** What row `si`'s load is or will be: typed, else its grey load. */
export function effWIn(M: Model, b: DraftBlock | null | undefined, si: number, date: string): number | null {
  const s = b && b.sets[si];
  if (!s) return null;
  return s.w != null ? s.w : greyWIn(M, b, si, date);
}
/** The unit of a row's grey load (greyWIn): the unit stored with the row it is carried from, or the one the app made it in. */
export function greyUIn(M: Model, b: DraftBlock | null | undefined, si: number, date: string): Unit | null {
  if (!b) return null;
  const mine = repeatedIn(M, b, si);
  if (mine) return mine.u;
  const i = greyFromIn(M, b, si, date);
  if (i == null) return null;
  if (i < 0) return b.sw == null ? null : unitOnGrid(b.sw);
  const x = b.sets[i];
  if (!x) return null;
  if (b.adj && b.adj.at === i) return unitOnGrid(b.adj.w);
  return x.nx != null ? unitOnGrid(x.nx) : (x.u ?? null);
}
/** The unit of what a row's load is or will be (effWIn): its own when it has a load, else its grey load's. */
export function effUIn(M: Model, b: DraftBlock | null | undefined, si: number, date: string): Unit | null {
  const s = b && b.sets[si];
  if (!s) return null;
  return s.w != null ? (s.u ?? null) : greyUIn(M, b, si, date);
}

/* ---------- loads far off ---------- */

/* A load far off (V 2026-10-19: 300 typed after two sets of 50, logged
   without a word). Before a working set is logged the app asks, Log it or
   Fix it, when its load is more than three times the heaviest set ticked in
   the session, or under a third of it, or more than twice the heaviest ever
   logged on the lift (or in the session, when that is heavier). Conventions,
   set to catch a slipped digit or a load typed in the other unit and to
   leave real training alone: a ramp of warm-ups not marked as such climbs
   less than threefold a set (the bar and then a plate a side is three times,
   which does not ask), a back-off set is rarely under half the top set, and
   no lift doubles its best in a session. Loads are read as moved, a
   bodyweight lift's share of the bodyweight added, so its first added load
   is no jump from nothing; an assisted lift (its help typed) and a timed hold
   are not asked about. Null when nothing is far off, else the reason. */
export const ODD_SESSION = 3;
/** How many times a lift's heaviest logged load a set may be before the app asks (a convention, above). */
export const ODD_BEST = 2;
/** A lift's first set (nothing today, nothing on the lift) asks when more than this many times the heaviest set logged
    on any exercise: an extra digit typed (a convention, docs/EVIDENCE.md). */
const ODD_FIRST = 10;
/* Bodyweight typed as added load (V's decision 2 of 2026-10-27: pull-ups
   at a bodyweight of 180 lb typed as BW+180 were saved with no question and
   became a PR, "best estimate 463 lb"). Read as totals, added load equal to bodyweight sits exactly on the
   limit of twice the heaviest logged, so on a bodyweight lift the added
   load is read on its own too: the app asks, Log it or Fix it, when it is
   ODD_ADDED_BW of the bodyweight or more, or more than ODD_ADDED_BEST times
   the most added on the lift before (in its log or today's sets). Both are
   conventions, set to catch the bodyweight typed in the field for added
   load and a slipped digit: a vest or belt heavier than nine tenths of the
   lifter is rare, and no lifter doubles their added load in a session. */
/** The share of bodyweight added load on a bodyweight lift may reach before the app asks (V's decision 2, a convention, above). */
export const ODD_ADDED_BW = 0.9;
/** How many times the most added before a bodyweight lift's added load may be before the app asks (V's decision 2, a convention, above). */
export const ODD_ADDED_BEST = 2;
/* A set ticked with 0 reps at a load well under the session's working load
   (V 2026-10-19): at a warm weight a slip of the finger is likelier
   than a missed attempt, so it is asked about, Log it as missed or Fix it,
   where at or near the working load a 0 is logged as missed at once. Well
   under is under LIGHTER_LOAD of the heavier of the block's suggested load and
   the heaviest working set done today, the share a lighter session is read by
   (a convention). Loads are compared as moved, a bodyweight lift's with its
   share of bodyweight (as oddLoadIn compares them), so a 0 at bodyweight after
   bodyweight sets is not asked and one after sets with 20 kg added is. A
   warm-up, a drop, a timed hold and an assisted lift (its load is help) are
   never asked. */
/** Whether a ticked 0 on a row is at a load well under the session's working load, and so asked about. */
export function lightZeroIn(M: Model, b: DraftBlock, si: number, date: string): boolean {
  M = liftModelIn(M, EXIn(M, b.exId));
  const s = b.sets[si];
  if (!s || !isMain(s) || !isMissed(s)) return false;
  const ex = EXIn(M, b.exId);
  const w = effWIn(M, b, si, date);
  if (ex.assist || ex.timed || w == null) return false;
  const bw = bwLoadIn(M, ex, date);
  let work = b.sw != null && b.sw > 0 ? bw + b.sw : 0;
  b.sets.forEach((x, i) => {
    if (i !== si && x.done && isMain(x) && isWork(x) && x.w != null) work = Math.max(work, bw + x.w);
  });
  const light = (at: number): boolean => work > 0 && bw + at >= 0 && bw + at < work * LIGHTER_LOAD - EPS;
  if (!light(w)) return false;
  // Asked once: another set of this exercise already logged as missed at a light weight in this workout, it is not
  // asked again (V, 2026-12-20).
  return !b.sets.some((x, i) => {
    if (i === si || !x.done || !isMain(x) || !isMissed(x)) return false;
    const at = effWIn(M, b, i, date);
    return at != null && light(at);
  });
}

/* A load under the bar (V, 2026-10-25: a set of barbell bench could be
   logged at 0 lb, "unless you're bench pressing air"). On a
   lift on the full bar typed as the total (loadFloorIn), no set, a warm-up
   or a drop included, is lighter than the empty bar: a load under it is a
   slip, or a lighter bar not yet set, so it is asked about as a load far off
   is, naming the bar where it is set (the exercise's own, else Settings'). A
   load within half the last digit shown of the bar is the bar (rackTolIn). A
   barbell curl or skull crusher has no floor (an EZ or fixed bar is often
   lighter), nor a load typed per side. */
function underBarIn(M: Model, b: DraftBlock, si: number, date: string): string | null {
  const ex = EXIn(M, b.exId);
  const w = effWIn(M, b, si, date);
  if (!b.sets[si] || ex.assist || ex.timed || w == null) return null;
  const bar = loadFloorIn(M, ex);
  if (!(bar > 0) || w >= bar - rackTolIn(M)) return null;
  const say = (x: number): string => `${loadLabelIn(M, ex, x)} ${UIn(M)}`;
  return (ex.barKg ?? 0) > 0
    ? `${say(w)} is lighter than this lift's ${say(bar)} bar.`
    : `${say(w)} is lighter than the ${say(bar)} bar set in **Settings**.`;
}

/** The heaviest load of any working set logged on or before `date`, on any exercise, in kilograms; 0 with none. */
function heaviestLoggedIn(M: Model, date: string): number {
  let most = 0;
  for (const S of M.s.sessions) {
    if (S.date > date) continue;
    for (const e of S.ex) for (const x of e.sets) if (isWork(x) && !x.drop && x.w != null && x.w > most) most = x.w;
  }
  return most;
}

/* Why a set's load is far off its session or the lift's log (a working set
   only, above), or under the bar (any set, underBarIn), or null. The
   comparisons with the session and the log come first, as the more specific;
   the bar answers when they do not. */
/** Why a set's load is far off its session or the lift's log, or under the bar, or null (above). */
export function oddLoadIn(M: Model, b: DraftBlock, si: number, date: string): string | null {
  M = liftModelIn(M, EXIn(M, b.exId));
  const s = b.sets[si];
  const under = underBarIn(M, b, si, date);
  if (!s || !isMain(s)) return under;
  const ex = EXIn(M, b.exId);
  const w = effWIn(M, b, si, date);
  if (ex.assist || ex.timed || w == null) return null;
  const bw = bwLoadIn(M, ex, date);
  const load = bw + w;
  if (!(load > 0)) return under;
  const say = (x: number): string => `${loadLabelIn(M, ex, x)}${ex.bw ? '' : ' ' + UIn(M)}`;
  let top = 0,
    topW = 0;
  b.sets.forEach((x, i) => {
    if (i !== si && x.done && isWork(x) && !x.drop && x.w != null && bw + x.w > top) {
      top = bw + x.w;
      topW = x.w;
    }
  });
  if (top > 0 && load > top * ODD_SESSION + EPS)
    return `${say(w)} is more than three times your heaviest set today, ${say(topW)}.`;
  if (top > 0 && load * ODD_SESSION < top - EPS)
    return `${say(w)} is less than a third of your heaviest set today, ${say(topW)}.`;
  /* After a long break with nothing since, the lift starts fresh: a load from years ago is no measure of a
     slipped digit today, as on a lift never done. Once it is back, every session counts, so a load the lifter has
     lifted before is never called more than twice the heaviest logged (285 after 135 last week, 315 in 2016). */
  const all = liftReadIn(M, b.exId, date);
  const read = sinceLongBreak(all, date).length ? all : [];
  let best = 0,
    bestW = 0;
  for (const x of read)
    for (const p of everySet(x))
      if (bw + p.w > best) {
        best = bw + p.w;
        bestW = p.w;
      }
  if (best > 0 && load > Math.max(best, top) * ODD_BEST + EPS)
    return `${say(w)} is more than twice your heaviest ever on this lift, ${say(bestW)}.`;
  /* Nothing today and nothing on the lift (a lift never done, or fresh after a long break): its load is read against
     what the log does know, so a first set is never taken unasked. Its Heaviest available first, the gym's own word;
     else the heaviest set logged on any exercise, ten times over: an extra digit. A log of light lifts alone can make a
     real first set of a heavy one ask (a leg press after a day of curls), one question that Log it answers; a slip
     taken unasked would move its bests and targets. A bodyweight lift has its own rules below; a log with nothing in
     it has nothing to read against. */
  if (top === 0 && best === 0 && !ex.bw) {
    const mx = liftMaxIn(M, ex);
    if (mx != null) {
      if (w > mx + EPS) return `${say(w)} is more than the heaviest you have for this lift, ${say(mx)}.`;
    } else {
      const most = heaviestLoggedIn(M, date);
      if (most > 0 && w > most * ODD_FIRST + EPS)
        return `${say(w)} is more than ${timesWord(ODD_FIRST)} your heaviest on any lift, ${say(most)}.`;
    }
  }
  if (ex.bw && w > 0) {
    const kg = bwAtIn(M, date);
    if (kg != null && kg > 0 && w >= kg * ODD_ADDED_BW - EPS)
      return `${say(w)} adds ${pctOf(ODD_ADDED_BW)}% or more of your bodyweight, ${fmtWIn(M, kg)} ${UIn(M)}.`;
    let most = 0;
    for (const x of read) for (const p of everySet(x)) most = Math.max(most, p.w);
    b.sets.forEach((x, i) => {
      if (i !== si && x.done && isWork(x) && !x.drop && x.w != null) most = Math.max(most, x.w);
    });
    if (most > 0 && w > most * ODD_ADDED_BEST + EPS)
      return `${say(w)} is more than ${timesWord(ODD_ADDED_BEST)} the most you've added on this lift, ${say(most)}.`;
  }
  return under;
}

/** Reps past ODD_REPS, and more than ODD_REPS_TIMES the top of the range and anything logged on the lift, are asked about first: a slipped digit (a convention). */
export const ODD_REPS = 30,
  ODD_REPS_TIMES = 2;
/** Whether reps are far past anything logged on the lift and its range (a typo: 105 for 10), asked about before they count (not 100 x 105 saved with a gold "Rep PR" and next time asked to beat 124 reps). */
export function oddRepsIn(M: Model, b: DraftBlock, s: DraftSet): boolean {
  const r = mostReps(s);
  if (!(r > ODD_REPS)) return false;
  // The sets done in this workout count as logged: a number confirmed once on a lift is no longer far off, and 32 after 31 isn't either (V, 2026-12-20).
  let best = Math.max(0, ...b.sets.map(x => (x !== s && x.done ? mostReps(x) : 0)));
  for (const x of IDXIn(M).byEx[b.exId] || []) for (const p of everySet(x)) best = Math.max(best, p.r);
  return r > ODD_REPS_TIMES * Math.max(+b.plan.repMax || 0, best);
}
