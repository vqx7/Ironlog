/* What this phone knows of the account's rows: their notes, kept under a key of their own, the layout as last read,
   and whether the rows are off for this visit. The account's answers are taken into the notes here alone (takeIn,
   send), so every part of the rows reads a row one way. The notes can be made again from the account at any time,
   and are forgotten wherever the sync notes (syncnotes.ts) stop describing the log on this phone (rowsForget). */

import { NET_MS } from './config';
import { arr, parseJson, rec } from './records';
import type { Rec } from './records';
import { laidOutSince31 } from './layout';
import { md5 } from './md5';
import { cloud, state } from './store';
import type { CloudRows, RowIn } from './store';
import { NOTES_BEFORE, NOTES_NOW, log, prefDel, prefGet, prefSet } from './storage';
import { logOnPhone } from './save';
import { gateHolds, gateMove } from './gate';
import { withTimeout } from './providers';

/** The key the rows' notes are saved under (taken over once from where an older build kept them, storage.ts notesTakenOver). */
const ROWS_KEY = NOTES_NOW.rows;
/** The key the account's layout is kept under, so a build that must not sync knows it when the app is opened: the account's, read by every build. */
const LAYOUT_KEY = NOTES_BEFORE.rows + '.layout';
/** The key of the rows' sync's small key (rowsync.ts): whose log, the change number read, the writes with no answer,
    the workout as agreed. Forgotten with the notes, here, by name: a forget at start runs before the module that
    keeps it has told this one what else to forget. */
export const NOW_KEY = NOTES_NOW.now;
/** The rows' notes as stored. */
export const rowsStored = (): string | null => prefGet(ROWS_KEY);
/** The rows' small key as stored. */
export const nowStored = (): string | null => prefGet(NOW_KEY);
/** The level of sync a build has: 1 writes the rows beside the documents, which decide; 2 lets the rows decide once
    an account switches to them; 3 keeps breaks, eased areas and the plans weeks ended with as records of the log's own,
    which a build before it drops from the documents it writes; 4 keeps a week's plan by the first day of the lifter's
    week, any weekday, which a build before it drops; 5 keeps the sets of a lift planned as more than one kind, or
    all-out, which a build before it drops from a workout in progress and never asks for; 6 keeps a set's partials and
    its two sides' reps, which a build before it drops as it edits a workout, reading a set of partials alone as missed; 7
    keeps the day a goal was set, the goals reached before it and the day an injury was cleared, which a build before it
    drops as it edits the lift or the injuries, so a streak and a goal reached would change there; 8
    keeps the order of Plan's sections and the sections hidden since 3.1, which a build before it drops as it reads them. An account whose layout asks
    for more is one this build cannot sync; one it syncs asks for the level its log needs (levelNeeded). */
export const LEVEL = 8;
/** The level of a log with a goal's day or a cleared injury in it, of one with sets of partials or two sides, of one with a plan of lines, and of one with none of them. */
const LEVEL_DATED = 7,
  LEVEL_EXTRAS = 6,
  LEVEL_LINES = 5,
  LEVEL_PLAIN = 4;
const extras = (x: { sets: readonly { pt?: number | undefined; lr?: unknown }[] }): boolean =>
  x.sets.some(s => s.pt || s.lr);
/** The level the log here needs of every phone on its account: a later one from the first record that needs it, so a phone on the build before is asked to update only once there is something it would lose. */
export const levelNeeded = (): number =>
  laidOutSince31(state.settings)
    ? LEVEL
    : state.exercises.some(e => e.goal?.on || e.goalsMet) || (state.injuries || []).some(j => j.to !== undefined)
      ? LEVEL_DATED
      : state.sessions.some(s => s.ex.some(extras)) || state.draft?.ex.some(extras)
        ? LEVEL_EXTRAS
        : state.routines.some(r => r.days.some(d => d.items.some(it => it.sp || it.out))) ||
            state.draft?.ex.some(b => b.ln)
          ? LEVEL_LINES
          : LEVEL_PLAIN;
