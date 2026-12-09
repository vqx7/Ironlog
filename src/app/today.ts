/* Today: the first pages of a new install (the account, Set
   up), the lines above the start card (demo data, Create account, Get the app,
   the new icon), the start card for the plan's day or a blank session, and
   everything under it (This week, At a glance, the coach, injuries, the
   muscle map, the workout preview, the body), drawn by lit-html, with the actions
   and fields that change what they show, each change to the log through
   `act`. What Today opens or starts elsewhere is reached by the button's
   data-act through events.ts's table: the sheets (Change, Pick for
   me, Short on time, Install, the new icon's steps, a past workout, an
   injury, cardio, a rest week, Limited equipment, the routine picker,
   import), the account's actions, demo data's Load, and every start of a
   session (actsstart.ts; the session screen is workout.ts). */

import { html, nothing } from 'lit-html';
import type { TemplateResult } from 'lit-html';
import { keyed } from 'lit-html/directives/keyed.js';
import type { DirectiveResult } from 'lit-html/directive.js';
import { act } from './act';
import { bodyField, bodyFieldKg, bodyUnitTap } from './bwnudge';
import { APP_NAME } from './config';
import {
  CARRY_ICON,
  DD_ICON,
  DELOAD_ICON,
  INJURY_ICON,
  LOCKUP,
  PAUSE_ICON,
  REST_ICON,
  SUN_ART,
  SWAP_ICON,
  X_ICON
} from './icons';
import { spanDays } from './breaks';
import { DUE_LOOK } from './weeks';
import { MEAS, injLabel } from './library';
import {
  DAYS,
  dayLabel,
  dayParts,
  daySets,
  dayWorkout,
  dropStarter,
  partOf,
  sessDayIdx,
  ssLetters,
  tplCountLine
} from './routines';
import { starterSigs } from './normalize';
import { effLeast, fmtDate, repSpan, todayEye, LIGHT_RIR } from './format';
import { rirScale } from './effort';
import { BW_MAX_KG, BW_MIN_KG, MEAS_MAX_CM, LIMITS } from './records';
import {
  addDays,
  daysBetween,
  numIn,
  r1,
  isDate,
  today,
  uid,
  monthOf,
  WEEK_DAYS,
  SUNDAY,
  dayOfWeek,
  pctOf,
  shareWords
} from './util';
import { IN, FT_IN } from './units';
import {
  activeRoutine,
  appU,
  bodyU,
  breakOn,
  coach,
  cycleState,
  dayMinutes,
  deloadDue,
  deloadToday,
  EX,
  exName,
  fmtBody,
  fmtWApp,
  freeMode,
  fromDApp,
  fromDBody,
  IDX,
  liftsMoving,
  restDay,
  suggest,
  verdict,
  weekStart,
  weekStats,
  weekStreak
} from './live';
import { acct, awayFrom, cloud, state, ui } from './store';
import { keptUntil, parkedHere } from './park';
import {
  ACCT_LATER,
  BWSNOOZE_KEY,
  DELOAD_ASK_KEY,
  ENV,
  ICON_NOTE,
  INSTALL_LATER,
  WKVIEW_KEY,
  OB_ACCT,
  OB_OUT,
  PHOTO_ASKED,
  demoRestore,
  device,
  prefDel,
  prefGet,
  prefSet,
  undoStack
} from './storage';
import { cloudChecked, cloudFirstPull } from './sync';
import { AUTH } from './providers';
import { photoUrl } from './photo';
import { canInstallHere, installKind, isStandalone } from './env';
import { SAFETY_TXT, bwEvery } from './settings';
import { whtrLine } from './stats';
import {
  bwRate,
  bwWeekTxt,
  effTgt,
  heightTxt,
  lenD,
  lenFrom,
  LU,
  measAt,
  noLog,
  nz,
  recent4w,
  bestSetLine,
  rirShow,
  setShort,
  undoLabel,
  weekSlots,
  weekSkipped,
  offeredDay,
  easesBack
} from './display';
import {
  fieldValue,
  helpButton,
  holoLine,
  howText,
  markup,
  minPart,
  section,
  slotted,
  subsection,
  tabFoot,
  tipButton
} from './view';
import type { Field } from './view';
import type { Part } from './view';
import { heroRing, weekBounds, weekCard, weekShown } from './week';
import { mapCard } from './map';
import type { Day, Routine } from './types';

/** The first-run tour's sample numbers, chosen to follow the app's own
    rules: last time, this time and the next sets' loads per unit (65 for 10,
    10 and 10 at the top of 8 to 10 means 70 next; a first set with 4 in
    reserve moves the next ones up), a best estimate going from one number to
    the other, and its chart: the line's heights, where it starts and its
    spacing, and the grid, in the drawing's units; then how long a swipe
    settles before the slide is read, and how long a slide shows. */
const TOUR = {
  loads: { kg: [30, 32.5, 35], lb: [65, 70, 75] },
  e1: { kg: [102, 110], lb: [225, 242] },
  line: [70, 64, 66, 57, 54, 48, 43, 34, 31, 22],
  x0: 8,
  dx: 30,
  grid: [24, 48, 72],
  settleMs: 90,
  advanceMs: 4000
} as const;
/** A height typed as one number up to HEIGHT_READ.feet in lb is feet, and under HEIGHT_READ.metres in kg is metres. */
const HEIGHT_READ = { feet: 8, metres: 3 } as const;
/** Centimetres in a metre. */
const CM_M = 100;
/** The body card lists the newest BODY_SHOWN.weights weigh-ins and BODY_SHOWN.tape tape entries. */
const BODY_SHOWN = { weights: 5, tape: 3 } as const;
/** How long the build-your-own toast stays, in milliseconds: long enough for its two sentences. */
const BUILD_TOAST_MS = 7000;
import { LIGHTER_SET_SHARE, LIGHT_SHARE, RECENT_WEEKS, lighterSets } from './formulas';
import { DEMO_WEEKS } from './importing';
import { closeModal, confirmBox, render, rerenderKeepScroll } from './page';
import { toast } from './toast';
import { updateShowing } from './update';
import { pageTo } from './frame';

declare global {
  interface Window {
    /** A suite's switch that lets the first page's tour move on by itself in a test browser (tests/r33.js). */
    IRONLOG_TOUR_AUTO?: boolean | undefined;
  }
}

/* ---------- the first pages ---------- */

/* First run. A new install opens on its own pages instead of Today:
   first the account (Create account, I have an account, Not now), then an
   optional name and the units above the ways to start. Nothing is required:
   Not now and the start choices skip everything. The account comes first
   because a log kept only on one phone is the biggest risk to it, and signing
   in is also how an existing log arrives on a new phone. Any session, demo
   data or a session in progress ends it, and so does a sign-in that brings a
   log with it. Whether the account page was passed is kept per device.
   Signing out goes back to the first page (V: "sign out should go to
   the main page"), with or without a copy of the log kept on the phone.
   Continue without an account then opens that copy, and signing in brings
   the account's log. Kept per device; a sign-in clears it. The flag is
   cleared by a sign-in the lifter makes here (obOutClear), not by any
   signed-in moment: a confirmation link opened in this browser signs it in
   only until it is told where Ironlog is used. A session in progress always
   shows, signed out or not (signing out mid-session with a copy kept must
   not hide the tabs around it). */
/** Whether the first page is held open on this device after a sign-out. */
export function obGate(): boolean {
  if (!AUTH() || window.claude || acct.user) return false;
  return prefGet(OB_OUT) === '1';
}
/** Lets the first page go after a sign-in made here. */
export function obOutClear(): void {
  prefDel(OB_OUT);
}
/** Whether Today shows the first pages: no session in progress, and held open after a sign-out, or a new install with nothing logged. A visit whose log is in a database that would not open is no new install: its log is there, read at the next start (device.away). */
export function obActive(): boolean {
  return !state.draft && (obGate() || (!state.settings.onboarded && !state.sessions.length && !device.away));
}
function obAcctOffered(): boolean {
  if (!AUTH() || window.claude || acct.user) return false;
  return prefGet(OB_ACCT) !== 'later';
}

/* The first page's tour (V: the tiles read as an About box; make it
   informational and swipeable: logging each session, the plan, progress,
   history, and the picture by muscle). Each slide shows a small piece of
   the screen it describes, with sample numbers in the unit chosen. Which
   slide shows, whether it moves on by itself, and the timers. */
