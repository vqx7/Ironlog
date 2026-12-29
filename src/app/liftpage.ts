/* A lift's own page, opened from its name wherever it is shown: how far it has come and what is next at the top, then
   every workout of it, its records, its goal, what its weight goes by and how it is done. One machine at a time, the one
   it was last done on until another is picked, since a weight on one says nothing of another (liftview.ts). */

import { html, nothing } from 'lit-html';
import { onMachine, everySet } from './model';
import {
  IDX,
  EX,
  nextWith,
  noBody,
  liftU,
  exInjury,
  holds,
  pushes,
  bestsOn,
  exOn,
  liftMachines,
  weekStart,
  planFor,
  activeRoutine,
  shownEx,
  askLines,
  breakOn,
  brief,
  askSaid,
  behindNext,
  easierText,
  saidLoad,
  loadLabel,
  bwAt,
  machineKey,
  rewards,
  sinceBack,
  listLabel,
  sortedSessions,
  goalState,
  freeMode
} from './live';
import { machineName, fmtE, setShort, trendLine, setsDone, prWords, goalWords, machineSetup } from './display';
import { fmtDate, WEEKDAYS, awayWords } from './format';
import { gearWord, injLabel, ML, noE1, onMachines } from './library';
import type { Exposure, ExerciseLike, Pr } from './model';
import type { Records } from './bests';
import { state, ui } from './store';
import {
  liftWhatShown,
  whatWord,
  liftRange,
  LIFT_RANGES,
  LIFT_CHART,
  liftMachineShown,
  liftWhats,
  chartReads,
  cameSaid
} from './liftview';
import type { LiftReads, LiftWhat } from './liftview';
import { loadNote, estSaid, estInLoad } from './loads';
import type { Part } from './view';
import { BEST_WEEKS } from './formulas';
import { LINE, behind, trendSaid } from './trend';
import { WEEK_DAYS, addDays, r1, today, daysBetween, dayOfWeek, count, PERCENT } from './util';
import { dirMark, tipButton, tap, chartsLoading, markup, navRow, section, group, pickRow } from './view';
import { weeksSpan } from './charts';
import { PR_ICON, NOTE_ICON } from './icons';
import { planOn } from './routines';
import { whyTarget } from './session';
import { raisesLoad } from './engine';
import type { Plan } from './types';
import type { TemplateResult } from 'lit-html';
import { sessionWord, sessionTag } from './logindex';
import { goalGap, goalOk } from './goals';
import { rewardName } from './rewardspage';
import { gearSaid, stepsSaid, howToRow } from './sheetslift';
import { closeX } from './sheetsmisc';
import { LIMITS } from './records';

/** The workouts and the PRs a lift's page lists before the rest are asked for. */
const WORKOUTS_SHOWN = 8,
  PRS_SHOWN = 5;
/** The lines of sets a lift's next workout is said in, one under the other; one of more is said in one line. */
const LINES_SHOWN = 4;

/* "e1RM" is a lifter's word few new lifters know, so it is said as an estimate and the tip names it. */
const ESTIMATE_TIP =
  'Best estimate, or e1RM: the most you could likely lift once, going by your strongest set. Not a tested max.';

/** A machine of a lift as its page names it: its name, or the day it was begun. */
function machineSaid(exId: string, mk: string): string {
  const first = onMachine(IDX().byEx[exId] ?? [], mk)[0];
  return machineName(exId, mk) ?? (first ? `Since ${fmtDate(first.date)}` : gearWord(EX(exId)));
}

/* ---------- the top: where it stands ---------- */

/** A lift not done for this many weeks says so under its name, planned or not (a choice). */
const LONG_SINCE = 3;
/** When a lift was last done, with the weeks since once they are many; empty before a first time. */
function lastDone(last: Exposure | undefined): string {
  if (!last) return '';
  const n = Math.floor(daysBetween(last.date, today()) / WEEK_DAYS);
  return `Last done ${fmtDate(last.date)}${n >= LONG_SINCE ? `, ${n} weeks ago` : ''}`;
}
/** What stands under a lift's name: when it comes next and in what workout, and when it was last done where that is long ago or no day plans it. */
function whenSaid(exId: string, last: Exposure | undefined): string {
  const next = nextWith(exId),
    done = lastDone(last);
  if (next) {
    const when = next.d ? `${dayWord(next.d)}: ${next.day.name}` : next.day.name;
    return / weeks ago$/.test(done) ? `${when} · ${done}` : when;
  }
  const gone = state.exercises.some(e => e.id === exId && !e.archived)
    ? 'Not in your routine now'
    : 'Not in your library now';
  // One who follows no routine has none for a lift to be out of.
  return done ? (freeMode() ? done : `${gone} · ${done}`) : gone;
}

