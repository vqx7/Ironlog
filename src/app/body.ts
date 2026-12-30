/* The body on Today: weigh-ins, the tape and the height, with their taps and fields. */

import { html, nothing } from 'lit-html';
import type { TemplateResult } from 'lit-html';
import { keyed } from 'lit-html/directives/keyed.js';
import type { DirectiveResult } from 'lit-html/directive.js';
import { appU, bodyU, exName, fmtBody } from './live';
import { FT_IN, IN } from './units';
import { addDays, daysBetween, numIn, r1, today, isDate, uid } from './util';
import { LIMITS, BW_MIN_KG, BW_MAX_KG, MEAS_MAX_CM } from './records';
import { dirMark, fieldValue, section, subsection } from './view';
import { heightTxt, noLog, bwRate, bwRateSaid, LU, lenD, measAt, lenFrom } from './display';
import { state, ui } from './store';
import type { State } from './store';
import { fmtDate } from './format';
import { bodyFieldKg, BW_SHEET, bwEvery, bwLift, bwLiftDone, bwRow, weighRow } from './bwnudge';
import { BWSNOOZE_KEY, prefGet, prefSet } from './storage';
import { MEAS } from './library';
import { whtrLine } from './statsbody';
import { act } from './act';
import { rerenderKeepScroll, closeModal, confirmBox } from './page';
import { sayWith, say } from './toast';
import type { Field, Part } from './view';

/** The body card lists the newest BODY_SHOWN.weights weigh-ins and BODY_SHOWN.tape tape entries. */
const BODY_SHOWN = { weights: 5, tape: 3 } as const;
/** A height typed as one number up to HEIGHT_READ.feet in lb is feet, and under HEIGHT_READ.metres in kg is metres. */
const HEIGHT_READ = { feet: 8, metres: 3 } as const;
/** Centimetres in a metre. */
const CM_M = 100;
/* A field for a new weigh-in or tape measurement, made again when the unit
   changes: these fields keep what is typed through a draw, and a number
   typed in pounds or inches left in place under kilograms or centimetres
   would be saved as that (180 lb as 180 kg). Typed in the unit shown, it goes
   with it. */
const inUnit = (u: string, field: TemplateResult): DirectiveResult => keyed(u, field);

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
  return html`<label class="field"><span class="hastip" data-tip="Set it once. With your waist size it gives your waist-to-height ratio.">Height</span><input type="text" data-bind="height" .value=${fieldValue(
    heightTxt(state.settings.heightCm)
  )} placeholder=${appU() === 'lb' ? "e.g. 5'10" : 'e.g. 178'} autocomplete="off"></label>`;
}
/* A weigh-in, as often as Settings asks; and a first one where a lift that counts it is planned or was done, for without it
   such a lift counts the weight added alone. A card of its own under Today's, whatever Today's says: a morning weigh-in is
   two taps. Later puts it off two days. */
/** The card that asks for a bodyweight due, or nothing. */
export function bwDueCard(): Part {
  const n = bwEvery(),
    t = today(),
    z = prefGet(BWSNOOZE_KEY);
  if (!n || (z && z > t)) return nothing;
  const card = (why: string, gray?: string): TemplateResult =>
    html`<section class="card bwdue" id="bwDue"><h3>Your Bodyweight</h3><p class="small muted">${why}</p>${bwRow('bwDueVal', html`<button type="button" class="btn sm" data-act="addBW" data-in="bwDueVal">Save</button><button type="button" class="btn sm" data-act="bwLater">Later</button>`, gray)}</section>`;
  let last: (typeof state.bodyweights)[number] | null = null;
  for (const x of state.bodyweights) if (!last || x.date > last.date) last = x;
  if (last) {
    const ago = daysBetween(last.date, t),
      kg = fmtBody(last.kg);
    return ago >= n && !noLog() ? card(`Last ${kg} ${bodyU()}, ${ago} days ago.`, kg) : nothing;
  }
  const lift = bwLift();
  return lift ? card(`${exName(lift.id)}${lift.on} uses your bodyweight.`) : nothing;
}

/* The body: the latest weigh-in and the weekly change, a weigh-in
   to log, the last five, and the tape measurements. "−0 vs
   previous" read as a loss; a change that rounds to nothing says so. */
