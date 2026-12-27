/* The exercise picker's choice and the exercise editor: an exercise added
   to a session or a routine day, a swap in either, Pick for me's addition,
   and a new or saved exercise. Each change to the log goes through `act`;
   a change to the session in progress alone leaves the caches as they are
   (inProgress). */

import { uid, numIn } from './util';
import { BWF, LIB_EQUIP_BEFORE, MK, bwShare, kindable, loadMode, platesMode } from './library';
import { dayLabel, fixSupersets, partOf, stepOnPlans, trainOn } from './routines';
import type { DraftBlock, Exercise, Plan, Routine } from './types';
import { joinRows, joinable } from './session';
import { LIMITS } from './records';
import {
  activeRoutine,
  barReadOf,
  defPlan,
  EX,
  exName,
  fmtWOf,
  fromDOf,
  liftMax,
  itemName,
  liftOf,
  liftU,
  planFor,
  stepReadOf,
  typedBoundOf
} from './live';
import { state, ui } from './store';
import type { ExEdit, ExEditSheet, Modal, PickerModal } from './modals';
import { act } from './act';
import { curRoutineB, findItem, newItem } from './display';
import { closeModal, confirmBox, openModal, renderModal, rerenderKeepScroll, sheetBack } from './page';
import { say, sayWith } from './toast';
import { keepOpen } from './workstate';
import type { Draft, Tap } from './workstate';
import { keepLiftMachine, newBlock, refreshEx, repairSupersets, rowBlank, takeBackMachine } from './worksets';
import { isMain } from './setkinds';

/** The most sets an exercise added by Pick for me may take. */
const MAX_SETS = 30;
/** The heaviest load a lift's limit may be, by the unit typed in. */
const MAX_LOAD = { lb: 4000, kg: 2000 } as const;
/** A share of bodyweight typed, as a percent: the most, and how far from the lift's own it must be to be kept. */
const BWF_PCT = { most: 150, off: 0.005, whole: 100 } as const;

/* What a swapped-in exercise is done for. It keeps the slot's set
   count and superset. Its range, RIR, rest and step come from where it
   already sits in the routine, or from its own default when it is the other
   kind (a timed hold for reps, or reps for a hold: a plank swapped in for
   bench does not hold for 6 to 10 seconds); otherwise it fills the slot as
   planned. */
/** The plan an exercise swapped in for another takes in a slot. */
export function swapPlan<P extends Partial<Plan>>(
  p: P,
  fromId: string,
  toId: string,
  R0?: Routine | null,
  dayId?: string | null
): P & Partial<Plan> {
  const R = R0 || activeRoutine();
  const inR = R.days.some(d => d.items.some(it => it.exId === toId));
  /* A step is the equipment's (a 10 lb barbell slot must not give
     dumbbell bench a 10 lb step): a lift on other equipment takes
     its own, the slot's range, effort and rest kept. */
  if (!inR && !!EX(fromId).timed === !!EX(toId).timed) {
    if (EX(fromId).equip === EX(toId).equip) return { ...p };
    const q = defPlan(toId);
    const o: P & Partial<Plan> = { ...p, inc: q.inc };
    if (q.jump != null) o.jump = q.jump;
    else delete o.jump;
    return o;
  }
  const q = inR ? planFor(toId, R, dayId) : defPlan(toId);
  const o: P & Partial<Plan> = { ...p, repMin: q.repMin, repMax: q.repMax, rir: q.rir, rest: q.rest, inc: q.inc };
  if (q.jump != null) o.jump = q.jump;
  else delete o.jump;
  return o;
}

/** An exercise's step, heaviest load and bar as the editor shows them, each set in the other unit read as its match. */
function shownNumbers(x: Exercise): { inc: string; max: string; bar: string } {
  return {
    inc: x.inc != null ? fmtWOf(x, stepReadOf(x, x.inc, x.incU)) : '',
    max: x.maxLoad != null ? fmtWOf(x, liftMax(x) ?? 0) : '',
    bar: x.barKg != null ? fmtWOf(x, barReadOf(x, x.barKg, x.barU)) : ''
  };
}

