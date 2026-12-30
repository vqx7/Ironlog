// The engine runs alone (phase 3b, r52; ARCHITECTURE.md). The modules of
// the engine and the analytics, bundled for Node with no page, are given the
// wide histories of tests/wide.js as the page normalized them, deep-frozen, with the page's
// language and time zone. Each of the names live.ts gives the legacy
// script (r52's 74, routineUpdates since r53, and since r54 plannedSets,
// avgFirstWeek, lastLighterWeek, muscleStatus,
// weeksAvg, avgWait, sessionWords
// and heavierLoad, since r55 oddLoad, since r55.1 lightZero (since 2.93 with a light 0 already logged, item 28), and since 2.80 greyW, effW, greyU and effU, read from
// live.ts) is called with the page's own arguments
// on a fresh model and must give the page's answer, then again on a second
// fresh model; so is each of PLAIN, the engine's functions the legacy script
// calls directly that take no model (since r53 avgWeeksTxt, whose lines no
// adapter reaches, and since r54 the routine helpers and musTrend). The bundle runs
// strict, so a write to the frozen log, a frozen argument or one of the
// modules' tables (all frozen too) throws and shows as a different answer;
// and on every tenth history the second model reads the log through a proxy
// that records any attempt to change it, so an attempt whose error the code
// catches is seen as well. The functions only the engine calls (sgEasyIn, idxLiftIn and the
// like) are reached through these, and how much of each module runs is
// measured with V8's own coverage and Node's source maps: the lines run in
// each module are a ratchet in ARCHITECTURE.md that may only rise.
// One time zone on every machine, for the page and for Node (the browser
// inherits it), so the same histories run the same lines everywhere and the
// ratchet below reads the same on GitHub as here.
if (process.argv[2] !== '--child') process.env.TZ = 'UTC';
const fs = require('fs'); const path = require('path'); const os = require('os');
const { spawn } = require('child_process');
const ROOT = path.join(__dirname, '..'); const APP = path.join(ROOT, 'src', 'app');
// CL-1 (2.39) split engine.ts and analytics.ts (logindex.ts since 2.97) by job; the modules split out are measured as the ones they left were.
const MODULES = ['breaks', 'model', 'units', 'routines', 'gym', 'format', 'loads', 'logindex', 'time', 'weeks', 'coach', 'engine', 'plans', 'pick', 'setread', 'usual', 'judge', 'nextload', 'prs', 'trend', 'targets', 'formulas', 'bests', 'loadsteps', 'oddloads', 'lines', 'planmax', 'lineasks', 'linewords', 'adjust', 'askwords', 'rowask', 'due', 'goals', 'rewards'];
// The wide histories (tests/wide.js), in batches of 100 (each batch's calls are about 100 MB as text).
const K = +process.env.ENGINE_N || 1000, BATCH = 100;
// The engine's functions that take no model and that the digest calls (tests/wide.js), run in Node beside the adapters,
// and since r54 the routine helpers the legacy script reads from routines.ts (EXTRA below calls them): when Finish's
// offer and a lift's own plan moved to plans.ts (r54) the lines that ran went with them, and these keep routines.ts's share;
// and r55's routine helpers: what a session records of its routine (pwOf), a first-run choice replacing the starter
// (dropStarter), a day given an exercise (trainOn) and the item a lift's plan comes from (planItemOf).
// 2.97: whether a routine's days are a week, where its workouts are, and those workouts on weekdays picked, the same share.
// 2.75: a cycle's next training day (nextTrainIdx) and a day's second workout's name (pmNameOf), which keep routines.ts's share.
// r64 (302): the rest a ready-made routine gives each lift, and the signatures the routines had up to r63.
const PLAIN = ['lighterItem', 'fillStyle', 'linesElsewhere', 'linesSaid', 'planSaid', 'outsSaid', 'spansOf', 'spanOn', 'spanDays', 'withoutDays', 'withSpan', 'withGaps', 'withEnded', 'withSkip', 'skipOf', 'sortedBreaks', 'skipsIn', 'avgWeeksTxt', 'dayLabel', 'daySets', 'ssLetters', 'routineSig', 'tplCountLine', 'pwOf', 'dropStarter', 'trainOn', 'planItemOf', 'nextTrainIdx', 'weekLong', 'workoutPlaces', 'onWeekdays', 'pmNameOf', 'platesPerSide', 'kindable', 'kindOf', 'kindFields', 'planSetsOf', 'withPlanSets', 'templateRest', 'templateSigsBefore', 'gymClean', 'onUnitSteps', 'loadWords', 'loadNote', 'estInLoad', 'goalOf', 'bodyRate', 'bodyGoal', 'ownBand', 'keyed', 'changedDay', 'sessionTag', 'goalGap'];
// The two of them that take a function (3.0): whether a lift is held for time, from the ids that are, and an id for each thing new, counted from 1; the
// same in the page and in Node.
const GIVEN = { changedDay: f => (day, u, held) => f(day, u, id => held.includes(id)), keyed: f => u => { let n = 0; return f(u, () => 'id' + ++n); } };
// Every adapter live.ts gives the legacy script, read from live.ts itself, so a new one cannot go uncalled.
// Three go by another name than the function they give (3.0: todayCard, logGap, liftJump), so FN is each one's function.
const FN = Object.fromEntries([...fs.readFileSync(path.join(APP, 'live.ts'), 'utf8').matchAll(/^export const (\w+) = live\((\w+In)\);$/gm)].map(m => [m[1], m[2]]));
const ADAPTERS = Object.keys(FN);
// What the page's test hook adds to an adapter's answer (main.ts): the coach's change as one sentence, its head and then
// what it says. Node adds the same, so the coach's every field is compared, and the sentence too.
const HOOK = { coach: c => ({ ...c, text: [c.head, c.said].filter(Boolean).join('. ') }) };
// The adapters added since r53, and the plain functions above the digest does not call (tests/wide.js's digest is kept
// as r52 wrote it): their calls are made here, after it, with these arguments.
const EXTRA = {
  // Each routine's day labels (a cycle's Day N, a weekly one's weekday), planned sets a day, superset letters and signature, and the templates' line.
  // r65 (A-8): a gym read from what was stored, its dumbbells, plates, rack and stack typed well and badly, and none at all.
  gymClean: () => [[{ u: 'lb', kb: [25, '35', -5, 'x', 25], plates: [45, 25, '10', 99], stack: 10, db: { lo: 5, hi: 50, st: 5 } }], [{ u: 'kg', kb: 'none', plates: null, stack: -1, db: { lo: 2, hi: 40, st: 2, fine: 1, fineTo: 10 } }], [{ u: 'st' }], [null]],
  dayLabel: (s) => s.routines.flatMap(r => [[r, 0], [r, 3], [{ ...r, schedule: 'weekly' }, 2]]), daySets: (s) => s.routines.flatMap(r => r.days.map(d => [d])),
  // r64 (302): each lift of the log's routines at its own rest and at 45 s, and the old signatures.
  templateRest: (s) => s.routines.flatMap(r => r.days.flatMap(d => d.items.flatMap(it => [[it.exId, +it.rest], [it.exId, 45]]))), templateSigsBefore: () => [[]],
  ssLetters: (s) => s.routines.flatMap(r => r.days.map(d => [d.items])), routineSig: (s) => s.routines.map(r => [r]), tplCountLine: () => [[]],
  // r55: each routine's sessions a week by id (and an id no routine has), the routines less the first one's signature as a
  // starter, each day given an exercise, and where each tagged lift's plan comes from, with and without a day to look at first.
  pwOf: (s) => [[s.routines, s.activeRoutineId], [s.routines, 'none'], [[], '']],
  dropStarter: (s) => [[s.routines, s.sessions, s.routines.slice(0, 1).map(r => window.__ironlog.routineSig(r))], [s.routines, [], []]],
  trainOn: (s) => s.routines.flatMap(r => r.days.map(d => [d])),
  // r58 (339 h): the sets a routine plans for a lift, a day first, in the routine in use and one that is gone; and Finish's
  // exercises given them on a day of the routine; since r70 (NEW-51, R70-5) a blank session given its nearest day's sets
  // (1, 3, 4 and 5 sets, a warm-up aside), none in Freestyle or for a routine gone, and none on an edit.
  planSetsOf: (s, ids) => ids.slice(0, 4).flatMap(id => [[s.routines, s.activeRoutineId, null, id], [s.routines, s.activeRoutineId, ((s.routines.find(r => r.id === s.activeRoutineId) || { days: [] }).days[1] || {}).id || null, id], [s.routines, 'none', null, id]]),
  withPlanSets: (s, ids) => { const day = ((s.routines.find(r => r.id === s.activeRoutineId) || { days: [] }).days[0] || {}).id || null; const ex = () => ids.slice(0, 4).map((id, k) => ({ exId: id, sets: Array.from({ length: [1, 3, 4, 5][k] }, (_, j) => ({ w: 50, r: 8, warm: j === 0 && k === 3, drop: false })) })); const on = { routineId: s.activeRoutineId, freestyle: false }; return [[ex(), { routineId: s.activeRoutineId, dayId: day }, s.routines, on], [ex(), { routineId: s.activeRoutineId, dayId: day, free: true }, s.routines, on], [ex(), { routineId: s.activeRoutineId, dayId: null }, s.routines, on], [ex(), { routineId: '', dayId: null, free: true }, s.routines, { routineId: s.activeRoutineId, freestyle: true }], [ex(), { routineId: '', dayId: null, free: true }, s.routines, { routineId: 'none', freestyle: false }], [ex(), { routineId: s.activeRoutineId, dayId: day, editingId: 'e1' }, s.routines, on]]; },
  // r70 (364 b-2): Today's Lifts moving, the rising lifts with their lines and latest heaviest sets.
  liftsMoving: () => [[]],
  // 2.90 (NEW-322): Stats' Within Reach, the PRs a rep or two past each lift's last top set by the one PR rule.
  withinReach: () => [[]],
  // 2.97: "When Do You Train?": whether a routine's days are a week, where its workouts are, and the same workouts on weekdays picked.
  weekLong: (s) => s.routines.map(r => [r]), workoutPlaces: (s) => s.routines.map(r => [r]),
  // A workout a day, so no rest day is made, whose id would be random.
  onWeekdays: () => [[{ name: 'Daily', schedule: 'cycle', days: [...'ABCDEFG'].map(n => ({ id: n, name: n, rest: false, items: [] })) }, [6, 5, 4, 3, 2, 1, 0]]],
  // 2.75: a cycle's next training day, from before any day, after each, and on routines with no training day; a day's second workout's name, given or not.
  nextTrainIdx: (s) => [...s.routines.flatMap(r => [[r, -1], [r, 0], [r, r.days.length - 1]]), [{ days: [{ rest: true, items: [] }] }, -1], [{ days: [{ rest: true, items: [] }, { rest: true, items: [] }] }, 1]],
  pmNameOf: (s) => [...s.routines.flatMap(r => r.days.map(d => [d])), [{ name: 'Legs', pmName: 'Legs, evening' }], [{ name: 'Legs' }]],
  planItemOf: (s, ids) => s.routines.slice(0, 2).flatMap(r => ids.slice(0, 6).flatMap(id => [[r, id], [r, id, r.days.length > 1 ? r.days[1].id : null]])),
  // A lift's all-time bests, now and as of the log's middle session (a past workout's), and where the weeks are counted from.
  allTimeBests: (s, ids) => ids.flatMap(id => [[id], [id, s.sessions.length ? s.sessions[Math.floor(s.sessions.length / 2)].date : '']]),
  logBack: () => [[]], logStart: () => [[]],
  // 2.46 (REV9-3): what a week's sessions recorded their routine planned, for the log's first weeks and a week before it.
  weekRecorded: (s) => [...new Set(s.sessions.slice(0, 8).map(x => window.__ironlog.weekStart(x.date)))].map(w => [w]).concat([['2020-01-06']]),
  // 2.47 (NEW-110): each lift's records since it came back from a long break, none for most, and a lift with no history.
  sinceBack: (s, ids) => ids.map(id => [id]).concat([['noSuchLift']]),
  // The plates one side takes (r56.1, PENDING 333): a load typed as shown in lb on kg plates (110.2 lb, 15 kg a side within
  // its tolerance, and strictly), lb plates, the bar alone, and less than the smallest plate.
  platesPerSide: () => [[[25, 20, 15, 10, 5, 2.5, 1.25], 14.993, 0.0113], [[25, 20, 15, 10, 5, 2.5, 1.25], 14.993, 1e-6], [[45, 35, 25, 10, 5, 2.5], 92.5, 0.025], [[45, 35, 25, 10, 5, 2.5], 0, 1e-6], [[25, 20, 15, 10, 5, 2.5, 1.25], 1.2, 1e-6]],
  // 2.80 (NEW-256): whether a lift's machines are each a stack or plates, the kind it reads as, and the settings that read
  // it as each: the log's machine and cable lifts, a lift of one's own on a machine, the library's Leg Press, a Smith, a
  // bodyweight, assisted or timed machine lift, and machine lifts set per side, as a total with plates, and per dumbbell.
  // (Each is run in the page as its own text, so each names its lifts in full.)
  kindable: (s) => [...s.exercises.filter(e => e.equip === 'machine' || e.equip === 'cable').slice(0, 6), { id: 'c_m', equip: 'machine', bw: false }, { id: 'legPress', equip: 'machine', bw: false }, { id: 'c_c', equip: 'cable', bw: false }, { id: 'c_s', equip: 'smith', bw: false }, { id: 'c_b', equip: 'machine', bw: true }, { id: 'c_a', equip: 'machine', bw: true, assist: true }, { id: 'c_t', equip: 'machine', bw: false, timed: true }, { id: 'c_side', equip: 'machine', bw: false, load: 'side' }, { id: 'c_tot', equip: 'machine', bw: false, load: 'total', plates: 'side' }, { id: 'c_each', equip: 'machine', bw: false, load: 'each' }, { id: 'legPress', equip: 'machine', bw: false, load: 'stack', plates: 'none' }].map(e => [e]),
  kindOf: (s) => [...s.exercises.filter(e => e.equip === 'machine' || e.equip === 'cable').slice(0, 6), { id: 'c_m', equip: 'machine', bw: false }, { id: 'legPress', equip: 'machine', bw: false }, { id: 'c_c', equip: 'cable', bw: false }, { id: 'c_s', equip: 'smith', bw: false }, { id: 'c_b', equip: 'machine', bw: true }, { id: 'c_a', equip: 'machine', bw: true, assist: true }, { id: 'c_t', equip: 'machine', bw: false, timed: true }, { id: 'c_side', equip: 'machine', bw: false, load: 'side' }, { id: 'c_tot', equip: 'machine', bw: false, load: 'total', plates: 'side' }, { id: 'c_each', equip: 'machine', bw: false, load: 'each' }, { id: 'legPress', equip: 'machine', bw: false, load: 'stack', plates: 'none' }].map(e => [e]),
  kindFields: (s) => [...s.exercises.filter(e => e.equip === 'machine' || e.equip === 'cable').slice(0, 6), { id: 'c_m', equip: 'machine', bw: false }, { id: 'legPress', equip: 'machine', bw: false }, { id: 'c_c', equip: 'cable', bw: false }, { id: 'c_s', equip: 'smith', bw: false }, { id: 'c_b', equip: 'machine', bw: true }, { id: 'c_a', equip: 'machine', bw: true, assist: true }, { id: 'c_t', equip: 'machine', bw: false, timed: true }, { id: 'c_side', equip: 'machine', bw: false, load: 'side' }, { id: 'c_tot', equip: 'machine', bw: false, load: 'total', plates: 'side' }, { id: 'c_each', equip: 'machine', bw: false, load: 'each' }, { id: 'legPress', equip: 'machine', bw: false, load: 'stack', plates: 'none' }].flatMap(e => [[e, 'stack'], [e, 'plates']]),
  plannedSets: (s) => s.routines.map(r => [r]), avgFirstWeek: () => [[]], lastLighterWeek: () => [[]],
  // A week's sets so far and a plain average; the weekly averages, which carry the muscles on plan, reach it through the coach and regionBalance.
  muscleStatus: () => [[{ chest: 5, quads: 22, biceps: 0, serratus: 3 }], [{ chest: 5, quads: 22, biceps: 0 }, true], [null]],
  // The log's last three weeks trained, as the radar's fallback reads them (Monday-start weeks, as util's weekStart).
  weeksAvg: (s) => { const ws = d => { const t = new Date(d + 'T12:00:00Z'); return new Date(t.getTime() - ((t.getUTCDay() + 6) % 7) * 864e5).toISOString().slice(0, 10); }; const all = [...new Set(s.sessions.map(x => ws(x.date)))].sort(); return [[all.slice(-3)], [[]]]; },
  // Whether a muscle has a weekly target (r58, 339 e): one by default, one the app does not give one, and one tracked only.
  hasTarget: () => [['chest'], ['traps'], ['serratus'], ['neck'], ['forearms']],
  // A lift's sessions as its rules read them (r61, 343 7): all of them, up to the log's middle session, and up to today.
  liftRead: (s, ids) => ids.flatMap(id => [[id], [id, s.sessions.length ? s.sessions[Math.floor(s.sessions.length / 2)].date : ''], [id, '9999-12-31']]),
  // 390 C: the machine a lift of the workout in progress is on, the machines each lift was done on, and the machine to save.
  draftMachine: (s, ids) => ids.map(id => [id]), liftMachines: (s, ids) => ids.map(id => [id]), machineToSave: (s, ids) => ids.map(id => [id]),
  // 2.95 (item 147): the lift a pick is held as, each lift and each variation that counts with one, and the name a card
  // or plan item is shown by: its lift's, a variation's, and one naming a variation that is not the lift's.
  liftOf: (s, ids) => [...ids.map(id => [id]), ...s.exercises.filter(e => e.of).map(e => [e.id])],
  itemName: (s, ids) => [...ids.map(id => [{ exId: id }]), ...s.exercises.filter(e => e.of).flatMap(e => [[{ exId: e.of, vr: e.id }], [{ exId: ids[0], vr: e.id }]])],
  avgWait: () => [[]],
  // History's words for each lift of a session (r54): the log's newest sessions, and none.
  sessionWords: (s) => [[s.sessions.slice(-6).map(x => x.id)], [[]]],
  // Each tagged lift a step up from loads on and off its rack, to a little above and well above (moved from the legacy script in r54).
  // 2.97: the workouts a day's sets are judged against as PRs, and how a lift's sets are read for them.
  prBefore: (s, ids) => ids.flatMap(id => [[id, window.__ironlog.today()], [id, s.sessions.length ? s.sessions[Math.floor(s.sessions.length / 2)].date : '']]),
  prRead: (s) => s.exercises.slice(0, 12).flatMap(e => [[e, window.__ironlog.today()], [e, '2020-01-01']]),
  // 2.97: a muscle's weekly target and who set it (targets.ts): each muscle and a key that is none, on the plan in use, on a plan given and on none.
  ...Object.fromEntries(['targetNow', 'measure'].map(n => [n, () => [...Object.keys(window.__ironlog.BANDS), 'nope'].map(m => [m])])), ownTarget: () => Object.keys(window.__ironlog.BANDS).map(m => [m]),
  targetOn: (s) => { const L = window.__ironlog; return Object.keys(L.BANDS).flatMap(m => [[m, null], [m, { [m]: 7.5 }], [m, { [m]: 0.5 }], ...s.routines.slice(0, 1).map(r => [m, L.plannedSets(r)])]); },
  underUsual: (s) => [[{}], ...s.routines.map(r => [window.__ironlog.plannedSets(r)])],
  // A ready-made plan as it stood before 2.85, and a key no plan has.
  unrecordedFit: () => [[[]], [[window.__ironlog.routineFromTemplate('str5')]]],
  priority: () => [[]], pushes: () => [[]], holds: (s, ids) => ids.map(id => [id]),
  // 2.97: what advice a muscle short of its target gets, and which are short, on the log's weekly average.
  shortMuscles: () => { const a = window.__ironlog.actualAvg4(); return a ? [[a]] : []; },
  setsAdvice: () => { const L = window.__ironlog, a = L.actualAvg4(); return a ? Object.keys(L.BANDS).flatMap(m => [[a, { m, got: a[m] || 0 }], [a, { m, got: 0 }]]) : []; },
  // 2.97: a rate of bodyweight from weigh-ins (once a week, one that is noise, too few, old, none), where a rate stands against a goal, and a
  // target an older build stored: the app's own, fitted to a plan or raised or eased for another, and the lifter's.
  bodyRate: () => { const L = window.__ironlog, t = L.today(), ins = (n, f) => Array.from({ length: n }, (_, i) => ({ date: L.addDays(t, 7 * (i - n + 1)), kg: f(i) })); return [[ins(8, i => 80 + 0.2 * i), t], [ins(8, i => 80 + (i % 2 ? 3 : -3)), t], [ins(3, i => 80 + i), t], [ins(8, () => 80), L.addDays(t, 40)], [[], t]]; },
  bodyGoal: () => [[0.3, 0.1, 0.25], [0.9, 0.1, 0.25], [-0.5, 0.1, 0.25], [0.1, 0.2, 0.25], [0, 0.2, 0]].map(([week, margin, goal]) => [{ week, margin, days: 42, n: 7 }, goal]),
  ownBand: () => { const B = window.__ironlog.BANDS, b = B.chest.slice(); return [['chest', b, {}, undefined], ['chest', [4, b[1]], {}, { chest: 4 }], ['chest', [4, b[1]], {}, { quads: 4 }], ['chest', [4, b[1]], { ownTargets: ['chest'] }, { chest: 4 }], ['chest', b.map(x => Math.round(x * 1.25)), { profile: { focus: ['chest'] } }, undefined], ['quads', [Math.ceil(B.quads[0] * 0.67), B.quads[1]], { profile: { focus: ['chest'] } }, 'x'], ['neck', [2, 9], {}, undefined]]; },
  // 2.97: whether Today offers a lighter week and why, and what a lift with no gain does next.
  lighterOffer: () => [[]], behindNext: (s, ids) => ids.map(id => [id]),
  // 2.97: whether a lift's sets compare at different loads, and a set's load as every reader of the log reads it.
  scored: (s, ids) => ids.map(id => window.__ironlog.EX(id)).concat(s.exercises.slice(0, 8)).map(e => [e]),
  readLoad: (s, ids) => ids.map(id => window.__ironlog.EX(id)).concat([null]).flatMap(e => [[e, { w: 40, r: 5 }], [e, { w: null, r: 5 }]]),
  // 2.37 (ST-6): minus and plus, the next load down and up from on and off a lift's loads, with a step of its own, and from none.
  tapLoad: (s, ids) => ids.map(id => s.exercises.find(e => e.id === id)).filter(Boolean).flatMap(e => [[20, 1], [20, -1], [5.443, 1], [50, -1], [170, 1], [0, -1], [0, 1]].map(([w, dir], i) => [e, { sets: 3, repMin: 8, repMax: 12, rir: 1, rest: 90, ...(i === 3 ? { inc: 2.5 } : {}), ...(i === 4 ? { jump: 5 } : {}) }, w, dir, window.__ironlog.today()])),
  // 2.98: how far a lift goes up from a load, on its list, off it, none, and with a step of its own; and from the load it was last done at.
  hasLoad: (s, ids) => { const L = window.__ironlog; return ids.map(id => s.exercises.find(e => e.id === id)).filter(Boolean).flatMap(e => [20, 5.443, 61, -10, 0].map(w => [e, L.planFor(e.id), w])); },
  usualStep: (s, ids) => ids.map(id => s.exercises.find(e => e.id === id)).filter(Boolean).flatMap(e => [20, 5.443, 50, null, 0, 1000].map((w, i) => [e, { sets: 3, repMin: 8, repMax: 12, rir: 1, rest: 90, ...(i === 2 ? { inc: 2.5 } : {}) }, w])),
  liftStep: (s, ids) => ids.map(id => s.exercises.find(e => e.id === id)).filter(Boolean).flatMap(e => [[8, 12], [5, 5]].map(([repMin, repMax]) => [e, { sets: 3, repMin, repMax, rir: 1, rest: 90 }])),
  // 2.83 (NEW-283): Take a Break's reads: the spans the log holds, the one a day is in and whether it is a rest day,
  // on the days around today, each break's first and last day and the day after; each lift easing back in after an
  // injury cleared, today, a month back and a month on.
  spans: () => [[]],
  // 2.95.8 (NEW-396): what kind of week each of the last ten was, and its word on the charts; adherence; and why the streak stands where it does.
  weekKind: () => { const L = window.__ironlog; return [0, 1, 2, 3, 4, 5, 6, 7, 8, 9].map(k => [L.weekStart(L.addDays(L.today(), -7 * k))]); },
  weekWord: () => { const L = window.__ironlog; return [0, 1, 2, 3, 4, 5, 6, 7, 8, 9].map(k => [L.weekStart(L.addDays(L.today(), -7 * k))]); },
  adherence: () => [[]], streakWhy: () => [[]],
  // 2.84: the weekday the lifter's week starts on, and the first day of the week holding each of a few days around today
  // and each session's date (a quarter of the wide histories start their week on another day, tests/wide.js).
  weekFrom: () => [[]],
  weekStart: (s) => { const L = window.__ironlog; const t = L.today(); return [...[-8, -1, 0, 1, 6].map(k => [L.addDays(t, k)]), ...s.sessions.slice(0, 6).map(x => [x.date])]; },
  // Its plain functions on lists: the log's breaks and older builds' marks read as spans, the span a day is in, a span's
  // days, days taken out (inside, across either end, all of it, a skip), a span or skip put in over what is there, the
  // stored order, and a routine's skips in a window.
  spansOf: (s) => [[s.breaks], [undefined], [[{ id: '2026-10-12', k: 'deload', from: '2026-10-12', to: '2026-10-18' }, { id: '2026-10-05', k: 'rest', from: '2026-10-05', to: '2026-10-11' }, { id: '2026-10-07:r1:d0:1', k: 'skip', on: '2026-10-07', r: 'r1', day: 'd0', t: 1791000000000 }]]],
  spanOn: () => { const L = window.__ironlog; const sp = L.spans(); const t = L.today(); return [-8, -1, 0, 1, 6, 13].map(k => [sp, L.addDays(t, k)]).concat([[[], t]]); },
  spanDays: () => [[{ from: '2026-10-05', to: '2026-10-05' }], [{ from: '2026-10-05', to: '2026-10-18' }], [{ from: '2026-12-28', to: '2027-01-03' }]],
  withoutDays: (s) => { const L = window.__ironlog; const b = s.breaks || []; const t = L.today(); const w = [{ k: 'rest', from: '2026-10-05', to: '2026-10-18' }, { k: 'deload', from: '2026-10-20', to: '2026-10-26' }, { id: '2026-10-07:r1:d0:1', k: 'skip', on: '2026-10-07', r: 'r1', day: 'd0', t: 1791000000000 }]; return [[b, t, t], [b, L.addDays(t, -3), L.addDays(t, 3)], [b, '2000-01-01', '2099-12-31'], [w, '2026-10-08', '2026-10-10'], [w, '2026-10-01', '2026-10-06'], [w, '2026-10-17', '2026-10-21'], [w, '2026-10-26', '2026-10-30'], [w, '2026-10-05', '2026-10-26']]; },
  withSpan: (s) => { const L = window.__ironlog; const b = s.breaks || []; const t = L.today(); return [[b, { k: 'rest', from: t, to: L.addDays(t, 6) }], [b, { k: 'deload', from: L.addDays(t, -2), to: L.addDays(t, 2) }], [[], { k: 'rest', from: t, to: t }]]; },
  // An older build's mark ended: its days before today kept where no span of the lifter's holds them (inside, across
  // either end, and all of them).
  withGaps: (s) => { const L = window.__ironlog; const b = s.breaks || []; const t = L.today(); const w = [{ k: 'deload', from: '2026-10-06', to: '2026-10-07' }, { id: '2026-10-08:r1:d0:1', k: 'skip', on: '2026-10-08', r: 'r1', day: 'd0', t: 1791100000000 }]; return [[b, { k: 'rest', from: L.addDays(t, -6), to: L.addDays(t, -1) }], [w, { k: 'rest', from: '2026-10-05', to: '2026-10-10' }], [w, { k: 'deload', from: '2026-10-07', to: '2026-10-09' }], [w, { k: 'rest', from: '2026-10-06', to: '2026-10-07' }], [[], { k: 'rest', from: '2026-10-05', to: '2026-10-05' }]]; },
  withEnded: (s) => { const L = window.__ironlog; const b = s.breaks || []; const t = L.today(); const own = b.filter(x => x.k !== 'skip'); const w = [{ k: 'deload', from: '2026-10-08', to: '2026-10-09' }, { k: 'rest', from: '2026-10-20', to: '2026-10-26' }]; const rw = { k: 'rest', from: '2026-10-05', to: '2026-10-11', was: 'rw' }; const out = []; for (const x of own) for (const how of ['end', 'remove']) out.push([b, x, how, t]); for (const how of ['end', 'remove']) for (const d of ['2026-10-04', '2026-10-05', '2026-10-08', '2026-10-10', '2026-10-12', '2026-10-15']) { out.push([w, rw, how, d]); out.push([w, { k: 'rest', from: '2026-10-20', to: '2026-10-26' }, how, d === '2026-10-15' ? '2026-10-29' : L.addDays(d, 17)]); } out.push([w, { k: 'deload', from: '2026-10-05', to: '2026-10-11', was: 'dw' }, 'end', '2026-10-09']); return out; },
  withSkip: (s) => { const L = window.__ironlog; const b = s.breaks || []; const t = L.today(); const k = { id: `${t}:r1:d0:1`, k: 'skip', on: t, r: 'r1', day: 'd0', t: 1791000000000 }; const k2 = { ...k, id: `${t}:r1:d1:2`, day: 'd1', part: 2 }; return [[b, k], [[k], k], [b, k2], [[k2], k]]; },
  sortedBreaks: (s) => [[s.breaks || []], [[{ id: '2026-10-07:r:d:1', k: 'skip', on: '2026-10-07', r: 'r', day: 'd', t: 1791000000000 }, { k: 'rest', from: '2026-10-07', to: '2026-10-07' }, { k: 'deload', from: '2026-10-07', to: '2026-10-09' }, { k: 'deload', from: '2026-10-01', to: '2026-10-02' }]], [[{ id: '2026-10-07:r:e:1', k: 'skip', on: '2026-10-07', r: 'r', day: 'e', t: 1791000000000 }, { id: '2026-10-07:r:d:1', k: 'skip', on: '2026-10-07', r: 'r', day: 'd', t: 1791000000000 }, { id: '2026-10-07:r:d:1', k: 'skip', on: '2026-10-07', r: 'r', day: 'd', t: 1791000000001 }]]],
  // A skip as a record: a day's first workout and its second, and an id the routine's id and day make safe.
  skipOf: (s) => { const t = window.__ironlog.today(); return [[t, 'r1', 'd0', undefined, 1791000000000], [t, 'r1', 'd0', 2, 1791000000000], [t, 'R 1', 'd/0', undefined, 1791000000000]]; },
  skipsIn: (s) => { const L = window.__ironlog; const t = L.today(); return [[s.breaks, s.activeRoutineId, L.addDays(t, -14), t], [s.breaks, 'none', '2000-01-01', '2099-12-31'], [undefined, 'r1', t, t]]; },
  ...Object.fromEntries(['breakOn', 'restDay'].map(n => [n, (s) => { const L = window.__ironlog; const t = L.today(); const ds = new Set([-8, -1, 0, 1, 6, 13].map(k => L.addDays(t, k))); for (const x of (s.breaks || [])) if (x.k !== 'skip') { ds.add(x.from); ds.add(x.to); ds.add(L.addDays(x.to, 1)); } return [...ds].sort().map(d => [d]); }])),
  // 3.0: the changes a workout made to its day, given their ids; the day with them made (a lift swapped for a hold, which takes its kinds of sets, its
  // load jump and its variation with it; a lift added; one added that is there already; a pairing brought side by side; a swap and a pairing of a lift
  // that isn't there), and the same on its second workout; and each word a workout's tag can be.
  keyed: () => [[{ rid: 'r', dayId: 'd', dayName: 'Push', add: [{ exId: 'dbCurl', plan: { sets: 3 }, said: 'a' }, { exId: 'dip', plan: { sets: 2 }, said: 'b' }], swap: [], ss: [{ ids: ['ohp', 'dbCurl'], said: 'c' }] }]],
  changedDay: () => { const it = (uid, exId, o) => ({ uid, exId, sets: 3, repMin: 8, repMax: 10, rir: 2, rest: 120, ss: null, ...o });
    const day = { id: 'd', name: 'Push', rest: false, items: [it('a', 'bench', { sp: { weeks: [{ lines: [{ n: 3, lo: 8, hi: 10 }] }] }, out: true, jump: 5, vr: 'c_v' }), it('b', 'bbRow'), it('c', 'ohp'), it('p', 'bench', { pm: true })] };
    return [[day, { add: [{ exId: 'dbCurl', plan: { sets: 4, repMin: 10, repMax: 15, rir: 1, rest: 60 }, uid: 'n1', vr: 'c_w' }, { exId: 'bbRow', plan: { sets: 5 }, uid: 'n2' }], swap: [{ from: 'bench', to: 'plank', plan: { repMin: 30, repMax: 60 } }, { from: 'gone', to: 'dip', plan: {} }], ss: [{ ids: ['ohp', 'dbCurl'], uid: 's1' }, { ids: ['bbRow', 'gone'], uid: 's2' }] }, ['plank']],
      [day, { part: 2, add: [{ exId: 'ohp', plan: { sets: 2 }, uid: 'n3' }], swap: [{ from: 'bench', to: 'incBench', vr: 'c_x', plan: { repMin: 6, repMax: 8, jump: 2.5 } }], ss: [] }, ['plank']]]; },
  // The load still to add for a goal, by the best estimate: one some way off, one of a single, and one passed.
  goalGap: () => [[{ g: { w: 100, r: 5 }, cur: 110 }], [{ g: { w: 100, r: 1 }, cur: 90 }], [{ g: { w: 60, r: 8 }, cur: 90 }]],
  sessionTag: () => ['fewer sets', 'lowered weight', 'below usual', 'lighter', 'deload', ''].map(w => [w]),
  // A planned lift left out of its day again and again, for each lift of each day.
  skipped: (s) => s.routines.flatMap(r => r.days.flatMap(d => d.items.map(it => [r, d, it]))),
  // A lift's records on each of its machines and on one it was never on; the machine it is on, now and as of the log's
  // middle session; and the lift as each machine keeps it, with none and with one it has no settings for.
  bestsOn: (s, ids) => { const by = window.__ironlog.IDX().byEx; return ids.flatMap(id => [...new Set((Array.isArray(by[id]) ? by[id] : []).map(x => x.mk)), 'none'].map(mk => [id, mk])); },
  machineKey: (s, ids) => ids.flatMap(id => [[id], [id, s.sessions.length ? s.sessions[Math.floor(s.sessions.length / 2)].date : '']]),
  exOn: (s, ids) => ids.flatMap(id => [null, '0', 'mk1', 'mkd'].map(k => [id, k])),
  goalState: (s, ids) => ids.map(id => [id]),
  // Where a cycle's days fall from today, a week, eight days and a month of them; this week's plan, its workouts and
  // those let go; the workout Today offers; and, for the routine in use, what is planned up to a date and what each day was, is or will be, a
  // workout put first among them.
  cycleProjection: (s) => s.routines.flatMap(r => [[r], [r, 8], [r, 31]]),
  ...Object.fromEntries(['weekPlan', 'weekSlots', 'weekSkipped', 'offeredDay', 'planBegun'].map(n => [n, (s) => s.routines.map(r => [r])])),
  planAhead: () => { const L = window.__ironlog, t = L.today(); return [-1, 0, 1, 12, 35].map(k => [L.addDays(t, k)]); },
  dayStates: () => { const L = window.__ironlog, t = L.today(); return [[L.addDays(t, -16), L.addDays(t, 16)], [t, t], [t, L.addDays(t, 6), { di: 0, part: 1 }], [t, L.addDays(t, 6), { di: 2, part: 2 }]]; },
  dueThen: (s) => { const L = window.__ironlog, t = L.today(); return s.routines.flatMap(r => [0, -1, -2, -5, -30].map(k => [r, L.addDays(t, k)])); },
  // What Today's card is about: with none picked, each day of the routine picked, a second workout and a day it hasn't got, and for one who
  // follows no plan; and the next workout with a lift in it.
  todayCard: () => { const R = window.__ironlog.activeRoutine(); return [[null, false], [null, true], ...R.days.map((_, di) => [{ di }, false]), [{ di: 0, part: 2 }, false], [{ di: 99 }, false]]; },
  nextWith: (s, ids) => ids.map(id => [id]),
  logGap: () => [[]], lapsed: () => [[]],
  // The sets each lift of the log's last workouts followed, and of one not saved yet; the straight full weeks; what the log has
  // earned, and what the workouts that earned it and the last ones crossed.
  setsBefore: (s) => s.sessions.slice(-4).flatMap(x => x.ex.flatMap(b => [[x, b], [{ ...x, id: 'unsaved' }, b]])),
  fullWeeks: () => [[]], rewards: () => [[]],
  crossed: (s) => [...new Set([...window.__ironlog.rewards().all.slice(-8).map(e => e.sid), ...s.sessions.slice(-3).map(x => x.id), 'none'])].map(id => [id]),
  // The coach on each muscle, short of its target or a weak spot, as the muscle's own page says it; the weak spots; whether a lift is in its
  // first weeks and whether the lifter is losing weight; and whether a workout was a lighter week's, never said.
  shortLine: () => { const L = window.__ironlog, a = L.actualAvg4(); return a ? Object.keys(L.BANDS).map(m => [a, m]) : []; },
  weakLineOf: () => Object.keys(window.__ironlog.BANDS).map(m => [m]), weakSpots: () => [[]], losing: () => [[]],
  newLift: (s, ids) => ids.map(id => [id]), lighterDone: (s) => [...s.sessions.slice(-8).map(x => x.id), 'none'].map(id => [id]),
  // A lift's load jump, typed on it or said by its plans' days; what it is asked, short, and each line of it in full.
  jumpOfDays: (s, ids) => ids.map(id => [id]), liftJump: (s, ids) => ids.map(id => [window.__ironlog.EX(id)]),
  brief: (s, ids) => { const L = window.__ironlog; return ids.filter(id => !(id in {})).map(id => [L.EX(id), L.askLines(id, L.planFor(id)).lines]); },
  askSaid: (s, ids) => { const L = window.__ironlog; return ids.filter(id => !(id in {})).flatMap(id => L.askLines(id, L.planFor(id)).lines.map(x => [L.EX(id), x])); },
  // 2.97: the goal a workout's target comes to (judge.ts): the workout in progress, and one of each kind by hand.
  goalOf: (s) => { const set = (w, r, o = {}) => ({ w, r, rir: null, done: true, ...o }), plan = { sets: 3, repMin: 8, repMax: 12 }, three = [set(20, 5, { warm: true }), set(80, 11), set(80, 10), set(80, 9), set(60, 9, { drop: true })];
    return [...(s.draft ? s.draft.ex.map(b => [b]) : []), [{ plan, sets: three }], [{ plan, sets: three, tgt: { kind: 'reps', w: 80, total: 30, n: 3 } }], [{ plan, sets: three, tgt: { kind: 'reps', w: 80, total: 30 } }],
      [{ plan, sets: three, tgt: { kind: 'load', w: 82.5, repMin: 8, n: 2 } }], [{ plan: { ...plan, sets: 0 }, sets: three.slice(1, 3), tgt: { kind: 'load', w: 82.5, repMin: 8 } }], [{ plan, sets: [], tgt: { kind: 'reps', w: 80, total: 0 } }], [{ plan, sets: three, tgt: { kind: 'load' } }]]; },
  // Where plans begin in the log; and a lift's warm-ups as they come back, up to its middle session and up to today.
  plansBegun: () => [[]],
  lastWarms: (s, ids) => { const L = window.__ironlog; return ids.filter(id => !(id in {})).flatMap(id => [s.sessions.length ? s.sessions[Math.floor(s.sessions.length / 2)].date : '', '9999-12-31'].map(t => [id, L.planFor(id), t])); },
  // Whether each day of the week was due when it came; and the PR near on a lift at each line its plan asks now, at the plan's top and with none, and at a weight never lifted.
  wasDue: (s) => s.routines.flatMap(r => [0, 1, 2, 3, 4, 5, 6].map(di => [r, di])),
  prNear: (s, ids) => { const L = window.__ironlog; return ids.filter(id => !(id in {})).flatMap(id => { const p = L.planFor(id); return L.askLines(id, p, { before: L.today() }).lines.flatMap(x => [[id, x.sg, +x.plan.repMax], [id, x.sg, Infinity], [id, { ...x.sg, w: (x.sg.w || 0) + 5 }, Infinity]]); }); },
  easesBack: (s, ids) => { const t = window.__ironlog.today(); return ids.flatMap(id => [[id], [id, { before: t }], [id, { before: t, deload: true }]]); },
  // (byEx is a plain object: an id such as "constructor" would find Object's, as wide.js says.)
  askLines: (s, ids) => { const L = window.__ironlog; const t = L.today(); return ids.filter(id => !(id in {})).flatMap(id => [[id, L.planFor(id)], [id, L.planFor(id), { before: t }], [id, L.planFor(id), { before: t, deload: true }], [id, L.planFor(id), { before: t, backOff: true }], [id, { ...L.planFor(id), sets: 5, repMin: 5, repMax: 5 }]]); },
  // 2.98: a lift of several kinds of sets, weeks or percentages: its lines and week, now and on an easy day; what each asks,
  // before the workout, after the heaviest set came short, made or much too heavy, and in an edit; the same from the cards of the
  // workout in progress; the plan max, the one it fills in, and with one tried; and each week's words for Plan.
  linesNow: (s, ids) => { const L = window.__ironlog, t = L.today(); return ids.filter(id => !(id in {})).flatMap(id => [[id, L.planFor(id), t, false], [id, L.planFor(id), t, true]]); },
  askThem: (s, ids) => { const L = window.__ironlog, t = L.today(); return ids.filter(id => !(id in {})).slice(0, 4).flatMap(id => { const p = L.planFor(id), now = L.linesNow(id, p, t, false), a = L.askLines(id, p, { before: t }).lines, on = r => a.map((x, i) => (i < a.length - 1 && x.sg.w != null ? [{ w: x.sg.w, r }] : [])); return [[], on(1), on(+a[0].plan.repMin), on(+a[0].plan.repMin - 1), [[{ w: 60, r: 5 }]], [[{ w: 60, r: 0 }]]].flatMap(did => [[id, p, now, { before: t }, did], [id, p, now, { before: t }, did, true]]); }); },
  leadAsk: (s, ids) => { const L = window.__ironlog; return ids.filter(id => !(id in {})).flatMap(id => [[id, L.planFor(id)], [id, L.planFor(id), { before: L.today(), light: true }]]); },
  linesAsk: (s, ids) => { const L = window.__ironlog; return ids.filter(id => !(id in {})).map(id => [L.EX(id), L.askLines(id, L.planFor(id)).lines]); },
  maxFill: (s, ids) => { const L = window.__ironlog; return ids.filter(id => !(id in {})).map(id => [id, L.planFor(id), L.today()]); },
  weekAsks: (s, ids) => { const L = window.__ironlog, t = L.today(); return ids.filter(id => !(id in {})).slice(0, 3).flatMap(id => [[id, L.planFor(id), { before: t }], [id, L.planFor(id), { before: t }, 90]]); },
  weekSaid: (s, ids) => { const L = window.__ironlog, t = L.today(); return ids.filter(id => !(id in {})).slice(0, 3).flatMap(id => { const p = L.planFor(id), a = L.weekAsks(id, p, { before: t }).weeks; return (p.sp ? p.sp.weeks : []).flatMap((w, k) => [[L.EX(id), w.lines, w.lines.map((_, i) => a[k][i].sg.w)], [L.EX(id), w.lines, w.lines.map(() => null)]]); }); },
  sameWeeksSaid: (s, ids) => { const L = window.__ironlog; return ids.filter(id => !(id in {})).slice(0, 3).flatMap(id => { const p = L.planFor(id); if (!p.sp) return []; const of = w => p.sp.weeks.map(x => ({ lead: x.lines[x.lines.length - 1], off: x.off || 0, w })); return [[L.EX(id), of(60), 2.5], [L.EX(id), of(null), 2.5]]; }); },
  lighterItem: (s) => s.routines.slice(0, 2).flatMap(r => r.days.flatMap(d => d.items.map(i => [i]))),
  // The three styles filled in from a five, 8-10, 3 x 2 and 12-15; lines done on another lift; and a plan's sets in words.
  fillStyle: () => ['heavy', 'pyramid', '531'].flatMap(k => [[5, 5], [8, 10], [2, 2], [12, 15]].map(([lo, hi]) => [k, { n: 3, lo, hi }])),
  linesElsewhere: (s, ids) => { const L = window.__ironlog; return ids.filter(id => !(id in {})).flatMap(id => { const p = L.planFor(id); return p.sp ? p.sp.weeks.map(w => [w.lines, w.off]) : []; }); },
  linesSaid: (s, ids) => { const L = window.__ironlog; return ids.filter(id => !(id in {})).flatMap(id => { const p = L.planFor(id), a = L.askLines(id, p).lines; return [[L.EX(id), a, '531', true], [L.EX(id), a, undefined, false]]; }); },
  planSaid: (s, ids) => { const L = window.__ironlog, t = L.today(); return ids.filter(id => !(id in {})).flatMap(id => { const p = L.planFor(id), w = p.sp ? p.sp.weeks.map(x => x.lines) : [[{ n: 3, lo: 8, hi: 10 }]], n = L.linesNow(id, p, t, false); return [[L.EX(id), p, w, null], [L.EX(id), { sp: { weeks: [], by: '531' } }, w, { week: 2, of: 3, begins: false, max: n.max }]]; }); },
  outsSaid: (s, ids) => { const L = window.__ironlog; return ids.filter(id => !(id in {})).map(id => { const p = L.planFor(id); return [p.sp ? p.sp.weeks.map(x => x.lines) : []]; }); },
  ...Object.fromEntries(['askCard', 'cardMax'].map(n => [n, n === 'askCard'
    ? s => { const L = window.__ironlog, d = s.draft; if (!d) return []; const at = []; for (const b of d.ex) { if (b.plan && at.length && at[at.length - 1][0].exId === b.exId && b.ln && b.ln.i) at[at.length - 1].push(b); else if (b.plan) at.push([b]); } return at.flatMap(c => [[c, { before: d.date }, false], [c, { before: d.date }, true]]); }
    : s => { const d = s.draft; if (!d) return []; const at = []; for (const b of d.ex) { if (b.plan && at.length && at[at.length - 1][0].exId === b.exId && b.ln && b.ln.i) at[at.length - 1].push(b); else if (b.plan) at.push([b]); } return at.map(c => [c, d.date]); }])),
  easing: (s, ids) => { const L = window.__ironlog; const t = L.today(); return ids.map(id => L.EX(id)).filter(e => e && e.id).flatMap(e => [[e, t], [e, L.addDays(t, -30)], [e, L.addDays(t, 30)]]); },
  // 2.37 (ST-6): This block vs last, by the log's own block length.
  blocks: () => [[]],
  heavierLoad: (s, ids) => ids.map(id => s.exercises.find(e => e.id === id)).filter(Boolean).flatMap(e => [[e, null, 20, 21], [e, null, 20, 40], [e, null, 5.443, 9], [e, { inc: 2.5 }, 50, 60]]),
  // A set about to be logged, its load far off or not (r55): 300 after two 50s, 30 after 300, a first set at ten times the lift's best,
  // one at its best, a blank load, no load, a row under a ticked set with its load grey, and a warm-up; on every lift, with the log's newest date.
  oddLoad: (s, ids) => ids.flatMap(id => { const d = s.sessions.length ? s.sessions[s.sessions.length - 1].date : ''; const S = (w, r, done, o) => ({ w, r, done, warm: false, drop: false, ...(o || {}) }); const b = sets => ({ exId: id, sw: 40, sets }); return [[b([S(50, 6, true), S(50, 6, true), S(300, 1, false)]), 2, d], [b([S(300, 5, true), S(30, 5, false)]), 1, d], [b([S(1000, 5, false)]), 0, d], [b([S(60, 8, false)]), 0, d], [b([S(null, null, false)]), 0, d], [b([S(0, 10, false)]), 0, d], [b([S(50, 8, true), S(null, null, false)]), 1, d], [b([S(40, 5, false, { warm: true })]), 0, d]]; }),
  // A set ticked with 0 reps (r55.1, V): at a light load after working sets, at the working load, under the suggested load with
  // nothing done yet, at a load with no working load known, on a warm-up, and a set that is no 0; on every lift, with the log's newest date.
  // r60: the next sets after a set (341 b), for each lift and one never done, from a set clearly light by effort or by reps,
  // heavy, on target, unrated, at 5 or more in reserve, light on a light load, against a load target, with no load, and missed.
  nextSets: (s, ids) => { const fresh = (s.exercises.find(e => !e.bw && !e.timed && !s.sessions.some(x => x.ex.some(b => b.exId === e.id))) || {}).id; const S = (w, r, rir, o) => ({ w, r, rir, done: true, warm: false, drop: false, ...(o || {}) }); const blk = (id, sets, o) => ({ exId: id, plan: { sets: 3, rest: 120, ss: null, repMin: 6, repMax: 10, rir: 1, inc: 2.5 }, sets, ...(o || {}) }); return [...ids.slice(0, 6), ...(fresh ? [fresh] : [])].flatMap(id => [[blk(id, [S(60, 12, 4)]), 0, null], [blk(id, [S(60, 7, 3)]), 0, 8], [blk(id, [S(60, 3, 0)]), 0, 8], [blk(id, [S(57.5, 6, 1), S(60, 3, 0)]), 1, 8], [blk(id, [S(60, 8, 1)]), 0, 8], [blk(id, [S(60, 14, null)]), 0, null], [blk(id, [S(60, 6, 5)]), 0, null], [blk(id, [S(20, 10, 5)]), 0, null], [blk(id, [S(60, 9, 1, { rid: 'r1' })], { tgt: { kind: 'load', w: 60, repMin: 9 } }), 0, null], [blk(id, [S(null, 8, 1)]), 0, null], [blk(id, [S(60, 0, null)]), 0, null], [blk(id, [S(150, 6, 3)]), 0, null]]); },
  // r60: whether a bodyweight lift has had no added load, in the log alone, with a session's load, and with one left blank.
  // A lift that reads bodyweight with none logged, a loaded lift, and none (NEW-72, 2.29).
  noBody: (s, ids) => ids.map(id => s.exercises.find(e => e.id === id)).filter(Boolean).map(e => [e]).concat([[null]]),
  bwNoLoad: (s, ids) => ids.map(id => s.exercises.find(e => e.id === id)).filter(Boolean).flatMap(e => [[e], [e, { exId: e.id, sets: [{ w: 10, r: 5 }] }], [e, { exId: e.id, sets: [{ w: null, r: 5 }] }]]),
  // A row's grey load and what it is or will be, with their units (2.80, NEW-263): under a load typed far off and not ticked
  // (passed over), one not far off, one far off and logged, a missed set, the adjustment's rows, a row with nothing above
  // it, a warm-up, a cleared block with no suggestion, and a row typed itself; on every lift, with the log's newest date.
  ...Object.fromEntries(['greyFrom', 'greyW', 'effW', 'greyU', 'effU'].map(n => [n, (s, ids) => ids.flatMap(id => { const d = s.sessions.length ? s.sessions[s.sessions.length - 1].date : ''; const S = (w, r, done, o) => ({ w, r, done, warm: false, drop: false, ...(o || {}) }); const b = (sets, o) => ({ exId: id, sw: 40, sets, ...(o || {}) }); return [[b([S(50, 6, true), S(300, 6, false), S(null, null, false)]), 2, d], [b([S(50, 6, true), S(60, 6, false, { u: 'kg' }), S(null, null, false)]), 2, d], [b([S(50, 6, true), S(300, 6, true), S(null, null, false)]), 2, d], [b([S(50, 0, true), S(null, null, false)]), 1, d], [b([S(50, 6, true), S(null, null, false), S(null, null, false)], { adj: { at: 0, w: 55, r: 6, up: true } }), 2, d], [b([S(null, null, false), S(null, null, false)]), 1, d], [b([S(40, 5, false, { warm: true }), S(null, null, false)]), 0, d], [b([S(null, null, false)], { sw: null }), 0, d], [b([S(70, 6, false)]), 0, d], [b([S(1000, 6, false), S(null, null, false)]), 1, d], ...[0, 2].map(si => [b([S(null, null, false), S(null, null, false), S(null, null, false)], { same: true, prevL: [[47.5, 'kg'], [45, null]], prevR: [9, 7] }), si, d])]; })])),
  // 2.97: a row's gray reps, last time's for its row, and reps far off, on every lift, with the log's newest load of it: a
  // reps target at last time's load and at one typed lighter, heavier and far off, a load target with nothing above it and
  // with a set done there, a plan of one number (last time past it too), the rows under a set the app moved them from, a day
  // with nothing to beat, a warm-up, a drop set, reps typed that are far off, a lift with no last time, and no block or row.
  ...Object.fromEntries(['greyR', 'lastRFor'].map(n => [n, (s, ids) => ids.flatMap(id => { const S = (w, r, done, o) => ({ w, r, done, warm: false, drop: false, ...(o || {}) }), O = S(null, null, false); const plan = { sets: 3, repMin: 6, repMax: 10, rir: 2, rest: 90 }, reps = { kind: 'reps', w: 40, total: 21, n: 3, rs: [8, 7, 6] }, load = { kind: 'load', w: 42.5, repMin: 6 }; const b = (sets, o) => ({ exId: id, sw: 40, lastW: 40, lastR: [8, 7, 6], plan, tgt: reps, sets, ...(o || {}) }); return [[b([O, O, O]), 1], [b([S(35, null, false), O, O]), 0], [b([S(45, 5, true), O, O]), 1], [b([S(35, 9, true, { rir: 2 }), S(40, null, false), S(30, null, false)]), 2], [b([S(400, null, false), O]), 0], [b([O, O, O], { sw: 42.5, tgt: load }), 0], [b([S(42.5, 7, true), O, O], { sw: 42.5, tgt: load }), 1], [b([O, O], { sw: 42.5, tgt: { kind: 'load', w: 42.5 }, plan: { ...plan, repMin: 0 } }), 0], [b([O, O, O], { plan: { ...plan, repMin: 5, repMax: 5 } }), 0], [b([O, O, O], { lastR: [3, 3, 3], plan: { ...plan, repMin: 5, repMax: 5 } }), 1], [b([S(40, 12, true), O, O], { adj: { at: 0, w: 45, r: 8, up: true } }), 2], [b([S(40, 12, true), S(45, 9, true), O], { adj: { at: 0, w: 45, r: 8, up: true } }), 2], [b([O, S(20, null, false)], { tgt: null }), 1], [b([S(20, null, false, { warm: true }), O]), 0], [b([O, S(null, null, false, { drop: true })]), 1], [b([S(40, 8, true), S(null, null, false, { drop: true })]), 1], [b([S(null, null, false, { drop: true })]), 0], [b([S(40, 105, false), O]), 1], [b([O, O], { sw: null, lastW: undefined, lastR: [], tgt: null }), 0], [b([S(40, 8, true), S(35, null, false)], { sw: null, lastW: undefined, lastR: [], tgt: null }), 1], [b([O, O], { lastW: undefined }), 0], [b([O]), 4], [null, 0], ...[0, 2].map(si => [b([O, O, O], { same: true, prevL: [[47.5, 'kg'], [45, null]], prevR: [9, 7] }), si])]; })])),
  oddReps: (s, ids) => ids.flatMap(id => { const S = (r, done) => ({ w: 40, r, done, warm: false, drop: false }); const b = { exId: id, sets: [S(8, true), S(105, true)], plan: { sets: 3, repMin: 6, repMax: 10, rir: 2, rest: 90 } }; return [[b, S(8, false)], [b, S(null, false)], [b, S(105, false)], [b, S(106, false)], [{ ...b, plan: { ...b.plan, repMax: 60 } }, S(110, false)]]; }),
  // 2.97: what the app asks of a row, its load and the reps at that load: the suggestion's, the one it moved the sets under one
  // to, the one a set done was asked, past a warm-up, under a load typed over it, and none; on every lift.
  asked: (s, ids) => ids.flatMap(id => { const S = o => ({ w: null, r: null, done: false, warm: false, drop: false, ...(o || {}) }); const b = (sets, o) => ({ exId: id, sw: 40, lastW: 40, lastR: [8, 7, 6], plan: { sets: 3, repMin: 6, repMax: 10, rir: 2, rest: 90 }, tgt: { kind: 'reps', w: 40, total: 21, n: 3, rs: [8, 7, 6] }, sets, ...(o || {}) }); return [[b([S(), S()]), 0], [b([S(), S()]), 1], [b([S({ w: 40, r: 12, done: true, sg: [40, 8] }), S(), S()], { adj: { at: 0, w: 45, r: 8, up: true } }), 2], [b([S({ w: 45, r: 8, done: true, sg: [42.5, 8] }), S()]), 1], [b([S({ w: 20, warm: true }), S()]), 1], [b([S(), S({ w: 45 })]), 1], [b([S()], { sw: null, lastW: undefined, lastR: [], tgt: null }), 0]]; }),
  // 2.97: a load's words on every way it can be entered, its note in running text, and whether an estimate is said as a load.
  ...Object.fromEntries(['loadWords', 'loadNote', 'estInLoad'].map(n => [n, s => [...s.exercises.slice(0, 40), ...['barbell', 'dumbbell', 'machine', 'cable', 'smith', 'landmine', 'kettlebell', 'other', 'bodyweight'].flatMap(equip => [undefined, 'each', 'total', 'side', 'stack'].map(load => ({ id: 'x', name: 'Lift', primary: 'chest', secondary: [], equip, load }))), { id: 'x', name: 'Lift', primary: 'lats', secondary: [], equip: 'machine', assist: true, bw: true }, { id: 'x', name: 'Lift', primary: 'lats', secondary: [], equip: 'bodyweight', bw: true }].map(e => [e])])),
  lightZero: (s, ids) => ids.flatMap(id => { const d = s.sessions.length ? s.sessions[s.sessions.length - 1].date : ''; const S = (w, r, done, o) => ({ w, r, done, warm: false, drop: false, ...(o || {}) }); const b = (sets, sw) => ({ exId: id, sw, sets }); return [[b([S(100, 8, true), S(60, 0, false)], 100), 1, d], [b([S(100, 8, true), S(100, 0, false)], 100), 1, d], [b([S(40, 0, false)], 100), 0, d], [b([S(40, 0, false)], null), 0, d], [b([S(40, 0, false, { warm: true })], 100), 0, d], [b([S(40, 8, false)], 100), 0, d], [b([S(100, 8, true), S(60, 0, true), S(60, 0, false)], 100), 2, d], [b([S(100, 8, true), S(100, 0, true), S(60, 0, false)], 100), 2, d]]; }),
  // Each muscle's strength as the page reads it, and each word it can be.
  musTrend: (s, ids) => [...window.__ironlog.IDX().scores.map(x => [x]), ...['up', 'down', 'flat', 'mixed', 'early'].map(word => [{ m: 'chest', word, weeks: 9, up: ids.slice(0, 1), down: ids.slice(1, 3) }])],
  // r62 (pick.ts; the sessions built once a history, on its first training day only, and kept on the test page as __pd): the cycle and a day's sets, each muscle's week and recovery, the days ranked and why, a session's sets
  // and the exercises ranked to add (on the routine's first training day, done in part, on the day and a past one, full
  // and deload, and with none), why each is picked, the swaps, a day under three sets of equipment, and the
  // lifts logged last. Short on time below.
  cycleState: (s) => s.routines.flatMap(r => [[r], [r, s.sessions.length ? s.sessions[Math.floor(s.sessions.length / 2)].date : null]]),
  sessionMuscleSets: (s) => s.routines.flatMap(r => r.days.map(d => [d])),
  rolling7: (s) => Object.keys(s.settings.bands).flatMap(m => [[m], [m, { [m]: 3 }, s.sessions.length ? s.sessions[0].date : undefined]]),
  recovery: (s) => Object.keys(s.settings.bands).flatMap(m => [[m], [m, s.sessions.length ? s.sessions[Math.floor(s.sessions.length / 2)].date : undefined]]),
  rankDays: () => [[]],
  dayWhy: () => window.__ironlog.rankDays().rows.map(row => [row]),
  sessionMuscles: (s) => (s0 => { if (window.__pd && window.__pd.s === s0) return window.__pd.d; const R = s0.routines.find(r => r.id === s0.activeRoutineId) || s0.routines[0]; const mid = s0.sessions.length ? s0.sessions[Math.floor(s0.sessions.length / 2)].date : window.__ironlog.today(); const out = []; (R ? R.days : []).forEach((d, i) => { if (d.rest || !d.items.length || out.length >= 2) return; const ex = d.items.map((it, bi) => ({ exId: it.exId, plan: { sets: +it.sets || 1, rest: +it.rest || 0, ss: it.ss || null, repMin: it.repMin, repMax: it.repMax, rir: it.rir, inc: it.inc }, sets: Array.from({ length: +it.sets || 1 }, (_, k) => { const on = k < bi % 3; return { w: on ? 50 + bi : null, r: on ? 8 - k : null, rir: on ? k % 3 : null, done: on, warm: false, drop: false }; }) })); out.push({ id: 'd' + i, date: window.__ironlog.today(), dayIdx: i, dayId: d.id, routineId: R.id, ex }, { id: 'p' + i, date: mid, dayIdx: i, dayId: d.id, routineId: R.id, ex, deload: i % 2 === 0, light: i % 2 === 1 }); }); out.push({ id: 'f', date: window.__ironlog.today(), dayIdx: -1, dayId: null, routineId: R ? R.id : '', ex: [] }); window.__pd = { s: s0, d: out }; return out; })(s).map(d => [d]),
  rankExercises: (s) => (s0 => { if (window.__pd && window.__pd.s === s0) return window.__pd.d; const R = s0.routines.find(r => r.id === s0.activeRoutineId) || s0.routines[0]; const mid = s0.sessions.length ? s0.sessions[Math.floor(s0.sessions.length / 2)].date : window.__ironlog.today(); const out = []; (R ? R.days : []).forEach((d, i) => { if (d.rest || !d.items.length || out.length >= 2) return; const ex = d.items.map((it, bi) => ({ exId: it.exId, plan: { sets: +it.sets || 1, rest: +it.rest || 0, ss: it.ss || null, repMin: it.repMin, repMax: it.repMax, rir: it.rir, inc: it.inc }, sets: Array.from({ length: +it.sets || 1 }, (_, k) => { const on = k < bi % 3; return { w: on ? 50 + bi : null, r: on ? 8 - k : null, rir: on ? k % 3 : null, done: on, warm: false, drop: false }; }) })); out.push({ id: 'd' + i, date: window.__ironlog.today(), dayIdx: i, dayId: d.id, routineId: R.id, ex }, { id: 'p' + i, date: mid, dayIdx: i, dayId: d.id, routineId: R.id, ex, deload: i % 2 === 0, light: i % 2 === 1 }); }); out.push({ id: 'f', date: window.__ironlog.today(), dayIdx: -1, dayId: null, routineId: R ? R.id : '', ex: [] }); window.__pd = { s: s0, d: out }; return out; })(s).map(d => [d]),
  exReasons: (s) => (s0 => { if (window.__pd && window.__pd.s === s0) return window.__pd.d; const R = s0.routines.find(r => r.id === s0.activeRoutineId) || s0.routines[0]; const mid = s0.sessions.length ? s0.sessions[Math.floor(s0.sessions.length / 2)].date : window.__ironlog.today(); const out = []; (R ? R.days : []).forEach((d, i) => { if (d.rest || !d.items.length || out.length >= 2) return; const ex = d.items.map((it, bi) => ({ exId: it.exId, plan: { sets: +it.sets || 1, rest: +it.rest || 0, ss: it.ss || null, repMin: it.repMin, repMax: it.repMax, rir: it.rir, inc: it.inc }, sets: Array.from({ length: +it.sets || 1 }, (_, k) => { const on = k < bi % 3; return { w: on ? 50 + bi : null, r: on ? 8 - k : null, rir: on ? k % 3 : null, done: on, warm: false, drop: false }; }) })); out.push({ id: 'd' + i, date: window.__ironlog.today(), dayIdx: i, dayId: d.id, routineId: R.id, ex }, { id: 'p' + i, date: mid, dayIdx: i, dayId: d.id, routineId: R.id, ex, deload: i % 2 === 0, light: i % 2 === 1 }); }); out.push({ id: 'f', date: window.__ironlog.today(), dayIdx: -1, dayId: null, routineId: R ? R.id : '', ex: [] }); window.__pd = { s: s0, d: out }; return out; })(s).flatMap(d => window.__ironlog.rankExercises(d).map(x => [x])),
  swapCands: (s, ids) => ids.flatMap(id => [[id], [id, new Set(['barbell', 'dumbbell', 'bodyweight']), new Set(ids.slice(0, 2)), 8]]),
  eqPlan: (s) => { const R = s.routines.find(r => r.id === s.activeRoutineId) || s.routines[0]; return R ? R.days.flatMap(d => [[d, new Set(['barbell', 'dumbbell', 'bodyweight'])], [d, new Set(['bodyweight'])], [d, new Set(['machine', 'cable', 'smith'])]]) : []; },
  recentExIds: () => [[8], [3], [0]],
  // Short on time on those sessions, each row's blank as the session screen reads it handed in, to five budgets (5
  // minutes since 2.32, which fills back what fits: only so short a budget still cuts an exercise under way).
  trimPlan: (s) => (s0 => { if (window.__pd && window.__pd.s === s0) return window.__pd.d; const R = s0.routines.find(r => r.id === s0.activeRoutineId) || s0.routines[0]; const mid = s0.sessions.length ? s0.sessions[Math.floor(s0.sessions.length / 2)].date : window.__ironlog.today(); const out = []; (R ? R.days : []).forEach((d, i) => { if (d.rest || !d.items.length || out.length >= 2) return; const ex = d.items.map((it, bi) => ({ exId: it.exId, plan: { sets: +it.sets || 1, rest: +it.rest || 0, ss: it.ss || null, repMin: it.repMin, repMax: it.repMax, rir: it.rir, inc: it.inc }, sets: Array.from({ length: +it.sets || 1 }, (_, k) => { const on = k < bi % 3; return { w: on ? 50 + bi : null, r: on ? 8 - k : null, rir: on ? k % 3 : null, done: on, warm: false, drop: false }; }) })); out.push({ id: 'd' + i, date: window.__ironlog.today(), dayIdx: i, dayId: d.id, routineId: R.id, ex }, { id: 'p' + i, date: mid, dayIdx: i, dayId: d.id, routineId: R.id, ex, deload: i % 2 === 0, light: i % 2 === 1 }); }); out.push({ id: 'f', date: window.__ironlog.today(), dayIdx: -1, dayId: null, routineId: R ? R.id : '', ex: [] }); window.__pd = { s: s0, d: out }; return out; })(s).flatMap(d => [5, 15, 30, 45, 75].map(m => [d, m, d.ex.map(b => b.sets.map(x => window.__ironlog.rowBlank(b, x)))])),
  // The minutes left in those same sessions (2.32, NEW-77: the one count Short on time and the session's header read).
  sessLeftMin: (s) => (window.__pd && window.__pd.s === s ? window.__pd.d : []).map(d => [d]),
  // The strength focus on each lift: its stats and its main muscle's recovery, today and on the log's first day.
  // 2.65 (390's Release A): a heaviest load, a bar and any load set in either unit, read on the unit's equipment, and a
  // number typed within a bound.
  // 2.73: each set with the unit it was entered in (none, kg, lb), on a lift with no unit of its own, one in kg and one in lb.
  liftMax: (s, ids) => ids.slice(0, 3).map(id => s.exercises.find(e => e.id === id)).filter(Boolean).flatMap(e => [[e], [{ ...e, maxLoad: 100 }], [{ ...e, maxLoad: 220 * 0.45359237 }], ...['kg', 'lb'].flatMap(u => [[{ ...e, maxLoad: 100, maxLoadU: 'kg', unit: u }], [{ ...e, maxLoad: 220 * 0.45359237, maxLoadU: 'lb', unit: u }]])]),
  barReadOf: (s, ids) => ids.slice(0, 2).map(id => s.exercises.find(e => e.id === id)).filter(Boolean).flatMap(e => [20, 45 * 0.45359237, 10, 60].flatMap(kg => [null, 'kg', 'lb'].flatMap(t => [[e, kg, t], [{ ...e, unit: 'kg' }, kg, t], [{ ...e, unit: 'lb' }, kg, t]]))),
  loadReadOf: (s, ids) => ids.slice(0, 2).map(id => s.exercises.find(e => e.id === id)).filter(Boolean).flatMap(e => [100, 220 * 0.45359237, 0.4, 102.06].flatMap(kg => [null, 'kg', 'lb'].flatMap(t => [[e, kg, t], [{ ...e, unit: 'kg' }, kg, t], [{ ...e, unit: 'lb' }, kg, t]]))),
  typedBoundOf: (s, ids) => ids.slice(0, 2).map(id => s.exercises.find(e => e.id === id)).filter(Boolean).flatMap(e => [[1200, 500], [600, 500], [200, 50], [30, 50]].flatMap(a => [[e, ...a], [{ ...e, unit: 'kg' }, ...a], [{ ...e, unit: 'lb' }, ...a]])),
  typedBoundApp: () => [[1200, 500], [600, 500], [200, 50], [30, 50]],
  strengthPick: (s, ids) => ids.map(id => s.exercises.find(e => e.id === id)).filter(Boolean).flatMap(e => [[e, window.__ironlog.IDX().exStats[e.id], window.__ironlog.recovery(e.primary)], [e, window.__ironlog.IDX().exStats[e.id], { r: 1, days: null, sets: 0, need: 0 }, s.sessions.length ? s.sessions[0].date : undefined]]),
  // 2.66 (390's Release B): a lift's own unit, and its loads, steps and past loads in it, for a lift marked in kg, one in lb
  // and one with no unit of its own (the app's), loads typed in each unit and one the app worked out.
  liftU: (s, ids) => ids.slice(0, 2).flatMap(id => [[{ id, unit: 'kg' }], [{ id, unit: 'lb' }], [{ id }], [null]]),
  fmtWOf: () => [[{ unit: 'kg' }, 102.05828325], [{ unit: 'lb' }, 100], [{}, 45.359237], [null, null]],
  toDOf: () => [[{ unit: 'kg' }, 102.05828325], [{ unit: 'lb' }, 100], [{}, 20], [{ unit: 'lb' }, null]],
  fromDOf: () => [[{ unit: 'kg' }, 100], [{ unit: 'lb' }, 225], [{}, 50], [null, null]],
  stepReadOf: () => [[{ unit: 'kg' }, 4.5359237], [{ unit: 'lb' }, 5], [{ unit: 'lb' }, 2.5], [{ unit: 'kg' }, 0.5669904625], [{}, 2.26796185]].flatMap(a => [null, 'kg', 'lb'].map(t => [...a, t])),
  // 2.66: the scale's unit, a weigh-in shown, read and typed in it.
  bodyU: () => [[]],
  fmtBody: () => [[81.6466266], [90.7], [null]],
  toDBody: () => [[81.6466266], [90.7], [null]],
  fromDBody: () => [[180], [90.7], [null]],
  listLabel: () => [[{ bw: false, unit: 'kg' }, 22.5, 'kg'], [{ bw: false, unit: 'kg' }, 22.6796185, 'lb'], [{ bw: false }, 100, null], [{ bw: false }, 61.25, 'kg'], [{ bw: true, unit: 'kg' }, 10, 'kg', true], [{ bw: true }, 4.5359237, 'lb'], [{ bw: false, unit: 'lb' }, 0, null, true]],
  typedLabel: () => [[{ bw: false, unit: 'kg' }, 102.05828325, 'lb'], [{ bw: false, unit: 'lb' }, 100, 'kg'], [{ bw: true, unit: 'kg' }, 11.33980925, 'lb'], [{ bw: true, unit: 'lb' }, -4.5359237, 'lb'], [{ bw: false }, 101.7234, null], [{ bw: false, unit: 'lb' }, 61.25, 'kg']],
  // 2.73: a load already lifted in a sentence, in its own unit or the lift's; and the targets typed before r58 to record.
  saidLoad: () => [[{ bw: false, unit: 'kg' }, 102.05828325, 'lb'], [{ bw: false, unit: 'kg' }, 61.25, 'kg'], [{ bw: false }, 100, null], [{ bw: true, unit: 'lb' }, 11.33980925, 'kg'], [{ bw: true }, 0, 'lb']],
  // A load in kilograms put on a unit's 0.05 steps, as minus and plus store a dumbbell of the other unit (2.73).
  onUnitSteps: () => [[11.33980925, 'lb'], [11.34, 'lb'], [10.0017117585, 'kg'], [0.022679618500000002, 'lb'], [453.59237, 'lb'], [61.25, 'kg'], [0, 'kg']],
};
// Hand-made histories beside the wide ones, for paths those never reach, each built on a wide history's settings,
// exercises and routines (since r54): a lifter back this week after ten weeks away, whose weeks count from the
// break since r55 (logStartIn), so the first week back waits as a first week does (the coach's "after your second
// week back", BACK_WEEK_WHY; until r55 "after a full week of training"); and Strength
// 5 x 5 done on Monday, Wednesday and Friday, every set as planned; a bench press changed from kilograms to pounds at
// the same weight (prSameLoad, r54); and one for each line of the coach's the wide histories may not reach (`says`).
const day = (d, n) => new Date(Date.parse(d + 'T12:00:00Z') + n * 864e5).toISOString().slice(0, 10);
const monday = d => day(d, -((new Date(d + 'T12:00:00Z').getUTCDay() + 6) % 7));
// Strength 5 x 5 as the template makes it, and its planned hard sets a week by r54's reading (three sessions a week), as a first-run pick fits the targets to.
const STR5_PLANNED = { quads: 15.75, glutes: 9, adductors: 7.5, lowerBack: 12, chest: 7.5, frontDelts: 11.25, triceps: 7.5, upperBack: 7.5, lats: 3.75, biceps: 3.75, rearDelts: 3.75, sideDelts: 3.75, hamstrings: 0.75, traps: 0.75, forearms: 0.75 };
const TRACKED = ['serratus', 'rotatorCuff', 'neck', 'tibialis'];
const str5 = () => {
  const it = (uid, exId, sets, rest) => ({ uid, exId, sets, repMin: 5, repMax: 5, rir: 2, rest, inc: 2.5, ss: null });
  return { id: 'str5x', name: 'Strength, 5 x 5', schedule: 'cycle', days: [
    { id: 'sA', name: 'Strength A', rest: false, items: [it('a1', 'backSquat', 5, 180), it('a2', 'bench', 5, 180), it('a3', 'bbRow', 5, 150)] },
    { id: 'sR1', name: 'Rest', rest: true, items: [] },
    { id: 'sB', name: 'Strength B', rest: false, items: [it('b1', 'backSquat', 5, 180), it('b2', 'ohp', 5, 180), it('b3', 'deadlift', 1, 240)] },
    { id: 'sR2', name: 'Rest', rest: true, items: [] }] };
};
// Strength 5 x 5 done on Monday, Wednesday and Friday for four weeks, every set as planned and 2.5 heavier each
// session, on a wide history's exercises and routines, with each target the usual one and its fewest set by low (the usual fewest and the muscle's
// planned sets a week).
const str5Log = (h, { LIB, BANDS }, low) => {
  const R = str5(), w0 = monday(h.today), lifts = ['backSquat', 'bench', 'bbRow', 'ohp', 'deadlift'];
  const sessions = []; let k = 0;
  for (const wk of [-28, -21, -14, -7]) for (const d of [0, 2, 4]) {
    const di = k % 2 ? 2 : 0, dd = R.days[di];
    sessions.push({ id: 'mwf' + k, date: day(w0, wk + d), dayIdx: di, dayId: dd.id, dayName: dd.name, routineId: R.id, notes: '',
      ex: dd.items.map(x => ({ exId: x.exId, rr: [5, 5], sets: Array.from({ length: x.sets }, () => ({ w: 60 + 2.5 * k, r: 5, rir: 2, done: true })) })) });
    k++;
  }
  const bands = Object.fromEntries(Object.entries(BANDS).map(([m, b]) => [m, TRACKED.includes(m) ? b : [low(b[0], STR5_PLANNED[m] || 0), b[1]]]));
  return { ...h, raw: { ...h.raw, injuries: [], deloadWeek: null, draft: null,
    exercises: h.raw.exercises.map(e => (lifts.includes(e.id) ? LIB.find(x => x.id === e.id) : e)),
    routines: [...h.raw.routines.filter(r => r.id !== R.id), R], activeRoutineId: R.id,
    breaks: [], ease: [], weekPlans: [], settings: { ...h.raw.settings, restWeeks: [], weekFrom: undefined, todayStart: undefined, rirMode: 'on', rirHalf: undefined, profile: undefined, bandsFit: undefined, bands, priorities: [] },
    sessions } };
};
// Lifts done once a week for `weeks` weeks to last week, on a fixed week of Monday and Thursday: each lift's day (0 or 3; on any other it is planned and
// never done), sets, the sets done (`did`) and planned that day (`ps`) where they were other, range, and its load, reps and rating by the week (i, from
// 0); the settings given over the history's own, and no muscle asked for sets unless they say so; and anything else of the log given (`raw`).
const weeklyLog = (h, { LIB, BANDS }, lifts, { weeks = 10, settings = {}, raw = {} } = {}) => {
  const w0 = monday(h.today), it = (l, n) => ({ uid: 'w' + n, exId: l.id, sets: l.sets || 3, repMin: l.rr[0], repMax: l.rr[1], rir: 1, rest: 150, inc: 2.5, ss: null });
  const R = { id: 'wlR', name: 'Weekly', schedule: 'weekly', days: [0, 1, 2, 3, 4, 5, 6].map(d => ({ id: 'wl' + d, name: 'Day ' + d, rest: !lifts.some(l => (l.day || 0) === d), items: lifts.filter(l => (l.day || 0) === d).map((l, n) => it(l, d + '-' + n)) })) };
  const sessions = Array.from({ length: weeks }, (_, i) => [0, 3].flatMap(d => {
    const on = lifts.filter(l => (l.day || 0) === d);
    return on.length ? [{ id: `wl${i}-${d}`, date: day(w0, 7 * (i - weeks) + d), dayIdx: d, dayId: 'wl' + d, dayName: 'Day ' + d, routineId: R.id, notes: '',
      ex: on.map(l => { const [w, r, rir = null] = l.at(i); return { exId: l.id, rr: l.rr, ps: l.ps || l.sets || 3, sets: Array.from({ length: l.did || l.sets || 3 }, () => ({ w, r, rir, done: true })) }; }) }] : [];
  })).flat();
  const lib = [...new Set(lifts.map(l => l.id))].map(id => LIB.find(x => x.id === id));
  return { ...h, ids: [...lib.map(e => e.id), ...h.ids], raw: { ...h.raw, injuries: [], deloadWeek: null, draft: null, breaks: [], ease: [], weekPlans: [], exercises: [...h.raw.exercises.filter(e => !lib.some(x => x.id === e.id)), ...lib],
    routines: [...h.raw.routines.filter(r => r.id !== R.id), R], activeRoutineId: R.id,
    settings: { ...h.raw.settings, restWeeks: [], weekFrom: undefined, todayStart: undefined, rirMode: 'on', rirHalf: undefined, profile: undefined, ownTargets: undefined, bandsFit: undefined, priorities: [], bands: Object.fromEntries(Object.keys(BANDS).map(m => [m, [0, 40]])), ...settings }, sessions, ...raw } };
};
// A history made for a line of the coach's, and the line; and what other adapters answer on it: each its name, its first arguments (or a test of them) and the
// answer, whole, or a pattern of it. A list, or the list the day the history is read on gives.
const says = (re, make, also = []) => Object.assign(make, { says: re, also });
// The coach's whole line, its head and what it says, as the page's one sentence of it.
const line = s => new RegExp(`"text":"${s}"`);
// A lift's weeks for them: up or down a step a week, or level, on a day.
const up = (id, w, day = 3, sets = 3) => ({ id, rr: [6, 10], day, sets, at: i => [w + 1.25 * i, 8] }), down = (id, w, day = 0) => ({ id, rr: [6, 10], day, at: i => [w - 1.25 * i, 8] }), level = (id, w, day = 0, sets = 3) => ({ id, rr: [6, 10], day, sets, at: () => [w, 8] });
// A scale that says nothing, one that holds, weighed every week, and one going down 0.4 kg a week.
const NO_SCALE = { bodyweights: [] }, STEADY = h => ({ bodyweights: Array.from({ length: 13 }, (_, i) => ({ date: day(h.today, 7 * i - 84), kg: 80, t: 1 })) }), LOSING = h => ({ bodyweights: Array.from({ length: 7 }, (_, i) => ({ date: day(h.today, 7 * i - 42), kg: 90 - 0.4 * i, t: 1 })) });
// The weekly targets as the app gives them; and one of the lifter's own for the chest, with nothing asked of the rest.
const APP_BANDS = o => ({ bands: { ...o.BANDS } }), OWN_CHEST = (o, lo, hi) => ({ ownTargets: ['chest'], bands: { ...Object.fromEntries(Object.keys(o.BANDS).map(m => [m, [0, 40]])), chest: [lo, hi] } });
// Workouts of one day of a routine, one a week to last week, each its lifts as [lift, load, reps], done as three sets.
const dayLog = (h, { LIB }, items, did, more = {}) => {
  const R = { id: 'dlR', name: 'One day', schedule: 'weekly', days: [0, 1, 2, 3, 4, 5, 6].map(d => ({ id: 'dl' + d, name: d ? 'Rest' : 'Pull', rest: !!d, items: d ? [] : items.map((exId, n) => ({ uid: 'dl' + n, exId, sets: 3, repMin: 6, repMax: 10, rir: 1, rest: 150, inc: 2.5, ss: null })) })) };
  const ids = [...new Set([...items, ...did.flatMap(x => x.ex.map(b => b[0]))])];
  return { ...h, ids: [...ids, ...h.ids], raw: { ...h.raw, injuries: [], deloadWeek: null, draft: null, breaks: [], ease: [], weekPlans: [], exercises: [...h.raw.exercises.filter(e => !ids.includes(e.id)), ...ids.map(id => LIB.find(e => e.id === id))], routines: [R], activeRoutineId: R.id, settings: { ...h.raw.settings, restWeeks: [], weekFrom: undefined, todayStart: undefined },
    sessions: did.map((x, i) => ({ id: 'dl' + i, date: x.on ?? day(monday(h.today), 7 * (i - did.length)), dayIdx: 0, dayId: 'dl0', dayName: 'Pull', routineId: R.id, notes: x.notes || '', ex: x.ex.map(([exId, w, r]) => ({ exId, rr: [6, 10], ps: 3, sets: [0, 1, 2].map(() => ({ w, r, rir: null, done: true })) })) })), ...more } };
};
// A pulldown planned on the weekdays so many days from today, in a week that starts three days before it, with nothing logged.
const weekday = d => (new Date(d + 'T12:00:00Z').getUTCDay() + 6) % 7;
const onDays = (h, { LIB }, on, more = {}) => {
  const at = on.map(n => weekday(day(h.today, n)));
  const R = { id: 'odR', name: 'By weekday', schedule: 'weekly', days: [0, 1, 2, 3, 4, 5, 6].map(d => ({ id: 'od' + d, name: 'Day ' + at.indexOf(d), rest: !at.includes(d), items: at.includes(d) ? [{ uid: 'od' + d, exId: 'latPulldown', sets: 3, repMin: 6, repMax: 10, rir: 1, rest: 150, inc: 2.5, ss: null }] : [] })) };
  return { ...h, ids: ['latPulldown', 'bench', ...h.ids], raw: { ...h.raw, injuries: [], deloadWeek: null, draft: null, breaks: [], ease: [], weekPlans: [], sessions: [], exercises: [...h.raw.exercises.filter(e => e.id !== 'latPulldown'), LIB.find(e => e.id === 'latPulldown')], routines: [R], activeRoutineId: R.id, settings: { ...h.raw.settings, restWeeks: [], weekFrom: (weekday(h.today) + 4) % 7, todayStart: 'plan' }, ...more } };
};
// Whether an adapter was asked so on a history, and every time gave that answer.
const answers = (calls, [name, at, want]) => {
  const got = calls.map(l => l.split('\t')).filter(([n, a]) => n === name && (x => (typeof at === 'function' ? at(x) : at.every((v, i) => JSON.stringify(x[i]) === ser(v))))(JSON.parse(a)));
  return got.length > 0 && got.every(([, , r]) => (want instanceof RegExp ? want.test(r) : r === ser(want)));
};
const SCENARIOS = [
  says(line('Set advice starts after your second week back\\. Until then, just hit your targets\\.'), h => ({ ...h, raw: { ...h.raw, injuries: [], deloadWeek: null, draft: null, breaks: [], ease: [], weekPlans: [], settings: { ...h.raw.settings, restWeeks: [] },
    sessions: [[-77, 60], [-73, 62.5], [-70, 65], [0, 67.5]].map(([n, w], i) => ({ id: 'back' + i, date: day(h.today, n), dayIdx: 0, dayId: null, dayName: 'Session', routineId: '', free: true, notes: '',
      ex: [{ exId: 'bench', rr: [6, 10], sets: [{ w, r: 8, rir: 1, done: true }, { w, r: 8, rir: 1, done: true }] }] })) } })),
  says(line('Every muscle is on target'), (h, o) => str5Log(h, o, (lo, planned) => Math.min(lo, Math.floor(planned)))),
  // A bench press in kilograms, then the same weight typed in pounds at another gym (155 lb, the nearest 5 lb load over
  // 70 kg), one more rep there, and a step past it (157.5 lb): the PR reading of a load another unit stands for
  // (prSameLoad, r54), which the wide histories, each made in one unit, may not reach.
  h => ({ ...h, raw: { ...h.raw, injuries: [], deloadWeek: null, draft: null, breaks: [], ease: [], weekPlans: [], settings: { ...h.raw.settings, restWeeks: [] },
    sessions: [[-30, 70, 8], [-23, 70, 8], [-16, 155, 8], [-9, 155, 9], [-2, 157.5, 8]].map(([n, w, r], i) => ({ id: 'unit' + i, date: day(h.today, n), dayIdx: 0, dayId: null, dayName: 'Session', routineId: '', free: true, notes: '',
      ex: [{ exId: 'bench', rr: [6, 10], sets: [{ w: i < 2 ? w : w * 0.45359237, r, rir: 1, done: true }, { w: i < 2 ? w : w * 0.45359237, r: 8, rir: 1, done: true }] }] })) } }),
  // 2.97: what the coach says of the lifts, on ten weeks of them, no muscle short of sets. The chest's one lift down: in its first 12 weeks it is the lift that is
  // said (3.0), with what comes next for it; the muscle's strength past them (below).
  says(line('Barbell Bench Press: down over \\d+ weeks\\. 100 kg×8 to 80 kg×8\\. Your next target is heavier\\.'), (h, o) => weeklyLog(h, o, [{ id: 'bench', rr: [6, 10], at: i => [100 - 2.5 * i, 8] }])),
  // A bench press going up beside a DB bench going down: no muscle falls, so the lift is said.
  says(line('DB Bench Press: down over \\d+ weeks\\. 40×8 to 32×8\\. Back off about 10% next time and build back up\\.'), (h, o) => weeklyLog(h, o, [{ id: 'bench', rr: [6, 10], at: i => [80 + 2.5 * i, 8] }, { id: 'dbBench', rr: [6, 10], day: 3, at: i => [40 - i, 8] }])),
  // Three of four main lifts down: a lighter week, before any one lift.
  says(line('Check sleep and food first\\. Barbell Row, Barbell Bench Press, and Barbell Back Squat are down over \\d+ weeks\\. A deload could help\\.'), (h, o) => weeklyLog(h, o, [['bench', 100], ['backSquat', 140], ['bbRow', 90]].map(([id, w]) => ({ id, rr: [6, 10], at: i => [w - 2.5 * i, 8] })).concat([{ id: 'ohp', rr: [6, 10], day: 3, at: i => [40 + 2.5 * i, 8] }]))),
  // The same load and reps for ten weeks: no gain, and Back Off next; at the top of the range, more weight next. The lift's own page says so (behindNext);
  // the coach names no lift for standing still, only what is left to try (3.0).
  says(line('Want to bring up a muscle\\?\\.? Raise its weekly target\\.'), (h, o) => weeklyLog(h, o, [{ id: 'bench', rr: [6, 10], at: () => [100, 8] }]),
    [['behindNext', ['bench'], 'Back off about 10% next time and build back up.'], ['weakSpots', [], []]]),
  says(line('Want to bring up a muscle\\?\\.? Raise its weekly target\\.'), (h, o) => weeklyLog(h, o, [{ id: 'bench', rr: [6, 10], at: () => [100, 10] }]),
    [['behindNext', ['bench'], 'Your next target is heavier.'], ['weakSpots', [], []]]),
  // A heavy day and a light day of one lift, each its own level: the heavy day up a step a week and the light day flat, one line up.
  says(line('Every muscle is on target\\. Barbell Bench Press is going up\\.'), (h, o) => weeklyLog(h, o, [{ id: 'bench', rr: [3, 5], sets: 5, at: i => [100 + 2.5 * i, 5] }, { id: 'bench', rr: [8, 12], sets: 4, day: 3, at: () => [70, 10] }])),
  // Reps alone, on lifts no score compares: a hold and curls past 12 reps, each up; and one with a load changed on the way.
  (h, o) => weeklyLog(h, o, [{ id: 'plank', rr: [30, 60], at: i => [0, 30 + 3 * i] }, { id: 'dbCurl', rr: [15, 20], at: i => [i < 4 ? 8 : 9, 15 + (i % 4)] }]),
  // A rotation of six workouts on every other day, done three a week for four weeks, the first of them never averaged, so the three read hold a turn and a
  // half: a muscle whose days came round once in them is on plan, not short.
  says(line('Every muscle is on plan'), (h, o) => {
    const LIFTS = [['bench', 'incBench'], ['latPulldown', 'cableRow'], ['backSquat', 'legPress'], ['ohp', 'dbLateral'], ['dbCurl', 'pressdown'], ['rdl', 'lyingCurl']];
    const x = weeklyLog(h, o, LIFTS.flat().map(id => ({ id, rr: [6, 10], at: () => [40, 8] })), { settings: { bands: { ...o.BANDS } } });
    const days = LIFTS.flatMap((ids, i) => [{ id: 'z' + i, name: 'Day ' + i, rest: false, items: ids.map((exId, k) => ({ uid: 'z' + i + k, exId, sets: 5, repMin: 6, repMax: 10, rir: 2, rest: 120, inc: 2.5, ss: null })) }, { id: 'y' + i, name: 'Rest', rest: true, items: [] }]);
    const sessions = Array.from({ length: 12 }, (_, k) => { const di = 2 * (k % 6); return { id: 'rot' + k, date: day(monday(h.today), 7 * (Math.floor(k / 3) - 4) + 2 * (k % 3)), dayIdx: di, dayId: days[di].id, dayName: days[di].name, routineId: 'wlR', notes: '',
      ex: days[di].items.map(z => ({ exId: z.exId, rr: [6, 10], ps: 5, sets: Array.from({ length: 5 }, () => ({ w: 40 + 2.5 * Math.floor(k / 6), r: 8, rir: null, done: true })) })) }; });
    return { ...x, raw: { ...x.raw, routines: [{ id: 'wlR', name: 'Six', schedule: 'cycle', days }], sessions } };
  }),
  // Far past the usual range on the app's own target, and above the most the lifter typed.
  says(line('Chest: way over the usual range\\. 34 weekly sets lately, 10 to 20 is usual\\. Past about 30, extra sets do little\\.'), (h, o) => weeklyLog(h, o, [{ id: 'bench', rr: [6, 10], sets: 17, at: i => [60 + 2.5 * i, 8] }, { id: 'dbBench', rr: [6, 10], sets: 17, day: 3, at: i => [20 + i, 8] }], { settings: { bands: { ...o.BANDS, ...Object.fromEntries(Object.keys(o.BANDS).filter(m => m !== 'chest').map(m => [m, [0, 60]])) } } })),
  says(line('Chest: over the max you set\\. 12 weekly sets lately\\. Your target is 4 to 8 sets\\.'), (h, o) => weeklyLog(h, o, [{ id: 'bench', rr: [6, 10], sets: 12, at: i => [60 + 2.5 * i, 8] }], { settings: { bands: { ...Object.fromEntries(Object.keys(o.BANDS).map(m => [m, [0, 60]])), chest: [4, 8] } } })),
  // Blocks that end at a week that ends one (Auto): rest weeks four and nine weeks ago, in fourteen weeks of a bench press going up.
  (h, o) => weeklyLog(h, o, [{ id: 'bench', rr: [6, 10], at: i => [60 + 2.5 * i, 8] }], { weeks: 14, settings: { blockWeeks: 'auto', restWeeks: [4, 9].map(k => day(monday(h.today), -7 * k)) } }),
  // Hold the Weight on the bench (2.97): five weeks, a break of nine and back at the load eased for it, so the workout before the break is the one
  // repeated; a hold beside it the same way; and a workout of the row with every set missed.
  (h, o) => { const x = weeklyLog(h, o, [{ id: 'bench', rr: [6, 10], at: () => [100, 8] }, { id: 'plank', rr: [30, 60], at: () => [0, 45] }, { id: 'bbRow', rr: [6, 10], day: 3, at: i => [80, i === 4 ? 0 : 8] }], { weeks: 6 });
    return { ...x, raw: { ...x.raw, exercises: x.raw.exercises.map(e => (['bench', 'plank'].includes(e.id) ? { ...e, hold: true } : e)), sessions: x.raw.sessions.map(q => (q.id.startsWith('wl5') ? q : { ...q, date: day(q.date, -63) })).map(q => (q.id === 'wl5-0' ? { ...q, ex: q.ex.map(b => ({ ...b, sets: b.sets.map(z => (b.exId === 'bench' ? { ...z, w: 90 } : { ...z, r: 30 })) })) } : q)) } }; },
  // Push Me to Progress off: nothing asked, whatever the log holds.
  says(line('Your weights are on hold\\. \\*\\*Push Me to Progress\\*\\* is off\\.'), (h, o) => weeklyLog(h, o, [{ id: 'bench', rr: [6, 10], at: () => [100, 8] }], { settings: { push: false } })),
  // A lift's sessions read by the sets their plan gave them (r58, 339 h, from its review): bench planned at 4 on a day of the
  // routine, 100 x 8 x 4 done to a plan of 4, five weeks of 3 sets to a plan of 3 (a set taken off), then 3 sets and 4 to a plan
  // of 4 again: only the session of 3 after the set went back is short (the hold the wide histories, saved without it, never reach).
  h => { const R = { id: 'psR', name: 'Plan sets', schedule: 'cycle', days: [{ id: 'psD', name: 'Push', rest: false, items: [{ uid: 'ps1', exId: 'bench', sets: 4, repMin: 6, repMax: 10, rir: 1, rest: 120, inc: 2.5, ss: null }] }] };
    return { ...h, raw: { ...h.raw, injuries: [], deloadWeek: null, draft: null, breaks: [], ease: [], weekPlans: [], settings: { ...h.raw.settings, restWeeks: [] }, routines: [...h.raw.routines.filter(r => r.id !== R.id), R], activeRoutineId: R.id,
      sessions: [[100, 4, 4], [102.5, 3, 3], [105, 3, 3], [107.5, 3, 3], [110, 3, 3], [112.5, 3, 4], [112.5, 4, 4]].map(([w, n, ps], i) => ({ id: 'ps' + i, date: day(h.today, -44 + 7 * i), dayIdx: 0, dayId: 'psD', dayName: 'Push', routineId: R.id, notes: '',
        ex: [{ exId: 'bench', rr: [6, 10], sets: Array.from({ length: n }, () => ({ w, r: 8, rir: 1, done: true })), ps }] })) } }; },
  // Back after a break (341 b, r60): bench 3 x 6-10 at 1 in reserve, three sessions at 80 kg x 8, then seven weeks off: the
  // next sets of a first session back (rules 3 and 4), which the wide histories, trained without a break before today, never reach.
  h => { const R = { id: 'rtR', name: 'Return', schedule: 'weekly', days: [{ id: 'rtD', name: 'Push', rest: false, items: [{ uid: 'rt1', exId: 'bench', sets: 3, repMin: 6, repMax: 10, rir: 1, rest: 120, inc: 2.5, ss: null }] }] };
    return { ...h, raw: { ...h.raw, injuries: [], deloadWeek: null, draft: null, breaks: [], ease: [], weekPlans: [], settings: { ...h.raw.settings, restWeeks: [] }, routines: [...h.raw.routines.filter(r => r.id !== R.id), R], activeRoutineId: R.id,
      sessions: [-63, -56, -49].map((n, i) => ({ id: 'rt' + i, date: day(h.today, n), dayIdx: 0, dayId: 'rtD', dayName: 'Push', routineId: R.id, notes: '', ex: [{ exId: 'bench', rr: [6, 10], sets: [0, 1, 2].map(() => ({ w: 80, r: 8, rir: 1, done: true })) }] })) } }; },
  // The same, then the first session back a week ago at 72.5 kg x 8 x 3 unrated, done as asked: the session after it (rule 5).
  h => { const R = { id: 'rtR', name: 'Return', schedule: 'weekly', days: [{ id: 'rtD', name: 'Push', rest: false, items: [{ uid: 'rt1', exId: 'bench', sets: 3, repMin: 6, repMax: 10, rir: 1, rest: 120, inc: 2.5, ss: null }] }] };
    return { ...h, raw: { ...h.raw, injuries: [], deloadWeek: null, draft: null, breaks: [], ease: [], weekPlans: [], settings: { ...h.raw.settings, restWeeks: [] }, routines: [...h.raw.routines.filter(r => r.id !== R.id), R], activeRoutineId: R.id,
      sessions: [[-63, 80, 1], [-56, 80, 1], [-49, 80, 1], [-7, 72.5, null]].map(([n, w, rir], i) => ({ id: 'rs' + i, date: day(h.today, n), dayIdx: 0, dayId: 'rtD', dayName: 'Push', routineId: R.id, notes: '', ex: [{ exId: 'bench', rr: [6, 10], sets: [0, 1, 2].map(() => ({ w, r: 8, rir, done: true })) }] })) } }; },
  // Missed sets (r55, V): a bench session with a set tried and not made between two done and one after them, so the
  // analytics keep them for the Last line in their places (missedTag), which no wide history reaches (their reps are 1 or more).
  h => ({ ...h, raw: { ...h.raw, injuries: [], deloadWeek: null, draft: null, breaks: [], ease: [], weekPlans: [], settings: { ...h.raw.settings, restWeeks: [] },
    sessions: [[-9, [[100, 8], [100, 8]]], [-2, [[100, 8], [120, 0], [100, 7], [100, 0]]]].map(([n, sets], i) => ({ id: 'miss' + i, date: day(h.today, n), dayIdx: 0, dayId: null, dayName: 'Session', routineId: '', free: true, notes: '',
      ex: [{ exId: 'bench', rr: [6, 10], sets: sets.map(([w, r]) => ({ w, r, rir: 1, done: true })) }] })) } }),
  // New machine or gym (r61, 343 7): leg press at the old gym, then a session marked new, heavier, and one after it; and a
  // workout in progress marking the bench, which the rules read as starting over now (liftReadIn), which no wide history reaches.
  h => ({ ...h, ids: ['legPress', 'bench', ...h.ids], raw: { ...h.raw, injuries: [], deloadWeek: null, breaks: [], ease: [], weekPlans: [], settings: { ...h.raw.settings, restWeeks: [] },
    sessions: [[-28, 'legPress', 160, false], [-21, 'legPress', 165, false], [-14, 'legPress', 230, true], [-7, 'legPress', 235, false], [-7, 'bench', 80, false]].map(([n, exId, w, nw], i) => ({ id: 'nw' + i, date: day(h.today, n), dayIdx: 0, dayId: null, dayName: 'Session', routineId: '', free: true, notes: '',
      ex: [{ exId, rr: [8, 12], sets: [0, 1, 2].map(() => ({ w, r: 10, rir: 2, done: true })), ...(nw ? { nw: true } : {}) }] })),
    draft: { id: 'nwd', date: h.today, dayIdx: 0, dayId: null, dayName: 'Session', routineId: '', free: true, notes: '', ex: [{ exId: 'bench', sets: [{ w: null, r: null }], nw: true }] } } }),
  // A machine lift on three machines (390 C): its first machine, a new one, back on the first by name, and on the new one by
  // name; with a workout in progress picking the first machine (and a cable lift never done, on its first), editing the
  // session that began the new one, kept on it by its mark, and marking it done on a new one; the bench beside it, a free
  // weight, names none.
  ...[
    { exId: 'machPress', mc: '0', sets: [{ w: null, r: null }] },
    { exId: 'machPress', nw: true, sets: [{ w: 60, r: 10, rir: 2, done: true }] },
    { exId: 'machPress', nw: true, sets: [{ w: null, r: null }] }
  ].map((b, k) => h => ({ ...h, ids: ['machPress', 'cableFly', 'bench', ...h.ids], raw: { ...h.raw, injuries: [], deloadWeek: null, breaks: [], ease: [], weekPlans: [], settings: { ...h.raw.settings, restWeeks: [] },
    sessions: [[-28, 90, {}], [-21, 60, { nw: true }], [-14, 92.5, { mc: '0' }], [-7, 62.5, { mc: 'mc1' }]].map(([n, w, more], i) => ({ id: 'mc' + i, date: day(h.today, n), dayIdx: 0, dayId: null, dayName: 'Session', routineId: '', free: true, notes: '',
      ex: [{ exId: 'machPress', rr: [8, 12], sets: [0, 1, 2].map(() => ({ w, r: 10, rir: 2, done: true })), ...more }, { exId: 'bench', rr: [6, 10], sets: [{ w: 80, r: 8, rir: 2, done: true }] }] })),
    draft: { id: 'mcd', date: k === 1 ? day(h.today, -21) : h.today, dayIdx: 0, dayId: null, dayName: 'Session', routineId: '', free: true, notes: '', ...(k === 1 ? { editingId: 'mc1' } : {}),
      ex: [b, { exId: 'cableFly', sets: [{ w: null, r: null }] }, { exId: 'bench', sets: [{ w: null, r: null }] }] } } })),
  // A machine back after weeks on another (390 C, G-25): two sessions on the first, six weeks on another, then the first
  // again, easy, so its climb is said "on this machine"; and a machine last used over a year ago, picked again after a
  // session on another, so it starts fresh "on this machine", never as a break the lift did not have.
  h => ({ ...h, ids: ['machPress', ...h.ids], raw: { ...h.raw, injuries: [], deloadWeek: null, draft: null, breaks: [], ease: [], weekPlans: [], settings: { ...h.raw.settings, restWeeks: [] },
    sessions: [[-56, 90, 2, {}], [-49, 90, 2, {}], [-42, 60, 2, { nw: true }], [-35, 60, 2, { mc: 'mb1' }], [-28, 60, 2, { mc: 'mb1' }], [-21, 60, 2, { mc: 'mb1' }], [-14, 60, 2, { mc: 'mb1' }], [-7, 80, 4, { mc: '0' }]].map(([n, w, rir, more], i) => ({ id: 'mb' + i, date: day(h.today, n), dayIdx: 0, dayId: null, dayName: 'Session', routineId: '', free: true, notes: '',
      ex: [{ exId: 'machPress', rr: [8, 12], sets: [0, 1, 2].map(() => ({ w, r: 12, rir, done: true })), ...more }] })) } }),
  h => ({ ...h, ids: ['machPress', ...h.ids], raw: { ...h.raw, injuries: [], deloadWeek: null, breaks: [], ease: [], weekPlans: [], settings: { ...h.raw.settings, restWeeks: [] },
    sessions: [[-400, 90, {}], [-390, 60, { nw: true }], [-10, 62.5, { mc: 'ml1' }]].map(([n, w, more], i) => ({ id: 'ml' + i, date: day(h.today, n), dayIdx: 0, dayId: null, dayName: 'Session', routineId: '', free: true, notes: '',
      ex: [{ exId: 'machPress', rr: [8, 12], sets: [0, 1, 2].map(() => ({ w, r: 10, rir: 2, done: true })), ...more }] })),
    draft: { id: 'mld', date: h.today, dayIdx: 0, dayId: null, dayName: 'Session', routineId: '', free: true, notes: '', ex: [{ exId: 'machPress', mc: '0', sets: [{ w: null, r: null }] }] } } }),
  // 2.37 (ST-6): This block vs last by Auto and by 4 weeks, on a wide history with its own lighter and missed weeks.
  h => ({ ...h, raw: { ...h.raw, settings: { ...h.raw.settings, blockWeeks: 'auto' } } }),
  h => ({ ...h, raw: { ...h.raw, settings: { ...h.raw.settings, blockWeeks: 4 } } }),
  // Dumbbell bench logged in kg (24 kg x 10, 10, 9), the app now in lb with Your gym's dumbbells in 5 lb steps: last
  // time's load, another rack's weight, goes to the nearest weight this rack has with the reps aimed there (390's
  // Release A, U-4), which the wide histories, each logged and read in one unit, never reach.
  h => ({ ...h, ids: ['dbBench', ...h.ids], raw: { ...h.raw, injuries: [], deloadWeek: null, draft: null, breaks: [], ease: [], weekPlans: [], settings: { ...h.raw.settings, unit: 'lb', restWeeks: [], gym: { u: 'lb', db: { lo: 5, hi: 100, st: 5 } } },
    sessions: [-16, -9, -2].map((n, i) => ({ id: 'kgdb' + i, date: day(h.today, n), dayIdx: 0, dayId: null, dayName: 'Session', routineId: '', free: true, notes: '',
      ex: [{ exId: 'dbBench', rr: [8, 12], sets: [10, 10, 9].map(r => ({ w: 24, r, rir: 1, done: true })) }] })) } }),
  // Last, so no history above changes the wide history it is built on (each is built on the one of its place). A long break (NEW-110, 2.47): bench and a plank last done ten years ago, so each starts fresh today as a lift never
  // done, said as the time away; and a row back after two years with three sessions since, so its targets, the best
  // since you came back and the next sets read those alone. No wide history has a gap of more than six months.
  h => ({ ...h, ids: ['bench', 'plank', 'bbRow', ...h.ids], raw: { ...h.raw, injuries: [], deloadWeek: null, draft: null, breaks: [], ease: [], weekPlans: [], settings: { ...h.raw.settings, restWeeks: [] },
    sessions: [[-3650, 'bench', 140, 1, 1], [-3650, 'plank', 0, 60, null], [-1000, 'bbRow', 100, 8, 2], [-993, 'bbRow', 102.5, 8, 2], [-21, 'bbRow', 60, 10, 3], [-14, 'bbRow', 65, 10, 2], [-7, 'bbRow', 70, 9, 2]].map(([n, exId, w, r, rir], i) => ({ id: 'lb' + i, date: day(h.today, n), dayIdx: 0, dayId: null, dayName: 'Session', routineId: '', free: true, notes: '',
      ex: [{ exId, rr: exId === 'plank' ? [30, 60] : [6, 10], sets: [0, 1, 2].map(() => ({ w, r, rir, done: true })) }] })) } }),
  // Effort said in each scale (2.81, NEW-276): a bench back after eleven weeks, in a deload week, with reps in reserve
  // off (reps to spare) and on the RPE scale; the wide histories say a deload's and a return's effort in whole RIR only.
  ...[[{ rirMode: 'off' }, /"why":"Half the sets, about 90% of the weight, 3 or more reps to spare\.","act":null,"text":"Deload (through [^"]+|today)\. Your targets pick up where they were\."/], [{ rirMode: 'on', rirScale: 'rpe' }, /"why":"Half the sets, about 90% of the weight, RPE 7 or less\.","act":null,"text":"Deload (through [^"]+|today)\. Your targets pick up where they were\."/]].map(([eff, re]) => says(re, h => ({ ...h, raw: { ...h.raw, injuries: [], deloadWeek: monday(h.today), draft: null, breaks: [], ease: [], weekPlans: [], settings: { ...h.raw.settings, restWeeks: [], ...eff },
    sessions: [[-77, 60], [-73, 62.5], [-70, 65]].map(([n, w], i) => ({ id: 'eff' + i, date: day(h.today, n), dayIdx: 0, dayId: null, dayName: 'Session', routineId: '', free: true, notes: '',
      ex: [{ exId: 'bench', rr: [6, 10], sets: [{ w, r: 8, rir: 1, done: true }, { w, r: 8, rir: 1, done: true }] }] })) } }))),
  // 3.0: "Where to Focus" (docs/RULES.md, A and N), on lifts done for 16 weeks, past the 12 in which a lift says nothing of its muscle. One muscle falling by
  // itself is its own lift to see to; two, and no more rising, sleep and recovery; while the scale goes down one is enough, and food comes first.
  says(line('Chest: weaker over 12 weeks\\. Barbell Bench Press: 116\\.25 kg×8 to 102\\.5 kg×8\\. Your next target is heavier\\.'), (h, o) => weeklyLog(h, o, [down('bench', 120), up('backSquat', 100), up('bbRow', 60)], { weeks: 16, raw: NO_SCALE })),
  says(line('Check sleep and recovery first\\. Chest strength has dropped over 12 weeks\\. Sort those out before adding sets\\.'), (h, o) => weeklyLog(h, o, [down('bench', 120), down('backSquat', 140, 3)], { weeks: 16, raw: NO_SCALE }),
    [['behindNext', ['bench'], 'Check sleep and recovery before adding sets.'], ['lighterOffer', [], null]]),
  says(line('Check food and sleep first\\. Chest strength has dropped over 12 weeks while you lose weight\\. Losing weight more slowly tends to keep more strength\\.'), (h, o) => weeklyLog(h, o, [down('bench', 120), level('backSquat', 140, 3)], { weeks: 16, raw: LOSING(h) }),
    [['losing', [], true], ['behindNext', ['bench'], 'Check food and sleep before adding sets.']]),
  // A muscle level while the others rise: more sets first, by raising its target where the app gives it, said with what that costs the others; never a
  // target the lifter typed; the workouts first where they are missed; and its lift's own next step at the top of the usual range.
  says(line('Chest: no gain in 12 weeks\\. Behind your other muscles at 3 weekly sets\\. Build up to 13 sets a week, a couple at a time\\. Your other targets drop to make room\\.'), (h, o) => weeklyLog(h, o, [level('bench', 100), up('backSquat', 100, 3, 9), up('bbRow', 60)], { weeks: 16, settings: APP_BANDS(o), raw: NO_SCALE }),
    [['coach', [], /"raise":\{"m":"chest","to":13\}/], ['weakLineOf', ['chest'], /"said":"Behind your other muscles at 3 weekly sets\. Build up to 13 sets a week, a couple at a time\. Your other targets drop to make room\."/], ['weakLineOf', ['quads'], null]]),
  says(line('Chest: no gain in 12 weeks\\. Behind your other muscles at 3 weekly sets\\. Build up to 13 sets a week, a couple at a time\\.'), (h, o) => weeklyLog(h, o, [level('bench', 100), up('backSquat', 100), up('bbRow', 60)], { weeks: 16, settings: APP_BANDS(o), raw: NO_SCALE }),
    [['coach', [], /"raise":\{"m":"chest","to":13\}/]]),
  says(line('Chest: no gain in 12 weeks\\. Behind your other muscles at 3 weekly sets\\. Try adding a set or two\\.'), (h, o) => weeklyLog(h, o, [level('bench', 100), up('backSquat', 100), up('bbRow', 60)], { weeks: 16, settings: OWN_CHEST(o, 3, 8), raw: NO_SCALE }),
    [['coach', [], /^(?!.*"raise")/]]),
  says(line('Chest: no gain in 12 weeks\\. Behind your other muscles\\. Hit all your planned workouts first: you\'re averaging 2 of 3 a week\\.'), (h, o) => weeklyLog(h, o, [level('bench', 100), up('backSquat', 100), up('bbRow', 60), up('ohp', 40, 5)], { weeks: 16, raw: NO_SCALE })),
  says(line('Chest: no gain in 12 weeks\\. Barbell Bench Press: Back off about 10% next time and build back up\\.'), (h, o) => weeklyLog(h, o, [level('bench', 100, 0, 21), up('backSquat', 100), up('bbRow', 60)], { weeks: 16, raw: NO_SCALE })),
  // Not where to focus: the same level chest with others put first, with the injury open, while the scale goes down, and in its first 12 weeks.
  says(line('Keep going with quads\\. You raised its weekly target\\.'), (h, o) => weeklyLog(h, o, [level('bench', 100), up('backSquat', 100), up('bbRow', 60)], { weeks: 16, settings: { profile: { focus: ['quads'] } }, raw: NO_SCALE }), [['weakSpots', [], []]]),
  says(line('Every muscle is on target\\. Barbell Back Squat is going up\\.'), (h, o) => weeklyLog(h, o, [level('bench', 100), up('backSquat', 100), up('bbRow', 60)], { weeks: 16, raw: { ...NO_SCALE, injuries: [{ id: 'fi', m: 'chest', date: h.today, note: '' }] } }), [['weakSpots', [], []]]),
  says(line('Losing weight, not strength'), (h, o) => weeklyLog(h, o, [level('bench', 100), up('backSquat', 100), up('bbRow', 60)], { weeks: 16, raw: LOSING(h) }), [['weakSpots', [], []], ['losing', [], true]]),
  says(line('Losing weight, holding strength'), (h, o) => weeklyLog(h, o, [level('bench', 100)], { raw: LOSING(h) })),
  says(line('Want to bring up a muscle\\?\\.? Raise its weekly target\\.'), (h, o) => weeklyLog(h, o, [level('bench', 100), up('backSquat', 100)], { raw: NO_SCALE }), [['newLift', ['bench'], true], ['losing', [], false]]),
  // A lift falling whose own next target is all there is to do; and the same bodyweight lift with nothing on the scale, which may be why.
  says(line('Plank: down over \\d+ weeks\\. 60s to 36s\\. Stick with its next target\\.'), (h, o) => weeklyLog(h, o, [{ id: 'plank', rr: [30, 60], at: i => [0, 60 - 3 * i] }], { raw: STEADY(h) }), [['behindNext', ['plank'], '']]),
  says(line('Plank: down over \\d+ weeks\\. 60s to 36s\\. Put on weight\\? That could be why\\. Weigh in once a week to find out\\.'), (h, o) => weeklyLog(h, o, [{ id: 'plank', rr: [30, 60], at: i => [0, 60 - 3 * i] }], { raw: NO_SCALE })),
  // A muscle short of its target that is getting stronger is never the change, unless the lifter put it first: then two sets at a time.
  says(line('Getting stronger on fewer sets\\. Chest\\.'), (h, o) => weeklyLog(h, o, [up('bench', 60, 0)], { settings: OWN_CHEST(o, 10, 20) }), [['shortLine', a => a[0].chest === 3 && a[1] === 'chest', /"head":"Add 2 sets for chest"/]]),
  says(line('Add 2 sets for chest\\. Chest: 3 weekly sets lately\\. Your target is 13 sets or more\\.'), (h, o) => weeklyLog(h, o, [up('bench', 60, 0)], { settings: { ...APP_BANDS(o), profile: { focus: ['chest'] } } }), [['coach', [], /"add":\{"m":"chest","exId":"bench","day":"wl0","n":2,"there":true\}/]]),
  // What a muscle short of its target is told, in its order: the workouts first; the sets done and too few hard enough, in both scales; the sets just added and
  // being done; the plan's own; and sets to add on another day, where its workouts hold as many as one can.
  says(line('Get chest to 9 sets a week\\. You\'re at 3 weekly sets lately\\. Hit all your planned workouts first: you\'re averaging 1 of 3 a week\\.'), (h, o) => weeklyLog(h, o, [level('bench', 100), level('dbBench', 30, 1), level('incBench', 60, 5)], { settings: APP_BANDS(o), raw: NO_SCALE })),
  ...[[{}, '4 or fewer reps in reserve'], [{ rirScale: 'rpe' }, 'RPE 6 or harder']].map(([scale, hard]) => says(line('Push your chest sets closer to failure\\. 3 weekly sets lately, none hard enough to count\\.'), (h, o) => weeklyLog(h, o, [{ id: 'bench', rr: [6, 10], at: () => [60, 8, 6] }], { settings: { ...APP_BANDS(o), ...scale }, raw: NO_SCALE }),
    [['coach', [], new RegExp(`"why":"Averaged over your recent full weeks\\. A set counts at ${hard}\\. Closer to failure builds more muscle\\."`)]])),
  says(line('Keep going with chest\\. 3 weekly sets lately\\. Your plan has 6 now\\.'), (h, o) => weeklyLog(h, o, [{ ...level('bench', 100), sets: 6, ps: 3, did: 3 }], { settings: OWN_CHEST(o, 6, 20), raw: NO_SCALE })),
  says(line('Finish all your chest sets\\. Chest: 3 weekly sets lately\\. Your plan has 6\\.'), (h, o) => weeklyLog(h, o, [{ ...level('bench', 100), sets: 6, did: 3 }], { settings: APP_BANDS(o), raw: NO_SCALE })),
  says(line('Add 2 sets a week on another day: its workouts are full\\. Chest: 11 weekly sets lately\\. Your target is 14 sets or more\\.'), (h, o) => weeklyLog(h, o, [level('bench', 100, 0, 11)], { settings: OWN_CHEST(o, 14, 20), raw: NO_SCALE })),
  // Two of the last four weeks with no workout come before any count of sets.
  says(line('Get a workout in every week\\. That does more for you than adding sets\\.'), (h, o) => { const x = weeklyLog(h, o, [level('bench', 100)], { raw: NO_SCALE }); return { ...x, raw: { ...x.raw, sessions: x.raw.sessions.filter(q => !/^wl[68]-/.test(q.id)) } }; }, [['coach', [], /"why":"2 of the last 4 weeks had none\./]]),
  // A planned lift left out of its day (V's item 34): the row on three of its last six Mondays, one more done as another row, and the pulldown on none.
  says(null, (h, o) => dayLog(h, o, ['latPulldown', 'bbRow'], [1, 1, 0, 1, 0, 2, 0].map(k => ({ ex: [['latPulldown', 60, 8], ...(k ? [[k === 1 ? 'bbRow' : 'cableRow', 60, 8]] : [])] }))),
    [['skipped', a => a[0].id === 'dlR' && a[2].exId === 'bbRow', { n: 3, of: 6 }], ['skipped', a => a[0].id === 'dlR' && a[2].exId === 'latPulldown', null]]),
  // Today, on fixed weekdays (3.0, due.ts): its own workout done two days early, so the day is done, the next is tomorrow's and that is the one offered; three
  // weeks of rest, so the card rests, the next workout is the first one after it, and its lift has a day and no date; a week with nothing planned; and a cycle with nothing in it.
  says(null, (h, o) => onDays(h, o, [0, 1], { sessions: [{ id: 'early', date: day(h.today, -2), dayIdx: weekday(h.today), dayId: 'od' + weekday(h.today), dayName: 'Day 0', routineId: 'odR', notes: '', ex: [{ exId: 'latPulldown', rr: [6, 10], ps: 3, sets: [0, 1, 2].map(() => ({ w: 60, r: 8, rir: null, done: true })) }] }] }),
    h => { const di = (weekday(h.today) + 1) % 7; return [['offeredDay', a => a[0].id === 'odR', { di, part: 1, offer: { di, part: 1, kind: 'ahead' } }], ['todayCard', [null, false], new RegExp(`^\\{"k":"done","di":${weekday(h.today)},"part":1,.*"done":\\[\\{"id":"early".*"next":\\{"d":"${day(h.today, 1)}","di":${di},"part":1,`)], ['nextWith', ['latPulldown'], new RegExp(`^\\{"d":"${day(h.today, 1)}"`)]]; }),
  says(null, (h, o) => onDays(h, o, [0], { breaks: [{ k: 'rest', from: day(h.today, -1), to: day(h.today, 20) }] }),
    h => [['todayCard', [null, false], new RegExp(`^\\{"k":"resting",.*"next":\\{"d":"${day(h.today, 21)}","di":${weekday(h.today)},"part":1,`)], ['nextWith', ['latPulldown'], new RegExp(`^\\{"d":null,"day":\\{"id":"od${weekday(h.today)}"`)], ['nextWith', ['bench'], null]]),
  says(null, (h, o) => onDays(h, o, []), [['todayCard', [null, false], /^\{"k":"rest",.*"next":null\}$/], ['nextWith', ['latPulldown'], null]]),
  says(null, (h, o) => { const x = onDays(h, o, []); return { ...x, raw: { ...x.raw, routines: [{ id: 'odR', name: 'None', schedule: 'cycle', days: [] }] } }; }, [['todayCard', [null, false], /^\{"k":"empty",.*"next":null\}$/]]),
  // A lighter week done and never said (V, 2026-12-22): both workouts of this week done lighter, asked of the second; a workout whose note says so; and one done as usual.
  says(null, (h, o) => dayLog(h, o, ['latPulldown', 'bbRow'], [...[-35, -28, -21, -14].map((n, i) => ({ on: day(h.today, n), ex: [['latPulldown', 60, 8], ['bbRow', 80, 8]], notes: i === 1 ? 'A deload, tired' : '' })), ...[-7, -3].map(n => ({ on: day(h.today, n), ex: [['latPulldown', 45, 8], ['bbRow', 60, 8]] }))]),
    h => [['lighterDone', ['dl5'], { from: day(h.today, -7), to: day(h.today, -3) }], ['lighterDone', ['dl1'], { from: day(h.today, -28), to: day(h.today, -28) }], ['lighterDone', ['dl3'], null], ['lighterDone', ['dl4'], null], ['lighterDone', ['none'], null]]),
  // The gray numbers by the lifter's choice (V, 2026-12-25): the last set done, for "Mark All Done Fills In: My Last Set", past a load typed and not ticked; and,
  // whatever that says, last time's, row by row and its last one after, for "Same as Last Time". The words of a workout's tag, and the changes to a day a recap asks about.
  says(null, (h, o) => dayLog(h, o, ['latPulldown', 'bbRow'], [{ ex: [['latPulldown', 60, 8]] }, { ex: [['latPulldown', 60, 8]] }], { settings: { ...h.raw.settings, unit: 'kg', fillFrom: 'mine' } }),
    [['greyW', a => a[0]?.exId === 'latPulldown' && a[1] === 2 && a[0].sets[0].w === 50 && a[0].sets[0].r === 6 && a[0].sets[1].w === 60, 50],
      ['greyW', a => a[0]?.exId === 'latPulldown' && a[0].same === true && a[1] === 0, 47.5], ['greyU', a => a[0]?.exId === 'latPulldown' && a[0].same === true && a[1] === 0, 'kg'], ['greyW', a => a[0]?.exId === 'latPulldown' && a[0].same === true && a[1] === 2, 45],
      ['greyR', a => a[0]?.exId === 'latPulldown' && a[0].same === true && a[1] === 0, 9], ['greyR', a => a[0]?.exId === 'latPulldown' && a[0].same === true && a[1] === 2, 7],
      ...Object.entries({ 'fewer sets': 'Fewer Sets', 'lowered weight': 'Lowered Weight', 'below usual': 'Below Usual', lighter: 'Lighter', deload: 'Deload', '': '' }).map(([w, tag]) => ['sessionTag', [w], tag]),
      ['goalGap', [{ g: { w: 100, r: 5 }, cur: 110 }], /^2\.2222/], ['goalGap', [{ g: { w: 60, r: 8 }, cur: 90 }], /^-12\.5/],
      ['keyed', [], /^\{"rid":"r","dayId":"d","dayName":"Push","add":\[\{"exId":"dbCurl","plan":\{"sets":3\},"said":"a","uid":"id1"\},\{"exId":"dip","plan":\{"sets":2\},"said":"b","uid":"id2"\}\],"swap":\[\],"ss":\[\{"ids":\["ohp","dbCurl"\],"said":"c","uid":"id3"\}\]\}$/],
      // The bench is now a plank at its own plan, with no lines, no all-out set, no jump and no variation; the row stays as it was, once; the press and the curl added are side by side.
      ['changedDay', a => !a[1].part, [{ uid: 'a', exId: 'plank', sets: 3, repMin: 30, repMax: 60, rir: 2, rest: 120, ss: null }, { uid: 'b', exId: 'bbRow', sets: 3, repMin: 8, repMax: 10, rir: 2, rest: 120, ss: null }, { uid: 'c', exId: 'ohp', sets: 3, repMin: 8, repMax: 10, rir: 2, rest: 120, ss: 's1' }, { sets: 4, repMin: 10, repMax: 15, rir: 1, rest: 60, inc: 5 * 0.45359237, uid: 'n1', exId: 'dbCurl', ss: 's1', vr: 'c_w' }, { uid: 'p', exId: 'bench', sets: 3, repMin: 8, repMax: 10, rir: 2, rest: 120, ss: null, pm: true }]],
      // In the day's second workout only: its bench is the incline one, and the press joins it there though the first workout has one.
      ['changedDay', a => a[1].part === 2, /"uid":"a","exId":"bench".*"uid":"c","exId":"ohp".*\{"uid":"p","exId":"incBench","sets":3,"repMin":6,"repMax":8,"rir":2,"rest":120,"ss":null,"pm":true,"vr":"c_x","jump":2\.5\},\{"sets":2,[^{}]*"uid":"n3","exId":"ohp","ss":null,"pm":true\}\]$/]]),
  // Ten weeks brought in from another app, whose lifts keep no reps asked, no target of the lifter's own, and a plan picked today: nothing is said to be short by it.
  says(line('Want to bring up a muscle\\?\\.? Raise its weekly target\\.'), h => ({ ...h, raw: { ...h.raw, injuries: [], deloadWeek: null, draft: null, breaks: [], ease: [], weekPlans: [], settings: { ...h.raw.settings, restWeeks: [], todayStart: undefined, bands: {}, ownTargets: undefined, priorities: [], profile: undefined },
    sessions: Array.from({ length: 30 }, (_, i) => ({ id: 'old' + i, date: day(h.today, -70 + Math.floor(i * 7 / 3)), dayIdx: 0, dayId: null, dayName: 'Session', routineId: '', free: true, notes: '',
      ex: [{ exId: 'bench', rr: null, sets: [{ w: 60, r: 8, rir: 1, done: true }, { w: 60, r: 8, rir: 1, done: true }] }] })) } }))
];

// The child: the bundle on the page's histories, under V8's coverage.
if (process.argv[2] === '--child') {
  const { decode, ser, err } = require('./wide');
  const [dataFile, bundleFile] = process.argv.slice(3);
  const E = require(bundleFile);
  const data = JSON.parse(fs.readFileSync(dataFile, 'utf8'));
  // Every value a module keeps (its tables), frozen, so a write to one by any
  // path throws, an alias included (the second r52 review), but for the date
  // formatters hygiene's rule 6 lists, which only gain entries.
  const STATE_OK = new Set(['DTF']);
  const freezeDeep = v => { if (v && typeof v === 'object' && !Object.isFrozen(v)) { Object.freeze(v); for (const k of Object.getOwnPropertyNames(v)) freezeDeep(v[k]); } return v; };
  let tables = 0; for (const [k, v] of Object.entries(E)) if (v && typeof v === 'object' && !STATE_OK.has(k)) { freezeDeep(v); tables++; }
  const out = { locale: Intl.DateTimeFormat().resolvedOptions().locale, timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone, calls: 0, same: 0, again: 0, first: null, names: {}, tables, watched: 0, writes: [] };
  // A log that records every attempt to change it, even one whose error the
  // code catches (the second r52 review swallowed one): a proxy over an
  // unfrozen copy, each object reached through it watched too.
  const watch = (root, seen) => {
    const wrap = new WeakMap();
    const p = (o, path) => {
      if (!o || typeof o !== 'object') return o;
      if (wrap.has(o)) return wrap.get(o);
      const pr = new Proxy(o, {
        get: (t, k, r) => p(Reflect.get(t, k, r), path + '.' + String(k)),
        set: (t, k) => { seen.push(`${path}.${String(k)} set`); return false; },
        defineProperty: (t, k) => { seen.push(`${path}.${String(k)} defined`); return false; },
        deleteProperty: (t, k) => { seen.push(`${path}.${String(k)} deleted`); return false; },
        setPrototypeOf: () => { seen.push(`${path} prototype set`); return false; },
        preventExtensions: () => { seen.push(`${path} frozen or sealed`); return false; }
      });
      wrap.set(o, pr); return pr;
    };
    return p(root, 'log');
  };
  const freeze = v => { if (v && typeof v === 'object' && !Object.isFrozen(v)) { Object.freeze(v); for (const k of Object.keys(v)) freeze(v[k]); } return v; };
  for (const h of data.histories) {
    const state = freeze(decode(h.state));
    const byName = new Map();
    for (const line of h.calls) { const [name, args, res] = line.split('\t'); if (!byName.has(name)) byName.set(name, []); byName.get(name).push([args, res]); }
    for (const [tagged, calls] of byName) {
      const name = tagged.replace(/^~/, ''), plain = PLAIN.includes(name), f0 = plain ? E[name] : E[FN[name]], fn = GIVEN[name] ? GIVEN[name](f0) : f0, hook = HOOK[name] || (r => r);
      out.names[name] = (out.names[name] || 0) + calls.length;
      // Every tenth history's second round runs on the watched log (a proxy is slow).
      const watched = h.seed % 10 === 0;
      for (const round of [0, 1]) {
        const seen = [];
        const M = E.modelOf(round === 1 && watched ? watch(decode(h.state), seen) : state, () => h.today);
        for (const [args, res] of calls) {
          let r; try { r = hook(plain ? fn(...freeze(decode(args))) : fn(M, ...freeze(decode(args)))); } catch (e) { r = err(e); }
          const got = typeof fn === 'function' ? ser(r) : 'no such function';
          if (round === 0) { out.calls++; if (got === res) out.same++; else if (!out.first) out.first = { seed: h.seed, name, args: args.slice(0, 300), page: res.slice(0, 400), node: got.slice(0, 400) }; }
          else if (got === res) out.again++;
        }
        if (round === 1 && watched) { out.watched += calls.length; for (const w of seen) if (out.writes.length < 5) out.writes.push(`${name}: ${w}`); if (seen.length) out.wroteAny = true; }
      }
    }
  }
  process.stdout.write(JSON.stringify(out));
  process.exit(0);
}

const { open, engine, settle } = require('./h');
const { wide, digest, specOf, ser } = require('./wide');
const fails = []; const ok = (c, m, x) => { if (!c) { fails.push(m); console.log('FAIL', m, x !== undefined ? JSON.stringify(x).slice(0, 1500) : ''); } else console.log('ok  ', m); };

// Line coverage of each source file from V8's block coverage of the bundle
// and the bundle's source map: a line counts once it has code mapped to it,
// and is run when any of that code ran.
function lineCoverage(covDir, bundleFile, mapPayload) {
  const { SourceMap } = require('module');
  const url = require('url').pathToFileURL(bundleFile).href;
  // One file per batch: a place counts as run when it ran in any of them.
  const entries = fs.readdirSync(covDir).flatMap(f => JSON.parse(fs.readFileSync(path.join(covDir, f), 'utf8')).result).filter(r => r.url === url);
  if (!entries.length) return null;
  const src = fs.readFileSync(bundleFile, 'utf8');
  const count = new Int32Array(src.length).fill(0);
  for (const entry of entries) {
    const one = new Int32Array(src.length).fill(-1);
    // Outer ranges first, so each inner block's count overwrites the function around it.
    const fns = entry.functions.slice().sort((a, b) => (b.ranges[0].endOffset - b.ranges[0].startOffset) - (a.ranges[0].endOffset - a.ranges[0].startOffset));
    for (const f of fns) for (const r of f.ranges) one.fill(r.count, Math.max(0, r.startOffset), Math.min(src.length, r.endOffset));
    for (let i = 0; i < src.length; i++) if (one[i] > 0) count[i] += one[i];
  }
  const sm = new SourceMap(mapPayload);
  const lines = new Map(); // "file:line" -> run (true) or not
  let off = 0;
  const gen = src.split('\n');
  for (let ln = 0; ln < gen.length; ln++) {
    const text = gen[ln];
    for (let col = 0; col < text.length; col++) {
      if (text[col] === ' ') continue;
      const e = sm.findEntry(ln, col);
      if (!e || !e.originalSource || e.generatedLine !== ln) continue;
      const file = path.basename(e.originalSource).replace(/\.ts$/, '');
      if (!MODULES.includes(file)) continue;
      const key = `${file}:${e.originalLine}`;
      const ran = count[off + col] > 0;
      lines.set(key, lines.get(key) || ran);
    }
    off += text.length + 1;
  }
  const per = {};
  for (const [key, ran] of lines) { const f = key.slice(0, key.indexOf(':')); per[f] = per[f] || { run: 0, all: 0, not: [] }; per[f].all++; if (ran) per[f].run++; else per[f].not.push(+key.slice(key.indexOf(':') + 1) + 1); }
  return per;
}

// A machine lift whose machines keep their own settings (2.80, model.ts EXIn): Cybex, its first, kept as plates, its
// weights in lb (200 and 205 lb); Hammer, added, a stack in kg (27.5 kg). Read with no workout in progress (on Cybex,
// the last done on), in a workout marking it done on a new machine kept as plates in kg, in an edit of the Hammer
// session, and with Hammer picked, which no wide history reaches (none keeps a machine's settings).
const MACHINE_SCENARIOS = [
  null,
  { ex: [{ exId: 'machPress', nw: true, sets: [{ w: null, r: null }] }] },
  { editingId: 'mk1', at: -21, ex: [{ exId: 'machPress', sets: [{ w: 27.5, r: 10, rir: 2, done: true }] }] },
  { ex: [{ exId: 'machPress', mc: 'mk1', sets: [{ w: null, r: null }] }] }
].map(dr => (h, { LIB }) => ({ ...h, ids: ['machPress', ...h.ids], raw: { ...h.raw, injuries: [], deloadWeek: null, breaks: [], ease: [], weekPlans: [], settings: { ...h.raw.settings, restWeeks: [] },
  exercises: [...h.raw.exercises.filter(e => e.id !== 'machPress'), { ...LIB.find(e => e.id === 'machPress'), machines: { 0: 'Cybex', mk1: 'Hammer' }, machineU: { mk1: 'kg', mkd: 'kg' }, machineKind: { 0: 'plates', mkd: 'plates' } }],
  sessions: [[-28, 200 * 0.45359237, {}], [-21, 27.5, { nw: true }], [-14, 205 * 0.45359237, { mc: '0' }]].map(([n, w, more], i) => ({ id: 'mk' + i, date: day(h.today, n), dayIdx: 0, dayId: null, dayName: 'Session', routineId: '', free: true, notes: '',
    ex: [{ exId: 'machPress', rr: [8, 12], sets: [0, 1, 2].map(() => ({ w, r: 10, rir: 2, done: true })), ...more }] })),
  draft: dr && { id: 'mkd', date: day(h.today, dr.at || 0), dayIdx: 0, dayId: null, dayName: 'Session', routineId: '', free: true, notes: '', ...(dr.editingId ? { editingId: dr.editingId } : {}), ex: dr.ex } } }));

/* 2.95 (items 147 and 171): a variation that counts with the bench and one made from it (Separate), never done, its first
   load based on the bench's last workout; and a workout adding a machine named Home to the chest press. */
const VARIATION_SCENARIOS = [
  // 2.97: the target saved with a workout (judge.ts). The app raised the last set of a calf raise and the target was
  // beaten; the raise was too much; a much lighter load asked for and done; a target for every set; bodyweight; and a
  // lift on two cards of one workout.
  ...[
    [[10, 15], [[86, 11], [86, 12], [86, 11]], { kind: 'reps', w: 86, r: 35, n: 3 }, [[86, 10], [86, 21], [91, 15, 91]]],
    [[10, 15], [[86, 11], [86, 12], [86, 11]], { kind: 'reps', w: 86, r: 35, n: 3 }, [[86, 21], [95, 6, 95], [95, 5, 95]]],
    [[12, 15], [[86, 7], [86, 6], [86, 6]], { kind: 'load', w: 68, r: 12, n: 3 }, [[68, 13, 68], [68, 12, 68], [68, 12, 68]]],
    [[10, 15], [[80, 15], [80, 15], [80, 15]], { kind: 'load', w: 82.5, r: 10, n: 3 }, [[82.5, 11, 82.5], [82.5, 0], [82.5, 9, 82.5]]],
    [[10, 15], [[84, 11], [84, 12], [84, 11]], { kind: 'reps', w: 84, r: 35, n: 3 }, [[86, 13], [86, 12], [86, 12]], 'twice']
  ].map(([rr, was, goal, did, twice]) => h => {
    const row = ([w, r, sg]) => ({ w, r, rir: null, done: true, ...(sg ? { sg: [sg, r] } : {}) });
    const ses = (n, ex) => ({ id: 'gl' + n, date: day(h.today, n), dayIdx: 0, dayId: null, dayName: 'Session', routineId: '', free: true, notes: '', ex });
    const last = { exId: 'standCalf', rr, sets: did.map(row), goal };
    return { ...h, ids: ['standCalf', ...h.ids], raw: { ...h.raw, injuries: [], deloadWeek: null, breaks: [], ease: [], weekPlans: [], draft: null, settings: { ...h.raw.settings, restWeeks: [] },
      sessions: [...[-21, -14].map(n => ses(n, [{ exId: 'standCalf', rr, sets: was.map(row) }])), ses(-7, [last, ...(twice ? [{ ...last, sets: [row([84, 9])] }] : [])])] } };
  }),
  // 2.97: the next load. A 5 x 5 taken down about 10% (its goal's `to`) and on its way back, then back there; and a lateral
  // raise at 30 reps on dumbbells whose next pair is still out of reach.
  ...[
    ['bench', [5, 5], [[195, 4], [195, 4], [195, 4], [175, 5, 195], [185, 5, 195]]],
    ['bench', [5, 5], [[195, 4], [195, 4], [195, 4], [175, 5, 195], [185, 5, 195], [195, 5, 195], [200, 5]]],
    ['dbLateral', [12, 15], [[5, 15], [5, 20], [5, 25], [5, 30]]]
  ].map(([exId, rr, log]) => h => {
    const kg = w => w * 0.45359237, R = { id: 'nlR', name: 'One Day', schedule: 'weekly', days: [0, 1, 2, 3, 4, 5, 6].map(i => ({ id: 'nl' + i, name: i ? 'Rest' : 'Day', rest: !!i, items: i ? [] : [{ uid: 'nlu', exId, sets: 3, repMin: rr[0], repMax: rr[1], rir: 1, rest: 120, ss: null }] })) };
    return { ...h, ids: [exId, ...h.ids], raw: { ...h.raw, exercises: [], routines: [R], activeRoutineId: 'nlR', injuries: [], deloadWeek: null, breaks: [], ease: [], weekPlans: [], draft: null, gyms: undefined, settings: { ...h.raw.settings, unit: 'lb', restWeeks: [], todayStart: 'plan' },
      sessions: log.map(([w, r, to], i) => ({ id: 'nls' + i, date: day(h.today, (i - log.length) * 7), dayIdx: 0, dayId: 'nl0', dayName: 'Day', routineId: 'nlR', notes: '', ex: [{ exId, rr, ps: 3, sets: [0, 1, 2].map(() => ({ w: kg(w), u: 'lb', r, rir: null, done: true })), ...(to ? { goal: { kind: 'load', w: kg(w), r: rr[0], n: 3, to: kg(to) } } : {}) }] })) } };
  }),
  // 2.97: a workout open on a lift whose last session had a warm-up and a drop set, so its own warm-up and drop rows read
  // that session's; and one begun before the day's other session of it.
  h => ({ ...h, ids: ['bench', ...h.ids], raw: { ...h.raw, injuries: [], deloadWeek: null, breaks: [], ease: [], weekPlans: [], settings: { ...h.raw.settings, restWeeks: [] },
    sessions: [day(h.today, -7), day(h.today, -3)].map((date, i) => ({ id: 'gr' + i, date, dayIdx: 0, dayId: null, dayName: 'Session', routineId: '', free: true, notes: '',
      ex: [{ exId: 'bench', rr: [6, 10], sets: [{ w: 20, r: 12, warm: true, done: true }, { w: 40, r: 8, done: true }, { w: 40, r: 7, done: true }, { w: 40, r: 6, done: true }, { w: 30, r: 10 + i, drop: true, done: true }] }] })),
    draft: { id: 'grd', date: h.today, dayIdx: 0, dayId: null, dayName: 'Session', routineId: '', free: true, notes: '', ex: [{ exId: 'bench', sets: [{ w: null, r: null }] }] } } }),
  (h, { LIB }) => ({ ...h, ids: ['c_sep', 'c_with', 'bench', 'machPress', ...h.ids], raw: { ...h.raw, injuries: [], deloadWeek: null, breaks: [], ease: [], weekPlans: [], settings: { ...h.raw.settings, restWeeks: [] },
    exercises: [...h.raw.exercises.filter(e => !['c_sep', 'c_with', 'machPress'].includes(e.id)), { ...LIB.find(e => e.id === 'bench'), id: 'c_sep', name: 'Pin Press', custom: true, from: 'bench' }, { ...LIB.find(e => e.id === 'bench'), id: 'c_with', name: 'Close Bench', custom: true, of: 'bench' }, { ...LIB.find(e => e.id === 'machPress'), machines: { 0: 'Cybex', vd: 'Home' } }],
    sessions: [...h.raw.sessions, ...[[-14, 80], [-7, 82.5]].map(([n, w], i) => ({ id: 'vb' + i, date: day(h.today, n), dayIdx: 0, dayId: null, dayName: 'Session', routineId: '', free: true, notes: '',
      ex: [{ exId: 'bench', rr: [6, 10], sets: [0, 1, 2].map(() => ({ w, r: 8, rir: 2, done: true })), ...(i ? { vr: 'c_with' } : {}) }, { exId: 'machPress', rr: [8, 12], sets: [0, 1].map(() => ({ w: 60, r: 10, rir: 2, done: true })) }] }))],
    draft: { id: 'vd', date: h.today, dayIdx: 0, dayId: null, dayName: 'Session', routineId: '', free: true, notes: '', ex: [{ exId: 'machPress', nw: true, sets: [{ w: null, r: null }] }, { exId: 'bench', vr: 'c_with', sets: [{ w: null, r: null }] }] } } }),
  // What a streak of 0 lacked, and a week waiting on its open workout (2.95.8, NEW-396): eight weeks on Mon and Thu, the
  // last one short of its Thursday; of both workouts; with that Thursday open; let go with Skip It, and with a third workout let go beside the one missed; with last week all
  // rest, so the week before is named by its date; on a turn, which names no day; and only lighter weeks since the start.
  ...[{ miss: [3] }, { miss: [0, 3] }, { miss: [3], open: true }, { miss: [3], skip: 3 }, { miss: [3, 5], skip: 5 }, { miss: [3], back: 1 }, { miss: [3], cycle: true }, { miss: [0, 3], off: true }, { light: true }].map(c => h => {
    const wk = k => day(monday(h.today), -7 * k), back = c.back || 0, on = c.skip === 5 ? [0, 3, 5] : [0, 3];
    const it = exId => [{ uid: 'w' + exId, exId, sets: 3, repMin: 6, repMax: 10, rir: 2, rest: 120, ss: null }];
    const R = { id: 'wkR', name: 'Two Days', schedule: c.cycle ? 'cycle' : 'weekly', days: [0, 1, 2, 3, 4, 5, 6].map(i => i === 0 ? { id: 'wk0', name: 'Upper', items: it('bench') } : i === 3 ? { id: 'wk3', name: 'Lower', items: it('backSquat') } : on.includes(i) ? { id: 'wk' + i, name: 'Arms', items: it('bbCurl') } : { id: 'wk' + i, name: 'Rest', rest: true, items: [] }) };
    const at = []; for (let k = c.light ? 2 : 8; k >= 1 + back; k--) for (const i of on) if (!(k === 1 + back && (c.miss || []).includes(i))) at.push([day(wk(k), i), i, c.light && k === 1]);
    const breaks = [...(c.skip ? [{ k: 'skip', on: day(wk(1), c.skip), r: 'wkR', day: 'wk' + c.skip, t: 1 }] : []), ...(back ? [{ k: 'rest', from: wk(1), to: day(wk(1), 6) }] : []), ...(c.off ? [0, 3].map(i => ({ k: 'rest', from: day(wk(1), i), to: day(wk(1), i) })) : []), ...(c.light ? [{ k: 'deload', from: wk(1), to: day(wk(1), 6) }] : [])];
    return { ...h, ids: ['bench', 'backSquat', ...h.ids], raw: { ...h.raw, routines: [R], activeRoutineId: 'wkR', injuries: [], deloadWeek: null, ease: [], weekPlans: [], breaks, settings: { ...h.raw.settings, restWeeks: [], todayStart: 'plan', weekFrom: 0 },
      sessions: at.map(([date, i, lt], n) => ({ id: 'wks' + n, date, dayIdx: i, dayId: 'wk' + i, dayName: R.days[i].name, routineId: 'wkR', notes: '', ...(lt ? { deload: true } : {}), ex: [{ exId: R.days[i].items[0].exId, rr: [6, 10], sets: Array.from({ length: lt ? 2 : 3 }, () => ({ w: lt ? 60 : 100, r: 8, rir: 2, done: true })) }] })),
      draft: c.open ? { id: 'wkd', date: day(wk(1), 3), dayIdx: 3, dayId: 'wk3', dayName: 'Lower', routineId: 'wkR', notes: '', ex: [{ exId: 'backSquat', sets: [{ w: 100, r: 8, done: true }] }] } : null } }; })
];

/* 2.98: a lift of several kinds of sets, weeks and percentages, on one day a week. `t`, its plan (tests/h.js setPlan); `plain`,
   weeks at one load before it; `log`, each workout on it: the reps of its sets by line, or [load, reps]; `gaps`, more days before each; `find`, its first finding the max; `w`, a line's load where no
   percent says it; `max`, the plan max typed; `open`, a workout in progress with sets done in it, by line. */
const { setPlan, P531 } = require('./h');
const LINE_CASES = [
  { ex: 'bench', t: '1x5, 3x8-10', plain: 3, w: [95, 80], log: [[5, 9], [5, 9], [4, 9]] },
  { ex: 'bench', t: '1x5 top, 3x8-10 -10%', w: [95, 85], log: [[5, 10], [5, 10], [5, 10]], open: [[[95, 2]]] },
  { ex: 'bench', t: '1x5, 3x5 -10%', plain: 2, w: [100, 90], log: [[2, 5]], open: [[[100, 1]]] },
  { ex: 'bench', t: '1x5, 3x5 -10%', open: [[[60, 5]]] }, { ex: 'bench', t: '1x5, 3x8-10' }, { ex: 'bench', t: '1x5, 3x8-10', open: [[[60, 5]], [[50, 8]]] },
  { ex: 'cableRow', t: '1x12, 1x10, 1x8, 1x6', plain: 3, w: [50, 55, 60, 70], log: [[12, 10, 8, 6], [12, 10, 5, 4]], open: [[[50, 12]], [[55, 6]]] },
  { ex: 'backSquat', t: '1x5, 1x5, 3x5', plain: 3, w: [100, 100, 100], log: [[5, 5, 5], [5, 5, 5], [5, 5, 5]] },
  { ex: 'backSquat', t: '2x8-10, 1x15, 2x8-10', w: [80, 60, 80], log: [[9, 15, 9], [9, 15, 9], [9, 15, 9]] },
  { ex: 'backSquat', t: P531, max: 120, log: [] }, { ex: 'backSquat', t: P531, log: [] }, { ex: 'backSquat', t: P531, plain: 4 }, { ex: 'backSquat', t: P531, open: [[[60, 5]], [[80, 5]]] },
  { ex: 'backSquat', t: P531, max: 120, log: [[5, 5, 7], [3, 3, 5], [5, 3, 3]] }, { ex: 'backSquat', t: P531, max: 120, log: [[5, 5, 7], [3, 3, 5], [5, 3, 3]], open: [[[80, 5]], [[90, 2]]] },
  { ex: 'backSquat', t: P531, max: 120, log: [[5, 5, 14], [3, 3, 14], [5, 3, 12]] }, { ex: 'backSquat', t: P531, max: 120, log: [[5, 5, 4], [3, 3, 4], [5, 3, 1]] },
  { ex: 'backSquat', t: P531, max: 120, log: [[5, 5, 4], [3, 3, 4], [5, 3, 1], [5, 5, 4], [3, 3, 3], [5, 3, 1]] }, { ex: 'backSquat', t: P531, max: 120, log: [[5, 5, 4], [3, 3, 2], [5, 3, 0]] },
  { ex: 'backSquat', t: P531, find: true, log: [[5, 5, 5]] }, { ex: 'backSquat', t: P531, find: true, log: [[5, 5, 5], [5, 5, 7]] }, { ex: 'backSquat', t: P531, max: 120, log: [[5, 5, 7], [3, 3, 5], [5, 3, 3], [5, 5, 7]], gaps: [0, 40, 0, 0] }, { ex: 'backSquat', t: P531, max: 120, log: [[5, 5, [90, 9]], [3, 3, [100, 1]], [5, 3, [110, 0]]] },
  { ex: 'backSquat', t: P531, max: 120, log: [[5, 5, null], [3, 3, 5], [5, 3, 3]] }, { ex: 'backSquat', t: P531, max: 120, log: [[5, 5, 7], [3, 3, 5]], away: 40 }, { ex: 'backSquat', t: P531, max: 120, log: [[5, 5, 7], [3, 3, 5], [5, 3, 3]], away: 200 },
  { ex: 'backSquat', t: '1x5 75%, 1x3 85%, 1x1+ 95%', max: 120, log: [[5, 3, 1], [5, 3, 1], [5, 3, 1]] }, { ex: 'backSquat', t: '1x5 75%, 1x3 85%, 1x1+ 95%', max: 120, log: [[5, 3, 3], [5, 3, 3]] }, { ex: 'backSquat', t: '5x5 80%', max: 120, log: [[5], [5], [4]] }, { ex: 'backSquat', t: '5x5 80%', max: 120, log: [[5], [5]] },
  { ex: 'bench', t: '3x5 / 4x5 / 5x5 / 2x5 ~20%', plain: 2, w: [90], log: [[5], [5], [5]] }, { ex: 'bench', t: '3x5 / 2x5 ~20% // 2x12 50%', w: [90, 50], log: [[5, 12]], max: 110, open: [[[70, 5]]] },
  { ex: 'pullup', t: '1x5 80%, 3x5 60%', max: 30, log: [[5, 5], [5, 5]] }, { ex: 'pullup', t: '1x5, 3x8', plain: 3, w: [10, 0], log: [[5, 8], [5, 8]] }, { ex: 'assistPullup', t: '1x5, 3x8', plain: 3, w: [-15, -25], log: [[5, 8]] },
  { ex: 'plank', t: '1x60, 2x30', w: [0, 0], log: [[60, 30], [60, 30]] }, { ex: 'dbBench', t: '1x5, 3x10 -10%', w: [30, 26], log: [[5, 10]], unit: 'kg' }, { ex: 'bench', t: '1x5, 3x8-10', w: [95, 80], log: [[5, 9]], hurt: 'chest' }, { ex: 'bench', t: '1x5, 3x8-10', w: [95, 80], log: [[5, 9], [5, 9]], ease: true, open: [] }
];
const LINE_SCENARIOS = LINE_CASES.map(c => (h, { LIB }) => {
  const sp = setPlan(c.t), n = sp.weeks.length, log = c.log || [], plain = c.plain || 0, gap = c.away || 7, off = c.unit === 'kg' ? 'kg' : 'lb';
  const linesOf = k => [...sp.weeks[k % n].lines, ...(sp.every || [])], near = x => Math.round(x / 2.5) * 2.5;
  const block = (k, reps, date, at) => { const L = linesOf(k), all = [L.reduce((a, p) => a + p.n, 0), L.filter(p => p.out).length];
    return L.map((p, i) => { const w = p.pc != null && c.max != null ? near(c.max * p.pc) : (c.w || [])[i] ?? null; return { exId: c.ex, rr: [p.lo, p.hi], ps: p.n, ln: { ...(i ? { i } : {}), ...(p.out ? { out: true } : {}), ...(p.top ? { top: true } : {}), ...(p.off != null ? { off: p.off } : {}), ...(p.pc != null ? { pc: p.pc, ...(c.max != null ? { max: c.max } : {}) } : {}), ...(c.find && !k ? { find: true } : n > 1 ? { wk: [((k - (c.find ? 1 : 0)) % n) + 1, n] } : {}), all, ...(p.pc != null || p.off != null ? { at: w } : {}) }, ...at(p, i, w, reps) }; }); };
  const day0 = i => day(h.today, -gap - 7 * (log.length + plain - 1 - i) - (c.gaps || []).slice(i - plain + 1).reduce((a, x) => a + x, 0)), ses = (i, ex) => ({ id: 'ln' + i, date: day0(i), dayIdx: 0, dayId: 'ln0', dayName: 'Day', routineId: 'lnR', notes: '', ex });
  const saved = (p, i, w, reps) => ({ sets: reps[i] == null ? [] : Array.from({ length: p.n }, () => ({ w: Array.isArray(reps[i]) ? reps[i][0] : (w ?? 60 + 10 * i), r: Array.isArray(reps[i]) ? reps[i][1] : reps[i], rir: null, done: true })) });
  const R = { id: 'lnR', name: 'Lines', schedule: 'weekly', days: [0, 1, 2, 3, 4, 5, 6].map(i => ({ id: 'ln' + i, name: i ? 'Rest' : 'Day', rest: !!i, items: i ? [] : [{ uid: 'lnu', exId: c.ex, sets: 3, repMin: 8, repMax: 10, rir: 2, rest: 120, ss: null, sp }] })) };
  const open = c.open && block(log.length, [], h.today, (p, i, w) => ({ plan: { sets: p.n, repMin: p.lo, repMax: p.hi, rir: 2, rest: 120 }, sw: w, sets: Array.from({ length: p.n }, (_, j) => { const d = (c.open[i] || [])[j]; return d ? { w: d[0], r: d[1], done: true } : { w: null, r: null }; }) }));
  return { ...h, ids: [c.ex, ...h.ids], raw: { ...h.raw, exercises: [...h.raw.exercises.filter(e => e.id !== c.ex), ...(c.max != null ? [{ ...LIB.find(e => e.id === c.ex), pmax: c.max, pmaxU: off, pmaxOn: day(h.today, log.length ? -400 : -3) }] : [])], routines: [R], activeRoutineId: 'lnR', injuries: c.hurt ? [{ id: 'lni', m: c.hurt, date: h.today, note: '' }] : [], deloadWeek: null, breaks: c.ease ? [{ k: 'deload', from: monday(h.today), to: day(monday(h.today), 6) }] : [], ease: [], weekPlans: [], gyms: undefined, settings: { ...h.raw.settings, unit: off, restWeeks: [], todayStart: 'plan' },
    sessions: [...Array.from({ length: plain }, (_, i) => ses(i, [{ exId: c.ex, rr: [8, 10], ps: 3, sets: [10, 9, 9].map(r => ({ w: (c.w || [70]).slice(-1)[0], r, rir: null, done: true })) }])), ...log.map((reps, i) => ses(plain + i, block(i, reps, null, saved).filter(b => b.sets.length)))],
    draft: open ? { id: 'lnd', date: h.today, dayIdx: 0, dayId: 'ln0', dayName: 'Day', routineId: 'lnR', notes: '', ...(c.ease ? { deload: true } : {}), ex: open } : null } };
});

(async () => {
  // The page's answers and its normalized logs, and its language and time zone.
  const browser = await engine.launch();
  const B = await open('index.html', { browser, setup: async (ctx, page) => { await page.clock.setFixedTime(new Date('2026-10-11T12:00:00')); } });
  const LIB = await B.page.evaluate(() => window.__ironlog.libExercises());
  // The default weekly targets, which a hand-made history fits to its routine as a first-run pick does.
  const BANDS = await B.page.evaluate(() => window.__ironlog.BANDS);
  const intl = await B.page.evaluate(() => { const o = Intl.DateTimeFormat().resolvedOptions(); return { locale: o.locale, timeZone: o.timeZone }; });
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'ironlog-engine-'));
  const histories = [], batches = [], made = [], missed = [];
  // A hand-made history is laid over a wide one of a seed of its own, the same however many run.
  const ALL = [...SCENARIOS, ...MACHINE_SCENARIOS, ...VARIATION_SCENARIOS, ...LINE_SCENARIOS];
  for (let i = 0; i < K + ALL.length; i++) {
    const seed = i < K ? 52000 + i : 53000 + i - K, h = i < K ? wide(seed, LIB) : ALL[i - K](wide(seed, LIB), { LIB, BANDS });
    await B.page.clock.setFixedTime(new Date(h.today + 'T12:00:00'));
    const d = await B.page.evaluate(digest, specOf(h));
    const lines = d.split('\n');
    const state = lines.find(l => l.startsWith('state ')).slice(6);
    // The calls up to invalidate and it: after it the page reads the caches anew, which a fresh model always does.
    const calls = []; for (const l of lines) { if (l.split('\t').length === 3) calls.push(l); if (l.startsWith('invalidate\t')) break; }
    // The adapters the digest does not call, on the same log the digest leaves loaded.
    const sp = specOf(h);
    calls.push(...await B.page.evaluate(([spec, extra, given]) => {
      const L = window.__ironlog; const ser = new Function(`return (${spec.ser})`)(), err = new Function(`return (${spec.err})`)();
      const out = [];
      for (const [name, argsOf] of Object.entries(extra)) for (const args of new Function(`return (${argsOf})`)()(L.state, spec.ids)) { let r; try { r = (given[name] ? new Function(`return (${given[name]})`)()(L[name]) : L[name])(...args); } catch (e) { r = err(e); } out.push(name + '\t' + ser(args) + '\t' + ser(r)); }
      return out;
    }, [sp, ...[EXTRA, GIVEN].map(o => Object.fromEntries(Object.entries(o).map(([k, f]) => [k, f.toString()])))]));
    if (i >= K && i < K + SCENARIOS.length) made.push(calls.filter(l => l.startsWith('coach\t')).map(l => l.split('\t')[2]).join(' '));
    // The other adapters' answers a hand-made history was made for, and did not get.
    if (i >= K) { const f = ALL[i - K]; missed.push((typeof f.also === 'function' ? f.also(h) : f.also || []).filter(a => !answers(calls, a)).map(a => ({ name: a[0], want: a[2] instanceof RegExp ? String(a[2]) : a[2], got: calls.filter(l => l.startsWith(a[0] + '\t')).map(l => l.split('\t')).filter(l => typeof a[1] === 'function' && a[1](JSON.parse(l[1]))).map(l => l[2]).slice(0, 2) }))); }
    histories.push({ seed, today: h.today, state, calls });
    if (histories.length === BATCH || i === K + ALL.length - 1) { batches.push(path.join(tmp, `data-${batches.length}.json`)); fs.writeFileSync(batches[batches.length - 1], JSON.stringify({ histories })); histories.length = 0; }
  }
  const wrong = SCENARIOS.map((f, i) => ((f.says && !f.says.test(made[i] || '')) || missed[i].length ? { n: i, line: String(f.says), said: (made[i] || '').slice(0, 300), also: missed[i] } : null)).filter(Boolean);
  ok(!wrong.length && SCENARIOS.filter(f => f.says).length >= 13, `each of the ${SCENARIOS.filter(f => f.says).length} hand-made histories reaches the coach's line it was made for, a deload week's effort in reps to spare and in RPE among them`, wrong);
  ok(!B.errors.length, 'no page errors while the page answered', B.errors.slice(0, 3));
  await settle(browser.close(), 'closing the browser');

  // The engine's modules, bundled for Node with their source map.
  // The engine's modules, and every other module but the store and the live
  // model (which the engine never reaches) and the page's start (main.ts,
  // r63, which starts the page as it is imported and exports nothing), so
  // each table the engine could reach is there to be frozen in the child.
  const others = fs.readdirSync(APP).filter(f => f.endsWith('.ts')).map(f => f.slice(0, -3)).filter(m => !MODULES.includes(m) && !['store', 'live', 'main'].includes(m)).sort();
  const entry = [...MODULES, ...others].map(m => `export * from './${m}';`).join('\n');
  // Strict, as the page's bundle is (scripts/join.js) and as modules always
  // are: in sloppy mode a write to a frozen object fails silently, so a write
  // to the log would pass unseen (the r52 review).
  const built = require('esbuild').buildSync({ stdin: { contents: entry, resolveDir: APP, loader: 'ts', sourcefile: 'engine-entry.ts' }, bundle: true, format: 'cjs', platform: 'node', write: false, sourcemap: 'external', outfile: path.join(tmp, 'engine.js'), charset: 'utf8', banner: { js: '"use strict";' }, logLevel: 'silent' });
  const js = built.outputFiles.find(f => f.path.endsWith('.js')), map = built.outputFiles.find(f => f.path.endsWith('.map'));
  ok(js.text.startsWith('"use strict";'), 'the engine runs strict in Node, so a write to the frozen log throws');
  fs.writeFileSync(js.path, js.text); fs.writeFileSync(map.path, map.text);
  const covDir = path.join(tmp, 'cov'); fs.mkdirSync(covDir);
  // The page's language and time zone, so dates are worded as the page words them.
  const lang = intl.locale.replace('-', '_') + '.UTF-8';
  const t0 = Date.now();
  // The batches run side by side, one Node process each, on every core the machine has (up to four): the browser is
  // closed by now and this process only waits, so leaving a core for it, as until r59, ran one batch at a time on a
  // two-core machine and took the suite to its 15 minutes there (r59: 838 s alone, 650 of them here).
  const runOne = dataFile => new Promise(done => {
    const c = spawn(process.execPath, [__filename, '--child', dataFile, js.path], { env: { ...process.env, NODE_V8_COVERAGE: covDir, TZ: intl.timeZone, LANG: lang, LC_ALL: lang } });
    let out = '', errText = ''; c.stdout.on('data', d => { out += d; }); c.stderr.on('data', d => { errText += d; });
    c.on('close', () => { try { done(JSON.parse(out)); } catch (e) { done({ crash: (errText || out).slice(0, 1500) }); } });
  });
  const results = []; let next = 0;
  await Promise.all(Array.from({ length: Math.max(1, Math.min(4, os.cpus().length)) }, async () => { while (next < batches.length) { const i = next++; results[i] = await runOne(batches[i]); } }));
  let res = null;
  const crash = results.find(r => r.crash);
  if (crash) ok(false, 'the engine ran in Node', crash.crash);
  else for (const r of results) { if (!res) res = r; else { res.calls += r.calls; res.same += r.same; res.again += r.again; res.watched += r.watched; res.wroteAny = res.wroteAny || r.wroteAny; res.writes.push(...r.writes); res.first = res.first || r.first; for (const [n, c] of Object.entries(r.names)) res.names[n] = (res.names[n] || 0) + c; } }
  if (res) {
    ok(res.locale === intl.locale && res.timeZone === intl.timeZone, `Node read dates in the page's language and time zone (${intl.locale}, ${intl.timeZone})`, { node: [res.locale, res.timeZone], page: intl });
    const missing = ADAPTERS.filter(n => !(res.names[n] > 0));
    ok(ADAPTERS.length >= 79 && missing.length === 0 && Object.keys(res.names).length === ADAPTERS.length + PLAIN.length && PLAIN.every(n => res.names[n] > 0), `all ${ADAPTERS.length} adapters in live.ts and ${PLAIN.join(', ')} were called in Node (${Object.keys(res.names).length})`, { missing, names: Object.keys(res.names) });
    ok(res.calls > K * 1000 && res.same === res.calls, `each of the ${ADAPTERS.length}, on a fresh model of a frozen log, and ${PLAIN.join(', ')}, gives the page's answer: ${res.same} of ${res.calls} calls over ${K} histories and ${SCENARIOS.length + MACHINE_SCENARIOS.length + VARIATION_SCENARIOS.length + LINE_SCENARIOS.length} made by hand (${Math.round((Date.now() - t0) / 1000)} s)`, res.first);
    ok(res.again === res.calls, `and gives it again on a second fresh model (${res.again} of ${res.calls})`);
    ok(res.tables > 40, `every table the modules keep was frozen for the run, so no write to one passes (${res.tables})`);
    ok(res.watched > 0 && !res.wroteAny, `no call tried to change the log, watched on every tenth history's second round, a caught error included (${res.watched} calls)`, res.writes);
    const per = lineCoverage(covDir, js.path, JSON.parse(map.text));
    ok(per && MODULES.every(m => per[m] && per[m].all > 0), 'V8 measured the lines run in each module of the engine', per);
    if (per) {
      const pct = m => Math.floor((per[m].run / per[m].all) * 1000) / 10;
      const now = Object.fromEntries(MODULES.map(m => [m, pct(m)]));
      console.log('note lines run, per module:', MODULES.map(m => `${m} ${now[m]}% (${per[m].run} of ${per[m].all})`).join(', '));
      // ENGINE_UNRUN=coach,weeks lists the lines of those modules that never ran.
      for (const m of (process.env.ENGINE_UNRUN || '').split(',').filter(x => per[x])) console.log(`note ${m}.ts lines never run: ${per[m].not.sort((a, b) => a - b).join(' ')}`);
      const arch = fs.readFileSync(path.join(ROOT, 'ARCHITECTURE.md'), 'utf8');
      const line = (arch.match(/^Engine coverage, lines run by tests\/engine\.js: (.+)$/m) || [])[1] || '';
      const rec = Object.fromEntries([...line.matchAll(/([a-z]+) ([\d.]+)%/g)].map(m => [m[1], +m[2]]));
      ok(MODULES.every(m => m in rec), 'ARCHITECTURE.md records the lines run in each module of the engine', rec);
      const low = MODULES.filter(m => now[m] < rec[m]);
      ok(low.length === 0, 'no module of the engine runs fewer lines than ARCHITECTURE.md records (the ratchet only rises)', low.map(m => `${m} ${now[m]}% of ${rec[m]}%`));
      const high = MODULES.filter(m => now[m] > rec[m]);
      ok(high.length === 0, 'when more lines run, the number in ARCHITECTURE.md is raised to match, so it stays', high.map(m => `${m} ${now[m]}%, recorded ${rec[m]}%`));
    }
  }
  fs.rmSync(tmp, { recursive: true, force: true });
  console.log(fails.length ? `${fails.length} FAILED` : 'ALL PASS');
  process.exit(fails.length ? 1 : 0);
})().catch(e => { console.log('FAIL crash', e && e.stack || e); process.exit(1); });
