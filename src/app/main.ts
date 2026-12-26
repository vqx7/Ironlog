/* The page's start: the bundle's entry. Every module runs nothing on
   import, so the page starts here, in this order:
   the page given its draw and its sheets, storage and sync's effects, the
   saved log read and the sync started, the fields and the update bar, the
   account's listeners, the page's own, the tips', every screen's taps and
   fields, the session screen's, the sections' handles; then the one-time
   fixes of an older build's log, the suites' hook, the first draw, the
   screen kept on, the rest timer resumed, the account, and Undo's steps. */

import { picsStart, picsTidy } from './pics';
import { ACT, eventListeners, pageListeners } from './events';
import { afterSheet, renderInner, sectionsStart, SHEETS } from './screens';
import { pullStart } from './week';
import { APP_NAME, SITE_HOST, THREE_URLS } from './config';
import { html, render as drawLine } from 'lit-html';
import { addDays, andList, today } from './util';
import {
  BANDS,
  COMMON,
  COMMON_TIP,
  EQUIP,
  exJoints,
  HARD_EX,
  isCommon,
  isCompound,
  libExercises,
  loadMode,
  MK,
  ML,
  nameMatch,
  noE1,
  patternOf,
  profHeavy,
  TRACK_ONLY
} from './library';
import {
  dayLabel,
  daySets,
  dropStarter,
  planItemOf,
  plannedPerWeek,
  planSetsOf,
  nextTrainIdx,
  pmNameOf,
  pwOf,
  routineFromTemplate,
  routineSig,
  ssLetters,
  templateBefore,
  templateRest,
  templateSigsBefore,
  TEMPLATES,
  tplCountLine,
  trainOn,
  withPlanSets
} from './routines';
import {
  BACK_DAYS,
  e1,
  e1inv,
  fitE,
  jumpCap,
  lighter,
  offTarget,
  PACE_DAYS,
  PACE_MIN,
  PACE_N,
  repFloor,
  rtfAt,
  rtfBand,
  rtfOf,
  sameRR,
  setCredit,
  setSecs,
  setupSecs,
  workLoad
} from './formulas';
import { EXTRA_MAX, sessCmp } from './records';
import { dbListOf, gymClean, platesPerSide } from './gym';
import { goalOf } from './judge';
import { kindFields, kindOf, kindable, platesMode } from './library';
import { FOCUS_MAX, PROF_DAYS, profClean } from './profile';
import { editFp, hintOnce, joinAdjacent, overSets, savedEx, whyTarget } from './session';
import { sameExOnce } from './machines';
import { estInLoad, loadNote, loadWords } from './loads';
import { prName } from './prs';
import { aboveMax, belowMin } from './volume';
import { impDate, impFromTable, impFromText, impHeader, impNorm, impRows, impTextSets, impXlsx } from './importing';
import { fmtDate, rangeWords, repSpan, sessTm } from './format';
import { sessionWord } from './analytics';
import { avgWeeksTxt } from './weeks';
import { musTrend } from './coach';
import { chunksOf } from './chunks';
import { Hx, storedJson } from './merge';
import { acct, cloud, setFx, setState, state, ui } from './store';
import {
  activeRoutine,
  actualAvg4,
  allTimeBests,
  appBand,
  appU,
  stuckNext,
  avgFirstWeek,
  avgWait,
  avgWeeks,
  bandOf,
  barKg,
  barReadOf,
  blocks,
  bodyU,
  breakOn,
  bwAt,
  bwLoad,
  bwNoLoad,
  bwRef,
  bwRefLoad,
  calStats,
  capOf,
  coach,
  cycleState,
  dateIndex,
  dayMinutes,
  dayReasons,
  daysOff,
  defBand,
  defPlan,
  deloadDue,
  deloadToday,
  draftMachine,
  dropOnlyLift,
  easierText,
  easing,
  easesBack,
  effU,
  effW,
  eqPlan,
  EX,
  exBarKg,
  exInjury,
  exName,
  itemName,
  liftOf,
  exReasons,
  fatigueCall,
  fatigueStalls,
  firstFullWeek,
  fitFloors,
  fmtBody,
  fmtWApp,
  fmtWOf,
  freeMode,
  fromDApp,
  fromDBody,
  fromDOf,
  greyU,
  greyFrom,
  greyW,
  gymOf,
  gymRack,
  hardCredit,
  hasTarget,
  heavierLoad,
  IDX,
  incOf,
  injuredSet,
  invalidate,
  isHard,
  isRestWeek,
  lastLighterWeek,
  liftMachines,
  liftMax,
  liftRead,
  withinReach,
  liftsMoving,
  liftU,
  lighterLoad,
  lightZero,
  listLabel,
  loadLabel,
  loadOf,
  loadReadOf,
  logBack,
  logStart,
  machineToSave,
  movers,
  muscleStatus,
  nextSets,
  noBody,
  oddLoad,
  oddReps,
  oldOwnTargets,
  pace,
  paceRatios,
  planCredit,
  planFor,
  plannedSets,
  planSetsPerWeek,
  prFrame,
  prLoad,
  prof,
  profPlan,
  profRule,
  progStep,
  rackStep,
  rackTol,
  rankDays,
  rankExercises,
  recentExIds,
  recentLighter,
  recovery,
  refit,
  regionBalance,
  restDay,
  rirEff,
  rirEst,
  rirHalfOn,
  rirUsual,
  rolling7,
  routineUpdates,
  saidLoad,
  sessionMuscles,
  sessionMuscleSets,
  sessionWords,
  sessLeftMin,
  sessModelMin,
  sinceBack,
  sortedSessions,
  spans,
  stalledIds,
  stallWeeks,
  stallWords,
  statsUpTo,
  stepLoad,
  stepRead,
  stepReadOf,
  strengthPick,
  suggest,
  askFor,
  suggestCore,
  swapCands,
  tapStep,
  toDApp,
  toDBody,
  toDOf,
  tonnage,
  trimPlan,
  typedBoundApp,
  typedBoundOf,
  typedLabel,
  verdict,
  weekNeed,
  weekKind,
  weekWord,
  adherence,
  streakWhy,
  weekRecorded,
  weekRoutine,
  weeksAvg,
  weekSessions,
  weekFrom,
  weekStart,
  weekStats,
  weekStreak,
  greyR,
  asked,
  lastRFor
} from './live';
import { joinExercises, keepExtra, normalize, plainTemplate, starterRoutine, starterSigs } from './normalize';
import {
  APP_INSTALLED,
  asideList,
  backupDue,
  device,
  ENV,
  KEY,
  log,
  logBuf,
  logCut,
  prefSet,
  snapshot,
  storageStart,
  undoForget,
  undoRestore,
  undoStack,
  saveStateNow
} from './storage';
import {
  assemble,
  baseOf,
  cloudFlush,
  cloudInit,
  cloudPull,
  cloudStop,
  cq,
  hasUnsent,
  mergeChunk,
  saveNow,
  syncStart,
  takeOlder,
  withTimeout
} from './sync';
import { LOG_DB, kept, logBusy, onSlowOpen, openLog, storedIs, storedText, WAL_KEY } from './logstore';
import { writeLocal } from './save';
import { act, undoNext } from './act';
import { fitTargets, oldFloors } from './targets';
import { FB_CTX_MAX } from './feedback';
import { effShow, rirScale } from './effort';
import { noteOnce, say, sayWith, toast, toastHide, toastPending, undoToastHide } from './toast';
import { timer, timerResume, wakeOn } from './timer';
import { tipsStart } from './tips';
import { howToUrl } from './sheetslift';
import { liftTrend } from './sheetsexercise';
import { installSheet, siteHost } from './sheetsapp';
import {
  bestLine,
  cycleProjection,
  effTgt,
  fmtDateLong,
  goalState,
  libFiltered,
  noLog,
  prsWithin,
  recent4w,
  regionSrc,
  routineClutter,
  sessionLength,
  sessionsOn,
  setShort,
  setStr,
  sizeRows,
  sizeWhat,
  tonnageNow,
  weekPlan,
  weekSlots,
  weekSkipped,
  planAhead,
  bestSet
} from './display';
import { markupOf, viewStart } from './view';
import {
  ask,
  closeModal,
  lostShow,
  openModal,
  render,
  rerenderKeepScroll,
  setRoot,
  setSaveState,
  setSheets
} from './page';
import { updateStart } from './update';
import { bwEvery, profApplyList, profMoveBands, SAFETY_TXT } from './settings';
import { planEvidenceNote, sessionCapNote } from './plan';
import { bestsBoard, exHeadline, goalLine, whtrLine } from './stats';
import { B3, B3_PARTS, exMusParts, map3dColors, map3dPick } from './map';
import { bwDueCard, obActive, obGate, obTour, parseHeight } from './today';
import {
  adjOn,
  blockProgress,
  calDueIdx,
  draftBack,
  draftPlanMin,
  fillSets,
  lastNoteOf,
  livePR,
  loadIn,
  mixCheck,
  moveBlock,
  newBlock,
  oldFilled,
  orderAt,
  orderRun,
  parseSets,
  prBeat,
  refreshEx,
  remainMin,
  rowBlank,
  shortPlan
} from './worksets';
import { readyCard } from './workout';
import { fbContext, fbShrink } from './report';
import { rowsBusy, rowsDiag } from './rows';
import { LEVEL } from './rowsnotes';
import { errlogStart } from './errlog';
import { timed } from './timing';
import { accountStart, acctInit, syncLine, waiting } from './account';
import { impBuild, impMatch, importData, impStart, routineFromLog } from './importflow';
import { makeDemo } from './demo';
import { exportCSV, trashTidy } from './actsapp';
import { parkTidy } from './park';
import { applyPick, swapPlan } from './actspick';
import type { State } from './store';
import type { DraftBlock } from './types';
import { workoutStart } from './workfields';
import { onUnitSteps, unitOnGrid } from './units';
import {
  skipOf,
  skipsIn,
  sortedBreaks,
  spanDays,
  spanOn,
  spansOf,
  withEnded,
  withGaps,
  withSkip,
  withSpan,
  withoutDays
} from './breaks';
import { frameSettle, frameStart, pageTo, pageY } from './frame';

