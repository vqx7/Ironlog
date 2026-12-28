/* What each line of a lift's sets is asked, before a workout and during it: the one place a plan of several lines, weeks
   or percentages becomes loads and reps (the rules are lines.ts's, a line's own load the engine's). It is worked out
   from the log, the plan and the sets done today each time, never from what it said before, so a set unticked, typed
   over or done on another phone leaves nothing behind. Every screen that shows such a plan asks here. */

import type { Ask, Done, Exposure, LineAsk, LineWhy, Model, SetSpan, Suggestion, Why } from './model';
import type { DraftBlock, LineMark, Plan, SessionEx, SetLine } from './types';
import type { PlanNow } from './planmax';

import { EXIn, exInjuryIn, liftModelIn } from './model';
import { easesBackIn, IN_USE_DAYS, lightWord, suggestIn } from './engine';
import type { SuggestOpts } from './engine';
import { wordedIn } from './askwords';
import {
  easedFrom,
  FIND,
  firstGuess,
  followAt,
  heldTo,
  leadToday,
  LINE_OFF,
  loadsOf,
  maxStart,
  sameAsk
} from './lines';
import { LIGHT_SHARE, leadOf, lighterSets, sourceOf } from './formulas';
import { lastOf, lastSets, liftReadIn, sinceLongBreakOnIn } from './logindex';
import { onMax, planNowIn } from './planmax';
import { weeksOf } from './routines';
import { ruleLiftIn } from './loadsteps';
import { shareOf } from './nextload';
import { isMain } from './setkinds';
import { typedLabelIn } from './loads';
import { unitStepIn } from './units';
import { daysBetween, EPS_SAME, HUNDREDTHS } from './util';

/** A line of a plan as one workout has it: `full`, its sets on an ordinary day, where `n` are an easy one's fewer. */
interface LineToday extends SetLine {
  full?: number | undefined;
}
/** The lines of a lift's plan that come next, where the plan stands (planmax.ts), how much lighter the week is, and whether they are the workout that finds its max. */
export interface LinesNow extends PlanNow {
  lines: readonly LineToday[];
  off: number;
  find: boolean;
}

/** A plan of one line of sets as that line. */
const oneLine = (p: Plan): LineToday => ({
  ...{ n: +p.sets, lo: +p.repMin, hi: +p.repMax, full: p.full },
  ...(p.out ? { out: true } : {})
});
/** A line at the fewer sets of a deload, a lighter day or a lift eased back into, none of them all-out. */
const easyLine = ({ out: _out, ...p }: LineToday): LineToday => ({ ...p, n: lighterSets(p.n), full: p.full ?? p.n });

/** The lines a plan has next on day `T`: its week's, then those of every week; or the sets that find its max, where it takes percents of one it doesn't have. `easy`, on a day of fewer sets. */
export function linesNowIn(M: Model, exId: string, plan: Plan, T: string, easy: boolean): LinesNow {
  const now = linesNextIn(M, exId, plan, T);
  return easy ? { ...now, lines: now.lines.map(easyLine) } : now;
}
/** The same on an ordinary day. */
function linesNextIn(M: Model, exId: string, plan: Plan, T: string): LinesNow {
  const { sp } = plan,
    ex = EXIn(M, exId);
  if (!sp) return { lines: [oneLine(plan)], off: 0, find: false, week: 1, of: 1, begins: false, max: null };
  const at = planNowIn(M, ex, plan, T),
    k = sp.weeks[at.week - 1] ? at.week - 1 : 0;
  if (onMax(sp) && !at.max) {
    const one: SetLine = { n: 1, lo: FIND.reps, hi: FIND.reps };
    return { ...at, lines: Array.from({ length: FIND.sets }, () => one), off: 0, find: true };
  }
  return { ...at, lines: weeksOf(plan)[k], off: sp.weeks[k].off ?? 0, find: false };
}
/** Whether a day of a lift is one line of plain sets, with no weeks and no plan max. */
const plainDay = (now: LinesNow): boolean =>
  now.lines.length === 1 && now.lines[0].pc == null && now.of === 1 && !now.off && !now.find;

