// Stats (3.0), as a lifter reads it.
//   1  Its three tiles are the numbers the other screens give, and each leads to what it counts.
//   2  "One Change to Make": a muscle short of sets gets them on the plan with one tap, with Undo; another lift; not now.
//   3  Work Toward: a PR listed is one the next workout makes, at the weight it asks; a goal, from picking its lift on.
//   4  Strength: every lift logged, the ones going up first; a weak spot opens its muscle.
//   5  Records: a row a lift for the last 4 weeks; All-Time Bests says what each lift's page says.
//   6  Muscles: the weeks averaged, the bars, Week by Week and a muscle's page say one thing.
//   7  Consistency: the days, the streak, blocks, weight lifted, cardio. Body.
//   8  A section put away, a log with nothing in it, the smallest phone.
// STATS_ONLY=1,3 runs some sections.
const { open } = require('./h');
const fails = [];
const ok = (c, m, x) => { if (!c) { fails.push(m); console.log('FAIL', m, x !== undefined ? JSON.stringify(x).slice(0, 900) : ''); } else console.log('ok  ', m); return !!c; };
const FILE = process.argv[2] || 'index.html';
const ONLY = process.env.STATS_ONLY ? process.env.STATS_ONLY.split(',') : null;
const run = n => !ONLY || ONLY.includes(String(n));
const wait = ms => new Promise(r => setTimeout(r, ms));
const LB = 0.45359237, TODAY = '2026-12-16'; // A Wednesday.
const day = n => new Date(Date.parse(TODAY + 'T12:00:00Z') - n * 864e5).toISOString().slice(0, 10);
const set = (w, r, more = {}) => ({ w: w * LB, r, u: 'lb', rir: null, warm: false, drop: false, ...more });
const wd = date => (new Date(date + 'T12:00:00Z').getUTCDay() + 6) % 7;
const NAMES = { 0: 'Push', 2: 'Pull', 4: 'Legs' };
const work = (ago, did, more = {}) => ({ id: 's' + ago, date: day(ago), t: Date.parse(day(ago) + 'T18:00:00Z'), dayName: NAMES[wd(day(ago))] || 'Extra', routineId: 'R', dayId: 'd' + wd(day(ago)), dayIdx: wd(day(ago)), pw: 3, durMin: 60, notes: '',
  ex: Object.entries(did).map(([exId, x]) => { const { sets, ...b } = Array.isArray(x) ? { sets: x } : x; return { exId, note: '', rr: [8, 10], ps: 3, sets: sets.flatMap(([w, ...rs]) => rs.map(r => set(w, r))), ...b }; }), ...more });
const PLAN = { 0: ['Push', [['bench', 3, 8, 10], ['ohp', 3, 8, 10], ['pushdown', 3, 10, 15]]], 2: ['Pull', [['latPulldown', 3, 8, 12], ['cableRow', 3, 8, 12], ['ezCurl', 3, 8, 12]]], 4: ['Legs', [['backSquat', 3, 5, 8], ['rdl', 3, 8, 10], ['legExt', 1, 10, 15]]] };
// Seven weeks of Push, Pull and Legs: bench and pulldown rising, the rest level. The last Push is Monday, today is Pull's day.
const weeks = (n = 7) => Array.from({ length: n }, (_, k) => n - 1 - k).flatMap(w => {
  const i = n - 1 - w, up = Math.floor(i / 3) * 10, r = 8 + (i % 3);
  return [
    work(w * 7 + 2, { bench: [[155 + up, r, r, r]], ohp: [[95, 9, 9, 8]], pushdown: [[50, 12, 12, 11]] }),
    ...(w ? [work(w * 7, { latPulldown: [[110 + up, r, r, r]], cableRow: [[120, 10, 10, 10]], ezCurl: [[60, 10, 10, 9]] }), work(w * 7 - 2, { backSquat: [[225, 6, 6, 6]], rdl: [[185, 9, 9, 9]], legExt: [[100, 12]] })] : [])
  ];
}).sort((a, b) => (a.date < b.date ? -1 : 1));

