/* The sheets of one lift: its menu in a session, and
   what the menu opens there (typed sets, a note, a calibration set, its load
   step, the heaviest load the gym has); its goal; an injury flagged; and the
   how-to link. Each is drawn by lit-html, and answered by actslift.ts's actions
   by their data-act. A sheet of a session's lift is null once that
   lift or the session is gone, and the sheet host (page.ts) then closes it. */

import { picStrip } from './notepics';
import { html, nothing } from 'lit-html';
import { LIMITS } from './records';
import type { TemplateResult } from 'lit-html';
import { ALL_HELD, HOLD_TELLS } from './askwords';
import { marked } from './marks';
import { gearWord, onMachines, kindOf, kindable, EQL, rackKind } from './library';
import {
  cardMax,
  draftMachine,
  EX,
  exInjury,
  fmtWOf,
  gymRack,
  liftStep,
  liftMachines,
  liftU,
  listLabel,
  loadReadOf,
  itemName,
  shownEx,
  holds,
  pushes,
  activeRoutine,
  jumpOfDays,
  effW,
  machineKey,
  planFor
} from './live';
import { NEW_MACHINE } from './model';
import type { Modal } from './modals';
import { fmtDate } from './format';
import {
  canAddMachine,
  loadLong,
  machineName,
  machineNameChoices,
  machineSetup,
  maxFillSaid,
  machinesJoined,
  pendingMachine,
  rirShow,
  findItem,
  setShort,
  closestTo
} from './display';
import type { DraftBlock, Plan } from './types';
import { cardOf } from './session';
import { isMain } from './setkinds';
import { loadNote } from './loads';
import { effShow, rirScale } from './effort';
import { canRepeat, onPlanMax, stepAt, stepTo, typedSets, typedInto, warmFolded } from './worksets';
import { state } from './store';
import { closeX } from './sheetsmisc';
import { HOWTO_SEARCH } from './config';
import { planItemOf, partOf } from './routines';
import { navRow, group, choiceRow, switchRow, tipButton, fieldValue } from './view';
import { itemSaid, setsPart } from './planlines';
import { loadField } from './liftload';
import { andList, count } from './util';
import type { Part } from './view';

/** The reps in reserve a calibration set's call can be: the whole points 0 to 5 (the action that opens it caps the plan's effort at 5). */
const CAL_CALLS = [0, 1, 2, 3, 4, 5] as const;

/** A YouTube search for the lift's form, the only thing it sends being the lift's name. */
export const howToUrl = (e: { name: string }): string => HOWTO_SEARCH + encodeURIComponent(`${e.name} exercise form`);

/** A lift's row that opens videos of its form. */
export const howToRow = (e: { name: string }): TemplateResult =>
  html`<a class="nav" href=${howToUrl(e)} target="_blank" rel="noopener noreferrer"><span class="a"><b>How-To Videos</b><span>Searches YouTube for its name</span></span><i class="go"></i></a>`;

/** The lift at this place in the session in progress, if it is still there. */
const blockAt = (i: number): DraftBlock | null => {
  const d = state.draft;
  return (d && d.ex[i]) || null;
};

/** Where the routine plans a workout's lift (worksets.ts syncDraftPlan), or null where it doesn't, and in an edit, whose plan is the day's own. */
function plannedAt(b: DraftBlock): ReturnType<typeof findItem> {
  const d = state.draft;
  if (!d || d.editingId) return null;
  const R = state.routines.find(r => r.id === d.routineId) || activeRoutine();
  return findItem(planItemOf(R, b.exId, d.dayId, partOf(d))?.uid);
}
/** What a lift is done on, in a few words: its equipment, or its machine by the name the lifter gave it. */
export function gearSaid(exId: string): string {
  const e = EX(exId),
    on = onMachines(e) ? machineName(exId, draftMachine(exId) ?? machineKey(exId) ?? '') : null;
  return on ?? EQL[e.equip] ?? e.equip;
}
/** The plan a lift goes by where no workout is open: its own in the routine in use, else the usual one. */
const planOf = (exId: string): Plan => planFor(exId, activeRoutine());
/** The step a lift moves by, and that its weight is held: "steps of 10 lb, weight held". */
export function stepsSaid(exId: string, plan: Plan = planOf(exId)): string {
  const e = EX(exId);
  return `steps of ${fmtWOf(e, liftStep(e, plan))} ${liftU(e)}${holds(exId) ? ', weight held' : ''}`;
}

