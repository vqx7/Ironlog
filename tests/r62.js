// r62: the sheets and the exercise picker moved into typed modules (PENDING
// 355; ARCHITECTURE.md, What is left). Run on r61 (`node tests/r62.js
// baselines/r61.html`, R62_ONLY=n for one section):
//   1  (a guard) every sheet, opened as the app opens it, in the states a lifter meets it in, light and dark, pounds
//      and kilograms, drawn with no page error and nothing undefined, NaN or [object Object] on screen (CL-3, 2.40;
//      until then r61 and r62 compared, docs/ARCHIVE.md).
//   2  (a guard) Pick for me, Swap's closest matches, Limited equipment and Short on time on N wide histories
//      (R62_N, 1,000 by default): the cycle, a day's sets, each muscle's week and recovery, the days ranked and why,
//      the session's sets, the exercises ranked to add, the swaps, a day under three sets of equipment, the trim to
//      four budgets and the Pick for me sheets: every call answers with no crash, no sheet shows undefined or NaN,
//      and the page logs no error (CL-3, 2.40; until then r61 and r62 compared call for call).
//   3  a ticked set's load cleared (V on r61's preview, 2026-10-26: set 2
//      ticked on its grey 225, its load then cleared, stayed ticked with no
//      weight, and the recap read it as 0 x 8): the set is unticked, as a
//      ticked set's reps cleared already untick it; ticked again it takes
//      the grey load; Finish saves 225 x 8 on every set and the recap has
//      no 0. A bodyweight lift's added load cleared keeps its tick (its load
//      may be none). Fails on r61.
const { engine, screenOf, screenLeaks, open } = require('./h');
const { wide, specOf } = require('./wide');
const FILE = process.argv[2] || 'index.html';
const fails = [];
const ok = (c, m, x) => { if (!c) { fails.push(m); console.log('FAIL', m, x !== undefined ? JSON.stringify(x).slice(0, 1500) : ''); } else console.log('ok  ', m); return !!c; };
const ONLY = process.env.R62_ONLY ? process.env.R62_ONLY.split(',') : null;
const run = n => !ONLY || ONLY.includes(String(n));
const N = +process.env.R62_N || 1000;

const { SHEETS } = require('./sheetstates');

