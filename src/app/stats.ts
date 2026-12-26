/* Stats: what the log says, answer first. It opens with three tiles (this week's workouts, the streak, the lifts that
   set a PR) and the coach's one change, then a section a question: what to work toward, which lifts are moving up and
   which muscles are weak spots, the records, whether each muscle gets enough, how steady the training is, and the
   body. Every number is read from the analytics the other screens read (IDX, the weekly averages, the coach), so a
   tile and the section under it cannot disagree; this module only decides what to say and draws it. The charts are
   drawn after the screen, from graphs.ts. */

import { html, nothing } from 'lit-html';
import type { TemplateResult } from 'lit-html';
import { live } from 'lit-html/directives/live.js';
import { MEAS, ML, MUSCLES, injLabel, isCompound, loadMode, noE1 } from './library';
import { daysFrom } from './routines';
import {
  GROW_PCT,
  TREND_MIN,
  TREND_WEEKS,
  FLAT_PCT_WEEK,
  BEST_WEEKS,
  STALL,
  DAY_SWING_PCT,
  TAPE_WEEKS,
  RECENT_DAYS,
  RECENT_WEEKS,
  REP_PR_SHARE,
  lighterSets
} from './formulas';
import { fmtDate, repSpan } from './format';
import { RANGES, firstDate, rangeWeeks, weeksSpan, CHART_WEEKS, HALF_YEAR_WEEKS } from './charts';
import { goalGap, goalOk } from './goals';
import { trendEnds, trendScope, trendW, ENDS_PAIRED_FROM } from './trend';
import { estInLoad, loadNote } from './loads';
import { prName } from './prs';
import { sessionTag, sessionWord } from './analytics';
import { AVG_WEEKS, LIGHTER_WEEK_TIP, ON_PLAN_TIP, avgWeeksTxt, leftOutTxt } from './weeks';
import { FALL_WHY, STALL_WHY, musTrend } from './coach';
import { askLine, whyTarget } from './session';
import { REGION_KEY, prefSet } from './storage';
import { BLOCK_WEEKS, BLOCK_WEEKS_DEFAULT, REGION_WKS, blockWeeksKept } from './layout';
import { act } from './act';
import {
  addDays,
  andList,
  daysBetween,
  r1,
  today,
  upFirst,
  WEEK_DAYS,
  SUNDAY,
  PERCENT,
  HUNDREDTHS,
  pctOf
} from './util';
import {
  activeRoutine,
  allTimeBests,
  avgWeeks,
  appU,
  avgWait,
  bandOf,
  askFor,
  blocks,
  bodyU,
  breakOn,
  bwAt,
  bwRef,
  coach,
  dateIndex,
  deloadToday,
  easierText,
  EX,
  exName,
  fmtBody,
  freeMode,
  hasTarget,
  IDX,
  injuredSet,
  lastLighterWeek,
  liftsMoving,
  liftU,
  listLabel,
  logBack,
  muscleStatus,
  planFor,
  saidLoad,
  sinceBack,
  sortedSessions,
  stallWords,
  stuckNext,
  streakWhy,
  adherence,
  weekFrom,
  weekStart,
  weekStats,
  weekStreak,
  withinReach,
  holds,
  pushes,
  shortMuscles
} from './live';
import { raisesLoad } from './engine';
import type { Suggestion } from './model';
import { state, ui } from './store';
import {
  LU,
  bestSet,
  liftsWithPR,
  liftWord,
  onTarget,
  bwRate,
  bwWeekTxt,
  fmtBig,
  fmtDateLong,
  fmtE,
  goalState,
  goalWords,
  heightTxt,
  lenD,
  loadColWord,
  measAt,
  noLog,
  prSet,
  recent4w,
  regionSrc,
  regionWk,
  tonnageNow,
  setShort,
  sizeRows,
  sizeWhat,
  topSetPt,
  nextDueWith
} from './display';
import { volumeRows } from './plan';
import { pageTitle, helpButton, howText, section, slotted, sparkPoints, subsection, tabFoot, tipButton } from './view';
import type { Field } from './view';
import type { Part } from './view';
import type { ExPoint, Idx, Pr, Score } from './model';
import type { Block } from './weeks';
import { rangeKey } from './graphs';
import { rerenderKeepScroll } from './page';
import { rirOff } from './effort';

/** The smallest change the percentages show (one decimal): a likely range narrower than it is not said. */
const PCT_SHOWN = 0.1;
/** A change and a weekly rate pointing different ways are explained once the change is past DISAGREE_PCT percent and the rate past flat. */
const DISAGREE_PCT = 0.5;
/** The bests listed before All, and the sessions in a lift's table. */
const BESTS_SHOWN = 6,
  EX_ROWS = 8;
/** A tape change under this many centimetres is within what a tape repeats to (typical minimum detectable change 5 to 15 mm): about 1 cm on a limb or the neck, 1.5 on the chest. */
const TAPE_NOISE_CM = { chest: 1.5, other: 1 } as const;
/* How a bodyweight lift is counted, said once on Stats, under All-Time Bests when it lists one (V, 2026-12-15: the
   workout shows the sets as done, and only Stats, where totals are, says a share was applied). */
const BW_SAID =
  'Totals on bodyweight lifts count all of your bodyweight on pull-ups, chin-ups, and dips, and a share of it on the others.';
/** A bodyweight rate within this many points of its goal a week is on track. */
const BW_GOAL_TOL = 0.15;
/** Waist to height: under WHTR[0] healthy, under WHTR[1] increased risk, else high (NICE 2022). */
const WHTR = [0.5, 0.6] as const;
/** The waist to height bands as copy says them, each band's edge written by `f`, after `under` (its first word, as the sentence needs it); the top of the middle band is the last ratio shown under WHTR[1], at the two decimals shown. */
export function whtrBands(f: (x: number) => string, under = 'under'): string {
  return `${under} ${f(WHTR[0])} healthy, ${f(WHTR[0])} to ${(WHTR[1] - 1 / HUNDREDTHS).toFixed(2)} increased, ${f(WHTR[1])} or more high`;
}
/** Under this share of recent sets with an RIR, Muscles says how much is assumed. */
const RIR_COVER_PCT = 70;
/* ---------- the parts more than one section, or another screen, reads ---------- */

/* One fact about the page, not one for each of the five charts: shown once
   a draw, and the later calls draw nothing. */
let chartNoticeUsed = false;
function chartFallback(): Part {
  if ((window.__libs && window.__libs.chart) || chartNoticeUsed) return nothing;
  chartNoticeUsed = true;
  return html`<p class="small muted">Charts are loading. Every number here works without them.</p>`;
}

/* Range chips, shown only once there is more history than the first window. */
function rangeChips(id: string, n: number, base?: number, def?: string): Part {
  const b = base || CHART_WEEKS;
  if (n <= b) return nothing;
  const cur = rangeKey(id, def);
  const opts: [string, string][] = [['base', `${b} wk`]];
  if (n > HALF_YEAR_WEEKS && b < HALF_YEAR_WEEKS) opts.push(['6m', '6 mo']);
  opts.push(['all', 'All']);
  return html`<div class="chips rng" role="group" aria-label="Range">${opts.map(
    ([k, l]) =>
      html`<button class=${cur === k ? 'chip on' : 'chip '} data-act="chartRange" data-id=${id} data-v=${k} aria-pressed=${String(cur === k)}>${l}</button>`
  )}</div>`;
}

/* A lift's change said in what was lifted, from the two sessions its trend
   compares (trendEnds). On an estInLoad lift whose two sessions both have a
   1RM estimate it is the change in that estimate, the number its chart and
   table show; otherwise the top set at each end. A number is shown only when
   it points the same way as the word: the word follows the trend, which
   averages every working set, while one top set or one best estimate can go
   the other way (not "Up over 4 weeks: 35×13 to 35×12"). Sets past
   12 reps to failure have no 1RM estimate (Epley reads them only for
   direction), so such a lift shows its top sets (not a leg press at 16 reps
   read "up about 47 lb" for 30 lb more on the sled). */
function liftChange(exId: string, dir: string, ow: string): string {
  const I = IDX();
  const ex = EX(exId);
  const w = trendW(trendScope(I.byEx[exId] || [], I.anchor));
  if (w.length < TREND_MIN.sessions) return `${dir} ${ow}`;
  const { first, last } = trendEnds(w);
  const up = /up/i.test(dir);
  const agrees = (d: number): boolean => (up ? d > 0 : d < 0);
  if (estInLoad(ex) && first.best != null && last.best != null) {
    const d = last.best - first.best;
    const t = fmtE(ex, Math.abs(d));
    return agrees(d) && +t > 0 ? `Est. 1RM ${dir.toLowerCase()} about ${t} ${liftU(ex)} ${ow}` : `${dir} ${ow}`;
  }
  const a = topSetPt(ex, first),
    b = topSetPt(ex, last);
  return agrees(b.v - a.v) && a.txt !== b.txt ? `${dir} ${ow}: ${a.txt} to ${b.txt}` : `${dir} ${ow}`;
}

/* One line with the verdict and what to do; the numbers behind it (rates,
   ranges, sessions, how it was read) sit behind an i (V: no walls of
   text). The tiles under it already show the best, the change and the rate. */
