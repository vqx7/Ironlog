/* The page's draw: every tab by its screen, what goes before a draw (the
   drags and the charts taken down) and after it (each mounted
   again), the drags that move a tab's sections and a day's exercises, the arrow keys on a
   section's handle, and the table of every sheet by its kind
   with what closing each does. It knows every screen, so the page (page.ts)
   is given its draw and its sheets at start instead of importing them. */

import { bwSheet } from './bwnudge';
import { picSheet } from './notepics';
import type { TemplateResult } from 'lit-html';
import { awayFrom, sessionShown, showTab, state, ui } from './store';
import type { Page } from './store';
import { act } from './act';
import { unpark } from './park';
import { DRAG_MS, drawScreen, drawing, dragDrop, dragStart } from './view';
import { mountHeld, mountSections, moveSection, sectionsPage } from './editsections';
import { applyTheme, render, renderModal, setSaveState } from './page';
import type { Sheets } from './page';
import { stopTimer, wakeOff } from './timer';
import { killCharts, mountCharts, mountLiftChart, mountMuscleChart } from './graphs';
import { drawWeekBar } from './week';
import { B3, mount3D } from './map';
import { viewToday } from './today';
import { daysPage, obActive } from './firstpage';
import { trashSheet, viewHistory } from './history';
import { settingsPage, viewSettings } from './settings';
import { dayDropped } from './actsroutine';
import { dropItem, dropLib, viewProgram } from './plan';
import { viewDash } from './stats';
import { viewWorkout, workoutFullDraw } from './workout';
import { checkinSheet, wkmenuSheet } from './workmenu';
import { mountBlockDrag } from './workdrag';
import { HOLD_MS, HOLD_PX, holdStart, pageDragStart, pageDragStop } from './pagedrag';
import { calSheet } from './calendar';
import { acctSheet, fbInboxSheet, fbSheet, menuSheet, photoSheet } from './sheetsaccount';
import { acctClosed } from './account';
import { captchaMount } from './captcha';
import { guideSheet } from './guide';
import { impSheet } from './sheetsimport';
import { changeSheet, daySheet, pastSheet, pickTodaySheet } from './sheetsday';
import { cardioSheet, confirmSheet, textSheet } from './sheetsmisc';
import { breakSheet, injBackSheet } from './sheetsbreak';
import { exEditSheet, exMusSheet, variationSheet } from './sheetsexercise';
import { iconSheet, installSheet } from './sheetsapp';
import { libOneSheet, pickerSheet } from './sheetslibrary';
import { eqSheet, pickExSheet, shortSheet } from './sheetspicker';
import { styleSheet } from './planlines';
import {
  addDaySheet,
  dayFromSheet,
  dayOptsSheet,
  dayOrderSheet,
  dayPlaceSheet,
  planSetsSheet,
  renameSheet,
  restDaySheet,
  routineNewSheet,
  routineSheet,
  schedSheet,
  templatesSheet,
  whenTrainSheet
} from './sheetsplan';
import { recapSheet } from './recap';
import { finishSheet } from './finishsheet';
import {
  bmenuSheet,
  calibrationSheet,
  goalSheet,
  equipSheet,
  planMaxSheet,
  machineSheet,
  setsSheet,
  noteSheet,
  quickSheet
} from './sheetslift';
import { musclePage } from './musclepage';
import { rewardsPage } from './rewardspage';
import { bestsSheet } from './statsrecords';
import { weekSetsSheet } from './statsmuscles';
import { blockLenSheet } from './statsweeks';
import { liftPage, liftWhatSheet, liftNotesSheet } from './liftpage';

/** The drag lists on the page now, taken down before each draw. */
let sortables: { destroy(): void }[] = [];

