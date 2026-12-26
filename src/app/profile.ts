/* Your training: the profile's choices, its focus numbers, how a saved
   profile is cleaned, and its tips. The rules that apply a profile to a plan
   are the engine's. The app's own weekly targets too: a muscle's default with
   the profile, the floors a first-run routine pick records, and the refit of
   floors recorded by the reading of a cycle's plan builds before r54 made. */

import type { MuscleKey, Profile, Routine } from './types';
import type { Model } from './model';
import { activeRoutineIn, profIn } from './model';
import { BANDS, MK, TARGETED, TRACK_ONLY } from './library';
import { plannedSetsIn, weekFactor, PROFILE_PLAN } from './routines';
import type { NewRoutine } from './routines';
import { MINUTE_S, numWord, pctOf, shareWords } from './util';
import { arr } from './records';

/* The profile: its choices, read by normalize while the save loads. */

/** The goals a profile can name, each with its label on screen. */
export const PROF_GOALS: readonly (readonly [string, string])[] = [
  ['size', 'Size'],
  ['strength', 'Strength'],
  ['both', 'Both']
];

/** Years lifting, as the profile's choices and their labels on screen. */
export const PROF_EXP: readonly (readonly [string, string])[] = [
  ['new', 'Under 1'],
  ['mid', '1 to 3'],
  ['adv', 'Over 3']
];

/** The training days a week a profile can name. */
export const PROF_DAYS: readonly number[] = [2, 3, 4, 5, 6];

/* The muscles that matter most to the lifter are one list: Focus and Priority Muscles were one wish kept twice, and
   each screen read one of them. It says what is kept and said first and moves no target; a weekly target is raised
   only for the ones the lifter also asks it of, kept as the profile's focus. */
/** The lifter's priority muscles, in muscle order: the ones picked, and any whose target is raised. */
export function priorityIn(M: Model): MuscleKey[] {
  const f = profIn(M).focus || [];
  return MK.filter(m => M.s.settings.priorities.includes(m) || f.includes(m));
}

/** The most priority muscles whose weekly targets can be raised. */
export const FOCUS_MAX = 2;

/* A raised muscle: weekly targets about 30% higher, the other major
   muscles at maintenance, a third of the usual minimum. More weekly sets
   grow a muscle more (Pelland 2025, the dose-response meta-regression the
   targets rest on); 30% is a convention, not a measured dose. Size and
   strength were kept for months on a third of the volume when load stayed
   up, in adults aged 20 to 35 who had trained for 16 weeks (Bickel 2011,
   where those aged 60 to 75 lost size on it; Spiering 2021 review). */
export const FOCUS_UP = 1.3,
  MAINT_SHARE = 1 / 3;

/* A saved profile cleaned for normalize(): each choice kept only when it is
   one of the choices above, and focus muscles only when they are muscles
   with a target (not tracked-only), once each and at most FOCUS_MAX; null
   when nothing is left. The choices are checked by membership, which
   TypeScript cannot follow; the casts stand for those checks.

   Built in one key order, absent keys left out, so a save hashes the same
   every time and a phone without the profile syncs nothing new. */
export function profClean(p: Partial<Record<string, unknown>> | null | undefined): Profile | null {
  if (!p || typeof p !== 'object' || Array.isArray(p)) return null;
  const o: Profile = {};
  // Each value is the table's own entry that equals the one saved, so it is typed as the table is, with no cast.
  const goal = PROF_GOALS.find(g => g[0] === p.goal);
  if (goal) o.goal = goal[0];
  const exp = PROF_EXP.find(g => g[0] === p.exp);
  if (exp) o.exp = exp[0];
  const days = PROF_DAYS.find(d => d === p.days);
  if (days !== undefined) o.days = days;
  const f = [
    ...new Set(
      (arr(p.focus) || []).filter(m => typeof m === 'string').filter(m => MK.some(k => k === m) && !TRACK_ONLY.has(m))
    )
  ].slice(0, FOCUS_MAX);
  if (f.length) o.focus = f;
  return Object.keys(o).length ? o : null;
}

/* Strength focus in Pick for me: with Strength as the goal, a
   barbell or machine compound you have logged, not trained for 5 days or
   more and recovered, is favoured when it is stalled or near its best
   (within 3%, the app's threshold for a real change). The ranking without
   a Strength goal is unchanged. */
export const STR_REST = 5,
  STR_NEAR = 0.97;

/** The profile's plans the tips below state: Strength's, Both's and a first year's. */
const S = PROFILE_PLAN.strength,
  B = PROFILE_PLAN.both,
  F = PROFILE_PLAN.first;

/* The tips beside the profile's Goal and Years lifting (in Settings and in
   the routine picker on a first run) and Priority Muscles (in Settings). */
