/* "Edit Sections", the page every tab with sections opens from its foot: each section a row, dragged by its grip (or
   moved with the arrow keys) into the lifter's order, and switched off to hide it. The order is kept per tab in
   settings.secOrder and the hidden ones in settings.hidden; a section not listed, or not shown at the moment, keeps its
   place after the one it followed. Hidden, a section is still tracked. */

import { html, nothing } from 'lit-html';
import type { TemplateResult } from 'lit-html';
import { act } from './act';
import { HIDEABLE, HIDE_TABS, defaultHidden, defaultOrder, orderOf } from './layout';
import { rerenderKeepScroll } from './page';
import { state } from './store';
import { sayWith } from './toast';
import { DRAG_MS, dragDrop, dragStart, grip } from './view';

/** What a section's row says under its name, where the section doesn't always show. */
const ROW_NOTES: Readonly<Record<string, string>> = { 'today:injuries': 'Shows only while you have one' };

/** The tabs drawn in the lifter's own order. The others only hide: History is one list, and Settings' pages keep theirs. */
const MOVES: readonly string[] = ['today', 'dash'];

/** A tab's name, as its button has it. */
const tabName = (tab: string): string => (HIDE_TABS.find(([t]) => t === tab) ?? ['', ''])[1];

/** A tab's sections that can be moved and hidden, in the order they show: each its key and its name. */
function rowsOf(tab: string): (readonly [string, string])[] {
  const names = new Map(HIDEABLE.flatMap(([t, k, name]) => (t === tab ? [[k, name] as const] : [])));
  return orderOf(tab, state.settings.secOrder, [...names.keys()]).map(k => [k, names.get(k) ?? ''] as const);
}

/** The page: the tab's name, its sections in order, and the way back to the layout a new install starts with. */
export function sectionsPage(tab: string): TemplateResult {
  const moves = MOVES.includes(tab);
  return html`<div class="ph q"><div><h2>${tabName(tab)}</h2><p class="meta">${moves ? 'Drag to move. Switch off to hide.' : 'Switch off to hide.'}</p></div><div class="ph-a"><button class="btn primary sm" data-act="pageUp">Done</button></div></div>
<div class="gp" id="secList">${rowsOf(tab).map(([k, name]) => {
    const on = !state.settings.hidden.includes(`${tab}:${k}`),
      note = ROW_NOTES[`${tab}:${k}`];
    return html`<div class="nav" data-mkey=${k}>${moves ? grip(name) : nothing}<span class="a"><b>${name}</b>${note ? html`<span>${note}</span>` : nothing}</span><button type="button" class=${on ? 'swt on' : 'swt'} role="switch" aria-checked=${String(on)} aria-label=${name} data-act="secSwitch" data-k=${`${tab}:${k}`}></button></div>`;
  })}</div>
<button class="btn sm" data-act="secDefault" data-v=${tab}>Default Layout</button>`;
}

/* ---------- moving a row ---------- */

/** The rows on the page, in the order they stand. */
const rows = (): HTMLElement[] => [...document.querySelectorAll<HTMLElement>('#secList > [data-mkey]')];
const keyOf = (el: HTMLElement): string => el.dataset.mkey ?? '';

/** Keeps a tab's sections in a new order, one kept but not in `keys` staying after the one it followed. */
function saveOrder(tab: string, keys: readonly string[]): void {
  const out = [...new Set(keys)],
    old = state.settings.secOrder[tab] ?? [];
  old.forEach((k, i) => {
    if (out.includes(k)) return;
    const before = old
      .slice(0, i)
      .reverse()
      .find(q => out.includes(q));
    out.splice(before ? out.indexOf(before) + 1 : 0, 0, k);
  });
  act(
    () => {
      state.settings.secOrder[tab] = out;
    },
    { core: true, soon: true }
  );
}
/** Makes the rows draggable by their grips; the list is drawn again in the new order once Sortable is done with the drop, in one task, so the old order is never painted. */
export function mountSections(tab: string): { destroy(): void } | null {
  const S = window.Sortable,
    list = document.getElementById('secList');
  if (!S || !list || !MOVES.includes(tab)) return null;
  return S.create(list, {
    // Its own group, closed both ways.
    group: { name: 'sections', pull: false, put: false },
    handle: '.sgrip',
    draggable: '[data-mkey]',
    animation: DRAG_MS,
    fallbackOnBody: true,
    onStart: e => dragStart(e.item),
    onEnd: e => {
      const keys = rows().map(keyOf),
        moved = e.oldIndex !== e.newIndex;
      setTimeout(() => {
        dragDrop();
        if (!moved) return;
        saveOrder(tab, keys);
        rerenderKeepScroll();
      }, 0);
    }
  });
}
/** Moves the row a grip is on one place up or down (the arrow keys), the focus staying on it. */
export function moveSection(tab: string, handle: Element, up: boolean): void {
  const all = rows(),
    i = all.findIndex(el => el.contains(handle)),
    j = i + (up ? -1 : 1);
  if (i < 0 || j < 0 || j >= all.length) return;
  const keys = all.map(keyOf),
    [k] = keys.splice(i, 1);
  keys.splice(j, 0, k);
  saveOrder(tab, keys);
  rerenderKeepScroll();
  const el = document.querySelector<HTMLElement>(`#secList > [data-mkey="${k}"] .sgrip`);
  el?.focus();
  el?.scrollIntoView({ block: 'nearest' });
  sayWith('movedWay', { up });
}

/** The page's taps. */
export const SECTION_ACTS: Readonly<Record<string, (t: { dataset: DOMStringMap }) => void>> = {
  secSwitch(t) {
    const k = t.dataset.k ?? '';
    act(
      () => {
        const h = state.settings.hidden;
        state.settings.hidden = h.includes(k) ? h.filter(x => x !== k) : [...h, k];
      },
      { core: true }
    );
    rerenderKeepScroll();
  },
  secDefault(t) {
    const tab = t.dataset.v ?? '';
    act(
      () => {
        const s = state.settings,
          { [tab]: _own, ...others } = s.secOrder,
          dflt = defaultOrder()[tab];
        s.secOrder = dflt ? { ...others, [tab]: dflt } : others;
        s.hidden = [...s.hidden.filter(k => !k.startsWith(`${tab}:`)), ...defaultHidden(tab)];
      },
      { core: true, undo: true }
    );
    rerenderKeepScroll();
    sayWith('layoutBack', { tab: tabName(tab) });
  }
};
