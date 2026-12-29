/* Stats: what the log says, answer first: how strength is moving and where to focus, then a section a question: what to
   work toward, whether each lift is getting stronger, the records (statsrecords.ts), whether each muscle gets enough (statsmuscles.ts), how steady the training is (statsweeks.ts), and
   the body (statsbody.ts). A fold says its section's answer; a lift or a muscle anywhere opens its own page. Every number
   is read from the analytics the other screens read, so a tile and the section under it cannot disagree. The charts are
   drawn after the screen, from graphs.ts. */

import { html, nothing } from 'lit-html';
import type { TemplateResult } from 'lit-html';
import { ML } from './library';
import { fmtDate } from './format';
import { BEST_WEEKS, RECENT_DAYS, RECENT_WEEKS } from './formulas';
import { RANGES } from './charts';
import { goalOk } from './goals';
import { LINE, REAL_PCT } from './trend';
import { PR_BEST } from './prs';
import { estInLoad, estSaid } from './loads';
import { REGION_KEY, prefSet } from './storage';
import { REGION_WKS } from './layout';
import {
  EX,
  exName,
  IDX,
  liftsMoving,
  liftU,
  losing,
  newLift,
  noBody,
  weakSpots,
  withinReach,
  goalState
} from './live';
import type { Idx, Score } from './model';
import { state, ui } from './store';
import { fmtE, goalWords, liftWord, liftsWithPR, noLog, recent4w, setShort } from './display';
import { cameSaid, gainShown } from './liftview';
import { focusCard, weakRow } from './change';
import { recordsSec } from './statsrecords';
import { musclesSec } from './statsmuscles';
import { blockLenPick, consistencySec } from './statsweeks';
import { bodySec } from './statsbody';
import { PERCENT, WEEK_DAYS, addDays, andList, today } from './util';
import { dirMark, kv, navRow, pageTitle, section, slotted, sparkPoints, tabFoot, tap, tipButton } from './view';
import type { Dir, Part } from './view';
import { openModal, rerenderKeepScroll, openMuscle } from './page';

/* ---------- the opening: how far the lifts have come, and where to focus ---------- */

/** The lifts Progress names. */
const PROGRESS_ROWS = 3;
/** What a lift's arrow still waits for, "3 of 7 workouts", where only more of them can bring it; empty for any other. */
function waitSaid(id: string): string {
  const t = IDX().exStats[id]?.trend;
  if (t?.word !== 'early' || noBody(EX(id))) return '';
  const weeks = LINE.from / WEEK_DAYS;
  return t.n <= LINE.workouts
    ? `${t.n} of ${LINE.workouts + 1} workouts`
    : `${Math.min(t.weeks, weeks - 1)} of ${weeks} weeks`;
}
/* Results before attendance (V, 2026-12-27): the lifts going up by name, the fastest first, as Today's Lifts Moving has
   them; with none up, the ones of the last weeks whose sets came furthest, each with its mark and its sets, and what one
   too new for an arrow still waits for. No line says that nothing is up (V, 2026-12-28), and never a count of lifts up,
   stuck or down (V, 2026-12-13). */
/** Progress: three lifts, first to latest best set, and the lifts with a PR lately. */
function progressCard(I: Idx): TemplateResult {
  const up = liftsMoving().map(m => m.id),
    ids = (up.length ? up : byGain(I)).slice(0, PROGRESS_ROWS),
    prs = liftsWithPR(recent4w().prs);
  return html`<section class="nx3 prog"><h3>Progress</h3>${ids.map(id =>
    navRow(exName(id), 'liftOpen', {
      sub: cameSaid(id),
      value: waitSaid(id) || spark(id),
      data: { ex: id }
    })
  )}${up.length && ids.some(newLift) ? html`<p class="muted">New lifts go up fast at first.</p>` : nothing}${prs ? navRow(`PRs on ${prs} ${liftWord(prs)}`, 'goDash', { sub: `Last ${RECENT_WEEKS} weeks`, data: { sec: 'records' } }) : nothing}</section>`;
}
/** The lifts of the last weeks, the furthest come first; those with no gain to show in the order they were last done. */
function byGain(I: Idx): string[] {
  const from = addDays(today(), 1 - RECENT_DAYS),
    ids = byLast(I),
    now = ids.filter(id => (I.byEx[id]?.at(-1)?.date ?? '') >= from),
    gain = new Map(now.map(id => [id, Math.max(0, gainShown(id))]));
  return now.length ? now.sort((a, b) => (gain.get(b) ?? 0) - (gain.get(a) ?? 0)) : ids;
}
/** Every lift logged, the last done first. */
function byLast(I: Idx): string[] {
  const at = (id: string): string => I.byEx[id]?.at(-1)?.date ?? '';
  return Object.keys(I.byEx).sort((a, b) =>
    at(a) < at(b) ? 1 : at(a) > at(b) ? -1 : exName(a).localeCompare(exName(b))
  );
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
        ? `Done ${fmtDate(s.before)}, before you set it`
        : s.noBw
          ? 'Needs a weigh-in'
          : s.cur == null
            ? `Not done in ${BEST_WEEKS} weeks`
            : estInLoad(ex) && s.stated
              ? `Best estimate now ${fmtE(ex, s.cur)} ${liftU(ex)}`
              : 'Going by your best set';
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
  return near.every(r => !r.k) ? html`<b>A PR next time</b> on ${on}` : html`<b>A PR is close</b> on ${on}`;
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
    helpBody: `PRs you could hit next workout, at its target weight or with a rep or two more. Goals go by your best estimate from the last ${BEST_WEEKS} weeks.`,
    body: html`${
      near.length ? html`<h4 class="gl">PRs in Reach</h4>${list(nearAll, near.map(nearRow), 'near')}` : nothing
    }${goals.length ? html`<h4 class="gl">Your Goals</h4>${list(goalsAll, goals.map(goalRow), 'goals')}` : nothing}${
      near.length || goals.length
        ? nothing
        : html`<p class="muted u-m0">${noLog() ? 'Fills in after a few workouts.' : 'No PR in reach next workout. Set a goal to give a lift something to chase.'}</p>`
    }<div class="row u-mt10"><button type="button" class="btn sm" data-act="goalPick">+ Goal</button></div>`
  });
}

