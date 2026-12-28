/* Saving the log, and the account's copy of it. A save goes to this device at once (saveNow) and on to the account after
   it (cloudSoon): what a browser keeps is not durable on a phone (iOS deletes a site's storage after 7 days without a
   visit, clearing browser data wipes it, a new phone starts empty), so the phone's is the instant, offline copy and the
   account's the durable one. The account keeps one row per record (rowsync.ts), and this module is what runs the sync:
   when it starts, stops, goes and tries again, and which log the phone holds for the account signed in to.

   The log in parts (chunks.ts): one document for routines, exercises, settings and Recently deleted, one for the
   workout in progress, one per half-month of sessions and cardio and one per year of body data, so logging a set
   writes only the small document it is in. The three-way merge of a document two tabs changed, and of one Undo goes
   back on, is here (mergeChunk); the save on this phone (save.ts), the sync notes (syncnotes.ts), the tracker of each
   edit's time (edits.ts), one workout in two places (twoplaces.ts) and the join of a first sign-in (firstjoin.ts) are
   their own modules below this one. Nothing runs on import: syncStart() runs what the parts ran as the page loaded,
   called from main.ts at start. */

import { uid, SECOND_MS } from './util';
import { arr, parseJson, rec, trashKind } from './records';
import type { Rec, Trashed } from './records';
import type { Session } from './types';
import { CORE_ARR, CORE_LATER, CORE_FIELDS, chunksOf, emptyChunk, legacyBody, stripDemo, unionById } from './chunks';
import { Hx, canon, docWins, merge3List, merge3Val, mergeSession, mergeWorkout, recordKey, storedJson } from './merge';
import type { Lost, Wins } from './merge';
import { routineEmpty } from './routines';
import { deletedCopy, normalize, plainTemplate, putAside } from './normalize';
import { invalidate } from './live';
import { AUTH, codeOf } from './providers';
import { photoPending } from './photo';
import { ROWS_UPDATE } from './rows';
import { errlogFlush } from './errlog';
import { ctxSet, rowsBlocked, rowsForget, rowsKept, rowsPut } from './rowsnotes';
import { rowSync, rowsUnsent, rowsyncStart } from './rowsync';
import { acct, cloud, fx, setState, state, ui } from './store';
import type { Base, CloudDb, CloudStatus, State } from './store';
import {
  KEY,
  capturePost,
  undoKeeps,
  device,
  log,
  clearTimer,
  keepAside,
  asideOf,
  parkedRetag,
  dropAside,
  undoForget,
  notesTakenOver
} from './storage';
import { onOtherSave, saveWaits, savedBase, savedNow, storedElsewhere, writeLocal } from './save';
import { WAL_KEY, kept, loadNow, logWritten, movedIs, onBulkDone } from './logstore';
import type { OtherSave } from './logstore';
import {
  draftOf,
  epOf,
  joinNotes,
  knownTime,
  laterEntry,
  newEp,
  normChunk,
  notesAt,
  notesCatchUp,
  notesEpNow,
  notesHeld,
  notesIn,
  notesPut,
  notesRead,
  notesSeenNow,
  saveMeta,
  takeNotes,
  SYNC_KEY,
  notesStored
} from './syncnotes';
import { editsPending, laterThanSeen, lookAt, markEdit, recordKeys, resyncLocalH, trackEdits } from './edits';
import { changedSince, conflictNote, draftNote, keepLost } from './twoplaces';
import type { Kept } from './twoplaces';
import { joinLogs, madeHere } from './firstjoin';
import { MOVED_TRIES, accountWork, gateAgain, gateMoved, gated, isMoved } from './gate';

/** Sync's timings, in milliseconds: a save once the taps pause, a flush once
    they pause (the edit notes' own wait is the tracker's, edits.ts), and how
    long after the last one a return to the app syncs again. */
const SYNC_MS = {
  save: 400,
  flush: 1200,
  pullAfter: 20000
} as const;
/** The waits between tries after a sync fails, in seconds, the last repeated. */
const RETRY_S: readonly number[] = [5, 15, 60, 180];
/** Says that the server refused this phone's sign-in: when a sync meets the refusal, and when the account library met it first and signed the phone out itself. */
export function signInAgain(): void {
  fx.say('signInAgain');
}
/** Whether the phone says it has no network: the sync then waits for it (the 'online' event, account.ts) rather than trying what cannot reach anything. */
const offline = (): boolean => navigator.onLine === false;
/** Tries at keeping the log aside before giving up (a set ticked while the copy is written makes another). */
const KEEP_TRIES = 10;

/* ---------- the save on this device ---------- */

let saveT: number | null = null;
let mergeDue = false;
/* A change to the workout alone (act's inProgress) names the one document it touched, so its save writes that document
   alone, at the cost of the workout whatever the length of the log; any other save writes every document that changed.
   The saves waiting (typing, 400 ms) are written together, touching what each touched: undefined, none waiting; null,
   any document. */
let saveScope: Set<string> | null | undefined;
/** Adds to the saves waiting, and to what the next look for edits reads, the documents one change touched (`only`; any, when not given). */
function touching(only: ReadonlySet<string> | undefined): void {
  lookAt(only ?? null);
  if (saveScope === undefined) saveScope = only ? new Set(only) : null;
  else if (saveScope !== null) {
    if (!only) saveScope = null;
    else for (const id of only) saveScope.add(id);
  }
}
/** Writes the log to this device now, notes the edit for the sync and schedules the flush; `only`, the documents the change touched (any, when not given); `made`, those documents made already from the log as it is (act's Undo step). */
export function saveNow(only?: ReadonlySet<string>, made?: Readonly<Record<string, string>>): void {
  // Made for this change's documents alone, they are the save's only where no save was waiting to join it.
  const alone = saveScope === undefined;
  touching(only);
  saveWaiting(alone ? made : undefined);
}
/** Writes the saves waiting (above). */
function saveWaiting(made?: Readonly<Record<string, string>>): void {
  clearTimer(saveT);
  saveT = null;
  capturePost();
  /* Another tab's save not yet heard here is merged in first, once the
     change being made has run to its end (a microtask: the change may go on
     with the records it holds after this save), and the merge then saves. The
     change's moment is noted now (markEdit): where that tab's documents are
     still being read from the database, the merge comes only once they are,
     and an edit first noted then took that later moment as its own, so it beat
     an edit the other tab made after it. */
  const other = storedElsewhere();
  if (other != null) {
    markEdit(saveScope ?? null);
    if (other === 'reading') saveWaits();
    if (!mergeDue) {
      mergeDue = true;
      queueMicrotask(() => {
        mergeDue = false;
        const cur = storedElsewhere();
        // Its documents still being read from the database: the joining saves once they are (onOtherSave).
        if (cur === 'reading') return;
        if (cur != null) mergeIn(cur, true);
        else saveNow();
      });
    }
    return;
  }
  /* Storage that failed its check at startup stays off: its old contents were
     never read, so writing now could overwrite them. A write that fails later
     (storage full) is tried again on every save, and saving resumes as soon
     as one succeeds, rather than stopping for the rest of the visit. */
  // The documents this save's changes named as all they touched, read by the edit tracker's look too (markEdit).
  // After a refused write every document is written (below), and the look reads them all.
  const named = device.boot && device.ok ? saveScope : null;
  if (device.boot) {
    /* After a write the phone refused, the next one writes every document that changed: a save that names its own
       would write those alone and say saved while the refused one's are still not on the phone. */
    const only = device.ok ? saveScope : null;
    saveScope = undefined;
    try {
      writeLocal(only, only ? made : undefined);
      device.ok = true;
      namedSince = !!only;
    } catch (e) {
      device.ok = false;
      log('storage', e);
    }
  }
  markEdit(named);
  // With another tab open, this save's records are noted now, so the notes it reads when it merges this save say when
  // each was edited (mergeIn).
  if (tabsHeard) trackEdits();
  fx.setSaveState();
  cloudSoon();
}
/** Writes the log once the taps pause (SYNC_MS.save); `only`, the documents the change touched (any, when not given). */
export function saveSoon(only?: ReadonlySet<string>): void {
  touching(only);
  clearTimer(saveT);
  saveT = setTimeout(saveWaiting, SYNC_MS.save);
}

/* ---------- the documents, put together and taken apart ---------- */

