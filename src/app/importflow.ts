/* ---------- importing workouts (V's ask of 2026-09-28) ----------
   Any log a person already keeps comes in the same way: text pasted from
   Notes (or copied from a photo of a handwritten log with the iPhone's Live
   Text), a spreadsheet (a CSV or .xlsx file, or cells copied and pasted),
   and the CSV exports of Strong and Hevy. An Ironlog backup still restores
   the whole log (importData). Nothing is saved until the preview is
   confirmed: it shows what was understood, the unit, which library exercise
   each name was matched to (changeable, or a new custom exercise), lines that
   were not understood, and sessions already in the log, which are skipped so
   importing the same file twice adds nothing. A session that matches a day of
   the routine in use, by its name or its lifts, joins that day as one logged
   here does, unless the lifter keeps them as freestyle; the rest are
   freestyle. Weigh-ins come in for the days the log has none. Undo
   reverses the whole import. Numbers stay in the file's unit until the
   preview. The readers (rows, dates, names, sets, notes) are importing.ts's;
   the preview's sheet is sheetsimport.ts's. */

import {
  addDays,
  andList,
  count,
  dayOfWeek,
  daysBetween,
  isDate,
  median,
  MINUTE_S,
  today,
  uid,
  WEEK_DAYS
} from './util';
import { KM_MI, LB, TYPED_STEP, onStep } from './units';
import { LIB_NAMES_BEFORE, ML, equipAsSaved, onMachines } from './library';
import { dropStarter, routineSig } from './routines';
import { offTarget } from './formulas';
import { fmtDate } from './format';
import {
  GENERIC_WORKOUT,
  IMPORT_DAYS,
  IMPORT_REPEATS,
  IMP_ALIAS,
  impFromTable,
  impFromText,
  impGuess,
  impHeader,
  impNorm,
  impRows,
  impTextSets,
  impXlsx,
  isWeighIns
} from './importing';
import type { ImpRead } from './importing';
import { cleanCardio, normalize, starterSigs } from './normalize';
import { log, unreadableForget, unreadableRaw } from './storage';
import { arr, BW_MAX_KG, BW_MIN_KG, parseJson } from './records';
import { cloudStop } from './sync';
import { realCount } from './chunks';
import { activeRoutine, appU, bodyU, EX, freeMode, IDX, saidLoad } from './live';
import { cloud, setState, showTab, state, ui } from './store';
import type { ImpInputModal, ImpPreviewModal, ImpTable } from './modals';
import type { Bodyweight, CardioEntry, Exercise, Unit, Sides } from './types';
import type { State } from './store';
import { act } from './act';
import { isDayLabel, machineLabels, newItem } from './display';
import { closeModal, confirmBox, openModal, render, renderModal } from './page';
import { say, sayWith } from './toast';
import { parkSettle } from './park';
import type { Tap } from './workstate';
import { pickName } from './machines';
import { pageTo } from './frame';
import { isMain, extrasOf } from './setkinds';

/** A name's match to the library: the share of words in common it needs to be picked, and what a word of equipment or of a variant that differs costs. */
const MATCH = { pickAt: 0.6, eqOff: 0.5, modOff: 0.7, shown: 8 } as const;
/** The characters of a new exercise's name and of an imported session's name. */
const NAME_CHARS = 60;
/** Loads and reps that read as misread: a weighted lift under 5 lb (2.3 kg), or a set past 30 reps. */
const ODD = { kg: 2.3, reps: 30 } as const;
/** The days of a routine made from an import that its message names. */
const SAID_DAYS = 4;

/* Equipment words a name may carry, and the equipment each means. */
const EQW: Readonly<Record<string, string>> = {
  db: 'dumbbell',
  bb: 'barbell',
  cable: 'cable',
  machine: 'machine',
  smith: 'smith'
};
/* Words that make a different exercise: one side having it and the other not costs a lot. */
const MOD = [
  'incline',
  'decline',
  'reverse',
  'seated',
  'standing',
  'lying',
  'single',
  'one',
  'close',
  'wide',
  'front',
  'rear',
  'hammer',
  'preacher',
  'sumo',
  'rdl',
  'hack',
  'split',
  'bulgarian',
  'goblet',
  'overhead',
  'assisted',
  'weighted',
  'deficit',
  'pause',
  'spider',
  'concentration',
  'upright',
  'face'
] as const;
/** The names the library gave a lift before it renamed it, read as aliases of the lift: an import naming it as before finds it first. */
const NAMED_BEFORE: Readonly<Record<string, string>> = Object.fromEntries(
  Object.entries(LIB_NAMES_BEFORE).flatMap(([id, names]) => names.map(n => [impNorm(n).join(' '), id]))
);
/** The library's exercises a name may be, best first, with how well each matches (1 for an alias). */
export function impMatch(name: unknown): { id: string; sc: number }[] {
  const a = new Set(impNorm(name));
  if (!a.size) return [];
  const out: { id: string; sc: number }[] = [];
  // An alias by the name alone, or by the name without its equipment word when the equipment agrees ("Deadlift (Barbell)").
  let al: string | null = IMP_ALIAS[[...a].join(' ')] || NAMED_BEFORE[[...a].join(' ')] || null;
  if (!al) {
    const eq = [...a].filter(w => EQW[w]);
    const bare = [...a].filter(w => !EQW[w]).join(' ');
    const c = IMP_ALIAS[bare];
    const e0 = eq[0];
    if (c && eq.length === 1 && e0 && state.exercises.some(e => e.id === c && e.equip === EQW[e0])) al = c;
  }
  if (!(al && state.exercises.some(e => e.id === al && !e.archived))) al = null;
  else out.push({ id: al, sc: 1 });
  for (const e of state.exercises) {
    if (e.archived) continue;
    const b = new Set(impNorm(e.name));
    if (!b.size) continue;
    let hit = 0;
    for (const w of a) if (b.has(w)) hit++;
    if (!hit) continue;
    const union = new Set([...a, ...b]).size;
    let sc = hit / union;
    // Equipment named on one side and a different one on the other is a different exercise.
    const eq = ['db', 'bb', 'cable', 'machine', 'smith'];
    const ea = eq.filter(w => a.has(w)),
      eb = eq.filter(w => b.has(w));
    if (ea.length && eb.length && !ea.some(w => eb.includes(w))) sc *= MATCH.eqOff;
    for (const w of MOD) if (a.has(w) !== b.has(w)) sc *= MATCH.modOff;
    if (e.id !== al) out.push({ id: e.id, sc });
  }
  return out.sort((x, y) => y.sc - x.sc).slice(0, MATCH.shown);
}

