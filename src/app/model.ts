/* The model the engine and the analytics read (ARCHITECTURE.md): the log, the date the engine takes as today, and the
   values built from the log once per change. Every function that reads any
   of it takes the model as its first parameter, `M`, so it reads nothing
   else: a test hands it a log and a date, and the app hands it the one live
   model (live.ts). */

import type {
  BreakSpan,
  DraftSet,
  EngineState,
  Exercise,
  Goal,
  Gym,
  LastSets,
  LineMark,
  Need,
  Plan,
  Profile,
  Routine,
  Session,
  Target,
  Unit
} from './types';
import { EPS_SAME, WEEK_DAYS, addDays, weekFromOf, weekStartOn } from './util';
import { spanOn, spansOf } from './breaks';
import { exJoints, kindFields, kindOf, kindable, onMachines } from './library';

import { sameExOnce } from './machines';
import { sessCmp } from './records';
import { isWork } from './setkinds';

/** One working set as the analytics read it: the load as typed (`w`), the
    total moved (`load`, a bodyweight share at the latest weigh-in added on a bodyweight lift), the reps, and the RIR as
    read (`rir`) and as estimated where it was left blank (`rq`). */
export interface ExPoint {
  load: number;
  r: number;
  w: number;
  rir: number | null;
  rq: number | null;
  /** The unit `w` was entered in, as stored with the set (null when none is). */
  u: Unit | null;
}

/** The unit the set at load `w` (kg) among `pts` was entered in, as stored with it: null when none of them is at that load or stores one. */
export function unitAt(pts: readonly Pick<ExPoint, 'w' | 'u'>[], w: number): Unit | null {
  for (const p of pts) if (p.u && Math.abs(p.w - w) < EPS_SAME) return p.u;
  return null;
}

/** A missed set as the Last line lists it: read as a working set is,
    with 0 reps, and `at`, how many of the session's working sets came first. */
export type MissedPoint = ExPoint & { at: number };

/** One session of a lift (an exposure), with what IDX reads from it: its
    working sets, best estimates and their rep bands, the working load and the
    reps and RIR at it, the trend readings, and the marks the later steps set
    (`auto` and `keep` for a session read as lighter, `short` for one short
    of its usual, by its sets or its reading, `tag` for one labelled lighter
    or a deload but done at its usual load and reps, `tv` the trend's
    reading, `progress` a PR or a heavier load), `held`, a session held
    for a flagged injury, and `miss`, its missed sets, for the Last
    line alone (absent when there are none). */
export interface Exposure {
  date: string;
  sid: string;
  pts: ExPoint[];
  best: number | null;
  vol: number;
  n: number;
  topW: number;
  topRir: number | null;
  topReps: number;
  drop: number | null;
  deload: boolean;
  light: boolean;
  held: boolean;
  rr: [number, number] | null;
  /** The sets its routine's plan gave it when saved (SessionEx.ps); absent when none was recorded. */
  ps?: number;
  topN: number;
  /** Its strength reading by weight and reps alone: the average score of its sets at the working load; null with none. */
  read: number | null;
  topL: number;
  auto?: boolean;
  keep?: boolean;
  /** Read since as the lift's new level (`keep`), though its week was a lighter one: its week still counts it as done lighter. */
  wkLight?: true;
  short?: 'sets' | 'reading';
  tag?: 'deload' | 'light';
  miss?: MissedPoint[];
  /** Done at a new machine or gym (SessionEx.nw): a machine of its own starts here (machineKeys). */
  nw?: true;
  /** The machine it was saved as done on (SessionEx.mc); absent when none was named. */
  named?: string;
  /** The machine it was done on (machineKeys): its key. */
  mk: string;
  /** Back from a break (BACK_DAYS) or a long one (LONG_BREAK_DAYS) since the lift's session before on its machine, read on every machine (markBreaks); absent when not. */
  br?: true;
  lbr?: true;
  /** Back at what it was asked (Asked) after more than BACK_DAYS of the lift asked otherwise (markIdle); absent when not. */
  idle?: true;
  /** What it was asked to beat, as saved with the workout, and the judge's answer (judge.ts): reached, and whether the app raised its sets above the goal's load. Absent when nothing was asked, and on workouts saved before it was kept, which are read by their sets alone. */
  goal?: Goal;
  reached?: true;
  raised?: true;
  /** Lighter on the way back to a load the app took it down from (Goal's `to`), about 10% off to build back up (markBuilding). */
  building?: true;
  /** Every working set a drop set, so its points are the drops: neither the PR list nor the bests board reads it. */
  dropOnly?: true;
  /** The day of the routine it was a session of, or null. */
  day: string | null;
  /** Its last set was an all-out one; and what it was asked at a share of another load, so it says nothing of a number of its own. */
  out?: true;
  share?: true;
  /** Which line of its plan it was (SessionEx's), for the Last line of the next time it comes. */
  ln?: LineMark;
  /** On a lift done in more than one line of sets, whose other fields are its heaviest line's: every set of it, and its other lines, one for each ask. Absent on any other. */
  all?: ExPoint[];
  others?: Exposure[];
}

/** Every set of a lift's session that counts for records and what was lifted: its other lines' too. */
export const everySet = (x: Pick<Exposure, 'pts' | 'all'>): ExPoint[] => x.all ?? x.pts;

/** A lift's workout as the next-load rule reads it: its sets, done and missed, and what it was asked. */
export type Worked = Pick<
  Exposure,
  | 'date'
  | 'sid'
  | 'mk'
  | 'pts'
  | 'miss'
  | 'rr'
  | 'goal'
  | 'raised'
  | 'short'
  | 'nw'
  | 'named'
  | 'day'
  | 'ps'
  | 'out'
  | 'share'
  | 'ln'
>;

/* A lift's machines (390 C, V 2026-11-14). Each session of a lift was done on one machine, named by a key: the one
   it was saved with (mc, read as `named`); else the machine its stretch
   began on, the session that added a machine or equipment (nw) at or before it, or the lift's first machine (FIRST_MACHINE).
   An unnamed session follows its stretch, never the session before it, so moving one session to another machine in
   its edit moves only that session. A lift never marked is one machine, as before. Its readings (target, PRs, bests,
   the estimate, its usual) read the sessions on one machine, its trend each machine at its own level; what counts work
   (sets, volume, the plan, weekly targets) reads every session. A free weight is never named a machine, so its stretches read as before:
   another machine or gym starts it over.
   Two machines the lifter said are one (Exercise.machineIs) read as one here and wherever a key is read, so every reading
   follows and no session is written: taken apart again, each reads as it did. */
