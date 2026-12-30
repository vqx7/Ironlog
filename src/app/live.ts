/* The model the app runs on (ARCHITECTURE.md). The engine and
   the analytics are pure functions of a model (model.ts); the app has one,
   LIVE, whose log is the store's, read at every use, so a log replaced by
   setState is the one read next; whose date is util's today, read at every
   call, so an app left open past midnight reads the new day; and whose caches
   are built on first use and cleared by invalidate. The screens call the
   engine through the adapters below, under the engine's first names. Every
   adapter has the one form below: a function of the model,
   given LIVE. */

import type { ExerciseLike, Model } from './model';
import {
  freshCaches,
  pushesIn,
  holdsIn,
  EXIn,
  exOnIn,
  machineKeyIn,
  appUIn,
  bodyUIn,
  liftUIn,
  activeRoutineIn,
  exInjuryIn,
  exNameIn,
  itemNameIn,
  liftOfIn,
  freeModeIn,
  gymOfIn,
  injuredSetIn,
  invalidateIn,
  deloadTodayIn,
  restDayIn,
  breakOnIn,
  spansIn,
  easingIn,
  isRestWeekIn,
  profIn,
  rirHalfOnIn,
  sortedSessionsIn,
  weekFromIn,
  weekStartIn
} from './model';
import { state } from './store';
import { today } from './util';
import {
  fromDAppIn,
  fromDBodyIn,
  fromDOfIn,
  loadReadOfIn,
  stepReadIn,
  stepReadOfIn,
  toDAppIn,
  toDBodyIn,
  toDOfIn,
  typedBoundAppIn,
  typedBoundOfIn
} from './units';
import { defPlanIn, planCreditIn, planSetsPerWeekIn, plannedSetsIn, profPlanIn, profRuleIn } from './routines';
import { planForIn, routineUpdatesIn, skippedIn } from './plans';
import { priorityIn } from './profile';
import { hasTargetIn, measureIn, ownTargetIn, targetOnIn, targetNowIn, underUsualIn, unrecordedFitIn } from './targets';
import { barKgIn, barReadOfIn, capOfIn, exBarKgIn, gymRackIn, liftMaxIn, rackTolIn } from './gym';
import { fmtBodyIn, fmtWAppIn, fmtWOfIn, listLabelIn, loadLabelIn, saidLoadIn, typedLabelIn } from './loads';
import {
  dayWhyIn,
  eqPlanIn,
  exReasonsIn,
  rankDaysIn,
  rankExercisesIn,
  recentExIdsIn,
  recoveryIn,
  rolling7In,
  sessionMuscleSetsIn,
  sessionMusclesIn,
  trimPlanIn,
  sessLeftMinIn,
  strengthPickIn,
  swapCandsIn
} from './pick';
import {
  cardIn,
  cycleProjectionIn,
  cycleStateIn,
  dayStatesIn,
  gapIn,
  lapsedIn,
  nextWithIn,
  offeredDayIn,
  planAheadIn,
  weekPlanIn,
  weekSkippedIn,
  weekSlotsIn,
  dueThenIn,
  planBegunIn,
  wasDueIn,
  plansBegunIn
} from './due';
import {
  IDXIn,
  dateIndexIn,
  draftMachineIn,
  liftMachinesIn,
  liftReadIn,
  machineToSaveIn,
  sessionWordsIn,
  setsBeforeIn,
  weekSessionsIn
} from './logindex';
import { goalStateIn } from './goals';
import { crossedIn, rewardsIn } from './rewards';
import { dayMinutesIn, paceIn, paceRatiosIn, sessModelMinIn } from './time';
import {
  actualAvg4In,
  avgFirstWeekIn,
  avgWaitIn,
  avgWeeksIn,
  blocksIn,
  firstFullWeekIn,
  fullWeeksIn,
  lastLighterWeekIn,
  logBackIn,
  logStartIn,
  muscleStatusIn,
  recentLighterIn,
  regionBalanceIn,
  weekNeedIn,
  weekKindIn,
  weekWordIn,
  adherenceIn,
  streakWhyIn,
  weekRecordedIn,
  weekRoutineIn,
  weekStatsIn,
  weekStreakIn,
  weeksAvgIn
} from './weeks';
import {
  coachIn,
  liftsMovingIn,
  newLiftIn,
  lighterDoneIn,
  lighterOfferIn,
  musTrendIn,
  behindNextIn,
  losingIn,
  weakSpotsIn,
  setsAdviceIn,
  shortLineIn,
  weakLineOfIn,
  shortMusclesIn,
  prNearIn,
  withinReachIn
} from './coach';
import { askSaidIn, briefIn, easierTextIn } from './askwords';
import { linesAskIn, sameWeeksSaidIn, weekSaidIn } from './linewords';
import { askCardIn, askLinesIn, askThemIn, cardMaxIn, leadAskIn, linesNowIn, maxFillIn, weekAsksIn } from './lineasks';
import { daysOffIn, easesBackIn, liftStepIn, lastWarmsIn, suggestCoreIn, suggestIn, tapLoadIn } from './engine';
import { hasLoadIn, heavierLoadIn, jumpIn, jumpOfDaysIn, lighterLoadIn, rackStepIn, usualStepIn } from './loadsteps';
import { oddLoadIn, oddRepsIn, lightZeroIn, greyFromIn, greyWIn, effWIn, greyUIn, effUIn } from './oddloads';
import { askedIn, greyRIn, lastRForIn } from './rowask';
import { nextSetsIn, bwNoLoadIn } from './adjust';
import {
  bwAtIn,
  bwLoadIn,
  bwRefIn,
  noBodyIn,
  bwRefLoadIn,
  calStatsIn,
  hardCreditIn,
  isHardIn,
  loadOfIn,
  readLoadIn,
  scoredIn,
  rirEffIn,
  rirEstIn,
  rirUsualIn,
  tonnageIn
} from './setread';
import { allTimeBestsIn, bestsOnIn, prBeforeIn, sinceBackIn, statsUpToIn } from './bests';
import { prReadIn } from './prs';

