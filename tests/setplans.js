// A lift's plan of more than one kind of set, weeks or percentages, followed workout after workout: what each line of sets
// is asked and why, before and during the workout, which week comes next and what the training max is, all read from the log
// (src/app/lineasks.ts, planmax.ts, linewords.ts). The rules alone are tests/lines.js's. Every answer here was worked out
// by hand from the rules as V agreed them on 2026-12-27, or comes from a published program (Wendler's 5/3/1 table).
//   1  5/3/1 on a 270 lb max, its rounds and what each says.   2  One heavy set, then lighter ones; a pyramid.
//   3  Weeks, a lighter one among them.   4  One lift on two days.   5  Weeks off, a deload, a lighter day, an injury, a hold.
//   6  Nothing logged yet.   7  Kilograms, body weight, assisted lifts, a stack.   8  What is saved.   9  Limits, on made-up plans.
//   10  The sets a plan holds: the week's, a deload's, a past week's; and a starter routine made one's own.
// The modules run in Node, bundled from src/app/ as the page's script is. No browser.
const path = require('path');
const { P531, setLine, setPlan } = require('./h');
const fails = [];
const ok = (c, m, x) => { if (!c) { fails.push(m); console.log('FAIL', m, x !== undefined ? JSON.stringify(x).slice(0, 1200) : ''); } else console.log('ok  ', m); return !!c; };
/** The same value: a list compared as text. */
const is = (got, want, m) => ok(JSON.stringify(got) === JSON.stringify(want), m, { got, want });
const APP = path.resolve(process.argv[2] ? path.join(process.argv[2], 'src', 'app') : path.join(__dirname, '..', 'src', 'app'));
const built = require('esbuild').buildSync({
  stdin: { contents: "export { normalize } from './normalize'; export { modelOf } from './model'; export { suggestIn } from './engine'; export * from './lineasks'; export { linesAskIn } from './linewords'; export { weekStatsIn, weeksAvgIn } from './weeks'; export { dropStarter, plannedSetsIn, routineSig } from './routines';", resolveDir: APP, loader: 'ts', sourcefile: 'setplans-entry.ts' },
  bundle: true, format: 'cjs', platform: 'node', write: false, logLevel: 'silent', banner: { js: '"use strict";' }
});
const mod = { exports: {} };
globalThis.window = { IRONLOG_STARTER: 'legacy' };
new Function('module', 'exports', 'require', built.outputFiles[0].text)(mod, mod.exports, require);
const E = mod.exports, LB = 0.45359237;

/* ---------- a lifter on a plan ---------- */

