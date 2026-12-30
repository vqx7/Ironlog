/* The session in progress, set by set (from workout.ts): the loads and
   reps a row shows in grey, a set ticked and what it changes (its load
   taken, the next sets adjusted, a PR, the rest timer, the fold), a load or
   reps far off asked about first, a tick waiting for its weight, the
   exercises' order after a first tick, the minutes left, and an exercise
   added or re-read when its plan changes. Every change to the log goes
   through act; the screen is drawn again through redraw (workstate.ts). */

import { act } from './act';
import { planItemOf, move, fixSupersets, partOf, DEFAULT_PLAN } from './routines';
import { min5, rangeWords } from './format';
import { statedE1, prSameLoad, BACK_DAYS, longBreak, repStep, seeLoads } from './formulas';
import { lastSets } from './logindex';
import type { ReadDay } from './setread';
import { dayOf } from './setread';
import { KM_MI, unitOnGrid } from './units';
import { addDays, today, uid, numIn, EPS, EPS_SAME, WEEK_DAYS, r3 } from './util';
import { estSaid, loadWords } from './loads';
import { prAdd, prOfSet, prSoFar } from './prs';
import { behind } from './trend';
import type { PrMade } from './prs';
import {
  activeRoutine,
  appU,
  bwRefLoad,
  calStats,
  cardMax,
  dayMinutes,
  daysOff,
  EX,
  fmtWOf,
  fromDOf,
  invalidate,
  liftRead,
  liftU,
  effU,
  effW,
  greyU,
  greyW,
  asked,
  greyR,
  lastRFor,
  lightZero,
  liftOf,
  nextSets,
  oddLoad,
  oddReps,
  prBefore,
  prRead,
  typedBoundOf,
  readLoad,
  rirEff,
  rirEst,
  saidLoad,
  sessLeftMin,
  tapLoad,
  IDX,
  askCard,
  askLines,
  suggest,
  suggestCore,
  trimPlan,
  typedLabel,
  listLabel,
  itemName,
  holds,
  greyFrom,
  planFor,
  lastWarms,
  lighterLoad
} from './live';
import { sessionShown, state, ui } from './store';
import { goalOf, judge } from './judge';
import type { Verdict } from './judge';
import {
  blockDone,
  cardAt,
  cardOf,
  cardsOf,
  effTarget,
  lineNow,
  newRow,
  newSetAt,
  nextSet,
  notWarm,
  rowForNew,
  setLoad,
  madeLoad,
  warmLeft
} from './session';
import type { LinesNow } from './lineasks';
import { LOAD_MAX, LOAD_MIN } from './normalize';
import type { BlkRef } from './session';
import type { DraftBlock, DraftSet, Plan, PlanItem, Routine, Target, Unit, WarmUp } from './types';
import type { ExPoint, ExerciseLike, LineAsk, Suggestion } from './model';
import { unitAt, everySet } from './model';
import { fmtE, setShort, rirShow, wasE } from './display';
import { drawing } from './view';
import {
  W,
  adjSrc,
  blkIdx,
  blkIsOpen,
  blkIsShut,
  blkUnshut,
  blkRef,
  keepOpen,
  mixSeen,
  heldAt,
  ordBack,
  orderQ,
  redraw,
  FOLD_MS,
  unloaded,
  blkUnopen,
  openAhead
} from './workstate';
import type { Draft } from './workstate';
import { LIMITS } from './records';
import { readSets } from './importing';
import type { TypedSet } from './importing';
import { say, sayWith, toastTakeBack } from './toast';
import { confirmBox, rerenderKeepScroll } from './page';
import { dragging } from './pagedrag';
import { bottomBarsTop, restSays, startTimer, stopTimer, timer } from './timer';
import { copyName, unname } from './machines';
import { frameTop, pageBy, pageMost, pageTo, pageY } from './frame';
import { wordsOf } from './messages';
import type { MsgVals } from './messages';
import { isMain, isMissed, hasReps, extrasOf, isAsked, mostReps, sidesOf } from './setkinds';
import { rirScale } from './effort';

/** A remainder of plates this light, per unit of the gym's plates, is conversion dust when the app shows the other unit: not said. */
/** The calibration set is offered once CAL_OFFER.sessions sessions have rated sets, and again CAL_OFFER.weeks weeks after the last (or after Later). */
export const CAL_OFFER = { sessions: 3, weeks: 3 } as const;
/** The pattern the phone buzzes to a PR, where it can. */
const PR_BUZZ = [30, 50, 30];
/** The effort strip, or the set to do next, is scrolled into view when its bottom is within BAR_ROOM_PX.edge of the bars along the bottom, leaving BAR_ROOM_PX.gap. */
const BAR_ROOM_PX = { edge: 8, gap: 16 } as const;
/** How long after a tick the page may move to show the set to do next: past a second tap in the same place (a double tap is 300 ms at most, docs/EVIDENCE.md). Milliseconds. */
const TICKS_MS = 350;
/** A load under MIX_RANGE[0] or over MIX_RANGE[1] of last time's is asked about once: a per-dumbbell or per-side mix-up (a convention). */
const MIX_RANGE = [0.6, 1.4] as const;
/** A ticked exercise moves up this many milliseconds after the tick, and tries again after ORDER_MS.again while something is being typed or open. */
const ORDER_MS = { soon: 900, again: 1500 } as const;

/* ---------- rows and blocks ---------- */

/* Loads. Filled-in loads made every row look already decided, and a
   row the lifter had not touched could not be told from one they had. So a
   working set's load stays empty and shows, in grey, the load of
   the working set above it (typed, or taken when that set was ticked), else
   the app's suggestion. Ticking the set, auto-mark and quick entry take the
   grey load; typing replaces it and is never overwritten. Warm-up and drop
   rows get their loads when added. */
/** Whether the next sets move after a set clearly off its plan (on unless turned off in Settings). */
export function adjOn(): boolean {
  return state.settings.autoAdj !== false;
}

/** Whether a row's load is one the app put there (a warm-up's or a drop set's, or one an older build filled in), not the lifter's: any other load is theirs, whatever its number. */
const appMade = (x: DraftSet): boolean => x.w != null && x.w === x.ap;

/* A row that holds nothing of the lifter's: not ticked, no reps, no RIR, and
   a load that is empty or only the app's (the suggestion, or carried down).
   Everything that removes or rebuilds rows (− Set, Short on time, a swap)
   takes only these, so typed work is never dropped as a side effect. */
/** Whether a row holds nothing of the lifter's. */
export function rowBlank(x: DraftSet): boolean {
  return !x.done && x.r == null && x.rir == null && !x.pt && (x.w == null || appMade(x));
}

/** Short on time's trim of the session in progress to so many minutes, taking only blank rows (pick.ts, trimPlanIn). */
export function shortPlan(d: { ex: DraftBlock[] }, mins: number): ReturnType<typeof trimPlan> {
  return trimPlan(
    d,
    mins,
    d.ex.map(b => b.sets.map(x => rowBlank(x)))
  );
}

/* Anything the lifter put into a session: a ticked set, typed reps or a
   typed load, an RIR, cardio minutes, a note on an exercise, or session notes
   other than the text the app wrote itself. The grey numbers and prefilled
   loads are the app's. A typed load counts too: with grey loads, a load
   in the row is the lifter's. */
/** Whether the lifter has put anything into a session in progress. */
export function draftEntered(d: Draft | null | undefined): boolean {
  if (!d) return false;
  if (
    d.ex.some(
      b =>
        (b.note && b.note.trim()) ||
        (b.pics && b.pics.length) ||
        b.sets.some(x => x.done || +(x.r ?? 0) > 0 || !rowBlank(x))
    )
  )
    return true;
  // A picture added is something entered too: Discard asks first.
  if ((d.pics && d.pics.length) || (d.cardio || []).some(c => (c.min || 0) > 0)) return true;
  const n = (d.notes || '').trim();
  if (!n) return false;
  return typeof d.note0 === 'string' ? n !== d.note0.trim() : true;
}

/* ---------- PRs as a set is logged ---------- */

/* The PR a set makes as it is logged: the PR list's own rule (prs.ts prOfSet), the set judged by its weight and reps
   against the lift's sessions before it, on the machine in use, and this session's sets before it. Only sets logged up
   to the session's date count, so a past session entered late is judged against what came before it, at its load as the
   list judges it (prSameLoad: changing units or gyms is not a PR). Said only when the list counts it (big), one label,
   the biggest news first: more weight than any earlier working set, a new best estimate, more reps at a load. */
/* The set judged, with its lift, after the session's working sets before it (none for a set judged alone): what livePR
   and rowPR name and prBeat words, by the list's own rule (prs.ts prOfSet). */
function liveMade(
  exId: string,
  s: DraftSet | null | undefined,
  at: ReadDay,
  before: readonly DraftSet[] = []
): { ex: ExerciseLike; pr: PrMade | null } | null {
  if (!s || !isMain(s) || !(+(s.r ?? 0) > 0)) return null;
  const date = dayOf(at),
    ex = EX(exId);
  const exps = prBefore(exId, date);
  if (!exps) return null;
  const h = prSoFar();
  // As the list reads them: a block of drop sets alone feeds no PR.
  for (const x of exps) if (!x.dropOnly) prAdd(h, x);
  // A set as the index reads a logged one.
  const point = (x: DraftSet): ExPoint => ({
    load: readLoad(ex, x),
    r: +(x.r ?? 0),
    w: Number(x.w) || 0,
    rir: rirEff(x, ex, at),
    rq: rirEst(x, ex, at),
    u: x.u ?? null
  });
  return { ex, pr: prOfSet(ex, h, prRead(ex, date), before.map(point), point(s)) };
}

/** How a PR is named on its row and in its message: Weight PR, Best (a best estimate), or a Rep PR (Time PR on a timed hold). */
const prWord = (ex: ExerciseLike, pr: PrMade): string =>
  pr.type === 'Weight PR' ? 'Weight PR' : pr.type === 'e1RM' ? 'Best' : ex.timed ? 'Time PR' : 'Rep PR';

/** The PR a set being logged makes against the log up to its day, judged alone, or null; read as a row of the workout given, or as a set saved on the date given. */
export function livePR(
  exId: string,
  s: DraftSet | null | undefined,
  at: ReadDay,
  before: readonly DraftSet[] = []
): string | null {
  const m = liveMade(exId, s, at, before);
  return m && m.pr ? prWord(m.ex, m.pr) : null;
}

/* The PR row si of a block shows and says: the set judged after this session's working sets before it, the lift's
   earlier cards in the workout included, by the list's rule (prOfSet), so the row, its message and the PR the list
   counts once saved are one judgement. Read every draw, not only when a set is ticked (a redraw judging the set alone
   marked 100 x 9 a PR again after 100 x 10). */
/** The PR row si of a block shows, or null. */
export function rowPR(b: DraftBlock, si: number, at: ReadDay): string | null {
  const s = b.sets[si];
  if (!s || !s.done) return null;
  const m = liveMade(b.exId, s, at, earlierSets(b, si));
  return m && m.pr ? prWord(m.ex, m.pr) : null;
}

/** The working sets ticked before row si of a block, with reps, its lift's earlier cards in the workout included (the
    session reads them as one, prs.ts): this session's sets a PR said at row si comes after. */
const earlierSets = (b: DraftBlock, si: number): DraftSet[] => {
  const ex = state.draft ? state.draft.ex : [];
  const at = ex.indexOf(b);
  const cards = at > 0 ? ex.slice(0, at).filter(x => x.exId === b.exId && !!x.light === !!b.light) : [];
  return [...cards.flatMap(x => x.sets), ...b.sets.slice(0, si)].filter(x => x.done && isMain(x) && +(x.r ?? 0) > 0);
};

/* What a live PR beat, as a short tail for the toast: the best estimate before it, or the most reps done at this load or
   heavier, judged as livePR judges it and shown as logged, as the PR list shows it. A 1RM is said of a compound lift alone,
   and not of a bodyweight one, whose record is the set itself. */
/** The tail of a PR toast: what the set beat. */
export function prBeat(exId: string, s: DraftSet, at: ReadDay, before: readonly DraftSet[] = []): string {
  // The words come from the same judgement the label does, so a toast never names a number the list does not.
  const m = liveMade(exId, s, at, before);
  const j = m && m.pr;
  if (!m || !j) return '';
  const { ex } = m;
  if (j.type === 'e1RM') {
    if (!estSaid(ex)) return '. Your strongest set yet';
    const was = wasE(ex, j.value, j.prev);
    return `. Best estimate ${fmtE(ex, j.value)} ${liftU(ex)}${was ? `, was ${was}` : ''}`;
  }
  if (j.type === 'Weight PR') {
    const was = ex.assist ? 'Less help than ever' : `Heaviest before ${listLabel(ex, j.prevW, j.prevU, !ex.bw)}`;
    return `. ${was}${estSaid(ex) && j.value != null ? `, best estimate now ${fmtE(ex, j.value)}` : ''}`;
  }
  return j.prevR ? `. Was ${j.prevR} ${ex.timed ? 's' : 'reps'}` : '. Heaviest yet';
}

/* ---------- loads as shown ---------- */

