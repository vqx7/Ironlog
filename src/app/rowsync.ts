/* The account's rows decide its log (the second phase). Once an account switches, its log is its rows: one per
   record, each with its version, which the account joins itself. A sync here looks at what this phone changed since
   its notes, worked out from the log's content against the rows as last agreed; reads what changed in the account
   since; takes back as its own the writes it sent whose answer was lost; decides each record changed on both sides
   by one rule; puts what it takes into the log in one change; and sends what is left. The documents are read and
   written no more, but by "Switch Back".

   It runs in the sync's own queue, as the documents' sync did, so the scheduler, its statuses and retries, offline, a
   refused sign-in and a deleted account are handled by the code that handled them (sync.ts tells it how, at start).
   Its notes are in two keys: the rows as agreed (the rows' notes of the first phase), written when a row changes, and
   a small one written at each tick: the writes with no answer yet, the workout as agreed, and a workout kept here. */

import { arr, parseJson, rec } from './records';
import type { Rec } from './records';
import { CORE_FIELDS, chunksOf, isChunkId, stripDemo } from './chunks';
import { Hx, canon, mergeSession, mergeWorkout, namesBase, recordKey, storedJson } from './merge';
import type { Lost } from './merge';
import { hashStr, today } from './util';
import { draftSession } from './session';
import type { DraftLike } from './session';
import { normalize } from './normalize';
import { cloud, fx, setState, state } from './store';
import type { CloudRows, CloudStatus, RowIn, State } from './store';
import { device, log, prefSet, undoKeeps } from './storage';
import { normChunk, notesEpNow, storedEp, timesIn } from './syncnotes';
import { photoHeld, photoNote, photoPending, photoSent, photoTake } from './photo';
import { storedElsewhere, writeTakenIn, logOnPhone } from './save';
import type { OtherSave } from './logstore';
import { editsPending, laterThanSeen, seenAsIs, trackEdits } from './edits';
import { saveMeta } from './syncnotes';
import { changedSince, conflictNote, draftNote, keepLost, lostNote } from './twoplaces';
import { decide, later } from './rowsrule';
import type { Place, Ver, Verdict } from './rowsrule';
import type { Kept } from './twoplaces';
import { firstJoin, madeHere } from './firstjoin';
import {
  KIND,
  MIRRORED,
  NO_TABLE,
  NOW_KEY,
  ROWS_LOCK,
  nowStored,
  rowsStored,
  ansNum,
  ansText,
  ctxNow,
  docsDecideNow,
  found,
  blockedNow,
  heldAfter,
  keyOf,
  heldLater,
  layoutTaken,
  notesDigest,
  notesFor,
  notesJoined,
  notesOut,
  ofLaterLog,
  placeOf,
  rowsDecide,
  rowsDecideHere,
  rowsOnForget,
  sameHeld,
  soon,
  sumOf,
  turnOff
} from './rowsnotes';
import type { Held, Notes } from './rowsnotes';
import { bodyOf, recsOf, timeOf } from './rowslog';
import type { Mine } from './rowslog';
import { ORDER_ID, bare, orderIn, orderOf, withTaken } from './rowsapply';
import type { Taken } from './rowsapply';

/** What the document sync gives the rows' sync at start: how a sync's status is said, how a failure is handled (a refused sign-in, a deleted account, a retry), and how another tab's save is merged in. */
interface SyncCtx {
  status(st: CloudStatus, err?: string): void;
  fail(e: unknown): void;
  mergeStored(o: OtherSave): void;
  /** Switch back: every document written over with the log, marked so the guard lets it through (sync.ts). */
  writeBack(): Promise<boolean>;
  /** Another phone switched the account back: the documents read into the log and taken as agreed, this phone's
      changes not yet in the rows decided against them (backLog), then a pull and a send (sync.ts). True once done. */
  crossBack(): Promise<boolean>;
}
/** What the phone says when the account holds nothing this build can read (its rows lost): the account needs
    attention, and the log is kept. */
const ROWS_LOST = 'Your account holds nothing this app can read. Your log stays on this phone. Report a problem.';
let ctx: SyncCtx | null = null;
/** Starts the rows' sync with what the document sync tells it. */
export function rowsyncStart(c: SyncCtx): void {
  ctx = c;
  rowsOnForget(syncForget);
}

/** The rows of one read and of one write (the first phase's limits), the tries of a refused write of the workout, and how long a tab waits for another tab's sync. */
const PAGE = 500,
  WRITE_ROWS = 200,
  WRITE_BYTES = 400000,
  DRAFT_TRIES = 3,
  LOCK_MS = 10000;
/** A write sent with no answer yet: its version, where and what it said the record is, so a row read later with it is
    known as this phone's own, and the change number read before it was sent (`n`). A request with no answer may
    still reach the account at any time, so a write the first whole read from that number on does not bring is
    superseded (`lost`), never forgotten: the record is sent again as the log holds it, with a version later than
    this one, so whichever lands last, what the lifter left stands. */
interface Out extends Ver {
  place: 'log' | 'trash' | 'good';
  s: string;
  n: number;
  lost?: true;
  copy?: DraftLike | null | undefined;
}
/** The small key: whose account and which log, the change number read, the writes with no answer yet, the workout's row as agreed (its version and its copy), the workouts last agreed before they closed (the base a session two phones made of one is joined by), a workout kept on this phone while the account holds another, and whether this phone has crossed from the documents. */
interface Now {
  acct: string;
  ep: number;
  n: number;
  out: Record<string, Out>;
  draft: { v: Ver; copy: DraftLike | null } | null;
  done: DraftLike[];
  held: { id: string; copy: DraftLike | null } | null;
  crossed: boolean;
}
let now: Now | null = null;
/** The small key's text as last written or read here, so a sync that changed nothing writes nothing. */
let nowText: string | null = null;
/** Whether the workout kept here was said once this visit. */
let heldSaid = false;

const fresh = (acct: string, ep: number): Now => ({
  acct,
  ep,
  n: 0,
  out: {},
  draft: null,
  done: [],
  held: null,
  crossed: false
});
/** A workout as a copy of its own, read as every build reads one. The log's workout is never one of the notes' copies:
    the logger edits it in place as the lifter ticks, and a copy kept as agreed would move with it. */
const draftCopy = (v: unknown): DraftLike | null => {
  const d = normalize({ draft: v ?? null }).draft;
  return d ? normalize({ draft: parseJson(JSON.stringify(d)) }).draft : null;
};
const verOfRec = (R: Rec | null): Ver => ({
  t: ansNum(R?.['t']),
  dev: ansText(R?.['dev']),
  a: ansNum(R?.['a'])
});
/** The small key as stored, for this account and log; a fresh one otherwise. */
function nowIn(acct: string, ep: number): Now {
  const text = nowStored();
  let m: Rec | null = null;
  try {
    m = rec(parseJson(text || 'null'));
  } catch (e) {
    // A small key that cannot be read is made again: the writes it listed are read as another phone's, and joined by time.
    log('rows-now', e);
  }
  nowText = text;
  if (!m || m['acct'] !== acct || m['ep'] !== ep) return fresh(acct, ep);
  const out: Record<string, Out> = {};
  const O = rec(m['out']) || {};
  for (const k in O) {
    const o = rec(O[k]);
    const place = o?.['place'];
    if (o && (place === 'log' || place === 'trash' || place === 'good'))
      out[k] = {
        ...verOfRec(o),
        place,
        s: ansText(o['s']),
        n: ansNum(o['n']),
        ...(o['lost'] === true ? { lost: true as const } : {}),
        ...('copy' in o ? { copy: draftCopy(o['copy']) } : {})
      };
  }
  const D = rec(m['draft']);
  const H = rec(m['held']);
  return {
    acct,
    ep,
    n: ansNum(m['n']),
    out,
    draft: D ? { v: verOfRec(rec(D['v'])), copy: draftCopy(D['copy']) } : null,
    done: (arr(m['done']) || []).flatMap(x => {
      const d = draftCopy(x);
      return d ? [d] : [];
    }),
    held: H && typeof H['id'] === 'string' ? { id: H['id'], copy: draftCopy(H['copy']) } : null,
    crossed: m['crossed'] === true
  };
}
/** Whether the small key as stored says this account's log was crossed to its rows, by another tab of this phone. */
function crossedStored(acct: string, ep: number): boolean {
  try {
    const m = rec(parseJson(nowStored() || 'null'));
    return !!m && m['acct'] === acct && m['ep'] === ep && m['crossed'] === true;
  } catch (e) {
    // A small key that cannot be read says nothing of a crossing: this tab's own crossing goes on.
    log('rows-now', e);
    return false;
  }
}
/** Writes the small key, only while the log's own save succeeds, and only what changed. */
function nowOut(W: Now): void {
  if (!logOnPhone()) return;
  // A later log's small key is never written over (above notesOut): read as none, it made that log cross again.
  if (ofLaterLog(nowStored(), W.ep)) return;
  const text = JSON.stringify(W);
  if (text === nowText) return;
  if (prefSet(NOW_KEY, text)) nowText = text;
}
/** The small key for this account and log, as stored now (another tab may have written it since). */
function nowFor(acct: string, ep: number): Now {
  const stored = nowStored();
  if (now && now.acct === acct && now.ep === ep && stored === nowText) return now;
  const was = now && now.acct === acct && now.ep === ep ? now : null;
  now = nowIn(acct, ep);
  // The writes with no answer of two tabs are joined, never replaced: each tab's are kept until answered.
  if (was)
    for (const k in was.out) {
      const o = was.out[k];
      if (o && !(k in now.out)) now.out[k] = o;
    }
  return now;
}
/** The workouts whose agreed copy is kept after they close: enough for a session two phones made of one to meet its other copy. */
const DONE_MAX = 2;
/** Takes `copy` as the account's workout agreed at version `v`; a workout it replaces is kept as the base of its session. */
function agree(W: Now, v: Ver, copy: DraftLike | null): void {
  const was = W.draft ? W.draft.copy : null;
  if (was && (!copy || copy.id !== was.id)) W.done = [was, ...W.done.filter(d => d.id !== was.id)].slice(0, DONE_MAX);
  W.draft = { v, copy };
}
/** The workout a session of id `id` was made of, as last agreed: open still, or closed lately. */
function baseFor(W: Now, id: string): DraftLike | null {
  if (W.draft && W.draft.copy && W.draft.copy.id === id) return W.draft.copy;
  return W.done.find(d => d.id === id) || null;
}
/** Forgets the small key with the rows' notes (rowsOnForget). */
function syncForget(): void {
  now = null;
  nowText = null;
  heldSaid = false;
  lookSeen.clear();
}

/* ---------- the look: what this phone changed ---------- */

/** Each document's records as last read, by the hash of the document's text: read again only when its text changed. */
const lookSeen = new Map<string, { h: string; recs: Mine[] }>();
/** The order row, the profile photo and the workout, which no document's records are. */
const ORDER_KEY = keyOf('core', ORDER_ID),
  PHOTO_KEY = keyOf('photo', 'photo'),
  DRAFT_KEY = keyOf('draft', 'draft');
