/* The week: the bar at the top of every tab, Today's This
   week card (the week, or the month, the cycle's row and the hard sets
   against the plan) and the ring on Today's start card, drawn by lit-html. What a day of the bar opens (History, a past workout,
   Today on that day) is reached by the button's data-act. And what the
   routine plans on a date ahead, which the calendar shows. */

import { html, nothing, render, svg } from 'lit-html';
import type { TemplateResult } from 'lit-html';
import { DAYS, dayLabel } from './routines';
import { NIL, WD2, fmtDate, fmtDateFrom, whenWords } from './format';
import { addDays, r1, today, monthOf, dayOfMonth, dayOfWeek, WEEK_DAYS, count } from './util';
import { firstDate } from './charts';
import {
  appU,
  cycleState,
  dateIndex,
  dayStates,
  freeMode,
  IDX,
  isRestWeek,
  weekNeed,
  weekRecorded,
  weekSessions,
  weekStart,
  weekStats
} from './live';
import { state, ui } from './store';
import { WKVIEW_KEY, log, prefGet } from './storage';
import { cardNow, fmtBig, fmtDateLong, daySaid, noLog, planWaits, sessionsOn, tonnageNow, weekVolume } from './display';
import { closeModal, openModal } from './page';
import { section, tipButton, kv } from './view';
import type { Part } from './view';
import type { DayState } from './due';
import { calBody, calNow, monthPlanned, planWords } from './calendar';
import type { Routine } from './types';
import { pageY } from './frame';
import { rirOff } from './effort';
import { HARD_RIR } from './formulas';

/* ---------- the bar ----------
   Week at a glance, in the bar at the top of every tab: a day of this week each, drawn from the day's one state
   (due.ts dayStatesIn) and said in its one set of words (daySaid). Filled when you lifted, ringed for a workout due,
   dashed for one still to do from an earlier day. A tap opens the day (dayOpen): what was done on it or is due, or, for an
   empty past day, a workout logged for its date. */

/** The workout the lifter has put first today on the card, so the days after it are read from there; null while Today's own offer stands. */
function putFirst(): { di: number; part: 1 | 2 } | null {
  const c = cardNow();
  return typeof ui.todayDay === 'number' && c.k === 'ready' ? { di: c.di, part: c.part } : null;
}

/** How a day looks in the bar: its classes, from its state. */
function barLook(s: DayState): string {
  const waits = s.own.some(x => x.is === 'waits' || (x.is === 'today' && s.at === 'past'));
  const what = s.done.length
    ? 'on'
    : s.cardio
      ? 'cardio'
      : s.due.length
        ? 'plan'
        : s.at === 'past' && waits
          ? 'mv'
          : s.rest || s.own.length
            ? 'rest'
            : '';
  return ['w', what, s.at === 'today' ? 'today' : '', s.live ? 'live' : ''].filter(Boolean).join(' ');
}

/** The bar's seven days: each one a button that opens it, the workout in progress marked. */
function weekBar(): TemplateResult[] {
  const cur = weekStart(today());
  // The + on empty past days appears once there is a log to add to; a brand-new week bar stays clean (the days still open the sheet).
  const hasLog = !noLog();
  return dayStates(cur, addDays(cur, WEEK_DAYS - 1), putFirst()).map(s => {
    const { d, at, done } = s,
      cls = barLook(s);
    const label = `${DAYS[dayOfWeek(d)]} ${fmtDate(d)}: ${daySaid(s) || 'nothing planned'}`;
    const inner = html`<span class="wd">${WD2[dayOfWeek(d)]}</span><span class="dn">${dayOfMonth(d)}</span>`;
    const add = at === 'past' && !done.length && !s.live;
    return html`<button type="button" class=${add && hasLog ? `${cls} add` : cls} data-act="dayOpen" data-date=${d} data-tip=${label} aria-label=${`${label}. ${add ? 'Log a workout for this day' : 'Open'}`}>${inner}</button>`;
  });
}
/** Draws the bar into the page's #wkbar; a failure is logged and leaves it empty. */
export function drawWeekBar(): void {
  const el = document.getElementById('wkbar');
  if (!el) return;
  try {
    render(weekBar(), el);
  } catch (e) {
    log('weekbar', e);
    render(nothing, el);
  }
}

