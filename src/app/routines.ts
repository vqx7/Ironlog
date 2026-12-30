/* Routines as data: the weekday names, the default plan for an exercise, and
   the ready-made routines with the function that copies one; a lift's plan in a routine, and
   a routine's planned sets. Which routine a lifter starts on stays with the
   app's state, and what reads the analytics, a lift's plan from its own
   sessions and Finish's offer to change the routine, is in plans.ts. */

import type { Day, Plan, PlanItem, Profile, Routine, SetLine, SetPlan, WeekPlan } from './types';
import type { ExerciseLike, Model } from './model';
import { addDays, uid, WEEK_DAYS, LETTERS, numWord, upFirst } from './util';
import { STEP_LB } from './units';
import { EXIn, activeOf, activeRoutineIn, profIn, rirHalfOnIn } from './model';
import { isCompound, libExercises, profHeavy } from './library';
import { HARD_RIR, RIR_CALL_TOP, HALF_SET, HELPER_CREDIT, lighterSets } from './formulas';
import { isMain } from './setkinds';

/** A plan item as a routine is first made: normalize() adds its superset
    link (null) when the routine is saved. */
type NewItem = Omit<PlanItem, 'ss' | 'jump'>;

/** A routine as first made, before normalize() completes its items. */
export type NewRoutine = Omit<Routine, 'days'> & { days: (Omit<Day, 'items'> & { items: NewItem[] })[] };

/** A ready-made routine's exercise: the plan without ids, which a copy gets. */
type TemplateItem = Pick<PlanItem, 'exId' | 'sets' | 'repMin' | 'repMax' | 'rir' | 'rest'>;
interface TemplateDay {
  name: string;
  items: TemplateItem[];
  rest?: boolean;
}

/** A ready-made routine: its name, its lines, and its days. */
type Template = { key: string; name: string; who: string; hidden?: boolean; days: TemplateDay[] };

/** The weekday names, Monday first, in the order a weekly routine's days are kept. */
export const DAYS: readonly string[] = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
/** The days' short names in the order of a week that starts on weekday `from` (Monday 0), for columns that start there. */
export const daysFrom = (from: number): string[] => DAYS.map((_, i) => DAYS[(from + i) % DAYS.length] ?? '');

/** The most days a routine can have. */
export const MAX_DAYS = 14;

/* A lift's load step is the lift's own (its exercise's `inc`), set by any of its three editors (the session's Load step,
   the exercise editor, Plan) through one rule: the number typed, 0 included, a fixed load the engine moves by reps
   (the Guide, Load steps). An older build drops a step of 0 from a lift but keeps one on a plan item, where it
   read the plan's, so 0 is put on each of the lift's items too, and a step other than 0 takes a 0 left on them back
   to the plan's own default: a fixed load set once is fixed on every day and routine, and no 0 left on a day comes
   back when the lift's step is cleared. */
/** A lift's plan items, in every routine. */
export const itemsOf = (routines: readonly Routine[], exId: string): PlanItem[] =>
  routines.flatMap(r => r.days.flatMap(d => d.items.filter(it => it.exId === exId)));
/** Puts a lift's step on its plans, as the rule above has it (`inc` 0, other, or null cleared). */
export function stepOnPlans(plans: readonly { inc: number }[], inc: number | null): void {
  for (const p of plans)
    if (inc === 0) p.inc = 0;
    else if (p.inc === 0) p.inc = DEFAULT_PLAN.inc;
}

/** A routine day's label: the weekday on a weekly schedule, else its place in the cycle. */
export function dayLabel(R: Pick<Routine, 'schedule'> | null | undefined, i: number): string {
  return R && R.schedule === 'weekly' ? DAYS[i] : `Day ${i + 1}`;
}

/* A fixed-weekday routine's day can hold a second workout (V, 2026-10-30, "fixed-weekday routines should
   allow a second workout on a day"): the items marked pm are that workout, the rest the first. A day keeps one
   id, so every session of it, either workout, is a session of that day; the session records which (part). A
   build before r68 keeps the marks and shows the day as one workout. */
/** The workouts a day holds, in order: 1 for its first, 2 for its second; none for a rest day or an empty one. */
export function dayParts(d: { rest?: boolean | undefined; items: readonly { pm?: true | undefined }[] }): (1 | 2)[] {
  if (d.rest) return [];
  const out: (1 | 2)[] = [];
  if (d.items.some(it => !it.pm)) out.push(1);
  if (d.items.some(it => it.pm)) out.push(2);
  return out;
}
/** The name of a day's second workout: the one given, else the day's with a 2. */
export function pmNameOf(d: Pick<Day, 'name' | 'pmName'>): string {
  return d.pmName || `${d.name} 2`;
}
/** One of a day's workouts as a day of its own (its items, the second's name), to show, time and start. */
export function dayWorkout(d: Day, part: 1 | 2): Day {
  if (part === 2) return { id: d.id, name: pmNameOf(d), rest: false, items: d.items.filter(it => it.pm) };
  return d.items.some(it => it.pm) ? { ...d, items: d.items.filter(it => !it.pm) } : d;
}
/** Which of its day's workouts a session was: its second when it says so, else its first. */
export function partOf(s: { part?: 2 | undefined }): 1 | 2 {
  return s.part === 2 ? 2 : 1;
}

/** The plan an exercise gets when nothing else sets one: 3 sets of 8 to 12 at
    1 in reserve (a convention: CLAUDE.md, Evidence base, Target RIR of 1),
    90 s rest (Singer 2024 found no difference in growth past 90 s), and the
    default load step (5 lb, read as 2.5 kg by a lifter in kg; STEP_LB). */
export const DEFAULT_PLAN: Readonly<Plan> = { sets: 3, repMin: 8, repMax: 12, rir: 1, rest: 90, inc: STEP_LB };