/** The import sheet's first step open, or null. */
const inputOpen = (): ImpInputModal | null => {
  const m = ui.modal;
  return m && m.kind === 'imp' && m.step === 'input' ? m : null;
};
/** The text pasted in the first step into its sheet, as it stands: the sheet is drawn with it when an error is said there, or Cancel comes back to it. */
function readPaste(): string {
  const el = document.getElementById('impText');
  const text = el instanceof HTMLTextAreaElement ? el.value : '';
  const m = inputOpen();
  if (m) {
    m.text = text;
    m.err = '';
  }
  return text;
}
/** The import sheet's first step, with what went wrong: said on the one open, its text kept, else opened. */
function inputStep(err: string): void {
  const m = inputOpen();
  if (m) {
    m.err = err;
    renderModal();
  } else openModal({ kind: 'imp', step: 'input', text: '', err });
}

/** Reads a file or pasted text and opens the preview (a backup restores the log instead). */
export async function impStart(input: { file?: File | undefined; text?: string | undefined } | null): Promise<void> {
  try {
    let rows: string[][] | null = null,
      text: string | null = null;
    if (input && input.file) {
      const f = input.file;
      const nm = (f.name || '').toLowerCase();
      if (/\.json$/.test(nm) || f.type === 'application/json') {
        importData(await f.text());
        return;
      }
      if (/\.xlsx$/.test(nm)) {
        try {
          rows = await impXlsx(await f.arrayBuffer());
        } catch (e) {
          // Said on the sheet: a phone that cannot open .xlsx, or a sheet that cannot be read.
          inputStep(
            e instanceof Error && e.message === 'old'
              ? "This phone can't open .xlsx files. Save the sheet as CSV and try again."
              : e instanceof Error && e.message === 'big'
                ? 'That spreadsheet is too large to read here. Save the sheet you need as CSV and try again.'
                : 'That spreadsheet could not be read. Save it as CSV and try again.'
          );
          return;
        }
      } else if (/\.(xls|numbers|pdf|docx?)$/.test(nm)) {
        inputStep('Save it as CSV, or copy the cells and paste them here, and try again.');
        return;
      } else text = await f.text();
    } else text = String((input && input.text) || '');
    if (text != null) {
      const t = text.trim();
      if (!t) {
        inputStep('Paste your log or choose a file.');
        return;
      }
      if (/^\s*\{/.test(t) && /"sessions"/.test(t)) {
        importData(t);
        return;
      }
      rows = impRows(t);
      // A table only when its first row names real columns, or cells were pasted (tabs); notes with commas stay notes.
      const head = rows && rows[0];
      if (
        head &&
        Object.keys(impHeader(head)).filter(k => ['date', 'ex', 'r', 'w', 'bw'].includes(k)).length < 2 &&
        !/\t/.test(t.split(/\r?\n/)[0] || '')
      )
        rows = null;
      if (!rows) {
        openPreview(impFromText(t), null);
        return;
      }
    }
    if (!rows || !rows[0]) {
      inputStep("Couldn't read that.");
      return;
    }
    const map = impHeader(rows[0]);
    // Without a weight column every load would read 0, so that also asks which column is which.
    openPreview(
      isWeighIns(map) ||
        (map['ex'] != null && (map['r'] != null || map['secs'] != null) && map['w'] != null && map['date'] != null)
        ? impFromTable(rows, map)
        : { sessions: [], needMap: true },
      { rows, map }
    );
  } catch (e) {
    log('import', e);
    inputStep("Couldn't read that.");
  }
}

/** The machine-help versions of the lifts a minus weight is written on. */
const ASSISTED: Readonly<Record<string, string>> = {
  pullup: 'assistPullup',
  chinup: 'assistPullup',
  dips: 'assistDip',
  triDips: 'assistDip'
};
/** Opens the preview of what was read: each name matched to the library (a new exercise when nothing matches well), the unit, and today for sessions with no date. */
function openPreview(res: ImpRead, tab: ImpTable | null): void {
  const names = [...new Set(res.sessions.flatMap(x => x.items.map(i => i.name)))];
  /* Built from pairs: a name from a lifter's file becomes an own key whatever
     it is ("__proto__" or "constructor" included). */
  const pickE: [string, string][] = [],
    guessE: [string, ImpPreviewModal['guess'][string]][] = [];
  for (const n of names) {
    const c = impMatch(n);
    const c0 = c[0];
    let id = c0 && c0.sc >= MATCH.pickAt ? c0.id : 'new';
    // Help written as a minus weight means the assisted machine.
    const neg = res.sessions.some(x => x.items.some(i => i.name === n && i.sets && i.sets.some(q => q.w < 0)));
    if (neg && id !== 'new' && !EX(id).assist) {
      const as = ASSISTED[id];
      id = as && state.exercises.some(e => e.id === as) ? as : 'new';
    }
    pickE.push([n, id]);
    const g = impGuess(n);
    guessE.push([n, neg && id === 'new' ? { ...g, assist: true, equip: 'machine' } : g]);
  }
  const pick = Object.fromEntries(pickE),
    guess = Object.fromEntries(guessE);
  const from = ui.modal && ui.modal.kind === 'imp' ? ui.modal : undefined;
  openModal({
    kind: 'imp',
    step: 'preview',
    // The step it was read from, which Cancel goes back to, its text as pasted.
    back: from,
    res,
    tab,
    pick,
    guess,
    // A scale's list with no unit is read in the lifter's own for bodyweight, anything else in the app's.
    unit: res.unit || (res.sessions.length ? appU() : bodyU()),
    unitKnown: !!res.unit,
    date: today(),
    join: true
  });
}

/** A new exercise an import makes: normalize completes it (one side at a time, false) when the log takes it in. */
type NewExercise = Omit<Exercise, 'perSide'> & { perSide?: boolean };
/** One set as it would be saved: load in kilograms, reps, effort, and whether it was a warm-up or a drop set. */
interface BuiltSet {
  w: number;
  r: number;
  rir: number | null | undefined;
  warm: boolean;
  drop: boolean;
  /** The unit the file wrote its load in. */
  u?: Unit | undefined;
  /** Its partials and its two sides' reps (LoggedSet). */
  pt?: number;
  lr?: Sides;
}
/** A session as an import would save it (normalize completes it). */
interface BuiltSession {
  id: string;
  date: string;
  dayIdx: number;
  dayId: string | null;
  dayName: string;
  routineId: string;
  free: true | undefined;
  ex: { exId: string; note: string; rr: null; sets: BuiltSet[]; mc?: string; vr?: string }[];
  notes: string;
  durMin: number | null;
  deload: boolean;
  light: false;
}
/** What the preview would save: the sessions not in the log yet, the routine's day each matches (ownDays), each session's supersets from the file, the cardio, the weigh-ins, and what was left out and why. */
interface ImpBuilt extends FileWeighIns {
  sessions: BuiltSession[];
  days: ReadonlyMap<string, RoutineOut['days'][number]>;
  ssOf: Record<string, Record<string, string>>;
  cardio: CardioEntry[];
  cardioNoTime: number;
  dup: number;
  bad: string[];
  odd: string[];
  timedOff: number;
  newEx: NewExercise[];
  /** The names of the machines the import adds, by lift and the machine's key (fileMachines). */
  machineNames: Record<string, Record<string, string>>;
}
/** The exercises the preview makes, by the file's name for each: one for every name picked as new, guessed from its name. */
function newExercises(m: ImpPreviewModal): Record<string, NewExercise> {
  const allTimed = (n: string) =>
    m.res.sessions.every(x =>
      x.items.every(i => i.name !== n || (i.sets && i.sets.length && i.sets.every(q => q.timed)))
    );
  const newExE: [string, NewExercise][] = [];
  for (const n in m.pick)
    if (m.pick[n] === 'new') {
      const g = m.guess[n] || impGuess(n);
      const e: NewExercise = {
        id: 'c_' + uid(),
        name: n.slice(0, NAME_CHARS),
        primary: g.primary,
        secondary: [],
        equip: g.equip,
        bw: g.equip === 'bodyweight' || !!g.assist,
        rare: false,
        note: '',
        custom: true,
        archived: false
      };
      if (g.assist) e.assist = true;
      if (!m.res.text && allTimed(n)) e.timed = true;
      newExE.push([n, e]);
    }
  // From pairs, as the picks are (openPreview): a name from the file is an own key whatever it is.
  return Object.fromEntries(newExE);
}

/** The built sessions not in the log yet, and how many were (below). */
function notInLog(out: BuiltSession[]): { fresh: BuiltSession[]; dup: number } {
  /* Date, lifts, reps and each load as written, in its own unit: the same file imported again with the other unit
     choice has the same numbers in another unit, so it is the same sessions, and not added a second time; read in
     kilograms every load differed, so loads were left out, and a second session on one day with the same lifts and reps
     and other loads was taken for the first and skipped. */
  // A load as written: how many of its unit's 0.05 steps it is.
  const asWritten = (q: { w: number; u?: Unit | undefined }): number =>
    Math.round((q.u === 'lb' ? q.w / LB : q.w) / TYPED_STEP);
  const fp = (ss: {
    date: string;
    ex: { exId: string; sets: { r: number | null; w: number; u?: Unit | undefined }[] }[];
  }): string =>
    ss.date +
    '|' +
    ss.ex
      .map(b => b.exId + ':' + b.sets.map(q => `${q.r}@${asWritten(q)}`).join(','))
      .sort()
      .join(';');
  const have = new Set(state.sessions.map(fp));
  const seen = new Set<string>();
  const fresh: BuiltSession[] = [];
  let dup = 0;
  for (const ss of out) {
    const k = fp(ss);
    if (have.has(k) || seen.has(k)) {
      dup++;
      continue;
    }
    seen.add(k);
    fresh.push(ss);
  }
  return { fresh, dup };
}

/** The cardio the preview would save (below), how many entries had no time, and how many were in the log already. */
function fileCardio(m: ImpPreviewModal): { cardio: CardioEntry[]; cardioNoTime: number; dup: number } {
  /* Cardio from the file: minutes from its time, distance in the file's
     unit (km beside kg, miles beside lb, as Strong writes it). An entry with
     no time cannot be saved (minutes are required) and is counted instead.
     One already in the log (same date, kind and minutes) is skipped. The app's
     own file says the minutes, heart rate, when, note and km. */
  const cardio: CardioEntry[] = [];
  let cardioNoTime = 0,
    dup = 0;
  for (const c of m.res.cardioRows || []) {
    const min = c.min || Math.round(c.secs / MINUTE_S);
    if (!(min > 0)) {
      cardioNoTime++;
      continue;
    }
    if (state.cardio.some(x => x.date === c.date && x.kind === c.kind && x.min === min)) {
      dup++;
      continue;
    }
    cardio.push(
      cleanCardio({
        id: uid(),
        date: c.date,
        kind: c.kind,
        min,
        hr: c.hr || null,
        when: c.when || 'solo',
        note: c.note || '',
        dist: c.km != null ? c.km : c.dist > 0 ? (m.unit === 'kg' ? c.dist : c.dist * KM_MI) : null
      })
    );
  }
  return { cardio, cardioNoTime, dup };
}

/** The weigh-ins an import would save, oldest first, and how many it leaves out: on a day the log has one, and with a number or a date no weigh-in has. */
interface FileWeighIns {
  weighIns: Bodyweight[];
  weighInsHad: number;
  weighInsOff: number;
}
function fileWeighIns(m: ImpPreviewModal): FileWeighIns {
  const read = (m.res.weighIns || []).map(x => ({
    date: x.date || m.date,
    kg: (x.u || m.unit) === 'kg' ? x.v : x.v * LB
  }));
  /* One a day, as the app keeps: the day's last. A file lists its days oldest or newest first, and the weigh-ins of a
     day with them. A day the lifter has weighed in on keeps the weigh-in the log has. */
  const first = read[0],
    last = read[read.length - 1];
  if (first && last && first.date > last.date) read.reverse();
  const had = new Set(state.bodyweights.filter(b => !b.demo).map(b => b.date));
  const inLog = new Set<string>();
  const byDay = new Map<string, Bodyweight>();
  let weighInsOff = 0;
  for (const { date, kg } of read)
    if (!(kg >= BW_MIN_KG && kg <= BW_MAX_KG) || date > today()) weighInsOff++;
    else if (had.has(date)) inLog.add(date);
    else byDay.set(date, { id: uid(), date, kg, demo: false });
  const weighIns = [...byDay.values()].sort((a, b) => (a.date < b.date ? -1 : 1));
  return { weighIns, weighInsHad: inLog.size, weighInsOff };
}

/** Sessions as they would be saved, and which are already in the log. */
export function impBuild(m: ImpPreviewModal): ImpBuilt {
  const conv = m.unit === 'kg' ? (v: number) => v : (v: number) => v * LB;
  const out: BuiltSession[] = [];
  /* Each session's supersets from the file (Hevy's superset_id), by lift, for
     the routine an import makes; sessions keep none. */
  const ssOf: Record<string, Record<string, string>> = {};
  const bad: string[] = [];
  const odd: string[] = [];
  let timedOff = 0;
  const newEx = newExercises(m);
  const labelled = new Map<BuiltSession['ex'][number], string>();
  for (const x of m.res.sessions) {
    const date = x.date || m.date;
    const ex: BuiltSession['ex'] = [];
    const sid = uid(),
      grp: Record<string, string> = {};
    for (const it of x.items) {
      const exo: ReturnType<typeof EX> =
        m.pick[it.name] === 'new' ? newEx[it.name] || EX('') : EX(m.pick[it.name] || '');
      const fileSets = it.sets || [];
      // A set timed in seconds on a lift that counts reps would turn seconds into reps: left out and counted.
      if (!it.setsText && !exo.timed && fileSets.some(q => q.timed)) timedOff += fileSets.filter(q => q.timed).length;
      const sets: BuiltSet[] | null = it.setsText
        ? impTextSets(it, exo, conv, m.unit)
        : fileSets
            .filter(q => exo.timed || !q.timed)
            .map(s => ({
              w: s.u ? (s.u === 'kg' ? s.w : s.w * LB) : conv(s.w),
              r: s.r,
              rir: s.rir,
              warm: s.warm,
              drop: s.drop && !s.warm,
              // The row's unit, else the file's: the unit the load was written in. A number no lifter types there (60 kg
              // written as 132.28 lb) was rounded from the other unit, so it is in neither (loadsteps.ts unitOfIn).
              u: onStep(s.w, TYPED_STEP) ? (s.u ?? m.unit) : undefined,
              ...extrasOf(s)
            }));
      if (!sets || !sets.length) {
        if (!bad.includes(it.name)) bad.push(it.name);
        continue;
      }
      // Assisted: files write the help as a plus or a minus number; it is help either way. Other lifts never go below 0.
      for (const q of sets) {
        if (exo.assist) q.w = -Math.abs(q.w);
        else if (q.w < 0) q.w = 0;
      }
      /* Reads that are probably wrong, so a misread line does not go in
         without a word: a weighted lift under 5 lb (2.3 kg) or a set
         past 30 reps. Shown in the preview to check; nothing is changed. */
      if (!exo.bw && !exo.timed)
        for (const q of sets)
          if ((q.w > 0 && q.w < ODD.kg) || q.r > ODD.reps) {
            // As read from the file, in the unit it was read in (saidLoad).
            odd.push(`${exo.name} ${saidLoad(exo, q.w, q.u)} x ${q.r}${x.date ? `, ${fmtDate(x.date)}` : ''}`);
            break;
          }
      /* A variation that counts with a lift the log holds is read as that lift named by it, as a workout saves it
         (model.ts liftOfIn). A lift's sets across rows of the same exercise stay together. */
      const of = exo.of && state.exercises.some(e => e.id === exo.of) ? exo.of : null;
      const prev = ex.find(b => b.exId === (of || exo.id) && (b.vr || null) === (of ? exo.id : null));
      if (prev) prev.sets.push(...sets);
      else {
        const b = { exId: of || exo.id, note: it.note || '', rr: null, sets, ...(of ? { vr: exo.id } : {}) };
        ex.push(b);
        // The machine the app's own file names, put on each session below (fileMachines), for a lift saved as a machine lift.
        if (it.machine && onMachines({ equip: equipAsSaved(exo) })) labelled.set(b, it.machine);
      }
      if (it.ss) grp[exo.id] = it.ss;
    }
    if (ex.length && Object.keys(grp).length) ssOf[sid] = grp;
    // The note and minutes the app's own file carries.
    if (ex.length)
      out.push({
        id: sid,
        date,
        dayIdx: 0,
        dayId: null,
        dayName: (x.name || '').slice(0, NAME_CHARS) || 'Imported',
        routineId: '',
        free: true,
        ex,
        notes: x.note || '',
        durMin: x.durMin || null,
        deload: !!x.deload,
        light: false
      });
  }
  const { fresh, dup: dupSessions } = notInLog(out);
  const own = ownDays();
  const machineNames = fileMachines(fresh, labelled);
  const { cardio, cardioNoTime, dup: dupCardio } = fileCardio(m);
  const dup = dupSessions + dupCardio;
  return {
    sessions: fresh,
    days: new Map(
      fresh.flatMap(x => {
        const d = dayOf(own, x);
        return d ? [[x.id, d]] : [];
      })
    ),
    ...fileWeighIns(m),
    ssOf,
    cardio,
    cardioNoTime,
    dup,
    bad,
    odd,
    timedOff,
    newEx: Object.values(newEx).filter(e => fresh.some(ss => ss.ex.some(b => b.exId === e.id))),
    machineNames
  };
}

/* The machines the app's own file names (its machine column, actsapp.ts exportCSV), each the same on every row of it: a
   label that is one of the lift's machines here (machineLabels: its name, or the day a machine with none was first used)
   is that machine, so a file read into a log whose lift has machines of those names joins them; any other is a machine
   of its own, keyed by the id of its first session in the file, as a machine added in a workout is by the session that
   began it, and named by the label unless that is a day (a machine with no name, as the file writes one). */
/** Puts each labelled exercise of `out` on its machine (above); the names of the machines added, by lift and key. */
function fileMachines(
  out: BuiltSession[],
  labelled: ReadonlyMap<BuiltSession['ex'][number], string>
): Record<string, Record<string, string>> {
  const names: Record<string, Record<string, string>> = {};
  const keys = new Map<string, Map<string, string>>();
  for (const ss of [...out].sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0)))
    for (const b of ss.ex) {
      const label = labelled.get(b);
      if (!label) continue;
      let byLabel = keys.get(b.exId);
      if (!byLabel) {
        byLabel = new Map([...machineLabels(b.exId)].map(([k, l]) => [l, k]));
        keys.set(b.exId, byLabel);
      }
      let key = byLabel.get(label);
      if (!key) {
        key = ss.id;
        byLabel.set(label, key);
        if (!isDayLabel(label)) names[b.exId] = { ...(names[b.exId] || {}), [key]: label };
      }
      pickName(b, key);
    }
  return names;
}

