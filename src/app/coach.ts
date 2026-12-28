/* What the analytics tell the lifter: the lifts moving up, when a lighter week is worth offering, the coach's one line, a
   muscle's strength in words, the size check's sites, and the check-in's questions. */

import type { MuscleKey, PlanItem, Session } from './types';
import type { ExPoint, ExStat, Model, Score, TrendWord } from './model';
import {
  EXIn,
  activeRoutineIn,
  exInjuryIn,
  exNameIn,
  injuredSetIn,
  breakOnIn,
  deloadTodayIn,
  isRestWeekIn,
  spansIn,
  weekStartIn,
  pushesIn,
  everySet,
  sortedSessionsIn
} from './model';
import { IDXIn } from './logindex';
import { LINE, REAL_PCT, behind } from './trend';
import type { MuscleStatus } from './weeks';
import {
  ON_PLAN_TIP,
  actualAvg4In,
  avgWaitIn,
  fullWeeksIn,
  muscleStatusIn,
  planAtPaceIn,
  planReachesIn,
  recentLighterIn,
  AVG_WEEKS
} from './weeks';
import { LIGHTER_SET_SHARE, LIGHT_SHARE, DELOAD_GAP_DAYS, HARD_RIR, SESSION_CAP, lighter } from './formulas';
import { MK, ML, USUAL_RANGE, isCompound, noE1 } from './library';
import { andList, r1, pctOf, shareWords, upFirst, WEEK_DAYS, daysBetween } from './util';
import { effLeast, effScaleOf, fmtDateFrom, LIGHT_RIR, hardSets } from './format';
import { EFFORT_TOP } from './records';
import { FAR_ABOVE, targetNowIn } from './targets';
import { dayParts, dayWorkout, itemsCreditIn } from './routines';
import { planForIn } from './plans';
import { priorityIn } from './profile';
import { raisesLoad } from './engine';
import { leadAskIn } from './lineasks';

/** The coach's one line: its colour, the advice, the reason behind an i, the action it offers, and whether it says why no weekly average shows yet (`wait`, which Stats' summary shows once, as its Volume line). */
interface CoachLine {
  tone: string;
  text: string;
  why?: string;
  wait?: boolean;
  act: { label: string; deload?: boolean; sec?: string; m?: string; ex?: string } | null;
}

/* Size check: tape change per site against the hard sets a week its muscles
   got over the same stretch. Needs two measurements of a site at least 21
   days apart; the baseline is the earliest one within 12 weeks of the latest.
   Waist and bodyweight over the same stretch are shown alongside, because a
   limb that grew while the waist grew too is partly fat. */
export const SIZE_MAP: readonly (readonly [string, readonly string[]])[] = [
  ['arm', ['biceps', 'triceps']],
  ['forearm', ['forearms']],
  ['chest', ['chest']],
  ['thigh', ['quads', 'hamstrings', 'adductors']],
  ['calf', ['calves']],
  ['neck', ['neck']]
];

/** A lift moving up: the weeks its trend covers, its line, and its latest heaviest set (kg, with the unit it was entered in). */
interface Mover {
  id: string;
  wk: number;
  line: readonly number[];
  top: Pick<ExPoint, 'w' | 'r' | 'u'> | null;
}
/* Today's Lifts Moving and Stats' Moving Up (V 2026-11-03: "if they're accurate and not distracting"): the lifts whose
   word is up, the fastest first, each with the line its word was read from (trend.ts), so the line rises where the word
   does. The number beside it is a set the lifter did, never an estimate: the latest session's heaviest working set. */