/** One lifter with one lift on each day of a routine, whose workouts are asked for by the app and saved as it saves them. */
class Lifter {
  /** `days`: the lift's plan on each, a plain one as "3x8-10"; `max`, a typed training max; loads in `unit`; `bw`, body weight. */
  constructor({ ex = 'bench', days, unit = 'lb', max = null, bw = null, lift = {} }) {
    this.ex = ex; this.k = unit === 'kg' ? 1 : LB; this.n = 0; this.date = '2026-01-05';
    const st = E.normalize({});
    st.settings.unit = unit;
    st.routines = [{ id: 'R', name: 'T', schedule: 'cycle', days: days.map((d, i) => ({ id: 'D' + i, name: 'D' + i, rest: false, items: [this.item(d, i)] })) }];
    st.activeRoutineId = 'R';
    if (bw) st.bodyweights = [{ id: 'b', date: '2026-01-01', kg: bw * this.k }];
    Object.assign(st.exercises.find(e => e.id === ex), lift, max == null ? {} : { pmax: max * this.k, pmaxOn: this.date });
    this.st = E.normalize(st);
  }
  item(t, i) {
    const plain = !t.includes(' ') && !t.includes(','), l = setLine(plain ? t : '3x8-10');
    return { uid: 'u' + i, exId: this.ex, sets: l.n, repMin: l.lo, repMax: l.hi, rir: 2, rest: 120, inc: this.k === 1 ? 2.5 : 5 * LB, ss: null, ...(l.out ? { out: true } : {}), ...(plain ? {} : { sp: setPlan(t) }) };
  }
  M() { return E.modelOf(this.st, () => this.date); }
  plan(day) { const d = this.st.routines[0].days[day], { uid: _u, exId: _e, ss: _s, ...p } = d.items[0]; return { ...p, day: d.id }; }
  lb(w) { return w == null ? null : +(w / this.k).toFixed(2); }
  ask(day = 0, opts = {}) { return E.askLinesIn(this.M(), this.ex, this.plan(day), { before: this.date, ...opts }); }
  /** What each line is asked next, its load alone. */
  loads(day = 0, opts) { return this.ask(day, opts).lines.map(l => this.lb(l.sg.w)); }
  max(day = 0) { const m = this.ask(day).now.max; return m && [this.lb(m.w), m.why.k, ...(m.offer == null ? [] : [this.lb(m.offer)])]; }
  /** What line `i` says openly under its target, and what is behind its i. */
  why(i = 0, day = 0, opts) { return this.ask(day, opts).lines[i].sg.reason ?? ''; }
  rule(i = 0, day = 0, opts) { const { text, last, reason } = this.ask(day, opts).lines[i].sg; return text.replace(last, '').replace(reason ?? '', '').trim(); }
  /** A workout done: `did(line, set)`, its reps, or [load, reps], or null for a set left out; as asked where it says nothing. Every line is asked again after the sets before it, as the workout does. */
  go(did = () => undefined, { day = 0, opts = {}, wait = 4 } = {}) {
    const a = this.ask(day, opts), done = a.lines.map(() => []), said = [];
    a.lines.forEach((_, i) => {
      const L = E.askThemIn(this.M(), this.ex, this.plan(day), a.now, { before: this.date, ...opts }, done)[i];
      said.push(L);
      for (let s = 0; s < +L.plan.sets; s++) {
        const g = did(i, s);
        if (g === null) continue;
        const [w, r] = Array.isArray(g) ? [g[0] * this.k, g[1]] : [L.sg.w, g ?? +L.plan.repMin];
        done[i].push({ w, r });
      }
    });
    const ex = said.map((L, i) => ({ exId: this.ex, note: '', rr: [+L.plan.repMin, +L.plan.repMax], ps: L.plan.full ?? +L.plan.sets, ...(L.ln ? { ln: L.ln } : {}), sets: done[i].map(x => ({ ...x, rir: null, warm: false, drop: false })) })).filter(x => x.sets.length);
    this.save(day, ex, { deload: !!opts.deload, light: !!opts.light });
    this.wait(wait);
    return { loads: said.map(L => this.lb(L.sg.w)), why: said.map(L => L.sg.reason ?? ''), target: said.map(L => L.sg.target), lines: said };
  }
  save(day, ex, more = {}) {
    this.st.sessions.push({ id: 's' + this.n, date: this.date, dayIdx: day, dayId: 'D' + day, durMin: null, dayName: '', routineId: 'R', notes: '', deload: false, light: false, ...more, ex, t: ++this.n });
    this.st = E.normalize(this.st);
  }
  /** Workouts of plain sets logged before the plan: `n` of them, each of these sets. */
  had(sets, rr, n = 3, day = 0) {
    for (let i = 0; i < n; i++) { this.save(day, [{ exId: this.ex, note: '', rr, ps: sets.length, sets: sets.map(([w, r]) => ({ w: w * this.k, r, rir: null, warm: false, drop: false })) }]); this.wait(4); }
    return this;
  }
  wait(n) { this.date = new Date(Date.parse(this.date + 'T00:00Z') + n * 864e5).toISOString().slice(0, 10); }
}
const squat = (days, more) => new Lifter({ ex: 'backSquat', days: [days].flat(), max: 270, ...more });
/** Reps for the all-out set of a 5/3/1 week, the rest as asked. */
const last = r => i => (i === 2 ? r : undefined);

