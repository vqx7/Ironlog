/* What Plan does to a routine's days: a workout moved, copied, set aside as a rest day or taken out, on fixed weekdays
   and in a numbered cycle; a new routine laid out from its workouts; and the short names its week is shown by. Each is
   a change to the routine given, made inside `act` by its caller. */

import type { Day, PlanItem, Routine } from './types';
import { MAX_DAYS, move, trainOn } from './routines';
import { uid, WEEK_DAYS } from './util';

/** An empty rest day. */
export const restDay = (): Day => ({ id: uid(), name: 'Rest', rest: true, items: [] });
/** A day of its own from a day or a ready-made one: new ids throughout, its supersets kept. */
export function copyDay(
  d: Omit<Day, 'items'> & { items: readonly (Omit<PlanItem, 'ss'> & { ss?: PlanItem['ss'] | undefined })[] }
): Day {
  const n = structuredClone(d);
  return {
    ...n,
    id: uid(),
    rest: false,
    items: n.items.map(it => ({ ...it, uid: uid(), ss: it.ss ?? null }))
  };
}
/** Whether a day has a workout: exercises, and not set aside as a rest day. */
export const hasWorkout = (d: Day): boolean => !d.rest && d.items.length > 0;

/** Puts the day at place `i` on place `j`: on fixed weekdays the two change places; in a cycle the ones between move along. */
export function placeDay(R: Routine, i: number, j: number): void {
  const a = R.days[i],
    b = R.days[j];
  if (!a || !b || i === j) return;
  if (R.schedule === 'weekly') {
    R.days[i] = b;
    R.days[j] = a;
  } else move(R.days, i, j);
}
/** Puts the workouts in the order of `ids`, in the places workouts have: a rest day stays where it is. */
export function orderDays(R: Routine, ids: readonly string[]): void {
  const by = new Map(R.days.map(d => [d.id, d]));
  let k = 0;
  R.days = R.days.map(d => (d.rest ? d : (by.get(ids[k++] ?? '') ?? d)));
}
/** Whether another day can be added: a weekday with no workout, or a cycle not yet at its longest. */
export const dayRoom = (R: Routine): boolean =>
  R.schedule === 'weekly' ? R.days.some(d => !hasWorkout(d) && d.rest) : R.days.length < MAX_DAYS;
/** Adds a day to the routine, on weekday `at`, or last in a cycle; its place, or -1 where there is no room. */
export function addDay(R: Routine, d: Day, at: number): number {
  if (R.schedule === 'weekly') {
    if (!R.days[at]?.rest) return -1;
    R.days[at] = d;
    return at;
  }
  return R.days.length < MAX_DAYS ? R.days.push(d) - 1 : -1;
}
/** Takes the day at place `i` out: its weekday is a rest day then, and a cycle is a day shorter. */
export function dropDay(R: Routine, i: number): void {
  if (R.schedule === 'weekly') R.days[i] = restDay();
  else if (R.days.length > 1) R.days.splice(i, 1);
}
/** Sets a day aside as a rest day, its exercises kept, or has it train again. */
export function setRest(d: Day, on: boolean): void {
  if (on) d.rest = true;
  else Object.assign(d, trainOn(d));
}

/* Where a week's workouts go until the lifter says: with a day between them while there is room. */
const SPREAD: readonly (readonly number[])[] = [
  [],
  [0],
  [0, 3],
  [0, 2, 4],
  [0, 1, 3, 4],
  [0, 1, 2, 3, 4],
  [0, 1, 2, 3, 4, 5],
  [0, 1, 2, 3, 4, 5, 6]
];
/** The places in a week of `n` workouts, Monday 0, with rest between them where there is room. */
export const spread = (n: number): readonly number[] => SPREAD[n] ?? [];
/** A new routine's days: empty workouts with these names at these places of the week, rest on the others. */
export const daysNamed = (names: readonly string[], on: readonly number[]): Day[] =>
  Array.from({ length: WEEK_DAYS }, (_, i) => {
    const k = on.indexOf(i);
    return k < 0 ? restDay() : { id: uid(), name: names[k] ?? '', rest: false, items: [] };
  });

/** The longest name that stands whole in a day of the week. */
const SHORT = 4;
/* "Full Body A, B, C" are A, B, C; "Push, Pull, Legs" stand as they are; "Upper A, Lower A" are UA, LA, all of them once
   one is too long, so the week never mixes names and letters. */
/** Each workout's name as its day of the week shows it. */
export function shortNames(names: readonly string[]): string[] {
  const words = names.map(n => n.trim().split(/\s+/));
  let same = 0;
  while (names.length > 1 && words.every(w => w.length > same + 1 && w[same] === words[0]?.[same])) same++;
  const rest = words.map(w => w.slice(same));
  return rest.every(w => w.join(' ').length <= SHORT)
    ? rest.map(w => w.join(' '))
    : rest.map(w =>
        w
          .slice(0, 2)
          .map(x => x.charAt(0).toUpperCase())
          .join('')
      );
}