/* ---------- the ring on Today's card ---------- */

/** What weekStats says of the week, as the ring and the card read it. */
type WeekNow = ReturnType<typeof weekStats>;

/** The week ring's radius, in the units of its 64 by 64 drawing. */
const RING_R = 26;

/* The week at a glance, beside the day's name: sessions done against the
   sessions the routine plans this week, the same two numbers as This week's
   title. V (2026-10-13): the headline counts what was done, not planned
   sets; hard sets against the plan stay inside This week. A ring fills,
   which reads faster than a sentence. Tapping it opens This week. */
/** The ring as drawn: `done` of `of` filled, the numbers in it. */
export function ringArt(done: number, of: number): TemplateResult {
  const c = 2 * Math.PI * RING_R,
    p = planWaits() ? 0 : Math.max(0, Math.min(1, done / of));
  return html`<svg viewBox="0 0 64 64" aria-hidden="true"><circle cx="32" cy="32" r=${RING_R} class="rt"></circle>${p ? svg`<circle cx="32" cy="32" r=${RING_R} class="rp" stroke-dasharray=${`${(c * p).toFixed(2)} ${c.toFixed(2)}`} transform="rotate(-90 32 32)"></circle>` : nothing}</svg><span class="rv">${noLog() || planWaits() ? NIL : html`${done}<small>/${of}</small>`}</span>`;
}
/** The ring: sessions done of those planned this week; nothing when none is planned. */
export function heroRing(w: WeekNow): TemplateResult | typeof nothing {
  if (!(w.planDays > 0)) return nothing;
  const lbl = noLog()
    ? `No workouts logged yet; ${w.planDays} planned this week`
    : planWaits()
      ? `No workouts on this plan yet; ${w.planDays} planned this week`
      : `${w.doneDays} of ${w.planDays} workouts this week`;
  return html`<button type="button" class="ring" data-act="goWeek" aria-label=${`${lbl}. Open This week`} data-tip=${lbl}>${ringArt(w.doneDays, w.planDays)}<span class="rl">week</span></button>`;
}

/* ---------- This week ---------- */

/** The cycle's row of days: done this round, next, and rest. */
function cycleStrip(R: Routine): TemplateResult {
  const cs = cycleState(R);
  return html`<div class="cyc" role="list" aria-label="Your cycle">${R.days.map((d, i) => {
    const st = d.rest ? 'rest' : i === cs.next ? 'next' : cs.done.has(i) ? 'done' : '';
    const what =
      st === 'next'
        ? ', next up'
        : st === 'done'
          ? cs.skips.has(i)
            ? ', skipped this round'
            : ', done this round'
          : d.rest
            ? ', rest'
            : '';
    return html`<span role="listitem" class=${`c ${st}`} data-tip=${`${dayLabel(R, i)}: ${d.name}${what}`}><b>${i + 1}</b>${d.rest ? 'Rest' : d.name}</span>`;
  })}</div>`;
}

/** How the week's sets are counted: with reps in reserve off every working set is hard; on, one past HARD_RIR is not. */
const countWords = (): string =>
  rirOff()
    ? 'Each working set counts once.'
    : `Each working set counts once. A set at RIR ${HARD_RIR + 1} or more doesn't count.`;