/** A lift's headline on Stats: what its trend says and what to do, the numbers behind an i. */
export function exHeadline(exId: string): Part {
  const I = IDX();
  const st = I.exStats[exId];
  if (!st) return '';
  const ex = EX(exId);
  const be = (allTimeBests(exId) || { est: null }).est;
  const line = (t: string, tip?: string): TemplateResult =>
    html`<p class="headline">${t}${tip ? html` ${tipButton(tip, 'About this')}` : nothing}</p>`;
  // A lift weeks off says so instead of a trend from before the break.
  if (!st.fresh && st.last && st.last.date) {
    const wk = Math.max(1, Math.round(daysBetween(st.last.date, today()) / WEEK_DAYS));
    return line(
      `Last done ${fmtDate(st.last.date)}, ${wk} week${wk === 1 ? '' : 's'} ago. Its trend picks up again after a few sessions.`
    );
  }
  if (ex.timed) {
    const best = bestSet(exId);
    return line(
      `${best ? `Best hold ${setShort(ex, best)}. ` : ''}${st.stalled ? `No longer hold or more load in ${STALL.noProgress} sessions: try a harder variation or add load.` : 'Progress is longer holds or more load.'}`
    );
  }
  if (noE1(ex)) {
    const best = bestSet(exId);
    return line(
      `${best ? `Best set ${setShort(ex, best)}. ` : ''}${st.stalled ? `No rep or load PR in the last ${STALL.noProgress} sessions.` : 'Progress is reps and added load.'}`,
      'No 1RM is estimated for a lift that turns about a joint.'
    );
  }
  const bw = state.bodyweights.length ? bwAt(today()) : null;
  const parts: string[] = [];
  const more: string[] = [];
  const sg = (v: number): string => (v >= 0 ? '+' : '') + r1(v) + '%';
  const ns = `${st.wN} session${st.wN === 1 ? '' : 's'}`;
  // The range named when it trains in more than one.
  const ow = `over ${st.spanW || TREND_WEEKS} weeks${st.rrIn ? ` in the ${repSpan(st.rrIn[0], st.rrIn[1])} range` : ''}`;
  /* The percentages are behind the i (V asked whether they help: a lifter
     acts on loads and reps, so the line says those and the i keeps the
     change and the rate for anyone who wants them). A range only when it says
     something: perfectly steady numbers give one of zero width. */
  if (st.pct != null) more.push(`Change ${sg(st.pct)} ${ow}.`);
  if (st.slope != null)
    more.push(
      st.pLo != null && st.pHi != null && st.pHi - st.pLo >= PCT_SHOWN
        ? `About ${sg(st.slope)} a week (likely ${sg(st.pLo)} to ${sg(st.pHi)}), from ${ns}.`
        : `About ${sg(st.slope)} a week, from ${ns}.`
    );
  if (!st.useAdj)
    more.push(
      rirOff()
        ? 'Read from loads and reps.'
        : 'Read from loads and reps; RIR is left out of the trend until it is rated on most sets.'
    );
  /* The change compares the ends; the rate fits every session. When they point
     different ways the reason sits behind the i, not as a line on screen (V: the old note "Change and trend disagree" was confusing on its own). */
  if (
    st.pct != null &&
    st.slope != null &&
    st.pct > 0 !== st.slope > 0 &&
    Math.abs(st.pct) > DISAGREE_PCT &&
    Math.abs(st.slope) > FLAT_PCT_WEEK
  )
    more.push(
      `The change (${sg(st.pct)}) compares ${st.wN >= ENDS_PAIRED_FROM ? 'the better of your first two sessions with the better of your last two' : 'your first and last sessions'}; the weekly rate fits a line through all of them. They point different ways when one unusual session sits at an end, so the rate is the better guide.`
    );
  if (st.stalled) {
    // What comes next is the lift's own target, as on the Coach.
    const { top, next } = stuckNext(exId);
    const at = top ? 'at the top of the range' : stallWords(exId);
    /* The span the stall test read, and its rule in the coach's words (not a fixed "Stalled for 3 weeks" said of a lift flat for ten). */
    parts.push(
      next === 'load'
        ? `Stalled ${at}: due a step up. The session's target says how.`
        : `Stalled ${at}. ${!top ? 'Try another rep range or a variation.' : next === 'reps' ? 'Next: more reps.' : ''}`.trim()
    );
    more.push(STALL_WHY);
  } else if (st.pct == null)
    // (not said of pull-ups with 8 sessions and no weigh-in)
    parts.push(
      ex.bw && !((bwRef() ?? 0) > 0)
        ? 'A trend needs a weigh-in: a bodyweight lift is read at your bodyweight.'
        : `A trend needs ${TREND_MIN.sessions} sessions spread over ${TREND_MIN.days / WEEK_DAYS} weeks.`
    );
  else if (st.moving) parts.push(`${liftChange(exId, 'Up', ow)}.`);
  else if (st.falling)
    parts.push(`${liftChange(exId, 'Down', ow)}.${holds(exId) ? '' : ' Look at recovery before adding work.'}`);
  else if (st.holdRR.length || st.quietRR.length) {
    // One range down, another not (V).
    const rs = (a: readonly [number, number][]): string =>
      `the ${andList(a.map(r => repSpan(r[0], r[1])))} range${a.length > 1 ? 's' : ''}`;
    parts.push(
      `${liftChange(exId, 'Down', ow)}${st.holdRR.length ? `; not in ${rs(st.holdRR)}` : ''}${st.quietRR.length ? `; too few sessions in ${rs(st.quietRR)} to tell` : ''}.`
    );
    more.push(FALL_WHY);
  } else if (st.pLo != null && st.pHi != null && (st.pLo > 0 || st.pHi < 0)) {
    /* A small change the interval still puts on one side of zero is said as
       slow, not as "no clear change" next to a range that excludes 0. */
    parts.push(
      st.pct > 0 === st.pLo > 0
        ? `${liftChange(exId, st.pLo > 0 ? 'Slowly up' : 'Slowly down', ow)}.`
        : `Slowly ${st.pLo > 0 ? 'up' : 'down'} ${ow}.`
    );
    more.push(`Under the ${GROW_PCT}% that counts as ${st.pLo > 0 ? 'moving' : 'falling'}.`);
  } else if (st.loadUp) {
    parts.push('Heavier load, reps still in your range.');
    more.push(
      'At different reps the 1RM formulas disagree by more than this change, so a dip in the estimate is not read as a fall.'
    );
  } else {
    parts.push('No clear change yet.');
    more.push(`Day to day swings of ${DAY_SWING_PCT[0]} to ${DAY_SWING_PCT[1]}% hide small changes.`);
  }
  if (st.capped) parts.push('At the heaviest load available: progress counts in reps.');
  /* A 1RM is stated for compound lifts only: a "42 lb 1RM" on a
     lateral raise means nothing anyone would lift. */
  if (be && isCompound(ex) && bw && !ex.bw && loadMode(ex) === 'total')
    parts.push(`${(be.v / bw).toFixed(2)}× bodyweight.`);
  if (!(be && isCompound(ex))) {
    const bs = bestSet(exId);
    if (bs) parts.unshift(`Best set ${setShort(ex, bs)}.`);
  }
  return line(parts.join(' '), more.join(' '));
}

/** A muscle's line in Muscles' Week by Week: its hard sets a week against its target, and its strength trend. */
function muscleHeadline(m: string): TemplateResult {
  const I = IDX();
  // The weeks Muscles reads, so this line and the muscle's bar above it agree.
  const avg = avgWeeks(regionWk());
  const [lo, hi] = bandOf(m);
  const sc = I.scores.find(x => x.m === m);
  const parts: string[] = [];
  // A muscle with no target has none to be above or below (the one rule, hasTargetIn).
  const tr = !hasTarget(m);
  // The status every screen reads (muscleStatus): on plan is said, with why behind an i.
  const st = avg ? (muscleStatus(avg)[m] || { st: null }).st : null;
  if (avg) {
    const v = avg[m] || 0;
    parts.push(
      tr
        ? `${r1(v)} hard sets a week. Tracked only: no target.`
        : `${r1(v)} hard sets a week, ${st === 'under' || st === 'plan' ? `${r1(lo - v)} below` : st === 'over' ? `${r1(v - hi)} above` : 'inside'} your ${lo} to ${hi} target${st === 'plan' ? ', on plan' : ''}.`
    );
  } else {
    // With no average yet, what brings one, as the coach says it (avgWait).
    const w = avgWait();
    parts.push(
      tr
        ? 'Tracked only: counted and shown, with no target.'
        : `Target ${lo} to ${hi} hard sets a week. ${w.lead}Compare against it after ${w.after}.`
    );
  }
  if (sc)
    parts.push(
      `${musTrend(sc)}${sc.indirect ? ', read from exercises that train it indirectly' : ''}${sc.label === 'lagging' ? ', one to watch' : ''}.`
    );
  return html`<p class="headline"><b>${ML[m]}.</b> ${parts.join(' ')}${st === 'plan' ? html` ${tipButton(ON_PLAN_TIP, 'On plan')}` : nothing}</p>`;
}

/* ---------- Muscles: one muscle week by week ---------- */

/* Muscles' Week by Week: one muscle over time against its target. */
function trendBody(): TemplateResult {
  const f = firstDate(state.sessions);
  return html`<div class="card"><p class="small muted u-m0-0-4">${rirOff() ? 'Hard sets a week: every working set.' : 'Hard sets a week. Solid: RIR logged. Faded: RIR blank, counted as hard.'}</p><select data-bind="dashMuscle">${MUSCLES.map(
    ([k, l]) => html`<option value=${k} .selected=${live(ui.dashMuscle === k)}>${l}</option>`
  )}</select>${muscleHeadline(ui.dashMuscle)}${f ? html`${rangeChips('muscle', weeksSpan(f, weekStart), CHART_WEEKS)}<div class="chartbox"><canvas id="chMuscle"></canvas></div>${chartFallback()}` : html`<p class="small muted">Log a session to start this chart.</p>`}</div>`;
}

/* ---------- Lifts ---------- */

/** What a lift is asked next, as Today asks it, on the plan of the next day due that has it; none on an archived lift
    (V: guide how to progress rather than predict where it lands). */
function nextAsk(exId: string): Suggestion | null {
  // EX() reads a deleted exercise as archived, so this covers both.
  if (EX(exId).archived) return null;
  // The plan of the next day due that has this lift: one lift on a heavy and a light day has two targets.
  const R = activeRoutine();
  // The next training day due that has the lift, in the order Today offers the days (display.ts nextDueWith).
  const d = nextDueWith(R, exId);
  const plan = d ? planFor(exId, R, d.id) : planFor(exId, R);
  const deload = deloadToday();
  return askFor(exId, deload ? { ...plan, sets: lighterSets(+plan.sets) } : plan, { deload }).sg;
}
/** The line that says it. A lift that starts as a first session does (never done, or fresh after a long break) has none. */
function nextLine(sg: Suggestion | null): Part {
  if (!sg || !(sg.target || sg.last)) return '';
  const why = sg.target ? whyTarget(sg) : '';
  return html`<p class="small u-m6-0-0" id="nextLine"><b>Next Session</b>: ${askLine(sg)}${why ? html` ${tipButton(why, 'Why this target')}` : nothing}</p>`;
}

