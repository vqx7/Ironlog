/* A lift's sheets inside a session and the log's smaller entries: loads filled in or grey, a calibration
   set, the heaviest available, a goal, the load step, a note, typed sets,
   cardio, a rest week, and an injury. Each change to the log goes through
   `act`; one to the session in progress alone leaves the caches as they are
   (inProgress). */

import type { Exercise, MachineKind } from './types';
import { isDate, isNum, numIn, today, uid } from './util';
import { onMachines } from './library';
import { LIMITS, within } from './records';
import { cleanCardio } from './normalize';
import { rowForNew, setLoad } from './session';
import { rirScale } from './effort';
import {
  appU,
  draftMachine,
  EX,
  fmtWOf,
  fromDOf,
  liftStep,
  liftMachines,
  liftMax,
  liftU,
  listLabel,
  loadReadOf,
  typedBoundOf,
  itemName
} from './live';
import { NEW_MACHINE } from './model';
import { fmtDate } from './format';
import { state, ui } from './store';
import { act } from './act';
import {
  goalWords,
  machineName,
  machineNamed,
  machineSetup,
  machineWorkouts,
  newMachineKey,
  pendingMachine
} from './display';
import { closeModal, openModal, renderModal, rerenderKeepScroll } from './page';
import { say, sayWith } from './toast';
import type { Tap } from './workstate';
import {
  backOffAsk,
  blockWords,
  distIn,
  fillSets,
  loadIn,
  loadOut,
  newSetLoad,
  parseSets,
  refreshBlock,
  refreshEx,
  holdLift,
  maxOffer,
  putPlanMax,
  typedMax
} from './worksets';
import { kindOf, kindable } from './library';
import { planMaxShown } from './sheetslift';
import { pickName, unname } from './machines';
import { stepOnPlans } from './routines';

/** The heaviest load a lift's limit may be, by the unit typed in. */
const MAX_LOAD = { lb: 4000, kg: 2000 } as const;
/** The most reps a calibration set to failure may be. */
const CAL_MOST = 100;
/** The highest reps in reserve a calibration set's call opens on. */
const CAL_PRED_MOST = 5;

/** A field's value on the open sheet, by id, or '' when the sheet has none. */
function fieldText(id: string): string {
  const el = document.getElementById(id);
  return el instanceof HTMLInputElement || el instanceof HTMLSelectElement || el instanceof HTMLTextAreaElement
    ? el.value
    : '';
}
/** A load typed, as kilograms. */
// A load typed for a lift, in its unit, in kilograms.
const kg = (ex: Pick<Exercise, 'unit'> | null | undefined, n: number): number => fromDOf(ex, n) ?? 0;

/* A machine picked for a lift in a session (390 C): every block of it is on that machine, read from that machine's
   sessions alone. In a workout its target is read again, the sets done kept (a target from another machine is no
   target here), and a machine done on before brings its own kg or lb (model.ts EXIn); New machine marks
   the lift's session new (nw), so it starts there, under the name given it if any (V, 2026-11-15). In an edit from
   History the pick names this session's machine and nothing else, never the sessions after it or the lift's unit: a
   machine done on before by its key, a new one by the session's own; its mark, which later sessions may follow, and
   the lift's unit stay as they are, and the readings follow once it is saved. One Undo step. */