/** The routine installs started with before r29 (the template keyed legacy): each day's name, its lifts as [exercise, sets, rep range low and high, RIR, rest in seconds], and whether it is a rest day. */
// A table, one day a line, so a day's exercises can be read and checked whole; the formatter would spread each set over its own line.
// prettier-ignore
const LEGACY_DAYS: readonly (readonly [string, readonly (readonly [string, number, number, number, number, number])[], boolean?])[] = [
  ['Chest',[['incBench',4,6,10,1,180],['bench',3,6,10,1,180],['dips',3,8,12,1,120],['lowHighFly',3,10,15,0,90],['pecDeck',2,12,15,0,75],['deficitPushup',2,10,25,0,75],['cableCrunch',3,10,15,1,60]]],
  ['Back',[['pullup',4,6,10,1,150],['landmineRow',3,8,12,1,120],['cableRow',3,8,12,1,120],['dbPullover',3,10,15,1,90],['kelsoShrug',3,10,15,1,90],['rackPull',3,5,8,2,180]]],
  ['Legs A: quads',[['hackSquat',4,6,12,1,180],['legPress',3,10,15,1,150],['bss',3,8,12,1,120],['legExt',3,10,15,0,90],['sissy',2,8,15,1,90],['adductor',3,10,15,1,75],['standCalf',4,8,12,0,60],['tibRaise',2,15,25,1,45]]],
  ['Shoulders',[['seatedDbPress',3,6,10,1,150],['cableLateral',4,10,20,0,60],['leanAwayLat',3,10,15,0,60],['cableY',2,12,20,0,60],['reversePecDeck',4,12,20,0,60],['facePull',2,12,20,0,60],['dbShrug',3,8,12,1,75],['hangingLegRaise',3,10,15,1,60],['neckCurl',2,15,20,2,45],['neckExt',2,15,20,2,45]]],
  ['Legs B: posterior',[['sldl',4,6,10,2,180],['seatedCurl',4,8,12,0,90],['nordic',3,3,8,1,120],['hyperext',3,10,15,1,75],['abductor',4,12,20,0,60],['seatedCalf',4,10,15,0,60],['abWheel',3,8,15,1,60]]],
  ['Arms',[['ohCableExt',4,8,12,0,75],['jmPress',3,6,10,1,120],['pressdown',3,10,15,0,60],['inclineCurl',4,8,12,0,75],['bayesianCurl',3,10,15,0,60],['preacher',3,8,12,0,60],['hammer',2,10,12,1,60],['wristCurl',2,12,20,0,45],['revWristCurl',2,12,20,0,45],['woodchop',3,10,15,1,45]]],
  ['Rest',[],true],
];

/* The routine installs started with before r29, as a hidden template (kept
   for the suites written on it, tests/h.js, and to recognise it; never
   offered), its days in the shape the other templates' are. */
const LEGACY: Template = {
  key: 'legacy',
  hidden: true,
  name: 'One muscle a day, high volume',
  who: '',
  days: LEGACY_DAYS.map(([name, items, rest]) =>
    rest
      ? { name, items: [], rest: true }
      : {
          name,
          items: items.map(([exId, sets, repMin, repMax, rir, r]) => ({ exId, sets, repMin, repMax, rir, rest: r }))
        }
  )
};

/* The routine installs started with before r29, with ids of its own, built
   as every template's routine is, by the same code, so its key order is
   theirs. */
/** The routine installs started with before r29. */
export function defaultRoutine(): NewRoutine {
  return routineOf(LEGACY);
}

/* An isolation lift's rest in the ready-made routines (V,
   2026-10-25: "go with 90 then but easy to change"). Singer 2024 found a
   small benefit to growth from resting more than 60 s and no difference
   detected past 90 s (docs/EVIDENCE.md, Rest between sets). The table below
   keeps the rests the routines shipped with up to r63; an isolation item
   resting less rests this long, so a change is this one number, and a copy
   made before, untouched, is still known as ready-made (templateSigsBefore).
   The routine installs started with before r29 is kept as it shipped. */
/** The least rest, in seconds, of an isolation lift in a ready-made routine. */
const ISO_REST = 90;

/** The library's isolation lifts, by id, read once. */
let isoIds: ReadonlySet<string> | null = null;
/** The rest a ready-made routine gives a lift the table rests this long: ISO_REST at least on an isolation lift. */
export function templateRest(exId: string, rest: number): number {
  if (!isoIds)
    isoIds = new Set(
      libExercises()
        .filter(e => !isCompound(e))
        .map(e => e.id)
    );
  return isoIds.has(exId) && rest < ISO_REST ? ISO_REST : rest;
}

/* Ready-made routines, so nobody has to build one from scratch. Most land
   near 10 to 20 hard sets a week for the major muscles (the beginner,
   two-day, strength and dumbbell ones are lighter on purpose), trains most of them
   twice a week where the days allow it (with weekly volume matched, how often
   a muscle is trained made no detectable difference to growth: Schoenfeld,
   Grgic and Krieger 2019, in CLAUDE.md's Evidence base; so frequency matters
   mainly as a way to spread volume), and keeps sessions
   near an hour. Rep ranges and RIR follow the same conventions as the rest of
   the app. They are starting points: everything is editable in Plan. */
