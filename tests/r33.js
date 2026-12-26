// r33 (V, 2026-10-09): Your gym (item 207), effort in half points or RPE
// (item 206), Most common from measured data with the library checked, and
// on the built app the first page's tour and the new sign-out.
// Part 1 runs on the source and again on dist/ (tests/run.js); Part 2 builds
// dist/ and runs once, against the stand-in Supabase.
const fs = require('fs'); const os = require('os'); const path = require('path');
const { open, cspFix, settle } = require('./h');
const fails = []; const ok = (c, m, x) => { if (!c) { fails.push(m); console.log('FAIL', m, x !== undefined ? JSON.stringify(x) : ''); } else console.log('ok  ', m); };
const wait = ms => new Promise(r => setTimeout(r, ms));
const FILE = 'index.html';
const LBK = 0.45359237;
// Sessions in lb, stored in kg as the app stores them.
const mk = (id, d, exId, sets, rr, extra) => ({ id, date: d, dayIdx: 0, dayId: null, dayName: 'T', routineId: '', notes: '', ...(extra || {}), ex: [{ exId, rr, sets: sets.map(([w, r, rir]) => ({ w: w * LBK, r, rir, done: true })) }] });

// The histories the no-gym check runs over: every branch of the engine on the lift kinds that Your gym touches.
const CASES = (() => {
  const out = []; const D = ['2026-09-18', '2026-09-25', '2026-10-02'];
  const lifts = [['dbLateral', 20, [12, 15]], ['incDb', 60, [8, 10]], ['goblet', 50, [8, 12]], ['bench', 185, [6, 10]], ['backSquat', 225, [5, 5]], ['cableRow', 120, [8, 12]], ['legPress', 300, [10, 15]], ['landmineRow', 70, [8, 12]], ['kbSwing', 35, [12, 15]], ['ohp', 95, [6, 10]], ['hammer', 32.5, [8, 12]]];
  const shapes = { top: (w, rr) => [[w, rr[1], 1], [w, rr[1], 1], [w, rr[1], 2]], mid: (w, rr) => [[w, rr[0] + 1, 1], [w, rr[0], 1], [w, rr[0], 1]], low: (w, rr) => [[w, rr[0] - 3, 0], [w, rr[0] - 3, 0]], easy: (w, rr) => [[w, rr[0] + 1, 4], [w, rr[0] + 1, 4]], past: (w, rr) => [[w, rr[1] + 4, 1], [w, rr[1] + 4, 1]] };
  for (const [ex, w, rr] of lifts) for (const k of Object.keys(shapes)) out.push({ ex, rr, hist: [mk('a', D[0], ex, shapes.mid(w, rr), rr), mk('b', D[1], ex, shapes[k](w, rr), rr)] });
  return out;
})();
async function engineRun(page, cases, gym) {
  return page.evaluate(([cases, gym]) => {
    const L = window.__ironlog; const res = [];
    for (const c of cases) {
      L.state.settings.onboarded = true; L.state.settings.unit = 'lb'; L.state.draft = null; L.state.sessions = c.hist;
      if (gym) L.state.settings.gym = gym; else delete L.state.settings.gym;
      // With no gym set, the 5 lb step these cases were written on, set on the bar, machine and cable lifts (the default
      // by equipment, 10 lb since r68, is tests/r68.js section 4; r32.1 reads the same step as its default). With a gym
      // set, its plates and stack decide, as before.
      if (!gym) for (const e of L.state.exercises) if (['barbell', 'smith', 'machine', 'cable'].includes(e.equip)) e.inc = 5 * 0.45359237;
      L.invalidate();
      const plan = { sets: 3, repMin: c.rr[0], repMax: c.rr[1], rir: 1, rest: 90, inc: 5 * 0.45359237 };
      for (const o of [{}, { light: true }, { deload: true }]) { const x = L.suggest(c.ex, plan, o); res.push([c.ex, JSON.stringify(o), x.w, x.text, x.target]); }
    }
    return res;
  }, [cases, gym || null]);
}

