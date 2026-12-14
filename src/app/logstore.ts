/* The log kept on this phone. A database (IndexedDB) keeps it, one entry a document, the documents the account's are
   (chunks.ts: core, the workout in progress, sessions by half-month, body data by year), so a save writes the
   documents it changed and nothing else, and the log has no size limit short of the phone's own room. Kept as one text
   in localStorage, the log was written whole at every save and stopped saving at about 2.5 million characters.

   localStorage keeps a write-ahead copy (WAL_KEY): the documents written recently, each with the number of the write
   that wrote it, rewritten at every save before the database is written. A save is on the phone the moment it is made
   (WebKit drops a database write still running when it suspends a page in the background), and another tab hears it at
   once, with the documents it needs to join the save against the log as it last knew it (sync.ts mergeIn). A document
   there is at least as new as the database's copy, so the log on the phone is the database's documents with the
   write-ahead copy's on top; the database takes a document only from a newer write than the one it holds, so writes
   landing out of order never put an older copy back. Entries the database has taken are dropped from the copy once it
   passes WAL_CAP, so it stays small.

   Without a database (a browser that refuses one) the log stays one text in localStorage as before (storage.ts load,
   save.ts writeLocal), and `kept.db` is null. The first start of this build moves that text into the database, reads
   it back and compares, and leaves the text where it was, so a tab or phone still on an older build reads the log; a
   save an older build writes there later is joined in against the text as it was moved (sync.ts takeOlder). */

import { STORAGE_ID } from './config';
import { CORE_LATER, chunksOf, draftDoc } from './chunks';
import { storedJson } from './merge';
import { normalize } from './normalize';
import { arr, parseJson, rec } from './records';
import type { Rec } from './records';
import { ENV, KEY, NOTES_BEFORE, UNDO_DAYS, device, droppedSaid, load, log, notesBack } from './storage';
import { DAY_MS, uid } from './util';
import { fx } from './store';
import type { State } from './store';

declare global {
  interface Window {
    /** Set by the suites alone (tests/h.js): every change named as touching only some documents is checked against all of them (logstore.ts CHECK). */
    IRONLOG_CHECK?: boolean | undefined;
  }
}

/** The database the log is kept in; the preview's apart from the live app's, as every key is (storage.ts KEY). */
export const LOG_DB = ENV === 'preview' ? `${STORAGE_ID}-preview-log` : `${STORAGE_ID}-log`;
/** The write-ahead copy of the documents written recently (above), in localStorage. */
export const WAL_KEY = KEY + '.wal';
/** The mark that this phone's log is in its database (set once it is read from there), so a start whose database will not open knows its log is there and not in localStorage. */
const IN_DB_KEY = KEY + '.inDb';
/* The write-ahead copy is rewritten whole at every save, so it is kept to recent documents: past this many characters,
   the entries the database has taken are dropped. A workout's saves rewrite the workout's document and a session's;
   a few dozen documents fit. */
const WAL_CAP = 262_144;
/** The document holding the fields of the log no other document holds (a newer build's), kept on this phone only. */
const MORE = 'more';
/** The fields of the log the documents of chunks.ts hold; any other goes in MORE. */
const TOP = new Set<string>([
  'version',
  'settings',
  'exercises',
  'routines',
  'activeRoutineId',
  'sessions',
  'bodyweights',
  'measurements',
  'draft',
  'deloadWeek',
  'injuries',
  'cardio',
  'trash',
  ...CORE_LATER
]);
/* A write the database refused (a full phone, a transaction WebKit dropped) is tried again after this long; its
   documents stay in the write-ahead copy meanwhile, so nothing waits on it. */
const RETRY_MS = 2000;

/* A write is named by its number and the tab that made it: two tabs that write at the same moment, each before hearing
   the other, give their writes the same number, and the tab keeps the two apart. The names order every write, the same
   in every tab, so the database keeps the same copy whichever write lands first. */
/** A write's name: its number and the tab that made it. */
interface Mark {
  n: number;
  b: string;
}
/** One document in the write-ahead copy or the database: its stored text (null once it holds nothing) and the write that wrote it. */
interface Entry extends Mark {
  t: string | null;
}
/** The write-ahead copy as stored: the newest write, the number up to which entries were dropped (a tab that knows a later write can catch up from it alone), and the documents. */
interface Wal extends Mark {
  from: number;
  d: Record<string, Entry>;
}
/** Whether write `x` comes after write `y` (none comes before every write). */
const after = (x: Mark, y: Mark | undefined): boolean => !y || x.n > y.n || (x.n === y.n && x.b > y.b);
/** This tab's name in the writes it makes. */
const TAB = uid();

/** The log as stored on this phone, as this tab knows it. */
export const kept: {
  /** The database, or null when the log stays in localStorage (above). */
  db: IDBDatabase | null;
  /** Each document's stored text, the database's with the write-ahead copy's on top, as of write `n`. */
  docs: Map<string, string>;
  /** The newest write this tab made or took in. */
  n: number;
  /** The tab that made it. */
  b: string;
  /** The text the log had in localStorage when it was moved ('' when there was none or it was let go): the save both share with an older build, which still reads and writes it there. */
  moved: string;
} = { db: null, docs: new Map<string, string>(), n: 0, b: '', moved: '' };

