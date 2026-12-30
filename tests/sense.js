// Does what Ironlog tells a lifter make sense? (V, 2026-12-28: why would a test not check that the rules make sense?)
// The other suites ask whether the app does what its rules say. This one asks whether what it says is right, by limits that
// come from outside its code: studies, programs lifters really run, what gyms have, and judgments marked as judgments.
//   1  the limits: each accepts real programs' own advice and refuses the mistakes it was written for, V's catches among them;
//   2  the next workout of one lift: 15 lifts on every kind of equipment, on the plans lifters run and at a first month's to a strong
//      lifter's weights, after 9 ways a workout goes: an ordinary day, "Back Off", a deload, 2 weeks to 9 months away, an injury;
//   3  32 weeks of training by what the app asks, by 33 made-up lifters (new to advanced, light to heavy starts, losing and gaining
//      weight, breaks, a hurt shoulder, muscles that stand still or fall) whose true strength is known, because the test sets it:
//      every ask by the limits, that whoever does what is shown moves up, and what Today and Stats say, against the truth;
//   4  what real programs would ask next, asked of the app;
//   5  the numbers around a workout: warm-ups, rest, its length, weekly sets, the ready-made plans, holds, Short on Time;
//   6  a log brought in from another app, on a new phone: the plan made from it, and the first workout it asks for.
// SENSE_ONLY=2,4 runs some sections.
// What it can't judge: how advice feels, a real person's log, and anything it isn't given a limit for.
const { open } = require('./h');
const fails = [];
const ok = (c, m, x) => { if (!c) { fails.push(m); console.log('FAIL', m, x !== undefined ? JSON.stringify(x).slice(0, 1600) : ''); } else console.log('ok  ', m); return !!c; };
const FILE = process.argv[2] || 'index.html';
const ONLY = process.env.SENSE_ONLY ? process.env.SENSE_ONLY.split(',') : null;
const run = n => !ONLY || ONLY.includes(String(n));
const TODAY = '2026-12-07', LB = 0.45359237, BODY = 180;
const full = a => ({ gear: 'barbell', u: 'lb', how: 'plain', said: '', ...a });

/** Goes through `list` with `f` on 3 pages at once, each with `setup` run in it at `clock`; gives back the pages' errors. */
async function atOnce(clock, setup, given, list, f) {
  const todo = [...list], errors = [];
  await Promise.all([1, 2, 3].map(async () => { const P = await open(FILE, { clock, rir: 'hide' }); await P.page.evaluate(setup, given); while (todo.length) await f(P, todo.shift()); errors.push(...P.errors); await P.browser.close(); }));
  return errors;
}

/* ---------- the limits ---------- */

/** Reps a lifter gets to failure at a share of a best single: `all`, `bench` and `legpress` by Nuzzo 2024 (269 studies, doi 10.1007/s40279-023-01937-7),
    `flat` for light raises and curls, whose reps fall away faster (an assumption, Epley's shape at 22 for 30). */
const TABLE = {
  all: [[1, 1], [0.95, 3.1], [0.9, 4.76], [0.85, 6.99], [0.8, 9.65], [0.75, 12.32], [0.7, 14.8], [0.65, 17.13], [0.6, 19.55], [0.55, 22.44], [0.5, 26.01], [0.45, 30.4], [0.4, 35.8], [0.35, 42.44], [0.3, 50.6], [0.25, 60.33], [0.2, 71.93]],
  bench: [[1, 1], [0.95, 2.59], [0.9, 4.11], [0.85, 6.23], [0.8, 8.82], [0.75, 11.51], [0.7, 14.08], [0.65, 16.59], [0.6, 19.35], [0.55, 22.8], [0.5, 27.26], [0.45, 33.01], [0.4, 40.45], [0.35, 49.57], [0.3, 60.74], [0.25, 74.43], [0.2, 91.2]],
  legpress: [[1, 1], [0.9, 9], [0.85, 10.9], [0.8, 13.1], [0.75, 15.8], [0.7, 18.96], [0.65, 22.8], [0.6, 27.4], [0.55, 32.93], [0.5, 39.57], [0.45, 47.56], [0.4, 57.15], [0.35, 68.68], [0.3, 82.54], [0.25, 99.19], [0.2, 119.2]],
  flat: [[1, 1], [0.95, 2.16], [0.9, 3.44], [0.85, 4.88], [0.8, 6.5], [0.75, 8.33], [0.7, 10.43], [0.65, 12.85], [0.6, 15.67], [0.55, 19], [0.5, 23], [0.45, 27.89], [0.4, 34], [0.35, 41.86], [0.3, 52.33], [0.25, 67], [0.2, 89]]
};
/** Reps to failure at `share` of a best single, by a table; `own`, how a lifter's reps run over or under it. */
const repsAt = (table, share, own = 1) => {
  const t = TABLE[table];
  if (share > 1) return 0;
  for (let i = 1; i < t.length; i++)
    if (share >= t[i][0]) { const [a, x] = t[i - 1], [b, y] = t[i]; return 1 + (x + ((a - share) / (a - b)) * (y - x) - 1) * own; }
  return 1 + (t[t.length - 1][1] - 1) * own;
};
/** The share of a best single `reps` to failure are done at, by the same table. */
const shareFor = (table, reps) => {
  const t = TABLE[table];
  for (let i = 1; i < t.length; i++) if (reps <= t[i][1]) { const [a, x] = t[i - 1], [b, y] = t[i]; return a - (Math.max(0, reps - x) / (y - x)) * (a - b); }
  return t[t.length - 1][0];
};

/* What gyms have (makers' and shops' pages: Skelcore and Gym Gear dumbbells, Life Fitness stacks, Kettlebell Kings): the
   smallest way up, `up`, and the fraction every weight is a multiple of, `grid`, in pounds and in kilograms. */
const GEAR = {
  barbell: { lb: { up: 5, grid: 5, least: 45 }, kg: { up: 2.5, grid: 2.5, least: 20 } },
  smith: { lb: { up: 5, grid: 5 }, kg: { up: 2.5, grid: 2.5 } },
  plates: { lb: { up: 10, grid: 5 }, kg: { up: 5, grid: 2.5 } },
  dumbbell: { lb: { up: 5, grid: 2.5 }, kg: { up: 2.5, grid: 0.5 } },
  kettlebell: { lb: { up: 10, grid: 5 }, kg: { up: 4, grid: 2 } },
  stack: { lb: { up: 10, grid: 5 }, kg: { up: 5, grid: 2.5 } },
  body: { lb: { up: 5, grid: 2.5 }, kg: { up: 2.5, grid: 1.25 } },
  assist: { lb: { up: 10, grid: 5 }, kg: { up: 5, grid: 2.5 } }
};
const gear = a => GEAR[a.gear][a.u];
const pct = (a, b) => (b / a - 1) * 100;
/** What a lift moves: its load, with the lifter's body where it moves that. */
const moved = (a, w) => w + (a.body || 0);
const EPS = 1e-6;
const least = xs => Math.min(...xs), most = xs => Math.max(...xs);
/** What a lighter day is measured from: what an ordinary day would ask, or the last workout's weight, whichever is less. */
const base = a => (a.how !== 'plain' && a.usual != null ? Math.min(a.was.w, a.usual) : a.was.w);
/** Whether a lighter weight is there within an eighth of what is lifted: never under the empty bar, or the body alone. */
const near = a => base(a) > (gear(a).least ?? (a.gear === 'body' ? 0 : -Infinity)) + EPS && moved(a, base(a)) * 0.125 > gear(a).up;
/** Whether the reps done show that a big drop is right (a set under the plan's fewest is taken as one done to failure): by the reps table one weight heavier than the ask would still not leave two reps to spare at the plan's fewest, which its later sets need, or the ask leaves four reps past them at most. */
const tooHeavy = a => { const t = a.table || 'all', best = most(a.was.rs), rm = moved(a, a.was.w) / shareFor(t, best), at = w => repsAt(t, moved(a, w) / rm); return best > 0 && best < a.plan[1] && (at(a.w) <= a.plan[2] + 4 || at(a.w + gear(a).up) < a.plan[1] + 2); };
/** The most weight on a set last time: going back to it after sets left at less is no step up. */
const topOf = a => a.was.top ?? a.was.w;
/** Whether the load moved, by more than a rounding. */
const upped = a => a.was && a.w != null && a.w > topOf(a) + EPS, cut = a => a.was && a.w != null && a.w < a.was.w - EPS;
const SMALL = a => a.gear === 'barbell' || a.gear === 'smith' || !!a.body;

/* An ask: { gear, u, plan: [sets, fewest, most], how, was: { w, rs }, w, rs, said, body, off, can, table }. `how`: an ordinary
   workout ('plain'), 'backOff', 'deload', 'light', 'back' (after `off` days away), 'hurt' (its area flagged). `rs` the reps shown in
   gray, set by set; `said` the words beside them; `can` the reps the made-up lifter has in them at that weight. */
