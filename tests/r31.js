// r31 (V, 2026-10-05): the second independent review. Each finding is
// reproduced with the reviewer's own inputs and must now read right: a top
// single before back-off sets; an unmarked deload on a lift trained three
// times a week; Make it lighter after an exercise was done; load-finding in
// higher rep ranges; a Strong import on a first run; double progression at
// the top of the range; a trend from three sessions in nine days; a blank
// load called a warm-up; the first-time instruction; missed weeks in the
// average; accessory stalls and the deload advice; and the polish list
// (one-number ranges, "1 reps", the RIR check after a poor check-in, the
// toast over Discard, the grey-loads card with nothing grey, the region
// minimum, an import repeated in the other unit).
// Runs on the source and again on dist/ (tests/run.js).
const { open } = require('./h');
const fails = []; const ok = (c, m, x) => { if (!c) { fails.push(m); console.log('FAIL', m, x !== undefined ? JSON.stringify(x) : ''); } else console.log('ok  ', m); };
const wait = ms => new Promise(r => setTimeout(r, ms));
const LB = 0.45359237;

// The reviewer's Strong export (rv/st/gen.py), rebuilt: Workout A and B three
// days a week for 8 weeks from Monday 2026-08-03, squat every day, the fifth
// week a deload nobody marked, one Friday missed, RPE on a few squat sets,
// ramp-up rows, a drop set, rest timers, planks and treadmill runs.
function strongCsv(weeks, name) {
  const rows = [['Date', 'Workout Name', 'Duration', 'Exercise Name', 'Set Order', 'Weight', 'Reps', 'Distance', 'Seconds', 'Notes', 'Workout Notes', 'RPE']];
  const add = (d, wn, ex, order, w, r, dist, sec, rpe) => rows.push([d + ' 18:05:12', wn, '1h 5m', ex, order, w, r, dist || 0, sec || 0, '', '', rpe || '']);
  const bench5 = [205, 210, 215, 220], sq = [245, 250, 255, 260, 0, 265, 270, 275], dl = [315, 325, 335, 345, 0, 355, 365, 375];
  const ohp = [115, 115, 120, 120, 0, 120, 125, 125], row = [155, 160, 165, 170, 0, 175, 175, 180];
  for (let wk = 0; wk < weeks; wk++) {
    const dl8 = wk === 4;
    for (const [wd, wn0] of [[0, 'Workout A'], [2, 'Workout B'], [4, 'Workout A']]) {
      if (wk === 2 && wd === 4) continue;
      const wn = name ? name(wn0) : wn0;
      const d = new Date(Date.UTC(2026, 7, 3 + 7 * wk + wd)).toISOString().slice(0, 10);
      const s = dl8 ? 205 : sq[wk];
      add(d, wn, 'Squat (Barbell)', 'W', 45, 10); add(d, wn, 'Squat (Barbell)', 'W', 135, 5); add(d, wn, 'Squat (Barbell)', 'W', 185, 3);
      for (let i = 0; i < 5; i++) {
        let r = 5, rpe = '', order = String(i + 1);
        if (wk === 7 && wd === 4 && i === 4) { r = 3; order = 'F'; }
        if ([1, 3, 6].includes(wk) && i === 4 && order !== 'F') rpe = wk !== 6 ? '8.5' : '9';
        add(d, wn, 'Squat (Barbell)', order, s, r, 0, 0, rpe);
      }
      if (wn0 === 'Workout A') {
        let sets;
        if (wk < 4) { const b = bench5[wk] + (wd === 4 ? 5 : 0); sets = Array(5).fill([b, 5]); }
        else if (dl8) sets = Array(3).fill([165, 5]);
        else { const b = 185 + 5 * (wk - 5); sets = { 5: [10, 9, 8], 6: [10, 10, 9], 7: [10, 10, 10] }[wk].map(x => [b, x]); }
        add(d, wn, 'Bench Press (Barbell)', 'W', 45, 10); add(d, wn, 'Bench Press (Barbell)', 'W', 135, 5);
        sets.forEach(([w, r], i) => add(d, wn, 'Bench Press (Barbell)', String(i + 1), w, r));
        const rw = dl8 ? 135 : row[wk]; for (let i = 0; i < 3; i++) add(d, wn, 'Bent Over Row (Barbell)', String(i + 1), rw, 8);
        [12, 11, 10].forEach((r, i) => add(d, wn, 'Lateral Raise (Dumbbell)', String(i + 1), 20, r));
        add(d, wn, 'Bicep Curl (Dumbbell)', '1', 35, 10); add(d, wn, 'Bicep Curl (Dumbbell)', '2', 35, 9); add(d, wn, 'Bicep Curl (Dumbbell)', 'D', 25, 8);
        add(d, wn, 'Rest Timer', '', 0, 0, 0, 90);
      } else {
        const o = dl8 ? 95 : ohp[wk]; for (let i = 0; i < 5; i++) add(d, wn, 'Overhead Press (Barbell)', String(i + 1), o, [3, 7].includes(wk) && i >= 3 ? 4 : 5);
        add(d, wn, 'Deadlift (Barbell)', 'W', 135, 5); add(d, wn, 'Deadlift (Barbell)', '1', dl8 ? 275 : dl[wk], 5);
        [8, 7, 6].forEach((r, i) => add(d, wn, 'Pull Up', String(i + 1), wk >= 5 ? 10 : 0, r));
        for (let i = 0; i < 3; i++) add(d, wn, 'Plank', String(i + 1), 0, 0, 0, 60);
        add(d, wn, 'Running (Treadmill)', '1', 0, 0, 2, 1200);
      }
    }
  }
  return rows.map(r => r.join(',')).join('\n');
}

