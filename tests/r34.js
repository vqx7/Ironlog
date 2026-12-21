// r34 (V, 2026-10-10): the next sets adjusted from the last one, dashes
// before anything is logged, the weigh-in at setup and on a cadence (and
// bodyweight lifts end to end), Today starting blank for freestyle,
// two-a-days, rest weeks, + Drop, Suggest for the library, the tighter tour.
// Runs on the source and again on dist/ (tests/run.js).
const { open } = require('./h');
const fails = []; const ok = (c, m, x) => { if (!c) { fails.push(m); console.log('FAIL', m, x !== undefined ? JSON.stringify(x) : ''); } else console.log('ok  ', m); };
const wait = ms => new Promise(r => setTimeout(r, ms));
const FILE = 'index.html';
const LB = 0.45359237;

(async () => {
  const { engine } = require('./h');
  const browser = await engine.launch();

  // ---------- 1. Adjusting the next sets ----------
  {
    const P = await open(FILE, { browser, touch: true, clock: '2026-10-10T12:00:00' });
    const ev = (f, a) => P.page.evaluate(f, a);
    // A fresh session of one exercise, with one earlier session for its suggestion.
    const setup = (o) => ev(o => {
      const L = window.__ironlog; const LB = 0.45359237; const s = L.state;
      s.settings.onboarded = true; s.settings.unit = o.kg ? 'kg' : 'lb'; s.settings.autoDone = false; delete s.settings.autoAdj; delete s.settings.gym; s.injuries = [];
      if (o.gym) s.settings.gym = o.gym; if (o.off) s.settings.autoAdj = false; if (o.fill) s.settings.loadFill = 'fill'; else delete s.settings.loadFill;
      const u = v => o.kg ? v : v * LB;
      s.sessions = [{ id: 'h1', date: '2026-10-03', dayIdx: 0, dayId: null, dayName: 'T', routineId: '', notes: '', ex: [{ exId: o.ex, rr: [o.lo, o.hi], sets: [0, 1, 2].map(i => ({ w: u(o.w), r: o.reps ? o.reps[i] : o.r0 || o.lo + 1, rir: 1, done: true })) }] }];
      s.draft = null; L.state = L.normalize(s);
      /* The step these cases were written on, 5 lb or 2.5 kg, set on a bar, machine or cable lift as the Plan editor
         sets it (the default by equipment, 10 lb or 5 kg since r68, is tests/r68.js section 4); Your Gym's and a
         dumbbell rack's steps are left to the app. */
      for (const e of L.state.exercises) if (e.id === o.ex) { if (!o.gym && ['barbell', 'smith', 'machine', 'cable'].includes(e.equip)) e.inc = o.kg ? 2.5 : 5 * LB; else delete e.inc; }
      L.invalidate();
      L.ACT.startFree(); if (L.ui.modal) L.ACT.mClose();
      const d = L.state.draft; const plan = { sets: o.sets || 3, repMin: o.lo, repMax: o.hi, rir: o.rir == null ? 1 : o.rir, rest: 90, inc: o.kg ? 2.5 : 5 * LB };
      const b = L.newBlock(o.ex, plan, o.light ? { light: true } : {}); if (o.light) b.light = true; d.ex.push(b);
      if (o.deload) d.deload = true; if (o.past) d.past = true;
      L.saveNow(); L.ui.tab = 'today'; L.render();
      return { sw: b.sw == null ? null : (o.kg ? b.sw : b.sw / LB) };
    }, o);
    const tick = (si, reps, rir) => ev(async ([si, reps, rir]) => {
      const L = window.__ironlog; const b = L.state.draft.ex[0];
      const inp = document.querySelector(`[data-f="r"][data-b="0"][data-s="${si}"]`); inp.value = String(reps);
      inp.dispatchEvent(new Event('input', { bubbles: true })); inp.dispatchEvent(new Event('change', { bubbles: true }));
      b.sets[si].rir = rir == null ? null : rir;
      document.querySelector(`[data-act="sDone"][data-b="0"][data-s="${si}"]`).click(); await new Promise(r => setTimeout(r, 120));
    }, [si, reps, rir]);
    const read = (kg) => ev(kg => {
      const L = window.__ironlog; const b = L.state.draft.ex[0]; const k = v => v == null ? null : Math.round((kg ? v : v / 0.45359237) * 100) / 100;
      return { adj: b.adj ? { at: b.adj.at, w: k(b.adj.w), from: k(b.adj.from), up: b.adj.up, r: b.adj.r } : null, ph: [...document.querySelectorAll('[data-f="w"][data-b="0"]')].map(i => i.value || i.placeholder), rph: [...document.querySelectorAll('[data-f="r"][data-b="0"]')].map(i => i.value || i.placeholder), line: (document.getElementById('adj-0') || {}).innerText || '', w: b.sets.map(x => k(x.w)) };
    }, kg);

    // Up from rated RIR: 185 x 10 with 4 in reserve on 6 to 10 at RIR 1.
    await setup({ ex: 'bench', w: 185, lo: 6, hi: 10, r0: 8 });
    await tick(0, 10, 4);
    let r = await read();
    ok(r.adj && r.adj.up && r.adj.w === 200 && r.ph[1] === '200' && r.ph[2] === '200', 'a set much easier than planned (185 x 10, 4 in reserve, target 1) moves the next sets up: 200, at most 10%, in 5 lb steps', r);
    ok(/Next sets: 200\slb, up because set 1 had 4 in reserve, against a target of 1\./.test(r.line) && /Keep 185\slb/.test(r.line), 'the line says the new load, why, and offers to keep the old one', r.line);
    ok(r.rph[1] === '8', 'the grey reps under it are what the estimate expects at the new load (8)', r.rph);
    await tick(1, 8, 1);
    r = await read();
    ok(r.w[1] === 200 && r.ph[2] === '200' && r.rph[2] === '8', 'set 2 ticked takes 200; set 3 stays on 200 with set 2\'s reps', r);
    // Untick set 1: the adjustment goes with it.
    await ev(async () => { document.querySelector('[data-act="sDone"][data-b="0"][data-s="0"]').click(); await new Promise(r => setTimeout(r, 100)); });
    r = await read();
    ok(!r.adj, 'unticking the set the adjustment came from removes it', r.adj);
    // The usual order on a phone with auto-mark on: reps typed tick the set,
    // then the effort is picked on the strip. The pick is what adjusts.
    await setup({ ex: 'bench', w: 185, lo: 6, hi: 10, r0: 8 });
    await ev(async () => {
      const L = window.__ironlog; L.state.settings.autoDone = true; L.render();
      const inp = document.querySelector('[data-f="r"][data-b="0"][data-s="0"]'); inp.focus(); inp.value = '10';
      inp.dispatchEvent(new Event('input', { bubbles: true })); inp.dispatchEvent(new Event('change', { bubbles: true })); inp.blur();
      await new Promise(r => setTimeout(r, 150));
    });
    r = await read();
    const auto = await ev(() => window.__ironlog.state.draft.ex[0].sets[0].done);
    ok(auto && !r.adj, 'auto-mark ticks 185 x 10 with no effort rated: 10 is the top of the range, not past it, so nothing moves yet', { auto, adj: r.adj });
    await ev(async () => {
      document.querySelector('.rirb[data-b="0"][data-s="0"]').click(); await new Promise(r => setTimeout(r, 120));
      document.querySelector('[data-act="rirPick"][data-b="0"][data-s="0"][data-v="4"]').click(); await new Promise(r => setTimeout(r, 150));
    });
    r = await read();
    ok(r.adj && r.adj.up && r.adj.w === 200 && r.ph[1] === '200' && /Next sets: 200\slb/.test(r.line), 'then 4 picked on the strip moves the next sets to 200 with the line', r);
    await ev(async () => {
      document.querySelector('.rirb[data-b="0"][data-s="0"]').click(); await new Promise(r => setTimeout(r, 120));
      document.querySelector('[data-act="rirPick"][data-b="0"][data-s="0"][data-v="1"]').click(); await new Promise(r => setTimeout(r, 150));
    });
    r = await read();
    ok(!r.adj && r.ph[1] === '185' && !r.line, 'changing the pick to 1 (as planned) takes it back to 185 and the line goes', r);
    await ev(() => { window.__ironlog.state.settings.autoDone = false; });
    // In RPE the reason is said in RPE (r34.1: it read "had RPE 6 in reserve").
    await ev(() => { window.__ironlog.state.settings.rirScale = 'rpe'; });
    await setup({ ex: 'bench', w: 185, lo: 6, hi: 10, r0: 8 });
    await tick(0, 10, 4);
    r = await read();
    ok(/Next sets: 200\slb, up because set 1 was RPE 6, against a target of RPE 9\./.test(r.line) && !/in reserve/.test(r.line), 'with effort in RPE, the line says "set 1 was RPE 6, against a target of RPE 9"', r.line);
    await ev(() => { delete window.__ironlog.state.settings.rirScale; });

    // Keep: back to 185 for the rest of the session.
    await setup({ ex: 'bench', w: 185, lo: 6, hi: 10, r0: 8 });
    await tick(0, 10, 4);
    await ev(() => document.querySelector('#adj-0 [data-act="adjKeep"]').click()); await wait(80);
    r = await read();
    ok(!r.adj && r.ph[1] === '185' && !r.line, 'Keep puts the next sets back on 185 and removes the line', r);
    await tick(1, 11, 4);
    r = await read();
    ok(!r.adj, 'after Keep, that exercise is not adjusted again this session', r.adj);

    // With "Fill in suggested loads" on, the rows hold the numbers: they change, and Keep puts them back.
    await setup({ ex: 'bench', w: 185, lo: 6, hi: 10, r0: 8, fill: true });
    const filled = await ev(() => window.__ironlog.state.draft.ex[0].sets.map(x => x.w == null ? null : Math.round(x.w / 0.45359237)));
    await tick(0, 10, 4);
    r = await read();
    ok(filled.join() === '185,185,185' && r.w.join() === '185,200,200' && r.ph[1] === '200', 'with suggested loads filled in, the rows still on 185 become 200', { filled, w: r.w });
    await ev(() => document.querySelector('#adj-0 [data-act="adjKeep"]').click()); await wait(80);
    r = await read();
    ok(r.w.join() === '185,185,185' && r.ph[2] === '185', 'and Keep puts them back on 185', r.w);
    // Down: 185 x 4 on 6 to 10 (2 short), effort not rated.
    await setup({ ex: 'bench', w: 185, lo: 6, hi: 10, r0: 8 });
    await tick(0, 4, null);
    r = await read();
    ok(r.adj && !r.adj.up && r.adj.w < 185 && r.adj.w % 5 === 0 && /down because set 1 stopped at 4, under your 6/.test(r.line), 'two or more reps under the range moves the next sets down, in whole steps, and says why', r);
    // Building reps up from under the range (last time 185 x 5, 4, 4 on 6 to 10, so the target is more reps at 185):
    // 4 on set 1, one under last time, is not 2 under what was expected, so nothing moves.
    await setup({ ex: 'bench', w: 185, lo: 6, hi: 10, reps: [5, 4, 4] });
    await tick(0, 4, null);
    r = await read();
    ok(!r.adj, 'a lift building reps up from under the range is left alone: 4 reps where last time was 4 does not move the next sets down', r);
    // Normal fatigue: one rep short of the range changes nothing; neither does a set in the range.
    await setup({ ex: 'bench', w: 185, lo: 6, hi: 10, r0: 8 });
    await tick(0, 8, 1); await tick(1, 6, 0); await tick(2, 5, 0);
    r = await read();
    ok(!r.adj && !r.line, 'a set in the range, then 6, then 5 (one under, normal fatigue): nothing changes', r);
    // Stopped early: 4 reps with 3 in reserve is not too heavy.
    await setup({ ex: 'bench', w: 185, lo: 6, hi: 10, r0: 8 });
    await tick(0, 4, 3);
    r = await read();
    ok(!r.adj, 'a set stopped early (4 reps, 3 in reserve) is not read as too heavy', r.adj);
    // Effort not rated, reps 3 past the top: up.
    await setup({ ex: 'bench', w: 185, lo: 6, hi: 10, r0: 8 });
    await tick(0, 13, null);
    r = await read();
    ok(r.adj && r.adj.up && r.adj.w > 185 && r.adj.w <= 185 * 1.1 + 1e-6, 'with effort not rated, 3 or more reps past the top moves up (at most 10%)', r.adj);
    // r45 (V 2026-10-13): 2 past the top moves up, the same 2 as between sessions; 1 past does not.
    await setup({ ex: 'bench', w: 185, lo: 6, hi: 10, r0: 8 });
    await tick(0, 12, null);
    r = await read();
    ok(r.adj && r.adj.up && r.adj.w > 185 && r.adj.w <= 185 * 1.1 + 1e-6 && r.ph[1] === String(r.adj.w), 'r45: 2 reps past the top (12 on 6 to 10) moves the next sets up', r);
    await setup({ ex: 'bench', w: 185, lo: 6, hi: 10, r0: 8 });
    await tick(0, 11, null);
    r = await read();
    ok(!r.adj && r.ph[1] === '185', 'r45: 1 rep past the top (11 on 6 to 10) changes nothing; the next session adds load', r);
    // A typed load below is never changed.
    await setup({ ex: 'bench', w: 185, lo: 6, hi: 10, r0: 8 });
    await ev(() => { const i = document.querySelector('[data-f="w"][data-b="0"][data-s="2"]'); i.value = '190'; i.dispatchEvent(new Event('input', { bubbles: true })); i.dispatchEvent(new Event('change', { bubbles: true })); });
    await tick(0, 10, 4);
    r = await read();
    ok(r.ph[1] === '200' && r.ph[2] === '190', 'a load typed on a later set is never changed', r.ph);
    // The rack: dumbbells from Your gym.
    await setup({ ex: 'dbLateral', w: 20, lo: 12, hi: 15, r0: 13, gym: { u: 'lb', db: { lo: 5, hi: 50, st: 5, fine: 2.5, fineTo: 25 } } });
    await tick(0, 19, 4);
    r = await read();
    ok(r.adj && [22.5, 25].includes(r.adj.w), 'on a dumbbell rack the new load is a dumbbell the gym has (20 to ' + (r.adj && r.adj.w) + ')', r.adj);
    // Where it stays off.
    const offCases = [['a lighter day', { light: true }], ['a deload', { deload: true }], ['a past workout', { past: true }], ['the setting off', { off: true }]];
    for (const [name, o] of offCases) {
      await setup({ ex: 'bench', w: 185, lo: 6, hi: 10, r0: 8, ...o });
      await tick(0, 10, 4); r = await read();
      ok(!r.adj, `off for ${name}`, r.adj);
    }
    await setup({ ex: 'bench', w: 185, lo: 6, hi: 10, r0: 8 });
    await ev(() => { const L = window.__ironlog; L.state.injuries = [{ id: 'i1', m: 'chest', note: '', date: '2026-10-09' }]; L.render(); });
    await tick(0, 10, 4); r = await read();
    ok(!r.adj, 'off for an injured area', r.adj);
    await ev(() => { window.__ironlog.state.injuries = []; });
    await setup({ ex: 'assistPullup', w: -30, lo: 6, hi: 10, r0: 8 });
    await tick(0, 12, 4); r = await read();
    ok(!r.adj, 'off for an assisted lift', r.adj);
    await setup({ ex: 'bench', w: 185, lo: 6, hi: 10, r0: 8 });
    await ev(() => { const L = window.__ironlog; const b = L.state.draft.ex[0]; b.sets[0].warm = true; L.render(); });
    await tick(0, 15, 5); r = await read();
    ok(!r.adj, 'off for a warm-up', r.adj);
    // It survives a reload, and Finish saves the adjusted loads; the next session reads them.
    await setup({ ex: 'bench', w: 185, lo: 6, hi: 10, r0: 8 });
    await tick(0, 10, 4);
    await P.page.reload(); await P.page.waitForFunction(() => window.__ironlog && window.__libs && window.__libs.chart); await wait(300);
    await ev(() => { const L = window.__ironlog; L.ui.tab = 'today'; L.render(); });
    r = await read();
    ok(r.adj && r.adj.w === 200 && r.ph[1] === '200', 'the adjustment is kept through a reload', r);
    await tick(1, 8, 1); await tick(2, 7, 1);
    const fin = await ev(async () => {
      const L = window.__ironlog; L.state.draft._rampAsked = true; L.state.draft._leftAsked = true; L.ACT.finish(); await new Promise(r => setTimeout(r, 300));
      if (L.ui.modal) L.ACT.mClose();
      const s = L.sortedSessions().pop(); const sets = s.ex[0].sets.map(x => Math.round(x.w / 0.45359237));
      const nx = L.suggest('bench', { sets: 3, repMin: 6, repMax: 10, rir: 1, rest: 90, inc: 5 * 0.45359237 }, {});
      return { sets, nx: Math.round(nx.w / 0.45359237), text: nx.text };
    });
    ok(fin.sets.join() === '185,200,200' && fin.nx === 200, 'Finish saves 185, 200, 200, and the next session works from 200, the load done for most sets', fin);
    // Settings has the switch, with the rule in its tip.
    await ev(() => { const L = window.__ironlog; L.ui.tab = 'settings'; L.ui.folds['settings:timer'] = true; L.render(); document.querySelectorAll('#view details').forEach(d => { d.open = true; }); });
    const sw = await ev(() => { const c = document.querySelector('[data-bind="autoAdj"]'); return c ? { on: c.checked, tip: c.closest('label').querySelector('[data-tip]').dataset.tip } : null; });
    ok(sw && sw.on && /(two or more|2\+) under the range/i.test(sw.tip), 'Settings > Rest Timer and Logging has it on by default, its rule in the tip', sw);
    await P.page.click('[data-bind="autoAdj"]'); await wait(80);
    ok(await ev(() => window.__ironlog.state.settings.autoAdj === false && !window.__ironlog.adjOn()), 'turning it off is saved');
    await P.page.click('[data-bind="autoAdj"]'); await wait(80);
    ok(await ev(() => window.__ironlog.state.settings.autoAdj === undefined), 'on again leaves nothing stored');
    ok(!P.errors.length, 'adjusting: no page errors', P.errors);
    await P.ctx.close();
  }

  // ---------- 2. Nothing logged yet: dashes, not zeros; the library button ----------
  {
    const P = await open(FILE, { browser, touch: true, clock: '2026-10-10T12:00:00' });
    const ev = (f, a) => P.page.evaluate(f, a);
    const zeros = await ev(() => {
      const L = window.__ironlog; L.state.settings.onboarded = true; L.state.settings.hidden = []; L.saveNow(); const out = {};
      for (const t of ['today', 'dash', 'history']) {
        L.ui.tab = t; L.render(); document.querySelectorAll('#view details').forEach(d => { d.open = true; });
        const hits = []; const walk = el => { for (const n of el.childNodes) { if (n.nodeType === 3) { const v = n.textContent.trim(); if (/(^|\s)0(\s|$|%)/.test(v) && !/RIR/.test(v)) hits.push(v); } else if (n.nodeType === 1 && !['OPTION', 'SELECT', 'INPUT', 'TEXTAREA'].includes(n.tagName) && !n.closest('[hidden]')) walk(n); } };
        walk(document.getElementById('view')); out[t] = hits;
      }
      L.ui.tab = 'program'; L.ui.planView = 'program'; L.render(); out.lib = (document.querySelector('.libbtn') || {}).innerText;
      L.ui.tab = 'today'; L.render(); out.ring = (document.querySelector('.ring .rv') || {}).textContent; out.tiles = [...document.querySelectorAll('.tile .tv')].map(x => x.textContent);
      return out;
    });
    ok(!zeros.today.length && !zeros.dash.length && !zeros.history.length, 'before anything is logged, Today, Stats, and History show no bare zeros', zeros);
    ok(zeros.ring === '–' && zeros.tiles.every(x => x === '–'), 'the week ring and At a Glance show a dash', zeros);
    ok(/^Exercise Library\s*›?$/.test((zeros.lib || '').trim()), 'the Exercise Library button has no line under it', zeros.lib);
    const after = await ev(() => {
      const L = window.__ironlog; L.state.sessions = [{ id: 'z1', date: '2026-10-09', dayIdx: 0, dayId: null, dayName: 'T', routineId: '', notes: '', ex: [{ exId: 'bench', rr: [6, 10], sets: [{ w: 60, r: 8, rir: 1, done: true }] }] }];
      L.invalidate(); L.ui.tab = 'today'; L.render(); return { ring: document.querySelector('.ring .rv').textContent, tiles: [...document.querySelectorAll('.tile .tv')].map(x => x.textContent) };
    });
    ok(after.ring !== '–' && after.tiles.every(x => /^\d+$/.test(x)), 'once a session is logged, numbers come back, a real 0 included', after);
    await P.ctx.close();
  }

  // ---------- 3. Weigh-ins and bodyweight lifts ----------
  {
    const P = await open(FILE, { browser, touch: true, clock: '2026-10-10T12:00:00' });
    const ev = (f, a) => P.page.evaluate(f, a);
    // Set up page: an optional bodyweight.
    // On the build the account page comes first; Continue without an account leads to Set up.
    await ev(() => { const L = window.__ironlog; L.render(); const later = document.querySelector('#obPage [data-act="obAcctLater"]'); if (later) later.click(); });
    await wait(150);
    const setupPage = await ev(() => { const f = document.getElementById('obBw'); return f ? f.closest('label').innerText : null; });
    ok(/Bodyweight\s*\(Optional\)/.test(setupPage || ''), 'the Set up page asks for bodyweight, optional', setupPage);
    await P.page.fill('#obBw', '180'); await P.page.dispatchEvent('#obBw', 'change'); await wait(80);
    ok(await ev(() => { const b = window.__ironlog.state.bodyweights; return b.length === 1 && b[0].date === '2026-10-10' && Math.abs(b[0].kg / 0.45359237 - 180) < 0.01; }), 'it is saved as today\'s weigh-in');
    await P.page.fill('#obBw', '181'); await P.page.dispatchEvent('#obBw', 'change'); await wait(80);
    ok(await ev(() => window.__ironlog.state.bodyweights.length === 1 && Math.abs(window.__ironlog.state.bodyweights[0].kg / 0.45359237 - 181) < 0.01), 'typed again, it replaces today\'s rather than adding one');
    // The cadence card on Today.
    const due = await ev(() => {
      const L = window.__ironlog; const LB = 0.45359237; L.state.settings.onboarded = true;
      L.state.sessions = [{ id: 'w1', date: '2026-10-01', dayIdx: 0, dayId: null, dayName: 'T', routineId: '', notes: '', ex: [{ exId: 'bench', rr: [6, 10], sets: [{ w: 60, r: 8, rir: 1, done: true }] }] }];
      const o = {}; const card = () => !!document.getElementById('bwDue');
      L.state.bodyweights = [{ id: 'b1', date: '2026-09-30', kg: 80 }]; L.invalidate(); L.ui.tab = 'today'; L.render(); o.d10 = card();
      L.state.bodyweights = [{ id: 'b1', date: '2026-09-26', kg: 80 }]; L.render(); o.d14 = card(); o.text = (document.getElementById('bwDue') || {}).innerText;
      L.state.settings.bwEvery = 30; L.render(); o.every30 = card();
      L.state.settings.bwEvery = 7; L.state.bodyweights = [{ id: 'b1', date: '2026-10-02', kg: 80 }]; L.render(); o.every7 = card();
      L.state.settings.bwEvery = 0; L.render(); o.off = card();
      // Since r66 (PENDING 372) a bodyweight lift in the routine in use asks too, from the first day; this lifter's routine has none, as the case means.
      for (const r of L.state.routines) for (const d of r.days) d.items = d.items.filter(i => !L.EX(i.exId).bw);
      delete L.state.settings.bwEvery; L.state.bodyweights = []; L.invalidate(); L.render(); o.none = card();
      // r34.2: never weighed in asks only a lifter whose log has bodyweight lifts, where it changes the numbers.
      L.state.sessions[0].ex.push({ exId: 'pushup', rr: [10, 20], sets: [{ w: 0, r: 15, rir: 1, done: true }] }); L.invalidate(); L.render(); o.noneBw = card();
      return o;
    });
    ok(!due.d10 && due.d14 && /Weigh-in due\. Last 176\.4\slb, 14 days ago\./.test(due.text), 'every 2 weeks by default: nothing at 10 days, the card at 14, with the last weigh-in', due);
    ok(!due.every30 && due.every7 && !due.off && !due.none && due.noneBw, 'every month, every week, off; never weighed in, the card only once bodyweight lifts are logged (r34.2)', due);
    await ev(() => { const L = window.__ironlog; L.state.bodyweights = [{ id: 'b1', date: '2026-09-20', kg: 80 }]; L.render(); });
    await P.page.fill('#bwDueVal', '178'); await P.page.click('#bwDue [data-act="addBW"]'); await wait(100);
    const saved = await ev(() => ({ n: window.__ironlog.state.bodyweights.length, last: window.__ironlog.state.bodyweights.find(b => b.date === '2026-10-10'), card: !!document.getElementById('bwDue') }));
    ok(saved.n === 2 && saved.last && Math.abs(saved.last.kg / 0.45359237 - 178) < 0.01 && !saved.card, 'Save logs it for today and the card goes', saved);
    await ev(() => { const L = window.__ironlog; L.state.bodyweights = [{ id: 'b1', date: '2026-09-20', kg: 80 }]; L.render(); });
    await P.page.click('#bwDue [data-act="bwLater"]'); await wait(80);
    ok(await ev(() => !document.getElementById('bwDue') && localStorage.getItem('ironlog.v1.bwSnooze') === '2026-10-12'), 'Later waits 2 days');
    await ev(() => { const L = window.__ironlog; L.ui.tab = 'settings'; L.ui.folds['settings:general'] = true; L.render(); document.querySelectorAll('#view details').forEach(d => { d.open = true; }); });
    await P.page.selectOption('[data-bind="bwEvery"]', '7'); await wait(60);
    ok(await ev(() => window.__ironlog.state.settings.bwEvery === 7), 'Settings > General sets the reminder (every week)');
    await P.page.selectOption('[data-bind="bwEvery"]', '14'); await wait(60);
    ok(await ev(() => window.__ironlog.state.settings.bwEvery === undefined), 'every 2 weeks, the default, stores nothing');
    // Bodyweight lifts: each session at its own weigh-in, PRs at the latest, suggestions at today's.
    const bwl = await ev(() => {
      const L = window.__ironlog; const s = L.state; s.settings.unit = 'kg';
      s.bodyweights = [{ id: 'b1', date: '2026-08-01', kg: 80 }, { id: 'b2', date: '2026-09-15', kg: 84 }];
      const mk = (id, date, exId, w, r) => ({ id, date, dayIdx: 0, dayId: null, dayName: 'T', routineId: '', notes: '', ex: [{ exId, rr: [6, 10], sets: [0, 1, 2].map(() => ({ w, r, rir: 1, done: true })) }] });
      s.sessions = [mk('p1', '2026-08-10', 'pullup', 0, 8), mk('p2', '2026-09-20', 'pullup', 0, 8), mk('c1', '2026-09-20', 'chinup', 5, 8), mk('d1', '2026-09-20', 'dips', 10, 10), mk('u1', '2026-09-20', 'pushup', 0, 20)];
      L.invalidate(); const I = L.IDX(); const o = {};
      o.at = [L.bwAt('2026-08-10'), L.bwAt('2026-09-20'), L.bwAt('2026-07-01')];
      const pts = I.byEx.pullup.map(x => x.pts[0].load); o.loads = pts.map(v => Math.round(v * 10) / 10);
      o.vol = I.sessVol.filter(x => x.id === 'p1' || x.id === 'p2').map(x => Math.round(x.vol));
      o.pr = I.prs.filter(x => x.exId === 'pullup' && x.big).length;
      const P6 = { sets: 3, repMin: 6, repMax: 10, rir: 1, rest: 90, inc: 2.5 };
      o.sg = ['pullup', 'chinup', 'dips', 'pushup'].map(id => { const x = L.suggest(id, P6, {}); return [id, x.w, /NaN|undefined/.test(x.text)]; });
      o.lifted = I.sessVol.filter(x => x.date === '2026-09-20').reduce((a, x) => a + x.vol, 0) > 0;
      return o;
    });
    ok(bwl.at.join() === '80,84,80', 'each session uses the weigh-in on or before its date, and one before the first weigh-in uses the first', bwl.at);
    ok(bwl.loads[0] === bwl.loads[1], 'the same pull-ups read the same before and after a heavier weigh-in: estimates are at the latest weigh-in', bwl.loads);
    ok(bwl.vol[0] < bwl.vol[1], 'weight lifted uses each day\'s weigh-in: the work actually done', bwl.vol);
    // The case a reviewer's lifter met: push-ups unchanged for weeks while the scale went down 8 kg.
    const pu = await ev(() => {
      const L = window.__ironlog; const s = L.state; s.settings.unit = 'kg';
      s.bodyweights = [{ id: 'q1', date: '2026-08-20', kg: 88 }, { id: 'q2', date: '2026-09-10', kg: 84 }, { id: 'q3', date: '2026-09-30', kg: 80 }];
      const d0 = Date.parse('2026-08-24T12:00:00'); s.sessions = Array.from({ length: 14 }, (_, i) => ({ id: 'pu' + i, date: new Date(d0 + i * 3.5 * 864e5).toISOString().slice(0, 10), dayIdx: 0, dayId: null, dayName: 'T', routineId: '', notes: '', ex: [{ exId: 'pushup', rr: [15, 20], sets: [0, 1, 2].map(() => ({ w: 0, r: 18, rir: 2, done: true })) }] }));
      L.invalidate(); const st = L.IDX().exStats.pushup; return { falling: st.falling, moving: st.moving, pct: st.pct, stalled: st.stalled, coach: L.coach().text };
    });
    ok(!pu.falling && !/recovery/i.test(pu.coach), 'unchanged push-ups while the scale goes down 8 kg are not read as strength falling, and the coach does not blame recovery', pu);
    ok(bwl.pr === 0, 'the same 8 pull-ups after a heavier weigh-in are not a PR (judged at the latest weigh-in; the first session is the baseline)', bwl.pr);
    ok(bwl.sg.every(([, w, bad]) => w != null && !bad) && bwl.lifted, 'pull-ups, chin-ups, dips, and push-ups all get a suggestion with no gaps, and count in weight lifted', bwl.sg);
    ok(!P.errors.length, 'weigh-ins: no page errors', P.errors);
    await P.ctx.close();
  }

  // ---------- 4. Today starts blank; two-a-days; rest weeks; + Drop; Suggest for the library ----------
  {
    const P = await open(FILE, { browser, touch: true, clock: '2026-10-10T18:00:00' });
    const ev = (f, a) => P.page.evaluate(f, a);
    await ev(() => { const L = window.__ironlog; const s = L.state; s.settings.onboarded = true; s.settings.unit = 'kg'; s.bodyweights = [{ id: 'b', date: '2026-10-09', kg: 80 }];
      s.sessions = [{ id: 'f0', date: '2026-10-03', dayIdx: 0, dayId: null, dayName: 'Freestyle', routineId: '', free: true, notes: '', ex: [{ exId: 'bench', rr: [8, 12], sets: [0, 1, 2].map(() => ({ w: 60, r: 12, rir: 1, done: true })) }] }];
      // 2.5 kg a step set on the bench, as these cases were written (the default by equipment is 5 kg since r68).
      L.state.exercises.find(e => e.id === 'bench').inc = 2.5;
      L.invalidate(); L.saveNow(); });
    // Freestyle by default.
    await ev(() => { const L = window.__ironlog; L.ui.tab = 'settings'; L.ui.folds['settings:timer'] = true; L.render(); document.querySelectorAll('#view details').forEach(d => { d.open = true; }); });
    await P.page.selectOption('[data-bind="todayStart"]', 'free'); await wait(80);
    const fr = await ev(() => { const L = window.__ironlog; L.ui.tab = 'today'; L.render(); const h = document.querySelector('.hero'); return { set: L.state.settings.todayStart, h2: h.querySelector('h2').textContent, start: !!h.querySelector('[data-act="startFree"].primary'), plan: (() => { L.ACT.startAltOpen({ dataset: { day: '0', free: '1' } }); const t = (document.querySelector('#modal [data-go="startSession"]') || {}).innerText || ''; L.ACT.mClose(); return t.trim(); })(), preview: !!document.querySelector('[data-mkey="session"]') }; });
    ok(fr.set === 'free' && fr.h2 === 'Blank Session' && fr.start && /^Plan: /.test(fr.plan) && !fr.preview, 'Today starts with a blank session: Start Session is freestyle, the plan\'s day is one tap away, no plan preview', fr);
    const fs = await ev(() => { const L = window.__ironlog; document.querySelector('.hero [data-act="startFree"]').click(); if (L.ui.modal) L.ACT.mClose(); const d = L.state.draft; d.ex.push(L.newBlock('bench', { sets: 3, repMin: 8, repMax: 12, rir: 1, rest: 90, inc: 2.5 })); return { free: d.free, sw: d.ex[0].sw, target: d.ex[0].target }; });
    ok(fs.free === true && fs.sw === 62.5 && /62\.5/.test(fs.target), 'a freestyle session still suggests from history: 60 x 12 at the top of 8 to 12 goes to 62.5', fs);
    // In freestyle the week is measured against the lifter's own training, not an unused plan's days.
    const fm = await ev(() => {
      const L = window.__ironlog; L.state.draft = null; const s = L.state;
      const mk = (id, date) => ({ id, date, dayIdx: 0, dayId: null, dayName: 'Freestyle', routineId: '', free: true, notes: '', ex: [{ exId: 'bench', rr: [8, 12], sets: [0, 1, 2].map(() => ({ w: 60, r: 10, rir: 1, done: true })) }] });
      // Three weeks of 2 sessions each, and this week 3 sessions on 2 days (a two-a-day): a history of Freestyle alone, so
      // no plan kept with a week from the routine before (turning Freestyle on keeps the routine with the weeks before it).
      delete s.weekPlans;
      s.sessions = [mk('a', '2026-09-15'), mk('b', '2026-09-17'), mk('c', '2026-09-22'), mk('d', '2026-09-24'), mk('e', '2026-09-29'), mk('f', '2026-10-01'), mk('g', '2026-10-06'), mk('h', '2026-10-08'), mk('i', '2026-10-08')];
      L.invalidate(); L.ui.tab = 'today'; L.ui.hidden; s.settings.hidden = []; L.render(); document.querySelectorAll('#view details').forEach(d => { d.open = true; });
      const wk = document.querySelector('[data-mkey="week"] .sec-s').textContent; const st = L.weekStreak(); const sub = document.querySelector('.hero .muted.small').textContent;
      L.ui.tab = 'dash'; L.render(); const adh = (document.querySelector('#adhLine') || {}).textContent; // V 2026-10-13: adherence moved from the tiles into Consistency
      return { wk, streak: st.weeks, need: st.need, sub, adh };
    });
    ok(fm.wk === '3 sessions' && fm.streak === 4 && fm.need === 1 && /3 sessions, 9 hard sets this week/.test(fm.sub) && /freestyle, no plan to follow/.test(fm.adh), 'freestyle: This week counts sessions (a two-a-day counts twice), the streak is weeks trained in a row, adherence has no plan', fm);
    await ev(() => { const L = window.__ironlog; L.state.draft = null; L.saveNow(); delete L.state.settings.todayStart; L.ui.tab = 'today'; L.render(); });
    ok(await ev(() => document.querySelector('.hero h2').textContent !== 'Blank Session'), 'back on My plan\'s day, Today shows the plan as before');
    // Two-a-days.
    const two = await ev(() => {
      const L = window.__ironlog; const s = L.state; const o = {};
      const mk = (id, t, w, r) => ({ id, date: '2026-10-09', t, dayIdx: 0, dayId: null, dayName: id === 'am' ? 'Morning' : 'Evening', routineId: '', free: true, notes: '', ex: [{ exId: 'bench', rr: [8, 12], sets: [0, 1, 2].map(() => ({ w, r, rir: 1, done: true })) }] });
      // Ids chosen so that ordering by id alone would put the evening first.
      s.sessions.push(mk('am', Date.parse('2026-10-09T07:00:00'), 62.5, 10), mk('a0', Date.parse('2026-10-09T18:30:00'), 62.5, 12));
      L.state = L.normalize(s); L.invalidate();
      o.order = L.sortedSessions().filter(x => x.date === '2026-10-09').map(x => x.id).join();
      const x = L.suggest('bench', { sets: 3, repMin: 8, repMax: 12, rir: 1, rest: 90, inc: 2.5 }, {}); o.last = x.last; o.w = x.w;
      return o;
    });
    ok(two.order === 'am,a0', 'two sessions on one day are ordered by the time they started, not by id', two);
    ok(two.w === 65 && /12, 12, 12|12×3|×12/.test(two.last), 'the next suggestion works from the evening session, the better of the two (62.5 x 12 all sets: 65)', two);
    await ev(() => { const L = window.__ironlog; L.ACT.calDay({ dataset: { date: '2026-10-09' } }); });
    await wait(80);
    const dp = await ev(() => ({ kind: window.__ironlog.ui.modal && window.__ironlog.ui.modal.kind, items: [...document.querySelectorAll('#modal [data-act="wkOpen"]')].map(b => b.innerText.replace(/\s+/g, ' ')) }));
    ok(dp.kind === 'daypick' && dp.items.length === 2 && /Morning/.test(dp.items[0]) && /Evening/.test(dp.items[1]), 'a calendar day with two sessions asks which, in the order done', dp);
    await P.page.click('#modal [data-act="wkOpen"]:nth-of-type(2)').catch(() => P.page.evaluate(() => document.querySelectorAll('#modal [data-act="wkOpen"]')[1].click())); await wait(150);
    ok(await ev(() => window.__ironlog.ui.tab === 'history' && window.__ironlog.ui.histOpen === 'a0' && !window.__ironlog.ui.modal), 'picking one opens it in History');
    const save = await ev(async () => { const L = window.__ironlog; L.ui.tab = 'today'; L.render(); L.ACT.startFree(); if (L.ui.modal) L.ACT.mClose(); const d = L.state.draft; const b = L.newBlock('bench', { sets: 1, repMin: 8, repMax: 12, rir: 1, rest: 90, inc: 2.5 }); d.ex.push(b); b.sets[0].r = 8; b.sets[0].done = true; b.sets[0].w = 65; d._rampAsked = true; d._leftAsked = true; L.ACT.finish(); await new Promise(r => setTimeout(r, 200)); if (L.ui.modal) L.ACT.mClose(); const s = L.state.sessions.find(x => x.date === '2026-10-10'); return s ? { t: s.t > 0 } : null; });
    ok(save && save.t, 'a session saved now keeps when it started, for the order within a day', save);
    // Rest weeks.
    const rest = await ev(() => {
      const L = window.__ironlog; const s = L.state; const o = {};
      const wk = d => ({ id: 'r' + d, date: d, dayIdx: 0, dayId: null, dayName: 'T', routineId: '', free: true, notes: '', ex: [{ exId: 'bench', rr: [8, 12], sets: [0, 1, 2].map(() => ({ w: 60, r: 10, rir: 1, done: true })) }] });
      // From 24 August, so the week the average reaches past the rest week for is not the log's first, which the averages leave out since r54.
      s.sessions = ['2026-08-24', '2026-08-31', '2026-09-07', '2026-09-14', '2026-09-28', '2026-10-05'].map(wk);
      L.invalidate();
      const a0 = L.avgWeeks(4); o.missedBefore = a0._missed; o.weeksBefore = a0._weeks;
      s.settings.restWeeks = ['2026-09-21']; L.state = L.normalize(s); L.invalidate();
      const a1 = L.avgWeeks(4); o.missedAfter = a1._missed; o.weeksAfter = a1._weeks;
      o.coach = L.coach().text;
      s.settings.restWeeks = ['2026-10-05']; L.state = L.normalize(s); L.invalidate(); o.coachNow = L.coach().text;
      return o;
    });
    ok(rest.missedBefore === 1 && rest.missedAfter === 0 && rest.weeksAfter === 4, 'a week off counts as missed until it is marked a rest week; then the average reaches past it', rest);
    ok(/Rest week\. Nothing to hit this week\./.test(rest.coachNow), 'during a rest week the coach says so', rest.coachNow);
    // Since 2.83 a rest is set in Take a Break, from any day for any length (V, 2026-12-07); a week of it is a rest week.
    await ev(() => { const L = window.__ironlog; delete L.state.breaks; L.invalidate(); L.saveNow(); L.ui.tab = 'today'; L.render(); });
    await P.page.click('#view [data-act="brkOpen"]'); await wait(80);
    await P.page.click('#modal [data-act="brkKind"][data-k="rest"]'); await wait(40);
    await P.page.click('#modal [data-act="brkDay"][data-d="2026-10-05"]'); await wait(40);
    await P.page.click('#modal [data-act="brkLen"][data-n="7"]'); await wait(40);
    const go = await ev(() => document.querySelector('#modal [data-act="brkGo"]').innerText.trim());
    ok(go === 'Start 7-Day Rest', 'Take a Break > Rest, this week from Monday: Start 7-Day Rest', go);
    await P.page.click('#modal [data-act="brkGo"]'); await wait(100);
    ok(await ev(() => JSON.stringify(window.__ironlog.state.breaks) === '[{"id":"2026-10-05","k":"rest","from":"2026-10-05","to":"2026-10-11"}]' && window.__ironlog.isRestWeek('2026-10-05') && /^Rest/.test(document.querySelector('.hero .kpill').textContent)), 'set: saved, a rest week, and the Today card says rest');
    await ev(() => window.__ironlog.ACT.undo()); await wait(200);
    ok(await ev(() => window.__ironlog.state.breaks === undefined), 'Undo takes it back');
    // + Drop.
    const drop = await ev(async () => {
      const L = window.__ironlog; L.ACT.startFree(); if (L.ui.modal) L.ACT.mClose(); const d = L.state.draft; d.ex.push(L.newBlock('bench', { sets: 2, repMin: 8, repMax: 12, rir: 1, rest: 90, inc: 2.5 })); L.render();
      const before = !!document.querySelector('[data-act="dropAdd"][data-b="0"]');
      const i = document.querySelector('[data-f="r"][data-b="0"][data-s="0"]'); i.value = '10'; i.dispatchEvent(new Event('input', { bubbles: true })); i.dispatchEvent(new Event('change', { bubbles: true }));
      document.querySelector('[data-act="sDone"][data-b="0"][data-s="0"]').click(); await new Promise(r => setTimeout(r, 100)); L.render();
      const btn = document.querySelector('.row [data-act="dropAdd"][data-b="0"]'); const after = !!btn; if (btn) btn.click(); await new Promise(r => setTimeout(r, 100));
      // Since r66 (PENDING 375) the drop set goes straight under the set it drops from, not after the sets still to do.
      const b = L.state.draft.ex[0]; const last = b.sets[1];
      return { before, after, drop: last.drop, w: last.w, base: b.sets[0].w };
    });
    ok(!drop.before && drop.after && drop.drop && drop.w === drop.base - Math.ceil(drop.base * 0.25 / 2.5 - 1e-6) * 2.5, '+ Drop shows beside + Set once a set is done, and adds a drop set at about 75% in whole 2.5 kg steps (' + drop.base + ' to ' + drop.w + ')', drop);
    await ev(() => { const L = window.__ironlog; L.state.draft = null; L.saveNow(); });
    // Suggest for the library.
    const sug = await ev(async () => {
      const L = window.__ironlog; L.state.exercises.push({ id: 'cx1', name: 'Landmine Squat Press', primary: 'quads', secondary: ['frontDelts', 'glutes'], equip: 'landmine', bw: false, rare: false, perSide: false, note: '', custom: true, archived: false });
      L.state = L.normalize(L.state); L.saveNow();
      const e = L.state.exercises.find(x => x.id === 'cx1'); L.openModal({ kind: 'exEdit', e: JSON.parse(JSON.stringify(e)), isNew: false }); await new Promise(r => setTimeout(r, 60));
      const has = !!document.querySelector('#modal [data-act="exSuggest"]'); L.ACT.exSuggest(); await new Promise(r => setTimeout(r, 60));
      const m = L.ui.modal; const lib = L.state.exercises.filter(x => x.id === 'cx1').length;
      L.ACT.mClose();
      L.openModal({ kind: 'exEdit', e: JSON.parse(JSON.stringify(L.state.exercises.find(x => x.id === 'bench'))), isNew: false }); await new Promise(r => setTimeout(r, 60));
      const builtIn = !!document.querySelector('#modal [data-act="exSuggest"]'); L.ACT.mClose();
      return { has, kind: m && m.kind, cat: m && m.cat, msg: m && m.msg, lib, builtIn };
    });
    ok(sug.has && sug.kind === 'feedback' && sug.cat === 'idea' && /Add to the library: Landmine Squat Press\. Main muscle: Quads; also Front Delts and Glutes\. Equipment: Landmine\./.test(sug.msg) && !sug.builtIn, 'your own exercise has Suggest for the Library, which opens a suggestion to the owner with its details; library exercises do not', sug);
    ok(!P.errors.length, 'Today, two-a-days, rest weeks, drops: no page errors', P.errors);
    await P.ctx.close();
  }

  // ---------- 5. Supersets, end to end ----------
  {
    const P = await open(FILE, { browser, touch: true, clock: '2026-10-10T12:00:00' });
    const ev = (f, a) => P.page.evaluate(f, a);
    const r = await ev(async () => {
      const L = window.__ironlog; const LB = 0.45359237; const s = L.state; const wait = ms => new Promise(r => setTimeout(r, ms));
      s.settings.onboarded = true; s.settings.unit = 'lb'; s.settings.autoDone = false; s.settings.timerMode = 'auto'; s.injuries = [];
      const set3 = (w, r) => [0, 1, 2].map(() => ({ w: w * LB, r, rir: 1, done: true }));
      s.sessions = [{ id: 'h1', date: '2026-10-03', dayIdx: 0, dayId: null, dayName: 'T', routineId: '', notes: '', ex: [{ exId: 'bench', rr: [6, 10], sets: set3(185, 8) }, { exId: 'bbRow', rr: [6, 10], sets: set3(155, 8) }, { exId: 'dbCurl', rr: [10, 15], sets: set3(30, 12) }] }];
      s.draft = null; L.state = L.normalize(s);
      // 5 lb a step set on the bar lifts, as written (the default by equipment is 10 lb since r68).
      for (const e of L.state.exercises) if (e.id === 'bench' || e.id === 'bbRow') e.inc = 5 * LB;
      L.invalidate();
      L.ACT.startFree(); if (L.ui.modal) L.ACT.mClose();
      const d = L.state.draft;
      for (const [id, lo, hi] of [['bench', 6, 10], ['bbRow', 6, 10], ['dbCurl', 10, 15]]) d.ex.push(L.newBlock(id, { sets: 3, repMin: lo, repMax: hi, rir: 1, rest: 120, inc: 5 * LB }, {}));
      L.saveNow(); L.ui.tab = 'today'; L.render();
      // Two taps: the exercise's ⋯, then Superset with the next one.
      L.ACT.bMenu({ dataset: { b: '0' } }); await wait(60);
      const op = [...document.querySelectorAll('#modal [data-act="bMenuDo"]')].find(b => /^Superset with Barbell Row/.test(b.innerText));
      const offered = !!op; if (op) op.click(); await wait(80);
      const tags = L.state.draft.ex.map(b => b.plan.ss || null);
      const line = (document.getElementById('blk-0') || {}).innerText || '';
      // Minutes: no rest between partners.
      const mins = L.dayMinutes({ items: L.state.draft.ex.map(b => ({ exId: b.exId, ...b.plan })) });
      const minsApart = L.dayMinutes({ items: L.state.draft.ex.map(b => ({ exId: b.exId, ...b.plan, ss: null })) });
      const tick = async (bi, si, reps) => { const i = document.querySelector(`[data-f="r"][data-b="${bi}"][data-s="${si}"]`); i.value = String(reps); i.dispatchEvent(new Event('input', { bubbles: true })); i.dispatchEvent(new Event('change', { bubbles: true })); L.state.draft.ex[bi].sets[si].rir = 1; document.querySelector(`[data-act="sDone"][data-b="${bi}"][data-s="${si}"]`).click(); await wait(100); };
      const timerOn = () => !document.getElementById('timer').hidden;
      await tick(0, 0, 8); const afterFirst = timerOn();
      await tick(1, 0, 8); const afterPair = timerOn();
      L.ACT.tStop(); await wait(40);
      // A set far easier than planned in a superset still moves its own next sets.
      const i2 = document.querySelector('[data-f="r"][data-b="0"][data-s="1"]'); i2.value = '10'; i2.dispatchEvent(new Event('input', { bubbles: true })); i2.dispatchEvent(new Event('change', { bubbles: true }));
      L.state.draft.ex[0].sets[1].rir = 4; document.querySelector('[data-act="sDone"][data-b="0"][data-s="1"]').click(); await wait(100);
      const adj = L.state.draft.ex[0].adj ? Math.round(L.state.draft.ex[0].adj.w / LB) : null; const rowAdj = L.state.draft.ex[1].adj;
      // Unlinking from the same menu.
      L.ACT.bMenu({ dataset: { b: '0' } }); await wait(60);
      const un = [...document.querySelectorAll('#modal [data-act="bMenuDo"]')].find(b => /^Unlink Superset/.test(b.innerText)); const unOffered = !!un;
      if (L.ui.modal) L.ACT.mClose();
      // Through a reload the pair is still a superset.
      L.saveNow();
      return { offered, tags, line, mins, minsApart, afterFirst, afterPair, adj, rowAdj, unOffered };
    });
    ok(r.offered && r.tags[0] && r.tags[0] === r.tags[1] && !r.tags[2], 'a superset in two taps: the exercise\'s ⋯, then Superset with Barbell Row; only the pair is linked', r);
    ok(/Superset with Barbell Row; rest after the pair\./.test(r.line), 'the exercise says who it is paired with and when to rest', r.line.slice(0, 200));
    ok(r.mins < r.minsApart, 'session minutes leave out the rest between partners', { mins: r.mins, apart: r.minsApart });
    ok(!r.afterFirst && r.afterPair, 'no rest after the first exercise of the pair; the rest timer starts after its partner', r);
    ok(r.adj === 200 && !r.rowAdj, 'adjusting works inside a superset, on that exercise alone (bench to 200, the row untouched)', { adj: r.adj, row: r.rowAdj });
    ok(r.unOffered, 'the same menu offers Unlink superset', r);
    await P.page.reload(); await P.page.waitForFunction(() => window.__ironlog);
    const kept = await ev(() => window.__ironlog.state.draft.ex.map(b => b.plan.ss || null));
    ok(kept[0] && kept[0] === kept[1] && !kept[2], 'the superset is kept through a reload', kept);
    // Plan: Superset with next on a routine day.
    const plan = await ev(() => {
      const L = window.__ironlog; L.state.draft = null; L.saveNow(); L.ui.tab = 'program'; L.render();
      const R = L.activeRoutine(); const day = R.days.find(d => d.items.length >= 2 && !d.items[0].ss && !d.items[1].ss); const it = day.items[0];
      document.querySelectorAll('#view details').forEach(x => x.open = true);
      const open = document.querySelector(`[data-act="toggleItem"][data-uid="${it.uid}"]`); if (open) open.click();
      const b = document.querySelector(`[data-act="ssToggle"][data-uid="${it.uid}"]`); const label = b ? b.textContent.trim() : ''; if (b) b.click();
      const R2 = L.activeRoutine(); const d2 = R2.days.find(d => d.id === day.id);
      return { label, linked: !!d2.items[0].ss && d2.items[0].ss === d2.items[1].ss, third: d2.items[2] ? d2.items[2].ss || null : null };
    });
    ok(plan.label === 'Superset with Next' && plan.linked && !plan.third, 'Plan: an exercise\'s Superset with next links it to the one below', plan);
    ok(!P.errors.length, 'supersets: no page errors', P.errors);
    await P.ctx.close();
  }

  // ---------- 6. Less text: the number and the action on screen, the reasons behind an i ----------
  {
    const P = await open(FILE, { browser, touch: true, realStarter: true, clock: '2026-10-10T12:00:00' });
    const ev = (f, a) => P.page.evaluate(f, a);
    const t = await ev(async () => {
      const L = window.__ironlog; const s = L.state; s.settings.onboarded = true; s.settings.unit = 'lb'; s.settings.hidden = [];
      L.state = L.normalize(s); L.invalidate(); L.makeDemo(); L.invalidate();
      L.ui.tab = 'dash'; L.render(); document.querySelectorAll('#view details').forEach(d => d.open = true);
      await new Promise(r => setTimeout(r, 300));
      const view = document.getElementById('view');
      const txt = view.innerText;
      const head = (view.querySelector('.headline') || {}).innerText || '';
      const headTip = !!view.querySelector('.headline .tipi');
      // The weeks it uses: named short on the line since r69, in full in its i (V, 2026-11-03).
      // Since 2.90 the radar's weeks are its chip, in full on the bars' line under it; its legend names the ring.
      const on = view.querySelector('#sec-volume [data-act="regionWk"].on');
      // Since 2.94 the line names the average and how many weeks, the weeks themselves in its i (item 170 b).
      const ap = view.querySelector('#avgLine'), ai = ap && ap.querySelector('.tipi');
      const radarLine = ap ? `${ap.textContent.replace(/\s+/g, ' ').trim().replace(/\s*i$/, '')}. ${ai ? ai.dataset.tip : ''}` : null;
      const rc = window.Chart && window.Chart.getChart(document.getElementById('chRadar'));
      const radar = { chip: on ? on.textContent : null, line: radarLine || null };
      const radarTip = !!rc && rc.data.datasets.some(d => d.label === 'Minimum (100%)');
      const et = [...view.querySelectorAll('table.t')].find(tb => [...tb.querySelectorAll('th')].some(th => /best estimate/i.test(th.innerText)));
      const e1 = et ? [...et.querySelectorAll('tr')].slice(1).map(tr => tr.lastElementChild.innerText.trim()) : [];
      L.ui.tab = 'settings'; L.render(); document.querySelectorAll('#view details').forEach(d => d.open = true);
      const set = document.getElementById('view').innerText;
      const co = L.coach();
      return { txt, head, headTip, radar, radarTip, e1, set, co };
    });
    ok(!/\b1 hard sets\b/.test(t.txt) && !/hard sets a week on average, target [\d-]+, this week [\d.]+ so far/.test(t.txt), 'Muscles reads as one short line per muscle ("1 hard set", no "so far" clause)', t.txt.match(/.{0,40}a week on average.{0,60}/));
    ok(!/Rising: hold this volume\./.test(t.txt) && (t.txt.match(/keep the sets/gi) || []).length <= 1, 'strength return on volume says "keep the sets" once, not on every rising row', (t.txt.match(/Rising[^\n]*/g) || []).slice(0, 3));
    ok((t.txt.match(/Same stretch:/g) || []).length <= 1, 'size check states the stretch, waist, and bodyweight once above the rows', (t.txt.match(/Same stretch:/g) || []).length);
    ok(t.radar && /^\d wk$/.test(t.radar.chip || '') && /^Hard sets a week, \d+-week average\. (Your last \d+ full weeks|The )/.test(t.radar.line || '') && t.radarTip && !/Hard sets per region against/.test(t.txt), 'the radar says which weeks it uses (its chip, in full on the line under it); its legend says how to read the ring', t.radar);
    ok(t.head.length < 140 && t.headTip && !/likely/.test(t.head), 'a lift\'s headline is one short line, with the rate and ranges behind an i', t.head);
    ok(t.e1.length > 0 && t.e1.every(x => /^\d+$/.test(x)), 'estimates show whole pounds (no "293.8" next to "294")', t.e1.slice(0, 8));
    ok(/Reps in Reserve \(RIR\): reps you could still have done\. RIR 3 or less is a hard set\./.test(t.set) && !/Also in the menu at the top right/.test(t.set) && !/Nothing stops being tracked/.test(t.set), 'Settings: RIR said in one line; the Layout and Help filler gone', t.set.match(/RIR, reps in reserve[^\n]*/));
    ok(t.co.text.length <= 120 && !/ against a target of /.test(t.co.text), 'the coach is one short line with its reason behind Why', t.co.text);
    ok(!P.errors.length, 'less text: no page errors', P.errors);
    await P.ctx.close();
  }

  // ---------- 7. r34.1: "Day 2", and Recently deleted that can be cleared ----------
  {
    const R0 = await (async () => {
      const P0 = await open(FILE, { browser, realStarter: true, clock: '2026-10-10T12:00:00' });
      const t = await P0.page.evaluate(() => { const L = window.__ironlog; const r = L.routineFromTemplate('ppl6'); return r || L.routineFromTemplate(L.TEMPLATES[0].key); });
      await P0.ctx.close(); return t;
    })();
    // An older save with ready-made routines in Recently deleted, as earlier builds left them, and one changed routine.
    const changed = JSON.parse(JSON.stringify(R0)); changed.id = 'chg1'; changed.name = 'My PPL';
    const st = await (async () => {
      const P0 = await open(FILE, { browser, clock: '2026-10-10T12:00:00' });
      const s = await P0.page.evaluate(([r, c]) => { const L = window.__ironlog; const s = L.state; s.settings.onboarded = true; s.trash = [{ id: r.id, kind: 'routine', date: '2026-10-01', data: r }, { id: c.id, kind: 'routine', date: '2026-10-02', data: c }]; return JSON.parse(JSON.stringify(s)); }, [R0, changed]);
      await P0.ctx.close(); return s;
    })();
    const P = await open(FILE, { browser, touch: true, clock: '2026-10-10T12:00:00', state: st, stateOnce: false });
    const ev = (f, a) => P.page.evaluate(f, a);
    const boot = await ev(() => window.__ironlog.state.trash.map(t => t.data.name));
    ok(boot.length === 1 && boot[0] === 'My PPL', 'on start, ready-made routines left unchanged in Recently Deleted are cleared; a changed one stays', boot);
    const r = await ev(async () => {
      const L = window.__ironlog; const wait = ms => new Promise(r => setTimeout(r, ms));
      // Day 1, not Day 1 of 7.
      L.ui.tab = 'today'; L.render(); const eyebrow = (document.querySelector('.hero .kick, .hero .eyebrow, .hero p') || {}).innerText || document.querySelector('.hero').innerText.split('\n')[0];
      // Deleting a ready-made routine unchanged keeps nothing in the trash; a changed one is kept.
      const tpl = L.routineFromTemplate(L.TEMPLATES.find(t => t.key !== 'legacy').key); L.state.routines.push(tpl); L.state.routines.push({ ...JSON.parse(JSON.stringify(tpl)), id: 'mine2', name: 'Mine' }); L.state = L.normalize(L.state); L.saveNow();
      const plainYes = L.plainTemplate(tpl), plainNo = L.plainTemplate(L.state.routines.find(x => x.id === 'mine2'));
      L.ui.tab = 'program'; L.ui.bRoutine = tpl.id; L.render(); L.ACT.rDel(); await wait(40); const msg1 = (document.querySelector('#modal') || {}).innerText || ''; document.querySelector('#modal [data-act="mOk"]').click(); await wait(60);
      L.ui.bRoutine = 'mine2'; L.render(); L.ACT.rDel(); await wait(40); const msg2 = (document.querySelector('#modal') || {}).innerText || ''; document.querySelector('#modal [data-act="mOk"]').click(); await wait(60);
      const afterDel = L.state.trash.map(t => t.data.name);
      // Delete one for good from History, with Undo.
      L.ui.tab = 'history'; L.render(); document.querySelectorAll('#view details').forEach(d => d.open = true);
      const xs = document.querySelectorAll('[data-act="trashDel"]').length; const all = !!document.querySelector('[data-act="trashEmpty"]');
      document.querySelector('[data-act="trashDel"]').click(); await wait(60);
      const afterOne = L.state.trash.length; const undoBtn = document.querySelector('#toast [data-act="undo"]'); if (undoBtn) undoBtn.click(); await wait(80);
      const afterUndo = L.state.trash.length;
      // Delete all asks first, then clears.
      L.render(); document.querySelectorAll('#view details').forEach(d => d.open = true);
      document.querySelector('[data-act="trashEmpty"]').click(); await wait(40); const asked = L.ui.modal && L.ui.modal.kind === 'confirm';
      document.querySelector('#modal [data-act="mOk"]').click(); await wait(60);
      const emptied = L.state.trash.length; const section = !!document.querySelector('[data-sk="history:trash"]');
      return { eyebrow, plainYes, plainNo, msg1, msg2, afterDel, xs, all, afterOne, afterUndo, asked, emptied, section };
    });
    ok(/Day \d/i.test(r.eyebrow) && !/ of \d/i.test(r.eyebrow), 'the Today card says "Day 1", not "Day 1 of 7"', r.eyebrow);
    ok(r.plainYes && !r.plainNo, 'a ready-made routine is told apart from one renamed or changed', r);
    ok(/New from a Template/.test(r.msg1) && /Recently Deleted/.test(r.msg2), 'deleting says the truth: a ready-made one can be added again; a changed one waits in Recently Deleted', { m1: r.msg1.slice(0, 160), m2: r.msg2.slice(0, 160) });
    ok(r.afterDel.length === 2 && r.afterDel[0] === 'Mine' && r.afterDel[1] === 'My PPL', 'only the changed routine goes to Recently Deleted', r.afterDel);
    ok(r.xs === 2 && r.all, 'each item has a delete-for-good ✕, and there is Delete all for good', r);
    ok(r.afterOne === 1 && r.afterUndo === 2, 'one item deleted for good, and Undo brings it back', r);
    ok(r.asked && r.emptied === 0 && !r.section, 'Delete all for good asks first, then the section goes', r);
    ok(!P.errors.length, 'Recently Deleted: no page errors', P.errors);
    await P.ctx.close();
  }

  console.log(fails.length ? `${fails.length} FAILED` : 'ALL PASS');
  await browser.close().catch(() => {});
  process.exit(fails.length ? 1 : 0);
})().catch(e => { console.log('FAIL crash', e); process.exit(1); });
