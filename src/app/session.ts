/* A session in progress: the live
   target, the Last column, a lift done twice, the rest after an exercise, a
   blank session, the fingerprint an edit is compared by, and hints said once.
   What reads the log or the settings to fill a session (suggestions, adjustments) is the engine's. */

import type { DraftBlock, DraftSet, LineMark, Session, SessionEx, Target, Unit } from './types';
import { unitOnGrid } from './units';
import { uid, today, iso, PERCENT, pctOf, shareWords } from './util';
import { LIGHTER_SET_SHARE, LIGHT_SHARE, RIR_CALL_TOP } from './formulas';
import { effAt, fmtDate, LIGHT_RIR, repsEach } from './format';
import type { EffScale } from './format';
import { cleanChk, picIds, LIMITS } from './records';
import { goalOf } from './judge';
import type { Suggestion } from './model';
import { savedName } from './machines';
import type { Joinable } from './machines';
import { isMain } from './setkinds';

/* ---------- loads and targets ---------- */

/* A reps target compares today's first n sets at the load with last time's
   first n. When today has fewer working sets (removed, or trimmed by Short on
   time), the target shrinks to those sets, since the old total could no
   longer be reached. Targets saved before rs existed keep the old numbers.
   cleanTgt lets a target's n be absent or null: Number reads null as 0 and
   an absent n as NaN, which no count reaches. */
export function effTarget(b: DraftBlock): Target | null | undefined {
  const t = b.tgt;
  if (!t || t.kind !== 'reps') return t;
  const nw = b.sets.filter(isMain).length;
  if (!Array.isArray(t.rs) || !(nw > 0) || nw >= Number(t.n)) return t;
  const { one, ...all } = { ...t, n: nw, total: t.rs.slice(0, nw).reduce((a, v) => a + v, 0) };
  // With the set asked for one more taken off, what is asked is more than the others had together.
  return one && one[0] < nw ? { ...all, one } : all;
}

/** What a target's reason is read from: a block in the session (its hint)
    or a suggestion (its text), with its Last line and the date of the full
    session the target came from when that was not the last. */
interface TargetReason {
  hint?: string | undefined;
  text?: string | undefined;
  last?: string | undefined;
  basis?: string | null | undefined;
  reason?: string | undefined;
}

/** The reason behind a target, in the engine's own words. b.hint is the
    whole sentence the case wrote, and it opens with the Last line (b.last),
    which the screen shows on its own line already, so that prefix comes off
    rather than being said twice. Nothing is recomputed here: a second account
    of the rules would be a second thing to keep right. The note says what
    does not set a target, by V's one rule for every session: a
    session of the lift with fewer sets or reps than its usual, or done
    lighter, whatever the day. What the card says under its target (reason)
    comes off too. */
export function whyTarget(b: TargetReason | null | undefined): string {
  if (!b) return '';
  // A session block renames the suggestion's text to hint, so take either.
  const h = (b.hint || b.text || '').trim(),
    l = (b.last || '').trim();
  const reason = (l && h.startsWith(l) ? h.slice(l.length) : h).replace(b.reason || '', '').trim();
  const basis = b.basis
    ? ` The target comes from your last full session, ${fmtDate(b.basis)}; one with fewer sets or reps than usual, or done lighter, does not set one.`
    : '';
  return (reason + basis).trim();
}

/** What a lift is asked, in one line: its target alone, else, with none (a deload, a lighter day, a way back, an injury),
    its reason. Today's Workout Preview and Stats' Next Session both say it. */
export function askLine(sg: Suggestion): string {
  if (sg.target) return sg.target;
  return sg.inj ? 'Injury flagged: start light, stop on pain.' : whyTarget({ text: sg.text, last: sg.last });
}

/** The target as worded on the block, with the sets it counts brought down to today's (effTarget), and, once the app
    has raised its sets (raisedByApp), the load its reps count at, `at`, in place of the one it was set at.
    effTarget gives back a target whenever the block has one, and with none
    the function returns before e is read, as the ! says. cleanTgt lets total
    be null, which Number reads as 0, as JavaScript would add it. */