export function bodyCard(): TemplateResult {
  const bws = [...state.bodyweights].sort((a, b) => (a.date < b.date ? 1 : -1));
  const ms = [...state.measurements].sort((a, b) => (a.date < b.date ? 1 : -1)).slice(0, BODY_SHOWN.tape);
  const last = bws[0];
  const prev = bws[1];
  const bw = bwRate(),
    rate = bw && bw !== 'early' ? bwRateSaid(bw) : null;
  const t = today();
  const sub = last
    ? html`${fmtBody(last.kg)} ${bodyU()}${rate?.dir ? html` · ${dirMark(rate.dir, { plain: true })} ${rate.rate}` : nothing}`
    : 'Not logged yet';
  const chg = last && prev ? last.kg - prev.kg : null;
  const chgTxt =
    chg == null
      ? ''
      : +fmtBody(Math.abs(chg)) === 0
        ? ', same as last time'
        : `, ${chg > 0 ? '+' : '−'}${fmtBody(Math.abs(chg))} since last time`;
  const m0 = ms[0];
  return section({
    sk: 'today:body',
    key: 'body',
    title: 'Body',
    sub,
    body: html`${
      last
        ? html`<div class="body-sum"><div><div class="v">${fmtBody(last.kg)}<span class="small"> ${bodyU()}</span></div><div class="l">Latest, ${fmtDate(last.date)}${chgTxt}</div></div>${
            rate
              ? html`<div><div class="v">${dirMark(rate.dir ?? 'open', { plain: true })} ${rate.rate.replace(' a week', '')}</div><div class="l">a week, ${rate.margin}</div></div>`
              : nothing
          }</div>`
        : nothing
    }
${weighRow()}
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
  `Tape Measurements (${LU()})`,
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
/* ---------- the taps and fields ---------- */

type Tap = { dataset: DOMStringMap };
/** Tape measurements put with a day's others, in the log given: a change its caller makes inside `act`. */
function putMeas(log: State, date: string, m: Record<string, number>): void {
  const was = log.measurements.find(x => x.date === date);
  if (was) Object.assign(was, m);
  else log.measurements.push({ id: uid(), date, demo: false, ...m });
}
/** The field a tap's data-in names, or the one given. */
function field(id: string): HTMLInputElement | null {
  const el = document.getElementById(id);
  return el instanceof HTMLInputElement ? el : null;
}
/** The body's taps, each a change of the log through `act`. */
export const BODY_ACTS: Readonly<Record<string, (t: Tap) => void>> = {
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
    sayWith('bodyweightIn', { unit: to });
  },
  /* A weigh-in for today, or for the sheet's date, with the waist typed there. A grey number in the field is what Save
     takes, as everywhere in the app (not the last weight shown and then refused). One weigh-in a date: a second replaces
     it. A waist goes with that day's tape measurements. */
  addBW(t) {
    const inp = field(t.dataset['in'] || 'bwVal');
    const text = inp ? inp.value || inp.dataset['grey'] || '' : '';
    const v = numIn(text);
    const sheet = ui.modal?.kind === 'bw',
      at = sheet ? field(BW_SHEET.date)?.value : null;
    const date = at && isDate(at) && at <= today() ? at : today();
    const waistV = sheet ? numIn(field(BW_SHEET.waist)?.value ?? '') : null,
      waist = waistV != null && waistV > 0 ? lenFrom(waistV) : null;
    if ((v == null || v <= 0) && (waist == null || (inp && inp.value))) {
      say('enterBodyweight');
      return;
    }
    if (waist != null && !(waist <= MEAS_MAX_CM)) {
      sayWith('tooLarge', { what: 'Waist' });
      return;
    }
    const kg = v == null || v <= 0 ? null : bodyFieldKg((inp && inp.id) || '', text);
    if (v != null && v > 0 && (kg == null || kg < BW_MIN_KG || kg > BW_MAX_KG)) {
      sayWith('bodyweightRange', { least: fmtBody(BW_MIN_KG), most: `${fmtBody(BW_MAX_KG)} ${bodyU()}` });
      return;
    }
    ui.bwKept = undefined;
    // A second weigh-in on a day takes the first one's place, and says so with the way back.
    const was = kg != null && state.bodyweights.some(b => b.date === date),
      // The first one counts for the bodyweight lifts done before it too (setread.ts tonnageIn).
      back = kg != null && !state.bodyweights.length && bwLiftDone(date);
    act(
      () => {
        if (kg != null) {
          state.bodyweights = state.bodyweights.filter(b => b.date !== date);
          state.bodyweights.push({ id: uid(), date, kg, demo: false });
        }
        if (waist != null) putMeas(state, date, { waist });
      },
      { undo: was || kg == null }
    );
    // The fields are kept between draws now (lit-html): the weigh-in logged leaves them as a fresh card shows them.
    if (inp) inp.value = '';
    // Saved from the bodyweight sheet: the sheet has done its job.
    if (sheet) closeModal();
    rerenderKeepScroll();
    say(was ? 'bodyweightReplaced' : kg == null ? 'measurementsSaved' : back ? 'bodyweightFirst' : 'bodyweightLogged');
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
      `${fmtDate(x.date)}: ${fmtBody(x.kg)} ${bodyU()}. You can **Undo** it right after.`,
      'Delete',
      () => {
        act(
          () => {
            state.bodyweights = state.bodyweights.filter(b => b.id !== id);
          },
          { undo: true }
        );
        rerenderKeepScroll();
        say('entryDeleted');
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
          sayWith('tooLarge', { what: lab });
          return;
        }
        m[k] = cm;
        any = true;
      }
    }
    if (!any) {
      say('enterMeasurement');
      return;
    }
    const date = today();
    act(() => putMeas(state, date, m), { undo: true });
    for (const [k] of MEAS) {
      const inp = field('ms_' + k);
      if (inp) inp.value = '';
    }
    rerenderKeepScroll();
    say('measurementsSaved');
  },
  delMeas(t) {
    const id = t.dataset['id'];
    const x = state.measurements.find(m => m.id === id);
    if (!x) return;
    confirmBox(
      'Delete measurements?',
      `Your tape measurements from ${fmtDate(x.date)}. You can **Undo** it right after.`,
      'Delete',
      () => {
        act(
          () => {
            state.measurements = state.measurements.filter(m => m.id !== id);
          },
          { undo: true }
        );
        rerenderKeepScroll();
        say('entryDeleted');
      },
      true
    );
  }
};
/** Fields kept by data-bind: the height (Tape measurements). */
export const BODY_BINDS: Readonly<Record<string, (t: Field) => void>> = {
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
      say(appU() === 'lb' ? 'heightLb' : 'heightCm');
      return;
    }
    act(
      () => {
        state.settings.heightCm = cm;
      },
      { core: true }
    );
    rerenderKeepScroll();
    sayWith('heightSet', { height: heightTxt(cm) });
  }
};