/* ---------- 1. 5/3/1 ---------- */
{
  const L = squat(P531), seen = [];
  for (let i = 0; i < 4; i++) { const w = L.ask().now.week; seen.push([w, ...L.loads()]); L.go(); }
  // 65, 75, 85% of 270, then 70, 80, 90, then 75, 85, 95, to the nearest 5 lb; a max of 275 after a round all made.
  is(seen, [[1, 175, 200, 230], [2, 190, 215, 245], [3, 200, 230, 255], [1, 180, 205, 235]], '1. 5/3/1 on 270: three weeks in turn, then the first again on 275');
  const S = squat(P531);
  is(S.ask().lines.map(l => l.sg.target), ['5 reps at 175 lb', '5 reps at 200 lb', '5+ reps at 230 lb'], '1. each set says its reps and its load, never a percent');
  is(E.linesAskIn(S.M(), S.st.exercises.find(e => e.id === S.ex), S.ask().lines), '175×5, 200×5, 230×5+', '1. and the workout in one line');
  is([S.why(0), S.why(1)], ['', ''], '1. a max the lifter typed says nothing of itself');
  is([S.rule(0), S.rule(2).slice(-63)], [65, 85].map(p => `${p}% of your training max, 270 lb, rounded to a weight you have.`), '1. the share is behind the i');
  ok(/Get at least 5 reps, then as many more good ones as you can\. .* Use safeties or a spotter\./.test(S.rule(2)), '1. what the all-out set is waits behind its i, and on a squat to use safeties', S.rule(2));
  S.go(); S.go(); S.go();
  is([S.max(), S.why(0)], [[275, 'up'], 'Training max goes up 5 lb, to 275. You hit every all-out set.'], '1. a round all made: up 5 lb, said on the next round\'s first set');
  is([S.why(1), S.ask().lines[0].sg.last], ['', 'Last (Jan 5): 175×5.'], '1. said once, and last time is the same week\'s set');
  S.go();
  is([S.max()[1], S.why(0)], ['open', ''], '1. and not again once the round is under way');
}
{
  const L = squat(P531);
  L.go(); L.go(last(1)); L.go();
  is([L.max(), L.why(0)], [[270, 'again'], 'Training max stays at 270 lb for one more try. You got 1 of 3 in week 2.'], '1. one all-out set short: the same max once more');
  L.go(last(3)); L.go(); L.go();
  is([L.max(), L.why(0)], [[240, 'back'], 'Training max comes down 30 lb, to 240. Your all-out sets fell short.'], '1. a second short round at that max: about 10% off, 243 down to 240');
  is(L.loads(), [155, 180, 205], '1. and the weights with it');
  const M = squat(P531); M.go(last(2)); M.go(last(1)); M.go(last(0));
  is(M.max(), [240, 'back'], '1. no all-out set of the round near its reps: down at once');
  const F = squat(P531); for (const r of [3, , , , , , 3, , ,]) F.go(last(r));
  is(F.max(), [275, 'again'], '1. short, then good, then short: the last is the first short round at the max it is on, so the same once more');
  const N = squat('1x3 80%, 1x1+ 95%', { lift: { pmaxBy: 10 * LB } });
  N.go(i => (i ? 1 : undefined)); is([N.max(), N.why(0)], [[270, 'just'], 'Training max stays at 270 lb. You got your all-out set with none extra. Beat it by a rep, or get it 3 times in a row, and it goes up.'], '1. one all-out set a round, just made: the same max');
  N.go(i => (i ? 1 : undefined)); N.go(i => (i ? 1 : undefined)); is(N.max(), [280, 'up'], '1. three rounds just made: up, by the step the lifter typed');
  N.go(i => (i ? 3 : undefined)); is(N.max(), [290, 'up'], '1. beaten by a rep or more: up');
  // 230 lb for 13, 245 for 12 and 255 for 10 are bests of 329, 343 and 340: 90% of 343 is 308, 305 in whole fives, over a tenth past 270.
  const O = squat(P531); O.go(last(13)); O.go(last(12)); O.go(last(10));
  is([O.max(), O.why(0)], [[275, 'up', 305], 'Training max goes up 5 lb, to 275. Your all-out sets say you\'re good for 305.'], '1. all-out sets far over the max: up as usual, and the higher one named');
  // An all-out set at another load counts for what it is worth at the one asked: 220 x 7 is 230 x 5.
  const A = squat(P531); A.go(i => (i === 2 ? [220, 7] : undefined)); A.go(); A.go(); is(A.max()[1], 'up', '1. an all-out set done a little lighter for more reps made it');
  const B = squat(P531); B.go(i => (i === 2 ? [200, 5] : undefined)); B.go(); B.go(); is(B.max()[1], 'again', '1. and one done much lighter for the same reps did not');
}
{
  const L = squat(P531), d = L.go(i => (i === 1 ? 3 : undefined));
  is([d.loads[2], d.why[2]], [185, 'You got 3 of 5 reps at 200 lb, so this set is 185 lb, not 230.'], '1. 3 of 5 on the way up: the all-out set is brought down the same day, and says why');
  L.go(); L.go(); is(L.max()[1], 'again', '1. and that lighter set does not make the round');
  const S = squat(P531); S.go(i => (i ? null : undefined));
  is([S.ask().now.week, S.max()[1]], [1, 'typed'], '1. a workout left after its first set does not do its week');
  S.go(i => (i === 2 ? null : undefined)); S.go(); S.go();
  is([S.max(), S.why(0)], [[270, 'just'], 'Training max stays at 270 lb. You skipped one of your all-out sets.'], '1. a round with an all-out set left out: the same max');
}