export function targetText(b: DraftBlock, at?: string | null): string | undefined {
  const t = b.tgt,
    e = effTarget(b)!;
  if (!t || !b.target) return b.target;
  // Only a lift counted in reps is ever raised (nextSetsIn leaves a timed hold as it is).
  if (at)
    return e.kind === 'reps'
      ? `${Number(e.total) + 1}+ reps ${overSets(Number(e.n), t === e ? b.plan : null)}${at}`
      : `${repsEach({ ...b.plan, out: b.ln?.out }, e.repMin ?? 0)}${at}`;
  if (t === e) return b.target;
  if (e.one) return b.target;
  const m = / at (.+?)(?:, (?:one|\d+s) more)?$/.exec(b.target);
  if (!m) return b.target;
  const hold = /^\d+s/.test(b.target),
    n = Number(e.n);
  return `${Number(e.total) + 1}${hold ? 's+' : '+ reps'} ${overSets(n, null, hold ? 'hold' : 'set')} at ${m[1]}`;
}

/* "Over your first 3 sets" only when the plan has more sets than that, so
   the extra ones are clearly not counted; "over 4 sets" when 4 is all there
   are. With no plan or no count, Number reads 0 or
   NaN, neither more than n. */
export function overSets(n: number, plan: { sets?: number | undefined } | null | undefined, kind?: string): string {
  const w = kind === 'hold' ? 'hold' : 'set';
  if (n === 1) return `in one ${w}`;
  return Number(plan && plan.sets) > n ? `over your first ${n} ${w}s` : `over ${n} ${w}s`;
}

/* ---------- progress ---------- */

/** An exercise is done when it has sets other than warm-ups and every one of them is ticked. */
export function blockDone(b: DraftBlock): boolean {
  const w = b.sets.filter(x => !x.warm);
  return w.length > 0 && w.every(x => x.done);
}

/* The set of a lift to do next, one answer for everything that names it, scrolls to it or fills it: the first
   not ticked below the last one ticked, else, with none below, the first not ticked, the shape the lift after a lift
   has (worksets.ts nextLift). So a set passed over, a warm-up above all, is gone back to only when nothing below is
   left, and a drop set just added under the last set done is next. `want` leaves out the rows an asker does not mean. */
/** Whether a row is a set of the lift itself, a drop set included, not a warm-up. */
export const notWarm = (s: DraftSet): boolean => !s.warm;
/** The place of the set of a lift to do next, among the rows `want` takes, or -1 when none is left. */
export function nextSet(b: Pick<DraftBlock, 'sets'>, want: (s: DraftSet) => boolean = () => true): number {
  const last = b.sets.reduce((k, x, i) => (x.done ? i : k), -1);
  const below = b.sets.findIndex((x, i) => i > last && want(x));
  return below >= 0 ? below : b.sets.findIndex(x => !x.done && want(x));
}
/** Whether a row can take a new set: one of the lift's own sets, not done, with no reps typed. A drop set waiting is not. */
const freeRow = (s: DraftSet): boolean => isMain(s) && !s.done && s.r == null;
/** The place a new set of a lift goes: the next free row, else one past the last, where a row is added. Everything that
    puts a set in for the lifter asks this for each set, so nothing done, typed or planned is written over. */
export function newSetAt(b: Pick<DraftBlock, 'sets'>): number {
  const i = nextSet(b, freeRow);
  return i >= 0 ? i : b.sets.length;
}
/** The row a new set of a lift goes in (newSetAt), added when none is free. Called inside a change given to act. */
export function rowForNew(b: Pick<DraftBlock, 'sets'>): { at: number; row: DraftSet; added: boolean } {
  const at = newSetAt(b),
    free = b.sets[at];
  if (free) return { at, row: free, added: false };
  const row = newRow();
  b.sets.push(row);
  return { at, row, added: true };
}

/** Sets other than warm-ups ticked out of all of them, and the share in percent. */
export function sessProgress(d: { ex: DraftBlock[] }): { n: number; k: number; pct: number } {
  let n = 0,
    k = 0;
  for (const b of d.ex)
    for (const x of b.sets)
      if (!x.warm) {
        n++;
        if (x.done) k++;
      }
  return { n, k, pct: n ? (k / n) * PERCENT : 0 };
}

/* ---------- the Last column ---------- */

/* The Last column (V: "what I did last time next to what I'm about to
   do"). b.prev is the sets at the working load of the session the Last line
   names, the same sets the grey reps repeat; row n of the working sets sits
   beside set n of them. The line above the sets then names only the session
   ("Last (Oct 10, fewer sets)"), unless a top single or a pyramid's other
   loads were left out of the column (b.prevOff): then it keeps every set. A
   block saved before r44 has no prev and keeps the whole line. */
