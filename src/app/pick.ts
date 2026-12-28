/* Pick for me, Limited equipment, Swap's closest matches and Short on time,
   as functions of the model. Two
   questions, one set of rules. Before a session: which of the routine's days
   fits today. Inside one: which exercise to add next. Both read the same
   numbers the rest of the app shows, and every pick says why.
   - Need: hard sets each muscle got in the last 7 days against the bottom of
     its weekly band. A rolling week, so a Monday is not told everything is
     behind.
   - Recovery: days since the muscle last got a real dose (2+ hard sets)
     against what that dose usually needs: about 1 day after under 4 sets, 2
     after 4 to 7, 3 after 8 or more. Muscle damage and strength loss after
     hard, high-volume work mostly resolve within 48 to 72 hours.
   - Past SESSION_CAP sets for one muscle in one workout, extra sets add
     little (the line the Plan tab flags).
   - Injured muscles are avoided; priority muscles and those behind (trend.ts) count more;
     the cycle order and lifts already known and progressing get a nudge.
   None of this is a fixed rule of physiology: it is a transparent ranking,
   and its weights are conventions (docs/EVIDENCE.md, Pick for me). The
   routine's cycle and a day's planned sets, which the screens read too, are
   here as well, as the ranking reads them. */

import { behind, trendSaid } from './trend';
import { skipsIn } from './breaks';
import type { Model, ExerciseLike, ExStat } from './model';
import {
  EXIn,
  itemNameIn,
  activeRoutineIn,
  exInjuryIn,
  injuredSetIn,
  deloadTodayIn,
  profIn,
  sortedSessionsIn,
  everySet
} from './model';
import type { Day, DraftBlock, Exercise, Plan, Routine } from './types';
import type { DraftLike } from './session';
import { cardsOf } from './session';
import { lineOfBlock } from './lineasks';
import { IDXIn, PICK_DAYS } from './logindex';
import { daysOffIn } from './engine';
import { planForIn } from './plans';
import { paceIn } from './time';
import { priorityIn, STR_NEAR, STR_REST } from './profile';
import { measureIn, targetNowIn } from './targets';
import { HARD_EX, JK, JL, LONG_IDS, LONG_TRIAL, MK, ML, isCompound, loadMode, patternOf, profHeavy } from './library';
import { HELPER_CREDIT, leadOf, LIGHTER_SET_SHARE, SESSION_CAP, SHORT_MIN_SETS, setSecs, setupSecs } from './formulas';
import { dayParts, dayWorkout, itemsCreditIn, nextTrainIdx, partOf, planSets, sessDayIdx } from './routines';
import { sessCmp } from './records';
import { addDays, andList, dayOfWeek, daysBetween, r1, MINUTE_S, PERCENT, WEEK_DAYS } from './util';
import { agoTxt, min5 } from './format';
import type { ReadDay } from './setread';
import { isHardIn } from './setread';
import { setCredit } from './setkinds';

/** Recovery after a dose (Recovery tiers, docs/EVIDENCE.md): the hard sets a
    dose needs, the days each tier needs, what adds to them, and how far back
    the window reaches. A rule of thumb, used only to rank, never to block. */
const RECOVERY = {
  /** Hard sets on one day that count as a dose. */
  dose: 2,
  /** 8 or more hard sets need 3 days, 4 or more 2, fewer 1. */
  bigSets: 8,
  bigDays: 3,
  midSets: 4,
  midDays: 2,
  /** Two sets or more to failure, or a lift new to the lifter, add a day. */
  failSets: 2,
  /** Heavy hinges, Nordics and walking lunges add half a day. */
  slowDays: 0.5,
  /** The days looked back for a dose, and past which nothing older can need more (3.5 days at most). */
  window: 21,
  stopAfter: 4
} as const;

/** How a routine's day is ranked for today (Pick for me before a session):
    priority muscles' need, and that of those behind, counts this much more, fatigue and
    sets past the band weigh against it, the plan's next day gets a nudge, and
    the days since a day was done add a little, up to two weeks. */
const DAY_RANK = { focus: 1.5, fatigue: 1.5, over: 0.3, plan: 3, sinceCap: 14, sinceStep: 0.15, sayAfter: 8 } as const;

/** How an exercise is ranked to add to a session (Pick for me inside one). */
const EX_RANK = {
  /** A muscle's need below its band counts up to 6 sets, at 0.6 each. */
  needCap: 6,
  needStep: 0.6,
  /** At target already: 3 off past the top of the band, else 1 less 0.15 for each set of room left, up to 4. */
  pastTop: 3,
  atTarget: 1,
  roomCap: 4,
  roomStep: 0.15,
  /** Sets for the muscle already in this session: 6 off at the session line, 1.5 from 7, and 1 on while under 6 and short of target. */
  fullOff: 6,
  heavy: 7,
  heavyOff: 1.5,
  build: 6,
  buildOn: 1,
  /** Fatigue from earlier days, at 3 a full day short. */
  tired: 3,
  /** A second exercise for a muscle: 0.8 off for the same pattern or equipment, 0.3 on for a different one. */
  sameOff: 0.8,
  otherOn: 0.3,
  /** Helper muscles: their need counts up to 3 sets at 0.15 each, 0.6 at most, with 0.5 off for a tired or full one. */
  helpCap: 3,
  helpStep: 0.15,
  helpMax: 0.6,
  helpOff: 0.5,
  /** Lifts already logged, moving up or behind (trend.ts); less common ones and lifts outside the routine. */
  known: 0.8,
  moving: 0.4,
  behind: 0.8,
  rare: 0.4,
  outside: 0.3,
  inRoutine: 0.5,
  long: 0.4,
  /** Priority and focus muscles, and those behind: 1.2 on while short of target, 0.3 once at it. */
  focusShort: 1.2,
  focusMet: 0.3,
  /** Strength focus: lifts behind lose 0.8 above, so 1.6 nets 0.8; near-best ones gain 1.2. */
  strBehind: 1.6,
  strNear: 1.2,
  /** The picks shown, and the sets one takes when its plan has none. */
  picks: 3,
  sets: 3
} as const;