/** Scrolls to an exercise just added to the session and marks it, instead of leaving it somewhere below the fold. */
function afterAdd(bi: number): void {
  rerenderKeepScroll();
  const el = document.getElementById('blk-' + bi);
  if (!el) return;
  let calm = false;
  try {
    calm = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  } catch (e) {
    // A browser without media queries moves as it can.
  }
  try {
    el.scrollIntoView({ block: 'start', behavior: calm ? 'auto' : 'smooth' });
  } catch (e) {
    // An old browser takes no options.
    el.scrollIntoView();
  }
  // The screen keeps the block between draws, so the mark goes when the flash ends.
  el.classList.remove('flash');
  void el.offsetWidth;
  el.classList.add('flash');
  el.addEventListener('animationend', () => el.classList.remove('flash'), { once: true });
}

/** The lift picked added to a routine day. */
function pickAddDay(m: PickerModal, id: string): void {
  const R = curRoutineB();
  const di = m.day ?? -1;
  const d = R.days[di];
  closeModal();
  if (!d) {
    rerenderKeepScroll();
    return;
  }
  // A variation that counts with another lift is planned as that lift, named by it (liftOf).
  const L = liftOf(id);
  const it = { ...newItem(L.exId), ...(L.vr ? { vr: L.vr } : {}) };
  act(
    () => {
      d.items.push(m.pm && R.schedule === 'weekly' ? { ...it, pm: true } : it);
      Object.assign(d, trainOn(d));
    },
    { core: true }
  );
  rerenderKeepScroll();
  // Bodyweight, if this lift counts it and none is logged, is asked on Plan under the lift, not here (the message rule).
  sayWith('addedToDay', { lift: exName(id), day: dayLabel(R, di), second: !!m.pm });
  return;
}

/** A routine item swapped for the lift picked, its plan carried over (swapPlan). */
function pickSwapItem(m: PickerModal, id: string): void {
  const f = findItem(m.uid);
  if (f) {
    const day = f.r.days[f.di];
    // A variation that counts with another lift is planned as that lift, named by it (liftOf).
    const L = liftOf(id);
    const q = swapPlan(f.it, f.it.exId, L.exId, f.r, day ? day.id : undefined);
    act(
      () => {
        Object.assign(f.it, { repMin: q.repMin, repMax: q.repMax, rir: q.rir, rest: q.rest, inc: q.inc });
        if (q.jump != null) f.it.jump = q.jump;
        else delete f.it.jump;
        f.it.exId = L.exId;
        if (L.vr) f.it.vr = L.vr;
        else delete f.it.vr;
      },
      { core: true }
    );
  }
  closeModal();
  rerenderKeepScroll();
  return;
}

/** The lift picked added to the session, or joined to the same lift just above it. */
function pickAddBlock(m: PickerModal, id: string, d: Draft): void {
  // A plan's superset is null unless a routine item gave one (DEFAULT_PLAN's), as a session's block holds it.
  const half = (p: Plan): DraftBlock['plan'] => ({
    ...p,
    ss: p.ss ?? null,
    ...(d.deload || d.light ? { sets: Math.max(1, Math.ceil(p.sets / 2)) } : {})
  });
  // A variation that counts with another lift is planned as that lift (liftOf); the block is named by it (newBlock).
  const p0 = planFor(liftOf(id).exId, null, d.dayId, false, d.date, partOf(d));
  const nb = newBlock(id, half(p0), { deload: !!d.deload, light: !!d.light, before: d.date });
  if (d.deload || d.light) nb.full = +p0.sets;
  // An old best is one set: the row left to type its load and reps, nothing more to skip at Finish.
  if (m.one) nb.sets = nb.sets.slice(0, 1);
  const li = d.ex.length - 1;
  const last = d.ex[li];
  if (last && joinable(last, nb)) {
    const had = last.sets.length;
    const plan = { ...last.plan },
      did = d.id;
    let added: ReturnType<typeof joinRows> = [];
    act(
      () => {
        added = joinRows(last, nb);
      },
      {
        inProgress: true,
        undo: () => {
          const dd = state.draft;
          if (!dd || dd.id !== did) return false;
          const y = dd.ex.find(x => x === last);
          if (!y || added.some(x => x.done)) return false;
          y.sets = y.sets.filter(x => !added.includes(x));
          y.plan = plan;
          return y.sets.length === had;
        }
      }
    );
    afterAdd(li);
    sayWith('moreSets', { lift: EX(id).name, n: added.length });
    return;
  }
  act(() => d.ex.push(nb), { inProgress: true });
  // No bodyweight note here: the line under the lift asks, in a saved session being edited too.
  afterAdd(d.ex.length - 1);
  return;
}

