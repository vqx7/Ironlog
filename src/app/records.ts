/* What a stored record may hold: the schema version, the limits on body
   entries and kept unknown fields, the id checks, the cleaners for a
   calibration set, a check-in and a target, the order of sessions, and how
   long deleted things are kept. normalize(), which applies them to a whole
   save, is normalize.ts's. */

import { hashStr, numOr, isNum, isDate } from './util';
import { MEAS } from './library';
import type { Target } from './types';

/* Bumped to 2 when per-side exercises and deleted-built-in tracking arrived.
   normalize() migrates v1 saves in place; nothing the user edited is touched. */
/* v3: routines became numbered cycles of 1 to 14 days. Older routines keep the
   same days in the same order and only change label, so no session loses its
   link to the day it was logged against. Fixed weekdays remain as an option. */
/* v4: cardio entries, the Recently deleted list, per-exercise load step and
   plate helper, and the lighter-session flag. Every v4 field has a default in
   normalize(), so v3 data loads unchanged. */
/* v5: two new muscles (serratus, rotator cuff). Built-in exercises that train
   them secondarily get the new muscle added; nothing else a user set is
   touched, because those keys could not exist before v5. */
export const STATE_VERSION = 5;
/** The versions whose changes normalize() makes to a save from before them: the per-side flag (2) and the two new muscles (5). */
export const V_PER_SIDE = 2,
  V_NEW_MUSCLES = 5;

/** The effort scale's top: RIR is stored from 0 to EFFORT_TOP, and RPE is EFFORT_TOP less it (RPE 10 is RIR 0). */
export const EFFORT_TOP = 10;

/** The rests a lift can be given, in seconds: none, a quarter minute apart to three minutes, half a minute apart to six,
    then the long ones up to the most kept (LIMITS.restS). Picked as clock times, the way the timer counts them. */
export const REST_CHOICES_S: readonly number[] = [
  0, 15, 30, 45, 60, 75, 90, 105, 120, 135, 150, 165, 180, 210, 240, 270, 300, 330, 360, 420, 480, 600, 900, 1200, 1800
];

/** The bounds a stored value is kept within, by the cleaners here and by
    normalize(): past them a number is a slip or damage, not training, and is
    brought back to the bound (or, where normalize says so, dropped). */
export const LIMITS = {
  /** Reps in a set, and the reps a calibration set stopped at. */
  reps: 1000,
  /** Sets of one lift, in a plan, a session or a target. */
  sets: 30,
  /** Either end of a planned rep range (seconds, on a timed hold). */
  repRange: 600,
  /** Rest between sets, in seconds. */
  restS: 1800,
  /** A load step, in kilograms. */
  step: 500,
  /** A plan's load jump, in percent. */
  jumpPct: 20,
  /** The weeks of a lift's plan, and the lines of sets in one. */
  weeks: 16,
  lines: 20,
  /** A line's share of the training max, and how much lighter a line or a week may be: past these a set is not one of that lift's. */
  share: [0.1, 1.5],
  lighter: [0.01, 0.9],
  /** A session's or a cardio entry's minutes. */
  minutes: 600,
  /** A cardio entry's heart rate, lowest and highest. */
  hr: [30, 230],
  /** A cardio entry's distance, in kilometres. */
  distKm: 1000,
  /** A cardio entry's note, in characters. */
  cardioNote: 200,
  /** The notes the app wrote at a session's start, in characters. */
  startNote: 2000,
  /** Why the next sets were adjusted, in characters. */
  why: 160,
  /** The lifter's name, a session's, a routine's and a day's, in characters. */
  name: 40,
  /** An exercise's name, in characters: the library's longest is 36. */
  exName: 60,
  /** A note, in characters: a session's, an exercise's, an injury's (one long paste could otherwise make a
      month too large to sync). */
  note: 5000,
  /** A section key, in characters, and how many a tab's order keeps. */
  secKey: 40,
  /** A folded section's key, in characters, and how many are kept. */
  foldKey: 80,
  folds: 200,
  /** Rest weeks kept: two years of them. */
  restWeeks: 104,
  /** Breaks kept (spans and skips), newest: two years of a skip or a span every other day. */
  breaks: 400,
  /** Areas cleared with Ease Back In kept, newest. */
  ease: 20,
  /** Weeks whose plan was changed during them kept, newest: twenty years of a change a week. */
  weekPlans: 1040,
  /** The workouts a week plans, at most: two on every day. */
  weekPlan: 14,
  /** A muscle's weekly sets, in a target or a first-run floor. */
  weeklySets: 100,
  /** Height, in centimetres, lowest and highest. */
  heightCm: [100, 250],
  /** The session time budget, in minutes, lowest and highest. */
  budgetMin: [10, 300],
  /** A bar, in kilograms. */
  barKg: 50,
  /** The share of bodyweight a bodyweight lift moves. */
  bwShare: 1.5,
  /** The reps of a lift goal. */
  goalReps: 30,
  /** The cleared injuries kept for the weeks they covered: the newest. */
  injuriesPast: 60,
  /** The reached goals a lift keeps once replaced: the newest. */
  goalsMet: 40,
  /** A Last column entry, in characters. */
  lastText: 40,
  /** A bodyweight goal, in percent a week either way. */
  bwRatePct: 2,
  /** Help on an assisted lift, in kilograms (stored below 0). */
  assistKg: 300,
  /** The heaviest load, in pounds. */
  loadLb: 20000,
  /** The machines one lift keeps a name for, and a setup for. */
  machineNames: 20,
  /** How a machine is set (seat 4, wide handle), in characters. */
  machineSet: 60
} as const;
/** Text as typed, kept within `max` characters. A name or a note saved longer before its limit existed
    is edited, never cut: it may get shorter, and a change that would make it longer still is not taken (the field's
    maxlength already stops typing there; this holds a paste or a script to the same). */
