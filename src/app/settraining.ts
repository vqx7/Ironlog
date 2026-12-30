/* Settings, "You": the training a lifter says of themselves, their priority muscles and their weekly targets, and what
   the app goes by for the body. Each is asked nowhere else, and all of it is optional. */

import { html, nothing } from 'lit-html';
import type { TemplateResult } from 'lit-html';
import { act } from './act';
import { latestBw } from './bwnudge';
import { BANDS, MK, ML, MUSCLES, TARGETED, TRACK_ONLY, USUAL_RANGE } from './library';
import { WEEKDAYS } from './format';
import { heightTxt } from './display';
import { BW_EVERY } from './layout';
import {
  activeRoutine,
  appU,
  bodyU,
  EX,
  fmtBody,
  freeMode,
  ownTarget,
  priority,
  prof,
  profRule,
  pushes,
  targetNow
} from './live';
import { confirmBox, rerenderKeepScroll } from './page';
import { FOCUS_MAX, PRIORITY_TIP, RAISE_TIP, profClean, profExpTip, profGoalTip } from './profile';
import { LIMITS } from './records';
import { rirOff } from './effort';
import { PROFILE_PLAN } from './routines';
import { TRAINING, boxRow, setBox, setChoice, setMenu, setRow, setSwitch, smallBox } from './setrows';
import type { SetList } from './setrows';
import { state, ui } from './store';
import { say, sayWith } from './toast';
import type { MuscleKey, PlanItem, Routine } from './types';
import { MINUTE_S, numIn, numWord, upFirst } from './util';
import { fieldValue, navRow, rowHead, tap } from './view';
import type { Field } from './view';
import { syncDraftPlan } from './worksets';

/* ---------- what the training said changes in a routine ---------- */

/** One routine item a profile's rules would change: its day, the item and the fields with their new values. */
interface ProfApply {
  di: number;
  it: PlanItem;
  ch: Partial<Pick<PlanItem, 'repMin' | 'repMax' | 'rir' | 'rest'>>;
}
/* Apply (V's answer 1): the profile's rules on the routine in use, only the
   fields a rule sets, on items where they differ. Rest is only raised, and a
   rest of 0 (no timer, on purpose) is left alone. Under a year, Apply only
   raises reps in reserve and keeps the routine's ranges: a ready-made
   routine's 5 x 5 or 10 to 15 was chosen on purpose, and 8 to 12 is where new
   exercises start. */
/** Whether a lift's reps are the lifter's own whatever their training: planned set by set, or with an all-out last set. */
const ownReps = (it: PlanItem): boolean => !!(it.sp || it.out);
/** What Apply would change in a routine, item by item. */
export function profApplyList(R: Routine | null | undefined): ProfApply[] {
  const out: ProfApply[] = [];
  if (!R) return out;
  const nw = prof().exp === 'new';
  R.days.forEach((d, di) =>
    d.items.forEach(it => {
      const r = profRule(EX(it.exId));
      if (!r) return;
      const ch: ProfApply['ch'] = {};
      if (r.rest != null && +it.rest !== 0 && !(+it.rest >= r.rest)) ch.rest = r.rest;
      if (nw) {
        if (!(+it.rir >= r.rir)) ch.rir = r.rir;
      } else {
        const own = ownReps(it);
        if (!own && it.repMin !== r.repMin) ch.repMin = r.repMin;
        if (!own && it.repMax !== r.repMax) ch.repMax = r.repMax;
        if (it.rir !== r.rir) ch.rir = r.rir;
      }
      if (Object.keys(ch).length) out.push({ di, it, ch });
    })
  );
  return out;
}
/** What Apply changes, said in its question. */
function profApplyWhat(list: readonly ProfApply[]): string {
  const p = prof();
  const P = PROFILE_PLAN;
  const heavy = p.goal === 'both' ? P.both : P.strength;
  return p.exp === 'new'
    ? `${rirOff() ? 'Reps to spare' : 'Reps in Reserve'} go up to ${P.first.rirCompound} on compounds and ${P.first.rirIsolation} on isolation; rep ranges stay.`
    : `Heavy compounds go to ${heavy.repMin} to ${heavy.repMax} reps, ${heavy.rir} ${rirOff() ? 'to spare' : 'in reserve'}, and at least ${heavy.rest / MINUTE_S} minutes' rest.${list.some(({ it }) => ownReps(it)) ? ' Different sets and all-out sets keep their reps.' : ''}`;
}
/** What the routine in use has that a lifter's answers would change, and the one tap that changes it. */
function applyLine(): TemplateResult | typeof nothing {
  const R = activeRoutine(),
    n = profApplyList(R).length;
  return n
    ? html`<div class="panel row spread" id="profApply"><p class="small u-m0_f1n1n180"><b>${n} exercise${n === 1 ? '' : 's'}</b> in ${R.name} don't match your answers.</p><button type="button" class="btn sm" data-act="profApply">Apply</button></div>`
    : nothing;
}

