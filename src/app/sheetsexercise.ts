/* The sheets of an exercise in the library: the editor,
   new or saved, the muscles it works, flat or in 3D, and its history from
   inside a session with the trend line. Each is drawn by
   lit-html and answered by the editor's actions and listeners by their
   data-act and data-ebind (actspick.ts and events.ts). The editor is drawn again
   in place as its fields change (a helper muscle, bodyweight, timed, the
   equipment), so what is typed stays; so its labels' tips are drawn with
   the labels (labelTip), not added by the page's tip pass, which would
   leave a redrawn label's tip as it first was. */

import { html, svg } from 'lit-html';
import { LIMITS } from './records';
import type { TemplateResult } from 'lit-html';
import { EQUIP, ML, MUSCLES, autoCompound, isCompound } from './library';
import { allTimeBests, barKg, EX, fmtWOf, IDX, liftRead, liftU } from './live';
import { LOAD_MODES, loadNote, loadWords } from './loads';
import { lighter, sameRR } from './formulas';
import { fmtDate, repSpan } from './format';
import { bestSet, fmtE, setShort, setStr, topSetPt } from './display';
import { sessionTag, sessionWord } from './analytics';
import { PLATE_MODES } from './gym';
import { platesMode } from './library';
import { B3, exBodyFlat, exMusLegend, exMusParts, exMusWords, mapView } from './map';
import { state, ui } from './store';
import { holoLine, labelTip, tipButton } from './view';
import { closeX } from './sheetsmisc';
import { howToLink } from './sheetslift';
import type { ExEditSheet, Modal } from './modals';
import { rirOff } from './effort';

/** What Save says when a new exercise goes straight into what the picker was adding to. */
const SAVE_INTO: Readonly<Record<string, string>> = {
  addBlock: 'Create and Add to Session',
  addDay: 'Create and add to day',
  swapBlock: 'Create and swap in',
  swapItem: 'Create and swap in'
};

/** Whether a saved exercise has sets in the log (a change to how its numbers read would reread them). */
const logged = (m: ExEditSheet): boolean => !m.isNew && state.sessions.some(s => s.ex.some(b => b.exId === m.e.id));

