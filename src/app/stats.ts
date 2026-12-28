/* Stats: what the log says, answer first. Three tiles (this week's workouts, the streak, the PRs) and the coach's one
   change, then a section a question: what to work toward, whether each lift is getting stronger, the records
   (statsrecords.ts), whether each muscle gets enough (statsmuscles.ts), how steady the training is (statsweeks.ts), and
   the body (statsbody.ts). A fold says its section's answer; a lift or a muscle anywhere opens its own page. Every number
   is read from the analytics the other screens read, so a tile and the section under it cannot disagree. The charts are
   drawn after the screen, from graphs.ts. */

import { html, nothing } from 'lit-html';
import type { TemplateResult } from 'lit-html';
import { ML } from './library';
import { NIL, fmtDate } from './format';
import { BEST_WEEKS, RECENT_WEEKS } from './formulas';
import { RANGES } from './charts';
import { goalOk } from './goals';
import { LINE } from './trend';
import { PR_BEST } from './prs';
import { estInLoad, estSaid } from './loads';
import { REGION_KEY, prefSet } from './storage';
import { REGION_WKS } from './layout';
import { EX, exName, IDX, liftsMoving, liftU, weekStats, weekStreak, withinReach, goalState } from './live';
import type { Idx, Score } from './model';
import { state, ui } from './store';
import { fmtE, goalWords, liftWord, liftsWithPR, noLog, recent4w, setShort } from './display';
import { cameSaid } from './liftview';
import { changeCard } from './change';
import { recordsSec } from './statsrecords';
import { musclesSec } from './statsmuscles';
import { blockLenPick, consistencySec } from './statsweeks';
import { bodySec } from './statsbody';
import { PERCENT, WEEK_DAYS, andList } from './util';
import { kv, navRow, pageTitle, section, slotted, sparkPoints, tabFoot, tap, tipButton } from './view';
import type { Part } from './view';
import { openModal, rerenderKeepScroll, openMuscle } from './page';

/* ---------- the opening: three tiles and the one change ---------- */

/** Stats' three tiles: workouts this week, the streak and the lifts with a PR lately. */
function tilesPart(): TemplateResult {
  const { weeks, best } = weekStreak(),
    // This week's workouts are the ring's two numbers on Today (weekStats), so the two never disagree.
    w = weekStats(),
    // Lifts, not PRs, over the weeks Today and Records count: a lifter's total since the first workout says little.
    prs = liftsWithPR(recent4w().prs),
    // Before any streak or any PR a tile says so, never a large 0: a first week has lost nothing.
    ever = IDX().prs.some(p => p.big);
  const tile = (name: string, v: Part, under: string, act: string, data = {}, cls = ''): TemplateResult =>
    html`<button type="button" ${tap(act, data)}><i>${name}</i><b class=${cls}>${v}</b><span>${under}</span></button>`;
  return html`<div class="t2 t3">${tile(
    'This Week',
    w.planDays > 0 ? html`${w.doneDays}<small>/${w.planDays}</small>` : String(w.doneDays),
    (w.planDays || w.doneDays) === 1 ? 'workout' : 'workouts',
    'calOpen'
  )}${tile(
    'Streak',
    weeks ? String(weeks) : NIL,
    weeks
      ? `${weeks === 1 ? 'week' : 'weeks'}${best > weeks ? `, best ${best}` : ''}`
      : best
        ? `best ${best}`
        : 'none yet',
    'rewardsOpen',
    {},
    weeks ? 'hol' : ''
  )}${tile('PRs', ever ? String(prs) : NIL, ever ? `${liftWord(prs)}, ${RECENT_WEEKS} weeks` : 'none yet', 'goDash', { sec: 'records' })}</div>`;
}

/* ---------- Work Toward: goals, and PRs the next workout can make ---------- */

/** The rows Work Toward lists of each kind before the rest are asked for. */
const TOWARD_SHOWN = 3;
/** A button that shows the rest of one of Stats' lists, this visit. */
const moreButton = (k: string, label: string): TemplateResult =>
  html`<button type="button" class="btn sm u-mt8" ${tap('dashMore', { k })}>${label}</button>`;

