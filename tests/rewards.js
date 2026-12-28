// Rewards (3.0): what the log has earned, counted from the log each time, and the page that shows it.
//   1  The streak is read over the whole log; a lighter week and an injury never end it, nor does the day the injury is cleared.
//   2  PRs: the count Records and the recap name, and its steps on the day each was reached.
//   3  A lift up 10% and more: from its first 12 weeks, only by a set at least as heavy, read at one bodyweight; reached stays reached.
//   4  Plates a side: by the lift's own bar, in the unit the set was logged in, on barbell lifts only; what a first workout held is no crossing.
//   5  Goals: reached by a set on or after the day it was set; a reached goal replaced or removed stays earned.
//   6  Titles count weeks trained to plan in all; what is in sight is the three closest, one of each kind.
//   7  The page: its ways in and back, no large 0, the medals, the recap's row, a lift's own list; nothing wider than the phone.
//   8  A phone on the version before is asked to update once a goal's day or a cleared injury is saved.
// REWARDS_ONLY=1,3 runs some sections.
const { open } = require('./h');
const fails = [];
const ok = (c, m, x) => { if (!c) { fails.push(m); console.log('FAIL', m, x !== undefined ? JSON.stringify(x).slice(0, 900) : ''); } else console.log('ok  ', m); return !!c; };
const FILE = process.argv[2] || 'index.html';
const ONLY = process.env.REWARDS_ONLY ? process.env.REWARDS_ONLY.split(',') : null;
const run = n => !ONLY || ONLY.includes(String(n));
const wait = ms => new Promise(r => setTimeout(r, ms));
const LB = 0.45359237, TODAY = '2026-12-16'; // A Wednesday.
const day = n => new Date(Date.parse(TODAY + 'T12:00:00Z') - n * 864e5).toISOString().slice(0, 10);
const set = (w, r, u = 'lb') => ({ w: u === 'lb' ? w * LB : w, r, u, rir: null, warm: false, drop: false });
const wd = date => (new Date(date + 'T12:00:00Z').getUTCDay() + 6) % 7;
const NAMES = { 0: 'A', 2: 'B', 4: 'C' };
const work = (ago, did) => ({ id: 's' + ago, date: day(ago), t: Date.parse(day(ago) + 'T18:00:00Z'), dayName: NAMES[wd(day(ago))] || 'Extra', routineId: 'R', dayId: 'd' + wd(day(ago)), dayIdx: wd(day(ago)), pw: 3, durMin: 50,
  ex: Object.entries(did).map(([exId, sets]) => ({ exId, note: '', rr: [8, 10], ps: 3, sets: sets.map(s => set(...s)) })) });
const same = (w, r, n = 3) => Array.from({ length: n }, () => [w, r]);
// Three workouts a week, Monday, Wednesday, Friday; `keep(w, d)` says which are done, `mon(w)` what Monday's lift did, w weeks ago.
const MON = 'cableRow';
const weeks = (n, keep = () => true, mon = () => ({ [MON]: same(100, 8) }), wed = () => ({ latPulldown: same(120, 8) }), fri = () => ({ legPress: same(300, 8) })) => {
  const out = [];
  for (let w = n; w >= 1; w--) for (let d = 0; d < 3; d++) {
    if (!keep(w, d)) continue;
    out.push(work(w * 7 + 2 - 2 * d, [mon, wed, fri][d](w)));
  }
  return out;
};
const mondayOf = w => day(w * 7 + 2), fridayOf = w => day(w * 7 - 2);

