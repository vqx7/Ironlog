/* The words of a plan of more than one kind of set, weeks or percentages: why a line of sets is at its load, what its
   target is, and what the whole lift is asked in one line. Said in the lifter's own loads, never in percents of a max
   (V, 2026-12-27). askwords.ts words everything else a lift is asked. */

import type { ExerciseLike, LineAsk, LineWhy, MaxNow, Model, SetSpan } from './model';
import type { PlanNow } from './planmax';
import type { Plan, PlanItem, SetLine, SetStyle } from './types';

import { UIn } from './model';
import { awayWords, effLeast, effScaleOf, LIGHT_RIR, repSpan } from './format';
import { patternOf } from './library';
import { fmtWIn, loadLabelIn, loadNote } from './loads';
import { LINE_OFF, MAX_START } from './lines';
import { STUCK_RUN } from './nextload';
import { EPS_SAME, PERCENT, pctOf, r1, upFirst } from './util';

/** What an all-out last set is. */
const ALL_OUT = (lo: number, sets: number): string =>
  `${sets > 1 ? 'Last set: get' : 'Get'} at least ${lo} rep${lo === 1 ? '' : 's'}, then as many more good ones as you can. Stop before you'd miss one.`;
/** Added to it on a lift that can pin the lifter under the load. */
const SAFE = 'Use safeties or a spotter.';

/** A load as the lift says it, with its unit: "205 lb", "BW+25", "30 lb of help". */
const loadIn = (M: Model, ex: ExerciseLike, kg: number): string =>
  `${loadLabelIn(M, ex, kg)}${ex.bw ? '' : ' ' + UIn(M)}${loadNote(ex)}`;
/** The same after another load, its unit said already: "205". */
const bareIn = (M: Model, ex: ExerciseLike, kg: number): string => loadLabelIn(M, ex, kg);

/** What to do with a training max field where nothing logged fills it in. */
export const MAX_BLANK = `Type about ${pctOf(MAX_START)}% of your best single, or leave it blank and your first workout finds it.`;

/** Sets by their place in the lift: "set 1", "sets 2-4". */
const setsAt = ([a, b]: SetSpan): string => (a === b ? `set ${a}` : `sets ${a}-${b}`);
/** Whether a lift can pin its lifter: a loaded press or squat off a machine. */
const pins = (ex: ExerciseLike): boolean =>
  (patternOf(ex) === 'press' || patternOf(ex) === 'squat') && (ex.equip === 'barbell' || ex.equip === 'dumbbell');

/** How a plan's all-out last set is done, line by line, or nothing on any other plan: on the card once that set is the one to do (`sets` 1), and behind its target's i before. */
export const allOutWords = (ex: ExerciseLike, plan: Pick<Plan, 'repMin' | 'sets' | 'out'>): string[] =>
  plan.out && !ex.timed ? [ALL_OUT(+plan.repMin, +plan.sets), ...(pins(ex) ? [SAFE] : [])] : [];

/** The target of a line: "5 reps a set at 200 lb", "5+ reps at 230 lb". */
export function lineTarget(plan: Plan, ex: ExerciseLike, why: LineWhy, at: string): string {
  if (why.k === 'find') {
    const five = `${plan.repMin} reps`;
    return why.set === 1
      ? `${five} with a light load`
      : why.set === why.n
        ? `${five}, about 2 to spare`
        : `${five}, heavier than set ${why.set - 1}`;
  }
  if (!at || why.k === 'easy line') return '';
  const lo = +plan.repMin,
    more = plan.out || +plan.repMax > lo,
    reps = ex.timed ? `${lo}s${more ? '+' : ''}` : `${lo}${more ? '+' : ''} rep${lo === 1 && !more ? '' : 's'}`;
  if (+plan.sets === 1) return `${reps} at ${at}`;
  return plan.out && +plan.repMax === lo
    ? `${lo} reps a set at ${at}, ${lo}+ on the last`
    : `${reps} a ${ex.timed ? 'hold' : 'set'} at ${at}`;
}