/** A lift's goal on Stats: where it stands and a way to change it, or a way to set one. */
export function goalLine(exId: string): Part {
  const ex = EX(exId);
  if (!goalOk(ex)) return '';
  if (!ex.goal)
    return html`<p class="small u-m6-0-0"><button class="linkbtn tall" data-act="goalOpen" data-ex=${exId}>Set a Goal</button></p>`;
  const s = goalState(exId);
  if (!s) return '';
  const gw = goalWords(ex, ex.goal);
  const gap = s.cur != null ? fmtE(ex, goalGap({ g: s.g, cur: s.cur })) : '';
  const what = s.hit
    ? `reached ${fmtDate(s.hit)}`
    : s.noBw
      ? 'add a weigh-in to see how close'
      : s.pct == null
        ? `no sets in the last ${BEST_WEEKS} weeks`
        : s.pct >= PERCENT
          ? 'within reach'
          : `${Math.floor(s.pct)}% there${estInLoad(ex) && +gap > 0 ? `, about ${gap} ${liftU(ex)} to go` : ''}`;
  const tip = s.hit
    ? 'Reached: a working set at that load or more, for those reps or more.'
    : s.pct != null && s.pct >= PERCENT
      ? `Your best estimate from the last ${BEST_WEEKS} weeks says ${gw} done to failure is in you now. It counts as reached once a working set matches it.`
      : `Your best estimate from the last ${BEST_WEEKS} weeks against what ${gw} takes done to failure. Your session targets are the steps toward it.`;
  return html`<p class="small u-m6-0-0" id="goalLine"><b>Goal ${gw}</b>: ${what} ${tipButton(tip, 'About this goal')} <button class="linkbtn tall" data-act="goalOpen" data-ex=${exId}>Change</button></p>`;
}

/* bwAt() falls back to the earliest logged bodyweight for any date before that
   entry, because dropping those sets would erase the trend entirely. That is a
   defensible estimate but it is still a number from the future, so say so
   rather than letting it pass as measured. */
function bwBackfillNote(exId: string): Part {
  const ex = EX(exId);
  if (!ex.bw || !state.bodyweights.length) return '';
  let first: string | null = null;
  for (const b of state.bodyweights) if (!first || b.date < first) first = b.date;
  if (!first) return '';
  const f = first;
  const n = (IDX().byEx[exId] || []).filter(x => x.date < f).length;
  if (!n) return '';
  return html`<p class="small u-cyellow_mt6">${n} session${n === 1 ? '' : 's'} here predate your first bodyweight entry (${fmtDate(f)}), so ${n === 1 ? 'it uses' : 'they use'} that weight as an estimate rather than a measurement.</p>`;
}

/** All-time bests: each lift's best estimate and heaviest set, its rep bests a tap away, and how many lifts it lists. */
export function bestsBoard(): { n: number; html: TemplateResult } {
  const I = IDX();
  const rows = Object.keys(I.byEx)
    .map(id => allTimeBests(id))
    .flatMap(r => (r ? [r] : []))
    // Newest record first, then by name (a lift with no dated record compares equal, as before).
    .sort((a, b) => {
      const x = a.last,
        y = b.last;
      return x != null && y != null && x !== y ? (x < y ? 1 : -1) : a.ex.name.localeCompare(b.ex.name);
    });
  // Add an old best: a best from before this app, or from a gap in the log, one set on its date.
  const oldBest = html`<p class="u-m8-0-0"><button class="linkbtn u-minh44" data-act="oldBestOpen">Add a Best from Before</button></p>`;
  if (!rows.length)
    return { n: 0, html: html`<p class="muted">Your bests appear here after your first session.</p>${oldBest}` };
  // A bodyweight lift's estimate includes the body, so it says total; its sets read BW+x.
  const u = (ex: { bw?: boolean | undefined; unit?: 'kg' | 'lb' | undefined }): string =>
    ' ' + liftU(ex) + (ex.bw ? ' total' : '');
  // The newest BESTS_SHOWN first; the rest one tap away, so the list stays short on a phone.
  const shown = ui.bestsAll ? rows : rows.slice(0, BESTS_SHOWN);
  return {
    n: rows.length,
    html: html`<div class="bests">${shown.map(r => {
      const ex = r.ex;
      /* Each best carries its own date: one date at the end, the newest
         record of any kind, read as the date of the heaviest set. A 1RM is shown
         for compound lifts only. */
      const est = r.est && isCompound(ex) ? r.est : null;
      // A record's date says its year when it is not this one (an old best from 2016 is not this March 1).
      const when = fmtDate;
      const line = (
        e: { v: number; date: string } | null,
        h: { p: Pick<ExPoint, 'w' | 'r' | 'u'>; date: string } | null
      ): string =>
        [
          e ? `best est ${fmtE(ex, e.v)}${u(ex)}${loadNote(ex)}, ${when(e.date)}` : '',
          h ? `heaviest ${setShort(ex, h.p)}${loadNote(ex)}, ${when(h.date)}` : ''
        ]
          .filter(Boolean)
          .join(' · ');
      const top = line(est, r.heavy);
      /* Back after a long break with a best ever from before it, the best since you came back is shown
         beside it, so the old number stays on record and the new ones show as they come. */
      const b = sinceBack(ex.id);
      const older = !!b && ((!!r.heavy && r.heavy.date < b.from) || (!!est && est.date < b.from));
      const since = b && older ? line(b.est && isCompound(ex) ? b.est : null, b.heavy) : '';
      return html`<details class="bx" data-ex=${ex.id}><summary><span class="bn">${ex.name}</span><span class="bs">${since ? `All time: ${top}` : top}</span>${
        since && b ? html`<span class="bs">Since you came back on ${when(b.from)}: ${since}</span>` : nothing
      }</summary>
    ${est ? html`<p class="small u-m0-0-6">Best estimate from ${setShort(ex, est.p)}.</p>` : nothing}
    <table class="t"><tr><th>${loadColWord(ex)}</th><th class="r">${ex.timed ? 'Seconds' : 'Reps'}</th><th class="r">First done</th></tr>${r.front.map(
      f =>
        html`<tr><td class="num">${listLabel(ex, f.p.w, f.p.u, true)}</td><td class="r num">${f.p.r}</td><td class="r">${when(f.date)}</td></tr>`
    )}</table></details>`;
    })}</div>${rows.length > shown.length ? html`<button class="btn sm u-mt8" data-act="bestsAll">Show All ${rows.length} Lifts</button>` : nothing}${
      rows.some(r => r.ex.bw) ? html`<p class="small muted u-m8-0-0">${BW_SAID}</p>` : nothing
    }<p class="small muted hastip u-m8-0-0" data-tip="Most reps at each weight, unless a heavier set matched it. Beat a line with a set at least ${pctOf(REP_PR_SHARE)}% as strong as your best: a rep PR. Best estimate (compound lifts): the highest one-rep max any set gives, in the terms you log it (total, per side or per dumbbell). Warm-ups and drop sets left out.">How to Read This</p>${oldBest}`
  };
}
function sizeBody(): TemplateResult {
  const rows = sizeRows();
  const ML2: Record<string, string> = Object.fromEntries(MEAS);
  if (!rows.length)
    return html`<p class="muted">Log tape measurements at least ${TAPE_WEEKS.from} weeks apart on the Today tab, under Body, then Tape measurements. Arm, chest, thigh, and calf are read against the hard sets their muscles got in between.</p>`;
  const ms = [...state.measurements].sort((a, b) => (a.date < b.date ? -1 : 1));
  const ctx = (r: { from: string; to: string }): string => {
    const w = ms.filter(m => (m.waist ?? 0) > 0 && m.date >= r.from && m.date <= r.to);
    const w0 = w[0],
      w1 = w[w.length - 1];
    const wd = w.length >= 2 && w0 && w1 ? (w1.waist ?? 0) - (w0.waist ?? 0) : null;
    const b0 = bwAt(r.from),
      b1 = bwAt(r.to);
    const bd = b0 != null && b1 != null && state.bodyweights.length >= 2 ? b1 - b0 : null;
    const bits: string[] = [];
    if (wd != null) bits.push(`waist ${wd >= 0 ? '+' : ''}${lenD(wd)} ${LU()}`);
    if (bd != null) bits.push(`bodyweight ${bd >= 0 ? '+' : ''}${fmtBody(bd)} ${bodyU()}`);
    return bits.length ? ` Same stretch: ${bits.join(', ')}.` : '';
  };
  const sgn = (v: number): string => (v >= 0 ? '+' : '') + lenD(v);
  // Under TAPE_NOISE_CM is within what a tape repeats to.
  const mdc = (k: string): number => (k === 'chest' ? TAPE_NOISE_CM.chest : TAPE_NOISE_CM.other);
  /* Rows measured on the same days share their stretch, waist, and
     bodyweight, so those are said once above them (V: the same sentence
     under every row). */
  const span = (r: { from: string; to: string }): string => `${fmtDate(r.from)} to ${fmtDate(r.to)}`;
  const r0 = rows[0];
  const one = !!r0 && rows.every(r => span(r) === span(r0) && ctx(r) === ctx(r0));
  const c0 = r0 ? ctx(r0) : '';
  const top =
    one && r0
      ? html`<p class="small muted u-m0-0-4">${span(r0)}${c0 ? c0.replace(/^ Same stretch: /, ': ') : '.'}</p>`
      : nothing;
  return html`${top}${rows.map(
    r =>
      html`<div class="u-p6-0_bb1-solid-line"><div class="row spread"><b>${ML2[r.k]}</b><span class="num">${Math.abs(r.d) < mdc(r.k) ? html`<span class="tag">Within Tape Error</span> ` : nothing}${sgn(r.d)} ${LU()}</span></div><p class="small muted u-m2-0-0">${one ? '' : `${span(r)}, `}${sizeWhat(r)}.${one ? '' : ctx(r)}</p></div>`
  )}<p class="small muted hastip u-mt8" data-tip="Same spot, same time of day, before training, relaxed or flexed the same way each time. Under about 1 cm on arms, thighs, calves, and neck (1.5 cm on the chest) is within what a tape repeats to.">How to Measure</p>`;
}

/* ---------- Body ---------- */

function bwRateText(): TemplateResult {
  const r = bwRate();
  const g = state.settings.bwGoalPct;
  if (!r) return html`<p class="small muted u-mt6">Two weeks of weigh-ins show your weekly change.</p>`;
  const sign = (v: number): string => (v >= 0 ? '+' : '') + r1(v);
  // The dates it covers, not "the last N days", which read as up to today (said 43 days after the last weigh-in).
  const goal =
    g != null
      ? (() => {
          const d = r.pct - g;
          return (
            ` Goal ${sign(g)}%: ` +
            (Math.abs(d) <= BW_GOAL_TOL
              ? 'on track.'
              : d > 0
                ? `running ${r1(d)} points above it.`
                : `running ${r1(-d)} points below it.`)
          );
        })()
      : '';
  return html`<p class="small" style=${`margin-top:6px;${g != null && Math.abs(r.pct - g) > BW_GOAL_TOL ? 'color:var(--yellow)' : ''}`}><b>${bwWeekTxt(r)}</b>${g != null ? ` (${sign(r.pct)}%)` : ''}, ${fmtDate(r.from)} to ${fmtDate(r.to)}. ${tipButton(
    `From 7-day averages, so a single heavy or light day does not swing it. ${sign(r.pct)}% of your bodyweight a week.`,
    'How this is worked out'
  )}${goal}</p>`;
}

