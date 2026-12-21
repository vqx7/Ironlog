/* ---------- one copy of the app does account work at a time, through one gate ----------
   Account work is a step that reads the log and the sync notes, asks the account, waits, then takes in or writes. Two
   copies of the app on one phone (the home-screen app and a browser tab, or two tabs) share one log and one set of
   notes, and while one waited the other could change them underneath it: sign out, sign in again, or do account work
   of its own. The step then wrote or took in what it had read before, as if nothing had changed.

   Two parts make that impossible, for every step at once:
   1. One lock (Web Locks) held by whichever copy does account work, so steps from two copies never interleave. Taps
      never wait for it: logging a set, editing or deleting are not account work. A copy frozen in the background
      while holding it (iOS does this) holds up another for at most LOCK_MS, after which the other goes on.
   2. One gate. Every commit of account bookkeeping by a step (the sync notes, the rows' notes and the rows' small
      key) and every change of the log the notes describe (a sign-in, a sign-out, notes forgotten) writes a new gate
      mark. A step notes the mark as it begins and checks it before every request it sends and after every answer: a
      mark another copy wrote meanwhile means the step's view is stale, so it stops with `Moved`, writing and taking
      in nothing, and the queue starts it again from the notes and the log as stored (sync.ts cq). The check sits in
      the account's own requests (sync.ts storeOf), so no step can forget it.
   A copy's own commits move the mark it holds with them; a lifter's edits are not account work and move none. */
import { KEY, prefGet, prefSet } from './storage';
import { timed } from './timing';

/** The key the gate mark is kept under; another copy's write of it is a step of theirs committed. */
const GATE_KEY = KEY + '.gate';
/** The lock every copy of the app takes for account work. */
const WORK_LOCK = KEY + '.work';
/** How long a step waits for another copy's lock before going on without it, in milliseconds: a copy frozen holding it never stops this one, and the gate keeps the two apart. */
const LOCK_MS = 10000;
/** Starts a step again at most this many times after another copy moved the gate, before leaving it to the next sync. */
export const MOVED_TRIES = 3;

/** This copy's own name in the marks it writes, so two copies' marks never match by chance. */
const ME = Math.random().toString(36).slice(2, 10);
let count = 0;
/** The mark this copy last wrote, or read as its step began; null outside a step. */
let held: string | null = null;
/** Whether a step of this copy is under way. */
let inStep = false;
/** Whether this copy's step under way met the gate moved: at a request (Moved) or at a commit it then did not make. */
let movedSeen = false;
/** This copy's steps, one after another: the lock keeps copies apart, and this keeps two steps of one copy apart when
    the lock is given up on, as a step slow to answer would otherwise let the next one in beside it. A step never asks
    for account work inside itself: it would wait for its own end. */
let local: Promise<unknown> = Promise.resolve();

/** The gate mark as stored, '' where none was ever written or storage cannot be read. */
function stored(): string {
  // Storage unreadable reads as no mark, so the step reads its view as current, as it did before the gate.
  return prefGet(GATE_KEY) || '';
}
/** What a step throws where another copy moved the gate: caught by the queue, never said to the lifter. */
class Moved extends Error {
  /** The code the sync's failure handling reads (sync.ts cloudFail, rows.ts) to leave a step that moved alone. */
  readonly code = 'moved';
  constructor() {
    super('Another copy of the app changed the account notes; the step starts again.');
  }
}
/** Whether an error is a step stopped at the gate (above). */
export const isMoved = (e: unknown): boolean =>
  e instanceof Moved || (!!e && typeof e === 'object' && 'code' in e && e.code === 'moved');

/** Whether a step may commit now: false where another copy moved the gate since this step began or last committed, and the step must write nothing and start again (gate.ts above). Outside a step, always true: a lifter's edit is not account work. */
export function gateHolds(): boolean {
  if (!inStep || stored() === held) return true;
  movedSeen = true;
  return false;
}
/** Whether this copy's step under way met the gate moved (above). */
export const gateMoved = (): boolean => movedSeen;
/** Starts this copy's step again on the gate mark as stored, once the step has read the notes and the log as stored (sync.ts freshRead). */
export function gateAgain(): void {
  movedSeen = false;
  held = stored();
}
/** Writes a new gate mark: a step's commit, or the log the notes describe changed. Outside a step only the second moves it (`always`). */
export function gateMove(always = false): void {
  if (!inStep && !always) return;
  const m = `${Date.now()}.${ME}.${++count}`;
  // A phone that cannot write the mark has no second copy that could read it: the lock alone keeps steps apart.
  if (prefSet(GATE_KEY, m) && inStep) held = m;
}
/** Throws Moved where another copy wrote a gate mark since this step began or last committed. */
function gateCheck(): void {
  if (!gateHolds()) throw new Moved();
}
/** Runs a request of a step with the gate checked before it is sent and after its answer (above). */
export async function gated<T>(ask: () => Promise<T>): Promise<T> {
  gateCheck();
  const r = await ask();
  gateCheck();
  return r;
}

/** Runs one step of account work: under the one lock, waited for at most LOCK_MS where another copy holds it, with
    the gate mark read as it begins. `ifFree`: where another copy holds the lock, does nothing (a pass that copy is
    already running for the same log); this copy's own steps are always waited for. Called by the sync's queue, the rows'
    pass, a sign-in, a sign-out and Switch Back, never from inside a step. */
export async function accountWork<T>(fn: () => Promise<T>, ifFree = false): Promise<T | undefined> {
  // `local` never fails (below), so the step always runs after the one before it.
  const mine = local.then(() => locked(fn, ifFree));
  local = mine.catch((e: unknown) => {
    // The step's own caller hears its error (logged where it is handled); the chain only waits for the step to end.
    return e;
  });
  return mine;
}
/** One step under the lock (accountWork, above). */
async function locked<T>(fn: () => Promise<T>, ifFree: boolean): Promise<T | undefined> {
  const L = typeof navigator !== 'undefined' ? navigator.locks : undefined;
  const run = async (): Promise<T> => {
    inStep = true;
    movedSeen = false;
    held = stored();
    // A step's time from the lock taken to its end, for Diagnostics (timing.ts).
    const t0 = performance.now();
    try {
      return await fn();
    } finally {
      timed('sync', performance.now() - t0);
      inStep = false;
      held = null;
    }
  };
  if (!L || typeof L.request !== 'function') return run();
  if (ifFree) {
    let out: T | undefined;
    await L.request(WORK_LOCK, { ifAvailable: true }, async lock => {
      if (lock) out = await run();
    });
    return out;
  }
  if (typeof AbortController === 'undefined') return await L.request(WORK_LOCK, () => run());
  const stop = new AbortController();
  const t = setTimeout(() => {
    stop.abort();
  }, LOCK_MS);
  let ran = false;
  try {
    return await L.request(WORK_LOCK, { signal: stop.signal }, () => {
      clearTimeout(t);
      ran = true;
      return run();
    });
  } catch (e) {
    clearTimeout(t);
    if (ran || !e || typeof e !== 'object' || !('name' in e) || e.name !== 'AbortError') throw e;
    // Another copy has held the lock past LOCK_MS, frozen in the background: this one goes on, and the gate keeps them apart.
    return run();
  }
}