/** The menu of a lift in a workout ("⋯"): its sets today, what its weight goes by, and what can change. */
export function bmenuSheet(m: { b: number }): TemplateResult | null {
  const d = state.draft,
    b = blockAt(m.b);
  if (!d || !b) return null;
  // The exercise after it, all the lines of its plan being one.
  const card = cardOf(d.ex, b),
    first = d.ex.indexOf(card[0]),
    nx = blockAt(first + card.length),
    linked = !!(nx && b.plan.ss && nx.plan.ss === b.plan.ss),
    e = EX(b.exId),
    it = plannedAt(b),
    // Where a drop set or a test set goes: after the last set done, whichever line of the plan it was in.
    after = d.ex.indexOf(card.filter(x => x.sets.some(y => y.done && isMain(y))).pop() ?? b);
  const op = (o: string, l: string, x: { off?: boolean; cls?: string; at?: number; k?: string } = {}): TemplateResult =>
    html`<button type="button" class=${`btn ${x.cls ?? ''}`} data-act="bMenuDo" data-op=${o} data-b=${String(x.at ?? m.b)} data-k=${x.k ?? nothing} ?disabled=${!!x.off}>${l}</button>`;
  const row = (o: string, l: string, sub: string, data: Record<string, string> = {}): TemplateResult =>
    navRow(l, 'bMenuDo', { sub, data: { op: o, b: String(m.b), ...data } });
  // One that loads a flagged injury is only in the list behind "Another Lift", which says so.
  const close = closestTo(b.exId, new Set(d.ex.map(x => x.exId)), d.equip).filter(x => !exInjury(x));
  return html`<div class="sheet" role="dialog" aria-modal="true" aria-labelledby="bmH"><div class="sheet-h"><h3 id="bmH">${itemName(b)}</h3>${closeX()}</div>
    <h4 class="gl">Swap For</h4>
    <div class="mg">${close.map(x => html`<button type="button" class="btn" data-act="bMenuDo" data-op="bSwapTo" data-b=${String(m.b)} data-ex=${x.id}>${x.name}</button>`)}${op('bSwap', 'Another Lift')}</div>
    <h4 class="gl">Today's Sets</h4>
    <div class="mg">${warmFolded(d, b) ? op('warmOpen', 'Show Warm-Ups') : nothing}${op('wAdd', '+ Warm-Up Set')}${b.sets.some(x => x.warm && !x.done) ? op('wOut', '− Warm-Up Set') : nothing}${op('dropAdd', '+ Drop Set', { at: after })}${op('bQuick', 'Type or Dictate')}${card.some(canRepeat) ? op('finSame', 'Same as Last Time') : nothing}${op('bNote', 'Note or Picture')}${e.timed ? nothing : op('xOpen', '+ Partials', { at: after, k: 'pt' })}${e.perSide ? op('xOpen', 'Left and Right', { at: after, k: 'lr' }) : nothing}${rirShow(e) ? op('bCal', 'RIR Check', { at: after }) : nothing}</div>
    ${group([
      row('equipOpen', 'Weight and Equipment', `${gearSaid(b.exId)}, ${stepsSaid(b.exId, b.plan)}`),
      row('liftOpen', 'About This Lift', 'Chart, bests, every workout', { ex: b.exId }),
      howToRow(e),
      navRow('Muscles Worked', 'bMus', { data: { b: String(m.b) } })
    ])}
    <h4 class="gl">Change</h4>
    ${group([
      it ? row('setsOpen', 'Sets, Reps, and Rest', itemSaid(it.r.days[it.di], it.it, e), { uid: it.it.uid }) : nothing,
      row('varOpen', 'Make a Variation', 'Same lift, another grip or tempo'),
      nx ? row('bSs', linked ? 'Unlink Superset' : 'Superset with Next', itemName(nx)) : nothing
    ])}
    <div class="mg">${op('bUp', 'Move Up', { off: !first })}${op('bDown', 'Move Down', { off: !nx })}${op('bDel', d.past || d.editingId ? 'Remove Exercise' : 'Remove from Today', { cls: 'danger w' })}</div>
    <button type="button" class="linkbtn tall u-mt8" data-act="bMenuDo" data-op="fbOpen" data-b=${String(m.b)}>Report a Problem</button></div>`;
}