/** A swap of a session's exercise as its parts read it: the draft, the block at bi and its copy before the swap (orig), the new block (nb), the sets done and the rows left, and the lift picked. */
type SwapCtx = {
  d: Draft;
  bi: number;
  b: DraftBlock;
  nb: DraftBlock;
  orig: DraftBlock;
  did: string;
  done: DraftBlock['sets'];
  left: number;
  id: string;
};

/** Logged on the wrong exercise: every set moves to the one picked (Move the sets). */
function swapMoveSets(sw: SwapCtx): void {
  const { d, bi, b, nb, orig, did, id } = sw;
  nb.sets = b.sets;
  if (b.bid) nb.bid = b.bid;
  act(
    () => {
      d.ex[bi] = nb;
      fixSupersets(d.ex.map(x => x.plan));
    },
    {
      inProgress: true,
      undo: () => {
        const dd = state.draft;
        if (!dd || dd.id !== did) return false;
        const i = dd.ex.indexOf(nb);
        if (i < 0) return false;
        dd.ex[i] = orig;
        return true;
      }
    }
  );
  rerenderKeepScroll();
  sayWith('setsMoved', { lift: EX(id).name });
  return;
}

/** The swap's sets join the same lift just after it (or just before it, when nothing stays behind), at index ni. */
function swapJoin(sw: SwapCtx, ni: number, y: DraftBlock): void {
  const { d, bi, b, nb, orig, did, done, id } = sw;
  const plan = { ...y.plan };
  let added: ReturnType<typeof joinRows> = [];
  let handed: DraftBlock[] = [];
  let paired = (): void => undefined;
  act(
    () => {
      added = joinRows(y, nb);
      if (done.length) {
        b.sets = done;
        b.plan = { ...b.plan, sets: done.filter(isMain).length || 1 };
      } else {
        handed = keepLiftMachine(d, [b]);
        keepOpen(() => d.ex.splice(bi, 1));
      }
      paired = repairSupersets(d);
    },
    {
      inProgress: true,
      undo: () => {
        const dd = state.draft;
        if (!dd || dd.id !== did) return false;
        const yy = dd.ex.find(x => x === y);
        if (!yy || added.some(x => x.done)) return false;
        yy.sets = yy.sets.filter(x => !added.includes(x));
        yy.plan = plan;
        if (done.length) {
          const i = dd.ex.findIndex(x => x === b);
          if (i < 0) return false;
          dd.ex[i] = orig;
        } else dd.ex.splice(dd.ex.indexOf(yy) + (ni < bi ? 1 : 0), 0, orig);
        paired();
        takeBackMachine(dd, handed);
        return true;
      }
    }
  );
  rerenderKeepScroll();
  if (done.length) sayWith('swapJoined', { lift: EX(id).name, was: itemName(orig) });
  else sayWith('swapTogether', { lift: EX(id).name });
  return;
}

/** The swap in place: the new lift takes the sets still to do, after the one they were done on, or in its place when none were. */
function swapInPlace(sw: SwapCtx): void {
  const { d, bi, b, nb, orig, did, done, left, id } = sw;
  let handed: DraftBlock[] = [];
  act(
    () => {
      if (done.length) {
        b.sets = done;
        b.plan = { ...b.plan, sets: done.filter(isMain).length || 1 };
        keepOpen(() => d.ex.splice(bi + 1, 0, nb));
      } else {
        handed = keepLiftMachine(d, [b]);
        d.ex[bi] = nb;
      }
      fixSupersets(d.ex.map(x => x.plan));
    },
    {
      inProgress: true,
      undo: () => {
        const dd = state.draft;
        if (!dd || dd.id !== did) return false;
        const at = dd.ex.findIndex(x => x === nb);
        if (at < 0 || nb.sets.some(x => x.done)) return false;
        if (done.length) {
          dd.ex.splice(at, 1);
          const i = dd.ex.findIndex(x => x === b);
          if (i >= 0) dd.ex[i] = orig;
          else return false;
        } else dd.ex[at] = orig;
        takeBackMachine(dd, handed);
        return true;
      }
    }
  );
  rerenderKeepScroll();
  if (done.length && left) sayWith('swapAddedLeft', { lift: EX(id).name, was: itemName(orig) });
  else if (done.length) sayWith('swapAddedAfter', { lift: EX(id).name, was: itemName(orig) });
  else sayWith('swapped', { lift: EX(id).name });
  return;
}

