// What a screen says of the numbers under it is true, and said once (3.0).
//   1  A lift done for the first time: what to do, said once; on a plan of several kinds of sets, of which of them.
//   2  Reps of all the sets together never read as reps a set.
//   3  A workout with every set done, the last at less, had no fewer sets; a past workout edited shows what was done before it.
//   4  A drop set ends the rest; the rest card keeps the next set's reps on the smallest phone.
//   5  Muscles: one an injury keeps from training is not asked for; one on target has its bar at the line.
//   6  Today: a streak lost is no large 0; the week's line says what is still to come; a lift going up is named, never counted.
//   7  A first week: Today and Stats count the same muscles on target, and no tile is a large 0; a streak lost says what starts a new one.
//   8  A first weigh-in is asked for once a day, and takes no PR of an earlier day away.
//   9  A lift's rest reads as a clock where it is planned and where it is picked; one kept from an older version stays.
// SAID_ONLY=1,3 runs some sections.
const { open } = require('./h');
const fails = [];
const ok = (c, m, x) => { if (!c) { fails.push(m); console.log('FAIL', m, x !== undefined ? JSON.stringify(x).slice(0, 900) : ''); } else console.log('ok  ', m); return !!c; };
const FILE = process.argv[2] || 'index.html';
const ONLY = process.env.SAID_ONLY ? process.env.SAID_ONLY.split(',') : null;
const run = n => !ONLY || ONLY.includes(String(n));
const wait = ms => new Promise(r => setTimeout(r, ms));
const LB = 0.45359237, TODAY = '2026-12-16'; // A Wednesday.
const day = n => new Date(Date.parse(TODAY + 'T12:00:00Z') - n * 864e5).toISOString().slice(0, 10);
const set = (w, r) => ({ w: w * LB, r, u: 'lb', rir: null, warm: false, drop: false });
const wd = date => (new Date(date + 'T12:00:00Z').getUTCDay() + 6) % 7;
const NAMES = { 0: 'Push', 2: 'Pull', 4: 'Legs' };
const work = (ago, did) => ({ id: 's' + ago, date: day(ago), t: Date.parse(day(ago) + 'T18:00:00Z'), dayName: NAMES[wd(day(ago))] || 'Extra', routineId: 'R', dayId: 'd' + wd(day(ago)), dayIdx: wd(day(ago)), pw: 3, durMin: 60, notes: '',
  ex: Object.entries(did).map(([exId, sets]) => ({ exId, note: '', rr: [8, 10], ps: 3, sets: sets.map(([w, r]) => set(w, r)) })) });
const PLAN = { 0: ['Push', [['bench', 3, 8, 10], ['ohp', 3, 8, 10]]], 2: ['Pull', [['latPulldown', 3, 8, 10]]], 4: ['Legs', [['backSquat', 3, 8, 10]]] };
const same = (w, r, n = 3) => Array.from({ length: n }, () => [w, r]);

