// Stats (3.0), as a lifter reads it.
//   1  It opens on results: Progress, then Where to Focus; attendance is in Consistency, last. Each row leads to what it says.
//   2  "Where to Focus": a muscle short of sets gets them on the plan with one tap, with Undo; another lift; not now.
//   3  Work Toward: a PR listed is one the next workout makes, at the weight it asks; a goal, from picking its lift on.
//   4  Strength: every lift logged, the ones going up first; a weak spot opens its muscle.
//   5  Records: a row a lift for the last 4 weeks; All-Time Bests says what each lift's page says.
//   6  Muscles: the weeks averaged, the bars, Week by Week and a muscle's page say one thing.
//   7  Consistency: the days, the streak, blocks, weight lifted, cardio. Body.
//   8  A section put away, a log with nothing in it, the smallest phone.
//   9  What is asked goes by results: a muscle getting stronger is never the change; losing weight, holding is no weak spot.
//  10  What the scale may explain is never put down to strength; a muscle with a lift gaining is not told "no gain".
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
      Object.assign(st.settings, { onboarded: true, unit: 'lb', rirMode: 'off', timerMode: 'off', autoDone: false, push: undefined, hidden: ['today:coach'], secOrder: {}, blockWeeks: undefined, priorities: [], profile: undefined }, more.settings || {});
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
    // Results first (V, 2026-12-27): Stats opens on what the lifts did, then where to focus. Attendance is lower down.
    const prog = await text('#view .prog'), rows = await texts('#view .prog .nav'), up = await ev(() => window.__ironlog.liftsMoving().map(m => window.__ironlog.exName(m.id)));
    ok(/^PROGRESS/i.test(prog) && up.length >= 1 && rows.length === Math.min(up.length, 3) + 1 && up.slice(0, 3).every((n, i) => rows[i].startsWith(n) && / \d+×\d+ to \d+×\d+/.test(rows[i])), 'Stats opens on Progress: the lifts going up that Today names, each from where to where', [rows, up]);
    ok(nums(rows.at(-1))[0] === got.prs && got.prs > 0 && /^PRs on \d+ lifts? Last 4 weeks$/.test(rows.at(-1)), 'PRs: the lifts with one in the last 4 weeks, the count Today gives', [rows.at(-1), got]);
    const first = await ev(() => [...document.querySelectorAll('#view>*')].filter(e => e.matches('section,details')).slice(0, 2).map(e => e.id || e.className)), top = `${prog} ${await text('#dashSummary') || ''}`;
    ok(/prog/.test(first[0]) && first[1] === 'dashSummary' && /WHERE TO FOCUS/i.test(await text('#dashSummary h3')), 'then Where to Focus', first);
    ok(!/streak|planned workouts|\d+ of \d+ workouts|\d+ lifts? (going )?(up|down|stuck)/i.test(top), 'neither card says attendance or counts the lifts up or down', top);
    ok(/^STATS$/i.test(await text('.ph')), 'its title counts no workouts', await text('.ph'));
    const order = await ev(() => [...document.querySelectorAll('#view details[id^="sec-"]')].map(e => e.id.slice(4)));
    ok(order.indexOf('consistency') === order.length - 1 && order.indexOf('exercise') < order.indexOf('volume'), 'Consistency is the last section, after strength, records, muscles and body', order);
    ok(new RegExp(`^Consistency ${got.w} of 3 this week · ${got.streak}-week streak$`).test(await sum('consistency')) && got.streak >= 5, 'its fold says this week and the streak', [await sum('consistency'), got]);
    await fold('consistency');
    ok((await text('#sec-consistency')).includes(`Streak ${got.streak} weeks`), 'and inside, the same streak', (await text('#sec-consistency')).slice(0, 300));
    await tap('#sec-consistency [data-act="calOpen"]'); ok(await kind() === 'calendar', '"Calendar" opens the calendar'); await close();
    await tap('#view .prog [data-act="goDash"]'); ok(await ev(() => document.getElementById('sec-records').open), 'PRs opens Records');
    await tap('#sec-records [data-act="rewardsOpen"]'); ok(/^rewards$/i.test(await text('#view h2') || '') && nums(await text('.rwd .big'))[0] === got.streak, '"Rewards" there opens Rewards, which says the same streak', [await text('#view h2'), await text('.rwd')]);
    await tap('.bk');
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
    ok(/Where to Focus/i.test(c) && /for quads/.test(c), 'a muscle short of its target is where to focus', [c, b]);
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
    ok((await page())?.k === 'muscle' && /What to Do/i.test(await text('#muscleChange') || ''), "the muscle's page has the change too, under \"What to Do\"", await page());
    const mc = await text('#muscleChange');
    ok(/Quads: [\d.]+ weekly sets lately\. Your target is 9 sets or more\./.test(mc) && (mc.match(/Add \d sets?/g) || []).length === 1, 'said once, with the sets it goes by', mc);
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
    /* The weight is the one the workout asks, never the heaviest set of last time: bench done for 235 x 7 and then
       sets of 9 at 205 is asked 205 next, so 235 x 8 is no PR of that workout. */
    const heavy = weeks().map(s => ({ ...s, ex: s.ex.map(b => (b.exId === 'bench' ? { ...b, sets: [set(s.date === day(2) ? 235 : 225, s.date === day(2) ? 7 : 5), set(205, 9), set(205, 9), set(205, 9)] } : b)) }));
    await be(heavy); await fold('toward');
    const row = await ev(() => { const r = [...document.querySelectorAll('#sec-toward .nav')].find(b => /Bench/.test(b.innerText)), L = window.__ironlog, n = L.nextWith('bench'); return { row: r && r.innerText.replace(/\s+/g, ' '), ask: Math.round(L.leadAsk('bench', L.planFor('bench', L.state.routines[0], n.day.id), { before: L.today() }).w / 0.45359237) }; });
    ok(row.row == null || row.row.includes(`${row.ask}×`), 'one heavy set last time: the PR said is at the weight asked', row);
    /* The same of made-up lifters: whatever they did last, each PR listed is at the weight their next workout asks, for no more
       reps than the plan's top, is a PR once done, and "last time" is a set they did. */
    const odd = await ev(([plan, LB]) => {
      const L = window.__ironlog, bad = [], seen = { rows: 0, up: 0, more: 0 };
      let n = 7; const rnd = () => (n = (n * 16807) % 2147483647) / 2147483647, pick = a => a[Math.floor(rnd() * a.length)];
      const day = k => new Date(Date.parse('2026-12-16T12:00:00Z') - k * 864e5).toISOString().slice(0, 10), keep = L.state.sessions;
      const lifts = Object.entries(plan).flatMap(([d, [name, items]]) => items.map(i => ({ d: +d, name, id: i[0], n: i[1], lo: i[2], hi: i[3] })));
      for (let t = 0; t < 120; t++) {
        const at = {}, sessions = [];
        for (let w = 4 + (t % 5); w >= 0; w--) for (const d of [0, 2, 4]) {
          const ago = w * 7 + 2 - d; if (ago <= 0) continue;
          sessions.push({ id: `r${t}-${ago}`, date: day(ago), t: Date.parse(day(ago) + 'T18:00:00Z'), dayName: plan[d][0], routineId: 'R', dayId: 'd' + d, dayIdx: d, pw: 3, durMin: 60, notes: '', ex: lifts.filter(l => l.d === d).map(l => {
            // A load that mostly climbs or stays, a bad day now and then, every set at the top now and then, and often one heavier set of fewer reps first.
            const load = (at[l.id] = Math.max(20, (at[l.id] ?? pick([50, 95, 135, 185, 225])) + pick([0, 0, 0, 5, 10, 10, -20]))), top = rnd() < 0.3, reps = () => (top ? l.hi : l.lo - 1 + Math.floor(rnd() * (l.hi - l.lo + 3)));
            const one = rnd() < 0.35 ? [[load + pick([10, 20, 30]), Math.max(1, l.lo - 1 - Math.floor(rnd() * 3))]] : [];
            return { exId: l.id, note: '', rr: [l.lo, l.hi], ps: l.n, sets: [...one, ...Array.from({ length: l.n }, () => [load, reps()])].map(([w, r]) => ({ w: w * LB, r, u: 'lb', rir: null, warm: false, drop: false })) };
          }) });
        }
        L.state.sessions = sessions; L.invalidate();
        for (const r of L.withinReach()) {
          const nx = L.nextWith(r.id), it = nx.day.items.find(i => i.exId === r.id), a = L.leadAsk(r.id, L.planFor(r.id, L.state.routines[0], nx.day.id), { before: L.today() }), same = (x, y) => Math.abs(x - y) < 0.01;
          const did = sessions.flatMap(s => s.ex.filter(b => b.exId === r.id).flatMap(b => b.sets));
          L.state.sessions = [...sessions, { ...sessions[0], id: 'try', date: '2026-12-16', t: Date.parse('2026-12-16T18:00:00Z'), ex: [{ exId: r.id, note: '', rr: [it.repMin, it.repMax], ps: 1, sets: [{ w: r.to.w, r: r.to.r, u: 'lb', rir: null, warm: false, drop: false }] }] }]; L.invalidate();
          const made = L.IDX().prs.some(p => p.sid === 'try' && p.big); L.state.sessions = sessions; L.invalidate();
          const more = same(r.last.w, r.to.w);
          seen.rows++; seen[more ? 'more' : 'up']++;
          if (!same(r.to.w, a.w) || r.to.r > it.repMax || r.to.r < 1 || !made || !did.some(s => same(s.w, r.last.w) && s.r === r.last.r) || r.k !== (more ? r.to.r - r.last.r : 0)) bad.push([t, r.id, `${Math.round(r.last.w / LB)}x${r.last.r} last`, `${Math.round(r.to.w / LB)}x${r.to.r}`, `asks ${Math.round(a.w / LB)}`, made]);
        }
      }
      L.state.sessions = keep; L.invalidate(); return { n: bad.length, seen, bad: bad.slice(0, 6) };
    }, [PLAN, LB]);
    ok(odd.seen.up > 20 && odd.seen.more > 50 && !odd.n, 'on 120 made-up logs every PR listed is at the weight the next workout asks, and is one once done', odd);
    await be(weeks()); await fold('toward');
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
    // Squat, hinge and leg extension, done for eighteen weeks, lower and lower over the last ten: a lift's first 12 weeks are never read this way.
    const sink = weeks(18).map(s => ({ ...s, ex: s.ex.map(b => (['backSquat', 'rdl', 'legExt'].includes(b.exId) ? { ...b, sets: b.sets.map(x => ({ ...x, w: x.w * (1 - 0.03 * weeks(18).filter(q => q.date < s.date && q.date >= day(72) && q.dayName === 'Legs').length) })) } : b)) }));
    await be(sink); await fold('exercise');
    const weak = await ev(() => [...document.querySelectorAll('#sec-exercise .nav[data-m]')].map(b => b.innerText.replace(/\s+/g, ' ')));
    ok(weak.some(x => /Quads.*Weaker over \d+ weeks/.test(x)), 'a muscle whose lifts fall is a weak spot', weak);
    await tap('#sec-exercise .nav[data-m="quads"]'); ok((await page())?.m === 'quads' && /Strength Weaker over \d+ weeks/i.test(await text('#view')), 'and opens its page, which says it too', (await text('#view')).slice(0, 400));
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
    // With Reps in Reserve off nothing is rated or left blank, so the chart's key and a tapped bar name neither.
    const key = await ev(() => { const c = window.Chart.getChart('chMuscle'), at = c.data.datasets.map((_, datasetIndex) => ({ datasetIndex, index: 2 })); c.tooltip.setActiveElements(at, { x: 0, y: 0 }); c.update('none'); return { key: c.legend.legendItems.map(x => x.text), tip: c.tooltip.dataPoints.map(x => x.dataset.label) }; });
    ok(/^Weekly Sets(,Target \d+ to \d+)?$/.test(key.key.join()) && key.key.join() === key.tip.join(), 'and with Reps in Reserve off its key and a tapped bar say sets and the target alone', key);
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
    ok(/Targets paused for injury: knee/i.test(await text('#sec-volume')), 'an injury pauses targets, said once', (await text('#sec-volume')).slice(-500));
    await be(weeks(1)); await fold('volume');
    ok(/average starts after/.test(await text('#sec-volume')), 'a first week says when an average starts', (await text('#sec-volume')).slice(0, 300));
  }

  if (run(7)) {
    await be(weeks(), { cardio: [{ id: 'c1', date: day(1), type: 'Run', min: 30 }, { id: 'c2', date: day(8), type: 'Run', min: 45 }] }); await fold('consistency');
    const sq = await ev(() => { const g = document.querySelector('.cwk'); return { y: g.querySelectorAll('i.y').length, p: g.querySelectorAll('i.p').length, now: g.querySelectorAll('i.now').length, all: g.querySelectorAll('i').length, days: g.querySelectorAll('button').length }; });
    ok(sq.all === 28 && sq.y === 10 && sq.p === 2 && sq.now === 1, 'the last 4 weeks day by day: ten workouts, two still to do, today ringed', sq);
    ok(/Planned workouts, \d weeks (18 of 18|12 of 12)/.test(await text('#sec-consistency')), 'inside, the planned workouts done', (await text('#sec-consistency')).slice(0, 300));
    ok(await ev(() => [...document.querySelectorAll('.cwk button')].every(b => b.getBoundingClientRect().height >= 44)), 'each day is tall enough to tap');
    await tap(`.cwk button[data-date="${day(9)}"]`); ok(!!(await kind()), 'a day opens', await kind()); await close();
    await tap('[data-act="chartRange"][data-id="heat"][data-v="all"]');
    ok(await ev(() => document.querySelectorAll('.cwk i').length) === 49, '"All" shows every week logged');
    const body = await text('#sec-consistency');
    ok(/This week 30\smin/.test(body) && /45\smin/.test(body), 'cardio in minutes a week', body.slice(-500));
    ok(/This Block/i.test(body) && /Average workout/.test(body), 'this block, with its average workout');
    const load = await ev(() => { const s = window.__ironlog.state.sessions.filter(x => x.date >= '2026-12-07' && x.date <= '2026-12-13'); return Math.round(s.flatMap(x => x.ex.flatMap(b => b.sets)).reduce((a, x) => a + x.w * x.r, 0) / 0.45359237); });
    const shown = Number((body.match(/All of last week ([\d,]+)\slb/) || [])[1]?.replace(/,/g, ''));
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
    ok(/184\slb/.test(await sum('body')) && await ev(() => !!window.Chart.getChart('chBW')), 'the latest weight on the fold, and its chart', await sum('body'));
  }

  if (run(8)) {
    await be(weeks(), { settings: { hidden: ['dash:records', 'dash:consistency'] } });
    await tap('#view .prog [data-act="goDash"]');
    ok((await page())?.k === 'sections' && /Records is hidden/.test(await text('#toast')), 'a row whose section is put away opens where it is switched on', [await page(), await text('#toast')]);
    await tap('.swt[data-k="dash:records"]'); await tap('[data-act="pageUp"]');
    ok(await ev(() => !!document.getElementById('sec-records')), 'and switched on, it is back');
    // A routine with no workouts in it, and no target typed, has nothing to be on target with.
    await be(weeks(), { plan: {} });
    ok(/^Muscles \d+ muscles trained$/.test(await sum('volume')) && !/0 of 0/.test(await text('#view')), 'with no workout planned, Muscles says how many were trained, never "0 of 0"', await sum('volume'));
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

  if (run(9)) {
    // Results before attendance in what is asked (V, 2026-12-27). Sixteen weeks: every lift level; all but bench rising; bench falling.
    const log = (bench, up = () => 0) => Array.from({ length: 16 }, (_, k) => 16 - k).flatMap(w => { const u = up(16 - w); return [work(w * 7 + 2, { bench: [[bench(w), 8, 8, 8]], ohp: [[95 + u, 9, 9, 8]], pushdown: [[50 + u, 12, 12, 11]] }), work(w * 7, { latPulldown: [[120 + 2 * u, 10, 10, 10]], cableRow: [[120 + 2 * u, 10, 10, 10]], ezCurl: [[60 + u, 10, 10, 9]] }), work(w * 7 - 2, { backSquat: [[225 + 2 * u, 6, 6, 6]], rdl: [[185 + 2 * u, 9, 9, 9]], legExt: [[100 + 2 * u, 12]] })]; });
    const level = log(() => 185), behind = log(() => 185, k => 5 * Math.floor(k / 3)), falling = log(w => 165 + 5 * Math.floor(w / 2)), steady = { settings: { bwGoalPct: null } };
    const scale = (from, step) => [35, 28, 21, 14, 7, 0].map((a, i) => ({ id: 'w' + i, date: day(a), kg: (from + step * i) * LB, demo: false }));
    const focus = async () => ({ card: await text('#dashSummary') || '', head: await text('#dashSummary>b') || '', rows: await texts('#dashSummary .nav'), prog: await text('#view .prog') || '', add: await text('#dashSummary [data-act="changeAdd"]'), raise: await text('#dashSummary [data-act="prioRaise"]') });
    const benchSets = () => ev(() => window.__ironlog.state.routines[0].days[0].items.find(i => i.exId === 'bench').sets);
    // A muscle short of its sets while its strength rises has nothing to fix.
    await be(weeks(), { ...steady, bands: { chest: [12, 20] } }); let f = await focus();
    ok(/Getting stronger on fewer sets Chest\./.test(f.card) && !/on target|Add \d/.test(f.card) && !f.add, 'a muscle short of sets but getting stronger is not the change, and is named', f.card);
    await be(weeks(), { bands: { chest: [12, 20] }, settings: { bwGoalPct: null, priorities: ['chest'] } }); f = await focus();
    ok(/^Add \d sets? for chest$/.test(f.head) && !!f.add, 'put first by the lifter, it is', f.card);
    // A PR alone is no proof of getting stronger: every lift's first weeks make them.
    await be(weeks(3), { ...steady, bands: { chest: [12, 20] } }); f = await focus();
    ok(!/getting stronger/i.test(f.card), 'PRs in a lift\'s first weeks do not make a short muscle "getting stronger"', f.card);
    // No gain, clearly behind the others: more weekly sets first, through the one way the app has to put a muscle first. A lift is never the headline.
    await be(behind, steady); f = await focus();
    ok(/^Chest: no gain in \d+ weeks$/.test(f.head) && /Behind your other muscles at [\d.]+ weekly sets\. Build up to 13 sets a week, a couple at a time\. Your other targets drop to make room\./.test(f.card) && /^Raise Its Target to 13$/.test(f.raise || '') && !f.add && !/Back Off/.test(f.card), 'a muscle with no gain, behind the others: more weekly sets, by raising its target, and what that costs is said before the tap', f);
    ok(await ev(() => window.__ironlog.coach().head) === f.head, "Today's Coach says the same change", [await ev(() => window.__ironlog.coach().head), f.head]);
    await ev(() => window.__ironlog.ACT.muscleOpen({ dataset: { m: 'chest' } })); await wait(300);
    ok(/What to Do Chest: no gain in \d+ weeks Behind your other muscles at [\d.]+ weekly sets\./i.test(await text('#muscleChange') || '') && /^Raise Its Target to 13$/.test(await text('#muscleChange [data-act="prioRaise"]') || ''), "the muscle's own page says the same, with the same button", await text('#muscleChange'));
    await ev(() => { const L = window.__ironlog; Object.assign(L.ui, { tab: 'dash', pages: [] }); L.render(); }); await wait(200);
    const set9 = () => ev(() => { const L = window.__ironlog, s = L.state.settings; return { first: s.priorities, raised: (s.profile || {}).focus || [], lo: Object.fromEntries(Object.keys(L.BANDS).map(m => [m, (L.targetNow(m) || {}).lo ?? null])) }; });
    const was9 = await set9(); await tap('#dashSummary [data-act="prioRaise"]');
    let st9 = await set9();
    ok(/^Chest target raised to 13 sets a week\. Your other targets go down to make room\. Ones you typed stay\.$/.test((await text('#toast .tmsg, #toast') || '').replace(/\s*Undo$/, '')) && st9.first.includes('chest') && st9.raised.includes('chest') && st9.lo.chest === 13 && Object.keys(st9.lo).some(m => m !== 'chest' && st9.lo[m] < was9.lo[m]) && !Object.keys(st9.lo).some(m => m !== 'chest' && st9.lo[m] > was9.lo[m]), 'one tap puts it first with its target raised, and says what else moved', [await text('#toast'), was9, st9]);
    f = await focus();
    ok(/^Add 2 sets for chest$/.test(f.head) && /^Add to Barbell Bench Press, Push$/.test(f.add || '') && !f.raise, 'the card then offers the sets, two at a time', f);
    const had = await benchSets(); await tap('#dashSummary [data-act="changeAdd"]');
    ok(await benchSets() === had + 2 && /added to/.test(await text('#toast') || ''), 'one tap puts them on the plan', [had, await benchSets(), await text('#toast')]);
    f = await focus();
    ok(/^Keep going with chest$/.test(f.head) && /[\d.]+ weekly sets lately\. Your plan has [\d.]+ now\./.test(f.card) && !/no gain/i.test(f.card) && !f.add && !f.raise, 'with those on the plan it asks for no more until they are done', f);
    await undo(); ok(await benchSets() === had, 'and Undo takes them off');
    // Raised from Stats, it is put back where any is: Settings' Priority Muscles.
    await be(behind, steady); await tap('#dashSummary [data-act="prioRaise"]'); await undo(); st9 = await set9();
    ok(JSON.stringify(st9) === JSON.stringify(was9), 'Undo puts the muscle and every target back', [was9, st9]);
    // No raise where it would ask for nothing new: a target the lifter typed, or the sets already there.
    await be(behind, { settings: { bwGoalPct: null }, bands: { chest: [3, 4] } }); f = await focus();
    ok(/^Chest: no gain in \d+ weeks$/.test(f.head) && /Try adding a set or two\./.test(f.card) && !/Build up/.test(f.card) && !f.raise && !f.add, 'a target the lifter typed is not raised for them', f);
    // With a muscle raised, the others are held on purpose: standing still there is the plan, and none of them is named.
    await be(behind, { settings: { bwGoalPct: null, priorities: ['lats'], profile: { focus: ['lats'] } } }); f = await focus();
    ok(!/Chest: no gain|Behind your other muscles/.test(f.card) && !f.raise, 'with another muscle raised, one standing still is not named', f);
    // Every set done but rated too easy to count: the sets are there, the effort isn't. Only where sets are rated.
    const easy = weeks().map(x => ({ ...x, ex: x.ex.map(b => ({ ...b, sets: b.sets.map(q => ({ ...q, rir: b.exId === 'ezCurl' ? 5 : 1 })) })) }));
    await be(easy, { settings: { bwGoalPct: null, rirMode: 'rir' } }); f = await focus();
    ok(/^Push your biceps sets closer to failure$/.test(f.head) && /6 weekly sets lately, only 3 hard enough to count\./.test(f.card) && !/Do every planned set|Finish all your/.test(f.card) && !f.add, 'every set done but rated too easy: effort is the change, not more sets', f);
    // Every lift level: no muscle is behind the others, so none is named; Strength still lists them.
    await be(level, steady); f = await focus();
    ok(f.head === 'Want to bring up a muscle?' && /Raise its weekly target\. Pick a Muscle/.test(f.card) && f.rows.length === 0 && !/Back Off|no gain/i.test(f.card), 'with every lift level, no muscle is singled out', f);
    // A lift with no gain is no change to make: Today's Coach says what Stats says, and names no lift.
    const c9 = await ev(() => { const c = window.__ironlog.coach(); return { head: c.head, said: c.said, pick: !!c.pick }; });
    ok(c9.head === f.head && f.card.includes(c9.said) && c9.pick && /^Pick a Muscle$/.test(await text('#dashSummary [data-act="setOpen"]') || ''), "Today's Coach says the same, and names no lift with no gain", c9);
    await tap('#dashSummary [data-act="setOpen"]'); ok(/^YOU$/i.test(await text('#view h2') || '') && /Priority Muscles/.test(await text('#view') || ''), '"Pick a Muscle" opens Priority Muscles, where a weekly target is raised', await text('#view h2'));
    await ev(() => { const L = window.__ironlog; Object.assign(L.ui, { tab: 'dash', pages: [] }); L.render(); }); await wait(200); f = await focus();
    ok(/Barbell Back Squat Around 225×6 for \d+ weeks/.test(f.prog) && !/Holding|clear|rise|nothing/i.test(f.prog), 'and Progress shows each lift where it stands, with no sentence saying that none went up', f.prog);
    await fold('exercise'); ok(/No gain Chest/.test(await text('#sec-exercise')), 'Strength still lists the muscles with no gain to see', (await text('#sec-exercise')).slice(0, 400));
    // Six workouts of a squat from 225 to 250, with lifts done later that never moved: too few to call it a trend, never denied (NEW-573).
    await be([0, 1, 2, 3, 4, 5].flatMap(i => [work(37 - i * 7, { backSquat: [[225 + i * 5, 5, 5, 5]] }), work(35 - i * 7, { ezCurl: [[60, 10, 10, 10]], standCalf: [[180, 12, 12, 12]] })]), { settings: { bwGoalPct: null } }); f = await focus();
    ok(/^progress Barbell Back Squat 225×5 to 250×5 6 of 7 workouts/i.test(f.prog), 'a lift six workouts in, 225 to 250, is named first with what it did and the workouts it still needs, and nothing says it has not risen', f.prog);
    // Two workouts say nothing yet: the lifts done last are named, as they are.
    await be([work(9, { backSquat: [[225, 5, 5, 5]] }), work(2, { backSquat: [[235, 5, 5, 5]] }), work(1, { ezCurl: [[60, 10, 10, 10]] })], { settings: { bwGoalPct: null } }); f = await focus();
    ok(/^progress EZ-Bar Curl 60×10 on Dec \d+ 1 of 7 workouts/i.test(f.prog), 'two workouts are not yet a gain to name first', f.prog);
    // Losing weight, by the scale: holding is the result.
    await be(level, { ...steady, bw: scale(200, -2) }); f = await focus();
    ok(/^Losing weight, holding strength$/.test(f.head) && f.rows.length === 0 && !/Back Off|No gain/i.test(f.card), 'losing weight: no gain is no weak spot, and nothing backs off', f);
    ok(/Barbell Back Squat Around 225×6 for \d+ weeks/.test(f.prog) && !/no gain/i.test(f.prog), 'and Progress says where the lifts are holding', f.prog);
    await fold('exercise'); ok(/Holding Chest/.test(await text('#sec-exercise')) && !/No gain/.test(await text('#sec-exercise')), 'Strength says holding, not no gain', (await text('#sec-exercise')).slice(0, 400));
    await be(behind, { ...steady, bw: scale(200, -2) }); f = await focus();
    ok(!/chest/i.test(f.card) && /^Losing weight, not strength$/.test(f.head), 'nor is the one muscle behind named while losing weight', f);
    // A goal says what is wanted, not what happens: with no weigh-ins, or the scale going up, the lifter is not losing weight.
    for (const [how, more] of [['no weigh-ins', {}], ['the scale going up', { bw: scale(200, 2) }]]) {
      await be(behind, { ...more, settings: { bwGoalPct: -0.5 } }); f = await focus();
      ok(/^Chest: no gain in \d+ weeks$/.test(f.head) && !/Holding|Losing weight/i.test(f.card + f.prog), `a goal to lose, with ${how}, is not read as losing weight`, f);
    }
    // Falling is still said while losing weight, with the scale's part in it.
    await be(falling, { ...steady, bw: scale(200, -2) }); f = await focus();
    ok(/^Check food and sleep first$/.test(f.head) && /Chest strength has dropped over \d+ weeks while you lose weight\. Losing weight more slowly tends to keep more strength\./.test(f.card) && !/Holding/.test(f.prog), 'a muscle falling while losing weight is said, and nothing says holding', f);
    await be(falling, steady); f = await focus();
    ok(/^Chest: weaker over \d+ weeks$/.test(f.head) && /Barbell Bench Press: 195×8 to 170×8\. \S/.test(f.card) && !/sleep/i.test(f.card) && f.rows.length === 0, 'at a steady weight, one muscle falling alone is its own lift to see to, never sleep', f);
    ok(await ev(() => window.__ironlog.coach().head) === f.head, "and Today's Coach leads with the same muscle", [await ev(() => window.__ironlog.coach().head), f.head]);
    await ev(() => window.__ironlog.ACT.muscleOpen({ dataset: { m: 'chest' } })); await wait(300);
    ok(/What to Do Chest: weaker over \d+ weeks Barbell Bench Press: 195×8 to 170×8\. \S/i.test(await text('#muscleChange') || ''), "a falling muscle's own page says what to do too", await text('#muscleChange'));
    // Eight weeks in, no muscle's line is long enough to be said to fall, but Today's Coach names a lift that does: the card names it too, never "nothing to fix".
    await be(log(() => 185).filter(x => (Date.parse(TODAY) - Date.parse(x.date)) / 864e5 < 58).map(x => ({ ...x, ex: x.ex.map(e => (e.exId === 'backSquat' ? { ...e, sets: e.sets.map(q => ({ ...q, r: 4 + Math.round((Date.parse(TODAY) - Date.parse(x.date)) / 6048e5 / 2) })) } : e)) })), steady); f = await focus();
    const said = await ev(() => window.__ironlog.coach().head); ok(/^Barbell Back Squat: down over \d+ weeks$/.test(said) && f.head === 'One lift to look at' && f.card.includes(said) && !/Nothing to fix/.test(f.card) && (await texts('#dashSummary .btn')).join() === 'See the Lift', "a lift going down that Today's Coach names is named by Where to Focus", { said, f });
    // What slows every muscle shows in more than one.
    await be(falling.map(x => ({ ...x, ex: x.ex.map(e => (e.exId === 'backSquat' ? { ...e, sets: e.sets.map(q => ({ ...q, w: q.w * (1 + 0.008 * Math.floor((Date.parse(TODAY) - Date.parse(x.date)) / 6048e5)) })) } : e)) })), steady); f = await focus();
    ok(/^Check sleep and recovery first$/.test(f.head) && /strength has dropped over \d+ weeks\. Sort those out before adding sets\./.test(f.card), 'two muscles falling: sleep and recovery', f);
    // Workouts being missed: the muscle short of its sets is named once, with the way to its page, and the workouts come before any set.
    await be(weeks().filter((x, i) => x.dayName !== 'Legs' || i < 4), steady); f = await focus();
    ok(/^Get quads to \d+ sets a week$/.test(f.head) && /Hit all your planned workouts first: you're averaging 2 of 3 a week\./.test(f.card) && /^See Quads$/.test(await text('#dashSummary [data-act="goDash"]') || '') && !f.rows.some(r => /^Quads/.test(r)) && !f.add && !f.raise, 'with workouts missed, the muscle is said once, with the way to its page', f);
    // A lift going up whose best set is the same at both ends, the later sets having gained the reps: the word, never two sets that read as no change.
    const rise = Array.from({ length: 16 }, (_, k) => 16 - k).flatMap(w => { const r = 5 + Math.floor((16 - w) / 4); return [work(w * 7 + 2, { bench: [[185, 8, r, r]], ohp: [[95, 9, 9, 8]], pushdown: [[50, 12, 12, 11]] }), work(w * 7, { latPulldown: [[120, 10, 10, 10]], cableRow: [[120, 10, 10, 10]], ezCurl: [[60, 10, 10, 9]] }), work(w * 7 - 2, { backSquat: [[225, 6, 6, 6]], rdl: [[185, 9, 9, 9]], legExt: [[100, 12]] })]; });
    await be(rise, steady); f = await focus();
    ok(/Barbell Bench Press Stronger over \d+ weeks/.test(f.prog) && !/same as|Around|185×8 to 185×8/.test(f.prog), 'a lift going up with the same best set at both ends says "Stronger over N weeks"', f.prog);
    // Several main lifts down at once: sleep and food before a deload; by the scale's word where the lifter is losing weight.
    const tired = Array.from({ length: 16 }, (_, k) => 16 - k).flatMap(w => { const r = Math.floor((16 - w) / 4); return [work(w * 7 + 2, { bench: [[185, 9 - r, 9 - r, 8 - r]], ohp: [[95, 9 - r, 9 - r, 8 - r]], pushdown: [[50, 12, 12, 11]] }), work(w * 7, { latPulldown: [[120, 11 - r, 10 - r, 10 - r]], cableRow: [[120, 11 - r, 10 - r, 10 - r]], ezCurl: [[60, 10, 10, 9]] }), work(w * 7 - 2, { backSquat: [[225, 7 - r, 6 - r, 6 - r]], rdl: [[185, 9 - r, 9 - r, 9 - r]], legExt: [[100, 12]] })]; });
    await be(tired, steady); f = await focus();
    ok(/^Check sleep and food first$/.test(f.head) && /are down over \d+ weeks\. A deload could help\./.test(f.card) && /Plan a Deload/.test(f.card), 'several main lifts down at once: sleep and food first, a deload offered', f.card);
    await be(tired, { ...steady, bw: scale(200, -2) }); f = await focus();
    ok(/^Check food and sleep first$/.test(f.head) && /strength has dropped over \d+ weeks while you lose weight\. Losing weight more slowly tends to keep more strength\./.test(f.card) && !/Deload/.test(f.card), 'while losing weight it is food first, and no deload', f.card);
    // Three main lifts of one muscle down, the rest of the body rising: that muscle, never sleep or a deload.
    const legs = Array.from({ length: 16 }, (_, k) => 16 - k).flatMap(w => { const u = 5 * Math.floor((16 - w) / 3), r = Math.floor((16 - w) / 4); return [work(w * 7 + 2, { bench: [[185 + u, 8, 8, 8]], ohp: [[95 + u, 9, 9, 8]], pushdown: [[50 + u, 12, 12, 11]] }), work(w * 7, { latPulldown: [[120 + u, 10, 10, 10]], cableRow: [[120 + u, 10, 10, 10]], ezCurl: [[60 + u, 10, 10, 9]] }), work(w * 7 - 2, { backSquat: [[225, 9 - r, 8 - r, 8 - r]], hackSquat: [[180, 10 - r, 10 - r, 9 - r]], legPress: [[360, 11 - r, 11 - r, 10 - r]], rdl: [[185 + u, 9, 9, 9]], legExt: [[100, 12]] })]; });
    await be(legs, steady); f = await focus();
    ok(/^Quads: weaker over \d+ weeks$/.test(f.head) && !/sleep|deload/i.test(f.card), 'three main lifts of one muscle down is that muscle, not sleep or a deload', f);
    // Sets to add go to the lift of that muscle with the fewest: a third set of flyes before a fourth of bench.
    const fly = weeks().map(x => (x.dayName === 'Push' ? { ...x, ex: [...x.ex, { exId: 'pecDeck', note: '', rr: [10, 15], ps: 2, sets: [set(100, 12), set(100, 12)] }] } : x));
    await be(fly, { plan: { ...PLAN, 0: ['Push', [...PLAN[0][1], ['pecDeck', 2, 10, 15]]] }, bands: { chest: [12, 20] }, settings: { bwGoalPct: null, priorities: ['chest'] } }); f = await focus();
    ok(/^Add \d sets? for chest$/.test(f.head) && /^Add to Pec Deck Fly, Push$/.test(f.add || ''), 'sets to add go to the lift with the fewest sets', f);
    // A lift that loads an open injury is nobody's focus.
    await be(behind, { ...steady, injuries: [{ id: 'i1', m: 'j_shoulder', note: '', date: day(10) }] }); f = await focus();
    ok(!/Chest|Bench|Overhead|Delts/.test(f.card) && !f.add, 'a muscle whose lift loads an open injury is not where to focus', f.card);
  }

  if (run(10)) {
    /* Thirteen weeks, twice a week: pull-ups, dips and push-ups whose reps change with the lifter's bodyweight, beside weights that stay the same.
       Fewer pull-ups can be less strength or more bodyweight, more of them the reverse, and only the scale tells which. */
    const more = w => { const n = 9 + Math.floor(w / 4); return [n + 1, n, n]; }, fewer = w => { const n = 12 - Math.floor(w / 3); return [n + 1, n, n]; }, same = (w, h) => (h ? [10, 10, 9] : [10, 9, 9]);
    const body = f => ({ pullup: [0, f], dips: [0, f], pushup: [0, f] }), bar = f => ({ dbCurl: [25, f], backSquat: [185, f], ohp: [95, f] }), ids = ['pullup', 'dips', 'pushup', 'dbCurl', 'backSquat', 'ohp', 'bench'];
    const twice = lifts => Array.from({ length: 26 }, (_, i) => work(2 + 7 * (12 - (i >> 1)) + (i % 2 ? 0 : 3), Object.fromEntries(Object.entries(lifts).map(([id, [w, f]]) => [id, [[w, ...f(i >> 1, i % 2)]]]))));
    const plan = { 0: ['Day', ids.map(id => [id, 3, 8, 12])], 3: ['Day', ids.map(id => [id, 3, 8, 12])] };
    const weighed = (on, kg) => on.map(w => ({ id: 'b' + w, date: day(5 + 7 * (12 - w)), kg: kg(w), demo: false })), all = [...Array(13).keys()];
    const read = async (lifts, bw) => { await be(twice(lifts), { plan, bw, settings: { bwGoalPct: null } }); return { focus: await text('#dashSummary') || '', coach: await ev(() => { const c = window.__ironlog.coach(); return { head: c.head, said: c.said }; }) }; };
    const none = /no gain (in|over)/i, sleep = /sleep/i, may = /Put on weight\? That could be why\. Weigh in once a week to find out\./;
    let r = await read({ ...body(more), ...bar(same) }, weighed([0, 4, 8, 12], w => 84 - w * 0.42));
    ok(!none.test(r.focus), 'losing weight, weighed every 4 weeks, with more pull-ups for it: a curl that holds is not called behind', r.focus);
    r = await read({ ...body(more), ...bar(same) }, []); ok(!none.test(r.focus), 'nor where the lifter never weighs in', r.focus);
    for (const [how, bw] of [['never weighed', []], ['weighed once, at the start', weighed([0], () => 80)]]) {
      r = await read({ ...body(fewer), ...bar(same) }, bw);
      ok(!sleep.test(r.coach.head) && may.test(r.coach.said), `fewer reps on bodyweight lifts alone, ${how}: the Coach says bodyweight may be why, not sleep`, r.coach);
    }
    await ev(() => { const L = window.__ironlog; Object.assign(L.ui, { tab: 'dash', modal: null, pages: [{ k: 'lift', tab: 'dash', ex: 'pullup' }] }); L.render(); });
    ok(may.test(await text('#liftNext') || ''), "and so does the lift's own page", await text('#liftNext'));
    r = await read({ ...body(fewer), ...bar(same) }, weighed(all, () => 80)); ok(sleep.test(r.coach.head), 'the same at a steady weight, weighed every week: sleep and recovery', r.coach);
    r = await read({ ...body(fewer), ...bar(fewer) }, []); ok(sleep.test(r.coach.head), 'the barbell lifts fall too, never weighed: sleep and recovery', r.coach);
    r = await read({ ...bar(more), dbCurl: [25, same], bench: [135, more], pullup: [0, more] }, weighed(all, () => 80)); ok(/Biceps[^|]*no gain in/i.test(r.focus), 'at a steady weight a curl that stands still while the rest gain is still named', r.focus);
    /* A muscle's word where none of its lifts is up or down. Pulldowns that climb a little with days that swing say "No clear change"; a row
       standing still says "No gain". The muscle says "No gain" only where its lifts read together rule a gain out, or all say it. */
    const day2 = ['Day', [['latPulldown', 3, 8, 12], ['straightArm', 3, 8, 12]]], word = async lifts => { await be(twice(lifts), { plan: { 0: day2, 3: day2 } }); return ev(() => { const L = window.__ironlog, I = L.IDX(), m = I.scores.find(x => x.m === 'lats'); return { lats: m && m.word, lifts: Object.fromEntries(Object.entries(I.exStats).map(([k, v]) => [k, v.trend.word])) }; }); };
    const swing = (w, h) => { const n = 9 + Math.floor(w / 9) + [0, 1, -1][(w * 2 + h) % 3]; return [n + 1, n, n]; };
    const some = await word({ latPulldown: [120, swing], straightArm: [40, same] }), still = await word({ latPulldown: [120, same], straightArm: [40, same] });
    ok(some.lifts.latPulldown === 'unclear' && some.lifts.straightArm === 'flat' && some.lats === 'unclear', 'one lift standing still beside one that may be gaining: no clear change, not "No gain"', some);
    ok(still.lifts.latPulldown === 'flat' && still.lats === 'flat', 'every lift standing still: no gain', still);
  }

  ok(!P.errors.length, 'no error on the page', P.errors.slice(0, 3));
  await P.close?.();
  console.log(fails.length ? `${fails.length} FAILED` : 'ALL PASS');
  process.exit(fails.length ? 1 : 0);
})().catch(e => { console.log('FAIL', e.message.slice(0, 900)); process.exit(1); });
