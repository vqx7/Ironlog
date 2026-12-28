/* The numbers the engine and the analytics share: the 1RM estimate and its
   inverses, the working load of a session, set counting, the time model, and
   the thresholds behind trends, breaks and the per-session cap. Each is a pure function of its arguments. Where a number comes from
   is said beside it; CLAUDE.md's Evidence base has the sources. */

import type { Exercise, Plan, Point, Rir, SetLine } from './types';
import { daysBetween, isNum, EPS, EPS_SAME, PERCENT, WEEK_DAYS } from './util';
import { LB, TYPED_STEP, onStep } from './units';
import { LOAD_STEPS, isCompound } from './library';

/* ---------- the 1RM estimate ---------- */

// Estimates stop at 12 reps to failure: past that the formulas spread too far to trust.
export const E1_MAX_REPS = 12;

/* What a set's weight and reps say of a one-rep max, by two published formulas on reps to failure:
   - Brzycki up to 10: load x 36/(37 - reps). Exactly the load at 1.
   - Epley past 10: load x (1 + reps/30). The two meet at 10, so the curve has no jump. Epley alone read a double as
     6.7% above a single.
   Three uses, each its own function: scoreOf (which of two sets is stronger, at any reps), statedE1 (the number a
   screen shows, to E1_MAX_REPS: past it the spread between people is too wide, Nuzzo 2024) and fitE (finding a load,
   never shown). A rating is read only by the last, and only up to E1_MAX_RIR, past which calls spread too far to mean
   a number (Halperin 2022). No correction is made per exercise: nothing establishes how a formula errs on a given
   lift, so the number is shown as an estimate everywhere (fmtE, "Est. 1RM") rather than adjusted. */
export const E1_MAX_RIR = 4;
/** The most reserve a set is rated at on the effort strip (0 to RIR_CALL_TOP): a set rated there is "this many or more", so the estimate it gives is only a floor. */
export const RIR_CALL_TOP = 5;

/** Brzycki's formula, 1RM = load x BRZYCKI_A / (BRZYCKI_B - reps to failure)
    (Brzycki 1993), used up to BRZYCKI_TOP reps to failure. */
const BRZYCKI_A = 36,
  BRZYCKI_B = 37;
/** The reps to failure where Brzycki gives way to Epley, which meet there. */
export const BRZYCKI_TOP = 10;
/** Epley's formula, 1RM = load x (1 + reps to failure / EPLEY_REPS) (Epley 1985). */
const EPLEY_REPS = 30;
/** How far load-finding reads, in reps to failure (a convention): never shown. */
const FIT_MAX_RTF = 30;

/* The two formulas, each way: the 1RM a load allows at some reps to failure,
   and the load that leaves them at a 1RM. */
const brzycki = (load: number, rtf: number): number => (load * BRZYCKI_A) / (BRZYCKI_B - rtf);
/* Epley's 1RM of a load at some reps to failure, with no limit on the reps: for load-finding and scoring past the estimate's range, never shown. */
const epley = (load: number, rtf: number): number => load * (1 + rtf / EPLEY_REPS);
/** The 1RM a load allows at some reps to failure by the formula for those reps, with no limit on them: for load-finding and scoring, shown only to E1_MAX_REPS. */
export const e1At = (load: number, rtf: number): number => (rtf <= BRZYCKI_TOP ? brzycki(load, rtf) : epley(load, rtf));

/* One score for a set: what its weight and reps say, by the same two formulas, with no
   limit on the reps. It rises whenever the weight or the reps do, so a set that beats another in one and matches it in the
   other never scores less, at any reps: a lift's trend, its best set, its chart and its PRs all read it. A rating is no part
   of it. The formulas spread too far past E1_MAX_REPS to state a 1RM, so past them a screen shows the set, never this. */
/** A set's score by its weight and reps alone; 0 with no weight or no reps. */
export const scoreOf = (load: number, r: number): number => (load > 0 && r > 0 ? e1At(load, r) : 0);
/** A set's score where it is one a 1RM is stated from (E1_MAX_REPS reps or fewer), else null. */
export const statedE1 = (load: number, r: number): number | null =>
  load > 0 && r > 0 && r <= E1_MAX_REPS ? e1At(load, r) : null;

