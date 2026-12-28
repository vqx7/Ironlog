/* How Plan changes a lift's sets: a style filled in, and lines and weeks added, copied, moved and taken out, by the plan
   alone. A style is a start, not a mode (V, 2026-12-27): every plan is lines of sets, so all of them change the same way,
   and one keeps the name of the style that filled it in until a line or a week is added or taken out. What the lines
   ask is lines.ts's and lineasks.ts's. */

import type { PlanItem, PlanWeek, SetLine, SetPlan, SetStyle } from './types';

import { fillStyle } from './lines';
import { LIMITS } from './records';
import { weeksOf } from './routines';

/** What "Set Style" offers: one line of sets the same, a style's own, or the lifter's lines. */
export type StylePick = 'same' | SetStyle | 'custom';
/** What of a planned exercise its sets are. */
type Sets = Pick<PlanItem, 'sets' | 'repMin' | 'repMax' | 'out' | 'sp'>;
/** Where a line of a plan is: its place in a week, or, with no week, among those of every week. */
export interface LineAt {
  week: number | null;
  i: number;
}

/** What of a planned exercise's sets is open on screen: a week, a line, and "More". */
export interface SetsOpen {
  uid: string;
  week?: number | undefined;
  line?: LineAt | undefined;
  more?: boolean | undefined;
}

/** The style a planned exercise has. */
export const styleOf = ({ sp }: Pick<Sets, 'sp'>): StylePick => (sp ? (sp.by ?? 'custom') : 'same');

/** The lines of a planned exercise as `style` has them, or none for sets all the same: a style's from the exercise's own sets and reps, which it never changes; the lifter's own from the lines there are. */
export function styled(it: Sets, style: StylePick): SetPlan | undefined {
  if (style === 'same') return undefined;
  if (style !== 'custom')
    return { weeks: fillStyle(style, { n: +it.sets, lo: +it.repMin, hi: +it.repMax }), by: style };
  return ownLines(it);
}
/** The lines of a planned exercise as the lifter's own to change: a copy, under no style's name. */
function ownLines(it: Sets): SetPlan {
  const sp: SetPlan = it.sp ?? { weeks: weeksOf(it).map(lines => ({ lines })) },
    { by: _by, ...own } = structuredClone(sp);
  return own;
}
/** Whether a plan is one the lifter built, with more in it than one line. */
export const builtByHand = (it: Sets): boolean =>
  styleOf(it) === 'custom' && weeksOf(it).reduce((n, lines) => n + lines.length, 0) > 1;

/** The lines of a week as they are kept, or of every week. */
const listOf = (sp: SetPlan, week: number | null): SetLine[] | undefined =>
  week == null ? sp.every : sp.weeks[week]?.lines;
/** A line of a plan, or none there. */
export const lineAt = (it: Pick<Sets, 'sp'>, at: LineAt): SetLine | undefined =>
  it.sp && listOf(it.sp, at.week)?.[at.i];

/** A planned exercise's lines or weeks changed by `f`: they are the lifter's own from then on. */
function rebuild<T>(it: Sets, f: (sp: SetPlan) => T): T {
  const sp = ownLines(it),
    out = f(sp);
  // The sets of every week are a week's own once there is one week, and one week is not lighter than another.
  if (sp.weeks.length === 1) {
    sp.weeks = [{ lines: [...sp.weeks[0].lines, ...(sp.every ?? [])] }];
    delete sp.every;
  }
  if (!sp.every?.length) delete sp.every;
  it.sp = sp;
  return out;
}

/** Whether a week, or every week, has room for another line. */
export const roomForLine = (it: Sets): boolean => Math.max(...weeksOf(it).map(w => w.length)) < LIMITS.lines;
/** Whether a plan has room for another week. */
export const roomForWeek = (it: Sets): boolean => weeksOf(it).length < LIMITS.weeks;

/** Adds a line to a week, or to every week: a copy of the one above it, on neither mark there is one of. Where it is. */
export const addLine = (it: Sets, week: number | null): LineAt =>
  rebuild(it, sp => {
    const list = week == null ? (sp.every ??= []) : sp.weeks[week].lines,
      above = list[list.length - 1] ?? sp.weeks[sp.weeks.length - 1].lines.slice(-1)[0];
    const { out: _out, top: _top, ...copy } = above;
    list.push(copy);
    return { week, i: list.length - 1 };
  });
/** Whether a line can be taken out: a week keeps one of its own. */
export const canRemove = (it: Pick<Sets, 'sp'>, at: LineAt): boolean =>
  !!it.sp && (at.week == null || it.sp.weeks[at.week].lines.length > 1);
/** Takes a line out. */
export const removeLine = (it: Sets, at: LineAt): void =>
  rebuild(it, sp => {
    listOf(sp, at.week)?.splice(at.i, 1);
  });
/** Moves a line one place up (-1) or down (1) among those beside it, the plan's name kept; where it is then, or null with no place there. */
export function moveLine(it: Pick<Sets, 'sp'>, { week, i }: LineAt, by: -1 | 1): LineAt | null {
  const list = it.sp && listOf(it.sp, week),
    to = i + by;
  if (!list?.[i] || !list[to]) return null;
  [list[i], list[to]] = [list[to], list[i]];
  return { week, i: to };
}

/** Adds a week, a copy of the last; its place. */
export const addWeek = (it: Sets): number =>
  rebuild(it, sp => sp.weeks.push(structuredClone(sp.weeks[sp.weeks.length - 1])) - 1);
/** Takes a week out; a plan keeps one. */
export const removeWeek = (it: Sets, k: number): void =>
  rebuild(it, sp => {
    if (sp.weeks.length > 1) sp.weeks.splice(k, 1);
  });

/** Where a line's load comes from as Plan's "Weight" has it: worked out, marked the heaviest, lighter than it by a share, or a percent of the training max. */
export type WeightFrom = 'auto' | 'top' | 'off' | 'pc';
/** What a line's "Weight" is. */
export const weightOf = (p: SetLine): WeightFrom =>
  p.top ? 'top' : p.pc != null ? 'pc' : p.off != null ? 'off' : 'auto';
/** Sets where a line's load comes from; `share`, the one of a line that takes one. A week has one heaviest line. */
export function setWeight(it: Pick<Sets, 'sp'>, at: LineAt, from: WeightFrom, share?: number): void {
  const p = lineAt(it, at),
    sp = it.sp;
  if (!p || !sp) return;
  if (from === 'top') {
    const weeks: readonly PlanWeek[] = at.week == null ? sp.weeks : [sp.weeks[at.week]];
    for (const q of [...weeks.flatMap(w => w.lines), ...(sp.every ?? [])]) delete q.top;
  }
  delete p.top;
  delete p.off;
  delete p.pc;
  if (from === 'top') p.top = true;
  else if (from !== 'auto') p[from] = share;
}
