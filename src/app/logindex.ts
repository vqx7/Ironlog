/* The index of the log (IDXIn): each lift's workouts read once per change, with what every other module asks of them,
   the sessions by date, the Last line, and the machine a lift is on. The engine and the analytics both read it, and
   neither reads the other. Each function that reads the log, the date or a cache takes the model as its first
   parameter (model.ts). */

import type { LastSets, Session, SessionEx, SetLine, Unit } from './types';
import type {
  DateIndex,
  DayMeta,
  ExPoint,
  ExStat,
  Exposure,
  Idx,
  LighterWeek,
  MissedPoint,
  Model,
  Pr,
  Score,
  Worked,
  Drift,
  TrendWord
} from './model';
import { doneSaidIn } from './loads';
import { MK, SLOW_RECOVERY, onMachines } from './library';
import { addDays, daysBetween, lastThat, r1, removeWhere, EPS, EPS_SAME, MILLIONTHS, mean } from './util';
import {
  EXIn,
  breakOnIn,
  everySet,
  deloadDayIn,
  activeRoutineIn,
  exInjuryIn,
  exStoredIn,
  holdsIn,
  freeModeIn,
  FIRST_MACHINE,
  exOnIn,
  liftKeysIn,
  machineInUseIn,
  machineKeyIn,
  machineKeys,
  machinesOf,
  onMachine,
  sortedSessionsIn,
  unitAt,
  weekStartIn
} from './model';
import {
  BACK_DAYS,
  LIGHTER_LOAD,
  LIGHTER_READING,
  afterBreak,
  atLoad,
  leadOf,
  sourceOf,
  lighter,
  longBreak,
  LONG_BREAK_DAYS,
  repFloor,
  sameAsked,
  sameRR,
  workLoad,
  HELPER_CREDIT,
  RECENT_DAYS,
  LIGHTER_REF,
  USUAL_BEFORE,
  NEW_LEVEL,
  DRIFT_N,
  scoreOf,
  statedE1
} from './formulas';
import type { Asked } from './formulas';
import { onSameOne, sameExOnce } from './machines';
import { liftTrendIn, sincePR, wordOfLifts } from './trend';
import { basePlanIn, routinePlanIn } from './routines';
import { atCapOfIn, capOfIn } from './gym';
import { fmtDateFrom, missedTag } from './format';
import { spanDays } from './breaks';
import { LIMITS } from './records';
import { hardCreditIn, isHardIn, rirEffIn, rirEstIn, tonnageIn, scoredIn, readLoadIn } from './setread';
import { atUsualLoad, atUsualWork, builtOn, idxShort } from './usual';
import { judge } from './judge';
import { idxPRsIn } from './prs';
import { countsOf, isWork, setCredit, isDone } from './setkinds';

/** The lifts done in a week with no label, those of them read lighter, and those of these read since as a new level (idxAutoLighter). */
type WeekCount = { n: number; l: number; up: number };

/* The sessions on each date, in sessCmp order, and the count per week.
   Built once per change beside the index and read by every screen
   that groups sessions by day: the week bar, the calendar, the day picker,
   This month's title, Consistency's heatmap, so they cannot group a day
   differently (a two-a-day ordered by id in one and by start time in
   another). A cache of its own, cleared by invalidate() with IDX's, so IDX's
   object keeps its shape (tests/r36.js compares it). */
export function dateIndexIn(M: Model): DateIndex {
  if (M.c._dix) return M.c._dix;
  const byDate: Record<string, Session[]> = {},
    weekN: Record<string, number> = {};
  for (const x of sortedSessionsIn(M)) {
    (byDate[x.date] = byDate[x.date] || []).push(x);
    const w = weekStartIn(M, x.date);
    weekN[w] = (weekN[w] || 0) + 1;
  }
  return (M.c._dix = { byDate, weekN });
}

/** Pick for me reads what each muscle got in the last PICK_DAYS days. */
export const PICK_DAYS = 7;

/** Recovery's rule of thumb (used only for ranking, by Pick for me) takes a day off when every hard set of a muscle stopped at RECOVERY_EASY_RIR or more in reserve. */
const RECOVERY_EASY_RIR = 3;
/** How far the last set at a load falls under the first, as a share of it, before resting longer is said (a rule of thumb). */
const FADE_SHARE = 0.25;

/* IDX() is everything the screens read, built once per change, in steps,
   each below (tests/r36.js compares every number on random histories). */
export function IDXIn(M: Model): Idx {
  if (M.c._idx) return M.c._idx;
  const sessions = sortedSessionsIn(M);
  const V = idxSessionsIn(M, sessions);
  const byEx = V.byEx;
  // Each session's machine as the model reads it (liftKeysIn), found by the session: a lift has one entry a session.
  const keys = liftKeysIn(M);
  for (const id of Object.keys(byEx)) {
    const on = new Map((keys.get(id) || []).map(k => [k.sid, k.mk]));
    for (const x of byEx[id]) x.mk = on.get(x.sid) ?? FIRST_MACHINE;
    markBreaks(byEx[id]);
    // A lift's other lines are of the same day: on its machine, and back from the same break.
    for (const x of byEx[id])
      for (const o of x.others ?? [])
        Object.assign(o, { mk: x.mk, ...(x.br ? { br: true } : {}), ...(x.lbr ? { lbr: true } : {}) });
    markIdle(everyLine(byEx[id]));
    markBuilding(everyLine(byEx[id]));
  }
  // A workout with every set missed is on the machine it names, else on the one the lift was on by then.
  for (const id of Object.keys(V.missed)) {
    const at = [...(byEx[id] || []), ...V.missed[id]].map(x => ({ ...x, x }));
    machineKeys(
      at.sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0)),
      exStoredIn(M, id)
    );
    for (const k of at) if (!k.x.pts.length) k.x.mk = k.mk;
  }
  const anchor = sessions.length ? sessions[sessions.length - 1].date : M.today();
  const weeks = new Map<string, string>(),
    // Every lift done on a day is in the same week.
    weekOf = (d: string): string => {
      const w = weeks.get(d) ?? weekStartIn(M, d);
      weeks.set(d, w);
      return w;
    };
  idxAutoLighter(byEx, weekOf);
  // A day done lighter is lighter for every line of a lift.
  for (const xs of Object.values(byEx))
    for (const { others, auto, keep, tag, deload, light } of xs)
      for (const o of others ?? [])
        Object.assign(o, {
          deload,
          light,
          ...(auto ? { auto } : {}),
          ...(keep ? { keep } : {}),
          ...(tag ? { tag } : {})
        });
  // Each session's day, for the plan of a lift on it (idxShort's cap on its usual sets).
  const dayOf: Record<string, string | null | undefined> = {};
  for (const x of sessions) dayOf[x.id] = x.dayId;
  idxShort(Object.fromEntries(Object.entries(byEx).map(([id, xs]) => [id, everyLine(xs)])), (id, x) => {
    const p = routinePlanIn(M, id, null, dayOf[x.sid]);
    return p && !p.sp ? +p.sets : null;
  });
  const lightWk = idxLightWeeks(
    sessions,
    byEx,
    d => {
      const b = breakOnIn(M, d);
      return b && b.k === 'deload' ? spanDays(b) : 0;
    },
    weekOf
  );
  const prs: Pr[] = [];
  const exStats: Record<string, ExStat> = {};
  for (const id of Object.keys(byEx)) {
    /* Each machine's PRs judged against that machine's sessions alone (another machine or gym starts the lift
       over), the list keeping every machine's. */
    const xs = byEx[id],
      made: Pr[] = [];
    for (const part of machinesOf(xs)) idxPRsIn(M, id, part, made);
    prs.push(...made);
    exStats[id] = idxLiftIn(M, id, xs, made);
  }
  const scores = idxScoresIn(M, exStats);
  prs.sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : 0));
  M.c._idx = {
    byEx,
    missed: V.missed,
    exStats,
    scores,
    prs,
    sessVol: V.sessVol,
    weekSets: V.weekSets,
    weekConf: V.weekConf,
    weekDone: V.weekDone,
    weekHard: V.weekHard,
    dayMus: V.dayMus,
    dayMeta: V.dayMeta,
    anchor,
    lightWk,
    rirCov: { logged: V.rirLogged, total: V.rirTotal }
  };
  return M.c._idx;
}

