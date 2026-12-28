/* The sheets of the plan: Change on Today's card (every
   other way to start), the routine templates (on a first run with Your
   training folded above them) and a new routine. Each
   is drawn by lit-html, and answered by actsstart.ts's and actsroutine.ts's actions by
   their data-act. */

import { html } from 'lit-html';
import { LIMITS } from './records';
import type { TemplateResult } from 'lit-html';
import { DAYS, TEMPLATES, onWeekdays, routineFromTemplate } from './routines';
import { dayMinutes, prof } from './live';
import { estMin, min5 } from './format';
import { WEEK_DAYS } from './util';
import { ui } from './store';
import { profFields } from './settings';
import { closeX } from './sheetsmisc';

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
