// r70 (PENDING.md's tracker, rows NEW-51 and 379 to 384, 364 b-1, 364 b-2, 172 b and AUD-70), each written as
// what a lifter expects and run first on r69 (`node tests/r70.js baselines/r69.html`), where each section fails:
//   1  NEW-51: Finish saves, with each lift of a blank session, the sets of the day nearest to what was done (none in
//      Freestyle), so two blank one-set sessions in a row never make a 3-set lift a 1-set one; each session is read
//      by what was saved with it, so a plan raised or Freestyle turned off later rereads nothing (R70-1, R70-2, R70-5);
//      only days that plan it in the session's rep range count, all days when none does (R70-6).
//   2  381: a new install shows Plan's Schedule (cycle or fixed weekdays); a phone whose layout hides it keeps it hidden.
//   3  382 (not built, so a guard): homeFolded, dashFolded and tidyV keep their place in the settings, since a phone on
//      r69 and one on r70 must order settings alike or they rewrite them back and forth (tests/mixed.js; 339 n).
//   4  364 b-2: Today's Lifts moving names the lifts Stats and the coach call rising, in their order, three at most,
//      each line built from the lift's own sessions (lighter ones out) and rising, each set the latest session's
//      heaviest; a tap opens the lift on Stats; no rising lift, no section and no chip; first on a phone's saved order.
//   5  364 b-1 held back by V (NEW-60, 2026-11-03: "Keep r69's timer for now"): the rest timer, as a bar and as the
//      compact pill, is r69's, read beside r69's page. Fails on b538c13 (the ring in the top bar); passes on r69.
//   6  379: each lift on Today's Workout preview names its best: the set behind a compound lift's best estimate, else its
//      heaviest set, with its date, the same set and date Stats' All-time bests names for it.
//   7  380: Add an old best, from All-time bests: a date, the lift, its one set, Finish; saved as a past workout of one
//      set on that date, shown in All-time bests; as the lift's only history the next load starts from it, and with
//      recent sessions they lead.
//   8  172 b: a session card's muscle is one tap to the muscles worked on the body, its tap area 44 px.
//   9  AUD-70 (b) and (c): Settings > Layout lists every section a lifter can hide, each drawn on its tab when shown,
//      and every other section is a tab's core one; an old single set pasted into Import ("2024-03-01", "Bench 315x1")
//      is saved on its date and shown in All-time bests. On r69 (b) fails only for Lifts moving, new in r70; (c) passes.
//  10  384: a group of three (a tri-set) is one box and the rest starts only after a set of its third lift. A guard:
//      it passes on r69.
//  11  NEW-56 and NEW-58, run first on 9d6c82c (r70 before them), where both fail: with the rest ring in the top bar,
//      a finger holding an exercise mid-screen leaves the page still (it scrolled 391 px) and one just above the tab
//      bar scrolls it, as before the ring (with the compact pill, its top is the edge: a guard, passing there); and on
//      a phone with a notch (47 px of status bar, which put 9d6c82c's ring at 47) a tick's effort strip stays below the header (it went
//      to -71 px, under it). NEW-57 (each handle 44 px beside the
//      muscle's button) is tests/r29.js's handle check.
// R70_ONLY=1,2 runs some sections.
const { open } = require('./h');
const fails = [];
const ok = (c, m, x) => { if (!c) { fails.push(m); console.log('FAIL', m, x !== undefined ? JSON.stringify(x).slice(0, 1500) : ''); } else console.log('ok  ', m); return !!c; };
const FILE = process.argv[2] || 'index.html';
const ONLY = process.env.R70_ONLY ? process.env.R70_ONLY.split(',') : null;
const run = n => !ONLY || ONLY.includes(String(n));
const LB = 0.45359237;
const lb = kg => Math.round((kg / LB) * 10) / 10;
const add = (d, n) => { const t = new Date(d + 'T12:00:00Z'); t.setUTCDate(t.getUTCDate() + n); return t.toISOString().slice(0, 10); };
const TODAY = '2026-11-03';
// A session of one lift: sets as [load lb, reps, RIR]; on the routine's day (with the plan's sets recorded, ps) or blank.
const ses = (id, date, exId, sets, o = {}) => Object.assign({ id, date, dayIdx: 0, dayId: o.day ? 'Db' : null, dayName: o.day ? 'Chest' : 'Session', routineId: o.day ? 'Rb' : '', free: !o.day, notes: '', ex: [{ exId, rr: [6, 10], sets: sets.map(([w, r, rir]) => ({ w: w * LB, r, rir, warm: false, drop: false })), ...(o.ps ? { ps: o.ps } : {}) }] }, o.x || {});
const plan = n => ({ sets: n, repMin: 6, repMax: 10, rir: 2, rest: 150 });
const routine = n => ({ id: 'Rb', name: 'Chest', schedule: 'weekly', days: [{ id: 'Db', name: 'Chest', wd: [2], items: [{ uid: 'u1', exId: 'bench', ...plan(n), ss: null }] }] });