/** The best estimate among sets, and the set it came from: the highest fitE of each set's load and reps at the effort
    `q` reads for it; null when no set gives one. One loop for the engine and the goal card, so a fix to how a set
    is read reaches every screen. */
export function bestFit<P extends { load: number; r: number }>(
  pts: readonly P[],
  q: (p: P) => Rir
): { est: number; set: P } | null {
  let best: { est: number; set: P } | null = null;
  for (const p of pts) {
    const v = fitE(p.load, p.r, q(p));
    if (v != null && (best == null || v > best.est)) best = { est: v, set: p };
  }
  return best;
}

/* For picking a load only, never shown: reps to failure are the reps done and those left by a rating, read past
   E1_MAX_REPS as far as FIT_MAX_RTF. Stopped at 12, a set of 25 or a set of 12 with 5 in reserve had no estimate, so a
   beginner who started light got one 5 lb step a session for months. Past 12 it is rough, which is why the jump stays
   capped. */
/** The estimated 1RM a set's load is found by, with the reps left by its rating (a blank as 0); null for no load or reps, or past FIT_MAX_RTF. */
export function fitE(load: number, r: number, rir?: Rir): number | null {
  if (!(load > 0 && r > 0)) return null;
  const left = rir == null || rir === '' || !isFinite(+rir) ? 0 : Math.min(Math.max(+rir, 0), E1_MAX_RIR);
  const rtf = r + left;
  return rtf <= FIT_MAX_RTF ? e1At(load, rtf) : null;
}

/* The load that leaves a given number of reps to failure at an estimated 1RM:
   the inverse of e1At. */
export function e1inv(est: number, rtf: number): number {
  return rtf <= BRZYCKI_TOP ? (est * (BRZYCKI_B - rtf)) / BRZYCKI_A : est / (1 + rtf / EPLEY_REPS);
}

/* Reps to failure a load allows at an estimated 1RM, the inverse the other way. */
export function rtfAt(est: number, load: number): number | null {
  if (!(est > 0 && load > 0)) return null;
  const b = BRZYCKI_B - (BRZYCKI_A * load) / est;
  return b <= BRZYCKI_TOP ? b : EPLEY_REPS * (est / load - 1);
}

/* A rep PR counts at 90% or more of the strongest set before it (a convention). */
export const REP_PR_SHARE = 0.9;
/* Stats' Within Reach: a PR this many reps past the last top set, at the same load (a convention). */
export const REACH_REPS = 2;

/* Half the largest spacing loads come in (LOAD_STEPS) that a load is a whole
   number of, in the unit it was typed in, in kilograms: no weight is farther
   than that from the nearest load on that spacing. 0 for a load on none. */
function halfStep(a: number, u: 'kg' | 'lb'): number {
  const k = u === 'lb' ? LB : 1;
  const st = LOAD_STEPS[u].find(s => onStep(a / k, s));
  return st ? (st / 2) * k : 0;
}

/** Adds each load of `pts` with the unit it was entered in to `seen` (prSameLoad's earlier loads), a load logged twice keeping the first: the same number is the same load either way. */
export function seeLoads(
  seen: Map<number, 'kg' | 'lb' | null>,
  pts: readonly { w: number | string | null; u?: 'kg' | 'lb' | null | undefined }[]
): Map<number, 'kg' | 'lb' | null> {
  for (const p of pts) {
    const w = Number(p.w) || 0;
    if (!seen.has(w)) seen.set(w, p.u ?? null);
  }
  return seen;
}

/* The load a set is judged at for its PRs against earlier sets (155 lb
   after 70 kg, which is 154.3 lb, is no weight PR, nor a new best estimate
   with it, made of unit rounding, the lifter having changed units or
   gyms). A load is read as the earlier load
   it stands for when that was typed in the other unit and lies under it by
   no more than half the load's own spacing, so it is that load on the
   nearest step up (the nearest of them when there are two): 155 lb on 5 lb
   steps is the nearest load over 70 kg. Any other load is itself. Only ever
   lighter, so this takes away a PR made of rounding and never makes one:
   more weight is a PR once past the step the old load meant (157.5 lb), and
   more reps at the same weight are still more reps. A convention: on a
   spacing finer than the load shows (70 kg on 1 kg plates), one step past
   the nearest can read as the same load (70 kg after 152.5 lb, 69.2 kg). */