/** The one model the app runs on: the store's log, the phone's date, and the caches. */
export const LIVE: Model = {
  get s() {
    return state;
  },
  today,
  c: freshCaches()
};

/* LIVE's caches hold what was read from one log, on one day.
   Every place that replaced the log had to remember to drop them, and the sync of the account's rows did not: a
   workout taken in from another phone, or the account's log at a sign-in, was in History while the week's count, the
   records and the next weight stayed the old log's until the app was reopened.
   They were also dropped only when the log changed, so a page left open past
   midnight kept yesterday's readings of days and weeks back ("No clear
   change yet" beside "Last done Sep 22, 4 weeks ago") until the next change.
   Every call through an adapter drops them once the log is another one than
   they were read from, or the clock has left the day they were built on;
   read with Date.now() alone, since an adapter runs thousands of times a
   draw. The first call builds the day's bounds. A change made to the log in
   place is the same log, and drops them itself (invalidate). */
let readFrom: Model['s'] | null = null;
let dayFrom = 0;
let dayTo = 0;
function cachesForNow(): void {
  const now = Date.now();
  if (state === readFrom && now >= dayFrom && now < dayTo) return;
  readFrom = state;
  const d = new Date(now);
  d.setHours(0, 0, 0, 0);
  dayFrom = d.getTime();
  d.setDate(d.getDate() + 1);
  dayTo = d.getTime();
  invalidateIn(LIVE);
}

/** A function of the model as the app calls it: LIVE, its caches of this log and today, then every argument as given. */
export function live<A extends unknown[], R>(f: (M: Model, ...args: A) => R): (...args: A) => R {
  return (...args) => {
    cachesForNow();
    return f(LIVE, ...args);
  };
}

/** The engine and the analytics under their first names, each on LIVE: one
    adapter per moved reader the screens call, and invalidate, which
    clears LIVE's caches after every change to the log. */