/** The last time a line taking a share of another load was done, or null: the same percent, or the same place in the lift, at the same reps. */
function lastLineIn(M: Model, exId: string, p: SetLine, i: number, T: string): Exposure | null {
  const at = (x: Exposure): boolean =>
    x.rr?.[0] === p.lo &&
    x.rr[1] === p.hi &&
    !x.out === !p.out &&
    (p.pc != null ? x.ln?.pc === p.pc : x.ln?.pc == null && (x.ln?.i ?? 0) === i);
  for (const x of liftReadIn(M, exId, T).reverse()) {
    const o = [...(x.others ?? []), x].find(at);
    if (o) return o;
  }
  return null;
}

/** What every line of a lift is asked under `plan` on its next lines `now`; `did`, the sets done today of each line, which those after them follow, or, with `still`, only give a lift never done before its first loads. */
export function askThemIn(
  M: Model,
  exId: string,
  plan: Plan,
  now: LinesNow,
  opts: SuggestOpts = {},
  did: readonly (readonly Done[])[] = [],
  still = false
): LineAsk[] {
  const ex = EXIn(M, exId),
    { lines, find, max } = now,
    { sp: _sp, out: _out, full: _full, ...rest } = plan,
    ease = easesBackIn(M, exId, opts),
    day: SuggestOpts = ease ? { ...opts, light: true, ease: true } : opts;
  /** A line as a plan of its own. */
  const planOf = (p: LineToday): Plan => ({
    ...rest,
    ...{ sets: p.n, repMin: p.lo, repMax: p.hi, rest: p.rest ?? plan.rest },
    ...(p.full != null ? { full: p.full } : {}),
    ...(p.out ? { out: true as const } : {})
  });
  // One line of plain sets is asked as the engine asks it, and nothing else is.
  if (plainDay(now)) {
    const p = planOf(lines[0]);
    return [{ plan: p, sg: suggestIn(M, exId, p, day), ln: p.out ? { out: true } : undefined }];
  }
  M = liftModelIn(M, ex);
  const T = opts.before || M.today(),
    easy = !!(day.deload || day.light),
    lead = leadOf(lines),
    inj = exInjuryIn(M, ex),
    off = easy ? 0 : now.off;
  // Lines that ask the same go by one number, and it is read over all of their sets.
  const own = lines.map((p, i) => {
    if (find || sourceOf(lines, i) !== 'own') return null;
    const alike = lines.flatMap((q, j) => (sourceOf(lines, j) === 'own' && sameAsk(p, q) ? [j] : []));
    const sum = (of: (q: LineToday) => number): number => alike.reduce((t, j) => t + of(lines[j]), 0);
    const all = { ...p, n: sum(q => q.n), full: p.full == null ? undefined : sum(q => q.full ?? q.n) };
    return { sg: suggestIn(M, exId, planOf(all), day), alike };
  });
  // Its loads are counted from one it was done at: a stack's max may lie between two of them.
  const lift = (p: SetLine, at: number | null): ReturnType<typeof ruleLiftIn> => ruleLiftIn(M, ex, planOf(p), at),
    before = liftReadIn(M, exId, T).pop(),
    L = lift(lines[lead], own[lead]?.sg.w ?? before?.topW ?? null),
    body = L.body;
  const base = find
    ? lines.map(() => null)
    : loadsOf(L, lines, {
        own: i => own[i]?.sg.w ?? null,
        max: max && (easy ? shareOf(max.w, body, LIGHT_SHARE) : max.w),
        off
      });
  const weekly = now.of > 1 && !find,
    planned: [number, number] = [lines.reduce((t, p) => t + p.n, 0), lines.filter(p => p.out).length];
  const first = lines.map((_, i) => 1 + lines.slice(0, i).reduce((t, p) => t + p.n, 0)),
    span = (i: number): SetSpan => [first[i], first[i] + lines[i].n - 1];
  // Nothing logged before today: a line's load is guessed from the sets done today (lines.ts firstGuess).
  const fresh = !find && base[lead] == null,
    today = did.flat();

  /** Line `i`'s load once today's sets are read, and why where they changed it. */
  const loads: (number | null)[] = [];
  // The heaviest line as done today: its load, and what its reps say it should have been.
  const heavy = topDone(did[lead]),
    was = heavy == null ? 0 : leadToday(lift(lines[lead], heavy), heavy, repsAt(did[lead], heavy));
  const said = lines.map((p, i): LineWhy | null => {
    const w = base[i],
      set = (x: number | null, why: LineWhy | null): LineWhy | null => {
        loads[i] = x;
        return why;
      };
    if (find) return set(null, { k: 'find', set: i + 1, n: lines.length });
    if (fresh) {
      // One written lighter than the heaviest is that from the first, once the heaviest is done.
      if (i > lead && lines[i].off != null && heavy != null) return set(followAt(L, lines, i, was), null);
      const cap = i > lead ? (loads[lead] ?? null) : null,
        g = did[i]?.length ? null : firstGuess(lift(p, today[0]?.w ?? null), today, p, heavy ?? cap),
        from = did.findIndex(x => x.length);
      return set(g, g == null ? (i ? { k: 'wait' } : null) : { k: 'guess', set: first[Math.max(0, from)] });
    }
    if (w == null) return set(null, null);
    let x = w,
      why: LineWhy | null = null;
    if (still) return set(w, null);
    if (i > lead && heavy != null && lines[i].pc == null && !off) {
      // Those after the heaviest line follow what it was today, not what it was asked.
      const to = sourceOf(lines, i) === 'off' ? followAt(L, lines, i, was) : Math.min(w, was);
      if (was < heavy - EPS_SAME && to < x - EPS_SAME) why = { k: 'too heavy', w: heavy, was: w };
      x = to;
    }
    for (let j = 0; j < i; j++)
      if (j < lead || lines[i].pc != null)
        for (const s of did[j] ?? []) {
          const most = heldTo(L, s.w, s.r, lines[j].lo, p.lo);
          if (most != null && most < x - EPS_SAME) {
            x = most;
            why = { k: 'fell short', w: s.w, r: s.r, lo: lines[j].lo, was: w };
          }
        }
    return set(x, why);
  });

  return lines.map((p, i): LineAsk => {
    const w = loads[i],
      mine = own[i],
      ask = planOf(p),
      from = sourceOf(lines, i),
      // At a share of another load, or in a lighter week, its sets say nothing of a number of their own.
      share = !find && !fresh && w != null && (from !== 'own' || off > 0),
      lowered = !share && w != null && mine?.sg.w != null && w < mine.sg.w - EPS_SAME;
    const ln: LineMark = {
      ...(i ? { i } : {}),
      ...(p.top ? { top: true } : {}),
      ...(ask.out ? { out: true } : {}),
      ...(p.off != null ? { off: p.off } : {}),
      ...(p.pc != null ? { pc: p.pc } : {}),
      ...(weekly ? { wk: [now.week, now.of] } : {}),
      ...{ all: planned },
      ...(p.pc != null && max ? { max: max.w } : {}),
      ...(share ? { at: base[i] ?? w } : {}),
      ...(lowered ? { held: true } : {}),
      ...(find ? { find: true } : {}),
      ...(off > 0 ? { less: off } : {})
    };
    const alike = mine?.alike ?? [],
      toBeat = (at: number): Suggestion['tgt'] => ({
        ...{ kind: 'load', w: at, repMin: p.lo, n: ask.sets },
        prevBest: mine?.sg.tgt?.prevBest ?? null
      });
    if (mine && !share && !lowered && !said[i] && (!easy || w == null)) {
      const at = alike.slice(0, alike.indexOf(i)).reduce((t, j) => t + lines[j].n, 0),
        from = first[i] - 1,
        said = (a: Ask): LineAsk => ({ plan: ask, ln, sg: wordedIn(M, ex, ask, { ...a, from }) });
      if (alike.length === 1) return from ? said(mine.sg) : { plan: ask, ln, sg: mine.sg };
      const sg = partOf(mine.sg, at, ask.sets),
        one = sg.tgt?.one;
      if (!sg.tgt || sg.w == null) return said(sg);
      // Lines on one number: the first says why it is that, but for a count over all of their sets, which is no line's; and one more rep is asked of the line it falls in.
      if (one && one[0] >= at && one[0] < at + ask.sets)
        return said({ ...sg, tgt: { ...toBeat(sg.w), ...{ kind: 'load', one: [one[0] - at, one[1]] } } });
      if (!at && sg.why.k !== 'beat') return said({ ...sg, tgt: toBeat(sg.w) });
    }
    const x = share ? lastLineIn(M, exId, p, i, T) : null,
      L0 = x && lastOf([x], x, q => `${typedLabelIn(M, ex, q.w, q.u)}×${q.r}`, M.today(), p.lo);
    const line = ((): LineWhy | null => {
      if (easy && !find && w != null) return { k: 'easy line', name: lightWord(day) };
      if (said[i]) return said[i];
      // Nothing to start from, and nothing done yet: the first set's load is the lifter's to pick.
      if (w == null) return null;
      if (off > 0) return { k: 'week', by: off };
      // How the max came to be is said once: on its first set, where a round starts.
      if (p.pc != null && max)
        return {
          ...{ k: 'max', pc: p.pc, max: max.w },
          now: now.begins && i === lines.findIndex(q => q.pc != null) ? max : null
        };
      if (from === 'off') {
        const top = heavy == null ? (base[lead] ?? 0) : was,
          of = span(lead);
        // A lift with nothing lighter, as a pull-up with nothing added, is at the heaviest line's own load.
        if (w > top - EPS_SAME) return { k: 'level', of };
        return p.off != null
          ? {
              k: 'lighter',
              by: p.off,
              of,
              full: easedFrom(L, lines, i, top),
              near: Math.abs(1 - (w + L.body) / (top + L.body) - p.off) > LINE_OFF / 2
            }
          : { k: 'climb', to: base[lead] ?? 0, of };
      }
      if (lowered || !mine) return { k: 'under', of: span(lead) };
      return { k: 'shared', of: alike[0] === i ? null : span(alike[0]) };
    })();
    const why: Why = inj ? { k: 'injury' } : line ? { k: 'line', y: line } : { k: 'first' };
    const last = L0
      ? { last: L0.line, ...lastSets(L0) }
      : mine
        ? { last: mine.sg.last, ...lastSets(mine.sg) }
        : { last: '' };
    // An injury flag holds a line at or under what the lift was last done at.
    const held = inj && w != null ? Math.min(w, before?.topW ?? w) : w;
    return {
      plan: ask,
      ln,
      sg: wordedIn(M, ex, ask, {
        ...last,
        w: held,
        ...{ lastR: Array<number>(ask.sets).fill(p.lo), lastW: held, why },
        ...(inj ? { inj } : {}),
        // Only a set on its own number has something to beat: the plan's reps at its load.
        tgt: share || easy || find || inj || held == null || mine?.sg.w == null ? null : toBeat(held)
      })
    };
  });
}

