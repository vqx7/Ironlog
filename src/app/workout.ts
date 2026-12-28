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
import { ssLetters } from './routines';
import { LIGHT_RIR, fmtDate, estMin } from './format';
import { DROP_START, LIGHTER_SET_SHARE, LIGHT_SHARE, repStep } from './formulas';
import { today, EPS, pctOf, shareWords, iso, addDays } from './util';
import { linesSaid } from './linewords';
import { needsSaid } from './askwords';
import { NOTE_ICON } from './icons';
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
  greyU,
  greyW,
  hasLoad,
  liftU,
  loadsSaid,
  planFor,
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
  notWarm,
  sessProgress,
  begunIn,
  effLeastShort,
  cardsOf,
  lineNow,
  cardOf,
  setName,
  setNo
} from './session';
import type { DraftBlock, DraftSet } from './types';
import type { ExerciseLike } from './model';
import {
  distU,
  distShow,
  rirShow,
  effTgt,
  fmtDateLong,
  loadColWord,
  machineName,
  machineSetup,
  setShort,
  setsDone,
  extrasSaid
} from './display';
import { tipButton, fieldValue, drawing, drawScreen, markup } from './view';
import type { Part } from './view';
import { marked } from './marks';
import { W, blkIdx, blkIsOpen, blkIsShut, needHere } from './workstate';
import type { Draft } from './workstate';
import {
  calDueIdx,
  leftMin,
  loadIn,
  remainMin,
  rowBlank,
  rowLoadBare,
  setDue,
  warmFolded,
  dropLine,
  rowPR,
  liftsOn,
  stepAt,
  stepTo,
  restFollow,
  extraRepAt
} from './worksets';
import { LIMITS } from './records';
import { PICK_DAYS } from './logindex';
import { NEW_MACHINE } from './model';
import { closeX } from './sheetsmisc';
import { isMain, isMissed } from './setkinds';
import { needNow, stripPart } from './workstrip';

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

/** A load of the workout with what the number covers, "50 lb per dumbbell" (rowLoadBare). */
const rowLoad = (b: DraftBlock, w: number): string => `${rowLoadBare(b, w)}${loadNote(EX(b.exId))}`;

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

/* Cardio and mobility inside a workout: saved as their own entries with it, never counted as lifting sets. The card is
   there once one is added, from the button beside "+ Exercise". */