/** Goal's tip, effort in reps to spare while reps in reserve is off. */
export const profGoalTip = (spare: boolean): string =>
  `Size keeps the defaults. Strength: new barbell, Smith, and machine compounds start at ${S.repMin} to ${S.repMax} reps, ${S.rir} ${spare ? 'to spare' : 'in reserve'}, ${S.rest / MINUTE_S} minutes' rest, as heavier loads gave more strength for similar growth (sources in the **Guide**). Both: ${B.repMin} to ${B.repMax} reps and ${B.rir} ${spare ? 'to spare' : 'in reserve'}, rules of thumb. Strength favours stalled or near-best compounds in **Pick for Me**. Nothing changes until **Apply**.`;
/** Years lifting's tip, effort in reps to spare while reps in reserve is off. */
export const profExpTip = (spare: boolean): string =>
  `Under 1 year, whatever the goal: new exercises start at ${F.repMin} to ${F.repMax} reps (sources in the **Guide**). Compounds stop ${F.rirCompound} reps short and isolation lifts ${F.rirIsolation} (a rule of thumb: easier to judge, further from failure). **Apply** raises ${spare ? 'the reps to spare' : 'reps in reserve'} to that and keeps your ranges.`;
/** Priority Muscles' tip. */
export const PRIORITY_TIP =
  'The ones you most want to bring up. **Short on Time** keeps their sets longest, **Pick for Me** favours them, and **Coach** and **Stats** name them first.';
/** Raise Weekly Targets' tip. */
export const RAISE_TIP = `Up to ${numWord(FOCUS_MAX)} of them. Their weekly targets rise about ${pctOf(FOCUS_UP - 1)}%; the other major muscles drop to maintenance, ${shareWords(MAINT_SHARE)} of their usual minimum (studies kept size and strength on a third of the volume; sources in the **Guide**). Targets you typed stay put; tap it again to put them back.`;

/* ---------- The app's own weekly targets ---------- */

/** A muscle's weekly target with a profile (the current one unless given; the defaults with no focus). */
export function defBandIn(M: Model, m: MuscleKey, p?: Profile | null): [number, number] {
  const b = BANDS[m];
  const f = (p || profIn(M)).focus || [];
  if (!f.length || TRACK_ONLY.has(m)) return [b[0], b[1]];
  if (f.includes(m)) return [Math.round(b[0] * FOCUS_UP), Math.round(b[1] * FOCUS_UP)];
  return [Math.ceil(b[0] * MAINT_SHARE), b[1]];
}

/* The app's own target for a muscle: the profile's default, brought
   down to the floor a first-run routine pick recorded (settings.bandsFit,
   or the floors given), except on a focus muscle, whose raised target is
   the point. A target that reads anything else was typed and never moves;
   typed back to this number, it is the app's again. Nothing is guessed: the
   floors are the one fact that cannot be worked out later, so fitTargets
   stores them rather than infer them. */
/** A muscle's target as the app sets it, with a profile (the current one unless given) and floors (the recorded ones unless given). */
export function appBandIn(
  M: Model,
  m: MuscleKey,
  p?: Profile | null,
  fit?: Partial<Record<MuscleKey, number>> | null
): [number, number] {
  const q = p || profIn(M);
  const d = defBandIn(M, m, q);
  const f = (fit === undefined ? M.s.settings.bandsFit : fit) || {};
  const lo = f[m];
  return lo == null || TRACK_ONLY.has(m) || (q.focus || []).includes(m) ? d : [Math.min(d[0], lo), d[1]];
}

/* Whether a muscle has a weekly target (V 2026-10-24): one of
   TARGETED, which lifters train directly for size, or one the lifter gave a
   target: with Set a target in Weekly set targets (settings.ownTargets), or by
   naming it a focus in Your training. A target typed on an older build that
   stored none of these is one of the lifter's too: recorded in ownTargets once,
   at start (oldOwnTargetsIn), so whether a muscle has a target is never read
   from its number. A muscle
   with none is counted and shown, and never reads under or over. The one rule
   every screen reads. */
/** Whether a muscle has a weekly target, by its key; false for a key that is no muscle. */
export function hasTargetIn(M: Model, m: string): boolean {
  const k = MK.find(x => x === m);
  if (!k) return false;
  if (TARGETED.has(k)) return true;
  const s = M.s.settings;
  return (s.ownTargets || []).includes(k) || (profIn(M).focus || []).includes(k);
}

