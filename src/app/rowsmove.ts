/* How an account is saved, settled before anything of it is read or written. There is one way: its rows, one per record
   (rowsync.ts). The account alone says so. One that answers that its rows decide is synced; one that holds nothing yet
   starts on them; one still saved in documents, the way before, is moved to them once, from its own documents. Until
   the account has answered, nothing is written to it and the log stays on the phone.

   The move takes no part of the log on this phone, which may be behind the account or hold changes not yet sent: it
   joins the account afterwards as any phone does (rowsync.ts cross). It reads every document, writes each record as its
   row with the document's own time and writer, reads all the rows back, and compares each with the documents. Only when
   every one says the same does one write, refused if anything in the account changed since the rows were read
   (`only_if_top`), say that the rows decide. An account with no layout is given one that says its documents decide before
   the first row is written, so a move cut short is told apart from rows whose layout was lost. Anything unread,
   different or refused leaves the account as it was, and the next sync goes on from the rows already written. The
   documents are never written or deleted: what they hold stays. */

import { canon } from './merge';
import { uid } from './util';
import { log } from './storage';
import { cloud } from './store';
import type { CloudRows, RowIn } from './store';
import type { Rec } from './records';
import { laterThanSeen } from './edits';
import { bodyOf } from './rowslog';
import { ORDER_ID, orderOf } from './rowsapply';
import {
  LAYOUT_ROW,
  LEVEL,
  MIRRORED,
  ORDER_ROW,
  ansNum,
  keyOf,
  layoutAsk,
  layoutNow,
  layoutPut,
  soon
} from './rowsnotes';
import type { Layout } from './rowsnotes';
import {
  baseOfDoc,
  docsRead,
  frozenRow,
  pullSince,
  rowOfCopy,
  rowTakenOut,
  rowSide,
  sameSide,
  writesOf
} from './rowsread';
import type { Docs, Got } from './rowsread';

/** How the account stands once settled: saved by its rows; needing a newer build of the app; without the tables rows are kept in (only a stand-in account is); holding rows but nothing that says how they are read; its documents not all readable; or not settled now, to be tried again. */
type Settled = 'rows' | 'newer' | 'none' | 'lost' | 'unread' | 'later';
/** How many times the move is made again at once when another phone writes to the account meanwhile. */
const MOVE_TRIES = 3;
/** The records of a move that failed its check named in the error log: enough to find them by. */
const NAMED = 5;

