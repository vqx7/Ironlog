/* The import sheet: the first step (a file or pasted text), the columns of a table that does not name
   them, and the preview of what would be saved. It is drawn fresh on every
   draw: its lists of choices are rebuilt as
   each name's exercise changes (a name moves between "Check these" and
   "matched"), and a select kept from one draw to the next could keep a
   choice made for another name. */

import { html, nothing } from 'lit-html';
import type { TemplateResult } from 'lit-html';
import { keyed } from 'lit-html/directives/keyed.js';
import { APP_NAME } from './config';
import { andList, count, today } from './util';
import { CARDIOL, MUSCLES } from './library';
import { IMP_MAX_ROWS } from './importing';
import { fmtDate } from './format';
import { activeRoutine, bodyU, EX, exName, fmtBody } from './live';
import { state } from './store';
import type { ImpInputModal, ImpPreviewModal } from './modals';
import type { Bodyweight } from './types';
import { distShow, distU, setShort } from './display';
import { closeX } from './sheetsmisc';
import { impBuild, impMatch } from './importflow';

/** A name matched this well or better, to the exercise picked, is listed under "matched" rather than "Check these". */
const SURE_AT = 0.85;
/** Sessions "What Was Read" lists, and the cardio entries the preview names. */
const SHOWN = { sessions: 40, cardio: 3, bad: 8, odd: 4 } as const;
/** The characters of a column's name in the column picker. */
const COL_CHARS = 30;

let draws = 0;

/** The sheet's frame: its title and close, around a scrolling body. */
const frame = (t: string, body: TemplateResult) =>
  html`<div class="sheet fixed" role="dialog" aria-modal="true" aria-labelledby="impH"><div class="sheet-h"><h3 id="impH">${t}</h3>${closeX()}</div><div class="sheet-scroll">${body}</div></div>`;

/** What the first step's tip says can be imported. */
const WHAT_TIP = `Notes: a date on its own line, then an exercise a line with its sets, like 185x8, 185x7, or 3x10 @ 120, and your weight, like bodyweight 182. A spreadsheet: a file or pasted cells, sets or weigh-ins. Another app: its CSV export. Handwriting: in Photos, press and hold it, tap Copy, and paste. ${APP_NAME}'s backup restores your whole log.`;

function inputStep(m: ImpInputModal): TemplateResult {
  return frame(
    'Import Workouts',
    html`<p class="small muted u-m0-0-8">Notes, a spreadsheet, or another app's export. You check it before it is saved.</p>
    <label class="btn primary fullw u-posrel">Choose a File<input type="file" id="impFile" accept=".csv,.tsv,.txt,.xlsx,.json,text/csv,text/plain,application/json" class="u-posabs_w1_h1_o0"></label>
    <p class="small muted u-m10-0-4">or paste it</p>
    <textarea id="impText" aria-label="Paste your log" class="u-minh160_fs14" placeholder=${'Sep 20\nBench press 185x8, 185x7, 185x6\nLat pulldown 3x10 @ 120'}>${m.text || ''}</textarea>
    ${m.err ? html`<p class="small u-cred_m8-0-0">${m.err}</p>` : nothing}
    <button class="btn fullw u-mt10" data-act="impRead">Read It</button>
    <button class="btn fullw u-mt6" data-act="mCancel">Cancel</button>
    <p class="small muted hastip u-m10-0-0" data-tip=${WHAT_TIP}>What can I import?</p>`
  );
}

function mapStep(m: ImpPreviewModal): TemplateResult {
  const tab = m.tab;
  const head = (tab && tab.rows[0]) || [];
  const opt = (f: string, label: string, need?: boolean) =>
    html`<label class="field">${label}${need ? '' : html` <span class="muted">Optional</span>`}<select data-mapf=${f}><option value="">None</option>${head.map(
      (h, i) =>
        html`<option value=${String(i)} ?selected=${!!tab && tab.map[f] === i}>${String(h || 'Column ' + (i + 1)).slice(0, COL_CHARS)}</option>`
    )}</select></label>`;
  return frame(
    'Which column is which?',
    html`<p class="small muted u-m0-0-8">The first row is read as column names.</p>${opt('date', 'Date', true)}${opt('ex', 'Exercise', true)}${opt('w', 'Weight, none if bodyweight only')}${opt('r', 'Reps', true)}${opt('sets', 'Sets')}${opt('rir', 'RIR')}${opt('name', 'Workout name')}${opt('bw', 'Bodyweight')}
      <button class="btn primary fullw u-mt10" data-act="impMapDone">Continue</button>
      <button class="btn fullw u-mt6" data-act="mCancel">Cancel</button>`
  );
}

