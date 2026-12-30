/* What the analytics tell the lifter: the lifts moving up, when a lighter week is worth offering, the coach's one line, a
   muscle's strength in words, the size check's sites, and the check-in's questions. */

import type { Day, MuscleKey, PlanItem, Session } from './types';
import type { Ask, ExPoint, ExStat, Model, Pr, Score, TrendWord } from './model';
import {
  EXIn,
  liftUIn,
  activeRoutineIn,
  exInjuryIn,
  exNameIn,
  injuredSetIn,
  breakOnIn,
  deloadTodayIn,
  isRestWeekIn,
  spansIn,
  weekStartIn,
  profIn,
  pushesIn,
  everySet,
  sortedSessionsIn
} from './model';
import { IDXIn, liftReadIn } from './logindex';
import { doneSaidIn } from './loads';
import { LINE, REAL_PCT, STANDS_OUT, bodyRate, together } from './trend';
import type { MuscleStatus } from './weeks';
import {
  ON_PLAN_TIP,
  actualAvg4In,
  avgWaitIn,
  fullWeeksIn,
  muscleStatusIn,
  planAtPaceIn,
  planReachesIn,
  slowerPaceIn,
  recentLighterIn,
  AVG_WEEKS
} from './weeks';
import {
  REACH_REPS,
  LIGHTER_SET_SHARE,
  LIGHT_SHARE,
  DELOAD_GAP_DAYS,
  HARD_RIR,
  SESSION_CAP,
  leadOf,
  lighter
} from './formulas';
import { MK, ML, PARTS, USUAL_RANGE, isCompound, noE1 } from './library';
import { EPS_SAME, addDays, andList, count, r1, pctOf, shareWords, upFirst, WEEK_DAYS, daysBetween } from './util';
import { effLeast, effScaleOf, fmtDateFrom, LIGHT_RIR, weeklySets } from './format';
import { EFFORT_TOP } from './records';
import { FAR_ABOVE, isShort, raiseToIn, targetNowIn } from './targets';
import { dayParts, dayWorkout, itemsCreditIn, planOn } from './routines';
import { prNextIn } from './bests';
import { nextWithIn } from './due';
import { planForIn } from './plans';
import { priorityIn } from './profile';
import { raisesLoad } from './engine';
import { askLinesIn, leadAskIn } from './lineasks';