/* An assisted lift keeps its sets as bodyweight minus the help, below 0, so
   every estimate, target and record works unchanged; the field shows and
   takes the help as a plain number, since phone number pads have no minus. */
/** A load as its field shows it: the help on an assisted lift, blank for none. */
export const loadIn = (ex: ExerciseLike | null | undefined, w: number | null | undefined): string =>
  w == null ? '' : fmtWOf(ex, ex && ex.assist ? -w : w);
/** A load a lifter gave, in kilograms, as a set keeps it: the help below 0 on an assisted lift, a load never under 0 on
    any other, within the bounds a save keeps. Everything that takes a set's load from the lifter goes through it. */
export function loadOut(ex: { assist?: boolean | undefined }, given: number | null): number | null {
  if (given == null) return null;
  const w = ex.assist ? -Math.min(Math.abs(given), -LOAD_MIN) : Math.min(Math.max(given, 0), LOAD_MAX);
  return w === 0 ? 0 : w;
}

/** Where minus (`dir` -1) or plus (1) takes row si's load: the lift's next load that way from what the row holds or
    shows in grey, on the workout's date, by the step its target goes up by (V, 2026-12-27: one step a lift); null where
    there is none (the lightest, or the heaviest the lift has). The one place the step strip's buttons, what they say and what a tap does, read it. */
export function stepTo(b: DraftBlock, si: number, dir: 1 | -1, date: string): number | null {
  return tapLoad(EX(b.exId), b.plan, effW(b, si, date) ?? 0, dir, date);
}

/* ---------- progress, time, the calibration set ---------- */

/* What the app did with a block's loads in this session is read from the rows, never from what is pending: each set keeps
   the load it was asked for as it was ticked (sg), and a set still to come shows its load. The adjustment (adj) only says
   why the sets to come moved: it goes once the set it came from is rated after the last one, and stays when the lifter
   types another load over it. */
/** The load the next set to come is at, typed or gray, or null with none left. */
export function loadAhead(b: DraftBlock): number | null {
  const i = nextSet(b, x => isMain(x) && !x.done);
  return i < 0 ? null : effW(b, i, state.draft?.date ?? today());
}
/** How a block's sets stand against its target `t` (judge.ts), or null with none: its sets done, or rows given as they would be logged. */
function judged(
  b: DraftBlock,
  t: Target | null | undefined = b.tgt,
  sets: readonly Pick<DraftSet, 'w' | 'r' | 'sg' | 'warm' | 'drop'>[] = b.sets.filter(x => x.done)
): Verdict | null {
  const g = goalOf({ ...b, tgt: t });
  // Before a set is done at a raise, the app has raised the sets while the next one is asked for more and still at more.
  return g && judge(g, sets, +b.plan.repMax, b.adj && b.adj.up && b.adj.w > g.w + EPS_SAME ? loadAhead(b) : null);
}
/** Whether the app raised a block's sets above its target's load: a set was asked for more and done at more, or the next
    one is asked for more and still at more. Every rep at the target's load or heavier then counts toward the target. */
export const raisedByApp = (b: DraftBlock): boolean => !!judged(b)?.raised;

/** The load the app has brought a block's sets down to, under its target's, or null: the next set to come, or with none
    left the last one done, is asked for less and at less. Those sets count nothing toward the target, which is left as it
    is for the next workout to read; the card says the load instead of asking for reps at one the app took the lifter off. */
export function loweredTo(b: DraftBlock): number | null {
  const v = judged(b),
    g = goalOf(b);
  const did = b.sets.filter(x => x.done && isMain(x)),
    last = did[did.length - 1];
  if (!v || !g || !last || v.reached) return null;
  const i = nextSet(b, x => isMain(x) && !x.done);
  const [to, by] = i < 0 ? [last.w, last.sg?.[0]] : [loadAhead(b), asked(b, i)[0]];
  return to != null && by != null && Math.max(to, by) < g.w - EPS_SAME ? to : null;
}

/* The rep a target asks past last time's (V, 2026-12-23). The gray reps are last time's, which is what the checkmark
   saves, so they add up to one short of the target and nothing said where the other rep goes. It is marked beside the
   gray number of the set with the fewest reps, the last of them on a tie, and is saved only by plus or by typing: in the
   gray number itself, a lifter who checks sets without looking would log a rep never done each week, until the load
   went up on them. Only while one tap there reaches the target, so a set gone better takes it away and a set gone worse
   does not ask for its reps back; never on a set at the top of the range. */
/** The row where one more rep (or a hold's step) reaches the block's target, or -1 with none to mark. */
export function extraRepAt(d: Pick<Draft, 'date' | 'editingId' | 'past'>, b: DraftBlock): number {
  const t = b.tgt;
  // Trimmed to fewer sets than the target counts, nothing is beaten (blockProgress), so nothing is asked past them; nor past last time's where the lifter asked for those.
  if (!t || b.same || t.kind !== 'reps' || d.editingId || d.past || effTarget(b) !== t) return -1;
  const step = repStep(EX(b.exId)),
    hi = +b.plan.repMax;
  const rows = b.sets.flatMap((x, i) =>
    !isMain(x)
      ? []
      : [{ i, open: !x.done && x.r == null, done: x.done, sg: x.sg, w: effW(b, i, d.date), r: x.r ?? greyR(b, i) }]
  );
  const reaches = (at: number): boolean =>
    !!judged(
      b,
      t,
      rows.map(x => ({
        w: x.w,
        r: x.i === at ? +(x.r ?? 0) + step : x.r,
        warm: false,
        drop: false,
        sg: x.done ? x.sg : undefined
      }))
    )?.reached;
  if (reaches(-1)) return -1;
  let best: { i: number; r: number } | null = null;
  for (const x of rows) {
    const r = +(x.r ?? 0);
    if (x.open && r > 0 && !(hi > 0 && r >= hi) && (!best || r <= best.r) && reaches(x.i)) best = { i: x.i, r };
  }
  return best ? best.i : -1;
}

/* Live score for one block against its target. Only sets marked done, not
   warm-up, with reps, at or above the target load count. Reps are compared
   only at the target load; anything heavier is judged on estimated 1RM
   against your previous best, each set at the load it stands for, as PRs are
   judged (prSameLoad: the same load in the other unit beats nothing).
   What counts, and whether the target is reached, is the judge's
   (judge.ts), as the recap and the next target read it. With
   fewer sets than last time, whatever the target, nothing is beaten but by
   the whole of it: the one rule repeats the target. Drop sets are extra work after the working sets,
   never part of the target; nor a set past the plan's count. */
/** How a block stands against its target. */
interface Standing {
  /** Beaten: reached, or by a heavier set (`by`). */
  beat: boolean;
  /** The reps given toward a target of reps in all, and the reps it asks; null until a set counts toward one. */
  got: number | null;
  of: number;
  /** The set heavier than the target's load that beat it by its estimate. */
  by: DraftSet | null;
  /** All its sets did what was asked of them, but they are fewer than usual, so the target stays. */
  stays: boolean;
}
/** The best of the sets done above a target's load, by its estimate, where that beats the best before; null with none. */
function heavierBest(b: DraftBlock, done: readonly DraftSet[], t: Target): DraftSet | null {
  const ex = EX(b.exId),
    bw = bwRefLoad(ex),
    over = done.filter(s => (+(s.w ?? 0) || 0) > (t.w ?? 0) + EPS_SAME);
  if (!over.length || t.prevBest == null || ex.timed) return null;
  const seen = new Map<number, Unit | null>();
  for (const x of liftRead(b.exId)) seeLoads(seen, everySet(x));
  let best = t.prevBest + EPS_SAME,
    by: DraftSet | null = null;
  for (const s of over) {
    const v = statedE1(bw + prSameLoad(+(s.w ?? 0) || 0, s.u ?? null, seen), +(s.r ?? 0));
    if (v != null && v > best) {
      best = v;
      by = s;
    }
  }
  return by;
}
/** The reps a target of reps asks in all, as the card shows it: a rep more on every set is every set's ("+1 a set", 34), else one past last time's (31). */
const repsAsked = (t: Target): number => (t.more ? t.more.reduce((a, r) => a + r, 0) : (t.total ?? 0) + 1);
/** How a block stands against its target, or null when it has none. */
export function blockProgress(b: DraftBlock): Standing | null {
  const all = b.tgt,
    t = effTarget(b),
    v = t && judged(b, t),
    whole = judged(b);
  if (!all || !t || !v || !whole) return null;
  // Reached is all the card asks, not only a rep past last time's, which is what the next target goes by.
  const given = (got: Verdict, x: Target): boolean => (x.more ? (got.got ?? 0) >= repsAsked(x) : got.reached),
    did = given(whole, all);
  const rows = b.sets.filter(isMain).length,
    by = heavierBest(
      b,
      b.sets.filter(s => s.done && isMain(s) && +(s.r ?? 0) > 0),
      t
    );
  // Fewer sets than the target counts: it stays for next time, however good the ones done, unless they reached all of it.
  const fewer = rows < (all.n ?? 0) && !did,
    beat = did || (!fewer && !!by);
  const now = { beat, got: null, of: 0, by, stays: false };
  // Brought down by the app, a count toward the load it left only reads as failing.
  if (loweredTo(b) != null) return { ...now, beat: !fewer && !!by };
  if (t.kind === 'reps') return { ...now, got: v.got, of: repsAsked(did ? all : t), stays: fewer && given(v, t) };
  const planned = Math.min(rows, +b.plan.sets || rows);
  return { ...now, stays: fewer && planned > 0 && (v.got ?? 0) >= planned };
}

/** A load the next sets were moved to or from, as entered, in the unit stored with the rows that hold it: the set ticked
    holds the one it came from, the sets ahead the one they were given. */
export const rowLoadBare = (b: DraftBlock, w: number): string =>
  saidLoad(EX(b.exId), w, b.sets.find(x => x.w != null && Math.abs(x.w - w) < EPS && x.u)?.u);

/* Minutes of lifting left in the session: the one count Short on time trims against (sessLeftMinIn, pick.ts). */
/** Minutes of lifting left in a session, at the lifter's pace. */
export function remainMin(d: Draft): number {
  return sessLeftMin(d);
}

/* Minutes left for the header: none once every set is done (min5 shows at least 1, so 0 left read "about 1 min left"). */
export function leftMin(d: Draft): number {
  if (!d || d.editingId || d.free || d.past) return 0;
  const m = remainMin(d);
  return m > 0 ? min5(m) : 0;
}

/* The whole session's planned minutes as it stands, with every set it has
   now: after Short on time the recap compared the time taken with the
   untrimmed routine day ("planned about 77" after trimming to 45). */
/** The session's planned minutes with the sets it has now. */
export function draftPlanMin(d: Draft | null | undefined): number {
  if (!d || !d.ex.length) return 0;
  return dayMinutes(
    {
      items: d.ex.map(b => ({
        ...b.plan,
        exId: b.exId,
        sets: b.sets.filter(x => !x.warm).length,
        rest: +b.plan.rest || 0,
        on: cardOf(d.ex, b)[0] !== b
      }))
    },
    false
  );
}

/* The first machine, cable or Smith exercise in a session is offered a
   calibration set when none was done in the last 3 weeks, RIR is on, and
   you have rated working sets in at least 3 real sessions: it measures your
   RIR calls, so it never asks a lifter who makes none for a set to failure.
   Not now waits another 3 weeks. Not on a
   day meant to be easy: a deload, a lighter day, or two or more low
   check-in answers; nor on a lift's first session back after weeks off:
   a set to failure is the last thing it needs. */
/** The block offered a calibration set, or -1. */
export function calDueIdx(d: Draft): number {
  if (state.settings.rirMode === 'off') return -1;
  if (
    state.sessions.filter(s => !s.demo && s.ex.some(b => b.sets.some(x => x.rir != null && !x.warm))).length <
    CAL_OFFER.sessions
  )
    return -1;
  const cut = addDays(today(), -WEEK_DAYS * CAL_OFFER.weeks);
  if (state.settings.calSnooze && state.settings.calSnooze > cut) return -1;
  const c = calStats();
  if (c.lastDate && c.lastDate > cut) return -1;
  if (d.ex.some(b => b.sets.some(x => x.cal))) return -1;
  const chk = d.chk;
  if (d.deload || d.light || d.past || (chk && ['sleep', 'energy', 'joints'].filter(k => chk[k] === 1).length >= 2))
    return -1;
  return d.ex.findIndex(b => {
    const ex = EX(b.exId);
    return (
      !ex.timed &&
      ['machine', 'cable', 'smith'].includes(ex.equip) &&
      !b.inj &&
      !b.light &&
      !b.ln &&
      !holds(b.exId) &&
      daysOff(b.exId) <= BACK_DAYS
    );
  });
}

/* ---------- the suggestion a block holds ---------- */

/* The most recent non-empty note you left on this exercise in a saved session:
   seat height, pin, grip, which station. Shown when the exercise comes up again. */
/** The newest note left on a lift in a saved session, up to a date, or null. */
export function lastNoteOf(exId: string, before?: string | null): { date: string; text: string } | null {
  let best: { date: string; text: string } | null = null;
  for (const ss of state.sessions)
    if (!before || ss.date <= before)
      for (const b of ss.ex)
        if (b.exId === exId && b.note && b.note.trim() && (!best || ss.date > best.date))
          best = { date: ss.date, text: b.note.trim() };
  return best;
}