/** The tour's slide, whether the lifter has taken it over, and its timers. */
export const obTour: {
  i: number;
  auto: ReturnType<typeof setInterval> | null;
  user: boolean;
  t: ReturnType<typeof setTimeout> | null;
} = {
  i: 0,
  auto: null,
  user: false,
  t: null
};
function obTourSlides(): (readonly [TemplateResult, string])[] {
  /* Five slides naming what the app does for a lifter (V: say the
     promises plainly, no line under each title): logging, the next weights
     worked out (progressive overload), the next sets adjusting as you lift,
     a plan or freestyle, and progress. Sample numbers in the unit chosen,
     following the app's own rules: 65 for 10, 10 and 10 at the top of 8 to 10
     means 70 next; a first set with 4 in reserve moves the next ones up. */
  const kg = appU() === 'kg';
  const u = appU();
  const w = TOUR.loads[kg ? 'kg' : 'lb'];
  const f = (v: number | undefined): string => fmtWApp(fromDApp(v || 0));
  const log = html`<div class="obv" aria-hidden="true"><div class="row spread"><b>Incline DB Press</b><span class="mu">Last ${f(w[0])} × 10, 10, 10</span></div>
<div class="obv-row"><b class="mu">1</b><span>${f(w[1])}</span><span>10</span><i class="on"></i></div>
<div class="obv-row"><b class="mu">2</b><span>${f(w[1])}</span><span>9</span><i class="on"></i></div>
<div class="obv-row"><b class="mu">3</b><span class="g fill">${f(w[1])}</span><span class="g fill">9</span><i class="on tick"></i></div></div>`;
  const next = html`<div class="obv" aria-hidden="true"><b>Incline DB Press</b>
<div class="obv-next"><span class="mu">Last</span><b>${f(w[0])} ${u}</b><span class="mu">10, 10, 10</span></div>
<div class="obv-next now"><span>Next</span><b>${f(w[1])} ${u}</b><span>8 or more</span></div></div>`;
  const adjust = html`<div class="obv" aria-hidden="true"><b>Incline DB Press</b>
<div class="obv-row"><b class="mu">1</b><span>${f(w[1])}</span><span>13</span><i class="on"></i></div>
<div class="obv-adj">Next sets: ${f(w[2])} ${u}, up</div>
<div class="obv-row"><b class="mu">2</b><span class="g">${f(w[2])}</span><span class="g">10</span><i></i></div></div>`;
  const days: [string, number][] = [
    ['M', 1],
    ['T', 1],
    ['W', 0],
    ['T', 1],
    ['F', 1],
    ['S', 0],
    ['S', 0]
  ];
  const plan = html`<div class="obv" aria-hidden="true"><div class="obv-week">${days.map(([d, t]) => html`<div class=${t ? 't' : nothing}><b></b>${d}</div>`)}</div>
<div class="obv-plan"><div><b>Bench Press</b><span class="mu">3 × 6-10</span></div><div><b>Chest-Supported Row</b><span class="mu">3 × 8-12</span></div><div class="free"><b>Freestyle</b><span class="mu">add as you go</span></div></div></div>`;
  const pts = TOUR.line.map((y, i): [number, number] => [TOUR.x0 + i * TOUR.dx, y]);
  const e1 = TOUR.e1[kg ? 'kg' : 'lb'];
  const end = pts[pts.length - 1] || [0, 0];
  const prog = html`<div class="obv" aria-hidden="true"><b>Bench Press</b> <span class="mu">est. 1RM ${e1[0]} to ${e1[1]} ${u}</span><span class="obv-chip">PR</span>
<svg viewBox="0 0 290 80" class="u-mt6">${TOUR.grid.map(y => html`<line class="gl" x1="0" x2="290" y1=${y} y2=${y}></line>`)}
<polyline class="ln" points=${pts.map(p => p.join(',')).join(' ')}></polyline>${pts.slice(0, -1).map(([x, y]) => html`<circle class="pt" cx=${x} cy=${y} r="3.2"></circle>`)}<circle class="pr" cx=${end[0]} cy=${end[1]} r="5.5"></circle></svg></div>`;
  return [
    [log, 'Log a set in one tap'],
    [next, 'Next weights, worked out'],
    [adjust, 'Adjusts as you lift'],
    [plan, 'Your plan, or freestyle'],
    [prog, 'See every lift progress']
  ];
}
function obTourPart(): TemplateResult {
  const sl = obTourSlides();
  const n = sl.length;
  const i = Math.min(obTour.i, n - 1);
  return html`<section class="ob-tour" aria-roledescription="carousel" aria-label=${`What ${APP_NAME} does`}>
<div class="ob-track" id="obTrack">${sl.map(
    ([v, t], k) =>
      html`<article class=${k === i ? 'ob-slide on' : 'ob-slide'} role="group" aria-roledescription="slide" aria-label=${`${k + 1} of ${n}: ${t}`} data-i=${k}>${v}<h2>${t}</h2></article>`
  )}</div>
<div class="ob-pips" role="group" aria-label="Slides">${sl.map(
    ([, t], k) =>
      html`<button type="button" data-act="obTourPick" data-i=${k} aria-label=${`Show ${t}`} aria-current=${k === i ? 'true' : nothing}></button>`
  )}</div></section>`;
}
/** Stops the tour moving on by itself. */
export function obTourStop(): void {
  if (obTour.auto) clearInterval(obTour.auto);
  obTour.auto = null;
}
function obTourSet(i: number): void {
  const tr = document.getElementById('obTrack');
  if (!tr) return;
  obTour.i = i;
  tr.querySelectorAll<HTMLElement>('.ob-slide').forEach(el => el.classList.toggle('on', +(el.dataset['i'] || 0) === i));
  document.querySelectorAll<HTMLElement>('.ob-pips button').forEach(b => {
    if (+(b.dataset['i'] || 0) === i) b.setAttribute('aria-current', 'true');
    else b.removeAttribute('aria-current');
  });
}
function obTourGo(i: number, smooth: boolean): void {
  const tr = document.getElementById('obTrack');
  if (!tr) return;
  const el = tr.children[i];
  const first = tr.firstElementChild;
  if (!(el instanceof HTMLElement) || !(first instanceof HTMLElement)) return;
  tr.scrollTo({ left: el.offsetLeft - first.offsetLeft, behavior: smooth ? 'smooth' : 'auto' });
  obTourSet(i);
}
/* The track is drawn once and kept between draws (lit-html), so its
   listeners are added once: a fresh page drew a new track on every draw. */
const tourWired = new WeakSet<Element>();
/** Starts the tour after a draw: its slide in place, the swipe followed, and (in a browser, not reduced, not taken over) the slides moving on every 4 seconds. */
export function mountObTour(): void {
  obTourStop();
  const tr = document.getElementById('obTrack');
  if (!tr) return;
  if (obTour.i) obTourGo(obTour.i, false);
  if (!tourWired.has(tr)) {
    tourWired.add(tr);
    tr.addEventListener(
      'scroll',
      () => {
        if (obTour.t) clearTimeout(obTour.t);
        obTour.t = setTimeout(() => {
          const kids: HTMLElement[] = [];
          for (const e of tr.children) if (e instanceof HTMLElement) kids.push(e);
          const x0 = kids[0] ? kids[0].offsetLeft : 0;
          const x = tr.scrollLeft;
          let best = 0;
          kids.forEach((el, k) => {
            const b = kids[best];
            if (b && Math.abs(el.offsetLeft - x0 - x) < Math.abs(b.offsetLeft - x0 - x)) best = k;
          });
          if (best !== obTour.i) obTourSet(best);
        }, TOUR.settleMs);
      },
      { passive: true }
    );
    // Any touch, key or focus inside stops it moving on its own, for good.
    const mine = (): void => {
      obTour.user = true;
      obTourStop();
    };
    const box = tr.parentNode;
    if (box)
      for (const ev of ['pointerdown', 'touchstart', 'keydown', 'focusin', 'wheel'])
        box.addEventListener(ev, mine, { passive: true });
  }
  let reduce = false;
  try {
    reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  } catch (e) {
    // No media queries here: the tour animates.
  }
  // Test browsers run it only when asked, so screenshots and suites stay still.
  if (reduce || obTour.user || (navigator.webdriver && !window.IRONLOG_TOUR_AUTO)) return;
  // Every 4 seconds (V): a slide is a title and a small picture, read in about 2; at 5.5 a pass took 22 seconds.
  obTour.auto = setInterval(() => {
    const t2 = document.getElementById('obTrack');
    if (!t2) {
      obTourStop();
      return;
    }
    if (document.hidden) return;
    // One pass through, then it stays on the last slide (V: less moving while reading the page).
    if (obTour.i >= t2.children.length - 1) {
      obTour.user = true;
      obTourStop();
      return;
    }
    obTourGo(obTour.i + 1, true);
  }, TOUR.advanceMs);
}
function obView(): TemplateResult {
  // Still finding out whether this device is signed in, or pulling its log: show nothing that could flash away. A first pull that failed shows the page, or with no answer it would wait for ever.
  if (!cloudChecked || (AUTH() && !window.claude && !acct.checked) || cloudFirstPull())
    return html`<div class="ob"><div class="ob-splash"><p class="ob-logo">${markup(LOCKUP)}</p></div></div>`;
  const acctStep = !!AUTH() && !window.claude;
  const undo = undoStack.length
    ? html`<button class="linkbtn ob-skip" data-act="undo">${undoLabel()}</button>`
    : nothing;
  /* The first page (V): what the app does, in three lines, before
     anything is asked; then the account, said to be optional and what it is
     for, and Continue without an account as a plain, clearly worded link. A
     page that opened on an account request alone lost a friend at the first
     screen. After Erase everything these pages are all there is, so its Undo
     is here too. The header and its menu are hidden on these
     pages, so the Set up page ends with Help, the menu (Report a problem, the
     Guide), for someone stuck before the app opens. */
  if (obAcctOffered())
    return html`<div class="ob" id="obPage" data-step="acct">
<div class="ob-top"><h1 class="ob-logo">${markup(LOCKUP)}</h1></div>
${obTourPart()}
<div class="ob-card"><h2>Save Your Log</h2>
<p class="ob-why">Backed up, on every device</p>
<button class="btn primary fullw" data-act="acctOpen" data-mode="signup">Create Account</button>
<button class="btn fullw" data-act="acctOpen" data-mode="signin">I Have an Account</button></div>
${ENV === 'preview' ? html`<button class="btn fullw" data-act="previewCopy">Copy My Log In</button>` : nothing}
<button class="linkbtn ob-later" data-act="obAcctLater">Continue Without an Account</button>${undo}</div>`;
  const todayBw = state.bodyweights.find(x => x.date === today());
  return html`<div class="ob welcome" id="obPage" data-step="start">
${acctStep && !acct.user ? html`<button class="linkbtn ob-back" data-act="obAcctBack">‹ Account</button>` : nothing}
<p class="ob-logo sm">${markup(LOCKUP)}</p>
<h2 class="ob-h">Set Up</h2>
<div><p class="small muted u-m0-0-6_fw600">Units</p><div class="ob-units" role="group" aria-label="Units">${(
    [
      ['lb', 'lb and Inches'],
      ['kg', 'kg and cm']
    ] as const
  ).map(
    ([k, l]) =>
      html`<button class=${`chip ${appU() === k ? 'on' : ''}`} data-act="obUnit" data-v=${k} aria-pressed=${String(appU() === k)}>${l}</button>`
  )}</div></div>
<label class="field">Bodyweight <span class="muted">(Optional)</span><input type="text" inputmode="decimal" id="obBw" .value=${fieldValue(todayBw ? fmtBody(todayBw.kg) : '')} enterkeyhint="done"></label>
<h3 class="u-font700n20-display_m6-0-0">How do you want to start?</h3>
<div class="ob-opts">
<button class="ob-opt primary" data-act="obSample"><b>Pick a Ready-Made Routine</b><span>${tplCountLine()}</span></button>
<button class="ob-opt" data-act="obFree"><b>Log a Workout Now</b></button>
<button class="ob-opt" data-act="obOwn"><b>Build My Own Routine</b></button>
<button class="ob-opt" data-act="impOpen"><b>Import My Workouts</b><span>Notes, a spreadsheet, another app, a backup</span></button>${
    ENV === 'preview'
      ? html`<button class="ob-opt" data-act="previewCopy"><b>Copy My Log In</b><span>Try this test version on your own log</span></button>`
      : nothing
  }</div>
<button class="linkbtn ob-skip" data-act="demoLoad">Look Around with Sample Data First</button>${undo}
<p class="small muted u-m10-0-0_tacenter" id="obSafety"><span class="hastip" data-tip=${SAFETY_TXT}>Suggestions are estimates, not advice.</span></p>
<button class="linkbtn ob-skip" data-act="menuOpen">Help</button></div>`;
}

