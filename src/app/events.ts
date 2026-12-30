/* The page's listeners and its actions by data-act. Every screen's and
   sheet's taps are in their modules' tables, joined here into one; two
   choices name another action to run, so they read the whole table and live
   with it. The listeners are added by main.ts, in one fixed order: each document listener runs in the order it was added, so the
   order is part of what a tap does. */

import { LIMITS, within } from './records';
import { BW_ACTS } from './bwnudge';
import { isDate, today } from './util';
import { bwShare } from './library';
import { showTab, ui } from './store';
import type { ExEdit } from './modals';
import { fieldOf, fitLines } from './view';
import {
  closeModal,
  drawNewDay,
  leaveSheet,
  modalFocusables,
  pageBack,
  render,
  renderModal,
  rerenderKeepScroll,
  sheetTyped
} from './page';
import { say } from './toast';
import { picsRefresh } from './pics';
import { log } from './storage';
import { tick, wakeOn } from './timer';
import { chartsResize } from './graphs';
import type { Tap } from './workstate';
import { HISTORY_ACTS, historyInput } from './history';
import { DATA_ACTS } from './setdata';
import { GYM_ACTS, gymField } from './setgym';
import { setTo } from './setrows';
import { SETTINGS_ACTS, setSearch } from './settings';
import { TRAINING_ACTS, bandChange, bandInput } from './settraining';
import { PLAN_ACTS, planChange, planInput } from './plan';
import { loadChange, loadInput } from './liftload';
import { EXTRA_ACTS, extraChange, extraInput } from './setextras';
import { FINISH_ACTS } from './finishsheet';
import { RECAP_ACTS } from './recap';
import { LINE_ACTS } from './planlines';
import { DASH_ACTS } from './stats';
import { SECTION_ACTS } from './editsections';
import { TODAY_ACTS } from './today';
import { BODY_ACTS, BODY_BINDS } from './body';
import { FIRST_ACTS } from './firstpage';
import { CHANGE_ACTS } from './change';
import { NOTICE_ACTS } from './notices';
import { BREAK_ACTS, BREAK_BINDS } from './actsbreak';
import { MAP_ACTS } from './map';
import { workoutChange, workoutInput, workoutKey } from './workfields';
import { UPDATE_ACTS } from './update';
import { ACCOUNT_ACTS, accountInput, accountSubmit } from './account';
import { REPORT_ACTS, reportChange, reportInput } from './report';
import { IMPORT_ACTS, importChange } from './importflow';
import { DEMO_ACTS } from './demo';
import { APP_ACTS, photoChange } from './actsapp';
import { ROUTINE_ACTS, dayNamed, weekdayPicked } from './actsroutine';
import { PICK_ACTS } from './actspick';
import { folded } from './folds';
import { LIBRARY, libraryFocus, libraryUp, narrow } from './sheetslibrary';
import { curRoutineB } from './display';
import { START_ACTS } from './actsstart';
import { LIFT_ACTS } from './actslift';
import { PIC_ACTS, picChange } from './notepics';
import { WORKOUT_ACTS } from './worktaps';
import { justScrolled, pageTo, screenKey, screenPlace, screenPlaceDrop } from './frame';
import { WKMENU_ACTS } from './workmenu';

/** How often a page on the screen checks whether the day has turned, in milliseconds. */
const NEW_DAY_MS = 30000;
/** Percent, as the editor's bodyweight share is typed. */
const PERCENT = 100;

/** An action: what a tap on an element with its data-act does. */
type Act = (t: Tap) => void;

/** Every action by data-act: the moved screens' and sheets' (each change to the log through act), and the two that run another by name. */
export const ACT: Readonly<Record<string, Act>> = {
  ...HISTORY_ACTS,
  ...SETTINGS_ACTS,
  ...TRAINING_ACTS,
  ...GYM_ACTS,
  ...DATA_ACTS,
  ...PLAN_ACTS,
  ...LINE_ACTS,
  ...DASH_ACTS,
  ...TODAY_ACTS,
  ...BODY_ACTS,
  ...FIRST_ACTS,
  ...NOTICE_ACTS,
  ...CHANGE_ACTS,
  ...SECTION_ACTS,
  ...MAP_ACTS,
  ...WORKOUT_ACTS,
  ...UPDATE_ACTS,
  ...ACCOUNT_ACTS,
  ...REPORT_ACTS,
  ...IMPORT_ACTS,
  ...DEMO_ACTS,
  ...APP_ACTS,
  ...ROUTINE_ACTS,
  ...PICK_ACTS,
  ...START_ACTS,
  ...LIFT_ACTS,
  ...EXTRA_ACTS,
  ...FINISH_ACTS,
  ...RECAP_ACTS,
  ...WKMENU_ACTS,
  ...PIC_ACTS,
  ...BW_ACTS,
  ...BREAK_ACTS,
  // A choice in the exercise menu: the sheet closes, then the session screen's action it names runs (workout.ts).
  bMenuDo(t) {
    const f = ACT[t.dataset.op || ''];
    closeModal();
    if (f) f(t);
  },
  // A choice in Change: the sheet closes first, then the start it names runs as the card's button did.
  altGo(t) {
    const f = ACT[t.dataset.go || ''];
    closeModal();
    if (f) f(t);
  }
};

