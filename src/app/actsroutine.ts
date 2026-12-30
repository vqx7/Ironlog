/* Routines' taps: a ready-made one picked (on a first run, in place of the starter), a new one built, one of the
   lifter's used, renamed, copied or deleted, and what is done to its days: moved, copied, set aside, added and taken
   out (days.ts). Each change to the log goes through `act`. */

import { act, toTrash } from './act';
import { addDay, copyDay, dayRoom, daysNamed, dropDay, orderDays, placeDay, restDay, setRest, spread } from './days';
import { curRoutineB, nameTaken } from './display';
import { pageTo } from './frame';
import { activeRoutine } from './live';
import type { Modal } from './modals';
import { plainTemplate, starterSigs } from './normalize';
import { confirmBox, openModal, render, renderModal, rerenderKeepScroll, sheetBack, closeSheets } from './page';
import { pageDragEnd } from './pagedrag';
import { showDay } from './plan';
import { LIMITS, TRASH_DAYS } from './records';
import {
  dayLabel,
  dropStarter,
  MAX_DAYS,
  onWeekdays,
  routineEmpty,
  routineFromTemplate,
  routineSig,
  weekLong,
  workoutPlaces
} from './routines';
import type { NewRoutine } from './routines';
import { profApplyList } from './settraining';
import { dayAt, nameFor } from './sheetsplan';
import { showTab, state, ui } from './store';
import type { State } from './store';
import { say, sayWith } from './toast';
import type { Day, Routine } from './types';
import { count, uid, WEEK_DAYS } from './util';
import { dragDrop } from './view';
import type { SortableEnd } from './view';
import type { Tap } from './workstate';
import { openSettings } from './settings';

/** The workouts a week "Build Your Own" starts with. */
const NEW_WORKOUTS = 3;

/* A ready-made routine as first made has no superset links; it is given the
   empty one normalize() gives every item, so it joins the log whole (beside
   its only use, so the engine's coverage of routines.ts counts only what the
   engine runs). */
/** A routine as first made, its items given the empty superset link, so it can join the log. */
const fullRoutine = (r: NewRoutine): Routine => ({
  ...r,
  days: r.days.map(d => ({ ...d, items: d.items.map(it => ({ ...it, ss: null })) }))
});

/* The three changes below are made to the log they are given, inside `act` by their caller: one Undo step and one
   save for whatever the tap changed with them. */
/** Puts a routine in the log and shows it in Plan: in place of one still empty and never used, rather than stacking another blank one. */
function putRoutine(log: State, r: Routine): void {
  const blank = log.routines.find(
    x => routineEmpty(x) && x.id !== log.activeRoutineId && !log.sessions.some(s => s.routineId === x.id)
  );
  if (blank) Object.assign(blank, r, { id: blank.id });
  else log.routines.push(r);
  ui.bRoutine = blank ? blank.id : r.id;
}
/** Puts the routine in use, and Today and Plan on it. */
function useRoutine(log: State, id: string): void {
  log.activeRoutineId = id;
  ui.bRoutine = id;
  ui.dayFocus = undefined;
  ui.todayDay = null;
}

/** On a first run, puts a routine in place of the starter nobody chose; one with workouts logged against it always stays. */
function firstRoutine(log: State, r: Routine, kept?: Routine): void {
  if (!kept) {
    log.routines = dropStarter(log.routines, log.sessions, starterSigs());
    log.routines.push(r);
  }
  useRoutine(log, kept ? kept.id : r.id);
  log.settings.onboarded = true;
}
/** Uses a ready-made routine: on a first run in the untouched starter's place; on Plan, the one before moves to the lifter's others. The same one picked again, unchanged, is used rather than kept twice. */
function useReady(r0: NewRoutine, from: string | undefined): void {
  const r = fullRoutine(r0),
    same = state.routines.find(x => routineSig(x) === routineSig(r)),
    first = from === 'welcome';
  closeSheets();
  act(
    () => {
      if (first) {
        firstRoutine(state, r, same);
        // Your training, where it is set, applied as its Apply does (else Strength set there leaves the pick's plans as they were, and Settings then offers to apply it).
        for (const x of profApplyList(activeRoutine())) Object.assign(x.it, x.ch);
        return;
      }
      if (!same) state.routines.push(r);
      useRoutine(state, same ? same.id : r.id);
    },
    { core: true, undo: !first }
  );
  /* The few words V approved (2026-11-25). What the pick set beside the routine is not said here: Your training's
     reps, reps in reserve and rest are on each lift, and the weekly targets follow the plan. */
  if (first) showTab('today');
  pageTo(0);
  render();
  if (first) sayWith('routineReady', { name: r.name });
  else sayWith('routineUsed', { name: r.name });
}

