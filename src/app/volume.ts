/* Hard sets a muscle, as Plan and Stats draw them: a bar a muscle against its weekly target, what a routine plans of each,
   and the two notes Plan gives on that, one workout heavy on a muscle and a muscle planned under its usual range. */

import { html, nothing } from 'lit-html';
import type { TemplateResult } from 'lit-html';
import { HELPER_CREDIT, SESSION_CAP } from './formulas';
import { BANDS, MAJOR_MIN, MK, ML, USUAL_RANGE } from './library';
import { muscleStatus, plannedSets, priority, sessionMuscleSets, targetOn, underUsual } from './live';
import { dayParts, dayWorkout, trainDaysOf, workoutsAWeek } from './routines';
import type { Target } from './targets';
import type { Day, MuscleKey, Routine } from './types';
import { andList, PERCENT, r1 } from './util';
import { tipButton } from './view';
import type { Part } from './view';
import { ON_PLAN_TIP } from './weeks';
import type { WeeklySets } from './weeks';

/** The fewest sets the volume bars' scale shows, so a light week's bars are not stretched. */
const BAR_SCALE_MIN = 24;

/** What a muscle with no weekly target says where its target would be (any muscle may be given one). */
const TRACKED_TIP = 'Tracked only: counted, with no target. Give it one in **Settings**, **Weekly Set Targets**.';

/* A day's flag when it plans more than SESSION_CAP sets for one muscle
   (Remmert 2026: a convention, said in its tip). */
/** A day's flag for a muscle planned past SESSION_CAP sets in one workout, or nothing. */
export function sessionCapNote(day: Day): Part {
  if (day.rest || !day.items.length) return nothing;
  // Each of the day's workouts on its own, a morning and an evening not added up.
  const ms: Record<string, number> = {};
  for (const part of dayParts(day))
    for (const [m, v] of Object.entries(sessionMuscleSets(dayWorkout(day, part)))) ms[m] = Math.max(ms[m] ?? 0, v);
  const over = Object.entries(ms)
    .filter(([, v]) => v > SESSION_CAP)
    .sort((a, b) => b[1] - a[1]);
  if (!over.length) return nothing;
  const who = andList(over.map(([m, v]) => `${ML[m]} ${r1(v)}`));
  return html`<p class="small u-m4n12-0"><span class="flag hastip" data-tip=${`Over ${SESSION_CAP} sets for one muscle in one workout. Past that, extra sets add little (a rule of thumb). Move some to another day? Helper sets count half.`}>Heavy for One Workout: ${who} Sets</span></p>`;
}

/* Plan against the usual ranges (V's choice). A muscle's target follows the
   plan, so the plan always reaches it; this one quiet line, on Plan only,
   names the major muscles it puts under their usual range. No colour and no
   flag anywhere else: how much to train is the lifter's to say. */
/** Plan's note naming the major muscles it plans under the usual weekly range, or nothing. */
export function planEvidenceNote(pv: Readonly<Record<string, number>>): Part {
  // Major muscles only (a usual range from MAJOR_MIN up): the usual range is about them; smaller ones have lower, softer numbers.
  const low = underUsual(pv).filter(x => BANDS[x.m][0] >= MAJOR_MIN);
  if (!low.length) return nothing;
  // Every one named: only major muscles can be on it, never so many that the line needs cutting.
  return html`<p class="small muted u-m8-0-0" id="planUsual">Under the usual range in this plan: ${andList(
    low.map(x => `${ML[x.m]} ${r1(x.got)} of ${x.usual}`)
  )}. ${tipButton(`The usual weekly range is ${USUAL_RANGE[0]} to ${USUAL_RANGE[1]} hard sets for most major muscles, and less for smaller ones. More still helps a little. Your targets follow this plan, so **Stats** measures you against it. Fewer sets still build muscle, more slowly: add a set at a time when it feels easy.`, 'About the usual range')}</p>`;
}

/* soFar: this week while it is still going, so short of the target is
   under way (pale green), not amber. Each row's status is the one
   every screen reads (muscleStatus): no sets is none, as on the map,
   never green, and not yet this week rather than under way; on an average
   whose weeks asked for some it is below, unless on plan. */
/** How Stats lists the muscles: those with no target after the rest, behind `more` until `all`. */
interface TrackedFold {
  /** Every muscle shown, those with no target included. */
  readonly all: boolean;
  /** The button that shows the muscles with no target, given how many wait behind it. */
  readonly more: (n: number) => Part;
}

