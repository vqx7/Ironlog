/* How the log splits into sync documents: core (settings, exercises,
   routines and the rest), the session in progress, a session document per
   half month (s-YYYY-MM-1 or -2) and a body document per year (b-YYYY).
   Sending, pulling and merging them is sync.ts's. */

import { arr, rec, sessCmp } from './records';
import type { Rec } from './records';
import { monthOf, dayOfMonth, yearOf } from './util';

/** A dated record a document holds: a session, a cardio entry, a weigh-in or a tape entry. */
type Dated = { date: string; t?: number | null | undefined; id: string };

/** The parts of a save the documents are made from. */
type Save = {
  version: unknown;
  settings: unknown;
  exercises: unknown;
  routines: unknown;
  activeRoutineId: unknown;
  deloadWeek?: unknown;
  injuries?: unknown[];
  trash?: unknown[];
  breaks?: unknown[] | undefined;
  ease?: unknown[] | undefined;
  weekPlans?: unknown[] | undefined;
  draft?: unknown;
  sessions: Dated[];
  cardio?: Dated[];
  bodyweights?: Dated[];
  measurements?: Dated[];
};

/** The last day of a month whose sessions go in its first document; the rest go in its second. */
const CHUNK_HALF_DAY = 15;
/** The session document a date belongs to: s-YYYY-MM-1 for days 1 to CHUNK_HALF_DAY, -2 after. */
export const chunkOf = (date: string): string => `s-${monthOf(date)}-${dayOfMonth(date) <= CHUNK_HALF_DAY ? 1 : 2}`;

/** Records in a document are kept in the one session order. */
const bySess = sessCmp;

/* Body data: bodyweights and tape measurements sync in one document
   per year, b-YYYY, instead of inside core, where years of daily weigh-ins
   would have passed the size cap and stopped core (routines, settings) from
   syncing. Builds before r22 read only core, draft and s- documents and never
   touch a b- document, so they cannot delete one; they still write weigh-ins
   into core, and those are picked up (legacyBody) and moved on the next sync. */
export const bodyChunkOf = (date: unknown): string => 'b-' + yearOf(String(date || ''));

/** One sync document: core's fields, the draft, or the lists of dated
    records a session or body document holds. */
type Doc = {
  sessions?: Dated[];
  cardio?: Dated[];
  bodyweights?: Dated[];
  measurements?: Dated[];
  [field: string]: unknown;
};

/** The workout in progress's document: what a change to the workout alone touches (logstore.ts writes it alone). */
export const draftDoc = (st: Save): Doc => ({ draft: st.draft || null });
/** Every document of a save, by id, with the dated records in each kept in
    the one session order (bySess). A session or body document exists only
    when it has something in it. */
export function chunksOf(st: Save): Record<string, Doc> {
  /* Core still carries the two keys, always empty, in the place r21 wrote
     them. An older build then reads a core shaped like its own and writes it
     back unchanged, instead of both builds rewriting core on every sync. */
  const out: Record<string, Doc> = {
    core: {
      version: st.version,
      settings: st.settings,
      exercises: st.exercises,
      routines: st.routines,
      activeRoutineId: st.activeRoutineId,
      bodyweights: [],
      measurements: [],
      deloadWeek: st.deloadWeek || null,
      injuries: st.injuries || [],
      trash: st.trash || [],
      // Lists of records a newer build added, each only when it holds one, so a core of a log with none is as before.
      ...Object.fromEntries(CORE_LATER.flatMap(k => ((st[k] || []).length ? [[k, st[k]]] : [])))
    },
    draft: draftDoc(st)
  };
  for (const k of ['bodyweights', 'measurements'] as const)
    for (const x of st[k] || []) {
      const c = out[bodyChunkOf(x.date)] || (out[bodyChunkOf(x.date)] = {});
      (c[k] || (c[k] = [])).push(x);
    }
  // A body document holds only the two lists filled just above, as the cast says.
  for (const id in out) if (id.startsWith('b-')) for (const k in out[id]) (out[id][k] as Dated[]).sort(bySess);
  // Every session document is made with its sessions list, here or below, which
  // the ! after `.sessions` says to TypeScript.
  for (const x of st.sessions) {
    const k = chunkOf(x.date);
    (out[k] || (out[k] = { sessions: [] })).sessions!.push(x);
  }
  // Cardio shares the half-month documents. The key is only written when a
  // chunk has cardio, so documents without any are byte-identical to before.
  for (const x of st.cardio || []) {
    const k = chunkOf(x.date);
    const c = out[k] || (out[k] = { sessions: [] });
    (c.cardio || (c.cardio = [])).push(x);
  }
  for (const k in out) {
    if (out[k].sessions) out[k].sessions.sort(bySess);
    if (out[k].cardio) out[k].cardio.sort(bySess);
  }
  return out;
}