/** The session's exercise swapped for the one picked (below). */
function pickSwapBlock(m: PickerModal, id: string, d: Draft): void {
  const bi = m.b ?? -1;
  const b = d.ex[bi];
  if (!b) {
    rerenderKeepScroll();
    return;
  }
  const did = d.id;
  /* A variation that counts with this lift, or the lift itself on a card done as one, only names the card: the same lift,
     its sets, target and loads as they are (liftOf). */
  const L = liftOf(id);
  if (L.exId === b.exId) {
    const was = b.vr;
    if ((L.vr || '') === (was || '')) {
      rerenderKeepScroll();
      return;
    }
    act(
      () => {
        if (L.vr) b.vr = L.vr;
        else delete b.vr;
      },
      {
        inProgress: true,
        undo: () => {
          const dd = state.draft;
          if (!dd || dd.id !== did || !dd.ex.includes(b)) return false;
          if (was) b.vr = was;
          else delete b.vr;
          return true;
        }
      }
    );
    rerenderKeepScroll();
    sayWith('swapped', { lift: EX(id).name });
    return;
  }
  const orig: DraftBlock = structuredClone(b);
  // Sets ticked or typed stay with the exercise they were done on, typed and not ticked too.
  const done = b.sets.filter(x => !rowBlank(x));
  const left = b.sets.filter(x => isMain(x) && rowBlank(x)).length;
  const rows = b.sets.filter(isMain).length;
  // Not the new lift with one set "for the sets left", none being left.
  if (done.length && !left && !m.all) {
    const nn = EX(id).name;
    // Where the exercise is as the question is answered: another phone can move it, or take it off, meanwhile.
    const placeNow = (): number => (state.draft ? state.draft.ex.indexOf(b) : -1);
    confirmBox(
      `Every set of ${itemName(b)} is logged.`,
      `Logged on the wrong exercise? Move the sets to ${nn}. Or add ${nn} after it.`,
      'Move the Sets',
      () => applyPick({ ...m, b: placeNow(), all: 'move' }, id),
      false,
      { label: `Add ${nn}`, fn: () => applyPick({ ...m, b: placeNow(), all: 'add' }, id) }
    );
    return;
  }
  const nb = newBlock(
    id,
    {
      ...swapPlan(b.plan, b.exId, L.exId, null, d.dayId),
      sets: done.length && left ? left : Math.max(1, rows || +b.plan.sets || 1)
    },
    { deload: !!d.deload, light: !!d.light, before: d.date }
  );
  const sw: SwapCtx = { d, bi, b, nb, orig, did, done, left, id };
  if (m.all === 'move') {
    swapMoveSets(sw);
    return;
  }
  nb.swappedFrom = b.swappedFrom || b.exId;
  if (nb.swappedFrom === nb.exId) nb.swappedFrom = null;
  /* Swapped to the exercise just after it (or just before it, when nothing
     stays behind): the sets go to that one, so the lift is one exercise. */
  const ni = done.length
    ? joinable(d.ex[bi + 1], nb)
      ? bi + 1
      : -1
    : joinable(d.ex[bi - 1], nb)
      ? bi - 1
      : joinable(d.ex[bi + 1], nb)
        ? bi + 1
        : -1;
  const y = ni >= 0 ? d.ex[ni] : undefined;
  if (y) {
    swapJoin(sw, ni, y);
    return;
  }
  swapInPlace(sw);
}

/* One place that applies a choice from the exercise picker, or an exercise
   just created from it, for every mode the picker opens in. Adding to a
   session scrolls to the new exercise and marks it. */
/** Applies the picker's choice: added to a routine day or the session, or swapped in for an item or the session's exercise. */
export function applyPick(m: PickerModal | null | undefined, id: string | undefined): void {
  if (!m || !id) return;
  if (m.mode === 'addDay') {
    pickAddDay(m, id);
    return;
  }
  if (m.mode === 'swapItem') {
    pickSwapItem(m, id);
    return;
  }
  const d = state.draft;
  closeModal();
  if (!d) {
    rerenderKeepScroll();
    return;
  }
  if (m.mode === 'addBlock') {
    pickAddBlock(m, id, d);
    return;
  }
  /* Logged sets stay with the exercise they were done on, and the new one
     takes over the sets still to do, so a swap never takes away sets already
     logged on the old exercise. The count comes
     from the rows the exercise has now, not the routine's plan: the plan's
     count would undo Short on time, + Set and − Set. Nothing is marked: the
     replacement is read by its own usual, as every lift is. */
  if (m.mode === 'swapBlock') {
    pickSwapBlock(m, id, d);
    return;
  }
  rerenderKeepScroll();
}

