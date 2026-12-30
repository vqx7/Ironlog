/* The shapes of the log's records that the modules read, as normalize()
   writes them. Types only: nothing
   here exists at run time. A function takes the narrowest shape it reads
   (isWork reads a set's warm and reps, nothing else), so a draft row, a saved
   set and a test's literal all fit, and the types claim no more about the data
   than the code does. An optional field may also hold undefined: normalize
   writes some as keys with no value, which JSON then drops. Every shape the
   code reads is here, so that something checks it. */

/** A muscle's key, in MUSCLES order. */
export type MuscleKey =
  | 'chest'
  | 'serratus'
  | 'lats'
  | 'upperBack'
  | 'traps'
  | 'lowerBack'
  | 'frontDelts'
  | 'sideDelts'
  | 'rearDelts'
  | 'rotatorCuff'
  | 'biceps'
  | 'triceps'
  | 'forearms'
  | 'abs'
  | 'obliques'
  | 'neck'
  | 'quads'
  | 'hamstrings'
  | 'glutes'
  | 'adductors'
  | 'abductors'
  | 'calves'
  | 'tibialis';

/** A unit a load is entered and shown in. */
export type Unit = 'kg' | 'lb';

/** How the load number on an exercise reads (loadMode). */
export type LoadMode = 'each' | 'total' | 'side' | 'stack' | 'bw';

/** How a machine or cable lift is loaded: a stack set by a pin, or plates put on it (library.ts kindOf, Exercise.machineKind). */
export type MachineKind = 'stack' | 'plates';

/** How a lift is loaded, as its usual step up is read (library.ts stepKind, units.ts STEPS). */
export type StepKind = 'legs' | 'plates' | 'stack' | 'each' | 'bell' | 'added';

/** An exercise as the log keeps it: the library's built-ins and the lifter's own.
    Optional fields are absent unless set (normalize), so records keep their hash. */
export interface Exercise {
  id: string;
  name: string;
  primary: string;
  secondary: string[];
  equip: string;
  bw: boolean;
  rare: boolean;
  perSide: boolean;
  note: string;
  custom: boolean;
  archived: boolean;
  inc?: number | null | undefined;
  plates?: 'bar' | 'side' | 'sleeve' | 'none' | null | undefined;
  load?: 'each' | 'total' | 'side' | 'stack' | undefined;
  timed?: true | undefined;
  kind?: 'compound' | 'iso' | undefined;
  assist?: true | undefined;
  bwf?: number | undefined;
  maxLoad?: number | undefined;
  barKg?: number | undefined;
  goal?: LiftGoal | undefined;
  /** The unit this lift's equipment is marked in, when the lifter set it on the lift; absent, the app's unit. */
  unit?: 'kg' | 'lb' | undefined;
  /** The names the lifter gave the machines this lift was done on, by each machine's key (machineKeys); absent until one is named. */
  machines?: Record<string, string> | undefined;
  /** The units the lift's step, heaviest load, bar and goal were entered in; absent with the number. Last, where a build
      before them keeps the unknown fields (a goal's unit beside the goal, which such a build rebuilds from its load and
      reps alone). */
  incU?: Unit | undefined;
  maxLoadU?: Unit | undefined;
  barU?: Unit | undefined;
  goalU?: Unit | undefined;
  /** The unit each of the lift's machines has its weights in, by the machine's key, as the lifter picked it while the
      lift was on that machine (the unit sheet); absent until one is picked. Last, after the units above. */
  machineU?: Record<string, Unit> | undefined;
  /** The equipment a lift the library refiled is set to is the lifter's pick, though it is the library's old one (library.ts LIB_EQUIP_BEFORE). */
  equipOwn?: true | undefined;
  /** How each of the lift's machines is set (seat 4, wide handle), by the machine's key, as the lifter typed it; absent
      until one is typed. Last, where a build before it keeps the fields it does not know. */
  machineSet?: Record<string, string> | undefined;
  /** Whether each of the lift's machines is loaded with a stack or plates, by the machine's key, where one was picked
      for it while the lift was on it (the unit sheet) and differs from the lift's own; absent until one is. Last, where
      a build before it keeps the fields it does not know. Read by model.ts EXIn, never copied onto the lift. */
  machineKind?: Record<string, MachineKind> | undefined;
  /** A variation that counts with another lift (Make a Variation): that lift's id. Its workouts are saved as that lift
      (exId) named by this one (vr), so they are that lift's history, targets and PRs. Last, where a build before it
      keeps the fields it does not know. */
  of?: string | undefined;
  /** A variation of its own (Make a Variation, Separate): the lift it was made from, whose last workout gives its first
      load as a guess. Last. */
  from?: string | undefined;
  /** Hold the Weight: the lift is asked for last time's sets again and nothing asks it for more (model.ts holdsIn), on every
      day and routine; absent unless set. Last, where a build before it keeps the fields it does not know. */
  hold?: true | undefined;
  /** The lift's machines the lifter said are one (Join): each joined machine's key, with the key of the one it counts as
      (model.ts machineOf). No workout changes. Last, where a build before it keeps the fields it does not know. */
  machineIs?: Record<string, string> | undefined;
  /** The training max (kg, a load: less the body weight where the lift moves it) every percent of its plans is of, as typed or filled in, the unit it was in and the day; what the rounds done since made of it is read from the log (planmax.ts). */
  pmax?: number | undefined;
  pmaxU?: Unit | undefined;
  pmaxOn?: string | undefined;
  /** How far the training max goes up after a good round (kg), as typed in `pmaxU`; absent, about 2.5%. */
  pmaxBy?: number | undefined;
  /** The share its load goes up by, in percent ("Load Jump %"), on every day; absent until typed, when its plan's days say it (loadsteps.ts jumpOfIn). */
  jump?: number | undefined;
  /** The goals reached and since replaced or removed, oldest first (GoalMet); absent until there is one. Last. */
  goalsMet?: GoalMet[] | undefined;
}