/** The exercise editor. */
export function exEditSheet(m: ExEditSheet): TemplateResult {
  const e = m.e;
  const has = logged(m);
  const loadField = (): TemplateResult | string => {
    if (e.bw) return '';
    const def = loadWords({
      id: e.id,
      name: e.name,
      primary: e.primary,
      secondary: e.secondary,
      equip: e.equip,
      bw: e.bw,
      archived: e.archived,
      assist: e.assist || undefined
    });
    return html`<label class="field">${labelTip('lt-ex-load', 'Weight Is Entered As', 'What the number you type means. Estimates and targets stay in this frame; weight lifted counts both dumbbells or both sides.' + (has ? ' Changing it does not convert sets already logged.' : '') + (e.machineKind ? ' Set here, it holds on every machine of this lift.' : ''))}<select data-ebind="load" aria-labelledby="lt-ex-load"><option value="auto" ?selected=${!e.load}>Default for this equipment: ${def}</option>${LOAD_MODES.map(([k, l]) => html`<option value=${k} ?selected=${e.load === k}>${l}</option>`)}</select></label>`;
  };
  const save =
    m.isNew && m.back && m.back.kind === 'picker' ? SAVE_INTO[m.back.mode || ''] || 'Save Exercise' : 'Save Exercise';
  return html`<div class="sheet" role="dialog" aria-modal="true"><div class="sheet-h"><h3>${m.isNew ? 'New Exercise' : 'Edit Exercise'}</h3>${closeX()}</div><div class="stack">
    <label class="field">Name<input type="text" data-ebind="name" maxlength=${LIMITS.exName} value=${e.name}></label>
    <div class="grid2"><label class="field">Primary Muscle<select data-ebind="primary">${e.primary ? '' : html`<option value="" selected disabled>Pick one</option>`}${MUSCLES.map(([k, l]) => html`<option value=${k} ?selected=${e.primary === k}>${l}</option>`)}</select></label>
    <label class="field">Equipment<select data-ebind="equip">${EQUIP.map(([k, l]) => html`<option value=${k} ?selected=${e.equip === k}>${l}</option>`)}</select></label></div>
    <label class="field"><span>Movement</span> ${tipButton('Compound: a press, row, pull-up, squat, or hinge. Isolation: one joint, like a curl or raise. It sets the load step (about 2.5% on compounds, 5% on isolation), setup time in estimates, the RIR calibration group, and what **Short on Time** keeps.', 'About movement')}<select data-ebind="kind"><option value="" ?selected=${!e.kind}>Automatic (${autoCompound({ name: e.name, primary: e.primary, timed: e.timed || undefined }) ? 'compound' : 'isolation'})</option><option value="compound" ?selected=${e.kind === 'compound'}>Compound</option><option value="iso" ?selected=${e.kind === 'iso'}>Isolation</option></select></label>
    ${loadField()}
    <div><p class="small muted">Helper Muscles (Count as Half a Set)</p><div class="chips">${MUSCLES.filter(([k]) => k !== e.primary).map(([k, l]) => html`<button class=${'chip ' + (e.secondary.includes(k) ? 'on' : '')} data-act="secToggle" data-m=${k}>${l}</button>`)}</div></div>
    ${MUSCLES.some(([k]) => k === e.primary) ? html`<div class="exbody"><button type="button" class="linkbtn tall" data-act="exBodyTog" aria-expanded=${String(!!ui.exBody)}>${ui.exBody ? 'Hide Body' : 'Show on Body'}</button>${ui.exBody ? html`${exBodyFlat(e, true)}${exMusLegend(e)}` : ''}</div>` : ''}
    <label class="check-inline"><input type="checkbox" data-ebind="bw" aria-labelledby="lt-ex-bw" ?checked=${!!e.bw}>${labelTip('lt-ex-bw', 'Bodyweight Exercise', 'Log only what you add (0 for bodyweight). Your logged bodyweight is added for estimates and weight lifted.')}</label>
    ${e.bw ? html`<label class="check-inline"><input type="checkbox" data-ebind="assist" aria-labelledby="lt-ex-assist" ?checked=${!!e.assist}>${labelTip('lt-ex-assist', 'Assisted (A Machine Takes Weight Off)', 'For an assisted machine: type the help it gives; less help is progress.')}</label>` : ''}
    ${e.bw ? html`<label class="field">${labelTip('lt-ex-bwfRaw', 'Share of Bodyweight Moved (%)', 'Measured only for push-ups (64%, force plates). Pull-ups and dips count all of it; the rest are segment-mass estimates.')}<input type="text" inputmode="numeric" data-ebind="bwfRaw" aria-labelledby="lt-ex-bwfRaw" value=${e.bwfRaw || ''}></label>` : ''}
    <label class="check-inline"><input type="checkbox" data-ebind="perSide" aria-labelledby="lt-ex-perSide" ?checked=${!!e.perSide}>${labelTip('lt-ex-perSide', 'One Side at a Time (Reps per Side)', 'Reps are logged for one side. One set still counts as one set; weight lifted counts both sides.')}</label>
    <label class="check-inline"><input type="checkbox" data-ebind="timed" aria-labelledby="lt-ex-timed" ?checked=${!!e.timed}>${labelTip('lt-ex-timed', 'Timed Hold (Log Seconds)', has ? 'This exercise has logged sets: switching changes how those numbers read.' : 'The reps column holds seconds.')}</label>
    <details class="more" ?open=${!m.back || !!m.moreOpen}><summary>More Options<span class="small muted">less common, load step, plates, heaviest, notes</span></summary><div class="stack">
    <label class="check-inline"><input type="checkbox" data-ebind="rare" ?checked=${!!e.rare}>Mark as Less Common</label>
    <div class="grid2"><label class="field">${labelTip('lt-ex-incRaw', `Load Step (${liftU(e)})`, "The smallest jump on this lift, everywhere. Increases are whole steps of it, about 2.5% of the load on compounds and 5% on isolation. Blank uses **Your Gym**'s step, or the equipment's usual one.")}<input type="text" inputmode="decimal" data-ebind="incRaw" aria-labelledby="lt-ex-incRaw" value=${e.incRaw} placeholder="Usual step"></label>
    <label class="field">${labelTip('lt-ex-plates', 'Plate Helper', "How plates go on. With your plates in **Your Gym**, it sets the lift's step and a barbell's loads.")}<select data-ebind="plates" aria-labelledby="lt-ex-plates">${PLATE_MODES.map(([k, l]) => html`<option value=${k} ?selected=${(e.plates || 'auto') === k}>${l}</option>`)}</select></label></div>
    ${platesMode(e) === 'bar' ? html`<label class="field">${labelTip('lt-ex-barRaw', `Bar for This Lift (${liftU(e)})`, 'A trap bar, EZ bar, or any bar other than the one in **Settings**. Suggested loads on this lift are this bar and the plates on hand, and a deload never goes under it.')}<input type="text" inputmode="decimal" data-ebind="barRaw" aria-labelledby="lt-ex-barRaw" value=${e.barRaw || ''} placeholder=${`Settings bar, ${fmtWOf(e, barKg())}`}></label>` : ''}
    <label class="field">${labelTip('lt-ex-maxRaw', `Heaviest Available (${liftU(e)}${e.bw ? ', Added' : ''})`, 'The top of the stack or the biggest dumbbell. At that load, targets move to more reps and then harder reps, and the lift is not called stalled.')}<input type="text" inputmode="decimal" data-ebind="maxRaw" aria-labelledby="lt-ex-maxRaw" value=${e.maxRaw || ''} placeholder="No limit"></label>
    <label class="field">Notes and Cues<textarea data-ebind="note" maxlength=${LIMITS.note}>${e.note || ''}</textarea></label></div></details>
    <div class="row"><button class="btn primary" data-act="exSave">${save}</button><button class="btn" data-act=${m.back ? 'exBack' : 'mClose'}>${m.back ? 'Back' : 'Cancel'}</button></div>${m.isNew ? '' : html`<button type="button" class="btn fullw u-mt6" data-act="varOpen">Make a Variation</button>`}${m.isNew ? '' : howToLink(e)}${!m.isNew && e.custom && !window.claude ? html`<button class="linkbtn u-minh44" data-act="exSuggest" data-tip="Your exercises are only in your log. This sends it to the app's owner, who can add it to the library for everyone.">Suggest for the Library</button>` : ''}</div></div>`;
}

