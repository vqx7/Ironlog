/* The sheets of the plan: Change on Today's card (every
   other way to start), the routine templates (on a first run with Your
   training folded above them), a new routine, and the recap after Finish, which offers the routine the session's changes. Each
   is drawn by lit-html, and answered by actsstart.ts's and actsroutine.ts's actions by
   their data-act. */

import { html, nothing } from 'lit-html';
import { LIMITS } from './records';
import type { TemplateResult } from 'lit-html';
import {
  DAYS,
  TEMPLATES,
  dayLabel,
  dayParts,
  dayWorkout,
  nextTrainIdx,
  onWeekdays,
  routineFromTemplate
} from './routines';
import { activeRoutine, dayMinutes, prof, cycleState } from './live';
import { estMin, min5 } from './format';
import { count, WEEK_DAYS } from './util';
import { ui } from './store';
import { profFields } from './settings';
import { closeX } from './sheetsmisc';
import type { RecapSheet } from './modals';
import { rirOff } from './effort';

/** How far a routine's training days a week may be from Your training's and still fit (every other day counts as about 3.5). */
const FIT_DAYS = 0.5;

/* Minutes come from the same time model as Plan, so the list and the plan
   agree; a range, as an average read as a promise and Today then
   showed a longer first day. The days a week in Your training mark
   the routines that fit. */
/** The routine templates, a first run's (with Your training folded above them) or Plan's. */
export function templatesSheet(m: { from?: string | undefined; imported?: boolean | undefined }): TemplateResult {
  const pd = prof().days;
  return html`<div class="sheet" role="dialog" aria-modal="true"><div class="sheet-h"><h3>Pick a Routine</h3>${closeX()}</div>
    
    ${m.from === 'welcome' ? html`<div class="ob-prof" id="obProf"><button class="ob-prof-h" data-act="obProfTog" aria-expanded=${String(!!ui.obProf)}>Your Training <span class="muted">(Optional)</span></button>${ui.obProf ? html`<div class="stack">${profFields()}</div>` : ''}</div>` : ''}
    <p class="small muted u-m0-0-8">${m.imported ? 'Your workouts are in. The names in the file did not say which days they were, so pick the routine you follow, or the closest; your targets and the next workout come from it. Change anything later in Plan.' : 'Change anything later in Plan.'}</p>
    <div class="tpl-list">${TEMPLATES.filter(t => !t.hidden).map(t => {
      const r = routineFromTemplate(t.key);
      if (!r) return '';
      const tr = r.days.filter(d => !d.rest);
      const mins = tr.map(d => min5(dayMinutes(d)));
      const lo = Math.min(...mins),
        hi = Math.max(...mins);
      const min = lo === hi ? estMin(lo) : `${lo} to ${hi} min`;
      const fits = !!pd && Math.abs((tr.length * WEEK_DAYS) / r.days.length - pd) <= FIT_DAYS;
      return html`<button class="tpl" data-act="tplPick" data-k=${t.key}><span class="tpl-t">${t.name}${fits ? html` <span class="pill">Fits your days</span>` : ''}</span><span class="tpl-w">${t.who} · ${min}</span></button>`;
    })}</div></div>`;
}

/* The one question a ready-made routine asks: every one is made as a rotation, and a lifter who trains Monday,
   Tuesday, Thursday and Friday had each later week moved by one late workout. Both answers keep the same workouts. */
