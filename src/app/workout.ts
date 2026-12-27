/* The session screen (ARCHITECTURE.md): Today with a workout open, drawn by
   lit-html: the sets, the grey reps, the effort strip, minus and
   plus, the folds, the check-in and the cardio cards. Its taps are worktaps.ts
   and its fields workfields.ts; what a set and a tick change is
   worksets.ts. Every change to the session in progress goes through `act`,
   which leaves the caches for a change to the session alone (nothing they hold
   is read from it). The screen is drawn again after each change and lit-html
   changes only what differs, nothing patched by hand; the numbers a row shows are read from the session each draw, so the screen
   cannot say what the log does not. */

import { bodyField, bodyUnitTap, bwWarn } from './bwnudge';
import { picStrip } from './notepics';
import { html, nothing } from 'lit-html';
import type { TemplateResult } from 'lit-html';
import { repeat } from 'lit-html/directives/repeat.js';

import { parkedHeld } from './park';
import { CARDIO, CWHEN, ML, gearWord, injLabel } from './library';
import { kindOf, kindable } from './library';
import { ssLetters } from './routines';
import { missedTag, repSpan, LIGHT_RIR, fmtDate, estMin } from './format';
import { DROP_START, HARD_RIR, LIGHTER_SET_SHARE, LIGHT_SHARE, repStep } from './formulas';
import { today, EPS, EPS_SAME, pctOf, shareWords, iso, addDays } from './util';
import { allOutWords, linesSaid } from './linewords';
import { loadNote, emptyLoad } from './loads';
import { CHK_Q, chkWord } from './coach';
import { rirScale, rirOff, effShow, effName } from './effort';
import { prefGet, BWASK_KEY } from './storage';
import {
  bodyU,
  draftMachine,
  effW,
  EX,
  fmtWOf,
  greyR,
  greyW,
  hasLoad,
  IDX,
  itemName,
  lastRFor,
  liftU,
  planFor,
  saidLoad,
  shownEx,
  usualStep
} from './live';
import { sessionShown, state } from './store';
import {
  RIR_OPTS,
  RIR_HALF_OPTS,
  lastCell,
  lastDup,
  blockDone,
  whyTarget,
  targetText,
  lastHead,
  hintOnce,
  sessProgress,
  begunIn,
  effLeastShort,
  cardsOf,
  lineNow,
  cardOf,
  setName,
  setNo,
  setsAbove
} from './session';
import type { DraftBlock, DraftSet } from './types';
import type { ExerciseLike } from './model';
import {
  distU,
  distShow,
  rirShow,
  setShort,
  bestLine,
  effTgt,
  fmtDateLong,
  loadColWord,
  machineName,
  machineSetup
} from './display';

import { section, tipButton, fieldValue, helpButton, howText, drawing, drawScreen } from './view';

import type { Part } from './view';
import { marked } from './marks';
import { W, blkIdx, blkIsOpen, blkIsShut, needHere } from './workstate';
import type { Draft } from './workstate';
import {
  loadAhead,
  maxOffer,
  backOffAsk,
  loweredTo,
  raisedByApp,
  blockProgress,
  calDueIdx,
  leftMin,
  loadIn,
  remainMin,
  rowBlank,
  rowPR,
  liftsOn,
  stepAt,
  stepTo,
  restFollow,
  extraRepAt
} from './worksets';
import { LIMITS } from './records';
import { PICK_DAYS } from './logindex';
import { TREND_SAID } from './trend';
import { NEW_MACHINE } from './model';
import { closeX } from './sheetsmisc';
import { isMain, isMissed } from './setkinds';

/* A lift's own line of what it is done on (2026-11-25: gyms have several machines for one lift, and a
   lifter writes the machine into each session's note to tell them apart; item 171: every lift, a machine
   lift's Machine, any other's Equipment): the one it is on and how the lifter sets it, both kept with it, a tap that
   opens its sheet to switch. Said once the lifter has named it or typed how it is set (in the lift's note sheet or
   its sheet), so a lifter with one for a lift sees nothing; New Machine or New Equipment when the session adds one
   unnamed. Under the card's head, across the card. */
/** A lift's line saying the machine or equipment it is on and how it is set (above); nothing where the lifter has said
    nothing of it. */
function machineLine(exId: string, bi: number): Part {
  const ex = EX(exId);
  const word = gearWord(ex);
  const k = draftMachine(exId);
  const name = k ? machineName(exId, k) || (k === NEW_MACHINE ? `New ${word}` : null) : null;
  const setup = k ? machineSetup(exId, k) : null;
  if (!k || (!name && !setup)) return '';
  if (!name)
    return html`<p class="small mcline">Setup: <button type="button" class="tag mctag" data-act="machineOpen" data-b=${String(bi)} aria-label=${`${word} setup: ${setup}. Change`}>${setup}</button></p>`;
  return html`<p class="small mcline">${word}: <button type="button" class="tag mctag" data-act="machineOpen" data-b=${String(bi)} aria-label=${`${word}: ${name}. Change`}>${name}</button>${setup ? html` · ${setup}` : nothing}</p>`;
}
/** The gap above the cardio buttons when there are entries, in pixels. */
const CARDIO_ADD_GAP_PX = 10;
/* lit-html moves an exercise's nodes, or a row's, with it when the order
   changes (a reorder, a warm-up added above), so the field being typed in
   stays on its set: each is drawn under its own id (the block's bid, the
   row's rid), or, for one made before those ids, under one
   given it for this visit. A repeated id (none is made twice) falls back to
   the place, which is what lit-html would use without ids. */
const visitKeys = new WeakMap<object, string>();

// A list drawn by repeat under those ids: the items, their ids, and the part each draws, in order.
function repeatKeyed<X extends object>(
  xs: readonly X[],
  id: (x: X) => string | undefined,
  part: (x: X, i: number) => TemplateResult
): unknown {
  const ks = keysOf(xs, id);
  return repeat(xs, (_, i) => ks[i], part);
}

let visitN = 0;

function keysOf<X extends object>(xs: readonly X[], id: (x: X) => string | undefined): string[] {
  const seen = new Set<string>();
  return xs.map((x, i) => {
    let k = id(x);
    if (!k) {
      k = visitKeys.get(x);
      if (!k) visitKeys.set(x, (k = 'v' + ++visitN));
    }
    if (seen.has(k)) k = k + '#' + i;
    seen.add(k);
    return k;
  });
}

/* What the load number means. Every set stores the number you typed, as
   you typed it. What it means is a property of the exercise:
   - each:  per dumbbell, two dumbbells (DB bench, curls, lunges)
   - total: everything on one implement (a barbell with its bar, one dumbbell,
            plates on a landmine or a plate-loaded machine)
   - side:  plates on one side of a plate-loaded machine
   - stack: the pin setting on a cable or selectorized machine
   - bw:    added to bodyweight (pull-ups, dips)
   Estimated 1RM and targets stay in that same frame (per dumbbell, per side),
   so progress compares like with like. Weight lifted counts what actually
   moved: both dumbbells, both sides of the plates, both limbs when reps are
   logged per side. Changing an exercise's setting does not convert past
   sets. The exercise's badge says it short with its unit ("lb · each"), its
   sheet says it in full beside the unit's choice, the load column's heading is
   one word (V, 2026-11-14), and the reps column says /side when reps are per side. */

