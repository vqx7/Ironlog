/* What the analytics tell the lifter: the lifts moving and
   stalled, the stalls that point to fatigue, the coach's one line, a muscle's
   trend in words, the size check's sites, and the check-in against how
   sessions went (readiness). */

import type { ExPoint, ExerciseLike, Exposure, Model, Score } from './model';
import {
  EXIn,
  activeRoutineIn,
  exInjuryIn,
  exNameIn,
  freeModeIn,
  injuredSetIn,
  breakOnIn,
  isRestWeekIn,
  sortedSessionsIn,
  unitAt,
  weekStartIn
} from './model';
import { IDXIn, stallWordsIn } from './analytics';
import { trendScope, trendW } from './trend';
import { ON_PLAN_TIP, actualAvg4In, avgWaitIn, muscleStatusIn, recentLighterIn, AVG_WEEKS } from './weeks';
import {
  GROW_PCT,
  atLoad,
  lighter,
  STALL,
  LIGHTER_SET_SHARE,
  LIGHT_SHARE,
  DELOAD_GAP_DAYS,
  TREND_WEEKS
} from './formulas';
import { MK, ML, isCompound, noE1 } from './library';
import { andList, r1, PERCENT, pctOf, shareWords, upFirst, WEEK_DAYS } from './util';
import { effLeast, effScaleOf, fmtDateFrom, LIGHT_RIR } from './format';
import { belowMin } from './volume';
import { plannedPerWeek, plannedSetsIn } from './routines';
import { planForIn } from './plans';
import { saidLoadIn } from './loads';
import { CHECKIN_TOP, isWork } from './records';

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

/* The lifts moving up, fastest first, with the weeks their trend covers:
   those being trained now (ExStat.current), as a stall is read.
   Every entry of IDX's exStats is a lift's stats (it holds no empty ones),
   and a moving lift has a change, as the ! say. */
export function moversIn(M: Model): { id: string; pct: number | null; wk: number }[] {
  return Object.entries(IDXIn(M).exStats)
    .filter(([, x]) => x!.moving && !x!.stalled && x!.current)
    .sort((a, b) => b[1]!.pct! - a[1]!.pct!)
    .map(([id, x]) => ({ id, pct: x!.pct, wk: x!.spanW || 2 }));
}

/** One row of Today's Lifts moving: the lift, the weeks its trend covers, its line, and its latest heaviest set (kg, with the unit it was entered in). */
interface Mover {
  id: string;
  wk: number;
  line: number[];
  top: Pick<ExPoint, 'w' | 'r' | 'u'> | null;
}
/* Today's Lifts moving (V 2026-11-03: "if they're accurate and
   not distracting"): the lifts Stats' summary and the coach call clearly
   rising (moversIn), in their order. Each line is exactly what the trend is
   fitted to (ExStat.trendTv: the current range's sessions within the
   trend's weeks, each one's reading), so it rises where the reading does. A
   load alone draws a flat line with one step on a lift whose reps rise
   between loads; every session in the trend's weeks mixes a heavy day's and
   a light day's readings into a zigzag that falls while the lift rises. The number beside it is a set the lifter did, never an estimate:
   the latest session's heaviest working set. */
/** The rising lifts, each with its line and its latest heaviest set. */
export function liftsMovingIn(M: Model): Mover[] {
  const I = IDXIn(M);
  return moversIn(M).map(({ id, wk }) => {
    const all = I.byEx[id] || [];
    const st = I.exStats[id];
    /* A lift moving by its load step reads a lower estimate than where its window began (trend.ts): its line is its
       loads then, which rose, so a line beside "rising" never falls. */
    const line =
      st && st.pct != null && st.pct < 0
        ? trendW(trendScope(all, I.anchor)).map(x => x.topW)
        : st
          ? st.trendTv.slice()
          : [];
    const last = all[all.length - 1];
    let top: Mover['top'] = null;
    for (const p of last ? last.pts : [])
      if (!top || p.w > top.w || (p.w === top.w && p.r > top.r)) top = { w: p.w, r: p.r, u: p.u };
    return { id, wk, line, top };
  });
}

