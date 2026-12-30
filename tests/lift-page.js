// A lift's own page (3.0), as a lifter reads it.
//   1  Its numbers are the ones the rest of the app gives: the best on the chart, in Records and in All-Time Bests; what
//      is next, as Today asks it.
//   2  "3 sets of 8 bring 210 lb" comes true: every set done at the top of the plan asks that weight the next time.
//   3  One machine at a time: its own best, chart, records and note.
//   4  What it says of each kind of lift: never done, done once, held for time, assisted, a variation, one taken out of
//      the library, one with no weigh-in, a set that is better at less weight.
//   5  Opened from every screen that names a lift, and Back to where the lifter was, a workout too.
//   6  Notes, and Weight and Equipment: kept from the page, with Undo, and read by the next target.
//   7  The chart: what it shows and over how long, a lighter day off its line, no day past today.
//   8  What is next, by how the lifter trains: Freestyle is asked what its workout asks, by no day of a routine; "Rest
//      longer between sets" only once the last set has dropped a quarter under the first; past the range on bodyweight,
//      a little load.
// LIFT_ONLY=1,3 runs some sections.
const { open } = require('./h');
const fails = [];
const ok = (c, m, x) => { if (!c) { fails.push(m); console.log('FAIL', m, x !== undefined ? JSON.stringify(x).slice(0, 900) : ''); } else console.log('ok  ', m); return !!c; };
const FILE = process.argv[2] || 'index.html';
const ONLY = process.env.LIFT_ONLY ? process.env.LIFT_ONLY.split(',') : null;
const run = n => !ONLY || ONLY.includes(String(n));
const wait = ms => new Promise(r => setTimeout(r, ms));
const LB = 0.45359237, TODAY = '2026-12-16'; // A Wednesday.
const day = n => new Date(Date.parse(TODAY + 'T12:00:00Z') - n * 864e5).toISOString().slice(0, 10);
const set = (w, r, more = {}) => ({ w: w * LB, r, u: 'lb', rir: null, warm: false, drop: false, ...more });
// One workout `ago` days back: { lift: [[lb, reps, ...reps]] or { sets, ...the block's own fields } }.
const work = (ago, did, more = {}) => ({ id: 's' + ago, date: day(ago), t: Date.parse(day(ago) + 'T18:00:00Z'), dayName: 'Full Body', routineId: 'R', dayId: 'd2', dayIdx: 2, pw: 1, durMin: 60, notes: '',
  ex: Object.entries(did).map(([exId, x]) => { const { sets, ...b } = Array.isArray(x) ? { sets: x } : x; return { exId, note: '', rr: [8, 10], ps: 3, sets: sets.flatMap(([w, ...rs]) => rs.map(r => set(w, r))), ...b }; }), ...more });
const PLAN = [['bench', 3, 8, 10], ['latPulldown', 3, 8, 12], ['pullup', 3, 6, 10], ['plank', 3, 30, 45]];

