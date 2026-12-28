/* Starting a session, and the ways to one: a routine day, lighter or in a deload week, a blank
   session, Short on time, Limited equipment, Do again, an edit of a saved
   session, a past workout date first, and the days of the top bar and the
   calendar that lead to them. A new session in progress changes nothing the
   caches read (inProgress); the first run's choice of a blank session is a
   change to the log. */

import { addDays, isDate, monthOf, today, uid } from './util';
import { EQUIP } from './library';
import { dayWorkout, planOn, sessDayIdx } from './routines';
import { sessCmp } from './records';
import type { DraftBlock, Plan, SessionEx } from './types';
import { cardsOf, deloadNote, lighterNote, editFp, freeDraft, newRow } from './session';
import { lineOfSaved, linesElsewhere } from './lineasks';
import type { DraftLike } from './session';
import { estMin, min5, fmtDate } from './format';
import { activeRoutine, eqPlan, exName, deloadToday, itemName, linesNow, planFor } from './live';
import { HIST_PAGE, showTab, state, ui } from './store';
import { act } from './act';
import { parkDraft } from './park';
import { sessionsOn } from './display';
import { calBounds } from './calendar';
import { closeModal, confirmBox, openModal, render, renderModal, rerenderKeepScroll } from './page';
import { say, sayWith, toastQuiet } from './toast';
import { stopTimer, wakeOff, wakeOn } from './timer';
import { editFp0 } from './workstate';
import type { Tap } from './workstate';
import { draftEntered, keepLiftMachine, newBlocks, repairSupersets, shortPlan, takeBackMachine } from './worksets';
import { swapPlan } from './actspick';
import { nameAsIs } from './machines';
import { pageTo } from './frame';
import { rirScale } from './effort';
import { withSpan } from './breaks';
import { isDone, extrasOf } from './setkinds';

/** A swap in Limited equipment much harder than the lift it replaces is done for these. */
const HARD_SWAP = { repMin: 3, repMax: 6, rir: 2 } as const;
/** The longest name Do again gives a blank session. */
const AGAIN_CHARS = 40;
/** A month as the calendar keys it (YYYY-MM). */
const MONTH_RE = /^\d{4}-\d{2}$/;

/* The session in progress replaced by another. One started now notes the
   notes the app wrote, so Discard can tell them from the lifter's, and keeps
   the screen on; a past workout typed in and an edit of a saved session do
   neither. A workout notes when it was opened (startedAt); its clock starts when the lifting does
   (begunAt, session.ts clockStart), so one set up ahead times the same as one opened at the gym. */
/* A workout's cards read the machine each lift is on in that workout (model.ts machineInUseIn), so every workout's cards
   are made with it as the workout in progress (`cards`), as every card added to it later is: a past workout, made
   beside none or beside one set aside, would otherwise read the machines of another day. An edit's cards are the saved
   session's own, read from nothing. */
/** Opens the session screen on a new session in progress: one started now (live), or a past workout or an edit, with the cards `cards` makes. */
function begin(d: DraftLike, live: boolean, cards?: () => DraftBlock[]): void {
  ui.away = null;
  act(
    () => {
      state.draft = d;
      if (cards) d.ex = cards();
      if (live) d.note0 = d.notes || '';
    },
    { inProgress: true }
  );
  pageTo(0);
  render();
  if (live) wakeOn();
}

/* ---------- a past workout, date first ----------
   The phone was left at home, so the sets are on paper or in memory. The
   date comes first and everything is read as of that day: which routine day
   was due, last time's numbers and targets, and PRs. The logger then runs in
   quick entry (draft.past): no rest timer, no clock, no check-in, and a set
   ticks itself once its reps are typed, so a whole workout goes in one pass.
   The session is saved under its date, so next up, targets and PRs after it
   read correctly even when it is entered after later sessions. Its sheet
   and the day due then are src/app/sheetsapp.ts's. */