/** Every record of the log as a row, by key: its documents' records, the order of its lists, and the photo. */
function mineNow(): Map<string, Mine> {
  const ch = chunksOf(state);
  const out = new Map<string, Mine>();
  for (const id of [...lookSeen.keys()]) if (!(id in ch)) lookSeen.delete(id);
  for (const id in ch) {
    if (id === 'draft') continue;
    const doc = ch[id] || {};
    const h = hashStr(storedJson(doc));
    let seen = lookSeen.get(id);
    if (!seen || seen.h !== h) {
      seen = { h, recs: recsOf(id, doc) };
      lookSeen.set(id, seen);
    }
    for (const m of seen.recs) out.set(keyOf(m.kind, m.id), m);
  }
  out.set(ORDER_KEY, {
    kind: 'core',
    id: ORDER_ID,
    doc: 'core',
    rk: '',
    s: sumOf(bodyOf(orderOf(state))),
    place: 'log',
    at: 0
  });
  const ph = photoHeld();
  const pn = photoNote();
  if (ph !== null || photoPending())
    out.set(PHOTO_KEY, {
      kind: 'photo',
      id: 'photo',
      doc: 'photo',
      rk: '',
      s: sumOf(JSON.stringify(ph)),
      place: 'log',
      photo: true,
      at: pn ? pn.et : 0
    });
  return out;
}
/** The copy of record `m` as the text its row holds; null when the log no longer holds it. */
function copyNow(m: Mine): string | null {
  if (m.photo) return JSON.stringify(photoHeld());
  if (m.kind === 'core' && m.id === ORDER_ID) return bodyOf(orderOf(state));
  const ch = chunksOf(state);
  const D = ch[m.doc];
  if (!D) return null;
  if (m.kind === 'core') return bodyOf(D[m.id] ?? null);
  if (m.kind === 'setting') {
    const set = rec(D['settings']) || {};
    return m.id in set ? bodyOf(set[m.id]) : null;
  }
  if (m.place === 'trash') {
    for (const x of arr(D['trash']) || []) {
      const R = rec(x);
      if (R && R['id'] === m.id && R['kind'] === m.kind && rec(R['data'])) return bodyOf(R['data']);
    }
    return null;
  }
  const list = Object.keys(KIND).find(k => KIND[k] === m.kind);
  for (const x of (list && arr(D[list])) || []) {
    const R = rec(x);
    if (R && R['id'] === m.id) return bodyOf(R);
  }
  return null;
}
/** Whether the log holds record `m` as the row the notes hold says: where it is, its copy, and in Recently deleted its day. */
function inStep(m: Mine | undefined, h: Held | undefined): boolean {
  if (!m) return !h || placeOf(h) === 'good';
  if (!h || placeOf(h) !== m.place || h.s !== m.s) return false;
  return m.place === 'log' || (h.day === (m.day || '') && h.clash === (m.clash === true));
}
/** Whether record `m` is a copy only put back (a restore, an Undo, a backup): the copy a deletion of its row named. */
function putBack(m: Mine | undefined, h: Held | undefined): boolean {
  if (!m || !h) return false;
  const p = placeOf(h);
  return (p === 'good' || (p === 'trash' && m.place === 'log')) && (m.s === h.s || m.s === h.gs);
}
/** Whether this phone's difference from the note is the lifter's change, and its time: a change the tracker timed later than the note's, a copy put back, a record new here, or a deletion. What is left is the app's own write. */
function lifterOf(m: Mine | undefined, h: Held | undefined): { lifter: boolean; t: number } {
  if (!m) return { lifter: true, t: 0 };
  const t = timeOf(m);
  if (!h) return { lifter: true, t };
  if (putBack(m, h)) return { lifter: true, t: Math.max(t, h.t + 1) };
  return { lifter: t > h.t, t };
}
/** The version a change of record `m` is sent with, over note `h`. A copy the rule kept over a later one has its own
    time raised past it as it was kept (`keptOver`), so it is the later here as on the account; a change made after a
    write of this phone's own is timed after it (laterThanSeen), so it is later than that write too. */
function versionOf(m: Mine | undefined, h: Held | undefined): Ver {
  const dev = cloud.devId || '';
  const L = lifterOf(m, h);
  if (!h) return { t: L.t, dev, a: 0 };
  if (L.lifter && L.t > h.t) return { t: L.t, dev, a: 0 };
  return { t: h.t, dev: h.dev, a: h.a + 1 };
}
/** The version a copy in Recently deleted is sent with: one the account holds keeps its version, and the mark names it;
    over a write that may still land, a later one does. */
function deletedVer(m: Mine, h: Held | undefined, lost: Out | undefined): Ver {
  return h && h.s === m.s && !lost ? { t: h.t, dev: h.dev, a: h.a } : versionOf(m, h);
}
/** The row that makes the account say what the log says of the record keyed `k`; null when there is nothing to send. */
function rowOut(k: string, m: Mine | undefined, h: Held | undefined, lost: Out | undefined): RowIn | null {
  const made = h ? { over_t: h.t, over_dev: h.dev } : {};
  const dev = cloud.devId || '';
  const cut = k.indexOf('/');
  if (!m && lost) {
    /* Nowhere in the log, over a write of its own that may still land: deleted for good, the mark naming the later of
       that write and the note, so it deletes whichever copy the account ends with. */
    const v = !h || later(lost, h) ? lost : h;
    return {
      kind: k.slice(0, cut),
      id: k.slice(cut + 1),
      body: null,
      t: v.t,
      dev: v.dev,
      a: v.a,
      gone_saw: v.t,
      gone_saw_dev: v.dev,
      gone_good: true,
      gone_t: laterThanSeen(Date.now()),
      gone_dev: dev,
      ...made
    };
  }
  if (!m) {
    if (!h || placeOf(h) === 'good') return null;
    // Gone from the log and from Recently deleted: deleted for good, the mark naming the copy the account holds.
    return {
      kind: k.slice(0, cut),
      id: k.slice(cut + 1),
      body: null,
      t: h.t,
      dev: h.dev,
      a: h.a,
      gone_saw: h.t,
      gone_saw_dev: h.dev,
      gone_good: true,
      gone_t: laterThanSeen(Date.now()),
      gone_dev: dev,
      ...made
    };
  }
  const body = copyNow(m);
  if (body === null) return null;
  if (m.place === 'log') return { kind: m.kind, id: m.id, body, ...versionOf(m, h), ...made };
  const v = deletedVer(m, h, lost);
  return {
    kind: m.kind,
    id: m.id,
    body,
    ...v,
    gone_saw: v.t,
    gone_saw_dev: v.dev,
    gone_good: false,
    // The moment it was deleted, which every phone's entry keeps for Recently deleted's one order (trashKept).
    gone_t: m.gone || laterThanSeen(Date.now()),
    gone_dev: dev,
    gone_day: m.day || null,
    gone_clash: m.clash === true,
    ...made
  };
}

/* ---------- rows read from the account ---------- */

/** A row as an answer gives it, with its copy where the answer carries one. */
interface Got {
  k: string;
  kind: string;
  id: string;
  X: Rec;
  body: string | null | undefined;
  seq: number;
}
const gotOf = (x: unknown): Got | null => {
  const X = rec(x);
  if (!X || typeof X['kind'] !== 'string' || typeof X['id'] !== 'string') return null;
  const b = X['body'];
  return {
    k: keyOf(X['kind'], X['id']),
    kind: X['kind'],
    id: X['id'],
    X,
    body: typeof b === 'string' ? b : b === null ? null : undefined,
    seq: ansNum(X['seq'])
  };
};
/** The rows changed since change number `n`, read in pages, the last copy of each; null when the account has no rows table. */
async function pullSince(
  R: CloudRows,
  n: number
): Promise<{ rows: Map<string, Got>; top: number; layout: unknown } | null> {
  const rows = new Map<string, Got>();
  let at = n,
    top = n,
    layout: unknown = null;
  for (;;) {
    const p = rec(await soon(R.pull(at, PAGE)));
    if (!p) return null;
    const c = counted();
    c.pulls++;
    c.pullBytes += JSON.stringify(p).length;
    layout = p['layout'];
    // Every answer carries the layout: a phone whose account asks for a newer build, or no longer lets its rows decide, learns it here.
    layoutTaken(layout);
    top = Math.max(top, ansNum(p['top']));
    const page = arr(p['rows']) || [];
    let last = at;
    for (const x of page) {
      const g = gotOf(x);
      if (!g) continue;
      rows.set(g.k, g);
      last = Math.max(last, g.seq);
    }
    const moved = last > at;
    at = last;
    if (page.length < PAGE || !moved) break;
  }
  return { rows, top: Math.max(top, at), layout };
}
/** The record a row gives the log: where it is, its copy, and its day in Recently deleted. */
function takenOf(g: Got): Taken | null {
  const h = heldAfter(g.X, undefined);
  const place = placeOf(h);
  let data: unknown = null;
  if (g.body != null) {
    try {
      data = parseJson(g.body);
    } catch (e) {
      // A copy that is not JSON is taken as no copy: the record stays as the log holds it.
      log('rows-copy', e);
      return null;
    }
  } else if (place !== 'good') return null;
  const at = place === 'trash' ? ansNum(g.X['gone_t']) : 0;
  return { kind: g.kind, id: g.id, place, data, day: h.day, clash: h.clash, ...(at > 0 ? { at } : {}) };
}

/* ---------- the rule, where this phone's change meets a copy it had not seen ---------- */

/** Decides record `k` by the one rule (rowsrule.ts): this phone's copy `m` against the account's row `g`, both read
    against the note `h`, the copy both last agreed. */
function rule(m: Mine | undefined, h: Held | undefined, g: Got, W: Now): Verdict {
  const X = heldAfter(g.X, h);
  const theirs = placeOf(X);
  const L = lifterOf(m, h);
  const mineLive = !!m && m.place === 'log';
  /* Both in Recently deleted: this copy as it would be sent, its version and mark (rowOut), against the row's, for the
     account's own order of the two. An entry that kept no moment (an older save) is earlier than any, so it takes the
     account's mark, and the phones agree. */
  const sent =
    m && m.place === 'trash' && theirs === 'trash' ? deletedVer(m, h, W.out[g.k]?.lost ? W.out[g.k] : undefined) : null;
  const marks =
    m && sent
      ? {
          mine: { saw: sent.t, sawDev: sent.dev, good: false, t: m.gone || 0, dev: cloud.devId || '' },
          theirs: {
            saw: g.X['gone_saw'] == null ? -1 : ansNum(g.X['gone_saw']),
            sawDev: ansText(g.X['gone_saw_dev']),
            good: g.X['gone_good'] === true,
            t: ansNum(g.X['gone_t']),
            dev: ansText(g.X['gone_dev'])
          }
        }
      : undefined;
  // The note's place and copy, and, in Recently deleted, its day: what the agreed copy said of the record.
  const asNote = (place: Place, s: string, day: string, clash: boolean): boolean =>
    !!h && placeOf(h) === place && h.s === s && (place === 'log' || (h.day === day && h.clash === clash));
  return decide({
    mine: m ? m.place : 'good',
    mineVer: sent || { t: L.t, dev: cloud.devId || '', a: 0 },
    theirs,
    theirsVer: { t: X.t, dev: X.dev, a: X.a },
    marks,
    same:
      (!m && theirs === 'good') ||
      (!!m &&
        m.place === theirs &&
        m.s === X.s &&
        (m.place === 'log' || (X.day === (m.day || '') && X.clash === !!m.clash))),
    // Changed here only as the app writes on its own (a name it keeps), or not at all.
    mineAsAgreed: inStep(m, h) || !L.lifter,
    /* The account's row moved only by the app's own writes (its time and device the note's, only their count raised:
       a name the app kept, a newer build's reading), or holds the note's copy in the note's place under another
       version (deleted and put back elsewhere, or written again by the app): no one edited it there. */
    theirsAsAgreed:
      (!!h && placeOf(h) === theirs && X.t === h.t && X.dev === h.dev) || asNote(theirs, X.s, X.day, X.clash),
    mineBack: putBack(m, h),
    theirsBack: theirs === 'log' && !!h && placeOf(h) !== 'log' && (X.s === h.s || X.s === h.gs),
    /* Two copies of the session one workout lately became, both changed (decide joins only then): a set ticked late on
       the phone behind and an edit of the saved session on the other are joined against the workout as last agreed,
       so neither is lost; a field both changed goes by the copies' versions (joinSession). */
    join: mineLive && !!m && m.kind === 'session' && !!baseFor(W, m.id) && !!g.body
  });
}

/* ---------- the workout (the row draft/draft) ---------- */

/** What becomes of the workout when the account's copy `T` meets this phone's `M`, against the copy agreed `A`. */
interface DraftWay {
  draft: DraftLike | null;
  push: boolean;
  held: { id: string; copy: DraftLike | null } | null;
  join: { copy: DraftLike; agreed: DraftLike | null } | null;
  lost: { copy: DraftLike; now: DraftLike | null; agreed: DraftLike | null } | null;
}
/** A workout as it was before any set of it was ticked: the base two copies are joined against when no copy was agreed. */
function unticked(d: DraftLike): DraftLike {
  const c = draftCopy(d) || d;
  return { ...c, ex: c.ex.map(b => ({ ...b, sets: b.sets.map(x => ({ ...x, done: false })) })) };
}
/** Whether a session of workout `id`'s id was saved: in the log, or in Recently deleted since. */
const finishedAs = (id: string): boolean =>
  state.sessions.some(s => s.id === id) || state.trash.some(t => t.kind === 'session' && t.id === id);
