/* The log as the account's rows hold it, record by record: which list of the log each kind of row is, a record's copy
   as the text its row holds, and where the documents keep its time. Reading a long log is spread over turns of the
   page's event loop, and each document's records are kept under its fingerprint, so a tap is never held. */

import { arr, rec } from './records';
import type { Rec } from './records';
import { CORE_FIELDS } from './chunks';
import { canon, recordKey } from './merge';
import { cloud } from './store';
import { KIND, ansText, keyOf, sumOf } from './rowsnotes';

/** The kinds Recently deleted holds. */
export const TRASHED: ReadonlySet<string> = new Set(['session', 'cardio', 'routine']);

/** A record as the log holds it: its row's kind and id, where its time is kept (its document and its key there), the first characters of its copy's checksum, and where it is: in the log, or in Recently deleted with the day shown and whether it is a copy put aside. The profile photo, which is in no document, carries its copy and its time itself. */
export interface Mine {
  kind: string;
  id: string;
  doc: string;
  rk: string;
  s: string;
  place: 'log' | 'trash';
  day?: string;
  clash?: boolean;
  photo?: boolean;
  at?: number;
  /** In Recently deleted: the moment it was deleted, where the entry keeps it (sent as the mark's time). */
  gone?: number;
}

/* ---------- the log, record by record ---------- */

/** A record's copy as the text its row holds: one text for one record whatever order its fields came in, so two phones holding the same record send the same bytes. */
export const bodyOf = (x: unknown): string => canon(x);

/** One document's records, as rows. */
export function recsOf(doc: string, D: Rec): Mine[] {
  const out: Mine[] = [];
  const live = new Set<string>();
  for (const list in KIND) {
    const kind = KIND[list];
    if (!kind) continue;
    for (const x of arr(D[list]) || []) {
      const R = rec(x);
      if (!R || typeof R['id'] !== 'string') continue;
      live.add(keyOf(kind, R['id']));
      out.push({ kind, id: R['id'], doc, rk: recordKey(list, R['id']), s: sumOf(bodyOf(R)), place: 'log' });
    }
  }
  if (doc !== 'core') return out;
  for (const x of arr(D['trash']) || []) {
    const R = rec(x);
    const kind = R ? ansText(R['kind']) : '';
    const data = R ? rec(R['data']) : null;
    // An entry for a record the log holds too is that record's own, read as in the log.
    if (!R || !data || typeof R['id'] !== 'string' || !TRASHED.has(kind) || live.has(keyOf(kind, R['id']))) continue;
    out.push({
      kind,
      id: R['id'],
      doc,
      rk: recordKey('trash', R['id']),
      s: sumOf(bodyOf(data)),
      place: 'trash',
      day: ansText(R['date']),
      clash: R['clash'] === true,
      ...(typeof R['at'] === 'number' && R['at'] > 0 ? { gone: R['at'] } : {})
    });
  }
  for (const k of CORE_FIELDS)
    if (k !== 'version')
      out.push({ kind: 'core', id: k, doc, rk: recordKey('', k), s: sumOf(bodyOf(D[k] ?? null)), place: 'log' });
  const set = rec(D['settings']) || {};
  for (const k in set)
    out.push({ kind: 'setting', id: k, doc, rk: recordKey('settings', k), s: sumOf(bodyOf(set[k])), place: 'log' });
  return out;
}
/** The time the documents hold for record `m`, 0 when they know none. */
export function timeOf(m: Mine): number {
  if (m.at !== undefined) return m.at;
  const t = cloud.recAt[m.doc]?.[m.rk];
  return t !== undefined && t > 0 ? t : 0;
}