function previewStep(m: ImpPreviewModal): TemplateResult {
  const r = m.res;
  const b = impBuild(m);
  const nSets = b.sessions.reduce((a, x) => a + x.ex.reduce((c, e) => c + e.sets.length, 0), 0);
  const dates = b.sessions.map(x => x.date).sort();
  const names = Object.keys(m.pick);
  const lib = state.exercises.filter(e => !e.archived).sort((x, y) => x.name.localeCompare(y.name));
  const row = (n: string) => {
    const c = impMatch(n);
    const top = new Set(c.map(x => x.id));
    const v = m.pick[n];
    const g = m.guess[n];
    return html`<div class="imp-ex"><div class="imp-n">${n}</div><select data-imppick=${n} aria-label=${`${n} is`}><option value="new" ?selected=${v === 'new'}>New Exercise</option>${c.map(
      x => html`<option value=${x.id} ?selected=${v === x.id}>${exName(x.id)}</option>`
    )}<option disabled>──────</option>${lib
      .filter(e => !top.has(e.id))
      .map(e => html`<option value=${e.id} ?selected=${v === e.id}>${e.name}</option>`)}</select>
    ${v === 'new' ? html`<select data-impmus=${n} aria-label=${`Main muscle for ${n}`}>${MUSCLES.map(([k, l]) => html`<option value=${k} ?selected=${!!g && g.primary === k}>${l}</option>`)}</select>` : nothing}</div>`;
  };
  const unsure = names.filter(n => {
    const c0 = impMatch(n)[0];
    return m.pick[n] === 'new' || !c0 || c0.id !== m.pick[n] || c0.sc < SURE_AT;
  });
  const sure = names.filter(n => !unsure.includes(n));
  const noDate = [...r.sessions, ...(r.weighIns || [])].some(x => !x.date);
  const w0 = b.weighIns[0],
    wN = b.weighIns[b.weighIns.length - 1];
  const weighed = (x: Bodyweight) => `${fmtDate(x.date)} at ${fmtBody(x.kg)} ${bodyU()}`;
  const dayName = (id: string) => b.days.get(id)?.name;
  const nUnread = r.unreadN || (r.unread && r.unread.length) || 0;
  const date0 = dates[0],
    dateN = dates[dates.length - 1];
  return frame(
    'Check the import',
    html`${
      r.sessions.length || !r.weighIns?.length
        ? html`<div class="kpis"><div class="kpi"><div class="v">${b.sessions.length}</div><div class="l">${b.sessions.length === 1 ? 'workout' : 'workouts'}</div></div><div class="kpi"><div class="v">${nSets}</div><div class="l">${nSets === 1 ? 'set' : 'sets'}</div></div><div class="kpi"><div class="v">${names.length}</div><div class="l">${names.length === 1 ? 'exercise' : 'exercises'}</div></div></div>`
        : nothing
    }
  ${date0 ? html`<p class="small muted u-m6-0-0">${fmtDate(date0)}${dates.length > 1 && dateN ? ' to ' + fmtDate(dateN) : ''}</p>` : nothing}
  ${b.dup ? html`<p class="small u-m6-0-0">${b.dup} already in your log, skipped.</p>` : nothing}
  <div class="u-mt10"><p class="small muted u-m0-0-6_fw600">Weights in the File</p><div class="ob-units">${(
    ['lb', 'kg'] as const
  ).map(
    k =>
      html`<button class=${'chip ' + (m.unit === k ? 'on' : '')} data-act="impUnit" data-v=${k} aria-pressed=${String(m.unit === k)}>${k}</button>`
  )}</div>${
    m.unitKnown
      ? nothing
      : html`<p class="small muted u-m4-0-0">${r.mixed ? 'It names both kg and lb. A line with neither is read in the unit picked here; check this.' : 'It does not say which; check this.'}</p>`
  }</div>
  ${
    b.days.size
      ? html`<div class="u-mt10" id="impDays"><p class="small muted u-m0-0-6_fw600">Days of Your Routine</p><p class="small u-m0-0-8">${b.days.size} of ${count(b.sessions.length, 'workout')} match${b.days.size === 1 ? 'es' : ''} a day of ${activeRoutine().name}.</p><div class="ob-units">${(
          [
            ['1', 'Add to Those Days'],
            ['0', 'Keep as Freestyle']
          ] as const
        ).map(
          ([v, l]) =>
            html`<button class=${'chip ' + (m.join === (v === '1') ? 'on' : '')} data-act="impJoin" data-v=${v} aria-pressed=${String(m.join === (v === '1'))}>${l}</button>`
        )}</div></div>`
      : nothing
  }
  ${noDate ? html`<label class="field u-mt10">No date found. Log it on<input type="date" data-impdate value=${m.date} max=${today()}></label>` : nothing}
  ${unsure.length ? html`<p class="small u-m12-0-4_fw650">Check these exercises</p>${unsure.map(row)}` : nothing}
  ${sure.length ? html`<details class="subsec u-mt8"><summary>${sure.length} matched</summary>${sure.map(row)}</details>` : nothing}
  ${nUnread ? html`<details class="subsec u-mt8"><summary>${nUnread} line${nUnread === 1 ? '' : 's'} not understood</summary><ul class="small u-m6-0-0_pl18">${(r.unread || []).map(l => html`<li>${l}</li>`)}</ul></details>` : nothing}
  ${r.skipped ? html`<p class="small muted u-m6-0-0">${r.skipped} row${r.skipped === 1 ? '' : 's'} without an exercise, date, or reps were skipped.</p>` : nothing}${
    b.cardio.length
      ? html`<p class="small u-m6-0-0">Cardio: ${b.cardio.length} entr${b.cardio.length === 1 ? 'y' : 'ies'} (${andList(
          b.cardio
            .slice(0, SHOWN.cardio)
            .map(
              c =>
                `${String(CARDIOL[c.kind]).toLowerCase()} ${fmtDate(c.date)}, ${c.min} min${c.dist ? `, ${distShow(c.dist)} ${distU()}` : ''}`
            ),
          SHOWN.cardio
        )}${b.cardio.length > SHOWN.cardio ? ', and more' : ''}). Distances are read in ${m.unit === 'kg' ? 'km' : 'miles'}, with the unit above.</p>`
      : nothing
  }${b.cardioNoTime ? html`<p class="small muted u-m6-0-0">${b.cardioNoTime} cardio entr${b.cardioNoTime === 1 ? 'y' : 'ies'} without a time left out: minutes are needed.</p>` : nothing}
  ${w0 && wN ? html`<p class="small u-m6-0-0" id="impWeighIns">${count(b.weighIns.length, 'weigh-in')}: ${weighed(w0)}${wN === w0 ? '' : ` to ${weighed(wN)}`}.</p>` : nothing}
  ${b.weighInsHad ? html`<p class="small muted u-m6-0-0">${count(b.weighInsHad, 'weigh-in')} skipped: your log has one ${b.weighInsHad === 1 ? 'that day' : 'on those days'}.</p>` : nothing}
  ${b.weighInsOff ? html`<p class="small u-m6-0-0_cyellow">${count(b.weighInsOff, 'weigh-in')} left out: the weight or the date can't be right. Check the unit.</p>` : nothing}
  ${b.bad.length ? html`<p class="small u-m6-0-0_cyellow">Not imported, no weight given: ${andList(b.bad, SHOWN.bad)}. Write the load in, like 3x10 @ 60, and read it again.</p>` : nothing}
  ${b.odd.length ? html`<p class="small u-m6-0-0_cyellow" id="impOdd">Check these, they look misread: ${andList(b.odd, SHOWN.odd)}. Fix the line and read it again if they are wrong.</p>` : nothing}
  ${b.timedOff ? html`<p class="small u-m6-0-0_cyellow">${b.timedOff} timed set${b.timedOff === 1 ? ' was' : 's were'} left out: the exercise chosen counts reps. Pick a timed one to keep them.</p>` : nothing}
  ${r.cut ? html`<p class="small u-m6-0-0_cyellow">Only the first ${IMP_MAX_ROWS.toLocaleString()} rows were read. Split the file to import the rest.</p>` : nothing}
  ${
    b.sessions.length
      ? html`<details class="subsec u-mt8" id="impRead"><summary>What Was Read</summary>${b.sessions
          .slice(0, SHOWN.sessions)
          .map(
            x =>
              html`<p class="small u-m8-0n2_fw650">${fmtDate(x.date)}${x.dayName && x.dayName !== 'Imported' ? ' · ' + x.dayName : ''}${m.join && dayName(x.id) && dayName(x.id) !== x.dayName ? `, on ${dayName(x.id)}` : ''}</p>${x.ex.map(
                e => {
                  const known = EX(e.exId);
                  const exo =
                    known.id === e.exId && !known.archived ? known : b.newEx.find(n => n.id === e.exId) || known;
                  return html`<p class="small muted u-m0">${exo.name}: ${e.sets.map(q => (q.warm ? 'W ' : q.drop ? 'D ' : '') + setShort(exo, { w: q.w, r: q.r, u: q.u })).join(', ')}</p>`;
                }
              )}`
          )}${b.sessions.length > SHOWN.sessions ? html`<p class="small muted">and ${b.sessions.length - SHOWN.sessions} more</p>` : nothing}</details>`
      : nothing
  }
  <button class="btn primary fullw u-mt12" data-act="impGo" ?disabled=${!(b.sessions.length || b.cardio.length || b.weighIns.length)}>Import ${andList(
    [
      b.sessions.length || !(b.cardio.length || b.weighIns.length) ? count(b.sessions.length, 'Workout') : '',
      b.cardio.length ? `${b.cardio.length} Cardio` : '',
      b.weighIns.length ? count(b.weighIns.length, 'Weigh-In') : ''
    ]
  )}</button>
  <button class="btn fullw u-mt6" data-act="mCancel">Cancel</button>`
  );
}

/** The import sheet, drawn fresh. */
export function impSheet(m: ImpInputModal | ImpPreviewModal): TemplateResult {
  const body = m.step === 'input' ? inputStep(m) : m.res.needMap ? mapStep(m) : previewStep(m);
  return html`${keyed(++draws, body)}`;
}