/** The lifts moving up, each with its line and its latest heaviest set. */
export function liftsMovingIn(M: Model): Mover[] {
  return liftsAtIn(M, 'up')
    .sort((a, b) => (b.st.trend.week ?? 0) - (a.st.trend.week ?? 0))
    .map(({ id, st }) => {
      let top: Mover['top'] = null;
      for (const p of everySet(st.last))
        if (!top || p.w > top.w || (p.w === top.w && p.r > top.r)) top = { w: p.w, r: p.r, u: p.u };
      return { id, wk: st.trend.weeks, line: st.trend.line, top };
    });
}
/** The lifts whose word is `word`, with what the index keeps of each. */
function liftsAtIn(M: Model, word: TrendWord): { id: string; st: ExStat }[] {
  return Object.entries(IDXIn(M).exStats).flatMap(([id, st]) => (st && st.trend.word === word ? [{ id, st }] : []));
}

/* A lighter week is offered, never due (the calculation review, 2026-12-26; docs/EVIDENCE.md, "Looking back"). Lifts
   that hold still are no reason: the one trial of a week off found no more growth and slightly less strength (Coleman
   2024). Two things are: several main lifts going down at once, and a long run of full weeks with little to show for it,
   the habit of competitive lifters (about every 5.6 weeks, Rogerson 2024). Never within DELOAD_GAP_DAYS of a lighter
   week, a rest or a week off, nor while one is on or planned, nor with Push Me to Progress off, whose weeks build
   nothing to take a break from. The numbers are conventions. */
/** Main lifts down at once that a lighter week is offered for, and the straight full weeks. */
export const LIGHTER_ASK = { lifts: 3, weeks: 6 } as const;
/** A lighter week worth offering, and why: the main lifts down and the weeks they cover, or the run of full weeks. */
type LighterOffer = { k: 'lifts'; ids: string[]; weeks: number } | { k: 'weeks'; n: number };
/** The lighter week to offer today (above), or null. */
export function lighterOfferIn(M: Model): LighterOffer | null {
  const t = M.today();
  if (!pushesIn(M) || spansIn(M).some(sp => sp.to >= t) || recentLighterIn(M, DELOAD_GAP_DAYS)) return null;
  // The main lifts: compound lifts a score compares. A plank or curls stuck at one dumbbell say little about recovery.
  const main = Object.entries(IDXIn(M).exStats).flatMap(([id, st]) => {
    const e = EXIn(M, id);
    return st && st.trend.word && isCompound(e) && !noE1(e) ? [{ id, t: st.trend }] : [];
  });
  const down = main.filter(x => x.t.word === 'down').sort((a, b) => (a.t.week ?? 0) - (b.t.week ?? 0)),
    up = main.filter(x => x.t.word === 'up').length;
  // A lifter losing weight on purpose is expected to lose a little strength.
  if (down.length >= LIGHTER_ASK.lifts && down.length > up && !((M.s.settings.bwGoalPct ?? 0) < 0))
    return { k: 'lifts', ids: down.map(x => x.id), weeks: Math.max(...down.map(x => x.t.weeks)) };
  const n = fullWeeksIn(M);
  return n >= LIGHTER_ASK.weeks && up * 2 < main.length ? { k: 'weeks', n } : null;
}
/* A lighter week done and never said (V, 2026-12-22): two workouts in a row within a week, most lifts of each read as done
   lighter, or a note that calls the workout one. The recap asks once, and Yes sets it, so its days count as what they
   were. Never where a break or a lighter day is already on the workout. */
const LIGHT_SAID = /\bdeload|\blighter week/i;
/** The days workout `sid` may have been a lighter week's (above), or null. */
export function lighterDoneIn(M: Model, sid: string): { from: string; to: string } | null {
  const xs = sortedSessionsIn(M).filter(x => !x.demo),
    i = xs.findIndex(x => x.id === sid);
  const open = (x: Session): boolean => !x.deload && !x.light && !breakOnIn(M, x.date);
  if (i < 0 || !open(xs[i])) return null;
  const mostly = (x: Session): boolean => {
    const ids = [...new Set(x.ex.map(b => b.exId))];
    return ids.filter(id => lighter(IDXIn(M).byEx[id]?.find(e => e.sid === x.id))).length * 2 > ids.length;
  };
  const x = xs[i],
    before = i ? xs[i - 1] : null;
  if (before && open(before) && daysBetween(before.date, x.date) <= WEEK_DAYS && mostly(x) && mostly(before))
    return { from: before.date, to: x.date };
  return LIGHT_SAID.test([x.notes, ...x.ex.map(b => b.note)].join('\n')) ? { from: x.date, to: x.date } : null;
}
/** What "no gain" means, behind the word. */
export const NO_GAIN_WHY = `A line through those weeks rules out a gain of ${REAL_PCT}% in ${LINE.days / WEEK_DAYS}, the least that isn't one day to the next. Steady is normal the longer you train.`;
/** The muscles the on-plan line names before "and N more". */
const ON_PLAN_SHOWN = 4;
/** Weeks of the last AVG_WEEKS with no training at which the Coach says so first, before any set count (a convention). */
export const MISSED_WEEKS_SAID = 2;

