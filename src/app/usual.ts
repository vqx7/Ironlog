/* A lift's usual (V's one rule): the sets a session is read by, its strength
   reading and reps against the sessions before it, whether it was at its usual load and work, and a session of
   fewer sets than its plan gave it (short). Functions of a lift's exposures, which the analytics index builds. */
import type { ExPoint, Exposure } from './model';
import { machinesOf } from './model';
import { EPS, EPS_SAME } from './util';
import { LIGHTER_LOAD, floorOf, lighter, sameRR, trendE, USUAL_BEFORE, workLoad } from './formulas';

/** How far under its usual a lift's session may fall and still be at its
    usual level: 97% of the best strength reading of the sessions it is
    compared with (a convention: at 8 reps and the
    same load, one of two sets a rep short is within it, every set a rep
    short is not), or, where a lift has no reading, of each one's reps a set
    (a convention, stricter: at 12 a set, 12, 12 and 11 is within it
    and 12 and 11 is not; on a 60 s hold, 58 s is). */
export const USUAL_SHARE = 0.97;

/* The middle of a list of numbers, the higher of the two middle ones in an
   even list (a lift's usual, V's one rule). */
const mid = (v: readonly number[]): number => [...v].sort((a, b) => a - b)[Math.floor(v.length / 2)];

/* A lift's sets in a session as its usual sets count them (V's one rule): its working sets at a load, as moved, within a tenth of its working
   load either way (LIGHTER_LOAD), and any heavier set up to its usual
   working load (`usualW`, typed). A set a tenth or more lighter is a
   back-off set or an unmarked warm-up, as a session that much lighter reads
   lighter; one a tenth or more heavier is a top set, which the target
   does not build on, unless it was at the usual load: a set at the
   usual load is a usual set, whatever the session's working load came to
   (100 x 3, then 82.5 x 7 three times, is four sets, a day below usual).
   Counting only the sets at the working load would read 100 x 10, 9 and 9
   with 97.5 x 9, all four planned sets, as fewer sets, and so a heavier
   last set, and the sets after a load lowered mid-session. With no load to compare (a bodyweight lift with
   nothing added, an assisted one before any weigh-in), every working set.
   A set tried and missed counts by the same test: it was one of the session's sets, short of the range, which the
   next target reads (triedAt). Left out, 185 x 10, 0, 0 after 185 x 10 x 3
   would read as a session of fewer sets, which sets no target, so the target
   would come from the session before and step the load up, "every set at 185
   hit 10", the sets missed at that very load. */
function setsAt(q: Exposure, usualW: number): number {
  const tried: readonly ExPoint[] = q.miss ? [...q.pts, ...q.miss] : q.pts;
  let tw = -Infinity;
  for (const p of q.pts) if (Math.abs(p.w - q.topW) < EPS_SAME) tw = Math.max(tw, p.load);
  if (!(tw > 0)) return tried.length;
  let n = 0;
  for (const p of tried)
    if (p.load >= tw * LIGHTER_LOAD - EPS && (p.load * LIGHTER_LOAD <= tw + EPS || p.w <= usualW + EPS_SAME)) n++;
  return n;
}

/* The sets a lift's session tried at a load, in the order done, a missed
   set among them with its 0 reps and marked as missed.
   A missed set counts toward no volume, PR, estimate or trend, but it is a
   set of the session short of the range, which the next target reads: read
   without it, a 5 x 5 with its last two sets missed twice running would read
   as three sets of 5, every set made, and step up, and a 4-set plan would
   read "over your first 2 sets". */
/** A session's sets at load w as tried, in order, a missed one with its 0 reps and `missed` set. */
export function triedAt(x: Pick<Exposure, 'pts' | 'miss'>, w: number): (ExPoint & { missed?: true })[] {
  return tried(x, p => Math.abs(p.w - w) < EPS_SAME);
}
/* The load the next target starts from: the session's working load, but where the sets left the load asked for. Moved up
   from it, the heavier load is the one only once a set there reached the floor of the plan (floorOf): 190 x 20, then 6 at
   the raised 200, is a day at 190, not a sign that 200 is too heavy and the next workout belongs at 160. Moved down from
   it after a set that reached the floor and missed the plan, the load asked for is still the one: 225 x 5, then 225 x 3
   and 205 for the rest, repeats 225. A heavy top set before back-off sets is neither, and never the one. */