// A table, one day a line, as defaultRoutine above.
// prettier-ignore
export const TEMPLATES: readonly Template[] = (() => {
  const I = (exId: string, sets: number, repMin: number, repMax: number, rir: number, rest: number): TemplateItem => ({ exId, sets, repMin, repMax, rir, rest });
  const D = (name: string, items: TemplateItem[]): TemplateDay => ({ name, items }), R = (): TemplateDay => ({ name: 'Rest', items: [], rest: true });
  // A routine's line under its name, unless it gives its own: its training days a week, read from its days (a week long, every one of them).
  const tpl = (t: Template): Template => t;
  return [
    /* New to lifting (7 exercises, about 19 sets and over an hour, with
       incline curls and hack squats, is not a first routine). Five exercises a day on machines and dumbbells, 2 to 3 sets,
       3 reps in reserve (easy to judge: stop when a rep slows down), about
       45 minutes. Weekly sets sit under the usual 10 on purpose; add a set as
       it gets easy. */
    tpl({key:'full3',name:'Full body, 3 days',who:'New to lifting',days:[
      D('Full body A',[I('legPress',3,8,12,3,120),I('machPress',3,8,12,3,120),I('latPulldown',3,8,12,3,120),I('seatedCurl',2,10,15,2,75),I('dbLateral',2,10,15,2,60)]),R(),
      D('Full body B',[I('goblet',3,8,12,3,120),I('incDb',3,8,12,3,120),I('cableRow',3,8,12,3,120),I('dbRdl',3,8,12,3,120),I('pressdown',2,10,15,2,60)]),R(),
      D('Full body C',[I('legPress',3,8,12,3,120),I('dbBench',3,8,12,3,120),I('machRow',3,8,12,3,120),I('lyingCurl',2,10,15,2,75),I('dbCurl',2,10,15,2,60)]),R(),R()]}),
    /* Past the first year, three days a week (V): the full3 days are a
       first routine (machines, 3 in reserve, under 10 sets a muscle), so a
       trained lifter with three days had only Strength or the dumbbell
       routine. The main barbell lifts at 6 to 10 and 2 in reserve, the
       rest at 1, 6 to 9 hard sets a week for each major muscle (a helper
       muscle counting half), about an hour a day. Conventions, as everywhere here. */
    tpl({key:'full3t',name:'Full body, 3 days, trained',who:'After your first year',days:[
      D('Full body A',[I('backSquat',3,6,10,2,180),I('bench',3,6,10,2,150),I('cableRow',3,8,12,1,120),I('seatedCurl',3,10,15,1,75),I('dbLateral',3,10,20,1,60),I('inclineCurl',2,10,15,1,60)]),R(),
      D('Full body B',[I('rdl',3,6,10,2,150),I('ohp',3,6,10,2,150),I('pullup',3,6,10,2,150),I('legPress',3,10,15,1,120),I('cableFly',3,10,15,1,75),I('standCalf',3,10,15,1,60)]),R(),
      D('Full body C',[I('hackSquat',3,8,12,1,150),I('incDb',3,8,12,1,120),I('latPulldown',3,8,12,1,120),I('lyingCurl',3,10,15,1,75),I('cableLateral',3,10,20,1,60),I('ohCableExt',3,10,15,1,60),I('seatedCalf',3,10,15,1,60)]),R(),R()]}),
    /* Two days a week: the whole body each day, about an hour. */
    tpl({key:'full2',name:'Full body, 2 days',who:'Busy weeks',days:[
      D('Full body A',[I('backSquat',3,6,10,2,180),I('bench',3,6,10,2,150),I('cableRow',3,8,12,2,120),I('seatedCurl',3,10,15,1,75),I('dbLateral',3,10,20,1,60),I('inclineCurl',2,10,15,1,60)]),R(),R(),
      D('Full body B',[I('rdl',3,6,10,2,150),I('incDb',3,8,12,2,120),I('latPulldown',3,8,12,2,120),I('legPress',3,10,15,1,120),I('cableLateral',3,10,20,1,60),I('ohCableExt',2,10,15,1,60),I('standCalf',3,10,15,1,60)]),R(),R(),R()]}),
    tpl({key:'ul4',name:'Upper / lower, 4 days',who:'The all-round choice',days:[
      D('Upper A',[I('bench',4,6,10,2,150),I('bbRow',3,6,10,2,150),I('latPulldown',4,8,12,1,120),I('cableFly',2,10,15,1,75),I('dbLateral',5,10,20,1,60),I('facePull',2,12,20,1,60),I('pressdown',3,10,15,1,60),I('inclineCurl',3,10,15,1,60)]),
      D('Lower A',[I('backSquat',3,6,10,2,180),I('rdl',3,6,10,2,150),I('legExt',3,10,15,1,75),I('seatedCurl',3,10,15,1,75),I('standCalf',4,10,15,1,60),I('cableCrunch',3,10,15,1,60)]),R(),
      D('Upper B',[I('incDb',4,8,12,2,120),I('cableRow',4,8,12,1,120),I('pullup',3,6,10,2,150),I('cableLateral',5,10,20,1,60),I('reversePecDeck',3,12,20,1,60),I('ohCableExt',3,10,15,1,60),I('hammer',3,10,15,1,60)]),
      D('Lower B',[I('hackSquat',3,8,12,1,150),I('hipThrust',3,8,12,1,120),I('lyingCurl',3,10,15,1,75),I('bss',2,8,12,1,90),I('seatedCalf',4,10,15,1,60),I('hangingLegRaise',3,10,15,1,60)]),R(),R()]}),
    tpl({key:'ppl6',name:'Push / pull / legs, 6 days',who:'Training most days',days:[
      D('Push A',[I('bench',3,6,10,2,150),I('seatedDbPress',3,8,12,1,120),I('cableFly',3,10,15,1,75),I('cableLateral',4,10,20,1,60),I('ohCableExt',3,10,15,1,60)]),
      D('Pull A',[I('pullup',4,6,10,1,150),I('bbRow',3,6,10,2,150),I('facePull',3,12,20,1,60),I('inclineCurl',3,10,15,1,60),I('hammer',2,10,15,1,60)]),
      D('Legs A',[I('backSquat',3,6,10,2,180),I('rdl',3,6,10,2,150),I('legExt',3,10,15,1,75),I('seatedCurl',3,10,15,1,75),I('standCalf',4,10,15,1,60),I('cableCrunch',3,10,15,1,60)]),
      D('Push B',[I('incBench',3,6,10,2,150),I('machShoulder',3,8,12,1,120),I('pecDeck',3,10,15,0,75),I('dbLateral',4,12,20,0,60),I('pressdown',3,10,15,1,60)]),
      D('Pull B',[I('latPulldown',4,8,12,1,120),I('machRow',3,8,12,1,120),I('reversePecDeck',3,12,20,0,60),I('bayesianCurl',3,10,15,0,60),I('reverseCurl',2,10,15,1,60)]),
      D('Legs B',[I('hackSquat',3,8,12,1,150),I('hipThrust',3,8,12,1,120),I('lyingCurl',3,10,15,1,75),I('bss',2,8,12,1,90),I('seatedCalf',4,10,15,1,60),I('hangingLegRaise',3,10,15,1,60)]),R()]}),
    tpl({key:'split5',name:'Body-part split, 5 days',who:'Five gym days a week',days:[
      D('Chest',[I('bench',3,6,10,2,150),I('incDb',3,8,12,1,120),I('cableFly',3,10,15,1,75),I('dips',2,8,12,1,120),I('cableCrunch',3,10,15,1,60)]),
      D('Back',[I('pullup',4,6,10,1,150),I('bbRow',3,6,10,2,150),I('cableRow',3,8,12,1,120),I('latPulldown',3,8,12,1,120),I('reversePecDeck',3,12,20,0,60)]),
      D('Legs',[I('backSquat',3,6,10,2,180),I('rdl',3,6,10,2,150),I('legPress',3,10,15,1,120),I('legExt',3,10,15,1,75),I('seatedCurl',4,10,15,1,75),I('hipThrust',3,8,12,1,120),I('standCalf',4,10,15,1,60)]),
      // Lateral raises split over two days: nine sets in one session added little past the first five or six.
      D('Shoulders',[I('ohp',3,6,10,2,150),I('cableLateral',5,10,20,1,60),I('facePull',3,12,20,1,60),I('dbShrug',3,10,15,1,60),I('seatedCalf',4,10,15,1,60),I('hangingLegRaise',3,10,15,1,60)]),
      D('Arms and legs',[I('inclineCurl',4,8,12,1,75),I('ohCableExt',4,8,12,1,75),I('hammer',3,10,12,1,60),I('pressdown',3,10,15,1,60),I('dbLateral',4,12,20,1,60),I('bss',3,8,12,1,90),I('lyingCurl',3,10,15,1,75)]),R(),R()]}),
    /* Strength (for someone after a stronger squat, bench and deadlift). The classic five sets of five, alternating
       two days: when all five sets reach 5, the load goes up a step; two
       sessions short of 5 bring it down to what the estimate says fits.
       Fewer sets per muscle than the weekly targets, on purpose. */
    tpl({key:'str5',name:'Strength, 5 x 5',who:'Getting stronger, every other day',days:[
      D('Strength A',[I('backSquat',5,5,5,2,180),I('bench',5,5,5,2,180),I('bbRow',5,5,5,2,150)]),R(),
      D('Strength B',[I('backSquat',5,5,5,2,180),I('ohp',5,5,5,2,180),I('deadlift',1,5,5,2,240)]),R()]}),
    tpl({key:'db3',name:'Dumbbells only, 3 days',who:'Home or hotel gym',days:[
      D('Dumbbell A',[I('goblet',3,8,15,2,120),I('dbBench',3,8,12,2,120),I('dbRow',3,8,12,2,90),I('dbLateral',3,12,20,1,60),I('dbRearFly',3,12,20,1,60),I('dbCurl',3,10,15,1,60),I('slCalf',3,10,15,1,45)]),R(),
      D('Dumbbell B',[I('dbRdl',3,8,12,2,120),I('seatedDbPress',3,8,12,2,120),I('csDbRow',3,8,12,1,90),I('revLunge',3,8,12,2,90),I('dbLateral',3,12,20,1,60),I('ohDbExt',3,10,15,1,60),I('reverseCrunch',2,10,15,1,60)]),R(),
      D('Dumbbell C',[I('bss',3,8,12,2,90),I('incDb',3,8,12,2,120),I('dbPullover',3,10,15,1,75),I('slRdl',3,8,12,1,75),I('dbRearFly',2,12,20,1,60),I('hammer',3,10,15,1,60),I('slCalf',3,10,15,1,45)]),R(),R()]}),
    /* High volume, trimmed (not 17 chest sets in one session, mostly to
       failure, and a neck circuit on shoulder day). At
       most 11 sets for one muscle in a session (the app's per-session line),
       isolation lifts at 1 RIR with a few at 0, no neck work (tracked only).
       Installs before r30 keep their copy; Plan changes it. */
    tpl({key:'onemuscle',name:'One muscle a day, high volume',who:'Experienced, 6 days a week',days:[
      D('Chest',[I('incBench',4,6,10,1,180),I('bench',3,6,10,1,180),I('lowHighFly',2,10,15,1,90),I('pecDeck',2,12,15,0,75),I('cableCrunch',3,10,15,1,60)]),
      D('Back',[I('pullup',4,6,10,1,150),I('landmineRow',3,8,12,1,120),I('cableRow',2,8,12,1,120),I('dbPullover',3,10,15,1,90),I('kelsoShrug',2,10,15,1,90),I('rackPull',2,5,8,2,180)]),
      D('Legs A: quads',[I('hackSquat',4,6,12,1,180),I('legPress',3,10,15,1,150),I('legExt',2,10,15,0,90),I('bss',2,8,12,1,120),I('adductor',3,10,15,1,75),I('standCalf',4,8,12,1,60),I('tibRaise',2,15,25,1,45)]),
      D('Shoulders',[I('seatedDbPress',3,6,10,1,150),I('cableLateral',5,10,20,1,60),I('leanAwayLat',4,10,15,1,60),I('reversePecDeck',4,12,20,1,60),I('facePull',2,12,20,1,60),I('dbShrug',3,8,12,1,75),I('hangingLegRaise',3,10,15,1,60)]),
      D('Legs B: posterior',[I('sldl',4,6,10,2,180),I('seatedCurl',3,8,12,1,90),I('nordic',2,3,8,1,120),I('hyperext',3,10,15,1,75),I('abductor',4,12,20,1,60),I('seatedCalf',4,10,15,0,60),I('abWheel',3,8,15,1,60)]),
      D('Arms',[I('ohCableExt',4,8,12,1,75),I('jmPress',3,6,10,1,120),I('pressdown',3,10,15,0,60),I('inclineCurl',4,8,12,1,75),I('bayesianCurl',3,10,15,1,60),I('preacher',3,8,12,0,60),I('wristCurl',2,12,20,1,45),I('revWristCurl',2,12,20,1,45),I('woodchop',3,10,15,1,45)]),
      R()]}),
    LEGACY
  ];
})();