/* ---------- 2. one heavy set, then lighter ones; a pyramid ---------- */
{
  const L = new Lifter({ days: ['1x5, 3x8-10'] }).had([[185, 9], [185, 9], [185, 8]], [8, 10]);
  // 185 for 9 is 77% of a best single and a five 87% (the NSCA's table): 209.
  is(L.loads(), [210, 185], '2. a heavy five put before 3 x 8-10 at 185 for 9, 9, 8: 210 for it, and 185 stays 185');
  const d = L.go(i => (i ? 10 : 5));
  is([d.target, d.why[1]], [['210 lb for 5 reps', '185 lb for 10, 10, 9 reps, one more than last time'], 'Same 9, 9, 8 for 3 workouts in a row. Time for one more rep.'], '2. each kind of set has its own target');
  is(L.loads(), [215, 195], '2. five made: 215. Tens on all three: 195. Each goes up on its own reps');
  is(E.linesAskIn(L.M(), L.st.exercises.find(e => e.id === L.ex), L.ask().lines), '215×5, then 3 sets of 8-10 at 195 lb', '2. the workout in one line');
  // 215 for 1 gives a five of about 190 (Epley).
  const b = L.go(i => (i ? 8 : 1));
  is([b.loads[1], b.why[1]], [190, '215 lb was too heavy today, so these sets are 190 lb, not 195.'], '2. 1 of 5 at 215: the lighter sets come down that day, and say why');
  is(L.loads(), [210, 195], '2. and next time the heavy one is 210, done well before, and the lighter ones as they were');
}
{
  const L = new Lifter({ days: ['1x5, 3x5 -10%'] }).had([[220, 5]], [5, 5], 1);
  is([L.loads(), L.why(1), L.ask().lines[1].sg.target], [[225, 200], '10% lighter than set 1.', '5 reps a set at 200 lb'], '2. fives lighter by a tenth: 225, then 200');
  // A tenth under a five is more than ten reps can be done at: lighter still, and the reason says so.
  { const T = new Lifter({ days: ['1x5, 4x10 -10%'] }); T.go(() => [210, 5]); const x = T.loads(), y = T.why(1); ok(x[1] < x[0] * 0.9 - 5 && new RegExp(`^10% lighter than set 1 is ${Math.round((x[0] * 0.9) / 5) * 5}\\slb, too heavy for 10 reps, so go lighter\\.$`).test(y), '2. tens written 10% lighter than a five are lighter still, and say why', { x, y }); }
  is(L.rule(1), 'When the weight on set 1 changes, these do too.', '2. and that they follow it is behind the i');
  const d = L.go(i => (i ? undefined : 2));
  is([d.loads[1], d.why[1]], [185, '225 lb was too heavy today, so these sets are 185 lb, not 200.'], '2. 2 of 5 at 225: 185 for the rest, as agreed');
  const S = new Lifter({ days: ['1x5, 3x5 -10%', '3x5'] }).had([[215, 5], [215, 5], [215, 4]], [5, 5], 1, 1).had([[220, 5]], [5, 5], 1, 0);
  const before = S.loads(1); S.go((i, s) => (i ? 3 : undefined));
  is(S.loads(1), before, '2. sets asked lighter than the heavy one never move another day\'s weight, missed or not');
}
{
  const L = new Lifter({ days: ['1x12, 1x10, 1x8, 1x6'] }).had([[185, 9], [185, 9], [185, 9]], [8, 10]);
  is([L.loads(), L.why(0)], [[140, 160, 180, 200], 'Building up to 200 lb on set 4.'], '2. a pyramid to 200: a tenth lighter for each set under it, as the sheet shows');
  L.go(); is(L.loads(), [145, 165, 185, 205], '2. its last set made: 205, and the others with it');
  const s = L.go(i => (i === 1 ? 6 : undefined));
  is([s.loads, L.loads()[3]], [[145, 165, 150, 165], 205], '2. 6 of 10 on the way up: the next sets are what those reps still give, and 205 is asked again next time');
  const n = L.go(i => (i === 1 ? 9 : undefined)); is(n.loads, [145, 165, 185, 205], '2. 9 of 10 changes nothing');
  // Marked on its last set, a ramp of fives: 10% apart.
  const R = new Lifter({ days: ['1x5, 1x5, 1x5, 1x5, 1x5 top'] }).had([[220, 5]], [5, 5], 1);
  is(R.loads(), [135, 155, 180, 200, 225], '2. five fives with the last marked the heaviest');
  const T = new Lifter({ days: ['1x5, 3x8, 1x5'] }).had([[220, 5]], [5, 5], 1);
  is([T.loads()[0], T.loads()[2], T.why(2)], [225, 225, 'Same weight and reps as set 1.'], '2. a five at both ends: one weight, and one history');
  T.go(i => (i === 2 ? 4 : undefined)); is(T.loads()[0], 225, '2. missed on the last, it is asked again on both');
}

/* ---------- 3. weeks ---------- */
{
  const L = new Lifter({ days: ['3x8-10 / 4x8-10 / 5x8-10 / 3x8-10 ~20%'] }).had([[185, 9], [185, 9], [185, 8]], [8, 10]), seen = [];
  for (let i = 0; i < 5; i++) { const a = L.ask(); seen.push([a.now.week, +a.lines[0].plan.sets, L.loads()[0]]); L.go(() => 9); }
  is(seen, [[1, 3, 185], [2, 4, 185], [3, 5, 185], [4, 3, 150], [1, 3, 185]], '3. more sets a week, then a week 20% lighter: 185, 185, 185, 150, and 185 again');
  const W = new Lifter({ days: ['1x5, 3x8 / 1x5, 3x8 ~20%'] }).had([[220, 5]], [5, 5], 1); W.save(0, [{ exId: 'bench', rr: [8, 8], ps: 3, ln: { i: 1 }, sets: [8, 8, 7].map(r => ({ w: 185 * LB, r })) }]); W.wait(4); W.go(i => (i ? 7 : 4));
  const a = W.ask(); is([a.now.week, W.loads(), W.why(0)], [2, [180, 150], 'Deload week: 20% less weight.'], '3. a lighter week takes its share off every set: 225 and 185 down to 180 and 150');
  W.go(() => 3); is(W.loads(), [225, 185], '3. and its sets, even missed, say nothing of either weight');
}
{
  const L = squat(P531 + ' // 5x10 50%');
  is([L.loads(), L.ask().lines.map(l => +l.plan.sets)], [[175, 200, 230, 135], [1, 1, 1, 5]], '3. sets done after every week\'s own: 5 x 10 at 50%');
  L.go(); is(L.loads(), [190, 215, 245, 135], '3. in the second week too');
}

