// r61: the numbers the rules are made of named once (PENDING 350), the log
// read through its types end to end (351), and the sheets moved (r61's
// own sections, added as each is built). Run on r60 (`node tests/r61.js
// baselines/r60.html`, R61_ONLY=n for one section):
//   1  (a guard) every tab and the session screen, in lb with RIR, kg with RPE in dark, and lb with half points and RIR
//      off, and the Guide in each unit with RIR on and off, drawn with no page error and nothing undefined, NaN or
//      [object Object] on screen (CL-3, 2.40; until then r60 and r61 compared, docs/ARCHIVE.md).
//   2  the Guide says what the code does where it did not: a set rated 5 or
//      more in reserve is read as 4, reps built past the top before a large
//      step are a quarter of the top of the range with two at least, and a new
//      level is three or more lighter sessions in a row over 2 weeks or more
//      (fails on r60).
//   3  a number typed past its bound shows at once the bound a save keeps,
//      one bound in kilograms whatever the unit: a bar up to 50 kg (110.2 lb),
//      a load step up to 500 kg (1102.3 lb), a load up to 20,000 lb (9071.8 kg),
//      and the log opened again holds what the fields showed (fails on r60:
//      the bar and the step were bounded in the unit typed, 110 and 500 lb,
//      and 20000 kg typed showed 20000 until the app was opened again).
//   4  the log read through its types end to end (351), held to normalize's own rules (CL-3, 2.40; until then
//      to r60's answer with six later changes taken out by hand): on 240 wide histories, each damaged three ways,
//      and the sync's documents, it never throws; read again it gives the same answer, key order included, and
//      drops nothing more; a log keeps every record and every set's load and reps a build could have saved; a
//      log the build before saved keeps every value it wrote, whatever the field (a migration only adds; REV8-O5,
//      shown to fail on a planted change to how a set's RIR is read); a field it does not know is kept, and the
//      record keeps the key order it came in. And two inputs no build writes read as any other (both
//      fail on r60): a workout in progress saved as false, 0 or an empty string reads as none, and a log with no
//      routine gets the starter read as any routine is; and the workout in progress is cleaned in place, the very
//      object given, its own fields first in their order.
//   5  New machine or gym (343 7, 339 g, 338 B): the exercise menu marks a
//      lift as done at a new machine or gym, and tapped again takes it off;
//      marked, the lift reads as a first session (no target or grey load
//      from the old gym, no PR while logged: the new gym's leg press at 280 x
//      11 after 225 x 10), Finish saves the mark last on the exercise, and
//      the lift starts over from that session (its bests and next target the
//      new machine's, its dumbbell spacing read from it alone) with every
//      session kept and counted; the log reopens as the same bytes, r60 keeps
//      the mark it does not know, an edit from History can take it off, and
//      normalize keeps it only as true (fails on r60: no such choice).
const { open, engine, screenOf, screenLeaks, SOURCE } = require('./h');
const { wide } = require('./wide');
const FILE = process.argv[2] || 'index.html';
const OLD = 'baselines/r60.html';
const fails = [];
const ok = (c, m, x) => { if (!c) { fails.push(m); console.log('FAIL', m, x !== undefined ? JSON.stringify(x).slice(0, 1500) : ''); } else console.log('ok  ', m); return !!c; };
const ONLY = process.env.R61_ONLY ? process.env.R61_ONLY.split(',') : null;
const run = n => !ONLY || ONLY.includes(String(n));

