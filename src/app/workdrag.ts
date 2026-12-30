/* An exercise of the session dragged by its handle (from workout.ts), as
   every tall thing on a page is (pagedrag.ts), and the order kept through act (moveCard). */

import { state } from './store';
import { DRAG_MS, dragStart, dragDrop } from './view';
import type { SortableEnd } from './view';
import { W } from './workstate';
import { moveCard } from './worksets';
import { cardsOf } from './session';
import { rerenderKeepScroll } from './page';
import { sayWith } from './toast';
import { pageDragEnd, pageDragStart } from './pagedrag';

/* The session's exercises are dragged by their ⠿ handle. lit-html owns
   their nodes, so the exercise dragged goes back where it was drawn
   (view.ts, dragDrop) before the session changes and the screen is drawn in
   the new order, as a drag on Plan or a section does. A field still focused when the
   drag starts would get its focus back by place after the move, on whichever
   exercise landed there, so it is left first. */
/** Makes the session's exercises draggable, when the drag library is loaded and there are two or more; its teardown, or null. */
export function mountBlockDrag(): { destroy(): void } | null {
  const S = window.Sortable;
  const v = document.getElementById('view');
  if (!S || !state.draft || !v || v.querySelectorAll('section.block').length < 2) return null;
  return S.create(v, {
    group: { name: 'blocks', pull: false, put: false },
    handle: '.bgrip',
    draggable: 'section.block',
    animation: DRAG_MS,
    fallbackOnBody: true,
    onStart: (e: { item: HTMLElement }) => {
      dragStart(e.item);
      if (W.foldT) clearTimeout(W.foldT);
      W.foldT = null;
      const f = document.activeElement;
      if (f instanceof HTMLElement && f.matches('#view input,#view textarea'))
        try {
          f.blur();
        } catch (x) {
          // Focus is best effort; the drag goes on either way.
        }
      pageDragStart(e.item);
    },
    onEnd: (e: SortableEnd) => {
      pageDragEnd(e.item);
      const a = e.oldDraggableIndex,
        b = e.newDraggableIndex;
      dragDrop();
      if (a == null || b == null || a === b || !state.draft) {
        rerenderKeepScroll();
        return;
      }
      const card = cardsOf(state.draft.ex)[a];
      if (card) moveCard(card[0], b);
      rerenderKeepScroll();
      sayWith('movedTo', { pos: b + 1 });
    }
  });
}