/* Never a deload: the week's mark does not
   say which day Deload week was tapped, so a workout logged for a day before
   it opened and saved as one. It is logged as what was done, and a lift done
   lighter reads lighter from its numbers. */
/** A past workout's session: the routine day given, or a blank one, on its date, and what makes its cards (begin). */
function pastDraft(date: string, di: number | null, part: 1 | 2 = 1): { d: DraftLike; cards: () => DraftBlock[] } {
  const R = activeRoutine();
  const day0 = di == null ? null : R.days[di];
  if (!day0 || di == null)
    return { d: { ...freeDraft('Freestyle'), date, startedAt: null, past: true }, cards: () => [] };
  // One of the day's two workouts on a fixed-weekday routine, not both in one.
  const day = R.schedule === 'weekly' ? dayWorkout(day0, part) : day0;
  const d: DraftLike = {
    id: uid(),
    startedAt: null,
    date,
    dayIdx: di,
    dayId: day.id,
    ...(part === 2 && R.schedule === 'weekly' ? { part: 2 as const } : {}),
    dayName: day.name,
    routineId: R.id,
    deload: false,
    light: false,
    past: true,
    cardio: [],
    notes: '',
    note0: '',
    editingId: null,
    ex: []
  };
  return { d, cards: () => day.items.flatMap(it => newBlocks(it.exId, planOn(day, it), { before: date }, it.vr)) };
}

/* A start with a workout already open opens that one instead: Today
   offers starts while the lifter has stepped away from a workout, and a start
   never discards one unasked. */
function resumeOpen(): boolean {
  if (!state.draft) return false;
  ui.away = null;
  showTab('today');
  pageTo(0);
  render();
  say('workoutOpenFirst');
  return true;
}

/** A blank session, with the picker open on it; in a week marked as a deload, a deload one. */
function startFree(): void {
  if (resumeOpen()) return;
  // In a week marked as a deload, a blank session is one too, as a routine day and Do again are, not at full sets.
  const dl = deloadToday();
  showTab('today');
  begin(
    { ...freeDraft(dl ? 'Freestyle (deload)' : 'Freestyle'), deload: dl, notes: dl ? deloadNote(rirScale()) : '' },
    true
  );
  openModal({ kind: 'picker', mode: 'addBlock', title: 'Add Exercise to Session', q: '', m: '' });
}

/** A routine day started: lighter (half the sets at about 90% loads, one easy day), or in a deload week (the same for the whole week, and flagged so it never counts against a lift's trend or stall read). */
function startSession(t: Tap): void {
  if (ui.modal) closeModal();
  if (resumeOpen()) return;
  toastQuiet();
  const R = activeRoutine();
  const di = Number(t.dataset.day);
  const d0 = R.days[di];
  if (!d0) return;
  // The day's second workout on a fixed-weekday routine, else its first.
  const part = R.schedule === 'weekly' && t.dataset.part === '2' ? 2 : 1;
  const d = R.schedule === 'weekly' ? dayWorkout(d0, part) : d0;
  const light = t.dataset.light === '1';
  const deload = !light && deloadToday();
  begin(
    {
      id: uid(),
      startedAt: Date.now(),
      date: today(),
      dayIdx: di,
      dayId: d.id,
      ...(part === 2 ? { part: 2 as const } : {}),
      dayName: d.name + (light ? ' (lighter)' : deload ? ' (deload)' : ''),
      routineId: R.id,
      deload,
      light,
      cardio: [],
      notes: light ? lighterNote(rirScale()) : deload ? deloadNote(rirScale()) : '',
      editingId: null,
      ex: []
    },
    true,
    () =>
      d.rest ? [] : d.items.flatMap(it => newBlocks(it.exId, planOn(d, it), { deload, light, before: today() }, it.vr))
  );
}