/** What an ask gives the block it is for. sw is the load the app suggested, kept so a later refresh can tell a row still on it from one the lifter typed (refreshBlock). */
const askedOf = (sg: Suggestion): Partial<DraftBlock> => ({
  inj: sg.inj || null,
  hint: sg.text,
  hintAgain: sg.again || undefined,
  reason: sg.reason,
  last: sg.last,
  ...lastSets(sg),
  target: sg.target,
  need: sg.need,
  head: sg.head,
  tgt: sg.tgt,
  easier: sg.easier || null,
  lastR: sg.lastR,
  lastW: sg.lastW ?? undefined,
  basis: sg.basis || undefined,
  sw: sg.w == null ? null : sg.w
});

/* A variation that counts with another lift is that lift in the block, named by the variation (model.ts liftOfIn): picked
   by its own id, or planned as the lift with the variation it is done as (`vr`), kept only while it still counts with it. */
/* Last time's warm-ups stand above a lift's first set again, as its one line of warm-ups, checked off in one tap
   (V, item 64). When the first set is lighter than last time's (a deload, a lighter day, the way back from a break, a
   load taken down), one no lighter than it would be no warm-up: it waits (`wk`) and is back with the weight. */
/** Whether warm-up `x` of a lift has its place before a first set of `now`, where last time's was `was` (above). */
const leadsTo = (ex: ExerciseLike, x: WarmUp, now: number | null | undefined, was: number): boolean => {
  const hard = ex.assist ? -1 : 1;
  return now == null || hard * (was - now) <= EPS_SAME || hard * (now - x.w) > EPS_SAME;
};
/** Puts last time's warm-ups on block `b` (above), a card's first, in place of those already brought back and untouched. */
function putWarms(b: DraftBlock, plan: Plan, before: string): void {
  const ex = EX(b.exId),
    last = lastWarms(b.exId, plan, before);
  b.sets = b.sets.filter(x => !(x.warm && x.wr != null && rowBlank(x)));
  delete b.wk;
  if (!last) return;
  const here = last.list.filter(x => leadsTo(ex, x, b.sw, last.first)),
    wait = last.list.filter(x => !here.includes(x));
  b.sets.unshift(
    ...here.map(x => {
      const row = newRow({ warm: true, ...(x.r ? { wr: x.r } : {}) }),
        // Entered in another unit than the lift's now: the nearest load it has, no heavier.
        other = !!x.u && x.u !== liftU(ex) && b.sw != null && x.w < b.sw;
      if (other && b.sw != null) madeLoad(row, lighterLoad(ex, plan, b.sw, x.w));
      else setLoad(row, x.w, x.u, 'app');
      return row;
    })
  );
  if (wait.length) b.wk = wait;
}
/** One card of a lift has its warm-ups: any after its first in a workout loses those brought back. */
export function oneWarm(ex: DraftBlock[]): DraftBlock[] {
  for (const card of cardsOf(ex)) {
    const [b] = card;
    if (!ex.slice(0, ex.indexOf(b)).some(x => x.exId === b.exId)) continue;
    b.sets = b.sets.filter(x => !(x.warm && x.wr != null && rowBlank(x)));
    delete b.wk;
  }
  return ex;
}

/** A lift's card in a session: a block for each line of its plan (one, on a plan of sets all the same), with its rows and
    what it is asked. The plan's own sets are given, whatever the day: a deload, a lighter day and a lift eased back into
    do fewer, their full count kept. `given`, the lines left of the lift it is done in place of, as they are. */
export function newBlocks(
  pick: string,
  plan: Plan & { ss?: string | null | undefined },
  opts?: { deload?: boolean; light?: boolean; before?: string | null } | null,
  vr?: string,
  given?: LinesNow
): DraftBlock[] {
  const L = vr ? (liftOf(vr).exId === pick ? { exId: pick, vr } : { exId: pick }) : liftOf(pick);
  const exId = L.exId;
  const { ease, lines } = askLines(exId, plan, opts ?? {}, given);
  const card: DraftBlock[] = lines.map(({ plan: p, ln, sg }, i) => ({
    ...{ bid: uid(), exId },
    ...(ease ? { light: true } : {}),
    ...(p.full != null ? { full: Math.min(p.full, LIMITS.sets) } : {}),
    plan: {
      ...{ sets: p.sets, rest: p.rest, ss: plan.ss ?? null },
      ...{ repMin: p.repMin, repMax: p.repMax, rir: p.rir, inc: p.inc },
      ...(p.jump != null ? { jump: p.jump } : {}),
      ...(p.day ? { day: p.day } : {})
    },
    note: '',
    lastNote: i ? null : lastNoteOf(exId, opts && opts.before),
    ...askedOf(sg),
    sets: Array.from({ length: +p.sets || DEFAULT_PLAN.sets }, () => newRow()),
    ...(L.vr ? { vr: L.vr } : {}),
    ...(ln ? { ln } : {})
  }));
  if (card.length) putWarms(card[0], lines[0].plan, opts?.before ?? today());
  return card;
}

/* A lift is on one machine in a workout, whichever of its cards holds the mark (a machine picked, mc, or added, nw):
   a card taken out first hands its mark to the lift's cards left, so their sets stay on that machine, and the change's
   Undo, putting the card back, takes the handed marks back (takeBackMachine), so a later Undo of the pick finds them as
   it left them. */
/** Hands the machine marks of the cards in `gone` to the cards of the same lifts left in workout `d` (above); the cards given one. */
export function keepLiftMachine(d: { ex: DraftBlock[] }, gone: readonly DraftBlock[]): DraftBlock[] {
  const handed: DraftBlock[] = [];
  for (const g of gone) {
    if (!g.mc && !g.nw) continue;
    for (const b of d.ex)
      if (b.exId === g.exId && !gone.includes(b) && !b.mc && !b.nw) {
        if (g.mc) copyName(b, g);
        else b.nw = true;
        handed.push(b);
      }
  }
  return handed;
}

/** Takes off the marks keepLiftMachine handed to `cards` from workout `d`, as a removal's Undo puts the card that held them back. */
export function takeBackMachine(d: { ex: DraftBlock[] }, cards: readonly DraftBlock[]): void {
  for (const c of cards) {
    // By the card's id: an Undo or a merge in between draws the workout's cards again, as other objects.
    const b = (c.bid && d.ex.find(x => x.bid === c.bid)) || (d.ex.includes(c) ? c : null);
    if (!b) continue;
    unname(b);
    delete b.nw;
  }
}

/** Whether a block's target is a load taken down about 10%, to build back up from. */
const backedOff = (b: DraftBlock): boolean => b.tgt?.to != null;

/** The higher training max a lift's all-out sets were strong enough for, on the first set of a new round, or null. */
export function maxOffer(d: Draft, b: DraftBlock): number | null {
  const card = cardOf(d.ex, b);
  if (d.past || d.editingId || b !== card[0]) return null;
  const now = cardMax(card, d.date);
  return now?.begins ? (now.max?.offer ?? null) : null;
}

/** What "Back Off" would ask of a block instead, about 10% lighter: on a lift with no gain or a fall, asked for more reps at its load,
    in today's workout; null otherwise. */
function backOffOf(d: Draft, b: DraftBlock): Suggestion | null {
  if (d.past || d.editingId || d.deload || d.light || b.light || b.inj || b.tgt?.kind !== 'reps' || ofLines(b))
    return null;
  if (!behind(IDX().exStats[b.exId]?.trend)) return null;
  const sg = suggest(b.exId, planOfBlock(b), { before: d.date, backOff: true });
  return sg.why.k === 'back off' ? sg : null;
}
/** What "Back Off" asks of a block (above), offered before its first set; null otherwise. */
export function backOffAsk(d: Draft, b: DraftBlock): Suggestion | null {
  return b.sets.some(x => x.done && !x.warm) ? null : backOffOf(d, b);
}
/* The offer goes with the first set done, or once it is taken. Its line stays, blank: the sets under it would move up
   under the thumb as it went, and the next tap land on another row. */
/** Whether a block's card keeps the line "Back Off" is offered in (above): offered today, taken or not, a set done or not. */
export function backOffLine(d: Draft, b: DraftBlock): boolean {
  return backedOff(b) || !!backOffOf(d, b);
}

/** The day a block of workout `d` is asked for. */
const dayFor = (d: Draft, b: DraftBlock): { deload: boolean; light: boolean; before: string } => ({
  ...{ deload: !!d.deload, light: !!d.light || !!b.light, before: d.date }
});
/* Whether today's sets change what the ones left are asked: not when Settings turns it off, after Keep, on a lift held at
   its weight, on an easy day, or in a workout typed in afterwards. */
/** Whether the sets of block `b` move the ones after them (above). */
const setsMove = (d: Draft, b: DraftBlock): boolean =>
  adjOn() &&
  !b.adjOff &&
  !b.same &&
  state.settings.fillFrom !== 'mine' &&
  !d.past &&
  !d.editingId &&
  !d.deload &&
  !d.light &&
  !b.light &&
  !holds(b.exId);

/** The plan the engine asks block `b` by: its own, with its all-out last set and, on an easy day, its ordinary count. */
const planOfBlock = (b: DraftBlock): Plan => ({
  ...b.plan,
  ...(b.ln?.out ? { out: true } : {}),
  ...(b.full != null ? { full: b.full } : {})
});
/** Whether a block is a line of a plan of several, of weeks or of percentages, not a lift of plain sets. */
const ofLines = (b: DraftBlock): boolean => !!b.ln?.all;
/* Such a lift is asked all at once, from the plan its blocks hold and the sets done today (lineasks.ts), so nothing here
   counts or remembers: a set ticked, unticked, typed over, added or taken off ends in the same asks. */
/** Block `x` as `asks`, those of its card, have it. With the heaviest line of the card taken out there are none: a line keeps its load, and the reason it had is gone. */
function putAsk(x: DraftBlock, asks: LineAsk[] | null, i: number): void {
  if (!asks) delete x.reason;
  else {
    Object.assign(x, askedOf(asks[i].sg));
    x.ln = asks[i].ln;
  }
  toGray(x);
}
const cardAsks = (d: Draft, card: readonly DraftBlock[]): LineAsk[] | null =>
  askCard(card, dayFor(d, card[0]), !card.every(x => setsMove(d, x)));
/** After a set of block `b` changes: the other lines of its card with no set done are asked again, and `b` itself with `all`. Called inside a change given to act. */
function followLines(b: DraftBlock, all = false): void {
  const d = state.draft;
  if (!d || d.editingId || !ofLines(b)) return;
  const card = cardOf(d.ex, b);
  if (card.length < 2 && !all) return;
  const asks = cardAsks(d, card);
  card.forEach((x, i) => {
    if ((all || x !== b) && !x.sets.some(s => s.done && isMain(s))) putAsk(x, asks, i);
  });
}

/* Re-run the suggestion for one block, for example after its heaviest
   available load changes. Only untouched sets take the new load. A row is
   untouched when it still holds the load the app suggested (b.sw, null when
   there was none). Drafts saved before r24 have no b.sw and fall back to
   the first undone row's load. Called inside a change given to act. */
/** A block's suggestion read again, its untouched rows taking the new load; one taken down by "Back Off" stays so. */
export function refreshBlock(b: DraftBlock, backOff = backedOff(b)): void {
  const d = state.draft;
  if (!d || !b) return;
  const card = cardOf(d.ex, b),
    i = card.indexOf(b);
  if (!i) b.lastNote = lastNoteOf(b.exId, d.date);
  const on = b.prevOn,
    from = b.sw;
  if (ofLines(b)) putAsk(b, cardAsks(d, card), i);
  else {
    Object.assign(b, askedOf(suggest(b.exId, planOfBlock(b), { ...dayFor(d, b), backOff })));
    toGray(b);
  }
  rewarm(d, b, i, on, from);
}
/* Read again, a lift on another machine or range has that one's warm-ups, and one asked for another weight those that
   still lead to it. One the lifter took out stays out. */
/** The warm-ups of a block just read again, whose Last was of day `on` and whose load was `from` (above). */
function rewarm(d: Draft, b: DraftBlock, i: number, on: string | undefined, from: number | null | undefined): void {
  if (i || b.sets.some(x => x.done) || (b.prevOn === on && b.sw === from)) return;
  if (d.ex.slice(0, d.ex.indexOf(b)).some(x => x.exId === b.exId)) return;
  const had = [...b.sets.filter(x => x.warm && x.wr != null && rowBlank(x)).map(warmLeft), ...(b.wk ?? [])];
  putWarms(b, planOfBlock(b), d.date);
  if (b.prevOn !== on) return;
  const out = (x: { w: number | null }): boolean => !had.some(h => Math.abs(h.w - (x.w ?? 0)) < EPS_SAME);
  b.sets = b.sets.filter(x => !(x.warm && x.wr != null && rowBlank(x) && out(x)));
  if (b.wk) b.wk = b.wk.filter(x => !out(x));
}