/** How a routine is made from an import: the sessions that make a day, the days at most, the share of sessions the days must hold, the latest sessions a day's lifts are read from, the most sets an item takes, the highest RIR, the longest cycle in days, and the most rounds a week the days come round. */
const FROM_LOG = {
  sameAt: 0.5,
  days: 7,
  cover: 0.8,
  latest: 3,
  sets: 10,
  rir: 4,
  cycle: 14,
  rounds: 3,
  name: 40
} as const;
/** An order after any lift of the latest session, for a lift last done in an older one, and for one in none. */
const ORDER = { older: 100, none: 999 } as const;
/** The nearest common rep range to a lift's usual reps (a convention): each range by the most reps it takes. */
const USUAL_RANGES: readonly (readonly [number, readonly [number, number]])[] = [
  [3, [1, 3]],
  [5, [3, 5]],
  [8, [6, 8]],
  [10, [8, 10]],
  [12, [10, 12]],
  [15, [12, 15]]
];
/** The rep range past the last of those. */
const HIGH_RANGE: readonly [number, number] = [15, 20];
/** The letter A's code, for days named Day A, Day B. */
const LETTER_A = 65;
type Sess = State['sessions'][number];
type RoutineOut = State['routines'][number];
/** Sessions read as one day of a routine made from a log: its name, its sessions in date order, and the lifts of the latest one. */
type Group = { name: string; list: Sess[]; ids: Set<string> };
/** A day a session can be matched to: the day, its name, the lifts done on it, and its weekday (Monday 0) on a routine of fixed weekdays. */
type KnownDay = { day: RoutineOut['days'][number]; name: string; ids: ReadonlySet<string>; on?: number };
/** Sessions in date order. */
const byDate = (a: Sess, b: Sess) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0);
/** The lifts a session did a working set of. */
const liftsOf = (x: { ex: readonly { exId: string; sets: readonly { warm?: boolean | undefined }[] }[] }) =>
  new Set(x.ex.filter(b => b.sets.some(q => !q.warm)).map(b => b.exId));