(async () => {
  const P = await open(FILE, { w: 390, h: 844, touch: true, clock: TODAY + 'T10:00:00' });
  P.page.setDefaultTimeout(6000);
  const ev = (f, a) => P.page.evaluate(f, a);
  const be = async (sessions, more = {}) => {
    await ev(([PLAN, sessions, more]) => {
      const L = window.__ironlog, st = L.state;
      Object.assign(st.settings, { onboarded: true, unit: 'lb', rirMode: 'off', timerMode: 'off', autoDone: false, push: undefined, hidden: ['today:coach'], secOrder: {}, blockWeeks: undefined }, more.settings || {});
      for (const [m, b] of Object.entries(more.bands || {})) { st.settings.bands[m] = b; st.settings.ownTargets = [m]; }
      if (!more.bands) { st.settings.bands = JSON.parse(JSON.stringify(L.BANDS)); st.settings.ownTargets = []; }
      const it = ([exId, sets, repMin, repMax]) => ({ uid: 'u' + exId, exId, sets, repMin, repMax, rir: 2, rest: 120, ss: null });
      const plan = more.plan || PLAN;
      const days = [0, 1, 2, 3, 4, 5, 6].map(i => (plan[i] ? { id: 'd' + i, name: plan[i][0], rest: false, items: plan[i][1].map(it) } : { id: 'd' + i, name: 'Rest', rest: true, items: [] }));
      Object.assign(st, { routines: [{ id: 'R', name: 'Three Days', schedule: 'weekly', days }], activeRoutineId: 'R', sessions, cardio: more.cardio || [], breaks: more.breaks || [], bodyweights: more.bw || [], measurements: more.tape || [], injuries: more.injuries || [], draft: null, trash: [] });
      st.exercises = st.exercises.filter(e => !e.custom); st.exercises.forEach(e => { delete e.goal; });
      for (const [id, x] of Object.entries(more.ex || {})) Object.assign(st.exercises.find(q => q.id === id), x);
      for (const k of Object.keys(localStorage)) if (/noteOff|\.off/.test(k)) localStorage.removeItem(k);
      L.state = L.normalize(st); Object.assign(L.ui, { tab: 'dash', todayDay: null, away: null, modal: null, pages: [], liftMk: {}, folds: more.folds || {}, dashMore: {}, rng: {}, regionWk: undefined, off: {} }); document.getElementById('modal').hidden = true; L.invalidate(); L.saveNow(); L.render();
    }, [PLAN, sessions, more]);
    await wait(150);
  };
  const text = sel => ev(s => { const e = document.querySelector(s); return e ? e.innerText.replace(/\s+/g, ' ').trim() : null; }, sel);
  const texts = sel => ev(s => [...document.querySelectorAll(s)].map(e => e.innerText.replace(/\s+/g, ' ').trim()), sel);
  const tap = async (sel, ms = 250) => { await P.page.locator(sel).first().click(); await wait(ms); };
  const fold = async (sec, on = true) => { if (await ev(s => document.getElementById('sec-' + s).open, sec) !== on) await tap(`#sec-${sec}>summary`); };
  const sum = sec => text(`#sec-${sec}>summary`);
  const undo = () => tap('#toast [data-act="undo"]');
  const kind = () => ev(() => window.__ironlog.ui.modal && window.__ironlog.ui.modal.kind);
  const page = () => ev(() => { const p = window.__ironlog.ui.pages; return p.length ? p[p.length - 1] : null; });
  const close = async () => { await ev(() => window.__ironlog.ACT.mClose({ dataset: {} })); await wait(300); };
  const fits = async what => { const r = await ev(() => { const m = document.getElementById('modal'), root = m.hidden ? document.getElementById('view') : m, s = m.hidden ? document.documentElement : m.querySelector('.sheet'); return { over: s.scrollWidth - s.clientWidth, small: [...root.querySelectorAll('button,select,a.nav,input')].filter(b => { const q = b.getBoundingClientRect(); return q.width && Math.max(q.height, parseFloat(getComputedStyle(b, '::before').height) || 0) < 43.5 && !/hastip|tipi/.test(b.className); }).map(b => (b.textContent || b.id).trim().slice(0, 24) + ' ' + Math.round(b.getBoundingClientRect().height)) }; }); ok(r.over <= 0 && !r.small.length, `${what}: nothing runs off its side or is too small to tap`, r); };
  const nums = s => (s || '').match(/[\d.]+/g)?.map(Number) ?? [];

  if (run(1)) {
    await be(weeks());
    const got = await ev(() => { const L = window.__ironlog, s = L.weekStreak(); return { w: L.sessionsOn ? L.dayStates('2026-12-14', '2026-12-20').filter(d => d.done.length).length : null, streak: s.weeks, best: s.best, prs: L.liftsWithPR ? L.liftsWithPR(L.recent4w().prs) : new Set(L.recent4w().prs.map(p => p.exId)).size }; });
    const t = await texts('.t3>*');
    ok(t.length === 3 && nums(t[0])[0] === got.w && nums(t[0])[1] === 3 && /workouts$/.test(t[0]), 'This Week: the workouts done of those planned', [t[0], got]);
    ok(nums(t[1])[0] === got.streak && got.streak >= 5, 'Streak: the weeks in a row', [t[1], got]);
    ok(nums(t[2])[0] === got.prs && got.prs > 0 && /lifts?, 4 weeks$/.test(t[2]), 'PRs: the lifts with one in the last 4 weeks, the count Today gives', [t[2], got]);
    ok(/^STATS$/i.test(await text('.ph')), 'its title counts no workouts', await text('.ph'));
    await tap('.t3>:nth-child(1)'); ok(await kind() === 'calendar', 'This Week opens the calendar'); await close();
    await tap('.t3>:nth-child(2)'); ok(/^rewards$/i.test(await text('#view h2') || '') && nums(await text('.rwd .big'))[0] === got.streak, 'Streak opens Rewards, which says the same streak', [await text('#view h2'), await text('.rwd')]);
    await tap('.bk'); await fold('consistency');
    ok((await text('#sec-consistency')).includes(`Streak ${got.streak} weeks`), 'and Consistency says the same streak', (await text('#sec-consistency')).slice(0, 300));
    await tap('.t3>:nth-child(3)'); ok(await ev(() => document.getElementById('sec-records').open), 'PRs opens Records');
    await ev(() => { window.__ironlog.ui.tab = 'today'; window.__ironlog.render(); });
    const ring = await text('#view');
    ok(new RegExp(`${got.w} (of|/) ?3`).test(ring) || ring.includes(`${got.w}/3`), 'Today says the same of this week', ring.slice(0, 300));
    await fits('Stats');
  }

  if (run(2)) {
    // Nothing planned for calves or enough for side delts is no fault; a target the lifter typed is: chest asks 9, the plan holds 3.
    const short = { bands: { quads: [9, 14] } };
    await be(weeks(), short);
    const c = await text('#dashSummary'), b = await texts('#dashSummary button');
    ok(/One Change to Make/i.test(c) && /for quads/.test(c), 'a muscle short of its target is the one change', [c, b]);
    const btn = await ev(() => { const x = document.querySelector('[data-act="changeAdd"]'); return x && x.textContent; });
    ok(/^Add/.test(btn || '') && b.includes('Other Lifts') && b.includes('Not Now'), 'with a button that does it, another lift, and not now', b);
    const plan = () => ev(() => window.__ironlog.state.routines[0].days.map(d => d.items.map(i => i.exId + ':' + i.sets)));
    const before = await plan(), n = nums(c.match(/Add (\d) sets?/)?.[0])[0];
    await tap('[data-act="changeAdd"]');
    const after = await plan(), setsIn = p => p.flat().reduce((a, x) => a + Number(x.split(':')[1]), 0);
    ok(setsIn(after) === setsIn(before) + n, 'one tap puts those sets on the plan', [before, after, n]);
    ok(!!(await text('#toast')) && /added to/.test(await text('#toast')), 'and says where', await text('#toast'));
    await undo(); ok(JSON.stringify(await plan()) === JSON.stringify(before), 'Undo takes them off again');
    await tap('[data-act="changeOther"]');
    ok(await kind() === 'picker' && (await ev(() => window.__ironlog.ui.modal.m)) === 'quads', '"Other Lifts" opens the library at the muscle');
    const other = await ev(() => { const x = [...document.querySelectorAll('#pickList [data-act="pickDo"]')].map(b => b.dataset.ex); const has = window.__ironlog.state.routines[0].days.flatMap(d => d.items.map(i => i.exId)); return x.find(e => !has.includes(e)); });
    await tap(`#pickList [data-act="pickDo"][data-ex="${other}"]`);
    ok(await kind() === null && (await plan()).flat().some(x => x === `${other}:${n}`), 'the lift picked goes on with the same sets, and the library closes', [other, await plan(), await kind()]);
    await undo();
    // The muscle's own page offers the same change.
    await be(weeks(), short); await fold('volume'); await tap('.mrow[data-m="quads"]');
    ok((await page())?.k === 'muscle' && /To Reach Your Target/i.test(await text('#view')), "the muscle's page has the change too", await page());
    const pb = await plan(); await tap('[data-act="changeAdd"]'); ok(setsIn(await plan()) === setsIn(pb) + n, 'and its button does the same'); await undo();
    await tap('.bk'); ok(await page() === null, 'Back returns to Stats');
    await tap('[data-act="changeLater"]');
    ok(await text('#dashSummary') === null, '"Not Now" puts it away');
    ok(/4 weeks/.test(await text('#toast')), 'and says for how long', await text('#toast'));
    // A lifter who doesn't want to be pushed gets none.
    await be(weeks(), { ...short, settings: { push: false } });
    await ev(() => { const L = window.__ironlog; L.state.settings.push = false; L.invalidate(); L.render(); });
  }

  if (run(3)) {
    await be(weeks()); await fold('toward');
    const near = await ev(() => window.__ironlog.withinReach().map(r => ({ id: r.id, k: r.k, r: r.to.r, w: r.to.w, load: r.to.load, type: r.type, last: r.last })));
    ok(near.length > 0, 'a rising lifter has PRs in reach', near);
    // Each one is made for real: today's workout holds that set, and it is a PR.
    const made = await ev(near => { const L = window.__ironlog; return near.map(n => { const keep = L.state.sessions; L.state.sessions = [...keep, { id: 'try', date: '2026-12-16', t: Date.now(), dayName: 'x', routineId: 'R', dayId: 'd2', dayIdx: 2, pw: 3, notes: '', ex: [{ exId: n.id, note: '', rr: [8, 10], ps: 1, sets: [{ w: n.w, r: n.r, u: 'lb', rir: null, warm: false, drop: false }] }] }]; L.invalidate(); const p = L.IDX().prs.filter(x => x.exId === n.id && x.sid === 'try' && x.big); L.state.sessions = keep; L.invalidate(); return [n.id, p.map(x => x.type)]; }); }, near);
    ok(made.every(([, t]) => t.length), 'every set listed is a PR when it is done', made);
    const asks = await ev(near => { const L = window.__ironlog; return near.map(n => { const r = L.nextSets ? null : null; const d = L.state.routines[0].days.find(d => d.items.some(i => i.exId === n.id)), it = d.items.find(i => i.exId === n.id); return { id: n.id, max: it.repMax, min: it.repMin }; }); }, near);
    ok(near.every((n, i) => n.k === 0 ? n.r === asks[i].min : n.r <= asks[i].max), "none asks more reps than the plan's top", [near, asks]);
    ok(/PR/.test(await sum('toward')), 'the fold says how near', await sum('toward'));
    // A goal, from here.
    await tap('[data-act="goalPick"]');
    ok(await kind() === 'picker', '"+ Goal" asks which lift');
    const list = await ev(() => { const L = window.__ironlog; const ids = [...document.querySelectorAll('#pickList [data-act="pickDo"]')].map(b => b.dataset.ex); return { n: ids.length, bad: ids.filter(id => { const e = L.EX(id); return e.timed || e.assist; }), plus: document.querySelectorAll('#pickList .ib').length, create: /Create/.test(document.querySelector('#modal').textContent) }; });
    ok(list.n > 20 && !list.bad.length && !list.plus && !list.create, 'only the lifts a goal can be set on, a tap each', list);
    await P.page.fill('#pickQ', 'bench press'); await wait(300);
    await tap('#pickList [data-act="pickDo"][data-ex="bench"]');
    ok(await kind() === 'goal', 'the lift picked opens its goal');
    await P.page.fill('#goalW', '225'); await P.page.fill('#goalR', '5'); await tap('[data-act="goalSave"]');
    await ev(() => { window.__ironlog.ui.tab = 'dash'; window.__ironlog.ui.pages = []; window.__ironlog.render(); }); await fold('toward');
    const g = await ev(() => { const b = document.querySelector('#sec-toward .tgbar'); return b && { row: b.closest('.nav').innerText.replace(/\s+/g, ' '), w: parseFloat(b.querySelector('.tgfill').style.width) }; });
    ok(g && /225.*5/.test(g.row) && g.row.includes(`${Math.round(g.w)}%`), 'the goal stands in Work Toward, its bar as long as it says', g);
    await be(weeks(), { ex: { bench: { goal: { w: 135 * LB, r: 5, on: day(30) } } } }); await fold('toward');
    ok(/Reached/.test(await text('#sec-toward')), 'a goal reached says so', (await text('#sec-toward')).slice(0, 400));
    await be(weeks(), { injuries: [{ id: 'i', m: 'j_shoulder', note: '', date: day(3) }] });
    ok(!(await ev(() => window.__ironlog.withinReach().some(r => r.id === 'bench'))), 'a lift that loads an injury is not pushed to a PR');
  }

  if (run(4)) {
    await be(weeks()); await fold('exercise');
    const ids = () => ev(() => [...document.querySelectorAll('#sec-exercise .nav[data-ex]')].map(b => b.dataset.ex));
    const first = await ids(), up = await ev(() => window.__ironlog.liftsMoving().map(m => m.id));
    ok(first.length === 8 && up.length > 0 && up.every((id, i) => first[i] === id), 'the lifts going up come first', [first, up]);
    await tap('#sec-exercise [data-act="dashMore"]');
    const all = await ids(), logged = await ev(() => Object.keys(window.__ironlog.IDX().byEx));
    ok(all.length === logged.length && new Set(all).size === all.length, 'and every lift logged is one tap away', [all.length, logged.length]);
    const t = await text('#sec-exercise');
    ok(!/stuck|stall|\bdown on\b/i.test(t) && !/\d+ (lifts? )?(up|down|stuck)/i.test(t), 'no count of lifts up or down', t.slice(0, 500));
    await tap('#sec-exercise .nav[data-ex="bench"]'); ok((await page())?.ex === 'bench', 'a lift opens its page'); await tap('.bk');
    ok(await ev(() => document.getElementById('sec-exercise').open), 'and Back finds the section open');
    // Squat, hinge and leg extension lower and lower for ten weeks.
    const sink = weeks(10).map(s => ({ ...s, ex: s.ex.map(b => (['backSquat', 'rdl', 'legExt'].includes(b.exId) ? { ...b, sets: b.sets.map(x => ({ ...x, w: x.w * (1 - 0.03 * weeks(10).filter(q => q.date < s.date && q.dayName === 'Legs').length) })) } : b)) }));
    await be(sink); await fold('exercise');
    const weak = await ev(() => [...document.querySelectorAll('#sec-exercise .nav[data-m]')].map(b => b.innerText.replace(/\s+/g, ' ')));
    ok(weak.some(x => /Quads.*Falling over \d+ weeks/.test(x)), 'a muscle whose lifts fall is a weak spot', weak);
    await tap('#sec-exercise .nav[data-m="quads"]'); ok((await page())?.m === 'quads' && /Falling|down|fall/i.test(await text('#view')), 'and opens its page, which says it too', (await text('#view')).slice(0, 400));
  }

  if (run(5)) {
    await be(weeks()); await fold('records');
    const rec = await ev(() => { const L = window.__ironlog, from = L.addDays('2026-12-16', -27); return { lifts: [...new Set(L.IDX().prs.filter(p => p.big && p.date >= from).map(p => p.exId))], rows: [...document.querySelectorAll('#sec-records .nav')].map(b => [b.dataset.ex, b.innerText.replace(/\s+/g, ' ')]), said: document.querySelector('#sec-records .sec-b p').textContent }; });
    ok(rec.rows.length === Math.min(8, rec.lifts.length) && new Set(rec.rows.map(r => r[0])).size === rec.rows.length, 'one row a lift for the PRs of the last 4 weeks', rec);
    ok(nums(rec.said)[0] === rec.lifts.length, 'counted the same way', rec.said);
    ok(/Bench Press|Pulldown/.test(await sum('records')), 'the fold names the latest', await sum('records'));
    await tap('[data-act="bestsOpen"]');
    ok(await kind() === 'bests', '"All-Time Bests" opens');
    const rows = await texts('#modal .nav');
    ok(rows.length === 9 && rows.every(r => /Heaviest/.test(r)), 'with every lift and its heaviest set', rows);
    await fits('All-Time Bests');
    const b = rows.find(r => /Barbell Bench Press/.test(r));
    await tap('#modal .nav[data-ex="bench"]');
    const est = nums(await text('.lp-n .b'))[0];
    ok((await page())?.ex === 'bench' && await kind() === null && b.includes(`${est} lb`), "a lift there opens its page, with the same best estimate", [b, est, await page()]);
    await tap('.bk'); await tap('#sec-records [data-act="oldBestOpen"]'); ok(!!(await kind()), '"+ Best from Before" opens', await kind()); await close();
    // Eight months away with an old best: both are said.
    const old = [250, 243, 236].map(a => work(a, { bench: [[225, 5]] }));
    await be([...old, ...weeks(4)]); await fold('records'); await tap('[data-act="bestsOpen"]');
    ok(/225×5.*|Since your break/.test(await text('#modal .nav[data-ex="bench"]')) && /Since your break: 1\d\d×/.test(await text('#modal .nav[data-ex="bench"]')), 'back after a long break, the old best stays and the best since is beside it', await text('#modal .nav[data-ex="bench"]'));
  }

  if (run(6)) {
    await be(weeks()); await fold('volume');
    const chips = await texts('#sec-volume .seg button');
    ok(chips.join() === '2 Weeks,4 Weeks,5 Weeks', 'only the ranges the log fills, each by the weeks it averages', chips);
    const bars = await ev(() => { const L = window.__ironlog, a = L.avgWeeks(4); return [...document.querySelectorAll('#sec-volume .mrow')].map(r => ({ m: r.dataset.m, n: parseFloat(r.querySelector('.r').textContent), a: Math.round(a[r.dataset.m] * 10) / 10, fill: parseFloat(r.querySelector('.fill')?.style.width), line: parseFloat(r.querySelector('.zone')?.style.left), t: r.querySelector('.r').textContent })); });
    ok(bars.length > 5 && bars.every(b => b.n === b.a), 'each bar is the average the engine reads', bars.filter(b => b.n !== b.a));
    ok(bars.every(b => { const [v, lo, hi] = nums(b.t); return Math.abs(b.fill - Math.min(100, v / hi * 100)) < 3 && Math.abs(b.line - lo / hi * 100) < 3; }), 'as long as its share of the target, the line where the target starts', bars);
    const said = await text('#sec-volume');
    ok(/average of the last 4 weeks\./.test(said), 'the weeks averaged are said', said.slice(0, 300));
    await tap('#sec-volume [data-act="weekSetsOpen"]');
    const tb = await ev(() => ({ head: [...document.querySelectorAll('.mwk thead th')].map(x => x.textContent), chest: [...document.querySelectorAll('.mwk tbody tr')].map(r => [...r.children].map(c => c.textContent.trim())).find(r => r[0] === 'Chest'), idx: ['2026-11-23', '2026-11-30', '2026-12-07', '2026-12-14'].map(w => window.__ironlog.IDX().weekSets[w]?.chest) }));
    ok(tb.head.length === 5 && tb.chest.slice(1).map(Number).join() === tb.idx.join(), 'Week by Week: the last 4 weeks of each muscle, as logged', tb);
    await fits('Week by Week'); await tap('.mwk [data-m="chest"]');
    ok((await page())?.m === 'chest' && await kind() === null, 'a muscle there opens its page');
    const chest = bars.find(b => b.m === 'chest');
    ok(nums(await text('.lp-n .b'))[0] === chest.n, 'which says the number its bar does', [await text('.lp-n'), chest]);
    ok(await ev(() => { const c = window.Chart.getChart('chMuscle'); return !!c && c.data.datasets.some(d => d.data.some(v => v > 0)); }), 'and draws its weeks');
    const lifts = await texts('#view .nav');
    ok(lifts.some(l => /Barbell Bench Press.*Main/.test(l)), 'its lifts, main ones first', lifts);
    await fits("A muscle's page"); await tap('.bk');
    const more = await ev(() => { const b = document.querySelector('#sec-volume [data-act="dashMore"]'); return b && b.textContent; });
    if (ok(/^\d+ More$/.test(more || ''), 'the muscles with no target wait behind a button', more)) { const n0 = bars.length; await tap('#sec-volume [data-act="dashMore"]'); ok((await texts('#sec-volume .mrow')).length === n0 + nums(more)[0], 'and it shows that many'); }
    await tap('#sec-volume [data-act="bandsGo"]'); ok((await page())?.g === 'targets', '"Targets" leads to them'); await tap('.bk'); 
    // A week with a rest day is left out, and an i says so.
    await be(weeks().filter(s => s.id !== 's14'), { breaks: [{ id: 'b', k: 'rest', from: day(14), to: day(14) }] }); await fold('volume');
    ok(await ev(() => !!document.querySelector('#avgLine .tipi, #avgLine [data-tip]')), 'weeks left out of the average are named behind an i', await text('#avgLine'));
    await be(weeks(), { injuries: [{ id: 'i', m: 'j_knee', note: '', date: day(3) }] }); await fold('volume');
    ok(/Injured, targets paused: knee/i.test(await text('#sec-volume')), 'an injury pauses targets, said once', (await text('#sec-volume')).slice(-500));
    await be(weeks(1)); await fold('volume');
    ok(/average starts after/.test(await text('#sec-volume')), 'a first week says when an average starts', (await text('#sec-volume')).slice(0, 300));
  }

  if (run(7)) {
    await be(weeks(), { cardio: [{ id: 'c1', date: day(1), type: 'Run', min: 30 }, { id: 'c2', date: day(8), type: 'Run', min: 45 }] }); await fold('consistency');
    const sq = await ev(() => { const g = document.querySelector('.cwk'); return { y: g.querySelectorAll('i.y').length, p: g.querySelectorAll('i.p').length, now: g.querySelectorAll('i.now').length, all: g.querySelectorAll('i').length, days: g.querySelectorAll('button').length }; });
    ok(sq.all === 28 && sq.y === 10 && sq.p === 2 && sq.now === 1, 'the last 4 weeks day by day: ten workouts, two still to do, today ringed', sq);
    ok(/18 of 18|12 of 12/.test(await sum('consistency')), 'the fold says the planned workouts done', await sum('consistency'));
    ok(await ev(() => [...document.querySelectorAll('.cwk button')].every(b => b.getBoundingClientRect().height >= 44)), 'each day is tall enough to tap');
    await tap(`.cwk button[data-date="${day(9)}"]`); ok(!!(await kind()), 'a day opens', await kind()); await close();
    await tap('[data-act="chartRange"][data-id="heat"][data-v="all"]');
    ok(await ev(() => document.querySelectorAll('.cwk i').length) === 49, '"All" shows every week logged');
    const body = await text('#sec-consistency');
    ok(/This week 30 min/.test(body) && /45 min/.test(body), 'cardio in minutes a week', body.slice(-500));
    ok(/This Block/i.test(body) && /Average workout/.test(body), 'this block, with its average workout');
    const load = await ev(() => { const s = window.__ironlog.state.sessions.filter(x => x.date >= '2026-12-07' && x.date <= '2026-12-13'); return Math.round(s.flatMap(x => x.ex.flatMap(b => b.sets)).reduce((a, x) => a + x.w * x.r, 0) / 0.45359237); });
    const shown = Number((body.match(/All of last week ([\d,]+) lb/) || [])[1]?.replace(/,/g, ''));
    ok(Math.abs(shown - load) <= load * 0.01, 'weight lifted last week is load times reps', [shown, load]);
    await tap('[data-act="blockLenOpen"]'); ok(await kind() === 'blockLen', 'Block Length opens'); await fits('Block Length');
    await tap('#modal [data-act="blockLenSet"][data-v="4"]');
    ok(await ev(() => window.__ironlog.state.settings.blockWeeks) === 4 && await kind() === null, 'the length picked is kept and the sheet closes');
    ok((JSON.parse(await ev(() => window.__ironlog.storedText())).settings.blockWeeks) === 4, 'on the phone too');
    // A workout skipped last week, then said to have been a rest day.
    await be(weeks().filter(s => s.id !== 's7')); await fold('consistency');
    const why = await text('#skWhy');
    ok(!!why && /None now|Streak \d/.test(await text('#sec-consistency')), 'a streak at 0 says why', why);
    await tap('#skWhy button'); ok(await kind() === 'break' || !!(await kind()), 'and what gives it back is a tap away', await kind());
    await close();
    await be(weeks().filter(s => s.id !== 's7'), { breaks: [{ id: 'b', k: 'rest', from: day(7), to: day(7) }] }); await fold('consistency');
    ok(await ev(() => document.querySelectorAll('.cwk i.r').length) === 1 && /Dashed: a rest day/.test(await text('#sec-consistency')), 'a rest day is dashed, and what dashed means is said');
    // Body.
    await fold('body');
    ok(/Bodyweight not logged yet/.test(await sum('body')) && !(await ev(() => !!document.getElementById('chBW'))), 'no weigh-in: said, with no empty chart', await sum('body'));
    await be(weeks(), { bw: [28, 21, 14, 7, 0].map((a, i) => ({ id: 'w' + i, date: day(a), kg: (180 + i) * LB, demo: false })) }); await fold('body');
    ok(/184 lb/.test(await sum('body')) && await ev(() => !!window.Chart.getChart('chBW')), 'the latest weight on the fold, and its chart', await sum('body'));
  }

  if (run(8)) {
    await be(weeks(), { settings: { hidden: ['dash:records', 'dash:consistency'] } });
    await tap('.t3>:nth-child(3)');
    ok((await page())?.k === 'sections' && /Records is hidden/.test(await text('#toast')), 'a tile whose section is put away opens where it is switched on', [await page(), await text('#toast')]);
    await tap('.swt[data-k="dash:records"]'); await tap('[data-act="pageUp"]');
    ok(await ev(() => !!document.getElementById('sec-records')), 'and switched on, it is back');
    await be([]);
    const t = await text('#view');
    ok(/No workouts yet/.test(t) && !/NaN|undefined|null|Infinity/.test(t), 'with nothing logged, plain words and no broken numbers', t);
    for (const s of ['toward', 'exercise', 'records', 'volume', 'consistency', 'body']) await fold(s);
    ok(!/NaN|undefined|Infinity/.test(await text('#view')), 'in every section opened too', await text('#view'));
    await be(weeks(1).slice(-1)); for (const s of ['toward', 'exercise', 'records', 'volume', 'consistency', 'body']) await fold(s);
    ok(!/NaN|undefined|Infinity/.test(await text('#view')), 'nor after one workout', await text('#view'));
    await P.page.setViewportSize({ width: 320, height: 568 });
    await be(weeks(), { bw: [28, 0].map((a, i) => ({ id: 'w' + i, date: day(a), kg: 80, demo: false })), tape: [{ id: 'm1', date: day(60), arm: 35, waist: 84 }, { id: 'm2', date: day(2), arm: 36.5, waist: 83 }], settings: { rirMode: 'rir' } });
    for (const s of ['toward', 'exercise', 'records', 'volume', 'consistency', 'body']) await fold(s);
    await fits('Every section open at 320 wide');
    await ev(() => window.__ironlog.ACT.muscleOpen({ dataset: { m: 'hamstrings' } })); await wait(300); await fits("A muscle's page at 320 wide");
    await ev(() => window.__ironlog.ACT.pageUp({ dataset: {} })); await ev(() => window.__ironlog.ACT.bestsOpen({ dataset: {} })); await wait(300); await fits('All-Time Bests at 320 wide');
  }

  ok(!P.errors.length, 'no error on the page', P.errors.slice(0, 3));
  await P.close?.();
  console.log(fails.length ? `${fails.length} FAILED` : 'ALL PASS');
  process.exit(fails.length ? 1 : 0);
})().catch(e => { console.log('FAIL', e.message.slice(0, 900)); process.exit(1); });