/** How a replacement is scored within its place in Swap's order (swapCandsIn): Swap's closest matches and Limited equipment. */
const SWAP_RANK = {
  /** Logged before: 1, and 0.1 a session up to 6. */
  logged: 1,
  loggedStep: 0.1,
  loggedCap: 6,
  bw: 0.5,
  side: 0.3,
  common: 0.3,
  equip: 0.4,
  behind: 0.5
} as const;

/** Short on time's order (Short on time, docs/EVIDENCE.md): priority muscles first, then those behind, then compound lifts, then the earlier exercise; and the steps taken by the end of each of its three passes, past which it stops (a guard against a loop). */
const TRIM = { priority: 4, behind: 2, compound: 1, order: 0.01, stops: [500, 1000, 1500] } as const;

/* ---------- the routine's cycle and a day's sets ---------- */

/* Where the lifter is in the cycle. Next up is the first training day after
   the last one logged, so a missed day moves with them instead of being
   skipped. A rest day right after the last session counts as scheduled only
   while the calendar says they are inside it. asOf reads the cycle as it
   stood on a past date (sessions up to that day), which is what a past
   workout entered late was due to be. */
/** A routine's cycle: the day last logged and its date, the next day due, the days done this time round, and a rest day due today. */
export function cycleStateIn(
  M: Model,
  R: Routine,
  asOf?: string | null
): {
  last: number;
  lastDate: string | null;
  next: number;
  done: Set<number>;
  restToday: boolean;
  restIdx: number;
  skipped: boolean;
  skips: Set<number>;
} {
  const n = R.days.length;
  const T = asOf || M.today();
  /* A workout skipped (breaks.ts) moves the cycle on as one done on its date does, at the moment it was skipped among
     the day's sessions, so the next one is ready the same day and a workout done or skipped after it moves the cycle on
     from there. */
  const mine: { s: { date: string; t?: number | null | undefined; id: string }; i: number; skip?: true }[] = [
    ...M.s.sessions
      .filter(x => x.routineId === R.id && (!asOf || x.date <= asOf))
      .map(x => ({ s: x, i: sessDayIdx(R, x) })),
    ...skipsIn(M.s.breaks, R.id, '', T).map(k => ({
      s: { date: k.on, t: k.t, id: k.day },
      i: R.days.findIndex(d => d.id === k.day),
      skip: true as const
    }))
  ]
    .filter(x => x.i >= 0)
    .sort((a, b) => sessCmp(a.s, b.s));
  const L = mine[mine.length - 1];
  if (!L)
    return {
      last: -1,
      lastDate: null,
      next: nextTrainIdx(R, -1),
      done: new Set(),
      restToday: false,
      restIdx: -1,
      skipped: false,
      skips: new Set()
    };
  const next = nextTrainIdx(R, L.i);
  const done = new Set<number>();
  // The days of this round let go with Skip It rather than done, said as skipped.
  const skips = new Set<number>();
  if (next > L.i) {
    done.add(L.i);
    if (L.skip) skips.add(L.i);
    let prev = L.i;
    for (let k = mine.length - 2; k >= 0; k--) {
      const m = mine[k];
      if (!m) break;
      if (m.i < prev) {
        done.add(m.i);
        if (m.skip) skips.add(m.i);
        prev = m.i;
      } else break;
    }
  }
  let run = 0;
  for (let k = 1; k < n; k++) {
    const d = R.days[(L.i + k) % n];
    if (d && d.rest) run++;
    else break;
  }
  const since = daysBetween(L.s.date, T);
  const restToday = since >= 1 && since <= run;
  return {
    last: L.i,
    lastDate: L.s.date,
    next,
    done,
    restToday,
    restIdx: restToday ? (L.i + since) % n : -1,
    skipped: !!L.skip,
    skips
  };
}

/** The hard sets a routine day plans per muscle, as the weekly plan counts them (routines.ts itemsCreditIn): a lift's main muscle in full, each helper at HELPER_CREDIT. */
export function sessionMuscleSetsIn(
  M: Model,
  day: { items: readonly { exId: string; sets: number | string; rir: number | string }[] }
): Record<string, number> {
  return itemsCreditIn(M, day.items);
}

/* ---------- need and recovery ---------- */

/** The hard sets a muscle got in the PICK_DAYS days to a date (today by default), with a session's own sets added. */
export function rolling7In(M: Model, m: string, extra?: Readonly<Record<string, number>> | null, at?: string): number {
  const dm = IDXIn(M).dayMus;
  const t = at || M.today();
  let v = 0;
  for (let k = 0; k < PICK_DAYS; k++) {
    const x = dm[addDays(t, -k)];
    if (x && x[m]) v += x[m] || 0;
  }
  return v + ((extra && extra[m]) || 0);
}

/** How recovered a muscle is: r from 0 to 1, the days needed, and the latest dose's days ago and sets. */
interface Recovery {
  r: number;
  days: number | null;
  sets: number;
  need: number;
}

/* Days a muscle needs after a dose: 1 under 4 hard sets, 2 for 4 to 7, 3 for
   8 or more; plus 1 if 2+ sets went to failure or a lift was new to the
   lifter, plus half a day after heavy hinges, Nordics or walking lunges,
   minus 1 (never under 1) if every set stopped at 3+ RIR. Performance after
   non-failure work is mostly back within 24 h, after failure work 24 to 48 h
   or more (Moran-Navarro 2017, Pareja-Blanco 2020). Every qualifying day in
   the window is checked, not just the latest: 2 easy sets yesterday must not
   hide 12 sets to failure the day before. r and need come from whichever
   dose leaves the muscle least recovered; days and sets describe the most
   recent one, which is what "last trained" reports. */
