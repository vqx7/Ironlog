/* What changed on this phone, and when: the tracker. It reads the log a moment after the taps pause, notes each
   document's and each record's edit time for the lifter's own changes, and takes what the app wrote on its own,
   or took in from the account or another tab, as seen, so no time moves for it. */

import { hashStr } from './util';
import { parseJson, rec, arr } from './records';
import type { Rec } from './records';
import { CORE_ARR, CORE_FIELDS, chunksOf, emptyChunk } from './chunks';
import { recordKey, storedJson } from './merge';
import { cloud, state } from './store';
import { clearTimer, log } from './storage';
import { KIND, keyOf } from './rowsnotes';
import { saveMeta } from './syncnotes';

/** How long after the taps pause the tracker looks, in milliseconds. */
const TRACK_MS = 800;

/** The keyed records of document `id` (above), each with the hash `hash` gives it. */
export function recordKeys(id: string, chunk: unknown, hash: (x: unknown) => string): Record<string, string> {
  const c = rec(chunk) || {};
  const out: Record<string, string> = {};
  if (id === 'draft') return out;
  const lists =
    id === 'core' ? CORE_ARR : id.startsWith('b-') ? ['bodyweights', 'measurements'] : ['sessions', 'cardio'];
  for (const k of lists)
    for (const x of arr(c[k]) || []) {
      const R = rec(x);
      if (R && typeof R.id === 'string') out[recordKey(k, R.id)] = hash(R);
    }
  if (id === 'core') {
    for (const k of CORE_FIELDS) if (c[k] !== undefined) out[recordKey('', k)] = hash(c[k]);
    const set = rec(c.settings) || {};
    for (const k in set) out[recordKey('settings', k)] = hash(set[k]);
  }
  return out;
}
/** A record's fingerprint as this device's tracker compares it (the fast hash of its text as saved). */
const savedHash = (x: unknown): string => hashStr(storedJson(x));
/** The latest edit time this device holds, a document's or a record's, its own or taken in. */
function latestSeen(): number {
  let t = 0;
  for (const k in cloud.editAt) t = Math.max(t, cloud.editAt[k]);
  for (const d in cloud.recAt) for (const k in cloud.recAt[d]) t = Math.max(t, Math.abs(cloud.recAt[d][k]));
  return t;
}
/** An edit time to write now: `t`, or just after the latest one seen when this device's clock is behind it (above). */
export const laterThanSeen = (t: number): number => Math.max(t, latestSeen() + 1);
/** Notes the records of document `id` the lifter changed since its text `was` (trackEdits): each changed or added at `at`; one gone is forgotten. */
function noteRecords(id: string, was: string | undefined, now: unknown, at: number): void {
  if (was === undefined) return;
  let before: Record<string, string>;
  try {
    before = recordKeys(id, parseJson(was), savedHash);
  } catch (e) {
    log('sync-track', e);
    return;
  }
  const after = recordKeys(id, now, savedHash);
  const times = (cloud.recAt[id] = cloud.recAt[id] || {});
  for (const k in after) if (before[k] !== after[k]) times[k] = at;
  for (const k in times) if (!(k in after)) delete times[k];
}
/* ---------- what left the log ---------- */

/* A record missing from this phone and a record deleted are two things. A file that will not open, a database the
   browser dropped, an older copy of the log or notes ahead of it all leave a log that lacks records nobody deleted, and
   the sync once read each of them as the lifter's deletion and sent it to the account and every other phone. So a
   deletion is noted when it happens (`cloud.gone`): a record that leaves the log while the app is running, by a tap, an
   Undo, or a change of the app's own (Recently deleted's limit), is noted here as it goes. Only a noted one is sent; any
   other record the notes hold and the log lacks is read again from the account (rowsync.ts fetchMissing). The note goes
   once the account has taken the deletion, or once the record is back in the log. */
