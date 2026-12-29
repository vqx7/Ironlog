/* The "Workout" menu: what a workout needs now and then, kept off the screen used on every set (V, 2026-12-02). First what
   changes today's lifts and sets, then the workout itself. A past workout or an edit shows its date and minutes on the
   screen, since they are what it records, and has nothing here that only a workout in progress can use. */

import { html, nothing } from 'lit-html';
import type { TemplateResult } from 'lit-html';
import type { Settings } from './types';
import type { Draft, Tap } from './workstate';
import { CHK_Q, chkWord } from './coach';
import { bodyU, eqPlan, exName, fmtBody, itemName } from './live';
import { RIRTIP_KEY, prefSet } from './storage';
import { state, ui } from './store';
import { act } from './act';
import { cardsOf } from './session';
import { leftMin, rowBlank } from './worksets';
import { choiceRow, group, navRow, switchRow } from './view';
import { closeX } from './sheetsmisc';
import { openModal, rerenderKeepScroll } from './page';
import { stopTimer } from './timer';
import { sameAsLast } from './worktaps';
import { dateField } from './workout';

/* ---------- the menu ---------- */

/** The check-in's answers in words ("sleep good, energy low"), or empty when none is given. */
function chkSaid(chk: Draft['chk']): string {
  const c = chk || {};
  return CHK_Q.filter(([k]) => c[k])
    .map(([k, l, n]) => `${l.toLowerCase()} ${chkWord(n[(c[k] || 1) - 1] || '')}`)
    .join(', ');
}
/** When the rest timer starts, as the menu offers it. */
const TIMER_CHOICES: readonly (readonly [Settings['timerMode'], string])[] = [
  ['auto', 'Auto'],
  ['manual', 'Manual'],
  ['off', 'Off']
];

/** The "Workout" menu of the workout open. */
export function wkmenuSheet(): TemplateResult | null {
  const d = state.draft;
  if (!d) return null;
  const S = state.settings,
    live = !d.past && !d.editingId,
    bw = state.bodyweights.find(x => x.date === d.date && !x.demo);
  const row = (
    op: string,
    name: string,
    sub?: string,
    value?: string,
    data: Record<string, string> = {}
  ): TemplateResult => navRow(name, 'bMenuDo', { sub, value, data: { op, ...data } });
  const change = [
    leftMin(d) > 0 && live ? row('shortOpen', 'Short on Time', 'The main lifts stay') : nothing,
    live && d.ex.some(b => b.sets.every(rowBlank))
      ? row('eqNow', 'Limited Equipment', 'Swaps what your gym lacks')
      : nothing,
    live
      ? row(
          'chkOpen',
          'How Do You Feel?',
          chkSaid(d.chk) || 'Sleep, soreness, and energy, then a lighter day if you want one'
        )
      : nothing,
    d.ex.some(b => b.prevL?.length && !b.same && b.sets.some(s => !s.done && !s.warm))
      ? row('wkSame', 'Same as Last Time', "Fills every set left with last time's")
      : nothing
  ];
  return html`<div class="sheet" role="dialog" aria-modal="true" aria-labelledby="wkmH"><div class="sheet-h"><h3 id="wkmH">Workout</h3>${closeX()}</div>
    ${change.some(x => x !== nothing) ? group(change, d.editingId ? 'Change This Workout' : 'Change Today') : nothing}
    ${group(
      [
        live ? html`<label class="nav"><span class="a"><b>Date</b></span>${dateField(d)}</label>` : nothing,
        row('bwOpen', 'Bodyweight', undefined, bw ? `${fmtBody(bw.kg)} ${bodyU()}` : 'Not Logged', {
          date: d.date,
          tip: 'Log a weigh-in without leaving the workout'
        }),
        switchRow('Reps in Reserve', S.rirMode !== 'off', 'wkRir', { sub: 'Rate the reps each set had left' }),
        live ? choiceRow('Rest Timer', 'wkTimer', TIMER_CHOICES, S.timerMode) : nothing
      ],
      'This Workout'
    )}
    <div class="mg"><button type="button" class="btn" data-act="bMenuDo" data-op="wkAway" data-tip="Everything is saved as you go. Today shows the workout to resume.">Save for Later</button><button type="button" class="btn danger" data-act="bMenuDo" data-op="discard">${d.editingId ? 'Cancel Edit' : 'Discard'}</button></div></div>`;
}