/* Make a Variation (item 147; V 2026-12-21: "Separate" picked when it opens, no overexplaining): a name, starting from
   the lift's, and how it counts, each choice in one short line. In a workout it is made and swapped in; from Edit
   Exercise it is made and saved. A variation that counts with a lift opens here to be renamed: what it counts with is
   said, not changed, since its workouts are that lift's. */
/** The Make a Variation sheet, or a counted variation's own (above). */
export function variationSheet(m: Extract<Modal, { kind: 'variation' }>): TemplateResult {
  const o = EX(m.exId);
  const choice = (v: 'with' | 'own', head: string, sub: string): TemplateResult => {
    const on = v === 'with' ? m.with : !m.with;
    return html`<button type="button" class=${'mcrow' + (on ? ' on' : '')} data-act="varKind" data-v=${v} aria-pressed=${String(on)}><span class="mcdot"></span><span class="mcl"><b>${head}</b><span class="mcsub">${sub}</span></span></button>`;
  };
  const main = m.edit ? 'Save' : m.b != null ? 'Make and Swap In' : 'Make Variation';
  return html`<div class="sheet" role="dialog" aria-modal="true"><div class="sheet-h"><h3>${m.edit ? 'Edit Variation' : 'Make a Variation'}</h3>${closeX()}</div>
    <label class="field">Name<input type="text" id="varName" maxlength=${LIMITS.exName} autocomplete="off" .value=${m.name} enterkeyhint="done"></label>
    ${
      m.edit
        ? html`<p class="small u-mt10"><b>Counts With ${o.name}</b><br><span class="muted">Same history, targets and PRs</span></p>`
        : html`<div class="mclist u-mt10">${choice('with', `Counts With ${o.name}`, 'Same history, targets and PRs')}${choice('own', 'Separate', 'Own history, targets and PRs')}</div>`
    }
    <div class="row u-mt10"><button class="btn primary" data-act="varMake">${main}</button><button class="btn" data-act="varBack">Cancel</button></div></div>`;
}

/* The 3D body is mounted by the sheet host once the sheet is drawn (its
   #bm3dx); the lift's muscles are set for it here, and the turn it had on
   the map kept to restore when the sheet closes. */