export function within(next: string, was: string, max: number): string {
  if (was.length <= max) return next.slice(0, max);
  return next.length <= was.length ? next : was;
}

/** A check-in answer: 1 poor, 2 OK, CHECKIN_TOP good. */
const CHECKIN_TOP = 3;

/* Deleted sessions, cardio entries and routines are kept for 30 days so a
   mistaken delete can be restored after the tab is closed. Their ids also act
   as tombstones: a second device that still holds a deleted session cannot
   merge it back in while the entry is here. Capped so the core cloud document
   never approaches its size limit. */
export const TRASH_DAYS = 30,
  TRASH_MAX = 20,
  TRASH_BYTES = 60000;

/* Upper limits for body entries. Past these a number is a typo, and an
   unbounded one showed as "Infinity lb" and broke waist-to-height. */
export const BW_MAX_KG = 400,
  BW_MIN_KG = 20,
  MEAS_MAX_CM = 300;

/* ---------- reading what came in ---------- */

/* A save, a backup, a cloud document or a sync note arrives as JSON whose
   shape nothing promises. The storage and sync code reads
   such a value through these readers alone, so the casts an unknown value
   needs are here and nowhere else. */

/** A record read by name: its fields are still unknown, each then checked. */
export type Rec = Record<string, unknown>;

/** What Recently deleted holds: a copy in it, of a session, a routine or a cardio entry, with the day it was deleted. The copy is kept as it was saved, read field by field where it is shown (normalize checks the item, not the copy). */
export interface Trashed {
  id: string;
  kind: 'session' | 'routine' | 'cardio';
  date: string;
  data: Rec;
  /** A copy put aside when one session or cardio entry was held twice with different contents (normalize's dedupe): kept until the lifter restores or deletes it, not for the days a deletion is, and dated by its own date. Absent on a deletion. */
  clash?: true | undefined;
  /** The moment it was deleted, where known (absent on a copy put aside, and on a deletion saved before it was kept):
      one day's entries in Recently deleted are newest deleted first, the same on every phone (normalize's trashKept). */
  at?: number | undefined;
}
/** The kind of copy Recently deleted holds that a value names, or null. */
export const trashKind = (v: unknown): Trashed['kind'] | null =>
  v === 'session' || v === 'routine' || v === 'cardio' ? v : null;

/* The fields of a value, read by name: the value itself when it is an object
   or an array, as the checks read both (`x && typeof x === 'object'`), else
   null. The cast says only that the fields can be read by name. */
export const rec = (v: unknown): Rec | null => (v && typeof v === 'object' ? (v as Rec) : null);

/* A list of values, each still unknown, or null. Array.isArray turns an
   unknown into any[]; the cast keeps each entry unknown, for the checks
   that read it. */
export const arr = (v: unknown): unknown[] | null => (Array.isArray(v) ? (v as unknown[]) : null);

/** JSON text read as a value of no known shape (JSON.parse is typed any; the cast makes it unknown). It throws on text that is not JSON, as JSON.parse does. */
export const parseJson = (text: string): unknown => JSON.parse(text) as unknown;

/* ---------- ids ---------- */