/** How a training max came to be what it is, on the first set it is new for; nothing where the lifter typed it or it stands. */
function maxWordsIn(M: Model, ex: ExerciseLike, now: MaxNow | null): string {
  if (!now) return '';
  const y = now.why,
    max = (kg: number): string => loadIn(M, ex, kg);
  const sets = (out: boolean): string => (out ? 'all-out set' : 'set');
  switch (y.k) {
    case 'typed':
    case 'held':
    case 'open':
      return '';
    case 'found':
      return `Training max is ${max(now.w)}, about ${pctOf(MAX_START)}% of your best estimate from ${bareIn(M, ex, y.set.w)}×${y.set.r}.`;
    case 'up': {
      const up = `Training max goes up ${fmtWIn(M, now.w - y.from)} ${UIn(M)}, to ${bareIn(M, ex, now.w)}.`;
      if (now.offer != null) return `${up} Your ${sets(y.out)}s say you're good for ${bareIn(M, ex, now.offer)}.`;
      return `${up} ${y.cut ? `You hit every ${sets(y.out)} you did.` : `You hit every ${sets(y.out)}.`}`;
    }
    case 'just': {
      const stays = `Training max stays at ${max(now.w)}.`;
      if (now.offer != null) return `${stays} Your ${sets(y.out)}s say you're good for ${bareIn(M, ex, now.offer)}.`;
      return y.cut
        ? `${stays} You skipped one of your ${sets(y.out)}s.`
        : `${stays} You got your ${sets(y.out)} with none extra. Beat it by a rep, or get it ${STUCK_RUN} times in a row, and it goes up.`;
    }
    case 'again': {
      const s = y.short;
      return `Training max stays at ${max(now.w)} for one more try.${s ? ` You got ${s.r} of ${s.lo}${s.of > 1 ? ` in week ${s.week}` : ' last time'}.` : ''}`;
    }
    case 'back':
      return `Training max comes down ${fmtWIn(M, y.from - now.w)} ${UIn(M)}, to ${bareIn(M, ex, now.w)}. Your ${sets(y.out)}s fell short.`;
    case 'away':
      return `Back after ${awayWords(y.days)}: training max starts lighter, at ${max(now.w)} instead of ${bareIn(M, ex, y.from)}.`;
  }
}

/** Why a line is at its load `w`, in words. */
export function lineWhyIn(M: Model, ex: ExerciseLike, plan: Plan, y: LineWhy, w: number): string {
  const at = loadIn(M, ex, w),
    these = +plan.sets === 1 ? 'this set is' : 'these sets are';
  switch (y.k) {
    case 'lighter':
      return `${y.near && y.full == null ? 'About ' : ''}${pctOf(y.by)}% lighter than ${setsAt(y.of)}${y.full == null ? (y.near ? ', as close as your weights get' : '') : ` is ${loadIn(M, ex, y.full)}, too heavy for ${repSpan(plan.repMin, plan.repMax)}${ex.timed ? 's' : ' reps'}, so go lighter`}.`;
    case 'climb':
      return `Building up to ${loadIn(M, ex, y.to)} on ${setsAt(y.of)}.`;
    case 'level':
      return `You have nothing lighter, so it's the same as ${setsAt(y.of)}.`;
    case 'max':
      return maxWordsIn(M, ex, y.now);
    case 'week':
      return `Deload week: ${pctOf(y.by)}% less weight.`;
    case 'under':
      return `Never heavier than ${setsAt(y.of)}.`;
    case 'shared':
      return y.of
        ? `Same weight and reps as ${setsAt(y.of)}.`
        : `Once ${+plan.sets === 1 ? 'you hit' : 'every set hits'} ${plan.repMax}${ex.timed ? 's' : ' reps'}, ${ex.assist ? 'take some help off' : 'the weight goes up'}.`;
    case 'easy line':
      return `${y.name}: about ${at} for ${repSpan(plan.repMin, plan.repMax)}${ex.timed ? 's' : ' reps'}, with ${effLeast(effScaleOf(M.s.settings), LIGHT_RIR)}. No target.`;
    case 'too heavy':
      return `${loadIn(M, ex, y.w)} was too heavy today, so ${these} ${at}, not ${bareIn(M, ex, y.was)}.`;
    case 'fell short':
      return `You got ${y.r} of ${y.lo} ${ex.timed ? 'seconds' : 'reps'} at ${loadIn(M, ex, y.w)}, so ${these} ${at}, not ${bareIn(M, ex, y.was)}.`;
    case 'guess':
      return `Based on set ${y.set}. Change it if it feels off.`;
    case 'wait':
      return 'Do set 1 and this weight fills in.';
    case 'find':
      return y.set === 1
        ? `No training max yet. Go heavier each set. On set ${y.n}, do ${plan.repMin} reps with about 2 to spare. That one sets it.`
        : y.set === y.n
          ? 'This one sets your training max.'
          : '';
  }
}

