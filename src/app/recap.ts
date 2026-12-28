/* The recap: what a workout just saved was, once. What was done and how long it took, its PRs, what else was won, the week
   and its streak, and, where the workout changed its day, each change to keep in the plan or not. Said in what a lifter
   did, never in what they missed (V, 2026-12-13). */

import { html, nothing } from 'lit-html';
import type { TemplateResult } from 'lit-html';
import type { CardioEntry, Session, SessionEx } from './types';
import type { RecapSheet } from './modals';
import type { RoutineUpdate } from './plans';
import type { Pr } from './model';
import type { Draft, Tap } from './workstate';
import { act } from './act';
import { changedDay } from './plans';
import { withSpan } from './breaks';
import { trainOn } from './routines';
import { EPS_SAME, andList, count, r1, today } from './util';
import { awayWords, estMin, fmtDate, rangeWords } from './format';
import { estSaid, loadNote } from './loads';
import { PR_BEST } from './prs';
import { LIGHT_NO_KEY, RIRBLANK_KEY, RIRTIP_KEY, device, prefGet, prefSet } from './storage';
import {
  EX,
  IDX,
  askLines,
  brief,
  crossed,
  hardCredit,
  itemName,
  lighterDone,
  liftU,
  listLabel,
  planFor,
  rewards,
  sinceBack,
  weekStart,
  weekStats
} from './live';
import { state, ui } from './store';
import { fmtDateLong, fmtE, itemOfSet, setShort, wasE } from './display';
import { rirOff } from './effort';
import { closeX } from './sheetsmisc';
import { renderModal, rerenderKeepScroll } from './page';
import { say, sayWith } from './toast';
import { streakSaid } from './todaycard';
import { rewardSaid } from './rewardspage';
import { group, navRow } from './view';
import { TITLES } from './rewards';
import { ringArt } from './week';
import { isDone, isMain, isMissed, isWork } from './setkinds';
import { marked } from './marks';

/** The lifts a line of the recap names before "and N more". */
const LIFTS_SHOWN = 4;
/** The planned minutes are said once the workout took this many more or fewer (a convention). */
const PLAN_OFF_MIN = 15;
/** Reps in reserve left blank on nearly every set: at least this share of the working sets of the last this many
    workouts, the one finished included, unrated (a convention, docs/EVIDENCE.md; V, walkthrough items 2 and 58). */
const RIR_BLANK = { workouts: 3, share: 0.9 } as const;

/* ---------- what it says ---------- */

/* The recap is the session's own: each of its lines names a lift as the session did it, a counted variation by its
   own name ("Lean Lateral Raise: Rep PR" beside "Target beaten: Lean Lateral Raise"). Records across
   time, in Stats, keep the lift's name, since the lift holds them. */
/** The name the session `ex` did lift `id` as in that set: the item's whose set it is (itemOfSet), else the lift's. */
function doneName(ex: readonly SessionEx[], id: string, set: { w: number; r: number } | null): string {
  const b = itemOfSet(ex, id, set);
  return b ? itemName(b) : EX(id).name;
}
/* A lift back after a long break whose session beat every set since it came back, under its older best (V 2026-11-10: the lifter knows when they hit new numbers; an old best is never the goal). Said as
   Heaviest yet is, not counted as a PR: the heaviest set since if this session made it, else the set behind the best
   estimate since. The first session back has nothing since to beat; a lift with a PR or Heaviest yet this session
   is named there already. Read by the session, not its date, so a second session the same day never claims the
   first's set. */
/** The recap's "Best since your break": each lift of the session that beat its sets since it came back, as "Bench 255×3, after 8 months off". */
function backBests(ex: readonly SessionEx[], prAll: readonly Pr[], sid: string): string[] {
  return [...new Set(ex.map(b => b.exId))].flatMap(id => {
    const r = prAll.some(p => p.exId === id && (p.big || p.type === 'Weight PR')) ? null : sinceBack(id);
    if (!r || r.first) return [];
    const set = r.heavy && r.heavy.sid === sid ? r.heavy.p : r.est && r.est.sid === sid ? r.est.p : null;
    return set ? [`${doneName(ex, id, set)} ${setShort(EX(id), set)}, after ${awayWords(r.away)} off`] : [];
  });
}