/** A new custom exercise as the editor opens it. */
const newEx = (name: string, primary: string): ExEdit => ({
  id: 'c_' + uid(),
  name,
  primary,
  secondary: [],
  equip: 'cable',
  bw: false,
  rare: false,
  note: '',
  custom: true,
  archived: false,
  perSide: false
});
/* A variation is the lift's record under its own id and name, as the lifter's own exercise, with its muscles, equipment,
   loads and cues; its goal and the machines or equipment the lift was done on are the lift's own. It names the lift it
   counts with (of) or the one it was made from (from). */
/** A variation of lift `o` named `name` (above). */
function variationOf(o: Exercise, name: string, counts: boolean): Exercise {
  const {
    goal: _g,
    goalU: _gu,
    machines: _m,
    machineU: _mu,
    machineSet: _ms,
    machineKind: _mk,
    machineIs: _mi,
    equipOwn: _eo,
    of: _of,
    from: _fr,
    ...rest
  } = structuredClone(o);
  return {
    ...rest,
    id: 'c_' + uid(),
    name,
    custom: true,
    archived: false,
    ...(counts ? { of: o.id } : { from: o.id })
  };
}
/* One name, one exercise, however it is made or renamed: a lifter who sees two of one name can't tell which holds their
   history. A deleted exercise is on no list, so its name is free. */
/** Whether an exercise other than `id` has this name. */
const nameInUse = (name: string, id?: string): boolean =>
  state.exercises.some(x => x.id !== id && !x.archived && x.name.trim().toLowerCase() === name.trim().toLowerCase());

/** The variation sheet open, or null. */
const variationOpen = (): Extract<Modal, { kind: 'variation' }> | null => {
  const m = ui.modal;
  return m && m.kind === 'variation' ? m : null;
};
/** The name typed in the variation sheet. */
const typedName = (): string => {
  const el = document.getElementById('varName');
  return el instanceof HTMLInputElement ? el.value : '';
};
/** The editor sheet open, or null. */
const editorOpen = (): (ExEditSheet & { kind: 'exEdit' }) | null => {
  const m = ui.modal;
  return m && m.kind === 'exEdit' ? m : null;
};
/** Whether a lift has sets in the log, or in the session open, whose load reads one way of the line: below 0 (machine help) or above it (added weight). */
const hasSets = (id: string, test: (w: number) => boolean): boolean =>
  state.sessions.some(x => x.ex.some(b => b.exId === id && b.sets.some(q => test(+q.w)))) ||
  !!(state.draft && state.draft.ex.some(b => b.exId === id && b.sets.some(q => test(+(q.w ?? 0)))));

