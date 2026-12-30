/* The page: the screen drawn into #view, the sheet over it in #modal, Back through both,
   the menu button's save state, and the theme. The screens and the sheets
   import what they need from here; this module imports no screen and no
   sheet, since they import it (a circle, which the bundle would turn into a
   value read as undefined). The module that starts the app hands it the two
   tables that do: the draw of the tabs (setRoot) and every sheet by its kind
   (setSheets). */

import { html, render as draw } from 'lit-html';
import type { TemplateResult } from 'lit-html';
import { APP_VERSION, DARK_BG, STORAGE_ID, VERSION_LINE } from './config';
import { ACCENT0, styleNow } from './layout';
import { numIn, today } from './util';
import { arr } from './records';
import { MENU_ICON } from './icons';
import { LOST_LINE, PHOTO_TIP, device, log, prefDel, prefGet, prefSet, saveStateNow } from './storage';
import { photoKeptSmall, photoUrl } from './photo';
import { acct, pageOf, showTab, state, ui } from './store';
import type { Page } from './store';
import type { Modal, ModalKind, ModalOf } from './modals';
import { coarse } from './env';
import { sheetClear, sheetDraw } from './sheets';
import { drawScreen, drawnBeforeToday, keepUnits, markup } from './view';
import { stopTimer, wakeOff } from './timer';
import { say, sayOnce, sayWith } from './toast';
import { tipLabels } from './tips';
import { pageBy, pageTo, pageY, screenKey, screenPlace } from './frame';
import { timed } from './timing';
import type { TimedPart } from './timing';
import { liftOf } from './live';
import { MK } from './library';

/* ---------- the tabs ---------- */

let root: () => void = () => {
  // Nothing draws before the app's start hands over its tabs.
};
/** Gives the page the draw of the current tab (the start's, which knows every screen), once, at start. */
export function setRoot(draw: () => void): void {
  root = draw;
}

/* A code bug inside a view would leave a blank screen, so the error is
   logged and a recovery screen offers your data and a way back. */
function renderCrash(e: unknown): void {
  let txt = '';
  try {
    txt = JSON.stringify({ app: STORAGE_ID, version: APP_VERSION, exported: new Date().toISOString(), state });
  } catch (e2) {
    // A log that cannot be written out (a cycle) is said in its place, so the screen still shows.
    txt = '(could not serialise data: ' + (e2 instanceof Error ? e2.message : String(e2)) + ')';
  }
  const v = document.getElementById('view');
  if (!v) return;
  const said = (e && typeof e === 'object' && 'message' in e && e.message) || String(e);
  drawScreen(
    v,
    html`<div class="card"><h2>Something broke on this screen.</h2><p class="small">Your data is safe. If this keeps happening, copy the backup below and keep it.</p>
  <p class="small muted">Error: ${String(said)} · version ${VERSION_LINE}</p>
  <div class="row"><button class="btn primary" data-act="crashRetry">Try Again</button><button class="btn" data-act="fbOpen" data-cat="bug" data-crash="1">Report This</button></div>
  <label class="field u-mt10">Backup Text<textarea readonly class="u-minh160_fs12">${txt}</textarea></label></div>`
  );
}

/** The part of the app a draw of the screen on show times: Today, the workout or Stats, or none. */
function drawPart(): TimedPart | null {
  const k = screenKey();
  return k === 'today' ? 'today' : k === 'today:workout' ? 'workout' : k === 'dash' ? 'stats' : null;
}

/** Draws the page: the current tab, and the open sheet over it. */

export function render(): void {
  // No session, no rest timer or screen kept on: a session erased, restored over or finished on another phone must not leave both running.
  if (!state.draft) {
    const t = document.getElementById('timer');
    if (t && !t.hidden) stopTimer();
    wakeOff();
  }
  try {
    // Today, the workout and Stats are timed as they are drawn (timing.ts).
    const part = drawPart(),
      t0 = performance.now();
    root();
    if (part) timed(part, performance.now() - t0);
  } catch (e) {
    log('render', e);
    renderCrash(e);
  }
  navSync();
}

/* Re-rendering must not blow away whatever the user is typing in. A
   selector for the focused control is made first, then
   focus and the caret are put back where they were. */