/* ---------- the rows ---------- */

/** A chip for each muscle of a list, the ones picked on. */
const muscleChips = (
  list: readonly (readonly [MuscleKey, string])[],
  on: readonly string[],
  tapped: string
): TemplateResult[] =>
  list.map(
    ([k, l]) =>
      html`<button type="button" class=${on.includes(k) ? 'chip on' : 'chip'} aria-pressed=${String(on.includes(k))} ${tap(tapped, { m: k })}>${l}</button>`
  );
/** Whether every muscle is listed, or the ones lifters train most and the ones picked. */
const EVERY = 'set:muscles';
/** The muscles a lifter most wants to bring up, and, for the ones picked, whose weekly target is raised. */
function priorityPart(): TemplateResult {
  const pri = priority(),
    raised = prof().focus || [],
    can = MUSCLES.filter(([k]) => pri.includes(k) && !TRACK_ONLY.has(k)),
    list = ui.folds[EVERY] ? MUSCLES : MUSCLES.filter(([k]) => TARGETED.has(k) || pri.includes(k));
  return html`<div class="stk">${rowHead('Priority Muscles', { sub: 'The ones you want to bring up most', tip: PRIORITY_TIP })}<div class="chips u-mt8" role="group" aria-label="Priority muscles">${muscleChips(list, pri, 'prio')}${
    list.length < MUSCLES.length
      ? html`<button type="button" class="chip add" data-act="prioAll">All ${MUSCLES.length}</button>`
      : nothing
  }</div>${
    can.length
      ? html`<div class="u-mt12">${rowHead('Raise Weekly Targets', { sub: `${raised.length} of ${FOCUS_MAX}`, tip: RAISE_TIP })}<div class="chips u-mt8" role="group" aria-label="Raise weekly targets">${muscleChips(can, raised, 'prioRaise')}</div></div>`
      : nothing
  }</div>`;
}
/** Whether the plan gives the muscles targets: one is followed, and the app pushes (targets.ts targetOnIn). */
const planSets = (): boolean => !freeMode() && pushes();
/** Whose the weekly targets are, in a word or two. */
function targetsWord(): string {
  const own = MK.filter(m => ownTarget(m)).length;
  return own ? `${own} of your own` : planSets() ? 'From your plan' : 'None set';
}
/** The training: what it is for, how much of it, and what comes first. */
function trainingRows(): SetList['rows'] {
  return [
    setChoice('goal', 'Goal', TRAINING.goal, { tip: profGoalTip(rirOff()), was: 'your training' }),
    setChoice('exp', 'Years Lifting', TRAINING.exp, { tip: profExpTip(rirOff()), was: 'experience' }),
    setChoice('days', 'Days a Week', TRAINING.days, { sub: 'Shows which ready-made routines fit' }),
    setBox('timeBudget', 'Time per Workout', '70', { sub: 'The most minutes you want to lift' }),
    setMenu(
      'weekFrom',
      'Week Starts On',
      WEEKDAYS.map((l, v) => [String(v), l] as const),
      {
        tip: 'Weeks start on this day everywhere: **This Week**, the calendar, your streak, and weekly sets. Workout days stay put.'
      }
    ),
    setSwitch('push', 'Push Me to Progress', {
      sub: "Off: every lift stays at last time's weight",
      tip: 'Turn it off and your targets stop going up, and nothing is called missed or below target. PRs and your streak still count. To hold just one lift, turn on **Hold the Weight** under its **More** in **Plan**.'
    }),
    setRow('priority', 'Priority Muscles', priorityPart(), 'focus raise weekly targets'),
    {
      ...setRow(
        'bands',
        'Weekly Set Targets',
        navRow('Weekly Set Targets', 'bandsGo', { value: targetsWord() }),
        'volume hard sets a week'
      ),
      sec: 'bands'
    }
  ];
}
/** The body: the weigh-in lifts read, its goal, the height and how often it asks. */
function bodyRows(): SetList['rows'] {
  const last = latestBw();
  return [
    setRow(
      'bw',
      'Bodyweight',
      navRow('Bodyweight', 'bwOpen', {
        sub: 'Counted on pull-ups, dips, and push-ups',
        value: last ? `${fmtBody(last.kg)} ${bodyU()}` : 'Not set'
      }),
      'weight weigh-in measurements'
    ),
    setBox('bwGoalPct', 'Bodyweight Goal', '0.3', {
      sub: '% a week, − to lose',
      tip: '**Stats** checks your weigh-ins against this. Leave it blank to track with no goal.'
    }),
    setRow(
      'height',
      'Height',
      boxRow(
        'Height',
        smallBox('Height', heightTxt(state.settings.heightCm), appU() === 'lb' ? "5'10" : '178', { bind: 'height' }),
        {
          sub: 'For waist to height'
        }
      )
    ),
    setMenu(
      'bwEvery',
      'Weigh-In Reminder',
      BW_EVERY.map(([v, l]) => [String(v), l] as const),
      {
        tip: 'A card on **Today** asks for your bodyweight when the last weigh-in is this old. Pull-ups, dips, and other bodyweight lifts use your latest weigh-in.'
      }
    )
  ];
}
/** "You": the training and the body, and the routine that differs from what was said. */
export const youLists = (): SetList[] => [
  { rows: trainingRows(), after: applyLine() },
  { title: 'Body', rows: bodyRows() }
];