/** The coach's one change: what to do, or that nothing is to be done (`head`), what that goes by (`said`), the reason behind an i, whether it says why no weekly average shows yet (`wait`), the way there, and the sets one tap adds to the plan. */
export interface CoachLine {
  head: string;
  said: string;
  why?: string;
  wait?: boolean;
  /** Which way what it names goes, drawn as a mark before it. */
  dir?: 'down' | 'flat';
  act: { label: string; deload?: boolean; sec?: string; m?: string; ex?: string } | null;
  add?: SetsToAdd | undefined;
  /** The muscle one tap puts first with its weekly target raised, and the sets that target then starts at. */
  raise?: { m: MuscleKey; to: number };
  /** Whether it offers a muscle of the lifter's choosing to raise. */
  pick?: true;
}
/** Sets one tap adds to the plan in use, for a muscle short of its target: of what lift, on which of its days, and whether that day already has it. */
export interface SetsToAdd {
  m: MuscleKey;
  exId: string;
  day: string;
  pm?: true | undefined;
  n: number;
  there: boolean;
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
/* A lift's first 12 weeks climb fastest of all, much of it the weight being found (Rewards starts a lift's gain after the same 12
   weeks): such a lift is named after those done longer, and no muscle is judged against the others by it. */
/** Whether a lift is in its first 12 weeks. */
export function newLiftIn(M: Model, id: string): boolean {
  return (liftReadIn(M, id)[0]?.date ?? '') > addDays(M.today(), -LINE.days);
}
/** The lifts moving up, those done longer first, then the fastest, each with its line and its latest heaviest set. */
export function liftsMovingIn(M: Model): Mover[] {
  return liftsAtIn(M, 'up')
    .sort(
      (a, b) =>
        Number(newLiftIn(M, a.id)) - Number(newLiftIn(M, b.id)) || (b.st.trend.week ?? 0) - (a.st.trend.week ?? 0)
    )
    .map(({ id, st }) => {
      let top: Mover['top'] = null;
      for (const p of everySet(st.last))
        if (!top || p.w > top.w || (p.w === top.w && p.r > top.r)) top = { w: p.w, r: p.r, u: p.u };
      return { id, wk: st.trend.weeks, line: st.trend.line, top };
    });
}
/** A lift a PR is near on (withinReachIn): its best set last time, the set that would be one next time, how many reps more that is, none where the weight is another, and the PR's kind. */
interface Reach {
  id: string;
  last: ExPoint;
  to: ExPoint;
  k: number;
  type: Pr['type'];
}
/* The lifts trained now whose next workout can set a PR, at the weight it asks of their heaviest sets: with a rep or two
   more than that weight was last done for, never past the plan's top, where the next weight is asked instead; at any
   other weight than last time's, with the reps asked. So what Stats says to work toward is what the workout will ask, and
   a set in it makes it: never a prediction. Only a lift with a target has one near, so an injury, a deload, a lighter day,
   the way back after a break and a lift held at its weight need no rule of their own. A last workout done lighter, a timed
   hold, a lift with no reps logged and one of fewer workouts than set a record to be near are left out. Fewest reps first,
   then by name. */
/** The workouts of a lift before a PR is said to be near: its first ones set the record, every set a PR (a convention). */
const REACH_FROM = 3;
/** The PR near on a lift at what line `a` of its plan asks, `top` its most reps, or null (above). */
export function prNearIn(
  M: Model,
  id: string,
  a: Pick<Ask, 'w' | 'tgt' | 'lastR' | 'lastW'>,
  top: number
): Reach | null {
  const st = IDXIn(M).exStats[id],
    xs = st?.current && st.fresh && !EXIn(M, id).timed ? liftReadIn(M, id) : [],
    x = xs[xs.length - 1];
  if (!x || xs.length < REACH_FROM || x.light || x.deload || !a.tgt || a.w == null || a.lastW == null) return null;
  const like = everySet(x).find(q => q.r > 0),
    was = Math.max(0, ...a.lastR);
  if (!like || !was) return null;
  /** A set as the last workout's, at another weight. */
  const at = (w: number, r: number): ExPoint => ({ ...like, w, load: like.load + w - like.w, r }),
    again = Math.abs(a.lastW - a.w) <= EPS_SAME,
    last = at(a.lastW, was);
  for (let k = again ? 1 : 0; k <= (again ? REACH_REPS : 0); k++) {
    // In the unit its row will be saved in: a lifter who changes units has made no PR yet by lifting the nearest weight there (prSameLoad).
    const to = { ...at(a.w, again ? was + k : (a.tgt.r ?? a.tgt.repMin ?? 0)), u: liftUIn(M, EXIn(M, id)) },
      type = to.r > 0 && to.r <= top ? prNextIn(M, id, to) : null;
    if (type) return { id, last, to, k, type };
  }
  return null;
}
/** The lifts a PR is near on (above), as Stats' Work Toward lists them. */
export function withinReachIn(M: Model): Reach[] {
  const opts = { deload: deloadTodayIn(M), before: M.today() };
  return Object.keys(IDXIn(M).exStats)
    .flatMap(id => {
      const next = nextWithIn(M, id),
        it = next?.day.items.find(q => q.exId === id),
        { now, lines } = askLinesIn(
          M,
          id,
          next && it ? planOn(next.day, it) : planForIn(M, id, activeRoutineIn(M)),
          opts
        ),
        { ln, plan, sg } = lines[leadOf(now.lines)];
      return prNearIn(M, id, sg, it && !ln?.out ? +plan.repMax : Infinity) ?? [];
    })
    .sort((a, b) => a.k - b.k || exNameIn(M, a.id).localeCompare(exNameIn(M, b.id)));
}
/** The lifts whose word is `word`, with what the index keeps of each. */
function liftsAtIn(M: Model, word: TrendWord): { id: string; st: ExStat }[] {
  return Object.entries(IDXIn(M).exStats).flatMap(([id, st]) => (st && st.trend.word === word ? [{ id, st }] : []));
}

/* A lighter week is offered, never due (the calculation review, 2026-12-26; docs/EVIDENCE.md, "Looking back"). Lifts
   that hold still are no reason: the one trial of a week off found no more growth and slightly less strength (Coleman
   2024). Two things are: several main lifts going down at once, of more than one muscle (allSlowIn), and a long run of
   full weeks with little to show for it, the habit of competitive lifters (about every 5.6 weeks, Rogerson 2024). Never
   within DELOAD_GAP_DAYS of a lighter week, a rest or a week off, nor while one is on or planned, nor with Push Me to
   Progress off, whose weeks build nothing to take a break from. The numbers are conventions. */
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
  const down = main
      .filter(x => x.t.word === 'down' && !mayBeWeightIn(M, x.id))
      .sort((a, b) => (a.t.week ?? 0) - (b.t.week ?? 0)),
    up = main.filter(x => x.t.word === 'up').length;
  // Losing weight takes some strength with it: food comes first there, and the muscle that falls says so.
  if (down.length >= LIGHTER_ASK.lifts && allSlowIn(M) && !losingIn(M))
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
const NO_GAIN_WHY = `These lifts gained under ${REAL_PCT}% in ${LINE.days / WEEK_DAYS} weeks. One good day can do that. Gains slow down the longer you train, so this can be normal.`;
/** The muscles the on-plan line names before "and N more". */
const ON_PLAN_SHOWN = 4;
/** Weeks of the last AVG_WEEKS with no training at which the Coach says so first, before any set count (a convention). */
export const MISSED_WEEKS_SAID = 2;

/* Fewer pull-ups can be less strength or more bodyweight, and only the scale tells which. Where the weigh-ins cover under
   half the weeks of a lift's line (never weighed, or once at the start), no cause is given: that is said instead. */
/** Whether a lift's fall may be bodyweight gained, or its rise bodyweight lost, which no weigh-in shows (above). */
function mayBeWeightIn(M: Model, id: string): boolean {
  const st = IDXIn(M).exStats[id],
    to = st?.last?.date;
  if (!to || !EXIn(M, id).bw) return false;
  const from = addDays(to, -WEEK_DAYS * st.trend.weeks),
    on = M.s.bodyweights.map(b => (b.date < from ? from : b.date > to ? to : b.date)).sort();
  return !on.length || daysBetween(on[0], on[on.length - 1]) * 2 < daysBetween(from, to);
}
/** What is said of such a fall. */
const MAY_BE_WEIGHT = 'Put on weight? That could be why. Weigh in once a week to find out.';

/** Whether what slows every muscle (sleep, recovery, food) comes first: no more muscles rise than fall, and more than one falls, or one while losing weight. One falling by itself has a cause of its own, however many of its lifts show it. */
const allSlowIn = (M: Model): boolean => {
  const { scores, exStats } = IDXIn(M),
    at = (w: Score['word']): Score[] => scores.filter(x => x.word === w && !x.indirect);
  const falls = new Set(
    Object.entries(exStats).flatMap(([id, st]) =>
      (st?.trend.week ?? 0) < 0 && !mayBeWeightIn(M, id) ? [EXIn(M, id).primary] : []
    )
  );
  return at('down').filter(x => falls.has(x.m)).length >= Math.max(at('up').length, losingIn(M) ? 1 : 2);
};

/* What comes after "no gain" or "down", one reading for the coach and the lift's card on Stats. A lift down while what
   slows every muscle may be at work (allSlowIn): sleep and recovery, food first while losing weight. Else what the lift's next workout asks where that is
   more load, else Back Off where that workout offers it, else its own target, which stands beside it. Never another rep
   range or another lift: nothing shows that either brings the gain (docs/EVIDENCE.md, "Looking back"). */
/** What to do next for a lift with no gain or going down, on the plan of the day it was last done on; empty where its target says it all. */
export function behindNextIn(M: Model, id: string): string {
  const down = IDXIn(M).exStats[id]?.trend.word === 'down';
  if (down && mayBeWeightIn(M, id)) return MAY_BE_WEIGHT;
  if (down && allSlowIn(M)) return `Check ${losingIn(M) ? 'food and sleep' : 'sleep and recovery'} before adding sets.`;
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
  if (raisesLoad(leadAskIn(M, id, plan, { deload }))) return 'Your next target is heavier.';
  return leadAskIn(M, id, plan, { deload, backOff: true }).why.k === 'back off'
    ? 'Back off about 10% next time and build back up.'
    : '';
}

/** Before any advice: no workouts yet, a rest or a lighter day, each said with nothing to do; null otherwise. */
function quietWeekIn(M: Model): CoachLine | null {
  if (!M.s.sessions.length)
    return { head: 'Log your first workout', said: "After a few, you'll see what to work on here.", act: null };
  const sp = breakOnIn(M, M.today());
  const through = sp ? fmtDateFrom(sp.to, M.today()) : '';
  if (sp && sp.k === 'rest')
    return {
      ...(isRestWeekIn(M, weekStartIn(M, M.today()))
        ? { head: 'Rest week', said: 'No targets this week.' }
        : { head: `Resting through ${through}`, said: 'No targets until then.' }),
      why: 'Nothing counts as missed. Your streak is safe, your averages skip it, and your targets pick up where they left off.',
      act: null
    };
  if (sp && sp.k === 'deload')
    return {
      head: sp.to === M.today() ? 'Deload today' : `Deload through ${through}`,
      said: 'Your targets pick up where they were.',
      why: `${upFirst(shareWords(LIGHTER_SET_SHARE))} the sets, about ${pctOf(LIGHT_SHARE)}% of the weight, ${effLeast(effScaleOf(M.s.settings), LIGHT_RIR)}.`,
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
/** The lift the coach names for a muscle, or none, whether the routine has it, and whether every lift the lifter has for the muscle loads an injury; `days`: the routine's workouts to name one from, all of them unless given; `fewest`: the one with the fewest sets there, for sets to add. */
function liftForIn(
  M: Model,
  m: string,
  days: readonly { items: readonly PlanItem[] }[] = activeRoutineIn(M).days,
  fewest = false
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
  // For sets to add, the logged lift of the routine with the fewest sets on a day, where its plan is one number of sets: a third set of flyes before a seventh of bench.
  const least = (x: string): number =>
    Math.min(Infinity, ...days.flatMap(d => d.items.filter(it => it.exId === x && !it.sp).map(it => +it.sets)));
  const did = inR.filter(usable).filter(done),
    first = fewest ? [...did].sort((a, b) => least(a) - least(b))[0] : did[0];
  const id = first || logged.filter(usable)[0] || inR.filter(usable)[0] || null;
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
  const lag = new Set(weakSpotsIn(M).map(x => x.m));
  /* With an injury, a muscle fed by a planned lift that loads it, as the main muscle or a helper, is short because of the injury: never
     something to catch up on (the triceps, while the presses are out). */
  const hurtFeeds = (m: MuscleKey): boolean =>
    activeRoutineIn(M).days.some(d =>
      d.items.some(it => {
        const ex = EXIn(M, it.exId);
        return (ex.primary === m || ex.secondary.includes(m)) && !!exInjuryIn(M, ex);
      })
    );
  return MK.filter(m => !inj.has(m) && st[m].st === 'under' && !liftForIn(M, m).blocked && !hurtFeeds(m))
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
/** What to do about a muscle short of its target: in a few words that name it, and the sets one tap adds, where it can. */
interface SetsAdvice {
  k: 'workouts' | 'planned' | 'effort' | 'soon' | 'add';
  head: string;
  add?: SetsToAdd | undefined;
  /** The sets a week the plan holds for it, in words: as Plan shows them, or, on a cycle trained less often than its average, at the pace it is trained. */
  plan?: string;
}
/* Where a lift new to the plan goes: the workout that already trains the muscle's part of the body, the one with the
   fewest sets for it first, so that a hamstring lift joins a leg day and never an arm day. */
/** The workout, of those with room, a lift for muscle `m` is best added to. */
function homeForIn(M: Model, m: MuscleKey, roomy: readonly Workout[]): Workout | undefined {
  const near = PARTS.find(r => r[1].includes(m))?.[1] ?? [];
  const at = roomy.map(w => {
    const c = itemsCreditIn(M, w.d.items);
    return { w, near: near.reduce((a, k) => a + (c[k] || 0), 0), own: c[m] || 0 };
  });
  return at.sort((a, b) => Number(b.near > 0) - Number(a.near > 0) || a.own - b.own || b.near - a.near)[0]?.w;
}
/** A workout of a routine's day: the day as it holds that workout alone, and whether it is the day's second. */
interface Workout {
  d: Day;
  p: 1 | 2;
}
/* The order: workouts being missed; then the plan's own sets, which come before more are offered, so that sets just
   added are done before the next are asked for; then, where the target is over the plan, SETS_ADDED sets at a time.
   Of the plan's sets not yet in the average: every one done and too few hard enough to count is effort, not sets (only
   where sets are rated); the plan having held fewer in those weeks, all done, is an average that has to catch up. */
/** The advice for one muscle an average leaves short of its target (above). */
export function setsAdviceIn(
  M: Model,
  avg: NonNullable<ReturnType<typeof actualAvg4In>>,
  u: Pick<Under, 'm' | 'got'>
): SetsAdvice {
  const need = avg._need;
  if (need != null && avg._sess < need - WORKOUTS_OFF)
    return { k: 'workouts', head: 'Get all your planned workouts in' };
  const goal = targetNowIn(M, u.m)?.lo ?? 0,
    muscle = ML[u.m].toLowerCase();
  const plan = planAtPaceIn(M, u.m, avg._sess),
    reaches = planReachesIn(M, u.m, goal, avg._sess),
    due = reaches ? goal : (plan ?? 0),
    pace = slowerPaceIn(M, avg._sess),
    holds = `${pace == null ? 'Your' : `At ${r1(pace)} workouts a week your`} plan has ${r1(plan ?? 0)}`;
  if (isShort(u.got, due) && !isShort(avg._done[u.m] || 0, due))
    return { k: 'effort', head: `Push your ${muscle} sets closer to failure` };
  if (isShort(u.got, due) && !isShort(u.got, Math.min(due, avg._held[u.m] || 0)))
    return { k: 'soon', head: `Keep going with ${muscle}`, plan: holds };
  if (reaches || isShort(u.got, due)) return { k: 'planned', head: `Finish all your ${muscle} sets`, plan: holds };
  const n = Math.min(SETS_ADDED, Math.max(1, Math.ceil(goal - (plan ?? u.got))));
  const sets = `${n} set${n > 1 ? 's' : ''} a week`;
  // With no plan followed there is no workout to be full.
  const all: Workout[] =
    plan == null
      ? []
      : activeRoutineIn(M).days.flatMap(d => (d.rest ? [] : dayParts(d).map(p => ({ d: dayWorkout(d, p), p }))));
  const has = (w: Workout, id: string): boolean => w.d.items.some(it => it.exId === id);
  const roomy = all.filter(w => (itemsCreditIn(M, w.d.items)[u.m] || 0) + 1 <= SESSION_CAP);
  const lift = liftForIn(
    M,
    u.m,
    roomy.map(w => w.d),
    true
  );
  const id = lift.id;
  if (!id) return { k: 'add', head: `Add an exercise for ${muscle}` };
  const name = exNameIn(M, id);
  // On a day that has the lift, its sets go up there, where its plan is one number of sets; else it joins a workout with room.
  const on = roomy
      .filter(w => has(w, id) && w.d.items.some(it => it.exId === id && !it.sp))
      .sort((a, b) => (itemsCreditIn(M, a.d.items)[u.m] || 0) - (itemsCreditIn(M, b.d.items)[u.m] || 0))[0],
    to = lift.planned ? on : homeForIn(M, u.m, roomy);
  const add: SetsToAdd | undefined = to && {
    m: u.m,
    exId: id,
    day: to.d.id,
    ...(to.p === 2 ? { pm: true as const } : {}),
    n,
    there: lift.planned
  };
  // With no day it can go on by one tap, the head says where the sets belong.
  const byHand =
    lift.planned || plan == null
      ? `Add ${sets} to ${name}`
      : all.some(w => has(w, id))
        ? `Add ${sets} on another day: its workouts are full`
        : `Add ${name}, ${sets}`;
  return { k: 'add', head: add ? `Add ${count(n, 'set')} for ${muscle}` : byHand, add };
}

/** The coach on a muscle short of its target: what to do about it and what that goes by, the same on Stats, Today and the muscle's page. */
function shortfallLineIn(M: Model, avg: NonNullable<ReturnType<typeof actualAvg4In>>, u: Under): CoachLine {
  const a = setsAdviceIn(M, avg, u);
  const made = r1(avg._sess),
    need = r1(avg._need ?? 0);
  const weak = weakSpotsIn(M).find(x => x.m === u.m),
    see = { label: `See ${ML[u.m]}`, sec: 'volume', m: u.m };
  if (a.k === 'workouts')
    return {
      // The muscle first, then the workouts its sets are in: what is missing is growth, never attendance (V, 2026-12-27).
      head: `Get ${ML[u.m].toLowerCase()} to ${r1(u.lo)} sets a week`,
      said: `${weak ? `${weakWord(weak)}. ` : ''}You're at ${weeklySets(u.got)} lately. Hit all your planned workouts first: you're averaging ${made} of ${need} a week.`,
      why: "You only get your plan's sets if you do every workout. If that's too many days, pick a routine with fewer.",
      act: see
    };
  // Hard and not, in the lifter's effort scale, as the engine's sentences say effort (format.ts, effScaleOf).
  const rpe = effScaleOf(M.s.settings) === 'rpe';
  const hard = rpe ? `RPE ${EFFORT_TOP - HARD_RIR} or harder` : `${HARD_RIR} or fewer reps in reserve`;
  const off = M.s.settings.rirMode === 'off';
  const weeks = 'Averaged over your recent full weeks';
  if (a.k === 'effort')
    return {
      head: a.head,
      said: `${weak ? `${weakWord(weak)}. ` : ''}${upFirst(weeklySets(avg._done[u.m] || 0))} lately, ${r1(u.got) > 0 ? `only ${r1(u.got)}` : 'none'} hard enough to count.`,
      why: `${weeks}. A set counts at ${hard}. Closer to failure builds more muscle.`,
      act: see
    };
  // Sets just added and being done: nothing to change, so no "no gain" beside "keep going".
  if (a.k === 'soon')
    return {
      head: a.head,
      said: `${upFirst(weeklySets(u.got))} lately. ${a.plan} now.`,
      why: `${weeks}, so sets you just added take a few weeks to show.`,
      act: see
    };
  // The result first, then the sets behind it.
  const fact = weak
    ? `${weakWord(weak)}. ${upFirst(weeklySets(u.got))} lately`
    : `${ML[u.m]}: ${weeklySets(u.got)} lately`;
  const why =
    a.k === 'planned'
      ? `${weeks}. The gap is sets ${off ? 'you skipped' : `you skipped or ended too easy. A set counts at ${hard}, and first workouts on a new lift often end easier while you find your weight`}.`
      : `${weeks}. Your priority muscles come first, then the biggest gap.`;
  return {
    head: a.head,
    said: `${fact}. ${a.plan ?? `Your target is ${r1(u.lo)} sets or more`}.`,
    why,
    act: see,
    add: a.add
  };
}

/** What the coach says of one muscle an average leaves short of its target, or null where it isn't short: a muscle's own page says it as the coach does. */
export function shortLineIn(M: Model, avg: NonNullable<ReturnType<typeof actualAvg4In>>, m: string): CoachLine | null {
  const u = shortMusclesIn(M, avg).find(x => x.m === m);
  return u ? shortfallLineIn(M, avg, u) : null;
}

/** The least loss of bodyweight, in percent a week, read as losing weight (a choice): about half a pound a week at 180 lb. */
const LOSING_PCT = 0.25;
/* While losing weight, holding a lift is the result to want, so "no gain" is then no weak spot and nothing to change
   (docs/EVIDENCE.md). By the scale alone (trend.ts bodyRate): a goal says what a lifter wants, not what happens, and to
   one who wants to gain, losing is no reason to be content. */
/** Whether the lifter is losing weight, by the scale. */
export function losingIn(M: Model): boolean {
  const r = bodyRate(
    [...M.s.bodyweights].sort((a, b) => (a.date < b.date ? -1 : 1)),
    M.today()
  );
  return !((M.s.settings.bwGoalPct ?? 0) > 0) && !!r && r.week <= -LOSING_PCT && r.week < -r.margin;
}
/* A PR is no proof: every set of a lift's first workouts is one. Nor is a muscle no lift of the plan trains directly:
   rows going up say nothing of the rear delts by themselves. */
/** The muscles getting stronger: the word of the lifts that train them directly is up. */
function strongerIn(M: Model): Set<string> {
  return new Set(IDXIn(M).scores.flatMap(x => (x.word === 'up' && !x.indirect ? [x.m] : [])));
}
/** What a weak spot's strength does: "No gain in 12 weeks". */
export const weakWord = (x: Score): string => `${x.word === 'down' ? 'Weaker over' : 'No gain in'} ${x.weeks} weeks`;
/* Where to focus is a comparison (V, 2026-12-27). A dozen muscles read at once always hold a few with no gain to see,
   more so the longer someone has trained, so "no gain" names a muscle only where its lifts, read as one line, are
   clearly behind the lifter's other lifts read as another; "falling", only where the whole of its line is clear under
   zero. Both by STANDS_OUT margins (trend.ts). A lift in its first 12 weeks, or one that loads an open injury, is in
   neither line. */
/** Whether a lift counts in its muscle's line: done over 12 weeks, and loading no open injury. */
const inLineIn = (M: Model, id: string): boolean => !newLiftIn(M, id) && !exInjuryIn(M, EXIn(M, id));
/** The muscles to focus on: those whose strength clearly falls, then those with no gain clearly behind the others, each the longest first; no gain is none while losing weight. */
export function weakSpotsIn(M: Model): Score[] {
  const { scores, exStats } = IDXIn(M),
    raised = profIn(M).focus || [];
  const ids = Object.keys(exStats).filter(id => inLineIn(M, id)),
    lines = (of: readonly string[], beside?: true): ReturnType<typeof together> =>
      together(
        of.flatMap(id => exStats[id]?.trend ?? []),
        beside
      );
  const stands = (x: Score): boolean => {
    const its = ids.filter(id => EXIn(M, id).primary === x.m),
      own = lines(its),
      // A lift that may have moved with a bodyweight nobody weighed is beside its like alone.
      like = its.some(id => mayBeWeightIn(M, id)),
      rest = lines(
        ids.filter(id => !its.includes(id) && (like || !mayBeWeightIn(M, id))),
        true
      );
    if (x.indirect || !own) return false;
    if (x.word === 'down') return own.week + STANDS_OUT * own.margin < 0;
    // With targets raised for some muscles the others are held on purpose: standing still there is the plan.
    if (raised.length && !raised.some(m => m === x.m)) return false;
    return !!rest && rest.week - own.week > STANDS_OUT * Math.hypot(own.margin, rest.margin);
  };
  const of = (word: Score['word']): Score[] =>
    scores.filter(x => x.word === word && stands(x)).sort((a, b) => b.weeks - a.weeks);
  return [...of('down'), ...(losingIn(M) ? [] : of('flat'))];
}
/* What to do for a muscle with no gain, clearly behind the others: more weekly sets first, the change with the best
   evidence (docs/EVIDENCE.md). The pipe is the one the app has for a muscle to focus on: one tap puts it first with its
   weekly target raised (raiseToIn), and the coach then finds the sets for that target, two at a time. Workouts being
   missed come before that. At the top of the usual range already, or with its target raised and met, more sets are not
   the thing to try, and its lift's own next step is said instead. */
/** The sets a lift's fall is said in, "310×5 to 285×5"; empty where none show it at a glance (fewer reps at more weight). */
function endsSaidIn(M: Model, id: string): string {
  const [a, z] = IDXIn(M).exStats[id]?.trend.ends ?? [];
  const ex = EXIn(M, id);
  // A hold at one load is its seconds alone: "60s to 36s".
  const said = (p: ExPoint): string => (ex.timed && a?.load === z?.load ? `${p.r}s` : doneSaidIn(M, ex, p));
  return a && z && z.load <= a.load ? `${said(a)} to ${said(z)}` : '';
}
/** Said of a falling lift whose own next target is all there is to do, where that target doesn't stand beside it. */
const KEEP_TO = 'Stick with its next target.';
/** The coach's line for a weak spot: one falling, or one behind the others. */
function weakLineIn(M: Model, avg: ReturnType<typeof actualAvg4In>, x: Score): CoachLine {
  if (x.word === 'down' && allSlowIn(M)) {
    const losing = losingIn(M),
      down = `${ML[x.m]} strength has dropped over ${x.weeks} weeks`;
    return {
      head: losing ? 'Check food and sleep first' : 'Check sleep and recovery first',
      said: losing
        ? `${down} while you lose weight. Losing weight more slowly tends to keep more strength.`
        : `${down}. Sort those out before adding sets.`,
      act: { label: `See ${ML[x.m]}`, sec: 'volume', m: x.m }
    };
  }
  const m = MK.find(k => k === x.m),
    st = avg && m ? muscleStatusIn(M, avg)[m] : undefined,
    behind = 'Behind your other muscles.',
    line = {
      head: `${ML[x.m]}: ${weakWord(x).toLowerCase()}`,
      dir: x.word === 'down' ? 'down' : 'flat',
      ...(x.word === 'flat' ? { why: NO_GAIN_WHY } : {}),
      act: { label: `See ${ML[x.m]}`, sec: 'volume', ...(m ? { m } : {}) }
    } satisfies Partial<CoachLine>;
  if (x.word === 'flat' && avg && m && st && st.v < USUAL_RANGE[1] && st.by !== 'raised') {
    const need = avg._need;
    if (need != null && avg._sess < need - WORKOUTS_OFF)
      return {
        ...line,
        said: `${behind} Hit all your planned workouts first: you're averaging ${r1(avg._sess)} of ${r1(need)} a week.`
      };
    const up = raiseToIn(M, m, st.v),
      more = `Behind your other muscles at ${weeklySets(st.v)}. ${up ? `Build up to ${r1(up.to)} sets a week, a couple at a time.` : 'Try adding a set or two.'}`;
    // What the raise costs is said before its tap, not only in the message after it.
    return up
      ? {
          ...line,
          said: `${more}${up.lowers ? ' Your other targets drop to make room.' : ''}`,
          raise: { m, to: up.to }
        }
      : { ...line, said: more };
  }
  // By its lift that has gained least, of those its line is read from.
  const [own] = Object.entries(IDXIn(M).exStats)
      .flatMap(([id, st]) =>
        st?.trend.week != null && EXIn(M, id).primary === x.m && inLineIn(M, id) ? [{ id, week: st.trend.week }] : []
      )
      .sort((a, b) => a.week - b.week),
    next = x.word === 'down' && mayBeWeightIn(M, own.id) ? MAY_BE_WEIGHT : behindNextIn(M, own.id) || KEEP_TO;
  const sets = x.word === 'down' ? endsSaidIn(M, own.id) : '';
  return {
    ...line,
    said: `${exNameIn(M, own.id)}${sets ? `: ${sets}.` : x.word === 'down' ? ' is down the most.' : ':'} ${next}`
  };
}
/** The coach's line for a muscle by its key where it is a weak spot, for its own page; null where it isn't. */
export function weakLineOfIn(M: Model, m: string): CoachLine | null {
  const x = weakSpotsIn(M).find(w => w.m === m);
  return x ? weakLineIn(M, actualAvg4In(M), x) : null;
}

/** The coach with no shortfall (coachIn): a muscle whose strength falls, a lift that falls, one with no gain, the wait for a first average, every muscle on plan, or every muscle at target. */
function lastWordIn(
  M: Model,
  avg: ReturnType<typeof actualAvg4In>,
  mst: ReturnType<typeof muscleStatusIn> | null,
  inj: ReturnType<typeof injuredSetIn>,
  short: readonly Under[]
): CoachLine {
  // Missing RIR is not coached: it is optional by design, and a set without it counts as hard.
  const weak = weakSpotsIn(M),
    losing = losingIn(M),
    fell = weak.find(x => x.word === 'down');
  if (fell) return weakLineIn(M, avg, fell);
  /* A lift going down where its muscle isn't said to fall is said by the lift, the steepest first, with what comes next:
     only where its line stands as clear under zero as a muscle's must, since twenty lifts read at once always hold one
     that seems to fall. One that loads an open injury is left alone. */
  const see = (id: string): CoachLine['act'] => ({ label: 'See the Lift', sec: 'exercise', ex: id });
  const down = liftsAtIn(M, 'down')
    .filter(
      ({ id, st }) => (st.trend.week ?? 0) + STANDS_OUT * (st.trend.margin ?? 0) < 0 && !exInjuryIn(M, EXIn(M, id))
    )
    .sort((a, b) => (a.st.trend.week ?? 0) - (b.st.trend.week ?? 0));
  if (down.length) {
    const { id, st } = down[0],
      sets = endsSaidIn(M, id);
    return {
      head: `${exNameIn(M, id)}: down over ${st.trend.weeks} weeks`,
      dir: 'down',
      said: `${sets ? `${sets}. ` : ''}${behindNextIn(M, id) || KEEP_TO}`,
      act: see(id)
    };
  }
  // A muscle with no gain, clearly behind the others, comes before any one lift.
  const lag = weak.find(x => x.word === 'flat');
  if (lag) return weakLineIn(M, avg, lag);
  // Someone back from a break (nothing since before the last 4 weeks) has
  // history but no recent weeks; "first full week" was wrong for them.
  /* The averages start the week after the log's first (avgFirstWeekIn),
     so until that week is over the advice waits for the second week; any
     other time a full week of training brings it, not called the first
     full week to a lifter months in. */
  if (!avg) {
    const w = avgWaitIn(M);
    return {
      head: `Set advice ${w.kind === 'back' ? 'comes back' : 'starts'} after ${w.after}`,
      said: 'Until then, just hit your targets.',
      ...(w.kind === 'full' ? {} : { why: w.why || w.lead.trim() }),
      wait: true,
      act: null
    };
  }
  // Past the most the lifter set, or far above the usual range: said, not praised as on target.
  const over = mst ? MK.filter(m => mst[m].st === 'over').sort((a, b) => mst[b].v - mst[a].v)[0] : undefined;
  if (over && mst) {
    const x = mst[over];
    return {
      head: x.by === 'own' ? `${ML[over]}: over the max you set` : `${ML[over]}: way over the usual range`,
      said:
        x.by === 'own'
          ? `${upFirst(weeklySets(x.v))} lately. Your target is ${x.lo} to ${x.hi} sets.`
          : `${upFirst(weeklySets(x.v))} lately, ${USUAL_RANGE[0]} to ${USUAL_RANGE[1]} is usual. Past about ${FAR_ABOVE}, extra sets do little.`,
      act: { label: `See ${ML[over]}`, sec: 'volume', m: over }
    };
  }
  // Short of sets, every one of them getting stronger (coachIn): said, with nothing to change.
  if (short.length)
    return {
      head: 'Getting stronger on fewer sets',
      said: `${andList(
        short.map(u => ML[u.m]),
        ON_PLAN_SHOWN
      )}.`,
      act: null
    };
  /* A lift with no gain to see is no change to make: most lifters who gain have one, and its own page says it. So what is
     said of the lifts is said last, after anything to change: that none falls while the lifter loses weight; or, with no
     muscle to name, an offer to bring one up of the lifter's choosing, which claims nothing (V, 2026-12-28), and with one
     raised already, to keep at it. */
  const flat = liftsAtIn(M, 'flat').length > 0,
    rising = liftsAtIn(M, 'up').length > 0;
  if (flat && losing)
    return {
      // No muscle and no lift clearly falls by here; some may be going up.
      head: rising ? 'Losing weight, not strength' : 'Losing weight, holding strength',
      said: '',
      why: 'Eating less slows muscle gain. As a rule of thumb, if your lifts hold, your muscle does too.',
      act: null
    };
  if (flat && !weak.length) {
    const raised = profIn(M).focus || [];
    return raised.length
      ? {
          head: `Keep going with ${andList(raised.map(m => ML[m].toLowerCase()))}`,
          said: `You raised ${raised.length > 1 ? 'their weekly targets' : 'its weekly target'}.`,
          act: null
        }
      : { head: 'Want to bring up a muscle?', said: 'Raise its weekly target.', act: null, pick: true };
  }
  // A lift going up is a win worth saying, by its name: never a count of lifts (V, 2026-12-13).
  const [up] = liftsAtIn(M, 'up'),
    wins = up ? `${exNameIn(M, up.id)} is going up.` : '';
  /* Short only by which days of a cycle fell in the weeks averaged: on
     plan, so the line says that rather than at target. */
  const onPlan = mst ? MK.filter(m => !inj.has(m) && mst[m].st === 'plan') : [];
  if (onPlan.length)
    return {
      head: 'Every muscle is on plan',
      said: wins,
      why: `Short over these weeks, on plan: ${andList(
        onPlan.map(m => ML[m]),
        ON_PLAN_SHOWN
      )}. ${ON_PLAN_TIP}`,
      act: null
    };
  // With no workout planned and no target typed there is nothing to be on.
  if (mst && !MK.some(m => mst[m].st !== 'track'))
    return { head: up ? `${exNameIn(M, up.id)} is going up` : 'No lift is going down', said: '', act: null };
  return { head: 'Every muscle is on target', said: wins, act: null };
}

/* The single most useful thing to change this week, in priority order. Each
   branch states the number it is based on, so the advice can be checked. */
export function coachIn(M: Model): CoachLine {
  const quiet = quietWeekIn(M);
  if (quiet) return quiet;
  // With every lift held nothing asks for more, and neither does the coach.
  if (!pushesIn(M))
    return {
      head: 'Your weights are on hold',
      said: '**Push Me to Progress** is off.',
      why: 'Turn it on in **Settings**, **You**, and your targets start going up again. PRs and your streak count either way.',
      act: null
    };
  const lighterWk = lighterOfferIn(M);
  if (lighterWk?.k === 'lifts') {
    const names = andList(
      lighterWk.ids.map(id => exNameIn(M, id)),
      LIGHTER_ASK.lifts
    );
    return {
      head: 'Check sleep and food first',
      said: `${names} are down over ${lighterWk.weeks} weeks. A deload could help.`,
      why: `Several main lifts down at once often means you're tired, not weaker. A deload is ${shareWords(LIGHTER_SET_SHARE)} the sets at about ${pctOf(LIGHT_SHARE)}% of the weight. Isolation and core lifts aren't counted.`,
      act: { label: 'Plan a Deload', deload: true }
    };
  }
  const inj = injuredSetIn(M);
  const avg = actualAvg4In(M);
  /* MISSED_WEEKS_SAID or more of the last AVG_WEEKS weeks with no training: the averages are
     per week trained, so they can look fine while most weeks are missed.
     Turning up comes before any set count. */
  if (avg && !avg._free && avg._missed >= MISSED_WEEKS_SAID) {
    return {
      head: 'Get a workout in every week',
      said: 'That does more for you than adding sets.',
      why: `${avg._missed} of the last ${Math.min(AVG_WEEKS, avg._weeks + avg._missed)} weeks had none. Your averages only count weeks you trained, so time off doesn't drag every muscle below target.`,
      act: null
    };
  }
  // Each muscle's status as every screen reads it (muscleStatusIn), so a muscle on plan is not below target here either.
  const mst = avg ? muscleStatusIn(M, avg) : null;
  let under: readonly Under[] = [];
  if (avg && mst) {
    // Results first: a muscle getting stronger has nothing to fix, whatever its sets, unless the lifter put it first.
    under = shortMusclesIn(M, avg);
    const strong = strongerIn(M),
      soon = (u: Under): boolean => setsAdviceIn(M, avg, u).k === 'soon',
      // One the plan holds no lift for is never the headline: "every planned set for rear delts" names no set.
      asks = under.filter(u => !!u.pri || (!strong.has(u.m) && (u.by !== 'plan' || liftForIn(M, u.m).planned))),
      // One whose added sets are being done has nothing to change: another short of sets goes before it.
      first = asks.find(u => !soon(u)) ?? asks[0];
    if (first) return shortfallLineIn(M, avg, first);
  }
  return lastWordIn(M, avg, mst, inj, under);
}

/** What each word says of a muscle's strength. */
const STRENGTH_SAID: Readonly<Record<Score['word'], string>> = {
  up: 'Stronger',
  down: 'Weaker',
  mixed: 'Mixed',
  flat: 'No gain',
  unclear: "Can't tell yet",
  early: "Can't tell yet"
};
/** A muscle's strength in words, with the weeks it covers, and its lifts named where they go both ways. */
export function musTrendIn(M: Model, sc: Score): string {
  const said = STRENGTH_SAID[sc.word];
  if (sc.word === 'early' || sc.word === 'unclear') return said;
  const names = (ids: readonly string[]): string => andList(ids.map(id => exNameIn(M, id)));
  return `${said} ${sc.word === 'flat' ? 'in' : 'over'} ${sc.weeks} weeks${sc.word === 'mixed' ? `: ${names(sc.up)} up, ${names(sc.down)} down` : ''}`;
}

/* ---------- the check-in ---------- */
/** A check-in answer in a sentence: lower case, except OK. */
export const chkWord = (n: string): string => (n === 'OK' ? 'OK' : n.toLowerCase());

/** The check-in's three questions: the key it is kept under, its label, and its answers from worst to best. */
export const CHK_Q: readonly (readonly [string, string, readonly string[]])[] = [
  ['sleep', 'Sleep', ['Low', 'OK', 'Good']],
  ['joints', 'Soreness', ['Sore', 'OK', 'Fresh']],
  ['energy', 'Energy', ['Low', 'OK', 'Good']]
];
