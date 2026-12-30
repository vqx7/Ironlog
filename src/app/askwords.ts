/* The words of what the app asks of a lift: the sentence, the target alone and the note under it, made from the ask's
   numbers (engine.ts), last, once its load is settled on what the lifter can put on the bar or take off the rack. Nothing
   else writes them and nothing changes them afterwards: a load is never swapped inside a finished sentence, where 1 to 5
   turned "12 to 20" into "52 to 20". Each function that reads the log, the date or a cache takes the model first (model.ts). */

import type { Plan, Need } from './types';
import type { Ask, Brief, Drift, End, ExerciseLike, LineAsk, Model, Suggestion } from './model';
import { EXIn, UIn, holdsIn, liftModelIn } from './model';
import { BACK_RIR, LIGHT_SHARE, fineAtFirst, repStep } from './formulas';
import {
  LIGHT_RIR,
  awayWords,
  effAt,
  effLeast,
  effScaleOf,
  fmtDateFrom,
  leastReps,
  rangeWords,
  repSpan,
  repsEach
} from './format';
import { injLabel, loadMode } from './library';
import { allOutWords, lineRuleIn, lineTarget, lineWhyIn } from './linewords';
import { fmtWIn, loadLabelIn, loadNote, saidLoadIn, typedLabelIn } from './loads';
import { unitOfIn } from './loadsteps';
import { STUCK_RUN } from './nextload';
import { overSets } from './session';
import { otherUnitIn } from './units';
import { rackTolIn } from './gym';
import { EPS_SAME, count, pctOf, upFirst } from './util';

/** The slower lowering suggested once reps are maxed, in seconds: a lifting convention, not a number the app reads back. */
const SLOW_LOWER_S = [3, 4] as const;

/** The target alone, "26+ reps over 3 sets at 185 lb" or "195 lb for 8+ reps in every set"; for a lift held, its load, "185 lb, same as last time" or "185 lb, as on Oct 26"; else empty with nothing to beat. */
function targetIn(M: Model, plan: Plan, ex: ExerciseLike, a: Ask, at: string): string {
  const t = a.tgt;
  // A lift held repeats a workout: last time's, or, where that one was made lighter, the one before it, by its date.
  if (a.why.k === 'held')
    return a.basis ? `${at}, same as ${fmtDateFrom(a.basis, M.today())}` : `${at}, same as last time`;
  if (!t) return '';
  const s = ex.timed ? 's' : '',
    reps = ex.timed ? '' : ' reps';
  if (a.why.k === 'up' && a.why.run) return `${at} for ${repsEach(plan, t.repMin ?? 0, ex.timed)}`;
  if (t.more) {
    const all = new Set(t.more).size === 1;
    return `${at} for ${all ? t.more[0] : t.more.join(', ')}${s}${reps}${all && t.more.length > 1 ? ` in every ${ex.timed ? 'hold' : 'set'}` : ''}, ${ex.timed ? `${repStep(ex)}s` : 'one'} more than last time`;
  }
  // Fewer reps than the plan's are fine at first, or the plan's top or more: said as such, since neither is a number to hit exactly.
  if (t.r != null)
    return `${at} for ${repSpan(plan.repMin, plan.repMax, '-')}${reps}, ${fineAtFirst(+plan.repMin)} or more at first`;
  if (a.why.k === 'more')
    return `${at} for ${t.repMin}${s} or more${+plan.sets === 1 ? '' : ` in every ${ex.timed ? 'hold' : 'set'}`}`;
  if (t.kind === 'load') return `${at} for ${repsEach(plan, t.repMin ?? 0, ex.timed)}`;
  const top = a.why.k === 'beat' && a.why.end === 'heaviest' ? ', the heaviest available' : '';
  return `${Number(t.total) + 1}${s}+${reps} ${overSets(Number(t.n), plan, ex.timed ? 'hold' : 'set')} at ${at}${top}`;
}