/** The log put back together from its documents, by id, through normalize(). */
export function assemble(parts: Record<string, Rec | null>): ReturnType<typeof normalize> {
  const core = parts.core || {};
  const sessions: unknown[] = [],
    cardio: unknown[] = [],
    bw: unknown[] = [],
    ms: unknown[] = [];
  for (const k in parts) {
    const p = parts[k];
    if (k.startsWith('s-') && p) {
      const s = arr(p.sessions),
        c = arr(p.cardio);
      if (s) sessions.push(...s);
      if (c) cardio.push(...c);
    }
  }
  for (const k in parts) {
    const p = parts[k];
    if (k.startsWith('b-') && p) {
      const b = arr(p.bodyweights),
        m = arr(p.measurements);
      if (b) bw.push(...b);
      if (m) ms.push(...m);
    }
  }
  // A body document wins over a copy of the same record still in an older core.
  const L = legacyBody(core);
  const draft = rec(parts.draft);
  return normalize({
    ...core,
    bodyweights: unionById(bw, L.bodyweights),
    measurements: unionById(ms, L.measurements),
    sessions,
    cardio,
    draft: draft ? draft.draft : null
  });
}
/** Queues a sync step after the ones in flight, so reads and writes never interleave; each runs as account work (step). */
export const cq = (fn: () => unknown): Promise<unknown> =>
  (cloud.chain = cloud.chain.then(
    () => step(fn),
    () => {
      // A step that failed does not stop the queue: the next step runs anyway, and each reports its own errors (cloudFail).
      return step(fn);
    }
  ));
/* One step of account work, under the one lock and through the gate (gate.ts). Where another copy moved the gate while
   it waited, it wrote and took in nothing after that, and it starts again from the notes and the log as stored, at most
   MOVED_TRIES times; the next sync goes on after that. */
async function step(fn: () => unknown): Promise<unknown> {
  return accountWork(async () => {
    for (let n = 0; ; n++) {
      let out: unknown;
      try {
        out = await fn();
      } catch (e) {
        // Stopped at the gate (gateMoved says so): started again below from the notes and the log as stored.
        if (!isMoved(e)) throw e;
      }
      if (!gateMoved()) return out;
      if (n >= MOVED_TRIES || freshRead() === 'stop') return undefined;
      gateAgain();
    }
  });
}
/** Takes the log and the notes as stored before a step starts again: another copy's save merged in, notes of another log taken whole. 'stop' where the step must not run now (that copy's documents still being read, or the notes name another account). */
function freshRead(): 'stop' | 'go' {
  const other = storedElsewhere();
  if (other === 'reading') return 'stop';
  if (other) mergeIn(other, false);
  if (notesMoved()) return 'stop';
  notesCatchUp();
  return 'go';
}
/** Sets the sync's status and error, and redraws the save state's button and the sync line. */
export function setCloud(st: CloudStatus, err?: string | undefined): void {
  cloud.status = st;
  cloud.err = err || null;
  fx.setSaveState();
  fx.syncLine();
  // Errors met before the account was known go to its error log (errlog.ts).
  if (st === 'synced') errlogFlush();
}
/** Stops the sync on an account whose layout asks for a newer build than this one, and says so: nothing more is read from the account or written to it. True when it stopped. */
function rowsStop(): boolean {
  if (!rowsBlocked()) return false;
  setCloud('offline', ROWS_UPDATE);
  return true;
}
function cloudFail(e: unknown): void {
  // Stopped at the gate: started again by its queue (step), with nothing said.
  if (isMoved(e)) return;
  const E = rec(e);
  const c = codeOf(e);
  if (c === 'revoked') {
    const was = cloud.on;
    cloud.on = false;
    setCloud('local');
    /* A sign-in the server refuses can never sync again: this phone signs out
       of it, keeping the log and the sync notes (signing back in to the
       account goes on from them), and says so, once, as the failure turns the
       sync off (else nothing is said, and Your data reads "Not syncing right
       now" with no way to sign in). */
    if (was) {
      const A = AUTH();
      acct.user = null;
      cloudStop();
      if (A)
        A.signOut().catch((x: unknown) => {
          log('auth', x);
        });
      signInAgain();
    }
    fx.render();
    return;
  }
  if (c === 'gone') {
    /* the account was deleted elsewhere: signed out, the notes forgotten, the log kept */
    const A = AUTH();
    acct.user = null;
    cloudStop(true);
    if (A)
      A.signOut().catch((x: unknown) => {
        log('auth', x);
      });
    fx.render();
    fx.say('accountGone');
    return;
  }
  setCloud('offline', c === 'denied' && E && typeof E.message === 'string' ? E.message : undefined);
  clearTimer(cloud.t);
  if (offline()) return;
  const wait = RETRY_S[Math.min(cloud.retry++, RETRY_S.length - 1)] * SECOND_MS;
  cloud.t = setTimeout(() => cq(cloudSync), wait);
}

/* ---------- three-way merge ----------
   Each synced document remembers the per-record hashes of the version both
   sides last agreed on (its base). On a conflict every record is judged on
   its own: changed on one side only, that side wins, deletions included; changed
   on both, the side edited later wins and the conflict is counted and shown.
   A record changed on one side and deleted on the other is kept, because
   keeping data is the recoverable mistake. Without a base (a document last
   synced by an older build) nothing can be judged deleted, so both sides'
   records are kept, which is how sync behaved before. */
/* Every comparison runs on the normalized form of a document. A record saved
   straight from the logger lacks defaults that normalize() adds later (demo,
   light), so without this the same session read as edited and a deletion on
   the other device was undone. */
/** A document's merge base: the fingerprint of every record (by list), field and setting it holds; for the draft, the copy itself too. */
export function baseOf(id: string, data: unknown): Base | null {
  if (!data) return null;
  const D = normChunk(id, data) || {};
  const hl = (list: unknown): Record<string, string> => {
    const o: Record<string, string> = {};
    for (const x of arr(list) || []) {
      const R = rec(x);
      if (R && typeof R.id === 'string') o[R.id] = Hx(x);
    }
    return o;
  };
  if (id === 'core') {
    const b: Required<Pick<Base, 'a' | 'f' | 's'>> = { a: {}, f: {}, s: {} };
    for (const k of CORE_ARR) b.a[k] = hl(D[k]);
    for (const k of CORE_FIELDS) b.f[k] = Hx(D[k]);
    const S = rec(D.settings) || {};
    for (const k in S) b.s[k] = Hx(S[k]);
    return b;
  }
  // The agreed copy is a copy of its own: normalize rebuilds a workout in place and the logger edits the one in
  // progress in place, so the document's own object would change under the note as the lifter ticks sets.
  if (id === 'draft') {
    const d = draftOf(D);
    return { d: Hx(D.draft), draft: d ? draftOf({ draft: parseJson(JSON.stringify(d)) }) : null };
  }
  if (id.startsWith('b-')) return { a: { bodyweights: hl(D.bodyweights), measurements: hl(D.measurements) } };
  return { a: { sessions: hl(D.sessions), cardio: hl(D.cardio) } };
}
/** Two copies of a document merged against their base, record by record (above). */
export function mergeChunk(
  id: string,
  base: Base | null | undefined,
  local: unknown,
  remote: unknown,
  remoteWins: Wins,
  stat: { conflicts: number }
): Rec {
  const l = normChunk(id, local || emptyChunk(id)) || {},
    r = normChunk(id, remote || emptyChunk(id)) || {};
  if (id === 'core') {
    const out: Rec = { ...l };
    const ba = (base && base.a) || null,
      bf = (base && base.f) || {},
      bs = (base && base.s) || {};
    for (const k of CORE_ARR) out[k] = merge3List(ba ? ba[k] || {} : null, l[k], r[k], remoteWins, stat, k);
    // A list absent when empty stays absent when the merge leaves it empty, as the log's core has it.
    for (const k of CORE_LATER) if (!arr(out[k])?.length) delete out[k];
    for (const k of CORE_FIELDS) {
      const v = merge3Val(base ? bf[k] : '?', l[k], r[k], remoteWins, stat, recordKey('', k));
      if (v === undefined) delete out[k];
      else out[k] = v;
    }
    const ls = rec(l.settings) || {},
      rs = rec(r.settings) || {};
    const settings: Rec = {};
    out.settings = settings;
    /* A setting absent from the base was absent, not unknown: a key one
       side added (Your gym, an accent) or brought back by Undo is a change on
       that side, not a conflict the other side's absence could win. */
    for (const k of new Set([...Object.keys(ls), ...Object.keys(rs)])) {
      const v = merge3Val(
        base ? (k in bs ? bs[k] : Hx(undefined)) : '?',
        ls[k],
        rs[k],
        remoteWins,
        stat,
        recordKey('settings', k)
      );
      if (v !== undefined) settings[k] = v;
    }
    return out;
  }
  if (id === 'draft') {
    // One workout open on two phones: the same workout on both sides and in the base, neither an edit of a
    // saved session, merges exercise by exercise and set by set against the copy both agreed on (mergeWorkout).
    const ld = draftOf(l),
      rd = draftOf(r),
      bd = base && base.draft && !base.draft.editingId ? base.draft : null;
    if (bd && ld && rd && ld.id === rd.id && bd.id === ld.id && !ld.editingId && !rd.editingId)
      return { draft: mergeWorkout(bd, ld, rd, docWins(remoteWins), stat) };
    // Closed on one side (finished or discarded) while the other ticked on: closed stays closed, whichever edit was
    // later, since closing is the lifter's call; the sets ticked since are kept by keepLost (joined to the saved session).
    if (bd && ((!rd && ld && ld.id === bd.id) || (!ld && rd && rd.id === bd.id))) return { draft: null };
    /* The same with the next workout started on the side that closed it, which notes the one it follows: it stays open,
       and the sets ticked late in the closed one join its session (were the later edit to win, a phone behind would
       bring the finished workout back open on both and save the next one away as a session). A workout chosen at a
       first sign-in follows nothing, so there the later edit still decides (S-13). */
    if (bd && ld && rd && ld.id === bd.id && rd.follows === bd.id) return { draft: r.draft };
    if (bd && ld && rd && rd.id === bd.id && ld.follows === bd.id) return { draft: l.draft };
    // Otherwise one session in progress is one record: the later edit replaces the other (keepLost keeps the other's sets).
    const v = merge3Val(base ? base.d : '?', l.draft || null, r.draft || null, docWins(remoteWins), stat);
    return { draft: v === undefined ? null : v };
  }
  if (id.startsWith('b-')) {
    const ba = (base && base.a) || null;
    const out: Rec = {};
    for (const k of ['bodyweights', 'measurements']) {
      const v = merge3List(ba ? ba[k] || {} : null, l[k], r[k], remoteWins, stat, k);
      if (v.length) out[k] = v;
    }
    return out;
  }
  const ba = (base && base.a) || null;
  const out: Rec = {
    sessions: merge3List(ba ? ba.sessions || {} : null, l.sessions, r.sessions, remoteWins, stat, 'sessions')
  };
  const c = merge3List(ba ? ba.cardio || {} : null, l.cardio, r.cardio, remoteWins, stat, 'cardio');
  if (c.length) out.cardio = c;
  return out;
}