declare global {
  interface Window {
    /** The suites' way in (CLAUDE.md, Code): the log, the engine and the screens' parts, by name. */
    __ironlog?: unknown;
    /** Called by the page's library loader (03-body.html) once SortableJS or Chart.js has loaded or failed. */
    __onLib?: ((which: string) => void) | undefined;
    /** Called by the installed app's install listener (scripts/build.js) when the browser makes or withdraws its offer. */
    ironlogInstallReady?: (() => void) | undefined;
    /** Called by the installed app's start script (scripts/build.js) with an error of its own, to keep in the error log. */
    ironlogLog?: ((area: string, e: unknown) => void) | undefined;
  }
}

/** Records the floors of a fit made before r44 that are not recorded yet, inside `act`; whether it did (the suites' fitRecordOld). */
function recordOldFloors(): boolean {
  const fit = oldFloors();
  // The app's own fix, no edit (act's `app`).
  if (fit)
    act(
      () => {
        state.settings.bandsFit = fit;
      },
      { core: true, app: true }
    );
  return !!fit;
}
/** Whether this page is inside another page's frame; a frame whose top cannot be read is read as framed. */
function framed(): boolean {
  try {
    return window.top !== window.self;
  } catch (e) {
    // Reading the top window was refused: only a frame is refused that, so it is one.
    return true;
  }
}
/* Inside another page's frame: GitHub Pages sends no header and a policy set in the page cannot
   set frame-ancestors, so the app refuses to run there itself. A page that framed it could otherwise show the log
   (it shares the site's storage when it is on the same site) and lay its own buttons over the app's, to have a tap
   land where the lifter cannot see. Nothing starts: no log is read or drawn, no storage written, no account; one
   line says where to open the app, and the header, the tabs and the bars stay hidden. */
