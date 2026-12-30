/* Today's card: the workout to do now, or what today was and what comes next. What it is about is decided once (due.ts
   cardIn); here it is drawn, with the one message Today has to say (notices.ts), the buttons, the streak under it, and
   the workout's lifts with what each asks. */

import { html, nothing } from 'lit-html';
import type { TemplateResult } from 'lit-html';
import type { Card } from './due';
import { PAUSE_ICON, PR_ICON, SUN_ART, SWAP_ICON } from './icons';
import { DAYS, dayLabel, daySets, lighterItem, planOn, ssLetters } from './routines';
import { fmtDate, fmtDayDate, repSpan, todayEye, whenWords, WEEKDAYS, workoutName } from './format';
import { spanDays } from './breaks';
import { count, dayOfWeek, pctOf, today } from './util';
import { APP_NAME } from './config';
import {
  activeRoutine,
  askLines,
  breakOn,
  brief,
  dayMinutes,
  deloadToday,
  easesBack,
  IDX,
  wasDue,
  pushes,
  shownEx,
  streakWhy,
  weekNeed,
  weekStats,
  weekStreak,
  spans,
  weekStart
} from './live';
import { bestSetLine, doneName, effTgt, noLog, planWaits, rirShow, setShort } from './display';
import { linesSaid } from './linewords';
import { noticePart, gapAsked } from './notices';
import { keptUntil, parkedHere } from './park';
import { awayFrom, state } from './store';
import { BACK_RIR, LIGHT_SHARE } from './formulas';
import { heroRing } from './week';
import { markup, minPart, section } from './view';
import type { Part } from './view';
import type { Ask, Brief } from './model';
import type { Day, Session } from './types';
import { setsDoneIn } from './setkinds';

/* ---------- what the card shows ---------- */

/** Whether the card holds a workout with lifts to preview. */
export const hasLifts = (c: Card): boolean => c.k === 'ready' && c.day.items.length > 0;

/** A day's lifts as Start begins them today: on a lighter day of a break, and for a lift easing back, at its lighter sets. */
function asStarted(day: Day): Day {
  const light = deloadToday();
  return {
    ...day,
    items: day.items.map(it => (light || easesBack(it.exId, { before: today() }) ? lighterItem(it) : it))
  };
}

/** A workout's size in a line: "4 exercises · 13 sets · ~75 min". */
const sizeLine = (day: Day): TemplateResult => {
  const as = asStarted(day);
  return html`${count(day.items.length, 'exercise')} · ${count(daySets(as), 'set')} · ${minPart(dayMinutes(as, false))}`;
};

/* ---------- its parts ---------- */

/** Sunset Coast's art at the foot of the card, when that style is on. */
const sunArt = (): Part => (state.settings.style === 'sunset' ? markup(SUN_ART) : nothing);

/** The card: its small line, its title, the line under it, the ring at the right, and what follows. */
function hero(
  c: { id?: string; eye: string; title: string; meta: Part; ring?: Part; day?: number; tip?: string },
  body: Part
): TemplateResult {
  return html`<section class="hero" id=${c.id ?? nothing} data-day=${c.day ?? nothing}>${sunArt()}<div class="hero-top"><div class="hero-t"><p class="eyebrow">${c.eye}</p><h2>${c.title}</h2>
<p class="muted small u-m0" data-tip=${c.tip ?? nothing}>${c.meta}</p></div>${c.ring ?? nothing}</div>${body}</section>`;
}
/** Change, and Take a Break, outlined in its colour while one is on. */
function changeRow(c: Card): TemplateResult {
  const b = breakOn(today());
  return html`<div class="row u-mt8"><button type="button" class="btn sm dd" data-act="startAltOpen" data-day=${c.di} data-free=${c.k === 'free' ? '1' : nothing} data-part=${c.part === 2 ? '2' : nothing}>${markup(SWAP_ICON)}Change</button><button type="button" class=${`btn sm dd${b ? ` on ${b.k === 'rest' ? 'k-rest' : 'k-deload'}` : ''}`} data-act="brkOpen" data-k=${b ? b.k : nothing}>${markup(PAUSE_ICON)}Take a Break</button></div>`;
}
/** The next workout, a line at the card's foot with a small Start Now; for one who follows no plan, a blank one. */
function nextPart(c: Card): Part {
  const n = c.next;
  if (n)
    return html`<div class="nxt"><div class="a"><i>Next, ${whenWords(n.d)}</i><b>${n.day.name}</b><span>${sizeLine(n.day)}</span></div><button type="button" class="btn sm" data-act="startSession" data-day=${n.di} data-part=${n.part === 2 ? '2' : nothing}>Start Now</button></div>`;
  if (c.k !== 'resting' || state.settings.todayStart !== 'free') return nothing;
  return html`<div class="nxt"><div class="a"><b>Freestyle</b><span>Add exercises as you go</span></div><button type="button" class="btn sm" data-act="startFree">Start Now</button></div>`;
}