/** Takes down what a draw would leave behind: the drags (and a drag's floating copy, should a sync draw mid-drag), and the charts. */
function killDynamic(): void {
  // A re-render in the middle of a drag (a cloud refresh) would leave Sortable's
  // floating copy of the block on the page; it goes with the old list.
  pageDragStop();
  document.querySelectorAll('.sortable-fallback,.sortable-ghost').forEach(e => {
    if (!e.closest('#view')) e.remove();
  });
  killCharts();
  dragDrop();
  sortables.forEach(s => {
    try {
      s.destroy();
    } catch (e) {
      // The list is already gone.
    }
  });
  sortables = [];
}

/** The tabs drawn by their modules: each a template of the log and ui. Today with a session in progress is the session screen (workout.ts). */
const TABS: Readonly<Record<string, () => TemplateResult>> = {
  today: () => (state.draft && !awayFrom() ? viewWorkout(state.draft) : viewToday()),
  history: viewHistory,
  settings: viewSettings,
  program: viewProgram,
  dash: viewDash
};
/** A page opened inside a tab, by its kind. */
function drawPage(p: Page): TemplateResult {
  switch (p.k) {
    case 'sections':
      return sectionsPage(p.tab);
    case 'days':
      return daysPage(p);
    case 'lift':
      return liftPage(p);
    case 'muscle':
      return musclePage(p);
    case 'rewards':
      return rewardsPage();
    case 'set':
      return settingsPage(p);
  }
}

/** Draws the page: the tabs' bar, the week bar and the tab open, then mounts what the tab needs once drawn. */
export function renderInner(): void {
  // Asked for mid-draw: once this draw is done (below).
  if (drawing()) {
    queueMicrotask(render);
    return;
  }
  killDynamic();
  applyTheme();
  setSaveState();
  document.querySelectorAll('#tabs button').forEach(b => {
    if (b instanceof HTMLElement && b.dataset.tab === ui.tab) b.setAttribute('aria-current', 'page');
    else b.removeAttribute('aria-current');
  });
  {
    const tb = document.querySelector('#tabs button[data-tab="today"]');
    if (tb) {
      const d = state.draft;
      tb.classList.toggle('live', !!d);
      const sp = tb.querySelector('span');
      if (sp) sp.textContent = d ? 'Workout' : 'Today';
      tb.setAttribute('aria-label', d ? (d.editingId ? 'Workout Being Edited' : 'Workout in Progress') : 'Today');
    }
  }
  drawWeekBar();
  if (ui.tab === 'library') showTab('program');
  // The setup pages stand alone: no tabs or week bar until a way to start is picked.
  if (obActive() && ui.tab !== 'today') showTab('today');
  document.body.classList.toggle('obmode', obActive());
  /* One host draws every tab: a template, updated in place, which places its sections itself. A draw
     asked for while lit-html is drawing (an event a removed field fires
     mid-draw) runs once this one is done: lit-html takes nodes away one by
     one, and a draw inside that would find them gone. The session screen
     puts back first what a fresh draw resets (the effort strip and a fold
     waiting its moment). */
  if (sessionShown()) workoutFullDraw();
  const v = document.getElementById('view');
  const page = ui.pages[ui.pages.length - 1],
    tab = TABS[ui.tab] || TABS['today'];
  if (v && page) drawScreen(v, drawPage(page));
  else if (v && tab) drawScreen(v, tab());
  const drags = page
    ? page.k === 'sections' && mountSections(page.tab)
    : sessionShown()
      ? mountBlockDrag()
      : mountHeld(ui.tab);
  if (drags) sortables.push(drags);
  if (ui.modal) renderModal();
  if (page?.k === 'lift') mountLiftChart(page.ex);
  if (page?.k === 'muscle') mountMuscleChart(page.m);
  if (page) return;
  if (ui.tab === 'program') mountSortable();
  if (ui.tab === 'dash') mountCharts();
  if (ui.tab === 'today' && !sessionShown()) mount3D();
}