/** A selector for an element: its id, or its tag with its data- attributes; null when it has neither. */
function focusKey(el: Element | null): string | null {
  if (!el || !el.tagName || el === document.body) return null;
  if (el.id) return '#' + el.id.replace(/([^\w-])/g, '\\$1');
  const at: string[] = [];
  for (const a of Array.from(el.attributes))
    if (a.name.indexOf('data-') === 0) at.push(`[${a.name}="${String(a.value).replace(/(["\\])/g, '\\$1')}"]`);
  return at.length ? el.tagName.toLowerCase() + at.join('') : null;
}
/** Draws with `draw`, the element named `id` kept where it is on the screen whatever changes above it. */
export function staysPut(id: string, draw: () => void): void {
  const top = (): number | undefined => document.getElementById(id)?.getBoundingClientRect().top,
    was = top();
  draw();
  const now = top();
  if (was != null && now != null && now !== was) pageBy(now - was);
}
/** Draws the page again keeping the scroll, the focused field, its caret, and the text typed in it. */
export function rerenderKeepScroll(): void {
  const y = pageY(),
    el = document.activeElement,
    key = focusKey(el);
  // The text as typed: "152." is 152 stored, and redrawn from the log it would lose its point.
  const txt = el instanceof HTMLInputElement && el.type === 'text' ? el.value : null;
  const sel = el instanceof HTMLInputElement || el instanceof HTMLTextAreaElement ? el : null;
  const ss = sel && typeof sel.selectionStart === 'number' ? sel.selectionStart : null;
  const se = sel && typeof sel.selectionEnd === 'number' ? sel.selectionEnd : null;
  render();
  pageTo(y);
  if (liveOf(ui.modal)) renderModal();
  if (!key) return;
  let next: Element | null = null;
  try {
    next = document.querySelector(key);
  } catch (e) {
    // A selector from a stale element finds nothing.
  }
  if (!(next instanceof HTMLElement)) return;
  try {
    next.focus({ preventScroll: true });
    if (txt != null && next instanceof HTMLInputElement && next.value !== txt && numIn(next.value) === numIn(txt))
      next.value = txt;
    if (ss != null && (next instanceof HTMLInputElement || next instanceof HTMLTextAreaElement))
      next.setSelectionRange(ss, se);
  } catch (e) {
    // Putting the caret back is best effort.
  }
  pageTo(y);
}

/** The page's colours: the theme, the style, the accent, and the installed app's status bar, which follows the theme. */
export function applyTheme(): void {
  const t = state.settings.theme;
  if (t === 'system') delete document.documentElement.dataset.theme;
  else document.documentElement.dataset.theme = t;
  // A style's colours win over the accent's in the stylesheet, so the accent is set either way and waits under it.
  const st = styleNow(state.settings);
  if (st) document.documentElement.dataset.style = st[0];
  else delete document.documentElement.dataset.style;
  document.documentElement.dataset.accent = state.settings.accent || ACCENT0;
  const m = document.querySelector('meta[name="theme-color"]');
  if (m)
    try {
      m.setAttribute('content', getComputedStyle(document.body).backgroundColor || DARK_BG);
    } catch (e) {
      // The status bar's colour is cosmetic.
    }
}

/* ---------- Back ---------- */

/** What a history entry of the app's holds: the tab and the pages open in it, the entry's own number, and whether it is a sheet's, or one that a page's own "Back" was tapped on. */
interface Entry {
  ilTab: string;
  ilPages: readonly Page[];
  ilN: number;
  /** A sheet's entry: the number of the one it was opened over. */
  ilModal?: number;
  ilUp?: 1;
}
const TABS_OK: ReadonlySet<string> = new Set(['today', 'program', 'dash', 'history', 'settings']);
/** The history entry the browser is on, or null where it is none of the app's. */
function entryNow(): Entry | null {
  // cast: history.state is any in the browser's types; it is read as unknown and checked here.
  const st = history.state as unknown;
  if (!st || typeof st !== 'object' || !('ilTab' in st && 'ilN' in st)) return null;
  const { ilTab: tab, ilN: n } = st;
  if (typeof tab !== 'string' || !TABS_OK.has(tab) || typeof n !== 'number') return null;
  return {
    ilTab: tab,
    ilPages: 'ilPages' in st ? (arr(st.ilPages) ?? []).flatMap(v => pageOf(v) ?? []) : [],
    ilN: n,
    ...('ilModal' in st && typeof st.ilModal === 'number' ? { ilModal: st.ilModal } : {}),
    ...('ilUp' in st ? { ilUp: 1 } : {})
  };
}
/** What the screen shows, as one string: the tab and the pages open in it. */
const shownKey = (tab: string, pages: readonly Page[]): string => JSON.stringify([tab, pages]);
let navKey: string | null = null,
  navTab: string | null = null,
  navN = 0,
  // The next draw's entry is there already (Back landed on it), or takes the place of the one the browser is on (a page's own "Back").
  navBy: 'pop' | 'up' | null = null,
  // The entry the browser was on before a Back, and the ones a page's own "Back" has left behind.
  navAt: Entry | null = null;