/* ---------- 4. one lift on two days ---------- */
{
  // 5 x 5 on one day and one heavy five on the other are two weights; the same sets on both are one (the Texas Method; Starting Strength).
  const L = new Lifter({ days: ['5x5', '1x5'] }).had([5, 5, 5, 5, 5].map(r => [205, r]), [5, 5], 1, 0).had([[225, 5]], [5, 5], 1, 1);
  is([L.loads(0), L.loads(1)], [[210], [230]], '4. 5 x 5 at 205 and one five at 225: 210 and 230 next, each by its own day');
  L.go(() => 3, { day: 0 }); is(L.loads(1), [230], '4. a bad 5 x 5 leaves the heavy five alone');
  const S = new Lifter({ days: ['3x5', '3x5'] }).had([5, 5, 5].map(r => [205, r]), [5, 5], 1, 0);
  is(S.loads(1), [210], '4. the same sets on both days: one weight, up every workout');
}
{
  const L = squat([P531, '5x5 70%']), seen = [];
  for (let i = 0; i < 3; i++) for (const day of [0, 1]) { seen.push([day, L.ask(day).now.week, L.max(day)[0]]); L.go(undefined, { day }); }
  is([seen, L.max(0)], [[[0, 1, 270], [1, 1, 270], [0, 2, 270], [1, 1, 270], [0, 3, 270], [1, 1, 275]], [275, 'open']], '4. weeks on one day and one week on the other: the max is the lift\'s, and goes up once both are through');
  const T = squat([P531, P531]); T.go(undefined, { day: 0 }); is([T.ask(0).now.week, T.ask(1).now.week], [2, 1], '4. two days of weeks: each day has its own week');
  T.go(undefined, { day: 0 }); T.go(undefined, { day: 0 }); is([T.ask(0).now.week, T.max(0)], [3, [270, 'open']], '4. a day that is through does its last week again while the other is not');
  for (let i = 0; i < 5; i++) T.go(undefined, { day: 0 });
  is(T.max(0), [275, 'up'], '4. a day not trained for over four weeks is not waited for');
}

/* ---------- 5. weeks off, a deload, a lighter day, an injury, a hold ---------- */
{
  const L = squat(P531); L.go(); L.go(undefined, { wait: 40 });
  is([L.ask().now.week, L.max(), L.why(0)], [1, [240, 'away'], 'Back after 1 month: training max starts lighter, at 240 lb instead of 270.'], '5. over four weeks off: week 1, on a max a tenth lighter');
  L.go(); is([L.ask().now.week, L.max()], [2, [240, 'open']], '5. and on from there');
  const D = squat(P531), d = D.go(undefined, { opts: { deload: true } });
  is([d.loads, d.lines.map(l => !!l.plan.out), D.ask().now.week, D.loads()], [[160, 180, 205], [false, false, false], 1, [175, 200, 230]], '5. a deload: a tenth lighter, no all-out set, and the week still to do');
  ok(/^Deload: about 160\slb for 5 reps, with 3 or more reps in reserve\. No target\.$/.test(d.why[0]) && d.target[0] === '', '5. and it says so', [d.why, d.target]);
  const H = new Lifter({ days: ['1x5, 3x8-10'] }).had([[205, 5]], [5, 5], 1).had([[185, 9], [185, 9], [185, 8]], [8, 10], 1), h = H.go(undefined, { opts: { light: true } });
  is([h.loads, h.lines.map(l => +l.plan.sets), H.loads()], [[185, 165], [1, 2], [210, 185]], '5. a lighter day: each line a tenth lighter, half its sets, and nothing moved by it');
  const J = squat(P531); J.go(); J.st.injuries = [{ id: 'j', m: 'j_knee', note: '', date: J.date }];
  const j = J.ask(); ok(j.lines.every(l => J.lb(l.sg.w) <= 230 && l.sg.why.k === 'injury' && !l.sg.tgt), '5. a flagged knee: no set heavier than last time, and nothing to beat', j.lines.map(l => [J.lb(l.sg.w), l.sg.why.k]));
  const K = squat('1x5 85%', { lift: { hold: true } }); K.go(); is(K.max(), [270, 'held'], '5. Hold the Weight: the max stays');
}