/** The key of a lift's first machine, the one its unmarked sessions before any mark were done on. */
export const FIRST_MACHINE = '0';

/** What machineInUseIn answers when the session in progress marks the lift done on a new machine. */
export const NEW_MACHINE = 'new';

/** The key machine `key` of lift `e` counts as: the one the lifter joined it with, else its own (above). */
export function machineOf(e: Pick<Exercise, 'machineIs'> | undefined, key: string): string {
  const to = e?.machineIs?.[key];
  return typeof to === 'string' ? to : key;
}

/** Gives each of a lift's sessions (in date order) the key of the machine it was done on (above): with the lift `e`, the one it counts as; without it, the one the session names or follows, whatever was joined. */
export function machineKeys<X extends { sid: string; nw?: true | undefined; named?: string | undefined; mk: string }>(
  xs: readonly X[],
  e?: Pick<Exercise, 'machineIs'>
): void {
  let stretch = FIRST_MACHINE;
  for (const x of xs) {
    if (x.nw) stretch = x.sid;
    x.mk = machineOf(e, x.named || stretch);
  }
}

/** A lift's sessions on one machine, in order: the machine of its last session unless one is named; none when there are none. */
export function onMachine<X extends { mk: string }>(xs: readonly X[], key?: string): X[] {
  const k = key ?? (xs.length ? xs[xs.length - 1].mk : FIRST_MACHINE);
  return xs.filter(x => x.mk === k);
}

/** A lift's sessions grouped by machine, each in order, the machines in the order first used (the PR list reads each alone). */
export function machinesOf<X extends { mk: string }>(xs: readonly X[]): X[][] {
  const by = new Map<string, X[]>();
  for (const x of xs) {
    const g = by.get(x.mk);
    if (g) g.push(x);
    else by.set(x.mk, [x]);
  }
  return [...by.values()];
}

/** A change seen over a lift's last three sessions in range: the load it was
    at and where the number went from and to. */
export interface Drift {
  w: number;
  /** The unit `w` was entered in, as stored with its sets (unitAt). */
  u: Unit | null;
  from: number;
  to: number;
}

/** One lift's reading (idxLiftIn): its trend, signals and bests, in the rep range it is in now (`rr`). */
export interface ExStat {
  n: number;
  /** Being trained now: not on a break, kept, not held for an injury and not taken out of the routine. Only such a lift has a word. */
  current: boolean;
  trend: Trend;
  fresh: boolean;
  last: Exposure;
  best: number | null;
  bestAll: number | null;
  rr: [number, number] | null;
  easier: Drift | null;
  fade: Drift | null;
  capped: boolean;
}

/** Which way a lift is going, in one word (trend.ts): up, down, no gain in months (`flat`), no clear change, or too few workouts yet (`early`). */
export type TrendWord = 'up' | 'down' | 'flat' | 'unclear' | 'early';
/** A lift's trend (trend.ts liftTrendIn): its word, null where none is said of it, and what it was read from. */
export interface Trend {
  word: TrendWord | null;
  /** The weeks and the workouts it covers. */
  weeks: number;
  n: number;
  /** The change in percent a week and its 90% margin, null with no line yet. */
  week: number | null;
  margin: number | null;
  /** The change with the scale's own part left out, on a lift that moves the body, for reading it beside other lifts; absent or null where it is no other. */
  beside?: number | null;
  /** Each workout's height on the line, oldest first, for a small chart. */
  line: number[];
  /** The sets a change is said in, the earlier and the later; null when they don't show it. */
  ends: [ExPoint, ExPoint] | null;
  /** The training max (kg) at the start and now, over `weeks`, of a lift done by percents of it with no all-out set: its sets follow the plan, so they say nothing of the lifter. */
  max?: [number, number] | undefined;
  /** Whether it made a counted PR in the last weeks no gain takes to say (trend.ts sincePR). */
  won?: true;
}

/** What every PR keeps: its day and session, its lift, and whether it is
    counted and announced (`big`). */
interface PrBase {
  date: string;
  sid: string;
  exId: string;
  big: boolean;
  /** A set of the session heavier than any before it that is not the PR counted, said in the recap as Heaviest yet. */
  heavy?: { w: number; u: Unit | null; r: number };
}

/** A PR (idxPRs): a heavier set than any before, a best estimate, or more
    reps at a load than any heavier set did, with what it beat. */
export type Pr =
  | (PrBase & {
      type: 'Weight PR';
      w: number;
      /** The unit `w` was entered in, and the one `prevW` was. */
      u: Unit | null;
      r: number;
      prevW: number;
      prevU: Unit | null;
      /** The estimate it set, and the best before it, where it is the strongest set so far too. */
      value: number | null;
      prev: number | null;
    })
  | (PrBase & { type: 'e1RM'; w: number; u: Unit | null; r: number; value: number; prev: number })
  | (PrBase & { type: 'Rep PR'; w: number; u: Unit | null; r: number; prevR: number });

/** What a reward is of. */
type RewardKind = 'streak' | 'prs' | 'up' | 'plates' | 'goal' | 'title';
/** A reward reached: its kind and step (weeks, PRs, percent, plates a side, a title's weeks; 0 for a goal), the lift it is of, the goal, and the workout that reached it. */
export interface Earned {
  kind: RewardKind;
  n: number;
  exId?: string;
  goal?: { w: number; r: number; u?: Unit | undefined };
  date: string;
  sid: string;
  /** Held by the lift's first workout: where the lift starts, so no workout crossed it. */
  first?: true;
}
/** A reward in sight: the step next, how much of the way from the last one reached is done (0 to 1), and what it is counted by now. */
export interface InSight {
  kind: Exclude<RewardKind, 'title'>;
  n: number;
  exId?: string;
  goal?: { w: number; r: number; u?: Unit | undefined };
  share: number;
  /** A streak's weeks now, PRs so far, a lift's percent now, the heaviest set of late (kg), a goal's percent. */
  now: number;
  /** Plates: the weight that takes (kg). */
  load?: number;
}
/** What every lift's sets and the PRs have earned, each lift's rewards in sight and the count of PRs, on the date they were read (rewards.ts). */
export interface LogRewards {
  on: string;
  all: Earned[];
  next: InSight[];
  prs: number;
}