(async () => {
  // ---- 1. A top single before back-off sets (the powerlifter, rv/pl/p1.js).
  {
    const P = await open('index.html', { clock: '2026-10-05T07:00:00', realStarter: true });
    const r = await P.page.evaluate(LB => {
      const L = window.__ironlog; const st = L.state; st.settings.onboarded = true;
      const R = L.routineFromTemplate('str5'); st.routines = [R]; st.activeRoutineId = R.id;
      const mk = (date, ex) => ({ id: 's' + date, date, dayIdx: 0, dayId: R.days[0].id, routineId: R.id, dayName: 'Strength A', ex: ex.map(([id, sets]) => ({ exId: id, rr: [5, 5], note: '', sets: sets.map(([w, r, rir]) => ({ w: w * LB, r, rir: rir == null ? null : rir, warm: false, drop: false })) })) });
      const five = w => Array(5).fill([w, 5]);
      st.sessions = [mk('2026-09-21', [['backSquat', five(325)], ['bench', five(225)], ['bbRow', five(185)]]),
        mk('2026-09-25', [['backSquat', five(330)], ['bench', five(230)], ['bbRow', five(190)]]),
        mk('2026-09-30', [['backSquat', [[405, 1, 1], ...five(335)]], ['bench', [[275, 1, 0], [230, 5], [230, 5], [230, 5], [230, 4], [230, 4]]], ['bbRow', five(195)]])];
      L.state = L.normalize(st);
      // A 5 lb step set on the barbell lifts, as these cases were written (the default by equipment, 10 lb since r68, is tests/r68.js section 4).
      for (const e of L.state.exercises) if (['backSquat', 'bench', 'bbRow'].includes(e.id)) e.inc = 5 * LB;
      L.invalidate(); L.saveNow();
      const plan = { sets: 5, repMin: 5, repMax: 5, rir: 2, rest: 180, inc: 5 * LB };
      const sq = L.suggest('backSquat', plan), be = L.suggest('bench', plan);
      const I = L.IDX();
      return { sq: { w: Math.round(sq.w / LB), text: sq.text, lastR: sq.lastR }, be: { w: Math.round(be.w / LB), text: be.text, lastR: be.lastR },
        prs: I.prs.filter(p => p.date === '2026-09-30').map(p => [p.exId, p.type]), sqBest: Math.round(I.exStats.backSquat.bestAll / LB),
        sqTrend: { word: I.exStats.backSquat.trend.word, n: I.exStats.backSquat.trend.n }, bench: window.__t.lift('bench').said };
    }, LB);
    ok(r.sq.w === 340 && !/Drop to|below your/.test(r.sq.text), 'squat 405 x 1 then 335 x 5 x 5: the target builds on the 5 x 5 (340 lb), never "drop to 345"', r.sq);
    ok(JSON.stringify(r.sq.lastR) === '[5,5,5,5,5]', 'grey reps follow the five working sets, not the single', r.sq.lastR);
    ok(r.be.w === 230 && !/225/.test(r.be.text), 'bench 275 x 1 then 230 x 5,5,5,4,4: same 230 lb, beat the reps (not 225)', r.be);
    ok(r.prs.some(p => p[0] === 'backSquat') && r.sqBest >= 405, 'the single still counts for bests and PRs', r);
    // Re-review: the heavy set done twice (two singles, two triples) is still a top set (rv/pl/p3.js).
    const r2 = await P.page.evaluate(LB => {
      const L = window.__ironlog; const st = L.state; const R = st.routines[0];
      const mk = (date, sets) => ({ id: 'q' + date, date, dayIdx: 0, dayId: R.days[0].id, routineId: R.id, dayName: 'Strength A', ex: [{ exId: 'backSquat', rr: [5, 5], note: '', sets: sets.map(([w, r, rir]) => ({ w: w * LB, r, rir: rir == null ? null : rir, warm: false, drop: false })) }] });
      const plan = { sets: 5, repMin: 5, repMax: 5, rir: 2, rest: 180, inc: 5 * LB }; const five = w => Array(5).fill([w, 5]);
      const run = (sets, from) => { st.sessions = [mk('2026-09-25', five(from || 330)), mk('2026-09-30', sets)]; L.state = L.normalize(st); L.invalidate(); const g = L.suggest('backSquat', plan); return { w: Math.round(g.w / LB), text: g.text }; };
      // B after 220 x 5 x 5, so the 225s are the lift's usual and the session sets the target; Bu after 330 x 5 x 5, where they are far under it (r54, V's one rule).
      const out = { A: run([[405, 1, 1], [405, 1, 1], ...five(335)]), B: run([[255, 3], [255, 3], ...five(225)], 220), Bu: run([[255, 3], [255, 3], ...five(225)]), C: run([[365, 4, 2], ...five(335)]) };
      // A 3-5 plan (what an import gives a 5 x 5 squat): 385 x 2, then 335 x 5 x 5 (rv/pl/p6.js).
      st.sessions = [mk('2026-09-25', five(330)), mk('2026-09-30', [[385, 2], ...five(335)])]; L.state = L.normalize(st); L.invalidate();
      const d = L.suggest('backSquat', { ...plan, repMin: 3, repMax: 5 }); out.D = { w: Math.round(d.w / LB), text: d.text, lastR: d.lastR };
      // Unmarked warm-ups done twice at a light load, then one working set (a deadlift): the working set is the work.
      st.sessions = [mk('2026-09-30', [[135, 5], [135, 5], [225, 3], [345, 5]])]; L.state = L.normalize(st); L.invalidate();
      const e = L.suggest('backSquat', { sets: 1, repMin: 3, repMax: 5, rir: 2, rest: 180, inc: 5 * LB }); out.E = Math.round(e.w / LB);
      // Fourth pass: weighted pull-ups with lighter back-offs, at 180 lb bodyweight (rv/fmt/cases1.js).
      st.bodyweights = [{ id: 'bw1', date: '2026-09-01', kg: 180 * LB }];
      const pu = (date, sets) => ({ id: 'p' + date, date, dayIdx: 0, dayId: R.days[0].id, routineId: R.id, dayName: 'Strength A', ex: [{ exId: 'pullup', rr: [5, 8], note: '', sets: sets.map(([w, r]) => ({ w: w * LB, r, rir: null, warm: false, drop: false })) }] });
      st.sessions = [pu('2026-09-14', [[45, 5], [25, 8], [25, 8], [25, 8]]), pu('2026-09-21', [[45, 5], [25, 8], [25, 8], [25, 8]]), pu('2026-09-28', [[50, 5], [25, 8], [25, 8], [25, 8]])];
      L.state = L.normalize(st); L.invalidate();
      const pp = { sets: 4, repMin: 5, repMax: 8, rir: 1, rest: 180, inc: 5 * LB }; const g = L.suggest('pullup', pp); out.PU = { w: Math.round(g.w / LB), text: g.text };
      // A reverse pyramid: grey reps never ask, at the top load, for reps done at a lighter one.
      st.sessions = [{ id: 'rp', date: '2026-09-28', dayIdx: 0, dayId: R.days[0].id, routineId: R.id, dayName: 'Strength A', ex: [{ exId: 'bench', rr: [6, 10], note: '', sets: [[225, 7], [205, 8], [185, 10]].map(([w, r]) => ({ w: w * LB, r, rir: null, warm: false, drop: false })) }] }];
      L.state = L.normalize(st); L.invalidate();
      const blk = L.newBlock('bench', { sets: 3, repMin: 6, repMax: 10, rir: 1, rest: 120, inc: 5 * LB }, {});
      out.RP = { w: Math.round(blk.sw / LB), grey: blk.sets.filter(x => !x.warm).map((x, i) => L.greyR(blk, blk.sets.indexOf(x))) };
      return out;
    }, LB);
    ok(r2.PU.w === 25 || r2.PU.w === 30, 'weighted pull-up +50 x 5 then +25 x 8 x 3 at 180 lb bodyweight: the back-offs at +25 are the work, never +50 for every set', r2.PU);
    ok(r2.RP.grey[0] === 7 && r2.RP.grey.slice(1).every(v => v <= 7), 'reverse pyramid 225 x 7, 205 x 8, 185 x 10: grey reps at 225 never ask for 8 or 10', r2.RP);
    ok(r2.C.w === 340 && !/365/.test(r2.C.text.replace(/^Last[^.]*\./, '')), 'one top set of 365 x 4 then 335 x 5 x 5: 340 for the back-offs, never five sets at 365 (rv/pl/p5.js)', r2.C);
    ok(r2.D.w === 340 && !/385/.test(r2.D.text.replace(/^Last[^.]*\./, '')), '385 x 2 then 335 x 5 x 5 on a 3-5 plan: 340, never "beat 2 reps at 385"', r2.D);
    ok(r2.E === 350, 'two unmarked warm-ups at 135 then 345 x 5: the target builds on 345', r2.E);
    ok(r2.A.w === 340 && !/Drop|below/.test(r2.A.text), 'two singles at 405 then 335 x 5 x 5: still 340, never "drop to 345"', r2.A);
    ok(r2.B.w === 230 && !/Drop|below/.test(r2.B.text), 'two triples at 255 then 225 x 5 x 5: 230 for 5s, never "drop to 230"', r2.B);
    ok(r2.Bu.w === 335 && /^Last \(Sep 30, below usual\)/.test(r2.Bu.text) && !/Drop/.test(r2.Bu.text), 'the same after 330 x 5 x 5: the 225s are far under the usual, so the target from 330 repeats (r54, V\'s one rule), never "drop to 230"', r2.Bu);
    // ---- 7. Three sessions in nine days are not a trend.
    ok(r.sqTrend.word === 'early' && /You get an arrow after 7 workouts over 4 weeks or more, if the change is clear\./.test(r.bench), 'three sessions over 9 days give no trend, and the lift says what a trend needs', { t: r.sqTrend, h: r.bench });
    ok(!/over 6 weeks/.test(r.bench), 'no "over 6 weeks" for data that spans 9 days', r.bench);
    // The 5 x 5 plan reads as one number of reps, in the session and its texts.
    const blk = await P.page.evaluate(() => { const L = window.__ironlog; L.ui.tab = 'today'; L.render(); const b = document.querySelector('.hero [data-act="startSession"]:not([data-light])'); b.click(); return [...document.querySelectorAll('section.block .bh-sub p.small')].map(s => s.innerText).join(' | '); });
    ok(/5\s*×\s*5\b/.test(blk) && !/5-5/.test(blk), 'a 5 x 5 plan shows "5×5", never "5×5-5"', blk.slice(0, 200));
    ok(P.errors.length === 0, 'no page errors (powerlifter)', P.errors);
    await P.browser.close();
  }

  // ---- 2. An unmarked deload on a lift trained 3 times a week, viewed right after it.
  {
    const P = await open('index.html', { clock: '2026-09-06T10:00:00', realStarter: true });
    const { page } = P; const ev = (f, a) => page.evaluate(f, a);
    await ev(() => { const L = window.__ironlog; L.state.settings.onboarded = true; L.saveNow(); });
    await ev(csv => window.__ironlog.impStart({ text: csv }), strongCsv(5)); await wait(300);
    await ev(() => window.__ironlog.ACT.impGo()); await wait(200);
    const a = await ev(LB => {
      const L = window.__ironlog; const I = L.IDX(); const x = I.byEx.backSquat; const s = I.exStats.backSquat;
      return { dl: x.filter(q => q.date >= '2026-08-31').map(q => [q.date, Math.round(q.topL / LB), !!q.auto, !!q.keep]), word: s.trend.word, light: Object.keys(I.lightWk), head: window.__t.lift('backSquat').said };
    }, LB);
    ok(a.dl.length === 3 && a.dl.every(q => q[2] && !q[3]), 'all three squat sessions of the deload week read as lighter, not as a new level', a.dl);
    ok(a.light.includes('2026-08-31'), 'that week is a lighter week', a.light);
    ok(!['down', 'flat'].includes(a.word), 'right after it the squat reads neither down nor as no gain', { word: a.word, h: a.head });
    ok(P.errors.length === 0, 'no page errors (deload)', P.errors);
    await P.browser.close();
  }

  // ---- 5. A Strong import on a first run makes its routine from the file.
  {
    const P = await open('index.html', { touch: true, clock: '2026-09-28T07:00:00', realStarter: true });
    const { page } = P; const ev = (f, a) => page.evaluate(f, a);
    await ev(csv => window.__ironlog.impStart({ text: csv }), strongCsv(8)); await wait(300);
    await ev(() => window.__ironlog.ACT.impGo()); await wait(300);
    const a = await ev(() => {
      const L = window.__ironlog; const st = L.state; const R = st.routines.find(r => r.id === st.activeRoutineId);
      const tr = R.days.filter(d => !d.rest);
      const linked = st.sessions.filter(s => s.routineId === R.id).length;
      const sq = tr.map(d => d.items.find(i => i.exId === 'backSquat'));
      const bi = tr.map(d => d.items.find(i => i.exId === 'bench')).find(Boolean); const bench = bi && [bi.sets, bi.repMin, bi.repMax];
      L.ui.tab = 'dash'; L.render(); document.querySelectorAll('#view details').forEach(d => { d.open = true; }); const dash = document.getElementById('view').innerText.replace(/\s+/g, ' '); // adherence is in Consistency (V 2026-10-13): 3.0 says "Planned workouts, N weeks: X of Y"
      L.ui.tab = 'today'; L.render(); const hero = (document.querySelector('.hero') || {}).innerText || '';
      return { sqRir: sq.map(i => i && i.rir), bench, routines: st.routines.map(r => r.name), name: R.name, days: R.days.map(d => d.rest ? 'Rest' : d.name), items: tr.map(d => d.items.map(i => i.exId)), sq: sq.map(i => i && [i.sets, i.repMin, i.repMax]),
        linked, n: st.sessions.length, coach: L.coach().text, dash, hero: hero.replace(/\s+/g, ' '), toast: document.getElementById('toast').innerText, tab: L.ui.tab };
    });
    ok(a.name === 'From your log' && a.routines.length === 1, 'the starter nobody picked is replaced by a routine made from the import', a.routines);
    ok(a.days.filter(d => d !== 'Rest').sort().join() === 'Workout A,Workout B' && a.days.length === 5, 'its days are the file\'s workouts, with rest days for 3 a week (a 5-day cycle of 2 workouts)', a.days);
    ok(a.items.every(l => l.includes('backSquat')) && a.items.some(l => l.includes('bench')) && a.items.some(l => l.includes('deadlift')) && !a.items.flat().includes('latPulldown'), 'each day keeps the lifts done on it, nothing never done', a.items);
    ok(a.sq.every(i => i && i[0] === 5 && i[1] === 3 && i[2] === 5), 'squat: 5 sets in a range around the usual 5 reps', a.sq);
    ok(a.sqRir.every(q => q >= 1), 'one failure set in the file does not make the plan go to failure (squat RIR stays at the default)', a.sqRir);
    ok(!/below target|is getting/.test(a.coach), 'the coach does not call the importer below a target fitted from their own log', a.coach);
    ok(JSON.stringify(a.bench) === '[3,8,10]', 'bench moved from 5 x 5 to 3 sets of 8 to 10 three weeks ago: the routine has the program now (3 x 8-10)', a.bench);
    ok(/Planned workouts, \d+ weeks? \d+ of \d+(?![.\d])/.test(a.dash), 'adherence counts are whole numbers', (a.dash.match(/Planned workouts.{0,30}/) || [''])[0]);
    ok(a.linked === a.n, 'every imported session joins its day, so the cycle, streak and adherence read them', { linked: a.linked, n: a.n });
    ok(!/Lat Pulldown/.test(a.coach) && !/Lat Pulldown/.test(a.dash), 'the coach never asks for sets on a lift never done', a.coach);
    ok(!/Planned workouts, \d+ weeks? (11 of 16)|\b69%/.test(a.dash), 'adherence is not measured against a routine never picked', (a.dash.match(/Planned workouts.{0,30}/) || [''])[0]);
    // r35: the day list left the card, so only the title (shown in capitals) names the day.
    ok(/Workout [AB]/i.test(a.hero) && !/Upper A/i.test(a.hero), 'Today offers the next workout from the file', a.hero.slice(0, 160));
    ok(/Your routine: [^.]*Workout A/.test(a.toast) && /Change it in Plan\./.test(a.toast), 'a note says the routine was made from the import and where to change it', a.toast);
    ok(P.errors.length === 0, 'no page errors (import)', P.errors);
    await P.browser.close();
  }
  // ---- 5b. Strong's default names ("Morning Workout"), after Log a workout now: days by their lifts, targets from its plan.
  {
    const P = await open('index.html', { touch: true, clock: '2026-09-28T07:00:00', realStarter: true });
    const { page } = P; const ev = (f, a) => page.evaluate(f, a);
    await ev(csv => window.__ironlog.impStart({ text: csv }), strongCsv(8, () => 'Morning Workout')); await wait(300);
    await ev(() => window.__ironlog.ACT.impGo()); await wait(300);
    const a = await ev(() => {
      const L = window.__ironlog; const st = L.state; const R = st.routines.find(r => r.id === st.activeRoutineId); const tr = R.days.filter(d => !d.rest);
      const plan = L.plannedSets(R);
      const over = Object.keys(plan).filter(m => { const t = L.targetNow(m); return t && t.lo > Math.floor((plan[m] || 0) + 1e-9); });
      return { name: R.name, days: tr.map(d => d.name), items: tr.map(d => d.items.map(i => i.exId)), linked: st.sessions.filter(s => s.routineId === R.id).length, n: st.sessions.length, over, modal: L.ui.modal && L.ui.modal.kind, coach: L.coach().text };
    });
    ok(a.name === 'From your log' && a.days.join() === 'Day A,Day B' && !a.modal, 'generic workout names: the days are found from the lifts in them (Day A, Day B)', a);
    ok(a.items.some(l => l.includes('bench') && !l.includes('deadlift')) && a.items.some(l => l.includes('deadlift') && !l.includes('bench')), 'each day has its own lifts', a.items);
    ok(a.linked === a.n, 'every session joins its day by its lifts', { linked: a.linked, n: a.n });
    ok(a.over.length === 0, 'the targets follow the routine made from the import: none asks more than it plans', a.over);
    await P.browser.close();
  }
  // ---- 5c. Nothing repeats (three different sessions, no names): the picker opens and says why.
  {
    const P = await open('index.html', { touch: true, clock: '2026-09-28T07:00:00', realStarter: true });
    const { page } = P; const ev = (f, a) => page.evaluate(f, a);
    await ev(t => window.__ironlog.impStart({ text: t }), 'Sep 1\nBench press 185x8, 185x8\n\nSep 3\nSquat 225x5, 225x5\n\nSep 5\nDeadlift 315x5'); await wait(300);
    await ev(() => window.__ironlog.ACT.impGo()); await wait(300);
    const a = await ev(() => { const L = window.__ironlog; const m = L.ui.modal; return { kind: m && m.kind, imported: m && m.imported, t: document.getElementById('modal').innerText, n: L.state.sessions.length }; });
    ok(a.kind === 'templates' && a.imported && /Pick the one you follow/.test(a.t) && a.n === 3, 'when no day repeats the routine picker opens and says why', a);
    await page.click('#modal [data-act="tplPick"][data-k="full3"]'); await page.click('#modal [data-act="whenAny"]'); await wait(200);
    const b = await ev(() => { const L = window.__ironlog; return { name: L.state.routines.find(r => r.id === L.state.activeRoutineId).name, n: L.state.routines.length }; });
    ok(b.n === 1 && /Full body/.test(b.name), 'the pick replaces the starter', b);
    await P.browser.close();
  }

  // ---- 3, 8, 9, 12: the session flows.
  {
    const P = await open('index.html', { touch: true, clock: '2026-10-05T07:00:00', realStarter: true });
    const { page } = P; const ev = (f, a) => page.evaluate(f, a);
    await ev(() => { const L = window.__ironlog; L.state.settings.onboarded = true; L.saveNow(); L.ui.tab = 'today'; L.render(); });
    // 12. The grey-loads card only shows when there is a grey load.
    await ev(() => window.__ironlog.toast('Upper / lower, 4 days is ready'));
    await page.click('.hero [data-act="startSession"]:not([data-light])'); await wait(200);
    const s0 = await ev(() => { const L = window.__ironlog; const d = L.state.draft; return { card: !!document.getElementById('loadAsk'), toast: document.getElementById('toast').hidden, first: d.ex.map(b => b.hint), names: d.ex.map(b => b.exId) }; });
    ok(!s0.card, 'a first session with nothing suggested has no "suggested loads show in grey" card', s0);
    ok(s0.toast, 'the routine note goes when the session starts, so it never covers the title and Discard', s0.toast);
    // 9. The first-time line asks for one load, and fits bodyweight lifts.
    const ft = await ev(() => { const L = window.__ironlog; const p = { sets: 3, repMin: 8, repMax: 12, rir: 3, rest: 90, inc: 5 * 0.45359237 };
      return { w: L.suggest('legPress', p).text, bw: L.suggest('pushup', p).text, as: L.suggest('assistPullup', p).text, five: L.suggest('legPress', { ...p, repMin: 5, repMax: 5, rir: 2 }).text }; });
    ok(ft.w === 'Pick a weight for 8 to 12 reps. Stop with about 3 reps to spare.', 'first time: a load for 8 to 12 reps with 3 to spare, in one short line (V, 2026-11-14: never "about 15 times")', ft.w);
    ok(!/load you|\bweight\b/i.test(ft.bw) && /bodyweight/i.test(ft.bw), 'first time on push-ups: no load to pick', ft.bw);
    ok(/help/.test(ft.as) && !/load you|weight you|pick a weight/i.test(ft.as), 'first time on an assisted machine: set the help', ft.as);
    ok(/for 5 reps\./.test(ft.five) && !/5 to 5/.test(ft.five), 'a one-number range reads "5 reps", never "5 to 5"', ft.five);

    // 3. Make it lighter after an exercise is done keeps that exercise full.
    const ml = await ev(() => {
      const L = window.__ironlog; const d = L.state.draft; const b = d.ex[0];
      b.plan.repMin = 6; b.plan.repMax = 10; for (const x of b.sets) { if (x.warm) continue; x.w = 185 * 0.45359237; x.r = 10; x.done = true; }
      const n0 = b.sets.filter(x => !x.warm).length;
      d.chk = { sleep: 1, energy: 1 }; L.render(); L.ACT.makeLight();
      return { light0: !!b.light, dLight: !!d.light, sets0: b.sets.filter(x => !x.warm && x.done).length, n0, others: d.ex.slice(1).map(x => !!x.light), name: d.dayName, card: (document.getElementById('readyCard') || {}).innerText || '', cal: L.calDueIdx(d) };
    });
    ok(!ml.light0 && !ml.dLight && ml.sets0 === ml.n0 && ml.others.every(Boolean), 'Make It Lighter changes only the exercises not started; the session is not marked lighter', ml);
    ok(/are lighter now/.test(ml.card) && !/\(lighter\)/.test(ml.name), 'the check-in says it was made lighter instead of offering it again', ml.card);
    ok(ml.cal === -1, 'no "take one set to failure" after two low check-in answers', ml.cal);
    const exId = await ev(() => window.__ironlog.state.draft.ex[0].exId);
    await ev(() => { const L = window.__ironlog; const d = L.state.draft; d._leftAsked = true; d._rampAsked = true; L.ACT.finish(); });
    await wait(200);
    if (await ev(() => (window.__ironlog.ui.modal || {}).kind === 'finish')) { await ev(() => document.querySelector('#modal [data-act="finSave"]').click()); await wait(200); }
    const nx = await ev(id => { const L = window.__ironlog; const s = L.state.sessions[L.state.sessions.length - 1]; const p = { sets: 4, repMin: 6, repMax: 10, rir: 1, rest: 90, inc: 5 * 0.45359237 }; const g = L.suggest(id, p);
      return { sLight: !!s.light, b0: !!s.ex[0].light, w: Math.round(g.w / 0.45359237), text: g.text }; }, exId);
    ok(!nx.sLight && !nx.b0 && nx.w > 185 && !/Beat/.test(nx.text), 'next time the exercise done at full effort adds load (every set reached 10)', nx);
    await ev(() => window.__ironlog.ACT.mClose && window.__ironlog.ACT.mClose());

    // 8. A forgotten load is asked about as a missing load, not as a warm-up.
    const fl = await ev(() => {
      const L = window.__ironlog; L.ACT.startFree(); if (L.ui.modal) L.ACT.mClose(); const d = L.state.draft;
      d.ex = [L.newBlock('machPress', { sets: 2, repMin: 8, repMax: 12, rir: 1, rest: 0 })];
      const w = d.ex[0].sets.filter(x => !x.warm); w[0].w = null; w[0].r = 8; w[0].done = true; w[1].w = 100 * 0.45359237; w[1].r = 8; w[1].done = true; d.ex[0].sw = null;
      d._leftAsked = true; L.ACT.finish(); const m = L.ui.modal, el = document.getElementById('modal');
      return { kind: m && m.kind, add: !!el.querySelector('[data-act="finWeight"]'), said: el.innerText.replace(/\s+/g, ' ') };
    });
    ok(fl.kind === 'finish' && fl.add && /No weight/i.test(fl.said) && !/ramp|warm/i.test(fl.said), 'a set ticked with no load: "Add the missing loads?" comes first, never "these look like ramp-up sets"', fl);
    ok(P.errors.length === 0, 'no page errors (session flows)', P.errors);
    await P.browser.close();
  }

  // ---- 4, 6, 10, 11, 12: the numbers.
  {
    const P = await open('index.html', { clock: '2026-10-05T07:00:00', realStarter: true, rir: 'on' });
    const r = await P.page.evaluate(LB => {
      const L = window.__ironlog; const st = L.state; st.settings.onboarded = true;
      const R = L.routineFromTemplate('full3'); st.routines = [R]; st.activeRoutineId = R.id;
      const ses = (date, list) => ({ id: 's' + date + Math.random(), date, dayIdx: 0, dayId: R.days[0].id, routineId: R.id, dayName: 'Day 1', ex: list.map(([id, sets, rr]) => ({ exId: id, rr: rr || null, note: '', sets: sets.map(([w, r, rir]) => ({ w: w * LB, r, rir: rir == null ? null : rir, warm: false, drop: false })) })) });
      const p8 = { sets: 3, repMin: 8, repMax: 12, rir: 1, rest: 90, inc: 5 * LB };
      const one = sets => { st.sessions = [ses('2026-10-01', [['legPress', sets]])]; L.state = L.normalize(st); L.invalidate(); const g = L.suggest('legPress', p8); return { w: Math.round(g.w / LB), text: g.text }; };
      const out = { lp25: one([[90, 25], [90, 25], [90, 25]]), lp12: one([[90, 12, 5], [90, 12, 5], [90, 12, 5]]) };
      // 6. Double progression at the top of the range: set 1 at 10, more reps on sets 2 to 4 each week.
      const reps = [[10, 9, 9, 8], [10, 9, 9, 8], [10, 10, 9, 8], [10, 10, 9, 8], [10, 10, 9, 9], [10, 10, 10, 9]];
      st.sessions = reps.map((rs, i) => ses(['2026-08-24', '2026-08-31', '2026-09-07', '2026-09-14', '2026-09-21', '2026-09-28'][i], [['bench', rs.map(r => [185, r]), [6, 10]], ['hangingLegRaise', [[0, 15], [0, 15], [0, 9]], [8, 15]]]));
      L.state = L.normalize(st); L.invalidate();
      const I = L.IDX(); out.bench = { word: I.exStats.bench.trend.word, line: I.exStats.bench.trend.line };
      out.coach = L.coach();
      // Re-review: a perfectly flat isolation lift shows no gain (rounding never hides it), and a small steady rise reads as up.
      const days = []; for (let i = 0; i < 18; i++) days.push(new Date(Date.UTC(2026, 7, 3 + Math.floor(i / 2) * 7 + (i % 2) * 3)).toISOString().slice(0, 10));
      st.sessions = days.map(d => ses(d, [['dbCurl', [[35, 10], [35, 9]], [8, 12]], ['dbLateral', [[20, 12], [20, 11], [20, 10]], [10, 15]]]));
      L.state = L.normalize(st); L.invalidate(); out.flat = ['dbCurl', 'dbLateral'].map(id => L.IDX().exStats[id].trend.word);
      st.sessions = [0, 1, 2, 3, 4, 5, 6, 7].map(i => ses(['2026-08-10', '2026-08-17', '2026-08-24', '2026-08-31', '2026-09-07', '2026-09-14', '2026-09-21', '2026-09-28'][i], [['bench', [[100 + 0.25 * i, 8], [100 + 0.25 * i, 8], [100 + 0.25 * i, 8]], [6, 10]]]));
      L.state = L.normalize(st); L.invalidate(); L.saveNow(); out.slow = window.__t.lift('bench').said;
      // 10. Two weeks trained of the last four, every other one missed; and back after three weeks off.
      const last4 = dates => { st.sessions = dates.map(d => ses(d, [['bench', [[185, 8], [185, 8], [185, 8]]]])); L.state = L.normalize(st); L.invalidate();
        const avg = L.actualAvg4(); return { weeks: avg && avg._weeks, missed: avg && avg._missed, coach: L.coach().text, why: L.coach().why, txt: avg && L.avgWeeksTxt(avg) }; };
      out.avg = last4(['2026-08-25', '2026-09-08', '2026-09-22']); out.off = last4(['2026-09-01', '2026-09-29']);
      out.lib = ['t bar row', 'tbar', 'T-bar'].map(q => L.libFiltered(q, '', '', '').map(e => e.name)); out.libDb = L.libFiltered('db curl', '', '', '').map(e => e.name);
      out.span = [L.repSpan(5, 5, '-'), L.repSpan(8, 12, '-'), L.rangeWords({ repMin: 5, repMax: 5 })];
      return out;
    }, LB);
    ok(r.lp25.w >= 105 && r.lp25.w <= 115, 'leg press 3 x 25 at 90 lb on 8-12: the next load jumps to fit the range (105-115 lb), not +5 lb', r.lp25);
    ok(r.lp12.w >= 100, 'leg press 3 x 12 at RIR 5: more than one step (100 lb or more)', r.lp12);
    ok(!['down', 'flat'].includes(r.bench.word), 'bench at 185 adding reps to sets 2 to 4 for six weeks is never said to show no gain', r.bench);
    ok(r.bench.line[5] > r.bench.line[0], 'its trend line rises with the back-set reps', r.bench.line);
    ok(r.coach.tone !== 'red', 'no red deload call from lifts that hold', r.coach);
    ok(r.flat.join() === 'flat,flat', 'curls and lateral raises identical for 8 weeks show no gain', r.flat);
    ok(/Up over/.test(r.slow) && !/No clear change/.test(r.slow), 'a small steady rise reads as up, not "no clear change" beside a range above zero', r.slow);
    ok(r.avg.weeks === 2 && r.avg.missed === 2 && /^Get a workout in every week\./.test(r.avg.coach) && /^2 of the last 4 weeks had none\./.test(r.avg.why), 'two weeks trained of four: the coach says so before any set count', r.avg);
    ok(/2 weeks you trained of the last 4/.test(r.avg.txt), 'the average says which weeks it covers', r.avg.txt);
    ok(r.off.weeks === 1 && r.off.missed === 0 && !/Get a workout in every week|weeks had none/.test(r.off.coach), 'three weeks off are a break, not weeks missed: the weeks are judged from the return', r.off);
    ok(r.lib.every(n => n.includes('Landmine T-Bar Row')) && r.libDb.includes('DB Curl'), 'library search ignores hyphens and spaces: "t bar row", "tbar", and "T-bar" find Landmine T-Bar Row; "db curl" finds DB Curl', r.lib);
    ok(r.span[0] === '5' && r.span[1] === '8-12' && r.span[2] === 'target of 5', 'one-number ranges read as one number', r.span);
    ok(P.errors.length === 0, 'no page errors (numbers)', P.errors);
    await P.browser.close();
  }

  // ---- 12/13. The same file imported again in the other unit is all duplicates; the region table shows minimums.
  {
    const P = await open('index.html', { clock: '2026-09-28T07:00:00', realStarter: true });
    const { page } = P; const ev = (f, a) => page.evaluate(f, a);
    await ev(() => { const L = window.__ironlog; L.state.settings.onboarded = true; L.saveNow(); });
    await ev(csv => window.__ironlog.impStart({ text: csv }), strongCsv(3)); await wait(300);
    await ev(() => window.__ironlog.ACT.impGo()); await wait(200);
    const n1 = await ev(() => window.__ironlog.state.sessions.length);
    await ev(csv => window.__ironlog.impStart({ text: csv }), strongCsv(3)); await wait(300);
    const d = await ev(() => { const L = window.__ironlog; const m = L.ui.modal; m.unit = m.unit === 'kg' ? 'lb' : 'kg'; const b = L.impBuild(m); return { fresh: b.sessions.length, dup: b.dup }; });
    ok(n1 > 0 && d.fresh === 0 && d.dup >= n1, 'the same file again with the other unit chosen: every session skipped as already in the log', { n1, d });
    await ev(() => window.__ironlog.ACT.mClose());
    const t = await ev(() => { const L = window.__ironlog; L.ui.tab = 'dash'; L.ui.folds['dash:volume'] = true; L.render(); const c = window.Chart && window.Chart.getChart(document.getElementById('chRadar')); return c ? c.data.datasets.map(d => d.label).join(' | ') : ''; });
    ok(/Minimum/i.test(t) && !/\d-\d{2}\b/.test(t), 'the radar gives each region\'s minimum, not a sum of ranges like 14-66', t.slice(0, 200));
    await P.browser.close();
  }

  // ---- r31.1: a quiet notice on what the suggestions are, on the first-run page, in Settings and the Guide.
  {
    const P = await open('index.html', { clock: '2026-10-05T07:00:00', realStarter: true, w: 320, h: 700 });
    const ev = (f, a) => P.page.evaluate(f, a);
    const a = await ev(() => { const L = window.__ironlog; try { localStorage.setItem('ironlog.v1.obAcct', 'later'); } catch (e) { /* none */ } L.render(); const o = document.getElementById('obSafety'); return { ob: o ? o.innerText : '', over: (document.getElementById('page')||document.documentElement).scrollWidth > window.innerWidth }; });
    const b = await ev(() => { const L = window.__ironlog; L.state.settings.onboarded = true; L.state.sessions = []; L.ui.tab = 'settings'; L.render(); L.ACT.setOpen({ dataset: { g: 'more' } }); const s = document.getElementById('safety');
      L.ACT.guideOpen && L.ACT.guideOpen({ dataset: {} }); const g = document.getElementById('modal') ? document.getElementById('modal').innerText : '';
      return { set: s ? s.innerText + ' ' + (s.querySelector('.tipi') || { getAttribute: () => '' }).getAttribute('data-tip') : '', tip: L.SAFETY_TXT, guide: /estimates from your log, not medical or coaching advice/i.test(g) || /estimates from your log, not medical or coaching advice/.test(document.body.innerHTML) }; });
    ok(/Suggestions are estimates, not advice/.test(a.ob), 'first-run page: one short line says suggestions are estimates, not advice (the full notice on a tap)', a.ob);
    ok(/not medical or coaching advice/.test(b.set) && /and stop on pain/i.test(b.set), 'Settings, Your data: what suggestions are, beside the privacy line (and stop if it hurts in its i since r69)', b.set);
    ok(/doctor/.test(b.tip) && /own risk/.test(b.tip) && !/\u2014/.test(b.tip), 'its i says: estimates that can be wrong, technique and safety bars, and stop if it hurts, a doctor before starting, at your own risk (no em dash)', b.tip);
    ok(!a.over, 'no sideways scroll at 320 px with the notice');
    await P.browser.close();
  }
  // ---- r31.2: Muscles averages a chosen number of weeks (V: one week says little about balance; 2026-12-13: a time
  // window is not bloat). Since 2.90 the choice sets the radar, the bars and the one action together.
  {
    const P = await open('index.html', { clock: '2026-10-06T12:00:00', realStarter: true });
    const ev = (f, a) => P.page.evaluate(f, a);
    const seed = weeks => ev(([LB, weeks]) => { const L = window.__ironlog; const st = L.state; st.settings.onboarded = true; const R = st.routines[0];
      // One bench session a week, 3 sets in the oldest weeks and 6 in the newest two, so the window changes the average.
      st.sessions = Array.from({ length: weeks }, (_, i) => { const d = new Date(Date.UTC(2026, 9, 1 - 7 * (weeks - 1 - i))).toISOString().slice(0, 10); const n = i >= weeks - 2 ? 6 : 3;
        return { id: 'rw' + i, date: d, dayIdx: 0, dayId: R.days[0].id, routineId: R.id, dayName: 'Upper A', ex: [{ exId: 'bench', rr: [6, 10], note: '', sets: Array.from({ length: n }, () => ({ w: 135 * LB, r: 8, rir: 1, warm: false, drop: false })) }] }; });
      L.state = L.normalize(st); L.invalidate(); L.saveNow(); L.ui.tab = 'dash'; L.ui.folds['dash:volume'] = true; L.render(); }, [LB, weeks]);
    const read = () => ev(() => { const L = window.__ironlog; const sec = document.querySelector('#view [data-sk="dash:volume"]') || document.body; const on = sec.querySelector('[data-act="regionWk"].on');
      const chest = sec.querySelector('.mrow[data-m="chest"]'); const n = on ? parseInt(on.textContent, 10) : 4; const avg = L.avgWeeks(n);
      const radar = window.Chart && window.Chart.getChart(document.getElementById('chRadar'));
      return { chips: [...sec.querySelectorAll('[data-act="regionWk"]')].map(b => b.innerText), on: on ? on.innerText : null, text: (sec.innerText + ' ' + [...sec.querySelectorAll('.tipi')].map(i => i.getAttribute('data-tip')).join(' ')).replace(/\s+/g, ' '), chest: chest ? parseFloat(chest.querySelector('.r').textContent) : null, avg: avg ? Math.round(avg.chest * 10) / 10 : null, label: L.regionSrc().label, ring: radar ? radar.data.datasets.map(d => d.label) : null, coach: L.coach().text }; });
    await seed(6);
    const a4 = await read();
    ok(a4.chips.join() === '2 Weeks,4 Weeks,5 Weeks' && a4.on === '4 Weeks' && /Weekly sets, average of the last 4 weeks\./.test(a4.text) && a4.chest === a4.avg && a4.label === 'your 4-week average', 'Muscles averages the last 2, 4, or 8 full weeks, and opens on 4: the radar and the bars on the same weeks', a4);
    ok(Array.isArray(a4.ring) && a4.ring.some(l => /^Minimum/.test(l)) && !a4.ring.some(l => /\d-\d{2}\b/.test(l)), 'the radar\'s ring is each region\'s minimum, not a sum of ranges like 14-66', a4.ring);
    await P.page.click('[data-act="regionWk"][data-v="2"]'); await wait(150);
    const a2 = await read();
    ok(a2.on === '2 Weeks' && /Weekly sets, average of the last 2 weeks\./.test(a2.text) && a2.label === 'your 2-week average' && a2.chest === a2.avg && a2.chest > a4.chest, '2 weeks averages the last two full weeks, the radar and the bars alike (more chest sets here than the 4-week average)', { a4: a4.chest, a2: a2.chest, label: a2.label });
    ok(a2.coach === a4.coach, 'the choice changes Muscles only, never the coach', { a4: a4.coach, a2: a2.coach });
    await P.page.click('[data-act="regionWk"][data-v="8"]'); await wait(150);
    const a8 = await read();
    // The log began on a Thursday, so its first week is not a full week (r29), and since r54 a log's first week is left out however it began: 5 full weeks after it.
    ok(a8.on === '5 Weeks' && /Weekly sets, average of the last 5 weeks\./.test(a8.text) && a8.chest === a8.avg, '8 weeks with 5 full weeks after the first says it uses the 5 there are', a8.text.slice(0, 300));
    await P.page.reload(); await P.page.waitForFunction(() => window.__ironlog); await ev(() => { const L = window.__ironlog; L.ui.tab = 'dash'; L.ui.folds['dash:volume'] = true; L.render(); });
    ok((await read()).on === '5 Weeks', 'the choice is kept on this phone after a reload');
    await P.page.click('[data-act="regionWk"][data-v="4"]'); await wait(150);
    await ev(() => { const L = window.__ironlog; const s = L.state.sessions; s.splice(0, s.length - 1); s[0].date = '2026-10-05'; L.invalidate(); L.render(); });
    const n0 = await read();
    ok(/This week so far/.test(n0.text) && /Weekly sets, this week so far\./.test(n0.text) && !/average of/i.test(n0.text) && n0.chips.length === 0 && n0.chest === 6, 'no full week yet: the radar says this week so far, no bar claims an average, and the week chips (which would change nothing) are hidden', n0);
    // The reviewer's case: 10 weekly sessions, a deload week and a missed week inside the 4-week window.
    await seed(10);
    await ev(() => { const L = window.__ironlog; const s = L.state.sessions; const wk = d => L.weekStart(d);
      const dl = s.find(x => wk(x.date) === '2026-09-14'); dl.deload = true; dl.ex[0].sets = dl.ex[0].sets.slice(0, 2);
      L.state.sessions = s.filter(x => wk(x.date) !== '2026-09-07'); L.invalidate(); L.saveNow(); L.render(); });
    await P.page.click('[data-act="regionWk"][data-v="4"]'); await wait(150);
    const dm = await read();
    ok(!/full weeks? logged so far/.test(dm.text) && /average of 3 weeks trained/.test(dm.text) && /The 3 weeks you trained of the last 5, a deload week left out\./.test(dm.text), 'a deload and a missed week in the window: it says the weeks trained and the lighter week left out, never "logged so far"', dm.text.slice(0, 400));
    ok(P.errors.length === 0, 'no page errors (region weeks)', P.errors);
    await P.browser.close();
  }
  // ---- r31.2: the spreadsheet export reads back with workout names and deload marks.
  {
    const P = await open('index.html', { clock: '2026-10-06T12:00:00', realStarter: true });
    const ev = (f, a) => P.page.evaluate(f, a);
    const csv = await ev(LB => { const L = window.__ironlog; const st = L.state; st.settings.onboarded = true;
      const mk = (id, date, name, deload, w) => ({ id, date, dayIdx: 0, dayId: null, routineId: '', free: true, dayName: name, deload, ex: [{ exId: 'bench', rr: [6, 10], note: '', sets: [0, 1, 2].map(() => ({ w: w * LB, r: 8, rir: 1, warm: false, drop: false })) }, { exId: 'backSquat', rr: [5, 8], note: '', sets: [0, 1].map(() => ({ w: 225 * LB, r: 5, rir: null, warm: false, drop: false })) }] });
      st.sessions = [mk('a', '2026-09-14', 'Push day', false, 185), mk('b', '2026-09-17', 'Leg day', false, 185), mk('c', '2026-09-21', 'Push day', true, 165)];
      L.state = L.normalize(st); L.invalidate(); L.saveNow(); }, 0.45359237);
    const [dl] = await Promise.all([P.page.waitForEvent('download'), ev(() => window.__ironlog.exportCSV())]);
    const text = require('fs').readFileSync(await dl.path(), 'utf8');
    await ev(t => { const L = window.__ironlog; L.state.sessions = []; L.invalidate(); L.impStart({ text: t }); }, text);
    await wait(300);
    const r = await ev(() => { const L = window.__ironlog; const m = L.ui.modal; if (!m || !m.res) return null; const b = L.impBuild(m); return b.sessions.map(x => [x.date, x.dayName, x.deload, x.ex.map(e => e.exId + ':' + e.sets.length).join(',')]); });
    ok(Array.isArray(r) && r.length === 3 && r.map(x => x[1]).join() === 'Push day,Leg day,Push day' && r.map(x => x[2]).join() === 'false,false,true' && r.every(x => /bench:3/.test(x[3]) && /backSquat:2/.test(x[3])), 'Export sets (.csv) imports back with its workout names, deload marks, lifts, and sets', r);
    await P.browser.close();
  }
  // ---- Explanations follow the rules: none of the wording from before r31 is left in a tip, an i, the Guide, or the coach.
  {
    const src = require('fs').readFileSync(process.env.IRONLOG_FILE || 'index.html', 'utf8');
    const stale = ['5 more times than the top', 'one more rep than last time', 'heaviest load you did for 2 or more sets', 'Three lighter sessions in a row', 'Three in a row is a new level', 'RIR at the top load', 'over 6 weeks (${ns})', 'Needs 3 sessions within 6 weeks for a trend', 'each session\'s strongest set'];
    const left = stale.filter(t => src.includes(t));
    ok(left.length === 0, 'no explanation still describes a rule from before r31', left);
  }
  console.log(fails.length ? `\n${fails.length} FAILED` : '\nALL PASS');
  process.exit(fails.length ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
