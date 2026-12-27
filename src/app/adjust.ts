/* Adjusting the next sets in a session: after a set well over or under its target,
   the sets after it are offered a load or reps that fit. Each function that reads the log takes the model first. */

import type { DraftBlock, NextSetsAdj } from './types';
import type { ExerciseLike, Model } from './model';

import { EXIn, exInjuryIn, liftModelIn, everySet } from './model';
import { IDXIn } from './logindex';
import { EPS, EPS_SAME } from './util';
import { BACK_DAYS, sinceLongBreak, BACK_RIR, CLEARLY_OFF } from './formulas';
import { effAt, effScaleOf, rangeWords } from './format';
import { ruleLiftIn } from './loadsteps';
import { lands, setsLeft, spareOver } from './nextload';
import type { Lift } from './nextload';
import { backDaysIn, suggestCoreIn } from './engine';
import { isMain } from './setkinds';
/* ---------- Adjusting the next sets (V) ----------
   Coaches who program by effort move the next set from how the last one
   went. After a ticked working set, when it was clearly off, the rows below
   that are still the app's (nothing typed) take a new load, by the rule the next workout's load comes from (nextload.ts
   setsLeft): down after no reps, 2 or more under what this load is known to give (last time's reps there), or fewer than
   are fine the first time at a new one, never past the plan's bottom; up after 2 or more reps past the top of the plan, or a set
   rated clearly easy (nextload.ts spareOver) whose reps with those left reach the top. A set not rated is read at the
   reserve the plan asks. A rep or two lost per set is normal fatigue and changes nothing.
   On the first session back after a break (backDaysIn) the next
   sets aim where the return's own words do, the bottom of the range with 2
   or more in reserve, and never past the load from before the break (165
   x 10 at 3 in reserve gives 185 x 6); any set there in the range whose reps give a heavier load moves them
   (V's decision 1), not only one clearly off, and a
   blank effort there reads as BACK_RIR in reserve (165 x 10 at 2, or
   unrated, gives 185 x 6). Conventions, meant to err light.
   What the
   session decides (adjusting off in Settings, Keep, a warm-up, a drop, an
   unticked set, no row left to move, a past workout, an edit, a lighter day
   or deload, a lift held at its weight) is the session screen's (workout.ts); what the lift decides is
   here: a timed hold, an assisted lift, a lift with no estimate, an injury,
   no range or step, and a bodyweight lift with no load or no weigh-in. */
/* A bodyweight lift never done with added load (not push-ups at BW x 20
   moved to BW+10 mid-session, a load the lifter never had, which one tap
   would log). It progresses by reps until the lifter
   types a load. */
/** Whether a bodyweight lift has never had added load, in this session or its log, and so moves by reps alone. */
export function bwNoLoadIn(M: Model, ex: ExerciseLike | null | undefined, b?: DraftBlock | null): boolean {
  if (!ex || !ex.bw || ex.assist) return false;
  if (b && b.sets.some(x => +(x.w ?? 0) > EPS_SAME)) return false;
  // Since a long break, as the engine starts it: loads from years ago make no loaded lift today.
  return !sinceLongBreak(IDXIn(M).byEx[ex.id] || [], M.today()).some(x => everySet(x).some(p => p.w > EPS_SAME));
}

/** The next sets after ticked set `si` of a block, or null when it was not clearly off or the lift does not take an adjustment (above); `lastR` is last time's reps for that row (the Last column's), or null. */
export function nextSetsIn(M: Model, b: DraftBlock, si: number, lastR: number | null): NextSetsAdj | null {
  M = liftModelIn(M, EXIn(M, b.exId));
  const s = b.sets[si];
  if (!s || s.r == null || s.r === '' || s.w == null) return null;
  const ex = EXIn(M, b.exId);
  const p = b.plan;
  if (ex.assist || exInjuryIn(M, ex) || !(+p.repMin > 0) || bwNoLoadIn(M, ex, b)) return null;
  const L = ruleLiftIn(M, ex, p, s.w);
  // Nor a lift with no reading of its reps: a hold, one with no estimate, a bodyweight lift with no weigh-in.
  if (!L.reads || !(s.w + L.body > 0)) return null;
  const { lo, hi } = L,
    w = s.w,
    r = +s.r,
    want = +p.rir || 0,
    spare = s.rir == null || s.rir === '' ? null : +s.rir;
  const at = (x: { w: number; r: number }, up: boolean, why: string): NextSetsAdj => ({
    at: si,
    w: x.w,
    from: w,
    r: x.r,
    up,
    why,
    ...(typeof s.rid === 'string' ? { rid: s.rid } : {})
  });
  const n = b.sets.slice(0, si + 1).filter(isMain).length,
    sc = effScaleOf(M.s.settings);
  const why = (up: boolean): string =>
    !up
      ? `set ${n} stopped at ${r}, under your ${rangeWords(p)}`
      : spare != null && spareOver(spare, want) > 0
        ? sc === 'rpe'
          ? `set ${n} was RPE ${effAt(sc, spare)}, against a target of RPE ${effAt(sc, want)}`
          : `set ${n} had ${effAt(sc, spare)} ${sc === 'spare' ? 'to spare' : 'in reserve'}, against a target of ${effAt(sc, want)}`
        : r >= hi + CLEARLY_OFF
          ? `set ${n} went ${r} reps, past your ${hi}`
          : `set ${n} showed more strength than a first session back asks`;
  // The first session back after a break, up to the load from before it, at the return's own reserve.
  if (r >= lo && backDaysIn(M, b.exId, p, {}) > BACK_DAYS) {
    const pre = suggestCoreIn(M, b.exId, p, {}).top;
    const x = backTo(L, w, r + (spare ?? BACK_RIR), Math.max(BACK_RIR, want), pre != null && pre > 0 ? pre : Infinity);
    return x && at(x, true, why(true));
  }
  const t = b.tgt;
  const asked = t?.kind === 'load' && +(t.repMin ?? 0) > 0,
    aimed = asked ? (t.r != null ? null : +(t.repMin ?? 0)) : (lastR ?? lo);
  // The lighter loads still good today, with the reps to expect: the one asked for, and any a set reached the plan at.
  const good = b.sw != null ? [{ w: b.sw, r: aimed ?? t?.r ?? lo }] : [];
  for (const q of b.sets.slice(0, si))
    if (q.done && isMain(q) && q.w != null && +(q.r || 0) >= lo) good.push({ w: q.w, r: +(q.r || 0) });
  const back = good.reduce<{ w: number; r: number } | null>(
    (m, q) => (q.w < w - EPS_SAME && q.w >= (m?.w ?? 0) ? q : m),
    null
  );
  const x = setsLeft(L, { w, r, spare, want, aimed, back });
  return x && at(x, x.w >= w - EPS_SAME, why(x.w >= w - EPS_SAME));
}

/** The heaviest load over `w` and up to `most` that leaves the plan's bottom at `keep` in reserve, by `all` reps to failure at `w`, with the reps to expect there; or null. */
function backTo(L: Lift, w: number, all: number, keep: number, most: number): { w: number; r: number } | null {
  let best: { w: number; r: number } | null = null;
  for (let x = L.above(w); x != null && x <= most + EPS_SAME; x = L.above(x)) {
    const n = (lands(L, w, all, x) ?? 0) - keep;
    if (n < L.lo - EPS) break;
    best = { w: x, r: Math.min(L.hi, Math.floor(n + EPS)) };
  }
  return best;
}