/** How alike two sets of lifts are: those in both over those in either (Jaccard), 0 when both are empty. */
const jac = (a: ReadonlySet<string>, b: ReadonlySet<string>) => {
  let n = 0;
  for (const v of a) if (b.has(v)) n++;
  const u = a.size + b.size - n;
  return u ? n / u : 0;
};
/** A session's workout name as the file gave it. */
const nameOf = (x: { dayName: string }) => String(x.dayName || '').trim();
/** A workout's name as days are told apart by it. */
const nameKey = (s: string) => s.trim().slice(0, FROM_LOG.name).toLowerCase();
/** The median of the numbers given, the blanks and non-numbers left out. */
const medianOf = (a: number[]) => median(a.filter(v => v != null && isFinite(v)));
/** The common rep range a lift's median reps fall in. */
const usualRange = (r: number): readonly [number, number] => {
  for (const [top, range] of USUAL_RANGES) if (r <= top) return range;
  return HIGH_RANGE;
};
/** A block's working sets: no warm-ups or drops. */
const workSets = (b: Sess['ex'][number]) => b.sets.filter(isMain);

/** Which sessions are off (a deload, a lighter day): tagged so, or most of their lifts read lighter or short of their usual (the one rule). */
function offSessions(): (x: Sess) => boolean {
  const I = IDX();
  const tot: Record<string, number> = {},
    off: Record<string, number> = {};
  for (const id in I.byEx)
    for (const x of I.byEx[id] || []) {
      tot[x.sid] = (tot[x.sid] || 0) + 1;
      if (offTarget(x)) off[x.sid] = (off[x.sid] || 0) + 1;
    }
  return (x: Sess) => x.deload || x.light || ((tot[x.id] || 0) > 0 && (off[x.id] || 0) * 2 >= (tot[x.id] || 0));
}

