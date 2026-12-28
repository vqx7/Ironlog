/* Today: the card (todaycard.ts), the streak, and under them the sections, in the lifter's order: an injury being looked
   after, the workout's lifts, the lifts moving up, the muscle map, the week, and the three a new install starts without
   (At a Glance, the coach, the body). Before the first workout it is the first pages (firstpage.ts). What a button opens
   elsewhere is reached by its data-act through events.ts's table. */

import { html, nothing } from 'lit-html';
import type { TemplateResult } from 'lit-html';
import { bodyCard } from './body';
import { cardNow, noLog, liftsWithPR, liftWord, nz, recent4w, setShort } from './display';
import { cardPart, hasLifts, previewPart, streakPart } from './todaycard';
import type { Card } from './due';
import { firstPage, obActive } from './firstpage';
import { RECENT_WEEKS } from './formulas';
import { fmtDate } from './format';
import { installKind } from './env';
import { injLabel } from './library';
import {
  activeRoutine,
  coach,
  EX,
  exInjury,
  exName,
  freeMode,
  liftsMoving,
  streakWhy,
  weekStart,
  weekStreak
} from './live';
import { mapCard } from './map';
import { closeModal, render, rerenderKeepScroll } from './page';
import { ACCT_LATER, ICON_NOTE, INSTALL_LATER, WKVIEW_KEY, prefSet } from './storage';
import { state, ui } from './store';
import { say, sayWith } from './toast';
import type { Injury } from './types';
import { addDays, daysBetween, monthOf, today, WEEK_DAYS } from './util';
import { holoLine, section, slotted, sparkPoints, tabFoot, tipButton } from './view';
import type { Part } from './view';
import { weekBounds, weekCard, weekShown } from './week';

/** Today, with no workout in progress on the screen: the first pages, or the card and what is under it. */
export function viewToday(): TemplateResult {
  if (obActive()) return firstPage();
  const c = cardNow();
  // A day picked in a routine that has since lost it is let go.
  if (typeof ui.todayDay === 'number' && ui.todayDay >= activeRoutine().days.length) ui.todayDay = null;
  return html`${cardPart(c)}${under(c)}`;
}

/* ---------- the sections ---------- */

/** What stands under the card, in the lifter's order. */
function under(c: Card): Part[] {
  const inj = injuryCard(),
    mv = movingCard();
  const parts: (readonly [string | null, Part])[] = [
    ...(inj ? [['injuries', inj] as const] : []),
    [null, streakPart()],
    ...(hasLifts(c) ? [['session', previewPart(c)] as const] : []),
    [null, preApp()],
    ...(mv ? [['moving', mv] as const] : []),
    ['map', mapCard()],
    ['week', weekCard()],
    ['tiles', glanceCard()],
    ['coach', coachCard()],
    ['body', bodyCard()],
    [null, tabFoot('today', TODAY_OFFER)]
  ];
  return slotted('today', parts);
}
/** Whether a hidden section has something to show, for the line at the foot. */
const TODAY_OFFER: Readonly<Record<string, () => boolean>> = {
  'today:session': () => hasLifts(cardNow()),
  'today:injuries': () => (state.injuries || []).length > 0,
  'today:moving': () => liftsMoving().length > 0
};

/** Nothing logged yet: where workouts done before this app go, since bests and targets start from what a lifter can already do (V). */
const preApp = (): Part =>
  noLog() && !state.draft
    ? html`<p class="small muted" id="preApp"><button type="button" class="linkbtn" data-act="pastOpen">Log a Past Workout</button> so your targets start from your bests.</p>`
    : nothing;

