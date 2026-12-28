/* Settings, "Your Gym": the units, and the bar, plates, dumbbells, kettlebells and stacks the lifter's gym has, so that
   what is suggested is a load they can make. The machines named on a lift are listed with it. */

import { html, nothing } from 'lit-html';
import type { TemplateResult } from 'lit-html';
import { act } from './act';
import { machineNamesOf } from './display';
import { fmtG } from './format';
import { PLATE_MAX, PLATES_MOST, dbListOf, gymClean, plateOk } from './gym';
import { appU, exName, gymOf, invalidate } from './live';
import { confirmBox, rerenderKeepScroll } from './page';
import { boxRow, setBox, setChoice, setRow, smallBox } from './setrows';
import type { SetList } from './setrows';
import { state, ui } from './store';
import { say, sayWith } from './toast';
import type { DbRack, Gym } from './types';
import { CHANGE_PLATES, PLATES_KG, PLATES_LB } from './units';
import { EPS_SAME, numIn } from './util';
import { choiceRow, navRow, rowHead, tap } from './view';
import type { Field } from './view';
import { refreshEx } from './worksets';

/** The example dumbbell rack Your gym's fields show, per unit: from, to, a step, and a finer step up to a weight. */
const DB_EXAMPLE = {
  lb: { lo: 5, hi: 120, st: 5, fine: 2.5, fineTo: 25 },
  kg: { lo: 2, hi: 50, st: 2, fine: 1, fineTo: 10 }
} as const;
/** A dumbbell rack's weights listed in full up to RACK_LIST.whole, else the first RACK_LIST.head, an ellipsis and the last RACK_LIST.tail. */
const RACK_LIST = { whole: 9, head: 5, tail: 2 } as const;
/** The kettlebells and the step of a stack the empty fields show, per unit. */
const KB_EXAMPLE = { lb: '18, 26, 35', kg: '8, 12, 16' } as const,
  STACK_EXAMPLE = { lb: '10', kg: '5' } as const;

/** The dumbbell fields as typed, kept on screen (ui.gymDb) until From, To and Step make a rack, so a half-filled form is never thrown away or saved. */
type DbTyped = Partial<DbRack>;
const dbTyped = (): DbTyped | null => ui.gymDb ?? null;
const asRack = (d: DbTyped | null | undefined): DbRack | null =>
  d && d.lo != null && d.hi != null && d.st != null ? { ...d, lo: d.lo, hi: d.hi, st: d.st } : null;

/** The unit Your gym's weights are labelled in: chosen there (until anything is saved), else the app's. */
function gymUnit(): 'lb' | 'kg' {
  const g = gymOf();
  return g ? g.u : ui.gymU || appU();
}
/** The gym to change: a copy of the saved one, or a new one in the unit chosen. */
function gymNext(): Gym {
  const g = gymOf();
  return g
    ? {
        ...g,
        ...(g.db ? { db: { ...g.db } } : {}),
        ...(g.kb ? { kb: g.kb.slice() } : {}),
        ...(g.plates ? { plates: g.plates.slice() } : {})
      }
    : { u: gymUnit() };
}
/* The usual plates of a unit, heaviest first, as Your gym's chips offer them: a new list on each call, so no caller
   can change the table (units.ts). Settings is their only reader. */
function usualPlates(u: string): number[] {
  return [...(u === 'kg' ? PLATES_KG : PLATES_LB)];
}
/* ---------- the rows ---------- */

/** The weights a rack holds, listed in full or by its ends. */
const listed = (a: readonly number[]): string =>
  a.length > RACK_LIST.whole
    ? `${a.slice(0, RACK_LIST.head).map(fmtG).join(', ')} … ${a.slice(-RACK_LIST.tail).map(fmtG).join(', ')}`
    : a.map(fmtG).join(', ');
