/* The session screen's state between draws (from workout.ts): which
   exercise is open, the set an auto-mark waits on, the row whose load is
   marked, the effort strip open, the folds waiting, an
   exercise being dragged, and the hook the screen draws itself again
   through, with the handles that find a block again after a move or a
   normalize (BlkRef). One object (W) holds what more than one module of the
   session screen changes, so each reads the same value; workoutFullDraw
   resets what a full draw starts afresh. Nothing here draws or writes the
   log. */

import { state, ui } from './store';
import type { DraftLike, BlkRef } from './session';
import type { DraftSet, DraftBlock } from './types';
/** What more than one module of the session screen changes between draws, read and written through W. */
interface WorkState {
  // A pending fold, the exercise drag and the timer for the blocks waiting to move up.
  foldT: ReturnType<typeof setTimeout> | null;
  blockDrag: boolean;
  orderT: ReturnType<typeof setTimeout> | null;
  // The set waiting to be confirmed after auto-mark (sDone's 15 s), the set whose auto-mark waits for its effort strip or its load field, and a far-off number answered Log it.
  lastAuto: { b: BlkRef | null; s: number; t: number } | null;
  pendAuto: { b: BlkRef | null; s: number } | null;
  oddOk: string | null;
  /* The row whose tick waits for its weight or whose load Finish asked
     for: its load field is marked until a load is typed into it or the screen
     is drawn afresh. */
  needAt: { b: BlkRef | null; s: number } | null;
  // Where the last touch landed, for the blur a phone fires before the tap it leads to (auto-mark's routes).
  lastDown: { el: Element | null; t: number };
  // The effort strip open under a set (StripAt).
  stripAt: StripAt | null;
  /** The lift you last ticked, typed in or stepped: minus and plus show on it while it has a set left (liftsOn). */
  onLift: BlkRef | null;
  /** The set you last typed in, touched, stepped or unticked; null after a tick of yours. Read through heldAt alone, which says whether you are still on it. */
  onSet: SetRef | null;
  /** The set whose gray reps were the first ever logged by a tap: a line under it says so, until the next tick. */
  grayAt: { b: BlkRef | null; s: number } | null;
  /* A block done this visit folds a moment after its last tick (FOLD_MS.tick,
     or FOLD_MS.effort once its effort is picked), not on the tick: the lifter
     sees the tick and the effort strip first. Until then it is drawn open. */
  foldWait: WeakSet<DraftBlock>;
  /** Lifts with nothing logged left open above the one just started, since folding them would move what is under the finger (onLiftDraw). */
  stay: WeakSet<DraftBlock>;
  /** The warm-ups shown as rows, not in one line (warmFolded): opened by a tap on it, or made from another set today. */
  warmRow: WeakSet<DraftSet>;
  /** The set whose partials, or two sides, are being typed under it (setextras.ts). */
  extra: { b: BlkRef | null; s: number; pt: boolean; lr: boolean } | null;
  // The load field a tap just focused, whose selection is made again when the tap is released.
  selAgain: HTMLInputElement | null;
  // The load field just focused whose number the first key replaces (and backspace clears), until a key, a tap on it or leaving it.
  replaceNext: HTMLInputElement | null;
}
/** How long a block done this visit waits to fold, in milliseconds: after its last tick, after its effort is picked, and again while an effort strip is open; and how long the glide to the next exercise takes. */
export const FOLD_MS = { tick: 1200, effort: 900, strip: 1500, glide: 320 } as const;

/** The session screen's state between draws (WorkState). */
export const W: WorkState = {
  foldT: null,
  blockDrag: false,
  orderT: null,
  lastAuto: null,
  pendAuto: null,
  oddOk: null,
  needAt: null,
  lastDown: { el: null, t: 0 },
  stripAt: null,
  onLift: null,
  onSet: null,
  grayAt: null,
  foldWait: new WeakSet<DraftBlock>(),
  stay: new WeakSet<DraftBlock>(),
  warmRow: new WeakSet<DraftSet>(),
  extra: null,
  selAgain: null,
  replaceNext: null
};

/** A tap's element as the page's handler gives it: its data attributes. */
export type Tap = { dataset: DOMStringMap };

/** The session in progress, as the screen reads and changes it. */
export type Draft = DraftLike;

/* ---------- what is kept beside the session, this visit only ---------- */

/* A ticked set whose load is cleared is unticked and waits for its weight:
   a load typed, or the checkmark
   tapped on its grey load, ticks it again as the same set, so the rest under
   way is not started over. In this visit only. */