/* ---------- 6. nothing logged yet ---------- */
{
  const L = new Lifter({ days: ['1x5, 3x8-10'] }), a = L.ask();
  is([L.loads(), L.ask().lines[0].sg.text, L.why(1)], [[null, null], 'Pick a weight for 5 reps. Stop with about 2 reps to spare.', 'Do set 1 and this weight fills in.'], '6. a lift never done: no weight made up for any set');
  const d = L.go(i => (i ? undefined : [135, 5]));
  is([d.loads[1], d.why[1]], [115, 'Based on set 1. Change it if it feels off.'], '6. after 135 x 5, 115 for 8 to 10, and it says it is a guess');
  ok(a.now.week === 1 && !a.now.max, '6. and no plan max on a plan with no percent');
  const W = new Lifter({ days: ['1x5, 3x5 -10%'] }), w1 = W.go(i => (i ? undefined : [135, 5])); is([w1.loads[1], w1.why[1]], [120, '10% lighter than set 1.'], '6. fives written 10% lighter are that from the first: 120 after 135');
  // Its lighter sets are the heaviest's from the first workout on, when there was no load to ask yet: they never speak for it.
  for (const [lift, plan, top, next] of [['bench', '1x5, 3x5 -10%', 225, 230], ['backSquat', '1x5, 3x5 -10%', 315, 320], ['deadlift', '1x3, 3x3 -10%', 345, 355]]) {
    const F = new Lifter({ ex: lift, days: [plan] }), f = F.go(i => (i ? undefined : [top, +plan[2]])); is([f.loads[1] < top, F.loads()[0], F.loads()[1] < F.loads()[0]], [true, next, true], `6. ${lift} ${top}, then its lighter sets, all as asked in the first workout: ${next} next`);
  }
  const C = new Lifter({ days: ['1x5, 1x5, 1x5 top'] }); C.go(i => [[135, 185, 225][i], 5]); is(C.loads()[2], 230, '6. fives on the way up to a heaviest one, 135, 185, 225: 230 next');
  const V = new Lifter({ days: ['1x5, 3x5 -10%'] }), v1 = V.go(i => (i ? undefined : [185, 2])); ok(v1.loads[1] <= 155 && v1.loads[1] >= 145, '6. and after only 2 of 5 at 185, lighter than what a five would have been', v1.loads);
  const P = new Lifter({ days: ['1x12, 1x10, 1x8, 1x6'] }), p = P.go(i => (i ? undefined : [100, 12])); is(p.loads.slice(1), [100, 105, 110], '6. a first pyramid from 100 x 12: 100, 105, 110');
  const Q = squat(P531, { max: null }), q = Q.go(i => [[95, 135, 185][i], 5]);
  is([q.lines.map(l => [+l.plan.sets, +l.plan.repMin]), q.target], [[[1, 5], [1, 5], [1, 5]], ['5 reps with a light load', '5 reps, heavier than set 1', '5 reps, about 2 to spare']], '6. percents of no max yet: three fives, each heavier, find it');
  is(q.why, ['No training max yet. Go heavier each set. On set 3, do 5 reps with about 2 to spare. That one sets it.', '', 'This one sets your training max.'], '6. and say so');
  is([Q.max(), Q.ask().now.week, Q.why(0)], [[185, 'found'], 1, 'Training max is 185 lb, about 90% of your best estimate from 185×5.'], '6. 185 x 5 is a best of 208: a max of 185, and week 1 comes next');
  const R = squat(P531, { max: null }); R.go(i => (i < 2 ? [[95, 135][i], 5] : null)); is([R.max(), R.ask().now.find], [null, true], '6. left before its third set, the next workout finds it');
}

/* ---------- 7. kilograms, body weight, assisted lifts, a stack ---------- */
{
  const L = squat(P531, { unit: 'kg', max: 120 }); is(L.loads(), [77.5, 90, 102.5], '7. 120 kg: 77.5, 90, 102.5');
  for (let i = 0; i < 3; i++) L.go(); is([L.max(), L.why(0)], [[122.5, 'up'], 'Training max goes up 2.5 kg, to 122.5. You hit every all-out set.'], '7. up 2.5 kg');
  // 180 lb of body and 60 added: 85% of 240 is 204, 24 added; 65% is 156, under the body alone.
  // The reason never says a share the load isn't at: with nothing added there is nothing lighter, and from 25 lb dumbbells the next are 20.
  const U = new Lifter({ ex: 'pullup', bw: 180, days: ['1x5, 3x8-10 -10%'] }); U.go(() => [0, 6]); is([U.loads(), U.why(1)], [[0, 0], 'You have nothing lighter, so it\'s the same as set 1.'], '7. pull-ups with nothing added: the lighter sets are the same load, and say so');
  const D = new Lifter({ ex: 'dbCurl', days: ['1x8, 3x10 -10%'] }); D.go(i => [i ? 20 : 25, 8]); is([D.loads()[1], D.why(1)], [20, 'About 10% lighter than set 1, as close as your weights get.'], '7. curls at 25 lb: 20 lb is the nearest to a tenth lighter, never said to be a tenth lighter');
  const B = new Lifter({ ex: 'pullup', bw: 180, max: 60, days: [P531] }); is([B.loads(), B.ask().lines[0].sg.target], [[0, 0, 25], '5 reps at BW'], '7. a pull-up with 60 lb: shares of body and load together');
  // With no body weight given its reps say nothing of another load: a short set holds the ones after it to its own load at the most.
  const N = new Lifter({ ex: 'pullup', max: 30, days: ['1x5 60%, 3x5 80%'] }), n = N.loads(), d = N.go(i => (i ? undefined : 1)); is([n, d.loads], [[20, 25], [20, 20]], '7. a pull-up with no body weight given: 1 of 5 at 20 lb, and the rest are 20, not 25');
  // 180 lb of body less 40 of help is 140: 65, 75 and 85% are 91, 105 and 119, so 90, 80 and 60 of help on a stack of tens.
  const A = new Lifter({ ex: 'assistPullup', bw: 180, days: [P531] }); A.go(i => [[-80, -60, -40][i], 5]); is([A.max(), A.loads()], [[-40, 'found'], [-90, -80, -60]], '7. an assisted pull-up: a lower percent is more help, on the stack\'s own steps');
  for (let i = 0; i < 3; i++) A.go(); is([A.max(), A.loads()], [[-35, 'up'], [-90, -70, -60]], '7. its max goes up as less help');
  const S = new Lifter({ ex: 'latPulldown', max: 90, days: [P531] }); for (let i = 0; i < 3; i++) S.go(); is([S.max()[0], S.loads()], [95, [60, 70, 80]], '7. a stack in tens on a max of 95: every weight is one it has');
}