/** Runs an action by name, as a tap on an element with that data-act and these data fields would. */
function run(name: string, dataset: Record<string, string> = {}): void {
  const f = ACT[name];
  if (f) f({ dataset });
}

/* ---------- the exercise editor's and the picker's fields ---------- */

/* An editor field written into the exercise being edited, as typed: a text
   field's text, a box's tick, a select's option (its default option, '' for
   the kind, 'auto' for the load and the plates, reads as the default; the
   plates' default is no field at all). Save reads them (actspick.ts). */
/** Writes one of the editor's fields (data-ebind) into the exercise being edited. */
function editorSet(e: ExEdit, k: string, v: string | boolean): void {
  if (typeof v === 'boolean') {
    if (k === 'bw') e.bw = v;
    else if (k === 'rare') e.rare = v;
    else if (k === 'perSide') e.perSide = v;
    else if (k === 'timed') e.timed = v;
    else if (k === 'assist') e.assist = v;
    return;
  }
  // Within the fields' own limits whatever reaches them.
  if (k === 'name') e.name = within(v, e.name || '', LIMITS.exName);
  else if (k === 'note') e.note = within(v, e.note || '', LIMITS.note);
  else if (k === 'primary') e.primary = v;
  else if (k === 'equip') e.equip = v;
  else if (k === 'incRaw') e.incRaw = v;
  else if (k === 'maxRaw') e.maxRaw = v;
  else if (k === 'barRaw') e.barRaw = v;
  else if (k === 'bwfRaw') e.bwfRaw = v;
  else if (k === 'kind') e.kind = v === 'compound' || v === 'iso' ? v : '';
  else if (k === 'load') e.load = v === 'each' || v === 'total' || v === 'side' || v === 'stack' ? v : 'auto';
  else if (k === 'plates') {
    if (v === 'bar' || v === 'side' || v === 'sleeve' || v === 'none') e.plates = v;
    else delete e.plates;
  }
}

/* ---------- the listeners ---------- */

/** The page's own listeners, the first it adds: Back, the return to the front, a new day while on the screen, and the rest timer read again. */
export function pageListeners(): void {
  window.addEventListener('popstate', pageBack);
  // A phone turned, or a window made narrower: the titles fit their lines at the new width.
  window.addEventListener('resize', () => {
    const v = document.getElementById('view');
    if (v) fitLines(v);
  });
  // Back on a new day, or on the screen as one begins, what is open is drawn again for it (drawNewDay).
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState !== 'visible') return;
    wakeOn();
    drawNewDay();
  });
  setInterval(() => {
    if (document.visibilityState === 'visible') drawNewDay();
  }, NEW_DAY_MS);
  // Pictures another tab of the app kept: read when its change arrives or this page comes back to the front, and drawn if any are new.
  const picsAgain = (): void => {
    picsRefresh().then(
      found => {
        if (found) {
          if (ui.modal) renderModal();
          else rerenderKeepScroll();
        }
      },
      (e: unknown) => {
        log('pics-refresh', e);
      }
    );
  };
  window.addEventListener('storage', picsAgain);
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') picsAgain();
  });
  // Intervals are throttled in a hidden tab, so re-sync on return rather than
  // showing whatever the clock last managed to paint.
  document.addEventListener('visibilitychange', () => {
    const tm = document.getElementById('timer');
    if (document.visibilityState === 'visible' && tm && !tm.hidden) tick();
  });
}