/* The same lift again later in the session: last time's sets are one
   merged list (sameExOnce), and how they were split between the blocks is
   not recorded, so the column cannot say which set this row repeats. The
   later block shows dashes and the whole Last line instead of a wrong row.
   Keyed like sameExOnce: the lift and a lighter block. */
export function lastDup(d: { ex: readonly Pick<DraftBlock, 'exId' | 'light' | 'ln'>[] }, bi: number): boolean {
  const b = d.ex[bi];
  // The lines of one card each keep their own last time.
  return !!b && d.ex.slice(0, cardAt(d.ex, bi)[0]).some(x => x.exId === b.exId && !!x.light === !!b.light);
}

/** The Last column beside working row i (counted from 0): set i of last time,
    blank past the end of last time's sets, with no prev, or on a repeat of the lift (dup). */
export function lastCell(b: DraftBlock, i: number, dup?: boolean): string {
  return !dup && Array.isArray(b.prev) && i >= 0 && i < b.prev.length ? b.prev[i] : '';
}

/** The Last line above the sets: shortened to the session's name and date (up
    to the closing bracket) while the column shows the sets, else whole. */
export function lastHead(b: DraftBlock, dup?: boolean): string {
  const t = b.last || '';
  if (dup || !Array.isArray(b.prev) || !b.prev.length || b.prevOff) return t;
  const k = t.indexOf('):');
  return k > 0 ? t.slice(0, k + 1) : t;
}

/* ---------- a lift's lines of sets ---------- */

/* A lift planned as more than one kind of set (one heavy, then three lighter) is a block for each line of them, side by
   side, each after the first saying its place (LineMark's `i`): every line has a target, a load and sets of its own, as
   a lift has. On screen, and to whatever moves, folds, swaps, removes or counts an exercise, they are one card. */
interface InCard {
  exId: string;
  light?: boolean | undefined;
  ln?: LineMark | undefined;
}
/** Whether `b` is the next line of the lift that `a`, just above it, is a line of. */
const lineAfter = (a: InCard, b: InCard): boolean =>
  a.exId === b.exId && !a.light === !b.light && b.ln?.i != null && (a.ln?.i ?? 0) < b.ln.i;
/** Where the card block `i` is on begins, and where it ends (one past its last block). */
export function cardAt(ex: readonly InCard[], i: number): [number, number] {
  let a = i,
    z = i + 1;
  while (a > 0 && lineAfter(ex[a - 1], ex[a])) a--;
  while (z < ex.length && lineAfter(ex[z - 1], ex[z])) z++;
  return [a, z];
}
/** The blocks of the card `b` is on: its lift's lines, or itself alone. */
export function cardOf<B extends InCard>(ex: readonly B[], b: B): B[] {
  const i = ex.indexOf(b);
  return i < 0 ? [b] : ex.slice(...cardAt(ex, i));
}
/** A workout's exercises as its cards. */
export function cardsOf<B extends InCard>(ex: readonly B[]): B[][] {
  const out: B[][] = [];
  for (let i = 0; i < ex.length; i += out[out.length - 1].length) out.push(ex.slice(...cardAt(ex, i)));
  return out;
}

/** The line of a card to do next: the first not done from the last one started on, else the first not done; null once all are done. */
export function lineNow(card: readonly DraftBlock[]): DraftBlock | null {
  const from = card.reduce((k, x, i) => (x.sets.some(s => s.done && notWarm(s)) ? i : k), 0);
  return card.find((x, i) => i >= from && !blockDone(x)) ?? card.find(x => !blockDone(x)) ?? null;
}
/** How many of a lift's sets come before block `b`'s own on its card: a line's rows are numbered through the lift. */
export const setsAbove = (card: readonly DraftBlock[], b: DraftBlock): number =>
  card.slice(0, Math.max(0, card.indexOf(b))).reduce((t, x) => t + x.sets.filter(isMain).length, 0);
/** A set's number: its place among the lift's working sets, over every part of its card. A warm-up and a drop set have none. */
export function setNo(card: readonly DraftBlock[], b: DraftBlock, si: number): number | null {
  const s = b.sets[si];
  return s && isMain(s) ? setsAbove(card, b) + b.sets.slice(0, si + 1).filter(isMain).length : null;
}
/** What a set is called, the same on its row, in a question and to a screen reader: "Set 3", or "Warm-up" and "Drop set", which say which one they are where there are more. */
export function setName(card: readonly DraftBlock[], b: DraftBlock, si: number): string {
  const n = setNo(card, b, si),
    s = b.sets[si];
  if (n != null || !s) return `Set ${n ?? si + 1}`;
  const alike = b.sets.filter(x => !isMain(x) && !!x.warm === !!s.warm),
    name = s.warm ? 'Warm-up' : 'Drop set';
  return alike.length > 1 ? `${name} ${alike.indexOf(s) + 1}` : name;
}