/** A set's load for its PRs (kg, entered in `u`): the earlier load entered in the other unit that it stands for (`earlier`: each earlier load and the unit stored with it), else its own. */
export function prSameLoad(w: number, u: 'kg' | 'lb' | null, earlier: ReadonlyMap<number, 'kg' | 'lb' | null>): number {
  if (!u) return w;
  /* Or within half the last digit the screens show a load from the other
     unit to (a tenth, so 0.05 in the unit it was typed in, TYPED_STEP): 100 kg
     is shown in lb as 220.5, and 220.5 typed as the Last column shows it is
     that load, not a heavier one (a Weight PR made of rounding). */
  const k = u === 'lb' ? LB : 1;
  const lo = w - Math.max(halfStep(Math.abs(w), u), TYPED_STEP * k) - EPS;
  let best = w;
  for (const [e, eu] of earlier)
    if (e < w - EPS && e >= lo && (best === w || e > best) && eu === (u === 'kg' ? 'lb' : 'kg')) best = e;
  return best;
}

/* ---------- sets and sessions ---------- */

/** A hard set is one called at HARD_RIR or less, so only a set rated as far from failure as the strip goes doesn't count: growth rises as sets end closer to failure (Robinson 2024, Refalo 2023) with no point where it stops, and a set must never count for less because it was rated. The cut-off is a convention. */
export const HARD_RIR = 4;
/** With the setting that counts sets past HARD_RIR as half a set on (a convention), such a working set counts this share of one. */
export const HALF_SET = 0.5;
/** A set counts this share toward a muscle it trains as a helper, against 1 for its main muscle (Pelland 2025: 0.5 fitted the dose-response data best). */
export const HELPER_CREDIT = 0.5;
/** + Drop starts at about this share of the last working load, in the lift's steps (a convention). */
export const DROP_START = 0.75;
/** + Warm-up's loads, as shares of the working load: the first warm-up, the second, the third and any after (a convention). */
export const WARM_RAMP: readonly number[] = [0.4, 0.6, 0.75, 0.85];

/* Two planned rep ranges match when equal, or when either is unknown (sessions
   logged before rep ranges were recorded). */
export function sameRR(
  a: readonly [number, number] | null | undefined,
  b: readonly [number, number] | null | undefined
): boolean {
  return !a || !b || (a[0] === b[0] && a[1] === b[1]);
}

/* What a lift is asked, and so whose weight it is (V, 2026-12-27): the reps, and whether the last set is all-out. A lift
   on two days of a routine goes by one weight where both ask the same sets, as 3 x 5 on three days does; 5 x 5 on Monday
   and 1 x 5 on Friday are two, as the Texas Method keeps them: read as one, Friday's good set broke Monday's run of
   misses and Monday never came down. On one day the sets may change by the week or by an edit, and it is one weight
   still; so is a workout with no plan on record. A set asked at a share of another load says nothing of its own reps. */
/** What a lift's sets were asked, or are (above). */
export interface Asked {
  rr: readonly [number, number] | null;
  out?: true | undefined;
  share?: true | undefined;
  day?: string | null | undefined;
  ps?: number | undefined;
}
/** Whether two workouts of a lift, or a workout and a plan, go by one weight (above). */
export const sameAsked = (a: Asked, b: Asked): boolean =>
  sameRR(a.rr, b.rr) &&
  !a.out === !b.out &&
  !a.share === !b.share &&
  ((a.day != null && a.day === b.day) || a.ps == null || b.ps == null || a.ps === b.ps);

/** What a plan asks, for whose weight it goes by (above): its sets only on a day of the routine. */
export const askedOf = (p: Pick<Plan, 'sets' | 'repMin' | 'repMax' | 'out' | 'day' | 'full'>): Asked => ({
  rr: [+p.repMin, +p.repMax],
  out: p.out,
  day: p.day,
  ps: p.day != null ? (p.full ?? +p.sets) : undefined
});

