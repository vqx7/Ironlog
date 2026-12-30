/* Plan: the routine as a week of days, each of which opens to its exercises with what they ask next, and an exercise to
   its sets (planlines.ts). What the week, a day and a routine can be made into is a sheet away (sheetsplan.ts,
   actsroutine.ts), as are what the routine plans of each muscle (volume.ts) and the exercise library (sheetspicker.ts).
   A drag of an exercise ends here (`dropItem`), the dragged element put back where lit-html drew it first. */

import { html, nothing } from 'lit-html';
import type { TemplateResult } from 'lit-html';
import { live } from 'lit-html/directives/live.js';
import { act, toTrash } from './act';
import { pickAddDay } from './actspick';
import { bwWarn } from './bwnudge';
import { hasWorkout, shortNames } from './days';
import { curRoutineB, findItem, routineClutter } from './display';
import { effIn } from './effort';
import { fmtDate, repSpan } from './format';
import { askLines, brief, cycleState, dayMinutes, EX, invalidate, itemName, shownEx, skipped } from './live';
import { plainTemplate } from './normalize';
import { confirmBox, render, rerenderKeepScroll } from './page';
import { pageDragEnd } from './pagedrag';
import { parkedNames } from './park';
import { itemSaid, linesChange, linesInput, maxByTyped, nextTime, setsPart } from './planlines';
import { arr, EFFORT_TOP, LIMITS, rec, TRASH_DAYS } from './records';
import type { Rec } from './records';
import {
  dayLabel,
  dayParts,
  daySets,
  dayWorkout,
  fixSupersets,
  linkToggle,
  move,
  planOn,
  plannedPerWeek,
  pmNameOf,
  routineEmpty,
  ssLetters,
  trainDaysOf,
  trainOn,
  weekFactor
} from './routines';
import { libraryPart, planLibrary } from './sheetslibrary';
import { state, ui } from './store';
import { say, sayWith } from './toast';
import type { Day, PlanItem, Routine } from './types';
import { count, dayOfWeek, everyDays, numIn, today, WEEK_DAYS } from './util';
import { dragDrop, group, minPart, navRow, pageTitle, placed, section, tabFoot, tap } from './view';
import type { Field, Part, SortableEnd } from './view';
import { planVolume, sessionCapNote } from './volume';
import { syncDraftPlan } from './worksets';
import type { Tap } from './workstate';

const num = (v: string | undefined): number => +(v ?? NaN);

/* ---------- the week ---------- */

/** What a routine asks of a week, in a line: its workouts and its sets, a cycle of another length said as its days. */
function weekSaid(R: Routine): string {
  const n = trainDaysOf(R);
  if (!n) return 'No exercises yet';
  const sets = Math.round(R.days.reduce((a, d) => a + (d.rest ? 0 : daySets(d)), 0) * weekFactor(R)),
    whole = R.schedule === 'weekly' || R.days.length === WEEK_DAYS;
  return whole
    ? `${count(plannedPerWeek(R), 'workout')} a week · ${count(sets, 'set')}`
    : `${count(n, 'workout')} ${everyDays(R.days.length)} · about ${count(sets, 'set')} a week`;
}
/** A day's short name this long is letters, shown large; longer is a word. */
const LETTERS = 2;
/** The place of the day the routine in use is at: today's on fixed weekdays, the next workout in a cycle; -1 for another routine. */
const dayNow = (R: Routine): number =>
  R.id !== state.activeRoutineId ? -1 : R.schedule === 'weekly' ? dayOfWeek(today()) : cycleState(R).next;

