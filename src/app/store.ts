/* The app's shared state, owned here: the log (state), what
   the screens are showing (ui), the sync's progress (cloud), and the account
   (acct; the wait for a new account's email is account.ts's own). An import
   cannot be assigned to, so the log is replaced only through setState, which
   returns the value as an assignment would; a change to the log goes through
   `act` (ARCHITECTURE.md); the engine and the analytics read the log through
   live.ts's model instead of importing it, and cloud is typed field by
   field, written by sync.ts and a few account actions. */

import type { FixedId, MsgVals, ValuedId } from './messages';
import type { DbRack, EngineState, Measurement, Settings } from './types';
import type { BlkRef, DraftLike } from './session';
import type { Trashed } from './records';
import type { Modal } from './modals';

/** The whole log as normalize() returns it: the fields the engine and the
    analytics read, typed field by field since 3b (EngineState), the settings
    as normalize() keeps every one of them, the tape entries and the session
    in progress as the sync reads them, Recently deleted as History
    reads it, and the rest still open until they are typed with the
    screens that read them. */
export type State = Omit<EngineState, 'settings' | 'draft'> & {
  version: number;
  settings: Settings;
  measurements: Measurement[];
  draft: DraftLike | null;
  trash: Trashed[];
} & { [field: string]: unknown };

/* First set at start, from the save on this device (setState(load()) in the
   storage part), before anything reads it, which is what the ! says; after
   that it is replaced only through setState (a restore, a sync, Undo, and
   others). */
export let state!: State;

/** Replaces the whole log and returns it, as `state = next` did; the workout open stays the same one (sameWorkout), and a sheet open on one of its exercises stays on it (sheetFollows). */
export function setState(next: State): State {
  const held = sheetHolds();
  const was = state ? state.draft : null;
  state = next;
  state.draft = sameWorkout(was, next.draft);
  sheetFollows(held);
  return state;
}
/** Replaces the workout in progress alone, by the same rule: the workout open stays the same one (sameWorkout). */
export function putWorkout(next: DraftLike | null): void {
  state.draft = sameWorkout(state.draft, next);
}
/* The workout on screen, its exercises, their sets and its cardio entries are each one thing for as long as they are in
   it. A question, an Undo, a fold and a wait to move up all hold the one they were asked on, while a
   save, another tab, another phone, an Undo and a restore each bring the whole log again, read from text: so the copy
   brought is written into the workout already here, each part found by its id, and whatever holds a part still holds
   the one on screen, with what it now says. Without this an answer changed an exercise nobody saw, and said it had. A
   part made before parts had ids is taken as it comes. */
/** Workout `next` as the one already open, `was`, holding what `next` says; `next` itself when it is another workout. */
function sameWorkout(was: DraftLike | null, next: DraftLike | null): DraftLike | null {
  if (!was || !next || was === next || was.id !== next.id) return next;
  const cards = byId(was.ex, b => b.bid),
    rows = byId(
      was.ex.flatMap(b => b.sets),
      s => s.rid
    ),
    cardio = byId(was.cardio || [], c => c.id);
  const ex = next.ex.map(b => intoSame(cards, b.bid, { ...b, sets: b.sets.map(s => intoSame(rows, s.rid, s)) }));
  return written(was, {
    ...next,
    ex,
    ...(next.cardio ? { cardio: next.cardio.map(c => intoSame(cardio, c.id, c)) } : {})
  });
}
/** The parts of a workout by their ids. */
function byId<T>(parts: readonly T[], id: (x: T) => unknown): Map<unknown, T> {
  return new Map(parts.flatMap(x => (typeof id(x) === 'string' ? [[id(x), x] as const] : [])));
}
/** The part already here with this id, holding what `next` says; `next` where there is none, or once it is taken. */
function intoSame<T extends object>(here: Map<unknown, T>, id: unknown, next: T): T {
  const x = here.get(id);
  here.delete(id);
  return x ? written(x, next) : next;
}
/** Part `x` holding what `next` says and nothing else, its fields in `next`'s order. */
function written<T extends object>(x: T, next: T): T {
  if (x === next) return x;
  for (const k of Object.keys(x)) Reflect.deleteProperty(x, k);
  return Object.assign(x, next);
}
/* A sheet opened on one of the workout's exercises (Swap, its menu, the check-in set, an old best, quick entry, its
   note and a picture on it) holds it by its place in the list. A log replaced under it (another tab's or phone's change
   merged in, a tab shown again catching up, Undo) may move that exercise: the sheet's place follows it, by its id, and
   closes when it is gone or the workout is another, so a pick there never acts on the exercise now in its place (Swap
   open on the raises, the other tab moving them up, must not replace the bench; nor a note typed for one land on the
   exercise moved into its place, over that one's note). */