/** The sets in a line: "16 sets, 12 toward the week, 1 missed, 1 drop set". A drop set is no working set. */
function setsLine(ex: readonly SessionEx[], date: string): string {
  const main = ex.flatMap(b => b.sets.filter(isMain).map(q => ({ q, c: hardCredit(q, EX(b.exId), date) })));
  const work = main.filter(x => isDone(x.q)),
    miss = main.filter(x => isMissed(x.q)).length,
    drops = ex.reduce((n, b) => n + b.sets.filter(q => q.drop && isDone(q)).length, 0),
    hard = r1(work.reduce((n, x) => n + x.c, 0));
  return [
    count(work.length, 'set'),
    // Said only where some set counts for less than one of the week's.
    hard < work.length ? `${hard} toward the week` : '',
    miss ? `${miss} missed` : '',
    drops ? count(drops, 'drop set') : ''
  ]
    .filter(Boolean)
    .join(', ');
}

/** A PR as the recap says it: the lift, what was done and what it beat; and, done for fewer reps than its plan asks, that and what the lift is asked next. */
function prSaid(pr: Pr, d: Draft, ex: readonly SessionEx[]): RecapSheet['prs'][number] {
  const e = EX(pr.exId),
    set = setShort(e, pr),
    more: string[] = [];
  const out = { name: doneName(ex, pr.exId, pr), was: '', what: '', more };
  if (pr.type === 'Weight PR') {
    out.what = `Weight PR, ${set}`;
    out.was = e.assist
      ? 'less help than ever'
      : isFinite(pr.prevW ?? NaN)
        ? `was ${listLabel(e, pr.prevW ?? 0, pr.prevU, !e.bw)}`
        : '';
    /* The set's own estimate is said only when it is the workout's best for the lift: after 155 x 7 (186), 145 x 10 set a
       higher one (193), and Stats names that. */
    const best = IDX().byEx[pr.exId]?.find(x => x.sid === pr.sid)?.best;
    if (pr.value != null && estSaid(e) && !(best != null && best > pr.value + EPS_SAME))
      more.push(`${PR_BEST} ${fmtE(e, pr.value)} ${liftU(e)}${loadNote(e)}`);
  } else if (pr.type !== 'e1RM') {
    out.what = `${e.timed ? 'Time' : 'Rep'} PR, ${set}`;
    out.was = pr.prevR ? `was ${pr.prevR} ${e.timed ? 's' : 'reps'} at this load or heavier` : 'heaviest yet';
  } else if (estSaid(e)) {
    const was = wasE(e, pr.value, pr.prev);
    out.what = `${PR_BEST} ${fmtE(e, pr.value)} ${liftU(e)}${loadNote(e)}`;
    out.was = was ? `was ${was} ${liftU(e)}` : '';
    more.push(set);
  } else {
    out.what = `PR, ${set}`;
    out.was = 'your strongest set yet';
  }
  const plan = d.ex.find(
    b => b.exId === pr.exId && b.sets.some(s => s.done && Number(s.r) === pr.r && (s.w ?? 0) === pr.w)
  )?.plan;
  if (plan && pr.r < +plan.repMin) {
    const next = brief(e, askLines(pr.exId, planFor(pr.exId), { before: today() }).lines);
    more.push(
      `${pr.r}${e.timed ? 's' : ` ${pr.r === 1 ? 'rep' : 'reps'}`}, under your ${rangeWords(plan)}. Next time: ${[next.load, next.need].filter(Boolean).join(', ')}`
    );
  }
  return out;
}

/** Whether reps in reserve was left blank on nearly every working set of the last RIR_BLANK.workouts workouts saved. */
function mostlyBlank(): boolean {
  const last = state.sessions
    .filter(x => !x.demo)
    .sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : 0))
    .slice(0, RIR_BLANK.workouts);
  const sets = last.flatMap(x => x.ex.flatMap(b => b.sets.filter(isWork)));
  return (
    last.length >= RIR_BLANK.workouts &&
    sets.length > 0 &&
    sets.filter(q => q.rir == null).length >= sets.length * RIR_BLANK.share
  );
}
/* A lifter who starts with RIR off (a new install's default, V 2026-12-03) is told once, on the first workout he
   finishes, that he can rate his sets: after a workout, not during one, and in the recap, where it applies. With it on
   and left blank on nearly every set of the last workouts, the lifter is told once that it can
   be turned off (V, 2026-12-20: existing users get the one-time note). */