/** A document with nothing in it: core has no empty form, so null. */
export const emptyChunk = (id: string): Rec | null =>
  id === 'core' ? null : id === 'draft' ? { draft: null } : id.startsWith('b-') ? {} : { sessions: [] };

/** A document's merge base: the one it recorded, or for a body document never seen, the base core had before r22. */
export const baseFor = <B>(id: string, m: { b?: B } | null | undefined, legB: B | null): B | null =>
  m && m.b ? m.b : id.startsWith('b-') ? legB : null;

/* Weigh-ins and measurements that a build before r22 wrote into core. */
export function legacyBody(raw: { bodyweights?: unknown; measurements?: unknown } | null | undefined): {
  bodyweights: unknown[];
  measurements: unknown[];
} {
  return {
    bodyweights: (raw && arr(raw.bodyweights)) || [],
    measurements: (raw && arr(raw.measurements)) || []
  };
}

/** Two lists of records by id, the first list's record winning where both
    have one. A record with no id, or an entry that is no record (the lists
    may come straight from a document), is left out. */
export function unionById<X>(a: readonly X[] | null | undefined, b: readonly X[] | null | undefined): X[] {
  const m = new Map<unknown, X>();
  const idOf = (x: X): unknown => {
    const R = rec(x);
    return R && R.id;
  };
  for (const x of b || []) if (idOf(x)) m.set(idOf(x), x);
  for (const x of a || []) if (idOf(x)) m.set(idOf(x), x);
  return [...m.values()];
}

/** Sessions in a save that are not demo data. */
export const realCount = (st: { sessions: { demo?: boolean }[] }): number => st.sessions.filter(x => !x.demo).length;

/* The one way demo data leaves a log: Clear demo data, a real session
   finished beside it, and a first link to an account, which demo data never
   goes into. Replaces the lists on the object given, so a shallow copy of
   the log can be stripped without touching the log. */
/** Takes the demo's sessions, weigh-ins, measurements and cardio out of a log, in place. */
export function stripDemo(s: {
  sessions: { demo?: boolean }[];
  bodyweights: { demo?: boolean }[];
  measurements: { demo?: boolean }[];
  cardio?: { demo?: boolean }[] | undefined;
}): void {
  s.sessions = s.sessions.filter(x => !x.demo);
  s.bodyweights = s.bodyweights.filter(x => !x.demo);
  s.measurements = s.measurements.filter(x => !x.demo);
  s.cardio = (s.cardio || []).filter(x => !x.demo);
}

/** Whether a log holds any demo data. */
export const hasDemo = (s: {
  sessions: { demo?: boolean }[];
  bodyweights: { demo?: boolean }[];
  measurements: { demo?: boolean }[];
  cardio?: { demo?: boolean }[] | undefined;
}): boolean => [s.sessions, s.bodyweights, s.measurements, s.cardio || []].some(a => a.some(x => x.demo));

/** Core's lists a newer build added, each absent when empty: breaks, areas eased back in and the plans weeks ended with. */
export const CORE_LATER = ['breaks', 'ease', 'weekPlans'] as const;
/** Core's list fields and single fields, merged record by record or value by value. */
export const CORE_ARR: readonly string[] = ['routines', 'exercises', 'injuries', 'trash', ...CORE_LATER];
export const CORE_FIELDS: readonly string[] = ['version', 'activeRoutineId', 'deloadWeek'];

/** The account's profile photo's document (photo.ts): written beside the log's, never one of them (isChunkId). */
export const PHOTO_DOC = 'photo';

/** A document id the app writes: core, draft, a half-month session document or a year's body document. */
export const isChunkId = (id: string): boolean =>
  id === 'core' || id === 'draft' || /^s-\d{4}-\d{2}-[12]$/.test(id) || /^b-\d{4}$/.test(id);