/** The sessions grouped into days, by their workout names when they are named, else by the lifts in them; and the sessions the days must cover. */
function groupSessions(rec: Sess[], named: boolean, offS: (x: Sess) => boolean): { groups: Group[]; pop: Sess[] } {
  const groups: Group[] = [];
  let pop: Sess[];
  if (named) {
    pop = rec;
    const by = new Map<string, Group>();
    for (const x of rec) {
      const k = nameKey(nameOf(x));
      let g = by.get(k);
      if (!g) {
        g = { name: nameOf(x).slice(0, FROM_LOG.name), list: [], ids: new Set() };
        by.set(k, g);
        groups.push(g);
      }
      g.list.push(x);
    }
  } else {
    pop = rec.filter(x => !offS(x));
    for (const x of pop) {
      const L = liftsOf(x);
      let g: Group | null = null,
        bj = 0;
      for (const q of groups) {
        const j = jac(L, q.ids);
        if (j >= FROM_LOG.sameAt && j > bj) {
          g = q;
          bj = j;
        }
      }
      if (!g) {
        g = { name: '', list: [], ids: L };
        groups.push(g);
      }
      g.list.push(x);
      g.ids = L;
    }
  }
  return { groups, pop };
}

/** One day of the routine from its group: the lifts in at least half of its latest full sessions, in the latest order, each with its sets, rep range and RIR from its latest full session there, and the file's supersets. */
function logDay(
  g: Group,
  offS: (x: Sess) => boolean,
  ssOf: Readonly<Record<string, Readonly<Record<string, string>>>>,
  first: Sess
): KnownDay {
  const full = g.list.filter(x => !offS(x));
  const recent = (full.length ? full : g.list).slice(-FROM_LOG.latest);
  const latest = recent[recent.length - 1] || first;
  const cnt = new Map<string, number>();
  for (const x of recent) for (const id of liftsOf(x)) cnt.set(id, (cnt.get(id) || 0) + 1);
  const order = (id: string) => {
    for (let k = recent.length - 1; k >= 0; k--) {
      const s = recent[k];
      const i = s ? s.ex.findIndex(b => b.exId === id) : -1;
      if (i >= 0) return k === recent.length - 1 ? i : ORDER.older + i;
    }
    return ORDER.none;
  };
  const ids = [...cnt.keys()]
    .filter(id => (cnt.get(id) || 0) * 2 >= recent.length && state.exercises.some(e => e.id === id && !e.archived))
    .sort((a, b) => order(a) - order(b));
  const items = ids.map(id => {
    const ex = EX(id);
    const it = newItem(id);
    let b: Sess['ex'][number] | null = null;
    for (let k = recent.length - 1; k >= 0 && !b; k--) {
      const s = recent[k];
      b = (s && s.ex.find(q => q.exId === id && workSets(q).length)) || null;
    }
    if (!b) return it;
    const ws = workSets(b);
    it.sets = Math.min(FROM_LOG.sets, Math.max(1, ws.length));
    if (!ex.timed) {
      const r = medianOf(ws.map(q => Number(q.r)));
      if (r != null && r > 0) [it.repMin, it.repMax] = usualRange(r);
    }
    // RIR only when most of the sets were rated: one failure set in a file (Strong's F) is not a plan to fail every set.
    const rt = ws.filter(x => x.rir != null);
    const q = rt.length * 2 > ws.length ? medianOf(rt.map(x => Number(x.rir))) : null;
    if (q != null) it.rir = Math.min(FROM_LOG.rir, Math.max(0, Math.round(q)));
    return it;
  });
  /* The file's supersets, from the day's latest session. */
  {
    const sg = (ssOf && ssOf[latest.id]) || {};
    const gid: Record<string, string> = {};
    for (const it of items) {
      const k = sg[it.exId];
      if (k && items.filter(o => sg[o.exId] === k).length > 1) it.ss = gid[k] || (gid[k] = uid());
    }
  }
  return { day: { id: uid(), name: g.name, rest: false, items }, name: g.name, ids: liftsOf(latest) };
}