/** One line of a lift's plan: `n` sets of `lo` to `hi` reps. Where its load comes from (formulas.ts `sourceOf`): `off`, a
    share under the heaviest line's (0.1 is 10% lighter); `pc`, a share of the lift's training max; neither, its own reps.
    `top` marks the heaviest line, where the fewest reps wouldn't say it; `out`, that its last set is an all-out one;
    `rest` its rest in seconds, absent where it is the lift's. */
export interface SetLine {
  n: number;
  lo: number;
  hi: number;
  out?: true | undefined;
  top?: true | undefined;
  off?: number | undefined;
  pc?: number | undefined;
  rest?: number | undefined;
}
/** What one line of a lift was, on a workout's exercise: its marks (SetLine's), and what the plan made of them that day.
    `i`, its place after the lift's first line, absent on the first; `wk`, the week of the plan it is, of how many;
    `max`, the training max its percent was taken of (kg); `at`, the load the plan asked (kg) where it takes a share of
    another's, or in a lighter week, so its sets say nothing of a number of their own (what was asked once a set that day
    fell short is not kept: it is lighter); `held`, that the app itself asked it lighter that day, after a set that fell
    short; `find`, that it is the workout that finds the lift's training max; `less`, how much lighter its week was; `all`, on a lift of several lines, weeks or percentages, the
    sets the lift had that day over all its lines, and how many of them all-out, since a line left out is not saved. */
export interface LineMark extends Pick<SetLine, 'out' | 'top' | 'off' | 'pc'> {
  i?: number | undefined;
  wk?: [number, number] | undefined;
  all?: [number, number] | undefined;
  max?: number | undefined;
  at?: number | undefined;
  held?: true | undefined;
  find?: true | undefined;
  less?: number | undefined;
}
/** What filled a lift's lines in (lines.ts `fillStyle`). */
export type SetStyle = 'heavy' | 'pyramid' | '531';
/** One week of a lift's plan: its lines, and how much lighter all of them are in a lighter one (0.2 is 20%). */
export interface PlanWeek {
  lines: SetLine[];
  off?: number | undefined;
}
/** A lift's plan where it is more than one line of sets the same: its weeks, done in turn (one week, the same every
    time), and the lines done after every week's own. `by`, the style that filled it in, absent once a line or a week
    was added or taken out. */
export interface SetPlan {
  weeks: PlanWeek[];
  every?: SetLine[] | undefined;
  by?: SetStyle | undefined;
}