const passed = new Set<number>();
/** Writes what the screen shows into the browser's history, in a new entry or in place of the one it is on. */
function navWrite(put: 'push' | 'replace', x: Pick<Entry, 'ilModal' | 'ilUp'> = {}): void {
  navAt = { ilTab: ui.tab, ilPages: ui.pages, ilN: ++navN, ...x };
  try {
    if (put === 'push') history.pushState(navAt, '');
    else history.replaceState(navAt, '');
  } catch (e) {
    // History is best effort in a frame.
  }
}

/* The phone's Back gesture closes an open sheet rather than leave the app:
   opening a sheet adds one history entry, and Back closes the sheet. Closing
   a sheet with its own buttons leaves that entry in place and the next sheet
   reuses it, rather than calling history.back(), whose delayed event could
   land on a sheet opened a moment later. */
function modalPush(): void {
  const at = entryNow();
  if (at?.ilModal == null) navWrite('push', { ilModal: at?.ilN ?? 0 });
}
/* Back also steps back through tabs, and through the pages opened inside one, like a native app: each change adds
   one history entry holding the tab and its pages, and Back shows those of the entry it
   lands on. From the first tab you opened, Back leaves the app as before.
   A sheet's entry left behind by closing it with its own buttons is replaced
   by the next change instead of stacking up, so Back never needs an
   extra press to get past it. Tabs changed from inside the app (a tile that
   opens Stats) count the same as the tab bar. A page's own "Back" shows what was under it at once and leaves its entry
   behind it; the phone's Back steps over an entry left behind so. */
function navSync(): void {
  const key = shownKey(ui.tab, ui.pages);
  if (navKey === key) return;
  const first = navKey === null,
    by = navBy;
  if (!first && navTab !== ui.tab) ui.prevTab = navTab;
  navKey = key;
  navTab = ui.tab;
  navBy = null;
  if (by === 'pop') return;
  if (by === 'up') navWrite('replace', { ilUp: 1 });
  else navWrite(first || (!ui.modal && entryNow()?.ilModal != null) ? 'replace' : 'push');
}
/** Back: leaves the open sheet (leaveSheet), or shows the tab and page of the entry it lands on. */
export function pageBack(): void {
  const left = navAt,
    at = entryNow();
  navAt = at;
  if (ui.modal) {
    // The sheet stays: the entry Back used up is put back for it.
    if (!leaveSheet()) modalPush();
    return;
  }
  if (!at) return;
  const key = shownKey(at.ilTab, at.ilPages);
  if (passed.has(at.ilN) || (left?.ilUp && key === navKey)) {
    // Stepped over, not landed on: the next entry is still read against the one Back was pressed on.
    navAt = left;
    history.back();
    return;
  }
  if (key === navKey) return;
  navBy = 'pop';
  showTab(at.ilTab);
  ui.pages = at.ilPages;
  ui.away = null;
  // Back shows the screen where it was left (item 53).
  render();
  pageTo(screenPlace());
}

/** Opens a page inside the tab on show, at its top. */
export function openPage(p: Page): void {
  ui.pages = [...ui.pages, p];
  render();
  pageTo(0);
}
/** Opens a lift's own page over the screen shown, a variation as the lift it counts with. */
export function openLift(id: string): void {
  if (ui.modal) closeSheets();
  openPage({ k: 'lift', tab: ui.tab, ex: liftOf(id).exId });
}
/** Opens a muscle's own page over the screen shown. */
export function openMuscle(m: string | null | undefined): void {
  const k = MK.find(x => x === m);
  if (!k) return;
  if (ui.modal) closeSheets();
  openPage({ k: 'muscle', tab: ui.tab, m: k });
}
/** A page's own "Back": what it was opened from, where that was left. */
export function closePage(): void {
  if (!ui.pages.length) return;
  // Its entry's place is taken; under a sheet's entry left on top of it, it stays and is stepped over.
  if (navAt?.ilModal != null) passed.add(navAt.ilModal);
  navBy = 'up';
  ui.pages = ui.pages.slice(0, -1);
  render();
  pageTo(screenPlace());
}
/** The app opened again on a page inside a tab, as a browser does when it loads a tab afresh: that page. A tab's own screen isn't kept so: the app opens on Today. */
export function pageStart(): void {
  const at = entryNow();
  if (!at?.ilPages.length) return;
  navN = at.ilN;
  showTab(at.ilTab);
  ui.pages = at.ilPages;
}