(async () => {
  const { engine } = require('./h');
  const browser = await engine.launch();

  // ---------- Part 1a: nothing set in Your gym changes nothing ----------
  {
    const A = await open(FILE, { browser, clock: '2026-10-09T12:00:00' });
    const B = await open('baselines/r32-1.html', { browser, clock: '2026-10-09T12:00:00' });
    /* Since r54 (V's one rule) a second session short of its usual, with fewer sets than it or a reading clearly under it
       (a bad day), sets no target: the target repeats from the first, and its Last line names it, "fewer sets" or "below
       usual". Such a case is held to r32.1 on the first session alone: the load, the target, and the numbers after the Last
       line, its Last line naming the second session. Which cases are short, and how, is read from this
       build's own analytics, so the rule is not written a second time here. */
    const shortIdx = await A.page.evaluate(cases => cases.map(c => { const L = window.__ironlog; L.state.sessions = c.hist; L.invalidate(); const x = (L.IDX().byEx[c.ex] || []).slice(-1)[0]; return x ? x.short || null : null; }), CASES);
    const firstOnly = CASES.map(c => ({ ...c, hist: c.hist.slice(0, 1) }));
    const a = await engineRun(A.page, CASES), b = await engineRun(B.page, CASES), b1 = await engineRun(B.page, firstOnly);
    /* Every number each line says, in order, as r32.1 says it: the loads, reps and ranges a lifter acts on. Its words are
       held to the rules of the build under test (the engine's suites, tests/wording.js), not to r32.1's, so a change of
       wording needs no exclusion here (CL-3): "over your first 3 sets" became "over 3 sets" in r34.2, a lead naming a day
       took the title style in 2.82. */
    const same = x => JSON.stringify(JSON.stringify(x).match(/\d+(?:\.\d+)?/g));
    // The words after the Last line: it ends at its first full stop and space (a load such as 32.5 has a stop and no space).
    const tail = t => String(t || '').replace(/^Last \([^)]*\): .*?\. /, '');
    const diff = [], shortSeen = [];
    a.forEach((x, i) => {
      if (i % 3) return; // A lighter day and a deload: by the rule, below.
      const c = CASES[Math.floor(i / 3)], sh = shortIdx[Math.floor(i / 3)];
      if (sh === 'sets' || sh === 'reading') {
        shortSeen.push(c.ex);
        const y = b1[i], word = sh === 'sets' ? 'fewer sets' : 'below usual';
        const okShort = x[0] === y[0] && x[1] === y[1] && Math.abs(x[2] - y[2]) < 1e-9 && same(x[4]) === same(y[4]) && same(tail(x[3])) === same(tail(y[3])) && (x[3] || '').startsWith(`Last (Sep 25, ${word}): `);
        if (!okShort) diff.push([x, y, 'short']);
      } else {
        /* The load to a billionth of a kilogram, as the short branch above reads it, and every number the lines say: since 2.30
           a dumbbell's rack weight is worked out directly (55 lb is 24.94758035 kg), where r32.1 added steps and kept
           the last digits of the sum (24.947580350000003), the same 55 lb on screen (RC-1). */
        const y = b[i];
        if (!(x[0] === y[0] && x[1] === y[1] && Math.abs(x[2] - y[2]) < 1e-9 && same(x.slice(3)) === same(y.slice(3)))) diff.push([x, y]);
      }
    });
    ok(a.length === CASES.length * 3 && !diff.length && shortSeen.length > 0, `with no gym set, all ${CASES.length} suggestions of a normal day match r32.1 number for number, and the ${shortSeen.length} with a second session short of its usual match it on the first session alone, as V's one rule asks (r54)`, diff.slice(0, 3));
    /* A lighter day and a deload, by their rule (2.97) and worked out here: nine tenths of the day's load, or of last time's
       where that is lower, by loads 5 lb apart as these lifts are set to (32.5 lb goes to 30), the lighter of two as near and
       the same where it is nearest, for the bottom of the range and 3 or more in reserve. */
    const lb = kg => Math.round(kg / LBK * 100) / 100, off = [];
    a.forEach((x, i) => {
      if (i % 3 === 0) return;
      const c = CASES[Math.floor(i / 3)], day = Math.min(lb(a[i - (i % 3)][2]), Math.max(...c.hist[c.hist.length - 1].ex[0].sets.map(s => lb(s.w)))), tenth = day * 0.9, fives = Math.ceil(tenth / 5 - 0.5 - 1e-9) * 5, want = Math.abs(fives - tenth) <= day - tenth + 1e-9 ? fives : day;
      if (Math.abs(lb(x[2]) - Math.max(want, c.ex === 'bench' || c.ex === 'backSquat' || c.ex === 'ohp' ? 45 : 0)) > 0.01 || !x[3].includes(String(want)) || !/3 or more/.test(x[3])) off.push([x, day, want]);
    });
    ok(!off.length, `and their ${CASES.length * 2} lighter days and deloads ask the load nearest nine tenths, worked out here, with 3 or more in reserve`, off.slice(0, 3));
    // An older build keeps Your gym when it loads and saves a log (its settings spread unknown keys).
    const gym = { u: 'lb', db: { lo: 5, hi: 100, st: 5, fine: 2.5, fineTo: 25 }, kb: [18, 26, 35], plates: [45, 25, 10, 5], stack: 10 };
    const kept = await B.page.evaluate(g => { const L = window.__ironlog; const s = JSON.parse(JSON.stringify(L.state)); s.settings.gym = g; s.settings.rirScale = 'rpe'; const n = L.normalize(s); return { gym: n.settings.gym, sc: n.settings.rirScale }; }, gym);
    ok(JSON.stringify(kept.gym) === JSON.stringify(gym) && kept.sc === 'rpe', 'r32.1 keeps Your Gym and the effort setting through its own load and save, so phones on either build agree', kept);
    await A.ctx.close().catch(() => {}); await B.ctx.close().catch(() => {});
  }

  // ---------- Part 1a2: the first page's styles touch nothing else ----------
  // r33's first draft named the tour's pictures .tv, a class the rest timer and At a glance already use: the
  // timer grew to 150 px and covered Finish (tests/r22.js caught it). Measured against r32.1 on the same screens.
  {
    const measure = async file => {
      const P = await open(file, { browser, touch: true, clock: '2026-09-27T18:00:00' });
      const r = await P.page.evaluate(async () => {
        const L = window.__ironlog; L.state.settings.onboarded = true; L.makeDemo(); for (const x of L.state.sessions) delete x.demo;
        L.state.settings.hidden = []; L.invalidate(); L.saveNow(); L.ui.tab = 'today'; L.render();
        document.querySelectorAll('#view details').forEach(d => { d.open = true; });
        const tile = document.querySelector('.tile .tv'); const tileBox = tile ? [Math.round(tile.getBoundingClientRect().height), getComputedStyle(tile).fontSize, getComputedStyle(tile).backgroundColor] : null;
        L.ACT.startSession({ dataset: { day: '0' } }); L.ACT.tStart({ dataset: { b: '0' } }); await new Promise(r => setTimeout(r, 200));
        const t = document.getElementById('timer'), v = t.querySelector('.tv');
        return { timer: Math.round(t.getBoundingClientRect().height), value: v ? [Math.round(v.getBoundingClientRect().height), getComputedStyle(v).fontSize, getComputedStyle(v).backgroundColor, getComputedStyle(v).padding] : null, tile: tileBox };
      });
      await P.ctx.close(); return r;
    };
    const now = await measure(FILE), was = await measure('baselines/r32-1.html');
    // r71 draws the rest as a card on purpose (364 b-1, the draft V approved on 2026-11-03): from it the timer is held to
    // that design, 76 px tall with a 28 px time and nothing around the time, which a stray .tv style would still
    // change; At a glance is still held to r32.1.
    const card = { timer: 76, value: [28, '28px', 'rgba(0, 0, 0, 0)', '0px'] };
    ok(now.value && now.tile && now.timer === card.timer && JSON.stringify(now.value) === JSON.stringify(card.value) && JSON.stringify(now.tile) === JSON.stringify(was.tile), 'the At a Glance numbers are the same size and look as in r32.1, and the rest timer is the card r71 draws (76 px, its time 28 px)', { now, was, card });
  }

  // ---------- Part 1b: Your gym in the numbers ----------
  {
    const P = await open(FILE, { browser, clock: '2026-10-09T12:00:00' });
    const ev = (f, a) => P.page.evaluate(f, a);
    const rack = { u: 'lb', db: { lo: 5, hi: 100, st: 5, fine: 2.5, fineTo: 25 } };
    const R = await ev(rack => {
      const L = window.__ironlog; const LB = 0.45359237; const lb = v => v == null ? null : Math.round(v / LB * 1000) / 1000; const o = {};
      const mk = (id, d, exId, sets, rr) => ({ id, date: d, dayIdx: 0, dayId: null, dayName: 'T', routineId: '', notes: '', ex: [{ exId, rr, sets: sets.map(([w, r, rir]) => ({ w: w * LB, r, rir, done: true })) }] });
      const set = (sessions, gym) => { L.state.settings.onboarded = true; L.state.settings.unit = 'lb'; L.state.draft = null; L.state.sessions = sessions; if (gym) L.state.settings.gym = gym; else delete L.state.settings.gym; L.state = L.normalize(L.state); L.invalidate(); };
      const P = (a, b) => ({ sets: 3, repMin: a, repMax: b, rir: 1, rest: 90, inc: 5 * LB });
      o.list = L.dbListOf(rack.db);
      // 20 lb raises at the top of 12 to 15: the next dumbbell is 22.5 on this rack, not 25.
      set([mk('a', '2026-10-02', 'dbLateral', [[20, 18, 1], [20, 18, 1], [20, 18, 1]], [12, 15])], rack);
      let x = L.suggest('dbLateral', P(12, 15), {}); o.up = [lb(x.w), x.text];
      x = L.suggest('dbLateral', P(12, 15), { deload: true }); o.deload = lb(x.w);
      x = L.suggest('dbLateral', P(12, 15), { light: true }); o.light = lb(x.w);
      // 60 lb presses at the top of 8 to 10: 65 (5 lb steps above 25).
      set([mk('a', '2026-10-02', 'incDb', [[60, 10, 1], [60, 10, 1], [60, 10, 1]], [8, 10])], rack);
      x = L.suggest('incDb', P(8, 10), {}); o.press = [lb(x.w), x.text];
      // The top of the rack is the heaviest available.
      const short = { u: 'lb', db: { lo: 5, hi: 55, st: 5 } };
      set([mk('a', '2026-10-02', 'incDb', [[50, 10, 1], [50, 10, 1], [50, 10, 1]], [8, 10])], short);
      x = L.suggest('incDb', P(8, 10), {}); o.capUp = [lb(x.w), x.text];
      set([mk('a', '2026-10-02', 'incDb', [[55, 10, 1], [55, 10, 1], [55, 10, 1]], [8, 10])], short);
      x = L.suggest('incDb', P(8, 10), {}); o.capAt = [lb(x.w), x.text, x.capped];
      // A step set on the exercise wins over the rack.
      set([mk('a', '2026-10-02', 'dbLateral', [[20, 18, 1], [20, 18, 1], [20, 18, 1]], [12, 15])], rack);
      L.EX('dbLateral').inc = 5 * LB; L.invalidate(); x = L.suggest('dbLateral', P(12, 15), { deload: true }); o.own = lb(x.w); delete L.EX('dbLateral').inc;
      // So does a step set in the plan.
      x = L.suggest('dbLateral', { ...P(12, 15), inc: 1 * LB }, { deload: true }); o.planStep = lb(x.w);
      // Plates: no 2.5s on hand makes a bar step 10 lb.
      set([mk('a', '2026-10-02', 'bench', [[135, 10, 1], [135, 10, 1], [135, 10, 1]], [6, 10])], { u: 'lb', plates: [45, 35, 25, 10, 5] });
      x = L.suggest('bench', P(6, 10), {}); o.bench = [lb(x.w), x.text];
      // Stacks: a 10 lb pin step.
      set([mk('a', '2026-10-02', 'cableRow', [[100, 12, 1], [100, 12, 1], [100, 12, 1]], [8, 12])], { u: 'lb', stack: 10 });
      x = L.suggest('cableRow', P(8, 12), {}); o.stack = lb(x.w);
      // Kettlebells: the bells listed.
      set([mk('a', '2026-10-02', 'kbSwing', [[53, 14, 1], [53, 14, 1]], [12, 15])], { u: 'lb', kb: [18, 26, 35, 44, 53] });
      x = L.suggest('kbSwing', P(12, 15), { deload: true }); o.kbDown = lb(x.w);
      o.kbRack = (L.gymRack(L.EX('kbSwing'), P(12, 15)) || []).map(lb);
      // A rack in lb with the app in kg: the suggestion is still a dumbbell the gym has.
      set([mk('a', '2026-10-02', 'dbLateral', [[20, 18, 1], [20, 18, 1], [20, 18, 1]], [12, 15])], rack); L.state.settings.unit = 'kg'; L.invalidate();
      x = L.suggest('dbLateral', { ...P(12, 15), inc: 2.5 }, {}); o.kg = [x.w, (L.gymRack(L.EX('dbLateral'), P(12, 15)) || []).some(v => Math.abs(v - x.w) < 1e-6), x.text];
      L.state.settings.unit = 'lb';
      // Lifts it does not touch: bodyweight, a two-dumbbell lift logged as the total, a timed hold.
      L.EX('incDb').load = 'total'; o.totalSkip = L.gymRack(L.EX('incDb'), P(8, 10)); delete L.EX('incDb').load;
      o.bwSkip = L.gymRack(L.EX('pullup'), P(6, 10)); o.timedSkip = L.gymRack(L.EX('farmerHold'), P(30, 60)); o.oneDb = !!L.gymRack(L.EX('goblet'), P(8, 12));
      return o;
    }, rack);
    ok(R.list.length === 24 && R.list[0] === 5 && R.list[8] === 25 && R.list[9] === 30 && R.list[23] === 100, 'a rack from 5 to 100 by 5, with 2.5 steps to 25, is the 24 dumbbells it says', R.list);
    ok(R.up[0] === 22.5 && /add 2\.5\slb/.test(R.up[1]), 'after 20 lb at the top of the range, the next dumbbell is 22.5, not 25', R.up);
    ok(R.deload === 17.5 && R.light === 17.5, 'a deload or lighter day from 20 lb is 17.5 (90% is 18, the dumbbell under it), not 15', [R.deload, R.light]);
    ok(R.press[0] === 65 && /add 5\slb/.test(R.press[1]), 'above 25 the rack steps by 5: 60 lb at the top of the range goes to 65', R.press);
    ok(R.capUp[0] === 55 && /heaviest available/.test(R.capUp[1]), 'the top of the rack is the heaviest available: 50 to 55, said so', R.capUp);
    ok(R.capAt[0] === 55 && R.capAt[2] === true && /heaviest load available/.test(R.capAt[1]), 'at the top of the rack, more reps instead of a dumbbell that is not there', R.capAt);
    ok(R.own === 20, 'a step set on the exercise wins over the rack (5 lb steps: the deload from 20 stays 20, as 15 is a quarter off)', R.own);
    ok(R.planStep === 18, 'a step set in the plan wins over the rack too (1 lb steps: 18)', R.planStep);
    ok(R.bench[0] === 145 && /add 10\slb/.test(R.bench[1]), 'with no 2.5 lb plates on hand a bar steps by 10: 135 to 145', R.bench);
    // The plates line it checked here is gone (2.42, NEW-103: V removed the plates line and its Small plates toggle; tests/r88.js holds that neither is drawn); the step above holds the plates on hand.
    ok(R.stack === 110, 'a 10 lb stack step: 100 to 110', R.stack);
    ok(R.kbRack.join() === '18,26,35,44,53' && R.kbDown === 44, 'kettlebells are the bells listed: a deload from 53 is 44', [R.kbRack, R.kbDown]);
    ok(R.kg[1], 'a rack in lb with the app in kg still suggests a dumbbell the gym has', R.kg);
    ok(R.totalSkip === null && R.bwSkip === null && R.timedSkip === null && R.oneDb, 'not on the rack: bodyweight, timed holds, and a two-dumbbell lift logged as the total; a one-dumbbell lift is', R);

    // Every suggestion on a rack lift is a dumbbell on the rack (or last time's load, which was lifted).
    const prop = await ev(() => {
      const L = window.__ironlog; const LB = 0.45359237; const bad = []; let n = 0;
      const gym = { u: 'lb', db: { lo: 5, hi: 80, st: 5, fine: 2.5, fineTo: 20 } };
      L.state.settings.gym = gym; L.state = L.normalize(L.state); const exs = ['dbLateral', 'incDb', 'hammer', 'goblet', 'dbRow', 'seatedDbPress', 'dbCurl'];
      let seed = 7; const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
      for (let t = 0; t < 400; t++) {
        const exId = exs[t % exs.length]; const lo = 6 + Math.floor(rnd() * 6); const hi = lo + 2 + Math.floor(rnd() * 6);
        const w = [7, 12, 17.5, 22.5, 27, 30, 45, 62.5, 80, 85][Math.floor(rnd() * 10)];
        const reps = () => Math.max(1, lo - 3 + Math.floor(rnd() * (hi - lo + 8)));
        const sets = Array.from({ length: 3 }, () => ({ w: w * LB, r: reps(), rir: Math.floor(rnd() * 5), done: true }));
        L.state.sessions = [{ id: 'p' + t, date: '2026-10-02', dayIdx: 0, dayId: null, dayName: 'T', routineId: '', notes: '', ex: [{ exId, rr: [lo, hi], sets }] }];
        L.state.draft = null; L.invalidate();
        const plan = { sets: 3, repMin: lo, repMax: hi, rir: 1 + Math.floor(rnd() * 2), rest: 90, inc: 5 * LB };
        const R = L.gymRack(L.EX(exId), plan);
        for (const o of [{}, { light: true }, { deload: true }]) {
          const x = L.suggest(exId, plan, o); n++;
          if (x.w == null) continue;
          // Logged above the top of the rack, the lifter has heavier bells than the rack lists: whole steps of its last gap.
          const top = R[R.length - 1], gap = top - R[R.length - 2], k = (x.w - w * LB) / gap;
          const onR = R.some(v => Math.abs(v - x.w) < 1e-6), same = Math.abs(x.w - w * LB) < 1e-6, above = w * LB > top + 1e-3 && Math.abs(k - Math.round(k)) < 1e-6;
          if (!onR && !same && !above) bad.push([exId, w, o, x.w / LB, x.text]);
          if ((o.light || o.deload) && x.w > w * LB + 1e-6) bad.push(['heavier', exId, w, o, x.w / LB]);
          if (!/^[^]*$/.test(x.text) || /NaN|undefined|Infinity/.test(x.text + x.target)) bad.push(['text', x.text]);
        }
      }
      delete L.state.settings.gym; return { n, bad: bad.slice(0, 5), nb: bad.length };
    });
    ok(prop.n === 1200 && prop.nb === 0, `400 random dumbbell histories, ${prop.n} suggestions: every load is a dumbbell on the rack or last time's (above the rack top, whole steps of its spacing), lighter days never heavier, no NaN`, prop);

    // Settings > Your gym, as typed.
    await ev(() => { const L = window.__ironlog; L.state.settings.unit = 'lb'; delete L.state.settings.gym; L.saveNow(); L.ui.tab = 'settings'; L.ui.folds['settings:gym'] = true; L.render(); document.querySelectorAll('#view details[data-sk="settings:gym"]').forEach(d => { d.open = true; }); });
    const typeIn = async (sel, v) => { await P.page.fill(sel, v); await P.page.dispatchEvent(sel, 'change'); await wait(80); await ev(() => document.querySelectorAll('#view details[data-sk="settings:gym"]').forEach(d => { d.open = true; })); };
    ok(await ev(() => /not set/.test(document.querySelector('[data-sk="settings:gym"] .sec-s').textContent) && !!document.querySelector('[data-bind="barKg"]')), 'Your Gym starts on the usual steps, with the bar weight moved into it (small plates went in 2.42, NEW-103)');
    const help = await ev(() => { const b = document.querySelector('[data-sk="settings:gym"] .sec-b [data-act="help"]'); if (!b) return null; b.click(); const h = document.getElementById('help-gym'); return h && !h.hidden ? h.textContent : null; });
    ok(help && /what your gym has/i.test(help), 'Your Gym has its How this works line', help);
    await ev(() => document.querySelectorAll('#view details[data-sk="settings:gym"]').forEach(d => { d.open = true; }));
    await typeIn('[data-gym="db.lo"]', '5');
    const half = await ev(() => ({ g: window.__ironlog.state.settings.gym || null, lo: document.querySelector('[data-gym="db.lo"]').value, msg: document.getElementById('gymDbList').textContent }));
    ok(half.g === null && half.lo === '5' && /Add From, To, and Step/.test(half.msg), 'a half-filled rack is kept on screen, not saved, and says what is missing', half);
    await typeIn('[data-gym="db.hi"]', '100'); await typeIn('[data-gym="db.st"]', '5');
    let g = await ev(() => ({ g: window.__ironlog.state.settings.gym, msg: document.getElementById('gymDbList').textContent, sub: document.querySelector('[data-sk="settings:gym"] .sec-s').textContent }));
    ok(JSON.stringify(g.g) === JSON.stringify({ u: 'lb', db: { lo: 5, hi: 100, st: 5 } }) && /20 pairs: 5, 10, 15, 20, 25 … 95, 100\slb/.test(g.msg) && /dumbbells 5 to 100\slb/.test(g.sub), 'From, To, and Step make the rack, listed under it and in the section line', g);
    await typeIn('[data-gym="db.fine"]', '2,5'); await typeIn('[data-gym="db.fineTo"]', '25');
    g = await ev(() => ({ g: window.__ironlog.state.settings.gym, msg: document.getElementById('gymDbList').textContent }));
    ok(g.g.db.fine === 2.5 && g.g.db.fineTo === 25 && /24 pairs/.test(g.msg), 'smaller steps at the light end (a comma decimal too) add the 2.5s up to 25', g);
    await typeIn('[data-gym="kb"]', '16 8, 12;24, 8');
    ok(await ev(() => window.__ironlog.state.settings.gym.kb.join()) === '8,12,16,24', 'kettlebells typed in any order, any separator, are sorted with repeats dropped');
    await ev(() => document.querySelector('[data-act="gymPlate"][data-v="2.5"]').click()); await wait(80);
    g = await ev(() => ({ p: window.__ironlog.state.settings.gym.plates, pressed: document.querySelector('[data-act="gymPlate"][data-v="2.5"]').getAttribute('aria-pressed') }));
    ok(g.p.join() === '45,35,25,10,5' && g.pressed === 'false', 'a plate tapped off is taken out of the plates on hand', g);
    await ev(() => document.querySelector('[data-act="gymPlate"][data-v="2.5"]').click()); await wait(80);
    ok(await ev(() => window.__ironlog.state.settings.gym.plates === undefined), 'all plates back on is the same as not set');
    await typeIn('[data-gym="stack"]', '10');
    ok(await ev(() => window.__ironlog.state.settings.gym.stack) === 10, 'the stack step is saved');
    // Junk from an import or a hand-edited backup is dropped, never guessed. Since 2.34 (NEW-76, V 2026-11-07) a gym
    // keeps any plate it has, not only the usual ones, so a 7 kg plate stays; what is no plate (past the heaviest made,
    // 0 or under, not a number, finer than a hundredth) still goes.
    const junk = await ev(() => window.__ironlog.gymClean({ u: 'stone', db: { lo: 5, hi: 10, st: 5 } }) === null && JSON.stringify(window.__ironlog.gymClean({ u: 'kg', db: { lo: -2, hi: 10, st: 2 }, kb: ['x', 0, 16, 1e9], plates: [20, 7, 25, 60, -5, 0, 'x', 1.234], stack: 0 })));
    ok(junk === '{"u":"kg","kb":[16],"plates":[25,20,7]}', 'bad values are dropped: an unknown unit, a negative dumbbell, non-numbers, plates that are no plate, a 0 step', junk);
    // A session in progress takes the rack on exercises with nothing ticked.
    const live = await ev(() => {
      const L = window.__ironlog; const LB = 0.45359237; delete L.state.settings.gym;
      L.state.sessions = [{ id: 'q', date: '2026-10-02', dayIdx: 0, dayId: null, dayName: 'T', routineId: '', notes: '', ex: [{ exId: 'dbLateral', rr: [12, 15], sets: [0, 1, 2].map(() => ({ w: 20 * LB, r: 13, rir: 1, done: true })) }] }];
      L.invalidate(); L.ACT.startFree(); L.ACT.mClose && L.ACT.mClose();
      const d = L.state.draft; const plan = { sets: 3, repMin: 12, repMax: 15, rir: 1, rest: 90, inc: 5 * LB };
      d.ex.push({ exId: 'dbLateral', plan, sets: [0, 1, 2].map(() => ({ w: null, r: null, rir: null, warm: false, drop: false, done: false })), note: '', sw: null, light: true });
      L.refreshEx('dbLateral'); const before = d.ex[0].sw / LB;
      L.ui.tab = 'settings'; L.render(); document.querySelectorAll('#view details[data-sk="settings:gym"]').forEach(x => { x.open = true; });
      return before;
    });
    await typeIn('[data-gym="db.lo"]', '5'); await typeIn('[data-gym="db.hi"]', '50'); await typeIn('[data-gym="db.st"]', '2.5');
    const after = await ev(() => window.__ironlog.state.draft.ex[0].sw / 0.45359237);
    ok(Math.abs(live - 20) < 1e-6 && Math.abs(after - 17.5) < 1e-6, 'a lighter day in progress moves from 20 to 17.5 when a rack in 2.5s is set', [live, after]);
    // The step sheet says the lift follows the rack, and Save unchanged keeps it that way.
    const sheet = await ev(() => { const L = window.__ironlog; L.ACT.mClose && L.ACT.mClose(); L.ui.modal = null; L.openModal ? L.openModal({ kind: 'inc', exId: 'dbLateral', plan: { inc: 5 * 0.45359237 } }) : null; return null; });
    const hasOpen = await ev(() => typeof window.__ironlog.openModal === 'function');
    if (hasOpen) {
      const t = await ev(() => document.getElementById('modal').innerText);
      await ev(() => window.__ironlog.ACT.incSave()); await wait(50);
      ok(/Following the dumbbells in Settings, Your Gym/.test(t) && await ev(() => window.__ironlog.EX('dbLateral').inc == null), 'the load step sheet says the lift follows Your Gym, and saving it unchanged keeps it so', t);
    }
    await ev(() => { const L = window.__ironlog; L.ui.tab = 'settings'; L.render(); document.querySelectorAll('#view details[data-sk="settings:gym"]').forEach(x => { x.open = true; }); });
    await ev(() => document.querySelector('[data-act="gymClear"]').click()); await wait(80);
    ok(await ev(() => window.__ironlog.state.settings.gym === undefined && /not set/.test(document.querySelector('[data-sk="settings:gym"] .sec-s').textContent)), 'Clear my gym goes back to the usual steps');
    await ev(() => window.__ironlog.ACT.undo()); await wait(300);
    ok(await ev(() => !!window.__ironlog.state.settings.gym && window.__ironlog.state.settings.gym.db.hi === 50), 'and Undo brings the gym back');
    const wide = await ev(() => (document.getElementById('page')||document.documentElement).scrollWidth <= window.innerWidth + 1);
    ok(wide && !P.errors.length, 'Your Gym fits the screen, with no page errors', P.errors);
    await P.ctx.close().catch(() => {});
  }

  // ---------- Part 1c: effort in half points or RPE ----------
  {
    const P = await open(FILE, { browser, clock: '2026-10-09T12:00:00', w: 320 });
    const ev = (f, a) => P.page.evaluate(f, a);
    await ev(() => { const L = window.__ironlog; L.state.settings.onboarded = true; L.state.sessions = []; L.saveNow(); L.ACT.startFree(); L.ACT.mClose(); const d = L.state.draft; d.ex.push({ exId: 'bench', plan: { sets: 3, repMin: 6, repMax: 10, rir: 1, rest: 90, inc: 5 * 0.45359237 }, sets: [0, 1, 2].map(() => ({ w: 60, r: null, rir: null, warm: false, drop: false, done: false })), note: '', sw: null }); L.saveNow(); L.render(); });
    // Read once the strip's opening animation has ended, as r34b reads it: its heights are the layout's, not a frame's.
    const strip = async () => { await ev(() => document.querySelector('.rirb[data-b="0"][data-s="0"]').click()); await wait(60); await ev(() => { const s = document.querySelector('.rirstrip'); return s && Promise.all(s.getAnimations().map(a => a.finished.catch(() => null))); }); return ev(() => { const s = document.querySelector('.rirstrip'); return s ? { label: s.querySelector('.rs-l').textContent, rows: s.querySelectorAll('.rs-g').length, vals: [...s.querySelectorAll('[data-act="rirPick"]:not(.rs-x)')].map(b => b.textContent + '=' + b.dataset.v), h: Math.min(...[...s.querySelectorAll('[data-act="rirPick"]')].map(b => b.getBoundingClientRect().height)), fit: s.getBoundingClientRect().right <= window.innerWidth } : null; }); };
    let s0 = await strip();
    ok(s0 && s0.label === 'RIR' && s0.rows === 0 && s0.vals.slice(0, 6).join() === '0=0,1=1,2=2,3=3,4=4,5=5' && await ev(() => window.__ironlog.state.settings.rirScale === undefined), 'by default effort is whole RIR, 0 to 5 in one row, and nothing new is saved', s0);
    await ev(() => document.querySelector('.rirb[data-b="0"][data-s="0"]').click());
    await ev(() => { const L = window.__ironlog; L.state.settings.rirScale = 'half'; L.render(); });
    s0 = await strip();
    ok(s0.rows === 1 && s0.vals.slice(0, 11).join() === '0=0,1=1,2=2,3=3,4=4,5=5,0.5=0.5,1.5=1.5,2.5=2.5,3.5=3.5,4.5=4.5' && s0.h >= 44 && s0.fit, 'half reps: one grid, whole numbers over the halves, 44 px tall, inside a 320 px screen', s0);
    await ev(() => document.querySelector('.rirstrip [data-v="2.5"]').click()); await wait(60);
    ok(await ev(() => window.__ironlog.state.draft.ex[0].sets[0].rir === 2.5 && document.querySelector('.rirb[data-b="0"][data-s="0"]').textContent === '2.5'), 'a half point is stored as picked and shown in the box');
    await ev(() => { const L = window.__ironlog; L.state.settings.rirScale = 'rpe'; L.render(); });
    const head = await ev(() => [...document.querySelectorAll('.sg.head span')].map(x => x.textContent).join('|'));
    ok(/\|RPE\|/.test(head) && await ev(() => document.querySelector('.rirb[data-b="0"][data-s="0"]').textContent === '7.5'), 'RPE: the column says RPE and RIR 2.5 reads RPE 7.5', head);
    s0 = await strip();
    ok(s0.label === 'RPE' && s0.vals[0] === '5=5' && s0.vals[5] === '10=0' && s0.vals.includes('8.5=1.5'), 'the RPE picker reads 5 to 10 with the halves, each button carrying the RIR it means', s0.vals);
    await ev(() => document.querySelector('.rirstrip [data-v="1.5"]').click()); await wait(60);
    const st = await ev(() => { const L = window.__ironlog; const s = L.state.draft.ex[0].sets[0]; return { rir: s.rir, box: document.querySelector('.rirb[data-b="0"][data-s="0"]').textContent, line: L.setStr(L.EX('bench'), { w: 60, r: 8, rir: s.rir }) }; });
    ok(st.rir === 1.5 && st.box === '8.5' && /@RPE 8\.5$/.test(st.line), 'RPE 8.5 is saved as RIR 1.5, and History lines read @RPE 8.5', st);
    await ev(() => { const L = window.__ironlog; delete L.state.settings.rirScale; L.render(); });
    ok(await ev(() => document.querySelector('.rirb[data-b="0"][data-s="0"]').textContent === '1.5' && / @1\.5$/.test(window.__ironlog.setStr(window.__ironlog.EX('bench'), { w: 60, r: 8, rir: 1.5 }))), 'back on whole RIR the same set reads 1.5: switching loses nothing');
    // Half points in the numbers: 3 or less is a hard set, 3.5 is not; estimates take the half.
    const nums = await ev(() => {
      const L = window.__ironlog; L.state.draft = null; const LB = 0.45359237;
      L.state.sessions = [{ id: 'h', date: '2026-10-07', dayIdx: 0, dayId: null, dayName: 'T', routineId: '', notes: '', ex: [{ exId: 'bench', rr: [6, 10], sets: [{ w: 100, r: 8, rir: 2.5, done: true }, { w: 100, r: 8, rir: 3, done: true }, { w: 100, r: 8, rir: 3.5, done: true }] }] }];
      L.invalidate(); const I = L.IDX(); const wk = Object.keys(I.weekHard)[0]; const st = I.exStats.bench || {};
      return { hard: I.weekHard[wk], best: st.best, ok: isFinite(st.best) };
    });
    ok(nums.hard === 2 && nums.ok, 'RIR 2.5 and 3 count as hard sets and 3.5 does not; the estimate is a number', nums);
    ok(await ev(() => window.__ironlog.normalize({ settings: { rirScale: 'tenths' } }).settings.rirScale === undefined && window.__ironlog.normalize({ settings: { rirScale: 'half' } }).settings.rirScale === 'half'), 'an unknown scale is dropped on load; half and RPE are kept');
    await ev(() => { const L = window.__ironlog; L.ui.tab = 'settings'; L.ui.folds['settings:rir'] = true; L.render(); document.querySelectorAll('#view details').forEach(d => { d.open = true; }); });
    await P.page.selectOption('[data-bind="rirScale"]', 'rpe'); await wait(80);
    ok(await ev(() => window.__ironlog.state.settings.rirScale === 'rpe' && /Open the RPE Picker/.test(document.getElementById('view').innerText)), 'Settings > Effort sets RPE, and the picker setting says RPE');
    await P.page.selectOption('[data-bind="rirScale"]', 'whole'); await wait(80);
    ok(await ev(() => window.__ironlog.state.settings.rirScale === undefined), 'choosing whole RIR removes the setting again');
    ok(!P.errors.length, 'effort settings: no page errors', P.errors);
    await P.ctx.close().catch(() => {});
  }

  // ---------- Part 1d: the library and Most common ----------
  {
    const P = await open(FILE, { browser, clock: '2026-10-09T12:00:00' });
    const lib = await P.page.evaluate(() => {
      const L = window.__ironlog; const libx = L.libExercises(); const P = [];
      const MK = new Set(['chest', 'lats', 'upperBack', 'traps', 'lowerBack', 'frontDelts', 'sideDelts', 'rearDelts', 'triceps', 'biceps', 'forearms', 'abs', 'obliques', 'quads', 'hamstrings', 'glutes', 'adductors', 'abductors', 'calves', 'neck', 'tibialis', 'serratus', 'rotatorCuff']);
      const EQ = new Set(['barbell', 'dumbbell', 'cable', 'machine', 'smith', 'landmine', 'bodyweight', 'other']);
      const ids = new Set(), names = new Set();
      for (const e of libx) {
        if (ids.has(e.id)) P.push('duplicate id ' + e.id); ids.add(e.id);
        if (names.has(e.name.toLowerCase())) P.push('duplicate name ' + e.name); names.add(e.name.toLowerCase());
        if (!MK.has(e.primary)) P.push('primary ' + e.id);
        for (const m of e.secondary) if (!MK.has(m) || m === e.primary) P.push('secondary ' + e.id + ' ' + m);
        if (!EQ.has(e.equip)) P.push('equipment ' + e.id);
        if (e.bw !== (e.equip === 'bodyweight' || !!e.assist)) P.push('bodyweight flag ' + e.id);
        if (e.assist && e.equip !== 'machine') P.push('assisted ' + e.id);
        if (/—/.test(e.name + (e.note || ''))) P.push('em dash ' + e.id);
        if (e.note && !/[.)]$/.test(e.note)) P.push('note ending ' + e.id);
      }
      for (const t of L.TEMPLATES) for (const d of t.days || []) for (const it of d.items || []) if (!ids.has(it.exId)) P.push('routine ' + t.name + ' ' + it.exId);
      const C = [...L.COMMON]; for (const c of C) { const e = libx.find(x => x.id === c); if (!e) P.push('most common missing ' + c); else if (e.rare) P.push('most common and less common ' + c); }
      return { n: libx.length, problems: P, common: C.length, ids: C.join() };
    });
    ok(lib.n === 174 && !lib.problems.length, `the library's ${lib.n} exercises check out: unique ids and names, real muscles and equipment, bodyweight flags, notes, every ready-made routine's lifts`, lib.problems);
    ok(lib.common === 30 && /^bench,backSquat,deadlift,latPulldown,ohp,bbRow/.test(lib.ids), 'Most common is the 30 lifts from the measured list, led by bench, squat, deadlift, lat pulldown, overhead press, and barbell row', lib.ids);
    await P.ctx.close().catch(() => {});
  }

  // ---------- Part 1e: the independent review of r33 (2026-10-10), each finding with its reproduction ----------
  {
    const P = await open(FILE, { browser, clock: '2026-10-09T12:00:00', w: 320 });
    const ev = (f, a) => P.page.evaluate(f, a);
    const R = await ev(() => {
      const L = window.__ironlog; const LB = 0.45359237; const o = {};
      const mk = (id, d, exId, sets, rr) => ({ id, date: d, dayIdx: 0, dayId: null, dayName: 'T', routineId: '', notes: '', ex: [{ exId, rr, sets: sets.map(([w, r, rir]) => ({ w, r, rir, done: true })) }] });
      const set = (unit, sessions, gym) => { L.state.settings.onboarded = true; L.state.settings.unit = unit; L.state.draft = null; L.state.sessions = sessions; if (gym) L.state.settings.gym = gym; else delete L.state.settings.gym; L.state = L.normalize(L.state); L.invalidate(); };
      const P = (a, b) => ({ sets: 3, repMin: a, repMax: b, rir: 1, rest: 90, inc: 5 * LB });
      // 1. A rack in the other unit, each bell typed back as shown (one decimal): the next is always the next bell.
      const shown = v => Math.round(v * 10) / 10;
      const cross = [['lb', { u: 'kg', db: { lo: 2, hi: 50, st: 2 } }, 1 / LB], ['kg', { u: 'lb', db: { lo: 5, hi: 120, st: 5, fine: 2.5, fineTo: 25 } }, 1]];
      o.cross = [];
      for (const [unit, gym, toShown] of cross) {
        set(unit, [], gym); const Lr = L.gymRack(L.EX('incDb'), P(8, 10));
        for (let i = 0; i < Lr.length - 1; i++) {
          const typed = shown(Lr[i] * toShown) / toShown; // kg stored from the number on screen
          set(unit, [mk('a', '2026-10-02', 'incDb', [[typed, 10, 1], [typed, 10, 1], [typed, 10, 1]], [8, 10])], gym);
          const x = L.suggest('incDb', P(8, 10), {});
          const onR = Lr.some(v => Math.abs(v - x.w) < 1e-6);
          if (!(x.w > typed + 1e-3) || !onR || /add 0 /.test(x.text) || Math.abs(x.w - Lr[i + 1]) > 1e-6) o.cross.push([unit, Lr[i], typed, x.w, x.text]);
        }
      }
      // The top of the rack typed as shown is the heaviest available: more reps, not "add 0".
      set('kg', [mk('a', '2026-10-02', 'incDb', [[54.4, 10, 1], [54.4, 10, 1], [54.4, 10, 1]], [8, 10])], cross[1][1]);
      let x = L.suggest('incDb', P(8, 10), {}); o.top = [x.w, x.text, x.capped];
      // 2. A two-sleeve plate machine with no 35s on hand: two 2.5s a step, 300 to 305.
      set('lb', [mk('a', '2026-10-02', 'legPress', [[300 * LB, 15, 1], [300 * LB, 15, 1], [300 * LB, 15, 1]], [10, 15])], { u: 'lb', plates: [45, 25, 10, 5, 2.5] });
      x = L.suggest('legPress', P(10, 15), {}); o.legPress = Math.round(x.w / LB * 100) / 100;
      set('lb', [mk('a', '2026-10-02', 'landmineRow', [[70 * LB, 12, 1], [70 * LB, 12, 1], [70 * LB, 12, 1]], [8, 12])], { u: 'lb', plates: [45, 25, 10, 5, 2.5] });
      x = L.suggest('landmineRow', P(8, 12), {}); o.landmine = Math.round(x.w / LB * 100) / 100;
      // 5. A lift at the top of the rack for six weeks is capped, not stalled.
      const wk = ['2026-08-28', '2026-09-04', '2026-09-11', '2026-09-18', '2026-09-25', '2026-10-02', '2026-10-08'];
      set('lb', wk.map((d, i) => mk('s' + i, d, 'incDb', [[55 * LB, 10, 1], [55 * LB, 10, 1], [55 * LB, 9, 1]], [8, 10])), { u: 'lb', db: { lo: 5, hi: 55, st: 5 } });
      let st = L.IDX().exStats.incDb; o.rackTop = { capped: st.capped, stalled: st.stalled };
      { const R0 = L.state.routines[0]; const it = R0.days.find(d => !d.rest).items; it.push({ uid: 'capx', exId: 'incDb', sets: 3, repMin: 8, repMax: 10, rir: 1, rest: 90, inc: 1 * LB }); L.invalidate(); o.planCap = L.IDX().exStats.incDb.capped; it.pop(); L.invalidate(); }
      set('lb', wk.map((d, i) => mk('s' + i, d, 'incDb', [[55 * LB, 10, 1], [55 * LB, 10, 1], [55 * LB, 9, 1]], [8, 10])), null);
      st = L.IDX().exStats.incDb; o.noRack = { capped: st.capped, stalled: st.stalled };
      // 6. Logged above the top of the rack: not "the heaviest available".
      set('lb', [mk('a', '2026-10-02', 'incDb', [[110 * LB, 10, 1], [110 * LB, 10, 1], [110 * LB, 10, 1]], [8, 10])], { u: 'lb', db: { lo: 5, hi: 100, st: 5 } });
      x = L.suggest('incDb', P(8, 10), {}); o.above = [Math.round(x.w / LB * 100) / 100, x.text, x.target];
      // 4. RPE in typed sets.
      const ps = (t, rpe) => (L.parseSets(t, L.EX('bench'), 60, null, rpe) || []).map(q => q.rir);
      o.rpe = { at: ps('185x8@8', true), tail: ps('185x8, 8 rpe 8', true), tailWhole: ps('185x8, 8 rpe 8', false), rirMode: ps('185x8@2', false), half: ps('185x8@8.5', true) };
      // 13. A rack of more than 300 weights is refused, not cut short.
      o.big = [L.dbListOf({ lo: 0.5, hi: 200, st: 0.5 }), JSON.stringify(L.gymClean({ u: 'kg', db: { lo: 0.5, hi: 200, st: 0.5 } }))];
      o.tip = L.COMMON_TIP;
      return o;
    });
    ok(!R.cross.length, 'a rack in the other unit, every bell typed back as shown: the next suggestion is the next bell, never "add 0"', R.cross.slice(0, 3));
    ok(R.top[0] === 54.4 && R.top[2] === true && /heaviest load available/.test(R.top[1]) && !/add 0/.test(R.top[1]), 'the top of a 120 lb rack typed as 54.4 kg is the heaviest available: more reps', R.top);
    ok(R.legPress === 305 && R.landmine === 72.5, 'with no 35s on hand a leg press steps by two 2.5s (300 to 305), a landmine by one (70 to 72.5)', [R.legPress, R.landmine]);
    ok(R.rackTop.capped === true && R.rackTop.stalled === false && R.noRack.capped === false, 'six weeks at the top of the rack read capped, not stalled; with no rack set it is as before', R);
    ok(R.planCap === false && R.rackTop.capped === true, 'a lift whose plan sets its own step is not on the rack, so the rack top does not cap it', R.planCap);
    ok(R.above[0] === 115 && /add 5\slb/.test(R.above[1]) && !/heaviest/.test(R.above[1] + R.above[2]), 'a load logged above the top of the rack is not called the heaviest available: it steps on by the rack\'s spacing, 110 to 115', R.above);
    ok(R.rpe.at.join() === '2' && R.rpe.tail.join() === '2,2' && R.rpe.tailWhole.join() === '2,2' && R.rpe.rirMode.join() === '2' && R.rpe.half.join() === '1.5', 'typed sets in RPE mode: @8 is RPE 8 (RIR 2), "rpe 8" at the end works in either mode, @8.5 is RIR 1.5', R.rpe);
    ok(R.big[0] === null && R.big[1] === 'null', 'a rack of more than 300 weights is refused, not cut short', R.big);
    ok(/top 25 by sets logged, overall, for men, or for women/.test(R.tip), 'the Most common tip says what the list is', R.tip);

    // 4 on screen: Type sets in RPE mode.
    const q = await ev(() => {
      const L = window.__ironlog; L.state.settings.rirScale = 'rpe'; L.state.settings.unit = 'lb'; delete L.state.settings.gym; L.state.sessions = []; L.ACT.startFree(); L.ACT.mClose();
      L.state.draft.ex.push({ exId: 'bench', plan: { sets: 3, repMin: 6, repMax: 10, rir: 1, rest: 90, inc: 5 * 0.45359237 }, sets: [0, 1].map(() => ({ w: null, r: null, rir: null, warm: false, drop: false, done: false })), note: '', sw: null });
      L.render(); L.ACT.bQuick({ dataset: { b: '0' } }); const t = document.getElementById('modal').innerText; document.getElementById('qTxt').value = '185x8@8, 7@9.5'; L.ACT.qFill();
      return { t, rir: L.state.draft.ex[0].sets.map(x => x.rir) };
    });
    ok(/185x8@8/.test(q.t) && q.rir.join() === '2,0.5', 'Type sets in RPE mode shows RPE examples and saves @8 as RIR 2, @9.5 as RIR 0.5', q);

    // 7. The step sheet saves a typed number, even the one it showed.
    const inc = await ev(() => {
      const L = window.__ironlog; delete L.state.settings.rirScale; L.state.settings.gym = { u: 'lb', db: { lo: 5, hi: 100, st: 5, fine: 2.5, fineTo: 25 } }; L.state = L.normalize(L.state); L.invalidate(); delete L.EX('dbLateral').inc;
      L.openModal({ kind: 'inc', exId: 'dbLateral', plan: { inc: 5 * 0.45359237 } });
      const f = document.getElementById('incVal'); const shown = f.value; f.value = shown; f.dispatchEvent(new Event('input', { bubbles: true })); L.ACT.incSave();
      return { shown, inc: L.EX('dbLateral').inc };
    });
    ok(inc.shown === '5' && Math.abs(inc.inc / 0.45359237 - 5) < 1e-6, 'typing the step the sheet showed (5 on a 5 and 2.5 rack) saves it', inc);
    await ev(() => { delete window.__ironlog.EX('dbLateral').inc; });

    // 8. The gym's own unit.
    await ev(() => { const L = window.__ironlog; L.state.draft = null; delete L.state.settings.gym; L.state.settings.unit = 'kg'; L.saveNow(); L.ui.tab = 'settings'; L.ui.folds['settings:gym'] = true; L.render(); document.querySelectorAll('#view details[data-sk="settings:gym"]').forEach(d => { d.open = true; }); });
    await ev(() => document.querySelector('[data-act="gymUnit"][data-v="lb"]').click()); await wait(80);
    const typeIn = async (sel, v) => { await P.page.fill(sel, v); await P.page.dispatchEvent(sel, 'change'); await wait(80); await ev(() => document.querySelectorAll('#view details[data-sk="settings:gym"]').forEach(d => { d.open = true; })); };
    await typeIn('[data-gym="db.lo"]', '5'); await typeIn('[data-gym="db.hi"]', '100'); await typeIn('[data-gym="db.st"]', '5');
    let gu = await ev(() => ({ g: window.__ironlog.state.settings.gym, note: document.getElementById('view').innerText.includes('Suggestions show in kg, on the lb weights below'), pressed: document.querySelector('[data-act="gymUnit"][data-v="lb"]').getAttribute('aria-pressed') }));
    ok(gu.g && gu.g.u === 'lb' && gu.g.db.hi === 100 && gu.note && gu.pressed === 'true', 'with the app in kg, Your Gym can be set in lb, as the dumbbells are labelled, and says so', gu);
    await ev(() => document.querySelector('[data-act="gymUnit"][data-v="kg"]').click()); await wait(80);
    const ask = await ev(() => document.getElementById('modal').innerText);
    await ev(() => document.querySelector('#modal [data-act="mOk"]').click()); await wait(120);
    gu = await ev(() => ({ g: window.__ironlog.state.settings.gym || null, pressed: document.querySelector('[data-act="gymUnit"][data-v="kg"]').getAttribute('aria-pressed') }));
    ok(/cleared/.test(ask) && gu.g === null && gu.pressed === 'true', 'switching the unit asks, then clears the weights typed in the other unit', { ask, gu });
    await ev(() => window.__ironlog.ACT.undo()); await wait(300);
    ok(await ev(() => (window.__ironlog.state.settings.gym || {}).u === 'lb'), 'and Undo brings the lb rack back');

    // 9. The half and RPE grid at 320 px.
    const grid = await ev(async () => {
      const L = window.__ironlog; L.state.settings.rirScale = 'rpe'; L.ACT.startFree(); L.ACT.mClose();
      L.state.draft.ex.push({ exId: 'bench', plan: { sets: 3, repMin: 6, repMax: 10, rir: 1, rest: 90, inc: 2.5 }, sets: [0, 1, 2].map(() => ({ w: 60, r: null, rir: null, warm: false, drop: false, done: false })), note: '', sw: null });
      L.ui.tab = 'today'; L.render(); document.querySelector('.rirb[data-b="0"][data-s="0"]').click(); await new Promise(r => setTimeout(r, 80));
      const st = document.querySelector('.rirstrip'); const bs = [...st.querySelectorAll('.rs-g [data-act="rirPick"]')].map(b => b.getBoundingClientRect());
      const sr = st.getBoundingClientRect(); const x = st.querySelector('.rs-x').getBoundingClientRect();
      return { n: bs.length, minW: Math.round(Math.min(...bs.map(r => r.width))), minH: Math.round(Math.min(...bs.map(r => r.height))), inside: bs.every(r => r.left >= sr.left - 1 && r.right <= sr.right + 1) && sr.right <= innerWidth, between: bs[6].left > bs[0].left && bs[6].right < bs[1].right + 30, xW: Math.round(x.width), vw: innerWidth };
    });
    const odd = await ev(async () => {
      const L = window.__ironlog; document.querySelector('.rirstrip [data-act="rirPick"][data-v=""]') && document.querySelector('.rirstrip .rs-x').getAttribute('aria-label');
      const lab = document.querySelector('.rirstrip .rs-x').getAttribute('aria-label');
      L.state.draft.ex[0].sets[1].rir = 0.25; L.render(); document.querySelector('.rirb[data-b="0"][data-s="1"]').click(); await new Promise(r => setTimeout(r, 80));
      return { lab, n: document.querySelectorAll('.rirstrip .rs-g [data-act="rirPick"]').length, box: document.querySelector('.rirb[data-b="0"][data-s="1"]').textContent };
    });
    ok(odd.lab === 'Clear RPE' && odd.n === 11 && odd.box === '9.8', 'the clear button says RPE in RPE mode; a stored value off the grid shows in its box and the grid keeps its 11 places', odd);
    ok(grid.n === 11 && grid.minW >= 40 && grid.minH >= 44 && grid.inside && grid.between && grid.xW >= 44, 'RPE and half points at 320 px: 11 buttons at least 40 px wide and 44 tall, halves between the whole numbers, inside the screen', grid);
    ok(!P.errors.length, 'the review fixes: no page errors', P.errors);
    await P.ctx.close().catch(() => {});
  }

  // ---------- Part 2 (once): the built app's first page and sign-out ----------
  if (!process.env.IRONLOG_FILE) {
    const { start, quietHibp } = require('./fake-supabase');
    require('./h').build();
    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'ironlog-r33-'));
    fs.cpSync(path.join(__dirname, '..', 'dist'), tmp, { recursive: true });
    const fake = await start(tmp);
    const ip = path.join(tmp, 'index.html');
    fs.writeFileSync(ip, cspFix(fs.readFileSync(ip, 'utf8').replace(/"url":"https:\/\/[a-z0-9]+\.supabase\.co"/, `"url":"${fake.base}"`), fake.base));
    const APP = fake.base + '/ironlog/';
    async function device(o) {
      const ctx = await browser.newContext({ viewport: { width: (o && o.w) || 390, height: 844 }, hasTouch: true, isMobile: true, serviceWorkers: 'block', reducedMotion: (o && o.reduce) ? 'reduce' : 'no-preference' });
      await quietHibp(ctx); if (o && o.auto) await ctx.addInitScript('window.IRONLOG_TOUR_AUTO=1;');
      const page = await ctx.newPage(); const errors = [];
      page.on('pageerror', e => errors.push(e.message)); page.on('console', m => { if (m.type() === 'error' && !/Failed to load resource|status of 4\d\d/.test(m.text())) errors.push(m.text()); });
      await page.goto(APP); await page.waitForFunction(() => window.__ironlog && document.getElementById('obTrack'), null, { timeout: 15000 });
      await page.evaluate(() => document.fonts.ready); await wait(300);
      return { ctx, page, errors, ev: (f, a) => page.evaluate(f, a) };
    }
    const W = await device();
    const tour = await W.ev(() => {
      const sl = [...document.querySelectorAll('#obTrack .ob-slide')]; const vw = innerWidth;
      const r = sl.map(e => e.getBoundingClientRect());
      return { titles: sl.map(e => e.querySelector('h2').textContent), lines: sl.map(e => e.querySelectorAll('p').length), pics: sl.every(e => e.querySelector('.obv[aria-hidden="true"]')), pips: [...document.querySelectorAll('.ob-pips button')].map(b => b.getAttribute('aria-current')), first: r[0].left >= 0 && r[0].right <= vw, peek: r[1].left < vw && r[1].left > vw - 60, role: document.querySelector('.ob-tour').getAttribute('aria-roledescription'), label: sl[0].getAttribute('aria-label'), fits: (document.getElementById('page')||document.documentElement).scrollHeight <= innerHeight + 2, wide: (document.getElementById('page')||document.documentElement).scrollWidth <= vw, h44: [...document.querySelectorAll('.ob-pips button')].every(b => { const r = b.getBoundingClientRect(); return r.height >= 44 && r.width >= 44; }),
        log: sl[0].querySelector('.obv').innerText.replace(/\s+/g, ' ') };
    });
    // r34 (V): the titles name what the app does for a lifter, with no line under each.
    ok(tour.titles.join('|') === 'Log a set in one tap|Next weights, worked out|Adjusts as you lift|Your plan, or freestyle|See every lift progress' && tour.pics, 'the first page tours five things: logging, progressive overload, adjusting as you lift, a plan or freestyle, and progress, each with a picture of that screen', tour.titles);
    ok(tour.lines.every(n => n === 0), 'no line of text under the titles', tour.lines);
    ok(tour.first && tour.peek, 'the first slide shows whole, with the next one peeking in from the edge so it reads as swipeable', tour);
    ok(tour.pips.join() === 'true,,,,' && tour.role === 'carousel' && tour.label === '1 of 5: Log a set in one tap', 'five pips with the first current; a labelled carousel for screen readers', tour);
    ok(tour.fits && tour.wide, 'the whole first page fits 390 x 844 without scrolling, and nothing spills sideways', tour);
    ok(tour.h44, 'the pips are 44 px targets', tour);
    ok(/Last 65 × 10, 10, 10/.test(tour.log) && /70/.test(tour.log), 'the log picture follows the app: every set at the top of the range last time, so the load goes up', tour.log);
    // The calendar slide left the tour in r34 (V: tighter, the three promises); History keeps the calendar.
    // A swipe moves the pips.
    await W.ev(() => { const t = document.getElementById('obTrack'); t.scrollTo({ left: t.children[2].offsetLeft - t.children[0].offsetLeft }); }); await wait(400);
    let st = await W.ev(() => ({ pip: [...document.querySelectorAll('.ob-pips button')].findIndex(b => b.getAttribute('aria-current') === 'true'), on: [...document.querySelectorAll('.ob-slide')].findIndex(e => e.classList.contains('on')) }));
    ok(st.pip === 2 && st.on === 2, 'swiping to the third slide makes its pip current', st);
    await W.page.click('.ob-pips button[data-i="4"]'); await wait(900);
    st = await W.ev(() => { const s = document.querySelectorAll('.ob-slide')[4].getBoundingClientRect(); return { pip: [...document.querySelectorAll('.ob-pips button')].findIndex(b => b.getAttribute('aria-current') === 'true'), inView: s.left >= 0 && s.right <= innerWidth + 1 }; });
    ok(st.pip === 4 && st.inView, 'tapping the last pip brings the last slide fully into view', st);
    // A re-render keeps the slide.
    await W.ev(() => window.__ironlog.render()); await wait(200);
    ok(await W.ev(() => document.querySelectorAll('.ob-slide')[4].classList.contains('on') && document.getElementById('obTrack').scrollLeft > 0), 'a re-render of the page stays on the slide being read');
    ok(!W.errors.length, 'first page: no page errors', W.errors);
    // In kg, the pictures are in kg.
    await W.ev(() => { const L = window.__ironlog; L.state.settings.unit = 'kg'; L.render(); });
    ok(/est\. 1RM 102 to 110\skg/.test(await W.ev(() => document.querySelectorAll('.ob-slide')[4].innerText)), 'the pictures follow the unit');
    // It moves on by itself until touched, and not at all with reduced motion.
    // r37: every 4 seconds, so slide 2 is showing by 4.6 s (at 5.5 it was not yet).
    const A = await device({ auto: true });
    await wait(4600);
    const a1 = await A.ev(() => window.__ironlog.obTour.i);
    await A.page.dispatchEvent('#obTrack', 'pointerdown'); const a2 = await A.ev(() => window.__ironlog.obTour.i); await wait(6200);
    const a3 = await A.ev(() => window.__ironlog.obTour.i);
    ok(a1 === 1 && a3 === a2, 'it moves to the next slide on its own within 4.6 s (every 4 s), and stops for good once touched', [a1, a2, a3]);
    const M = await device({ auto: true, reduce: true }); await wait(6200);
    ok(await M.ev(() => window.__ironlog.obTour.i === 0 && !window.__ironlog.obTour.auto), 'with reduced motion it never moves on its own');
    const N = await device({ w: 320 });
    ok(await N.ev(() => (document.getElementById('page')||document.documentElement).scrollWidth <= 320 && [...document.querySelectorAll('.ob-slide')][0].getBoundingClientRect().right <= 320), 'at 320 px the slide fits and nothing spills sideways');
    // Done with the four first-page devices; left open they kept talking to the server until it closed.
    for (const [d, n] of [[W, 'W'], [A, 'A'], [M, 'M'], [N, 'N']]) await settle(d.ctx.close(), `closing device ${n}`);

    // Sign-out while changes have not reached the account: nothing is removed, and keeping them is offered.
    const S = await device();
    await S.ev(() => { localStorage.setItem('ironlog.v1.installLater', '1'); });
    await S.page.click('#obPage [data-act="acctOpen"][data-mode="signup"]'); await wait(100);
    await S.page.fill('#modal [data-abind="email"]', 'so@example.com'); await S.page.fill('#modal [data-abind="pw"]', 'a good pass 9');
    await S.page.click('#modal [data-act="acctSubmit"]'); await wait(800);
    fake.confirm('so@example.com');
    await S.page.click('#modal [data-act="acctWaitNow"]').catch(() => {}); await wait(1500);
    await S.page.waitForFunction(() => { const L = window.__ironlog; return L.acctUser() && L.cloudState().on && L.cloudState().status === 'synced'; }, null, { timeout: 20000 }).catch(() => {});
    const signedIn = await S.ev(() => !!window.__ironlog.acctUser() && window.__ironlog.cloudState().on);
    ok(signedIn, 'a new account signs in from the first page and syncs');
    if (signedIn) {
      await S.ev(() => { const L = window.__ironlog; if (L.ui.modal) L.ACT.mClose(); L.state.settings.onboarded = true; const R = L.state.routines[0]; L.state.sessions.push({ id: 'so-1', date: '2026-10-08', dayIdx: 0, dayId: R.days[0].id, dayName: 'Day', routineId: R.id, notes: '', ex: [{ exId: 'bench', sets: [{ w: 60, r: 8, rir: 1, done: true }] }] }); L.saveNow(); L.render(); });
      await wait(1500);
      // r34.2 (A4): offline with a change not yet sent, Sign out says so at once, not "saved in your account" and a 15 s wait.
      await S.ctx.setOffline(true);
      await S.ev(() => { const L = window.__ironlog; L.state.sessions.push({ id: 'so-off', date: '2026-10-08', dayIdx: 0, dayId: L.state.routines[0].days[0].id, dayName: 'Day', routineId: L.state.routines[0].id, notes: '', ex: [{ exId: 'bench', sets: [{ w: 61, r: 8, rir: 1, done: true }] }] }); L.saveNow(); L.ui.tab = 'settings'; L.ui.folds['settings:data'] = true; L.render(); });
      await wait(600);
      const t0 = Date.now(); await S.page.click('#acctPanel [data-act="acctSignOut"]'); await wait(150);
      const off = await S.ev(() => ({ t: (document.getElementById('modal') || {}).innerText || '', on: !!window.__ironlog.acctUser() }));
      ok(/Not in Your Account Yet/.test(off.t) && !/saved in your account/i.test(off.t) && off.on && Date.now() - t0 < 2000, 'offline with a change not sent: Sign Out says "Not in your account yet" at once', off);
      await S.ev(() => { const L = window.__ironlog; if (L.ui.modal) L.ACT.mClose(); L.state.sessions = L.state.sessions.filter(x => x.id !== 'so-off'); L.saveNow(); });
      await S.ctx.setOffline(false); await wait(2500);
      fake.setDeny(true);
      await S.ev(() => { const L = window.__ironlog; L.state.sessions.push({ id: 'so-2', date: '2026-10-09', dayIdx: 0, dayId: L.state.routines[0].days[0].id, dayName: 'Day', routineId: L.state.routines[0].id, notes: '', ex: [{ exId: 'bench', sets: [{ w: 62.5, r: 8, rir: 1, done: true }] }] }); L.saveNow(); L.ui.tab = 'settings'; L.ui.folds['settings:data'] = true; L.render(); document.querySelectorAll('#view details').forEach(d => { d.open = true; }); });
      await wait(800);
      await S.page.click('#acctPanel [data-act="acctSignOut"]'); await wait(100);
      await S.page.click('#modal [data-act="mOk"]'); await wait(2500);
      const un = await S.ev(() => ({ t: document.getElementById('modal').innerText.replace(/\s+/g, ' '), on: !!window.__ironlog.acctUser(), n: window.__ironlog.state.sessions.length }));
      ok(/Not in Your Account Yet/.test(un.t) && /Keep on This Phone and Sign Out/.test(un.t) && un.on && un.n === 2, 'with changes not yet in the account, Sign Out removes nothing and offers to keep them on the phone', un);
      await S.page.click('#modal [data-act="mOk"]'); await wait(1500);
      const kept = await S.ev(() => ({ on: !!window.__ironlog.acctUser(), n: window.__ironlog.state.sessions.map(s => s.id).join(), step: (document.getElementById('obPage') || {}).dataset && document.getElementById('obPage').dataset.step }));
      ok(!kept.on && kept.n === 'so-1,so-2' && kept.step === 'acct', 'keeping them signs out with the whole log on the phone and opens the first page', kept);
      fake.setDeny(false);
      // 3. Signing out with a session in progress and a copy kept: the session carries on, tabs and all.
      await S.page.click('#obPage [data-act="acctOpen"][data-mode="signin"]'); await wait(100);
      await S.page.fill('#modal [data-abind="email"]', 'so@example.com'); await S.page.fill('#modal [data-abind="pw"]', 'a good pass 9');
      await S.page.click('#modal [data-act="acctSubmit"]');
      await S.page.waitForFunction(() => { const L = window.__ironlog; return L.acctUser() && L.cloudState().on && L.cloudState().status === 'synced'; }, null, { timeout: 20000 }).catch(() => {});
      await S.ev(() => { const L = window.__ironlog; if (L.ui.modal) L.ACT.mClose(); L.ACT.startFree(); if (L.ui.modal) L.ACT.mClose(); L.ui.tab = 'settings'; L.ui.folds['settings:data'] = true; L.render(); document.querySelectorAll('#view details').forEach(d => { d.open = true; }); });
      await wait(1200);
      await S.page.click('#acctPanel [data-act="acctSignOut"]'); await wait(100);
      await S.page.click('#modal [data-act="mAlt"]'); await wait(1500);
      const mid = await S.ev(() => ({ out: !window.__ironlog.acctUser(), draft: !!window.__ironlog.state.draft, ob: document.body.classList.contains('obmode'), tabs: getComputedStyle(document.querySelector('.tabs')).display !== 'none', flag: localStorage.getItem('ironlog.v1.signedOut') }));
      ok(mid.out && mid.draft && !mid.ob && mid.tabs && mid.flag === null, 'signed out mid-session with a copy kept: the session and the tabs stay, and it does not end on the first page', mid);
      await settle(S.ctx.close(), 'closing device S');
    }
    // 15. A confirmation link opened in a browser that had signed out: answering "the home-screen app" leaves it on the first page.
    {
      const sess = await (await fetch(fake.base + '/auth/v1/token?grant_type=password', { method: 'POST', headers: { apikey: 'x', 'Content-Type': 'application/json' }, body: JSON.stringify({ email: 'so@example.com', password: 'a good pass 9' }) })).json();
      if (sess.access_token) {
        const D = await device();
        await D.ev(() => { localStorage.setItem('ironlog.v1.signedOut', '1'); localStorage.setItem('ironlog.v1.installLater', '1'); });
        await D.page.goto(APP + 'index.html#access_token=' + sess.access_token + '&expires_at=' + sess.expires_at + '&expires_in=3600&refresh_token=' + sess.refresh_token + '&token_type=bearer&type=signup');
        await D.page.waitForFunction(() => window.__ironlog && window.__ironlog.ui.modal && window.__ironlog.ui.modal.mode === 'where', null, { timeout: 15000 }).catch(() => {});
        await D.page.click('#modal [data-act="acctWhere"][data-v="app"]').catch(() => {}); await wait(800);
        await D.ev(() => { const L = window.__ironlog; if (L.ui.modal) L.ACT.mClose(); L.render(); }); await wait(200);
        const w = await D.ev(() => ({ out: !window.__ironlog.acctUser(), flag: localStorage.getItem('ironlog.v1.signedOut'), step: (document.getElementById('obPage') || { dataset: {} }).dataset.step }));
        ok(w.out && w.flag === '1' && w.step === 'acct', 'a confirmation link in a signed-out browser, answered "the home-screen app": still signed out, still on the first page', w);
        await settle(D.ctx.close(), 'closing device D');
      } else ok(false, 'the stand-in server gave a session for the confirmation-link check', sess);
    }
    await settle(fake.close(), 'closing the stand-in server');
  }

  console.log(fails.length ? `${fails.length} FAILED` : 'ALL PASS');
  await settle(browser.close(), 'closing the browser');
  process.exit(fails.length ? 1 : 0);
})().catch(e => { console.log('FAIL crash', e); process.exit(1); });