const sameDraft = (a: DraftLike | null | undefined, b: DraftLike | null | undefined): boolean =>
  canon(a || null) === canon(b || null);
/** The table of design 3.6: one workout open on two phones joins set by set; closed stays closed; a workout closed
    and saved elsewhere takes this copy's changes into its session; a workout that follows the other opens; a
    different workout, neither following the other, is kept on this phone (held), and let go once it is no longer open
    here. The one place the workout is decided: every path that meets the account's workout comes here. */
function draftWay(A: DraftLike | null, M: DraftLike | null, T: DraftLike | null, W: Now): DraftWay {
  const way = (d: DraftLike | null, push: boolean, more: Partial<DraftWay> = {}): DraftWay => ({
    draft: d,
    push,
    held: W.held,
    join: null,
    lost: null,
    ...more
  });
  /* A workout this phone kept apart is no longer the one open here (finished, discarded, or another started, whenever
     the tap came): the account's workout was never this phone's to close. The hold is let go: with none open here the
     account's opens here, and one opened since meets the account's as a workout new here does. */
  if (W.held && (!M || M.id !== W.held.id))
    return M ? draftWay(null, M, T, { ...W, held: null }) : way(T, false, { held: null });
  /* This phone's workout was finished elsewhere (a session of its id is in the log, or was and is in Recently deleted
     since): every change this copy holds joins that session, and the account's workout opens here. */
  if (M && !M.editingId && finishedAs(M.id) && (!T || T.id !== M.id)) {
    const agreed = W.held && W.held.id === M.id ? W.held.copy : A && A.id === M.id ? A : null;
    return way(T, false, { held: null, join: { copy: M, agreed } });
  }
  // A workout kept here while the account holds another.
  if (W.held && M && W.held.id === M.id) {
    if (T && T.id === M.id)
      return way(W.held.copy ? mergeWorkout(W.held.copy, M, T, false, { conflicts: 0 }) : M, true, { held: null });
    return way(M, false);
  }
  if (sameDraft(M, A)) return way(T, false, { held: null });
  if (!M) {
    // Closed here (Finish or Discard) while the same workout was ticked on elsewhere: closed stays closed, its late sets kept.
    if (A && T && T.id === A.id && !T.editingId) return way(null, true, { lost: { copy: T, now: null, agreed: A } });
    return way(T, false);
  }
  if (!T) {
    // Closed elsewhere: this copy joins the session saved there, every change it holds, or its sets are saved alone.
    if (A && M.id === A.id) return way(null, false, { join: { copy: M, agreed: A } });
    return way(M, true);
  }
  if (M.id === T.id) {
    if (M.editingId || T.editingId) return way(M, true);
    /* One workout open on both, joined set by set against the copy agreed; with none agreed (this phone's first write
       of it got no answer), against the workout with nothing ticked, so every set ticked on either phone stays. */
    if (A && A.id === M.id) return way(mergeWorkout(A, M, T, false, { conflicts: 0 }), true);
    // With no copy agreed, the workout's own fields are this phone's, which writes over the account's.
    return way({ ...M, ex: mergeWorkout(unticked(M), M, T, false, { conflicts: 0 }).ex }, true);
  }
  if (A && M.id === A.id && T.follows === A.id) return way(T, false, { lost: { copy: M, now: T, agreed: A } });
  // The account's workout is one this phone finished (it follows that one, or its session is here): this phone's
  // stays, and the account's late sets join the session it became.
  if (T.follows !== M.id && (M.follows === T.id || (!T.editingId && finishedAs(T.id))))
    return way(M, true, { lost: { copy: T, now: M, agreed: A && A.id === T.id ? A : null } });
  return way(M, false, { held: { id: M.id, copy: A && A.id === M.id ? A : null } });
}
/** Joins a workout closed elsewhere into the session it became, every change the copy holds against the copy agreed (a set, the date, a note), or, with no such session (it was discarded there), saves its ticked sets as a session of their own (keepLost). What it did, for the message. */
const joinClosed = (copy: DraftLike, agreed: DraftLike | null): Kept =>
  keepLost(copy, null, agreed, false, false, true);

/* ---------- one sync ---------- */

/** What one sync said, for one message at its end: the clashes, what became of another device's copy of a workout
    kept here, this phone's workout closed elsewhere (and whether sets done here joined it), and a workout held here. */
interface Said {
  clashes: number;
  kept: Kept;
  mine: { prev: DraftLike; sets: Kept } | null;
  held: boolean;
}

/** Runs one sync of an account whose rows decide, in the sync's own queue. A failure is handled as the documents' sync handles one. */
export async function rowSync(): Promise<void> {
  const R = cloud.db && cloud.db.rows;
  const C = ctxNow();
  const S = ctx;
  const acct = cloud.uid;
  if (!R || !C || !S || !acct || !cloud.on) return;
  if (navigator.onLine === false) {
    S.status('offline');
    return;
  }
  if (editsPending()) trackEdits();
  S.status('connecting');
  try {
    const began = Date.now();
    await oneTab(() => syncOnce(R, acct, C.ep()));
    counted().ms = Date.now() - began;
  } catch (e) {
    log('rows-sync', e);
    if (/rows_limit/.test(said(e)))
      S.status('offline', 'Your account is full. Export a backup and delete old demo data.');
    else S.fail(e);
  }
}
/** An error's words. */
const said = (e: unknown): string => {
  const m = rec(e)?.['message'];
  return typeof m === 'string' ? m : String(e);
};
/** Runs `fn` while this tab holds the rows' lock, waiting at most LOCK_MS for another tab's: a tab frozen in the
    background with the lock never stops this one from saving, which is safe because the notes and the log are read
    as stored, and another tab's save is merged in before the log is written. */
async function oneTab(fn: () => Promise<void>): Promise<void> {
  const L = typeof navigator !== 'undefined' ? navigator.locks : undefined;
  if (!L || typeof L.request !== 'function' || typeof AbortController === 'undefined') return fn();
  const stop = new AbortController();
  const t = setTimeout(() => {
    stop.abort();
  }, LOCK_MS);
  let ran = false;
  try {
    await L.request(ROWS_LOCK + '.sync', { signal: stop.signal }, async () => {
      clearTimeout(t);
      ran = true;
      await fn();
    });
  } catch (e) {
    clearTimeout(t);
    if (ran || rec(e)?.['name'] !== 'AbortError') throw e;
    // Waited long enough for another tab: this one syncs without the lock.
    log('rows-lock', e);
    await fn();
  }
}
/* A pass decides on the log as stored. A save another tab made since this one read the log is merged in first, with
   that tab's edit time of each record it took in; what keeps that save is this tab's own save, which merges it in again
   before it writes (saveNow). Where the other tab's documents are still being read from the database, or this tab
   cannot reach its log (storage.ts logLost), this tab's log lacks what the other tab saved: a pass deciding on it
   would send the other tab's new records as deleted and its corrections as older copies, so it decides and sends
   nothing, and runs again once the read is in (the merge saves, and a save syncs). A pass on the notes of log `ep` stops
   too where the notes moved to a later log meanwhile (another tab signed out, or in): the save just merged in may be
   that tab's emptied log, which those notes would read as every record deleted (the sync then takes the notes as
   stored, sync.ts notesMoved). */
/** Merges in another tab's save not yet heard (above); false where this tab does not hold the log as stored, or the notes of log `ep` are no longer the phone's, and the pass must stop. */
function otherTab(ep?: number): boolean {
  if (device.away) return false;
  const other = storedElsewhere();
  if (other === 'reading') return false;
  if (other && ctx) ctx.mergeStored(other);
  return ep === undefined || (notesEpNow() === ep && storedEp() <= ep);
}
/** What the rows' sync did today on this phone, for "Copy Diagnostics" (V's numbers, the design's part 2, 11): its
    reads and writes and their sizes in characters, and how long its last pass took, in milliseconds. */
interface Counted {
  day: string;
  pulls: number;
  pullBytes: number;
  pushes: number;
  pushBytes: number;
  ms: number;
}
let tally: Counted | null = null;
/** Today's tally, begun again each day. */
function counted(): Counted {
  const day = today();
  if (!tally || tally.day !== day) tally = { day, pulls: 0, pullBytes: 0, pushes: 0, pushBytes: 0, ms: 0 };
  return tally;
}
/** The rows' numbers for "Copy Diagnostics": today's tally and the sizes of the two keys the rows keep on the phone. */
export function rowsNumbers(): Counted & { table: number; small: number } {
  return { ...counted(), table: (rowsStored() || '').length, small: (nowStored() || '').length };
}
/** Switch back's write of the log over every document, through the document sync (writeBack, sync.ts): true once every one is written. */
export async function writeDocsBack(): Promise<boolean> {
  return ctx ? ctx.writeBack() : false;
}
/** One sync, on the notes and the log as stored. What it found is said however it ends: done, crossing back to the
    documents, or stopped part way. */
async function syncOnce(R: CloudRows, acct: string, ep: number): Promise<void> {
  const S = ctx;
  if (!S) return;
  const sd: Said = { clashes: 0, kept: null, mine: null, held: false };
  try {
    await passOnce(R, acct, ep, S, sd);
  } finally {
    sayFound(sd);
  }
}
/** The pass of one sync (above), noting what it finds in `sd`. */
async function passOnce(R: CloudRows, acct: string, ep: number, S: SyncCtx, sd: Said): Promise<void> {
  if (!otherTab(ep)) return;
  const { N } = notesFor(acct, ep);
  const W = nowFor(acct, ep);
  // A table not written after a read reads those rows again.
  if (W.n < N.n) N.n = W.n;
  if (!W.crossed) {
    const c = await cross(R, N, W, sd);
    // Another tab crossed while this one read (above cross): this pass reads the rows on the notes that tab left.
    if (c === 'elsewhere') return passOnce(R, acct, ep, S, sd);
    if (!c) return;
  }
  for (let round = 0; round < DRAFT_TRIES; round++) {
    // A workout kept here and closed since is let go first, so the account's workout is decided as the one open here.
    releaseHeld(W, sd);
    const got = await pullSince(R, N.n);
    if (!got) {
      turnOff(NO_TABLE);
      return;
    }
    /* The account asks for a newer build: this phone has stopped and says so, and nothing read is taken or sent. */
    if (blockedNow()) return;
    if (editsPending()) trackEdits();
    // Read before what was read is taken: a tab behind takes nothing, and the rows are read again by the next pass.
    if (!otherTab(ep)) return;
    const from = N.n;
    takeRows(N, W, got.rows, sd);
    /* A write sent before this read began that it did not bring has not reached the account yet, or another phone's
       write has replaced it since, which the rule just decided. It may still land, so it is superseded: sent again
       as the log holds the record now, later than it. The workout's row needs none: a late write of it is refused
       once the row has moved on (`over_t`). */
    for (const k in W.out) {
      const o = W.out[k];
      if (!o || (o.n ?? 0) > from) continue;
      if (k === DRAFT_KEY) delete W.out[k];
      else o.lost = true;
    }
    N.n = Math.max(N.n, got.top);
    W.n = N.n;
    // Another phone switched the account back to its documents: what was read is taken, nothing more sent here, and this
    // phone crosses back to the documents (5.2), whose send then writes what it holds beyond them.
    if (!rowsDecide()) {
      writeAll(N, W);
      await crossBackNow();
      return;
    }
    writeAll(N, W);
    // The same just before a send: what is sent is worked out from the log, which must be the log as stored.
    if (!otherTab(ep)) return;
    const again = await sendOut(R, N, W, sd);
    // The notes moved while it was on its way (above sendOut): the pass stops, and says nothing of the account.
    if (!otherTab(ep)) return;
    writeAll(N, W);
    if (!again) break;
  }
  // Learnt from a write's answer: crossed back the same way.
  if (!rowsDecide()) {
    await crossBackNow();
    return;
  }
  await dailyCheck(R, N);
  writeAll(N, W);
  cloud.last = Date.now();
  S.status('synced');
}
/** Says what a pass found: edits made on two phones, a copy kept here, this phone's workout closed elsewhere, and a
    workout kept here while another is open. */