/* A workout set aside comes back to a log that may have changed while it waited: the session edited saved, a past
   workout logged, a lift's unit picked in the edit. It reads them as a workout open reads a change to a lift
   (refreshEx, the unit picked in a lift's sheet): a lift not started reads its target again, its rows not typed in
   taking the new load; one with a set done keeps what it started with, its words said again. */
/** The workout just brought back from being set aside, read again against the log as it is now; inside the change that brings it back (unpark). */
export function draftBack(): void {
  const d = state.draft;
  if (!d || d.editingId) return;
  for (const b of d.ex) {
    if (b.sets.some(x => x.done)) blockWords(b);
    else refreshBlock(b);
  }
}

/* A change to an exercise or its plan reaches the session in progress:
   an exercise not started yet re-reads its target, so a new load step, rep
   range or heaviest load shows at once instead of next session. Exercises
   with a set done keep what they started with, and typed loads are never
   touched. Called after the change to the exercise, which saved the log. */
/** The session's blocks of a lift not started yet, read again after a change to the lift. */
export function refreshEx(exId: string): void {
  const d = state.draft;
  if (!d || d.editingId) return;
  const todo = d.ex.filter(b => b.exId === exId && !b.sets.some(x => x.done));
  if (todo.length) act(() => todo.forEach(b => refreshBlock(b)), { inProgress: true });
}

/** Whether a card's sets are percents of the lift's training max, or the ones that find it. */
export const onPlanMax = (card: readonly DraftBlock[]): boolean => card.some(b => b.ln?.pc != null || !!b.ln?.find);
/** A training max typed for a lift, in kg: null where blank, and undefined where it is none. Added to body weight it may be 0, and on an assisted lift help; on any other it is a load. */
export function typedMax(ex: ExerciseLike, typed: string): number | null | undefined {
  if (!typed.trim()) return null;
  const n = numIn(typed);
  return n == null || (ex.bw ? n < 0 && !ex.assist : n <= 0) ? undefined : typedBoundOf(ex, n, LOAD_MAX);
}
/** A lift's training max set to `w` (kg), typed or taken in the unit `u`, from today on, or none with null, which the next workout then finds; the workout open follows it, its sets done kept as they are. */
export function putPlanMax(exId: string, w: number | null, u: Unit): void {
  const e = state.exercises.find(x => x.id === exId);
  if (!e) return;
  act(
    () => {
      if (w == null) {
        delete e.pmax;
        delete e.pmaxU;
      } else Object.assign(e, { pmax: w, pmaxU: u });
      e.pmaxOn = today();
      invalidate();
      relayLift(exId);
      refreshEx(exId);
    },
    { core: true, undo: true }
  );
  rerenderKeepScroll();
  const ex = EX(exId);
  if (w == null) sayWith('planMaxNone', { lift: ex.name });
  else sayWith('planMaxSet', { lift: ex.name, load: `${fmtWOf(ex, w)} ${u}` });
}

/** A lift held at its weight or let go, or every lift is: the session's blocks it changes read again, and the sets to come of one started go back to the load they had before a set moved them. */
export function holdsChanged(exId?: string): void {
  invalidate();
  const d = state.draft;
  if (!d || d.editingId) return;
  const ids = new Set(d.ex.map(b => b.exId).filter(id => exId == null || id === exId));
  ids.forEach(refreshEx);
  const moved = d.ex.filter(b => ids.has(b.exId) && b.adj && holds(b.exId));
  if (moved.length) act(() => moved.forEach(keepNext), { inProgress: true });
}
/** Holds a lift at its weight on every day and routine, or lets it go; false when that changes nothing. */
export function holdLift(exId: string, on: boolean): boolean {
  const e = state.exercises.find(x => x.id === exId);
  if (!e || !!e.hold === on) return false;
  act(
    () => {
      if (on) e.hold = true;
      else delete e.hold;
      holdsChanged(exId);
    },
    { core: true }
  );
  return true;
}

/* A plan of several lines, weeks or percentages, or one with an all-out set, is laid out again where the lift has nothing
   typed or ticked: a line, a week or a training max added changes which sets there are, not only what each is asked. */
/** The session's cards of a lift with nothing in them, made again from its plan as it is now, their note, pictures, place and machine kept. */
function relayLift(exId: string): void {
  const d = state.draft;
  if (!d || d.editingId) return;
  const cards = cardsOf(d.ex),
    todo = cards.filter(c => c[0].exId === exId && c.every(b => b.sets.every(rowBlank)));
  if (!todo.length) return;
  const made = (card: DraftBlock[]): DraftBlock[] => {
    const [b] = card,
      p = planFor(exId, null, d.dayId, false, d.date, partOf(d)),
      light = !!d.light || !!b.light;
    const nb = newBlocks(exId, { ...p, ss: b.plan.ss }, { deload: !!d.deload, light, before: d.date }, b.vr);
    const { bid, note, lastNote, pics, swappedFrom, nw } = b;
    Object.assign(nb[0], { bid, note, lastNote, pics, swappedFrom, nw });
    copyName(nb[0], b);
    if (b.light) for (const x of nb) x.light = true;
    return nb;
  };
  act(
    () => {
      keepOpen(() => d.ex.splice(0, d.ex.length, ...cards.flatMap(c => (todo.includes(c) ? made(c) : c))));
    },
    { inProgress: true }
  );
}

/** A plan item's change carried into the session in progress: the blocks of its lift not started yet take its range, effort, rest and step, and, with nothing typed in them, its sets, when the item is the one the session's lift took its plan from (planFor's order, so a blank session's follows it too). */
export function syncDraftPlan(f: { r: Routine; di: number; it: PlanItem }): void {
  const d = state.draft;
  if (!d || !f || d.editingId) return;
  if (
    f.r !== (state.routines.find(r => r.id === d.routineId) || activeRoutine()) ||
    planItemOf(f.r, f.it.exId, d.dayId, partOf(d)) !== f.it
  )
    return;
  const it = f.it;
  const open = (): DraftBlock[] => d.ex.filter(b => b.exId === it.exId && !b.sets.some(x => x.done));
  const lined = !!it.sp || !!it.out || open().some(b => b.ln);
  if (lined || open().some(b => (b.full ?? b.plan.sets) !== it.sets)) relayLift(it.exId);
  const todo = lined ? [] : open();
  if (!todo.length) return;
  act(
    () => {
      for (const b of todo) {
        b.plan.repMin = it.repMin;
        b.plan.repMax = it.repMax;
        b.plan.rir = it.rir;
        b.plan.rest = it.rest;
        b.plan.inc = it.inc;
        if (it.jump != null) b.plan.jump = it.jump;
        else delete b.plan.jump;
        refreshBlock(b);
      }
    },
    { inProgress: true }
  );
}

/* After a unit change, a session in progress says its targets and last time
   in the new unit (not "at 60 kg" beside fields in lb).
   Only the words: the loads are stored in kg and stay as they are, and a
   suggestion is re-read without the unit's rounding so it names the same
   load the rows hold. */
/** The session's targets and last time worded again in the unit just chosen. */
export function unitWords(): void {
  const d = state.draft;
  if (!d) return;
  invalidate();
  act(
    () => {
      for (const b of d.ex) blockWords(b);
    },
    { inProgress: true }
  );
}

/** One block's target and last time worded again in its unit, its loads as they are (unitWords); inside a change. */
export function blockWords(b: DraftBlock): void {
  const d = state.draft;
  if (!d || d.deload || d.light || b.light || b.inj) return;
  if (ofLines(b)) {
    // Its loads are shares of others, so a line not started goes to those the unit has.
    if (!b.sets.some(x => x.done)) refreshBlock(b);
    return;
  }
  const sg = suggestCore(b.exId, planOfBlock(b), { before: d.date, backOff: backedOff(b) });
  if (b.sw != null && sg.w != null && Math.abs(sg.w - b.sw) > EPS_SAME) return;
  Object.assign(b, {
    hint: sg.text,
    hintAgain: sg.again || undefined,
    last: sg.last,
    ...lastSets(sg),
    target: sg.target,
    need: sg.need,
    head: sg.head,
    reason: sg.reason,
    easier: sg.easier || null
  });
}

/* ---------- the next sets adjusted (the rule is nextSetsIn's) ---------- */

/** After a block's rows are added, removed, moved or change kind: its adjustment stays on the set it came from (or goes, when that set is gone, undone or no longer a working set), and the app's own loads go back to gray. Called inside a change given to act. */
export function adjSync(b: DraftBlock | null | undefined): void {
  if (!b) return;
  const adj = b.adj;
  const src = adj && (adjSrc.get(b) || (typeof adj.rid === 'string' ? b.sets.find(x => x.rid === adj.rid) : undefined));
  if (adj && src) {
    const i = b.sets.indexOf(src);
    if (i < 0 || !isMain(src) || !src.done) {
      delete b.adj;
      adjSrc.delete(b);
    } else {
      adjSrc.set(b, src);
      adj.at = i;
    }
  }
  toGray(b);
  followLines(b);
}

/* A working set still to come holds no load of the app's: it shows it in gray (greyWIn), so whatever changes what it
   would show (a load typed, stepped or cleared, a set ticked, rated or corrected, Keep, a new suggestion) ends here, and
   a warm-up made a working set, a set unticked or a row an older build filled in goes back to gray. The lifter's never does. */
/** Puts each load of the app's on a working set still to come back to gray. Called inside a change given to act. */
export function toGray(b: DraftBlock): void {
  for (const x of b.sets) if (!x.done && isMain(x) && appMade(x)) setLoad(x, null, null, 'app');
}

/** The sets still to come go back to the load they had before the last set moved them; inside a change given to act. */
export function keepNext(b: DraftBlock): void {
  const prev = b.adj;
  if (!prev) return;
  delete b.adj;
  adjSrc.delete(b);
  // It is put on the set done they take theirs from; a missed one is passed over until it is (greyFrom).
  const date = state.draft?.date ?? today(),
    missed = b.sets[prev.at];
  if (missed && isMissed(missed)) missed.nx = prev.from;
  b.sets.forEach((x, i) => {
    const k = x.done || !isMain(x) ? null : greyFrom(b, i, date);
    if (k != null && k > prev.at && b.sets[k].done) b.sets[k].nx = prev.from;
  });
  toGray(b);
}

/** Judges a set again once it is ticked, unticked or changed, and moves the sets still to come from it: its own line's, then the lift's others. Called inside a change given to act. */
export function assessSet(bi: number, si: number): void {
  judgeSet(bi, si);
  const b = state.draft?.ex[bi];
  if (b) followLines(b);
}
function judgeSet(bi: number, si: number): void {
  const d = state.draft;
  const b = d && d.ex[bi];
  const s = b && b.sets[si];
  if (!d || !b || !s) return;
  // The next sets follow the last set that moved them: one above it, rated or corrected since, leaves them as they are.
  if (b.adj && b.adj.at > si) {
    toGray(b);
    return;
  }
  const rest = b.sets.some((x, i) => i > si && !x.done && isMain(x) && (x.w == null || appMade(x)));
  if (b.adj && b.adj.at === si) {
    delete b.adj;
    adjSrc.delete(b);
  }
  if (setsMove(d, b) && s.done && isAsked(s) && rest) {
    const a = nextSets(b, si, lastRFor(b, si));
    if (a) {
      b.adj = a;
      adjSrc.set(b, s);
    }
  }
  toGray(b);
}

/* ---------- a set done ---------- */

/* A saved set never has an empty load (the invariant; V: a barbell squat set
   with no weight must not be ticked and sit at 0 lb through the workout). A lift that takes a load has none for a row
   when nothing is typed and nothing shows in grey (a first session of the
   lift, with no suggestion yet). A bodyweight lift (its load is the added
   weight, often none), an assisted lift (the help, which Finish asks about)
   and a timed hold keep their rules. */
/** Whether row si of a lift that takes a load has no load typed and none in grey, so it cannot be ticked yet. */
function noLoadYet(b: DraftBlock, si: number, date: string): boolean {
  const s = b.sets[si];
  const ex = EX(b.exId);
  return !!s && !ex.bw && !ex.timed && s.w == null && greyW(b, si, date) == null;
}

/** The sets left of a block shown afresh: a move the app made on them is taken back, and its loads are gray again. Inside a change given to act. */
export function appAsk(b: DraftBlock): void {
  if (b.adj) keepNext(b);
  toGray(b);
}

/* What the app asked of a set, kept with it as it is ticked (391; V 2026-11-12: kept, and shown only when asked for):
   the load it last asked of that row and the reps asked at that load (askedIn), whatever load was typed over it, so a later engine can read how a lifter answers what is asked. Each tick keeps what
   was asked then. A warm-up, a drop set and a RIR check are asked nothing, a workout typed in afterwards was not done
   to what was asked, and an edit keeps what was asked when the set was first ticked; so does a checkmark taken off and
   put back on a set still at the load it was asked for. */
/** Keeps on row si what the app asked of it, as it is ticked. */
export function noteAsked(d: Pick<Draft, 'editingId' | 'past'>, b: DraftBlock, si: number): void {
  const s = b.sets[si];
  if (!s || d.editingId || d.past) return;
  if (s.sg?.[0] != null && s.w != null && Math.abs(s.w - s.sg[0]) < EPS && isMain(s) && !s.cal) return;
  const [w, r] = !isMain(s) || s.cal ? [null, null] : asked(b, si);
  if (w == null && r == null) delete s.sg;
  else s.sg = [w, r];
}