/** A routine day's exercise: the plan for it. */
export interface PlanItem {
  uid: string;
  exId: string;
  sets: number;
  repMin: number;
  repMax: number;
  rir: number;
  rest: number;
  inc: number;
  ss: string | null;
  jump?: number | undefined;
  /** On a fixed-weekday routine, in the day's second workout; absent for the first. */
  pm?: true | undefined;
  /** Planned as a variation that counts with this lift (Exercise.of): the variation's id, which names it; absent otherwise. */
  vr?: string | undefined;
  /** Its last set is an all-out one, on a lift of one line of sets; absent otherwise. */
  out?: true | undefined;
  /** Its lines of sets and its weeks, where it is more than `sets` of `repMin` to `repMax`, which are kept as they were. */
  sp?: SetPlan | undefined;
}

/** The parts of a plan the engine reads: of one line of it, where it has more. `day`, the day of the routine it is planned on, absent off one: the same lift on another day may be another weight (formulas.ts sameAsked). `full`, its sets on an ordinary day, where `sets` are a deload's or a lighter day's fewer. A day's item is not one (`uid`): routines.ts `planOn` makes it one, and says its day. */
export type Plan = Omit<PlanItem, 'uid' | 'exId' | 'ss'> &
  Partial<Pick<PlanItem, 'ss'>> & { uid?: undefined; day?: string | null | undefined; full?: number | undefined };

/** A routine's day: the plan for each of its exercises, in order, and whether it is a rest day. */
export interface Day {
  id: string;
  name: string;
  rest: boolean;
  items: PlanItem[];
  /** The name of the day's second workout, when the lifter gave one; absent otherwise. */
  pmName?: string | undefined;
}

/** A routine: its days, one per weekday (weekly) or repeating in order (cycle). */
export interface Routine {
  id: string;
  name: string;
  schedule: 'weekly' | 'cycle';
  days: Day[];
}

/** A RIR as typed: a number, a numeric string, or blank. */
export type Rir = number | string | null | undefined;

/** A RIR check (a calibration set): taken to failure from `at` reps, with
    `pred` the reps in reserve the lifter called there (cleanCal). */
interface RirCheck {
  at: number;
  pred: number;
}

/** One logged set. `w` is its load in kilograms, exact (below 0 only on an assisted lift), and `u` the unit
    it was entered in, absent when the load is 0 or an old set's number said none;
    `rir` what was called, null when left blank; `rid` the row's own id, kept
    from the workout in progress (absent on sets saved before r56.1), so
    a workout finished on one phone and ticked further on another joins row by row. */
export interface LoggedSet {
  w: number;
  r: number;
  rir: number | null;
  warm: boolean;
  drop: boolean;
  cal?: RirCheck | undefined;
  rid?: string | undefined;
  /** What the app asked of the set as it was ticked at the gym (V 2026-11-12): its load (kg) and reps, either null
      when none was asked; absent on a warm-up, a drop set, a RIR check, a set typed in afterwards and a set saved
      before 2.61. Kept after the rest, where a build before it keeps the unknown field. */
  sg?: Asked | undefined;
  /** The unit `w` was entered in; last, where a build before it keeps the unknown field. Saved only where the number
      does not give it (merge.ts storedJson); read with it always (normalize.ts unitField). */
  u?: Unit | undefined;
  /** Partials done after its full reps. A set of partials alone has 0 reps. */
  pt?: number | undefined;
  /** The reps of each side, left first, where they differ on a lift done one side at a time: `r` is the weaker side's. */
  lr?: Sides | undefined;
}
/** The reps of a set's two sides, left first. */
export type Sides = [number, number];

/** A set's load and reps as the app asked them (LoggedSet's sg). */
export type Asked = [number | null, number | null];

/** What a workout asked of a lift, as its target line said it: `r` reps at load `w`, over its first `n` sets in total
    (`reps`) or in each of them (`load`). Judged by judge.ts alone. `to`, when the load was taken down to build back up:
    the load to get back to. */
export interface Goal {
  kind: 'load' | 'reps';
  w: number;
  r: number;
  n: number;
  to?: number | undefined;
}

/** A warm-up of a lift not logged in a workout, kept for its next: left unchecked, or no lighter than that day's first set. */
export interface WarmUp {
  w: number;
  /** Its reps, absent where none were known. */
  r?: number | undefined;
  u?: Unit | undefined;
}