/* The sessions of a lift its rules read up to a date: those on the machine it is on in that reading, by the one rule
   that also gives its settings (model.ts machineInUseIn), so a target is never read from one machine's sessions in
   another's unit or steps. A machine the session in progress adds has none: the lift starts over there. The target,
   the return after a break, the next sets, the rack's spacing, a load far off and the live PR read a lift through
   this. */
/** A lift's sessions up to a date (all of them with none) as its rules read them: on the machine in use. */
export function liftReadIn(M: Model, exId: string, T?: string): Exposure[] {
  const every = IDXIn(M).byEx[exId] || [];
  const all = T === undefined ? every : every.filter(x => x.date <= T);
  const key = machineKeyIn(M, exId, T);
  return key ? onMachine(all, key) : [];
}

/** A lift's workouts up to a date with every set missed, on the machine in use (Idx's missed). */
export function missedReadIn(M: Model, exId: string, T: string): Worked[] {
  const key = machineKeyIn(M, exId, T);
  const all = (IDXIn(M).missed[exId] || []).filter(x => x.date <= T);
  return key ? onMachine(all, key) : [];
}

/** The machine a lift of the session in progress is on (model.ts machineInUseIn, the one reading every rule takes); null with no session in progress. */
export function draftMachineIn(M: Model, exId: string): string | null {
  return M.s.draft ? machineInUseIn(M, exId) : null;
}

/* Saved, every session of a machine lift names the machine it is shown on (draftMachineIn), so a session's machine
   changes only by a pick: never by another session deleted, moved, restored or logged before it (one saved before the
   names were, a change keeps where it was: normalize.ts keepMachines). A machine added in the session is named by the
   session's own id, the key its mark (nw) gives it. */
/** The machine key to save on a lift of the session in progress, or null for a free weight (above). */
export function machineToSaveIn(M: Model, exId: string): string | null {
  /* A lift that is not a machine lift names its equipment once the lifter picks or adds some (item 171): from
     the workout that does, and every one after, since its sessions then name one. Until then its stretches are read as
     before (machineKeys): its sessions name none. A lift whose sessions name machines goes on naming them whatever it
     is filed as now (a lift the library refiled from the machines, or set to a free weight in the editor), so a
     session saved or edited stays on the machine it is read on. */
  const d = M.s.draft;
  if (
    !onMachines(EXIn(M, exId)) &&
    !M.s.sessions.some(s => s.ex.some(b => b.exId === exId && !!b.mc)) &&
    !(d && d.ex.some(b => b.exId === exId && (!!b.mc || !!b.nw)))
  )
    return null;
  // A machine named in the session is saved as named there, whatever it was joined with since (model.ts machineOf).
  return d ? (d.ex.find(b => b.exId === exId && b.mc)?.mc ?? machineKeyIn(M, exId)) : null;
}

/** One machine a lift was done on, for the Machine sheet: its key, the day it was last done on it, and that day's heaviest set (load and reps). */
interface LiftMachine {
  key: string;
  date: string;
  w: number;
  /** The unit `w` was entered in, as stored with its set. */
  u: Unit | null;
  r: number;
}

/* A load of a lift's history is read with the unit its set was entered in, as stored with it. A rule handed only the
   load (last time's, a suggestion's) finds that set: a load in kilograms lies on one unit's steps, so every set of a
   lift at one load was entered in one unit. A set stored with no unit (its number on neither unit's steps) is read in
   its lift's unit, as every screen reads it: null, which is not "no set at that load" (undefined). */
/** A load in kilograms as a key: to a millionth, so a load read back from its set is the same key. */
const loadKey = (w: number): number => Math.round(w * MILLIONTHS);
/** The unit the lift's newest set at load `w` (kg) was entered in, as stored with it: null when it stores none, undefined when no set is at that load. */
export function loadUnitIn(M: Model, exId: string, w: number): Unit | null | undefined {
  if (!M.c._units) M.c._units = new Map();
  let m = M.c._units.get(exId);
  if (!m) {
    m = new Map();
    // Oldest first, so the newest set at a load is the one kept.
    for (const x of IDXIn(M).byEx[exId] || []) for (const p of everySet(x)) m.set(loadKey(p.w), p.u);
    M.c._units.set(exId, m);
  }
  const k = loadKey(w);
  return m.has(k) ? m.get(k) : undefined;
}

/** The machines a lift was done on, the one used most lately first, each known by the heaviest set of its last session. */
export function liftMachinesIn(M: Model, exId: string): LiftMachine[] {
  return machinesOf(IDXIn(M).byEx[exId] || [])
    .map(g => {
      const x = g[g.length - 1];
      const at = x.pts.filter(p => Math.abs(p.w - x.topW) < EPS_SAME);
      const u = unitAt(x.pts, x.topW);
      return {
        key: g[0].mk,
        date: x.date,
        w: x.topW,
        u,
        r: at.length ? Math.max(...at.map(p => p.r)) : x.topReps
      };
    })
    .sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : 0));
}

/* A break is time off the lift (CLAUDE.md, Numbers): on a machine lift, the time before a session (or before today)
   since the lift was last done, on its machine or another (390 C). A lift trained weekly on another machine was never
   off, so going back to the first one is no return from a break, and one that came back from a break on another
   machine has come back. Only other machines count: the same machine's sessions in another rep range do not, as
   before, so a range idle while the other went on is back after its break. With one machine, the same as reading the
   two sessions alone. The return after a break, its long form, the first sessions' larger steps, the next sets and the
   readings that walk a machine's sessions (markBreaks) read breaks so. */
/** How long a lift was off before `to` (days): since `from`, its session there, or since its last session on a machine other than `key` after it. */
export function liftOffIn(M: Model, exId: string, key: string, from: string, to: string): number {
  let at = from;
  for (const x of IDXIn(M).byEx[exId] || []) if (x.mk !== key && x.date > at && x.date <= to) at = x.date;
  return daysBetween(at, to);
}

/** Whether a lift's session `a` on one machine is followed by a break by `to` (afterBreak), read on every machine (above). */
export function brokeAfterIn(M: Model, exId: string, a: Exposure, to: string): boolean {
  return afterBreak(a, to) && liftOffIn(M, exId, a.mk, a.date, to) > BACK_DAYS;
}

/** A lift's sessions on one machine as its targets read them on `T`: since its last long break (sinceLongBreak), read on every machine (above). */
export function sinceLongBreakOnIn(M: Model, exId: string, xs: readonly Exposure[], T: string): Exposure[] {
  const off = (a: Exposure, to: string): boolean =>
    longBreak(a, to) && liftOffIn(M, exId, a.mk, a.date, to) > LONG_BREAK_DAYS;
  if (xs.length && off(xs[xs.length - 1], T)) return [];
  for (let i = xs.length - 1; i > 0; i--) if (off(xs[i - 1], xs[i].date)) return xs.slice(i);
  return xs.slice();
}

/** Where idxSessionsIn adds up a session's hard sets: its week's (ws, wc, wa and weekHard), its day's (dm, dx), and the start of the recent weeks RIR is counted over. */
type Tally = {
  ws: Record<string, number>;
  wc: Record<string, number>;
  wa: Record<string, number>;
  dm: Record<string, number>;
  dx: Record<string, DayMeta>;
  weekHard: Record<string, number>;
  wk: string;
  recentFrom: string;
};

