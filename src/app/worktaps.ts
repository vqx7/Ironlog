/* The session screen's taps: every button on it by its data-act (WORKOUT_ACTS, reached
   through events.ts's table), a set ticked, stepped, added or removed, an exercise removed, a warm-up added, and the
   sheets they open. Each change to the session in progress goes through act. What the screen opens is reached by the
   button's data-act through events.ts's table: the exercise menu, the
   picker, Short on time, the calibration set, the heaviest load, the load step, the note, Type or dictate sets, a
   lift's history and muscles, Pick for me, and the recap. */

import { act } from './act';
import { parkedHere, unpark } from './park';
import { CARDIOL } from './library';
import { linkToggle } from './routines';
import { DROP_START, WARM_RAMP, LIGHT_SHARE, repStep } from './formulas';
import { count, today, numIn, uid, EPS, pctOf, HUNDREDTHS } from './util';
import { fmtDateFrom } from './format';
import { cleanDraftCardio, LOAD_MAX } from './normalize';
import { BWASK_KEY, GRAYTIP_KEY, prefGet, prefSet } from './storage';
import {
  effW,
  EX,
  fromDOf,
  heavierLoad,
  liftU,
  lighterLoad,
  lightZero,
  oddLoad,
  toDOf,
  itemName,
  greyR,
  oddReps
} from './live';
import { showTab, state, ui } from './store';
import {
  blockDone,
  cardOf,
  cardsOf,
  newRow,
  editFp,
  madeLoad,
  setLoad,
  setName,
  draftCardio,
  notWarm,
  warmLeft
} from './session';
import { onUnitSteps, unitOnGrid } from './units';
import type { Unit, DraftBlock, DraftSet } from './types';
import { setShort } from './display';
import { coarse } from './env';
import {
  W,
  blkIdx,
  blkOpen,
  blkShut,
  blkRef,
  setRef,
  draftSet,
  editFp0,
  keepOpen,
  ordBack,
  redraw,
  openAhead,
  FOLD_MS
} from './workstate';
import type { Draft, Tap } from './workstate';
import {
  noteAsked,
  adjSync,
  assessSet,
  prRetell,
  prSaid,
  autoFold,
  foldSoon,
  heldDraw,
  warmFolded,
  freeLoad,
  draftEntered,
  keepLiftMachine,
  takeBackMachine,
  mixCheck,
  cardIndex,
  lineOut,
  moveCard,
  pairCards,
  refreshBlock,
  repairSupersets,
  rirClose,
  rirShowStrip,
  rowBlank,
  setDone,
  stepCard,
  restNext,
  shownAs,
  CAL_OFFER,
  doneChanged,
  onLiftDraw,
  orderUp,
  liftStays,
  prOfBatch,
  stepTo,
  keepNext,
  toGray,
  appAsk,
  canRepeat
} from './worksets';
import { finish, finishNow, letGo } from './workfinish';
import { LIMITS, EFFORT_TOP, TRASH_DAYS } from './records';
import { closeModal, confirmBox, render, rerenderKeepScroll } from './page';
import { say, sayWith } from './toast';
import { startTimer, stopTimer, timer, wakeOff } from './timer';
import { stripIs } from './workout';
import { pageTo } from './frame';
import { isMain, isMissed, isWork, hasReps } from './setkinds';
import { showWorkout } from './history';

/** After an auto-mark, a tap on that set's checkmark within this many milliseconds confirms it rather than undoing it. */
const AUTO_CONFIRM_MS = 15000;
/** An exercise a tick moved up goes back when its sets are all unticked within this many milliseconds. */
const REORDER_BACK_MS = 30000;

// The block a tap names by its data-b, or null.
const tapBlock = (t: Tap): DraftBlock | null => (state.draft && state.draft.ex[Number(t.dataset.b)]) || null;

/** A set of the workout, by its block and its place in it. */
interface At {
  b: DraftBlock;
  si: number;
}
/** The sets not done of some blocks, warm-ups and drop sets too. */
export const leftIn = (blocks: readonly DraftBlock[]): At[] =>
  blocks.flatMap(b => b.sets.flatMap((s, si) => (s.done ? [] : [{ b, si }])));