/* ---------- the weekly targets ---------- */

/** What a muscle goes by once the lifter's own number is taken off: a raised target, the plan, or nothing. */
function targetWithout(m: MuscleKey): 'raised' | 'plan' | null {
  if ((prof().focus || []).includes(m)) return 'raised';
  return TARGETED.has(m) && planSets() ? 'plan' : null;
}
/** What taking the lifter's own number off is called, by what the muscle then goes by. */
const TARGET_OFF = { raised: 'Use the Raised Target', plan: 'Follow My Plan' } as const;
/** Whose a muscle's target is, under its name. */
const TARGET_BY = { raised: 'Raised', plan: '' } as const;

/** One muscle's target: whose it is, and the least and most sets a week, the plan's in gray until a number is typed. */
function targetRow(m: MuscleKey, name: string): SetList['rows'][number] {
  const t = targetNow(m),
    own = t?.by === 'own',
    off = targetWithout(m),
    whose = !t
      ? off
        ? 'None in your plan'
        : 'Counted, with no target'
      : t.by === 'own'
        ? html`<button type="button" class="linkbtn tall" data-act="tgtOff" data-m=${m}>${off ? TARGET_OFF[off] : 'Remove Target'}</button>`
        : TARGET_BY[t.by];
  const box = (i: 0 | 1): TemplateResult =>
    html`<input type="text" inputmode="decimal" autocomplete="off" aria-label=${`${name}, ${i ? 'most' : 'least'} sets a week`} data-band=${m} data-bi=${i} .value=${fieldValue(own ? String(i ? t.hi : t.lo) : '')} placeholder=${t ? String(i ? t.hi : t.lo) : '–'}>`;
  return setRow(m, name, boxRow(name, html`${box(0)}<em>to</em>${box(1)}`, { sub: whose }), 'weekly set target');
}
/** Weekly set targets: the muscles that have one, the rest a tap away, and the way back to the app's own. */
export function targetLists(): SetList[] {
  const rows = MUSCLES.map(([k, l]) => ({ row: targetRow(k, l), shown: !!targetNow(k) || TARGETED.has(k) })),
    every = !!ui.folds[EVERY] || rows.every(x => x.shown);
  return [
    {
      before: MK.some(m => targetNow(m)?.by === 'plan')
        ? html`<p class="muted u-mb10">Gray numbers follow your plan.</p>`
        : !pushes()
          ? html`<p class="muted u-mb10">Your plan sets no targets while <b>Push Me to Progress</b> is off. Type a number to aim for one.</p>`
          : nothing,
      rows: rows.filter(x => every || x.shown).map(x => x.row),
      after: html`<div class="row">${
        every ? nothing : html`<button type="button" class="btn sm" data-act="prioAll">More Muscles</button>`
      }<button type="button" class="btn sm" data-act="bandsDefault" ?disabled=${!MK.some(m => ownTarget(m))}>Default Targets</button></div>`
    }
  ];
}
/** What the numbers on the page are, for its explanation. */
export const TARGETS_HOW = `Weekly sets: a working set counts 1 for its main muscle and 0.5 for a helper. Each target is what your plan holds, up to the usual ${USUAL_RANGE[0]} to ${USUAL_RANGE[1]}, a little lower for glutes, rear delts, calves, and abs, which compounds work too. Type a number to aim for your own. **Default Targets** takes yours off.`;