/** A muscle's strength from its lifts' words (idxScores): its word (`mixed` with lifts going both ways), the lifts up and down, how many were read, whether they train it only as a helper, and the weeks covered. */
export interface Score {
  m: string;
  word: TrendWord | 'mixed';
  up: string[];
  down: string[];
  n: number;
  indirect: boolean;
  weeks: number;
}

/** What changes a muscle's recovery on one day: sets to failure, sets left
    at 3 or more in reserve, hard sets, a slow-recovery lift, a first exposure. */
export interface DayMeta {
  fail: number;
  easy: number;
  hard: number;
  slow: boolean;
  novel: boolean;
}

/** A lighter week (logindex.ts idxLightWeeks): its lighter sessions, whether one was in a deload of 2 days or more the lifter set, and the date of the last. */
export interface LighterWeek {
  light: number;
  set: boolean;
  last: string;
}

/** Where plans begin in a log (due.ts, plansBegunIn): the date of the first workout on one, '' for none yet; and the first done in the app with one in use, and that plan, null for none yet. */
export interface PlansBegun {
  from: string;
  here: { date: string; r: string } | null;
}

/** Everything IDX() builds once per change. These are added after it is
    built, by the readers that need them: rack steps (`_rack`, rackStep), the
    load jump each lift's days say (`_jump`, jumpOfDays), the
    routine each past week was trained on (`weekRid`, weekRoutine) and the
    sessions a week it planned then, where its sessions recorded it (`weekPw`),
    and where plans begin (`plansBegun`, plansBegunIn). */
export interface Idx {
  byEx: Partial<Record<string, Exposure[]>>;
  /** Each lift's workouts with every set missed: no exposure, since no volume, PR, estimate or trend reads them; the load asked next does. */
  missed: Partial<Record<string, Worked[]>>;
  exStats: Partial<Record<string, ExStat>>;
  scores: Score[];
  prs: Pr[];
  sessVol: { date: string; vol: number; hard: number; id: string; day: string }[];
  weekSets: Partial<Record<string, Record<string, number>>>;
  weekConf: Partial<Record<string, Record<string, number>>>;
  weekDone: Partial<Record<string, Record<string, number>>>;
  weekHard: Partial<Record<string, number>>;
  dayMus: Partial<Record<string, Record<string, number>>>;
  dayMeta: Partial<Record<string, Record<string, DayMeta>>>;
  anchor: string;
  /** The lighter weeks, by their first day; read by weeks.ts alone, which gives each week its kind (weekReadIn). */
  lightWk: Partial<Record<string, LighterWeek>>;
  rirCov: { logged: number; total: number };
  _rack?: Record<string, number | null>;
  _jump?: Record<string, { at: number | null; all: readonly number[] }>;
  weekRid?: Record<string, string | null>;
  weekPw?: Record<string, number>;
  plansBegun?: PlansBegun;
}

/** The sessions on each date, in sessCmp order, and the count per week (dateIndex). */
export interface DateIndex {
  byDate: Partial<Record<string, Session[]>>;
  weekN: Partial<Record<string, number>>;
}

/** RIR checks summed up (calSummary): how many, their median error, the
    correction made of it, and the mean error. */
export interface CalSummary {
  recent: number;
  raw: number | null;
  bias: number;
  mae: number | null;
}

/** All RIR checks, and each kind of lift's (calStats). */
export interface CalStats extends CalSummary {
  n: number;
  lastDate: string | null;
  cls: { c: CalSummary; i: CalSummary };
}

/** Why a lift is asked what it is: the engine's case, with the numbers its words need that the ask does not hold already
    (askwords.ts writes them, once the load is settled on the lift's equipment). */
export type Why =
  /** An area flagged as injured. */
  | { k: 'injury' }
  /** Nothing to start from: a lift never done, on a machine new to it (`on`, its name or kind), or after a long break (Ask's away). */
  | { k: 'first'; on?: string }
  /** As a first session, its load a guess from a close variation (Ask's kin); `light`, on a lighter day or a return, what it is called. */
  | { k: 'kin'; on?: string; light?: string }
  /** Done already the same day: the sets it was done for, as typed, and whether that day is today. */
  | { k: 'same'; sets: string; today: boolean }
  /** Held at its weight (holdsIn): the lift alone, or every lift (`all`). */
  | { k: 'held'; all: boolean }
  /** A deload, a lighter day or a lift eased back into, by its name. */
  | { k: 'light'; name: string }
  /** The first session after a break of Ask's back weeks. */
  | { k: 'back' }
  /** Back at the load from before the break, at fewer sets than planned: the fewest reps done there. */
  | { k: 'returned'; reps: number }
  /** On the way back to the load from before the break (`to`), by what the last sets say fits `reps` reps. */
  | { k: 'returning'; reps: number; to: number }
  /** The next load, by sets rated easier than planned: the reps in reserve they were rated, on average. */
  | { k: 'easy'; rir: number }
  /** A load up by more than a step, from sets well past the range: the fewest reps of them, or (`out`) the all-out set's. */
  | { k: 'past'; reps: number; out?: true }
  /** Too heavy for the plan, so down; `at`, the reps last time's sets were asked for, where those weren't the plan's. */
  | { k: 'heavy'; at?: readonly [number, number] | undefined }
  /** Stuck: reps missed at one load three workouts in a row on one number of reps, so about 10% off (the target's `to` is that load). */
  | { k: 'stuck' }
  /** About 10% off a lift showing no gain or a fall, taken by the lifter (the target's `to` is the load to build back to). */
  | { k: 'back off' }
  /** Every set at the top of the range, so the next load; `cap`, the heaviest load there is; `run`, that it comes
      because they were three workouts in a row, though it may give only a few reps, with the reps of each where all three
      were the same (else none), and `on`, the day of the last of the three where the lift was done since; `big`, a jump a weight in between would ease; `rir`, the reserve the sets were rated where that, not their reps, says so. */
  | { k: 'up'; cap: number | null; run: readonly number[] | null; on: string | null; big: boolean; rir: number | null }
  /** Every set at the top of the range and this load again, for the top or more: the `next` load comes once every set reaches `at`
      (null: too big a jump to say), after `left` more workouts like the last, or, where it came back down, from the day
      `until`; or there is none (`end`); `far`, one asked for by its reps alone; `rir`, the reserve the sets were rated where that, not their reps, says so. */
  | {
      k: 'more';
      next: number | null;
      at: number | null;
      left: number | null;
      until: string | null;
      far: boolean;
      end: End | null;
      rir: number | null;
    }
  /** Every set under the range at a load done in it before. */
  | { k: 'bad day' }
  /** Reps missed on a day under the lift's usual: the step up waits; `on`, that day, where the lift was done since. */
  | { k: 'missed'; on: string | null }
  /** Beat last time's reps; `over`, a set went past the top of the range and counts as the top; `end`, there is no load to
      go up to; `more`, every set asks for one rep more: last time's reps, whether three workouts in a row were the same, and the day of the last of them where the lift was done since. */
  | { k: 'beat'; over: boolean; end?: End | null; more?: { reps: readonly number[]; run: boolean; on: string | null } }
  /** One line of a lift of several, or of weeks or percentages. */
  | { k: 'line'; y: LineWhy };