/** Whether a set is for a tap of its own: no weight or reps to take, or a number far off, asked about where it is. */
export function unfit(d: Draft, b: DraftBlock, si: number): boolean {
  const s = b.sets[si],
    ex = EX(b.exId),
    x = shownAs(d, b, si);
  return (
    (!ex.bw && !ex.timed && x.w == null) ||
    (!hasReps(s) && !(Number(x.r) > 0)) ||
    (isMissed(s) && isMain(s) && lightZero(b, si, d.date)) ||
    (s.w != null && isMain(s) && !!oddLoad(b, si, d.date)) ||
    !!oddReps(b, s)
  );
}
/** Logs sets as their rows show them, in one change with Undo, and gives them. What each shows is read before any is ticked: a tick can move the gray numbers after it, and the lifter did what was on the screen at the tap. */
export function logRows(d: Draft, rows: readonly At[]): DraftSet[] {
  const shown = rows.map(x => ({ ...x, s: x.b.sets[x.si], as: shownAs(d, x.b, x.si) }));
  act(
    () => {
      for (const x of shown) noteAsked(d, x.b, x.si);
      for (const { b, si, s, as } of shown) {
        setLoad(s, as.w, as.u, s.ap === null ? 'me' : 'app');
        s.r = as.r;
        s.done = true;
        assessSet(d.ex.indexOf(b), si);
      }
    },
    { inProgress: true, undo: true }
  );
  return shown.map(x => x.s);
}
/** Opens lift bi of the workout by hand: one with sets left is the lift you are on from then. It stays where it was on the screen. */
function openLift(bi: number): void {
  const d = state.draft,
    b = d?.ex[bi];
  if (!d || !b) return;
  const card = cardOf(d.ex, b),
    left = !card.every(blockDone);
  for (const x of card) {
    if (left) openAhead.add(x);
    blkOpen(d.ex.indexOf(x), x);
  }
  (left ? onLiftDraw : heldDraw)(bi, redraw);
}
/** Goes to a set that needs a number of its own, its lift open and the field that lacks it marked and focused. */
export function toField(d: Draft, b: DraftBlock, si: number): void {
  const bi = d.ex.indexOf(b),
    ex = EX(b.exId);
  const f = !(Number(shownAs(d, b, si).w) > 0) && (ex.assist || (!ex.bw && !ex.timed)) ? 'w' : 'r',
    field = (): HTMLInputElement | null =>
      document.querySelector(`.sg input[data-f="${f}"][data-b="${bi}"][data-s="${si}"]`);
  if (!field()) openLift(bi);
  W.needAt = { b: blkRef(bi), s: si };
  redraw();
  const el = field();
  el?.scrollIntoView({ block: 'center' });
  el?.focus();
}
/** "Same as Last Time": the sets left of some blocks show last time's in gray, load and reps, with Undo. */
export function sameAsLast(blocks: readonly DraftBlock[]): void {
  const left = blocks.filter(canRepeat);
  if (!left.length) {
    say('noLastTime');
    return;
  }
  act(
    () => {
      for (const b of left) {
        b.same = true;
        appAsk(b);
      }
    },
    { inProgress: true, undo: true }
  );
  const days = [...new Set(left.map(b => b.prevOn))];
  rerenderKeepScroll();
  sayWith('filledSame', { from: days.length === 1 && days[0] ? fmtDateFrom(days[0], today()) : null });
}
/** Puts a set just unticked back to its gray numbers, where they are the ones it holds. */
function backToGray(d: Draft, b: DraftBlock, si: number): void {
  const s = b.sets[si];
  if (s.r != null && +s.r === greyR(b, si)) s.r = null;
  freeLoad(b, si, d.date);
}
/** After sets of a lift were logged or skipped together: it folds after its moment once done, and the screen stays where it was. */
function settled(d: Draft, b: DraftBlock): void {
  const card = cardOf(d.ex, b);
  W.onSet = null;
  if (card.every(blockDone)) foldSoon(card);
  onLiftDraw(d.ex.indexOf(b), redraw);
  if (W.foldT) clearTimeout(W.foldT);
  const ref = blkRef(d.ex.indexOf(b));
  W.foldT = setTimeout(() => autoFold(ref), FOLD_MS.tick);
}

/** How many warm-ups stand at the top of a lift. */
const warmsAt = (b: DraftBlock): number => {
  const n = b.sets.findIndex(notWarm);
  return n < 0 ? b.sets.length : n;
};
/** The load of a warm-up put after the `at` ones a lift has: a share of its working load, climbing to it; null with none to go by. */
function warmLoad(d: Draft, b: DraftBlock, at: number): number | null {
  let base = 0;
  for (let i = 0; i < b.sets.length; i++) {
    const s = b.sets[i];
    if (!isMain(s)) continue;
    const w = +(effW(b, i, d.date) ?? 0) || 0;
    if (w > 0) {
      base = w;
      break;
    }
  }
  if (!base) base = Math.max(0, ...b.sets.map((_, i) => +(effW(b, i, d.date) ?? 0) || 0));
  const n = b.sets.filter(s => s.warm).length;
  const frac = WARM_RAMP[Math.min(n, WARM_RAMP.length - 1)];
  let w = base > 0 ? lighterLoad(EX(b.exId), b.plan, base, base * frac) : null;
  /* Each warm-up a step heavier than the one before where the loads allow: on a 10 lb step a 50 lb curl's
     third warm-up came out at 30 again, the second's load; it takes the next load up, at most the ramp's top share
     of the working load, so a warm-up never reaches it. Where no load fits there, it repeats the one before, never
     a lighter one (not 20, 25, then 20 for a 30 kg bench on 5 kg steps). */
  const prev = at > 0 ? +(effW(b, at - 1, d.date) ?? 0) || 0 : 0;
  const top = WARM_RAMP[WARM_RAMP.length - 1] ?? frac;
  if (w != null && prev > 0 && w <= prev + EPS) {
    const up = base * top > prev ? heavierLoad(EX(b.exId), b.plan, prev, base * top) : null;
    w = up != null && up < base - EPS ? up : prev;
  }
  return w;
}