(async () => {
  const P = await open(FILE, { w: 390, h: 844, touch: true, clock: TODAY + 'T10:00:00' });
  P.page.setDefaultTimeout(6000);
  const ev = (f, a) => P.page.evaluate(f, a);
  const be = async (sessions, more = {}) => {
    await ev(([sessions, more, MON]) => {
      const L = window.__ironlog, st = L.state;
      Object.assign(st.settings, { onboarded: true, unit: 'lb', rirMode: 'off', timerMode: 'off', autoDone: false, hidden: [], secOrder: {} }, more.settings || {});
      const it = exId => ({ uid: 'u' + exId, exId, sets: 3, repMin: 8, repMax: 10, rir: 2, rest: 180, ss: null });
      const lifts = { 0: ['A', [more.mon || MON]], 2: ['B', ['latPulldown']], 4: ['C', ['legPress']] };
      const days = [0, 1, 2, 3, 4, 5, 6].map(i => (lifts[i] ? { id: 'd' + i, name: lifts[i][0], rest: false, items: lifts[i][1].map(it) } : { id: 'd' + i, name: 'Rest', rest: true, items: [] }));
      Object.assign(st, { routines: [{ id: 'R', name: 'Three Days', schedule: 'weekly', days }], activeRoutineId: 'R', sessions, cardio: [], breaks: more.breaks || [], bodyweights: more.bodyweights || [], measurements: [], injuries: more.injuries || [], draft: null, weekPlans: [] });
      delete st.ease;
      st.exercises = st.exercises.map(e => { const { goal, goalU, goalsMet, barKg, barU, load, ...rest } = e; return { ...rest, ...((more.lifts || {})[e.id] || {}) }; });
      L.state = L.normalize(st); Object.assign(L.ui, { tab: more.tab || 'today', todayDay: null, away: null, modal: null, pages: [], dashMore: {} }); document.getElementById('modal').hidden = true; L.invalidate(); L.saveNow(); L.render();
    }, [sessions, more, MON]);
    await wait(150);
  };
  // What the log has earned, as plain data; null on a version with no Rewards.
  const R = () => ev(() => {
    const L = window.__ironlog;
    if (!L.rewards) return null;
    const r = L.rewards(), short = e => ({ kind: e.kind, n: e.n, ex: e.exId || '', date: e.date, sid: e.sid, first: !!e.first });
    return { streak: r.streak, strip: r.strip.map(x => x.was), all: r.all.map(short), earned: r.earned.map(short), next: r.next.map(x => ({ kind: x.kind, n: x.n, ex: x.exId || '', share: x.share, now: x.now, load: x.load })), nextStreak: r.nextStreak, title: r.title, prs: r.prs, goals: r.goals };
  });
  const of = (list, kind, ex) => (list || []).filter(e => e.kind === kind && (ex === undefined || e.ex === ex));
  const text = sel => ev(s => { const e = document.querySelector(s); return e ? e.innerText.replace(/\s+/g, ' ').trim() : null; }, sel);
  const texts = sel => ev(s => [...document.querySelectorAll(s)].map(e => e.innerText.replace(/\s+/g, ' ').trim()), sel);
  const tap = async (sel, ms = 300) => { await P.page.locator(sel).first().click(); await wait(ms); };
  const near = (a, b, by = 1e-6) => typeof a === 'number' && Math.abs(a - b) < by;

  if (run(1)) {
    // Sixty weeks in a row, more than two years ago, then one workout a week.
    await be(weeks(171, (w, d) => w > 111 || d < 1));
    let r = await R(), st = await ev(() => window.__ironlog.weekStreak());
    ok(st.best === 60 && st.weeks === 0, '1. a best run of 60 weeks, over two years old, is still the best', st);
    const steps = of(r && r.earned, 'streak').map(e => e.n).sort((a, b) => a - b);
    ok(String(steps) === '4,8,12,26,52', '1. it earned every step up to a year, each once', steps);
    ok(of(r && r.earned, 'streak').find(e => e.n === 4)?.date === fridayOf(168) && of(r && r.earned, 'streak').find(e => e.n === 52)?.date === fridayOf(120), '1. each on the day its week got its last workout', of(r && r.earned, 'streak'));
    // Ten weeks, the one three weeks ago with a single workout.
    const ten = weeks(10, (w, d) => w !== 3 || d < 1);
    const streak = async more => { await be(ten, more); return ev(() => { const s = window.__ironlog.weekStreak(); return [s.weeks, s.best]; }); };
    ok(String(await streak({})) === '2,7', '1. a week one workout short, with nothing set, ends the streak', await streak({}));
    ok(String(await streak({ breaks: [{ id: 'b1', k: 'deload', from: day(21), to: day(21) }] })) === '9,9', '1. the same week with a day set as lighter neither adds nor ends', await streak({ breaks: [{ id: 'b1', k: 'deload', from: day(21), to: day(21) }] }));
    const knee = x => ({ injuries: [{ id: 'i1', m: 'j_knee', note: '', date: day(30), ...x }] });
    ok(String(await streak(knee({}))) === '9,9', '1. nor does it end with an injury being looked after', await streak(knee({})));
    ok(String(await streak(knee({ to: day(10) }))) === '9,9', '1. nor once that injury is cleared: its weeks stay known', await streak(knee({ to: day(10) })));
    ok(String(await streak({ injuries: [{ id: 'i1', m: 'j_knee', note: '', date: day(60), to: day(40) }] })) === '2,7', '1. an injury cleared before that week does not cover it', await streak({ injuries: [{ id: 'i1', m: 'j_knee', note: '', date: day(60), to: day(40) }] }));
    // The streak forgives; the count of planned workouts done doesn't. A knee flagged five weeks ago, the last four weeks done 3, 2, 1, 2.
    const did = { 4: 3, 3: 2, 2: 1, 1: 2 };
    await be(weeks(10, (w, d) => d < (did[w] || 3)), { injuries: [{ id: 'i1', m: 'j_knee', note: '', date: day(35) }] });
    const adh = await ev(() => { const L = window.__ironlog; return { ...L.adherence(), streak: L.weekStreak().weeks }; });
    ok(adh.done === 8 && adh.need === 12 && adh.weeks === 4, '1. with an injury open, Consistency still counts each week as it was: 8 of 12 planned workouts in 4 weeks', adh);
    ok(adh.streak === 7, '1. while the streak stands through those weeks', adh);
    await be(weeks(10, (w, d) => d < (did[w] || 3)), { injuries: [{ id: 'i1', m: 'j_knee', note: '', date: day(35) }], tab: 'dash' });
    await ev(() => { const e = document.getElementById('sec-consistency'); if (e && !e.open) e.querySelector('summary').click(); }); await wait(300);
    ok(/Planned workouts, 4 weeks 8 of 12/.test(await text('#sec-consistency') || ''), '1. and Stats says so', (await text('#sec-consistency') || '').slice(0, 200));
    // Cleared in the app: the record stays with its last day, nothing is looked after any more, and the streak is as it was.
    await be(ten, knee({}));
    const before = await ev(() => window.__ironlog.weekStreak().weeks);
    await ev(() => window.__ironlog.ACT.injBackGo({ dataset: { id: 'i1', how: 'pick' } })); await wait(200);
    const after = await ev(() => { const L = window.__ironlog; const again = L.normalize(JSON.parse(JSON.stringify(L.state))); return { inj: L.state.injuries, kept: again.injuries, weeks: L.weekStreak().weeks, today: document.querySelector('#view').innerText }; });
    ok(before === 9 && after.weeks === 9 && after.inj.length === 1 && after.inj[0].to === TODAY && after.kept[0]?.to === TODAY, '1. clearing it in the app keeps the record with the day it was cleared, and the streak stands', [before, after.weeks, after.inj, after.kept]);
    ok(!/knee/i.test(after.today), '1. and Today no longer shows it', after.today.slice(0, 300));
    r = await R();
    ok(r && r.strip.length === 8 && r.strip[7] === 'now' && r.strip[4] === 'none' && r.strip.filter(x => x === 'met').length === 6, '1. the strip shows the last seven weeks and this one, the covered week as neither', r && r.strip);
  }

  if (run(2)) {
    // Monday's lift goes up 5 lb every week for 12 weeks: 11 PRs, the first workout none.
    await be(weeks(12, () => true, w => ({ [MON]: same(100 + 5 * (12 - w), 8) })));
    const r = await R(), n = await ev(() => window.__ironlog.IDX().prs.filter(p => p.big).length);
    ok(r && r.prs === 11 && n === 11, '2. the count is the counted PRs, the first workout none', [r && r.prs, n]);
    const prs = of(r && r.earned, 'prs');
    ok(prs.length === 2 && prs.find(e => e.n === 1)?.date === mondayOf(11) && prs.find(e => e.n === 10)?.date === mondayOf(2), '2. "First PR" and "10 PRs", each on the day that PR was made', prs);
    ok(r && r.next.find(x => x.kind === 'prs')?.n === 25 && near(r.next.find(x => x.kind === 'prs').share, 1 / 15), '2. next is 25, counted from the 10 reached', r && r.next);
  }

  if (run(3)) {
    const up = async (sessions, more = {}, ex = 'bench') => { await be(sessions, { mon: ex, ...more }); const r = await R(); return r && of(r.all, 'up', ex); };
    // Up by half inside its first 12 weeks: that is where a lift starts.
    let u = await up(weeks(11, () => true, w => ({ bench: same(100 + 5 * (11 - w), 8) })));
    ok(u && u.length === 0, '3. a lift that goes up 50% inside its first 12 weeks has earned nothing yet', u);
    // Twelve weeks at 100 for 8, then one day at 110, then lighter for good.
    u = await up(weeks(20, () => true, w => ({ bench: same(w >= 9 ? 100 : w === 8 ? 110 : 90, 8) })));
    ok(u && u.length === 1 && u[0].n === 10 && u[0].date === mondayOf(8), '3. 10% over its start, by the same reps: earned that day, once, and kept when the weight comes down', u);
    // Fives for 12 weeks, then lighter sets of 12, whose estimate reads higher: no gain. Then fives 10% heavier.
    u = await up(weeks(20, () => true, w => ({ bench: w >= 9 ? same(150, 5) : w >= 5 ? same(140, 12) : w === 4 ? same(165, 5) : same(150, 5) })));
    ok(u && u.length === 1 && u[0].date === mondayOf(4), '3. more reps at a lighter weight earn nothing; the same reps 10% heavier do', u);
    // A bodyweight lift: weight put on is no gain; weight added to the belt is.
    const bw = (...at) => ({ bodyweights: at.map(([ago, lb], i) => ({ id: 'w' + i, date: day(ago), kg: lb * LB, demo: false })) });
    const pulls = add => weeks(20, () => true, w => ({ pullup: same(w === 4 ? add : 0, 8) }));
    u = await up(pulls(0), bw([150, 180], [50, 200]), 'pullup');
    ok(u && u.length === 0, '3. a pull-up done the same at 20 lb more bodyweight is no gain', u);
    u = await up(pulls(25), bw([150, 180], [50, 200]), 'pullup');
    ok(u && u.length === 1 && u[0].n === 10 && u[0].date === mondayOf(4), '3. 25 lb added at 200 lb bodyweight is 10% and more', u);
    u = await up(pulls(25), {}, 'pullup');
    ok(u && u.length === 0, '3. with no weigh-in a bodyweight lift has no percent', u);
    // In sight: 4% of the way from nothing to 10% does not show before one that is closer; 8% over shows as most of the way.
    await be(weeks(20, () => true, w => ({ bench: same(w >= 9 ? 100 : 108, 8) })), { mon: 'bench' });
    const nx = of((await R() || {}).next, 'up', 'bench')[0];
    ok(nx && nx.n === 10 && near(nx.now, 8) && near(nx.share, 0.8), '3. 8% over its start is most of the way to 10%', nx);
  }

  if (run(4)) {
    const plates = async (sessions, more = {}, ex = 'bench') => { await be(sessions, { mon: ex, ...more }); const r = await R() || {}; return { all: of(r.all, 'plates', ex), earned: of(r.earned, 'plates', ex), next: of(r.next, 'plates', ex)[0], any: of(r.all, 'plates') }; };
    let p = await plates([work(23, { bench: same(135, 5) }), work(16, { bench: [[225, 1]] })]);
    ok(String(p.all.map(e => [e.n, e.date, e.first])) === String([[1, day(23), true], [2, day(16), false]]) && p.earned.length === 1 && p.earned[0].n === 2, '4. 135 lb is a plate a side and 225 two; the lift shows its highest', p);
    const crossed = sid => ev(sid => { const L = window.__ironlog; return L.crossed ? L.crossed(sid).filter(e => e.kind === 'plates').map(e => e.kind + ' ' + e.n) : null; }, sid);
    ok(String(await crossed('s23')) === '' && String(await crossed('s16')) === 'plates 2', '4. what the lift held in its first workout is no crossing; the second workout crossed two', [await crossed('s23'), await crossed('s16')]);
    p = await plates([work(23, { bench: same(125, 5) })]);
    const lighterBar = await plates([work(23, { bench: same(125, 5) })], { lifts: { bench: { barKg: 35 * LB, barU: 'lb' } } });
    ok(p.all.length === 0 && lighterBar.all.length === 1 && lighterBar.all[0].n === 1, '4. 125 lb is a plate a side on a 35 lb bar, and not on a 45 lb one', [p.all, lighterBar.all]);
    p = await plates([work(23, { backSquat: [[100, 5, 'kg']] })], {}, 'backSquat');
    ok(p.all.length === 2 && p.all[1].n === 2, '4. 100 kg, logged in kg, is two 20 kg plates a side', p.all);
    p = await plates([work(23, { bench: same(90, 5) })], { lifts: { bench: { load: 'side' } } });
    ok(p.all.length === 2, '4. on a lift typed per side, 90 lb is two plates', p.all);
    p = await plates([work(23, { smithSquat: same(225, 5), legPress: same(400, 8), cableRow: same(180, 8) })], {}, 'smithSquat');
    ok((await R()) && p.any.length === 0, '4. a Smith machine, a leg press and a cable earn no plates', p.any);
    p = await plates([work(142, { bench: same(135, 5) }), work(16, { bench: same(205, 5) })]);
    ok(p.next && p.next.n === 2 && near(p.next.share, 70 / 90) && near(p.next.load, 225 * LB) && near(p.next.now, 205 * LB), '4. 205 lb on the way from 135 to 225 is 78%', p.next);
    p = await plates([work(142, { bench: same(205, 5) }), work(16, { bench: same(185, 5) })]);
    ok(p.next && near(p.next.share, 50 / 90) && near(p.next.now, 185 * LB), '4. by the heaviest set of the last 12 weeks, not an older best', p.next);
  }

  if (run(5)) {
    const two = [work(30, { bench: same(225, 5) }), work(23, { bench: same(205, 5) })];
    const goal = (g, more = {}) => ({ mon: 'bench', lifts: { bench: { goal: g, goalU: 'lb', ...more } } });
    const stand = () => ev(() => { const L = window.__ironlog, e = L.state.exercises.find(x => x.id === 'bench'), s = L.goalState('bench'); return { goal: e.goal, met: e.goalsMet, hit: s && s.hit, before: s && s.before, r: L.rewards ? { got: L.rewards().all.filter(x => x.kind === 'goal').map(x => [Math.round(x.goal.w / 0.45359237), x.goal.r, x.date]), goals: L.rewards().goals } : null }; });
    const setGoal = async (w, r) => { await ev(() => window.__ironlog.ACT.goalOpen({ dataset: { ex: 'bench' } })); await wait(250); if (w != null) { await P.page.fill('#goalW', String(w)); await P.page.fill('#goalR', String(r)); } await tap('#modal [data-act="goalSave"]'); return text('#toast'); };
    // A goal a set has matched already: set today, it counts from today.
    await be(two, { mon: 'bench' });
    let toast = await setGoal(225, 5), s = await stand();
    ok(/Already done Nov 16/.test(toast || '') && s.goal.on === TODAY && s.hit === null && s.before === day(30) && s.r && s.r.got.length === 0 && s.r.goals.set === 1 && s.r.goals.reached === 0, '5. a goal already done when it is set says so, and earns nothing', [toast, s]);
    await ev(() => window.__ironlog.ACT.liftOpen({ dataset: { ex: 'bench' } })); await wait(300);
    ok(/done Nov 16, before it was set/.test(await text('#view') || ''), '5. the lift says it was done before it was set', (await text('#view') || '').slice(0, 400));
    // Set before the set that matched it: reached that day.
    await be(two, goal({ w: 225 * LB, r: 5, on: day(40) })); s = await stand();
    ok(s.hit === day(30) && String(s.r && s.r.got) === String([[225, 5, day(30)]]) && s.r.goals.reached === 1, '5. a set on or after the day the goal was set reaches it', s);
    // Saved again unchanged, it keeps its day.
    toast = await setGoal(); s = await stand();
    ok(s.goal.on === day(40) && !s.met, '5. saved again unchanged, a goal keeps the day it was set', s);
    // The next goal: the one reached stays earned; removed, too.
    toast = await setGoal(245, 5); s = await stand();
    ok(s.goal.on === TODAY && s.met && s.met.length === 1 && s.met[0].on === day(40) && String(s.r && s.r.got) === String([[225, 5, day(30)]]) && s.hit === null, '5. the next goal keeps the reached one earned', [toast, s]);
    await ev(() => window.__ironlog.ACT.goalOpen({ dataset: { ex: 'bench' } })); await wait(250); await tap('#modal [data-act="goalClear"]'); s = await stand();
    ok(!s.goal && String(s.r && s.r.got) === String([[225, 5, day(30)]]), '5. and so does removing the goal', s);
    const kept = await ev(() => { const L = window.__ironlog; return L.normalize(JSON.parse(JSON.stringify(L.state))).exercises.find(x => x.id === 'bench').goalsMet; });
    ok(kept && kept.length === 1 && kept[0].r === 5 && kept[0].u === 'lb', '5. a reached goal is kept as the log is read again', kept);
    // A goal from before its day was kept: any set reaches it, as it did.
    await be(two, goal({ w: 225 * LB, r: 5 })); s = await stand();
    ok(s.hit === day(30), '5. a goal with no day kept is reached by any set, as before', s);
  }

  if (run(6)) {
    // Four weeks trained to plan, never more than two in a row.
    await be(weeks(8, (w, d) => [8, 6, 5, 3].includes(w) || d < 1));
    let r = await R();
    ok(r && r.title.name === 'Regular' && r.title.weeks === 4 && r.title.next.name === 'Seasoned' && r.title.next.at === 12 && r.streak.best === 2, '6. four weeks trained to plan, not in a row, make "Regular"', r && [r.title, r.streak]);
    ok(of(r && r.all, 'title').length === 1 && of(r.all, 'title')[0].date === fridayOf(3) && of(r.earned, 'title').length === 0, '6. reached with the fourth such week; the title has its own row, not a medal', r && of(r.all, 'title'));
    await be(weeks(3)); r = await R();
    ok(r && r.title.name === null && r.title.next.name === 'Regular', '6. three weeks are none yet', r && r.title);
    // A lifter with something of every kind: three in sight, one of each kind, the closest first.
    await be(weeks(30, () => true, w => ({ bench: same(135 + 5 * Math.floor((30 - w) / 3), 8) })), { mon: 'bench', lifts: { bench: { goal: { w: 225 * LB, r: 5, on: day(20) }, goalU: 'lb' } } });
    r = await R();
    const kinds = (r ? r.next : []).map(x => x.kind);
    ok(r && r.next.length === 3 && new Set(kinds).size === 3 && r.next.every((x, i) => !i || r.next[i - 1].share >= x.share) && r.next.every(x => x.share >= 0 && x.share <= 1), '6. three in sight, one of each kind, the closest first', r && r.next);
    await be(weeks(30)); r = await R();
    ok(r && r.nextStreak && r.nextStreak.n === 52 && near(r.nextStreak.share, 30 / 52), '6. a streak counts from 0 to the next step past its best', r && r.nextStreak);
    ok(r && !r.next.some(x => x.kind === 'streak'), '6. and is not among the rewards in sight, which are results alone', r && r.next);
    // Nothing done toward it yet is not in sight: one workout of a lift far from a plate a side, and no PR yet.
    await be([work(2, { [MON]: same(40, 8) })]); r = await R();
    ok(r && r.next.every(x => x.share > 0) && !r.next.some(x => x.kind === 'prs'), '6. a reward nothing was done toward is not in sight', r && r.next);
    // A lift that loads an open injury has nothing in sight; cleared, it has again.
    const rising = weeks(30, () => true, w => ({ bench: same(135 + 5 * Math.floor((30 - w) / 3), 8) }));
    await be(rising, { mon: 'bench' }); r = await R();
    const benchIn = r ? r.next.filter(x => x.ex === 'bench').length : 0;
    await be(rising, { mon: 'bench', injuries: [{ id: 'i1', m: 'j_shoulder', note: '', date: day(5) }] }); r = await R();
    ok(benchIn > 0 && r && !r.next.some(x => x.ex === 'bench'), '6. a lift that loads an open injury has nothing in sight', [benchIn, r && r.next]);
  }

  if (run(7)) {
    const thirty = weeks(30, () => true, w => ({ bench: same(135 + 5 * Math.floor((30 - w) / 3), 8) }), w => ({ latPulldown: same(120 + 10 * Math.floor((30 - w) / 6), 8) }), w => ({ legPress: same(300 + 20 * Math.floor((30 - w) / 2), 8) }));
    await be(thirty, { mon: 'bench' });
    await tap('.strk'); let h = await text('#view h2');
    ok(/^rewards$/i.test(h || '') && await text('.rwd .big') === '30' && /week streak/.test(await text('.rwd') || ''), '7. Today\'s streak opens Rewards, the streak large', [h, await text('.rwd')]);
    // Results first (V, 2026-12-27): what the lifts earned, what is next for them, then the streak with its own next step.
    const heads = await texts('#view h3.gl');
    ok(String(heads.map(x => x.toUpperCase())) === 'EARNED,NEXT,STREAK,TITLE,SO FAR', '7. in this order: Earned, Next, Streak, Title, So Far', heads);
    const sight = await texts('h3.gl + .gp .ns'), own = await texts('.rwd ~ .gp .ns');
    ok((await texts('.wks i')).length === 8 && sight.length === 3 && !sight.some(x => /Streak/.test(x)), '7. the last weeks as eight cells, and three rewards in sight, none a streak', [await texts('.wks i'), sight]);
    ok(own.length === 1 && /^52-Week Streak 22 weeks to go$/.test(own[0]), "7. the streak's next step is under the streak", own);
    const groups = await ev(() => [...document.querySelectorAll('.bdg')].map(g => [...g.children].map(e => e.innerText.replace(/\s+/g, ' ').trim())));
    ok(groups.length === 2 && groups[0].length >= 5 && !groups[0].some(m => /Streak/.test(m)) && groups[1].length === 4 && groups[1].every(m => /^\d+ \d+-Week Streak \w+ \d+$/.test(m)), "7. what the lifts earned comes first; the streak's medals are with the streak", groups);
    ok(groups[0].some(m => /^\+10% from Your Start Barbell Bench Press, \w+ \d+$/.test(m)) && groups[0].some(m => /^\d+ \d+ PRs \w+ \d+$/.test(m)), '7. each medal with what it is and its day', groups[0]);
    // More than nine: nine first, the rest a tap away.
    const k = w => 30 - w;
    await be(weeks(30, () => true, w => ({ bench: same(135 + 5 * Math.floor(k(w) / 3), 8), ohp: same(65 + 5 * Math.floor(k(w) / 5), 8) }), w => ({ latPulldown: same(120 + 10 * Math.floor(k(w) / 6), 8), cableRow: same(100 + 10 * Math.floor(k(w) / 5), 8) }), w => ({ backSquat: same(185 + 10 * Math.floor(k(w) / 2), 6), legPress: same(300 + 20 * Math.floor(k(w) / 2), 8) })), { mon: 'bench' });
    await tap('.strk');
    const all = await ev(() => window.__ironlog.rewards().earned.filter(e => e.kind !== 'streak').length), first = () => ev(() => document.querySelector('.bdg').children.length);
    ok(all > 9 && await first() === 9 && new RegExp(`Show All ${all}\\b`).test(await text('#view') || ''), '7. nine medals first', [all, await first()]);
    await tap('[data-act="dashMore"][data-k="rewards"]');
    ok(await first() === all, '7. "Show All" shows every one', [all, await first()]);
    const small = await ev(() => [...document.querySelectorAll('#view button')].filter(b => b.offsetParent && (b.getBoundingClientRect().height < 43.5 || b.getBoundingClientRect().width < 43.5)).map(b => b.innerText.slice(0, 30)));
    ok(small.length === 0, '7. everything to tap is 44 px or more', small);
    await P.page.reload(); await wait(700);
    ok(/^rewards$/i.test(await text('#view h2') || ''), '7. a reload opens the same page', await text('#view h2'));
    await tap('.bk'); ok(!!(await text('.strk')) && await ev(() => window.__ironlog.ui.pages.length === 0), '7. "Back" returns to Today');
    await tap('#tabs [data-tab="dash"]'); await tap('#sec-records summary'); await tap('#sec-records [data-act="rewardsOpen"]');
    ok(/^rewards$/i.test(await text('#view h2') || ''), '7. Stats\' Records open it too', await text('#view h2'));
    await tap('.bdg button'); h = await text('#view h2');
    const earnedOnLift = await ev(() => { const L = window.__ironlog; L.ui.folds = { ...(L.ui.folds || {}) }; const d = document.querySelector('details[data-sk="lift:records"]'); if (d) d.open = true; return d ? d.innerText.replace(/\s+/g, ' ') : null; });
    ok(/Bench Press|Lat Pulldown|Leg Press|Back Squat|Cable Row|Overhead Press/i.test(h || '') && /Earned/i.test(earnedOnLift || ''), '7. a lift\'s medal opens the lift, whose Records list what it earned', [h, (earnedOnLift || '').slice(-300)]);
    // A first week: words, never a large 0.
    await be([work(2, { [MON]: same(100, 8) })]);
    await tap('.strk');
    ok(await text('.rwd .big') === null && /First week/.test(await text('.rwd') || '') && !/\b0 weeks/.test(await text('#view') || ''), '7. a first week has no large 0, and no "0 weeks"', await text('#view'));
    // The recap: the row to Rewards names what is next, or what the workout earned.
    await be(weeks(2));
    await ev(() => window.__ironlog.ACT.startSession({ dataset: { day: '2' } })); await wait(300);
    await tap('.sg [data-act="sDone"]'); await tap('[data-act="finish"]');
    if (await ev(() => window.__ironlog.ui.modal && window.__ironlog.ui.modal.kind) === 'finish') await tap('#modal [data-act="finSave"]');
    const recap = await text('#modal');
    ok(/Rewards .+ is next/.test(recap || ''), '7. the recap has the way to Rewards, with what is next', (recap || '').slice(0, 500));
    await tap('#modal [data-act="rewardsOpen"]');
    ok(/^rewards$/i.test(await text('#view h2') || '') && await ev(() => !window.__ironlog.ui.modal), '7. and it opens the page', await text('#view h2'));
    if (P.errors.length) ok(false, '7. no page errors', P.errors);
    // The smallest phone: nothing wider than the screen.
    const Q = await open(FILE, { w: 320, h: 640, touch: true, clock: TODAY + 'T10:00:00' });
    await Q.page.evaluate(([sessions, MON]) => {
      const L = window.__ironlog, st = L.state;
      Object.assign(st.settings, { onboarded: true, unit: 'lb', rirMode: 'off' });
      const it = exId => ({ uid: 'u' + exId, exId, sets: 3, repMin: 8, repMax: 10, rir: 2, rest: 180, ss: null });
      const lifts = { 0: ['A', ['bench']], 2: ['B', ['latPulldown']], 4: ['C', ['legPress']] };
      const days = [0, 1, 2, 3, 4, 5, 6].map(i => (lifts[i] ? { id: 'd' + i, name: lifts[i][0], rest: false, items: lifts[i][1].map(it) } : { id: 'd' + i, name: 'Rest', rest: true, items: [] }));
      Object.assign(st, { routines: [{ id: 'R', name: 'Three Days', schedule: 'weekly', days }], activeRoutineId: 'R', sessions, draft: null });
      L.state = L.normalize(st); L.invalidate(); L.render(); if (L.ACT.rewardsOpen) L.ACT.rewardsOpen({ dataset: {} });
    }, [thirty, MON]);
    await wait(400);
    const wide = await Q.page.evaluate(() => ({ h: document.querySelector('#view h2')?.innerText, w: document.documentElement.scrollWidth, over: [...document.querySelectorAll('#view *')].filter(e => e.getBoundingClientRect().right > 320.5).length }));
    ok(/rewards/i.test(wide.h || '') && wide.w <= 320 && wide.over === 0, '7. at 320 px nothing is wider than the phone', wide);
    await Q.browser.close();
  }

  if (run(8)) {
    const lv = () => ev(() => [window.__ironlog.levelNeeded(), window.__ironlog.rowsLevel]);
    await be(weeks(2));
    const plain = await lv();
    await be(weeks(2), { lifts: { bench: { goal: { w: 100, r: 5 } } } });
    const old = await lv();
    await be(weeks(2), { lifts: { bench: { goal: { w: 100, r: 5, on: day(3) } } } });
    const dated = await lv();
    await be(weeks(2), { injuries: [{ id: 'i1', m: 'j_knee', note: '', date: day(30), to: day(10) }] });
    const healed = await lv();
    await be(weeks(2), { injuries: [{ id: 'i1', m: 'j_knee', note: '', date: day(30) }] });
    const hurt = await lv();
    ok(plain[1] === 7 && plain[0] < 7 && old[0] === plain[0] && hurt[0] === plain[0] && dated[0] === 7 && healed[0] === 7, '8. the account asks other phones to update once a goal has its day or an injury is cleared, and not before', { plain, old, dated, healed, hurt });
  }

  await P.browser.close();
  console.log(fails.length ? `\n${fails.length} FAILED` : '\nALL PASS');
  process.exit(fails.length ? 1 : 0);
})();