/** The same target in the fewest words, beside its load: the number to reach, then what it is of: "18+ total reps", "8+ a set", "+1 a set"; nothing where there is nothing to beat. */
function needIn(plan: Plan, ex: ExerciseLike, a: Ask): Need | null {
  const s = ex.timed ? 's' : '',
    each = ex.timed ? 'a hold' : 'a set',
    reps = ex.timed ? '' : 'reps',
    one = +plan.sets === 1,
    y = a.why,
    t = a.tgt;
  const least = (n: number): Need => {
    const at = leastReps(plan, n, ex.timed);
    return plan.out && !at.endsWith('+')
      ? one
        ? [`${at}+`, reps]
        : [at, `${each}, ${at}+ last`]
      : [at, one ? reps : each];
  };
  if (y.k === 'held') return ['Same', 'as last time'];
  if (y.k === 'line')
    return y.y.k === 'find'
      ? [`${+plan.repMin}`, reps]
      : y.y.k === 'easy line' || a.w == null
        ? null
        : least(+plan.repMin);
  if (!t) return null;
  if (y.k === 'up' && y.run) return least(t.repMin ?? 0);
  if (t.more) return [`+${repStep(ex)}${s}`, one ? reps : each];
  if (t.r != null) return [`${fineAtFirst(+plan.repMin)}+`, `${one ? reps : each}`];
  if (y.k === 'more') return [`${t.repMin}${s}+`, one ? reps : each];
  if (t.kind === 'load') return least(t.repMin ?? 0);
  const n = Number(t.n);
  return [
    `${Number(t.total) + 1}${s}+`,
    n === 1 ? reps : n < +plan.sets ? `in ${n} ${ex.timed ? 'holds' : 'sets'}` : totalOf(ex)
  ];
}