/* ---------- what changes them ---------- */

/** Each muscle's weekly sets to reach now, for what a change moved. */
const targetsRead = (): (number | undefined)[] => MK.map(m => targetNow(m)?.lo);
/* The one way the priority muscles change. The raised ones move the targets the app gives, never the lifter's own. */
/** Sets the priority muscles and the ones among them whose weekly target is raised (`up`, the one just raised), and says what moved. */
function setPriority(pri: readonly MuscleKey[], focus: readonly string[], up?: MuscleKey): void {
  const s = state.settings;
  const was = { pri: s.priorities.slice(), profile: s.profile, read: targetsRead() };
  const np = profClean({ ...prof(), focus: [...focus] });
  act(
    () => {
      s.priorities = MK.filter(m => pri.includes(m));
      if (np) s.profile = np;
      else delete s.profile;
    },
    {
      core: true,
      undo: (): boolean => {
        state.settings.priorities = was.pri;
        if (was.profile) state.settings.profile = was.profile;
        else delete state.settings.profile;
        return true;
      }
    }
  );
  rerenderKeepScroll();
  const now = targetsRead();
  const n = MK.filter((_, i) => now[i] !== was.read[i]).length;
  // A raised muscle with a target of the lifter's own keeps it; said, rather than nothing.
  if (up && ownTarget(up)) sayWith(n > 0 ? 'ownTargetKeptUndo' : 'ownTargetKept', { muscle: ML[up] });
  else if (up) sayWith('targetRaised', { muscle: ML[up], sets: targetNow(up)?.lo ?? 0, others: n > 1 });
  else if (n) sayWith('targetsMoved', { n });
}

/** Gives a muscle a weekly target of the lifter's own. */
function giveTarget(m: MuscleKey, band: readonly [number, number]): void {
  const s = state.settings,
    own = s.ownTargets || [];
  s.ownTargets = MK.filter(x => x === m || own.includes(x));
  s.bands[m] = [band[0], band[1]];
}
/** Takes the lifter's own weekly target off a muscle. */
function takeTarget(m: MuscleKey): void {
  const s = state.settings,
    own = (s.ownTargets || []).filter(x => x !== m);
  if (own.length) s.ownTargets = own;
  else delete s.ownTargets;
  s.bands[m] = [BANDS[m][0], BANDS[m][1]];
}