/** The recap's word on reps in reserve, each once on this phone, or nothing. */
function rirTipNow(): RecapSheet['rirTip'] {
  const off = state.settings.rirMode === 'off';
  if (!prefGet(RIRTIP_KEY)) {
    prefSet(RIRTIP_KEY, '1');
    return off ? 'off' : 'on';
  }
  if (off || prefGet(RIRBLANK_KEY) || !mostlyBlank()) return undefined;
  prefSet(RIRBLANK_KEY, '1');
  return 'blank';
}

/** What was won beside the PRs, each with how many and which (V, 2026-12-13: only what was beaten, never a count of what was not). */
function wonIn(
  ex: readonly SessionEx[],
  prAll: readonly Pr[],
  sid: string,
  beaten: readonly string[]
): RecapSheet['won'] {
  // A heavier set than any before that is no PR: the session's own judgement, or one beside the PR counted.
  const heavier = prAll.flatMap(p => {
    const set = p.big ? p.heavy : p.type === 'Weight PR' ? p : null;
    return set ? [`${doneName(ex, p.exId, set)} ${setShort(EX(p.exId), set)}`] : [];
  });
  const back = backBests(ex, prAll, sid);
  const row = (list: readonly string[], one: string, many = one): RecapSheet['won'] =>
    list.length
      ? [{ n: list.length, title: list.length === 1 ? one : many, line: andList([...list], LIFTS_SHOWN) }]
      : [];
  return [
    ...row(beaten, 'Target beaten', 'Targets beaten'),
    ...row(heavier, 'Heaviest yet'),
    ...row(back, 'Best since your break')
  ];
}

/** The recap of a workout just saved: `beaten`, the lifts that beat their targets, read while its ticks existed; `planned`, the minutes it was planned at. */
export function recapOf(
  d: Draft,
  sess: Session,
  x: {
    cardio: readonly CardioEntry[];
    beaten: readonly string[];
    planned: number;
    untimed: boolean;
    demoGone: boolean;
    upd: RoutineUpdate | null;
  }
): RecapSheet & { kind: 'recap'; sid: string } {
  const { ex } = sess,
    ids = [...new Set(ex.map(b => b.exId))];
  const prAll = IDX().prs.filter(p => (p.sid ? p.sid === sess.id : p.date === sess.date) && ids.includes(p.exId));
  const prs = prAll.filter(p => p.big).map(p => prSaid(p, d, ex));
  // Nothing to beat before: every lift here for the first time, a first workout's or a new day's.
  const fresh = ids.every(id => (IDX().byEx[id] || []).every(e => e.sid === sess.id));
  const won = fresh
    ? [
        {
          n: ids.length,
          title: ids.length === 1 ? 'Lift done for the first time' : 'Lifts done for the first time',
          line: andList(ids.map(id => EX(id).name))
        }
      ]
    : wonIn(ex, prAll, sess.id, x.beaten);
  const min = sess.durMin,
    off = !!x.planned && !!min && Math.abs(x.planned - min) >= PLAN_OFF_MIN;
  const on = sess.date === today() ? '' : `Saved under ${fmtDateLong(sess.date)}`;
  const cardio = x.cardio.reduce((a, c) => a + c.min, 0);
  const lines = [
    // A phone refusing saves kept none of it: the sheet never says saved, and says where to export.
    device.ok ? '' : 'Export a backup from the menu.',
    x.untimed
      ? 'Not timed: the sets went in faster than they can be lifted. Add its minutes by editing it in History.'
      : '',
    x.demoGone ? 'Demo data removed, so your stats show only your own workouts' : '',
    !prs.length && !won.length ? 'No PRs this time.' : ''
  ].filter(Boolean);
  const streak = sess.date >= weekStart(today()) ? streakSaid() : null,
    w = weekStats();
  const light = lighterDone(sess.id),
    no = prefGet(LIGHT_NO_KEY);
  // What this workout crossed, by name; with none, the reward closest. A first workout is where everything starts.
  const got = crossed(sess.id).map(e => rewardSaid(e, TITLES.find(t => t.at === e.n)?.name)),
    near = rewards().next[0],
    firstEver = state.sessions.filter(q => !q.demo).length === 1;
  return {
    kind: 'recap',
    sid: sess.id,
    title: !device.ok
      ? 'Not Saved on This Phone'
      : state.sessions.filter(q => !q.demo).length === 1
        ? 'First Workout Saved'
        : 'Workout Saved',
    on: sess.date,
    meta: [
      on,
      setsLine(ex, sess.date),
      cardio ? `${cardio} min cardio` : '',
      min ? `${min} min${off ? `, ${estMin(x.planned).replace('~', 'about ')} planned` : ''}` : ''
    ]
      .filter(Boolean)
      .join(' · '),
    prs,
    won,
    week: streak && { done: w.doneDays, of: w.planDays, title: streak.title, line: streak.line },
    lines,
    rewards: firstEver
      ? undefined
      : got.length
        ? `Earned: ${got.join(' · ')}`
        : near
          ? `${rewardSaid(near)} is next`
          : '',
    lighter: light && !(no && light.from <= no) ? light : undefined,
    upd: x.upd,
    kept: [],
    rirTip: rirTipNow()
  };
}