/** When the lifter trains: the same weekdays every week, set here, or no set days, the next workout whenever they go. */
export function whenTrainSheet(m: { k: string; on: readonly number[] }): TemplateResult {
  const r = routineFromTemplate(m.k);
  if (!r) return html``;
  const need = r.days.filter(d => !d.rest).length,
    ready = m.on.length === need;
  const plan = ready ? onWeekdays(r, m.on).days.flatMap((d, i) => (d.rest ? [] : [`${DAYS[i]}: ${d.name}`])) : [];
  return html`<div class="sheet" role="dialog" aria-modal="true"><div class="sheet-h"><h3>When Do You Train?</h3>${closeX()}</div>
    <div class="wd7" role="group" aria-label="Training days">${DAYS.map((d, i) => html`<button class=${m.on.includes(i) ? 'chip on' : 'chip'} data-act="whenDay" data-d=${String(i)} aria-pressed=${String(m.on.includes(i))}>${d}</button>`)}</div>
    <p class="small muted" id="whenPlan" role="status">${ready ? plan.join(', ') : `Pick ${need} days. ${m.on.length} picked.`}</p>
    <button class="btn primary fullw" data-act="whenSet" ?disabled=${!ready}>Train on These Days</button>
    <button class="btn fullw u-mt8" data-act="whenAny">No Set Days</button>
    <p class="small muted">With no set days, the next workout waits until you train. Change it later in Plan, under Schedule.</p></div>`;
}

/** A new routine: its name, three empty training days with rest days between. */
export function routineNewSheet(): TemplateResult {
  return html`<div class="sheet" role="dialog" aria-modal="true"><div class="sheet-h"><h3>New Routine</h3>${closeX()}</div>
    <label class="field">Name<input type="text" id="rNewName" maxlength=${LIMITS.name} placeholder="e.g. Upper focus, 6 days"></label>
    <p class="small muted">Three empty training days. Tap <b>Make Active</b> to use it.</p>
    <div class="row u-mt10"><button class="btn primary" data-act="rNewSave">Create</button><button class="btn" data-act="mCancel">Cancel</button></div></div>`;
}

/* The recap's one-time line on reps in reserve, in the direction the phone is set when the workout was finished: it can
   be turned on, or, on, it is optional and can be turned off. Switched, the line goes. */
/** The recap's line that reps in reserve can be switched, or nothing. */
function recapRir(m: RecapSheet): TemplateResult | string {
  if (!m.rirTip || (m.rirTip === 'off') !== rirOff()) return '';
  if (m.rirTip === 'blank')
    return html`<div class="hint" id="rirTip">You leave <b>Reps in Reserve</b> blank on nearly every set. Turn it off if you'd rather not rate them.</div><button class="btn fullw" data-act="rirSwitch" data-v="off">Turn Off</button>`;
  return m.rirTip === 'off'
    ? html`<div class="hint" id="rirTip">Want to log how many reps you had left in each set? Turn on <b>Reps in Reserve</b>.</div><button class="btn fullw" data-act="rirSwitch" data-v="on">Turn On</button>`
    : html`<div class="hint" id="rirTip">Logging how many reps you had left in each set is optional. Turn off <b>Reps in Reserve</b> if you'd rather not.</div><button class="btn fullw" data-act="rirSwitch" data-v="off">Turn Off</button>`;
}

/** The recap after Finish. */
export function recapSheet(m: RecapSheet): TemplateResult {
  const u = m.upd;
  const prs = m.prs || [];
  return html`<div class="sheet" role="dialog" aria-modal="true"><div class="sheet-h"><h3>${m.title}</h3>${closeX()}</div>${prs.length ? html`<div class="prblk" id="recapPR"><h4>${prs.length === 1 ? 'New PR' : `${prs.length} New PRs`}</h4><ul>${prs.map(p => html`<li><b>${p.name}</b>: ${p.what}${p.was ? html` <span class="was">(${p.was})</span>` : ''}</li>`)}</ul></div>` : ''}<ul class="recap">${m.lines.map(l => html`<li>${l}</li>`)}</ul>${m.note ? html`<p class="small muted">${m.note}</p>` : ''}
    ${recapRir(m)}
    ${u ? html`<div class="hint"><b>Update ${u.dayName} in your routine?</b><br>${u.text}. Next time this day starts with the change.</div><button class="btn fullw" data-act="applyUpd">Update ${u.dayName}</button>` : ''}
    <button class="btn primary fullw u-mt10" data-act="mClose">${u ? 'Not Now' : 'Done'}</button></div>`;
}

/** A week's days from Monday, for a weekly routine's today mark (Date counts from Sunday). */
const MONDAY_FIRST = 6;