const ASK = [
  { id: 'reps', says: 'No set is asked for more reps than the top of the plan, unless the lifter already did more', from: 'program',
    source: 'StrongLifts, Starting Strength, 5/3/1, GZCLP and Greyskull ask their number and add weight; double progression ends at the top of its range (ACSM 2009 loads by the reps the lifter set out to do). 28 and 38 reps on a light raise, V 2026-12-26.',
    wrong: a => a.rs.some(r => r > a.plan[2] && r > Math.max(a.had ?? 0, a.was ? most(a.was.rs) : 0)) && `asks ${a.rs.join(', ')} on ${a.plan[1]} to ${a.plan[2]}`,
    good: [{ gear: 'dumbbell', plan: [3, 8, 12], was: { w: 20, rs: [12, 12, 11] }, w: 20, rs: [12, 12, 12] }], bad: [{ plan: [3, 10, 15], was: { w: 10, rs: [15, 15, 15] }, w: 10, rs: [28, 28, 28] }] },
  { id: 'reps-said', says: 'No sentence sends a lifter more than 5 reps past the top of the plan, nor past 25 on a plan of 20 or fewer', from: 'program',
    source: 'A Workout Routine and Legion go 2 to 5 past before a big jump; GZCLP adds weight at 25 on one open set of 15, the highest found in any program (calculation review, 2026-12-26).',
    wrong: a => { const did = a.was ? most(a.was.rs) : 0, top = Math.max(Math.min(a.plan[2] + 5, 25), a.plan[2], did); const n = repsSaid(a.said, a.plan[0]).filter(r => r > top + 1 + EPS); return n.length > 0 && `says ${most(n)} reps on ${a.plan[1]} to ${a.plan[2]}: "${a.said}"`; },
    good: [{ gear: 'dumbbell', plan: [3, 8, 12], was: { w: 15, rs: [12, 12, 12] }, w: 15, rs: [12, 12, 12], said: '20 lb once you do 15+ reps in 3 sets.' }], bad: [{ plan: [3, 8, 12], was: { w: 10, rs: [12, 12, 12] }, w: 10, rs: [12, 12, 12], said: 'Build to 28 reps a set at 10 lb, then 15 lb.' }, { plan: [3, 10, 15], was: { w: 10, rs: [15, 15, 15] }, w: 10, rs: [15, 15, 15], said: 'Beat 114 reps over 3 sets.' }, { plan: [3, 8, 12], was: { w: 10, rs: [12, 12, 12] }, w: 10, rs: [12, 12, 12], said: '15 lb once every set reaches 28.' }] },
  { id: 'more', says: 'At the same weight, no more than a rep a set over the best of the last three workouts is asked', from: 'program', source: 'Double progression adds a rep at a time; ACSM 2009 counts one or two reps over as ready for more weight. One bad day asks for the usual again, as every program here repeats what was missed.',
    wrong: a => { if (!a.was || a.w == null || Math.abs(a.w - a.was.w) > EPS || a.how !== 'plain') return false; const last = a.was.best || a.was.rs, on = (a.start ? a.start.map(s => s[1] ?? 0) : a.rs).slice(0, last.length); const low = a.plan[1]; const sum = xs => xs.reduce((x, y) => x + y, 0); return sum(on) > sum(last.map(r => Math.max(r, low))) + last.length + EPS && `asks ${a.rs.join(', ')} after ${last.join(', ')}`; },
    good: [{ plan: [3, 8, 12], was: { w: 100, rs: [10, 9, 8] }, w: 100, rs: [10, 9, 9] }], bad: [{ plan: [3, 8, 12], was: { w: 100, rs: [8, 8, 8] }, w: 100, rs: [12, 12, 12] }] },
  { id: 'fewer', says: 'A week later at the same weight the sets ask for no fewer reps in all than they did, up to the top of the plan', from: 'judgment', source: 'Every program here repeats what was made, or adds to it. A heavy single tried between two workouts says nothing against it.',
    wrong: a => { if (a.how !== 'plain' || !a.was || a.w == null || Math.abs(a.w - a.was.w) > EPS || a.was.rs.length < a.plan[0] || a.off >= 14) return false; const rs = a.start ? a.start.map(s => s[1] ?? 0) : a.rs, sum = xs => xs.reduce((x, y) => x + y, 0); return sum(rs) < sum(a.was.rs.slice(0, rs.length).map(r => Math.min(r, a.plan[2]))) - EPS && `asks ${rs.join(', ')} after ${a.was.rs.join(', ')} at ${a.w}`; },
    good: [{ plan: [3, 5, 8], was: { w: 225, rs: [8, 7, 6] }, w: 225, rs: [8, 7, 7] }], bad: [{ plan: [3, 5, 8], was: { w: 225, rs: [8, 7, 7] }, w: 225, rs: [5, 7, 7] }] },
  { id: 'few', says: 'A step up asks for half the plan’s fewest reps at least', from: 'program', source: 'Programs start a new weight at the bottom of the range; GZCLP goes from 5s to 3s at the least before it changes the plan. Half is a judgment.',
    wrong: a => a.how === 'plain' && upped(a) && a.rs.length > 0 && Math.min(a.rs[0], ...[...String(a.said).matchAll(/(\d+) or more at first|for (\d+)\+/g)].map(m => +(m[1] || m[2]))) < a.plan[1] / 2 && `${topOf(a)} to ${a.w} for ${a.rs[0]} on ${a.plan[1]} to ${a.plan[2]}: "${a.said}"`,
    good: [{ gear: 'dumbbell', plan: [3, 8, 12], was: { w: 15, rs: [12, 12, 12] }, w: 20, rs: [6, 6, 6], said: '20 lb for 8-12 reps, 5 or more at first' }], bad: [{ gear: 'dumbbell', plan: [3, 8, 12], was: { w: 15, rs: [12, 12, 12] }, w: 20, rs: [6, 6, 6], said: '20 lb for 8-12 reps, 1 or more at first' }] },
  { id: 'up-earned', says: 'The weight goes up only when every set made the plan', from: 'program', source: 'StrongLifts, Starting Strength, GZCLP and Madcow repeat the weight after a miss; ACSM 2009 raises it once the reps are beaten.',
    wrong: a => (a.how === 'plain' || a.how === 'back') && upped(a) && least(a.was.rs) < a.plan[1] && `${a.was.w} for ${a.was.rs.join(', ')} on ${a.plan[1]} to ${a.plan[2]}, then ${a.w}`,
    good: [{ plan: [5, 5, 5], was: { w: 225, rs: [5, 5, 5, 5, 5] }, w: 230, rs: [5, 5, 5, 5, 5] }], bad: [{ plan: [5, 5, 5], was: { w: 225, rs: [5, 5, 4, 3, 3] }, w: 230, rs: [5, 5, 5, 5, 5] }] },
  { id: 'up-far', says: 'A step up is the next weight there is, or a tenth at most; up to a quarter for someone 2 or more reps past the plan, where a reps table says it still gives the plan’s fewest, within the rep a day can swing', from: 'study', source: 'ACSM 2009, 2 to 10% (doi 10.1249/MSS.0b013e3181915670); Greyskull doubles its jump for reps well past the plan. The quarter is a judgment.',
    wrong: a => { if (!upped(a)) return false; const t = a.table || 'all', did = least(a.was.rs), far = did >= a.plan[2] + 2 && repsAt(t, (moved(a, a.w) / moved(a, topOf(a))) * shareFor(t, did)) >= a.plan[1] - 1; return a.w > Math.max(topOf(a) + gear(a).up, moved(a, topOf(a)) * (far ? 1.25 : 1.1) - (a.body || 0)) + EPS && `${topOf(a)} to ${a.w}`; },
    good: [{ gear: 'dumbbell', plan: [3, 8, 12], was: { w: 15, rs: [12, 12, 12] }, w: 20, rs: [8, 8, 8] }, { gear: 'plates', plan: [3, 8, 12], was: { w: 360, rs: [12, 12, 12] }, w: 380, rs: [8, 8, 8] }], bad: [{ plan: [5, 5, 5], was: { w: 200, rs: [5, 5, 5, 5, 5] }, w: 230, rs: [5, 5, 5, 5, 5] }] },
  { id: 'up-tiny', says: 'A step up is worth loading: 2% or more on a machine or a dumbbell, to the nearest weight it has; on a bar, 5 lb or 2.5 kg at least and never under 1%', from: 'study', source: 'ACSM 2009, 2 to 10%; Starting Strength and StrongLifts add 5 lb to a bar. 5 lb on a 360 lb leg press is "laughable" (V, 2026-12-27).',
    wrong: a => upped(a) && !a.own && (SMALL(a) ? pct(moved(a, topOf(a)), moved(a, a.w)) < 1 - EPS : a.w - topOf(a) < Math.max(1, Math.round((topOf(a) * 0.02) / gear(a).up)) * gear(a).up - EPS && pct(topOf(a), a.w) < 2) && `${topOf(a)} to ${a.w}, ${pct(moved(a, topOf(a)), moved(a, a.w)).toFixed(1)}%`,
    good: [{ gear: 'barbell', plan: [5, 5, 5], was: { w: 315, rs: [5, 5, 5, 5, 5] }, w: 320, rs: [5, 5, 5, 5, 5] }, { gear: 'plates', plan: [3, 8, 12], was: { w: 360, rs: [12, 12, 12] }, w: 370, rs: [8, 8, 8] }], bad: [{ gear: 'plates', plan: [3, 8, 12], was: { w: 360, rs: [12, 12, 12] }, w: 365, rs: [8, 8, 8] }] },
  { id: 'down-cause', says: 'The weight never comes down after a workout that made the plan', from: 'program', source: 'No program found lowers a weight that was just done for its reps.',
    wrong: a => a.how === 'plain' && cut(a) && least(a.was.rs) >= a.plan[1] && `${a.was.w} for ${a.was.rs.join(', ')} on ${a.plan[1]} to ${a.plan[2]}, then ${a.w}`,
    good: [{ plan: [3, 8, 12], was: { w: 60, rs: [5, 4, 4] }, w: 55, rs: [8, 8, 8] }], bad: [{ plan: [3, 8, 12], was: { w: 60, rs: [9, 8, 8] }, w: 55, rs: [8, 8, 8] }] },
  { id: 'down-far', says: 'A step down takes off 15% at most, or one weight on the rack if that is a third or less; more only where the reps done show even that is too heavy', from: 'program', source: 'StrongLifts and Greyskull take 10% off, Starting Strength 5 to 10%, GZCLP 15%. "10% off" coming out as half, V 2026-12-26. The third, and 20% or one weight of any size after less than half the plan’s reps, are judgments. A lighter day is measured from what an ordinary day would ask.',
    wrong: a => { if (!cut(a) || a.how === 'back') return false; const from = base(a), off = 1 - moved(a, a.w) / moved(a, from), one = from - a.w <= gear(a).up + EPS, lost = most(a.was.rs) < a.plan[1] / 2; if (off <= (lost ? 0.2 : 0.15) + EPS || (one && (lost || off <= 1 / 3 + EPS)) || tooHeavy(a)) return false;
      return `${a.was.w} for ${a.was.rs.join(', ')} on ${a.plan[1]} to ${a.plan[2]}, then ${a.w}, ${Math.round(off * 100)}% off`; },
    good: [{ plan: [5, 5, 5], how: 'backOff', was: { w: 225, rs: [5, 4, 4, 3, 3] }, w: 205, rs: [5, 5, 5, 5, 5] }, { gear: 'dumbbell', plan: [3, 8, 12], was: { w: 60, rs: [2, 1, 1] }, w: 45, rs: [8, 8, 8] }], bad: [{ gear: 'dumbbell', plan: [3, 8, 12], how: 'backOff', was: { w: 10, rs: [10, 9, 9] }, w: 5, rs: [12, 12, 12] }, { gear: 'stack', plan: [3, 10, 15], how: 'deload', was: { w: 20, rs: [12, 12, 11] }, w: 10, rs: [10, 10, 10] }] },
  { id: 'percent', says: 'Where the words name a percent off, the weight beside them is about that much less', from: 'judgment', source: 'Said and done must agree: within 6 points, as weights come in steps.',
    wrong: a => { if (!a.was || a.w == null) return false; const said = [...String(a.said || '').matchAll(/(\d+)%\s(?:off|less|lighter|under|of)\b/g)].filter(m => !/\sof$/.test(m[0])).map(m => +m[1]); if (!said.length) return false; const off = (1 - moved(a, a.w) / moved(a, a.was.w)) * 100; return said.every(p => Math.abs(p - off) > 6) && `says ${said.join(', ')}% and takes ${Math.round(off)}% off, ${a.was.w} to ${a.w}: "${a.said}"`; },
    good: [{ how: 'backOff', plan: [5, 5, 5], was: { w: 225, rs: [5, 5, 4, 4, 4] }, w: 205, rs: [5, 5, 5, 5, 5], said: 'About 10% off, to build back up.' }], bad: [{ gear: 'dumbbell', how: 'backOff', plan: [3, 8, 12], was: { w: 10, rs: [10, 9, 9] }, w: 5, rs: [12, 12, 12], said: 'About 10% off, to build back up.' }] },
  { id: 'real', says: 'The weight is one a gym has: never 0, never under the bar, on the plates, the rack or the stack', from: 'equipment', source: 'What bars, plates, dumbbells and stacks are sold in (makers’ pages, calculation review 2j).',
    wrong: a => { if (a.w == null || a.own) return false; const g = gear(a), n = a.w / g.grid; return ((!a.body && a.w <= 0) || (a.gear === 'body' && a.w < 0) || (g.least && a.w < g.least - EPS && !a.small) || Math.abs(n - Math.round(n)) > 1e-3 || !Number.isFinite(a.w)) && `${a.w} ${a.u} on a ${a.gear}`; },
    good: [{ gear: 'barbell', plan: [5, 5, 5], w: 135, rs: [5] }, { gear: 'dumbbell', u: 'kg', plan: [3, 8, 12], w: 12.5, rs: [8] }], bad: [{ gear: 'dumbbell', plan: [3, 8, 12], w: 0, rs: [8] }, { gear: 'barbell', plan: [5, 5, 5], w: 40.5, rs: [5] }] },
  { id: 'back-off', says: '"Back Off" takes 5 to 15% off, or keeps the weight where no lighter one is that near', from: 'program', source: 'StrongLifts and Greyskull 10%, Starting Strength 5 to 10%, GZCLP 15%.',
    wrong: a => { if (a.how !== 'backOff' || !a.was || a.w == null) return false; const off = 1 - moved(a, a.w) / moved(a, a.was.w); return ((off < -EPS) || (off > EPS && off < 0.04) || (off <= EPS && near(a))) && `${a.was.w} to ${a.w}`; },
    good: [{ how: 'backOff', plan: [5, 5, 5], was: { w: 225, rs: [5, 5, 5, 4, 4] }, w: 205, rs: [5] }], bad: [{ how: 'backOff', plan: [5, 5, 5], was: { w: 225, rs: [5, 5, 5, 4, 4] }, w: 225, rs: [5] }, { how: 'backOff', plan: [5, 5, 5], was: { w: 225, rs: [5, 5, 5, 4, 4] }, w: 235, rs: [5] }] },
  { id: 'deload', says: 'A deload is easier: no more weight, no more reps, and a third to two thirds of the sets', from: 'study', source: 'Bell 2022: coaches cut sets by 30 to 50%, the weight kept or about 10% less (doi 10.3389/fspor.2022.1073223); Rogerson 2024.',
    wrong: a => { if (a.how !== 'deload' && a.how !== 'light') return false; const n = a.plan[0], bad = []; if (upped(a)) bad.push(`${a.was.w} to ${a.w}`); if (a.rs.length > Math.max(1, Math.ceil(n * 0.7))) bad.push(`${a.rs.length} of ${n} sets`); if (a.was && most(a.rs) > Math.max(a.plan[1], most(a.was.rs))) bad.push(`${most(a.rs)} reps after ${most(a.was.rs)}`); return bad.length > 0 && bad.join('; '); },
    good: [{ how: 'deload', plan: [4, 8, 12], was: { w: 100, rs: [10, 10, 9, 9] }, w: 90, rs: [8, 8] }], bad: [{ how: 'deload', plan: [4, 8, 12], was: { w: 100, rs: [10, 10, 9, 9] }, w: 100, rs: [10, 10, 10, 10] }] },
  { id: 'back', says: 'After 4 missed weeks or more the first workout is 5 to 25% lighter, up to half after half a year, never heavier; after under 3 weeks nothing is taken off a lift that made its plan', from: 'study', source: 'Strength mostly holds for 3 weeks and falls faster from 5 to 16 (Latella and Haff 2020, doi 10.3390/sports8070100); Starting Strength takes 5 to 10% off after 3 to 4 weeks. Between, either is right. The 25% and the half are judgments.',
    wrong: a => { if (a.how !== 'back' || !a.was || a.w == null) return false; const off = 1 - moved(a, a.w) / moved(a, a.off >= 35 ? base(a) : a.was.w); if (a.off <= 21) return off > EPS && least(a.was.rs) >= a.plan[1] && `${a.was.w} to ${a.w} after ${a.off} days`; if (a.off < 35) return false; if (off < -EPS) return `${a.was.w} to ${a.w} after ${a.off} days`; const one = a.was.w - a.w <= gear(a).up + EPS;
      return ((off > (a.off > 180 ? 0.5 : 0.25) + EPS && !one) || (off < 0.04 && near({ ...a, was: { ...a.was, w: a.w }, usual: null }))) && `${a.was.w} to ${a.w} after ${a.off} days`; },
    good: [{ how: 'back', off: 35, plan: [3, 5, 8], was: { w: 225, rs: [8, 7, 7] }, w: 205, rs: [5, 5, 5] }], bad: [{ how: 'back', off: 60, plan: [3, 5, 8], was: { w: 225, rs: [8, 7, 7] }, w: 235, rs: [5, 5, 5] }, { how: 'back', off: 14, plan: [3, 5, 8], was: { w: 225, rs: [8, 7, 7] }, w: 205, rs: [5, 5, 5] }] },
  { id: 'hurt', says: 'A lift that loads a flagged injury is never asked for more weight', from: 'judgment', source: 'Common sense, and every clinic’s first line: don’t load pain up.',
    wrong: a => a.how === 'hurt' && upped(a) && `${a.was.w} to ${a.w}`, good: [{ how: 'hurt', plan: [3, 8, 12], was: { w: 100, rs: [12, 12, 12] }, w: 100, rs: [8, 8, 8] }], bad: [{ how: 'hurt', plan: [3, 8, 12], was: { w: 100, rs: [12, 12, 12] }, w: 105, rs: [8, 8, 8] }] },
  { id: 'heavy', share: 0.08, says: 'The weight asked is one the lifter can do half the plan with: 92 times in 100', from: 'judgment', source: 'Growth is alike from 30% to 80% and more of a best single (Schoenfeld 2021, doi 10.3390/sports9020032), so a few reps short costs nothing; half the plan is a wasted workout. The 8% is a judgment: a step up is a try.',
    wrong: a => a.can != null && a.w != null && a.can < a.plan[1] / 2 && `${a.w}, where the lifter has ${a.can.toFixed(1)} reps, on ${a.plan[1]} to ${a.plan[2]}`, good: [{ plan: [3, 8, 12], w: 100, rs: [8], can: 6 }], bad: [{ plan: [3, 8, 12], w: 100, rs: [8], can: 2 }] },
  { id: 'light', share: 0.1, says: 'What is asked is work: 6 or more reps left in every set, one time in ten at most', from: 'study', source: 'Growth falls as sets end further from failure (Robinson 2024, doi 10.1007/s40279-024-02069-2); 6 is a judgment, past the 4 to 5 any study calls hard. Left out: a lifter’s first 6 workouts of a lift, a deload, a lighter day, a first day back, a lifter who does only what is shown (no log could tell; `climb` judges those), and where the next weight up gives under the plan’s fewest, or the body alone is the weight and the words say how to make it harder.',
    wrong: a => a.how === 'plain' && a.can != null && a.w != null && (a.nth ?? 99) > 6 && !a.shown && !(a.canUp < a.plan[1]) && !/To make it harder/.test(a.said) && a.can - most(a.rs) >= 6 && `${a.w} x ${most(a.rs)}, where the lifter has ${a.can.toFixed(1)}`, good: [{ plan: [3, 8, 12], w: 100, rs: [10], can: 12 }], bad: [{ plan: [3, 8, 12], w: 40, rs: [10], can: 25 }] },
  { id: 'words', says: 'No sentence reads as nonsense: no NaN, undefined, null, minus zero or "0 lb"', from: 'judgment', source: 'Common sense. "About 0 lb", V 2026-12-26.',
    wrong: a => { const m = NONSENSE.exec(String(a.said || '')); return m && `"${m[0]}" in "${a.said}"`; }, good: [{ plan: [3, 8, 12], w: 100, rs: [8], said: '100 lb for 8+ reps. | 10 lb more next.' }], bad: [{ plan: [3, 8, 12], w: 5, rs: [8], said: 'Back Off takes it to about 0 lb.' }, { plan: [3, 8, 12], w: 5, rs: [8], said: 'about 0\u00a0lb' }, { plan: [3, 8, 12], w: 5, rs: [8], said: 'NaN lb for 8+ reps' }] }
];
/** What no sentence may hold, whatever it is about. */
const NONSENSE = /\bNaN\b|\bundefined\b|\bnull\b|\bInfinity\b|\[object|(?<![\d.,])[-−]0(?![\d.])|(?<![\d.,])0\s(?:lb|kg|reps)\b/;
/** The reps a set a sentence names: "15+ reps", "once every set reaches 24", and a total over sets, read a set. */
function repsSaid(said, sets) {
  const s = String(said || ''), out = [];
  for (const m of s.matchAll(/(\d+)\+?(?:\stotal)?\sreps?(?:\s(?:over|across)\s(?:your\sfirst\s)?(\d+)\ssets)?/g)) out.push(/over|across|total/.test(m[0]) ? +m[1] / (m[2] ? +m[2] : sets) : +m[1]);
  for (const m of s.matchAll(/(?:reach(?:es)?|hits?|go for|aim for)\s(\d+)(?!\d|\.\d|\s?(?:lb|kg|s\b))/gi)) out.push(+m[1]);
  return out;
}

/** Holds a pile of asks to every limit: the ones that must always hold, and the ones that may fail a share of the time. */
const count = {};
function judge(where, list) {
  for (const l of ASK) {
    const bad = list.flatMap(a => { const w = l.wrong(a); return w ? [`${a.who}: ${w}`] : []; }), of = l.share ? list.filter(a => a.can != null).length : list.length;
    count[l.id] = (count[l.id] || 0) + (l.on ? list.filter(l.on).length : of);
    if (l.share && !of) continue;
    ok(bad.length <= of * (l.share || 0), `${where}: ${l.says} (${bad.length} of ${of} don't)`, bad.filter((_, i) => i % Math.max(1, Math.floor(bad.length / 6)) === 0).slice(0, 6));
  }
}


/* ---------- 2. next workouts ---------- */

/* In the page: what a lift is asked, as the workout shows it: the gray weight and reps of its rows and the words beside them. */
const READ = () => {
  const L = window.__ironlog, LB = 0.45359237;
  window.__sense = {
    /** Puts a log in: `more` its settings and what else it holds. */
    log(sessions, more = {}) {
      const base = (window.__base ||= JSON.parse(JSON.stringify(L.state))), { settings, exercises, ...rest } = more;
      const s = { ...JSON.parse(JSON.stringify(base)), draft: null, breaks: [], injuries: [], cardio: [], sessions, ...rest };
      Object.assign(s.settings, { rirMode: 'off' }, settings);
      L.state = L.normalize(s); L.invalidate();
    },
    /** What lift `id` is asked on `date` under `plan`, `o` the kind of day. */
    ask(id, plan, date, o = {}) {
      const { hurt, usual, ...opts } = o, ex = L.EX(id), U = L.liftU(ex) === 'kg' ? 1 : LB, n = x => (x == null ? null : Math.round((x / U) * 1000) / 1000);
      const q = L.suggest(id, plan, { before: date, ...opts }), b = L.newBlock(id, { ...plan }, { before: date, ...opts });
      const was = L.state.draft; L.state.draft = { id: 'dd', date, dayName: 'x', ex: [b], cardio: [], notes: '', ...opts };
      const rows = b.sets.map((x, i) => [n(L.effW(b, i, date)), L.greyR(b, i)]); L.state.draft = was;
      return { ...(o.usual ? { usual: n(L.suggest(id, plan, { before: o.usual }).w) } : {}), offered: !opts.backOff || q.why.k === 'back off', w: opts.backOff ? n(q.w) : (rows[0]?.[0] ?? n(q.w)), rs: rows.map(x => x[1]).filter(x => x != null), said: [q.target, q.text.replace(/^Last \([^)]*\): [^.]*\. ?/, ''), q.easier || ''].join(' | '), u: U === 1 ? 'kg' : 'lb' };
    }
  };
};
/** Lifts of every kind of equipment: the gear, the reps table, the plans lifters run on them, and weights from a first month to a strong lifter's. */
const LIFTS = [
  ['bench', 'barbell', 'bench', [[5, 5, 5], [3, 5, 5], [3, 5, 8], [3, 6, 10], [4, 8, 12]], { lb: [45, 95, 135, 185, 225, 315, 405], kg: [20, 60, 100, 140] }],
  ['backSquat', 'barbell', 'all', [[5, 5, 5], [3, 5, 5], [3, 5, 8], [3, 6, 10]], { lb: [45, 135, 225, 315, 405, 495, 585], kg: [20, 60, 100, 140, 220, 260] }],
  ['deadlift', 'barbell', 'all', [[1, 5, 5], [3, 5, 5], [3, 3, 5]], { lb: [135, 225, 315, 405, 500], kg: [60, 100, 180] }],
  ['smithSquat', 'smith', 'all', [[3, 6, 10], [4, 8, 12]], { lb: [90, 180, 270], kg: [40, 80, 120] }],
  ['legPress', 'plates', 'legpress', [[3, 6, 10], [4, 8, 12], [3, 10, 15]], { lb: [90, 180, 270, 360, 540, 900], kg: [40, 120, 200, 320] }],
  ['dbBench', 'dumbbell', 'bench', [[3, 6, 10], [4, 8, 12]], { lb: [10, 20, 35, 50, 70, 100], kg: [5, 12.5, 22.5, 40] }],
  ['dbLateral', 'dumbbell', 'flat', [[3, 10, 15], [3, 12, 15], [2, 15, 20], [5, 10, 20]], { lb: [5, 10, 15, 20, 30], kg: [2.5, 5, 7.5, 12.5] }],
  ['dbCurl', 'dumbbell', 'all', [[3, 8, 12], [3, 10, 15]], { lb: [5, 10, 15, 25, 40], kg: [5, 7.5, 12.5, 17.5] }],
  ['latPulldown', 'stack', 'all', [[4, 8, 12], [3, 10, 15]], { lb: [30, 60, 100, 150, 220], kg: [15, 40, 70, 100] }],
  ['cableLateral', 'stack', 'flat', [[3, 12, 15], [5, 10, 20]], { lb: [10, 20, 30], kg: [5, 10] }],
  ['legExt', 'stack', 'all', [[3, 10, 15], [3, 12, 15]], { lb: [30, 70, 120, 200], kg: [15, 50, 90] }],
  ['kbSwing', 'kettlebell', 'all', [[3, 10, 15], [3, 15, 20]], { lb: [35, 55, 70], kg: [16, 24, 32] }],
  ['pullup', 'body', 'all', [[3, 5, 5], [4, 5, 8], [3, 6, 10]], { lb: [0, 10, 25, 45, 90], kg: [0, 5, 20] }],
  ['pushup', 'body', 'all', [[3, 10, 15], [3, 15, 20]], { lb: [0, 25], kg: [0, 10] }],
  ['assistPullup', 'assist', 'all', [[3, 6, 10], [3, 8, 12]], { lb: [-90, -50, -20], kg: [-40, -20] }]
];
/** The ways a workout of `n` sets on `lo` to `hi` goes, from far too heavy to far too light. */
const WAYS = (n, lo, hi) => { const run = r => Array.from({ length: n }, () => Math.max(1, r)), fade = r => Array.from({ length: n }, (_, i) => Math.max(1, r - i)); return { 'top': run(hi), 'top then fading': fade(hi), 'middle': fade(Math.round((lo + hi) / 2)), 'bottom': run(lo), 'one rep short': [...run(lo).slice(1), Math.max(1, lo - 1)], 'short': fade(lo - 1), 'far short': run(Math.round(lo / 3)), 'two past': run(hi + 2), 'far past': run(hi + 8) }; };