/* A set being ticked takes its grey load, so a saved set never has an empty
   load that would be stored as 0. Called inside a change given to act. */
/** A row about to be ticked takes the load it shows in grey, which is still the app's (freeLoad reads that on an untick). */
export function settleLoad(b: DraftBlock | null | undefined, si: number, date: string): void {
  const s = b && b.sets[si];
  // Taken as it is shown, with the unit of the row it is carried from or the one the app made it in.
  if (s && s.w == null) setLoad(s, greyW(b, si, date), greyU(b, si, date), 'app');
}
/* A set unticked: a load the app gave that is still what the row would show goes back to gray, so a
   tick by mistake leaves nothing behind. One the lifter typed stays, and so does one the set was done at that the row
   would no longer show: both are theirs. Called inside a change given to act. */
/** The load of a row just unticked, given back to the app or kept as the lifter's (above). */
export function freeLoad(b: DraftBlock, si: number, date: string): void {
  const s = b.sets[si];
  if (!s || s.w == null || s.ap === null) return;
  const g = greyW(b, si, date);
  if (g != null && Math.abs(s.w - g) < EPS) setLoad(s, null, null, 'app');
  else setLoad(s, s.w, s.u, 'me');
  toGray(b);
}

/* One place that marks a set done or not done, so the checkmark and
   auto-done paths cannot drift apart. The rest timer starts here only in
   Auto mode. A set far off (a load, or reps) is asked about first, and so is
   a 0 at a weight well under today's working load (V 2026-10-19):
   Fix it goes back to the field; Log it ticks it, its rest not started over
   when it was ticked before (again, the second review). In a superset
   the rest is taken after the last exercise of the group: no rest while a
   partner after this one still has a set to do; once the partners are
   through (a pair of 5 and 3 sets), every set rests. The effort strip
   opens by itself only if asked for in Settings > Effort. The first set
   ticked on an exercise below untouched ones moves it up. A set with no
   load to take (noLoadYet) is not ticked, whichever way the tick came (the
   checkmark, auto-mark, the grey reps): its load field is focused and marked,
   and the tick is made when a weight is typed there (workoutChange). */
/** Marks a set done or not done, with every effect a tick has. */
/** Ticks or unticks a set. A set far off is asked about first (Log it or Fix it); `then` runs once it is logged
    after that question, so Finish carries on from where the question stopped it. `again`: the same set ticked again, or
   unticked to be, so its rest goes on as it was. */
export function setDone(bi: number, si: number, val: boolean, again?: boolean, then?: () => void): void {
  const d = state.draft;
  const b = d && d.ex[bi];
  const s = b && b.sets[si];
  if (!d || !b || !s) return;
  if (val && noLoadYet(b, si, d.date)) {
    W.needAt = { b: blkRef(bi), s: si };
    redraw();
    say('addWeightFirst');
    const f = document.querySelector<HTMLInputElement>(`.sg input[data-f="w"][data-b="${bi}"][data-s="${si}"]`);
    if (f) f.focus();
    return;
  }
  // A set its cleared load unticked is ticked again as the same set: its rest is not started over.
  if (val && unloaded.has(s)) {
    unloaded.delete(s);
    again = true;
  }
  /* The set the question is about, where it is as it is answered: another phone can move or take off its exercise
     while the question is open, and the set now in its place is not the one asked about. */
  const held = (): { bi: number; si: number } | null => {
    const at = state.draft ? state.draft.ex.indexOf(b) : -1,
      k = b.sets.indexOf(s);
    return at >= 0 && k >= 0 ? { bi: at, si: k } : null;
  };
  const load = effW(b, si, d.date),
    reps = mostReps(s);
  const okKey = `${bi}:${si}:${reps}:${load}`;
  const far = val && W.oddOk !== okKey && !oddReps(b, s) ? oddLoad(b, si, d.date) : null;
  const lz = val && W.oddOk !== okKey && !far && lightZero(b, si, d.date);
  if (val && W.oddOk !== okKey && (far || oddReps(b, s) || lz)) {
    const ex = EX(b.exId);
    const fix = far ? 'w' : 'r';
    confirmBox(
      `${setShort(ex, { w: effW(b, si, d.date), r: reps, u: effU(b, si, d.date) }, !ex.bw)}?`,
      lz
        ? `0 ${ex.timed ? 'seconds' : 'reps'}? That's much lighter than your other sets today. Log it as missed, or go back and fix it.`
        : `${far || `${reps} ${ex.timed ? 'seconds' : 'reps'} is way past your ${rangeWords(b.plan)} and more than you've ever done on this lift.`} Log it, or go back and fix it.`,
      lz ? 'Log It as Missed' : 'Log It',
      () => {
        const at = held();
        if (!at) {
          rerenderKeepScroll();
          say('doneChanged');
          return;
        }
        // Yes to the numbers the question named: others typed since are asked about again.
        W.oddOk = `${at.bi}:${at.si}:${reps}:${load}`;
        setDone(at.bi, at.si, true, again);
        rerenderKeepScroll();
        if (then && s.done) then();
      },
      false,
      {
        label: 'Fix It',
        only: true,
        fn: () => {
          const at = held();
          if (!at) return;
          if (again) ui.refix = { b: blkRef(at.bi), s: at.si };
          // A number on one side is put right in that side's own field.
          const lr = far ? null : sidesOf(s),
            field = lr ? `.xs input[data-xf="${lr[0] === reps ? 'left' : 'right'}"]` : `.sg input[data-f="${fix}"]`;
          if (lr) {
            W.extra = { b: blkRef(at.bi), s: at.si, pt: !!s.pt, lr: true };
            redraw();
          }
          const f = document.querySelector<HTMLInputElement>(`${field}[data-b="${at.bi}"][data-s="${at.si}"]`);
          if (f) {
            f.focus();
            f.select();
          }
        }
      }
    );
    return;
  }
  const wasPR = rowPR(b, si, d);
  act(
    () => {
      if (val) {
        settleLoad(b, si, d.date);
        noteAsked(d, b, si);
      }
      s.done = val;
      assessSet(bi, si);
    },
    { inProgress: true }
  );
  if (val && isMissed(s) && isMain(s)) say('loggedMissed');
  const card = cardOf(d.ex, b),
    all = val && !d.editingId && card.every(blockDone);
  if (all) foldSoon(card);
  onLiftDraw(bi, redraw, si);
  if (!wasPR) prMoment(bi, si);
  if (val && !again) restAfter(bi, si);
  else if (!val && !again) restEnded(s);
  if (W.foldT) clearTimeout(W.foldT);
  W.foldT = null;
  // Its last set in this line done, the next line's first is brought clear of the bars, as the next set of its own is.
  const line = lineNow(card);
  const askRir =
    val &&
    state.settings.rirAsk === true &&
    !s.warm &&
    s.rir == null &&
    rirShow(EX(b.exId)) &&
    !!document.querySelector(`.rirb[data-b="${bi}"][data-s="${si}"]`);
  if (askRir) rirShowStrip(bi, si);
  else if (!val) rirClose();
  const nx = b.sets[si + 1];
  if (val && !again && !askRir && !d.editingId && b.plan.ss && !(nx && nx.drop && !nx.done)) ssNext(b);
  else if (val && !again && !askRir && !d.editingId && !b.plan.ss && line)
    nextSetClear(blockDone(b) ? d.ex.indexOf(line) : bi);
  if (all && !askRir) {
    const rf = blkRef(bi);
    W.foldT = setTimeout(() => autoFold(rf), FOLD_MS.tick);
  }
  if (val && card.flatMap(x => x.sets.filter(y => y.done)).length === 1 && orderAt(b) >= 0) orderSoon(b);
}
/* A lift done folds a moment after, so its last tick is seen. One opened by hand while it was ahead folds as any other
   once it is done; one opened again after it was done stays open, since the lifter came back to change it. */
/** Leaves a card just done open until its fold's moment (autoFold), and forgets it was opened by hand while ahead. */
export function foldSoon(card: readonly DraftBlock[]): void {
  const d = state.draft;
  if (!d) return;
  for (const x of card) {
    if (openAhead.has(x)) blkUnopen(d.ex.indexOf(x), x);
    if (!blkIsOpen(d.ex.indexOf(x), x)) W.foldWait.add(x);
  }
}

/** The cards of the superset block `b` is in, in order. */
const pairOf = (d: Draft, b: DraftBlock): DraftBlock[][] => cardsOf(d.ex).filter(c => c[0].plan.ss === b.plan.ss);

/* The rest a set starts, one rule for every way a set is logged in a workout in progress: the checkmark, reps typed,
   Type Sets. None after a warm-up, with the timer not on Auto, before a drop set waiting under it, or in a superset
   before the round is done: while a partner has done fewer sets and has one to do, whichever of them came first. */
/** Starts the rest after set si of lift bi, where it has one (above). */
function restAfter(bi: number, si: number): void {
  const d = state.draft;
  const b = d && d.ex[bi];
  const s = b && b.sets[si];
  if (!d || !b || !s || s.warm || d.editingId || d.past || !(+b.plan.rest > 0) || state.settings.timerMode !== 'auto')
    return;
  if (b.plan.ss) {
    const grp = pairOf(d, b),
      doneOf = (c: readonly DraftBlock[]): number => c.flatMap(x => x.sets).filter(q => q.done && isMain(q)).length,
      mine = doneOf(grp.find(c => c.includes(b)) ?? []);
    if (grp.some(c => doneOf(c) < mine && c.some(x => nextSet(x, isMain) >= 0))) return;
  }
  // A drop set waiting under this set is done straight after it, with no rest between.
  const nx = b.sets[si + 1];
  if (!s.drop && nx && nx.drop && !nx.done) return;
  startTimer(+b.plan.rest, restNext(bi), b.bid, s.rid);
}
/** Ends the rest set `s` started, once it is no longer done; a rest another set started, or one started by hand, goes on. */
function restEnded(s: DraftSet): void {
  if (s.rid && timer.row === s.rid) stopTimer();
}

/* The PR moment, as a set is marked done and becomes a PR (a tick, quick entry, Log them as shown: one rule): its
   message, a short gold pulse on the row, and a buzz where the phone allows it (Android; iPhones give web apps no
   vibration). Nothing when the set is no PR. */
/** Says set si of lift bi's PR, if it is one (above). */
function prMoment(bi: number, si: number): void {
  const said = prValues(bi, si);
  if (!said) return;
  sayWith('pr', said);
  const btn = document.querySelector(`[data-act="sDone"][data-b="${bi}"][data-s="${si}"]`);
  const row = btn && btn.closest('.sg');
  // The pulse is the page's effect, not the screen's: lit-html keeps the row between draws, so the mark goes when the pulse ends.
  if (row instanceof HTMLElement) {
    row.classList.remove('prflash');
    void row.offsetWidth;
    row.classList.add('prflash');
    row.addEventListener('animationend', () => row.classList.remove('prflash'), { once: true });
  }
  try {
    if (navigator.vibrate) navigator.vibrate(PR_BUZZ);
  } catch (e) {
    // Vibration is optional; a browser that refuses it changes nothing.
  }
}
/* Sets marked done together (quick entry, Log them as shown): each is scored as a tick scores it (assessSet, the next
   sets adjusted), and the last of them that is a PR is said, the one a lifter ticking them in turn would see last. */
/** After sets `done` of lift bi, none done before, were marked done together, says the last PR among them. */
export function prOfBatch(bi: number, done: readonly DraftSet[]): void {
  const d = state.draft;
  const b = d && d.ex[bi];
  if (!d || !b) return;
  for (let k = done.length - 1; k >= 0; k--) {
    const x = cardOf(d.ex, b).find(y => y.sets.includes(done[k]));
    if (x && rowPR(x, x.sets.indexOf(done[k]), d)) {
      prMoment(d.ex.indexOf(x), x.sets.indexOf(done[k]));
      return;
    }
  }
}

/* A ticked set's load or reps changed, typed in its field or stepped (one rule for both): a load or reps far off or a
   0 is asked about again, as at its tick (the set unticked and ticked again, `again`), else the set is scored again.
   A lift waiting to fold starts its moment over, so it does not fold away while its sets are being changed. True when
   it asked again. */
/** After a ticked set's load or reps change, typed or stepped: true when it asked about the set again, else it was scored again. */
export function doneChanged(bi: number, si: number, f: 'w' | 'r'): boolean {
  const d = state.draft;
  const b = d && d.ex[bi];
  const s = b && b.sets[si];
  if (!d || !b || !s || !s.done) return false;
  // The PR the set stood for as its field was focused: the number typed is in the set already.
  const said = saidAtFocus && saidAtFocus.s === s ? saidAtFocus.msg : prSaid(bi, si);
  saidAtFocus = null;
  if (W.foldT && W.foldWait.has(b)) {
    clearTimeout(W.foldT);
    const rf = blkRef(bi);
    W.foldT = setTimeout(() => autoFold(rf), FOLD_MS.tick);
  }
  if (f === 'w' ? !!oddLoad(b, si, d.date) : isMissed(s) || oddReps(b, s)) {
    setDone(bi, si, false, true);
    setDone(bi, si, true, true);
    return true;
  }
  act(() => assessSet(bi, si), { inProgress: true });
  prRetell(said, bi, si);
  return false;
}