/** Why one line of a lift's sets is at its load, where that isn't its own reps' doing (lineasks.ts). Sets are counted from 1 over the whole lift: `of`, the first and the last of the line it is taken from. */
export type LineWhy =
  /** Lighter than the heaviest line by its own share (`by`), or by the nearest to it there is, clearly more or less (`near`), and lighter still where that share's load (`full`) is too heavy for its reps; or on the way up to it, at `to`; or at its load, with nothing lighter there. */
  | { k: 'lighter'; by: number; of: SetSpan; near: boolean; full: number | null }
  | { k: 'climb'; to: number; of: SetSpan }
  | { k: 'level'; of: SetSpan }
  /** The plan's percent (`pc`) of the lift's training max; `now`, how that came to be, on the first set of a round alone. */
  | { k: 'max'; pc: number; max: number; now: MaxNow | null }
  /** A lighter week, by this share. */
  | { k: 'week'; by: number }
  /** Its own load is over the heaviest line's, so it is at that. */
  | { k: 'under'; of: SetSpan }
  /** On one number with other sets of the workout, which ask the same: with those of `of`, or, on the first of them, with later ones (null). */
  | { k: 'shared'; of: SetSpan | null }
  /** A deload, a lighter day or a lift eased back into, on a lift of more than one line, by its name. */
  | { k: 'easy line'; name: string }
  /** Less than the plan asked (`was`), after a set today: the heaviest one, `w`, came out too heavy; or one of `lo` got `r` reps at `w`. */
  | { k: 'too heavy'; w: number; was: number }
  | { k: 'fell short'; w: number; r: number; lo: number; was: number }
  /** A guess on a lift never done before today, from the set done today, the `set`th; or with none done yet, nothing to say it by. */
  | { k: 'guess'; set: number }
  | { k: 'wait' }
  /** The workout that finds a training max, the `set`th of its `n` sets. */
  | { k: 'find'; set: number; n: number };
/** A set done: its load and reps. */
export interface Done {
  w: number;
  r: number;
}
/** What a round was read by: its all-out sets (`out`) or every set; and whether one of them was left out (`cut`). */
export interface CountedBy {
  out: boolean;
  cut: boolean;
}

/** Why a training max is what it is: typed or filled in; the round it is for still open; a lift held at its weight; found by a first workout (from `set`); up, the same or down after a round that ended so (`short`, the set that fell short, of how many weeks); or lighter after `days` away. */
type MaxWhy =
  | { k: 'typed' | 'held' | 'open' }
  | { k: 'found'; set: Done }
  | ({ k: 'up' | 'just' | 'back'; from: number } & CountedBy)
  | { k: 'again'; from: number; short: { week: number; of: number; r: number; lo: number } | null }
  | { k: 'away'; from: number; days: number };
/** A lift's training max (kg) as its next workout takes it, why, and a higher one its all-out sets were strong enough for, or null. */
export interface MaxNow {
  w: number;
  why: MaxWhy;
  offer: number | null;
}
/** The first and the last of some sets of a lift, counted from 1. */
export type SetSpan = readonly [number, number];

/** Why a lift has no load to go up to: at the heaviest there is, a load that never changes (load step 0), an assisted lift with no
    help left, or bodyweight never loaded, where a load could be added (`bodyweight`) or not (`core`, ab work). */
export type End = 'heaviest' | 'fixed' | 'unhelped' | 'bodyweight' | 'core';

/** What the load engine asks of one lift, as data: the load (null with none to give), the reps to gray in (`lastR`), the
    target the session is scored against (`tgt`) and why (`why`). Its words are made from it last (Suggestion). `last` is
    the line of last time's sets. The rest say how it came
    about: last time's working load (`top`) and sets (`prev`, `prevOff` when
    some were left out of the column), the date of the full session it came
    from when not the last (`basis`), a note on reps getting easier (`drift`), an
    injury, a close variation started from (`kin`), a drop below the range
    (`down`), the heaviest load available (`capped`), and the weeks off for a
    lift back after a break. */
export interface Ask extends LastSets {
  w: number | null;
  lastR: number[];
  /** The load `lastR` were done at, or are asked at: reps for that load alone (rowask.ts greyRIn). */
  lastW?: number | null | undefined;
  last: string;
  tgt: Target | null;
  why: Why;
  /** The load was moved off the one the case gave, to the nearest the lifter can make: on their plates, their rack, or in the unit on screen. */
  near?: 'plates' | 'rack' | 'unit' | undefined;
  top?: number | undefined;
  basis?: string | null | undefined;
  /** The reps are getting easier at this load (setread.ts), for the note under the target. */
  drift?: Drift | null | undefined;
  /** The load every planned set at the top of the plan brings next, on a lift asked for more reps at the load it is on. */
  brings?: number | undefined;
  inj?: string | undefined;
  kin?: string | undefined;
  down?: boolean | undefined;
  capped?: boolean | undefined;
  back?: number | undefined;
  /** The days a lift was away when it starts fresh after a long break: nothing from before it is asked. */
  away?: number | undefined;
  /** Asked as done earlier the same day: the load stays as logged, never moved onto a grid. */
  same?: true | undefined;
  /** The lift's sets planned before this ask's own, on a lift of several lines (lineasks.ts): its set 1 is the one after them. */
  from?: number | undefined;
}

