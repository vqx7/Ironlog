/* The save on this device: the keys every stored value lives
   under, whether storage can be written, reading the save at start, the error
   log Settings can copy, Undo's steps and their copy in IndexedDB, the
   settings kept aside while the demo is loaded, a log kept aside for another
   account (in IndexedDB too), and the two readings the
   menu button makes of all that (backupDue, saveStateNow). Writing the save
   is in sync.ts (saveNow), since every write goes on to the account.
   Nothing here runs on import: storageStart() runs it as the page loads,
   called from main.ts at start. */

import { APP_VERSION, STORAGE_ID } from './config';
import { daysBetween, today, uid, DAY_MS } from './util';
import { regionUnit } from './region';
import { arr, fixId, parseJson, rec } from './records';
import type { Rec } from './records';
import type { LogEntry } from './types';
import { hasDemo, realCount, stripDemo } from './chunks';
import { Hx } from './merge';
import type { Lost } from './merge';
import { normalize } from './normalize';
import { cloud, fx, setState, state, ui } from './store';
import type { State } from './store';

/* ---------- the keys ---------- */

/* The preview build is served from the same site as the live app, so
   the two would otherwise share this browser's storage: a preview could
   rewrite the live log, or migrate it forward to a shape the live build
   cannot read. Every stored key here is derived from KEY, so a different KEY
   (and undo database) keeps the preview's log apart. Only scripts/build.js
   --preview sets IRONLOG_ENV, in the page's head, before any module runs;
   in Node (tests/engine.js bundles every module) there is no window. */
/** Which build this is, live or preview: the flag the build's head script sets. */
export const ENV: 'preview' | 'live' =
  typeof window !== 'undefined' && window.IRONLOG_ENV === 'preview' ? 'preview' : 'live';
/** The key the log is saved under; every other key is built from it. */
export const KEY = ENV === 'preview' ? `${STORAGE_ID}-preview.v1` : `${STORAGE_ID}.v1`;
/* The sync's notes as an older build kept them, beside the log's one text under KEY. The log is in the database
   now and the notes under keys of their own (syncnotes.ts, rowsnotes.ts), and these stay as they stood when the log
   moved in: a pair with the log's old text, which an older build (a merge reverted) reads as a log and notes that
   agree, so it syncs from where they stood and takes in what is newer, never reading what it lacks as deleted. They go
   together with that text (logstore.ts dropOld). */
/** The sync notes, the rows' notes and the rows' small key, as an older build kept them (above). */
export const NOTES_BEFORE = { sync: KEY + '.sync', rows: KEY + '.rows', now: KEY + '.rows.now' } as const;
/** The keys this build keeps the same notes under (syncnotes.ts SYNC_KEY, rowsnotes.ts ROWS_KEY and NOW_KEY). */
export const NOTES_NOW = { sync: KEY + '.notes', rows: KEY + '.rownotes', now: KEY + '.rownow' } as const;
/* The log's database gone while localStorage stayed (a browser that dropped the one and not the other): the log is
   moved in again from its old text, with what the write-ahead copy kept of this phone's own writes since on top
   (logstore.ts openLog). This build's notes describe the log the database held, so beside that log they would read
   what it lacks as deleted; the notes that pair with the old text are taken instead, as at the first move, and what
   the copy kept reads as this phone's changes since. */
/** Takes the notes an older build kept as this build's again (above). */
export function notesBack(): void {
  try {
    for (const k of ['sync', 'rows', 'now'] as const) {
      const old = localStorage.getItem(NOTES_BEFORE[k]);
      if (old != null) localStorage.setItem(NOTES_NOW[k], old);
      else localStorage.removeItem(NOTES_NOW[k]);
    }
  } catch (e) {
    // Storage refused: the notes stay as they were, and the sync's first read compares as it can.
    log('storage', e);
  }
}
/** The mark that this phone's notes were taken over from the old keys (notesTakenOver). */
const NOTES_TAKEN = KEY + '.notesTaken';
/* The notes are copied to this build's keys once, at the first start, and read only there from then: notes forgotten
   (a sign-out, a log replaced) stay forgotten, never read back from the old keys, which stay as they stood. */
/** Copies the notes an older build kept to this build's keys, once a phone (sync.ts syncStart, before they are read). */
export function notesTakenOver(): void {
  try {
    if (localStorage.getItem(NOTES_TAKEN) != null) return;
    for (const k of ['sync', 'rows', 'now'] as const) {
      const old = localStorage.getItem(NOTES_BEFORE[k]);
      if (old != null && localStorage.getItem(NOTES_NOW[k]) == null) localStorage.setItem(NOTES_NOW[k], old);
    }
    localStorage.setItem(NOTES_TAKEN, '1');
  } catch (e) {
    // Storage refused (blocked or full): tried again at the next start, the notes read from this build's keys meanwhile.
    log('storage', e);
  }
}
/** The error log's key. */
const LOGK = KEY + '.log';
/** Week or Month in This week on Today, per device. */
export const WKVIEW_KEY = KEY + '.wkView';
/** The tabs' sections left open or folded, per device (folds.ts). */
export const FOLDS_KEY = KEY + '.folds';
/** How many weeks Stats' Muscles averages, per device. */
export const REGION_KEY = KEY + '.regionWk';
/** The muscle map's view, flat or 3D, per device. */
export const MAPVIEW_KEY = KEY + '.mapView';
/** Today's lines dismissed on this device: Create Account, Get the app, the new icon. */
export const ACCT_LATER = KEY + '.acctLater',
  INSTALL_LATER = KEY + '.installLater',
  ICON_NOTE = KEY + '.icon25';
/** This browser has installed the app (its appinstalled event): its tabs no longer offer Get the app. */
export const APP_INSTALLED = KEY + '.appInstalled';
/** The first page held open on this device after a sign-out that left the log on it. */
export const OB_OUT = KEY + '.signedOut';
/** A weigh-in asked about on this device: snoozed until a date (Later), and the session's first ask answered (Not now). */
export const BWSNOOZE_KEY = KEY + '.bwSnooze',
  BWASK_KEY = KEY + '.bwAsk';
/** The deload ask on Today put off (Not Now) on this device: the date, so it asks again only after the next break. */
export const DELOAD_ASK_KEY = KEY + '.deloadAsk';
/** The last day of a lighter spell the lifter said was no lighter week (recap.ts). */
export const LIGHT_NO_KEY = KEY + '.lightNo';
/** Today's messages put off (✕) that ask again after a wait: each by its name, with how often and until when (notices.ts). */
export const NUDGE_KEY = KEY + '.nudge';
/** The line under the first set logged by a tap on its gray reps, said once on this device. */
export const GRAYTIP_KEY = KEY + '.grayTip';
/** The recap's line that reps in reserve can be turned on, said once on this device while it is off. */
export const RIRTIP_KEY = KEY + '.rirTip';
/** The recap's line that reps in reserve, on and left blank on nearly every set, can be turned off: said once on this device. */
export const RIRBLANK_KEY = KEY + '.rirBlank';
/** A workout in progress set aside while an earlier one is edited or logged: this phone's, with its account. */
export const PARKED_KEY = KEY + '.parked';
/** The workout this phone closed last, for the next one started here to note (act.ts, followsAfter): kept on the phone, as the next is often started after the app was closed. */
export const CLOSED_KEY = KEY + '.closed';
/** When each of the newest workouts in progress last had a set ticked or entered, by its id (act.ts liftedAt): its
    time ends there, whenever Finish is tapped. Kept on the phone, so the app closed and opened again keeps it. */