/** Makes Plan's days draggable by their titles, the exercises of the one open within it, and the library's into a day: held, then moved. */
function mountSortable(): void {
  const S = window.Sortable;
  if (!S) return;
  // Plan is drawn by lit-html: each drag ends in src/app/plan.ts, which puts the element back where it was drawn and changes the log.
  const hold = {
    animation: DRAG_MS,
    fallbackOnBody: true,
    delay: HOLD_MS,
    delayOnTouchOnly: true,
    touchStartThreshold: HOLD_PX
  };
  const start =
    (whole: boolean) =>
    (e: { item: HTMLElement }): void => {
      dragStart(e.item);
      pageDragStart(e.item, whole);
    };
  const days = document.getElementById('dayList');
  if (days && days.querySelectorAll('.pd').length > 1)
    sortables.push(
      S.create(days, {
        ...hold,
        group: { name: 'days', pull: false, put: false },
        handle: '.pdh',
        draggable: '.pd',
        onStart: start(false),
        onEnd: dayDropped
      })
    );
  // An exercise of the library goes into a day: anywhere among an open one's exercises, or last in one folded or empty.
  const into = { name: 'items', pull: false, put: ['library'] };
  document
    .querySelectorAll('ul.items')
    .forEach(el =>
      sortables.push(S.create(el, { ...hold, group: into, handle: '.pl', onStart: start(true), onEnd: dropItem }))
    );
  const lib = document.querySelectorAll('#bLib .gp');
  if (!lib.length) return;
  document
    .querySelectorAll('.pd:not(:has(li.it))')
    .forEach(el => sortables.push(S.create(el, { group: into, draggable: '.it' })));
  lib.forEach(el =>
    sortables.push(
      S.create(el, {
        ...hold,
        group: { name: 'library', pull: 'clone', put: false },
        sort: false,
        draggable: '.lb',
        onStart: start(true),
        onEnd: dropLib
      })
    )
  );
}

/** A tap or a key on a section's handle: the arrow keys move it, and a tap never folds the section or presses a button under it. */
export function sectionsStart(): void {
  holdStart();
  // A tap on the handle must never fold the section or fire a button under it.
  document.addEventListener(
    'click',
    e => {
      const t = e.target;
      if (t instanceof Element && t.closest('.sgrip,.bgrip')) {
        e.preventDefault();
        e.stopPropagation();
      }
    },
    true
  );
  document.addEventListener(
    'keydown',
    e => {
      const t = e.target;
      if (!(t instanceof Element)) return;
      const g = t.closest('.sgrip');
      if (!g) return;
      if (e.key === 'ArrowUp' || e.key === 'ArrowDown') {
        e.preventDefault();
        moveSection(ui.pages[ui.pages.length - 1]?.tab ?? '', g, e.key === 'ArrowUp');
      } else if (e.key === ' ' || e.key === 'Enter') e.preventDefault();
    },
    true
  );
}

/* ---------- the sheets ----------
   Each sheet by its kind: its draw, whether what is typed in it waits to be
   saved, so that only its Cancel lets go of it (page.ts sheetHeld), and what
   closing it does beyond hiding it. The page (page.ts) opens, closes and
   draws them from this table. */