/** The reps column heading's tip on a lift done one side at a time, or null on any other. */
function sideTip(ex: ExerciseLike): string | null {
  if (!ex.perSide) return null;
  return ex.timed
    ? 'Seconds per side: seconds for one side; do the same on the other.'
    : 'Reps per side: reps for one side; do the same on the other. One set still counts as one set.';
}

/* A load the next sets were moved to or from, as entered, in the unit stored with the rows that hold it: the set ticked
   holds the one it came from, the sets ahead the one they were given. The adjustment's line and the target's both say it. */
const rowLoadBare = (b: DraftBlock, w: number): string =>
  saidLoad(EX(b.exId), w, b.sets.find(x => x.w != null && Math.abs(x.w - w) < EPS && x.u)?.u);
/** The same with what the number covers, "50 lb per dumbbell". */
const rowLoad = (b: DraftBlock, w: number): string => `${rowLoadBare(b, w)}${loadNote(EX(b.exId))}`;

/** Where the reps of a target count once the app has raised its sets: the load the next one is at while that is over the
    target's, else the target's own load or heavier. Null when it raised none. */
const raisedAt = (b: DraftBlock): string | null => {
  if (!raisedByApp(b)) return null;
  const w = Number(b.tgt?.w),
    next = loadAhead(b);
  return next != null && next > w + EPS_SAME ? `, now ${rowLoad(b, next)}` : ` at ${rowLoad(b, w)} or heavier`;
};

/** What a lift is asked today: its target, or, once the app has brought its sets down, the load they are at. */
function askedNow(b: DraftBlock): string {
  const low = loweredTo(b);
  return low != null ? `down to ${rowLoad(b, low)}` : targetText(b, raisedAt(b)) || '';
}

/** On a lift with no gain or a fall, not started yet, its word and about 10% off in one tap (worksets.ts backOffAsk). The target beside it says what
    the number covers ("per dumbbell"), so the button gives the load alone. */
function backOffOffer(d: Draft, b: DraftBlock, bi: number): Part {
  const sg = backOffAsk(d, b);
  if (sg?.w == null) return '';
  const word = IDX().exStats[b.exId]?.trend.word;
  return html`${word ? `${TREND_SAID[word]}. ` : ''}<button class="linkbtn" data-act="bBackOff" data-b=${bi}>Back Off to ${rowLoadBare(b, sg.w)}</button> ${tipButton('A little lighter, then build back up. A rule of thumb.', 'Why back off')}`;
}

// Effort as the lifter reads it: RIR, or RPE when effort is entered as RPE. Same load, more reps: said as reps.
/** Whether row i is at a load, typed or in gray. */
const showsLoad = (b: DraftBlock, i: number, w: number): boolean =>
  Math.abs((effW(b, i, state.draft?.date ?? today()) ?? NaN) - w) < EPS;
function adjLine(b: DraftBlock, bi: number): Part {
  const a = b.adj;
  // Only while a set to come is at it: a load typed over it is the lifter's answer, and the sets under it follow that.
  if (!a || !b.sets.some((x, i) => i > a.at && !x.done && isMain(x) && showsLoad(b, i, a.w))) return '';
  const lb = (w: number): string => rowLoad(b, w);
  if (Math.abs(a.w - a.from) < EPS)
    return html`<p class="adjline small" id=${`adj-${bi}`}><span><b>Next sets: ${a.r} reps or more at ${lb(a.w)}</b>, because ${a.why}.</span><button class="linkbtn" data-act="adjKeep" data-b=${bi}>Keep as It Was</button></p>`;
  return html`<p class="adjline small" id=${`adj-${bi}`}><span><b>Next sets: ${lb(a.w)}</b>, ${a.up ? 'up' : 'down'} because ${a.why}.</span><button class="linkbtn" data-act="adjKeep" data-b=${bi}>Keep ${lb(a.from)}</button></p>`;
}

/* ---------- the screen ---------- */

/* RIR is picked from a strip of 0 to 5 under the set, not typed or chosen in
   a native picker: the cell shows the value, a tap on it
   opens the strip, and ticking a set with no RIR opens it by itself when
   asked for in Settings > Effort. Whole RIR is one row of 0 to 5. Half points
   and RPE are a grid under the label: whole numbers on top, each half between
   the two it sits between, every button 44 px tall and at least 40 px wide at
   320 px. The buttons carry RIR; RPE only changes what they say. */
function effOpts(): string[] {
  const sc = rirScale();
  return (sc === 'whole' ? RIR_OPTS : RIR_HALF_OPTS).slice();
}

/** What an effort button is for, to a screen reader; `nth`, the set as its row calls it. */
const effAria = (nth: string): string => `${rirScale() === 'rpe' ? 'RPE' : 'Reps in reserve'} for ${nth}`;

/** Whether the effort strip is open under set si of exercise bi. */
export function stripIs(bi: number, si: number): boolean {
  return !!W.stripAt && W.stripAt.s === si && blkIdx(W.stripAt.b) === bi;
}

function rirButton(val: DraftSet['rir'], bi: number, si: number, target: unknown, nth: string): TemplateResult {
  const cur = effShow(val);
  return html`<button type="button" class=${'rirb' + (cur === '' ? ' unset' : '')} data-act="rirOpen" data-f="rir" data-b=${bi} data-s=${si} aria-haspopup="true" aria-expanded=${String(stripIs(bi, si))} aria-label=${`${effAria(nth)}: ${cur === '' ? 'not set' : cur}`}>${cur === '' ? (target != null ? '–' : effName()) : cur}</button>`;
}

function rirStrip(bi: number, si: number, cur: string, nth: string): TemplateResult {
  const sc = rirScale();
  const two = sc !== 'whole';
  // A stored value off the grid (0.25 from an import) shows in the set's box; the grid keeps its 11 places.
  const opts = effOpts();
  if (!two && cur !== '' && !opts.includes(cur)) {
    opts.push(cur);
    opts.sort((a, b) => +a - +b);
  }
  const btn = (o: string): TemplateResult =>
    html`<button type="button" data-act="rirPick" data-b=${bi} data-s=${si} data-v=${o} aria-pressed=${String(cur === o)} class=${cur === o ? 'on' : nothing}>${sc === 'rpe' ? effShow(o) : o}</button>`;
  // RPE reads up from 5 to 10, as RPE charts do; RIR from 0 up.
  const ord = sc === 'rpe' ? opts.slice().reverse() : opts;
  const body = two
    ? html`<div class="rs-g">${ord.filter(o => Number.isInteger(+o)).map(btn)}${ord.filter(o => !Number.isInteger(+o)).map(btn)}</div>`
    : opts.map(btn);
  return html`<div class=${'rirstrip' + (two ? ' two' : '')} role="group" aria-label=${effAria(nth)} data-b=${bi} data-s=${si}><span class="rs-l">${effName()}</span>${body}<button type="button" class="rs-x" data-act="rirPick" data-b=${bi} data-s=${si} data-v="" aria-label=${`Clear ${effName()}`}>✕</button></div>`;
}