/* ---------- the lines above the start card ---------- */

/* First run with no sessions: three ways in. Shown only after the cloud check,
   so a device about to load your data never flashes it. Demo data loaded
   before choosing how to start: a short note instead of the setup pages, and
   one tap back to them. The setup itself is obView. */
function welcomeCard(): Part {
  if (state.settings.onboarded || !cloudChecked || state.draft || state.sessions.some(s => !s.demo)) return nothing;
  if (state.sessions.some(s => s.demo))
    return html`<div class="card welcome" id="demoNote"><p class="small u-m0-0-8"><b>This is demo data.</b> ${DEMO_WEEKS} weeks of generated sessions to look around; none of it is yours.</p><button class="btn sm primary" data-act="demoStart">Clear Demo and Set Up</button></div>`;
  return nothing;
}
/* Signed out: one slim line on Today, because a log that lives only on the
   phone is the biggest risk to it. In a browser it waits behind Get the app
   (topLine). "Not Now" hides it on this device until an account is
   used. Never shown inside Claude, during a first run (the welcome card
   offers it there), or before the sign-in check. Someone who just chose
   Continue without an account is not asked again on the next screen (not two bars and a toast on the first Today); the line
   comes back once a session is saved. */
function acctBar(): Part {
  if (!AUTH() || window.claude || !acct.checked || acct.user || cloud.on || !state.settings.onboarded) return nothing;
  if (prefGet(ACCT_LATER)) return nothing;
  if (prefGet(OB_ACCT) === 'later' && !state.sessions.some(x => !x.demo)) return nothing;
  return html`<div class="acctbar" id="acctBar"><span class="small"><b>Only on this phone.</b><span class="ab-more"> An account keeps it safe.</span></span><button class="btn sm primary" data-act="acctOpen" data-mode="signup">Create Account</button><button class="ib" aria-label="Not Now" data-act="acctLater">✕</button></div>`;
}
/* The new icon. iPhone keeps a home-screen icon exactly as it was when
   added and never refreshes it, so an app installed before r25 shows the old
   barbell until it is removed and added again, and removing it also removes
   the log kept on the phone. So an existing iPhone install is told once, with
   the safe order of steps; a new install already has the new icon, and
   Android refreshes it by itself. */
function iconNoteDue(): boolean {
  if (prefGet(ICON_NOTE)) return false;
  const ios = /^ios/.test(installKind());
  if (!device.hadLog || !isStandalone() || !ios) {
    // Not due here: noted, so it is never asked again (refused storage asks again next time, which is harmless).
    prefSet(ICON_NOTE, '1');
    return false;
  }
  return true;
}
function iconBar(): Part {
  if (!window.IRONLOG_APP || !iconNoteDue()) return nothing;
  return html`<div class="acctbar" id="iconBar"><span class="small"><b>New app icon.</b><span class="ab-more"> Your home screen keeps the old one until ${APP_NAME} is added again.</span></span><button class="btn sm" data-act="iconHow">How</button><button class="ib" aria-label="Not Now" data-act="iconLater">✕</button></div>`;
}
/* The installable build opened in a browser. Android and desktop Chrome
   offer a real install: the build catches that offer and Install uses it. An
   iPhone has no install button for websites (Apple allows only Share > Add
   to Home Screen), so there Install opens a short picture guide for the
   browser in use (installSheet). Nothing shows once installed, inside
   Claude, or in the plain source file. An iPhone's button says Add to Home
   Screen. */
function installBar(): Part {
  if (!canInstallHere()) return nothing;
  if (prefGet(INSTALL_LATER)) return nothing;
  const ios = /^ios/.test(installKind());
  return html`<div class="acctbar" id="installBar"><span class="small"><b>Get the app.</b>${
    ios ? nothing : html`<span class="ab-more"> Install ${APP_NAME} on your home screen.</span>`
  }</span><button class="btn sm primary" data-act="install">${ios ? 'Add to Home Screen' : 'Install'}</button><button class="ib" aria-label="Not Now" data-act="installLater">✕</button></div>`;
}
/* The profile photo (V 2026-11-07): once a lifter has an account,
   whether new or signed in for months, one slim line asks for a photo for
   the menu button. Add photo picks one there and then; Not now hides the
   line on this phone until it signs out, as does a photo added from the menu
   or one the account already has. It
   waits behind the other lines (topLine), and stays out of the first run and the demo. */
function photoBar(): Part {
  if (!AUTH() || window.claude || !acct.checked || !acct.user || !state.settings.onboarded) return nothing;
  if (prefGet(PHOTO_ASKED) || photoUrl() || state.sessions.some(x => x.demo)) return nothing;
  return html`<div class="acctbar" id="photoBar"><span class="small"><b>Add a profile photo.</b><span class="ab-more"> It shows at the top right on any phone you sign in on.</span></span><label class="btn sm primary">Add Photo<input type="file" accept="image/*" data-photo hidden></label><button class="ib" aria-label="Not Now" data-act="photoLater">✕</button></div>`;
}
/* Today carries one line above its start card, never two, and none while the
   update bar or the demo's note shows: two bars read as two things to do at
   once, and the second is not read. In order:
   - In a browser, Get the app until the tab holds a log of the lifter's own,
     then Create account first: Safari clears a tab's log after a week away,
     and installing does not carry it (an iPhone's home-screen app keeps its
     own storage), while an account does, and the app then signs in to it.
   - The new icon, in an iPhone install from before the icon changed (never in
     a browser): said once and gone with a tap, so the account line, which
     stays, waits for it.
   - Create account: signed out, the log lives on this phone only.
   - A profile photo. */
function topLine(): Part {
  if (updateShowing()) return nothing;
  const own = state.sessions.some(x => !x.demo);
  for (const line of own ? [iconBar, acctBar, installBar, photoBar] : [installBar, iconBar, acctBar, photoBar]) {
    const shown = line();
    if (shown !== nothing) return shown;
  }
  return nothing;
}
/* A field for a new weigh-in or tape measurement, made again when the unit
   changes: these fields keep what is typed through a draw, and a number
   typed in pounds or inches left in place under kilograms or centimetres
   would be saved as that (180 lb as 180 kg). Typed in the unit shown, it goes
   with it. */
const inUnit = (u: string, field: TemplateResult): DirectiveResult => keyed(u, field);
/* Body's weigh-in date (bodyCard) is keyed by the day, for the same reason:
   a date field the lifter or a save has set no longer follows its value
   attribute, so kept from one day into the next it would say yesterday, and a
   morning weigh-in would go over the evening's. Within
   a day it keeps the date chosen through a draw. */

/* A weigh-in due (Settings > Measurements, how often): the last one and Save,
   or Later for two days. Never weighed in: only for someone who logs
   bodyweight lifts, where it changes the numbers (not every 2 days of a
   lifter who skipped the optional weigh-in and does none). */