/** One goal's row: the goal, where it stands and its bar, opening the lift. */
function goalRow(exId: string): Part {
  const ex = EX(exId),
    s = goalState(exId);
  if (!s || !ex.goal) return nothing;
  const pct = s.hit ? PERCENT : Math.floor(s.pct ?? 0),
    now = s.hit
      ? `Reached ${fmtDate(s.hit)}`
      : s.before && pct >= PERCENT
        ? `Done ${fmtDate(s.before)}, before it was set`
        : s.noBw
          ? 'Needs a weigh-in'
          : s.cur == null
            ? `Nothing in ${BEST_WEEKS} weeks`
            : estInLoad(ex) && s.stated
              ? `Best estimate now ${fmtE(ex, s.cur)} ${liftU(ex)}`
              : 'By your best set';
  return navRow(ex.name, 'liftOpen', {
    sub: html`${goalWords(ex, ex.goal)} · ${now}<span class="tgbar" aria-hidden="true"><span class=${s.hit ? 'tgfill tgdone' : 'tgfill'} style=${`width:${pct}%`}></span></span>`,
    value: s.hit ? '✓' : `${pct}%`,
    data: { ex: exId }
  });
}
/** The lifts with a goal, the nearest to it first, the ones reached last. */
function goalLifts(): string[] {
  const near = (id: string): number => {
    const s = goalState(id);
    return s?.hit ? -1 : (s?.pct ?? 0);
  };
  return state.exercises
    .filter(e => e.goal && !e.archived && goalOk(EX(e.id)))
    .map(e => e.id)
    .sort((a, b) => near(b) - near(a) || exName(a).localeCompare(exName(b)));
}
/** The PRs near, in a line: how far off they are, and on how many lifts. */
function nearSaid(near: readonly { k: number }[]): Part {
  const n = near.length,
    on = `${n} ${liftWord(n)}`;
  if (near.every(r => r.k === 1)) return html`<b>1 more rep</b> for a PR on ${on}`;
  return near.every(r => !r.k) ? html`<b>A PR next time</b> on ${on}` : html`<b>A PR is near</b> on ${on}`;
}
/** Work Toward: the PRs the next workout of a lift can make, by what it asks, and the goals; and the nearest of them beside its title. */
function towardSec(): TemplateResult {
  const goals = goalLifts(),
    near = withinReach(),
    goalsAll = !!ui.dashMore?.['goals'],
    nearAll = !!ui.dashMore?.['near'];
  const nearRow = (r: (typeof near)[number]): TemplateResult => {
    const ex = EX(r.id);
    return navRow(ex.name, 'liftOpen', {
      sub: `${setShort(ex, r.last)} last time · ${r.type !== 'e1RM' ? r.type : estSaid(ex) ? PR_BEST : 'PR'}`,
      value: html`<b>${setShort(ex, r.to)}</b>`,
      data: { ex: r.id }
    });
  };
  const list = (all: boolean, rows: readonly TemplateResult[] | readonly Part[], k: string): Part =>
    html`${all ? rows : rows.slice(0, TOWARD_SHOWN)}${!all && rows.length > TOWARD_SHOWN ? moreButton(k, `${rows.length - TOWARD_SHOWN} More`) : nothing}`;
  const g0 = goals[0],
    s0 = g0 ? goalState(g0) : null;
  return section({
    sk: 'dash:toward',
    key: 'toward',
    id: 'sec-toward',
    title: 'Work Toward',
    sub: near.length
      ? nearSaid(near)
      : g0 && s0
        ? html`<b>${exName(g0)}</b> ${s0.hit ? 'goal reached' : `${Math.floor(s0.pct ?? 0)}% of your goal`}`
        : noLog()
          ? 'Nothing logged yet'
          : 'No goal yet',
    help: 'sec-toward',
    helpBody: `A PR is listed where your next workout can make it: at the weight it asks, or with a rep or two more. A goal goes by your best estimate of the last ${BEST_WEEKS} weeks.`,
    body: html`${
      near.length ? html`<h4 class="gl">PRs in Reach</h4>${list(nearAll, near.map(nearRow), 'near')}` : nothing
    }${goals.length ? html`<h4 class="gl">Your Goals</h4>${list(goalsAll, goals.map(goalRow), 'goals')}` : nothing}${
      near.length || goals.length
        ? nothing
        : html`<p class="muted u-m0">${noLog() ? 'Fills in after a few workouts.' : 'No PR within your next workout. A goal gives a lift something to aim at.'}</p>`
    }<div class="row u-mt10"><button type="button" class="btn sm" data-act="goalPick">+ Goal</button></div>`
  });
}

/* ---------- Strength: how far each lift has come ---------- */

/** The lifts Strength lists before the rest are asked for. */
const LIFTS_SHOWN = 8;
/** The box of a lift's line in its row, in px. */
const LINE_BOX = { w: 64, h: 24, pad: 2 } as const;
/** A small line of a lift's readings, green where the lift is up. */
function spark(v: readonly number[], up: boolean): Part {
  if (v.length < 2) return nothing;
  const { w, h, pad } = LINE_BOX;
  return html`<svg class=${up ? 'lspark green' : 'lspark'} width=${w} height=${h} viewBox=${`0 0 ${w} ${h}`} aria-hidden="true"><polyline points=${sparkPoints(v, w, h, pad)}></polyline></svg>`;
}

/* Strength is every lift in the lifter's own sets, the ones going up first, then the latest done; and by muscle, the weak
   spots, one whose lifts fall or show no gain, each opening its page. Never a count of lifts stuck or down (V, 2026-12-13:
   a lifter is not expected to beat every lift every month). A muscle it is too early to say of is left out. */