/** Why, in words: the sentence after the line of last time's sets. */
function whyIn(M: Model, ex: ExerciseLike, plan: Plan, a: Ask, target: string): string {
  const y = a.why,
    w = a.w ?? 0,
    top = a.top ?? w,
    t = a.tgt;
  const lbl = (kg: number): string => `${loadLabelIn(M, ex, kg)}${ex.bw ? '' : ' ' + UIn(M)}${loadNote(ex)}`;
  const at = lbl(w);
  // The load was moved to the nearest one the lifter can make, and a reps target aimed at it: said plainly, in place of the case's own words.
  if (a.near && t) {
    const near = {
      plates: 'the closest your plates get',
      rack: 'the closest on your rack',
      unit: `the closest in ${UIn(M)}`
    }[a.near];
    return `${at} is ${near} to last time's weight. Aim for ${t.kind === 'load' ? repsEach(plan, t.repMin ?? 0) : target}.`;
  }
  /* Last time's load is quoted as it was typed (typedLabelIn): "Every set at 225 lb", never the 102.1 kg it converts to.
     The way up from it is the step added when it was typed in the unit on screen; from a load typed in the other unit it
     is the load to go to, since a difference across units is a conversion no plate makes ("add 5.4 kg" to 225 lb). */
  const u = unitOfIn(M, ex, top),
    other = otherUnitIn(M, u);
  const was = other ? `${typedLabelIn(M, ex, top, u)}${loadNote(ex)}` : lbl(top);
  const up = other ? `go to ${at}` : `add ${fmtWIn(M, w - top)} ${UIn(M)}`;
  const span = repSpan(plan.repMin, plan.repMax, '-');
  // A lighter day or a way back at the load it already had: the lift has no lighter one near enough (nearestTo).
  const again = Math.abs(w - top) <= rackTolIn(M) && w !== 0;
  const sc = effScaleOf(M.s.settings);
  const rr = +plan.rir || 0;
  // A first session: the reps and the reps to spare, in one short line a new lifter can act on (V, 2026-11-14: no "a load you could lift about 14 times", which read as 14 reps, and no explaining).
  const first = `${repSpan(plan.repMin, plan.repMax)} rep${+plan.repMax === 1 ? '' : 's'}. ${rr >= 1 ? `Stop with about ${count(rr, 'rep')} to spare` : 'Go to your last good rep'}`;
  const s = ex.timed ? 's' : '',
    what = ex.timed ? 'hold' : 'set';
  // The workouts an ask is read from, dated where the lift was done again after them.
  const day = (d: string): string => fmtDateFrom(d, M.today()),
    inARow = (on: string | null): string => `${STUCK_RUN} workouts in a row${on == null ? '' : `, up to ${day(on)}`}`;
  // A plan of one set is told of that set: the others of the day may have been for other reps.
  const one = +plan.sets === 1,
    all = one ? 'You' : `Every ${what}`,
    did = (verb: string, reps: string): string =>
      one ? `You ${verb} ${reps} at ${was}` : `Every ${what} at ${was} ${verb} ${reps}`;
  // In the lifter's effort scale (RPE lifters are not told RIR).
  const rpe = sc === 'rpe' ? 'RPE ' : '';
  const light = (rir: number): string =>
    `Last time was easy: ${rpe || 'RIR '}${effAt(sc, rir)} at ${was}, and your plan asks for ${rpe}${effAt(sc, rr)}.`;
  // The load asked for and the plan's reps, with what is fine there at first where it gives fewer.
  const goal = (): string =>
    `${at} for ${span}${ex.timed ? 's' : ' reps'}.${t?.r != null ? ` ${fineAtFirst(+plan.repMin)} or more is fine at first.` : ''}`;
  switch (y.k) {
    case 'injury': {
      const flag = `${injLabel(a.inj ?? '')} injury`;
      if (ex.timed)
        return a.last
          ? `${flag}: go no heavier than ${at}, keep it easy, and stop if it hurts.`
          : `${flag}: keep the holds short and easy, and stop if it hurts.`;
      const eff = effLeast(sc, LIGHT_RIR);
      return a.last
        ? `${flag}: go no heavier than ${at}, keep ${eff}, and stop if it hurts.`
        : `${flag}: start light, keep ${eff}, and stop if it hurts.`;
    }
    case 'first': {
      if (ex.timed)
        return `${a.away ? `Back after ${awayWords(a.away)}. ` : ''}Hold for ${span} seconds${ex.perSide ? ' per side' : ''} each set.`;
      // Beside "First time", over the numbers, the line says only what to do.
      const lead = a.away ? `Back after ${awayWords(a.away)}: ` : y.on ? `First time on ${y.on}: ` : '',
        todo = `${ex.assist ? 'set enough help to get' : ex.bw ? 'bodyweight only,' : 'pick a weight for'} ${first}.`;
      return lead ? lead + todo : upFirst(todo);
    }
    case 'kin': {
      const lead = a.away ? `Back after ${awayWords(a.away)}. ` : y.on ? `First time on ${y.on}. ` : '';
      const from = EXIn(M, a.kin ?? '').name;
      return y.light
        ? `${lead}${y.light}, based on your ${from}: about ${at} for ${span} reps, with ${effLeast(sc, LIGHT_RIR)}. Half the usual sets, no target.`
        : `${lead}Based on your ${from}: about ${at} for ${first}.`;
    }
    case 'same':
      return `${y.today ? 'Earlier today' : 'Earlier that day'}: ${y.sets}. Match that. The weight doesn't go up twice in one day.`;
    case 'held':
      return y.all ? ALL_HELD : "On hold at last time's weight. To move up again, turn off **Hold the Weight**.";
    case 'light':
      return ex.timed
        ? `${y.name}: ${w ? 'same weight, ' : ''}hold about two thirds as long, and stop well before you shake.`
        : again
          ? `${y.name}: ${at} again, half the sets, each with ${effLeast(sc, LIGHT_RIR)}. No target.`
          : `${y.name}: about ${at} for ${span} reps, with ${effLeast(sc, LIGHT_RIR)}. Half the usual sets, no target.`;
    case 'back': {
      // A lift held goes back to its weight next; any other builds from this session.
      const next = holdsIn(M, ex.id) ? `Next time, back to ${was}.` : 'Next time builds on what you do today.';
      return ex.timed
        ? `Back after ${a.back} weeks: ${w ? 'same weight, ' : ''}hold about ${pctOf(LIGHT_SHARE)}% as long, and stop before you shake. ${next}`
        : `Back after ${a.back} weeks: ${again ? 'the same' : 'about'} ${at} for ${span} reps with ${effLeast(sc, BACK_RIR)}. ${next}`;
    }
    case 'returned':
      return `You're back at your weight from before the break. Next: ${at} for ${repsEach(plan, y.reps)}.`;
    case 'returning':
      return `Going by your last workout, ${at} fits your usual ${y.reps} reps.${w < y.to - EPS_SAME && at !== lbl(y.to) ? ` You're working back up to ${lbl(y.to)}.` : ''} Aim for ${repsEach(plan, t?.repMin ?? +plan.repMin)}.`;
    case 'easy':
      return `${light(y.rir)} Try ${goal()}`;
    case 'past':
      return `${y.out ? `Your all-out set at ${was} got ${y.reps} reps` : one ? did('reached', `${y.reps} reps`) : `${did('reached', `${y.reps}+`)} reps`}, well past your ${rangeWords(plan)}. Try ${goal()}`;
    // Said under the target, which names the load and its reps already.
    case 'heavy':
      return y.at
        ? `${sentence(was)} was for ${repSpan(...y.at)}${s || ' reps'}. This time it's ${span}${s || ' reps'}, so go lighter.`
        : `${sentence(was)} was too heavy for ${span}${s || ' reps'}.`;
    case 'bad day':
      return `${all} came in under ${plan.repMin}${s || ' reps'} at ${was}, a weight you've done for ${plan.repMin}${s}+ before. Give it another go: ${plan.repMin}${s}+${s ? '' : ' reps'}${one ? '' : ` in every ${what}`}.`;
    case 'missed':
      return `You missed ${ex.timed ? 'seconds' : 'reps'} at ${was} ${y.on == null ? 'last time' : `on ${day(y.on)}`}${again ? '. Give it another go' : `. You've done ${plan.repMin}${s}+${s ? '' : ' reps'} at ${at}, so go back to that`}.`;
    case 'stuck':
      return `You missed ${ex.timed ? 'seconds' : 'reps'} at ${was} ${STUCK_RUN} workouts in a row. Go lighter, then work back up to it.`;
    case 'back off':
      return `Backed off from ${was}. Work back up to it from here.`;
    case 'more': {
      const lead = y.rir != null ? light(y.rir) : `${did('hit', `${plan.repMax}${s || ' reps'}`)}.`;
      if (y.next == null) return `${lead} ${endWords(y.end, plan, ex)}`;
      const next = lbl(y.next);
      // Each way the next load comes, the soonest first; one the reps alone can bring, and are nowhere near, is too far.
      const when = [
        y.at != null && `once ${one ? 'you hit' : `every ${what} hits`} ${y.at}${s || ' reps'}`,
        y.left != null && `after ${y.left} more ${y.left === 1 ? 'workout' : 'workouts'} like this`,
        y.until != null && `from ${fmtDateFrom(y.until, M.today())} on`
      ].filter(Boolean);
      const come = when.length
        ? `Go ${y.until != null ? 'back ' : ''}to ${next} ${when.join(', or ')}.`
        : `${sentence(next)} is too big a jump from ${at}.`;
      return `${lead} ${come}${y.at == null ? ` ${BETWEEN}` : ''}`;
    }
    case 'up': {
      const go = !ex.assist
        ? up
        : w === 0
          ? 'try it without help'
          : other
            ? up
            : `take ${fmtWIn(M, w - top)} ${UIn(M)} of help off`;
      const most = y.cap != null && w >= y.cap - EPS_SAME ? ', the heaviest you have,' : '';
      if (ex.timed)
        return `${did('reached', `${plan.repMax}s`)}: ${go}${ex.bw ? ', a plate or a vest' : ''}${most || (ex.bw ? ',' : '')} and aim for ${plan.repMin}s+.`;
      if (y.run) {
        const three =
          y.rir != null
            ? light(y.rir)
            : y.run.length
              ? `You did ${y.run.map(r => `${r}${s}`).join(', ')} at ${was} ${inARow(y.on)}.`
              : `${all} reached ${plan.repMax}${s || ' reps'} at ${was}, ${inARow(y.on)}.`;
        return one
          ? three
          : `${three} If ${what} ${(a.from ?? 0) + 1} is too ${ex.assist ? 'hard' : 'heavy'}, your next ${what}s go back to ${was}.`;
      }
      return t?.r != null
        ? `${did('hit', `${plan.repMax} reps`)}: ${go}${most} for ${span} reps. ${fineAtFirst(+plan.repMin)} or more is fine at first.`
        : `${did('hit', `${plan.repMax} reps`)}: ${go}${most} and aim for ${leastReps(plan, t?.repMin ?? +plan.repMin)} reps.`;
    }
    case 'beat': {
      if (y.more) {
        // At the weight the target names already.
        const reps = y.more.reps.map(r => `${r}${s}`).join(', ');
        return y.more.run
          ? `Same ${reps} for ${inARow(y.more.on)}. Time for ${ex.timed ? `${repStep(ex)}s more` : 'one more rep'}.`
          : `You did ${reps} ${y.more.on == null ? 'last time' : `on ${day(y.more.on)}`}.`;
      }
      const beat = `Beat ${t?.total}${ex.timed ? 's' : ' reps'} ${overSets(Number(t?.n), plan, what)} at ${at}`;
      const over = y.over ? `. ${pastTop(ex, plan)}` : '';
      return y.end
        ? [`${beat}${over}.`, STAYS[y.end] && `${STAYS[y.end]}, so add ${ex.timed ? 'seconds' : 'reps'} instead.`]
            .filter(Boolean)
            .join(' ')
        : `${beat}${over}. Once ${one ? 'you hit' : `every ${what} hits`} ${plan.repMax}${s || ' reps'}, ${ex.assist ? 'take some help off' : 'the weight goes up'}.`;
    }
    case 'line':
      return lineWhyIn(M, ex, plan, y.y, w);
  }
}

