/* A set's partials, and its two sides on a lift done one side at a time. Each is typed in a field of its own under the
   set, opened by a button over the keypad while the set's reps are typed, or from the lift's menu, and taken out by its ✕.
   Nothing of either shows before; after, the set has one line under it (extrasSaid). The set's own reps box always holds
   what counts, its full reps and its weaker side. A set is marked done once the lifter leaves it, as typed reps are. */

import { html, nothing, render as draw } from 'lit-html';
import type { TemplateResult } from 'lit-html';
import type { DraftBlock, DraftSet, Sides } from './types';
import type { ExerciseLike } from './model';
import type { Field } from './view';
import type { Tap } from './workstate';
import { LIMITS } from './records';
import { hasReps, isMain, sidesOf } from './setkinds';
import { greyR, shownEx } from './live';
import { state } from './store';
import { act } from './act';
import { frameFit } from './frame';
import { drawing, fieldValue } from './view';
import { W, blkIdx, blkRef, redraw, touched } from './workstate';
import { acceptGrey, doneChanged, setDone, stepAt } from './worksets';

/** The reps box of a set, and the fields under it. */
const REPS = '.sg input[data-f="r"]',
  EXTRA = '.xs input[data-xf]';
/** The set's fields go this many milliseconds after a touch elsewhere, so that nothing moves under it before it lands. */
const TAP_MS = 300;

interface At {
  b: DraftBlock;
  s: DraftSet;
  bi: number;
  si: number;
}
/** The set an element is for, by its data-b and data-s, or null once it is gone. */
function setAt(t: Pick<Tap, 'dataset'>): At | null {
  const bi = Number(t.dataset.b),
    si = Number(t.dataset.s),
    b = state.draft?.ex[bi],
    s = b?.sets[si];
  return b && s ? { b, bi, si, s } : null;
}

/** Whether a set's partials or sides are being typed under it. */
export const extraIs = (bi: number, si: number): boolean => !!W.extra && W.extra.s === si && blkIdx(W.extra.b) === bi;

/** The fields open under a set. */
export function extraRows(b: DraftBlock, bi: number, si: number, ex: ExerciseLike): TemplateResult {
  const s = b.sets[si],
    lr = sidesOf(s) ?? [s.r, s.r],
    gray = String(greyR(b, si) ?? '');
  const field = (k: string, name: string, v: number | string | null | undefined, ph: string): TemplateResult =>
    html`<label>${name}<input type="text" inputmode="numeric" enterkeyhint="done" data-xf=${k} data-b=${bi} data-s=${si} .value=${fieldValue(v == null ? '' : String(v))} placeholder=${ph}></label>`;
  const row = (k: 'lr' | 'pt', name: string, fields: TemplateResult): TemplateResult =>
    html`<div class="xs">${fields}<button type="button" class="ib" data-act="xOff" data-k=${k} data-b=${bi} data-s=${si} aria-label=${`Remove ${name}`}>✕</button></div>`;
  return html`${W.extra?.lr ? row('lr', 'left and right', html`${field('left', 'Left', lr[0], gray)}${field('right', ex.timed ? 'Right, sec' : 'Right', lr[1], gray)}`) : nothing}${W.extra?.pt ? row('pt', 'partials', field('pt', 'Partials', s.pt || '', '0')) : nothing}`;
}

const whole = (v: string): number | null => {
  const n = v.trim() === '' ? NaN : Number(v);
  return n >= 0 ? Math.min(Math.round(n), LIMITS.reps) : null;
};