/** The workout in progress the lifter stepped away from. */
function openCard(d: NonNullable<typeof state.draft>, c: Card): TemplateResult {
  const all = d.ex.flatMap(b => b.sets.filter(s => !s.warm)),
    done = all.filter(s => s.done).length;
  const kind = d.editingId ? 'Editing a Saved Workout' : d.past ? 'Past Workout' : 'Workout in Progress',
    // One left open from an earlier day names it.
    day = d.date === today() ? '' : ` · ${fmtDate(d.date)}`;
  return hero(
    {
      id: 'resumeCard',
      eye: kind + day,
      title: workoutName(d, ''),
      meta: `${done} of ${count(all.length, 'set')} done · saved as you go`,
      ring: heroRing(weekStats())
    },
    html`${noticePart(c)}<button type="button" class="btn primary fullw big" data-act="wkResume">Resume</button>`
  );
}
/** A workout set aside for an edit that has not come back by itself. */
const parkedCard = (c: Card): TemplateResult =>
  hero(
    {
      id: 'parkedCard',
      eye: 'Workout Set Aside',
      title: 'Your Workout in Progress',
      meta: `Set aside while you fixed an earlier one.${keptUntil()}`
    },
    html`${noticePart(c)}<button type="button" class="btn primary fullw big" data-act="parkBack">Bring It Back</button>`
  );

/** The small line over a workout to start: today, a lighter week, the day it was planned for. */
function readyEye(c: Card): string {
  const R = activeRoutine(),
    t = today(),
    light = breakOn(t);
  if (light?.k === 'deload') {
    const n = spanDays(light);
    return n > 1 ? `Deload Day ${spanDays({ from: light.from, to: t })} of ${n}` : 'Deload';
  }
  if (R.schedule !== 'weekly') return dayLabel(R, c.di);
  return c.di === dayOfWeek(t) || !wasDue(R, c.di) ? 'Today' : `Planned ${DAYS[c.di]}`;
}
/** A workout to start, or a day with none in it. */
function readyCard(c: Card): TemplateResult {
  const ready = c.k === 'ready';
  return hero(
    {
      eye: `${todayEye()} · ${readyEye(c)}`,
      title: c.day.name || 'Nothing Planned',
      meta: ready ? sizeLine(c.day) : c.day.rest ? 'Rest day' : 'No exercises planned',
      ring: heroRing(weekStats()),
      day: c.di,
      tip: `Routine: ${activeRoutine().name}`
    },
    html`${noticePart(c)}${
      ready
        ? html`<button type="button" class="btn fullw big primary" data-act="startSession" data-day=${c.di} data-part=${c.part === 2 ? '2' : nothing}>Start Workout</button>`
        : nothing
    }${changeRow(c)}`
  );
}
/** Freestyle, for one who follows no plan. */
function freeCard(c: Card): TemplateResult {
  const w = weekStats();
  return hero(
    {
      eye: todayEye(),
      title: 'Freestyle',
      meta: w.doneDays ? `${count(w.doneDays, 'workout')} this week` : 'Add exercises as you go',
      ring: heroRing(w)
    },
    html`${noticePart(c)}<button type="button" class="btn fullw big primary" data-act="startFree">Start Workout</button>${changeRow(c)}`
  );
}