/** The key of the workout in progress, which leaves the log when it is finished or discarded. */
const OPEN_WORKOUT = keyOf('draft', 'draft');
/** Adds the keys of the records document `D` holds (its lists, Recently deleted, settings and the workout in progress), as rows name them, to `out`. */
function keysOfDoc(D: Rec, out: Set<string>): Set<string> {
  for (const l in KIND) {
    const kind = KIND[l];
    if (!kind) continue;
    for (const x of arr(D[l]) || []) {
      const id = rec(x)?.['id'];
      if (typeof id === 'string') out.add(keyOf(kind, id));
    }
  }
  for (const x of arr(D['trash']) || []) {
    const R = rec(x);
    if (R && typeof R['id'] === 'string' && typeof R['kind'] === 'string') out.add(keyOf(R['kind'], R['id']));
  }
  for (const k in rec(D['settings']) || {}) out.add(keyOf('setting', k));
  if (rec(D['draft'])) out.add(OPEN_WORKOUT);
  return out;
}
/** Every record the log's documents `ch` hold, by the key its row has. */
function keysHeld(ch: Record<string, Rec>): Set<string> {
  const out = new Set<string>();
  for (const id in ch) keysOfDoc(ch[id] || {}, out);
  return out;
}
/** Notes each record a changed document held (its text as last seen, in `was`) that the log, as documents `ch`, holds nowhere now as deleted at `at`, and lets go of the note of one that is back; whether a note changed. */
function noteGone(was: readonly string[], ch: Record<string, Rec>, at: () => number): boolean {
  const before = new Set<string>();
  for (const text of was) {
    try {
      keysOfDoc(rec(parseJson(text)) || {}, before);
    } catch (e) {
      // The text is this page's own writing of the log: one that does not read names no record, and none is noted.
      log('sync-track', e);
    }
  }
  // With no account there is nobody to tell: a log emptied after its account signed out says nothing of the next one's.
  if (!cloud.acct && !cloud.uid) return false;
  if (!before.size && !Object.keys(cloud.gone).length) return false;
  const now = keysHeld(ch);
  let moved = false;
  for (const k of before)
    if (!now.has(k) && cloud.gone[k] === undefined) {
      cloud.gone[k] = at();
      moved = true;
    }
  for (const k in cloud.gone)
    if (now.has(k)) {
      delete cloud.gone[k];
      moved = true;
    }
  return moved;
}
/** How many records the log holds, wherever it holds them. */
function recordCount(): number {
  const S: Rec = state;
  let n = state.trash.length + Object.keys(state.settings).length;
  for (const l in KIND) n += (arr(S[l]) || []).length;
  return n;
}
/** The records the log held when it was last taken as seen (recordCount), and whether a workout was open. */
let seenCount = 0,
  seenOpen = false;
/** Takes both as they are now. */
function countSeen(): void {
  seenCount = recordCount();
  seenOpen = !!state.draft;
}

/* ---------- what changed on this device ---------- */

/* When each document last changed on this device. It decides conflicts, so it
   is tracked per document: an edit to a session never makes an older
   routine edit look new. Kept across reloads. */
/* Called on every save, so it only notes the time; the hashing runs once the
   taps pause, and again before any sync, so logging a set stays instant. */
let trackT: number | null = null;
/** Whether edits are waiting to be noted: the look is due, a change was saved since the last one, or one made is still to be saved (lookAt): a read that takes the log as seen after it notes them first. */
export const editsPending = (): boolean => !!trackT || !!cloud.pendAt || lookScope !== undefined;
/** Each document's text as saved when this device last looked (trackEdits, resyncLocalH): what its records are read against. */
let seenText: Record<string, string> = {};
/** Whether the log has been taken as seen on this page yet (resyncLocalH): a document the look finds no hash for is then new since. */
let seenOnce = false;
/* A change names the documents it touched where it names them (act's core and workout), and the look reads only those:
   a document none of them touched reads as it did at the last look, as the suites check of every change so named. Each
   change adds its documents as it is made, not as it is saved: a look before its save (another tab's save joined first,
   a sync while the taps go on) still reads it. undefined: no change since the last look; null: one touched any
   document. */