/** The write-ahead copy as this tab last wrote or read it, and its text, so a save reads it again only when another tab changed it. */
let walSeen: string | null = null;
let walNow: Wal = { n: 0, b: '', from: 0, d: {} };
/** Each document's newest write the database is known to hold (read at start, then each write it took). */
const inDb = new Map<string, Mark>();
/** Whether the database holds write `m` of document `id`, or a later one. */
const held = (id: string, m: Mark): boolean => !after(m, inDb.get(id));
/** A write of this tab's the database has not yet been seen to hold, and the document's stored text before this tab's first such write (undefined when it had none): what the document is joined against should the write be lost (lose). */
interface Own extends Mark {
  was: string | undefined;
}
/** This tab's writes of each document the database has not yet been seen to hold: one another tab's write took out of the write-ahead copy is written again (logElsewhere). */
const mine = new Map<string, Own>();
/* A write of this tab's that is lost (the database refused it, and another tab's write took it out of the write-ahead
   copy) leaves the document as stored before it. What this tab counts as stored of that document goes back to its text
   before the write, the save the other tabs shared, so the joining reads this tab's change as its own against it, the
   other tabs' changes as theirs, and the next save writes it again. With no copy of what was before, a change of a
   record both hold would read as a clash, which keeps the other tab's copy where its times are unknown, losing the
   change. Taken as lost when it is not, the same base reads the later copy's changes as the other tab's: nothing lost. */
/** Counts write `m` of document `id` as lost (above). */
function lose(id: string, m: Own): void {
  if (m.was == null) kept.docs.delete(id);
  else kept.docs.set(id, m.was);
  mine.delete(id);
}
let writing = false,
  again = false;
let retryT: ReturnType<typeof setTimeout> | null = null;
/** A large write on its way to the database (bulkWrite): what each of its documents held before it, put back if the database refuses it. */
let bulk: Map<string, string | undefined> | null = null;
/** Whether a save came while a large write was on its way: made once it is in. */
let bulkAgain = false;
/** What runs once a large write ends (sync.ts): `again`, a save came meanwhile, to be made now; `ok`, the write is in and the sync's notes that waited can be written. */
const afterBulk: ((ok: boolean, again: boolean) => void)[] = [];
/** Sets what runs once a large write ends (above). */
export function onBulkDone(f: (ok: boolean, again: boolean) => void): void {
  afterBulk.push(f);
}
/** Whether a large write is on its way to the database: the sync's notes wait for it, as they wait for every save (save.ts logOnPhone). */
export const logBusy = (): boolean => bulk != null;
/** What waits for a large write to end (logWritten). */
let waiting: ((ok: boolean) => void)[] = [];
/** Whether the log is on the phone, once any large write on its way has ended: a step that must not run ahead of the save waits for it (sync.ts, an account's log taken in). */
export function logWritten(): Promise<boolean> {
  if (!bulk) return Promise.resolve(device.ok);
  return new Promise(res => waiting.push(res));
}

/** Each document of a log as stored on this phone, by id: chunks.ts's, and MORE with any field of the log no other document holds. */
function docsOf(st: State): Record<string, string> {
  const out: Record<string, string> = {};
  const ch = chunksOf(st);
  for (const id in ch) out[id] = storedJson(ch[id]);
  const more: Rec = {};
  for (const k in st) if (!TOP.has(k) && st[k] !== undefined) more[k] = st[k];
  if (Object.keys(more).length) out[MORE] = storedJson(more);
  return out;
}

/** The documents of a log as stored, by id: every one, or those among `only` (docsIn). */
export const docsNow = (st: State, only?: ReadonlySet<string> | null): Record<string, string> =>
  only ? docsIn(st, only) : docsOf(st);
/** Documents `only` of a log as stored, by id: the workout's made directly, the others split from the log as the account's
    are (chunksOf, which makes no text) and only those made into text. */
function docsIn(st: State, only: ReadonlySet<string>): Record<string, string> {
  if (only.size === 1 && only.has('draft')) return { draft: storedJson(draftDoc(st)) };
  const ch = chunksOf(st);
  const out: Record<string, string> = {};
  for (const id of only) {
    const c = ch[id];
    if (c) out[id] = storedJson(c);
  }
  return out;
}
/* The suites run with every change named as touching only some documents checked against all of them (tests/h.js sets
   IRONLOG_CHECK): the log's documents just before the change (checkFrom) against those after it, a document it did not
   name that changed said as a page error, which fails the suite. A lifter's phone never pays for the check. */
const CHECK = typeof window !== 'undefined' && window.IRONLOG_CHECK === true;
/** In the suites (CHECK), the log's documents before a change that names the documents it touches; else null. */
export const checkFrom = (st: State): Record<string, string> | null => (CHECK ? docsOf(st) : null);
/** Says as a page error each document outside `only` that the change from `from` (checkFrom) changed (above). */
export function checkTouched(from: Record<string, string> | null, st: State, only: ReadonlySet<string>): void {
  if (!from) return;
  const all = docsOf(st);
  const missed = [...new Set([...Object.keys(all), ...Object.keys(from)])].filter(
    id => !only.has(id) && all[id] !== from[id]
  );
  if (missed.length)
    queueMicrotask(() => {
      throw new Error(`a change named as touching ${[...only].join(', ')} changed ${missed.join(', ')}`);
    });
}
/** The documents joined back into one log, as stored (normalize reads it); null when there is no core, so no log. Throws on a document that cannot be read. */
function logOf(docs: ReadonlyMap<string, string>): Rec | null {
  const coreText = docs.get('core');
  const core = coreText == null ? null : rec(parseJson(coreText));
  if (!core) return null;
  const sessions: unknown[] = [],
    cardio: unknown[] = [],
    bodyweights: unknown[] = [],
    measurements: unknown[] = [];
  // In the order of their ids, which is the order of their dates.
  for (const id of [...docs.keys()].sort()) {
    if (!id.startsWith('s-') && !id.startsWith('b-')) continue;
    const text = docs.get(id);
    const d = text == null ? null : rec(parseJson(text));
    if (!d) throw new Error(`a stored document is not one: ${id}`);
    sessions.push(...(arr(d.sessions) || []));
    cardio.push(...(arr(d.cardio) || []));
    bodyweights.push(...(arr(d.bodyweights) || []));
    measurements.push(...(arr(d.measurements) || []));
  }
  const draftText = docs.get('draft');
  const draft = draftText == null ? null : rec(parseJson(draftText));
  const moreText = docs.get(MORE);
  const more = moreText == null ? null : rec(parseJson(moreText));
  // The fields in the order normalize writes them; core's empty body lists (chunks.ts) are its own, not the log's.
  const out: Rec = {};
  for (const k of ['version', 'settings', 'exercises', 'routines', 'activeRoutineId']) if (k in core) out[k] = core[k];
  out.sessions = sessions;
  out.bodyweights = bodyweights;
  out.measurements = measurements;
  out.draft = draft ? (draft.draft ?? null) : null;
  for (const k of ['deloadWeek', 'injuries']) if (k in core) out[k] = core[k];
  out.cardio = cardio;
  for (const k of ['trash', ...CORE_LATER]) if (k in core) out[k] = core[k];
  return more ? { ...out, ...more } : out;
}

