/* Take a Break's taps: the sheet opened (from Today's card, the coach, the deload ask), a kind picked, days tapped
   on the calendar or a length, the break set, ended or removed; an injury flagged and cleared, easing back in or picking
   up; a workout skipped; the deload ask put off. Every change to the log goes through act, with Undo. */

import { addDays, today, uid, weekPlace, WEEK_DAYS, isDate } from './util';
import { LIMITS } from './records';
import { JK, MK, injLabel } from './library';
import { skipOf, spanDays, withEnded, withSkip, withSpan } from './breaks';
import type { Ease } from './types';
import { activeRoutine, cycleState, weekFrom, weekStart } from './live';
import { state, ui } from './store';
import { openInjuries } from './model';
import { act } from './act';
import { closeModal, openModal, render, renderModal, rerenderKeepScroll, sheetHeld } from './page';
import { sayWith } from './toast';
import { prefSet, DELOAD_ASK_KEY } from './storage';
import { dayWorkout } from './routines';
import { fmtDate } from './format';
import { CAL_AHEAD_WEEKS, CAL_BACK_WEEKS } from './sheetsbreak';
import type { BreakSheet } from './modals';
import type { Tap } from './workstate';

/** The Take a Break sheet open, if it is. */
function sheet(): (BreakSheet & { kind: 'brk' }) | null {
  const m = ui.modal;
  return m && m.kind === 'brk' ? m : null;
}

/* A new rest starts tomorrow once today has a session (today's work stands); a deload starts today, so a session already
   done today is read as one. A span is a week unless the deload ask opened it for a week anyway. */
/** Opens Take a Break on a kind, starting where that kind starts by default, for a week; or on the one past day `on`. */
function openBreak(k: BreakSheet['k'] = 'deload', on?: string): void {
  const t = today();
  const from = on || (k === 'rest' && state.sessions.some(x => x.date === t) ? addDays(t, 1) : t);
  openModal({
    kind: 'brk',
    k,
    from,
    to: on || addDays(from, WEEK_DAYS - 1),
    wk: weekStart(on || t),
    area: 'j_shoulder',
    len: 0,
    note: ''
  });
}

/** The eased areas with area `m` taken out, absent when none is left. */
function withoutEase(list: readonly Ease[] | undefined, m: string): Ease[] | undefined {
  const out = (list || []).filter(q => q.id !== m);
  return out.length ? out : undefined;
}

/** Where a span's start goes when the kind changes: a rest after today's session waits for tomorrow. */
function startFor(k: BreakSheet['k'], from: string): string {
  const t = today();
  return k === 'rest' && from === t && state.sessions.some(x => x.date === t) ? addDays(t, 1) : from;
}