/** One line of a lift's sets as a workout holds it: its plan, its marks (none on a lift of plain sets), and what it is asked. */
export interface LineAsk {
  plan: Plan;
  ln: LineMark | undefined;
  sg: Suggestion;
}
/** A lift's ask beside its name (askwords.ts briefIn): its loads, what its sets are to give, and whether that is about an injury. */
export interface Brief {
  load: string;
  need: string;
  hurt?: true;
}
/** An ask with its words (askwords.ts wordedIn), as every screen reads it: the whole sentence, and the target alone. */
export interface Suggestion extends Ask {
  text: string;
  target: string;
  /** What stands over it in the workout where it is no target: the first time, a start after a long time away, or the area an injury protects. */
  head?: string | undefined;
  /** The same target in the fewest words, for the strip and Today's list. */
  need?: Need | undefined;
  /** The part of `text` the workout says under the target, not behind its i: a set that isn't asked as the ones before it were. */
  reason?: string | undefined;
  /** The note under the target: harder reps to try, or reps getting easier. */
  easier?: string | null | undefined;
  /* The engine says its own short form rather than the screen reading its words for one: matched by a
     pattern, a reworded sentence, or a bodyweight or assisted lift's, would be said in full on every lift. */
  /** A first session's paragraph shortened, said on a later lift in the same session once one has said it in full. */
  again?: string | undefined;
}

/** An exercise as EX() gives it: the log's own record, or, for an id the log
    no longer has, a stand-in with the fields every reader needs and the
    rest absent. */
export type ExerciseLike = Pick<Exercise, 'id' | 'name' | 'primary' | 'secondary' | 'equip' | 'bw' | 'archived'> &
  Partial<Exercise>;

/** A rated working set as a lift's usual effort reads it (setread.ts): its day, its RIR as typed, and its session. */
export interface RatedSet {
  date: string;
  rir: number;
  sid: string;
}

/** A RIR check as the correction reads it (setread.ts): its day, the reps left at the stop less the reps called, the
    kind of lift (compound or isolation), and its session. */
export interface CheckSet {
  date: string;
  err: number;
  c: 'c' | 'i';
  sid: string;
}

/** The log's efforts as saved (setread.ts), built once per change: each lift's rated working sets and every RIR
    check, in date order, and what has been read of them as of a day (the correction, each lift's usual effort, and
    the first usual effort a lift had). */
export interface Efforts {
  rated: Map<string, RatedSet[]>;
  checks: CheckSet[];
  cal: Map<string, CalStats>;
  usual: Map<string, Map<string, number | null>>;
  first: Map<string, { date: string; v: number } | null>;
}

/** What a week was: marked all rest; lighter; eased by a workout let go or a rest day on a day it planned one; nothing
    trained; or a week of training as any other, one with a workout missed included (weeks.ts weekReadIn). */
type WeekKind = 'rest' | 'lighter' | 'eased' | 'empty' | 'ordinary';
/** A week as every reader of it gets it: its kind, the word under it on the charts, and its last lighter session's date. */
export interface WeekRead {
  kind: WeekKind;
  word: 'Deload' | 'Lighter' | 'Rest' | 'Skipped' | null;
  last: string | null;
}

/** The values built from the log once per change, under their first names,
    each null (or undefined) until first read and again after invalidate. */
interface Caches {
  EXMAP: Partial<Record<string, Exercise>> | null;
  _idx: Idx | null;
  _dix: DateIndex | null;
  _eff: Efforts | null;
  _bwRef: number | undefined;
  _pace: number | null;
  /** The loads Your gym's plates make on a bar (gym.ts, plateGridIn), by plates, unit and bar. */
  _plates: Map<string, readonly number[]> | null;
  /** Each lift's logged loads and the unit each was entered in (logindex.ts loadUnitIn), by lift. */
  _units: Map<string, Map<number, Unit | null>> | null;
  /** What each week read so far was (weeks.ts weekReadIn), on the date it was read, since the week under way is read as it stands. */
  _weeks: { on: string; at: Map<string, WeekRead> } | null;
  /** Every week of the log before last week as the streak reads it (weeks.ts weeksWasIn), from the log's first week, on the date it was read. */
  _was: { on: string; list: { ws: string; was: 'met' | 'none' | 'short' | 'waits' }[]; from: string } | null;
  /** What the lifts and the PRs have earned (rewards.ts). */
  _rewards: LogRewards | null;
  /** Each lift's sessions with working sets and the machine each is on (liftKeysIn), by lift. */
  _keys: Map<string, LiftKey[]> | null;
  /** The hard sets a week per muscle of the plan in use (targets.ts planNowIn) and of each past week's (weeks.ts weekPlannedIn, by its first day), null for one in Freestyle. */
  _plans: Map<string, Readonly<Record<string, number>> | null>;
}

/** The model: the log, the date the engine reads as today, the caches, and, for one lift's numbers, the unit they are worked out in. */
export interface Model {
  s: EngineState;
  today: () => string;
  c: Caches;
  /** The unit loads are shown in, when this model is a lift's (liftModelIn); absent, the app's unit. */
  u?: 'lb' | 'kg' | undefined;
}

/** The caches as they start: every one null except _bwRef, which
    bwRef tests for undefined (a null there would leave every bodyweight lift
    without its bodyweight). */
export function freshCaches(): Caches {
  return {
    EXMAP: null,
    _idx: null,
    _dix: null,
    _eff: null,
    _bwRef: undefined,
    _pace: null,
    _plates: null,
    _units: null,
    _weeks: null,
    _was: null,
    _rewards: null,
    _keys: null,
    _plans: new Map<string, Readonly<Record<string, number>> | null>()
  };
}

/** A model of a given log and date, for a test or any use outside the app. */
export function modelOf(s: EngineState, today: () => string): Model {
  return { s, today, c: freshCaches() };
}

/** The weekday the lifter's week starts on, 0 Monday to 6 Sunday (Settings > Your Training, Week Starts On): Monday
    when the log sets none, as every week read before the setting. */