function sayFound(sd: Said): void {
  conflictNote({ conflicts: sd.clashes });
  if (sd.kept) lostNote(sd.kept);
  if (sd.mine) draftNote(sd.mine.prev, sd.mine.sets ?? undefined);
  if (sd.held && !heldSaid) {
    heldSaid = true;
    fx.toast('A workout is open on another device. This one saves when you finish.');
  }
}
/** Lets go of a workout kept here once it is no longer open (finished, its session sent alone, or discarded): the
    account's workout is then taken as on any second phone, and the account's row is never written over by its close.
    Another workout open here by then (the next one, started before a sync) is decided against the account's by the
    table, as any workout here is: so it is kept here too while the account holds the other phone's. */
function releaseHeld(W: Now, sd: Said): void {
  if (!W.held) return;
  const M = state.draft;
  if (M && M.id === W.held.id) return;
  const T = W.draft ? W.draft.copy : null;
  const was = state;
  goWay(T, T, W, sd);
  if (state === was) return;
  if (writeTakenIn()) seenAsIs();
  fx.rerenderKeepScroll();
}
/** Writes the table, then the small key, only while the log's own save succeeds (the log is written before either). */
function writeAll(N: Notes, W: Now): void {
  if (!logOnPhone()) return;
  notesOut(N);
  nowOut(W);
}
/** The list of the log a row's kind is kept in ('' for the core values), as Undo's steps name a record. */
const listOfKind = new Map<string, string>([
  ...Object.entries(KIND).map(([l, k]): [string, string] => [k, l]),
  ['setting', 'settings'],
  ['core', '']
]);
/** Notes, for Undo, that this phone's copy of record `k` replaced another phone's copy (`body`): the step that changed the record from the copy agreed (checksum `agreed`) goes back to the other phone's copy. */
function lostOf(lost: Lost[], k: string, agreed: string, body: string | null | undefined): void {
  const cut = k.indexOf('/');
  const list = listOfKind.get(k.slice(0, cut));
  if (list === undefined || !agreed || body == null) return;
  let copy: unknown;
  try {
    copy = parseJson(body);
  } catch (e) {
    // A copy that cannot be read is none to go back to: Undo goes back to the copy this phone held.
    log('rows-copy', e);
    return;
  }
  lost.push({ key: list + '/' + k.slice(cut + 1), base: undefined, copy, is: v => sumOf(bodyOf(v)) === agreed });
}
/** Takes the rows read in: this phone's own writes first, then each other row decided by the rule against what this
    phone changed, all of it put into the log in one change, decided against the log as it is then. */
function takeRows(N: Notes, W: Now, rows: ReadonlyMap<string, Got>, sd: Said): void {
  if (!rows.size) return;
  // The other tab's log merged in, and its notes with it (above notesJoined).
  otherTab();
  notesJoined(N);
  const mine = mineNow();
  const takes: Taken[] = [];
  const lost: Lost[] = [];
  const joins: [string, number][] = [];
  const kept: [string, number, number][] = [];
  let order: Record<string, string[]> | null = null;
  let draftRow: Got | null = null;
  let photo: Got | null = null;
  for (const g of rows.values()) {
    const h = N.rows[g.k];
    const X = heldAfter(g.X, h);
    /* A row read before the copy its note holds: the read was on its way while the other tab's pass wrote and noted a
       later one (notesJoined). Decided, that older copy was taken over the lifter's change since, a deletion or a
       setting; the account holds the later copy, read by a later pass. */
    if (h && heldLater(h, X)) continue;
    const o = W.out[g.k];
    // This phone's own write, its answer lost: the note it makes, before anything is decided.
    if (o && o.t === X.t && o.dev === X.dev && o.a === X.a && o.place === placeOf(X) && o.s === X.s) {
      N.rows[g.k] = X;
      // Landed after it was superseded: the record is still sent as the log holds it now, later than that write.
      if (o.lost) continue;
      delete W.out[g.k];
      if (g.k === DRAFT_KEY) agree(W, { t: o.t, dev: o.dev, a: o.a }, o.copy ?? null);
      continue;
    }
    const m = mine.get(g.k);
    if (h && sameHeld(h, X)) {
      takeMoment(g, m, X, takes);
      continue;
    }
    if (g.k === DRAFT_KEY) {
      draftRow = g;
      continue;
    }
    if (g.k === PHOTO_KEY) {
      photo = g;
      continue;
    }
    if (!MIRRORED.has(g.kind)) {
      N.rows[g.k] = X;
      continue;
    }
    const d = rule(m, h, g, W);
    if (d.v === 'same') takeMoment(g, m, X, takes);
    if (d.v === 'keep') kept.push([g.k, lifterOf(m, h).t, X.t]);
    N.rows[g.k] = X;
    if (d.v === 'join') {
      const stat = { conflicts: 0 };
      const theirsLater = later({ t: X.t, dev: X.dev, a: X.a }, { t: lifterOf(m, h).t, dev: cloud.devId || '', a: 0 });
      const joined = joinSession(g, baseFor(W, g.id), theirsLater, stat);
      if (joined) {
        takes.push(joined);
        joins.push([g.k, Math.max(X.t, lifterOf(m, h).t)]);
        // A field both changed is an edit made on two phones, said; where this phone's won, Undo goes back to the other's.
        sd.clashes += stat.conflicts;
        if (stat.conflicts && !theirsLater && h) lostOf(lost, g.k, h.s, g.body);
      }
      continue;
    }
    if (d.clash) sd.clashes++;
    // This phone's edit kept over another phone's: Undo of it goes back to that copy, not past it.
    if (d.v === 'keep' && d.clash && h) lostOf(lost, g.k, h.s, g.body);
    if (d.v !== 'take') continue;
    if (g.k === ORDER_KEY) {
      order = orderIn(g.body ? parseJson(g.body) : null);
      continue;
    }
    const t = takenOf(g);
    if (t) takes.push(t);
  }
  if (takes.length || order) setState(withTaken(state, takes, order));
  timesAsRows(N, [...rows.keys()]);
  // A copy joined here is this phone's change: sent as the later one, just past both copies it joined.
  for (const [k, over] of joins) stamp(k, over);
  for (const [k, t, over] of kept) keptOver(k, t, over);
  undoKeeps(lost);
  if (photo) takePhoto(N, photo);
  if (draftRow) takeDraft(N, W, draftRow, sd);
  if (!writeTakenIn()) return;
  seenAsIs();
  saveMeta();
  fx.rerenderKeepScroll();
}
/* The moment of a deletion is the app's own (merge.ts deletedAt): two phones that delete one record unseen each date it,
   and the account keeps one mark of the two (its join, SUPABASE.md Part 8). A copy in Recently deleted that is the
   row's, dated apart, takes the account's moment, so every phone orders Recently deleted alike; nothing else of it
   changes, and no one edited it. */
/** Adds to `takes` the account's row `g` (its note `X`) where this phone's copy `m` is the row's in Recently deleted at another moment (above). */
function takeMoment(g: Got, m: Mine | undefined, X: Held, takes: Taken[]): void {
  if (!m || m.place !== 'trash' || placeOf(X) !== 'trash' || m.s !== X.s) return;
  if (X.day !== (m.day || '') || X.clash !== !!m.clash) return;
  const at = ansNum(g.X['gone_t']);
  if (!(at > 0) || at === m.gone) return;
  const t = takenOf(g);
  if (t) takes.push(t);
}
/** The session two phones made of one workout, joined: every set ticked on either, the agreed workout its base, and a
    field both changed taken from the later copy (`theirsLater`), each such field counted in `stat`. */
function joinSession(g: Got, last: DraftLike | null, theirsLater: boolean, stat: { conflicts: number }): Taken | null {
  const have = state.sessions.find(s => s.id === g.id);
  if (!have || g.body == null) return null;
  let theirs: unknown;
  try {
    theirs = parseJson(g.body);
  } catch (e) {
    // The account's copy cannot be read: this phone's stands, and is sent.
    log('rows-copy', e);
    return null;
  }
  const T = normalize({ sessions: [theirs] }).sessions[0];
  if (!T) return null;
  const base = last && last.id === g.id ? draftSession(last, true) : null;
  const joined = mergeSession(base, have, T, theirsLater, stat);
  return { kind: 'session', id: g.id, place: 'log', data: joined, day: '', clash: false };
}
/** The one rule for a record's time once rows are read (`keys`): a record the log holds as its row says takes the
    row's time, on every phone that holds it, so an edit made here after it is the later (laterThanSeen); a record
    this phone keeps of its own (its change, a join, a first sign-in's) keeps its own time. */
function timesAsRows(N: Notes, keys: readonly string[]): void {
  const mine = mineNow();
  for (const k of keys) {
    const m = mine.get(k),
      h = N.rows[k];
    if (!m || !m.rk || !h || h.t <= 0 || !MIRRORED.has(m.kind) || !inStep(m, h)) continue;
    (cloud.recAt[m.doc] ??= {})[m.rk] = h.t;
  }
}
/** The profile photo the account holds, taken where this phone holds no change of it still to send, or where the account's is later. */
function takePhoto(N: Notes, g: Got): void {
  const X = heldAfter(g.X, N.rows[g.k]);
  N.rows[g.k] = X;
  const pn = photoNote();
  if (photoPending() && pn && pn.et > X.t) return;
  let url: unknown = null;
  try {
    url = g.body ? parseJson(g.body) : null;
  } catch (e) {
    // A copy that is not JSON: the photo here stands.
    log('rows-copy', e);
    return;
  }
  photoTake(typeof url === 'string' ? url : null, X.t, cloud.uid || '');
}
/** The account's workout, through the table of design 3.6. */
function takeDraft(N: Notes, W: Now, g: Got, sd: Said): void {
  const X = heldAfter(g.X, N.rows[g.k]);
  let T: DraftLike | null = null;
  try {
    T = draftCopy(g.body ? parseJson(g.body) : null);
  } catch (e) {
    // A copy that is not JSON is read as no workout open on the account; this phone's stands and is written over it.
    log('rows-copy', e);
  }
  const A = W.draft ? W.draft.copy : null;
  N.rows[g.k] = X;
  goWay(A, T, W, sd);
  agree(W, { t: X.t, dev: X.dev, a: X.a }, T);
}
/** Puts what the table decides for the workout into the log, and notes what is to be said of it. */
function goWay(A: DraftLike | null, T: DraftLike | null, W: Now, sd: Said): void {
  const M = draftCopy(state.draft);
  const d = draftWay(A, M, T, W);
  if (d.held && !W.held) sd.held = true;
  W.held = d.held;
  if (!sameDraft(d.draft, M)) setState(normalize({ ...state, draft: draftCopy(d.draft) }));
  /* A copy that lost is kept only for what it holds that the copy agreed lacks (changedSince): a load being typed, or
     nothing done at all, never brings back a workout discarded on the phone it was done on. */
  if (d.join) {
    const k = changedSince(d.join.copy, d.join.agreed) ? joinClosed(d.join.copy, d.join.agreed) : null;
    sd.mine = { prev: d.join.copy, sets: k };
  } else if (M && !d.held && (!d.draft || d.draft.id !== M.id) && !d.lost) sd.mine = { prev: M, sets: null };
  if (d.lost && changedSince(d.lost.copy, d.lost.agreed))
    sd.kept = keepLost(d.lost.copy, d.lost.now, d.lost.agreed, false, false, true) || sd.kept;
}

/* ---------- sending ---------- */

/** Every difference between the log and the notes, as rows to send: a closed workout's session and the workout's row
    first, so Finish's two rows go in one write the account takes whole, then the rest. */