/** The days in a cycle with rest days, so it runs about as many days a week as they trained (below). */
function cycleOf(days: KnownDay[], perWeek: number): RoutineOut['days'] {
  /* Workouts that come round more than once a week repeat in the cycle (not "3 training days in a 4-day cycle", about 5 a week, for push, pull,
     legs twice a week). The second
     round is a copy of the same days, under the same names. */
  const reps = perWeek >= days.length * 2 ? Math.min(FROM_LOG.rounds, Math.floor(perWeek / days.length)) : 1;
  const seq: RoutineOut['days'] = [];
  for (let r = 0; r < reps; r++)
    days.forEach(d =>
      seq.push(r ? { ...d.day, id: uid(), items: d.day.items.map(it => ({ ...it, uid: uid() })) } : d.day)
    );
  const K = seq.length;
  const L = Math.min(FROM_LOG.cycle, Math.max(K, Math.round((WEEK_DAYS * K) / perWeek)));
  let rest = L - K;
  // Rest days spread after the training days, or after each round when the days repeat (upper, lower, rest, upper, lower, rest, rest).
  const cyc: RoutineOut['days'] = [];
  const restDay = () => ({ id: uid(), name: 'Rest', rest: true, items: [] });
  const K0 = days.length;
  seq.forEach((day, i) => {
    cyc.push(day);
    let k = 0;
    if (reps > 1) {
      if ((i + 1) % K0 === 0) {
        const roundsLeft = reps - (i + 1) / K0 + 1;
        k = Math.floor(rest / roundsLeft);
      }
    } else {
      const left = K - i - 1;
      k = left ? Math.floor(rest / (left + 1)) : rest;
    }
    for (let j = 0; j < k; j++) cyc.push(restDay());
    rest -= k;
  });
  return cyc;
}

/** The day a session was: one of its name, else one with at least half of its lifts. Of several, the one most like it, then the one on its weekday, then the first. */
function dayOf(
  days: readonly KnownDay[],
  x: Pick<BuiltSession, 'date' | 'dayName'> & Parameters<typeof liftsOf>[0]
): KnownDay['day'] | null {
  const lifts = liftsOf(x),
    on = dayOfWeek(x.date);
  const all = days.map(d => ({ d, same: jac(lifts, d.ids), here: d.on === on ? 1 : 0 }));
  const named = all.filter(q => nameKey(q.d.name) === nameKey(nameOf(x)));
  const [best] = (named.length ? named : all.filter(q => q.same >= FROM_LOG.sameAt)).sort(
    (a, b) => b.same - a.same || b.here - a.here
  );
  return best ? best.d.day : null;
}

/** A first run: no log of the lifter's own yet, and the starter routine untouched. The import makes the routine itself, or the picker opens. */
function firstRun(): boolean {
  const R = activeRoutine();
  return !realCount(state) && starterSigs().includes(routineSig(R)) && !state.sessions.some(q => q.routineId === R.id);
}

/** The days of the routine in use that an imported session can join: none on a first run, or in Freestyle. */
function ownDays(): KnownDay[] {
  if (firstRun() || freeMode()) return [];
  const R = activeRoutine();
  return R.days.flatMap((day, i) =>
    day.rest || !day.items.length
      ? []
      : [
          {
            day,
            name: day.name,
            ids: new Set(day.items.map(it => it.exId)),
            ...(R.schedule === 'weekly' ? { on: i } : {})
          }
        ]
  );
}

/** What a session is saved with to be day `d` of routine `R`, as one logged there is: the cycle, the streak and adherence read it. */
const onDay = (R: RoutineOut, d: KnownDay['day']) => ({
  routineId: R.id,
  dayId: d.id,
  dayIdx: R.days.indexOf(d),
  free: undefined
});