/** The dumbbells: from, to and the step, the smaller step at the light end, and the pairs they make. */
function dumbbellRows(u: 'lb' | 'kg'): SetList['rows'] {
  const g = gymOf(),
    typed = dbTyped(),
    d: DbTyped = typed || g?.db || {},
    pairs = dbListOf(g?.db),
    half = !!typed && !dbListOf(asRack(typed)),
    lone = !!typed && !half && (typed.fine == null) !== (typed.fineTo == null),
    eg = DB_EXAMPLE[u];
  const box = (k: keyof DbRack, name: string): TemplateResult => {
    const x = d[k];
    return smallBox(name, x == null || !isFinite(x) ? '' : fmtG(x), String(eg[k]), { gym: `db.${k}` });
  };
  return [
    setRow(
      'dumbbells',
      'Dumbbells',
      boxRow('Dumbbells', html`${box('lo', 'From')}${box('hi', 'To')}${box('st', 'Step')}`, {
        sub: html`<span id="gymDbList">${
          half
            ? 'Add from, to, and step to use these'
            : pairs
              ? `${pairs.length} pairs: ${listed(pairs)} ${u}`
              : 'From, to, step'
        }</span>`
      })
    ),
    setRow(
      'dbFine',
      'Lighter Dumbbells',
      boxRow('Lighter Dumbbells', html`${box('fine', 'Smaller step')}${box('fineTo', 'Up to')}`, {
        sub: lone ? 'Add both to use them' : 'Their step, and up to what',
        tip: `Many racks step smaller at the light end, like ${DB_EXAMPLE.lb.fine} lb up to ${DB_EXAMPLE.lb.fineTo}, or ${DB_EXAMPLE.kg.fine} kg up to ${DB_EXAMPLE.kg.fineTo}. Leave blank if yours doesn't.`
      }),
      'lighter end steps by'
    )
  ];
}
/** The plates on hand: the usual ones, the small change plates and the lifter's own, each on or off, and a field for one more. */
function plateRow(u: 'lb' | 'kg'): TemplateResult {
  const usual = usualPlates(u),
    on = gymOf()?.plates ?? usual,
    list = [...new Set([...usual, ...CHANGE_PLATES[u], ...on])].sort((a, b) => b - a);
  return html`<div class="stk">${rowHead('Plates on Hand', {
    sub: 'Tap one your gym does not have',
    tip: 'A barbell is loaded with these plates, a pair at a time, so its suggested loads are ones they make. A plate-loaded machine steps by two of the smallest, one a side; a landmine by one.'
  })}<div class="chips u-mt8" role="group" aria-label="Plates on hand">${list.map(
    p =>
      html`<button type="button" class=${on.includes(p) ? 'chip on' : 'chip'} aria-pressed=${String(on.includes(p))} ${tap('gymPlate', { v: p })}>${fmtG(p)}</button>`
  )}</div><div class="row u-mt8 addone"><input type="text" inputmode="decimal" autocomplete="off" id="gymPlateNew" aria-label=${`Another plate, in ${u}`} placeholder=${`Another plate, ${u}`}><button type="button" class="btn sm" data-act="gymPlateAdd">Add</button></div></div>`;
}
/** Every machine the lifter named, with the lift it is on. */
const machineRows = (): SetList['rows'] =>
  state.exercises.flatMap(e =>
    Object.entries(machineNamesOf(e)).map(([k, name]) =>
      setRow(
        `machine-${e.id}-${k}`,
        name,
        navRow(name, 'liftOpen', { sub: exName(e.id), data: { ex: e.id } }),
        'machine'
      )
    )
  );