/** A muscle's recovery on a date (today by default). */
export function recoveryIn(M: Model, m: string, at?: string): Recovery {
  const I = IDXIn(M);
  const dm = I.dayMus;
  const t = at || M.today();
  let recent: Recovery | null = null,
    worst: Recovery | null = null;
  for (let k = 0; k <= RECOVERY.window; k++) {
    const d = addDays(t, -k);
    const day = dm[d];
    const v = (day && day[m]) || 0;
    if (v >= RECOVERY.dose) {
      const meta = I.dayMeta[d];
      const o = meta && meta[m];
      let need: number = v >= RECOVERY.bigSets ? RECOVERY.bigDays : v >= RECOVERY.midSets ? RECOVERY.midDays : 1;
      if (o && (o.fail >= RECOVERY.failSets || o.novel)) need += 1;
      if (o && o.slow) need += RECOVERY.slowDays;
      if (o && o.hard > 0 && o.easy === o.hard) need = Math.max(1, need - 1);
      const x = { r: Math.min(1, k / need), days: k, sets: v, need };
      if (!recent) recent = x;
      if (!worst || x.r < worst.r) worst = x;
      if (k > RECOVERY.stopAfter) break;
    }
  }
  if (!recent || !worst) return { r: 1, days: null, sets: 0, need: 0 };
  return { r: worst.r, days: recent.days, sets: recent.sets, need: worst.need };
}

/* "Last hard" is the day of the last hard set, one alone included: recovery
   reads only days of RECOVERY.dose or more, and said by those, a heavy single
   yesterday would read "last hard 11 days ago". */
/** The days since a muscle's last hard set in the recovery window, or null with none in it. */
function lastHardIn(M: Model, m: string, at: string = M.today()): number | null {
  const dm = IDXIn(M).dayMus;
  for (let k = 0; k <= RECOVERY.window; k++) {
    const day = dm[addDays(at, -k)];
    if (day && (day[m] || 0) > 0) return k;
  }
  return null;
}

/** When a muscle was last trained hard, in words. */
function lastHitTxtIn(M: Model, m: string): string {
  const k = lastHardIn(M, m);
  return k == null ? `not trained hard in ${RECOVERY.window / WEEK_DAYS} weeks` : `last hard ${agoTxt(k)}`;
}

/* ---------- Pick for me, before a session ---------- */

/** Hard sets per main muscle a routine day plans, direct only (the muscles a day's reasons name), as the weekly plan counts them. */
function dayDirectIn(M: Model, day: Day): Record<string, number> {
  return itemsCreditIn(M, day.items, true);
}

/** A routine day as Pick for me ranks it. */
interface DayRow {
  i: number;
  /** Which of the day's workouts: its second on a fixed-weekday routine, else its first. */
  part: 1 | 2;
  day: Day;
  score: number;
  fill: number;
  fat: number;
  injS: number;
  since: number | null;
  plan: boolean;
  ready: number;
  dir: Record<string, number>;
  joints: string[];
  /** The flagged muscles the day loads, helpers included, heaviest first. */
  injM: string[];
}

/** The active routine's training days ranked for today, with the plan's next day, the week's hard sets per muscle, and a deload week. */
export function rankDaysIn(M: Model): {
  R: Routine;
  rows: DayRow[];
  planIdx: number;
  r7: Record<string, number>;
  deload: boolean;
} {
  const R = activeRoutineIn(M);
  const t = M.today();
  const I = IDXIn(M);
  const inj = injuredSetIn(M);
  const pri = new Set<string>(priorityIn(M));
  const lag = new Set(I.scores.filter(behind).map(x => x.m));
  const deload = deloadTodayIn(M);
  const f = deload ? LIGHTER_SET_SHARE : 1;
  const weekly = R.schedule === 'weekly';
  // Today's place in a weekly routine, Monday first (Date counts from Sunday).
  const planIdx = weekly ? dayOfWeek(t) : cycleStateIn(M, R).next;
  // Each workout's last date, by day and workout (a day's second workout is ranked on its own).
  const lastDone: Record<string, string> = {};
  for (const x of M.s.sessions) {
    const k = x.dayId ? `${x.dayId}:${weekly ? partOf(x) : 1}` : '';
    const was = k ? lastDone[k] : undefined;
    if (x.routineId === R.id && k && (!was || x.date > was)) lastDone[k] = x.date;
  }
  const r7: Record<string, number> = {};
  for (const m of MK) r7[m] = rolling7In(M, m);
  const rows: DayRow[] = [];
  const workouts = R.days.flatMap((d0, i) =>
    (weekly ? dayParts(d0) : d0.rest ? [] : [1 as const]).map(part => ({
      i,
      part,
      day: weekly ? dayWorkout(d0, part) : d0
    }))
  );
  workouts.forEach(({ i, part, day }) => {
    if (day.rest || !day.items.length) return;
    const ms = sessionMuscleSetsIn(M, day);
    const dir = dayDirectIn(M, day);
    let fill = 0,
      fat = 0,
      over = 0,
      injS = 0,
      wR = 0,
      wT = 0;
    const injM: string[] = [];
    for (const [m, w0] of Object.entries(ms)) {
      const w = w0 * f;
      const rc = recoveryIn(M, m);
      if (inj.has(m)) {
        injS += w;
        if (w > 0) injM.push(m);
        continue;
      }
      const aim = measureIn(M, m);
      const def = aim ? Math.max(0, aim.lo - (r7[m] || 0)) : 0;
      fill += Math.min(w, def) * (pri.has(m) || lag.has(m) ? DAY_RANK.focus : 1);
      fat += w * (1 - rc.r);
      if (aim) over += Math.max(0, (r7[m] || 0) + w - aim.hi);
    }
    for (const [m, w] of Object.entries(dir)) {
      if (inj.has(m)) continue;
      wR += w * recoveryIn(M, m).r;
      wT += w;
    }
    /* A flagged joint counts like a flagged muscle: each set of an
       exercise that loads it weighs against the day. */
    const jointOf = (exId: string): string | null => exInjuryIn(M, EXIn(M, exId));
    const jHit = JK.some(j => inj.has(j))
      ? day.items.filter(it => {
          const j = jointOf(it.exId);
          return !!j && !!JL[j];
        })
      : [];
    for (const it of jHit) injS += planSets(it) * f;
    const last = lastDone[`${day.id}:${part}`];
    const since = last ? daysBetween(last, t) : null;
    const score =
      fill -
      DAY_RANK.fatigue * fat -
      injS -
      DAY_RANK.over * over +
      (i === planIdx ? DAY_RANK.plan : 0) +
      Math.min(since == null ? DAY_RANK.sinceCap : since, DAY_RANK.sinceCap) * DAY_RANK.sinceStep;
    const joints: string[] = [];
    for (const it of jHit) {
      const j = jointOf(it.exId);
      if (j && !joints.includes(j)) joints.push(j);
    }
    rows.push({
      i,
      part,
      day,
      score,
      fill,
      fat,
      injS,
      since,
      plan: i === planIdx,
      ready: wT ? wR / wT : 1,
      dir,
      injM: injM.sort((a, b) => (ms[b] || 0) - (ms[a] || 0)),
      joints
    });
  });
  rows.sort((a, b) => b.score - a.score || +b.plan - +a.plan || a.i - b.i || a.part - b.part);
  return { R, rows, planIdx, r7, deload };
}