/** The routine on its card: its name, what a week of it holds, and its days, a workout's opening it below and a rest day's what can be put there. */
function weekCard(R: Routine): TemplateResult {
  const now = dayNow(R),
    used = R.id === state.activeRoutineId,
    work = R.days.filter(d => !d.rest),
    short = shortNames(work.map(d => d.name));
  return html`<section class="wkp"><div class="wkp-t"><h3>${R.name}</h3><button type="button" class="btn sm dd" data-act="routineOpen" data-id=${R.id} aria-haspopup="dialog">Options</button></div><p>${weekSaid(R)}</p>
<div class=${short.some(n => n.length > LETTERS) ? 'w7 words' : 'w7'}>${R.days.map((d, i) => {
    const label = dayLabel(R, i),
      k = work.indexOf(d);
    return html`<button type="button" class=${`${d.rest ? 'off' : ''}${i === now ? ' td' : ''}`} aria-label=${`${label}: ${d.rest ? 'Rest' : d.name}`} ${tap(d.rest ? 'restOpen' : 'dFold', d.rest ? { id: d.id } : { id: d.id, on: 1 })}><i>${R.schedule === 'weekly' ? label.slice(0, 2) : i + 1}</i><b>${d.rest ? 'Rest' : short[k]}</b></button>`;
  })}</div>${
    used
      ? nothing
      : html`<button type="button" class="btn primary fullw u-mt12" data-act="rActive" data-id=${R.id}>Use This Routine</button>`
  }</section>`;
}

/* ---------- a day ---------- */

/** The day Plan has open: the one the lifter opened, or, in a routine still empty, its first. */
const openDay = (R: Routine): string => ui.dayFocus ?? (routineEmpty(R) ? (R.days.find(d => !d.rest)?.id ?? '') : '');

/** An exercise of a day: its place, its sets, reps and rest, and the weight they ask next; open, its sets to change, where to move it, and the ways to swap, pair or remove it. */
function itemPart(R: Routine, day: Day, di: number, it: PlanItem, ii: number): TemplateResult {
  const ex = shownEx(it),
    items = day.items,
    open = ui.openItem === it.uid,
    nx = items[ii + 1],
    linked = !!(it.ss && nx && nx.ss === it.ss),
    letter = it.ss ? ssLetters(items)[it.ss] : undefined,
    skip = open || day.rest ? null : skipped(R, day, it),
    at = { day: di, i: ii };
  const swap = html`<button type="button" class="btn sm" data-act="iSwap" data-uid=${it.uid}>Swap</button>`;
  // A place up or down its day, for a hand that can't hold and drag.
  const arrow = (by: -1 | 1): TemplateResult =>
    html`<button type="button" class="ib u-asflex-end" aria-label=${`Move ${ex.name} ${by < 0 ? 'up' : 'down'}`} ${tap('iMove', { ...at, by })} ?disabled=${by < 0 ? !ii : !nx}>${by < 0 ? '↑' : '↓'}</button>`;
  const editor = open
    ? html`<div class="ied">${setsPart(day, it, ex)}
<div class="row u-mt8"><label class="field u-f1">Move To<select data-moveto=${it.uid}>${R.days.map(
        (d, i) =>
          html`<option value=${String(i)} .selected=${live(i === di && !it.pm)}>${dayLabel(R, i)}: ${d.name}</option>${
            R.schedule === 'weekly'
              ? html`<option value=${`${i}:2`} .selected=${live(i === di && !!it.pm)}>${dayLabel(R, i)}: ${pmNameOf(d)}</option>`
              : nothing
          }`
      )}</select></label>${arrow(-1)}${arrow(1)}</div>
<div class="row u-mt8"><button type="button" class="btn sm" data-act="iSwap" data-uid=${it.uid}>Swap</button>${nx ? html`<button type="button" class=${linked ? 'btn sm noted' : 'btn sm'} data-act="ssToggle" data-uid=${it.uid}>${linked ? 'Unlink Superset' : 'Superset with Next'}</button>` : nothing}<button type="button" class="btn sm danger u-mlauto" ${tap('iDel', at)}>Remove</button></div>
${linked && nx ? html`<p class="small muted">Paired with ${itemName(nx)}: alternate sets, rest once after the pair.</p>` : nothing}${ex.note ? html`<p class="small muted">${ex.note}</p>` : nothing}</div>`
    : nothing;
  // Bodyweight asked where it matters: under the day's first bodyweight lift, as in a workout, never in a message.
  const bwFirst = items.findIndex(x => !!EX(x.exId).bw) === ii;
  return html`<li class="it" data-uid=${it.uid}><button type="button" class="pl" data-act="toggleItem" data-uid=${it.uid} aria-expanded=${String(open)}><span class="no">${ii + 1}</span><span class="a"><b>${ex.name}</b><span>${itemSaid(day, it, ex)}${letter ? ` · superset ${letter}` : ''}${it.pm ? ' · second workout' : ''}</span></span><b class="v">${brief(ex, askLines(it.exId, planOn(day, it), nextTime()).lines).load}</b></button>${
    skip
      ? html`<div class="skp"><span>Skipped ${skip.n} of the last ${skip.of} times</span>${swap}<button type="button" class="btn sm" ${tap('iDel', at)}>Remove</button></div>`
      : nothing
  }${editor}${bwFirst ? bwWarn(it.exId) : nothing}</li>`;
}