/** The muscles a lift works: in words, on the flat figures or the 3D body, and the legend. */
export function exMusSheet(m: { exId: string }): TemplateResult {
  const e = EX(m.exId);
  const v3 = mapView() === '3d';
  const pm = exMusParts(e);
  B3.ex = { main: pm.main, help: pm.help };
  if (B3.yawKeep == null) B3.yawKeep = B3.yaw;
  return html`<div class="sheet exmus" role="dialog" aria-modal="true" aria-labelledby="exMusH"><div class="sheet-h"><h3 id="exMusH">Muscles: ${e.name}</h3>${closeX()}</div>
    ${exMusWords(e)}
    <div class="seg u-mt8" role="group" aria-label="View"><button class=${'chip ' + (v3 ? '' : 'on')} data-act="mapView" data-v="flat" aria-pressed=${String(!v3)}>Flat</button><button class=${'chip ' + (v3 ? 'on' : '')} data-act="mapView" data-v="3d" aria-pressed=${String(v3)}>3D</button></div>
    ${v3 ? html`<div class="bm3d" id="bm3dx"><div class="bm3d-stage" role="img" aria-label=${`3D body with ${ML[pm.main] || pm.main} lit${pm.help.length ? ', helpers lighter' : ''}. Drag sideways to turn it.`}></div><p class="bm3d-msg small muted" hidden></p><div class="seg bm3d-turn" role="group" aria-label="Turn the body"><button class="chip" data-act="map3dTurn" data-v="0">Front</button><button class="chip" data-act="map3dTurn" data-v="1">Side</button><button class="chip" data-act="map3dTurn" data-v="2">Back</button></div></div>` : exBodyFlat(e)}
    ${exMusLegend(e)}</div>`;
}

/** A lift's trend line reads its last three full sessions in its usual range. */
const TREND_SESSIONS = 3;

/* The sessions the trend reads (a deload or lighter day in the list would
   read as a drop; one short of its usual is in), in the trend's range, so a heavy and a light day are not read as one line, and
   since a new machine or gym (liftRead). The word follows the lift's
   trend when it has one (not "67.5 → 69.7 → 69.7 · up" from its last three
   sessions for a press flat for 7 weeks), says nothing with no trend yet
   (under 3 sessions over 2 weeks: not "· up" from three sessions in a
   week), covers the trend's weeks, not just the three numbers shown (not
   "252 → 249 → 252 · up"), and
   says nothing for a lift weeks off. Isolation lifts show their top sets,
   not a 1RM. */
/** The trend line of a lift's history: its Est. 1RM or top sets over its last full sessions, and which way they go. */
export function liftTrend(exId: string): TemplateResult | string {
  const ex = EX(exId);
  const st = IDX().exStats[exId];
  const exps = liftRead(exId)
    .filter(x => x.tv != null && !lighter(x) && (!st || sameRR(x.rr, st.rr)))
    .slice(-TREND_SESSIONS);
  if (exps.length < 2) return '';
  const ow =
    st && st.spanW ? ` over ${st.spanW} weeks${st.rrIn ? ` in the ${repSpan(st.rrIn[0], st.rrIn[1])} range` : ''}` : '';
  const dir =
    st && st.fresh && st.pct != null
      ? st.moving
        ? `up${ow}`
        : st.falling
          ? `down${ow}`
          : st.holdRR && (st.holdRR.length || st.quietRR.length)
            ? `down${ow}`
            : st.pLo != null && st.pLo > 0
              ? `slowly up${ow}`
              : st.pHi != null && st.pHi < 0
                ? `slowly down${ow}`
                : `no clear change over ${st.spanW || 2} weeks`
      : '';
  /* The estimates only where their change points the way the word does, as Stats says a lift's change (liftChange): a
     lift moving by its load step reads a lower estimate after it, so it shows what was lifted, its top sets. */
  const e0 = exps[0].best,
    e1 = exps[exps.length - 1].best;
  const agrees = e0 == null || e1 == null || (/up/.test(dir) ? e1 > e0 : /down/.test(dir) ? e1 < e0 : true);
  if (isCompound(ex) && agrees && exps.every(x => x.best != null)) {
    const v = exps.map(x => fmtE(ex, x.best));
    return html`<p class="small muted u-m2-0">Est. 1RM <span class="trend">${v.join(' → ')} ${liftU(ex)}</span>${dir ? ' · ' + dir : ''}${st && !st.useAdj ? html` ${tipButton(rirOff() ? 'Read from loads and reps.' : 'Read from loads and reps alone: RIR is rated on too few of its sets to compare sessions fairly.', 'About this trend')}` : ''}</p>`;
  }
  return html`<p class="small muted u-m2-0">Top sets <span class="trend">${exps.map(x => topSetPt(ex, x).txt).join(' → ')}</span>${dir ? ' · ' + dir : ''}</p>`;
}

/** The history sheet's chart: the strength reading of the last full sessions, in a box this wide and tall, inset this much. */
const HIST_CHART = { w: 300, h: 64, pad: 6, sessions: 12, dot: 3 } as const;
/** A flat line's span, as a share of its value, so it draws level in the middle. */
const FLAT_SPAN = 0.02;
/** The sessions the history lists, newest first. */
const HIST_ROWS = 10;