/* A routine from an import, on a first run. Someone who brings their
   Strong or Hevy history has a routine already; measuring them against the
   starter they never picked read as 69% adherence, 15 muscles below target
   and "add sets to Lat Pulldown" for someone who had never done one. The
   days are the workouts' own names (the most recent 8 weeks), or, when the
   names cannot tell them apart (Strong calls every untitled workout
   "Morning Workout"), the sessions grouped by the lifts in them (Day A, B).
   Days come in the order they last came round, with rest days so the cycle
   runs about as many days a week as they trained. What each day holds comes
   from its latest 3 full sessions, so a program changed a few weeks ago is
   the program now (a bench moved from 5 x 5 to 3 x 8-10 is not brought back
   as 3 x 3-5): the lifts done in at least half of them, in the
   latest order, and each lift's working sets, a rep range around its reps
   (the nearest common range, a convention) and its RIR from its latest full
   session there. Deload and lighter sessions are left out of that. Returns
   null when nothing repeats; the routine picker opens instead. */
/** A routine made from an imported log, how many days a week it runs, and its days as a session is matched to them; null when nothing repeats. */
export function routineFromLog(
  sessions: readonly Sess[],
  ssOf: Readonly<Record<string, Readonly<Record<string, string>>>>
): { routine: RoutineOut; perWeek: number; days: KnownDay[] } | null {
  const all = sessions.filter(x => !x.demo && x.ex && x.ex.length);
  const first = all[0];
  if (!first) return null;
  const newest = all.reduce((m, x) => (x.date > m ? x.date : m), first.date);
  const rec = all.filter(x => x.date >= addDays(newest, 1 - IMPORT_DAYS)).sort(byDate);
  const offS = offSessions();
  const named = !rec.some(x => GENERIC_WORKOUT.test(nameOf(x)));
  const grouped = groupSessions(rec, named, offS);
  let groups = grouped.groups;
  const pop = grouped.pop;
  /* A file too short for anything to come twice, a week of notes headed Push, Pull and Legs, names its days itself:
     each is a day, by its name. Where some come again, those are the routine and a workout done once is not. */
  const once = named && groups.length > 1 && groups.every(g => g.list.length === 1);
  if (!once) groups = groups.filter(g => g.list.length >= IMPORT_REPEATS);
  if (
    !groups.length ||
    groups.length > FROM_LOG.days ||
    groups.reduce((a, g) => a + g.list.length, 0) < pop.length * FROM_LOG.cover
  )
    return null;
  const lastOf = (g: Group): Sess => g.list[g.list.length - 1] || first;
  groups.sort((a, b) => byDate(lastOf(a), lastOf(b)));
  if (!named)
    groups.forEach((g, i) => {
      g.name = 'Day ' + String.fromCharCode(LETTER_A + i);
    });
  const days = groups.map(g => logDay(g, offS, ssOf, first)).filter(d => d.day.items.length);
  const r0 = rec[0];
  if (!days.length || !r0) return null;
  const span = Math.max(WEEK_DAYS, daysBetween(r0.date, newest) + 1);
  const perWeek = Math.min(WEEK_DAYS, Math.max(1, Math.round(rec.length / (span / WEEK_DAYS))));
  const cyc = cycleOf(days, perWeek);
  return {
    routine: { id: uid(), name: 'From your log', schedule: 'cycle', days: cyc },
    perWeek,
    days
  };
}

/** A backup's text checked and, once confirmed, put in place of the whole log (Undo steps it back); `after` runs once it is in. */
export function importData(text: string, after?: () => void): void {
  // Replacing the log waits for a workout set aside for it (parkSettle).
  if (!parkSettle()) return;
  let obj: unknown;
  try {
    obj = parseJson(text);
  } catch (e) {
    // Text that is not JSON: said, nothing changed.
    say('notBackupText');
    return;
  }
  const o = obj && typeof obj === 'object' ? obj : null;
  const s0 = o && 'state' in o && o.state ? o.state : o;
  const s = s0 && typeof s0 === 'object' ? s0 : null;
  const sessions = arr(s && 'sessions' in s ? s.sessions : undefined);
  if (
    !s ||
    !('exercises' in s && Array.isArray(s.exercises)) ||
    !('routines' in s && Array.isArray(s.routines)) ||
    !sessions
  ) {
    say('notOurBackup');
    return;
  }
  // Validate first and report honestly, rather than importing something that renders once and then throws.
  let clean: State;
  try {
    clean = normalize(s);
  } catch (e) {
    // A backup normalize cannot read: said, nothing changed.
    say('backupUnreadable');
    return;
  }
  const dropped = normalize.dropped;
  if (!clean.sessions.length && sessions.length) {
    say('backupEmpty');
    return;
  }
  const body =
    `This backup has ${clean.sessions.length} workout${clean.sessions.length === 1 ? '' : 's'} and ${clean.routines.length} routine${clean.routines.length === 1 ? '' : 's'}.` +
    (dropped ? ` ${dropped} damaged record${dropped === 1 ? ' was' : 's were'} skipped.` : '') +
    ' It replaces everything in the app. **Undo** can step it back.';
  confirmBox(
    'Replace everything here with this backup?',
    body,
    'Replace My Data',
    () => {
      act(
        () => {
          setState(clean);
          if (!cloud.on) cloudStop(true);
        },
        { undo: true, whole: true }
      );
      closeModal();
      showTab('today');
      render();
      say('backupImported');
      if (after) after();
    },
    true
  );
}

/** What an import brings in, counted, in the order the preview lists it: "12 workouts", "3 cardio entries", "40 weigh-ins", "2 new exercises". */
const importedWords = (b: ImpBuilt): string =>
  'Imported ' +
  [
    b.sessions.length || !(b.cardio.length || b.weighIns.length) ? count(b.sessions.length, 'workout') : '',
    b.cardio.length ? count(b.cardio.length, 'cardio entry', 'cardio entries') : '',
    b.weighIns.length ? count(b.weighIns.length, 'weigh-in') : '',
    b.newEx.length ? count(b.newEx.length, 'new exercise') : ''
  ]
    .filter(Boolean)
    .join(', ');

/** The import sheet open in its preview, or null. */
const preview = (): ImpPreviewModal | null => {
  const m = ui.modal;
  return m && m.kind === 'imp' && m.step === 'preview' ? m : null;
};

