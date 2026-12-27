/* Routines' taps: a ready-made
   routine picked (on a first run, in place of the starter), a new routine,
   and the update a finished session offers its routine day. Each change to
   the log goes through `act`. */

import { LIMITS } from './records';
import { uid } from './util';
import {
  DEFAULT_PLAN,
  dropStarter,
  fixSupersets,
  onWeekdays,
  routineEmpty,
  routineFromTemplate,
  routineSig,
  trainOn,
  weekLong,
  workoutPlaces
} from './routines';
import type { Routine } from './types';
import type { NewRoutine } from './routines';
import { starterSigs } from './normalize';
import { activeRoutine, EX } from './live';
import { showTab, state, ui } from './store';
import { act } from './act';
import { nameTaken } from './display';
import { profApplyList } from './settings';
import { closeModal, openModal, render, renderModal, rerenderKeepScroll } from './page';
import { say, sayWith } from './toast';
import type { Tap } from './workstate';
import { pageTo } from './frame';

/** A new routine's days, laid out as Build my own's (three training days and no rest would plan 7 sessions a week): 1 is a rest day. */
const NEW_DAYS = [0, 1, 0, 1, 0, 1, 1] as const;

/* A ready-made routine as first made has no superset links; it is given the
   empty one normalize() gives every item, so it joins the log whole (beside
   its only use, so the engine's coverage of routines.ts counts only what the
   engine runs). */
/** A routine as first made, its items given the empty superset link, so it can join the log. */
const fullRoutine = (r: NewRoutine): Routine => ({
  ...r,
  days: r.days.map(d => ({ ...d, items: d.items.map(it => ({ ...it, ss: null })) }))
});

/** Makes a new routine named nm, or names an existing empty one (other than the one in use), rather than stacking another blank one. */
function rNewDo(nm: string): void {
  const blank = state.routines.find(r => routineEmpty(r) && r.id !== state.activeRoutineId);
  if (blank) {
    act(
      () => {
        blank.name = nm || blank.name;
      },
      { core: true }
    );
    ui.bRoutine = blank.id;
    render();
    say('emptyReused');
    return;
  }
  const r: Routine = {
    id: uid(),
    name: nm || 'New Routine',
    schedule: 'cycle',
    days: NEW_DAYS.map(x => ({ id: uid(), name: x ? 'Rest' : 'Training Day', rest: !!x, items: [] }))
  };
  act(
    () => {
      state.routines.push(r);
    },
    { core: true }
  );
  ui.bRoutine = r.id;
  render();
}

/** Adds a ready-made routine: the active one on a first run, in the untouched starter's place, or one more on Plan. */
function addReady(r0: NewRoutine, from: string | undefined): void {
  const r = fullRoutine(r0);
  closeModal();
  // The same template added again, unchanged, is opened rather than duplicated.
  const same = state.routines.find(x => routineSig(x) === routineSig(r));
  if (from === 'welcome') {
    let pa: ReturnType<typeof profApplyList> = [];
    act(
      () => {
        // First run: the untouched starter routine is replaced by the pick, not
        // kept beside it. A routine with sessions logged against it always stays.
        if (same) state.activeRoutineId = same.id;
        else {
          state.routines = dropStarter(state.routines, state.sessions, starterSigs());
          state.routines.push(r);
          state.activeRoutineId = r.id;
        }
        // Your training, set in this sheet, applied as its Apply does (else Strength set here leaves the pick's plans as they were, and Settings then offers to apply it).
        pa = profApplyList(activeRoutine());
        for (const x of pa) Object.assign(x.it, x.ch);
        state.settings.onboarded = true;
      },
      { core: true }
    );
    ui.todayDay = null;
    showTab('today');
    pageTo(0);
    render();
    /* The few words V approved (2026-11-25). What the pick set beside the routine is not said here: Your training's
       reps, reps in reserve and rest are on each lift, and the weekly targets follow the plan. */
    sayWith('routineReady', { name: r.name });
    // No bodyweight note over this message: Today's bodyweight card asks just below it.
    return;
  }
  if (same) {
    ui.bRoutine = same.id;
    render();
    say('routineSame');
    return;
  }
  act(
    () => {
      state.routines.push(r);
    },
    { core: true }
  );
  ui.bRoutine = r.id;
  render();
  sayWith('routineAdded', { name: r.name });
}