/* ---------- when each record was last edited ---------- */

/* A clash on one record between two tabs is decided by that record's own last edit, not its document's: a half-month
   document holds every session of those days, so an edit to Oct 31 in one tab outranked a correction of Oct 17 made
   later in the other. Each record's time is noted here (trackEdits: the lifter's edits only, never the app's own) and
   kept in the sync notes (recAt), where the other tab reads it, never in the record itself: a build that keeps no
   record times then saves the record without one, so a time never outlives an edit it does not describe, and a record
   whose two copies do not both carry a time is the other tab's copy. A row carries its own time. The records are
   each list's by its id, the core document's values by name, and each setting (recordKeys); the workout in progress is
   its own document. Every time this device writes, a record's or a document's, is later than every time it has seen
   (laterThanSeen), so a phone whose clock runs behind still writes its later edit as the later one. */
/** The rule a clash in document `id` keeps a record by: its own times where both sides know them, the other side's
    copy when its time is later (`theirs`: the times kept with it); else the rule given, `doc`. */
function clashRule(id: string, theirs: Record<string, number> | null, doc: boolean): Wins {
  const mine = cloud.recAt[id];
  if (!theirs || !mine) return doc;
  return {
    doc,
    rec: k => {
      const a = knownTime(mine[k]),
        b = knownTime(theirs[k]);
      return a === undefined || b === undefined || a === b ? null : b > a;
    }
  };
}
/** Each record's time in document `id` once copies are merged or taken in: the other side's where the copy kept is
    its own (none when it kept none), the later of the two where both held the same copy, this device's otherwise. */
function recordTimesAfter(
  id: string,
  local: unknown,
  remote: unknown,
  merged: unknown,
  theirs: Record<string, number> | null
): void {
  const L = recordKeys(id, normChunk(id, local || emptyChunk(id)), Hx),
    R = recordKeys(id, normChunk(id, remote || emptyChunk(id)), Hx),
    M = recordKeys(id, normChunk(id, merged || emptyChunk(id)), Hx);
  const was = cloud.recAt[id] || {},
    times: Record<string, number> = {};
  // The moment a record's time stops being known here, read once, before any is written (laterThanSeen).
  let gone: number | null = null;
  const unknownSince = (): number => -(gone ??= laterThanSeen(Date.now()));
  for (const k in M) {
    const t = theirs ? knownTime(theirs[k]) : undefined,
      mine = was[k];
    if (M[k] === R[k] && M[k] !== L[k]) times[k] = t !== undefined ? t : unknownSince();
    else if (M[k] === R[k] && M[k] === L[k]) {
      if (mine !== undefined || t !== undefined) times[k] = laterEntry(mine ?? 0, t ?? 0);
    } else if (mine !== undefined) times[k] = mine;
  }
  if (Object.keys(times).length) cloud.recAt[id] = times;
  else delete cloud.recAt[id];
}

/* ---------- running the sync ---------- */

/* Whether this device holds a change the account does not have yet, by the
   same test a sync uses, without sending anything. It is read from what is held here, never from how the last sync
   ended (cloud.status): the status still reads synced for the second or so before the next sync starts, and a sync that
   finds no signal ends offline with nothing left to send, when "Sign Out" said "Some changes have not reached your
   account" of a log the account held whole. What cannot be told counts as not sent: a save of another
   tab's that this tab has not read, or a log this tab cannot reach, is not in what is compared below. */
/** Whether anything here has not reached the account yet. */
export function hasUnsent(): boolean {
  if (!cloud.on) return false;
  if (photoPending() || device.away || storedElsewhere()) return true;
  return rowsUnsent();
}
/** Schedules a sync once the taps pause (SYNC_MS.flush). */
function cloudSoon(): void {
  if (!cloud.on) return;
  clearTimer(cloud.t);
  cloud.t = setTimeout(() => cq(cloudSync), SYNC_MS.flush);
}
/** Syncs at once, in the place of the sync that was due once the taps pause: leaving the page, and a test's flush. */
export function syncNow(): Promise<unknown> {
  clearTimer(cloud.t);
  return cq(cloudSync);
}
/** Sends a change to the photo made here; nothing while not syncing. */
export function photoSyncSoon(): void {
  if (cloud.on) void cq(cloudSync);
}

/** The lists of document `id` whose records can move to another document: by their date (sessions and cardio between
    the half-months) or into and out of Recently deleted. A weigh-in or tape measurement keeps the date it was taken
    (a second one that day replaces it under a new id, in the same year), so a year's document has none. */
function movingLists(id: string): readonly string[] {
  return id === 'core' ? ['trash'] : id.startsWith('s-') ? ['sessions', 'cardio'] : [];
}
/** The ids of list `k`'s records in a document's data. */
function idsIn(data: unknown, k: string): Set<string> {
  const out = new Set<string>();
  for (const x of arr(rec(data)?.[k]) || []) {
    const R = rec(x);
    if (R && typeof R.id === 'string') out.add(R.id);
  }
  return out;
}

/* Another tab moved the notes to another log (a later `ep`: it signed out, or signed in, there) and this tab heard none
   of it (a page frozen in the background hears neither the storage events nor the sign-in's own): its notes describe a
   log no longer on the phone, and a sync on them read the log that tab emptied as every session deleted, in the account
   too. The notes as stored are taken whole, with that tab's save first, and where they name another account than the
   one this tab's sync is signed in to, or none, the sync stops here (the sign-in heard next starts it on them). Where
   they name this account, the sync goes on, on them. */
