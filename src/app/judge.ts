/* Whether a workout reached what the app asked of a lift: one answer, given here alone, read by the workout's card, the
   recap and the next workout's target (V, 2026-12-25), so none of them can say beaten where another asks the same again.
   It takes what was asked (the goal, saved with the exercise at Finish) and the sets done, and reads no log. */

import type { Asked, DraftBlock, Goal } from './types';
import { EPS_SAME } from './util';

/** A set as judged: its load and reps, what the app asked of it, and whether it is a warm-up or a drop set, which count toward no goal. */
interface Did {
  w?: number | null | undefined;
  r?: number | string | null | undefined;
  warm?: boolean | undefined;
  drop?: boolean | undefined;
  sg?: Asked | undefined;
}

/** What the sets done come to against a goal. */
export interface Verdict {
  /** The goal was reached: reps past last time's in total, or its reps in every set it counts. */
  reached: boolean;
  /** The reps counted toward a goal of reps in total, or the sets that made a goal for every set; null when no set counts. */
  got: number | null;
  /** Some of the sets counted were at a heavier load than the goal's. */
  heavier: boolean;
  /** The app itself raised sets above the goal's load. */
  raised: boolean;
}

const loadOf = (x: Did): number => Number(x.w ?? 0) || 0;
const repsOf = (x: Did): number => Number(x.r ?? 0) || 0;
const working = (x: Pick<Did, 'warm' | 'drop'>): boolean => !x.warm && !x.drop;

/** What the target of a block asks, as a goal, or null when it has nothing to beat. */
export function goalOf(b: Pick<DraftBlock, 'tgt' | 'sets' | 'plan'>): Goal | null {
  const t = b.tgt;
  if (!t) return null;
  const rows = b.sets.filter(working).length,
    w = Number(t.w ?? 0) || 0,
    n = Number(t.n ?? 0) || 0;
  const g: Goal =
    t.kind === 'reps'
      ? { kind: 'reps', w, r: (Number(t.total ?? 0) || 0) + 1, n: n > 0 ? n : rows }
      : // Every set the workout has, up to its plan's, and no fewer than last time.
        {
          kind: 'load',
          w,
          r: Number(t.repMin ?? 0) || 0,
          n: Math.max(n, Math.min(rows, +b.plan.sets || rows)),
          ...(t.to != null ? { to: t.to } : {})
        };
  return g.r > 0 && g.n > 0 ? g : null;
}

/* What counts toward a goal of reps in total:
   - every set at the goal's load, a missed one as 0;
   - heavier ones when all of them were done at one heavier load, since each is at least as hard as the same reps at the
     goal's load, and the next target is read at that load (else leg press 1,000 x 15, 15, 14 against 990 for 37+ reads
     "Nothing logged at 990 yet"). With loads the lifter mixed (1,000 x 13, then 990 x 12 twice) the next target reads
     only the sets at the goal's load, so this does too, and a heavier set is judged by its estimate;
   - once the app itself raised the sets, every set at the goal's load or heavier, the reps past the top of the range too:
     the set that went past it is what raised them, and taking the app's own advice never makes a target harder to reach
     (V, 2026-12-23). The app raised a set when it was asked for more than the goal's load and done at more; in a workout
     still open, `ahead`, the load the app has the next set at, says so before one is done.
   Only the first n sets count, n being last time's, and reps past the top of the range (`hi`) count as the top, as the
   goal counted them, but for a goal past the range on purpose. */
/** How the sets done stand against a goal; `hi` is the top of the lift's rep range, 0 for none. */
export function judge(g: Goal, sets: readonly Did[], hi: number, ahead?: number | null): Verdict {
  const over = (w: number | null | undefined): boolean => w != null && w > g.w + EPS_SAME;
  const work = sets.filter(working);
  const raised = over(ahead) || work.some(x => over(x.sg?.[0]) && over(x.w));
  if (g.kind === 'load') {
    const hit = work.slice(0, g.n).filter(x => repsOf(x) >= g.r && repsOf(x) > 0 && loadOf(x) >= g.w - EPS_SAME);
    return { reached: g.n > 0 && hit.length >= g.n, got: hit.length, heavier: false, raised };
  }
  const did = work.filter(x => repsOf(x) > 0),
    w0 = did[0] ? loadOf(did[0]) : 0;
  const oneUp = over(w0) && did.every(x => Math.abs(loadOf(x) - w0) < EPS_SAME);
  const at = work
    .filter(x => (raised || oneUp ? loadOf(x) > g.w - EPS_SAME : Math.abs(loadOf(x) - g.w) < EPS_SAME))
    .slice(0, g.n);
  if (!at.some(x => repsOf(x) > 0)) return { reached: false, got: null, heavier: false, raised };
  const cap = !raised && hi > 0 && g.r - 1 < hi * g.n ? hi : Infinity;
  const got = at.reduce((a, x) => a + Math.min(repsOf(x), cap), 0);
  return { reached: got >= g.r, got, heavier: at.some(x => over(loadOf(x))), raised };
}