/** Take a Break's taps, by data-act. */
export const BREAK_ACTS: Readonly<Record<string, (t: Tap) => void>> = {
  brkOpen(t) {
    const k = t.dataset.k;
    openBreak(k === 'rest' || k === 'injury' ? k : 'deload', t.dataset.d);
  },
  brkKind(t) {
    const m = sheet();
    const k = t.dataset.k;
    if (!m || (k !== 'deload' && k !== 'rest' && k !== 'injury')) return;
    m.k = k;
    if (k !== 'injury') {
      const n = spanDays(m);
      m.from = startFor(k, m.from);
      m.to = addDays(m.from, n - 1);
    }
    delete m.end;
    renderModal();
  },
  /* A day tapped starts the span, keeping its length, and the next tap on a day from it on ends it there; a tap before
     the start starts it again. */
  brkDay(t) {
    const m = sheet();
    const d = t.dataset.d;
    if (!m || !d) return;
    if (m.end && d >= m.from) {
      m.to = d;
      delete m.end;
    } else {
      const n = spanDays(m);
      m.from = d;
      m.to = addDays(d, n - 1);
      m.end = true;
    }
    renderModal();
  },
  brkWk(t) {
    const m = sheet();
    if (!m) return;
    const cur = weekStart(today());
    const wk = addDays(m.wk, WEEK_DAYS * (Number(t.dataset.n) < 0 ? -1 : 1));
    if (wk < addDays(cur, -WEEK_DAYS * CAL_BACK_WEEKS) || wk > addDays(cur, WEEK_DAYS * CAL_AHEAD_WEEKS)) return;
    m.wk = wk;
    renderModal();
  },
  brkArea(t) {
    const m = sheet();
    const a = t.dataset.m;
    if (!m || !a || !(JK.some(k => k === a) || MK.some(k => k === a))) return;
    m.area = a;
    renderModal();
  },
  brkBody() {
    const m = sheet();
    if (!m) return;
    m.body = true;
    renderModal();
  },
  brkGo() {
    const m = sheet();
    if (!m) return;
    closeModal();
    if (m.k === 'injury') {
      const area = m.area;
      const ask = m.len ? addDays(today(), m.len) : null;
      // The field as it stands: a note typed and Flag tapped at once has not left the field yet.
      const f = document.getElementById('injNote');
      const note = (f instanceof HTMLInputElement ? f.value : m.note).slice(0, LIMITS.note).trim();
      act(
        () => {
          // An area flagged again keeps the day it began and its note, unless a new one is typed; its ask is the new one.
          const was = openInjuries(state.injuries).find(x => x.m === area);
          // Before the cleared ones, which are kept last (normalize.ts cleanInjuries).
          const kept = (state.injuries || []).filter(x => x !== was);
          const flagged = {
            id: was ? was.id : uid(),
            m: area,
            note: note || (was ? was.note : ''),
            date: was && was.date ? was.date : today(),
            ...(ask ? { ask } : {})
          };
          state.injuries = [...openInjuries(kept), flagged, ...kept.filter(x => x.to !== undefined)];
          // Hurt again before its lifts were eased back in: no lighter first session is owed from the last clearing.
          const e = withoutEase(state.ease, area);
          // Absent when none is left: a new optional field stays absent when unset.
          if (e) state.ease = e;
          else delete state.ease;
        },
        { core: true, undo: true }
      );
      render();
      sayWith('injuryFlagged', { area: injLabel(area) });
      return;
    }
    const k = m.k;
    act(
      () => {
        state.breaks = withSpan(state.breaks || [], { k, from: m.from, to: m.to });
      },
      { core: true, undo: true }
    );
    render();
    sayWith('breakSet', {
      kind: k,
      dates: m.from === m.to ? fmtDate(m.from) : `${fmtDate(m.from)} to ${fmtDate(m.to)}`
    });
  },
  // The row's button says what the tap does, End or Remove, and withEnded does it on the break's own days.
  brkEnd(t) {
    const k = t.dataset.k,
      from = t.dataset.from,
      to = t.dataset.to;
    if ((k !== 'deload' && k !== 'rest') || !from || !to) return;
    const how = t.dataset.go === 'remove' ? 'remove' : 'end';
    act(
      () => {
        const list = withEnded(state.breaks || [], { from, to }, how, today());
        if (list.length) state.breaks = list;
        else delete state.breaks;
      },
      { core: true, undo: true }
    );
    if (sheet()) renderModal();
    rerenderKeepScroll();
    sayWith('breakEnded', { kind: k === 'rest' ? 'rest' : 'deload', how });
  },
  // Cleared, on the list or on Today: the one ask on coming back (V, 2026-12-07), ease back in or pick up.
  injClear(t) {
    const id = t.dataset.id;
    if (!id || !openInjuries(state.injuries).some(i => i.id === id) || sheetHeld()) return;
    openModal({ kind: 'injback', id });
  },
  injBackGo(t) {
    const id = t.dataset.id;
    const x = openInjuries(state.injuries).find(i => i.id === id);
    if (!x) return;
    const ease = t.dataset.how === 'ease';
    closeModal();
    act(
      () => {
        /* Cleared, its days are kept (last, after those still looked after): a week it covered never counted against the
           streak, and must not start to on the day the lifter heals. One with no day it began has none to keep. */
        const rest = (state.injuries || []).filter(i => i.id !== id);
        state.injuries = x.date ? [...rest, { id: x.id, m: x.m, note: x.note, date: x.date, to: today() }] : rest;
        // Pick Up Where I Left Off means the targets as before: no easing back owed from an earlier clearing either.
        const e = withoutEase(state.ease, x.m);
        const next = ease ? [...(e || []), { id: x.m, on: today() }] : e;
        if (next) state.ease = next;
        else delete state.ease;
      },
      { core: true, undo: true }
    );
    render();
    sayWith('injuryCleared', { area: injLabel(x.m), ease });
  },
  /* Skip It (V, 2026-12-07: "easily optionality to carry over or skip"): the workout on the card is not owed. On a
     fixed-weekday routine its week asks one less and it is not missed; on a cycle the next one is ready now. */
  skipIt(t) {
    const R = activeRoutine();
    const di = Number(t.dataset.day);
    const d0 = R.days[di];
    if (!d0) return;
    const part = R.schedule === 'weekly' && t.dataset.part === '2' ? 2 : 1;
    const name = (R.schedule === 'weekly' ? dayWorkout(d0, part) : d0).name;
    // The date it is skipped on: the day's own when its sheet names one past this week, else this week's.
    const d = t.dataset.date,
      ahead = R.schedule === 'weekly' && d && d > addDays(weekStart(today()), WEEK_DAYS - 1) ? d : null;
    const on = R.schedule === 'weekly' ? ahead || addDays(weekStart(today()), weekPlace(di, weekFrom())) : today();
    if (ui.modal) closeModal();
    act(
      () => {
        state.breaks = withSkip(state.breaks || [], skipOf(on, R.id, d0.id, part === 2 ? 2 : undefined, Date.now()));
      },
      { core: true, undo: true }
    );
    ui.todayDay = null;
    render();
    const next = R.schedule === 'weekly' ? null : (R.days[cycleState(R).next] || { name: '' }).name;
    sayWith('daySkipped', { name, on: ahead ? fmtDate(ahead) : null, next });
  },
  // The lighter week offered after a run of full weeks, put off until the next break (coach.ts lighterOfferIn): one tap, no message.
  deloadAskNo() {
    prefSet(DELOAD_ASK_KEY, today());
    rerenderKeepScroll();
  }
};