/** The time to write row `k` at so the account takes it over the copy it holds: `t`, or just past that copy's. */
const over = (rows: ReadonlyMap<string, Got>, k: string, t: number): number => {
  const g = rows.get(k);
  return Math.max(t, g ? ansNum(g.X['t']) + 1 : 0);
};
/** The workout and the profile photo as the documents hold them, each a row of its own: its key, its text, its time and writer. */
function singles(docs: Docs): { k: string; body: string; t: number; dev: string }[] {
  const d = docs.list.find(x => x.id === 'draft');
  const out = [
    { k: 'draft/draft', body: canon(d ? (d.D['draft'] ?? null) : null), t: d ? d.at : 1, dev: d ? d.writer : '' }
  ];
  const p = docs.photo;
  if (p) out.push({ k: 'photo/photo', body: JSON.stringify(p.url), t: p.at || 1, dev: p.writer });
  return out;
}
/** The rows that make the account's rows say what its documents say, as `rows` now stand: none when they do. */
function toWrite(docs: Docs, rows: ReadonlyMap<string, Got>): RowIn[] {
  const now = laterThanSeen(Date.now());
  const out: RowIn[] = [];
  for (const [k, c] of docs.copies) {
    const g = rows.get(k);
    if (!sameSide(c, (g && rowSide(g)) || undefined)) out.push(rowOfCopy(k, c, over(rows, k, c.t), now));
  }
  // A record in the rows' log that no document holds, left by an earlier copying: deleted since on the documents.
  for (const g of rows.values()) {
    const s = MIRRORED.has(g.kind) && g.k !== ORDER_ROW && g.kind !== 'photo' ? rowSide(g) : null;
    if (s && s.place === 'log' && !docs.copies.has(g.k)) out.push(rowTakenOut(g, now));
  }
  for (const x of singles(docs)) {
    const g = rows.get(x.k);
    if (g ? g.body === x.body : x.body === 'null') continue;
    const [kind = '', id = ''] = x.k.split('/');
    const at = g ? { over_t: ansNum(g.X['t']), over_dev: typeof g.X['dev'] === 'string' ? g.X['dev'] : '' } : {};
    out.push({ kind, id, body: x.body, t: over(rows, x.k, x.t), dev: x.dev, a: 0, ...at });
  }
  return out;
}
/** The row that says how the account is saved, as `L`, written at `t`. */
const layoutRow = (L: Rec, t: number): RowIn => ({
  kind: 'meta',
  id: 'layout',
  body: JSON.stringify(L),
  t,
  dev: cloud.devId || '',
  a: 0
});
/** The one write that has the rows decide: the layout, each document as the rows equal it now (the base a change made to a document meanwhile crosses from, rowsync.ts oneLook), and the order of the lists the lifter orders. */
function deciding(docs: Docs, rows: ReadonlyMap<string, Got>, L: Rec, top: number): RowIn[] {
  const now = laterThanSeen(Date.now());
  const layout = {
    ...L,
    made: typeof L['made'] === 'string' ? L['made'] : uid(),
    decides: 'rows',
    level: LEVEL,
    gen: ansNum(L['gen']) + 1,
    at: top
  };
  const out: RowIn[] = [layoutRow(layout, over(rows, LAYOUT_ROW, now))];
  for (const { id, h, D, at, sides } of docs.list) {
    const base = id === 'draft' ? { draft: D['draft'] ?? null } : baseOfDoc(sides);
    out.push(frozenRow(id, at, h, base, over(rows, keyOf('frozen', id), now)));
  }
  const core = docs.list.find(d => d.id === 'core');
  if (core)
    out.push({
      kind: 'core',
      id: ORDER_ID,
      body: bodyOf(orderOf(core.D)),
      t: over(rows, ORDER_ROW, core.at || 1),
      dev: core.writer,
      a: 0
    });
  return out;
}
/** One try at having the account's rows decide (above): 'moved' when another phone wrote to the account meanwhile. */
async function move(R: CloudRows): Promise<Settled | 'moved'> {
  // Only where the account refuses a write of its documents once its rows decide: else a phone on an older build would go on saving where no phone on this build reads.
  if (!R.guarded || (await soon(R.guarded())) !== true) {
    log('rows-move', new Error('the account does not guard its documents'));
    return 'later';
  }
  const docs = await docsRead(true);
  let got = await pullSince(R, 0);
  if (!docs || !got) return 'later';
  if (docs.unread.length) {
    log('rows-move', new Error(`documents that cannot be read: ${docs.unread.join(', ')}`));
    return 'unread';
  }
  const L = layoutNow();
  // Another phone settled it since this one asked.
  if (L && L['decides'] === 'rows') return 'rows';
  // Rows with nothing that says how they are read are no new account: what they decided is not known, and nothing is written over it.
  if (!L && got.rows.size) return 'lost';
  const todo = toWrite(docs, got.rows);
  if (todo.length) {
    // Said before a row is written: rows an unfinished move leaves are then rows of an account still in its documents, and the next sync goes on from them.
    if (!L) {
      const said = await layoutPut(
        R,
        [layoutRow({ made: uid(), decides: 'docs', level: LEVEL, gen: 1, at: 0 }, laterThanSeen(Date.now()))],
        got.top
      );
      if (!said || said === 'moved') return said || 'later';
    }
    for (const part of writesOf(todo)) if (!(await soon(R.push(part)))) return 'later';
    got = await pullSince(R, 0);
    if (!got) return 'later';
    const left = toWrite(docs, got.rows);
    if (left.length) {
      const some = left.slice(0, NAMED).map(r => keyOf(r.kind, r.id));
      log(
        'rows-move',
        new Error(`${left.length} records do not read back as the documents hold them: ${some.join(', ')}`)
      );
      return 'later';
    }
  }
  const now = await layoutPut(R, deciding(docs, got.rows, layoutNow() || {}, got.top), got.top);
  return now === 'moved' ? 'moved' : now && now.decides === 'rows' ? 'rows' : 'later';
}
/** What an account's layout, as it answered, means for this build; null where the account is still to be moved. */
const standing = (L: Layout | null): Settled | null =>
  L && L.newer ? 'newer' : L && L.decides === 'rows' ? 'rows' : null;
/** Settles how the account is saved (above): asked, and moved to its rows where it is not saved by them yet. */
export async function settled(R: CloudRows): Promise<Settled> {
  for (let n = 0; n < MOVE_TRIES; n++) {
    const p = await layoutAsk(R);
    if (!p) return 'none';
    const as = standing(p.L);
    if (as) return as;
    const r = await move(R);
    if (r !== 'moved') return r;
  }
  return 'later';
}