/** The characters of the account's checksum the notes keep of each copy. */
const SUM_LEN = 12;
/** The findings kept for Diagnostics. */
const FIND_MAX = 20;
/** A change number above any the account can hold: a read from it answers with the account's last number and layout alone. */
const PAST_ALL = Number.MAX_SAFE_INTEGER;
/** The base a time is written in, in the notes and in a finding. */
const B36 = 36;
/** The words of a row's line in the notes: one with a deletion mark (a word more where it keeps the checksum of a copy deleted for good), and one whose device or count of app writes is not the usual none. */
const WORDS_MARKED = 9,
  WORDS_NAMED = 4;
/** The last character a single UTF-16 unit holds. */
const UNIT_TOP = 0xffff;

/** The lists of the log whose records are rows, each with its rows' kind. */
export const KIND: Readonly<Record<string, string>> = {
  sessions: 'session',
  cardio: 'cardio',
  bodyweights: 'bodyweight',
  measurements: 'measurement',
  routines: 'routine',
  exercises: 'exercise',
  injuries: 'injury',
  breaks: 'break',
  ease: 'ease',
  weekPlans: 'weekplan'
};
/** The kinds this build writes rows of from the log's records: a row of any other kind is left as it is. */
export const MIRRORED = new Set([...Object.values(KIND), 'setting', 'core', 'photo']);
/** The row of the lists' order, which only the rows deciding write: no record of the log the first phase compares. */
export const ORDER_ROW = 'core/order';

/** The account's row as this phone last knew it: the copy's version, the first characters of the account's checksum of the copy ('' when it holds none), and its deletion mark, when it has one: the copy the mark names, whether it is for good, the day Recently deleted shows and whether it is a copy put aside. */
export interface Held {
  t: number;
  dev: string;
  a: number;
  s: string;
  saw: number | null;
  sawDev: string;
  good: boolean;
  day: string;
  clash: boolean;
  /** Of a row deleted for good, whose copy the account no longer holds: the checksum of the copy its mark named, by which a copy only put back is known. */
  gs?: string | undefined;
}
/** Something the daily check or a write found, kept for Diagnostics: when, the record, what happened, and both sides as text. */
export interface Finding {
  at: string;
  key: string;
  why: string;
  mine: string;
  theirs: string;
}
/** The rows' notes: whose account and which log they describe (the document notes' epoch), the id of the account's layout, the last change number read, each row as held, the daily check and the findings. */
export interface Notes {
  acct: string;
  ep: number;
  made: string | null;
  n: number;
  rows: Record<string, Held>;
  chk: { day: string | null; diffs: number };
  find: Finding[];
}

/** What the sync tells this module at start: its notes' epoch (which log they describe), and how it is told that the account needs a newer build. */
interface Ctx {
  ep(): number;
  stop(): void;
}
let ctx: Ctx | null = null;
/** The notes in memory, for the account and log they were read for. */
let notes: Notes | null = null;
/** Whether the account's layout asks for a build newer than this one. */
let blocked = false;
/** Whether the account's layout, as an answer last said, gives the rows the say over the log. */
let decide = false;
/** The account's layout as an answer last carried it, its text whole: a layout written anew keeps every field of it. */
let layoutBody: string | null = null;
/** The account `blocked` was last worked out for, and the layout as kept on the phone (LAYOUT_KEY) when this page last read or wrote it. */
let layoutFor: string | null = null;
let layoutText: string | null = null;
/** The askings of the layout under way (layoutAsk). */
let asking = 0;
/** The notes' text as last written, so a pass that changed nothing writes nothing. */
let written: string | null = null;
/** Notes what an answer's layout says of this build, and tells the sync when it must stop. */
function heed(L: Layout | null): void {
  blocked = !!L && L.newer;
  // The rows decide here only where this build can sync by them: a layout that asks for more stops it whatever it says.
  decide = !!L && L.decides === 'rows' && !blocked;
  layoutFor = cloud.uid;
  /* Kept on the phone for the account: the next time the app is opened it knows before its first request whether the
     account is one it can sync. */
  if (cloud.uid) {
    const text = JSON.stringify({ acct: cloud.uid, decides: L ? L.decides : 'docs', level: L ? L.level : 1 });
    if (text !== layoutText && (blocked || decide || layoutText !== null)) prefSet(LAYOUT_KEY, text);
    layoutText = text;
  }
  if (blocked && ctx) ctx.stop();
}