/* ---------- 8. what is saved ---------- */
{
  const L = squat(P531 + ' // 3x10 50%'); L.go(); const s = L.st.sessions[0];
  is(s.ex.map(x => x.ln), [{ out: undefined, i: undefined }, 1, 2, 3].map((_, i) => ({ ...(i ? { i } : {}), ...(i === 2 ? { out: true } : {}), pc: [0.65, 0.75, 0.85, 0.5][i], wk: [1, 3], all: [6, 1], max: s.ex[0].ln.max, at: s.ex[i].ln.at })), '8. a workout keeps, for each line, its place, its marks, the week, the max and the load asked');
  const again = E.normalize(JSON.parse(JSON.stringify(L.st))); is([again.routines, again.sessions, again.exercises.find(e => e.id === L.ex)], JSON.parse(JSON.stringify([L.st.routines, L.st.sessions, L.st.exercises.find(e => e.id === L.ex)])), '8. a plan and a workout read back as they were saved');
  const bad = E.normalize({ ...JSON.parse(JSON.stringify(L.st)), routines: [{ id: 'R', schedule: 'cycle', days: [{ id: 'D0', items: [{ exId: 'bench', sets: 3, repMin: 8, repMax: 10, sp: { weeks: [{ lines: [] }] } }, { exId: 'row', sets: 3, repMin: 8, repMax: 10, sp: { weeks: [{ lines: [{ n: 99, lo: 'x', hi: 3, pc: 9, off: 0.2, top: 1 }], off: 4 }], by: 'z' } }] }] }] }).routines[0].days[0].items;
  is([bad[0].sp, bad[1].sp, bad[0].sets], [undefined, { weeks: [{ lines: [{ n: 30, lo: bad[1].sp?.weeks[0].lines[0].lo, hi: bad[1].sp?.weeks[0].lines[0].hi, off: 0.2 }] }] }, 3], '8. a damaged plan falls back to what can be read, the lift\'s own sets and reps kept');
  const P = new Lifter({ days: ['3x8-10'] }).had([[185, 9], [185, 9], [185, 8]], [8, 10]), plain = P.ask().lines; is([plain.length, plain[0].ln, plain[0].sg], [1, undefined, E.suggestIn(P.M(), 'bench', P.plan(0), { before: P.date })], '8. a plain lift is asked exactly what it was, with nothing marked');
  const O = new Lifter({ days: ['3x5+'] }).had([5, 5, 5].map(r => [225, r]), [5, 5]); is([O.loads(), O.ask().lines[0].ln], [[230], { out: true }], '8. three fives with the last all-out: one weight, one mark');
  O.go((i, s) => (s === 2 ? 10 : 5)); is(O.loads(), [245], '8. 5, 5, 10 at 230: 245, by the all-out set, not one step');
  ok(/Your all-out set at 230\slb got 10 reps, well past your target of 5\. Try 245\slb for 5 reps\. Last set: get at least 5 reps/.test(O.ask().lines[0].sg.text) && O.why(0) === '', '8. and it says so behind the i, with how to do the last set', O.ask().lines[0].sg.text);
}