/* Waist to height: a waist under half your height is the usual cut-off for
   healthy central fat, and unlike BMI it does not penalise muscle. NICE 2022:
   under 0.5 healthy, 0.5 to 0.59 increased, 0.6 or more high central-fat
   risk. A screening number, not a diagnosis; measured midway between the
   lowest rib and the top of the hip bone. `prompt` asks for the height when
   it is missing (Today's tape measurements). */
/** The waist to height line, from the last waist measured and the height, or nothing. */
export function whtrLine(prompt?: boolean): Part {
  const hc = state.settings.heightCm;
  const w = [...state.measurements].filter(m => (m.waist ?? 0) > 0).sort((a, b) => (a.date < b.date ? 1 : -1))[0];
  if (!w || w.waist == null) return '';
  if (!hc) return prompt ? html`<p class="small muted whtr">Add your height above to see waist to height.</p>` : '';
  // Banded on the number shown, so 0.4997 cannot read "0.50 · healthy range".
  const r = Math.round((w.waist / hc) * HUNDREDTHS) / HUNDREDTHS;
  const band =
    r < WHTR[0] ? ['green', 'healthy range'] : r < WHTR[1] ? ['yellow', 'increased risk'] : ['red', 'high risk'];
  return html`<p class="small whtr"><b>Waist to height ${r.toFixed(2)}</b> <span class=${`tag ${band[0]}`}>${band[1]}</span> <span class="muted hastip" data-tip=${`Waist ${lenD(w.waist)} ${LU()} on ${fmtDate(w.date)}, height ${heightTxt(hc)}. ${whtrBands(x => x.toFixed(2), 'Under')}. A screening number: measure midway between the lowest rib and the top of the hip bone. Unlike BMI it does not count muscle against you.`}>how it reads</span></p>`;
}

function measTable(): TemplateResult {
  const ms = [...state.measurements].sort((a, b) => (a.date < b.date ? -1 : 1));
  const first = ms[0],
    last = ms[ms.length - 1];
  if (!first || !last) return html`<p class="small muted">No tape measurements yet.</p>`;
  // A site read by its key; one not measured is blank.
  const at = measAt;
  return html`${whtrLine()}<div class="scroll-x"><table class="t u-mt8"><tr><th>Site (${LU()})</th><th class="r">${fmtDate(first.date)}</th><th class="r">${fmtDate(last.date)}</th><th class="r">Change</th></tr>${MEAS.map(
    ([k, l]) => {
      const a = at(first, k),
        b = at(last, k);
      return html`<tr><td>${l}</td><td class="r">${lenD(a)}</td><td class="r">${lenD(b)}</td><td class="r">${a != null && b != null && ms.length > 1 ? (b - a >= 0 ? '+' : '') + lenD(b - a) : ''}</td></tr>`;
    }
  )}</table></div>`;
}

const k0 = (ws: string): string => (ws === weekStart(today()) ? 'This wk' : fmtDate(ws));
/** How much of the last 4 weeks of volume is measured rather than assumed, said only when under RIR_COVER_PCT of recent sets carry an RIR. */
function rirCoverLine(I: Idx): Part {
  const rc = I.rirCov;
  const covPct = rc.total && !rirOff() ? Math.round((rc.logged / rc.total) * PERCENT) : null;
  // Only said when it matters: under RIR_COVER_PCT of recent sets carry an RIR.
  return covPct == null || covPct >= RIR_COVER_PCT
    ? ''
    : html`<p class="small muted hastip u-m0-0n12" data-tip="A blank RIR is read as your usual RIR on that lift once you have rated 3 of its sets in 12 weeks, else the set counts as hard. The lighter shading shows those sets.">RIR on ${covPct}% of recent sets. The lighter part of each bar is assumed.</p>`;
}

/* ---------- the opening: three tiles and the one change ---------- */

/* The three questions a lifter opens Stats with, answered as numbers: did I train this week, how long have I kept it
   up, and is anything getting stronger. A PR is counted by lift, not by set, so a session of four rep PRs on one lift
   reads one. Each tile lands on the section that holds its detail. */
/** Stats' three tiles: workouts this week, the streak and the lifts with a PR in the last 4 weeks. */
function dashTiles(): TemplateResult {
  const sk = weekStreak();
  // This week's workouts are the ring's two numbers on Today (weekStats), so the two never disagree.
  const w = weekStats();
  const R4 = recent4w();
  const nPR = liftsWithPR(R4.prs);
  const tile = (sec: string, label: string, v: Part, l: string, was?: string): TemplateResult =>
    html`<button type="button" class="stile" data-act="goDash" data-sec=${sec} aria-label=${label}><span class="stv">${v}</span><span class="stl">${l}</span>${was ? html`<span class="sts">${was}</span>` : nothing}</button>`;
  return html`<div class="stiles">${tile(
    'consistency',
    `${w.doneDays}${w.planDays > 0 ? ` of ${w.planDays}` : ''} workout${w.planDays === 1 || (w.planDays <= 0 && w.doneDays === 1) ? '' : 's'} this week. Open Consistency`,
    w.planDays > 0 ? html`${w.doneDays}<small>/${w.planDays}</small>` : String(w.doneDays),
    `workout${w.planDays === 1 || (w.planDays <= 0 && w.doneDays === 1) ? '' : 's'} this week`
  )}${tile(
    'consistency',
    `${sk.weeks} week streak. Open Consistency`,
    String(sk.weeks),
    sk.best > sk.weeks ? `week streak, best ${sk.best}` : sk.weeks ? 'week streak, your best' : 'week streak'
  )}${tile(
    'records',
    `${nPR} ${liftWord(nPR)} with a PR in ${RECENT_WEEKS} weeks${R4.back ? `, ${R4.prsP} in the ${RECENT_WEEKS} weeks before` : ''}. Open Records`,
    String(nPR),
    `${liftWord(nPR)} with a PR, ${RECENT_WEEKS}\u00a0wk`,
    // The 4 weeks before, once the log covers them, so the count reads as up or down.
    R4.back ? `${R4.prsP} before` : undefined
  )}</div>`;
}

/* The coach's one change, under the tiles: one thing to do, landing where it applies. No word or count read from the
   lifts up, stuck and down (V, 2026-12-13): no one is expected to beat every lift every month, and a count of stuck lifts
   only discourages; progress shows as wins in Strength and weak spots by muscle. */
/** The coach's one change. */
function dashSummary(): TemplateResult | typeof nothing {
  // Nothing to change with Push Me to Progress off; Today's coach says so.
  if (!pushes()) return nothing;
  const c = coach();
  // A change about one lift (a stall, a lift falling) is said on its card and in its workout, not as Stats' headline.
  if (c.act && c.act.sec === 'exercise') return nothing;
  const toCoach = (): Part => {
    if (!c.act)
      return html`<p class="srow static sact"><span class="sarr" aria-hidden="true">→</span><span class="st">${c.text}</span></p>`;
    const body = html`<span class="sarr" aria-hidden="true">→</span><span class="st">${c.text}</span><span class="chev2" aria-hidden="true">›</span>`;
    return c.act.deload
      ? html`<button class="srow sact" data-act="brkOpen" data-k="deload" aria-label=${`${c.text} ${c.act.label}`}>${body}</button>`
      : html`<button class="srow sact" data-act="goDash" data-sec=${c.act.sec ?? nothing} data-m=${c.act.m || nothing} data-ex=${c.act.ex || nothing} aria-label=${`${c.text} ${c.act.label}`}>${body}</button>`;
  };
  return html`<div class="card summary" id="dashSummary">${toCoach()}</div>`;
}

/* ---------- Work Toward: goals, and PRs a rep or two away ---------- */

/** The lifts Within Reach lists. */
const REACH_SHOWN = 3;

/** One goal's row: where it stands against the goal, with a bar, landing on the lift's card. */
function goalRow(exId: string): Part {
  const ex = EX(exId);
  const s = goalState(exId);
  if (!s || !ex.goal) return nothing;
  const now = s.hit
    ? `Reached ${fmtDate(s.hit)}`
    : s.noBw
      ? 'Needs a weigh-in'
      : s.cur == null
        ? `Nothing in ${BEST_WEEKS} weeks`
        : estInLoad(ex)
          ? `${fmtE(ex, s.cur)} ${liftU(ex)} now`
          : `${Math.floor(s.pct ?? 0)}% there`;
  const pct = s.hit ? PERCENT : (s.pct ?? 0);
  return html`<button type="button" class="tgrow" data-act="goDash" data-sec="lift" data-ex=${exId}><span class="tgn"><b>${ex.name}</b><span>${now}</span></span><span class="tgw">Goal ${goalWords(ex, ex.goal)}</span><span class="tgbar" aria-hidden="true"><span class=${s.hit ? 'tgfill tgdone' : 'tgfill'} style=${`width:${Math.max(2, Math.min(PERCENT, pct))}%`}></span></span></button>`;
}

/* The goals the lifter set, then the PRs a rep or two past the last top set (withinReachIn, by the one PR rule): what
   the next sessions can make, never a date or a projection (V: guide, do not predict). */
