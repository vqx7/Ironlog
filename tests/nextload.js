// The next load and the sets left (2.97; nextload.ts, engine.ts and adjust.ts): a feature suite (CLAUDE.md, Tests). No
// answer here is read from the app or worked out by its code. They come from the calculation review of 2026-12-26: a rule
// written and run outside the app (docs/EVIDENCE.md, Loads going up), its worked answers in tests/cases/next-load.jsonl,
// cases worked by hand, plain limits, and lifters whose reps at a load come from published tables. Every section but the
// guards, named so, fails on the build before (`node tests/nextload.js baselines/r154.html`).
//   1  1,208 worked answers: six kinds of equipment, every plan, five ways a workout can go, and the same one several times in a row.
//   2  Cases worked by hand with more than one workout behind them: steps, one bad day, a load too heavy, a plan changed,
//      missed three times, a step that came back down, a workout with every set missed; and what the target says.
//   3  The sets left of a workout: down after no reps or too few, up after far too many, never over what was asked.
//   4  A stalled lift on a rep range: "Back Off" on its card, by taps: what it says, its Undo, the next workouts' targets;
//      not on a lift that isn't stalled, on one number of reps, once a set is done, or on a lighter day. And a 5 x 5 over
//      a step up: every row asks 5, and 3 in every set is not the target beaten.
//   5  A hold by the same rule, in seconds.
//   6  Limits, on every load and rep count of six kinds of equipment: a load the lifter has, never 0; never lighter for more
//      reps; never lighter after what was asked; no step out of reach; no number over five past the plan.
//   7  About a tenth off, one rule for a deload, a lighter day and a first session back: loads worked out by hand.
//   8  40 workouts of lifters read from published tables (NEXTLOAD_PART=1/4 runs a part): how often a step up is out of reach,
//      what they are asked, and where they end; and of lifters who only ever log the reps shown: how many are left at one load.
//   9  A log saved before sets kept their unit, its kilograms rounded to pounds (12 kg as 26.46 lb): every ask is a weight a
//      gym in pounds has.
//   10 One lift, one number: the load a target goes up to is the load plus goes up to, for every lift of the library.
//   11 One rep more, on a range: which set asks for it once three workouts are the same, and when it stops asking.
//   12 The same by taps, week after week: a load missed and left three times, raises done by gray alone, sets left out with
//      every rep made, and a leg press at 360 lb.
//   13 The first sets as asked and the rest lighter by choice, on every load of section 6: the third in a row asks what three
//      whole workouts do, the first two what was asked before.
//   14 A load that is none of the lift's, worked by hand: typed in the other unit, one Your Gym's plates don't make, past
//      the top of its rack, under the bar set, help on an assisted lift; its lighter day; and "+", "-" and warm-ups from it.
// NEXTLOAD_ONLY=1,6 runs some sections.
const { open } = require('./h');
const fs = require('fs'), path = require('path');
const fails = [];
const ok = (c, m, x) => { if (!c) { fails.push(m); console.log('FAIL', m, x !== undefined ? JSON.stringify(x).slice(0, 1200) : ''); } else console.log('ok  ', m); return !!c; };
const FILE = process.argv[2] || 'index.html';
const ONLY = process.env.NEXTLOAD_ONLY ? process.env.NEXTLOAD_ONLY.split(',') : null;
const run = n => !ONLY || ONLY.includes(String(n));
const wait = ms => new Promise(r => setTimeout(r, ms));
const TODAY = '2026-12-07';
/** Two thirds of the plan's bottom, 3 at least, always under it: the fewest reps a load suits a plan at. */
const floor = lo => Math.min(lo - 1, Math.max(3, Math.round((lo * 2) / 3)));

/* One lift's workouts, a week apart, the last a week ago, each [load, reps of each set, more], where a set at another load
   is [load, reps] and `more` may name the plan it was done under (rr), what it was asked (goal), the ratings (rir),
   that it was left early, the unit its loads were typed in (u) and that none was kept with its sets (none); and what is asked today: the load, the goal and the words, in the unit of the case.
   `kit`: Your Gym, and the lift's heaviest available, in the unit of the case. */
const asks = (P, cases) => P.page.evaluate(([cases, TODAY]) => {
  const L = window.__ironlog, LB = 0.45359237, base = JSON.parse(JSON.stringify(L.state));
  return cases.map(([id, [sets, lo, hi, u = 'lb'], log, opts, kit = {}]) => {
    const U = u === 'kg' ? 1 : LB, s = JSON.parse(JSON.stringify(base)); s.draft = null; s.settings.unit = u; if (kit.gym) s.settings.gym = kit.gym;
    if (kit.max) Object.assign(s.exercises.find(e => e.id === id), { maxLoad: kit.max * U, maxLoadU: u }); s.settings.rirMode = 'off'; s.bodyweights = [{ id: 'bw', date: '2026-10-01', kg: 180 * LB }];
    s.sessions = log.map(([w, rs, x = {}], i) => ({ id: 'k' + i, date: x.date || new Date(Date.parse(TODAY + 'T12:00:00Z') - (log.length - i) * 7 * 864e5).toISOString().slice(0, 10), dayIdx: 0, dayId: 'A', dayName: 'x', routineId: 'R1', notes: '', ex: [{ exId: id, rr: x.rr || [lo, hi], ps: sets, ...(x.goal ? { goal: { kind: 'load', r: lo, n: sets, ...x.goal, w: x.goal.w * U, ...(x.goal.to ? { to: x.goal.to * U } : {}) } } : {}), sets: rs.map((r, k) => ({ w: (Array.isArray(r) ? r[0] : w) * (x.u ? (x.u === 'kg' ? 1 : LB) : U), ...(x.none ? {} : { u: x.u || u }), r: Array.isArray(r) ? r[1] : r, rir: x.rir ? x.rir[k] : null })) }] }));
    if (s.sessions.some(x => x.ex[0].sets.some(q => q.rir != null))) s.settings.rirMode = 'int';
    L.state = L.normalize(s); L.invalidate();
    const q = L.suggest(id, { sets, repMin: lo, repMax: hi, rir: 1, rest: 90 }, opts || {}), t = q.tgt || {}, y = q.why || {}, n = x => x == null ? null : Math.round((x / U) * 100) / 100;
    return { w: n(q.w), k: y.k, next: n(y.next), at: y.at ?? null, left: y.left ?? null, kind: t.kind, min: t.repMin, r: t.r ?? null, total: t.total, to: n(t.to), target: q.target, text: q.text.replace(/^Last \([^)]*\): [^.]*\. /, '') };
  });
}, [cases, TODAY]);
/** Each case: what it is, the lift, its plan, its workouts, what must be asked, how it is asked (a deload), if not as usual, and what the gym has. */
async function table(P, list) {
  const got = await asks(P, list.map(([, id, plan, log, , opts, kit]) => [id, plan, log, opts, kit]));
  list.forEach(([what, , , , want], i) => ok(want(got[i]), what, got[i]));
}
const same = (n, w, r) => Array.from({ length: n }, () => [w, r]);
/** `n` workouts at the load asked, `w`, left before the last sets. */
const EARLY = (n, w, rs) => same(n, w, rs).map(x => [...x, { goal: { w } }]);
/** A lift done for 5s, 340 to 350 lb, then five weeks for 8s. */
const IDLE = () => [...[340, 345, 350].map(w => [w, [5, 5, 5]]), ...[285, 290, 295, 300, 305].map(w => [w, [8, 8, 8], { rr: [8, 8] }])];
const LIFT = { dumbbell: 'dbCurl', stack: 'legExt', bar: 'bench' };