/** An error's words. */
export const said = (e: unknown): string => {
  const m = rec(e)?.['message'];
  return typeof m === 'string' ? m : String(e);
};
/** A row's key in the notes: its kind and id. */
export const keyOf = (kind: string, id: string): string => kind + '/' + id;
/** The layout row's key in the notes. */
export const LAYOUT_ROW = 'meta/layout';
/** A request of the account's rows that gives up after the sync's wait for an answer. */
export const soon = <T>(p: Promise<T>): Promise<T> => withTimeout(p, NET_MS, 'rows-late');
/* What the account answers is a record with its last change number (`top`). Anything else, a table or function it could
   not find just then among them, says nothing of how the account is saved or of what it holds: it is a request that
   failed, and the sync asks again. Taken once as an account with no rows, it had the phone save the older way,
   into documents no other phone reads any more. */
/** The answer to a request for the account's rows (above): it throws where there is none that can be read. */
export async function answerOf(p: Promise<unknown>): Promise<Rec> {
  const A = rec(await soon(p));
  if (!A || typeof A['top'] !== 'number') throw new Error('rows: the account gave no answer that can be read');
  return A;
}
/** A number an answer of the account holds; 0 where it holds none. */
export const ansNum = (v: unknown): number => (typeof v === 'number' && Number.isFinite(v) ? v : 0);
/** A text an answer of the account holds; '' where it holds none. */
export const ansText = (v: unknown): string => (typeof v === 'string' ? v : '');
/** The first characters of a copy's checksum, as the notes keep it. */
export const sumOf = (body: string): string => md5(body).slice(0, SUM_LEN);

/** A row as the account answers with it, as the notes keep it. */
function heldOf(x: Rec): Held {
  return {
    t: ansNum(x['t']),
    dev: ansText(x['dev']),
    a: ansNum(x['a']),
    s: ansText(x['sum']).slice(0, SUM_LEN),
    saw: x['gone_saw'] == null ? null : ansNum(x['gone_saw']),
    sawDev: ansText(x['gone_saw_dev']),
    good: x['gone_good'] === true,
    day: ansText(x['gone_day']),
    clash: x['gone_clash'] === true
  };
}
/** Where a row says its record is: in the log, in Recently deleted, or deleted for good. */
export function placeOf(h: Held): 'log' | 'trash' | 'good' {
  if (h.saw === null || h.saw !== h.t || h.sawDev !== h.dev) return 'log';
  return h.good ? 'good' : 'trash';
}
/** A row as the notes keep it once an answer brings it, `was` the note it replaces: a row deleted for good keeps the
    checksum of the copy its mark named, which the account drops with the copy. */
export function heldAfter(x: Rec, was: Held | undefined): Held {
  const h = heldOf(x);
  if (placeOf(h) === 'good' && !h.s && was) {
    const gs = was.s || was.gs;
    if (gs) h.gs = gs;
  }
  return h;
}
/** Whether two notes of a row say the same: its version, its copy and its mark. */
export const sameHeld = (a: Held | undefined, b: Held): boolean =>
  !!a &&
  a.t === b.t &&
  a.dev === b.dev &&
  a.a === b.a &&
  a.s === b.s &&
  a.saw === b.saw &&
  a.sawDev === b.sawDev &&
  a.good === b.good &&
  a.day === b.day &&
  a.clash === b.clash;