export const LIFTED_KEY = KEY + '.lifted';
/** The account's profile photo as this phone holds it (kept on this phone only in 2.33), the note of where that
    copy stands against the account (photo.ts), its one-time line on Today answered (Add photo or Not now), and the
    one-time tip to pick a photo an older build kept small again said (page.ts photoTip). */
export const PHOTO_KEY = KEY + '.photo',
  PHOTO_SYNC = KEY + '.photoSync',
  PHOTO_ASKED = KEY + '.photoAsked',
  PHOTO_TIP = KEY + '.photoTip';
/** The set-aside workout's record as kept (park.ts reads its fields; pics.ts keeps the pictures its notes name), or null. */
export const parkedRec = (): Rec | null => rec(parseJson(prefGet(PARKED_KEY) || 'null'));
/** Moves a set-aside workout from the log of account `from` ('' for none) to `to`, when a sign-in takes the phone's log into that account (takeAccount): it goes where the log goes. */
export function parkedRetag(from: string, to: string): void {
  const r = parkedRec();
  if (r && r['uid'] === from) prefSet(PARKED_KEY, JSON.stringify({ ...r, uid: to }));
}
/** The settings kept aside while the demo is loaded (demoKeep). */
const DEMOSET_KEY = KEY + '.demoSettings';
/** The start of the keys a preview of r56.1 kept a log aside under, before it moved to IndexedDB (asideStart). */
const ASIDE_KEY = KEY + '.aside.';

/* ---------- where the save stands ---------- */

/** Where the save on this device stands, read by the screens and the sync. */
interface Device {
  /** Whether localStorage took the last write: false until a write succeeds again (saveStateNow says so). */
  ok: boolean;
  /** Whether storage passed its check at start. When not, nothing is ever written: the old contents were never read. */
  boot: boolean;
  /** Whether a readable save was found at start (the sync's first pull adopts the account's copy when not). */
  hadLocal: boolean;
  /** Whether this device had a log before this page first ran, read before any save (only an install from before r25 still has the old icon). */
  hadLog: boolean;
  /** Without a database (logstore.ts), the text this tab last wrote or adopted. Another tab's change is merged against it (the storage listener, sync.ts). */
  lastSaved: string | null;
  /** Whether the log is kept in the database (logstore.ts), with no size limit but the phone's; else in localStorage as one text. */
  db: boolean;
  /** Whether the log is in the database and this tab cannot reach it: the database would not open at the start (logstore.ts notOpened), or could not be read since (logLost). The tab then runs no further (page.ts lostShow). */
  away: boolean;
}
/* A tab that cannot reach its log writes nothing and takes no taps: what it would show is an older copy, or a log
   that lacks what another tab saved, and anything kept from it would go over the log in the database, here and in the
   account. Its page says so in one line over everything, and the next start reads the log. */
/** What a tab that cannot reach its log says (above), on its page and its menu. */
export const LOST_LINE = "Your log didn't open. Close the app and open it again";
/** Marks this tab as one that cannot reach its log, after the start (above): nothing more is saved or synced, and its page says so. */
export function logLost(e: unknown): void {
  log('storage', e);
  device.away = true;
  device.ok = device.boot = false;
  fx.setSaveState();
}
/** Where the save on this device stands (the type above). */
export const device: Device = {
  ok: true,
  boot: true,
  hadLocal: false,
  hadLog: false,
  lastSaved: null,
  db: false,
  away: false
};

/* Safari clears a site's stored data after seven days of use with no visit to it, an app on the home screen counted
   apart, and any browser may clear a site's storage when the phone runs short of space, unless the site asked to be
   kept and the browser granted it. A phone that holds a log asks, once a visit, at its first save; the browser decides
   without a question to the lifter (Chrome and Safari by how the app is used, a home-screen app among them). */
let keepAsked = false;
/** Asks the browser, once a visit, to keep this site's storage (above). */
export function keepStorage(): void {
  if (keepAsked) return;
  keepAsked = true;
  const s = navigator.storage;
  // A browser without the ask (an older one) keeps storage by its own rules; nothing to do.
  if (!s || typeof s.persist !== 'function' || typeof s.persisted !== 'function') return;
  s.persisted()
    .then(kept => kept || s.persist())
    .catch((e: unknown) => {
      log('storage-persist', e);
    });
}

/** Clears a timer that may not be set (a browser takes null, TypeScript's types do not). */
export const clearTimer = (t: number | null): void => {
  if (t != null) clearTimeout(t);
};

/* ---------- the error log ---------- */

/* Diagnostics log: the last 60 errors, kept in this browser only. Errors that
   would be swallowed silently land here, and Settings can copy them. Filled
   at start from LOGK, each entry checked as it is read. */
/** The last 60 errors on this device, oldest first. */
export const logBuf: LogEntry[] = [];
/** An entry of the error log as saved, or null when it is not one. */
const logEntryIn = (v: unknown): LogEntry | null => {
  const E = rec(v);
  if (!E || typeof E.t !== 'string' || typeof E.a !== 'string' || typeof E.m !== 'string' || typeof E.v !== 'string')
    return null;
  return {
    t: E.t,
    a: E.a,
    // An entry kept by a build that cleaned nothing is cleaned as it is read.
    m: E.m.startsWith('{') ? noteClean(E.m) : E.m.split(SERVER).map(logClean).join(SERVER),
    v: E.v,
    ...(typeof E.s === 'string' ? { s: framesOf(E.s) } : {}),
    ...(typeof E.n === 'number' && Number.isInteger(E.n) && E.n > 1 ? { n: E.n } : {})
  };
};
/* A URL's query and fragment, cut from what the log keeps. The log
   goes out with a problem report, and the page's own URL holds a reset
   link's token in its fragment for a moment after the link is opened; a stack
   frame carries that URL, and an error message can. Only the part after ? or #
   of a URL goes, up to the frame's :line:column, so the file and line stay and
   ordinary words with a ? or # in them are left alone. */
