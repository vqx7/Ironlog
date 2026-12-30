/* The exercise picker's choice and the exercise editor: an exercise added
   to a session or a routine day, a swap in either, Pick for me's addition,
   and a new or saved exercise. Each change to the log goes through `act`;
   a change to the session in progress alone leaves the caches as they are
   (inProgress). */

import { uid, numIn } from './util';
import { BWF, LIB_EQUIP_BEFORE, MK, bwShare, kindable, loadMode, platesMode, EQUIP } from './library';
import { itemsOf, partOf, planOn, stepOnPlans, trainOn, pmNameOf } from './routines';
import type { DraftBlock, Exercise, Plan, Routine } from './types';
import { cardOf, joinRows, joinable, cardsOf, notWarm } from './session';
import { lineOfBlock, linesElsewhere } from './lineasks';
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
  saidLoad,
  stepReadOf,
  typedBoundOf
} from './live';
import { state, ui } from './store';
import type { ExEdit, ExEditSheet, Modal, PickerModal } from './modals';
import { act } from './act';
import { curRoutineB, findItem, newItem } from './display';
import {
  closeModal,
  confirmBox,
  openModal,
  renderModal,
  rerenderKeepScroll,
  sheetBack,
  closeSheets,
  staysPut
} from './page';
import { libraryOn, narrow } from './sheetslibrary';
import { say, sayWith } from './toast';
import { keepOpen } from './workstate';
import type { Draft, Tap } from './workstate';
import { keepLiftMachine, newBlocks, pairCards, refreshEx, rowBlank, oneWarm } from './worksets';
import { isMain } from './setkinds';
import { HARD_SWAP } from './pick';
import { eqNowPlan, eqSaid } from './workmenu';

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
  // Sets of reps, their weeks and an all-out last set are nothing a hold can be done for, nor the other way round.
  if (!!EX(fromId).timed !== !!EX(toId).timed) {
    delete o.sp;
    delete o.out;
  }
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
  bringUp(bi);
}
/** The session drawn again with a lift swapped in: the page stays where it was, unless that leaves the lift out of sight. */
function afterSwap(bi: number): void {
  rerenderKeepScroll();
  const name = document.querySelector(`#blk-${bi} .bh, #blk-${bi} .ahh, #blk-${bi} .fdr`)?.getBoundingClientRect(),
    tabs = document.getElementById('tabs')?.getBoundingClientRect().top ?? innerHeight;
  if (name && (name.top < 0 || name.bottom > tabs)) bringUp(bi);
}
/** Scrolls the session to a lift, and marks it for a moment. */
function bringUp(bi: number): void {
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

/** The lift picked added to a routine day, last, or at place `at` where it was dropped. */
export function pickAddDay(m: PickerModal, id: string, at?: number): void {
  const R = curRoutineB();
  const di = m.day ?? -1;
  const d = R.days[di];
  if (!d) {
    closeSheets();
    rerenderKeepScroll();
    return;
  }
  // A variation that counts with another lift is planned as that lift, named by it (liftOf).
  const L = liftOf(id);
  const it = { ...newItem(L.exId), ...(L.vr ? { vr: L.vr } : {}), ...(m.sets ? { sets: m.sets } : {}) };
  act(
    () => {
      d.items.splice(at ?? d.items.length, 0, m.pm && R.schedule === 'weekly' ? { ...it, pm: true } : it);
      Object.assign(d, trainOn(d));
    },
    { core: true, undo: true }
  );
  // The library stays open for the next lift, over the day this one went on.
  ui.dayFocus = d.id;
  if (ui.modal && (m.sets || ui.modal !== m)) closeModal();
  // Added with "+" on Plan, the library stays under the finger as the day above it grows.
  if (m === ui.lib && at == null) staysPut('bLib', rerenderKeepScroll);
  else rerenderKeepScroll();
  // Bodyweight, if this lift counts it and none is logged, is asked on Plan under the lift, not here (the message rule).
  sayWith('addedToDay', { lift: exName(id), day: m.pm ? pmNameOf(d) : d.name });
}

/** A routine item swapped for the lift picked, its plan carried over (swapPlan). */
function pickSwapItem(m: PickerModal, id: string): void {
  const f = findItem(m.uid);
  if (f) {
    const day = f.r.days[f.di];
    // A variation that counts with another lift is planned as that lift, named by it (liftOf).
    const L = liftOf(id);
    const q = swapPlan(planOn(day, f.it), f.it.exId, L.exId, f.r, day.id);
    act(
      () => {
        Object.assign(f.it, { repMin: q.repMin, repMax: q.repMax, rir: q.rir, rest: q.rest, inc: q.inc });
        if (q.jump != null) f.it.jump = q.jump;
        else delete f.it.jump;
        if (!q.sp) delete f.it.sp;
        if (!q.out) delete f.it.out;
        f.it.exId = L.exId;
        if (L.vr) f.it.vr = L.vr;
        else delete f.it.vr;
      },
      { core: true }
    );
  }
  closeSheets();
  rerenderKeepScroll();
}

/** The lift picked added to the session, or joined to the same lift just above it. */
function pickAddBlock(m: PickerModal, id: string, d: Draft): void {
  // A variation that counts with another lift is planned as that lift (liftOf); the block is named by it (newBlocks).
  const p = planFor(liftOf(id).exId, null, d.dayId, false, d.date, partOf(d));
  // An old best is one set: the row left to type its load and reps, nothing more to skip at Finish.
  if (m.one) {
    delete p.sp;
    delete p.out;
  }
  const nb = newBlocks(id, p, { deload: !!d.deload, light: !!d.light, before: d.date });
  if (m.one) nb[0].sets = nb[0].sets.filter(notWarm).slice(0, 1);
  const li = d.ex.length - 1;
  const last = d.ex[li];
  if (nb.length === 1 && joinable(last, nb[0])) {
    let added: ReturnType<typeof joinRows> = [];
    act(
      () => {
        added = joinRows(last, nb[0]);
      },
      { inProgress: true, undo: true }
    );
    afterAdd(li);
    sayWith('moreSets', { lift: EX(id).name, n: added.length });
    return;
  }
  act(
    () => {
      d.ex.push(...nb);
      oneWarm(d.ex);
    },
    { inProgress: true }
  );
  // No bodyweight note here: the line under the lift asks, in a saved session being edited too.
  afterAdd(d.ex.length - nb.length);
}

/** Exercise `card` of session `d` as lift `id` does it, `n[i]` sets of its line i: the same lines at that lift's own weights, or its plan where one is timed and the other isn't. */
function swappedTo(
  d: Draft,
  card: readonly DraftBlock[],
  id: string,
  n: readonly number[],
  hard = false
): DraftBlock[] {
  const [b] = card,
    { exId } = liftOf(id),
    p = { ...swapPlan(b.plan, b.exId, exId, null, d.dayId), ...(hard ? HARD_SWAP : {}) };
  const lines = card.map((x, i) => ({ ...lineOfBlock(x), n: n[i] })).filter(x => x.n > 0);
  const { out } = lines[0],
    plain = hard || !b.ln?.all || !!EX(b.exId).timed !== !!EX(exId).timed;
  const sets = n.reduce((t, k) => t + k, 0);
  const nb = newBlocks(
    id,
    { ...p, sets },
    { deload: !!d.deload, light: !!d.light, before: d.date },
    undefined,
    plain
      ? linesElsewhere([{ n: sets, lo: p.repMin, hi: p.repMax, ...(out && !EX(exId).timed ? { out } : {}) }])
      : linesElsewhere(lines, b.ln?.less)
  );
  return nb;
}

/* Limited equipment in the workout open: each lift not begun that this gym lacks the equipment for goes to its closest
   match, or out with none, in one change with Undo. What the gym has is kept with the workout, for Pick for Me and Swap. */
/** Changes the lifts not begun to what this equipment allows (above). */
export function eqNow(d: Draft, equip: readonly string[]): void {
  const out = eqNowPlan(d, equip).filter(x => x.from);
  act(
    () => {
      d.limited = true;
      if (equip.length < EQUIP.length) d.equip = [...equip];
      else delete d.equip;
      for (const x of out) {
        const card = cardsOf(d.ex).find(c => c[0].exId === x.from && c.every(b => b.sets.every(rowBlank)));
        if (!card) continue;
        const nb = x.to
          ? swappedTo(
              d,
              card,
              x.to,
              card.map(b => b.sets.filter(isMain).length || Math.max(1, +b.plan.sets)),
              x.hard
            )
          : [];
        for (const b of nb) b.swappedFrom = card[0].swappedFrom || x.from;
        keepLiftMachine(d, card);
        d.ex.splice(d.ex.indexOf(card[0]), card.length, ...nb);
      }
      pairCards(d);
    },
    { inProgress: true, undo: true }
  );
  rerenderKeepScroll();
  if (out.length) sayWith('equipChanged', { said: out.map(eqSaid) });
}

/** Logged on the wrong exercise: every set moves to the one picked (Move the Sets). */
function swapMoveSets(d: Draft, card: readonly DraftBlock[], id: string): void {
  const nb = swappedTo(
    d,
    card,
    id,
    card.map(x => Math.max(1, x.sets.filter(isMain).length))
  );
  nb.forEach((x, i) => {
    // One line of the new lift takes the sets of every line of the old.
    x.sets = nb.length === card.length ? card[i].sets : card.flatMap(y => y.sets);
    if (card[i].bid) x.bid = card[i].bid;
  });
  act(
    () => {
      d.ex.splice(d.ex.indexOf(card[0]), card.length, ...nb);
      pairCards(d);
    },
    { inProgress: true, undo: true }
  );
  rerenderKeepScroll();
  sayWith('setsMoved', { lift: EX(id).name });
}

/** The session's exercise swapped for the one picked (below). */
function pickSwapBlock(m: PickerModal, id: string, d: Draft): void {
  const b = d.ex[m.b ?? -1];
  if (!b) {
    rerenderKeepScroll();
    return;
  }
  const card = cardOf(d.ex, b),
    was = itemName(card[0]),
    lift = EX(id).name;
  /* A variation that counts with this lift, or the lift itself on a card done as one, only names the card: the same lift,
     its sets, target and loads as they are (liftOf). */
  const L = liftOf(id);
  if (L.exId === b.exId) {
    if ((L.vr || '') !== (b.vr || '')) {
      act(
        () => {
          for (const x of card)
            if (L.vr) x.vr = L.vr;
            else delete x.vr;
        },
        { inProgress: true, undo: true }
      );
      rerenderKeepScroll();
      sayWith('swapped', { lift });
    } else rerenderKeepScroll();
    return;
  }
  // Sets ticked or typed stay with the exercise they were done on, typed and not ticked too.
  const kept = card.map(x => x.sets.filter(s => !rowBlank(s))),
    mains = (sets: DraftBlock['sets']): number => sets.filter(isMain).length,
    left = card.map(x => mains(x.sets.filter(rowBlank)));
  const done = kept.some(x => x.length),
    more = left.some(n => n > 0);
  // Not the new lift with one set "for the sets left", none being left.
  if (done && !more && !m.all) {
    // Where the exercise is as the question is answered: another phone can move it, or take it off, meanwhile.
    const placeNow = (): number => (state.draft ? state.draft.ex.indexOf(b) : -1);
    confirmBox(
      `Every set of ${was} is logged.`,
      `Logged on the wrong exercise? Move the sets to ${lift}. Or add ${lift} after it.`,
      'Move the Sets',
      () => applyPick({ ...m, b: placeNow(), all: 'move' }, id),
      false,
      { label: `Add ${lift}`, fn: () => applyPick({ ...m, b: placeNow(), all: 'add' }, id) }
    );
    return;
  }
  if (m.all === 'move') {
    swapMoveSets(d, card, id);
    return;
  }
  const nb = swappedTo(d, card, id, done && more ? left : card.map(x => mains(x.sets) || Math.max(1, +x.plan.sets)));
  const from = card[0].swappedFrom || b.exId;
  for (const x of nb) x.swappedFrom = from === x.exId ? null : from;
  const gone = card.filter((_, i) => !kept[i].length),
    at = d.ex.indexOf(card[0]);
  /* Swapped to the exercise just after it (or just before it, when nothing
     stays behind): the sets go to that one, so the lift is one exercise. */
  const next = [...(done ? [] : [d.ex[at - 1]]), d.ex[at + card.length]].find(
    y => nb.length === 1 && joinable(y, nb[0])
  );
  act(
    () => {
      card.forEach((x, i) => {
        x.sets = kept[i];
        if (kept[i].length) x.plan = { ...x.plan, sets: mains(kept[i]) || 1 };
      });
      keepLiftMachine(d, gone);
      keepOpen(() => {
        d.ex.splice(at, card.length, ...card.filter(x => !gone.includes(x)), ...(next ? [] : nb));
        if (next) joinRows(next, nb[0]);
      });
      pairCards(d);
    },
    { inProgress: true, undo: true }
  );
  afterSwap(d.ex.indexOf(next ?? nb[0]));
  const max = card.find(x => x.ln?.max)?.ln?.max;
  if (max != null && nb.length === card.length)
    sayWith('swapOwnLoads', { max: saidLoad(EX(b.exId), max, null), lift: was });
  else if (next) sayWith(done ? 'swapJoined' : 'swapTogether', { lift, was });
  else if (done) sayWith(more ? 'swapAddedLeft' : 'swapAddedAfter', { lift, was });
  else sayWith('swapped', { lift });
}

/* One place that applies a choice from the exercise picker, or an exercise
   just created from it, for every mode the picker opens in. Adding to a
   session scrolls to the new exercise and marks it. */
/** Applies the picker's choice: added to a routine day or the session, or swapped in for an item or the session's exercise. */
export function applyPick(m: PickerModal | null | undefined, id: string | undefined): void {
  if (!m || !id) return;
  if (m.mode === 'addDay' || m.mode === 'library') {
    pickAddDay(m, id);
    return;
  }
  if (m.mode === 'swapItem') {
    pickSwapItem(m, id);
    return;
  }
  if (m.mode === 'goal') {
    openModal({ kind: 'goal', exId: id });
    return;
  }
  const d = state.draft;
  closeSheets();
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

/** The library's and the exercise editor's taps, by data-act. */
export const PICK_ACTS: Readonly<Record<string, (t: Tap) => void>> = {
  /** The lift swapped for a match its menu names, as Swap's list would. */
  bSwapTo(t) {
    applyPick({ kind: 'picker', mode: 'swapBlock', b: Number(t.dataset.b), title: '' }, t.dataset.ex);
  },
  bSwap(t) {
    const bi = Number(t.dataset.b);
    const b = state.draft && state.draft.ex[bi];
    if (!b) return;
    openModal({
      kind: 'picker',
      mode: 'swapBlock',
      b: bi,
      title: `Swap ${itemName(b)}`,
      q: '',
      m: EX(b.exId).primary,
      more: true
    });
  },
  pickSession() {
    openModal({ kind: 'picker', mode: 'addBlock', title: 'Add Exercise to Workout', q: '', m: '' });
  },
  libPart(t) {
    narrow(m => {
      m.part = m.part === t.dataset.v ? undefined : t.dataset.v;
    });
  },
  libCommon(t) {
    narrow(m => {
      m.common = m.common === t.dataset.v ? undefined : t.dataset.v;
    });
  },
  /** More Filters opened, or folded with what they narrowed let go. */
  libMore() {
    narrow(m => {
      m.more = !m.more;
      if (!m.more) for (const k of ['m', 'e', 'common'] as const) m[k] = undefined;
    });
  },
  /** A lift's name in the library: the lift opened over it. */
  libOne(t) {
    openModal({ kind: 'libOne', exId: t.dataset.ex || '', from: libraryOn() });
  },
  pickDay(t) {
    const di = Number(t.dataset.day);
    const pm = t.dataset.part === '2' && curRoutineB().schedule === 'weekly',
      d = curRoutineB().days[di];
    openModal({
      kind: 'picker',
      mode: 'addDay',
      day: di,
      ...(pm ? { pm: true as const } : {}),
      title: `Add to ${d ? (pm ? pmNameOf(d) : d.name) : 'Day'}`,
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
      title: f ? `Swap ${itemName(f.it)}` : 'Swap',
      q: '',
      m: f ? EX(f.it.exId).primary : '',
      more: true
    });
  },
  pickDo(t) {
    applyPick(ui.modal?.kind === 'libOne' ? ui.modal.from : libraryOn(), t.dataset.ex);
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
    const n = Math.round(+(t.dataset.full ?? t.dataset.sets ?? NaN));
    if (n >= 1 && n <= LIMITS.sets) p.sets = n;
    const nb = newBlocks(id, p, { deload: !!d.deload, light: !!d.light, before: d.date });
    act(
      () => {
        d.ex.push(...nb);
        oneWarm(d.ex);
      },
      { inProgress: true }
    );
    closeModal();
    afterAdd(d.ex.length - nb.length);
    sayWith('addedWithSets', { lift: exName(id), n: nb.reduce((k, x) => k + x.sets.filter(notWarm).length, 0) });
  },
  exNew() {
    openModal({ kind: 'exEdit', isNew: true, e: newEx('', 'chest') });
  },
  exNewFromPicker() {
    const from = libraryOn();
    if (!from) return;
    openModal({
      kind: 'exEdit',
      isNew: true,
      ...(ui.modal ? { back: from } : { into: from }),
      e: { ...newEx((from.q || '').trim(), from.m || ''), incRaw: '' }
    });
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
    // From the library, where a lift is opened to be set up, every option shows; over a workout the less common ones stay folded.
    openModal({ kind: 'exEdit', isNew: false, e, moreOpen: ui.modal?.kind === 'libOne' });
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
      applyPick({ kind: 'picker', mode: 'swapBlock', b: m.b, title: '', q: '', m: '' }, v.id);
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
        if (stepEntered) stepOnPlans(itemsOf(state.routines, saved.id), saved.inc ?? null);
      },
      { core: true }
    );
    // After the change, so the session's blocks read the exercise as saved.
    if (!m.isNew) refreshEx(e.id);
    // Created from a picker: it goes straight where the picker was adding or swapping, instead of back to the list for a second tap.
    const back = m.back,
      from = m.into ?? back;
    if (m.isNew && from && from.kind === 'picker') {
      applyPick(from, e.id);
      sayWith(
        from.mode === 'addDay' || from.mode === 'library' || from.mode === 'swapBlock'
          ? 'exCreated'
          : from.mode === 'addBlock'
            ? 'exCreatedAdded'
            : 'exCreatedSwapped',
        { lift: e.name }
      );
      return;
    }
    if (back) {
      if (back.kind === 'picker') back.q = e.name;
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
