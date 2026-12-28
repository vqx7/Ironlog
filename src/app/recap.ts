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
import { EPS_SAME, count, r1, today } from './util';
import { estMin, fmtDate, rangeWords } from './format';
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
  rirHalfOn,
  shownEx,
  sinceBack,
  weekStart,
  weekStats
} from './live';
import { state, ui } from './store';
import { fmtDateLong, fmtE, itemOfSet, setShort, setStr, wasE } from './display';
import { cardsOf, joined } from './session';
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
/* How many sets, and how many of them were hard, where the lifter's own ratings say so (V, 2026-12-25): "all hard" where
   every set was rated and every one counts, the number where some do not. A set never rated counts as hard by rule, which
   is no claim that it was, so nothing is said of it; nor on a deload or a lighter workout, where nothing is meant to be hard. */
/** The sets in a line: "16 sets, all hard, 1 missed" with every set rated; "12 sets, 10 hard", or "16 sets, 14.5 toward the week" where sets far from failure count as half; "16 sets" with none rated, and on a deload or a lighter workout (`easy`). A drop set is counted beside them, never among them. */
function setsLine(ex: readonly SessionEx[], date: string, easy: boolean): string {
  const main = ex.flatMap(b => b.sets.filter(isMain).map(q => ({ q, c: hardCredit(q, EX(b.exId), date) })));
  const done = main.filter(x => isDone(x.q)),
    work = done.length,
    miss = main.filter(x => isMissed(x.q)).length,
    drops = ex.reduce((n, b) => n + b.sets.filter(q => q.drop && isDone(q)).length, 0),
    hard = r1(done.reduce((n, x) => n + x.c, 0)),
    rated = work > 0 && done.every(x => x.q.rir != null);
  const effort = easy
    ? ''
    : hard < work
      ? `${hard} ${rirHalfOn() ? 'toward the week' : 'hard'}`
      : rated
        ? 'all hard'
        : '';
  return [count(work, 'set'), effort, miss ? `${miss} missed` : '', drops ? count(drops, 'drop set') : '']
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
      `${pr.r}${e.timed ? 's' : ` ${pr.r === 1 ? 'rep' : 'reps'}`}, under your ${rangeWords(plan)}. Next time: ${[next.load, next.hurt ? '' : next.need].filter(Boolean).join(', ')}`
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

/* What was done and whether it was more than before, a lift a line (V, 2026-12-27: "What did I actually do?"): its sets as
   History lists them, and the most it won. Only what was beaten is said, never what was not (V, 2026-12-13). */
/** Each lift of the workout, its sets and what it won. */
function didIn(sess: Session, prAll: readonly Pr[], beaten: readonly string[]): RecapSheet['did'] {
  return cardsOf(sess.ex).map(c => {
    const b = joined(c),
      ex = shownEx(b),
      name = itemName(c[0]),
      prs = prAll.filter(p => p.exId === b.exId && c.some(x => itemOfSet(sess.ex, p.exId, p) === x)),
      back = sinceBack(b.exId);
    const got = (IDX().byEx[b.exId] || []).every(e => e.sid === sess.id)
      ? 'First time'
      : prs.some(p => p.type === 'Weight PR')
        ? 'Heaviest yet'
        : back && !back.first && (back.heavy?.sid === sess.id || back.est?.sid === sess.id)
          ? 'Best since your break'
          : beaten.includes(name)
            ? 'Target beaten'
            : '';
    return {
      name: ex.name,
      sets: b.sets
        .filter(isDone)
        .map(q => setStr(ex, q))
        .join(', '),
      got,
      pr: prs.some(p => p.big) ? b.exId : undefined
    };
  });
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
  const big = prAll.filter(p => p.big),
    did = didIn(sess, prAll, x.beaten);
  // A lift with a PR is said once, in the PRs, its sets with it.
  const prs = big.map((p, i) => {
    const said = prSaid(p, d, ex),
      last = !big.slice(i + 1).some(q => q.exId === p.exId),
      loads = new Set(
        ex.flatMap(b => (b.exId === p.exId ? b.sets.filter(q => isMain(q) && isDone(q)).map(q => q.w) : []))
      );
    // Its sets are listed with it, so the one that made an estimate is named only where they were at more than one weight.
    const lone = loads.size > 1 ? null : setShort(EX(p.exId), p);
    return {
      ...said,
      more: [...said.more.filter(x => x !== lone), ...(last ? did.flatMap(q => (q.pr === p.exId ? [q.sets] : [])) : [])]
    };
  });
  const min = sess.durMin,
    off = !!x.planned && !!min && Math.abs(x.planned - min) >= PLAN_OFF_MIN;
  const on = sess.date === today() ? '' : `Saved under ${fmtDateLong(sess.date)}`;
  const cardio = x.cardio.reduce((a, c) => a + c.min, 0);
  const lines = [
    // A phone refusing saves kept none of it: the sheet never says saved, and says where to export.
    device.ok ? '' : 'Back up to a file from the menu.',
    x.untimed
      ? 'Not timed: the sets went in faster than they can be lifted. Add its minutes by editing it in History.'
      : '',
    x.demoGone ? 'Demo data removed, so your stats show only your own workouts' : '',
    !prAll.length && !did.some(q => q.got) ? 'No PRs this time.' : ''
  ].filter(Boolean);
  const streak = sess.date >= weekStart(today()) ? streakSaid() : null,
    w = weekStats();
  const light = lighterDone(sess.id),
    no = prefGet(LIGHT_NO_KEY);
  // What this workout crossed, by name; with none, the reward closest. A first workout is where everything starts.
  const got = crossed(sess.id).map(e => rewardSaid(e, TITLES.find(t => t.at === e.n)?.name)),
    // What is next: a result where one is in sight, else the streak's own step once it is going.
    rw = rewards(),
    near = rw.next[0] ?? (rw.nextStreak.now > 0 ? rw.nextStreak : undefined),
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
      setsLine(ex, sess.date, !!(sess.deload || sess.light)),
      cardio ? `${cardio} min cardio` : '',
      min ? `${min} min${off ? `, ${estMin(x.planned).replace('~', 'about ')} planned` : ''}` : ''
    ]
      .filter(Boolean)
      .join(' · '),
    prs,
    did: did.filter(q => !q.pr),
    week: streak && { done: w.doneDays, of: w.planDays, title: streak.title, line: streak.line },
    lines,
    rewards: firstEver
      ? undefined
      : got.length
        ? `Earned: ${got.join(' · ')}`
        : near
          ? `Next: ${rewardSaid(near)}`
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
/** The week: its ring, the streak and what this week still takes. */
function weekPart(m: RecapSheet): TemplateResult | typeof nothing {
  const w = m.week;
  return w
    ? html`<div class="rc"><div class="r"><span class="k ring">${w.of > 0 ? ringArt(w.done, w.of) : nothing}</span><div><b>${w.title}</b><span class="d">${w.line}</span></div></div></div>`
    : nothing;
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
  }<div class="rcd">${m.did.map(x => html`<div class="hl"><b class="n">${x.name}</b> ${x.got ? html`<span class="tag green">${x.got}</span> ` : nothing}<span class="s">${x.sets}</span></div>`)}</div>${weekPart(m)}${m.rewards !== undefined ? group(navRow('Rewards', 'rewardsOpen', { sub: m.rewards })) : nothing}${m.lines.map(l => html`<p class="small muted u-m8-0-0">${l}</p>`)}${
    lighter
      ? html`<p class="gl">This Week</p>${askRow('Was this a deload week?', ['Yes', false, '1'], ['No', false, '0'], 'recapLight', 'light')}`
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