/* The check-in: three taps, behind the Check-in button beside the date, not a fold at the top of the session (V, 2026-11-03: the top of
   the session was text before the first exercise), and saved on the session.
   What it offers stays at the top of the session, with the two changes
   that answer it: two or more low answers, a lighter session first; one, a
   note to keep a rep more in reserve. Already made lighter: said instead of
   offered again. */
/** The check-in's answers in words ("sleep good, energy low"), or empty when none is given. */
function chkSum(d: Draft): string {
  const c = d.chk || {};
  return CHK_Q.filter(([k]) => c[k])
    .map(([k, l, n]) => `${l.toLowerCase()} ${chkWord(n[(c[k] || 1) - 1])}`)
    .join(', ');
}

/** The workout's date: today's for one in progress, changed to log it as a past one. */
const dateField = (d: Draft): TemplateResult =>
  html`<input type="date" data-bind="draftDate" .value=${fieldValue(d.date)} max=${today()} aria-label="Session date" data-tip="Change to log a past session">`;
/** How long a past workout or an edited one took. */
const minField = (d: Draft): TemplateResult =>
  html`<input type="text" inputmode="numeric" class="minf" data-bind="draftMin" .value=${fieldValue(d.durMin ? String(d.durMin) : '')} placeholder="Minutes" aria-label="Minutes the workout took" data-tip="How long the workout took. Optional." enterkeyhint="done">`;

/* The Workout sheet: what a workout needs now and then, kept off the screen used on every set (V, 2026-12-02). The
   date of one in progress, the check-in, Short on time while minutes are left, the weigh-in, Save for later and
   Discard, each doing what its button did; Discard is also beside Finish, and asks first once anything is entered. A
   past workout or an edit shows its date and minutes on the screen itself, since they are what it records. */
/** The Workout sheet of the workout open. */
export function wkmenuSheet(): TemplateResult | null {
  const d = state.draft;
  if (!d) return null;
  const op = (
    o: string,
    l: string,
    more?: { cls?: string; label?: string; date?: string; tip?: string }
  ): TemplateResult =>
    html`<button class=${'btn fullw u-mt6 ' + (more?.cls || '')} data-act="bMenuDo" data-op=${o} data-date=${more?.date ?? nothing} aria-label=${more?.label ?? nothing} data-tip=${more?.tip ?? nothing}>${l}</button>`;
  const live = !d.past && !d.editingId;
  return html`<div class="sheet" role="dialog" aria-modal="true" aria-labelledby="wkmH"><div class="sheet-h"><h3 id="wkmH">Workout</h3>${closeX()}</div>
    ${live ? html`<label class="field">Date${dateField(d)}</label>` : nothing}${d.past ? '' : op('chkOpen', 'Check-In', { label: chkSum(d) ? `Check-in: ${chkSum(d)}` : 'Check-in, optional' })}${leftMin(d) > 0 ? op('shortOpen', 'Short on Time') : ''}${op('bwOpen', 'Bodyweight', { date: d.date, tip: 'Log or update your weigh-in without leaving the workout' })}${op('wkAway', 'Save for Later', { tip: 'Everything is saved as you go. Today shows the workout to resume.' })}${op('discard', d.editingId ? 'Cancel Edit' : 'Discard', { cls: 'danger' })}</div>`;
}

/** The low answers of a session's check-in. */
const chkLow = (d: Draft): number => CHK_Q.filter(([k]) => (d.chk || {})[k] === 1).length;

/** The check-in sheet: the three questions of the session in progress, each one tap. */
export function checkinSheet(): TemplateResult {
  const d = state.draft;
  const c = (d && d.chk) || {};
  return html`<div class="sheet" role="dialog" aria-modal="true" aria-labelledby="chkH"><div class="sheet-h"><h3 id="chkH">Check-In</h3>${closeX()}</div>${
    d
      ? CHK_Q.map(
          ([k, l, names]) =>
            html`<div class="ci-row"><span class="small">${l}</span><div class="seg" role="group" aria-label=${l}>${names.map(
              (n, i) =>
                html`<button class=${'chip ' + (c[k] === i + 1 ? 'on' : '')} data-act="chk" data-k=${k} data-v=${i + 1} aria-pressed=${String(c[k] === i + 1)}>${n}</button>`
            )}</div></div>`
        )
      : nothing
  }</div>`;
}

/** What the check-in offers under it, or nothing (above). */
export function readyCard(d: Draft, low: number): Part {
  if (!low || d.light || d.deload || d.editingId || d.past) return '';
  const open = d.ex.some(b => !b.light && !b.sets.some(x => !x.warm && !rowBlank(x)));
  const left = remainMin(d);
  if (low >= 2 && !open && d.ex.some(b => b.light))
    return html`<p class="callout u-m8-0-0" id="readyCard">Made lighter: the exercises not started are ${shareWords(LIGHTER_SET_SHARE)} the sets at about ${pctOf(LIGHT_SHARE)}% of the weight.</p>`;
  if (low < 2)
    return html`<p class="callout u-m8-0-0" id="readyCard">Keep the loads. Leave an extra rep ${rirOff() ? 'to spare' : 'in reserve'} if it feels heavy.</p>`;
  return html`<div class="callout yellow u-m8-0-0" id="readyCard"><p class="u-m0">Low readiness today. ${tipButton(`A lighter or shorter session fits a low day better than pushing. **Make It Lighter** changes only the exercises not started: ${shareWords(LIGHTER_SET_SHARE)} the sets, about ${pctOf(LIGHT_SHARE)}% of the weight, nothing to beat.`)}</p><div class="row u-mt8">${open ? html`<button class="btn sm" data-act="makeLight">Make It Lighter</button>` : ''}${left > 0 ? html`<button class="btn sm" data-act="shortOpen">Short on Time</button>` : ''}</div></div>`;
}

/* Bodyweight, asked once in the first session with a bodyweight lift when
   none is logged (with no weigh-in, pull-ups and leg raises add nothing to
   weight lifted, and have no estimate). Saved
   like a weigh-in on Today; Not now is kept per device. */
function bwAskCard(d: Draft): Part {
  if (d.editingId || d.past || state.bodyweights.length || !d.ex.some(b => EX(b.exId).bw)) return '';
  if (prefGet(BWASK_KEY)) return '';
  return html`<div class="card" id="bwAsk"><p class="small u-m0-0-8"><b>Your Bodyweight</b>, for bodyweight lifts ${tipButton('It counts in bodyweight lifts, for weight lifted and estimates. Logged as a weigh-in for today; add more on Today, under Body.', 'About bodyweight')}</p>
  <div class="row"><label class="field u-f1_m0" for="bwVal"><span class="vh">Bodyweight (${bodyU()})</span>${bodyField('bwVal', { placeholder: `Weight (${bodyU()})`, label: `Bodyweight (${bodyU()})` })}</label>${bodyUnitTap('bwVal')}<button class="btn sm primary" data-act="addBW">Save</button><button class="btn sm" data-act="bwAskNo">Not Now</button></div></div>`;
}

/* Cardio and mobility inside a session: saved as their own entries on Finish,
   never counted as lifting sets. */