/** Whether more lifts are going up than down. Tiredness shows in every lift, so then one going down has a cause of its own. */
const mostlyUpIn = (M: Model): boolean => liftsAtIn(M, 'up').length > liftsAtIn(M, 'down').length;

/* What comes after "no gain" or "down", one reading for the coach and the lift's card on Stats. A lift down while no more
   go up than down: sleep and recovery, which would slow them all. Else what the lift's next workout asks where that is
   more load, else Back Off where that workout offers it, else its own target, which stands beside it. Never another rep
   range or another lift: nothing shows that either brings the gain (docs/EVIDENCE.md, "Looking back"). */
/** What to do next for a lift with no gain or going down, on the plan of the day it was last done on; empty where its target says it all. */
export function behindNextIn(M: Model, id: string): string {
  if (IDXIn(M).exStats[id]?.trend.word === 'down' && !mostlyUpIn(M))
    return 'Check sleep and recovery before adding sets.';
  const x = IDXIn(M).exStats[id]?.last,
    rr = x?.rr,
    R = activeRoutineIn(M);
  const sess = x && M.s.sessions.find(q => q.id === x.sid);
  const day =
    R.days.find(d => !!sess && d.id === sess.dayId && d.items.some(it => it.exId === id)) ||
    (rr
      ? R.days.find(d => d.items.some(it => it.exId === id && +it.repMin === rr[0] && +it.repMax === rr[1]))
      : undefined);
  const plan = planForIn(M, id, R, day ? day.id : null),
    deload = deloadTodayIn(M);
  if (raisesLoad(leadAskIn(M, id, plan, { deload }))) return 'Its next target has more weight.';
  return leadAskIn(M, id, plan, { deload, backOff: true }).why.k === 'back off'
    ? 'Back Off, in its next workout, takes about 10% off to build back up.'
    : '';
}

/** Before any advice: no sessions yet, a rest or a deload, each said with nothing to do; null otherwise. */
function quietWeekIn(M: Model): CoachLine | null {
  if (!M.s.sessions.length)
    return { tone: 'blue', text: 'Log your first session. Advice starts after a few sessions.', act: null };
  const sp = breakOnIn(M, M.today());
  const through = sp ? fmtDateFrom(sp.to, M.today()) : '';
  if (sp && sp.k === 'rest')
    return {
      tone: 'blue',
      text: isRestWeekIn(M, weekStartIn(M, M.today()))
        ? 'Rest week. Nothing to hit this week.'
        : `Resting through ${through}.`,
      why: "It doesn't count as missed. Averages, streak, and adherence skip it, and targets pick up where they left off.",
      act: null
    };
  if (sp && sp.k === 'deload')
    return {
      tone: 'blue',
      text: sp.to === M.today() ? 'Deload today.' : `Deload through ${through}.`,
      why: `${upFirst(shareWords(LIGHTER_SET_SHARE))} the sets, about ${pctOf(LIGHT_SHARE)}% of the weight, ${effLeast(effScaleOf(M.s.settings), LIGHT_RIR)}. Your targets pick up where they were.`,
      act: null
    };
  return null;
}