/** Takes in notes another tab moved to another log (above): true where this sync must not go on now. */
function notesMoved(): boolean {
  let m: Rec | null = null,
    text: string | null = null;
  try {
    text = notesStored();
    m = rec(parseJson(text || 'null'));
  } catch (e) {
    // Storage unreadable now: this tab goes on with the notes it holds, as notesCatchUp does.
    log('tabs', e);
    return false;
  }
  if (!m || text == null || epOf(m) <= notesEpNow()) return false;
  const other = storedElsewhere();
  // That tab's documents still being read: the join saves once they are in, and that save syncs.
  if (other === 'reading') return true;
  if (other != null) mergeIn(other, false);
  takeNotes(m, text);
  // The notes name another account than the one this sync is signed in to, or none.
  if (cloud.acct === cloud.uid) return false;
  cloudStop();
  return true;
}
/** Syncs the log with the account: what changed there is read in, and what changed here is sent (rowsync.ts). Every save, a return to the app, a sign-in and "Sync Now" run this one step. */
export async function cloudSync(): Promise<void> {
  if (!cloud.on || !syncMayStart() || notesMoved()) return;
  return rowSync();
}

/* ---------- one record in two places after another tab's save is merged ---------- */

/* One session or cardio entry in two half-month documents after a merge: one phone moved it to another half-month
   while the other edited it where it was, neither seeing the other's change (the move takes it out of one document, a
   change the edit keeps there, and puts it in the other). The copy edited later is kept, by each copy's own record
   time, and the other is put aside in Recently deleted and counted as a clash, as a record edited on two devices is
   decided and said (S-11). Where a copy's time is not known (sent by a build that keeps none), reading the log decides,
   as before (normalize.ts dedupe). Weigh-ins and tape measurements keep the day they were taken, so they never move. */
/** Takes out of `parts` each copy of a session or cardio entry held twice that a later edit of its other copy outranks (above); returns them, to be put aside. */
function laterCopiesKept(
  parts: Record<string, Rec | null>,
  stat: { conflicts: number; byTime?: number }
): { kind: 'session' | 'cardio'; x: Rec & { id: string; date: string } }[] {
  const copies = new Map<string, { doc: string; k: string; id: string; t: number | undefined }[]>();
  for (const doc in parts)
    if (doc.startsWith('s-'))
      for (const k of movingLists(doc))
        for (const id of idsIn(parts[doc], k)) {
          const key = recordKey(k, id);
          copies.set(key, [...(copies.get(key) || []), { doc, k, id, t: knownTime((cloud.recAt[doc] || {})[key]) }]);
        }
  const out: { kind: 'session' | 'cardio'; x: Rec & { id: string; date: string } }[] = [];
  for (const cs of copies.values()) {
    if (cs.length < 2 || cs.some(c => c.t === undefined)) continue;
    const top = Math.max(...cs.map(c => c.t || 0));
    if (cs.filter(c => c.t === top).length !== 1) continue;
    for (const c of cs) {
      if (c.t === top) continue;
      const part = rec(parts[c.doc]) || {};
      const list = arr(part[c.k]) || [];
      const x = list.map(y => rec(y)).find(R => !!R && R.id === c.id);
      parts[c.doc] = { ...part, [c.k]: list.filter(y => !x || rec(y) !== x) };
      // Its time goes with it: a copy no longer held there has none to send or weigh.
      const times = cloud.recAt[c.doc];
      if (times) delete times[recordKey(c.k, c.id)];
      if (x && typeof x.date === 'string')
        out.push({ kind: c.k === 'sessions' ? 'session' : 'cardio', x: { ...x, id: c.id, date: x.date } });
      stat.conflicts++;
      if (stat.byTime !== undefined) stat.byTime++;
    }
  }
  return out;
}
/* A session or cardio entry in its half-month document beside its own copy in Recently deleted, as it was deleted: a
   deletion still landing across two documents (Recently deleted written, the half-month not yet), or a restore on one
   phone meeting the deletion's entry put back on the other (an Undo of Delete for good). Of the two, the later stands,
   by the deletion's moment and the copy's own record time: a deletion is later than the copy it deleted, a restore
   later than the deletion it undid. A copy the account (or the other tab) holds as this phone does is weighed by the
   time it holds it with, so every phone reading the same documents decides alike, never by a time this phone gave it
   for a change it never sent (a delete and Undo, a note typed and typed back): one phone taking the entry out while
   another completes the deletion would leave the record in no place. Where either time is not known (a build that
   keeps none), reading the log decides, as before: the deletion stands (normalize.ts reviveEdited). */
/** Takes out of `parts`' Recently deleted each entry whose copy a later restore keeps in its half-month (above); `there`, the time the account or other tab holds a copy with where it holds that very copy, else undefined. */
function restoresKept(
  parts: Record<string, Rec | null>,
  there: (doc: string, list: string, x: Rec & { id: string }) => number | null | undefined
): void {
  const core = rec(parts['core']);
  const trash = core ? arr(core['trash']) : null;
  if (!core || !trash) return;
  const live = new Map<string, { x: Rec; t: number | undefined }>();
  for (const doc in parts)
    if (doc.startsWith('s-'))
      for (const k of movingLists(doc))
        for (const y of arr((rec(parts[doc]) || {})[k]) || []) {
          const x = rec(y);
          const key = x && typeof x.id === 'string' ? recordKey(k, x.id) : '';
          if (!x || !key || typeof x.id !== 'string') continue;
          const t = there(doc, k, { ...x, id: x.id });
          live.set(key, {
            x,
            t: t === undefined ? knownTime((cloud.recAt[doc] || {})[key]) : knownTime(t ?? undefined)
          });
        }
  const kept = trash.filter(e0 => {
    const e = rec(e0);
    const kind = e ? trashKind(e['kind']) : null;
    const data = e ? rec(e['data']) : null;
    const id = e ? e['id'] : null;
    const at = e ? e['at'] : null;
    if (!e || !data || typeof id !== 'string' || (kind !== 'session' && kind !== 'cardio') || e['clash'] === true)
      return true;
    const c = live.get(recordKey(kind === 'session' ? 'sessions' : 'cardio', id));
    if (!c || c.t === undefined || typeof at !== 'number' || !(c.t > at)) return true;
    return !deletedCopy(c.x, { id, kind, date: typeof e['date'] === 'string' ? e['date'] : '', data });
  });
  if (kept.length !== trash.length) parts['core'] = { ...core, trash: kept };
}
/** The time document `data` holds record `x` of `list` with, by `times`, where it holds that very copy (null for none known); undefined where it holds another copy or none. */
function heldWith(
  data: unknown,
  times: Record<string, number> | null,
  list: string,
  x: Rec & { id: string }
): number | null | undefined {
  const y = (arr(rec(data)?.[list]) || []).find(z => rec(z)?.['id'] === x.id);
  if (y === undefined || Hx(y) !== Hx(x)) return undefined;
  return times ? (times[recordKey(list, x.id)] ?? null) : null;
}
/** Each session and cardio entry the log holds, by its record key: its copy, its document and its time there. */
type Held = Map<string, { list: 'sessions' | 'cardio'; x: Rec & { id: string }; doc: string; t: number | undefined }>;
/** What the log holds now, for keepLastCopies to read after a merge. */
function heldNow(): Held {
  const out: Held = new Map();
  const parts = chunksOf(state);
  for (const doc in parts)
    if (doc.startsWith('s-'))
      for (const list of ['sessions', 'cardio'] as const)
        for (const y of arr((rec(parts[doc]) || {})[list]) || []) {
          const x = rec(y);
          if (!x || typeof x.id !== 'string') continue;
          const key = recordKey(list, x.id);
          out.set(key, { list, x: { ...x, id: x.id }, doc, t: (cloud.recAt[doc] || {})[key] });
        }
  return out;
}
/* A session or cardio entry held twice is decided on each device by itself, which writes out the copy it did not
   keep: here by the later edit (laterCopiesKept), on a build before this rule by the log's (normalize.ts dedupe: more
   sets, then the later date). Two devices that decide differently at the same moment write out both copies, and the
   record is in no document, both copies in Recently deleted as put aside. A device that finds a record it held gone
   that way, with no deletion of it in Recently deleted, puts its own copy back, with its time, so the account holds it
   once again and every device takes it from there. The same for a record this device put back since the copy it last
   agreed held it in Recently deleted (`back`): a restore here and a deletion there, neither seeing the other, take it
   out of one document each, and a copy put back is never left in no place by a deletion it had not seen, as the rows
   decide a put-back against a deletion (rowsrule.ts decide). */
