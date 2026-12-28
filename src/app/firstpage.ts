/* The first pages, which a new install opens on instead of Today: what the app does, shown in two lifts, and the ways to
   start, none of which asks for anything first; then the ready-made routines by days a week. An account, a bodyweight
   and a photo are asked for later, once there is a reason to (notices.ts). Any workout, the demo or a sign-in that brings
   a log ends them. A sign-out that leaves the log on this phone comes back here too (V: "sign out should go to the main
   page"), with the way back into that log; a workout in progress always shows, signed out or not. */

import { html, nothing } from 'lit-html';
import type { TemplateResult } from 'lit-html';
import { act } from './act';
import { APP_NAME } from './config';
import { LOCKUP } from './icons';
import { undoLabel } from './display';
import { estMin, min5 } from './format';
import { appU, dayMinutes, prof, fromDApp, fmtWApp } from './live';
import { starterSigs } from './normalize';
import { openPage, render, rerenderKeepScroll } from './page';
import { AUTH } from './providers';
import { PROF_DAYS } from './profile';
import { demoRestore, OB_OUT, prefDel, prefGet, undoStack } from './storage';
import { dropStarter, routineFromTemplate, TEMPLATES } from './routines';
import { SAFETY_TXT } from './settings';
import { acct, showTab, state, ui } from './store';
import { cloudChecked, cloudFirstPull } from './sync';
import { say } from './toast';
import { numWord, uid, upFirst, WEEK_DAYS } from './util';
import { group, markup, navRow } from './view';
import { pageTo } from './frame';

/** Whether the first page is held open on this device after a sign-out that kept the log on it. */
export function obGate(): boolean {
  return !!AUTH() && !acct.user && prefGet(OB_OUT) === '1';
}
/** Lets the first page go, on a sign-in made here or the way back into the log kept here; not on any signed-in moment, since a confirmation link opened in this browser signs it in only until it is told where the app is used. */
export function obOutClear(): void {
  prefDel(OB_OUT);
}
/** Whether Today shows the first pages: no workout in progress, and held open after a sign-out, or a new install with nothing logged. */
export function obActive(): boolean {
  return !state.draft && (obGate() || (!state.settings.onboarded && !state.sessions.length));
}

/** The two lifts the first page shows, as Today asks them: what was done last time at the top of its range asks the next step up, for the least reps to beat. Kept in each unit's own round loads. */
const SHOWN = [
  { name: 'Bench Press', plan: '3 × 6 to 10', at: { lb: 185, kg: 85 }, need: '19+ in all' },
  { name: 'Lat Pulldown', plan: '3 × 8 to 12', at: { lb: 130, kg: 60 }, need: '25+ in all' }
] as const;

/** The first page, or, while it is not yet known whether this phone is signed in, the app's name alone, so nothing flashes away. */
export function firstPage(): TemplateResult {
  // A first pull that failed shows the page, or with no answer it would wait for ever.
  if (!cloudChecked || (AUTH() && !acct.checked) || cloudFirstPull())
    return html`<div class="ob"><div class="ob-splash"><p class="ob-logo">${markup(LOCKUP)}</p></div></div>`;
  const u = appU(),
    back = obGate();
  const undo = undoStack.length
    ? html`<button type="button" class="linkbtn tall" data-act="undo">${undoLabel()}</button>`
    : nothing;
  const signIn = html`<button type="button" class=${back ? 'btn primary big fullw' : 'linkbtn tall'} data-act="acctOpen" data-mode="signin">Sign In</button>`;
  return html`<div class="ob f1" id="obPage" data-step=${back ? 'back' : 'start'}>
<p class="kick">${APP_NAME}</p>
<h1 class="f1h">Know what to lift today, and how heavy.</h1>
<div class="f1p" aria-label="An example">${group(
    SHOWN.map(
      x =>
        html`<div class="nav"><span class="a"><b>${x.name}</b><span>${x.plan}</span></span><span class="v"><b>${fmtWApp(fromDApp(x.at[u]))} ${u}</b>${x.need}</span></div>`
    )
  )}</div>
<p class="small muted">Works in the browser and without internet. No account needed.</p>
${
  back
    ? html`${signIn}<button type="button" class="btn fullw u-mt8" data-act="obKept">Continue Without an Account</button>`
    : html`<button type="button" class="btn primary big fullw" data-act="obDays">Pick a Routine</button>
<div class="pair"><button type="button" class="btn" data-act="obOwn">Build Your Own</button><button type="button" class="btn" data-act="impOpen">Import</button></div>
<button type="button" class="btn fullw u-mt8" data-act="obFree">Log a Workout Now</button>`
}
<div class="row f1l">${back ? nothing : html`<button type="button" class="linkbtn tall" data-act="demoLoad">Try the Demo</button>${AUTH() ? signIn : nothing}`}<button type="button" class="linkbtn tall" data-act="menuOpen">Help</button>${undo}</div>
<p class="small muted f1c" id="obSafety"><span class="hastip" data-tip=${SAFETY_TXT}>Suggestions are estimates, not advice.</span></p></div>`;
}

/* ---------- the ready-made routines ---------- */

