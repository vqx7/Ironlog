/* A drag of things taller than the screen: a workout's exercises (workdrag.ts), a tab's sections (editsections.ts) and
   Plan's days (screens.ts). An open one is too tall for a drag to carry it past the next, so while one is held each
   shows its title alone (body.blkdrag, 02-style.css), the page scrolled so the one held stays under the finger, with
   room added above or below where the shorter page can't scroll that far; and a finger near an edge scrolls the page. */

import { bottomBarsTop } from './timer';
import { pageBy, pageMost, pageTo, pageY } from './frame';

/** The band at the top and bottom of the screen that scrolls it, how fast at the edge, and the fastest step, in pixels a frame. */
const DRAG = { edgePx: 56, speedPx: 14, maxPx: 20 } as const;
/** The class the page has while one is held. */
const TITLES = 'blkdrag';

let held = false;
/** Whether one is held now. */
export const dragging = (): boolean => held;

/* A finger near the top or bottom of the space
   between the top bar and the bars along the bottom (bottomBarsTop) scrolls
   the page, faster the closer it is. Sortable's own scrolling did not run
   for a touch drag on the window. Sortable re-reads the target every 50 ms on
   its own, so a finger held still keeps moving what it holds as the page
   scrolls. */
const edgeScroll = ((): { start(): void; stop(): void } => {
  let y: number | null = null,
    raf = 0;
  const mv = (e: Event): void => {
    const p = e instanceof TouchEvent ? e.touches[0] : e instanceof PointerEvent ? e : null;
    if (p) y = p.clientY;
  };
  const zone = (): [number, number] => {
    /* Under what covers the top of the screen: the status bar (the root's padding is its height) or what is left on
       screen of the top bar, which scrolls away with the page. Read from the bar alone, the band would go off the
       top of the screen once it had scrolled away. */
    const h = document.querySelector('header.top');
    const safe = parseFloat(getComputedStyle(document.documentElement).paddingTop) || 0;
    const top = Math.max(safe, h ? h.getBoundingClientRect().bottom : 0);
    return [top, bottomBarsTop()];
  };
  const step = (): void => {
    raf = 0;
    if (!held) return;
    if (y != null) {
      const [top, bot] = zone();
      const edge = DRAG.edgePx;
      let v = 0;
      if (y < top + edge) v = -Math.ceil(((top + edge - y) / edge) * DRAG.speedPx);
      else if (y > bot - edge) v = Math.ceil(((y - (bot - edge)) / edge) * DRAG.speedPx);
      if (v) pageBy(Math.max(-DRAG.maxPx, Math.min(DRAG.maxPx, v)));
    }
    raf = requestAnimationFrame(step);
  };
  return {
    start(): void {
      y = null;
      document.addEventListener('touchmove', mv, { passive: true });
      document.addEventListener('pointermove', mv, { passive: true });
      if (!raf) raf = requestAnimationFrame(step);
    },
    stop(): void {
      document.removeEventListener('touchmove', mv);
      document.removeEventListener('pointermove', mv);
      if (raf) cancelAnimationFrame(raf);
      raf = 0;
      y = null;
    }
  };
})();

/** One is picked up: titles alone, `it` left under the finger, and the edges scroll. With `whole`, what it is dragged past stays as it is. */
export function pageDragStart(it: HTMLElement, whole?: boolean): void {
  held = true;
  const v = document.getElementById('view');
  if (!whole && v) {
    const t0 = it.getBoundingClientRect().top;
    document.body.classList.add(TITLES);
    const want = pageY() + it.getBoundingClientRect().top - t0,
      pad = getComputedStyle(v),
      most = pageMost();
    if (want < 0) v.style.paddingTop = `${parseFloat(pad.paddingTop) - want}px`;
    if (want > most) v.style.paddingBottom = `${parseFloat(pad.paddingBottom) + Math.ceil(want - most)}px`;
    pageTo(want);
  }
  edgeScroll.start();
}
/** The titles open again; whether they were alone. */
function openUp(): boolean {
  if (!document.body.classList.contains(TITLES)) return false;
  document.body.classList.remove(TITLES);
  const v = document.getElementById('view');
  if (v) v.style.paddingTop = v.style.paddingBottom = '';
  return true;
}
/** Ends a drag the page is drawn under (a full draw mid-drag): its marks off, the room added for it taken away. */
export function pageDragStop(): void {
  held = false;
  openUp();
  edgeScroll.stop();
}
/* The scroll is moved with what opens again, so
   the one just dropped stays where the finger left it instead of the page
   going back to a position measured on the one-line list. */
/** One is let go: everything opens again around it. */
export function pageDragEnd(it: Element): void {
  const t0 = it.isConnected ? it.getBoundingClientRect().top : null;
  held = false;
  edgeScroll.stop();
  if (!openUp() || t0 == null) return;
  const t1 = it.getBoundingClientRect().top;
  if (t1 !== t0) pageBy(t1 - t0);
}

/* ---------- a title held ---------- */

/** Holding a title this long picks it up; a touch that moves sooner scrolls the page. */
export const HOLD_MS = 250;
/** How far a finger may drift while it holds. */
export const HOLD_PX = 6;
/** What holding picks up by its title, which a tap opens or folds. */
const TITLE = '.sec>summary,.strk,.pdh,.pl,#bLib .lb';
/** A title held this long and let go where it was neither opens nor folds: it was held to move it. Longer than HOLD_MS, so a slow tap is still a tap. */
const TAP_MS = 500;
/** Lets go of the tap that ends a hold, so only a tap is a tap. */
export function holdStart(): void {
  let from: { el: Element; at: number } | null = null;
  document.addEventListener(
    'touchstart',
    e => {
      const el = e.target instanceof Element ? e.target.closest(TITLE) : null;
      from = el && { el, at: e.timeStamp };
    },
    { capture: true, passive: true }
  );
  document.addEventListener(
    'click',
    e => {
      const f = from;
      from = null;
      if (!f || !(e.target instanceof Node) || !f.el.contains(e.target) || e.timeStamp - f.at < TAP_MS) return;
      e.preventDefault();
      e.stopPropagation();
    },
    true
  );
}