/* A routine from a template, with its own ids so it is independent of the template. */
export function routineFromTemplate(key: string): NewRoutine | null {
  const t = TEMPLATES.find(x => x.key === key);
  return t ? routineOf(t) : null;
}

/** Whether a routine's cycle is a week long, so that each of its workouts can keep a weekday. Every other day can't. */
export const weekLong = (r: { days: readonly unknown[] }): boolean => r.days.length === WEEK_DAYS;
/** The places of a routine's workouts among its days. */
export const workoutPlaces = (r: { days: readonly { rest?: boolean }[] }): number[] =>
  r.days.flatMap((d, i) => (d.rest ? [] : [i]));
/** A ready-made routine on weekdays of the lifter's own (Monday 0): its workouts in their order, one on each, rest on the others. */
export function onWeekdays(r: NewRoutine, on: readonly number[]): NewRoutine {
  const work = r.days.filter(d => !d.rest),
    at = [...on].sort((a, b) => a - b);
  return {
    ...r,
    schedule: 'weekly',
    days: DAYS.map((_, i) => work[at.indexOf(i)] ?? { id: uid(), name: 'Rest', rest: true, items: [] })
  };
}

/** The signature of each ready-made routine as made up to r63, in the table's order: a copy made then, untouched, is still ready-made. Read from the table, so no ids are made and no random number is drawn. */
export function templateSigsBefore(): string[] {
  return TEMPLATES.map(t =>
    routineSig({
      name: t.name,
      schedule: 'cycle',
      days: t.days.map(d => ({ name: d.name, rest: !!d.rest, items: d.items }))
    })
  );
}

/** A template's routine, with ids of its own, an isolation lift's rest at ISO_REST at least; the hidden one as it shipped. */
function routineOf(t: Template): NewRoutine {
  return {
    id: uid(),
    name: t.name,
    schedule: 'cycle',
    days: t.days.map(d => ({
      id: uid(),
      name: d.name,
      rest: !!d.rest,
      items: d.items.map(it => ({
        uid: uid(),
        ...it,
        ...(t.hidden ? {} : { rest: templateRest(it.exId, it.rest) }),
        inc: STEP_LB
      }))
    }))
  };
}

/* ---------- routine helpers ---------- */

/** The parts of a routine these helpers read. */
type RoutineLike = {
  schedule: string;
  days: {
    id?: string;
    rest?: boolean;
    items: { ss?: string | null; sets?: number | string; pm?: true | undefined }[];
  }[];
};

/* A cycle runs one of its days a calendar day, so a 4-day cycle comes round
   1.75 times a week on average, and a 7-day one exactly once. Two numbers come
   of it, for two questions: the hard sets a week a plan holds are this average
   (plannedSetsIn); the workouts a week must have to count as met are the
   fewest the cycle gives any week (plannedPerWeek). */
/** How many times a week each day of a routine comes round, on average: once on a weekly schedule. */
export function weekFactor(R: RoutineLike): number {
  return R.schedule === 'weekly' ? 1 : WEEK_DAYS / Math.max(1, R.days.length);
}