/* The ids of the lifts that have stalled. Every entry of IDX's exStats is a
   lift's stats, as the ! says. */
export function stalledIdsIn(M: Model): string[] {
  return Object.entries(IDXIn(M).exStats)
    .filter(([, x]) => x!.stalled)
    .map(([id]) => id);
}

/** Main lifts stalled at once that suggest a deload week, and the names the line lists. */
export const FATIGUE_STALLS = 3;

/* Whether the main lifts stalled point to fatigue: FATIGUE_STALLS or more at
   once, while progress has stopped broadly. In a week whose word is
   Progressing most lifts trained are rising, so the stalled ones are each the
   lift's own to change, not a reason for a deload (verdictIn). One test for
   the coach's deload and for Stats, which says it in red. */
/** Whether the main lifts stalled at once point to fatigue (above). */
export function fatigueCallIn(M: Model): boolean {
  return fatigueStallsIn(M, stalledIdsIn(M)).length >= FATIGUE_STALLS && verdictIn(M).word !== 'Progressing';
}
/** The muscles the on-plan line names before "and N more". */
const ON_PLAN_SHOWN = 4;
/** Weeks of the last AVG_WEEKS with no training at which the Coach says so first, before any set count (a convention). */
export const MISSED_WEEKS_SAID = 2;

/* A lift whose last STALL.sessions sessions logged drop sets and no main sets is read
   from drop sets alone (IDX uses them when there is nothing else); it can
   show as stalled, but it says nothing about fatigue, so it never counts
   toward "stalled at once". Read from the log here,
   so IDX keeps its shape. */
export function dropOnlyLiftIn(M: Model, id: string): boolean {
  const ss = sortedSessionsIn(M);
  let n = 0;
  for (let i = ss.length - 1; i >= 0 && n < STALL.sessions; i--) {
    const bs = ss[i].ex.filter(b => b.exId === id);
    if (!bs.length) continue;
    n++;
    if (bs.some(b => b.sets.some(s => isWork(s) && !s.drop))) return false;
  }
  return n > 0;
}

/* Stalls that can point to whole-body fatigue: compound lifts with a
   strength estimate. A plank held at 60 s or curls stuck at one dumbbell say
   little about recovery, so they do not count toward "3 lifts stalled at
   once, a deload week may help". They are still listed as stalled. */
export function fatigueStallsIn(M: Model, ids: readonly string[]): string[] {
  return ids.filter(id => {
    const e = EXIn(M, id);
    return e && !e.timed && !noE1(e) && isCompound(e) && !dropOnlyLiftIn(M, id);
  });
}

/* What a stall is, in the words the coach's tip and a lift's headline on
   Stats both use, so the headline's words never fall behind the rule. */
/** The stall rule, as a lifter reads it. */
export const STALL_WHY = `Flat or down over its last ${STALL.sessions} sessions (or ${STALL.days / WEEK_DAYS} weeks) in each rep range you train it in, leaving out ones done lighter; with no PR in the last ${STALL.noProgress} of them, nor a set stronger than any before it in a session left out since the third-last, no heavier load, and no more reps at the same load.`;

/* A lift trained in more than one rep range falls only when it falls in
   each (V 2026-10-19), said in a lift's headline tip. */
/** The falling rule for a lift in two rep ranges, as a lifter reads it. */
export const FALL_WHY =
  'A lift trained in more than one rep range reads as falling only when it falls in each, as for a stall.';

/** Whether a lift's last session not done lighter had every set at its
    working load at the top of its range: the range the routine plans for the
    lift on the day that session was done on, found by the session's day, else
    by the range the session was done at, else the lift's plan (a lift
    there is due a step up, not a new range). The plan as it is now, so a
    range changed since reads as before. One test for the coach and the lift's
    headline on Stats (read with no day, the first day's plan on a lift on
    two days, 60 x 12 on a light day of 12 to 15, its bottom, would read as
    the top of the heavy day's 6 to 10, "due a step up"). */