/** The week's numbers under its days: its hard sets (against the plan's while one is planned), its cardio and its weight lifted. No percentage against last week: weight lifted falls when loads go up and reps come down, so as a headline it read progress as decline ("−5%" on a week of PRs). */
function weekNumbers(n: {
  sets: number;
  planned?: number | undefined;
  cardioMin: number;
  cardioN: number;
  lifted: number;
}): Part {
  const sets = html`Weekly Sets ${tipButton(countWords(), 'What counts')}`;
  return html`<div class="wknum">${kv(sets, html`<span id="wkSets">${!n.planned ? r1(n.sets) : n.sets ? `${r1(n.sets)} of ${r1(n.planned)}` : `${r1(n.planned)} planned`}</span>`)}${
    n.cardioMin ? kv('Cardio and Mobility', `${n.cardioMin} min in ${count(n.cardioN, 'entry', 'entries')}`) : nothing
  }${n.lifted ? kv('Lifted', `${fmtBig(n.lifted)} ${appU()}`, 'goDash', { sec: 'load' }) : nothing}</div>`;
}

/** Whether This week shows the month, remembered on this device (Week or Month). */
function monthView(): boolean {
  if (ui.wkView === undefined) ui.wkView = prefGet(WKVIEW_KEY) === 'month' ? 'month' : 'week';
  return ui.wkView === 'month';
}

/* Any week (V 2026-11-10: "what is this week doing?" Month steps through months and opens its days; Week
   showed only this week, with its days only in the bar at the top). ‹ and › step a week at a time, as Month steps,
   from the first week with a session or cardio to a year ahead, and every day of the week shown is listed with what
   it holds; a tap does what the same day does in the month calendar (dayOpen). A week before this one is read
   against what was planned then (weekNeed, from the sessions' own record), never the routine as it is now. */
/** How far ahead This week steps, in weeks: a year, as the calendar. */
const AHEAD_WEEKS = 52;
/** The weeks This week steps between: from the first week with a session or cardio, to a year ahead. */
export function weekBounds(): { min: string; max: string } {
  const cur = weekStart(today());
  const f = firstDate([...state.sessions, ...state.cardio]);
  return { min: f && weekStart(f) < cur ? weekStart(f) : cur, max: addDays(cur, WEEK_DAYS * AHEAD_WEEKS) };
}
/** The Monday of the week This week shows: the one stepped to, while it is within its weeks, else this week's. */
export function weekShown(): string {
  const ws = ui.wkWs;
  const { min, max } = weekBounds();
  return typeof ws === 'string' && ws >= min && ws <= max ? ws : weekStart(today());
}
/** A week's dates in words, "Nov 3 to Nov 9", each with its year when it is not this one. */
function weekWords(ws: string): string {
  const t = today();
  return `${fmtDateFrom(ws, t)} to ${fmtDateFrom(addDays(ws, WEEK_DAYS - 1), t)}`;
}
/** The week's seven days, each in its one set of words (daySaid); a tap does what the calendar's day does. */
function weekDays(ws: string): TemplateResult {
  return html`<ul class="wkdays">${dayStates(ws, addDays(ws, WEEK_DAYS - 1), putFirst()).map(s => {
    const { d, at, due } = s,
      what = daySaid(s);
    const cls = [
      'wkday',
      s.done.length ? 'on' : '',
      s.done.length || s.cardio || due.length ? '' : 'none',
      at === 'today' ? 'today' : ''
    ]
      .filter(Boolean)
      .join(' ');
    const inner = html`<span class="wkday-d">${DAYS[dayOfWeek(d)]} ${dayOfMonth(d)}</span><span class="wkday-n">${what || NIL}</span>`;
    const label = `${fmtDateLong(d)}: ${what || 'nothing planned'}`;
    return html`<li><button type="button" class=${cls} data-act="dayOpen" data-date=${d} aria-label=${label}>${inner}</button></li>`;
  })}</ul>`;
}
/** Week or Month, and, for a week, ‹ and › to the week before and after. */
function weekHead(month: boolean, ws: string): TemplateResult {
  const { min, max } = weekBounds(),
    way = (v: string, label: string, off: boolean, sign: string): TemplateResult =>
      html`<button type="button" class="ib" data-act="wkStep" data-v=${v} aria-label=${label} ?disabled=${off}>${sign}</button>`;
  return html`<div class="row spread u-mb10"><div class="seg" role="group" aria-label="Show">${(
    ['week', 'month'] as const
  ).map(
    v =>
      html`<button type="button" data-act="wkView" data-v=${v} aria-pressed=${String((v === 'month') === month)} class=${(v === 'month') === month ? 'on' : nothing}>${v === 'month' ? 'Month' : 'Week'}</button>`
  )}</div>${
    month
      ? nothing
      : html`<div class="row">${way('-1', 'Week before', ws <= min, '‹')}${way('1', 'Week after', ws >= max, '›')}</div>`
  }</div>`;
}

