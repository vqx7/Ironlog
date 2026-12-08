/* Take a Break's taps: the sheet opened (from Today's card, the coach, the deload ask), a kind picked, days tapped
   on the calendar or a length, the break set, ended or removed; an injury flagged and cleared, easing back in or picking
   up; a workout skipped; the deload ask put off. Every change to the log goes through act, with Undo. */

import { addDays, today, uid, weekStart, WEEK_DAYS } from './util';
import { LIMITS } from './records';
import { JK, MK, injLabel } from './library';
import { withGaps, withSkip, withSpan, withoutDays, spanDays } from './breaks';
import type { Break, Ease } from './types';
import { activeRoutine, cycleState } from './live';
import { state, ui } from './store';
import { act } from './act';
import { closeModal, openModal, render, renderModal, rerenderKeepScroll } from './page';
import { toast } from './toast';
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
/** Opens Take a Break on a kind, starting where that kind starts by default, for a week. */
function openBreak(k: BreakSheet['k'] = 'deload'): void {
  const t = today();
  const from = k === 'rest' && state.sessions.some(x => x.date === t) ? addDays(t, 1) : t;
  openModal({
    kind: 'brk',
    k,
    from,
    to: addDays(from, WEEK_DAYS - 1),
    wk: weekStart(t),
    area: 'j_shoulder',
    len: 0,
    note: ''
  });
}

/** The eased areas with area `m` taken out, absent when none is left. */
function withoutEase(list: readonly Ease[] | undefined, m: string): Ease[] | undefined {
  const out = (list || []).filter(q => q.m !== m);
  return out.length ? out : undefined;
}

/** The date of a weekday the card shows past this week (opened from the calendar), else null. */
function aheadOn(di: number): string | null {
  const at = ui.todayAt;
  const end = addDays(weekStart(today()), WEEK_DAYS - 1);
  return at && at.di === di && typeof at.d === 'string' && at.d > end ? at.d : null;
}

/** Where a span's start goes when the kind changes: a rest after today's session waits for tomorrow. */
function startFor(k: BreakSheet['k'], from: string): string {
  const t = today();
  return k === 'rest' && from === t && state.sessions.some(x => x.date === t) ? addDays(t, 1) : from;
}

/** The toast after a span is set: its kind and days. */
const setWords = (k: 'deload' | 'rest', from: string, to: string): string =>
  `${k === 'rest' ? 'Rest' : 'Deload'} set: ${from === to ? fmtDate(from) : `${fmtDate(from)} to ${fmtDate(to)}`}.`;