/** Work Toward: the goals and the PRs within reach, and the line beside its title. */
function towardSec(): TemplateResult {
  const goals = Object.keys(IDX().byEx)
    .concat(state.exercises.map(e => e.id))
    .filter((id, i, a) => a.indexOf(id) === i)
    .filter(id => {
      const ex = EX(id);
      return !!ex.goal && !ex.archived && goalOk(ex);
    })
    .sort((a, b) => exName(a).localeCompare(exName(b)));
  const reach = withinReach().slice(0, REACH_SHOWN);
  const reachRows = reach.map(r => {
    const ex = EX(r.id);
    const kind = r.type === 'e1RM' ? 'a new best estimate' : r.type === 'Weight PR' ? 'a weight PR' : 'a rep PR';
    return html`<button type="button" class="tgrow" data-act="goDash" data-sec="lift" data-ex=${r.id}><span class="tgn"><b>${ex.name}</b><span class="tgk">+${r.k} rep${r.k === 1 ? '' : 's'}</span></span><span class="tgw">${setShort(ex, r.p)} last time. ${setShort(ex, { ...r.p, r: r.p.r + r.k })} is ${kind}.</span></button>`;
  });
  const body =
    !goals.length && !reach.length
      ? html`<p class="muted u-m0">${noLog() ? 'Fills in after a few workouts.' : html`No goal set, and no PR a rep or two away. Set a goal from a lift's card in <b>Strength</b>.`}</p>`
      : html`${goals.length ? html`<p class="sgrp">Your Goals</p>${goals.map(goalRow)}` : nothing}${
          reach.length ? html`<p class="sgrp">Within Reach</p>${reachRows}` : nothing
        }${goals.length ? nothing : html`<p class="small muted u-mt8">Set a goal from a lift's card in <b>Strength</b>.</p>`}`;
  const sub = [
    goals.length ? `${goals.length} goal${goals.length === 1 ? '' : 's'}` : '',
    reach.length ? `${reach.length} within reach` : ''
  ]
    .filter(Boolean)
    .join(' · ');
  return section({
    sk: 'dash:toward',
    key: 'toward',
    id: 'sec-toward',
    title: 'Work Toward',
    sub: sub || (noLog() ? 'Nothing logged yet' : 'none yet'),
    help: 'sec-toward',
    helpBody: `Your goals, then lifts where a rep or two more than last time, at the same weight, would be a PR. A goal's bar is your best estimate from the last ${BEST_WEEKS} weeks against what the goal takes.`,
    body: html`<div class="card">${body}</div>`
  });
}

/* ---------- Strength: which lifts are up, stuck or down ---------- */

/** The rising lifts listed before "and N more". */
const UP_SHOWN = 5;

/** The box of a lift's line in its row, in px. */
const LINE_BOX = { w: 64, h: 22, pad: 2 } as const;
/** A button that shows the rest of one of Stats' lists, this visit. */
const moreButton = (k: string, label: string): TemplateResult =>
  html`<button class="btn sm u-mt8" data-act="dashMore" data-k=${k}>${label}</button>`;
/** A small line of a lift's readings, in the tone of its group. */
function spark(v: readonly number[], tone: string): Part {
  if (v.length < 2) return html`<span></span>`;
  return html`<svg class=${`lspark ${tone}`} width=${LINE_BOX.w} height=${LINE_BOX.h} viewBox=${`0 0 ${LINE_BOX.w} ${LINE_BOX.h}`} aria-hidden="true"><polyline points=${sparkPoints(v, LINE_BOX.w, LINE_BOX.h, LINE_BOX.pad)}></polyline></svg>`;
}

/* A lift's change over its trend's weeks in what was lifted, as its row says it: the change in its best estimate where
   its estimate is a load anyone lifts and both ends have one, else its latest top set, with where it came from. A
   number is shown only when it points the way the lift's group does (liftChange, above). */
/** A lift's change in a row: the number and what it is over. */
function liftDelta(exId: string, up: boolean): { main: string; sub: string } {
  const I = IDX();
  const ex = EX(exId);
  const st = I.exStats[exId];
  const wk = `${(st && st.spanW) || TREND_WEEKS} wk`;
  const w = trendW(trendScope(I.byEx[exId] || [], I.anchor));
  if (w.length < TREND_MIN.sessions || !st) {
    const last = st ? topSetPt(ex, st.last).txt : '';
    return { main: last, sub: wk };
  }
  const { first, last } = trendEnds(w);
  const agrees = (d: number): boolean => (up ? d > 0 : d < 0);
  if (estInLoad(ex) && first.best != null && last.best != null) {
    const d = last.best - first.best;
    const t = fmtE(ex, Math.abs(d));
    if (agrees(d) && +t > 0) return { main: `${d > 0 ? '+' : '−'}${t} ${liftU(ex)}`, sub: wk };
  }
  const a = topSetPt(ex, first),
    b = topSetPt(ex, last);
  return { main: b.txt, sub: agrees(b.v - a.v) && a.txt !== b.txt ? `from ${a.txt}` : wk };
}

/** One lift's row in Strength, landing on its card. */
function liftRow(exId: string, line: readonly number[], tone: string, main: string, sub: string): TemplateResult {
  return html`<button type="button" class="lrow" data-act="goDash" data-sec="lift" data-ex=${exId}><span class="lrn">${exName(exId)}</span>${spark(line, tone)}<span class=${`lrc ${tone}`}>${main}<small>${sub}</small></span></button>`;
}

/* Strength shows wins and weak spots, never a count of lifts stuck or down (V, 2026-12-13: a lifter is not expected
   to beat every lift every month). Wins: the lifts clearly rising, each with its line and its change. Weak spots, by
   muscle, in strength terms: a muscle whose lifts read a clear trend that is falling, or flat with one of its lifts
   stalled; then the muscles rising and those holding, a line each. A muscle whose lifts read no clear trend yet is left
   out. A stalled lift is said where it is trained: its own card and its workout. Then any lift's card. */
/** A muscle's strength as Strength sorts it: a weak spot, rising, holding, or not read yet. */
function muscleStrength(sc: { clear: boolean; score: number; stall: boolean }): 'weak' | 'rising' | 'holding' | null {
  if (!sc.clear) return null;
  if (sc.score >= GROW_PCT) return 'rising';
  return sc.score <= -GROW_PCT || sc.stall ? 'weak' : 'holding';
}
/** Strength: the lifts moving up, the muscles by strength with weak spots first, and any lift's card. */
function strengthSec(I: Idx): TemplateResult {
  const up = liftsMoving();
  const upAll = !!(ui.dashMore && ui.dashMore['up']);
  const upRows = (upAll ? up : up.slice(0, UP_SHOWN)).map(m => {
    const d = liftDelta(m.id, true);
    return liftRow(m.id, m.line, 'green', d.main, d.sub);
  });
  const by: Record<'weak' | 'rising' | 'holding', Score[]> = { weak: [], rising: [], holding: [] };
  for (const sc of I.scores) {
    const k = muscleStrength(sc);
    if (k) by[k].push(sc);
  }
  // The weakest first: falling before flat.
  by.weak.sort((x, y) => x.score - y.score);
  const weakRows = by.weak.map(
    sc =>
      html`<button type="button" class="lrow" data-act="goDash" data-sec="volume" data-m=${sc.m}><span class="lrn">${ML[sc.m]}</span><span></span><span class=${`lrc ${sc.score <= -GROW_PCT ? 'red' : 'yellow'}`}>${sc.score <= -GROW_PCT ? 'falling' : 'flat'}<small>over ${sc.wk || TREND_WEEKS} wk</small></span></button>`
  );
  const names = (xs: readonly Score[]): string => andList(xs.map(x => ML[x.m] || x.m));
  const muscles =
    weakRows.length || by.rising.length || by.holding.length
      ? html`<p class="sgrp">By Muscle</p>${weakRows.length ? html`<p class="small muted u-m0-0-4">Weak spots</p>${weakRows}` : nothing}${
          by.rising.length ? html`<p class="small u-mt8"><b>Rising:</b> ${names(by.rising)}.</p>` : nothing
        }${by.holding.length ? html`<p class="small u-mt6"><b>Holding:</b> ${names(by.holding)}.</p>` : nothing}`
      : nothing;
  const groups =
    upRows.length || muscles !== nothing
      ? html`${upRows.length ? html`<p class="sgrp">Moving Up</p>${upRows}${!upAll && up.length > UP_SHOWN ? moreButton('up', `Show ${up.length - UP_SHOWN} More`) : nothing}` : nothing}${muscles}`
      : html`<p class="muted u-m0">Fills in after a few workouts: a trend needs ${TREND_MIN.sessions} sessions of a lift over ${TREND_MIN.days / WEEK_DAYS} weeks.</p>`;
  const withData = Object.keys(I.byEx)
    .filter(id => (I.byEx[id] || []).length)
    .sort((a, b) => exName(a).localeCompare(exName(b)));
  const nOf = (id: string): number => (I.byEx[id] || []).length;
  // Opens on the lift logged most often, not the first in the alphabet; the list stays alphabetical.
  if (!ui.dashEx || typeof ui.dashEx !== 'string' || !I.byEx[ui.dashEx])
    ui.dashEx = withData.length
      ? [...withData].sort((a, b) => nOf(b) - nOf(a) || exName(a).localeCompare(exName(b)))[0]
      : null;
  const exId = typeof ui.dashEx === 'string' ? ui.dashEx : null;
  const card = html`<div class="card">${exId ? liftCard(exId, withData) : html`<p class="muted u-m0">Fills in after your first workout.</p>`}</div>`;
  const sub = [
    up.length ? `${up.length} moving up` : '',
    by.weak.length ? `${by.weak.length} weak spot${by.weak.length === 1 ? '' : 's'}` : ''
  ]
    .filter(Boolean)
    .join(' · ');
  return section({
    sk: 'dash:exercise',
    key: 'exercise',
    id: 'sec-exercise',
    title: 'Strength',
    sub: noLog() ? 'Nothing logged yet' : sub || (by.holding.length ? 'holding' : 'after a few workouts'),
    help: 'sec-exercise',
    helpBody: `Moving up means a lift's trend rose more than ${GROW_PCT}% over its weeks, past day-to-day swings. A weak spot is a muscle whose lifts are falling, or flat with one stalled. Tap a lift for its chart, next target, and bests. The **Guide** has how it's worked out.`,
    body: html`<div class="card">${groups}</div>${exId ? subsection('dash:sub:lift', 'Any Lift', card, exName(exId), 'sub-lift') : nothing}`
  });
}

/* ---------- Records: the PRs of the last 4 weeks, every lift's bests, and a few highlights ---------- */

/** The lifts Records lists for the last 4 weeks. */
const PR_LIFTS_SHOWN = 8;

/** A PR as its row says it: its kind and what was lifted. */
function prWords(p: Pr): { tag: string; val: string } {
  const ex = EX(p.exId);
  const iso = p.type === 'e1RM' && !isCompound(ex);
  const ps = iso ? prSet(p.exId, p.sid) : null;
  const tag = ex.timed && p.type === 'Rep PR' ? 'Time PR' : p.type === 'e1RM' ? (iso ? 'PR' : prName(p)) : p.type;
  // A bodyweight lift's estimate includes the body, so it says total, as All-Time Bests says it.
  const val =
    p.type === 'e1RM'
      ? iso
        ? ps
          ? setShort(ex, ps)
          : ''
        : `${fmtE(ex, p.value)} ${liftU(ex)}${ex.bw ? ' total' : ''}`
      : setShort(ex, p);
  return { tag, val };
}