/** A tap on the dimmed layer around a sheet, outside the sheet: leaves it. */
function onOutside(e: MouseEvent): void {
  if (e.target === e.currentTarget) leaveSheet();
}
/** A tap: a tab, or anything with an action (data-act). */
function onClick(e: MouseEvent): void {
  const el = e.target;
  if (!(el instanceof Element)) return;
  const tab = el.closest('#tabs button');
  if (tab instanceof HTMLElement) {
    const was = screenKey();
    showTab(tab.dataset.tab || '');
    // Back to the tab from anywhere opens the workout in progress (V: Today defaults to it).
    ui.away = null;
    // The screen already on show goes to its top, as a phone app's tab does; another opens where it was left (item 53).
    if (screenKey() === was) screenPlaceDrop();
    render();
    pageTo(screenPlace());
    return;
  }
  const t = el.closest('[data-act]');
  if (!(t instanceof HTMLElement || t instanceof SVGElement)) return;
  /* A tap on the screen during or just after the lifter's own scroll is part of the scroll, as on a phone's own
     screens: it ticks, steps, removes or marks nothing (item 67). One rule for every control on the screen, not only the
     tick (the set-type button turned a set into a warm-up after a scroll). The app's own scrolls, and a sheet's, never
     count. */
  if (justScrolled() && t.closest('#view')) {
    e.preventDefault();
    return;
  }
  // getAttribute rather than dataset: the muscle map's targets are SVG groups.
  const fn = ACT[t.getAttribute('data-act') || ''];
  if (fn) {
    e.preventDefault();
    fn(t);
  }
}

/** Enter in Type or dictate sets fills them; Enter or Space on a muscle-map group taps it. */
function onActivateKey(e: KeyboardEvent): void {
  const el = e.target;
  // Enter fills the sets in Type or dictate sets, as the button does.
  if (e.key === 'Enter' && el instanceof Element && el.id === 'qTxt') {
    e.preventDefault();
    run('qFill');
    return;
  }
  const g = el instanceof Element ? el.closest('g[data-act]') : null;
  if (g && (e.key === 'Enter' || e.key === ' ')) {
    e.preventDefault();
    g.dispatchEvent(new MouseEvent('click', { bubbles: true }));
  }
}

/** A field typed in: the screen or sheet it belongs to takes it, the first that does. */
function onInput(e: Event): void {
  const t = fieldOf(e.target);
  if (!t) return;
  const m = ui.modal;
  sheetTyped(t);
  // A weigh-in typed over the number kept across a switch of the scale's unit is the lifter's own now (bodyField).
  if (ui.bwKept && t.id === ui.bwKept.id) ui.bwKept = undefined;
  // The session screen's: a set's load and reps, cardio, the name, the notes.
  if (workoutInput(t)) return;
  // Plan's fields: an exercise's numbers, a day's name, the routine's name, the searches.
  if (planInput(t)) return;
  // History's search.
  if (historyInput(t)) return;
  // Settings' search.
  if (t.dataset.setq != null) {
    setSearch(t);
    return;
  }
  // A lift's load step, load jump and heaviest load, on whichever screen or sheet (src/app/liftload.ts).
  if (loadInput(t) || extraInput(t)) return;
  if (t.dataset.band) {
    bandInput(t);
    return;
  }
  // A problem report's text (src/app/report.ts).
  if (reportInput(t)) return;
  // The account sheet's fields (src/app/account.ts).
  if (accountInput(t)) return;
  if (t.dataset.ebind && m && m.kind === 'exEdit') {
    if (t instanceof HTMLInputElement && t.type === 'checkbox') return;
    editorSet(m.e, t.dataset.ebind, t.value);
    return;
  }
  // The library's list drawn again in place (src/app/sheetslibrary.ts), so the search field keeps the focus and the keyboard; the list goes back to its top.
  const mb = t.dataset.mbind;
  if (mb) {
    narrow(p => {
      if (mb === 'q') p.q = t.value;
      else if (mb === 'm' || mb === 'e') p[mb] = t.value;
      else if (mb === 'day') {
        p.day = Number(t.value);
        // On Plan the day it adds to is the day open there.
        if (p === ui.lib) ui.dayFocus = curRoutineB().days[p.day]?.id;
      }
    });
    return;
  }
}