/** The rule behind a reason said openly, for the target's i, or nothing where the reason says it all. */
function ruleOfIn(M: Model, ex: ExerciseLike, plan: Plan, a: Ask): string {
  const y = a.why,
    [what, up] = ex.timed ? ['hold', `${repStep(ex)}s`] : ['set', 'a rep'];
  if (y.k === 'line') return lineRuleIn(M, ex, plan, y.y);
  return y.k === 'beat'
    ? y.more
      ? `Every ${what} goes up by ${up} each workout, for as long as you hit it. Miss it, and you do the same again.`
      : `Get the same ${ex.timed ? 'times' : 'reps'} ${STUCK_RUN} workouts in a row, and next time every ${what} asks for ${ex.timed ? up : 'one more rep'}${ex.timed ? ' more' : ''}.`
    : y.k === 'up'
      ? `Hit the top of your range on every ${what} ${STUCK_RUN} workouts in a row and you move to the next weight, even if it's a big jump.${y.big ? ` ${BETWEEN}` : ''}`
      : '';
}

/** What a set past the top of the plan counts as, toward a target of last time's reps. */
const pastTop = (ex: ExerciseLike, plan: Plan): string =>
  ex.timed
    ? `Time past ${plan.repMax}s in a hold doesn't count toward it`
    : `Reps past ${plan.repMax} in a set don't count toward it`;