/** Import's taps, by data-act. */
export const IMPORT_ACTS: Readonly<Record<string, (t: Tap) => void>> = {
  impOpen() {
    inputStep('');
  },
  impRead() {
    impStart({ text: readPaste() });
  },
  impUnit(t) {
    const m = preview();
    const v = t.dataset.v;
    if (!m || (v !== 'lb' && v !== 'kg')) return;
    m.unit = v;
    renderModal();
  },
  impJoin(t) {
    const m = preview();
    if (!m) return;
    m.join = t.dataset.v === '1';
    renderModal();
  },
  impMapDone() {
    const m = preview();
    if (!m || !m.tab) return;
    const mp = m.tab.map;
    if (mp['date'] == null || !(isWeighIns(mp) || (mp['ex'] != null && mp['r'] != null))) {
      say('chooseColumns');
      return;
    }
    // A column set back to None is no column: the reader reads a field without one as absent.
    const cols: Record<string, number> = {};
    for (const k in mp) {
      const v = mp[k];
      if (v != null) cols[k] = v;
    }
    openPreview(impFromTable(m.tab.rows, cols), m.tab);
  },
  impGo() {
    const m = preview();
    if (!m) return;
    const b = impBuild(m);
    if (!b.sessions.length && !b.cardio.length && !b.weighIns.length) return;
    const first = firstRun();
    const R = activeRoutine();
    const msg = importedWords(b);
    const made: { v: ReturnType<typeof routineFromLog> } = { v: null };
    act(
      () => {
        setState(
          normalize({
            ...state,
            // The machines the file adds, named as it names them (fileMachines).
            exercises: [...state.exercises, ...b.newEx].map(e =>
              b.machineNames[e.id] ? { ...e, machines: { ...(e.machines || {}), ...b.machineNames[e.id] } } : e
            ),
            sessions: [
              ...state.sessions,
              ...b.sessions.map(x => {
                const d = m.join ? b.days.get(x.id) : undefined;
                return d ? { ...x, ...onDay(R, d) } : x;
              })
            ],
            cardio: [...state.cardio, ...b.cardio],
            // A weigh-in of the sample data gives way to the lifter's own on its day.
            bodyweights: [...state.bodyweights.filter(q => !b.weighIns.some(w => w.date === q.date)), ...b.weighIns],
            settings: { ...state.settings, onboarded: true }
          })
        );
        const inf = first && b.sessions.length ? routineFromLog(state.sessions, b.ssOf) : null;
        made.v = inf;
        if (inf) {
          state.routines = dropStarter(state.routines, state.sessions, starterSigs());
          state.routines.push(inf.routine);
          state.activeRoutineId = inf.routine.id;
          for (const x of state.sessions) {
            const d = x.demo ? null : dayOf(inf.days, x);
            if (d) Object.assign(x, onDay(inf.routine, d));
          }
        }
      },
      { undo: true }
    );
    const inf = made.v;
    if (inf) {
      closeModal();
      showTab('today');
      ui.todayDay = null;
      pageTo(0);
      render();
      sayWith('importedRoutine', {
        said: msg,
        days: andList(
          inf.routine.days.filter(d => !d.rest).map(d => d.name),
          SAID_DAYS
        ),
        perWeek: inf.perWeek
      });
      return;
    }
    closeModal();
    // Where what came in is shown: History, or for weigh-ins alone Stats, which charts them.
    showTab(b.sessions.length || b.cardio.length ? 'history' : 'dash');
    pageTo(0);
    render();
    if (first && b.sessions.length) {
      openModal({ kind: 'templates', from: 'welcome', imported: true });
      sayWith('importedPick', { said: msg });
      return;
    }
    sayWith('imported', { said: msg });
  },
  // The save kept aside at start: restored through the import's checks, or shown as text (Forget it is Settings', settings.ts).
  unreadRestore() {
    const raw = unreadableRaw();
    if (!raw) return;
    importData(raw, unreadableForget);
  },
  unreadShow() {
    const raw = unreadableRaw();
    if (raw)
      openModal({
        kind: 'text',
        title: 'Save Kept Aside',
        help: 'Select all and copy it somewhere safe.',
        text: raw,
        readonly: true
      });
  },
  importText() {
    const el = document.getElementById('mText');
    const m = ui.modal;
    const text = el instanceof HTMLTextAreaElement ? el.value : '';
    // Kept on the sheet, which Cancel on the question goes back to.
    if (m && m.kind === 'text') m.text = text;
    importData(text);
  },
  pasteImport() {
    openModal({
      kind: 'text',
      title: 'Import Backup Text',
      help: 'Paste the full backup text here.',
      text: '',
      readonly: false
    });
  }
};

/** Import's fields changed: a file chosen, a backup file, and the preview's choices (an exercise, a new one's muscle, the date, a column). True when it was one of them. */
export function importChange(t: EventTarget | null): boolean {
  if (!(t instanceof HTMLInputElement || t instanceof HTMLSelectElement)) return false;
  if (t instanceof HTMLInputElement && t.id === 'impFile' && t.files && t.files[0]) {
    const f = t.files[0];
    t.value = '';
    readPaste();
    impStart({ file: f });
    return true;
  }
  if (t instanceof HTMLInputElement && t.id === 'importFile' && t.files && t.files[0]) {
    const fr = new FileReader();
    fr.onload = () => importData(String(fr.result));
    fr.onerror = () => say('fileUnreadable');
    fr.readAsText(t.files[0]);
    t.value = '';
    return true;
  }
  const m = ui.modal;
  if (!m || m.kind !== 'imp') return false;
  if (m.step === 'preview') {
    if (t.dataset.imppick != null) {
      m.pick[t.dataset.imppick] = t.value;
      renderModal();
      return true;
    }
    if (t.dataset.impmus != null) {
      const g = m.guess[t.dataset.impmus];
      if (ML[t.value] && g) g.primary = t.value;
      return true;
    }
    if (t.dataset.impdate != null) {
      if (isDate(t.value) && t.value <= today()) m.date = t.value;
      else t.value = m.date;
      renderModal();
      return true;
    }
    if (t.dataset.mapf != null && m.tab) {
      m.tab.map[t.dataset.mapf] = t.value === '' ? undefined : +t.value;
      return true;
    }
  }
  return false;
}
