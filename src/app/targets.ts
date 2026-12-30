/* A muscle's weekly target, and whether a week's sets meet it: one answer, read by the coach, Stats, the map, Plan
   and Pick for me. The number to reach is the lifter's own where they typed one; else a raised priority muscle's (Your
   training); else what the plan in use holds for the muscle, no more than the bottom of its usual range. It is worked
   out as it is read, never stored, so the same routine reads the same however it came to be the one in use, and a set
   added to the plan moves it that day. With nothing planned for a muscle and no number set, its sets are counted with
   no number. With "Push Me to Progress" off a plan asks for nothing, so it gives no target either (V, 2026-12-26, item
   148): only the numbers the lifter asked for are left. */

import type { MuscleKey, Settings } from './types';
import type { Model } from './model';
import { activeRoutineIn, freeModeIn, profIn, pushesIn } from './model';
import { BANDS, MK, TARGETED, TRACK_ONLY } from './library';
import { plannedSetsIn } from './routines';
import type { NewRoutine } from './routines';
import { FOCUS_MAX, FOCUS_UP, MAINT_SHARE } from './profile';
import { rec } from './records';
import { EPS, r1 } from './util';

/** Hard sets a week, per muscle. */
export type MuscleSets = Readonly<Record<string, number>>;

/** A muscle's weekly target: the sets to reach, the most it is read to, and whose number it is: the lifter's, a raised priority muscle's, or the plan's. */
export interface Target {
  readonly lo: number;
  readonly hi: number;
  readonly by: 'own' | 'raised' | 'plan';
}

/** Hard sets a week past which a muscle reads far above the usual range: Pelland 2025's least efficient tier starts there. */
export const FAR_ABOVE = 30;

/* ---------- whose number ---------- */

/* A number the lifter typed or asked for is kept with the muscle named in ownTargets. One typed on a build that named
   only the muscles with no target by default is known by its number, which is not the default; on one of TRACK_ONLY's
   four such a number never counted, and still does not. */
/** Whether a muscle's weekly target is the lifter's own number. */
export function ownTargetIn(M: Model, m: MuscleKey): boolean {
  const s = M.s.settings;
  return (s.ownTargets || []).includes(m) || (!TRACK_ONLY.has(m) && !sameBand(s.bands[m], BANDS[m]));
}
const sameBand = (a: readonly number[], b: readonly number[]): boolean => a[0] === b[0] && a[1] === b[1];

/** A raised priority muscle's weekly sets. */
const raised = (m: MuscleKey): [number, number] => [
  Math.round(BANDS[m][0] * FOCUS_UP),
  Math.round(BANDS[m][1] * FOCUS_UP)
];
/** The most the app asks of a muscle by itself: the bottom of its usual range, or maintenance while others are raised. */
const usualLo = (m: MuscleKey, focus: readonly string[]): number =>
  focus.length ? Math.ceil(BANDS[m][0] * MAINT_SHARE) : BANDS[m][0];

/* Raising one muscle asks no more than maintenance of the others (usualLo), so the tap that raises says what it costs
   before it is made: whether any other target of the plan's would go down. */
/** What raising a muscle's target would ask of it and whether another target goes down with it, or null where it asks for nothing new: the lifter typed its number, no more can be raised, or its sets are there already. */
export function raiseToIn(M: Model, key: string, got: number): { to: number; lowers: boolean } | null {
  const m = MK.find(x => x === key),
    focus = profIn(M).focus || [];
  if (!m || TRACK_ONLY.has(m) || ownTargetIn(M, m) || focus.includes(m) || focus.length >= FOCUS_MAX) return null;
  const to = raised(m)[0],
    planned = planNowIn(M);
  if (!isShort(got, to)) return null;
  const held = (k: MuscleKey): number => Math.floor((planned?.[k] || 0) + EPS),
    lowers = MK.some(
      k =>
        k !== m &&
        TARGETED.has(k) &&
        !ownTargetIn(M, k) &&
        Math.min(usualLo(k, [m]), held(k)) < Math.min(usualLo(k, []), held(k))
    );
  return { to, lowers };
}

/** A muscle's weekly target on a plan of `planned` sets a week (null: no plan followed), or null with none. */
export function targetOnIn(M: Model, m: MuscleKey, planned: MuscleSets | null): Target | null {
  if (ownTargetIn(M, m)) {
    const [lo, hi] = M.s.settings.bands[m];
    return { lo, hi, by: 'own' };
  }
  const focus = profIn(M).focus || [];
  if (focus.includes(m)) {
    const [lo, hi] = raised(m);
    return { lo, hi, by: 'raised' };
  }
  if (!planned || !TARGETED.has(m) || !pushesIn(M)) return null;
  const lo = Math.min(usualLo(m, focus), Math.floor((planned[m] || 0) + EPS));
  return lo > 0 ? { lo, hi: BANDS[m][1], by: 'plan' } : null;
}

