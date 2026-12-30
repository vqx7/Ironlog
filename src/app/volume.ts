/* Weekly sets a muscle, as Plan and Stats draw them: a bar a muscle against its weekly target, what a routine plans of each,
   and the two notes Plan gives on that, one workout heavy on a muscle and a muscle planned under its usual range. */

import { html, nothing } from 'lit-html';
import type { TemplateResult } from 'lit-html';
import { HELPER_CREDIT, SESSION_CAP } from './formulas';
import { BANDS, MAJOR_MIN, MK, ML, USUAL_RANGE } from './library';
import { muscleStatus, plannedSets, priority, sessionMuscleSets, targetOn, underUsual } from './live';
import { dayParts, dayWorkout, trainDaysOf, workoutsAWeek } from './routines';
import type { Target } from './targets';
import type { Day, MuscleKey, Routine } from './types';
import { andList, count, PERCENT, r1 } from './util';
import { tap, tipButton } from './view';
import type { Part } from './view';
import { ON_PLAN_TIP } from './weeks';
import type { MuscleStatus, WeeklySets } from './weeks';

/** What a muscle with no weekly target says where its target would be (any muscle may be given one). */
const TRACKED_TIP = "Sets count, but there's no target to hit. Set one in **Settings**, **Weekly Set Targets**.";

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
  return html`<p class="small u-m4n12-0"><span class="flag hastip" data-tip=${`As a rule of thumb, sets past about ${SESSION_CAP} for one muscle in a workout do little. Try moving some to another day. Helper sets count half.`}>A Lot for One Workout: ${who} Sets</span></p>`;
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
  )}. ${tipButton(`Most big muscles get ${USUAL_RANGE[0]} to ${USUAL_RANGE[1]} sets a week, smaller ones fewer. Going past that still helps a little. Fewer sets still build muscle, just slower. Your targets follow this plan, so add a set at a time when it feels easy.`, 'About the usual range')}</p>`;
}

/* soFar: this week while it is still going, so short of the target is under way, not amber. Each row's status is the one
   every screen reads (muscleStatus): no sets is none, as on the map, and not yet this week rather than under way; on an
   average whose weeks asked for some it is below, unless on plan. A bar runs to the top of its muscle's own target, so
   how full it is reads the same on every row; the line on it is where the target starts. */
/** How the muscles' bars are drawn. */
interface VolumeLook {
  /** The sets with RIR logged, shaded apart from the rest; null where there is nothing to tell apart. */
  readonly conf?: Readonly<Record<string, number>> | null | undefined;
  /** The sets are a week still going. */
  readonly soFar?: boolean | undefined;
  /** Stats: a row opens its muscle's page, the muscles put first lead, and one with no target waits until `all`. */
  readonly open?: boolean | undefined;
  readonly all?: boolean | undefined;
  /** The targets of a plan not in use. */
  readonly targets?: ((m: MuscleKey) => Target | null) | undefined;
}

/** What a muscle's row says when it is read rather than looked at: its sets, how many are measured, and its target. */
function rowTip(m: MuscleKey, x: MuscleStatus, rated: number | null): string {
  const lo = r1(x.lo),
    whose = x.by === 'plan' ? 'what your plan holds' : x.by === 'raised' ? 'raised, a priority muscle' : 'your number';
  return `${ML[m]}: ${count(r1(x.v), 'weekly set')}${rated == null ? '' : `, ${r1(rated)} with RIR logged`}. ${
    x.st === 'track'
      ? TRACKED_TIP
      : `Target ${lo} to ${x.hi}, ${whose}.${x.st === 'plan' ? ` On plan: ${ON_PLAN_TIP}` : ''}`
  }`;
}
/** Weekly sets per muscle against the targets, a bar a muscle. */
export function volumeRows(sets: WeeklySets, { conf, soFar, open, all, targets }: VolumeLook = {}): TemplateResult {
  const st = muscleStatus(sets, soFar, targets),
    first = open ? priority() : [],
    // With a target on none of them a bar is the muscle's sets beside the most any got.
    free = MK.every(m => st[m].st === 'track'),
    most = Math.max(1, ...MK.map(m => sets[m] || 0)),
    // A muscle no one aims at and nothing was logged for says nothing on Stats.
    shown = open
      ? [...first, ...MK.filter(m => !first.includes(m))].filter(
          m => st[m].st !== 'track' || first.includes(m) || ((all || free) && (sets[m] || 0) > 0)
        )
      : MK;
  const width = (v: number, hi: number): string => `width:${Math.min(PERCENT, (v / hi) * PERCENT)}%`;
  return html`${shown.map(m => {
    const x = st[m],
      { hi } = x,
      // Close enough to count as on target reaches the line that marks it.
      v = x.st === 'in' ? Math.max(x.v, x.lo) : x.v,
      aim = x.st !== 'track',
      rated = conf ? Math.min(conf[m] || 0, x.v) : null,
      tip = rowTip(m, x, rated);
    const inner = html`<span>${ML[m]}</span>${
      aim
        ? html`<div class="band"><div class=${`fill ${x.st}${rated == null ? '' : ' ghost'}`} style=${width(v, hi)}></div>${rated ? html`<div class=${`fill ${x.st}`} style=${width(rated, hi)}></div>` : nothing}<div class="zone" style=${`left:${(x.lo / hi) * PERCENT}%`}></div></div>`
        : free
          ? html`<div class="band"><div class="fill track" style=${width(x.v, most)}></div></div>`
          : html`<span class="muted small">No target</span>`
    }<span class="r num">${r1(x.v)}${aim ? html`<span class="muted small"> / ${r1(x.lo)}-${hi}</span>` : nothing}</span>`;
    return open
      ? html`<button type="button" class="mrow" aria-label=${`${tip} Open`} ${tap('muscleOpen', { m })}>${inner}</button>`
      : html`<div class="mrow" data-tip=${tip}>${inner}</div>`;
  })}`;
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
  `Sets a week this routine gives each muscle${R.schedule === 'weekly' ? '' : `, at ${r1(workoutsAWeek(R))} workouts a week on average from its ${trainDaysOf(R)} workout days`}. A set counts 1 for the main muscle and ${HELPER_CREDIT} for helpers. The shaded part is your weekly target, which follows the plan unless you set your own in **Settings**.`;