/** Take a Break's fields: a muscle picked instead of a joint. */
export const BREAK_BINDS: Readonly<Record<string, (t: { value: string; dataset: DOMStringMap }) => void>> = {
  brkArea(t) {
    if (t.value) BREAK_ACTS.brkArea({ dataset: { m: t.value } });
  },
  // The day it starts, keeping its length.
  brkFrom(t) {
    const m = sheet();
    if (!m || !isDate(t.value)) return;
    const n = spanDays(m);
    m.from = t.value;
    m.to = addDays(m.from, n - 1);
    m.wk = weekStart(m.from);
    delete m.end;
    renderModal();
  },
  // How long: a length in days, or 0 to pick them on the calendar.
  brkFor(t) {
    const m = sheet();
    if (!m) return;
    const n = Number(t.value);
    if (n > 0) {
      m.to = addDays(m.from, n - 1);
      delete m.cal;
    } else {
      m.cal = true;
      m.wk = weekStart(m.from);
    }
    delete m.end;
    renderModal();
  },
  // How long an injury holds before Today asks: 0 until it is cleared.
  brkInjFor(t) {
    const m = sheet();
    if (m) m.len = Number(t.value) || 0;
  },
  brkNote(t) {
    const m = sheet();
    if (m) m.note = t.value;
  }
};