/** "Your Gym". */
export function gymLists(): SetList[] {
  const g = gymOf(),
    u = gymUnit(),
    machines = machineRows();
  return [
    {
      rows: [
        setChoice(
          'unit',
          'Units',
          [
            ['lb', 'lb and Inches'],
            ['kg', 'kg and cm']
          ],
          { sub: 'Everywhere in the app', was: 'measurements pounds lbs kilograms metric imperial' }
        ),
        setRow(
          'gymUnit',
          'Weights Labelled In',
          choiceRow(
            'Weights Labelled In',
            'gymUnit',
            [
              ['lb', 'lb'],
              ['kg', 'kg']
            ],
            u,
            {},
            {
              sub: u === appU() ? 'At your gym' : `Suggestions show in ${appU()}, on the ${u} weights below`,
              tip: "Type the weights as they are labelled in your gym. Suggestions show in the app's unit and land on these weights. One lift can differ, from the unit beside its weight."
            }
          )
        )
      ]
    },
    {
      title: `What It Has, in ${u}`,
      rows: [
        setBox('barKg', 'Bar Weight', '45', {
          sub: appU() === u ? undefined : `In ${appU()}`,
          tip: "Suggested barbell loads are this bar and the plates on hand. A lift's own bar, such as a trap or EZ bar, is set in its exercise editor."
        }),
        setRow('plates', 'Plates on Hand', plateRow(u), 'another plate small plates'),
        ...dumbbellRows(u),
        setRow(
          'kb',
          'Kettlebells',
          boxRow(
            'Kettlebells',
            smallBox('Kettlebells', g?.kb ? g.kb.map(fmtG).join(', ') : '', KB_EXAMPLE[u], { gym: 'kb' }),
            {
              sub: 'Any order, commas between'
            }
          )
        ),
        setRow(
          'stack',
          'Cable and Machine Stacks',
          boxRow(
            'Cable and Machine Stacks',
            smallBox('Step between plates', g?.stack ? fmtG(g.stack) : '', STACK_EXAMPLE[u], { gym: 'stack' }),
            {
              sub: 'The step between plates',
              tip: 'The usual step between pins on your cable and machine stacks. A machine that differs gets its own step in its exercise.'
            }
          ),
          'cable and machine stacks step by'
        )
      ],
      after: g ? html`<button type="button" class="btn sm" data-act="gymClear">Clear My Gym</button>` : nothing
    },
    {
      title: 'Machines',
      rows: machines.length
        ? machines
        : [
            setRow(
              'machines',
              'Machines',
              html`<div class="nav">${rowHead('None Named', { sub: 'Name one from its lift in a workout, and it keeps its own weights' })}</div>`,
              'equipment'
            )
          ]
    }
  ];
}
/** What the page does, for its explanation. */
export const GYM_HOW = `Set what your gym has, and suggestions use only loads you can make. Blank: each lift goes up by its equipment's usual step, and dumbbells by what you log. A step set on a lift or in your plan still wins.`;

/* ---------- what changes it ---------- */

/* A session in progress takes the new loads on exercises with nothing ticked
   yet; typed loads are never touched (refreshEx, the session's). */
function gymRefresh(): void {
  invalidate();
  const d = state.draft;
  if (d) for (const id of new Set(d.ex.map(b => b.exId))) refreshEx(id);
}
function gymSave(g: Gym): void {
  const c = gymClean({ ...g });
  if (JSON.stringify(c || null) === JSON.stringify(gymOf() || null)) {
    rerenderKeepScroll();
    return;
  }
  act(
    () => {
      if (c) state.settings.gym = c;
      else delete state.settings.gym;
      gymRefresh();
    },
    { core: true, undo: true }
  );
  rerenderKeepScroll();
}
function gymInput(t: HTMLInputElement): void {
  const k = t.dataset.gym || '';
  const v = t.value.trim();
  const g = gymNext();
  if (k === 'kb') {
    g.kb = v ? v.split(/[;,\s]+/).flatMap(x => (numIn(x) == null ? [] : [numIn(x) ?? 0])) : [];
    gymSave(g);
    return;
  }
  if (k === 'stack') {
    const n = numIn(v);
    if (n == null) delete g.stack;
    else g.stack = n;
    gymSave(g);
    return;
  }
  // A dumbbell field's key after its db. (data-gym="db.lo").
  const f = k.slice('db.'.length);
  if (f !== 'lo' && f !== 'hi' && f !== 'st' && f !== 'fine' && f !== 'fineTo') return;
  const d: DbTyped = { ...(dbTyped() || g.db || {}) };
  const n = numIn(v);
  if (n == null) delete d[f];
  else d[f] = n;
  if (!Object.keys(d).length) {
    ui.gymDb = null;
    delete g.db;
    gymSave(g);
    return;
  }
  // A rack: saved. The smaller step needs both its fields; until then the rack is used without it and the typed one stays on screen.
  const rack = asRack(d);
  if (rack && dbListOf(rack)) {
    g.db = rack;
    ui.gymDb = (d.fine == null) !== (d.fineTo == null) ? d : null;
    gymSave(g);
    return;
  }
  // Not a rack yet: keep what was typed on screen only, and take the old rack out of use.
  ui.gymDb = d;
  if (g.db) {
    delete g.db;
    gymSave(g);
  } else rerenderKeepScroll();
}
/** A Your gym field left (data-gym, on change). */
export function gymField(t: Field): void {
  // Every Your gym field is a text input.
  if (t instanceof HTMLInputElement) gymInput(t);
}