/** Whether a routine day has something to train. */
function isTrainDay(d: RoutineLike['days'][number]): boolean {
  return !d.rest && d.items.length > 0;
}

/** The days of a routine with something to train. */
export function trainDaysOf(R: RoutineLike): number {
  return R.days.filter(isTrainDay).length;
}

/* Where a cycle goes next (cycleState, on Today): the first training day
   after the one last trained, so a missed day moves with the lifter instead
   of being skipped, and the routine's first training day before any. The
   weeks a cycle's days fell in are read by the same rule (weeks.ts,
   cycleMixIn), so the two cannot disagree on which day was due. */
/** A cycle's training day after day i (i below 0: before any), or i itself when it is the only one. */
export function nextTrainIdx(R: RoutineLike, i: number): number {
  const n = R.days.length;
  if (i < 0) {
    for (let k = 0; k < n; k++) if (isTrainDay(R.days[k])) return k;
    return 0;
  }
  for (let k = 1; k <= n; k++) {
    const j = (i + k) % n;
    if (isTrainDay(R.days[j])) return j;
  }
  return i;
}

/* A cycle that is not 7 days long gives some weeks more training days than
   others: push, pull, legs, rest, rest puts 3 to 5 in a week. A week asks for
   the fewest any seven days of the cycle hold (V), so a lifter
   who follows it to the day meets every week, whichever day the week starts
   on. Asked for the average, or for that rounded down, 19 weeks done to the
   letter would read as a streak of 4. One rule for the ring, This week, the
   streak and adherence. A routine that trains asks at least one a week,
   however long its cycle. */
/** The workouts a week of a routine asks for: those of a weekly schedule, or the fewest any seven days of a cycle hold. */
export function plannedPerWeek(R: RoutineLike): number {
  // A fixed-weekday routine plans each day's workouts: two on a day that holds a second.
  if (R.schedule === 'weekly') return R.days.reduce((a, d) => a + dayParts(d).length, 0);
  if (!trainDaysOf(R)) return 0;
  const n = R.days.length;
  const from = R.days.map(
    (_, i) => Array.from({ length: WEEK_DAYS }, (_, k) => R.days[(i + k) % n]).filter(isTrainDay).length
  );
  return Math.max(1, Math.min(...from));
}

/** The workouts a week a routine comes to on average, which its planned sets a week are of. */
export const workoutsAWeek = (R: RoutineLike): number =>
  R.schedule === 'weekly' ? plannedPerWeek(R) : trainDaysOf(R) * weekFactor(R);

/** The plan a log is on, as its weeks are read against it (weeks.ts): the routine in use and the workouts it plans a
    week, one at least; in Freestyle no routine ('') and one a week. */
export function planOf(s: {
  routines: readonly Routine[];
  activeRoutineId: string;
  settings: { todayStart?: 'free' | undefined };
}): Omit<WeekPlan, 'id'> {
  if (s.settings.todayStart === 'free') return { r: '', n: 1 };
  const R = activeOf(s.routines, s.activeRoutineId);
  return { r: R.id, n: Math.max(1, plannedPerWeek(R)) };
}

/** The middle of a week's seven days, from its first. */
const KEPT_MID = Math.floor(WEEK_DAYS / 2);
/** The week a kept plan belongs to, given the week of a date: the one holding the middle of the seven days it was kept
    for, so a change of the day the week starts leaves each plan with the week it overlaps most. */
export const keptWeekOf = (id: string, weekOf: (d: string) => string): string => weekOf(addDays(id, KEPT_MID));

/* What a session records at Finish of the routine it was logged against: the
   sessions a week it planned then (else deleting the routine a month was
   trained on, or adding a day to it, rescores those weeks against the
   routine as it is now, and a 5-week streak reads 0). Absent for a
   Freestyle session or a routine that plans none, and on sessions saved
   before r55, which read the routine as it is now. A week of more than
   seven (two workouts on some weekdays) is not recorded either: a build
   before r68 drops a count past seven when it loads the session and saves
   it back to the account, so every phone would lose it; such a week reads
   the routine as it is now. */
/** The sessions a week the routine with this id plans, for a session to record; undefined when it plans none, more than seven, or is gone. */
export function pwOf(routines: readonly (RoutineLike & { id: string })[], id: string): number | undefined {
  const R = routines.find(r => r.id === id);
  const n = R ? plannedPerWeek(R) : 0;
  return n > 0 && n <= WEEK_DAYS ? n : undefined;
}

/* The sets a routine's plan gives a lift, for a session saved on one of its
   days to record with the lift (SessionEx.ps): the day's item
   first, else the routine's first day with it (planItemOf, the order every
   plan of a lift is read in). Undefined for a lift on no day of it, or a
   routine gone. A session keeps the plan it was done to, so a plan changed
   later never rereads the sessions before it (a plan raised from 3 sets to 4
   does not read every session of 3 as short). */
/** The sets the routine with this id plans for a lift, the given day first; undefined when it plans none or is gone. */
export function planSetsOf(
  routines: readonly {
    id: string;
    days: readonly { id: string; items: readonly { exId: string; sets: number; pm?: true | undefined }[] }[];
  }[],
  id: string,
  dayId: string | null | undefined,
  exId: string,
  part?: 1 | 2
): number | undefined {
  const R = routines.find(r => r.id === id);
  const it = R ? planItemOf(R, exId, dayId, part) : null;
  return it && Number.isInteger(it.sets) && it.sets >= 1 ? it.sets : undefined;
}

/** The routines as the plan's sets are read from them: each day's items with their lift, planned sets, workout of the day (pm) and rep range. */
type PlanRoutines = readonly {
  id: string;
  days: readonly {
    id: string;
    items: readonly { exId: string; sets: number; pm?: true | undefined; repMin?: number; repMax?: number }[];
  }[];
}[];

/* A blank session is held to the day of the routine it most resembles: among the days that plan the lift in the
   session's rep range (every day that plans it when none does), the one whose sets are nearest to the working sets
   it did, the fewer on a tie, so it is never asked more than the day it resembles and a longer session is judged on
   all it did. Its cases are rows of tests/usual.js (docs/ARCHIVE.md). */
/** The planned sets nearest to the sets a session did, over the days of the routine with this id that plan the lift in the session's rep range, or every such day when none plans it in that range (fewer on a tie); undefined when it plans none or is gone. */
function nearestPlanSets(
  routines: PlanRoutines,
  id: string,
  exId: string,
  done: number,
  rr: readonly [number, number] | null | undefined
): number | undefined {
  const R = routines.find(r => r.id === id);
  const all = (R ? R.days : []).flatMap(day =>
    day.items.filter(it => it.exId === exId && Number.isInteger(it.sets) && it.sets >= 1)
  );
  const same = rr ? all.filter(it => it.repMin === rr[0] && it.repMax === rr[1]) : [];
  let n: number | undefined;
  for (const it of same.length ? same : all) {
    const d = Math.abs(it.sets - done),
      was = n === undefined ? Infinity : Math.abs(n - done);
    if (d < was || (d === was && n !== undefined && it.sets < n)) n = it.sets;
  }
  return n;
}