/* ---------- the same lift twice ---------- */

/* The same exercise twice in one session (V): sets done on one lift
   are one exposure of it, whatever order they were logged in. Blocks side by
   side are joined into one (live when a swap or an add lands next to the
   same exercise, and at Finish); apart (2nd and 4th), they stay where they
   were done, and the numbers read them together (sameExOnce in IDX). A
   lighter block and a normal one are different work and never join, and
   neither do a lift and a variation that counts with it (vr): each keeps
   its own name, and the numbers read them together. The lines of a lift's
   plan never join: each was asked for something else. */
export function joinable(a: Joinable | null | undefined, b: Joinable | null | undefined): boolean {
  return !!a && !!b && a.exId === b.exId && (a.vr || '') === (b.vr || '') && !a.light === !b.light && !a.ln && !b.ln;
}

/* Rows of a block made for the same exercise, appended to the one already
   there: the working rows still to do, and the plan's count with them. */
export function joinRows(into: DraftBlock, from: DraftBlock): DraftSet[] {
  const rows = from.sets.filter(x => isMain(x) && !x.done);
  into.sets.push(...rows);
  into.plan = { ...into.plan, sets: into.sets.filter(isMain).length };
  return rows;
}

/* A block as Finish saves it (one source for Finish and for a first link
   keeping another device's workout): its ticked sets as typed, a blank
   load 0, the range it was planned at (or, in an edit, the range it was
   saved with), its marks, and what its target asked, the keys in the order Finish always wrote. */
/** An exercise in the session in progress as Finish saves it; an exercise with no set ticked comes back with no sets. */
export function savedEx(b: DraftBlock): SessionEx {
  const rr: [number, number] | null =
    b.keepRR !== undefined
      ? b.keepRR
      : b.plan && Number(b.plan.repMin) > 0 && Number(b.plan.repMax) > 0
        ? [Number(b.plan.repMin), Number(b.plan.repMax)]
        : null;
  const goal = goalOf(b);
  return {
    exId: b.exId,
    note: b.note || '',
    rr,
    light: b.light ? true : undefined,
    ...(b.inj ? { inj: b.inj } : {}),
    sets: b.sets
      .filter(s => s.done)
      .map(s => ({
        w: s.w == null ? 0 : s.w,
        r: Number(s.r),
        rir: s.rir == null || s.rir === '' ? null : Number(s.rir),
        warm: !!s.warm,
        drop: !!s.drop && !s.warm,
        cal: s.cal && !s.warm ? s.cal : undefined,
        // The row's own id, last, where a build before it keeps the unknown field.
        ...(typeof s.rid === 'string' ? { rid: s.rid } : {}),
        // What the app asked of it as it was ticked (391), after the id, as normalize writes it.
        ...(s.sg && isMain(s) && !s.cal ? { sg: [...s.sg] } : {}),
        // The unit its load was entered in, last, as normalize writes it.
        ...(s.u && s.w ? { u: s.u } : {})
      })),
    // The note's pictures and the variation it was done as; put last by lastFields once the plan's sets and a new-machine mark are on.
    ...(b.pics && b.pics.length ? { pics: [...b.pics] } : {}),
    ...(b.vr ? { vr: b.vr } : {}),
    ...(goal ? { goal } : {}),
    // Which line of its lift's plan it is, and the sets that line was planned at: the plan's count is the whole lift's.
    ...(b.ln ? { ps: b.full ?? b.plan.sets, ln: b.ln } : {})
  };
}

/* A saved exercise's pictures go last, then the variation it was done as,
   then what it was asked and which line of its plan it is, where normalize writes them, so a session saved by Finish is
   the same text a reload reads. */
/** The saved exercises with each one's pictures, its variation, what it was asked and its line moved to the end of its fields. */
export function lastFields(ex: readonly SessionEx[]): SessionEx[] {
  return ex.map(b => {
    const { pics, vr, goal, ln, ...rest } = b;
    return {
      ...rest,
      ...(pics ? { pics } : {}),
      ...(vr ? { vr } : {}),
      ...(goal ? { goal } : {}),
      ...(ln ? { ln } : {})
    };
  });
}