/* A target typed on a build before r58 was stored as a number alone: it is one the lifter gave when it is other than
   the app's own (appBandIn) on a muscle outside TARGETED, as every build read it until it was recorded. Recorded
   once, at start on the device's own state, as a target given with Set a target is, so a later change of the app's
   own number (a profile, the floors of a fit) never turns it into the app's, nor the app's into one of the lifter's.
   A target typed then on one of TRACK_ONLY's four never counted, so it is not recorded. Never in normalize, which
   also runs inside the sync comparison and Undo. */
/** The muscles whose target typed on such a build is not yet recorded in ownTargets, in muscle order, or null when none. */
export function oldOwnTargetsIn(M: Model): MuscleKey[] | null {
  const s = M.s.settings,
    own = s.ownTargets || [],
    focus = profIn(M).focus || [];
  const add = MK.filter(k => {
    if (TARGETED.has(k) || TRACK_ONLY.has(k) || own.includes(k) || focus.includes(k)) return false;
    const a = appBandIn(M, k),
      b = s.bands[k];
    return b[0] !== a[0] || b[1] !== a[1];
  });
  return add.length ? add : null;
}

/* The floors a first-run pick of a routine records (fitTargets): each muscle's planned hard sets a week in whole sets, where under
   both its default minimum and the profile's, never on a tracked-only
   muscle. With `actual` (a routine made from an import), no floor above
   what the log itself averaged on a muscle the routine trains. `share` reads
   the plan another way, as plannedSetsIn does. Built in muscle order, as
   normalize keeps them. */
/** The floors a first-run pick of a routine records as settings.bandsFit. */
export function fitFloorsIn(
  M: Model,
  R: Routine | NewRoutine,
  actual?: Readonly<Record<string, number>> | null,
  share?: number
): Partial<Record<MuscleKey, number>> {
  const plan = plannedSetsIn(M, R, share);
  const fit: Partial<Record<MuscleKey, number>> = {};
  for (const m of MK) {
    if (TRACK_ONLY.has(m)) continue;
    let lo = Math.floor(plan[m] || 0);
    if (actual && (plan[m] || 0) > 0) lo = Math.min(lo, Math.floor(actual[m] || 0));
    if (lo < BANDS[m][0] && lo < defBandIn(M, m)[0]) fit[m] = lo;
  }
  return fit;
}

/* Two sets of floors, or two targets, alike. */
const sameFloors = (a: Partial<Record<MuscleKey, number>>, b: Partial<Record<MuscleKey, number>>): boolean =>
  MK.every(m => a[m] === b[m]);
const sameBand = (a: readonly number[], b: readonly number[]): boolean => a[0] === b[0] && a[1] === b[1];

/* Targets a first-run pick fitted to a cycle on a build before r54 follow
   the plan as it is read now. Those builds had each day of a cycle not 7
   days long come round 7 divided by its length times a week (weekFactor), so
   Strength 5 x 5 planned three and a half sessions' worth, and a first-run
   pick fitted chest, triceps and upper back to 8 and four muscles to 4. Now
   it plans the three whole sessions a week counts as on plan (dayShare): 7.5
   and 3.75, so a lifter doing every planned set would read below targets the
   app had set and be told to add sets. When the floors
   recorded are exactly that reading's for the routine in use, each target
   still at the app's own number (appBandIn) moves to the number the
   current floors give, and those floors are recorded; a target typed since
   stays. With no floors recorded (a pick before r44 on a phone that has not
   run r44 to r53 since), every target must read that fit, as fitRecordOld
   asks of the current ones. Once: afterwards the floors recorded are the
   current ones. Read at
   start on the device's own state, never in normalize, which also runs
   inside the sync comparison and Undo. */
/** The targets and floors that move from a fit by the plan's reading before r54 to the current one, or null when nothing does. */
export function refitIn(
  M: Model
): { bands: Partial<Record<MuscleKey, [number, number]>>; fit: Partial<Record<MuscleKey, number>> } | null {
  const R = activeRoutineIn(M);
  if (R.schedule === 'weekly') return null;
  const s = M.s.settings;
  const was = fitFloorsIn(M, R, null, weekFactor(R)),
    now = fitFloorsIn(M, R);
  if (sameFloors(was, now)) return null;
  if (
    s.bandsFit
      ? !sameFloors(s.bandsFit, was)
      : !!s.profile || !MK.every(m => sameBand(s.bands[m], appBandIn(M, m, null, was)))
  )
    return null;
  const bands: Partial<Record<MuscleKey, [number, number]>> = {};
  for (const m of MK) {
    if (TRACK_ONLY.has(m)) continue;
    const o = appBandIn(M, m, null, was);
    if (!sameBand(s.bands[m], o)) continue;
    const n = appBandIn(M, m, null, now);
    if (!sameBand(n, o)) bands[m] = n;
  }
  return { bands, fit: now };
}