/** The write-ahead copy read from its text, or null when it is none. */
function walOf(text: string | null): Wal | null {
  if (text == null) return null;
  const W = rec(parseJson(text));
  const d = W && rec(W.d);
  if (!W || !d || typeof W.n !== 'number' || typeof W.from !== 'number') return null;
  const out: Record<string, Entry> = {};
  for (const id in d) {
    const e = entryOf(d[id]);
    if (e) out[id] = e;
  }
  return { n: W.n, b: typeof W.b === 'string' ? W.b : '', from: W.from, d: out };
}
/** The write-ahead copy as stored now: the one this tab knows unless another tab changed it. */
function walRead(): Wal {
  const text = localStorage.getItem(WAL_KEY);
  if (text === walSeen) return walNow;
  try {
    const w = walOf(text);
    if (w) return w;
  } catch (e) {
    // A copy that cannot be read holds nothing this tab can use: its own documents are written over it.
    log('storage', e);
  }
  const n = Math.max(kept.n, walNow.n);
  return { n, b: '', from: n, d: {} };
}
/** Writes the write-ahead copy (its text, when made already); throws as setItem does. */
function walWrite(w: Wal, text = JSON.stringify(w)): void {
  localStorage.setItem(WAL_KEY, text);
  walSeen = text;
  walNow = w;
}

/* ---------- start ---------- */

/** The log as the start reads it: the log stored (null on a new phone) and a save an older build wrote after the move, to be joined in once the sync has started. */
interface Opened {
  log: Rec | null;
  older: { base: string; text: string } | null;
}

/* The start draws once the log is read. An open the browser has not answered past this long (WebKit has left one
   pending on a page's first load, bug 226547; a phone under load can be slow) is said on the page, and the start goes
   on waiting: read as not opened, a slow open that then worked would leave a visit apart from the log, and reading it
   so cost what was not yet sent (the recheck of the review's fixes, its first finding). An open takes milliseconds. */
const OPEN_WAIT_MS = 4000;
/** What the page shows while the open has not answered past OPEN_WAIT_MS (main.ts). */
let slowSaid: () => void = () => {};
/** Sets what the page shows while the log's database is slow to open (above). */
export function onSlowOpen(f: () => void): void {
  slowSaid = f;
}
/** Opens the database: null where the browser refuses one (above). */
function openDb(): Promise<IDBDatabase | null> {
  return new Promise(res => {
    let done = false;
    const end = (db: IDBDatabase | null): void => {
      if (done) return;
      done = true;
      clearTimeout(t);
      res(db);
    };
    const t = setTimeout(() => {
      log('storage', new Error('the database did not answer'));
      slowSaid();
    }, OPEN_WAIT_MS);
    try {
      const r = indexedDB.open(LOG_DB, 1);
      r.onupgradeneeded = () => {
        r.result.createObjectStore('docs');
        r.result.createObjectStore('meta');
      };
      r.onsuccess = () => end(r.result);
      r.onerror = () => {
        log('storage', r.error || new Error('the database did not open'));
        end(null);
      };
      r.onblocked = () => {
        log('storage', new Error('the database is held by an older page'));
        end(null);
      };
    } catch (e) {
      // No IndexedDB here: the log stays in localStorage, as before.
      log('storage', e);
      end(null);
    }
  });
}
/** A store's every entry, by key. */
function readAll(tx: IDBTransaction, store: string): Promise<Map<string, unknown>> {
  return new Promise((res, rej) => {
    const out = new Map<string, unknown>();
    const q = tx.objectStore(store).openCursor();
    // The cursor read through a type whose value is unknown until checked (the browser types it any).
    const step = (c: { key: IDBValidKey; value: unknown; continue(): void } | null): void => {
      if (!c) return res(out);
      if (typeof c.key === 'string') out.set(c.key, c.value);
      c.continue();
    };
    q.onsuccess = () => step(q.result);
    q.onerror = () => rej(q.error || new Error('the database could not be read'));
  });
}
/** A transaction's end: true once it is on the phone, false when the browser dropped it (said in the error log). */
function ended(tx: IDBTransaction): Promise<boolean> {
  return new Promise(res => {
    tx.oncomplete = () => res(true);
    tx.onabort = () => {
      log('storage', tx.error || new Error('the database did not keep a write'));
      res(false);
    };
  });
}
/** A stored document's entry, or null when it is none. */
function entryOf(v: unknown): Entry | null {
  const e = rec(v);
  if (!e || typeof e.n !== 'number' || !(typeof e.t === 'string' || e.t === null)) return null;
  return { t: e.t, n: e.n, b: typeof e.b === 'string' ? e.b : '' };
}