/** The rule behind a line's load, for the target's i, or nothing where its reason says it all. */
export function lineRuleIn(M: Model, ex: ExerciseLike, plan: Plan, y: LineWhy): string {
  switch (y.k) {
    case 'lighter':
      return `When the weight on ${setsAt(y.of)} changes, ${+plan.sets === 1 ? 'this one does' : 'these do'} too.`;
    case 'climb':
      return `Each step before ${setsAt(y.of)} is about ${pctOf(LINE_OFF)}% lighter, and moves when it does.`;
    case 'max':
      return `${pctOf(y.pc)}% of your training max, ${loadIn(M, ex, y.max)}, rounded to a weight you have.`;
    case 'week':
      return "A deload week won't change the targets that follow.";
    default:
      return '';
  }
}

/** The styles that fill a lift's lines in, by the names Plan gives them. */
export const STYLE_NAMES: Readonly<Record<SetStyle, string>> = {
  heavy: 'Top Set + Back-Offs',
  pyramid: 'Pyramid',
  '531': '5/3/1'
};
/** The reps a line asks of a set: "8-10", "5+" with an all-out last set, "30s". */
const repsOf = (ex: Pick<ExerciseLike, 'timed'>, { lo, hi, out }: Pick<SetLine, 'lo' | 'hi' | 'out'>): string =>
  `${out ? lo : repSpan(lo, hi, '-')}${ex.timed ? 's' : ''}${out ? '+' : ''}`;
/** The same of a line's plan in a workout. */
const repsAsked = (ex: Pick<ExerciseLike, 'timed'>, p: Plan, out: boolean): string =>
  repsOf(ex, { lo: +p.repMin, hi: +p.repMax, ...(out ? { out } : {}) });
/** The sets and reps of a line: "3 × 8-10", "1 × 5+". */
export const setsSaid = (ex: Pick<ExerciseLike, 'timed'>, p: SetLine): string => `${p.n} × ${repsOf(ex, p)}`;
/** A list of lines by their sets and reps: "1 × 5, 3 × 8-10"; three or more of one set each, by their reps alone: "12, 10, 8, 6". */
const listSaid = (ex: Pick<ExerciseLike, 'timed'>, lines: readonly SetLine[]): string =>
  lines.map(p => (lines.length > 2 && lines.every(q => q.n === 1) ? repsOf(ex, p) : setsSaid(ex, p))).join(', ');
/** What a lift's plan has today, beside its name: "1 × 5, 3 × 5", "Week 1 of 3", or that it is the workout that finds its max. `named`, with the style a plan of weeks came from: "5/3/1, week 1 of 3". */
export function linesSaid(
  ex: Pick<ExerciseLike, 'timed'>,
  lines: readonly Pick<LineAsk, 'plan' | 'ln'>[],
  by: SetStyle | undefined,
  named: boolean
): string {
  const { find, wk } = lines[0].ln ?? {},
    style = by === '531' ? `${STYLE_NAMES[by]}, ` : '';
  if (find) return upFirst(`${style}first time`);
  if (wk) return upFirst(`${named ? style : ''}week ${wk[0]} of ${wk[1]}`);
  return listSaid(
    ex,
    lines.map(({ plan: p, ln }) => ({ n: +p.sets, lo: +p.repMin, hi: +p.repMax, ...(ln?.out ? { out: true } : {}) }))
  );
}