/** The picker's and the exercise editor's taps, by data-act. */
export const PICK_ACTS: Readonly<Record<string, (t: Tap) => void>> = {
  bSwap(t) {
    const bi = Number(t.dataset.b);
    const b = state.draft && state.draft.ex[bi];
    if (!b) return;
    openModal({ kind: 'picker', mode: 'swapBlock', b: bi, title: 'Swap Exercise', q: '', m: EX(b.exId).primary });
  },
  pickSession() {
    openModal({ kind: 'picker', mode: 'addBlock', title: 'Add Exercise to Session', q: '', m: '' });
  },
  pickDay(t) {
    const di = Number(t.dataset.day);
    const pm = t.dataset.part === '2' && curRoutineB().schedule === 'weekly';
    openModal({
      kind: 'picker',
      mode: 'addDay',
      day: di,
      ...(pm ? { pm: true as const } : {}),
      title: `Add to ${dayLabel(curRoutineB(), di)}${pm ? ', second workout' : ''}`,
      q: '',
      m: ''
    });
  },
  iSwap(t) {
    const f = findItem(t.dataset.uid);
    openModal({
      kind: 'picker',
      mode: 'swapItem',
      uid: t.dataset.uid,
      title: 'Swap Exercise',
      q: '',
      m: f ? EX(f.it.exId).primary : ''
    });
  },
  pickDo(t) {
    const m = ui.modal;
    applyPick(m && m.kind === 'picker' ? m : null, t.dataset.ex);
  },
  /* Pick for me, inside a session: what to add next. */
  pickEx() {
    if (!state.draft) return;
    openModal({ kind: 'pickEx' });
  },
  pickExAdd(t) {
    const d = state.draft;
    if (!d) return;
    const id = t.dataset.ex || '';
    if (!state.exercises.some(e => e.id === id)) {
      closeModal();
      return;
    }
    const p = planFor(id, null, d.dayId, false, d.date, partOf(d));
    const n = Math.round(+(t.dataset.sets ?? NaN)),
      full = Math.round(+(t.dataset.full ?? NaN));
    if (n >= 1 && n <= MAX_SETS) p.sets = n;
    const nb = newBlock(id, { ...p, ss: p.ss ?? null }, { deload: !!d.deload, light: !!d.light, before: d.date });
    if ((d.deload || d.light) && full >= 1 && full <= MAX_SETS) nb.full = full;
    act(() => d.ex.push(nb), { inProgress: true });
    closeModal();
    afterAdd(d.ex.length - 1);
    sayWith('addedWithSets', { lift: exName(id), n: p.sets });
  },
  exNew() {
    openModal({ kind: 'exEdit', isNew: true, e: newEx('', 'chest') });
  },
  exNewFromPicker() {
    const back = ui.modal;
    if (!back || back.kind !== 'picker') return;
    openModal({ kind: 'exEdit', isNew: true, back, e: { ...newEx((back.q || '').trim(), back.m || ''), incRaw: '' } });
  },
  exEdit(t) {
    ui.exBody = false;
    // The log's own exercise: a deleted one has nothing to edit.
    const src = state.exercises.find(x => x.id === t.dataset.ex);
    if (!src) return;
    // A variation that counts with a lift has that lift's settings: it opens as itself, to be renamed (variationSheet).
    const L = liftOf(src.id);
    if (L.vr) {
      openModal({ kind: 'variation', exId: L.exId, edit: src.id, name: src.name, with: true });
      return;
    }
    /* The lift as on the machine it is on (model.ts EXIn), as every screen shows it: its numbers in the unit that
       machine's weights are in, and how it is loaded as that machine is. What is saved is the lift's own (exSave). */
    const on = EX(src.id);
    const e: ExEdit = { ...structuredClone(src), unit: on.unit, load: on.load, plates: on.plates ?? null };
    const sh = shownNumbers({ ...src, unit: e.unit });
    e.incRaw = sh.inc;
    e.bwfRaw = String(Math.round(bwShare(e) * BWF_PCT.whole));
    e.maxRaw = sh.max;
    e.barRaw = sh.bar;
    openModal({ kind: 'exEdit', isNew: false, e });
  },
  /* Make a Variation: from a workout's ⋯ menu, of the card's lift, named as the card is; from Edit Exercise, of the lift
     as saved, returning there on Cancel. Separate is picked when it opens (V, 2026-12-21). */
  varOpen(t) {
    const bi = t.dataset.b;
    const d = state.draft;
    const b = bi != null && d ? d.ex[Number(bi)] : undefined;
    if (b) {
      openModal({ kind: 'variation', exId: b.exId, name: itemName(b), with: false, b: Number(bi) });
      return;
    }
    const m = editorOpen();
    const e = m && state.exercises.find(x => x.id === m.e.id);
    if (!m || !e) return;
    openModal({ kind: 'variation', exId: e.id, name: e.name, with: false, back: m });
  },
  varKind(t) {
    const m = variationOpen();
    if (!m) return;
    m.name = typedName();
    m.with = t.dataset.v === 'with';
    renderModal();
  },
  varMake() {
    const m = variationOpen();
    if (!m) return;
    const name = typedName().trim();
    if (!name) {
      say('nameTheExercise');
      return;
    }
    // Renaming a variation that counts with a lift: its name, nothing else.
    if (m.edit) {
      const v = state.exercises.find(x => x.id === m.edit);
      if (!v) return closeModal();
      if (nameInUse(name, v.id)) {
        say('exerciseNameTaken');
        return;
      }
      act(
        () => {
          v.name = name;
        },
        { core: true }
      );
      closeModal();
      rerenderKeepScroll();
      say('exerciseSaved');
      return;
    }
    const o = state.exercises.find(x => x.id === m.exId);
    if (!o) return closeModal();
    if (nameInUse(name)) {
      say('exerciseNameTaken');
      return;
    }
    const v = variationOf(o, name, m.with);
    act(
      () => {
        state.exercises.push(v);
      },
      { core: true }
    );
    // In a workout it takes the card's place as a swap does (pickSwapBlock): a variation that counts names the card only.
    const d = state.draft;
    if (m.b != null && d && d.ex[m.b]) {
      applyPick({ kind: 'picker', mode: 'swapBlock', b: m.b, title: 'Swap Exercise', q: '', m: '' }, v.id);
      return;
    }
    // Made from Edit Exercise, it goes back to the edit, as that was left.
    sheetBack();
    rerenderKeepScroll();
    sayWith('variationMade', { lift: name });
  },
  secToggle(t) {
    const m = editorOpen();
    if (!m) return;
    const e = m.e;
    const k = t.dataset.m || '';
    e.secondary = e.secondary.includes(k) ? e.secondary.filter(x => x !== k) : [...e.secondary, k];
    renderModal();
  },
  exSave() {
    const m = editorOpen();
    if (!m) return;
    const e = m.e;
    e.name = (e.name || '').trim();
    if (!e.name) {
      say('nameTheExercise');
      return;
    }
    // Left as it was, a name two exercises already share is not asked about.
    const named = m.isNew ? '' : (state.exercises.find(x => x.id === e.id)?.name ?? '');
    if (e.name.toLowerCase() !== named.trim().toLowerCase() && nameInUse(e.name, e.id)) {
      say('exerciseNameTaken');
      return;
    }
    // A quick create from search does not default to Chest, which would count a curl made in a hurry as chest work from then on.
    if (!MK.some(k => k === e.primary)) {
      say('pickMainMuscle');
      const el = document.querySelector('[data-ebind="primary"]');
      if (el instanceof HTMLElement)
        try {
          el.focus();
        } catch (x) {
          // Focus is best effort.
        }
      return;
    }
    e.secondary = e.secondary.filter(k => k !== e.primary);
    // A field saved as it was shown keeps its number as set (shownNumbers): one set in the other unit is shown as its
    // match on this unit's equipment, and saved as that it would move on every switch of units (100 kg, 220 lb, 97.5 kg).
    const was = m.isNew ? undefined : state.exercises.find(x => x.id === e.id);
    // As the editor showed them: in the unit the lift's weights are in on the machine it is on (exEdit).
    const sh = was ? shownNumbers({ ...was, unit: EX(was.id).unit }) : null;
    // A number entered is kept with the unit its field shows it in, the lift's; one left as shown keeps its own.
    const u = liftU(e);
    // A step entered goes on the lift's plan items too (stepOnPlans), once the exercise is saved below.
    let stepEntered = false;
    if (sh && e.incRaw === sh.inc) delete e.incRaw;
    else {
      stepEntered = true;
      const n = numIn(e.incRaw);
      // 0 is a fixed load (routines.ts stepOnPlans), as the other two step editors take it.
      e.inc = n != null && n >= 0 ? typedBoundOf(e, n, LIMITS.step) : null;
      if (e.inc != null && e.inc > 0) e.incU = u;
      else delete e.incU;
      delete e.incRaw;
    }
    if (sh && e.maxRaw === sh.max) delete e.maxRaw;
    else {
      const n = numIn(e.maxRaw);
      if (n != null && n > 0) {
        e.maxLoad = Number(fromDOf(e, Math.min(n, u === 'lb' ? MAX_LOAD.lb : MAX_LOAD.kg)));
        e.maxLoadU = u;
      } else {
        delete e.maxLoad;
        delete e.maxLoadU;
      }
      delete e.maxRaw;
    }
    if (sh && e.barRaw === sh.bar && platesMode(e) === 'bar') delete e.barRaw;
    else {
      const n = numIn(e.barRaw);
      if (n != null && n > 0 && platesMode(e) === 'bar') {
        e.barKg = typedBoundOf(e, n, LIMITS.barKg);
        e.barU = u;
      } else {
        delete e.barKg;
        delete e.barU;
      }
      delete e.barRaw;
    }
    {
      const n = numIn(e.bwfRaw);
      delete e.bwfRaw;
      const def = BWF[e.id] != null ? BWF[e.id] : 1;
      if (e.bw && n != null && n > 0 && n <= BWF_PCT.most && Math.abs(n / BWF_PCT.whole - Number(def)) > BWF_PCT.off)
        e.bwf = Math.round(n) / BWF_PCT.whole;
      else delete e.bwf;
    }
    if (e.timed !== true) delete e.timed;
    if (e.kind !== 'compound' && e.kind !== 'iso') delete e.kind;
    const pl = e.plates;
    e.plates = pl === 'bar' || pl === 'side' || pl === 'sleeve' || pl === 'none' ? pl : null;
    const ld = e.load;
    if ((ld === 'each' || ld === 'total' || ld === 'side' || ld === 'stack') && !e.bw) e.load = ld;
    else delete e.load;
    // The equipment a lift the library refiled had, picked here, is the lifter's (normalize.ts reads it unmarked as the library's now).
    if (!e.custom && (LIB_EQUIP_BEFORE[e.id] || []).includes(e.equip)) e.equipOwn = true;
    else delete e.equipOwn;
    // Sets already logged with machine help are below 0; the exercise must stay assisted to read them right.
    if (!m.isNew && !(e.bw && e.assist) && hasSets(e.id, w => w < 0)) {
      say('staysAssisted');
      return;
    }
    // The reverse: sets with added weight would read as help once Assisted is on, so it goes on a separate exercise.
    const old = state.exercises.find(x => x.id === e.id);
    const wasA = !m.isNew && !!(old && old.assist);
    if (!m.isNew && e.bw && e.assist && !wasA && hasSets(e.id, w => w > 0)) {
      say('staysWeighted');
      return;
    }
    /* The editor showed the lift as on the machine it is on (exEdit); what is saved is the lift's own. Its unit, not set
       here, stays the lift's own; the numbers typed were read in the unit shown, above. How it is loaded, changed here, is
       set for every machine it is done on: the kinds picked machine by machine (liftKind) go. Left as shown, the lift
       keeps its own setting and each machine its kind. */
    const shown = was ? EX(was.id) : null;
    const set = savedExercise(e);
    const kindSet = !!shown && (loadMode(shown) !== loadMode(set) || platesMode(shown) !== platesMode(set));
    if (was) {
      if (was.unit) e.unit = was.unit;
      else delete e.unit;
      if (!kindSet) {
        if (was.load) e.load = was.load;
        else delete e.load;
        e.plates = was.plates ?? null;
      }
    }
    const saved = savedExercise(e);
    if (saved.machineKind && (kindSet || !kindable(saved))) delete saved.machineKind;
    act(
      () => {
        if (m.isNew) state.exercises.push(saved);
        else {
          const i = state.exercises.findIndex(x => x.id === e.id);
          if (i >= 0) state.exercises[i] = saved;
        }
        if (stepEntered) stepOnPlans(state.routines, saved.id, saved.inc ?? null);
      },
      { core: true }
    );
    // After the change, so the session's blocks read the exercise as saved.
    if (!m.isNew) refreshEx(e.id);
    // Created from a picker: it goes straight where the picker was adding or swapping, instead of back to the list for a second tap.
    const back = m.back;
    if (m.isNew && back && back.kind === 'picker') {
      applyPick(back, e.id);
      sayWith(
        back.mode === 'addDay' || back.mode === 'swapBlock'
          ? 'exCreated'
          : back.mode === 'addBlock'
            ? 'exCreatedAdded'
            : 'exCreatedSwapped',
        { lift: e.name }
      );
      return;
    }
    if (back) {
      back.q = e.name;
      openModal(back);
    } else closeModal();
    rerenderKeepScroll();
    say(m.isNew ? 'exerciseCreated' : 'exerciseSaved');
  }
};

/* The editor's exercise as the log keeps it, once Save has read its fields
   above: the kind, load, timed and assisted fields kept only where they hold
   a saved value (an assisted box left unticked is absent, as normalize reads
   it), the rest as the editor holds them. */
function savedExercise(e: ExEdit): Exercise {
  const { kind, load, timed, assist, ...rest } = e;
  return {
    ...rest,
    ...(kind === 'compound' || kind === 'iso' ? { kind } : {}),
    ...(load === 'each' || load === 'total' || load === 'side' || load === 'stack' ? { load } : {}),
    ...(timed === true ? { timed } : {}),
    ...(assist === true ? { assist } : {})
  };
}