/** The reps of a line's sets done at a load. */
const repsAt = (sets: readonly Done[], w: number): number[] =>
  sets.filter(s => Math.abs(s.w - w) < EPS_SAME).map(s => s.r);
/** The heaviest load of the sets done of a line, or null with none. */
const topDone = (sets: readonly Done[] | undefined): number | null =>
  sets?.length ? Math.max(...sets.map(s => s.w)) : null;

/** An ask read over the sets of several lines, as one of them holds it: its part of last time's sets, from set `at`, `n` of them. */
const partOf = (sg: Suggestion, at: number, n: number): Suggestion => ({
  ...sg,
  lastR: sg.lastR.slice(at, at + n),
  prev: sg.prev?.slice(at, at + n),
  prevR: sg.prevR?.slice(at, at + n),
  prevL: sg.prevL?.slice(at, at + n)
});

/** What a lift is asked under its plan: whether it eases back, where the plan stands, and every line of it. Today, Plan, Stats, the coach and a workout's start all ask here, with the plan's own sets: those of an easy day are fewer (linesNowIn). `given`, the lines left of the lift it is done in place of today, as they are. */
export function askLinesIn(
  M: Model,
  exId: string,
  plan: Plan,
  opts: SuggestOpts = {},
  given?: LinesNow
): { ease: boolean; now: LinesNow; lines: LineAsk[] } {
  const ease = easesBackIn(M, exId, opts),
    now = given
      ? { ...given, lines: ease ? given.lines.map(easyLine) : given.lines }
      : linesNowIn(M, exId, plan, opts.before || M.today(), !!(opts.deload || opts.light || ease));
  return { ease, now, lines: askThemIn(M, exId, plan, now, opts) };
}