/* ---------- Strength: how far each lift has come ---------- */

/** The lifts Strength lists before the rest are asked for. */
const LIFTS_SHOWN = 8;
/** The box of a lift's line in its row, in px. */
const LINE_BOX = { w: 64, h: 24, pad: 2 } as const;
/** The least a lift's line spans, in percent: twice a real change, so one that holds still looks still. */
const LINE_LEAST = 2 * REAL_PCT;
/** A small line of a lift's readings, in its mark's color. */
function spark(id: string): Part {
  const { line: v, word } = IDX().exStats[id]?.trend ?? { line: [], word: null };
  if (v.length < 2) return nothing;
  const { w, h, pad } = LINE_BOX;
  return html`<svg class=${word === 'up' ? 'lspark green' : word === 'down' ? 'lspark yellow' : 'lspark'} width=${w} height=${h} viewBox=${`0 0 ${w} ${h}`} aria-hidden="true"><polyline points=${sparkPoints(v, w, h, pad, LINE_LEAST)}></polyline></svg>`;
}

/* Strength is every lift in the lifter's own sets, the ones going up first, then the latest done; and by muscle, the weak
   spots, one whose lifts fall or show no gain, each opening its page. Never a count of lifts stuck or down (V, 2026-12-13:
   a lifter is not expected to beat every lift every month). A muscle it is too early to say of is left out. */
/** Strength: each lift and how far it has come, then the muscles by strength, the weak spots first. */
function strengthSec(I: Idx): TemplateResult {
  const up = liftsMoving().map(m => m.id),
    all = [...up, ...byLast(I).filter(id => !up.includes(id))],
    shown = ui.dashMore?.['lifts'] ? all : all.slice(0, LIFTS_SHOWN);
  const of = (word: Score['word']): Score[] => I.scores.filter(sc => sc.word === word);
  const weak = weakSpots(),
    direct = of('up').filter(x => !x.indirect),
    // No gain to see, yet not behind the others: a fact, not a weak spot.
    steady = of('flat').filter(x => !weak.includes(x));
  const names = (mark: Part, label: string, xs: readonly Score[]): Part =>
    xs.length ? kv(html`<span class="u-wsnw">${mark} ${label}</span>`, andList(xs.map(x => ML[x.m] || x.m))) : nothing;
  const m = (d: Dir): Part => dirMark(d, { said: true });
  // A muscle the app can't tell of yet is left out, as its page leaves it out.
  const muscles = html`${weak.map(weakRow)}${names(m('up'), 'Stronger', of('up'))}${names(m('flat'), losing() ? 'Holding' : 'No gain', steady)}${names(
    m('down'),
    'Weaker',
    of('down').filter(x => !weak.includes(x))
  )}${names(html`${m('up')}${m('down')}`, 'Some up, some down', of('mixed'))}`;
  const said = I.scores.some(sc => sc.word !== 'early' && sc.word !== 'unclear');
  return section({
    sk: 'dash:exercise',
    key: 'exercise',
    id: 'sec-exercise',
    title: 'Strength',
    // The lifts are named above, in Progress; here, the muscles.
    sub: !all.length
      ? 'Nothing logged yet'
      : direct.length
        ? html`${m('up')} <b>${andList(direct.map(x => ML[x.m]))}</b>`
        : 'Every lift and muscle',
    help: 'sec-exercise',
    helpBody: `Up arrow: getting stronger. Down arrow: getting weaker. Bar: no gain in ${LINE.hold / WEEK_DAYS} weeks or more. Dot: can't tell yet. You get an arrow after ${LINE.workouts + 1} workouts over ${LINE.from / WEEK_DAYS} weeks or more, if the change is clear. The **Guide** has the math.`,
    body: all.length
      ? html`${shown.map(id =>
          navRow(exName(id), 'liftOpen', { sub: cameSaid(id), value: spark(id), data: { ex: id } })
        )}${all.length > shown.length ? moreButton('lifts', `${all.length - shown.length} More ${all.length - shown.length === 1 ? 'Lift' : 'Lifts'}`) : nothing}${said ? html`<h4 class="gl">By Muscle</h4>${muscles}` : nothing}`
      : html`<p class="muted u-m0">Every lift you log shows up here, with how far it's come.</p>`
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
        ? html`${progressCard(I)}${focusCard()}`
        : html`<div class="card"><p class="u-m0"><b>No workouts yet.</b> Each section fills in as you log. ${tipButton('To see a full **Stats** page now, load demo data in **Settings**.', 'About Stats')}</p></div>`
    ],
    ['toward', towardSec()],
    ['exercise', strengthSec(I)],
    ['records', recordsSec(I)],
    ['volume', musclesSec(I)],
    ['body', bodySec()],
    ['consistency', consistencySec()]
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