/* A block in the session over time. Its place changes whenever exercises move; the block itself is the same one for as
   long as it is in the workout, whatever saves or syncs (store.ts sameWorkout), but one taken out and put back by
   an Undo's merge comes back as another. The id made with the exercise survives both, so it leads, with
   the object and then the place behind it for a session started on a build before r46, which has no id. */
/** A block of the session, held so a move or a redraw finds it again. */
export interface BlkRef {
  bid: string | null;
  b: DraftBlock;
  i: number;
}

/** The parts of a session in progress a saved session is made from. */
export interface DraftLike {
  id: string;
  date: string;
  dayIdx: number;
  dayId: string | null;
  dayName?: string | undefined;
  routineId: string;
  notes?: string | undefined;
  deload?: boolean | undefined;
  light?: boolean | undefined;
  free?: boolean | undefined;
  editingId?: string | null | undefined;
  /** When it was opened. */
  startedAt?: number | null | undefined;
  /** When the lifting began: its first set ticked or its reps entered, or cardio logged with its minutes (clockStart). Absent until then. */
  begunAt?: number | undefined;
  /** The workout closed on this phone just before this one was started here (act.ts followsAfter); absent otherwise. */
  follows?: string | undefined;
  chk?: Session['chk'] | null;
  cardio?: DraftCardio[] | undefined;
  ex: DraftBlock[];
  /** A past workout typed in afterwards: no rest timer, no clock, no check-in. */
  past?: boolean | undefined;
  /** The notes the app wrote when it started, so Discard can tell them from the lifter's. */
  note0?: string | undefined;
  /** Started with Limited equipment. */
  limited?: boolean | undefined;
  /** The equipment it was started with under Limited equipment, which Pick for me and Swap keep to; absent
      otherwise. */
  equip?: string[] | undefined;
  /** The pictures on the workout's notes, by id; absent when none. */
  pics?: string[] | undefined;
  /** Started as its day's second workout; absent for the first. */
  part?: 2 | undefined;
  /** An edit's measured minutes, kept as the saved session had them. */
  durMin?: number | null | undefined;
  /** Finish has asked about the sets left, or the ramp-up sets, once (this visit). */
  _leftAsked?: boolean | undefined;
  _rampAsked?: boolean | undefined;
}

/** A cardio row inside a workout in progress: what `draftCardio` reads of it, and what its card shows. */
interface DraftCardio {
  id?: string | undefined;
  min?: number | null | undefined;
  kind?: string | undefined;
  hr?: number | null | undefined;
  dist?: number | undefined;
  when?: string | undefined;
  note?: string | undefined;
}

/* Another device's workout in progress, kept as a session when a first link
   keeps this device's own, so the other's ticked sets are not lost on every
   device. Only what was ticked, as Finish would save it, with its check-in
   and the time it started, untimed unless it is a past workout whose minutes
   were typed;
   its cardio rows are kept beside it through draftCardio, as Finish keeps them. An edit of a
   saved session is not one (that session is already kept). Null when
   nothing is ticked. */
/* The minutes typed for a workout entered after it was done or an edit from
   History: a whole number from 1 to LIMITS.minutes, else none;
   a workout in progress is timed by its clock instead. One rule for Finish
   and for the sync, which saves a past workout as a session when another
   device closes it, its minutes with it. */
/** The minutes typed on a past workout or an edit, or null. */
export function typedMin(d: DraftLike): number | null {
  if (!d.editingId && !d.past) return null;
  const t = Number(d.durMin);
  return Number.isInteger(t) && t >= 1 && t <= LIMITS.minutes ? t : null;
}

/** A workout in progress as a saved session of its ticked sets, or null when none is ticked or it is an edit. */
export function draftSession(d: DraftLike, empty?: boolean): Session | null {
  if (d.editingId) return null;
  // The machine picked for a lift goes with it; one it was on by default is named when the workout is saved here (machineToSaveIn).
  const picked = (exId: string): string | null => d.ex.find(b => b.exId === exId && b.mc)?.mc ?? null;
  const ex = lastFields(withNew(joinAdjacent(d.ex.map(savedEx).filter(b => b.sets.length)), d, picked));
  // A copy with nothing ticked is no session, unless asked for as the agreed copy of a join (keepLost), where it is the base with no sets.
  if (!ex.length && !empty) return null;
  const chk = cleanChk(d.chk);
  return {
    id: d.id,
    date: d.date,
    dayIdx: d.dayIdx,
    dayId: d.dayId || null,
    dayName: (d.dayName || '').trim() || 'Session',
    routineId: d.routineId,
    ex,
    notes: d.notes || '',
    durMin: typedMin(d),
    deload: !!d.deload,
    light: !!d.light,
    free: d.free ? true : undefined,
    demo: false,
    ...(chk ? { chk } : {}),
    ...((d.begunAt || d.startedAt || 0) > 0 ? { t: d.begunAt || d.startedAt || 0 } : {}),
    ...(d.pics && d.pics.length ? { pics: [...d.pics] } : {}),
    // The day's second workout, last, as normalize writes it.
    ...(d.part === 2 ? { part: 2 as const } : {})
  };
}