/** "Sets, Reps, and Rest" of a workout's lift: its plan's editor (planlines.ts), the workout open following it. */
export function setsSheet(m: { uid: string }): TemplateResult | null {
  const f = findItem(m.uid),
    day = f?.r.days[f.di];
  if (!f || !day) return null;
  const begun = state.draft?.ex.some(b => b.exId === f.it.exId && b.sets.some(x => x.done));
  return html`<div class="sheet" role="dialog" aria-modal="true" aria-labelledby="ssH"><div class="sheet-h"><h3 id="ssH">Sets, Reps, and Rest</h3>${closeX()}</div>
    <p class="small muted u-m0-0-8">${itemName(f.it)}. ${begun ? 'Changes your plan from next time on.' : 'Changes today and your plan from now on.'}</p>
    <div class="ied">${setsPart(day, f.it, shownEx(f.it))}</div></div>`;
}

/** A lift's goal: a load and reps, set or removed. */
export function goalSheet(m: { exId: string }): TemplateResult {
  const e = EX(m.exId);
  const g = e.goal;
  return html`<div class="sheet" role="dialog" aria-modal="true" aria-labelledby="goalH"><div class="sheet-h"><h3 id="goalH">Goal: ${e.name}</h3>${closeX()}</div>
    <div class="grid2"><label class="field">${e.bw ? `Added Weight (${liftU(e)})` : `Weight (${liftU(e)}${loadNote(e)})`}<input type="text" inputmode="decimal" id="goalW" value=${g ? fmtWOf(e, loadReadOf(e, g.w, e.goalU)) : ''} placeholder=${e.bw ? '0' : ''}></label>
    <label class="field">Reps<input type="text" inputmode="numeric" id="goalR" value=${g ? String(g.r) : ''}></label></div>
    <div class="row u-mt12"><button class="btn primary" data-act="goalSave">Save</button>${g ? html`<button class="btn danger" data-act="goalClear">Remove Goal</button>` : ''}<button class="btn" data-act="mCancel">Cancel</button></div></div>`;
}

/** The training max the card of block `bi` goes by, as its sheet shows it, or null with none yet. */
export function planMaxShown(bi: number): string | null {
  const d = state.draft,
    b = blockAt(bi),
    w = d && b ? cardMax(cardOf(d.ex, b), d.date)?.max?.w : null;
  return b && w != null ? fmtWOf(EX(b.exId), w) : null;
}
/** The training max of a lift whose plan takes percents of one. */
export function planMaxSheet(m: { exId: string; b: number }): TemplateResult | null {
  const b = blockAt(m.b);
  if (!b) return null;
  const e = EX(m.exId);
  return html`<div class="sheet" role="dialog" aria-modal="true"><div class="sheet-h"><h3>Training Max: ${e.name}</h3>${closeX()}</div>
    <label class="field">${e.bw ? 'Training Max, Added Weight' : 'Training Max'} (${liftU(e)})<input type="text" inputmode="decimal" id="pmVal" value=${planMaxShown(m.b) ?? ''}></label>
    <p class="small muted">${maxFillSaid(e, b.plan)}</p>
    <div class="row u-mt10"><button class="btn primary" data-act="planMaxSave">Save</button><button class="btn" data-act="mCancel">Cancel</button></div></div>`;
}

/** The units a lift's weights can be in, as its sheet offers them. */
const UNIT_CHOICES: readonly (readonly [string, string])[] = [
  ['lb', 'lb'],
  ['kg', 'kg']
];
/** How a machine or cable lift can be loaded, as its sheet offers it (liftKind). */
const KIND_CHOICES: readonly (readonly [string, string])[] = [
  ['stack', 'Stack'],
  ['plates', 'Plates']
];

/* The lb or kg badge opens this: all that a lift's weight goes by (V, 2026-12-27: one sheet, where there were three).
   What it is done on, the unit its weights are marked in and, on a machine, whether that is a stack or plates, kept for
   the machine it is on (liftUnit, liftKind); its load step, load jump and heaviest load (liftload.ts); Hold the Weight,
   and the training max of a plan of percents. Each is kept as it is changed, on every day the lift is planned. From the
   lift's own page it is the same sheet without what is the workout's: the machine picked for today. */