/** Where an open sheet holds its exercise in the workout: the note's `bi`, a note picture's `at` (null on the workout's own notes), every other sheet's `b`; null when it holds none. */
function placeOf(m: Modal): number | null {
  if (m.kind === 'note') return m.bi;
  if (m.kind === 'pic') return m.at;
  return 'b' in m && typeof m.b === 'number' ? m.b : null;
}
/** Moves an open sheet's exercise place (placeOf) to `j`, and that of the same lift's sheet kept under it. */
function placeTo(m: Modal, j: number): void {
  if (m.back && placeOf(m.back) === placeOf(m)) placeTo(m.back, j);
  if (m.kind === 'note') m.bi = j;
  else if (m.kind === 'pic') m.at = j;
  else if ('b' in m && typeof m.b === 'number') m.b = j;
}
/** What an open sheet holds of the workout: the workout's id, the exercise's own id, which lift it is, its place, and which of that lift's exercises it is. */
interface SheetHold {
  id: string;
  bid: string | undefined;
  exId: string;
  at: number;
  nth: number;
}
/** What the open sheet holds of the workout now, or null; read before the log is replaced. */
function sheetHolds(): SheetHold | null {
  const p = ui.modal ? placeOf(ui.modal) : null;
  const d = state ? state.draft : null;
  const b = d && p != null ? d.ex[p] : undefined;
  if (!d || p == null || !b) return null;
  const nth = d.ex.slice(0, p).filter(x => x.exId === b.exId).length;
  return { id: d.id, bid: b.bid || undefined, exId: b.exId, at: p, nth };
}
/** Keeps an open sheet on the exercise it was opened on after the log is replaced (above). */
function sheetFollows(held: SheetHold | null): void {
  const m = ui.modal;
  if (!m || !held) return;
  const d = state.draft && state.draft.id === held.id ? state.draft : null;
  // The same exercise at the same place: nothing moved under the sheet.
  const at = d ? d.ex[held.at] : undefined;
  if (at && (held.bid ? at.bid === held.bid : at.exId === held.exId)) return;
  const j = !d
    ? -1
    : held.bid
      ? d.ex.findIndex(x => x.bid === held.bid)
      : d.ex.findIndex(
          (x, i) => x.exId === held.exId && d.ex.slice(0, i).filter(y => y.exId === held.exId).length === held.nth
        );
  if (j >= 0) placeTo(m, j);
  else fx.closeModal();
}

/** Sessions History shows at a time, and adds with Show more: ui's first
    page (kept here, so the state layer imports no screen module). */
export const HIST_PAGE = 25;

/** What the screens are showing, field by field: a field set only once
    a screen needs it is optional. */