/** One block's hard sets added to its week, day and muscles (idxSessionsIn), and how many of its recent working sets have an RIR logged. */
function tallyIn(
  M: Model,
  ss: Session,
  b: Session['ex'][number],
  ex: ReturnType<typeof EXIn>,
  novel: boolean,
  T: Tally
): { logged: number; total: number; hard: number } {
  const { ws, wc, wa, dm, dx, weekHard, wk, recentFrom } = T;
  const mus: [string, number][] = [[ex.primary, 1], ...ex.secondary.map((m): [string, number] => [m, HELPER_CREDIT])];
  let n = 0,
    total = 0,
    sum = 0;
  for (const s of b.sets) {
    if (!isDone(s)) continue;
    // A saved set's RIR is a number or null, never '' (normalize), so the
    // test for '' never passes here; it is the test written for rows of a
    // session too, read through String so it holds for any value.
    const logged = M.s.settings.rirMode === 'off' || !(s.rir == null || String(s.rir) === '');
    if (ss.date >= recentFrom) {
      total++;
      if (logged) n++;
    }
    for (const [m, f] of mus) wa[m] = (wa[m] || 0) + f * setCredit(s);
    const hard = isHardIn(M, s, ex, ss.date);
    const cr = hard ? setCredit(s) : hardCreditIn(M, s, ex, ss.date);
    if (!cr) continue;
    const q = rirEffIn(M, s, ex, ss.date);
    weekHard[wk] = (weekHard[wk] || 0) + cr;
    sum += cr;
    for (const [m, f] of mus) {
      ws[m] = (ws[m] || 0) + f * cr;
      if (logged) wc[m] = (wc[m] || 0) + f * cr;
      // A half set from past HARD_RIR counts toward the week only; recovery and Pick for me read hard sets.
      if (!hard) continue;
      dm[m] = (dm[m] || 0) + f * cr;
      const o = dx[m] || (dx[m] = { fail: 0, easy: 0, hard: 0, slow: false, novel: false });
      o.hard++;
      if (q === 0) o.fail++;
      if (q != null && q >= RECOVERY_EASY_RIR) o.easy++;
      if (SLOW_RECOVERY.has(ex.id)) o.slow = true;
      if (novel) o.novel = true;
    }
  }

  return { logged: n, total, hard: sum };
}

/* What a lift was asked in a workout and the judge's answer, for its reading. A lift done twice in it was asked on each of
   its cards, and either one reaching its target reached it. */
/** The goal saved with lift `b` among a session's exercises, whether it was reached and whether the app raised its sets; nothing when none was saved. */
function judged(all: readonly SessionEx[], b: SessionEx): Pick<Exposure, 'goal' | 'reached' | 'raised'> {
  const goal = b.goal;
  if (!goal) return {};
  const said = all
    .filter(x => x.exId === b.exId && !!x.light === !!b.light && x.ln?.i === b.ln?.i && x.goal)
    .map(x => judge(x.goal ?? goal, x.sets, x.rr ? x.rr[1] : 0));
  return {
    goal,
    ...(said.some(v => v.reached) ? { reached: true as const } : {}),
    ...(said.some(v => v.raised) ? { raised: true as const } : {})
  };
}

/* A lift's sets in one session as its rules read them: of one line of its plan, or of a lift with no lines, all of them. */
/** The reading of one lift's sets `b` in a session, or null with no working set done; and, where some were missed, what is left to say of a lift with none done. `share`, that they were asked at a share of another load. */
function exposureIn(
  M: Model,
  ss: Session,
  b: SessionEx,
  ex: ReturnType<typeof exStoredIn>,
  share = b.ln?.at != null
): { x: Exposure | null; none: Worked | null } {
  const work = b.sets.filter(isWork);
  /* Drop sets are real work (they count toward hard sets and tonnage) but
     they are done fatigued at a reduced load, so they never feed e1RM,
     PRs, or next session's target. If a block is nothing but drop sets,
     use them rather than have no exposure at all. */
  const main = work.filter(s => countsOf(s)?.best);
  const ptsSrc = main.length ? main : work;
  /* On a bodyweight lift every reading is at the latest weigh-in (V: the right bodyweight pulled through everywhere): estimates, trends,
     charts, the lighter-week check and the load engine (readLoadIn; a record is judged at its own day's, prs.ts). Read at each day's weigh-in, 8 kg lost
     on the scale read as unchanged push-ups being 10% weaker, with
     "look at recovery". Weight lifted (tonnage) keeps each day's weigh-in:
     that is the work actually done. */
  const point = (s: (typeof b.sets)[number]): ExPoint => ({
    load: readLoadIn(M, ex, s),
    r: +s.r,
    w: +s.w || 0,
    rir: rirEffIn(M, s, ex, ss.date),
    rq: rirEstIn(M, s, ex, ss.date),
    u: s.u ?? null
  });
  const pts = ptsSrc.map(point);
  const scored = scoredIn(M, ex);
  // What it was asked (formulas.ts sameAsked), and its machine, given by machineKeys once the lift's sessions are all in.
  const asked = {
    ...{ date: ss.date, sid: ss.id, mk: FIRST_MACHINE, day: ss.dayId, rr: b.rr || null },
    ...(b.ps ? { ps: b.ps } : {}),
    ...(b.ln?.out ? { out: true as const } : {}),
    ...(share ? { share: true as const } : {}),
    ...(b.ln ? { ln: b.ln } : {}),
    ...(b.nw ? { nw: true as const } : {}),
    ...(b.mc ? { named: b.mc } : {})
  };
  /* Missed sets (V): kept for the Last line, each with the number
     of the session's sets read before it, so the line lists every set in
     the order done; the next target reads them as sets short of the range
     (triedAt) and a session's sets count them (setsAt).
     No volume, PR, estimate or trend reads them, and the field is absent
     when there are none. */
  const miss: MissedPoint[] = [];
  let seen = 0;
  for (const s of b.sets)
    if (ptsSrc.includes(s)) seen++;
    else if (countsOf(s)?.target) miss.push({ ...point(s), at: seen });
  if (!pts.length) return { x: null, none: miss.length ? { ...asked, pts, miss, ...judged(ss.ex, b) } : null };
  // Mean logged RIR on the sets at this session's top load, or null if none was logged.
  // The working load: a heavy top single is not where reps are built.
  const topW = workLoad(pts);
  const tr = pts.filter(p => Math.abs(p.w - topW) < EPS_SAME && p.rir != null);
  const atTop = atLoad(pts, topW);
  const x: Exposure = {
    ...asked,
    pts,
    best: bestOf(pts, scored),
    /* Timed holds count no weight lifted (their reps are seconds). Lifts with
       no 1RM estimate but real reps (leg raises, Nordics, sissy squats) count
       at their bodyweight share, as push-ups do (left out without a word, a
       calisthenics day would read 3,500 lb light). */
    vol: ex && ex.timed ? 0 : work.reduce((a, s) => a + tonnageIn(M, ex, s, ss.date), 0),
    n: work.length,
    topW,
    // tr keeps only sets with a RIR, as the ! says.
    topRir: tr.length ? tr.reduce((a, p) => a + p.rir!, 0) / tr.length : null,
    topReps: atTop.reduce((a, p) => a + p.r, 0),
    // Reps lost from the first to the last set at the top load, in set order.
    drop: atTop.length >= 2 ? atTop[0].r - atTop[atTop.length - 1].r : null,
    // A session on a deload day is one, marked before or after it was saved.
    deload: !!ss.deload || deloadDayIn(M, ss.date),
    light: !!ss.light || !!b.light,
    held: !!b.inj,
    // Read from its drop sets alone: neither the PR list nor the bests board reads it, as no drop set feeds a PR.
    ...(main.length ? {} : { dropOnly: true as const }),
    topN: atTop.length,
    read: scored ? mean(atTop.map(p => scoreOf(p.load, p.r))) : null,
    topL: Math.max(0, ...pts.map(p => p.load)),
    ...(miss.length ? { miss } : {}),
    ...judged(ss.ex, b)
  };
  return { x, none: null };
}
/** The best estimate among a session's sets, by weight and reps alone, of those a 1RM is stated from. */
const bestOf = (pts: readonly ExPoint[], scored: boolean): number | null =>
  scored
    ? pts.reduce<number | null>((a, p) => {
        const v = statedE1(p.load, p.r);
        return v != null && (a == null || v > a) ? v : a;
      }, null)
    : null;