/** An open day's line under its name: its exercises, sets and minutes, each workout's when it holds two. */
function dayMeta(d: Day): Part {
  const parts = dayParts(d);
  if (parts.length < 2)
    return html`${count(d.items.length, 'exercise')} · ${count(daySets(d), 'set')} · ${minPart(dayMinutes(d))}`;
  return parts.map((p, i) => {
    const w = dayWorkout(d, p);
    return html`${i ? ' · ' : ''}${w.name}: ${count(w.items.length, 'exercise')}, ${minPart(dayMinutes(w))}`;
  });
}
/** A workout day: its weekday or number, its name and its exercises by name; open, each of them, and what can be done with the day. */
function dayPart(R: Routine, d: Day, i: number): TemplateResult {
  fixSupersets(d.items);
  const open = openDay(R) === d.id,
    here = state.draft?.dayId === d.id && !state.draft.editingId;
  return html`<section class="pd" data-did=${d.id}><button type="button" class="pdh" data-act="dFold" data-id=${d.id} aria-expanded=${String(open)}><span class=${i === dayNow(R) ? 'd td' : 'd'}>${dayLabel(R, i)}</span><span class="a"><b>${d.name}</b><span class=${open ? nothing : 'cut2'}>${
    d.items.length ? (open ? dayMeta(d) : d.items.map(itemName).join(', ')) : 'No exercises yet'
  }</span></span><span class="chev" aria-hidden="true"></span></button>${
    open
      ? html`<div class="pb">${sessionCapNote(d)}<ul class="items" data-day=${String(i)}>${d.items.map((it, ii) => itemPart(R, d, i, it, ii))}</ul>
<div class="row"><button type="button" class="btn sm" data-act="pickDay" data-day=${String(i)}>+ Exercise</button><button type="button" class="btn sm" data-act="dayOpts" data-id=${d.id} aria-haspopup="dialog">Day Options</button>${
          R.id === state.activeRoutineId && hasWorkout(d)
            ? here
              ? html`<button type="button" class="btn sm primary u-mlauto" data-act="dayOpen" data-date=${state.draft?.date ?? ''}>Resume</button>`
              : html`<button type="button" class="btn sm primary u-mlauto" data-act="startSession" data-day=${String(i)}>Start</button>`
            : nothing
        }</div></div>`
      : nothing
  }</section>`;
}

/* ---------- the page ---------- */

/** What another routine is, in a line: its days, and when it was last trained. */
export function routineSaid(r: Routine): string {
  const last = state.sessions.reduce((a, s) => (s.routineId === r.id && s.date > a ? s.date : a), '');
  return routineEmpty(r)
    ? 'No exercises yet'
    : [
        count(trainDaysOf(r), 'day'),
        r.id === state.activeRoutineId ? 'in use' : last ? `last used ${fmtDate(last)}` : 'not used yet'
      ].join(' · ');
}
/** The lifter's other routines, each a tap from being used, and those with nothing in them to clear away. */
function othersPart(R: Routine): TemplateResult {
  const others = state.routines.filter(r => r.id !== R.id),
    spare = routineClutter();
  return html`<h3 class="gl">Other Routines</h3>${
    others.length
      ? html`<div class="rsm">${others.map(r => html`<button type="button" data-act="routineOpen" data-id=${r.id} aria-haspopup="dialog"><b>${r.name}</b><span>${routineSaid(r)}</span></button>`)}</div>`
      : nothing
  }<div class="row u-mt10"><button type="button" class="btn sm" data-act="rTemplate" aria-haspopup="dialog">+ Routine</button></div>${
    spare.length
      ? html`<div class="callout yellow u-m10-0"><p class="u-m0-0-8">Never used, and empty or a copy of another: ${spare.map(r => r.name).join(', ')}.</p><button type="button" class="btn sm" data-act="rClean">Remove ${spare.length > 1 ? 'Them' : 'It'}</button></div>`
      : nothing
  }`;
}