/** The weigh-in due card, or nothing. */
export function bwDueCard(): Part {
  const n = bwEvery();
  let last: (typeof state.bodyweights)[number] | null = null;
  for (const x of state.bodyweights) if (!last || x.date > last.date) last = x;
  /* Never weighed in, with a bodyweight lift in the routine followed (V: "should be asked or at least warned"): asked from
     the first day, before anything is logged, since those lifts count only the weight added until it is set. A
     freestyler follows no routine, so the one in use (the starter, for one who never picked) asks nothing of him;
     a bodyweight lift he does asks, below. Later still puts it off two days. */
  const planned = !last && !freeMode() && activeRoutine().days.some(d => d.items.some(i => !!EX(i.exId).bw));
  if (!n || (noLog() && !planned)) return nothing;
  const t = today();
  const ago = last ? daysBetween(last.date, t) : null;
  if (last && ago != null && ago < n) return nothing;
  if (
    !last &&
    !planned &&
    !state.sessions.some(
      x =>
        !x.demo &&
        x.ex.some(b => {
          const e = EX(b.exId);
          return e && e.bw;
        })
    )
  )
    return nothing;
  const z = prefGet(BWSNOOZE_KEY);
  if (z && z > t) return nothing;
  return html`<div class="card" id="bwDue"><p class="small u-m0-0-8"><b>${last ? 'Weigh-in due.' : 'Your bodyweight.'}</b> ${
    last
      ? `Last ${fmtBody(last.kg)} ${bodyU()}, ${ago} days ago.`
      : 'Pull-ups, dips, and push-ups count it, plus any weight you add; without it they count only what you add. Optional.'
  } ${tipButton('Bodyweight lifts use your latest weigh-in for weight lifted and estimates. How often to ask is in **Settings** > **Measurements**.', 'About weigh-ins')}</p>
<div class="row"><label class="field u-f1_m0" for="bwDueVal"><span class="vh">Bodyweight (${bodyU()})</span>${bodyField('bwDueVal', { placeholder: last ? fmtBody(last.kg) : `Weight (${bodyU()})`, grey: last ? fmtBody(last.kg) : undefined, label: `Bodyweight (${bodyU()})` })}</label>${bodyUnitTap('bwDueVal')}<button class="btn sm primary" data-act="addBW" data-in="bwDueVal">Save</button><button class="btn sm" data-act="bwLater">Later</button></div></div>`;
}

/* ---------- the start card ---------- */

function changeBtn(di: number, free: boolean, part?: 1 | 2): TemplateResult {
  return html`<button class="btn sm dd" data-act="startAltOpen" data-day=${di} data-free=${free ? '1' : nothing} data-part=${part === 2 ? '2' : nothing}>${markup(SWAP_ICON)}Change${markup(DD_ICON)}</button>`;
}
/* Take a Break: one button for a deload, a rest or an injury, outlined in the break's colour while one is on. */
function breakBtn(): TemplateResult {
  const b = breakOn(today());
  return html`<button class=${'btn sm dd' + (b ? ` on ${b.k === 'rest' ? 'k-rest' : 'k-deload'}` : '')} data-act="brkOpen" data-k=${b ? b.k : nothing}>${markup(PAUSE_ICON)}Take a Break${markup(DD_ICON)}</button>`;
}
/** The card's buttons: Change and Take a Break, then its ? where it has one. */
function cardRow(di: number, free: boolean, part?: 1 | 2, help?: boolean): TemplateResult {
  return html`<div class="row u-mt8">${changeBtn(di, free, part)}${breakBtn()}${help ? html`<span class="u-mlauto">${helpButton('starts')}</span>` : nothing}</div>`;
}
/* A break on today, said where the card's date line was: its kind, with its icon and colour, and the day of it. */
/** The break on today as the card says it (Deload, Day 2/7), or null. */
function breakPill(): TemplateResult | null {
  const b = breakOn(today());
  if (!b) return null;
  const n = spanDays(b);
  const i = spanDays({ from: b.from, to: today() });
  const K =
    b.k === 'rest'
      ? { cls: 'k-rest', icon: REST_ICON, name: 'Rest' }
      : { cls: 'k-deload', icon: DELOAD_ICON, name: 'Deload' };
  return html`<p class=${'kpill ' + K.cls}>${markup(K.icon)}${K.name} · ${n === 1 ? 'Today' : `Day ${i}/${n}`}</p>`;
}
/* One line on the card that asks something (V, 2026-12-07: what matters stands out), in its colour and icon, the first
   that applies: an injury whose week or two is up, a workout carried over from earlier in the week, then the deload ask. */
/** A banner on the card: its kind's class and icon, the words, its buttons, and an X when it can be put off. */
function banner(cls: string, icon: string, title: string, sub: string, go: TemplateResult, x?: string): TemplateResult {
  return html`<div class=${'kban ' + cls}><span class="kic">${markup(icon)}</span><span class="kt"><b>${title}</b>${sub ? html`<span>${sub}</span>` : nothing}</span><span class="kgo">${go}</span>${
    x ? html`<button type="button" class="kx" data-act=${x} aria-label="Not Now">${markup(X_ICON)}</button>` : nothing
  }</div>`;
}
/** The card's banner (above), or nothing. */
function cardBanner(R: Routine, wd: number, offer: { di: number; part: 1 | 2; kind: string } | null): Part {
  const t = today();
  const back = (state.injuries || [])
    .filter(x => x.ask && x.ask <= t)
    .sort((a, b) => ((a.ask || '') < (b.ask || '') ? -1 : 1))[0];
  if (back)
    return banner(
      'k-inj',
      INJURY_ICON,
      injLabel(back.m),
      'Ready to come back?',
      html`<button class="btn sm" data-act="injClear" data-id=${back.id}>Clear It</button>`
    );
  if (offer && offer.kind === 'behind') {
    const own = weekSlots(R).find(x => x.di === wd && !x.doneOn);
    return html`<div class="kban k-volt"><span class="kic">${markup(CARRY_ICON)}</span><span class="kt"><b>Carried over from ${DAYS[offer.di]}</b><span class="kgo u-mt8"><button class="btn sm" data-act="skipIt" data-day=${String(offer.di)} data-part=${offer.part === 2 ? '2' : nothing}>Skip It</button>${
      own
        ? html`<button class="btn sm" data-act="todayOwn" data-day=${String(wd)} data-part=${own.part === 2 ? '2' : nothing}>Do ${own.day.name} Instead</button>`
        : nothing
    }</span></span></div>`;
  }
  const due = deloadDue();
  if (due && !askedOff(due.n))
    return banner(
      'k-deload',
      DELOAD_ICON,
      'Deload due',
      `${due.n >= DUE_LOOK ? `${DUE_LOOK}+` : due.n} straight weeks of training`,
      html`<button class="btn sm" data-act="brkOpen" data-k="deload">Plan</button>`,
      'deloadAskNo'
    );
  return nothing;
}
/** Whether the deload ask was put off on this device during the run of weeks it is about now. */
function askedOff(n: number): boolean {
  const d = prefGet(DELOAD_ASK_KEY);
  return !!d && d >= addDays(weekStart(today()), -WEEK_DAYS * n);
}
/** When a workout was done this week, in a word: today, yesterday, or its weekday. */
function doneWhen(d: string): string {
  const t = today();
  return d === t ? 'today' : d === addDays(t, -1) ? 'yesterday' : DAYS[dayOfWeek(d)] || d;
}
/** The note under an offered workout from another day: still to do, or up next, with today's own a tap away. */
function offerNote(R: Routine, wd: number, o: { di: number; part: 1 | 2; kind: 'behind' | 'today' | 'ahead' }): Part {
  const slots = weekSlots(R);
  const own = slots.filter(x => x.di === wd);
  const ownTodo = own.find(x => !x.doneOn);
  const name = (slots.find(x => x.di === o.di && x.part === o.part) || { day: { name: '' } }).day.name;
  if (o.kind === 'behind')
    return html`${name}, planned ${DAYS[o.di]}, is still to do this week.${
      ownTodo
        ? html` <button class="linkbtn" data-act="todayOwn" data-day=${String(wd)} data-part=${ownTodo.part === 2 ? '2' : nothing}>Do Today's ${ownTodo.day.name} Instead</button>`
        : nothing
    }`;
  const last =
    own
      .filter(x => x.doneOn)
      .map(x => x.doneOn || '')
      .sort()
      .pop() || today();
  // Today's own let go with Skip It has no slot: said as skipped, or as done when it was done today anyway.
  if (!own.length) {
    const doneNow = state.sessions.some(x => x.date === today() && x.routineId === R.id && sessDayIdx(R, x) === wd);
    return `${(R.days[wd] || { name: '' }).name} ${doneNow ? 'done today' : 'skipped'}. Next up: ${name}, planned ${DAYS[o.di]}.`;
  }
  const ownName = (own[0] || { day: { name: '' } }).day.name;
  return `${ownName} done ${doneWhen(last)}. Next up: ${name}, planned ${DAYS[o.di]}.`;
}
/** The note over a day's second workout: its first is done. */
function secondNote(R: Routine, wd: number): string {
  const first = weekSlots(R).find(x => x.di === wd && x.part === 1);
  return first && first.doneOn
    ? `${first.day.name} done ${doneWhen(first.doneOn)}. Next: the day's second workout.`
    : '';
}

/** The help under Today's start: what each way to change the day does, its effort in the lifter's scale. */
const startsHelp = (): TemplateResult =>
  html`<b>Change</b> picks another workout or another way to do this one. <b>Short on Time</b> fits your minutes and keeps the main work at full effort. <b>Pick for Me</b> ranks your days for today and says why. <b>Limited Equipment</b> swaps out what your gym doesn't have. <b>Skip It</b> lets this one go. <b>Take a Break</b> sets a deload (${shareWords(LIGHTER_SET_SHARE)} the sets, about ${pctOf(LIGHT_SHARE)}% of the weight, ${effLeast(rirScale(), LIGHT_RIR)}), rest days, or an injury, from any day, and it ends by itself. None of it counts against your stats.`;