/** A muscle short of its target as the coach ranks it: its average, its target there, and whether it is a priority or behind (trend.ts). */
type Under = Pick<MuscleStatus, 'lo' | 'hi' | 'by'> & { m: MuscleKey; got: number; pri: number; lag: number };

/* The lift named for a muscle: one the lifter actually does, one in the routine that has been logged first, then any
   logged lift for the muscle, then the routine's. Never one the lifter deleted or one that loads a flagged injury, a
   joint or a helper muscle as well as the muscle itself (not back squats with the knee flagged). A muscle whose every
   lift the lifter has loads an injury is not pushed at all (`blocked`). */
/** The lift the coach names for a muscle, or none, whether the routine has it, and whether every lift the lifter has for the muscle loads an injury; `days`: the routine's workouts to name one from, all of them unless given. */
function liftForIn(
  M: Model,
  m: string,
  days: readonly { items: readonly PlanItem[] }[] = activeRoutineIn(M).days
): { id: string | null; planned: boolean; blocked: boolean } {
  const { byEx } = IDXIn(M);
  const here = (id: string): boolean => M.s.exercises.some(e => e.id === id && !e.archived);
  const hurts = (id: string): boolean => !!exInjuryIn(M, EXIn(M, id));
  const usable = (id: string): boolean => here(id) && !hurts(id);
  const done = (id: string): boolean => (byEx[id] || []).length > 0;
  const forM = (id: string): boolean => EXIn(M, id).primary === m;
  const inR = [...new Set(days.flatMap(d => d.items.map(it => it.exId)).filter(forM))];
  const last = (id: string): string => (byEx[id] || []).reduce((d, x) => (x.date > d ? x.date : d), '');
  const logged = Object.keys(byEx)
    .filter(id => forM(id) && here(id))
    .sort((x, y) => last(y).localeCompare(last(x)));
  const id = inR.filter(usable).find(done) || logged.filter(usable)[0] || inR.filter(usable)[0] || null;
  return { id, planned: !!id && inR.includes(id), blocked: !id && [...inR, ...logged].some(hurts) };
}

/* The lifter's priority muscles first, then those behind, then the largest shortfall in sets. Sorting by the
   fraction of target put a small muscle at 0 of 2 sets ahead of a major one at 5 of 10, which is backwards for a
   hypertrophy-first plan; the fraction still breaks ties. */
/** The muscles short of their target in an average's weeks, in the coach's order; an injured one, or one whose every lift loads an injury, left out. */
export function shortMusclesIn(M: Model, avg: NonNullable<ReturnType<typeof actualAvg4In>>): Under[] {
  const st = muscleStatusIn(M, avg);
  const inj = injuredSetIn(M);
  const pri = priorityIn(M);
  const lag = new Set(IDXIn(M).scores.flatMap(x => (behind(x) ? [x.m] : [])));
  return MK.filter(m => !inj.has(m) && st[m].st === 'under' && !liftForIn(M, m).blocked)
    .map(m => ({
      m,
      got: avg[m] || 0,
      lo: st[m].lo,
      hi: st[m].hi,
      by: st[m].by,
      pri: pri.includes(m) ? 1 : 0,
      lag: lag.has(m) ? 1 : 0
    }))
    .sort((a, b) => b.pri - a.pri || b.lag - a.lag || b.lo - b.got - (a.lo - a.got) || a.got / a.lo - b.got / b.lo);
}

/* What to do about a muscle short of its target: one answer, printed by the coach and Stats alike. The workouts first,
   where they fall short of the plan's by more than WORKOUTS_OFF a week: the sets come with them. Then the plan's own
   sets, where the plan reaches the target. Only then sets to add, which can only be for a number the lifter set or a
   raised muscle, since a target of the plan's is never more than the plan: SETS_ADDED a week at most, in a workout with
   room for them under SESSION_CAP. Both numbers are conventions. */