(async () => {
  const P = await open(FILE, { w: 390, h: 844, touch: true, clock: TODAY + 'T10:00:00' });
  P.page.setDefaultTimeout(6000);
  const ev = (f, a) => P.page.evaluate(f, a);
  const be = async (sessions, more = {}) => {
    await ev(([PLAN, sessions, more]) => {
      const L = window.__ironlog, st = L.state;
      Object.assign(st.settings, { onboarded: true, unit: 'lb', rirMode: 'off', timerMode: 'off', autoDone: false, timerCompact: false, hidden: [], secOrder: {} }, more.settings || {});
      const it = ([exId, sets, repMin, repMax, x]) => ({ uid: 'u' + exId, exId, sets, repMin, repMax, rir: 2, rest: 180, ss: null, ...x });
      const plan = more.plan || PLAN;
      const days = [0, 1, 2, 3, 4, 5, 6].map(i => (plan[i] ? { id: 'd' + i, name: plan[i][0], rest: false, items: plan[i][1].map(it) } : { id: 'd' + i, name: 'Rest', rest: true, items: [] }));
      st.settings.bands = JSON.parse(JSON.stringify(L.BANDS)); st.settings.ownTargets = Object.keys(more.bands || {}); Object.assign(st.settings.bands, more.bands || {});
      Object.assign(st, { routines: [{ id: 'R', name: 'Three Days', schedule: 'weekly', days }], activeRoutineId: 'R', sessions, cardio: [], breaks: [], bodyweights: [], measurements: [], injuries: more.injuries || [], draft: null, trash: [] });
      L.state = L.normalize(st); Object.assign(L.ui, { tab: more.tab || 'today', todayDay: null, away: null, modal: null, pages: [], folds: more.folds || {}, off: {} }); document.getElementById('modal').hidden = true; L.invalidate(); L.saveNow(); L.render();
    }, [PLAN, sessions, more]);
    await wait(150);
  };
  const text = sel => ev(s => { const e = document.querySelector(s); return e ? e.innerText.replace(/\s+/g, ' ').trim() : null; }, sel);
  const texts = sel => ev(s => [...document.querySelectorAll(s)].map(e => e.innerText.replace(/\s+/g, ' ').trim()), sel);
  const tap = async (sel, ms = 250) => { await P.page.locator(sel).first().click(); await wait(ms); };
  const start = async (d = '2') => { await ev(d => window.__ironlog.ACT.startSession({ dataset: { day: d } }), d); await wait(300); };
  const times = (s, re) => ((s || '').match(re) || []).length;

  if (run(1)) {
    const alone = x => ({ plan: { 2: ['Pull', [x]] } });
    await be([], alone(['latPulldown', 3, 8, 10])); await start(); let t = await text('.block');
    ok(times(t, /first time/gi) === 1 && /8\+ reps a set/.test(t) && /Pick a weight for 8 to 10 reps. Stop with about 2 reps to spare\./.test(t), 'a lift never done: "First time" once, the least a set, and what to do', t);
    const sp = rows => ({ sp: { weeks: [{ lines: rows }] } });
    await be([], alone(['ohp', 4, 3, 9, sp([{ n: 1, lo: 9, hi: 9 }, { n: 1, lo: 7, hi: 7, off: 0.1 }, { n: 1, lo: 5, hi: 5 }, { n: 1, lo: 3, hi: 3 }])])); await start(); t = await text('.block');
    ok(/First time, set 1 9\+ reps(?! a set)/i.test(t) && !/9\+ reps a set/.test(t), 'a pyramid never done: its nine are of set 1, not of every set', t);
    await be([], alone(['cableRow', 4, 8, 10, sp([{ n: 1, lo: 5, hi: 5 }, { n: 3, lo: 8, hi: 10, off: 0.15 }])])); await start(); t = await text('.block');
    ok(/First time, set 1 5\+ reps(?! a set)/i.test(t), 'a heavy set first never done: its five are of set 1', t);
  }
  if (run(2)) {
    await be([work(7, { latPulldown: same(120, 8) })], { plan: { 2: ['Pull', [['latPulldown', 3, 8, 10]]] } });
    const t = await text('#view'); await start(); const s = await text('.block');
    ok(/25\+ total reps/.test(t) && /25\+ total reps/.test(s) && !/in all/.test(t + s), 'one rep more than 24 over 3 sets is 25+ total reps, on Today and in the workout', [t.slice(0, 400), s.slice(0, 300)]);
  }
  if (run(3)) {
    const low = work(5, { backSquat: [[225, 9], [225, 6], [185, 9], [185, 9]] }); low.ex[0].ps = 4;
    const few = work(12, { backSquat: same(225, 8, 2) }); few.ex[0].ps = 4;
    const full = work(19, { backSquat: same(225, 8, 4) }); full.ex[0].ps = 4;
    await be([full, few, low], { plan: { ...PLAN, 4: ['Legs', [['backSquat', 4, 8, 10]]] } });
    await ev(() => window.__ironlog.ACT.liftOpen({ dataset: { ex: 'backSquat' } })); await wait(250);
    const t = await text('#view');
    ok(!/Dec 11[^A-Z]*Fewer Sets/i.test(t) && /Nov 27|Dec 4/.test(t) && times(t, /Fewer Sets/gi) === 1, 'four of four sets done, two of them lighter, is not tagged as fewer sets; two of four is', t.slice(0, 1500));
    await tap('#tabs button[data-tab="history"]');
    const cards = await ev(() => [...document.querySelectorAll('#view .hcard, #view .hist-card, #view article, #view .hx')].map(e => e.innerText.replace(/\s+/g, ' ')));
    const h = cards.length ? cards : [await text('#view')];
    ok(times(h.join(' '), /Fewer Sets/gi) === 1, 'nor in History', h);
    await ev(() => window.__ironlog.ACT.histEdit({ dataset: { id: 's5' } })); await wait(300);
    const last = await texts('.sg:not(.head) .ls');
    ok(last.length >= 2 && last.slice(0, 2).every(x => /225×8/.test(x)), 'a past workout edited shows, set by set, what was done the time before it', last);
  }
  if (run(4)) {
    await be([work(7, { latPulldown: same(120, 8) })], { settings: { timerMode: 'auto' } }); await start();
    await tap('[data-act="sDone"][data-b="0"][data-s="0"]', 300);
    const on = await ev(() => !document.getElementById('timer').hidden);
    await ev(() => window.__ironlog.ACT.dropAdd({ dataset: { b: '0' } })); await wait(200);
    ok(on && await ev(() => document.getElementById('timer').hidden), 'a rest under way ends as a drop set is added under its set', on);
    await P.page.setViewportSize({ width: 320, height: 568 });
    const dip = { id: 's7', date: day(7), t: 1, dayName: 'Pull', routineId: 'R', dayId: 'd2', dayIdx: 2, pw: 3, durMin: 60, notes: '', ex: [{ exId: 'pullup', note: '', rr: [6, 8], ps: 3, sets: same(85, 8).map(([w, r]) => set(w, r)) }] };
    await be([dip], { settings: { timerMode: 'auto' }, plan: { 2: ['Pull', [['pullup', 3, 6, 8]]] } }); await start();
    await tap('[data-act="sDone"][data-b="0"][data-s="0"]', 300);
    const bar = await ev(() => { const l = document.querySelector('#timer [data-t="l"]'), r = document.createRange(); r.selectNodeContents(l); const b = l.getBoundingClientRect(), i = r.getBoundingClientRect(); return { says: l.textContent, fits: i.right <= b.right + 1 && i.bottom <= b.bottom + 1 && l.scrollHeight <= l.clientHeight + 1, side: document.documentElement.scrollWidth - innerWidth }; });
    ok(/^Next\sBW\+\d+×\d/.test(bar.says) && bar.fits && bar.side <= 0, 'at 320 wide the rest card shows the next set whole', bar);
    await P.page.setViewportSize({ width: 390, height: 844 });
  }
  if (run(5)) {
    const log = [28, 21, 14, 7].flatMap(w => [work(w + 2, { bench: same(185, 9), ohp: same(95, 9), cableLateral: same(15, 12, 2) }), work(w, { latPulldown: same(120, 8) }), work(w - 2, { backSquat: same(225, 8) })]);
    const muscles = { folds: { 'today:map': true }, bands: { sideDelts: [6, 12], quads: [6, 12] }, plan: { ...PLAN, 0: ['Push', [...PLAN[0][1], ['cableLateral', 2, 12, 15]]] } };
    await be(log, muscles); await ev(() => { window.__ironlog.ui.mapSrc = 'avg'; window.__ironlog.render(); }); await wait(200);
    const chips = () => ev(() => [...document.querySelectorAll('#view [data-act="mapSel"].chip')].map(e => e.textContent.trim()));
    const well = await chips();
    await be(log, { ...muscles, injuries: [{ id: 'i1', m: 'j_shoulder', note: '', date: day(1) }] }); await wait(200);
    const hurt = await chips(), delts = x => x.filter(m => /Delt/.test(m));
    ok(delts(well).length === 1 && well.includes('Quads') && delts(hurt).length === 0 && hurt.includes('Quads'), 'with a shoulder injury, "Below Target" on the map leaves out side delts, whose every lift loads it, and still asks for quads', { well, hurt });
    // Three sets of squats a week and one week of two: 2.8 a week, against a target of 3 to 10.
    const short = log.filter(x => x.id !== 's5').concat(work(5, { backSquat: same(225, 8, 2) })).sort((a, b) => (a.date < b.date ? -1 : 1));
    await be(short, { tab: 'dash', bands: { quads: [3, 10] }, folds: { 'dash:volume': true } });
    const bar = await ev(() => { const r = [...document.querySelectorAll('#sec-volume .mrow')].find(e => /Quads/.test(e.textContent)), f = r.querySelector('.fill'); return { w: parseFloat(f.style.width), at: parseFloat(r.querySelector('.zone').style.left), cls: f.className, says: r.innerText.replace(/\s+/g, ' ') }; });
    ok(/ in\b/.test(bar.cls) && /2\.\d \/ 3-10/.test(bar.says), 'a set short of a target now and then still counts as on it', bar);
    ok(bar.w >= bar.at - 0.01, 'and its bar reaches the line that marks it', bar);
  }
  if (run(6)) {
    const wk = w => [work(w * 7 + 2, { bench: same(155 + (6 - w) * 5, 9), ohp: same(95, 9) }), work(w * 7, { latPulldown: same(120, 8) }), work(w * 7 - 2, { backSquat: same(225, 8) })];
    const full = [6, 5, 4, 3, 2].flatMap(wk);
    await be([...full, work(9, { bench: same(185, 9), ohp: same(95, 9) }), work(7, { latPulldown: same(120, 8) })]);
    let t = await text('.strk');
    ok(t && !/^0\b/.test(t) && !await P.page.$('.strk .n') && /last week|missed/i.test(t) && /start a new streak/.test(t), 'a workout missed last week: what happened and what starts a new streak, no large 0', t);
    await be([...full, ...wk(1), work(2, { bench: same(185, 9), ohp: same(95, 9) })]);
    t = await text('.strk'); ok(/^\d+ /.test(t) && !await ev(() => /pares|never breaks|Safe/.test(document.querySelector('.strk').textContent)), 'a streak going has its number', t);
    const week = await text('[data-sec="week"] summary, #sec-week summary, details:has(.wkdays) summary');
    ok(/Legs on Friday/.test(week || ''), "This Week says what is still to come in it", [week, (await text('#view')).slice(0, 700)]);
    const v = await text('#view'), coach = await ev(() => window.__ironlog.coach().said || '');
    ok(!/\d+ (up|rising)\b/i.test(v) && !/\d+ lifts? (is|are) going up/i.test(v + coach), 'no lifts are counted up', [coach, v.slice(0, 900)]);
    ok(/Lifts Moving Up\s+Barbell Bench Press \d+×\d/i.test(v), 'Lifts Moving Up names the fastest, with its set', v.slice(0, 1200));
  }
  if (run(7)) {
    // One workout in a lifter's first week: every screen counts the same muscles, and nothing opens on a large 0.
    await be([work(2, { bench: same(185, 8, 4), ohp: same(95, 8, 4) })]);
    const onToday = await ev(() => { const e = [...document.querySelectorAll('#view section, #view details')].find(x => /Muscle Map/i.test((x.querySelector('h2,h3,summary') || {}).textContent || '')); return e ? (e.querySelector('summary, h2, h3').parentElement.innerText || '').replace(/\s+/g, ' ') : null; });
    const n = ((onToday || '').match(/(\d+ of \d+) on target so far/) || [])[1];
    await ev(() => { const L = window.__ironlog; L.ui.tab = 'dash'; L.render(); }); await wait(250);
    const stats = await text('#sec-volume summary'), top = [await text('#view .prog'), await text('#dashSummary'), ...(await texts('#view details[id^="sec-"] > summary'))];
    ok(n && new RegExp(n + ' on target so far').test(stats || ''), "Today's map and Stats' Muscles count the same muscles on target, so far", [onToday && onToday.slice(0, 200), stats]);
    await tap('#sec-volume summary');
    const body = await text('#sec-volume');
    ok(/this week so far/i.test(body) && /Chest/.test(body) && /An average starts after your second week/.test(body), 'and Stats shows the week they are counted from', (body || '').slice(0, 400));
    ok(/Barbell Bench Press 185×8 on Dec 14 1 of 7 workouts/.test(top[0] || '') && /Set advice starts after your second week Until then, just hit your targets\./.test(top[1] || '') && !top.some(x => /\b0\b/.test(x || '')), 'a first week opens Stats on what was done, and no 0 anywhere on its top or its folds', top);
    // A streak lost: what the week's workouts start is named.
    await be([work(16, { bench: same(185, 8) }), work(14, { latPulldown: same(120, 8) }), work(12, { backSquat: same(225, 8) }), work(9, { bench: same(185, 8) })], { tab: 'today' });
    const strk = await text('.strk');
    ok(/3 more workouts this week to start a new streak/.test(strk || ''), 'a streak lost: the workouts left this week to make it start a new streak, said so', strk);
  }
  if (run(8)) {
    // A first weigh-in: asked for once a day, and it takes no PR of an earlier day away.
    const pull = { 2: ['Pull', [['pullup', 3, 5, 8], ['latPulldown', 3, 8, 10]]] };
    const did = [9, 7, 5, 3].map((w, i) => work(w * 7, { pullup: [[i * 10, 6 + (i % 2)], [i * 10, 5], [0, 12 - i]], latPulldown: same(120 + 5 * i, 8) }));
    await be(did, { plan: pull });
    ok(/Your Bodyweight/.test((await text('#bwDue')) || ''), 'with a pull-up planned and no weigh-in, Today asks for the bodyweight', await text('#bwDue'));
    await start();
    ok(!(await ev(() => !!document.getElementById('bwAsk'))) && /Pull-Up/i.test(await text('#view')), 'and the workout opened right after does not ask the same again', [await ev(() => !!document.getElementById('bwAsk')), (await text('#view')).slice(0, 300)]);
    await ev(() => { const L = window.__ironlog; L.state.draft = null; L.saveNow(); L.render(); });
    await be(did.map(s => ({ ...s, ex: s.ex.filter(b => b.exId !== 'pullup') })), { plan: { 2: ['Pull', [['latPulldown', 3, 8, 10]]] } });
    ok(!(await ev(() => !!document.getElementById('bwDue'))), '(no bodyweight lift planned or logged: Today has nothing to ask)');
    await start(); await ev(() => { const L = window.__ironlog; L.act(() => { L.state.draft.ex.push({ bid: 'bx', exId: 'pullup', note: '', plan: { sets: 3, repMin: 5, repMax: 8, rir: 2, rest: 120 }, sets: [{ w: '', r: '', rir: null, done: false, warm: false, drop: false }] }); }); L.render(); }); await wait(200);
    ok(await ev(() => !!document.getElementById('bwAsk')), 'a pull-up added on the day, which Today could not know of: the workout asks');
    await ev(() => { const L = window.__ironlog; L.state.draft = null; L.saveNow(); L.render(); });
    await be(did, { plan: pull });
    const prs = () => ev(() => window.__ironlog.IDX().prs.filter(p => p.exId === 'pullup').map(p => [p.date, p.type, p.w, p.r, !!p.big].join()));
    const before = await prs();
    await ev(d => { const L = window.__ironlog; L.act(() => { L.state.bodyweights.push({ id: 'b1', date: d, kg: 82, demo: false }); }); L.invalidate(); L.render(); }, TODAY);
    const after = await prs();
    ok(before.length >= 2 && JSON.stringify(before) === JSON.stringify(after), 'a first weigh-in, made today, changes no PR of the weeks before it', { before, after });
    ok(await ev(() => { const b = window.__ironlog.allTimeBests('pullup'); return !!(b && b.est && b.est.v > 82); }), 'and the lift now has a best estimate, with the bodyweight in it');
  }
  if (run(9)) {
    // A lift's rest reads as a clock wherever it is: planned, picked and counted down.
    await be([], { plan: { 2: ['Pull', [['latPulldown', 3, 8, 10, { rest: 150 }], ['cableRow', 3, 8, 10, { rest: 100 }]]] }, tab: 'program' });
    await tap('.w7 button:nth-child(3)'); await tap('.pd .pl');
    const row = await text('.pd .pl'), box = await ev(() => { const e = document.querySelector('.pd .ied select[data-it="rest"]'); return e && { now: e.selectedOptions[0].textContent, all: [...e.options].map(o => o.textContent) }; });
    ok(/rest 2:30/.test(row) && box && box.now === '2:30' && box.all[0] === 'None' && box.all.includes('1:30') && box.all.includes('5:00') && !/\(s\)/.test(await text('.pd .ied')), "Plan's row and the box under it say a rest the same way, 2:30", [row, box]);
    await P.page.selectOption('.pd .ied select[data-it="rest"]', '180'); await wait(250);
    ok(/rest 3:00/.test(await text('.pd .pl')) && await ev(() => window.__ironlog.activeRoutine().days[2].items[0].rest) === 180, 'one picked is the rest kept, and the row says it', await text('.pd .pl'));
    const odd = await ev(() => { const L = window.__ironlog; L.ui.setsOpen = null; L.render(); return null; });
    await tap('.pd .pl:nth-of-type(2), .pd .pl >> nth=1'); await wait(150);
    const kept = await ev(() => { const e = [...document.querySelectorAll('.pd .ied select[data-it="rest"]')].pop(); return e && e.selectedOptions[0].textContent; });
    ok(kept === '1:40' && odd === null, 'a rest typed in an older version, 100 seconds, is kept and reads 1:40', kept);
  }
  ok(!P.errors.length, 'no page errors', P.errors);
  await P.browser.close();
  console.log(fails.length ? `${fails.length} FAILED` : 'ALL PASS');
  process.exit(fails.length ? 1 : 0);
})().catch(e => { console.log('FAIL suite stopped', e.message.slice(0, 600)); process.exit(1); });