/** What a lift's biggest number is of. */
function bestWord(ex: ExerciseLike, by: LiftReads['by']): string {
  if (by === 'estimate') return `Best estimate for 1 rep${loadNote(ex)}`;
  if (by === 'strength') return `Best set${loadNote(ex)}`;
  return ex.timed ? 'Longest hold' : 'Most reps in a set';
}
/** The number itself. */
function bestNumber(ex: ExerciseLike, by: LiftReads['by'], best: Records): Part {
  const { est, top } = best;
  if (by === 'estimate' && est) return html`${fmtE(ex, est.v)}<small>${liftU(ex)}</small>`;
  return top ? setShort(ex, top.p) : nothing;
}

/** How a lift's trend was read, behind an i: the rate, over how many workouts, or what one needs. */
function trendTip(exId: string): string {
  const t = IDX().exStats[exId]?.trend;
  if (!t) return '';
  if (t.word === 'early' && noBody(EX(exId))) return 'Log your bodyweight to compare sets at different weights.';
  if (t.word === 'early')
    return `You get an arrow after ${LINE.workouts + 1} workouts over ${LINE.from / WEEK_DAYS} weeks or more, if the change is clear. One good day isn't enough.`;
  const said = trendLine(exId);
  if (!t.word && !said) {
    const hurt = exInjury(EX(exId)),
      st = IDX().exStats[exId];
    return hurt
      ? `No trend while your ${injLabel(hurt).toLowerCase()} is healing.`
      : st?.last.building
        ? 'Working back up after dropping the weight.'
        : holds(exId)
          ? pushes()
            ? "You're holding its weight."
            : 'All your weights are on hold.'
          : '';
  }
  if (t.week == null || t.margin == null) return said && `${said}.`;
  const pct = `${t.week > 0 ? '+' : ''}${r1(t.week)}%`;
  return `${said ? `${said}. ` : ''}About ${pct} a week, give or take ${r1(Math.max(t.margin, PCT_SHOWN))}%, by weight and reps over ${t.n} workouts.${
    t.word === 'unclear' ? " That's less than one good or bad day can change it." : ''
  }`;
}
/** A lift's best, how far it has come, and its chart. */
function standPart(exId: string, mk: string): Part {
  const all = IDX().byEx[exId] ?? [],
    best = bestsOn(exId, mk);
  if (!all.length || !best) return nothing;
  const ex = exOn(exId, mk),
    reads = chartReads(exId, mk),
    latest = all[all.length - 1]?.mk === mk,
    tip = [reads.by === 'estimate' ? ESTIMATE_TIP : '', latest ? trendTip(exId) : ''].filter(Boolean).join(' ');
  return html`<div class="lp-n"><div class=${reads.by === 'estimate' ? 'b' : 'b byset'}>${bestNumber(ex, reads.by, best)}</div><div class="w"><b>${cameSaid(exId, mk)}</b>${bestWord(ex, reads.by)}${tip ? html` ${tipButton(tip, 'About these numbers')}` : nothing}</div></div>${chartPart(exId, mk)}`;
}
/** The machines of a lift done on more than one, the one shown on. */
function machinesPart(exId: string, mk: string): Part {
  const ms = liftMachines(exId);
  return ms.length > 1
    ? html`<div class="chips u-mt12" role="group" aria-label=${gearWord(EX(exId))}>${ms.map(
        m =>
          html`<button type="button" class=${m.key === mk ? 'chip on' : 'chip'} aria-pressed=${String(m.key === mk)} ${tap('liftMachine', { ex: exId, k: m.key })}>${machineSaid(exId, m.key)}</button>`
      )}</div>`
    : nothing;
}
/** A lift's chart with its range and what it shows. */
function chartPart(exId: string, mk: string): Part {
  const what = liftWhatShown(exId, mk),
    { points, said } = chartReads(exId, mk, what);
  if (points.length < 2) return nothing;
  const a = points[0],
    z = points[points.length - 1],
    word = whatWord(exId, mk, what),
    weeks = weeksSpan(a.x.date, weekStart),
    on = liftRange(points.map(p => p.x.date));
  const ranges = LIFT_RANGES.filter((_, i) => i === 0 || weeks > LIFT_RANGES[i - 1][2]);
  return html`<div class="chartbox lp-c"><canvas id="chEx" role="img" aria-label=${`${word} by workout: ${said(a)} on ${fmtDate(a.x.date)}, ${said(z)} on ${fmtDate(z.x.date)}`}></canvas></div>${chartsLoading()}
<div class="chips u-mt8">${
    ranges.length > 1
      ? ranges.map(
          ([k, l]) =>
            html`<button type="button" class=${k === on ? 'chip on' : 'chip'} aria-pressed=${String(k === on)} ${tap('chartRange', { id: LIFT_CHART, v: k })}>${l}</button>`
        )
      : nothing
  }<button type="button" class="chip dd" aria-haspopup="dialog" ${tap('liftWhatOpen', { ex: exId })}>${word}</button></div>`;
}