/** Puts block `bi`'s lift on machine `k` (NEW_MACHINE: a new one, named `name` when given), as above; how it is set goes with it where that was typed. */
function pickMachine(bi: number, k: string | undefined, name: string, setup = ''): void {
  const d = state.draft;
  const b0 = d && d.ex[bi];
  const e = b0 && state.exercises.find(x => x.id === b0.exId);
  if (!d || !b0 || !e || !k || k === draftMachine(b0.exId)) return;
  const was = k === NEW_MACHINE ? null : liftMachines(b0.exId).find(x => x.key === k);
  if (k !== NEW_MACHINE && !was) return;
  const ed = d.editingId;
  // A new machine in an edit is named by the session's own key, which is the machine it is on already when it began one.
  if (ed && k === NEW_MACHINE && draftMachine(b0.exId) === ed) return;
  const key = k === NEW_MACHINE ? newMachineKey() : k;
  /* A machine added in a workout starts in the kg or lb the lift is in on the machine it is on: most often the same gym's.
     Kept as the new machine's own where it is not the lift's own; an edit's new machine has its session's sets to say. */
  const here = k === NEW_MACHINE && !ed ? liftU(EX(b0.exId)) : null;
  act(
    () => {
      /* Nothing of the machine's is copied onto the lift: its unit and how it is loaded are read where it is in use
         (model.ts EXIn), so a workout set aside, discarded or begun on another machine reads each as it is kept. */
      for (const b of d.ex)
        if (b.exId === b0.exId) {
          if (ed) pickName(b, k === NEW_MACHINE ? ed : k);
          else if (k === NEW_MACHINE) {
            b.nw = true;
            unname(b);
          } else {
            pickName(b, k);
            delete b.nw;
          }
        }
      // A machine added is named and set as its fields were left: cleared, it has neither.
      if (k === NEW_MACHINE && key) {
        nameMachine(e, key, name);
        setMachine(e, key, setup);
        if (here && here !== liftU(e)) e.machineU = { ...(e.machineU || {}), [key]: here };
      } else if (setup) setMachine(e, k, setup);
      if (!ed) for (const b of d.ex) if (b.exId === b0.exId) refreshBlock(b);
    },
    { core: true, undo: true }
  );
  rerenderKeepScroll();
  const named = k === NEW_MACHINE ? name : machineName(e.id, k);
  if (named) sayWith('machinePicked', { lift: itemName(b0), said: named.replace(/ /g, '\u00a0') });
  else if (was)
    sayWith('machinePicked', {
      lift: itemName(b0),
      said: `${fmtDate(was.date)} · ${listLabel(e, was.w, was.u, true)} × ${was.r}`.replace(/ /g, '\u00a0')
    });
  else sayWith('machineNew', { lift: itemName(b0), gear: onMachines(e) ? 'machine' : 'equipment' });
}

/* A lift's machine named, inside a change: the name under the machine's key, in its place among the others (none
   takes it away), and every other name kept as it is, whether or not its machine is in the log now: a workout set aside,
   a session in Recently deleted or a workout discarded and brought back by Undo brings its machine back, and with it its
   name. A name whose machine is gone is never offered or said (machineNamesOf). Absent once none is left, as on a lift
   never named. */
/** Names machine `key` of lift `e` (an empty name takes the name away), as above. */
function nameMachine(e: Exercise, key: string, name: string): void {
  const next: Record<string, string> = { ...(e.machines || {}) };
  if (name) next[key] = name;
  else delete next[key];
  if (Object.keys(next).length) e.machines = next;
  else delete e.machines;
}
/** How machine `key` of lift `e` is set (an empty text takes it away), kept as names are (nameMachine). */
function setMachine(e: Exercise, key: string, setup: string): void {
  const next: Record<string, string> = { ...(e.machineSet || {}) };
  if (setup) next[key] = setup;
  else delete next[key];
  if (Object.keys(next).length) e.machineSet = next;
  else delete e.machineSet;
}
/* Two of a lift's machines the lifter says are one (V, 2026-11-14: never guessed; 2026-12-22). The lift keeps which
   machine counts as which, and every reading follows (model.ts machineOf): one history, one target, one set of bests, and
   PRs worked out again as if it had always been one. No workout is written, so taken apart again each reads its own as
   before. The one kept has its own name, setup and stack or plates, or the other's where it was told none; its kg or lb,
   where none was picked, is its last workout's as ever (model.ts machineUnitIn). */
/** Joins machine `other` of lift `e` into `key`, as above, in one Undo step. */
function joinMachine(e: Exercise, key: string, other: string, setup = ''): void {
  if (key === other) return;
  const d = state.draft;
  act(
    () => {
      const is: Record<string, string> = { ...(e.machineIs || {}) };
      for (const k of Object.keys(is)) if (is[k] === other) is[k] = key;
      is[other] = key;
      delete is[key];
      e.machineIs = is;
      const name = e.machines?.[key] ?? e.machines?.[other],
        set = setup || (e.machineSet?.[key] ?? e.machineSet?.[other]),
        kind = e.machineKind?.[key] ?? e.machineKind?.[other];
      if (name) nameMachine(e, key, name);
      if (set) setMachine(e, key, set);
      if (kind) e.machineKind = { ...(e.machineKind || {}), [key]: kind };
      if (d && !d.editingId) for (const b of d.ex) if (b.exId === e.id) refreshBlock(b);
    },
    { core: true, undo: true }
  );
  rerenderKeepScroll();
  sayWith('machinesJoined', {
    name: machineName(e.id, key),
    gear: onMachines(e) ? 'machine' : 'equipment',
    n: machineWorkouts(e.id, key)
  });
}
/** A field's text in one line within `max` characters ('' when the field is not there). */
function lineOf(id: string, max: number): string {
  const f = document.getElementById(id);
  return f instanceof HTMLInputElement ? f.value.replace(/\s+/g, ' ').trim().slice(0, max) : '';
}