/** The load of a session its next target is built on; `repMin` is the bottom of the range. With every set missed, the lightest tried. */
export function builtOn(x: Pick<Exposure, 'pts' | 'miss' | 'goal' | 'raised'>, repMin: number): number {
  if (!x.pts.length) return Math.min(...(x.miss ?? []).map(p => p.w));
  const w = workLoad(x.pts, repMin),
    g = x.goal?.w ?? w,
    floor = floorOf(repMin),
    there = triedAt(x, g);
  if (!there.length) return w;
  if (w > g + EPS_SAME) return x.raised && triedAt(x, w).every(p => p.r < floor) ? g : w;
  return w < g - EPS_SAME && there.some(p => p.r >= floor) && there.some(p => p.r < repMin) ? g : w;
}

/* The sets a target of reps is set from: those at the working load, and once the app itself raised the sets that day,
   the heavier ones with them, as the workout's card counted them (judge.ts): left out, a lift that took the app's own
   raise on its last set would be asked for its first two sets alone, or for the target it had just beaten. Only the reps
   to beat are read so: a step up reads the sets at the working load (triedAt), so a set done at the raised load never
   holds one back. */
/** A session's sets the reps to beat at load w are counted from, as tried. */
export const countedAt = (x: Exposure, w: number): (ExPoint & { missed?: true })[] =>
  x.raised ? tried(x, p => p.w > w - EPS_SAME) : triedAt(x, w);
/** A session's sets that `at` picks, as tried, in the order done. */
function tried(x: Pick<Exposure, 'pts' | 'miss'>, at: (p: ExPoint) => boolean): (ExPoint & { missed?: true })[] {
  const miss = (x.miss || []).filter(at);
  const out: (ExPoint & { missed?: true })[] = [];
  let k = 0;
  x.pts.forEach((p, i) => {
    for (; k < miss.length && miss[k].at <= i; k++) out.push({ ...miss[k], missed: true });
    if (at(p)) out.push(p);
  });
  for (; k < miss.length; k++) out.push({ ...miss[k], missed: true });
  return out;
}

/* The usual sets of the sessions a lift's session is read against: the
   middle of their sets (setsAt), at the middle of their working loads. */
const usualSets = (ref: readonly Exposure[]): number => {
  const w = mid(ref.map(q => q.topW));
  return mid(ref.map(q => setsAt(q, w)));
};

/* A session's strength reading, reps alone, over its first k sets at its
   working load, as its target reads the first sets there (the engine's
   tp), or null where it has none (tRaw, the same over every set there, is
   null); and its reps a set over the same sets. So a set beyond the usual
   never counts against a session (a fourth set of 5 after 11, 10 and 10
   would bring the average under the usual and hold back a target the three
   planned sets beat). */
/* A set missed at the working load is one of those sets, read as 0 (V 2026-11-04: "count as 0 reps"): left out, 185
   x 10, 10 and a missed set would read as full and ask 21+ reps, where 185 x 10, 10, 2 reads below its usual and
   repeats 31+, so failing a set outright would set an easier target than two reps of it. Read as 0,
   it is below its usual too and the target repeats; the load still never steps up on it (setsAt). */
function readingOf(q: Exposure, k: number): number | null {
  if (q.tRaw == null) return null;
  let sum = 0,
    n = 0,
    missed = 0;
  for (const p of triedAt(q, q.topW).slice(0, k)) {
    if (p.missed) {
      missed++;
      continue;
    }
    const t = trendE(p.load, p.r, 0);
    if (t != null) {
      sum += t;
      n++;
    }
  }
  // Every one of them missed reads 0 (on a one-set plan, falling back to the session's other sets, it would read as full).
  return n + missed ? sum / (n + missed) : q.tRaw;
}
function repsOf(q: Exposure, k: number): number {
  const at = triedAt(q, q.topW).slice(0, k);
  return at.length ? at.reduce((a, p) => a + p.r, 0) / at.length : q.topReps / q.topN;
}