/* ---------- what is next ---------- */

/** The smallest change a percent shows, one decimal: a margin under it is said as it. */
const PCT_SHOWN = 0.1;
/** The letters a weekday is cut to beside a workout's name: "Wed". */
const DAY_LETTERS = 3;
/** The word of the day a lift comes next: "today", else the weekday, or the date where it is a week or more off. */
const dayWord = (d: string): string =>
  d === today()
    ? 'Today'
    : daysBetween(today(), d) < WEEK_DAYS
      ? WEEKDAYS[dayOfWeek(d)].slice(0, DAY_LETTERS)
      : fmtDate(d);

/** What a lift is asked next, in the words Today and the workout ask it in, and what brings its next weight; nothing on one deleted from the library, or neither planned nor done yet. */
function nextPart(exId: string): Part {
  const next = nextWith(exId);
  if (EX(exId).archived || (!next && !IDX().byEx[exId])) return nothing;
  const it = next?.day.items.find(x => x.exId === exId),
    plan = next && it ? planOn(next.day, it) : planFor(exId, activeRoutine()),
    ex = it ? shownEx(it) : EX(exId),
    // Out of the routine and done today, its next time is a later day too.
    on = next?.d ?? (!next && IDX().byEx[exId]?.at(-1)?.date === today() ? addDays(today(), 1) : undefined),
    // Asked for the day it comes next: on the day it was done, that is a later one, not a second go today.
    { lines } = askLines(exId, plan, { deload: breakOn(on ?? today())?.k === 'deload', before: on });
  const rows = lines.length > LINES_SHOWN ? [brief(ex, lines)] : lines.map(l => askSaid(ex, l)),
    lead = lines.find(l => l.sg.brings != null) ?? lines[0],
    { sg } = lead,
    why = sg.target ? whyTarget(sg) : '',
    st = IDX().exStats[exId],
    way = st?.fresh && behind(st.trend) ? st.trend : null,
    down = way
      ? html`${dirMark(way.word === 'down' ? 'down' : 'flat', { said: true })} ${`${trendSaid(way)}. ${behindNext(exId)}`.trim()}`
      : '';
  const say = [
    sg.brings != null ? bringsSaid(ex, lead.plan, sg.brings) : (sg.reason ?? ''),
    down,
    st?.easier ? easierText(ex, st.easier, raisesLoad(sg)) : '',
    st?.fade
      ? `Your last set at ${saidLoad(ex, st.fade.w, st.fade.u)} is now ${st.fade.to} ${ex.timed ? 'seconds' : 'reps'} behind your first. Rest longer between sets.`
      : ''
  ].filter(Boolean);
  return html`<section class="nx3" id="liftNext"><h3>${!next ? 'Next Time' : next.d ? `Next, ${dayWord(next.d)}` : 'Next'}${why ? html` ${tipButton(why, 'Why this target')}` : nothing}</h3>${rows.map(
    r =>
      html`<b>${[r.load, r.hurt ? '' : r.need].filter(Boolean).join(', ')}</b>${r.hurt ? html`<span class="ij">${r.need}</span>` : nothing}`
  )}${say.map(t => html`<span>${t}</span>`)}</section>`;
}
/** What brings a lift's next weight: "3 sets of 8 bring 210 lb". */
function bringsSaid(ex: ExerciseLike, plan: Pick<Plan, 'sets' | 'repMax'>, w: number): string {
  const n = +plan.sets;
  return `Hit ${count(n, ex.timed ? 'hold' : 'set')} of ${plan.repMax}${ex.timed ? 's' : ''} and ${loadLabel(ex, w)}${ex.bw ? '' : ` ${liftU(ex)}${loadNote(ex)}`} is next.`;
}

