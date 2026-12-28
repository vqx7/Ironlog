/* What a lift's load goes by, set in one place and drawn the same wherever it is: its load step, its load jump and the
   heaviest load it has, in "Weight and Equipment" and in Plan under "More". A field is saved as it is typed, for the lift
   on every day of every routine; blank gives it back to the app, which its gray text names. */

import { html } from 'lit-html';
import type { TemplateResult } from 'lit-html';
import type { Exercise, Plan } from './types';
import type { ExerciseLike } from './model';
import type { Field } from './view';
import { numIn, r1 } from './util';
import { LIMITS } from './records';
import { LOAD_MAX } from './normalize';
import { JUMP_TIP } from './formulas';
import { EX, fmtWOf, liftJump, liftMax, liftStep, liftU, typedBoundOf } from './live';
import { itemsOf, stepOnPlans } from './routines';
import { state } from './store';
import { act } from './act';
import { fieldValue } from './view';
import { rerenderKeepScroll } from './page';
import { refreshEx } from './worksets';

/** One of a lift's load fields: its name, what it holds as typed, what the app does with it blank, and how it is kept (`n` null, blank). */
interface LoadField {
  label: (u: string, ex: ExerciseLike) => string;
  tip?: string;
  typed: (ex: ExerciseLike, plan: Plan) => string;
  blank: (ex: ExerciseLike, plan: Plan) => string;
  keep: (e: Exercise, ex: ExerciseLike, n: number | null) => void;
}
type LoadKey = 'inc' | 'jump' | 'max';

const FIELDS: Readonly<Record<LoadKey, LoadField>> = {
  inc: {
    label: u => `Load Step (${u})`,
    typed: (ex, plan) => (ex.inc == null ? '' : fmtWOf(ex, liftStep(ex, plan))),
    blank: (ex, plan) => fmtWOf(ex, liftStep(ex, plan)),
    // 0 is a load that never changes.
    keep(e, ex, n) {
      const v = n == null ? null : typedBoundOf(ex, n, LIMITS.step);
      e.inc = v;
      if (v) e.incU = liftU(ex);
      else delete e.incU;
      const open = state.draft?.ex.filter(b => b.exId === e.id).map(b => b.plan) ?? [];
      stepOnPlans([...itemsOf(state.routines, e.id), ...open], v);
    }
  },
  jump: {
    label: () => 'Load Jump %',
    tip: JUMP_TIP,
    typed: ex => String(liftJump(ex) ?? ''),
    blank: () => 'auto',
    // On each day too: a phone on the build before reads its own there.
    keep(e, _ex, n) {
      const v = n == null ? null : r1(Math.min(n, LIMITS.jumpPct));
      for (const p of [e, ...itemsOf(state.routines, e.id)])
        if (v == null) delete p.jump;
        else p.jump = v;
    }
  },
  max: {
    label: (u, ex) => `Heaviest ${ex.bw ? 'Added' : 'Available'} (${u})`,
    typed: ex => (ex.maxLoad == null ? '' : fmtWOf(ex, liftMax(ex) ?? 0)),
    blank: () => 'no limit',
    keep(e, ex, n) {
      if (n) {
        e.maxLoad = typedBoundOf(ex, n, LOAD_MAX);
        e.maxLoadU = liftU(ex);
      } else {
        delete e.maxLoad;
        delete e.maxLoadU;
      }
    }
  }
};
/** The load field a name is, or null. */
const keyOf = (k: string | undefined): LoadKey | null => (k === 'inc' || k === 'jump' || k === 'max' ? k : null);

/** One of a lift's load fields. */
export function loadField(k: LoadKey, ex: ExerciseLike, plan: Plan): TemplateResult {
  const f = FIELDS[k],
    name = f.label(liftU(ex), ex);
  return html`<label class="field">${f.tip ? html`<span class="hastip" data-tip=${f.tip}>${name}</span>` : name}<input type="text" inputmode="decimal" data-lf=${k} data-ex=${ex.id} .value=${fieldValue(f.typed(ex, plan))} placeholder=${f.blank(ex, plan)}></label>`;
}

/** A field of a lift's loads typed in (the input event), kept as it reads: whether it was one. */
export function loadInput(t: Field): boolean {
  const k = keyOf(t.dataset.lf);
  if (!k) return false;
  const e = state.exercises.find(x => x.id === t.dataset.ex),
    n = t.value.trim() ? numIn(t.value) : null;
  if (e && !(t.value.trim() && (n == null || n < 0)))
    act(() => FIELDS[k].keep(e, EX(e.id), n), { core: true, soon: true });
  return true;
}
/** One left: the workout open reads its lift again, and what shows it is drawn: whether it was one. */
export function loadChange(t: Field): boolean {
  if (!keyOf(t.dataset.lf)) return false;
  refreshEx(t.dataset.ex ?? '');
  rerenderKeepScroll();
  return true;
}