/** A weekly set target typed (data-band, on input): the number, in halves from 0 to LIMITS.weeklySets, the lifter's own from then on, saved once the typing pauses. */
export function bandInput(t: Field): void {
  const m = MK.find(x => x === t.dataset.band);
  const n = numIn(t.value);
  if (!m || n == null) return;
  const v = Math.min(Math.max(Math.round(n * 2) / 2, 0), LIMITS.weeklySets);
  // The number beside it stays as shown.
  const { lo, hi } = targetNow(m) ?? { lo: BANDS[m][0], hi: BANDS[m][1] };
  act(() => giveTarget(m, t.dataset.bi === '1' ? [lo, v] : [v, hi]), { core: true, soon: true });
}
/** A weekly set target left (data-band, on change): never a minimum above the maximum; with both fields emptied, the lifter's own is taken off. */
export function bandChange(t: Field): void {
  const m = MK.find(x => x === t.dataset.band);
  if (!m) return;
  const both = [...document.querySelectorAll<HTMLInputElement>(`[data-band="${m}"]`)];
  if (ownTarget(m) && both.every(x => !x.value.trim())) {
    ownOff(m);
    return;
  }
  act(
    () => {
      const b = state.settings.bands[m];
      if (b[0] > b[1]) b.reverse();
    },
    { core: true }
  );
  rerenderKeepScroll();
}
/** Takes the lifter's own target off with an Undo step: the muscle follows the plan, its raised target, or is counted only. */
function ownOff(m: MuscleKey): void {
  act(() => takeTarget(m), { core: true, undo: true });
  rerenderKeepScroll();
  const by = targetWithout(m);
  if (by) sayWith('targetFollows', { muscle: ML[m], what: by === 'plan' ? 'your plan' : 'its raised target' });
  else sayWith('trackedOnly', { muscle: ML[m] });
}

/** The page's taps. */
export const TRAINING_ACTS: Readonly<Record<string, (t: { dataset: DOMStringMap }) => void>> = {
  prio(t) {
    const k = t.dataset.m;
    const m = MK.find(x => x === k);
    if (!m) return;
    const p = priority();
    const f = prof().focus || [];
    if (p.includes(m))
      setPriority(
        p.filter(x => x !== m),
        f.filter(x => x !== m)
      );
    else setPriority([...p, m], f);
  },
  // A muscle's weekly target raised, or put back; raised from Stats, it is put first too. A yes of its own, since it moves the other muscles' targets.
  prioRaise(t) {
    const m = MK.find(x => x === t.dataset.m);
    if (!m) return;
    const f = prof().focus || [];
    if (f.includes(m))
      setPriority(
        priority(),
        f.filter(x => x !== m)
      );
    else if (f.length >= FOCUS_MAX) sayWith('focusMost', { most: upFirst(numWord(FOCUS_MAX)) });
    else setPriority([...priority(), m], [...f, m], m);
  },
  prioAll() {
    ui.folds[EVERY] = true;
    rerenderKeepScroll();
  },
  profApply() {
    const R = activeRoutine();
    const list = profApplyList(R);
    if (!list.length) return;
    confirmBox(
      `Apply to ${R.name}?`,
      `${list.length} exercise${list.length === 1 ? '' : 's'}. ${profApplyWhat(list)} Sets and exercises stay as they are.`,
      'Apply',
      () => {
        const now = activeRoutine();
        let n = 0;
        const done = act(
          () => {
            const L = profApplyList(now);
            n = L.length;
            for (const x of L) {
              Object.assign(x.it, x.ch);
              syncDraftPlan({ r: now, di: x.di, it: x.it });
            }
          },
          { core: true, check: () => !!now && now.id === R.id, undo: true }
        );
        if (!done) return;
        rerenderKeepScroll();
        sayWith('routineUpdated', { name: now.name, n });
      }
    );
  },
  // Every number of the lifter's own taken off; Undo gives each back, but for one typed again since.
  bandsDefault() {
    const was = MK.filter(m => ownTarget(m)).map(m => ({ m, band: [...state.settings.bands[m]] as const }));
    act(() => was.forEach(x => takeTarget(x.m)), {
      core: true,
      undo: (): boolean => {
        for (const x of was) if (!ownTarget(x.m)) giveTarget(x.m, x.band);
        return true;
      }
    });
    rerenderKeepScroll();
    say('targetsDefault');
  },
  tgtOff(t) {
    const m = MK.find(x => x === t.dataset.m);
    if (m && ownTarget(m)) ownOff(m);
  }
};
