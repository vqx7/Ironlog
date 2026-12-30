/* The sheets of the plan: a routine, what can be done with it and the ready-made ones; a new one, its workouts named
   first; when its workouts are; a day, what can be done with it, where it can go and what a new one starts from; and what
   the routine plans of each muscle. Each is answered by actsroutine.ts's actions by their data-act. */

import { html, nothing } from 'lit-html';
import type { TemplateResult } from 'lit-html';
import { live } from 'lit-html/directives/live.js';
import { hasWorkout } from './days';
import { curRoutineB } from './display';
import { readyRows } from './firstpage';
import { estMin, min5, WEEKDAYS } from './format';
import { dayMinutes, itemName, prof } from './live';
import { routineSaid } from './plan';
import { PROF_DAYS } from './profile';
import { LIMITS } from './records';
import {
  DAYS,
  MAX_DAYS,
  TEMPLATES,
  dayLabel,
  dayParts,
  onWeekdays,
  plannedPerWeek,
  pmNameOf,
  routineFromTemplate,
  weekLong
} from './routines';
import type { NewRoutine } from './routines';
import { closeX } from './sheetsmisc';
import { state } from './store';
import type { Day, Routine } from './types';
import { count, everyDays, WEEK_DAYS } from './util';
import { fieldValue, group, navRow, tap, tipButton } from './view';
import type { Part } from './view';
import { planEvidenceNote, planVolume, planVolumeTip, volumeRows } from './volume';

const sheet = (id: string, title: string, body: Part): TemplateResult =>
  html`<div class="sheet" role="dialog" aria-modal="true" aria-labelledby=${id}><div class="sheet-h"><h3 id=${id}>${title}</h3>${closeX()}</div>${body}</div>`;
/** A few choices side by side, the one in use on. */
const seg = (label: string, act: string, list: readonly (readonly [string, string])[], on: string): TemplateResult =>
  html`<div class="seg fill" role="group" aria-label=${label}>${list.map(([k, l]) => html`<button type="button" class=${k === on ? 'on' : nothing} aria-pressed=${String(k === on)} ${tap(act, { v: k })}>${l}</button>`)}</div>`;
/** A day's exercises by name, one after another. */
const lifts = (d: { items: readonly { exId: string; vr?: string | undefined }[] }): string =>
  d.items.length ? d.items.map(it => itemName(it)).join(', ') : 'No exercises yet';
/** A day's place in full: its weekday, or its number in a cycle. */
const dayFull = (R: Routine, i: number): string => (R.schedule === 'weekly' ? (WEEKDAYS[i] ?? '') : dayLabel(R, i));
/** The routine and its day with this id, wherever it is; null once it is gone. */
export function dayAt(id: string): { R: Routine; d: Day; i: number } | null {
  const R = curRoutineB(),
    i = R.days.findIndex(d => d.id === id),
    d = R.days[i];
  return d ? { R, d, i } : null;
}
/** When a routine's workouts are: on set weekdays, or one after another whatever the day. */
const WHEN = [
  ['weekly', 'Set Weekdays'],
  ['cycle', 'In Order, Any Day']
] as const;

/* ---------- ready-made ---------- */