function cardioDraftCard(d: Draft): TemplateResult {
  const list = d.cardio || [];
  const rows = list.map(
    (
      c,
      ci
    ) => html`<div class="cgrid"><label class="field">Type<select data-cf="kind" data-c=${ci}>${CARDIO.map(([k, l]) => html`<option value=${k} .selected=${c.kind === k}>${l}</option>`)}</select></label>
    <label class="field">Minutes<input type="text" inputmode="numeric" data-cf="min" data-c=${ci} .value=${fieldValue(c.min == null ? '' : String(c.min))}></label>
    <label class="field">Avg HR<input type="text" inputmode="numeric" data-cf="hr" data-c=${ci} .value=${fieldValue(c.hr == null ? '' : String(c.hr))} placeholder="optional"></label></div>
    <label class="field u-mt6">Distance (${distU()})<input type="text" inputmode="decimal" data-cf="dist" data-c=${ci} .value=${fieldValue(c.dist ? String(distShow(c.dist)) : '')} placeholder="optional"></label>
    <div class="row u-mt6"><select data-cf="when" data-c=${ci} class="u-f1" aria-label="When">${CWHEN.map(([k, l]) => html`<option value=${k} .selected=${c.when === k}>${l}</option>`)}</select><button class="btn sm danger" data-act="cDraftDel" data-c=${ci}>Remove</button></div>`
  );
  const n = list.length;
  const mins = list.reduce((a, c) => a + (c.min || 0), 0);
  return section({
    sk: 'logger:cardio',
    title: 'Cardio and Mobility',
    sub: n ? `${n} entr${n === 1 ? 'y' : 'ies'}${mins ? `, ${mins} min` : ''}` : 'optional',
    body: html`${rows}
  <div class="row" style=${`margin-top:${n ? CARDIO_ADD_GAP_PX : 0}px`}><button class="btn sm" data-act="cDraftAdd" data-when="pre">+ Before Lifting</button><button class="btn sm" data-act="cDraftAdd" data-when="post">+ After Lifting</button></div>`
  });
}

/* A session's exercises move by dragging this handle too (V), alongside
   the ⋯ menu's Move up and Move down, which do the same thing (bUp, bDown). */
/** The drag handle of exercise bi, named for its lift. */
export function bgrip(bi: number, name: string): TemplateResult {
  return html`<span class="bgrip" role="button" tabindex="0" data-b=${bi} aria-label=${`Move ${name}: drag, or use the arrow keys`} title="Drag to move">⠿</span>`;
}

// Last time's set beside this row: "100×8" with a break allowed before the ×, as the column is narrow.
function lastText(lt: string): Part {
  const k = lt.indexOf('×');
  return k < 0 ? lt : html`${lt.slice(0, k)}<wbr>${lt.slice(k)}`;
}

/** Whether set `si` of block `bi` is the first ever logged by a tap on its gray reps, just now. */
const grayAt = (bi: number, si: number): boolean => !!W.grayAt && W.grayAt.s === si && blkIdx(W.grayAt.b) === bi;
function setRow(
  d: Draft,
  b: DraftBlock,
  bi: number,
  si: number,
  ex: ExerciseLike,
  nr: boolean,
  dupB: boolean,
  extra: boolean
): TemplateResult {
  const s = b.sets[si],
    card = cardOf(d.ex, b),
    called = setName(card, b, si),
    nth = called.toLowerCase();
  const p = b.plan;
  const g = greyR(b, si);
  const ph = g == null ? '' : String(g);
  const pr = rowPR(b, si, d);
  const wn = b.sets.slice(0, si + 1).filter(isMain).length;
  // Last time's set for this row, beside this time's (V): working sets only, by their order.
  const lt = !isMain(s) ? '' : lastCell(b, wn - 1, dupB);
  const gw = s.w == null ? greyW(b, si, d.date) : null;
  /* A drop set sits under the set it drops from: set in, marked ↳
     and named in the Last column, where it has no set of its own last time. */
  return html`<div class=${`sg${nr ? ' norir' : ''} ${s.done ? 'done' : ''}${pr ? ' pr' : ''}${s.drop ? ' sgdrop' : ''}`} data-pr=${pr || nothing}><button class=${'n wbtn' + (s.drop ? ' drop' : s.warm ? ' warm' : '')} aria-label=${`${called}: a ${s.warm ? 'warm-up' : s.drop ? 'drop set' : 'working set'}. Tap to change`} data-act="sWarm" data-b=${bi} data-s=${si}>${setNo(card, b, si) ?? (s.warm ? 'W' : '↳')}</button><span class="ls" aria-label=${lt ? 'Last time ' + lt : s.drop ? 'Drop set' : 'No set last time'}>${lt ? lastText(lt) : s.drop ? 'Drop' : '–'}</span>
        <input type="text" inputmode="decimal" enterkeyhint="next" aria-label=${`${ex.name}, ${nth} load`} data-f="w" data-b=${bi} data-s=${si} class=${needHere(bi, si) ? 'need' : nothing} .value=${fieldValue(loadIn(ex, s.w))} placeholder=${gw != null ? loadIn(ex, gw) : emptyLoad(ex)}>
        <input type="text" inputmode="numeric" enterkeyhint="next" aria-label=${`${ex.name}, ${nth} ${ex.timed ? 'seconds' : 'reps'}${ex.perSide ? ' per side' : ''}${extra ? `, ${repStep(ex)} more reaches the target` : ''}`} data-f="r" data-b=${bi} data-s=${si} class=${extra ? 'more' : nothing} .value=${fieldValue(s.r == null ? '' : String(s.r))} placeholder=${ph}>${extra ? html`<span class="xrep" aria-hidden="true" style=${`--digits:${ph.length}`}>+${repStep(ex)}</span>` : nothing}
        ${nr ? '' : rirButton(s.rir, bi, si, p.rir, nth)}
        <button class=${'cbtn ' + (s.done ? 'on' : '')} aria-label=${`${called} ${s.done && isMissed(s) ? 'missed' : 'done'}`} aria-pressed=${s.done ? 'true' : 'false'} data-act="sDone" data-b=${bi} data-s=${si}>✓</button></div>${stripIs(bi, si) ? rirStrip(bi, si, s.rir == null ? '' : String(s.rir), nth) : nothing}${grayAt(bi, si) && s.done ? html`<p class="small muted sgsaid">Saved as ${s.r}${ex.timed ? 's. Held less' : ' reps. Did fewer'}? Tap the number.</p>` : nothing}`;
}

/* Minus and plus (V, 2026-11-08: "stepping by the lift's load step and one rep"). The set row has no room
   for four more 44 px buttons (254 px wide at 320, its load field 48), so they sit in one strip under the sets, where a
   tick moves nothing above them, and change the set you are on (stepAt), which the strip names, on the lift
   you are on only (liftsOn), not under every lift. Drawn as two accent pills side by side, each with the number
   it changes (V, 2026-11-09, after the Stitch drafts' steppers: the whole pill in the one accent, ends included),
   compact beside the set's name. An assisted lift's field takes the help, so only its reps step. Not in an
   edit, where every set is done. */