// The starter routine's ids are made at random, so they are fixed: a failure names the same routine on every run.
const FIX = "const m={};L.state.routines.forEach((r,i)=>{m[r.id]='R'+i;r.id='R'+i;});L.state.activeRoutineId=m[L.state.activeRoutineId]||L.state.activeRoutineId;L.state.sessions.forEach(s=>{if(m[s.routineId])s.routineId=m[s.routineId];});L.saveNow();";
const DEMO = 'L.state.settings.onboarded=true;L.makeDemo();' + FIX;
const SET = o => `Object.assign(L.state.settings,${JSON.stringify(o)});L.saveNow();`;
const START = "{const R=L.state.routines.find(r=>r.id===L.state.activeRoutineId);const di=String(R.days.findIndex(x=>!x.rest&&x.items.length));L.ACT.startSession({dataset:{day:di}});}";
const VARIANTS = [['lb, RIR, light', {}], ['kg, RPE, dark', { unit: 'kg', rirScale: 'rpe', theme: 'dark' }], ['lb, half points, RIR off', { rirScale: 'half', rirMode: 'off' }]];
const TABS = ['today', 'program', 'dash', 'history', 'settings'];
(async () => {
  const browser = await engine.launch();

  // ---- 1. Every tab and the session screen in three settings, and the Guide in each unit with RIR on and off, drawn on
  // this build with no page error and nothing undefined, NaN or [object Object] on screen (CL-3, 2.40). Until 2.40 this
  // section held r61 to r60 call for call on the wide histories, and every tab and the Guide to r60's, pinned since r64 to
  // r60 and r61 as published, so it read no code of the build under test (docs/ARCHIVE.md).
  if (run(1)) {
    const T0 = new Date('2026-10-11T12:00:00');
    const setup = async (ctx, page) => { await page.clock.setFixedTime(T0); };
    for (const [vn, v] of VARIANTS) for (const tab of [...TABS, 'session']) {
      const seed = DEMO + SET(v) + (tab === 'session' ? START : '');
      const o = { browser, seed, tab: tab === 'session' ? 'today' : tab, spaces: true, prep: "document.querySelectorAll('#view details').forEach(d=>{d.open=true;});" };
      const b = await screenOf(SOURCE, o);
      const leaks = screenLeaks(b);
      ok(!b.errors.length && b.tree.length > 0 && !leaks.length, `1. ${tab}, ${vn}: drawn, with no page error and no undefined, NaN or [object Object] on screen`, { errors: b.errors, leaks });
    }
    // The Guide, every topic open, in each unit with RIR on and off.
    for (const unit of ['lb', 'kg']) for (const rir of ['on', 'off']) {
      const P = await open(SOURCE, { browser, setup });
      const g = await P.page.evaluate(([unit, rir]) => {
        const L = window.__ironlog, S = L.state.settings;
        S.onboarded = true; S.unit = unit;
        if (rir === 'off') S.rirMode = 'off'; else delete S.rirMode;
        L.state = L.normalize(L.state); L.invalidate(); L.render();
        L.openModal({ kind: 'guide', open: '' });
        const m = document.getElementById('modal');
        m.querySelectorAll('details').forEach(d => { d.open = true; });
        const out = { html: m.innerHTML.replace(/<!--[^]*?-->/g, ''), text: m.innerText };
        L.ACT.mClose();
        return out;
      }, [unit, rir]);
      const errors = P.errors.slice();
      await P.ctx.close();
      const leaks = screenLeaks({ tree: [g.html], text: g.text });
      ok(g.text.length > 5000 && !errors.length && !leaks.length, `1. the Guide in ${unit} with RIR ${rir}: drawn whole (${g.text.length} characters), with no page error and no undefined, NaN or [object Object]`, { errors, leaks });
    }
  } else if (run(1)) console.log('note r61 section 1 reads the source build');

  // ---- 2. The Guide says what the code does (found by the numbers pass: three sentences r56.2 and r32 wrote did not).
  if (run(2)) {
    const P = await open(FILE, { browser });
    const text = await P.page.evaluate(() => {
      const L = window.__ironlog;
      L.state.settings.onboarded = true; L.render();
      L.openModal({ kind: 'guide', open: '' });
      const m = document.getElementById('modal');
      m.querySelectorAll('details').forEach(d => { d.open = true; });
      const t = m.innerText; L.ACT.mClose(); return t.replace(/\s+/g, ' ');
    });
    // A rating moves a load only when it is clearly easy: 3 or more over the target, or 5 (CLEARLY_EASY, 2.97).
    ok(text.includes('Clearly Easy is 3 or more in reserve over your target, or 5; less is within the error of a rating.') && text.includes('you never have to rate one'), '2. the Guide: how far a rating has to be from the plan before it counts, and that none is needed', text.match(/Clearly Easy is[^.]*\./));
    // A step too big for the range: the reps that bring it, never more than 5 past the top (PAST, 2.97).
    ok(text.includes('the target says how many reps in every set bring the next one, never more than 5 past the top'), '2. the Guide: the reps that bring a big step are never more than 5 past the top', text.match(/When the Next Weight Is a Big Jump[^.]*\.[^.]*\./));
    // A new level needs three lighter sessions in a row as well as two weeks (NEW_LEVEL, r31).
    ok(text.includes('Lighter workouts in a row against the same earlier workouts, three or more over 2 weeks or more, are a new level, not a deload'), '2. the Guide: a new level is three or more lighter sessions in a row against the same earlier sessions over 2 weeks or more (since r72, 387-C1 and R72-1)', text.match(/Lighter workouts in a row[^.]*\./));
    ok(!P.errors.length, '2. no page errors', P.errors);
    await P.ctx.close();
  }

  // ---- 3. A number typed past its bound shows the bound a save keeps (r61: one bound, in kilograms).
  if (run(3)) {
    const LB = 0.45359237;
    for (const unit of ['lb', 'kg']) {
      const P = await open(FILE, { browser, clock: '2026-10-24T10:00:00' });
      const ev = (f, a) => P.page.evaluate(f, a);
      const wait = ms => new Promise(r => setTimeout(r, ms));
      await ev(u => { const L = window.__ironlog; const S = L.state; S.settings.onboarded = true; S.settings.unit = u; S.settings.autoDone = false; L.state = L.normalize(S); L.saveNow(); L.ui.tab = 'settings'; L.render(); L.ACT.setOpen({ dataset: { g: 'gym' } }); }, unit);
      await wait(100);
      // A field typed into and left, in a folded section or not: its text, then its input and change events, as the keyboard sends them.
      const typeIn = async (q, v) => { await ev(([q, v]) => { const e = document.querySelector(q); e.value = v; e.dispatchEvent(new Event('input', { bubbles: true })); e.dispatchEvent(new Event('change', { bubbles: true })); }, [q, String(v)]); await wait(100); };
      const fieldOf = q => ev(q => (document.querySelector(q) || {}).value, q);
      const R = await ev(() => { const L = window.__ironlog; const R = L.state.routines.find(r => r.id === L.state.activeRoutineId); const di = R.days.findIndex(x => !x.rest && x.items.length); return { di, did: R.days[di].id, uid: R.days[di].items[0].uid, ex: R.days[di].items[0].exId }; });
      // The step Plan's field sets: the lift's own, on every day and routine (since 2.75).
      const itemOf = uid => ev(uid => { const L = window.__ironlog; const it = L.state.routines.flatMap(r => r.days).flatMap(d => d.items).find(i => i.uid === uid); return L.state.exercises.find(e => e.id === it.exId).inc; }, uid);
      // The bar in Settings, on "Your Gym": 120 lb or 60 kg typed; a bar is kept up to 50 kg.
      const barQ = '#view input[data-set="barKg"]';
      await typeIn(barQ, unit === 'lb' ? 120 : 60);
      const bar = { field: await fieldOf(barQ), kg: await ev(() => window.__ironlog.state.settings.barKg) };
      // The first lift's load step on Plan, under its day, its line and "More": 1200 lb or 600 kg typed; a step is kept up to 500 kg.
      await ev(R => { const L = window.__ironlog; L.ui.tab = 'program'; L.ui.pages = []; L.ui.dayFocus = R.did; L.ui.openItem = R.uid; L.ui.setsOpen = { uid: R.uid, more: true }; L.render(); }, R);
      await wait(150);
      const stepQ = `#view input[data-lf="inc"][data-ex="${R.ex}"]`;
      await typeIn(stepQ, unit === 'lb' ? 1200 : 600);
      const step = { field: await fieldOf(stepQ), kg: await itemOf(R.uid) };
      // A set's load in a session: 30000 lb or 20000 kg typed; a load is kept up to 20,000 lb (9,071.8 kg).
      await ev(di => { const L = window.__ironlog; L.ui.tab = 'today'; L.render(); L.ACT.startSession({ dataset: { day: String(di) } }); }, R.di);
      await wait(200);
      const wQ = '#view .sg input[data-f="w"][data-b="0"][data-s="0"]';
      await typeIn(wQ, unit === 'lb' ? 30000 : 20000);
      const load = { field: await fieldOf(wQ), kg: await ev(() => window.__ironlog.state.draft.ex[0].sets[0].w) };
      const want = unit === 'lb' ? { bar: '110.2', step: '1102.3', load: '20000' } : { bar: '50', step: '500', load: '9071.8' };
      // Kept as the largest number typed in the unit within the bound (since 2.65), so it reads back as typed in it.
      const inKg = v => (unit === 'lb' ? Number(v) * LB : Number(v));
      ok(bar.field === want.bar && Math.abs(bar.kg - inKg(want.bar)) < 1e-9, `3. ${unit}: a bar typed past 50 kg shows ${want.bar}, the bound a save keeps`, bar);
      ok(step.field === want.step && Math.abs(step.kg - inKg(want.step)) < 1e-9, `3. ${unit}: a load step typed past 500 kg shows ${want.step}`, step);
      ok(load.field === want.load && Math.abs(load.kg - 20000 * LB) < 1e-6, `3. ${unit}: a load typed past 20,000 lb shows ${want.load}`, load);
      // Opened again, the log holds what the fields showed.
      await P.page.reload(); await wait(400);
      const after = await ev(([q, uid]) => { const L = window.__ironlog; const it = L.state.routines.flatMap(r => r.days).flatMap(d => d.items).find(i => i.uid === uid); return { bar: L.state.settings.barKg, step: L.state.exercises.find(e => e.id === it.exId).inc, load: L.state.draft.ex[0].sets[0].w, field: (document.querySelector(q) || {}).value }; }, [wQ, R.uid]);
      ok(Math.abs(after.bar - bar.kg) < 1e-9 && Math.abs(after.step - step.kg) < 1e-9 && Math.abs(after.load - load.kg) < 1e-9 && after.field === load.field, `3. ${unit}: opened again, the bar, the step and the load are what the fields showed`, after);
      ok(!P.errors.length, `3. ${unit}: no page errors`, P.errors);
      await P.ctx.close();
    }
  }

  // ---- 4. The log read through its types (351), held to normalize's own rules on every raw log (CL-3, 2.40; until 2.40
  // held to r60's answer with every change made since taken out by hand, six of them, docs/ARCHIVE.md): it never throws;
  // read again, its answer is the same, key order included, and drops nothing more; a log a build saved keeps every
  // record and every set's load and reps as they were; a field it does not know is kept, in its place.
  if (run(4)) {
    const B = await open(FILE, { browser, clock: '2026-10-20T10:00:00', realStarter: true });
    const LIB = await B.page.evaluate(() => window.__ironlog.libExercises());
    // Each raw log normalized with the same ids for a new routine in both pages (the clock and Math.random held), and,
    // where asked, the answer read once more; with the damaged records dropped and the unknown fields kept.
    const norm = (P, list) => P.page.evaluate(list => {
      const L = window.__ironlog, R = Math.random, N = Date.now;
      const one = (raw, again) => {
        let s = 1;
        Math.random = () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };
        Date.now = () => 1792000000000;
        try {
          L.keepExtra.n = 0;
          const out = L.normalize(raw === undefined ? undefined : JSON.parse(raw));
          const res = { j: JSON.stringify(out), d: L.normalize.dropped, k: L.keepExtra.n };
          if (again && res.j[0] === '{') { s = 1; res.j2 = JSON.stringify(L.normalize(JSON.parse(res.j))); res.d2 = L.normalize.dropped; }
          return res;
        } catch (e) { return { j: 'throws ' + e.message }; } finally { Math.random = R; Date.now = N; }
      };
      return list.map(([raw, again]) => one(raw, again));
    }, list);
    const damage = (raw, seed) => {
      let a = seed >>> 0; const r = () => { a = (a * 1664525 + 1013904223) >>> 0; return a / 4294967296; };
      const pick = xs => xs[Math.floor(r() * xs.length)];
      const odd = () => pick([null, '', 'x', -1, 0, 3.7, '8', 1e20, -1e20, true, false, [], {}, [1, 2], { a: 1 }, 'NaN', '2026-13-40', 'constructor', 'chest', 'j_knee', '2026-10-01']);
      const s = JSON.parse(JSON.stringify(raw));
      const poke = (o, depth) => {
        if (!o || typeof o !== 'object' || depth > 6) return;
        for (const k of Object.keys(o)) { if (r() < 0.05) o[k] = odd(); else if (o[k] && typeof o[k] === 'object') poke(o[k], depth + 1); }
        if (!Array.isArray(o) && r() < 0.06) o['zz' + Math.floor(r() * 9)] = pick([1, 'two', { three: 3 }, [4], null]);
      };
      poke(s, 0);
      if (r() < 0.3 && Array.isArray(s.sessions) && s.sessions.length) s.sessions.push(JSON.parse(JSON.stringify(s.sessions[0])));
      if (r() < 0.2 && Array.isArray(s.sessions) && s.sessions.length && s.sessions[0] && typeof s.sessions[0] === 'object') s.sessions.push({ ...JSON.parse(JSON.stringify(s.sessions[0])), date: '2025-01-02' });
      if (r() < 0.25) s.draft = pick([{}, null, { ex: 'x', date: '2026-10-01' }, { ex: [{ exId: 'bench', sets: [null, {}, { w: 'x', r: '' }, []] }, { exId: 'squat', sets: [], plan: { sets: 'x', repMin: 12, repMax: 5, ss: 'A', jump: '7' }, adj: { at: 0, w: 100, from: 90, r: 5, rid: 'q' }, keepRR: [5], prev: ['a', 1], lastR: [1, 'x', -1, 99999] }], date: '2026-10-01', zz: 1, cardio: [{ min: 'x' }, null, { id: 'c', kind: 'run', min: 0 }] }, { date: '2026-10-01', ex: [], startedAt: 1e20, durMin: '30', past: true, extra: { a: 1 } }]);
      if (r() < 0.2) s.trash = [{ id: 't1', kind: 'session', date: '2026-10-10', data: { id: 't1', date: '2026-10-01', ex: [] } }, { id: 't2', kind: 'zz', date: 'x', data: null }, null, { id: 't3', kind: 'cardio', date: '2026-10-11', data: { id: 't3', date: '2026-10-01', min: 20 } }];
      if (r() < 0.15) s.version = pick([1, 2, 3, 4, 'x', null]);
      // The accent is one no build knows, dropped by every build: it was 'red' until r65.2 made Red an accent (370).
      if (r() < 0.1) s.settings = pick([null, 'x', [], {}, { unit: 'kg', zz: 1, bwEvery: 14, bands: { chest: [30, 2], lats: 'x' }, secOrder: { today: ['a', 1] }, ownTargets: ['traps', 'chest'], bandsFit: { chest: 5, neck: 3 }, restWeeks: ['2026-10-05', 'x', '2026-10-05'], userName: '  a   b  ', accent: 'gold' }]);
      if (r() < 0.1) s.routines = pick([[], null, [{ days: 'x' }], [{ id: 'q', days: [null, { items: 'x' }, { items: [null, { exId: 'bench', sets: 'x' }] }] }]]);
      return s;
    };
    const N4 = +process.env.R61_N4 || 240;
    let n = 0; const threw = [], unstable = [], lost = [];
    for (let seed = 1; seed <= N4; seed++) {
      const h = wide(seed, LIB);
      const raws = [h.raw, damage(h.raw, seed * 31 + 1), damage(h.raw, seed * 31 + 2), damage(h.raw, seed * 31 + 3)];
      const docs = [{ draft: h.raw.draft || null }, { sessions: h.raw.sessions, cardio: h.raw.cardio }, { bodyweights: h.raw.bodyweights || [], measurements: h.raw.measurements || [] }];
      const list = [...raws, ...docs].map(s => [JSON.stringify(s), true]);
      const rb = await norm(B, list);
      list.forEach(([raw], i) => {
        n++;
        const b = rb[i];
        if (/^throws /.test(b.j)) { if (threw.length < 5) threw.push({ seed, i, err: b.j.slice(0, 200) }); return; }
        if (b.j2 !== undefined && (b.j2 !== b.j || b.d2)) { if (unstable.length < 5) { let at = 0; while (at < b.j.length && b.j[at] === b.j2[at]) at++; unstable.push({ seed, i, dropped: b.d2, once: b.j.slice(Math.max(0, at - 120), at + 120), twice: b.j2.slice(Math.max(0, at - 120), at + 120) }); } }
        // The log as a build saved it (the history itself, undamaged): every record, and every set's load and reps.
        if (i === 0) {
          const o = JSON.parse(b.j), r0 = JSON.parse(raw);
          for (const k of ['sessions', 'bodyweights', 'cardio', 'measurements']) {
            const ids = new Set((o[k] || []).map(x => x.id));
            for (const x of r0[k] || []) if (!ids.has(x.id) && lost.length < 5) lost.push({ seed, k, id: x.id });
          }
          const byId = Object.fromEntries((o.sessions || []).map(x => [x.id, x]));
          for (const x of r0.sessions || []) {
            const y = byId[x.id]; if (!y) continue;
            // Each set a build could have saved (a load, and reps of 0 or more) is the set in its place, as it was; the
            // histories hold impossible ones too (-1 reps), which normalize mends in place.
            x.ex.forEach((e, k) => e.sets.forEach((t, m) => {
              const u = y.ex[k] && y.ex[k].sets[m];
              if (+t.r >= 0 && isFinite(+t.w) && !(u && +u.w === +t.w && +u.r === +t.r) && lost.length < 5) lost.push({ seed, id: x.id, ex: e.exId, set: m, was: [t.w, t.r], now: u && [u.w, u.r] });
            }));
          }
        }
      });
    }
    ok(n > N4 * 6 && !threw.length, `4. normalize never throws, on ${n} raw logs (${N4} wide histories, each damaged three ways, and the sync's documents)`, threw);
    ok(!unstable.length, '4. read again, its answer is the same, key order included, and it drops nothing more', unstable);
    ok(!lost.length, `4. a log keeps every session, weigh-in, cardio entry and measurement, and every set's load and reps a build could have saved (${N4} histories)`, lost);
    /* A migration only adds (CLAUDE.md, Data): a log the build before this one saved, read by this build, keeps every
       value it wrote, at the same place, whatever the field (the review of 2.36 to 2.41, REV8-O5: the checks above hold
       records, loads and reps, and a field read differently elsewhere was caught only where a feature suite read it).
       The build before is the newest page in baselines/ (tests/migration.js loads every one). A release that changes
       how a stored value is read on purpose says so here, for that one build. */
    {
      const fs = require('fs');
      const before = fs.readdirSync('baselines').filter(f => /^r\d+(-\d+)?\.html$/.test(f)).sort((a, b) => { const n = f => f.slice(1, -5).split('-').map(Number); const [x, y] = [n(a), n(b)]; return x[0] - y[0] || (x[1] || 0) - (y[1] || 0); }).pop();
      const P = await open('baselines/' + before, { browser, clock: '2026-10-20T10:00:00', realStarter: true });
      const libNames = page => page.evaluate(() => Object.fromEntries(window.__ironlog.libExercises().map(e => [e.id, e.name])));
      const libWas = await libNames(P.page), libNow = await libNames(B.page);
      const N5 = +process.env.R61_N5 || 120;
      const changed = [];
      let leaves = 0;
      const walk = (a, b, p) => {
        if (a !== null && typeof a === 'object') {
          if (b === null || typeof b !== 'object' || Array.isArray(a) !== Array.isArray(b)) { if (changed.length < 6) changed.push({ p, was: JSON.stringify(a).slice(0, 120), now: JSON.stringify(b).slice(0, 120) }); return; }
          for (const k of Object.keys(a)) walk(a[k], b[k], p + '.' + k);
          return;
        }
        leaves++;
        if (a !== b && changed.length < 6) changed.push({ p, was: a, now: b });
      };
      for (let seed = 1; seed <= N5; seed++) {
        const raw = JSON.stringify(wide(seed, LIB).raw);
        // The build before's save, as it would sit on the phone; then this build's reading of it.
        const saved = await P.page.evaluate(r => JSON.stringify(window.__ironlog.normalize(JSON.parse(r))), raw);
        const read = await B.page.evaluate(r => JSON.stringify(window.__ironlog.normalize(JSON.parse(r))), saved);
        const was = JSON.parse(saved);
        // 2.75 reads the library's old equipment on the Preacher Curl (a machine) as the barbell it is filed with now (V's decision 4).
        if (before === 'r120.html') for (const e of was.exercises || []) if (e && e.id === 'preacher' && e.equip === 'machine') e.equip = 'barbell';
        // 2.82 reads each library lift whose name took the title style by that name (Pull-up as Pull-Up), saved as before (NEW-279).
        if (before === 'r130.html') for (const e of was.exercises || []) if (e && !e.custom && libWas[e.id] === e.name && libNow[e.id] !== e.name) e.name = libNow[e.id];
        /* 2.83 reads the rest weeks and the deload week 2.82 kept into the log's own breaks, and keeps them nowhere else
           (NEW-290): they sort among the breaks 2.82 kept beside them, each of which is then one of this build's, field
           for field, its id added. */
        if (before === 'r131.html') {
          if (was.settings) delete was.settings.restWeeks;
          was.deloadWeek = null;
          const fields = b => JSON.stringify(Object.keys(b).filter(k => k !== 'id').sort().map(k => [k, b[k]]));
          const kept = new Set((JSON.parse(read).breaks || []).map(fields));
          for (const b of was.breaks || []) if (!kept.has(fields(b)) && changed.length < 6) changed.push({ p: 'log.breaks', was: JSON.stringify(b), now: 'none with its fields' });
          delete was.breaks;
        }
        walk(was, JSON.parse(read), 'log');
      }
      ok(leaves > N5 * 1000 && !changed.length, `4. a log the build before (${before}) saved keeps every value it wrote, read by this build (${N5} wide histories, ${leaves} values): a migration only adds`, changed);
      await P.ctx.close();
    }
    // A field normalize does not know is kept where it was (keepExtra): after the record's own fields, in the order it came, its value as it was.
    const extra = await B.page.evaluate(() => {
      const L = window.__ironlog;
      const base = L.normalize(null); base.settings.onboarded = true; L.state = base; L.makeDemo();
      const raw = JSON.parse(JSON.stringify(L.state));
      raw.sessions[0].zz1 = { a: 1 }; raw.sessions[0].zz2 = 'two';
      raw.sessions[0].ex[0].sets[0].zz3 = [3];
      raw.settings.zz4 = 4;
      const out = L.normalize(JSON.parse(JSON.stringify(raw)));
      const s0 = out.sessions.find(x => x.id === raw.sessions[0].id), had = Object.keys(raw.sessions[0]);
      return { order: Object.keys(s0).filter(k => had.includes(k)).join() === had.join(), v: [s0.zz1, s0.zz2, s0.ex[0].sets[0].zz3, out.settings.zz4] };
    });
    ok(extra.order && JSON.stringify(extra.v) === JSON.stringify([{ a: 1 }, 'two', [3], 4]), '4. a field it does not know is kept with its value, and the record keeps the key order it came in (keepExtra)', extra);
    // The two inputs no build writes, read as any other (each fails on r60).
    const named = await B.page.evaluate(() => {
      const L = window.__ironlog;
      const drafts = [false, 0, ''].map(v => L.normalize({ ...L.normalize(null), draft: v }).draft);
      const none = L.normalize({ ...L.normalize(null), routines: [] });
      const r = none.routines[0];
      const again = L.normalize(JSON.parse(JSON.stringify(none)));
      return { drafts, items: r.days.flatMap(d => d.items).length, ss: r.days.flatMap(d => d.items).every(it => 'ss' in it && it.ss === null), active: none.activeRoutineId === r.id, stable: JSON.stringify(again.routines) === JSON.stringify(none.routines) };
    });
    ok(named.drafts.every(d => d === null), '4. a workout in progress saved as false, 0 or an empty string reads as none (r60 kept it as it came)', named.drafts);
    ok(named.items > 0 && named.ss && named.active && named.stable, '4. a log with no routine gets the starter read as any routine is: every item with its superset field, the routine in use, the same when read again (r60 gave it unread, its items without the field)', named);
    // The workout in progress is read, never written (2.97, NEW-467): cleaned in place, as r56 to 2.96 did, every save gave the workout on screen other exercises and sets, so an open question answered to the old ones.
    const kept = await B.page.evaluate(() => {
      const L = window.__ironlog;
      const d = { zz: 1, date: '2026-10-20', ex: [{ exId: 'bench', sets: [{ w: 60, r: 8 }] }], dayName: 'Upper A' }, was = JSON.stringify(d), ex = d.ex, set = d.ex[0].sets[0];
      const out = L.normalize({ ...L.normalize(null), draft: d });
      return { untouched: JSON.stringify(d) === was && d.ex === ex && d.ex[0].sets[0] === set, keys: Object.keys(out.draft).slice(0, 4), set: [out.draft.ex[0].sets[0].w, out.draft.ex[0].sets[0].r] };
    });
    ok(kept.untouched && kept.keys.join() === 'zz,date,ex,dayName' && kept.set.join() === '60,8', '4. the workout in progress given is read and never written, and comes back with its own fields first in their order', kept);
    ok(!B.errors.length, '4. no page errors', B.errors);
    await B.ctx.close();
  }

  // ---- 5. New machine or gym (343 7, 339 g, 338 B): a lift starts over from a session the menu marks, its history kept.
  if (run(5)) {
    const P = await open(FILE, { browser, clock: '2026-10-15T10:00:00' });
    const ev = (f, a) => P.page.evaluate(f, a);
    const wait = ms => new Promise(r => setTimeout(r, ms));
    // Leg press at the old gym: six weekly sessions of 3 x 10, 200 to 225 kg, on a routine's one day, saved as Finish saves
    // them, each naming its machine.
    await ev(() => {
      const L = window.__ironlog; const s = L.state; s.settings.onboarded = true; s.settings.unit = 'kg'; s.settings.autoDone = false;
      const R = { id: 'R61', name: 'R61', schedule: 'cycle', days: [{ id: 'D61', name: 'Legs', rest: false, items: [{ uid: 'i61', exId: 'legPress', sets: 3, repMin: 8, repMax: 12, rir: 2, rest: 120, inc: 5, ss: null }] }] };
      s.routines = [R]; s.activeRoutineId = 'R61'; s.draft = null; s.injuries = [];
      const days = ['2026-09-01', '2026-09-08', '2026-09-15', '2026-09-22', '2026-09-29', '2026-10-06'];
      s.sessions = days.map((date, i) => ({ id: 'g' + i, date, dayIdx: 0, dayId: 'D61', dayName: 'Legs', routineId: 'R61', notes: '', ex: [{ exId: 'legPress', note: '', rr: [8, 12], sets: [0, 1, 2].map(() => ({ w: 200 + 5 * i, r: 10, rir: 2, warm: false, drop: false })), ps: 3 }] }));
      L.state = L.normalize(s); L.invalidate(); L.saveNow(); L.ui.tab = 'today'; L.render();
      L.ACT.startSession({ dataset: { day: '0' } });
    });
    await wait(200);
    // The New machine tag: on the machine line under the head since 2.78.2, in the head before.
    const block = () => ev(() => {
      const L = window.__ironlog; const b = L.state.draft.ex[0]; const el = document.getElementById('blk-0');
      return { target: b.target, hint: b.hint, sw: b.sw, w: b.sets.map(x => x.w), nw: b.nw === true, tag: !!el && /New Machine/.test(((el.querySelector('.mcline') || el.querySelector('.bh') || {}).innerText) || ''), prs: el ? el.querySelectorAll('[data-pr], .bf-pr').length : -1 };
    });
    /* The menu as a lifter opens it: the ⋯ on the exercise, then the option by its words. The leg press is a machine, so
       since 2.67 (390 C) its menu has Machine, whose sheet has the machines it was done on (the first, "0") and Add a
       machine: tapped, it puts the lift on the other one, as New Machine or Gym marked and took off the mark before. It
       answers the option's words and the machine the sheet marked. */
    const menu = async (words, to) => {
      await P.page.click('#blk-0 [data-act="bMenu"]'); await wait(100);
      // 3.0: the menu's "Weight and Equipment" holds the row, named Machine, that opens the machines' sheet.
      await P.page.click('#modal [data-op="equipOpen"]'); await wait(120);
      const label = await ev(() => [...document.querySelectorAll('#modal [data-act="machineOpen"] .a b')].map(x => x.textContent.trim()).join('|'));
      if (!label) { await ev(() => window.__ironlog.ACT.mClose()); return { label, on: null }; }
      await P.page.click('#modal [data-act="machineOpen"]'); await wait(150);
      const on = await ev(() => { const b = document.querySelector('#modal [data-act="machinePick"][aria-pressed="true"]'); return b ? b.dataset.k : null; });
      const k = to || (on === 'new' ? '0' : 'new');
      // A new machine is added from Add a machine, here with no name (2.70); one listed is tapped.
      if (words && k === 'new') { await P.page.click('#modal [data-act="machineNaming"][data-k="new"]'); await wait(120); await P.page.click('#modal [data-act="machineNameSave"]'); await wait(150); }
      else if (words) { await P.page.click(`#modal [data-act="machinePick"][data-k="${k}"]`); await wait(150); }
      // 3.0: the machines' sheet closes back to "Weight and Equipment": each sheet still open is closed.
      await ev(() => { const L = window.__ironlog; for (let i = 0; i < 3 && L.ui.modal; i++) L.ACT.mClose(); });
      return { label, on };
    };
    const before = await block();
    const label0 = await menu(true);
    const marked = await block();
    const label1 = await menu(false);
    ok(label0.label === 'Machine' && label0.on === '0' && label1.label === 'Machine' && label1.on === 'new', '5. the leg press\'s menu offers Machine, its sheet on the first machine, and once New machine is picked, on the new one', [label0, label1]);
    ok(before.target && /225/.test(before.target) && marked.nw && marked.target === '' && /^First time on a new machine/.test(marked.hint) && marked.sw == null && marked.w.every(w => w == null) && marked.tag,
      '5. on a new machine, leg press reads as a first session there: no target from 225 kg, no grey load, the new machine\'s first-session hint, and a New machine tag on the exercise', { before, marked });
    await menu(true);
    const unmarked = await block();
    ok(!unmarked.nw && unmarked.target === before.target && unmarked.sw === before.sw && !unmarked.tag, '5. the first machine picked again, it reads its history again: the target and load it had before', { before, unmarked });
    // The new gym's leg press reads heavier (338 B: 280 x 11 read as a weight PR, best estimate 392): marked, it sets no PR.
    await menu(true);
    await ev(() => { const L = window.__ironlog; const d = L.state.draft; for (const x of d.ex[0].sets) Object.assign(x, { w: 280, r: 11, rir: 1, done: true }); L.render(); });
    await wait(100);
    const live = await block();
    ok(live.prs === 0, '5. sets of 280 x 11 at the new machine show no PR while logged', live);
    const fin = await ev(async () => {
      const L = window.__ironlog; const d = L.state.draft; d._rampAsked = true; d._leftAsked = true; L.ACT.finishNow(); await new Promise(r => setTimeout(r, 300)); if (L.ui.modal) L.ACT.mClose();
      const sv = L.state.sessions.find(x => x.date === '2026-10-15'); const I = L.IDX(); const st = I.exStats.legPress;
      const sg = L.suggest('legPress', { sets: 3, repMin: 8, repMax: 12, rir: 2, rest: 120, inc: 5 }, {});
      const bests = L.allTimeBests('legPress');
      // 3.0: the lift's own page says its trend (how far it has come) and its heaviest set, where the exercise sheet did.
      const pg = window.__t.lift('legPress');
      return { keys: sv ? Object.keys(sv.ex[0]) : null, nw: sv && sv.ex[0].nw, mc: sv && sv.ex[0].mc, sid: sv && sv.id, prs: I.prs.filter(p => p.exId === 'legPress' && p.sid === (sv && sv.id)).length, oldPrs: I.prs.filter(p => p.exId === 'legPress').length,
        n: st.n, best: st.bestAll, trend: st.trend, line: pg.came, bestDate: bests && bests.est && bests.est.date, heavy: (/Heaviest \d\S*/.exec(pg.records) || [''])[0], target: sg.target, w: sg.w, exps: I.byEx.legPress.length, hist: L.state.sessions.length };
    });
    ok(fin.nw === true && fin.mc === fin.sid && fin.keys && fin.keys.slice(-3).join() === 'ps,nw,mc', '5. Finish saves the mark on the exercise, after the sets its plan gave it, and last the machine it began, named by the session (2.70: every machine lift\'s session names its machine)', fin);
    ok(fin.prs === 0 && fin.bestDate === '2026-10-15' && /280/.test(fin.heavy) && fin.n === 7 && fin.exps === 7 && fin.hist === 7,
      '5. saved: no PR, its bests are the new machine\'s (the best estimate and heaviest set from today), and its seven sessions are all kept and counted', fin);
    // The six workouts at the old gym rose 5 kg each, and the new machine's one workout is never read against them (2.97; before,
    // the trend started over with every machine).
    ok(fin.trend && fin.trend.word === 'up' && fin.trend.n === 7 && /Up over 6 weeks/.test(fin.line) && !fin.trend.n0, '5. its trend keeps what the first machine showed: the new machine\'s first workout neither makes a rise nor ends one', fin.trend);
    ok(fin.w != null && fin.w >= 280 && !/225/.test(fin.target), '5. the next target comes from the new machine\'s 280 x 11, not the old gym\'s loads', fin);
    // Opened again, the log reads the same (each session's fingerprint, as the sync compares it), and the exercise's fields in Finish's order.
    // (A session just saved is read with demo false from the next load on, as since r55; so both are read through normalize.)
    const read = () => ev(() => { const L = window.__ironlog; const S = L.normalize(JSON.parse(JSON.stringify(L.state))); const sv = S.sessions.find(x => x.date === '2026-10-15'); return { h: S.sessions.map(x => L.Hx(x)).join(), keys: Object.keys(JSON.parse(JSON.stringify(sv.ex[0]))).join() }; });
    const j0 = await read();
    await P.page.reload(); await wait(400);
    const j1 = await read();
    ok(j0.h === j1.h && j0.keys === j1.keys, '5. opened again, every session reads the same, the mark where Finish put it', [j0, j1]);
    const jNew = await ev(() => JSON.stringify(window.__ironlog.state.sessions));
    // The way back: r60 (what a revert of r61 republishes) keeps the mark it does not know, in place, and r61 reads it again.
    const raw = await ev(() => __stored());
    const O = await open(OLD, { browser, clock: '2026-10-15T10:00:00', state: JSON.parse(raw) });
    const jOld = await O.page.evaluate(() => JSON.stringify(window.__ironlog.state.sessions));
    /* Since 2.73 a set with no unit stored is given the unit its number lies on when the log is opened (the one change
       this build makes to a save without units; it is saved with the next change), so the sessions are compared with
       each set's unit taken out. The sets of this session were put in their rows directly, with no unit. */
    const noU = j => JSON.stringify(JSON.parse(j).map(x => ({ ...x, ex: x.ex.map(b => ({ ...b, sets: b.sets.map(q => { const { u, ...rest } = q; return rest; }) })) })));
    ok(noU(jOld) === noU(jNew), '5. r60 opens the log with the mark kept as it came, every session the same bytes but the units this build gives a set when the log is opened', [jOld.length, jNew.length]);
    await O.ctx.close();
    // An edit from History keeps the mark, and can take it off: then 280 x 11 reads against the old gym, a PR.
    const ed = await ev(async () => {
      const L = window.__ironlog; const sv = L.state.sessions.find(x => x.date === '2026-10-15');
      L.ui.tab = 'history'; L.render(); L.ACT.histEdit({ dataset: { id: sv.id } }); await new Promise(r => setTimeout(r, 150));
      return { nw: L.state.draft.ex[0].nw === true, id: sv.id };
    });
    const label2 = await menu(true, '0');
    const ed2 = await ev(async id => {
      const L = window.__ironlog; const d = L.state.draft; d._rampAsked = true; d._leftAsked = true; L.ACT.finishNow(); await new Promise(r => setTimeout(r, 300)); if (L.ui.modal) L.ACT.mClose();
      const sv = L.state.sessions.find(x => x.id === id);
      return { draft: !!L.state.draft, nw: 'nw' in sv.ex[0], mc: sv.ex[0].mc || null, prs: L.IDX().prs.filter(p => p.exId === 'legPress' && p.sid === id).length };
    }, ed.id);
    /* The edit opens on the machine the session began (its own key), and the first machine picked there names it on
       that session alone (its mark kept, which sessions after it would follow): read against the old gym, a PR. */
    ok(ed.nw && label2.on === ed.id && !ed2.draft && ed2.mc === '0' && ed2.prs > 0, '5. an edit from History opens on the new machine, and saved with the first machine picked, the session reads against the old gym again (a PR)', { ed, label2, ed2 });
    // A mark only as true: anything else a damaged save carries is dropped, on a saved exercise and in a workout.
    const clean = await ev(() => {
      const L = window.__ironlog; const f = L.normalize(null);
      const one = nw => L.normalize({ ...f, sessions: [{ id: 's', date: '2026-10-01', dayIdx: 0, dayId: null, dayName: 'S', routineId: '', ex: [{ exId: 'bench', rr: null, sets: [{ w: 60, r: 8 }], nw }] }], draft: { date: '2026-10-15', ex: [{ exId: 'bench', sets: [], nw }] } });
      return [true, 1, 'yes', false].map(v => { const o = one(v); const a = o.sessions[0].ex[0], b = o.draft.ex[0]; return [a.nw === true, 'nw' in a, b.nw === true, 'nw' in b]; });
    });
    ok(JSON.stringify(clean) === JSON.stringify([[true, true, true, true], [false, false, false, false], [false, false, false, false], [false, false, false, false]]),
      '5. normalize keeps a mark only as true, and drops 1, "yes" or false, on a saved exercise and in a workout', clean);
    ok(!P.errors.length, '5. no page errors', P.errors);
    await P.ctx.close();
    // The new gym's dumbbells: in 5 lb steps where the old gym's went in 2.5, read alone once marked (the old ones would make it 2.5).
    const Q = await open(FILE, { browser, clock: '2026-10-15T10:00:00' });
    const rk = await Q.page.evaluate(() => {
      const L = window.__ironlog; const s = L.state; s.settings.onboarded = true; s.settings.unit = 'lb';
      const LB = 0.45359237; const S = (id, date, ws, nw) => ({ id, date, dayIdx: 0, dayId: null, dayName: 'S', routineId: '', free: true, notes: '', ex: [{ exId: 'dbBench', note: '', rr: [8, 12], sets: ws.map(w => ({ w: w * LB, r: 10, rir: 2, warm: false, drop: false })), ...(nw ? { nw: true } : {}) }] });
      const old = [S('a', '2026-09-20', [42.5, 47.5]), S('b', '2026-09-27', [42.5, 47.5])];
      s.sessions = [...old, S('c', '2026-10-04', [45, 50], false), S('d', '2026-10-11', [45, 50], false)];
      L.state = L.normalize(s); L.invalidate(); const unmarked = L.rackStep(L.EX('dbBench')) / LB;
      s.sessions = [...old, S('c', '2026-10-04', [45, 50], true), S('d', '2026-10-11', [45, 50], false)];
      L.state = L.normalize(s); L.invalidate(); const marked = L.rackStep(L.EX('dbBench')) / LB;
      return { unmarked: Math.round(unmarked * 100) / 100, marked: Math.round(marked * 100) / 100 };
    });
    ok(rk.unmarked === 2.5 && rk.marked === 5, '5. dumbbells read from the new gym alone once marked: 5 lb steps, where reading the old gym too gave 2.5', rk);
    ok(!Q.errors.length, '5. no page errors (the rack)', Q.errors);
    await Q.ctx.close();
  }

  await browser.close();
  console.log(fails.length ? `\n${fails.length} FAILED` : '\nALL PASS');
  process.exit(fails.length ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