/** Whether a lift's session was at its usual load (a lift done at its
    usual load in a lighter week is not lighter): its working
    load not under the heaviest working load of its previous sessions in the
    range (`ref`, up to three), and its strength reading, reps alone, no
    further under theirs than USUAL_SHARE allows, each read over as many
    sets at the working load as theirs usually were (readingOf). The
    working load, not the heaviest set: by that, a lifter who opens with a
    heavy single and leaves it out on a lighter day, doing the usual sets
    after it, would read lighter, though the single is not where reps are
    built. */
export function atUsualLoad(x: Exposure, ref: readonly Exposure[]): boolean {
  const k = usualSets(ref);
  const mW = Math.max(...ref.map(q => q.topW)),
    mT = Math.max(...ref.map(q => readingOf(q, k) ?? -Infinity)),
    t = readingOf(x, k);
  return !(x.topW < mW - EPS_SAME || (t != null && isFinite(mT) && t < mT * USUAL_SHARE));
}

/** Whether a lift's session on a deload or lighter day was at its usual
    load and reps, against its previous sessions in the range not
    done lighter (`ref`, up to three), its sets aside: those V's one rule
    reads next, as on any day (idxShort). With a strength reading on
    it and on one of them, the usual-load test above. Without one (a timed
    hold, a lift with no estimate such as a hanging leg raise, a bodyweight
    lift before any weigh-in, sets past 20 reps), the load says nothing on
    its own: a bodyweight leg raise is at its usual load on every day, and
    8 leg raises on a lighter day are no full session after 12s. So the
    working load must be no lighter than any of
    theirs (less help on an assisted lift), and the reps a set at it
    (seconds on a hold) no further under any of theirs than USUAL_SHARE
    allows. With no earlier session in the range to compare with, it is
    not: the day's label stands. */
export function atUsualWork(x: Exposure, ref: readonly Exposure[]): boolean {
  if (!ref.length) return false;
  if (x.tRaw != null && ref.some(q => q.tRaw != null)) return atUsualLoad(x, ref);
  const k = usualSets(ref);
  return ref.every(q => x.topW >= q.topW - EPS_SAME && repsOf(x, k) >= repsOf(q, k) * USUAL_SHARE);
}

/* The sets a lift's session is held to: the sets its plan gave it when saved (`ps`, Finish's withPlanSets), once a
   session of the lift in this stretch has done that many; else its usual sets, never more than the plan's (`plan`,
   the routine's sets for the lift on that day as it is now; null off the routine). So a plan is never asked of a lift
   that has not yet done it, and once done, fewer sets never become the usual. */
/** The sets a lift's session must do for its next target to build on it, by V's one rule (above). */
function setsHeldTo(usualSets: number, plan: number | null, saved: number | null, reached: boolean): number {
  if (saved != null && reached) return saved;
  return plan != null && plan > 0 ? Math.min(usualSets, plan) : usualSets;
}

/* V's one rule for every session: a lift's session sets its next target only when it did its usual load and
   reps for the sets it is held to (setsHeldTo); a session short of either still counts for the trend and PRs, and the
   target repeats, and one short by its reading counts for stalls too (one with its sets skipped is left out, stallLeftOut). Short by its sets: fewer near its working load (setsAt) than it is held to. Short by its
   reading: at a working load no heavier than the sessions before it, its strength reading (else its reps a set) over
   those sets is more than USUAL_SHARE under the usual (readingOf), so a set beyond them never counts against it. The
   usual is the middle of it and the two sessions before it in the range not done lighter, so one session under it
   repeats the target and a second in a row becomes the usual. A heavier working load than both before it is a step
   up, never short by its reading. A session labelled lighter or a deload but done at its usual load and reps (`tag`)
   is read against the sessions before it alone, and if short is not one later sessions are read against. A session that
   reached what it was asked (judge.ts) is never short, or the target it beat would be asked again. The first
   session in a range, or back after a break or on a new machine, is its own usual. Each case, with the release and
   the bug that made it, is a row of tests/usual.js; the history is in docs/ARCHIVE.md. */