/* The cardio rows of a workout in progress that Finish saves: those with
   minutes, dated the session's day. Finish and a first link's kept workout
   read them here, so the two save the same entries under the same ids
   (normalize then cleans each, as Finish's cleanCardio does). */
/** A workout in progress's cardio rows with minutes, each dated the session's day. */
export function draftCardio<C extends DraftCardio>(d: {
  date: string;
  cardio?: readonly C[] | undefined;
}): (C & { date: string })[] {
  return (d.cardio || []).filter(c => (c.min || 0) > 0).map(c => ({ ...c, date: d.date }));
}

/** The saved lines of a lift as the one exercise they were: every set in order, the note and pictures of each. */
export const joined = (card: readonly SessionEx[]): SessionEx => joinAdjacent(card.map(({ ln: _ln, ...b }) => b))[0];
/* Saved exercises side by side on the same lift become one, sets in order. */
export function joinAdjacent<X extends Joinable>(ex: readonly X[]): X[] {
  const out: X[] = [];
  for (const b of ex) {
    const a = out[out.length - 1];
    if (a && joinable(a, b)) {
      a.sets = [...a.sets, ...b.sets];
      if (b.note && b.note.trim()) a.note = [a.note, b.note].filter(x => x && x.trim()).join(' ');
      // Both notes' pictures stay with the joined exercise, the first block's first, up to the note's limit.
      if (b.pics && b.pics.length) a.pics = picIds([...(a.pics || []), ...b.pics]);
      if (!a.rr && b.rr) a.rr = b.rr;
      continue;
    }
    out.push({ ...b, sets: [...b.sets] });
  }
  return out;
}

/* ---------- a new machine or equipment ---------- */

/* A machine or equipment added in a workout (the sheet's Add a Machine or
   Add Equipment, actslift.ts pickMachine) marks the lift in the session
   in progress: every block of it then carries nw, and the rules read the
   lift as starting over from this session (liftReadIn), so a block of it
   added after the mark reads so too. Finish saves the mark on each of the
   lift's exercises, last, after the sets its plan gave it (withPlanSets),
   where normalize writes it. */
/** Whether the session in progress marks a lift as done on a machine or equipment added in it. */
function markedNew(d: { ex: readonly { exId: string; nw?: true | undefined }[] }, exId: string): boolean {
  return d.ex.some(b => b.exId === exId && !!b.nw);
}

/** Saved exercises with the mark on each lift the session marks and the machine each was done on (`mcOf`, the key to save or null; machineToSaveIn), last, in that order. A name the app kept stays so through an edit in which no machine was picked (savedName). */
export function withNew<B extends { exId: string }>(
  ex: readonly B[],
  d: { ex: readonly { exId: string; nw?: true | undefined; mc?: string | undefined; kp?: true | undefined }[] },
  mcOf: (exId: string) => string | null
): B[] {
  return ex.map(b => {
    const mc = mcOf(b.exId);
    // An edit can name a machine on a session marked new (machinePick): both are saved, the mark first.
    const nw = markedNew(d, b.exId) ? { nw: true as const } : {};
    const name = savedName(
      mc,
      d.ex.filter(x => x.exId === b.exId)
    );
    return mc || markedNew(d, b.exId) ? { ...b, ...nw, ...name } : b;
  });
}

/* ---------- a row's load and its unit ---------- */

/* A row's load is stored with the unit it was entered in (types.ts LoggedSet's u), so every place that puts a load in a
   row says which: typed, the field's unit; copied from another row, that row's; made by the app (a target, the next
   sets adjusted, a grey load taken), the unit it was made in (unitOnGrid). A row with no load has no unit. */