/* A ticked set's PR as it stood when one of its fields was focused, so a number typed into it is told against what it
   was (doneChanged): the set holds the number as it is typed. */
let saidAtFocus: { s: DraftSet; msg: string | null } | null = null;
/** Notes the PR message row si of lift bi stands for as one of its fields is focused (above). */
export function notePrAtFocus(bi: number, si: number): void {
  const d = state.draft;
  const s = d && d.ex[bi] && d.ex[bi].sets[si];
  saidAtFocus = s && s.done ? { s, msg: prSaid(bi, si) } : null;
}

/** The PR message row si of lift bi of the workout open raises as it stands, or null when it is no PR. */
export function prSaid(bi: number, si: number): string | null {
  const v = prValues(bi, si);
  return v ? wordsOf('pr', v) : null;
}
/** What the PR message of row si of block bi says, as the registry's values (messages.ts, pr), or null when the row is not a PR. */
function prValues(bi: number, si: number): MsgVals['pr'] | null {
  const d = state.draft;
  const b = d && d.ex[bi];
  const s = b && b.sets[si];
  if (!d || !b || !s || !s.done) return null;
  const pr = rowPR(b, si, d);
  if (!pr) return null;
  const ex = EX(b.exId);
  return {
    kind: pr === 'Best' ? (estSaid(ex) ? 'New best estimate' : 'PR') : pr,
    lift: itemName(b),
    set: setShort(ex, { w: +(s.w ?? 0) || 0, r: s.r, u: s.u }),
    beat: prBeat(b.exId, s, d, earlierSets(b, si))
  };
}

/* A ticked set changed after its PR was said (its effort rated, its load or reps typed again) is told again as it now
   stands, so a message never keeps a number no screen shows: the one said is taken back, and the one it is now, if
   any, said. */
/** After a ticked set changes: takes back the PR message `said` before the change when it no longer holds, and says the one row si raises now. */
export function prRetell(said: string | null, bi: number, si: number): void {
  const now = prValues(bi, si);
  if ((now && wordsOf('pr', now)) === said) return;
  if (said) toastTakeBack(said);
  if (now) sayWith('pr', now);
}

/* The lift the screen brings up after lift i: the next one below it not done, else the first not yet started (a lift
   skipped above is gone back to only when nothing below is left). One answer for the fold's glide (autoFold), the rest
   card's "next:" (restNext) and the pills (liftsOn), so the three never point at different lifts. */
/** The place of the lift that comes up after lift i, or -1 when none does: with sets of its own left in another line, that one, or its superset's turn. */
function nextLift(d: Draft, i: number): number {
  const cards = cardsOf(d.ex),
    at = d.ex[i],
    c = at ? cards.findIndex(x => x.includes(at)) : -1,
    line = c >= 0 ? lineNow(cards[c]) : null;
  if (at && line && line !== at) return d.ex.indexOf((at.plan.ss && turnOf(d, at)) || line);
  // A lift folded by hand is put away, so none of the three names it.
  const open = (x: DraftBlock[]): boolean => !cardShut(d, x[0]);
  const nx =
    cards.find((x, j) => j > c && lineNow(x) && open(x)) ?? cards.find(x => x.every(blockUntouched) && open(x));
  return nx ? d.ex.indexOf(lineNow(nx) ?? nx[0]) : -1;
}
/** Whether the card block `b` is on is folded by hand: its first line holds that for all of them. */
function cardShut(d: Draft, b: DraftBlock): boolean {
  const [a] = cardAt(d.ex, d.ex.indexOf(b));
  return blkIsShut(a, d.ex[a]);
}
/** The block whose turn it is after a set of `b` in a superset: the next card of the group with a set left, its own the last. */
function turnOf(d: Draft, b: DraftBlock): DraftBlock | null {
  const grp = pairOf(d, b),
    k = grp.findIndex(c => c.includes(b));
  for (const c of [...grp.slice(k + 1), ...grp.slice(0, k + 1)]) {
    const to = c.includes(b) ? lineNow(c) : (lineNow(c) ?? c.find(x => nextSet(x, notWarm) >= 0));
    if (to && nextSet(to, notWarm) >= 0) return to;
  }
  return null;
}

/* The lift you are on (V 2026-11-09: "It will help reduce and avoid the overwhelm"), where minus and plus
   show: the one you last ticked a set of, typed a load or reps in, or stepped, while it is not done; once it is done,
   the lift the screen brings up after it (nextLift); with none, the first lift not done. A superset's lifts are done together, so each
   lift of its group with a set left is on with it. Held for this visit only (W.onLift): after a reload, the last lift
   with a set done stands for it, so the screen comes back to the lift the lifter was on, not to one skipped above. */
/** The lifts of the session that minus and plus show on now: the one you are on, or its superset's lifts with a set left. */
export function liftsOn(d: Draft): Set<DraftBlock> {
  // A lift is left while it is not done by the rule the screen folds it by (blockDone: a warm-up left unticked does
  // not keep it open), so the pills never go to a folded lift.
  const held = (x: DraftBlock): boolean => {
    const j = d.ex.indexOf(x);
    return j >= 0 && heldAt(j) >= 0 && (W.foldWait.has(x) || blkIsOpen(j, x));
  };
  /* Or while it holds the set you are on and is drawn open, done or not: reps typed in its last set tick it
     and finish it, and a minus or plus straight after is for that set, until the lift folds. */
  // A lift folded by hand is put away: the pills go on to the next one.
  const left = (x: DraftBlock): boolean => (!blockDone(x) || held(x)) && !cardShut(d, x);
  const seen = blkIdx(W.onLift),
    i = seen >= 0 ? seen : d.ex.reduce((k, x, j) => (x.sets.some(y => y.done && notWarm(y)) ? j : k), -1);
  const at = i >= 0 ? d.ex[i] : undefined;
  // Once it is done, the lift the screen brings up after it (nextLift, as the fold glides to it and the rest card
  // names it, not the first lift with a set left, which may be above and off screen), else the first.
  const nx = at && !left(at) ? nextLift(d, i) : -1;
  const b = at && left(at) ? at : nx >= 0 && left(d.ex[nx]) ? d.ex[nx] : d.ex.find(left);
  if (!b) return new Set();
  // Of each lift of its superset, the line to do next.
  return new Set(
    b.plan.ss
      ? pairOf(d, b)
          .flatMap(c => (c.includes(b) ? b : (lineNow(c) ?? c.find(left))) ?? [])
          .filter(left)
      : [b]
  );
}

/** How many of a block's sets its one line of warm-ups stands for: the warm-ups at its top, up to one shown as a row, or 0 while one has no weight or reps to take. */
export function warmFolded(d: Draft, b: DraftBlock): number {
  const n = b.sets.findIndex(x => notWarm(x) || W.warmRow.has(x)),
    k = n < 0 ? b.sets.length : n,
    free = !!EX(b.exId).bw;
  const shown = (x: DraftSet, i: number): boolean =>
    (free || (x.w ?? greyW(b, i, d.date)) != null) && +(x.r ?? greyR(b, i) ?? 0) > 0;
  return b.sets.slice(0, k).every(shown) ? k : 0;
}
/* The first set is where the eye goes on a lift, so nothing stays above it that is done with: the line is on the open lift
   alone, and goes once its warm-ups are checked off, or passed over for the first set. "Show Warm-Ups" in the lift's menu
   brings them back as rows. In a saved workout being edited it stays, since its warm-ups are all done. */
/** Whether an open lift draws its one line of warm-ups. */
export const warmLineOn = (d: Draft, b: DraftBlock): boolean =>
  !!d.editingId ||
  (b.sets.some(x => x.warm && !x.done) && !cardOf(d.ex, b).some(x => x.sets.some(y => y.done && notWarm(y))));
/** The line of a card a drop set goes to: the one with the last set done, else the one to do now. */
export const dropLine = (card: readonly DraftBlock[]): DraftBlock =>
  card.filter(x => x.sets.some(y => y.done && isMain(y))).pop() ?? lineNow(card) ?? card[card.length - 1];

/* The set minus and plus change (V, 2026-11-09: a minus or plus meant for the set just done must not change
   the next one, as reps typed in it tick it and the pills move on): the set you are on, the one you
   last typed in, touched, stepped or unticked, ticked or not, until your checkmark, a set added or another set logged
   moves you on (heldAt), to the set to do next (nextSet). Held for this visit only (W.onSet). */
/** The set of lift bi that minus and plus change: the one you are on when it is in this lift, else its next to do, or -1. */
export function stepAt(b: DraftBlock, bi: number): number {
  const i = heldAt(bi);
  return i >= 0 ? i : nextSet(b, state.draft && warmFolded(state.draft, b) ? notWarm : undefined);
}

/* Making a lift the one you are on opens it and folds the one before, and a tick can take a line out of the card above
   its rows; none of it may move what is under the finger. So the row tapped, or the lift, is held where it was on screen
   across the draw, by scrolling the page by what the draw moved it. Near the top of the page there may be too little to
   scroll by: then the lifts above that would have folded stay open (W.stay), until the next time one is started. */
/** Draws the session with `draw`, keeping row si of lift bi, or the lift itself, where it was on screen. */
export function heldDraw(bi: number, draw: () => void, si?: number): void {
  const d = state.draft,
    ref = blkRef(bi);
  const topOf = (): number | null => {
    const i = blkIdx(ref),
      el =
        (si != null && document.querySelector(`.sg [data-act="sDone"][data-b="${i}"][data-s="${si}"]`)) ||
        document.getElementById('blk-' + i);
    return el ? el.getBoundingClientRect().top : null;
  };
  const was = topOf(),
    open = [...document.querySelectorAll<HTMLElement>('#view .block:not(.folded):not(.ah)')].flatMap(
      x => d?.ex[Number(x.dataset.bi)] ?? []
    );
  draw();
  let now = topOf();
  if (was != null && now != null && pageY() + now - was < 0) {
    for (const x of open) W.stay.add(x);
    draw();
    now = topOf();
  }
  if (was != null && now != null && now !== was) pageBy(now - was);
}
/** Makes lift bi the one you are on and draws the session with `draw` as heldDraw does; one folded by hand opens. */
export function onLiftDraw(bi: number, draw: () => void, si?: number): void {
  const d = state.draft,
    b = d?.ex[bi];
  W.onLift = blkRef(bi);
  W.stay = new WeakSet();
  // The set you are on is on the lift you are on.
  if (W.onSet && blkIdx(W.onSet.b) !== bi) W.onSet = null;
  if (d && b) for (const x of cardOf(d.ex, b)) blkUnshut(d.ex.indexOf(x), x);
  heldDraw(bi, draw, si);
}

/** What a set's row shows, typed or in gray: what a tap that logs it saves. */
export const shownAs = (
  d: Draft,
  b: DraftBlock,
  si: number
): { w: number | null; u: Unit | null; r: number | null } => {
  const s = b.sets[si],
    gray = greyR(b, si);
  return {
    w: s.w ?? greyW(b, si, d.date),
    u: s.w != null ? (s.u ?? null) : greyU(b, si, d.date),
    r: hasReps(s) ? Number(s.r) : gray == null ? null : Math.round(gray)
  };
};
/* The set to do next, one answer for the outlined checkmark and the rest card: the next of the lift you are on, and, in a
   superset, of the lift whose turn it is, the one with the fewest sets done. */
/** The set to do next and its block, or null when none is left on the lift you are on. */
export function setDue(d: Draft): { b: DraftBlock; si: number } | null {
  let due: { b: DraftBlock; si: number; done: number } | null = null;
  for (const b of liftsOn(d)) {
    const si = nextSet(b, notWarm),
      done = cardOf(d.ex, b).reduce((t, x) => t + x.sets.filter(y => y.done && isMain(y)).length, 0);
    if (si >= 0 && (!due || done < due.done)) due = { b, si, done };
  }
  return due && { b: due.b, si: due.si };
}
/** Whether "Same as Last Time" has something to do on a block: main sets left, last time's to show, and not shown yet. */
export const canRepeat = (b: DraftBlock): boolean =>
  !!b.prevL?.length && !b.same && b.sets.some(s => !s.done && isMain(s));
/** What the rest card says comes after the rest of lift bi: the next set's numbers as its row shows them, "Next 175×10", or the next lift's name; empty when nothing is left. */
export function restNext(bi: number): string {
  const d = state.draft,
    b = d?.ex[bi];
  if (!d) return '';
  const due = setDue(d);
  if (due && b && cardOf(d.ex, b).includes(due.b)) {
    const x = shownAs(d, due.b, due.si);
    // With no load to show, its reps alone: a load of 0 is none of the row's.
    if (x.r != null)
      return `Next ${x.w == null ? `${x.r}${EX(due.b.exId).timed ? 's' : ' reps'}` : setShort(EX(due.b.exId), { ...x, w: x.w })}`;
  }
  const nx = due ? due.b : d.ex[nextLift(d, bi)];
  return nx ? `Next: ${itemName(nx)}` : '';
}
/* The rest under way follows the workout: a lift removed, swapped or moved, a set added, taken off or unticked while it
   runs changes what comes next, and the card says it as it is now. Called at each draw of the workout. */