/* ---------- its workouts, records and goal ---------- */

/** A lift's PRs on one machine, the latest first. */
function prsOn(exId: string, mk: string): Pr[] {
  const on = new Set(onMachine(IDX().byEx[exId] ?? [], mk).map(x => x.sid));
  return IDX().prs.filter(p => p.big && p.exId === exId && p.sid != null && on.has(p.sid));
}
const prMark = html`<span class="prb" role="img" aria-label="PR">${markup(PR_ICON)}</span>`;

/** The two numbers a lifter looks for: the heaviest set and how many PRs. */
function tilesPart(exId: string, mk: string): Part {
  const best = bestsOn(exId, mk),
    prs = prsOn(exId, mk);
  if (!best?.heavy) return nothing;
  const tile = (name: string, v: string, sub: string): TemplateResult =>
    html`<button type="button" data-act="liftRecords"><i>${name}</i><b>${v}</b><span>${sub}</span></button>`;
  return html`<div class="t2">${tile(EX(exId).assist ? 'Least Help' : 'Heaviest', setShort(exOn(exId, mk), best.heavy.p), fmtDate(best.heavy.date))}${tile('PRs', String(prs.length), prs.length ? `last ${fmtDate(prs[0].date)}` : 'none yet')}</div>`;
}

/** Every workout of a lift, on every machine, the latest first: its sets, what the day was, and the PRs marked. */
function workoutsPart(exId: string): Part {
  const all = [...(IDX().byEx[exId] ?? [])].reverse();
  if (!all.length) return nothing;
  const big = new Set(
      IDX()
        .prs.filter(p => p.big && p.exId === exId)
        .map(p => p.sid)
    ),
    many = liftMachines(exId).length > 1,
    shown = ui.dashMore?.[`lift:${exId}`] ? all : all.slice(0, WORKOUTS_SHOWN);
  const row = (x: Exposure): TemplateResult => {
    const ex = exOn(exId, x.mk),
      s = state.sessions.find(q => q.id === x.sid),
      sets = s?.ex.filter(b => b.exId === exId).flatMap(b => b.sets) ?? [],
      word = sessionWord(x),
      est = estSaid(ex) && x.best != null ? `${fmtE(ex, x.best)} ${liftU(ex)}` : '';
    return navRow(
      html`${fmtDate(x.date)}${many ? html` <small class="muted">${machineSaid(exId, x.mk)}</small>` : nothing}${word ? html` <span class="tag">${sessionTag(word)}</span>` : nothing}`,
      'wkOpen',
      {
        sub: sets.length
          ? setsDone(ex, sets, true)
          : everySet(x)
              .map(p => setShort(ex, p))
              .join(', '),
        value:
          big.has(x.sid) || est
            ? html`${big.has(x.sid) ? prMark : nothing}${est ? html`<span class="est">${est}</span>` : nothing}`
            : undefined,
        data: { id: x.sid }
      }
    );
  };
  return section({
    sk: 'lift:workouts',
    title: 'Every Workout',
    sub: `${all.length} since ${fmtDate(all[all.length - 1].date)}`,
    def: true,
    body: html`${group(shown.map(row))}${all.length > shown.length ? html`<button type="button" class="btn sm" ${tap('dashMore', { k: `lift:${exId}` })}>Show All ${all.length}</button>` : nothing}${EX(exId).bw ? bodyPart(exId) : nothing}`
  });
}