/** The hard sets a week the plan in use holds per muscle, or null in Freestyle. */
export function planNowIn(M: Model): MuscleSets | null {
  const had = M.c._plans.get('now');
  if (had !== undefined) return had;
  const now = freeModeIn(M) ? null : plannedSetsIn(M, activeRoutineIn(M));
  M.c._plans.set('now', now);
  return now;
}

/** A muscle's weekly target now, by its key, or null with none (or for a key that is no muscle). */
export function targetNowIn(M: Model, key: string): Target | null {
  const m = MK.find(x => x === key);
  return m ? targetOnIn(M, m, planNowIn(M)) : null;
}
/** Whether a muscle has a weekly target now. */
export const hasTargetIn = (M: Model, key: string): boolean => !!targetNowIn(M, key);

/* Pick for me and the balance radar weigh muscles against each other, so a muscle with no target needs a measure there:
   the usual range, for the muscles lifters train directly for size. It is never said as a target. */
/** The weekly sets a muscle is weighed by: its target, else its usual range, or null for one only counted. */
export function measureIn(M: Model, key: string): { lo: number; hi: number } | null {
  const t = targetNowIn(M, key);
  if (t) return t;
  const m = MK.find(x => x === key);
  return m && TARGETED.has(m) ? { lo: BANDS[m][0], hi: BANDS[m][1] } : null;
}

/** The muscles a plan holds under the bottom of their usual range, where that is what their target follows, with what the range starts at. */
export function underUsualIn(M: Model, planned: MuscleSets): { m: MuscleKey; got: number; usual: number }[] {
  const focus = profIn(M).focus || [];
  return MK.filter(m => TARGETED.has(m) && !ownTargetIn(M, m) && !focus.includes(m))
    .map(m => ({ m, got: planned[m] || 0, usual: usualLo(m, focus) }))
    .filter(x => r1(x.got) < x.usual);
}

/* ---------- met or not ---------- */

/** A muscle is short of a target by this many sets or more: less than a set is a warm-up counted or a half-set helper, not a plan missed (a convention). */
const SHORT_BY = 1;
/** Whether a week's sets are short of a target, judged at the one decimal shown. */
export const isShort = (v: number, lo: number): boolean => lo > 0 && (v <= 0 || r1(v) <= r1(lo - SHORT_BY));

/** Whether a week's sets are above a target: past the most the lifter typed, or, on a target of the app's, far above the usual range. */
export const isOver = (v: number, t: Pick<Target, 'hi' | 'by'>): boolean => r1(v) > (t.by === 'own' ? t.hi : FAR_ABOVE);

/** Whether a muscle's status reads on target, as the map's key says it: met, or a least number of 0 the lifter set, which no sets meet. One on plan or above has a word of its own. */
export const metSt = (x: { st: string; lo: number }): boolean => x.st === 'in' || (x.st === 'none' && x.lo <= 0);

/* ---------- targets an older build stored ---------- */

/* Builds that stored the app's own targets wrote them over the lifter's numbers: a first pick of a routine brought each
   minimum down to its plan (settings.bandsFit), and a raised muscle moved the others. Such a number is put back to the
   default as the log is read, so what is left is only what the lifter typed. */
/** A muscle's stored band as the lifter's own, or its default where it is one the app wrote. */
export function ownBand(
  m: MuscleKey,
  band: [number, number],
  s: Pick<Settings, 'profile' | 'ownTargets'>,
  fit: unknown
): [number, number] {
  const [lo, hi] = BANDS[m];
  if (TRACK_ONLY.has(m) || (s.ownTargets || []).includes(m)) return band;
  const focus = s.profile?.focus || [];
  const floor = rec(fit)?.[m];
  const app = focus.includes(m) ? raised(m) : [Math.min(usualLo(m, focus), typeof floor === 'number' ? floor : lo), hi];
  return sameBand(band, app) ? [lo, hi] : band;
}

/** Whether every stored band is what a first pick of a routine gave on a build that kept no record of it, for the start to put back to the defaults: the routine in use's, or one of those new installs began with. */
export function unrecordedFitIn(M: Model, firsts: readonly NewRoutine[]): boolean {
  const s = M.s.settings;
  if (s.profile || (s.ownTargets || []).some(m => TARGETED.has(m))) return false;
  if (MK.every(m => sameBand(s.bands[m], BANDS[m]))) return false;
  return [activeRoutineIn(M), ...firsts].some(R => {
    const p = plannedSetsIn(M, R);
    return MK.every(m => {
      const [lo, hi] = BANDS[m];
      return sameBand(s.bands[m], [TRACK_ONLY.has(m) ? lo : Math.min(lo, Math.floor(p[m] || 0)), hi]);
    });
  });
}
