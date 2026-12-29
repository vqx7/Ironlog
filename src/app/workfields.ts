/* The session screen's fields: a load, reps, effort or note typed, auto-mark when a
   field is left, the keys, a load field made ready to be typed over, and the listeners the screen starts with
   (workoutStart). Each change to the session in progress goes through act. */

import { act } from './act';
import { CARDIOL, CWHENL } from './library';
import { today, numIn, isDate, EPS } from './util';
import { log } from './storage';
import { EX, fromDOf, liftU } from './live';
import { state, ui } from './store';
import { drawing, fieldShown } from './view';
import type { Field } from './view';
import {
  W,
  blkIdx,
  blkRef,
  setRef,
  draftSet,
  greyIn,
  needHere,
  onRedraw,
  redraw,
  touched,
  unloaded
} from './workstate';
import {
  acceptGrey,
  autoPending,
  distIn,
  mixCheck,
  cardIndex,
  stepCard,
  refreshBlock,
  rirClose,
  setDone,
  liftsOn,
  stepAt,
  doneChanged,
  notePrAtFocus,
  onLiftDraw,
  loadOut
} from './worksets';
import { LIMITS, within } from './records';
import { rerenderKeepScroll, renderModal } from './page';
import { say, sayWith } from './toast';
import { drawNow } from './workout';
import { onDayMoved, setLoad } from './session';
import { hasReps } from './setkinds';
import { extraBlur, extraIs, extrasStart } from './setextras';

/** With the effort strip about to open, an auto-mark waits this long for it before it marks the set. */
const STRIP_WAIT_MS = 2000;

/** The fields of a set that a tap makes ready to be typed over: its load, reps, partials and sides. */
const SET_FIELD = '.sg input[data-f],.xs input[data-xf]';

/* Where the last touch landed, for the routes auto-mark reads and for a set's
   field (the page's pointerdown, capture phase). On the field that already has
   focus: where its number is selected, the tap places the caret, as any tap
   does; where the lifter has typed since, the tap's release selects it again
   (workoutUp), so a slip is put right by a tap and the number, the keyboard
   still up: 11 then 13 gave 1113. */
function noteDown(e: Event): void {
  const t = e.target;
  W.lastDown = { el: t instanceof Element ? t : null, t: Date.now() };
  const on = t instanceof HTMLInputElement && t === document.activeElement && t.matches(SET_FIELD) ? t : null;
  W.selAgain = on && W.replaceNext !== on ? on : null;
  if (on && W.replaceNext === on) W.replaceNext = null;
}

/* What a field of the session screen typed changes, on every keystroke:
   clamped as stored (the field keeps what was typed so the lifter is not
   fought mid-keystroke, but history can never take a negative load or an
   impossible rep count), saved once the typing pauses. Whole reps: 8.5 is 8,
   a partial rep not a rep. On an assisted lift the number is the help.
   A load typed is the lifter's, no longer carried. The grey numbers, the
   progress line and the plates follow at once; a name or notes are drawn at
   the next draw. */