function cardioDraftCard(d: Draft): Part {
  const list = d.cardio || [];
  if (!list.length) return '';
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
  return html`<div class="card"><h3 class="gl">Cardio and Mobility</h3>${rows}</div>`;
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
  extra: boolean,
  next: boolean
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
  const gw = s.w == null ? greyW(b, si, d.date) : null,
    more = extrasSaid(ex, s);
  /* A drop set sits under the set it drops from: set in, marked ↳
     and named in the Last column, where it has no set of its own last time. */
  return html`<div class=${`sg${nr ? ' norir' : ''} ${s.done ? 'done' : ''}${pr ? ' pr' : ''}${s.drop ? ' sgdrop' : ''}`} data-pr=${pr || nothing}><button class=${'n wbtn' + (s.drop ? ' drop' : s.warm ? ' warm' : '')} aria-label=${`${called}: a ${s.warm ? 'warm-up' : s.drop ? 'drop set' : 'working set'}. Tap to change`} data-act="setOpen" data-b=${bi} data-s=${si}>${setNo(card, b, si) ?? (s.warm ? 'W' : '↳')}</button><span class="ls" aria-label=${lt ? 'Last time ' + lt : s.drop ? 'Drop set' : 'No set last time'}>${lt ? lastText(lt) : s.drop ? 'Drop' : '–'}</span>
        <input type="text" inputmode="decimal" enterkeyhint="next" aria-label=${`${ex.name}, ${nth} load`} data-f="w" data-b=${bi} data-s=${si} class=${needHere(bi, si) ? 'need' : nothing} .value=${fieldValue(loadIn(ex, s.w))} placeholder=${gw != null ? loadIn(ex, gw) : emptyLoad(ex)}>
        <input type="text" inputmode="numeric" enterkeyhint="next" aria-label=${`${ex.name}, ${nth} ${ex.timed ? 'seconds' : 'reps'}${ex.perSide ? ' per side' : ''}${extra ? `, ${repStep(ex)} more reaches the target` : ''}`} data-f="r" data-b=${bi} data-s=${si} class=${extra ? 'more' : nothing} .value=${fieldValue(s.r == null ? '' : String(s.r))} placeholder=${ph}>${extra ? html`<span class="xrep" aria-hidden="true" style=${`--digits:${ph.length}`}>+${repStep(ex)}</span>` : nothing}
        ${nr ? '' : rirButton(s.rir, bi, si, p.rir, nth)}
        <button class=${'cbtn ' + (s.done ? 'on' : next ? 'nx' : '')} aria-label=${`${called} ${s.done && isMissed(s) ? 'missed' : 'done'}`} aria-pressed=${s.done ? 'true' : 'false'} data-act="sDone" data-b=${bi} data-s=${si}>✓</button></div>${stripIs(bi, si) ? rirStrip(bi, si, s.rir == null ? '' : String(s.rir), nth) : nothing}${more ? html`<p class="small muted sgsaid">${more}</p>` : nothing}${grayAt(bi, si) && s.done ? html`<p class="small muted sgsaid">Saved as ${s.r}${ex.timed ? 's. Held less' : ' reps. Did fewer'}? Tap the number.</p>` : nothing}`;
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

/* One lift open at a time: the one you are on (liftsOn), with its superset. The ones done and the ones ahead are a line
   each, opened by a tap, and more than one can stay open. A past workout and an edit are typed in at any order, so all
   are open there until done or folded. */
/** Whether a card is drawn folded to one row (above): by hand, or done, or not the one you are on; never one opened by hand, nor one just done whose fold waits for its moment. */
function isFolded(d: Draft, card: readonly DraftBlock[], on: ReadonlySet<DraftBlock>): boolean {
  const a = d.ex.indexOf(card[0]);
  if (blkIsShut(a, card[0])) return true;
  if (d.editingId || card.some((b, i) => blkIsOpen(a + i, b) || W.foldWait.has(b))) return false;
  return card.every(blockDone) || (!d.past && !card.some(b => on.has(b)));
}

/** The PRs among a block's sets. */
const prsIn = (d: Draft, b: DraftBlock): number => b.sets.filter((x, si) => !x.warm && rowPR(b, si, d)).length;

/** What the plan asks of a card's lift, under its name: "3 × 8-10", "1 × 5, 3 × 5", "Week 1 of 3", or that it is the first time of a plan with no max yet. */
function planWords(d: Draft, card: readonly DraftBlock[], ex: ExerciseLike): string {
  const lines = card.map(x => ({ plan: { ...x.plan, sets: x.sets.filter(isMain).length || x.plan.sets }, ln: x.ln })),
    by = card[0].ln?.all ? planFor(card[0].exId, null, d.dayId).sp?.by : undefined;
  return `${linesSaid(ex, lines, by, true)}${ex.perSide ? ' per side' : ''}`;
}

/** A lift ahead, folded: its weight and what its sets are to give, as Today's list says them (askwords.ts). */
function askedPart(d: Draft, card: readonly DraftBlock[], ex: ExerciseLike): TemplateResult {
  const [b] = card,
    load = loadsSaid(
      ex,
      card.map(x => effW(x, Math.max(0, x.sets.findIndex(isMain)), d.date))
    );
  const hurt = b.inj ? injLabel(b.inj) : '',
    need = hurt || (b.head && load ? b.head : needsSaid(card.map(x => needNow(x, ex))));
  return html`<span class="bf-v"><b>${load || b.head || 'First time'}</b>${hurt ? html`<span class="ij">${need}</span>` : need}</span>`;
}

/** What a superset's card is drawn with: the group's letter, its lifts' cards, and which of them this is. */
interface Group {
  letter: string;
  cards: DraftBlock[][];
  k: number;
}
const groupOf = (d: Draft, card: readonly DraftBlock[], letters: Readonly<Record<string, string>>): Group | null => {
  const { ss } = card[0].plan;
  if (!ss) return null;
  const cards = cardsOf(d.ex).filter(c => c[0].plan.ss === ss);
  return { letter: letters[ss], cards, k: cards.findIndex(c => c[0] === card[0]) };
};
/** The classes a superset's card has, to be drawn in one box with the others. */
const groupCls = (g: Group | null): string =>
  g ? ` ss${g.k === 0 ? ' ss-first' : ''}${g.k === g.cards.length - 1 ? ' ss-last' : ''}` : '';
/** The group's name and its rest, over its first card. */
const groupHead = (g: Group | null): Part => {
  if (!g || g.k) return '';
  const rest = Number(g.cards[g.cards.length - 1][0].plan.rest);
  return html`<p class="ssh">Superset ${g.letter} <span class="sr">One set of each${rest > 0 ? `, then rest ${rest}s` : ''}</span></p>`;
};
const groupTag = (g: Group | null): Part => (g ? html`<span class="sslbl">${g.letter}${g.k + 1}</span> ` : '');

/** An exercise folded to one row: done, its sets; ahead or part done, its plan and what it is asked. A tap opens it. */
function foldedPart(d: Draft, card: readonly DraftBlock[], g: Group | null): TemplateResult {
  const [b] = card,
    bi = d.ex.indexOf(b),
    ex = shownEx(b),
    done = card.every(blockDone),
    work = card.flatMap(x => x.sets.filter(isMain)),
    did = work.filter(x => x.done),
    prs = card.reduce((t, x) => t + prsIn(d, x), 0);
  const line = done
    ? card.map(x => setsDone(ex, x.sets)).join(', ')
    : did.length
      ? `${setsDone(ex, did)} · ${did.length} of ${work.length} sets`
      : planWords(d, card, ex);
  return html`<section class=${`block folded${groupCls(g)}`} id=${`blk-${bi}`} data-bi=${bi}>${groupHead(g)}<div class="fdr">${done ? '' : bgrip(bi, ex.name)}<button type="button" class="bfold" data-act="bOpen" data-b=${bi} aria-expanded="false" aria-label=${`${ex.name}, ${done ? `done, ${line}. Open to edit` : `${line}. Open`}`}>${done ? html`<span class="bf-ck" aria-hidden="true">✓</span>` : ''}<span class="bf-t"><b>${groupTag(g)}${ex.name}</b><span>${line}</span></span>${prs ? html`<span class="bf-pr">PR</span>` : ''}${done ? '' : askedPart(d, card, ex)}<span class="chev" aria-hidden="true"></span></button></div></section>`;
}

/* The warm-ups above a lift's first set are one line, "W 95×8, 135×5", ticked with one tap; a tap on their numbers opens
   them as rows, to change one or tick them one by one. They are rows from the start while one has no weight or reps to
   take, since a tick there would log what nobody saw. */
/** The warm-ups of a block, as one line. */
function warmLine(d: Draft, b: DraftBlock, bi: number, ex: ExerciseLike, n: number, next: boolean): TemplateResult {
  const warm = b.sets.slice(0, n),
    all = warm.every(x => x.done);
  const said = warm.map((x, i) =>
    setShort(ex, {
      w: x.w ?? greyW(b, i, d.date) ?? 0,
      r: x.r ?? greyR(b, i),
      u: x.w != null ? x.u : greyU(b, i, d.date)
    })
  );
  return html`<div class="wul"><span class="n" aria-hidden="true">W</span><button type="button" class="wt" data-act="warmOpen" data-b=${bi} aria-label=${`${ex.name}, warm-ups: ${said.join(', ')}. Change`}>${said.join(', ')}</button><button type="button" class=${`cbtn ${all ? 'on' : next ? 'nx' : ''}`} data-act="warmDone" data-b=${bi} aria-pressed=${String(all)} aria-label=${`${ex.name}, warm-ups done`}>✓</button></div>`;
}

/** A line of a lift's sets: its warm-ups, a row a set, and the change a set made to the ones after it. */
function linePart(d: Draft, card: readonly DraftBlock[], b: DraftBlock, bi: number, due: number): TemplateResult {
  const ex = shownEx(b),
    nr = !rirShow(ex),
    dup = lastDup(d, bi),
    extra = extraRepAt(d, b),
    warm = warmFolded(d, b),
    // The set to do next (`due`) has its checkmark outlined, the warm-ups' while no set is done yet.
    warmNext =
      due >= 0 && b.sets.slice(0, warm).some(x => !x.done) && !card.some(x => x.sets.some(y => y.done && notWarm(y)));
  return html`${b === card[0] ? '' : html`<div class="lsep"></div>`}${warm ? warmLine(d, b, bi, ex, warm, warmNext) : ''}${repeatKeyed(
    b.sets.slice(warm),
    x => x.rid,
    (_, i) => setRow(d, b, bi, warm + i, ex, nr, dup, warm + i === extra, !warmNext && warm + i === due)
  )}${adjLine(b, bi)}`;
}

/** The heading of a card's columns. */
function headRow(ex: ExerciseLike): TemplateResult {
  const nr = !rirShow(ex),
    side = sideTip(ex),
    word = loadColWord(ex);
  return html`<div class=${'sg head' + (nr ? ' norir' : '')}><span data-tip="Tap a set's number for its kind, partials or Remove Set">#</span><span class="lsh">Last</span><span class="lh">${word === 'Per side' ? html`<span class="lhn">Per </span>side` : word}</span><span class=${side ? 'hastip' : nothing} data-tip=${side ?? nothing}>${ex.timed ? (ex.perSide ? 'Sec/side' : 'Sec') : ex.perSide ? 'Reps/side' : 'Reps'}</span>${nr ? '' : html`<span>${effName()}</span>`}<span>Done</span></div>`;
}

/** What can be done with a lift's sets, or with a superset's under the last of its lifts open: a set or a drop set more, a set less, the rest timer; and all of them marked done, or the ones left skipped. */
function footPart(d: Draft, card: readonly DraftBlock[], g: Group | null): TemplateResult {
  const cards = g ? g.cards : [card],
    at = (lineNow(card) ?? card[card.length - 1]) as DraftBlock,
    b = d.ex.indexOf(at),
    all = cards.flat(),
    left = all.some(x => x.sets.some(s => !s.done)),
    some = all.some(x => x.sets.some(s => s.done && notWarm(s))),
    ex = shownEx(at),
    of = g ? `superset ${g.letter}` : ex.name;
  return html`<div class="foot"><span class="ss1"><button type="button" data-act="sDel" data-b=${b} aria-label=${`Remove a set of ${of}`} ?disabled=${!at.sets.length}>−</button><span aria-hidden="true">Set</span><button type="button" data-act="sAdd" data-b=${b} aria-label=${`Add a set to ${of}`}>+</button></span>${
    ex.timed || g
      ? ''
      : html`<button type="button" class="btn sm" data-act="dropAdd" data-b=${d.ex.indexOf(dropLine(card))} aria-label=${`Add a drop set to ${ex.name}`} data-tip=${`About ${pctOf(DROP_START)}% of the last working weight, in your steps. Counts as half a set and never sets a target.`}>+ Drop</button>`
  }${
    state.settings.timerMode !== 'off' && +at.plan.rest > 0 && !d.past && !d.editingId
      ? html`<button type="button" class="btn sm rest" data-act="tStart" data-b=${b} aria-label=${`Start a ${at.plan.rest} second rest`} data-tip="Start the rest timer">⏱</button>`
      : ''
  }</div>${
    left && !d.editingId
      ? html`<div class="fin2">${some ? html`<button type="button" class="btn sm skip" data-act="skipLeft" data-b=${b} aria-label=${`Skip the remaining sets of ${of}`}>Skip Remaining</button>` : ''}<button type="button" class="btn sm log" data-act="markAll" data-b=${b} aria-label=${`Mark all sets of ${of} done`}><span aria-hidden="true">✓</span>Mark All Done</button></div>`
      : ''
  }`;
}

/** What every card of a workout is drawn from. */
interface Scene {
  d: Draft;
  /** The lines you are on (liftsOn). */
  on: ReadonlySet<DraftBlock>;
  letters: Readonly<Record<string, string>>;
  /** The reasons said already, so one said in full above is short below. */
  seen: Set<string>;
  /** Where the RIR check and the bodyweight line go, by block; -1 for nowhere. */
  calAt: number;
  bwAt: number;
}

/** An exercise of the workout, open: its name, what is asked of it, and its sets, all its lines in one table. */
function openPart(sc: Scene, card: DraftBlock[], g: Group | null): TemplateResult {
  const { d, on } = sc,
    [b] = card,
    bi = d.ex.indexOf(b),
    ex = shownEx(b),
    due = d.editingId ? null : setDue(d),
    noted = !!b.note || !!b.pics?.length;
  /* The line under the name says what the plan asks of the lift: its muscle, sets and range, and effort, each kept
     whole, so one that wraps leaves nothing behind. The rest is not on it: the rest timer says it as it starts, and the
     plan is where it is set. */
  const effort = rirShow(ex)
    ? html` <span class="u-wsnw">@${b.inj || ((d.light || d.deload || b.light) && b.last) ? effLeastShort(rirScale(), LIGHT_RIR) : effTgt(b.plan.rir)}</span>`
    : '';
  // Under a superset's last lift open: what is done to its sets is for all of them.
  const lastOpen = !g || g.cards.every((c, k) => k <= g.k || isFolded(d, c, on));
  return html`<section class=${`block${groupCls(g)}`} id=${`blk-${bi}`} data-bi=${bi}>${groupHead(g)}<div class="bh">${bgrip(bi, ex.name)}<div class="bh-m"><h3 data-fit="2"><button type="button" class="nm" data-act="bFold" data-b=${bi} aria-expanded="true" aria-label=${`${ex.name}. Fold`}>${ex.name}</button>${ex.note ? html` ${tipButton(ex.note, 'About ' + ex.name)}` : ''}</h3></div>
      <div class="bh-btns"><button type="button" class=${'ib' + (noted ? ' hasnote' : '')} aria-label=${noted ? `Note on ${ex.name}: edit` : `Add a note to ${ex.name}`} data-act="bNote" data-b=${bi} data-tip="A note or a picture: a cue, a seat setting, a niggle">${markup(NOTE_ICON)}</button><button type="button" class="ib" aria-label=${`Options for ${ex.name}`} data-act="bMenu" data-b=${bi}>⋯</button></div>
      <div class="bh-sub"><p class="small muted">${groupTag(g)}<button type="button" class="linkbtn bmus" data-act="bMus" data-b=${String(bi)} aria-label=${`${ML[ex.primary]}: show the muscles worked on the body`}>${ML[ex.primary]}</button> · <span class="u-wsnw">${planWords(d, card, ex)}</span>${effort}</p><button type="button" class="ubadge" data-act="equipOpen" data-b=${bi} aria-label=${`${ex.name}: weights in ${liftU(ex)}. Weight and Equipment`}>${liftU(ex)}</button></div></div>
      ${machineLine(b.exId, bi)}${d.editingId ? '' : stripPart(d, card, sc.seen)}${bi === sc.bwAt ? bwWarn(b.exId, d.date) : ''}${bi === sc.calAt ? html`<p class="small caldue">Due for an RIR check: take one set here to failure. <button type="button" class="linkbtn tall" data-act="bCal" data-b=${bi}>Calibration Set</button> <button type="button" class="linkbtn tall" data-act="calSnooze">Not Now</button></p>` : ''}
      ${b.lastNote && !b.note ? html`<p class="small lnote">Your note from ${fmtDate(b.lastNote.date)}: ${b.lastNote.text}</p>` : ''}
      <p class="small bnote" id=${`bn-${bi}`} ?hidden=${!b.note}>${b.note}</p>${picStrip(bi, false)}
      ${headRow(ex)}${repeatKeyed(
        card,
        x => x.bid,
        (x, i) =>
          html`<div class="ln" id=${i ? `blk-${bi + i}` : nothing} data-bi=${bi + i}>${linePart(d, card, x, bi + i, due && due.b === x ? due.si : -1)}</div>`
      )}${card.map((x, i) => (on.has(x) ? stepStrip(d, x, bi + i, ex) : ''))}${lastOpen ? footPart(d, card, g) : ''}</section>`;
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
  // Warm-ups are not counted, the same as the progress bar under it.
  const doneN = d.ex.reduce((a, b) => a + b.sets.filter(s => s.done && !s.warm).length, 0);
  const left = leftMin(d);
  const sp = sessProgress(d);
  /* The bodyweight line, once a workout: on the first bodyweight lift open (V: on every one it read as a wall of text).
     In a saved workout being edited too: there it was the only place that said it, the note in a message having gone. */
  const cards = cardsOf(d.ex),
    on = d.editingId ? new Set<DraftBlock>() : liftsOn(d),
    bwOn = cards.find(c => !!EX(c[0].exId).bw && !isFolded(d, c, on));
  const sc: Scene = {
    d,
    on,
    letters: ssLetters(d.ex.map(b => b.plan)),
    seen: new Set(),
    calAt: d.editingId ? -1 : calDueIdx(d),
    bwAt: bwOn ? d.ex.indexOf(bwOn[0]) : -1
  };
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
  return html`<div class="ph"><div class="u-minw0_f1n1-auto"><p class="kick">${d.editingId ? 'Editing a Saved Workout' : d.past ? 'Past Workout' : 'Workout in Progress'}</p><div class="hrow"><h2 class="u-owany_minw0">${d.dayName}</h2><button class="btn sm u-mlauto_fnone" data-act="wkMenu" aria-label="Workout options">Workout <span aria-hidden="true">⋯</span></button></div><p class="meta">${meta}</p>${parkedHeld() ? html`<p class="small muted u-m4-0-0" id="parkedLine">Your workout in progress is set aside. It comes back when you save or discard this one.</p>` : ''}${
    sp.n
      ? html`<div class="sprog"><div class="band" role="progressbar" aria-label="Sets done" aria-valuemin="0" aria-valuemax=${sp.n} aria-valuenow=${sp.k} aria-valuetext=${`${sp.k} of ${sp.n} sets done`}><div class="fill prog" id="sessBar" style=${`width:${sp.pct}%;--pct:${sp.pct}`}></div></div><span id="sessOf" aria-hidden="true">${sp.k} of ${sp.n}</span></div>`
      : ''
  }
  ${d.past || d.editingId ? html`<div class="row lh-row">${dateField(d)}${minField(d)}</div>` : nothing}</div></div>
  ${
    d.free
      ? html`<label class="field u-mt8">Name<input type="text" data-bind="draftName" maxlength=${LIMITS.name} .value=${fieldValue(d.dayName || '')}></label><p class="small muted u-m4-0-0">Not tied to a routine day, so your cycle stays put.</p>`
      : ''
  }
  ${d.past ? '' : readyCard(d, chkLow(d))}${bwAskCard(d)}${
    !d.ex.length
      ? html`<div class="card"><p class="small u-m0">${marked(`No exercises yet. Tap **+ Exercise**${d.editingId ? '' : `, or **Pick for Me** for one based on your last ${PICK_DAYS} days`}.`)}</p></div>`
      : ''
  }${repeatKeyed(
    cards,
    c => c[0].bid,
    c => {
      const g = groupOf(d, c, sc.letters);
      return isFolded(d, c, on) ? foldedPart(d, c, g) : openPart(sc, c, g);
    }
  )}<div class="row u-mt12"><button type="button" class="btn sm" data-act="pickSession">+ Exercise</button>${d.editingId ? '' : html`<button type="button" class="btn sm" data-act="pickEx">Pick for Me</button><button type="button" class="btn sm" data-act="cDraftAdd" data-when=${doneN ? 'post' : 'pre'}>+ Cardio</button>`}</div>${d.editingId ? '' : cardioDraftCard(d)}<label class="field u-mt12">Workout Note<textarea data-bind="draftNotes" maxlength=${LIMITS.note} placeholder="Anything about today" .defaultValue=${d.notes || ''} .value=${fieldValue(d.notes || '')}></textarea></label>${picStrip(null)}
  <div class="fin3"><button type="button" class="btn danger" data-act="discard">${d.editingId ? 'Cancel Edit' : 'Discard'}</button><button type="button" class="btn primary" data-act="finish">${d.editingId ? 'Save Changes' : d.past ? 'Save Workout' : 'Complete Workout'}</button></div>`;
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
