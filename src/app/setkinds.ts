/* What each kind of set counts toward, in one table. Every reading of a set asks here (a week's sets, the weight lifted, PRs,
   trends, the next target), and the Guide's table is written from it, so a screen can't count a set one way and another
   screen another way. How hard a working set was is a rating's to say, and a rating only changes a week's sets
   (setread.ts isHardIn). */
import type { DraftSet, Sides } from './types';

/** A set's kind: working, a drop set, one missed (0 reps), one of partials alone, or a warm-up. */
type SetKind = 'work' | 'drop' | 'missed' | 'partials' | 'warm';

/** A drop set's weight in a weekly count, against 1 for a straight set (a convention: no study measures it). */
const DROP_CREDIT = 0.5;

/** What a kind of set counts toward: how much of a set in a week's sets, the weight lifted, PRs with bests and trends, and the next target. */
export const SET_COUNTS: Readonly<Record<SetKind, { sets: number; weight: boolean; best: boolean; target: boolean }>> =
  {
    work: { sets: 1, weight: true, best: true, target: true },
    drop: { sets: DROP_CREDIT, weight: true, best: false, target: false },
    missed: { sets: 0, weight: false, best: false, target: true },
    // Half reps with no full one: work for the muscle, and nothing about how much was lifted for how many. Read as a set missed it would take the next weight down.
    partials: { sets: 1, weight: false, best: false, target: false },
    warm: { sets: 0, weight: false, best: false, target: false }
  };

type Marks = { warm?: boolean | undefined; drop?: boolean | undefined };
type Done = Marks & { r: DraftSet['r']; pt?: number | undefined };

/** A missed set (V 2026-10-19): reps typed as 0, a lift tried and not made. Ticked, it is kept and shown as missed. A row
    with no reps typed (null, or '' in a field) is not one, nor is one of partials alone. */
export const isMissed = (s: Pick<Done, 'r' | 'pt'>): boolean => s.r !== null && s.r !== '' && +s.r === 0 && !s.pt;
/** Whether a set's reps are typed, a 0 too: a set missed, or one of partials alone. */
export const hasReps = (s: Pick<Done, 'r'>): boolean => s.r !== null && s.r !== '' && +s.r >= 0;
/** One of the plan's own sets, done or not: neither a warm-up nor a drop set. */
export const isMain = (s: Marks): boolean => !s.warm && !s.drop;

/** A set's kind, or null for a row with no reps yet and a drop set of none. */
function kindOfSet(s: Done): SetKind | null {
  if (s.warm) return 'warm';
  if (Number(s.r) > 0) return s.drop ? 'drop' : 'work';
  if (s.pt) return 'partials';
  return !s.drop && isMissed(s) ? 'missed' : null;
}
/** What a set counts toward (SET_COUNTS), or null for a row with no reps yet. */
export const countsOf = (s: Done): (typeof SET_COUNTS)[SetKind] | null => {
  const k = kindOfSet(s);
  return k && SET_COUNTS[k];
};
/** Whether a set moved weight: a working set or a drop set, with reps done. */
export const isWork = (s: Done): boolean => !!countsOf(s)?.weight;
/** Whether a set counts in a week's sets, whole or in part: one done that isn't a warm-up or missed. */
export const isDone = (s: Done): boolean => !!countsOf(s)?.sets;
/* The number a screen gives a workout, or a lift in it: a drop set is said beside it, never among it, as the plan's own
   number of sets has none. */
/** How many of its sets a lift did: its working sets, a drop set and a warm-up aside. */
export const setsDoneOf = (b: { sets: readonly Done[] }): number => b.sets.filter(s => isMain(s) && isDone(s)).length;
/** How many sets a workout holds, each lift's own (setsDoneOf). */
export const setsDoneIn = (s: { ex: readonly { sets: readonly Done[] }[] }): number =>
  s.ex.reduce((n, b) => n + setsDoneOf(b), 0);
/** The two sides' reps of a set, left first, where they were typed and still make its reps, the weaker side's; null where both did the same. */
export const sidesOf = (s: { r?: DraftSet['r'] | undefined; lr?: Sides | undefined }): Sides | null =>
  s.lr && s.lr[0] !== s.lr[1] && Math.min(...s.lr) === Number(s.r) ? s.lr : null;
/** The most reps a set holds: its own, or its stronger side's. A slipped digit shows there. */
export const mostReps = (s: { r?: DraftSet['r'] | undefined; lr?: Sides | undefined }): number =>
  Math.max(Number(s.r ?? 0), ...(sidesOf(s) ?? []));
/** A set's partials and sides, where it has any, as it is copied from the workout to the log and back. */
export const extrasOf = (s: {
  r: DraftSet['r'];
  pt?: number | undefined;
  lr?: Sides | undefined;
}): { pt?: number; lr?: Sides } => {
  const lr = sidesOf(s);
  return { ...(s.pt ? { pt: s.pt } : {}), ...(lr ? { lr: [...lr] } : {}) };
};
/** Whether a set answers what its lift was asked: one of the plan's own, but for one of partials alone. */
export const isAsked = (s: Marks & { r?: DraftSet['r'] | undefined; pt?: number | undefined }): boolean =>
  isMain(s) && !(s.pt && Number(s.r) === 0);
/** How much of a set a set moved with reps counts in a week: a drop set DROP_CREDIT. */
export const setCredit = (s: Marks): number => SET_COUNTS[s.drop ? 'drop' : 'work'].sets;
