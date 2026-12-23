/* Take a Break (V, 2026-12-06 and 12-07): one sheet for a deload, a rest or an injury. A deload or rest is days on
   a two-week calendar, from a day for a length (1 Day, 1 Week, 2 Weeks, or a day tapped as its end), ending by itself; an
   injury is an area on a body, held until cleared or asked about after a week or two. What is on or planned is listed
   under it, each to end or clear. And the one ask on coming back from an injury: ease back in, or pick up where you left
   off. Each kind has its colour and icon (.k-deload, .k-rest, .k-inj), so the three read apart at a glance. */

import { LIMITS } from './records';
import { html, nothing } from 'lit-html';
import type { TemplateResult } from 'lit-html';
import { addDays, dayOfMonth, today, WEEK_DAYS, pctOf, shareWords, upFirst } from './util';
import { fmtDate, fmtWith } from './format';
import { daysFrom } from './routines';
import { JOINTS, MUSCLES, injLabel } from './library';
import { LIGHTER_SET_SHARE, LIGHT_SHARE } from './formulas';
import { spanDays } from './breaks';
import { spans, weekFrom, weekStart } from './live';
import { state } from './store';
import { closeX } from './sheetsmisc';
import { markup } from './view';
import { DELOAD_ICON, INJURY_ICON, NEXT_ICON, PREV_ICON, REST_ICON, TICK_ICON, UP_ICON } from './icons';
import type { BreakSheet } from './modals';

/** Each kind of break: its class (colour), icon, name and what it is, in a few words. */
export const BREAK_KINDS: readonly {
  k: BreakSheet['k'];
  cls: string;
  icon: string;
  name: string;
  what: () => string;
}[] = [
  {
    k: 'deload',
    cls: 'k-deload',
    icon: DELOAD_ICON,
    name: 'Deload',
    what: () => `${upFirst(shareWords(LIGHTER_SET_SHARE))} the sets, about ${pctOf(LIGHT_SHARE)}% of the weight`
  },
  { k: 'rest', cls: 'k-rest', icon: REST_ICON, name: 'Rest', what: () => 'No training' },
  { k: 'injury', cls: 'k-inj', icon: INJURY_ICON, name: 'Injury', what: () => 'Protect one area' }
];

/** A kind's entry in BREAK_KINDS. */
const breakKind = (k: BreakSheet['k']): (typeof BREAK_KINDS)[number] =>
  BREAK_KINDS.find(x => x.k === k) || BREAK_KINDS[0];

/** The weeks back the calendar shows, to mark a break after the fact, and ahead, to plan one. */
export const CAL_BACK_WEEKS = 4,
  CAL_AHEAD_WEEKS = 52;

/* The joints on the body, left and right (a tap on either picks the joint; the right's are for the pointer, so a screen
   reader hears each joint once). Placed by the stylesheet (.brk-j.j-shl and the rest) over the drawing's own points. */
const BODY: readonly (readonly [string, string, boolean])[] = [
  ['j_shoulder', 'shl', true],
  ['j_shoulder', 'shr', false],
  ['j_elbow', 'ell', true],
  ['j_elbow', 'elr', false],
  ['j_wrist', 'wrl', true],
  ['j_wrist', 'wrr', false],
  ['j_hip', 'hpl', true],
  ['j_hip', 'hpr', false],
  ['j_knee', 'knl', true],
  ['j_knee', 'knr', false]
];
const BODY_SVG =
  '<svg viewBox="0 0 156 220" aria-hidden="true" focusable="false"><circle cx="78" cy="20" r="13"/><path d="M78 33v9M52 52q26-8 52 0M52 52l8 66M104 52l-8 66M60 118q18 7 36 0M52 52 39 88 22 128M104 52l13 36 17 40M66 122l-5 44-1 46M90 122l5 44 1 46"/></svg>';
/** What a joint's flag holds, in a few words (library.ts exJoints decides which lifts). */
const JOINT_LIFTS: Readonly<Record<string, string>> = {
  j_shoulder: 'Presses, raises and pull-ups',
  j_elbow: 'Curls, extensions and rows',
  j_wrist: 'Curls, presses and push-ups',
  j_hip: 'Squats, hinges and hip thrusts',
  j_knee: 'Squats, lunges and leg presses'
};

/** The days of a span counted, and the span said as dates. */
const spanWords = (from: string, to: string): string =>
  from === to ? fmtDate(from) : `${fmtDate(from)} to ${fmtDate(to)}`;

/** The button's words: what saving does, with the span's days. */
function breakGoLabel(m: BreakSheet): string {
  if (m.k === 'injury') return `Flag ${injLabel(m.area)}`;
  const t = today();
  const verb = m.to < t ? 'Mark' : m.from > t ? 'Plan' : 'Start';
  return `${verb} ${spanDays(m)}-Day ${m.k === 'rest' ? 'Rest' : 'Deload'}`;
}