/** Text with the query and fragment of any URL in it cut out. */
export const logCut = (t: unknown): string =>
  String(t).replace(/([a-z][a-z0-9+.-]*:\/\/[^\s?#)]*)[?#](?:[^\s):]|:(?!\d))*/gi, '$1');
/** What the error log keeps: the first lines of a stack and how many characters of it, a message's characters, and how many entries. */
const LOG_LIMITS = { stackLines: 4, stackChars: 400, messageChars: 300, kept: 60 } as const;
/** What comes between the app's words and the server's in an entry of the log. */
const SERVER = ' (server: ';
/* A browser that can't read an entry, or a file being imported, quotes the place where it stopped, and that is what the
   lifter typed. An engine quotes the lifter's own quote marks too, so everything from the first mark of any kind to
   the last goes as one. An apostrophe inside a word is no mark: it is matched on its own, uncaptured. */
const MARKS = /\p{L}['’](?=\p{L})|(['"`‘’“”«»])/gu;
/** An error's words as the log keeps them, a report sends them and the account's error log takes them: what they quote
    taken out, any address cut to its path, any email address replaced. */
export function logClean(t: unknown): string {
  const s = logCut(t);
  const marks = [...s.matchAll(MARKS)].filter(m => m[1]).map(m => m.index);
  const [first, last] = [marks[0], marks[marks.length - 1]];
  // A mark with no other after it opens words that were cut short: they go to the end.
  const said =
    first === undefined || last === undefined ? s : `${s.slice(0, first)}"..."${last > first ? s.slice(last + 1) : ''}`;
  // It ends in letters and holds no slash or colon: a library's version ("three@0.159.0/build") and Safari's way of
  // writing a frame ("start@https://ironapp.org/index.html") are none.
  return said.replace(/[^\s@"/:]+@[^\s@"/:]+\.\p{L}{2,}/gu, '(email)');
}
/** An id or a code, as the app's own notes hold them: no space, quote mark or @ in it. */
const NOTE_ID = /^[\w:./-]*$/;
/** An error with no message, as JSON, whole or cut short: the app's own notes are ids and counts, so any other text in one is left out, whoever wrote it. */
const noteClean = (note: string): string => {
  let out = '',
    at = 0;
  // Each text between quote marks, and the last one where the note was cut before its closing mark.
  for (const m of note.matchAll(/"((?:[^"\\]|\\.)*)("|$)/g)) {
    const [whole, text = '', end = ''] = m;
    out += `${note.slice(at, m.index)}"${NOTE_ID.test(text) ? text : '...'}${end}`;
    at = m.index + whole.length;
  }
  return out + note.slice(at);
};
/** The places in the code of an error's stack, a line each, the first few. The rest of a stack is the message over again
    (Chrome and Android begin it so), and that can quote what the lifter typed over several lines. */
export const framesOf = (stack: string): string =>
  stack
    .split('\n')
    .filter(l => /^\s*at \S|:\d+\)?$/.test(l))
    .slice(0, LOG_LIMITS.stackLines)
    .map(l => logClean(l.trim()))
    .join('\n')
    .slice(0, LOG_LIMITS.stackChars);
/* The log as saved is read in before anything is recorded or shown: an error can come while the start still waits for
   the log's database, and writing the log then from what this page alone had recorded would put the saved one out. */
let logRead = false;
/** Reads the error log as saved into logBuf, before what this page recorded, once a page. */
function logLoad(): void {
  if (logRead) return;
  logRead = true;
  try {
    const a = arr(parseJson(localStorage.getItem(LOGK) || '[]'));
    // Each entry checked (logEntryIn); one that is not an entry is left out.
    const saved: LogEntry[] = [];
    if (a)
      for (const e of a) {
        const x = logEntryIn(e);
        if (x) saved.push(x);
      }
    logBuf.unshift(...saved);
  } catch (e) {
    // No readable error log yet: the log starts empty.
  }
}

/** What runs after each error is recorded (onLog): its area and the error as given. */
const logHooks: ((area: string, err: unknown) => void)[] = [];
/** Runs `f` after each error is recorded, with its area and the error as given (the app's error log, errlog.ts). */
export function onLog(f: (area: string, err: unknown) => void): void {
  logHooks.push(f);
}
/** Records an error under an area, with the first places in its stack, in the log Settings can copy and a problem report
    carries: cleaned as it is kept (logClean). */
export function log(area: string, err: unknown): void {
  logLoad();
  for (const f of logHooks)
    try {
      f(area, err);
    } catch (e) {
      /* a listener of the log must never stop it */
    }
  try {
    const E = rec(err);
    // What an account server said that the app does not show (serverSaid, scripts/cloud-supabase.js) is kept here.
    const said = E && typeof E.serverSaid === 'string' ? `${SERVER}${logClean(E.serverSaid)})` : '';
    const m = (E && !E.message ? noteClean(JSON.stringify(err)) : logClean(E ? E.message : err)) + said;
    // Where it broke, not only what it said: the places travel with a problem report, so a crash can be found in the code without the phone.
    const st = E && typeof E.stack === 'string' ? framesOf(E.stack) : '';
    const t = new Date().toISOString(),
      msg = m.slice(0, LOG_LIMITS.messageChars);
    /* The same error again (its area, message, build and place in the code), straight after itself, is counted on its line (n) with the time it last came, so one that
       repeats (a sign-in tried each time the app comes back to the screen, offline) cannot push an earlier one out of
       the LOG_LIMITS.kept kept or the 10 a problem report carries. */
    const last = logBuf[logBuf.length - 1];
    if (last && last.a === area && last.m === msg && last.v === APP_VERSION && (last.s || '') === st) {
      last.t = t;
      last.n = (last.n || 1) + 1;
    } else logBuf.push({ t, a: area, m: msg, v: APP_VERSION, ...(st ? { s: st } : {}) });
    while (logBuf.length > LOG_LIMITS.kept) logBuf.shift();
    localStorage.setItem(LOGK, JSON.stringify(logBuf));
  } catch (e) {
    /* logging must never throw */
  }
}

/* ---------- Undo's steps ---------- */

/** What every Undo step holds: a direct reversal while the session is open, when it was kept, and the words that reported it. */
interface StepCommon {
  inv: (() => boolean) | null;
  t: number;
  /** The words of the message that reported the change, so Undo can say what it takes back; absent on a step kept by a build before 2.30 or by a change that reported nothing. */
  said?: string;
}
/** A step that keeps the whole log before the action and right after it (captured at the next save): every step an
    older build kept, read back as it was. */
interface WholeStep extends StepCommon {
  pre: string;
  post: string | null;
}
/** The documents a change changed, as stored on the phone (logstore.ts), by id: each before the change and right after
    it, null where there was none. */
export interface StepDocs {
  pre: Record<string, string | null>;
  post: Record<string, string | null>;
}
/** A step that keeps only the documents its change changed (above), found as the change ends (stepDocs) against the
    documents the log was made into as it began (`base`, dropped then); `docs` is null until that. */
interface DocsStep extends StepCommon {
  docs: StepDocs | null;
  base: ReadonlyMap<string, string> | null;
}
/** One step Undo can take back (above): one that keeps whole logs holds `pre`. */
export type UndoStep = WholeStep | DocsStep;
/** Undo's steps are kept this many days; the Settings line says so. */
export const UNDO_DAYS = 7;

/* Undo steps: the state before a destructive action, and the state right
   after it (captured at the next save). See snapshot() and ACT.undo. */
/** The steps Undo can take back, oldest first; UNDO_MAX at most. */
export const undoStack: UndoStep[] = [],
  UNDO_MAX = 20;
/* Undo history survives a reload and a closed app. A step holds the documents its change changed, or two whole copies
   of the log (WholeStep), so it lives in IndexedDB, whose quota is separate from
   and much larger than localStorage's: it can never crowd out the main save.
   Entries older than UNDO_DAYS are dropped. The reversal functions some
   in-session entries carry cannot be stored; after a reload those entries
   undo through the three-way merge, which gives the same result. Best
   effort: without IndexedDB, Undo works for this visit only.
   Each step is stored under a key of its own (STEP_KEY and its id), written
   when it is new or changes (its log after the change kept, or its words)
   and deleted when it leaves the list, so a change writes its own step, not
   all 20 again (on two years of training, 416 sessions, rewriting the list
   is 40 copies of the log, about half a second of an older phone's time
   each; one step is two). Steps kept by 2.57 and before, the whole list
   under 'stack', are read and then stored on their own. */
const UNDO_DB = ENV === 'preview' ? `${STORAGE_ID}-preview-undo` : `${STORAGE_ID}-undo`,
  UNDO_TTL = UNDO_DAYS * DAY_MS;
let undoDbP: Promise<IDBDatabase | null> | null = null;
function undoDb(): Promise<IDBDatabase | null> {
  if (!undoDbP)
    undoDbP = new Promise(res => {
      try {
        const r = indexedDB.open(UNDO_DB, 1);
        r.onupgradeneeded = () => r.result.createObjectStore('kv');
        r.onsuccess = () => res(r.result);
        r.onerror = () => res(null);
      } catch (e) {
        // No IndexedDB here (a private window, an old browser): Undo keeps this visit's steps in memory alone.
        res(null);
      }
    });
  return undoDbP;
}
/** Whether a write of the steps is waiting for the tap that changed them to end. */
let undoWaiting = false;
/** The key prefix of a step stored on its own (above); the list as 2.57 and before kept it is under LEGACY_KEY. */
const STEP_KEY = 'step:',
  LEGACY_KEY = 'stack';
/** Each step's id in the store, given when it is first written or read back. */
const stepIds = new WeakMap<UndoStep, string>();
/** A step's id in the store: the time it was kept and a fresh id, unique on this phone. */
function stepId(e: UndoStep): string {
  let id = stepIds.get(e);
  if (!id) {
    id = `${e.t || Date.now()}-${uid()}`;
    stepIds.set(e, id);
  }
  return id;
}
/** What a step as stored says beyond its log before: whether its log after is kept, and its words. The log before changes only where a merge gives the step another copy to go back to (undoKeeps), which marks the step as not stored as it now is. */
const stepSig = (e: UndoStep): string => `${('pre' in e ? e.post != null : e.docs != null) ? 'p' : ''}|${e.said ?? ''}`;
/** The steps in the store, by id, with what each says (stepSig), or '' while that is not known (read back, or being written); a step not listed here is not stored. */
const stepsStored = new Map<string, string>();
/** Whether the list as 2.57 kept it is still in the store, to be deleted once the steps are stored on their own. */
let legacyStored = false;
/** Writes the steps to IndexedDB now: the new and changed ones, and deletes those that left the list. */
async function undoWrite(): Promise<void> {
  undoWaiting = false;
  const db = await undoDb();
  if (!db) return;
  try {
    const tx = db.transaction('kv', 'readwrite');
    const st = tx.objectStore('kv');
    const live = new Set<string>(),
      put = new Map<string, string>(),
      gone: string[] = [];
    for (const e of undoStack) {
      const id = stepId(e),
        sig = stepSig(e);
      live.add(id);
      // A step whose change is still being made is stored once it knows what the change changed (stepDocs).
      if (stepsStored.get(id) === sig || (!('pre' in e) && !e.docs)) continue;
      const said = e.said ? { said: e.said } : {};
      st.put(
        'pre' in e
          ? { pre: e.pre, post: e.post, t: e.t || Date.now(), ...said }
          : { d: e.docs, t: e.t || Date.now(), ...said },
        STEP_KEY + id
      );
      put.set(id, sig);
      /* A step being written is in the store from the moment it is put, what it says unknown until the write ends: a
         step taken back before then (Undo tapped at once) is deleted by the next write, which runs after this one. It
         was left in the store, and the next visit offered it again, then said "Nothing to Undo". */
      stepsStored.set(id, '');
    }
    for (const id of stepsStored.keys())
      if (!live.has(id)) {
        st.delete(STEP_KEY + id);
        gone.push(id);
      }
    const legacy = legacyStored;
    if (legacy) st.delete(LEGACY_KEY);
    // The store's own record follows the write only once it has ended: a write that failed is tried again next time.
    tx.oncomplete = () => {
      for (const [id, sig] of put) stepsStored.set(id, sig);
      for (const id of gone) stepsStored.delete(id);
      if (legacy) legacyStored = false;
    };
    tx.onerror = () => log('undo-save', tx.error);
    /* Committed at once rather than when the page next idles: a page reloaded or closed straight after (Update, the
       app closed, another address) can be gone before the write ends, and Undo then takes back the change before it.
       A browser without commit() ends the write when it idles. */
    if ('commit' in tx) tx.commit();
  } catch (e) {
    log('undo-save', e);
  }
}
/* The steps are written as the tap that changed them ends: a microtask, so the step, the log right after it and its
   words, all made in that tap, go in one write, and the write is under way before anything else can happen. Waiting for a pause in the taps, or
   for the page to be hidden or left, a change made just before the app closed would lose its step, and in WebKit a
   write begun as the page is torn down (a reload with no hiding first: Update, another address) never ends. Either
   way Undo would then take back the change before it. */
/** Writes the steps to IndexedDB as the current tap ends. */
export function undoPersist(): void {
  if (undoWaiting) return;
  undoWaiting = true;
  queueMicrotask(() => {
    if (undoWaiting) void undoWrite();
  });
}
/** A step's documents as stored (StepDocs), each a text or null; null when they cannot be read so, and the step is left. */
function docsRead(v: unknown): StepDocs | null {
  const D = rec(v);
  const side = (x: unknown): Record<string, string | null> | null => {
    const r = rec(x);
    if (!r) return null;
    const out: Record<string, string | null> = {};
    for (const k in r) {
      const t = r[k];
      if (t !== null && typeof t !== 'string') return null;
      out[k] = t;
    }
    return out;
  };
  const pre = D && side(D.pre),
    post = D && side(D.post);
  return pre && post ? { pre, post } : null;
}
/** Reads the steps saved by an earlier visit, those under a week old, once at start. */
export async function undoRestore(): Promise<void> {
  const db = await undoDb();
  if (!db) return;
  const read = await new Promise<{ legacy: unknown; steps: [string, unknown][] }>(res => {
    const got: { legacy: unknown; steps: [string, unknown][] } = { legacy: null, steps: [] };
    try {
      // One pass over the store's keys from the list as 2.57 kept it ('stack') to the last step ('step:' and an id).
      const q = db
        .transaction('kv')
        .objectStore('kv')
        .openCursor(IDBKeyRange.bound(LEGACY_KEY, STEP_KEY + '\uffff'));
      q.onsuccess = () => {
        const c = q.result;
        if (!c) {
          res(got);
          return;
        }
        const k = String(c.key);
        // A cursor's value is typed any; the cast reads it as the unknown value it is.
        const v = c.value as unknown;
        if (k === LEGACY_KEY) got.legacy = v;
        else if (k.startsWith(STEP_KEY)) got.steps.push([k.slice(STEP_KEY.length), v]);
        c.continue();
      };
      q.onerror = () => res(got);
    } catch (e) {
      // The store cannot be read (a database another build made): no steps to restore, and the reason is kept.
      log('undo-read', e);
      res(got);
    }
  });
  const now = Date.now();
  /* Every step found is noted as stored, so one not taken back into the list (too old, past the newest UNDO_MAX, or
     steps kept here already this visit) is deleted at the next write, as the whole list once was written over. */
  for (const [id] of read.steps) stepsStored.set(id, '');
  legacyStored = read.legacy != null;
  const found: { e: UndoStep; id: string | null }[] = [];
  /* One step is taken once, by its time and its log before, however many copies the store holds: a tab still on a
     build that kept the whole list writes it under 'stack' again after another tab took Update, and two tabs of this
     build opened together can each store the list's steps on their own, so a step can be in the store two or three
     times. Taken as steps
     of their own, the copies would make Undo say "Undone" and take nothing back. A step stored on its own is taken
     first, so it keeps its id; every copy left is deleted at the next write. */
  const seen = new Set<string>();
  const take = (v: unknown, id: string | null): void => {
    const E = rec(v);
    if (!E) return;
    // A step of either form (UndoStep): its documents (`d`), or the whole log before it as every older build kept.
    const d = docsRead(E.d);
    const key =
      typeof E.pre === 'string'
        ? `${Number(E.t) || 0}|${E.pre}`
        : d
          ? `${Number(E.t) || 0}|d|${JSON.stringify(d.pre)}`
          : '';
    if (!key || seen.has(key)) return;
    seen.add(key);
    if (now - (Number(E.t) || 0) >= UNDO_TTL) return;
    const common = { inv: null, t: Number(E.t), ...(typeof E.said === 'string' ? { said: E.said } : {}) };
    found.push({
      e:
        typeof E.pre === 'string'
          ? { ...common, pre: E.pre, post: typeof E.post === 'string' ? E.post : null }
          : { ...common, docs: d, base: null },
      id
    });
  };
  for (const [id, v] of read.steps) take(v, id);
  for (const v of arr(read.legacy) || []) take(v, null);
  if (!undoStack.length) {
    found.sort((a, b) => a.e.t - b.e.t);
    for (const f of found.slice(-UNDO_MAX)) {
      if (f.id) {
        stepIds.set(f.e, f.id);
        stepsStored.set(f.id, stepSig(f.e));
      }
      undoStack.push(f.e);
    }
  }
  // Steps to delete or to store on their own: written now, not left for the next change.
  if (legacyStored || [...stepsStored.values()].includes('')) undoPersist();
  if (undoStack.length && ui.tab === 'settings' && !ui.modal) fx.rerenderKeepScroll();
}
/** Drops every step, here and in IndexedDB (a restore, a sign-in that takes the account's log). */
export function undoForget(): void {
  undoStack.length = 0;
  undoWaiting = false;
  keepIn = [];
  keepLost = [];
  undoDb().then(db => {
    if (!db) return;
    try {
      const tx = db.transaction('kv', 'readwrite');
      // The store holds Undo's steps alone, each on its own and, from before 2.58, the list.
      tx.objectStore('kv').clear();
      tx.oncomplete = () => {
        stepsStored.clear();
        legacyStored = false;
      };
    } catch (e) {
      log('undo-clear', e);
    }
  });
}
/* inv, when given, reverses the action directly on the current state and
   returns true, or returns false when things have moved on too far, in which
   case Undo falls back to the merge. Used for the in-session actions, where
   a set logged a second later touches the same record. */
/** Keeps the log as it is before a destructive action, so Undo can put it back: given its documents as the action
    begins (`base`), the step keeps only those the action changes, found as it ends (stepDocs); else the whole log. */
export function snapshot(inv?: (() => boolean) | null, base?: ReadonlyMap<string, string> | null): void {
  const common = { inv: typeof inv === 'function' ? inv : null, t: Date.now() };
  try {
    undoStack.push(base ? { ...common, docs: null, base } : { ...common, pre: JSON.stringify(state), post: null });
  } catch (e) {
    // A log JSON cannot write is not kept as a step: the action goes ahead without Undo, and the reason is kept.
    log('undo-step', e);
    return;
  }
  while (undoStack.length > UNDO_MAX) undoStack.shift();
  undoPersist();
}
/** Finds what the change step `e` was kept for changed: each document whose text the change's end (`next`, the documents
    as the change left them: all of them when `all`, else the ones it touched) gives otherwise than the step's base, before
    and after; the base is then let go. A step that keeps whole logs is left. */
export function stepDocs(e: UndoStep, next: Readonly<Record<string, string>>, all: boolean): void {
  if ('pre' in e || !e.base) return;
  const base = e.base;
  const pre: Record<string, string | null> = {},
    post: Record<string, string | null> = {};
  for (const id in next) {
    const was = base.get(id) ?? null,
      now = next[id] ?? null;
    if (was !== now) {
      pre[id] = was;
      post[id] = now;
    }
  }
  if (all)
    for (const [id, t] of base)
      if (!(id in next)) {
        pre[id] = t;
        post[id] = null;
      }
  e.docs = { pre, post };
  e.base = null;
  undoPersist();
}
/* Undo goes back to the log as it stood before the change. A change made to a record that another tab or phone had
   changed, unseen here, replaces that copy when the two are merged and this one is kept as the later edit. The step
   that changed the record then goes back to the copy it replaced, not to the one this device held before it: Undo
   would otherwise take the other's change away with this one, on every device. */
/** The copies a merge replaced that no step has been given yet, the steps still to look in (the newest last), and the timer of the next look. */
let keepLost: Lost[] = [];
let keepIn: UndoStep[] = [];
let keepT: ReturnType<typeof setTimeout> | null = null;
/** The steps looked in at once, in the merge's own stretch of work: Undo is nearly always of one of the newest changes. Each look reads a step's whole log, so the older steps are looked in one a turn of the event loop (keepLater), and all at once if Undo is tapped first (undoKeepsNow). */
const KEEP_NOW = 2;
/** The record or value keyed `key` in a saved log, with the way to replace it; null when the log holds none. */
function heldIn(log: Rec, key: string): { v: unknown; put: (v: unknown) => void } | null {
  const cut = key.indexOf('/');
  if (cut < 0) return null;
  const list = key.slice(0, cut),
    id = key.slice(cut + 1);
  if (list === '' || list === 'settings') {
    const o = list ? rec(log['settings']) : log;
    return o ? { v: o[id], put: v => (v === undefined ? delete o[id] : (o[id] = v)) } : null;
  }
  const rows = arr(log[list]);
  const at = rows ? rows.findIndex(r => rec(r)?.['id'] === id) : -1;
  return rows && at >= 0 ? { v: rows[at], put: v => (rows[at] = v) } : null;
}
/** Looks in one step for every copy still to place: a step that changed a record from the copy both sides had agreed on goes back to the copy the merge replaced. The step's log is read once, whatever the number of copies. True when the step changed. */
function keepLook(e: UndoStep): boolean {
  if (!('pre' in e)) return keepLookDocs(e);
  let changed = false;
  try {
    const pre = rec(parseJson(e.pre));
    if (!pre) return false;
    let post: Rec | null | undefined;
    keepLost = keepLost.filter(x => {
      const was = heldIn(pre, x.key);
      const agreed = (v: unknown): boolean => (x.is ? x.is(v) : Hx(v) === x.base);
      if (!was || !agreed(was.v)) return true;
      if (post === undefined) post = e.post == null ? null : rec(parseJson(e.post));
      const after = post ? heldIn(post, x.key) : null;
      if (post && after && agreed(after.v)) return true;
      was.put(x.copy);
      changed = true;
      return false;
    });
    if (changed) e.pre = JSON.stringify(pre);
  } catch (err) {
    // A step that cannot be read is left as it is: Undo then goes back to the copy this device held.
    log('undo', err);
  }
  return changed;
}
/** The document of `side` (a step's documents, read once each into `read`) that holds the record or value keyed `key`:
    core alone for a setting or a field of the log's own, as the log keeps them there. */
function heldInDocs(
  side: Readonly<Record<string, string | null>>,
  read: Map<string, Rec | null>,
  key: string
): { id: string; at: { v: unknown; put: (v: unknown) => void } } | null {
  const list = key.slice(0, Math.max(0, key.indexOf('/')));
  for (const id in side) {
    if ((list === '' || list === 'settings') && id !== 'core') continue;
    if (!read.has(id)) read.set(id, rec(parseJson(side[id] ?? 'null')));
    const doc = read.get(id);
    const at = doc ? heldIn(doc, key) : null;
    if (at) return { id, at };
  }
  return null;
}
/** keepLook for a step that keeps the documents its change changed: a record it did not change is in none of them. */
function keepLookDocs(e: DocsStep): boolean {
  const d = e.docs;
  if (!d) return false;
  const pre = new Map<string, Rec | null>(),
    post = new Map<string, Rec | null>(),
    changed = new Set<string>();
  try {
    keepLost = keepLost.filter(x => {
      const agreed = (v: unknown): boolean => (x.is ? x.is(v) : Hx(v) === x.base);
      const was = heldInDocs(d.pre, pre, x.key);
      if (!was || !agreed(was.at.v)) return true;
      const after = heldInDocs(d.post, post, x.key);
      if (after && agreed(after.at.v)) return true;
      was.at.put(x.copy);
      changed.add(was.id);
      return false;
    });
    for (const id of changed) d.pre[id] = JSON.stringify(pre.get(id));
  } catch (err) {
    // A step that cannot be read is left as it is: Undo then goes back to the copy this device held.
    log('undo', err);
  }
  return changed.size > 0;
}
/** Looks in the newest step not yet looked in. A step that changed is stored again: its log before is not what the store holds. */
function keepOne(): void {
  const e = keepIn.pop();
  if (!e || !keepLost.length) {
    keepIn = [];
    keepLost = [];
    return;
  }
  if (keepLook(e)) {
    stepsStored.set(stepId(e), '');
    undoPersist();
  }
  if (!keepLost.length || !keepIn.length) {
    keepIn = [];
    keepLost = [];
  }
}
/** Looks in the remaining steps, one a turn of the event loop. */
function keepLater(): void {
  if (keepT || !keepIn.length) return;
  keepT = setTimeout(() => {
    keepT = null;
    keepOne();
    keepLater();
  }, 0);
}
/** Gives the Undo step that changed each record a merge kept over another copy (`lost`) that copy to go back to: the newest steps at once, the older ones over the next turns of the event loop. */
export function undoKeeps(lost: readonly Lost[]): void {
  if (!lost.length || !undoStack.length) return;
  keepLost.push(...lost);
  keepIn = [...undoStack];
  for (let n = 0; n < KEEP_NOW && keepIn.length; n++) keepOne();
  keepLater();
}
/** Finishes at once what undoKeeps left for later: called before a step is taken back, so Undo never reads a step still to be looked in. */
export function undoKeepsNow(): void {
  while (keepIn.length) keepOne();
}
/* The first save after a snapshot is the action itself; remember the result,
   so Undo can tell the action apart from anything logged after it. */
/** Records the log right after the last snapshotted action, at its first save. */
export function capturePost(): void {
  const e = undoStack[undoStack.length - 1];
  // A step that keeps documents found them as its change ended (stepDocs).
  if (e && 'pre' in e && e.post == null) {
    try {
      e.post = JSON.stringify(state);
      undoPersist();
    } catch (x) {
      log('undo', x);
    }
  }
}

/* ---------- reading the save ---------- */

/* A screen's small choice kept on this phone only (By region's weeks, the
   map's view, a line dismissed on Today): read and written here, as every
   stored value is. */
/** A choice kept on this phone, as saved, or null. */
export function prefGet(key: string): string | null {
  try {
    return localStorage.getItem(key);
  } catch (e) {
    // Private mode or blocked storage refuses the read: the screen's default.
    return null;
  }
}
/** Keeps a choice on this phone; false when storage refused it (it then lasts this visit only). */
export function prefSet(key: string, v: string): boolean {
  try {
    localStorage.setItem(key, v);
    return true;
  } catch (e) {
    // Private mode or a full store refuses the write: the screen keeps the choice for this visit.
    return false;
  }
}
/** Forgets a choice kept on this phone. */
export function prefDel(key: string): void {
  try {
    localStorage.removeItem(key);
  } catch (e) {
    // Blocked storage keeps nothing to forget.
  }
}
/** Whether localStorage can be written at all. */
function storageTest(): boolean {
  try {
    localStorage.setItem('__il', '1');
    localStorage.removeItem('__il');
    return true;
  } catch (e) {
    // Storage blocked (a private window with it off): the app runs without it for this visit.
    return false;
  }
}
/** The log the database holds (logstore.ts openLog), read through normalize(), or a new log when it holds none. */
function opened(raw: Rec | null): State {
  device.db = true;
  // The write-ahead copy is in localStorage (logstore.ts): with it blocked, nothing is written, as without a database.
  device.ok = device.boot = storageTest();
  // With its core unreadable the settings and routines here are the app's own, made just now, so the notes do not describe this log (sync.ts syncStart): signed in, the account's are taken.
  device.hadLocal = raw != null && raw['settings'] !== undefined;
  return normalize(raw);
}
/** The save on this device, read through normalize(), or a new log. */
export function load(): State {
  device.ok = device.boot = storageTest();
  if (!device.ok) return normalize(null);
  let raw: string | null = null;
  try {
    raw = localStorage.getItem(KEY);
    if (raw) {
      const st = normalize(parseJson(raw));
      device.hadLocal = true;
      device.lastSaved = raw;
      return st;
    }
  } catch (e) {
    /* An unreadable save would be replaced by a fresh state on the next
       save, destroying it. Keep the raw text aside so it can be recovered. */
    log('load', e);
    device.hadLocal = false;
    let kept = false;
    try {
      if (raw) {
        localStorage.setItem(UNREAD_KEY, raw);
        kept = true;
      }
    } catch (e2) {
      log('load', e2);
    }
    /* Not kept aside (a full store refused the copy, or the save could not
       even be read out): it is the only copy, so nothing is saved over it
       this visit, and the menu says Not saving. */
    if (!kept) device.ok = device.boot = false;
  }
  return normalize(null);
}

/** The key a save this build could not read is kept under (load, above), so a later build or the lifter can still recover it. */
const UNREAD_KEY = KEY + '.unreadable';
/** The save kept aside because it could not be read at start, as text, or '' when there is none. */
export function unreadableRaw(): string {
  try {
    return localStorage.getItem(UNREAD_KEY) || '';
  } catch (e) {
    // Storage this browser refuses: nothing kept aside can be read.
    return '';
  }
}
/** Keeps a part of the log that could not be read (logstore.ts readDocs) as such a save is, where none is kept yet: Settings says so and shows its text. Whether it is kept here. */
export function unreadableKeep(text: string): boolean {
  try {
    if (!text || localStorage.getItem(UNREAD_KEY)) return false;
    localStorage.setItem(UNREAD_KEY, text);
    return true;
  } catch (e) {
    // No room for it here.
    log('load', e);
    return false;
  }
}
/** Deletes the save kept aside, once a restore has read it; with every other part kept, logstore.ts unreadForget. */
export function unreadableForget(): void {
  try {
    localStorage.removeItem(UNREAD_KEY);
  } catch (e) {
    // Storage this browser refuses: there is nothing kept aside to delete.
  }
}
/** Empties the error log, here and on this device (Settings, Clear log). */
export function logClear(): void {
  logBuf.length = 0;
  try {
    localStorage.removeItem(LOGK);
  } catch (e) {
    log('diag', e);
  }
}

/* ---------- the settings kept aside for the demo ---------- */

// The settings are taken when the demo goes in (not again while it is still
// loaded, which would keep what was changed while looking around), and are
// put back only while this is still a first run: once a routine is picked,
// a session is logged or an account brings a log, every setting is the
// person's own, and a snapshot left from earlier is thrown away unused.
/** Whether this is still a first run: nothing picked, logged or signed in, so the demo's settings are not yet anyone's own. */
const demoFirstRun = (): boolean => !state.settings.onboarded && !realCount(state) && !state.draft;
/** Keeps the settings aside when the demo is loaded on a first run. */
export function demoKeep(): void {
  if (!demoFirstRun() || state.sessions.some(x => x.demo)) return;
  try {
    localStorage.setItem(DEMOSET_KEY, JSON.stringify(state.settings));
  } catch (e) {
    log('demo', e);
  }
}
/** Puts the settings kept aside back when the demo leaves a first run. */
export function demoRestore(): void {
  let saved: unknown = null;
  try {
    const t = localStorage.getItem(DEMOSET_KEY);
    saved = t ? parseJson(t) : null;
    localStorage.removeItem(DEMOSET_KEY);
  } catch (e) {
    log('demo', e);
  }
  const S = rec(saved);
  if (!S || !demoFirstRun()) return;
  // Facts about this device and its backups are not part of looking around.
  const keep = {
    onboarded: state.settings.onboarded,
    lastExport: state.settings.lastExport,
    calSnooze: state.settings.calSnooze
  };
  state.settings = normalize({ ...state, settings: { ...S, ...keep } }).settings;
}
/** Takes the demo out of the log an empty account is about to take, with the settings it changed; true when there was one. The log without it is a new one, so nothing read from the demo is shown again (live.ts). */
export function demoOut(): boolean {
  if (!hasDemo(state)) return false;
  const own = { ...state };
  stripDemo(own);
  setState(own);
  demoRestore();
  return true;
}

/* ---------- a log kept aside for another account ---------- */

/* A phone signed in to one account that holds another account's log, told
   to use this account's log, keeps the other's aside first, whole, with the
   sync notes that go with it, so nothing only this phone holds is lost: the
   next sign-in to that account on this phone starts from it (asideOf) and
   syncs as a continuation. Your data lists what is kept (asideList), and
   Erase everything clears it with the rest (asideClear).
   A log kept aside is a whole copy of a log, so it lives in IndexedDB, as
   Undo's copies do: that room is separate from localStorage's and far
   larger, so a log kept aside never crowds out the save of the log in use,
   then or as that log grows (tests/room.js: kept in
   localStorage, a log of 40% of the room kept aside made the save of a log
   of 62% of it fail, and every save after it). Your data's line reads a list
   held in memory (asideIdx), read from the database at start and kept
   current by every change here. */
/** What is kept aside for an account: its log, its sync notes, and when. */
interface Aside {
  at: number;
  state: State;
  /** Its notes as they were kept with it (sync.ts keepHere). */
  notes: Rec;
}
/** A log kept aside, as Your data lists it: its account, its sessions, and when it was kept. */
interface AsideEntry {
  acct: string;
  sessions: number;
  at: number;
}
const ASIDE_DB = ENV === 'preview' ? `${STORAGE_ID}-preview-aside` : `${STORAGE_ID}-aside`;
let asideDbP: Promise<IDBDatabase | null> | null = null;
/** The logs kept aside, as Your data lists them (above). */
const asideIdx: AsideEntry[] = [];
function asideDb(): Promise<IDBDatabase | null> {
  if (!asideDbP)
    asideDbP = new Promise(res => {
      try {
        const r = indexedDB.open(ASIDE_DB, 1);
        r.onupgradeneeded = () => r.result.createObjectStore('kv');
        r.onsuccess = () => res(r.result);
        r.onerror = () => res(null);
      } catch (e) {
        // No IndexedDB here (an old browser): nothing can be kept aside, so the lifter is told there is no room.
        res(null);
      }
    });
  return asideDbP;
}
/** One write to the aside database, true once it is on the device (the transaction complete, not only the request). */
async function asideWrite(run: (s: IDBObjectStore) => void): Promise<boolean> {
  const db = await asideDb();
  if (!db) return false;
  return new Promise(res => {
    try {
      const tx = db.transaction('kv', 'readwrite');
      tx.oncomplete = () => res(true);
      tx.onerror = () => res(false);
      tx.onabort = () => {
        log('aside', tx.error || new Error('the write was not kept'));
        res(false);
      };
      run(tx.objectStore('kv'));
    } catch (e) {
      log('aside', e);
      res(false);
    }
  });
}
/** A cursor over the aside database as it is read: a stored value is unknown until checked (the browser types it any). */
type AsideCursor = { key: IDBValidKey; value: unknown; continue(): void } | null;
/** Every entry of the aside database, by account, or none when it cannot be read. */
async function asideAll(): Promise<[string, Rec][]> {
  const db = await asideDb();
  if (!db) return [];
  return new Promise(res => {
    try {
      const out: [string, Rec][] = [];
      const q = db.transaction('kv').objectStore('kv').openCursor();
      const step = (c: AsideCursor): void => {
        if (!c) return res(out);
        const R = rec(c.value);
        if (typeof c.key === 'string' && R) out.push([c.key, R]);
        c.continue();
      };
      q.onsuccess = () => step(q.result);
      q.onerror = () => res(out);
    } catch (e) {
      log('aside', e);
      res([]);
    }
  });
}
/** Notes in the list a log kept aside for an account, in place of any it had. */
function indexAside(e: AsideEntry): void {
  const i = asideIdx.findIndex(x => x.acct === e.acct);
  if (i >= 0) asideIdx.splice(i, 1);
  asideIdx.push(e);
}
/** Keeps a log (its text, as the caller took it) and the notes given aside for the account they belong to: true once it is on the device. */
export async function keepAside(acct: string, text: string, notes: unknown): Promise<boolean> {
  const id = fixId(acct),
    at = Date.now(),
    noted = JSON.stringify(notes);
  const S = rec(parseJson(text));
  const sessions = S ? (arr(S.sessions) || []).length : 0;
  const ok = await asideWrite(s => {
    s.put({ at, sessions, state: text, notes: noted }, id);
  });
  if (ok) indexAside({ acct: id, sessions, at });
  return ok;
}
/** The log kept aside for an account, read through normalize(), or null when there is none; it stays kept until dropAside. */
export async function asideOf(acct: string): Promise<Aside | null> {
  const id = fixId(acct);
  const hit = (await asideAll()).find(([k]) => k === id);
  const A = hit ? hit[1] : null;
  if (!A || typeof A.state !== 'string') return null;
  const N = rec(typeof A.notes === 'string' ? parseJson(A.notes) : null) || {};
  return { at: Number(A.at) || 0, state: normalize(parseJson(A.state)), notes: N };
}
/** Removes the log kept aside for an account, once it is the log in use and saved on the device. */
export async function dropAside(acct: string): Promise<void> {
  const id = fixId(acct);
  if (await asideWrite(s => s.delete(id))) {
    const i = asideIdx.findIndex(x => x.acct === id);
    if (i >= 0) asideIdx.splice(i, 1);
  }
}
/** The logs kept aside on this device: each account, its sessions and when it was kept. */
export function asideList(): AsideEntry[] {
  return asideIdx.map(e => ({ ...e }));
}
/** Removes every log kept aside (Erase everything). */
export function asideClear(): void {
  asideIdx.length = 0;
  void asideWrite(s => s.clear());
}
/* A preview of r56.1 kept the log aside in localStorage,
   under ASIDE_KEY and the account; such a copy is moved into the database at
   start, then removed, so it is neither lost nor left taking the log's room. */
/** Reads the list of logs kept aside at start, after moving any a preview kept in localStorage; Your data is redrawn if it is open. */
async function asideStart(): Promise<void> {
  const old: [string, string][] = [];
  try {
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i);
      const v = k && k.startsWith(ASIDE_KEY) ? localStorage.getItem(k) : null;
      if (k && v) old.push([k, v]);
    }
  } catch (e) {
    log('aside', e);
  }
  for (const [k, v] of old) {
    const A = rec(parseJson(v));
    if (!A || !A.state) continue;
    const moved = await keepAside(k.slice(ASIDE_KEY.length), JSON.stringify(A.state), {
      meta: A.meta,
      editAt: A.editAt,
      last: A.last
    });
    if (moved)
      try {
        localStorage.removeItem(k);
      } catch (e) {
        log('aside', e);
      }
  }
  for (const [acct, A] of await asideAll())
    indexAside({ acct, sessions: Number(A.sessions) || 0, at: Number(A.at) || 0 });
  if (asideIdx.length && ui.tab === 'settings' && !ui.modal) fx.rerenderKeepScroll();
}