function stepStrip(d: Draft, b: DraftBlock, bi: number, ex: ExerciseLike): Part {
  const si = stepAt(b, bi);
  const s = b.sets[si];
  if (!s || d.editingId || !liftsOn(d).has(b)) return '';
  const name = setName(cardOf(d.ex, b), b, si);
  /* The set's name only: its row's tick already says it is done (V, 2026-11-09 21:41: no ", done"). It is the
     one mark of the set minus and plus change; its number is not also drawn in the accent (V, 22:32). */
  const r = +(s.r ?? greyR(b, si) ?? 0) || 0;
  const btn = (f: 'w' | 'r', dir: '1' | '-1', off: boolean, label: string, txt: string): TemplateResult =>
    html`<button type="button" class="stepr-b" data-act="sStep" data-b=${bi} data-s=${si} data-sf=${f} data-d=${dir} aria-label=${`${name}: ${label}`} ?disabled=${off}>${txt}</button>`;
  /* Each pill says how much one tap adds or takes off, its buttons plain minus and plus (V, 2026-11-30: "− 10 +
     meaning add or subtract 10 lbs"): on the load, what the tap itself changes it by (stepTo), the same step the lift's
     target goes up by; where the step changes there (a leg press at 300 lb goes down 10 and up 20), each beside its
     button; on reps one, on a hold five seconds. The set's own load and reps
     are in its row. A button with nothing that way (the bar, the heaviest the lift has) is greyed, read where the tap
     reads it (stepTo). The number and what it moves are one line of one weight and size, "10 lb", "1 rep" (V,
     2026-11-30: a small unit inside or under the pill looked off); a lb or kg is the same for one or more, a rep is
     not. */
  const now = s.w != null ? s.w : effW(b, si, d.date);
  const less = stepTo(b, si, -1, d.date),
    more = stepTo(b, si, 1, d.date);
  // With no load yet, or one the lift doesn't have (typed in the other unit), a tap goes to its next one, and the pill says its step.
  const own = now != null && hasLoad(ex, b.plan, now);
  const by1 = (to: number | null): string => (to == null || !own ? '' : fmtWOf(ex, Math.abs(to - now)));
  const [dn, up] = [by1(less), by1(more)];
  const step = (dn && up && dn !== up ? `${dn} | ${up}` : up || dn) || fmtWOf(ex, usualStep(ex, b.plan, now));
  const by = String(repStep(ex));
  const pill = (
    f: 'w' | 'r',
    v: string,
    unit: string,
    dn: boolean,
    up: boolean,
    less: string,
    more: string
  ): TemplateResult =>
    html`<span class="stepr-c"><span class="stepr-g">${btn(f, '-1', dn, less, '−')}<span class="stepr-v" aria-hidden="true"><b>${v} ${unit}</b></span>${btn(f, '1', up, more, '+')}</span></span>`;
  return html`<div class="stepr" role="group" aria-label=${`${name}: load and ${ex.timed ? 'seconds' : 'reps'}`}><div class="stepr-h"><span class="stepr-l">${name}</span></div><div class="stepr-row">${
    ex.assist
      ? ''
      : pill(
          'w',
          step,
          liftU(ex),
          less == null,
          more == null,
          `${dn || step} ${liftU(ex)} lighter`,
          `${up || step} ${liftU(ex)} heavier`
        )
  }${pill('r', by, ex.timed ? 'sec' : by === '1' ? 'rep' : 'reps', r <= 0, r >= LIMITS.reps, ex.timed ? `${by} seconds fewer` : 'one rep fewer', ex.timed ? `${by} seconds more` : 'one rep more')}</div></div>`;
}

/* Before the first tick the line keeps its space, blank (picture A of 2026-11-06): it appeared on that tick and
   pushed the sets 23 px down under the finger, so the next tap could land on the row above the one meant. What is
   offered only until then is said in it, so the sets stay put as it goes too. */
/** The reps done toward a block's target, or, before its first set, what it is offered. */
function progressLine(d: Draft, b: DraftBlock, bi: number): Part {
  const p = blockProgress(b);
  if (!p) return '';
  const offer = p.text ? '' : backOffOffer(d, b, bi),
    said = p.text || offer;
  return html`<span class=${'tp' + (p.beat ? ' beat' : '') + (offer ? ' offer' : '')} id=${`tp-${bi}`} aria-hidden=${said ? nothing : 'true'}>${said || '\u00a0'}</span>`;
}

/* Facts joined on one line (last time and the heaviest set, V 2026-12-02): each kept whole while it fits, a dot between
   two on one line and none at the start of one, so facts that do not fit together take a line each, as they did before
   they were joined, and the date of the heaviest set never splits from it. The dot is text, so the line reads as written. */
/** Facts as one line that wraps only between them while each fits a line (.facts), or nothing for none. */
function factsLine(cls: string, parts: readonly string[]): Part {
  const fs = parts.filter(Boolean);
  return fs.length
    ? html`<span class=${cls + ' facts'}>${fs.map((f, i) => html`<span>${i ? html`<span class="fdot"> · </span>` : ''}${f}</span>`)}</span>`
    : '';
}

/** Whether a card is drawn folded to one row: by hand, or, in a session, done and none of it opened again, with no fold waiting for its moment. */
const isFolded = (d: Draft, card: readonly DraftBlock[], a: number): boolean =>
  blkIsShut(a, card[0]) ||
  (!d.editingId && card.every((b, i) => blockDone(b) && !blkIsOpen(a + i, b) && !W.foldWait.has(b)));
/* A lift with several kinds of sets shows the one to do now: those done and those to come are a row each, opened by a
   tap (V, 2026-12-27). In an edit all are open, being what the lifter came to change. */
/** Whether line `b` of an open card is drawn as a row of its own (above). */
const lineFolded = (d: Draft, card: readonly DraftBlock[], b: DraftBlock, bi: number): boolean =>
  !d.editingId &&
  !blkIsOpen(bi, b) &&
  !W.foldWait.has(b) &&
  (blockDone(b) || (b !== lineNow(card) && b.sets.every(x => !x.done && rowBlank(x))));

/** A block's sets as done, in a line: "200×5, 200×5". */
const setsDone = (ex: ExerciseLike, b: DraftBlock): string =>
  b.sets
    .filter(x => !x.warm)
    .map(x => setShort(ex, { w: x.w, r: x.r, u: x.u }) + missedTag(x))
    .join(', ');
/** The PRs among a block's sets. */
const prsIn = (d: Draft, b: DraftBlock): number => b.sets.filter((x, si) => !x.warm && rowPR(b, si, d)).length;
/** The reps a block's plan asks of a set: "8-10", "5+" on an all-out one, "30s", "10/side". */
const repsAsked = (ex: ExerciseLike, { plan: p, ln }: DraftBlock): string =>
  `${repSpan(p.repMin, p.repMax, '-')}${ex.timed ? 's' : ''}${ln?.out ? '+' : ''}${ex.perSide ? '/side' : ''}`;