/** Puts back each record `before` held that a merge left in no document, only copies put aside of it in Recently deleted or put back here since (`back`, record keys) (above). */
function keepLastCopies(before: Held, back0: ReadonlySet<string> = new Set()): void {
  const now = new Set([
    ...state.sessions.map(x => recordKey('sessions', x.id)),
    ...state.cardio.map(x => recordKey('cardio', x.id))
  ]);
  const back = [...before.entries()].filter(([k, h]) => {
    if (now.has(k)) return false;
    const kind = h.list === 'sessions' ? 'session' : 'cardio';
    const of = (t: Trashed): boolean => t.kind === kind && t.id.startsWith(h.x.id + '-dup') && !!t.clash;
    return (back0.has(k) || state.trash.some(of)) && !state.trash.some(t => t.kind === kind && t.id === h.x.id);
  });
  if (!back.length) return;
  const put = (list: 'sessions' | 'cardio'): Rec[] => back.filter(([, h]) => h.list === list).map(([, h]) => h.x);
  setState(
    normalize({
      ...state,
      sessions: [...state.sessions, ...put('sessions')],
      cardio: [...state.cardio, ...put('cardio')]
    })
  );
  for (const [k, h] of back) {
    const t = knownTime(h.t);
    if (t !== undefined) (cloud.recAt[h.doc] = cloud.recAt[h.doc] || {})[k] = t;
  }
  log('sync-kept', { back: back.map(([k]) => k) });
}
/* Put back here since: held in the log here, its copy last agreed in Recently deleted, and still in Recently deleted
   where it is read now (the account, or the other tab's save). One no longer there was deleted for good elsewhere, or
   left this log by a merge whose write never landed (an edit made elsewhere revived it), and is not this phone's
   put-back to keep. */
/** The record keys of `held` whose copy last agreed (`agreedTrash`) and read now (`thereTrash`) is in Recently deleted, by its entries' ids (above). */
function putBackSince(held: Held, agreedTrash: readonly string[], thereTrash: readonly string[]): Set<string> {
  const ids = new Set(agreedTrash),
    there = new Set(thereTrash);
  return new Set(
    [...held.keys()].filter(k => {
      const id = k.slice(k.indexOf('/') + 1);
      return ids.has(id) && there.has(id);
    })
  );
}
/** Puts the copies `laterCopiesKept` took out in Recently deleted, as copies put aside beside the ones the log keeps. */
function putCopiesAside(aside: readonly { kind: 'session' | 'cardio'; x: { id: string; date: string } }[]): void {
  if (!aside.length) return;
  for (const a of aside) putAside(state.trash, a.x, a.kind);
  setState(normalize(state));
}

/* ---------- starting and stopping ---------- */

/* Set once the first cloud check has finished either way, so the welcome
   card never flashes on a device that is about to load your cloud copy. */
/** Whether the first cloud check has finished, either way. */
export let cloudChecked = false;
/** The account's store as the sync reaches it, every request through the gate (gate.ts), so no step can send or take in past another copy's commit; the suites' phones reach theirs through it too. */
export function storeOf(raw: CloudDb): CloudDb {
  const { rows, errors } = raw;
  const guarded = rows.guarded;
  return {
    errors,
    rows: {
      push: (list, top) => gated(() => rows.push(list, top)),
      pull: (since, most) => gated(() => rows.pull(since, most)),
      digest: () => gated(() => rows.digest()),
      list: (since, most) => gated(() => rows.list(since, most)),
      ...(guarded ? { guarded: () => gated(() => guarded.call(rows)) } : {})
    },
    collection: p => {
      const c = raw.collection(p);
      const gone = c.remove;
      return { get: () => gated(() => c.get()), remove: gone && (only => gated(() => gone.call(c, only))) };
    }
  };
}
/** The account signed in to, by the backend that defines window.ironlogCloud (scripts/cloud-supabase.js); null when signed out. */
async function cloudProvider(): Promise<{ db: CloudDb; userId: string } | null> {
  if (typeof window.ironlogCloud !== 'function') return null;
  const p = await window.ironlogCloud();
  return p && p.db && p.userId ? { db: storeOf(p.db), userId: String(p.userId) } : null;
}
/* A start under way (cloudInit), settled once it has decided whether the
   sync is on, before its first sync; and whether the first sync of the
   latest start is not yet tried (the first page waits for it, today.ts). */
let starting: Promise<void> | null = null;
let starts = 0;
let firstPull = false;
/** Settles once no start of the sync is under way, so the sync then reads on or off: what a sign-in says waits for it. */
export async function cloudDecided(): Promise<void> {
  while (starting) await starting;
}
/** Whether the sync has started and its first pull is not yet tried: the first page shows only the logo until it is, so it never flashes before the account's log. It waits for the pull to be tried, not to come through, which with no answer it never does. */
export const cloudFirstPull = (): boolean => cloud.on && firstPull;
/* ---------- signing in: which log the phone holds ---------- */

/* The sync notes belong to one account (cloud.acct), and the log on the
   phone is the one they describe. Signing in to another account on this
   phone (V's call of 2026-10-20) is settled here, before any sync, by one
   rule for every path:
   - The log kept aside for the account signed in to, if there is one, comes
     back with its own notes, so it syncs as a continuation: what that account
     changed or deleted meanwhile stands. Taken back without its notes it
     synced as a first link, undoing edits and bringing back deletions on
     every phone. It is looked for whenever the notes do not
     name this account, also when they name none (Sign out, a restore, Copy
     my log in, demo data and Erase everything forget them), which would
     otherwise leave it aside for good.
   - The log here: when the notes name another account and it holds
     something of the lifter's, the question (Add it to this account, Use
     this account's log, Cancel). Add it: the log here is added, as a first
     link when nothing is kept aside for this account, else joined to the log
     kept aside, whose records win a clash. Use this account's log: the log
     here is kept aside for its account first, and a phone with no room for
     the copy keeps what it has. Cancel: nothing changes and the sign-in is
     undone. Notes that name no account have no one to ask about: the log here
     is added, as a first link adds it. Only what is the lifter's is added to
     a log kept aside (never demo data or a ready-made routine as it came),
     and with nothing of theirs here that log comes back as it was.
   - Nothing is left half done: the log is replaced and saved, then the notes
     naming this account; a save the phone refuses puts both back as they
     were and undoes the sign-in, so the next start never syncs one account's
     log under the other's notes. Undo is cleared once the log is
     another account's: a step held the log before, and undoing it would sync
     that log into this account.
   - One tab at a time: every tab hears a sign-in, and each would ask and act
     on the notes it read before. The rule runs under a lock the browser
     gives one tab at a time (Web Locks), and a tab that waited reads the
     notes, and the log with them, as the other tab left them, so it finds the
     switch made. A browser without Web Locks (Safari before 15.4) runs it at
     once. */