/** A lift's sheets and the log's smaller entries, by data-act. */
export const LIFT_ACTS: Readonly<Record<string, (t: Tap) => void>> = {
  // A machine lift's Machine sheet, from its card or its ⋯ menu.
  machineOpen(t) {
    const b = Number(t.dataset.b);
    if (state.draft && state.draft.ex[b]) openModal({ kind: 'machine', b });
  },
  // A machine in the Machine sheet, tapped: the lift on it (pickMachine).
  machinePick(t) {
    if (ui.modal && ui.modal.kind === 'machine') closeModal();
    pickMachine(Number(t.dataset.b), t.dataset.k, '');
  },
  // A machine's pencil, or Add a machine: its name to type, in the same sheet.
  machineNaming(t) {
    const b = Number(t.dataset.b);
    if (!state.draft || !state.draft.ex[b] || !t.dataset.k) return;
    const list = ui.modal && ui.modal.kind === 'machine' ? ui.modal : undefined;
    openModal({ kind: 'machine', b, naming: t.dataset.k, back: list });
  },
  // A name given on another lift, tapped: typed into the field, as by the keyboard, to add or change before saving.
  machineChip(t) {
    const f = document.getElementById('mcName');
    if (f instanceof HTMLInputElement && t.dataset.v) {
      f.value = t.dataset.v;
      f.dispatchEvent(new Event('input', { bubbles: true }));
      f.focus();
    }
  },
  // "Join with Another Machine": the lift's others, to tap the one it is.
  machineJoin() {
    const m = ui.modal;
    if (m && m.kind === 'machine' && m.naming)
      openModal({ kind: 'machine', b: m.b, naming: m.naming, join: true, back: m });
  },
  // The one it is, tapped: joined into the machine the sheet is of, the list shown again.
  machineSame(t) {
    const m = ui.modal;
    const b0 = m && m.kind === 'machine' && state.draft ? state.draft.ex[m.b] : undefined;
    const e = b0 && state.exercises.find(x => x.id === b0.exId);
    if (!m || m.kind !== 'machine' || !m.naming || !e || !t.dataset.k) return;
    openModal({ kind: 'machine', b: m.b });
    joinMachine(e, m.naming, t.dataset.k);
  },
  // A machine joined with this one, taken apart again: each reads its own workouts as before.
  machineApart(t) {
    const m = ui.modal;
    const b0 = m && m.kind === 'machine' && state.draft ? state.draft.ex[m.b] : undefined;
    const e = b0 && state.exercises.find(x => x.id === b0.exId);
    const k = t.dataset.k;
    if (!m || m.kind !== 'machine' || !e?.machineIs || !k) return;
    const d = state.draft;
    act(
      () => {
        const is = Object.fromEntries(Object.entries(e.machineIs || {}).filter(([x]) => x !== k));
        if (Object.keys(is).length) e.machineIs = is;
        else delete e.machineIs;
        if (d && !d.editingId) for (const b of d.ex) if (b.exId === e.id) refreshBlock(b);
      },
      { core: true, undo: true }
    );
    openModal({ kind: 'machine', b: m.b });
    rerenderKeepScroll();
    say('machinesApart');
  },
  /* The name typed is another machine's (machineNamed), and the lifter says it is that one: a machine being added is not
     added, the lift is put on that one; one with a name of its own is joined into it. */
  machineTaken() {
    const m = ui.modal;
    const b0 = m && m.kind === 'machine' && state.draft ? state.draft.ex[m.b] : undefined;
    const e = b0 && state.exercises.find(x => x.id === b0.exId);
    if (!m || m.kind !== 'machine' || !m.naming || !m.taken || !b0 || !e) return;
    const { b, naming, taken } = m,
      setup = lineOf('mcSet', LIMITS.machineSet);
    if (naming === NEW_MACHINE || pendingMachine(b0.exId)) {
      closeModal();
      pickMachine(b, taken, '', setup);
      return;
    }
    openModal({ kind: 'machine', b });
    joinMachine(e, taken, naming, setup);
  },
  /* A machine's name saved. Adding, a new machine is picked under it, as Add a machine's sheet says, in one Undo step;
     a machine already listed, or the new one already picked, is named and the list shown again. */
  machineNameSave(t) {
    const d = state.draft;
    const b = Number(t.dataset.b);
    const b0 = d && d.ex[b];
    const e = b0 && state.exercises.find(x => x.id === b0.exId);
    const k = t.dataset.k;
    if (!d || !b0 || !e || !k) return;
    const name = lineOf('mcName', LIMITS.name);
    const setup = lineOf('mcSet', LIMITS.machineSet);
    const had = machineName(e.id, k) || '';
    const taken = name.toLowerCase() === had.toLowerCase() ? null : machineNamed(e.id, name, k);
    if (taken) {
      openModal({ kind: 'machine', b, naming: k, taken, name, setup, back: ui.modal?.back });
      return;
    }
    if (k === NEW_MACHINE && !pendingMachine(b0.exId)) {
      closeModal();
      pickMachine(b, k, name, setup);
      return;
    }
    const key = k === NEW_MACHINE ? newMachineKey() : k;
    const renamed = (machineName(e.id, key || '') || '') !== name,
      reset = (machineSetup(e.id, key || '') || '') !== setup;
    if (!key || (!renamed && !reset)) {
      openModal({ kind: 'machine', b });
      return;
    }
    act(
      () => {
        if (renamed) nameMachine(e, key, name);
        if (reset) setMachine(e, key, setup);
      },
      { core: true, undo: true }
    );
    openModal({ kind: 'machine', b });
    rerenderKeepScroll();
    if (renamed && name) sayWith('machineNamed', { name });
    else say(renamed ? 'machineNameOff' : setup ? 'setupSaved' : 'setupOff');
  },
  /* The unit beside a lift's loads, picked: the lift's equipment is marked in it and kept on the lift, so every screen
     and the next session read it; the lift's blocks in the workout read their targets again in it, and a load already
     typed keeps the unit it was typed in. A mark is kept in the app's unit too, so the lift is on that unit's own
     weights whatever the app's or Your gym's unit (liftModelIn): a kg machine in a gym in lb is marked kg with the app
     in kg. Taken off when it matched the app's unit, the mark put the lift back on Your gym's lb plates, and no pick
     put it on kg's. */
  unitOpen(t) {
    const b = Number(t.dataset.b);
    if (state.draft && state.draft.ex[b]) openModal({ kind: 'unit', b });
  },
  liftUnit(t) {
    const d = state.draft;
    const b = d && d.ex[Number(t.dataset.b)];
    const e = b && state.exercises.find(x => x.id === b.exId);
    if (ui.modal && ui.modal.kind === 'unit') closeModal();
    if (!d || !b || !e) return;
    // The unit picked in the exercise's sheet. One the lift's weights are in already changes nothing: the unit it is
    // marked in on the machine it is on (model.ts EXIn), or the app's for a lift following it, with Your gym in that
    // unit or none set.
    const cur = EX(b.exId);
    const to: 'kg' | 'lb' =
      t.dataset.v === 'kg' || t.dataset.v === 'lb' ? t.dataset.v : liftU(cur) === 'kg' ? 'lb' : 'kg';
    const g = state.settings.gym;
    if (to === cur.unit || (!cur.unit && to === appU() && (!g || g.u === to))) return;
    /* On a machine, cable or Smith lift the unit is that machine's (machineU), read wherever the machine is in use
       (model.ts EXIn): kept beside those of the lift's other machines, each as its name is (nameMachine), whether or
       not a session is on it now, since a workout set aside, a session in Recently deleted or Undo can bring it back.
       The lift's own unit is set too, for a machine added after with none of its own, and for a phone not yet
       updated, which reads the lift's alone. */
    const on = onMachines(e) ? draftMachine(b.exId) : null;
    const key = on === NEW_MACHINE ? newMachineKey() : on;
    act(
      () => {
        e.unit = to;
        if (key) e.machineU = { ...(e.machineU || {}), [key]: to };
        /* A block not started reads its target again in the new unit; one with a set done keeps what it started
           with, as for a change of the app's unit, its words said again in the new unit, so the sets done at the
           load asked still count; an edit of a saved session reads nothing again of today's. */
        for (const x of d.ex)
          if (x.exId === b.exId) {
            if (!d.editingId && !x.sets.some(s => s.done)) refreshBlock(x);
            else blockWords(x);
          }
      },
      { core: true, undo: true }
    );
    rerenderKeepScroll();
    sayWith('liftUnit', { lift: itemName(b), unit: to });
  },
  /* A machine or cable lift's machine said to be loaded with a stack or plates, in the lift's sheet: kept for the machine
     it is on (Exercise.machineKind), read wherever that machine is in use (model.ts EXIn), never copied onto the lift.
     A machine with none picked reads the lift's own setting, Edit exercise's, so the other machines stay as they were,
     each kept as its name and unit are (nameMachine, liftUnit); an entry the same as the lift's own is no entry. The
     number typed is what is on the machine either way, so no set logged changes; as for its unit (liftUnit), a card not
     started reads its target again in the new steps, one with a set done, or in an edit, keeps its target in the new
     words. */
  liftKind(t) {
    const d = state.draft;
    const b = d && d.ex[Number(t.dataset.b)];
    const e = b && state.exercises.find(x => x.id === b.exId);
    if (ui.modal && ui.modal.kind === 'unit') closeModal();
    if (!d || !b || !e || !kindable(e)) return;
    const to: MachineKind = t.dataset.v === 'plates' ? 'plates' : 'stack';
    if (to === kindOf(EX(b.exId))) return;
    const on = draftMachine(b.exId);
    const key = on === NEW_MACHINE ? newMachineKey() : on;
    if (!key) return;
    act(
      () => {
        const next: Record<string, MachineKind> = { ...(e.machineKind || {}) };
        if (to !== kindOf(e)) next[key] = to;
        else delete next[key];
        if (Object.keys(next).length) e.machineKind = next;
        else delete e.machineKind;
        for (const x of d.ex)
          if (x.exId === b.exId) {
            if (!d.editingId && !x.sets.some(s => s.done)) refreshBlock(x);
            else blockWords(x);
          }
      },
      { core: true, undo: true }
    );
    rerenderKeepScroll();
    sayWith('liftLoading', { lift: itemName(b), plates: to === 'plates' });
  },
  bBackOff(t) {
    const d = state.draft,
      b = d?.ex[Number(t.dataset.b)];
    if (!d || !b || !backOffAsk(d, b)) return;
    act(() => refreshBlock(b, true), { inProgress: true, undo: true });
    rerenderKeepScroll();
    sayWith('backedOff', { lift: itemName(b) });
  },
  bCal(t) {
    const bi = Number(t.dataset.b);
    const d = state.draft;
    const b = d && d.ex[bi];
    if (!d || !b) return;
    const { w } = newSetLoad(b, d.date);
    openModal({
      kind: 'cal',
      b: bi,
      w: loadIn(EX(b.exId), w),
      at: '',
      pred: b.plan && isNum(+b.plan.rir) ? Math.min(CAL_PRED_MOST, Math.round(+b.plan.rir)) : 1,
      total: ''
    });
  },
  calSave() {
    const m = ui.modal;
    const d = state.draft;
    const sheet = m && m.kind === 'cal' ? m : null;
    const b = d && sheet && d.ex[sheet.b];
    if (!sheet || !b) {
      closeModal();
      return;
    }
    const ex = EX(b.exId);
    sheet.w = fieldText('calW');
    sheet.at = fieldText('calAt');
    sheet.pred = Number(fieldText('calPred'));
    sheet.total = fieldText('calTot');
    const pred = sheet.pred;
    const w = numIn(sheet.w),
      at = Math.round(numIn(sheet.at) ?? 0),
      tot = Math.round(numIn(sheet.total) ?? 0);
    const no = (err: string): void => {
      sheet.err = err;
      renderModal();
    };
    if (!ex.bw && !(w != null && w > 0)) return no('Enter the load.');
    if (ex.assist && w == null) return no('Enter the help.');
    if (!(at >= 1)) return no('Enter the rep you would normally have stopped at.');
    if (!(tot >= at)) return no('Total reps to failure should be at least the rep you would have stopped at.');
    if (tot > CAL_MOST) return no('That is more than 100 reps. Check the number.');
    act(
      () => {
        const { row } = rowForNew(b);
        // Typed in the lift's unit, which the sheet asks it in, and kept with it.
        setLoad(row, loadOut(ex, kg(ex, w || 0)), liftU(ex), 'me');
        Object.assign(row, { r: tot, rir: 0, done: true, cal: { at, pred } });
      },
      { inProgress: true }
    );
    closeModal();
    rerenderKeepScroll();
    const left = tot - at;
    sayWith('calibrated', { left, called: pred });
  },
  bMax(t) {
    const bi = Number(t.dataset.b);
    const b = state.draft && state.draft.ex[bi];
    if (!b) return;
    openModal({ kind: 'max', exId: b.exId, b: bi });
  },
  maxSave() {
    const m = ui.modal;
    const e = m && m.kind === 'max' ? state.exercises.find(x => x.id === m.exId) : undefined;
    if (!e) {
      closeModal();
      return;
    }
    const n = numIn(fieldText('maxVal'));
    // The lift as its sheet showed it: in the unit of the machine it is on (model.ts EXIn). The record is what is changed.
    const sh = EX(e.id);
    /* Saved as it was shown, it is kept as set, with its unit: one set in the other unit is shown as its match on this
       unit's equipment (liftMax), and saved as that match it would move with every switch of units. */
    if (e.maxLoad != null && n != null && String(numIn(fmtWOf(sh, liftMax(sh) ?? 0))) === String(n)) {
      closeModal();
      return;
    }
    if (n != null && n < 0) {
      say('loadZeroOrBlank');
      return;
    }
    closeModal();
    // Kept as entered, in the unit the field shows it in.
    act(
      () => {
        if (n != null && n > 0) {
          e.maxLoad = kg(sh, Math.min(n, liftU(sh) === 'lb' ? MAX_LOAD.lb : MAX_LOAD.kg));
          e.maxLoadU = liftU(sh);
        } else {
          delete e.maxLoad;
          delete e.maxLoadU;
        }
      },
      { core: true }
    );
    refreshEx(e.id);
    rerenderKeepScroll();
    const now = EX(e.id);
    if (now.maxLoad != null)
      sayWith('heaviestSet', { lift: now.name, load: `${fmtWOf(now, liftMax(now) ?? 0)} ${liftU(now)}` });
    else sayWith('heaviestNone', { lift: now.name });
  },
  bPlanMax(t) {
    const b = Number(t.dataset.b),
      x = state.draft?.ex[b];
    if (x) openModal({ kind: 'planMax', exId: x.exId, b });
  },
  planMaxSave() {
    const m = ui.modal;
    if (m?.kind !== 'planMax') return;
    const e = EX(m.exId),
      u = liftU(e),
      typed = fieldText('pmVal').trim(),
      w = typedMax(e, typed);
    if (w === undefined) {
      say('planMaxOver');
      return;
    }
    closeModal();
    // Saved as it was shown, it is not typed again: the max goes on from the rounds done at it.
    if (typed !== (planMaxShown(m.b) ?? '')) putPlanMax(e.id, w, u);
  },
  maxUse(t) {
    const d = state.draft,
      b = d?.ex[Number(t.dataset.b)],
      w = d && b ? maxOffer(d, b) : null;
    if (!b || w == null) return;
    const e = EX(b.exId),
      u = liftU(e);
    putPlanMax(e.id, w, u);
  },
  goalOpen(t) {
    openModal({ kind: 'goal', exId: t.dataset.ex || '' });
  },
  goalSave() {
    const m = ui.modal;
    const e = m && m.kind === 'goal' ? state.exercises.find(x => x.id === m.exId) : undefined;
    if (!e) {
      closeModal();
      return;
    }
    const w = numIn(fieldText('goalW')),
      r = Math.round(numIn(fieldText('goalR')) ?? NaN);
    if (!(r >= 1 && r <= LIMITS.goalReps)) {
      sayWith('goalRepsRange', { most: LIMITS.goalReps });
      return;
    }
    if (w == null && !e.bw) {
      say('enterLoad');
      return;
    }
    if (w != null && w < 0) {
      say('loadZeroOrMore');
      return;
    }
    /* A load saved as it was shown is kept as set, with its unit: one set in the other unit is shown as its match on
       this unit's equipment. Any other is kept as entered, in the unit the field shows it in: the unit of the machine
       the lift is on (model.ts EXIn), as the sheet showed it. */
    const sh = EX(e.id);
    const was = e.goal;
    const same = !!was && w != null && String(numIn(fmtWOf(sh, loadReadOf(sh, was.w, e.goalU)))) === String(w);
    const goal = { w: same && was ? was.w : kg(sh, w || 0), r };
    const gu = same ? e.goalU : liftU(sh);
    act(
      () => {
        e.goal = goal;
        if (goal.w > 0 && gu) e.goalU = gu;
        else delete e.goalU;
      },
      { core: true, undo: true }
    );
    closeModal();
    rerenderKeepScroll();
    sayWith('goalSet', { goal: goalWords(EX(e.id), goal) });
  },
  goalClear() {
    const m = ui.modal;
    const e = m && m.kind === 'goal' ? state.exercises.find(x => x.id === m.exId) : undefined;
    if (!e) {
      closeModal();
      return;
    }
    act(
      () => {
        delete e.goal;
        delete e.goalU;
      },
      { core: true, undo: true }
    );
    closeModal();
    rerenderKeepScroll();
    say('goalRemoved');
  },
  bInc(t) {
    const b = state.draft && state.draft.ex[Number(t.dataset.b)];
    if (!b) return;
    openModal({ kind: 'inc', exId: b.exId, plan: b.plan });
  },
  incSave() {
    const m = ui.modal;
    const n = numIn(fieldText('incVal'));
    if (n == null || n < 0) {
      say('enterStep');
      return;
    }
    const sheet = m && m.kind === 'inc' ? m : null;
    const e = sheet && state.exercises.find(x => x.id === sheet.exId);
    if (!sheet || !e) {
      closeModal();
      return;
    }
    const box = document.getElementById('incHold');
    const hold = box instanceof HTMLInputElement && !box.disabled ? box.checked : !!e.hold;
    // Saved without typing, nothing changes: a lift with no step of its own keeps following its default (Your gym's rack,
    // say), and its own step stays as set, one set in the other unit too, shown as its match (stepReadIn). A number typed
    // is saved, even the one shown (review: typing 5 on a 5 and 2.5 rack did nothing); so is any other number.
    // The lift as its sheet showed it: in the unit of the machine it is on (model.ts EXIn). The record is what is changed.
    const sh = EX(e.id);
    const stepSet = sheet.typed || String(numIn(fmtWOf(sh, liftStep(sh, sheet.plan)))) !== String(n);
    closeModal();
    const holdSet = holdLift(e.id, hold);
    if (!stepSet) {
      if (holdSet) {
        rerenderKeepScroll();
        sayWith('weightHeld', { lift: e.name, on: hold });
      }
      return;
    }
    const inc = typedBoundOf(sh, n, LIMITS.step);
    // Kept as entered, in the unit the field shows it in; on every day of its plans (stepOnPlans).
    act(
      () => {
        e.inc = inc;
        if (inc > 0) e.incU = liftU(sh);
        else delete e.incU;
        stepOnPlans(state.routines, e.id, inc);
      },
      { core: true }
    );
    refreshEx(e.id);
    rerenderKeepScroll();
    sayWith('loadStep', { lift: e.name, step: `${fmtWOf(sh, inc)} ${liftU(sh)}` });
  },
  cardioNew() {
    openModal({ kind: 'cardio' });
  },
  cardioSave() {
    const min = numIn(fieldText('cMin'));
    if (min == null || min <= 0) {
      say('enterMinutes');
      return;
    }
    const date = fieldText('cDate') || today();
    const c = cleanCardio({
      id: uid(),
      date: isDate(date) ? date : today(),
      kind: fieldText('cKind'),
      min,
      hr: numIn(fieldText('cHr')),
      when: 'solo',
      note: fieldText('cNote').slice(0, LIMITS.cardioNote).trim(),
      dist: distIn(fieldText('cDist'))
    });
    closeModal();
    act(() => {
      state.cardio.push(c);
    });
    rerenderKeepScroll();
    say('cardioLogged');
  },
  bMenu(t) {
    openModal({ kind: 'bmenu', b: Number(t.dataset.b) });
  },
  bQuick(t) {
    openModal({ kind: 'quick', b: Number(t.dataset.b), text: '' });
  },
  // A lift's name, wherever it is listed.
  liftOpen(t) {
    const exId = t.dataset.ex;
    if (exId) openModal({ kind: 'exhist', exId });
  },
  bHist(t) {
    const b = state.draft && state.draft.ex[Number(t.dataset.b)];
    if (b) openModal({ kind: 'exhist', exId: b.exId });
  },
  // The editor's muscle pickers already name the muscles; the figure is there on request (V: not both at once).
  exBodyTog() {
    ui.exBody = !ui.exBody;
    renderModal();
  },
  bMus(t) {
    const b = state.draft && state.draft.ex[Number(t.dataset.b)];
    if (b) openModal({ kind: 'exMus', exId: b.exId });
  },
  qFill() {
    const m = ui.modal;
    if (!m || m.kind !== 'quick') return;
    const d = state.draft;
    const b = d && d.ex[m.b];
    if (!b) return;
    const txt = fieldText('qTxt').trim();
    m.text = txt;
    if (!txt) {
      m.err = 'Type at least one set.';
      renderModal();
      return;
    }
    // Reps typed alone take the load the row they go in shows, one to be added included.
    const to = newSetLoad(b, d.date);
    const got = parseSets(txt, EX(b.exId), to.w, null, rirScale() === 'rpe', to.u);
    if (got) {
      // The text is the rows' now, so a question about one of them keeps no sheet under it.
      m.dirty = false;
      const filled = fillSets(m.b, got);
      const now = ui.modal;
      if (!(now && now.kind === 'confirm')) {
        closeModal();
        rerenderKeepScroll();
        sayWith('setsFilledDone', filled);
      }
      return;
    }
    m.err = `Could not read that. Try the pattern 225x5, 5, 4${rirScale() === 'spare' ? '' : rirScale() === 'rpe' ? ' rpe 9' : ' rir 1'}.`;
    renderModal();
  },
  bNote(t) {
    const bi = Number(t.dataset.b);
    const b = state.draft && state.draft.ex[bi];
    if (!b) return;
    openModal({ kind: 'note', bi, title: `Note: ${itemName(b)}`, text: b.note || '' });
  },
  noteSave() {
    const m = ui.modal;
    const ta = document.getElementById('mNote');
    const d = state.draft;
    if (!m || m.kind !== 'note' || !(ta instanceof HTMLTextAreaElement) || !d) return;
    const b = d.ex[m.bi];
    // Read before the sheet closes: the machine's fields, on a machine lift's note.
    const named = document.getElementById('mcName') ? lineOf('mcName', LIMITS.name) : null;
    const setup = lineOf('mcSet', LIMITS.machineSet);
    act(
      () => {
        if (b) b.note = within(ta.value, b.note || '', LIMITS.note).trim();
      },
      { inProgress: true }
    );
    closeModal();
    // The machine named or set here is kept with the machine, an Undo step of its own, as the Machine sheet keeps it.
    const e = b && state.exercises.find(x => x.id === b.exId);
    const k = b && named != null ? draftMachine(b.exId) : null;
    const key = k === NEW_MACHINE ? newMachineKey() : k;
    if (e && b && k && key && named != null) {
      // Another machine's name: asked in the machine's own sheet, the note saved.
      const taken =
        named.toLowerCase() === (machineName(e.id, k) || '').toLowerCase() ? null : machineNamed(e.id, named, k);
      if (taken) {
        rerenderKeepScroll();
        openModal({ kind: 'machine', b: m.bi, naming: k, taken, name: named, setup });
        return;
      }
      const renamed = ((e.machines && e.machines[key]) || '') !== named,
        reset = ((e.machineSet && e.machineSet[key]) || '') !== setup;
      if (renamed || reset) {
        act(
          () => {
            if (renamed) nameMachine(e, key, named);
            if (reset) setMachine(e, key, setup);
          },
          { core: true, undo: true }
        );
        rerenderKeepScroll();
        // Says what changed: the name, or else the setup alone.
        if (renamed && named) sayWith('machineMachineNamed', { name: named });
        else say(renamed ? 'machineNameOff' : setup ? 'setupSaved' : 'setupOff');
        return;
      }
    }
    rerenderKeepScroll();
  }
};