/** The row a line done or still to come folds to, under its lift's name. */
function lineRow(d: Draft, ex: ExerciseLike, b: DraftBlock, bi: number, i: number, name: string): TemplateResult {
  const done = blockDone(b),
    w = effW(b, 0, d.date);
  const find = b.ln?.find ? (b.target || '').replace(/ than .*/, '') : '';
  const line = done
    ? setsDone(ex, b)
    : find || (w == null ? `${repsAsked(ex, b)}${ex.timed ? '' : ' reps'}` : `${loadIn(ex, w)}×${repsAsked(ex, b)}`);
  return html`<div class="lnf" id=${i ? `blk-${bi}` : nothing} data-bi=${bi}><button class="bfold" data-act="bOpen" data-b=${bi} aria-expanded="false" aria-label=${`${ex.name}, ${name.toLowerCase()}, ${done ? 'done. Open to edit' : `${line}. Open`}`}><span class=${done ? 'bf-ck' : 'bf-ck bf-todo'} aria-hidden="true">${done ? '✓' : ''}</span><span class="bf-t"><b>${name}</b><span>${line}</span></span>${prsIn(d, b) ? html`<span class="bf-pr">PR</span>` : ''}<span class="chev" aria-hidden="true"></span></button></div>`;
}

/** What the plan asks of a card's lift, under its name: "3×8-10", "1 × 5, 3 × 5", "Week 1 of 3", or that it is the first time of a plan with no max yet. */
function planWords(d: Draft, card: readonly DraftBlock[], ex: ExerciseLike): string {
  const [b] = card,
    n = (x: DraftBlock): number => x.sets.filter(isMain).length || x.plan.sets;
  if (!b.ln?.all) return `${n(b)}×${repsAsked(ex, b)}`;
  const lines = card.map(x => ({ plan: { ...x.plan, sets: n(x) }, ln: x.ln }));
  return linesSaid(ex, lines, planFor(b.exId, null, d.dayId).sp?.by, false);
}

/** A block's target, why where the card says it, and last time under it. */
function hintPart(d: Draft, b: DraftBlock, bi: number, hintSeen: Set<string>): TemplateResult {
  const ex = shownEx(b);
  if (!b.target)
    return html`<p class="hint">${hintOnce(b.hint || '', b.hintAgain, ex.assist ? 'assisted' : ex.bw ? 'bodyweight' : 'loaded', hintSeen)}</p>`;
  const why = whyTarget(b),
    lines = !!b.ln?.all,
    bl = lines ? '' : bestLine(b.exId, d.past ? d.date : ''),
    word = b.ln?.find && !b.ln.i ? 'First time' : d.date === today() ? 'Today' : 'Target';
  const offer = lines && !b.sets.some(x => x.done) ? maxOffer(d, b) : null,
    // Said where the all-out set is the one to do, not three sets before it.
    how =
      b.ln?.out && b.sets.filter(s => isMain(s) && !s.done).length === 1
        ? allOutWords(ex, { ...b.plan, out: true, sets: 1 })
        : [];
  // Once a set moved the ones after it, the line under them says why; the reason for the load it left is gone.
  const reason = b.reason && !b.adj ? [b.reason] : [];
  return html`<p class="hint"><b>${word}: ${askedNow(b)}</b>${why ? html` ${tipButton(why, 'Why this target')}` : ''}${[...reason, ...how].map(t => html`<span class="why">${t}</span>`)}${factsLine('tp muted', [lastHead(b, lastDup(d, bi)), bl])}${b.easier ? html`<span class="tp ez">${b.easier}</span>` : ''}${progressLine(d, b, bi)}</p>${offer != null ? html`<div class="row u-mt8"><button class="btn sm" data-act="maxUse" data-b=${bi}>Use ${rowLoadBare(b, offer)}</button></div>` : ''}`;
}

/** A block's sets, a row each, and what can be done with them. */
function setsPart(d: Draft, b: DraftBlock, bi: number): TemplateResult {
  const ex = shownEx(b),
    p = b.plan,
    nr = !rirShow(ex),
    side = sideTip(ex),
    dupB = lastDup(d, bi),
    extra = extraRepAt(d, b),
    colWord = loadColWord(ex);
  const canFill =
    !b.ln?.all &&
    !!b.lastR &&
    b.lastR.some(r => r != null) &&
    b.sets.some((s, i) => !s.done && isMain(s) && s.r == null && lastRFor(b, i) != null);
  return html`<div class=${'sg head' + (nr ? ' norir' : '')}><span data-tip="Tap a set's number to mark it a warm-up or a drop set">#</span><span class="lsh">Last</span><span class="lh">${colWord === 'Per side' ? html`<span class="lhn">Per </span>side` : colWord}</span><span class=${side ? 'hastip' : nothing} data-tip=${side ?? nothing}>${ex.timed ? (ex.perSide ? 'Sec/side' : 'Sec') : ex.perSide ? 'Reps/side' : 'Reps'}</span>${nr ? '' : html`<span>${effName()}</span>`}<span>Done</span></div>${repeatKeyed(
    b.sets,
    x => x.rid,
    (_, si) => setRow(d, b, bi, si, ex, nr, dupB, si === extra)
  )}${stepStrip(d, b, bi, ex)}${adjLine(b, bi)}<div class="row u-mt8">${canFill ? html`<button class="btn sm" data-act="fillLast" data-b=${bi} aria-label="Copy last session's reps" data-tip="Fill empty rows with last session's reps">Copy Last</button>` : ''}<button class="btn sm" data-act="sAdd" data-b=${bi} aria-label="Add a set" data-tip="Add a working set at the last load">+ Set</button><button class="btn sm" data-act="sDel" data-b=${bi} aria-label="Remove a set" data-tip="Removes the last set not yet done" ?disabled=${!b.sets.length}>− Set</button>${
    !ex.timed && b.sets.some(x => x.done && isMain(x))
      ? html`<button class="btn sm" data-act="dropAdd" data-b=${bi} aria-label="Add a drop set" data-tip=${`About ${pctOf(DROP_START)}% of the last working weight, in your steps. Counts as half a set and never sets a target.`}>+ Drop</button>`
      : ''
  }${
    !d.editingId && b.sets.some(x => x.done && !x.warm) && b.sets.some(x => !x.done)
      ? html`<button class="btn sm bdone" data-act="bDoneAll" data-b=${bi} aria-label=${`Done with ${ex.name}`} data-tip="Skip the sets left, or log the numbers each one shows">✓ Done</button>`
      : ''
  }${
    state.settings.timerMode !== 'off' && +p.rest > 0 && !d.past
      ? html`<button class="btn sm rest" data-act="tStart" data-b=${bi} aria-label=${`Start a ${p.rest} second rest`} data-tip="Start the rest timer">⏱</button>`
      : ''
  }</div>`;
}