/** The PRs of a workout, each lift once, with the set that made it. */
function prLines(done: readonly Session[]): TemplateResult[] {
  const ids = new Set(done.map(s => s.id)),
    prs = IDX().prs.filter(p => p.big && ids.has(p.sid));
  return [...new Map(prs.map(p => [p.exId, p])).values()].map(
    p =>
      html`<p class="prl"><span class="prb" role="img" aria-label="PR">${markup(PR_ICON)}</span>${doneName(done.find(s => s.id === p.sid)?.ex ?? [], p.exId, p)}, ${setShort(shownEx(p), p)}</p>`
  );
}
/** Today's workout done: what it was, the way to it, and what comes next. No big button: today is done. */
function doneCard(c: Card): TemplateResult {
  const { done } = c,
    sets = done.reduce((n, s) => n + setsDoneIn(s), 0),
    min = done.reduce((n, s) => n + (s.durMin || 0), 0),
    on = done[0]?.date ?? today();
  return hero(
    {
      eye: `${todayEye()} · ${on === today() ? 'Done' : `Done ${WEEKDAYS[dayOfWeek(on)]}`}`,
      title: done.map(s => workoutName(s)).join(', '),
      meta: `${count(sets, 'set')}${min ? ` · ${min} min` : ''}`,
      ring: heroRing(weekStats())
    },
    html`${noticePart(c)}${prLines(done)}<div class="row u-mt12"><button type="button" class="btn sm" data-act=${done.length > 1 ? 'dayOpen' : 'wkOpen'} data-date=${on} data-id=${done[0]?.id ?? nothing}>See Workout</button><button type="button" class="btn sm" data-act="startAltOpen" data-day=${c.di}>Train Again</button></div>${nextPart(c)}`
  );
}
/** Today's workout let go, or a rest day of the plan. */
function offCard(c: Card): TemplateResult {
  const gone = c.k === 'skipped';
  return hero(
    {
      eye: `${todayEye()} · ${gone ? 'Skipped' : 'Rest Day'}`,
      title: gone ? c.day.name : 'Rest',
      meta: gone ? "It won't count as missed" : 'Nothing planned today',
      ring: heroRing(weekStats())
    },
    html`${noticePart(c)}${changeRow(c)}${nextPart(c)}`
  );
}
/** A rest the lifter took: until when, and the ways to change it. */
function restingCard(c: Card): TemplateResult {
  const b = breakOn(today());
  return hero(
    {
      eye: `${todayEye()} · Resting`,
      title: 'Rest',
      meta: b && b.to > today() ? `Until ${fmtDayDate(b.to)}` : 'Today only',
      ring: heroRing(weekStats())
    },
    html`${noticePart(c)}<div class="row u-mt12">${endBreak()}<button type="button" class="btn sm" data-act="brkOpen" data-k="rest">Change Dates</button></div>${nextPart(c)}`
  );
}
/** The button that ends the break today is in. */
function endBreak(): Part {
  const b = breakOn(today());
  return b
    ? html`<button type="button" class="btn sm" data-act="brkEnd" data-go="end" data-k=${b.k} data-from=${b.from} data-to=${b.to}>End It Early</button>`
    : nothing;
}

/** Today's card. */
export function cardPart(c: Card): TemplateResult {
  // Stepped away from a workout, or one set aside: its card takes this one's place, so Today offers no second start.
  if (state.draft && awayFrom()) return openCard(state.draft, c);
  if (!state.draft && parkedHere()) return parkedCard(c);
  switch (c.k) {
    case 'done':
      return doneCard(c);
    case 'skipped':
    case 'rest':
      return offCard(c);
    case 'resting':
      return restingCard(c);
    case 'free':
      return freeCard(c);
    case 'ready':
    case 'empty':
      return readyCard(c);
  }
}

/* ---------- the streak ---------- */

/** Whether a rest has ended with no workout since: the first look back in, when what became of the streak is the question. */
function restedSince(): boolean {
  const last = state.sessions.reduce((d, x) => (x.date > d ? x.date : d), '');
  return spans().some(b => b.k === 'rest' && b.to < today() && b.to >= last);
}
/** What a week that already counts says: done, or counted with workouts of the plan still to come, where the plan is not held to yet. */
export const weekInSaid = (w: ReturnType<typeof weekStats>): string =>
  w.planDays > w.doneDays ? 'This week counts' : 'Done for the week';
/** The streak in words: how many weeks, and what keeps it going; null before the first workout, while a gap in the log is asked about, whose answer decides it, and with no streak for a lifter who turned Push Me to Progress off. */
export function streakSaid(): { weeks: number; title: string; line: string } | null {
  if (noLog() || gapAsked()) return null;
  const { weeks } = weekStreak();
  if (!weeks && !pushes()) return null;
  const why = streakWhy(),
    b = breakOn(today()),
    w = weekStats(),
    cur = weekStart(today()),
    // Against what the week asks, which is one workout until the plan is held to (weekNeed).
    more = Math.max(0, weekNeed(cur) - w.doneDays),
    // Its first week, all of the log so far: nothing was ever lost.
    first = !weeks && !state.sessions.some(x => !x.demo && x.date < cur);
  if (!weeks && planWaits()) return null;
  const kept = !!weeks && restedSince();
  const title = kept
    ? `Your ${weeks}-week streak is safe`
    : weeks
      ? `${weeks}-week streak`
      : first
        ? 'First week'
        : why && !why.open
          ? why.text
          : 'No streak yet';
  const line = why?.open
    ? why.text
    : b?.k === 'rest'
      ? 'Paused while you rest'
      : !more
        ? weekInSaid(w)
        : weeks
          ? `${count(more, 'more workout', 'more workouts')} this week for a ${weeks + 1}-week streak`
          : `${count(more, 'more workout', 'more workouts')} this week to start ${first ? 'your streak' : 'a new streak'}`;
  return { weeks, title, line };
}
/** The streak's line on Today (above): its number large, and with none the words alone, never a 0. */
export function streakPart(): Part {
  const s = streakSaid();
  return s
    ? html`<button type="button" class="strk" data-mkey="streak" data-act="rewardsOpen">${s.weeks ? html`<span class="n">${s.weeks}</span>` : nothing}<span class="a"><b>${s.title}</b><span>${s.line}</span></span><i class="go"></i></button>`
    : nothing;
}