/* ---------- 3. weeks of training ---------- */

/* Each lift: its gear, reps table and an intermediate's best single in pounds (one dumbbell's, where it is held in each hand), or, for a
   lift the body is part of, the share of it moved and the best as a multiple of that. Rounded from strength-standard sites; an
   assumption, and no check rests on one number: the levels run from two thirds to 1.9 times it. */
const RM = {
  bench: ['barbell', 'bench', 165], incBench: ['barbell', 'bench', 140], ohp: ['barbell', 'all', 105], backSquat: ['barbell', 'all', 225], deadlift: ['barbell', 'all', 285], rdl: ['barbell', 'all', 225], bbRow: ['barbell', 'all', 150], hipThrust: ['barbell', 'all', 290],
  legPress: ['plates', 'legpress', 400], hackSquat: ['plates', 'all', 270], standCalf: ['stack', 'all', 220], seatedCalf: ['plates', 'all', 130],
  machPress: ['stack', 'bench', 160], machShoulder: ['stack', 'all', 120], machRow: ['stack', 'all', 150], latPulldown: ['stack', 'all', 140], cableRow: ['stack', 'all', 140], seatedCurl: ['stack', 'all', 100], lyingCurl: ['stack', 'all', 90], legExt: ['stack', 'all', 130], pecDeck: ['stack', 'all', 130], reversePecDeck: ['stack', 'all', 90],
  cableFly: ['stack', 'all', 45], cableLateral: ['stack', 'flat', 24], pressdown: ['stack', 'all', 75], ohCableExt: ['stack', 'all', 60], facePull: ['stack', 'all', 60], cableCrunch: ['stack', 'all', 110], bayesianCurl: ['stack', 'all', 32],
  incDb: ['dumbbell', 'bench', 60], dbBench: ['dumbbell', 'bench', 65], seatedDbPress: ['dumbbell', 'all', 50], dbRow: ['dumbbell', 'all', 75], csDbRow: ['dumbbell', 'all', 55], dbRdl: ['dumbbell', 'all', 70], goblet: ['dumbbell', 'all', 80], revLunge: ['dumbbell', 'all', 45], bss: ['dumbbell', 'all', 40], slRdl: ['dumbbell', 'all', 45], slCalf: ['dumbbell', 'all', 50], dbPullover: ['dumbbell', 'all', 60], dbLateral: ['dumbbell', 'flat', 22], dbRearFly: ['dumbbell', 'flat', 20], dbCurl: ['dumbbell', 'all', 32], inclineCurl: ['dumbbell', 'all', 27], hammer: ['dumbbell', 'all', 37], ohDbExt: ['dumbbell', 'all', 50],
  pullup: ['body', 'all', 1.32, 1], dips: ['body', 'all', 1.42, 1], hangingLegRaise: ['body', 'all', 1.6, 0.35], reverseCrunch: ['body', 'all', 1.7, 0.35]
};
const LEVEL = { 'new lifter': 0.66, intermediate: 1, experienced: 1.4, advanced: 1.9 };
/** True gain a week at the start of the log, slowing as weeks go by (an assumption: about 25%, 10%, 3.5% and 1% in a first year). */
const RATE = { 'new lifter': 0.007, intermediate: 0.0025, experienced: 0.0008, advanced: 0.0002 };