/* The log's documents as the database holds them, each read; one that cannot be read is kept aside in the database's
   notes (`unread:` and its id), out of the log, as a save that could not be read was kept aside before (storage.ts
   load), so the next save neither stops nor writes over it. */
async function readDocs(db: IDBDatabase): Promise<{ docs: Map<string, Entry>; meta: Map<string, unknown> }> {
  const tx = db.transaction(['docs', 'meta']);
  const [raw, meta] = await Promise.all([readAll(tx, 'docs'), readAll(tx, 'meta')]);
  const docs = new Map<string, Entry>();
  const bad: [string, unknown][] = [];
  for (const [id, v] of raw) {
    const e = entryOf(v);
    try {
      if (e && e.t != null) parseJson(e.t);
      if (e) docs.set(id, e);
      else bad.push([id, v]);
    } catch (x) {
      log('load', x);
      bad.push([id, v]);
    }
  }
  if (bad.length) {
    const w = db.transaction(['docs', 'meta'], 'readwrite');
    for (const [id, v] of bad) {
      w.objectStore('meta').put(v, 'unread:' + id);
      w.objectStore('docs').delete(id);
    }
    await ended(w);
  }
  return { docs, meta };
}
/* The log moved from localStorage into the database, read back and compared: false when it could not be, and the log
   then stays in localStorage for this visit. Read through normalize, as the start reads a save, so a record this build
   cannot read is gone from the database as it was from the next save before; the text stays where it was. */
async function moveIn(db: IDBDatabase, text: string | null): Promise<boolean> {
  const docs = text == null ? {} : docsOf(normalize(parseJson(text)));
  // The records reading it left out are said once, as the start says them for a save it reads (storage.ts).
  if (text != null) droppedSaid(normalize.dropped);
  const tx = db.transaction(['docs', 'meta'], 'readwrite');
  for (const id in docs) tx.objectStore('docs').put({ t: docs[id], n: 0, b: '' }, id);
  tx.objectStore('meta').put(text ?? '', 'moved');
  tx.objectStore('meta').put(Date.now(), 'movedAt');
  if (!(await ended(tx))) return false;
  const back = await readDocs(db);
  const same = back.docs.size === Object.keys(docs).length && [...back.docs].every(([id, e]) => e.t === docs[id]);
  if (!same) log('storage', new Error('the log moved into the database did not read back the same'));
  return same;
}

/** Whether a saved text reads as JSON. */
function readable(text: string): boolean {
  try {
    parseJson(text);
    return true;
  } catch (e) {
    // Expected for a save cut short; the caller hands it to the reader that keeps it aside.
    return false;
  }
}
/* Whether this phone's log is in its database, read from localStorage alone: the mark set once it is read from there,
   or a write-ahead copy (written by every save to it). */
const inDbHere = (): boolean => localStorage.getItem(IN_DB_KEY) != null || localStorage.getItem(WAL_KEY) != null;
/* The database refused or not read where the log is in it: what localStorage holds is an older copy, and a visit that
   saved what it showed, or synced it, had a later start join it with the log in the database over changes not yet
   sent. That visit runs no further (main.ts, page.ts lostShow), and the next start reads the log. Where the log never
   moved in, the log in localStorage is the log, as on a phone with no database. */
/** Notes, where the database could not be used, whether the log is in it (above): null, the log read from localStorage. */
function notOpened(): null {
  try {
    device.away = inDbHere();
  } catch (e) {
    // localStorage refused too: nothing is read or written this visit (storage.ts load says Not saving).
    log('storage', e);
  }
  return null;
}
/** Opens the log at start: the database read, the log moved into it on this build's first start, the write-ahead copy laid on top; null where there is no database or it could not be used (the log is then read from localStorage, storage.ts load; notOpened). */
export async function openLog(): Promise<Opened | null> {
  const db = typeof indexedDB === 'undefined' ? null : await openDb();
  if (!db) return notOpened();
  try {
    let { docs, meta } = await readDocs(db);
    let text: string | null = null;
    try {
      text = localStorage.getItem(KEY);
    } catch (e) {
      // localStorage blocked while the database is not: nothing to move, the log is the database's.
      log('storage', e);
    }
    if (!meta.has('moved')) {
      // A save that cannot be read stays where it is, read through storage.ts load, which keeps it aside and says so.
      if (text != null && !readable(text)) {
        db.close();
        return null;
      }
      // The log in a database (the mark, or a write-ahead copy) with no log moved in: that database is gone (storage.ts notesBack).
      if (inDbHere()) {
        log('storage', new Error("the log's database was gone: moved in again from its older copy"));
        notesBack();
      }
      if (!(await moveIn(db, text))) {
        db.close();
        return null;
      }
      ({ docs, meta } = await readDocs(db));
    }
    const movedV = meta.get('moved'),
      at = meta.get('movedAt');
    kept.moved = typeof movedV === 'string' ? movedV : '';
    kept.db = db;
    try {
      if (localStorage.getItem(IN_DB_KEY) == null) localStorage.setItem(IN_DB_KEY, '1');
    } catch (e) {
      // localStorage refused: the write-ahead copy written by the next save says the same.
      log('storage', e);
    }
    /* The old save is kept for a tab or phone on an older build while one can still be open: as long as Undo keeps a
       step. After that it is a second copy of the log no build here reads, even after the log is erased, so it goes;
       one an older build changed since is joined in first (below), and goes at a later start. */
    if (
      typeof at === 'number' &&
      Date.now() - at > UNDO_DAYS * DAY_MS &&
      text != null &&
      text === kept.moved &&
      dropOld()
    )
      text = null;
    let w: Wal | null = null;
    const wt = localStorage.getItem(WAL_KEY);
    try {
      w = walOf(wt);
    } catch (e) {
      // A write-ahead copy that cannot be read: the database's documents stand, and the reason is kept.
      log('load', e);
    }
    const out = new Map<string, string>();
    for (const [id, e] of docs) {
      inDb.set(id, e);
      if (e.t != null) out.set(id, e.t);
    }
    if (w) {
      for (const id in w.d) {
        const e = w.d[id];
        if (!e || after(inDb.get(id) || e, e)) continue;
        if (e.t == null) out.delete(id);
        else out.set(id, e.t);
      }
      walSeen = wt;
      walNow = w;
    }
    kept.docs = out;
    kept.n = w ? w.n : 0;
    kept.b = w ? w.b : '';
    /* The write's number goes on from the newest the database holds too: with the write-ahead copy gone or unreadable
       (localStorage cleared, the database kept), writes numbered from the copy alone would be older than what the
       database holds, and the next start would keep the database's older documents over them. */
    for (const m of inDb.values())
      if (after(m, { n: kept.n, b: kept.b })) {
        kept.n = m.n;
        kept.b = m.b;
      }
    // Writes the database had not yet taken (the page closed or suspended first) are written now.
    dbWrite();
    const older = text != null && text !== kept.moved ? { base: kept.moved, text } : null;
    return { log: logOf(out), older };
  } catch (e) {
    log('load', e);
    db.close();
    kept.db = null;
    return notOpened();
  }
}