interface Ui {
  /** The tab shown before this one (Back's entry, and where a report from Settings says it came from). */
  prevTab?: string | null | undefined;
  blkOpen: Set<unknown>;
  /** Exercises folded by hand in an edit of a saved session, which opens on every exercise. */
  blkShut: Set<unknown>;
  help: Set<unknown>;
  tab: string;
  todayDay: unknown;
  /** Of the day Today shows (todayDay), its second workout (2) on a fixed-weekday routine; null for the first. */
  todayPart?: 1 | 2 | null | undefined;
  mapSel: unknown;
  mapSrc: unknown;
  prevOpen: boolean;
  planView: string;
  histEx: string;
  histLimit: number;
  wkOpen: boolean;
  libQ: string;
  libM: string;
  libE: string;
  libKind: string;
  bRoutine: unknown;
  bLibOpen: boolean;
  bLibQ: string;
  bLibM: string;
  bTarget: number;
  openItem: unknown;
  dashEx: unknown;
  dashMuscle: string;
  histOpen: unknown;
  modal: Modal | null;
  /** Which sections are open this visit, by their key (view.ts's isOpen). */
  folds: Partial<Record<string, boolean>>;
  /** The range each chart's chips picked this visit, by the chart's id (graphs.ts's rangeKey). */
  rng: Partial<Record<string, string>>;
  /** The equipment Limited equipment last started with, which it opens on next. */
  eqLast: string[] | null;
  /** Your gym's dumbbell fields as typed, until they make a rack. */
  gymDb?: Partial<DbRack> | null | undefined;
  /** The unit Your gym is labelled in, chosen before anything is saved there. */
  gymU?: 'lb' | 'kg' | undefined;
  /** A ticked set unticked to ask about a load far off, to tick again once Fix it's load is in: its block, through blkRef, and its row. */
  refix: { b: BlkRef | null; s: number } | null;
  /** The exercise editor's body figure shown. */
  exBody?: boolean | undefined;
  /** Your training's fold in the first-run routine picker opened. */
  obProf?: boolean | undefined;
  /** The date a day of the plan was opened for from the week bar or the calendar, said on Today's card when past this week. */
  todayAt?: { d: string | undefined; di: number } | null | undefined;
  /** The month This week shows, when moved off this one. */
  calYm?: string | undefined;
  /** This week on Today as the week or the month (remembered on this device). */
  wkView?: 'week' | 'month' | undefined;
  /** The Monday of the week This week shows when stepped away from this one; absent for this week. */
  wkWs?: string | undefined;
  /** The weeks Stats' Muscles averages, picked this visit. */
  regionWk?: number | undefined;
  /** A number typed in a weigh-in field (its id) carried across a switch of the scale's unit, in kg exactly. */
  bwKept?: { id: string; kg: number } | undefined;
  /** The day Plan has open: its id, '' for none, unset for the routine's target day. */
  dayFocus?: string | undefined;
  /** Stats' bests list shown whole. */
  bestsAll?: boolean | undefined;
  /** Stats' lists shown whole this visit, by their key (the lifts up, the PRs of 4 weeks). */
  dashMore?: Partial<Record<string, boolean>> | undefined;
  /** The workout stepped away from to Today with Save for later, by its id, so a workout that replaces it (finished and another started elsewhere) opens as any does; any other way back to the tab clears it. */
  away?: string | null | undefined;
}
/** What the screens are showing (the type above). */
export const ui: Ui = {
  blkOpen: new Set(),
  blkShut: new Set(),
  tab: 'today',
  todayDay: null,
  mapSel: null,
  mapSrc: null,
  prevOpen: false,
  help: new Set(),
  planView: 'routine',
  histEx: '',
  histLimit: HIST_PAGE,
  wkOpen: false,
  libQ: '',
  libM: '',
  libE: '',
  libKind: '',
  bRoutine: null,
  bLibOpen: false,
  bLibQ: '',
  bLibM: '',
  bTarget: 0,
  openItem: null,
  dashEx: null,
  dashMuscle: 'chest',
  histOpen: null,
  modal: null,
  folds: {},
  rng: {},
  eqLast: null,
  refix: null
};

/** Whether the screen shows the workout in progress: Today's tab with a workout open, unless the lifter stepped away with Save for later. */
export const sessionShown = (): boolean => ui.tab === 'today' && !!state.draft && !awayFrom();

/** Whether the workout in progress is the one the lifter stepped away from with Save for later. */
export const awayFrom = (): boolean => !!state.draft && !!ui.away && ui.away === state.draft.id;

/* ---------- the account's documents ---------- */

/** A snapshot of a document in the account: whether it exists, and its content, of no known shape until read. */
interface CloudSnap {
  exists: boolean;
  data(): unknown;
}
/** What a write expects a document to hold, read just before it: nothing (the document is new), its write
    mark (`w`, which every write since 2.28 carries), or, for a document a build before 2.28 wrote, which carries no mark, its write time (`at`, null when it has none). */
export type CloudSeen = null | { w: string } | { at: number | null };
/** A sync document as written: its format (1), when it was written and when its content was last edited (each by
    the writing device's clock), its write mark, and its content as JSON. */
export interface CloudDoc {
  v: 1;
  at: number;
  et: number;
  w: string;
  json: string;
  /** The time each of its records was last edited by the lifter, by the record's key, where a device knows it. */
  rt?: Record<string, number>;
  /** Written by "Switch Back", which older builds had: the one mark the documents guard lets through while the rows decide. */
  back?: true;
}
/** One document in the account, by path: read whole, and written whole only while it still holds what was read. */
export interface CloudRef {
  get(): Promise<CloudSnap>;
  /** Writes the document if it still holds what `seen` says, in one step on the server: true when written, false
      when another device wrote it first (the caller reads it again, merges and tries again). */
  setIf(doc: CloudDoc, seen: CloudSeen): Promise<boolean>;
}
/** One record's row as a phone sends it (SUPABASE.md, Part 8): the record's kind and id, its copy as text (null once
    deleted for good), the copy's version (when the lifter last edited it, on which device, and how many times the
    app has written it since), its deletion mark when it has one (the copy it names, whether for good, when and on
    which device it was made, the day Recently deleted shows, whether it is a copy put aside), and the version of
    the copy this write was made over. */