/** A best estimate against the lifter's bodyweight, for a lift whose estimate is a load on one bar. */
function ofBody(ex: ExerciseLike, est: number): string {
  const bw = state.bodyweights.length ? bwAt(today()) : null;
  return bw && estInLoad(ex) ? ` · ${(est / bw).toFixed(2)}× bodyweight` : '';
}
/** A lift's records on the machine shown: its bests, the most reps at each weight, the best since a long break, and its latest PRs. */
function recordsPart(exId: string, mk: string): Part {
  const r = bestsOn(exId, mk);
  if (!r?.heavy) return nothing;
  const ex = exOn(exId, mk),
    said = estSaid(ex),
    many = liftMachines(exId).length > 1;
  const at = (name: string, x: { date: string; sid: string }, value: string, note = ''): TemplateResult =>
    navRow(name, 'wkOpen', { sub: `${fmtDate(x.date)}${note}`, value: html`<b>${value}</b>`, data: { id: x.sid } });
  /** A lift's bests as rows: the heaviest set, and the best estimate, or the best set where it is another. */
  const bests = (b: Pick<Records, 'heavy' | 'est' | 'top'>): Part[] => [
    b.heavy ? at(ex.assist ? 'Least Help' : 'Heaviest', b.heavy, setShort(ex, b.heavy.p)) : nothing,
    said && b.est
      ? at(
          'Best Estimate',
          b.est,
          `${fmtE(ex, b.est.v)} ${liftU(ex)}`,
          `, from ${setShort(ex, b.est.p)}${ofBody(ex, b.est.v)}`
        )
      : b.top && b.heavy && b.top.p !== b.heavy.p
        ? at('Best Set', b.top, setShort(ex, b.top.p))
        : nothing
  ];
  const back = mk === machineKey(exId) ? sinceBack(exId) : null,
    older = !!back && [r.heavy, said ? r.est : r.top].some(x => !!x && x.date < back.from),
    prs = prsOn(exId, mk).slice(0, PRS_SHOWN),
    // Every step the lift has crossed, the latest first: Rewards shows its highest of each kind.
    won = rewards()
      .all.filter(e => e.exId === exId)
      .sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : b.n - a.n));
  return section({
    sk: 'lift:records',
    id: 'lift-records',
    title: 'Records',
    sub: `${ex.assist ? 'Least help' : 'Heaviest'} ${setShort(ex, r.heavy.p)}`,
    body: html`${many ? html`<p class="small muted u-m0-0-8">${machineSaid(exId, mk)}. Each ${gearWord(ex).toLowerCase()} has its own.</p>` : nothing}
${group(bests(r))}
${back && older ? group(bests(back), `Best Since Your Break, After ${awayWords(back.away)} Off`) : nothing}
${group(
  r.front.map(f =>
    at(
      ex.bw && !f.p.w ? 'Bodyweight' : `${listLabel(ex, f.p.w, f.p.u, true)}`,
      f,
      `${f.p.r}${ex.timed ? 's' : f.p.r === 1 ? ' rep' : ' reps'}`
    )
  ),
  ex.timed ? 'Longest at Each Weight' : 'Most Reps at Each Weight'
)}
${
  prs.length
    ? group(
        prs.map(p => {
          const w = prWords(p);
          return navRow(w.tag, 'wkOpen', { sub: fmtDate(p.date), value: html`<b>${w.val}</b>`, data: { id: p.sid } });
        }),
        'Latest PRs'
      )
    : nothing
}
${
  won.length
    ? group(
        won.map(e =>
          navRow(e.kind === 'goal' ? `Goal: ${rewardName(e)}` : rewardName(e), 'wkOpen', {
            sub: fmtDate(e.date),
            data: { id: e.sid }
          })
        ),
        'Earned'
      )
    : nothing
}
<p class="small muted">Most reps at each weight, unless a heavier set matched it. Warm-ups and drop sets left out.</p>`
  });
}