/** One exercise in a saved session: its sets, the planned range at the time
    (null on sessions logged before ranges were kept), and whether it was made
    lighter mid-session, and the injury it was held for (`inj`, a muscle
    or a joint: its load capped and no target while that was flagged).
    `cut` marked it trimmed on builds r24 to r53; it is neither written nor
    read now (V's one rule reads the log), and sessions saved then keep it.
    `ps` is the sets its routine's plan gave it when saved: on
    a session saved on a day of a routine with the lift in it, absent on the
    rest, on an edit's new exercises and on sessions saved before r58.
    `nw` marks it done at a new machine or gym: the lift starts
    over from this session (a machine of its own, machineKeys), absent unless
    marked. `mc` names the machine it was done on (a machine lift's key,
    machineKeys), `kp` marking a name the app kept rather than the lifter gave
    (machines.ts, the only code that writes either); absent when none. */
export interface SessionEx {
  exId: string;
  note: string;
  rr: [number, number] | null;
  cut?: true | undefined;
  light?: true | undefined;
  inj?: string | undefined;
  sets: LoggedSet[];
  ps?: number | undefined;
  nw?: true | undefined;
  mc?: string | undefined;
  kp?: true | undefined;
  /** The pictures on this exercise's note, by id; their bytes are kept on the phone that took them (pics.ts). Absent when none. */
  pics?: string[] | undefined;
  /** Done as a variation that counts with this lift (Exercise.of): the variation's id, which names it; absent otherwise. */
  vr?: string | undefined;
  /** What it was asked to beat that day (goalOf); absent when nothing was (a deload, a lighter day, a first session, an injury) and on workouts saved before it was kept. */
  goal?: Goal | undefined;
  /** Which line of the lift's plan it was; absent on a lift planned as one line of plain sets. A lift's lines are saved one after another, each an exercise of its own, so a build before them reads the lift as done twice. */
  ln?: LineMark | undefined;
  /** Its warm-ups not logged that day, back with the logged ones the next time; absent with none. */
  wu?: WarmUp[] | undefined;
}

/** A saved session (cleanSess in the storage part). `t` is when it started,
    which orders two sessions on one day; `chk` the check-in's answers;
    `pw` the sessions a week its routine planned when it was saved (pwOf). */
export interface Session {
  id: string;
  date: string;
  dayIdx: number;
  dayId: string | null;
  durMin: number | null;
  dayName: string;
  routineId: string;
  notes: string;
  /** Made by Load demo data. Finish, a workout typed in afterwards and normalize all write it; absent on one saved by an older build until the next open. */
  demo?: boolean;
  deload: boolean;
  light: boolean;
  free?: true | undefined;
  chk?: Record<string, number> | undefined;
  ex: SessionEx[];
  t?: number | undefined;
  pw?: number | undefined;
  /** The pictures on the workout's notes, by id; absent when none. */
  pics?: string[] | undefined;
  /** Started as its day's second workout on a fixed-weekday routine; absent for the first. */
  part?: 2 | undefined;
}

/** A weigh-in, in kg. */
export interface Bodyweight {
  id: string;
  date: string;
  kg: number;
  demo: boolean;
}

/** A cardio or mobility entry (cleanCardio): its minutes, and where it sat
    against the lifting (`when`: before, after, or alone). */
export interface CardioEntry {
  id: string;
  date: string;
  kind: string;
  min: number;
  hr: number | null;
  when: string;
  note: string;
  demo: boolean;
  dist?: number | undefined;
}

/** A tape entry, in cm: the sites MEAS lists (library.ts), each absent unless measured. */
export interface Measurement {
  id: string;
  date: string;
  demo: boolean;
  arm?: number | undefined;
  forearm?: number | undefined;
  chest?: number | undefined;
  waist?: number | undefined;
  thigh?: number | undefined;
  calf?: number | undefined;
  neck?: number | undefined;
}

/** A lift's goal: a load (added load on a bodyweight lift) for a number of reps, and the day it was set, from which a
    set can reach it (rewards.ts); a goal set before that day was kept has none, and any set reaches it. */
export interface LiftGoal {
  w: number;
  r: number;
  on?: string | undefined;
}
/** A goal reached and since replaced or removed, kept so that what it earned stays (rewards.ts): its load, reps, the
    unit it was set in and the day it was set. The day it was reached is read from the log each time. */
export interface GoalMet {
  w: number;
  r: number;
  u?: Unit | undefined;
  on: string;
}