/** The Take a Break sheet (above). */
export function breakSheet(m: BreakSheet): TemplateResult {
  const K = breakKind(m.k);
  return html`<div class=${'sheet brk ' + K.cls} role="dialog" aria-modal="true" aria-labelledby="brkH">
<div class="sheet-h"><h3 id="brkH">Take a Break</h3>${closeX()}</div>
<div class="brk-tiles" role="radiogroup" aria-label="Kind of break">${BREAK_KINDS.map(
    x =>
      html`<button type="button" class=${'brk-tile ' + x.cls} role="radio" aria-checked=${String(x.k === m.k)} data-act="brkKind" data-k=${x.k}><span class="kic">${markup(x.icon)}</span><b>${x.name}</b><span class="s">${x.what()}</span></button>`
  )}</div>
${m.k === 'injury' ? injuryPart(m) : spanPart(m)}
<p class="brk-ok"><span class="kic">${markup(TICK_ICON)}</span>Doesn't count against your stats.</p>
<button type="button" class="btn primary fullw" data-act="brkGo">${breakGoLabel(m)}</button>
<button type="button" class="btn fullw u-mt6" data-act="mCancel">Cancel</button>
${onList()}</div>`;
}

/** A deload or rest: the calendar, the lengths and how to pick days. */
function spanPart(m: BreakSheet): TemplateResult {
  const t = today();
  const days = Array.from({ length: 2 * WEEK_DAYS }, (_, i) => addDays(m.wk, i));
  const last = days[days.length - 1] || m.wk;
  const n = spanDays(m);
  const min = addDays(weekStart(t), -WEEK_DAYS * CAL_BACK_WEEKS),
    max = addDays(weekStart(t), WEEK_DAYS * CAL_AHEAD_WEEKS);
  const month = (d: string): string => fmtWith('brkM', { month: 'long' }, d);
  const head =
    month(m.wk) === month(last)
      ? month(m.wk)
      : `${fmtWith('brkMs', { month: 'short' }, m.wk)} to ${fmtWith('brkMs', { month: 'short' }, last)}`;
  return html`<div class="brk-cal"><div class="brk-calh"><b>${head}</b><span><button type="button" class="ib" data-act="brkWk" data-n="-1" aria-label="Earlier weeks" ?disabled=${m.wk <= min}>${markup(PREV_ICON)}</button><button type="button" class="ib" data-act="brkWk" data-n="1" aria-label="Later weeks" ?disabled=${m.wk >= max}>${markup(NEXT_ICON)}</button></span></div>
<div class="brk-wk">${daysFrom(weekFrom()).map(d => html`<span class="brk-wl" aria-hidden="true">${d.charAt(0)}</span>`)}${days.map(
    d => {
      const on = d >= m.from && d <= m.to;
      const cls = [
        'brk-d',
        on ? 'in' : '',
        d === m.from ? 's' : '',
        d === m.to ? 'e' : '',
        d < t ? 'past' : '',
        d === t ? 'today' : ''
      ]
        .filter(Boolean)
        .join(' ');
      return html`<button type="button" class=${cls} data-act="brkDay" data-d=${d} aria-pressed=${String(on)} aria-label=${fmtWith('brkD', { weekday: 'short', month: 'short', day: 'numeric' }, d)}><span>${dayOfMonth(d)}</span></button>`;
    }
  )}</div></div>
<p class="brk-hint">${m.end ? 'Tap the last day.' : 'Tap a day to start, then the last day.'}</p>
<div class="brk-seg" role="group" aria-label="How long">${[1, WEEK_DAYS, 2 * WEEK_DAYS].map(
    x =>
      html`<button type="button" data-act="brkLen" data-n=${x} aria-pressed=${String(n === x)}>${x === 1 ? '1 Day' : x === WEEK_DAYS ? '1 Week' : '2 Weeks'}</button>`
  )}</div>
<p class="small muted u-m8-0-0" aria-live="polite">${spanWords(m.from, m.to)}${m.from < t && m.to >= t ? ', from before today' : ''}</p>`;
}

