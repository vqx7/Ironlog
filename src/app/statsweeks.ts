/* Stats' Consistency: how steady the training is. The planned workouts done lately, the streak, the last weeks day by
   day, this block beside the one before it, the weight lifted, and cardio where it is logged. */

import { html, nothing } from 'lit-html';
import type { TemplateResult } from 'lit-html';
import { daysFrom } from './routines';
import { fmtDate } from './format';
import { CHART_WEEKS, firstDate, rangeWeeks, weeksSpan } from './charts';
import { FULL_LOOK, LIGHTER_WEEK_TIP, STREAK_RULE, leftOutTxt } from './weeks';
import type { Block } from './weeks';
import { BLOCK_WEEKS, BLOCK_WEEKS_DEFAULT, blockWeeksKept } from './layout';
import {
  activeRoutine,
  adherence,
  appU,
  blocks,
  dayStates,
  freeMode,
  fullWeeks,
  lastLighterWeek,
  logBack,
  pushes,
  sortedSessions,
  streakWhy,
  weekFrom,
  weekStart,
  weekStats,
  weekStreak
} from './live';
import type { DayState } from './due';
import { daySaid, fmtBig, fmtDateLong, noLog, planWaits, tonnageNow } from './display';
import { bwLiftDone } from './bwnudge';
import { closeX } from './sheetsmisc';
import { state } from './store';
import { act } from './act';
import { closeModal, rerenderKeepScroll } from './page';
import { addDays, count, PERCENT, r1, SUNDAY, today, WEEK_DAYS } from './util';
import { chartsLoading, group, kv, pickRow, rangeChips, rangeKey, section, tap, tipButton } from './view';
import type { Part } from './view';

/** The weeks of days shown until a range is picked, this one last. */
const GRID_WEEKS = 4;
/** The weeks of cardio minutes shown. */
const CARDIO_WEEKS = 8;
/* How a bodyweight lift is counted, said once on Stats, under Weight Lifted, the one total they are in (V, 2026-12-15:
   the workout shows the sets as done, and only Stats, where totals are, says a share was applied). */
/** The line under Weight Lifted on how bodyweight lifts are counted, with what was used before the first weigh-in; nothing without such a lift logged. */
function bwSaid(): Part {
  if (!bwLiftDone()) return nothing;
  const first = firstDate(state.bodyweights);
  const said = !first
    ? 'Bodyweight lifts count only the weight you add until you log your bodyweight.'
    : `Bodyweight lifts count too: all of your bodyweight on pull-ups, chin-ups, and dips, and part of it on the rest.${bwLiftDone(first) ? ` Workouts before your first weigh-in, ${fmtDate(first)}, use that one.` : ''}`;
  return html`<p class="small muted u-m8-0-0">${said}</p>`;
}

/* ---------- the streak and the days ---------- */

/* A streak of 0, or one waiting on a workout left open, says why where it stands, with the way on a tap away: the open
   workout, or Take a Break on the day of the workout missed, as a rest day, which gives the week back. */
/** The streak, and why it is 0, with what gives it back. */
function streakPart(): Part {
  const { weeks, best } = weekStreak(),
    w = streakWhy(),
    said = weeks
      ? `${count(weeks, 'week')}${best > weeks ? `, best ${best}` : ', your best'}`
      : best
        ? `None now, best ${best}`
        : 'None yet';
  const go = !w
    ? nothing
    : w.open
      ? html` <button type="button" class="linkbtn tall" data-act="wkResume">Open It</button>`
      : w.day
        ? html` <button type="button" class="linkbtn tall" data-act="brkOpen" data-k="rest" data-d=${w.day}>It Was a Rest Day</button>`
        : nothing;
  return html`${kv('Streak', said)}${w ? html`<p class="small muted u-m0-0-8" id="skWhy">${w.text}.${go}</p>` : nothing}`;
}

/** A day of the grid: lifted, a rest taken, due ahead, or nothing; a day gone by opens its date. */
function dayCell(s: DayState): TemplateResult {
  const c = s.done.length ? 'y' : s.rest === 'taken' && s.at !== 'ahead' ? 'r' : s.due.length ? 'p' : '',
    said = `${fmtDateLong(s.d)}: ${daySaid(s) || 'nothing planned'}`,
    square = html`<i class=${s.at === 'today' ? `${c} now` : c}></i>`;
  return s.at === 'ahead'
    ? html`<span role="img" aria-label=${said}>${square}</span>`
    : html`<button type="button" aria-label=${`${said}. Open`} ${tap('dayOpen', { date: s.d })}>${square}</button>`;
}
/** The last weeks day by day, this week's workouts still to do outlined; the weeks by its chips, from the log's first. */
function gridPart(): Part {
  const first = sortedSessions()[0];
  if (!first) return nothing;
  const cur = weekStart(today()),
    log = weeksSpan(first.date, weekStart),
    n = Math.max(1, Math.min(log, rangeWeeks(rangeKey('heat'), GRID_WEEKS))),
    days = dayStates(addDays(cur, -WEEK_DAYS * (n - 1)), addDays(cur, SUNDAY)),
    weeks = Array.from({ length: n }, (_, i) => days.slice(i * WEEK_DAYS, (i + 1) * WEEK_DAYS));
  return html`<div class="cwk" role="group" aria-label="Your last weeks, day by day"><span></span>${daysFrom(weekFrom()).map(d => html`<b>${d[0]}</b>`)}${weeks.map(
    w => html`<span>${fmtDate(w[0].d)}</span>${w.map(dayCell)}`
  )}</div>${
    days.some(s => s.rest === 'taken' && s.at !== 'ahead' && !s.done.length)
      ? html`<p class="small muted u-m0-0-8">Dashed: a rest day.</p>`
      : nothing
  }${rangeChips('heat', log, GRID_WEEKS)}`;
}