export interface RowIn {
  kind: string;
  id: string;
  body: string | null;
  t: number;
  dev: string;
  a: number;
  gone_saw?: number | null;
  gone_saw_dev?: string | null;
  gone_good?: boolean;
  gone_t?: number;
  gone_dev?: string;
  gone_day?: string | null;
  gone_clash?: boolean;
  over_t?: number | null;
  over_dev?: string | null;
}
/** The account's rows, one per record (rows.ts): each call answers with what the account's own function returned,
    or null when the account has no such table yet (its SQL not run), and throws as a document read does. */
export interface CloudRows {
  /** Writes the rows in one step; with `top`, only while the account's last change is still numbered `top`. */
  push(rows: RowIn[], top?: number | null): Promise<unknown>;
  /** The rows changed since change number `since`, in order, at most `most`. */
  pull(since: number, most: number): Promise<unknown>;
  /** The count of the account's rows and one checksum over them all. */
  digest(): Promise<unknown>;
  /** The rows changed since change number `since`, in order, without their copies, at most `most`: what a phone with no notes reads first. */
  list(since: number, most: number): Promise<unknown>;
  /** Whether the account's documents are guarded once its rows decide (SUPABASE.md, Part 9): true where the guard is in place; absent on a backend that has no such call. */
  guarded?(): Promise<unknown>;
}
/** The documents under one path of the account. */
interface CloudDocs {
  get(): Promise<{ docs: (CloudSnap & { id: string })[] }>;
  /** Deletes them all in one step, or only the one named (rowsync.ts oldCopyOut, the one place that does). Absent on the suites' stand-in, which has no rows. */
  remove?: ((only?: string) => Promise<unknown>) | undefined;
}
/** The account's document store the sync uses: documents by path, a listing of a collection's documents, and, where
    the backend has them, the account's rows. */
export interface CloudDb {
  doc(path: string): CloudRef;
  collection(path: string): CloudDocs;
  rows?: CloudRows | undefined;
  /** The app's own error log in the account, where the backend has one (errlog.ts). */
  errors?: CloudErrors | undefined;
}
/** The account's error log: one error added, its row never read back; null where the account has no table for it. */
interface CloudErrors {
  add(row: {
    version: string;
    build: string;
    screen: string;
    area: string;
    message: string;
    stack: string;
    browser: string;
  }): Promise<unknown>;
}
/** A document store as a backend hands it over: scripts/cloud-supabase.js writes conditionally (`setIf`); the
    suites' stand-in, Claude's db (`cloudProvider`, sync.ts), writes plainly (`set`), and the sync gives it a
    read-and-compare `setIf` of its own. */
export interface CloudDbIn {
  doc(path: string): {
    get(): Promise<CloudSnap>;
    set?(doc: CloudDoc): Promise<unknown>;
    setIf?(doc: CloudDoc, seen: CloudSeen): Promise<boolean>;
  };
  collection(path: string): CloudDocs;
  rows?: CloudRows | undefined;
  errors?: CloudErrors | undefined;
}

/** The merge base a sync note keeps for a document (baseOf, sync.ts): per
    record fingerprints by list (a), per field (f) and per setting (s) for
    core, or the session in progress's fingerprint (d) and, since r56.1, the
    copy itself (draft), so two phones' copies of one workout are merged set
    by set against it; a note an older build saved has the fingerprint alone. */
export interface Base {
  a?: Record<string, Record<string, string>>;
  f?: Record<string, string>;
  s?: Record<string, string>;
  d?: string;
  draft?: DraftLike | null | undefined;
}

/** Where the sync stands: off (local), reading the account (connecting), writing to it (saving, and while a write that lost its race to another device waits to try again), everything agreed (synced), or waiting for the network (offline). One function moves it (setCloud, sync.ts). */
export type CloudStatus = 'local' | 'connecting' | 'saving' | 'synced' | 'offline';
/** A sync note for one document: the fingerprint of the copy last agreed
    with the account, when that copy was written, and the merge base, absent
    on a note an older build saved (it is filled in on the next sync). */