/* ---------- writing ---------- */

/** Writes a log's documents that changed since the last save on this phone (every one, or among `only`, the documents the changes since touched): at once in the write-ahead copy, then in the database; false when the write went to the database alone and is not yet on the phone (bulkWrite). Throws as setItem does when the copy cannot be written. */
export function writeLog(
  st: State,
  only0?: ReadonlySet<string> | null,
  made0?: Readonly<Record<string, string>>
): boolean {
  // A log none of whose documents is written yet (a new install's first log is saved only once it changes) goes whole.
  const only = kept.docs.has('core') ? only0 : null;
  const made = only0 && !only ? undefined : made0;
  // `made`: the same documents, made already from this log (an Undo step found what its change changed with them).
  const next = made || docsNow(st, only);
  const changed: Record<string, string | null> = {};
  for (const id in next) if (kept.docs.get(id) !== next[id]) changed[id] = next[id] ?? null;
  for (const id of kept.docs.keys()) if (!(id in next) && (!only || only.has(id))) changed[id] = null;
  const ids = Object.keys(changed);
  if (!ids.length) return !bulk;
  if (bulk) {
    // Made once the large write before it is in the database (bulkWrite), on the log as it is then.
    bulkAgain = true;
    return false;
  }
  const w = walRead();
  const n = Math.max(w.n, kept.n) + 1;
  const d = { ...w.d };
  for (const id of ids) d[id] = { t: changed[id] ?? null, n, b: TAB };
  const nw: Wal = { n, b: TAB, from: w.from, d };
  const text = JSON.stringify(nw);
  try {
    walWrite(nw, text);
  } catch (e) {
    /* localStorage refused the write: it is full (about 2.5 million characters a site), or the write is larger than
       it keeps (a backup restored or a whole log taken in, once the log outgrows it). The log's old text, kept there
       for an older build, is let go to make room: an older build then reads no log and starts empty, and what it
       saves is joined in against nothing, so nothing of this log is read as deleted (sync.ts takeOlder). A large write
       still refused goes to the database alone (bulkWrite); a small one refused means the phone has no room, and the
       save fails (Not saving), as a full phone's always has. */
    let room = false;
    if (dropOld())
      try {
        walWrite(nw, text);
        room = true;
      } catch (e2) {
        // Still no room with the old text gone: the database alone, below.
        log('storage', e2);
      }
    if (!room) {
      if (text.length <= WAL_CAP) throw e;
      log('storage', e);
      bulkWrite(changed, n, w);
      return false;
    }
  }
  for (const id of ids) {
    const t = changed[id];
    const prior = mine.get(id);
    mine.set(id, { n, b: TAB, was: prior ? prior.was : kept.docs.get(id) });
    if (t == null) kept.docs.delete(id);
    else kept.docs.set(id, t);
  }
  kept.n = n;
  kept.b = TAB;
  dbWrite();
  return true;
}
/* A write localStorage cannot take goes to the database alone, in one transaction. Until it is in, the save is
   not on the phone: the sync's notes wait (logBusy), so they never say the account agrees with a log the phone does
   not hold; a save made meanwhile in this tab waits too, and is made on the log as it is once the write is in.
   The write is published in the write-ahead copy as its transaction begins, before the database can take it: the copy
   says write `n` was made, its documents in the database alone (its `from` is `n`), and keeps only the entries the
   database does not yet hold, so it takes less room than the copy before it. Another tab then numbers its writes after
   this one, never at its number, and reads this one's documents from the database, whose read waits for a write
   begun before it. Published only at its end, a write another tab made meanwhile had the same number, and one of the
   two was lost. With no room even for that copy, the save fails (Not saving), as a full phone's always has. A write
   the database refuses leaves the log as stored before it: its documents are put back as this tab knows them, the save
   says Not saving, and the next save makes it again. */