export function weekFromIn(M: Model): number {
  const f = M.s.settings.weekFrom;
  return weekFromOf(f) || 0;
}
/** The first day of the lifter's week holding date `s`: every week the app reads is the seven days from it. */
export const weekStartIn = (M: Model, s: string): string => weekStartOn(s, weekFromIn(M));

/** Every deload and rest span of the log, in date order (breaks.ts). */
export function spansIn(M: Model): BreakSpan[] {
  return spansOf(M.s.breaks);
}

/** The deload or rest span a date is in, or null. */
export function breakOnIn(M: Model, d: string): BreakSpan | null {
  return spanOn(spansIn(M), d);
}

/** Whether a date is a deload day: its sessions are deloads, done or not as one (analytics), and Today starts one. */
export function deloadDayIn(M: Model, d: string): boolean {
  const b = breakOnIn(M, d);
  return !!b && b.k === 'deload';
}

/** Whether today is a deload day. */
export function deloadTodayIn(M: Model): boolean {
  return deloadDayIn(M, M.today());
}

/** Whether a date is a rest day: nothing is planned or missed on it, and its week asks that much less. */
export function restDayIn(M: Model, d: string): boolean {
  const b = breakOnIn(M, d);
  return !!b && b.k === 'rest';
}

/* Freestyle mode: Today starts blank, so no routine is being
   followed. The week is then measured against the lifter's own training,
   not a plan's days: the streak counts weeks trained in a row, This week says
   sessions and hard sets without "of planned", and adherence has no plan to
   measure. Muscle targets, suggestions and trends are the same either way. */
export function freeModeIn(M: Model): boolean {
  return M.s.settings.todayStart === 'free';
}

/* A rest week (V): a week off on purpose (a holiday, a break), every day of it a rest day, marked ahead or after. It is
   not a missed week: the weekly average reaches past it (like a lighter week), the streak and adherence skip it, and the
   coach reads it as recovery. A week with some rest days asks for less instead (weekNeedIn). */
/** Whether every day of the week starting `ws` is a rest day. */
export function isRestWeekIn(M: Model, ws: string): boolean {
  return restDaysOfWeekIn(M, ws) === WEEK_DAYS;
}

/** How many days of the week starting `ws` are rest days. */
export function restDaysOfWeekIn(M: Model, ws: string): number {
  const sp = spansIn(M);
  let n = 0;
  for (let i = 0; i < WEEK_DAYS; i++) {
    const b = spanOn(sp, addDays(ws, i));
    if (b && b.k === 'rest') n++;
  }
  return n;
}

/** The injuries being looked after: flagged and not cleared. A cleared one is kept only for the weeks it covered (types.ts Injury). */
export const openInjuries = <J extends { to?: string | undefined }>(all: readonly J[] | undefined): J[] =>
  (all || []).filter(x => x.to === undefined);
/** The muscles and joints the lifter has flagged as injured. */
export function injuredSetIn(M: Model): Set<string> {
  return new Set(openInjuries(M.s.injuries).map(x => x.m));
}

/** The flagged injury an exercise loads (its main muscle, a helper or a joint), or null. */
export function exInjuryIn(M: Model, ex: Pick<Exercise, 'name' | 'primary' | 'secondary' | 'equip'>): string | null {
  return loadsArea(ex, injuredSetIn(M));
}

/** The area of `s` an exercise loads (its main muscle, a helper or a joint), or null. */
export function loadsArea(
  ex: Pick<Exercise, 'name' | 'primary' | 'secondary' | 'equip'>,
  s: ReadonlySet<string>
): string | null {
  if (!s.size) return null;
  if (s.has(ex.primary)) return ex.primary;
  for (const m of ex.secondary) if (s.has(m)) return m;
  for (const j of exJoints(ex)) if (s.has(j)) return j;
  return null;
}

/* Back from an injury with Ease Back In (V to a lifter, 2026-12-07: back from an injury "it asks you if you want
   to go lighter anywhere or pickup where u left off"): a lift that loads the area does its first session from that day
   lighter, as a Lighter day does, and the session after picks up its targets from before. */
/** The area an exercise eases back from on date `d`: one cleared with Ease Back In that it has not been done since. */
export function easingIn(
  M: Model,
  ex: Pick<Exercise, 'id' | 'name' | 'primary' | 'secondary' | 'equip'>,
  d: string
): string | null {
  for (const e of M.s.ease || []) {
    if (e.on > d || !loadsArea(ex, new Set([e.id]))) continue;
    // Done since, not held by the injury (a session earlier the day it was cleared was still held).
    if (!M.s.sessions.some(x => x.date >= e.on && x.date <= d && x.ex.some(b => b.exId === ex.id && !b.inj)))
      return e.id;
  }
  return null;
}

/** The unit loads are shown and typed in: the lift's when the model is a lift's (liftModelIn), else the app's. */
export const UIn = (M: Model): 'lb' | 'kg' => M.u ?? M.s.settings.unit;

/** The app's unit, the one totals across lifts, bodyweight and the settings are shown in, whatever lift a model is read for. */
export const appUIn = (M: Model): 'lb' | 'kg' => M.s.settings.unit;

/** The unit a lift's loads are marked in: its own when the lifter set one, else the app's. */
export const liftUIn = (M: Model, ex: Pick<Exercise, 'unit'> | null | undefined): 'lb' | 'kg' =>
  (ex && ex.unit) || appUIn(M);

/** The scale as the unit readers take it: a lift whose unit is the one set for weigh-ins (390's Release B). */
export const bodyIn = (M: Model): Pick<Exercise, 'unit'> => ({ unit: M.s.settings.bwUnit });

/** The unit weigh-ins are typed and shown in: the scale's when the lifter set one, else the app's. */
export const bodyUIn = (M: Model): 'lb' | 'kg' => liftUIn(M, bodyIn(M));

/* The app's own readings (totals across lifts, the settings) from any model, a lift's included: the model with no
   lift's unit set, so the unit on screen is the app's again. */
/** The model the app's own numbers are read in: the given one with the unit on screen the app's. */
export function appModelIn(M: Model): Model {
  return M.u === undefined ? M : { ...M, u: undefined };
}