/* ---------- the sheet ---------- */

/** A question of the recap with its two answers, the one that stands marked. */
const askRow = (
  q: string,
  a: readonly [string, boolean, string],
  b: readonly [string, boolean, string],
  act1: string,
  k: string
): TemplateResult =>
  html`<div class="ask3"><p>${q}</p><div class="pair">${[a, b].map(
    ([name, on, v]) =>
      html`<button type="button" class=${on ? 'btn sm on' : 'btn sm'} data-act=${act1} data-k=${k} data-v=${v} aria-pressed=${String(on)}>${name}</button>`
  )}</div></div>`;

type Keyed = { k: string; said: string; yes: string; ids: readonly string[] };
/** The changes of a workout, each by its key, with the button that keeps it. */
const changesOf = (u: RoutineUpdate): Keyed[] => [
  ...u.swap.map((x, i) => ({ k: `s${i}`, said: x.said, yes: 'Swap in Plan', ids: [] })),
  ...u.add.map((x, i) => ({ k: `a${i}`, said: x.said, yes: 'Add to Plan', ids: [] })),
  ...u.ss.map((x, i) => ({ k: `p${i}`, said: x.said, yes: 'Keep in Plan', ids: x.ids }))
];
/** The changes kept, of all a workout made. */
const keptOf = (u: RoutineUpdate, kept: readonly string[]): RoutineUpdate => ({
  ...u,
  swap: u.swap.filter((_, i) => kept.includes(`s${i}`)),
  add: u.add.filter((_, i) => kept.includes(`a${i}`)),
  ss: u.ss.filter((_, i) => kept.includes(`p${i}`))
});
const timed = (id: string): boolean => !!EX(id).timed;
/** The routine day a workout's changes are for, as it stands. */
const dayOf = (u: RoutineUpdate) => state.routines.find(r => r.id === u.rid)?.days.find(x => x.id === u.dayId);

/** "Changed Today": each change with its own answer; a superset only once the plan has both its lifts. */
function changedPart(m: RecapSheet): TemplateResult | typeof nothing {
  const { upd } = m,
    day = upd && dayOf(upd);
  if (!upd || !day) return nothing;
  const has = new Set(day.items.map(i => i.exId));
  const rows = changesOf(upd).filter(x => x.ids.every(id => has.has(id)));
  if (!rows.length) return nothing;
  return html`<p class="gl">Changed Today</p>${rows.map(x => {
    const on = m.kept.includes(x.k);
    return askRow(x.said, [x.yes, on, '1'], ['Only Today', !on, '0'], 'recapKeep', x.k);
  })}<p class="small muted u-m8-0-0">${upd.dayName} stays as it is unless you choose otherwise.</p>`;
}
/** The line that reps in reserve can be switched, in the direction the phone is set; switched, it goes. */
function rirPart(m: RecapSheet): TemplateResult | typeof nothing {
  if (!m.rirTip || (m.rirTip === 'off') !== rirOff()) return nothing;
  const [said, v, name] = {
    blank: [
      "You leave **Reps in Reserve** blank on nearly every set. Turn it off if you'd rather not rate them.",
      'off',
      'Turn Off'
    ],
    off: ['Want to log how many reps you had left in each set? Turn on **Reps in Reserve**.', 'on', 'Turn On'],
    on: [
      "Logging how many reps you had left in each set is optional. Turn off **Reps in Reserve** if you'd rather not.",
      'off',
      'Turn Off'
    ]
  }[m.rirTip];
  return html`<div class="hint" id="rirTip">${marked(said)}</div><button type="button" class="btn fullw" data-act="rirSwitch" data-v=${v}>${name}</button>`;
}
/** What was won and the week, each a row: a number, or the week's ring, and what it is. */
function wonPart(m: RecapSheet): TemplateResult | typeof nothing {
  const row = (k: TemplateResult, title: string, line: string): TemplateResult =>
    html`<div class="r">${k}<div><b>${title}</b><span class="d">${line}</span></div></div>`;
  const w = m.week;
  if (!m.won.length && !w) return nothing;
  return html`<div class="rc">${m.won.map(x => row(html`<span class="k big">${x.n}</span>`, x.title, x.line))}${
    w ? row(html`<span class="k ring">${w.of > 0 ? ringArt(w.done, w.of) : nothing}</span>`, w.title, w.line) : nothing
  }</div>`;
}