/* ---------- the days ---------- */

/** A change to the routine Plan shows, the page and the sheet drawn again; with an Undo step where a message offers it (docs/RULES.md U). */
function change(f: (R: Routine) => void, undo = true): void {
  act(() => f(curRoutineB()), { core: true, ...(undo ? { undo: true } : {}) });
  ui.todayDay = null;
  rerenderKeepScroll();
}
/** Opens a day a change made or moved, once its sheets are closed. */
function showChanged(id: string): void {
  closeSheets();
  showDay(id);
}
/** What an input of the open sheet holds. */
const typed = (id: string): string => {
  const el = document.getElementById(id);
  return el instanceof HTMLInputElement || el instanceof HTMLSelectElement ? el.value.trim() : '';
};
/** A day of Plan held by its title and let go among the workouts (screens.ts): they stand in the order they were dropped. */
export function dayDropped(evt: SortableEnd): void {
  const ids = [...document.querySelectorAll<HTMLElement>('#dayList > .pd')].map(el => el.dataset.did ?? ''),
    id = evt.item.dataset.did ?? '';
  pageDragEnd(evt.item);
  setTimeout(() => {
    dragDrop();
    if (evt.oldDraggableIndex === evt.newDraggableIndex) return;
    change(R => orderDays(R, ids));
    const at = dayAt(id);
    if (at) sayWith('dayIsNow', { day: at.d.name, place: dayLabel(at.R, at.i) });
  }, 0);
}
/** A day's name typed in its options, kept as the field is left; an empty one keeps the name it had. */
export function dayNamed(id: string, v: string): void {
  const name = v.trim().slice(0, LIMITS.name),
    at = dayAt(id);
  if (!at) return;
  if (!name) say('nameIt');
  else if (name !== at.d.name)
    act(
      () => {
        const d = dayAt(id)?.d;
        if (d) d.name = name;
      },
      { core: true }
    );
  rerenderKeepScroll();
}
/** Puts a new day in the routine shown and opens it. */
function newDay(d: Day, at: number): void {
  let i = -1;
  change(R => {
    i = addDay(R, d, at);
  });
  if (i < 0) return;
  showChanged(d.id);
  sayWith('dayPut', { day: d.name, place: dayLabel(curRoutineB(), i) });
}

/* ---------- a new routine ---------- */

/** What is typed in "Build Your Own" so far, kept before the sheet is drawn with more or fewer names. */
function keepNames(m: Extract<Modal, { kind: 'routineNew' }>): string[] {
  const at = (k: string): string => document.querySelector<HTMLInputElement>(`#modal [data-nb="${k}"]`)?.value ?? '';
  m.name = at('name');
  return m.names.map((_, k) => at(String(k)));
}