/** Why a day ranks where it does: the plan, a flagged joint, its two main muscles' week and recovery, and when it was last done. */
export function dayReasonsIn(M: Model, x: DayRow, r7: Readonly<Record<string, number>>): string[] {
  const inj = injuredSetIn(M);
  const out: string[] = [];
  const main = Object.entries(x.dir)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 2)
    .map(([m]) => m);
  if (x.plan) out.push(activeRoutineIn(M).schedule === 'weekly' ? 'Planned for today.' : 'Next in your cycle.');
  if (x.joints && x.joints.length)
    out.push(`Loads your ${andList(x.joints.map(j => (JL[j] || j).toLowerCase()))}, which you flagged.`);
  /* A flagged muscle the day loads, as a helper or past its two largest, is
     said as a flagged joint is (with front delts flagged, Push says so, its
     presses loading them). */
  const injOther = x.injM.filter(m => !main.includes(m));
  if (injOther.length) out.push(`Loads ${andList(injOther.map(m => ML[m] || m))}, which you flagged as injured.`);
  for (const m of main) {
    if (inj.has(m)) {
      out.push(`Loads ${ML[m]}, which you flagged as injured.`);
      continue;
    }
    const rc = recoveryIn(M, m);
    const t = targetNowIn(M, m);
    const tired = rc.r < 1 ? ` Likely still recovering (about ${rc.need} day${rc.need === 1 ? '' : 's'}).` : '';
    out.push(
      `${ML[m]}: ${r1(r7[m] || 0)}${t ? ` of ${t.lo}-${t.hi}` : ''} hard sets in 7 days, ${lastHitTxtIn(M, m)}.${tired}`
    );
  }
  if (x.since != null && x.since >= DAY_RANK.sayAfter) out.push(`Last done ${x.since} days ago.`);
  else if (x.since == null) out.push('Not logged yet.');
  return out;
}

/* ---------- Pick for me, inside a session ---------- */

/** The hard sets each muscle has in a session so far (rows not yet ticked count as planned), helpers at HELPER_CREDIT. */
export function sessionMusclesIn(
  M: Model,
  d: Pick<DraftLike, 'ex' | 'date'> & Partial<Pick<DraftLike, 'id' | 'editingId'>>
): Record<string, number> {
  const out: Record<string, number> = {};
  // Its ticked rows read as once it is saved, as of its day; a session with no date is today's.
  const w: ReadDay = { id: d.id, date: d.date || M.today(), editingId: d.editingId, ex: d.ex };
  for (const b of d.ex) {
    const ex = EXIn(M, b.exId);
    const n = b.sets
      .filter(x => !x.warm && (x.done ? isHardIn(M, x, ex, w) : true))
      .reduce((a, x) => a + setCredit(x), 0);
    if (!n) continue;
    out[ex.primary] = (out[ex.primary] || 0) + n;
    for (const m of ex.secondary) out[m] = (out[m] || 0) + HELPER_CREDIT * n;
  }
  return out;
}

/** Strength focus: a heavy compound not done for STR_REST days that is behind (no gain in months, or down), or near its best. */
export function strengthPickIn(
  M: Model,
  e: ExerciseLike,
  st: ExStat | undefined,
  rec: Recovery,
  at?: string
): 'behind' | 'near' | null {
  if (profIn(M).goal !== 'strength' || !profHeavy(e) || !st || !st.last || rec.r < 1) return null;
  if (!(daysOffIn(M, e.id, { before: at }) >= STR_REST)) return null;
  const top = st.bestAll || 0,
    last = st.last.best;
  const near = top > 0 && last != null && last >= top * STR_NEAR;
  return behind(st.trend) ? 'behind' : near ? 'near' : null;
}

/** An exercise as Pick for me ranks it inside a session, with the plan it would be added with. */
interface ExPick {
  e: Exercise;
  s: number;
  m: string;
  def: number;
  inSess: number;
  st: ExStat | undefined;
  n: number;
  rec: Recovery;
  /** The days since the muscle's last hard set, as of the session's day (lastHardIn). */
  last: number | null;
  r7: number;
  sp: 'behind' | 'near' | null;
}