/** The recap's sheet (above). */
export function recapSheet(m: RecapSheet): TemplateResult {
  const { prs, lighter } = m;
  return html`<div class="sheet" role="dialog" aria-modal="true" aria-labelledby="rcH"><div class="sheet-h"><h3 id="rcH">${m.title}</h3>${closeX()}</div><p class="rc-meta" id="rcMeta">${m.meta}</p>${
    prs.length
      ? html`<div class="rc-pr" id="recapPR"><h4>${prs.length === 1 ? 'New PR' : `${prs.length} New PRs`}</h4>${prs.map(
          p =>
            html`<div class="p"><div class="l"><b>${p.name}</b><span class="was">${p.was}</span></div><div class="n">${p.what}</div>${p.more.map(x => html`<div class="was">${x}</div>`)}</div>`
        )}</div>`
      : nothing
  }${wonPart(m)}${m.rewards !== undefined ? group(navRow('Rewards', 'rewardsOpen', { sub: m.rewards })) : nothing}${m.lines.map(l => html`<p class="small muted u-m8-0-0">${l}</p>`)}${
    lighter
      ? html`<p class="gl">This Week</p>${askRow('Was this a lighter week?', ['Yes', false, '1'], ['No', false, '0'], 'recapLight', 'light')}`
      : nothing
  }${changedPart(m)}${rirPart(m)}
    <button type="button" class="btn primary fullw u-mt14" data-act="mClose">Done</button></div>`;
}

/** The recap's taps. */
export const RECAP_ACTS: Readonly<Record<string, (t: Tap) => void>> = {
  /* A change kept in the plan, or put back. The day is made afresh from what it was and the changes kept, so any answer
     can be changed while the recap is open; a day changed meanwhile, on another phone, is left as it is. */
  recapKeep(t) {
    const m = ui.modal;
    if (!m || m.kind !== 'recap' || !m.upd) return;
    const { upd, kept } = m,
      k = t.dataset.k || '',
      on = t.dataset.v === '1';
    if (kept.includes(k) === on) return;
    const day = dayOf(upd);
    if (!day) {
      say('dayGone');
      return;
    }
    const was = m.was ?? { ...day, items: day.items.map(i => ({ ...i })) },
      now = (keys: readonly string[]): typeof day.items => changedDay(was, keptOf(upd, keys), timed);
    if (m.was && JSON.stringify(day.items) !== JSON.stringify(now(kept))) {
      say('dayChanged');
      return;
    }
    const keys = on ? [...kept, k] : kept.filter(x => x !== k);
    act(
      () => {
        day.items = now(keys);
        Object.assign(day, day.items.length ? trainOn(was) : { rest: was.rest, name: was.name });
      },
      { core: true }
    );
    m.was = was;
    m.kept = keys;
    rerenderKeepScroll();
    renderModal();
  },
  // A lighter week done and not said: set on the days it was, or not asked of them again.
  recapLight(t) {
    const m = ui.modal;
    if (!m || m.kind !== 'recap' || !m.lighter) return;
    const { from, to } = m.lighter;
    m.lighter = undefined;
    if (t.dataset.v === '1') {
      act(
        () => {
          state.breaks = withSpan(state.breaks || [], { k: 'deload', from, to });
        },
        { core: true, undo: true }
      );
      rerenderKeepScroll();
      sayWith('breakSet', {
        kind: 'deload',
        dates: from === to ? fmtDate(from) : `${fmtDate(from)} to ${fmtDate(to)}`
      });
    } else prefSet(LIGHT_NO_KEY, to);
    renderModal();
  }
};