const WORKOUTS_OFF = 0.5;
/** The most sets a week the coach asks to add at a time. */
export const SETS_ADDED = 2;
/** What to do about a muscle short of its target, and the sentence that says it. */
interface SetsAdvice {
  k: 'workouts' | 'planned' | 'add';
  said: string;
}
/** The advice for one muscle an average leaves short of its target (above). */
export function setsAdviceIn(
  M: Model,
  avg: NonNullable<ReturnType<typeof actualAvg4In>>,
  u: Pick<Under, 'm' | 'got'>
): SetsAdvice {
  const need = avg._need;
  if (need != null && avg._sess < need - WORKOUTS_OFF)
    return {
      k: 'workouts',
      said: `Get the planned workouts in first: ${r1(avg._sess)} of ${r1(need)} a week lately.`
    };
  const goal = targetNowIn(M, u.m)?.lo ?? 0;
  if (planReachesIn(M, u.m, goal, avg._sess)) return { k: 'planned', said: 'Do every planned set.' };
  const plan = planAtPaceIn(M, u.m, avg._sess);
  const n = Math.min(SETS_ADDED, Math.max(1, Math.ceil(goal - (plan ?? u.got))));
  const sets = `${n} set${n > 1 ? 's' : ''} a week`;
  // With no plan followed there is no workout to be full.
  const days =
    plan == null ? [] : activeRoutineIn(M).days.flatMap(d => (d.rest ? [] : dayParts(d).map(p => dayWorkout(d, p))));
  const roomy = days.filter(d => (itemsCreditIn(M, d.items)[u.m] || 0) + 1 <= SESSION_CAP);
  const lift = liftForIn(M, u.m, roomy);
  const name = lift.id ? exNameIn(M, lift.id) : '';
  const how = !lift.id
    ? 'Add an exercise for it.'
    : lift.planned || plan == null
      ? `Add ${sets} to ${name}.`
      : days.some(d => d.items.some(it => it.exId === lift.id))
        ? `Add ${sets} on another day: its workouts are full.`
        : `Add ${name}, ${sets}.`;
  return { k: 'add', said: how };
}

/** The coach on a muscle short of its target (coachIn): what to do about the first of them, or null when none is. */
function shortfallLineIn(
  M: Model,
  avg: NonNullable<ReturnType<typeof actualAvg4In>>,
  under: readonly Under[]
): CoachLine | null {
  const u = under[0];
  if (!u) return null;
  const a = setsAdviceIn(M, avg, u);
  const made = r1(avg._sess),
    need = r1(avg._need ?? 0);
  if (a.k === 'workouts')
    return {
      tone: 'yellow',
      text: `You made ${made} of ${need} planned workouts a week. Getting them in matters more than adding sets.`,
      why: `The plan's sets count on every planned workout. Lately you've made ${made} of ${need} a week. A routine with fewer days may fit better.`,
      act: null
    };
  const got = `${ML[u.m]}: ${hardSets(u.got)} a week`;
  const more = under.length > 1 ? ` ${under.length - 1} more below target.` : '';
  // Hard and not, in the lifter's effort scale, as the engine's sentences say effort (format.ts, effScaleOf).
  const rpe = effScaleOf(M.s.settings) === 'rpe';
  const hard = rpe ? `RPE ${EFFORT_TOP - HARD_RIR} or harder` : `${HARD_RIR} or fewer reps in reserve`;
  const off = M.s.settings.rirMode === 'off';
  const why =
    a.k === 'planned'
      ? `Average over your recent full weeks. The plan has enough sets, so the gap is sets ${off ? 'skipped' : `skipped or ended too easy. A set counts at ${hard}; a new lift's first sessions often end easier while its load is found`}.`
      : 'Average over your recent full weeks. Biggest gap first, priority muscles before the rest.';
  return {
    tone: 'yellow',
    text: `${got}, ${u.by === 'plan' ? `and your plan has ${r1(u.lo)}` : `target ${r1(u.lo)}-${u.hi}`}. ${a.said}${more}`,
    why,
    act: { label: `See ${ML[u.m]}`, sec: 'volume', m: u.m }
  };
}