/* Change, on either card: one sheet with every other way to start. A
   choice closes it and runs the start it names (altGo); another day of the
   plan shows that day's card (dayPick). */
/** The start options sheet: the plan's day, a lighter day, Short on time, a blank session, Pick for me, and the other days. */
export function startAltSheet(m: {
  di?: number | string | undefined;
  free?: boolean | undefined;
  part?: 2 | undefined;
}): TemplateResult {
  const R = activeRoutine();
  const di = Math.min(+(m.di || 0) || 0, R.days.length - 1);
  // The day's second workout when the card showed it.
  const d0 = R.days[di];
  const part: 1 | 2 = m.part === 2 && d0 && dayParts(d0).includes(2) ? 2 : 1;
  const day = d0 ? (R.schedule === 'weekly' ? dayWorkout(d0, part) : d0) : undefined;
  const playable = !!day && !day.rest && day.items.length > 0;
  const weekly = R.schedule === 'weekly';
  const wd = (new Date().getDay() + MONDAY_FIRST) % WEEK_DAYS;
  const cs = weekly ? null : cycleState(R);
  const mark = (i: number): string =>
    cs ? (i === cs.next ? ' · next' : i === cs.last ? ' · last done' : '') : i === wd ? ' · today' : '';
  const opt = (go: string, title: string, what: string, d?: { day: number; light?: boolean }): TemplateResult =>
    html`<button class="ob-opt" data-act="altGo" data-go=${go} data-day=${d ? String(d.day) : nothing} data-part=${d && part === 2 ? '2' : nothing} data-light=${d && d.light ? '1' : nothing}><b>${title}</b><span>${what}</span></button>`;
  const opts: TemplateResult[] = [];
  if (day && m.free && playable)
    opts.push(
      opt('startSession', `Plan: ${day.name}`, `${count(day.items.length, 'exercise')} from your plan`, { day: di })
    );
  if (!m.free && playable)
    opts.push(opt('startShort', 'Short on Time', 'Your minutes; the main work stays at full effort', { day: di }));
  if (!m.free && playable) opts.push(opt('eqOpen', 'Limited Equipment', 'Swaps what your gym lacks', { day: di }));
  opts.push(opt('pickToday', 'Pick for Me', 'The day that fits today best, and why'));
  if (!m.free) opts.push(opt('startFree', 'Blank Session', 'Add exercises as you go; your plan stays where it is'));
  /* Skip It (V, 2026-12-07): this workout let go. On a fixed-weekday routine it is not owed this week; on a cycle
     the next one is ready now. */
  if (!m.free && playable && day)
    opts.push(
      opt(
        'skipIt',
        'Skip It',
        weekly ? `${day.name} won't count as missed` : `On to ${(R.days[nextTrainIdx(R, di)] || { name: '' }).name}`,
        { day: di }
      )
    );
  opts.push(opt('cardioNew', 'Log Cardio', 'Cardio or mobility on its own'));
  // Each of a day's workouts on a fixed-weekday routine, its second as its own choice.
  const days = R.days.flatMap((d, i) =>
    (weekly && dayParts(d).length > 1 ? dayParts(d) : [1 as const]).map(p => {
      const w = weekly && dayParts(d).length > 1 ? dayWorkout(d, p) : d;
      const on = i === di && p === part && !m.free;
      return html`<button type="button" class=${'btn fullw pastday' + (on ? ' on' : '')} data-act="dayPick" data-i=${String(i)} data-part=${p === 2 ? '2' : nothing} aria-current=${String(on)}><span>${dayLabel(R, i)}: ${w.name}</span><small>${w.rest ? 'Rest Day' : `${w.items.length} exercises`}${p === 1 ? mark(i) : ''}</small></button>`;
    })
  );
  return html`<div class="sheet" role="dialog" aria-modal="true" aria-labelledby="saH"><div class="sheet-h"><h3 id="saH">Start Something Else</h3>${closeX()}</div>
  <div class="ob-opts">${opts}</div><p class="small muted u-m14-0-6">Another Day</p><div class="stack">${days}</div></div>`;
}