/** The heaviest line: the one marked; else, among percentages, the highest; else the fewest reps, the first on a tie. One written "Lighter by" is never it while another isn't. */
export function leadOf(lines: readonly SetLine[]): number {
  const marked = lines.findIndex(p => p.top);
  if (marked >= 0) return marked;
  const weight = (p: SetLine): number => p.pc ?? -Infinity,
    shares = lines.some(p => p.pc != null),
    ok = (p: SetLine): boolean => p.off == null || lines.every(q => q.off != null);
  const heavier = (p: SetLine, q: SetLine): boolean => (shares ? weight(p) > weight(q) : ok(p) && p.hi < q.hi);
  const first = shares ? 0 : lines.findIndex(ok);
  return lines.reduce((b, p, i) => (heavier(p, lines[b]) ? i : b), first);
}

/* A line before the heaviest can't move alone: each light set would climb until it was hard, and tire the heavy one. One
   after it goes by its own reps: a fixed 10% leaves many plans out of their reps. */
/** Where the load of line `i` comes from: its own reps, a share under the heaviest line's (typed, or because it is on the way up to it), or a share of the plan max. */
export function sourceOf(lines: readonly SetLine[], i: number): 'own' | 'off' | 'pc' {
  const lead = leadOf(lines);
  if (lines[i].pc != null) return 'pc';
  return i !== lead && (lines[i].off != null || i < lead) ? 'off' : 'own';
}

/** The share of a session's heaviest load a set's must reach to count toward its working load (a convention): unmarked warm-ups sit lower. */
export const WORK_FLOOR = 0.6;
/** Loads compared as whole thousandths, so loads typed in either unit and kept in kilograms group by the gram. */
const LOAD_KEY = 1000;

/* The working load of one session of a lift: the load done for the
   most sets, the heavier on a tie, among loads at 60% or more of the
   session's heaviest (unmarked warm-ups sit lower). A heavy top set, or a
   pair of them, before back-off sets is a top set: it counts for bests and
   PRs, while the next target and the grey reps build on the back-off sets
   the session was made of. Other rules fail: "heaviest done
   twice" read two singles at 405 before 335 x 5 x 5 as
   the work, and "heaviest near the range" read one 365 x 4 before 335 x 5 x 5
   as five sets due at 365. Straight sets, ramps to a load, and pyramids
   (one set at each load, so the heaviest) read as they always did. Assisted lifts store less help as
   a higher number, so the heaviest is still the hardest. */
export function workLoad(pts: readonly Point[]): number {
  if (!pts.length) return 0;
  /* The floor is of the total moved (load, which adds the bodyweight share on
     a pull-up or dip), not of the number typed: +25 on a 180 lb pull-up is
     89% of +50, not half (else +50 is prescribed for every set). */
  const T = (p: Point): number => (p.load != null ? p.load : p.w);
  const top = Math.max(...pts.map(T));
  const floor = top > 0 ? top * WORK_FLOOR : -Infinity;
  const ok = (p: Point): boolean => T(p) >= floor - EPS;
  const k = (v: number): number => Math.round(v * LOAD_KEY);
  const n = new Map<number, number>(),
    at = pts.filter(ok);
  for (const p of at) n.set(k(p.w), (n.get(k(p.w)) ?? 0) + 1);
  const sets = (p: Point): number => n.get(k(p.w)) ?? 0;
  const most = at.reduce<Point | null>(
    (b, p) => (!b || sets(p) > sets(b) || (sets(p) === sets(b) && p.w > b.w) ? p : b),
    null
  );
  return most ? most.w : Math.max(...pts.map(p => p.w));
}

/** The sets at a load (within a millionth, as loads are stored in kg). */
export const atLoad = <P extends Pick<Point, 'w'>>(pts: readonly P[], w: number): P[] =>
  pts.filter(p => Math.abs(p.w - w) < EPS_SAME);

/* The floor for reps that set targets and grey reps: one set under
   the range among two or more is read at the bottom of the range. With more
   of them under it, the load was heavy that day or too heavy, and the drop
   below the range (or the way back to it) handles that. */
export function repFloor(
  pts: readonly Pick<Point, 'r'>[],
  repMin: number | string | null | undefined
): (r: number) => number {
  // No range reads as 0: Number(undefined) is NaN, and NaN || 0 is 0.
  const m = Number(repMin) || 0;
  const ok = m > 0 && pts.length >= 2 && pts.filter(p => p.r < m).length === 1;
  return r => (ok ? Math.max(r, m) : r);
}