/* A lift done in more than one line of sets is read by its heaviest (formulas.ts leadOf): its trend, its usual and its
   lighter days are that line's, since the lines after it are tired by it and those at a share only copy it. Every set of
   it still counts for its records, its volume and the week. Each other line on its own reps is a reading of its own, for
   its own next target; two that ask the same are one. On percentages the all-out sets alone are read: read from every
   set, more than a third of made-up lifters who gained nothing were told they had, because the plan itself goes up. */
/** What one lift did in a session, `b` being every set of it: its reading, with its other lines', and the lines with every set missed. */
function liftOfIn(
  M: Model,
  ss: Session,
  b: SessionEx,
  ex: ReturnType<typeof exStoredIn>
): { x: Exposure | null; none: Worked[] } {
  const parts = ss.ex.filter(y => y.exId === b.exId && !y.light === !b.light);
  if (parts.length < 2 || !parts.some(y => y.ln)) {
    const one = exposureIn(M, ss, b, ex);
    return { x: one.x, none: one.none ? [one.none] : [] };
  }
  /* A line whose load follows another's says nothing of a number of its own, the first time too, when there was no load
     to take a share of yet; but in the workout that finds the training max, where each load was the lifter's to pick. */
  const lines = parts.map(lineOf),
    shares = new Set<SessionEx>(),
    asks: SessionEx[] = [];
  parts.forEach((y, i) => {
    const share = y.ln?.at != null || (!y.ln?.find && sourceOf(lines, i) !== 'own'),
      same = share ? undefined : asks.find(z => !shares.has(z) && sameAsked(askOf(ss, y), askOf(ss, z)));
    if (same) {
      same.sets = [...same.sets, ...y.sets];
      if (same.ps && y.ps) same.ps += y.ps;
      return;
    }
    const ask = onSameOne(y, b);
    asks.push(ask);
    if (share) shares.add(ask);
  });
  const done = asks.filter(y => y.sets.some(isWork)),
    lead = done[leadOf(done.map(lineOf))],
    outs = done.filter(y => y.ln?.pc != null && y.ln.out),
    read = lead?.ln?.pc != null && outs.length ? outs[outs.length - 1] : lead;
  const reads = asks.map(y => ({ y, ...exposureIn(M, ss, y, ex, shares.has(y)) })),
    all = exposureIn(M, ss, b, ex).x;
  // On percentages the all-out set, the last its plan has, is read alone.
  const out = read && outs.includes(read) ? read.sets.filter(isWork)[(read.ps ?? read.sets.length) - 1] : undefined,
    whole = reads.find(q => q.y === read)?.x,
    main = read && out ? exposureIn(M, ss, { ...read, ps: 1, sets: [out] }, ex, shares.has(read)).x : whole;
  return {
    x:
      main && all
        ? {
            ...main,
            ...{ all: all.pts, best: all.best, vol: all.vol, n: all.n },
            others: reads.flatMap(q => (q.x && (q.x !== whole || out) ? [q.x] : []))
          }
        : null,
    none: reads.flatMap(q => (q.none && !q.none.share ? [q.none] : []))
  };
}
/** What a saved exercise was asked, for whose weight it goes by. */
const askOf = (ss: Session, y: SessionEx): Asked => ({ rr: y.rr, out: y.ln?.out, day: ss.dayId, ps: undefined });
/** A saved exercise as a line of its lift's plan. */
const lineOf = (y: SessionEx): SetLine => ({
  ...y.ln,
  n: y.ps ?? y.sets.length,
  lo: y.rr?.[0] ?? 1,
  hi: y.rr?.[1] ?? 1
});
/** A lift's readings, each session's main one and its other lines on their own numbers, in date order. */
const everyLine = (xs: readonly Exposure[]): Exposure[] =>
  xs.flatMap(x => [x, ...(x.others ?? []).filter(o => !o.share)]);

/* Step 1: every session in date order. Hard sets per week, per day and per
   muscle, and each lift's exposure (its working sets read as loads, the
   working load, the best estimate, the trend readings, weight lifted). */
function idxSessionsIn(M: Model, sessions: readonly Session[]) {
  // weekSets counts every hard set (and, with rirHalf on, half of each set
  // past HARD_RIR: hardCredit). weekConf counts only those whose RIR was
  // actually logged. A set with a blank RIR still counts as hard, because
  // most working sets are, but guessing a value would be inventing data -- so
  // the two are tracked apart and the dashboard shows how much of your volume
  // is assumption rather than measurement.
  // weekDone: every working set, however easy it was rated: what was done, beside what counts.
  // dayMus: hard sets per muscle per date, counted like weekSets. Pick for me
  // reads recovery and the last 7 days from it.
  // dayMeta: per date and muscle, what changes recovery time: sets taken to
  // failure, sets all left at RECOVERY_EASY_RIR+ RIR, slow-recovery lifts, a first exposure.
  const byEx: Record<string, Exposure[]> = {},
    missed: Record<string, Worked[]> = {},
    sessVol: Idx['sessVol'] = [],
    weekSets: Record<string, Record<string, number>> = {},
    weekConf: Record<string, Record<string, number>> = {},
    weekDone: Record<string, Record<string, number>> = {},
    dayMus: Record<string, Record<string, number>> = {},
    dayMeta: Record<string, Record<string, DayMeta>> = {},
    weekHard: Record<string, number> = {};
  const recentFrom = addDays(M.today(), -RECENT_DAYS);
  const seenEx = new Set<string>();
  let rirLogged = 0,
    rirTotal = 0;
  for (const ss of sessions) {
    let vol = 0,
      hard = 0;
    const wk = weekStartIn(M, ss.date);
    const ws = weekSets[wk] || (weekSets[wk] = {});
    const wc = weekConf[wk] || (weekConf[wk] = {});
    const wa = weekDone[wk] || (weekDone[wk] = {});
    const dm = dayMus[ss.date] || (dayMus[ss.date] = {});
    const dx = dayMeta[ss.date] || (dayMeta[ss.date] = {});
    for (const b of sameExOnce(ss.ex)) {
      // The record as stored: each past session is read as logged, not as the machine in use now has its settings.
      const ex = exStoredIn(M, b.exId);
      const novel = !seenEx.has(b.exId);
      const rc = tallyIn(M, ss, b, ex, novel, { ws, wc, wa, dm, dx, weekHard, wk, recentFrom });
      rirLogged += rc.logged;
      rirTotal += rc.total;
      hard += rc.hard;
      seenEx.add(b.exId);
      const { x, none } = liftOfIn(M, ss, b, ex);
      vol += x ? x.vol : 0;
      if (x) (byEx[b.exId] || (byEx[b.exId] = [])).push(x);
      // One line of a lift with every set missed among others done, as a lift with every set missed.
      const eased = ss.deload || deloadDayIn(M, ss.date) || ss.light || b.light || b.inj;
      if (!eased) for (const m of none) (missed[b.exId] || (missed[b.exId] = [])).push(m);
    }
    sessVol.push({ date: ss.date, vol, hard, id: ss.id, day: ss.dayName });
  }
  return { byEx, missed, sessVol, weekSets, weekConf, weekDone, dayMus, dayMeta, weekHard, rirLogged, rirTotal };
}