/* A few facts a lifter likes to know and can act on: the lift that gained most over its trend, the one trained most in
   the last 4 weeks, and everything lifted since the first workout. Each needs the log to say it; none is a projection. */
/** Records' highlights: the biggest gain, the most trained lift and the total lifted, those the log can say. */
function highlights(I: Idx): Part {
  const out: [string, string, string][] = [];
  const top = liftsMoving()[0];
  if (top) {
    const d = liftDelta(top.id, true);
    out.push([
      'Biggest Gain',
      exName(top.id),
      `${d.main}, ${d.sub.startsWith('from') ? d.sub : `over ${top.wk} weeks`}`
    ]);
  }
  const from = addDays(today(), -(RECENT_DAYS - 1));
  const most = Object.entries(I.byEx)
    .map(([id, xs]) => {
      const inW = (xs || []).filter(x => x.date >= from);
      return { id, n: inW.length, sets: inW.reduce((a, x) => a + x.pts.length, 0) };
    })
    .filter(x => x.n > 1)
    .sort((a, b) => b.n - a.n || b.sets - a.sets || exName(a.id).localeCompare(exName(b.id)))[0];
  if (most)
    out.push(['Most Trained', exName(most.id), `${most.n} workouts, ${most.sets} sets in ${RECENT_WEEKS} weeks`]);
  const first = sortedSessions()[0];
  const total = I.sessVol.reduce((a, x) => a + x.vol, 0);
  if (first && total > 0) out.push(['Lifted in Total', `${fmtBig(total)} ${appU()}`, `since ${fmtDate(first.date)}`]);
  if (out.length < 2) return nothing;
  return html`<p class="sgrp">Highlights</p><div class="shl">${out.map(
    ([k, a, b]) => html`<div class="shli"><span class="shk">${k}</span><b>${a}</b><span class="shs">${b}</span></div>`
  )}</div>`;
}

/* The PRs of the last 4 weeks, one row a lift (its latest), since a lifter reads progress by lift, not by set; with
   none, the latest PR ever, since most weeks set none and that is normal. Every lift's bests fold under it. */
/** Records: the last 4 weeks' PRs by lift, All-Time Bests and the highlights. */
function recordsSec(I: Idx): TemplateResult {
  const R4 = recent4w();
  const seen = new Set<string>();
  const latest = R4.prs.filter(p => (seen.has(p.exId) ? false : (seen.add(p.exId), true)));
  const anyPR = I.prs.find(p => p.big);
  const row = (p: Pr): TemplateResult => {
    const w = prWords(p);
    return html`<div class="prrow"><span class="prm" aria-hidden="true">PR</span><span><b>${exName(p.exId)}</b><span class="prk">${w.tag}</span></span><span class="prv">${w.val}<small>${fmtDate(p.date)}</small></span></div>`;
  };
  const all = !!(ui.dashMore && ui.dashMore['prs']);
  const list = latest.length
    ? html`<p class="sgrp">Last ${RECENT_WEEKS} Weeks, ${latest.length} Lift${latest.length === 1 ? '' : 's'}</p>${(all ? latest : latest.slice(0, PR_LIFTS_SHOWN)).map(row)}${
        !all && latest.length > PR_LIFTS_SHOWN
          ? moreButton('prs', `Show ${latest.length - PR_LIFTS_SHOWN} More`)
          : nothing
      }`
    : anyPR
      ? html`<p class="small muted u-m0-0-6">No PR in the last ${RECENT_WEEKS} weeks. Your latest:</p>${row(anyPR)}`
      : html`<p class="muted u-m0">No PRs yet. A lift's first workout sets its baseline.</p>`;
  const bests = bestsBoard();
  return section({
    sk: 'dash:records',
    key: 'records',
    id: 'sec-records',
    title: 'Records',
    sub: noLog() ? 'Nothing logged yet' : anyPR ? `latest ${fmtDate(anyPR.date)}` : 'none yet',
    help: 'sec-records',
    helpBody: `A PR is a set stronger than every one before it: more weight, a new best estimate, or more reps at a weight. A lift with several PRs in ${RECENT_WEEKS} weeks is listed once, by its latest.`,
    body: html`<div class="card">${list}${highlights(I)}</div>${subsection('dash:sub:bests', 'All-Time Bests', bests.html, bests.n ? `${bests.n} lift${bests.n === 1 ? '' : 's'}` : 'none yet', 'sub-bests')}`
  });
}

/* ---------- Muscles: whether each gets enough ---------- */

/* The radar by region and a bar a muscle, both the 4-week average of hard sets a week against the targets, then one
   thing to do: the muscle furthest under its target, a priority one first. A priority muscle's bar comes before the
   others'. A muscle with no target and nothing logged is left out. One
   muscle week by week, and the tape, fold beneath. */
/** Muscles: the radar, the bars, the one action and the folds, and the line beside its title. */
function musclesSec(I: Idx): TemplateResult {
  // The weeks picked here read everywhere in the section: the radar, the bars, the one action and the count beside the title.
  const n = regionWk();
  const avg = avgWeeks(n);
  const inj = injuredSet();
  const rs = regionSrc();
  const chips = html`<div class="wkpick"><span class="small muted" id="wkpickL">Average of the Last</span><div class="chips" role="group" aria-labelledby="wkpickL">${REGION_WKS.map(
    ([k, l]) =>
      html`<button class=${n === k ? 'chip on' : 'chip'} data-act="regionWk" data-v=${String(k)} aria-pressed=${String(n === k)}>${l}</button>`
  )}</div></div>`;
  const radar = rs.empty
    ? html`<p class="muted u-m0">Fills in after a few workouts.</p><div class="chartbox tall"><canvas id="chRadar"></canvas></div>${chartFallback()}`
    : html`<div class="chartbox tall"><canvas id="chRadar"></canvas></div>${chartFallback()}${rs.week ? html`<p class="small muted u-tc">This week so far.</p>` : rs.old ? html`<p class="small muted u-tc">Nothing logged in the last ${n} weeks: showing ${rs.label}.</p>` : nothing}`;
  // Of the muscles the coach reads as below target, a priority one first, then the furthest under.
  const short = avg ? shortMuscles(avg).sort((a, b) => b.pri - a.pri || b.lo - b.got - (a.lo - a.got))[0] : undefined;
  const gap = short ? short.lo - short.got : 0;
  const onT = avg ? onTarget(avg) : null;
  const w = avgWait();
  /* An average says its number and how many weeks it is of; which weeks, and any left out, are a tap away (V, 2026-12-19,
     item 170 b: "the 2 weeks you trained of the last 4" said nothing a lifter acts on). */
  const bars = avg
    ? html`<p class="small muted u-m0-0-6" id="avgLine">Hard sets a week, ${avg._weeks}-week average ${tipButton(
        `${upFirst(avgWeeksTxt(avg))}.`,
        'The weeks averaged'
      )}</p>${volumeRows(avg, rirOff() ? null : avg._conf, false, {
        all: !!(ui.dashMore && ui.dashMore['tracked']),
        more: k => moreButton('tracked', `Show ${k} More`)
      })}`
    : html`<p class="muted u-m0">${w.lead}An average ${w.kind === 'back' ? 'comes back' : 'starts'} after ${w.after}.</p>`;
  const action = short
    ? html`<p class="sactp"><span class="sarr" aria-hidden="true">→</span><span><b>${ML[short.m]}</b> ${r1(gap)} set${r1(gap) === 1 ? '' : 's'} a week short of ${short.lo}. Add ${Math.ceil(gap)} a week.</span></p>`
    : nothing;
  // An area flagged injured asks for no sets: said once here, so a bar under its target reads as paused, not missed.
  const hurt = [...inj].map(injLabel);
  const paused = hurt.length
    ? html`<p class="small muted u-m6-0-0">Injured, targets paused: ${andList(hurt)}.</p>`
    : nothing;
  const hasTape = state.measurements.length > 0;
  return section({
    sk: 'dash:volume',
    key: 'volume',
    id: 'sec-volume',
    title: 'Muscles',
    sub: noLog() ? 'Nothing logged yet' : onT ? `${onT.n} of ${onT.of} on target` : 'after your first full week',
    help: 'sec-volume',
    helpBody: `Hard sets a week for each muscle, averaged over the last 2, 4 or 8 full weeks (${AVG_WEEKS} unless you pick another), against your targets in **Settings**. A set counts 1 for the muscle it trains most and less for helpers. Only what you log counts, never the plan.`,
    // Nothing logged: the radar's own line says so once; the bars and Week by Week wait for a workout.
    body: html`<div class="card">${noLog() || rs.week ? nothing : chips}${rirCoverLine(I)}${radar}</div>${
      noLog()
        ? nothing
        : html`<div class="card">${bars}${action}${paused}</div>${subsection('dash:sub:trend', 'Week by Week', trendBody(), ML[ui.dashMuscle] || '', 'sub-trend')}`
    }${hasTape ? subsection('dash:sub:size', 'Size Check', sizeBody(), '', 'sub-size') : nothing}`
  });
}

/* When the last lighter week was, a fact about the training's rhythm: it said so under the lifts stuck, and stays here,
   where the weeks are, since no count of lifts stuck is shown. */
/** The last lighter week, rest week or week off, or that there was none in 12 weeks. */
function lighterLine(): Part {
  const lw = lastLighterWeek();
  if (!lw) return nothing;
  return html`<p class="small muted u-m0-0-8">${lw.weeks == null ? 'No lighter week in the last 12.' : `Last lighter week: ${lw.weeks} week${lw.weeks === 1 ? '' : 's'} ago${lw.kind === 'rest' ? ' (a rest week)' : lw.kind === 'off' ? ' (a week off)' : ''}.`} ${tipButton(LIGHTER_WEEK_TIP, 'Lighter week')}</p>`;
}

/* ---------- Weight lifted, week by week ---------- */

/* Weight lifted is load times reps: it drops when loads go up and reps come down, so it is shown as what it is, week
   by week and by kind of lift, with this week beside the same point of last week, never as a percentage. */