export const EX = live(EXIn);
export const appU = live(appUIn);
export const bodyU = live(bodyUIn);
export const fmtBody = live(fmtBodyIn);
export const toDBody = live(toDBodyIn);
export const fromDBody = live(fromDBodyIn);
/** The unit a lift's loads are marked in: its own, else the app's. */
export const liftU = live(liftUIn);
export const activeRoutine = live(activeRoutineIn);
export const exInjury = live(exInjuryIn);
/** Whether the app asks for more at all: Push Me to Progress (pushesIn). */
export const pushes = live(pushesIn);
/** Whether a lift stays at its weight (holdsIn). */
export const holds = live(holdsIn);
export const exName = live(exNameIn);
export const liftOf = live(liftOfIn);
export const itemName = live(itemNameIn);
/** A workout's or a plan's exercise as the screens show it: its lift, by the name of the variation it is done as, if any. */
export function shownEx(x: { exId: string; vr?: string | undefined }): ExerciseLike {
  const e = EX(x.exId);
  return x.vr ? { ...e, name: itemName(x) } : e;
}
export const freeMode = live(freeModeIn);
export const gymOf = live(gymOfIn);
export const injuredSet = live(injuredSetIn);
export const invalidate = live(invalidateIn);
export const deloadToday = live(deloadTodayIn);
export const isRestWeek = live(isRestWeekIn);
/** Whether a date is a rest day, and the span a date is in (breaks.ts). */
export const restDay = live(restDayIn);
export const breakOn = live(breakOnIn);
/** Every deload and rest span of the log, in date order. */
export const spans = live(spansIn);
/** The weekday the lifter's week starts on, 0 Monday to 6 Sunday. */
export const weekFrom = live(weekFromIn);
/** The first day of the lifter's week holding a date: the week every screen shows. */
export const weekStart = live(weekStartIn);
/** The area a lift eases back from on a date after an injury cleared with Ease Back In, or null. */
export const easing = live(easingIn);
export const prof = live(profIn);
export const rirHalfOn = live(rirHalfOnIn);
export const sortedSessions = live(sortedSessionsIn);
export const fromDApp = live(fromDAppIn);
/** A load typed in a lift's unit, in kilograms. */
export const fromDOf = live(fromDOfIn);
export const stepRead = live(stepReadIn);
/** A step as stored, read for a lift in its unit. */
export const stepReadOf = live(stepReadOfIn);
export const toDApp = live(toDAppIn);
/** A load in kilograms in a lift's unit. */
export const toDOf = live(toDOfIn);
export const defPlan = live(defPlanIn);
export const planCredit = live(planCreditIn);
export const planFor = live(planForIn);
export const planSetsPerWeek = live(planSetsPerWeekIn);
export const plannedSets = live(plannedSetsIn);
export const profPlan = live(profPlanIn);
export const profRule = live(profRuleIn);
export const routineUpdates = live(routineUpdatesIn);
/** How many of a day's last workouts left a planned lift out (skippedIn). */
export const skipped = live(skippedIn);
export const hasTarget = live(hasTargetIn);
/** What a muscle with no target is weighed by too: its target, else its usual range (measureIn). */
export const measure = live(measureIn);
export const ownTarget = live(ownTargetIn);
/** A muscle's weekly target on a plan's sets. */
export const targetOn = live(targetOnIn);
export const targetNow = live(targetNowIn);
export const underUsual = live(underUsualIn);
export const unrecordedFit = live(unrecordedFitIn);
export const priority = live(priorityIn);
export const barKg = live(barKgIn);
export const capOf = live(capOfIn);
export const exBarKg = live(exBarKgIn);
export const liftMax = live(liftMaxIn);
export const barReadOf = live(barReadOfIn);
export const loadReadOf = live(loadReadOfIn);
export const typedBoundOf = live(typedBoundOfIn);
export const typedBoundApp = live(typedBoundAppIn);
export const gymRack = live(gymRackIn);
export const rackTol = live(rackTolIn);
export const fmtWApp = live(fmtWAppIn);
/** A load in kilograms as a lift shows it, in its unit. */
export const fmtWOf = live(fmtWOfIn);
export const loadLabel = live(loadLabelIn);
/** A load already lifted, as it was typed: its unit named when it is not the lift's. */
export const typedLabel = live(typedLabelIn);
export const listLabel = live(listLabelIn);
/** A load already lifted in a sentence, its unit always said (saidLoadIn). */
export const saidLoad = live(saidLoadIn);
export const IDX = live(IDXIn);
export const allTimeBests = live(allTimeBestsIn);
/** A lift's records on one of its machines, by its key. */
export const bestsOn = live(bestsOnIn);
export const sinceBack = live(sinceBackIn);
export const bwAt = live(bwAtIn);
export const bwLoad = live(bwLoadIn);
export const bwRef = live(bwRefIn);
/** Whether a bodyweight lift has no weigh-in to read (noBodyIn). */
export const noBody = live(noBodyIn);
export const bwRefLoad = live(bwRefLoadIn);
export const calStats = live(calStatsIn);
export const dateIndex = live(dateIndexIn);
export const hardCredit = live(hardCreditIn);
export const isHard = live(isHardIn);
export const liftRead = live(liftReadIn);
/** Where a lift's goal stands on the live log (goals.ts). */
export const goalState = live(goalStateIn);
/** The lifts a PR is within reach of, as Stats' Work Toward lists them. */
export const withinReach = live(withinReachIn);
/** The PR near on a lift at what it is asked, or null (coach.ts). */
export const prNear = live(prNearIn);
export const draftMachine = live(draftMachineIn);
export const liftMachines = live(liftMachinesIn);
/** A lift with one of its machines' settings, by its key; and the machine it is on now. */
export const exOn = live(exOnIn);
export const machineKey = live(machineKeyIn);
export const machineToSave = live(machineToSaveIn);
export const cycleState = live(cycleStateIn);
export const cycleProjection = live(cycleProjectionIn);
export const weekPlan = live(weekPlanIn);
export const weekSlots = live(weekSlotsIn);
export const weekSkipped = live(weekSkippedIn);
/** The workout Today offers with none picked, the one every screen calls due. */
export const offeredDay = live(offeredDayIn);
/** What Today's card is about (cardIn); a gap in the log worth asking about (gapIn); and the workout of the split longest left alone (lapsedIn). */
export const todayCard = live(cardIn);
export const logGap = live(gapIn);
export const lapsed = live(lapsedIn);
export const nextWith = live(nextWithIn);
export const planAhead = live(planAheadIn);
/** What each date was, is or will be: the one reading the week bar, This Week and the calendar draw. */
export const dayStates = live(dayStatesIn);
export const dueThen = live(dueThenIn);
/** Whether a routine was begun (planBegunIn), and where plans begin in this log (plansBegunIn). */
export const planBegun = live(planBegunIn);
/** Whether a day of this week was due when it came (wasDueIn). */
export const wasDue = live(wasDueIn);
export const plansBegun = live(plansBegunIn);
export const sessionMuscleSets = live(sessionMuscleSetsIn);
export const rolling7 = live(rolling7In);
export const recovery = live(recoveryIn);
export const rankDays = live(rankDaysIn);
export const dayWhy = live(dayWhyIn);
export const sessionMuscles = live(sessionMusclesIn);
export const rankExercises = live(rankExercisesIn);
export const exReasons = live(exReasonsIn);
export const strengthPick = live(strengthPickIn);
export const swapCands = live(swapCandsIn);
export const eqPlan = live(eqPlanIn);
export const recentExIds = live(recentExIdsIn);
export const trimPlan = live(trimPlanIn);
export const sessLeftMin = live(sessLeftMinIn);
export const loadOf = live(loadOfIn);
export const prBefore = live(prBeforeIn);
export const prRead = live(prReadIn);
export const readLoad = live(readLoadIn);
export const scored = live(scoredIn);
export const rirEff = live(rirEffIn);
export const rirEst = live(rirEstIn);
export const rirUsual = live(rirUsualIn);
export const sessionWords = live(sessionWordsIn);
export const setsBefore = live(setsBeforeIn);
export const statsUpTo = live(statsUpToIn);
export const tonnage = live(tonnageIn);
export const weekSessions = live(weekSessionsIn);
export const dayMinutes = live(dayMinutesIn);
export const pace = live(paceIn);
export const paceRatios = live(paceRatiosIn);
export const sessModelMin = live(sessModelMinIn);
export const actualAvg4 = live(actualAvg4In);
/** This block and the one before it on Stats. */
export const blocks = live(blocksIn);
export const avgFirstWeek = live(avgFirstWeekIn);
export const avgWait = live(avgWaitIn);
export const avgWeeks = live(avgWeeksIn);
export const firstFullWeek = live(firstFullWeekIn);
export const lastLighterWeek = live(lastLighterWeekIn);
export const fullWeeks = live(fullWeeksIn);
export const logBack = live(logBackIn);
export const logStart = live(logStartIn);
export const muscleStatus = live(muscleStatusIn);
export const recentLighter = live(recentLighterIn);
export const regionBalance = live(regionBalanceIn);
export const weekNeed = live(weekNeedIn);
/** What kind of week the one starting on a date was, the one reading every screen shares (weekReadIn). */
export const weekKind = live(weekKindIn);
/** The word under a week on the weekly charts, or null (weekReadIn). */
export const weekWord = live(weekWordIn);
/** The planned sessions done and asked for over the last full weeks (adherenceIn). */
export const adherence = live(adherenceIn);
/** Why the streak stands at 0, or the workout it waits on, or null (streakWhyIn). */
export const streakWhy = live(streakWhyIn);
/** The sessions a week planned as its own sessions recorded it, or null (weekRecordedIn). */
export const weekRecorded = live(weekRecordedIn);
export const weekRoutine = live(weekRoutineIn);
export const weekStats = live(weekStatsIn);
export const weekStreak = live(weekStreakIn);
/** What the live log has earned and what is in sight (rewards.ts). */
export const rewards = live(rewardsIn);
/** What a workout of the live log crossed (rewards.ts). */
export const crossed = live(crossedIn);
export const weeksAvg = live(weeksAvgIn);
export const coach = live(coachIn);
export const setsAdvice = live(setsAdviceIn);
export const shortMuscles = live(shortMusclesIn);
export const shortLine = live(shortLineIn);
export const weakLineOf = live(weakLineOfIn);
export const liftsMoving = live(liftsMovingIn);
export const newLift = live(newLiftIn);
/** The lighter week worth offering today, and why, or null (lighterOfferIn). */
export const lighterOffer = live(lighterOfferIn);
/** The days a workout may have been a lighter week's, never said (lighterDoneIn). */
export const lighterDone = live(lighterDoneIn);
/** A muscle's strength in words (musTrendIn). */
export const musTrend = live(musTrendIn);
/** What to do next for a lift with no gain or going down (behindNextIn). */
export const behindNext = live(behindNextIn);
export const losing = live(losingIn);
export const weakSpots = live(weakSpotsIn);
export const daysOff = live(daysOffIn);
export const easierText = live(easierTextIn);
export const heavierLoad = live(heavierLoadIn);
/** Where minus or plus takes a set's load, one step a lift. */
export const tapLoad = live(tapLoadIn);
/** How far a lift goes up from the load it was last done at, for Load Step. */
export const liftStep = live(liftStepIn);
/** How far a lift goes up from a load, for the demo's log. */
export const usualStep = live(usualStepIn);
export const jumpOfDays = live(jumpOfDaysIn);
export const liftJump = live(jumpIn);
/** Whether a load is one the lift has. */
export const hasLoad = live(hasLoadIn);
export const oddLoad = live(oddLoadIn);
export const oddReps = live(oddRepsIn);
export const greyR = live(greyRIn);
export const asked = live(askedIn);
export const lastRFor = live(lastRForIn);
export const lightZero = live(lightZeroIn);
/** A row's grey load, and what its load is or will be, with their units, on the workout's date. */
export const greyFrom = live(greyFromIn);
export const greyW = live(greyWIn);
export const effW = live(effWIn);
export const greyU = live(greyUIn);
export const effU = live(effUIn);
export const nextSets = live(nextSetsIn);
export const bwNoLoad = live(bwNoLoadIn);
export const lighterLoad = live(lighterLoadIn);
export const rackStep = live(rackStepIn);
export const suggestCore = live(suggestCoreIn);
/** The warm-ups a lift had in its last workout (lastWarmsIn). */
export const lastWarms = live(lastWarmsIn);
export const suggest = live(suggestIn);
export const easesBack = live(easesBackIn);
/** What every line of a lift's plan is asked next, with where the plan stands (lineasks.ts); its next lines alone; and those lines asked again after the sets done today. */
export const askLines = live(askLinesIn);
export const linesNow = live(linesNowIn);
export const askThem = live(askThemIn);
/** What a card of the workout open is asked now, from the sets done on it. */
export const askCard = live(askCardIn);
/** What a lift is asked, short enough to stand beside its name (briefIn). */
export const brief = live(briefIn);
/** What a line of a lift's sets is asked, in full (askSaidIn). */
export const askSaid = live(askSaidIn);
/** What a lift of several lines is asked, in one line (linesAskIn). */
export const linesAsk = live(linesAskIn);
/** What every week of a lift's plan asks (weekAsksIn); a week in one line; and weeks that come out at one weight. */
export const weekAsks = live(weekAsksIn);
export const weekSaid = live(weekSaidIn);
export const sameWeeksSaid = live(sameWeeksSaidIn);
/** What a lift is asked by its leading line (leadAskIn). */
export const leadAsk = live(leadAskIn);
/** Where the plan of a card on percentages stands, or null on any other. */
export const cardMax = live(cardMaxIn);
/** The training max a lift's own best of late fills in (lineasks.ts maxFillIn). */
export const maxFill = live(maxFillIn);