/** A device's name as one word of a line (a name may hold a space). */
const word = (dev: string): string => encodeURIComponent(dev);
/** A row held, as one line of text: for the notes as saved, and for a finding. Most rows are a copy no device is named
    on, never written by the app and never deleted, and are kept as their time and checksum alone. */
function heldText(h: Held): string {
  if (h.saw !== null)
    return [
      h.t.toString(B36),
      word(h.dev),
      h.a,
      h.s,
      h.saw.toString(B36),
      word(h.sawDev),
      h.good ? 1 : 0,
      h.day,
      h.clash ? 1 : 0,
      ...(h.gs ? [h.gs] : [])
    ].join(' ');
  return h.dev === '' && h.a === 0
    ? h.t.toString(B36) + ' ' + h.s
    : [h.t.toString(B36), word(h.dev), h.a, h.s].join(' ');
}
/** A row held read back from its line; null when it is not one. */
function heldIn(v: unknown): Held | null {
  if (typeof v !== 'string') return null;
  const p = v.split(' ');
  const plain = p.length === 2;
  const marked = p.length === WORDS_MARKED || p.length === WORDS_MARKED + 1;
  if (!plain && p.length !== WORDS_NAMED && !marked) return null;
  const [t36 = '', w1 = '', w2 = '', w3 = '', saw36 = '', sawWord = '', good = '', day = '', clash = '', gs = ''] = p;
  const t = parseInt(t36, B36),
    a = plain ? 0 : Number(w2);
  if (!Number.isFinite(t) || !Number.isFinite(a)) return null;
  const saw = marked ? parseInt(saw36, B36) : null;
  if (saw !== null && !Number.isFinite(saw)) return null;
  let dev: string, sawDev: string;
  try {
    dev = plain ? '' : decodeURIComponent(w1);
    sawDev = decodeURIComponent(sawWord);
  } catch (e) {
    // A name that does not decode is a line this module did not write: the notes are made again from the account.
    log('rows-notes', e);
    return null;
  }
  const h: Held = { t, dev, a, s: plain ? w1 : w3, saw, sawDev, good: good === '1', day, clash: clash === '1' };
  if (gs) h.gs = gs;
  return h;
}

/* ---------- the notes ---------- */

const fresh = (acct: string, ep: number): Notes => ({
  acct,
  ep,
  made: null,
  n: 0,
  rows: {},
  chk: { day: null, diffs: 0 },
  find: []
});
/** The notes as saved, when they are for this account and this log; else none. Notes for another account or an
    earlier log describe rows this phone must not act on: a record they hold that the log lacks would read as deleted. */
function notesIn(acct: string, ep: number, text: string | null = rowsStored()): Notes | null {
  let m: Rec | null = null;
  try {
    m = rec(parseJson(text || 'null'));
  } catch (e) {
    // Notes that cannot be read are made again from the account.
    log('rows-notes', e);
    return null;
  }
  if (!m || m['acct'] !== acct || m['ep'] !== ep) return null;
  const out = fresh(acct, ep);
  out.made = typeof m['made'] === 'string' ? m['made'] : null;
  out.n = ansNum(m['n']);
  const rows = rec(m['rows']) || {};
  for (const k in rows) {
    const h = heldIn(rows[k]);
    // One row's note unreadable: none of them is trusted, and they are made again from the account.
    if (!h) return null;
    out.rows[k] = h;
  }
  const c = rec(m['chk']) || {};
  out.chk = {
    day: typeof c['day'] === 'string' ? c['day'] : null,
    diffs: ansNum(c['diffs'])
  };
  for (const f of arr(m['find']) || []) {
    const F = rec(f);
    if (F)
      out.find.push({
        at: ansText(F['at']),
        key: ansText(F['key']),
        why: ansText(F['why']),
        mine: ansText(F['mine']),
        theirs: ansText(F['theirs'])
      });
  }
  return out;
}
/** Whether held row `x` is later than `y`: by version, then by its deletion's mark (a deletion keeps the copy's version). */
export const heldLater = (x: Held, y: Held): boolean =>
  x.t !== y.t ? x.t > y.t : x.a !== y.a ? x.a > y.a : (x.saw ?? -1) > (y.saw ?? -1);