/** The coach with no shortfall (coachIn): a muscle whose strength falls, a lift that falls, one with no gain, the wait for a first average, every muscle on plan, or every muscle at target. */
function lastWordIn(
  M: Model,
  I: ReturnType<typeof IDXIn>,
  avg: ReturnType<typeof actualAvg4In>,
  mst: ReturnType<typeof muscleStatusIn> | null,
  inj: ReturnType<typeof injuredSetIn>
): CoachLine {
  // Missing RIR is not coached: it is optional by design, and a set without it counts as hard.
  const fell = I.scores.filter(x => x.word === 'down').sort((a, b) => b.down.length - a.down.length);
  if (fell.length && !mostlyUpIn(M)) {
    const { m, weeks } = fell[0];
    return {
      tone: 'yellow',
      text: `${ML[m]} strength is down over ${weeks} weeks. Check sleep and recovery before adding sets.`,
      act: { label: `See ${ML[m]}`, sec: 'rank', m }
    };
  }
  /* A lift going down where no muscle is said (another of its muscle's lifts up, or most lifts up) is said by the lift, the
     steepest first; then one with no gain, the longest first; each with what comes next. */
  const see = (id: string): CoachLine['act'] => ({ label: 'See the Lift', sec: 'exercise', ex: id });
  const down = liftsAtIn(M, 'down').sort((a, b) => (a.st.trend.week ?? 0) - (b.st.trend.week ?? 0));
  if (down.length) {
    const { id, st } = down[0];
    return {
      tone: 'yellow',
      text: `${exNameIn(M, id)} is down over ${st.trend.weeks} weeks. ${behindNextIn(M, id)}`.trim(),
      act: see(id)
    };
  }
  const flat = liftsAtIn(M, 'flat').sort((a, b) => b.st.trend.weeks - a.st.trend.weeks);
  if (flat.length) {
    const { id, st } = flat[0];
    return {
      tone: 'yellow',
      text: `${exNameIn(M, id)}: no gain over ${st.trend.weeks} weeks. ${behindNextIn(M, id)}`.trim(),
      why: NO_GAIN_WHY,
      act: see(id)
    };
  }
  // Someone back from a break (nothing since before the last 4 weeks) has
  // history but no recent weeks; "first full week" was wrong for them.
  /* The averages start the week after the log's first (avgFirstWeekIn),
     so until that week is over the advice waits for the second week; any
     other time a full week of training brings it, not called the first
     full week to a lifter months in. */
  if (!avg) {
    const w = avgWaitIn(M);
    const text = `${w.lead}Volume advice ${w.kind === 'back' ? 'comes back' : 'appears here'} after ${w.after}.`;
    return w.kind === 'second'
      ? { tone: 'blue', text, why: w.why, wait: true, act: null }
      : { tone: 'blue', text, wait: true, act: null };
  }
  // Past the most the lifter set, or far above the usual range: said, not praised as on target.
  const over = mst ? MK.filter(m => mst[m].st === 'over').sort((a, b) => mst[b].v - mst[a].v)[0] : undefined;
  if (over && mst) {
    const x = mst[over];
    const got = `${ML[over]}: ${hardSets(x.v)} a week`;
    return {
      tone: 'blue',
      text:
        x.by === 'own'
          ? `${got}, above your ${x.lo} to ${x.hi}.`
          : `${got}, far above the usual ${USUAL_RANGE[0]} to ${USUAL_RANGE[1]}. Past about ${FAR_ABOVE}, more sets add little.`,
      act: { label: `See ${ML[over]}`, sec: 'volume', m: over }
    };
  }
  /* Short only by which days of a cycle fell in the weeks averaged: on
     plan, so the line says that rather than at target. */
  const onPlan = mst ? MK.filter(m => !inj.has(m) && mst[m].st === 'plan') : [];
  if (onPlan.length)
    return {
      tone: 'green',
      text: 'On track: every muscle on plan.',
      why: `Short over these weeks, on plan: ${andList(
        onPlan.map(m => ML[m]),
        ON_PLAN_SHOWN
      )}. ${ON_PLAN_TIP}`,
      act: null
    };
  return { tone: 'green', text: 'On track: every muscle at target.', act: null };
}