/** The parts of Plan that are a row: one after another, they stand on one surface. */
const ROWS: readonly string[] = ['schedule', 'pvol', 'library'];
/** Plan, as a template of the log and `ui`: the routine shown (ui.bRoutine) as a week, its workouts, and the ways to its sets a muscle, the library and the other routines, in the lifter's order (Edit Sections). */
export function viewProgram(): TemplateResult {
  const R = curRoutineB(),
    vol = planVolume(R);
  const parts = placed('program', [
    ['routine', weekCard(R)],
    [
      'days',
      html`<div id="dayList">${R.days.map((d, i) => (d.rest ? nothing : dayPart(R, d, i)))}</div>
<div class="row u-mb10"><button type="button" class="btn sm" data-act="addDayOpen" aria-haspopup="dialog">+ Workout Day</button></div>`
    ],
    [
      'schedule',
      navRow('Schedule', 'schedOpen', { sub: R.schedule === 'weekly' ? 'Set weekdays' : 'In order, any day' })
    ],
    [
      'pvol',
      navRow('Weekly Sets', 'pvolOpen', {
        sub: vol.of ? `${vol.on} of ${count(vol.of, 'muscle')} on target` : 'What this routine plans for each muscle'
      })
    ],
    [
      'library',
      section({ sk: 'program:library', key: 'library', title: 'Exercise Library', body: libraryPart(), late: true })
    ],
    ['others', othersPart(R)]
  ]);
  const drawn: Part[] = [];
  let run: Part[] = [];
  const close = (): void => {
    if (run.length) drawn.push(group(run));
    run = [];
  };
  for (const [key, part] of parts)
    if (key && ROWS.includes(key)) run.push(part);
    else {
      close();
      drawn.push(part);
    }
  close();
  return html`${pageTitle('', 'Plan', '')}${drawn}${tabFoot('program')}`;
}

/* ---------- what Plan does ---------- */

/** Whether a copy in Recently deleted (a session's exercises or a routine's days) names lift `id`. */
function namesLift(data: Rec, id: string): boolean {
  const named = (xs: unknown): boolean => (arr(xs) || []).some(b => rec(b)?.['exId'] === id);
  return named(data['ex']) || (arr(data['days']) || []).some(d => named(rec(d)?.['items']));
}
/** Opens a day of the routine shown, and brings it to the top. */
export function showDay(id: string): void {
  ui.dayFocus = id;
  rerenderKeepScroll();
  try {
    document.querySelector(`.pd[data-did="${CSS.escape(id)}"]`)?.scrollIntoView({ block: 'start', behavior: 'smooth' });
  } catch (e) {
    // Scrolling is best effort: an old browser without the options object leaves the page where it is.
  }
}