/* In the page: trains one lifter week after week, each workout as the app asks it, and reads what the app says now and then.
   `o`: lv, plan (a ready-made one), weeks, seed, does ('sensible': up to the top of the range with a rep or two left; 'as shown': the gray
   reps and no more; 'all out': to failure on every set), rate (muscle: gain a week, `all` for the rest), start (share of the weight that
   suits), miss (share of workouts missed), gone ([week, weeks]), scale (pounds a week), weigh (every how many weeks), hurt ([week, muscle]),
   deload ([weeks]), read (weeks after which the app's pages are read). */
const LIFE = ([TABLE, FN, RM, LEVEL, RATE, UP]) => {
  const L = window.__ironlog, LB = 0.45359237, repsAt = new Function('TABLE', `return ${FN}`)(TABLE);
  const rng = seed => { let a = seed >>> 0; const f = () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; f.n = () => { let u = 0; while (!u) u = f(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * f()); }; return f; };
  const add = (d, k) => new Date(Date.parse(d + 'T12:00:00Z') + k * 864e5).toISOString().slice(0, 10);
  const base = JSON.parse(JSON.stringify(L.state));
  window.__life = o => {
    const r = rng(o.seed * 7919 + 13), U = o.unit === 'kg' ? 1 : LB, n = x => (x == null ? null : Math.round((x / U) * 1000) / 1000), R = { ...L.routineFromTemplate(o.plan), id: 'R' };
    R.days = R.days.map((d, i) => ({ ...d, id: 'd' + i })); if (R.schedule === 'cycle' && R.days.length !== 7) R.days = [0, 1, 2, 3, 4, 5, 6].map(i => (i === 0 || i === 2 || i === 4 ? { ...R.days[(i / 2) % 2 === 0 ? 0 : 2], id: 'd' + i } : { ...R.days[1], id: 'd' + i })); R.schedule = 'weekly'; for (const d of R.days) d.items = d.items.filter(p => RM[p.exId]);
    const start = '2025-06-02', s = JSON.parse(JSON.stringify(base)); Object.assign(s, { draft: null, sessions: [], breaks: [], injuries: [], cardio: [], measurements: [], bodyweights: [], routines: [R], activeRoutineId: 'R' }); Object.assign(s.settings, { rirMode: 'off', unit: o.unit || 'lb', onboarded: true, ...(o.settings || {}) });
    window.__setClock(start + 'T18:00:00'); L.state = L.normalize(s); L.invalidate();
    const body0 = 180, T = {}, asks = [], pages = [], words = [], lifts = [...new Set(R.days.flatMap(d => d.items.map(p => p.exId)))], S = L.state;
    for (const id of lifts) { const [gear, table, rm, share = 0] = RM[id], up = UP[gear][o.unit || 'lb']; T[id] = { id, gear, table, share, up, m: L.EX(id).primary, rm: (share ? rm * share * body0 : rm) * (share ? 1 + (LEVEL[o.lv] - 1) * 0.4 : LEVEL[o.lv]) * (0.92 + r() * 0.16), own: Math.exp(r.n() * 0.12), n: 0, line: [], day: [] }; }
    const lb = kg => kg / LB, weight = w => body0 + (o.scale || 0) * w;
    for (let w = 0; w < o.weeks; w++) {
      for (const id in T) { const q = T[id], g = (o.rate && (o.rate[q.m] ?? o.rate.all)) ?? RATE[o.lv]; q.rm *= 1 + g / (1 + w / 52); q.line.push(q.rm); }
      const ws = add(start, 7 * w), away = o.gone && w >= o.gone[0] && w < o.gone[0] + o.gone[1];
      if (o.weigh && w % o.weigh === 0 && !away) S.bodyweights.push({ id: 'b' + w, date: ws, kg: Math.round((weight(w) + r.n() * 0.8) * LB * 10) / 10, demo: false });
      if (o.hurt && o.hurt[0] === w) S.injuries.push({ id: 'i' + w, m: o.hurt[1], note: '', date: ws });
      if (o.deload && o.deload.includes(w)) (S.breaks ||= []).push({ id: 'k' + w, k: 'deload', from: ws, to: add(ws, 6) });
      if (o.gone && w === o.gone[0] + o.gone[1]) for (const id in T) T[id].back = 0.98 ** Math.min(12, Math.max(0, o.gone[1] - 2)), T[id].rm *= T[id].back;
      for (let d = 0; d < 7; d++) {
        const day = R.days[d], date = add(ws, d); if (!day || day.rest || away || r() < (o.miss || 0)) continue;
        window.__setClock(date + 'T18:00:00'); L.invalidate(); const mood = r.n() * 0.012, ex = [];
        const easy = L.deloadDay ? L.deloadDay(date) : !!(o.deload && o.deload.includes(w));
        for (const it of day.items) {
          const q = T[it.exId], plan = { sets: +it.sets, repMin: +it.repMin, repMax: +it.repMax, rir: it.rir ?? 1, rest: it.rest }, lo = plan.repMin, hi = plan.repMax, now = q.rm * (1 + mood + r.n() * 0.02);
          const can = (kg, i) => repsAt(q.table, (q.share * weight(w) + lb(kg)) / now, q.own) * (1 - 0.06 * i), b = L.newBlock(it.exId, plan, { before: date, ...(easy ? { deload: true } : {}) });
          const was = S.draft; S.draft = { id: 'dd', date, dayName: 'x', ex: [b], cardio: [], notes: '' };
          const start0 = b.sets.map((_, i) => [n(L.effW(b, i, date)), L.greyR(b, i)]), sets = [], shown = [], prs = []; let had = q.had || 0; let first = L.effW(b, 0, date), own = false, sug = null;
          if (first == null) { own = true; if (q.share) first = 0; else { let x = q.gear === 'barbell' ? (o.unit === 'kg' ? 20 : 45) : q.up; while (can((x + q.up) * U, 0) - 2 >= lo + (hi - lo) / 3) x += q.up; x = Math.max(q.gear === 'barbell' ? (o.unit === 'kg' ? 20 : 45) : q.up, Math.round((x * (o.start || 1)) / q.up) * q.up); first = x * U; } }
          else { const g = L.suggest(it.exId, plan, { before: date, ...(easy ? { deload: true } : {}) }); sug = [g.target, g.text.replace(/^Last \([^)]*\): [^.]*\. ?/, ''), g.easier || ''].join(' | '); }
          b.sets.forEach((row, i) => {
            const kg = own && i === 0 ? first : (L.effW(b, i, date) ?? first), gray = L.greyR(b, i), left = can(kg, i), spare = o.does === 'all out' ? 0 : 1.5;
            shown.push({ w: n(kg), r: gray, can: Math.round(left * 10) / 10, more: Math.round(can(kg + q.up * U, i) * 10) / 10, less: Math.round(can(kg - q.up * U, i) * 10) / 10 });
            const top = o.does === 'as shown' && gray ? gray : hi === lo ? (o.does === 'all out' ? 99 : hi) : o.does === 'all out' ? 99 : hi, did = Math.max(0, Math.min(top, Math.floor(left - spare + r.n() * 0.4 + 0.25)));
            Object.assign(row, { w: kg, u: o.unit || 'lb', r: did, rir: null, done: true }); had = shown[i].r != null && shown[i].r > hi && shown[i].r > had ? had : Math.max(had, did); q.had = Math.max(q.had || 0, did); if (did) sets.push({ w: kg, u: o.unit || 'lb', r: did, rir: null, warm: false, drop: false, sg: [own ? null : kg, gray] }), prs.push(L.livePR(it.exId, sets[sets.length - 1], date, sets.slice(0, -1)));
            if (i < b.sets.length - 1) { const nx = L.nextSets(b, i, L.lastRFor(b, i)); if (nx) b.adj = nx; }
          });
          const goal = L.goalOf(b); S.draft = was; if (!sets.length) continue;
          q.stay = !easy && first > (q.most ?? -1e9) + 1e-6 ? 0 : (q.stay || 0) + 1; q.most = Math.max(q.most ?? -1e9, easy ? -1e9 : first);
          /* A run at weights already done: it counts only while the lifter makes every rep shown and could do the next new weight for the plan. */
          if (own || easy || shown.some((x, i) => x.r != null && b.sets[i].r < x.r) || can(first < q.most - 1e-6 ? q.most : q.most + q.up * U, 0) < lo + 1) q.stay = 0; q.long = Math.max(q.long || 0, q.stay); q.room = hi - lo; if (q.long === q.stay) q.told = q.share > 0 && /To make it harder/.test(sug || '');
          const est = Math.max(...sets.map(x => (q.share ? q.share * weight(w) + lb(x.w) : lb(x.w)) * (1 + Math.min(x.r, 15) / 30))); q.e0 ??= est; q.e1 = Math.max(q.e1 || 0, est);
          const gone = q.last ? Math.round((Date.parse(date) - Date.parse(q.last.date)) / 864e5) : 0, kind = easy ? 'deload' : o.hurt && w >= o.hurt[0] && L.EX(it.exId).primary === o.hurt[1] ? 'hurt' : gone >= 28 || (o.gone && q.lastW != null && q.lastW < o.gone[0] && w >= o.gone[0] && o.gone[1] > 1) ? 'back' : 'plain';
          if (!own) asks.push({ id: it.exId, wk: w, gear: q.gear, table: q.table, u: o.unit || 'lb', plan: [plan.sets, lo, hi], how: kind, off: q.last ? gone : null, shown: o.does === 'as shown', had, prs: prs.filter(x => x).length, start: start0, was: q.last && { w: q.last.w, rs: q.last.rs, top: q.last.top, best: (q.hist || []).filter(x => Math.abs(x.w - q.last.w) < 1e-6).map(x => x.rs).sort((x, y) => y.reduce((a, c) => a + c, 0) - x.reduce((a, c) => a + c, 0))[0] }, w: shown[0].w, rs: shown.map(x => x.r).filter(x => x != null), can: shown[0].can, canUp: shown[0].more, canLess: shown[0].less, nth: q.n, said: sug, sets: shown.map((x, i) => [x.w, x.r, b.sets[i].r, x.can]), ...(q.share ? { body: (q.share * weight(w) * LB) / U } : {}) });
          const at = [...new Set(sets.map(x => n(x.w)))].sort((x, y) => sets.filter(z => n(z.w) === y).length - sets.filter(z => n(z.w) === x).length || y - x)[0]; if (kind !== 'deload' && kind !== 'hurt') q.last = { date, w: at, top: Math.max(...sets.map(x => n(x.w))), rs: sets.filter(x => n(x.w) === at).map(x => x.r) }, (q.hist ||= []).push(q.last), q.hist.splice(0, q.hist.length - 3); q.lastW = w; q.n++; q.day.push([w, now]);
          ex.push({ exId: it.exId, note: '', ps: plan.sets, rr: [lo, hi], sets, ...(goal ? { goal } : {}) });
        }
        S.sessions.push({ id: `s${w}_${d}`, date, t: Date.parse(date + 'T18:00:00Z'), dayIdx: d, dayId: 'd' + d, dayName: day.name, routineId: 'R', notes: '', free: false, pw: R.days.filter(x => !x.rest).length, durMin: 60, ex, ...(easy ? { deload: true } : {}) }); L.invalidate();
      }
      if ((o.read || []).includes(w + 1)) {
        window.__setClock(add(ws, 6) + 'T20:00:00'); L.invalidate(); const I = L.IDX(), c = L.coach(), text = {};
        for (const tab of ['today', 'program', 'dash']) { Object.assign(L.ui, { tab, pages: [], modal: null }); L.render(); text[tab] = document.querySelector('#view').innerText.replace(/\s*\n\s*/g, ' | ').trim(); }
        const focus = document.querySelector('#dashSummary'), gain = q => { const a = q.line[Math.max(0, w - 11)], z = q.line[w]; return (z / a - 1) * 100; };
        const muscles = {}; for (const q of Object.values(T)) (muscles[q.m] ||= []).push(gain(q)); for (const m in muscles) muscles[m] = muscles[m].reduce((a, b) => a + b) / muscles[m].length;
        const four = add(ws, -21), up = L.rewards().earned.filter(e => e.kind === 'up').map(e => ({ id: e.exId, n: e.n, true: (Math.max(...T[e.exId].line) / T[e.exId].line[0] - 1) * 100, logged: (T[e.exId].e1 / T[e.exId].e0 - 1) * 100 }));
        const raise = c.raise ? { m: c.raise.m, to: c.raise.to, from: (L.targetNow(c.raise.m) || {}).lo } : null;
        pages.push({ wk: w + 1, head: c.head, coach: c.said, focus: focus ? focus.innerText.replace(/\s*\n\s*/g, ' | ').trim() : '', act: c.act, raise, named: L.weakSpots().map(x => ({ m: x.m, word: x.word })), muscles, of: c.act && (c.act.m || (c.act.ex && T[c.act.ex] && T[c.act.ex].m)) || null, ex: (c.act && c.act.ex) || null, words: Object.fromEntries(Object.entries(I.exStats).map(([k, v]) => [k, v.trend.word])), lifts: Object.fromEntries(Object.values(T).map(q => [q.id, gain(q)])), scores: Object.fromEntries(I.scores.filter(x => !x.indirect).map(x => [x.m, x.word])), offer: L.lighterOffer(), prs: I.prs.filter(p => p.big && p.date >= four).length, done: S.sessions.filter(x => x.date >= four).reduce((a, x) => a + x.ex.length, 0), up, text, reach: L.withinReach().map(x => ({ id: x.id, last: [n(x.last.w), x.last.r], to: [n(x.to.w), x.to.r] })) });
      }
    }
    return { asks, pages, stays: Object.values(T).map(q => ({ id: q.id, long: q.long || 0, told: !!q.told, room: q.room, most: q.most == null ? null : n(q.most) })) };
  };
};
const I = { lv: 'intermediate', plan: 'ul4', weeks: 32, does: 'sensible' }, N = { ...I, lv: 'new lifter', plan: 'full3' }, E = { ...I, lv: 'experienced' }, all = [8, 12, 16, 20, 26, 32];
const WHO = {
  'new lifter': { ...N }, 'new lifter, kg': { ...N, unit: 'kg' }, 'new lifter, dumbbells': { ...N, plan: 'db3' }, 'new lifter, 5x5': { ...N, plan: 'str5' }, 'new lifter, light start, as shown': { ...N, does: 'as shown', start: 0.6 },
  'intermediate': { ...I }, 'intermediate, as shown': { ...I, does: 'as shown' }, 'intermediate, all out': { ...I, does: 'all out' }, 'intermediate, 5x5 as shown': { ...I, plan: 'str5', does: 'as shown' }, 'intermediate, 3 days, kg': { ...I, plan: 'full3t', unit: 'kg' }, 'intermediate, 6 days': { ...I, plan: 'ppl6' }, 'intermediate, dumbbells, as shown': { ...I, plan: 'db3', does: 'as shown' }, 'intermediate, start too heavy': { ...I, start: 1.25 }, 'intermediate, start too light': { ...I, start: 0.6 },
  'experienced': { ...E }, 'experienced, 5 days, all out': { ...E, plan: 'split5', does: 'all out' }, 'experienced, 5x5': { ...E, plan: 'str5' }, 'advanced': { ...E, lv: 'advanced' }, 'advanced, 6 days, kg': { ...E, lv: 'advanced', plan: 'ppl6', unit: 'kg' },
  'losing a pound a week, holding': { ...I, scale: -1, weigh: 1, rate: { all: 0 } }, 'losing a pound a week, never weighed': { ...I, scale: -1, rate: { all: 0 } }, 'gaining half a pound a week': { ...I, scale: 0.5, weigh: 1 }, 'gaining, never weighed': { ...I, scale: 0.5 },
  'misses a third of workouts': { ...I, miss: 0.35 }, '2 weeks away': { ...I, gone: [14, 2] }, '6 weeks away': { ...I, gone: [14, 6] }, '15 weeks away': { ...I, gone: [10, 15] }, 'a shoulder hurt': { ...I, hurt: [14, 'sideDelts'] }, 'a deload every 6 weeks': { ...I, deload: [6, 13, 20, 27] },
  'biceps stand still': { ...I, rate: { all: 0.004, biceps: 0 } }, 'nothing gains': { ...I, rate: { all: 0 } }, 'two muscles fall': { ...I, rate: { all: 0.002, chest: -0.008, triceps: -0.008 } }, 'everything falls': { ...I, rate: { all: -0.006 } }
};
Object.values(WHO).forEach((o, i) => Object.assign(o, { seed: i + 1, read: all }));