/** Has the rest timer say what comes next as the workout stands now. */
export function restFollow(): void {
  const d = state.draft;
  if (d && timer.of) restSays(restNext(d.ex.findIndex(b => b.bid === timer.of)));
}

/* A superset's next set: after a set of one exercise in
   the group, the screen brings up the next exercise in the group with a set
   still to do, the first again after the last, so the lifter goes A1, A2,
   A1 without scrolling. Only the view moves: no field takes focus, so no
   keyboard comes up. */
/* The page moved after a tick waits until the finger has left the checkmark, and for the last of several ticks in a row:
   a second tap in the same place lands on the same set, never on the one the page brought there. A lifter who has
   touched or scrolled the page since the tick is doing something: it stays where they have it, never moved under a finger. */
let toShow: ReturnType<typeof setTimeout> | undefined;
/** Runs `show`, which moves the page to the set to do next, once the ticking has stopped, unless the page is touched or scrolled first. */
function afterTicks(show: () => void): void {
  clearTimeout(toShow);
  const at = pageY();
  const wait = setTimeout(() => {
    if (Math.abs(pageY() - at) <= 1) show();
  }, TICKS_MS);
  toShow = wait;
  window.addEventListener('pointerdown', () => clearTimeout(wait), { capture: true, once: true, passive: true });
}

function ssNext(b: DraftBlock): void {
  const d = state.draft;
  if (!d || !b.plan.ss) return;
  const to = turnOf(d, b);
  if (!to) return;
  const bi = d.ex.indexOf(to);
  const si = nextSet(to, notWarm),
    ref = blkRef(bi);
  afterTicks(() => {
    const row = document.querySelector(`[data-act="sDone"][data-b="${blkIdx(ref)}"][data-s="${si}"]`);
    const el = row && row.closest('.sg');
    if (el)
      try {
        el.scrollIntoView({ block: 'center', behavior: 'smooth' });
      } catch (e) {
        // Scrolling is best effort; the set is ticked either way.
      }
  });
}

/* The set to do next, after a tick, is lifted clear of the bars along the bottom when it sits under them, as the
   effort strip is: the rest timer rises with the tick, and the row it names would be under it, to be scrolled to before
   it can be read or tapped. Only the view moves, and only when the row is covered. */
function nextSetClear(bi: number): void {
  const b = state.draft && state.draft.ex[bi];
  const si = b ? nextSet(b, notWarm) : -1;
  if (si < 0) return;
  const ref = blkRef(bi);
  afterTicks(() => {
    const row = document.querySelector(`[data-act="sDone"][data-b="${blkIdx(ref)}"][data-s="${si}"]`);
    const el = row && row.closest('.sg');
    if (!el) return;
    const lim = bottomBarsTop();
    const r = el.getBoundingClientRect();
    if (r.bottom > lim - BAR_ROOM_PX.edge) pageBy(r.bottom - lim + BAR_ROOM_PX.gap, true);
  });
}

/* Typed reps, then a tap on the same row's RIR box: auto-mark waits
   until the RIR strip closes, picked or not. Ticking at once started the
   rest timer, whose bar rose under the finger near the bottom of the
   screen, so the tap landed on the timer and the strip never opened. */
export function autoPending(): void {
  const p = W.pendAuto;
  W.pendAuto = null;
  const d = state.draft;
  if (!p || !d || !state.settings.autoDone) return;
  const bi = blkIdx(p.b);
  if (bi < 0) return;
  const s = d.ex[bi].sets[p.s];
  if (!s || s.done || !hasReps(s)) return;
  W.lastAuto = { b: blkRef(bi), s: p.s, t: Date.now() };
  setDone(bi, p.s, true);
}

/** Opens the effort strip under a set, lifted into view above the rest bar and the tabs. */
export function rirShowStrip(bi: number, si: number): void {
  rirClose();
  const d = state.draft;
  if (!d || !d.ex[bi] || !d.ex[bi].sets[si]) return;
  if (!document.querySelector(`.rirb[data-b="${bi}"][data-s="${si}"]`)) return;
  W.stripAt = { b: blkRef(bi), s: si };
  redraw();
  // The tab bar, and the rest timer as the compact pill, which appears on the same tap, can cover the strip: lift it into view above them.
  requestAnimationFrame(() => {
    const st = document.querySelector('.rirstrip');
    if (!st) return;
    const lim = bottomBarsTop();
    const r = st.getBoundingClientRect();
    if (r.bottom > lim - BAR_ROOM_PX.edge) pageBy(r.bottom - lim + BAR_ROOM_PX.gap, true);
  });
}

/** Closes the effort strip, and runs an auto-mark that waited for it. */
export function rirClose(): void {
  if (!W.stripAt) return;
  W.stripAt = null;
  redraw();
  autoPending();
}

/* A load far from last time's (under MIX_RANGE[0] or over MIX_RANGE[1] of it) is the usual
   sign of a per-dumbbell or per-side mix-up. Said once per exercise per
   session, never blocking. Warm-ups and drop sets are expected to be lighter. */
/** Says once when a typed load is far from last time's, the usual sign of a per-dumbbell or per-side mix-up. */
export function mixCheck(bi: number, si: number): void {
  const d = state.draft;
  const b = d && d.ex[bi];
  const s = b && b.sets[si];
  if (!d || !b || !s || !isMain(s) || !(+(s.w ?? 0) > 0)) return;
  const ex = EX(b.exId);
  // Last time on the machine (or gym) in use, as the target reads it: one just added has none, so nothing is far off.
  const prev = liftRead(b.exId, d.date).filter(x => x.sid !== d.editingId && x.date <= d.date);
  const lastX = prev[prev.length - 1];
  const last = lastX ? lastX.topW : 0;
  // After a long break the lift starts fresh: a load far under one from years ago is no mix-up.
  if (!(last > 0) || longBreak(lastX, d.date)) return;
  const r = +(s.w ?? 0) / last;
  if (r >= MIX_RANGE[0] && r <= MIX_RANGE[1]) return;
  // A load its tick will ask about is said there, in the question, so no note goes over that question.
  if (!s.done && oddLoad(b, si, d.date) != null) return;
  const key = d.id + ':' + bi;
  if (mixSeen.has(key)) return;
  mixSeen.add(key);
  // Each load as entered, in its unit: one entered in the other unit from the lift's says its own (typedLabel).
  const said = (w: number, u: Unit | null | undefined): string =>
    u && u !== liftU(ex) ? typedLabel(ex, w, u) : fmtWOf(ex, w);
  const lu = unitAt(everySet(lastX), last);
  sayWith('mixedLoad', {
    load: s.u && s.u !== liftU(ex) ? said(+(s.w ?? 0), s.u) : `${fmtWOf(ex, +(s.w ?? 0))} ${liftU(ex)}`,
    above: r > 1,
    last: said(last, lu),
    as: loadWords(ex)
  });
}

/* ---------- folds and order ---------- */

/* A done exercise brings up the next one not done below it or, with none
   below, the first one above not started yet; never one started and left
   (V, 2026-11-02): an earlier exercise left with a set not ticked is
   one the lifter moved on from, and in a blank session, where nothing is
   below until it is added, going back to it would take the screen up after
   every exercise finished. One not started is still to do (a past workout
   typed in out of order). Finish asks about the sets left. */
/** The exercise a done block folds to, after its moment: the next one not done below it, or the first not started above, is brought up, unless the thumb is already in it. */
export function autoFold(ref: BlkRef | null): void {
  W.foldT = null;
  if (dragging()) return;
  const d = state.draft;
  if (!d || d.editingId || ui.modal || !sessionShown()) return;
  const bi = blkIdx(ref);
  const b = bi < 0 ? null : d.ex[bi];
  if (!b || !cardOf(d.ex, b).every(blockDone) || blkIsOpen(bi, b)) return;
  // Any open effort strip waits the fold, not only this exercise's (the rebuild would close a strip just opened on the next one).
  if (document.querySelector('.rirstrip')) {
    W.foldT = setTimeout(() => autoFold(ref), FOLD_MS.strip);
    return;
  }
  const nx = nextLift(d, bi);
  const a0 = nx >= 0 ? document.getElementById('blk-' + nx) : null;
  const top0 = a0 ? a0.getBoundingClientRect().top : null;
  rerenderKeepScroll();
  const a1 = nx >= 0 ? document.getElementById('blk-' + nx) : null;
  if (!a1 || top0 == null) return;
  const ae = document.activeElement;
  // The thumb in it already (a field focused): it stays where it is.
  if (ae && a1.contains(ae)) pageBy(a1.getBoundingClientRect().top - top0);
  else foldGlide(a1, top0);
}

/* The next exercise comes up in one glide from where it was to the top of the screen under the bar (V
   2026-11-04: "ensure scrolling is seamless"). The fold above it takes the done exercise's sets away at once.
   Scrolling to keep the next one where it was, then smoothly to it, fails where the fold takes away more than the
   page is scrolled (the first exercise of a session, always): that scroll stops at the top, so the screen jumps to
   the session's title and glides back down. Here the space the fold took away is held
   above the next exercise and given back over the glide while the page scrolls, so the next exercise moves only up
   the screen, from where it was to its place. The margin is worked out as the page moves, and taken off at the end;
   a touch or a wheel stops the glide where it is. */
/** The glide's ease out: the share of the way left falls as the cube of the time left (a curve's shape, not a measure). */
const GLIDE_EASE = 3;

function foldGlide(a1: HTMLElement, top0: number): void {
  const y0 = pageY(),
    r1 = a1.getBoundingClientRect(),
    a = r1.top;
  const cs = getComputedStyle(a1);
  const m0 = parseFloat(cs.marginTop) || 0,
    sm = parseFloat(cs.scrollMarginTop) || 0;
  // Where scrolling it into view puts it: its own scroll margin under the frame's top (the status bar's bottom), the
  // frame's own scroll padding too if it has one. a is on the screen, so the frame's top is taken off.
  const most = pageMost();
  const y1 = Math.max(0, Math.min(most, y0 + a - frameTop() - sm));
  const vEnd = y0 + a - y1;
  const held = Math.max(0, top0 - a);
  let calm = false;
  try {
    calm = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  } catch (e) {
    // A browser without matchMedia glides.
  }
  const clear = (): void => {
    a1.style.removeProperty('margin-top');
    if (!a1.getAttribute('style')) a1.removeAttribute('style');
  };
  if (calm) {
    pageTo(y1);
    return;
  }
  const t0 = performance.now();
  let stopped = false;
  /* A touch or a wheel stops it, the next exercise left where it is on the screen; where the page cannot leave it
     there without scrolling above its top (the glide's first frames), where the glide ends. */
  const stop = (): void => {
    if (stopped) return;
    stopped = true;
    const r = a1.getBoundingClientRect().top;
    clear();
    const keep = pageY() + a1.getBoundingClientRect().top - r;
    pageTo(keep < 0 ? y1 : keep);
    off();
  };
  const off = (): void => {
    window.removeEventListener('touchstart', stop);
    window.removeEventListener('wheel', stop);
  };
  window.addEventListener('touchstart', stop, { passive: true });
  window.addEventListener('wheel', stop, { passive: true });
  const frame = (now: number): void => {
    if (stopped) return;
    if (!a1.isConnected) {
      stopped = true;
      off();
      return;
    }
    // A frame's time can be a little before the glide began (it is when the frame started): never under 0, or the first frame moved it down.
    const k = Math.max(0, Math.min(1, (now - t0) / FOLD_MS.glide));
    const e = 1 - (1 - k) ** GLIDE_EASE;
    a1.style.marginTop = `${m0 + held * (1 - e)}px`;
    const v = top0 + (vEnd - top0) * e;
    pageTo(Math.max(0, pageY() + a1.getBoundingClientRect().top - v));
    if (k < 1) {
      requestAnimationFrame(frame);
      return;
    }
    stopped = true;
    clear();
    // Where it is now, so a draw during the glide (the timer, a tick) leaves no step at the end.
    pageTo(Math.max(0, pageY() + a1.getBoundingClientRect().top - vEnd));
    off();
  };
  frame(t0);
}

/** Keeps each superset of a session whole (routines.ts fixSupersets), a lift of several lines counting once. Called inside a change given to act. */
export function pairCards(d: Draft): void {
  const cards = cardsOf(d.ex);
  fixSupersets(cards.map(c => c[0].plan));
  for (const c of cards) for (const b of c) b.plan.ss = c[0].plan.ss;
}

/** Takes a line of a lift's plan, `b`, out of the session, its other lines staying: its note and pictures go to the first of them, and their targets are read again. Called inside a change given to act. */
export function lineOut(b: DraftBlock): void {
  const d = state.draft;
  if (!d) return;
  const card = cardOf(d.ex, b),
    next = card.find(x => x !== b);
  if (!next) return;
  if (b === card[0]) {
    next.note = b.note;
    next.lastNote = b.lastNote;
    if (b.pics) next.pics = b.pics;
  }
  keepLiftMachine(d, [b]);
  keepOpen(() => d.ex.splice(d.ex.indexOf(b), 1));
  followLines(next, true);
}