/* In a session: every exercise not already in it, scored for this moment.
   The best one per muscle is kept, then the top three muscles. Anchored on
   the session's own date, so logging a past day reads that week; the
   session itself is not fatigue to recover from, earlier days are. */
/** The exercises to add next to a session, best first, each with the plan and sets it would be added with (and `full`, the sets before a deload or lighter day halved them, for Finish's offer to the routine). */
export function rankExercisesIn(
  M: Model,
  d: Pick<DraftLike, 'ex' | 'date' | 'dayId' | 'deload' | 'light' | 'part' | 'equip'> &
    Partial<Pick<DraftLike, 'id' | 'editingId'>>
): (ExPick & { plan: Plan; full: number })[] {
  const I = IDXIn(M);
  const pri = new Set<string>(priorityIn(M));
  const lag = new Set(I.scores.filter(behind).map(x => x.m));
  const sess = sessionMusclesIn(M, d);
  const inS = new Set(d.ex.map(b => b.exId));
  const inR = new Set<string>();
  for (const dd of activeRoutineIn(M).days) for (const it of dd.items) inR.add(it.exId);
  const doneEx = d.ex.map(b => EXIn(M, b.exId));
  const at = d.date || M.today();
  const r7: Record<string, number> = {};
  for (const m of MK) r7[m] = rolling7In(M, m, sess, at);
  const rec: Record<string, Recovery> = {};
  for (const m of MK) rec[m] = recoveryIn(M, m, at);
  const best: Record<string, ExPick> = {};
  // A muscle with no target is weighed by its usual range, so a pick in Freestyle still goes to what the week lacks.
  const need = (m: string): number => Math.max(0, (measureIn(M, m)?.lo ?? 0) - (r7[m] || 0));
  for (const e of M.s.exercises) {
    // A Limited equipment session offers only what the gym has.
    // A variation that counts with another lift is that lift under another name (liftOfIn): the lift is offered, not it.
    if (e.archived || e.of || inS.has(e.id) || exInjuryIn(M, e) || (d.equip && !d.equip.includes(e.equip))) continue;
    const m = e.primary;
    const aim = measureIn(M, m);
    const r7m = r7[m] || 0;
    const recM = rec[m] || { r: 1, days: null, sets: 0, need: 0 };
    const def = need(m);
    const inSess = sess[m] || 0;
    let s = Math.min(def, EX_RANK.needCap) * EX_RANK.needStep;
    // At target already: optional, and better where the week has room left. Tracked-only muscles have no target, so no penalty either.
    if (def <= 0 && aim)
      s -=
        r7m >= aim.hi ? EX_RANK.pastTop : EX_RANK.atTarget - Math.min(aim.hi - r7m, EX_RANK.roomCap) * EX_RANK.roomStep;
    if (inSess >= SESSION_CAP) s -= EX_RANK.fullOff;
    else if (inSess >= EX_RANK.heavy) s -= EX_RANK.heavyOff;
    s -= (1 - recM.r) * EX_RANK.tired;
    if (inSess > 0 && inSess < EX_RANK.build && def > 0) s += EX_RANK.buildOn;
    // A second exercise for a muscle should come at it differently.
    const same = doneEx.filter(x => x.primary === m);
    const pe = patternOf(e);
    if (same.length)
      s += same.some(x => (pe && patternOf(x) === pe) || x.equip === e.equip) ? -EX_RANK.sameOff : EX_RANK.otherOn;
    // Helper muscles count a little, capped, so a lift is not picked just for touching many muscles; tired or full helpers still count against it.
    {
      let sb = 0;
      for (const m2 of e.secondary) {
        sb += Math.min(need(m2), EX_RANK.helpCap) * EX_RANK.helpStep;
        s -= (1 - (rec[m2] || recM).r) * EX_RANK.helpOff;
        if ((sess[m2] || 0) >= SESSION_CAP) s -= EX_RANK.helpOff;
      }
      s += Math.min(sb, EX_RANK.helpMax);
    }
    const st = I.exStats[e.id];
    const n = (I.byEx[e.id] || []).length;
    if (n) {
      s += EX_RANK.known;
      if (st?.trend.word === 'up') s += EX_RANK.moving;
      if (behind(st?.trend)) s -= EX_RANK.behind;
    } else {
      if (e.rare) s -= EX_RANK.rare;
      if (!inR.has(e.id)) s -= EX_RANK.outside;
    }
    if (inR.has(e.id)) s += EX_RANK.inRoutine;
    if (LONG_IDS.has(e.id)) s += EX_RANK.long;
    if (pri.has(m) || lag.has(m)) s += def > 0 ? EX_RANK.focusShort : EX_RANK.focusMet;
    const sp = strengthPickIn(M, e, st, recM, at);
    if (sp) s += sp === 'behind' ? EX_RANK.strBehind : EX_RANK.strNear;
    const b = best[m];
    if (!b || s > b.s || (s === b.s && e.name < b.e.name))
      best[m] = { e, s, m, def, inSess, st, n, rec: recM, last: lastHardIn(M, m, at), r7: r7m, sp };
  }
  return Object.values(best)
    .sort((a, b) => b.s - a.s)
    .slice(0, EX_RANK.picks)
    .map(x => {
      const plan = planForIn(M, x.e.id, null, d.dayId, false, d.date, d.part === 2 ? 2 : 1);
      const cap = Math.max(1, SESSION_CAP - x.inSess);
      let sets = Math.max(
        1,
        Math.min(cap, x.def > 0 ? Math.min(+plan.sets || EX_RANK.sets, Math.max(2, Math.ceil(x.def))) : 2)
      );
      // A deload or lighter session halves its sets; what Pick for me adds to it does too.
      const full = sets;
      if (d.deload || d.light) sets = Math.max(1, Math.ceil(sets * LIGHTER_SET_SHARE));
      return { ...x, plan: { ...plan, sets }, full };
    });
}