/** Seconds one more is on a timed hold: one second is too fine a step toward a 30 to 60 s hold. */
const HOLD_STEP = 5;
/** What one more is on a lift: a rep, or a hold's seconds; one tap on plus adds it, and a set asked for more asks for it. */
export const repStep = (ex: { timed?: boolean | undefined }): number => (ex.timed ? HOLD_STEP : 1);

/** The share of a lift's sets a lighter day, a deload or Make it lighter keeps, rounded up (a convention). */
export const LIGHTER_SET_SHARE = 1 / 2;
/** The sets a lighter day, a deload or Make it lighter keeps of a lift's: LIGHTER_SET_SHARE of them, rounded up, at least one. */
export const lighterSets = (n: number): number => Math.max(1, Math.ceil(n * LIGHTER_SET_SHARE));
/** A deload is not suggested within DELOAD_GAP_DAYS of a lighter week (a convention). */
export const DELOAD_GAP_DAYS = 28;

/** A lift's session reads lighter than its usual when its heaviest load is this share of the heaviest of its previous three or less (a convention: a deload is usually about 10% off), and its strength reading LIGHTER_READING of theirs or less. */
export const LIGHTER_LOAD = 0.9;
/** The share of the normal load a lighter day, a deload or a lift back after a break asks for, and of the hold time on a timed hold back after one (a convention, the usual deload of about a tenth). */
export const LIGHT_SHARE = 0.9;
/** The strength reading at which a session with a load LIGHTER_LOAD or less under reads lighter (a convention). */
export const LIGHTER_READING = 0.93;
/** A lift's usual (V's one rule) is the middle of its session and the USUAL_BEFORE sessions before it in its range, not done lighter (a convention). */
export const USUAL_BEFORE = 2;

/** How far off its plan a set must be to be clearly off, in reps: past the
    top of the range, or short of the bottom, by this many or more. It moves
    the next session's load from the estimate and the next sets in a session
    (V: 3 left the load alone after 14 reps on a 10 to 12 range). A convention. */
export const CLEARLY_OFF = 2;
/** When a rating says a set was clearly easier than its plan: `over` more reps in reserve than it asks, or the `top` of the scale. Less is within the error of a rating. */
export const CLEARLY_EASY = { over: 3, top: 5 } as const;
/** The fewest reps a load may give and still suit a plan: this share of the plan's bottom, `least` at the least, and always under it (a choice). */
export const FLOOR = { share: 2 / 3, least: 3 } as const;
/** The fewest reps at which a load still suits a plan whose bottom is `lo`. */
export const floorOf = (lo: number): number => Math.min(lo - 1, Math.max(FLOOR.least, Math.round(lo * FLOOR.share)));
/** The fewest reps said to be fine the first time at a new load: the floor, and one at the least. */
export const fineAtFirst = (lo: number): number => Math.max(1, floorOf(lo));
/** The rep more in reserve a load set from an estimate leaves for fatigue: the next sets in a session, and a close variation's first session (a convention, meant to err light). */
export const FATIGUE_RIR = 1;

/** The marks a lift's session can carry that keep it from setting targets, or trends too. */
type SessionMarks =
  | { deload?: boolean; light?: boolean; auto?: boolean; short?: string | undefined }
  | null
  | undefined;

/* One test for each, not written out by hand in six places to drift (V's
   one rule for every session). A lift's
   session done lighter, tagged a deload or a lighter day or made lighter and
   not done at its usual level there, or read lighter from its loads, sets no
   target and no trend; its PRs count. A session short of its usual,
   fewer working sets than usual or a reading under it (usual.ts,
   idxShort), sets no target, so the target repeats, while its trend
   and PRs count; two in a row make it the usual, and the app follows. */
/** A lift's session done lighter: no target, no trend. */
export const lighter = (x: SessionMarks): boolean => !!x && !!(x.deload || x.light || x.auto);
/** A lift's session that sets no target: done lighter, or short of its usual. */
export const offTarget = (x: SessionMarks): boolean => lighter(x) || !!(x && x.short);