/* Stable id for a record that arrived without one, not random: two devices
   repairing the same record must make one id, or a merge keeps both. The position is included so identical records stay distinct. A
   cleaner called on one record alone (a cardio entry typed in) gives no
   position, and the id then carries "undefined" where the position goes, as
   every build has made it. */
export function did(tag: string, obj: unknown, i: number | undefined): string {
  let j = '';
  try {
    j = JSON.stringify(obj);
  } catch (e) {
    // JSON.stringify throws on a cycle, a BigInt, or nesting deeper than it can
    // write (JSON.parse reads deeper nesting than it writes, so a crafted save
    // can reach this); such a record is told apart by its position alone.
    j = String(i);
  }
  return tag + hashStr(j + '#' + i);
}

/* Ids go straight into HTML attributes and CSS selectors, so an imported
   backup or a cloud document must not be able to smuggle markup in through
   one. Every id the app makes itself fits this pattern. Anything else is
   replaced by a hash of itself, which is the same on every device, so a
   record and the references to it (an exercise and its logged sets) still
   match after the repair. */
// Names Object already has ("constructor", "__proto__") are out too: many
// lookups key plain objects by id, and those would find the built-in instead.
// Not a type guard: a false answer would tell TypeScript the value is no
// string, and a string that fails the pattern is still one.
const okId = (v: unknown): boolean => typeof v === 'string' && /^[\w.:-]{1,100}$/.test(v) && !(v in Object.prototype);

/** An id as normalize() keeps it: the value itself when okId accepts it,
    else "x" and a hash of it (see above). okId tests that v is a string
    first; the typeof here says so to TypeScript. */
export function fixId(v: unknown): string {
  return typeof v === 'string' && okId(v) ? v : 'x' + hashStr(String(v));
}