/* ---------- the sheets ---------- */

/** One kind of sheet: its draw (null when what it shows is gone, which closes it), whether its fields hold what a lifter types there until it is saved (false: it has none, or takes each as it is typed, or only searches), what closing it does beyond hiding it, and whether it changes the log in place (`live`): it is drawn again with the page, and gone back to when a sheet opened over it closes. */
interface SheetKind<K extends ModalKind> {
  draw(m: ModalOf<K>): TemplateResult | null;
  typed: boolean;
  live?: true | undefined;
  closed?: ((m: ModalOf<K>) => void) | undefined;
}
/** Every kind of sheet. */
export type Sheets = { [K in ModalKind]: SheetKind<K> };

let sheets: Sheets | null = null;
let afterSheet: (el: HTMLElement) => void = () => {
  // Nothing to mount until the start hands one over.
};
/** Gives the page every sheet by its kind, and what to mount in a sheet once it is drawn (the 3D body), once, at start. */
export function setSheets(t: Sheets, after: (el: HTMLElement) => void): void {
  sheets = t;
  afterSheet = after;
}
/* Each kind's own entry, read for the kind the sheet has: the table holds one
   per kind, so the entry read for a sheet's kind is the one for its type. */
function kindOf<K extends ModalKind>(t: Sheets, m: ModalOf<K>): SheetKind<K> {
  const k: K = m.kind;
  return t[k];
}

/** A sheet, where it is one that changes the log in place (SheetKind); null for any other, and for none. */
const liveOf = (m: Modal | null | undefined): Modal | null => (m && sheets && kindOf(sheets, m).live ? m : null);

/* Focus goes to the sheet, not left behind the overlay, so keyboard and
   screen-reader users cannot tab through the page underneath a modal
   sheet. */
let modalReturn: Element | null = null;
/** The open sheet's controls a Tab can reach, in order. */
export function modalFocusables(): HTMLElement[] {
  const el = document.getElementById('modal');
  if (!el || el.hidden) return [];
  return Array.from(
    el.querySelectorAll<HTMLElement>('button,input,select,textarea,[href],[tabindex]:not([tabindex="-1"])')
  ).filter(e => !('disabled' in e && e.disabled) && e.getAttribute('aria-hidden') !== 'true');
}

let lastDrawn: Modal | null = null;
function renderModalBody(keep: boolean): void {
  const m = ui.modal;
  const el = document.getElementById('modal');
  if (!el) return;
  if (!m) {
    el.hidden = true;
    return;
  }
  // No sheet can open before the start gives the table (main.ts gives it first).
  const h = sheets ? kindOf(sheets, m).draw(m) : null;
  if (h === null) {
    // Nothing left of it to show: the sheet under it, where that is one kept as it was.
    const back = liveOf(m.back);
    if (back) {
      ui.modal = back;
      renderModalBody(keep);
      return;
    }
    ui.modal = null;
    el.hidden = true;
    return;
  }
  // Every sheet is its template, kept in place when the open sheet is drawn again, so the field in use stays under the keyboard (sheets.ts).
  sheetDraw(el, h, keep);
  keepUnits(el);
  const sh = el.querySelector('.sheet');
  if (sh) {
    if (!sh.hasAttribute('tabindex')) sh.setAttribute('tabindex', '-1');
    const hd = sh.querySelector('h3');
    if (hd && !sh.hasAttribute('aria-label')) sh.setAttribute('aria-label', hd.textContent || 'Dialog');
  }
}
/* Rebuilt from the top, a sheet redrawn after a tap on a muscle chip halfway
   down the exercise editor would go back to its first line and drop the
   cursor. When the same sheet is redrawn, its scroll positions and
   the focused field (with the caret) are put back. */