/** The lifts of the routine a sore area holds at last time's weight, each once. */
function heldLifts(m: string): string[] {
  const ids = new Set(activeRoutine().days.flatMap(d => d.items.map(it => it.exId)));
  return [...ids].filter(id => exInjury(EX(id)) === m).map(exName);
}
/** The injuries being looked after, open: what each holds back, and its two buttons; null with none. */
function injuryCard(): TemplateResult | null {
  const inj = state.injuries || [],
    t = today();
  if (!inj.length) return null;
  const due = (x: Injury): boolean => !!x.ask && x.ask <= t;
  const back = inj.filter(due),
    names = (l: readonly Injury[]): string => l.map(x => injLabel(x.m)).join(', ');
  const row = (x: Injury): TemplateResult => {
    const lifts = heldLifts(x.m),
      about = [inj.length > 1 ? injLabel(x.m) : '', x.date ? `Since ${fmtDate(x.date)}` : '', x.note ?? ''].filter(
        Boolean
      );
    return html`<div class="injr">${about.length ? html`<p class="small muted u-m0">${about.join(' · ')}</p>` : nothing}<p class="small u-m0">${
      lifts.length
        ? `${lifts.join(', ')} ${lifts.length === 1 ? 'stays' : 'stay'} at last time's weight, with nothing to beat.`
        : 'Lifts that load it stay at last time\u2019s weight, with nothing to beat.'
    }</p><div class="row"><button type="button" class="btn sm" data-act="injClear" data-id=${x.id}>It's Better</button><button type="button" class="btn sm" data-act="brkOpen" data-k="injury">Change</button></div></div>`;
  };
  return section({
    sk: 'today:injuries',
    key: 'injuries',
    title: 'Injuries',
    def: true,
    sub: back.length
      ? html`<b>${names(back)}</b>, ready to come back?`
      : html`<b>${names(inj)}</b>, until you clear ${inj.length === 1 ? 'it' : 'them'}`,
    body: inj.map(row)
  });
}

/** Lifts Moving lists three, the fastest first. */
const MOVING_ROWS = 3;
/** The lines, in px: beside a lift's name, and the first lift's beside the title. */
const SPARK = { w: 80, h: 24, pad: 2 },
  SPARK_TOP = { w: 56, h: 22, pad: 3 };