/** An injury the lifter flagged: a muscle or a joint (`m`), since `date` ('' when a damaged save had none: normalize.ts). */
export interface Injury {
  id: string;
  m: string;
  note: string;
  date: string;
  /** The day Today asks how to come back, after a length picked when it was flagged; absent until cleared. */
  ask?: string | undefined;
  /** The day it was cleared: absent while it is looked after. Kept after, so the weeks it covered stay known and a
      streak does not fall the day the lifter heals (weeks.ts weekDoneIn); nothing else reads a cleared one. */
  to?: string | undefined;
}

/** Days off the plan or done lighter, from `from` to `to`, both included (breaks.ts). Its id is its first day, as a day
    is in one span at most. */
export interface BreakSpan {
  id: string;
  k: 'deload' | 'rest';
  from: string;
  to: string;
}

/** A workout of the routine `r` skipped: its day `day` (and its second workout, `part` 2) on a fixed-weekday routine's
    week of `on`, or done on a cycle's turn on `on` (breaks.ts). Its id names the day, the routine and the workout, so
    one workout skipped is one record on every phone. */
export interface BreakSkip {
  id: string;
  k: 'skip';
  on: string;
  r: string;
  day: string;
  part?: 2 | undefined;
  /** When it was skipped (ms), so a cycle orders it among the day's sessions. */
  t: number;
}

/** A break the lifter set: a span of days, or a workout skipped. */
export type Break = BreakSpan | BreakSkip;

/** An area cleared with Ease Back In: the lifts that load it (its id, a muscle or a joint, one record an area) do their
    first session from `on` lighter. */
export interface Ease {
  id: string;
  on: string;
}

/** The plan a week ended with, kept when the lifter changes the plan during it (its id is the week's first day as the
    lifter's week then began; a week reads the record whose middle day it holds, weeks.ts): the routine in use (`r`, ''
    in Freestyle) and the workouts it planned a week (`n`). */
export interface WeekPlan {
  id: string;
  r: string;
  n: number;
}

/** A dumbbell rack as typed in Settings, in the gym's unit. */
export interface DbRack {
  lo: number;
  hi: number;
  st: number;
  fine?: number;
  fineTo?: number;
}

/** A saved gym, in the unit it is labelled in. */
export interface Gym {
  u: 'lb' | 'kg';
  db?: DbRack;
  kb?: number[];
  plates?: number[];
  stack?: number;
}

/** A saved profile as normalize() keeps it. */
export interface Profile {
  goal?: string;
  exp?: string;
  days?: number;
  focus?: string[];
}

/** The settings the engine and the analytics read, as normalize() keeps them:
    a field absent unless set is optional. */
interface EngineSettings {
  unit: 'lb' | 'kg';
  rirMode: 'on' | 'off' | 'cal';
  rirHalf?: true | undefined;
  // The effort scale the engine's sentences are worded in.
  rirScale?: 'half' | 'rpe' | undefined;
  gym?: Gym | undefined;
  barKg: number | null;
  /** The unit the bar's weight was entered in, absent with it. */
  barU?: Unit | undefined;
  profile?: Profile | undefined;
  // Each muscle's least and most hard sets a week as the lifter typed them, else its usual range (targets.ts reads which).
  bands: Record<MuscleKey, [number, number]>;
  // The muscles the lifter gave a target of their own, in muscle order; absent when none.
  ownTargets?: MuscleKey[] | undefined;
  // The unit the lifter's scale is marked in, when set apart from the app's (390's Release B); absent, the app's.
  bwUnit?: 'kg' | 'lb' | undefined;
  priorities: MuscleKey[];
  // The lifter's goal for their bodyweight, percent a week: under 0 is losing on purpose (coach.ts lighterOfferIn).
  bwGoalPct: number | null;
  todayStart?: 'free' | undefined;
  /** The weekday the lifter's week starts on, 1 Tuesday to 6 Sunday; absent is Monday (model.ts weekFromIn). */
  weekFrom?: 1 | 2 | 3 | 4 | 5 | 6 | undefined;
  /** Weeks a block runs on Stats' This block vs last: 'auto' ends one at a lighter, rest or missed week; absent is BLOCK_WEEKS_DEFAULT. */
  blockWeeks?: 'auto' | 4 | 5 | 8 | undefined;
  /** Push Me to Progress turned off: every lift is held (model.ts holdsIn), and the coach asks for nothing. Absent, on. */
  push?: false | undefined;
  /** "Mark All Done Fills In": 'mine', the sets left show the last set done, its load and reps, in gray ("My Last Set"); absent, what the app suggests. */
  fillFrom?: 'mine' | undefined;
}