/** A keystroke in one of the session screen's fields; whether it was one. */
export function workoutInput(t: Field): boolean {
  const d = state.draft;
  if (!d) return false;
  // "Type or Dictate" shows what it reads as it is typed.
  const m = ui.modal;
  if (t.id === 'qTxt' && m?.kind === 'quick') {
    m.text = t.value;
    m.err = undefined;
    renderModal();
    return true;
  }
  if (t.dataset.cf && d.cardio) {
    const c = d.cardio[Number(t.dataset.c)];
    if (!c) return true;
    const k = t.dataset.cf;
    act(
      () => {
        if (k === 'min') {
          const n = numIn(t.value);
          c.min = n == null || n <= 0 ? null : Math.min(Math.round(n), LIMITS.minutes);
        } else if (k === 'hr') {
          const n = numIn(t.value);
          c.hr = n != null && n >= LIMITS.hr[0] && n <= LIMITS.hr[1] ? Math.round(n) : null;
        } else if (k === 'dist') {
          const v = distIn(t.value);
          if (v == null) delete c.dist;
          else c.dist = v;
        } else if (k === 'kind' && CARDIOL[t.value]) c.kind = t.value;
        else if (k === 'when' && CWHENL[t.value]) c.when = t.value;
      },
      { inProgress: true, soon: true }
    );
    return true;
  }
  if (t.dataset.f === 'w' || t.dataset.f === 'r') {
    // A set's load and reps are text inputs.
    if (!(t instanceof HTMLInputElement)) return true;
    const s = draftSet(t);
    if (!s) return true;
    greyTyped(t);
    if (W.selAgain === t) W.selAgain = null;
    if (W.replaceNext === t) W.replaceNext = null;
    const bi = Number(t.dataset.b),
      si = Number(t.dataset.s);
    const n = numIn(t.value);
    act(
      () => {
        if (t.dataset.f === 'w') {
          const bx = d.ex[bi];
          const ex = bx && EX(bx.exId);
          const kg = loadOut(ex || {}, n == null ? null : fromDOf(ex, n));
          // Typed in the lift's unit, which the field shows it in (fromDOf), and kept with it.
          setLoad(s, kg, ex ? liftU(ex) : null, 'me');
        } else s.r = n == null ? null : Math.min(Math.max(Math.floor(n + EPS), 0), LIMITS.reps);
      },
      { inProgress: true, soon: true }
    );
    W.onSet = setRef(bi, si);
    onLiftDraw(bi, redraw, si);
    return true;
  }
  const b = t.dataset.bind;
  if (b === 'draftNotes') {
    act(
      () => {
        d.notes = within(t.value, d.notes || '', LIMITS.note);
      },
      { inProgress: true, soon: true }
    );
    return true;
  }
  if (b === 'draftName') {
    act(
      () => {
        d.dayName = t.value.trim() ? t.value.slice(0, LIMITS.name) : 'Freestyle';
      },
      { inProgress: true, soon: true }
    );
    return true;
  }
  return false;
}

/* A field of the session screen left with a new value. Reps: the field shows
   the reps stored; a done set whose reps were cleared is undone, once
   the new rows are in place (a field taken away mid-draw fires its change as
   if left); one typed as 0 is a missed set, ticked as typed (V), and a
   ticked set changed to 0 asks, as a tick does, when its load is light;
   cleared, it is marked, so leaving the field does not tick it again at
   the grey reps. Heading for this row's load: ticked when the load is left,
   so the load is never written into the field being typed in (105 typed
   there would become 101050); heading for this row's RIR box: ticked when its strip closes (or
   after 2 s if it never opened), by identity, so a later tick cannot run this
   one. A load: a ticked set's load changed to one far off asks too,
   unticked until answered; Log it, or the load fixed after Fix it, ticks it
   again, its rest not started over. The date: last
   time and the targets are read as of the session's date, so a new date
   reads them again; typed and ticked sets are left alone. */