/* A lift's numbers are worked out in its unit: the log as it is, read with the unit on screen set to the lift's, so every
   rule of the engine that reads the unit on screen (steps, racks, plates, the words) reads the lift's without being told.
   The caches are shared, since none holds a number in a unit but the rack's spacing, which is kept by unit. A lift
   marked in a unit is on that unit's equipment whatever the app's unit is, so its unit is set even when it is the
   app's (a bench marked kg at Your gym in lb stays on kg plates when the app is set to kg); a lift with no unit of its
   own follows the app's, read in the app's model whichever lift's model it is asked from. */
/** The model a lift's loads and words are worked out in: the given one with the unit on screen set to the lift's. */
export function liftModelIn(M: Model, ex: Pick<Exercise, 'unit'> | null | undefined): Model {
  const u = ex && ex.unit;
  if (!u) return appModelIn(M);
  return M.u === u ? M : { ...M, u };
}

/* ---------- the machine a lift is on, and its own settings ---------- */

/** One of a lift's sessions with working sets: its id and day, its marks (a new machine begun, the machine it names),
    the machine it is on (machineKeys) and its sets. */
interface LiftKey {
  sid: string;
  date: string;
  nw?: true | undefined;
  named?: string | undefined;
  mk: string;
  sets: readonly DraftSet[];
}

/* Which machine each session of a lift was on, read once for every reader: the index's sessions of a lift
   (logindex.ts IDXIn takes each one's machine from here, its sessions being these in this order), the machine a lift
   is on now and a machine's own unit. A lift's sessions with working sets, oldest first, one for each block of it as
   a session's numbers read it (sameExOnce), each keyed by machineKeys. */
/** Each lift's sessions with working sets, oldest first, each with the machine it is on (above); built once per change. */
export function liftKeysIn(M: Model): Map<string, LiftKey[]> {
  if (M.c._keys) return M.c._keys;
  const out = new Map<string, LiftKey[]>();
  for (const ss of sortedSessionsIn(M))
    for (const b of sameExOnce(ss.ex)) {
      if (!b.sets.some(isWork)) continue;
      const xs = out.get(b.exId) || [];
      out.set(b.exId, xs);
      xs.push({ sid: ss.id, date: ss.date, nw: b.nw, named: b.mc, mk: FIRST_MACHINE, sets: b.sets });
    }
  for (const [id, xs] of out) machineKeys(xs, exStoredIn(M, id));
  M.c._keys = out;
  return out;
}

/* The one rule for which machine a lift is on, read by everything that reads a lift by its machine: its settings
   (EXIn), the sessions its target and readings come from (logindex.ts liftReadIn) and the machine a session is saved
   on (machineToSaveIn). For a reading of the session in progress's day or later, that session decides: the machine
   picked for the lift in it (a block's mc); in an edit, the one the session was saved on; NEW_MACHINE where it marks the
   lift done on a new one (a block's nw); else the one the lift was last done on by its day. Any other reading, of a day
   before it or with no session in progress, takes the one the lift was last done on by the day read (by today with
   none). */
/** The machine lift `exId` is on in a reading of day `T` (today, or the session in progress's day, when none is given; above). */
export function machineInUseIn(M: Model, exId: string, T?: string): string {
  const keys = liftKeysIn(M).get(exId) || [];
  const d = M.s.draft;
  let by = T;
  let skip: string | null = null;
  if (d && (T === undefined || d.date <= T)) {
    const bs = d.ex.filter(b => b.exId === exId);
    const picked = bs.find(b => b.mc)?.mc;
    if (picked) return machineOf(exStoredIn(M, exId), picked);
    const own = d.editingId ? keys.find(x => x.sid === d.editingId) : undefined;
    if (own) return own.mk;
    if (bs.some(b => b.nw)) return NEW_MACHINE;
    by = d.date;
    skip = d.editingId || null;
  }
  // The last session by that day, newest first (keys are oldest first).
  for (let i = keys.length - 1; i >= 0; i--)
    if ((by === undefined || keys[i].date <= by) && keys[i].sid !== skip) return keys[i].mk;
  return FIRST_MACHINE;
}

/** The key of the machine lift `exId` is on in a reading of day `T` (machineInUseIn): a new one's is the session's that adds it (newKeyIn). */
export function machineKeyIn(M: Model, exId: string, T?: string): string | null {
  const k = machineInUseIn(M, exId, T);
  return k === NEW_MACHINE ? newKeyIn(M) : k;
}

/** The key a machine the session in progress adds is kept under until it is saved: an edit's session, else the workout's own id (display.ts newMachineKey). */
function newKeyIn(M: Model): string | null {
  const d = M.s.draft;
  return d ? d.editingId || d.id || null : null;
}

/** The name the lifter gave the machine or equipment the session in progress adds for lift `exId`, or null. */
export function newMachineNameIn(M: Model, exId: string): string | null {
  const k = newKeyIn(M);
  const names = exStoredIn(M, exId).machines;
  return (k && names && names[k]) || null;
}

/* On a lift with a unit picked on any of its machines, a machine's weights are in the unit picked for the lift while it
   was on it (Exercise.machineU), else in the unit its last session's heaviest working set was entered in (G-22, L4-5): a
   machine's kg or lb is the machine's own. */
/** The unit machine `key` of lift `exId` has its weights in (above), or null where it has none picked and no sets. */
function machineUnitIn(M: Model, exId: string, key: string): Unit | null {
  const e = exStoredIn(M, exId);
  const own = e.machineU ? e.machineU[key] : undefined;
  if (own) return own;
  const keys = liftKeysIn(M).get(exId) || [];
  let last: LiftKey | undefined;
  for (let i = keys.length - 1; i >= 0 && !last; i--) if (keys[i].mk === key) last = keys[i];
  if (!last) return null;
  let top: DraftSet | null = null;
  for (const x of last.sets) if (isWork(x) && (!top || (Number(x.w) || 0) > (Number(top.w) || 0))) top = x;
  return (top && top.u) || null;
}

/* A lift as every rule and screen reads it: on a machine, cable or Smith lift with settings of its own machine by
   machine, the lift as the machine it is on now has them, read here rather than copied onto the lift, so whatever the
   path by which a machine comes into use (a pick, a workout begun, a lift added, an edit, a date moved, Undo, another
   phone), every reader sees the same machine and the same settings. Its weights' unit is the machine's (machineUnitIn)
   on a lift with a unit picked on any machine; a lift with none follows its own unit, the app's, on every machine, as
   a free weight does when the app's unit changes. How it is loaded, a stack or plates, is the machine's where one was
   picked for it (Exercise.machineKind), else the lift's own. The record itself, as Edit exercise and the saved log hold
   it, is exStoredIn's. */