/** The day the open sheet was last drawn for. */
let sheetDrawnFor = '';
/** Draws the open sheet, or hides the sheet layer when none is open. */
export function renderModal(): void {
  const el = document.getElementById('modal');
  if (!el) return;
  const m = ui.modal;
  const same = !!m && lastDrawn === m && !el.hidden;
  sheetDrawnFor = today();
  const old = same ? el.querySelector('.sheet') : null,
    oldIn = same ? el.querySelector('.sheet-scroll') : null;
  const st = old ? old.scrollTop : 0,
    ist = oldIn ? oldIn.scrollTop : 0;
  const ae = document.activeElement;
  const fk = same && ae && el.contains(ae) ? focusKey(ae) : null;
  const sel = fk && (ae instanceof HTMLInputElement || ae instanceof HTMLTextAreaElement) ? ae : null;
  const ss = sel && typeof sel.selectionStart === 'number' ? sel.selectionStart : null,
    se = sel && typeof sel.selectionEnd === 'number' ? sel.selectionEnd : null;
  renderModalBody(same);
  // The labels' i buttons now, not when the page's watcher adds them after this task: they change the sheet's height, so a scroll put back before them slipped (at the bottom, 4 px).
  tipLabels(el);
  if (el.hidden || !ui.modal) {
    document.body.classList.remove('modal-open');
    lastDrawn = null;
    return;
  }
  afterSheet(el);
  document.body.classList.add('modal-open');
  lastDrawn = ui.modal;
  if (!same) return;
  const sh = el.querySelector('.sheet'),
    inn = el.querySelector('.sheet-scroll');
  if (sh) sh.scrollTop = st;
  if (inn) inn.scrollTop = ist;
  if (fk) {
    let n: Element | null = null;
    try {
      n = el.querySelector(fk);
    } catch (e) {
      // A selector from a stale element finds nothing.
    }
    if (n instanceof HTMLElement)
      try {
        n.focus({ preventScroll: true });
        if (ss != null && (n instanceof HTMLInputElement || n instanceof HTMLTextAreaElement))
          n.setSelectionRange(ss, se);
      } catch (e) {
        // Putting the caret back is best effort.
      }
  }
}

/* A new day with the app left open: the sheet open is drawn again for it, so a date it offers is today's, not last
   night's, and what was typed stays; the screen under it follows when it closes (closeModal). */
/** Draws the open sheet, or the screen, again where it was last drawn on an earlier day. */
export function drawNewDay(): void {
  if (ui.modal) {
    if (sheetDrawnFor !== today()) renderModal();
  } else if (drawnBeforeToday()) rerenderKeepScroll();
}

/** Opens a sheet (over the one open, which it replaces). */
export function openModal(m: Modal): void {
  const fresh = !ui.modal;
  if (fresh) {
    modalReturn = document.activeElement;
    modalPush();
  }
  const was = ui.modal;
  const under = was !== m ? liveOf(was) : null;
  if (under) m.back ??= under;
  ui.modal = m;
  // A question replaced unanswered reads as Cancel, as closeModal reads it: the sync waiting on it must not wait forever.
  if (was && was.kind === 'confirm' && was.onClose && !was.answered) was.onClose();
  renderModal();
  const el = document.getElementById('modal');
  if (!el) return;
  // A new name field (creating an exercise) is always focused, since typing
  // is the first thing to do there, even when it replaces another sheet.
  const nm = m.kind === 'exEdit' && m.isNew && !m.e.name ? el.querySelector('[data-ebind="name"]') : null;
  if (nm instanceof HTMLElement) {
    try {
      nm.focus({ preventScroll: true });
    } catch (e) {
      // Focus is best effort.
    }
    return;
  }
  if (!fresh) return;
  /* On a phone, focusing a search box the moment a picker opens throws up the
     keyboard over the list you came to scroll. Touch screens get the sheet
     focused instead; a tap on the search box brings the keyboard when wanted.
     A text field is preferred otherwise, the one a sheet marks to type in
     first (data-first) before the first; never the confirm button of a
     destructive question, or a stray Enter would carry out the deletion. A date or a choice is picked, not typed, so
     none of them is focused; nor is Take a Break's note, which is for now and then, nor a field of a sheet that shows
     what is set and changes it in place. */
  const noKb = m.kind === 'picker' ? coarse() : m.kind === 'brk' || !!liveOf(m);
  const target =
    (!noKb && (el.querySelector('[data-first]') || el.querySelector('input:not([type="date"]),textarea'))) ||
    el.querySelector('.sheet');
  if (target instanceof HTMLElement)
    try {
      target.focus({ preventScroll: true });
    } catch (e) {
      // Focus is best effort.
    }
}