/** Every setting as normalize() keeps it: the engine's, and the rest
    the screens and the storage read. A field absent unless set is optional;
    the rest are always written. A setting a newer build saved is kept beside
    these at run time (keepExtra does not run on the settings; normalize
    spreads them), unread by this build. */
export interface Settings extends EngineSettings {
  theme: 'system' | 'dark' | 'light';
  timerMode: 'auto' | 'manual' | 'off';
  timerSound: boolean;
  timerCompact: boolean;
  autoDone: boolean;
  accent?: 'blue' | 'volt' | 'ember' | 'pink' | 'violet' | 'cyan' | 'red' | undefined;
  /** A whole palette in place of Standard's (V, 2026-11-21): absent is Standard, so logs without one read as before. A name this build
      does not draw is a newer build's: kept as it is, and Standard drawn (layout.ts styleNow). */
  style?: string | undefined;
  rirAsk?: true | undefined;
  /** History lists what the app asked of each set under what was done (391): absent, off, unless turned on. */
  askedShow?: true | undefined;
  autoAdj?: false | undefined;
  bwEvery?: 0 | 7 | 30 | undefined;
  /** Fill In Suggested Loads, a switch now gone: nothing reads it, and a log that has it keeps it for the older builds that do. */
  loadFill?: 'fill' | undefined;
  userName?: string | undefined;
  homeFolded: string[];
  secOrder: Record<string, string[]>;
  folds: string[];
  wakeLock: boolean;
  smallPlates?: true | undefined;
  hidden: string[];
  /** The layout (secOrder, hidden) is the lifter's own as it stands, set the first time they lay out anything in 3.1 or later; absent, what older builds put there unasked is looked past (layout.ts layoutOf). */
  lay?: 1 | undefined;
  onboarded: boolean;
  calSnooze: string | null;
  tidyV: 0 | 1;
  heightCm: number | null;
  timeBudget: number | null;
  dashFolded: string[];
  lastExport: string | null;
  removedLib: string[];
}

/** The log as the engine and the analytics read it: these fields and no
    others, so the type checker refuses a read of any other. */
export interface EngineState {
  sessions: Session[];
  exercises: Exercise[];
  routines: Routine[];
  activeRoutineId: string;
  bodyweights: Bodyweight[];
  cardio: CardioEntry[];
  injuries: Injury[];
  /** Rest and deload days, and workouts skipped; absent when none. */
  breaks?: Break[] | undefined;
  /** Areas cleared with Ease Back In, each read until the lifts that load it are done again; absent when none. */
  ease?: Ease[] | undefined;
  /** The plans weeks ended with, where the lifter changed it during the week; absent when none. */
  weekPlans?: WeekPlan[] | undefined;
  deloadWeek: string | null;
  settings: EngineSettings;
  /** The session in progress as the rules read it (OpenWorkout); absent or null with none. */
  draft?: OpenWorkout | null | undefined;
}

/** A row of a workout not yet saved, as its effort is read (setread.ts): the reps as typed, the effort called, its
    marks, and whether it is ticked, which is what Finish saves. */
export interface OpenSet {
  r: number | string | null;
  rir?: Rir;
  cal?: RirCheck | null | undefined;
  done?: boolean | undefined;
  warm?: boolean | undefined;
  drop?: boolean | undefined;
}

/** A workout not yet saved as the rules read it: its id, which its saved copy keeps; its day and that day's name; the saved session it is
    an edit of (its saved version is no earlier session of itself); and each lift's rows, with the lifts it
    marks as done at a new machine or gym (liftReadIn). */
export interface OpenWorkout {
  id?: string | undefined;
  date: string;
  dayName?: string | undefined;
  editingId?: string | null | undefined;
  ex: readonly {
    exId: string;
    nw?: true | undefined;
    mc?: string | undefined;
    light?: boolean | undefined;
    sets: readonly OpenSet[];
  }[];
}

/** One set as the analytics read it (a point in IDX's byEx): the load as typed,
    the reps, and `load`, the total moved where it differs (a bodyweight share added). */
export interface Point {
  w: number;
  r: number;
  load?: number | null | undefined;
}

/** What kind of movement a lift is: `ext` straightens the elbow or the knee, `hip` moves the hip alone, `grip` is wrist
    and grip work, `calf` moves the ankle. */