/** Routines' taps, by data-act. */
export const ROUTINE_ACTS: Readonly<Record<string, (t: Tap) => void>> = {
  /* ---------- picking one ---------- */
  rTemplate() {
    openModal({ kind: 'templates', from: 'plan' });
  },
  tplDays(t) {
    const m = ui.modal?.kind === 'templates' ? ui.modal : null;
    if (!m) return;
    m.days = Number(t.dataset.n);
    renderModal();
  },
  tplPick(t) {
    const m = ui.modal?.kind === 'templates' ? ui.modal : null,
      k = t.dataset.k || '',
      r = routineFromTemplate(k);
    if (r)
      openModal({
        kind: 'whenTrain',
        k,
        from: m ? m.from : 'welcome',
        on: weekLong(r) ? workoutPlaces(r) : [],
        back: m
      });
  },
  whenDay(t) {
    const d = Number(t.dataset.d),
      own = ui.modal?.kind === 'routineNew' ? ui.modal : null,
      m = ui.modal?.kind === 'whenTrain' ? ui.modal : null;
    if (own) {
      const names = keepNames(own),
        k = own.on.filter(x => x < d).length;
      if (own.on.includes(d)) names.splice(k, 1);
      else names.splice(k, 0, '');
      own.names = names;
    }
    const s = own ?? m;
    if (!s) return;
    s.on = s.on.includes(d) ? s.on.filter(x => x !== d) : [...s.on, d];
    renderModal();
  },
  whenSet() {
    const m = ui.modal?.kind === 'whenTrain' ? ui.modal : null,
      r = m && routineFromTemplate(m.k);
    if (m && r) useReady(onWeekdays(r, m.on), m.from);
  },
  whenAny() {
    const m = ui.modal?.kind === 'whenTrain' ? ui.modal : null,
      r = m && routineFromTemplate(m.k);
    if (m && r) useReady(r, m.from);
  },
  /* ---------- building one ---------- */
  rNew() {
    const m = ui.modal?.kind === 'templates' ? ui.modal : null,
      on = spread(NEW_WORKOUTS);
    openModal({
      kind: 'routineNew',
      from: m ? m.from : 'welcome',
      name: '',
      weekly: true,
      on,
      names: on.map(() => ''),
      back: m
    });
  },
  whenKind(t) {
    const m = ui.modal?.kind === 'routineNew' ? ui.modal : null;
    if (!m) return;
    const names = keepNames(m);
    m.weekly = t.dataset.v === 'weekly';
    m.names = names;
    m.on = spread(names.length);
    renderModal();
  },
  whenCount(t) {
    const m = ui.modal?.kind === 'routineNew' ? ui.modal : null,
      n = Number(t.dataset.n);
    if (!m) return;
    const names = keepNames(m);
    m.names = Array.from({ length: n }, (_, k) => names[k] ?? '');
    m.on = spread(n);
    renderModal();
  },
  rNewSave() {
    const m = ui.modal?.kind === 'routineNew' ? ui.modal : null;
    if (!m) return;
    const names = keepNames(m).map((v, k) => v.trim() || nameFor(k)),
      name = m.name.trim();
    if (name && nameTaken(name)) {
      say('routineNameTaken');
      return;
    }
    const r: Routine = {
      id: uid(),
      name: name || 'My Routine',
      schedule: m.weekly ? 'weekly' : 'cycle',
      days: daysNamed(
        names,
        [...m.on].sort((a, b) => a - b)
      )
    };
    closeSheets();
    act(
      () => {
        if (m.from === 'welcome') firstRoutine(state, r);
        else putRoutine(state, r);
      },
      { core: true, undo: m.from !== 'welcome' }
    );
    ui.dayFocus = undefined;
    showTab('program');
    pageTo(0);
    render();
    say('addToFirstDay');
  },
  /* ---------- one of the lifter's ---------- */
  routineOpen(t) {
    openModal({ kind: 'routine', id: t.dataset.id || '' });
  },
  rShow(t) {
    closeSheets();
    ui.bRoutine = t.dataset.id;
    ui.dayFocus = undefined;
    pageTo(0);
    render();
  },
  rActive(t) {
    const r = state.routines.find(x => x.id === t.dataset.id);
    if (!r) return;
    act(() => useRoutine(state, r.id), { core: true, undo: true });
    closeSheets();
    pageTo(0);
    render();
    sayWith('routineUsed', { name: r.name });
  },
  renameOpen(t) {
    const of = t.dataset.of;
    if (of === 'routine' || of === 'day' || of === 'pm') openModal({ kind: 'rename', of, id: t.dataset.id || '' });
  },
  renameSave() {
    const m = ui.modal?.kind === 'rename' ? ui.modal : null,
      v = typed('rnmName').slice(0, LIMITS.name);
    if (!m) return;
    if (!v && m.of !== 'pm') {
      say('nameIt');
      return;
    }
    if (m.of === 'routine' && nameTaken(v, m.id)) {
      say('routineNameTaken');
      return;
    }
    act(
      () => {
        const r = state.routines.find(x => x.id === m.id),
          d = dayAt(m.id)?.d;
        if (m.of === 'routine' && r) r.name = v;
        if (m.of === 'day' && d) d.name = v;
        // A second workout with no name of its own has the day's, with a 2.
        if (m.of === 'pm' && d) {
          if (v) d.pmName = v;
          else delete d.pmName;
        }
      },
      { core: true }
    );
    rerenderKeepScroll();
    sheetBack();
  },
  rDup(t) {
    const src = state.routines.find(x => x.id === t.dataset.id);
    if (!src) return;
    // A deep copy, fields this build does not know included, with new ids throughout.
    const r: Routine = {
      ...structuredClone(src),
      id: uid(),
      name: `${src.name} (copy)`,
      days: src.days.map(d => ({ ...copyDay(d), rest: d.rest }))
    };
    act(
      () => {
        state.routines.push(r);
      },
      { core: true, undo: true }
    );
    closeSheets();
    ui.bRoutine = r.id;
    ui.dayFocus = undefined;
    pageTo(0);
    render();
    sayWith('routineCopied', { name: src.name });
  },
  rDel(t) {
    const R = state.routines.find(x => x.id === t.dataset.id),
      next = state.routines.find(x => x.id !== R?.id);
    if (!R || !next) return;
    const used = R.id === state.activeRoutineId;
    // The log may be read again while the question is open (another phone, another tab): the routine is found by its id.
    const held = (): Routine | undefined => state.routines.find(r => r.id === R.id);
    confirmBox(
      `Delete ${R.name}?`,
      `${used ? `**${next.name}** takes its place. ` : ''}Your workouts are kept. ${plainTemplate(R) ? 'It can be picked again under **+ Routine**.' : `The routine stays in **Recently Deleted** for ${TRASH_DAYS} days.`}`,
      'Delete Routine',
      () => {
        const done = act(
          () => {
            const at = held();
            if (at) toTrash('routine', at);
            state.routines = state.routines.filter(r => r.id !== R.id);
            if (state.activeRoutineId === R.id) state.activeRoutineId = next.id;
          },
          { core: true, check: () => !!held() && state.routines.length >= 2, undo: true }
        );
        closeSheets();
        if (done && ui.bRoutine === R.id) ui.bRoutine = state.activeRoutineId;
        render();
        if (done) say('routineDeleted');
      },
      true
    );
  },
  /* ---------- its schedule ---------- */
  schedOpen() {
    openModal({ kind: 'sched' });
  },
  schedKind(t) {
    const v = t.dataset.v === 'weekly' ? 'weekly' : 'cycle',
      R = curRoutineB();
    if (v === R.schedule) return;
    if (v === 'weekly' && R.days.length > WEEK_DAYS) {
      sayWith('weekdaysNeedSeven', { days: WEEK_DAYS, over: R.days.length - WEEK_DAYS });
      return;
    }
    change(r => {
      if (v === 'weekly') while (r.days.length < WEEK_DAYS) r.days.push(restDay());
      // A cycle has no second workouts: a day's two become one, its exercises kept in order.
      else
        for (const d of r.days) {
          delete d.pmName;
          for (const it of d.items) delete it.pm;
        }
      r.schedule = v;
    });
    say(v === 'weekly' ? 'daysPinned' : 'daysCycle');
  },
  /** A cycle's day a place earlier or later. */
  dMove(t) {
    const i = Number(t.dataset.i);
    change(R => placeDay(R, i, i + Number(t.dataset.by)), false);
  },
  dAddRest() {
    change(R => addDay(R, restDay(), -1));
    sayWith('restDayAdded', { n: curRoutineB().days.length });
  },
  /* ---------- a day ---------- */
  dayOpts(t) {
    openModal({ kind: 'dayOpts', id: t.dataset.id || '' });
  },
  restOpen(t) {
    openModal({ kind: 'restDay', id: t.dataset.id || '' });
  },
  dayOrder(t) {
    openModal({ kind: 'dayOrder', id: t.dataset.id || '' });
  },
  dayPlace(t) {
    openModal({ kind: 'dayPlace', id: t.dataset.id || '', ...(t.dataset.copy ? { copy: true as const } : {}) });
  },
  dayPlaced(t) {
    const m = ui.modal?.kind === 'dayPlace' ? ui.modal : null,
      at = m && dayAt(m.id),
      j = Number(t.dataset.i);
    if (!m || !at) return;
    if (m.copy) {
      newDay(copyDay(at.d), j);
      return;
    }
    change(R => placeDay(R, at.i, j));
    showChanged(at.d.id);
    sayWith('dayIsNow', { day: at.d.name, place: dayLabel(at.R, j) });
  },
  dayRest(t) {
    const at = dayAt(t.dataset.id || '');
    if (!at) return;
    change(() => setRest(at.d, true));
    closeSheets();
    sayWith('nowRestDay', { day: at.d.name });
  },
  dayTrain(t) {
    const at = dayAt(t.dataset.id || '');
    if (!at) return;
    change(() => setRest(at.d, false));
    showChanged(at.d.id);
    sayWith('trainingAgain', { day: dayLabel(at.R, at.i) });
  },
  dDel(t) {
    const at = dayAt(t.dataset.id || '');
    if (!at) return;
    const id = at.d.id,
      rest = at.d.rest && !at.d.items.length;
    /* Read again by id when confirmed: a sync while the question is open
       replaces the log, and changing the old objects would be lost. */
    const go = (): void => {
      const now = dayAt(id);
      if (!now) {
        say('dayChangedElsewhere');
        rerenderKeepScroll();
        return;
      }
      change(R => dropDay(R, now.i));
      if (!rest) closeSheets();
      sayWith('dayRemoved', { day: rest ? dayLabel(now.R, now.i) : now.d.name });
    };
    if (at.d.items.length)
      confirmBox(
        `Delete ${at.d.name}?`,
        `Its ${count(at.d.items.length, 'exercise')} ${at.d.items.length > 1 ? 'go' : 'goes'} with it. Your past workouts stay.`,
        'Delete Day',
        go,
        true
      );
    else go();
  },
  addDayOpen(t) {
    const R = curRoutineB();
    if (R.schedule === 'cycle' && !dayRoom(R)) {
      sayWith('daysFull', { n: MAX_DAYS });
      return;
    }
    openModal({ kind: 'addDay', at: t.dataset.i ? Number(t.dataset.i) : undefined });
  },
  addDayGo(t) {
    const v = t.dataset.v,
      at = Number(typed('adDay') || -1),
      name = typed('adName').slice(0, LIMITS.name);
    if (v === 'ready' || v === 'copy') openModal({ kind: 'dayFrom', v, at, name });
    else newDay({ id: uid(), name: name || 'Workout', rest: false, items: [] }, at);
  },
  dayFromGo(t) {
    const m = ui.modal?.kind === 'dayFrom' ? ui.modal : null,
      i = Number(t.dataset.i);
    if (!m) return;
    const src =
      m.v === 'ready'
        ? routineFromTemplate(t.dataset.r || '')?.days[i]
        : state.routines.find(r => r.id === t.dataset.r)?.days[i];
    if (!src) return;
    const d = copyDay(src);
    if (curRoutineB().schedule === 'cycle') {
      delete d.pmName;
      for (const it of d.items) delete it.pm;
    }
    newDay(m.name ? { ...d, name: m.name } : d, m.at);
  },
  /* ---------- its sets ---------- */
  pvolOpen() {
    openModal({ kind: 'planSets' });
  },
  bandsGo() {
    closeSheets();
    openSettings('targets');
  }
};

/** A weekday's workout picked in "Schedule": the one there and the one picked change places; Rest sets the one there aside. */
export function weekdayPicked(i: number, id: string): void {
  const R = curRoutineB(),
    d = R.days[i],
    j = R.days.findIndex(x => x.id === id);
  if (!d) return;
  if (!id) {
    change(() => setRest(d, true));
    sayWith('nowRestDay', { day: d.name });
    return;
  }
  const pick = R.days[j];
  if (!pick) return;
  change(r => {
    placeDay(r, j, i);
    setRest(pick, false);
  });
  sayWith('dayIsNow', { day: pick.name, place: dayLabel(R, i) });
}