/** Why an exercise is picked: its muscle's week against target, its recovery, the session so far, its history, a long-length lift, a priority or focus muscle, and the strength focus. */
export function exReasonsIn(M: Model, x: ExPick): string[] {
  const out: string[] = [];
  const name = ML[x.m];
  const week = `${name}: ${r1(x.r7)}`,
    span = 'hard sets in the last 7 days, counting this session';
  const t = targetNowIn(M, x.m),
    aim = measureIn(M, x.m);
  if (t)
    out.push(
      `${week} of ${t.lo}-${t.hi} ${span}${x.def > 0 ? `, ${r1(x.def)} short of target` : ', at or above target'}.`
    );
  else if (aim) out.push(`${week} ${span}. ${aim.lo} to ${aim.hi} a week is usual.`);
  else out.push(`${week} ${span} (tracked only, no target).`);
  out.push(
    x.last == null
      ? `Not trained hard in the last ${RECOVERY.window / WEEK_DAYS} weeks.`
      : `Last trained hard ${agoTxt(x.last)}, ${x.rec.r < 1 ? 'may still be recovering' : 'recovered'}.`
  );
  if (x.inSess > 0)
    out.push(
      `${r1(x.inSess)} set${r1(x.inSess) === 1 ? '' : 's'} for it already in this session${x.inSess >= SESSION_CAP ? `, past the ${SESSION_CAP}-set line for one workout` : ''}.`
    );
  if (x.n) {
    const said = x.st ? trendSaid(x.st.trend) : '';
    out.push(`Logged ${x.n} time${x.n === 1 ? '' : 's'}.${said ? ` ${said}.` : ''}`);
  } else out.push('New to you: the first session sets its baseline.');
  if (LONG_IDS.has(x.e.id))
    out.push(
      LONG_TRIAL.has(x.e.id)
        ? 'Trains a two-joint muscle at a long length, which beat the shorter-length version in trials.'
        : 'Puts a two-joint muscle at a long length (a mechanical case, not trial-tested).'
    );
  if (priorityIn(M).some(p => p === x.m)) out.push('One of your priority muscles.');
  if (x.sp)
    out.push(
      x.sp === 'behind'
        ? `Strength focus: ${x.st?.trend.word === 'down' ? 'down lately' : 'no gain lately'}, and ${STR_REST} days or more since last done.`
        : `Strength focus: within ${Math.round((1 - STR_NEAR) * PERCENT)}% of your best, and ${STR_REST} days or more since last done.`
    );
  return out;
}

/* ---------- Swap's closest matches and Limited equipment ---------- */

/** Done before at the reps asked for, or within two of them: then a lift is not too hard for this lifter. */
function canDoIn(M: Model, e: Pick<Exercise, 'id'>, repMin: number | string | undefined): boolean {
  const xs = IDXIn(M).byEx[e.id] || [];
  return xs.some(x => everySet(x).some(p => p.r >= Math.max(1, (+(repMin || 0) || 1) - 2)));
}

/* Closest same-muscle replacements, used by Swap and Limited equipment.
   Same main muscle and same kind of set (timed or reps) are required. Then a
   lift held back comes last: one loading a flagged injury, and a much harder
   bodyweight lift the lifter does not already do. Then the same movement
   comes first, so a fly is replaced by a fly and never by a press that shares
   its helper muscles, however often the press is logged. Within those, the
   score: shared helper muscles, lifts already logged, and like-for-like
   setup. A cable and a machine set by a pin in its stack are one setup: both
   keep the load on through the whole range and step by the stack, and Swap is
   often reached for because the cables are taken, so Cable Fly's closest
   match is Pec Deck Fly rather than another fly on the same cables. */
/** How far back a replacement is held (swapCandsIn): 0 none, 1 a much harder bodyweight lift the lifter does not already do, 2 one loading a flagged injury, 3 both. */
function swapHeldIn(M: Model, o: ExerciseLike, e: Exercise, repMin: number | string | undefined): number {
  return (exInjuryIn(M, e) ? 2 : 0) + (HARD_EX.has(e.id) && !HARD_EX.has(o.id) && !canDoIn(M, e, repMin) ? 1 : 0);
}
/** A replacement's score within its place in Swap's order (above). */
function swapScoreIn(M: Model, o: ExerciseLike, e: Exercise): number {
  const I = IDXIn(M);
  let s = e.secondary.filter(x => o.secondary.includes(x)).length;
  const n = (I.byEx[e.id] || []).length;
  if (n) s += SWAP_RANK.logged + Math.min(n, SWAP_RANK.loggedCap) * SWAP_RANK.loggedStep;
  if (!!e.bw === !!o.bw) s += SWAP_RANK.bw;
  if (!!e.perSide === !!o.perSide) s += SWAP_RANK.side;
  if (!e.rare) s += SWAP_RANK.common;
  if (e.equip === o.equip || (loadMode(e) === 'stack' && loadMode(o) === 'stack')) s += SWAP_RANK.equip;
  const st = I.exStats[e.id];
  if (behind(st?.trend)) s -= SWAP_RANK.behind;
  return s;
}

/** The replacements for a lift, best first: same main muscle and kind of set, with this equipment only when given, and none of those excluded. */
export function swapCandsIn(
  M: Model,
  origId: string,
  equip?: ReadonlySet<string> | null,
  exclude?: ReadonlySet<string> | null,
  repMin?: number | string
): { e: Exercise; s: number }[] {
  const o = EXIn(M, origId);
  const po = patternOf(o);
  return M.s.exercises
    .filter(
      e =>
        !e.archived &&
        !e.of &&
        e.id !== origId &&
        e.primary === o.primary &&
        !!e.timed === !!o.timed &&
        (!equip || equip.has(e.equip)) &&
        !(exclude && exclude.has(e.id))
    )
    .map(e => ({
      e,
      held: swapHeldIn(M, o, e, repMin),
      other: po && po === patternOf(e) ? 0 : 1,
      s: swapScoreIn(M, o, e)
    }))
    .sort((a, b) => a.held - b.held || a.other - b.other || b.s - a.s || a.e.name.localeCompare(b.e.name))
    .map(({ e, s }) => ({ e, s }));
}