/* Each of a lift's sessions back from a break, read as liftOffIn reads it: more than BACK_DAYS (or LONG_BREAK_DAYS)
   since the lift's session before, on any machine. The readings that walk a machine's sessions (the usual, the lighter
   reading, the trend, the best since you came back) start again there, as the target does. With one machine, exactly
   afterBreak and longBreak between neighbours. */
/** Marks each of a lift's sessions (in date order) back from a break (br) or a long one (lbr) on its machine (above). */
function markBreaks(xs: readonly Exposure[]): void {
  const seen = new Set<string>();
  xs.forEach((x, i) => {
    // The first session on a machine starts it; any other comes back from the time since the lift's session before.
    if (seen.has(x.mk)) {
      const off = daysBetween(xs[i - 1].date, x.date);
      if (off > BACK_DAYS) x.br = true;
      if (off > LONG_BREAK_DAYS) x.lbr = true;
    }
    seen.add(x.mk);
  });
}

/* A lift trained every week in 8s and back at its 5s after six weeks is eased back into them like one off for six weeks
   (brokeAfterIn reads the 5s alone), so its usual at 5s starts again there too: read against the 5s from before, the
   lighter workout it was asked for would be a day done lighter, and it would be back after a break again at the next. */
/** Marks each of a lift's sessions (in date order) back at what it was asked after a break of its own from it (above). */
function markIdle(xs: readonly Exposure[]): void {
  xs.forEach((x, i) => {
    let j = i - 1;
    while (j >= 0 && xs[j].mk === x.mk && !sameAsked(xs[j], x)) j--;
    // Another machine's session fills the time, as it does for a break (liftOffIn).
    if (afterBreak(xs[j], x.date)) x.idle = true;
  });
}

/* A lift taken down to build back up (V, 2026-12-25): its workouts from the one asked about 10% lighter until it is back
   at the load it came down from. Lighter on purpose, they are no fall. A break starts it over. */
/** Marks each of a lift's sessions on one machine (in date order) on the way back to the load it came down from (building). */
function markBuilding(xs: readonly Exposure[]): void {
  for (const one of machinesOf(xs)) {
    let to: { w: number; x: Exposure } | null = null;
    for (const x of one) {
      if (x.br) to = null;
      if (x.goal?.to != null) to = { w: x.goal.to, x };
      // A lift's other days, in ranges of their own, go on as they were.
      if (!to || !sameAsked(x, to.x)) continue;
      if (x.topW >= to.w - EPS_SAME) to = null;
      else x.building = true;
    }
  }
}

/* Step 2: sessions lighter than their lift's usual that nobody tagged. Marks
   each such exposure (auto, or keep for a new level) and returns the count per
   week. */
/* A lift done at the load the app itself asked for, on a day with something to beat, is never one done lighter: the app
   brings a load down when it was too heavy, and read as lighter, the workout done as asked would set no target, so the
   same load would be asked again and again (V, 2026-12-25). Nor is one with a set tried there and the rest lighter: missed,
   it is the day which says the load is too heavy; done, the sets after it are the lifter's choice (nextload.ts triesOf). */
/** Whether a lift's session tried a set at the load it was asked for, or heavier (above). */
const atAsked = (x: Exposure): boolean => {
  const w = x.goal?.w;
  return w != null && [...x.pts, ...(x.miss ?? [])].some(p => p.w >= w - EPS_SAME);
};

function idxAutoLighter(byEx: Record<string, Exposure[]>, weekOf: (d: string) => string): Record<string, WeekCount> {
  /* Lighter sessions nobody tagged: an imported deload week, or one logged
     without the Deload or Lighter buttons, would sit in every trend as a dip
     and make rising lifts read as flat. A lift's session is read as lighter when its heaviest load is at
     least 10% under the heaviest of its previous three full sessions and its
     strength reading, reps alone, is at least 7% under theirs (both, so a
     lighter load for more reps, a rep range change, is not caught). A week in
     which at least half the lifts trained, and two or more, read lighter is
     read as a lighter week, all of it. These are conventions: a deload is
     usually 10% or more off the load (the app's own is about 90%), and day to
     day swings in estimated strength run 2 to 3% (Sigvaldsen 2023). Lighter
     sessions read this way are treated exactly like tagged ones: kept in
     history and charts, left out of trends and targets. */
  /* A lift on a deload or lighter day, or made lighter mid-session (V
     2026-10-18: a session's label must not override what a lift actually
     did), done at its usual load and reps (atUsualWork) is not lighter: it
     is read as any other session of the lift, here and by V's one rule
     (idxShort), so with its usual sets it is a full session for that
     lift, setting its targets, its trend and its Last line, and
     with fewer it is short of its usual, its trend and PRs counting
     while its target repeats; the rest of the day stays lighter. Done
     lighter, at 90% for more reps say, or for fewer reps at its usual load,
     it stays lighter. Its label is kept (`tag`): with fewer sets than usual,
     half a deload's say, its week reads lighter (lighterTally), the sets
     cut on purpose. Read in the same pass as the loads, so a lift counted there is one of the sessions later ones are
     compared with. A lift back after a break (afterBreak, more than
     BACK_DAYS since its session before) is compared with nothing before
     the break, since its usual from then is not its usual now (the first
     session back would read lighter than them). */
  const wkAuto: Record<string, WeekCount> = {};
  // Each machine's sessions are read against that machine's alone (machineKeys): another machine starts the lift over.
  for (const id of Object.keys(byEx))
    for (const exps of machinesOf(byEx[id])) {
      const prev: Exposure[] = [];
      let run: Exposure[] = [];
      // The earlier sessions each lighter session in the run was read against.
      const readAgainst = new Map<Exposure, readonly Exposure[]>();
      for (const x of exps) {
        if (x.br) {
          prev.length = 0;
          run = [];
        } else if (x.idle) removeWhere(prev, q => sameAsked(q, x));
        const ref = lastThat(prev, LIGHTER_REF, q => sameAsked(q, x));
        const k = weekOf(x.date);
        if (x.deload || x.light) {
          /* Its usual is the one V's rule reads a labelled session against
           (idxShort): the two sessions before it, not done lighter. Read
           against the best of three, 100 x 9 x 3 after 100 x
           10 x 3 and two of 100 x 8 x 3 was lighter on a Lighter day and
           set no target, where on any other day it set one. */
          if (!atUsualWork(x, ref.slice(-USUAL_BEFORE))) continue;
          x.tag = x.deload ? 'deload' : 'light';
          x.deload = false;
          x.light = false;
          (wkAuto[k] || (wkAuto[k] = { n: 0, l: 0, up: 0 })).n++;
          prev.push(x);
          continue;
        }
        const o = wkAuto[k] || (wkAuto[k] = { n: 0, l: 0, up: 0 });
        o.n++;
        if (ref.length >= 2 && !atAsked(x)) {
          const mL = Math.max(...ref.map(q => q.topL)),
            mT = Math.max(...ref.map(q => (q.read == null ? -Infinity : q.read)));
          if (
            mL > 0 &&
            x.topL <= mL * LIGHTER_LOAD + EPS &&
            (x.read == null || !isFinite(mT) || x.read <= mT * LIGHTER_READING + EPS)
          ) {
            x.auto = true;
            o.l++;
            run.push(x);
            readAgainst.set(x, ref);
            /* Lighter sessions in a row for two weeks or more is a new level
             (a layoff, an injury, a new technique), not a deload: they count
             again, and what follows is compared with them. Counting sessions
             alone (three in a row) read a deload week on a lift trained three
             times a week as a new level, then as a 16% fall.
             In a row against the same usual: the
             lighter sessions read against any of the same earlier sessions.
             Counted
             across every range, one lighter session on a light day's 16 to 23
             made two lighter sessions on 10 to 15 a new level, and the 10 to
             15 target fell from 100 kg to 85; counted within one range, a
             lifter back weaker in two ranges under an imported history (no
             range, the usual of every range) was lighter for good, the target
             50% over a month at 20 lb. A break (more than BACK_DAYS) still
             restarts everything. */
            const mine = new Set(ref);
            const inRun = run.filter(q => (readAgainst.get(q) || []).some(r => mine.has(r)));
            if (
              inRun.length >= NEW_LEVEL.sessions &&
              daysBetween(inRun[0].date, inRun[inRun.length - 1].date) >= NEW_LEVEL.days
            ) {
              for (const q of inRun) {
                q.auto = false;
                q.keep = true;
                wkAuto[weekOf(q.date)].up++;
              }
              // What follows in their ranges is read against them now.
              removeWhere(prev, q => inRun.some(m => sameAsked(q, m)));
              prev.push(...inRun);
              removeWhere(run, q => inRun.includes(q));
            }
            continue;
          }
        }
        removeWhere(run, q => sameAsked(q, x));
        prev.push(x);
      }
    }
  /* A past week stays the week it was: one lift settling at a new, lighter level two weeks later says
     nothing about the week it began in, whose other lifts went back up. So the lift counts again for itself, and its
     week still counts it as done lighter (`wkLight`), unless most of the lifts read lighter that week stayed there: then
     the lifter moved down, and it was a week of training at the new level. */
  for (const o of Object.values(wkAuto)) {
    if (o.up * 2 > o.l) o.l -= o.up;
    else o.up = 0;
  }
  for (const xs of Object.values(byEx)) for (const x of xs) if (x.keep && !wkAuto[weekOf(x.date)].up) x.wkLight = true;
  /* In a lighter week, a lift that was also lighter, by less than the
     thresholds above, is read as lighter too (a deload of 8%, say). A lift
     done at its usual load that week is not (a pushdown at its normal 50 x
     12 is not lighter because the rest of the week was). */
  for (const id of Object.keys(byEx))
    for (const exps of machinesOf(byEx[id])) {
      const prev: Exposure[] = [];
      for (const x of exps) {
        if (x.br) prev.length = 0;
        else if (x.idle) removeWhere(prev, q => sameAsked(q, x));
        if (x.deload || x.light) continue;
        if (x.auto || x.keep) {
          if (x.keep) prev.push(x);
          continue;
        }
        const o = wkAuto[weekOf(x.date)];
        const ref = lastThat(prev, LIGHTER_REF, q => sameAsked(q, x));
        if (o && o.l >= 2 && o.l * 2 >= o.n && ref.length && !atAsked(x) && !atUsualLoad(x, ref)) {
          x.auto = true;
          continue;
        }
        prev.push(x);
      }
    }
  return wkAuto;
}

