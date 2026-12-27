/* The month calendar: any date one tap away. A day with a
   session opens it in History, a day with two asks which, an empty past day
   logs a workout for it (as in the week bar), and today opens Today (calDay,
   in actsstart.ts with what it opens). A day ahead shows the workout
   the routine plans on it and opens Today on that workout, for a year ahead. It sits inline in This week on
   Today (Week or Month), and opens as a sheet from History's Calendar
   button and a Consistency square; drawn by lit-html. A pull down on the week bar
   opens it from the top, following the finger (week.ts), never rising from
   the bottom while the finger pulls down from the top (V had a pull like
   that removed on 2026-10-01). */

import { html, nothing } from 'lit-html';
import type { TemplateResult } from 'lit-html';
import { MONTHS, WD2 } from './format';
import { today, monthOf, dayOfMonth, dayOfWeek, WEEK_DAYS } from './util';
import { dayStates, weekFrom } from './live';
import { firstDate } from './charts';
import { state, ui } from './store';
import { daySaid, dueDay, duePart, fmtDateLong } from './display';

/* How far ahead the calendar goes: a year, as far as a lifter
   plans. */
const AHEAD_MONTHS = 12;
/** The month `k` months after a month (YYYY-MM). */
function monthPlus(ym: string, k: number): string {
  const [y = 0, mo = 1] = ym.split('-').map(Number);
  const d = new Date(y, mo - 1 + k, 1);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
}
/** The months the calendar moves between: from the first month with a session or cardio, to a year ahead. */
export function calBounds(): { min: string; max: string } {
  const t = monthOf(today());
  const f = firstDate([...state.sessions, ...state.cardio]);
  return { min: f && monthOf(f) < t ? monthOf(f) : t, max: monthPlus(t, AHEAD_MONTHS) };
}

/** The month This week shows: the one moved to, while it is within the calendar's months, else this month. */
export function calNow(): string {
  const ym = ui.calYm;
  const { min, max } = calBounds();
  return typeof ym === 'string' && ym >= min && ym <= max ? ym : monthOf(today());
}

/** The month's last date (YYYY-MM-DD). */
function monthEnd(ym: string): string {
  const [y = 0, mo = 1] = ym.split('-').map(Number);
  return `${ym}-${String(new Date(y, mo, 0).getDate()).padStart(2, '0')}`;
}
/** How many days of a month after today have a workout due. */
export function monthPlanned(ym: string): number {
  return dayStates(`${ym}-01`, monthEnd(ym)).filter(x => x.at === 'ahead' && x.due.length).length;
}

/** The month's header and grid, for the sheet (inline false) and This week (inline true). */
export function calBody(ym: string, inline: boolean): TemplateResult {
  const [y = 0, mo = 1] = ym.split('-').map(Number);
  // The columns start on the day the lifter's week starts.
  const from = weekFrom(),
    lead = (dayOfWeek(`${ym}-01`) - from + WEEK_DAYS) % WEEK_DAYS;
  const t = today();
  const { min, max } = calBounds();
  const cur = monthOf(t);
  const days = dayStates(`${ym}-01`, monthEnd(ym));
  const n = days.reduce((a, s) => a + s.done.length, 0);
  // Each day in its one set of words; the days ahead with a workout due are a tap away on Today (wkGo, as in the week bar).
  const cells = days.map(s => {
    const { d, at, due } = s,
      k = s.done.length,
      what = daySaid(s);
    const cls = ['cd', k ? 'on' : s.cardio ? 'cardio' : '', at === 'today' ? 'today' : at === 'ahead' ? 'fut' : '']
      .filter(Boolean)
      .join(' ');
    const inner = html`<span class="n">${dayOfMonth(d)}</span><span class="x">${k > 1 ? '×' + k : ''}</span>`;
    const label = `${fmtDateLong(d)}: ${what}`;
    return at !== 'ahead'
      ? html`<button type="button" class=${cls} data-act="calDay" data-date=${d} aria-label=${label} data-tip=${k || s.cardio || s.own.length ? what : nothing}>${inner}</button>`
      : due.length
        ? html`<button type="button" class=${cls + ' plan'} data-act="wkGo" data-date=${d} data-day=${dueDay(due)} data-part=${duePart(due)} aria-label=${`${label}. Open on Today`} data-tip=${what}>${inner}</button>`
        : html`<span class=${cls} aria-hidden="true">${inner}</span>`;
  });
  const inl = inline ? '1' : nothing;
  const title = `${MONTHS[mo - 1]} ${y}`;
  return html`<div class="cal-h"><button class="ib" data-act="calMonth" data-v="-1" data-inline=${inl} aria-label="Previous month" ?disabled=${ym <= min}>‹</button>${
    inline ? html`<h4 id="calHi">${title}</h4>` : html`<h3 id="calH">${title}</h3>`
  }<button class="ib" data-act="calMonth" data-v="1" data-inline=${inl} aria-label="Next month" ?disabled=${ym >= max}>›</button>${
    inline ? '' : html`<button class="ib" aria-label="Close" data-act="mClose">✕</button>`
  }</div>
<div class="cal-g">${Array.from({ length: WEEK_DAYS }, (_, i) => html`<span class="wd">${WD2[(from + i) % WEEK_DAYS]}</span>`)}${Array.from({ length: lead }, () => html`<span></span>`)}${cells}</div>
<div class="row spread u-mt10"><p class="small muted u-m0">${
    ym > cur
      ? planWords(days.filter(s => s.at === 'ahead' && s.due.length).length)
      : `${n ? `${n} session${n === 1 ? '' : 's'}` : 'No sessions'}${ym === cur ? ' so far' : ''}`
  }</p>${
    ym !== cur
      ? html`<button class="btn sm" data-act="calMonth" data-v="now" data-inline=${inl}>This Month</button>`
      : ''
  }</div>`;
}

/** A month ahead's line: its planned training days. */
export function planWords(k: number): string {
  return k ? `${k} planned` : 'Nothing planned';
}

/** The calendar as a sheet, opened at a month: from the bottom as every sheet is, or from the top when the week bar was pulled down. */
export function calSheet(m: { ym: string; top?: true | undefined }): TemplateResult {
  return html`<div class=${m.top ? 'sheet fromtop' : 'sheet'} role="dialog" aria-modal="true" aria-labelledby="calH">${calBody(m.ym, false)}</div>`;
}
