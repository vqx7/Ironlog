/* The account as the rows' sync reads it: its rows, a page at a time, and the documents an account was saved in before
   its rows decided, each record of either as one side of the rule that decides it (rowsrule.ts). It changes nothing: the
   move of an account to its rows (rowsmove.ts) and a phone's own sync (rowsync.ts) read the account here alone, so both
   read one document, and one row, the same way. */

import { arr, parseJson, rec } from './records';
import type { Rec } from './records';
import { CORE_FIELDS, PHOTO_DOC, chunksOf, isChunkId, legacyBody } from './chunks';
import { Hx, canon, recordKey } from './merge';
import { hashStr, today } from './util';
import { normalize } from './normalize';
import { photoOf } from './photo';
import { cloud } from './store';
import type { CloudRows, RowIn } from './store';
import { log } from './storage';
import { normChunk, timesIn } from './syncnotes';
import { KIND, ansNum, ansText, heldAfter, keyOf, layoutTaken, placeOf, soon } from './rowsnotes';
import { bodyOf } from './rowslog';
import type { Taken } from './rowsapply';

/** The rows of one read, and of one write; a write also stays under WRITE_BYTES of copies. */
const PAGE = 500,
  WRITE_ROWS = 200,
  WRITE_BYTES = 400000;
/** Rows to send as the writes that carry them, each within the account's limits (above), in their order. */
export function writesOf(rows: readonly RowIn[]): RowIn[][] {
  const out: RowIn[][] = [];
  let bytes = 0;
  for (const r of rows) {
    const size = r.body ? r.body.length : 0;
    const last = out[out.length - 1];
    if (last && last.length < WRITE_ROWS && bytes + size <= WRITE_BYTES) {
      last.push(r);
      bytes += size;
    } else {
      out.push([r]);
      bytes = size;
    }
  }
  return out;
}

/** What the rows' sync did today on this phone, for "Copy Diagnostics" (V's numbers, the design's part 2, 11): its
    reads and writes and their sizes in characters, and how long its last pass took, in milliseconds. */
export interface Counted {
  day: string;
  pulls: number;
  pullBytes: number;
  pushes: number;
  pushBytes: number;
  ms: number;
}
let tally: Counted | null = null;
/** Today's tally, begun again each day. */
export function counted(): Counted {
  const day = today();
  if (!tally || tally.day !== day) tally = { day, pulls: 0, pullBytes: 0, pushes: 0, pushBytes: 0, ms: 0 };
  return tally;
}
/* ---------- rows read from the account ---------- */