/* What a lifter typed in a sheet goes only by the sheet's Cancel (V, 2026-12-23). Every other way of leaving
   it (its ✕, a tap outside, Escape, Back, the update bar, a tap inside that opens another sheet in its place) asks
   sheetHeld first, and the sheet stays while it, or one kept under it, holds something typed. */
/** Marks the open sheet as typed in, when `field` is one of its own and its kind keeps what is typed until it is saved. A file picked is not typed: what takes it marks the sheet once it is on it. */
export function sheetTyped(field: Element): void {
  const m = ui.modal;
  if (!m || !sheets || !kindOf(sheets, m).typed || !field.closest('#modal')) return;
  if (field instanceof HTMLInputElement && field.type === 'file') return;
  m.dirty = true;
}
/** Whether the open sheet must stay: it, or a sheet kept under it, holds something typed and not saved. Says to save or cancel when so. */
export function sheetHeld(): boolean {
  let m: Modal | null | undefined = ui.modal;
  while (m && !m.dirty) m = m.back;
  if (m) say('saveOrCancel');
  return !!m;
}
/** Leaves the open sheet by any way but its Cancel: closes it, unless it is held (sheetHeld); false when it stays. */
export function leaveSheet(): boolean {
  if (sheetHeld()) return false;
  closeModal();
  return true;
}
/** Cancel, and a sheet done with: lets go of what was typed in it, and goes back to the sheet it was opened over, as that was left, else closes. */
export function sheetBack(): void {
  const m = ui.modal;
  if (!m || !m.back) {
    closeModal();
    return;
  }
  sheetClosed(m);
  openModal(m.back);
}
/** What a sheet's kind does as it closes. */
function sheetClosed(m: Modal): void {
  const k = sheets ? kindOf(sheets, m) : null;
  if (k && k.closed) k.closed(m);
}

/** Every open sheet closed, those kept under it too. */
export function closeSheets(): void {
  while (ui.modal) closeModal();
}
/** Closes the open sheet: what its kind does on closing, then the page drawn again if the day changed meanwhile, and the focus back where it was. */
export function closeModal(): void {
  const was = ui.modal;
  const back = was && liveOf(was.back);
  if (was && back) {
    sheetClosed(was);
    if (was.kind === 'confirm' && was.onClose && !was.answered) was.onClose();
    ui.modal = back;
    renderModal();
    return;
  }
  ui.modal = null;
  if (was && was.kind === 'confirm' && was.onClose && !was.answered) was.onClose();
  const el = document.getElementById('modal');
  if (el) {
    el.hidden = true;
    sheetClear(el);
  }
  document.body.classList.remove('modal-open');
  lastDrawn = null;
  if (was) sheetClosed(was);
  // A sheet open since yesterday leaves today's screen when it closes (drawnBeforeToday).
  if (drawnBeforeToday()) rerenderKeepScroll();
  const r = modalReturn;
  modalReturn = null;
  if (r instanceof HTMLElement && document.contains(r))
    try {
      r.focus({ preventScroll: true });
    } catch (e) {
      // Focus is best effort.
    }
}

/* alt is an optional second action, {label, fn}. Some choices are genuinely
   three-way ("keep them", "drop them", "go back") and collapsing that into
   OK/Cancel is how data gets thrown away by accident. onClose: the
   sheet closed without an answer, so a question the sync asked can read it
   as Cancel. Asked over a sheet with something typed in it, the question
   keeps that sheet, and Cancel goes back to it. */
/** Asks before an action: the title, the question, the button's words, what it does, whether it deletes, a second answer, what closing without an answer does, and what the first answer can also do. */
export function confirmBox(
  title: string,
  body: string,
  okLabel: string,
  fn: (also: boolean) => void,
  danger?: boolean | null,
  alt?: { label: string; fn: () => void; only?: boolean | undefined; quiet?: boolean | undefined } | null,
  onClose?: () => void,
  also?: { label: string; sub: string }
): void {
  const back = ui.modal && ui.modal.dirty ? ui.modal : undefined;
  openModal({
    kind: 'confirm',
    title,
    body,
    okLabel,
    fn,
    danger: !!danger || undefined,
    alt,
    onClose,
    back,
    also: also && { ...also, on: false }
  });
}
/** Asks a question with two answers and Cancel: 'ok', 'alt', or 'cancel' when the sheet is closed without one. */
export function ask(title: string, body: string, ok: string, alt: string): Promise<'ok' | 'alt' | 'cancel'> {
  return new Promise(res =>
    confirmBox(
      title,
      body,
      ok,
      () => res('ok'),
      false,
      { label: alt, fn: () => res('alt') },
      () => res('cancel')
    )
  );
}