function bulkWrite(changed: Record<string, string | null>, n: number, w: Wal): void {
  const db = kept.db;
  if (!db) throw new Error('no database for a write too large for localStorage');
  const prev = new Map<string, string | undefined>();
  for (const id in changed) {
    prev.set(id, kept.docs.get(id));
    const t = changed[id];
    if (t == null) kept.docs.delete(id);
    else kept.docs.set(id, t);
  }
  bulk = prev;
  let tx: IDBTransaction;
  try {
    tx = db.transaction('docs', 'readwrite');
  } catch (e) {
    bulkDone(false);
    throw e;
  }
  const docs = tx.objectStore('docs');
  const m: Mark = { n, b: TAB };
  for (const id in changed) putOver(docs, id, { t: changed[id] ?? null, ...m });
  void ended(tx).then(ok => {
    if (ok) for (const id in changed) if (!held(id, m)) inDb.set(id, m);
    bulkDone(ok);
  });
  // Every entry the database does not yet hold stays: should this write fail, they are the saves before it.
  const d: Record<string, Entry> = {};
  for (const id in w.d) {
    const e = w.d[id];
    if (e && !held(id, e)) d[id] = e;
  }
  try {
    walWrite({ n, b: TAB, from: n, d });
  } catch (e) {
    // No room even for the smaller copy: the write is not made (its transaction ends refused, putting its documents back), and the save fails.
    tx.abort();
    throw e;
  }
  kept.n = n;
  kept.b = TAB;
}
/** A large write's end (bulkWrite): published again once it is in (publishAgain), its documents put back when the database did not take it. */
function bulkDone(ok: boolean): void {
  const prev = bulk;
  bulk = null;
  if (ok) {
    device.ok = true;
    publishAgain();
  } else {
    if (prev)
      for (const [id, t] of prev) {
        if (t == null) kept.docs.delete(id);
        else kept.docs.set(id, t);
      }
    device.ok = false;
  }
  fx.setSaveState();
  const again = bulkAgain;
  bulkAgain = false;
  const ws = waiting;
  waiting = [];
  for (const f of ws) f(ok);
  for (const f of afterBulk) f(ok, again);
}
/* A read of the database another tab began before a large write's transaction did not wait for it, yet took the copy
   published as that write began as read, so it lacked the write for good. Once the write is in, the copy says so again,
   one number on: every tab whose newest write is older reads the database again, which holds it now. It is written as
   this tab's own read only where the copy is the one this tab last read or wrote; else this tab reads it too. */
/** Publishes a large write again once the database holds it (above). */
function publishAgain(): void {
  try {
    const heard = localStorage.getItem(WAL_KEY) === walSeen;
    const w = walRead();
    const top = Math.max(w.n, kept.n) + 1;
    const nw: Wal = { n: top, b: TAB, from: top, d: w.d };
    if (!heard) localStorage.setItem(WAL_KEY, JSON.stringify(nw));
    else {
      walWrite(nw);
      kept.n = top;
      kept.b = TAB;
    }
  } catch (e) {
    // The other tabs then hear of the write at the next save here; the write itself is in the database.
    log('storage', e);
  }
}
/** Lets go of the log's old text in localStorage to make room (writeLog): true when there was one. */
function dropOld(): boolean {
  try {
    if (localStorage.getItem(KEY) == null) return false;
    localStorage.removeItem(KEY);
    // The notes kept beside it go with it: notes describing a log no longer there would read as that log deleted.
    for (const k of Object.values(NOTES_BEFORE)) localStorage.removeItem(k);
  } catch (e) {
    log('storage', e);
    return false;
  }
  movedIs('');
  return true;
}
/** Notes the text an older build shares with this one in localStorage (kept.moved), in the database too. */
export function movedIs(text: string): void {
  kept.moved = text;
  const db = kept.db;
  if (!db) return;
  try {
    const tx = db.transaction('meta', 'readwrite');
    tx.objectStore('meta').put(text, 'moved');
    void ended(tx);
  } catch (e) {
    log('storage', e);
  }
}

/* The database is written one transaction at a time, with every document of the write-ahead copy it does not yet hold,
   this tab's or another's: each document only over an older write of it, so writes that land out of order never put
   an older copy back. Once it has them, the copy past its size drops them. */
function dbWrite(): void {
  const db = kept.db;
  if (!db) return;
  if (writing) {
    again = true;
    return;
  }
  const w = walRead();
  const todo = Object.entries(w.d).filter(([id, e]) => !held(id, e));
  if (!todo.length) return;
  writing = true;
  let tx: IDBTransaction;
  try {
    tx = db.transaction('docs', 'readwrite');
  } catch (e) {
    // The database closed under the page (the browser let it go): the write is tried again on the next save.
    writing = false;
    log('storage', e);
    return;
  }
  const docs = tx.objectStore('docs');
  for (const [id, e] of todo) putOver(docs, id, e);
  void ended(tx).then(ok => {
    writing = false;
    if (ok) {
      for (const [id, e] of todo) {
        if (!held(id, e)) inDb.set(id, { n: e.n, b: e.b });
        const my = mine.get(id);
        if (my && held(id, my)) mine.delete(id);
      }
      tidyWal();
    } else if (retryT == null)
      retryT = setTimeout(() => {
        retryT = null;
        dbWrite();
      }, RETRY_MS);
    if (again) {
      again = false;
      dbWrite();
    }
  });
}
/** Puts entry `e` as document `id` in the database's store, unless the store holds a later write of it. */
function putOver(docs: IDBObjectStore, id: string, e: Entry): void {
  // Read through a cursor, whose value is read through a type that holds it unknown (the browser types it any).
  const g = docs.openCursor(id);
  const put = (c: { value: unknown } | null): void => {
    const had = c ? entryOf(c.value) : null;
    if (!had || after(e, had)) docs.put(e, id);
  };
  g.onsuccess = () => put(g.result);
}
/* The copy is tidied only as this tab last read or wrote it. One holding another tab's write this tab has not yet
   taken in, written back from here, would read as taken in here (logElsewhere), so this tab's next save would go over
   that write instead of joining it. It is tidied at the end of a later write, by a tab that has taken it in. */