/** What every week of a lift's plan asks, a line each, and where the plan stands. The week that comes next is asked as the workout asks it; any other, as on an ordinary day at the plan max there is. `max`, one tried in place of the lift's (kg), or null for none. */
export function weekAsksIn(
  M: Model,
  exId: string,
  plan: Plan,
  opts: SuggestOpts = {},
  max?: number | null
): { now: LinesNow; weeks: LineAsk[][] } {
  const tried = max !== undefined,
    T = opts.before || M.today(),
    { now, lines } = tried
      ? { now: linesNowIn(M, exId, { ...plan, sp: undefined }, T, false), lines: [] }
      : askLinesIn(M, exId, plan, opts),
    held: PlanNow['max'] = !tried ? now.max : max == null ? null : { w: max, why: { k: 'typed' }, offer: null };
  const all = weeksOf(plan);
  const weeks = all.map((week, k) => {
    if (!tried && k + 1 === now.week && !now.find) return lines;
    const at = { lines: week, week: k + 1, of: all.length, off: plan.sp?.weeks[k].off ?? 0, max: held };
    return askThemIn(M, exId, plan, { ...at, find: false, begins: false }, { before: T });
  });
  return { now, weeks };
}

/** What a lift is asked by its leading line, the heaviest of them: what is said of the lift where one ask is. */
export function leadAskIn(M: Model, exId: string, plan: Plan, opts: SuggestOpts = {}): Suggestion {
  const { now, lines } = askLinesIn(M, exId, plan, opts);
  return lines[leadOf(now.lines)].sg;
}