(async () => {
  const P = await open(FILE, { clock: TODAY + 'T10:00:00' });
  const ev = (f, a) => P.page.evaluate(f, a);
  // The log replaced whole, read afresh; o.routine null for a lifter with no routine.
  const log = (sessions, o = {}) => ev(([sessions, R, free]) => {
    const L = window.__ironlog; const S = L.state;
    S.settings.onboarded = true; S.settings.unit = 'lb'; S.settings.autoDone = false; S.settings.todayStart = free ? 'free' : 'plan';
    S.injuries = []; S.draft = null; S.deloadWeek = null; S.bodyweights = [];
    S.routines = [R]; S.activeRoutineId = R.id;
    S.sessions = sessions; L.state = L.normalize(S); L.invalidate(); L.saveNow();
  }, [sessions, o.routine || routine(3), !!o.free]);
  // Each of bench's sessions as read (its sets and whether it was short), and the next target.
  const read = n => ev(pl => {
    const L = window.__ironlog; const xs = L.IDX().byEx.bench || [];
    const g = L.suggest('bench', pl, {});
    return { short: xs.map(x => x.short || 'full'), w: g.w, text: g.text };
  }, plan(n));
  const D = i => add('2026-10-06', i * 7);
  const three = (i, w) => ses('s' + i, D(i), 'bench', [[w, 8, 2], [w, 8, 2], [w, 8, 2]], { day: 1, ps: 3 });
  const base = [three(0, 205), three(1, 215), three(2, 225)];

  if (run(1)) {
    // (a) Finish, by taps, on a blank session: the fewest sets the routine in use plans for the lift is saved with it
    // (bench planned at 5 one day and 3 another: 3); in Freestyle nothing is saved, so the lifter's own sets lead.
    const two = { id: 'Rb', name: 'Two days', schedule: 'weekly', days: [{ id: 'Da', name: 'A', wd: [1], items: [{ uid: 'a1', exId: 'bench', ...plan(5), ss: null }] }, { id: 'Db', name: 'B', wd: [4], items: [{ uid: 'b1', exId: 'bench', ...plan(3), ss: null }] }] };
    const finishBlank = async free => {
      const F = await open(FILE, { clock: TODAY + 'T18:00:00' });
      const pg = F.page; const wait = ms => new Promise(r => setTimeout(r, ms));
      await pg.evaluate(([R, free]) => { const L = window.__ironlog; const S = L.state; S.settings.onboarded = true; S.settings.unit = 'lb'; S.settings.autoDone = false; S.settings.todayStart = free ? 'free' : 'plan'; S.routines = [R]; S.activeRoutineId = R.id; S.sessions = []; L.state = L.normalize(S); L.invalidate(); L.saveNow(); L.ui.tab = 'today'; L.render(); }, [two, free]);
      if (free) await pg.click('#view [data-act="startFree"], #view [data-act="startSession"]').catch(() => {});
      else { await pg.click('#view [data-act="startAltOpen"]'); await wait(200); await pg.click('#modal [data-act="altGo"][data-go="startFree"]'); }
      await wait(300);
      if ((await pg.evaluate(() => { const m = window.__ironlog.ui.modal; return m && m.kind; })) !== 'picker') await pg.click('#view [data-act="pickSession"]');
      await wait(200); await pg.fill('#pickQ', 'bench press'); await wait(200); await pg.click('#modal [data-act="pickDo"][data-ex="bench"]'); await wait(300);
      await pg.evaluate(() => { const L = window.__ironlog; if (L.ui.modal) L.ACT.mClose(); }); await wait(100);
      const sel = (f, k) => `#view input[data-f="${f}"][data-b="0"][data-s="${k}"]`;
      await pg.fill(sel('w', 0), '255'); await pg.dispatchEvent(sel('w', 0), 'change'); await pg.fill(sel('r', 0), '4'); await pg.dispatchEvent(sel('r', 0), 'change');
      await pg.click('#view [data-act="sDone"][data-b="0"][data-s="0"]'); await wait(250);
      await pg.click('#view [data-act="finish"]'); await wait(400);
      // Finish asks about the rows left; skipping them saves the one set.
      for (const a of ['skip', 'mOk']) { const b = await pg.$(`#modal [data-act="${a}"], #modal .btn.primary`); if (b) { await b.click(); await wait(300); break; } }
      const got = await pg.evaluate(() => { const L = window.__ironlog; const s = L.state.sessions[L.state.sessions.length - 1]; return s ? { free: s.free, ex: s.ex.map(e => ({ exId: e.exId, n: e.sets.length, ps: e.ps === undefined ? null : e.ps })) } : null; });
      await pg.close();
      return got;
    };
    const fin = await finishBlank(false);
    ok(fin && fin.ex.length === 1 && fin.ex[0].ps === 3, '1. NEW-51: a blank session of one bench set finished saves the nearest day\'s plan (5 one day, 3 another: 3) (r69: none)', fin);
    const finFree = await finishBlank(true);
    ok(finFree && finFree.ex.length === 1 && finFree.ex[0].ps === null, '1. in Freestyle (Today opens blank) nothing is saved, so the lifter\'s own sets lead (a guard)', finFree);

    // R70-5, the review of a101312: the sets saved are the nearest day's to what was done (fewer on a tie), so a 5-set
    // session is judged on all five; held to the fewest (3), its weaker back sets were not read and the target fell.
    const near = await ev(R => { const L = window.__ironlog; const d = { free: true, dayId: null, routineId: '' };
      return [1, 3, 4, 5].map(n => { const ex = [{ exId: 'bench', sets: Array.from({ length: n }, () => ({ w: 100, r: 8, warm: false, drop: false })) }]; const o = L.withPlanSets(ex, d, [R], { routineId: R.id, freestyle: false }); return o[0].ps === undefined ? null : o[0].ps; }); }, two);
    ok(JSON.stringify(near) === '[3,3,3,5]', '1. R70-5: a blank session of 1, 3, 4 or 5 bench sets (planned at 5 and 3) saves 3, 3, 3 and 5', near);
    // R70-6, the review of ecd1d32: only the days that plan the lift in the session's own rep range count, all days when
    // none does, as a session is read only against sessions of its range: 3 heavy sets (planned 5 x 4-6 on one day,
    // 3 x 8-12 on another) were saved with the light day's 3, read in full, and the heavy day's load went up.
    const ranged = { ...two, days: [{ ...two.days[0], items: [{ ...two.days[0].items[0], sets: 5, repMin: 4, repMax: 6 }] }, { ...two.days[1], items: [{ ...two.days[1].items[0], sets: 3, repMin: 8, repMax: 12 }] }] };
    const byRange = await ev(R => { const L = window.__ironlog; const d = { free: true, dayId: null, routineId: '' };
      return [[4, 6], [8, 12], [6, 10], null].map(rr => { const ex = [{ exId: 'bench', rr, sets: Array.from({ length: 3 }, () => ({ w: 225, r: 6, warm: false, drop: false })) }]; const o = L.withPlanSets(ex, d, [R], { routineId: R.id, freestyle: false }); return o[0].ps === undefined ? null : o[0].ps; }); }, ranged);
    ok(JSON.stringify(byRange) === '[5,3,3,3]', '1. R70-6: 3 sets of a lift planned 5 x 4-6 and 3 x 8-12 save 5 when done at 4-6, 3 at 8-12, and the nearest of all (3) at a range no day plans or none', byRange);
    const five = [0, 1, 2].map(k => ses('v' + k, D(k), 'bench', [[225, 8, 2], [225, 8, 2], [225, 8, 2], [225, 8, 2], [225, 8, 2]], { ps: 5 }));
    await log([...five, ses('v3', D(3), 'bench', [[225, 8, 2], [225, 8, 2], [225, 8, 2], [225, 5, 2], [225, 4, 2]], { ps: 5 })], { routine: two });
    const v = await read(5);
    ok(v.short[3] === 'reading' && /Beat 40 reps over 5 sets at 225\slb/.test(v.text), '1. R70-5: 8, 8, 8, 5, 4 after three sessions of 5 x 8, saved with 5, reads below usual and the target repeats 40 reps', v);

    // (b) Read as saved: bench planned at 3 sets, three sessions of 3 on its day, then 225 x 8 alone in two blank sessions saved with 3.
    await log([...base, ses('b1', D(3), 'bench', [[225, 8, 2]], { ps: 3 }), ses('b2', add(D(3), 3), 'bench', [[225, 8, 2]], { ps: 3 })]);
    const a = await read(3);
    ok(a.short[3] === 'sets' && a.short[4] === 'sets' && Math.abs(lb(a.w) - 225) < 0.01 && /over 3 sets at 225\slb/.test(a.text) && !/in one set/.test(a.text), '1. two blank one-set sessions saved with 3 read fewer sets, and the target keeps 3 sets at 225 lb, never "Beat 8 reps in one set"', a);

    // (c) The review of r70: each session read by what was saved with it, never by the plan or the mode as they are now.
    // R70-1: blank sessions saved with 3, the plan raised to 4 later: none read short, the target from the last (245).
    const rising = [ses('r0', D(0), 'bench', [[205, 8, 2], [205, 8, 2], [205, 8, 2], [205, 8, 2]], { ps: 3 }), ...[1, 2, 3, 4].map(k => ses('r' + k, add(D(0), 7 * k - 3), 'bench', [[205 + 10 * k, 8, 2], [205 + 10 * k, 8, 2], [205 + 10 * k, 8, 2]], { ps: 3 }))];
    await log(rising, { routine: routine(4) });
    const r1 = await read(4);
    ok(r1.short.slice(1).every(x => x === 'full') && Math.abs(lb(r1.w) - 245) < 0.01, '1. R70-1: blank sessions saved with 3, the plan raised to 4 later: none read short, the target stays at 245 lb', r1);
    // R70-2: Freestyle sessions (none saved), then Freestyle turned off: they still read their own sets.
    const fr = [ses('f0', D(0), 'bench', [[205, 8, 2], [205, 8, 2], [205, 8, 2]]), ...[1, 2, 3, 4].map(k => ses('f' + k, add(D(0), 7 * k - 3), 'bench', [[205 + 10 * k, 8, 2], [205 + 10 * k, 8, 2]]))];
    await log(fr, { free: true });
    const f1 = await read(3);
    await log(fr);
    const f2 = await read(3);
    ok(JSON.stringify(f1.short) === JSON.stringify(f2.short) && Math.abs(lb(f2.w) - lb(f1.w)) < 0.01 && Math.abs(lb(f2.w) - 245) < 0.01, '1. R70-2: Freestyle sessions read the same after Freestyle is turned off, the target at 245 lb', { f1, f2 });

    // (d) Guards: a plan of one set progresses; one PR attempt on a blank day is a Weight PR and keeps the target.
    await log([0, 1, 2].map(k => ses('o' + k, D(k), 'bench', [[205 + 10 * k, 8, 2]], { day: 1, ps: 1 })), { routine: routine(1) });
    const d = await read(1);
    ok(d.short.every(x => x === 'full') && /in one set at 225\slb/.test(d.text), '1. a plan of one set: every session full, the target in one set (a guard)', d);
    await log([...base, ses('p1', D(3), 'bench', [[255, 4, 0]], { ps: 3 })]);
    const e = await ev(() => { const L = window.__ironlog; const I = L.IDX(); return { prs: I.prs.filter(p => p.exId === 'bench' && p.sid === 'p1').map(p => p.type), short: (I.byEx.bench || []).map(x => x.short || 'full') }; });
    const et = await read(3);
    ok(e.prs.includes('Weight PR') && e.short[3] === 'sets' && /over 3 sets at 225\slb/.test(et.text), '1. one PR attempt on a blank day: a Weight PR, fewer sets, the target kept at 225 lb for 3 sets (a guard)', { e, text: et.text });
  }

  if (run(2)) {
    // A new install, as the first-run page leaves it, then Plan.
    const F = await open(FILE, { clock: TODAY + 'T10:00:00' });
    const fresh = await F.page.evaluate(() => { const L = window.__ironlog; L.state.settings.onboarded = true; L.ui.tab = 'program'; L.render(); // 3.0: "Schedule" on Plan opens the sheet with the two ways, set weekdays or in order.
      const btn = document.querySelector('#view [data-act="schedOpen"]'), pvol = !!document.querySelector('#view [data-sk="program:pvol"]'); if (btn) btn.click();
      return { hidden: L.state.settings.hidden.slice(), shown: !!btn && btn.getClientRects().length > 0, select: document.querySelectorAll('#modal [data-act="schedKind"]').length === 2, pvol }; });
    ok(!fresh.hidden.includes('program:schedule') && fresh.shown && fresh.select, '2. 381: a new install shows Plan\'s Schedule section, its cycle or fixed weekdays choice on the page (r69: hidden)', fresh);
    ok(['today:tiles', 'today:coach', 'today:body'].every(k => fresh.hidden.includes(k)) && !fresh.pvol, '2. the other four sections a new install hides stay hidden (a guard)', fresh.hidden);
    // R70-4, the review of r70: Layout's Default layout tip says what the button does now.
    const tip = await F.page.evaluate(() => { const L = window.__ironlog; L.ui.tab = 'settings'; L.render(); L.ACT.setOpen({ dataset: { g: 'look' } }); const b = document.querySelector('[data-act="layoutDefault"]'); return b && b.getAttribute('data-tip') ? b.getAttribute('data-tip').replace(/\*\*/g, '') : null; }); // as shown: the marks gone
    ok(!!tip && !/Schedule/.test(tip) && /At a Glance, Coach, and Body hidden on Today/.test(tip) && fresh.hidden.length === 3, '2. R70-4: the Default layout tip no longer says Schedule is hidden', { tip, hidden: fresh.hidden });
    // The mark a new install was given from r28 to r69, saved and opened again: it stays in the log, and Plan shows Schedule all the
    // same, as in 3.0. Switched off in Edit Sections (3.1), it is gone from Plan, and its button at the foot brings it back.
    const kept = await F.page.evaluate(async () => { const L = window.__ironlog; const S = L.state; S.settings.hidden = ['program:schedule']; L.state = L.normalize(S); L.saveNow(); L.ui.tab = 'program'; L.ui.pages = []; L.render(); const on = () => !!document.querySelector('#view [data-act="schedOpen"]');
      const out = { hidden: L.state.settings.hidden.slice(), shown: on() };
      document.querySelector('#moreLine [data-act="secEdit"]').click(); document.querySelector('#view [data-act="secSwitch"][data-k="program:schedule"]').click(); L.state = L.normalize(JSON.parse(JSON.stringify(L.state))); L.ui.pages = []; L.render();
      out.off = !on(); document.querySelector('#moreLine [data-act="secShow"][data-k="program:schedule"]').click(); out.back = on(); return out; });
    ok(kept.hidden.includes('program:schedule') && kept.shown && kept.off && kept.back, '2. Schedule hidden by an old default stays on Plan; switched off by the lifter it goes, and a tap at the foot brings it back', kept);
    await F.page.close();
  }

  if (run(3)) {
    const r = await ev(() => { const keys = Object.keys(window.__ironlog.normalize({}).settings); return { at: ['homeFolded', 'dashFolded', 'tidyV'].map(k => keys.indexOf(k)) }; });
    ok(r.at.every(x => x >= 0), '3. 382 not built: a new log still writes homeFolded, dashFolded and tidyV in their places, so two builds order settings alike (a guard)', r);
  }

  if (run(4)) {
    // The demo log, as a lifter's own, at 390 px.
    const T = await open(FILE, { clock: TODAY + 'T18:00:00' });
    const pg = T.page;
    const r = await pg.evaluate(() => {
      const L = window.__ironlog; const S = L.state; S.settings.onboarded = true; L.makeDemo();
      for (const x of L.state.sessions) delete x.demo; L.invalidate(); L.saveNow(); L.ui.tab = 'today'; L.render();
      const sec = document.querySelector('#view [data-sk="today:moving"]');
      if (!sec) return { sec: false };
      sec.open = true; L.render();
      const rows = [...document.querySelectorAll('#view [data-sk="today:moving"] .mvrow')].map(b => ({ id: b.dataset.ex, name: b.querySelector('.mvname').textContent, set: b.querySelector('.mvset').textContent, pts: b.querySelector('polyline') ? b.querySelector('polyline').getAttribute('points').split(' ').map(p => +p.split(',')[1]) : [] }));
      const mv = L.liftsMoving().map(x => x.id);
      // Each lift's latest heaviest set, read from the log itself.
      const latest = id => { const ss = L.state.sessions.filter(s => s.ex.some(e => e.exId === id)).sort((a, b) => (a.date < b.date ? -1 : 1)); const last = ss[ss.length - 1]; const sets = last.ex.filter(e => e.exId === id).flatMap(e => e.sets).filter(z => !z.warm && +z.r > 0); const t = sets.reduce((a, z) => (!a || z.w > a.w || (z.w === a.w && +z.r > +a.r) ? z : a), null); return t; };
      const want = rows.map(x => { const t = latest(x.id); return t ? { w: t.w, r: +t.r } : null; });
      const sub = sec.querySelector('.sec-s').textContent;
      const hidden = L.state.settings.hidden.includes('today:moving');
      return { sec: true, rows, mv, want, sub, first: [...document.querySelectorAll('#view details.sec')].slice(0, 2).map(e => e.dataset.sk).join(), hidden, wide: (document.getElementById('page')||document.documentElement).scrollWidth };
    });
    ok(r.sec && r.rows.length === Math.min(3, r.mv.length) && r.rows.every((x, i) => x.id === r.mv[i]), '4. 364 b-2: Today shows Lifts Moving, the lifts Stats\'s summary and the coach call rising, in their order, three at most (r69: no section)', r);
    if (r.sec) {
      ok(r.sub.trim() === `${r.rows[0].name} ${r.rows[0].set}`, '4. its subtitle names the fastest rising lift and its set, never a count', r.sub);
      ok(r.rows.every(x => x.pts.length >= 2 && x.pts[x.pts.length - 1] < x.pts[0]), '4. each line has its sessions and ends higher than it starts (y falls as the reading rises)', r.rows.map(x => x.pts));
      // The set as the app writes a set (setShort through the hook), against the log's own latest heaviest set.
      const sets = await pg.evaluate(w => { const L = window.__ironlog; return w.map((t, i) => { const id = [...document.querySelectorAll('#view .mvrow')][i].dataset.ex; return { shown: document.querySelectorAll('#view .mvrow')[i].querySelector('.mvset').textContent, want: t ? L.setShortOf(id, t.w, t.r) : null }; }); }, r.want);
      ok(sets.every(x => x.want && x.shown === x.want), '4. each set is the latest session\'s heaviest working set, read from the log', sets);
      ok(r.first === 'today:session,today:moving' && !r.hidden && r.wide <= 390, '4. first on Today under the workout, not hidden, no sideways scroll at 390 px', r);
      // Opened as a thumb opens it, by its title; then a tap on a lift opens it on Stats.
      await pg.click('#view [data-sk="today:moving"] summary'); await pg.waitForSelector('#view .mvrow', { state: 'visible' });
      await pg.click('#view .mvrow');
      const st = await pg.evaluate(() => { const pages = window.__ironlog.ui.pages, top = pages[pages.length - 1] || {}; return { k: top.k, ex: top.ex, h: (document.querySelector('#view h2') || {}).textContent }; });
      ok(st.k === 'lift' && st.ex === r.rows[0].id && st.h === r.rows[0].name, '4. a tap opens that lift\'s own page', st);
      // A phone's own saved order from before r70: the new section comes first.
      const kept = await pg.evaluate(() => { const L = window.__ironlog; L.state.settings.secOrder.today = ['map', 'session', 'week', 'injuries', 'coach', 'tiles', 'body']; L.ui.tab = 'today'; L.ui.pages = []; L.render(); return [...document.querySelectorAll('#view [data-sk]')].map(e => e.dataset.sk); });
      ok(JSON.stringify(kept) === JSON.stringify(['today:map', 'today:session', 'today:moving', 'today:week']), '4. on a phone with its own saved order, the order is kept and Lifts Moving follows the Workout Preview', kept);
      // At 320 px, light: no sideways scroll.
      await pg.setViewportSize({ width: 320, height: 700 });
      const w320 = await pg.evaluate(() => { const L = window.__ironlog; L.state.settings.theme = 'light'; L.render(); return (document.getElementById('page')||document.documentElement).scrollWidth; });
      ok(w320 <= 320, '4. no sideways scroll at 320 px', w320);
    }
    // R70-3, the review of r70: a lift on a heavy day (3-5) and a light day (8-12), both rising. Its line is the trend's own
    // readings, the two ranges brought to one level, so it rises and has as many points as the trend reads; r70 first drew every
    // session in the weeks, both ranges, a zigzag ending lower than it began.
    const two = await open(FILE, { clock: TODAY + 'T18:00:00' });
    const tw = await two.page.evaluate(([T]) => {
      const add = (d, n) => { const t = new Date(d + 'T12:00:00Z'); t.setUTCDate(t.getUTCDate() + n); return t.toISOString().slice(0, 10); };
      const ses = (id, date, rr, w, r) => ({ id, date, dayIdx: 0, dayId: null, dayName: 'Session', routineId: '', free: true, notes: '', ex: [{ exId: 'backSquat', rr, sets: [0, 1, 2].map(() => ({ w, r, rir: 2, warm: false, drop: false })) }] });
      const S = [];
      for (let i = 0; i < 5; i++) { S.push(ses('h' + i, add(T, -35 + 7 * i), [3, 5], 140 + 2.5 * i, 5)); S.push(ses('l' + i, add(T, -32 + 7 * i), [8, 12], 100 + 2.5 * i, 10)); }
      const L = window.__ironlog; const St = L.state; St.settings.onboarded = true; St.settings.unit = 'kg'; St.sessions = S; L.state = L.normalize(St); L.invalidate(); L.saveNow();
      L.ui.tab = 'today'; L.ui.folds['today:moving'] = true; L.render();
      const row = document.querySelector('#view .mvrow[data-ex="backSquat"]');
      const ys = row && row.querySelector('polyline') ? row.querySelector('polyline').getAttribute('points').split(' ').map(q => +q.split(',')[1]) : null;
      return { moving: L.liftsMoving().some(m => m.id === 'backSquat'), ys, n: L.IDX().exStats.backSquat.trend.n };
    }, [TODAY]);
    ok(tw.moving && tw.ys && tw.ys.length === tw.n && tw.ys.every((y, k) => k < 2 || y < tw.ys[k - 2]) && tw.ys[tw.ys.length - 1] < tw.ys[0], '4. R70-3: a lift rising on a heavy and a light day draws its trend\'s own workouts, both ranges on one line, each range higher than its own last, as many points as the trend reads', tw);
    await two.page.close();
    // A new log: nothing rising, so no section and no chip.
    const N = await open(FILE, { clock: TODAY + 'T18:00:00' });
    const none = await N.page.evaluate(() => { const L = window.__ironlog; L.state.settings.onboarded = true; L.ui.tab = 'today'; L.render(); return { sec: !!document.querySelector('#view [data-sk="today:moving"]'), chip: [...document.querySelectorAll('#view .tabfoot button, #view [data-act="secShow"]')].some(b => /Lifts Moving/.test(b.textContent)) }; });
    ok(!none.sec && !none.chip, '4. a new log, nothing rising: no Lifts Moving and no chip for it (a guard)', none);
    await N.page.close(); await pg.close();
  }

  if (run(5)) {
    // 364 b-1 held back by V (2026-11-03, NEW-60: "Keep r69's timer for now"): the rest timer is r69's, read beside
    // r69's own page, as a bar and as the compact pill: its place, size, colours and controls.
    const look = async (file, compact) => {
      const T = await open(file, { touch: true, w: 390, h: 844, clock: TODAY + 'T18:00:00' });
      const pg = T.page;
      await pg.evaluate(c => { const L = window.__ironlog; const S = L.state; S.settings.onboarded = true; S.settings.timerCompact = c; L.makeDemo(); for (const x of L.state.sessions) delete x.demo; localStorage.setItem('ironlog.v1.tipWake', '1'); L.invalidate(); L.saveNow(); L.ui.tab = 'today'; L.render(); }, compact);
      await pg.click('#view [data-act="startSession"]:not([data-light])'); await pg.waitForSelector('#view .cbtn');
      await pg.click('#view .cbtn'); await pg.waitForSelector('#timer:not([hidden])');
      await pg.evaluate(() => { const L = window.__ironlog; L.timer.end = Date.now() + 90500; L.timer.total = 120; }); await new Promise(r => setTimeout(r, 600));
      const r = await pg.evaluate(() => {
        const t = document.getElementById('timer'), b = t.getBoundingClientRect(), cs = getComputedStyle(t);
        return { box: [b.left, b.top, b.width, b.height].map(Math.round), bg: cs.backgroundImage + ' ' + cs.backgroundColor, color: cs.color, cls: t.className, acts: [...t.querySelectorAll('[data-act]')].map(e => e.dataset.act + ':' + e.textContent), time: (t.querySelector('.tv') || {}).textContent, tabs: getComputedStyle(document.querySelector('#tabs [data-tab="today"]')).visibility };
      });
      await T.browser.close();
      return r;
    };
    // Since r71 the rest is a card on purpose (364 b-1, tests/r71.js section 1), so the bar was held to r69's on r70's
    // own run (GitHub, a15b3b2, all 8 jobs) and is pinned there, as CLAUDE.md's Releasing says; the compact pill, which
    // r71 does not change, is still held to r69's on every build.
    for (const compact of [true]) {
      const now = await look(FILE, compact), was = await look('baselines/r69.html', compact);
      ok(JSON.stringify(now) === JSON.stringify(was), `5. 364 b-1 held back (V, NEW-60): the rest timer ${compact ? 'as the compact pill' : 'as a bar'} is r69's, in its place, size, look, and controls`, { now, was });
    }
  }

  if (run(6)) {
    const T = await open(FILE, { clock: TODAY + 'T18:00:00' });
    const pg = T.page;
    const r = await pg.evaluate(() => {
      const L = window.__ironlog; const S = L.state; S.settings.onboarded = true; L.makeDemo(); for (const x of L.state.sessions) delete x.demo; L.invalidate(); L.saveNow();
      L.ui.tab = 'today'; L.ui.folds['today:session'] = true; L.render();
      const rows = [...document.querySelectorAll('#view [data-sk="today:session"] .nav')].map(e => ({ name: e.querySelector('b').textContent, best: (e.querySelector('.pvbest') || { textContent: '' }).textContent }));
      // The board: a row a lift, its heaviest set at the right, and under its name that set's day with the best estimate or best set and its day.
      L.ACT.bestsOpen({ dataset: {} });
      const board = {}; document.querySelectorAll('#modal [data-act="liftOpen"]').forEach(b => { board[b.querySelector('b').textContent] = { heavy: b.querySelector('.v b').textContent, said: b.querySelector('.a > span').textContent }; });
      return { rows, board };
    });
    const fmt = x => x.replace(/\s+/g, ' ').trim();
    const agree = r.rows.map(x => {
      const b = r.board[x.name], m = /^Best (.+), (\w{3} \d{1,2}(?:, \d{4})?)$/.exec(fmt(x.best));
      if (!b || !m) return { ...x, board: b || null, ok: false };
      const said = fmt(b.said), at = m[2], other = said.split(' · ')[1];
      // One set is both the heaviest and the best: Today's set and day are the row's own.
      if (!other) return { ...x, board: b, ok: m[1] === fmt(b.heavy) && said.endsWith(`, ${at}`) };
      // The best set is another: named with its day, or the one the best estimate is from (within 5% of load x (1 + reps / 30)).
      const est = /^best estimate ([\d.,]+) \S+(?: per dumbbell)?, (.+)$/.exec(other), q = /([\d.,]+)×(\d+)/.exec(m[1]);
      return { ...x, board: b, ok: est ? est[2] === at && !!q && Math.abs((+q[1] * (1 + q[2] / 30)) / +est[1].replace(/,/g, '') - 1) < 0.05 : other === `best set ${m[1]}, ${at}` };
    });
    ok(r.rows.length > 0 && agree.every(x => x.ok), '6. 379: each lift on the Workout Preview names its best set and date, the same as Stats\' All-Time Bests (r69: none)', agree.filter(x => !x.ok).slice(0, 3));
    ok(agree.every(x => /^Best /.test(x.best)), '6. every lift names its best set by weight and reps, in one word (2.97; a lift with no estimate said its heaviest)', agree.map(x => x.best));
    await pg.close();
  }

  if (run(7)) {
    const T = await open(FILE, { clock: TODAY + 'T18:00:00' });
    const pg = T.page;
    const wait = ms => new Promise(r => setTimeout(r, ms));
    // A lifter with a few sessions of other lifts, on Stats with every section open.
    await pg.evaluate(() => { const L = window.__ironlog; const S = L.state; S.settings.onboarded = true; S.settings.unit = 'lb'; L.makeDemo(); for (const x of L.state.sessions) delete x.demo; L.state.sessions = L.state.sessions.filter(x => !x.ex.some(e => e.exId === 'bench')); L.invalidate(); L.saveNow(); L.ui.tab = 'dash'; L.render(); for (let k = 0; k < 2; k++) { document.querySelectorAll('#view details').forEach(d => { d.open = true; }); L.render(); } });
    const btn = await pg.$('#view [data-act="oldBestOpen"]');
    ok(!!btn, '7. 380: All-Time Bests offers Add an Old Best (r69: none)', null);
    if (btn) {
      await pg.evaluate(() => document.querySelector('#view [data-act="oldBestOpen"]').click()); await wait(200);
      const h = await pg.evaluate(() => (document.getElementById('pastH') || { textContent: '' }).textContent);
      // R70-7, the review of ecd1d32: the tip says what the app does with it. An old best is a set like any other, so a
      // later set is a PR only when it is stronger (a 315 x 1 from 2024 makes a later 255 x 5 no Weight PR); the tip had
      // said an old best never stops a new set counting as one.
      const otip = await pg.evaluate(() => { const b = document.querySelector('#modal [data-tip]'); return b ? b.getAttribute('data-tip') : ''; });
      ok(!/never stops/.test(otip) && /after that, a set has to beat this one to be a PR/i.test(otip), '7. R70-7: the sheet\'s tip says a later set is a PR only when it is stronger than the old best', otip);
      await pg.fill('#modal input[data-pbind="date"]', '2024-03-01'); await pg.dispatchEvent('#modal input[data-pbind="date"]', 'change'); await wait(150);
      await pg.click('#modal [data-act="pastGo"]'); await wait(300);
      const pk = await pg.evaluate(() => { const m = window.__ironlog.ui.modal; return m && m.kind === 'picker' ? m.title : null; });
      await pg.click('#modal [data-act="pickDo"][data-ex="bench"]'); await wait(300);
      const dr = await pg.evaluate(() => { const d = window.__ironlog.state.draft; return d ? { past: d.past, date: d.date, ex: d.ex.map(b => [b.exId, b.sets.length]) } : null; });
      ok(h === 'Add a Best from Before' && pk === 'The Lift of Your Best from Before' && dr && dr.past && dr.date === '2024-03-01' && JSON.stringify(dr.ex) === JSON.stringify([['bench', 1]]), '7. the sheet takes the date, the picker the lift, and a past workout of that date opens with the lift and one set', { h, pk, dr });
      await pg.fill('#view input[data-f="w"][data-b="0"][data-s="0"]', '315'); await pg.dispatchEvent('#view input[data-f="w"][data-b="0"][data-s="0"]', 'change');
      await pg.fill('#view input[data-f="r"][data-b="0"][data-s="0"]', '1'); await pg.dispatchEvent('#view input[data-f="r"][data-b="0"][data-s="0"]', 'change'); await wait(150);
      await pg.click('#view [data-act="finish"]'); await wait(500);
      const saved = await pg.evaluate(() => { const L = window.__ironlog; const s = L.state.sessions.find(x => x.date === '2024-03-01'); const b = L.allTimeBests('bench'); return { s: s ? s.ex.map(e => [e.exId, e.sets.map(z => [Math.round(z.w / 0.45359237), z.r])]) : null, draft: !!L.state.draft, best: b && b.heavy ? [Math.round(b.heavy.p.w / 0.45359237), b.heavy.p.r, b.heavy.date] : null }; });
      ok(saved.s && JSON.stringify(saved.s) === JSON.stringify([['bench', [[315, 1]]]]) && !saved.draft && JSON.stringify(saved.best) === JSON.stringify([315, 1, '2024-03-01']), '7. Finish saves one set of 315 x 1 on Mar 1, 2024, and All-Time Bests shows it', saved);
      /* As the lift's only history, from 2024: more than six months back, so the lift starts fresh and no load is asked
         from it (NEW-110, V 2026-11-10: an old best is never made a goal). Until 2.47 the next load was a return from it,
         lighter than 315 (V, r48); an old best within six months still is (tests/longbreak.js, section 1). */
      const g = await pg.evaluate(() => { const L = window.__ironlog; const r = L.suggest('bench', { sets: 3, repMin: 6, repMax: 10, rir: 2, rest: 150 }, {}); return { w: r.w, text: r.text }; });
      ok(/^Back after 2 years: pick a weight for 6 to 10 reps/.test(g.text) && g.w == null, '7. as the only history, from 2024, the lift starts fresh: the time away said, no load asked from it (NEW-110)', g);
    }
    await pg.close();
  }

  if (run(8)) {
    const T = await open(FILE, { clock: TODAY + 'T18:00:00' });
    const pg = T.page;
    await pg.evaluate(() => { const L = window.__ironlog; const S = L.state; S.settings.onboarded = true; L.makeDemo(); for (const x of L.state.sessions) delete x.demo; L.invalidate(); L.saveNow(); L.ui.tab = 'today'; L.render(); });
    await pg.click('#view [data-act="startSession"]:not([data-light])'); await pg.waitForSelector('#view .block');
    const b = await pg.$('#view .block .bmus');
    ok(!!b, '8. 172 b: a session card\'s muscle is a button (r69: words only)', null);
    if (b) {
      const tap = await pg.evaluate(() => { const e = document.querySelector('#view .block .bmus'); e.scrollIntoView({ block: 'center' }); const r = e.getBoundingClientRect(); const x = r.left + r.width / 2, y = r.top + r.height / 2; const at = dy => { const h = document.elementFromPoint(x, y + dy); return !!h && !!h.closest('.bmus'); }; return { up: at(-20), down: at(20) }; });
      ok(tap.up && tap.down, '8. its tap area reaches 44 px, as every small control\'s does', tap);
      await pg.click('#view .block .bmus'); await new Promise(r => setTimeout(r, 300));
      const m = await pg.evaluate(() => { const L = window.__ironlog; const m = L.ui.modal; return { kind: m && m.kind, ex: m && m.exId, first: L.state.draft.ex[0].exId, h: (document.getElementById('exMusH') || { textContent: '' }).textContent, figs: document.querySelectorAll('#modal .bm-wrap figure').length, main: document.querySelectorAll('#modal .ex-main').length }; });
      ok(m.kind === 'exMus' && m.ex === m.first && /^Muscles: /.test(m.h) && m.figs === 2 && m.main > 0, '8. the tap opens that lift\'s muscles on the body, front and back, its main muscle marked', m);
    }
    await pg.close();
  }

  if (run(9)) {
    const T = await open(FILE, { clock: TODAY + 'T18:00:00' });
    const pg = T.page;
    const r = await pg.evaluate(() => {
      const L = window.__ironlog; const S = L.state; S.settings.onboarded = true; L.makeDemo(); for (const x of L.state.sessions) delete x.demo;
      L.state.settings.hidden = []; L.state.settings.lay = 1; L.invalidate(); L.saveNow();
      // 3.0: each tab's sections are listed on its own "Edit Sections" page, a row and a switch each.
      const listed = [];
      for (const t of ['today', 'program', 'dash', 'history', 'settings']) { L.ui.tab = 'settings'; L.ui.pages = []; L.render(); L.ACT.secEdit({ dataset: { v: t } }); document.querySelectorAll('#view .sct [data-act="secSwitch"]').forEach(b => listed.push(`${t}:${b.closest('[data-mkey]').dataset.mkey}`)); }
      const sections = [];
      for (const t of ['today', 'program', 'dash', 'history', 'settings']) { L.ui.tab = t; L.ui.pages = []; L.render(); document.querySelectorAll('#view details.sec').forEach(e => sections.push(e.dataset.sk)); }
      // Drawn when what the tab says, Settings' pages with it and the line at its foot without it, changes as the section is switched off.
      const said = () => { document.getElementById('moreLine')?.remove(); return document.getElementById('view').textContent; };
      const says = t => { L.ui.tab = t; L.ui.pages = []; L.render(); return [said(), ...(t === 'settings' ? ['you', 'gym', 'workout', 'look', 'data', 'help', 'more'] : []).map(g => { L.ui.pages = []; L.render(); L.ACT.setOpen({ dataset: { g } }); return said(); })].join('|'); };
      const drawn = new Set(listed.filter(k => { const t = k.split(':')[0]; L.state.settings.hidden = []; const shown = says(t); L.state.settings.hidden = [k]; return says(t) !== shown; }));
      L.state.settings.hidden = []; L.ui.pages = []; L.render();
      return { listed, drawn: [...drawn], sections };
    });
    // Sections drawn only when there is something in them (an injury, cardio, something deleted).
    const onlyWithContent = ['today:injuries', 'program:others', 'history:cardio', 'history:trash'];
    // Never hidden by design, so in no list: History's workouts.
    const core = ['history:sessions'];
    const missingDrawn = r.listed.filter(k => !r.drawn.includes(k) && !onlyWithContent.includes(k));
    const unlisted = r.sections.filter(k => !r.listed.includes(k) && !core.includes(k));
    ok(r.listed.length > 0 && !missingDrawn.length && !unlisted.length && r.listed.includes('today:moving'), '9. AUD-70 (b): Edit Sections lists every section a lifter can hide, each drawn on its tab and gone once switched off, Lifts Moving among them; every other section is a core one', { missingDrawn, unlisted, listed: r.listed });
    // (c) An old single set through Import.
    await pg.evaluate(() => { const L = window.__ironlog; L.state.sessions = L.state.sessions.filter(x => !x.ex.some(e => e.exId === 'bench')); L.state.settings.unit = 'lb'; L.invalidate(); L.saveNow(); L.ACT.impOpen(); });
    await pg.waitForSelector('#impText');
    await pg.fill('#impText', '2024-03-01\nBench press 315x1'); await pg.click('[data-act="impRead"]'); await new Promise(r2 => setTimeout(r2, 300));
    const unit = await pg.$('[data-act="impUnit"][data-v="lb"]'); if (unit) { await unit.click(); await new Promise(r2 => setTimeout(r2, 80)); }
    await pg.click('[data-act="impGo"]'); await new Promise(r2 => setTimeout(r2, 400));
    const got = await pg.evaluate(() => { const L = window.__ironlog; const s = L.state.sessions.find(x => x.date === '2024-03-01'); const b = s ? L.allTimeBests(s.ex[0].exId) : null; return { s: s ? s.ex.map(e => [e.exId, e.sets.map(z => [Math.round(z.w / 0.45359237), z.r])]) : null, best: b && b.heavy ? [Math.round(b.heavy.p.w / 0.45359237), b.heavy.p.r, b.heavy.date] : null }; });
    ok(got.s && got.s.length === 1 && JSON.stringify(got.s[0][1]) === '[[315,1]]' && JSON.stringify(got.best) === JSON.stringify([315, 1, '2024-03-01']), '9. AUD-70 (c): "2024-03-01" then "Bench press 315x1" pasted into Import saves that one set on its date, and All-Time Bests shows it', got);
    await pg.close();
  }

  if (run(10)) {
    const T = await open(FILE, { clock: TODAY + 'T18:00:00' });
    const pg = T.page;
    // A blank session of three lifts linked as one group, each with three sets.
    const r = await pg.evaluate(() => {
      const L = window.__ironlog; const S = L.state; S.settings.onboarded = true; S.settings.autoDone = false; S.settings.timerMode = 'auto'; L.invalidate(); L.saveNow();
      L.ACT.startSession({ dataset: { day: '0' } }); return !!L.state.draft;
    });
    const tri = await pg.evaluate(() => {
      const L = window.__ironlog; const d = L.state.draft;
      const mk = id => ({ ...L.newBlock(id, { sets: 3, repMin: 8, repMax: 12, rir: 2, rest: 90, ss: 'g1' }, {}) });
      d.ex = ['bench', 'cableRow', 'dbLateral'].map(mk).filter(b => b && b.exId);
      d.ex.forEach(b => { b.plan.ss = 'g1'; });
      L.ui.tab = 'today'; L.render();
      return { n: d.ex.length, letters: [...document.querySelectorAll('#view .block')].map(e => (e.querySelector('.ssl, .tag') || { textContent: '' }).textContent).slice(0, 3), box: document.querySelectorAll('#view .ssh').length };
    });
    const timerOn = () => pg.evaluate(() => !document.getElementById('timer').hidden);
    const tick = async (b, sI) => { await pg.fill(`#view input[data-f="w"][data-b="${b}"][data-s="${sI}"]`, '50'); await pg.dispatchEvent(`#view input[data-f="w"][data-b="${b}"][data-s="${sI}"]`, 'change'); await pg.fill(`#view input[data-f="r"][data-b="${b}"][data-s="${sI}"]`, '10'); await pg.dispatchEvent(`#view input[data-f="r"][data-b="${b}"][data-s="${sI}"]`, 'change'); await pg.click(`#view [data-act="sDone"][data-b="${b}"][data-s="${sI}"]`); await new Promise(r2 => setTimeout(r2, 250)); };
    let seq = null;
    if (r && tri.n === 3) {
      await tick(0, 0); const a1 = await timerOn();
      await tick(1, 0); const a2 = await timerOn();
      await tick(2, 0); const a3 = await timerOn();
      seq = { a1, a2, a3 };
    }
    ok(tri.n === 3 && tri.box >= 1 && seq && !seq.a1 && !seq.a2 && seq.a3, '10. 384: a group of three lifts is one box, and the rest starts only after its third lift\'s set (a guard)', { tri, seq });
    await pg.close();
  }

  if (run(11)) {
    const { touchDriver } = require('./h');
    const wait = ms => new Promise(r2 => setTimeout(r2, ms));
    // A session on demo data at 390 x 844 by touch, the first lift's sets ticked so the rest runs.
    const session = async (o = {}) => {
      const T = await open(FILE, { touch: true, w: 390, h: 844, clock: TODAY + 'T18:00:00' });
      const pg = T.page;
      // A phone with a notch: env(safe-area-inset-top) is 0 in a desktop browser, so every style rule that reads it is
      // given the 47 px it gives in such an iPhone's home-screen app, moving whatever each build places below it.
      if (o.notch) await pg.evaluate(() => { for (const sh of document.styleSheets) { let rules; try { rules = sh.cssRules; } catch (e) { continue; } for (const r of rules) { if (!r.style) continue; for (const k of [...r.style]) { const v = r.style.getPropertyValue(k); if (v.includes('safe-area-inset-top')) r.style.setProperty(k, v.replace(/env\(safe-area-inset-top[^)]*\)/g, '47px'), r.style.getPropertyPriority(k)); } } } });
      await pg.evaluate(c => { const L = window.__ironlog; L.state.settings.onboarded = true; L.state.settings.timerCompact = c; L.state.settings.rirAsk = true; L.makeDemo(); localStorage.setItem('ironlog.v1.tipWake', '1'); L.invalidate(); L.saveNow(); L.ui.tab = 'today'; L.ui.todayDay = 0; L.render(); }, !!o.compact);
      await pg.click('#view [data-act="startSession"]:not([data-light])'); await wait(200);
      return T;
    };
    // Holds a finger on the first exercise's handle, the page at its top, moves it to y and keeps it there 1.6 s: how
    // far the page scrolled. Driven as tests/r29.js drives its edge check, which a touch drag runs on in both browsers.
    const hold = async (pg, tp, y) => {
      await pg.evaluate(() => (document.getElementById('page')||document.documentElement).scrollTo(0, 0)); await wait(100);
      const gb = await pg.locator('.bgrip').first().boundingBox(); const x0 = gb.x + gb.width / 2, y0 = gb.y + gb.height / 2;
      const sy0 = await pg.evaluate(() => (document.getElementById('page')||document.documentElement).scrollTop);
      await tp('touchStart', x0, y0); await wait(60);
      for (let k = 1; k <= 10; k++) { await tp('touchMove', x0, y0 + (y - y0) * k / 10); await wait(30); }
      for (let k = 0; k < 40; k++) { await tp('touchMove', x0, y + (k % 2)); await wait(40); }
      const sy1 = await pg.evaluate(() => (document.getElementById('page')||document.documentElement).scrollTop);
      await tp('touchEnd', x0, y); await wait(400);
      return sy1 - sy0;
    };
    for (const compact of [false, true]) {
      const T = await session({ compact });
      const pg = T.page; const tp = await touchDriver(pg);
      const n0 = await pg.evaluate(() => window.__ironlog.state.draft.ex[0].sets.length);
      for (let i = 0; i < n0; i++) { const sel = `[data-act="sDone"][data-b="0"][data-s="${i}"]`; if (await pg.$(sel)) { await pg.tap(sel); await wait(80); await pg.evaluate(() => { const b = document.querySelector('.rirstrip [data-v="2"]'); if (b) b.click(); }); await wait(60); } }
      await wait(2600);
      const g = await pg.evaluate(() => { const t = document.getElementById('timer'), tb = document.getElementById('tabs'); return { on: !t.hidden, compact: t.classList.contains('compact'), timerTop: Math.round(t.getBoundingClientRect().top), tabsTop: Math.round(tb.getBoundingClientRect().top), vh: window.innerHeight }; });
      const edge = compact ? g.timerTop : g.tabsTop;
      const mid = await hold(pg, tp, Math.round(g.vh / 2));
      const low = await hold(pg, tp, edge - 20);
      ok(g.on && g.compact === compact && mid < 20 && low > 100, `11. NEW-56: ${compact ? 'with the compact pill' : 'with the rest bar'}, an exercise held mid-screen leaves the page still and one just above ${compact ? 'the pill' : 'the tab bar'} scrolls it`, { g, mid, low });
      ok(!T.errors.length, `11. no page errors (${compact ? 'pill' : 'bar'})`, T.errors);
      await T.browser.close();
    }
    {
      const T = await session({ notch: true });
      const pg = T.page;
      await pg.evaluate(() => { const e = document.querySelector('[data-act="sDone"][data-b="1"][data-s="0"]'); e.scrollIntoView({ block: 'center' }); }); await wait(200);
      const sy0 = await pg.evaluate(() => (document.getElementById('page')||document.documentElement).scrollTop);
      await pg.tap('[data-act="sDone"][data-b="1"][data-s="0"]'); await wait(900);
      const r = await pg.evaluate(() => { const st = document.querySelector('.rirstrip'), h = document.querySelector('header.top'), t = document.getElementById('timer'); if (!st) return null; const a = st.getBoundingClientRect(); return { top: Math.round(a.top), bottom: Math.round(a.bottom), head: Math.round(h.getBoundingClientRect().bottom), ring: !t.hidden ? Math.round(t.getBoundingClientRect().top) : null, tabs: Math.round(document.getElementById('tabs').getBoundingClientRect().top), sy: Math.round((document.getElementById('page')||document.documentElement).scrollTop) }; });
      ok(r && r.ring !== null && r.top >= r.head && r.bottom <= r.tabs && r.bottom <= r.ring, '11. NEW-58: on a phone with a notch, a tick\'s effort strip stays below the top bar and above the tabs and the rest timer', { r, sy0 });
      ok(!T.errors.length, '11. no page errors (notch)', T.errors);
      await T.browser.close();
    }
  }

  await P.page.close();
  console.log(fails.length ? `\n${fails.length} FAIL` : '\nALL PASS');
  process.exit(fails.length ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