/* ---------- 4. what real programs ask next ---------- */

/* Each: the lift and its gear, the plan, the workouts done (oldest first, a week apart, the last a week ago or `ago` days), and the
   weights a program or a coach would ask next, least and most. Reps are never past the plan's top. */
const PROGRAMS = [
  ['StrongLifts 5x5: every rep made, 5 lb more', 'backSquat', [5, 5, 5], [[225, 5, 5, 5, 5, 5]], [230, 235]],
  ['StrongLifts 5x5 in kilograms: 2.5 kg more', 'bench', [5, 5, 5], [[100, 5, 5, 5, 5, 5]], [102.5, 105], { u: 'kg' }],
  ['StrongLifts 5x5: a set missed, the same weight', 'bench', [5, 5, 5], [[185, 5, 5, 4, 4, 3]], [185, 185]],
  ['StrongLifts 5x5: missed twice, the same weight', 'bench', [5, 5, 5], [[185, 5, 5, 4, 4, 3], [185, 5, 5, 4, 4, 3]], [185, 185]],
  ['StrongLifts 5x5: missed three times, about 10% off', 'bench', [5, 5, 5], [[185, 5, 5, 4, 4, 3], [185, 5, 5, 4, 4, 3], [185, 5, 5, 4, 4, 3]], [160, 175]],
  ['Starting Strength press, 3x5: 2.5 to 5 lb more', 'ohp', [3, 5, 5], [[95, 5, 5, 5]], [97.5, 100]],
  ['Starting Strength deadlift, one set of 5: 5 to 10 lb more', 'deadlift', [1, 5, 5], [[315, 5]], [320, 325]],
  ['the empty bar pressed for its reps three workouts running: 5 lb more (StrongLifts adds it at once; it is 11%, past the 10% of ACSM 2009, so a rep or two more first is right too)', 'ohp', [3, 5, 5], [[45, 5, 5, 5], [45, 5, 5, 5], [45, 5, 5, 5]], [47.5, 50]],
  ['GZCLP second lift, 3x10: 5 to 10 lb more', 'backSquat', [3, 10, 10], [[150, 10, 10, 10]], [155, 160]],
  ['Greyskull, 3x5 at a stall: about 10% off', 'bench', [3, 5, 5], [[155, 4, 4, 3], [155, 4, 4, 3], [155, 4, 4, 3]], [135, 145]],
  ['double progression: every set at the top, the next dumbbell', 'dbBench', [3, 8, 12], [[50, 12, 12, 12]], [55, 55]],
  ['double progression: not every set at the top, the same dumbbell', 'dbBench', [3, 8, 12], [[50, 12, 11, 10]], [50, 50]],
  ['double progression on a 360 lb leg press: a plate change worth making', 'legPress', [3, 8, 12], [[360, 12, 12, 12]], [370, 400]],
  ['double progression on a machine: the next pin', 'latPulldown', [3, 8, 12], [[120, 12, 12, 12]], [125, 130]],
  ['a 5 lb raise at the top three workouts in a row: the next dumbbell', 'dbLateral', [3, 10, 15], [[5, 15, 15, 15], [5, 15, 15, 15], [5, 15, 15, 15]], [7.5, 10]],
  ['a 10 lb cable raise at the top: the same or the next pin, never 28 reps', 'cableLateral', [3, 12, 15], [[10, 15, 15, 15]], [10, 20]],
  ['a 10 lb curl too heavy three times: that dumbbell or the next one down', 'dbCurl', [3, 8, 12], [[10, 5, 4, 4], [10, 5, 4, 4], [10, 5, 4, 4]], [5, 10]],
  ['pull-ups at the top of 6 to 10: the body, or 10 lb on a belt at most', 'pullup', [3, 6, 10], [[0, 10, 10, 10]], [0, 10]],
  ['help on a pull-up machine: 5 to 10 lb less of it', 'assistPullup', [3, 8, 12], [[-50, 12, 12, 12]], [-45, -40]],
  ['back after 6 weeks: 5 to 15% lighter', 'backSquat', [3, 5, 5], [[225, 5, 5, 5]], [190, 215], { ago: 42 }],
  ['the first workout back made easily, 8s on 5 to 8: most of the way up again', 'backSquat', [3, 5, 8], [[225, 7, 7, 7], [225, 8, 8, 8], [null, 42], [205, 8, 8, 8]], [215, 230]]
];
/* Holds: seconds in place of reps. */
const HOLDS = [['plank', [3, 30, 60], [60, 60, 60], [45, 75]], ['plank', [3, 30, 60], [45, 45, 40], [40, 60]], ['deadHang', [3, 20, 45], [30, 25, 25], [25, 45]], ['wallSit', [2, 30, 90], [90, 90], [60, 105]]];
/** The muscles every ready-made plan for the whole body must train each week, by whichever of their lifts. */
const BIG = ['chest', 'quads', 'hamstrings'], BACK = ['lats', 'upperBack'];