/** The asks that take a lift's weight down. */
const DOWN: ReadonlySet<Ask['why']['k']> = new Set(['heavy', 'stuck', 'back off']);

/** What a lifter can do where the next load is a big jump. */
const BETWEEN = 'If your gym has a weight in between, type it.';

/** Why a lift with no load to go up to stays at the one it has; nothing where that is the lifter's own body. */
const STAYS: Record<End, string> = {
  heaviest: "That's the heaviest you have",
  fixed: 'This weight is fixed',
  unhelped: 'No help left to take off',
  bodyweight: '',
  core: ''
};

/** What such a lift is asked once every set is at the top of the range: the top, or more. */
function endWords(end: End | null, plan: Plan, ex: ExerciseLike): string {
  const hold = !!ex.timed,
    top = `${plan.repMax}${hold ? 's' : ' reps'} or more`,
    stays = STAYS[end ?? 'heaviest'];
  const next =
    end === 'unhelped'
      ? ' Next step: do it without the machine.'
      : end === 'bodyweight'
        ? ` Too easy? Add a little weight with ${hold ? 'a plate' : 'a belt'} or a vest and type it in.`
        : '';
  return `${stays ? `${stays}, so go` : 'Go'} for ${top}.${next}`;
}

/* What makes a lift harder once every set is at the top of the range, by why its load doesn't go up. A pull-up at 12 reps
   takes a little load next, not one arm; one with no help left on the machine, the lift itself. */
const SLOW = `lower for ${SLOW_LOWER_S[0]} to ${SLOW_LOWER_S[1]} seconds with a pause at the stretch`,
  CAN_LOAD = 'To make it harder: add a plate or a vest and type the weight in, or do a harder version.',
  NO_MORE = `To make it harder: ${SLOW}, go one side at a time, or add a drop set.`;
