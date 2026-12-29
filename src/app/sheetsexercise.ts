/* The sheets of an exercise in the library: the editor,
   new or saved, and the muscles it works, flat or in 3D. Each is drawn by
   lit-html and answered by the editor's actions and listeners by their
   data-act and data-ebind (actspick.ts and events.ts). The editor is drawn again
   in place as its fields change (a helper muscle, bodyweight, timed, the
   equipment), so what is typed stays; so its labels' tips are drawn with
   the labels (labelTip), not added by the page's tip pass, which would
   leave a redrawn label's tip as it first was. */

import { html } from 'lit-html';
import { LIMITS } from './records';
import { rirOff } from './effort';
import type { TemplateResult } from 'lit-html';
import { EQUIP, ML, MUSCLES, autoCompound, platesMode } from './library';
import { barKg, EX, fmtWOf, liftU } from './live';
import { LOAD_MODES, loadWords } from './loads';
import { PLATE_MODES } from './gym';
import { B3, exBodyFlat, exMusLegend, exMusParts, exMusWords, mapView } from './map';
import { state, ui } from './store';
import { labelTip, tipButton, group } from './view';
import { closeX } from './sheetsmisc';
import { howToRow } from './sheetslift';
import type { ExEditSheet, Modal } from './modals';

/** What Save says when a new exercise goes straight into what the picker was adding to. */
const SAVE_INTO: Readonly<Record<string, string>> = {
  addBlock: 'Create and Add to Workout',
  addDay: 'Create and Add to Day',
  library: 'Create and Add to Day',
  swapBlock: 'Create and Swap In',
  swapItem: 'Create and Swap In'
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
    <label class="field"><span>Movement</span> ${tipButton(`Compound: a press, row, pull-up, squat, or hinge. Isolation: one joint, like a curl or raise. It sets setup time in estimates${rirOff() ? '' : ', which lifts share an **RIR Check**,'} and what **Short on Time** keeps.`, 'About movement')}<select data-ebind="kind"><option value="" ?selected=${!e.kind}>Automatic (${autoCompound({ name: e.name, primary: e.primary, timed: e.timed || undefined }) ? 'compound' : 'isolation'})</option><option value="compound" ?selected=${e.kind === 'compound'}>Compound</option><option value="iso" ?selected=${e.kind === 'iso'}>Isolation</option></select></label>
    ${loadField()}
    <div><p class="small muted">Helper Muscles (Count as Half a Set)</p><div class="chips">${MUSCLES.filter(([k]) => k !== e.primary).map(([k, l]) => html`<button class=${'chip ' + (e.secondary.includes(k) ? 'on' : '')} data-act="secToggle" data-m=${k}>${l}</button>`)}</div></div>
    ${MUSCLES.some(([k]) => k === e.primary) ? html`<div class="exbody"><button type="button" class="linkbtn tall" data-act="exBodyTog" aria-expanded=${String(!!ui.exBody)}>${ui.exBody ? 'Hide Body' : 'Show on Body'}</button>${ui.exBody ? html`${exBodyFlat(e, true)}${exMusLegend(e)}` : ''}</div>` : ''}
    <label class="check-inline"><input type="checkbox" data-ebind="bw" aria-labelledby="lt-ex-bw" ?checked=${!!e.bw}>${labelTip('lt-ex-bw', 'Bodyweight Exercise', 'Log only what you add, 0 for none. Your logged bodyweight is added for estimates and weight lifted.')}</label>
    ${e.bw ? html`<label class="check-inline"><input type="checkbox" data-ebind="assist" aria-labelledby="lt-ex-assist" ?checked=${!!e.assist}>${labelTip('lt-ex-assist', 'Assisted: A Machine Takes Weight Off', 'For an assisted machine: type the help it gives; less help is progress.')}</label>` : ''}
    ${e.bw ? html`<label class="field">${labelTip('lt-ex-bwfRaw', 'Share of Bodyweight Moved (%)', 'Measured only for push-ups: 64%, on force plates. Pull-ups and dips count all of it; the rest are segment-mass estimates.')}<input type="text" inputmode="numeric" data-ebind="bwfRaw" aria-labelledby="lt-ex-bwfRaw" value=${e.bwfRaw || ''}></label>` : ''}
    <label class="check-inline"><input type="checkbox" data-ebind="perSide" aria-labelledby="lt-ex-perSide" ?checked=${!!e.perSide}>${labelTip('lt-ex-perSide', 'One Side at a Time: Reps per Side', 'Reps are logged for one side. One set still counts as one set; weight lifted counts both sides.')}</label>
    <label class="check-inline"><input type="checkbox" data-ebind="timed" aria-labelledby="lt-ex-timed" ?checked=${!!e.timed}>${labelTip('lt-ex-timed', 'Timed Hold: Log Seconds', has ? 'This exercise has logged sets: switching changes how those numbers read.' : 'The reps column holds seconds.')}</label>
    <details class="more" ?open=${!m.back || !!m.moreOpen}><summary>More Options<span class="small muted">less common, load step, plates, heaviest, notes</span></summary><div class="stack">
    <label class="check-inline"><input type="checkbox" data-ebind="rare" ?checked=${!!e.rare}>Mark as Less Common</label>
    <div class="grid2"><label class="field">${labelTip('lt-ex-incRaw', `Load Step (${liftU(e)})`, "How far this lift's target and its plus and minus buttons move, everywhere. Blank uses **Your Gym**'s weights, or the equipment's usual step.")}<input type="text" inputmode="decimal" data-ebind="incRaw" aria-labelledby="lt-ex-incRaw" value=${e.incRaw} placeholder="Usual step"></label>
    <label class="field">${labelTip('lt-ex-plates', 'Plate Helper', "How plates go on. With your plates in **Your Gym**, it sets the lift's step and a barbell's loads.")}<select data-ebind="plates" aria-labelledby="lt-ex-plates">${PLATE_MODES.map(([k, l]) => html`<option value=${k} ?selected=${(e.plates || 'auto') === k}>${l}</option>`)}</select></label></div>
    ${platesMode(e) === 'bar' ? html`<label class="field">${labelTip('lt-ex-barRaw', `Bar for This Lift (${liftU(e)})`, 'A trap bar, EZ bar, or any bar other than the one in **Settings**. Suggested loads on this lift are this bar and the plates on hand, and a deload never goes under it.')}<input type="text" inputmode="decimal" data-ebind="barRaw" aria-labelledby="lt-ex-barRaw" value=${e.barRaw || ''} placeholder=${`Settings bar, ${fmtWOf(e, barKg())}`}></label>` : ''}
    <label class="field">${labelTip('lt-ex-maxRaw', `Heaviest ${e.bw ? 'Added' : 'Available'} (${liftU(e)})`, 'The top of the stack or the biggest dumbbell. At that load, targets move to more reps and then harder reps, and the lift is never read as no gain.')}<input type="text" inputmode="decimal" data-ebind="maxRaw" aria-labelledby="lt-ex-maxRaw" value=${e.maxRaw || ''} placeholder="No limit"></label>
    <label class="field">Notes and Cues<textarea data-ebind="note" maxlength=${LIMITS.note}>${e.note || ''}</textarea></label></div></details>
    <div class="row"><button class="btn primary" data-act="exSave">${save}</button><button class="btn" data-act="mCancel">Cancel</button></div>${m.isNew ? '' : html`<button type="button" class="btn fullw u-mt6" data-act="varOpen">Make a Variation</button>`}${m.isNew ? '' : group([howToRow(e)])}${!m.isNew && e.custom ? html`<button class="linkbtn u-minh44" data-act="exSuggest" data-tip="Your exercises are only in your log. This sends it to the app's owner, who can add it to the library for everyone.">Suggest for the Library</button>` : ''}</div></div>`;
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
        ? html`<p class="small u-mt10"><b>Counts With ${o.name}</b><br><span class="muted">Same history, targets, and PRs</span></p>`
        : html`<div class="mclist u-mt10">${choice('with', `Counts With ${o.name}`, 'Same history, targets, and PRs')}${choice('own', 'Separate', 'Own history, targets, and PRs')}</div>`
    }
    <div class="row u-mt10"><button class="btn primary" data-act="varMake">${main}</button><button class="btn" data-act="mCancel">Cancel</button></div></div>`;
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
