/* One set of a workout, opened by its number: what kind of set it is, its partials, its two sides on a lift done one side
   at a time, and Remove Set. Drawn over the workout and kept as it is changed, so nothing in it waits for a Save. */

import { html, nothing } from 'lit-html';
import type { TemplateResult } from 'lit-html';
import type { DraftBlock, DraftSet, Sides } from './types';
import type { Field } from './view';
import type { Tap } from './workstate';
import { upFirst, shareWords } from './util';
import { LIMITS } from './records';
import { SET_COUNTS, isMain, sidesOf } from './setkinds';
import { cardOf, setName } from './session';
import { shownEx, greyR } from './live';
import { state } from './store';
import { act } from './act';
import { fieldValue, group, pickRow } from './view';
import { closeX } from './sheetsmisc';
import { closeModal, openModal, rerenderKeepScroll } from './page';
import { adjSync, doneChanged, setDone, stepAt } from './worksets';
import { removeSet } from './worktaps';

/** The set a field or a tap of the sheet is for, or null once it is gone. */
function setAt(t: Pick<Tap, 'dataset'>): { b: DraftBlock; bi: number; si: number; s: DraftSet } | null {
  const bi = Number(t.dataset.b),
    si = Number(t.dataset.s),
    b = state.draft?.ex[bi],
    s = b?.sets[si];
  return b && s ? { b, bi, si, s } : null;
}

type Kind = 'work' | 'warm' | 'drop';
const kindOf = (s: DraftSet): Kind => (s.warm ? 'warm' : s.drop ? 'drop' : 'work');
const KINDS: readonly (readonly [Kind, string, string])[] = [
  ['work', 'Working Set', 'Counts toward the target'],
  ['warm', 'Warm-Up', 'Kept, and counts toward nothing'],
  ['drop', 'Drop Set', `Lighter, straight after. Counts as ${shareWords(SET_COUNTS.drop.sets)} a set`]
];

/** The sheet of one set (above). */
export function setSheet(m: { b: number; s: number }): TemplateResult | null {
  const d = state.draft,
    b = d?.ex[m.b],
    s = b?.sets[m.s];
  if (!d || !b || !s) return null;
  const ex = shownEx(b),
    at = { b: String(m.b), s: String(m.s) },
    lr = sidesOf(s) ?? [s.r, s.r],
    gray = String(greyR(b, m.s) ?? '');
  const field = (k: string, name: string, v: number | string | null | undefined, ph: string): TemplateResult =>
    html`<label class="field">${name}<input type="text" inputmode="numeric" data-sf=${k} data-b=${at.b} data-s=${at.s} .value=${fieldValue(v == null ? '' : String(v))} placeholder=${ph}></label>`;
  return html`<div class="sheet" role="dialog" aria-modal="true" aria-labelledby="stH"><div class="sheet-h"><h3 id="stH">${upFirst(setName(cardOf(d.ex, b), b, m.s))}</h3>${closeX()}</div>
    ${group(KINDS.map(([k, name, sub]) => pickRow(name, kindOf(s) === k, 'setAs', { sub, data: { ...at, k } })))}
    ${ex.perSide ? html`<div class="grid2">${field('left', ex.timed ? 'Left, Seconds' : 'Left Reps', lr[0], gray)}${field('right', ex.timed ? 'Right, Seconds' : 'Right Reps', lr[1], gray)}</div><p class="small muted u-m0-0-8">Your weaker side sets the next target.</p>` : nothing}
    ${ex.timed ? nothing : html`<label class="field">Partials<input type="text" inputmode="numeric" data-sf="pt" data-b=${at.b} data-s=${at.s} .value=${fieldValue(s.pt ? String(s.pt) : '')} placeholder="0"></label><p class="small muted u-m0-0-8">Half reps after the full ones. Never in a target or a PR.</p>`}
    <button type="button" class="btn danger fullw u-mt8" data-act="setGo" data-b=${at.b} data-s=${at.s}>Remove Set</button></div>`;
}

const whole = (v: string): number | null => {
  const n = v.trim() === '' ? NaN : Number(v);
  return n >= 0 ? Math.min(Math.round(n), LIMITS.reps) : null;
};

/** A field of the sheet typed in (the input event), kept as it reads: whether it was one. */
export function setInput(t: Field): boolean {
  const k = t.dataset.sf;
  if (k !== 'pt' && k !== 'left' && k !== 'right') return false;
  const x = setAt(t);
  if (!x) return true;
  const n = whole(t.value),
    { s } = x;
  act(
    () => {
      if (k === 'pt') {
        if (n) s.pt = n;
        else delete s.pt;
        return;
      }
      // The other side as it shows: its own reps, else the set's, else the gray ones.
      const other = sidesOf(s)?.[k === 'left' ? 1 : 0] ?? s.r ?? greyR(x.b, x.si),
        o = other == null || other === '' ? n : Number(other);
      if (n == null || o == null) {
        delete s.lr;
        return;
      }
      const lr: Sides = k === 'left' ? [n, o] : [o, n];
      s.r = Math.min(n, o);
      if (n === o) delete s.lr;
      else s.lr = lr;
    },
    { inProgress: true, soon: true }
  );
  return true;
}
/** One left: a set done is read again, and one whose sides were typed is marked done where typed reps are: whether it was one. */
export function setChange(t: Field): boolean {
  const k = t.dataset.sf;
  if (k !== 'pt' && k !== 'left' && k !== 'right') return false;
  const x = setAt(t);
  if (x?.s.done) doneChanged(x.bi, x.si, 'r');
  else if (x && k !== 'pt' && t.value.trim() && (state.settings.autoDone || state.draft?.past))
    setDone(x.bi, x.si, true);
  rerenderKeepScroll();
  return true;
}

/** The sheet's taps, by data-act. */
export const SET_ACTS: Readonly<Record<string, (t: Tap) => void>> = {
  // From a set's number; or from a lift's menu, for the last set done of it, else the one to do next.
  setOpen(t) {
    const bi = Number(t.dataset.b),
      b = state.draft?.ex[bi];
    if (!b) return;
    const last = b.sets.reduce((k, x, i) => (x.done && isMain(x) ? i : k), -1),
      si = t.dataset.s != null ? Number(t.dataset.s) : last >= 0 ? last : Math.max(stepAt(b, bi), 0);
    openModal({ kind: 'set', b: bi, s: si });
  },
  setAs(t) {
    const x = setAt(t),
      k = t.dataset.k;
    if (!x) return;
    act(
      () => {
        x.s.warm = k === 'warm';
        x.s.drop = k === 'drop';
        adjSync(x.b);
      },
      { inProgress: true }
    );
    closeModal();
    rerenderKeepScroll();
  },
  setGo(t) {
    const x = setAt(t);
    if (!x) return;
    closeModal();
    removeSet(x.b, x.si);
  }
};