/** The set-aside workout card's line, with the last day it is kept (park.ts). */
function parkLine(): string {
  return `Set aside while you fixed an earlier one.${keptUntil()}`;
}
/** Today, with no session in progress: the first pages of a new install, or the start card and everything under it. */
export function viewToday(): TemplateResult {
  if (obActive()) return obView();
  const R = activeRoutine();
  const wd = dayOfWeek(today());
  const weekly = R.schedule === 'weekly';
  const cs = weekly ? null : cycleState(R);
  if (typeof ui.todayDay === 'number' && ui.todayDay >= R.days.length) ui.todayDay = null;
  const chosen = typeof ui.todayDay === 'number' ? ui.todayDay : null;
  // With none picked, the workout Today offers (offeredDay): on a fixed-weekday routine the week's workout due.
  const off = offeredDay(R);
  const offer = chosen == null ? off.offer : null;
  const di = chosen == null ? off.di : chosen;
  const day0: Day = R.days[di] || { id: '', name: '', rest: true, items: [] };
  const t = today();
  // "Next up" is said once, in Change day below: on the card it made the
  // date line wrap and leave "UP" on a line of its own on a phone.
  // On a scheduled rest day the card shows the next training day, and says so (not "Day 1 of 7" beside "rest today, Day 7").
  /* A day opened from a date past this week (the calendar's days ahead, 329)
     says that date, so a Wednesday weeks ahead does not read as this one. */
  const at = ui.todayAt;
  const ahead =
    chosen != null &&
    at &&
    typeof at === 'object' &&
    'd' in at &&
    'di' in at &&
    at.di === chosen &&
    typeof at.d === 'string' &&
    at.d > addDays(weekStart(t), SUNDAY)
      ? at.d
      : null;
  // Which of the day's workouts: the one offered, the one picked, else the first not done this week; on a
  // date past this week, its first (next Monday does not show this week's second workout, still to do).
  const parts = weekly ? dayParts(day0) : [];
  const part: 1 | 2 = offer
    ? offer.part
    : chosen != null && ui.todayPart && parts.includes(ui.todayPart)
      ? ui.todayPart
      : ahead
        ? (parts[0] ?? 1)
        : (weekSlots(R).find(x => x.di === di && !x.doneOn) || { part: parts[0] ?? 1 }).part;
  const day: Day = parts.length > 1 || part === 2 ? dayWorkout(day0, part) : day0;
  const eyebrow = ahead
    ? weekly
      ? `Viewing ${DAYS[di]}, ${fmtDate(ahead)}`
      : `Viewing ${fmtDate(ahead)} · ${dayLabel(R, di)}`
    : weekly
      ? offer && offer.kind === 'behind'
        ? `Planned ${DAYS[di]}`
        : offer && offer.kind === 'ahead'
          ? `Next up · ${DAYS[di]}`
          : di === wd
            ? 'Today'
            : `Viewing ${DAYS[di]}`
      : `${cs && cs.restToday && chosen == null ? 'Next: ' : ''}${dayLabel(R, di)}`;
  let note: Part = nothing;
  if (offer && offer.kind !== 'today') note = offerNote(R, wd, offer);
  else if (offer && offer.part === 2) note = secondNote(R, wd);
  else if (cs && chosen == null) {
    if (cs.lastDate === t) note = `${dayLabel(R, cs.last)} ${cs.skipped ? 'skipped' : 'done'} today.`;
    else if (cs.restToday)
      note = html`<strong>Scheduled rest today</strong> (${dayLabel(R, cs.restIdx)} of your cycle). ${(R.days[cs.next] || { name: '' }).name} is ready any time.`;
  } else if (
    weekly &&
    chosen == null &&
    state.sessions.some(x => x.date === t && x.routineId === R.id && sessDayIdx(R, x) === wd && partOf(x) === part)
  )
    /* A weekly routine offers today's day again once it is done (the day is
       the weekday), so it says so, as a cycle's card does. */
    note = `${day.name || dayLabel(R, wd)} done today.`;
  // Today's workout skipped with nothing after it this week: the card keeps it, said as skipped.
  else if (weekly && chosen == null && !offer && weekSkipped(R).has(`${wd}:${part}`)) note = `${day.name} skipped.`;
  const playable = !day.rest && day.items.length > 0;
  const deload = deloadToday();
  // A break on today (Take a Break): its pill in the date line's place; a rest day's start is Train Anyway, not the big orange one.
  const pill = breakPill();
  const restNow = restDay(t);
  /* Freestyle by default (V): for a lifter who never follows a plan,
     Today opens on a blank session (Settings > Rest timer and logging). The
     plan's day stays one tap away, and Change day shows it as before. */
  const free = state.settings.todayStart === 'free' && chosen == null;
  // Freestyle follows no routine, so nothing of the routine's is carried over on its card.
  const banner0 = cardBanner(R, wd, free ? null : offer);
  const welcome = welcomeCard();
  const above = welcome === nothing ? topLine() : welcome;
  // Stepped away from a workout with Save for later: its card takes the start card's place, so Today offers no second start.
  const open = state.draft && awayFrom() ? state.draft : null;
  if (open)
    return html`${above}${resumeCard(open)}${bwDueCard()}${todayRest({ playable: false, di, day, deload, cs })}`;
  /* A workout set aside for an edit that has not come back by itself (the app
     closed halfway, or the account was away when the edit ended) is offered in
     the start card's place until it does. */
  if (!state.draft && parkedHere())
    return html`${above}<section class="hero" id="parkedCard">${sunArt()}<div class="hero-top"><div class="hero-t"><p class="eyebrow">Workout Set Aside</p><h2>Your Workout in Progress</h2>
<p class="muted small u-m0">${parkLine()}</p></div></div>
<button class="btn primary fullw big" data-act="parkBack">Bring It Back</button></section>${bwDueCard()}${todayRest({ playable: false, di, day, deload, cs })}`;
  if (free) {
    const w = noLog()
      ? 'Add exercises as you go.'
      : ((): string => {
          const s = weekStats();
          return s.doneDays
            ? `${s.doneDays} session${s.doneDays === 1 ? '' : 's'}, ${r1(s.got)} hard sets this week`
            : 'Nothing yet this week.';
        })();
    return html`${above}<section class=${'hero' + (restNow ? ' resting' : '')} data-day="free">${sunArt()}<div class="hero-top"><div class="hero-t">${pill || html`<p class="eyebrow">${todayEye()} · Freestyle</p>`}<h2>Blank Session</h2>
<p class="muted small u-m0">${w}</p></div></div>
${banner0}<button class=${'btn fullw big' + (restNow ? '' : ' primary')} data-act="startFree">${restNow ? 'Train Anyway' : 'Start Session'}</button>
${cardRow(di, true)}</section>${bwDueCard()}${todayRest({ playable: false, di, day, deload, cs })}`;
  }
  // The day as Start will begin it: a deload day's lifts, and any lift easing back after an injury, at their lighter sets.
  const started = asStarted(day, deload);
  const sets = `${daySets(started)} sets`;
  /* One way to start (V): Start, with two buttons under it so the card is not five buttons and a list deep. Change
     is another way to train today: short on time, limited equipment, Pick for me, a blank session, skipping the
     workout, cardio, another day of the plan. Take a Break is training less or not at all: a deload (a day of one is
     the old Lighter day: every exercise, fewer sets, lighter loads), rest days, an injury. Short on time answers a
     clock that allows less (full effort on what matters most, the rest trimmed to your minutes); a deload answers a
     body that needs less. A break on today takes the date line's place. */
  return html`${above}<section class=${'hero' + (restNow ? ' resting' : '')} data-day=${di}>${sunArt()}<div class="hero-top"><div class="hero-t">${
    pill || html`<p class="eyebrow">${todayEye()} · ${eyebrow}</p>`
  }<h2>${day.name}</h2>
<p class="muted small u-m0" data-tip=${'Routine: ' + R.name}>${
    playable
      ? html`${day.items.length} exercises · ${sets} · ${minPart(dayMinutes(started, false))}`
      : day.rest
        ? 'Rest Day'
        : 'No exercises planned'
  }</p></div>${heroRing(weekStats())}</div>
${banner0 !== nothing ? banner0 : note !== nothing ? html`<p class="hero-note small">${note}</p>` : nothing}${
    playable
      ? html`<button class=${'btn fullw big' + (restNow ? '' : ' primary')} data-act="startSession" data-day=${di} data-part=${part === 2 ? '2' : nothing}>${restNow ? 'Train Anyway' : deload ? 'Start Deload Session' : 'Start Session'}</button>`
      : html`<p class="small u-m10-0-0">${day.rest ? 'Rest day.' : 'Nothing planned for this day.'}</p>`
  }${cardRow(di, false, part, true)}
${howText('starts', startsHelp())}</section>${bwDueCard()}${todayRest({ playable, di, day, deload, cs })}`;
}

/** Sunset Coast's art at the foot of the start card, when that style is on; nothing in Standard. */
const sunArt = (): Part => (state.settings.style === 'sunset' ? markup(SUN_ART) : nothing);

/** The card for a workout in progress the lifter stepped away from: what it is, the sets done, and Resume. */
function resumeCard(d: NonNullable<typeof state.draft>): TemplateResult {
  const done = d.ex.reduce((a, b) => a + b.sets.filter(s => s.done && !s.warm).length, 0);
  const kind = d.editingId ? 'Editing a Saved Session' : d.past ? 'Past Workout' : 'Workout in Progress';
  return html`<section class="hero" id="resumeCard">${sunArt()}<div class="hero-top"><div class="hero-t"><p class="eyebrow">${kind}</p><h2>${d.dayName}</h2>
<p class="muted small u-m0">${done} ${done === 1 ? 'set' : 'sets'} done · saved as you go</p></div></div>
<button class="btn primary fullw big" data-act="wkResume">Resume</button></section>`;
}

/* ---------- under the start card ---------- */

