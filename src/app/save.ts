/* The save of the log on this phone: its write, what runs after it, and whether another tab wrote first. Below
   both ways the account is kept (the documents in sync.ts, the rows in rows.ts), which each call it. Where the log is
   kept is logstore.ts's: a database, a document an entry, or without one the one text in localStorage. */

import { storedJson } from './merge';
import { fx, state } from './store';
import { KEY, device, keepStorage, log, logLost } from './storage';
import { kept, logBusy, logElsewhere, logFromDb, storedBase, writeLog } from './logstore';
import type { OtherSave } from './logstore';
import { gateMove } from './gate';
import { parseJson } from './records';

/** What runs after each write of the log to this device succeeds (onSaved). */
const savedHooks: (() => void)[] = [];
/* A copy kept elsewhere on the phone until the log holding it is written (park.ts's set-aside workout) is let
   go here, once a write succeeds: until then the log lives in memory alone. */
/** Runs `f` after each write of the log to this device succeeds. */
export function onSaved(f: () => void): void {
  savedHooks.push(f);
}
/** Writes the log to this device: its documents that changed (logstore.ts; among `only`, the documents the changes since the last save touched, when given; `made`, those documents made already), or without a database its whole text, noted as the last saved, the base another tab's write is merged against; throws as setItem does. */
export function writeLocal(only?: ReadonlySet<string> | null, made?: Readonly<Record<string, string>>): void {
  if (kept.db) {
    // A write to the database alone (logstore.ts bulkWrite) runs what follows a save once it is in (savedNow, below).
    if (!writeLog(state, only, made)) return;
  } else {
    const j = storedJson(state);
    localStorage.setItem(KEY, j);
    device.lastSaved = j;
  }
  waits = false;
  savedNow();
}
/** What follows each write of the log that is on the phone: the browser asked to keep it, then the hooks (run by sync.ts once a large write is in). */
export function savedNow(): void {
  keepStorage();
  for (const f of savedHooks)
    try {
      f();
    } catch (e) {
      // The write itself succeeded; what follows it is said in the error log, never taken as a failed save.
      log('storage', e);
    }
}

/** Another tab's save heard as this tab must take it in: the save itself, or 'reading' while its documents are read from the database (the joining waits for them, onOtherSave). */
type Elsewhere = OtherSave | 'reading';
let reading = false;
/** Whether a save waits for another tab's documents to be read, the log in memory holding what is not yet on the phone. */
let waits = false;
/** Notes that a save waits for another tab's documents to be read (sync.ts saveNow, writeTakenIn): the log as it is is not on the phone until the next write. */
export function saveWaits(): void {
  waits = true;
}
/* The sync's notes, the documents' and the rows', describe the log on this phone, so each is written only while the log
   is saved there: not while a write of it fails, nor while a large write is still on its way to the database
   (logstore.ts bulkWrite), nor while a save waits for another tab's documents to be read (storedElsewhere's
   'reading'). A save written while that read is under way is on the phone, so its notes are written. */
/** Whether the log as it is now is on the phone, so the notes that describe it may be written. */
export const logOnPhone = (): boolean => device.ok && !logBusy() && !waits;
let join: ((o: OtherSave) => void) | null = null;
let joinTaken: ((o: OtherSave) => void) | null = null;
/** What takes in another tab's save and saves the log joined (sync.ts mergeIn, set at start): `f` once its documents are read from the database; `taken` before the log taken in from the account is written (writeTakenIn), that log first taken as seen. */
export function onOtherSave(f: (o: OtherSave) => void, taken: (o: OtherSave) => void): void {
  join = f;
  joinTaken = taken;
}
/* Whether another tab wrote the log since this one last saved or heard it:
   the save there is not yet heard here (a storage event comes a task later),
   so writing now would replace it (a tick in one tab and a load typed in
   another, each tab saving what it had, lost one of them). A log never saved or read here has nothing to compare.
   Where the write-ahead copy no longer holds every write since this tab's last (a tab hidden for long while the other
   wrote), the other tab's documents are read from the database, and the save waits for them: 'reading'. */
export function storedElsewhere(): Elsewhere | null {
  if (!device.boot) return null;
  if (kept.db) {
    const o = logElsewhere();
    if (o !== 'behind') return o;
    if (!reading) {
      reading = true;
      void logFromDb().then(got => {
        reading = false;
        // The other tab's documents cannot be read: this tab's save would go over them, so it saves nothing more.
        if (!got) logLost(new Error('the log could not be read from the database'));
        else if (join) join(got);
      });
    }
    return 'reading';
  }
  if (device.lastSaved == null) return null;
  try {
    const cur = localStorage.getItem(KEY);
    if (cur == null || cur === device.lastSaved) return null;
    return {
      raw: textRead(cur),
      take: () => {
        device.lastSaved = cur;
      }
    };
  } catch (e) {
    // Storage that cannot be read now cannot be written either; the save below says so.
    log('storage', e);
    return null;
  }
}
/** A saved log's text read, or undefined when it cannot be (the joining says so, sync.ts mergeIn). */
function textRead(t: string): unknown {
  try {
    return parseJson(t);
  } catch (e) {
    // Read as no log: the joining keeps this tab's save, and the reason is kept.
    log('tabs', e);
    return undefined;
  }
}
/** The save another tab's is joined against: the log this tab last saved or took in, as stored, or null when there is none. */
export function savedBase(): unknown {
  if (!kept.db) return device.lastSaved == null ? null : textRead(device.lastSaved);
  try {
    return storedBase();
  } catch (e) {
    // This tab's own documents cannot be read back: the other tab's copy is taken whole, as with no base.
    log('tabs', e);
    return null;
  }
}
/* The log taken in from the account (a pull, or a flush that merged the
   account's copy) is written to this device before the sync notes say it
   agrees with the account: the notes describe the log on this device, so
   notes written ahead of a refused write read, on the next start, the
   records taken in as deleted here, and that deletion was sent to the
   account and the other phone. A refused write
   marks the save failed, which keeps the notes as they were (saveMeta) and
   says Not saving; a save that later succeeds (saveNow) clears it. A save
   that could not be read at start is never written over (device.boot). */
/* What was taken in is written over the log as stored. A save another tab made that this tab has not yet heard (its
   storage event comes a task later, and a tab iOS froze hears it once thawed, after a request that answered meanwhile)
   would be replaced by it: a session logged there was lost from both tabs and the account. That save is joined in
   first, as every save of this tab's own joins it (sync.ts saveNow), with what was taken in first taken as seen, so the
   join notes none of it as an edit made here now, which would beat a later edit in the other tab; while its documents
   are being read from the database, nothing is written, and the join once they are saves. */
/** Writes the log just taken in from the account to this device, another tab's save not yet heard joined in first (above), and says whether it is saved. */
export function writeTakenIn(): boolean {
  if (!device.boot) return false;
  const o = storedElsewhere();
  if (o === 'reading') {
    waits = true;
    return false;
  }
  if (o && joinTaken) joinTaken(o);
  try {
    writeLocal();
    device.ok = true;
    gateMove();
  } catch (e) {
    device.ok = false;
    log('storage', e);
  }
  fx.setSaveState();
  return device.ok;
}