/** Draws only the line saying to open the app in its own window. */
function refuseFramed(): void {
  for (const id of ['tabs', 'updbar', 'timer', 'modal', 'toast', 'tip']) {
    const el = document.getElementById(id);
    if (el) el.hidden = true;
  }
  const top = document.querySelector('header.top');
  if (top instanceof HTMLElement) top.hidden = true;
  const view = document.getElementById('view');
  if (view)
    drawLine(
      html`<div class="card"><p class="u-m0">${APP_NAME} opens only in its own window, not inside another page. Open ${SITE_HOST} in your browser or from your home screen.</p></div>`,
      view
    );
}
/** Fixes of a log an older build saved, made once at start (below). */
function oldLogFixes(): void {
  /* Fixes of a log an older build saved, once, on this device's state, each
     made only when it changes something (a save is also a sync, so one at
     every start would send the log each time), and inside `act`, as every
     change to the log is, never written and saved by hand. */
  // Floors from a first-run pick made before r44 recorded them (oldFloors).
  try {
    recordOldFloors();
  } catch (e) {
    log('fitRecordOld', e);
  }
  // Targets fitted to a cycle by the reading of its plan builds before r54 made follow the current one (refit, src/app/profile.ts).
  try {
    const rf = refit();
    // The app's own fix, no edit (act's `app`).
    if (rf)
      act(
        () => {
          const b = state.settings.bands;
          // In the muscles' order, the order refit gives them in.
          for (const m of MK) {
            const v = rf.bands[m];
            if (v) b[m] = [v[0], v[1]];
          }
          if (Object.keys(rf.fit).length) state.settings.bandsFit = rf.fit;
          else delete state.settings.bandsFit;
        },
        { core: true, app: true }
      );
  } catch (e) {
    log('refit', e);
  }
  // Targets typed on a build that recorded none as the lifter's, recorded so (oldOwnTargets, src/app/profile.ts).
  try {
    const add = oldOwnTargets();
    // The app's own fix, no edit (act's `app`).
    if (add)
      act(
        () => {
          const o = state.settings.ownTargets || [];
          // In the muscles' order, as Set a target keeps them.
          state.settings.ownTargets = MK.filter(x => o.includes(x) || add.includes(x));
        },
        { core: true, app: true }
      );
  } catch (e) {
    log('ownTargets', e);
  }
  // The loads an older build filled in the workout in progress, marked as its own or the lifter's (oldFilled, src/app/worksets.ts).
  try {
    const rows = oldFilled();
    // The app's own fix, no edit (act's `app`).
    if (rows)
      act(
        () => {
          for (const [x, app] of rows) x.ap = app ? x.w : null;
        },
        { inProgress: true, app: true }
      );
  } catch (e) {
    log('oldFilled', e);
  }
}