/** Runs fn in one tab of this app at a time (above); at once where the browser has no Web Locks. */
async function oneTab<T>(fn: () => Promise<T>): Promise<T | undefined> {
  return accountWork(fn);
}
/** The notes as stored now, and the log with them when another tab moved them to another account: a tab acts on what is stored, not on what it read before (above). */
function readStored(): void {
  let m: Rec | null = null,
    text: string | null = null;
  try {
    text = notesStored();
    m = rec(parseJson(text || 'null'));
  } catch (e) {
    log('tabs', e);
  }
  if (!m) return;
  const now = typeof m.acct === 'string' ? m.acct : null;
  /* The same account and log: notes the other tab wrote and this one has not heard are joined in. Notes of a later log
     for the same account (the other tab signed out and in again) are another log's, taken whole below with the log they
     describe: joined, this tab's notes of the log before went on as current, and its next sync read the log that tab
     emptied as every session deleted. */
  if (now === cloud.acct && epOf(m) <= notesEpNow()) {
    if (epOf(m) === notesEpNow() && text !== notesSeenNow()) joinNotes(m, text);
    notesAt(epOf(m));
    return;
  }
  notesAt(epOf(m));
  notesRead(text);
  notesPut(notesIn(m, 'tabs'));
  cloud.acct = now;
  setState(loadNow());
  resyncLocalH();
  fx.render();
}
/** Undoes the sign-in through the account service alone, waited for, so a tab waiting its turn finds it signed out: the notes and the log stay as they were. */
async function undoSignIn(): Promise<void> {
  const A = AUTH();
  if (!A) return;
  try {
    await A.signOut();
  } catch (e) {
    log('auth', e);
  }
}
/** Whether the log on this device holds anything the lifter made, as a first link reads it (madeHere). */
function holdsLog(): boolean {
  return madeHere(state);
}
/** Keeps the log here aside for its account, with its notes, as it stands once written (a set ticked while the copy is written makes a second copy): 'room' when the phone has no room for it. */
async function keepHere(from: string): Promise<'kept' | 'room' | 'busy'> {
  // Every note of the log, the rows' with them: one left behind would say nothing of what this log last agreed, and a record deleted meanwhile on another phone would come back with it.
  const notes = { ...notesHeld(), rows: rowsKept(from, notesEpNow()) };
  for (let i = 0; i < KEEP_TRIES; i++) {
    const text = storedJson(state);
    if (!(await keepAside(from, text, notes))) return 'room';
    if (storedJson(state) === text) return 'kept';
  }
  // Changed under every copy, which taps cannot do.
  log('aside', new Error('the log kept changing while it was being kept aside'));
  return 'busy';
}
/** Settles which log the phone holds for the account signed in to (above): false when the sync must not start. */
async function takeAccount(id: string): Promise<boolean> {
  readStored();
  const from = cloud.acct;
  if (from === id) return true;
  const aside = await asideOf(id);
  /* Notes that name no account describe no account's log (they were
     forgotten, or came from a build before accounts): signing in with them
     is a first link, which keeps everything and judges nothing deleted. Kept
     as a continuation, a stale write from a tab signed out mid-sync could
     make an empty log read as deletions. */
  if (!from && !aside) {
    notesPut(null);
    // The phone's log goes into the account, and a workout set aside for an edit with it.
    parkedRetag('', id);
    return true;
  }
  // Whether the log here holds anything of the lifter's, read before anything changes.
  const mine = holdsLog();
  let use = false;
  if (from && mine) {
    const a = await fx.ask(
      'A log from another account is on this phone.',
      "Add it to this account, or use this account's log?\n\nUsing this account's log keeps the other one on this phone until that account signs in here again.",
      'Add It to This Account',
      "Use This Account's Log"
    );
    if (a === 'cancel') {
      // Nothing merges without an answer.
      await undoSignIn();
      return false;
    }
    use = a === 'alt';
  }
  const before = {
    // The workout as a copy: the one open is written over by the log taken in (store.ts sameWorkout).
    state: { ...state, draft: structuredClone(state.draft) },
    notes: notesHeld(),
    rows: from ? rowsKept(from, notesEpNow()) : null,
    acct: cloud.acct,
    ep: notesEpNow()
  };
  if (use && from) {
    const k = await keepHere(from);
    if (k !== 'kept') {
      if (k === 'room') fx.say('noRoomOther');
      await undoSignIn();
      return false;
    }
  }
  // The log for this account and the notes it goes with: the one kept aside for it, with its own, or a first link's (none).
  /* With nothing of the lifter's here, the log kept aside comes back as it
     was; with something, what is the lifter's is joined to it, never demo
     data or a ready-made routine left as it came, which would put demo sessions
     and a second starter routine into the account. */
  const own = (): State => {
    const o: State = { ...state, routines: state.routines.filter(r => !plainTemplate(r) && !routineEmpty(r)) };
    stripDemo(o);
    return o;
  };
  const next = use
    ? aside
      ? aside.state
      : normalize(null)
    : aside
      ? mine
        ? joinLogs(aside.state, own())
        : aside.state
      : null;
  // Two workouts in progress: the one here stays open, and the one kept aside goes to History (joinLogs), said once the switch holds.
  const both =
    !use && !!aside && mine && !!state.draft && !!aside.state.draft && aside.state.draft.id !== state.draft.id;
  notesPut(aside ? notesIn(aside.notes, 'aside') : null);
  if (next) {
    setState(next);
    saveNow();
    // A log larger than localStorage takes goes to the database alone (logstore.ts): its notes wait until it is there.
    await logWritten();
  }
  cloud.acct = id;
  newEp();
  if (aside) rowsPut(aside.notes['rows'], id, notesEpNow());
  // A device whose storage failed its check at start writes nothing, so there is nothing to keep in step there.
  const written = !device.boot || ((!next || device.ok) && saveMeta());
  if (!written) {
    setState(before.state);
    notesPut(before.notes);
    cloud.acct = before.acct;
    notesAt(before.ep);
    if (from) rowsPut(before.rows, from, before.ep);
    // The log as it was, which the phone held before, and the notes that go with it.
    saveNow();
    saveMeta();
    if (use && from) await dropAside(from);
    fx.render();
    fx.say('accountNotSaved');
    await undoSignIn();
    return false;
  }
  if (next) {
    undoForget();
    resyncLocalH();
    fx.render();
  }
  // The log here taken into the account (added, or the account's first): a workout set aside for it goes too.
  if (!use) parkedRetag(from || '', id);
  if (both) fx.say('workoutStaysOpen');
  // The copy kept for this account is the log in use now, saved here with its notes.
  if (aside) await dropAside(id);
  return true;
}
/* A tab that cannot reach its log (storage.ts logLost) syncs nothing: its log may lack what another tab saved, and the
   notes describe the log in the database. */
/** Whether the sync may run in this tab (above): what cloudInit, every send and every read ask first, and the phones of tests/sim.js too. */
export const syncMayStart = (): boolean => !device.away;
/** Starts the sync for the account signed in, if there is one: the first pull, then every save flushes. */
export async function cloudInit(): Promise<void> {
  /* A start under way is joined: this call waits for its answer, which is
     this call's too, rather than reading the sync as off while it is still
     deciding (a sign-in made meanwhile would say "Signed in. Syncing your
     log." and nothing sync). A start of its own after it
     would ask again a question just answered Cancel (tests/storage-sync.js, S-14). */
  if (starting) {
    await starting;
    return;
  }
  if (cloud.on || !syncMayStart()) return;
  const run = ++starts;
  let decided = (): void => {};
  const mine = new Promise<void>(r => {
    decided = r;
  });
  starting = mine;
  const decide = (): void => {
    if (starting === mine) starting = null;
    decided();
  };
  try {
    const pv = await cloudProvider();
    if (!pv) return;
    const db = pv.db,
      id = pv.userId;
    // Settled one tab at a time (takeAccount); a tab that waited its turn checks the account is still the one signed in.
    const go = await oneTab(async () => {
      const now = await cloudProvider();
      return !!now && now.userId === id && (await takeAccount(id));
    });
    if (!go) return;
    if (cloud.acct !== id) newEp();
    cloud.acct = id;
    saveMeta();
    cloud.db = db;
    cloud.uid = id;
    cloud.on = true;
    firstPull = true;
    setCloud('connecting');
    decide();
    if (ui.tab === 'settings') fx.render();
    await cq(cloudSync);
  } catch (e) {
    // The backend could not be reached or refused the sign-in: the app stays on this device alone, and the account panel offers a retry. Its reason is kept.
    log('auth', e);
    cloud.on = false;
    setCloud('local');
  } finally {
    decide();
    if (run === starts) firstPull = false;
    cloudChecked = true;
    // The first page waits for this check (a splash until then): after a sign-out too.
    if (
      ui.tab === 'today' &&
      !ui.modal &&
      (fx.obGate() || (!state.settings.onboarded && !state.draft && !state.sessions.some(s => !s.demo)))
    )
      fx.rerenderKeepScroll();
  }
}
/** Stops the sync. forget: the log or the account is gone, so the sync
    notes go too; else they stay with the copy kept, so signing back in to
    that account merges against them, as a sync does (as a first link the
    kept copy would undo edits and bring back deletions made since on other
    phones). A log replaced while signed out (Erase everything, a backup
    restored, Copy my log in, demo data loaded) forgets them, since the notes
    describe a log that is no longer here. */
export function cloudStop(forget?: boolean): void {
  clearTimer(cloud.t);
  cloud.on = false;
  cloud.db = null;
  cloud.uid = null;
  if (forget) {
    cloud.acct = null;
    notesPut(null);
    newEp();
  }
  cloud.retry = 0;
  saveMeta();
  setCloud('local');
}

/* ---------- another tab, and leaving the page ---------- */

/* Two tabs (or the app and a second window) must not overwrite each other:
   each writing its whole state, the one that saved last would erase what the
   other had saved. So each tab hears the other's save and merges it into its own
   state, record by record, with this tab's last save as the base: changes
   made only there are taken, changes made only here are kept. Content is
   compared with canon(), which ignores key order, so two tabs holding the
   same data never keep rewriting it back and forth. */