/** Take a Break's taps, by data-act. */
export const BREAK_ACTS: Readonly<Record<string, (t: Tap) => void>> = {
  brkOpen(t) {
    const k = t.dataset.k;
    openBreak(k === 'rest' || k === 'injury' ? k : 'deload');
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
  brkLen(t) {
    const m = sheet();
    const n = Number(t.dataset.n);
    if (!m || !(n >= 1)) return;
    m.to = addDays(m.from, n - 1);
    delete m.end;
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
  brkInjLen(t) {
    const m = sheet();
    const n = Number(t.dataset.n);
    const len = n === 0 || n === WEEK_DAYS || n === 2 * WEEK_DAYS ? n : null;
    if (!m || len == null) return;
    m.len = len;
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
          const was = (state.injuries || []).find(x => x.m === area);
          state.injuries = (state.injuries || []).filter(x => x.m !== area);
          state.injuries.push({
            id: was ? was.id : uid(),
            m: area,
            note: note || (was ? was.note : ''),
            date: was && was.date ? was.date : today(),
            ...(ask ? { ask } : {})
          });
          // Hurt again before its lifts were eased back in: no lighter first session is owed from the last clearing.
          const e = withoutEase(state.settings.ease, area);
          // Absent when none is left: a new optional field stays absent when unset.
          if (e) state.settings.ease = e;
          else delete state.settings.ease;
        },
        { undo: true }
      );
      render();
      toast(`${injLabel(area)} flagged`, true);
      return;
    }
    const k = m.k;
    act(
      () => {
        const next = withSpan(state.settings.breaks || [], { k, from: m.from, to: m.to });
        state.settings.breaks = next;
      },
      { undo: true }
    );
    render();
    toast(setWords(k, m.from, m.to), true);
  },
  /* End on a span under way keeps its days before today and lets today go; Remove takes a span not begun. A rest week
     or deload week an older build marked is taken off, its days before today kept as the lifter's own. */
  brkEnd(t) {
    const k = t.dataset.k,
      from = t.dataset.from,
      to = t.dataset.to,
      was = t.dataset.was;
    if ((k !== 'deload' && k !== 'rest') || !from || !to) return;
    const tdy = today();
    const begun = from < tdy;
    /* As the row said it when it was drawn, not as the clock reads at the tap (a sheet left open past midnight):
       Remove takes a break off whole, End keeps its days before today. */
    const ended = t.dataset.go === 'remove';
    act(
      () => {
        let list: Break[] = state.settings.breaks || [];
        if (was === 'rw') {
          const r = (state.settings.restWeeks || []).filter(w => w !== from);
          if (r.length) state.settings.restWeeks = r;
          else delete state.settings.restWeeks;
        } else if (was === 'dw') state.deloadWeek = null;
        else list = withoutDays(list, ended || from > tdy ? from : tdy, to);
        // An older build's mark ended: its days before today stay, but for those the lifter set a break of their own on.
        if (was && begun && !ended) list = withGaps(list, { k, from, to: addDays(tdy, -1) });
        if (list.length) state.settings.breaks = list;
        else delete state.settings.breaks;
      },
      { undo: true }
    );
    if (sheet()) renderModal();
    rerenderKeepScroll();
    toast(`${k === 'rest' ? 'Rest' : 'Deload'} ${from <= tdy && !ended ? 'ended' : 'removed'}`, true);
  },
  // Cleared, on the list or on Today: the one ask on coming back (V, 2026-12-07), ease back in or pick up.
  injClear(t) {
    const id = t.dataset.id;
    if (!id || !(state.injuries || []).some(i => i.id === id)) return;
    openModal({ kind: 'injback', id });
  },
  injBackGo(t) {
    const id = t.dataset.id;
    const x = (state.injuries || []).find(i => i.id === id);
    if (!x) return;
    const ease = t.dataset.how === 'ease';
    closeModal();
    act(
      () => {
        state.injuries = (state.injuries || []).filter(i => i.id !== id);
        // Pick Up Where I Left Off means the targets as before: no easing back owed from an earlier clearing either.
        const e = withoutEase(state.settings.ease, x.m);
        const next = ease ? [...(e || []), { m: x.m, on: today() }] : e;
        if (next) state.settings.ease = next;
        else delete state.settings.ease;
      },
      { undo: true }
    );
    render();
    toast(`${injLabel(x.m)} cleared${ease ? ': easing back in' : ''}`, true);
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
    // The card's day: a date past this week when one was opened from the calendar, else this week's.
    const ahead = R.schedule === 'weekly' ? aheadOn(di) : null;
    const on = R.schedule === 'weekly' ? ahead || addDays(weekStart(today()), di) : today();
    if (ui.modal) closeModal();
    act(
      () => {
        state.settings.breaks = withSkip(state.settings.breaks || [], {
          k: 'skip',
          on,
          r: R.id,
          day: d0.id,
          ...(part === 2 ? { part: 2 as const } : {}),
          t: Date.now()
        });
      },
      { undo: true }
    );
    ui.todayDay = null;
    ui.todayAt = null;
    render();
    const next = R.schedule === 'weekly' ? '' : ` Next: ${(R.days[cycleState(R).next] || { name: '' }).name}.`;
    toast(`${name}${ahead ? ` on ${fmtDate(ahead)}` : ''} skipped.${next}`, true);
  },
  // The deload ask put off until the next break (deloadDueIn): one tap, no message.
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
  brkNote(t) {
    const m = sheet();
    if (m) m.note = t.value;
  }
};