function rowsToSend(N: Notes, W: Now): RowIn[] {
  const mine = mineNow();
  const keys = new Set<string>(mine.keys());
  for (const k in N.rows) if (MIRRORED.has(k.slice(0, k.indexOf('/')))) keys.add(k);
  // A write superseded is sent again even where neither the log nor the notes hold its record (one added, then taken back).
  for (const k in W.out) if (W.out[k]?.lost) keys.add(k);
  const out: RowIn[] = [];
  for (const k of keys) {
    const m = mine.get(k),
      h = N.rows[k];
    const lost = W.out[k]?.lost ? W.out[k] : undefined;
    if (inStep(m, h) && !lost) continue;
    // The photo goes while this phone holds a change of it to send, or where the account holds none.
    if (k === PHOTO_KEY && !photoPending() && h && !lost) continue;
    const r = rowOut(k, m, h, lost);
    if (r) out.push(r);
  }
  const d = draftOut(N, W);
  if (!d) return out;
  const closed = d.body === 'null' && W.draft && W.draft.copy ? keyOf('session', W.draft.copy.id) : '';
  const first = out.filter(r => keyOf(r.kind, r.id) === closed);
  return [...first, d, ...out.filter(r => keyOf(r.kind, r.id) !== closed)];
}
/** The workout's row, when the log's workout differs from the copy agreed and this phone keeps none of its own apart: written over the copy read. */
function draftOut(N: Notes, W: Now): RowIn | null {
  const M = draftCopy(state.draft);
  // Kept apart, or a hold the table lets go at the next read (above): the account's workout is not this phone's to write.
  if (W.held) return null;
  const A = W.draft ? W.draft.copy : null;
  const h = N.rows[DRAFT_KEY];
  if (sameDraft(M, A) && (h || !M)) return null;
  return {
    kind: 'draft',
    id: 'draft',
    body: M ? bodyOf(M) : 'null',
    t: Math.max(cloud.editAt['draft'] || 0, h ? h.t + 1 : 1, laterThanSeen(0)),
    dev: cloud.devId || '',
    a: 0,
    ...(h ? { over_t: h.t, over_dev: h.dev } : {})
  };
}
/** Sends what is left, in writes of WRITE_ROWS and WRITE_BYTES at most, and takes each answer in; true when another
    round is needed: a copy the account kept against this phone's, or the workout written elsewhere first. */
async function sendOut(R: CloudRows, N: Notes, W: Now, sd: Said): Promise<boolean> {
  const rows = rowsToSend(N, W);
  if (!rows.length) return false;
  if (ctx) ctx.status('saving');
  let at = 0,
    again = false;
  while (at < rows.length) {
    const part: RowIn[] = [];
    let bytes = 0;
    while (at < rows.length && part.length < WRITE_ROWS) {
      const r = rows[at];
      if (!r) break;
      const size = r.body ? r.body.length : 0;
      if (part.length && bytes + size > WRITE_BYTES) break;
      part.push(r);
      bytes += size;
      at++;
    }
    // Each write's version is kept before it goes, so a row read later with it is known as this phone's own.
    const was = new Map(part.map(r => [keyOf(r.kind, r.id), W.out[keyOf(r.kind, r.id)]]));
    for (const r of part) W.out[keyOf(r.kind, r.id)] = outOf(r, N.n);
    nowOut(W);
    let ans: Rec | null;
    try {
      ans = rec(await soon(R.push(part)));
      const c = counted();
      c.pushes++;
      c.pushBytes += JSON.stringify(part).length;
    } catch (e) {
      /* The workout's row was written elsewhere first, and the write refused whole: read again, merged, written again.
         Nothing of it reached the account, so each write it would have replaced still waits for its answer as it was,
         a write superseded with them, and is sent again. */
      if (!/rows_draft_(stale|time)/.test(said(e))) throw e;
      for (const [k, o] of was)
        if (o) W.out[k] = o;
        else delete W.out[k];
      nowOut(W);
      return true;
    }
    if (!ans) {
      turnOff(NO_TABLE);
      return false;
    }
    /* The notes moved to another log while this write was on its way (the other tab signed out, or in; above otherTab):
       its answer is taken in against none of them. Taken in, the account's copy went into the log that tab emptied or
       read anew: a session back on a phone signed out, or a deletion made there undone. */
    if (!otherTab(N.ep)) return false;
    layoutTaken(ans['layout']);
    if (!rowsDecide()) {
      nowOut(W);
      return false;
    }
    again = answers(N, W, part, ans, sd) || again;
  }
  return again;
}
/** A write as it is kept until its answer comes: its version, where it says the record is, its copy's checksum, and for the workout its copy. */
function outOf(r: RowIn, n: number): Out {
  const place =
    r.gone_saw != null && r.gone_saw === r.t && r.gone_saw_dev === r.dev ? (r.gone_good ? 'good' : 'trash') : 'log';
  const o: Out = { t: r.t, dev: r.dev, a: r.a, place, s: r.body == null ? '' : sumOf(r.body), n };
  if (r.kind === 'draft') o.copy = draftCopy(r.body ? parseJson(r.body) : null);
  return o;
}
/** Takes a push's answer in. A row taken as sent is in step; where it replaced a copy this phone had not seen and
    this phone's was only put back (a restore, an Undo), the replaced copy is the edit and wins: it is taken and sent
    again as the later one, else the clash is said here. A row the account kept as its own goes through the rule, as
    a row read in does. True when another round is needed. */
function answers(N: Notes, W: Now, sent: readonly RowIn[], ans: Rec, sd: Said): boolean {
  let again = false;
  const kept = new Map<string, Got>();
  const back: Taken[] = [];
  const overs: [string, number][] = [];
  const lost: Lost[] = [];
  const mine = mineNow();
  for (const x of arr(ans['rows']) || []) {
    const g = gotOf(x);
    if (!g) continue;
    const r = sent.find(q => q.kind === g.kind && q.id === g.id);
    const was = N.rows[g.k];
    delete W.out[g.k];
    /* The account holds another copy than the one sent (a later one it kept, whatever it took of this write's mark):
       decided by the rule against this phone's change, which the note still names, as a row read in is. */
    if (g.X['took'] !== true || g.body !== undefined) {
      if (g.body !== undefined) kept.set(g.k, g);
      else N.rows[g.k] = heldAfter(g.X, was);
      again = true;
      continue;
    }
    const X = heldAfter(g.X, was);
    N.rows[g.k] = X;
    if (r && r.body !== null && X.s && sumOf(r.body) !== X.s && X.t === r.t && X.dev === r.dev && X.a === r.a)
      found(N, g.k, 'the account holds another checksum than the copy sent', sumOf(r.body), X.s);
    if (g.k === DRAFT_KEY && r) {
      agree(W, { t: r.t, dev: r.dev, a: r.a }, draftCopy(r.body ? parseJson(r.body) : null));
    }
    if (g.k === PHOTO_KEY && r) photoSent(r.t, cloud.uid || '');
    const wb = g.X['was_body'];
    if (typeof wb !== 'string' || !r) continue;
    /* The account took this write over a copy this phone had not seen: the two decided by the one rule, the copy
       replaced as the account's and the note as the copy both last agreed, as a row read in is. A copy the rule takes
       or joins is sent again over this write, just past it. */
    const prev = replaced(g, wb);
    const m = mine.get(g.k);
    const d = rule(m, was, prev, W);
    const P = heldAfter(prev.X, was);
    if (d.v === 'take' || d.v === 'join') {
      const stat = { conflicts: 0 };
      const theirsLater = later(
        { t: P.t, dev: P.dev, a: P.a },
        { t: lifterOf(m, was).t, dev: cloud.devId || '', a: 0 }
      );
      const t = d.v === 'join' ? joinSession(prev, baseFor(W, g.id), theirsLater, stat) : takenOf(prev);
      if (t) {
        back.push(t);
        overs.push([g.k, X.t]);
        again = true;
      }
      sd.clashes += stat.conflicts;
      if (stat.conflicts && !theirsLater && was) lostOf(lost, g.k, was.s, wb);
    } else if (d.clash) {
      sd.clashes++;
      // This phone's copy replaced one it had not seen: Undo of it goes back to that copy.
      if (was) lostOf(lost, g.k, was.s, wb);
    }
  }
  undoKeeps(lost);
  if (back.length) {
    setState(withTaken(state, back, null));
    // The edit given back is sent over this phone's own write of the copy it replaced.
    for (const [k, over] of overs) keptOver(k, 0, over);
    saveMeta();
    if (writeTakenIn()) seenAsIs();
  }
  if (kept.size) takeRows(N, W, kept, sd);
  return again;
}

/** The copy a write replaced, as the account's answer names it (`was_body` and its version), read as a row: in the
    log, or in Recently deleted where it was not live, dated today, since the answer names no day. */
function replaced(g: Got, body: string): Got {
  const X: Rec = { t: g.X['was_t'], dev: g.X['was_dev'], a: g.X['was_a'], sum: g.X['was_sum'] };
  if (g.X['was_live'] === false)
    Object.assign(X, {
      gone_saw: X['t'],
      gone_saw_dev: X['dev'],
      gone_good: false,
      gone_day: today(),
      gone_clash: false
    });
  return { ...g, body, X };
}

/* ---------- crossing from the documents, and a first read ---------- */

/** The fingerprint of a record's copy, as a document's base keeps it. */
const fp = (x: unknown): string => Hx(x);
/** A record as a side of a crossing reads it: where it is and its copy's fingerprint. */
interface Side {
  place: 'log' | 'trash' | 'good';
  f: string;
  t: number;
}
/** The document notes' base of every record: what this phone and the account last agreed by the documents. */
function baseSides(): Map<string, Side> {
  const out = new Map<string, Side>();
  for (const id in cloud.meta) {
    const b = cloud.meta[id]?.b;
    if (!b) continue;
    for (const l in b.a || {}) {
      const kind = KIND[l];
      const ids = (b.a || {})[l] || {};
      if (kind) for (const x in ids) out.set(keyOf(kind, x), { place: 'log', f: ids[x] || '', t: 0 });
    }
    for (const k in b.s || {}) out.set(keyOf('setting', k), { place: 'log', f: (b.s || {})[k] || '', t: 0 });
    for (const k in b.f || {})
      if (k !== 'version') out.set(keyOf('core', k), { place: 'log', f: (b.f || {})[k] || '', t: 0 });
  }
  // Recently deleted's entries by the entry's own fingerprint, as the core document's base keeps them.
  const tr = cloud.meta['core']?.b?.a?.['trash'] || {};
  const entries = new Map(state.trash.map(e => [e.id, e]));
  for (const id in tr) {
    const e = entries.get(id);
    // A base an earlier build saved of this phone's own entry, unchanged since, reads as the entry's (merge.ts namesBase).
    const f = e && namesBase(tr[id], e) ? fp(e) : tr[id] || '';
    for (const k of e ? [e.kind] : TRASH_KINDS)
      if (!out.has(keyOf(k, id))) out.set(keyOf(k, id), { place: 'trash', f, t: 0 });
  }
  return out;
}
/** The kinds an entry of Recently deleted can be. */
const TRASH_KINDS: readonly string[] = ['session', 'cardio', 'routine'];
/** This phone's log as sides of a crossing, each record with its time. */
function copySides(): Map<string, Side> {
  const out = new Map<string, Side>();
  const S: Rec = state;
  for (const l of Object.keys(KIND)) {
    const kind = KIND[l];
    for (const x of arr(S[l]) || []) {
      const R = rec(x);
      if (R && kind && typeof R['id'] === 'string') out.set(keyOf(kind, R['id']), { place: 'log', f: fp(R), t: 0 });
    }
  }
  for (const e of state.trash) {
    const k = keyOf(e.kind, e.id);
    if (!out.has(k)) out.set(k, { place: 'trash', f: fp(e), t: 0 });
  }
  const set = rec(state.settings) || {};
  for (const k in set) out.set(keyOf('setting', k), { place: 'log', f: fp(set[k]), t: 0 });
  for (const k of ['activeRoutineId', 'deloadWeek']) out.set(keyOf('core', k), { place: 'log', f: fp(S[k]), t: 0 });
  const ch = chunksOf(state);
  for (const id in ch)
    if (id !== 'draft')
      for (const m of recsOf(id, ch[id] || {})) {
        const s = out.get(keyOf(m.kind, m.id));
        if (s) s.t = timeOf(m);
      }
  return out;
}
/** A row as a side of a crossing: where it is and its copy's fingerprint (a copy in Recently deleted by its entry, as a document keeps it). */
function rowSide(g: Got): Side | null {
  const t = takenOf(g);
  if (!t) return null;
  const at = ansNum(g.X['t']);
  if (t.place === 'good') return { place: 'good', f: '', t: at };
  if (t.place === 'trash')
    return {
      place: 'trash',
      f: fp({ id: t.id, kind: t.kind, date: t.day, data: t.data, ...(t.clash ? { clash: true } : {}) }),
      t: at
    };
  return { place: 'log', f: fp(t.data), t: at };
}
/** Whether two sides say the same of a record: both nowhere, or the same place and copy. */
const sameSide = (x: Side | undefined, y: Side | undefined): boolean => {
  const xn = !x || x.place === 'good',
    yn = !y || y.place === 'good';
  if (xn || yn) return xn === yn;
  return !!x && !!y && x.place === y.place && x.f === y.f;
};
/** Crosses once from the documents to the rows (design 4.4, use 1): every row read, and each record decided by its
    place and copy against the document notes' base, never a document at a time. Unchanged here: the rows stand.
    Changed here only: this phone's change is sent. Changed on both: the later edit, said; one side deleted, kept;
    the same on both, nothing. A record this phone shows nowhere that it held at the base goes to Recently deleted,
    never deleted for good; one the account holds no row of is sent. A phone with no document notes for the account
    (a first sign-in) joins its own log with the account's by a first sign-in's rules; an empty phone takes the
    account's. False when the account has no rows table. */