/** One item of a day under Limited equipment: kept (`to` its own lift), swapped (`from` the lift it replaces, `hard` when much harder), or left out (`to` null). */
interface EqSwap {
  it: Day['items'][number];
  to: string | null;
  from: string | null;
  hard?: boolean;
}

/* Limited equipment: the day's plan with each exercise whose equipment is
   off swapped for its closest match that is on, or left out when none is. */
/** A day's plan with only this equipment. */
export function eqPlanIn(M: Model, day: Day, equip: ReadonlySet<string>): EqSwap[] {
  const keep = new Set(day.items.filter(it => equip.has(EXIn(M, it.exId).equip)).map(it => it.exId));
  const used = new Set(keep);
  const out: EqSwap[] = [];
  for (const it of day.items) {
    const ex = EXIn(M, it.exId);
    if (equip.has(ex.equip)) {
      out.push({ it, to: it.exId, from: null });
      continue;
    }
    const c = swapCandsIn(M, it.exId, equip, used, it.repMin)[0];
    if (c) {
      used.add(c.e.id);
      out.push({
        it,
        to: c.e.id,
        from: it.exId,
        hard: HARD_EX.has(c.e.id) && !HARD_EX.has(it.exId) && !canDoIn(M, c.e, it.repMin)
      });
    } else out.push({ it, to: null, from: it.exId });
  }
  return out;
}

/** The exercises logged most recently, newest first, up to n, leaving out archived ones and any not in the log's library. */
export function recentExIdsIn(M: Model, n: number): string[] {
  const out: string[] = [];
  const seen = new Set<string>();
  const ss = sortedSessionsIn(M);
  for (let i = ss.length - 1; i >= 0 && out.length < n; i--) {
    const s = ss[i];
    if (!s) continue;
    for (const b of s.ex)
      if (!seen.has(b.exId)) {
        seen.add(b.exId);
        const e = EXIn(M, b.exId);
        if (!e.archived && M.s.exercises.some(x => x.id === b.exId)) out.push(b.exId);
        if (out.length >= n) break;
      }
  }
  return out;
}

/* ---------- Short on time ---------- */

/* Minutes of lifting left in a session, at the lifter's pace: each exercise's sets still to do with its seconds a set
   and its rest, and its setup while none of its rows is ticked (the long one for the first two compounds done or
   to do). No rest is counted after the very last set, nor between two exercises of one superset while the next of
   them still has a set to do (a partner done or left out rests like any lift). The session's minutes left and Short on time both read this, so the time a trim fits to is
   the time the session shows (two counts of one number would disagree by up to 3 minutes). setsOf gives each
   exercise's sets to count; by default the work rows not yet ticked. */
/** Minutes of lifting left in a session, with each exercise's sets to do given or read from its unticked work rows. */
export function sessLeftMinIn(M: Model, d: { ex: readonly DraftBlock[] }, setsOf?: (bi: number) => number): number {
  const n = (bi: number): number => {
    const b = d.ex[bi];
    return setsOf ? setsOf(bi) : b ? b.sets.filter(x => !x.done && !x.warm).length : 0;
  };
  const cards = cardsOf(d.ex);
  const left = (card: readonly DraftBlock[]): number => card.reduce((t, b) => t + n(d.ex.indexOf(b)), 0);
  let s = 0,
    cN = 0,
    lastRest = 0;
  cards.forEach((card, ci) => {
    const ex = EXIn(M, card[0].exId);
    const su = setupSecs(ex, cN);
    const k = left(card);
    const done = card.some(b => b.sets.some(x => x.done));
    // A compound done or still to do warms the lifter up for the next; one skipped does not.
    if (isCompound(ex) && (k > 0 || done)) cN++;
    if (!k) return;
    if (!done) s += su;
    const { ss } = card[0].plan,
      together = !!ss && cards.slice(ci + 1).find(left)?.[0].plan.ss === ss;
    for (const b of card) {
      const kb = n(d.ex.indexOf(b));
      if (!kb) continue;
      lastRest = together ? 0 : +b.plan.rest || 0;
      s += kb * (setSecs(ex, b.plan) + lastRest);
    }
  });
  return Math.round((Math.max(0, s - lastRest) * paceIn(M)) / MINUTE_S);
}

/** A row of a session: its block's place, and its own in it. */
type RowAt = readonly [bi: number, si: number];
/** One exercise of a session as Short on time weighs it: its place and its blocks (one a line of its plan), its blank work rows (the
    ones a trim may take, `cuts`, in the order they go), the rows of the lifter's (`done`, typed or ticked), of those
    the ones still to do (`typed`), whether it is under way, the blank rows it keeps, and its rank. */
interface TrimRow {
  bi: number;
  card: readonly DraftBlock[];
  ex: ExerciseLike;
  cuts: readonly RowAt[];
  undone: number;
  done: number;
  typed: readonly RowAt[];
  started: boolean;
  keep: number;
  score: number;
}