/* ---------- the workout's lifts ---------- */

/** A lift's line in a list of a day's lifts: its name, its plan and its best set, its weight and what it is to give; a tap opens the lift. */
function liftRow(name: string, plan: string, ask: Brief, exId: string): TemplateResult {
  const best = bestSetLine(exId);
  return html`<button type="button" class="nav" data-act="liftOpen" data-ex=${exId}><span class="a"><b>${name}</b><span>${plan}${best ? html` · <span class="pvbest">${best}</span>` : nothing}</span></span><span class="v"><b>${ask.load}</b>${ask.hurt ? html`<span class="ij">${ask.need}</span>` : ask.need}</span></button>`;
}
/** The day's lifts as Start would ask them today, each in a line. */
export function liftRows(day: Day): TemplateResult[] {
  const letters = ssLetters(day.items),
    light = deloadToday();
  return day.items.map(it => {
    const ex = shownEx(it);
    // As of today, the day Start would log it on, so a lift already done today shows what the workout will.
    const { lines } = askLines(it.exId, planOn(day, it), { deload: light, before: today() });
    const plan = `${linesSaid(ex, lines, it.sp?.by, true)}${ex.perSide ? ' per side' : ''}${
      rirShow(ex) && lines.length === 1 ? `, ${effTgt(lines[0].plan.rir)}` : ''
    }${it.ss ? ` · Superset ${letters[it.ss]}` : ''}`;
    return liftRow(ex.name, plan, brief(ex, lines), it.exId);
  });
}
/** How far from failure to stop on the lifts done for the first time, by their plans. */
function sparePart(c: Card, asks: readonly { why: Ask['why'] }[]): string {
  const spare = c.day.items
    .filter((_, i) => /^(first|kin)$/.test(asks[i].why.k))
    .map(it => +planOn(c.day, it).rir || 0);
  const least = Math.min(...spare),
    most = Math.max(...spare),
    kept = least ? 'about ' + repSpan(least, most) : 'up to ' + most;
  return most
    ? `stop each set with ${kept} ${most === 1 ? 'rep' : 'reps'} to spare`
    : 'stop each set at your last good rep';
}
/** Workout Preview: every lift of the workout on the card. */
export function previewPart(c: Card): TemplateResult {
  const asks = c.day.items.map(
      it => askLines(it.exId, planOn(c.day, it), { deload: deloadToday(), before: today() }).lines[0].sg
    ),
    back = asks.some(a => a.why.k === 'back'),
    first = asks.some(a => a.why.k === 'first' || a.why.k === 'kin');
  return section({
    sk: 'today:session',
    key: 'session',
    title: 'Workout Preview',
    // Open, so today's weights are read with no tap; its line says what the workout holds once folded, as the card above does.
    def: true,
    sub: back
      ? `About ${pctOf(1 - LIGHT_SHARE)}% lighter today`
      : html`<span class="shut">${count(c.day.items.length, 'exercise')} · ${count(daySets(asStarted(c.day)), 'set')}</span>`,
    body: html`<div class="pvw">${liftRows(c.day)}${
      back
        ? html`<p class="small muted u-m8-0-0">Stop with ${count(BACK_RIR, 'rep')} to spare. Today's sets decide your next weights.</p>`
        : first
          ? html`<p class="small muted u-m8-0-0">Warm up before your first big lift.</p><p class="small muted u-m8-0-0">This time, ${sparePart(c, asks)}. After that, ${APP_NAME} picks your weights.</p>`
          : nothing
    }${breakOn(today())?.k === 'deload' ? html`<div class="row u-mt10">${endBreak()}</div>` : nothing}</div>`
  });
}