(async () => {
  const browser = await engine.launch();

  // ---- 1. Every sheet, opened as the app opens it, drawn on this build with no page error and nothing
  // undefined, NaN or [object Object] on screen (CL-3, 2.40). Until 2.40 this section compared r61 and r62 as published, so it read
  // no code of the build under test (docs/ARCHIVE.md).
  if (!run(1));
  else if (process.env.IRONLOG_FILE) console.log('note r62 section 1 reads the source build');
  else for (const [name, seed, prep, want] of SHEETS) {
    const b = await screenOf(FILE, { browser, seed, tab: 'today', prep, root: 'modal', spaces: true });
    const leaks = screenLeaks(b);
    ok(!b.errors.length && !leaks.length, `1. ${name}: drawn, with no page error and no undefined, NaN or [object Object] on screen`, { errors: b.errors, leaks });
    // The case is the sheet it names (a prep that missed it would read an empty sheet).
    ok(want.test(b.text), `1. ${name}: the sheet is open and in that state`, b.text.slice(0, 160));
    // and of a lift in the log (an id not in it reads as a deleted exercise).
    ok(!/Deleted exercise/.test(b.text), `1. ${name}: of a lift in the log`, b.text.slice(0, 160));
  }

  // ---- 2. Pick for me, the swaps, Limited equipment and Short on time on the wide histories, on this build: every call
  // answers without a crash, its sheet shows nothing undefined or NaN, and the page logs no error (CL-3, 2.40). Until 2.40
  // this section compared r61 and r62 as published, call for call, so it read no code of the build under test.
  if (run(2) && !process.env.IRONLOG_FILE) {
    const digest = spec => {
      const L = window.__ironlog;
      const ser = new Function(`return (${spec.ser})`)(), err = new Function(`return (${spec.err})`)();
      const out = [];
      const call = (name, ...args) => { let r; try { r = L[name](...args); } catch (e) { r = err(e); } out.push(name + '\t' + ser(args) + '\t' + ser(r)); return r; };
      const raw = JSON.parse(spec.raw);
      const week = (() => { const d = new Date(); const g = (d.getDay() + 6) % 7; d.setDate(d.getDate() - g); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; })();
      if (Array.isArray(raw.settings.restWeeks)) raw.settings.restWeeks = raw.settings.restWeeks.map(w => (w === 'THIS_WEEK' ? week : w));
      if (raw.deloadWeek === 'THIS_WEEK') raw.deloadWeek = week;
      L.state = L.normalize(raw); L.invalidate();
      const s = L.state;
      const dates = s.sessions.map(x => x.date).sort();
      const mid = dates.length ? dates[Math.floor(dates.length / 2)] : spec.today;
      const MK = Object.keys(s.settings.bands);
      const R = L.activeRoutine();
      for (const r of s.routines) { call('cycleState', r); call('cycleState', r, mid); }
      for (const d of R.days) call('sessionMuscleSets', d);
      for (const m of MK) { call('rolling7', m); call('rolling7', m, { [m]: 3 }, mid); call('recovery', m); call('recovery', m, mid); }
      const rk = call('rankDays');
      for (const row of rk.rows) call('dayReasons', row, rk.r7);
      const EQS = [['barbell', 'dumbbell', 'bodyweight'], ['bodyweight'], ['machine', 'cable', 'smith']];
      for (const id of spec.ids) { call('swapCands', id); call('swapCands', id, new Set(EQS[0]), new Set(spec.ids.slice(0, 2)), 8); }
      for (const d of R.days) for (const eq of EQS) call('eqPlan', d, new Set(eq));
      // A session on each training day (and one with none), some sets done, on the day itself and on a past one, full, deload and lighter.
      const days = R.days.map((d, i) => [d, i]).filter(([d]) => !d.rest && d.items.length).slice(0, 3);
      const drafts = [];
      for (const [d, i] of days) {
        const ex = d.items.map((it, bi) => ({ exId: it.exId, plan: { sets: +it.sets || 1, rest: +it.rest || 0, ss: it.ss || null, repMin: it.repMin, repMax: it.repMax, rir: it.rir, inc: it.inc }, sets: Array.from({ length: +it.sets || 1 }, (_, k) => { const on = k < bi % 3; return { w: on ? 50 + bi : null, r: on ? 8 - k : null, rir: on ? k % 3 : null, done: on, warm: false, drop: false }; }) }));
        drafts.push({ id: 'd' + i, date: spec.today, dayIdx: i, dayId: d.id, routineId: R.id, ex });
        drafts.push({ id: 'p' + i, date: mid, dayIdx: i, dayId: d.id, routineId: R.id, ex, deload: i % 2 === 0, light: i % 2 === 1 });
      }
      drafts.push({ id: 'f', date: spec.today, dayIdx: -1, dayId: null, routineId: R.id, ex: [] });
      const sheet = () => { const t = document.getElementById('modal').innerText; L.ACT.mClose(); return t.replace(/\s+/g, ' '); };
      for (const d of drafts) {
        call('sessionMuscles', d);
        call('rankExercises', d);
        for (const mins of [15, 30, 45, 75]) call('shortPlan', d, mins);
        L.state.draft = JSON.parse(JSON.stringify(d)); L.invalidate();
        L.openModal({ kind: 'pickEx' }); out.push('pickEx sheet\t' + sheet());
        L.openModal({ kind: 'picker', mode: 'addBlock', title: 'Add Exercise to Session', q: '', m: '' }); out.push('picker sheet\t' + sheet());
        L.state.draft = null; L.invalidate();
      }
      // Strength as the goal, with priorities: the strength focus and the priority muscles in the ranking.
      s.settings.profile = { ...(s.settings.profile || {}), goal: 'strength' }; s.settings.priorities = MK.slice(0, 2); L.invalidate();
      for (const d of drafts) call('rankExercises', d);
      L.openModal({ kind: 'pickToday' }); out.push('pickToday sheet\t' + sheet());
      return out.join('\n');
    };
    const T0 = new Date('2026-10-11T12:00:00');
    const setup = async (ctx, page) => { await page.clock.setFixedTime(T0); };
    const B = await open(FILE, { browser, setup });
    const LIB = await B.page.evaluate(() => window.__ironlog.libExercises());
    let calls = 0; const crashed = [], leaked = [];
    const t0 = Date.now();
    for (let i = 0; i < N; i++) {
      const h = wide(62000 + i, LIB);
      await B.page.clock.setFixedTime(new Date(h.today + 'T12:00:00'));
      const lines = (await B.page.evaluate(digest, specOf(h))).split('\n');
      calls += lines.length;
      // A refusal is an answer; a TypeError or a ReferenceError is a crash in the code.
      for (const l of lines) if (/"ERR (TypeError|ReferenceError|RangeError)/.test(l) && crashed.length < 5) crashed.push({ seed: 62000 + i, l: l.slice(0, 400) });
      for (const l of lines) if (/sheet\t/.test(l) && /\bundefined\b|\bNaN\b|\[object Object\]/.test(l) && leaked.length < 5) leaked.push({ seed: 62000 + i, l: l.slice(0, 400) });
    }
    ok(!crashed.length && !leaked.length, `2. Pick for Me, the swaps, Limited Equipment and Short on Time answer every call on all ${N} wide histories with no crash and nothing undefined or NaN in a sheet (${calls} calls and sheets, ${Math.round((Date.now() - t0) / 1000)} s)`, { crashed, leaked });
    ok(!B.errors.length, '2. no page errors', B.errors.slice(0, 3));
    await B.ctx.close();
  }

  // ---- 3. A ticked set's load cleared is unticked (V on r61's preview, 2026-10-26).
  if (run(3)) {
    const P = await open(FILE, { browser, setup: async (ctx, page) => { await page.clock.setFixedTime(new Date('2026-10-26T10:00:00')); } });
    const { page } = P; const ev = (f, a) => page.evaluate(f, a); const wait = ms => new Promise(r => setTimeout(r, ms));
    await ev(() => { const L = window.__ironlog; const S = L.state; S.settings.onboarded = true; S.settings.unit = 'lb'; S.settings.autoDone = false;
      S.routines = [{ id: 'R1', name: 'Mine', schedule: 'weekly', days: [0, 1, 2, 3, 4, 5, 6].map(i => ({ id: 'D' + i, name: 'Push', rest: false, items: [{ uid: 'u' + i, exId: 'bench', sets: 3, repMin: 6, repMax: 10, rir: 2, rest: 150, inc: 2.5, ss: null }, { uid: 'p' + i, exId: 'pullup', sets: 1, repMin: 6, repMax: 10, rir: 2, rest: 120, inc: 2.5, ss: null }] })) }];
      S.activeRoutineId = 'R1'; S.sessions = []; L.state = L.normalize(S); L.invalidate(); L.saveNow(); L.ui.tab = 'today'; L.render(); });
    await wait(200);
    await page.click('#view .hero [data-act="startSession"]:not([data-light="1"])'); await wait(300);
    const q = (f, b, s) => `#view [data-f="${f}"][data-b="${b}"][data-s="${s}"]`;
    const type = async (f, b, s, v) => { await page.click(q(f, b, s)); await page.keyboard.press('Control+A'); await page.keyboard.type(String(v)); await ev(() => document.activeElement && document.activeElement.blur()); await wait(150); };
    const clear = async (f, b, s) => { await page.click(q(f, b, s)); await page.keyboard.press('Control+A'); await page.keyboard.press('Backspace'); await ev(() => document.activeElement && document.activeElement.blur()); await wait(200); };
    const tick = async (b, s) => { await page.click(`#view [data-act="sDone"][data-b="${b}"][data-s="${s}"]`); await wait(200); };
    const sets = b => ev(b => window.__ironlog.state.draft.ex[b].sets.map(x => ({ lb: x.w == null ? null : Math.round(x.w / 0.45359237), r: x.r, done: !!x.done })), b);
    await type('w', 0, 0, 225); await type('r', 0, 0, 8); await tick(0, 0);
    await type('r', 0, 1, 8); await tick(0, 1);
    const before = await sets(0);
    ok(before[1].done && before[1].lb === 225, '3. set 2 ticked on its grey 225 is 225 x 8', before);
    await clear('w', 0, 1);
    const after = await sets(0);
    ok(!after[1].done && after[1].lb == null && after[1].r === 8, '3. its load cleared, set 2 is unticked, its reps kept (r61 kept it ticked with no weight)', after);
    const grey = await ev(s => document.querySelector(s).placeholder, q('w', 0, 1));
    ok(grey === '225', '3. the row shows the grey 225 again', grey);
    await tick(0, 1);
    const again = await sets(0);
    ok(again[1].done && again[1].lb === 225, '3. ticked again, it takes the grey 225', again);
    await type('w', 0, 2, 225); await type('r', 0, 2, 5); await tick(0, 2);
    // A bodyweight lift's added load: cleared, the set keeps its tick (none added is a load it may have).
    await type('w', 1, 0, 25); await type('r', 1, 0, 8); await tick(1, 0);
    await clear('w', 1, 0);
    const pu = await sets(1);
    ok(pu[0].done && pu[0].lb == null, '3. a pull-up\'s added load cleared keeps its tick', pu);
    await page.click('#view [data-act="finish"]');
    const asked = [];
    for (let k = 0; k < 6; k++) { await wait(150); const m = await ev(() => { const m = window.__ironlog.ui.modal; return m ? { kind: m.kind, title: m.title || '' } : null; }); if (!m || m.kind !== 'confirm') break; asked.push(m.title); await page.click('#modal [data-act="mAlt"]'); }
    await wait(250);
    const recap = await ev(() => (document.getElementById('modal').innerText || '').replace(/\s+/g, ' '));
    const saved = await ev(() => { const s = window.__ironlog.state.sessions.slice(-1)[0]; return s ? s.ex.map(b => ({ exId: b.exId, sets: b.sets.map(x => [x.w == null ? null : Math.round(x.w / 0.45359237), x.r]) })) : null; });
    const bench = saved && saved.find(b => b.exId === 'bench');
    ok(!asked.length && bench && JSON.stringify(bench.sets) === '[[225,8],[225,8],[225,5]]', '3. Finish asks nothing and saves the bench as 225 x 8, 225 x 8, 225 x 5', { asked, saved });
    ok(/Session Saved/.test(recap) && !/\b0 ?[x×] ?\d/.test(recap), '3. the recap has no 0 x reps', recap.slice(0, 400));
    ok(!P.errors.length, '3. no page errors', P.errors);
    await P.ctx.close();
  }

  // ---- 4. A load typed into a set its cleared load unticked is ticked again (the independent review of r62).
  if (run(4)) {
    const ROUTINE = "S.routines=[{id:'R1',name:'Mine',schedule:'weekly',days:[0,1,2,3,4,5,6].map(i=>({id:'D'+i,name:'Push',rest:false,items:[{uid:'u'+i,exId:'bench',sets:3,repMin:6,repMax:10,rir:2,rest:150,inc:2.5,ss:null}]}))}];S.activeRoutineId='R1';";
    for (const mode of ['live', 'live, auto-mark', 'past', 'History edit']) {
      const P = await open(FILE, { browser, setup: async (ctx, page) => { await page.clock.setFixedTime(new Date('2026-10-26T10:00:00')); } });
      const { page } = P; const ev = (f, a) => page.evaluate(f, a); const wait = ms => new Promise(r => setTimeout(r, ms));
      await ev(([mode, ROUTINE]) => { const L = window.__ironlog; const S = L.state; S.settings.onboarded = true; S.settings.unit = 'lb'; S.settings.autoDone = mode === 'live, auto-mark'; S.settings.timerMode = 'auto';
        eval(ROUTINE); S.sessions = [];
        if (mode === 'History edit') S.sessions = [{ id: 'S1', date: '2026-10-24', routineId: 'R1', dayId: 'D5', dayIdx: 5, dayName: 'Push', ex: [{ exId: 'bench', sets: [[225, 8], [225, 8], [225, 6]].map(([w, r]) => ({ w: w * 0.45359237, r, rir: 2 })) }] }];
        L.state = L.normalize(S); L.invalidate(); L.saveNow(); L.ui.tab = mode === 'History edit' ? 'history' : 'today'; L.render(); }, [mode, ROUTINE]);
      await wait(250);
      const q = (f, b, s) => `#view [data-f="${f}"][data-b="${b}"][data-s="${s}"]`;
      const type = async (f, b, s, v) => { await page.click(q(f, b, s)); await page.keyboard.press('Control+A'); await page.keyboard.type(String(v)); await ev(() => document.activeElement && document.activeElement.blur()); await wait(200); };
      const clear = async (f, b, s) => { await page.click(q(f, b, s)); await page.keyboard.press('Control+A'); await page.keyboard.press('Backspace'); await ev(() => document.activeElement && document.activeElement.blur()); await wait(200); };
      const tick = async (b, s) => { await page.click(`#view [data-act="sDone"][data-b="${b}"][data-s="${s}"]`); await wait(200); };
      const set = k => ev(k => { const x = window.__ironlog.state.draft.ex[0].sets[k]; return { lb: x.w == null ? null : Math.round(x.w / 0.45359237), r: x.r, done: !!x.done }; }, k);
      const left = () => ev(() => { const t = window.__ironlog.timer; return t && t.end ? Math.round((t.end - Date.now()) / 1000) : null; });
      if (mode === 'History edit') {
        await ev(() => window.__ironlog.ACT.histEdit({ dataset: { id: 'S1' } })); await wait(300);
        if (await ev(() => window.__ironlog.ui.modal && window.__ironlog.ui.modal.kind === 'confirm')) { await page.click('#modal [data-act="mOk"]'); await wait(300); }
      } else if (mode === 'past') {
        await ev(() => window.__ironlog.ACT.pastOpen({ dataset: { date: '2026-10-24' } })); await wait(250);
        await page.click('#modal [data-act="pastGo"]'); await wait(300);
        await type('w', 0, 0, 225); await type('r', 0, 0, 8);
      } else {
        await page.click('#view .hero [data-act="startSession"]:not([data-light="1"])'); await wait(300);
        await type('w', 0, 0, 225); await type('r', 0, 0, 8);
        if (!(await set(0)).done) await tick(0, 0);
        await type('r', 0, 1, 8); if (!(await set(1)).done) await tick(0, 1);
        await page.clock.setFixedTime(new Date('2026-10-26T10:01:40')); await wait(300);
      }
      const rest0 = mode.startsWith('live') ? await left() : null;
      await clear('w', 0, 0);
      const cleared = await set(0);
      await type('w', 0, 0, 230);
      const after = await set(0);
      ok(!cleared.done && after.done && after.lb === 230 && after.r === 8, `4. ${mode}: cleared it is unticked, and 230 typed ticks it again as 230 x 8`, { cleared, after });
      if (mode.startsWith('live')) { const rest1 = await left(); ok(rest0 != null && rest1 != null && Math.abs(rest1 - rest0) <= 2, `4. ${mode}: the rest under way goes on (${rest0} s left before, ${rest1} s after)`, { rest0, rest1 }); }
      // Set 2's load cleared and its checkmark tapped on the grey load (230, from set 1): the same set again, the rest still going on.
      if (mode.startsWith('live')) {
        await clear('w', 0, 1);
        const off = await set(1);
        await tick(0, 1);
        const again = await set(1), rest2 = await left();
        ok(!off.done && again.done && again.lb === 230 && rest2 != null && Math.abs(rest2 - rest0) <= 2, `4. ${mode}: set 2 cleared and ticked on its grey 230 is 230 x 8, the rest going on (${rest2} s left)`, { off, again, rest0, rest2 });
      }
      if (mode === 'History edit' || mode === 'past') {
        await page.click('#view [data-act="finish"]');
        const asked = [];
        for (let k = 0; k < 6; k++) { await wait(200); const m = await ev(() => { const m = window.__ironlog.ui.modal; return m ? { kind: m.kind, title: m.title || '' } : null; }); if (!m || m.kind !== 'confirm') break; asked.push(m.title); await page.click('#modal [data-act="mAlt"]'); }
        await wait(300);
        const saved = await ev(() => { const s = [...window.__ironlog.state.sessions].sort((a, b) => a.date < b.date ? 1 : -1)[0]; return s ? s.ex[0].sets.map(x => [Math.round(x.w / 0.45359237), x.r]) : null; });
        const want = mode === 'past' ? [[230, 8]] : [[230, 8], [225, 8], [225, 6]];
        ok(!asked.length && JSON.stringify(saved) === JSON.stringify(want), `4. ${mode}: Finish asks nothing and saves ${JSON.stringify(want)}`, { asked, saved });
      }
      ok(!P.errors.length, `4. ${mode}: no page errors`, P.errors);
      await P.ctx.close();
    }
  }

  // ---- 5. A past workout's date refused goes back to the date in use (the independent review of r62).
  if (run(5)) {
    const P = await open(FILE, { browser, setup: async (ctx, page) => { await page.clock.setFixedTime(new Date('2026-10-26T10:00:00')); } });
    const { page } = P; const ev = (f, a) => page.evaluate(f, a); const wait = ms => new Promise(r => setTimeout(r, ms));
    await ev(() => { const L = window.__ironlog; L.state.settings.onboarded = true; L.makeDemo(); L.saveNow(); L.ui.tab = 'history'; L.render(); });
    await wait(300);
    await ev(() => window.__ironlog.ACT.pastOpen({ dataset: {} })); await wait(300);
    const field = '#modal input[data-pbind="date"]';
    const read = () => ev(f => ({ field: document.querySelector(f).value, date: window.__ironlog.ui.modal && window.__ironlog.ui.modal.date }), field);
    await page.fill(field, '2026-10-20'); await wait(300);
    const a = await read();
    await page.fill(field, '2026-10-29'); await wait(300);
    const b = await read();
    ok(a.field === '2026-10-20' && a.date === '2026-10-20', '5. a past date picked is the one in use', a);
    ok(b.field === '2026-10-20' && b.date === '2026-10-20', '5. a future date is refused and the field goes back to 2026-10-20, the date in use', b);
    await page.click('#modal [data-act="pastGo"]'); await wait(400);
    const d = await ev(() => window.__ironlog.state.draft && window.__ironlog.state.draft.date);
    ok(d === '2026-10-20', '5. the workout is logged under the date shown', d);
    ok(!P.errors.length, '5. no page errors', P.errors);
    await P.ctx.close();
  }

  await browser.close();
  console.log(fails.length ? `\n${fails.length} FAILED` : '\nALL PASS');
  process.exit(fails.length ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