/** Marks each of a lift's sessions short of its usual by its sets or its reading, by V's one rule (above). */
export function idxShort(byEx: Record<string, Exposure[]>, planSets: (id: string, x: Exposure) => number | null): void {
  // Each machine's sessions are read against that machine's alone (machineKeys).
  for (const id of Object.keys(byEx))
    for (const xs of machinesOf(byEx[id])) {
      const normal: Exposure[] = [];
      for (const x of xs) {
        if (x.br) normal.length = 0;
        if (lighter(x)) continue;
        /* A load the app itself took down (too heavy, or stuck) starts the lift's usual again in its range, as a break
           does: read against the heavier workouts before it, one rep short at the new load would be a day below usual,
           which sets no target, and the same lighter load would be asked again. */
        const was = normal.filter(q => sameRR(q.rr, x.rr)).pop();
        if (was && x.goal && x.goal.w < was.topW - EPS_SAME && x.topW < was.topW - EPS_SAME)
          for (let i = normal.length - 1; i >= 0; i--) if (sameRR(normal[i].rr, x.rr)) normal.splice(i, 1);
        const prior = normal.filter(q => sameRR(q.rr, x.rr));
        const before = prior.slice(-USUAL_BEFORE);
        // A label cut the plan, so a labelled session is held to its own sets (above).
        const plan = before.length && !x.tag ? planSets(id, x) : null;
        const saved = !x.tag && x.ps != null ? x.ps : null;
        const reached = saved != null && prior.some(q => setsAt(q, q.topW) >= saved);
        const sh = before.length && !x.reached ? shortOf(x, before, plan, saved, reached) : undefined;
        if (sh) x.short = sh;
        if (!(x.tag && x.short)) normal.push(x);
      }
    }
  // Short of its usual by its sets, or by its reading, against the two sessions before it in the range, or not.
  function shortOf(
    x: Exposure,
    before: readonly Exposure[],
    plan: number | null,
    saved: number | null,
    reached: boolean
  ): Exposure['short'] {
    const usual = (v: readonly number[], own: number): number => mid(x.tag ? v : [...v, own]);
    /* Its sets near its working load (setsAt). At a heavier working load
       than both before it, a step up, its sets at or above their working
       load count too: an easy first set and the load raised for the rest
       is 1 set at the old load and 2 at the new, the old one more than
       a tenth under the new after a big jump early on. */
    const loads = before.map(q => q.topW);
    const was = Math.max(...loads),
      usualW = usual(loads, x.topW);
    const up = x.topW > was + EPS_SAME;
    const n = up ? Math.max(setsAt(x, usualW), x.pts.filter(p => p.w >= was - EPS_SAME).length) : setsAt(x, usualW);
    const sets = usual(
      before.map(q => setsAt(q, usualW)),
      n
    );
    const usualN = setsHeldTo(sets, plan, null, false);
    const want = setsHeldTo(sets, plan, saved, reached);
    if (n < want) return 'sets';
    if (up) return undefined;
    /* Read over as many sets at the working load as the usual, and no more
       than it had to reach (readingOf), so a set the sessions before it did
       not do never counts against it (a fourth planned set after sessions
       of three); with a reading on it and on both before it, every one of
       them has one, so the 0 is never read. */
    const k = Math.min(usualN, want);
    const tr = (q: Exposure): number => readingOf(q, k) ?? 0;
    if (x.tRaw != null && before.every(q => q.tRaw != null))
      return tr(x) < usual(before.map(tr), tr(x)) * USUAL_SHARE - EPS ? 'reading' : undefined;
    // Reps a set over those sets (seconds on a hold).
    const per = (q: Exposure): number => repsOf(q, k);
    const lighterW = x.topW < usualW - EPS_SAME;
    return lighterW || per(x) < usual(before.map(per), per(x)) * USUAL_SHARE - EPS ? 'reading' : undefined;
  }
}