/** What This Week holds: the month's calendar, or the week shown, day by day, and its numbers; for a week ahead, its days alone. */
function weekBody(w: WeekNow): Part {
  const month = monthView(),
    ws = weekShown(),
    cur = weekStart(today()),
    head = weekHead(month, ws);
  if (month) return html`${head}<div class="cal-inline">${calBody(calNow(), true)}</div>`;
  if (ws > cur) return html`${head}${weekDays(ws)}`;
  if (ws < cur) {
    const cardio = state.cardio.filter(c => c.date >= ws && c.date <= addDays(ws, WEEK_DAYS - 1));
    return html`${head}${weekDays(ws)}${weekNumbers({
      sets: IDX().weekHard[ws] || 0,
      cardioMin: cardio.reduce((a, c) => a + c.min, 0),
      cardioN: cardio.length,
      lifted: weekVolume(ws)
    })}`;
  }
  return html`${head}${weekDays(ws)}${w.weekly || freeMode() ? nothing : cycleStrip(w.R)}${weekNumbers({
    sets: w.got,
    planned: freeMode() || w.rest ? undefined : w.tgt,
    cardioMin: w.cardioMin,
    cardioN: w.cardioN,
    lifted: tonnageNow().now
  })}`;
}

/** This Week on Today: the week (or the month) and what it holds. */
export function weekCard(): TemplateResult {
  const w = weekStats(),
    body = weekBody(w),
    card = (title: string, sub: Part): TemplateResult => section({ sk: 'today:week', key: 'week', title, sub, body }),
    done = (n: number): string => count(n, 'workout');
  /* The title follows the view (V): This Week, or This Month (the month's name for another one) with its workouts. */
  if (monthView()) {
    const ym = calNow(),
      cur = monthOf(today());
    const n = Object.keys(dateIndex().byDate)
      .filter(d => monthOf(d) === ym)
      .reduce((a, d) => a + sessionsOn(d).length, 0);
    const title =
      ym === cur
        ? 'This Month'
        : new Date(ym + '-15T12:00:00').toLocaleDateString(undefined, { month: 'long', year: 'numeric' });
    // A month ahead counts what is planned in it.
    return card(title, ym > cur ? planWords(monthPlanned(ym)) : done(n));
  }
  const ws = weekShown(),
    cur = weekStart(today());
  // A week ahead: what is planned in it.
  if (ws > cur)
    return card(weekWords(ws), planWords(dayStates(ws, addDays(ws, WEEK_DAYS - 1)).filter(x => x.due.length).length));
  if (ws < cur) {
    /* Another week: its workouts against the plan it ended with, less its breaks (weekNeed, the count the streak and
       adherence read); with nothing to say what that was, or in a Freestyle week, its workouts alone, never against
       the routine as it is now. */
    const n = weekSessions(ws);
    if (isRestWeek(ws)) return card(weekWords(ws), n ? `Rest week, ${done(n)}` : 'Rest week');
    return card(weekWords(ws), weekRecorded(ws) == null ? done(n) : `${n} of ${done(weekNeed(ws))}`);
  }
  if (w.rest) return card('This Week', w.doneDays ? `Rest week, ${done(w.doneDays)}` : 'Rest week');
  if (freeMode()) return card('This Week', noLog() ? 'Nothing logged yet' : done(w.doneDays));
  if (noLog() || planWaits()) return card('This Week', `${done(w.planDays)} planned`);
  // The ring over it counts the week; the line says what is still to come in it, after today.
  const next = dayStates(cur, addDays(cur, WEEK_DAYS - 1), putFirst()).find(x => x.at === 'ahead' && x.due.length);
  if (!next) return card('This Week', `${w.doneDays} of ${done(w.planDays)}`);
  const when = whenWords(next.d);
  return card('This Week', `${next.due[0].name} ${when === 'tomorrow' ? when : `on ${when}`}`);
}