/** A row as an answer gives it, with its copy where the answer carries one. */
export interface Got {
  k: string;
  kind: string;
  id: string;
  X: Rec;
  body: string | null | undefined;
  seq: number;
}
export const gotOf = (x: unknown): Got | null => {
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
/** The rows changed since change number `n`, read in pages, the last copy of each, with the account's own last change number (lower than `n` where the account is behind what this phone read); null when the account has no rows table. */
export async function pullSince(
  R: CloudRows,
  n: number
): Promise<{ rows: Map<string, Got>; top: number; layout: unknown } | null> {
  const rows = new Map<string, Got>();
  let at = n,
    top = 0,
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
  return { rows, top, layout };
}
/** The record a row gives the log: where it is, its copy, and its day in Recently deleted. */
export function takenOf(g: Got): Taken | null {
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

/** The fingerprint of a record's copy, as a document's base keeps it. */
export const fp = (x: unknown): string => Hx(x);
/** A record as a side of a crossing reads it: where it is and its copy's fingerprint. */
export interface Side {
  place: 'log' | 'trash' | 'good';
  f: string;
  t: number;
}
/** The kinds an entry of Recently deleted can be. */
export const TRASH_KINDS: readonly string[] = ['session', 'cardio', 'routine'];
/** A row as a side of a crossing: where it is and its copy's fingerprint (a copy in Recently deleted by its entry, as a document keeps it). */
export function rowSide(g: Got): Side | null {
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
export const sameSide = (x: Side | undefined, y: Side | undefined): boolean => {
  const xn = !x || x.place === 'good',
    yn = !y || y.place === 'good';
  if (xn || yn) return xn === yn;
  return !!x && !!y && x.place === y.place && x.f === y.f;
};
/** A record of a document as a side of a crossing: with its copy, its key in the document's times, and its day in Recently deleted. */
export type DocSide = Side & { x: unknown; rk: string; day: string; clash: boolean; gone?: number };
/** A document's records as sides of a crossing (above). */
export function docSides(id: string, D: Rec): Map<string, DocSide> {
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
export function frozenSides(id: string, b: Rec | null): Map<string, Side> {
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
export function baseOfDoc(sides: ReadonlyMap<string, Side>): Rec {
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
export interface DocCopy extends Side {
  x: unknown;
  day: string;
  clash: boolean;
  writer: string;
  gone?: number;
}
/** The profile photo as its document holds it: the picture (null, taken off), when it was changed and by which device. */
interface DocPhoto {
  url: string | null;
  at: number;
  writer: string;
}
/** The account's documents as a crossing or the move reads them, once: each one's id, text hash, times, last writer,
    edit time, content and records (as sides), each record's copy read from every document at once (readOver), and the
    profile photo's. `unread`, the ids that could not be read, or were left out (docsRead). */
export interface Docs {
  list: { id: string; h: string; D: Rec; at: number; writer: string; sides: Map<string, DocSide> }[];
  copies: Map<string, DocCopy>;
  photo: DocPhoto | null;
  unread: string[];
}
/** Weigh-ins and measurements a build before r22 wrote into core, as records of the body documents they belong in (chunks.ts legacyBody). */
function oldBody(core: Rec | null): Map<string, DocSide> {
  const out = new Map<string, DocSide>();
  const L = legacyBody(core);
  if (!L.bodyweights.length && !L.measurements.length) return out;
  const ch = chunksOf(normalize({ ...L }));
  for (const id in ch) if (id.startsWith('b-')) for (const [k, c] of docSides(id, ch[id] || {})) out.set(k, c);
  return out;
}
/* A document "Switch Back" wrote (`back`, in a build before 2.96) holds the rows' own log of that moment. Where the rows
   decide it is no change made on the documents, and it wrote over what they held, so nothing can be read from it: it
   counts as unread, and nothing is decided deleted for its sake. Where the documents decide it is the account's log. */
/** Reads the account's documents (above), `deciding` where they decide the account's log; null with no account open. */
export async function docsRead(deciding: boolean): Promise<Docs | null> {
  const db = cloud.db;
  if (!db || !cloud.uid) return null;
  const snap = await soon(db.collection(`data/users/${cloud.uid}`).get());
  const out: Docs = { list: [], copies: new Map<string, DocCopy>(), photo: null, unread: [] };
  const take = (k: string, read: DocCopy): void => {
    const was = out.copies.get(k);
    if (!was || readOver(read, was)) out.copies.set(k, read);
  };
  const old: [string, DocCopy][] = [];
  for (const d of snap.docs) {
    if (!d.exists || (!isChunkId(d.id) && d.id !== PHOTO_DOC)) continue;
    const b = rec(d.data());
    let raw: unknown;
    try {
      if (!b || typeof b['json'] !== 'string') throw new Error(`the document ${d.id} holds no text`);
      raw = parseJson(b['json']);
    } catch (e) {
      log('rows-docs', e);
      out.unread.push(d.id);
      continue;
    }
    const json = ansText(b['json']);
    const writer = ansText(b['w']).split('.')[0] || 'docs';
    const at = ansNum(b['et']) || ansNum(b['at']);
    if (d.id === PHOTO_DOC) {
      out.photo = { url: photoOf(raw), at, writer };
      continue;
    }
    // Read as the documents' base was made of it, so an unchanged record has the fingerprint its frozen copy holds.
    const D = b['back'] === true && !deciding ? null : normChunk(d.id, raw);
    if (!D) {
      out.unread.push(d.id);
      continue;
    }
    const times = timesIn(b['rt']) || {};
    const sides = d.id === 'draft' ? new Map<string, DocSide>() : docSides(d.id, D);
    for (const [k, c] of sides) take(k, { ...c, t: times[c.rk] || at, writer });
    if (d.id === 'core') for (const [k, c] of oldBody(rec(raw))) old.push([k, { ...c, t: times[c.rk] || at, writer }]);
    out.list.push({ id: d.id, h: hashStr(json), D, at, writer, sides });
  }
  // A body document wins over a copy of the same record still in an older core, as the documents' own reading has it (sync.ts assemble).
  for (const [k, c] of old) if (!out.copies.has(k)) out.copies.set(k, c);
  return out;
}
/** Which of two documents' copies of one record the look reads (`a` over `b`; a record held twice, as a move caught
    between its two writes leaves it): one in the log over one in Recently deleted, then the later record time, as
    the documents' own reading of a record held twice (laterCopiesKept). */
const readOver = (a: DocCopy, b: DocCopy): boolean =>
  a.place === 'log' && b.place !== 'log' ? true : a.place !== 'log' && b.place === 'log' ? false : a.t > b.t;
/** A document's frozen row moved to the copy the look crossed: its time, its text's hash and its base. */
export const frozenRow = (id: string, at: number, h: string, b: Rec, t: number): RowIn => ({
  kind: 'frozen',
  id,
  body: canon({ at, h, b }),
  t,
  dev: cloud.devId || '',
  a: 0
});
/** The row that makes the account say what a document's copy `c` of the record keyed `k` says, sent as version `t` of its writer. */
export function rowOfCopy(k: string, c: DocCopy, t: number, now: number): RowIn {
  const cut = k.indexOf('/');
  const row: RowIn = { kind: k.slice(0, cut), id: k.slice(cut + 1), body: bodyOf(c.x), t, dev: c.writer, a: 0 };
  if (c.place === 'log') return row;
  return {
    ...row,
    gone_saw: t,
    gone_saw_dev: c.writer,
    gone_good: false,
    gone_t: c.gone || now,
    gone_dev: c.writer,
    gone_day: c.day || null,
    gone_clash: c.clash
  };
}
/** The row that takes the account's own copy `g` of a record out of the log, where the documents show it nowhere: to Recently deleted, or, for a kind that has none (a weigh-in, a setting), deleted. */
export function rowTakenOut(g: Got, now: number): RowIn {
  const X = heldAfter(g.X, undefined);
  const aside = TRASH_KINDS.includes(g.kind) && g.body != null;
  return {
    kind: g.kind,
    id: g.id,
    body: aside ? (g.body ?? null) : null,
    t: X.t,
    dev: X.dev,
    a: X.a,
    gone_saw: X.t,
    gone_saw_dev: X.dev,
    gone_good: !aside,
    gone_t: now,
    gone_dev: cloud.devId || '',
    ...(aside ? { gone_day: today(), gone_clash: false } : {})
  };
}