/* − Set. It takes the last row that holds nothing of the lifter's (no tick, no reps, no RIR, and a load that is only
   the app's suggestion), quietly. When every row holds something, the last one not ticked goes, a logged set only after,
   with Undo and no question (V, 2026-12-25). The last set takes the exercise with it (item 130): an exercise is never
   left with no sets, so it is then removed as Remove from Today does, asking first if the set holds anything. */
function setRemove(t: Tap): void {
  const d = state.draft;
  const bi = Number(t.dataset.b);
  const b = d && d.ex[bi];
  if (!d || !b || !b.sets.length) return;
  // Last time's warm-ups are none of the sets it counts: they go by "− Warm-Up Set", or with nothing else left.
  const works = b.sets.some(notWarm);
  const lastOf = (want: (x: DraftSet) => boolean): number =>
    b.sets.reduce((k, x, i) => (want(x) && !(works && x.warm && x.wr != null) ? i : k), -1);
  const blank = lastOf(rowBlank),
    open = lastOf(x => !x.done);
  if (blank >= 0 && b.sets.length > 1) {
    act(() => setOut(b, blank), { inProgress: true });
    rerenderKeepScroll();
  } else removeSet(b, blank >= 0 ? blank : open >= 0 ? open : b.sets.length - 1);
}
/** Takes one set out of a lift, with Undo: a lift's only one takes the lift with it. */
function removeSet(b: DraftBlock, si: number): void {
  const d = state.draft,
    x = b.sets[si];
  if (!d || !x) return;
  // The last set of one line of a lift's plan takes that line with it, its others staying.
  if (b.sets.length === 1 && cardOf(d.ex, b).length === 1) {
    blockRemove({ dataset: { b: String(d.ex.indexOf(b)) } });
    return;
  }
  act(() => setOut(b, si), { inProgress: true, undo: true });
  rerenderKeepScroll();
  say(x.done ? 'loggedSetRemoved' : 'setRemoved');
}

/** A set taken out of a block, and with its last one the block, a line of its lift's plan. Called inside a change given to act. */
function setOut(b: DraftBlock, at: number): void {
  b.sets.splice(at, 1);
  if (b.sets.length) adjSync(b);
  else lineOut(b);
}

/* Removing an exercise: one with logged or typed sets asks
   first, naming how many; an untouched one goes, with an Undo. Back
   after the exercise it followed, which an automatic reorder may have moved. */
function blockRemove(t: Tap): void {
  const d = state.draft;
  const blk = tapBlock(t);
  if (!d || !blk) return;
  const did = d.id,
    card = cardOf(d.ex, blk),
    sets = (of: (x: DraftSet) => boolean): number => card.reduce((n, b) => n + b.sets.filter(of).length, 0);
  const loggedNow = (): number => sets(x => !!x.done);
  const typedLeft = (): number => sets(x => !x.done && (+(x.r ?? 0) > 0 || x.rir != null));
  const logged = loggedNow(),
    typed = typedLeft();
  const go = (): void => {
    const dd = state.draft;
    const bi = dd && dd.id === did ? dd.ex.indexOf(card[0]) : -1;
    // Gone, or with other sets than the question named (another phone's): left as it is.
    if (!dd || bi < 0 || loggedNow() !== logged || typedLeft() !== typed) {
      if (ui.modal) closeModal();
      say('exerciseChanged');
      rerenderKeepScroll();
      return;
    }
    const prevBlk = bi > 0 ? dd.ex[bi - 1] : null;
    let handed: DraftBlock[] = [];
    let paired = (): void => undefined;
    act(
      () => {
        handed = keepLiftMachine(dd, card);
        keepOpen(() => dd.ex.splice(bi, card.length));
        paired = repairSupersets(dd);
      },
      {
        inProgress: true,
        undo: () => {
          const d3 = state.draft;
          if (!d3 || d3.id !== did) return false;
          const k = prevBlk ? d3.ex.indexOf(prevBlk) : -1;
          d3.ex.splice(prevBlk == null ? 0 : k >= 0 ? k + 1 : Math.min(bi, d3.ex.length), 0, ...card);
          takeBackMachine(d3, handed);
          paired();
          return true;
        }
      }
    );
    rerenderKeepScroll();
    say('exerciseRemoved');
  };
  if (logged || typed) {
    if (ui.modal) closeModal();
    confirmBox(
      `Remove ${itemName(blk)}?`,
      `${logged ? `${logged} logged set${logged === 1 ? '' : 's'}` : ''}${logged && typed ? ' and ' : ''}${typed ? `${typed} typed set${typed === 1 ? '' : 's'}` : ''} ${logged + typed === 1 ? 'goes' : 'go'} with it. You can **Undo** it right after.`,
      'Remove Exercise',
      go,
      true
    );
    return;
  }
  go();
}

