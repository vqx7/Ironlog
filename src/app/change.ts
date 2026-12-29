/* The coach's one change, as Stats opens with it and Today's Coach says it: what to do, what that goes by, and the
   buttons that do it. Sets a muscle is short of go on the plan with one tap, on a day that has room (coach.ts,
   setsAdviceIn); "Other Lifts" picks another for the same day; "Not Now" puts it off. */

import { html, nothing } from 'lit-html';
import type { TemplateResult } from 'lit-html';
import { act } from './act';
import type { CoachLine, SetsToAdd } from './coach';
import { weakWord } from './coach';
import { ML } from './library';
import type { Score } from './model';
import { activeRoutine, coach, EX, itemName, pushes, avgWeeks, shortLine, weakLineOf, weakSpots } from './live';
import { newItem, regionWk } from './display';
import { setsSaid } from './linewords';
import { marked } from './marks';
import { isOff, putOff } from './notices';
import { openModal, rerenderKeepScroll } from './page';
import { pmNameOf, trainOn } from './routines';
import { state, ui } from './store';
import { sayWith } from './toast';
import type { Day, PlanItem } from './types';
import { WEEK_DAYS, count } from './util';
import { dirMark, navRow, tap, tipButton } from './view';
import type { Part } from './view';

/** The weeks "Not Now" puts a change off for (a convention: the average it goes by is new by then). */
const LATER_WEEKS = 4;
/** The element a tap came from. */
type Tap = { dataset: DOMStringMap };
const laterKey = (a: SetsToAdd): string => `sets:${a.m}`;

/** The day of the plan sets are added to. */
const dayOf = (a: SetsToAdd): Day | undefined => activeRoutine().days.find(x => x.id === a.day);
/** The exercise of that day whose sets go up, where the day has the lift. */
const itemOf = (a: SetsToAdd): PlanItem | undefined =>
  a.there ? dayOf(a)?.items.find(x => x.exId === a.exId && !!x.pm === !!a.pm) : undefined;
/** The lift as that day does it, a variation by its own name; one the day doesn't have yet, by the lift's. */
const liftSaid = (a: SetsToAdd): string => itemName(itemOf(a) ?? a);
/** The name of the workout they are added to. */
function dayName(a: SetsToAdd): string {
  const d = dayOf(a);
  return !d ? '' : a.pm ? pmNameOf(d) : d.name;
}

/** The buttons of the coach's change: a muscle's target raised, the sets added, another lift for them or not now, a lighter week planned, or what it is about shown. */
function buttons(c: CoachLine, later: boolean): Part {
  const { act: go, add: a, raise: up } = c;
  if (c.pick)
    return html`<button type="button" class="btn sm" ${tap('setOpen', { g: 'you', at: 'priority' })}>Pick a Muscle</button>`;
  if (up)
    return html`<button type="button" class="btn sm" ${tap('prioRaise', { m: up.m })}>Raise Its Target to ${up.to}</button>${
      go
        ? html`<button type="button" class="btn sm" ${tap('goDash', { sec: go.sec, m: go.m })}>${go.label}</button>`
        : nothing
    }`;
  if (a)
    return html`<button type="button" class="btn sm" ${tap('changeAdd', { m: a.m })}>${a.there ? 'Add to' : 'Add'} ${liftSaid(a)}, ${dayName(a)}</button><button type="button" class="btn sm" ${tap('changeOther', { m: a.m })}>Other Lifts</button>${
      later ? html`<button type="button" class="btn sm" data-act="changeLater">Not Now</button>` : nothing
    }`;
  if (!go) return nothing;
  return go.deload
    ? html`<button type="button" class="btn sm" data-act="brkOpen" data-k="deload">${go.label}</button>`
    : html`<button type="button" class="btn sm" ${tap('goDash', { sec: go.sec, m: go.m, ex: go.ex })}>${go.label}</button>`;
}
/** What to do, with the mark of what it names. */
export const changeHead = (c: CoachLine): Part => (c.dir ? html`${dirMark(c.dir, { said: true })} ${c.head}` : c.head);
/** What the change goes by, its reason behind an i, and its buttons. */
export function changeBody(c: CoachLine, later = false): TemplateResult {
  const go = buttons(c, later);
  return html`${c.said || c.why ? html`<p class="chg-s">${marked(c.said)}${c.why ? html` ${tipButton(c.why, 'Why')}` : nothing}</p>` : nothing}${go === nothing ? nothing : html`<div class="row u-mt10">${go}</div>`}`;
}
/** A weak spot's row: the muscle and what its strength does, opening its page. */
export const weakRow = (x: Score): TemplateResult =>
  navRow(ML[x.m], 'muscleOpen', {
    sub: html`${dirMark(x.word === 'down' ? 'down' : 'flat', { said: true })} ${weakWord(x)}`,
    data: { m: x.m }
  });
