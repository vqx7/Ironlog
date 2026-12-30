/* What each tab shows and in what order: "Edit Sections", the page every tab with sections opens from its foot, and a
   title held on Today or Stats, which drags the section where it stands. On the page each section is a row, moved by
   its grip or its two arrows and switched off to hide it. The order is kept per tab in settings.secOrder and the hidden
   ones in settings.hidden (layout.ts); a section not shown at the moment keeps its place after the one it followed.
   Hidden, a section is still tracked. */

import { html, nothing } from 'lit-html';
import type { TemplateResult } from 'lit-html';
import { act } from './act';
import { HIDEABLE_KEYS, HIDE_TABS, SECTIONS, defaultHidden, defaultOrder, layoutOf, orderOf, relayout } from './layout';
import { rerenderKeepScroll } from './page';
import { HOLD_MS, HOLD_PX, pageDragEnd, pageDragStart } from './pagedrag';
import { state } from './store';
import { sayWith } from './toast';
import { DRAG_MS, dragDrop, dragStart, grip, group } from './view';
import type { SortableEnd } from './view';

/** What a section's row says under its name: when it shows, or the page of Settings it is on. */
const ROW_NOTES: Readonly<Record<string, string>> = {
  'today:injuries': 'Shows only while you have one',
  'settings:rir': 'In Workout',
  'settings:bands': 'In You'
};
/** The tabs whose sections have a title to hold on the page. Plan's days are held there instead, and Settings' pages are rows. */
const HELD: readonly string[] = ['today', 'dash'];

/** A tab's name, as its button has it. */
const tabName = (tab: string): string => (HIDE_TABS.find(([t]) => t === tab) ?? ['', ''])[1];

/** The page: the tab's name, its sections in order, and the way back to the layout a new install starts with. */
export function sectionsPage(tab: string): TemplateResult {
  const l = layoutOf(state.settings),
    mine = SECTIONS.filter(([t]) => t === tab),
    stay = mine.flatMap(([, k, , only]) => (only === 'hides' ? [k] : [])),
    move = orderOf(tab, l).filter(k => !stay.includes(k));
  const row = (k: string, i?: number): TemplateResult => {
    const id = `${tab}:${k}`,
      name = mine.find(x => x[1] === k)?.[2] ?? '',
      on = !l.hidden.includes(id),
      note = ROW_NOTES[id];
    const arrow = (by: -1 | 1): TemplateResult =>
      html`<button type="button" class="ib" aria-label=${`Move ${name} ${by < 0 ? 'up' : 'down'}`} data-act="secMove" data-v=${tab} data-k=${k} data-by=${String(by)} ?disabled=${by < 0 ? !i : i === move.length - 1}>${by < 0 ? '↑' : '↓'}</button>`;
    return html`<div class="nav sct" data-mkey=${k}>${i == null ? nothing : grip(name)}<span class="a"><b>${name}</b>${note ? html`<span>${note}</span>` : nothing}</span>${i == null ? nothing : html`${arrow(-1)}${arrow(1)}`}${
      HIDEABLE_KEYS.has(id)
        ? html`<button type="button" class=${on ? 'swt on' : 'swt'} role="switch" aria-checked=${String(on)} aria-label=${name} data-act="secSwitch" data-k=${id}></button>`
        : html`<span class="swt-0" aria-hidden="true"></span>`
    }</div>`;
  };
  const how = !move.length
    ? 'Switch off to hide.'
    : HELD.includes(tab)
      ? 'Drag to move, or hold a title on the page. Switch off to hide.'
      : 'Drag to move. Switch off to hide.';
  return html`<div class="ph q"><div><h2>${tabName(tab)}</h2><p class="meta">${how}</p></div><div class="ph-a"><button class="btn primary sm" data-act="pageUp">Done</button></div></div>
${move.length ? html`<div class="gp" id="secList">${move.map(row)}</div>` : nothing}${
    stay.length
      ? group(
          stay.map(k => row(k)),
          move.length ? 'Inside the Pages' : undefined
        )
      : nothing
  }
<button class="btn sm" data-act="secDefault" data-v=${tab}>Default Layout</button>`;
}

/* ---------- moving a section ---------- */

/** The rows on the page, in the order they stand. */
const rows = (): HTMLElement[] => [...document.querySelectorAll<HTMLElement>('#secList > [data-mkey]')];
/** The sections on the tab itself, in the order they stand. */
const onTab = (): HTMLElement[] => [...document.querySelectorAll<HTMLElement>('#view > [data-mkey]')];
const keyOf = (el: HTMLElement): string => el.dataset.mkey ?? '';