/** Puts a load (kilograms, or none) in row `x`, with the unit it was entered in and whose it is: the one writer of a row's load. */
export function setLoad(x: DraftSet, kg: number | null, u: Unit | null | undefined, by: 'me' | 'app'): void {
  x.w = kg;
  if (by === 'me') x.ap = null;
  else if (kg != null) x.ap = kg;
  else delete x.ap;
  if (kg != null && Math.abs(kg) > 0 && u) x.u = u;
  else delete x.u;
}
/** Puts a load the app made (kilograms, or none) in row `x`, with the unit it was made in. */
export function madeLoad(x: DraftSet, kg: number | null): void {
  setLoad(x, kg, kg == null ? null : unitOnGrid(kg), 'app');
}

/* ---------- a session as a whole ---------- */

/** A new row of a workout in progress: blank, or with the fields given, and its own id, kept when one is given (a saved set opened for editing keeps its row). */
export function newRow(over?: Partial<DraftSet>): DraftSet {
  return {
    w: null,
    r: null,
    rir: null,
    warm: false,
    drop: false,
    done: false,
    ...over,
    rid: over && typeof over.rid === 'string' ? over.rid : uid()
  };
}

/* Freestyle and Do again build a session that is not tied to a routine day:
   no dayId and no routineId, so the cycle never advances on it. */
export function freeDraft(name: string, ex?: DraftBlock[] | null) {
  return {
    id: uid(),
    startedAt: Date.now(),
    date: today(),
    dayIdx: 0,
    dayId: null,
    dayName: name,
    routineId: '',
    free: true,
    deload: false,
    light: false,
    cardio: [],
    notes: '',
    editingId: null,
    ex: ex || []
  };
}

/** Whether a workout has begun: a set ticked (a warm-up too) or its reps entered, or cardio logged with its minutes. */
export function begunIn(d: DraftLike): boolean {
  return d.ex.some(b => b.sets.some(s => s.done || s.r != null)) || (d.cardio || []).some(c => !!c.min && c.min > 0);
}

/* A workout's clock starts when the lifting does, not when it is opened (V, 2026-11-11): at the change that
   begins it (begunIn), so a workout set up ahead (blank, freestyle or a routine day) and left with Save for later
   times exactly like one opened at the gym, and reads "Not started" until then. Reps entered count as well as a
   tick, since Finish marks typed rows done for a lifter who does not tick (else such a session is saved
   untimed). Everything taken back, it is not started again. When it was opened stays in
   startedAt, as every build before keeps it: which day the workout is for, and its start where one began on a build
   that keeps no begunAt. A past workout and an edit of a saved one have no clock. */
/** Starts or stops the clock of the workout in progress after a change; wasBegun: whether that same workout had begun before it (act). */
export function clockStart(d: DraftLike | null | undefined, wasBegun: boolean): void {
  if (!d || d.past || d.editingId) return;
  const begun = begunIn(d);
  if (begun && !wasBegun && !d.begunAt) {
    d.begunAt = Date.now();
    /* Set up on an earlier day (the evening before) and begun today, it is today's workout, as one opened today is
       (not saved under the day it was set up, and untimed); a date set by hand, which no longer reads the
       day it was opened, stays. Its targets are read again for the day, as the date field reads them. */
    const day = today();
    if (d.startedAt && d.date === iso(new Date(d.startedAt)) && d.date < day) {
      d.date = day;
      if (readAgain) readAgain(d);
    }
  } else if (!begun && d.begunAt !== undefined) delete d.begunAt;
}
/* What reads a workout's exercises again for a new date (worksets.ts refreshBlock: last time and the targets), given by
   the session screen at start (workfields.ts workoutStart), since this module is below the screen's. */
let readAgain: ((d: DraftLike) => void) | null = null;
/** Gives what reads a workout's exercises again for a new date, once, at start. */
export function onDayMoved(f: (d: DraftLike) => void): void {
  readAgain = f;
}

/** What an edit from History is compared by, to tell whether anything changed: the date, notes, sets and cardio. */
export function editFp(d: {
  date: string;
  notes?: string | null | undefined;
  pics?: string[] | undefined;
  ex: DraftBlock[];
  cardio?: { kind?: string | undefined; min?: unknown; hr?: unknown; dist?: unknown }[] | null | undefined;
}): string {
  return JSON.stringify({
    date: d.date,
    notes: (d.notes || '').trim(),
    pics: (d.pics || []).join(),
    ex: d.ex.map(b => [
      b.exId,
      (b.note || '').trim(),
      // A new machine or equipment added or taken off is an edit too, and so is another machine picked.
      !!b.nw,
      b.mc || '',
      // So is a picture added or taken off.
      (b.pics || []).join(),
      // And the variation it was done as, named or taken off.
      b.vr || '',
      b.sets.map(x => [
        x.w == null ? null : +x.w,
        x.r == null || x.r === '' ? null : +x.r,
        x.rir == null || x.rir === '' ? null : +x.rir,
        !!x.done,
        !!x.warm,
        !!x.drop
      ])
    ]),
    c: (d.cardio || []).map(c => [c.kind, c.min, c.hr, c.dist || null])
  });
}