/* When the last lighter week was, a fact about the training's rhythm, never a reminder that one is due. */
/** The last lighter week, rest week or week off, or how many full weeks have gone by with none. */
function lighterPart(): Part {
  const lw = lastLighterWeek();
  if (!lw) return nothing;
  const kind = lw.kind === 'rest' ? ', a rest week' : lw.kind === 'off' ? ', a week off' : '',
    full = fullWeeks();
  return kv(
    html`Last deload or rest week ${tipButton(LIGHTER_WEEK_TIP, 'Deload or rest week')}`,
    lw.weeks != null
      ? `${count(lw.weeks, 'week')} ago${kind}`
      : full >= FULL_LOOK
        ? `None in ${FULL_LOOK} weeks`
        : 'None lately'
  );
}

/* ---------- this block and the one before ---------- */

/** What a block is and what its averages count, behind the block length's i. */
const BLOCK_TIP = `A block is ${BLOCK_WEEKS_DEFAULT} weeks unless you pick another length, about how often lifters deload. Auto ends one at a deload, a rest week, or a missed week. Averages count only full weeks you trained, not deload weeks, rest weeks, or weeks with a break.`;
/** The workouts a block's average length needs. */
const TIMED_LEAST = 2;
/** A block's average workout in minutes, or nothing to say with too few timed. */
function blockMin(x: Block): string {
  const mins = state.sessions.filter(s => s.date >= x.from && s.date <= x.to).flatMap(s => s.durMin || []);
  return mins.length >= TIMED_LEAST ? `${Math.round(mins.reduce((a, m) => a + m, 0) / mins.length)} min` : '–';
}
/** A block's weeks missed and left out, in words; none is called missed with "Push Me to Progress" off. */
const blockLeft = (x: Block): string =>
  [x.missed && pushes() ? `${count(x.missed, 'week')} missed` : '', leftOutTxt(x.light, x.rest, x.brk)]
    .filter(Boolean)
    .join(' and ');

/* Side by side, never as a percentage: workouts and sets a week, the lifts with a PR and the average workout, in the
   block under way and the one before it (blocksIn); with none before it, this one alone. */
/** This Block vs Last: its dates and its figures, a dash for one with nothing to read. */
function blockPart(): Part {
  const b = blocks();
  if (!b)
    return html`<h4 class="gl">This Block</h4><p class="small muted u-m0">Fills in after your first full week.</p>`;
  const { now, last } = b,
    avg = (v: number | null): string => (v == null ? '–' : String(r1(v))),
    rows: readonly (readonly [string, (x: Block) => string])[] = [
      ['Workouts a week', x => avg(x.sess)],
      ['Weekly sets', x => avg(x.hard)],
      ['Lifts with a PR', x => String(x.prs)],
      ['Average workout', blockMin]
    ],
    span = (x: Block): string => `${fmtDate(x.from)} to ${x.to === today() ? 'now' : fmtDate(x.to)}`,
    notes = [blockLeft(now) && `This block: ${blockLeft(now)}.`, last && blockLeft(last) && `Last: ${blockLeft(last)}.`]
      .filter(Boolean)
      .join(' ');
  return html`<h4 class="gl" id="sub-block">${last ? 'This Block vs Last' : `This Block, Since ${fmtDate(now.from)}`}</h4>${
    last
      ? html`<table class="blkt"><thead><tr><th><span class="vh">Figure</span></th><th>${span(now)}</th><th>${span(last)}</th></tr></thead><tbody>${rows.map(
          ([l, of]) => html`<tr><th>${l}</th><td class="num">${of(now)}</td><td class="num">${of(last)}</td></tr>`
        )}</tbody></table>`
      : html`${rows.map(([l, of]) => kv(l, of(now)))}<p class="small muted u-m8-0-0">${logBack() ? 'No block before this one since your break.' : 'Shown beside the block before once there is one.'}</p>`
  }${notes ? html`<p class="small muted u-mt6">${notes}</p>` : nothing}`;
}
/** Block Length, to pick. */
export function blockLenSheet(): TemplateResult {
  const on = state.settings.blockWeeks ?? BLOCK_WEEKS_DEFAULT;
  return html`<div class="sheet" role="dialog" aria-modal="true" aria-labelledby="blH"><div class="sheet-h"><h3 id="blH">Block Length</h3>${closeX()}</div>
<p class="small muted u-m0-0-8">The weeks compared side by side. ${tipButton(BLOCK_TIP, 'About blocks')}</p>
${group(
  BLOCK_WEEKS.map(v =>
    pickRow(v === 'auto' ? 'Auto' : `${v} Weeks`, v === on, 'blockLenSet', {
      sub: v === 'auto' ? 'From one deload to the next' : undefined,
      data: { v }
    })
  )
)}</div>`;
}