/** What a lift of several lines is asked, in one line: "175×5, 200×5, 230×5+", or "225×5, then 3 sets of 5 at 200 lb"; nothing where it has no load yet. */
export function linesAskIn(M: Model, ex: ExerciseLike, lines: readonly LineAsk[]): string {
  if (lines[0].ln?.find) return `${lines.length} sets of ${+lines[0].plan.repMin}, heavier each set`;
  return lines
    .map(({ plan, sg }, i) => {
      if (sg.w == null) return null;
      const n = +plan.sets,
        reps = repsAsked(ex, plan, !!plan.out);
      return n === 1
        ? `${i ? ', ' : ''}${bareIn(M, ex, sg.w)}×${reps}`
        : `${i ? ', then ' : ''}${n} ${ex.timed ? 'holds' : 'sets'} of ${reps} at ${loadIn(M, ex, sg.w)}`;
    })
    .filter(x => x != null)
    .join('');
}

/** A week of a plan in one line, by the load of each line of it (kg, null with none yet): "175×5, 200×5, 230×5+", "3 × 8-10 at 185"; with no load yet, by its percents. */
export const weekSaidIn = (
  M: Model,
  ex: ExerciseLike,
  lines: readonly SetLine[],
  loads: readonly (number | null | undefined)[]
): string =>
  lines
    .map((p, i) => {
      const w = loads[i],
        at = w != null ? bareIn(M, ex, w) : p.pc != null ? `${r1(p.pc * PERCENT)}%` : '';
      return p.n === 1 && at ? `${at}×${repsOf(ex, p)}` : `${setsSaid(ex, p)}${at ? ` at ${at}` : ''}`;
    })
    .join(', ');

/** A planned exercise's sets in one line, as Plan's list has them: "3 × 8-10", "1 × 5, 3 × 8-10", "12, 10, 8, 6", "5/3/1, week 1 next", "4 weeks, week 2 next". `now`, where a plan of weeks stands. */
export function planSaid(
  ex: Pick<ExerciseLike, 'timed'>,
  it: Pick<PlanItem, 'sp'>,
  weeks: readonly (readonly SetLine[])[],
  now: PlanNow | null
): string {
  const [lines] = weeks,
    { by } = it.sp ?? {};
  if (weeks.length > 1)
    return `${by === '531' ? STYLE_NAMES[by] : `${weeks.length} weeks`}, ${now && !now.max && lines.some(p => p.pc != null) ? 'no training max yet' : `week ${now?.week ?? 1} next`}`;
  return listSaid(ex, lines);
}

/** What "+" after a number of reps means, on a plan with an all-out set; nothing on one with none. */
export function outsSaid(weeks: readonly (readonly SetLine[])[]): { reps: string; what: string } | null {
  const p = weeks.flat().find(q => q.out);
  return p ? { reps: `${p.lo}+`, what: `do ${p.lo}, then as many more as you can.` } : null;
}

/** Weeks of a plan whose heaviest sets are at one load though not planned so, which the steps of the lift's loads (`step`, kg) made of them: said, or nothing where there are none. */
export function sameWeeksSaidIn(
  M: Model,
  ex: ExerciseLike,
  weeks: readonly { lead: SetLine; off: number; w: number | null }[],
  step: number
): string {
  const share = (x: (typeof weeks)[number]): number => (x.lead.pc ?? 1) * (1 - x.off);
  const alike = weeks.map(x =>
    weeks.flatMap((y, j) => (x.w != null && y.w != null && Math.abs(x.w - y.w) < EPS_SAME ? [j] : []))
  );
  const k = alike.findIndex((js, i) => js.some(j => Math.abs(share(weeks[j]) - share(weeks[i])) > EPS_SAME)),
    js = alike[k];
  if (!js || !(step > 0)) return '';
  const names = `${js
    .slice(0, -1)
    .map(j => j + 1)
    .join(', ')} and ${js[js.length - 1] + 1}`;
  return `Weeks ${names} are ${js.length > 2 ? 'all' : 'both'} ${loadIn(M, ex, weeks[k].w ?? 0)}, because ${ex.equip === 'machine' || ex.equip === 'cable' ? 'this machine' : 'this lift'} goes up ${fmtWIn(M, step)} ${UIn(M)} at a time.`;
}