/* ---------- load steps ---------- */

/* A load typed in the other unit lands between two of this unit's loads (22.5 kg is 49.6 lb). Going up from it, a next
   load less than this share over it is a sliver, not a step, and is passed over: 55, not 50. */
/** The least share a next load is over one typed in the other unit: 2.5% on compound lifts, 5% on isolation lifts (a convention). */
const SLIVER_COMPOUND = 0.025,
  SLIVER_ISOLATION = 0.05;
/** That share for a lift. */
export const sliverOf = (ex: Parameters<typeof isCompound>[0]): number =>
  isCompound(ex) ? SLIVER_COMPOUND : SLIVER_ISOLATION;

/** The share of the load a lift goes up by where its plan sets one ("Load Jump %", plan.jump; V: "the progression should be overridable in the planner"); null where it doesn't, or is 0: one step (loadsteps.ts sizesIn). */
export function jumpOf(plan: { jump?: number | string | null | undefined } | null | undefined): number | null {
  const v = plan?.jump;
  return v != null && isNum(+v) && +v > 0 ? +v / PERCENT : null;
}

/* Back after more than 4 weeks off a lift (a convention; else after 6
   weeks away the app asks for the next load up, as if no time had passed). Strength falls the longer training stops (Bosquet
   2013, a meta-analysis of training cessation, which names no number of
   weeks; the 4 weeks is the app's line), so the first session back is about 90% of the last working load, in whole
   steps, like a Lighter day but with the usual sets. It is the lift's new
   start: the sessions before the break are not its usual any more, so
   it is not read lighter than them, and its trend starts from
   it, and the session after it picks up from it. Read lighter than the
   sessions before the break, the session after it would ask for the load
   from before the break again, and a trend across a five-week break would
   read as a fall. */
export const BACK_DAYS = 28;
/** The reps in reserve a lift back after a break is asked to keep at least (a convention), and what an unrated set of it reads as. */
export const BACK_RIR = 2;

/** Whether a lift's session on `date` comes after a break in it: more than BACK_DAYS after its session before, of any kind. */
export function afterBreak(prev: { date: string } | null | undefined, date: string): boolean {
  return !!prev && daysBetween(prev.date, date) > BACK_DAYS;
}

/* A long break: more than about six months off a lift (V 2026-11-10: an old best "shouldn't automatically
   become a goal"). The way back above starts at 90% of the load from before, which a break of weeks supports; after
   months or years the strength kept depends on the lifter too much for any one share to be safe (a 315 x 1 from ten
   years ago asked 215 x 6-10, the same as one from 14 weeks ago). So a lift starts fresh after one, as a lift never
   done: its targets, the next sets and the way back read only its sessions since. Its records and PRs read every
   session, the old ones too. Bosquet 2013 shows strength falling with the length of the stop but names no point where a
   start from the old load stops being sound, so the six months is a convention (docs/EVIDENCE.md). */
export const LONG_BREAK_DAYS = 182;

/** Whether `date` comes after a long break from a lift's session `prev`: more than LONG_BREAK_DAYS after it. */
export function longBreak(prev: { date: string } | null | undefined, date: string): boolean {
  return !!prev && daysBetween(prev.date, date) > LONG_BREAK_DAYS;
}

/** Where a lift's sessions (in date order) start again after their last long break between two of them: the index of the first after it, 0 with none. */
function longBreakAt<X extends { date: string }>(xs: readonly X[]): number {
  for (let i = xs.length - 1; i > 0; i--) if (longBreak(xs[i - 1], xs[i].date)) return i;
  return 0;
}

/** A lift's sessions (in date order) as its targets read them on `date`: those since its last long break, none when `date` is one after the last. */
export function sinceLongBreak<X extends { date: string }>(xs: readonly X[], date: string): X[] {
  if (xs.length && longBreak(xs[xs.length - 1], date)) return [];
  return xs.slice(longBreakAt(xs));
}

/* ---------- windows ---------- */