/* ---------- the pull-down ----------
   A finger drawn down from the week bar brings the month calendar out of the bar's bottom edge, its edge following
   the finger, with the bar in view above it and the page under it dimming as far as the pull has come (V,
   2026-11-12: it came down from the top of the screen over the bar, and that did not read as pulled from the bar).
   Let go past PULL.open and it stays open under the bar; short of it, it slides back into the bar and closes. Drawn
   back up, it slides into the bar and closes; a tap outside it, the bar included, closes it. It never opens from the
   bottom while the finger pulls down from the top (V had a pull like that removed on 2026-10-01). A tap on a day,
   and a sideways move, stay the bar's: the calendar comes only once the finger has gone PULL.start down and more
   down than sideways, and only with the page at its top: the bar scrolls with the page (V, 2026-11-12), so a drag
   down on it scrolled partly away is the page's scroll back up. */
/** The pull's distances in CSS pixels: how far down before it claims the touch from the page, how far before the
    calendar starts to come, and how far before letting go keeps it open. */
const PULL = { claim: 4, start: 12, open: 70 } as const;
/** The calendar sheet that came down from the top, if it is open. */
const topSheet = (): HTMLElement | null => {
  const el = document.querySelector('#modal .sheet.fromtop');
  return el instanceof HTMLElement ? el : null;
};
/** How long the sheet takes to slide into place or into the bar (the stylesheet's transition for .sheet.fromtop), and
    the time past that a sheet sliding into the bar waits for the slide's end before it closes all the same. */
const SLIDE = { ms: 220, spare: 60 } as const;
/** How far the sheet is out of the bar, 0 to 1, given to the layer it sits on, which dims the page by it. */
function pulled(sh: HTMLElement, p: number): void {
  const md = sh.parentElement;
  if (md) md.style.setProperty('--pull', String(Math.max(0, Math.min(1, p))));
}
/* The sheet sits just under the bar, and is moved up (y below 0) to be inside it: the part moved above the bar's
   bottom edge is cut off, so the calendar shows coming out of the bar, never over it. */