/** The weak spots listed under the change. */
const WEAK_SHOWN = 2;
/* Where to put the work (V, 2026-12-27: "Where do I need to focus more?"): the coach's one change with its reason, then
   the muscles behind. A change about one lift is never Stats' headline (V, 2026-12-13): the lift's own page says it, and
   here its place is taken by the first weak spot with what to do for it; with none, the lift going down is named under a head of its own, so the card never says all is well beside Today's coach. With Push Me to Progress off there is no card, and a change put off waits. */
/** "Where to Focus", under Stats' Progress. */
export function focusCard(): Part {
  if (!pushes()) return nothing;
  const c = coach(),
    weak = weakSpots(),
    off = !!c.add && isOff(laterKey(c.add));
  const said: CoachLine | null =
    c.act?.sec === 'exercise'
      ? weak[0]
        ? weakLineOf(weak[0].m)
        : { head: 'One lift to look at', said: `${c.head}. ${c.said}`, act: c.act, ...(c.why ? { why: c.why } : {}) }
      : off
        ? null
        : c;
  const named = said?.add?.m ?? said?.act?.m,
    rest = weak.filter(x => x.m !== named).slice(0, WEAK_SHOWN);
  if (!said && !rest.length) return nothing;
  return html`<section class="nx3 chg" id="dashSummary"><h3>Where to Focus</h3>${
    said ? html`<b>${changeHead(said)}</b>${changeBody(said, true)}` : nothing
  }${rest.map(weakRow)}</section>`;
}

/** What to do for a muscle, as the coach says it: short of its target over the weeks Stats averages, else a weak spot; nothing where it is neither. */
export function muscleChange(m: string): CoachLine | null {
  const avg = avgWeeks(regionWk()),
    line = (avg && shortLine(avg, m)) ?? (pushes() ? weakLineOf(m) : null);
  return line ? { ...line, act: null } : null;
}
/** The sets a button offers: a muscle's own page and Stats' headline can offer different muscles. */
const setsOf = (t: Tap): SetsToAdd | null | undefined => {
  const c = coach();
  return c.add?.m === t.dataset.m ? c.add : muscleChange(t.dataset.m ?? '')?.add;
};

/** The change's taps. */
export const CHANGE_ACTS: Readonly<Record<string, (t: Tap) => void>> = {
  /** The sets, on the day the button names. */
  changeAdd(t) {
    const a = setsOf(t),
      d = a && dayOf(a);
    if (!a || !d) return;
    const it = itemOf(a),
      made = { ...newItem(a.exId), sets: a.n, ...(a.pm ? { pm: true as const } : {}) },
      day = dayName(a),
      lift = liftSaid(a);
    act(
      () => {
        if (it) it.sets = +it.sets + a.n;
        else d.items.push(made);
        Object.assign(d, trainOn(d));
      },
      { core: true, undo: true }
    );
    ui.todayDay = null;
    rerenderKeepScroll();
    if (a.there) sayWith('setsToDay', { sets: count(a.n, 'set'), lift, day });
    else
      sayWith('addedToDay', {
        lift,
        day: `${day}, ${setsSaid(EX(a.exId), { n: a.n, lo: +made.repMin, hi: +made.repMax })}`
      });
  },
  /** The library, at the muscle's lifts: the one picked goes on the same day, with the same sets. */
  changeOther(t) {
    const a = setsOf(t);
    if (!a) return;
    ui.bRoutine = state.activeRoutineId;
    openModal({
      kind: 'picker',
      mode: 'addDay',
      day: activeRoutine().days.findIndex(d => d.id === a.day),
      ...(a.pm ? { pm: true as const } : {}),
      sets: a.n,
      title: `Add to ${dayName(a)}`,
      q: '',
      m: a.m,
      more: true
    });
  },
  changeLater() {
    const a = coach().add;
    if (!a) return;
    putOff(laterKey(a), LATER_WEEKS * WEEK_DAYS);
    rerenderKeepScroll();
    sayWith('changeLater', { weeks: LATER_WEEKS });
  }
};