let lookScope: Set<string> | null | undefined;
/** Adds documents `only` (any, when null) to those the next look reads (above): for each change as it is made (sync.ts touching), and each save. */
export function lookAt(only: ReadonlySet<string> | null): void {
  if (lookScope === undefined) lookScope = only ? new Set(only) : null;
  else if (lookScope && only) for (const id of only) lookScope.add(id);
  else lookScope = null;
}
/** Whether the save being made is of the app's own change, which notes no edit (markEdit). */
let appSaving = false;
/** Notes that the log changed now (in documents `only`, where the save names them), and looks for the lifter's edits once the taps pause. */
export function markEdit(only?: ReadonlySet<string> | null): void {
  lookAt(only ?? null);
  if (appSaving) return;
  if (!cloud.pendAt) cloud.pendAt = Date.now();
  clearTimer(trackT);
  /* A deletion is noted with the save that makes it, not once the taps pause: an app closed in between, or another tab
     that reads this save, would find the record missing with no word of why, and read it back from the account. */
  if (recordCount() < seenCount || (seenOpen && !state.draft)) trackEdits();
  else trackT = setTimeout(trackEdits, TRACK_MS);
}
/** Notes which documents changed since the last look, and when (editAt). */
export function trackEdits(): void {
  clearTimer(trackT);
  trackT = null;
  const scope = lookScope;
  lookScope = undefined;
  try {
    const ch = chunksOf(state);
    const now = cloud.pendAt || Date.now();
    cloud.pendAt = null;
    // The time written: read once, before any is written here (laterThanSeen).
    let at: number | null = null;
    const stamp = (): number => (at ??= laterThanSeen(now));
    let moved = false;
    const was: string[] = [];
    for (const id of scope || new Set([...Object.keys(ch), ...Object.keys(cloud.localH)])) {
      // Same-device change detection: key order is stable here, so the fast hash is enough.
      const doc = ch[id] || emptyChunk(id);
      const text = storedJson(doc);
      const h = hashStr(text);
      if (cloud.localH[id] !== h) {
        if (cloud.localH[id] !== undefined) {
          cloud.editAt[id] = stamp();
          noteRecords(id, seenText[id], doc, stamp());
          was.push(seenText[id] ?? '{}');
          moved = true;
        } else if (seenOnce) {
          /* A document new since the log was last taken as seen (a half-month's first session, or one moved into it):
             each record in it is an edit made here now, so its clash with another phone's edit of the same record is
             decided by the record's time (clashRule, laterCopiesKept), as an edit in a document already here is. */
          noteRecords(id, storedJson(emptyChunk(id)), doc, stamp());
          moved = true;
        }
        cloud.localH[id] = h;
        seenText[id] = text;
      }
    }
    if (noteGone(was, ch, stamp)) moved = true;
    countSeen();
    if (moved) saveMeta();
  } catch (e) {
    log('sync-track', e);
  }
}
/* After adopting or merging, record the new content as seen without marking
   it as a local edit. The rule that keeps the lifter's edit times right: the tracker notes edits
   only after the taps pause, so before the sync or another tab's save changes the log, the lifter's edits are noted
   (trackEdits), and right after, the log is taken as seen (here). Between the two only what was taken in changes the
   log, so nothing the lifter did is taken as seen unnoted, and nothing taken in is noted as an edit made here. */
/** Takes the log as it is now as this device's last-seen content. */
export function resyncLocalH(): void {
  try {
    const ch = chunksOf(state);
    cloud.localH = {};
    seenText = {};
    seenOnce = true;
    countSeen();
    for (const id in ch) {
      seenText[id] = storedJson(ch[id]);
      cloud.localH[id] = hashStr(seenText[id]);
    }
    for (const id in cloud.meta)
      if (!(id in cloud.localH)) {
        seenText[id] = storedJson(emptyChunk(id));
        cloud.localH[id] = hashStr(seenText[id]);
      }
  } catch (e) {
    log('sync-track', e);
  }
}
/* A change the app makes on its own (a fix of a log an older build saved, made once at start; its own bookkeeping) is
   sent as any change is, but is no edit: the edit time it set was the moment the app made it, which outranked a
   lifter's edit made before it on another phone wherever the two clashed, and lost that edit. The lifter's
   edits made before it are noted first, with their own times; once it is saved, the log is taken as seen, so it moves
   no document's edit time. A document it changed then differs from the copy last agreed, so the flush still sends it,
   with the edit time the document had (cloudFlush). */
/** Saves a change the app made on its own by `save`, and takes the log as seen with it: also one that takes a record out, which a lifter's change notes at once (markEdit). */
export function appSave(save: () => void): void {
  appSaving = true;
  try {
    save();
  } finally {
    appSaving = false;
  }
  seenAsIs();
}
/** Notes the lifter's edits made so far, with their times: before a change the app makes on its own (act's `app`). */
export function editsNoted(): void {
  trackEdits();
}
/** Takes the log as it is now as seen, no edit time moved: once a change the app made on its own is saved (act's `app`), or what the account sent is taken in. What that change took out of the log is noted as deleted (noteGone): the log it is read against is the one this page held a moment ago. */
export function seenAsIs(): void {
  clearTimer(trackT);
  trackT = null;
  cloud.pendAt = null;
  const before = seenText;
  resyncLocalH();
  const was = Object.keys(before).flatMap(id => (before[id] === seenText[id] ? [] : [before[id] ?? '{}']));
  if ((was.length || Object.keys(cloud.gone).length) && noteGone(was, chunksOf(state), () => laterThanSeen(Date.now())))
    saveMeta();
}