async function cross(R: CloudRows, N: Notes, W: Now, sd: Said): Promise<boolean | 'elsewhere'> {
  let got = await pullSince(R, 0);
  if (!got) {
    turnOff(NO_TABLE);
    return false;
  }
  // The documents, as the switch left them, read once: what the look crosses, and what this phone's crossing reads its copies against.
  const docs = await docsRead();
  if (!docs) return false;
  // First what reached the documents just before the switch without reaching the rows: it crosses before anything is taken from them.
  if (await oneLook(R, got.rows, docs)) got = await pullSince(R, 0);
  if (!got) return false;
  if (editsPending()) trackEdits();
  if (!otherTab(W.ep)) return false;
  /* Another tab of this phone crossed while these reads were on their way (a pass waits at most LOCK_MS for another
     tab's lock): its crossing stands. Crossed again here, the rows read before that tab's first changes reached them
     were taken over those changes, which this tab's log already held from that tab's save. */
  if (crossedStored(W.acct, W.ep)) return 'elsewhere';
  // What this phone last knew of each row (the first phase wrote them beside its documents): read by the crossing below.
  const seen = N.rows;
  N.rows = {};
  N.wait = {};
  const takes: Taken[] = [];
  let order: Record<string, string[]> | null = null;
  let T: DraftLike | null = null;
  let photo: Got | null = null;
  for (const g of got.rows.values()) {
    N.rows[g.k] = heldAfter(g.X, undefined);
    if (g.k === ORDER_KEY) order = orderIn(g.body ? parseJson(g.body) : null);
    else if (g.k === DRAFT_KEY) T = draftCopy(g.body ? parseJson(g.body) : null);
    else if (g.k === PHOTO_KEY) photo = g;
    else if (MIRRORED.has(g.kind)) {
      const t = takenOf(g);
      if (t) takes.push(t);
    }
  }
  const dv = N.rows[DRAFT_KEY];
  W.draft = null;
  if (dv) agree(W, { t: dv.t, dev: dv.dev, a: dv.a }, T);
  if (!Object.keys(cloud.meta).length) firstRead(takes, order, T, W, sd);
  else crossBy(got.rows, takes, order, T, W, sd, docs, seen);
  timesAsRows(N, [...got.rows.keys()]);
  if (photo) takePhoto(N, photo);
  N.n = got.top;
  W.n = got.top;
  W.crossed = true;
  if (!writeTakenIn()) return false;
  seenAsIs();
  saveMeta();
  writeAll(N, W);
  fx.render();
  return true;
}
/** A first read of an account on a phone that holds no notes of it: the account's log made from its rows and taken;
    on a phone with a log of its own, joined with it by a first sign-in's rules, every record the account does not
    hold as the same copy then the lifter's change made now. Two different workouts each stay on their own phone. */
function firstRead(
  takes: readonly Taken[],
  order: Record<string, string[]> | null,
  T: DraftLike | null,
  W: Now,
  sd: Said
): void {
  const theirs = withTaken(bare(), takes, order);
  if (!madeHere(state)) {
    setState(normalize({ ...theirs, draft: draftCopy(T) }));
    return;
  }
  const M = draftCopy(state.draft);
  const mine = normalize({ ...state, draft: null });
  stripDemo(mine); // demo data never goes into an account
  const { joined } = firstJoin(mine, normalize({ ...theirs, draft: null }));
  setState(normalize({ ...joined, draft: draftCopy(M || T) }));
  if (M && T && M.id !== T.id) {
    W.held = { id: M.id, copy: null };
    sd.held = true;
  }
  stampAll();
}
/** The records this phone and the account each hold in the log where the documents' base held them in Recently
    deleted, as two different copies: both were put back, and at most one only puts back the copy deleted. */
function bothBack(rows: ReadonlyMap<string, Got>): Set<string> {
  const out = new Set<string>();
  const base = baseSides();
  const copy = copySides();
  for (const [k, b] of base) {
    const c = copy.get(k),
      g = rows.get(k);
    const r = b.place === 'trash' && c && c.place === 'log' && g ? rowSide(g) : null;
    if (r && r.place === 'log' && !sameSide(c, r)) out.add(k);
  }
  return out;
}
/** The copy each record of `keys` was deleted as, by the fingerprint this log holds it under once put back: the
    documents are as the switch left them, and their core document's Recently deleted holds the copy itself, taken
    where its entry is the one this phone's documents base agreed. */
function deletedAs(keys: ReadonlySet<string>, docs: Docs): Map<string, string> {
  const out = new Map<string, string>();
  const core = docs.list.find(d => d.id === 'core');
  if (!core || !keys.size) return out;
  const base = baseSides();
  for (const k of keys) {
    const e = core.sides.get(k),
      b = base.get(k);
    if (!e || e.place !== 'trash' || !b || b.place !== 'trash' || b.f !== e.f) continue;
    const cut = k.indexOf('/');
    const kind = k.slice(0, cut),
      id = k.slice(cut + 1);
    const list = Object.keys(KIND).find(l => KIND[l] === kind);
    const L = withTaken(state, [{ kind, id, place: 'log', data: e.x, day: '', clash: false }], null);
    const R = list ? (arr(rec(L)?.[list]) || []).map(rec).find(x => x && x['id'] === id) : null;
    if (R) out.set(k, fp(R));
  }
  return out;
}
/** Whether this phone's copy `c` is the one the documents hold (`d`; none where they hold the record nowhere, which only
    counts while every document was read): a copy taken in from them by a read whose write the switch refused, so never
    agreed in this phone's base, and no change of this phone's. */
const asDocs = (c: Side | undefined, d: Side | undefined, unread: boolean): boolean =>
  d ? sameSide(c, d) : !unread && (!c || c.place === 'good');
/** The crossing of a phone that synced the account by its documents (above). */
function crossBy(
  rows: ReadonlyMap<string, Got>,
  takes: readonly Taken[],
  order: Record<string, string[]> | null,
  T: DraftLike | null,
  W: Now,
  sd: Said,
  docs: Docs,
  seen: Readonly<Record<string, Held>>
): void {
  const base = baseSides();
  const copy = copySides();
  const mine = mineNow();
  const deleted = deletedAs(bothBack(rows), docs);
  const theirs = new Map<string, Side>();
  for (const g of rows.values())
    if (MIRRORED.has(g.kind) && g.k !== ORDER_KEY) {
      const s = rowSide(g);
      if (s) theirs.set(g.k, s);
    }
  const keep = new Set<string>();
  const toTrash: Taken[] = [];
  const me = cloud.devId || '';
  for (const k of new Set([...base.keys(), ...copy.keys(), ...theirs.keys()])) {
    const b = base.get(k),
      c = copy.get(k),
      r = theirs.get(k),
      g = rows.get(k);
    // A record the account holds no row of: nothing to take, and this phone's copy is sent.
    if (!r || !g) continue;
    const X = heldAfter(g.X, undefined);
    /* The one rule, from the documents' base. A copy only puts back the one the base held in Recently deleted where it
       is that copy (`deleted`, read where both sides put one back); where the documents can no longer say (a Switch
       back stopped half way wrote over them, and this phone took its documents in before it heard the rows decide),
       where it is the copy this phone last knew of the row in Recently deleted, as the rows read a put-back
       (putBack). A base keeps no version, so no copy is the app's own write. */
    const was = b && b.place === 'trash' ? deleted.get(k) : undefined;
    const h = was === undefined ? seen[k] : undefined;
    const known = h && placeOf(h) === 'trash' ? h : undefined;
    const d = decide({
      mine: c ? c.place : 'good',
      mineVer: { t: c ? c.t : 0, dev: me, a: 0 },
      theirs: r.place,
      theirsVer: { t: X.t, dev: X.dev, a: X.a },
      same: sameSide(c, r),
      mineAsAgreed: sameSide(c, b) || asDocs(c, docs.copies.get(k), docs.unread),
      theirsAsAgreed: sameSide(r, b),
      mineBack: known ? putBack(mine.get(k), known) : was !== undefined && !!c && c.place === 'log' && c.f === was,
      theirsBack: known
        ? r.place === 'log' && (X.s === known.s || X.s === known.gs)
        : was !== undefined && r.place === 'log' && r.f === was,
      join: false
    });
    if (d.clash) sd.clashes++;
    if (d.v !== 'keep') continue;
    /* Kept: changed here. A record shown nowhere here that the account holds in the log goes to Recently deleted, never
       deleted for good: a crossing does not delete for good what the documents may have lost. */
    if ((!c || c.place === 'good') && r.place === 'log') {
      const t = takenOf(g);
      if (t && TRASH_KINDS.includes(t.kind))
        toTrash.push({ ...t, place: 'trash', day: today(), clash: false, at: laterThanSeen(Date.now()) });
      else keep.add(k);
      continue;
    }
    keep.add(k);
  }
  setState(withTaken(state, [...takes.filter(t => !keep.has(keyOf(t.kind, t.id))), ...toTrash], order));
  // A copy kept here whose time is not later than the account's is sent as the later one.
  for (const k of keep) {
    const c = copy.get(k),
      r = theirs.get(k);
    if (c && r) keptOver(k, c.t, r.t);
  }
  // The workout crosses by 3.6's table, the base's agreed workout as the agreed copy.
  goWay(cloud.meta['draft']?.b?.draft || null, T, W, sd);
}
/* ---------- the one look at the switch (design 4.2 and 4.4, use 2) ---------- */