/* What a lighter week is, read from what the lifts did (V 2026-10-18,
   for the coach; one reading for the weekly averages, the coach and
   Stats). A session is lighter when half or more of its lifts were
   done lighter for the week: still deload or lighter once a lift at its
   usual load and reps is read as any other (step 2), read lighter from the
   loads, or labelled lighter or a deload and done with fewer sets than
   usual at its usual load (the sets cut on purpose, which V's one rule reads
   as short of the usual for the lift's target and trend, are still a lighter
   week's; else a deload week of half the sets at full load is averaged in as
   a week under target). Per week: its sessions, those lighter, and
   the run of deload sessions done lighter at its end, a deload session
   being one tagged deload or any on a deload day (a blank or
   Freestyle session there is not tagged), and whether one was done lighter
   in a deload of 2 days or more the lifter set (begun on a Friday, with one
   workout left in the week, it was a full week to the averages and
   Today asked for another on the Monday). A deload of one day is a Lighter
   Day, which leaves its week as it is. Sessions in date order, as
   sortedSessionsIn gives them. */
/** Each week's sessions, lighter sessions (and the last one's date), closing run of lighter deload sessions, and whether one was in a deload of 2 days or more (`deloadDays`: how many days the deload holding a date has, 0 for none). */
function lighterTally(
  sessions: readonly Session[],
  byEx: Partial<Record<string, Exposure[]>>,
  deloadDays: (d: string) => number,
  weekOf: (d: string) => string
): Record<string, { all: number; light: number; tail: number; set: boolean; last: string }> {
  const lifts: Record<string, number> = {},
    done: Record<string, number> = {};
  for (const xs of Object.values(byEx))
    for (const x of xs || []) {
      lifts[x.sid] = (lifts[x.sid] || 0) + 1;
      if (lighter(x) || x.wkLight || (x.tag != null && x.short === 'sets')) done[x.sid] = (done[x.sid] || 0) + 1;
    }
  const lit = (sid: string): boolean => (done[sid] || 0) > 0 && (done[sid] || 0) * 2 >= (lifts[sid] || 0);
  const weeks: ReturnType<typeof lighterTally> = {};
  for (const x of sessions) {
    const k = weekOf(x.date);
    const w = weeks[k] || (weeks[k] = { all: 0, light: 0, tail: 0, set: false, last: '' });
    w.all++;
    if (lit(x.id)) {
      const days = deloadDays(x.date);
      w.light++;
      w.last = x.date;
      w.tail = x.deload || days > 0 ? w.tail + 1 : 0;
      if (days > 1) w.set = true;
    } else w.tail = 0;
  }
  return weeks;
}

/* Step 3: lighter weeks. Weekly volume averages skip them: a deload
   halves the sets on purpose, and averaging it in read as below target for a
   month after every deload. A week is lighter when more than half its
   sessions were, its last two or more were deload sessions done lighter, or
   one was, in a deload of 2 days or more the lifter set (lighterTally), the reading the coach holds a deload back by, so the
   averages leave out a deload begun mid-week and keep a week of deload
   sessions done at full for every lift (read by its labels, four weeks of
   "add sets" followed a deload tapped on a Thursday, for a lifter doing every
   planned set). */
/** The lighter weeks, by their first day (above). */
function idxLightWeeks(
  sessions: readonly Session[],
  byEx: Record<string, Exposure[]>,
  deloadDays: (d: string) => number,
  weekOf: (d: string) => string
): Partial<Record<string, LighterWeek>> {
  const out: Partial<Record<string, LighterWeek>> = {};
  for (const [k, w] of Object.entries(lighterTally(sessions, byEx, deloadDays, weekOf)))
    if (w.light * 2 > w.all || w.tail >= 2 || w.set) out[k] = { light: w.light, set: w.set, last: w.last };
  return out;
}

/** Whether a lift is being trained now (ExStat.current): not on a break today, kept, not held for a flagged injury, and not taken out of the routine (idxLiftIn). */
function stillTrainedIn(M: Model, id: string, exI: ReturnType<typeof EXIn>, lastReal: Exposure | undefined): boolean {
  return (
    !!lastReal &&
    !afterBreak(lastReal, M.today()) &&
    !exI.archived &&
    M.s.exercises.some(e => e.id === id) &&
    !exInjuryIn(M, exI) &&
    !takenOutIn(M, id, lastReal)
  );
}