/** A change in one of the session screen's fields; whether it was one. */
export function workoutChange(t: Field): boolean {
  const d = state.draft;
  if (!d) return false;
  if (t.dataset.cf && d.cardio) {
    const c = d.cardio[Number(t.dataset.c)];
    if (c) {
      const k = t.dataset.cf;
      act(
        () => {
          if (k === 'kind' && CARDIOL[t.value]) c.kind = t.value;
          else if (k === 'when' && CWHENL[t.value]) c.when = t.value;
        },
        { inProgress: true }
      );
    }
    return true;
  }
  if (t.dataset.f === 'r') {
    const bi = Number(t.dataset.b),
      si = Number(t.dataset.s);
    const s = draftSet(t);
    if (!s) return true;
    if (drawing()) {
      if (s.done && s.r == null)
        queueMicrotask(() => {
          const b2 = state.draft && state.draft.ex[bi];
          const s2 = b2 && b2.sets[si];
          if (s2 && s2.done && s2.r == null) setDone(bi, si, false);
        });
      return true;
    }
    const near = (sel: string): boolean => !d.past && !!touched(t)?.closest(sel);
    if (s.done && s.r == null) {
      setDone(bi, si, false);
      t.dataset.cleared = '1';
    } else if (!s.done && (extraIs(bi, si) || touched(t)?.closest('#kbar'))) {
      // Its partials or sides are being typed: it is marked as the lifter leaves those (setextras.ts).
    } else if ((state.settings.autoDone || d.past) && !s.done && hasReps(s)) {
      const toRir = near(`.rirb[data-b="${bi}"][data-s="${si}"]`);
      const toW = !toRir && near(`.sg input[data-f="w"][data-b="${bi}"][data-s="${si}"]`);
      /* Leaving the field for the set's own minus or plus ticks it, as leaving it any other way does: the pills stay on
         the set you are on, so the step changes the set just ticked, as when the keyboard closes first. */
      if (toW) W.pendAuto = { b: blkRef(bi), s: si };
      else if (toRir) {
        const p = { b: blkRef(bi), s: si };
        W.pendAuto = p;
        setTimeout(() => {
          if (W.pendAuto === p && !document.querySelector('.rirstrip')) autoPending();
        }, STRIP_WAIT_MS);
      } else {
        W.lastAuto = { b: blkRef(bi), s: si, t: Date.now() };
        setDone(bi, si, true);
      }
    } else if (s.done) doneChanged(bi, si, 'r');
    redraw();
    return true;
  }
  if (t.dataset.f === 'w') {
    const s = draftSet(t);
    if (!s) return true;
    const bi = Number(t.dataset.b),
      si = Number(t.dataset.s);
    /* A ticked set's load cleared is unticked, as a ticked set's reps
       cleared are (V, 2026-10-26: set 2 ticked on its grey 225, its load then
       cleared, stayed ticked with no weight, and the recap read it as 0 x
       8). It then waits for its weight, as a tick made
       before one is typed does: a load typed ticks it again (else
       typing 230 leaves it unticked, and Finish offers to save without it),
       and so does the checkmark on its grey
       load, as the same set, its rest not started over (unloaded, setDone).
       So a ticked set of a lift that takes a load always has one. A
       bodyweight lift's added load and a timed hold's may be none, as
       noLoadYet says. */
    const lift = EX(d.ex[bi] ? d.ex[bi].exId : '');
    if (s.done && s.w == null && !lift.bw && !lift.timed) {
      setDone(bi, si, false, true);
      unloaded.add(s);
      W.needAt = { b: blkRef(bi), s: si };
      redraw();
      return true;
    }
    const refix = ui.refix;
    const rf = !!refix && refix.s === si && blkIdx(refix.b) === bi;
    if (rf) ui.refix = null;
    /* A tick that waited for its weight is made once one is typed; the
       checkmark tapped next keeps it, as after auto-mark. Only while the set
       still has its reps (or a 0 typed, a missed set): reps cleared since,
       the tick has nothing to log and is dropped (not 135 x 0 saved as a
       missed set the lifter never logged). */
    const typed = needHere(bi, si) && s.w != null;
    if (typed) W.needAt = null;
    const need = typed && hasReps(s);
    if (s.done) {
      if (doneChanged(bi, si, 'w')) return true;
    } else if (rf) setDone(bi, si, true, true);
    else if (need) {
      W.lastAuto = { b: blkRef(bi), s: si, t: Date.now() };
      setDone(bi, si, true);
    }
    mixCheck(bi, si);
    redraw();
    return true;
  }
  /* The minutes a past workout or an edited session took, typed:
     empty is none, and a number past what a workout takes is refused. */
  if (t.dataset.bind === 'draftMin') {
    const v = t.value.trim();
    const n = Number(v);
    if (v === '' || (Number.isInteger(n) && n >= 1 && n <= LIMITS.minutes))
      act(
        () => {
          d.durMin = v === '' ? null : n;
        },
        { inProgress: true }
      );
    else {
      t.value = d.durMin ? String(d.durMin) : '';
      sayWith('minutesRange', { most: LIMITS.minutes });
    }
    return true;
  }
  if (t.dataset.bind === 'draftDate') {
    if (isDate(t.value) && t.value <= today()) {
      const moved = d.date !== t.value;
      act(
        () => {
          d.date = t.value;
          if (moved && !d.editingId) for (const b of d.ex) refreshBlock(b);
        },
        { inProgress: true }
      );
      if (moved && !d.editingId) rerenderKeepScroll();
    } else {
      t.value = d.date;
      say('pickEarlierDate');
    }
    return true;
  }
  return false;
}