/** Weight Lifted: this week so far beside last week, then the weekly chart. */
function loadBody(): TemplateResult {
  const tn = tonnageNow();
  const u = appU();
  const head = html`<p class="headline">${tn.now ? `${fmtBig(tn.now)} ${u} this week so far.` : 'Nothing lifted yet this week.'} ${tipButton(
    "Load times reps, warm-ups left out. It drops when the load goes up and reps come down, so it isn't progress on its own.",
    'About weight lifted'
  )}</p><p class="small muted u-m0-0-6">Same point last week: ${fmtBig(tn.prev)} ${u}. All of last week: ${fmtBig(tn.prevFull)} ${u}.</p>`;
  return html`<div class="card">${head}${rangeChips('vol', weeksSpan(firstDate(state.sessions), weekStart), CHART_WEEKS)}<div class="chartbox"><canvas id="chVol"></canvas></div>${chartFallback()}</div>`;
}

/* ---------- Consistency ---------- */

/** The weeks of days the consistency grid shows, this one last. */
const GRID_WEEKS = 8;
/** The weeks of cardio minutes shown. */
const CARDIO_WEEKS = 8;

/* This block vs last: workouts and hard sets a week, the lifts with a PR and the average workout, in the block under
   way and the one before it, by the block length picked here, Auto ending a block at a lighter, rest or missed week
   (blocksIn). Side by side, never as a percentage. */
/** What a block is and what its averages count, behind the block length's i. */
const BLOCK_TIP = `A block runs ${BLOCK_WEEKS_DEFAULT} weeks unless you pick another length, about how often lifters take a lighter week. Auto ends a block at a lighter, rest, or missed week. Averages count full weeks trained and leave out lighter weeks, rest weeks, and weeks with a break.`;
/** This Block vs Last: its dates, its table (a dash for a figure with nothing to read) and the block length. */
function blockBody(): TemplateResult {
  const b = blocks();
  const pick = state.settings.blockWeeks ?? BLOCK_WEEKS_DEFAULT;
  const sel = html`<div class="u-mt8"><label class="small muted" id="lt-blockWeeks">Block length</label> ${tipButton(BLOCK_TIP, 'About blocks')}<select data-bind="blockWeeks" aria-labelledby="lt-blockWeeks">${BLOCK_WEEKS.map(
    v => html`<option value=${String(v)} .selected=${live(v === pick)}>${v === 'auto' ? 'Auto' : `${v} weeks`}</option>`
  )}</select></div>`;
  if (!b) return html`<p class="small muted u-m0">Fills in after your first full week.</p>${sel}`;
  const avg = (v: number | null): string => (v == null ? '–' : String(r1(v)));
  const mins = (x: Block): string => {
    const ss = state.sessions.filter(s => s.date >= x.from && s.date <= x.to && s.durMin);
    return ss.length >= 2 ? `${Math.round(ss.reduce((a, s) => a + (s.durMin || 0), 0) / ss.length)} min` : '–';
  };
  const span = (x: Block): string => `${fmtDate(x.from)} to ${x.to === today() ? 'now' : fmtDate(x.to)}`;
  const L = b.last;
  const row = (label: string, a: string, c: string): TemplateResult =>
    html`<tr><th>${label}</th><td class="num">${a}</td><td class="num">${L ? c : '–'}</td></tr>`;
  const left = (x: Block): string =>
    [x.missed ? `${x.missed} week${x.missed === 1 ? '' : 's'} missed` : '', leftOutTxt(x.light, x.rest, x.brk)]
      .filter(Boolean)
      .join(' and ');
  const notes = [left(b.now) ? `This block: ${left(b.now)}.` : '', L && left(L) ? `Last: ${left(L)}.` : '']
    .filter(Boolean)
    .join(' ');
  return html`<table class="blkt"><thead><tr><th></th><th>${span(b.now)}</th><th>${L ? span(L) : 'Last block'}</th></tr></thead><tbody>
  ${row('Workouts a week', avg(b.now.sess), L ? avg(L.sess) : '–')}${row('Hard sets a week', avg(b.now.hard), L ? avg(L.hard) : '–')}${row(
    'Lifts with a PR',
    String(b.now.prs),
    L ? String(L.prs) : '–'
  )}${row('Average workout', mins(b.now), L ? mins(L) : '–')}</tbody></table>${
    L
      ? nothing
      : html`<p class="small muted u-mt6">${logBack() ? 'No block before this one since your break.' : 'No block before this one yet.'}</p>`
  }${notes ? html`<p class="small muted u-mt6">${notes}</p>` : nothing}${sel}`;
}

/* The streak first (weeks in a row with the workouts the routine plans), then the last 8 weeks of days, a day on a rest
   break dashed, each past day opening that date; adherence over the 4 full weeks before this one; This Block vs Last;
   and cardio minutes when cardio is logged. */
/* A streak of 0, or one waiting on a workout left open, says why where it stands, with the way on a tap away: the open
   workout, or Take a Break on the day of the workout missed, as a rest day, which gives the week back. */
/** The reason under the streak, with its button, or nothing. */
function whyLine(): Part {
  const w = streakWhy();
  if (!w) return nothing;
  const go = w.open
    ? html` <button class="linkbtn tall" data-act="wkResume">Open It</button>`
    : w.day
      ? html` <button class="linkbtn tall" data-act="brkOpen" data-k="rest" data-d=${w.day}>It Was a Rest Day</button>`
      : nothing;
  return html`<p class="small muted u-m0-0-8" id="skWhy">${w.text}.${go}</p>`;
}

/** Consistency: the streak, the last 8 weeks of days, adherence, the blocks and cardio. */
function consistencySec(cur: string): TemplateResult {
  const sk = weekStreak();
  const R = activeRoutine();
  const sessDates = new Set(Object.keys(dateIndex().byDate));
  const { weeks: wks4, done: done4, need: need4 } = adherence();
  const planned = !freeMode() && R.days.some(d => !d.rest);
  // Rounded once, so the fold and the i agree.
  const adher = wks4 && need4 > 0 ? Math.round((Math.min(done4, need4) / need4) * PERCENT) : null;
  const adhLine = html`<p class="small muted u-m0-0-8" id="adhLine">${
    freeMode()
      ? 'Adherence: freestyle, no plan to follow'
      : !planned
        ? 'Adherence: no planned days'
        : !wks4 || need4 <= 0
          ? 'Adherence: appears after your first full week'
          : html`Adherence, ${wks4} week${wks4 === 1 ? '' : 's'}: ${Math.round(done4)} of ${Math.round(need4)} ${tipButton(
              `Adherence, previous ${wks4} full week${wks4 === 1 ? '' : 's'}: ${adher}% of planned sessions (${Math.round(done4)}/${Math.round(need4)})`,
              'About adherence'
            )}`
  }</p>`;
  const t = today();
  const first = sortedSessions()[0];
  /* The last GRID_WEEKS weeks, or 6 months or all of it by its chips, from the log's first week where it is younger: no
     empty weeks before it, none ahead. */
  const logWks = first ? weeksSpan(first.date, weekStart) : 1;
  const span = Math.max(1, Math.min(logWks, rangeWeeks(rangeKey('heat'), GRID_WEEKS)));
  const startWk = addDays(cur, -WEEK_DAYS * (span - 1));
  let rests = false;
  const nDays = (Math.round(daysBetween(startWk, cur) / WEEK_DAYS) + 1) * WEEK_DAYS;
  const squares = Array.from({ length: nDays }, (_, i) => addDays(startWk, i)).map(d => {
    const brk = breakOn(d);
    if (brk && brk.k === 'rest' && d <= t) rests = true;
    const c = `${sessDates.has(d) ? 'on' : ''} ${d > t ? 'fut' : ''} ${d === t ? 'today' : ''} ${!sessDates.has(d) && brk && brk.k === 'rest' ? 'hrest' : ''}`;
    const tip = `${fmtDateLong(d)}${sessDates.has(d) ? ': lifted' : brk && brk.k === 'rest' ? ': rest' : ''}`;
    return d > t
      ? html`<div class=${c} data-tip=${tip}></div>`
      : html`<button type="button" class=${c} data-act="calDay" data-date=${d} data-tip=${tip} aria-label=${`${tip}. Open`}></button>`;
  });
  const cf = firstDate(state.cardio);
  const cn = Math.min(CARDIO_WEEKS, weeksSpan(cf, weekStart));
  const crows: { ws: string; min: number }[] = [];
  for (let k = cn - 1; k >= 0; k--) {
    const ws = addDays(cur, -WEEK_DAYS * k),
      we = addDays(ws, SUNDAY);
    crows.push({ ws, min: state.cardio.filter(c => c.date >= ws && c.date <= we).reduce((a, c) => a + c.min, 0) });
  }
  const cmx = Math.max(1, ...crows.map(r => r.min));
  const cw = state.cardio.length
    ? html`<div class="card"><b>Cardio and Mobility, Minutes per Week</b>${crows.map(
        r =>
          html`<div class="mrow"><span></span><span>${k0(r.ws)}</span><div class="band"><div class="fill in" style=${`width:${(r.min / cmx) * PERCENT}%`}></div></div><span class="r num">${r.min}<span class="muted small"> min</span></span></div>`
      )}</div>`
    : nothing;
  const need = R && !freeMode() ? sk.need : 0;
  const streak = noLog()
    ? nothing
    : html`<div class="sstreak"><span class="skn">${sk.weeks}</span><span class="skt">week streak<span>Best: ${sk.best} week${sk.best === 1 ? '' : 's'}.${need ? ` ${need} workout${need === 1 ? '' : 's'} a week planned.` : ''}</span></span></div>${whyLine()}`;
  const grid = html`${rangeChips('heat', logWks, GRID_WEEKS)}<div class="heat-h">${daysFrom(weekFrom()).map(d => html`<span>${d[0]}</span>`)}</div><div class="heat">${squares}</div><p class="small muted u-m6-0-0">${span >= logWks ? 'Since your first workout.' : `Last ${span} weeks.`}${
    rests ? ' Dashed: a rest day.' : ''
  }</p>`;
  return section({
    sk: 'dash:consistency',
    key: 'consistency',
    id: 'sec-consistency',
    title: 'Consistency',
    // The streak is the tile above and the number inside; the fold says what the tile does not.
    sub: noLog()
      ? 'Nothing logged yet'
      : planned && adher != null
        ? `${adher}% adherence`
        : `best streak ${sk.best} week${sk.best === 1 ? '' : 's'}`,
    help: 'sec-consistency',
    helpBody: `The streak counts weeks in a row with the workouts your routine plans. A rest week neither adds to it nor breaks it. Adherence is the planned workouts you did over the last ${AVG_WEEKS} full weeks.`,
    body: html`<div class="card">${streak}${grid}${noLog() ? nothing : html`${adhLine}${lighterLine()}`}</div>${
      noLog()
        ? nothing
        : html`${subsection('dash:sub:block', 'This Block vs Last', blockBody(), '', 'sub-block')}${subsection('dash:sub:load', 'Weight Lifted', loadBody(), '', 'sub-load')}`
    }${cw}`
  });
}