/** The rows unticked because their load was cleared, to be ticked again as the same set. */
export const unloaded = new WeakSet<DraftSet>();

// The set an adjustment came from, by object, so a row added or removed above it cannot move it onto another set; after a reload or a merge, by its row id.
export const adjSrc = new WeakMap<DraftBlock, DraftSet>();

/* An exercise opened again after it folded stays open when exercises around
   it move: the block itself is remembered as well as its place. */
const blkOpenObj = new WeakSet<DraftBlock>();

/* What an edit of a saved session holds, to tell whether anything changed
   (Cancel on an untouched edit does not ask "Discard this session?"). Kept in
   memory per draft; after a reload the edit asks as before. */
/** The fingerprint an edit from History started from, by the edit's draft id. */
export const editFp0 = new Map<string, string>();

/* The session screen draws itself again through one hook: the set logic and
   Finish sit in modules below the screen (worksets.ts, workfinish.ts), which
   cannot import it without a circle, so the screen gives its draw here when
   it starts (workoutStart). */
let drawer: (() => void) | null = null;

/** Gives the session screen's draw, once, at start. */
export function onRedraw(f: () => void): void {
  drawer = f;
}

/** Draws the session screen again in place, where it is on screen: lit-html changes only what differs, so the field being typed in and its caret stay. */
export function redraw(): void {
  if (drawer) drawer();
}

/** The blocks waiting to move up after their first tick, in the order ticked. */
export const orderQ: DraftBlock[] = [];

// Loads far from last time's, said once per exercise per session (mixCheck).
export const mixSeen = new Set<string>();

// Where a block was before its first tick moved it up: an untick within half a minute puts it back.
export const ordBack = new WeakMap<DraftBlock, { i: number; t: number }>();

// Keyed by session too, so a block opened in one session is not open in the next.
const blkKey = (bi: number, b: DraftBlock): string => ((state.draft && state.draft.id) || '') + ':' + bi + ':' + b.exId;

/** Whether a block was opened again after it folded, by its place or itself. */
export const blkIsOpen = (bi: number, b: DraftBlock): boolean => ui.blkOpen.has(blkKey(bi, b)) || blkOpenObj.has(b);

/* Any exercise folds by hand, done or not (V 2026-11-09: in a blank session every exercise added stayed open): held by its place and itself, as an opened one is. A done exercise also folds
   by itself a moment after its last tick in a session, not in an edit, where all are done and the lifter came to
   change them. */
const blkShutObj = new WeakSet<DraftBlock>();
/** Whether an exercise was folded by hand. */
export const blkIsShut = (bi: number, b: DraftBlock): boolean => ui.blkShut.has(blkKey(bi, b)) || blkShutObj.has(b);

/** Folds an exercise by hand, and forgets that it was opened again. */
export function blkShut(bi: number, b: DraftBlock): void {
  ui.blkShut.add(blkKey(bi, b));
  blkShutObj.add(b);
  ui.blkOpen.delete(blkKey(bi, b));
  blkOpenObj.delete(b);
}

/** Forgets that a block was folded by hand. */
export function blkUnshut(bi: number, b: DraftBlock): void {
  ui.blkShut.delete(blkKey(bi, b));
  blkShutObj.delete(b);
}

/** Blocks opened by hand while they had sets left: once done they fold as the others do. */
export const openAhead = new WeakSet<DraftBlock>();
/** Forgets that a block was opened by hand. */
export function blkUnopen(bi: number, b: DraftBlock): void {
  ui.blkOpen.delete(blkKey(bi, b));
  blkOpenObj.delete(b);
  openAhead.delete(b);
}

/** Opens a block again after it folded, by its place and the block itself. */
export function blkOpen(bi: number, b: DraftBlock): void {
  ui.blkOpen.add(blkKey(bi, b));
  blkOpenObj.add(b);
  blkUnshut(bi, b);
}

/** Runs a change to the session's exercise order and carries each block's open state to its new place. */
export function keepOpen<T>(fn: () => T): T {
  const d = state.draft;
  if (!d) return fn();
  const was = new Set(d.ex.filter((b, i) => blkIsOpen(i, b)));
  const shut = new Set(d.ex.filter((b, i) => blkIsShut(i, b)));
  const r = fn();
  const dd = state.draft;
  if (dd)
    dd.ex.forEach((b, i) => {
      const k = blkKey(i, b);
      if (was.has(b)) {
        ui.blkOpen.add(k);
        blkOpenObj.add(b);
      } else ui.blkOpen.delete(k);
      if (shut.has(b)) {
        ui.blkShut.add(k);
        blkShutObj.add(b);
      } else ui.blkShut.delete(k);
    });
  return r;
}