/* In a set row, Enter (the keyboard's Next) goes load, reps, then the next
   set's load, which is the order sets are typed in; Next on an empty reps
   field accepts the grey number (acceptGrey). Escape closes the effort strip.
   The arrow keys on an exercise's handle move it, as a drag does. */
/** A key on the session screen; whether it was one it acts on. */
export function workoutKey(e: KeyboardEvent): boolean {
  const t = e.target;
  if (!(t instanceof Element)) return false;
  // A key that moves the caret leaves it where it went: the next key goes there.
  if (W.replaceNext === t && /^(Arrow|Home$|End$)/.test(e.key)) W.replaceNext = null;
  if (e.key === 'Enter' && t instanceof HTMLInputElement && t.matches('.sg input[data-f]')) {
    e.preventDefault();
    const bi = Number(t.dataset.b),
      si = Number(t.dataset.s);
    if (t.dataset.f === 'r' && (!t.value.trim() || sameReps(t))) acceptGrey(bi, si);
    /* A set whose tick waits for its weight keeps the focus on its
       load field, which setDone gave it (else Next moves on, and the weight typed
       next goes to the set after). */
    if (needHere(bi, si)) return true;
    const all = [...document.querySelectorAll<HTMLInputElement>('.sg input[data-f]')];
    const nx = all[all.indexOf(t) + 1];
    if (nx)
      try {
        nx.focus();
        armField(nx);
      } catch (x) {
        // Focus is best effort; the set is typed either way.
      }
    else t.blur();
    return true;
  }
  if (e.key === 'Escape' && W.stripAt) {
    rirClose();
    return true;
  }
  const bg = t.closest('.bgrip');
  const d = state.draft;
  if (bg instanceof HTMLElement && (e.key === 'ArrowUp' || e.key === 'ArrowDown') && d) {
    e.preventDefault();
    const b = d.ex[Number(bg.dataset.b)];
    if (!stepCard(d.ex.indexOf(b), e.key === 'ArrowUp' ? -1 : 1)) return true;
    rerenderKeepScroll();
    const n = document.querySelector<HTMLElement>(`.bgrip[data-b="${d.ex.indexOf(b)}"]`);
    if (n) n.focus();
    sayWith('movedTo', { pos: cardIndex(d, b) + 1 });
    return true;
  }
  return false;
}