/* ---------- Body ---------- */

/** Body: bodyweight's chart, its rate and the tape, and the line beside its title. */
function bodySec(): TemplateResult {
  const nBw = state.bodyweights.length;
  const r = nBw ? bwRate() : null;
  return section({
    sk: 'dash:body',
    key: 'body',
    id: 'sec-body',
    title: 'Body',
    sub: r ? bwWeekTxt(r) : nBw ? `${nBw} weigh-in${nBw === 1 ? '' : 's'}` : 'not logged yet',
    help: 'sec-body',
    helpBody: 'Your daily bodyweight with a 7-day average, and your tape measurements.',
    body: html`<div class="card">${
      nBw
        ? html`${rangeChips('bw', weeksSpan(firstDate(state.bodyweights), weekStart), CHART_WEEKS, 'all')}<div class="chartbox"><canvas id="chBW"></canvas></div>${chartFallback()}`
        : html`<p class="small muted u-m0">Log your bodyweight in <b>Body</b> on <b>Today</b> to start this chart.</p>${state.settings.hidden.includes('today:body') ? html`<button class="btn sm u-mt8" data-act="secShow" data-k="today:body">Show Body on Today</button>` : nothing}`
    }${nBw ? bwRateText() : nothing}${nBw || state.measurements.length ? measTable() : nothing}</div>`
  });
}

/* ---------- Stats ---------- */

/** Stats' title and its line. */
function dashHead(nS: number): TemplateResult {
  const first = sortedSessions()[0];
  return html`${pageTitle('', 'Stats', noLog() ? 'Nothing logged yet' : `${nS} workout${nS === 1 ? '' : 's'}${first ? ` since ${fmtDate(first.date)}` : ''}`, helpButton('stats'), true)}${howText(
    'stats',
    "Everything here comes from the sets you've logged. Each section answers one question. Tap a title to open or fold it."
  )}`;
}

/** Stats, as a template of the log and `ui`; its charts are drawn after it (graphs.ts, mountCharts). */
export function viewDash(): TemplateResult {
  chartNoticeUsed = false;
  const I = IDX();
  const cur = weekStart(today());
  const nS = state.sessions.length;
  const none = !nS
    ? html`<div class="card"><p class="u-m0"><b>No workouts yet.</b> Each section fills in as you log. ${tipButton('To see a full **Stats** page now, load demo data in **Settings**.', 'About Stats')}</p></div>`
    : nothing;
  return html`${slotted('dash', [
    [null, dashHead(nS)],
    [null, none],
    [null, nS ? html`${dashTiles()}${dashSummary()}` : nothing],
    ['toward', towardSec()],
    ['exercise', strengthSec(I)],
    ['records', recordsSec(I)],
    ['volume', musclesSec(I)],
    ['consistency', consistencySec(cur)],
    ['body', bodySec()]
  ])}${tabFoot('dash')}`;
}

/* "e1RM" is a lifter's word few new lifters know, so Stats says "Best
   estimate" and the tip names it. */
/** The best estimate's tip, its inputs as reps in reserve is set. */
const bestEstTip = (): string =>
  `Best estimated one-rep max (e1RM): the most your strongest set says you could lift once, from its weight${rirOff() ? ' and reps' : ', reps, and RIR'}. An estimate, not a tested max.`;

/* The lift picked in Lifts: its headline, next target, goal, tiles, chart,
   notes and its last sessions. 1RM figures only where a 1RM is stated:
   a compound lift with sets of 12 reps to failure or fewer. Isolation lifts,
   and compound lifts done only for higher reps (a leg press for 15), show
   their best set and plot the top-set load, so the tiles, table and chart
   agree with the headline. */
function liftCard(exId: string, withData: readonly string[]): TemplateResult {
  const I = IDX();
  const st = I.exStats[exId];
  const ex = EX(exId);
  const exps = I.byEx[exId] || [];
  // One best estimate, All-time bests'.
  const be = (allTimeBests(exId) || { est: null }).est;
  const e1Mode = isCompound(ex) && exps.some(x => x.best != null);
  const bs = e1Mode ? null : bestSet(exId);
  const n0 = noE1(ex);
  const f0 = exps[0];
  const sg = nextAsk(exId);
  return html`<select data-bind="dashEx" aria-label="Exercise">${withData.map(id => html`<option value=${id} .selected=${live(id === exId)}>${exName(id)}</option>`)}</select>
    <div class="u-mt8">${exHeadline(exId)}</div>${nextLine(sg)}${goalLine(exId)}${n0 ? nothing : liftTiles(exId, e1Mode, be, bs)}
    ${
      n0 || !f0
        ? ''
        : html`${rangeChips('ex', weeksSpan(f0.date, weekStart), CHART_WEEKS, 'all')}<div class="chartbox"><canvas id="chEx"></canvas></div>${chartFallback()}
    <p class="small muted hastip u-m4-0-0" data-tip="Filled diamond: a new best estimate (a weight PR that also set one is filled too). Hollow diamond: a rep PR or a weight PR that did not raise the estimate, which can sit below an earlier best.${rirOff() ? '' : ' The thin dotted line is your RIR at the working weight.'}">Reading the Chart</p>`
    }
    ${st && st.easier ? html`<p class="small u-cblue_mt6"><b>${easierText(ex, st.easier, !!sg && raisesLoad(sg))}</b></p>` : ''}
    ${
      st && st.fade
        ? html`<p class="small u-cyellow_mt6"><b>Drop-off growing at ${saidLoad(ex, st.fade.w, st.fade.u)}: ${st.fade.from} → ${st.fade.to} reps lost first set to last, last three sessions.</b> Likely fatigue or short rest, not lost strength.</p>`
        : ''
    }
    ${ex.bw && !state.bodyweights.length ? html`<p class="small u-cyellow">Log your bodyweight to see a trend here.</p>` : bwBackfillNote(exId)}
    <div class="scroll-x"><table class="t u-mt8"><tr><th>Date</th><th>Sets</th>${e1Mode ? html`<th class="r">Best Estimate</th>` : nothing}</tr>${exps
      .slice(-EX_ROWS)
      .reverse()
      .map(x => {
        const tag = sessionWord(x);
        return html`<tr><td>${fmtDate(x.date)}${I.prs.some(p => p.big && p.sid === x.sid && p.exId === exId) ? html` <span class="tag gold">PR</span>` : nothing}${tag ? html` <span class="tag">${sessionTag(tag)}</span>` : nothing}</td><td>${x.pts.map(p => setShort(ex, p)).join(', ')}</td>${e1Mode ? html`<td class="r num">${x.best ? (ex.bw ? '≈' : '') + fmtE(ex, x.best) : ''}</td>` : nothing}</tr>`;
      })}</table></div>`;
}
/* A lift's two numbers, each by its own name (the change is its headline's, said once): its best estimate ever and its
   latest session's; on a lift with no estimate, its best set and its last top set. */
/** A lift's tiles on its card. */
function liftTiles(
  exId: string,
  e1Mode: boolean,
  be: { v: number } | null,
  bs: { w: number; r: number; u: ExPoint['u'] } | null
): TemplateResult {
  const ex = EX(exId);
  const st = IDX().exStats[exId];
  const tile = (v: Part, l: Part): TemplateResult =>
    html`<div class="kpi"><div class="v">${v}</div><div class="l">${l}</div></div>`;
  if (!e1Mode)
    return html`<div class="kpis u-mt8">${tile(bs ? setShort(ex, bs) : 'n/a', html`Best set${loadNote(ex)}`)}${tile((st && topSetPt(ex, st.last).txt) || 'n/a', 'Last time')}</div>`;
  const latest = st && st.last.best != null ? (ex.bw ? '≈' : '') + fmtE(ex, st.last.best) : 'n/a';
  return html`<div class="kpis u-mt8">${tile(be ? (ex.bw ? '≈' : '') + fmtE(ex, be.v) : 'n/a', html`Best estimate (${liftU(ex)}${loadNote(ex)}) ${tipButton(bestEstTip(), 'About the best estimate')}`)}${tile(latest, 'Latest')}</div>`;
}

/* ---------- what Stats does ---------- */

/** The element a tap came from, as the page's dispatch hands it (data-act). */
type Tap = { dataset: DOMStringMap };

/** Stats' actions, by the data-act their buttons carry: none changes the log. */
export const DASH_ACTS: Readonly<Record<string, (t: Tap) => void>> = {
  chartRange(t) {
    const id = t.dataset.id,
      v = t.dataset.v;
    if (!id || !v || !RANGES.some(r => r[0] === v)) return;
    ui.rng[id] = v;
    rerenderKeepScroll();
  },
  bestsAll() {
    ui.bestsAll = true;
    rerenderKeepScroll();
  },
  dashMore(t) {
    const k = t.dataset.k;
    if (!k) return;
    ui.dashMore = { ...(ui.dashMore || {}), [k]: true };
    rerenderKeepScroll();
  },
  regionWk(t) {
    const v = +(t.dataset.v ?? NaN);
    if (!REGION_WKS.some(x => x[0] === v)) return;
    // Kept for this visit whether or not the phone could store it.
    prefSet(REGION_KEY, String(v));
    ui.regionWk = v;
    rerenderKeepScroll();
  }
};

/** Stats' fields with a data-bind, read on change: the lift and the muscle shown. */
export const DASH_BINDS: Readonly<Record<string, (t: Field) => void>> = {
  dashEx(t) {
    ui.dashEx = t.value;
    rerenderKeepScroll();
  },
  dashMuscle(t) {
    ui.dashMuscle = t.value;
    rerenderKeepScroll();
  },
  // The block length: a setting, so it is kept and synced; the default is kept absent.
  blockWeeks(t) {
    const k = blockWeeksKept(t.value === 'auto' ? 'auto' : +t.value);
    act(
      () => {
        if (k !== undefined) state.settings.blockWeeks = k;
        else delete state.settings.blockWeeks;
      },
      { core: true }
    );
    rerenderKeepScroll();
  }
};