/* ---------- weight lifted, and cardio ---------- */

/* Weight lifted is load times reps: it drops when loads go up and reps come down, so it is shown as what it is, week
   by week and by kind of lift, with this week beside the same point of last week, never as a percentage. */
/** Weight Lifted: this week so far beside last week, then the weekly chart. */
function liftedPart(): TemplateResult {
  const t = tonnageNow(),
    of = (v: number): string => `${fmtBig(v)} ${appU()}`;
  return html`<h4 class="gl" id="sub-load">Weight Lifted ${tipButton(
    "Weight times reps, without warm-ups. It can drop when you go heavier for fewer reps, so don't read it as progress on its own.",
    'About weight lifted'
  )}</h4>${kv('This week so far', of(t.now))}${kv('Same day last week', of(t.prev))}${kv('All of last week', of(t.prevFull))}${bwSaid()}${rangeChips('vol', weeksSpan(firstDate(state.sessions), weekStart), CHART_WEEKS)}<div class="chartbox"><canvas id="chVol"></canvas></div>${chartsLoading()}`;
}
/** Cardio and mobility, minutes a week, where any is logged. */
function cardioPart(): Part {
  if (!state.cardio.length) return nothing;
  const cur = weekStart(today()),
    n = Math.min(CARDIO_WEEKS, weeksSpan(firstDate(state.cardio), weekStart)),
    rows = Array.from({ length: n }, (_, i) => addDays(cur, -WEEK_DAYS * (n - 1 - i))).map(ws => ({
      ws,
      min: state.cardio.filter(c => c.date >= ws && c.date <= addDays(ws, SUNDAY)).reduce((a, c) => a + c.min, 0)
    })),
    most = Math.max(1, ...rows.map(r => r.min));
  return html`<h4 class="gl">Cardio and Mobility</h4><p class="small muted u-m0-0-6">Minutes a week.</p>${rows.map(
    r =>
      html`<div class="mrow"><span>${r.ws === cur ? 'This week' : fmtDate(r.ws)}</span><div class="band"><div class="fill in" style=${`width:${(r.min / most) * PERCENT}%`}></div></div><span class="r num">${r.min}<span class="muted small"> min</span></span></div>`
  )}`;
}

/* ---------- the section ---------- */

/** What stands beside Consistency's title: the planned workouts done over the last full weeks, or the best streak where none are planned. */
function foldSaid(): Part {
  if (noLog()) return 'Nothing logged yet';
  const w = weekStats(),
    { weeks, best } = weekStreak();
  return [
    w.planDays > 0 && !freeMode() && !planWaits()
      ? `${w.doneDays} of ${w.planDays} this week`
      : `${w.doneDays} this week`,
    weeks ? `${weeks}-week streak` : best ? `best streak ${count(best, 'week')}` : ''
  ]
    .filter(Boolean)
    .join(' · ');
}
/** The planned workouts done over the last full weeks, out of how many while the app pushes. */
function plannedPart(): Part {
  const { weeks, done, need } = adherence(),
    planned = !freeMode() && activeRoutine().days.some(d => !d.rest);
  return planned && weeks && need > 0
    ? kv(
        `Planned workouts, ${count(weeks, 'week')}`,
        pushes() ? `${Math.round(done)} of ${Math.round(need)}` : `${Math.round(done)} done`
      )
    : nothing;
}
/** Consistency. */
export function consistencySec(): TemplateResult {
  return section({
    sk: 'dash:consistency',
    key: 'consistency',
    id: 'sec-consistency',
    title: 'Consistency',
    sub: foldSaid(),
    help: 'sec-consistency',
    helpBody: STREAK_RULE,
    body: noLog()
      ? html`<p class="muted u-m0">Fills in with your first workout.</p>`
      : html`${gridPart()}${plannedPart()}${streakPart()}${lighterPart()}${blockPart()}${liftedPart()}${cardioPart()}<div class="row u-mt10"><button type="button" class="btn sm" data-act="calOpen">Calendar</button><button type="button" class="btn sm dd" data-act="blockLenOpen">Block Length</button></div>`
  });
}

/** Picks the block length: a setting, so it is kept and synced; the default is kept absent. */
export function blockLenPick(v: string | undefined): void {
  const k = blockWeeksKept(v === 'auto' ? 'auto' : +(v ?? NaN));
  closeModal();
  act(
    () => {
      if (k !== undefined) state.settings.blockWeeks = k;
      else delete state.settings.blockWeeks;
    },
    { core: true }
  );
  rerenderKeepScroll();
}