/** A record of a document as a side of a crossing: with its copy, its key in the document's times, and its day in Recently deleted. */
type DocSide = Side & { x: unknown; rk: string; day: string; clash: boolean; gone?: number };
/** A document's records as sides of a crossing (above). */
function docSides(id: string, D: Rec): Map<string, DocSide> {
  const out = new Map<string, DocSide>();
  for (const l of Object.keys(KIND)) {
    const kind = KIND[l];
    for (const x of arr(D[l]) || []) {
      const R = rec(x);
      if (R && kind && typeof R['id'] === 'string')
        out.set(keyOf(kind, R['id']), {
          place: 'log',
          f: fp(R),
          t: 0,
          x: R,
          rk: recordKey(l, R['id']),
          day: '',
          clash: false
        });
    }
  }
  if (id !== 'core') return out;
  for (const x of arr(D['trash']) || []) {
    const E = rec(x);
    const kind = E ? E['kind'] : null;
    if (!E || typeof kind !== 'string' || typeof E['id'] !== 'string' || !TRASH_KINDS.includes(kind)) continue;
    const k = keyOf(kind, E['id']);
    if (!out.has(k))
      out.set(k, {
        place: 'trash',
        f: fp(E),
        t: 0,
        x: E['data'],
        rk: recordKey('trash', E['id']),
        day: typeof E['date'] === 'string' ? E['date'] : '',
        clash: E['clash'] === true,
        ...(typeof E['at'] === 'number' && E['at'] > 0 ? { gone: E['at'] } : {})
      });
  }
  const set = rec(D['settings']) || {};
  for (const k in set)
    out.set(keyOf('setting', k), {
      place: 'log',
      f: fp(set[k]),
      t: 0,
      x: set[k],
      rk: recordKey('settings', k),
      day: '',
      clash: false
    });
  for (const k of CORE_FIELDS)
    if (k !== 'version')
      out.set(keyOf('core', k), {
        place: 'log',
        f: fp(D[k]),
        t: 0,
        x: D[k] ?? null,
        rk: recordKey('', k),
        day: '',
        clash: false
      });
  return out;
}
/** A document's base as a frozen row keeps it, as sides of a crossing. */
function frozenSides(id: string, b: Rec | null): Map<string, Side> {
  const out = new Map<string, Side>();
  if (!b) return out;
  const A = rec(b['a']) || {};
  for (const l in A) {
    const ids = rec(A[l]) || {};
    const kind = KIND[l];
    if (kind) for (const x in ids) out.set(keyOf(kind, x), { place: 'log', f: ansText(ids[x]), t: 0 });
    if (l === 'trash' && id === 'core')
      for (const x in ids)
        for (const k of TRASH_KINDS) out.set(keyOf(k, x), { place: 'trash', f: ansText(ids[x]), t: 0 });
  }
  const set = rec(b['s']) || {};
  for (const k in set) out.set(keyOf('setting', k), { place: 'log', f: ansText(set[k]), t: 0 });
  const f = rec(b['f']) || {};
  for (const k in f) if (k !== 'version') out.set(keyOf('core', k), { place: 'log', f: ansText(f[k]), t: 0 });
  return out;
}
/** A document's base as a frozen row keeps it once the look has crossed it: its records' fingerprints, as its sync note's base keeps them. */
function baseOfDoc(sides: ReadonlyMap<string, Side>): Rec {
  const a: Record<string, Record<string, string>> = {},
    st: Record<string, string> = {},
    f: Record<string, string> = {};
  const listOf = Object.fromEntries(Object.entries(KIND).map(([l, k]) => [k, l]));
  for (const [k, sd] of sides) {
    const cut = k.indexOf('/'),
      kind = k.slice(0, cut),
      id = k.slice(cut + 1);
    if (kind === 'setting') st[id] = sd.f;
    else if (kind === 'core') f[id] = sd.f;
    else if (sd.place === 'trash') (a['trash'] ??= {})[id] = sd.f;
    else {
      const l = listOf[kind];
      if (l) (a[l] ??= {})[id] = sd.f;
    }
  }
  return { a, s: st, f };
}
/** A record as the documents read at the look hold it: its side, its copy, its time and its writer. */
interface DocCopy extends Side {
  x: unknown;
  day: string;
  clash: boolean;
  writer: string;
  gone?: number;
}
/** The account's documents as a crossing reads them, once: each one's id, text hash, times, last writer, edit time,
    content and records (as sides), and each record's copy read from every document at once (readOver). `unread` where
    one could not be read or was written by Switch back (`back`), whose documents are left out. */
interface Docs {
  list: { id: string; h: string; D: Rec; at: number; writer: string; sides: Map<string, DocSide> }[];
  copies: Map<string, DocCopy>;
  unread: boolean;
}
/** Reads the account's documents for a crossing (above); null with no account open. */
async function docsRead(): Promise<Docs | null> {
  const db = cloud.db;
  if (!db || !cloud.uid) return null;
  const snap = await soon(db.collection(`data/users/${cloud.uid}`).get());
  const out: Docs = { list: [], copies: new Map<string, DocCopy>(), unread: false };
  for (const d of snap.docs) {
    if (!d.exists || !isChunkId(d.id)) continue;
    const b = rec(d.data());
    if (!b || typeof b['json'] !== 'string') continue;
    /* Written by Switch back (only it may write once the rows decide): the rows' own log, not a change made on the
       documents before the switch, and it wrote over what they held, so the look cannot know what that document
       held: read as one that could not be read, so nothing crosses from it and nothing is deleted for it. A Switch back
       stopped before its layout leaves the rows deciding, and these documents with them. */
    if (b['back'] === true) {
      out.unread = true;
      continue;
    }
    let D: Rec | null;
    try {
      // Read as the documents' base was made of it, so an unchanged record has the fingerprint its frozen copy holds.
      D = normChunk(d.id, parseJson(b['json']));
    } catch (e) {
      log('rows-look', e);
      D = null;
    }
    if (!D) {
      out.unread = true;
      continue;
    }
    const times = timesIn(b['rt']) || {};
    const writer = ansText(b['w']).split('.')[0] || 'docs';
    const at = ansNum(b['et']) || ansNum(b['at']);
    const sides = d.id === 'draft' ? new Map<string, DocSide>() : docSides(d.id, D);
    for (const [k, c] of sides) {
      const was = out.copies.get(k);
      const read: DocCopy = { ...c, t: times[c.rk] || at, writer };
      if (!was || readOver(read, was)) out.copies.set(k, read);
    }
    out.list.push({ id: d.id, h: hashStr(b['json']), D, at, writer, sides });
  }
  return out;
}
/** Which of two documents' copies of one record the look reads (`a` over `b`; a record held twice, as a move caught
    between its two writes leaves it): one in the log over one in Recently deleted, then the later record time, as
    the documents' own reading of a record held twice (laterCopiesKept). */
const readOver = (a: DocCopy, b: DocCopy): boolean =>
  a.place === 'log' && b.place !== 'log' ? true : a.place !== 'log' && b.place === 'log' ? false : a.t > b.t;
/** The one look (design 4.2 and 4.4, use 2): every document of the account is read, and what changed since the
    switch's frozen copy of them (written by a phone still on the documents just before the switch, before its rows
    were made to say the same) crosses to the rows, record by record. Each record's place and copy are read from every
    document at once, and its base from every frozen copy at once: a delete, a restore and a date moved across the 15th
    are each one record in two documents, decided once and sent once. A record changed in the documents and not on the
    rows is sent as the documents hold it, with the document's own time for it and its writer; one the documents show
    nowhere goes to Recently deleted, never for good, and only while every document could be read; with no frozen copy,
    copies are sent and nothing deleted. The account joins each by its version, so a later edit made on the rows
    stands. The workout's document crosses by 3.6's table, its frozen copy's workout the one agreed. Then each changed
    document's frozen row is moved to the copy crossed, records first, so a look stopped half way looks again. True
    when it sent anything. */
async function oneLook(R: CloudRows, rows: ReadonlyMap<string, Got>, docs: Docs): Promise<boolean> {
  const frozen = new Map<string, Rec | null>();
  const frozenAt = new Map<string, string>();
  for (const g of rows.values())
    if (g.kind === 'frozen' && g.body) {
      try {
        const F = rec(parseJson(g.body));
        frozen.set(g.id, F ? rec(F['b']) : null);
        frozenAt.set(g.id, F ? ansText(F['h']) : '');
      } catch (e) {
        // A frozen row that cannot be read is no base: the document's copies are sent and nothing deleted.
        log('rows-look', e);
        frozen.set(g.id, null);
      }
    }
  if (!frozen.size) return false;
  const now = laterThanSeen(Date.now());
  const copy = docs.copies;
  const changed = new Set<string>();
  const same = new Set<string>();
  const moved: RowIn[] = [];
  const unread = docs.unread;
  let draftRow: RowIn | null = null;
  for (const { id, h, D, at, writer, sides } of docs.list) {
    const kept = frozen.has(id) && frozenAt.get(id) === h;
    if (kept) same.add(id);
    if (id === 'draft') {
      if (!kept) draftRow = draftCrossed(D, frozen.get('draft') ?? null, rows.get(DRAFT_KEY), at, writer);
      if (!kept) moved.push(frozenRow(id, at, h, { d: Hx(D['draft'] ?? null), draft: D['draft'] ?? null }, now));
      continue;
    }
    if (kept) continue;
    for (const k of sides.keys()) changed.add(k);
    moved.push(frozenRow(id, at, h, baseOfDoc(sides), now));
  }
  const base = new Map<string, Side>();
  for (const [id, b] of frozen) {
    if (id === 'draft') continue;
    for (const [k, s] of frozenSides(id, b)) {
      const was = base.get(k);
      if (!was || (was.place !== 'log' && s.place === 'log')) base.set(k, s);
      if (!same.has(id)) changed.add(k);
    }
  }
  const out: RowIn[] = [];
  for (const k of changed) {
    const c = copy.get(k),
      bs = base.get(k),
      g = rows.get(k);
    const r = g ? rowSide(g) : null;
    const X = g ? heldAfter(g.X, undefined) : undefined;
    /* The one rule, the documents' copy as this side's, the row as the other's and the frozen copy as the one agreed:
       what the documents changed and the rows did not crosses; a later edit on the rows stands, and so does an edit
       the documents deleted. A frozen copy keeps one in Recently deleted only as its entry's fingerprint, so no copy
       is known to be only put back. */
    const d = decide({
      mine: c ? c.place : 'good',
      mineVer: { t: c ? c.t : 0, dev: c ? c.writer : '', a: 0 },
      theirs: r ? r.place : 'good',
      theirsVer: X ? { t: X.t, dev: X.dev, a: X.a } : { t: 0, dev: '', a: 0 },
      same: sameSide(c, r ?? undefined),
      mineAsAgreed: sameSide(c, bs),
      theirsAsAgreed: sameSide(r ?? undefined, bs),
      mineBack: false,
      theirsBack: false,
      join: false
    });
    if (d.v !== 'keep') continue;
    const cut = k.indexOf('/');
    const kind = k.slice(0, cut),
      id = k.slice(cut + 1);
    if (!c) {
      /* Shown in no document, though a frozen copy held it: to Recently deleted, never for good, and only where every
         document was read (one that could not be read may hold it). */
      if (unread || !bs || !X || placeOf(X) !== 'log' || !TRASH_KINDS.includes(kind) || !g || g.body == null) continue;
      out.push({
        kind,
        id,
        body: g.body,
        t: X.t,
        dev: X.dev,
        a: X.a,
        gone_saw: X.t,
        gone_saw_dev: X.dev,
        gone_good: false,
        gone_t: now,
        gone_dev: cloud.devId || '',
        gone_day: today(),
        gone_clash: false
      });
      continue;
    }
    const v = { t: c.t, dev: c.writer, a: 0 };
    const body = bodyOf(c.x);
    if (c.place === 'log') out.push({ kind, id, body, ...v });
    else
      out.push({
        kind,
        id,
        body,
        ...v,
        gone_saw: v.t,
        gone_saw_dev: v.dev,
        gone_good: false,
        gone_t: c.gone || now,
        gone_dev: c.writer,
        gone_day: c.day || null,
        gone_clash: c.clash
      });
  }
  for (let i = 0; i < out.length; i += WRITE_ROWS)
    if (!rec(await soon(R.push(out.slice(i, i + WRITE_ROWS))))) return false;
  // The workout alone: a refused write of it (written on the rows since) is read again and crossed again next time.
  if (draftRow && !rec(await soon(R.push([draftRow])))) return false;
  for (let i = 0; i < moved.length; i += WRITE_ROWS)
    if (!rec(await soon(R.push(moved.slice(i, i + WRITE_ROWS))))) return false;
  return out.length > 0 || moved.length > 0 || !!draftRow;
}
/** A document's frozen row moved to the copy the look crossed: its time, its text's hash and its base. */
const frozenRow = (id: string, at: number, h: string, b: Rec, t: number): RowIn => ({
  kind: 'frozen',
  id,
  body: canon({ at, h, b }),
  t,
  dev: cloud.devId || '',
  a: 0
});
/** The workout the documents hold at the look against the one frozen at the switch and the row's (3.6): the
    documents' change is the row's when the row has not changed since; one workout changed on both is joined set by
    set against the frozen one; anything else leaves the row as it is. The row to write, or null. */