/* Counted PRs only: the latest of the last 4 weeks, and the streak. */
function homeTiles(): TemplateResult {
  const sk = weekStreak();
  const pr = recent4w().prs;
  const last = pr[0];
  const ago = last ? daysBetween(last.date, today()) : null;
  return html`<div class="tiles">
<button class="tile" data-act="goDash" data-sec="consistency" aria-label=${`${noLog() ? 'No streak yet' : sk.weeks + ' week streak'}. Open consistency`}><div class="tv">${nz(sk.weeks)}</div><div class="tl">week streak</div><div class="ts">${
    freeMode() ? 'Weeks trained in a row' : sk.done ? 'This week done' : `Weeks with ${sk.need}+ sessions`
  }${sk.best > sk.weeks ? ` · best ${sk.best}` : ''}</div></button>
<button class="tile" data-act="goDash" data-sec="bests" aria-label=${`${noLog() ? 'No PRs yet' : `${pr.length} PRs in the last ${RECENT_WEEKS} weeks`}. Open all-time bests`}><div class="tv">${nz(pr.length)}</div><div class="tl">PRs, last ${RECENT_WEEKS} weeks</div><div class="ts">${
    last
      ? `Latest: ${exName(last.exId)}, ${ago === 0 ? 'today' : ago === 1 ? 'yesterday' : ago + ' days ago'}`
      : 'None yet'
  }</div></button>
</div>`;
}
/* The coach's one action: Take a Break on a deload, or the section of Stats it is about.
   (The coach names no lighter day of its own: CoachLine has no such action.) */
function coachButton(c: ReturnType<typeof coach>): Part {
  if (!c.act) return nothing;
  if (c.act.deload)
    return html`<button class="btn sm u-mt8" data-act="brkOpen" data-k="deload">${c.act.label}</button>`;
  return html`<button class="btn sm u-mt8" data-act="goDash" data-sec=${c.act.sec ?? nothing} data-m=${c.act.m || nothing} data-ex=${c.act.ex || nothing}>${c.act.label}</button>`;
}
/* Injuries: one line per flagged muscle or joint. Exercises that load it are
   marked in every session, their progression target is paused, and the
   muscle is left out of "below target" reads until the flag is cleared. */
function injuryCard(): TemplateResult | null {
  const inj = state.injuries || [];
  if (!inj.length) return null;
  return section({
    sk: 'today:injuries',
    key: 'injuries',
    title: 'Injuries',
    sub: html`<span class="pill red">${inj.length} area${inj.length === 1 ? '' : 's'}</span>`,
    body: html`<ul class="inj-list u-lsnone_m0_p0">${inj.map(
      x =>
        // An injury with no date (a damaged save's: normalize.ts cleanInjuries) says no "since".
        html`<li><span><b>${injLabel(x.m)}</b> <span class="muted small">${[x.date ? 'since ' + fmtDate(x.date) : '', x.note].filter(Boolean).join(' · ')}</span></span><button class="btn sm" data-act="injClear" data-id=${x.id}>Cleared</button></li>`
    )}</ul>
<p class="small muted hastip u-m8-0-0" data-tip="Exercises that load these are marked in each session, their targets are paused, and the muscle is left out of below-target advice. Tap Cleared when it has settled.">What a Flag Does</p>`
  });
}
/* Quick answers before a session starts: is this lift moving, and what to
   do. A PR as Recent PRs counts it. */
function liftTags(exId: string): Part {
  const I = IDX();
  const st = I.exStats[exId];
  if (!st) return nothing;
  const t: TemplateResult[] = [];
  if (st.last && st.fresh && I.prs.some(p => p.big && p.sid === st.last.sid && p.exId === exId))
    t.push(html`<span class="tag gold">PR Last Time</span>`);
  if (st.easier) t.push(html`<span class="tag blue">Load Due</span>`);
  if (st.stalled) t.push(html`<span class="tag yellow">Stalled</span>`);
  if (st.capped) t.push(html`<span class="tag blue">At Max Load</span>`);
  return t.length ? html`<span class="chips">${t}</span>` : nothing;
}
/* The day's workout before it starts. The target alone; the full reasoning
   is a hold or hover away. A lift with no history says so once for the whole
   day, not on every row. Its trend lives on Stats (V: guidance before a
   session, not history). Only a stall is worth a word in the title; a PR
   last time or a load due is good news (not "5 flagged" for five green PR
   tags). */
/** A day's lifts as Start begins them today: on a deload day, and for a lift easing back (easesBack), at its lighter sets. */
function asStarted(day: Day, deload: boolean): Day {
  return {
    ...day,
    items: day.items.map(it =>
      deload || easesBack(it.exId, { before: today() }) ? { ...it, sets: lighterSets(+it.sets) } : it
    )
  };
}

function previewCard(day: Day, deload: boolean): TemplateResult {
  const I = IDX();
  const flagged = day.items.filter(it => {
    const st = I.exStats[it.exId];
    return st && st.stalled;
  }).length;
  const letters = ssLetters(day.items);
  let fresh = 0;
  const rows = asStarted(day, deload).items.map((it, k) => {
    const ex = EX(it.exId);
    // Asked for today, the day Start would log it on, so a lift already done today shows what the session will.
    const ease = easesBack(it.exId, { deload, before: today() });
    const sg = suggest(it.exId, it, { deload, before: today(), ...(ease ? { light: true, ease: true } : {}) });
    // A lift back after a long break starts as a first session does, but it is not new: its line says the time away.
    const none = !sg.last && !sg.inj && !sg.target && !sg.away;
    if (none) fresh++;
    const text = String(sg.text || '');
    const short = none
      ? ''
      : sg.target
        ? `Today: ${sg.target}`
        : sg.inj
          ? 'Injury flagged: start light, stop on pain.'
          : sg.last && text.startsWith(sg.last)
            ? text.slice(sg.last.length).trim()
            : text;
    return html`<div class="pvi" style=${k ? 'border-top:1px solid var(--line-soft);padding-top:10px;margin-top:10px' : nothing}><div class="row spread"><span><b>${ex.name}</b> <span class="muted small">${it.sets} × ${repSpan(it.repMin, it.repMax, '-')}${ex.timed ? 's' : ''}${ex.perSide ? ' per side' : ''}${
      rirShow(ex) ? `, ${effTgt(it.rir)}` : ''
    }</span>${it.ss ? html` <span class="tag blue">Superset ${letters[it.ss]}</span>` : nothing}${sg.inj ? html` <span class="tag red">Injury: ${injLabel(sg.inj)}</span>` : nothing}</span>${liftTags(
      it.exId
    )}</div>${short ? html`<p class="small muted hastip u-mb0" data-tip=${text}>${short}</p>` : nothing}${(b =>
      b ? html`<p class="small muted u-mb0 pvbest">${b}</p>` : nothing)(bestSetLine(it.exId))}</div>`;
  });
  const first = fresh
    ? html`<p class="small muted u-m0-0n10">${fresh === day.items.length ? 'First time' : `${fresh} new`}: start lighter than you think and stop while the reps still move well. Warm up on the first big lift. ${tipButton(
        'No history yet, so there is no target. Pick a load you think you could lift for the top of the rep range with a rep or two to spare, erring light, and stop when the reps start to slow. On a barbell or other big lift, do 1 or 2 lighter sets of 5 first. From the next session the app works the load out, catching up quickly over the first few.',
        'About first sessions'
      )}</p>`
    : nothing;
  return section({
    sk: 'today:session',
    key: 'session',
    title: 'Workout Preview',
    sub: flagged ? html`<span class="pill yellow">${flagged} stalled</span>` : `${day.items.length} exercises`,
    body: html`${first}${rows}`
  });
}
/* Height parses 5'10, 5 10, 70 (inches) or 5.9 (feet) in lb mode, and cm or
   metres in kg mode. Stored in cm. */