/* ---------- how do you feel? ---------- */

/** "How Do You Feel?": three questions, each one tap, any of them left out. What it offers after low answers is on the workout (readyCard, workout.ts). */
export function checkinSheet(): TemplateResult | null {
  const d = state.draft;
  if (!d) return null;
  const c = d.chk || {};
  return html`<div class="sheet" role="dialog" aria-modal="true" aria-labelledby="chkH"><div class="sheet-h"><h3 id="chkH">How Do You Feel?</h3>${closeX()}</div>
    ${CHK_Q.map(([k, l, names]) =>
      choiceRow(
        l,
        'chk',
        names.map((n, i) => [String(i + 1), n] as const),
        String(c[k] ?? ''),
        { k }
      )
    )}<button type="button" class="btn primary fullw u-mt12" data-act="mClose">Done</button></div>`;
}

/* ---------- limited equipment, mid-workout ---------- */

/** The lifts of a workout not begun, each as the plan item it stands for, and those begun, which stay. */
export function eqNowPlan(d: Draft, equip: readonly string[]): ReturnType<typeof eqPlan> {
  const cards = cardsOf(d.ex),
    begun = new Set(cards.filter(c => c.some(b => !b.sets.every(rowBlank))).map(c => c[0].exId));
  const items = cards.map(([b]) => ({ ...b.plan, uid: b.bid || b.exId, exId: b.exId, ...(b.vr ? { vr: b.vr } : {}) }));
  return eqPlan({ items }, new Set(equip), begun);
}
/** What a swap for limited equipment reads as: the lift, and the one in its place or that it is left out. */
export const eqSaid = (x: ReturnType<typeof eqPlan>[number]): string =>
  `${itemName(x.it)} → ${x.to ? exName(x.to) : 'left out'}`;

/* ---------- its taps ---------- */

/** The "Workout" menu's taps, by data-act. */
export const WKMENU_ACTS: Readonly<Record<string, (t: Tap) => void>> = {
  // From its button beside the workout's name.
  wkMenu() {
    if (state.draft) openModal({ kind: 'wkmenu' });
  },
  chkOpen() {
    if (state.draft) openModal({ kind: 'checkin' });
  },
  // An answer, or the one given taken back.
  chk(t) {
    const d = state.draft,
      k = t.dataset.k || '',
      v = Number(t.dataset.v);
    if (!d) return;
    const c: Record<string, number> = { ...(d.chk || {}) };
    if (c[k] === v) delete c[k];
    else c[k] = v;
    act(
      () => {
        d.chk = Object.keys(c).length ? c : undefined;
      },
      { inProgress: true }
    );
    rerenderKeepScroll();
  },
  wkSame() {
    if (state.draft) sameAsLast(state.draft.ex);
  },
  /* Turned off and on again it is as it was: the choice between rating and correcting by check sets is Settings', kept
     for this visit. */
  wkRir() {
    const S = state.settings,
      on = S.rirMode === 'off';
    // Switched either way is the lifter's choice made: the recap doesn't offer it after this.
    prefSet(RIRTIP_KEY, '1');
    if (!on) ui.rirWas = S.rirMode;
    act(
      () => {
        S.rirMode = on ? (ui.rirWas ?? 'on') : 'off';
      },
      { core: true }
    );
    rerenderKeepScroll();
  },
  wkTimer(t) {
    const v = TIMER_CHOICES.find(([k]) => k === t.dataset.v)?.[0];
    if (!v) return;
    act(
      () => {
        state.settings.timerMode = v;
      },
      { core: true }
    );
    if (v === 'off') stopTimer();
    rerenderKeepScroll();
  }
};