/* ---------- 9. limits, on made-up plans ---------- */
{
  let x = 7; const rnd = n => { x = (x * 1103515245 + 12345) % 2147483648; return x % n; };
  const lifts = [['bench', 185, null], ['backSquat', 270, null], ['latPulldown', 120, null], ['dbCurl', 25, null], ['pullup', 25, 180], ['legPress', 360, null]], bad = { over: [], light: [], num: [], twice: [], words: [] };
  let n = 0;
  for (let i = 0; i < 400; i++) {
    const [ex, w, bw] = lifts[rnd(lifts.length)], k = 1 + rnd(4), pc = rnd(3) === 0;
    const day = Array.from({ length: k }, () => { const lo = 3 + rnd(10); return `${1 + rnd(4)}x${lo}${rnd(2) ? '-' + (lo + 2) : ''}${rnd(4) === 0 ? '+' : ''}${pc ? ` ${50 + 5 * rnd(10)}%` : rnd(5) === 0 ? ' -10%' : ''}`; }).join(', ');
    const L = new Lifter({ ex, bw, max: pc ? w : null, days: [day + (rnd(4) === 0 ? ` / ${day} ~20%` : '') + ' // 1x5'.repeat(+(rnd(6) === 0))] }).had([[w, 8], [w, 8], [w, 7]], [6, 8], 2);
    for (let t = 0; t < 6; t++) {
      const a = L.ask(), W = a.lines.map(l => l.sg.w), top = Math.max(...W), g = L.go((l, s) => { const p = a.lines[l].plan; return Math.max(0, +p.repMin - 2 + rnd(5)); });
      n++;
      const line = [day, W.map(v => L.lb(v)), g.loads];
      if (W.some(v => v == null || !Number.isFinite(v)) || g.loads.some(v => v == null || !Number.isFinite(v))) bad.num.push(line);
      // What today's sets showed only ever brings a set down.
      if (g.loads.some((v, j) => v > L.lb(W[j]) + 1e-6)) bad.over.push(line);
      if (!bw && W.some(v => v <= 0)) bad.light.push(line);
      if (JSON.stringify(L.loads()) !== JSON.stringify(L.loads())) bad.twice.push(line);
      if (g.why.some(y => /undefined|null|NaN|\bmax of\b|  /.test(y)) || g.target.some(y => /undefined|null|NaN/.test(y))) bad.words.push(g.why);
      if (!pc) { const lead = a.lines.findIndex(l => L.lb(l.sg.w) === L.lb(top)); if (lead < 0) bad.over.push(line); }
    }
  }
  for (const [k, m] of Object.entries({ num: 'every set has a weight', over: 'a set done never makes a later one heavier that day', light: 'no set is asked at nothing', twice: 'the same log gives the same answer', words: 'every line of words is whole' })) ok(!bad[k].length, `9. ${m}, on ${n} workouts of 400 made-up plans`, bad[k].slice(0, 3));
}
/* ---------- 10. the sets a plan holds ---------- */
{
  /** A lifter benching every Monday on `plan`, who did each of `weeks` (each a plan of its own) as asked before it. */
  const monday = (plan, weeks = []) => {
    const L = new Lifter({ days: [plan] }), R = L.st.routines[0], it = R.days[0].items[0];
    R.schedule = 'weekly'; for (let i = 1; i < 7; i++) R.days.push({ id: 'D' + i, name: 'Rest', rest: true, items: [] });
    const on = t => { const x = L.item(t, 0); delete it.sp; Object.assign(it, { sets: x.sets, repMin: x.repMin, repMax: x.repMax }, x.sp ? { sp: x.sp } : {}); };
    for (const t of weeks) { on(t); L.go(() => (L.n ? undefined : [185, 8]), { wait: 7 }); }
    on(plan); return L;
  };
  const chest = t => { const L = monday(t); return E.plannedSetsIn(L.M(), L.st.routines[0]).chest; };
  is(['5x8-10', '1x5, 4x8-10', P531 + ' // 5x10 50%', '3x5 / 5x5'].map(chest), [5, 5, 8, 4], '10. the sets a week of a plan: every row counted, weeks that differ averaged');
  const D = monday('1x5, 4x8-10', ['1x5, 4x8-10', '1x5, 4x8-10']); D.st.breaks = [{ k: 'deload', from: D.date, to: '2026-02-01' }]; D.st = E.normalize(D.st);
  is(E.weekStatsIn(D.M()).tgt, D.ask(0, { deload: true }).lines.reduce((a, l) => a + +l.plan.sets, 0), '10. a deload week holds the sets its workout asks');
  // What four past weeks asked is what they were planned at, whatever the plan is now.
  const asked = (plan, was) => { const L = monday(plan, Array(4).fill(was)); return E.weeksAvgIn(L.M(), ['2026-01-05', '2026-01-12', '2026-01-19', '2026-01-26'])._ask.chest; };
  is([asked('1x5, 4x8-10', '3x8-10'), asked('3x8-10', '1x5, 4x8-10')], [asked('5x8-10', '3x8-10'), asked('3x8-10', '5x8-10')], '10. weeks done before a plan changed are asked the sets they had');
  ok(asked('3x8-10', '3x8-10') < asked('3x8-10', '5x8-10'), '10. (and that is a number that differs)');
  // A new install's starter routine is replaced by a first-run choice only while nothing in it was changed.
  const S = monday('3x8-10').st.routines[0], sig = E.routineSig(S), own = monday('1x5, 3x8-10').st.routines[0]; S.name = own.name;
  is([E.dropStarter([S], [], [sig]).length, E.dropStarter([own], [], [sig]).length], [0, 1], '10. a starter given a plan of its own is kept beside the routine picked next');
}
console.log(fails.length ? `\n${fails.length} FAILED` : '\nALL PASS');
process.exit(fails.length ? 1 : 0);