/** How to make each rep harder where the load doesn't go up by itself (above). */
const HARDER: Record<End, string> = {
  heaviest: NO_MORE,
  fixed: NO_MORE,
  unhelped: 'To make it harder: do the lift without the machine.',
  bodyweight: `To make it harder: add a little weight with a belt or a vest and type it in, or ${SLOW}.`,
  core: CAN_LOAD
};

/** Words as a sentence of their own: a load of none ("BW") or a number stands as it is. */
const sentence = (t: string): string => t.charAt(0).toUpperCase() + t.slice(1);

/** The note that a lift is getting easier at a load (RIR climbing at the same reps); with room to add load only where the
    lift's target does (`due`, engine.ts raisesLoad). */
export function easierTextIn(M: Model, ex: ExerciseLike, e: Drift, due = false): string {
  M = liftModelIn(M, ex);
  // In the lifter's effort scale.
  const sc = effScaleOf(M.s.settings);
  return `${sentence(saidLoadIn(M, ex, e.w, e.u))} is getting easier: same reps, and ${sc === 'rpe' ? 'RPE' : 'RIR'} went from ${effAt(sc, e.from)} to ${effAt(sc, e.to)}.${due ? ' Room to add weight.' : ''}`;
}

/** What Hold the Weight does, under it. */
export const HOLD_TELLS = "Stays at last time's weight on every day you do it.";
/** What stands there instead while Push Me to Progress is off. */
export const ALL_HELD = "**Push Me to Progress** is off in **Settings**, so every lift stays at last time's weight.";

/** An ask of a lift with its words. */
export function wordedIn(M: Model, ex: ExerciseLike, plan: Plan, a: Ask): Suggestion {
  M = liftModelIn(M, ex);
  const y = a.why;
  const at = a.w == null ? '' : `${loadLabelIn(M, ex, a.w)}${ex.bw ? '' : ' ' + UIn(M)}${loadNote(ex)}`;
  const target = y.k === 'line' ? lineTarget(plan, ex, y.y, at) : targetIn(M, plan, ex, a, at);
  const need = needIn(plan, ex, a);
  const head = a.inj
    ? `${injLabel(a.inj)}: go easy`
    : a.away
      ? 'Start light'
      : y.k === 'first' || y.k === 'kin'
        ? 'First time'
        : '';
  const why = whyIn(M, ex, plan, a, target),
    said = (...x: (string | false)[]): string => x.filter(Boolean).join(' ');
  // What the lifter wouldn't expect from the workouts before is said openly; the rest waits behind the target's i.
  const open = DOWN.has(y.k) || y.k === 'line' || (y.k === 'beat' && !!y.more) || (y.k === 'up' && !!y.run),
    // Last time's reps, beside a target that is no more than them, are explained in sight too.
    reason = open ? why : y.k === 'beat' && y.over ? `${pastTop(ex, plan)}.` : '';
  // What was done earlier the same day is said in place of last time.
  const text = said(y.k !== 'same' && a.last, why, ...allOutWords(ex, plan), open && ruleOfIn(M, ex, plan, a));
  const harder = y.k !== 'more' || y.end == null || (ex.timed && y.end !== 'core') ? null : HARDER[y.end];
  return {
    ...a,
    text,
    target,
    ...(need ? { need } : {}),
    ...(head ? { head } : {}),
    ...(reason ? { reason } : {}),
    easier: harder ?? (a.drift ? easierTextIn(M, ex, a.drift) : null),
    // The line is short enough to say on every exercise; a later one says it again (hintOnce).
    ...(y.k === 'first' && !ex.timed ? { again: text } : {})
  };
}