/* Trim to fit, then fill. A session fits when its minutes left, rounded as the sheet shows them (min5), are no more
   than the time given, so "Planned: ~60 min" fits 60. Lowest priority first: sets come off down to
   SHORT_MIN_SETS per exercise, then whole exercises not started yet drop out, then exercises in progress finish
   with what is done. An exercise whose muscle another kept exercise already trains goes before one that is the
   only work for its muscle, so every muscle keeps at least one movement for as long as possible (a fly does not
   cover a bench press: only a compound covers a compound). Priority muscles and those behind are kept longest, then
   main lifts, as the Short on time help promises, then the earlier exercise, since a routine usually puts its
   main lifts first. Dropping a whole exercise can free more time than was needed, so work cut then goes back
   while the session still fits, in the reverse of the cuts (V: "should not be irrational"): an exercise
   left out first, with SHORT_MIN_SETS sets, then single sets, the most important first. Done sets are never
   touched; a row typed but not ticked stays and its time counts, since trimming takes only blank rows (`blank`,
   each block's rows as the session screen's rowBlank reads them, handed in as data). Of a lift with several kinds of
   sets, the ones after its heaviest go first, then the ones on the way up to it, from the lightest: the heaviest is
   what the day is for. */
/** Short on time's trim of a session to so many minutes: each exercise's rows kept, the changes in words, the minutes after, and whether it is still over. */
export function trimPlanIn(
  M: Model,
  d: { ex: DraftBlock[] },
  mins: number,
  blank: readonly (readonly boolean[])[]
): { bl: TrimRow[]; changes: string[]; est: number; over: boolean } {
  const pri = new Set<string>(priorityIn(M));
  const lag = new Set(
    IDXIn(M)
      .scores.filter(behind)
      .map(x => x.m)
  );
  const isBlank = ([bi, si]: RowAt): boolean => !!blank[bi]?.[si];
  const bl: TrimRow[] = cardsOf(d.ex).map((card, ci) => {
    const ex = EXIn(M, card[0].exId);
    const lead = leadOf(card.map(lineOfBlock));
    const rowsOf = (b: DraftBlock): RowAt[] => b.sets.map((_, si) => [d.ex.indexOf(b), si]);
    // The rows in the order they would go: after the heaviest line from the last, before it from the first, then its own.
    const rows = [
      ...card
        .slice(lead + 1)
        .flatMap(rowsOf)
        .reverse(),
      ...card.slice(0, lead).flatMap(rowsOf),
      ...rowsOf(card[lead]).reverse()
    ];
    const work = rows.filter(([bi, si]) => !d.ex[bi].sets[si].warm),
      cuts = work.filter(isBlank),
      undone = cuts.length,
      done = work.length - undone,
      typed = work.filter(x => !isBlank(x) && !d.ex[x[0]].sets[x[1]].done);
    // Any row of the lifter's, a warm-up included, means the exercise is under way.
    const started = !rows.every(isBlank);
    const score =
      (pri.has(ex.primary) ? TRIM.priority : 0) +
      (lag.has(ex.primary) ? TRIM.behind : 0) +
      (isCompound(ex) ? TRIM.compound : 0) -
      ci * TRIM.order;
    return { bi: d.ex.indexOf(card[0]), card, ex, cuts, undone, done, typed, started, keep: undone, score };
  });
  const cost = (): number => {
    const left = d.ex.map(() => 0);
    for (const x of bl) for (const [bi] of [...x.typed, ...x.cuts.slice(x.undone - x.keep)]) left[bi]++;
    return sessLeftMinIn(M, d, bi => left[bi]);
  };
  const fits = (): boolean => min5(cost()) <= mins;
  const byLow = (arr: TrimRow[]): TrimRow[] => arr.slice().sort((a, b) => a.score - b.score);
  let guard = 0;
  while (!fits() && guard++ < TRIM.stops[0]) {
    const c = byLow(bl.filter(x => x.keep > 0 && x.done + x.keep > SHORT_MIN_SETS))[0];
    if (!c) break;
    c.keep--;
  }
  const kept = (x: TrimRow): boolean => x.keep > 0 || x.done > 0;
  const covered = (x: TrimRow): boolean =>
    bl.some(y => y !== x && kept(y) && y.ex.primary === x.ex.primary && (isCompound(y.ex) || !isCompound(x.ex)));
  while (!fits() && guard++ < TRIM.stops[1]) {
    const c = bl.filter(x => x.keep > 0 && !x.started);
    if (!c.length) break;
    const red = c.filter(covered);
    const low = byLow(red.length ? red : c)[0];
    if (low) low.keep = 0;
  }
  while (!fits() && guard++ < TRIM.stops[2]) {
    const c = byLow(bl.filter(x => x.keep > 0 && x.started))[0];
    if (!c) break;
    c.keep--;
  }
  /* Then back, in the reverse of the cuts while the session still fits: first an exercise left out, with
     SHORT_MIN_SETS sets, then a set at a time, the most important first each time. Each pass puts back one
     exercise or one set, so there are at most as many passes as blank rows. */
  const byHigh = (): TrimRow[] => byLow(bl).reverse();
  const tryBack = (x: TrimRow, to: number): boolean => {
    const was = x.keep;
    x.keep = to;
    if (fits()) return true;
    x.keep = was;
    return false;
  };
  if (fits()) {
    for (const x of byHigh())
      if (x.keep === 0 && !x.started && x.undone) tryBack(x, Math.min(SHORT_MIN_SETS, x.undone));
    for (let room = true, n = bl.reduce((a, x) => a + x.undone, 0); room && n > 0; n--)
      room = byHigh().some(x => (x.keep > 0 || x.started) && x.keep < x.undone && tryBack(x, x.keep + 1));
  }
  const changes: string[] = [];
  for (const x of bl) {
    if (x.keep === x.undone) continue;
    const name = itemNameIn(M, x.card[0]);
    if (x.keep === 0 && !x.started) changes.push(`Skip ${name}`);
    else
      changes.push(
        `${name}: ${x.done + x.undone} → ${x.done + x.keep} set${x.done + x.keep === 1 ? '' : 's'}${x.done ? ` (${x.done} done)` : ''}`
      );
  }
  return { bl, changes, est: cost(), over: !fits() };
}