/** Writes the notes, only while the log's own save succeeds: notes saved ahead of the log would describe a log the phone does not hold. Notes not written (the phone is full) are made again from the account at the next start. */
export function notesOut(N: Notes): void {
  // Committed through the gate (gate.ts): a step whose view another copy moved writes nothing.
  if (!logOnPhone() || !gateHolds()) return;
  const stored = rowsStored();
  const rows: Record<string, string> = {};
  for (const k in N.rows) {
    const h = N.rows[k];
    if (h) rows[k] = heldText(h);
  }
  const text = JSON.stringify({ ...N, rows });
  if (text === stored) {
    written = text;
    return;
  }
  if (prefSet(ROWS_KEY, text)) {
    written = text;
    gateMove();
  }
}
/** What the other parts of the rows forget with the notes: what they kept of the log and of the account. */
const forgets = new Set<() => void>();
/** Has `f` run wherever the notes are forgotten (rowsForget): a part of the rows above the notes forgets there what it kept of the log or the account. */
export function rowsOnForget(f: () => void): void {
  forgets.add(f);
}
/** Forgets the rows' notes and what was learnt of the account: wherever the sync notes stop describing the log on this phone (a sign-out, another account's log taken, the log replaced). A record the notes held and the new log lacks is then no deletion. */
export function rowsForget(): void {
  notes = null;
  written = null;
  // What was learnt of the account before is not known of the one the notes will next describe (its layout, kept on the phone by account, is read again).
  blocked = false;
  decide = false;
  layoutBody = null;
  layoutFor = null;
  for (const f of forgets) f();
  // Notes storage would not forget name the log they were for, and are not read for another.
  prefDel(ROWS_KEY);
  prefDel(NOW_KEY);
}
/** The rows' notes and the small key as stored, for the log of `acct` at its moment `ep`: what goes with that log wherever it is kept (a log set aside); null for each that is another log's, or none. */
export function rowsKept(acct: string, ep: number): { rows: Rec | null; now: Rec | null } {
  const its = (text: string | null): Rec | null => {
    try {
      const m = rec(parseJson(text || 'null'));
      return m && m['acct'] === acct && m['ep'] === ep ? m : null;
    } catch (e) {
      // Notes that cannot be read go nowhere: the account is read again in their place.
      log('rows-notes', e);
      return null;
    }
  };
  return { rows: its(rowsStored()), now: its(nowStored()) };
}
/** Puts notes `rowsKept` read back beside the log of `acct` they went with, at the moment `ep` it is in use from. */
export function rowsPut(kept: unknown, acct: string, ep: number): void {
  const K = rec(kept);
  const put = (key: string, v: unknown): void => {
    const m = rec(v);
    if (m && m['acct'] === acct) prefSet(key, JSON.stringify({ ...m, ep }));
  };
  put(ROWS_KEY, K?.['rows']);
  put(NOW_KEY, K?.['now']);
}
/** Notes a finding for Diagnostics, the newest kept. */
export function found(N: Notes, key: string, why: string, mine: string, theirs: string): void {
  N.find.push({ at: new Date().toISOString(), key, why, mine, theirs });
  while (N.find.length > FIND_MAX) N.find.shift();
  N.chk.diffs++;
}

/* ---------- the account's answers ---------- */

