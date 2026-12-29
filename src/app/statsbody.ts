/* Stats' Body: the bodyweight's chart and its weekly rate, the tape's first and latest, and waist to height, which Today's
   Body says too. */

import { html, nothing } from 'lit-html';
import type { TemplateResult } from 'lit-html';
import { MEAS } from './library';
import { fmtDate } from './format';
import { CHART_WEEKS, firstDate, weeksSpan } from './charts';
import { BODY, bodyGoal } from './trend';
import { bodyU, fmtBody, weekStart } from './live';
import { LU, bwRate, bwRateSaid, heightTxt, lenD, measAt } from './display';
import { state } from './store';
import { weighRow } from './bwnudge';
import { count, HUNDREDTHS, r1, WEEK_DAYS } from './util';
import { chartsLoading, dirMark, rangeChips, section, tipButton } from './view';
import type { Part } from './view';

/** Waist to height: under WHTR[0] healthy, under WHTR[1] increased risk, else high (NICE 2022). */
const WHTR = [0.5, 0.6] as const;
/** The waist to height bands as copy says them, each band's edge written by `f`, after `under` (its first word, as the sentence needs it); the top of the middle band is the last ratio shown under WHTR[1], at the two decimals shown. */
export function whtrBands(f: (x: number) => string, under = 'under'): string {
  return `${under} ${f(WHTR[0])} healthy, ${f(WHTR[0])} to ${(WHTR[1] - 1 / HUNDREDTHS).toFixed(2)} increased, ${f(WHTR[1])} or more high`;
}

/** How a rate of bodyweight stands against its goal, as said beside it. */
const GOAL_SAID = {
  on: 'on track',
  above: 'above it',
  below: 'below it'
} as const;
/** The bodyweight's rate with its margin and how it stands against the goal, or why there is none. */
function bwRateText(): TemplateResult {
  const r = bwRate();
  const g = state.settings.bwGoalPct;
  if (!r) return html`<p class="small muted u-mt6">Weigh in to see your weekly change.</p>`;
  if (r === 'early')
    return html`<p class="small muted u-mt6">Your weekly change needs ${BODY.least} weigh-ins over ${BODY.over / WEEK_DAYS} weeks, more if they jump around.</p>`;
  const sign = (v: number): string => (v >= 0 ? '+' : '') + r1(v);
  const { dir, rate, margin } = bwRateSaid(r);
  const at = g == null ? null : bodyGoal(r, g);
  return html`<p class="small" style=${`margin-top:6px;${at === 'above' || at === 'below' ? 'color:var(--yellow)' : ''}`}><b>${dirMark(dir ?? 'open', { plain: true })} ${rate}</b>, ${margin}. ${tipButton(
    `Goes by all your weigh-ins from the last ${BODY.days / WEEK_DAYS} weeks, so one heavy or light day doesn't swing it. That's ${sign(r.week)}% of your bodyweight a week.`,
    'How this is worked out'
  )}${g != null && at ? ` Goal ${g > 0 ? '+' : ''}${+g.toFixed(2)}% a week${at === 'early' ? '' : `: ${GOAL_SAID[at]}`}.` : ''}</p>`;
}

/* Waist to height: a waist under half your height is the usual cut-off for
   healthy central fat, and unlike BMI it does not penalise muscle. NICE 2022:
   under 0.5 healthy, 0.5 to 0.59 increased, 0.6 or more high central-fat
   risk. A screening number, not a diagnosis; measured midway between the
   lowest rib and the top of the hip bone. `prompt` asks for the height when
   it is missing (Today's tape measurements). */
/** The waist to height line, from the last waist measured and the height, or nothing. */
export function whtrLine(prompt?: boolean): Part {
  const hc = state.settings.heightCm;
  const w = [...state.measurements].filter(m => (m.waist ?? 0) > 0).sort((a, b) => (a.date < b.date ? 1 : -1))[0];
  if (!w || w.waist == null) return '';
  if (!hc) return prompt ? html`<p class="small muted whtr">Add your height above to see waist to height.</p>` : '';
  // Banded on the number shown, so 0.4997 cannot read "0.50 · healthy range".
  const r = Math.round((w.waist / hc) * HUNDREDTHS) / HUNDREDTHS;
  const band =
    r < WHTR[0] ? ['green', 'healthy range'] : r < WHTR[1] ? ['yellow', 'increased risk'] : ['red', 'high risk'];
  return html`<p class="small whtr"><b>Waist to height ${r.toFixed(2)}</b> <span class=${`tag ${band[0]}`}>${band[1]}</span> <span class="muted hastip" data-tip=${`Waist ${lenD(w.waist)} ${LU()} on ${fmtDate(w.date)}, height ${heightTxt(hc)}. ${whtrBands(x => x.toFixed(2), 'Under')}. A screening number: measure midway between the lowest rib and the top of the hip bone. Unlike BMI it does not count muscle against you.`}>how it reads</span></p>`;
}

function measTable(): TemplateResult {
  const ms = [...state.measurements].sort((a, b) => (a.date < b.date ? -1 : 1));
  const first = ms[0],
    last = ms[ms.length - 1];
  if (!first || !last)
    return html`<p class="small muted">No tape measurements yet. Add them in <b>Body</b> on <b>Today</b>.</p>`;
  // A site read by its key; one not measured is blank.
  const at = measAt;
  return html`${whtrLine()}<div class="scroll-x"><table class="t u-mt8"><tr><th>Site (${LU()})</th><th class="r">${fmtDate(first.date)}</th><th class="r">${fmtDate(last.date)}</th><th class="r">Change</th></tr>${MEAS.map(
    ([k, l]) => {
      const a = at(first, k),
        b = at(last, k);
      return html`<tr><td>${l}</td><td class="r">${lenD(a)}</td><td class="r">${lenD(b)}</td><td class="r">${a != null && b != null && ms.length > 1 ? (b - a >= 0 ? '+' : '') + lenD(b - a) : ''}</td></tr>`;
    }
  )}</table></div>`;
}

/** The latest weigh-in, or none. */
const latest = (): { date: string; kg: number } | undefined =>
  [...state.bodyweights].sort((a, b) => (a.date < b.date ? 1 : -1))[0];
/** Body: the bodyweight's chart, its rate and the tape, and the weight now beside its title. */
export function bodySec(): TemplateResult {
  const last = latest(),
    r = last ? bwRate() : null,
    way = r && r !== 'early' ? bwRateSaid(r) : null;
  return section({
    sk: 'dash:body',
    key: 'body',
    id: 'sec-body',
    title: 'Body',
    sub: last
      ? html`<b>${fmtBody(last.kg)} ${bodyU()}</b>${way?.dir ? html` · ${dirMark(way.dir, { plain: true })} ${way.rate}` : `, ${fmtDate(last.date)}`}`
      : 'Bodyweight not logged yet',
    ...(last
      ? {
          help: 'sec-body',
          helpBody: `The line is a ${WEEK_DAYS}-day average of your weigh-ins, so one heavy or light day doesn't swing it.`
        }
      : {}),
    body: html`${
      state.bodyweights.length > 1
        ? html`<div class="chartbox"><canvas id="chBW" role="img" aria-label=${`Bodyweight, ${count(state.bodyweights.length, 'weigh-in')}`}></canvas></div>${chartsLoading()}${rangeChips('bw', weeksSpan(firstDate(state.bodyweights), weekStart), CHART_WEEKS, 'all')}`
        : nothing
    }${last ? bwRateText() : nothing}${last || state.measurements.length ? measTable() : nothing}${weighRow()}`
  });
}
