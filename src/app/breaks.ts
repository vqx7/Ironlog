/* Breaks (V, 2026-12-06 and 12-07: "one clear button that comprehensively takes care of the rest"): a deload or rest
   from a day for a number of days, ending by itself, and a workout skipped. A span holds its days, both ends included,
   and a day is in one span at most: a span set over others takes its days from them, splitting one it falls inside.
   Each break is a record of the log's own list, as a session is, its
   id its natural key (a span's first day, a skip's day and workout), so the same break made on two phones is one record
   and two different ones are two. These are functions of the stored lists alone; model.ts reads them for a log. */

import type { Break, BreakSkip, BreakSpan } from './types';
import { fixId } from './records';
import { addDays, daysBetween } from './util';

/** A span of kind `k` from `from` to `to`, as a record. */
export const spanOf = (k: BreakSpan['k'], from: string, to: string): BreakSpan => ({ id: from, k, from, to });

/** A skip of the workout `day` (its second, `part` 2) of routine `r`, on `on`, made at `t`, as a record. */
export function skipOf(on: string, r: string, day: string, part: 2 | undefined, t: number): BreakSkip {
  return { id: fixId(`${on}:${r}:${day}:${part || 1}`), k: 'skip', on, r, day, ...(part === 2 ? { part } : {}), t };
}

/** The spans of a list of breaks. */
function spansOfList(list: readonly Break[]): BreakSpan[] {
  const out: BreakSpan[] = [];
  for (const b of list) if (b.k !== 'skip') out.push(b);
  return out;
}
/** The skips of a list of breaks. */
function skipsOf(list: readonly Break[]): BreakSkip[] {
  const out: BreakSkip[] = [];
  for (const b of list) if (b.k === 'skip') out.push(b);
  return out;
}

/** The spans of a log's breaks, in date order. */
export function spansOf(breaks: readonly Break[] | undefined): BreakSpan[] {
  return spansOfList(breaks || []).sort(byStart);
}

/** Earliest first, then by kind, so one list is kept in one order on every phone. */
const byStart = (a: { from: string; k: string }, b: { from: string; k: string }): number =>
  a.from < b.from ? -1 : a.from > b.from ? 1 : a.k < b.k ? -1 : a.k > b.k ? 1 : 0;

/** The span a date is in, or null. */
export function spanOn(spans: readonly BreakSpan[], d: string): BreakSpan | null {
  return spans.find(s => s.from <= d && d <= s.to) || null;
}

/** The days a span holds. */
export const spanDays = (s: { from: string; to: string }): number => daysBetween(s.from, s.to) + 1;

/** The breaks with the days `from` to `to` taken out of every span: a span inside them goes, one across an end is
    trimmed, one around them is split in two. Skips are kept. */
export function withoutDays(list: readonly Break[], from: string, to: string): Break[] {
  const out: Break[] = [];
  for (const b of list) {
    if (b.k === 'skip' || b.to < from || b.from > to) {
      out.push(b);
      continue;
    }
    if (b.from < from) out.push(spanOf(b.k, b.from, addDays(from, -1)));
    if (b.to > to) out.push(spanOf(b.k, addDays(to, 1), b.to));
  }
  return sortedBreaks(out);
}

/** The breaks with span `s` set: its days taken from any span they were in (withoutDays), then `s` added. */
export function withSpan(list: readonly Break[], s: Pick<BreakSpan, 'k' | 'from' | 'to'>): Break[] {
  return sortedBreaks([...withoutDays(list, s.from, s.to), spanOf(s.k, s.from, s.to)]);
}

/** The breaks with a skip added, one a workout and date have at most (its id). */
export function withSkip(list: readonly Break[], s: BreakSkip): Break[] {
  return sortedBreaks([...list.filter(b => b.id !== s.id), s]);
}

/** The breaks with span `s` on the days of it that no span in `list` holds: a rest week or deload week an older build
    marked is read in on the days the lifter set nothing of their own (normalize.ts). */
export function withGaps(list: readonly Break[], s: Pick<BreakSpan, 'k' | 'from' | 'to'>): Break[] {
  const own = spansOfList(list);
  const out: Break[] = [...list];
  let from: string | null = null;
  for (let d = s.from; d <= addDays(s.to, 1); d = addDays(d, 1)) {
    const free = d <= s.to && !own.some(x => x.from <= d && x.to >= d);
    if (free && from === null) from = d;
    if (!free && from !== null) {
      out.push(spanOf(s.k, from, addDays(d, -1)));
      from = null;
    }
  }
  return sortedBreaks(out);
}

/* End and Remove change only the days of the break they are tapped on, whenever the tap comes: End lets the break's
   days from today on go and keeps those before, Remove lets all of them go. */
/** The breaks once the span `s` a row shows is ended (`how` 'end') or removed ('remove') on `today`. */
export function withEnded(
  list: readonly Break[],
  s: Pick<BreakSpan, 'from' | 'to'>,
  how: 'end' | 'remove',
  today: string
): Break[] {
  const goFrom = how === 'remove' || s.from > today ? s.from : today;
  return goFrom > s.to ? [...list] : withoutDays(list, goFrom, s.to);
}

/** The breaks in their stored order: by date (a span's start, a skip's day), then kind (spans before skips on a day),
    then id, so one list is kept in one order on every phone. */
export function sortedBreaks(list: readonly Break[]): Break[] {
  const at = (b: Break): string => (b.k === 'skip' ? b.on : b.from);
  return [...list].sort((a, b) => {
    const x = at(a),
      y = at(b);
    if (x !== y) return x < y ? -1 : 1;
    if (a.k !== b.k) return a.k < b.k ? -1 : 1;
    return a.id < b.id ? -1 : a.id > b.id ? 1 : 0;
  });
}

/** The skips of a routine in the days `from` to `to`. */
export function skipsIn(list: readonly Break[] | undefined, r: string, from: string, to: string): BreakSkip[] {
  return skipsOf(list || []).filter(s => s.r === r && s.on >= from && s.on <= to);
}