/** The layout an answer carries: the id made when the account's rows began, which layer decides, the level of build it asks for, and whether that is more than this build knows. */
export interface Layout {
  made: string | null;
  decides: string;
  level: number;
  newer: boolean;
}
/** Reads the layout an answer carries (above); null where it carries none this build can read. */
function layoutOf(v: unknown): Layout | null {
  layoutBody = typeof v === 'string' ? v : null;
  return layoutBody === null ? null : layoutRead(layoutBody);
}
/** A layout's text read (above); null where it holds none this build can read. */
function layoutRead(v: string): Layout | null {
  let L: Rec | null = null;
  try {
    L = rec(parseJson(v));
  } catch (e) {
    // A layout that is not JSON is read as none; the next write makes it.
    log('rows-layout', e);
  }
  if (!L) return null;
  // What cannot be read is read as more than this build knows, never as nothing asked: the phone stops and says to update.
  const lv = L['level'];
  const decides = L['decides'] === undefined ? 'docs' : typeof L['decides'] === 'string' ? L['decides'] : '?';
  const level = lv === undefined ? 1 : typeof lv === 'number' && Number.isFinite(lv) && lv >= 1 ? lv : Infinity;
  const newer = (decides !== 'docs' && decides !== 'rows') || level > LEVEL;
  return { made: typeof L['made'] === 'string' ? L['made'] : null, decides, level, newer };
}

/** The id an answer's layout gives the account's rows, made as they began; null where the answer carries none. */
export const madeIn = (v: unknown): string | null => (typeof v === 'string' ? (layoutRead(v)?.made ?? null) : null);

/** Two texts in the order of their bytes, as the account orders them: by code point, which a comparison of UTF-16 units is not for characters past U+FFFF. */
function bytesCmp(a: string, b: string): number {
  if (a === b) return 0;
  const n = Math.min(a.length, b.length);
  for (let i = 0; i < n; i++) {
    const x = a.codePointAt(i) ?? 0,
      y = b.codePointAt(i) ?? 0;
    if (x !== y) return x < y ? -1 : 1;
    if (x > UNIT_TOP) i++;
  }
  return a.length < b.length ? -1 : 1;
}
/** The account's one checksum over its rows (records_digest), worked out from the notes: equal to the account's when the notes hold every row as the account does. */
export function notesDigest(N: Notes): { n: number; sum: string } {
  const keys = Object.keys(N.rows).sort((a, b) => {
    const ca = a.indexOf('/'),
      cb = b.indexOf('/');
    return bytesCmp(a.slice(0, ca), b.slice(0, cb)) || bytesCmp(a.slice(ca + 1), b.slice(cb + 1));
  });
  const text = keys
    .map(k => {
      const h = N.rows[k];
      const cut = k.indexOf('/');
      return h
        ? [
            k.slice(0, cut),
            k.slice(cut + 1),
            h.t,
            h.dev,
            h.a,
            h.s,
            h.saw === null ? '' : h.saw,
            h.saw === null ? '' : h.sawDev,
            h.good ? 1 : 0
          ].join('\x1f')
        : '';
    })
    .join('\x1e');
  return { n: keys.length, sum: md5(text) };
}

/* ---------- the notes, for the other parts of the rows ---------- */

/** The notes for this account and log, as stored now: the notes are one phone's, shared by its tabs, and a tab acts on them as stored, not as it read them before another tab's pass. `read`: whether they were read again, so what a pass kept beside the notes it held is dropped with them. */
export function notesFor(acct: string, ep: number): { N: Notes; read: boolean } {
  const stored = rowsStored();
  let read = false;
  if (!notes || notes.acct !== acct || notes.ep !== ep || stored !== written) {
    notes = notesIn(acct, ep, stored) || fresh(acct, ep);
    written = stored;
    read = true;
  }
  return { N: notes, read };
}
/** The notes in memory; null before a pass read them for this account and log. */
export const notesNow = (): Notes | null => notes;
/** Starts the rows' notes with what sync.ts tells the rows (Ctx). */
export function ctxSet(c: Ctx): void {
  ctx = c;
}
/** What sync.ts told the rows at start; null before it did. */
export const ctxNow = (): Ctx | null => ctx;
/** Whether the account's layout, as an answer last said, asks for a build newer than this one. */
export const blockedNow = (): boolean => blocked;
/** Whether the account's layout, as an answer last said, gives the rows the say over the log. */
export const rowsDecide = (): boolean => decide;
/** The account's layout as an answer last carried it, read as a record; null when none was read this visit. */
export function layoutNow(): Rec | null {
  try {
    return rec(parseJson(layoutBody || 'null'));
  } catch (e) {
    // Read as none: a layout written anew then starts from the fields it must hold.
    log('rows-layout', e);
    return null;
  }
}
/** Takes in the layout an answer of a write carried (a switch, or a switch back): what it says of this build, kept on the phone. */
export function layoutTaken(v: unknown): void {
  heed(layoutOf(v));
}
/** Whether the account is saved by its rows, the one way there is: everywhere but on a store with no rows, which only a test's stand-in account is. */