/** An exercise of the workout: its name, what is asked and its sets, or, on a lift of several kinds of sets, each kind under its own title. */
function cardPart(
  d: Draft,
  card: DraftBlock[],
  letters: Readonly<Record<string, string>>,
  hintSeen: Set<string>,
  calIdx: number,
  bwAt: number
): TemplateResult {
  const [b] = card,
    bi = d.ex.indexOf(b),
    ex = shownEx(b),
    p = b.plan,
    ss = p.ss ? letters[p.ss] : null,
    nr = !rirShow(ex);
  /* A superset is drawn as one group (V picked "Grouped and
     attached"): its exercises side by side in one box, A1 and A2 on their
     names, the group's letter and its rest said once at the top. */
  const grp = ss ? cardsOf(d.ex).filter(c => c[0].plan.ss === p.ss) : [];
  const gk = grp.findIndex(c => c[0] === b);
  const ssCls = ss ? ` ss${gk === 0 ? ' ss-first' : ''}${gk === grp.length - 1 ? ' ss-last' : ''}` : '';
  const ssLbl = ss ? html`<span class="sslbl">${ss}${gk + 1}</span> ` : '';
  if (isFolded(d, card, bi)) {
    const prs = card.reduce((t, x) => t + prsIn(d, x), 0);
    const done = card.every(blockDone);
    // Not done (folded by hand): the sets it has done of its sets, and an empty ring where the tick goes.
    const work = card.flatMap(x => x.sets.filter(isMain));
    const line = done
      ? card.map(x => setsDone(ex, x)).join(', ')
      : `${work.filter(x => x.done).length} of ${work.length} sets`;
    return html`<section class=${'block folded' + ssCls} id=${`blk-${bi}`} data-bi=${bi}>${bgrip(bi, ex.name)}<button class="bfold" data-act="bOpen" data-b=${bi} aria-expanded="false" aria-label=${done ? `${ex.name}, done. Open to edit` : `${ex.name}, ${line} done. Open`}><span class=${done ? 'bf-ck' : 'bf-ck bf-todo'} aria-hidden="true">${done ? '✓' : ''}</span><span class="bf-t"><b>${ssLbl}${ex.name}</b><span>${line}</span></span>${prs ? html`<span class="bf-pr">PR</span>` : ''}<span class="chev" aria-hidden="true"></span></button></section>`;
  }
  const partner = grp
    .filter(c => c[0] !== b)
    .map(c => itemName(c[0]))
    .join(' + ');
  /** A line of the lift: its row, or its title over its target and its sets. */
  const line = (x: DraftBlock, i: number): TemplateResult => {
    const above = setsAbove(card, x),
      n = x.sets.filter(isMain).length,
      name = n > 1 ? `Sets ${above + 1}-${above + n}` : n ? `Set ${above + 1}` : 'Warm-Up';
    return lineFolded(d, card, x, bi + i)
      ? lineRow(d, ex, x, bi + i, i, name)
      : html`<div class="lnb" id=${i ? `blk-${bi + i}` : nothing} data-bi=${bi + i}><p class="lnt">${name}</p>${i && !x.target && x.hint === b.hint ? '' : hintPart(d, x, bi + i, hintSeen)}${setsPart(d, x, bi + i)}</div>`;
  };
  /* The line under the name says what the plan asks of the lift: its muscle, sets and range, and effort, each kept
     whole, with a pill for an injury or a new machine standing on its own, no dot before it, so one that wraps leaves
     nothing behind. The rest is not on it: the rest timer says it as it starts, and the plan is where it is set. */
  return html`<section class=${'block' + ssCls} id=${`blk-${bi}`} data-bi=${bi}>${ss && gk === 0 ? html`<p class="ssh">Superset ${ss}</p>` : ''}<div class="bh">${bgrip(bi, ex.name)}<div class="bh-m"><h3 data-fit="2" aria-labelledby=${ex.note ? `bhn-${bi}` : nothing}><span id=${`bhn-${bi}`}>${ex.name}</span>${ex.note ? html` ${tipButton(ex.note, 'About ' + ex.name)}` : ''}</h3></div>
      <div class="bh-btns"><button class="ib" aria-label=${`Fold ${ex.name}`} data-act="bFold" data-b=${bi}>▴</button><button class=${'ib' + (b.note || (b.pics && b.pics.length) ? ' noted' : '')} aria-label=${b.note || (b.pics && b.pics.length) ? `Note on ${ex.name}: edit` : `Add a note to ${ex.name}`} data-act="bNote" data-b=${bi} data-tip="A note or a picture: a cue, a seat setting, a niggle">✎</button><button class="ib" aria-label="Exercise options" data-act="bMenu" data-b=${bi}>⋯</button></div>
      <div class="bh-sub"><p class="small muted">${ssLbl}<button type="button" class="linkbtn bmus" data-act="bMus" data-b=${String(bi)} aria-label=${`${ML[ex.primary]}: show the muscles worked on the body`}>${ML[ex.primary]}</button> · <span class="u-wsnw">${planWords(d, card, ex)}</span>${nr ? '' : html` <span class="u-wsnw">@${b.inj || ((d.light || d.deload || b.light) && b.last) ? effLeastShort(rirScale(), LIGHT_RIR) : effTgt(p.rir)}</span>`}${b.inj ? html` <span class="tag red">Injury: ${injLabel(b.inj)}</span>` : ''}</p><button type="button" class="ubadge" data-act="unitOpen" data-b=${bi} aria-label=${`${ex.name}: weights in ${liftU(ex)}${kindable(ex) ? (kindOf(ex) === 'stack' ? ', on a stack' : ', on plates') : ''}. Change`}>${liftU(ex)}</button></div></div>
      ${machineLine(b.exId, bi)}${card.length === 1 ? hintPart(d, b, bi, hintSeen) : ''}${bi === bwAt ? bwWarn(b.exId, d.date) : ''}${bi === calIdx ? html`<p class="small caldue">Due for an RIR check: take one set here to failure. <button class="linkbtn tall" data-act="bCal" data-b=${bi}>Calibration Set</button> <button class="linkbtn tall" data-act="calSnooze">Not Now</button></p>` : ''}
      ${ss && partner && gk === 0 ? html`<p class="small muted u-m2-0-0">Superset with ${partner}; rest after the ${grp.length === 2 ? 'pair' : 'group'}.</p>` : ''}
      ${b.lastNote && !b.note ? html`<p class="small lnote">Your note from ${fmtDate(b.lastNote.date)}: ${b.lastNote.text}</p>` : ''}
      ${b.note ? html`<p class="small bnote" id=${`bn-${bi}`}>${b.note}</p>` : html`<p class="small bnote" id=${`bn-${bi}`} hidden></p>`}${picStrip(bi, false)}
      ${card.length === 1 ? setsPart(d, b, bi) : repeatKeyed(card, x => x.bid, line)}</section>`;
}

const LOG_HELP_ON = `RIR is reps left in the tank. At ${HARD_RIR} or less a set counts as hard; past that it's kept but not counted. Rating is optional: a set without one counts as hard. `;

const LOG_HELP =
  'W marks a warm-up: kept, not counted. Tap again for ↳, a drop set: it counts toward volume, never as a PR or target. + Drop adds one under your last ticked set; ⋯ adds a warm-up. A superset is one box: after A1 the screen moves to A2, and rest starts after the last. Change the date to log a past session.';

/* The workout's ? text. With reps in reserve off (a new install's default) it says every working set counts as hard;
   on, what RIR is. Either way it ends with the switch, by the setting's name, on a line of its own so its 44 px touch
   area spaces no line of the text. */
/** What the workout's ? says. */
function logHelp(d: Draft): Part {
  const rest = marked(
    LOG_HELP +
      (d.past
        ? ' Quick entry: no rest timer, and a set counts as done once its reps are typed.'
        : state.settings.autoDone
          ? ' Auto-mark is on: sets tick themselves when you leave the reps field.'
          : '')
  );
  const off = rirOff();
  return html`${off ? 'Every working set counts as hard. ' : marked(LOG_HELP_ON)}${rest}<br />${off ? 'To rate how many reps each set had left:' : 'Rating sets is optional:'}
    <button type="button" class="linkbtn tall" data-act="rirSwitch" data-v=${off ? 'on' : 'off'}>
      ${marked(off ? 'Turn On **Reps in Reserve**' : 'Turn Off **Reps in Reserve**')}
    </button>`;
}