/** The days a week the routines are first shown for. */
const FIRST_DAYS = 3;
/** Days a week closer than this to a routine's own count as fitting it: one done every other day (3.5) fits 3 or 4. */
const FIT_DAYS = 0.5;
/** A ready-made routine as a list shows it: its workouts a week, and how long they take. */
interface Ready {
  key: string;
  name: string;
  who: string;
  week: number;
  min: string;
}
/** Every ready-made routine a lifter can pick. */
function readyMade(): Ready[] {
  return TEMPLATES.flatMap(t => {
    const r = t.hidden ? null : routineFromTemplate(t.key);
    if (!r) return [];
    const work = r.days.filter(d => !d.rest),
      mins = work.map(d => min5(dayMinutes(d))),
      lo = Math.min(...mins),
      hi = Math.max(...mins);
    return [
      {
        key: t.key,
        name: t.name,
        who: t.who,
        week: (work.length * WEEK_DAYS) / r.days.length,
        min: lo === hi ? estMin(lo) : `${lo} to ${hi} min`
      }
    ];
  });
}
/** The ready-made routines as rows; with `days`, those that fit that many a week, the closest first, the best named where one alone is. */
export function readyRows(days?: number): TemplateResult[] {
  const off = (r: Ready): number => Math.abs(r.week - (days ?? r.week));
  const list = readyMade()
    .filter(r => off(r) <= FIT_DAYS)
    .sort((a, b) => off(a) - off(b));
  // Named only where one alone has just that many days: among several, who each is for is the lifter's to read.
  const best = days && list.filter(r => !off(r)).length === 1;
  return list.map((r, i) =>
    navRow(r.name, 'tplPick', {
      sub: `${r.who} · ${r.min}`,
      value: best && !i ? html`<b class="fit">Best Fit</b>` : nothing,
      data: { k: r.key }
    })
  );
}
/** "Nine routines, 2 to 6 days a week", counted from the list. */
function allLine(): string {
  const week = readyMade().map(r => r.week);
  return `${Math.floor(Math.min(...week))} to ${Math.round(Math.max(...week))} days a week`;
}

/** The page that asks how many days a week, with the routines that fit; `all` lists every one. */
export function daysPage(p: { all?: boolean | undefined }): TemplateResult {
  const n = prof().days ?? FIRST_DAYS,
    u = appU(),
    all = readyMade().length;
  return html`<div class="ob f1" id="obPage" data-step="days"><button type="button" class="bk" data-act="pageUp">Back</button>
<div class="ph q"><div><h2>${p.all ? 'All Routines' : 'How many days a week?'}</h2></div></div>
${
  p.all
    ? group(readyRows())
    : html`<div class="chips f1d" role="group" aria-label="Days a week">${PROF_DAYS.map(
        d =>
          html`<button type="button" class=${d === n ? 'chip on' : 'chip'} data-act="obN" data-n=${d} aria-pressed=${String(d === n)}>${d}</button>`
      )}</div>${group(
        [readyRows(n), navRow(`All ${upFirst(numWord(all))} Routines`, 'obAll', { sub: allLine() })],
        `Fits ${n} Days`
      )}`
}
<div class="nav flat"><span class="a"><b>Units</b></span><div class="seg" role="group" aria-label="Units">${(
    ['lb', 'kg'] as const
  ).map(
    k =>
      html`<button type="button" class=${u === k ? 'on' : nothing} data-act="obUnit" data-v=${k} aria-pressed=${String(u === k)}>${k}</button>`
  )}</div></div>
<p class="small muted">You can change all of this later in Plan.</p></div>`;
}

/* ---------- the taps ---------- */

/** The first pages' taps; a routine picked, a workout started, the demo and an import are their own modules'. */
export const FIRST_ACTS: Readonly<Record<string, (t: { dataset: DOMStringMap }) => void>> = {
  /** Back into the log kept on this phone at the sign-out. */
  obKept() {
    obOutClear();
    pageTo(0);
    render();
  },
  obDays() {
    openPage({ k: 'days', tab: 'today' });
  },
  obAll() {
    openPage({ k: 'days', tab: 'today', all: true });
  },
  obN(t) {
    const d = PROF_DAYS.find(x => String(x) === t.dataset.n);
    if (!d) return;
    act(
      () => {
        state.settings.profile = { ...prof(), days: d };
      },
      { core: true }
    );
    rerenderKeepScroll();
  },
  obUnit(t) {
    const v = t.dataset.v;
    if (v !== 'lb' && v !== 'kg') return;
    act(
      () => {
        state.settings.unit = v;
      },
      { core: true }
    );
    rerenderKeepScroll();
  },
  /* Build Your Own: three training days with rest days between, as the ready-made 3-day routines are laid out (three
     days and no rest would plan 7 workouts a week), in place of the untouched starter, as a ready-made pick is. */
  obOwn() {
    const r = {
      id: uid(),
      name: 'My routine',
      schedule: 'cycle' as const,
      days: [0, 1, 0, 1, 0, 1, 1].map(x => ({ id: uid(), name: x ? 'Rest' : 'Training Day', rest: !!x, items: [] }))
    };
    act(
      () => {
        state.settings.onboarded = true;
        state.routines = dropStarter(state.routines, state.sessions, starterSigs());
        state.routines.push(r);
        state.activeRoutineId = r.id;
      },
      { core: true }
    );
    ui.bRoutine = r.id;
    ui.bTarget = 0;
    ui.folds['program:library'] = true;
    ui.folds['program:days'] = true;
    ui.todayDay = null;
    showTab('program');
    ui.planView = 'routine';
    pageTo(0);
    render();
    say('nameYourDays');
  },
  /** Clear the demo and set up: the demo goes, and the settings it changed come back. */
  demoStart() {
    act(() => {
      state.sessions = state.sessions.filter(s => !s.demo);
      state.bodyweights = state.bodyweights.filter(b => !b.demo);
      state.measurements = state.measurements.filter(m => !m.demo);
      demoRestore();
    });
    showTab('today');
    ui.folds = {};
    pageTo(0);
    render();
  }
};