/** Asks the account how it is saved: its layout, as this build reads it, and its last change number. No answer throws (answerOf), for the sync to handle as any failed request. */
export async function layoutAsk(R: CloudRows): Promise<{ L: Layout | null; top: number }> {
  asking++;
  try {
    const p = await answerOf(R.pull(PAST_ALL, 1));
    const L = layoutOf(p['layout']);
    heed(L);
    return { L, top: ansNum(p['top']) };
  } finally {
    asking--;
  }
}
/** Writes rows that change what the layout says, only while the account's last change is still numbered `top`: the layout as the account then has it, or 'moved' when another phone wrote to it meanwhile and nothing was written. */
export async function layoutPut(R: CloudRows, rows: RowIn[], top: number): Promise<Layout | 'moved' | null> {
  let A: Rec;
  try {
    A = await answerOf(R.push(rows, top));
  } catch (e) {
    if (/rows_moved/.test(said(e))) return 'moved';
    throw e;
  }
  const L = layoutOf(A['layout']);
  heed(L);
  return L;
}
/** Whether how the account is saved is being asked. */
export const askBusy = (): boolean => asking > 0;
/* An account this build syncs asks for the level its log needs: a phone on an older build then stops and says to update
   (heed) rather than write the log in a way that drops what this build keeps (LEVEL), and syncs again, its log kept,
   once updated. It is never asked to take less again. Every field of the layout is kept but its level. */
/** Has the account ask for the level the log needs where it asks for less, from the change number `top` it was read at; a write another phone's came before is made again at the next sync. */
export async function levelRaised(R: CloudRows, top: number, held: Held | undefined): Promise<void> {
  const L = layoutNow();
  const level = levelNeeded();
  if (!L || !decide || ansNum(L['level']) >= level) return;
  const t = Math.max(Date.now(), held ? held.t + 1 : 0);
  const body = JSON.stringify({ ...L, level });
  await layoutPut(R, [{ kind: 'meta', id: 'layout', body, t, dev: cloud.devId || '', a: 0 }], top);
}
/** Whether the account's layout asks for a build newer than this one, as last read: this visit, or by an earlier one (kept on the phone for the account). */
export function rowsBlocked(): boolean {
  keptRead();
  return blocked;
}
/** Whether the account's rows decide its log, as last read: this visit, or by an earlier one (kept on the phone for the account). */
export function rowsDecideHere(): boolean {
  keptRead();
  return decide;
}
/** Reads the layout kept on the phone, once for each account: what an earlier visit learnt of it. */
function keptRead(): void {
  if (layoutFor === cloud.uid || !cloud.uid || !cloud.db) return;
  layoutFor = cloud.uid;
  layoutText = prefGet(LAYOUT_KEY);
  let L: Rec | null = null;
  try {
    L = rec(parseJson(layoutText || 'null'));
  } catch (e) {
    // A kept layout that cannot be read is no layout: the account is asked.
    log('rows-layout', e);
  }
  const kept = L && L['acct'] === cloud.uid ? layoutOf(layoutText) : null;
  blocked = !!kept && kept.newer;
  decide = !!kept && kept.decides === 'rows' && !blocked;
}