function onStorage(ev: StorageEvent): void {
  if (ev.storageArea && ev.storageArea !== localStorage) return;
  if (ev.key === KEY || ev.key === WAL_KEY || ev.key === SYNC_KEY) tabsHeard = true;
  if (ev.key === SYNC_KEY && ev.newValue) {
    try {
      const m = rec(parseJson(ev.newValue));
      if (m && epOf(m) < notesEpNow()) {
        // Written by a tab that had not yet heard these notes (saveMeta, above): these stand, written back.
        log('tabs', new Error('older sync notes from another tab; this tab wrote its own back'));
        saveMeta();
      } else if (m && epOf(m) === notesEpNow() && (typeof m.acct === 'string' ? m.acct : null) === cloud.acct) {
        /* The same log and account: joined (joinNotes), and written back when this tab held something they lacked, once
           this tab has taken in the log they describe, as notesCatchUp waits for it. Joined while that log was still being
           read, the other tab's record times read as this tab's own when the log was joined after, so a record both tabs
           changed was decided as with no times: the other tab's copy was kept over a later edit made here. Not yet
           joined, they are when this tab next writes its notes (saveMeta). */
        if (storedElsewhere() == null && joinNotes(m, ev.newValue)) saveMeta();
      } else if (m) takeNotes(m, ev.newValue);
    } catch (e) {
      log('tabs', e);
    }
    return;
  }
  if (kept.db) {
    if (ev.key === WAL_KEY) {
      // Another tab's save, read from the write-ahead copy as stored now (a later write's own event follows).
      const o = storedElsewhere();
      if (o != null && o !== 'reading') mergeIn(o, false);
    } else if (ev.key === KEY && ev.newValue != null && ev.newValue !== kept.moved)
      // A tab still on an older build saved the whole log where it keeps it: joined against its save before.
      takeOlder(ev.newValue, ev.oldValue ?? kept.moved);
    return;
  }
  if (ev.key !== KEY || ev.newValue == null || ev.newValue === device.lastSaved) return;
  /* A write since replaced: by this tab, which merged what was stored before
     it wrote (saveNow), or by another, whose own event follows. */
  const text = ev.newValue;
  try {
    if (localStorage.getItem(KEY) !== text) return;
  } catch (e) {
    // Storage unreadable now: the write is read from the event, as before.
    log('tabs', e);
  }
  mergeIn(
    {
      raw: textOf(text),
      take: () => {
        device.lastSaved = text;
      }
    },
    false
  );
}
/** A saved log's text read, or undefined when it cannot be (mergeIn then keeps this tab's save). */
function textOf(t: string): unknown {
  try {
    return parseJson(t);
  } catch (e) {
    log('tabs', e);
    return undefined;
  }
}
/* An older build keeps the log as one text in localStorage, which this build moved into the database at its first start
   and left there (logstore.ts). A save an older build writes there afterwards (a tab not yet updated, or an older build
   opened later) is joined in as another tab's: against its own save before it, so what it changed is taken and nothing
   it never had reads as deleted; with no save before it (the text was let go to make room), against an empty log, so
   it only adds. */
/** Joins in a save an older build wrote in localStorage after the log moved to the database, against `base`, the text it had before ('' none). */
export function takeOlder(text: string, base: string): void {
  let b: unknown;
  try {
    b = base ? parseJson(base) : normalize(null);
  } catch (e) {
    // Its save before cannot be read: joined against an empty log, so it only adds.
    log('tabs', e);
    b = normalize(null);
  }
  mergeIn({ raw: textOf(text), take: () => movedIs(text), base: b }, false);
}
/** Whether another tab has written the log or the notes while this one was open: then each save notes its records'
    times at once (saveNow), for the other tab to merge it by. */
let tabsHeard = false;
/** The record times in the notes another tab last wrote, where they are its and not yet taken in here; else null. */
function otherTabTimes(): Record<string, Record<string, number>> | null {
  try {
    const text = notesStored();
    if (text == null || text === notesSeenNow()) return null;
    const m = rec(parseJson(text));
    if (!m || epOf(m) !== notesEpNow() || (typeof m.acct === 'string' ? m.acct : null) !== cloud.acct) return null;
    return notesIn(m, 'tabs').recAt;
  } catch (e) {
    // Notes unreadable now: the other tab's copy is kept where both changed one record, as with no times.
    log('tabs', e);
    return null;
  }
}
/* Another tab's save merged into this tab's log: taken whole when this tab
   has nothing unsaved, else three ways against this tab's last save; what
   was only here is saved back so the other tab has it too. own: the merge is
   this tab's own save's (saveNow), which then saves whatever it holds. */
function mergeIn(from: OtherSave & { base?: unknown }, own: boolean): void {
  let incoming: State,
    base: State | null = null;
  try {
    const raw = from.raw;
    // A save is a record; anything else (null, a number) would read as an empty log, every record in it deleted.
    if (!rec(raw)) throw new Error('another tab saved something that is not a log');
    incoming = normalize(raw);
  } catch (e) {
    log('tabs', e);
    // Not merged: what the other tab saved cannot be read, so this tab's own save goes ahead over it.
    if (own) {
      from.take();
      saveNow();
    }
    return;
  }
  try {
    const b = 'base' in from ? from.base : savedBase();
    base = b == null ? null : normalize(b);
  } catch (e) {
    // This tab's own last save cannot be read back: the other tab's copy is taken whole, as with no base. Its reason is kept.
    log('tabs', e);
    base = null;
  }
  // The other tab's record times, as it wrote them with this save, read before this tab writes its own notes.
  const other = otherTabTimes();
  // This tab's edits not yet noted keep their own time: noted before the other tab's save is merged in (the rule
  // above resyncLocalH).
  trackEdits();
  const held = heldNow();
  const back = putBackSince(
    held,
    base ? base.trash.map(t => t.id) : [],
    incoming.trash.map(t => t.id)
  );
  const stat: { conflicts: number; byTime: number; lost: Lost[] } = { conflicts: 0, byTime: 0, lost: [] };
  // The workout here before the merge: the copy that may lose it (below), and what is then said.
  const dr0 = state.draft;
  let kept: Kept = null;
  if (!base || canon(state) === canon(base)) setState(incoming);
  else {
    // Each session both tabs changed, joined first (tabsJoin), so the merge below holds one copy of it.
    const J = tabsJoin(base, state, incoming, other, stat);
    const L = chunksOf(J.mine),
      Rr = chunksOf(J.theirs),
      B = chunksOf(base),
      parts: Record<string, Rec | null> = {};
    /* A record changed in both tabs keeps the later edit, by each record's time, as on two phones: the other tab
       writes its records' times with its save (saveNow), and this tab has just noted its own. Where either is unknown
       (a tab on a build that keeps none, or one whose times were not yet written), the other tab's copy: letting this
       tab's own copy win on its own save loses what the other tab logged: a tab behind takes away the other's new
       workout and its sets, a change typed loses to a later tick, and Undo takes back the other tab's edit
       (tests/storage-sync.js S-6). A tab shown again takes in the other's saves first (onVisibility), so a clash needs
       both tabs changing one item before either hears the other, a moment; the words then say whose copy was kept
       (conflictNote). */
    for (const id of new Set([...Object.keys(L), ...Object.keys(Rr), ...Object.keys(B)]))
      parts[id] = mergeChunk(
        id,
        baseOf(id, B[id] || emptyChunk(id)),
        L[id] || emptyChunk(id),
        Rr[id] || emptyChunk(id),
        clashRule(id, other ? other[id] || null : null, true),
        stat
      );
    for (const id in parts) recordTimesAfter(id, L[id], Rr[id], parts[id], other ? other[id] || null : null);
    // A session joined here is the merge's own copy: timed just past both tabs' copies, as the rows time a join.
    for (const [key, over] of J.joined)
      for (const doc in parts)
        if (idsIn(parts[doc], 'sessions').has(key.slice(key.indexOf('/') + 1)))
          (cloud.recAt[doc] ??= {})[key] = over + 1;
    restoresKept(parts, (doc, list, x) => heldWith(Rr[doc], other ? other[doc] || null : null, list, x));
    const aside = laterCopiesKept(parts, stat);
    setState(assemble(parts));
    // Undo of a change kept here over the other tab's copy goes back to that copy (undoKeeps).
    undoKeeps(stat.lost);
    putCopiesAside(aside);
    /* The copy of the workout that lost the merge keeps its sets, as on two phones (keepLost): this tab's when it held
       something logged the other tab's save lacked, the other tab's when it did and this tab's copy stood. Logged means
       a set ticked or changed once ticked, or cardio entered: a load being typed or a question answered is no reason to
       keep a workout the other tab discarded (else Discard in one tab while a load is typed in the other brings the
       workout back in History). Without this, a set ticked in a tab behind, in a workout the other tab had finished,
       would be dropped without a word. */
    const agreed = base.draft;
    if (changedSince(dr0, agreed)) kept = keepLost(dr0, state.draft, agreed, true, true);
    if (changedSince(incoming.draft, agreed)) keepLost(incoming.draft, state.draft, agreed, true, true);
  }
  keepLastCopies(held, back);
  from.take();
  /* The other tab's notes describe the log just taken in, so they are joined now, and their record times decide what
     the account is sent next. Their own storage event may have come while that log was still being read, when they
     were not taken in (onStorage), and a tab frozen in the background may hear none: a pass deciding on the log alone
     read the other tab's last edit, not yet sent, as no edit, and took the account's older copy over it. */
  notesCatchUp();
  clearTimer(saveT);
  saveT = null;
  invalidate();
  resyncLocalH();
  /* Anything that was only here goes back out, so the other tab has it too (and this tab's own save, made, is noted for
     the sync). Two logs holding the same records in another order hold nothing only here: saved for that, each tab's
     save made the other's join save its own order back, without end, and nothing reached the account meanwhile. */
  if (own || canon(inIdOrder(state)) !== canon(inIdOrder(incoming))) saveNow();
  if (!ui.modal) fx.rerenderKeepScroll();
  else fx.render();
  conflictNote(stat, true);
  // What became of what was done here, when the workout it was done in was closed in the other tab.
  if (kept) draftNote(dr0, kept, 'in another tab');
}
/** A log with its dated records in the order of their ids, so two logs that hold the same records in another order compare equal (mergeIn). */
function inIdOrder(S: State): State {
  const byId = <T extends { id: string }>(L: T[]): T[] =>
    [...L].sort((x, y) => (x.id < y.id ? -1 : x.id > y.id ? 1 : 0));
  return {
    ...S,
    sessions: byId(S.sessions),
    cardio: byId(S.cardio),
    bodyweights: byId(S.bodyweights),
    measurements: byId(S.measurements)
  };
}
/* Two tabs that change one session before either has heard the other's save hold two copies of it. Where the two hold
   different sets (one ticked a set the other's copy lacks), the later copy kept whole would drop a set, so the two are
   joined against the last save both shared, known whole here (this tab's own, which the other read): set by set, and
   field by field, the later copy's value where both changed one, by each copy's own record time, else the other tab's,
   as the rows join two phones' copies of a session lately a workout (rowsync.ts joinSession). Any other change of one
   session in both tabs is one record edited in two tabs (clashRule), said and taken back as such. */