/* ---------- the menu button's two readings ---------- */

/** A backup is due this many days after the last one when this device holds the only copy, and an account counts as synced when it synced within as many. */
const BACKUP_DAYS = 7;
/* A browser keeps up to 5 MiB of a site's local storage, counted in UTF-16, about 2.5 million characters of the log's
   text; past it every save fails. Settings says so from 60% of it, a rule of thumb, while there is time to sign in or
   export a backup (docs/EVIDENCE.md). */
/** The characters of the log's text a browser keeps at most (above). */
const LOG_CAP_CHARS = 2_500_000;
/** The share of LOG_CAP_CHARS from which Settings says the log is near the limit (above). */
const LOG_NEAR_SHARE = 0.6;
/** Whether the log saved on this device is near the browser's limit (above); never where the database keeps it, which has none. */
export function logNearFull(): boolean {
  return !device.db && (device.lastSaved || '').length >= LOG_CAP_CHARS * LOG_NEAR_SHARE;
}

/* Everything lives in this one browser, so a backup is the only thing that
   survives a cleared cache or a new phone. Once real sessions exist, the
   header says so until a backup has been exported or copied in the last week.
   Demo data does not count. */
/** Whether the menu should say a backup is due. */
export function backupDue(): boolean {
  /* Signed in and synced, the account is where the log lives, as in any
     app; deletions are covered by Recently deleted (TRASH_DAYS) and Undo (UNDO_DAYS),
     so no reminder (no "Backup due" to a synced account while the
     first page says the account backs it up). */
  if (!state.sessions.some(s => !s.demo)) return false;
  const synced = cloud.on && cloud.last && Date.now() - cloud.last < BACKUP_DAYS * DAY_MS;
  if (synced) return false;
  if (!device.ok && !synced) return false;
  const le = state.settings.lastExport;
  // Every BACKUP_DAYS when this device holds the only copy: a phone that is
  // lost or wiped loses everything since the last backup.
  return !le || daysBetween(le, today()) > BACKUP_DAYS;
}
/* The menu button ends the top bar on every tab: a person for the
   account, with a dot for the save state (green synced, grey syncing, amber
   when something wants attention, red when nothing is being saved; none when
   the log is simply saved on this device). Wider screens show the words too.
   A tap opens the menu: account, Report a problem, the Guide, your data. */