/** The date of the workout open, which a row read from the suites' hook belongs to; today with none open. */
const onDate = (): string => (state.draft ? state.draft.date : today());
/** How the suites reach in (CLAUDE.md, Code: keep it): the functions and values they call and read, by name. */
function exposeForTests(): void {
  window.__ironlog = {
    act,
    frameSettle,
    pageY,
    pageTo,
    rowsBusy,
    rowsDiag,
    // The level of sync this build asks an account for (rowsnotes.ts LEVEL), which the suites write layouts around.
    rowsLevel: LEVEL,
    undoNext,
    liftRead,
    draftMachine,
    liftMachines,
    machineToSave,
    nextSets,
    bwNoLoad,
    withTimeout,
    B3_PARTS,
    THREE_URLS,
    platesPerSide,
    goalOf,
    kindable,
    kindOf,
    kindFields,
    get state() {
      return state;
    },
    set state(v: State) {
      setState(v);
    },
    fbContext,
    FB_CTX_MAX,
    logCut,
    logBuf,
    log,
    dateIndex,
    sessionsOn,
    bestLine,
    whyTarget,
    recent4w,
    weekSessions,
    fmtDate,
    fmtDateLong,
    fbShrink,
    orderAt,
    orderRun,
    dropOnlyLift,
    profHeavy,
    appBand,
    fitRecordOld: recordOldFloors,
    prof,
    profClean,
    profRule,
    profPlan,
    defPlan,
    defBand,
    profMoveBands,
    profApplyList,
    strengthPick,
    PROF_DAYS,
    FOCUS_MAX,
    estInLoad,
    keepExtra,
    EXTRA_MAX,
    draftPlanMin,
    pace,
    paceRatios,
    sessModelMin,
    PACE_N,
    PACE_DAYS,
    PACE_MIN,
    plainTemplate,
    trashTidy,
    ENV,
    KEY,
    // Where the log is kept (logstore.ts): its text as a reload reads it, the write-ahead copy's key, the database.
    storedText,
    storedIs,
    // The save on this phone alone, no edit noted (save.ts): how a suite puts a log on the phone as stored.
    writeLocal,
    WAL_KEY,
    LOG_DB,
    logKept: kept,
    logBusy,
    saveStateNow,
    COMMON,
    COMMON_TIP,
    isCommon,
    bwEvery,
    isRestWeek,
    sessCmp,
    avgWeeks,
    weekStreak,
    weekRecorded,
    coach,
    noLog,
    adjOn,
    bwAt,
    newBlock,
    cycleState,
    sortedSessions,
    addDays,
    loadIn,
    gymRack,
    gymClean,
    dbListOf,
    capOf,
    refreshEx,
    effShow,
    rirScale,
    setStr,
    libExercises,
    obGate,
    obTour,
    andList,
    belowMin,
    aboveMax,
    starterRoutine,
    starterSigs,
    exBarKg,
    liftMax,
    barReadOf,
    loadReadOf,
    typedBoundOf,
    typedBoundApp,
    regionSrc,
    fitTargets,
    firstFullWeek,
    moveBlock,
    BANDS,
    installSheet: (m: Parameters<typeof installSheet>[0]) => markupOf(installSheet(m)),
    siteHost,
    // A row's grey load and what it is or will be, with their units: on the date given, else the open workout's, as the screen reads it.
    greyFrom: (b: DraftBlock, si: number, date?: string) => greyFrom(b, si, date ?? onDate()),
    greyW: (b: DraftBlock, si: number, date?: string) => greyW(b, si, date ?? onDate()),
    effW: (b: DraftBlock, si: number, date?: string) => effW(b, si, date ?? onDate()),
    greyU: (b: DraftBlock, si: number, date?: string) => greyU(b, si, date ?? onDate()),
    effU: (b: DraftBlock, si: number, date?: string) => effU(b, si, date ?? onDate()),
    greyR,
    asked,
    lighterLoad,
    heavierLoad,
    incOf,
    swapPlan,
    planSetsPerWeek,
    weekNeed,
    weekKind,
    weekWord,
    adherence,
    streakWhy,
    restDay,
    breakOn,
    spans,
    deloadDue,
    easing,
    easesBack,
    weekSlots,
    weekSkipped,
    planAhead,
    stepRead,
    e1inv,
    rtfAt,
    rtfOf,
    rtfBand,
    calStats,
    rirEff,
    isHard,
    setCredit,
    tonnage,
    loadMode,
    loadWords,
    loadNote,
    progStep,
    jumpCap,
    setSecs,
    setupSecs,
    recovery,
    rolling7,
    rankDays,
    rankExercises,
    exReasons,
    recentExIds,
    trimPlan,
    isCompound,
    patternOf,
    noE1,
    whtrLine: (p: Parameters<typeof whtrLine>[0]) => markupOf(whtrLine(p)),
    exHeadline: (id: string) => markupOf(exHeadline(id)),
    remainMin,
    shortPlan,
    weekPlan,
    cycleProjection,
    lastLighterWeek,
    avgFirstWeek,
    avgWait,
    stallWeeks,
    weeksAvg,
    fitFloors,
    refit,
    regionBalance,
    parseHeight,
    mixCheck,
    swapCands,
    eqPlan,
    exportCSV,
    importData,
    chunksOf,
    assemble,
    sessionMuscles,
    TRACK_ONLY,
    hasTarget,
    cloud,
    Hx,
    mergeChunk,
    baseOf,
    sync: () => cq(cloudPull),
    TEMPLATES,
    lastRFor,
    impDate,
    impRows,
    impNorm,
    impMatch,
    impFromText,
    impFromTable,
    impHeader,
    impBuild,
    impStart,
    impXlsx,
    parseSets,
    undoStack,
    undoRestore,
    undoForget,
    allTimeBests,
    sinceBack,
    bestsBoard: () => {
      const b = bestsBoard();
      return { n: b.n, html: markupOf(b.html) };
    },
    obActive,
    fmtW: fmtWApp,
    fmtWApp,
    fmtWOf,
    rirUsual,
    rirEst,
    routineFromTemplate,
    plannedSets,
    map3d: () => ({
      state: B3.state,
      fail: B3.fail,
      meshes: B3.meshes.length,
      yaw: B3.yaw,
      glow: Object.entries(B3.mats)
        .filter(([, mt]) => mt.emissiveIntensity > 0)
        .map(([m]) => m),
      canvas: !!document.querySelector('#bm3d canvas'),
      colors: Object.fromEntries(Object.entries(B3.mats).map(([m, mt]) => [m, '#' + mt.color.getHexString()])),
      pick: (x: number, y: number) => map3dPick(x, y),
      want: map3dColors()
    }),
    hasUnsent,
    cloudState: () => ({ on: cloud.on, status: cloud.status, err: cloud.err, uid: cloud.uid, acct: cloud.acct }),
    acctUser: () => acct.user,
    acctWaiting: waiting,
    flush: () => cq(cloudFlush),
    cloudInit,
    cloudStop,
    asideList,
    backupDue,
    routineUpdates,
    planFor,
    platesMode,
    IDX,
    suggest,
    askFor,
    e1,
    render,
    ACT,
    ui,
    makeDemo,
    invalidate,
    normalize,
    bestSet,
    // The log as it is saved and sent (units its numbers give left out), for checks that read the save back.
    storedJson,
    snapshot,
    saveNow,
    timer,
    weekStats,
    weekFrom,
    weekStart,
    today,
    EX,
    blockProgress,
    dayMinutes,
    tonnageNow,
    livePR,
    movers,
    stalledIds,
    verdict,
    fatigueCall,
    muscleStatus,
    actualAvg4,
    plannedPerWeek,
    fillSets,
    lastNoteOf,
    sizeRows,
    sessionMuscleSets,
    sessionCapNote: (d: Parameters<typeof sessionCapNote>[0]) => markupOf(sessionCapNote(d)),
    routineClutter,
    // Given a row's block too, as the suites call it for any build.
    rowBlank: (_b: DraftBlock, x: DraftBlock['sets'][number]) => rowBlank(x),
    dayReasons,
    impTextSets,
    liftTrend: (id: string) => markupOf(liftTrend(id)),
    prsWithin,
    activeRoutine,
    rackStep,
    repFloor,
    sessionLength,
    prBeat,
    exInjury,
    exJoints,
    openModal,
    EQUIP,
    HARD_EX,
    recentLighter,
    planEvidenceNote: (pv: Parameters<typeof planEvidenceNote>[0]) => markupOf(planEvidenceNote(pv)),
    howToUrl,
    editFp,
    toast,
    toastHide,
    joinExercises,
    toastPending,
    noteOnce,
    timed,
    SAFETY_TXT,
    libFiltered,
    nameMatch,
    workLoad,
    fitE,
    lighter,
    offTarget,
    sessionWord,
    sessionWords,
    dayLabel,
    daySets,
    ssLetters,
    routineSig,
    tplCountLine,
    pwOf,
    planSetsOf,
    withPlanSets,
    dropStarter,
    trainOn,
    planItemOf,
    nextTrainIdx,
    pmNameOf,
    fatigueStalls,
    avgWeeksTxt,
    routineFromLog,
    repSpan,
    rangeWords,
    calDueIdx,
    readyCard,
    sameRR,
    hintOnce,
    overSets,
    rackTol,
    daysOff,
    BACK_DAYS,
    prName,
    sessTm,
    effTgt,
    bwDueCard: () => markupOf(bwDueCard()),
    applyPick,
    joinAdjacent,
    sameExOnce,
    savedEx,
    goalState,
    goalLine: (id: string) => markupOf(goalLine(id)),
    bwRefLoad,
    ML,
    exMusParts,
    musTrend,
    U: appU,
    appU,
    liftU,
    toD: toDApp,
    toDApp,
    fromD: fromDApp,
    fromDApp,
    toDOf,
    fromDOf,
    fmtBody,
    bodyU,
    toDBody,
    fromDBody,
    typedLabel,
    listLabel,
    // A load already lifted in a sentence, the targets an older build typed to record, and a load put on a unit's 0.05 steps,
    // so tests/engine.js compares the page's answers with Node's.
    saidLoad,
    oldOwnTargets,
    onUnitSteps,
    stepReadOf,
    loadLabel,
    exName,
    liftOf,
    itemName,
    planCredit,
    gymOf,
    deloadToday,
    // Take a Break's lists (breaks.ts), plain functions tests/engine.js compares with the page's.
    spansOf,
    spanOn,
    spanDays,
    withoutDays,
    withSpan,
    withEnded,
    withGaps,
    withSkip,
    skipOf,
    sortedBreaks,
    skipsIn,
    freeMode,
    injuredSet,
    prLoad,
    statsUpTo,
    bwRef,
    weekRoutine,
    logBack,
    logStart,
    easierText,
    barKg,
    suggestCore,
    loadOf,
    bwLoad,
    hardCredit,
    rirHalfOn,
    prFrame,
    stallWords,
    stuckNext,
    oddLoad,
    oddReps,
    lightZero,
    // Names added since r63 go last, so the earlier builds' suites find theirs in their order (tests/r63.js section 4).
    templateBefore,
    templateRest,
    templateSigsBefore,
    bandOf,
    picsTidy,
    // A set as the app writes it, by the lift's id: Today's Lifts moving is checked against it.
    // A suite gives a number alone: read in the unit its 0.05 steps say, as a load the app made is.
    setShortOf: (id: string, w: number, r: number): string => setShort(EX(id), { w, r, u: unitOnGrid(w) }),
    // Today's Lifts moving, so tests/engine.js compares the page's answer with the engine's in Node.
    liftsMoving,
    // Stats' Within Reach, the same way.
    withinReach,
    // Whether a bodyweight lift has no weigh-in to read, so tests/engine.js compares it with Node's.
    noBody,
    // The tape row's sentence and the one count of minutes left.
    sizeWhat,
    sessLeftMin,
    // This block vs last, so tests/r83.js reads the blocks against a log worked out by hand, and the next
    // load minus and plus step to, so tests/engine.js compares the page's answer with Node's.
    blocks,
    stepLoad,
    tapStep
  };
}