/* A lift's history from inside a session, a tap away, not only the Last
   line. The
   recent sessions as logged (warm-ups and drops marked, RIR as typed, from
   the saved session), labelled as the Last line labels them (sessionWord),
   a line of the strength reading (direction only), the best (the estimate
   All-time bests says), and a link to the full view in Stats. */
/** A lift's history sheet. */
export function exHistSheet(m: { exId: string }): TemplateResult {
  const exId = m.exId;
  const ex = EX(exId);
  const all = IDX().byEx[exId] || [];
  const bests = allTimeBests(exId);
  const be = bests && bests.est;
  const head = (body: unknown): TemplateResult =>
    html`<div class="sheet" role="dialog" aria-modal="true" aria-labelledby="exhH"><div class="sheet-h"><h3 id="exhH">${ex.name}</h3>${closeX()}</div>${body}</div>`;
  if (!all.length)
    return head(html`<p class="muted">Not logged yet. Its history and chart start with this session.</p>`);
  const pts = all.filter(x => x.tv != null && !lighter(x)).slice(-HIST_CHART.sessions);
  let chart: TemplateResult | string = '';
  if (pts.length >= 2) {
    const { w: W, h: H, pad: P } = HIST_CHART;
    const v = pts.map(x => x.tv || 0);
    const lo = Math.min(...v),
      hi = Math.max(...v);
    const span = hi - lo || hi * FLAT_SPAN || 1;
    const xy = pts.map((x, i) => [
      P + (i * (W - 2 * P)) / (pts.length - 1),
      H - P - (((x.tv || 0) - lo) / span) * (H - 2 * P)
    ]);
    const f = (n: number | undefined): string => (n || 0).toFixed(1);
    chart = html`<figure class="exh-chart u-m4-0-0"><svg viewBox=${`0 0 ${W} ${H}`} width="100%" height=${String(H)} role="img" aria-label=${`Strength reading over the last ${pts.length} full sessions`}>${holoLine('exhg', W)}<polyline class="exh-ln" stroke="url(#exhg)" points=${xy.map(p => p.map(f).join(',')).join(' ')}></polyline>${xy.map(p => svg`<circle cx=${f(p[0])} cy=${f(p[1])} r=${String(HIST_CHART.dot)} fill="var(--volt)"></circle>`)}</svg>
      <figcaption class="small muted row spread"><span>${fmtDate(pts[0].date)}</span><span class="hastip" data-tip=${`Each full session's working sets as one number, from loads${rirOff() ? ' and reps' : ', reps, and RIR when most sets are rated'}. Direction only, not a 1RM. Lighter sessions are left out.`}>Strength Reading</span><span>${fmtDate(pts[pts.length - 1].date)}</span></figcaption></figure>`;
  }
  const bs = bestSet(exId);
  const best =
    be && isCompound(ex)
      ? `Best estimate ${fmtE(ex, be.v)} ${liftU(ex)}${loadNote(ex)}`
      : bs
        ? `Best set ${setShort(ex, bs, !ex.bw)}`
        : '';
  const setsOf = (x: (typeof all)[number]): string => {
    const ss = state.sessions.find(q => q.id === x.sid);
    const bl = ss && ss.ex.find(q => q.exId === exId);
    return bl ? bl.sets.map(q => setStr(ex, q)).join(', ') : x.pts.map(q => setShort(ex, q)).join(', ');
  };
  const rows = all
    .slice(-HIST_ROWS)
    .reverse()
    .map(x => {
      const kind = sessionWord(x);
      return html`<li class="u-p6-0_bb1-solid-line"><div class="row spread"><b>${fmtDate(x.date)}</b>${kind ? html`<span class="tag">${sessionTag(kind)}</span>` : ''}</div><span class="small">${setsOf(x)}</span></li>`;
    });
  return head(html`${best ? html`<p class="u-m0"><b>${best}</b></p>` : ''}${liftTrend(exId)}${chart}
    <ul class="u-lsnone_m8-0-0_p0">${rows}</ul>
    ${all.length > HIST_ROWS ? html`<p class="small muted u-m6-0-0">The last ${HIST_ROWS} of ${all.length} sessions.</p>` : ''}
    <button class="btn fullw u-mt10" data-act="goDash" data-sec="exercise" data-ex=${exId}>Open in Stats</button>`);
}