/* A filled cardio entry goes with an Undo, like a set with reps; an empty one goes quietly. */
function cardioRemove(t: Tap): void {
  const d = state.draft;
  const list = d && d.cardio;
  const i = Number(t.dataset.c);
  const c = list && list[i];
  if (!d || !list || !c) return;
  if ((c.min || 0) > 0 || (c.hr || 0) > 0 || (c.note || '').trim()) {
    const did = d.id,
      min = c.min;
    confirmBox(
      `Remove ${(CARDIOL[c.kind || ''] || 'entry').toLowerCase()}?`,
      `${c.min ? c.min + ' min' : 'An entry with your notes'}. You can **Undo** it right after.`,
      'Remove',
      () => {
        const dd = state.draft;
        const l2 = dd && dd.id === did ? dd.cardio : null;
        const j = l2 ? l2.indexOf(c) : -1;
        // Gone, or with other minutes than the question named (another phone's): left as it is.
        if (!l2 || j < 0 || c.min !== min) {
          say('entryChanged');
          rerenderKeepScroll();
          return;
        }
        act(
          () => {
            l2.splice(j, 1);
          },
          {
            inProgress: true,
            undo: () => {
              const d3 = state.draft;
              if (!d3 || d3.id !== did) return false;
              const l3 = d3.cardio || (d3.cardio = []);
              l3.splice(Math.min(j, l3.length), 0, c);
              return true;
            }
          }
        );
        rerenderKeepScroll();
        sayWith('cardioRemoved', { what: CARDIOL[c.kind || ''] || 'Entry' });
      },
      true
    );
    return;
  }
  act(
    () => {
      list.splice(i, 1);
    },
    { inProgress: true }
  );
  rerenderKeepScroll();
}

