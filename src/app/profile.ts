/* Your training: the profile's choices, its focus numbers, how a saved
   profile is cleaned, and its tips. The rules that apply a profile to a plan
   are the engine's, and a muscle's weekly target is worked out in targets.ts. */

import type { MuscleKey, Profile } from './types';
import type { Model } from './model';
import { profIn } from './model';
import { MK, TRACK_ONLY } from './library';
import { PROFILE_PLAN } from './routines';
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
   more and recovered, is favoured when it shows no gain, is down, or is near its best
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
  `Size: the usual sets and reps. Strength: new barbell, Smith, and machine compounds start at ${S.repMin} to ${S.repMax} reps, ${S.rir} ${spare ? 'to spare' : 'in reserve'}, ${S.rest / MINUTE_S} minutes' rest, because heavier weight builds more strength. **Pick for Me** favors compounds with no gain or near your best. Both: ${B.repMin} to ${B.repMax} reps, ${B.rir} ${spare ? 'to spare' : 'in reserve'}. Nothing changes until you tap **Apply**. The **Guide** has the sources.`;
/** Years lifting's tip, effort in reps to spare while reps in reserve is off. */
export const profExpTip = (spare: boolean): string =>
  `Under 1 year, whatever your goal, new exercises start at ${F.repMin} to ${F.repMax} reps, with ${F.rirCompound} to spare on compounds and ${F.rirIsolation} on isolation lifts. As a rule of thumb, that keeps you away from failure while you learn. **Apply** raises ${spare ? 'your reps to spare' : 'your reps in reserve'} to that and keeps your rep ranges. The **Guide** has the sources.`;
/** Priority Muscles' tip. */
export const PRIORITY_TIP =
  '**Short on Time** cuts their sets last, **Pick for Me** favors them, and **Coach** and **Stats** name them first.';
/** Raise Weekly Targets' tip. */
export const RAISE_TIP = `Pick up to ${numWord(FOCUS_MAX)}. Their weekly targets go up about ${pctOf(FOCUS_UP - 1)}%. The rest drop to maintenance, ${shareWords(MAINT_SHARE)} of their usual minimum at most. As a rule of thumb, that's enough to keep your size. Targets you typed stay. Tap a muscle again to put them back.`;