/** The save state the menu button shows: its class (the dot's colour) and its words. */
export function saveStateNow(): { cls: string; txt: string } {
  let cls = '',
    txt = 'Saved on this device';
  /* A save the phone refuses is said first, signed in or not:
     "Synced" or "Offline, saved on this device" said nothing of a log that was
     not being saved here. */
  if (device.away) {
    cls = 'bad';
    txt = LOST_LINE;
  } else if (!device.ok) {
    cls = 'bad';
    txt = 'Not saving: back up to a file';
  } else if (cloud.on && cloud.status === 'synced') {
    cls = 'ok';
    txt = 'Saved to your account';
  } else if (cloud.on && (cloud.status === 'saving' || cloud.status === 'connecting')) {
    cls = 'busy';
    txt = 'Saving to your account';
  } else if (cloud.on && cloud.status === 'offline' && cloud.err) {
    // Refused, full or asking for a newer build: online, and waiting will not help; Settings says why.
    cls = 'warn';
    txt = 'Your account needs attention';
  } else if (cloud.on && cloud.status === 'offline') {
    cls = 'warn';
    txt = 'Offline, saved on this device';
  }
  // Synced means your data is already off this device; the backup reminder
  // then waits in Your data instead of up here.
  if (!cls && backupDue()) {
    cls = 'warn';
    txt = 'Saved · backup due';
  }
  return { cls, txt };
}