/* A lift taken out of the routine is no longer trained, whatever its last
   readings said: one the routine planned at its last session (ps, saved only
   for a lift the routine had then) that no day of the routine in use has now,
   swapped for a variation, say. Its readings stay
   true for the 4 weeks before a break, but they are no longer about what the
   lifter trains, so it has no word (V, 2026-11-15). Not in
   Freestyle, which follows no routine, nor for a lift never planned, done as
   an extra: each is read until its break, as before. */
/** Whether a lift the routine planned at its last session is on no day of the routine in use now. */
function takenOutIn(M: Model, id: string, lastReal: Exposure): boolean {
  return (
    !freeModeIn(M) && lastReal.ps != null && !activeRoutineIn(M).days.some(d => d.items.some(it => it.exId === id))
  );
}

/** Whether a lift is at the heaviest load it has with every set at the top of its range: progress there moves to more reps, then harder ones, which its loads can't show. */
const toppedOut = (x: Exposure): boolean => {
  const top = x.rr ? x.rr[1] : null;
  return top != null && atLoad(x.pts, x.topW).every(p => p.r >= top);
};

/* Step 5: one lift's trend, signals and bests. */
function idxLiftIn(M: Model, id: string, exps: readonly Exposure[], prs: readonly Pr[]): ExStat {
  /* The lift as it is now: its sessions on the machine it was last done on, which its bests come from; its
     count is every session. Read with that machine's settings (exOnIn), not the session in progress's: the index is
     kept from one change of the log to the next, whatever a workout picks meanwhile. */
  const curKey = exps.length ? exps[exps.length - 1].mk : FIRST_MACHINE;
  const cur = onMachine(exps, curKey);
  const real = cur.filter(x => !lighter(x));
  const lastReal: Exposure | undefined = real[real.length - 1];
  const rr = lastReal ? lastReal.rr : null;
  const exI = exOnIn(M, id, curKey);
  // The top of the rack in Your gym is a cap too: the heaviest dumbbell is the most a lift can be given there.
  const plC = basePlanIn(M, id);
  const capL = lastReal ? capOfIn(M, exI, plC, lastReal.topW) : null;
  const capped = !!lastReal && atCapOfIn(M, exI, plC, lastReal.topW, capL);
  /* A word is said only of a lift being trained now (current). Not of one at its heaviest load with every set at the top,
     nor of one on the way back to a load it was taken down from, lighter on purpose; and one held at its weight, by the
     lifter's own choice, is only ever said to be up. */
  const current = stillTrainedIn(M, id, exI, lastReal);
  const pr = prs.reduce((d, p) => (p.big && p.date > d ? p.date : d), ''),
    line = liftTrendIn(M, exI, exps),
    t = pr && lastReal ? sincePR(line, lastReal.date, pr) : line;
  const said =
    !!lastReal &&
    current &&
    !(capped && toppedOut(lastReal)) &&
    !lastReal.building &&
    (t.word === 'up' || !holdsIn(M, id));
  // Its workouts in the range it is in now, since its last break and not on the way back to a load, for the two signals below.
  const from = cur.reduce((d, x) => (x.br ? x.date : d), '');
  const recent = real.filter(x => lastReal && sameAsked(x, lastReal) && x.date >= from && !x.building).slice(-DRIFT_N);
  const l3 =
    recent.length === DRIFT_N && recent.every(x => Math.abs(x.topW - recent[0].topW) < EPS_SAME) ? recent : null;
  const drift = (a: number, b: number): Drift | null =>
    l3 && { w: l3[0].topW, u: unitAt(l3[0].pts, l3[0].topW), from: a, to: b };
  /* RIR drift: the same load and at least the same reps across the last three
     exposures while logged RIR climbed by a full rep or more: the clearest sign that the load is due to go up, for a
     lifter who rates sets. */
  let easier: ExStat['easier'] = null;
  /* Not on a lift on a break today: the way back after the break, or its fresh start after a long one, sets the load,
     and Load due beside it would contradict it. The break is read from the lift's last session of any
     kind, as the engine reads it: from the last one not done lighter, a deload ten days ago hid the Load due of a
     lift trained then, whose next target the engine set as usual. */
  const [a, b, c] = l3 ? l3.map(x => x.topRir) : [null, null, null];
  if (l3 && a != null && b != null && c != null && !afterBreak(cur[cur.length - 1], M.today()))
    if (l3.every(x => x.topReps >= l3[0].topReps) && b >= a && c >= b && c - a >= 1) easier = drift(r1(a), r1(c));
  /* Widening set-to-set drop-off at an unchanged load: the top set still goes
     up but the back sets fall away. That is a fatigue or rest-length signal,
     not lost strength, and no other number here shows it. Said only once the last set is FADE_SHARE under the first:
     14, 13, 12 is how sets go. */
  const first = l3 ? l3[0].drop : null,
    last = l3 ? l3[DRIFT_N - 1].drop : null;
  const fade =
    l3 &&
    l3.every(x => x.drop != null) &&
    first != null &&
    last != null &&
    last - first >= 2 &&
    last >= FADE_SHARE * atLoad(l3[DRIFT_N - 1].pts, l3[0].topW)[0].r
      ? drift(first, last)
      : null;
  // best: the top estimate in the current rep range, which is what targets compare against. bestAll ignores rep range.
  const every = cur.map(x => x.best).filter(x => x != null),
    inRange = cur
      .filter(x => sameRR(x.rr, rr))
      .map(x => x.best)
      .filter(x => x != null);
  return {
    n: exps.length,
    current,
    trend: said ? t : { ...t, word: null },
    // Done within the last 4 weeks, so its trend still says something about the lift now.
    fresh: !!lastReal && lastReal.date >= addDays(M.today(), -BACK_DAYS),
    last: lastReal ?? cur[cur.length - 1],
    best: inRange.length ? Math.max(...inRange) : null,
    bestAll: every.length ? Math.max(...every) : null,
    rr,
    easier,
    fade,
    capped
  };
}

/* Step 6: each muscle's strength from its lifts' words.
   Direct work is authoritative. Secondary involvement is used only as a
   fallback, from two lifts or more, so muscles trained indirectly (front delts, forearms, traps)
   get a reading; rows read this way are flagged so the screens can say so. */
/** The lifts that help train a muscle it takes to say a word of one no lift trains directly (a convention). */
export const HELPER_LIFTS = 2;
/** Each muscle's word from its lifts', those with none left out, the muscles going up first. */
function idxScoresIn(M: Model, exStats: Record<string, ExStat>): Score[] {
  const direct = new Map<string, string[]>(),
    helped = new Map<string, string[]>();
  const add = (to: Map<string, string[]>, m: string, id: string): void => void to.set(m, [...(to.get(m) ?? []), id]);
  for (const [id, st] of Object.entries(exStats)) {
    if (st.trend.word == null) continue;
    const ex = EXIn(M, id);
    add(direct, ex.primary, id);
    for (const m of ex.secondary) add(helped, m, id);
  }
  const out: Score[] = [];
  for (const m of MK) {
    const own = direct.get(m),
      of = own ?? helped.get(m) ?? [];
    if (!own && of.length < HELPER_LIFTS) continue;
    const word = wordOfLifts(of.map(id => exStats[id].trend));
    const is = (w: TrendWord): string[] => of.filter(id => exStats[id].trend.word === w);
    // The weeks it covers: the longest of the lifts its word comes from.
    const from = word === 'mixed' ? [...is('up'), ...is('down')] : is(word);
    out.push({
      m,
      word,
      up: is('up'),
      down: is('down'),
      n: of.length,
      indirect: !own,
      weeks: Math.max(...from.map(id => exStats[id].trend.weeks))
    });
  }
  const ORDER: readonly Score['word'][] = ['up', 'mixed', 'unclear', 'early', 'flat', 'down'];
  return out.sort((a, b) => ORDER.indexOf(a.word) - ORDER.indexOf(b.word));
}
/* What a lift's session was, in the words the Last line, Stats' history
   of a lift and its chart say it: short of its usual by its sets or
   its reading, lighter (tagged or read from its loads), a deload, or
   nothing for a full session. */