/** An injury: the joint on the body, or a muscle, and how long before Today asks. */
function injuryPart(m: BreakSheet): TemplateResult {
  const isJoint = JOINTS.some(([k]) => k === m.area);
  return html`<div class="brk-body"><div class="brk-fig">${markup(BODY_SVG)}${BODY.map(
    ([k, c, main]) =>
      html`<button type="button" class=${'brk-j j-' + c} data-act="brkArea" data-m=${k} aria-pressed=${String(m.area === k)} aria-label=${injLabel(k)} tabindex=${main ? nothing : '-1'} aria-hidden=${main ? nothing : 'true'}></button>`
  )}</div>
<div class="brk-who"><b>${injLabel(m.area)}</b><span>${isJoint ? `${JOINT_LIFTS[m.area] || 'Its lifts'} stay at last time's load.` : "Lifts that work it stay at last time's load."}</span></div>
<label class="field"><span class="small muted">A Muscle Instead</span><select data-bind="brkArea"><option value="" ?selected=${isJoint}>Pick a muscle</option>${MUSCLES.map(([k, l]) => html`<option value=${k} ?selected=${m.area === k}>${l}</option>`)}</select></label></div>
<div class="brk-seg inj" role="group" aria-label="How long">${([0, WEEK_DAYS, 2 * WEEK_DAYS] as const).map(
    x =>
      html`<button type="button" data-act="brkInjLen" data-n=${x} aria-pressed=${String(m.len === x)}>${x === 0 ? 'Until Cleared' : x === WEEK_DAYS ? '1 Week' : '2 Weeks'}</button>`
  )}</div>
<p class="small muted u-m8-0-0">${m.len ? `Asks how you are on ${fmtDate(addDays(today(), m.len))}.` : 'Held until you clear it.'}</p>
<label class="field u-mt8">Note (Optional)<input type="text" id="injNote" data-bind="brkNote" maxlength=${LIMITS.note} placeholder="e.g. left elbow, pressing only" .value=${m.note}></label>`;
}

/** What is on or planned, each with its End, Remove or Cleared; nothing when there is none. */
function onList(): TemplateResult | typeof nothing {
  const t = today();
  const sp = spans().filter(s => s.to >= t);
  // Those ended in the weeks the calendar reaches back, so one marked by mistake can still be taken off.
  const back = addDays(weekStart(t), -WEEK_DAYS * CAL_BACK_WEEKS);
  const ended = spans()
    .filter(s => s.to < t && s.to >= back)
    .reverse();
  const inj = state.injuries || [];
  if (!sp.length && !inj.length && !ended.length) return nothing;
  const row = (s: (typeof sp)[number], go: string, small: string): TemplateResult => {
    const K = breakKind(s.k);
    return html`<li class=${K.cls}><span class="kic">${markup(K.icon)}</span><span class="t"><b>${K.name}</b><small>${small}</small></span><button type="button" class="btn sm" data-act="brkEnd" data-go=${go === 'End' ? 'end' : 'remove'} data-k=${s.k} data-from=${s.from} data-to=${s.to}>${go}</button></li>`;
  };
  const onNow =
    sp.length || inj.length
      ? html`<p class="brk-lab">On and Planned</p><ul class="brk-rows">${sp.map(s => {
          const now = s.from <= t;
          const day = now ? ` · day ${spanDays({ from: s.from, to: t })} of ${spanDays(s)}` : '';
          return row(s, now ? 'End' : 'Remove', `${spanWords(s.from, s.to)}${day}`);
        })}${inj.map(
          x =>
            html`<li class="k-inj"><span class="kic">${markup(INJURY_ICON)}</span><span class="t"><b>${injLabel(x.m)}</b><small>${[x.date ? `Since ${fmtDate(x.date)}` : 'Flagged', x.note].filter(Boolean).join(' · ')}</small></span><button type="button" class="btn sm" data-act="injClear" data-id=${x.id}>Cleared</button></li>`
        )}</ul>`
      : nothing;
  const done = ended.length
    ? html`<p class="brk-lab">Ended</p><ul class="brk-rows">${ended.map(s => row(s, 'Remove', spanWords(s.from, s.to)))}</ul>`
    : nothing;
  return html`${onNow}${done}`;
}

/** Back from an injury: ease back in, or pick up where you left off (V, 2026-12-07). */
export function injBackSheet(m: { id: string }): TemplateResult {
  const x = (state.injuries || []).find(i => i.id === m.id);
  const name = x ? injLabel(x.m) : 'Injury';
  return html`<div class="sheet brk" role="dialog" aria-modal="true" aria-labelledby="ibH"><div class="sheet-h"><h3 id="ibH">${name} cleared.</h3>${closeX()}</div>
<p class="small muted u-m0">Next time, for lifts that load it:</p>
<div class="brk-pick"><button type="button" class="brk-pk k-deload" data-act="injBackGo" data-id=${m.id} data-how="ease"><span class="kic">${markup(DELOAD_ICON)}</span><span><b>Ease Back In</b><span class="s">${upFirst(shareWords(LIGHTER_SET_SHARE))} the sets, about ${pctOf(LIGHT_SHARE)}%, one session</span></span></button>
<button type="button" class="brk-pk k-volt" data-act="injBackGo" data-id=${m.id} data-how="pick"><span class="kic">${markup(UP_ICON)}</span><span><b>Pick Up Where I Left Off</b><span class="s">Same targets as before</span></span></button></div></div>`;
}