/** The first draw, then what waits on the page being up: the screen kept on, the rest timer, the account, Undo's steps and the pictures. */
function firstDraw(): void {
  render();
  // The page's start, from the moment it began to load to its first draw (timing.ts).
  timed('start', performance.now());
  wakeOn();
  timerResume();
  cloudInit();
  acctInit().catch((e: unknown) => {
    log('auth', e);
  });
  undoRestore().catch((e: unknown) => {
    log('undo-load', e);
  });
  // Pictures on notes are read once the page is up; a page that names any is drawn again with them.
  picsStart().then(
    () => {
      const named = (x: { pics?: string[] | undefined; ex: { pics?: string[] | undefined }[] }): boolean =>
        !!(x.pics && x.pics.length) || x.ex.some(b => !!(b.pics && b.pics.length));
      if ((state.draft && named(state.draft)) || state.sessions.some(named)) rerenderKeepScroll();
    },
    (e: unknown) => {
      log('pics-read', e);
    }
  );
}

/** The page's start, in its order (above); run only when the page is not inside another page's frame. */
/** Whether the page has been drawn once (start): Today's line waits while the update bar shows, so the bar coming or going draws Today again from then. */
let drawn = false;
async function start(): Promise<void> {
  /* The page (page.ts) draws the tabs and the sheets from these two tables,
     which know every screen and sheet; given first, before anything can
     draw. */
  setRoot(renderInner);
  setSheets(SHEETS, afterSheet);
  /* The storage and sync modules reach the page through this
     one object (fx, store.ts): filled before anything that could call an
     effect runs. Then what the storage and sync parts ran as the page loaded,
     in their order: the save read into the store, the sync notes, the device
     id, the listeners. */
  /* Every message storage and sync raise is news about the log (a sync's notes, a workout set aside), which the toast
     never loses (toast.ts): the registry says so of each (messages.ts, by 'news'). */
  setFx({
    render,
    rerenderKeepScroll,
    say,
    sayWith,
    undoToastHide,
    setSaveState,
    syncLine,
    obGate,
    ask,
    closeModal,
    draftBack
  });
  // The app's error log listens from the first error recorded (errlog.ts).
  errlogStart();
  /* What the installed app's start script calls, given before the log is read below: the service worker can answer
     while the database is still opening, and its news (an update waiting, its own error) would be lost. Today is drawn
     again for the bar only once it has been drawn. */
  window.ironlogLog = (area, e) => log(area, e);
  updateStart(() => {
    if (drawn && ui.tab === 'today') rerenderKeepScroll();
  });
  // The log is read from the database before anything reads it (logstore.ts); the page draws once it is, and says so if that is slow.
  let waitSaid = false;
  onSlowOpen(() => {
    const v = document.getElementById('view');
    if (!v || drawn) return;
    v.textContent = 'Opening your log. If this stays, close and reopen the app.';
    waitSaid = true;
  });
  const fromDb = await openLog();
  // The line goes before the first draw: the page's drawing adds after what the view holds, so a line left would stay.
  if (waitSaid) {
    const v = document.getElementById('view');
    if (v) v.textContent = '';
  }
  // A log in a database that would not open is not read here: the page says so and starts no further (storage.ts LOST_LINE).
  if (device.away) {
    lostShow();
    return;
  }
  storageStart(fromDb);
  syncStart();
  // A save an older build wrote in localStorage after the log moved to the database, joined in now the sync is started.
  if (fromDb && fromDb.older) takeOlder(fromDb.older.text, fromDb.older.base);
  // The screen frame's watch, which puts the document back wherever iOS leaves it moved.
  frameStart();
  // Fields typed in: started before the page's handlers are added below.
  viewStart();
  /* The account's listeners (a return to the front or online tries the wait
     for a new account's email, or the sync, again), before the page's own. */
  accountStart();
  pageListeners();
  // The build's install offer, once the browser makes one, redraws the tab that shows Install.
  window.ironlogInstallReady = () => {
    if (ui.tab === 'today' || ui.tab === 'settings') rerenderKeepScroll();
  };
  // Installed from this browser: noted, so its tabs stop offering Get the app (canInstallHere).
  window.addEventListener('appinstalled', () => {
    prefSet(APP_INSTALLED, '1');
  });
  // The tips' listeners, before the page's own.
  tipsStart();
  eventListeners();
  // The session screen's own listeners (workout.ts): after the page's, in the order they ran before.
  workoutStart();
  sectionsStart();
  // The week bar's pull-down, and the push-up of the calendar it opens.
  pullStart();
  window.__onLib = which => {
    if ((which === 'chart' && ui.tab === 'dash') || (which === 'sortable' && ui.tab === 'program'))
      rerenderKeepScroll();
  };
  trashTidy();
  // A workout set aside past its last day goes, said as it goes.
  parkTidy();
  oldLogFixes();
  exposeForTests();
  drawn = true;
  firstDraw();
}
if (framed()) refuseFramed();
else
  start().catch((e: unknown) => {
    // A start that failed part way is in the error log, which Settings shows once the page can draw.
    log('start', e);
  });