/* RIR is picked, not typed: a free-text field on a phone means opening the
   keyboard mid-set, which almost nobody does, so almost every set would come
   through blank and the volume bands silently count it as hard anyway. One
   tap is the difference between measuring and assuming. */
/* The effort a lighter day, a deload or an injury hold asks for, short, as the session says it in a lift's header and
   in its note (the engine's lines say it in full, effLeast). */
/** That effort or easier, short: "3+ RIR", "RPE 7 or less", or "3+ reps to spare". */
export const effLeastShort = (scale: EffScale, rir: number): string =>
  scale === 'rpe'
    ? `RPE ${effAt(scale, rir)} or less`
    : `${effAt(scale, rir)}+ ${scale === 'spare' ? 'reps to spare' : 'RIR'}`;

/* The note a deload or a lighter session starts with, saved in its notes as
   the rules stood when it began: the share of the sets, the load and the
   reserve its lifts are given (lighterSets, LIGHT_SHARE, LIGHT_RIR), the
   reserve in the scale the lifter says effort in. */
/** A deload session's opening note, its effort in the scale given. */
export const deloadNote = (sc: EffScale): string =>
  `Deload: ${shareWords(LIGHTER_SET_SHARE)} sets, about ${pctOf(LIGHT_SHARE)}% of the weight, ${effLeastShort(sc, LIGHT_RIR)}.`;
/** A lighter session's opening note, its effort in the scale given. */
export const lighterNote = (sc: EffScale): string =>
  `Lighter session: ${shareWords(LIGHTER_SET_SHARE)} sets, about ${pctOf(LIGHT_SHARE)}% of the weight, ${effLeastShort(sc, LIGHT_RIR)}.`;

/* RIR is picked from a strip of 0 to RIR_CALL_TOP instead of the phone's
   dropdown wheel (open, spin, confirm on every set). The cell shows the
   value; tapping it opens the strip under that set, and ticking a set done
   with no RIR yet opens it by itself, so logging effort is one tap. */
/** The effort strip's choices in whole reps: 0 to RIR_CALL_TOP. */
export const RIR_OPTS: readonly string[] = Array.from({ length: RIR_CALL_TOP + 1 }, (_, i) => String(i));
/** The effort strip's choices in half reps (Settings, Effort): every half from 0 to RIR_CALL_TOP. */
export const RIR_HALF_OPTS: readonly string[] = Array.from({ length: 2 * RIR_CALL_TOP + 1 }, (_, i) => String(i / 2));

/* A line said on every exercise is said once (not the first-time
   paragraph on all 8 exercises, nor "Half the usual sets, nothing to beat."
   on each of a lighter day's). Later exercises keep what is theirs:
   the load and the reps. */
const HINT_ONCE: readonly string[] = [
  'Half the usual sets, nothing to beat.',
  "Next time's load is worked out from this.",
  'If the first set is off, change the load.',
  'Next time picks up from here.'
];

/** A suggestion's hint as the session screen shows it: once a line has been
    said on an earlier exercise (recorded in seen, which the session screen
    makes anew each time it is drawn), a first session's paragraph is said as
    the engine's short line for it (again) once one of its kind (kind: a
    loaded, bodyweight or assisted lift) has said it, and the HINT_ONCE lines
    are left out. */
export function hintOnce(
  t: string | null | undefined,
  again: string | null | undefined,
  kind: string,
  seen: Set<string>
): string {
  if (!t) return '';
  /* The engine gives its short line with the paragraph, so nothing here reads the engine's words. Each kind
     says its own paragraph once: a loaded lift's does not stand for a bodyweight lift's, whose advice differs. */
  if (again) {
    const key = 'first:' + kind;
    if (seen.has(key)) return again;
    seen.add(key);
    return t;
  }
  let out = t;
  for (const x of HINT_ONCE)
    if (out.includes(x)) {
      if (seen.has(x)) out = out.replace(' ' + x, '').replace(x, '');
      else seen.add(x);
    }
  return out.trim();
}
