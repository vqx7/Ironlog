// r40 (backlog item 41): Settings, Count RIR 4 to 5 as half a set, off by
// default. On, a working set at RIR 4 or 5 counts half toward the weekly hard
// sets, the targets they are read against, This week and the plan's weekly
// sets; estimates, PRs, recovery (dayMus) and the per-workout count stay on
// hard sets only. With RIR off the setting does nothing and is not shown.
// Runs on the source and again on dist/ (tests/run.js).
const { open } = require('./h');
const fails = []; const ok = (c, m, x) => { if (!c) { fails.push(m); console.log('FAIL', m, x !== undefined ? JSON.stringify(x) : ''); } else console.log('ok  ', m); };
const wait = ms => new Promise(r => setTimeout(r, ms));
const FILE = 'index.html';
// Settings' Workout page, where the effort settings stand.
const openWorkout = () => { const L = window.__ironlog; L.ui.tab = 'settings'; L.ACT.setOpen({ dataset: { g: 'workout' } }); L.render(); };
// The words of the half-a-set row's own name, without its i.
const halfName = () => { const b = document.querySelector('#set-rirHalf .a b'); return b ? b.innerText.trim().replace(/\s*i$/, '') : null; };

(async () => {
  const { engine } = require('./h');
  const browser = await engine.launch();
  for (const dark of [false, true]) {
    const T = dark ? ' (dark)' : ' (light)';
    const P = await open(FILE, { browser, touch: true, dark, w: 375, h: 760, clock: '2026-10-11T12:00:00' });
    const ev = (f, a) => P.page.evaluate(f, a);

    // Five weeks of bench, once a week on Wednesday: 3 sets at RIR 2, 1 at RIR 4, 2 at RIR 5.
    // Bench: chest 1, front delts and triceps half each.
    const read = () => ev(() => {
      const L = window.__ironlog; L.invalidate(); const I = L.IDX(); const wk = L.weekStart('2026-10-08');
      const e = L.EX('bench'); return { chest: (I.weekSets[wk] || {}).chest, tri: (I.weekSets[wk] || {}).triceps, hard: I.weekHard[wk], day: (I.dayMus['2026-10-08'] || {}).chest, best: I.exStats.bench.best, avg: (L.actualAvg4() || {}).chest, sec: e.secondary.slice(), got: L.weekStats().got, tgt: L.weekStats().tgt };
    });
    await ev(() => {
      const L = window.__ironlog; const LB = 0.45359237; const s = L.state; s.settings.onboarded = true; s.settings.unit = 'lb'; delete s.settings.rirMode; delete s.settings.rirHalf;
      const sets = [2, 2, 2, 4, 5, 5].map(rir => ({ w: 185 * LB, r: 8, rir, done: true }));
      s.sessions = [0, 1, 2, 3, 4].map(i => ({ id: 'h' + i, date: L.addDays('2026-09-10', i * 7), dayIdx: 0, dayId: null, dayName: 'T', routineId: '', notes: '', ex: [{ exId: 'bench', rr: [6, 10], sets: JSON.parse(JSON.stringify(sets)) }] }));
      s.draft = null; L.state = L.normalize(s); L.invalidate();
    });

    // ---------- 1. Off by default: only RIR 4 or less ----------
    const off = await read();
    ok(off.chest === 4 && off.hard === 4 && off.day === 4 && off.avg === 4, 'off (the default): 4 hard sets of chest a week, the RIR 5 sets not counted' + T, off);
    ok(off.sec.includes('triceps') && off.tri === 2, 'helpers half of that: triceps 2' + T, off.tri);

    // ---------- 2. The setting ----------
    await ev(openWorkout);
    const name1 = await ev(halfName);
    const ui1 = await ev(label => { const b = document.querySelector('[data-s="rirHalf"][role="switch"]'); const a = document.querySelector('[data-s="rirAsk"][role="switch"]'); return b ? { checked: b.getAttribute('aria-checked') === 'true', label, h: b.getBoundingClientRect().height, ask: a.getBoundingClientRect().height } : null; }, name1);
    ok(ui1 && !ui1.checked && ui1.label === 'Count RIR 5 as Half a Set' && Math.abs(ui1.h - ui1.ask) < 1, 'Settings has Count RIR 5 as Half a Set, off, sized like the switch above it' + T, ui1);
    await ev(() => document.querySelector('[data-s="rirHalf"][role="switch"]').click()); await wait(120);
    const onSt = await ev(() => ({ s: window.__ironlog.state.settings.rirHalf, toast: document.getElementById('toast').innerText, stored: JSON.parse(__stored()).settings.rirHalf }));
    ok(onSt.s === true && onSt.stored === true && /half a set/.test(onSt.toast), 'ticked, it is saved and says so' + T, onSt);

    // ---------- 3. On: RIR 5 counts half, toward the week only ----------
    const on = await read();
    // 4 hard + 2 sets at RIR 5 at half = 5; triceps half of that.
    ok(on.chest === 5 && on.hard === 5 && on.tri === 2.5 && on.avg === 5, 'on: 4 + 2 x 0.5 = 5 sets of chest a week, triceps 2.5, the average too' + T, on);
    ok(on.day === 4, 'recovery and Pick for Me still read 4 hard sets that day' + T, on.day);
    ok(on.best === off.best && on.best > 0, 'the best estimate is unchanged' + T, { on: on.best, off: off.best });
    // This week: a session on Thursday of this week.
    const wk = await ev(() => { const L = window.__ironlog; const LB = 0.45359237; L.state.sessions.push({ id: 'tw', date: '2026-10-09', dayIdx: 0, dayId: null, dayName: 'T', routineId: '', notes: '', ex: [{ exId: 'bench', rr: [6, 10], sets: [2, 4, 5].map(rir => ({ w: 185 * LB, r: 8, rir, done: true })) }] }); L.invalidate(); const got = L.weekStats().got; L.state.sessions = L.state.sessions.filter(x => x.id !== 'tw'); L.invalidate(); return got; });
    ok(wk === 7.5, 'This week: Thursday\'s 5 and Friday\'s 2 hard sets and a half, 7.5' + T, wk);

    // ---------- 4. The plan's weekly sets ----------
    const plan = await ev(() => {
      const L = window.__ironlog; const R = L.activeRoutine(); const d = R.days.find(x => !x.rest && x.items.length); const keep = JSON.parse(JSON.stringify(R));
      R.days.forEach(x => { if (x !== d) { x.items = []; } }); d.items = [{ ...d.items[0], exId: 'bench', sets: 4, rir: 5 }, { ...d.items[0], uid: 'u2', exId: 'bench', sets: 3, rir: 1 }];
      const f = { on: L.planSetsPerWeek(R, false), deload: L.planSetsPerWeek(R, true) };
      L.state.settings.rirHalf = undefined; delete L.state.settings.rirHalf; f.off = L.planSetsPerWeek(R, false); L.state.settings.rirHalf = true;
      Object.assign(R, keep); return f;
    });
    // Weekly schedule assumed: 3 hard + 4 x 0.5 = 5; off: 3. A deload halves each item: ceil(4/2)=2 x 0.5 + ceil(3/2)=2 = 3.
    ok(plan.off === 3 && plan.on === 5 && plan.deload === 3, 'planned: 3 sets at RIR 1 and 4 at RIR 5 are 5 a week on, 3 off, 3 in a deload week' + T, plan);

    // ---------- 4b. The label in the lifter's own effort scale ----------
    const lbl = await ev(() => { const L = window.__ironlog; const o = {}; for (const k of ['half', 'rpe', undefined]) { if (k) L.state.settings.rirScale = k; else delete L.state.settings.rirScale; L.ui.tab = 'settings'; L.ACT.setOpen({ dataset: { g: 'workout' } }); L.render(); o[k || 'whole'] = document.querySelector('#set-rirHalf .a b').innerText.trim().replace(/\s*i$/, ''); } return o; });
    ok(lbl.whole === 'Count RIR 5 as Half a Set' && lbl.half === 'Count RIR 4.5 to 5 as Half a Set' && lbl.rpe === 'Count RPE 5 to 5.5 as Half a Set', 'the setting reads in the effort scale in use (RIR, half reps, RPE)' + T, lbl);

    // ---------- 4c. Corrected RIR can read a call of 4 as 6: still half a set ----------
    const cal = await ev(() => {
      const L = window.__ironlog; const LB = 0.45359237; const s = L.state; const keep = s.sessions.slice();
      // Eight calibration sets each 3 reps past the call: the correction is +2, the cap.
      for (let i = 0; i < 8; i++) s.sessions.push({ id: 'c' + i, date: L.addDays('2026-08-10', i * 3), dayIdx: 0, dayId: null, dayName: 'T', routineId: '', notes: '', ex: [{ exId: 'bench', rr: [6, 10], sets: [{ w: 135 * LB, r: 12, rir: 0, done: true, cal: { at: 8, pred: 1 } }] }] });
      s.settings.rirMode = 'cal'; L.invalidate(); const I = L.IDX(); const wk = L.weekStart('2026-10-08');
      const out = { bias: L.calStats().cls.c.bias, chest: (I.weekSets[wk] || {}).chest };
      delete s.settings.rirMode; s.sessions = keep; L.invalidate(); return out;
    });
    // Called 2 reads 4, a hard set still; called 4 reads 6 and called 5 is not corrected, both past 4: 3 + 3 x 0.5.
    ok(cal.bias === 2 && cal.chest === 4.5, 'with Corrected RIR (+2), calls of 2 read as 4 and count whole, calls of 4 and 5 read past 4 and count half: 4.5 sets' + T, cal);

    // ---------- 5. RIR off: nothing to do ----------
    const rOff = await ev(() => { const L = window.__ironlog; L.state.settings.rirMode = 'off'; L.invalidate(); L.render(); const I = L.IDX(); const v = (I.weekSets[L.weekStart('2026-10-08')] || {}).chest; const shown = !!document.querySelector('[data-s="rirHalf"]'); delete L.state.settings.rirMode; L.invalidate(); L.render(); return { v, shown }; });
    ok(rOff.v === 6 && !rOff.shown, 'with RIR off every working set counts (6), and the setting is hidden' + T, rOff);

    // ---------- 6. Off again, Undo, what is stored ----------
    await ev(openWorkout); await ev(() => document.querySelector('[data-s="rirHalf"][role="switch"]').click()); await wait(120);
    const back = await read();
    ok(back.chest === 4 && (await ev(() => window.__ironlog.state.settings.rirHalf)) === undefined, 'unticked, the week is 4 again and nothing is stored' + T, back.chest);
    await ev(() => window.__ironlog.ACT.undo()); await wait(250);
    ok((await ev(() => window.__ironlog.state.settings.rirHalf)) === true && (await read()).chest === 5, 'Undo turns it back on' + T);
    const norm = await ev(() => { const L = window.__ironlog; const s = JSON.parse(JSON.stringify(L.state)); s.settings.rirHalf = 'yes'; const a = L.normalize(s).settings.rirHalf; s.settings.rirHalf = true; const b = L.normalize(s).settings.rirHalf; delete s.settings.rirHalf; const c = 'rirHalf' in L.normalize(s).settings; return { a, b, c }; });
    ok(norm.a === undefined && norm.b === true && norm.c === false, 'only true is kept; absent otherwise' + T, norm);

    // ---------- 7. A drop, then a climb: one line through every workout, so no two numbers that point different ways ----------
    const dis = await ev(() => {
      const L = window.__ironlog; const LB = 0.45359237; const s = L.state; const keep = s.sessions;
      // 200 lb, then 184 (8% down, not a lighter session), then climbing 3 a week to 196: the ends say down 2%, the last weeks up.
      s.sessions = [200, 184, 187, 190, 193, 196].map((w, i) => ({ id: 'd' + i, date: L.addDays('2026-08-30', i * 7), dayIdx: 0, dayId: null, dayName: 'T', routineId: '', notes: '', ex: [{ exId: 'bench', rr: [6, 10], sets: [0, 1, 2].map(() => ({ w: w * LB, r: 8, rir: 1, done: true })) }] }));
      L.invalidate(); const word = L.IDX().exStats.bench.trend.word;
      // The lift's own page (3.0) says how its trend was read, behind the i by how far it has come, after what a best estimate is.
      const page = window.__t.lift('bench'); const said = page.tip.split('Not a tested max.').pop().trim(), tip = page.tip;
      const out = { word, said, tip, two: /different ways|disagree/.test(page.text + tip + page.why) }; s.sessions = keep; L.invalidate(); return out;
    });
    ok(dis.word === 'unclear' && /^No clear change over 5 weeks\./.test(dis.said) && /A week, give or take|a week, give or take/.test(dis.tip) && !dis.two, 'a drop then a climb reads as no clear change, with one rate and its margin behind the i' + T, dis);

    // ---------- 8. The Guide, 320 px ----------
    const guide = await ev(() => { const L = window.__ironlog; L.openModal({ kind: 'guide' }); const t = document.getElementById('modal').textContent; L.ACT.mClose(); return t; });
    ok(/With Count RIR 5 as Half a Set on in Settings, Workout, a working set past RIR 4 counts half/.test(guide), 'the Guide says what it does' + T);
    await P.page.setViewportSize({ width: 320, height: 640 });
    // Since 3.0 Settings is a list and seven pages: each is opened and none scrolls sideways.
    ok(await ev(() => { const L = window.__ironlog; const fits = () => (document.getElementById('page')||document.documentElement).scrollWidth <= innerWidth; L.ui.tab = 'settings'; L.ui.pages = []; L.render(); let all = fits(); for (const g of ['you', 'gym', 'workout', 'look', 'data', 'help', 'more']) { L.ui.pages = []; L.ACT.setOpen({ dataset: { g } }); L.render(); document.querySelectorAll('#view details').forEach(d => d.open = true); all = all && fits(); } return all; }), 'Settings fits 320 px' + T);

    const errs = P.errors.filter(e => !/favicon/.test(e));
    ok(!errs.length, 'no page errors' + T, errs);
    await P.page.close();
  }
  await browser.close();
  if (fails.length) { console.log(`\n${fails.length} FAILED`); process.exit(1); }
  console.log('\nALL PASS');
})().catch(e => { console.error(e); process.exit(1); });