/* A tap on a field of a set shows its number selected, its load, its reps, its partials or a side's (V: a grey load
   was an empty field under a hint, so it could
   not be edited in place and backspace did nothing, while a filled one took
   the caret where tapped, 165 then 1 giving 1615). A grey load is put in the
   field to be typed over: a digit replaces it, backspace clears it, and left
   untouched it goes back to grey, so it still follows the next sets'
   adjustment and one tap on the checkmark still logs it. A filled load is
   selected the same way. The selection is made on focus, and made again when
   the tap that focused the field is released, whose default would place the
   caret where the finger landed (in WebKit, the engine of every iPhone
   browser, it does: 1135 typed over a selected 135, and 152.5 over a grey
   135 as 1152.535). The first key does what the selection
   says whatever the screen shows (workoutBeforeInput), so a release that
   still moves the caret cannot splice a digit into the number. A second tap
   while it is selected places the caret as any tap does, and so does an
   arrow key, Home or End; a tap after typing selects it again (noteDown). Only a tap or Next does this: a field focused
   again by a redraw keeps its caret and its text (a field remade
   mid-number, its focus given back, would take the next digit as a new
   number, 13 then 5 giving 5). iPhone selection
   behaviour is to be tried on V's phone before this ships. */
// A field of the session screen focused (focusin): on a tap, a set's number selected, a grey load put in to be typed over.
function workoutFocus(e: FocusEvent): void {
  const t = e.target;
  if (!(t instanceof HTMLInputElement)) return;
  if (t.matches('.sg input[data-f]')) {
    notePrAtFocus(Number(t.dataset.b), Number(t.dataset.s));
    onSetFocus(t);
  }
  if (!t.matches(SET_FIELD)) return;
  // Focused by a touch on it just now (noteDown ran first): its release is still to come.
  if (touched() !== t) return;
  armField(t);
  W.selAgain = t;
}

/* A set's field focused makes it the set you are on, and its lift the one you are on: a lift ahead opens around the
   field, which is the same one and stays where it was under the finger, the keyboard up (onLiftDraw). Drawn before the
   load field is made ready to be typed over (armField), whose grey number a draw would take back out. */
function onSetFocus(t: HTMLInputElement): void {
  const d = state.draft;
  const bi = Number(t.dataset.b),
    si = Number(t.dataset.s);
  const b = d && d.ex[bi];
  if (!d || !b || !b.sets[si] || d.editingId || (liftsOn(d).has(b) && stepAt(b, bi) === si)) return;
  W.onSet = setRef(bi, si);
  onLiftDraw(bi, redraw, si);
}

/* A set's field made ready to be typed over, on a tap or Next: the number selected, and the first key replacing it. A
   grey load is put in first; grey reps are not, since leaving their field empty is what takes them (workoutBlur). */
function armField(t: HTMLInputElement): void {
  if (t.dataset.f === 'w' && !t.value && /\d/.test(t.placeholder)) {
    t.value = t.placeholder;
    greyIn.add(t);
    fieldShown(t, true);
  }
  if (!t.value) return;
  t.select();
  W.replaceNext = t;
}

// A tap released (mouseup, capture phase): on the field it just focused, or one typed in since, the number selected rather than the caret placed.
function workoutUp(e: MouseEvent): void {
  const t = W.selAgain;
  if (!t || e.target !== t) return;
  W.selAgain = null;
  if (document.activeElement !== t) return;
  e.preventDefault();
  armField(t);
}

/* The first key in a field just focused replaces its number, and a
   backspace or delete clears it, as the selection on it says (above). The
   whole number is selected and the key's edit made over it as the browser's
   own editing (execCommand), so the field's input, and its change when it is
   left, follow as for any key: a value set by code fires neither, and the
   change is what checks a load far from last time's (tests/acceptance.js).
   Any other edit (a paste) goes ahead as the browser does it. */
// A key about to change a field (beforeinput).
function workoutBeforeInput(e: InputEvent): void {
  const t = e.target;
  if (!(t instanceof HTMLInputElement) || W.replaceNext !== t) return;
  W.replaceNext = null;
  const put = e.inputType === 'insertText' ? (e.data ?? '') : e.inputType.startsWith('delete') ? '' : null;
  if (put === null) return;
  e.preventDefault();
  t.select();
  // The browser's editing commands; the edit made below fires this listener again, which replaceNext, now null, passes by.
  if (document.execCommand(put ? 'insertText' : 'delete', false, put)) return;
  log('workout', 'the browser refused an edit over a selected load; it was made by setting the value');
  t.value = put;
  t.dispatchEvent(new Event('input', { bubbles: true }));
}

