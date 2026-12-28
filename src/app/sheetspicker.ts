/* The sheets that choose: Pick for Me before a workout
   and inside one, Limited Equipment and Short on Time. Drawn by lit-html, and
   answered by actspick.ts's and actsstart.ts's actions by their data-act. */

import { html, nothing } from 'lit-html';
import type { TemplateResult } from 'lit-html';
import { EQUIP } from './library';
import { activeRoutine, eqPlan, exName, itemName, exReasons, pace, rankExercises } from './live';
import { dayWorkout } from './routines';
import { estMin, min5, repSpan } from './format';
import { setSecs, setupSecs } from './formulas';
import { MINUTE_S, count } from './util';
import { remainMin, shortPlan } from './worksets';
import { state } from './store';
import { closeX } from './sheetsmisc';
import { eqNowPlan } from './workmenu';

/** The minutes Short on time offers. */
export const SHORT_CHOICES = [15, 20, 30, 45, 60, 75] as const;

/* ---------- Pick for me, inside a session ---------- */

/** Pick for me inside a session: the exercises to add next, each with its sets, minutes and why; null once the session is gone. */
export function pickExSheet(): TemplateResult | null {
  const d = state.draft;
  if (!d) return null;
  const picks = rankExercises(d);
  const allMet = picks.length && picks.every(x => x.def <= 0);
  return html`<div class="sheet" role="dialog" aria-modal="true"><div class="sheet-h"><h3>Pick for Me</h3>${closeX()}</div>
    <p class="small muted hastip u-m0" data-tip="From this workout so far, your last 7 days against your targets, recovery, injuries, and your trends">What to add next.</p>
    ${allMet ? html`<p class="callout green u-m8-0-0">Every muscle is at target for the last 7 days.</p>` : ''}
    ${
      picks.length
        ? picks.map((x, k) => {
            const p = x.plan;
            const ex = x.e;
            const mins = Math.round(
              ((p.sets * (setSecs(ex, p) + (+p.rest || 0)) + setupSecs(ex, 2)) * pace()) / MINUTE_S
            );
            return html`<div class=${'pcard' + (k === 0 ? ' best' : '')}><div class="row spread u-fwrnw_aistart"><span class="u-minw0"><b>${ex.name}</b><br><span class="small muted">${p.sets} × ${repSpan(p.repMin, p.repMax, '-')}${ex.timed ? 's' : ''}${ex.perSide ? ' per side' : ''} · ${estMin(mins)}</span></span>${k === 0 ? html`<span class="tag green">Best Fit</span>` : ''}</div>
      <ul>${exReasons(x).map(r => html`<li>${r}</li>`)}</ul>
      <div class="row u-mt8"><button class=${'btn sm ' + (k === 0 ? 'primary' : '')} data-act="pickExAdd" data-ex=${ex.id} data-sets=${String(p.sets)} data-full=${String(x.full)}>Add to Workout</button></div></div>`;
          })
        : html`<p class="small">Nothing in your library fits: every exercise is already in this workout or loads an injury.</p>`
    }
    <div class="row u-mt10"><button class="btn sm" data-act="pickSession">Browse All Exercises</button></div></div>`;
}

/* ---------- Limited equipment ---------- */

/* A fixed-height sheet with the chips at the top: the sheet grew
   upward as swaps were listed, so the chips moved under the finger and the
   next tap landed on the wrong one. */