/** `mine` and `theirs` with each session whose two changed copies hold different sets replaced by the two joined, and each joined session's record key with the later of its two times (above). */
function tabsJoin(
  base: State,
  mine: State,
  theirs: State,
  times: Record<string, Record<string, number>> | null,
  stat: { conflicts: number; byTime: number; lost: Lost[] }
): { mine: State; theirs: State; joined: [string, number][] } {
  const joined: [string, number][] = [];
  const by = new Map<string, Session>();
  const timeIn = (S: Record<string, Record<string, number>> | null, key: string): number | undefined => {
    for (const doc in S || {}) {
      const t = knownTime((S || {})[doc]?.[key]);
      if (t !== undefined) return t;
    }
    return undefined;
  };
  for (const a of mine.sessions) {
    const b = theirs.sessions.find(x => x.id === a.id),
      o = base.sessions.find(x => x.id === a.id);
    if (!b || !o) continue;
    const ca = canon(a),
      cb = canon(b),
      co = canon(o);
    if (ca === cb || ca === co || cb === co || canon(a.ex) === canon(b.ex)) continue;
    // Sets are joined by their row ids: a session saved before sets had them gets new ones in each tab as it is edited,
    // so the two copies' sets cannot be told apart, and the later copy is kept whole (clashRule).
    if (!o.ex.every(e => e.sets.every(x => typeof x.rid === 'string'))) continue;
    const key = recordKey('sessions', a.id);
    const tm = timeIn(cloud.recAt, key),
      tt = timeIn(times, key);
    const timed = tm !== undefined && tt !== undefined;
    const theirsLater = !timed || tt > tm;
    const c0 = stat.conflicts;
    by.set(a.id, mergeSession(o, a, b, theirsLater, stat));
    // A value chosen between the two is said as the merge says it, and Undo of the change here goes back to the other's copy.
    const n = stat.conflicts - c0;
    if (n && timed) stat.byTime += n;
    if (n && !theirsLater) stat.lost.push({ key, base: Hx(o), copy: b });
    joined.push([key, Math.max(tm ?? 0, tt ?? 0)]);
  }
  if (!by.size) return { mine, theirs, joined };
  const put = (S: State): State => ({ ...S, sessions: S.sessions.map(x => by.get(x.id) || x) });
  return { mine: put(mine), theirs: put(theirs), joined };
}
function onVisibility(): void {
  if (document.visibilityState === 'hidden') {
    if (saveT) saveNow();
    wholeOnHide();
    if (cloud.on) syncNow();
  } else {
    /* Shown again: what another tab saved meanwhile is taken in first, since a hidden page may hear none of it, so a
       change made here next is the later one and is kept (else it meets that save unheard, and loses to it). */
    const cur = storedElsewhere();
    if (cur != null && cur !== 'reading') mergeIn(cur, false);
    if (cloud.on && Date.now() - (cloud.last ?? 0) > SYNC_MS.pullAfter) cq(cloudSync);
  }
}
function onPageHide(): void {
  if (saveT) saveNow();
  wholeOnHide();
  if (editsPending()) trackEdits();
}
/** Whether the last save wrote only the documents its changes named (saveWaiting), not every one that changed. */
let namedSince = false;
/* A change names the documents it touches for its save to make only those into text, and the suites check that it
   touched no other. As the page is hidden or left, the log is written whole once more after such a save, so a document
   a change touched without naming it would be on the phone all the same: what it costs is one whole save, at a moment
   the lifter is not waiting on. */
/** Writes every document that changed, where the last save wrote only those its changes named (above). */
function wholeOnHide(): void {
  if (!namedSince || !device.boot || storedElsewhere() != null) return;
  try {
    writeLocal();
    namedSince = false;
    // A save refused before is said as over once this write is in, as a later save says it.
    const was = device.ok;
    device.ok = true;
    if (!was) fx.setSaveState();
  } catch (e) {
    // Refused, as any save the phone refuses: Not saving until a write succeeds, and that one writes every document.
    device.ok = false;
    log('storage', e);
    fx.setSaveState();
  }
}

/** What the sync part ran as the page loaded, in its order: the sync notes
    read from this device, the device id, the notes forgotten when no save
    was readable, this device's hashes of the log, then the listeners for
    another tab's save and for the page being hidden or left. Called once,
    from main.ts at start, after storageStart(). */
export function syncStart(): void {
  // Notes an older build kept are this build's from its first start (storage.ts).
  notesTakenOver();
  try {
    const text = notesStored();
    const m = rec(parseJson(text || 'null'));
    notesRead(text);
    if (m) {
      notesPut(notesIn(m, 'sync-meta'));
      cloud.devId = typeof m.devId === 'string' ? m.devId : null;
      cloud.acct = typeof m.acct === 'string' ? m.acct : null;
      notesAt(epOf(m));
    }
  } catch (e) {
    log('sync-meta', e);
  }
  if (!cloud.devId) cloud.devId = 'dev-' + uid();
  /* No readable local data at startup (unreadable save, or storage cleared but
     the sync notes survived): the fresh state here is not an edit. Forget what
     was last agreed with the cloud, so the first pull adopts the cloud copy
     instead of the first flush writing an empty state over it. */
  if (!device.hadLocal) {
    // Writes sent from a log no longer here are not this log's: forgotten with the notes, and the rows' notes with them.
    rowsForget();
    notesPut(null);
  }
  resyncLocalH();
  ctxSet({ ep: () => notesEpNow(), stop: rowsStop });
  rowsyncStart({ status: setCloud, fail: cloudFail, mergeStored: t => mergeIn(t, false) });
  // Another tab's save, joined and this tab's save made: once its documents are read from the database, and before the log taken in from the account is written, that log first taken as seen.
  onOtherSave(
    o => mergeIn(o, true),
    o => {
      resyncLocalH();
      mergeIn(o, true);
    }
  );
  // A large write of the log once it ends (logstore.ts bulkWrite): a save made meanwhile is made now, and the notes that
  // waited for it are written once it is in.
  onBulkDone((ok, again) => {
    if (ok) {
      savedNow();
      saveMeta();
    }
    if (again) saveNow();
  });
  window.addEventListener('storage', onStorage);
  document.addEventListener('visibilitychange', onVisibility);
  window.addEventListener('pagehide', onPageHide);
}