/** Every sheet by its kind, as the page draws and closes it. */
export const SHEETS: Sheets = {
  account: { draw: acctSheet, typed: true, closed: acctClosed },
  install: { draw: installSheet, typed: false },
  icon: { draw: iconSheet, typed: false },
  menu: { draw: menuSheet, typed: false },
  photo: { draw: photoSheet, typed: false },
  guide: { draw: guideSheet, typed: false },
  calendar: { draw: calSheet, typed: false },
  past: { draw: pastSheet, typed: false },
  feedback: { draw: fbSheet, typed: true },
  fbInbox: { draw: fbInboxSheet, typed: false },
  brk: { draw: breakSheet, typed: true },
  injback: { draw: injBackSheet, typed: false },
  day: { draw: daySheet, typed: false },
  confirm: { draw: confirmSheet, typed: false },
  picker: { draw: pickerSheet, typed: false, live: true },
  libOne: { draw: libOneSheet, typed: false, live: true },
  exEdit: { draw: exEditSheet, typed: true },
  liftWhat: { draw: liftWhatSheet, typed: false },
  liftNotes: { draw: liftNotesSheet, typed: true },
  bests: { draw: bestsSheet, typed: false },
  weekSets: { draw: weekSetsSheet, typed: false },
  blockLen: { draw: blockLenSheet, typed: false },
  bmenu: { draw: bmenuSheet, typed: false },
  recap: { draw: recapSheet, typed: false },
  imp: { draw: impSheet, typed: true },
  templates: { draw: templatesSheet, typed: false },
  whenTrain: { draw: whenTrainSheet, typed: false },
  routineNew: { draw: routineNewSheet, typed: true },
  // Changed in place, on the log.
  routine: { draw: routineSheet, typed: false, live: true },
  sched: { draw: schedSheet, typed: false, live: true },
  dayOpts: { draw: dayOptsSheet, typed: false, live: true },
  dayOrder: { draw: dayOrderSheet, typed: false, live: true },
  restDay: { draw: restDaySheet, typed: false },
  dayPlace: { draw: dayPlaceSheet, typed: false },
  rename: { draw: renameSheet, typed: true },
  addDay: { draw: addDaySheet, typed: true },
  dayFrom: { draw: dayFromSheet, typed: false },
  planSets: { draw: planSetsSheet, typed: false },
  // The 3D body goes back to Today's map, coloured by the week again, facing the way it was, a turn still running stopped first, not going on, on Today's body.
  exMus: {
    draw: exMusSheet,
    typed: false,
    closed: () => {
      cancelAnimationFrame(B3.anim);
      B3.ex = null;
      if (B3.yawKeep != null) {
        B3.yaw = B3.yawKeep;
        B3.yawKeep = null;
      }
      if (document.getElementById('bm3d')) mount3D();
    }
  },
  goal: { draw: goalSheet, typed: true },
  cardio: { draw: cardioSheet, typed: true },
  quick: { draw: quickSheet, typed: true },
  setStyle: { draw: styleSheet, typed: false },
  planMax: { draw: planMaxSheet, typed: true },
  // Changed in place, on the log.
  equip: { draw: equipSheet, typed: false, live: true },
  finish: { draw: finishSheet, typed: false, live: true },
  sets: { draw: setsSheet, typed: false, live: true },
  machine: { draw: machineSheet, typed: true },
  variation: { draw: variationSheet, typed: true },
  cal: { draw: calibrationSheet, typed: true },
  // Short on time's trial session (startShort) goes again when the sheet closes without its trim and nothing was logged: only a question was asked.
  short: {
    draw: shortSheet,
    typed: false,
    closed: m => {
      const d = state.draft;
      if (m.temp && !m.applied && d && d.id === m.temp && !d.ex.some(b => b.sets.some(x => x.done))) {
        act(
          () => {
            state.draft = null;
          },
          { inProgress: true }
        );
        stopTimer();
        wakeOff();
        // A workout set aside comes back once this trial goes.
        unpark();
        setTimeout(render, 0);
      }
    }
  },
  note: { draw: noteSheet, typed: true },
  pic: { draw: picSheet, typed: false },
  bw: { draw: bwSheet, typed: true },
  checkin: { draw: checkinSheet, typed: false, live: true },
  wkmenu: { draw: wkmenuSheet, typed: false, live: true },
  startAlt: { draw: changeSheet, typed: false },
  trash: { draw: trashSheet, typed: false, live: true },
  pickToday: { draw: pickTodaySheet, typed: false },
  pickEx: { draw: pickExSheet, typed: false },
  eq: { draw: eqSheet, typed: false },
  text: { draw: textSheet, typed: true }
};
/** What a sheet mounts once drawn: the 3D body of an exercise's muscles, and the account sheet's bot check (when on). */
export function afterSheet(): void {
  if (document.getElementById('bm3dx')) mount3D();
  captchaMount();
}
