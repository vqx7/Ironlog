/* How long the app takes on the lifter's own phone (V's ok of 2026-12-20 to the timing line, kept back until
   then): the start, the draws of Today, the workout and Stats, and the last step of account work. Diagnostics shows the
   newest of each and Copy Diagnostics carries them for a problem report, so a slow spot is found on a real phone with
   a real log before anything is made faster (V, 2026-11-06: speed work only for a measured problem). Kept for this
   visit only, in memory: nothing is stored or sent. */

/** What is timed: the page's start to its first draw, a draw of Today, the workout or Stats, and a sync. */
export type TimedPart = 'start' | 'today' | 'workout' | 'stats' | 'sync';

const newest: Partial<Record<TimedPart, number>> = {};

/** Notes how long a part took this time, in milliseconds. */
export function timed(part: TimedPart, ms: number): void {
  newest[part] = Math.round(ms);
}

/** The newest time of each part timed this visit, in milliseconds. */
export const timings = (): Readonly<Partial<Record<TimedPart, number>>> => ({ ...newest });