/** A key safe to put in markup: a string with none of the characters HTML treats as syntax. */
export const safeKey = (k: unknown): boolean => typeof k === 'string' && !/["'<>&`]/.test(k);

/* ---------- fields a newer build added ---------- */

/** The most characters (names included) and fields of unknown data kept per record (keepExtra). */
export const EXTRA_MAX = 2000,
  EXTRA_KEYS = 20;

/** Whether an unknown field's name may be kept: a letter, then up to 39
    letters, digits, or underscores, and no name Object already has. */
export const okExtraKey = (k: string): boolean => /^[A-Za-z][\w]{0,39}$/.test(k) && !(k in Object.prototype);

/** The fields of a plan item (its load jump, its part of the day, the variation it is planned as), a cardio entry, a tape entry and a saved session's exercise that are written only when valid. */
export const KNOWN_ITEM: ReadonlySet<string> = new Set(['jump', 'pm', 'vr', 'out', 'sp']),
  KNOWN_CARDIO: ReadonlySet<string> = new Set(['dist']),
  KNOWN_MEAS: ReadonlySet<string> = new Set(MEAS.map(x => x[0])),
  // A saved session's exercise: the injury it was held for, the sets its plan gave it, a new machine or equipment, the machine it was done on and whether the app kept that name, its note's pictures, the variation it was done as, what it was asked, and which line of its plan it was.
  KNOWN_SEX: ReadonlySet<string> = new Set(['inj', 'ps', 'nw', 'mc', 'kp', 'pics', 'vr', 'goal', 'ln', 'wu']),
  // An exercise of a workout in progress, and one an edit saves over: a new machine or equipment, true or absent, the machine picked and whether the app kept that name, its note's pictures, the variation it is done as, and which line of its plan it is.
  KNOWN_BLOCK: ReadonlySet<string> = new Set(['nw', 'mc', 'kp', 'pics', 'vr', 'ln', 'wk']),
  // A set, in the log or a workout in progress: what the app asked of it, the load it put there, its unit, its partials and its two sides.
  KNOWN_SET: ReadonlySet<string> = new Set(['sg', 'nx', 'ap', 'u', 'pt', 'lr', 'wr']),
  // A saved session, and one an edit saves over: its notes' pictures and its part of the day, absent when none.
  KNOWN_SESS: ReadonlySet<string> = new Set(['pics', 'part']),
  // A routine's day: the name of its second workout, absent when none.
  KNOWN_DAY: ReadonlySet<string> = new Set(['pmName']);

/* ---------- cleaners ---------- */

/** What a cleaner is given: anything, from a save, a backup or another device. */
type Raw = Partial<Record<string, unknown>> | null | undefined;

/* A calibration set: the rep you would normally have stopped at, and the reps
   you thought were left there. The set itself is logged to failure. */
export function cleanCal(c: Raw): { at: number; pred: number } | null {
  if (!c || typeof c !== 'object') return null;
  const at = numOr(c.at, NaN),
    pred = numOr(c.pred, NaN);
  if (!isNum(at) || !isNum(pred) || at < 1 || pred < 0) return null;
  return { at: Math.min(Math.round(at), LIMITS.reps), pred: Math.min(Math.round(pred * 2) / 2, EFFORT_TOP) };
}

/* Pre-session check-in: 1 poor, 2 OK, 3 good, per question. */
export function cleanChk(c: Raw): Record<string, number> | null {
  if (!c || typeof c !== 'object') return null;
  const o: Record<string, number> = {};
  for (const k of ['sleep', 'energy', 'joints']) {
    const v = Math.round(numOr(c[k], NaN));
    if (v >= 1 && v <= CHECKIN_TOP) o[k] = v;
  }
  return Object.keys(o).length ? o : null;
}

/* The load or reps target set when the session started. Only its numbers are
   read, so only numbers survive. */
export function cleanTgt(t: Raw): Target | null {
  if (!t || typeof t !== 'object' || (t.kind !== 'load' && t.kind !== 'reps')) return null;
  const o: Target = { kind: t.kind };
  for (const k of ['w', 'repMin', 'total', 'n', 'prevBest'] as const) {
    if (!(k in t)) continue;
    const v = t[k];
    o[k] = v == null ? null : isNum(numOr(v, NaN)) ? numOr(v, 0) : null;
  }
  const to = numOr(t.to, NaN),
    r = numOr(t.r, NaN);
  if (isNum(to)) o.to = to;
  if (isNum(r) && r >= 1) o.r = Math.min(r, LIMITS.reps);
  const more = (arr(t.more) || []).map(v => numOr(v, NaN));
  if (more.length && more.every(n => Number.isInteger(n) && n >= 1))
    o.more = more.slice(0, LIMITS.sets).map(n => Math.min(n, LIMITS.reps));
  const rs = arr(t.rs);
  if (rs)
    o.rs = rs.slice(0, LIMITS.sets).map(v => {
      const n = numOr(v, NaN);
      return isNum(n) && n >= 0 ? Math.min(n, LIMITS.reps) : 0;
    });
  return o;
}

/* ---------- sessions ---------- */

/* Whether a record can be a logged session at all: an object with a date
   and a list of exercises. normalize() drops anything else before its
   cleaner checks every field, and uses both on the copies kept in Recently
   deleted, so a copy there can be compared with a live one. */
export const okSess = (ss: Raw): boolean => !!ss && typeof ss === 'object' && isDate(ss.date) && Array.isArray(ss.ex);

/* One order for sessions everywhere (two-a-days): by date, then by the
   time each started, then by id. Ordered by date alone, a morning and an
   evening session on one day came out in whatever order the list held, and
   after a sync by their random ids, so "last time" could be the morning. */
export const sessCmp = (
  a: { date: string; t?: number | null | undefined; id: string },
  b: { date: string; t?: number | null | undefined; id: string }
): number =>
  a.date < b.date ? -1 : a.date > b.date ? 1 : (a.t || 0) - (b.t || 0) || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0);

/* ---------- pictures named by the log ---------- */

/** How many pictures + Picture adds to one note (a convention: enough for a machine's settings and a form check). */
export const PIC_MAX = 4;
/* PIC_MAX is room to add, not a bound on what is kept: a lift done twice in
   a row is saved as one exercise (joinAdjacent), its notes' pictures
   together, so a saved exercise can hold more than one note's four, and
   cutting them there would lose pictures the lifter added.
   What a record keeps is bounded only against a damaged save. */
/** The most picture ids one record keeps as a save is read: ten notes' worth, far past what the app's own saves hold. */
const PIC_KEEP = 10 * PIC_MAX;
/** The form a picture's id takes, so an id read from a save can only ever name a picture. */
const PIC_ID = /^p[a-z0-9]{6,32}$/;
/** Whether a value is a picture's id. */
export const isPicId = (v: unknown): boolean => typeof v === 'string' && PIC_ID.test(v);
/** A list of picture ids as a save is read: ids only, each once, at most PIC_KEEP; undefined when there are none, so a record without pictures keeps its shape and hash. */
export function picIds(v: unknown): string[] | undefined {
  const out: string[] = [];
  for (const x of arr(v) || [])
    if (typeof x === 'string' && isPicId(x) && !out.includes(x) && out.length < PIC_KEEP) out.push(x);
  return out.length ? out : undefined;
}