/** Hard sets per muscle against the weekly targets, a bar a muscle; `conf` the sets with RIR logged, shaded apart; `fold` (Stats) leaves out a muscle with no target and nothing logged, and folds the others with no target behind a button; `targets` those of a plan not in use. */
export function volumeRows(
  sets: WeeklySets,
  conf?: Readonly<Record<string, number>> | null,
  soFar?: boolean,
  fold?: TrackedFold,
  targets?: (m: MuscleKey) => Target | null
): TemplateResult {
  const hasConf = !!conf;
  const st = muscleStatus(sets, soFar, targets);
  // Every bar to one scale: the most done, or the most a muscle's usual range or target goes to, with room past it.
  const maxScale = Math.max(BAR_SCALE_MIN, ...MK.map(m => Math.max(st[m].v, (st[m].hi || BANDS[m][1]) + 2)));
  const plates: Record<string, string> = {
    track: 'none',
    none: 'none',
    part: 'part',
    plan: 'plan',
    under: 'yellow',
    over: 'blue',
    in: 'green'
  };
  const head = hasConf
    ? html`<div class="legend"><span><i class="u-bgink_op55"></i>RIR logged</span><span><i class="u-bggreen_op34"></i>assumed hard (RIR blank)</span></div>`
    : nothing;
  // Stats leaves out a muscle with no target and nothing logged: a row of 0 for a muscle no one aims at says nothing.
  // The others with no target wait behind a button: the muscles with a target are the answer, the rest detail.
  const tracked = fold ? MK.filter(m => st[m].st === 'track' && (sets[m] || 0) > 0 && !priority().includes(m)) : [];
  // There, the muscles the lifter said matter most come first.
  const pri = fold ? priority() : [];
  const shown = fold
    ? [...pri, ...MK.filter(m => !pri.includes(m))].filter(
        m => st[m].st !== 'track' || pri.includes(m) || (fold.all && tracked.includes(m))
      )
    : MK;
  const rows = html`${shown.map(m => {
    const v = sets[m] || 0;
    const { hi, by, st: cls } = st[m];
    const lo = r1(st[m].lo);
    // No target: counted, with no zone and no target said.
    const tr = cls === 'track';
    const plate = plates[cls];
    const c = hasConf && conf ? Math.min(conf[m] || 0, v) : 0;
    const tip = `${ML[m]}: ${r1(v)} hard sets${hasConf ? `, ${r1(c)} with RIR logged, ${r1(v - c)} assumed` : ''}. ${tr ? TRACKED_TIP : `Target ${lo} to ${hi}: ${by === 'plan' ? 'what your plan holds, up to the usual range' : `your number${by === 'raised' ? ', raised in **Your Training**' : ''}`}. The upper one is typical, not a ceiling.${cls === 'plan' ? ` On plan: ${ON_PLAN_TIP}` : ''}`}`;
    return html`<div class="mrow"><span class=${`plate ${plate}`}></span><span>${ML[m]}</span><div class="band" data-tip=${tip}>${tr ? nothing : html`<div class="zone" style=${`left:${(lo / maxScale) * PERCENT}%;width:${((hi - lo) / maxScale) * PERCENT}%`}></div>`}<div class=${`fill ${cls}${hasConf ? ' ghost' : ''}`} style=${`width:${Math.min(PERCENT, (v / maxScale) * PERCENT)}%`}></div>${hasConf && c > 0 ? html`<div class="fill conf" style=${`width:${Math.min(PERCENT, (c / maxScale) * PERCENT)}%`}></div>` : nothing}</div><span class="r num">${r1(v)}<span class="muted small">${tr ? ' tracked' : ` /${lo}-${hi}`}</span></span></div>`;
  })}`;
  return html`${head}${rows}${fold && !fold.all && tracked.length ? fold.more(tracked.length) : nothing}`;
}

/* ---------- what a routine plans ---------- */

/** What a routine plans of each muscle a week, how many muscles have a target there, and how many of those the plan reaches; against its own targets, whichever routine is in use. */
export function planVolume(R: Routine): {
  sets: WeeklySets;
  targets: (m: MuscleKey) => Target | null;
  of: number;
  on: number;
} {
  const sets = plannedSets(R),
    targets = (m: MuscleKey): Target | null => targetOn(m, sets);
  const all = Object.values(muscleStatus(sets, false, targets)).filter(x => x.st !== 'track');
  return { sets, targets, of: all.length, on: all.filter(x => x.st !== 'under').length };
}
/** How a routine's weekly sets are counted, for the page that shows them. */
export const planVolumeTip = (R: Routine): string =>
  `The hard sets a week this routine plans for each muscle${R.schedule === 'weekly' ? '' : `: ${r1(workoutsAWeek(R))} workouts a week on average from its ${trainDaysOf(R)} workout days`}. Direct work counts 1 set, and helper muscles ${HELPER_CREDIT}. The shaded zone is your weekly target, which follows the plan unless you set your own in **Settings**.`;
