/* A muscle's own page, opened from its bar in Stats, the muscle map or a weak spot: the sets it gets a week against its
   target, week by week, what would close a gap, how strong its lifts are getting, and those lifts, each a tap from its
   own page. It reads the same weeks as the bar it was opened from. */

import { html, nothing } from 'lit-html';
import type { TemplateResult } from 'lit-html';
import { firstDate, weeksSpan } from './charts';
import { ML } from './library';
import type { MuscleKey } from './types';
import { avgWait, avgWeeks, EX, IDX, muscleStatus, targetNow, weekStart } from './live';
import { regionWk } from './display';
import { cameSaid, musSaid } from './liftview';
import { ON_PLAN_TIP } from './weeks';
import type { MuscleStatus } from './weeks';
import { avgSaid } from './statsmuscles';
import { changeBody, changeHead, muscleChange } from './change';
import { state, ui } from './store';
import { r1 } from './util';
import { chartsLoading, group, kv, navRow, rangeChips, section, tap, tipButton } from './view';
import type { Part } from './view';
import { rirOff } from './effort';

/** The lifts a muscle's page lists before the rest are asked for. */
const LIFTS_SHOWN = 8;
/** Whose number a muscle's target is, in words. */
const TARGET_BY = { plan: 'From your plan', own: 'Your number', raised: 'Raised, a priority muscle' } as const;

/** How a muscle's weekly sets stand against its target, in words. */
function standSaid(x: MuscleStatus): string {
  const goal = `your target of ${r1(x.lo)} to ${x.hi} sets`;
  switch (x.st) {
    case 'track':
      return 'Counted, no target';
    case 'under':
      return `${r1(x.lo - x.v)} below ${goal}`;
    case 'plan':
      return `On plan, ${r1(x.lo - x.v)} below ${goal}`;
    case 'over':
      return x.by === 'own' ? `${r1(x.v - x.hi)} above ${goal}` : 'Way over the usual range';
    default:
      return r1(x.v) < r1(x.lo) ? `On target, less than a set short of ${r1(x.lo)} to ${x.hi}` : `Hitting ${goal}`;
  }
}
/** A muscle's number: its weekly sets over the weeks averaged, and how they stand. */
function standPart(m: MuscleKey): Part {
  const avg = avgWeeks(regionWk());
  if (!avg) {
    const w = avgWait();
    return html`<p class="muted u-mt12">${w.lead}An average ${w.kind === 'back' ? 'comes back' : 'starts'} after ${w.after}.</p>`;
  }
  const x = muscleStatus(avg)[m];
  return html`<div class="lp-n"><div class="b">${r1(x.v)}</div><div class="w"><b>${avg._free ? 'From before this plan' : standSaid(x)}${x.st === 'plan' ? html` ${tipButton(ON_PLAN_TIP, 'On plan')}` : nothing}</b>Weekly sets, ${avgSaid(avg)}</div></div>`;
}
/** The lifts logged that train a muscle, its main ones first, each the latest done first. */
function liftsPart(m: MuscleKey): Part {
  const by = IDX().byEx,
    at = (id: string): string => by[id]?.at(-1)?.date ?? '',
    all = Object.keys(by)
      .map(id => ({ id, main: EX(id).primary === m }))
      .filter(x => x.main || EX(x.id).secondary.includes(m))
      .sort((a, b) => Number(b.main) - Number(a.main) || (at(a.id) < at(b.id) ? 1 : -1)),
    k = `muscle:${m}`,
    shown = ui.dashMore?.[k] ? all : all.slice(0, LIFTS_SHOWN);
  return section({
    sk: 'muscle:lifts',
    title: 'Your Lifts',
    sub: all.length ? `${all.length} logged` : 'None logged yet',
    def: true,
    help: 'muscle-lifts',
    helpBody: 'A working set counts 1 for the main muscle and half for a helper.',
    body: html`${group(
      shown.map(x =>
        navRow(EX(x.id).name, 'liftOpen', {
          sub: cameSaid(x.id),
          value: x.main ? 'Main' : 'Helper',
          data: { ex: x.id }
        })
      )
    )}${all.length > shown.length ? html`<button type="button" class="btn sm" ${tap('dashMore', { k })}>Show All ${all.length}</button>` : nothing}`
  });
}

/** A muscle's page. */
export function musclePage(p: { m: MuscleKey }): TemplateResult {
  const { m } = p,
    first = firstDate(state.sessions),
    t = targetNow(m),
    sc = IDX().scores.find(x => x.m === m),
    c = muscleChange(m),
    // Said by What to Do already where that opens with it.
    strength = sc && !c?.dir ? musSaid(sc) : nothing;
  return html`<button type="button" class="bk" data-act="pageUp">Back</button>
<div class="ph q"><div><h2>${ML[m]}</h2></div></div>
${standPart(m)}
${
  first
    ? html`<div class="chartbox lp-c"><canvas id="chMuscle" role="img" aria-label=${`Weekly sets for ${ML[m]}, week by week`}></canvas></div>${chartsLoading()}${rangeChips('muscle', weeksSpan(first, weekStart))}${
        rirOff()
          ? nothing
          : html`<p class="small muted u-m8-0-0">Solid: sets you rated. Faded: not rated, counted in full.</p>`
      }`
    : nothing
}
${c ? html`<section class="nx3" id="muscleChange"><h3>What to Do</h3><b>${changeHead(c)}</b>${changeBody(c)}</section>` : nothing}
<div class="u-mt12">${kv('Weekly target', t ? html`${r1(t.lo)} to ${t.hi} sets<br><small class="muted">${TARGET_BY[t.by]}</small>` : 'None', 'bandsGo')}${
    strength !== nothing
      ? kv(
          'Strength',
          html`${strength}${sc?.indirect ? html`<br><small class="muted">From lifts that help it</small>` : nothing}`
        )
      : nothing
  }</div>
${liftsPart(m)}`;
}
