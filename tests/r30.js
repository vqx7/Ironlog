// r30 (V, 2026-10-04): the independent review (Ironlog_feedback.docx). Each
// finding is reproduced here the way the reviewer met it, and must now read
// right: an imported lifter with an unmarked deload week, a stalling press,
// patchy RPE and treadmill rows; the numbers that were wrong (trends, stalls,
// muscle trends, the window, weight lifted, rep PRs, best dates, the PR
// toast, 1RMs on isolation lifts, labels that contradicted each other,
// history changing after a weigh-in, a KPI from one session); the flows
// (lighter day, check-in, sets left at Finish, demo beside real data, an
// import under a different plan, notes, Strong cardio, rep range, swaps,
// joints, Enter, the kg example, an untouched edit); the routines; the
// targets note on Plan; the load jump; and how-to videos.
// Runs on the source and again on dist/ (tests/run.js).
const { open } = require('./h');
const fails = []; const ok = (c, m, x) => { if (!c) { fails.push(m); console.log('FAIL', m, x !== undefined ? JSON.stringify(x) : ''); } else console.log('ok  ', m); };
const wait = ms => new Promise(r => setTimeout(r, ms));

// The reviewer's Strong export, rebuilt: push, pull, legs three days a week
// for six weeks from Monday 2026-08-24, the fourth week a deload nobody
// marked (about 85% loads), legs missed in week two, a press that stalls,
// with the five weeks before them, since a trend is read from 6 workouts or
// more and no gain from 8 weeks (2.97),
// RPE on some squat sets only, and a treadmill walk on legs days.
function strongCsv() {
  const rows = [['Date', 'Workout Name', 'Duration', 'Exercise Name', 'Set Order', 'Weight', 'Reps', 'Distance', 'Seconds', 'Notes', 'Workout Notes', 'RPE']];
  const day = (w, k) => { const d = new Date(Date.UTC(2026, 7, 24 + 7 * w + k)); return d.toISOString().slice(0, 10) + ' 18:00:00'; };
  const add = (date, name, ex, sets) => sets.forEach((s, i) => rows.push([date, name, '1h', ex, String(i + 1), String(s[0]), String(s[1]), s[3] || '', s[4] || '', '', '', s[2] == null ? '' : String(s[2])]));
  const five = (w, rpe, reps) => (reps || [5, 5, 5, 5, 5]).map(r => [w, r, rpe]);
  // By week from the first of the six; before it, a step a week up to it.
  const bench = [185, 190, 195, 160, 200, 205], ohp = [[5, 5, 5, 5, 5], [5, 5, 5, 5, 4], [5, 5, 5, 4, 4], [5, 5, 5, 5, 5], [5, 5, 4, 4, 4], [5, 5, 4, 4, 4]];
  const dl = [315, 325, 335, 275, 345, 355], row = [155, 160, 165, 135, 170, 175];
  const squat = [245, null, 255, 215, 265, 270], press = [360, null, 380, 310, 400, 410];
  for (const [xs, step] of [[bench, 5], [dl, 10], [row, 5], [squat, 5], [press, 10]]) for (let w = -5; w < 0; w++) xs[w] = xs[0] + w * step;
  for (let w = -5; w < 0; w++) ohp[w] = [5, 5, 5, 5, 4];
  for (let w = -5; w < 6; w++) {
    const dl8 = w === 3;
    add(day(w, 0), 'Push', 'Bench Press (Barbell)', five(bench[w], 8));
    add(day(w, 0), 'Push', 'Overhead Press (Barbell)', five(dl8 ? 100 : 115, null, dl8 ? [5, 5, 5, 5, 5] : ohp[w]));
    add(day(w, 0), 'Push', 'Triceps Pushdown (Cable - Straight Bar)', [[50, 12], [50, 12], [50, 11]]);
    add(day(w, 2), 'Pull', 'Deadlift (Barbell)', [[dl[w], 5]]);
    add(day(w, 2), 'Pull', 'Bent Over Row (Barbell)', [[row[w], 8], [row[w], 8], [row[w], 8]]);
    if (squat[w] != null) {
      // RPE on some sets only: rated 7 one week and 9 another, blank otherwise.
      const rpe = w === 2 ? [7, 7, null, null, null] : w === 4 ? [9, null, null, null, null] : [null, null, null, null, null];
      add(day(w, 4), 'Legs', 'Squat (Barbell)', [0, 1, 2, 3, 4].map(i => [squat[w], 5, rpe[i]]));
      add(day(w, 4), 'Legs', 'Leg Press', [[press[w], 15], [press[w], 15], [press[w], 14]]);
      add(day(w, 4), 'Legs', 'Treadmill', [[0, 0, null, 2, 1200]]);
    }
  }
  return rows.map(r => r.join(',')).join('\n');
}