/* A block in the session over time. Its place changes whenever exercises move; the block itself is the same one for as
   long as it is in the workout, whatever saves or syncs (store.ts sameWorkout), but one taken out and put back by
   an Undo's merge comes back as another. The id made with the exercise survives both, so it leads, with
   the object and then the place behind it for a session started on a build before r46, which has no id. */
/** A block of the session held so a move or a redraw finds it again, or null. */
export function blkRef(bi: number): BlkRef | null {
  const d = state.draft;
  const b = d && d.ex[bi];
  return b ? { bid: b.bid || null, b, i: bi } : null;
}

/** Where a held block is now, or -1. */
export function blkIdx(r: BlkRef | null | undefined): number {
  const d = state.draft;
  if (!d || !r || !r.b) return -1;
  if (r.bid) return d.ex.findIndex(x => x.bid === r.bid);
  const j = d.ex.indexOf(r.b);
  if (j >= 0) return j;
  const k = d.ex[r.i];
  return k && k.exId === r.b.exId ? r.i : -1;
}

/* The set you are on, held between draws: by its row id, which keeps it when rows are added above (a warm-up goes in at
   the top), else by its place, for a session started before rows had ids; with the lift's rows as they stood, by the
   same key, and which were ticked. The hold ends by itself once the lift has moved on (heldAt), so nothing that adds a
   row or logs a set has to know of it. */
/** The set you are on, by its key, and which of its lift's rows were ticked as it was held. */
interface SetRef {
  b: BlkRef | null;
  key: string | number;
  rows: ReadonlyMap<string | number, boolean>;
}
// A row's key: its id, else its place.
const rowKey = (s: DraftSet, i: number): string | number => (typeof s.rid === 'string' ? s.rid : i);

/** Set si of block bi as the set you are on, to be held, or null when there is none. */
export function setRef(bi: number, si: number): SetRef | null {
  const b = state.draft && state.draft.ex[bi];
  const s = b && b.sets[si];
  return b && s
    ? { b: blkRef(bi), key: rowKey(s, si), rows: new Map(b.sets.map((x, i) => [rowKey(x, i), !!x.done])) }
    : null;
}

/** Where the set you are on (W.onSet) is in block bi, or -1: in another lift, gone, or left behind, a row added to the lift since or, the set itself done, another one ticked. */
export function heldAt(bi: number): number {
  const r = W.onSet;
  const b = state.draft && state.draft.ex[bi];
  if (!r || !b || blkIdx(r.b) !== bi) return -1;
  const at = b.sets.findIndex((x, i) => rowKey(x, i) === r.key);
  const done = at >= 0 && !!b.sets[at].done;
  const movedOn = b.sets.some((x, i) => {
    const was = r.rows.get(rowKey(x, i));
    return was === undefined || (done && i !== at && !!x.done && !was);
  });
  return movedOn ? -1 : at;
}

/* Null when the row is gone. A field still focused when its row goes (− Set,
   Swap, Undo, another phone's change) fires its pending change for a set that
   is no longer there. */
/** The set a field or button stands for, by its data-b and data-s, or null. */
export function draftSet(t: Tap): DraftSet | null {
  const b = state.draft && state.draft.ex[Number(t.dataset.b)];
  return (b && b.sets[Number(t.dataset.s)]) || null;
}

/** A touch this many milliseconds ago is where the lifter went (an iPhone's buttons never take focus). */
const TOUCH_MS = 700;
/** What was touched just now, if not `t` itself: where the lifter went as `t` was left. */
export const touched = (t?: Element): Element | null =>
  Date.now() - W.lastDown.t < TOUCH_MS && W.lastDown.el !== t ? W.lastDown.el : null;

/** The effort strip open under a set this visit: the block, held, and the row; a full redraw closes it. */
interface StripAt {
  b: BlkRef | null;
  s: number;
}

/** Whether row si's load field is the one marked as needing a load. */
export function needHere(bi: number, si: number): boolean {
  return !!W.needAt && W.needAt.s === si && blkIdx(W.needAt.b) === bi;
}

/** The load fields showing a grey load put in to be typed over (workoutFocus, workout.ts). */
export const greyIn = new WeakSet<HTMLInputElement>();