(async () => {
  const P = await open(FILE, { w: 390, h: 844, touch: true, clock: TODAY + 'T10:00:00' });
  P.page.setDefaultTimeout(6000);
  const ev = (f, a) => P.page.evaluate(f, a);
  const EXS = await ev(() => JSON.stringify(window.__ironlog.state.exercises.filter(e => !e.custom)));
  const be = async (sessions, more = {}) => {
    await ev(([PLAN, sessions, more, EXS]) => {
      const L = window.__ironlog, st = L.state;
      Object.assign(st.settings, { onboarded: true, unit: 'lb', rirMode: 'off', timerMode: 'off', autoDone: false });
      const it = ([exId, sets, repMin, repMax]) => ({ uid: 'u' + exId, exId, sets, repMin, repMax, rir: 2, rest: 120, ss: null });
      const days = [0, 1, 2, 3, 4, 5, 6].map(i => (i === 2 ? { id: 'd2', name: 'Full Body', rest: false, items: (more.plan || PLAN).map(it) } : { id: 'd' + i, name: 'Rest', rest: true, items: [] }));
      Object.assign(st, { routines: [{ id: 'R', name: 'One Day', schedule: 'weekly', days }], activeRoutineId: 'R', sessions, cardio: [], breaks: [], bodyweights: more.bw === undefined ? [{ id: 'w', date: sessions[0] ? sessions[0].date : '2026-12-01', kg: 80, demo: false }] : more.bw, measurements: [], injuries: [], draft: null, trash: [] });
      // The library as the suite found it: a step, a unit or a hold one part set is not the next part's.
      st.exercises = JSON.parse(EXS);
      for (const [id, x] of Object.entries(more.ex || {})) { const e = st.exercises.find(q => q.id === id); if (e) Object.assign(e, x); else st.exercises.push({ id, custom: true, ...x }); }
      L.state = L.normalize(st); Object.assign(L.ui, { tab: 'dash', todayDay: null, away: null, modal: null, pages: [], liftMk: {}, liftWhat: undefined, folds: {}, dashMore: {} }); document.getElementById('modal').hidden = true; L.invalidate(); L.saveNow(); L.render();
    }, [PLAN, sessions, more, EXS]);
    await wait(120);
  };
  const text = sel => ev(s => { const e = document.querySelector(s); return e ? e.innerText.replace(/\s+/g, ' ').trim() : null; }, sel);
  const texts = sel => ev(s => [...document.querySelectorAll(s)].map(e => e.innerText.replace(/\s+/g, ' ').trim()), sel);
  const tap = async (sel, ms = 250) => { await P.page.click(sel); await wait(ms); };
  const lift = async ex => { await ev(ex => window.__ironlog.ACT.liftOpen({ dataset: { ex } }), ex); await wait(250); };
  const fold = async t => { await P.page.locator('#view summary').filter({ hasText: t }).first().click(); await wait(200); };
  const undo = () => tap('#toast [data-act="undo"]');
  const kind = () => ev(() => window.__ironlog.ui.modal && window.__ironlog.ui.modal.kind);
  const page = () => text('#view');
  const chart = () => ev(() => { const c = window.Chart.getChart('chEx'); if (!c) return null; const d = c.data.datasets, x = c.scales.x; return { on: d[0].data.map(p => p.y), off: d[1].data.map(p => p.y), days: x.max - x.min, max: x.max, ticks: c.scales.y.ticks.map(t => t.value), n: d.length }; });
  const fits = async what => { const r = await ev(() => { const m = document.getElementById('modal'), root = m.hidden ? document.getElementById('view') : m, s = m.hidden ? document.documentElement : m.querySelector('.sheet'); return { over: s.scrollWidth - s.clientWidth, small: [...root.querySelectorAll('button,select,a.nav,input')].filter(b => { const q = b.getBoundingClientRect(); return q.width && Math.max(q.height, parseFloat(getComputedStyle(b, '::before').height) || 0) < 43.5 && !/hastip|tipi/.test(b.className); }).map(b => (b.textContent || b.id).trim().slice(0, 24) + ' ' + Math.round(b.getBoundingClientRect().height)) }; }); ok(r.over <= 0 && !r.small.length, `${what}: nothing runs off its side or is too small to tap`, r); };
  const rising = [[49, 185, 8, 8, 7], [42, 185, 8, 8, 8], [35, 185, 9, 9, 8], [28, 185, 10, 9, 9], [21, 185, 10, 10, 10], [14, 195, 8, 8, 8], [7, 195, 9, 9, 8]];
  const bench = (more = {}) => rising.map(([ago, w, ...r]) => work(ago, { bench: [[w, ...r]], ...more }));

  if (run(1)) {
    await be(bench()); await lift('bench');
    const got = await ev(() => { const L = window.__ironlog, b = L.allTimeBests('bench'); return { est: Math.round(b.est.v / 0.45359237), set: b.est.p.r }; });
    ok(await text('.lp-n .b') === `${got.est}lb` || await text('.lp-n .b') === `${got.est} lb`, 'the number at the top is the best estimate All-Time Bests has', [await text('.lp-n .b'), got]);
    ok(/^185×\d+ to 195×9 Best estimate for 1 rep/.test(await text('.lp-n .w')), 'how far it has come, in sets', await text('.lp-n .w'));
    const c = await chart(); ok(c && Math.max(...c.on) === got.est && c.on.length === 7, 'the best point of the chart is that number, a point a workout', c);
    ok(await text('#view .ph .meta') === 'Today: Full Body', 'when it comes next', await text('#view .ph .meta'));
    const next = await text('#liftNext b');
    ok(next === '195 lb for 27+ reps in 3 sets', 'what is next, in full', next);
    await fold('Records'); const rec = await page(); ok(new RegExp(`Best Estimate Dec 9, from 195×9 · 1\\.\\d+× bodyweight ${got.est}\\slb`).test(rec) && /195\slb Dec 9 9 reps 185\slb Nov 18 10 reps/.test(rec), 'Records says the same best, and the most reps at each weight', rec.slice(rec.indexOf('Records'), rec.indexOf('Records') + 400));
    ok((await texts('#view .t2 button')).join('|') === 'Heaviest 195×9 Dec 9|PRs 4 last Dec 9' || /^Heaviest 195×9 Dec 9\|PRs \d last Dec 9$/.test((await texts('#view .t2 button')).join('|')), 'the two tiles', await texts('#view .t2 button'));
    await fits('the page, Records open');
    await tap('#view .bk'); await tap('#tabs button[data-tab="today"]');
    const row = (await texts('#view .nav')).find(t => /Bench Press/.test(t)) || (await page());
    ok(/195\slb 27\+ total reps/.test(row), 'Today asks the same', row.slice(0, 300));
    await ev(() => { const L = window.__ironlog; L.ui.tab = 'dash'; L.render(); });
    // Every workout of it, the latest first, opens in History; Back.
    await lift('bench'); const rows = (await ev(() => [...document.querySelectorAll('#view [data-act="wkOpen"]')].map(e => e.innerText.replace(/\s+/g, ' ').trim()))).filter(t => /×.*,/.test(t));
    ok(rows.length === 7 && /^Dec 9 195×9, 195×9, 195×8/.test(rows[0]) && /^Oct 28 185×8, 185×8, 185×7/.test(rows[6]), 'every workout, with its sets', rows);
    await tap('#view [data-act="wkOpen"][data-id="s7"]', 400); ok(await ev(() => window.__ironlog.ui.tab) === 'history' && /Bench/.test(await page()), 'one opens in History');
  }

  if (run(2)) {
    const r = await ev(([TODAY]) => {
      const L = window.__ironlog, LB = 0.45359237, out = { said: 0, wrong: [], none: 0 };
      let seed = 7; const rnd = n => (seed = (seed * 1103515245 + 12345) % 2147483648) % n;
      const at = n => new Date(Date.parse(TODAY + 'T12:00:00Z') - n * 864e5).toISOString().slice(0, 10);
      const lifts = [['bench', 45, 300, 5], ['latPulldown', 40, 200, 10], ['legPress', 90, 600, 10], ['curl', 10, 60, 5], ['deadlift', 95, 450, 10], ['backSquat', 45, 400, 5], ['seatedDbPress', 15, 90, 5], ['cableLateral', 5, 40, 5], ['pullup', 0, 45, 5]].filter(([id]) => L.state.exercises.some(e => e.id === id));
      const st = L.state; Object.assign(st.settings, { onboarded: true, unit: 'lb', rirMode: 'off' });
      const spans = [[3, 8, 12], [3, 5, 5], [4, 6, 8], [5, 5, 5], [3, 10, 15], [2, 8, 10]];
      for (let k = 0; k < 400; k++) {
        const [id, lo, hi, by] = lifts[rnd(lifts.length)], [n, a, z] = spans[rnd(spans.length)], w = lo + by * rnd(Math.floor((hi - lo) / by) + 1);
        const plan = { sets: n, repMin: a, repMax: z, rir: 2, rest: 120 };
        const s = (ago, w, reps) => ({ id: 'x' + ago, date: at(ago), t: Date.parse(at(ago) + 'T18:00:00Z'), dayName: 'A', pw: 1, notes: '', ex: [{ exId: id, note: '', rr: [a, z], ps: n, sets: reps.map(r => ({ w, r, u: 'lb', rir: null, warm: false, drop: false })) }] });
        const some = () => Array.from({ length: n }, () => Math.max(1, a - 1 + rnd(z - a + 2)));
        Object.assign(st, { sessions: Array.from({ length: 1 + rnd(3) }, (_, i, ) => s(21 + 7 * i, w * LB, some())).reverse(), breaks: [], injuries: [], draft: null, bodyweights: [{ id: 'w', date: at(60), kg: 80, demo: false }] });
        L.invalidate(); const ask = L.askLines(id, plan, { before: at(14) }).lines[0].sg;
        if (ask.brings == null) { out.none++; continue; }
        out.said++;
        st.sessions = [...st.sessions, s(14, ask.w, Array.from({ length: n }, () => z))]; L.invalidate();
        const then = L.askLines(id, plan, { before: at(7) }).lines[0].sg;
        if (Math.abs(then.w - ask.brings) > 0.01) out.wrong.push([id, plan.sets + 'x' + a + '-' + z, w, (ask.w / LB).toFixed(1), (ask.brings / LB).toFixed(1), (then.w / LB).toFixed(1)]);
      }
      return out;
    }, [TODAY]);
    ok(r.said > 150 && !r.wrong.length, `the weight it says those reps bring is the one asked next, in ${r.said} of ${r.said} lifts (${r.none} say none)`, r);
  }

  const two = [...rising.map(([ago, w, ...r]) => work(ago, { latPulldown: { sets: [[w - 65, ...r]], mc: 'm1' } })), work(10, { latPulldown: { sets: [[80, 10, 9, 9]], mc: 'm2' } }), work(3, { latPulldown: { sets: [[80, 11, 10, 10]], mc: 'm2' } })].sort((a, b) => (a.date < b.date ? -1 : 1));
  const NAMES = { latPulldown: { machines: { m1: 'Life Fitness', m2: 'Hammer' } } };
  if (run(3)) {
    await be(two, { ex: NAMES }); await lift('latPulldown');
    const chips = await texts('#view [data-act="liftMachine"]');
    ok(chips.length === 2 && chips.some(x => /Hammer/.test(x)) && chips.some(x => /Life Fitness/.test(x)), 'its machines, by name', chips);
    ok(/Hammer/.test(await text('#view [data-act="liftMachine"][aria-pressed="true"]')), 'the one last used is shown first');
    const h = await text('.lp-n .b'), c1 = await chart();
    ok(c1.on.length === 2, 'its chart is that machine alone', c1);
    await P.page.locator('#view [data-act="liftMachine"]').filter({ hasText: 'Life Fitness' }).click(); await wait(250);
    const c2 = await chart(); ok(c2.on.length === 7 && (await text('.lp-n .b')) !== h, 'another picked: its own best and its own chart', [h, await text('.lp-n .b'), c2]);
    ok(!/^Up/.test(await text('.lp-n .w')), '"Up" is said of the machine the lift is on now, not another one', await text('.lp-n .w'));
    await fold('Records'); ok(/Life Fitness\. Each machine has its own\./.test(await page()), 'Records names the machine they are of');
    ok((await texts('#view [data-act="wkOpen"]')).filter(t => /Hammer/.test(t)).length >= 2, 'every workout names its machine');
    await tap('#view [data-act="liftNotes"]'); await P.page.fill('#mcSet', 'Seat 4'); await tap('#modal [data-act="liftNotesSave"]');
    ok(await ev(() => { const e = window.__ironlog.state.exercises.find(x => x.id === 'latPulldown'); return JSON.stringify(e.machineSet); }) === '{"m1":"Seat 4"}', 'a note is kept with the machine shown', await ev(() => window.__ironlog.state.exercises.find(x => x.id === 'latPulldown').machineSet));
    await tap('#view [data-act="liftWhatOpen"]'); ok(/Each machine has its own line\./.test(await text('#modal')), 'the chart says a line is one machine');
    await fits('Show on the Chart');
  }

  if (run(4)) {
    await be(bench()); await lift('hipThrust');
    let t = await page(); ok(/Not in your routine now/.test(t) && /Not logged yet/.test(t) && !(await P.page.$('.lp-n')) && !(await P.page.$('#liftNext')) && !(await P.page.$('.t2')), 'never done and not planned: no numbers, no target', t.slice(0, 200));
    await lift('plank'); t = await page(); ok(/Today: Full Body/.test(t) && /Not logged yet/.test(t) && !!(await P.page.$('#liftNext')), 'planned and never done: its first target', await text('#liftNext'));
    await be([work(7, { bench: [[185, 8, 8, 7]] })]); await lift('bench');
    t = await text('.lp-n'); ok(/185×8 on Dec 9/.test(t) && !(await P.page.$('.lp-c')), 'done once: its set and its day, and no chart of one point', t);
    await be([work(14, { bench: [[185, 8, 8, 8]] }), work(7, { bench: [[185, 8, 8, 8]] })]); await lift('bench');
    ok(/185×8, same as Dec 2/.test(await text('.lp-n .w')), 'the same twice is said as the same', await text('.lp-n .w'));
    // 195x6 then 175x10: the better set is the lighter one.
    await be([work(14, { bench: [[195, 6, 6]] }), work(7, { bench: [[175, 10, 10]] })]); await lift('bench');
    ok(/^Best estimate \d+ to \d+\slb/.test(await text('.lp-n .w')), 'a better set at less weight is said as what each is worth', await text('.lp-n .w'));
    await be([work(14, { plank: [[0, 40, 35, 30]] }), work(7, { plank: [[0, 50, 40, 35]] })]); await lift('plank');
    t = await page(); ok(/BW for 40s to BW for 50s Longest hold/.test(await text('.lp-n .w')) && !/\breps?\b/.test(t.replace(/How-To.*/, '')), 'a hold is said in seconds, never reps', [await text('.lp-n'), t.slice(0, 700)]);
    await tap('#view [data-act="liftWhatOpen"]'); ok((await texts('#modal .nav .a')).join('|') === 'Longest Hold|Total Seconds', 'its chart too', await texts('#modal .nav')); await tap('#modal [data-act="mClose"]');
    const as = await ev(() => (window.__ironlog.state.exercises.find(e => e.assist) || {}).id);
    await be([work(14, { [as]: [[60, 8, 8, 7]] }), work(7, { [as]: [[50, 8, 8, 8]] })]); await lift(as);
    t = await page(); ok(/Least Help/.test(t) && !/Heaviest/.test(t), 'an assisted lift: the least help, never the heaviest', t.slice(0, 500));
    // The most a lifter can add is asked of a lift that weight is added to, never of one whose weight is the machine's help (NEW-563).
    const most = async id => { await lift(id); await ev(x => window.__ironlog.ACT.equipOpen({ dataset: { ex: x } }), id); const r = await ev(() => [...document.querySelectorAll('#modal [data-lf]')].map(e => e.dataset.lf).join()); await tap('#modal [data-act="mClose"]'); return r; };
    const [mostA, mostP] = [await most(as), await most('pullup')]; ok(mostA === 'inc,jump' && mostP === 'max,inc,jump', 'an assisted lift has no "Heaviest Added" to set; a pull-up has', { mostA, mostP });
    await be([work(14, { pullup: [[25, 8, 8, 7]] }), work(7, { pullup: [[25, 9, 8, 8]] })], { bw: [] }); await lift('pullup');
    ok(/Log your bodyweight to compare sets at different weights/.test(await page()), 'no weigh-in yet: asked for where it matters');
    await tap('#view [data-act="bwOpen"]'); ok(!!(await kind()), 'and one tap away', await kind()); await tap('#modal [data-act="mClose"], #modal [data-act="mCancel"]');
    await be(bench(), { plan: PLAN.slice(1) }); await ev(() => { const e = window.__ironlog.state.exercises.find(x => x.id === 'bench'); e.archived = true; window.__ironlog.invalidate(); }); await lift('bench');
    t = await page(); ok(/Not in your library now · Last done Dec 9/.test(t) && !(await P.page.$('#liftNext')) && /7 since Oct 28/.test(t), 'taken out of the library: its past stays, with nothing asked', t.slice(0, 300));
    // A pain pause, and a lift held at its weight, say why nothing moves.
    await be(bench(), { ex: { bench: { hold: true } } }); await lift('bench'); ok(/on hold/i.test(await ev(() => (document.querySelector('#liftNext [data-tip]') || {}).dataset?.tip || '')), 'held: its i says so', await ev(() => (document.querySelector('#liftNext [data-tip]') || {}).dataset?.tip));
  }

  if (run(5)) {
    await be(bench({ latPulldown: [[120, 10, 10, 9]] }));
    // From Stats, opened far down, and Back to the same place.
    for (const tab of ['today', 'dash']) {
      await tap(`#tabs button[data-tab="${tab}"]`); await ev(() => document.querySelectorAll('#view details').forEach(d => { d.open = true; })); await wait(150);
      const b = P.page.locator('#view [data-act="liftOpen"][data-ex="bench"]').first(); ok(await b.count() > 0, `${tab}: names the lift as a button`);
      await b.scrollIntoViewIfNeeded(); const y = await ev(() => Math.round(window.__ironlog.pageY())); await b.click(); await wait(300);
      ok(/^Barbell Bench Press$/i.test(await text('#view .ph h2')) && await ev(() => window.__ironlog.pageY()) < 5, `${tab}: opens its page, from the top`, await text('#view .ph h2'));
      await tap('#view .bk'); ok(Math.abs(await ev(() => window.__ironlog.pageY()) - y) < 4 && await ev(() => window.__ironlog.ui.tab) === tab, `${tab}: Back is where it was`, [y, await ev(() => window.__ironlog.pageY())]);
    }
    await tap('#tabs button[data-tab="program"]'); await tap('#view [data-sk="program:library"] > summary'); await P.page.fill('#libQ', 'barbell bench'); await wait(150); await tap('#bLib [data-act="libOne"]'); await tap('#modal [data-act="liftOpen"]', 400);
    ok(/bench press/i.test(await text('#view .ph h2')) && !(await kind()), 'from the library, with its sheet closed', [await text('#view .ph h2'), await kind()]); await tap('#view .bk'); ok(await ev(() => window.__ironlog.ui.tab) === 'program', 'and back to Plan');
    // In a workout: a set typed is still there, and so is the place.
    await tap('#tabs button[data-tab="today"]'); await ev(() => window.__ironlog.ACT.startSession({ dataset: { day: '2' } })); await wait(300);
    await P.page.locator('.sg input[data-b="0"][data-f="r"]').first().fill('7'); await wait(100);
    await ev(() => window.__ironlog.pageTo(120)); await wait(100); const y = await ev(() => window.__ironlog.pageY());
    await tap('#view [data-act="bMenu"][data-b="0"]'); await tap('#modal [data-op="liftOpen"]', 400); ok(/bench press/i.test(await text('#view .ph h2')), 'from a workout');
    await tap('#view .bk', 400); ok(await ev(() => !!window.__ironlog.state.draft && String(window.__ironlog.state.draft.ex[0].sets[0].r)) === '7' && !!(await P.page.$('.sg')) && Math.abs(await ev(() => window.__ironlog.pageY()) - y) < 6, 'Back is the workout, the reps typed still there', [y, await ev(() => window.__ironlog.pageY()), await ev(() => window.__ironlog.state.draft && window.__ironlog.state.draft.ex[0].sets[0])]);
  }

  if (run(6)) {
    await be([...bench().slice(0, 6), work(7, { bench: { sets: [[195, 9, 9, 8]], note: 'Elbows in' } })]); await lift('bench');
    ok(/hasnote/.test(await ev(() => document.querySelector('#view [data-act="liftNotes"]').className)), 'a dot where there is a note');
    await tap('#view [data-act="liftNotes"]'); ok(/Elbows in Dec 9/.test(await text('#modal')), "what its workouts' notes said", await text('#modal')); await fits('Notes');
    await P.page.fill('#mcSet', 'Rack at 12'); await tap('#modal [data-act="mCancel"]');
    if (await kind()) await tap('#modal .btn.primary, #modal [data-act="cfYes"]'); ok(!(await ev(() => window.__ironlog.state.exercises.find(e => e.id === 'bench').machineSet)), 'Cancel keeps nothing');
    await ev(() => { const L = window.__ironlog; L.ui.modal = null; document.getElementById('modal').hidden = true; L.render(); });
    await tap('#view [data-act="liftNotes"]'); await P.page.fill('#mcSet', 'Rack at 12'); await tap('#modal [data-act="liftNotesSave"]'); await tap('#view [data-act="liftNotes"]'); ok(await ev(() => document.getElementById('mcSet').value) === 'Rack at 12', 'saved and shown again'); await tap('#modal [data-act="mCancel"]'); await undo().catch(() => 0);
    await fold('Weight and Equipment'); await tap('#view [data-act="equipOpen"]'); ok(await kind() === 'equip' && !(await P.page.$('#modal [data-act="machineOpen"]')), 'its equipment, without the machine of a workout that is not open', await kind()); await fits('Weight and Equipment');
    const was = await ev(() => window.__ironlog.askLines('bench', { sets: 3, repMin: 8, repMax: 10, rir: 2, rest: 120 }, {}).lines[0].sg.brings);
    await P.page.fill('#modal [data-lf="inc"]', '20'); await P.page.locator('#modal [data-lf="inc"]').blur(); await wait(200); await tap('#modal [data-act="mClose"]');
    ok(/steps of 20\slb/.test(await page()) && /and 215\slb is next/.test(await text('#liftNext')), 'a step changed here is the step the next target goes by', [was / LB, await text('#liftNext')]);
    await tap('#view [data-act="equipOpen"]'); await tap('#modal [data-act="liftUnit"][data-v="kg"]'); await tap('#modal [data-act="mClose"]');
    ok(/kg/.test(await text('.lp-n .b')) && /kg for/.test(await text('#liftNext b')), 'in kg, all of it is', [await text('.lp-n .b'), await text('#liftNext b')]); await undo(); ok(/lb/.test(await text('.lp-n .b')), 'with Undo', await text('.lp-n .b'));
  }

  if (run(7)) {
    const long = Array.from({ length: 60 }, (_, k) => work(7 * (60 - k), { bench: [[135 + Math.floor(k / 4) * 5, 8 + (k % 4 > 1 ? 1 : 0), 8, 8]] }));
    await be(long); await lift('bench');
    const n = [], names = await texts('#view [data-act="chartRange"]'); for (const name of names) { await P.page.locator('#view [data-act="chartRange"]').filter({ hasText: name }).first().click(); await wait(200); const c = await chart(); n.push([name, Math.round(c.days), await ev(() => { const q = window.Chart.getChart('chEx'); return q.data.datasets[0].data.filter(p => p.x >= q.scales.x.min).length; })]); }
    ok(names.join() === '6 Weeks,3 Months,Year,All' && n.map(x => x[2]).every((v, i, a) => !i || v > a[i - 1]) && n[3][2] === 60, 'its ranges, each longer than the last', n);
    for (const [k, y] of [['heavy', 205], ['lifted', 205 * 25], ['reps', 25], ['best', null]]) { await tap('#view [data-act="liftWhatOpen"]'); await tap(`#modal [data-act="liftWhat"][data-v="${k}"]`); const c = await chart(); ok(!(await kind()) && c.on.length === 60 && (y == null || c.on[59] === y), `the chart by ${await text('#view [data-act="liftWhatOpen"]')}`, c.on.slice(-3)); }
    const sum = async () => ev(() => { const c = window.Chart.getChart('chEx'), t = c.options.plugins.tooltip.callbacks, it = { datasetIndex: 0, dataIndex: 59, parsed: { x: c.data.datasets[0].data[59].x } }; return [t.title([it]), t.label(it), t.afterLabel(it)]; });
    ok(/Dec 9/.test((await sum())[0]) && /best set 205×9/.test((await sum())[1]), 'a point touched says its day and its set', await sum());
    await be([...bench().slice(0, 6), work(7, { bench: [[135, 8, 8]] }, { deload: true })]); await lift('bench'); const c = await chart(); ok(c.on.length === 6 && c.off.length === 1, 'a lighter week is a point off the line', c);
    await be([work(14, { bench: [[185, 8, 8, 8]] }), work(7, { bench: [[185, 9, 8, 8]] })]); await lift('bench'); const d = await chart(); ok(d.max <= 14, 'two workouts: the chart ends today', d);
    await P.page.setViewportSize({ width: 320, height: 640 }); await lift('bench'); await fits('the page at 320'); await P.page.setViewportSize({ width: 390, height: 844 });
  }

  if (run(8)) {
    // One lift once a week for 13 weeks, the last 4 days ago, weighed each of those days at 178 lb; the plan has it for 3 sets of 5 to 8.
    const ago = w => 4 + 7 * (12 - w), scale = Array.from({ length: 13 }, (_, w) => ({ id: 'b' + w, date: day(ago(w)), kg: 178 * LB, demo: false }));
    const weeks = (id, lb, reps, free) => Array.from({ length: 13 }, (_, w) => work(ago(w), { [id]: { sets: [[lb, ...reps(w)]], rr: [8, 12], ...(free ? { ps: undefined } : {}) } }, free ? { dayName: 'Freestyle', routineId: '', dayId: null, dayIdx: 0, free: true } : {}));
    const next = async (id, lb, was, now) => { await be(weeks(id, lb, w => (w < 11 ? was : now)), { plan: [[id, 3, 5, 8]], bw: scale }); await lift(id); return text('#liftNext'); };
    // Freestyle: every workout started blank, and Today set to start one.
    await be(weeks('pullup', 0, w => (w % 2 ? [10, 9, 9] : [9, 9, 8]), true), { plan: [['pullup', 3, 5, 8]], bw: scale });
    await ev(() => { const L = window.__ironlog; L.state.settings.todayStart = 'free'; L.invalidate(); L.render(); }); await lift('pullup');
    const f = { when: await text('#view .ph .meta'), next: await text('#liftNext') };
    await ev(async () => { const L = window.__ironlog; Object.assign(L.ui, { pages: [], tab: 'today' }); L.render(); L.ACT.startFree({ dataset: {} }); await new Promise(r => setTimeout(r, 60)); if (L.ui.modal) L.ACT.mClose({ dataset: {} }); L.ACT.pickExAdd({ dataset: { ex: 'pullup', sets: '3' } }); }); await wait(200);
    f.work = await text('#strip-0 > div'); const n = (/for (\d+)\+/i.exec(f.next || '') || [])[1];
    ok(!!n && /^Target/.test(f.work || '') && f.work.includes(n + '+'), "Freestyle: a lift's page asks the reps its workout asks", f);
    ok(!/Not in your routine|Full Body/i.test(f.when || '') && !/^Next, /i.test(f.next || ''), 'and names no day of a routine the lifter does not follow', f);
    await ev(() => { const L = window.__ironlog; L.state.draft = null; delete L.state.settings.todayStart; });
    let t = await next('bench', 185, [12, 12, 12], [12, 11, 10]); ok(!!t && !/Rest longer/.test(t), '12, 11, 10 after 12, 12, 12 is how sets go: no word to rest longer', t);
    t = await next('bench', 185, [10, 9, 9], [10, 8, 7]); ok(/Your last set at 185\slb is now 3 reps behind your first\. Rest longer between sets\./.test(t), '10, 8, 7 after 10, 9, 9: said, with how far', t);
    t = await next('plank', 0, [60, 58, 56], [60, 57, 52]); ok(!!t && !/Rest longer/.test(t), 'a hold a few seconds shorter by its last set: nothing said', t);
    // Past the range on bodyweight, in the workout: a little load, never one arm.
    await be(weeks('pullup', 0, () => [12, 11, 10]), { plan: [['pullup', 3, 5, 8]], bw: scale }); await ev(() => window.__ironlog.ACT.startSession({ dataset: { day: '2' } })); await wait(250);
    t = (/To make it harder[^|]*/.exec(await ev(() => document.querySelector('#view').innerText.replace(/\s*\n\s*/g, ' | '))) || [''])[0];
    ok(/add a little weight/i.test(t) && !/one side at a time/.test(t), 'pull-ups past the range: a little added load, not one arm', t);
    await ev(() => { window.__ironlog.state.draft = null; });
  }

  if (P.errors && P.errors.length) ok(false, 'no error on the page', P.errors.slice(0, 4));
  await P.browser.close();
  console.log(fails.length ? `${fails.length} FAILED` : 'ALL PASS');
  process.exit(fails.length ? 1 : 0);
})().catch(e => { console.log('FAIL the suite stopped:', e.message.slice(0, 700)); process.exit(1); });