/** Routines' taps, by data-act. */
export const ROUTINE_ACTS: Readonly<Record<string, (t: Tap) => void>> = {
  obSample() {
    openModal({ kind: 'templates', from: 'welcome' });
  },
  // The fold in the first-run routine picker: its own state, so a re-render keeps it open.
  obProfTog() {
    ui.obProf = !ui.obProf;
    rerenderKeepScroll();
  },
  tplPick(t) {
    const m = ui.modal;
    const from = m && m.kind === 'templates' ? m.from : 'plan';
    const k = t.dataset.k || '';
    const r = routineFromTemplate(k);
    if (!r) return;
    if (weekLong(r)) openModal({ kind: 'whenTrain', k, from, on: workoutPlaces(r) });
    else addReady(r, from);
  },
  whenDay(t) {
    const m = ui.modal,
      d = +(t.dataset.d || 0);
    if (!m || m.kind !== 'whenTrain') return;
    m.on = m.on.includes(d) ? m.on.filter(x => x !== d) : [...m.on, d];
    renderModal();
  },
  whenSet() {
    const m = ui.modal;
    const r = m && m.kind === 'whenTrain' ? routineFromTemplate(m.k) : null;
    if (m && m.kind === 'whenTrain' && r) addReady(onWeekdays(r, m.on), m.from);
  },
  whenAny() {
    const m = ui.modal;
    const r = m && m.kind === 'whenTrain' ? routineFromTemplate(m.k) : null;
    if (m && m.kind === 'whenTrain' && r) addReady(r, m.from);
  },
  rNew() {
    openModal({ kind: 'routineNew' });
  },
  rNewSave() {
    const el = document.getElementById('rNewName');
    const nm = (el instanceof HTMLInputElement ? el.value : '').slice(0, LIMITS.name).trim();
    if (!nm) {
      say('nameTheRoutine');
      return;
    }
    if (nameTaken(nm)) {
      say('routineNameTaken');
      return;
    }
    closeModal();
    rNewDo(nm);
  },
  rTemplate() {
    openModal({ kind: 'templates', from: 'plan' });
  },
  applyUpd() {
    const m = ui.modal;
    const u = m && m.kind === 'recap' ? m.upd : null;
    closeModal();
    if (!u) return;
    const R = state.routines.find(r => r.id === u.rid);
    const day = R && R.days.find(x => x.id === u.dayId);
    if (!day) {
      say('dayGone');
      return;
    }
    // The workout it was done as: the day's second, or its first, so an exercise added in the second goes into the second.
    const pm = u.part === 2;
    const mine = (i: { pm?: true | undefined }): boolean => !!i.pm === pm;
    act(
      () => {
        // At the plan it was done at.
        for (const x of u.swap) {
          const it = day.items.find(i => i.exId === x.from && mine(i));
          if (it) {
            // Lines of reps, and an all-out last set, are nothing a hold can be done for, nor the other way round.
            if (!!EX(x.from).timed !== !!EX(x.to).timed) {
              delete it.sp;
              delete it.out;
            }
            it.exId = x.to;
            if (x.vr) it.vr = x.vr;
            else delete it.vr;
            if (x.plan) {
              Object.assign(it, x.plan);
              if (x.plan.jump == null) delete it.jump;
            }
          }
        }
        // A session's plan is whole; the default under it only fills what the type allows to be missing, as normalize would.
        for (const x of u.add)
          if (!day.items.some(i => i.exId === x.exId && mine(i)))
            day.items.push({
              ...DEFAULT_PLAN,
              ...x.plan,
              uid: uid(),
              exId: x.exId,
              ss: null,
              ...(pm ? { pm: true as const } : {}),
              ...(x.vr ? { vr: x.vr } : {})
            });
        // Each superset kept: its exercises side by side, in the order done, under one link.
        for (const ids of u.ss || []) {
          const its = ids.flatMap(id => day.items.filter(i => i.exId === id && mine(i)).slice(0, 1));
          if (its.length < 2) continue;
          const at = Math.min(...its.map(i => day.items.indexOf(i)));
          day.items = day.items.filter(i => !its.includes(i));
          day.items.splice(at, 0, ...its);
          const g = uid();
          for (const i of its) i.ss = g;
        }
        fixSupersets(day.items);
        if (day.items.length) Object.assign(day, trainOn(day));
      },
      { core: true, undo: true }
    );
    render();
    sayWith('dayUpdated', { day: u.dayName });
  }
};