/* ---------- the menu button ---------- */

let saveShown = '';
/* Whether the phone not saving has been said since it began: the dot alone went unseen, so the moment saving stops
   is news, said once in the state's own words, and said again only if it stops again after resuming. */
let notSavingSaid = false;
/* A profile photo an older build kept at 256 or 512 px (photo.ts OLD_EDGES) looks soft opened large; picked again,
   it is kept at 1024. Said once on this phone (PHOTO_TIP), the first time the menu shows such a photo, at a calm
   moment (toast.ts noteOnce). Each photo is measured once while the page is open: the menu button is drawn again on
   every save. */
/** When the photo tip is first looked at after the photo shows, and how long it stays. */
const PHOTO_TIP_MS = { first: 1500, show: 7000 } as const;
// The photo last measured while the page is open, so a photo is measured once however often the menu is drawn.
let photoMeasured: string | null = null;
/** Says once, when the menu shows a photo an older build kept small (above), to pick it again. */
function photoTip(ph: string): void {
  if (ph === photoMeasured || prefGet(PHOTO_TIP)) return;
  photoMeasured = ph;
  void photoKeptSmall(ph).then(small => {
    // Measured while it showed: it is said only if it shows still, and was never said.
    if (!small || photoUrl() !== ph || prefGet(PHOTO_TIP)) return;
    // Storage that refuses the mark would say it on every visit, so it is not said at all.
    if (!prefSet(PHOTO_TIP, '1')) return;
    // Marked said once read: not read (covered, or the photo changed before a calm moment), or the app closed while it
    // waits, it is said on a later visit.
    prefDel(PHOTO_TIP);
    setTimeout(
      () =>
        sayOnce(
          'photoSoft',
          seen => {
            if (seen) prefSet(PHOTO_TIP, '1');
          },
          () => photoUrl() === ph
        ),
      PHOTO_TIP_MS.first
    );
  });
}

/** Covers the page with the line a tab that cannot reach its log says (storage.ts LOST_LINE), once: everything else is made inert, so no tap, key or screen reader reaches it, and nothing is done there that would not be kept. */
export function lostShow(): void {
  if (document.getElementById('lost')) return;
  for (const c of Array.from(document.body.children)) c.setAttribute('inert', '');
  const a = document.activeElement;
  if (a instanceof HTMLElement) a.blur();
  const el = document.createElement('div');
  el.id = 'lost';
  el.className = 'lost';
  el.setAttribute('role', 'alert');
  el.textContent = LOST_LINE + '.';
  document.body.appendChild(el);
}

/* The menu button's dot and words (the reading is saveStateNow, in
   storage.ts): drawn in place on every save and sync change. */
/** Draws the menu button's save state; an open menu follows it, redrawn only when it changed, so a tap is never lost to a redraw. */
export function setSaveState(): void {
  if (device.away) {
    lostShow();
    return;
  }
  const el = document.getElementById('saveState');
  if (!el) return;
  const { cls, txt } = saveStateNow();
  const notSaving = cls === 'bad';
  if (notSaving && !notSavingSaid) sayWith('notSaving', { said: txt });
  notSavingSaid = notSaving;
  // The profile photo, where this phone keeps one, takes the menu icon's place; the save state's dot stays on it.
  const ph = photoUrl();
  el.className = 'ssb' + (ph ? ' withph' : '') + (cls ? ' ' + cls : '');
  draw(
    html`${ph ? html`\x3cimg class="ssb-ph" src=${ph} alt="">` : markup(MENU_ICON)}<span class="sd" aria-hidden="true"></span><span class="sst">${txt}</span>`,
    el
  );
  el.setAttribute('aria-label', 'Menu. ' + txt);
  el.setAttribute('data-tip', txt);
  if (ph) photoTip(ph);
  const who = acct.user ? acct.user.email : '';
  const key = cls + '|' + txt + '|' + who;
  if (saveShown !== key) {
    saveShown = key;
    const modal = document.getElementById('modal');
    if (ui.modal && ui.modal.kind === 'menu' && modal && !modal.hidden) renderModal();
  }
}