/** Keeps a tab's sections in a new order, one not in `keys` staying after the one it followed. */
function saveOrder(tab: string, keys: readonly string[]): void {
  act(
    () => {
      relayout(state.settings, l => {
        const out = [...new Set(keys)],
          old = orderOf(tab, l);
        old.forEach((k, i) => {
          if (out.includes(k)) return;
          const before = old
            .slice(0, i)
            .reverse()
            .find(q => out.includes(q));
          out.splice(before ? out.indexOf(before) + 1 : 0, 0, k);
        });
        l.order[tab] = out;
      });
    },
    { core: true, soon: true }
  );
}
/** Ends a drag of one of `list`: the tab is drawn again in the new order once Sortable is done with the drop, in one task, so the old order is never painted. */
const dropped =
  (tab: string, list: () => HTMLElement[]) =>
  (e: SortableEnd): void => {
    const keys = list().map(keyOf),
      moved = e.oldIndex !== e.newIndex;
    setTimeout(() => {
      dragDrop();
      if (!moved) return;
      saveOrder(tab, keys);
      rerenderKeepScroll();
    }, 0);
  };
/** Makes the page's rows draggable by their grips. */
export function mountSections(tab: string): { destroy(): void } | null {
  const S = window.Sortable,
    list = document.getElementById('secList');
  if (!S || !list) return null;
  return S.create(list, {
    // Its own group, closed both ways.
    group: { name: 'sections', pull: false, put: false },
    handle: '.sgrip',
    draggable: '[data-mkey]',
    animation: DRAG_MS,
    fallbackOnBody: true,
    onStart: e => dragStart(e.item),
    onEnd: dropped(tab, rows)
  });
}
/** Makes a tab's sections draggable where they stand, by a title held (V, 2026-12-29); a touch that moves sooner scrolls the page, and a tap folds as ever. */
export function mountHeld(tab: string): { destroy(): void } | null {
  const S = window.Sortable,
    view = document.getElementById('view');
  if (!S || !view || !HELD.includes(tab) || onTab().length < 2) return null;
  const drop = dropped(tab, onTab);
  return S.create(view, {
    group: { name: 'held', pull: false, put: false },
    handle: '#view > .sec > summary,#view > .strk',
    draggable: '#view > [data-mkey]',
    delay: HOLD_MS,
    delayOnTouchOnly: true,
    touchStartThreshold: HOLD_PX,
    animation: DRAG_MS,
    fallbackOnBody: true,
    onStart: e => {
      dragStart(e.item);
      pageDragStart(e.item);
    },
    onEnd: e => {
      pageDragEnd(e.item);
      drop(e);
    }
  });
}
/** Moves a section's row one place up or down, by its arrows or the arrow keys on its grip; the focus stays on what moved it. */
function moveRow(tab: string, k: string, by: number, focus: string): void {
  const keys = rows().map(keyOf),
    i = keys.indexOf(k),
    j = i + by;
  if (i < 0 || j < 0 || j >= keys.length) return;
  keys.splice(i, 1);
  keys.splice(j, 0, k);
  saveOrder(tab, keys);
  rerenderKeepScroll();
  const row = rows()[j];
  // At the top or the bottom the arrow pressed is off, and the other one takes the focus.
  const to = [focus, '.ib:not([disabled])']
    .map(q => row?.querySelector<HTMLElement>(q))
    .find(x => x && !x.matches('[disabled]'));
  to?.focus();
  row?.scrollIntoView({ block: 'nearest' });
  sayWith('movedWay', { up: by < 0 });
}
/** The arrow keys on a row's grip. */
export function moveSection(tab: string, handle: Element, up: boolean): void {
  const row = rows().find(el => el.contains(handle));
  if (row) moveRow(tab, keyOf(row), up ? -1 : 1, '.sgrip');
}

/** The page's taps. */
export const SECTION_ACTS: Readonly<Record<string, (t: { dataset: DOMStringMap }) => void>> = {
  secMove(t) {
    const by = Number(t.dataset.by);
    moveRow(t.dataset.v ?? '', t.dataset.k ?? '', by, `.ib[data-by="${by}"]`);
  },
  secSwitch(t) {
    const k = t.dataset.k ?? '';
    act(
      () => {
        relayout(state.settings, l => {
          l.hidden = l.hidden.includes(k) ? l.hidden.filter(x => x !== k) : [...l.hidden, k];
        });
      },
      { core: true }
    );
    rerenderKeepScroll();
  },
  secDefault(t) {
    const tab = t.dataset.v ?? '';
    act(
      () => {
        relayout(state.settings, l => {
          const { [tab]: _own, ...others } = l.order,
            dflt = defaultOrder()[tab];
          l.order = dflt ? { ...others, [tab]: dflt } : others;
          l.hidden = [...l.hidden.filter(k => !k.startsWith(`${tab}:`)), ...defaultHidden(tab)];
        });
      },
      { core: true, undo: true }
    );
    rerenderKeepScroll();
    sayWith('layoutBack', { tab: tabName(tab) });
  }
};