/** Drops from the write-ahead copy, once it is past WAL_CAP, the documents the database holds as new as they are there. */
function tidyWal(): void {
  const text = localStorage.getItem(WAL_KEY);
  if (text == null || text.length <= WAL_CAP || text !== walSeen) return;
  const w = walNow;
  const d: Record<string, Entry> = {};
  let from = w.from;
  for (const id in w.d) {
    const e = w.d[id];
    if (!e) continue;
    if (held(id, e)) from = Math.max(from, e.n);
    else d[id] = e;
  }
  try {
    walWrite({ n: w.n, b: w.b, from, d });
  } catch (e) {
    // A smaller copy refused too: the larger one stands, and every document in it is in the database as well.
    log('storage', e);
  }
}

/* ---------- another tab ---------- */

/** Another tab's save as this tab reads it: the log it holds as stored, and how this tab then takes it as the last save both share. */
export interface OtherSave {
  raw: unknown;
  take: () => void;
}
/** Another tab's save not yet heard here: the log as stored, read from the write-ahead copy on this tab's documents; 'behind' when the copy no longer holds every write since this tab's last (its documents must be read from the database); null when none. */
export function logElsewhere(): OtherSave | 'behind' | null {
  if (!kept.db) return null;
  let text: string | null;
  try {
    text = localStorage.getItem(WAL_KEY);
  } catch (e) {
    // Storage unreadable now: nothing heard; the save below says whether it can write.
    log('tabs', e);
    return null;
  }
  if (text === walSeen) return null;
  let w: Wal | null = null;
  try {
    w = walOf(text);
  } catch (e) {
    log('tabs', e);
  }
  // A copy that is no copy (another tab wrote something else there): nothing to join; this tab's save writes its own.
  if (!w) return null;
  if (w.n === kept.n && w.b === kept.b) {
    // Only entries dropped (tidyWal): no write since this tab's last.
    walSeen = text;
    walNow = w;
    return null;
  }
  lostWrites(w);
  /* Behind: the copy dropped writes this tab has not read (its `from` past this tab's newest, or moved up to it since
     this tab last read the copy, by another tab's write at the same number), or one of this tab's own the database
     alone can say was taken (lostWrites). */
  if (
    kept.n < w.from ||
    (kept.n === w.from && w.from > walNow.from) ||
    [...mine].some(([id, m]) => !w.d[id] && m.n <= w.from)
  )
    return 'behind';
  const docs = overlaid(kept.docs, w);
  const wn = w,
    wt = text;
  return {
    raw: logOf(docs),
    take: () => {
      kept.docs = docs;
      kept.n = wn.n;
      kept.b = wn.b;
      walSeen = wt;
      walNow = wn;
    }
  };
}
/* Two tabs that wrote at the same moment, each before hearing the other, each wrote the write-ahead copy over the
   other's: the later one holds its own documents, not the other's. A document of this tab's write the copy no longer
   holds, and the database was not seen to take, is then not stored: it is counted as lost (lose), so the joining reads
   it as this tab's own and its next save writes it again. One the copy dropped at or below its
   `from` may also be one another tab saw the database take (tidyWal): the copy cannot tell which, so it is left as it
   is and the tab reads the database (logElsewhere's 'behind', logFromDb), which says. */
/** Counts as lost each document of this tab's writes the write-ahead copy `w` lost (above). */
function lostWrites(w: Wal): void {
  for (const [id, m] of mine) {
    const e = w.d[id];
    if (!e && m.n <= w.from) continue;
    if (held(id, m) || (e && (e.n > m.n || (e.n === m.n && e.b === m.b)))) continue;
    lose(id, m);
  }
}
/** Documents `docs` with the write-ahead copy's writes this tab has not had on top: every write after its newest, and one made at the same number by another tab. */
function overlaid(docs: ReadonlyMap<string, string>, w: Wal): Map<string, string> {
  const out = new Map(docs);
  for (const id in w.d) {
    const e = w.d[id];
    if (!e || e.n < kept.n || (e.n === kept.n && e.b === kept.b)) continue;
    if (e.t == null) out.delete(id);
    else out.set(id, e.t);
  }
  return out;
}
/** The log as stored now, read from the database and the write-ahead copy, for a tab whose copy no longer holds every write since its last (logElsewhere's 'behind'). */
export async function logFromDb(): Promise<OtherSave | null> {
  const db = kept.db;
  if (!db) return null;
  try {
    const before = localStorage.getItem(WAL_KEY);
    const { docs } = await readDocs(db);
    const wt = localStorage.getItem(WAL_KEY);
    const w = walOf(wt) || { n: kept.n, b: kept.b, from: kept.n, d: {} };
    /* The copy changed while the database was read: a write it published meanwhile may be one whose documents are in
       the database alone (a large write, bulkWrite), which a read begun before it does not see. The read is taken as of
       the copy before it, so that write still reads as not heard here and the database is read again; taken as of the
       newer copy, this tab's next save went over the large write's documents. */
    let wBefore: Wal | null = null;
    if (wt !== before)
      try {
        wBefore = walOf(before);
      } catch (e) {
        // A copy before it that cannot be read: the read is taken as of the copy now, as before this rule.
        log('tabs', e);
      }
    const asOf = wBefore ? { w: wBefore, wt: before } : { w, wt };
    const out = new Map<string, string>();
    for (const [id, e] of docs) {
      if (!held(id, e)) inDb.set(id, { n: e.n, b: e.b });
      if (e.t != null) out.set(id, e.t);
    }
    for (const id in w.d) {
      const e = w.d[id];
      const had = docs.get(id);
      if (!e || (had && after(had, e))) continue;
      if (e.t == null) out.delete(id);
      else out.set(id, e.t);
    }
    /* A write of this tab's that neither the database nor the copy holds as it was written is counted as lost (lose):
       one a later write of its document holds too is joined against the same base without loss, so the later write is
       no proof the database took this one (a write at the same number by another tab may have taken its place). */
    const has = (x: Mark | undefined, m: Mark): boolean => !!x && x.n === m.n && x.b === m.b;
    for (const [id, m] of mine) if (!has(docs.get(id), m) && !has(w.d[id], m)) lose(id, m);
    return {
      raw: logOf(out),
      take: () => {
        // What is stored, read whole: a document of this tab's own it lacks is written again by the next save.
        kept.docs = out;
        kept.n = asOf.w.n;
        kept.b = asOf.w.b;
        walSeen = asOf.wt;
        walNow = asOf.w;
        for (const [id, m] of mine) if (held(id, m)) mine.delete(id);
      }
    };
  } catch (e) {
    log('tabs', e);
    return null;
  }
}
/** The log this tab last saved or took in, as stored: what another tab's save is joined against. */
export const storedBase = (): Rec | null => logOf(kept.docs);

