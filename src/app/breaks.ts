/* Breaks (V, 2026-12-06 and 12-07: "one clear button that comprehensively takes care of the rest"): a deload or rest
   from a day for a number of days, ending by itself, and a workout skipped. A span holds its days, both ends included,
   and a day is in one span at most: a span set over others takes its days from them, splitting one it falls inside.
   The rest weeks and the deload week older builds marked are read as spans of their week, after the lifter's own,
   so a span set over one of those days decides it. These are functions of the stored lists alone; model.ts reads them
   for a log. */

import type { Break, BreakSkip, BreakSpan } from './types';
import { WEEK_DAYS, addDays, daysBetween } from './util';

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

/** A span as read: the lifter's, or one an older build marked (`was`: a rest week, or the deload week). */
export interface ReadSpan extends BreakSpan {
  was?: 'rw' | 'dw' | undefined;
}

/** Every span of a log: the lifter's in date order, then the older builds' rest weeks and deload week. */
export function spansOf(
  breaks: readonly Break[] | undefined,
  restWeeks: readonly string[] | undefined,
  deloadWeek: string | null | undefined
): ReadSpan[] {
  const own: ReadSpan[] = spansOfList(breaks || []).map(b => ({ k: b.k, from: b.from, to: b.to }));
  const old: ReadSpan[] = (restWeeks || []).map(w => ({
    k: 'rest',
    from: w,
    to: addDays(w, WEEK_DAYS - 1),
    was: 'rw'
  }));
  if (deloadWeek) old.push({ k: 'deload', from: deloadWeek, to: addDays(deloadWeek, WEEK_DAYS - 1), was: 'dw' });
  return [...own.sort(byStart), ...old];
}

/** Earliest first, then by kind, so one list is kept in one order on every phone. */
const byStart = (a: { from: string; k: string }, b: { from: string; k: string }): number =>
  a.from < b.from ? -1 : a.from > b.from ? 1 : a.k < b.k ? -1 : a.k > b.k ? 1 : 0;

/** The span a date is in, the lifter's before an older build's, or null. */
export function spanOn(spans: readonly ReadSpan[], d: string): ReadSpan | null {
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
    if (b.from < from) out.push({ k: b.k, from: b.from, to: addDays(from, -1) });
    if (b.to > to) out.push({ k: b.k, from: addDays(to, 1), to: b.to });
  }
  return sortedBreaks(out);
}

/** The breaks with span `s` set: its days taken from any span they were in (withoutDays), then `s` added. */
export function withSpan(list: readonly Break[], s: BreakSpan): Break[] {
  return sortedBreaks([...withoutDays(list, s.from, s.to), { k: s.k, from: s.from, to: s.to }]);
}

/** The breaks with a skip added, one a workout and date have at most. */
export function withSkip(list: readonly Break[], s: BreakSkip): Break[] {
  const same = (b: Break): boolean =>
    b.k === 'skip' && b.on === s.on && b.r === s.r && b.day === s.day && (b.part || 1) === (s.part || 1);
  return sortedBreaks([...list.filter(b => !same(b)), s]);
}

/** The breaks with span `s` on the days of it that no span in `list` holds: an older build's mark ended keeps its
    days before today where the lifter set nothing of their own. */
export function withGaps(list: readonly Break[], s: BreakSpan): Break[] {
  const own = spansOfList(list);
  const out: Break[] = [...list];
  let from: string | null = null;
  for (let d = s.from; d <= addDays(s.to, 1); d = addDays(d, 1)) {
    const free = d <= s.to && !own.some(x => x.from <= d && x.to >= d);
    if (free && from === null) from = d;
    if (!free && from !== null) {
      out.push({ k: s.k, from, to: addDays(d, -1) });
      from = null;
    }
  }
  return sortedBreaks(out);
}

/* End and Remove change only the days of the break they are tapped on, whenever the tap comes: End lets the break's
   days from today on go and keeps those before, Remove lets all of them go. An older build's mark is not in `list`;
   its days kept become the lifter's own where none of theirs is (withGaps). */
/** The breaks once the span `s` a row shows is ended (`how` 'end') or removed ('remove') on `today`. */
export function withEnded(list: readonly Break[], s: ReadSpan, how: 'end' | 'remove', today: string): Break[] {
  const goFrom = how === 'remove' || s.from > today ? s.from : today;
  if (!s.was) return goFrom > s.to ? [...list] : withoutDays(list, goFrom, s.to);
  const keepTo = goFrom > s.to ? s.to : addDays(goFrom, -1);
  return keepTo < s.from ? [...list] : withGaps(list, { k: s.k, from: s.from, to: keepTo });
}

/** The breaks in their stored order: by date (a span's start, a skip's day), then kind; spans before skips on a day. */
export function sortedBreaks(list: readonly Break[]): Break[] {
  const at = (b: Break): string => (b.k === 'skip' ? b.on : b.from);
  return [...list].sort((a, b) => {
    const x = at(a),
      y = at(b);
    if (x !== y) return x < y ? -1 : 1;
    return a.k < b.k ? -1 : a.k > b.k ? 1 : 0;
  });
}

/** The skips of a routine in the days `from` to `to`. */
export function skipsIn(list: readonly Break[] | undefined, r: string, from: string, to: string): BreakSkip[] {
  return skipsOf(list || []).filter(s => s.r === r && s.on >= from && s.on <= to);
}