/* ---------- start ---------- */

/** What the storage part ran as the page loaded, in its order: the preview's
    mark on the page, whether a log was here, the error log, the error
    listeners, then the save read into the store. Called once, from main.ts at
    start. */
export function storageStart(fromDb: { log: Rec | null } | null): void {
  if (ENV === 'preview') document.documentElement.dataset.env = 'preview';
  try {
    device.hadLog = (fromDb != null && fromDb.log != null) || localStorage.getItem(KEY) != null;
  } catch (e) {
    // Storage blocked: read as a device with no log.
    device.hadLog = false;
  }
  logLoad();
  // An error's own object is typed any on the event; the cast reads it as the unknown value it is.
  window.addEventListener('error', e => log('uncaught', (e.error as unknown) || e.message));
  // The reason a promise was rejected with: the same cast.
  window.addEventListener('unhandledrejection', e => log('promise', e.reason as unknown));
  const st = fromDb ? opened(fromDb.log) : load();
  // A new install, with nothing saved on this phone yet, starts in its region's unit (region.ts).
  if (!device.hadLocal && device.ok) st.settings.unit = regionUnit() ?? st.settings.unit;
  setState(st);
  // The logs kept aside for other accounts, listed once read (Your data).
  asideStart().catch((e: unknown) => {
    log('aside', e);
  });
  // Records the save held that this build could not read are gone at the next save: say so in Diagnostics.
  droppedSaid(normalize.dropped);
}
/** Says in the error log how many damaged records reading the save left out, for Diagnostics; nothing when none. */
export function droppedSaid(n: number): void {
  if (n) log('load', new Error(`${n} damaged record${n === 1 ? ' was' : 's were'} skipped when the save was read`));
}