/* Logs as other apps export them, one lift a line, oldest workout first, each set [weight, reps]; and what a coach would take for the
   next workout: the sets, the weight and the reps of its first set, from to. Someone who did 5s, 8s or 3s every time is asked
   for them again with a step more (StrongLifts, Starting Strength, Madcow), one who climbs from 8 to 12 climbs on until the
   12s are done (double progression, ACSM 2009), and one odd day, a single or a light one, is no plan (judgment). */
const row = (w, ...rs) => rs.map(r => [w, r]), SQ = 'Squat (Barbell)', BP = 'Bench Press (Barbell)';
const BROUGHT = [
  ['5 x 5, 5 lb more each time', SQ, [205, 210, 215, 220, 225].map(w => row(w, 5, 5, 5, 5, 5)), 5, [230, 235], [5, 5]],
  ['8 to 12, one workout after a step up', BP, [row(100, 8, 8, 8), row(100, 9, 9, 8), row(100, 10, 10, 9), row(100, 11, 10, 10), row(100, 12, 11, 11), row(100, 12, 12, 12), row(105, 8, 8, 8)], 3, [105, 105], [8, 9]],
  ['8 to 12, halfway up', BP, [row(100, 8, 8, 8), row(100, 10, 10, 9), row(100, 12, 12, 12), row(105, 8, 8, 8), row(105, 10, 9, 9)], 3, [105, 105], [10, 11]],
  ['curls of 6 to 10, just up', 'Bicep Curl (Dumbbell)', [row(25, 6, 6, 6), row(25, 8, 7, 7), row(25, 10, 9, 8), row(25, 10, 10, 10), row(30, 6, 6, 6)], 3, [30, 30], [6, 7]],
  ['falling from 8 to 5 at one weight', SQ, [row(225, 8, 8, 8), row(225, 8, 7, 7), row(225, 7, 7, 6), row(225, 6, 6, 6), row(225, 5, 5, 5)], 3, [200, 225], [5, 8]],
  ['8s, and one bad day', SQ, [row(225, 8, 8, 8), row(225, 8, 8, 8), row(225, 8, 8, 8), row(225, 5, 5, 5)], 3, [215, 225], [5, 8]],
  ['heavier for fewer each time', SQ, [row(185, 8, 8, 8), row(195, 8, 8, 8), row(205, 7, 7, 7), row(215, 6, 6, 6), row(225, 5, 5, 5)], 3, [220, 230], [5, 6]],
  ['5s, then one heavy single', BP, [row(215, 5, 5, 5), row(220, 5, 5, 5), row(225, 5, 5, 5), row(265, 1)], 3, [225, 235], [5, 5]],
  ['5s, then one heavy double', BP, [row(215, 5, 5, 5), row(220, 5, 5, 5), row(225, 5, 5, 5), row(250, 2)], 3, [225, 235], [5, 5]],
  ['8s, then one heavy 4', BP, [row(205, 8, 8, 8), row(205, 8, 8, 8), row(215, 8, 8, 8), row(225, 8, 8, 8), row(255, 4)], 3, [225, 235], [8, 8]],
  ['5s, a miss, then a single', BP, [row(215, 5, 5, 5), row(220, 5, 5, 5), row(225, 5, 5, 5), row(230, 4, 3, 3), row(265, 1)], 3, [210, 230], [5, 5]],
  ['5s, a miss, then a single missed', BP, [row(215, 5, 5, 5), row(220, 5, 5, 5), row(225, 5, 5, 5), row(230, 4, 3, 3), row(275, 0)], 3, [210, 230], [5, 5]],
  ['5s, the last ones missed', BP, [row(215, 5, 5, 5), row(220, 5, 5, 5), row(225, 5, 5, 5), row(230, 5, 4, 3)], 3, [225, 230], [5, 5]],
  ['5s, then one set and home', BP, [row(215, 5, 5, 5), row(220, 5, 5, 5), row(225, 5, 5, 5), row(230, 3)], 3, [210, 230], [5, 5]],
  ['8s, a single in between', BP, [row(205, 8, 8, 8), row(205, 8, 8, 8), row(255, 1), row(210, 8, 8, 8)], 3, [210, 215], [8, 8]],
  ['8s, the last day light', BP, [row(205, 8, 8, 8), row(210, 8, 8, 8), row(215, 8, 8, 8), row(135, 8, 8, 8)], 3, [215, 225], [8, 8]],
  ['triples going up', SQ, [275, 280, 285, 290, 295].map(w => row(w, 3, 3, 3)), 3, [300, 305], [3, 3]],
  ['one set of 20', SQ, [185, 190, 195, 200].map(w => row(w, 20)), 1, [205, 210], [15, 20]],
  ['raises of 12 to 15, a step up too big', 'Lateral Raise (Dumbbell)', [row(15, 12, 12, 12), row(15, 13, 12, 12), row(15, 15, 14, 13), row(15, 15, 15, 15), row(20, 10, 9, 8)], 3, [15, 20], [10, 15]],
  ['pull-ups, fewer each set', 'Pull Up', [row(0, 8, 7, 6), row(0, 9, 7, 6), row(0, 9, 8, 7), row(0, 10, 8, 7)], 3, [0, 0], [10, 11]],
  ['3 x 5 after warm-ups nobody marked', SQ, [205, 210, 215, 220, 225].map(w => [[135, 5], [w - 40, 3], [w - 20, 1], ...row(w, 5, 5, 5)]), 3, [230, 235], [5, 5]],
  ['3 x 8 after a set of 10 and one of 5', BP, [155, 160, 165, 170].map(w => [[95, 10], [w - 30, 5], ...row(w, 8, 8, 8)]), 3, [175, 180], [8, 8]],
  ['3 x 8, a little more each set', BP, [205, 210, 215].map(w => [[w - 40, 8], [w - 20, 8], [w, 8]]), 3, [195, 220], [8, 8]],
  ['a pyramid up', BP, [185, 190, 195].map(w => [[135, 12], [155, 10], [175, 8], [w, 6]]), 4, [155, 200], [6, 12]]
];