export type Movement =
  | 'press'
  | 'fly'
  | 'raise'
  | 'rearfly'
  | 'pullover'
  | 'vpull'
  | 'row'
  | 'shrug'
  | 'ext'
  | 'curl'
  | 'squat'
  | 'hinge'
  | 'hip'
  | 'calf'
  | 'core'
  | 'neck'
  | 'rotation'
  | 'grip';
/** A joint a lifter can flag as sore. */
type Joint = 'knee' | 'hip' | 'shoulder' | 'elbow' | 'wrist';

/** The library's row for one exercise: id, name, primary muscle, helper muscles
    (space separated), equipment, flags (b bodyweight, r less common, s per side,
    t timed, a assisted) and a note. */
export type LibRow = readonly [
  id: string,
  name: string,
  primary: MuscleKey,
  secondary: string,
  equip: string,
  flags: string,
  note: string,
  movement: Movement,
  joints: '' | Joint | `${Joint} ${Joint}` | `${Joint} ${Joint} ${Joint}`
];

/** A set in the session in progress: the load as typed (null until typed or
    taken from the grey load), the reps as typed (text while being typed),
    what was called, its marks, and its own id (`rid`), so two
    phones' copies of one workout are merged row by row; a row an older build
    made has none and is matched by its place. */
export interface DraftSet {
  w: number | null;
  r: number | string | null;
  rir?: number | string | null | undefined;
  done?: boolean | undefined;
  warm?: boolean | undefined;
  drop?: boolean | undefined;
  cal?: RirCheck | null | undefined;
  rid?: string | undefined;
  /** What the app asked of the set as it was ticked (LoggedSet's sg), absent until then. */
  sg?: Asked | undefined;
  /** The load (kg) Keep put the sets under this one at, until one of them has a load of its own; never saved. */
  nx?: number | undefined;
  /** The load (kg) the app put in the row, a warm-up's, a drop set's or a ticked set's gray one; null once the lifter
      typed one, or emptied it. The row's load is the app's while it is still this one (appMade). Absent on a row nothing
      was put in. Never saved. */
  ap?: number | null | undefined;
  /** The unit `w` was entered in (LoggedSet's u), absent with no load; last, as there. */
  u?: Unit | undefined;
  /** The reps of a warm-up brought back from last time, its gray number; absent on any other row. */
  wr?: number | undefined;
  /** Its partials and its two sides' reps (LoggedSet). */
  pt?: number | undefined;
  lr?: Sides | undefined;
}

/** One entry of the error log Settings can copy: when, the area, the message, the build, and the first lines of the stack. */
export interface LogEntry {
  t: string;
  a: string;
  m: string;
  v: string;
  s?: string | undefined;
  /** How many times it came in a row, when more than once; the time is the last one's. */
  n?: number | undefined;
}

/** The target a block was given when the session started (cleanTgt keeps its numbers). */
export interface Target {
  kind: 'load' | 'reps';
  w?: number | null | undefined;
  repMin?: number | null | undefined;
  total?: number | null | undefined;
  n?: number | null | undefined;
  rs?: number[] | undefined;
  prevBest?: number | null | undefined;
  /** The load to build back to, after about 10% off (Goal's `to`). */
  to?: number | undefined;
  /** The reps to expect of each set at a load that gives fewer than the plan's at first (in gray on a rep range; a plan of one number shows that number). */
  r?: number | undefined;
  /** The reps asked of each set where they are one more than last time's (nextload.ts oneMore); absent otherwise. */
  more?: readonly number[] | undefined;
}

/** A load in kg and the unit it was entered in, null with none stored. */
export type LoadIn = readonly [number, Unit | null];

/** Last time's sets as a workout shows them: each as said ("260×6"), for the Last column, with their reps and their day,
    and whether some of that day's are not among them. */
export interface LastSets {
  prev?: string[] | undefined;
  prevR?: number[] | undefined;
  /** The load of each, with the unit it was entered in. */
  prevL?: LoadIn[] | undefined;
  prevOn?: string | undefined;
  prevOff?: true | undefined;
}

/** A target beside its load: the number to reach, then what it is of ("18+", "total reps"). */
export type Need = readonly [string, string];