/** Plan's actions, by the data-act their buttons carry; the page's action table takes them in. */
export const PLAN_ACTS: Readonly<Record<string, (t: Tap) => void>> = {
  toggleItem(t) {
    ui.openItem = ui.openItem === t.dataset.uid ? null : t.dataset.uid;
    rerenderKeepScroll();
  },
  /** A day folded or unfolded; from the week, always unfolded. */
  dFold(t) {
    const id = t.dataset.id || '';
    if (openDay(curRoutineB()) === id && !t.dataset.on) {
      ui.dayFocus = '';
      rerenderKeepScroll();
    } else showDay(id);
  },
  /** An exercise a place up or down its day. */
  iMove(t) {
    const d = curRoutineB().days[num(t.dataset.day)],
      i = num(t.dataset.i);
    if (!d) return;
    act(() => move(d.items, i, i + num(t.dataset.by)), { core: true });
    rerenderKeepScroll();
  },
  iDel(t) {
    const d = curRoutineB().days[num(t.dataset.day)];
    if (!d) return;
    let gone: PlanItem | undefined;
    act(
      () => {
        [gone] = d.items.splice(num(t.dataset.i), 1);
      },
      { core: true, undo: true }
    );
    rerenderKeepScroll();
    if (gone) sayWith('exRemovedFrom', { lift: itemName(gone) });
  },
  rClean() {
    const c = routineClutter();
    if (!c.length) return;
    confirmBox(
      `Remove ${c.length} routine${c.length > 1 ? 's' : ''}?`,
      `${c.map(r => r.name).join(', ')}. ${c.every(plainTemplate) ? 'Ready-made ones can be added again from **+ Routine**.' : `Any you changed stay under **Recently Deleted** in **History** for ${TRASH_DAYS} days.`}`,
      'Remove',
      () => {
        let n = 0;
        const done = act(
          () => {
            const cc = routineClutter();
            n = cc.length;
            const ids = new Set(cc.map(r => r.id));
            for (const r of cc) toTrash('routine', r);
            state.routines = state.routines.filter(r => !ids.has(r.id));
          },
          { core: true, check: () => routineClutter().length > 0, undo: true }
        );
        if (!done) return;
        if (!state.routines.find(r => r.id === ui.bRoutine)) ui.bRoutine = state.activeRoutineId;
        render();
        sayWith('routinesRemoved', { n });
      },
      true
    );
  },
  ssToggle(t) {
    const f = findItem(t.dataset.uid);
    if (!f) return;
    const day = f.r.days[f.di];
    if (!day) return;
    // linkToggle changes the items only when a link can be made or undone, so the change is checked for first.
    let changed = false;
    act(
      () => {
        changed = linkToggle(day.items, f.i, x => x);
      },
      { core: true }
    );
    if (changed) rerenderKeepScroll();
  },
  /* An exercise any record still names (a routine, a session, the workout open or set aside, or anything in Recently
     deleted, which can come back) is hidden from the library, never removed: removed, a session restored later would
     name a lift the log no longer holds. */
  exDel(t) {
    const id = t.dataset.ex || '';
    const e = EX(id);
    const used =
      state.routines.some(r => r.days.some(d => d.items.some(i => i.exId === id))) ||
      state.sessions.some(s => s.ex.some(b => b.exId === id)) ||
      (!!state.draft && state.draft.ex.some(b => b.exId === id)) ||
      parkedNames(id) ||
      state.trash.some(x => namesLift(x.data, id));
    confirmBox(
      e.custom ? `Delete ${e.name}?` : `Hide ${e.name}?`,
      `It leaves the library.${used ? ' Your routines and past workouts keep it.' : ''}`,
      e.custom ? 'Delete' : 'Hide',
      () => {
        const done = act(
          () => {
            const cur = state.exercises.find(x => x.id === id);
            if (!cur) return;
            if (used) cur.archived = true;
            else {
              state.exercises = state.exercises.filter(x => x.id !== id);
              // Built-ins are added again from the library on every load, so without this the deletion reversed itself on the next reload.
              if (!e.custom && !state.settings.removedLib.includes(id)) state.settings.removedLib.push(id);
            }
          },
          { core: true, check: () => state.exercises.some(x => x.id === id), undo: true }
        );
        rerenderKeepScroll();
        if (done) say('exerciseDeleted');
      },
      true
    );
  }
};

/* ---------- Plan's fields ---------- */

const clamp = (x: number, lo: number, hi: number): number => Math.min(Math.max(x, lo), hi);

/* An exercise's numbers, typed (data-it): each keystroke that reads as a
   number is kept, within what the engine reads (1 to 30 sets, reps or
   seconds 1 to 600, rest up to 30 minutes), and saved when the typing pauses.
   Its load's are the lift's (liftload.ts). */
function itemInput(t: Field): void {
  const f = findItem(t.dataset.uid);
  if (!f) return;
  const k = t.dataset.it;
  const n = numIn(t.value);
  if (k === 'maxBy') {
    maxByTyped(f.it.exId, n);
    return;
  }
  if (n == null) return;
  act(
    () => {
      if (k === 'rir') f.it.rir = clamp(effIn(n), 0, EFFORT_TOP);
      else if (k === 'sets') f.it.sets = clamp(Math.round(n), 1, LIMITS.sets);
      else if (k === 'rest') f.it.rest = clamp(Math.round(n), 0, LIMITS.restS);
      else if (k === 'repMin') f.it.repMin = clamp(Math.round(n), 1, LIMITS.repRange);
      else if (k === 'repMax') f.it.repMax = clamp(Math.round(n), 1, LIMITS.repRange);
    },
    { core: true, soon: true }
  );
}