(async () => {
  // ---- Nothing in the page names the GitHub account (r30: a fallback address did).
  {
    const fs = require('fs'); const path = require('path'); const f = process.env.IRONLOG_FILE || 'index.html';
    const dir = path.dirname(path.resolve(f)); const files = [f, ...['cloud.js', 'sw.js', 'manifest.webmanifest'].map(n => path.join(dir, n)).filter(n => fs.existsSync(n))];
    const hit = files.filter(n => /vqx7/i.test(fs.readFileSync(n, 'utf8')));
    ok(!hit.length, 'the shipped page and its files never name the GitHub account', hit);
  }
  // ---- The imported lifter.
  {
    const P = await open('index.html', { touch: true, clock: '2026-10-04T10:00:00' });
    const { page } = P; const ev = (f, a) => page.evaluate(f, a);
    await ev(() => { const L = window.__ironlog; L.state.settings.onboarded = true; L.saveNow(); L.render(); });
    await ev(csv => window.__ironlog.impStart({ text: csv }), strongCsv()); await wait(300);
    const pv = await ev(() => { const m = window.__ironlog.ui.modal; return { step: m.step, push: m.pick['Triceps Pushdown (Cable - Straight Bar)'], t: document.getElementById('modal').innerText.replace(/\s+/g, ' ') }; });
    ok(pv.step === 'preview' && pv.push === 'pressdown', 'Strong: "Triceps Pushdown (Cable - Straight Bar)" is matched to Triceps Pressdown', pv.push);
    ok(/Cardio: 10 entries/.test(pv.t) && /walk/i.test(pv.t) && /2\smi/.test(pv.t), 'Strong: treadmill rows are read as cardio with time and distance, not dropped', pv.t.slice(0, 400));
    await ev(() => window.__ironlog.ACT.impGo()); await wait(200);
    const im = await ev(() => { const L = window.__ironlog; return { n: L.state.sessions.length, cardio: L.state.cardio.map(c => [c.kind, c.min, Math.round(c.dist * 100) / 100]) }; });
    ok(im.n === 32 && im.cardio.length === 10 && im.cardio.every(c => c[0] === 'walk' && c[1] === 20 && Math.abs(c[2] - 3.22) < 0.01), 'imported: 32 sessions and 10 treadmill walks of 20 min and 2 miles (stored as 3.22 km)', im);

    const a = await ev(() => {
      const L = window.__ironlog; const I = L.IDX(); const st = id => I.exStats[id];
      const pick = id => { const s = st(id); return s && s.trend && { word: s.trend.word, n: s.trend.n }; };
      const auto = Object.fromEntries(['bench', 'deadlift', 'bbRow', 'backSquat', 'legPress', 'ohp'].map(id => [id, (I.byEx[id] || []).filter(x => x.auto).map(x => x.date)]));
      // Why opened as a lifter opens it (2.70, NEW-156: the summary's lines start folded under the week's word).
      // Stats' Progress as drawn (3.0): a row a lift going up, its name over how far it has come.
      L.ui.tab = 'dash'; L.render(); const moveRow = [...document.querySelectorAll('#view .prog .nav[data-act="liftOpen"]')].map(e => `${e.querySelector('.a b').textContent} ${e.querySelector('.a span').textContent}`);
      return { bench: pick('bench'), dl: pick('deadlift'), row: pick('bbRow'), squat: pick('backSquat'), press: pick('legPress'), ohp: pick('ohp'), auto, coach: L.coach().text, offer: L.lighterOffer(), moveRow, chest: (I.scores.find(s => s.m === 'chest') || {}), light: Object.keys(I.lightWk) };
    });
    ok(['bench', 'deadlift', 'bbRow', 'backSquat', 'legPress'].every(id => a.auto[id].length === 1 && a.auto[id][0].startsWith('2026-09-1')), 'the unmarked deload week is read as lighter on every lift that had it', a.auto);
    ok(a.light.includes('2026-09-14'), 'and the whole week is a lighter week', a.light);
    ok(['bench', 'dl', 'row'].every(k => a[k].word === 'up'), 'bench, deadlift and row (a step a week) read as up, not "nothing measurably rising"', a);
    ok(a.moveRow.length >= 1 && a.moveRow.every(r => /^[A-Z][a-z]+ [A-Za-z][^·]* \d+×\d+ to \d+×\d+$/.test(r)) && !/%|needs 3 sessions/.test(a.moveRow.join(' ')), 'Strength names what is up and never says "needs 3 sessions" to someone with ten', a.moveRow);
    ok(a.squat.word === 'up', 'squat 220 to 270 with RPE on a few sets only: read from loads and reps alone, up', a.squat);
    ok(a.press.word === 'up', 'leg press done for 15 reps, past where a 1RM is stated, has a trend', a.press);
    ok(a.ohp.word === 'flat', 'the press that really holds shows no gain', a.ohp);
    ok(a.offer === null && !/lighter week is an option/i.test(a.coach), 'no lighter week offered three weeks after one', { offer: a.offer, coach: a.coach });
    // From the audit against an independent recomputation (r30).
    const au = await ev(() => { const L = window.__ironlog; const I = L.IDX(); L.ui.tab = 'dash'; L.render(); document.querySelectorAll('#view details').forEach(d => d.open = true); L.render(); document.querySelectorAll('#view details').forEach(d => d.open = true);
      return { push: I.byEx.pressdown.filter(x => x.auto).map(x => x.date), txt: document.getElementById('view').innerText, mv: (document.querySelector('[data-sk="dash:exercise"] summary .sec-s') || {}).textContent || '', heads: Object.keys(I.exStats).map(id => window.__t.lift(id).said).join(' ') }; });
    ok(!au.push.length, 'a lift done at its usual load in a lighter week is not called lighter (the pushdown)', au.push);
    ok(/Last deload or rest week( i)?\s+2 weeks ago/.test(au.txt) && !/No (lighter|deload)/.test(au.txt), 'Consistency names the deload week, never "No lighter week" (since r54 without "(lighter loads)": a lighter week is read from what the lifts did, said in its tip)', (au.txt.match(/[^\n]*deload[^\n]*\n?[^\n]*/i) || [])[0]);
    ok(/^Chest, Upper Back, Quads, and Glutes$/.test(au.mv.trim()) && !/\d/.test(au.mv), 'Strength\'s line says which muscles are rising, with no count of lifts', au.mv);
    ok(!/likely ([+-][\d.]+%) to \1/.test(au.heads), 'no trend range of zero width ("likely +1.9% to +1.9%")', au.heads.slice(0, 300));
    // One rule across the Lifts section: 1RM figures only for a compound lift with sets of 12 or fewer.
    const ls = await ev(async () => { const L = window.__ironlog; const out = {};
      // 3.0: each lift's own page. Its big number and the words beside it, the value beside each workout, its chart and its tags.
      for (const id of ['pressdown', 'legPress', 'bench', 'backSquat']) { L.ui.pages = []; L.ACT.liftOpen({ dataset: { ex: id } }); await new Promise(r => setTimeout(r, 400));
        const v = document.getElementById('view'), c = document.getElementById('chEx'), ch = c && window.Chart.getChart(c), rows = [...v.querySelectorAll('[data-sk="lift:workouts"] .nav:has(.a)')];
        out[id] = { tileV: ((v.querySelector('.lp-n .b').textContent.match(/^\s*([\d.]+)/) || [])[1] || ''), top: ch ? String(Math.max(...ch.data.datasets[0].data.map(p => p.y))) : null, tile: v.querySelector('.lp-n .w').innerText, th: rows.map(r => (r.querySelector('.v') || { textContent: '' }).textContent.trim()).join('|'), rows: rows.length, chart: c ? c.getAttribute('aria-label') : null, tags: [...v.querySelectorAll('[data-sk="lift:workouts"] .tag')].map(t => t.innerText) }; }
      out.squat = out.backSquat; L.ui.pages = []; L.ui.tab = 'dash'; L.render(); return { out, prTxt: document.getElementById('view').innerText }; });
    ok(/Best set/.test(ls.out.pressdown.tile) && ls.out.pressdown.rows > 0 && !/\d|estimate|e1RM/i.test(ls.out.pressdown.th) && /^Best Set by workout/.test(ls.out.pressdown.chart || ''), 'an isolation lift: best set, no e1RM column, a chart of its best sets', ls.out.pressdown);
    ok(/Best set/.test(ls.out.legPress.tile) && /^Best Set by workout/.test(ls.out.legPress.chart || ''), 'leg press for 15 reps (no 1RM past 12): best set and a chart of its best sets, not "n/a" and no chart', ls.out.legPress);
    ok(/Best estimate/.test(ls.out.bench.tile) && ls.out.bench.rows > 0 && ls.out.bench.th.split('|').every(v => /^\d+\slb$/.test(v)) && /^Best Estimate by workout/.test(ls.out.bench.chart || '') && ls.out.squat.top === ls.out.squat.tileV && ls.out.bench.tags.includes('Lighter'), 'a compound lift keeps its 1RM figures, the deload session is tagged lighter in the table, and the chart\'s highest point is the tile\'s best estimate', { bench: ls.out.bench, squat: ls.out.squat });
    ok(a.chest.word === 'up', 'chest reads as rising, from its lifts\' own words', a.chest);

    // Muscle trends: unclear instead of 0%. Chest from one bench press going
    // up and down within what a workout varies by, for six weeks.
    const mt = await ev(() => { const L = window.__ironlog; const LB = 0.45359237; const S = (id, d, w, r) => ({ id, date: d, dayIdx: 0, dayId: null, dayName: 'A', routineId: '', free: true, notes: '', ex: [{ exId: 'bench', sets: [{ w: w * LB, r, rir: 1, warm: false }, { w: w * LB, r, rir: 1, warm: false }] }] });
      L.state.sessions = [S('m1', '2026-08-24', 200, 8), S('m2', '2026-08-31', 205, 7), S('m3', '2026-09-07', 200, 8), S('m4', '2026-09-14', 205, 8), S('m5', '2026-09-21', 200, 8), S('m6', '2026-09-28', 200, 8)]; L.state.cardio = []; L.invalidate();
      const I = L.IDX(); const sc = I.scores.find(s => s.m === 'chest'); L.ui.tab = 'dash'; L.ui.folds['dash:weak'] = true; L.render(); document.querySelectorAll('#view details').forEach(d => d.open = true); return { sc, st: I.exStats.bench.trend.word, txt: document.getElementById('view').innerText }; });
    ok(mt.sc && mt.sc.word === 'unclear' && mt.st === 'unclear' && !/try 2 more sets/.test(mt.txt), 'a muscle whose lifts are all inside the noise reads unclear, with no "try 2 more sets"', { sc: mt.sc, st: mt.st });
    ok(!P.errors.length, 'no page errors (import)', P.errors);
    await P.browser.close();
  }

  // ---- The numbers, one by one.
  {
    const P = await open('index.html', { touch: true, clock: '2026-10-04T10:00:00' });
    const { page } = P; const ev = (f, a) => page.evaluate(f, a);
    const r = await ev(() => {
      const L = window.__ironlog; const LB = 0.45359237; const out = {};
      const S = (id, date, exId, sets, extra) => Object.assign({ id, date, dayIdx: 0, dayId: null, dayName: 'A', routineId: '', free: true, notes: '', ex: [{ exId, sets: sets.map(([w, r, rir]) => ({ w: w * LB, r, rir: rir == null ? null : rir, warm: false })) }] }, extra || {});
      L.state.settings.onboarded = true;
      // Each lift's own window: logging a bench day does not move the split squat's trend.
      L.state.sessions = ['2026-07-20', '2026-07-27', '2026-08-03', '2026-08-10', '2026-08-17', '2026-08-24', '2026-08-31', '2026-09-07'].map((d, i) => S('b' + i, d, 'bss', [[40 + i * 5, 10, 2], [40 + i * 5, 10, 2]]));
      L.invalidate(); const tr = () => { const t = L.IDX().exStats.bss.trend; return JSON.stringify([t.word, t.week, t.margin, t.n]); }; const before = tr();
      L.state.sessions.push(S('u1', '2026-10-01', 'bench', [[185, 8, 2]])); L.invalidate(); const after = tr();
      out.win = { before, after };
      // Rep PRs: 40 x 10 after 95 x 5 is not one.
      L.state.sessions = [S('p1', '2026-09-20', 'bench', [[95 / LB * LB, 5, 1]].map(x => x)), S('p2', '2026-09-27', 'bench', [[40, 10, 1]])];
      L.state.sessions[0].ex[0].sets[0].w = 95 * LB; L.invalidate();
      out.light = L.IDX().prs.filter(p => p.date === '2026-09-27').map(p => p.type);
      // All-time bests carry their own dates.
      L.state.sessions = [S('h1', '2026-09-25', 'backSquat', [[270, 5, 1]]), S('h2', '2026-10-02', 'backSquat', [[255, 8, 1]])]; L.invalidate();
      const b = L.allTimeBests('backSquat'); out.best = { heavy: b.heavy && b.heavy.date };
      L.ui.tab = 'dash'; L.ui.pages = []; L.render(); L.ACT.bestsOpen({ dataset: {} });
      const row = document.querySelector('#modal [data-act="liftOpen"][data-ex="backSquat"]'); out.best.txt = row ? row.innerText : null; L.ACT.mClose();
      // A 1RM only for compound lifts.
      L.state.sessions = ['2026-09-06', '2026-09-13', '2026-09-20', '2026-09-27'].map((d, i) => S('l' + i, d, 'dbLateral', [[20 + i * 2.5, 12, 1], [20 + i * 2.5, 12, 1]])); L.invalidate();
      out.iso = window.__t.lift('dbLateral').stand;
      // Weight lifted before the first weigh-in goes by it.
      L.state.sessions = [S('w1', '2026-09-20', 'pullup', [[0, 10, 1], [0, 10, 1]])]; L.state.bodyweights = []; L.invalidate();
      const v0 = L.IDX().sessVol[0].vol; L.state.bodyweights = [{ id: 'bw', date: '2026-10-04', kg: 80 }]; L.invalidate(); out.bw = { v0, v1: L.IDX().sessVol[0].vol };
      // Average session length needs 3 timed sessions.
      L.state.sessions = [S('t1', '2026-10-01', 'bench', [[185, 8, 1]], { durMin: 3 })]; L.invalidate(); out.len1 = L.sessionLength ? L.sessionLength() : 'none';
      return out;
    });
    ok(/^\["up"/.test(r.win.before) && r.win.before === r.win.after, 'a lift\'s weeks end at its own last workout: an unrelated one leaves its trend alone', r.win);
    ok(!r.light.includes('Rep PR'), '40 x 10 after 95 x 5 is not a rep PR', r.light);
    ok(r.best.heavy === '2026-09-25' && /^Barbell Back Squat\nHeaviest, Sep 25 · [^\n]*\n270×5$/.test(r.best.txt || ''), 'the heaviest set shows the date it was set, not the latest session', r.best);
    ok(r.iso && !/Best estimate/i.test(r.iso) && /Best set/.test(r.iso), 'an isolation lift shows its best set, not a 1RM', r.iso);
    ok(r.bw.v0 === 0 && r.bw.v1 === 80 * 20, 'the first weigh-in counts for the pull-ups done before it: 20 reps at 80 kg', r.bw);
    ok(r.len1 === null, 'no average session length from one timed session', r.len1);

    /* The PR toast never reads wrong beside a higher overall best: only a set stronger than every earlier one, by weight
       and reps, is a PR (V's decision 1, 2.75). So 225 x 7 after 215 x 6, under 265 x 3, says nothing, and 225 x 9
       names the best before it, 265 x 3's, as the one it beat. */
    const t = await ev(() => { const L = window.__ironlog; const LB = 0.45359237;
      const S = (id, d, w, r, rir) => ({ id, date: d, dayIdx: 0, dayId: null, dayName: 'A', routineId: '', free: true, notes: '', ex: [{ exId: 'bench', sets: [{ w: w * LB, r, rir, warm: false }] }] });
      L.state.sessions = [S('x1', '2026-09-20', 265, 3, 0), S('x2', '2026-09-27', 215, 6, 1)]; L.invalidate();
      const est = L.allTimeBests('bench').est.v;
      return { under: L.prBeat('bench', { w: 225 * LB, r: 7, rir: 1 }, '2026-10-04'), over: L.prBeat('bench', { w: 225 * LB, r: 9, rir: 1 }, '2026-10-04'), was: Math.round(est / LB) }; });
    ok(t.under === '' && new RegExp(`, was ${t.was}$`).test(t.over) && !/reps to failure/.test(t.over), 'no toast for a set better than the last but not the strongest, and the one said beside a stronger set names the best before it beat, so it never reads wrong beside a higher overall best', t);

    // Labels that contradicted each other: "301 → 300.7 · up".
    const lt = await ev(() => { const L = window.__ironlog; const LB = 0.45359237; const S = (id, d, w, r) => ({ id, date: d, dayIdx: 0, dayId: null, dayName: 'A', routineId: '', free: true, notes: '', ex: [{ exId: 'backSquat', sets: [{ w: w * LB, r, rir: 1, warm: false }] }] });
      L.state.sessions = [S('q1', '2026-09-20', 255, 5), S('q2', '2026-09-27', 256, 5), S('q3', '2026-10-01', 255.5, 5)]; L.invalidate(); const p = window.__t.lift('backSquat'); return `${p.came} ${p.tip}`; });
    // r32: three sessions in 11 days have no trend, so no word at all; never "up" beside the same number.
    ok(!/up|down/.test(lt.replace(/Est\. 1RM|1RM/g, '')), 'within 1% the trend never reads "up" beside the same number', lt);
    ok(!P.errors.length, 'no page errors (numbers)', P.errors);
    await P.browser.close();
  }

  // ---- Flows.
  {
    const P = await open('index.html', { touch: true, clock: '2026-10-04T10:00:00' });
    const { page } = P; const ev = (f, a) => page.evaluate(f, a);
    // A history at 5 x 5 under a 3 x 6-10 plan: the load comes from the estimate, the target covers 3 sets.
    const sg = await ev(() => { const L = window.__ironlog; const LB = 0.45359237; L.state.settings.onboarded = true;
      L.state.sessions = ['2026-09-21', '2026-09-28'].map((d, i) => ({ id: 'f' + i, date: d, dayIdx: 0, dayId: null, dayName: 'A', routineId: '', free: true, notes: '', ex: [{ exId: 'bench', sets: [0, 1, 2, 3, 4].map(() => ({ w: (265 + i * 5) * LB, r: 5, rir: null, warm: false })) }] })); L.invalidate();
      const s = L.suggest('bench', { sets: 3, repMin: 6, repMax: 10, rir: 1, rest: 120, inc: 5 * LB }, {});
      const l = L.suggest('bench', { sets: 3, repMin: 6, repMax: 10, rir: 1, rest: 120, inc: 5 * LB }, { light: true });
      return { w: s.w / LB, kind: s.tgt && s.tgt.kind, target: s.target, lw: l.w / LB, ltgt: l.tgt, ltext: l.text }; });
    ok(sg.kind === 'load' && sg.w < 270 && !/first 5 sets/.test(sg.target), 'history at 5 x 5, plan 3 x 6-10: a lighter load from the estimate, not 16 reps over 3 sets', sg);
    ok(sg.lw < 270 && sg.ltgt === null && /Lighter Workout/.test(sg.ltext), 'a lighter day is lighter: about 90% of the load and nothing to beat', sg);

    // The check-in offers a lighter or shorter session, and Make it lighter halves what is not started.
    await ev(() => { const L = window.__ironlog; L.ui.tab = 'today'; L.render(); });
    await page.click('.hero [data-act="startSession"]:not([data-light])'); await wait(200);
    const ci = await ev(() => { const L = window.__ironlog; const d = L.state.draft; d.chk = { sleep: 1, energy: 1, joints: 1 }; L.render(); const c = document.getElementById('readyCard'); return { has: !!c, light: !!(c && c.querySelector('[data-act="makeLight"]')), short: !!(c && c.querySelector('[data-act="shortOpen"]')), sets: d.ex.map(b => b.sets.filter(x => !x.warm).length) }; });
    ok(ci.has && ci.light && ci.short, 'a poor check-in offers Make It Lighter and Short on Time', ci);
    await page.click('#readyCard [data-act="makeLight"]'); await wait(200);
    const ml = await ev(() => { const d = window.__ironlog.state.draft; return { light: d.ex.every(b => b.light) && !d.light, sets: d.ex.map(b => b.sets.filter(x => !x.warm).length), tgt: d.ex.map(b => b.tgt) }; });
    ok(ml.light && ml.sets.every((n, i) => n === Math.max(1, Math.ceil(ci.sets[i] / 2))) && ml.tgt.every(t => t == null), 'Make It Lighter: half the sets on every exercise not started, no targets to beat (r31: the exercises, not the session, are marked)', { ci: ci.sets, ml });

    // Finish with sets left asks first.
    const fin = await ev(() => { const L = window.__ironlog; const d = L.state.draft; const b = d.ex[0]; b.sets[0].w = b.sets[0].w || 60; b.sets[0].r = 8; b.sets[0].done = true; d._rampAsked = true; L.ACT.finish(); const m = L.ui.modal; return m && m.kind === 'finish' ? document.getElementById('finN').textContent : null; });
    ok(/^1 of \d+ sets done$/.test(fin || ''), 'Finish with sets left asks first', fin);
    await page.click('#modal [data-act="finSave"]'); await wait(300);
    const rc = await ev(() => { const m = window.__ironlog.ui.modal; return m && m.kind === 'recap' ? document.querySelector('#modal .sheet').innerText.split('\n') : null; });
    // Made lighter, no exercise has a target to beat, so the recap names none and counts none (V, 2026-12-13: no count of targets missed).
    ok(Array.isArray(rc) && !rc.some(l => /beaten|exercise targets?/i.test(l)), 'the recap names no target beaten and counts none, with no exercise holding one', rc);
    await ev(() => window.__ironlog.ACT.mClose());

    // Demo data and a real session never mix.
    const dm = await ev(() => { const L = window.__ironlog; L.state.sessions = []; L.invalidate(); L.makeDemo ? L.makeDemo() : L.ACT.demoLoad(); return L.state.sessions.filter(s => s.demo).length; });
    if (await ev(() => window.__ironlog.ui.modal && window.__ironlog.ui.modal.kind === 'confirm')) { await page.click('#modal [data-act="mOk"]'); await wait(200); }
    const nd = await ev(() => window.__ironlog.state.sessions.filter(s => s.demo).length);
    await ev(() => { const L = window.__ironlog; L.ACT.startFree(); L.ACT.mClose && L.ACT.mClose(); const d = L.state.draft; d.ex = [L.newBlock('bench', { sets: 1, repMin: 6, repMax: 10, rir: 1, rest: 0 })]; d.ex[0].sets[0].w = 60; d.ex[0].sets[0].r = 8; d.ex[0].sets[0].done = true; d._rampAsked = true; d._leftAsked = true; L.ACT.finish(); });
    await wait(300);
    const mix = await ev(() => { const L = window.__ironlog; return { demo: L.state.sessions.filter(s => s.demo).length, real: L.state.sessions.length, lines: L.ui.modal && document.querySelector('#modal .sheet').innerText.split('\n') }; });
    ok((dm || nd) > 10 && mix.demo === 0 && mix.real === 1 && mix.lines.some(l => /Demo data is gone/.test(l)), 'a real session saved while demo data is loaded removes the demo, and the recap says so', { dm, nd, mix });
    await ev(() => window.__ironlog.ACT.mClose());

    // The demo: one marked deload week, one missed day.
    // As a real intermediate's log reads (V, 2026-12-13): a few lifts moving up, and a PR on a third or so of them in 4 weeks.
    const dd = await ev(() => { const L = window.__ironlog; L.state.sessions = []; L.invalidate(); L.makeDemo(); const s = L.state.sessions.filter(x => x.demo); const ids = new Set(); s.forEach(x => x.ex.forEach(b => ids.add(b.exId)));
      return { deload: s.filter(x => x.deload).length, lifts: ids.size, moving: L.liftsMoving().length, prLifts: new Set(L.recent4w().prs.map(p => p.exId)).size }; });
    ok(dd.deload >= 2 && dd.moving >= 3 && dd.prLifts >= dd.lifts / 6 && dd.prLifts <= dd.lifts / 2, 'the demo has a marked deload week, a few lifts moving up, and a PR on a third or so of its lifts in 4 weeks, not on nearly every one (2.90, NEW-320)', dd);
    await ev(() => { const L = window.__ironlog; L.state.sessions = []; L.invalidate(); });

    // A deload week is not averaged into weekly volume.
    const av = await ev(() => { const L = window.__ironlog; const LB = 0.45359237; const S = (id, d, n, dl) => ({ id, date: d, dayIdx: 0, dayId: null, dayName: 'A', routineId: '', free: true, notes: '', deload: !!dl, ex: [{ exId: 'bench', rr: [6, 10], sets: Array.from({ length: n }, () => ({ w: 100 * LB, r: 8, rir: 1, warm: false })) }] });
      // From 17 August, so the week reached for is not the log's first, which the averages leave out since r54.
      L.state.sessions = [S('az', '2026-08-17', 12), S('a0', '2026-08-24', 12), S('a1', '2026-08-31', 12), S('a2', '2026-09-07', 12), S('a3', '2026-09-14', 12), S('a4', '2026-09-21', 6, true), S('a5', '2026-09-28', 12)]; L.invalidate(); const a = L.actualAvg4(); return { chest: a.chest, weeks: a._weeks }; });
    ok(av.chest === 12 && av.weeks === 4, 'the weekly average skips the deload week and reaches one week further back', av);

    // Notes: "OHP 3x8 40" is 3 sets of 8 at 40.
    const nt = await ev(() => { const L = window.__ironlog; const r = L.impFromText('Sep 30\nOHP 3x8 40'); const it = r.sessions[0].items[0]; return { name: it.name, sets: L.impTextSets(it, L.EX('ohp'), v => v) }; });
    ok(nt.sets && nt.sets.length === 3 && nt.sets.every(s => s.w === 40 && s.r === 8), 'notes: "OHP 3x8 40" is three sets of 8 at 40', nt);

    // Joints can be flagged.
    const jt = await ev(() => { const L = window.__ironlog; L.state.injuries = [{ id: 'j1', m: 'j_knee', note: '', date: '2026-10-04' }]; L.invalidate(); const s = L.suggest('legPress', { sets: 3, repMin: 10, repMax: 15, rir: 1, rest: 90, inc: 2.27 }, {}); const n = L.normalize(JSON.parse(JSON.stringify(L.state))); return { lp: L.exInjury(L.EX('legPress')), bench: L.exInjury(L.EX('bench')), curl: L.exInjury(L.EX('dbCurl')), text: s.text, kept: n.injuries.map(x => x.m) }; });
    ok(jt.lp === 'j_knee' && jt.bench === null && jt.curl === null && /Knee/.test(jt.text) && jt.kept[0] === 'j_knee', 'a knee flag marks the leg press (not bench or curls), says Knee, and survives a reload', jt);
    // Pick for me steers away from a day that loads the flagged knee.
    const pk = await ev(() => { const L = window.__ironlog; const R = L.state.routines.find(r => r.id === L.state.activeRoutineId); const legs = R.days.findIndex(d => /Legs A/.test(d.name));
      const rk = L.rankDays(); const row = rk.rows.find(r => r.i === legs); L.state.injuries = []; L.invalidate(); const rk2 = L.rankDays(); const row2 = rk2.rows.find(r => r.i === legs);
      return { inj: row && row.injS, clean: row2 && row2.injS, joints: row && row.joints, why: row ? L.dayWhy(row, rk.r7).join('. ') : '' }; });
    ok(pk.inj > pk.clean && pk.joints.includes('j_knee') && /Works your injured knee/.test(pk.why), 'Pick for Me counts a flagged knee against leg day and says why', pk);
    await ev(() => { window.__ironlog.state.injuries = []; window.__ironlog.invalidate(); });

    // Swaps: a much harder bodyweight lift is not the pick for a lifter who does not do it.
    const sw = await ev(() => { const L = window.__ironlog; const day = { items: [{ exId: 'seatedCurl', sets: 3, repMin: 10, repMax: 15, rir: 1, rest: 60 }, { exId: 'latPulldown', sets: 3, repMin: 8, repMax: 12, rir: 1, rest: 90 }] };
      const p = L.eqPlan(day, new Set(['barbell', 'dumbbell', 'bodyweight'])); return p.map(x => x.to); });
    ok(!sw.includes('nordic') && !sw.includes('pullup') && !sw.includes('chinup'), 'no machines or cables: a leg curl and a pulldown are not swapped for Nordics or pull-ups', sw);

    // Plan editor: a minimum typed above the maximum raises it (through the editor's own input and change handlers).
    const re = await ev(async () => { const L = window.__ironlog; const R = L.state.routines.find(r => r.id === L.state.activeRoutineId); const uid = R.days.find(d => d.items.length).items[0].uid;
      const i = document.createElement('input'); i.dataset.it = 'repMin'; i.dataset.uid = uid; document.getElementById('view').appendChild(i); const fire = (el, v) => { el.value = v; el.dispatchEvent(new Event('input', { bubbles: true })); el.dispatchEvent(new Event('change', { bubbles: true })); };
      fire(i, '14'); await new Promise(r => setTimeout(r, 50)); const it = R.days.flatMap(d => d.items).find(x => x.uid === uid); return [it.repMin, it.repMax]; });
    ok(re[0] === 14 && re[1] === 14, 'a rep minimum typed above the maximum raises the maximum, never saving 12-10', re);

    // Load jump %: overridable per exercise.
    // On a 100 kg bench, the app in kg, so a step of 1 kg is read as typed (in lb it is lb's matching step, 2.5 lb:
    // tests/progression.js P-39).
    const jp = await ev(() => { const L = window.__ironlog; const was = L.state.settings.unit; L.state.settings.unit = 'kg'; L.invalidate(); const e = L.EX('bench'); const r = v => Math.round(v * 1000) / 1000;
      const P = { sets: 3, repMin: 8, repMax: 12, rir: 1, rest: 90 }, up = p => r(L.tapLoad(e, { ...P, ...p }, 100, 1, L.today()) - 100), o = { blank: up({}), five: up({ jump: 5 }), eight: up({ jump: 8 }), zero: up({ jump: 0 }), far: up({ jump: 20 }), own: up({ inc: 1, jump: 4.6 }) }; L.state.settings.unit = was; L.invalidate(); return o; });
    ok(jp.blank === 5 && jp.zero === 5 && jp.five === 5 && jp.eight === 7.5 && jp.far === 5 && jp.own === 4, 'Load Jump %: blank or 0, one step (5 kg); 8%, 7.5 in whole 2.5s; 20%, too far for 8 to 12, the usual step; with a Load Step of 1 kg, 4.6% is 4 of them', jp);
    ok(!P.errors.length, 'no page errors (flows)', P.errors);
    await P.browser.close();
  }

  // ---- Small things, routines, the targets note, videos, cardio distance.
  {
    const P = await open('index.html', { touch: true, clock: '2026-10-04T10:00:00', realStarter: true, rir: 'on' });
    const { page } = P; const ev = (f, a) => page.evaluate(f, a);
    const rt = await ev(() => { const L = window.__ironlog; const T = L.TEMPLATES.filter(t => !t.hidden); const f3 = L.routineFromTemplate('full3');
      const lib = ['sumoDl', 'pauseSquat', 'pauseBench', 'floorPress', 'powerClean', 'kbSwing'].filter(id => L.state.exercises.some(e => e.id === id));
      return { keys: T.map(t => t.key), f3: f3.days.filter(d => !d.rest).map(d => d.items.length), f3rir: f3.days.flatMap(d => d.items).every(i => i.rir >= 2), lib, legacyHidden: !!L.TEMPLATES.find(t => t.key === 'legacy').hidden }; });
    ok(rt.keys.includes('full2') && rt.keys.includes('str5') && rt.legacyHidden, 'a 2-day plan and a 5 x 5 strength plan are offered', rt.keys);
    ok(rt.f3.every(n => n <= 5) && rt.f3rir, 'the beginner full body has 5 exercises a day, all 2 or more reps in reserve', rt);
    ok(rt.lib.length === 6, 'sumo deadlift, pause squat, paused bench, floor press, power clean, and kettlebell swing are in the library', rt.lib);
    // First-run pick of the beginner plan: Plan says where it is under the usual range.
    await ev(() => { const L = window.__ironlog; const r = L.routineFromTemplate('full3'); L.state.routines = [r]; L.state.activeRoutineId = r.id; L.invalidate(); L.state.settings.onboarded = true; L.state.settings.hidden = []; L.ui.tab = 'program'; L.ui.folds['program:pvol'] = true; L.render(); });
    await ev(() => window.__ironlog.ACT.pvolOpen({ dataset: {} })); await wait(100); // 3.0: Plan's weekly sets are a sheet.
    const note = await ev(() => { const n = document.getElementById('planUsual'); return n ? n.innerText : null; });
    ok(note && /Under the usual range in this plan: .*of 10/.test(note), 'Plan, Weekly Volume names muscles the plan holds under the usual range', note);
    await ev(() => window.__ironlog.ACT.mClose());
    const st = await ev(() => { const L = window.__ironlog; L.ui.tab = 'dash'; L.render(); return document.getElementById('view').innerText; });
    ok(!/Under the usual range/.test(st), 'and nowhere else: Stats stays measured against the plan', null);
    // kg example, Enter in Type sets, how-to link, the equipment sheet.
    await ev(() => { const L = window.__ironlog; L.state.settings.unit = 'kg'; L.ui.tab = 'today'; L.render(); });
    await page.click('.hero [data-act="startSession"]:not([data-light])'); await wait(200);
    await ev(() => window.__ironlog.ACT.bMenu({ dataset: { b: '0' } })); await wait(100);
    const menu = await ev(() => { const a = document.querySelector('#modal a[href*="youtube.com/results"]'); return a ? { href: a.href, tgt: a.target, rel: a.rel } : null; });
    ok(menu && /search_query=/.test(menu.href) && menu.tgt === '_blank' && /noopener/.test(menu.rel), 'an exercise\'s menu has How-to videos: a YouTube search, opened outside the app', menu);
    await ev(() => { const L = window.__ironlog; L.ACT.mClose(); L.openModal({ kind: 'quick', b: 0 }); }); await wait(100);
    // The example is in the empty box.
    const q = await ev(() => document.getElementById('modal').innerText + ' ' + document.getElementById('qTxt').placeholder);
    ok(/100 x 5, 80 x 10, 10, 9/.test(q) && !/205 x 5/.test(q), 'Type sets in kg shows a kg example', q.slice(0, 200));
    await page.fill('#qTxt', '60x8, 8'); await page.press('#qTxt', 'Enter'); await wait(200);
    const qd = await ev(() => { const d = window.__ironlog.state.draft; return { open: !!window.__ironlog.ui.modal, done: d.ex[0].sets.filter(x => x.done).map(x => [x.w, x.r]) }; });
    ok(!qd.open && qd.done.length === 2 && qd.done.every(x => x[0] === 60 && x[1] === 8), 'Enter in Type sets fills them, like the button', qd);
    await ev(() => { const L = window.__ironlog; L.openModal({ kind: 'eq', day: 0, equip: L.EQUIP ? L.EQUIP.map(x => x[0]) : ['barbell', 'dumbbell', 'cable', 'machine', 'smith', 'landmine', 'bodyweight', 'other'] }); }); await wait(100);
    const eq1 = await ev(() => { const s = document.querySelector('#modal .sheet'); const c = document.querySelector('#modal [data-act="eqToggle"][data-k="machine"]'); return { fixed: s.classList.contains('fixed'), top: c.getBoundingClientRect().top }; });
    await page.click('#modal [data-act="eqToggle"][data-k="machine"]'); await wait(100);
    const eq2 = await ev(() => document.querySelector('#modal [data-act="eqToggle"][data-k="cable"]').getBoundingClientRect().top);
    ok(eq1.fixed && Math.abs(eq2 - eq1.top) < 2, 'Limited Equipment: the chips stay put as swaps are listed', { eq1, eq2 });
    await ev(() => window.__ironlog.ACT.mClose());
    // Cardio distance, in km here.
    await ev(() => window.__ironlog.ACT.cardioNew()); await wait(100);
    await page.fill('#cMin', '25'); await page.fill('#cDist', '5'); await ev(() => window.__ironlog.ACT.cardioSave()); await wait(100);
    const cd = await ev(() => { const c = window.__ironlog.state.cardio[window.__ironlog.state.cardio.length - 1]; return { min: c.min, dist: c.dist }; });
    ok(cd.min === 25 && cd.dist === 5, 'cardio takes a distance (km when logging in kg)', cd);
    ok(!P.errors.length, 'no page errors (small things)', P.errors);
    await P.browser.close();
  }

  // ---- From the second pass over the review: first-session guidance, a misread import line, the rest-day card.
  {
    const P = await open('index.html', { touch: true, clock: '2026-10-04T10:00:00' });
    const { page } = P; const ev = (f, a) => page.evaluate(f, a);
    const fs = await ev(() => { const L = window.__ironlog; L.state.settings.onboarded = true; L.state.sessions = []; L.invalidate(); return { sq: L.suggest('backSquat', { sets: 3, repMin: 6, repMax: 10, rir: 2, rest: 150, inc: 2.27 }, {}).text, curl: L.suggest('dbCurl', { sets: 2, repMin: 10, repMax: 15, rir: 2, rest: 60, inc: 2.27 }, {}).text }; });
    ok(/^Pick a weight for 6 to 10 reps. Stop with about 2 reps to spare\.$/.test(fs.sq) && !/Warm up/.test(fs.sq + fs.curl), 'a first session says, in one line per exercise, how to pick a load', fs);
    const pv = await ev(() => { const L = window.__ironlog; L.ui.tab = 'today'; L.ui.folds['today:session'] = true; L.render(); const e = document.querySelector('#view [data-sk="today:session"]'); return e ? e.innerText : ''; });
    ok(/Warm up before your first big lift/.test(pv), 'and the workout preview says once to warm up on the first big lift', pv.slice(0, 200));
    await ev(() => window.__ironlog.impStart({ text: 'Sep 30\nBench press 185x8, 185x8\nLateral raise 1.5x40' })); await wait(300);
    const odd = await ev(() => { const e = document.getElementById('impOdd'); return e ? e.innerText : null; });
    ok(odd && /These look off/.test(odd) && /x 40/.test(odd) && !/Bench/.test(odd), 'import: a line that reads as 1.5 lb for 40 reps is flagged to check, a normal one is not', odd);
    await ev(() => window.__ironlog.ACT.mClose());
    // The rest day: the card is the next training day and says so.
    const rest = await ev(() => { const L = window.__ironlog; const R = L.state.routines.find(r => r.id === L.state.activeRoutineId); const ri = R.days.findIndex(d => d.rest); const prev = ri - 1;
      L.state.sessions = [{ id: 'r1', date: '2026-10-03', dayIdx: prev, dayId: R.days[prev].id, dayName: R.days[prev].name, routineId: R.id, free: false, notes: '', ex: [{ exId: R.days[prev].items[0].exId, sets: [{ w: 20, r: 10, rir: 1, warm: false }] }] }];
      L.invalidate(); L.ui.todayDay = null; L.ui.tab = 'today'; L.render(); const h = document.querySelector('.hero'); return h ? h.innerText.replace(/\s+/g, ' ') : null; });
    ok(rest && /· Rest day Rest Nothing planned today/i.test(rest) && /Next, tomorrow Chest/i.test(rest) && !/Day 1 of/i.test(rest), 'on a rest day the card says it is a rest day with nothing planned, and names the next workout and when (and not Day 1 of 7, r34.1)', rest);
    ok(!P.errors.length, 'no page errors (second pass)', P.errors);
    await P.browser.close();
  }

  // ---- Auto-mark, typed reps, then the RIR box near the bottom of the screen: the strip opens, picking ticks the set.
  {
    const P = await open('index.html', { clock: '2026-09-26T10:00:00' });
    const { page } = P; const ev = (f, a) => page.evaluate(f, a);
    await ev(() => { const L = window.__ironlog; L.state.settings.onboarded = true; L.state.settings.autoDone = true; L.render(); });
    await page.click('.hero [data-act="startSession"]:not([data-light])'); await wait(150);
    await page.fill('[data-f="w"][data-b="0"][data-s="0"]', '185'); await page.fill('[data-f="r"][data-b="0"][data-s="0"]', '8');
    await page.click('.rirb[data-b="0"][data-s="0"]'); await wait(200);
    const a = await ev(() => ({ strip: !!document.querySelector('.rirstrip[data-b="0"][data-s="0"]'), done: window.__ironlog.state.draft.ex[0].sets[0].done }));
    await page.click('.rirstrip [data-v="2"]'); await wait(200);
    const b = await ev(() => { const s = window.__ironlog.state.draft.ex[0].sets[0]; return { done: s.done, rir: s.rir, r: s.r }; });
    ok(a.strip && !a.done && b.done && b.rir === 2 && b.r === 8, 'auto-mark: reps typed, then the RIR box opens its strip (the timer bar no longer rises under the tap), and picking ticks the set', { a, b });
    ok(!P.errors.length, 'no page errors (RIR after reps)', P.errors);
    await P.browser.close();
  }

  // ---- An untouched edit of a saved session closes without asking.
  {
    const P = await open('index.html', { touch: true, clock: '2026-10-04T10:00:00' });
    const { page } = P; const ev = (f, a) => page.evaluate(f, a);
    await ev(() => { const L = window.__ironlog; L.state.settings.onboarded = true; L.state.sessions = [{ id: 's1', date: '2026-10-02', dayIdx: 0, dayId: null, dayName: 'A', routineId: '', free: true, notes: '', ex: [{ exId: 'bench', sets: [{ w: 60, r: 8, rir: 1, warm: false }] }] }]; L.invalidate(); L.saveNow(); });
    await ev(() => window.__ironlog.ACT.histEdit({ dataset: { id: 's1' } })); await wait(200);
    await ev(() => window.__ironlog.ACT.discard()); await wait(150);
    const e = await ev(() => ({ modal: window.__ironlog.ui.modal && window.__ironlog.ui.modal.title, draft: !!window.__ironlog.state.draft, toast: document.getElementById('toast').innerText }));
    ok(!e.modal && !e.draft && /No changes/.test(e.toast), 'cancelling an edit with no change closes it without "Discard this session?"', e);
    ok(!P.errors.length, 'no page errors (edit)', P.errors);
    await P.browser.close();
  }

  console.log(fails.length ? `FAILURES ${fails.length}` : 'ALL PASS');
  process.exit(fails.length ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