/** A field changed: the screen or sheet it belongs to takes it, the first that does. */
function onChange(e: Event): void {
  const t = fieldOf(e.target);
  if (!t) return;
  const m = ui.modal;
  sheetTyped(t);
  // A problem report's screenshot (src/app/report.ts).
  if (reportChange(t)) return;
  // A picture added to a note (src/app/notepics.ts).
  if (picChange(t)) return;
  // The profile photo, from the menu or Today's line (src/app/actsapp.ts).
  if (photoChange(t)) return;
  // A file to import or restore, and the import preview's choices (src/app/importflow.ts).
  if (importChange(t)) return;
  // Plan's fields: an exercise's numbers, a day's name and rest day, Move to.
  if (planChange(t)) return;
  if (loadChange(t) || extraChange(t)) return;
  if (t.dataset.gym) {
    gymField(t);
    return;
  }
  // A setting typed or picked where it stands.
  if (t.dataset.set && setTo(t.dataset.set, t.value)) return;
  if (t.dataset.band) {
    bandChange(t);
    return;
  }
  const k = t.dataset.ebind;
  if (k && m && m.kind === 'exEdit') {
    const ed = m.e;
    const box = t instanceof HTMLInputElement && t.type === 'checkbox';
    editorSet(ed, k, box ? t.checked : t.value);
    if (k === 'primary') {
      ed.secondary = ed.secondary.filter(x => x !== t.value);
      renderModal();
    }
    if (k === 'bw') {
      if (box && t.checked && !ed.bwfRaw) ed.bwfRaw = String(Math.round(bwShare(ed) * PERCENT));
      renderModal();
    }
    if (k === 'timed' || k === 'equip' || k === 'plates') renderModal();
    return;
  }
  if (t.dataset.mbind) return;
  if (t.dataset.pbind === 'date' && m && m.kind === 'past') {
    if (isDate(t.value) && t.value <= today()) m.date = t.value;
    else say('pickEarlierDate');
    renderModal();
    return;
  }
  // The session screen's: a set's reps and load, cardio, the date.
  if (workoutChange(t)) return;
  const b = t.dataset.bind;
  if (!b) return;
  if (b === 'dayAt') {
    weekdayPicked(Number(t.dataset.i), t.value);
    return;
  }
  if (b === 'dayName') {
    dayNamed(t.dataset.id ?? '', t.value);
    return;
  }
  // The fields of the body and of a break: each change through act.
  const own = BODY_BINDS[b] || BREAK_BINDS[b];
  if (own) own(t);
}

/** A section or a sheet's More opened or folded: noted (folds.ts), and a chart inside given its size. */
function onToggle(e: Event): void {
  const el = e.target;
  if (!(el instanceof HTMLElement)) return;
  if (el.classList.contains('more') && el instanceof HTMLDetailsElement && ui.modal) {
    ui.modal.moreOpen = el.open;
    return;
  }
  if (!(el instanceof HTMLDetailsElement) || !el.dataset.sk) return;
  const tapped = folded(el);
  if (el.open && el.dataset.late != null) rerenderKeepScroll();
  if (tapped && el.open && el.dataset.sk === LIBRARY) libraryUp(true);
  // A chart created inside a closed <details> has no size; give it one now.
  if (el.open) chartsResize(el);
}

/** A key: Enter on bodyweight, the session screen's keys, Escape on a sheet, and Tab kept inside an open sheet. */
function onKey(e: KeyboardEvent): void {
  const el = e.target;
  if (e.key === 'Enter' && el instanceof Element && el.id === 'bwVal') {
    e.preventDefault();
    run('addBW');
    return;
  }
  // The session screen's: Next through a set's fields, Escape on the effort strip, the arrows on an exercise's handle.
  if (workoutKey(e)) return;
  if (e.key === 'Escape' && ui.modal) {
    leaveSheet();
    return;
  }
  if (e.key !== 'Tab' || !ui.modal) return;
  const f = modalFocusables();
  const first = f[0],
    last = f[f.length - 1];
  if (!first || !last) return;
  const a = document.activeElement;
  const box = document.getElementById('modal');
  const outside = !box || !box.contains(a);
  if (e.shiftKey && (a === first || outside)) {
    e.preventDefault();
    last.focus();
  } else if (!e.shiftKey && (a === last || outside)) {
    e.preventDefault();
    first.focus();
  }
}

/** The taps, keys and fields of every screen and sheet, added after the tips' listeners. */
export function eventListeners(): void {
  /* The sign-in sheet is a real form so the phone offers to save and fill the
     password; it never navigates (accountSubmit, src/app/account.ts). */
  document.addEventListener('submit', accountSubmit);
  document.addEventListener('click', onClick);
  /* The tap outside a sheet is heard on the layer around it, not only on the page: an iPhone, as WebKit does, makes a
     finger's tap a click only on an element that listens for clicks itself, and the layer is a plain element, so a
     finger there closed nothing while a mouse click did. */
  const layer = document.getElementById('modal');
  if (layer) layer.addEventListener('click', onOutside);
  // Muscle-map groups are focusable; Enter or Space activates them like a button.
  document.addEventListener('keydown', onActivateKey);
  document.addEventListener('input', onInput);
  document.addEventListener('change', onChange);
  document.addEventListener('toggle', onToggle, true);
  document.addEventListener('focusin', libraryFocus);
  document.addEventListener('keydown', onKey);
}
