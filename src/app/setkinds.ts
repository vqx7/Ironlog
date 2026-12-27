/* What each kind of set counts toward, in one table. Every reading of a set asks here (a week's sets, the weight lifted, PRs,
   trends, the next target), and the Guide's table is written from it, so a screen can't count a set one way and another
   screen another way. How hard a working set was is a rating's to say, and a rating only changes a week's sets
   (setread.ts isHardIn). */
import type { DraftSet } from './types';

/** A set's kind: working, a drop set, one missed (0 reps), or a warm-up. */
type SetKind = 'work' | 'drop' | 'missed' | 'warm';

/** A drop set's weight in a weekly count, against 1 for a straight set (a convention: no study measures it). */
const DROP_CREDIT = 0.5;

/** What a kind of set counts toward: how much of a set in a week's sets, the weight lifted, PRs with bests and trends, and the next target. */
export const SET_COUNTS: Readonly<Record<SetKind, { sets: number; weight: boolean; best: boolean; target: boolean }>> =
  {
    work: { sets: 1, weight: true, best: true, target: true },
    drop: { sets: DROP_CREDIT, weight: true, best: false, target: false },
    missed: { sets: 0, weight: false, best: false, target: true },
    warm: { sets: 0, weight: false, best: false, target: false }
  };

type Marks = { warm?: boolean | undefined; drop?: boolean | undefined };
type Done = Marks & { r: DraftSet['r'] };

/** A missed set (V 2026-10-19): reps typed as 0, a lift tried and not made. Ticked, it is kept and shown as missed. A row
    with no reps typed (null, or '' in a field) is not one. */
export const isMissed = (s: Pick<Done, 'r'>): boolean => s.r !== null && s.r !== '' && +s.r === 0;
/** One of the plan's own sets, done or not: neither a warm-up nor a drop set. */
export const isMain = (s: Marks): boolean => !s.warm && !s.drop;

/** A set's kind, or null for a row with no reps yet and a drop set of none. */
function kindOfSet(s: Done): SetKind | null {
  if (s.warm) return 'warm';
  if (Number(s.r) > 0) return s.drop ? 'drop' : 'work';
  return !s.drop && isMissed(s) ? 'missed' : null;
}
/** What a set counts toward (SET_COUNTS), or null for a row with no reps yet. */
export const countsOf = (s: Done): (typeof SET_COUNTS)[SetKind] | null => {
  const k = kindOfSet(s);
  return k && SET_COUNTS[k];
};
/** Whether a set moved weight: a working set or a drop set, with reps done. */
export const isWork = (s: Done): boolean => !!countsOf(s)?.weight;
/** How much of a set a set moved with reps counts in a week: a drop set DROP_CREDIT. */
export const setCredit = (s: Marks): number => SET_COUNTS[s.drop ? 'drop' : 'work'].sets;