/** Strength: each lift and how far it has come, then the muscles by strength, the weak spots first. */
function strengthSec(I: Idx): TemplateResult {
  const up = liftsMoving().map(m => m.id),
    at = (id: string): string => I.byEx[id]?.at(-1)?.date ?? '',
    all = [
      ...up,
      ...Object.keys(I.byEx)
        .filter(id => !up.includes(id))
        .sort((a, b) => (at(a) < at(b) ? 1 : at(a) > at(b) ? -1 : exName(a).localeCompare(exName(b))))
    ],
    shown = ui.dashMore?.['lifts'] ? all : all.slice(0, LIFTS_SHOWN);
  const line = (id: string): Part => spark(I.exStats[id]?.trend.line ?? [], up.includes(id));
  const of = (word: Score['word']): Score[] => I.scores.filter(sc => sc.word === word);
  // Falling before no gain, each the longest first.
  const weak = [of('down'), of('flat')].flatMap(xs => xs.sort((x, y) => y.weeks - x.weeks));
  const names = (label: string, xs: readonly Score[]): Part =>
    xs.length ? kv(label, andList(xs.map(x => ML[x.m] || x.m))) : nothing;
  const muscles = html`${weak.map(sc =>
    navRow(ML[sc.m], 'muscleOpen', {
      sub: `${sc.word === 'down' ? 'Falling' : 'No gain'} over ${sc.weeks} weeks`,
      data: { m: sc.m }
    })
  )}${names('Rising', of('up'))}${names('Some lifts up, some down', of('mixed'))}${names('No clear change', of('unclear'))}`;
  const said = I.scores.some(sc => sc.word !== 'early');
  return section({
    sk: 'dash:exercise',
    key: 'exercise',
    id: 'sec-exercise',
    title: 'Strength',
    sub: all.length ? html`<b>${exName(all[0])}</b> ${cameSaid(all[0])}` : 'Nothing logged yet',
    viz: all.length ? line(all[0]) : nothing,
    help: 'sec-exercise',
    helpBody: `Each lift's best set, first and latest. "Up" shows once its line has clearly risen over ${LINE.from / WEEK_DAYS} weeks or more. A weak spot is a muscle whose lifts fall, or show no gain in ${LINE.hold / WEEK_DAYS} weeks.`,
    body: all.length
      ? html`${shown.map(id =>
          navRow(exName(id), 'liftOpen', { sub: cameSaid(id), value: line(id), data: { ex: id } })
        )}${all.length > shown.length ? moreButton('lifts', `${all.length - shown.length} More ${all.length - shown.length === 1 ? 'Lift' : 'Lifts'}`) : nothing}${said ? html`<h4 class="gl">By Muscle</h4>${muscles}` : nothing}`
      : html`<p class="muted u-m0">Every lift you log is listed here, with how far it has come.</p>`
  });
}

/* ---------- Stats ---------- */

/** Stats, as a template of the log and `ui`; its charts are drawn after it (graphs.ts, mountCharts). */
export function viewDash(): TemplateResult {
  const I = IDX(),
    n = state.sessions.length;
  return html`${slotted('dash', [
    [null, pageTitle('', 'Stats', n ? '' : 'Nothing logged yet')],
    [
      null,
      n
        ? html`${tilesPart()}${changeCard()}`
        : html`<div class="card"><p class="u-m0"><b>No workouts yet.</b> Each section fills in as you log. ${tipButton('To see a full **Stats** page now, load demo data in **Settings**.', 'About Stats')}</p></div>`
    ],
    ['toward', towardSec()],
    ['exercise', strengthSec(I)],
    ['records', recordsSec(I)],
    ['volume', musclesSec(I)],
    ['consistency', consistencySec()],
    ['body', bodySec()]
  ])}${tabFoot('dash')}`;
}

/* ---------- what Stats does ---------- */

/** The element a tap came from, as the page's dispatch hands it (data-act). */
type Tap = { dataset: DOMStringMap };

/** Stats' actions, by the data-act their buttons carry: none changes the log but the block length. */
export const DASH_ACTS: Readonly<Record<string, (t: Tap) => void>> = {
  chartRange(t) {
    const { id, v } = t.dataset;
    if (!id || !v || !RANGES.some(r => r[0] === v)) return;
    ui.rng[id] = v;
    rerenderKeepScroll();
  },
  dashMore(t) {
    const { k } = t.dataset;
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
  },
  muscleOpen(t) {
    openMuscle(t.dataset.m);
  },
  bestsOpen() {
    openModal({ kind: 'bests' });
  },
  weekSetsOpen() {
    openModal({ kind: 'weekSets' });
  },
  blockLenOpen() {
    openModal({ kind: 'blockLen' });
  },
  blockLenSet(t) {
    blockLenPick(t.dataset.v);
  },
  /** The library, for the lift a goal is set on. */
  goalPick() {
    openModal({ kind: 'picker', mode: 'goal', title: 'Goal for Which Lift?', q: '' });
  }
};