/* Left (on change): never a minimum above the maximum ("1 x 12-10", which
   nothing can read). The field just changed wins: a
   minimum typed above the maximum raises it, a maximum typed below the
   minimum lowers it, so typing 12 then 15 into a 6 to 10 range gives 12 to
   15. A change is carried into a workout in progress (syncDraftPlan). */
function itemChange(t: Field): void {
  const f = findItem(t.dataset.uid);
  const k = t.dataset.it;
  let range = '';
  act(
    () => {
      if (!f) return;
      if ((k === 'repMin' || k === 'repMax') && +f.it.repMin > +f.it.repMax) {
        if (k === 'repMin') f.it.repMax = f.it.repMin;
        else f.it.repMin = f.it.repMax;
        range = repSpan(f.it.repMin, f.it.repMax, '-');
      }
      // The caches go first, so the workout in progress reads the plan as it now is.
      invalidate();
      syncDraftPlan(f);
    },
    { core: true }
  );
  if (range) sayWith('rangeSet', { range });
  rerenderKeepScroll();
}

/** A field on Plan typed in (the input event): whether it was one of Plan's. */
export function planInput(t: Field): boolean {
  if (t.dataset.it) {
    itemInput(t);
    return true;
  }
  return linesInput(t);
}

/** A field on Plan left or picked (the change event), other than by data-bind: whether it was one of Plan's. */
export function planChange(t: Field): boolean {
  if (t.dataset.it) {
    itemChange(t);
    return true;
  }
  if (linesChange(t)) return true;
  if (t.dataset.moveto) {
    const f = findItem(t.dataset.moveto);
    if (!f) return true;
    // "3" is a day, "3:2" its second workout on a fixed-weekday routine.
    const [toS, partS] = t.value.split(':');
    const to = +(toS ?? '');
    const pm = partS === '2' && f.r.schedule === 'weekly';
    const from = f.r.days[f.di];
    const dest = f.r.days[to];
    if (!from || !dest || (to === f.di && pm === !!f.it.pm)) return true;
    act(
      () => {
        from.items.splice(f.i, 1);
        if (pm) f.it.pm = true;
        else delete f.it.pm;
        dest.items.push(f.it);
        Object.assign(dest, trainOn(dest));
      },
      { core: true, undo: true }
    );
    rerenderKeepScroll();
    sayWith('movedToDay', { lift: itemName(f.it), day: pm ? pmNameOf(dest) : dest.name });
    return true;
  }
  return false;
}

/* ---------- drags ---------- */

/* Sortable's element goes back where lit-html drew it first (dragDrop), after
   it has finished with the drop and in one task, so the old order is never painted; then the log changes and Plan draws it moved. */
/** An exercise held and moved within its day. */
export function dropItem(evt: SortableEnd): void {
  const di = num(evt.from.dataset.day),
    from = evt.oldIndex ?? -1,
    to = evt.newIndex ?? -1;
  pageDragEnd(evt.item);
  setTimeout(() => {
    dragDrop();
    const d = curRoutineB().days[di];
    if (from === to || !d?.items[from]) return;
    act(() => move(d.items, from, to), { core: true });
    rerenderKeepScroll();
  }, 0);
}
/** An exercise held in the library and dropped in a day: among its exercises where it is open, last where it is folded, which opens it. */
export function dropLib(evt: SortableEnd): void {
  const id = evt.item.dataset.ex,
    did = evt.to.closest<HTMLElement>('.pd')?.dataset.did,
    open = evt.to.matches('ul.items'),
    at = open ? evt.newIndex : undefined;
  pageDragEnd(evt.item);
  setTimeout(() => {
    dragDrop();
    const di = curRoutineB().days.findIndex(d => d.id === did);
    if (di < 0 || !id) return;
    pickAddDay({ ...planLibrary(), day: di }, id, at);
    if (!open && did) showDay(did);
  }, 0);
}