/** Limited equipment for a day: or the lifts of the workout open not begun: the equipment on, each exercise's swap, and what does it; null when the day or the workout is gone. */
export function eqSheet(m: {
  day: number;
  equip: readonly string[];
  part?: 2 | undefined;
  now?: true;
}): TemplateResult | null {
  const R = activeRoutine();
  const day0 = m.now ? null : R.days[m.day],
    d = m.now ? state.draft : null;
  if (!day0 && !d) return null;
  const day = day0 && (R.schedule === 'weekly' ? dayWorkout(day0, m.part === 2 ? 2 : 1) : day0);
  const eq = new Set(m.equip);
  const pl = day ? eqPlan(day, eq) : d ? eqNowPlan(d, m.equip) : [];
  const sw = pl.filter(x => x.from);
  return html`<div class="sheet fixed" role="dialog" aria-modal="true"><div class="sheet-h"><h3>Limited Equipment</h3>${closeX()}</div>
    <p class="small muted u-m0-0-8">Turn off what this gym lacks. Those exercises are swapped for the closest match.</p>
    <div class="chips">${EQUIP.map(([k, l]) => html`<button class=${'chip ' + (eq.has(k) ? 'on' : '')} data-act="eqToggle" data-k=${k} aria-pressed=${String(eq.has(k))}>${l}</button>`)}</div>
    <div class="sheet-scroll">${sw.length ? html`<ul class="eqsw">${sw.map(x => html`<li>${itemName(x.it)} → ${x.to ? html`<b>${exName(x.to)}</b>${x.hard ? html`<br><span class="small u-cyellow">Much harder: 3 to 6 reps, stopping 2 short. A band helps.</span>` : ''}` : html`<span class="muted">no match with this equipment, left out</span>`}</li>`)}</ul>` : html`<p class="small u-m10-0-0">Everything in this workout fits the equipment on.</p>`}
    <div class="row u-mt12">${
      day
        ? html`<button class="btn primary" data-act="eqStart" ?disabled=${!pl.some(x => x.to)}>Start ${day.name}</button>`
        : html`<button class="btn primary" data-act="eqUse">${sw.length ? `Change ${count(sw.length, 'Exercise')}` : 'Done'}</button>`
    }<button class="btn" data-act="mCancel">Cancel</button></div>
    <p class="small muted u-m8-0-0">Swaps are for this workout only.</p></div></div>`;
}

/* ---------- Short on time ---------- */

/* What is left over after a trim is only rows the lifter typed into: its last pass takes the blank rows of exercises
   already started too (trimPlanIn), so a session still over, or with nothing to take, is over because of those rows
   (not "everything fitted", naming started exercises as the reason). */
/** Short on time: the minutes there are, what the trim changes, and the minutes after; null once the session is gone. */
export function shortSheet(m: { mins?: number | null | undefined }): TemplateResult | null {
  const d = state.draft;
  if (!d) return null;
  const left = remainMin(d);
  const pl = m.mins ? shortPlan(d, m.mins) : null;
  const body = !left
    ? html`<p class="small">Nothing is left to trim: every planned set is done.</p>`
    : !pl
      ? ''
      : pl.changes.length
        ? html`<ul class="short-list">${pl.changes.map(c => html`<li>${c}</li>`)}</ul><p class="small muted u-m6-0-0">${estMin(min5(pl.est))} after the change.${pl.over ? ' Still over: typed sets are kept.' : ''} Done sets are never touched.</p>`
        : pl.over
          ? html`<p class="small">Nothing can come off: every set left has something typed in it, and only untouched sets are taken. ${estMin(min5(pl.est))} left.</p>`
          : html`<p class="small">Everything left fits in ${m.mins} minutes as planned.</p>`;
  const trims = !!pl && pl.changes.length > 0;
  return html`<div class="sheet" role="dialog" aria-modal="true"><div class="sheet-h"><h3>Short on Time</h3>${closeX()}</div>
    ${
      left
        ? html`<p class="small muted u-m0-0-8">How long do you have? Planned: ${estMin(min5(left))}.</p>
    <div class="mg three">${SHORT_CHOICES.map(v => html`<button class=${'btn' + (m.mins === v ? ' on' : '')} data-act="shortPick" data-v=${String(v)} aria-pressed=${String(m.mins === v)}>${v} min</button>`)}</div>`
        : ''
    }
    ${body}
    ${trims ? html`<div class="row u-mt12"><button class="btn primary" data-act="shortApply">Trim the Workout</button><button class="btn" data-act="mCancel">Cancel</button></div>` : nothing}
    <p class="small muted hastip u-m8-0-0" data-tip="Kept longest: priority muscles, muscles in Where to Focus, exercises already started, and at least one exercise per muscle. The rest lose sets down to 2, then drop out, later exercises first. Trimmed work does not count against trends. **Undo** is in the message after.">What Gets Cut First</p></div>`;
}