/** What a lift with nothing to beat today says in its target's place: what it was before a lighter day or a way back, or whose guess its load is; and, on one near an injury, the area and what to do. */
function restIn(M: Model, ex: ExerciseLike, a: Suggestion): { need: string; hurt?: true } {
  const y = a.why;
  if (a.inj) return { need: `${injLabel(a.inj)}: ${a.last ? "last time's weight" : 'start light'}`, hurt: true };
  if (a.away) return { need: `${awayWords(a.away)} off` };
  if (y.k === 'first' && y.on) return { need: `on ${y.on}` };
  if (y.k === 'kin') return { need: `based on ${EXIn(M, a.kin ?? '').name}` };
  if (y.k === 'same') return { need: 'same as earlier' };
  const eased = y.k === 'light' || y.k === 'back' || (y.k === 'line' && y.y.k === 'easy line');
  if (!eased || a.top == null || a.w == null) return { need: '' };
  return {
    need:
      Math.abs(a.top - a.w) <= rackTolIn(M)
        ? 'same weight, fewer sets'
        : `${ex.assist ? 'was' : 'down from'} ${loadLabelIn(M, ex, a.top)}`
  };
}

/** A lift's loads as its line in a list says them: each once, with their unit and what they cover, "205, 175 lb", "40 lb each", "BW+25"; empty with none. */
function loadsSaidIn(M: Model, ex: ExerciseLike, ws: readonly (number | null)[]): string {
  const said = [...new Set(ws.flatMap(w => (w == null ? [] : [loadLabelIn(M, ex, w)])))],
    mode = loadMode(ex);
  return said.length
    ? `${said.join(', ')}${ex.bw ? '' : ` ${UIn(liftModelIn(M, ex))}`}${mode === 'each' ? ' each' : mode === 'side' ? ' a side' : ''}`
    : '';
}
/** What a lift's sets are to give, in the fewest words: "18+ total reps", "6+, then 28+ total reps". A set on its own is its number; sets asked together say what of. */
export function needsSaid(needs: readonly Need[]): string {
  if (needs.length === 1) return needs[0].filter(Boolean).join(' ');
  return needs.reduce((said, [n, of]) => {
    const more = of !== '' && of !== 'reps';
    return `${said}${said ? (more ? ', then ' : ', ') : ''}${n}${more ? ` ${of}` : ''}`;
  }, '');
}
/** What a number of all a line's sets together is of: never read as reps a set. */
export const totalOf = (ex: Pick<ExerciseLike, 'timed'>): string => (ex.timed ? 'total' : 'total reps');
/** What a line of sets is asked, in full: "205 lb for 6+ reps", "175 lb for 28+ reps in 3 sets", "40 lb each, +1 a set"; as its lines beside a name say it where there is nothing to beat (briefIn). */
export function askSaidIn(M: Model, ex: ExerciseLike, line: Pick<LineAsk, 'sg' | 'plan'>): Brief {
  const short = briefIn(M, ex, [line]),
    { need } = line.sg;
  if (short.hurt || !need || line.sg.tgt?.more) return short;
  const [n, of] = need,
    sets = ex.timed ? 'holds' : 'sets',
    reps = ex.timed ? '' : ' reps',
    said =
      of === totalOf(ex)
        ? `${n}${reps} in ${+line.plan.sets} ${sets}`
        : of === '' || of === 'reps'
          ? `${n}${reps}`
          : of.startsWith('a ') || of.startsWith('in ')
            ? `${n}${reps} ${of}`
            : null;
  return said ? { load: `${ex.bw && line.sg.w === 0 ? 'Bodyweight' : short.load} for ${said}`, need: '' } : short;
}
/** What a lift says in its load's place while its plan's percents have no training max to be of: the workout finds one. */
export const NO_MAX = 'No max yet';
/** What a lift is asked, short enough to sit beside its name: its loads ("260 lb", "205, 175 lb", "BW+25"), and under them what its sets are to give ("18+ total reps", "6+, then 28+ total reps"). Today's list, a day's lifts and the workout's strip all say it so. */
export function briefIn(M: Model, ex: ExerciseLike, lines: readonly Pick<LineAsk, 'sg'>[]): Brief {
  const asks = lines.map(x => x.sg),
    lead = asks.find(a => a.need) ?? asks[0];
  const load = loadsSaidIn(
      M,
      ex,
      asks.map(a => a.w)
    ),
    needs = asks.flatMap(a => (a.need ? [a.need] : []));
  return {
    load:
      load || (lead.away ? 'Start light' : lead.why.k === 'line' && lead.why.y.k === 'find' ? NO_MAX : 'First time'),
    ...(lead.inj || !needs.length ? restIn(M, ex, lead) : { need: needsSaid(needs) })
  };
}