// A grey load put in a field and typed over is the lifter's own from then on (workoutInput).
function greyTyped(t: HTMLInputElement): void {
  if (!greyIn.has(t)) return;
  greyIn.delete(t);
  fieldShown(t, false);
}

/* A reps field holding the reps its set already has: left so, it fires no change (minus and plus put the number there,
   or it was typed before), so leaving it is the same confirmation as leaving it empty. */
/** Whether a reps field shows exactly the reps (more than 0) its set holds, unticked. */
function sameReps(t: HTMLInputElement): boolean {
  const s = draftSet(t);
  return !!s && !s.done && +(s.r ?? 0) > 0 && t.value.trim() === String(s.r);
}

/* Leaving a set's reps field empty takes its grey reps (acceptGrey, worksets.ts),
   unless the lifter went to the same row's load or effort, a button or any
   other control (where the lifter went: the newly focused element, or on an
   iPhone, where buttons never take focus, whatever was just touched), or the
   phone blurred the field itself (locked, or the app sent to the
   background). Leaving the load field a waiting auto-mark was heading for
   runs it. */
// A field of the session screen left (focusout).
function workoutBlur(e: FocusEvent): void {
  const t = e.target;
  if (!(t instanceof HTMLInputElement)) return;
  if (W.replaceNext === t) W.replaceNext = null;
  if (W.selAgain === t) W.selAgain = null;
  if (t.matches('.xs input') && extraBlur(t, e.relatedTarget)) return;
  // A grey load left untouched goes back to grey: nothing was typed.
  if (greyIn.has(t)) {
    greyTyped(t);
    t.value = '';
  }
  if (
    t.matches('.sg input[data-f="w"]') &&
    W.pendAuto &&
    W.pendAuto.s === Number(t.dataset.s) &&
    blkIdx(W.pendAuto.b) === Number(t.dataset.b)
  ) {
    setTimeout(autoPending, 0);
    return;
  }
  if (t.matches('.sg input[data-f]') && extraBlur(t, e.relatedTarget)) return;
  // A reps field left as it was (empty, so its grey reps, or holding the set's own reps) confirms that number.
  if (!t.matches('.sg input[data-f="r"]') || (t.value.trim() && !sameReps(t))) return;
  if (t.dataset.cleared) {
    delete t.dataset.cleared;
    return;
  }
  if (drawing() || !state.draft || !state.settings.autoDone) return;
  const bi = Number(t.dataset.b),
    si = Number(t.dataset.s);
  const to = e.relatedTarget;
  if (to instanceof HTMLElement && to.dataset.b === t.dataset.b && to.dataset.s === t.dataset.s) return;
  const dest = to instanceof Element ? to : touched(t);
  if (
    dest &&
    !dest.closest('.sg input[data-f]') &&
    dest.closest('button,a,select,label,input,textarea,summary,[data-act],[role="button"]')
  )
    return;
  setTimeout(() => {
    if (document.visibilityState !== 'visible' || !document.hasFocus()) return;
    acceptGrey(bi, si);
  }, 0);
}

/** Adds the session screen's listeners to the page: where a touch lands and is released (capture), a field left, a field focused, and a key about to change one. Called once at start, after the page's own. */
export function workoutStart(): void {
  onRedraw(drawNow);
  extrasStart();
  // A workout set up on an earlier day and begun today reads its exercises again for today, as the date field does.
  onDayMoved(d => {
    for (const b of d.ex) refreshBlock(b);
  });
  document.addEventListener('pointerdown', noteDown, true);
  document.addEventListener('mouseup', workoutUp, true);
  document.addEventListener('focusout', workoutBlur);
  document.addEventListener('focusin', workoutFocus);
  document.addEventListener('beforeinput', workoutBeforeInput);
}