/* When a workout began, in the header: its time on the day it began, and
   "yesterday" or its date after that (left open overnight, "started 9:00
   AM" would read as this morning). It is saved on the day
   it began either way. */
/** The header's words for when a workout began. */
function startedWords(t: number): string {
  const began = iso(new Date(t)),
    now = today();
  if (began === now) return new Date(t).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
  return began === addDays(now, -1) ? 'yesterday' : fmtDate(began);
}

/** The session screen: Today with a workout open, drawn as a template of the session in progress and ui. */
export function viewWorkout(d: Draft): TemplateResult {
  const hintSeen = new Set<string>();
  // Warm-ups are not counted, the same as the progress bar under it.
  const doneN = d.ex.reduce((a, b) => a + b.sets.filter(s => s.done && !s.warm).length, 0);
  const left = leftMin(d);
  const sp = sessProgress(d);
  const calIdx = d.editingId ? -1 : calDueIdx(d);
  /* The bodyweight line, once a session: on the first bodyweight lift still open (V: on every one it read as a
     wall of text). In a saved session being edited too: there it was the only place that said it, the note in a
     message having gone. */
  const cards = cardsOf(d.ex);
  const bwOn = cards.find(c => !!EX(c[0].exId).bw && !isFolded(d, c, d.ex.indexOf(c[0]))),
    bwAt = bwOn ? d.ex.indexOf(bwOn[0]) : -1;
  const letters = ssLetters(d.ex.map(b => b.plan));
  /* A workout in progress not begun yet: set up ahead, nothing ticked or entered. Begun, it began at begunAt,
     or, begun on a build that keeps no begunAt, when it was opened, as that build reads it. */
  const begun = begunIn(d);
  const notYet = !d.past && !d.editingId && !begun;
  const began = d.begunAt || (begun ? d.startedAt : null);
  const when = d.past
    ? `for ${fmtDateLong(d.date)}`
    : notYet
      ? 'not started'
      : began
        ? `started ${startedWords(began)}`
        : '';
  /* The sets done are the bar's to say once it shows (V, 2026-11-03:
     "0 sets done" beside "0 of 19" said it twice), so the line keeps when the
     workout began and the minutes left; with no sets to count it says the
     count, and before the workout has started, only that (no set can be done yet). The bar names itself to a screen
     reader. */
  const meta = sp.n
    ? html`${when ? when.charAt(0).toUpperCase() + when.slice(1) : ''}<span id="sessLeft">${left > 0 ? `${when ? ' · ' : ''}${estMin(left)} left` : ''}</span>`
    : notYet
      ? html`Not started<span id="sessLeft">${left > 0 ? ` · ${estMin(left)} left` : ''}</span>`
      : html`<span id="doneCount">${doneN}</span> <span id="doneWord">${doneN === 1 ? 'set' : 'sets'}</span> done${when ? `, ${when}` : ''}<span id="sessLeft">${left > 0 ? `, ${estMin(left)} left` : ''}</span>`;
  return html`<div class="ph"><div class="u-minw0_f1n1-auto"><p class="kick">${d.editingId ? 'Editing a Saved Session' : d.past ? 'Past Workout' : 'Session in Progress'}</p><div class="hrow"><h2 class="u-owany_minw0">${d.dayName}</h2>${helpButton('log')}<button class="btn sm u-mlauto_fnone" data-act="wkMenu" aria-label="Workout options">Workout <span aria-hidden="true">⋯</span></button></div><p class="meta">${meta}</p>${parkedHeld() ? html`<p class="small muted u-m4-0-0" id="parkedLine">Your workout in progress is set aside. It comes back when you save or discard this one.</p>` : ''}${
    sp.n
      ? html`<div class="sprog"><div class="band" role="progressbar" aria-label="Sets done" aria-valuemin="0" aria-valuemax=${sp.n} aria-valuenow=${sp.k} aria-valuetext=${`${sp.k} of ${sp.n} sets done`}><div class="fill prog" id="sessBar" style=${`width:${sp.pct}%;--pct:${sp.pct}`}></div></div><span id="sessOf" aria-hidden="true">${sp.k} of ${sp.n}</span></div>`
      : ''
  }
  ${d.past || d.editingId ? html`<div class="row lh-row">${dateField(d)}${minField(d)}</div>` : nothing}</div></div>
  ${howText('log', logHelp(d))}
  ${
    d.free
      ? html`<label class="field u-mt8">Name<input type="text" data-bind="draftName" maxlength=${LIMITS.name} .value=${fieldValue(d.dayName || '')}></label><p class="small muted u-m4-0-0">Not tied to a routine day, so your cycle stays put.</p>`
      : ''
  }
  ${d.past ? '' : readyCard(d, chkLow(d))}${bwAskCard(d)}${
    !d.ex.length
      ? html`<div class="card"><p class="small u-m0">No exercises yet. Tap + Add exercise below${d.editingId ? '' : `, or Pick for me for a suggestion based on your last ${PICK_DAYS} days,`} and log as you go.</p></div>`
      : ''
  }${repeatKeyed(
    cards,
    c => c[0].bid,
    c => cardPart(d, c, letters, hintSeen, calIdx, bwAt)
  )}<div class="row"><button class="btn u-f1" data-act="pickSession">+ Add Exercise</button>${d.editingId ? '' : html`<button class="btn" data-act="pickEx">Pick for Me</button>`}</div>${d.editingId ? '' : cardioDraftCard(d)}<label class="field u-mt12">Notes<textarea data-bind="draftNotes" maxlength=${LIMITS.note} .defaultValue=${d.notes || ''} .value=${fieldValue(d.notes || '')}></textarea></label>${picStrip(null)}
  <div class="row fin-row u-mt12"><button class="btn danger" data-act="discard">${d.editingId ? 'Cancel Edit' : 'Discard'}</button><button class="btn primary u-f1" data-act="finish" data-tip="Only sets marked done are saved; **Finish** asks about any with reps but no checkmark.">${d.editingId ? 'Save Changes' : 'Finish and Save'}</button></div>`;
}

/* ---------- drawing it again ---------- */

/* What a full draw of the page puts back (the host calls this before it
   draws the session): the effort strip closed and a fold waiting for its
   moment done now. A draw of the session in place (redraw, below) keeps
   them. */
/** Puts back what a full draw of the page resets on the session screen. */
export function workoutFullDraw(): void {
  W.needAt = null;
  W.stripAt = null;
  W.foldWait = new WeakSet();
  restFollow();
}

/** Draws the session screen again in place, where it is on screen: lit-html changes only what differs, so the field being typed in and its caret stay. */
export function drawNow(): void {
  const v = document.getElementById('view');
  const d = state.draft;
  if (!v || !d || !sessionShown()) return;
  if (drawing()) {
    queueMicrotask(drawNow);
    return;
  }
  drawScreen(v, viewWorkout(d));
  restFollow();
}