/** Repairs the supersets of a session whose lifts changed (one left with no partner is a lift on its own), and gives what Undo calls to put them back as they were. */
export function repairSupersets(d: Draft): () => void {
  const was = d.ex.map(b => ({ b, ss: b.plan.ss }));
  pairCards(d);
  return () => {
    for (const { b, ss } of was) b.plan.ss = ss;
  };
}

/* One way to move an exercise in a session: the drag, the arrow keys on its
   handle and the ⋯ menu's Move up and Move down all come here. A superset
   split by the move is undone (its members are no longer next to each
   other, so the rest timer would never start), and a pending fold is dropped
   because the lifter is rearranging and should not have an exercise fold
   under them. */
/** The place among a session's exercises of the one block `b` is of, all its lines being one. */
export const cardIndex = (d: Draft, b: DraftBlock | undefined): number =>
  b ? cardsOf(d.ex).findIndex(c => c.includes(b)) : -1;
/** Moves the exercise block `b` is of, with all its lines, to be the `to`-th of the session (the last at most); false when nothing moved. */
export function moveCard(b: DraftBlock, to: number): boolean {
  const d = state.draft;
  if (!d) return false;
  const cards = cardsOf(d.ex),
    from = cardIndex(d, b),
    end = Math.min(to, cards.length - 1);
  if (from < 0 || end < 0 || from === end) return false;
  if (W.foldT) clearTimeout(W.foldT);
  W.foldT = null;
  act(
    () =>
      keepOpen(() => {
        move(cards, from, end);
        d.ex.splice(0, d.ex.length, ...cards.flat());
        pairCards(d);
      }),
    { inProgress: true }
  );
  return true;
}

/** Moves the exercise block a is of to where the one block b is of stands; false when nothing moved. */
export function moveBlock(a: number, b: number): boolean {
  const d = state.draft;
  return !!d?.ex[a] && !!d.ex[b] && moveCard(d.ex[a], cardIndex(d, d.ex[b]));
}
/** Moves the exercise block i is of up or down by one exercise; false when nothing moved. */
export function stepCard(i: number, dir: 1 | -1): boolean {
  const d = state.draft,
    b = d?.ex[i];
  if (!d || !b) return false;
  return moveCard(b, cardIndex(d, b) + dir);
}

/* Starting an exercise ahead of ones not yet touched moves it up, to just
   after the last one touched (V, 2026-10-13: a lift done out of order stayed
   below empty ones). It waits until no field is being typed in, no effort
   strip or sheet is open, and a pending fold has run, so a draw never takes
   a field from under the thumb; the moved exercise stays where it is on the
   screen, and the untouched ones go below it. The block itself is
   remembered, not its place. Never in a superset, a past workout, or an
   edit from History, and never past the same lift (Last and grey reps read
   repeats of a lift by order), nor between two halves of a superset. */
/** Whether a block holds nothing of the lifter's yet: no set done, no number typed. */
export const blockUntouched = (b: DraftBlock | undefined): boolean =>
  !!b && !b.sets.some(x => x.done) && b.sets.every(x => rowBlank(x));

/** Where a block whose first set was just ticked moves up to, or -1. */
export function orderAt(b: DraftBlock): number {
  const d = state.draft;
  if (!d || d.editingId || d.past || !b || (b.plan && b.plan.ss)) return -1;
  const cards = cardsOf(d.ex),
    c = cards.findIndex(x => x.includes(b));
  if (c < 1 || !b.sets.some(x => x.done)) return -1;
  let j = c;
  while (j > 0 && cards[j - 1].every(blockUntouched) && cards[j - 1][0].exId !== b.exId) j--;
  const ss = (k: number): string | null => cards[k][0].plan.ss;
  while (j < c && j > 0 && ss(j) && ss(j - 1) === ss(j)) j++;
  return j < c ? d.ex.indexOf(cards[j][0]) : -1;
}

/** Moves a lift just begun up to its place (orderAt); an untick soon after puts it back (ordBack). False when it stays where it is. */
export function orderUp(d: Draft, b: DraftBlock): boolean {
  const j = orderAt(b),
    was = cardIndex(d, b);
  if (j < 0 || !moveBlock(d.ex.indexOf(b), j)) return false;
  ordBack.set(b, { i: was, t: Date.now() });
  return true;
}
function orderSoon(b: DraftBlock): void {
  if (!orderQ.includes(b)) orderQ.push(b);
  if (W.orderT) clearTimeout(W.orderT);
  W.orderT = setTimeout(orderRun, ORDER_MS.soon);
}

/** Moves up the blocks waiting to (orderSoon), once nothing is being typed or open; the last one ticked stays where it is on the screen. */
export function orderRun(): void {
  W.orderT = null;
  const d = state.draft;
  if (!d) {
    orderQ.length = 0;
    return;
  }
  const ae = document.activeElement;
  const typing =
    !!ae && (/^(INPUT|TEXTAREA|SELECT)$/.test(ae.tagName) || (ae instanceof HTMLElement && ae.isContentEditable));
  if (
    sessionShown() &&
    (typing || dragging() || drawing() || ui.modal || W.foldT != null || document.querySelector('.rirstrip'))
  ) {
    W.orderT = setTimeout(orderRun, ORDER_MS.again);
    return;
  }
  const q = orderQ.splice(0).filter(b => d.ex.includes(b));
  if (!q.length) return;
  liftStays(d, q[q.length - 1], () => {
    let moved = false;
    for (const b of q) {
      // Only the focused field still carries a number, since it is markup; the set waiting to be confirmed, the pending auto-mark and the fold timer all hold the exercise itself.
      const field = ae instanceof HTMLElement && /^\d+$/.test(ae.dataset.b || '') ? ae : null,
        of = field && d.ex[Number(field.dataset.b)];
      if (!orderUp(d, b)) continue;
      if (field && of) field.dataset.b = String(d.ex.indexOf(of));
      moved = true;
    }
    if (moved && sessionShown()) rerenderKeepScroll();
  });
}
/** Runs a change that moves lifts and draws, the lift given staying where it was on the screen. */
export function liftStays(d: Draft, b: DraftBlock, change: () => void): void {
  const top = (): number | undefined =>
    sessionShown() ? document.getElementById('blk-' + d.ex.indexOf(b))?.getBoundingClientRect().top : undefined;
  const was = top();
  change();
  const now = top();
  if (was != null && now != null && now !== was) pageBy(now - was);
}

/* ---------- the grey reps taken ---------- */

/* Auto-mark and the grey reps. With auto-mark on, typing reps and leaving the
   field ticks the set (the change handler). Leaving an empty field whose grey
   number is last time's reps is the same confirmation without the typing, so
   it ticks the set with that number, like tapping the checkmark. The iPhone
   number pad has no Next key; its keyboard Done or a tap elsewhere is how a
   field is left there, so both routes land here. Moving to the same row's
   load or RIR is not leaving the set, a tap on a button does that button's
   job instead (the row's own checkmark already takes the grey number), and a
   locked or backgrounded phone blurs fields without the lifter doing anything. */
export function acceptGrey(bi: number, si: number): boolean {
  const d = state.draft;
  if (!d || !state.settings.autoDone || drawing()) return false;
  const b = d.ex[bi];
  const x = b && b.sets[si];
  /* The number the field shows is the one confirmed: reps already in the set (typed, or put there by minus and plus,
     which leave a set unticked), else its grey reps; a warm-up or a drop takes its grey reps here too. */
  if (!b || !x || x.done) return false;
  const lr = +(x.r ?? 0) > 0 ? +(x.r ?? 0) : greyR(b, si);
  if (lr == null || !(lr > 0)) return false;
  // The grey reps and the tick are one change, saved once (as sDone's).
  act(
    () => {
      x.r = Math.round(lr);
      W.lastAuto = { b: blkRef(bi), s: si, t: Date.now() };
      setDone(bi, si, true);
    },
    { inProgress: true }
  );
  return true;
}

/* ---------- the screen's actions ---------- */

/** Distance as typed, in the unit shown (miles to someone logging in lb), as kept: km, absent when none. */
export const distIn = (v: string): number | null => {
  const n = numIn(v);
  return n != null && n > 0 ? Math.min(r3(appU() === 'kg' ? n : n * KM_MI), LIMITS.distKm) : null;
};

/* ---------- typed sets ---------- */

/** Sets typed or dictated for a lift (importing.ts's readSets), the loads in the lift's unit unless conv says otherwise. */
export function parseSets(
  text: unknown,
  ex: { bw?: boolean | undefined; unit?: 'kg' | 'lb' | undefined },
  defW: number | null | undefined,
  conv?: ((v: number) => number) | null,
  rpe?: boolean,
  defU?: Unit | null
): TypedSet[] | null {
  /* A load typed is a number, which fromD always turns into one, in the lift's unit (kept as its unit); a load typed
     with its unit is read in that unit; a set with no load takes the default load with its unit (defU). */
  return readSets(
    text,
    ex,
    defW,
    conv || ((v: number) => Number(fromDOf(ex, v))),
    rpe,
    true,
    conv ? null : liftU(ex),
    defU
  );
}
/** The load the row a new set of a lift goes in (newSetAt) has or shows in grey, one to be added included, with its unit. */
export function newSetLoad(b: DraftBlock, date: string): { w: number | null; u: Unit | null } {
  const at = newSetAt(b);
  const to = at < b.sets.length ? b : { ...b, sets: [...b.sets, newRow()] };
  return { w: effW(to, at, date), u: effU(to, at, date) };
}
/** The sets a text typed or said for a lift reads as (importing.ts readSets), a line break a comma; null when it can't be read. Reps alone take the load the row they go in shows, one to be added included. */
export function typedSets(b: DraftBlock, date: string, text: string): TypedSet[] | null {
  const to = newSetLoad(b, date);
  const one = text.replace(/\s*\n\s*/g, ', ').replace(/[,\s]+$/, '');
  return one ? parseSets(one, EX(b.exId), to.w, null, rirScale() === 'rpe', to.u) : null;
}
/** Where typed sets go, in order: each in the next line of the lift's plan with a row free, else one more of the last, at its load; reps alone on a plan of several lines take the load their row shows. */
export function typedInto(
  card: readonly DraftBlock[],
  list: readonly TypedSet[],
  date: string
): { b: DraftBlock; w: number | null; u: Unit | null; set: TypedSet }[] {
  // What each line showed as the sets were typed, before one of them moves it.
  const lines = card.map(b => ({ b, sets: [...b.sets], shown: newSetLoad(b, date) })),
    ex = EX(card[0].exId);
  return list.map(set => {
    const y = lines.find(c => newSetAt(c) < c.sets.length) ?? lines[lines.length - 1];
    y.sets[newSetAt(y)] = { ...newRow(), done: true };
    // With the unit it was typed in (parseSets), else the one the app made it in.
    return set.alone && card.length > 1
      ? { b: y.b, ...y.shown, set }
      : { b: y.b, w: loadOut(ex, set.w), u: set.u ?? (set.w ? unitOnGrid(set.w) : null), set };
  });
}
/* Sets typed for a lift each go in the row a new set goes in (rowForNew),
   ticked; a set far off is left for setDone's question, as a tick asks it
   (not 1000x8 saved as typed, a 1285 kg PR). On an
   assisted lift the numbers typed or said are the machine's help. */
/** Puts typed sets in a lift's free rows, ticked unless one is far off (then asked about); how many were typed, and how many of them were added as new rows. */
export function fillSets(bi: number, list: TypedSet[]): { n: number; added: number } {
  const d = state.draft;
  const b = d && d.ex[bi];
  if (!d || !b) return { n: 0, added: 0 };
  const card = cardOf(d.ex, b);
  let far: [DraftBlock, number] | null = null,
    added = 0;
  const ticked: DraftSet[] = [];
  act(
    () => {
      for (const { b: y, w, u, set: p } of typedInto(card, list, d.date)) {
        const { at: si, row: x, added: isNew } = rowForNew(y);
        if (isNew) added++;
        setLoad(x, w, u, 'me');
        x.r = p.r;
        x.rir = p.rir;
        Object.assign(x, extrasOf(p));
        x.done = !oddLoad(y, si, d.date) && !oddReps(y, x);
        // Ticked here by the app, it keeps what was asked of it, and is scored, as a set ticked by its button is; one
        // far off is ticked, and keeps it, when its question is answered (setDone).
        if (x.done) {
          noteAsked(d, y, si);
          assessSet(d.ex.indexOf(y), si);
          ticked.push(x);
        }
        if (!x.done) far ??= [y, si];
      }
    },
    // Many rows filled and ticked at once: Undo takes them all back (docs/RULES.md U).
    { inProgress: true, undo: true }
  );
  // Its PR said as a tick says it (prOfBatch).
  prOfBatch(bi, ticked);
  const last = ticked[ticked.length - 1],
    on = card.find(x => x.sets.includes(last));
  if (on) restAfter(d.ex.indexOf(on), on.sets.indexOf(last));
  // Read through a function, since what the change above set is not seen here otherwise.
  const ask = ((): [DraftBlock, number] | null => far)();
  if (ask) {
    rerenderKeepScroll();
    setDone(d.ex.indexOf(ask[0]), ask[1], true);
  }
  return { n: list.length, added };
}