/** A lift's goal in words: the goal, where it stands, and how that is read; null with none. */
function goalSaid(exId: string): { goal: string; stands: string; tip: string } | null {
  const ex = EX(exId),
    s = goalState(exId);
  if (!ex.goal || !s) return null;
  const goal = goalWords(ex, ex.goal),
    near = s.pct != null && s.pct >= PERCENT,
    gap = s.cur == null ? '' : fmtE(ex, goalGap({ g: s.g, cur: s.cur }));
  // Done before it was set, and within reach by the last weeks: said so, since it is reached only by a set from that day on.
  const again = !s.hit && !!s.before && near;
  const stands = s.hit
    ? `reached ${fmtDate(s.hit)}`
    : again && s.before
      ? `done ${fmtDate(s.before)}, before you set it`
      : s.noBw
        ? 'add a weigh-in to see how close'
        : s.pct == null
          ? `no sets in the last ${BEST_WEEKS} weeks`
          : near
            ? 'within reach'
            : `${Math.floor(s.pct)}% there${estInLoad(ex) && s.stated && +gap > 0 ? `, about ${gap} ${liftU(ex)} to go` : ''}`;
  const tip = s.hit
    ? 'You did that many reps at that weight or heavier.'
    : again
      ? 'You did this before setting the goal. Do it again and it counts as reached.'
      : near
        ? `Going by your last ${BEST_WEEKS} weeks, you could hit ${goal} now if you went all out. Do it in a working set and it counts as reached.`
        : `How close your best estimate from the last ${BEST_WEEKS} weeks is to an all-out ${goal}. Your targets get you there step by step.`;
  return { goal, stands, tip };
}
/** A lift's goal: where it stands, and the way to set or change it. */
function goalPart(exId: string): Part {
  const ex = EX(exId);
  if (ex.archived || !goalOk(ex)) return nothing;
  const g = goalSaid(exId);
  return section({
    sk: 'lift:goal',
    title: 'Goal',
    sub: g ? `${g.goal}, ${g.stands}` : 'None set',
    body: html`${g ? html`<p>${g.stands.charAt(0).toUpperCase()}${g.stands.slice(1)}. ${tipButton(g.tip, 'About this goal')}</p>` : nothing}<button type="button" class="btn sm" ${tap('goalOpen', { ex: exId })}>${g ? 'Change Goal' : 'Set a Goal'}</button>`
  });
}

/* ---------- what its weight goes by, and how it is done ---------- */

/** What a lift is done on and its load step, its weight held; "Change" opens "Weight and Equipment", its muscles, videos and own settings under it. */
function gearPart(exId: string): Part {
  const e = state.exercises.find(x => x.id === exId && !x.archived);
  if (!e) return nothing;
  const ex = EX(exId);
  return html`${section({
    sk: 'lift:gear',
    title: 'Weight and Equipment',
    sub: `${gearSaid(exId)} · ${stepsSaid(exId)}`,
    body: html`<button type="button" class="btn sm" ${tap('equipOpen', { ex: exId })}>Change</button>`
  })}${section({
    sk: 'lift:how',
    title: 'Muscles and How-To',
    sub: [ex.primary, ...ex.secondary].map(k => ML[k]).join(', '),
    body: group([
      navRow('Muscles Worked', 'bMus', { data: { ex: exId } }),
      howToRow(ex),
      navRow('Edit Exercise', 'exEdit', { sub: 'Name, muscles, equipment, load step', data: { ex: exId } })
    ])
  })}`;
}

/** What a bodyweight lift's numbers need: a weigh-in, or that the first one stands for the workouts before it. */
function bodyPart(exId: string): Part {
  const first = state.bodyweights.reduce<string | null>((d, b) => (d == null || b.date < d ? b.date : d), null);
  if (first == null)
    return noE1(EX(exId))
      ? nothing
      : html`<p class="small muted u-mt8">Log your bodyweight to compare sets at different weights. <button type="button" class="linkbtn tall" data-act="bwOpen" data-ex=${exId}>Add Bodyweight</button></p>`;
  const n = (IDX().byEx[exId] ?? []).filter(x => x.date < first).length;
  return n
    ? html`<p class="small muted u-mt8">${count(n, 'workout')} from before your first weigh-in, ${fmtDate(first)}, ${n === 1 ? 'uses' : 'use'} that bodyweight.</p>`
    : nothing;
}