/** A day tapped on the week bar, This Week, the calendar or Stats: the workout in progress on it; a past day with none, to log one for its date; else what was done on it and what is due (daySheet). */
function dayOpen(t: Tap): void {
  const d = t.dataset.date;
  if (!d || !isDate(d)) return;
  const dr = state.draft;
  if (dr && !dr.editingId && dr.date === d) {
    if (ui.modal) closeModal();
    showTab('today');
    ui.away = null;
    pageTo(0);
    render();
  } else if (d < today() && !sessionsOn(d).length) pastOpen({ dataset: { date: d } });
  else openModal({ kind: 'day', date: d });
}

/** A saved session opened in History, with enough rows loaded to reach it. */
function wkOpen(t: Tap): void {
  if (ui.modal) closeModal();
  const id = t.dataset.id;
  showTab('history');
  ui.histEx = '';
  ui.histOpen = id;
  // An older session may be past the first page of History: load enough rows to reach it.
  const at = [...state.sessions].sort((a, b) => sessCmp(b, a)).findIndex(x => x.id === id);
  ui.histLimit = Math.max(HIST_PAGE, at + 1);
  pageTo(0);
  render();
  try {
    const el = document.querySelector(`[data-act="histToggle"][data-id="${id}"]`);
    if (el && el.scrollIntoView) el.scrollIntoView({ block: 'start' });
  } catch (e) {
    // Scrolling is best effort.
  }
}

/** Log a past workout: from an empty past day in the top bar (that date), or from History (yesterday, changeable in the sheet). */
/** Add an old best: the past sheet for a date, then the lift, as a Freestyle past workout of one set. */
function oldBestOpen(): void {
  openModal({ kind: 'past', date: today(), old: true });
}
/* A workout open discarded for another started in its place (Discard and Start, Discard and Edit): a new workout goes
   with an Undo step, as Discard keeps one, said once the other is open; with that one open, Undo asks for it to be
   finished or discarded first and keeps the step. An edit's changes go with none: its saved session stays as
   it was (docs/RULES.md U). */
function discardFor(go: () => void): void {
  const d = state.draft;
  const keep = !!d && !d.editingId;
  if (keep)
    act(
      () => {
        state.draft = null;
      },
      { inProgress: true, undo: true }
    );
  go();
  if (keep) say('workoutDiscarded');
}

function pastOpen(t: Tap | null | undefined): void {
  const v = t && t.dataset.date;
  const d = v && isDate(v) && v <= today() ? v : addDays(today(), -1);
  openModal({ kind: 'past', date: d });
}