/* The sets each lift of a workout is held to, recorded once at Finish (`ps`), so a plan or the mode changed later
   never rereads the sessions before it: on a day of a routine, the sets that day plans (planSetsOf); in a blank
   session while the routine is followed, the sets of the day it most resembles (nearestPlanSets); none in Freestyle,
   where the lifter's own sets lead, and none on an edit, which keeps the sets saved with the session (keepExtra). A
   line of a lift's plan holds the sets it was planned at already (savedEx), as the plan's count is the whole lift's.
   What the analytics do with them is setsHeldTo's (usual.ts). Cases: tests/usual.js; history: docs/ARCHIVE.md. */
/** The exercises given, each with the sets its plan gives it (a day's, or for a blank session while the routine is followed the nearest day's), as new records (the ones given are not changed). */
export function withPlanSets<
  B extends {
    exId: string;
    ps?: number | undefined;
    ln?: object | undefined;
    rr?: readonly [number, number] | null | undefined;
    sets: readonly { warm?: boolean | undefined; drop?: boolean | undefined }[];
  }
>(
  ex: readonly B[],
  d: {
    editingId?: string | null | undefined;
    free?: boolean | undefined;
    dayId?: string | null | undefined;
    routineId: string;
    part?: 2 | undefined;
  },
  routines: PlanRoutines,
  blank: { routineId: string; freestyle: boolean }
): B[] {
  if (d.editingId) return [...ex];
  if (d.free || !d.dayId) {
    if (blank.freestyle) return [...ex];
    return ex.map(b => {
      if (b.ln) return b;
      // Working sets: warm-ups aside, and a drop counted with the set it drops from.
      const done = b.sets.filter(isMain).length;
      const n = nearestPlanSets(routines, blank.routineId, b.exId, done, b.rr);
      return n ? { ...b, ps: n } : b;
    });
  }
  return ex.map(b => {
    const n = b.ln ? undefined : planSetsOf(routines, d.routineId, d.dayId, b.exId, partOf(d));
    return n ? { ...b, ps: n } : b;
  });
}

/* Sessions store the id of the day they were logged against, so reordering or
   removing cycle days never relinks history to the wrong workout. Sessions from
   before v3 have only a position, which is still correct because migration
   kept every day where it was. */
export function sessDayIdx(R: RoutineLike, s: { dayId?: string | null; dayIdx: number }): number {
  if (s.dayId) {
    const i = R.days.findIndex(d => d.id === s.dayId);
    return i;
  }
  return s.dayIdx >= 0 && s.dayIdx < R.days.length ? s.dayIdx : -1;
}

/** What a planned exercise's sets are read from. */
type SetsPlanned = { sets: number | string; sp?: SetPlan | undefined };
/** The lines of sets of each week of a planned exercise, those of every week last; a plan of sets all the same is one line of one week. */
export function weeksOf(it: Pick<Plan, 'sets' | 'repMin' | 'repMax' | 'out' | 'sp'>): SetLine[][] {
  const { sp } = it;
  if (sp) return sp.weeks.map(w => [...w.lines, ...(sp.every ?? [])]);
  return [[{ n: +it.sets, lo: +it.repMin, hi: +it.repMax, ...(it.out ? { out: true } : {}) }]];
}
/** The sets a planned exercise has a workout: the average of its weeks where they differ. */
export function planSets(it: SetsPlanned): number {
  const { sp } = it;
  if (!sp) return +it.sets || 0;
  const sum = (lines: readonly SetLine[]): number => lines.reduce((a, p) => a + p.n, 0);
  return sp.weeks.reduce((a, w) => a + sum(w.lines), 0) / sp.weeks.length + sum(sp.every ?? []);
}

/** A planned exercise at the fewer sets of a deload, a lighter day or a lift eased back into, on every line of its plan. */
export function lighterItem<P extends SetsPlanned>(it: P): P {
  const few = (lines: readonly SetLine[]): SetLine[] => lines.map(p => ({ ...p, n: lighterSets(p.n) }));
  const { sp } = it;
  return {
    ...it,
    sets: lighterSets(+it.sets),
    ...(sp ? { sp: { weeks: sp.weeks.map(w => ({ ...w, lines: few(w.lines) })), every: few(sp.every ?? []) } } : {})
  };
}

/** The sets a day plans. */
export function daySets(day: { items: readonly SetsPlanned[] }): number {
  return Math.round(day.items.reduce((a, it) => a + planSets(it), 0));
}

/* A rest day an exercise is added to becomes a training day, and its name
   goes with it when it is the name rest days are given (a day of Build my
   own or New blank, given an exercise, does not read "Rest" on Today and in
   the week bar with its exercises planned). A name typed stays. */
/** What a day given an exercise becomes: a training day, named Training day when it was a rest day named Rest. */
export function trainOn(d: { rest: boolean; name: string }): { rest: false; name: string } {
  return { rest: false, name: d.rest && d.name === 'Rest' ? 'Training Day' : d.name };
}

/* A superset is consecutive items sharing an id. Groups of one are not
   supersets, so a reorder or delete that leaves a stray tag clears it. */
export function fixSupersets(items: { ss?: string | null }[]): void {
  let i = 0;
  while (i < items.length) {
    const id = items[i].ss;
    if (!id) {
      i++;
      continue;
    }
    let j = i;
    while (j < items.length && items[j].ss === id) j++;
    if (j - i < 2) items[i].ss = null;
    i = j;
  }
  // The same id reappearing later in the day would read as one group; give it its own.
  const seen = new Set<string>();
  let prev: string | null | undefined = null;
  items.forEach((it, k) => {
    if (it.ss && it.ss !== prev && seen.has(it.ss)) it.ss = it.ss + '-g' + k;
    if (it.ss) seen.add(it.ss);
    prev = it.ss;
  });
}

/* Letter per superset group, in order of first appearance, for labels. */
export function ssLetters(items: readonly { ss?: string | null }[]): Record<string, string> {
  const m: Record<string, string> = {};
  let n = 0;
  for (const it of items)
    if (it.ss && !(it.ss in m)) m[it.ss] = String.fromCharCode('A'.charCodeAt(0) + (n++ % LETTERS));
  return m;
}