/** A line of sets with the marks its plan gave it. */
const lineWith = (p: LineToday, ln: LineMark | undefined): LineToday => ({
  ...p,
  ...(ln?.out ? { out: true } : {}),
  ...(ln?.top ? { top: true } : {}),
  ...(ln?.off != null ? { off: ln.off } : {}),
  ...(ln?.pc != null ? { pc: ln.pc } : {})
});
/** A line of a lift as a block of the workout open holds it. */
export const lineOfBlock = ({ plan: p, ln, full }: DraftBlock): LineToday =>
  lineWith({ n: p.sets, lo: p.repMin, hi: p.repMax, rest: p.rest, full }, ln);
/** The same as a saved workout holds it: the sets done, or with none the plan's. */
export const lineOfSaved = ({ sets, rr, ps, ln }: SessionEx): LineToday =>
  lineWith({ n: sets.filter(isMain).length || (ps ?? 1), lo: rr?.[0] ?? 1, hi: rr?.[1] ?? rr?.[0] ?? 1 }, ln);
/** Lines done on another lift than the one they were planned for: a percent is of that one's max, so the heaviest goes by its own reps and the rest are as much lighter than it as they were. `off`, how much lighter the week is. */
export function linesElsewhere(lines: readonly LineToday[], off = 0): LinesNow {
  const most = Math.max(...lines.map(p => p.pc ?? 0)),
    lead = lines.findIndex(p => p.pc === most);
  const own = lines.map(
    ({ pc, ...p }, i): LineToday =>
      pc == null
        ? p
        : i === lead
          ? { ...p, top: true }
          : { ...p, off: Math.round((1 - pc / most) * HUNDREDTHS) / HUNDREDTHS }
  );
  return { lines: own, off, ...{ find: false, week: 1, of: 1, begins: false, max: null } };
}
/** Where the plan of a card on percentages stands on day `T`, its plan max with it, or null on any other. */
export function cardMaxIn(M: Model, card: readonly DraftBlock[], T: string): PlanNow | null {
  const [{ exId, plan }] = card,
    lines = card.map(lineOfBlock),
    of = card.find(b => b.ln?.wk)?.ln?.wk?.[1] ?? 1;
  if (!lines.some(p => p.pc != null)) return null;
  return planNowIn(M, EXIn(M, exId), { ...plan, sp: { weeks: Array.from({ length: of }, () => ({ lines })) } }, T);
}
/** The best estimate a lift shows of late (kg, of all it moves), and the plan max it fills in, about 90% of it; null with nothing to estimate from. */
export function maxFillIn(M: Model, exId: string, plan: Plan, T: string): { best: number; max: number } | null {
  const ex = EXIn(M, exId);
  M = liftModelIn(M, ex);
  const xs = sinceLongBreakOnIn(M, exId, liftReadIn(M, exId, T), T),
    last = xs[xs.length - 1],
    lately = xs.filter(x => daysBetween(x.date, last.date) <= IN_USE_DAYS).flatMap(x => x.best ?? []);
  if (!lately.length) return null;
  const best = Math.max(...lately);
  return { best, max: maxStart(ruleLiftIn(M, ex, plan, last.topW), best, unitStepIn(M)) };
}