/** A height as typed, in cm (within LIMITS.heightCm), or null when it reads as none. */
export function parseHeight(v: string): number | null {
  const t = String(v || '')
    .trim()
    .toLowerCase()
    .replace(/["”]|in(ches)?|cm/g, '')
    .trim();
  if (!t) return null;
  let cm: number | null = null;
  if (appU() === 'lb') {
    const m = t.match(/^(\d+(?:\.\d+)?)\s*(?:'|’|ft|feet|\s)\s*(\d+(?:\.\d+)?)?$/);
    if (m) cm = (+(m[1] || 0) * FT_IN + (m[2] ? +m[2] : 0)) * IN;
    else {
      const n = numIn(t);
      if (n != null) cm = (n <= HEIGHT_READ.feet ? n * FT_IN : n) * IN;
    }
  } else {
    const n = numIn(t);
    if (n != null) cm = n < HEIGHT_READ.metres ? n * CM_M : n;
  }
  return cm != null && cm >= LIMITS.heightCm[0] && cm <= LIMITS.heightCm[1] ? r1(cm) : null;
}
function heightField(): TemplateResult {
  return html`<label class="field"><span class="hastip" data-tip="Set once. With a waist measurement it gives waist to height.">Height</span><input type="text" data-bind="height" .value=${fieldValue(
    heightTxt(state.settings.heightCm)
  )} placeholder=${appU() === 'lb' ? "e.g. 5'10" : 'e.g. 178'} autocomplete="off"></label>`;
}
/* The body on Today: the latest weigh-in and the weekly change, a weigh-in
   to log for a date, the last five, and the tape measurements. "−0 vs
   previous" read as a loss; a change that rounds to nothing says so. */
function bodyCard(): TemplateResult {
  const bws = [...state.bodyweights].sort((a, b) => (a.date < b.date ? 1 : -1));
  const ms = [...state.measurements].sort((a, b) => (a.date < b.date ? 1 : -1)).slice(0, BODY_SHOWN.tape);
  const last = bws[0];
  const prev = bws[1];
  const r = bwRate();
  const t = today();
  const loggedToday = !!last && last.date === t;
  const sub = last ? `${fmtBody(last.kg)} ${bodyU()}${r ? ` · ${bwWeekTxt(r)}` : ''}` : 'Not logged yet';
  const chg = last && prev ? last.kg - prev.kg : null;
  const chgTxt =
    chg == null
      ? ''
      : +fmtBody(Math.abs(chg)) === 0
        ? ', same as previous'
        : `, ${chg > 0 ? '+' : '−'}${fmtBody(Math.abs(chg))} vs previous`;
  const m0 = ms[0];
  return section({
    sk: 'today:body',
    key: 'body',
    title: 'Body',
    sub,
    body: html`${
      last
        ? html`<div class="body-sum"><div><div class="v">${fmtBody(last.kg)}<span class="small"> ${bodyU()}</span></div><div class="l">Latest, ${fmtDate(last.date)}${chgTxt}</div></div>${
            r
              ? html`<div><div class="v">${bwWeekTxt(r).replace(' a week', '')}</div><div class="l">weekly change, from 7-day averages</div></div>`
              : nothing
          }</div>`
        : nothing
    }
<div class="bw-entry"><label class="field">Date${keyed(t, html`<input type="date" id="bwDate" value=${t} max=${t}>`)}</label><div class="bw-w"><label class="field u-f1_m0" for="bwVal"><span>Weight<span class="vh"> (${bodyU()})</span></span>${bodyField('bwVal', { placeholder: last ? fmtBody(last.kg) : '' })}</label>${bodyUnitTap('bwVal')}</div><button class="btn primary" data-act="addBW" data-tip="Also used for pull-ups, dips, and other bodyweight lifts">${loggedToday ? 'Update' : 'Log'}</button></div>
${
  bws.length
    ? html`<ul class="bw-list" aria-label="Recent bodyweights">${bws
        .slice(0, BODY_SHOWN.weights)
        .map(
          b =>
            html`<li><span class="d">${fmtDate(b.date)}</span><span class="num">${fmtBody(b.kg)} ${bodyU()}</span><button class="ib sm" data-act="delBW" data-id=${b.id} aria-label=${`Delete ${fmtDate(b.date)} entry`}>✕</button></li>`
        )}</ul>${bws.length > BODY_SHOWN.weights ? html`<p class="small muted u-m4-0-0">${bws.length - BODY_SHOWN.weights} older on Stats.</p>` : nothing}`
    : nothing
}
${subsection(
  'today:tape',
  `Tape measurements (${LU()})`,
  html`<div class="grid2 u-aiend">${heightField()}<span></span></div>
<div class="grid3 u-mt10">${MEAS.map(([k, l]) => html`<label class="field">${l}${inUnit(LU(), html`<input type="text" inputmode="decimal" id=${'ms_' + k}>`)}</label>`)}</div>
${whtrLine(true)}
<button class="btn u-mt8" data-act="addMeas">Save Measurements for ${fmtDate(t)}</button>
${
  ms.length
    ? html`<div class="scroll-x u-mt10"><table class="t"><tr><th>Date</th>${MEAS.map(m => html`<th class="r">${m[1]}</th>`)}<th class="stick-r"><span class="vh">Delete</span></th></tr>${ms.map(
        m =>
          html`<tr><td>${fmtDate(m.date)}</td>${MEAS.map(([k]) => html`<td class="r">${lenD(measAt(m, k))}</td>`)}<td class="stick-r"><button class="ib sm" data-act="delMeas" data-id=${m.id} aria-label=${`Delete ${fmtDate(m.date)} measurements`}>✕</button></td></tr>`
      )}</table></div>`
    : nothing
}`,
  m0 ? `last ${fmtDate(m0.date)}` : ''
)}`
  });
}
/* Whether a hidden section of Today has something to show, for the line at
   its foot: the workout preview with a plan's day on the card, Injuries
   with one flagged. */
const TODAY_OFFER: Readonly<Record<string, () => boolean>> = {
  // The day the card shows: the one picked, else the one Today offers (offeredDay).
  'today:session': () => {
    const R = activeRoutine();
    const di = typeof ui.todayDay === 'number' && ui.todayDay < R.days.length ? ui.todayDay : offeredDay(R).di;
    const d = R.days[di];
    return !!d && !d.rest && d.items.length > 0;
  },
  'today:injuries': () => (state.injuries || []).length > 0,
  'today:moving': () => liftsMoving().length > 0
};
/** The coach's tone in words, beside its title when the week has no verdict word: a quiet week, or no lift read yet. */
const TONE_WORDS: Readonly<Record<string, string>> = {
  red: 'Act now',
  yellow: 'One change',
  green: 'On track',
  blue: 'Note'
};
/* Lifts moving: the lifts Stats and the coach call clearly
   rising, each a row that opens it on Stats > Lifts, with its line (what
   Stats > Lifts charts for it, the lighter sessions left out, liftsMovingIn)
   and its latest heaviest set. Three at most, the count in the subtitle; none
   rising, no section (its chip at the tab's foot waits until one is). */
const MOVING_ROWS = 3;
/** The line's box, in px: wide enough to read a direction, short enough to sit in a row. */
const SPARK = { w: 80, h: 24, pad: 2 } as const;
function movingCard(): TemplateResult | null {
  const all = liftsMoving();
  if (!all.length) return null;
  const one = all.every(x => x.wk === all[0].wk);
  const spark = (v: readonly number[], k: number): TemplateResult => {
    const lo = Math.min(...v),
      hi = Math.max(...v);
    const pts = v
      .map((y, i) => {
        const x = v.length > 1 ? (i / (v.length - 1)) * SPARK.w : SPARK.w / 2;
        const yy =
          SPARK.h -
          SPARK.pad -
          (hi > lo ? ((y - lo) / (hi - lo)) * (SPARK.h - 2 * SPARK.pad) : (SPARK.h - 2 * SPARK.pad) / 2);
        return `${r1(x)},${r1(yy)}`;
      })
      .join(' ');
    return html`<svg class="mvline" width=${SPARK.w} height=${SPARK.h} viewBox=${`0 0 ${SPARK.w} ${SPARK.h}`} aria-hidden="true">${holoLine(`mvg${k}`, SPARK.w)}<polyline points=${pts} stroke=${`url(#mvg${k})`}></polyline></svg>`;
  };
  const rows = all.slice(0, MOVING_ROWS).map((m, k) => {
    const ex = EX(m.id);
    const set = m.top && ex ? setShort(ex, m.top) : '';
    return html`<button type="button" class="mvrow" data-act="goDash" data-sec="exercise" data-ex=${m.id} aria-label=${`${exName(m.id)}, rising${set ? `, last best set ${set}` : ''}. Open on Stats`}><span class="mvname">${exName(m.id)}</span>${m.line.length > 1 ? spark(m.line, k) : nothing}<span class="mvset">${set}</span></button>`;
  });
  return section({
    sk: 'today:moving',
    key: 'moving',
    title: 'Lifts Moving',
    sub: `${all.length} rising${one ? ` · ${all[0].wk} wks` : ''}`,
    help: 'moving',
    helpBody: `The lifts **Stats** and the coach say are clearly rising, strongest first. Each line is the lift's trend over ${one ? `the ${all[0].wk} weeks` : 'the weeks'} it covers, leaving out lighter and deload sessions, and the set beside it is the heaviest of its latest session. Tap a lift to open it in **Stats**.`,
    body: html`<div class="mvcard">${rows}</div>`
  });
}

/* Everything on Today below the Start card, the same for both kinds of card;
   the Workout preview only with a plan's day on the card. Each section moves
   by its ⠿ handle into any order; a new install starts in DEFAULT_ORDER. */
function todayRest(o: {
  playable: boolean;
  di: number;
  day: Day;
  deload: boolean;
  cs: ReturnType<typeof cycleState> | null;
}): Part {
  /* Nothing logged yet: say where lifts done before this app go, since that
     is how a new lifter's bests and targets start from what they can already
     do (V). History's empty state says the same. Led by the action (V,
     2026-11-08: "Lifted before this app?" read badly). */
  const pre =
    noLog() && !state.draft
      ? html`<p class="small muted u-m0-0n10" id="preApp"><button class="linkbtn" data-act="pastOpen">Log a Past Workout</button> so your targets start from your bests.</p>`
      : nothing;
  // A section's subtitle states a number, not what the section is about.
  const tiles = section({
    sk: 'today:tiles',
    key: 'tiles',
    title: 'At a Glance',
    sub: noLog() ? 'Nothing logged yet' : `${weekStreak().weeks}-week streak`,
    body: homeTiles()
  });
  const c = coach();
  // The week's word heads the coach's change, as Stats' opening line says them (verdictIn).
  const v = verdict();
  const coachSec = section({
    sk: 'today:coach',
    key: 'coach',
    title: 'Coach',
    sub: v.word
      ? html`<span class=${`pill ${v.tone}`}>${v.word}</span>`
      : html`<span class=${`pill ${c.tone}`}>${TONE_WORDS[c.tone] || 'Note'}</span>`,
    body: html`<p class="u-m0">${c.text}${c.why ? html` ${tipButton(c.why, 'Why')}` : nothing}</p>${coachButton(c)}`
  });
  const inj = injuryCard();
  const mv = movingCard();
  const parts: (readonly [string | null, Part])[] = [
    [null, pre],
    ...(mv ? [['moving', mv] as const] : []),
    ['week', weekCard()],
    ['tiles', tiles],
    ['coach', coachSec],
    ...(inj ? [['injuries', inj] as const] : []),
    ['map', mapCard()],
    ...(o.playable ? [['session', previewCard(o.day, o.deload)] as const] : []),
    ['body', bodyCard()],
    [null, tabFoot('today', TODAY_OFFER)]
  ];
  return slotted('today', parts);
}

/* ---------- Today's taps and fields ---------- */

type Tap = { dataset: DOMStringMap };
/** The field a tap's data-in names, or the one given. */
function field(id: string): HTMLInputElement | null {
  const el = document.getElementById(id);
  return el instanceof HTMLInputElement ? el : null;
}
/** Today's taps that change the log, each through `act`, and those that change only what Today shows or what this device remembers. */
export const TODAY_ACTS: Readonly<Record<string, (t: Tap) => void>> = {
  /* Every tile, summary row and map detail lands on its section, opened even if it was folded. */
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
  /* The scale's unit switched from a weigh-in field (390's Release B): kept for weigh-ins, said with Undo, and a number
     typed in the field converted, never read again in the other unit (180 typed in lb shows as 81.6 kg). Set to the
     app's unit, weigh-ins follow the app's again, so the setting is taken out. */
  bodyUnit(t) {
    const id = (t && t.dataset && t.dataset['in']) || '';
    const inp = field(id);
    // Kept exactly (bodyField), so a tap back or Undo shows the number as it was typed.
    const kg = bodyFieldKg(id, inp ? inp.value : '');
    ui.bwKept = kg != null && kg > 0 ? { id, kg } : undefined;
    const to: 'kg' | 'lb' = bodyU() === 'kg' ? 'lb' : 'kg';
    act(
      () => {
        if (to === appU()) delete state.settings.bwUnit;
        else state.settings.bwUnit = to;
      },
      { core: true, undo: true }
    );
    rerenderKeepScroll();
    toast(`Bodyweight in ${to}`, true);
  },
  /* A weigh-in for the date given (Today's Body), or for today (the weigh-in
     due card, data-in). A grey number in the field is what Save takes, as
     everywhere in the app (not the last weight shown and then refused). One weigh-in a date: a second replaces it. */
  addBW(t) {
    const own = t && t.dataset && t.dataset['in'];
    const inp = field(own || 'bwVal');
    const text = inp ? inp.value || inp.dataset['grey'] || '' : '';
    const v = numIn(text);
    const de = own ? null : field('bwDate');
    // The sheet opened from a session names the session's day; else the date field, else today.
    const at = t && t.dataset && t.dataset['date'];
    const date = (at && isDate(at) && at <= today() ? at : null) || (de && de.value) || today();
    if (v == null || v <= 0) {
      toast('Enter a bodyweight');
      return;
    }
    const kg = bodyFieldKg((inp && inp.id) || '', text);
    if (kg == null || kg < BW_MIN_KG || kg > BW_MAX_KG) {
      toast(`Bodyweight must be between ${fmtBody(BW_MIN_KG)} and ${fmtBody(BW_MAX_KG)} ${bodyU()}`);
      return;
    }
    ui.bwKept = undefined;
    act(() => {
      state.bodyweights = state.bodyweights.filter(b => b.date !== date);
      state.bodyweights.push({ id: uid(), date, kg, demo: false });
    });
    // The fields are kept between draws now (lit-html): the weigh-in logged leaves them as a fresh card shows them.
    if (inp) inp.value = '';
    if (de) de.value = today();
    // Saved from the bodyweight sheet: the sheet has done its job.
    if (ui.modal && ui.modal.kind === 'bw') closeModal();
    rerenderKeepScroll();
    toast('Bodyweight logged');
  },
  bwLater() {
    prefSet(BWSNOOZE_KEY, addDays(today(), 2));
    rerenderKeepScroll();
  },
  delBW(t) {
    const id = t.dataset['id'];
    const x = state.bodyweights.find(b => b.id === id);
    if (!x) return;
    confirmBox(
      'Delete weigh-in?',
      `${fmtDate(x.date)}: ${fmtBody(x.kg)} ${bodyU()}. **Undo** is offered right after.`,
      'Delete',
      () => {
        act(
          () => {
            state.bodyweights = state.bodyweights.filter(b => b.id !== id);
          },
          { undo: true }
        );
        rerenderKeepScroll();
        toast('Entry deleted', true);
      },
      true
    );
  },
  /* A second save the same day adds to it, keeping what it does not retype,
     with Undo, never replacing the day's entry. */
  addMeas() {
    const m: Record<string, number> = {};
    let any = false;
    for (const [k, lab] of MEAS) {
      const inp = field('ms_' + k);
      const v = numIn(inp ? inp.value : '');
      if (v != null && v > 0) {
        const cm = lenFrom(v);
        if (!(cm <= MEAS_MAX_CM)) {
          toast(`${lab} looks too large. Check the number.`);
          return;
        }
        m[k] = cm;
        any = true;
      }
    }
    if (!any) {
      toast('Enter at least one measurement');
      return;
    }
    const date = today();
    act(
      () => {
        const was = state.measurements.find(x => x.date === date);
        if (was) Object.assign(was, m);
        else state.measurements.push({ id: uid(), date, demo: false, ...m });
      },
      { undo: true }
    );
    for (const [k] of MEAS) {
      const inp = field('ms_' + k);
      if (inp) inp.value = '';
    }
    rerenderKeepScroll();
    toast('Measurements saved', true);
  },
  delMeas(t) {
    const id = t.dataset['id'];
    const x = state.measurements.find(m => m.id === id);
    if (!x) return;
    confirmBox(
      'Delete measurements?',
      `The tape entry from ${fmtDate(x.date)}. **Undo** is offered right after.`,
      'Delete',
      () => {
        act(
          () => {
            state.measurements = state.measurements.filter(m => m.id !== id);
          },
          { undo: true }
        );
        rerenderKeepScroll();
        toast('Entry deleted', true);
      },
      true
    );
  },
  /* Each says what it hid and where that stays, from where the lifter is: the menu at the top right (V, 2026-11-12: "Hidden. Settings > Your data has
     it." read as the log and named nothing). */
  acctLater() {
    prefSet(ACCT_LATER, '1');
    rerenderKeepScroll();
    toast('Hidden. **Sign In** and **Create Account** stay in the menu at the top right.');
  },
  installLater() {
    prefSet(INSTALL_LATER, '1');
    rerenderKeepScroll();
    toast(
      `Hidden. **${/^ios/.test(installKind()) ? 'Add to Home Screen' : 'Install'}** stays in the menu, under **Your Data and Backups**.`
    );
  },
  iconLater() {
    prefSet(ICON_NOTE, '1');
    if (ui.modal && ui.modal.kind === 'icon') closeModal();
    rerenderKeepScroll();
  },
  obAcctLater() {
    prefSet(OB_ACCT, 'later');
    obOutClear();
    pageTo(0);
    render();
  },
  obAcctBack() {
    prefDel(OB_ACCT);
    pageTo(0);
    render();
  },
  obTourPick(t) {
    obTour.user = true;
    obTourStop();
    obTourGo(+(t.dataset['i'] || 0), true);
  },
  obUnit(t) {
    const v = t.dataset['v'];
    if (v !== 'lb' && v !== 'kg') return;
    act(
      () => {
        state.settings.unit = v;
      },
      { core: true }
    );
    render();
  },
  /* Build my own routine: three training days with rest days between, as the
     ready-made 3-day routines are laid out (three days and no rest would plan
     7 sessions a week), replacing the untouched starter, as a ready-made pick
     does. */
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
    ui.tab = 'program';
    ui.planView = 'routine';
    pageTo(0);
    render();
    toast('Name your days, then add exercises.', false, BUILD_TOAST_MS);
  },
  // Clear demo and set up: the demo goes, and the settings it changed come back.
  demoStart() {
    act(() => {
      state.sessions = state.sessions.filter(s => !s.demo);
      state.bodyweights = state.bodyweights.filter(b => !b.demo);
      state.measurements = state.measurements.filter(m => !m.demo);
      demoRestore();
    });
    ui.tab = 'today';
    ui.folds = {};
    pageTo(0);
    render();
  }
};
/** Today's fields kept by data-bind: the height (Tape measurements). */
export const TODAY_BINDS: Readonly<Record<string, (t: Field) => void>> = {
  height(t) {
    const v = t.value.trim();
    if (!v) {
      act(
        () => {
          state.settings.heightCm = null;
        },
        { core: true }
      );
      rerenderKeepScroll();
      return;
    }
    const cm = parseHeight(v);
    if (cm == null) {
      toast(appU() === 'lb' ? "Enter height like 5'10 or 70 (inches)" : 'Enter height in cm, like 178');
      return;
    }
    act(
      () => {
        state.settings.heightCm = cm;
      },
      { core: true }
    );
    rerenderKeepScroll();
    toast(`Height ${heightTxt(cm)}`);
  }
};
/** A field of Today changed (on change): the Set up page's bodyweight, today's weigh-in, replaced if typed again and removed if cleared; whether it was Today's. */
export function todayChange(t: Field): boolean {
  if (t.id !== 'obBw') return false;
  const v = numIn(t.value);
  const kg = v == null ? null : fromDBody(v);
  const okKg = kg != null && kg >= BW_MIN_KG && kg <= BW_MAX_KG ? kg : null;
  if (kg != null && okKg == null) {
    toast(`Bodyweight must be between ${fmtBody(BW_MIN_KG)} and ${fmtBody(BW_MAX_KG)} ${bodyU()}`);
    t.value = '';
  }
  const date = today();
  act(() => {
    state.bodyweights = state.bodyweights.filter(b => b.date !== date);
    if (okKg != null) state.bodyweights.push({ id: uid(), date, kg: okKg, demo: false });
  });
  return true;
}