/** The recent figures (sessions, PRs, the share of sets rated, the average session) read the last RECENT_DAYS (4 weeks, a convention). */
export const RECENT_DAYS = 28;
/** The same in weeks, as the screens say it. */
export const RECENT_WEEKS = RECENT_DAYS / WEEK_DAYS;
/** A session is read against its previous LIGHTER_REF sessions for a lighter reading (a convention). */
export const LIGHTER_REF = 3;
/** Lighter sessions in a row are a new level, not a deload, once NEW_LEVEL.sessions of them cover NEW_LEVEL.days days or more (a convention). */
export const NEW_LEVEL = { sessions: 3, days: 14 } as const;
/** A lift's best estimate now, as a goal's progress reads it, comes from its sets of the last BEST_WEEKS weeks, lighter days' and deloads' too (a convention). */
export const BEST_WEEKS = 12;
/** Tape measurements are compared when TAPE_WEEKS.from to TAPE_WEEKS.to weeks apart (a convention). */
export const TAPE_WEEKS = { from: 3, to: 12 } as const;
/** The readings over a lift's last DRIFT_N sessions: RIR climbing at one load, and the back sets fading (conventions). */
export const DRIFT_N = 3;

/* ---------- time ---------- */

/** The time model, worded by estMin ("~75 min") wherever it shows, in
    seconds. Per set: `set` up to `setReps` reps and `rep` for each rep past
    that (the middle of the planned range), twice that plus `switch` for a
    lift done one side at a time, the hold plus `hold` for a timed hold; then
    its rest (none between superset partners). Warm-up and setup: `setupFirst`
    for each of the first `firstCompounds` compound lifts, `setupLater` for
    later compounds, `setupIsolation` for isolation work. The rest after the
    final set is never taken, so it is dropped. (The rests are added by
    dayMinutes in the analytics.) Every figure here is a convention, not a
    measurement; your own pace (pace()) scales the total to how long
    your sessions take. */
const TIME_MODEL = {
  set: 40,
  setReps: 12,
  rep: 3,
  switch: 15,
  hold: 20,
  firstCompounds: 2,
  setupFirst: 300,
  setupLater: 180,
  setupIsolation: 60
} as const;

/** One set's time in seconds by the time model, before its rest. */
export function setSecs(
  ex: Partial<Pick<Exercise, 'timed' | 'perSide'>>,
  p: { repMin: number | string; repMax: number | string }
): number {
  const T = TIME_MODEL;
  const mid = ((+p.repMin || 0) + (+p.repMax || 0)) / 2;
  let t = ex.timed ? mid + T.hold : T.set + T.rep * Math.max(0, mid - T.setReps);
  if (ex.perSide) t = t * 2 + T.switch;
  return t;
}

/** Warm-up and setup before a lift, in seconds, by the time model above:
    compoundsBefore is how many compound lifts came earlier in the day. */
export function setupSecs(ex: Parameters<typeof isCompound>[0], compoundsBefore: number): number {
  const T = TIME_MODEL;
  return isCompound(ex) ? (compoundsBefore < T.firstCompounds ? T.setupFirst : T.setupLater) : T.setupIsolation;
}

/** Your pace: pace() in the analytics compares your timed sessions with
    the time model above. It reads the newest PACE_N in the last PACE_DAYS
    days, needs PACE_MIN of them, and leaves out a session at under PACE_LO or
    over PACE_HI times its model (a clock left running or stopped early).
    Conventions; the comment on pace() says the rest. */
export const PACE_N = 8,
  PACE_DAYS = 84,
  PACE_MIN = 3,
  PACE_LO = 1 / 3,
  PACE_HI = 3;

/* Per-session volume per muscle, counted the same way as weekly volume
   (direct 1, secondary 0.5). Weekly bands cannot see a once-a-week split
   putting 17 sets on one muscle in one session. The per-session
   meta-regression (Remmert 2026, from the group behind the weekly
   dose-response paper, Pelland 2025) could not detect extra growth past about
   11 fractional sets for one muscle in a session, so more than 11 is flagged
   as a likely place to move sets to another day. Advisory, a convention. */
export const SESSION_CAP = 11;

/** Short on time takes sets off an exercise down to this many before it drops a whole exercise not started (a convention). */
export const SHORT_MIN_SETS = 2;

/** The Plan editor's tip on the load jump (jumpOf above). */
export const JUMP_TIP =
  'With every set at the top of the range, the load goes up by about this share, at least one step. Blank or 0: one load step.';