/** One of the fields typed in, kept as it reads: whether it was one. */
export function extraInput(t: Field): boolean {
  const k = t.dataset.xf;
  if (!k) return false;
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
/** One of them left with another number: a set done already is read again. Whether it was one. */
export function extraChange(t: Field): boolean {
  if (!t.dataset.xf) return false;
  const x = setAt(t);
  if (x?.s.done && !drawing()) doneChanged(x.bi, x.si, 'r');
  redraw();
  return true;
}

/* ---------- opening, leaving ---------- */

/** Opens a set's partials or sides and goes to the field. */
function openExtra(x: At, k: 'pt' | 'lr'): void {
  const was = extraIs(x.bi, x.si) ? W.extra : null;
  W.extra = { b: blkRef(x.bi), s: x.si, pt: k === 'pt' || !!was?.pt, lr: k === 'lr' || !!was?.lr };
  redraw();
  const f = document.querySelector<HTMLInputElement>(
    `.xs input[data-xf="${k === 'pt' ? 'pt' : 'left'}"][data-b="${x.bi}"][data-s="${x.si}"]`
  );
  f?.scrollIntoView({ block: 'nearest' });
  f?.focus();
  f?.select();
}
/** The set whose fields are open is left: marked done where typed reps are, and its fields gone, after a touch elsewhere has landed. */
function leaveExtra(x: At, wait: number): void {
  const { b, s, bi, si } = x,
    set = state.settings.autoDone || !!state.draft?.past,
    typed = !!s.pt || !!sidesOf(s);
  if (!s.done && set && hasReps(s)) {
    W.lastAuto = { b: blkRef(bi), s: si, t: Date.now() };
    setDone(bi, si, true);
  } else if (!s.done && typed) acceptGrey(bi, si);
  const at = W.extra;
  setTimeout(() => {
    if (W.extra !== at || blkIdx(at?.b) !== state.draft?.ex.indexOf(b)) return;
    W.extra = null;
    redraw();
  }, wait);
}
/** A field of the workout left (focusout): whether it was of the set whose partials or sides are open, which is left once focus goes to none of its fields. */
export function extraBlur(t: HTMLElement, to: EventTarget | null): boolean {
  const x = setAt(t);
  if (!x || !extraIs(x.bi, x.si)) return false;
  if (drawing()) return true;
  const el = to instanceof HTMLElement ? to : touched(t),
    same = el instanceof HTMLElement && el.dataset.b === t.dataset.b && el.dataset.s === t.dataset.s;
  if (el?.closest('#kbar,.xs') || (same && el.matches('input'))) return true;
  setTimeout(() => {
    if (document.visibilityState === 'visible' && document.hasFocus()) leaveExtra(x, el ? TAP_MS : 0);
  }, 0);
  return true;
}

/* ---------- over the keypad ---------- */

/* Shown while the reps of a working or drop set, or a field under it, are typed, between the page and the keypad: the
   page is fitted above it (frame.ts). With a keyboard attached there is no keypad and no bar; the lift's menu has both. */
/** Draws the bar over the keypad for the field that has focus, or takes it away. */
export function keyBar(): void {
  const box = document.getElementById('kbar'),
    f = document.activeElement;
  if (!box) return;
  const x = f instanceof HTMLElement && f.matches(`${REPS},${EXTRA}`) ? setAt(f) : null,
    ex = x && shownEx(x.b),
    has = x && extraIs(x.bi, x.si) ? W.extra : null;
  const btn = (k: 'pt' | 'lr', name: string): TemplateResult =>
    html`<button type="button" class="btn sm" data-act="xOpen" data-k=${k} data-b=${String(x?.bi)} data-s=${String(x?.si)}>${name}</button>`;
  const show =
    !x || !ex || x.s.warm
      ? []
      : [
          ...(ex.perSide && !has?.lr ? [btn('lr', 'Left and Right')] : []),
          ...(!ex.timed && !has?.pt ? [btn('pt', '+ Partials')] : [])
        ];
  const was = box.hidden;
  box.hidden = !show.length;
  draw(show, box);
  if (was !== box.hidden) frameFit();
}
/** Starts the bar's watch, once, at start: a tap on it leaves the focus, and the keypad, where they are. */
export function extrasStart(): void {
  document.addEventListener('focusin', keyBar);
  document.addEventListener('focusout', () => setTimeout(keyBar, 0));
  document.getElementById('kbar')?.addEventListener('mousedown', e => e.preventDefault());
}

/** Its taps, by data-act. */
export const EXTRA_ACTS: Readonly<Record<string, (t: Tap) => void>> = {
  // Over the keypad, for the set typed in; from a lift's menu, for its last set done, else the one to do next.
  xOpen(t) {
    const bi = Number(t.dataset.b),
      b = state.draft?.ex[bi];
    if (!b) return;
    const last = b.sets.reduce((k, x, i) => (x.done && isMain(x) ? i : k), -1),
      si = t.dataset.s != null ? Number(t.dataset.s) : last >= 0 ? last : Math.max(stepAt(b, bi), 0),
      x = setAt({ dataset: { b: String(bi), s: String(si) } });
    if (x) openExtra(x, t.dataset.k === 'lr' ? 'lr' : 'pt');
  },
  xOff(t) {
    const x = setAt(t),
      k = t.dataset.k;
    if (!x || !W.extra) return;
    act(
      () => {
        if (k === 'pt') delete x.s.pt;
        else delete x.s.lr;
      },
      { inProgress: true }
    );
    if (k === 'pt') W.extra.pt = false;
    else W.extra.lr = false;
    if (!W.extra.pt && !W.extra.lr) leaveExtra(x, 0);
    redraw();
  }
};