/** A lift by id, as on the machine it is on now (above). */
export function EXIn(M: Model, id: string): ExerciseLike {
  const e = exStoredIn(M, id);
  if ((!e.machineU && !e.machineKind) || !onMachines(e)) return e;
  return exOnIn(M, id, machineKeyIn(M, id));
}

/** Lift `id` as machine `key` has its settings (EXIn's rule, for a machine named rather than the one in use), or as stored with no key. */
export function exOnIn(M: Model, id: string, key: string | null): ExerciseLike {
  const e = exStoredIn(M, id);
  if (!key || (!e.machineU && !e.machineKind) || !onMachines(e)) return e;
  let out: ExerciseLike = e;
  if (e.machineU) {
    const u = machineUnitIn(M, id, key);
    if (u && u !== e.unit) out = { ...out, unit: u };
  }
  const kind = e.machineKind ? e.machineKind[key] : undefined;
  if (kind && kindable(e) && kind !== kindOf(e)) out = { ...out, ...kindFields(e, kind) };
  return out;
}

/* An exercise by id as stored, from a map of the log's exercises built once per
   change. No prototype: an exercise id such as "constructor" must not find
   Object's. Object.create(null) is typed any, so the cast names the map it
   becomes. */
/** A lift's record by id, as stored (Edit exercise's settings, the machines' own beside them): the index and anything reading the record itself. */
export function exStoredIn(M: Model, id: string): ExerciseLike {
  if (!M.c.EXMAP) {
    M.c.EXMAP = Object.create(null) as Record<string, Exercise>;
    for (const e of M.s.exercises) M.c.EXMAP[e.id] = e;
  }
  // A lift the log no longer holds (deleted on a build that removed it, or on another phone) counts to no muscle.
  return (
    M.c.EXMAP[id] || {
      id,
      name: 'Deleted exercise',
      primary: '',
      secondary: [],
      equip: 'other',
      bw: false,
      archived: true
    }
  );
}

/* The weight a lift stays at until the lifter changes it (V, 2026-12-26): one rule, set on a lift (Hold the Weight) or for
   every lift at once (Push Me to Progress, off). A lift held is asked for last time's sets again, with nothing to beat;
   its next sets are not moved, and nothing says it shows no gain, falls or is a weak spot. Records count as ever. */
/** Whether the app asks for more at all: Push Me to Progress, on unless turned off in Settings. */
export const pushesIn = (M: Model): boolean => M.s.settings.push !== false;
/** Whether nothing asks lift `id` for more: held by the lifter, or every lift is. */
export const holdsIn = (M: Model, id: string): boolean => !pushesIn(M) || !!exStoredIn(M, id).hold;

/** An exercise's name by id. */
export const exNameIn = (M: Model, id: string): string => exStoredIn(M, id).name;

/* A variation that counts with another lift (Make a Variation) is that lift under another name: a workout or plan holds
   it as the lift (exId) named by the variation (vr), so every reading of the lift reads it and none needs to know. A
   variation whose lift the log no longer holds is a lift of its own. */
/** The lift a pick of exercise `id` is held as, and the variation it is done as when it counts with another (above). */
export function liftOfIn(M: Model, id: string): { exId: string; vr?: string } {
  const of = exStoredIn(M, id).of;
  return of && of !== id && M.s.exercises.some(x => x.id === of) ? { exId: of, vr: id } : { exId: id };
}
/** The name a workout's or a plan's exercise is shown by: the variation it is done as, else its lift's. */
export function itemNameIn(M: Model, x: { exId: string; vr?: string | undefined }): string {
  const v = x.vr ? exStoredIn(M, x.vr) : null;
  return v && v.of === x.exId ? v.name : exNameIn(M, x.exId);
}

/** The routine in use: the one chosen, else the first. */
export function activeRoutineIn(M: Model): Routine {
  return activeOf(M.s.routines, M.s.activeRoutineId);
}
/** The routine in use among `routines`: the one with id `id`, else the first. */
export function activeOf<R extends { id: string }>(routines: readonly R[], id: string): R {
  return routines.find(r => r.id === id) || routines[0];
}

/** Clears every value built from the log, so the next read builds it again. */
export function invalidateIn(M: Model): void {
  // Every cache as it starts, so one added to Caches is dropped with the rest.
  Object.assign(M.c, freshCaches());
}

/** Whether sets past HARD_RIR count as half a set: the setting, and RIR in use. */
export const rirHalfOnIn = (M: Model): boolean => M.s.settings.rirHalf === true && M.s.settings.rirMode !== 'off';

/** The log's sessions in sessCmp order (date, start time, id), a new list each call. */
export function sortedSessionsIn(M: Model): Session[] {
  return [...M.s.sessions].sort(sessCmp);
}

/* ---------- Your gym ----------
   What the gym has: its dumbbells and kettlebells, the plates on hand, and
   the step of its cable and machine stacks. Kept in the unit the gym is
   labelled in (a rack in lb stays in lb after a switch to kg). Nothing set
   means nothing changes: every default below is the step used before.
   Precedence: a step set on the exercise or in the plan, then Your gym, then
   the rack read from logged loads, then 5 lb or 2.5 kg. */
/** The gym set in Settings, or null. */
export function gymOfIn(M: Model): Gym | null {
  const g = M.s.settings.gym;
  if (!g || typeof g !== 'object') return null;
  /* A lift marked in the other unit from Your gym's (liftModelIn) is on equipment marked in its own: Your gym's plates,
     racks and stack are another unit's, so it takes the standard set of its unit (390's Release B). */
  return M.u && g.u !== M.u ? null : g;
}

/* ---------- PROFILE ----------
   An optional short profile: goal, experience, days a week and up to two
   focus muscles. V's answers (2026-10-13): it sets defaults and new plan
   items only; the routine in use changes only through Apply; targets the
   lifter typed stay as typed, and only the app's own targets move. With no
   profile, or with Size, every number is the app's default, because the
   defaults are set for size. */
/** The profile set in Settings, or an empty one. */
export function profIn(M: Model): Profile {
  return M.s.settings.profile || {};
}