/** The log as stored now, read without waiting and taken as this tab's last save: this tab's documents with any newer ones in the write-ahead copy (another tab's), for a tab that must act on what is stored (sync.ts readStored); without a database, storage.ts load. */
export function loadNow(): State {
  if (!kept.db) return load();
  const o = logElsewhere();
  try {
    if (o && o !== 'behind') {
      o.take();
      return normalize(o.raw);
    }
    // Writes since this tab's last that the copy no longer holds are joined in by the next save (save.ts onOtherSave).
    return normalize(logOf(kept.docs));
  } catch (e) {
    log('load', e);
    return normalize(null);
  }
}

/* The preview keeps a log of its own and copies the live app's in when asked (importflow.ts liveLogFetch), read only:
   the live app's database with its write-ahead copy on top, as the live app's start reads it, else, from a live app
   on a build before this one, its one text. The live database is opened only when it is there (opening one that is not
   would make it), so the preview writes nothing of the live app's. */
/** The live app's log as stored on this phone, read only, for the preview's copy of it; null when there is none. */
export async function liveStored(): Promise<unknown> {
  const key = `${STORAGE_ID}.v1`;
  const docs = await liveDocs(`${STORAGE_ID}-log`);
  const raw = localStorage.getItem(key);
  let w: Wal | null = null;
  try {
    w = walOf(localStorage.getItem(key + '.wal'));
  } catch (e) {
    // The live app's write-ahead copy cannot be read: its database's documents, or its old save, stand.
    log('preview-copy', e);
  }
  if (!(docs && docs.size) && !w) return raw == null ? null : parseJson(raw);
  /* Read as the live app's own start reads it (openLog): its database's documents, or where the database holds none
     (its writes still on their way when the app was closed, or the database gone) its old save's, with the
     write-ahead copy on top. */
  const out = new Map<string, string>();
  if (docs && docs.size) {
    for (const [id, e] of docs) if (e.t != null) out.set(id, e.t);
  } else if (raw != null) {
    const old = docsOf(normalize(parseJson(raw)));
    for (const id in old) {
      const t = old[id];
      if (t != null) out.set(id, t);
    }
  }
  if (w)
    for (const id in w.d) {
      const e = w.d[id];
      const had = docs ? docs.get(id) : undefined;
      if (!e || (had && after(had, e))) continue;
      if (e.t == null) out.delete(id);
      else out.set(id, e.t);
    }
  return out.size ? logOf(out) : null;
}
/** The documents of the live app's database, read only, or null when this phone has none (or cannot say). */
async function liveDocs(name: string): Promise<Map<string, Entry> | null> {
  if (typeof indexedDB === 'undefined' || typeof indexedDB.databases !== 'function') return null;
  const list = await indexedDB.databases();
  if (!list.some(d => d.name === name)) return null;
  const db = await new Promise<IDBDatabase | null>(res => {
    const r = indexedDB.open(name);
    r.onsuccess = () => res(r.result);
    r.onerror = () => res(null);
  });
  if (!db) return null;
  try {
    if (!db.objectStoreNames.contains('docs')) return null;
    const raw = await readAll(db.transaction('docs'), 'docs');
    const out = new Map<string, Entry>();
    for (const [id, v] of raw) {
      const e = entryOf(v);
      if (e) out.set(id, e);
    }
    return out;
  } finally {
    db.close();
  }
}

/** The text of the log as stored on this phone, what a reload reads, for the suites (tests/h.js stored); null when there is none. */
export function storedText(): string | null {
  if (!kept.db) return localStorage.getItem(KEY);
  const o = logElsewhere();
  const L = o && o !== 'behind' ? o.raw : logOf(kept.docs);
  return L ? JSON.stringify(L) : null;
}
/** Whether the log as stored on this phone is this log, document by document as saved, for the suites (a change saved, a change refused not). */
export function storedIs(st: State): boolean {
  if (!kept.db) return localStorage.getItem(KEY) === storedJson(st);
  const docs = overlaid(kept.docs, walRead());
  const want = docsOf(st);
  return docs.size === Object.keys(want).length && [...docs].every(([id, t]) => want[id] === t);
}