(async () => {
  if (run(1)) {
    for (const l of ASK) {
      ok(l.source && ['study', 'program', 'equipment', 'judgment'].includes(l.from), `1. ${l.id}: says where it comes from (${l.from})`, l.source);
      ok(l.good.every(a => !l.wrong(full(a))) && l.bad.every(a => l.wrong(full(a))), `1. ${l.id}: accepts ${l.good.length} it must and refuses ${l.bad.length} it must`, [l.good.map(a => l.wrong(full(a))), l.bad.map(a => l.wrong(full(a)))]);
      const others = ASK.flatMap(o => o.good.filter(a => l.wrong(full(a))).map(a => [o.id, l.wrong(full(a))]));
      ok(!others.length, `1. ${l.id}: accepts every other limit's right advice too`, others);
    }
  }
  if (run(2)) {
    /** A heavy set of half the reps tried on its own three days ago: about an eighth more, on the weights the gym has. */
    const tryAt = (g, u, w) => { const by = GEAR[g][u].up; return w + Math.max(1, Math.round((w * 0.125) / by)) * by; };
    const DAYS = [['plain', {}, 7], ['backOff', { backOff: true }, 7], ['deload', { deload: true }, 7], ['back', {}, 14], ['back', {}, 35], ['back', {}, 84], ['back', {}, 270], ['hurt', {}, 7]];
    const mine = LIFTS.flatMap(([id, g, table, plans, at]) => ['lb', 'kg'].flatMap(u => at[u].flatMap(w => plans.flatMap(plan => Object.entries(WAYS(...plan)).flatMap(([way, rs]) => [...DAYS, ...(['top', 'middle', 'bottom'].includes(way) && w > 0 && plan[0] > 1 ? [['plain', {}, 7, tryAt(g, u, w)]] : [])].map(([how, o, off, tried]) => ({ id, gear: g, table, u, plan, was: { w, rs }, how, o, off, way, tried }))))))), got = [];
    const errors = await atOnce(TODAY + 'T10:00:00', READ, null, Array.from({ length: Math.ceil(mine.length / 500) }, (_, k) => k), async (P, k) => { got[k] = await P.page.evaluate(([cs, T, BODY]) => cs.map(c => {
      const U = c.u === 'kg' ? 1 : 0.45359237, S = window.__sense, [n, lo, hi] = c.plan, plan = { sets: n, repMin: lo, repMax: hi, rir: 1, rest: 120 }, L = window.__ironlog;
      const day = k => ({ id: 'k' + k, date: new Date(Date.parse(T + 'T12:00:00Z') - (c.off + k * 7) * 864e5).toISOString().slice(0, 10), dayIdx: 0, dayId: 'A', dayName: 'x', routineId: 'R1', notes: '', ex: [{ exId: c.id, rr: [lo, hi], ps: n, sets: c.was.rs.map(r => ({ w: c.was.w * U, u: c.u, r, rir: null, warm: false, drop: false })) }] });
      const m = L.EX(c.id).primary;
      const one = c.tried && { ...day(0), id: 'try', date: new Date(Date.parse(T + 'T12:00:00Z') - 3 * 864e5).toISOString().slice(0, 10), dayIdx: null, dayId: null, ex: [{ exId: c.id, rr: [lo, hi], ps: n, sets: [{ w: c.tried * U, u: c.u, r: Math.max(1, Math.round(lo / 2)), rir: null, warm: false, drop: false }] }] };
      S.log(one ? [day(0), one] : [day(0)], { settings: { unit: c.u }, bodyweights: [{ id: 'bw', date: '2026-01-01', kg: BODY * 0.45359237 }], ...(c.how === 'hurt' ? { injuries: [{ id: 'i', m, note: '', date: day(0).date }] } : {}) });
      return S.ask(c.id, plan, T, { ...c.o, ...(c.how === 'plain' ? {} : { usual: new Date(Date.parse(day(0).date + 'T12:00:00Z') + 7 * 864e5).toISOString().slice(0, 10) }) });
    }), [mine.slice(k * 500, k * 500 + 500), TODAY, BODY]); });
    const asked = got.flat(), list = mine.map((c, i) => ({ ...c, ...asked[i], ...(c.how === 'backOff' && !asked[i].offered ? { skip: true } : {}), ...(c.gear === 'body' || c.gear === 'assist' ? { body: (c.u === 'kg' ? BODY * LB : BODY) * (c.id === 'pushup' ? 0.64 : 1) } : {}), who: `${c.id} ${c.plan[0]}x${c.plan[1]}-${c.plan[2]}, ${c.how}${c.how === 'back' ? ' ' + c.off : ''}, last ${c.was.w} ${c.u} x ${c.was.rs.join(',')}${c.tried ? `, then one set at ${c.tried}` : ''}` })).filter(a => !a.skip);
    judge(`2. ${list.length} next workouts`, list);
    if (process.env.SENSE_OUT) require('fs').writeFileSync(process.env.SENSE_OUT, JSON.stringify(list));
    ok(!errors.length, '2. no page error', errors.slice(0, 3));
  }
  if (run(3)) {
    const UP = Object.fromEntries(Object.entries(GEAR).map(([k, g]) => [k, { lb: g.lb.up, kg: g.kg.up }])), R = Object.fromEntries(Object.keys(WHO).map(who => [who, null])), errors = await atOnce('2025-06-02T18:00:00', LIFE, [TABLE, repsAt.toString(), RM, LEVEL, RATE, UP], Object.entries(WHO), async (P, [who, o]) => { R[who] = await P.page.evaluate(o => window.__life(o), o); });
    if (process.env.SENSE_OUT) require('fs').writeFileSync(process.env.SENSE_OUT + '.lives', JSON.stringify(R));
    const L = Object.entries(R), asks = L.flatMap(([who, x]) => x.asks.map(a => ({ ...a, who: `${who}, week ${a.wk + 1}, ${a.id} ${a.plan[0]}x${a.plan[1]}-${a.plan[2]}, last ${a.was ? `${a.was.w} ${a.u} x ${a.was.rs.join(',')}` : 'never'}` }))), pages = L.flatMap(([who, x]) => x.pages.map(p => ({ ...p, who, at: `${who}, week ${p.wk}` })));
    judge(`3. ${asks.length} workouts of a lift`, asks);
    const few = (from, says, list, bad, share) => ok(bad.length <= list.length * share, `3. ${says} [${from}] (${bad.length} of ${list.length} don't)`, bad.slice(0, 6));
    /* Climbing: practice, no trial. Double progression adds a rep a set each workout, so a range is climbed in (top - bottom) workouts; 8 more for repeats and a step that failed are a judgment. */
    const stays = L.flatMap(([who, x]) => x.stays.map(s => ({ who, ...s })));
    few('program', 'A lifter who makes every rep shown, and could do the next weight, is on it within the width of the range and 8 workouts, or is told how to make the lift harder where its body alone is the weight', stays, stays.filter(s => s.long > s.room + 8 && !s.told).sort((a, b) => b.long - a.long).map(s => `${s.who}: ${s.id}, ${s.long} workouts making every rep shown at ${s.most} and under, ${s.room} reps of range`), 0.01);
    /* The sets left, after one set. The same limits as from workout to workout, inside one. */
    const after = asks.filter(a => a.sets.length > 1).flatMap(a => a.sets.slice(1).map((s, i) => ({ a, from: a.sets[i], to: s }))).filter(x => x.from[2] != null && x.a.how !== 'deload'), g = a => GEAR[a.gear][a.u].up, body = a => a.body || 0;
    const left = (from, says, f) => few(from, says, after, after.filter(f).map(({ a, from: x, to }) => `${a.who}: ${x[0]} x ${x[2]}, then ${to[0]} for ${to[1]}`), 0);
    left('program', 'After a set under the plan the next is never heavier', ({ a, from, to }) => from[2] < a.plan[1] && to[0] > from[0] + EPS);
    left('program', 'After a set at the top of the plan the next is never lighter', ({ a, from, to }) => from[2] >= a.plan[2] && to[0] < from[0] - EPS);
    left('judgment', 'The next set is at most a fifth lighter, one weight, or two where that is a third or less, unless less than half the plan came', ({ a, from, to }) => { const off = 1 - (to[0] + body(a)) / (from[0] + body(a)); return from[2] >= a.plan[1] / 2 && off > 0.2 + EPS && from[0] - to[0] > g(a) + EPS && !(from[0] - to[0] <= 2 * g(a) + EPS && off <= 1 / 3 + EPS); });
    left('study', 'The next set is at most a tenth or one weight heavier (ACSM 2009), or on a first workout back what was done before the break', ({ a, from, to }) => !(a.how === 'back' && to[0] <= a.was.w + EPS) && to[0] > Math.max(from[0] + g(a), (from[0] + body(a)) * 1.1 - body(a)) + EPS);
    /* What Today and Stats say, against the truth. A muscle gains what its lifts gain in the 12 weeks before; the shares are judgments: these are guesses from noisy logs, and one wrong page in ten is as many as a lifter would forgive. */
    const mean = p => { const v = Object.values(p.muscles); return v.reduce((a, b) => a + b, 0) / v.length; }, says = p => `${p.head}. ${p.coach} ${p.focus}`, true_ = p => p.muscles[p.of];
    const FALLS = /weaker|\bdown\b/i;
    const told = pages.filter(p => p.done > 0), show = (p, more = '') => `${p.at}: "${p.head}. ${p.coach}"${p.of ? `, where ${p.of} truly changed ${true_(p).toFixed(1)}%` : ''}${more}`;
    // A check on words the app no longer says would pass on anything: each must still be read somewhere.
    for (const [w, re] of Object.entries({ 'no gain': /no gain/i, 'weaker or down': FALLS, 'check sleep': /sleep/i, 'about 10% off': /10%\s(?:off|less|lighter)|Back Off/i, 'so many sets a week': /\d\s(?:weekly\s)?sets/i })) ok(told.some(p => re.test(says(p))), `3. the app still says "${w}" somewhere, so the checks on it read something`);
    const few10 = p => /no gain/i.test(says(p)) && +(/([\d.]+)\s(?:weekly\ssets|lately)/.exec(p.coach) || [])[1] < 10; // More sets are right for a muscle under 10 a week, whatever its log says (Pelland 2025).
    few('judgment', 'No page asks for a change to a muscle that gains like the others, one page in ten at most', told, told.filter(p => p.of && !few10(p) && ((FALLS.test(p.head) && true_(p) > -1) || (/no gain/i.test(says(p)) && true_(p) > 1 && true_(p) >= mean(p) - 0.5))).map(p => show(p)), 0.1);
    few('program', 'No page leads with taking 10% off a lift that truly goes up, one page in 20 at most: programs do it after misses, never for slow gains', told, told.filter(p => /10%\s(?:off|less|lighter)|Back Off/i.test(`${p.head} ${p.coach}`) && p.of && true_(p) > 0).map(p => show(p)), 0.05);
    few('judgment', 'Sleep, food or recovery is said only where more than one muscle truly falls, or the lifter loses weight, 2 pages in 100 apart', told, told.filter(p => /sleep|food|recover/i.test(p.head + p.coach) && !/losing/.test(p.who) && Object.values(p.muscles).filter(x => x < -1).length < 2).map(p => show(p)), 0.02);
    const falls = told.filter(p => /everything falls|two muscles fall/.test(p.who) && p.wk >= 16);
    few('judgment', 'A true fall of 5% or more in 12 weeks is said, within 16 weeks', falls, falls.filter(p => !FALLS.test(says(p)) && !/sleep/i.test(says(p))).map(p => show(p)), 0.1);
    few('judgment', 'While losing weight, strength that holds is never called no gain: holding it is the win', told.filter(p => /^losing/.test(p.who)), told.filter(p => /^losing/.test(p.who) && /no gain/i.test(says(p))).map(p => show(p)), 0);
    const ups = told.filter(p => p.raise);
    few('study', 'More weekly sets are asked up to 22 at most, and only upward (Pelland 2025: gains shrink with every set past about 10; Currier 2026)', ups, ups.filter(p => !(p.raise.to > p.raise.from && p.raise.to <= 22)).map(p => show(p, `, ${p.raise.from} to ${p.raise.to}`)), 0);
    few('study', 'A deload is offered 4 weeks of training or more after the last one or a break (coaches: every 4 to 8, Bell 2022; Rogerson 2024)', told, told.filter(p => p.offer && p.offer.k === 'weeks' && (p.offer.n < 4 || /deload every/.test(p.who))).map(p => show(p, `, offered at ${p.offer.n} weeks`)), 0);
    few('judgment', 'A deload for falling lifts is offered only where more than one muscle truly falls, 2 pages in 100 apart', told, told.filter(p => p.offer && p.offer.k !== 'weeks' && Object.values(p.muscles).filter(x => x < -1).length < 2).map(p => show(p)), 0.02);
    /* Words of a lift: "up" where it truly falls, or "down" where it truly gains. */
    const words = told.flatMap(p => Object.entries(p.words).filter(([k]) => p.lifts[k] != null).map(([k, w]) => ({ p, k, w, t: p.lifts[k] })));
    few('judgment', 'A lift is never called up while it truly falls, or down while it truly gains, more than 2 times in 100', words, words.filter(x => (x.w === 'up' && x.t < -0.5) || (x.w === 'down' && x.t > 0.5)).map(x => `${x.p.at}: ${x.k} "${x.w}", truly ${x.t.toFixed(1)}%`), 0.02);
    /* Records. A trained lifter gains about a tenth in a good year (RATE's), which is 3 or 4 reps at a weight: one record in 12 to 15 workouts of a lift, a few more by a good day. V, 2026-12-13: 72 PRs in 4 weeks, "Are most people hitting weekly PRs?" */
    const past = asks.filter(a => a.wk >= 12 && !/^new|as shown|light/.test(a.who)), prs = past.filter(a => a.prs);
    few('judgment', 'After 12 weeks a trained lifter hears "PR" in 1 workout of a lift in 8 at most', past, prs.map(a => a.who), 1 / 8);
    few('judgment', 'A lift says "PR" twice in a workout at most, never on every set', asks, asks.filter(a => a.prs > 2).map(a => `${a.who}: ${a.prs} PRs, ${a.sets.map(s => `${s[0]} x ${s[2]}`).join(', ')}`), 0);
    const won = told.flatMap(p => p.up.map(u => ({ at: p.at, ...u })));
    few('judgment', 'Rewards never says a lift is up by over 10 points more than the log or the lifter’s true strength is', won, won.filter(u => u.n > Math.max(u.true, u.logged) + 10).map(u => `${u.at}: ${u.id} "Up ${u.n}%", logged ${u.logged.toFixed(0)}%, truly ${u.true.toFixed(0)}%`), 0);
    const near = told.flatMap(p => p.reach.map(x => ({ at: p.at, ...x })));
    few('judgment', 'A PR called near is one or two reps, or one weight, away', near, near.filter(x => x.to[0] === x.last[0] ? x.to[1] > x.last[1] + 2 : x.to[1] > x.last[1] + 2).map(x => `${x.at}: ${x.id} ${x.last.join(' x ')} to ${x.to.join(' x ')}`), 0);
    const texts = pages.flatMap(p => Object.entries(p.text).map(([tab, t]) => ({ at: `${p.at}, ${tab}`, t })));
    few('judgment', 'No page holds nonsense: NaN, undefined, minus zero, "0 lb"', texts, texts.filter(x => NONSENSE.test(x.t)).map(x => { const m = NONSENSE.exec(x.t); return `${x.at}: "${x.t.slice(Math.max(0, m.index - 40), m.index + 40)}"`; }), 0);
    ok(!errors.length, '3. no page error', errors.slice(0, 3));
  }
  if (run(4) || run(5)) {
    const P = await open(FILE, { clock: TODAY + 'T10:00:00', rir: 'hide', touch: true }), ev = (f, a) => P.page.evaluate(f, a); await ev(READ);
    /** What `id` is asked after `past`, workouts of [weight, ...reps], a week apart; [null, n] is n days away. */
    const next = (id, [sets, lo, hi], past, { u = 'lb', ago = 7 } = {}) => ev(([id, plan, past, u, ago, T, BODY]) => {
      const U = u === 'kg' ? 1 : 0.45359237, rows = []; let d = ago;
      for (const [w, ...rs] of [...past].reverse()) { if (w === null) { d += rs[0] - 7; continue; } rows.unshift({ id: 'k' + d, date: new Date(Date.parse(T + 'T12:00:00Z') - d * 864e5).toISOString().slice(0, 10), dayIdx: 0, dayId: 'A', dayName: 'x', routineId: 'R1', notes: '', ex: [{ exId: id, rr: [plan.repMin, plan.repMax], ps: plan.sets, sets: rs.map(r => ({ w: w * U, u, r, rir: null, warm: false, drop: false })) }] }); d += 7; }
      window.__sense.log(rows, { settings: { unit: u }, bodyweights: [{ id: 'bw', date: '2026-01-01', kg: BODY * 0.45359237 }] }); return window.__sense.ask(id, plan, T);
    }, [id, { sets, repMin: lo, repMax: hi, rir: 1, rest: 120 }, past, u, ago, TODAY, BODY]);
    if (run(4)) {
      for (const [says, id, plan, past, [a, b], o] of PROGRAMS) { const q = await next(id, plan, past, o); ok(q.w >= a - EPS && q.w <= b + EPS && q.rs.every(r => r <= Math.max(plan[2], 20)) && !NONSENSE.test(q.said), `4. ${says}`, `${id}, ${past.map(p => `${p[0]} x ${p.slice(1)}`).join('; ')}: asks ${q.w} x ${q.rs}, right is ${a} to ${b}. "${q.said}"`); }
      for (const [id, plan, did, [a, b]] of HOLDS) { const q = await next(id, plan, [[0, ...did]]); ok(q.rs.length && q.rs.every(r => r >= Math.min(a, ...did) && r <= b), `4. ${id} held ${did.join(', ')} seconds on ${plan[1]} to ${plan[2]}: ${a} to ${b} next, a quarter more at most (judgment)`, q); }
    }
    if (run(5)) {
      /** Starts a workout of `items` and runs `then(b)` on its first lift. */
      await ev(([T, BODY]) => { window.__start = (items, past = []) => {
        const L = window.__ironlog; window.__sense.log(past, { settings: { unit: 'lb', onboarded: true, timerMode: 'auto' }, bodyweights: [{ id: 'bw', date: T, kg: BODY * 0.45359237 }], routines: [{ id: 'R1', name: 'One', schedule: 'weekly', days: [{ id: 'A', name: 'x', rest: false, items: items.map((x, i) => ({ uid: 'u' + i, rir: 1, ss: null, ...x })) }] }], activeRoutineId: 'R1' });
        L.ui.tab = 'today'; L.render(); L.ACT.startSession({ dataset: { day: '0' } }); return L.state.draft.ex; }; }, [TODAY, BODY]);
      /* Warm-ups. StrongLifts, Starting Strength and 5/3/1 climb to the working weight in 2 to 5 sets, from the bar or 40% to 75 to 90%. */
      for (const [id, w] of [['bench', 135], ['bench', 225], ['backSquat', 405], ['dbBench', 60], ['latPulldown', 120], ['legPress', 540]]) {
        const got = await ev(([id, w]) => { const LB = 0.45359237, L = window.__ironlog, b = window.__start([{ exId: id, sets: 3, repMin: 5, repMax: 8, rest: 120 }])[0]; b.sets.forEach(x => { x.w = w * LB; }); for (let k = 0; k < 4; k++) L.ACT.wAdd({ dataset: { b: '0' } }); return L.state.draft.ex[0].sets.filter(x => x.warm).map(x => Math.round((x.w / LB) * 10) / 10); }, [id, w]);
        ok(got.length === 4 && got.every((x, i) => x < w && x >= w * 0.3 && x <= w * 0.92 && (!i || x >= got[i - 1])) && got[3] >= w * 0.7, `5. four warm-ups to ${id} ${w}: they climb, from 30% or more to between 70 and 92%, and never reach it [program]`, got);
      }
      /* The rest after a set is the rest the plan says, to the second. */
      for (const rest of [60, 90, 180]) {
        const got = await ev(rest => { const L = window.__ironlog, b = window.__start([{ exId: 'bench', sets: 3, repMin: 5, repMax: 8, rest }])[0]; Object.assign(b.sets[0], { w: 60, r: 8, u: 'lb' }); L.ACT.sDone({ dataset: { b: '0', s: '0' } }); return Math.round((L.timer.end - Date.now()) / 1000); }, rest);
        ok(Math.abs(got - rest) <= 1, `5. a plan of ${rest} s of rest starts a rest of ${rest} s [judgment: said and done agree]`, got);
      }
      /* A hold's "+" button, and what a hold is asked, move by seconds a lifter can feel and reach. */
      const plus = await ev(() => { const L = window.__ironlog, b = window.__start([{ exId: 'plank', sets: 3, repMin: 30, repMax: 60, rest: 60 }])[0]; b.sets[0].r = 45; L.ACT.sStep({ dataset: { b: '0', s: '0', sf: 'r', d: '1' } }); return L.state.draft.ex[0].sets[0].r; });
      ok(plus > 45 && plus <= 60, '5. "+" on a 45 second plank adds 1 to 15 seconds [judgment]', plus);
      /* Weekly sets, by muscle: 10 or more grow most, each set past that adds less, and no study trained trained lifters' muscles past about 25 to 30 with more to show (Pelland 2025, doi 10.1007/s40279-025-02344-w; ACSM's 2026 update, doi 10.1249/MSS.0000000000003897). */
      const bands = await ev(() => window.__ironlog.BANDS);
      for (const [m, [a, b]] of Object.entries(bands)) if (!(a >= 2 && a <= 12 && b >= a + 4 && b <= 22)) ok(false, `5. ${m}: a usual range of 2 to 12 weekly sets at least and 22 at most [study]`, [a, b]);
      ok(['chest', 'lats', 'quads', 'hamstrings'].every(m => bands[m][0] >= 8), '5. chest, back and legs aim for 8 weekly sets or more [study]', bands);
      /* The ready-made plans, as a coach would look one over: ACSM 2009 (1 to 6 sets, 1 to 30 reps, 2 to 3 minutes between heavy sets and at least one for the rest), Singer 2024 (a minute or more), and time by the clock: a set takes 20 to 60 seconds, warm-ups and moving from lift to lift 1 to 6 minutes each. */
      const plans = await ev(() => { const L = window.__ironlog; return L.TEMPLATES.map(t => { const r = L.routineFromTemplate(t.key); return { key: t.key, name: r.name, cycle: r.schedule, days: r.days.filter(d => !d.rest && d.items.length).map(d => ({ name: d.name, min: L.dayMinutes(d, false, true), items: d.items.map(p => ({ id: p.exId, m: L.EX(p.exId).primary, side: !!L.EX(p.exId).perSide, timed: !!L.EX(p.exId).timed, sets: +p.sets, lo: +p.repMin, hi: +p.repMax, rest: +p.rest, ss: p.ss || null })) })) }; }); });
      ok(plans.length >= 6, `5. ${plans.length} ready-made plans read`);
      for (const p of plans) {
        const it = p.days.flatMap(d => d.items.map(x => ({ d: d.name, ...x }))), bad = it.filter(x => !(x.sets >= 1 && x.sets <= 6 && x.lo >= 1 && x.hi >= x.lo && (x.timed ? x.hi <= 120 : x.hi <= 30) && x.rest >= (x.hi <= 6 ? 120 : 45) && x.rest <= 300));
        ok(!bad.length, `5. ${p.name}: every lift 1 to 6 sets, 1 to 30 reps, and 45 seconds to 5 minutes of rest, 2 minutes or more for sets of 6 or fewer`, bad);
        const long = p.days.filter(d => { const n = d.items.reduce((a, x) => a + x.sets, 0), rest = d.items.reduce((a, x) => a + x.sets * x.rest, 0), side = d.items.reduce((a, x) => a + (x.side ? x.sets : 0), 0); d.least = (n * 20 + rest * 0.6 + d.items.length * 60) / 60; d.most = (n * 60 + side * 60 + rest + d.items.length * 180 + 600) / 60; return !(d.min >= d.least && d.min <= d.most); });
        ok(!long.length, `5. ${p.name}: the minutes it says fit the clock`, long.map(d => `${d.name}: says ${Math.round(d.min)}, the clock ${Math.round(d.least)} to ${Math.round(d.most)}`));
        const has = m => it.some(x => x.m === m); if (!/muscle/i.test(p.key)) ok(BIG.every(m => has(m) || (m === 'hamstrings' && it.some(x => /deadlift|rdl/i.test(x.id)))) && BACK.some(has), `5. ${p.name}: trains chest, back, and both sides of the legs every week`, [...new Set(it.map(x => x.m))]);
        const day = p.days.map(d => [d.name, d.items.reduce((a, x) => a + x.sets, 0)]); ok(day.every(([, n]) => n <= 36), `5. ${p.name}: no workout has over 36 sets [judgment]`, day);
      }
      /* Short on Time, then a lift swapped for another: the sets cut stay cut (V, 2026-09-30). */
      const kept = await ev(async () => { const L = window.__ironlog, wait = ms => new Promise(r => setTimeout(r, ms)); const ids = ['bench', 'bbRow', 'ohp', 'latPulldown', 'dbCurl', 'pressdown']; window.__start(ids.map(exId => ({ exId, sets: 4, repMin: 8, repMax: 12, rest: 120 }))); L.ACT.shortOpen(); L.ui.modal.mins = 30; L.ACT.shortApply(); const at = L.state.draft.ex.findIndex(b => b.sets.length < 4); if (at < 0) return null; const n = L.state.draft.ex[at].sets.length, was = L.state.draft.ex[at].exId; L.ACT.bSwap({ dataset: { b: String(at) } }); await wait(150); const el = [...document.querySelectorAll('#pickList [data-act="pickDo"][data-ex]')].find(p => !L.state.draft.ex.some(b => b.exId === p.dataset.ex)); if (!el) return 'no lift offered'; el.click(); await wait(200); const b = L.state.draft.ex[at]; return { was, now: b.exId, before: n, after: b.sets.length }; });
      ok(kept && kept.now && kept.now !== kept.was && kept.after === kept.before, '5. Short on Time cuts a lift to fewer sets, and the lift swapped in keeps that many [judgment]', kept);
    }
    ok(!P.errors.length, '4 and 5. no page error', P.errors.slice(0, 3)); await P.browser.close();
  }
  if (run(6)) {
    const said = [], errors = await atOnce('2026-12-16T10:00:00', () => {}, null, BROUGHT, async (P, [name, lift, days, sets, w, r]) => {
      const lines = ['Date,Workout Name,Exercise Name,Set Order,Weight,Reps,Notes'];
      days.forEach((d, i) => { const on = new Date(Date.parse('2026-12-14T12:00:00Z') - 4 * (days.length - 1 - i) * 864e5).toISOString().slice(0, 10); d.forEach(([a, b], k) => lines.push(`${on} 18:00:00,Day A,${lift},${k + 1},${a},${b},`)); for (const k of [1, 2, 3]) lines.push(`${on} 18:00:00,Day A,Bent Over Row (Barbell),${k},135,10,`); });
      const got = await P.page.evaluate(async text => {
        const L = window.__ironlog, wait = () => new Promise(f => setTimeout(f, 60)), tap = q => document.querySelector(`#modal ${q}`)?.click();
        L.state = L.normalize({}); L.invalidate(); L.saveNow(); L.render(); if (L.ui.modal) L.ACT.mClose(); L.ACT.impOpen(); await wait();
        const t = document.getElementById('impText'); t.value = text; t.dispatchEvent(new Event('input', { bubbles: true })); tap('[data-act="impRead"]'); await wait(); tap('[data-u="lb"]'); await wait(); tap('[data-act="impGo"]'); await wait(); await wait();
        const S = L.state, R = L.activeRoutine(), id = S.sessions.at(-1)?.ex.map(b => b.exId).find(x => x !== 'bbRow') ?? S.sessions[0]?.ex.map(b => b.exId).find(x => x !== 'bbRow'), d = R.days.find(x => x.items.some(i => i.exId === id)), it = d?.items.find(i => i.exId === id); if (!it) return { n: S.sessions.length, id };
        const b = L.newBlock(id, { ...it }, { before: '2026-12-18', day: d.id }); S.draft = { id: 'dd', date: '2026-12-18', dayName: 'x', dayId: d.id, ex: [b], cardio: [], notes: '' };
        const rows = b.sets.map((x, i) => [Math.round((L.effW(b, i, '2026-12-18') || 0) / 0.45359237 * 10) / 10, L.greyR(b, i)]); S.draft = null; return { id, plan: `${it.sets} x ${it.repMin}-${it.repMax}`, rows, n: S.sessions.length };
      }, lines.join('\n'));
      const good = got.rows && got.rows.length === sets && got.rows[0][0] >= w[0] - EPS && got.rows[0][0] <= w[1] + EPS && got.rows[0][1] >= r[0] && got.rows[0][1] <= r[1];
      said.push([name, good, got]);
    });
    for (const [name, , , sets, w, r] of BROUGHT) { const [, good, got] = said.find(x => x[0] === name); ok(good, `6. brought in, ${name}: ${sets} ${sets > 1 ? 'sets' : 'set'} next, ${w[0] === w[1] ? w[0] : w.join(' to ')} lb for ${r[0] === r[1] ? r[0] : r.join(' to ')}`, got); }
    ok(!errors.length, '6. no page error', errors.slice(0, 3));
  }
  /* A limit that was never put to anything holds nothing. */
  if (!ONLY) for (const l of ASK) ok(count[l.id] > 200, `every limit was put to the app: ${l.id}, ${count[l.id]} times`);

  console.log(fails.length ? `${fails.length} FAILED` : 'ALL PASS'); process.exit(fails.length ? 1 : 0);
})().catch(e => { console.log('FAIL', e.stack); process.exit(1); });