(async () => {
  const P = await open(FILE, { clock: TODAY + 'T10:00:00', rir: 'hide' });
  // ---- 1. The worked answers. With nothing lighter to go down to, a lift whose every set was missed is asked to pick a load.
  if (run(1)) {
    const cases = fs.readFileSync(path.join(__dirname, 'cases', 'next-load.jsonl'), 'utf8').trim().split('\n').map(x => JSON.parse(x));
    const got = await asks(P, cases.map(c => { const [gear, u] = c.gear.split('_'); return [LIFT[gear], [3, ...c.plan, u], same(c.times || 1, c.w, c.reps)]; }));
    for (const what of [...new Set(cases.map(c => c.what))]) {
      const mine = cases.map((c, i) => [c, got[i]]).filter(([c]) => c.what === what);
      const bad = mine.filter(([c, g]) => { const a = c.ask, more = !!a.more; return !(a.w === c.w && what === 'no reps' ? g.w == null && g.k === 'first' : g.w === a.w && (g.k === 'more') === more && (!more || (g.next === (a.next ?? null) && g.at === (a.at ?? null) && g.left === (a.workouts ?? null)))); });
      ok(mine.length === (/in a row/.test(what) ? 98 : 222) && !bad.length, `1. ${what}: ${mine.length} worked answers, ${bad.length} differ`, bad.slice(0, 3).map(([c, g]) => [c, g]));
    }
    // What it says is what it asks: the target's load is the row's, and any other load or number named is the one the step comes at.
    const mute = got.map((g, i) => [cases[i], g]).filter(([c, g]) => { if (g.w == null) return false; const u = c.gear.split('_')[1]; return !g.target.includes(`${g.w}\u00a0${u}`) && !g.target.includes(`${g.w} ${u}`) || (g.k === 'more' && (!g.text.includes(`${c.plan[1]}`) || (g.next != null && !g.text.replace(/\u00a0/g, ' ').includes(`${g.next} ${u}`)) || (g.at != null && !new RegExp(`hits ${g.at} reps${g.left == null ? '\\.' : `, or after ${g.left} more ${g.left === 1 ? "workout" : "workouts"} like this\\.`}`).test(g.text)) || (g.at == null && g.next != null && !/If your gym has a weight in between, type it\./.test(g.text)))); });
    ok(!mute.length, `1. the target says the load in the row, and the next load and when it comes (${mute.length} don't)`, mute.slice(0, 3));
  }

  // ---- 2. By hand. 225 lb x 5 is a best single of 253: 235 for 3.6 of it, 230 for 4.3.
  const T3 = (w, rs) => same(3, w, rs), T5 = n => same(n, 45, [5, 5, 5, 5, 5]),
    // Twice a week, not once.
    twice = log => log.map(([w, rs, x], i) => [w, rs, { ...x, date: new Date(Date.parse(TODAY + 'T12:00:00Z') - (log.length - i) * 4 * 864e5).toISOString().slice(0, 10) }]),
    LOW5 = n => same(n, 230, [4, 3, [205, 5], [205, 5], [205, 5]]).map(x => [...x, { goal: { w: 230 } }]);
  if (run(2)) await table(P, [
    ['2. bench 5 x 5 at 225 lb, every set done: 230, as 235 would give 3.6 reps', 'bench', [5, 5, 5], [[215, [5, 5, 5, 5, 5]], [225, [5, 5, 5, 5, 4]], [225, [5, 5, 5, 5, 5]]], a => a.w === 230 && a.min === 5],
    ['2. a guard: bench 5 x 5 at 135 lb, every set done: 140 for 5 in every set, and 3 is fine at first', 'bench', [5, 5, 5], [[130, [5, 5, 5, 5, 5]], [135, [5, 5, 5, 5, 5]]], a => a.w === 140 && a.min === 5 && a.r === 3 && /140\slb for 5 reps, 3 or more at first/.test(a.target)],
    ['2. pull-ups at 25 lb for 2, 2, 2 on 6 to 10: down to bodyweight, said as such', 'pullup', [3, 6, 10], [[25, [2, 2, 2]]], a => a.w === 0 && /BW\+25 was too heavy for 6-10 reps\./.test(a.text) && /^BW\b/.test(a.target) && !/BW[+−-]0/.test(a.text + a.target)],
    ['2. a guard: bench 6 to 10 at 225 x 10: the usual 10 lb', 'bench', [3, 6, 10], [[225, [10, 9, 9]], [225, [10, 10, 10]]], a => a.w === 235 && a.min === 6],
    ['2. 25 lb dumbbells x 12 on 8 to 12: 30 lb, 5 or more fine at first, 6 in gray', 'dbCurl', [3, 8, 12], [[25, [12, 11, 11]], [25, [12, 12, 12]]], a => a.w === 30 && a.min === 5 && a.r === 6 && /5 or more/.test(a.text)],
    ['2. 20 lb x 12: it stays, for 12 or more, and 25 lb comes at 13', 'dbCurl', [3, 8, 12], [[20, [12, 11, 11]], [20, [12, 12, 12]]], a => a.w === 20 && a.min === 12 && a.at === 13 && /25\slb per dumbbell once every set hits 13/.test(a.text)],
    ['2. 25 lb x 5, 5, 5 there, as it asked: one more rep in every set, not the same 5s until it is called too heavy', 'dbCurl', [3, 8, 12], [[20, [12, 12, 12]], [20, [12, 12, 12]], [20, [12, 12, 12]], [25, [5, 5, 5]]], a => a.w === 25 && /25\slb per dumbbell for 6 reps in every set, one more than last time/.test(a.target) && /Every set goes up by a rep each workout/.test(a.text)],
    ['2. and 7s after its 6s, not back to 20', 'dbCurl', [3, 8, 12], [[20, [12, 12, 12]], [25, [5, 5, 5]], [25, [6, 6, 6]]], a => a.w === 25 && /for 7 reps in every set/.test(a.target)],
    ['2. 25 lb x 4, 3, 3 there: too heavy, and 20 lb for the 10 that 4 at 25 says, not for 8', 'dbCurl', [3, 8, 12], [[20, [12, 12, 12]], [20, [12, 12, 12]], [20, [12, 12, 12]], [25, [4, 3, 3]]], a => a.w === 20 && a.k === 'heavy' && a.min === 10],
    ['2. then 13 in every set: 25 lb', 'dbCurl', [3, 8, 12], [[20, [12, 12, 12]], [20, [13, 13, 13]]], a => a.w === 25 && a.min === 5],
    ['2. 10 lb lateral raises x 15 on 12 to 15: 15 lb is a big jump, so no number of reps is given, only the workouts it takes', 'dbLateral', [3, 12, 15], [[10, [15, 15, 14]], [10, [15, 15, 15]]], a => a.w === 10 && a.next === 15 && a.at == null && a.min === 15 && a.left === 2 && /after 2 more workouts like this\. If your gym has a weight in between, type it\./.test(a.text) && !/\b(1[6-9]|2\d|3\d) (reps|or more)/.test(a.text)],
    ['2. a guard: whoever does 26 anyway is offered it', 'dbLateral', [3, 12, 15], [[10, [15, 15, 15]], [10, [26, 26, 26]]], a => a.w === 15],
    // Not everyone does more than the reps shown: each workout in a row with every set at the top counts as a rep more.
    ['2. the empty bar for 5 x 5, every set done: 45 lb again, 50 at 7 reps or after 2 more workouts like it', 'bench', [5, 5, 5], T5(1), a => a.w === 45 && a.min === 5 && a.at === 7 && /50\slb once every set hits 7 reps, or after 2 more workouts like this\./.test(a.text)],
    ['2. the second one: one more workout like it', 'bench', [5, 5, 5], T5(2), a => a.w === 45 && /hits 7 reps, or after 1 more workout like this\./.test(a.text)],
    ['2. the third: 50 lb, 3 or more fine at first', 'bench', [5, 5, 5], T5(3), a => a.w === 50 && a.min === 3 && /^50\slb for 3\+ reps in every set$/.test(a.target)],
    ['2. a guard: 5s with one set short between them start the count again', 'bench', [5, 5, 5], [...T5(2), [45, [5, 5, 5, 5, 4]], ...T5(1)], a => a.w === 45 && a.left === 2],
    ['2. 50 lb missed, back at 45 and 5s again and again: not asked at the third workout, only once the reps bring it or 28 days have passed', 'bench', [5, 5, 5], [...T5(3), [50, [2, 2, 2, 2, 2]], ...T5(3)], a => a.w === 45 && a.at === 7 && a.left == null && /Go back to 50\slb once every set hits 7 reps, or from Dec 15 on\.$/.test(a.text)],
    ['2. 15 lb dumbbells x 12 on 8 to 12, three workouts: 20 lb for the 5 reps that count there, and the way back', 'dbCurl', [3, 8, 12], T3(15, [12, 12, 12]), a => a.w === 20 && a.k === 'up' && a.min === 5 && /for 5\+ reps in every set$/.test(a.target) && /3 workouts in a row\. If set 1 is too heavy, your next sets go back to 15/.test(a.text) && !/in between/.test(a.text)],
    ['2. ... and after the fourth, 20 lb', 'dbCurl', [3, 8, 12], same(4, 15, [12, 12, 12]), a => a.w === 20],
    ['2. 10 lb dumbbells x 12, three workouts: 15 lb, a big jump that a weight in between would ease', 'dbCurl', [3, 8, 12], T3(10, [12, 12, 12]), a => a.w === 15 && a.k === 'up' && /If your gym has a weight in between, type it\./.test(a.text)],
    // A heavier load tried without being asked for, and not to be had, as the reps said: it came back down too.
    ["2. 10 lb raises x 15 on 12 to 15, and two weeks ago a set of 15 lb of the lifter's own gave 5: 10 lb again, not 15", 'dbLateral', [3, 12, 15], [...T3(10, [15, 15, 15]), [10, [[15, 5], [10, 15], [10, 15]]], [10, [15, 15, 15]]], a => a.w === 10 && a.next === 15 && a.left == null],
    ['2. ... and once 15 lb gave 12 that day, it is asked for', 'dbLateral', [3, 12, 15], [...T3(10, [15, 15, 15]), [10, [[15, 12], [10, 15], [10, 15]]], [10, [15, 15, 15]]], a => a.w === 15],
    ['2. a guard: a top set of 3 at 195 before 185 x 12s, which say 195 can be done, holds nothing back', 'bench', [4, 8, 12], [[185, [12, 12, 11]], [185, [[195, 3], [185, 12], [185, 12], [185, 12]]]], a => a.w === 195],
    // One bad day at a load every set was in the plan at the time before.
    ['2. one bad day, 225 x 2, 2, 2 after 225 x 5, 5, 5: 225 once more', 'bench', [3, 5, 5], [[225, [5, 5, 5]], [225, [2, 2, 2]]], a => a.w === 225 && a.min === 5],
    ['2. a second in a row: down to 205, where a best single of 231 gives 5', 'bench', [3, 5, 5], [[225, [5, 5, 5]], [225, [2, 2, 2]], [225, [2, 2, 2]]], a => a.w === 205 && a.min === 5],
    ['2. one where the app lowered the sets left, 225 x 0, then 195 x 8, 8: 225 once more', 'bench', [3, 5, 8], [[225, [5, 5, 5]], [195, [[225, 0], 8, 8], { goal: { w: 225 } }]], a => a.w === 225],
    ['2. the same again: 195, where the sets left were done', 'bench', [3, 5, 8], [[225, [5, 5, 5]], [195, [[225, 0], 6, 6], { goal: { w: 225 } }], [195, [[225, 0], 6, 6], { goal: { w: 225 } }]], a => a.w === 195],
    // The app lowers the sets left and one of them falls short: the load asked for failed all the same.
    ['2. 225 x 1, then 190 x 5, 5, 5, 4, after 225 x 5, 5, 5, 5, 4 on 5 x 5: 225 once more', 'bench', [5, 5, 5], [[225, [5, 5, 5, 5, 4]], [190, [[225, 1], 5, 5, 5, 4], { goal: { w: 225 } }]], a => a.w === 225],
    ['2. ... the same day again: down, where it asked 225 every time', 'bench', [5, 5, 5], [[225, [5, 5, 5, 5, 4]], [190, [[225, 1], 5, 5, 5, 4], { goal: { w: 225 } }], [190, [[225, 1], 5, 5, 5, 4], { goal: { w: 225 } }]], a => a.w < 225],
    ['2. ... and after a step up, 230 x 2, then 200 x 5, 5, 5, 4: back to 225, done the time before', 'bench', [5, 5, 5], [[225, [5, 5, 5, 5, 5]], [200, [[230, 2], 5, 5, 5, 4], { goal: { w: 230 } }]], a => a.w === 225],
    ['2. ... on 8 to 12: 185 x 4, then 155 x 8, 7, twice after 185 x 9, 8, 8: down', 'bench', [3, 8, 12], [[185, [9, 8, 8]], [155, [[185, 4], 8, 7], { goal: { w: 185 } }], [155, [[185, 4], 8, 7], { goal: { w: 185 } }]], a => a.w < 185],
    // The same where the load asked for was missed by less: a set of 3 or 4 there, then the sets left lowered. Not a day left early.
    ['2. 225 x 5s, then 230 x 4, 3 and 205 x 5, 5, 5 on 5 x 5: 230 once more', 'bench', [5, 5, 5], [[225, [5, 5, 5, 5, 5]], ...LOW5(1)], a => a.w === 230],
    ['2. ... twice: 230 a third time', 'bench', [5, 5, 5], [[225, [5, 5, 5, 5, 5]], ...LOW5(2)], a => a.w === 230],
    ['2. ... three times: 205, a tenth off, where it asked 230 every time', 'bench', [5, 5, 5], [[225, [5, 5, 5, 5, 5]], ...LOW5(3)], a => a.w === 205 && a.to === 230 && a.min === 5],
    ['2. ... and where one of the three was failed outright, 230 x 2, then 205s', 'bench', [5, 5, 5], [[230, [5, 5, 5, 5, 4]], [205, [[230, 2], 5, 5, 5, 5], { goal: { w: 230 } }], ...LOW5(2)], a => a.w === 205],
    ['2. ... 120 x 3, 2, then 105 x 5 on 3 x 5, three times after 115 x 5s: down', 'ohp', [3, 5, 5], [[115, [5, 5, 5]], ...same(3, 120, [3, 2, [105, 5]]).map(x => [...x, { goal: { w: 120 } }])], a => a.w < 120 && a.w >= 105],
    ['2. ... on 8 to 12: 185 x 7, 6, then 165 x 8, three times after 185 x 9, 8, 8: down', 'bench', [3, 8, 12], [[185, [9, 8, 8]], ...same(3, 185, [7, 6, [165, 8]]).map(x => [...x, { goal: { w: 185 } }])], a => a.w < 185 && a.w >= 165],
    ['2. ... and 185 x 5, then 160 x 8, 8: down', 'bench', [3, 8, 12], [[185, [9, 8, 8]], ...same(3, 185, [5, [160, 8], [160, 8]]).map(x => [...x, { goal: { w: 185 } }])], a => a.w < 185 && a.w >= 160],
    ['2. a guard: gaining there, 5, then 6, then 7 before the lighter sets: it stays', 'bench', [3, 8, 12], [[185, [9, 8, 8]], ...[5, 6, 7].map(r => [185, [r, [160, 8], [160, 8]], { goal: { w: 185 } }])], a => a.w === 185],
    ['2. a guard: 50 lb for 5 x 5 after three workouts of 5s at 45, missed once with the sets left lowered: 50 once more', 'bench', [5, 5, 5], [...T5(3), [50, [3, 2, [45, 5], [45, 5], [45, 5]], { goal: { w: 50 } }]], a => a.w === 50],
    ['2. ... and a fourth, 230 typed over the 205 it asked: 205 still', 'bench', [5, 5, 5], [[225, [5, 5, 5, 5, 5]], ...LOW5(3), [230, [4, 3, 3, [205, 5], [205, 5]], { goal: { w: 205, to: 230 } }]], a => a.w === 205],
    ['2. a guard: one set of 7 there becoming three is a gain, 185 x 7, then 165s, twice, then 185 x 7, 7, 7: it stays', 'bench', [3, 8, 12], [[185, [9, 8, 8]], ...same(2, 185, [7, [165, 8], [165, 8]]).map(x => [...x, { goal: { w: 185 } }]), [185, [7, 7, 7], { goal: { w: 185 } }]], a => a.w === 185],
    // A step up missed once and then made in one set there is no failed step, though the sets left were done lighter.
    ['2. 50 lb dumbbells x 12s, 55 x 7 and 50s, then 55 x 9 and 50s: 55 again, where it asked for 13s at 50 first', 'dbBench', [3, 8, 12], [[50, [12, 12, 12]], [55, [7, [50, 11], [50, 10]], { goal: { w: 55 } }], [55, [9, [50, 12], [50, 12]], { goal: { w: 55 } }]], a => a.w === 55],
    ['2. ... 5 x 5: 225s, 230 x 4 and 225s, then 230 x 5 and 225s: 230 again', 'bench', [5, 5, 5], [[225, [5, 5, 5, 5, 5]], ...[4, 5].map(r => [230, [r, [225, 5], [225, 5], [225, 5], [225, 5]], { goal: { w: 230 } }])], a => a.w === 230],
    // Missed by a lot, two reps of five: too heavy, whatever came after.
    ['2. 230 x 2 after 225 x 5s, and left: back to 225, where it asked 230 every time', 'bench', [5, 5, 5], [[225, [5, 5, 5, 5, 5]], [230, [2], { goal: { w: 230 } }]], a => a.w === 225],
    ['2. ... on 8 to 12, 185 x 4 and left, after 185 x 9, 8, 8: 185 once more', 'bench', [3, 8, 12], [[185, [9, 8, 8]], [185, [4], { goal: { w: 185 } }]], a => a.w === 185],
    ['2. ... twice: down', 'bench', [3, 8, 12], [[185, [9, 8, 8]], ...same(2, 185, [4]).map(x => [...x, { goal: { w: 185 } }])], a => a.w < 185],
    // A load brought down a tenth or more and missed too, the sets left lowered: not a workout done lighter on purpose, which would say nothing of it.
    ['2. 125 missed after 130 x 5s, then the 115 it asked x 2, 100 x 5, 5, two workouts: down from 115, where it asked 115 every time', 'bench', [3, 5, 5], twice([[115, [5, 5, 5]], ...same(2, 130, [5, 5, 4]), [100, [[125, 0], 5, 5], { goal: { w: 125 } }], ...same(2, 115, [2, [100, 5], [100, 5]]).map(x => [...x, { goal: { w: 115 } }])]), a => a.w < 115 && a.w >= 100],
    ['2. ... 115 missed by less, 3 reps, three workouts: 105, where it asked for 130 again', 'bench', [3, 5, 5], twice([...same(2, 130, [5, 5, 4]), ...same(3, 115, [3, [100, 5], [100, 5]]).map(x => [...x, { goal: { w: 115 } }])]), a => a.w === 105 && a.to === 115],
    ['2. ... on 12 to 15: 30 lb x 9, then 25 x 15, 15, three workouts after 35s: 25', 'dbCurl', [3, 12, 15], twice([...same(2, 35, [13, 13, 12]), ...same(3, 30, [9, [25, 15], [25, 15]]).map(x => [...x, { goal: { w: 30 } }])]), a => a.w === 25],
    // The first sets as asked, the rest lighter by choice: the whole workout was done, so the third in a row counts as leaving early with every rep made does.
    ['2. a guard: 135 x 5, then 115 x 8, 8 by choice, twice: 135 again', 'bench', [3, 5, 5], [[125, [5, 5, 5]], [130, [5, 5, 5]], ...EARLY(2, 135, [5, [115, 8], [115, 8]])], a => a.w === 135],
    ['2. ... the third time: 140, where it asked 135 every time', 'bench', [3, 5, 5], [[125, [5, 5, 5]], [130, [5, 5, 5]], ...EARLY(3, 135, [5, [115, 8], [115, 8]])], a => a.w === 140 && /Every set at 135\slb hit 5/.test(a.text)],
    ['2. ... on 8 to 12, 55 x 12, then 50 x 12, 12, twice: 55', 'ohp', [3, 8, 12], [[55, [12, 11, 11]], ...EARLY(2, 55, [12, [50, 12], [50, 12]])], a => a.w === 55],
    ['2. ... three times: 60', 'ohp', [3, 8, 12], [[55, [12, 11, 11]], ...EARLY(3, 55, [12, [50, 12], [50, 12]])], a => a.w === 60],
    ['2. ... then 60 x 8 with the 50s after: 60 again, not 55', 'ohp', [3, 8, 12], [[55, [12, 11, 11]], ...EARLY(3, 55, [12, [50, 12], [50, 12]]), ...EARLY(1, 60, [8, [50, 12], [50, 12]])], a => a.w === 60],
    ['2. ... 200 x 5, then 180 x 5, 5, twice: 200, where it asked 185', 'bench', [3, 5, 5], [[195, [5, 5, 5]], ...EARLY(2, 200, [5, [180, 5], [180, 5]])], a => a.w === 200],
    ['2. ... three times: 205', 'bench', [3, 5, 5], [[195, [5, 5, 5]], ...EARLY(3, 200, [5, [180, 5], [180, 5]])], a => a.w === 205],
    ['2. ... one of five sets there, three times: 230', 'bench', [5, 5, 5], [[225, [5, 5, 5, 5, 4]], ...EARLY(3, 225, [5, [185, 5], [185, 5], [185, 5], [185, 5]])], a => a.w === 230],
    // In the plan at the load asked, not at its top: never read at the lighter load either.
    ['2. asked 185 on 8 to 12, 185 x 9, then 170 x 10, 10: 185 again, where it asked 170', 'bench', [3, 8, 12], [[185, [9, 8, 8]], ...EARLY(1, 185, [9, [170, 10], [170, 10]])], a => a.w === 185 && a.total === 25],
    ['2. ... three times: 185, more than 9 in that set', 'bench', [3, 8, 12], [[185, [9, 8, 8]], ...EARLY(3, 185, [9, [170, 10], [170, 10]])], a => a.w === 185 && a.total === 9],
    ['2. ... a step up to 195 done for 8, 9, then 10 before 185s: 195 still, where it went back to 185', 'bench', [3, 8, 12], [[185, [12, 12, 12]], ...[8, 9, 10].flatMap(n => EARLY(1, 195, [n, [185, 10], [185, 10]]))], a => a.w === 195],
    ['2. ... on 12 to 15, 160 x 12, then 130 x 15, 15: 160 again, however often', 'bench', [3, 12, 15], [[150, [15, 15, 15]], ...EARLY(4, 160, [12, [130, 15], [130, 15]])], a => a.w === 160],
    ['2. ... one planned set left out every time, 55 x 12, then 50 x 12, three times: 60', 'ohp', [3, 8, 12], [[55, [12, 11, 11]], ...EARLY(3, 55, [12, [50, 12]])], a => a.w === 60],
    ['2. ... 230 x 5 four times, then 205 x 4, twice: 230', 'bench', [5, 5, 5], [[225, [5, 5, 5, 5, 5]], ...EARLY(2, 230, [5, 5, 5, 5, [205, 4]])], a => a.w === 230],
    ['2. ... the third time: 235, a short lighter set takes nothing from four at 230', 'bench', [5, 5, 5], [[225, [5, 5, 5, 5, 5]], ...EARLY(3, 230, [5, 5, 5, 5, [205, 4]])], a => a.w === 235],
    ['2. ... far lighter sets, 140 x 5, 5, then two, three and one of 115 to 120: 145, none of them read as a lighter day', 'latPull', [5, 5, 5], [[170, [5, 4, [135, 5], [135, 5], [135, 5]]], ...[[120, 120], [115, 115, 115], [120]].flatMap(xs => EARLY(1, 140, [5, 5, ...xs.map(x => [x, 5])]))], a => a.w === 145],
    ['2. ... the first day back at 45 lb after 50 was missed, 45 x 5, 5, then 40s: 45 again, not 50', 'bench', [5, 5, 5], [...T5(3), [50, [2, 0, 0, 0, 0], { goal: { w: 50 } }], ...EARLY(1, 45, [5, 5, [40, 5], [40, 5], [40, 5]])], a => a.w === 45],
    // A heavy single for its own sake: held against the lift only while its reps now say that load gives too few.
    ['2. a guard: 155 x 1 of the lifter\'s own before 135 x 5s, then 135 x 10s: 160, where a best single of 180 gives 5', 'bench', [5, 5, 5], [[135, [5, 5, 5, 5, 5]], [135, [[155, 1], 5, 5, 5, 5, 5]], [135, [10, 10, 10, 10, 10]]], a => a.w === 160],
    ['2. a guard: 170 typed for every set where 185 was asked: 170 is where the lift is', 'bench', [3, 8, 12], [[185, [9, 8, 8]], ...EARLY(1, 185, [[170, 10], [170, 10], [170, 10]])], a => a.w === 170],
    ['2. a guard: ... with the lighter sets under the plan, 55 x 12, then 50 x 6, 6: never 60', 'ohp', [3, 8, 12], [[55, [12, 11, 11]], ...EARLY(3, 55, [12, [50, 6], [50, 6]])], a => a.w < 60],
    ['2. a guard: ... with a set at the load asked short of the top, 55 x 12, 7, then 50 x 12: 55', 'ohp', [3, 8, 12], [[55, [12, 11, 11]], ...EARLY(3, 55, [12, 7, [50, 12]])], a => a.w === 55],
    ['2. a guard: ... or one set of 12 at 55 and left: 55, however often', 'ohp', [3, 8, 12], [[55, [12, 11, 11]], ...EARLY(4, 55, [12])], a => a.w === 55],
    ['2. a guard: a single of 275 where 235 was asked, and left, is no miss of 235', 'bench', [3, 8, 12], [[225, [12, 12, 12]], [275, [1], { goal: { w: 235 } }]], a => a.w === 235],
    ['2. a guard: ... nor with one lighter set after it', 'bench', [3, 8, 12], [[225, [12, 12, 12]], [275, [1, [225, 8]], { goal: { w: 235 } }]], a => a.w === 235],
    ['2. left early after 230 x 4, 3, three times, nothing done lighter: a miss like any other, so 205', 'bench', [5, 5, 5], [[225, [5, 5, 5, 5, 5]], ...same(3, 230, [4, 3]).map(x => [...x, { goal: { w: 230 } }])], a => a.w === 205 && a.to === 230],
    ['2. lighter sets on the way up, 185 x 5, 205 x 5, then 230 x 4 and left, three times: 205', 'bench', [5, 5, 5], [[225, [5, 5, 5, 5, 5]], ...same(3, 230, [[185, 5], [205, 5], 4]).map(x => [...x, { goal: { w: 230 } }])], a => a.w === 205 && a.to === 230],
    ['2. a guard: lighter sets by the lifter\'s own choice, 225 x 5, 5, then 190 x 8, 8, 8: no load came down', 'bench', [5, 5, 5], [[225, [5, 5, 5, 5, 4]], [225, [5, 5, [190, 8], [190, 8], [190, 8]], { goal: { w: 225 } }]], a => a.w === 225],
    // A day under the lift's usual sets no target of its own, but reps missed on it take back the step up the day before it brought.
    ['2. 470 x 5, 480 x 0, then 470 x 3 on 1 x 5: 470 again, not 475', 'deadlift', [1, 5, 5], [[465, [5]], [470, [5]], [480, [0]], [470, [3]]], a => a.w === 470 && a.min === 5 && /You missed reps at 470\slb last time\. Give it another go\.$/.test(a.text)],
    ['2. ... on 3 x 5 too: 470 x 5, 5, 5, 480 x 0, then 470 x 3, 3, 3', 'deadlift', [3, 5, 5], [[465, [5, 5, 5]], [470, [5, 5, 5]], [480, [0, 0, 0]], [470, [3, 3, 3]]], a => a.w === 470 && a.min === 5],
    ['2. ... and one set of 155 x 8 three times, then 7, then 6: 155, not 160', 'backSquat', [1, 8, 8], [...same(3, 155, [8]), [155, [7]], [155, [6]]], a => a.w === 155],
    ['2. ... and missed at a load under it, 315 x 5s, then 285 x 3s: back to 315, not 320', 'backSquat', [3, 5, 5], [[310, [5, 5, 5]], [315, [5, 5, 5]], [285, [3, 3, 3]]], a => a.w === 315 && /You missed reps at 285\slb last time\. You've done 5\+ reps at 315\slb, so go back to that\.$/.test(a.text)],
    ['2. ... at a load asked again, 45 x 5s, then 45 x 3s: told as missed, not as every set reached', 'bench', [5, 5, 5], [...T5(1), [45, [3, 3, 3, 3, 3]]], a => a.w === 45 && /^You missed reps at 45\slb last time\. Give it another go\.$/.test(a.text)],
    ['2. ... and by its date where the lift was done for other reps since', 'deadlift', [1, 5, 5], [[465, [5]], [470, [5]], [480, [0]], [470, [3]], [400, [8, 8, 8], { rr: [8, 8] }]], a => a.w === 470 && /^You missed reps at 470\slb on Nov 23\. Give it another go\.$/.test(a.text)],
    // Sets done for the reps the plan asked then are no miss of the reps it asks now.
    ['2. 365 x 5s on 3 x 5, three workouts, and the plan made 6s: 350, for what 365 was done for, no reps missed', 'deadlift', [3, 6, 6], same(3, 365, [5, 5, 5]).map(x => [...x, { rr: [5, 5] }]), a => a.w === 350 && a.to == null && /365\slb was for 5/.test(a.text) && !/missed/.test(a.text)],
    ['2. ... 225 x 5s made 8s: lighter, no reps missed', 'bench', [3, 8, 8], same(3, 225, [5, 5, 5]).map(x => [...x, { rr: [5, 5] }]), a => a.w < 225 && a.w >= 200 && /225\slb was for 5/.test(a.text) && !/missed/.test(a.text)],
    // Back in one range of a lift trained for other reps meanwhile: eased once, as after any break, and on from there.
    ['2. a guard: 350 x 5s, then five weeks of 8s, back at 5s: 315', 'bench', [3, 5, 5], IDLE(), a => a.w === 315 && /^Back after 6 weeks/.test(a.text)],
    ['2. ... done as asked: 320, where it was back after 6 weeks again at every workout', 'bench', [3, 5, 5], [...IDLE(), [315, [5, 5, 5]]], a => a.w === 320 && !/Back after/.test(a.text)],
    ['2. ... and up from there', 'bench', [3, 5, 5], [...IDLE(), [315, [5, 5, 5]], [325, [5, 5, 5]]], a => a.w === 335 && !/Back after/.test(a.text)],
    ['2. a guard: 470 x 5 made again after the 480: 475', 'deadlift', [1, 5, 5], [[465, [5]], [470, [5]], [480, [0]], [470, [5]]], a => a.w === 475],
    // The same where only some of that time's sets were in the plan: what was lifted last week says more than one bad day.
    ['2. one bad day, 185 x 4, 4, 3 after 185 x 8, 7, 7 on 8 to 12: 185 once more, for more than the 22 reps before it', 'bench', [3, 8, 12], [[185, [8, 7, 7]], [185, [4, 4, 3]]], a => a.w === 185 && a.k === 'beat' && a.total === 22],
    ['2. ... and 225 x 2s on 5 x 5 after 5, 5, 5, 5, 4: 225 once more, for more than 24', 'bench', [5, 5, 5], [[225, [5, 5, 5, 5, 4]], [225, [2, 2, 2, 2, 2]]], a => a.w === 225 && a.total === 24],
    ['2. ... a second in a row: down', 'bench', [3, 8, 12], [[185, [8, 7, 7]], [185, [4, 4, 3]], [185, [4, 4, 3]]], a => a.w < 185 && /too heavy/.test(a.text)],
    ['2. ... and a third miss in a row is no bad day: 135 x 5, 4, 4, then 5, 3, 4, then 2, 2, 1: down', 'ohp', [3, 5, 5], [[135, [5, 4, 4]], [135, [5, 3, 4]], [135, [2, 2, 1]]], a => a.w < 135],
    ['2. a guard: 30 lb x 6, 6, 6 on 8 to 12, then 4s: no set was ever in the plan there, so it comes down', 'dbCurl', [3, 8, 12], [[30, [6, 6, 6]], [30, [4, 4, 4]]], a => a.w === 25],
    // Too heavy, and a load done in the plan says more than an estimate.
    ['2. 230 x 2, 2, 2 after 225 x 5, 5, 5: back to 225, not to the 210 of an estimate', 'bench', [3, 5, 5], [[225, [5, 5, 5]], [230, [2, 2, 2]]], a => a.w === 225 && a.min === 5],
    ['2. but where 225 was missed since, the estimate decides: 210', 'bench', [3, 5, 5], [[225, [5, 5, 5]], [225, [5, 4, 4]], [230, [2, 2, 2]]], a => a.w === 210],
    ['2. 235 lb with every set missed, after 225 x 10 on 6 to 10: back to 225', 'bench', [3, 6, 10], [[225, [10, 10, 10]], [235, [0, 0, 0]]], a => a.w === 225 && /235\slb was too heavy/.test(a.text)],
    ['2. a guard: a set of 4 where 6 was asked, over the floor: the load stays', 'bench', [3, 6, 8], [[185, [8, 8, 8]], [195, [4, 4, 3]]], a => a.w === 195],
    ['2. a guard: 195 x 5, 5, 5 on 6 to 8, 6s done there before: 195, the same 18 to beat', 'bench', [3, 6, 8], [[185, [8, 8, 8]], [195, [6, 6, 6]], [195, [6, 6, 6]], [195, [5, 5, 5]]], a => a.w === 195 && a.total === 18],
    ['2. a guard: left early after one short set is not failing', 'bench', [3, 6, 8], [[185, [8, 8, 8]], [195, [6, 6, 6]], [195, [3]]], a => a.w === 195],
    // A range, every set under it, three workouts with nothing gained.
    ['2. 30 lb x 6, 6, 6 on 8 to 12 three times: 25 lb', 'dbCurl', [3, 8, 12], T3(30, [6, 6, 6]), a => a.w === 25],
    ['2. a guard: gaining there, 5s, then 6s, then 7s: it stays', 'dbCurl', [3, 8, 12], [[30, [5, 5, 5]], [30, [6, 6, 6]], [30, [7, 7, 7]]], a => a.w === 30],
    ['2. a guard: 15 lb x 9 on 12 to 15 three times, where 10 lb would be 20 reps: it stays', 'dbLateral', [3, 12, 15], T3(15, [9, 9, 8]), a => a.w === 15],
    // Left early with every rep made: the third in a row like that counts, where at least half the planned sets were done.
    ['2. 230 x 5 four sets of five and left, twice: 230 again', 'bench', [5, 5, 5], [[225, [5, 5, 5, 5, 5]], ...EARLY(2, 230, [5, 5, 5, 5])], a => a.w === 230],
    ['2. ... the third time: 235', 'bench', [5, 5, 5], [[225, [5, 5, 5, 5, 5]], ...EARLY(3, 230, [5, 5, 5, 5])], a => a.w === 235],
    ['2. a guard: one set of five and left says nothing, however often: 230', 'bench', [5, 5, 5], [[225, [5, 5, 5, 5, 5]], ...EARLY(4, 230, [5])], a => a.w === 230],
    ['2. ... on 8 to 12, 185 x 7 and left, three times: 175', 'bench', [3, 8, 12], [[185, [9, 8, 8]], ...EARLY(3, 185, [7])], a => a.w === 175],
    ['2. ... 185 x 8, 5, then 160 x 8, three times: a set of 8 fits the plan, so 185', 'bench', [3, 8, 12], [[185, [9, 8, 8]], ...EARLY(3, 185, [8, 5, [160, 8]])], a => a.w === 185],
    ['2. ... 225 x 5, 4 and left, three times: 200, then back up', 'bench', [5, 5, 5], [[225, [5, 5, 5, 5, 5]], ...EARLY(3, 225, [5, 4])], a => a.w === 200 && a.to === 225],
    // One step a lift, by how it is loaded and how heavy it is: the table V agreed, 2026-12-27.
    ['2. a leg press at 360 lb x 12s: 380', 'legPress', [3, 8, 12], [[360, [12, 12, 12]]], a => a.w === 380],
    ['2. ... on 5 x 5, where 20 lb is too far: 370', 'legPress', [5, 5, 5], [[360, [5, 5, 5, 5, 5]]], a => a.w === 370],
    ['2. ... at 180 lb: 190', 'legPress', [3, 8, 12], [[180, [12, 12, 12]]], a => a.w === 190],
    ['2. ... at 90 lb: 95', 'legPress', [3, 8, 12], [[90, [12, 12, 12]]], a => a.w === 95],
    ['2. ... at 365 lb, off the tens: 385', 'legPress', [3, 8, 12], [[365, [12, 12, 12]]], a => a.w === 385],
    ['2. ... 380 lb missed after 360: 370 next', 'legPress', [3, 8, 12], [[360, [12, 12, 12]], [380, [4, 4, 3]], [360, [12, 12, 12]]], a => a.w === 370],
    ['2. ... and from 370, 380 again and not 390', 'legPress', [3, 8, 12], [[360, [12, 12, 12]], [380, [4, 4, 3]], [370, [12, 12, 12]]], a => a.w === 380],
    ['2. ... in kg, 160 x 12s: 170', 'legPress', [3, 8, 12, 'kg'], [[160, [12, 12, 12]]], a => a.w === 170],
    ['2. a bench at 95 lb x 12s: 100, since 10 lb is over a tenth of it', 'bench', [3, 8, 12], [[95, [12, 12, 12]]], a => a.w === 100],
    ['2. ... at 185 lb: 195', 'bench', [3, 8, 12], [[185, [12, 12, 12]]], a => a.w === 195],
    // A plan changed since the last workout.
    ['2. 225 x 5 on 5 x 5, the plan now 8 to 12: 200 at once', 'bench', [3, 8, 12], [[215, [5, 5, 5], { rr: [5, 5] }], [225, [5, 5, 5], { rr: [5, 5] }]], a => a.w === 200 && a.min === 8],
    // One number of reps, missed three workouts running: the load nearest a tenth off.
    ['2. 225 on 5 x 5 with a set missed three times: 200, to get back to 225', 'bench', [5, 5, 5], T3(225, [5, 5, 5, 5, 4]), a => a.w === 200 && a.to === 225 && a.min === 5 && /^200\slb for 5\b/.test(a.target) && /You missed reps at 225\slb 3 workouts in a row\. Go lighter, then work back up to it\./.test(a.text)],
    ['2. a guard: twice is not three times', 'bench', [5, 5, 5], same(2, 225, [5, 5, 5, 5, 4]), a => a.w === 225],
    ['2. the third left early after a miss is one of them', 'bench', [5, 5, 5], [...same(2, 225, [5, 5, 5, 5, 4]), [225, [5, 4]]], a => a.w === 200],
    ['2. on the way back up, 200 x 5 done: 205, the step a bench at 200 takes for 5s', 'bench', [5, 5, 5], [...T3(225, [5, 5, 5, 5, 4]), [200, [5, 5, 5, 5, 5], { goal: { w: 200, to: 225 } }]], a => a.w === 205],
    ['2. and from 220, 225, never past it', 'bench', [5, 5, 5], [...T3(225, [5, 5, 5, 5, 4]), [200, [5, 5, 5, 5, 5], { goal: { w: 200, to: 225 } }], [210, [5, 5, 5, 5, 5]], [220, [5, 5, 5, 5, 5]]], a => a.w === 225],
    ['2. a 55 lb press: 50', 'ohp', [5, 5, 5], T3(55, [5, 5, 5, 5, 4]), a => a.w === 50 && a.to === 55],
    ['2. 100 kg: 90', 'bench', [5, 5, 5, 'kg'], T3(100, [5, 5, 5, 5, 4]), a => a.w === 90 && a.to === 100],
    ['2. 20 lb dumbbells on 5 x 5, 4s three times, 15 lb a quarter off: it stays, 12 reps to beat', 'dbCurl', [3, 5, 5], T3(20, [4, 4, 4]), a => a.w === 20 && a.total === 12],
    // At 180 lb, 225 lb moved: a tenth off is 202.5, 22.5 lb of it added, 20 on the lift's steps.
    ['2. a pull-up at 45 lb on 5 x 5, missed three times: a tenth of the whole load, bodyweight with it', 'pullup', [5, 5, 5], T3(45, [5, 5, 4, 4, 4]), a => a.w === 20 && a.to === 45],
    // A step that came back down, 28 days.
    ['2. 25 lb after 20 x 12 and a 25 that came back: one more rep a set than before it first', 'dbCurl', [3, 8, 12], [[20, [13, 13, 13]], [25, [4, 4, 3]], [20, [13, 13, 13]]], a => a.w === 20 && a.at === 14],
    ['2. at 14 in every set, 25 lb again', 'dbCurl', [3, 8, 12], [[20, [13, 13, 13]], [25, [4, 4, 3]], [20, [14, 14, 14]]], a => a.w === 25],
    ['2. a bar, 235 come back down to 225: 230 this time', 'bench', [3, 6, 10], [[225, [10, 10, 10]], [235, [3, 3, 3]], [225, [10, 10, 10]]], a => a.w === 230],
    ['2. over 28 days on, it is forgotten: 235', 'bench', [3, 6, 10], [[225, [10, 10, 10], { date: '2026-10-05' }], [235, [3, 3, 3], { date: '2026-10-12' }], [225, [9, 9, 9], { date: '2026-10-19' }], [225, [10, 10, 9], { date: '2026-11-09' }], [225, [10, 10, 10], { date: '2026-11-30' }]], a => a.w === 235],
    // Well past the plan, and rated easy.
    ['2. 225 x 9 on 5 x 5: straight to 255, what it gives 5 at, not one step', 'bench', [3, 5, 5], [[225, [9, 9, 9]]], a => a.w >= 245 && a.w <= 260],
    ['2. a 100 lb stack x 8 on 8 to 12, rated 5 in reserve on a plan of 1: 110', 'legExt', [3, 8, 12], [[100, [8, 8, 8], { rir: [5, 5, 5] }]], a => a.w === 110 && a.k === 'easy'],
    // Nothing heavier, lighter or loaded.
    ['2. push-ups x 20 on 10 to 20: 20 or more, no load added', 'pushup', [3, 10, 20], [[0, [20, 19, 18]], [0, [20, 20, 20]]], a => a.w === 0 && a.k === 'more' && a.min === 20 && a.next == null],
    ...[['deload', { deload: true }], ['light', { light: true }]].flatMap(([k, o]) => [['ohCableExt', 10], ['machPress', 10], ['ohCableExt', 5]].map(([id, w]) => [`2. ${id} at ${w} lb on a ${k} day: ${w}, not 0`, id, [3, 8, 12], [[w, [10, 10, 10]], [w, [11, 10, 10]]], a => a.w === w, o])),
    // Every set missed is a workout: not the same load for ever, nor a first time again.
    ['2. 225 with every set missed twice after 225 x 5, 5, 5: down', 'bench', [3, 5, 5], [[225, [5, 5, 5]], [225, [0, 0, 0]], [225, [0, 0, 0]]], a => a.w < 225 && a.w >= 180],
    ['2. a lift never done but missed, 225 x 0: lighter, not "pick a load"', 'bench', [3, 5, 5], [[225, [0, 0, 0]]], a => a.w != null && a.w < 225 && /225\slb was too heavy/.test(a.text)]
  ]);

  // ---- 3. The sets left. No reps is read as one, a best single of 225: 5 reps with the plan's 2 to spare and one for tiredness is 180.
  if (run(3)) {
    const left = (id, plan, last, set, more = {}) => ({ id, plan, last, set, ...more });
    const list = [
      ['3. 225 x 0 on 5s, 225 x 5 last time: 180 for the sets left', left('bench', [3, 5, 5, 2], [225, [5, 5, 5]], [225, 0]), g => g && g.w === 180 && !g.up && /stopped at 0/.test(g.why)],
      ['3. a guard: 225 x 4, one short: nothing moves', left('bench', [3, 5, 5, 2], [225, [5, 5, 5]], [225, 4]), g => !g],
      ['3. 225 x 3, two short: down', left('bench', [3, 5, 5, 2], [225, [5, 5, 5]], [225, 3]), g => g && g.w < 225 && g.w >= 195 && !g.up],
      ['3. 140 lb x 3 on 5 x 5 the first time there, the fewest that are fine: nothing moves', left('bench', [5, 5, 5, 2], [135, [5, 5, 5, 5, 5]], [140, 3]), g => !g],
      ['3. 140 lb x 2 there: down, to 135 or less', left('bench', [5, 5, 5, 2], [135, [5, 5, 5, 5, 5]], [140, 2]), g => g && !g.up && g.w <= 135 && g.w >= 115],
      ['3. 30 lb x 6 on 8 to 12, the 6 it was expected to give: nothing moves', left('dbCurl', [3, 8, 12, 1], [25, [12, 12, 12]], [30, 6]), g => !g],
      ['3. 30 lb x 3 there: 20, as 25 would be 7', left('dbCurl', [3, 8, 12, 1], [25, [12, 12, 12]], [30, 3]), g => g && g.w === 20 && !g.up],
      ['3. a guard: 10 lb x 6 on 8 to 12, where 5 lb would be 19 reps: it stays', left('dbCurl', [3, 8, 12, 1], [10, [8, 8, 8]], [10, 6]), g => !g],
      ['3. a guard: 100 lb x 13 on 8 to 12, one past: nothing moves', left('legExt', [3, 8, 12, 1], [100, [11, 11, 10]], [100, 13]), g => !g],
      ['3. 100 lb x 18: up, a quarter at most', left('legExt', [3, 8, 12, 1], [100, [11, 11, 10]], [100, 18]), g => g && g.up && g.w > 100 && g.w <= 125],
      ['3. 100 lb x 10 with 5 left on a plan of 1: up', left('legExt', [3, 8, 12, 1], [100, [11, 11, 10]], [100, 10], { rir: 5 }), g => g && g.up && g.w === 110 && /5 reps in reserve|5 reps to spare/.test(g.why)],
      ['3. 10 lb x 9 with 5 left, where 20 lb is twice the load: 10 lb for 12 or more', left('legExt', [3, 8, 12, 1], [10, [9, 9, 9]], [10, 9], { rir: 5 }), g => g && g.w === 10 && g.r === 12]
    ];
    const got = await P.page.evaluate(([list, TODAY]) => {
      const L = window.__ironlog, LB = 0.45359237, base = JSON.parse(JSON.stringify(L.state));
      return list.map(({ id, plan: [sets, lo, hi, rir], last, set, rir: rated }) => {
        const s = JSON.parse(JSON.stringify(base)); s.draft = null; s.settings.unit = 'lb'; s.settings.rirMode = 'int';
        s.sessions = [{ id: 'k0', date: '2026-11-30', dayIdx: 0, dayId: 'A', dayName: 'x', routineId: 'R1', notes: '', ex: [{ exId: id, rr: [lo, hi], ps: sets, sets: last[1].map(r => ({ w: last[0] * LB, u: 'lb', r, rir: null })) }] }];
        L.state = L.normalize(s); L.invalidate();
        const b = L.newBlock(id, { sets, repMin: lo, repMax: hi, rir, rest: 90 }, { before: TODAY });
        Object.assign(b.sets[0], { w: set[0] * LB, u: 'lb', r: set[1], rir: rated ?? null, done: true });
        const n = L.nextSets(b, 0, L.lastRFor ? L.lastRFor(b, 0) : last[1][0]);
        return n ? { w: Math.round((n.w / LB) * 100) / 100, r: n.r, up: n.up, why: n.why } : null;
      });
    }, [list.map(x => x[1]), TODAY]);
    list.forEach(([what, , want], i) => ok(want(got[i]), what, got[i]));
    // By taps: no reps in the first set, and the next two ask for less, said on the card, and saved so.
    const Q = await open(FILE, { rir: 'hide', clock: TODAY + 'T10:00:00' });
    await Q.page.evaluate(TODAY => {
      const L = window.__ironlog, S = L.state, LB = 0.45359237;
      Object.assign(S.settings, { onboarded: true, unit: 'lb', autoDone: false, timerMode: 'off', rirMode: 'off' });
      S.routines = [{ id: 'R1', name: 'M', schedule: 'weekly', days: [{ id: 'D1', name: 'Day', items: [{ uid: 'u1', exId: 'bench', sets: 3, repMin: 5, repMax: 5, rir: 2, rest: 120, ss: null }] }] }]; S.activeRoutineId = 'R1';
      S.sessions = [{ id: 'h0', date: '2026-11-30', dayIdx: 0, dayId: 'D1', dayName: 'Day', routineId: 'R1', notes: '', ex: [{ exId: 'bench', rr: [5, 5], ps: 3, sets: [5, 5, 4].map(r => ({ w: 225 * LB, u: 'lb', r, rir: null })) }] }];
      for (const k of ['installLater', 'tipWake', 'rirTip']) localStorage.setItem(L.KEY + '.' + k, '1');
      L.state = L.normalize(S); L.invalidate(); L.saveNow(); L.ui.tab = 'today'; L.render();
    }, TODAY);
    await wait(100); await Q.page.click('#view .hero [data-act="startSession"]:not([data-light="1"])'); await wait(200);
    const loads = () => Q.page.evaluate(() => [...document.querySelectorAll('#blk-0 .sg:not(.head) [data-f="w"]')].map(e => e.value || e.placeholder).join());
    const l0 = await loads();
    await Q.page.fill('#view input[data-f="r"][data-b="0"][data-s="0"]', '0'); await Q.page.evaluate(() => document.activeElement.blur()); await wait(100);
    await Q.page.click('#view [data-act="sDone"][data-b="0"][data-s="0"]'); await wait(200);
    const l1 = await loads(), said = await Q.page.evaluate(() => (document.querySelector('#adj-0') || { innerText: '' }).innerText.replace(/\s+/g, ' '));
    ok(l0 === '225,225,225' && l1.split(',').slice(1).join() === '180,180' && /Next sets: 180\slb.*down because set 1 stopped at 0/.test(said), '3. by taps: a first set of 0 at 225 lb puts 180 in gray for the two left, and says why', { l0, l1, said });
    await Q.ctx.close(); await Q.browser.close();
  }

  /* A phone with one lift on its one day: `log` a week apart, the last a week ago, then workouts begun, done and finished by
     taps, the clock moved on to the next one. */
  const CLOCK = `(()=>{const R=Date;let off=new R('${TODAY}T10:00:00').getTime()-R.now();window.__setClock=t=>{off=new R(t).getTime()-R.now();};class D extends R{constructor(...a){if(a.length)super(...a);else super(R.now()+off);}static now(){return R.now()+off;}}window.Date=D;})();`;
  const lift = async ({ rr = [6, 10], log, light = false, sets = 3, w = 390, id = 'bench' }) => {
    const Q = await open(FILE, { w, h: 844, rir: 'off', setup: ctx => ctx.addInitScript(CLOCK) });
    await Q.page.evaluate(([rr, log, sets, TODAY, id]) => {
      const L = window.__ironlog, S = L.state, LB = 0.45359237;
      Object.assign(S.settings, { onboarded: true, unit: 'lb', autoDone: false, timerMode: 'off', rirMode: 'off' });
      S.routines = [{ id: 'R1', name: 'M', schedule: 'weekly', days: [{ id: 'D1', name: 'Day', items: [{ uid: 'u1', exId: id, sets, repMin: rr[0], repMax: rr[1], rir: 2, rest: 120, ss: null }] }] }]; S.activeRoutineId = 'R1';
      S.sessions = log.map(([w, rs], i) => ({ id: 'h' + i, date: new Date(Date.parse(TODAY + 'T12:00:00Z') - (log.length - i) * 7 * 864e5).toISOString().slice(0, 10), dayIdx: 0, dayId: 'D1', dayName: 'Day', routineId: 'R1', notes: '', ex: [{ exId: id, rr, ps: sets, sets: rs.map(r => ({ w: w * LB, u: 'lb', r, rir: null })) }] }));
      for (const k of ['installLater', 'tipWake', 'rirTip']) localStorage.setItem(L.KEY + '.' + k, '1');
      L.state = L.normalize(S); L.invalidate(); L.saveNow(); L.ui.tab = 'today'; L.render();
    }, [rr, log, sets, TODAY, id]);
    await begin(Q, light); return Q;
  };
  const begin = async (Q, light) => {
    await Q.page.evaluate(() => { const L = window.__ironlog; if (L.ui.modal) L.ACT.mClose(); L.ui.tab = 'today'; L.render(); }); await wait(100);
    if (light) await Q.page.evaluate(() => window.__ironlog.ACT.startSession({ dataset: { day: '0', light: '1' } })); else await Q.page.click('#view .hero [data-act="startSession"]:not([data-light="1"])');
    await wait(200);
  };
  const card = Q => Q.page.evaluate(() => {
    const one = s => { const e = document.querySelector(s); return e ? e.innerText.replace(/\s+/g, ' ').trim() : ''; }, off = document.querySelector('#blk-0 [data-act="bBackOff"]');
    // The strip's first cell: "Target, 185 lb" over what the sets are to give ("6+ a set"), its i left out.
    const cell = document.querySelector('#strip-0 > div'), lab = cell ? [...cell.querySelector('.l').childNodes].filter(n => n.nodeType === 3).map(n => n.textContent).join('') : '', val = cell ? cell.querySelector('.v').innerText : '';
    return { target: `${lab} ${val}`.replace(/\s+/g, ' ').trim(), offer: off ? off.closest('p').textContent.replace(/\s+/g, ' ').trim() : '', high: off ? (r => [-20, 20].every(k => document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2 + k) === off) ? 40 : 0)(off.getBoundingClientRect()) : 0, rowY: Math.round(document.querySelector('#blk-0 .sg:not(.head)').getBoundingClientRect().y), loads: [...document.querySelectorAll('#blk-0 .sg:not(.head) [data-f="w"]')].map(e => e.value || e.placeholder).join(), toast: one('#toast') };
  });
  const setsDone = async (Q, rs) => { for (let k = 0; k < rs.length; k++) { await Q.page.fill(`#view input[data-f="r"][data-b="0"][data-s="${k}"]`, String(rs[k])); await Q.page.evaluate(() => document.activeElement && document.activeElement.blur()); await wait(100); await Q.page.click(`#view [data-act="sDone"][data-b="0"][data-s="${k}"]`); await wait(120); } };
  // "Complete Workout" asks once where sets are left: saved with what is done.
  const saveIt = async Q => { await wait(250); if (await Q.page.evaluate(() => { const m = window.__ironlog.ui.modal; return !!(m && m.kind === 'finish'); })) { await Q.page.click('#modal [data-act="finSave"]'); await wait(250); } };
  const next = async (Q, date) => {
    await Q.page.click('#view [data-act="finish"]');
    await saveIt(Q);
    await wait(200); await Q.page.evaluate(d => window.__setClock(d + 'T10:00:00'), date); await begin(Q); return card(Q);
  };
  // ---- 4. "Back Off" on a stalled lift, by taps.
  if (run(4)) {
    const FLAT = same(10, 185, [8, 7, 7]);
    const Q = await lift({ log: FLAT }), a = await card(Q);
    // 185 less a tenth is 166.5: 165 on the bar.
    if (ok(/^No gain in \d+ weeks\. Back Off to 165\slb/.test(a.offer) && /185\slb/.test(a.target) && a.loads === '185,185,185', '4. ten weeks at 185 x 8, 7, 7 on 6 to 10: the usual target, and "Back Off to 165 lb" under it', a)) {
      ok(a.high >= 40, '4. its button takes a thumb over 40 px of height', a);
      await Q.page.click('#blk-0 [data-act="bBackOff"]'); await wait(250); const b = await card(Q);
      ok(/^Target, 165\slb 6\+ a set$/.test(b.target) && b.loads === '165,165,165' && !b.offer && b.rowY === a.rowY && /Undo/.test(b.toast), '4. one tap: 165 lb for 6 or more in every set, in gray in all three, the sets where they were, with Undo', { a, b });
      await Q.page.click('#toast [data-act="undo"]'); await wait(250); const c = await card(Q);
      ok(c.loads === '185,185,185' && c.offer === a.offer && c.target === a.target, '4. Undo: as it was', c);
      await Q.page.click('#blk-0 [data-act="bBackOff"]'); await wait(200); await setsDone(Q, [10, 10, 10]);
      const n = await next(Q, '2026-12-14');
      ok(/^Target, 175\slb 6\+ a set$/.test(n.target) && !n.offer, '4. done at the top of the range: 175 next, and the lift is not called stalled', n);
      await setsDone(Q, [10, 10, 10]); const m = await next(Q, '2026-12-21');
      ok(/^Target, 185\slb 6\+ a set$/.test(m.target) && !m.offer, '4. then 185, the load it was taken down from', m);
    }
    await Q.ctx.close(); await Q.browser.close();
    // The offer goes with the first set done, and the sets under the finger stay where they are.
    for (const w of [390, 320]) {
      const Z = await lift({ log: FLAT, w }), y0 = await card(Z); await setsDone(Z, [8]); const y1 = await card(Z);
      ok(!!y0.offer && !y1.offer && y0.rowY === y1.rowY, `4. at ${w} px, the first set done takes the offer away and moves no set`, { before: y0.rowY, after: y1.rowY });
      await Z.ctx.close(); await Z.browser.close();
    }
    // The narrowest phone and the longest load: the line keeps to the card, and the page to the screen.
    const N = await lift({ id: 'dbBench', log: same(10, 125, [8, 7, 7]), w: 320 }), n0 = await card(N);
    const n1 = await N.page.evaluate(() => { const e = document.querySelector('#blk-0 [data-act="bBackOff"]').closest('p'), c = document.querySelector('#blk-0').getBoundingClientRect(), last = [...e.children].map(x => x.getBoundingClientRect().right); return { page: (document.getElementById('page') || document.documentElement).scrollWidth, screen: innerWidth, line: Math.max(...last), card: c.right }; });
    ok(/^No gain in \d+ weeks\. Back Off to 1\d\d(\.5)?\slb/.test(n0.offer) && n1.page <= n1.screen && n1.line <= n1.card, '4. at 320 px, three-digit dumbbells: "Back Off" fits its card, and the page the screen', { ...n1, offer: n0.offer });
    await N.ctx.close(); await N.browser.close();
    for (const [what, o, then] of [
      ['a lift getting stronger', { log: [[165, [8, 8, 8]], [165, [10, 10, 10]], [175, [8, 8, 8]], [175, [10, 10, 10]], [185, [7, 7, 6]], [185, [8, 7, 7]], [185, [8, 8, 8]]] }],
      ['one number of reps, whose 10% is taken by itself', { log: same(10, 185, [5, 5, 5]).map((x, i) => (i === 9 ? [185, [5, 5, 4]] : x)), rr: [5, 5] }],
      ['a lighter day', { log: FLAT, light: true }],
      ['a first set done', { log: FLAT }, Z => setsDone(Z, [8])]
    ]) { const Z = await lift(o); if (then) await then(Z); const z = await card(Z); ok(!z.offer && !!z.loads, `4. a guard: no "Back Off" on ${what}`, z); await Z.ctx.close(); await Z.browser.close(); }
    // A plan of one number, over a step up: the rows ask that number, and fewer is never called beaten.
    const F = await lift({ rr: [5, 5], sets: 5, log: [[95, [5, 5, 5, 5, 5]]] });
    const rows = () => F.page.evaluate(() => [...document.querySelectorAll('#blk-0 .sg:not(.head)')].map(r => ['w', 'r'].map(f => { const e = r.querySelector(`[data-f="${f}"]`); return e.value || e.placeholder; }).join('x')).join());
    const five = w => Array(5).fill(`${w}x5`).join(), f0 = await rows();
    ok(f0 === five(100), '4. a guard: 95 lb 5 x 5 done, every row asks 100 for 5', f0);
    await setsDone(F, [3, 3, 3, 3, 3]);
    const said = await F.page.evaluate(() => document.querySelector('#blk-0').innerText.replace(/\s+/g, ' ')), f3 = await card(F), met = await F.page.evaluate(() => !!document.querySelector('#strip-0 .met'));
    // The strip still says the target, 100 lb, and is not marked reached: nothing on the card calls it beaten.
    ok(/^Target, 100\slb/.test(f3.target) && !met && !/[Bb]eaten/.test(said), '4. a guard: 3 in every set is not the target beaten', said.slice(0, 400));
    await F.page.click('#view [data-act="finish"]');
    await saveIt(F);
    await wait(200); const recap = await F.page.evaluate(() => document.body.innerText.replace(/\s+/g, ' '));
    ok(!/[Tt]arget [Bb]eaten|[Bb]eat your target/.test(recap), '4. a guard: nor does the recap say so', recap.slice(0, 500));
    await F.page.evaluate(() => window.__setClock('2026-12-14T10:00:00')); await begin(F); const f1 = await rows();
    ok(f1 === five(100), '4. a guard: and the next workout asks 100 for 5 again', f1);
    await F.ctx.close(); await F.browser.close();
    // A rep more on every set: the count on the card is of all it asks, and it is beaten once every set gave its own (NEW-577).
    for (const [did, half, end] of [[[6, 6, 6], '12 of 18 reps', 'Target beaten 18 of 18 reps'], [[6, 5, 5], '11 of 18 reps', 'Target, 25 lb 16 of 18 reps']]) {
      const M = await lift({ id: 'dbCurl', rr: [8, 12], log: [...same(3, 20, [12, 12, 12]), [25, [5, 5, 5]]] }), m0 = await card(M);
      await setsDone(M, did.slice(0, 2)); const m2 = await card(M);
      await M.page.fill('#view input[data-f="r"][data-b="0"][data-s="2"]', String(did[2])); await M.page.evaluate(() => document.activeElement.blur()); await M.page.click('#view [data-act="sDone"][data-b="0"][data-s="2"]'); await wait(150);
      const m3 = await card(M), nb = s => s.replace(/\u00a0/g, ' ');
      ok(/^Target, 25\slb \+1 a set$/.test(m0.target) && nb(m2.target) === `Target, 25 lb ${half}` && nb(m3.target) === end, `4. one more rep a set, ${did.join(', ')} done: ${end}`, [m0.target, m2.target, m3.target]);
      await M.ctx.close(); await M.browser.close();
    }
  }

  // ---- 5. Holds: seconds, with nothing to read another load by. Two thirds of 45 is 30.
  if (run(5)) {
    const H = await open(FILE, { clock: TODAY + 'T10:00:00', rir: 'hide' }), secs = a => !/reps/.test(a.text);
    await table(H, [
      ['5. a plank on 45 to 60 s, 50 s at BW+15, then 25 at BW+20: a step lighter, 45 s again', 'plank', [3, 45, 60], [[15, [50, 50, 50]], [20, [25, 25, 20]]], a => a.w >= 15 && a.w < 20 && a.min === 45 && secs(a)],
      ['5. a guard: 40 s there, over 30: it stays', 'plank', [3, 45, 60], [[15, [50, 50, 50]], [20, [40, 40, 38]]], a => a.w === 20 && secs(a)],
      ['5. a guard: a fourth, shorter hold past the plan holds no step back', 'plank', [3, 45, 60], [[10, [55, 55, 50]], [10, [60, 55, 55]], [10, [60, 60, 60, 30]]], a => a.w > 10 && a.min === 45 && secs(a)],
      ['5. a plank of 60 s with no load ever added: 60 s or more, no load', 'plank', [3, 45, 60], [[0, [60, 58, 55]], [0, [60, 60, 60]]], a => a.w === 0 && a.k === 'more' && a.min === 60 && /60s or more/.test(a.text) && secs(a)]
    ]);
    await H.ctx.close(); await H.browser.close();
  }

  // ---- 6. Limits, on one workout of three like sets. What a load gives is worked out here, by Brzycki to 10 reps and Epley past it.
  if (run(6)) {
    const seq = (a, b, k) => Array.from({ length: Math.round((b - a) / k) + 1 }, (_, i) => +(a + i * k).toFixed(2));
    const GEAR = { dumbbell_lb: [seq(5, 150, 5), [5, 10, 20, 35, 55, 100]], stack_lb: [seq(10, 400, 10), [10, 20, 40, 100, 200]], bar_lb: [seq(45, 700, 5), [45, 65, 95, 135, 225, 405]], bar_kg: [seq(20, 300, 2.5), [20, 40, 60, 100, 180]], dumbbell_kg: [seq(2, 60, 2), [2, 6, 10, 20, 40]], stack_kg: [seq(5, 200, 5), [5, 15, 40, 90]] };
    const PLANS = [[2, 2], [5, 5], [3, 5], [6, 8], [6, 10], [8, 12], [12, 15], [15, 20]];
    const all = []; for (const [gear, [, ws]] of Object.entries(GEAR)) for (const w of ws) for (const [lo, hi] of PLANS) for (let r = 0; r <= hi + 10; r++) all.push({ gear, w, lo, hi, r });
    const got = [];
    for (let k = 0; k < all.length; k += 400) got.push(...await P.page.evaluate(([cs, LIFT, TODAY]) => {
      const L = window.__ironlog, LB = 0.45359237, base = JSON.parse(JSON.stringify(L.state)); base.draft = null; base.settings.rirMode = 'off';
      return cs.map(({ gear, w, lo, hi, r }) => {
        const [g, u] = gear.split('_'), U = u === 'kg' ? 1 : LB, id = LIFT[g], n = x => x == null ? null : Math.round((x / U) * 100) / 100, plan = { sets: 3, repMin: lo, repMax: hi, rir: 1, rest: 90 };
        const day = rs => { const s = { ...base, settings: { ...base.settings, unit: u }, sessions: [{ id: 'k0', date: '2026-11-30', dayIdx: 0, dayId: 'A', dayName: 'x', routineId: 'R1', notes: '', ex: [{ exId: id, rr: [lo, hi], ps: 3, sets: rs.map(r => ({ w: w * U, u, r, rir: null })) }] }] }; L.state = L.normalize(JSON.parse(JSON.stringify(s))); L.invalidate(); };
        day([r, r, r]); const q = L.suggest(id, plan, {}), t = q.tgt || {}, y = q.why || {};
        // The sets left after a first one of `r`, at a load the plan was done at last time.
        day([lo, lo, lo]); const b = L.newBlock(id, plan, { before: TODAY }); Object.assign(b.sets[0], { w: w * U, u, r, rir: null, done: true }); const x = L.nextSets(b, 0, lo);
        return { w: n(q.w), k: y.k, at: y.at ?? null, min: t.kind === 'load' ? t.repMin : null, left: x ? n(x.w) : w, leftR: x ? x.r : null };
      });
    }, [all.slice(k, k + 400), LIFT, TODAY]));
    const e1 = (w, r) => (r <= 10 ? (w * 36) / (37 - r) : w * (1 + r / 30)), lands = (w, r, x) => { const m = e1(w, Math.max(1, r)), b = 37 - (36 * x) / m; return b <= 10 ? b : Math.max(10, 30 * (m / x - 1)); };
    const T = all.map((c, i) => ({ ...c, g: got[i] })), no = f => T.filter(f).map(x => [x.gear, x.w, `${x.lo}-${x.hi}`, x.r, x.g]);
    const has = (x, w) => GEAR[x.gear][0].some(q => Math.abs(q - w) < 1e-6), prev = (x, i) => i > 0 && x.r > 0 && T[i - 1].g.w != null ? T[i - 1].g : null;
    for (const [what, bad] of [
      ['every load asked is one the lifter has, never 0', no(x => (x.g.w == null ? !(x.r === 0 && x.w === GEAR[x.gear][0][0]) : !has(x, x.g.w)) || !has(x, x.g.left))],
      ['more reps never bring a lighter load, next time or in the sets left', no((x, i) => { const p = prev(x, i); return !!p && (x.g.w < p.w - 1e-6 || x.g.left < p.left - 1e-6); })],
      ['reps in the plan never bring the load down', no(x => x.r >= x.lo && (x.g.w < x.w - 1e-6 || x.g.left < x.w - 1e-6))],
      ['a step up gives two thirds of the plan or more by the estimate', no(x => (x.g.w > x.w + 1e-6 && lands(x.w, x.r, x.g.w) < floor(x.lo) - 1e-6) || (x.g.left > x.w + 1e-6 && lands(x.w, x.r + 1, x.g.left) - 1 < floor(x.lo) - 1e-6))],
      ['a step up is one the lifter has next, or a quarter at most', no(x => [x.g.w, x.g.left].some(w => w > x.w * 1.25 + 1e-6 && w !== GEAR[x.gear][0].find(q => q > x.w + 1e-6)))],
      ['no target is over the plan, and no number it names over five past it', no(x => x.g.min > x.hi || x.g.at > x.hi + 5 || x.g.leftR > x.hi)],
      ['the next workout and the sets left never pull opposite ways', no(x => x.g.w != null && (x.g.w - x.w) * (x.g.left - x.w) < -1e-6)]
    ]) ok(!bad.length, `6. ${what}: ${T.length} workouts, ${bad.length} don't`, bad.slice(0, 4));
  }
  // ---- 7. About a tenth off: one rule for a deload, a lighter day, a first session back and "Back Off". Worked out by hand:
  // nine tenths of the load, then the nearest one the lift has, the lighter of two as near, and the same load where no
  // lighter one is as near, since 5 lb dumbbells are half of 10 and no lifter's lighter day is that.
  if (run(7)) {
    const HAND = {
      lb: { dbLateral: [[5, 5], [10, 10], [15, 15], [20, 20], [25, 20], [30, 25], [55, 50], [80, 70]], latPulldown: [[10, 10], [20, 20], [40, 40], [50, 40], [60, 50], [100, 90]],
        bench: [[45, 45], [55, 50], [65, 60], [95, 85], [135, 120], [185, 165], [225, 200], [315, 285]], pullup: [[0, 0], [10, 0], [45, 20], [90, 65]], assistPullup: [[-20, -40], [-50, -60], [-90, -100]] },
      kg: { bench: [[20, 20], [40, 35], [60, 55], [100, 90]] }
    };
    const cases = Object.entries(HAND).flatMap(([u, lifts]) => Object.entries(lifts).flatMap(([id, l]) => l.map(([w, want]) => ({ u, id, w, want }))));
    const W = await open(FILE, { clock: TODAY + 'T10:00:00', rir: 'hide' });
    const got = await W.page.evaluate(([cases, TODAY]) => {
      const L = window.__ironlog, LB = 0.45359237, base = JSON.parse(JSON.stringify(L.state)), ago = n => new Date(Date.parse(TODAY + 'T12:00:00Z') - n * 864e5).toISOString().slice(0, 10);
      return cases.map(({ u, id, w }) => {
        const k = u === 'kg' ? 1 : LB, at = days => {
          const s = JSON.parse(JSON.stringify(base)); s.draft = null; s.settings.unit = u; s.settings.rirMode = 'off'; s.bodyweights = [{ id: 'bw', date: ago(3), kg: 180 * LB }];
          s.sessions = days.map((d, i) => ({ id: 'k' + i, date: ago(d), dayIdx: 0, dayId: 'A', dayName: 'x', routineId: 'R1', notes: '', ex: [{ exId: id, rr: [8, 12], ps: 3, sets: [9, 9, 8].map(r => ({ w: w * k, u, r, rir: null })) }] }));
          L.state = L.normalize(s); L.invalidate();
        }, ask = o => { const q = L.suggest(id, { sets: 3, repMin: 8, repMax: 12, rir: 1, rest: 90 }, o); return { w: Math.round(q.w / k * 100) / 100, text: q.text }; };
        at([14, 7]); const light = ask({ light: true }), deload = ask({ deload: true }); at([49, 42]); const back = ask({});
        return { light, deload, back };
      });
    }, [cases, TODAY]);
    for (const [how, name] of [['light', 'a lighter day'], ['deload', 'a deload'], ['back', 'the first session after six weeks off']]) {
      const bad = cases.map((c, i) => [c.id, c.u, c.w, got[i][how].w, c.want]).filter(([, , , g, w]) => g !== w);
      ok(!bad.length, `7. ${name}, ${cases.length} loads worked out by hand: the load nearest nine tenths, the same one where nothing lighter is near (${bad.length} differ)`, bad);
    }
    // The words say the load, and that it is the same one where it is.
    const mute = cases.map((c, i) => [c, got[i]]).filter(([c, g]) => c.w > 0 && c.w === c.want && (![[g.light, 'Lighter Workout'], [g.deload, 'Deload']].every(([x, day]) => new RegExp(`${day}: \\S+ (kg|lb)[^,.]* again, half the sets`).test(x.text.replace(/\u00a0/g, ' '))) || !/the same \d/.test(g.back.text)));
    ok(!mute.length, '7. where the load stays, the line says that load again, half the sets, and after a break "the same"', mute.map(([c, g]) => [c.id, c.w, g]).slice(0, 2));
    await W.ctx.close(); await W.browser.close();
  }

  // ---- 8. Lifters from published tables: reps at a share of a best single, most lifts, the bench and the leg press by Nuzzo
  // and others' review of 2024, and light one-joint lifts, which fall off faster, by the flattest curve reasonable. A lifter's
  // own reps are up to a third off the table, and a day and a set have their good and bad ones.
  if (run(8)) {
    const [part, parts] = (process.env.NEXTLOAD_PART || '1/1').split('/').map(Number);
    const TABLE = {
      all: [[1, 1], [0.95, 3.1], [0.9, 4.76], [0.85, 6.99], [0.8, 9.65], [0.75, 12.32], [0.7, 14.8], [0.65, 17.13], [0.6, 19.55], [0.55, 22.44], [0.5, 26.01], [0.45, 30.4], [0.4, 35.8], [0.35, 42.44], [0.3, 50.6], [0.25, 60.33], [0.2, 71.93]],
      bench: [[1, 1], [0.95, 2.59], [0.9, 4.11], [0.85, 6.23], [0.8, 8.82], [0.75, 11.51], [0.7, 14.08], [0.65, 16.59], [0.6, 19.35], [0.55, 22.8], [0.5, 27.26], [0.45, 33.01], [0.4, 40.45], [0.35, 49.57], [0.3, 60.74], [0.25, 74.43], [0.2, 91.2]],
      legpress: [[1, 1], [0.9, 9], [0.85, 10.9], [0.8, 13.1], [0.75, 15.8], [0.7, 18.96], [0.65, 22.8], [0.6, 27.4], [0.55, 32.93], [0.5, 39.57], [0.45, 47.56], [0.4, 57.15], [0.35, 68.68], [0.3, 82.54], [0.25, 99.19], [0.2, 119.2]],
      flat: [[1, 1], [0.95, 2.16], [0.9, 3.44], [0.85, 4.88], [0.8, 6.5], [0.75, 8.33], [0.7, 10.43], [0.65, 12.85], [0.6, 15.67], [0.55, 19], [0.5, 23], [0.45, 27.89], [0.4, 34], [0.35, 41.86], [0.3, 52.33], [0.25, 67], [0.2, 89]]
    };
    const LIFTS = [['bench', 'bench', [155, 315]], ['ohp', 'all', [65, 145]], ['dbBench', 'bench', [30, 85]], ['dbCurl', 'all', [17, 40]], ['dbLateral', 'flat', [12, 26]], ['cableLateral', 'flat', [24, 55]], ['pressdown', 'all', [40, 110]], ['legPress', 'legpress', [300, 900]]];
    const all = []; for (const [id, curve, rms] of LIFTS) for (const [n, lo, hi] of [[5, 5, 5], [3, 3, 5], [3, 6, 10], [3, 8, 12], [3, 12, 15]]) rms.forEach((rm, lv) => { for (const u of ['lb', 'kg']) for (const z of [0, 1]) all.push({ id, curve, n, lo, hi, rm, lv, u, z }); });
    // Lifters who only ever log the reps shown, two of them new to the bar.
    for (const [id, curve, rms] of [...LIFTS, ['bench', 'bench', [70, 85]], ['ohp', 'all', [60, 80]]]) for (const [n, lo, hi] of [[5, 5, 5], [3, 5, 5], [3, 3, 5], [3, 8, 12]]) rms.forEach((rm, lv) => { for (const u of ['lb', 'kg']) all.push({ id, curve, n, lo, hi, rm, lv, u, z: 0, tap: 1 }); });
    const mine = all.filter((_, i) => i % parts === part - 1), W = await open(FILE, { clock: TODAY + 'T10:00:00', rir: 'hide' }), res = [];
    for (let k = 0; k < mine.length; k += 20) res.push(...await W.page.evaluate(([cs, T]) => {
      const L = window.__ironlog, LB = 0.45359237, base = JSON.parse(JSON.stringify(L.state)); base.draft = null; base.sessions = []; base.settings.rirMode = 'off'; base.settings.autoDone = false;
      const at = (t, p, s) => { if (p > 1) return 0; for (let i = 1; i < t.length; i++) if (p >= t[i][0]) { const [a, x] = t[i - 1], [b, y] = t[i]; return 1 + (x + ((a - p) / (a - b)) * (y - x) - 1) * s; } return 1 + (t[t.length - 1][1] - 1) * s; };
      return cs.map(c => {
        let seed = [...JSON.stringify(c)].reduce((a, x) => (a * 31 + x.charCodeAt(0)) >>> 0, 7); const rnd = () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296), bell = () => (rnd() + rnd() + rnd() + rnd() - 2) * 1.7;
        const U = c.u === 'kg' ? 1 : LB, s0 = { ...JSON.parse(JSON.stringify(base)), settings: { ...base.settings, unit: c.u } }, t = T[c.curve], own = Math.exp(bell() * 0.18), plan = { sets: c.n, repMin: c.lo, repMax: c.hi, rir: 1 + c.z, rest: 90 };
        L.state = L.normalize(JSON.parse(JSON.stringify(s0))); L.invalidate();
        const step = L.usualStep(L.EX(c.id), plan), bar = L.EX(c.id).equip === 'barbell' ? (c.u === 'kg' ? 20 : 45 * LB) : step; let rm = c.rm * LB * (0.88 + rnd() * 0.25), w = bar;
        for (let x = bar; x < rm; x += step) if (at(t, x / rm, own) - 1 - c.z >= c.lo + (c.hi - c.lo) / 3) w = x;
        const S = [], log = [];
        for (let k = 0; k < 40; k++) {
          rm *= c.lv ? 1.001 : 1.004; const date = new Date(Date.parse('2026-02-01T12:00:00Z') + k * 4 * 864e5).toISOString().slice(0, 10);
          L.state = L.normalize({ ...JSON.parse(JSON.stringify(s0)), sessions: JSON.parse(JSON.stringify(S)) }); L.invalidate();
          const b = L.newBlock(c.id, { ...plan }, { before: date }), q = L.suggest(c.id, plan, { before: date }), g = q.tgt || {}, y = q.why || {}; if (S.length && q.w != null) w = q.w;
          const can = at(t, w / (rm * (1 + bell() * 0.025)), own), most = c.tap ? c.hi : y.k === 'more' ? 40 : Math.max(c.hi, g.kind === 'reps' ? Math.ceil((g.total + 1) / g.n) : 0, q.buildTo || 0);
          const rs = b.sets.map((x, i) => { x.w = w; x.u = c.u; x.rir = null; x.done = true; return (x.r = Math.max(0, Math.min(most, Math.floor(can * (1 - 0.07 * i) - 1 - c.z + bell() * 0.5 + 0.25)))); });
          log.push({ w: Math.round((w / U) * 100) / 100, rs, k: y.k || '', at: y.at ?? q.buildTo ?? null, ask: g.kind === 'load' ? g.repMin : 0, to: g.to != null, run: !!y.run });
          S.push({ id: 'k' + k, date, dayIdx: 0, dayId: 'A', dayName: 'x', routineId: 'R1', notes: '', free: false, ex: [{ ...L.savedEx(b), ps: c.n }] });
        }
        return { who: `${c.id} ${c.n}x${c.lo}-${c.hi} ${c.rm} ${c.u} ${c.z}${c.tap ? ' tap' : ''}`, tap: !!c.tap, bar: L.EX(c.id).equip === 'barbell', lo: c.lo, hi: c.hi, log };
      });
    }, [mine.slice(k, k + 20), TABLE]));
    const say = (x, i) => [x.who, x.log.slice(Math.max(0, i - 3), i + 2).map(l => `${l.w}x${l.rs}${l.at ? ' (' + l.at + ')' : ''}`).join(' ')], each = f => res.flatMap(x => x.log.map((l, i) => (i && f(l, x.log[i - 1], x, i) ? say(x, i) : null)).filter(Boolean));
    const ups = each((l, p) => l.w > p.w + 1e-6), far = each((l, p, x) => l.w > p.w + 1e-6 && Math.max(...l.rs) < x.lo / 2);
    const told = (l, p) => l.w > p.w + 1e-6 && !l.run, sure = each(told), farSure = each((l, p, x) => told(l, p) && Math.max(...l.rs) < x.lo / 2);
    ok(farSure.length <= sure.length * 0.08, `8. ${res.length} lifters, 40 workouts: a step up they can't do half the plan at, ${farSure.length} of ${sure.length}, 8% at most, but for those asked at the third workout, which say to expect few reps`, farSure.slice(0, 4));
    ok(far.length - farSure.length <= (ups.length - sure.length) * 0.5, `8. ... and of those ${ups.length - sure.length}, ${far.length - farSure.length}, half at most: each costs one set, and is what gets a light lift moving`, far.slice(0, 4));
    const zero = each(l => !(l.w > 0)), over = each((l, p, x) => l.ask > x.hi || l.at > x.hi + 5);
    ok(!zero.length && !over.length, `8. none is ever asked for 0, for more than the plan or told a number over five past it (${zero.length + over.length} are)`, [...zero, ...over].slice(0, 4));
    // The number the next load comes at stays while the lift does, but for a step that came back down, forgotten after 28 days.
    const moved = each((l, p, x, i) => l.w === p.w && l.at != null && p.at != null && l.at !== p.at && !(l.at < p.at && x.log.slice(0, i).some(q => q.w > l.w)));
    ok(!moved.length, `8. the number of reps the next load comes at never goes up while they stay at a load (${moved.length} do)`, moved.slice(0, 4));
    const stuck = each((l, p, x, i) => x.lo === x.hi && i > 3 && x.log.slice(i - 3, i + 1).every(q => q.w === l.w && q.rs.some(r => r < x.lo)) && l.rs.reduce((a, r) => a + r) < x.log[i - 3].rs.reduce((a, r) => a + r) && l.w > 60 && !/^(db|cable)/.test(x.who));
    ok(!stuck.length, `8. on one number of reps, none stays at a load missed four workouts in a row and getting worse (${stuck.length} do)`, stuck.slice(0, 4));
    // Nobody is left waiting: eight workouts in a row at one load with every set at the top are the 28 days after a step that came back down.
    const row = x => x.log.reduce((n, l, i) => { const on = i && l.w === x.log[i - 1].w && l.rs.every(r => r >= x.hi) ? n.now + 1 : l.rs.every(r => r >= x.hi) ? 1 : 0; return { now: on, most: Math.max(n.most, on) }; }, { now: 0, most: 0 }).most;
    const taps = res.filter(x => x.tap), waits = taps.filter(x => row(x) > 8);
    ok(taps.length > 30 && !waits.length, `8. of ${taps.length} who only ever log the reps shown, none does every set at one load more than eight workouts in a row (${waits.length} do; the longest ${Math.max(...taps.map(row))})`, waits.slice(0, 4).map(x => [x.who, row(x), say(x, 39)]));
    const weak = res.filter(x => { const done = x.log.filter(l => Math.min(...l.rs) >= x.lo).map(l => l.w); return done.length && Math.max(...done.slice(-6)) < done[0] - 1e-6; }).map(x => say(x, 39));
    ok(!weak.length, `8. a guard: none lifts less for the whole plan at the end than at the start (${weak.length} do)`, weak.slice(0, 3));
    await W.ctx.close(); await W.browser.close();
  }
  // ---- 9. A log saved before sets kept their unit, its kilograms rounded to pounds: 12 kg dumbbells are 26.46 lb, in neither
  // unit. What is asked next is a weight a gym in pounds has, a multiple of 5, never 31.46, and a step is a real one: 2.5% on a bench press, 5% on a curl.
  if (run(9)) {
    const KG = { dbCurl: [6, 8, 12, 14, 16], legExt: [25, 35, 45, 60], bench: [40, 60, 80, 100, 110] }, REPS = [[12, 12, 12], [16, 15, 15], [9, 9, 8], [5, 4, 4]];
    const list = Object.entries(KG).flatMap(([id, ws]) => ws.flatMap(k => { const w = Math.round(k / 0.45359237 * 100) / 100; return REPS.map(rs => [id, w, rs]); })), plan = [3, 8, 12], NONE = { none: true };
    const [next, light] = [await asks(P, list.map(([id, w, rs]) => [id, plan, [[w, [9, 9, 8], NONE], [w, rs, NONE]]])), await asks(P, list.map(([id, w, rs]) => [id, plan, [[w, [9, 9, 8], NONE], [w, rs, NONE]], { light: true }]))];
    const bad = list.flatMap(([id, w, rs], i) => [next[i], light[i]].filter(g => Math.abs(g.w / 5 - Math.round(g.w / 5)) > 1e-6 || (Math.min(...rs) >= 12 && g === next[i] && g.k !== 'more' && g.w < w * (id === 'bench' ? 1.025 : 1.05))).map(g => `${id} ${w} x ${rs}: ${g.target} ${g.text}`));
    ok(!bad.length, `9. a log of kilograms rounded to pounds, ${list.length * 2} asks: each a weight a gym in pounds has, and each step up a real one (${bad.length} aren't)`, bad.slice(0, 6));
    // The same kilograms brought in from another app's file in pounds: 60 kg is 132.28 lb there, which no bar holds.
    const Q = await open('index.html', { browser: P.browser, clock: '2026-10-10T10:00:00' });
    const FILE = { bench: ['Bench Press (Barbell)', 132.28], latPulldown: ['Lat Pulldown (Cable)', 110.23], backSquat: ['Squat (Barbell)', 220.46] };
    const csv = [['Date', 'Workout Name', 'Exercise Name', 'Set Order', 'Weight', 'Reps'], ...['2026-09-28', '2026-10-05'].flatMap(d => Object.values(FILE).flatMap(([n, w]) => [1, 2, 3].map(i => [d + ' 18:00:00', 'Full', n, i, w, 12])))].map(r => r.join(',')).join('\n');
    await Q.page.evaluate(c => { const L = window.__ironlog; L.state.settings.onboarded = true; L.state.settings.unit = 'lb'; L.saveNow(); L.impStart({ text: c }); }, csv);
    await Q.page.waitForFunction(() => { const m = window.__ironlog.ui.modal; return m && m.step === 'preview'; });
    await Q.page.evaluate(() => window.__ironlog.ACT.impGo());
    const got = await Q.page.evaluate(ids => { const L = window.__ironlog; L.invalidate(); return ids.map(id => { const g = L.suggest(id, { sets: 3, repMin: 8, repMax: 12, rir: 1, rest: 120 }, {}); return [id, Math.round(g.w / 0.45359237 * 100) / 100, g.target]; }); }, Object.keys(FILE));
    ok(got.every(([id, w]) => w > FILE[id][1] && Math.abs(w / 5 - Math.round(w / 5)) < 1e-6), `9. and from another app's file in pounds: ${got.map(x => x[2]).join('; ')}`, got);
    await Q.ctx.close();
  }

  // ---- 10. One lift, one number (V, 2026-12-27): what a target goes up by and what plus goes up by were two functions, so a
  // bench at 225 for 5 x 5 was asked for 230 and plus went to 235. Every lift of the library, light to heavy, both units.
  if (run(10)) {
    const r = await P.page.evaluate(TODAY => {
      const L = window.__ironlog, LB = 0.45359237, base = JSON.parse(JSON.stringify(L.state)), apart = [], back = []; base.draft = null; let n = 0;
      const plus = (e, plan, w, dir) => L.tapLoad ? L.tapLoad(e, plan, w, dir, TODAY) : w + dir * L.tapStep(e, plan, w, dir);
      for (const u of ['lb', 'kg']) {
        const U = u === 'kg' ? 1 : LB, near = (a, b) => Math.abs(a - b) < 0.02 * U;
        for (const e of base.exercises.filter(e => !e.timed)) for (const lb of [10, 20, 45, 60, 90, 95, 100, 135, 180, 225, 295, 300, 360, 365, 495, 600, 1000]) {
          let w = u === 'kg' ? Math.round(lb / 2.2046 / 2.5) * 2.5 : lb;
          if ((e.equip === 'barbell' && w * U < 20 * (u === 'kg' ? 1 : 45 / 44.1)) || (e.equip === 'dumbbell' && lb > 180) || (e.assist && lb > 180)) continue;
          if (e.assist) w = -w;
          for (const [lo, hi] of [[5, 5], [8, 12]]) {
            const plan = { sets: 3, repMin: lo, repMax: hi, rir: 1, rest: 90 }, s = JSON.parse(JSON.stringify(base));
            s.settings.unit = u; s.settings.rirMode = 'off'; s.bodyweights = [{ id: 'bw', date: '2026-10-01', kg: 180 * LB }];
            s.sessions = [0, 1, 2].map(i => ({ id: 'k' + i, date: '2026-11-' + (10 + i * 7), dayIdx: 0, dayId: 'A', dayName: 'x', routineId: 'R1', notes: '', ex: [{ exId: e.id, rr: [lo, hi], ps: 3, sets: [1, 2, 3].map(() => ({ w: w * U, u, r: hi, rir: null })) }] }));
            L.state = L.normalize(s); L.invalidate();
            const q = L.suggest(e.id, plan, {}), y = q.why || {}, next = y.k === 'up' ? q.w : y.k === 'more' ? y.next : null;
            if (next == null) continue;
            n++;
            const up = plus(L.EX(e.id), plan, w * U, 1), down = plus(L.EX(e.id), plan, w * U, -1), say = x => Math.round((x / U) * 100) / 100;
            if (!near(next, up)) apart.push(`${e.id} ${w} ${u} ${lo}-${hi}: the target ${say(next)}, plus ${say(up)}`);
            if (down != null && !near(plus(L.EX(e.id), plan, down, 1), w * U)) back.push(`${e.id} ${w} ${u} ${lo}-${hi}: minus ${say(down)}, then plus ${say(plus(L.EX(e.id), plan, down, 1))}`);
          }
        }
      }
      return { n, apart, back };
    }, TODAY);
    ok(r.n > 5000 && !r.apart.length, `10. ${r.n} asks of a next load: plus on the row goes to the same load (${r.apart.length} don't)`, r.apart.slice(0, 6));
    // Off a load the lift doesn't step through (a 95 lb leg press goes up to 100, then by 10s) the way back can't always meet it.
    ok(r.back.length < r.n * 0.05, `10. and minus then plus comes back where it was, but where the steps change size under it (${r.back.length} don't)`, r.back.slice(0, 12));
  }

  // ---- 11. One rep more (V, 2026-12-27): the same reps three workouts in a row inside a range, and the next asks for one
  // more in every set, for as long as they come. The rule alone. [plan, workouts, whether it asks]
  if (run(11)) {
    const R = [8, 12], same = [9, 9, 8], x3 = [same, same, same];
    const cases = [
      ['9, 9, 8 twice: nothing yet', R, [same, same], false],
      ['9, 9, 8 three times: every set', R, x3, true],
      ['they came, 10, 10, 9: every set again', R, [...x3, [10, 10, 9]], true],
      ['and came again, 11, 11, 10: again', R, [...x3, [10, 10, 9], [11, 11, 10]], true],
      ['up to the top on two, 12, 12, 11: the last one again', R, [...x3, [10, 10, 9], [11, 11, 10], [12, 12, 11]], true],
      ["one set of them didn't, 10, 10, 8: last time's reps again", R, [...x3, [10, 10, 8]], false],
      ["none did, a fourth 9, 9, 8: three alike, so again", R, [...x3, same], true],
      ['a new weight under the plan, 5, 5, 5 after 30 lb less: every set, at once', R, [[12, 12, 12, 105], [5, 5, 5]], true],
      ['they came, 6, 6, 6, still under it: again', R, [[12, 12, 12, 105], [5, 5, 5], [6, 6, 6]], true],
      ["they didn't, 5, 5, 5: last time's reps again", R, [[12, 12, 12, 105], [5, 5, 5], [5, 5, 5]], false],
      ['up to that weight a second time, 5, 5, 5: at once again', R, [[12, 12, 12, 105], [8, 8, 8], [7, 7, 6], [7, 7, 6], [7, 7, 6], [12, 12, 12, 105], [5, 5, 5]], true],
      ['a new weight in the plan, 8, 8, 8: after three workouts alike, like any other', R, [[12, 12, 12, 105], [8, 8, 8]], false],
      ['under the plan at a weight done for it: a bad day, nothing more', R, [[9, 9, 8], [5, 5, 5]], false],
      ['every set at the top: the next weight comes, not a rep', R, [[12, 12, 12], [12, 12, 12], [12, 12, 12]], false],
      ['every set under the range three times: a lighter weight, not a rep', R, [[6, 6, 5], [6, 6, 5], [6, 6, 5]], false],
      ['5 x 5, one number: 5, 5, 4 three times is a miss', [5, 5], [[5, 5, 4], [5, 5, 4], [5, 5, 4]], false]
    ];
    const got = await P.page.evaluate(cases => cases.map(([, [lo, hi], log]) => {
      const L = { lo, hi, body: 0, reads: true, below: w => (w > 5 ? w - 5 : null), above: w => w + 5, sizes: w => [w >= 100 ? 10 : 5], free: null };
      return window.__ironlog.nextLoad.oneMore ? window.__ironlog.nextLoad.oneMore(L, log.map(x => ({ w: x[3] ?? 135, reps: x.slice(0, 3), felt: x.slice(0, 3), over: null, early: false }))) : 'no such rule';
    }), cases);
    cases.forEach(([m, , , want], i) => ok(JSON.stringify(got[i]) === JSON.stringify(want), `11. one rep more: ${m}`, [got[i], want]));
  }

  // ---- 12. The rules of 2.98 as a lifter meets them, week after week, by taps alone: nothing asked a fourth time (V, 2026-12-27).
  if (run(12)) {
    const week = k => new Date(Date.parse(TODAY + 'T12:00:00Z') + k * 7 * 864e5).toISOString().slice(0, 10);
    /** Ticks the first `n` sets with the reps in gray, nothing typed. */
    const gray = async (Q, n) => { for (let k = 0; k < n; k++) { await Q.page.click(`#view [data-act="sDone"][data-b="0"][data-s="${k}"]`); await wait(150); } };
    const said = Q => Q.page.evaluate(() => document.querySelector('#blk-0').innerText.replace(/\s+/g, ' '));
    const why = Q => Q.page.evaluate(() => { const L = window.__ironlog; return L.suggest(L.state.draft.ex[0].exId, L.state.draft.ex[0].plan, { before: L.state.draft.date }).text; });
    // 225 x 5 x 5 with 5, 4 and gone, three times: each finished by "Finish" with sets left.
    const A = await lift({ rr: [5, 5], sets: 5, log: [[220, [5, 5, 5, 5, 5]]] }), a = [(await card(A)).loads];
    for (let k = 1; k <= 3; k++) { await setsDone(A, [5, 4]); a.push((await next(A, week(k))).loads); }
    const five = w => Array(5).fill(w).join();
    ok(a[0] === five(225) && a[1] === five(225) && a[2] === five(225) && a[3] === five(200), '12. 225 for 5, 4 and gone: 225 again once and twice, and 200 after the third', a);
    ok(/three|3 workouts in a row/.test(await why(A)) && /225/.test(await why(A)), '12. and it says why, and that 225 is where it goes back to', await why(A));
    await A.ctx.close(); await A.browser.close();
    // 10 lb raises, only the reps in gray ticked: 15 lb after the third workout, back to 10 the moment a set shows it is too heavy, and left at 10.
    const B = await lift({ id: 'dbLateral', rr: [12, 15], log: [[10, [15, 15, 14]], [10, [15, 15, 15]]] }), b = [(await card(B)).loads];
    for (let k = 1; k <= 2; k++) { await gray(B, 3); b.push((await next(B, week(k))).loads); }
    ok(b.join('|') === '10,10,10|10,10,10|15,15,15', '12. 10 lb x 15 by gray alone: 15 lb after the third workout at the top', b);
    await setsDone(B, [5]); const b1 = await card(B);
    ok(b1.loads === '15,10,10', '12. one set of 5 at 15, and the sets left go back to 10', b1);
    await B.page.click('#view [data-act="sDone"][data-b="0"][data-s="1"]'); await wait(150); await B.page.click('#view [data-act="sDone"][data-b="0"][data-s="2"]'); await wait(150);
    const b2 = await next(B, week(3)), b2w = await why(B);
    ok(b2.loads === '10,10,10' && /15\slb/.test(b2w), '12. the week after: 10 lb, and when 15 comes back', [b2, b2w]);
    await B.ctx.close(); await B.browser.close();
    // Every rep made and gone after two of three sets.
    const C = await lift({ rr: [8, 12], log: [[185, [12, 12, 11]]] }), c = [];
    for (let k = 1; k <= 3; k++) { await setsDone(C, [12, 12]); c.push((await next(C, week(k))).loads); }
    ok(c.join('|') === '185,185,185|185,185,185|195,195,195', '12. 12, 12 and gone on 8 to 12: 185 once and twice, 195 after the third', c);
    await C.ctx.close(); await C.browser.close();
    // The leg press V asked about: 20 lb up from 360, and plus and minus go the same way.
    const D = await lift({ id: 'legPress', rr: [8, 12], log: [[360, [12, 12, 11]]] });
    await setsDone(D, [12, 12, 12]); const d0 = await next(D, week(1));
    ok(d0.loads === '380,380,380', '12. a leg press at 360 x 12 in every set: 380', d0);
    const tap = async dir => { await D.page.click(`#blk-0 [data-act="sStep"][data-sf="w"][data-d="${dir}"]`); await wait(150); return (await card(D)).loads.split(',')[0]; };
    const d1 = [await tap(1), await tap(-1), await tap(-1), await tap(1)];
    ok(d1.join() === '400,380,360,380', '12. and plus takes it to 400, minus back to 380 and 360', d1);
    ok(!D.errors.length, '12. no page errors', D.errors); await D.ctx.close(); await D.browser.close();
  }

  // ---- 13. The first sets as asked and the rest lighter by choice (V, 2026-12-27: nothing asked a fourth time). No load is
  // worked out here: what the third in a row asks is what whole workouts at the top ask, and the first two change nothing.
  if (run(13)) {
    const cases = [];
    for (const [gear, u, ws] of [['bar', 'lb', [65, 95, 135, 185, 225, 315]], ['bar', 'kg', [30, 60, 100, 140]], ['dumbbell', 'lb', [15, 25, 40, 60, 90]], ['dumbbell', 'kg', [8, 14, 24]], ['stack', 'lb', [30, 60, 100, 180]], ['stack', 'kg', [15, 40, 80]]])
      for (const w of ws) for (const [n, lo, hi] of [[3, 5, 5], [5, 5, 5], [3, 6, 8], [3, 8, 12], [4, 12, 15]]) for (let at = 1; at < n; at++) for (const less of [1, 3]) cases.push({ gear, u, w, n, lo, hi, at, light: w - less * (gear === 'stack' ? (u === 'kg' ? 5 : 10) : gear === 'dumbbell' && u === 'kg' ? 2 : u === 'kg' ? 2.5 : 5) });
    const of = f => cases.filter(c => c.light > 0).map(c => [LIFT[c.gear], [c.n, c.lo, c.hi, c.u], f(c)]);
    const before = c => [[c.w, [c.hi, ...Array(c.n - 1).fill(c.hi - 1)]]], some = c => [...Array(c.at).fill(c.hi), ...Array(c.n - c.at).fill([c.light, c.hi])], whole = c => Array(c.n).fill(c.hi);
    const fair = c => [...Array(c.at).fill(c.lo), ...Array(c.n - c.at).fill([c.light, c.hi])];
    const used = cases.filter(c => c.light > 0), [none, one, two, three, full, plain] = await Promise.all([of(before), of(c => [...before(c), ...EARLY(1, c.w, some(c))]), of(c => [...before(c), ...EARLY(2, c.w, some(c))]), of(c => [...before(c), ...EARLY(3, c.w, some(c))]), of(c => [...before(c), ...EARLY(3, c.w, whole(c))]), of(c => [...before(c), ...EARLY(1, c.w, fair(c))])].map(x => asks(P, x)));
    const bad = (a, b) => used.map((c, i) => [c, a[i], b[i]]).filter(([, x, y]) => x.w !== y.w || x.min !== y.min).map(([c, x, y]) => [c, x.w, x.min, y.w, y.min]);
    const a1 = bad(one, none).concat(bad(two, none)), a3 = bad(three, full);
    ok(used.length > 500 && !a1.length, `13. once and twice, the ask before it stands: ${used.length} lifters, ${a1.length} differ`, a1.slice(0, 4));
    ok(!a3.length, `13. the third in a row asks what three whole workouts at the top ask: ${a3.length} differ`, a3.slice(0, 4));
    const up = three.filter((a, i) => a.w > used[i].w).length;
    ok(up > used.length / 2, `13. and most of them go up (${up})`);
    const under = plain.map((a, i) => [used[i], a.w]).filter(([c, w]) => !(w >= c.w));
    ok(!under.length, `13. at the plan's fewest reps there, the lighter sets never bring the load down: ${under.length} do`, under.slice(0, 4));
  }

  if (run(14)) {
    const NO25 = { gym: { u: 'lb', plates: [45, 25, 10, 5] } }, KG = { gym: { u: 'kg', plates: [20, 10, 5, 2.5] } }, TO50 = { gym: { u: 'lb', db: { lo: 5, hi: 50, st: 5 } } }, light = { deload: true, light: true };
    const nine = (w, x) => [[w, [9, 9, 9], x]], at = (w, words) => a => a.w === w && (!words || words.test(a.text));
    await table(P, [
      ['14. a pulldown at 20 kg (44.1 lb), read in pounds: 40, the nearest of a stack in tens', 'latPulldown', [3, 8, 12], nine(20, { u: 'kg' }), at(40, /closest in lb to last time's weight/)],
      ['14. a leg press at 102.5 kg (226 lb), read in pounds: 230', 'legPress', [3, 8, 12], nine(102.5, { u: 'kg' }), at(230, /closest in lb to last time's weight/)],
      ["14. bench 185 lb on kilogram plates: 85 kg (187.4 lb), 2.4 lb off, not 80 kg, 8.6 off", 'bench', [3, 8, 12], nine(185), at(187.39, /closest your plates get/), {}, KG],
      ['14. bench 60 kg (132.3 lb) on pound plates with no 2.5s: 135, not 125', 'bench', [3, 8, 12], nine(60, { u: 'kg' }), at(135, /closest your plates get/), {}, NO25],
      ['14. a lighter day on 90 lb dumbbells, the rack written down to 50: 80, not 50', 'dbBench', [3, 8, 12], nine(90), at(80), light, TO50],
      ['14. ... on 60s: 55', 'dbBench', [3, 8, 12], nine(60), at(55), light, TO50],
      ['14. a guard: 60s x 12 three times, 62 the heaviest there is: never 65', 'dbBench', [3, 8, 12], same(3, 60, [12, 12, 12]), at(60), {}, { ...TO50, max: 62 }],
      ['14. a 35 lb bar where 45 is set, x 9: 35 again, not 45', 'bench', [3, 8, 12], nine(35), at(35), {}, NO25],
      ['14. ... its lighter day is never the heavier 45', 'bench', [3, 8, 12], nine(35), a => a.w > 0 && a.w <= 35, light, NO25],
      ['14. bench at 20 lb read in kilograms: 10 kg, not the 20 kg bar', 'bench', [3, 8, 12, 'kg'], nine(20, { u: 'lb' }), at(10)],
      ['14. a pull-up with 50 lb of help, its lighter day: 60, the next on a stack in tens', 'assistPullup', [3, 8, 12], nine(-50), at(-60), light]
    ]);
    /* The same by the screen's own actions: "+", "-" and a warm-up, on the first set. */
    const taps = (id, w, gym, acts) => P.page.evaluate(([id, w, gym, acts, TODAY]) => {
      const L = window.__ironlog, LB = 0.45359237, s = JSON.parse(JSON.stringify(L.state));
      s.draft = null; s.settings.unit = 'lb'; s.settings.onboarded = true; if (gym) s.settings.gym = gym; else delete s.settings.gym;
      s.routines = [{ id: 'R1', name: 'One', schedule: 'weekly', days: [{ id: 'A', name: 'x', items: [{ uid: 'u1', exId: id, sets: 3, repMin: 8, repMax: 12, rir: 1, rest: 120, ss: null }] }] }]; s.activeRoutineId = 'R1';
      s.sessions = [{ id: 'k0', date: new Date(Date.parse(TODAY + 'T12:00:00Z') - 7 * 864e5).toISOString().slice(0, 10), dayIdx: 0, dayId: 'A', dayName: 'x', routineId: 'R1', notes: '', ex: [{ exId: id, rr: [8, 12], ps: 3, sets: [9, 9, 9].map(r => ({ w: w * LB, u: 'lb', r })) }] }];
      L.state = L.normalize(s); L.invalidate(); L.ACT.startSession({ dataset: { day: '0' } });
      const b = L.state.draft.ex[0], lb = x => Math.round((x.w / LB) * 10) / 10;
      const out = acts.map(a => { if (a === 'warm') { L.ACT.wAdd({ dataset: { b: '0' } }); return lb(b.sets.filter(x => x.warm).at(-1)); } L.ACT.sStep({ dataset: { b: '0', s: '0', sf: 'w', d: a === '+' ? '1' : '-1' } }); return lb(b.sets[0]); });
      L.state.draft = null; L.invalidate(); return out;
    }, [id, w, gym, acts, TODAY]);
    const told = async (what, id, w, kit, acts, want) => { const got = await taps(id, w, kit && kit.gym, acts); ok(JSON.stringify(got) === JSON.stringify(want), what, got); };
    await told('14. "+" on 60s past a rack written down to 50: 65, 70, 75', 'dbBench', 60, TO50, ['+', '+', '+'], [65, 70, 75]);
    await told('14. "-" there: 55, 50, 45', 'dbBench', 60, TO50, ['-', '-', '-'], [55, 50, 45]);
    await told("14. \"+\" on a leg press at 370: 20 lb a tap, as its own steps up", 'legPress', 370, null, ['+', '+'], [390, 410]);
    await told('14. its warm-ups are on those steps too', 'legPress', 370, null, ['warm', 'warm', 'warm'], [130, 210, 270]);
  }

  await P.ctx.close(); await P.browser.close();
  console.log(fails.length ? `${fails.length} FAILED` : 'ALL PASS');
  process.exit(fails.length ? 1 : 0);
})().catch(e => { console.log('FAIL crash', e.stack); process.exit(1); });