export interface SyncNote {
  h: string;
  at: number;
  b?: Base | null | undefined;
}

/** A write of a document this device sent and has not heard back about: its write mark, the account
    and the note it was sent from, and the note it makes once the account is found holding it. A write the server
    applies can lose its answer on the way back; read later with this mark, it is known as this device's own. */
export interface CloudSent {
  w: string;
  uid: string;
  from: string;
  note: SyncNote;
}

/* Where the sync is: on or not, the provider (db, uid), its status, each
   document's last sync note (meta: its hash, when, and the merge base) and
   this device's hashes (localH), when each document and each record in it was last edited (editAt, recAt) and sent, the queue of writes (chain), and the last error, typed
   field by field. */
interface Cloud {
  on: boolean;
  db: CloudDb | null;
  uid: string | null;
  status: CloudStatus;
  last: number | null;
  meta: Record<string, SyncNote>;
  /** Writes sent and not yet answered, by document (CloudSent). */
  sent: Record<string, CloudSent>;
  editAt: Record<string, number>;
  /** When each record was last edited by the lifter, as far as this device knows: by document, then by the record's key
      in it (sync.ts recordKeys). */
  recAt: Record<string, Record<string, number>>;
  /** The records deleted here that the account has not taken yet, by their rows' keys, with when (edits.ts noteGone). */
  gone: Record<string, number>;
  localH: Record<string, string>;
  devId: string | null;
  /** The account the notes belong to, or null for notes saved before accounts existed. */
  acct: string | null;
  pendAt: number | null;
  chain: Promise<unknown>;
  t: number | null;
  retry: number;
  dirtyAt: number;
  lastPull: number;
  err: string | null;
}
/** The sync with the account (the type above). */
export const cloud: Cloud = {
  on: false,
  db: null,
  uid: null,
  status: 'local',
  last: null,
  meta: {},
  sent: {},
  editAt: {},
  recAt: {},
  gone: {},
  localH: {},
  devId: null,
  acct: null,
  pendAt: null,
  chain: Promise.resolve(),
  t: null,
  retry: 0,
  dirtyAt: 0,
  lastPull: 0,
  err: null
};

/* ---------- the page, as the storage and sync code reaches it ---------- */

/* The storage and sync modules (layer 3) redraw the page, ask, show a toast
   and read the first page's state through this one object, filled once at
   start with the page's own functions, since a module of layer 3 may not
   import a screen. The screens themselves (layer 4) import the page's
   functions from page.ts, toast.ts and timer.ts. */
/** The page's effects the storage and sync code calls. */
interface Fx {
  /** Redraws the page. */
  render(): void;
  /** Asks a question with two answers and Cancel (the confirm sheet): the answer, 'cancel' when the sheet is closed without one. */
  ask(title: string, body: string, ok: string, alt: string): Promise<'ok' | 'alt' | 'cancel'>;
  /** Redraws the page keeping the scroll position. */
  rerenderKeepScroll(): void;
  /** Says a message of fixed words from the registry (messages.ts), by its id. */
  say(id: FixedId): void;
  /** Says a message from the registry whose words take values, by its id, with them. */
  sayWith<K extends ValuedId>(id: K, v: MsgVals[K]): void;
  /** Hides the toast when it offers an Undo (a change made after the one it reports). */
  undoToastHide(): void;
  /** Draws the save state's button (the menu button's dot and words). */
  setSaveState(): void;
  /** Redraws the sync line on Settings, when it is on screen. */
  syncLine(): void;
  /** Whether the first page is held open on this device after a sign-out (Today's obGate). */
  obGate(): boolean;
  /** Closes the open sheet, as its own close does. */
  closeModal(): void;
  /** Reads the workout just brought back from being set aside against the log as it is now (the session's draftBack); inside the change that brings it back. */
  draftBack(): void;
}
/* Set once at start, before anything that could call an effect runs (the !
   says so), as state is set by load(). */
export let fx!: Fx;

/** Gives the storage and sync code the screens' effects, once, at start. */
export function setFx(f: Fx): void {
  fx = f;
}

/** The account on this device: the user signed in, whether the check has run, and whether they read reports. */
interface Acct {
  user: AcctUser | null;
  checked: boolean;
  reader: boolean;
}
/** A signed-in account, as the account service gives it (scripts/cloud-supabase.js, who()): its id and email. */
export interface AcctUser {
  id: string;
  email: string;
}
export const acct: Acct = { user: null, checked: false, reader: false };