export function atRangeTopIn(M: Model, id: string): boolean {
  const st = IDXIn(M).exStats[id];
  if (!st || !st.last) return false;
  const x = st.last,
    rr = x.rr;
  const R = activeRoutineIn(M);
  const sess = M.s.sessions.find(q => q.id === x.sid);
  const day =
    R.days.find(d => !!sess && d.id === sess.dayId && d.items.some(it => it.exId === id)) ||
    (rr
      ? R.days.find(d => d.items.some(it => it.exId === id && +it.repMin === rr[0] && +it.repMax === rr[1]))
      : undefined);
  const top = +planForIn(M, id, R, day ? day.id : null).repMax;
  const lw = atLoad(x.pts, x.topW);
  return lw.length > 0 && lw.every(q => q.r >= top);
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
      why: 'It does not count as missed: your averages, streak, and adherence skip it, and your targets pick up where they were.',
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

/** A muscle below target as the coach ranks it: its average, its target, and whether it is a priority or lagging. */
type Under = { m: string; got: number; lo: number; hi: number; pri: number; lag: number };

/** The coach on a muscle below target (coachIn): sessions missed against the plan first, then a plan that reaches the target done short of hard, then sets to add, the largest shortfall first; null when none is below. */
function shortfallLineIn(
  M: Model,
  R: ReturnType<typeof activeRoutineIn>,
  avg: NonNullable<ReturnType<typeof actualAvg4In>>,
  under: readonly Under[],
  liftFor: (m: string) => { id: string | null; blocked: boolean }
): CoachLine | null {
  const per = plannedPerWeek(R);
  if (under.length && !freeModeIn(M) && per > 0 && Math.round(avg._sess) < per)
    return {
      tone: 'yellow',
      text: `You made ${r1(avg._sess)} of ${per} planned sessions a week. Getting them in matters more than adding sets.`,
      why: `Your plan's sets assume every planned session is done; over your recent full weeks you made ${r1(avg._sess)} a week of the ${per} it plans. A routine with fewer days fits fewer sessions.`,
      act: null
    };
  if (under.length) {
    const u = under[0];
    const gap = Math.max(1, Math.ceil(u.lo - u.got));
    const exId = liftFor(u.m).id;
    /* The plan already reaches the target (a lifter doing every planned
       set is not told for weeks to add sets). The shortfall is then sets skipped, or ended 4 or more in
       reserve, as a lift's first sessions are while its load is found, so
       adding sets is not the fix. Not in Freestyle mode, where the plan is
       not what the lifter follows. */
    const planned = plannedSetsIn(M, R)[u.m] || 0;
    // Hard and not, in the lifter's effort scale, as the engine's sentences say effort (format.ts, effScaleOf).
    const rpe = effScaleOf(M.s.settings) === 'rpe';
    const hard = rpe ? 'RPE 7 or harder' : '3 or fewer reps in reserve',
      easy = rpe ? 'at RPE 6 or easier' : 'with 4 or more in reserve';
    if (!freeModeIn(M) && !belowMin(planned, u.lo))
      return {
        tone: 'yellow',
        text: `${ML[u.m]}: ${r1(u.got)} hard set${r1(u.got) === 1 ? '' : 's'} a week, target ${u.lo}-${u.hi}. Your plan has ${r1(planned)}: do every planned set${M.s.settings.rirMode === 'off' ? '' : `, to ${hard}`}.${under.length > 1 ? ` ${under.length - 1} more below target.` : ''}`,
        why: `Your average of hard sets per week over your recent full weeks. Your plan already reaches the target, so the gap is in how the sets are done, not how many are planned: ${M.s.settings.rirMode === 'off' ? 'a planned set skipped does not count.' : `a set counts as hard at ${hard}, so a planned set skipped, or ended ${easy} (as a lift's first sessions are while its load is found), does not.`}`,
        act: { label: `See ${ML[u.m]}`, sec: 'volume', m: u.m }
      };
    const how = exId
      ? `Add ${gap} set${gap > 1 ? 's' : ''} a week to ${exNameIn(M, exId)}.`
      : 'Add an exercise for it.';
    return {
      tone: 'yellow',
      text: `${ML[u.m]}: ${r1(u.got)} hard set${r1(u.got) === 1 ? '' : 's'} a week, target ${u.lo}-${u.hi}. ${how}${under.length > 1 ? ` ${under.length - 1} more below target.` : ''}`,
      why: `Your average of hard sets per week over your recent full weeks. The largest shortfall comes first, and priority muscles before the rest.${exId ? '' : ' Nothing in your routine trains it directly.'}`,
      act: { label: `See ${ML[u.m]}`, sec: 'volume', m: u.m }
    };
  }
  return null;
}

/** The coach with no shortfall and no stall (coachIn): a muscle whose strength falls, a lift that falls, the wait for a first average, every muscle on plan, or every muscle at target. */
function lastWordIn(
  M: Model,
  I: ReturnType<typeof IDXIn>,
  avg: ReturnType<typeof actualAvg4In>,
  mst: ReturnType<typeof muscleStatusIn> | null,
  inj: ReturnType<typeof injuredSetIn>
): CoachLine {
  // Missing RIR is not coached: it is optional by design and blanks are read as your usual RIR.
  // Scores are sorted high to low, so the steepest fall is the last one.
  const lag = I.scores.filter(x => x.clear && x.score <= -GROW_PCT);
  if (lag.length) {
    const x = lag[lag.length - 1];
    return {
      tone: 'yellow',
      text: `${ML[x.m]} strength is falling over ${x.wk || TREND_WEEKS} weeks. Check sleep and recovery before adding sets.`,
      act: { label: `See ${ML[x.m]}`, sec: 'rank', m: x.m }
    };
  }
  /* A lift falling while no muscle reads so (another of its muscle's lifts rising, say) is said by the lift, the
     steepest first, so the week's word is never beside "nothing stalled": the lifts stalled are said before this. */
  const down = verdictIn(M)
    .falling.flatMap(id => {
      const st = I.exStats[id];
      return st && st.pct != null ? [{ id, pct: st.pct, wk: st.spanW }] : [];
    })
    .sort((a, b) => a.pct - b.pct)[0];
  if (down)
    return {
      tone: 'yellow',
      text: `${exNameIn(M, down.id)} is falling over ${down.wk || TREND_WEEKS} weeks. Check sleep and recovery before adding sets.`,
      act: { label: 'See the Lift', sec: 'exercise', ex: down.id }
    };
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
  /* Under the minimum only by which days of a cycle fell in the weeks
     averaged: on plan, so the line says that rather than at target. */
  const onPlan = mst ? MK.filter(m => !inj.has(m) && mst[m].st === 'plan') : [];
  if (onPlan.length)
    return {
      tone: 'green',
      text: 'Every muscle on plan, nothing stalled.',
      why: `Under the minimum over these weeks, on plan: ${andList(
        onPlan.map(m => ML[m]),
        ON_PLAN_SHOWN
      )}. ${ON_PLAN_TIP}`,
      act: null
    };
  return { tone: 'green', text: 'Every muscle at target, nothing stalled.', act: null };
}

/* The single most useful thing to change this week, in priority order. Each
   branch states the number it is based on, so the advice can be checked. */
export function coachIn(M: Model): CoachLine {
  const I = IDXIn(M);
  const R = activeRoutineIn(M);
  const quiet = quietWeekIn(M);
  if (quiet) return quiet;
  const stalled = stalledIdsIn(M);
  /* A deload is not suggested within DELOAD_GAP_DAYS of a lighter week (not
     "6 lifts stalled, a deload week may help" three weeks after one). The
     week is read from what the lifts did, not the labels, and a week marked
     as a deload with nothing trained in it counts too, as a rest week does
     (recentLighterIn). */
  const rl = recentLighterIn(M, DELOAD_GAP_DAYS);
  const big = fatigueStallsIn(M, stalled);
  if (fatigueCallIn(M) && !rl)
    return {
      tone: 'red',
      text: `${big.length} main lifts stalled at once: ${andList(
        big.map(id => exNameIn(M, id)),
        FATIGUE_STALLS
      )}. A deload week may help.`,
      why: `Several main lifts flat together often points to fatigue. Check sleep, food, and stress. A deload week is ${shareWords(LIGHTER_SET_SHARE)} the sets at about ${pctOf(LIGHT_SHARE)}% of the weight. Isolation and core lifts are not counted.`,
      act: { label: 'Plan a Deload', deload: true }
    };
  const inj = injuredSetIn(M);
  const avg = actualAvg4In(M);
  const bands = M.s.settings.bands;
  /* MISSED_WEEKS_SAID or more of the last AVG_WEEKS weeks with no training: the averages are
     per week trained, so they can look fine while most weeks are missed.
     Turning up comes before any set count. */
  if (avg && avg._missed >= MISSED_WEEKS_SAID) {
    const w = avg._weeks,
      n = Math.min(AVG_WEEKS, w + avg._missed);
    return {
      tone: 'yellow',
      text: `You trained in ${w} of the last ${n} weeks. Getting the weeks in matters more than adding sets.`,
      why: 'Set counts are per week you trained: weeks with no training are left out of the averages rather than counted as zero, so a short break does not read as below target everywhere.',
      act: null
    };
  }
  // Each muscle's status as every screen reads it (muscleStatusIn), so a muscle on plan is not below target here either.
  const mst = avg ? muscleStatusIn(M, avg) : null;
  if (avg && mst) {
    const lagSet = new Set(I.scores.filter(x => x.label === 'lagging').map(x => x.m));
    /* Largest shortfall in sets first. Sorting by the fraction of target put
       a small muscle at 0 of 2 sets ahead of a major one at 5 of 10, which is
       backwards for a hypertrophy-first plan. The fraction still breaks ties. */
    /* The lift the coach names for a muscle: one the lifter actually does,
       one in the routine that has been logged first, then any logged
       lift for the muscle, then the routine's. Never one the lifter deleted
       or one that loads a flagged injury, a joint or a helper muscle
       as well as the muscle itself (not back squats with the knee
       flagged). A muscle whose every lift the lifter
       has loads an injury is not pushed at all. */
    const usable = (id: string): boolean =>
      M.s.exercises.some(e => e.id === id && !e.archived) && !exInjuryIn(M, EXIn(M, id));
    const liftFor = (m: string): { id: string | null; blocked: boolean } => {
      const done = (id: string): boolean => (I.byEx[id] || []).length > 0;
      const forM = (id: string): boolean => {
        const e = EXIn(M, id);
        return !!e && e.primary === m;
      };
      const inR: string[] = [];
      for (const d of R.days) for (const it of d.items) if (forM(it.exId) && !inR.includes(it.exId)) inR.push(it.exId);
      // The ids come from byEx's own keys, so each is there, as the ! say.
      const logged = Object.keys(I.byEx)
        .filter(id => forM(id) && M.s.exercises.some(e => e.id === id && !e.archived))
        .sort((x, y) => I.byEx[y]![I.byEx[y]!.length - 1].date.localeCompare(I.byEx[x]![I.byEx[x]!.length - 1].date));
      const id = inR.filter(usable).find(done) || logged.filter(usable)[0] || inR.filter(usable)[0] || null;
      const blocked = !id && [...inR, ...logged].some(x => !!exInjuryIn(M, EXIn(M, x)));
      return { id, blocked };
    };
    const under = MK.filter(m => !inj.has(m) && mst[m].st === 'under' && !liftFor(m).blocked)
      .map(m => ({
        m,
        got: avg[m] || 0,
        lo: bands[m][0],
        hi: bands[m][1],
        pri: M.s.settings.priorities.includes(m) ? 1 : 0,
        lag: lagSet.has(m) ? 1 : 0
      }))
      .sort((a, b) => b.pri - a.pri || b.lag - a.lag || b.lo - b.got - (a.lo - a.got) || a.got / a.lo - b.got / b.lo);
    /* Sessions made against planned come before any set count, as weeks
       trained do above: at 2 of 4 planned sessions a week, every set done
       hard, the lifter is not told to do every planned set, the reason "how
       the sets are done". Rounded to a whole session, over the
       weeks the average reads; not in Freestyle mode, which plans none. */
    const line = shortfallLineIn(M, R, avg, under, liftFor);
    if (line) return line;
  }
  /* A lift stuck at the top of its range has not run out of progress; the
     load has not gone up (lateral raises at 15 of 12-15 for weeks are not
     told to change the range). */
  if (stalled.length) {
    const id = stalled[0];
    const st = I.exStats[id];
    /* How long it has stalled, the span the stall test read (not "for
       3 weeks" of a lift flat for ten, nor of its whole stretch at the top of
       the range, which nothing checks). */
    const flat = stallWordsIn(M, id);
    // Its last session's load as it was entered, in its unit (saidLoadIn).
    const atTop = (ex: ExerciseLike, x: Exposure): string => saidLoadIn(M, ex, x.topW, unitAt(x.pts, x.topW));
    // A last session at the top of its range means st was there to read it from, as the ! says.
    if (atRangeTopIn(M, id))
      return {
        tone: 'yellow',
        text: `${exNameIn(M, id)} is at the top of its range at ${atTop(EXIn(M, id), st!.last)} and has stalled ${flat}: it is due a step up, not a new range. The session's target says how.`,
        why: 'Every set reached the top of the range. The next step is more load, or, when one step is large for the load, a few more reps first.',
        act: { label: 'See the Lift', sec: 'exercise', ex: id }
      };
    return {
      tone: 'yellow',
      text: `${exNameIn(M, id)} has stalled. Try another rep range or a close variation for a few weeks.`,
      why: STALL_WHY,
      act: { label: 'See the Lift', sec: 'exercise', ex: id }
    };
  }
  return lastWordIn(M, I, avg, mst, inj);
}

/** The weekly verdict's three words (V, 2026-11-15). */
type VerdictWord = 'Progressing' | 'Stalled' | 'Regressing';
/** Each word's colour: the dots and pills of the screens that show it. */
const VERDICT_TONE: Readonly<Record<VerdictWord, string>> = {
  Progressing: 'green',
  Stalled: 'yellow',
  Regressing: 'red'
};

/** The weekly verdict: its word, none in a quiet week or with no lift read, its colour, and the lifts in each group it is read from. */
interface Verdict {
  word: VerdictWord | null;
  tone: string;
  rising: string[];
  stalled: string[];
  falling: string[];
}

/* One word for what the lifts being trained are doing (ExStat.current), said
   before the coach's one change, so every reading feeds one line (V,
   2026-11-14). Each such lift is in one group: falling, clearly down over its
   trend's weeks, whether or not the stall test flags it too; stalled, by the
   stall test; or rising, as Lifts moving reads it (moversIn). Any other lift,
   skipped, on a break, taken out of the routine, too new for a trend or inside
   day-to-day noise, is in none, is never shown and never counts (V,
   2026-11-15). Progressing while the rising lifts outnumber the stalled and
   falling together, Regressing while the falling outnumber the rising, and
   Stalled otherwise: a majority, so one stalled lift among many rising is
   not the week's word. No word in a rest or deload week, which is not for
   progress, or with no lift in a group. */
export function verdictIn(M: Model): Verdict {
  const falling = Object.entries(IDXIn(M).exStats).flatMap(([id, x]) => (x && x.falling && x.current ? [id] : []));
  const stalled = stalledIdsIn(M).filter(id => !falling.includes(id));
  // A lift rising is never falling (trend.ts), so the groups do not overlap.
  const rising = moversIn(M).map(x => x.id);
  const up = rising.length,
    flat = stalled.length,
    down = falling.length;
  const word: VerdictWord | null =
    quietWeekIn(M) || up + flat + down === 0
      ? null
      : up > flat + down
        ? 'Progressing'
        : down > up
          ? 'Regressing'
          : 'Stalled';
  return { word, tone: word ? VERDICT_TONE[word] : 'blue', rising, stalled, falling };
}

/* A muscle's strength trend in words: unclear when none of its lifts
   has a trend outside day-to-day noise, never "+0%". */
export function musTrend(sc: Pick<Score, 'clear' | 'n' | 'score' | 'wk'>): string {
  if (!sc.clear)
    return `Strength trend unclear: ${sc.n ? `${sc.n} lift${sc.n === 1 ? '' : 's'} measured, changes within day-to-day noise` : 'not enough sessions'}`;
  return Math.abs(sc.score) < GROW_PCT
    ? `No clear strength change over ${sc.wk || TREND_WEEKS} weeks`
    : `Strength ${sc.score >= 0 ? 'rising' : 'falling'} over ${sc.wk || TREND_WEEKS} weeks`;
}

/* ---------- READINESS ----------
   The three check-in taps against how the session went: the share of lifts
   that set a PR (a new best estimate or a rep PR), per answer. First sessions
   of a lift, and work done lighter, are left out because they cannot show
   progress; a session short of its usual, a bad day or one cut short, is in,
   since how a session went after a poor night is what this reads. */
/** A check-in answer in a sentence: lower case, except OK. */
export const chkWord = (n: string): string => (n === 'OK' ? 'OK' : n.toLowerCase());

/** The check-in's three questions: the key it is kept under, its label, and its answers from worst to best. */
export const CHK_Q: readonly (readonly [string, string, readonly string[]])[] = [
  ['sleep', 'Sleep', ['Poor', 'OK', 'Good']],
  ['energy', 'Energy', ['Low', 'OK', 'High']],
  ['joints', 'Aches', ['Sore', 'A Little', 'None']]
];

/** Readiness and performance shows once this many sessions have check-in answers. */
export const READINESS_MIN = 6;

/* For each check-in answer, the sessions given it and the share of their
   lifts that set a PR, as Recent PRs counts one (not any record, a
   heavier set that was no PR among them). The sessions read
   are those with a check-in, and each id read from IDX's byEx comes from its
   own keys, as the ! say. */
export function readinessIn(M: Model) {
  const I = IDXIn(M);
  const bySid: Record<string, { n: number; p: number }> = {};
  const pr = new Set(I.prs.filter(p => p.big).map(p => p.sid + '|' + p.exId));
  for (const id in I.byEx)
    I.byEx[id]!.forEach((x, i) => {
      if (i === 0 || lighter(x)) return;
      const o = bySid[x.sid] || (bySid[x.sid] = { n: 0, p: 0 });
      o.n++;
      if (pr.has(x.sid + '|' + id)) o.p++;
    });
  const sess = M.s.sessions.filter(s => !s.demo && s.chk && bySid[s.id]);
  const rows = CHK_Q.map(([k, l, names]) => ({
    k,
    l,
    groups: Array.from({ length: CHECKIN_TOP }, (_, i) => CHECKIN_TOP - i).map(v => {
      const g = sess.filter(s => s.chk![k] === v);
      const n = g.reduce((a, s) => a + bySid[s.id].n, 0),
        p = g.reduce((a, s) => a + bySid[s.id].p, 0);
      return { v, name: names[v - 1], sessions: g.length, rate: n ? (p / n) * PERCENT : null };
    })
  }));
  return { n: sess.length, rows };
}