/** A lift's session in a word or two: fewer sets, lowered weight (every set its plan has done, the last of them at less), below usual, lighter, deload, or empty for a full one. */
export function sessionWord(x: Pick<Exposure, 'short' | 'light' | 'auto' | 'deload' | 'ps' | 'pts' | 'all'>): string {
  return x.short === 'sets'
    ? x.ps && everySet(x).length >= x.ps
      ? 'lowered weight'
      : 'fewer sets'
    : x.short === 'reading'
      ? 'below usual'
      : x.light || x.auto
        ? 'lighter'
        : x.deload
          ? 'deload'
          : '';
}

/** A session's word as its tag says it, a name in title style: Fewer Sets, Lowered Weight, Below Usual, Lighter, Deload. */
export const sessionTag = (word: string): string =>
  ({
    'fewer sets': 'Fewer Sets',
    'lowered weight': 'Lowered Weight',
    'below usual': 'Below Usual',
    lighter: 'Lighter',
    deload: 'Deload'
  })[word] ?? word;

/* Each lift's word in the sessions given (History: its row says fewer
   sets where a lift had fewer than its usual, and its open panel names each
   lift's), read from the same exposures as
   the Last line, so the two cannot disagree. */
/** Each lift's word (sessionWord), by session id and lift, in the sessions given. */
export function sessionWordsIn(M: Model, sids: readonly string[]): Record<string, Record<string, string>> {
  const want = new Set(sids);
  const out: Record<string, Record<string, string>> = {};
  for (const [id, xs] of Object.entries(IDXIn(M).byEx))
    for (const x of xs || []) {
      const w = want.has(x.sid) ? sessionWord(x) : '';
      if (w) (out[x.sid] || (out[x.sid] = {}))[id] = w;
    }
  return out;
}

/** A session's sets at its working load, with the heavier ones once the app raised them (countedAt, less the missed ones), so row n repeats set n. */
const atWorkLoad = (x: Exposure, w: number): ExPoint[] =>
  x.raised ? x.pts.filter(p => p.w > w - EPS_SAME) : atLoad(x.pts, w);

/** Last time's sets alone, of anything that holds them. */
export const lastSets = ({ prev, prevR, prevL, prevOn, prevOff }: LastSets): LastSets => ({
  prev,
  prevR,
  prevL,
  prevOn,
  prevOff
});

/* "Last" is the most recent session of a lift, whatever kind (V's
   rule): a session short of its usual, lighter, or a deload is what you did
   last, so it is what you look back at, labelled for what it was (fewer
   sets, below usual, lighter, deload). Targets still come from the last full
   session (base), so none of these sets one (a lift done at its usual level
   on a lighter day or in a deload is full work, idxAutoLighter). Grey reps and Copy last follow "Last" when its loads and
   reps are the ones you lift (a session with fewer sets keeps them); after a
   deload, a lighter session or one below its usual they come from the last
   full session, since those reps were not the usual (a bad day's reps are
   not its repeated target).
   basis is the date the target came from, when it is not the session in
   "Last", so the logger can say so. */
export function lastOf(
  all: readonly Exposure[] | null | undefined,
  base: Exposure,
  fmt: (p: ExPoint) => string,
  now: string,
  repMin?: number
): LastSets & {
  line: string;
  lastR: number[];
  lastW: number;
  basis: string | null;
} {
  const rec = all && all.length ? all[all.length - 1] : base;
  const kind = sessionWord(rec);
  // Every set in the order done, a missed one in its place.
  const miss = rec.miss || [];
  const sets: string[] = [];
  rec.pts.forEach((p, i) => {
    for (const m of miss) if (m.at === i) sets.push(fmt(m) + missedTag(m));
    sets.push(fmt(p));
  });
  for (const m of miss) if (m.at >= rec.pts.length) sets.push(fmt(m) + missedTag(m));
  // The date with its year when it is not this one: "Last (Oct 20)" a year on read as last week.
  const line = `Last (${fmtDateFrom(rec.date, now)}${kind ? ', ' + kind : ''}): ${sets.join(', ')}.`;
  /* A session short of its usual sets at another working load than the one
     the target comes from gives no reps for it either (after 85 x 6, 6
     stopped short, a target back at 80 kg does not take its 6s in grey). */
  const repsFrom =
    rec !== base && (lighter(rec) || rec.short === 'reading' || Math.abs(rec.topW - base.topW) > EPS_SAME) ? base : rec;
  /* Grey reps are last time's reps at the working load only: a top
     single before them is not a row to repeat, and in a pyramid the reps
     done at a lighter load are not reps due at this one (225 x 7, 205 x 8,
     185 x 10 asked 225 x 10). That load goes with them (lastW), since they
     are reps for it alone. Rows past them take the set above, or the
     bottom of the range (rowask.ts greyRIn). */
  const wl = builtOn(repsFrom, repMin || 0);
  const wp = atWorkLoad(repsFrom, wl);
  /* One bad set is not next time's plan (not (3)(6)(6) in grey after squat
     140 x 3, 6, 6 on 6-10, one tap logging 140 x 3 again). With one set under the range among the rest, that set shows the
     bottom of the range instead. */
  const fl = repFloor(wp.length ? wp : repsFrom.pts, repMin);
  /* prev: that session's sets at its working load, one per row, for the Last
     column beside the sets. The same rule as the grey reps, so row n of
     Last is the set row n repeats: a top single or a pyramid's other loads
     would push every set down a row. prevOff says some sets
     are left out, a missed one too, so the line above the sets keeps
     listing them. prevR and prevOn: their reps and their day, for the strip over the sets. */
  const rl = builtOn(rec, repMin || 0);
  const rp = atWorkLoad(rec, rl);
  const shown = rp.length ? rp : rec.pts;
  return {
    line,
    prev: shown.map(fmt).slice(0, LIMITS.sets),
    prevR: shown.map(p => p.r).slice(0, LIMITS.sets),
    prevL: shown.map(p => [p.w, p.u] as const).slice(0, LIMITS.sets),
    prevOn: rec.date,
    prevOff: shown.length < rec.pts.length || miss.length > 0 || undefined,
    lastR: (wp.length ? wp : repsFrom.pts).map(p => fl(p.r)),
    lastW: wl,
    basis: rec !== base ? base.date : null
  };
}

/** The sets a saved workout's lift followed, for the Last column as it is edited: the lift's workout before it on the same machine, a line of its plan that line's; null with none. */
export function setsBeforeIn(M: Model, s: Session, b: Pick<SessionEx, 'exId' | 'ln'>): LastSets | null {
  const every = IDXIn(M).byEx[b.exId] || [],
    own = every.find(x => x.sid === s.id),
    was = (own ? every.slice(0, every.indexOf(own)).filter(x => x.mk === own.mk) : every)
      .filter(x => x.date <= s.date && x.sid !== s.id)
      .pop();
  if (!was) return null;
  const line = b.ln && was.others?.find(x => x.ln?.i === b.ln?.i && x.ln?.pc === b.ln?.pc),
    x = line || was,
    ex = EXIn(M, b.exId);
  return lastSets(lastOf([x], x, p => doneSaidIn(M, ex, p), M.today()));
}

// Sessions in the week, not days: two plan days done on one day are two of the week's sessions.
// Counted once per change and kept with the analytics (dateIndex), not scanned from every session for each of 104 weeks, twice a render.
export function weekSessionsIn(M: Model, ws: string): number {
  return dateIndexIn(M).weekN[ws] || 0;
}