/* Toggle the link between entry i and i+1. get(x) returns the object holding ss. */
export function linkToggle<X>(arr: X[], i: number, get: (x: X) => { ss?: string | null }): boolean {
  const a = get(arr[i]),
    b = arr[i + 1] && get(arr[i + 1]);
  if (!a || !b) return false;
  if (a.ss && a.ss === b.ss) {
    const g = uid(),
      old = a.ss;
    for (let k = i + 1; k < arr.length && get(arr[k]).ss === old; k++) get(arr[k]).ss = g;
  } else {
    const id = a.ss || b.ss || uid();
    const olds = [a.ss, b.ss].filter(Boolean);
    for (const x of arr) {
      const o = get(x);
      if (o.ss && olds.includes(o.ss)) o.ss = id;
    }
    a.ss = id;
    b.ss = id;
  }
  const tmp = arr.map(get);
  fixSupersets(tmp);
  return true;
}

/** Moves an entry of a list from i to j, in place; out of range does nothing. */
export function move<X>(arr: X[], i: number, j: number): void {
  if (j < 0 || j >= arr.length) return;
  const [x] = arr.splice(i, 1);
  arr.splice(j, 0, x);
}

/* Routine housekeeping. Empty: no exercise on any day. Duplicate: same name
   and same days and exercises as an earlier routine. Only routines that are
   not active and have no logged sessions are offered for cleanup; logged
   sessions are kept either way. */
export const routineEmpty = (r: { days: { items: unknown[] }[] }): boolean => r.days.every(d => !d.items.length);

/** What makes two routines the same: the name, schedule, days and every item's plan. */
export const routineSig = (
  r: Pick<Routine, 'name' | 'schedule'> & {
    days: {
      name: string;
      rest?: boolean;
      items: {
        exId: string;
        sets: number | string;
        repMin: number | string;
        repMax: number | string;
        rir: number | string;
        rest: number | string;
        sp?: SetPlan | undefined;
        out?: true | undefined;
      }[];
    }[];
  }
): string =>
  JSON.stringify([
    r.name.trim().toLowerCase(),
    r.schedule,
    r.days.map(d => [
      d.name,
      !!d.rest,
      d.items.map(i => [
        i.exId,
        +i.sets,
        +i.repMin,
        +i.repMax,
        +i.rir,
        +i.rest,
        ...(i.sp || i.out ? [i.sp ?? null, !!i.out] : [])
      ])
    ])
  ]);

/* A first-run choice (a ready-made routine, a routine from an import, or
   Build my own) replaces the starter a new install was given, as
   long as it is untouched (its signature, `sigs`) and nothing was logged
   against it, so Build my own does not keep it beside My routine. */
/** The routines less an untouched starter, by its signatures, that no session was logged against. */
export function dropStarter<R extends Parameters<typeof routineSig>[0] & { id: string }>(
  routines: readonly R[],
  sessions: readonly { routineId: string }[],
  sigs: readonly string[]
): R[] {
  return routines.filter(x => !sigs.includes(routineSig(x)) || sessions.some(q => q.routineId === x.id));
}

/* "Eight plans, 2 to 6 days a week", counted from the list, so it stays true
   as plans are added. Every other day counts as about 3.5.
   Each key comes from TEMPLATES itself, so each copy is found (the !). */
export function tplCountLine(): string {
  const T = TEMPLATES.filter(t => !t.hidden);
  const n = T.map(t => {
    const r = routineFromTemplate(t.key)!;
    return (r.days.filter(d => !d.rest).length * WEEK_DAYS) / r.days.length;
  });
  const w = T.length ? numWord(T.length) : 'no';
  return `${upFirst(w)} plans, ${Math.floor(Math.min(...n))} to ${Math.round(Math.max(...n))} days a week`;
}

/** The Plan editor's tip on target RIR: why the default is 1, a convention (in plain words while RIR is off). */
export const rirTgtTip = (off: boolean): string =>
  `${off ? 'How many reps you have left when you stop a set:' : 'Target RIR is'} ${DEFAULT_PLAN.rir} unless you change it. As a rule of thumb, closer to failure builds more muscle, but going all the way tires you out more and builds no more than stopping 1 to 2 reps short. Some ready-made routines use 0 or 2.`;

/* ---------- the plan a lift is trained at ---------- */

/** What a profile changes in a plan item: the range and reserve, and on a heavy compound the rest. */
type ProfChange = { repMin: number; repMax: number; rir: number; rest?: number };

/** The profile's plans for a lift (above): a first year's rep range and
    reserve on compound and isolation lifts, and heavy compounds' range,
    reserve and rest for Strength and for Both. */
export const PROFILE_PLAN = {
  first: { repMin: 8, repMax: 12, rirCompound: 3, rirIsolation: 2 },
  strength: { repMin: 3, repMax: 6, rir: 2, rest: 180 },
  both: { repMin: 5, repMax: 8, rir: 2, rest: 180 }
} as const;
/** A timed hold's plan until one is set: 30 to 60 seconds, 60 s rest. */
const TIMED_PLAN = { repMin: 30, repMax: 60, rest: 60 } as const;

/* What a profile changes in a plan item (the rules Apply and new items share):
   - Strength or Both, past the first year: heavy compounds (`profHeavy`) at
     3 to 6 or 5 to 8 reps, 2 in reserve, 3 minutes' rest.
     Heavier loads gave more strength for similar growth (Schoenfeld 2017
     meta-analysis of low vs high loads; ACSM 2009 position stand: 1 to 6 RM
     for strength past the novice stage); 3 minutes' rest beat 1 for strength
     and size (Schoenfeld 2016). 5 to 8 for Both is a convention between the
     two, and 2 in reserve on heavy compounds is the app's own (templates).
   - Under a year: 8 to 12 reps for everything (ACSM 2009: novices gain
     strength and size there), 3 in reserve on compounds and 2 on isolation,
     as the beginner plan (a convention: easier to judge, further from failure).
   Isolation lifts past the first year, timed holds and Size keep the defaults. */
export function profRuleIn(M: Model, ex: ExerciseLike | null | undefined, p?: Profile | null): ProfChange | null {
  p = p || profIn(M);
  if (!ex || ex.timed) return null;
  const F = PROFILE_PLAN.first;
  if (p.exp === 'new')
    return { repMin: F.repMin, repMax: F.repMax, rir: isCompound(ex) ? F.rirCompound : F.rirIsolation };
  if ((p.goal === 'strength' || p.goal === 'both') && profHeavy(ex))
    return p.goal === 'strength' ? { ...PROFILE_PLAN.strength } : { ...PROFILE_PLAN.both };
  return null;
}

/** The default plan with the profile's rules for a lift; `plain` leaves the profile out. */
export function profPlanIn(M: Model, ex: ExerciseLike, plain?: boolean): Plan {
  const r = plain ? null : profRuleIn(M, ex);
  return r ? { ...DEFAULT_PLAN, ...r } : { ...DEFAULT_PLAN };
}