/** The lifts whose word is up, each with the line its word was read from and its latest heaviest set, a tap from its page; null when none is. */
function movingCard(): TemplateResult | null {
  const all = liftsMoving();
  if (!all.length) return null;
  const wk = all.every(x => x.wk === all[0].wk) ? all[0].wk : null;
  const line = (v: readonly number[], at: typeof SPARK, id: string): TemplateResult =>
    html`<svg class="mvline" width=${at.w} height=${at.h} viewBox=${`0 0 ${at.w} ${at.h}`} aria-hidden="true">${holoLine(id, at.w)}<polyline points=${sparkPoints(v, at.w, at.h, at.pad)} stroke=${`url(#${id})`}></polyline></svg>`;
  const rows = all.slice(0, MOVING_ROWS).map((m, k) => {
    const ex = EX(m.id),
      set = m.top && ex ? setShort(ex, m.top) : '';
    return html`<button type="button" class="mvrow" data-act="liftOpen" data-ex=${m.id} aria-label=${`${exName(m.id)}, moving up${set ? `, latest best set ${set}` : ''}`}><span class="mvname">${exName(m.id)}</span>${m.line.length > 1 ? line(m.line, SPARK, `mvg${k}`) : nothing}<span class="mvset">${set}</span></button>`;
  });
  return section({
    sk: 'today:moving',
    key: 'moving',
    title: 'Lifts Moving',
    sub: html`<b>${all.length} up</b>${wk ? ` in ${wk} weeks` : ''}`,
    viz: all[0].line.length > 1 ? line(all[0].line, SPARK_TOP, 'mvgt') : nothing,
    help: 'moving',
    helpBody: `Lifts moving up, fastest first. Each line is the trend over ${wk ? `the ${wk} weeks` : 'the weeks'} it covers, lighter workouts left out; the set beside it is the heaviest of the latest workout.`,
    body: html`<div class="mvcard">${rows}</div>`
  });
}

/** At a Glance: the streak, and the lifts with a PR in the last weeks. */
function glanceCard(): TemplateResult {
  const sk = weekStreak(),
    why = streakWhy(),
    prs = recent4w().prs,
    n = liftsWithPR(prs),
    last = prs[0],
    ago = last ? daysBetween(last.date, today()) : null;
  const streak = noLog() ? 'No streak yet' : `${sk.weeks}-week streak`;
  return section({
    sk: 'today:tiles',
    key: 'tiles',
    title: 'At a Glance',
    sub: noLog() ? 'Nothing logged yet' : streak,
    body: html`<div class="tiles">
<button type="button" class="tile" data-act="goDash" data-sec="consistency" aria-label=${`${streak}${why ? `. ${why.text}` : ''}. Open consistency`}><div class="tv">${nz(sk.weeks)}</div><div class="tl">week streak</div><div class="ts">${
      why
        ? why.text
        : freeMode()
          ? 'Weeks trained in a row'
          : sk.done
            ? 'This week is done'
            : `Weeks with ${sk.need}+ workouts`
    }${sk.best > sk.weeks ? ` · best ${sk.best}` : ''}</div></button>
<button type="button" class="tile" data-act="goDash" data-sec="records" aria-label=${`${noLog() ? 'No PRs yet' : `${n} ${liftWord(n)} with a PR in the last ${RECENT_WEEKS} weeks`}. Open Records`}><div class="tv">${nz(n)}</div><div class="tl">${liftWord(n)} with a PR, ${RECENT_WEEKS}\u00a0wk</div><div class="ts">${
      last
        ? `Latest: ${exName(last.exId)}, ${ago === 0 ? 'today' : ago === 1 ? 'yesterday' : `${ago} days ago`}`
        : 'None yet'
    }</div></button>
</div>`
  });
}

/** The coach's tone in words. Never a word read from counts of lifts up and stuck (V, 2026-12-13): no one is expected to beat every lift every week, and a count of stuck lifts only discourages. */
const TONE_WORDS: Readonly<Record<string, string>> = {
  red: 'Act now',
  yellow: 'One change',
  green: 'On track',
  blue: 'Note'
};
/** The coach: its one line, why, and its one action. */
function coachCard(): TemplateResult {
  const c = coach();
  const go = !c.act
    ? nothing
    : c.act.deload
      ? html`<button type="button" class="btn sm u-mt8" data-act="brkOpen" data-k="deload">${c.act.label}</button>`
      : html`<button type="button" class="btn sm u-mt8" data-act="goDash" data-sec=${c.act.sec ?? nothing} data-m=${c.act.m || nothing} data-ex=${c.act.ex || nothing}>${c.act.label}</button>`;
  return section({
    sk: 'today:coach',
    key: 'coach',
    title: 'Coach',
    sub: html`<span class=${`pill ${c.tone}`}>${TONE_WORDS[c.tone] || TONE_WORDS.blue}</span>`,
    body: html`<p class="u-m0">${c.text}${c.why ? html` ${tipButton(c.why, 'Why')}` : nothing}</p>${go}`
  });
}

/* ---------- the taps ---------- */

/** Today's own taps: what This Week shows, and what this device remembers was put off. */
export const TODAY_ACTS: Readonly<Record<string, (t: { dataset: DOMStringMap }) => void>> = {
  /** The ring: This Week, opened and brought into view. */
  goWeek() {
    ui.folds['today:week'] = true;
    render();
    const el = document.querySelector('[data-sk="today:week"]');
    if (el instanceof HTMLDetailsElement) {
      el.open = true;
      // Scrolling is best effort: a browser without scrollIntoView's options still opens the section.
      if (el.scrollIntoView) el.scrollIntoView({ block: 'start', behavior: 'smooth' });
    }
  },
  // This week on Today, a week back or ahead, or back to this week, within the weeks it steps between.
  wkStep(t) {
    const v = t.dataset['v'];
    const cur = weekStart(today());
    const ws = v === 'now' ? cur : addDays(weekShown(), (v === '-1' ? -1 : 1) * WEEK_DAYS);
    const { min, max } = weekBounds();
    if (ws < min || ws > max) return;
    ui.wkWs = ws === cur ? undefined : ws;
    rerenderKeepScroll();
  },
  // This week on Today: the week, or the month (remembered on this device).
  wkView(t) {
    const v = t.dataset['v'] === 'month' ? 'month' : 'week';
    ui.wkView = v;
    if (v === 'month') ui.calYm = monthOf(today());
    else ui.wkWs = undefined;
    prefSet(WKVIEW_KEY, v);
    rerenderKeepScroll();
  },
  /* Each says what it hid and where that stays, from where the lifter is: the menu at the top right (V, 2026-11-12: "Hidden. Settings > Your data has
     it." read as the log and named nothing). */
  acctLater() {
    prefSet(ACCT_LATER, '1');
    rerenderKeepScroll();
    say('accountLineHidden');
  },
  installLater() {
    prefSet(INSTALL_LATER, '1');
    rerenderKeepScroll();
    sayWith('installLineHidden', { ios: /^ios/.test(installKind()) });
  },
  iconLater() {
    prefSet(ICON_NOTE, '1');
    if (ui.modal && ui.modal.kind === 'icon') closeModal();
    rerenderKeepScroll();
  }
};