/** The page's taps. */
export const GYM_ACTS: Readonly<Record<string, (t: { dataset: DOMStringMap }) => void>> = {
  gymUnit(t) {
    const v: 'lb' | 'kg' = t.dataset.v === 'kg' ? 'kg' : 'lb';
    if (v === gymUnit()) return;
    const go = (): void => {
      ui.gymDb = null;
      ui.gymU = v;
      if (gymOf())
        act(
          () => {
            delete state.settings.gym;
            gymRefresh();
          },
          { core: true, undo: true }
        );
      rerenderKeepScroll();
    };
    // Weights typed in one unit mean nothing in the other, so they are cleared, with Undo, rather than converted to odd numbers.
    if (gymOf() || ui.gymDb)
      confirmBox(
        `Switch to ${v}?`,
        `The weights typed here are in ${gymUnit()} and are cleared. Type them again in ${v}.`,
        `Switch to ${v}`,
        () => {
          go();
          sayWith('gymIn', { unit: v });
        }
      );
    else go();
  },
  /* A plate tapped: a usual one turns on or off; one the lifter added goes (an added plate has no off state to
     keep, and adding it again is one tap). Every usual plate and nothing else is the default, stored as no list. */
  gymPlate(t) {
    const g = gymNext();
    const all = usualPlates(g.u);
    const v = +(t.dataset.v || '');
    const had = Array.isArray(g.plates) ? g.plates.slice() : all.slice();
    const on = had.includes(v) ? had.filter(x => x !== v) : [...had, v];
    if (!on.length) {
      say('keepOnePlate');
      return;
    }
    if (on.length === all.length && all.every(x => on.includes(x))) delete g.plates;
    else g.plates = on.sort((a, b) => b - a);
    gymSave(g);
  },
  /* A plate the usual list does not have (V 2026-11-07: "at other gyms there might be just standard one KG
     plates"), typed as it is labelled, in the gym's unit. */
  gymPlateAdd() {
    const el = document.getElementById('gymPlateNew');
    const v = el instanceof HTMLInputElement ? numIn(el.value.trim()) : null;
    const g = gymNext();
    if (v == null || !plateOk(g.u, v)) {
      sayWith('plateWeight', { most: `${fmtG(PLATE_MAX[g.u])} ${g.u}` });
      return;
    }
    const had = Array.isArray(g.plates) ? g.plates.slice() : usualPlates(g.u);
    if (had.some(x => Math.abs(x - v) < EPS_SAME)) {
      say('plateTwice');
      return;
    }
    if (had.length >= PLATES_MOST) {
      sayWith('platesMost', { most: PLATES_MOST });
      return;
    }
    g.plates = [...had, v].sort((a, b) => b - a);
    gymSave(g);
  },
  gymClear() {
    ui.gymDb = null;
    act(
      () => {
        delete state.settings.gym;
        gymRefresh();
      },
      { core: true, undo: true }
    );
    rerenderKeepScroll();
    say('gymCleared');
  }
};