/** The session screen's taps, by data-act: each change to the session in progress through act. */
export const WORKOUT_ACTS: Readonly<Record<string, (t: Tap) => void>> = {
  /* With auto-done on, leaving the reps field marks the set done, and on a
     phone that blur happens a moment before the tap on the checkmark lands.
     Without this guard the tap would immediately undo the auto-mark. The
     first tap on that set's checkmark confirms it for AUTO_CONFIRM_MS,
     until another set is touched: typing reps, picking RIR and then tapping
     the checkmark is the natural order, and must not untick the set. A
     second tap undoes it. Tapping done on
     an empty reps field logs the grey number in it (see greyR), like the
     paper log you copy from; warm-ups and drops have theirs; a typed 0 is a
     missed set (V), ticked as typed. Unticked:
     numbers that are what the row shows in grey go back to grey, so a tap by
     mistake leaves nothing typed for Finish to offer to save, and an
     exercise the tick moved up goes back if it has no set left ticked,
     within REORDER_BACK_MS. */
  sDone(t) {
    const bi = Number(t.dataset.b),
      si = Number(t.dataset.s);
    const s = draftSet(t);
    const d = state.draft;
    if (!s || !d) return;
    if (W.lastAuto && (blkIdx(W.lastAuto.b) !== bi || W.lastAuto.s !== si)) W.lastAuto = null;
    /* A tick of yours moves minus and plus on, to the set to do next; an untick keeps them on the set unticked.
       The checkmark tapped after auto-mark keeps the tick and is a tick of yours too. */
    if (W.lastAuto && Date.now() - W.lastAuto.t < AUTO_CONFIRM_MS && s.done) {
      W.lastAuto = null;
      W.onSet = null;
      onLiftDraw(bi, redraw, si);
      return;
    }
    const b = d.ex[bi];
    const noReps = !s.done && !hasReps(s);
    const lr = noReps && b ? greyR(b, si) : null;
    if (noReps && (lr == null || !(lr > 0))) {
      say('enterRepsFirst');
      return;
    }
    const was = !!s.done;
    W.onSet = was ? setRef(bi, si) : null;
    // Storage that refuses the mark would say it at every workout, so it is not said at all.
    W.grayAt = lr != null && b && !prefGet(GRAYTIP_KEY) && prefSet(GRAYTIP_KEY, '1') ? { b: blkRef(bi), s: si } : null;
    /* The whole tap is one change, saved once (act runs the changes made
       inside it as its own): the grey reps taken, the tick, and on an untick
       the numbers put back to grey and the exercise moved back. Written in
       two saves, a second tab's merge of the first could lose the second,
       the tick. */
    act(
      () => {
        if (lr != null) s.r = Math.round(lr);
        setDone(bi, si, !was);
        if (!was || !b) return;
        backToGray(d, b, si);
        const o = ordBack.get(b);
        if (o && !b.sets.some(x => x.done) && Date.now() - o.t < REORDER_BACK_MS) {
          ordBack.delete(b);
          moveCard(b, o.i);
        }
      },
      { inProgress: true }
    );
    if (was) rerenderKeepScroll();
  },
  /* The new working set copies the last working set's load, not a drop set's
     (DROP_START) or a warm-up's. Grey by default: the new row shows the load above
     it, or what the last set ticked asks for, as a planned row under it would
     have (V: after 300 x 1, + Set copied 300). Filled in, it takes that load, the app's as a load carried down is,
     so − Set takes the row back as it came and a load typed above moves it. */
  sAdd(t) {
    const d = state.draft;
    const b = tapBlock(t);
    if (!d || !b) return;
    act(
      () => {
        const ld = b.sets.reduce((k, y, i) => (y.done && isWork(y) && !y.drop ? i : k), -1);
        b.sets.push(newRow());
        if (ld >= 0) assessSet(d.ex.indexOf(b), ld);
      },
      { inProgress: true }
    );
    rerenderKeepScroll();
  },
  /* Minus and plus: from what the row holds, else what it shows in grey, to the next load on the lift's list
     or one rep (five seconds on a hold) either way, written as the number typed in the field would be: the same carry
     to the rows below, and on a set ticked the same checks as a number typed there (doneChanged). They never tick or
     untick a set, and the set stepped is the one you are on. One change, saved once. */
  sStep(t) {
    const bi = Number(t.dataset.b),
      si = Number(t.dataset.s);
    const d = state.draft;
    const b = tapBlock(t);
    const s = b && b.sets[si];
    if (!d || !b || !s) return;
    const ex = EX(b.exId);
    const dir = t.dataset.d === '-1' ? -1 : 1;
    const f = t.dataset.sf === 'w' ? 'w' : 'r';
    let w: number | null = null,
      wu: Unit | null = null,
      r: number | null = null;
    if (f === 'w') {
      if (ex.assist) return;
      const to = stepTo(b, si, dir, d.date);
      if (to == null) return;
      /* The next load on the lift's list is a weight of its equipment, made on that equipment's steps in its unit: it
         is stored as that number typed in that unit would be, with that unit, so a 25 lb dumbbell on a lift shown in kg
         is 25 lb, never 11.34 kg read back as neither. One on no unit's steps is stored as the number typed in the
         lift's unit, to the hundredth a field takes (the field shows such a number to a tenth, and stored from that
         text a 1.25 kg step would go 41.3, 42.6, 43.9, off every load the lift has). */
      const ru = unitOnGrid(to);
      if (ru) {
        w = Math.min(onUnitSteps(Math.max(to, 0), ru), LOAD_MAX);
        wu = ru;
      } else {
        const v = toDOf(ex, to);
        if (v == null) return;
        w = Math.min(fromDOf(ex, Math.max(Math.round(v * HUNDREDTHS) / HUNDREDTHS, 0)) ?? 0, LOAD_MAX);
        wu = liftU(ex);
      }
    } else {
      const was = +(s.r ?? greyR(b, si) ?? 0) || 0;
      r = Math.min(Math.max(was + dir * repStep(ex), 0), LIMITS.reps);
      if (r === s.r) return;
    }
    W.onSet = setRef(bi, si);
    act(
      () => {
        if (w != null) {
          setLoad(s, w, wu, 'me');
        } else s.r = r;
        if (s.done && doneChanged(bi, si, f)) return;
        if (f === 'w') toGray(b);
      },
      { inProgress: true }
    );
    if (f === 'w') {
      mixCheck(bi, si);
    }
    onLiftDraw(bi, redraw);
  },
  // A set's number: working, warm-up, drop, working, the row where it was.
  sWarm(t) {
    const s = draftSet(t);
    const b = tapBlock(t),
      d = state.draft;
    if (!s || !b || !d) return;
    act(
      () => {
        if (isMain(s)) {
          // It takes none of the lift's sets, marked before it is done or after: there are as many to do after it as there
          // were, unless every set is done. One not done yet takes a warm-up's load.
          const more = !d.editingId && b.sets.some(x => x !== s && !x.warm && !x.done);
          if (!s.done && !d.editingId && s.w == null)
            madeLoad(s, warmLoad(d, b, b.sets.slice(0, b.sets.indexOf(s)).filter(x => x.warm).length));
          s.warm = true;
          W.warmRow.add(s);
          if (more || (!d.editingId && !b.sets.some(isMain))) b.sets.push(newRow());
        } else if (s.warm) {
          s.warm = false;
          s.drop = true;
          if (rowBlank(s)) madeLoad(s, null);
        } else {
          s.drop = false;
          // One of the lift's own sets again: the blank one under it that stood in for it goes.
          const last = b.sets[b.sets.length - 1];
          if (last !== s && rowBlank(last) && b.sets.filter(isMain).length > +b.plan.sets) b.sets.pop();
        }
        adjSync(b);
      },
      { inProgress: true }
    );
    heldDraw(Number(t.dataset.b), redraw, Number(t.dataset.s));
  },
  sDel: setRemove,
  /* Warm-ups go in at the top, already flagged, so they stay out of every
     analytic, and are seeded from the working load; each new one goes after
     the ones already there, so they climb to the working load. */
  wAdd(t) {
    const d = state.draft;
    const b = tapBlock(t);
    if (!d || !b) return;
    const at = warmsAt(b),
      w = warmLoad(d, b, at);
    act(
      () => {
        const row = newRow({ warm: true });
        W.warmRow.add(row);
        // A load the app made, with the unit it was made in.
        madeLoad(row, w);
        b.sets.splice(at, 0, row);
        adjSync(b);
      },
      { inProgress: true }
    );
    rerenderKeepScroll();
    say('warmupAdded');
  },
  // The load the last working set was, or will be (a grey load counts); a missed set's is passed over.
  /* One tap marks every set left of a lift done, as each row shows, with Undo (V,
     item 10). A set with no weight or reps to take, or one far off, stops it before anything is logged: its field is
     marked, and the message names it. A warm-up with nothing to take is left as it is. */
  markAll(t) {
    const d = state.draft,
      b = tapBlock(t);
    if (!d || !b) return;
    const card = cardOf(d.ex, b),
      rows = leftIn(card).filter(({ b: x, si }) => !x.sets[si].warm || !unfit(d, x, si));
    const bad = rows.find(({ b: x, si }) => unfit(d, x, si));
    if (bad) {
      toField(d, bad.b, bad.si);
      sayWith('markNeeds', { set: setName(cardOf(d.ex, bad.b), bad.b, bad.si) });
      return;
    }
    if (!rows.length) return;
    // A warm-up is no set (V): it is checked off with them and not counted.
    const sets = rows.filter(({ b: x, si }) => !x.sets[si].warm),
      work = sets.length ? sets : rows,
      said = work.map(({ b: x, si }) => setShort(EX(x.exId), shownAs(d, x, si))),
      alike = said.every(x => x === said[0]);
    // The first of a lift ahead of untouched ones: it moves up as with a checkmark, in the same change, so one Undo takes back both.
    const first = !card.some(x => x.sets.some(s => s.done));
    let done: DraftSet[] = [];
    liftStays(d, b, () => {
      act(
        () => {
          done = logRows(d, rows);
          if (first) orderUp(d, b);
        },
        { inProgress: true, undo: true }
      );
      settled(d, b);
    });
    sayWith('setsLogged', { sets: count(work.length, 'set'), at: alike ? said[0] : null });
    // A PR said as a tick says it (prOfBatch).
    prOfBatch(d.ex.indexOf(b), done);
  },
  // The sets not done go, with Undo; a line of the lift's plan with none done goes with them.
  skipLeft(t) {
    const d = state.draft,
      b = tapBlock(t);
    if (!d || !b) return;
    const card = cardOf(d.ex, b),
      n = leftIn(card).filter(({ b: x, si }) => !x.sets[si].warm).length;
    act(
      () => {
        for (const x of card) {
          // Its warm-ups not done are back next time.
          const left = x.sets.filter(y => y.warm && !y.done && y.w != null).map(warmLeft);
          if (left.length) x.wk = [...left, ...(x.wk ?? [])];
          x.sets = x.sets.filter(y => y.done);
          if (x.sets.some(y => !y.warm)) adjSync(x);
          else lineOut(x);
        }
      },
      { inProgress: true, undo: true }
    );
    settled(d, card.find(x => d.ex.includes(x)) ?? b);
    sayWith('setsSkipped', { sets: count(n, 'set') });
  },
  // The last warm-up not checked off taken out, with Undo: it stays out next time.
  wOut(t) {
    const b = tapBlock(t);
    if (!b) return;
    const si = b.sets.reduce((k, x, i) => (x.warm && !x.done ? i : k), -1);
    if (si < 0) return;
    act(() => setOut(b, si), { inProgress: true, undo: true });
    rerenderKeepScroll();
    say('warmupRemoved');
  },
  // The one line of a lift's warm-ups ticked, or, all ticked, unticked.
  warmDone(t) {
    const d = state.draft,
      b = tapBlock(t);
    if (!d || !b) return;
    const bi = d.ex.indexOf(b),
      n = warmFolded(d, b),
      warm = b.sets.slice(0, n);
    if (warm.every(x => x.done))
      act(
        () => {
          warm.forEach((x, i) => {
            x.done = false;
            backToGray(d, b, i);
          });
        },
        { inProgress: true }
      );
    else
      logRows(
        d,
        leftIn([b]).filter(x => x.si < n)
      );
    W.onSet = null;
    onLiftDraw(bi, redraw, n);
  },
  // The warm-ups as rows, a tap on their numbers' line away.
  warmOpen(t) {
    const b = tapBlock(t);
    if (!b) return;
    for (const s of b.sets) if (s.warm) W.warmRow.add(s);
    redraw();
  },
  dropAdd(t) {
    const d = state.draft;
    const b = tapBlock(t);
    if (!d || !b) return;
    let base = 0;
    for (let i = b.sets.length - 1; i >= 0; i--) {
      const s = b.sets[i];
      if (!isMain(s) || isMissed(s)) continue;
      const w = +(effW(b, i, d.date) ?? 0) || 0;
      if (w > 0) {
        base = w;
        break;
      }
    }
    const w = base > 0 ? lighterLoad(EX(b.exId), b.plan, base, base * DROP_START) : null;
    // Attached to the last working set ticked: after it and any drops already under it, not at the end of the exercise.
    let at = -1;
    b.sets.forEach((x, i) => {
      if (x.done && isMain(x)) at = i;
    });
    if (at < 0) at = b.sets.length - 1;
    while (at + 1 < b.sets.length && b.sets[at + 1].drop) at++;
    // A drop set is done straight after its set, so the rest that set started ends.
    if (timer.of === b.bid) stopTimer();
    act(
      () => {
        const row = newRow({ drop: true });
        // A load the app made, with the unit it was made in.
        madeLoad(row, w);
        b.sets.splice(at + 1, 0, row);
      },
      { inProgress: true }
    );
    rerenderKeepScroll();
    say('dropAdded');
  },
  // Keep: no adjustment for this exercise for the rest of the session.
  adjKeep(t) {
    const b = tapBlock(t);
    if (!b || !b.adj) return;
    act(
      () => {
        // The sets still to come go back to the load the button names.
        keepNext(b);
        b.adjOff = true;
      },
      { inProgress: true }
    );
    redraw();
  },
  rirOpen(t) {
    const bi = Number(t.dataset.b),
      si = Number(t.dataset.s);
    if (stripIs(bi, si)) {
      rirClose();
      return;
    }
    rirShowStrip(bi, si);
    const f =
      document.querySelector<HTMLElement>('.rirstrip button.on') ||
      document.querySelector<HTMLElement>('.rirstrip button');
    if (f && !coarse())
      try {
        f.focus({ preventScroll: true });
      } catch (e) {
        // Focus is best effort; the strip is open either way.
      }
  },
  // The fold waits for the effort of the last set, then goes.
  rirPick(t) {
    const bi = Number(t.dataset.b),
      si = Number(t.dataset.s);
    const d = state.draft;
    const b = d && d.ex[bi];
    const s = b && b.sets[si];
    if (!d || !b || !s) return;
    const n = numIn(t.dataset.v || '');
    const said = prSaid(bi, si);
    act(
      () => {
        s.rir = n == null ? null : Math.min(Math.max(n, 0), EFFORT_TOP);
        if (s.done) assessSet(bi, si);
      },
      { inProgress: true, soon: true }
    );
    rirClose();
    redraw();
    prRetell(said, bi, si);
    const btn = document.querySelector<HTMLElement>(`.rirb[data-b="${bi}"][data-s="${si}"]`);
    if (btn)
      try {
        btn.focus({ preventScroll: true });
      } catch (e) {
        // Focus is best effort; the effort is saved either way.
      }
    if (!d.editingId && blockDone(b)) {
      if (W.foldT) clearTimeout(W.foldT);
      const rf = blkRef(bi);
      W.foldT = setTimeout(() => autoFold(rf), FOLD_MS.effort);
    }
  },
  bOpen: t => openLift(Number(t.dataset.b)),
  /* Save for later: the workout is saved as it goes, so this only
     steps away to Today, which offers it back; the tab, Back and opening the
     app again all open the workout. */
  wkAway() {
    ui.away = state.draft ? state.draft.id : null;
    pageTo(0);
    render();
    say('savedForLater');
  },
  wkResume() {
    ui.away = null;
    showTab('today');
    pageTo(0);
    render();
  },
  // Today's card for a workout set aside that did not come back by itself: it comes back and opens.
  parkBack() {
    if (!unpark()) return;
    ui.away = null;
    showTab('today');
    pageTo(0);
    render();
  },
  // Folded by hand, done or not, and every place it was opened at forgotten, so a move leaves nothing behind.
  bFold(t) {
    const b = tapBlock(t);
    if (!b) return;
    const pre = ((state.draft && state.draft.id) || '') + ':';
    for (const k of [...ui.blkOpen])
      if (typeof k === 'string' && k.startsWith(pre) && k.endsWith(':' + b.exId)) ui.blkOpen.delete(k);
    blkShut(Number(t.dataset.b), b);
    rerenderKeepScroll();
  },
  bUp(t) {
    if (stepCard(Number(t.dataset.b), -1)) rerenderKeepScroll();
  },
  bDown(t) {
    if (stepCard(Number(t.dataset.b), 1)) rerenderKeepScroll();
  },
  bDel: blockRemove,
  // A superset made here is this session's; Finish offers to keep it in the plan, so it is not gone next time without a word.
  bSs(t) {
    const d = state.draft;
    const bi = Number(t.dataset.b);
    if (!d || !d.ex[bi]) return;
    const cards = cardsOf(d.ex),
      at = cardIndex(d, d.ex[bi]);
    // linkToggle changes nothing when there is no exercise after this one to pair with.
    if (
      !act(
        () => {
          linkToggle(cards, at, c => c[0].plan);
          pairCards(d);
        },
        { inProgress: true, check: () => !!cards[at + 1] }
      )
    )
      return;
    rerenderKeepScroll();
    const b = d.ex[bi];
    if (b && b.plan.ss) say(d.dayId ? 'supersetPlan' : 'supersetHere');
  },
  cDraftAdd(t) {
    const d = state.draft;
    if (!d) return;
    act(
      () => {
        (d.cardio || (d.cardio = [])).push(cleanDraftCardio({ id: uid(), kind: 'walk', when: t.dataset.when }, d.date));
      },
      { inProgress: true }
    );
    rerenderKeepScroll();
  },
  cDraftDel: cardioRemove,
  /* The check-in's lighter session: only the exercises not
     started become lighter (b.light: half their sets, about 90% loads, 3+
     RIR, no target); the session itself is not marked, so work already done
     at full effort still sets next time's target and counts in trends.
     Anything already logged or typed stays exactly as it is. Undo puts it back. */
  makeLight() {
    const d = state.draft;
    if (!d || d.light || d.deload) return;
    const todo = d.ex.filter(b => !b.light && !b.sets.some(x => !x.warm && !rowBlank(x)));
    if (!todo.length) {
      say('everyStarted');
      return;
    }
    act(
      () => {
        if ((d.notes || '') === (d.note0 || ''))
          d.notes =
            d.note0 = `Went lighter after the check-in: half the sets at about ${pctOf(LIGHT_SHARE)}% of the weight on exercises not started yet.`;
        for (const b of todo) {
          b.light = true;
          const work = b.sets.filter(x => !x.warm);
          const keep = Math.max(1, Math.ceil(work.length / 2));
          let cut = work.length - keep;
          for (let i = b.sets.length - 1; i >= 0 && cut > 0; i--)
            if (!b.sets[i].warm) {
              b.sets.splice(i, 1);
              cut--;
            }
          refreshBlock(b);
        }
      },
      { inProgress: true, undo: true }
    );
    rerenderKeepScroll();
    sayWith('madeLighter', { n: todo.length });
  },
  calSnooze() {
    act(
      () => {
        state.settings.calSnooze = today();
      },
      { core: true }
    );
    rerenderKeepScroll();
    sayWith('calBackIn', { weeks: CAL_OFFER.weeks });
  },
  bwAskNo() {
    prefSet(BWASK_KEY, '1');
    rerenderKeepScroll();
  },
  tStart(t) {
    const b = tapBlock(t);
    const d = state.draft;
    if (b && d && +b.plan.rest > 0) startTimer(+b.plan.rest, restNext(d.ex.indexOf(b)), b.bid);
  },
  /* With nothing entered it goes at once; anything typed or done asks first, since a tap never loses what the lifter put in.
     Its sets go to Recently Deleted (letGo, workfinish.ts). An edit asks once something is changed: its saved workout stays
     as it was. */
  discard() {
    const d = state.draft;
    if (!d) return;
    const parked = parkedHere(),
      done = d.ex.reduce((n, b) => n + b.sets.filter(s => s.done).length, 0),
      cardio = !d.editingId && draftCardio(d).length > 0,
      edited = !!d.editingId && editFp0.get(d.id) !== editFp(d),
      empty = !d.editingId && !draftEntered(d);
    const out = (): void => {
      const { editingId } = d;
      letGo(!parked && !empty);
      stopTimer();
      wakeOff();
      // A workout set aside for this one comes back in its place, offered on Today, and says so: one message.
      const back = unpark();
      if (editingId) {
        // Back where Edit was tapped: its card in History.
        showTab('history');
        showWorkout(editingId);
      } else {
        pageTo(0);
        render();
      }
      if (back) say('workoutBack');
      else say(d.editingId ? (edited ? 'editsDiscarded' : 'noChanges') : empty ? 'discardedEmpty' : 'workoutDiscarded');
    };
    if (d.editingId ? !edited : empty) {
      out();
      return;
    }
    const goes = done
      ? `${count(done, 'set')} ${done === 1 ? 'goes' : 'go'} with it. `
      : cardio
        ? 'Its cardio goes with it. '
        : '';
    confirmBox(
      d.editingId ? 'Discard Your Changes?' : 'Discard This Workout?',
      d.editingId
        ? 'The saved workout stays as it was.'
        : done || cardio
          ? `${goes}It stays in **Recently Deleted** for ${TRASH_DAYS} days.`
          : "You'll lose what you typed.",
      'Discard',
      out,
      true,
      { label: 'Keep Going', fn: () => {}, only: true }
    );
  },
  finish: () => finish(),
  finishNow: () => finishNow()
};