/** What a card of the workout open is asked now, a block a line, from the sets done on it; `still`, where today's sets move no load of the lift. Null where there is nothing left to follow: the heaviest line was taken out, so the others keep the loads they have. */
export function askCardIn(M: Model, card: readonly DraftBlock[], opts: SuggestOpts, still: boolean): LineAsk[] | null {
  const [{ exId, plan }] = card,
    lines = card.map(lineOfBlock),
    marks = card.map(b => b.ln),
    lead = marks[leadOf(lines)],
    less = marks.find(l => l?.less)?.less ?? 0,
    [week, of] = marks.find(l => l?.wk)?.wk ?? [1, 1];
  if (lead?.at != null && lead.pc == null && !less) return null;
  const max = cardMaxIn(M, card, opts.before || M.today());
  const now: LinesNow = {
    ...{ lines, week, of, off: less, find: marks.some(l => l?.find) },
    ...{ begins: !!max?.begins, max: max?.max ?? null }
  };
  const did = card.map(b => b.sets.filter(x => x.done && isMain(x)).map(x => ({ w: +(x.w ?? 0), r: +(x.r ?? 0) })));
  return askThemIn(M, exId, plan, now, opts, did, still).map((a, i) => {
    // Its place, its week and what the whole lift was planned at stay as the workout began with them.
    const { i: at, wk, all } = marks[i] ?? {};
    return { ...a, ln: { ...a.ln, ...(at ? { i: at } : {}), ...(wk ? { wk } : {}), ...(all ? { all } : {}) } };
  });
}