/** A lift's page. */
export function liftPage(p: { ex: string }): TemplateResult {
  const exId = p.ex,
    ex = EX(exId),
    all = IDX().byEx[exId] ?? [],
    mk = liftMachineShown(exId),
    noted = !!ex.note || !!machineSetup(exId, mk) || pastNotes(exId).length > 0;
  return html`<button type="button" class="bk" data-act="pageUp">Back</button>
<div class="ph q"><div><h2>${ex.name}</h2><p class="meta">${whenSaid(exId, all[all.length - 1])}</p></div><div class="ph-a"><button type="button" class=${noted ? 'ib hasnote' : 'ib'} aria-label="Notes" ${tap('liftNotes', { ex: exId })}>${markup(NOTE_ICON)}</button></div></div>
${machinesPart(exId, mk)}${all.length ? standPart(exId, mk) : html`<p class="muted u-mt12">Not logged yet. Its chart and records start with its first workout.</p>`}
${nextPart(exId)}${tilesPart(exId, mk)}
<div class="u-mt12">${workoutsPart(exId)}${recordsPart(exId, mk)}${goalPart(exId)}${gearPart(exId)}</div>`;
}

/* ---------- its sheets ---------- */

/** What each choice of a lift's chart is, where its name doesn't say. */
const WHAT_SUB: Readonly<Partial<Record<LiftWhat, string>>> = { lifted: 'Sets × reps × weight' };
/** What a lift's chart shows, to pick. */
export function liftWhatSheet(m: { exId: string }): TemplateResult {
  const mk = liftMachineShown(m.exId),
    on = liftWhatShown(m.exId, mk),
    byEst = chartReads(m.exId, mk).by === 'estimate';
  return html`<div class="sheet" role="dialog" aria-modal="true" aria-labelledby="lwH"><div class="sheet-h"><h3 id="lwH">Show on the Chart</h3>${closeX()}</div>
${group(
  liftWhats(m.exId, mk).map(w =>
    pickRow(whatWord(m.exId, mk, w), w === on, 'liftWhat', {
      sub: w === 'best' && byEst ? 'What your best set is worth for 1 rep' : WHAT_SUB[w],
      data: { v: w }
    })
  )
)}
${liftMachines(m.exId).length > 1 ? html`<p class="small muted">Each ${gearWord(EX(m.exId)).toLowerCase()} has its own line.</p>` : nothing}</div>`;
}

/** A lift's notes of its workouts, the latest first. */
const pastNotes = (exId: string): { sid: string; date: string; note: string }[] =>
  sortedSessions()
    .flatMap(s =>
      s.ex.filter(b => b.exId === exId && b.note).map(b => ({ sid: s.id, date: s.date, note: b.note ?? '' }))
    )
    .reverse();
/** A lift's notes: how it is set up, kept with the machine shown and there every time, and what its workouts said. */
export function liftNotesSheet(m: { exId: string; mk: string }): TemplateResult {
  const ex = EX(m.exId),
    past = pastNotes(m.exId);
  return html`<div class="sheet" role="dialog" aria-modal="true" aria-labelledby="lnH"><div class="sheet-h"><h3 id="lnH">Notes</h3>${closeX()}</div>
<p class="small muted u-m0-0-8">${liftMachines(m.exId).length > 1 ? `${ex.name}, ${machineSaid(m.exId, m.mk)}` : ex.name}</p>
${ex.note ? html`<p>${ex.note}</p>` : nothing}
<label class="field">Every Time<textarea rows="2" id="mcSet" maxlength=${LIMITS.machineSet} placeholder=${onMachines(ex) ? 'Seat 4, narrow grip' : 'Rack at 12, wide grip'} .value=${machineSetup(m.exId, m.mk) || ''}></textarea></label>
<div class="row u-mt10"><button type="button" class="btn primary" data-act="liftNotesSave">Save</button><button type="button" class="btn" data-act="mCancel">Cancel</button></div>
${
  past.length
    ? group(
        past.map(n => navRow(n.note, 'wkOpen', { sub: fmtDate(n.date), data: { id: n.sid } })),
        'From Your Workouts'
      )
    : nothing
}</div>`;
}