function draftCrossed(D: Rec, F: Rec | null, g: Got | undefined, at: number, writer: string): RowIn | null {
  const A = F ? draftCopy(F['draft']) : null;
  const M = draftCopy(D['draft']);
  if (sameDraft(M, A)) return null;
  let T: DraftLike | null = null;
  try {
    T = g && g.body ? draftCopy(parseJson(g.body)) : null;
  } catch (e) {
    // A workout row that cannot be read is no copy to cross against: the row stands.
    log('rows-look', e);
    return null;
  }
  let to: DraftLike | null;
  if (sameDraft(T, A)) to = M;
  else if (A && M && T && M.id === A.id && T.id === A.id) to = mergeWorkout(A, M, T, false, { conflicts: 0 });
  else return null;
  if (sameDraft(to, T)) return null;
  const X = g ? heldAfter(g.X, undefined) : null;
  return {
    kind: 'draft',
    id: 'draft',
    body: to ? bodyOf(to) : 'null',
    t: Math.max(at, X ? X.t + 1 : 1),
    dev: writer,
    a: 0,
    ...(X ? { over_t: X.t, over_dev: X.dev } : {})
  };
}
/** The one look, for the switch just written by this phone: the frozen rows it wrote, read back, and the documents read. */
export async function lookAtSwitch(): Promise<void> {
  const R = cloud.db && cloud.db.rows;
  const C = ctxNow();
  if (!R || !C || !cloud.uid) return;
  try {
    const got = await pullSince(R, 0);
    const docs = got ? await docsRead() : null;
    if (got && docs) await oneLook(R, got.rows, docs);
    return;
  } catch (e) {
    // The switch is made; the look stopped (no answer): it is made again with the crossing at this phone's next sync.
    log('rows-look', e);
  }
  const W = nowFor(cloud.uid, C.ep());
  W.crossed = false;
  nowOut(W);
}

/* A copy the rule kept or joined is made of edits made when they were made: timed just past the copies it met, it is
   the later of them on the account and stays earlier than any edit made after them on another phone. Timed as now, an
   edit made earlier would be read as the later one. */
/** Notes record `k` as edited here just after time `over` (above), so it is sent as the lifter's change, later than the account's copy. */
function stamp(k: string, over: number): void {
  const at = over + 1;
  const ch = chunksOf(state);
  for (const id in ch)
    if (id !== 'draft')
      for (const m of recsOf(id, ch[id] || {}))
        if (keyOf(m.kind, m.id) === k && m.rk) (cloud.recAt[m.doc] ??= {})[m.rk] = at;
}
/** The one rule for the time of a copy the rule kept over the account's (record `k`, its time `t` here, the account's
    copy's `over`): a copy not already the later is noted as edited just after the account's (stamp), so the send, a
    crossing back and the next app open all read it as the later edit. */
function keptOver(k: string, t: number, over: number): void {
  if (t <= over) stamp(k, over);
}
/** Notes every record of the log as edited here now (a first sign-in's join): what the account holds as the same copy is in step and is not sent. */
function stampAll(): void {
  const at = laterThanSeen(Date.now());
  const ch = chunksOf(state);
  for (const id in ch)
    if (id !== 'draft') for (const m of recsOf(id, ch[id] || {})) if (m.rk) (cloud.recAt[m.doc] ??= {})[m.rk] = at;
}

/** Takes this phone as crossed at the switch it just wrote: its notes, log and documents were proven equal, so its
    notes are the agreed rows, its workout the one the account holds, and the change number the switch's own. */
export function rowsSwitched(N: Notes, top: number, draft: unknown): void {
  const C = ctxNow();
  if (!C || !cloud.uid) return;
  const W = nowFor(cloud.uid, C.ep());
  const h = N.rows[DRAFT_KEY];
  W.draft = null;
  if (h) agree(W, { t: h.t, dev: h.dev, a: h.a }, draftCopy(draft));
  W.crossed = true;
  N.n = top;
  W.n = top;
  nowOut(W);
}

/* ---------- crossing back (design 5.2) ---------- */

/** The log a phone crosses back with (design 5.2), and how many of its records were edited on both sides: the
    documents' log, with each record this phone changed and has not yet sent to the rows decided by the one rule
    against the documents' copy of it, the note of its row as the copy agreed (kept where the documents' copy is the
    one agreed or the earlier edit, the documents' where they changed it later or this phone only put it back); the
    lists' order where this phone moved it; and the workout as last agreed, the base the documents' own merge joins
    this phone's workout against. `timeIn` and `writerOf` give a document's time for a record and its last writer. */
interface BackLog {
  log: State;
  clashes: number;
  agreed: DraftLike | null;
}
/** The log to cross back with (above). */
export function backLog(
  D: State,
  timeIn: (doc: string, rk: string) => number,
  writerOf: (doc: string) => string
): BackLog {
  const C = ctxNow();
  const acct = cloud.uid;
  if (!C || !acct) return { log: D, clashes: 0, agreed: null };
  const { N } = notesFor(acct, C.ep());
  const W = nowFor(acct, C.ep());
  const mine = mineNow();
  const theirs = new Map<string, Mine>();
  const chD = chunksOf(D);
  for (const id in chD)
    if (id !== 'draft') for (const d of recsOf(id, chD[id] || {})) theirs.set(keyOf(d.kind, d.id), d);
  const keys = new Set<string>(mine.keys());
  for (const k in N.rows) if (MIRRORED.has(k.slice(0, k.indexOf('/')))) keys.add(k);
  const me = cloud.devId || '';
  const takes: Taken[] = [];
  let order: Record<string, string[]> | null = null;
  let clashes = 0;
  for (const k of keys) {
    const m = mine.get(k),
      h = N.rows[k],
      d = theirs.get(k);
    // Nothing of this phone's to lay over: the documents' copy stands.
    if (k === PHOTO_KEY || inStep(m, h)) continue;
    if (k === ORDER_KEY) {
      order = orderOf(state);
      continue;
    }
    const L = lifterOf(m, h);
    const v = decide({
      mine: m ? m.place : 'good',
      mineVer: { t: L.t, dev: me, a: 0 },
      theirs: d ? d.place : 'good',
      theirsVer: { t: d ? timeIn(d.doc, d.rk) : 0, dev: d ? writerOf(d.doc) : '', a: 0 },
      same:
        (!m && !d) ||
        (!!m &&
          !!d &&
          m.place === d.place &&
          m.s === d.s &&
          (m.place === 'log' || ((m.day || '') === (d.day || '') && !!m.clash === !!d.clash))),
      mineAsAgreed: !L.lifter,
      theirsAsAgreed: inStep(d, h),
      mineBack: putBack(m, h),
      theirsBack: putBack(d, h),
      join: false
    });
    if (v.clash) clashes++;
    if (v.v !== 'keep') continue;
    const cut = k.indexOf('/');
    const kind = k.slice(0, cut),
      id = k.slice(cut + 1);
    if (!m) {
      takes.push({ kind, id, place: 'good', data: null, day: '', clash: false });
      continue;
    }
    const body = copyNow(m);
    if (body !== null)
      takes.push({
        kind,
        id,
        place: m.place,
        data: parseJson(body),
        day: m.day || '',
        clash: !!m.clash,
        ...(m.gone ? { at: m.gone } : {})
      });
  }
  /* The workout agreed is the base the documents' merge joins this phone's workout against: none where this phone
     keeps its own apart, so two different workouts meet as the documents meet any two, the later open and the
     other's sets saved in History, rather than this phone's read as an edit of the other phone's. */
  return { log: withTaken(D, takes, order), clashes, agreed: W.held ? null : W.draft ? W.draft.copy : null };
}
/** Whether this phone crossed to the rows of an account whose documents decide again (Switch back on another phone),
    and has not yet crossed back: it does so before anything else is synced, however it learnt of it. */
export function rowsBackDue(): boolean {
  const C = ctxNow();
  if (!C || !cloud.uid || !cloud.on || rowsDecideHere() || blockedNow()) return false;
  return nowFor(cloud.uid, C.ep()).crossed;
}
/** Crosses back to the documents (5.2): they are read into the log and taken as agreed, with this phone's changes not
    yet in the rows laid over them, each with its time, and a pull then joins the workout and sends the rest. The small
    key says so once that is done, so a crossing stopped half way is made again at the next sync. */
async function crossBackNow(): Promise<void> {
  const C = ctxNow();
  const S = ctx;
  const acct = cloud.uid;
  if (!C || !S || !acct || !nowFor(acct, C.ep()).crossed) return;
  /* Only on the account's own word, asked now. What this tab holds of the layout can be older than the account's: an
     answer taken in after the switch it came before, or the layout kept on the phone, which another tab writes (for
     another account too) and which may not read. Crossing back on that would read the frozen documents over the
     rows. */
  let docs: boolean | null;
  try {
    docs = await docsDecideNow();
  } catch (e) {
    // No answer: the sync says so and tries again, as it does for any request that fails.
    log('rows-gate', e);
    S.fail(e);
    return;
  }
  /* An answer with no layout this build can read leaves nothing to cross back to: the account's rows were lost (a
     restore from a copy made before them, a fault on the server). It is said as the account needing attention, with
     why, never as offline; the log stays here. */
  if (docs === null) {
    log('rows-gate', new Error('rows-layout: the account holds no layout this build reads'));
    // Said as a refusal is (the reason shown, the account needing attention) and, as any failure, asked again on the
    // sync's own wait, so the phone is saving again by itself once the rows are back.
    S.fail(Object.assign(new Error(ROWS_LOST), { code: 'denied' }));
    return;
  }
  if (!docs || cloud.uid !== acct) return;
  const { N } = notesFor(acct, C.ep());
  const W = nowFor(acct, C.ep());
  if (!W.crossed) return;
  if (editsPending()) trackEdits();
  if (!otherTab()) return;
  if (!(await S.crossBack())) return;
  W.crossed = false;
  W.out = {};
  W.held = null;
  writeAll(N, W);
}
/** The sync of a phone whose crossing back is due (rowsBackDue): it crosses back where the account says its documents decide, and syncs by the rows where the account says they still do. */
export async function crossBackOrSync(): Promise<void> {
  await crossBackNow();
  if (rowsDecideHere()) await rowSync();
}

/* ---------- what else asks the rows' sync ---------- */

/** Whether this phone holds something the account does not: a change not yet sent, a write with no answer, a workout kept here, or a photo to send. */
export function rowsUnsent(): boolean {
  if (!cloud.on || !cloud.uid) return false;
  if (cloud.status !== 'synced' || photoPending()) return true;
  const C = ctxNow();
  if (!C) return false;
  const { N } = notesFor(cloud.uid, C.ep());
  const W = nowFor(cloud.uid, C.ep());
  if (Object.keys(W.out).length || W.held) return true;
  if (!W.crossed) return true;
  return rowsToSendPeek(N, W);
}
/** Whether the look finds anything to send, without sending it. */
function rowsToSendPeek(N: Notes, W: Now): boolean {
  try {
    return rowsToSend(N, W).length > 0;
  } catch (e) {
    log('rows-unsent', e);
    return true;
  }
}

/* ---------- the daily check, rows deciding ---------- */

/** The day the daily check last ran here, this visit. */
let checkedOn: string | null = null;
/** Once a day: the account's one checksum against the table's. Equal, one small request. Different, a finding, and the
    table is made again from the account at the next read, its copies joined by time and nothing deleted. */
async function dailyCheck(R: CloudRows, N: Notes): Promise<void> {
  const day = today();
  if (checkedOn === day && N.chk.day === day) return;
  checkedOn = day;
  if (N.chk.day === day) return;
  const d = rec(await soon(R.digest()));
  if (!d) return;
  if (ansNum(d['top']) !== N.n) return;
  const mine = notesDigest(N);
  if (ansNum(d['n']) === mine.n && ansText(d['sum']) === mine.sum) {
    N.chk.clean++;
    N.chk.day = day;
    return;
  }
  found(
    N,
    '',
    'the notes were not what the account holds; they were made again',
    `${mine.n} rows`,
    `${ansNum(d['n'])} rows`
  );
  N.chk.day = day;
  N.rows = {};
  N.n = 0;
}