/** The sheet moved to follow the finger: out of the bar as it opens, or back into it as it closes. */
function follow(sh: HTMLElement, y: number): void {
  const h = sh.offsetHeight,
    up = Math.round(Math.max(-h, Math.min(0, y)));
  sh.classList.add('drag');
  sh.style.transform = `translateY(${up}px)`;
  sh.style.clipPath = `inset(${-up}px 0 0 0)`;
  pulled(sh, h ? 1 + up / h : 1);
}
/** The sheet let go: back to its place under the bar, or slid into the bar and closed. */
function settle(sh: HTMLElement, keep: boolean): void {
  sh.classList.remove('drag');
  if (keep) {
    sh.style.transform = '';
    sh.style.clipPath = '';
    pulled(sh, 1);
    return;
  }
  // With motion reduced nothing slides: it is gone at once.
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
    closeModal();
    return;
  }
  /* Going: the layer lets touches through to the page as it slides (the stylesheet), and the next pull closes it at
     once (pullStart), so neither a tap nor a pull waits for the slide. */
  const h = sh.offsetHeight;
  sh.classList.add('going');
  sh.style.transform = `translateY(${-h}px)`;
  sh.style.clipPath = `inset(${h}px 0 0 0)`;
  pulled(sh, 0);
  // Closed once it is inside the bar; by the clock as well, in case the slide's end is never told.
  let gone = false;
  const close = (): void => {
    if (gone) return;
    gone = true;
    if (topSheet() === sh) closeModal();
  };
  sh.addEventListener('transitionend', close, { once: true });
  setTimeout(close, SLIDE.ms + SLIDE.spare);
}
/** Adds the pull-down's listeners to the week bar, and the push-up's to the calendar it opens; run once at start. */
export function pullStart(): void {
  const bar = document.getElementById('wkbar');
  if (!bar) return;
  let y0 = 0,
    x0 = 0,
    dy = 0,
    live = false,
    on = false;
  bar.addEventListener(
    'touchstart',
    e => {
      const t = e.touches[0];
      // A calendar still sliding into the bar is as good as closed: a new pull takes its place.
      if (document.querySelector('#modal .sheet.fromtop.going')) closeModal();
      live = e.touches.length === 1 && !ui.modal && !!t && pageY() <= 0;
      on = false;
      dy = 0;
      if (t) {
        y0 = t.clientY;
        x0 = t.clientX;
      }
    },
    { passive: true }
  );
  bar.addEventListener(
    'touchmove',
    e => {
      const t = e.touches[0];
      if (!live || !t) return;
      dy = t.clientY - y0;
      const dx = t.clientX - x0;
      if (!on) {
        // Sideways, or up: the bar's own (a tap, the page's scroll); the pull is not started for this touch.
        if (Math.abs(dx) > PULL.start && Math.abs(dx) >= dy) live = false;
        /* Down, with the page at its top, is the pull's from PULL.claim: past the few pixels a tap's finger rolls as
           it lands, since an iPhone sends no click for a touch whose move the page claims, and before a phone starts
           its own scroll at about 10 px, which would bounce the page under the finger for the whole touch, the
           calendar moving over a page that moves too. Nothing is lost to the page, which has nothing above to
           scroll to. */
        if (live && dy >= PULL.claim && dy >= Math.abs(dx)) e.preventDefault();
        if (dy < PULL.start || Math.abs(dx) >= dy) return;
        on = true;
        // Where the bar ends, for the calendar to come out of it there.
        const md = document.getElementById('modal');
        const head = bar.closest('header');
        if (md && head) md.style.setProperty('--bar-b', `${Math.round(head.getBoundingClientRect().bottom)}px`);
        openModal({ kind: 'calendar', ym: monthOf(today()), top: true });
      }
      // The page must not scroll or bounce under the pull.
      e.preventDefault();
      const sh = topSheet();
      if (sh) follow(sh, dy - sh.offsetHeight);
    },
    { passive: false }
  );
  const end = (): void => {
    if (!live) return;
    live = false;
    if (!on) return;
    on = false;
    const sh = topSheet();
    if (sh) settle(sh, dy >= PULL.open);
  };
  bar.addEventListener('touchend', end);
  bar.addEventListener('touchcancel', end);
  // The calendar drawn back up closes it; a short push goes back. A tap on a day inside it is the calendar's own.
  let u0 = 0,
    up = 0,
    pushing = false;
  document.addEventListener(
    'touchstart',
    e => {
      const t = e.touches[0];
      const sh = topSheet();
      pushing = !!t && !!sh && e.touches.length === 1 && e.target instanceof Node && sh.contains(e.target);
      up = 0;
      if (t) u0 = t.clientY;
    },
    { passive: true }
  );
  document.addEventListener(
    'touchmove',
    e => {
      const t = e.touches[0];
      const sh = topSheet();
      if (!pushing || !t || !sh) return;
      up = t.clientY - u0;
      // Once moved, the sheet follows the finger both ways, never below its place.
      if (up < -PULL.start || sh.classList.contains('drag')) {
        e.preventDefault();
        follow(sh, Math.min(0, up));
      }
    },
    { passive: false }
  );
  // Let go anywhere, a sheet the push moved settles: closed when it ends PULL.open up, else back in place (brought back
  // down before letting go, it is not left moved up, its header off the screen).
  const done = (): void => {
    if (!pushing) return;
    pushing = false;
    const sh = topSheet();
    if (sh && sh.classList.contains('drag')) settle(sh, up > -PULL.open);
  };
  document.addEventListener('touchend', done);
  document.addEventListener('touchcancel', done);
}