/** Starting, and the days that lead to a start, by data-act. */
export const START_ACTS: Readonly<Record<string, (t: Tap) => void>> = {
  // 'calendar', not 'cal', the calibration set's sheet (the same name opened the calendar from a calibration set, and threw).
  calOpen(t) {
    const v = t && t.dataset ? t.dataset.ym : undefined;
    const ym = v && MONTH_RE.test(v) ? v : monthOf(today());
    if (ui.modal) closeModal();
    openModal({ kind: 'calendar', ym });
  },
  calMonth(t) {
    const inline = t.dataset.inline === '1';
    const m = ui.modal;
    const sheet = m && m.kind === 'calendar' ? m : null;
    if (!inline && !sheet) return;
    const kept = ui.calYm;
    const cur = inline || !sheet ? (typeof kept === 'string' && kept) || monthOf(today()) : sheet.ym;
    const { min, max } = calBounds();
    let ym: string;
    // This month, now the calendar goes a year ahead.
    if (t.dataset.v === 'now') ym = monthOf(today());
    else {
      const [y = 0, mo = 1] = cur.split('-').map(Number);
      const d = new Date(y, mo - 1 + (+(t.dataset.v ?? 0) || 0), 1);
      ym = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
    }
    if (ym < min || ym > max) return;
    if (inline || !sheet) {
      ui.calYm = ym;
      rerenderKeepScroll();
    } else {
      sheet.ym = ym;
      renderModal();
    }
  },
  startFree,
  /* The session is built first so the sheet can preview what gets trimmed. If
     the sheet is closed without applying and nothing was logged, the session
     is removed again, since the user only asked a question. */
  startShort(t) {
    const had = !!state.draft;
    startSession(t);
    if (state.draft && !had) openModal({ kind: 'short', mins: null, temp: state.draft.id });
  },
  shortOpen() {
    if (state.draft) openModal({ kind: 'short', mins: null });
  },
  shortPick(t) {
    const m = ui.modal;
    if (!m || m.kind !== 'short') return;
    m.mins = Number(t.dataset.v);
    renderModal();
  },
  shortApply() {
    const m = ui.modal;
    const d = state.draft;
    if (!m || m.kind !== 'short' || !d || !m.mins) {
      closeModal();
      return;
    }
    const pl = shortPlan(d, m.mins);
    m.applied = true;
    if (!pl.changes.length) {
      closeModal();
      return;
    }
    const drop = new Set<DraftBlock>();
    const removed = new Map<DraftBlock, DraftBlock['sets']>(),
      order = d.ex.slice(),
      did = d.id;
    let handed: DraftBlock[] = [];
    let paired = (): void => undefined;
    act(
      () => {
        for (const x of pl.bl) {
          if (x.keep === x.undone) continue;
          if (x.keep === 0 && !x.started) {
            for (const b of x.card) drop.add(b);
            continue;
          }
          // Only blank rows go; typed and ticked sets always stay. A line of the plan left with none goes too.
          const cut = new Set(x.cuts.slice(0, x.undone - x.keep).map(([bi, si]) => d.ex[bi].sets[si]));
          for (const b of x.card) {
            const gone = b.sets.filter(s => cut.has(s));
            if (!gone.length) continue;
            if (gone.length === b.sets.length) {
              drop.add(b);
              continue;
            }
            b.sets = b.sets.filter(s => !cut.has(s));
            removed.set(b, gone);
          }
        }
        handed = keepLiftMachine(d, [...drop]);
        d.ex = d.ex.filter(b => !drop.has(b));
        paired = repairSupersets(d);
      },
      {
        inProgress: true,
        /* Undo puts back exactly what the trim took: the blank rows, at
           the end of their exercise, and the skipped exercises in their
           places. Sets logged since stay (a merge would bring back skipped
           exercises but not removed rows). Nothing is marked. */
        undo: () => {
          const dd = state.draft;
          if (!dd || dd.id !== did) return false;
          for (const [b, rows] of removed) if (dd.ex.includes(b)) b.sets.push(...rows);
          order.forEach((b, i) => {
            if (drop.has(b) && !dd.ex.includes(b)) dd.ex.splice(Math.min(i, dd.ex.length), 0, b);
          });
          takeBackMachine(dd, handed);
          paired();
          return true;
        }
      }
    );
    closeModal();
    rerenderKeepScroll();
    sayWith('trimmed', { est: estMin(min5(pl.est)) });
  },
  /* Log a workout now is a freestyle choice (the starter's 4 days a week
     would become the bar for someone training 3 times as they liked,
     "0-week streak", "of 88 planned"). Today opens on a blank
     session, the starter stays one tap away as the plan, and the default
     targets stay, with nothing said over the exercise picker. */
  obFree() {
    act(
      () => {
        state.settings.onboarded = true;
        state.settings.todayStart = 'free';
      },
      { core: true }
    );
    startFree();
  },
  histRepeat(t) {
    const s = state.sessions.find(x => x.id === t.dataset.id);
    if (!s) return;
    const go = (): void => {
      const R = activeRoutine();
      const day0 = !s.free && s.routineId === R.id && s.dayId ? R.days.find(x => x.id === s.dayId) : undefined;
      // A day's second workout done again is that workout again, not the first.
      const part = R.schedule === 'weekly' && s.part === 2 && day0 && day0.items.some(i => i.pm) ? 2 : 1;
      const day = day0 && R.schedule === 'weekly' ? dayWorkout(day0, part) : day0;
      const deload = deloadToday();
      // A lift the day no longer plans is asked for the sets it had, line by line.
      const plan = (card: readonly SessionEx[]): Plan => {
        const [b] = card,
          it = day && day.items.find(i => i.exId === b.exId);
        if (day && it) return planOn(day, it);
        const { sp: _sp, out: _out, ...p } = planFor(b.exId);
        if (b.ln?.all) return { ...p, sp: { weeks: [{ lines: card.map(lineOfSaved), off: b.ln.less }] } };
        if (b.rr) {
          p.repMin = b.rr[0];
          p.repMax = Math.max(b.rr[0], b.rr[1]);
        }
        const n = b.sets.filter(isDone).length;
        return { ...p, ...(n ? { sets: n } : {}), ...(b.ln?.out ? { out: true } : {}) };
      };
      const cards = (): DraftBlock[] =>
        cardsOf(s.ex).flatMap(c => newBlocks(c[0].exId, plan(c), { deload, before: today() }, c[0].vr));
      showTab('today');
      begin(
        day
          ? {
              id: uid(),
              startedAt: Date.now(),
              date: today(),
              dayIdx: day0 ? R.days.indexOf(day0) : -1,
              dayId: day.id,
              ...(part === 2 ? { part: 2 as const } : {}),
              dayName: day.name + (deload ? ' (deload)' : ''),
              routineId: R.id,
              deload,
              light: false,
              cardio: [],
              notes: deload ? deloadNote(rirScale()) : '',
              editingId: null,
              ex: []
            }
          : { ...freeDraft(s.free ? s.dayName : `Again: ${s.dayName}`.slice(0, AGAIN_CHARS), []), deload },
        true,
        cards
      );
      if (day) sayWith('startedSame', { day: day.name });
      else say('startedFreestyle');
    };
    // A start with a workout open opens it, as every start does, never offering to throw it away.
    if (resumeOpen()) return;
    go();
  },
  startSession,
  startAltOpen(t) {
    openModal({
      kind: 'startAlt',
      di: Number(t.dataset.day),
      free: t.dataset.free === '1',
      ...(t.dataset.part === '2' ? { part: 2 as const } : {})
    });
  },
  // Today's own workout on a fixed-weekday routine, when the card offered one from another day.
  todayOwn(t) {
    ui.todayDay = Number(t.dataset.day);
    ui.todayPart = t.dataset.part === '2' ? 2 : 1;
    pageTo(0);
    render();
  },
  // Another workout of the plan put on Today's card, from Change or Pick for Me.
  dayPick(t) {
    closeModal();
    showTab('today');
    ui.todayDay = Number(t.dataset.i);
    // The workout picked, its first named as one (tapping Push must not show Arms once Push was done).
    ui.todayPart = t.dataset.part === '2' ? 2 : 1;
    pageTo(0);
    render();
  },
  /* Pick for me, before a session: rank the routine's days for today. */
  pickToday() {
    openModal({ kind: 'pickToday' });
  },
  /* Limited equipment: pick what is available, preview the swaps, start. */
  eqOpen(t) {
    const di = Number(t.dataset.day);
    const R = activeRoutine();
    if (!R.days[di]) return;
    openModal({
      kind: 'eq',
      day: di,
      equip: (ui.eqLast || EQUIP.map(x => x[0])).slice(),
      ...(t.dataset.part === '2' ? { part: 2 as const } : {})
    });
  },
  eqToggle(t) {
    const m = ui.modal;
    if (!m || m.kind !== 'eq') return;
    const k = t.dataset.k || '';
    m.equip = m.equip.includes(k) ? m.equip.filter(x => x !== k) : [...m.equip, k];
    renderModal();
  },
  eqStart() {
    const m = ui.modal;
    if (!m || m.kind !== 'eq') return;
    if (state.draft) {
      closeModal();
      resumeOpen();
      return;
    }
    const R = activeRoutine();
    const day0 = R.days[m.day];
    if (!day0) {
      closeModal();
      return;
    }
    // The day's second workout when the card showed it.
    const day = R.schedule === 'weekly' ? dayWorkout(day0, m.part === 2 ? 2 : 1) : day0;
    const eq = new Set(m.equip);
    const pl = eqPlan(day, eq).filter(x => x.to);
    if (!pl.length) {
      say('nothingFits');
      return;
    }
    ui.eqLast = m.equip.slice();
    closeModal();
    const deload = deloadToday();
    const cards = (): DraftBlock[] =>
      pl.flatMap(x => {
        if (!x.to) return [];
        const { from } = x,
          opts = { deload, before: today() },
          plan = planOn(day, x.it);
        if (!from) return newBlocks(x.to, plan, opts, x.it.vr);
        const p = swapPlan(plan, from, x.to, R, day.id);
        // A much harder swap gets a range it can be done in: 3 to 6 reps, 2 in reserve.
        if (x.hard) {
          delete p.sp;
          Object.assign(p, HARD_SWAP);
        }
        const now = p.sp ? linesNow(from, p, today(), deload) : null;
        const nb = newBlocks(x.to, p, opts, undefined, now ? linesElsewhere(now.lines, now.off) : undefined);
        for (const b of nb) b.swappedFrom = from;
        return nb;
      });
    const sw = eqPlan(day, eq).filter(x => x.from);
    const note = sw.length
      ? 'Limited equipment: ' + sw.map(x => `${itemName(x.it)} → ${x.to ? exName(x.to) : 'left out'}`).join('; ') + '.'
      : '';
    begin(
      {
        id: uid(),
        startedAt: Date.now(),
        date: today(),
        dayIdx: m.day,
        dayId: day.id,
        ...(m.part === 2 ? { part: 2 as const } : {}),
        dayName: day.name + (deload ? ' (deload)' : ''),
        routineId: R.id,
        deload,
        light: false,
        limited: true,
        // What this gym has, for Pick for me and Swap in this session; all of it on limits nothing.
        ...(eq.size < EQUIP.length ? { equip: EQUIP.map(([k]) => k).filter(k => eq.has(k)) } : {}),
        cardio: [],
        notes: [deload ? deloadNote(rirScale()) : '', note].filter(Boolean).join(' '),
        editingId: null,
        ex: []
      },
      true,
      cards
    );
  },
  pastOpen,
  oldBestOpen,
  // I Rested, on the past-workout sheet: its date marked as a rest day, so it is not missed.
  restedOn() {
    const m = ui.modal;
    if (!m || m.kind !== 'past') return;
    const d = m.date;
    closeModal();
    act(
      () => {
        state.breaks = withSpan(state.breaks || [], { k: 'rest', from: d, to: d });
      },
      { core: true, undo: true }
    );
    render();
    sayWith('breakSet', { kind: 'rest', dates: fmtDate(d) });
  },
  // Edit in Plan: the Plan tab with its days open, on the day given.
  planDay(t) {
    if (ui.modal) closeModal();
    ui.folds['program:days'] = true;
    showTab('program');
    render();
    const el =
      t.dataset.day == null ? null : document.querySelector(`#dayList > :nth-child(${Number(t.dataset.day) + 1})`);
    if (el instanceof HTMLDetailsElement) el.open = true;
    if (el) el.scrollIntoView({ block: 'start' });
    else pageTo(0);
  },
  pastGo(t) {
    const m = ui.modal;
    if (!m || m.kind !== 'past') return;
    const date = m.date;
    const di = t.dataset.day === 'free' ? null : Number(t.dataset.day);
    const part = t.dataset.part === '2' ? 2 : 1;
    const go = (): void => {
      stopTimer();
      wakeOff();
      showTab('today');
      ui.todayDay = null;
      const past = pastDraft(date, di, part);
      begin(past.d, false, past.cards);
      if (di == null)
        openModal(
          m.old
            ? { kind: 'picker', mode: 'addBlock', title: 'The Lift of Your Best from Before', q: '', m: '', one: true }
            : { kind: 'picker', mode: 'addBlock', title: 'Add Exercise to Session', q: '', m: '' }
        );
    };
    closeModal();
    const d = state.draft;
    // The workout open is set aside and comes back when this one is saved or discarded; else asked, as before.
    if (d && parkDraft()) go();
    else if (d && (d.editingId || draftEntered(d)))
      confirmBox(
        'Replace the session in progress?',
        d.editingId
          ? 'Editing a saved session. The edits will be lost.'
          : 'An unsaved session is open. Starting this one discards it.',
        'Discard and Start',
        () => discardFor(go),
        true
      );
    else go();
  },
  dayOpen,
  wkOpen,
  histEdit(t) {
    const s = state.sessions.find(x => x.id === t.dataset.id);
    if (!s) return;
    const go = (): void => {
      const R = state.routines.find(r => r.id === s.routineId) || activeRoutine();
      const dayItems = s.free ? [] : (R.days[sessDayIdx(R, s)] || { items: [] }).items;
      const d: DraftLike = {
        id: uid(),
        editingId: s.id,
        deload: !!s.deload,
        light: !!s.light,
        free: s.free ? true : undefined,
        chk: s.chk ? { ...s.chk } : undefined,
        startedAt: null,
        durMin: s.durMin || null,
        date: s.date,
        dayIdx: s.dayIdx,
        dayId: s.dayId || null,
        dayName: s.dayName,
        routineId: s.routineId,
        notes: s.notes || '',
        ...(s.pics && s.pics.length ? { pics: [...s.pics] } : {}),
        // An edit of a day's second workout stays one.
        ...(s.part === 2 ? { part: 2 as const } : {}),
        ex: s.ex.map(b => {
          const {
            sp: _sp,
            out: _out,
            ...plan
          } = dayItems.find(i => i.exId === b.exId) ?? planFor(b.exId, null, null, false, s.date);
          return {
            bid: uid(),
            exId: b.exId,
            // A line of a lift's plan was planned at its own sets and reps.
            plan: {
              ...{ ...plan, ss: plan.ss ?? null, day: undefined },
              ...(b.ln ? { sets: b.ps ?? plan.sets } : {}),
              ...(b.ln && b.rr ? { repMin: b.rr[0], repMax: b.rr[1] } : {})
            },
            ...(b.ln ? { ln: b.ln } : {}),
            note: b.note || '',
            keepRR: b.rr || null,
            light: b.light ? true : undefined,
            hint: 'Editing saved sets.',
            lastR: [],
            sets: b.sets.map(x =>
              newRow({
                w: x.w,
                r: x.r,
                rir: x.rir,
                warm: !!x.warm,
                drop: !!x.drop,
                done: true,
                cal: x.cal ? { ...x.cal } : undefined,
                rid: x.rid,
                // What the app asked of it when it was first ticked (391): an edit keeps it.
                ...(x.sg ? { sg: [...x.sg] } : {}),
                // The unit its load was entered in: an edit keeps it.
                ...(x.u ? { u: x.u } : {}),
                ...extrasOf(x)
              })
            ),
            ...(b.nw ? { nw: true as const } : {}),
            // The machine it was saved on, given or kept as it was (machines.ts): a name the app kept stays so unless a machine is picked.
            ...nameAsIs(b),
            ...(b.pics && b.pics.length ? { pics: [...b.pics] } : {}),
            // The variation it was done as: an edit keeps it.
            ...(b.vr ? { vr: b.vr } : {})
          };
        })
      };
      editFp0.set(d.id, editFp(d));
      showTab('today');
      begin(d, false);
    };
    // The workout open is set aside and comes back when the edit is saved or cancelled; else asked, as before.
    if (state.draft && parkDraft()) go();
    else if (state.draft)
      confirmBox(
        'Replace the session in progress?',
        state.draft.editingId
          ? 'Editing a saved session. The edits will be lost.'
          : 'An unsaved session is open. Editing this one discards it.',
        'Discard and Edit',
        () => discardFor(go),
        true
      );
    else go();
  }
};