/* The single most useful thing to change this week, in priority order. Each
   branch states the number it is based on, so the advice can be checked. */
export function coachIn(M: Model): CoachLine {
  const I = IDXIn(M);
  const quiet = quietWeekIn(M);
  if (quiet) return quiet;
  // With every lift held nothing asks for more, and neither does the coach.
  if (!pushesIn(M))
    return {
      tone: 'blue',
      text: 'Every weight stays where it is.',
      why: '**Push Me to Progress** is off in **Settings**, **Your Training**. Records and your streak still count.',
      act: null
    };
  const lighterWk = lighterOfferIn(M);
  if (lighterWk?.k === 'lifts')
    return {
      tone: 'yellow',
      text: `${andList(
        lighterWk.ids.map(id => exNameIn(M, id)),
        LIGHTER_ASK.lifts
      )} are down over ${lighterWk.weeks} weeks. Check sleep and food first. A lighter week is an option.`,
      why: `Several main lifts down at once often means you're tired, not weaker. A lighter week is ${shareWords(LIGHTER_SET_SHARE)} the sets at about ${pctOf(LIGHT_SHARE)}% of the weight. Isolation and core lifts aren't counted.`,
      act: { label: 'Plan a Deload', deload: true }
    };
  const inj = injuredSetIn(M);
  const avg = actualAvg4In(M);
  /* MISSED_WEEKS_SAID or more of the last AVG_WEEKS weeks with no training: the averages are
     per week trained, so they can look fine while most weeks are missed.
     Turning up comes before any set count. */
  if (avg && avg._missed >= MISSED_WEEKS_SAID) {
    const w = avg._weeks,
      n = Math.min(AVG_WEEKS, w + avg._missed);
    return {
      tone: 'yellow',
      text: `You trained in ${w} of the last ${n} weeks. Getting the weeks in matters more than adding sets.`,
      why: "Averages count only weeks you trained, so a short break doesn't read as below target everywhere.",
      act: null
    };
  }
  // Each muscle's status as every screen reads it (muscleStatusIn), so a muscle on plan is not below target here either.
  const mst = avg ? muscleStatusIn(M, avg) : null;
  if (avg && mst) {
    const under = shortMusclesIn(M, avg);
    const line = shortfallLineIn(M, avg, under);
    if (line) return line;
  }
  return lastWordIn(M, I, avg, mst, inj);
}

/** What each word says of a muscle's strength. */
const STRENGTH_SAID: Readonly<Record<Score['word'], string>> = {
  up: 'Strength rising',
  down: 'Strength falling',
  mixed: 'Strength mixed',
  flat: 'No gain in strength',
  unclear: 'No clear change in strength',
  early: "Too early to say how it's going"
};
/** A muscle's strength in words, with the weeks it covers, and its lifts named where they go both ways. */
export function musTrendIn(M: Model, sc: Score): string {
  const said = STRENGTH_SAID[sc.word];
  if (sc.word === 'early') return said;
  const names = (ids: readonly string[]): string => andList(ids.map(id => exNameIn(M, id)));
  return `${said} over ${sc.weeks} weeks${sc.word === 'mixed' ? `: ${names(sc.up)} up, ${names(sc.down)} down` : ''}`;
}

/* ---------- the check-in ---------- */
/** A check-in answer in a sentence: lower case, except OK. */
export const chkWord = (n: string): string => (n === 'OK' ? 'OK' : n.toLowerCase());

/** The check-in's three questions: the key it is kept under, its label, and its answers from worst to best. */
export const CHK_Q: readonly (readonly [string, string, readonly string[]])[] = [
  ['sleep', 'Sleep', ['Poor', 'OK', 'Good']],
  ['energy', 'Energy', ['Low', 'OK', 'High']],
  ['joints', 'Aches', ['Sore', 'A Little', 'None']]
];