/* Default plan for an exercise that is not in the routine yet. Timed holds
   start at TIMED_PLAN's seconds rather than the default reps. */
// The profile's rules for a lift; with no profile, or Size, exactly the defaults as before.
// plain: without the profile, for reading sessions already logged (the pace model).
export function defPlanIn(M: Model, exId: string, plain?: boolean): Plan {
  const ex = EXIn(M, exId);
  return ex.timed ? { ...DEFAULT_PLAN, ...TIMED_PLAN } : profPlanIn(M, ex, plain);
}

/** A day's exercise as the engine reads its plan: with the day it is on, which says whose weight it is. */
export const planOn = (day: Pick<Day, 'id'>, { uid: _u, exId: _e, ...it }: PlanItem): Plan => ({ ...it, day: day.id });

/* Where a lift sits in a routine (the active one unless given): its plan
   there, the day being trained first, since the same lift can sit on two
   days with different ranges; null on no day of it. */
/** A lift's plan in a routine, the day given first, or null when it is on no day of it. */
export function routinePlanIn(
  M: Model,
  exId: string,
  R?: Routine | null,
  dayId?: string | null,
  part?: 1 | 2
): Plan | null {
  // The day's workout first when a session names it, for a lift in both workouts.
  const from = R || activeRoutineIn(M),
    it = planItemOf(from, exId, dayId, part);
  const day = it && from.days.find(d => d.items.includes(it));
  return day ? { ...DEFAULT_PLAN, ...planOn(day, it), ss: null } : null;
}

/* The item itself, so a change to it in Plan reaches the exercises of a
   session that took their plan from it, by the one search order (else a
   range changed in Plan never reaches the same lift in a blank session, which
   took its plan from the first day with it). */
/** The item a lift's plan in a routine comes from: on the day given first, else the first day with it; null on no day. */
export function planItemOf<I extends { exId: string; pm?: true | undefined }>(
  R: { days: readonly { id: string; items: readonly I[] }[] },
  exId: string,
  dayId?: string | null,
  part?: 1 | 2
): I | null {
  const days = dayId ? [...R.days.filter(d => d.id === dayId), ...R.days.filter(d => d.id !== dayId)] : R.days;
  // On the day, its workout first when one is named, for a lift in both of a day's workouts.
  const mine = (it: I): boolean => !!it.pm === (part === 2);
  for (const d of days) {
    const its = part && d.id === dayId ? [...d.items.filter(mine), ...d.items.filter(it => !mine(it))] : d.items;
    for (const it of its) if (it.exId === exId) return it;
  }
  return null;
}

/* A lift's plan as the routine has it, the day being trained first, else
   its default (the profile's, unless plain): what the time model and the
   analytics read, neither of which reads the lift's own sessions for it.
   An exercise added mid-session, or a lift on no day of the routine, takes
   the plan of plans.ts (planForIn), which adds the lift's own last full
   session: not here, from the records, where the analytics' reading of a
   session (done lighter, or short of its usual) is not known. */
export function basePlanIn(M: Model, exId: string, R?: Routine | null, dayId?: string | null, plain?: boolean): Plan {
  return routinePlanIn(M, exId, R, dayId) || defPlanIn(M, exId, plain);
}

/* Planned hard sets. A planned set counts only if its target RIR
   would make it hard (HARD_RIR or less, or every set when RIR is off), the same test
   as a logged set, so a plan past HARD_RIR never sets a weekly target that
   logging it could never meet. In a deload week each exercise is half its sets,
   rounded up, as the sessions are. */
function planHardIn(M: Model, it: { rir: number | string }): boolean {
  return M.s.settings.rirMode === 'off' || !(+it.rir > HARD_RIR);
}

// A planned set past HARD_RIR counts half with the setting on, as logged ones do.
export function planCreditIn(M: Model, it: { rir: number | string }): number {
  return planHardIn(M, it) ? 1 : rirHalfOnIn(M) && +it.rir <= RIR_CALL_TOP ? HALF_SET : 0;
}

/* Adds one day's planned hard sets per muscle into `out`, each counted f
   times: each planned set's credit (above), a helper muscle's at half. */
function addDayCredit(M: Model, d: Day | NewRoutine['days'][number], f: number, out: Record<string, number>): void {
  if (d.rest) return;
  addItemsCredit(M, d.items, f, false, out);
}
/** Adds planned items' hard sets per muscle into `out`, each counted f times: a lift's main muscle in full, each helper at HELPER_CREDIT unless `direct`. */
function addItemsCredit(
  M: Model,
  items: readonly (SetsPlanned & { exId: string; rir: number | string })[],
  f: number,
  direct: boolean,
  out: Record<string, number>
): void {
  for (const it of items) {
    const pc = planCreditIn(M, it);
    if (!pc) continue;
    const ex = EXIn(M, it.exId);
    const n = planSets(it) * f * pc;
    out[ex.primary] = (out[ex.primary] || 0) + n;
    if (!direct) for (const m of ex.secondary) out[m] = (out[m] || 0) + HELPER_CREDIT * n;
  }
}
/* Planned sets per muscle are one count everywhere (the weekly plan, a day's sets in Plan, Pick for me): hard sets
   only, as the weekly plan counts them, so a day planned past HARD_RIR counts its sets as the weekly plan does. */
/** The hard sets planned items give each muscle (above): helpers at HELPER_CREDIT, or the main muscles alone (`direct`). */
export function itemsCreditIn(
  M: Model,
  items: readonly (SetsPlanned & { exId: string; rir: number | string })[],
  direct = false
): Record<string, number> {
  const out: Record<string, number> = {};
  addItemsCredit(M, items, 1, direct, out);
  return out;
}

/* One day's planned hard sets per muscle, which the weeks a cycle's days
   fell in are read from (weeks.ts, cycleMixIn). */
/** A routine day's planned hard sets per muscle. */
export function dayCreditIn(M: Model, d: Day): Record<string, number> {
  const out: Record<string, number> = {};
  addDayCredit(M, d, 1, out);
  return out;
}

/** Planned hard sets a week for each muscle, from a routine: each day's as often as it comes round on average (weekFactor). */
export function plannedSetsIn(M: Model, routine: Routine | NewRoutine): Record<string, number> {
  const out: Record<string, number> = {};
  const f = weekFactor(routine);
  for (const d of routine.days) addDayCredit(M, d, f, out);
  return out;
}

/** A routine's planned hard sets a week, on average (a deload week's halved per exercise). */
export function planSetsPerWeekIn(M: Model, R: Routine, deload?: boolean): number {
  const items = R.days.flatMap(d => (d.rest ? [] : d.items));
  const sets = (it: PlanItem): number => planSets(deload ? lighterItem(it) : it);
  return items.reduce((a, it) => a + planCreditIn(M, it) * sets(it), 0) * weekFactor(R);
}