/** One exercise in the session in progress: its plan, its rows, the target
    and suggestion it started with, an adjustment made mid-session,
    last time's sets for the Last column, and, for one added on a
    lighter day or in a deload with its sets halved, the count before
    (`full`), for Finish's offer to the routine. `cut` marked it
    trimmed on builds up to r53, and is neither written nor read now. An edit
    from History keeps the saved range (`keepRR`); an exercise held for an
    injury carries its key (`inj`). */
export interface DraftBlock extends LastSets {
  /** Its warm-ups not on the screen today, being no lighter than its first set, or let go with its sets left; kept for next time. */
  wk?: WarmUp[] | undefined;
  /** The exercise's own id in this session, which a move or a merge keeps; absent on a session begun on a build before r46. */
  bid?: string | undefined;
  exId: string;
  /** What it is done for: the sets, rest, superset, range, effort and load step a routine item or the lift's default gave it; normalize writes every one but the jump (a superset's letter key, or null). */
  plan: {
    sets: number;
    rest: number;
    ss: string | null;
    repMin: number;
    repMax: number;
    rir: number;
    inc: number;
    jump?: number | undefined;
    /** The routine's day it was planned on: a lift asked for the same reps in other sets on another day has a number of its own (Plan's `day`). */
    day?: string | undefined;
  };
  sets: DraftSet[];
  light?: boolean | undefined;
  keepRR?: [number, number] | null | undefined;
  inj?: string | null | undefined;
  note?: string | undefined;
  rr?: [number, number] | null | undefined;
  cut?: boolean | undefined;
  full?: number | undefined;
  tgt?: Target | null | undefined;
  target?: string | undefined;
  /** What stands over the strip's number where it is no target (Suggestion's `head`). */
  head?: string | undefined;
  /** The same target in the fewest words, for the strip. */
  need?: Need | undefined;
  /** The next sets adjusted from a set: at the row it came from, whose id (`rid`) keeps it on that row when rows are added above; the load they take and the one they had, the reps the estimate expects there, up or down, and why. */
  adj?: NextSetsAdj | null | undefined;
  /** Keep as it was: no adjustment for this exercise for the rest of the session. */
  adjOff?: boolean | undefined;
  /** "Same as Last Time": its sets left show last time's in gray, load and reps, in place of today's ask. */
  same?: true | undefined;
  sw?: number | null | undefined;
  last?: string | undefined;
  /** The suggestion's words, shown under the exercise when it has no target. */
  hint?: string | undefined;
  /** Why its target is what it is, where the card says it under the target and not behind the target's i. */
  reason?: string | undefined;
  /** The suggestion's short line, said instead of hint once an earlier lift in the session said its kind. */
  hintAgain?: string | undefined;
  /** Last time's reps per working set, the grey reps. */
  lastR?: (number | null)[] | undefined;
  /** The load those reps are for (Ask's lastW); absent in a workout an older build began. */
  lastW?: number | undefined;
  /** The easier way the suggestion offers, when it offers one. */
  easier?: string | null | undefined;
  /** The date of the full session the target came from, when the last was not one. */
  basis?: string | undefined;
  /** The note left on this lift last time, shown until one is written today. */
  lastNote?: { date: string; text: string } | null | undefined;
  /** The exercise it was swapped from, for Finish's offer to the routine. */
  swappedFrom?: string | null | undefined;
  /** Done at a new machine or gym: every block of the lift in the session carries it, its suggestion read as a first session's; absent unless marked. */
  nw?: true | undefined;
  /** The machine picked for the lift in this session (a key, machineKeys), on every block of it; absent until one is picked. */
  mc?: string | undefined;
  /** In an edit, the session's machine name was one the app kept (SessionEx.kp): it stays so unless a machine is picked. */
  kp?: true | undefined;
  /** The pictures on this exercise's note, by id, carried to the saved exercise by Finish; absent when none. */
  pics?: string[] | undefined;
  /** Done as a variation that counts with this lift (Exercise.of): the variation's id, which names it; absent otherwise. */
  vr?: string | undefined;
  /** Which line of the lift's plan it is (SessionEx's `ln`): the lines after the first are drawn on the first one's card. */
  ln?: LineMark | undefined;
}

/** The next sets adjusted from a ticked set: see DraftBlock's `adj`. */
export interface NextSetsAdj {
  at: number;
  w: number;
  from: number;
  r: number;
  up: boolean;
  why: string;
  rid?: string | undefined;
}