/* ---------- pictures' bytes ----------
   A picture on a note keeps its bytes in IndexedDB, as Undo's copies and a
   log kept aside do, under a database of its own, so it never crowds the
   log's save. pics.ts decides what is kept; these read and write it, and
   nothing else names the database. Best effort: without IndexedDB, Add
   picture says the photo could not be kept. */
const PIC_DB = ENV === 'preview' ? `${STORAGE_ID}-preview-pics` : `${STORAGE_ID}-pics`;
let picDbP: Promise<IDBDatabase | null> | null = null;
function picDb(): Promise<IDBDatabase | null> {
  if (!picDbP)
    picDbP = new Promise(res => {
      try {
        const r = indexedDB.open(PIC_DB, 1);
        r.onupgradeneeded = () => r.result.createObjectStore('pics', { keyPath: 'id' });
        r.onsuccess = () => res(r.result);
        r.onerror = () => {
          log('pics-open', r.error);
          res(null);
        };
      } catch (e) {
        // No IndexedDB (a private window, an old browser): no picture can be kept, and the reason is logged.
        log('pics-open', e);
        res(null);
      }
    });
  return picDbP;
}
/** Every picture row kept on this phone, each still unknown until pics.ts checks it. */
export async function picRowsRead(): Promise<unknown[]> {
  const db = await picDb();
  if (!db) return [];
  return new Promise(res => {
    try {
      // A request's result is typed any; the cast reads it as the unknown value it is, each row then checked by pics.ts.
      const q = db.transaction('pics').objectStore('pics').getAll() as IDBRequest<unknown>;
      q.onsuccess = () => res(arr(q.result) || []);
      q.onerror = () => {
        log('pics-read', q.error);
        res([]);
      };
    } catch (e) {
      log('pics-read', e);
      res([]);
    }
  });
}
/** Writes picture rows and deletes others, or clears them all, in one transaction: true once it is done. */
export async function picRowsWrite(put: readonly object[], del: readonly string[], clear = false): Promise<boolean> {
  const db = await picDb();
  if (!db) return false;
  return new Promise(res => {
    try {
      const tx = db.transaction('pics', 'readwrite');
      const st = tx.objectStore('pics');
      if (clear) st.clear();
      for (const r of put) st.put(r);
      for (const id of del) st.delete(id);
      tx.oncomplete = () => res(true);
      tx.onerror = () => {
        log('pics-write', tx.error);
        res(false);
      };
      tx.onabort = () => {
        log('pics-write', tx.error);
        res(false);
      };
    } catch (e) {
      log('pics-write', e);
      res(false);
    }
  });
}