/** "Weight and Equipment" of a lift, `b` its place in the workout open. */
export function equipSheet(m: { exId: string; b?: number | undefined }): TemplateResult | null {
  const d = state.draft,
    b = m.b == null ? null : blockAt(m.b);
  if (m.b != null && b?.exId !== m.exId) return null;
  const ex = EX(m.exId),
    plan = b ? b.plan : planOf(m.exId),
    u = liftU(ex),
    data = { ex: m.exId, b: m.b },
    max = m.b == null ? null : planMaxShown(m.b),
    all = !pushes(),
    days = ex.jump == null ? jumpOfDays(ex.id).all : [];
  const load = (w: number): string => `${fmtWOf(ex, w)} ${u}`;
  // The set the lifter is on, or during a warm-up the first one after it, and the next step up from it.
  let next: Part = nothing;
  if (d && b && !ex.assist) {
    const on = Math.max(stepAt(b, m.b ?? 0), 0),
      si = Math.max(
        b.sets.findIndex((x, i) => i >= on && !x.warm),
        0
      ),
      now = effW(b, si, d.date),
      up = now == null ? null : stepTo(b, si, 1, d.date);
    if (now && up != null) next = html`<p class="small muted">Next step up from ${load(now)}: ${load(up)}.</p>`;
  }
  return html`<div class="sheet" role="dialog" aria-modal="true" aria-labelledby="eqH"><div class="sheet-h"><h3 id="eqH">Weight and Equipment</h3>${closeX()}</div>
    <p class="small muted u-m0-0-8">${b ? itemName(b) : ex.name}, on every day it's planned.</p>
    ${group([
      b ? navRow(gearWord(ex), 'machineOpen', { value: gearSaid(m.exId), sub: loadLong(ex), data }) : nothing,
      choiceRow('Unit', 'liftUnit', UNIT_CHOICES, u, data),
      kindable(ex) ? choiceRow('Loaded With', 'liftKind', KIND_CHOICES, kindOf(ex), data) : nothing
    ])}
    <div class="grid2">${ex.assist ? nothing : loadField('max', ex, plan)}${loadField('inc', ex, plan)}${ex.timed ? nothing : loadField('jump', ex, plan)}</div>
    ${ex.inc == null && gymRack(ex, plan) ? html`<p class="small muted">Uses the ${rackKind(ex) === 'dumbbell' ? 'dumbbells' : 'kettlebells'} in <b>Settings</b>, <b>Your Gym</b>. Type a load step here to override them for this lift.</p>` : nothing}
    ${days.length > 1 ? html`<p class="small muted">Your days had ${andList(days.map(x => `${x}%`))}. It's one number for the whole lift now.</p>` : nothing}
    ${group([
      switchRow('Hold the Weight', holds(ex.id), 'holdTog', {
        sub: marked(all ? ALL_HELD : HOLD_TELLS),
        off: all,
        data: { ex: ex.id }
      }),
      d && b && onPlanMax(cardOf(d.ex, b))
        ? navRow('Training Max', 'bPlanMax', {
            sub: 'What your % sets go by',
            value: max == null ? 'Not set' : `${max} ${u}`,
            data
          })
        : nothing
    ])}
    ${next}</div>`;
}

/* A machine lift's machines (390 C), by the names the lifter gives them (V, 2026-11-15): the ones it was done on, the
   one used most lately first, each by its name with its last session beside it, or by that session alone until it is
   named; the one it is on today marked; and Add a machine, which names a new one. A machine marked new and not yet
   saved is listed too, by its name or as New machine. Each row's pencil names its machine. */
/** The Machine sheet of a lift in a session: its machines, or, `naming` a machine's key (NEW_MACHINE: one to add), its name to type, or, to `join` it, the one it is the same as. */
export function machineSheet(m: Extract<Modal, { kind: 'machine' }>): TemplateResult | null {
  const b = blockAt(m.b);
  if (!b) return null;
  const ex = shownEx(b);
  const ms = liftMachines(b.exId);
  const lastOf = (x: (typeof ms)[number]): string => `${fmtDate(x.date)} · ${listLabel(ex, x.w, x.u, true)} × ${x.r}`;
  if (m.naming != null) {
    if (!m.join) return machineNameSheet(m, b.exId, m.naming);
    const same = (x: (typeof ms)[number]): TemplateResult => {
      const name = machineName(b.exId, x.key);
      return html`<div class="mcitem"><button class="mcrow" data-act="machineSame" data-k=${x.key}><span class="mcl">${name ? html`<b>${name}</b><span class="mcsub">${lastOf(x)}</span>` : lastOf(x)}</span></button></div>`;
    };
    return html`<div class="sheet" role="dialog" aria-modal="true"><div class="sheet-h"><h3>Which One Is It?</h3>${closeX()}</div>
    <p class="small muted">Tap the one that's the same as ${machineName(b.exId, m.naming) ?? 'this one'}. Their workouts will count as one history. Your workouts don't change.</p>
    <div class="mclist">${ms.filter(x => x.key !== m.naming).map(same)}</div></div>`;
  }
  // The machine in use: one added and not saved is listed as New machine (by its name once given) until it is saved.
  const k0 = draftMachine(b.exId);
  const now = pendingMachine(b.exId) ? NEW_MACHINE : k0;
  const word = gearWord(ex);
  const unnamed = onMachines(ex) ? 'New Machine' : 'New Equipment';
  const row = (k: string, name: string | null, last: string | null): TemplateResult => {
    const setup = machineSetup(b.exId, k);
    const sub = [setup, last].filter(Boolean).join(' · ');
    return html`<div class="mcitem"><button class=${'mcrow' + (k === now ? ' on' : '')} data-act="machinePick" data-b=${m.b} data-k=${k} aria-pressed=${String(k === now)}><span class="mcdot"></span><span class="mcl">${
      name
        ? html`<b>${name}</b>${sub ? html`<span class="mcsub">${sub}</span>` : nothing}`
        : html`${last ?? unnamed}${setup ? html`<span class="mcsub">${setup}</span>` : nothing}`
    }</span></button><button type="button" class="ib mcpen" data-act="machineNaming" data-b=${m.b} data-k=${k} aria-label=${`Name ${name || last || unnamed}`}>✎</button></div>`;
  };
  // A lift never done is on its first machine, listed so its pencil can name it.
  const unlisted = now && !ms.some(x => x.key === now) ? row(now, machineName(b.exId, now), null) : nothing;
  return html`<div class="sheet" role="dialog" aria-modal="true"><div class="sheet-h"><h3>${ex.name}</h3>${closeX()}</div>
    <p class="mc-h">${word}</p><div class="mclist">${ms.map(x => row(x.key, machineName(b.exId, x.key), lastOf(x)))}${unlisted}${
      canAddMachine(b.exId)
        ? html`<button type="button" class="btn fullw" data-act="machineNaming" data-b=${m.b} data-k=${NEW_MACHINE}>${addWord(ex)}</button>`
        : nothing
    }</div></div>`;
}

/** The sheet's button that adds a machine or equipment (library.ts gearWord). */
const addWord = (e: { equip: string }): string => (onMachines(e) ? 'Add a Machine' : 'Add Equipment');

/* A machine's name typed (V, 2026-11-15: "I go ahead and select that machine or add in a new one"): the names given on
   other lifts offered as one tap each, so a brand is typed once. Adding with no name adds a new machine unnamed, said
   by its last session once it has one; a name cleared takes the name away. The name of another machine of the lift is
   asked about, never taken twice and never joined unasked. Below, the ones it was joined with, to take apart, and, on a
   lift with others, "Join with Another Machine". */
/** The name of one of a lift's machines to type, or of a machine to add (NEW_MACHINE). */
function machineNameSheet(m: Extract<Modal, { kind: 'machine' }>, exId: string, key: string): TemplateResult {
  const b = m.b,
    fresh = key === NEW_MACHINE,
    adding = fresh && !pendingMachine(exId);
  const picks = m.taken ? [] : machineNameChoices(exId);
  const ex = EX(exId);
  const joined = machinesJoined(exId, key),
    others = !fresh && !m.taken && liftMachines(exId).some(x => x.key !== key);
  const word = gearWord(ex).toLowerCase();
  return html`<div class="sheet" role="dialog" aria-modal="true"><div class="sheet-h"><h3>${adding ? addWord(ex) : `This ${gearWord(ex)}`}</h3>${closeX()}</div>
    <label class="field">Name<input type="text" id="mcName" maxlength=${LIMITS.name} autocomplete="off" placeholder=${onMachines(ex) ? 'Hammer Strength' : 'Home Gym'} .value=${m.name ?? (machineName(exId, key) || '')} enterkeyhint="next"></label>
    ${m.taken ? html`<p class="small" role="alert">You already have one named ${m.name}. ${fresh ? 'Use it, or give this one another name.' : `If both are the same ${word}, join them. If not, give this one another name.`}</p>` : nothing}
    ${picks.length ? html`<div class="chips u-mt8">${picks.map(n => html`<button type="button" class="chip" data-act="machineChip" data-v=${n}>${n}</button>`)}</div>` : nothing}
    <label class="field u-mt10">How You Set It<input type="text" id="mcSet" maxlength=${LIMITS.machineSet} autocomplete="off" placeholder="Seat 4, wide handle" .value=${m.setup ?? (machineSetup(exId, key) || '')} enterkeyhint="done"></label>
    ${joined.map(x => html`<div class="row spread u-mt10"><span class="small">Joined with ${x.said}</span><button type="button" class="btn sm" data-act="machineApart" data-k=${x.key}>Separate</button></div>`)}
    ${others ? html`<button type="button" class="btn fullw u-mt10" data-act="machineJoin">${onMachines(ex) ? 'Join with Another Machine' : 'Join with Other Equipment'}</button>` : nothing}
    <div class="row u-mt10">${m.taken ? html`<button class="btn primary" data-act="machineTaken">${fresh ? 'Use It' : 'Join Them'}</button>` : nothing}<button class=${m.taken ? 'btn' : 'btn primary'} data-act="machineNameSave" data-b=${b} data-k=${key}>${adding ? 'Add' : 'Save'}</button><button class="btn" data-act="mCancel">Cancel</button></div></div>`;
}

/* Two notes, and which is which said by their names (V, 2026-12-27): how the lift is set up, kept with the machine or
   equipment it is on and shown every time, and the day's own, saved with the workout. The machine's name is in "Weight and
   Equipment". */
/** A lift's notes in a workout, and its pictures. */
export function noteSheet(m: { bi: number; title: string; text?: string | undefined }): TemplateResult | null {
  const b = blockAt(m.bi),
    k = b && draftMachine(b.exId);
  if (!b) return null;
  return html`<div class="sheet" role="dialog" aria-modal="true" aria-labelledby="ntH"><div class="sheet-h"><h3 id="ntH">Note</h3>${closeX()}</div>
    <p class="small muted u-m0-0-8">${m.title}</p>
    ${k ? html`<label class="field">Every Time<textarea rows="2" id="mcSet" maxlength=${LIMITS.machineSet} placeholder=${onMachines(EX(b.exId)) ? 'Seat 4, narrow grip' : 'Rack at 12, wide grip'} .value=${machineSetup(b.exId, k) || ''}></textarea></label>` : nothing}
    <label class="field u-mt10">Only Today<textarea rows="3" id="mNote" maxlength=${LIMITS.note} placeholder="Left shoulder a bit tight" data-first .value=${m.text || ''}></textarea></label>
    <p class="small muted">Shown next time too, until you write another. Pictures stay on this phone.</p>${picStrip(m.bi)}
    <div class="row u-mt12"><button type="button" class="btn primary" data-act="noteSave">Save</button><button type="button" class="btn" data-act="mCancel">Cancel</button></div></div>`;
}

/** Reps alone past this many are a load still being typed. */
const TYPING_REPS = 50;
/** What a set typed for a lift looks like, in the unit it is typed in. */
export function typedExample(ex: ReturnType<typeof shownEx>): string {
  if (ex.timed) return ex.bw ? 'bw x 60, 50' : '25 x 45, 40';
  if (ex.bw) return 'bw x 10, 8, 7';
  return liftU(ex) === 'kg' ? '100 x 5, 80 x 10, 10, 9' : '205 x 5, 175 x 10, 10, 9';
}
/* Typed, or said with the keyboard's microphone. What it reads as shows under it as it is typed, a set at the load it goes
   in with; "Fill In" logs it, with Undo. */
/** "Type or Dictate" for a lift of a workout. */
export function quickSheet(m: {
  b: number;
  text?: string | undefined;
  err?: string | undefined;
}): TemplateResult | null {
  const d = state.draft,
    b = blockAt(m.b);
  if (!d || !b) return null;
  const ex = shownEx(b),
    sc = rirScale(),
    got = typedSets(b, d.date, m.text || ''),
    // A load typed so far ("205") would read as that many reps.
    read =
      got && (ex.timed || !got.some(s => s.alone && s.r > TYPING_REPS))
        ? typedInto(cardOf(d.ex, b), got, d.date)
        : null;
  // One rep in reserve, as the scale in use writes it (9 on RPE).
  const one = effShow(1),
    rate =
      sc === 'spare'
        ? ''
        : ` Add **${sc === 'rpe' ? 'rpe' : 'rir'} ${one}** at the end for every set, or **@${one}** after one.`;
  return html`<div class="sheet" role="dialog" aria-modal="true" aria-labelledby="qkH"><div class="sheet-h"><h3 id="qkH">Type or Dictate</h3>${closeX()}</div>
    <p class="small muted u-m0-0-8">${ex.name}, in ${liftU(ex)}${loadNote(ex)}${ex.bw ? ', added to bodyweight' : ''}. ${tipButton(
      `Tap the keyboard's microphone to say them. A number on its own means reps at the weight before it.${ex.timed ? ' For a hold the number after x is seconds.' : ' **50 x 8 plus 4 partials** and **50 x left 9 right 8** work too.'}${rate}`,
      'What can be typed'
    )}</p>
    <label class="field">Sets<textarea rows="3" id="qTxt" enterkeyhint="done" autocapitalize="off" spellcheck="false" placeholder=${typedExample(ex)} data-first .value=${fieldValue(m.text || '')}></textarea></label>
    ${read ? html`<p class="small" id="qRead" role="status"><b>${count(read.length, 'set')}:</b> ${read.map(x => setShort(ex, { ...x.set, w: x.w, u: x.u })).join(', ')}</p>` : m.err ? html`<p class="small u-cred_m8-0-0" role="alert">${m.err}</p>` : html`<p class="small muted">You'll see the sets first. Nothing saves until you tap.</p>`}
    <div class="row u-mt8"><button type="button" class="btn primary" data-act="qFill">Fill In</button><button type="button" class="btn" data-act="mCancel">Cancel</button></div></div>`;
}

/** A calibration set: one set taken to failure to check the reps in reserve called. */
export function calibrationSheet(m: {
  b: number;
  w?: string | number | null | undefined;
  at?: string | undefined;
  pred?: number | string | undefined;
  total?: string | undefined;
  err?: string | undefined;
}): TemplateResult | null {
  const b = blockAt(m.b);
  if (!b) return null;
  const ex = shownEx(b);
  return html`<div class="sheet" role="dialog" aria-modal="true"><div class="sheet-h"><h3>Calibration Set: ${ex.name}</h3>${closeX()}</div>
    <p class="small muted u-m0">Shows how well you call your reps left. Go to failure only where it's safe: machines, cables, or with a spotter.</p>
    <ol class="steps"><li>Use your usual weight.</li><li>Note the rep you'd normally stop at. Then note how many more you think you have.</li><li>Keep going until you can't do another with good form.</li></ol>
    <div class="grid2"><label class="field">${ex.assist ? 'Help' : 'Weight'} (${ex.bw && !ex.assist ? '+' + liftU(ex) : liftU(ex)})<input type="text" inputmode="decimal" id="calW" value=${m.w != null ? String(m.w) : ''}></label>
    <label class="field">Rep You'd Stop At<input type="text" inputmode="numeric" id="calAt" value=${m.at || ''}></label>
    <label class="field">Reps You Had Left<select id="calPred">${CAL_CALLS.map(v => html`<option value=${String(v)} ?selected=${Number(m.pred) === v}>${v}</option>`)}</select></label>
    <label class="field">Reps You Got<input type="text" inputmode="numeric" id="calTot" value=${m.total || ''}></label></div>
    ${m.err ? html`<p class="small u-cred_m8-0-0">${m.err}</p>` : ''}
    <div class="row u-mt10"><button class="btn primary" data-act="calSave">Save Set</button><button class="btn" data-act="mCancel">Cancel</button></div>
    <p class="small muted u-m8-0-0">Logs as a set at 0 RIR, marked as a check.</p></div>`;
}