/** "Choose a Routine": the ready-made ones for so many days a week, the lifter's own to build, and an import. */
export function templatesSheet(m: {
  from?: string | undefined;
  imported?: boolean | undefined;
  days?: number | undefined;
}): TemplateResult {
  const n = m.days ?? prof().days ?? 0;
  return sheet(
    'tplH',
    'Choose a Routine',
    html`${m.imported ? html`<p class="small muted u-m0-0-8">Your workouts are in, but they don't repeat enough to spot your routine. Pick the one you follow, or the closest.</p>` : nothing}<p class="gl">Days a Week</p><div class="chips u-mb10" role="group" aria-label="Days a week">${[0, ...PROF_DAYS].map(d => html`<button type="button" class=${d === n ? 'chip on' : 'chip'} data-act="tplDays" data-n=${String(d)} aria-pressed=${String(d === n)}>${d || 'Any'}</button>`)}</div>
${group(n ? readyRows(n) : readyRows())}${group([
      navRow('Build Your Own', 'rNew', { sub: 'Name your workouts, then add exercises' }),
      m.imported ? nothing : navRow('Import', 'impOpen', { sub: 'From another app or a spreadsheet' })
    ])}`
  );
}

/** The weekdays a routine's workouts are on, each a tap on or off. */
const weekdayChips = (on: readonly number[]): TemplateResult =>
  html`<div class="wd7" role="group" aria-label="Workout days">${DAYS.map((d, i) => html`<button type="button" class=${on.includes(i) ? 'chip on' : 'chip'} data-act="whenDay" data-d=${String(i)} aria-pressed=${String(on.includes(i))}>${d}</button>`)}</div>`;

/* Every ready-made routine is made as a rotation, and a lifter who trains Monday, Tuesday, Thursday and Friday had each
   later week moved by one late workout, so one that is a week long asks. Both answers keep the same workouts, which the
   sheet lists: a routine is picked for what is in it. */
/** A ready-made routine: when the lifter trains, the same weekdays every week or no set days, and what each of its workouts holds. */
export function whenTrainSheet(m: { k: string; on: readonly number[]; from?: string | undefined }): TemplateResult {
  const r = routineFromTemplate(m.k);
  if (!r) return html``;
  const work = r.days.filter(d => !d.rest),
    ready = m.on.length === work.length,
    week = weekLong(r),
    mins = work.map(d => min5(dayMinutes(d))),
    lo = Math.min(...mins),
    hi = Math.max(...mins),
    shown: NewRoutine = week && ready ? onWeekdays(r, m.on) : r;
  return sheet(
    'whenH',
    r.name,
    html`<p class="small muted u-m0-0-8">${week ? count(work.length, 'workout') + ' a week' : `${count(work.length, 'workout')} ${everyDays(r.days.length)}`} · ${lo === hi ? estMin(lo) : `${lo} to ${hi} min`} · ${TEMPLATES.find(t => t.key === m.k)?.who}</p>${
      week
        ? html`<p class="gl">When Do You Train?</p>${weekdayChips(m.on)}
<p class="small muted" role="status">${ready ? 'With no set days, the next workout waits until you train.' : `Pick ${work.length} days. ${m.on.length} picked.`}</p>
<button type="button" class="btn primary fullw" data-act="whenSet" ?disabled=${!ready}>Train on These Days</button>
<button type="button" class="btn fullw u-mt8" data-act="whenAny">No Set Days</button>`
        : html`<p class="small muted">The next workout waits until you train.</p><button type="button" class="btn primary fullw" data-act="whenAny">Use This Routine</button>`
    }
<div class="u-mt12" id="whenPlan">${group(
      shown.days.flatMap((d, i) =>
        d.rest
          ? []
          : [
              html`<div class="nav"><span class="a"><b>${week && ready ? `${DAYS[i]}: ` : ''}${d.name}</b><span>${lifts(d)}</span></span></div>`
            ]
      )
    )}</div>`
  );
}

/** "Build Your Own": the routine's name, when it is trained, and each workout's name; its exercises are added in Plan. */
export function routineNewSheet(m: {
  name: string;
  weekly: boolean;
  on: readonly number[];
  names: readonly string[];
}): TemplateResult {
  const on = [...m.on].sort((a, b) => a - b),
    n = m.names.length;
  return sheet(
    'rnH',
    'Build Your Own',
    html`<label class="field">Name<input type="text" data-nb="name" maxlength=${LIMITS.name} .value=${live(m.name)} placeholder="My Routine"></label>
<p class="gl">When Do You Train?</p>${seg('When do you train?', 'whenKind', WHEN, m.weekly ? 'weekly' : 'cycle')}
${m.weekly ? weekdayChips(on) : html`<div class="wd7" role="group" aria-label="Workouts a week">${Array.from({ length: WEEK_DAYS }, (_, i) => i + 1).map(k => html`<button type="button" class=${k === n ? 'chip on' : 'chip'} data-act="whenCount" data-n=${String(k)} aria-pressed=${String(k === n)}>${k}</button>`)}</div>`}
<p class="gl">Your Workouts</p>${m.names.map((v, k) => {
      const d = m.weekly ? (WEEKDAYS[on[k] ?? 0] ?? '') : `Workout ${k + 1}`;
      return html`<label class="field rnf"><span>${d}</span><input type="text" data-nb=${String(k)} maxlength=${LIMITS.name} .value=${live(v)} placeholder=${nameFor(k)}></label>`;
    })}${n ? nothing : html`<p class="small muted">Pick at least one day.</p>`}
<button type="button" class="btn primary fullw u-mt12" data-act="rNewSave" ?disabled=${!n}>Create</button><button type="button" class="btn fullw u-mt8" data-act="mCancel">Cancel</button>`
  );
}
/** The name a workout has until the lifter gives one: Workout A, B, C. */
export const nameFor = (k: number): string => `Workout ${String.fromCharCode('A'.charCodeAt(0) + k)}`;

/* ---------- a routine ---------- */

/** A routine of the lifter's: the one Plan shows, what can be done with it; another, the way to use it or see its days. */
export function routineSheet(m: { id: string }): TemplateResult | null {
  const r = state.routines.find(x => x.id === m.id);
  if (!r) return null;
  const used = r.id === state.activeRoutineId,
    inUse = state.routines.find(x => x.id === state.activeRoutineId),
    only = state.routines.length < 2,
    data = { id: r.id };
  const shown = r.id === curRoutineB().id;
  return sheet(
    'rtH',
    r.name,
    html`${
      used
        ? nothing
        : html`<p class="small muted u-m0-0-8">${routineSaid(r)}</p><button type="button" class="btn primary fullw" ${tap('rActive', data)}>Use This Routine</button><p class="small muted u-m8-0-0">${inUse ? `${inUse.name} moves to Other Routines. ` : ''}Your log and weights stay.</p>`
    }<div class="u-mt12">${group([
      used ? navRow('Change Routine', 'rTemplate', { sub: 'Your log and weights stay' }) : nothing,
      shown ? nothing : navRow('See the Days', 'rShow', { sub: 'And change them, before you use it', data }),
      shown
        ? navRow('Schedule', 'schedOpen', {
            sub: r.schedule === 'weekly' ? 'Set weekdays' : 'In order, any day'
          })
        : nothing,
      navRow('Rename', 'renameOpen', { data: { ...data, of: 'routine' } }),
      navRow('Duplicate', 'rDup', { sub: 'A copy to change', data })
    ])}</div><button type="button" class="btn danger fullw" ?disabled=${only} ${tap('rDel', data)}>Delete</button>${only ? html`<p class="small muted u-m8-0-0">It's your only routine.</p>` : nothing}`
  );
}
/** A name to change: a routine's, a day's, or that of a day's second workout. */
export function renameSheet(m: { of: 'routine' | 'day' | 'pm'; id: string }): TemplateResult | null {
  const r = m.of === 'routine' ? state.routines.find(x => x.id === m.id) : null,
    d = m.of === 'routine' ? null : dayAt(m.id)?.d;
  const was = r ? r.name : d ? (m.of === 'pm' ? (d.pmName ?? '') : d.name) : null;
  if (was == null) return null;
  return sheet(
    'rnmH',
    'Rename',
    html`<label class="field">Name<input type="text" id="rnmName" data-first maxlength=${LIMITS.name} value=${was} placeholder=${m.of === 'pm' && d ? pmNameOf({ name: d.name }) : ''}></label><button type="button" class="btn primary fullw u-mt12" data-act="renameSave">Save</button><button type="button" class="btn fullw u-mt8" data-act="mCancel">Cancel</button>`
  );
}

/** "Schedule": the workouts on set weekdays, each day's picked from a list, or in order, each a place up or down. */
export function schedSheet(): TemplateResult {
  const R = curRoutineB(),
    weekly = R.schedule === 'weekly',
    full = R.days.length >= MAX_DAYS;
  const tip = weekly
    ? "Each workout has its own weekday, and **Today** shows that day's."
    : `Your days run in order, whatever the date. Miss one and it's still next. For your streak, a week takes ${plannedPerWeek(R)} workouts here, the fewest in any 7 of these days. Up to ${MAX_DAYS} days.`;
  // A day set aside keeps its exercises, so it can be picked again.
  const can = R.days.filter(d => !d.rest || d.items.length);
  const rows = weekly
    ? R.days.map(
        (d, i) =>
          html`<label class="nav"><span class="a"><b>${DAYS[i]}</b></span><select data-bind="dayAt" data-i=${String(i)} aria-label=${WEEKDAYS[i] ?? ''}><option value="" .selected=${live(d.rest)}>Rest</option>${can.map(x => html`<option value=${x.id} .selected=${live(!d.rest && x.id === d.id)}>${x.name}</option>`)}</select></label>`
      )
    : R.days.map(
        (d, i) =>
          html`<div class="nav" data-did=${d.id}><span class="a"><b>${d.rest ? 'Rest' : d.name}</b><span>${dayLabel(R, i)}</span></span>${d.rest && R.days.length > 1 ? html`<button type="button" class="ib" aria-label=${`Remove ${dayLabel(R, i)}, a rest day`} data-act="dDel" data-id=${d.id}>✕</button>` : nothing}<button type="button" class="ib" aria-label=${`Move ${dayLabel(R, i)} earlier`} data-act="dMove" data-i=${String(i)} data-by="-1" ?disabled=${!i}>↑</button><button type="button" class="ib" aria-label=${`Move ${dayLabel(R, i)} later`} data-act="dMove" data-i=${String(i)} data-by="1" ?disabled=${i === R.days.length - 1}>↓</button></div>`
      );
  return sheet(
    'schH',
    'Schedule',
    html`${seg('Schedule', 'schedKind', WHEN, R.schedule)}${group(rows)}${weekly ? nothing : html`<div class="row u-mb10"><button type="button" class="btn sm" data-act="dAddRest" ?disabled=${full}>+ Rest Day</button><button type="button" class="btn sm" data-act="addDayOpen" ?disabled=${full}>+ Workout Day</button></div>`}<p class="small muted hastip" data-tip=${tip}>How This Works</p><button type="button" class="btn primary fullw" data-act="mClose">Done</button>`
  );
}

/* ---------- a day ---------- */

/** "Day Options": a workout day renamed, moved, copied, given a second workout, reordered, set aside or taken out. */
export function dayOptsSheet(m: { id: string }): TemplateResult | null {
  const at = dayAt(m.id);
  if (!at) return null;
  const { R, d, i } = at,
    data = { id: d.id },
    two = dayParts(d).includes(2),
    second = { day: i, part: 2 };
  return sheet(
    'doH',
    `${dayLabel(R, i)}: ${d.name}`,
    html`<label class="field">Name<input type="text" data-bind="dayName" data-id=${d.id} maxlength=${LIMITS.name} .value=${fieldValue(d.name)} autocomplete="off" enterkeyhint="done"></label>${group(
      [
        navRow('Move to Another Day', 'dayPlace', { data, off: R.days.length < 2 }),
        navRow('Copy to Another Day', 'dayPlace', { data: { ...data, copy: 1 }, off: !d.items.length }),
        navRow('Reorder Exercises', 'dayOrder', { sub: 'Or hold one and drag it', data, off: d.items.length < 2 })
      ]
    )}${
      R.schedule === 'weekly'
        ? group([
            navRow(two ? `Add to ${pmNameOf(d)}` : 'Add a Second Workout', 'pickDay', {
              sub: two ? 'The second workout of the day' : 'Like one in the morning and one at night',
              data: second
            }),
            two ? navRow(`Rename ${pmNameOf(d)}`, 'renameOpen', { data: { ...data, of: 'pm' } }) : nothing
          ])
        : nothing
    }<div class="mg"><button type="button" class="btn" data-act="dayRest" data-id=${d.id}>Make It a Rest Day</button><button type="button" class="btn danger" data-act="dDel" data-id=${d.id} ?disabled=${R.schedule === 'cycle' && R.days.length < 2}>Delete Day</button></div>`
  );
}
/** Where a day can go, moved or copied: every other day, with what becomes of the one there. */
export function dayPlaceSheet(m: { id: string; copy?: true | undefined }): TemplateResult | null {
  const at = dayAt(m.id);
  if (!at) return null;
  const { R, d, i } = at,
    weekly = R.schedule === 'weekly',
    copy = m.copy;
  const rows = R.days.flatMap((x, j) =>
    j === i || (copy && !x.rest)
      ? []
      : [
          navRow(dayFull(R, j), 'dayPlaced', {
            sub: x.rest
              ? copy && x.items.length
                ? `Takes the place of ${x.name}, set aside there`
                : 'Rest'
              : weekly
                ? `${x.name} goes to ${dayFull(R, i)}`
                : x.name,
            data: { i: j }
          })
        ]
  );
  if (copy && !weekly && R.days.length < MAX_DAYS)
    rows.push(navRow(`Day ${R.days.length + 1}`, 'dayPlaced', { sub: 'A new day, last', data: { i: R.days.length } }));
  return sheet(
    'dpH',
    `${copy ? 'Copy' : 'Move'} ${d.name}`,
    rows.length ? group(rows) : html`<p class="small muted">Every day has a workout. Make one a rest day first.</p>`
  );
}
/** A day's exercises in their order, each a place up or down. */
export function dayOrderSheet(m: { id: string }): TemplateResult | null {
  const at = dayAt(m.id);
  if (!at) return null;
  const { d, i } = at;
  return sheet(
    'orH',
    `Reorder ${d.name}`,
    html`${group(
      d.items.map((it, k) => {
        const name = itemName(it);
        return html`<div class="nav"><span class="a"><b>${name}</b></span><button type="button" class="ib" aria-label=${`Move ${name} up`} data-act="iMove" data-day=${String(i)} data-i=${String(k)} data-by="-1" ?disabled=${!k}>↑</button><button type="button" class="ib" aria-label=${`Move ${name} down`} data-act="iMove" data-day=${String(i)} data-i=${String(k)} data-by="1" ?disabled=${k === d.items.length - 1}>↓</button></div>`;
      })
    )}<button type="button" class="btn primary fullw" data-act="mClose">Done</button>`
  );
}
/** A rest day: the workout set aside there, if any, and the way to put one on it. */
export function restDaySheet(m: { id: string }): TemplateResult | null {
  const at = dayAt(m.id);
  if (!at) return null;
  const { R, d, i } = at,
    aside = d.items.length > 0;
  return sheet(
    'rdH',
    dayFull(R, i),
    html`<p class="small muted u-m0-0-8">Rest day.${aside ? ` ${d.name} is set aside here, with ${count(d.items.length, 'exercise')}.${R.schedule === 'weekly' ? ' Another workout would take its place.' : ''}` : ''}</p>${aside ? html`<button type="button" class="btn primary fullw u-mb10" data-act="dayTrain" data-id=${d.id}>Train ${d.name} Again</button>` : nothing}${
      R.schedule === 'weekly'
        ? html`<button type="button" class=${aside ? 'btn fullw' : 'btn primary fullw'} data-act="addDayOpen" data-i=${String(i)}>Add a Workout</button>`
        : html`${aside ? nothing : html`<button type="button" class="btn primary fullw" data-act="dayTrain" data-id=${d.id}>Add a Workout</button>`}<button type="button" class="btn fullw u-mt8" data-act="dDel" data-id=${d.id} ?disabled=${R.days.length < 2}>Remove This Rest Day</button>`
    }`
  );
}
/** "Add a Workout Day": the weekday it is on, its name, and what it starts from. */
export function addDaySheet(m: { at?: number | undefined }): TemplateResult {
  const R = curRoutineB(),
    weekly = R.schedule === 'weekly',
    free = R.days.flatMap((d, i) => (d.rest ? [i] : [])),
    at = m.at ?? free[0];
  const copies = state.routines.some(r => r.days.some(hasWorkout));
  if (weekly && at == null)
    return sheet(
      'adH',
      'Add a Workout Day',
      html`<p class="small muted">Every weekday has a workout. A day can hold a second one: it's in its Day Options.</p>`
    );
  return sheet(
    'adH',
    'Add a Workout Day',
    html`${weekly ? html`<label class="field u-mb10">Day<select id="adDay">${free.map(i => html`<option value=${String(i)} ?selected=${i === at}>${WEEKDAYS[i]}</option>`)}</select></label>` : nothing}<label class="field">Name<input type="text" id="adName" maxlength=${LIMITS.name} placeholder="Upper"></label>
<p class="gl">Start From</p>${group([
      navRow('Empty', 'addDayGo', { sub: 'Add exercises yourself', data: { v: 'empty' } }),
      navRow('A Ready-Made Day', 'addDayGo', { sub: 'Push, pull, legs, upper, lower, and more', data: { v: 'ready' } }),
      copies ? navRow('A Copy of Another Day', 'addDayGo', { data: { v: 'copy' } }) : nothing
    ])}<button type="button" class="btn fullw" data-act="mCancel">Cancel</button>`
  );
}
/** The days a new one can start from: the ready-made routines', or the lifter's own. */
export function dayFromSheet(m: { v: 'ready' | 'copy' }): TemplateResult {
  const from: readonly {
    id: string;
    name: string;
    days: readonly { name: string; rest?: boolean; items: readonly { exId: string; sets: number }[] }[];
  }[] =
    m.v === 'ready'
      ? TEMPLATES.filter(t => !t.hidden).map(t => ({ id: t.key, name: t.name, days: t.days }))
      : state.routines;
  return sheet(
    'dfH',
    m.v === 'ready' ? 'A Ready-Made Day' : 'A Copy of Another Day',
    from.map(r => {
      const rows = r.days.flatMap((d, i) =>
        d.rest || !d.items.length ? [] : [navRow(d.name, 'dayFromGo', { sub: lifts(d), data: { r: r.id, i } })]
      );
      return rows.length ? group(rows, r.name) : nothing;
    })
  );
}

/* ---------- the sets it plans ---------- */

/** "Weekly Sets": what the routine shown plans of each muscle against its target, and the way to what was done. */
export function planSetsSheet(): TemplateResult {
  const R = curRoutineB(),
    v = planVolume(R);
  return sheet(
    'pvH',
    'Weekly Sets',
    html`<p class="small muted u-m0-0-8">What ${R.name} plans. ${tipButton(planVolumeTip(R), 'About weekly sets')}</p>${volumeRows(v.sets, { targets: v.targets })}${planEvidenceNote(v.sets)}<div class="row u-mt12"><button type="button" class="btn sm" data-act="goDash" data-sec="volume">What You Did</button><button type="button" class="btn sm" data-act="bandsGo">Change Targets</button></div>`
  );
}
