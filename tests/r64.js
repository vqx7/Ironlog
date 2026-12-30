// r64: the smaller fixes of the r63 audit (PENDING.md's tracker), each case
// failing on r63 (`node tests/r64.js baselines/r63.html`) unless it says it
// guards what r63 did. `node tests/r64.js <page> 3` runs section 3 alone.
//   1  P-S4-2: a best estimate that rounds to the one before it says no
//      "was" number, in the recap and in the toast as the set is ticked.
//   2  P-S4-8: a workout left open overnight says it started yesterday (or
//      on its date), not a bare time that reads as this morning.
//   3  F8: a workout from 23:30 to 00:20 is saved on the day it began with
//      its 50 minutes, as one done before midnight is.
//   4  P-S4-6: the first Set up page, whose header is hidden, has Help at
//      its foot: the menu, with Report a problem and the Guide, and only
//      items that do something there.
//   5  P-S4-4: on a weekly routine, Today right after a workout says it is
//      done today, as a cycle's card does.
//   6  P-S4-9: a toast's Undo reverses the change it reports, so it goes once
//      another change is made after it.
//   7  P-S4-5 (V's decision 3): warm-up and drop rows have grey reps, what
//      that row did last time; the first time, a drop takes the set before
//      it and a warm-up the top of the range. Their checkmark takes them.
//   8  363: the reason for a load raised because the sets were easy names
//      the reserve of the sets the plan asked for, not a set past them.
//   9  A-4: a page left open past midnight reads the new day as a page
//      opened on it does, without waiting for the log to change.
//  10  F2: notes that name both kg and lb start on the app's unit and say
//      so, so a line with no unit is not read in the first unit named.
//  11  302: the ready-made routines rest an isolation lift 90 s at least
//      (V, 2026-10-25), one named value; a copy made before r64, untouched,
//      still reads as ready-made, and a routine on a phone keeps its rests.
//  12  NEW-4: the Guide and the toast say what a missed set does: it counts
//      toward no volume or PR, and keeps the load from going up (since R-1
//      and r56.2 the target reads it as a set short of the range).
//  13  R-6: a set that sets the board's best estimate is a best-estimate PR
//      in the PR list too, though no earlier set fell in its band of reps,
//      and in the toast as the set is ticked.
//  14  R-7: a session from another year says its year in the Last line.
//  15  A-6 and 339 o: one PR scorer for the PR list and the toast as a set
//      is ticked: on wide.js's histories each session's counted PR in the
//      list is the biggest the toast named for its sets; a block of drop
//      sets alone makes none; a set with a blank effort is read alike by
//      the bests board, the list and the toast.
//  16  NEW-5 (V, 2026-10-27): a first session back that climbs to the load
//      from before the break in one set (165, 175, 185 x 8) asks every
//      planned set at that load next, not "8 reps in one set".
//  17  NEW-6 (V, 2026-10-27): a whole step that would pass the 10% cap is
//      not cut to a sliver of a step ("add 0.5 lb"): the load holds on the
//      grid of the unit on screen and the reps build first.
const { open, engine } = require('./h');
const fails = []; const ok = (c, m, x) => { if (!c) { fails.push(m); console.log('FAIL', m, x !== undefined ? JSON.stringify(x).slice(0, 700) : ''); } else console.log('ok  ', m); };
// Waits for what a step leads to, not a fixed time (r65, the r63 audit's A-S5); a wait that times out is left to the check after it.
const until = (P, fn, arg) => P.page.waitForFunction(fn, arg, { timeout: 5000 }).catch(() => {});
const FILE = process.argv[2] || 'index.html';
const ONLY = process.argv[3] ? process.argv[3].split(',').map(Number) : null;
const run = n => !ONLY || ONLY.includes(n);

(async () => {
  const browser = await engine.launch();
  const pages = [];

  // ---- 1. P-S4-2: "Best estimate 8 lb per dumbbell (was 8)". DB bench at 3 kg (6.6 lb) for 7, then for 8, shown in
  // pounds: a little stronger, the same whole pound. The PR stands; a "was" that reads the same number says nothing.
  if (run(1)) {
    const P = await open(FILE, { browser, clock: '2026-10-15T10:00:00' }); pages.push(P);
    const r = await P.page.evaluate(async () => {
      const L = window.__ironlog; const s = L.state; s.settings.onboarded = true; s.settings.unit = 'lb';
      const sess = (id, date, w, r) => ({ id, date, dayIdx: 0, dayId: null, dayName: 'Session', routineId: '', free: true, notes: '', ex: [{ exId: 'dbBench', rr: [6, 15], sets: [{ w, r, rir: 0, warm: false, drop: false }] }] });
      const out = {};
      for (const [k, w, r0] of [['same', 3, 7], ['more', 3, 8]]) {
        s.draft = null; s.sessions = [sess('p1', '2026-10-08', w, r0)];
        L.state = L.normalize(s); L.invalidate(); L.saveNow();
        const set = { w, r: r0 + 1, rir: 0, warm: false, drop: false, done: true }; const kind = L.livePR('dbBench', set, '2026-10-15'); const live = kind ? kind + L.prBeat('dbBench', set, '2026-10-15') : '';
        L.ACT.startFree(); await new Promise(q => setTimeout(q, 120));
        const f = L.state.draft; f.ex = [L.newBlock('dbBench', L.planFor('dbBench', null, null, false, f.date), {})];
        f.ex[0].sets.length = 1; Object.assign(f.ex[0].sets[0], { w, r: r0 + 1, rir: 0, done: true });
        f._rampAsked = true; f._leftAsked = true; L.ACT.finishNow(); await new Promise(q => setTimeout(q, 300));
        const m = L.ui.modal; out[k] = { live, prs: m && m.prs };
        if (L.ui.modal) L.ACT.mClose();
      }
      return out;
    });
    const num = t => ((t || '').match(/(\d+)\slb/) || [])[1];
    const same = r.same.prs && r.same.prs[0];
    ok(same && /^Best Estimate 8\slb/.test(same.what) && same.was === '', '1. the recap: Best estimate 8 lb per dumbbell, with no "was 8" beside it (r63: "was 8")', r.same);
    ok(typeof r.same.live === 'string' && /Best estimate 8\slb/.test(r.same.live) && !/was 8/.test(r.same.live), '1. the toast as the set is ticked: the estimate with no "was 8" (r63: "; was 8")', r.same.live);
    const more = r.more.prs && r.more.prs[0];
    ok(more && /^Best Estimate 9\slb/.test(more.what) && more.was === 'was 8 lb' && /was 8/.test(r.more.live || ''), '1. (a guard) a best estimate one pound up still says what it was, in the recap and the toast', r.more);
    ok(num(same && same.what) === '8', '1. (the case) the two estimates round to one number', r.same);
  }

  // ---- 2. P-S4-8: started at 9:00 one morning, still open the next: "started 9:00 AM" read as today.
  if (run(2)) {
    const P = await open(FILE, { browser, clock: '2026-10-27T08:15:00' }); pages.push(P);
    const r = await P.page.evaluate(async () => {
      const L = window.__ironlog; const s = L.state; s.settings.onboarded = true;
      const meta = async startIso => {
        if (L.state.draft) { L.state.draft = null; L.saveNow(); }
        L.ACT.startFree(); await new Promise(q => setTimeout(q, 120));
        // Begun then (NEW-129: the header reads when the lifting began, so the workout holds something logged, here cardio).
        const t = new Date(startIso).getTime(); Object.assign(L.state.draft, { startedAt: t, begunAt: t, cardio: [{ id: 'c1', kind: 'walk', when: 'pre', min: 10 }] }); L.saveNow(); L.render(); await new Promise(q => setTimeout(q, 120));
        const el = document.querySelector('#view .ph .meta'); return el ? el.innerText.replace(/\s+/g, ' ') : '';
      };
      return { yesterday: await meta('2026-10-26T09:00:00'), earlier: await meta('2026-10-24T09:00:00'), today: await meta('2026-10-27T07:40:00') };
    });
    ok(/started yesterday/.test(r.yesterday) && !/9:00/.test(r.yesterday), '2. begun yesterday at 9:00 and opened this morning: "started yesterday", not "started 9:00 AM" (r63)', r.yesterday);
    ok(/started (Sat, )?Oct 24/.test(r.earlier) && !/9:00/.test(r.earlier), '2. begun three days before: started on its date', r.earlier);
    ok(/started 7:40/.test(r.today), '2. (a guard) begun this morning: started at its time, as before', r.today);
  }

  // ---- 3. F8: begun at 23:30 on Oct 31, finished at 00:20 on Nov 1: saved on Oct 31 with no minutes on r63.
  if (run(3)) {
    const P = await open(FILE, { browser, clock: '2026-11-01T00:20:00' }); pages.push(P);
    const r = await P.page.evaluate(async () => {
      const L = window.__ironlog; const s = L.state; s.settings.onboarded = true; L.saveNow();
      const fin = async (date, minsAgo, past) => {
        L.ACT.startFree(); await new Promise(q => setTimeout(q, 120));
        const f = L.state.draft; f.date = date; f.startedAt = Date.now() - minsAgo * 60000; if (past) f.past = true;
        f.ex = [L.newBlock('bench', L.planFor('bench', null, null, false, f.date), {})]; f.ex[0].sets.length = 1;
        Object.assign(f.ex[0].sets[0], { w: 100, r: 8, rir: 2, done: true }); f._rampAsked = true; f._leftAsked = true;
        const id = f.id; L.ACT.finishNow(); await new Promise(q => setTimeout(q, 300)); if (L.ui.modal) L.ACT.mClose();
        const x = L.state.sessions.find(z => z.id === id); return x ? { date: x.date, durMin: x.durMin ?? null } : null;
      };
      return { across: await fin('2026-10-31', 50, false), past: await fin('2026-10-20', 50, true), tonight: await fin('2026-11-01', 15, false) };
    });
    ok(r.across && r.across.date === '2026-10-31' && r.across.durMin === 50, '3. begun at 23:30 and finished at 00:20: saved on Oct 31 with its 50 minutes (r63: no minutes)', r.across);
    ok(r.past && r.past.durMin === null, '3. (a guard) a past workout logged later is not timed by the clock', r.past);
    ok(r.tonight && r.tonight.durMin === 15, '3. (a guard) a workout begun and finished the same day is timed as before', r.tonight);
  }

  // ---- 4. P-S4-6: a new install's Set up page hides the header and its menu button, so a person stuck there had no
  // way to Help or to Report a problem.
  if (run(4)) {
    const P = await open(FILE, { browser, clock: '2026-10-15T10:00:00', realStarter: true }); pages.push(P);
    const r = await P.page.evaluate(async () => {
      const p0 = document.getElementById('obPage'); if (p0 && p0.dataset.step === 'acct') { document.querySelector('#obPage [data-act="obAcctLater"]').click(); await new Promise(q => setTimeout(q, 200)); }
      const page = document.getElementById('obPage');
      const lines = [...page.querySelectorAll('*')].filter(e => e.children.length === 0 && e.textContent.trim()).map(e => e.textContent.trim());
      const help = [...page.querySelectorAll('button')].find(b => b.textContent.trim() === 'Help');
      const box = help ? help.getBoundingClientRect() : null;
      if (help) help.click(); await new Promise(q => setTimeout(q, 200));
      const m = window.__ironlog.ui.modal; const items = [...document.querySelectorAll('#modal button')].map(b => b.textContent.trim());
      // Each item the menu offers here must do something: tapped, it leaves the menu (a sheet, or the page changed).
      const dead = [];
      for (const label of [...document.querySelectorAll('#modal button.mnu')].map(b => b.textContent.trim())) {
        if (!window.__ironlog.ui.modal) { help.click(); await new Promise(q => setTimeout(q, 150)); }
        const b = [...document.querySelectorAll('#modal button.mnu')].find(x => x.textContent.trim() === label); if (!b) continue;
        const before = document.getElementById('obPage') && document.getElementById('obPage').dataset.step;
        b.click(); await new Promise(q => setTimeout(q, 250));
        const m2 = window.__ironlog.ui.modal; const now = document.getElementById('obPage') && document.getElementById('obPage').dataset.step;
        if (m2 && m2.kind === 'menu' && now === before) dead.push(label);
        if (window.__ironlog.ui.modal) window.__ironlog.ACT.mClose(); await new Promise(q => setTimeout(q, 150));
        if (m2 && m2.kind === 'menu') continue;
        // The menu went: it did something, unless it closed and left the Set up page as it was with nothing open.
        if (!m2 && now === before && document.getElementById('obPage')) dead.push(label);
      }
      // The menu from the header, once Set up is done, still offers the two that open a tab (a guard).
      return { step: page.dataset.step, len: lines.join(' ').length, long: lines.filter(t => t.length > 45), help: !!help, h: box && Math.round(box.height), kind: m && m.kind, items, dead };
    });
    ok(r.step === 'start' && r.help && r.kind === 'menu' && r.items.some(t => /Report a Problem/.test(t)) && r.items.some(t => /^Guide/.test(t)), '4. the Set up page has Help at its foot, opening the menu with Report a Problem and the Guide (r63: no way to either)', r);
    ok(r.len < 400 && !r.long.length && r.h >= 44, '4. the page stays under 400 characters in lines of 45 at most, and Help is 44 px tall', r);
    ok(Array.isArray(r.dead) && !r.dead.length && !r.items.some(t => /reorder sections|Your Data and Backups/i.test(t)), '4. every item of the menu opened there does something: the sections and Your data, which need the tabs, are left out (r63 offered taps that did nothing)', r);
    const g = await P.page.evaluate(async () => {
      const L = window.__ironlog; L.state.settings.onboarded = true; L.saveNow(); L.render(); await new Promise(q => setTimeout(q, 150));
      L.ACT.menuOpen(); await new Promise(q => setTimeout(q, 150));
      const items = [...document.querySelectorAll('#modal button')].map(b => b.textContent.trim()); L.ACT.mClose(); return items;
    });
    ok(g.some(t => /Reorder Sections/.test(t)) && g.some(t => /Your Data and Backups/.test(t)), '4. (a guard) the menu once Set up is done still offers the sections and Your data', g);
  }

  // ---- 5. P-S4-4: a weekly routine's Tuesday done on Tuesday: Today offered Tuesday again with nothing to say it was done
  // (a cycle's card says "Day 2 done today."). Tuesday 2026-10-27.
  if (run(5)) {
    const P = await open(FILE, { browser, clock: '2026-10-27T18:00:00' }); pages.push(P);
    const r = await P.page.evaluate(async () => {
      const L = window.__ironlog;
      const note = async (weekly, sess) => {
        const s = L.state; s.settings.onboarded = true; s.settings.todayStart = 'plan'; s.draft = null;
        const R = s.routines.find(x => x.id === s.activeRoutineId) || s.routines[0]; s.activeRoutineId = R.id;
        if (weekly) { R.schedule = 'weekly'; while (R.days.length < 7) R.days.push({ id: 'dx' + R.days.length, name: 'Rest', rest: true, items: [] }); R.days = R.days.slice(0, 7); R.days.forEach((d, i) => { if (i > 1) { d.rest = true; d.items = []; } else d.rest = false; }); R.days[1].name = 'Pull'; }
        // One session, or several (r68: Monday done as well, so NEW-31's offer of a day still to do stays out of the case).
        s.sessions = [].concat(sess).filter(x => x.date).map((x, i) => { const d = R.days[x.di]; return { id: 'w' + (i + 1), date: x.date, dayIdx: x.di, dayId: d.id, dayName: d.name, routineId: R.id, free: false, notes: '', ex: [{ exId: 'bench', rr: [6, 10], sets: [{ w: 100, r: 8, rir: 2, warm: false, drop: false }] }] }; });
        L.state = L.normalize(s); L.invalidate(); L.saveNow(); L.ui.todayDay = null; L.ui.tab = 'today'; L.render(); await new Promise(q => setTimeout(q, 150));
        // What the card says of the day is its line over the title since 3.0: the date, then Today, Planned or Done.
        const h = document.querySelector('#view .hero'); const n = h && h.querySelector('.eyebrow');
        const o = { h2: h && h.querySelector('h2') && h.querySelector('h2').textContent.trim(), note: n ? n.textContent.trim() : '' };
        const change = h && h.querySelector('[data-act="startAltOpen"]');
        if (change) { change.click(); await new Promise(q => setTimeout(q, 250)); o.offers = document.getElementById('modal').innerText.replace(/\s+/g, ' '); L.ACT.mClose(); await new Promise(q => setTimeout(q, 250)); }
        return o;
      };
      const cycle = await note(false, { di: 0, date: '2026-10-27' }); // first: the weekly cases turn the routine weekly
      return { cycle, done: await note(true, [{ di: 0, date: '2026-10-26' }, { di: 1, date: '2026-10-27' }]), monday: await note(true, { di: 0, date: '2026-10-26' }), none: await note(true, {}), late: await note(true, [{ di: 0, date: '2026-10-19' }, { di: 1, date: '2026-10-20' }]) };
    });
    ok(r.done.h2 === 'Pull' && r.done.note === 'Tue Oct 27 · Done', '5. a weekly routine\'s Tuesday done on Tuesday, Monday done too: Today says "Pull done today." (r63: nothing)', r.done);
    ok(r.monday.h2 === 'Pull' && r.monday.note === 'Tue Oct 27 · Today', '5. (a guard) yesterday\'s Monday done: Today offers Tuesday\'s Pull and says nothing', r.monday);
    // Since r68 (NEW-31, V's ruling of 2026-11-02) a fixed-weekday day not done is offered first, with a note; before, nothing logged said nothing.
    // Since 2.83 (NEW-283) the note is the card's banner, Carried over from Mon.
    ok(r.late.h2 !== 'Pull' && r.late.note === 'Tue Oct 27 · Planned Mon', '5. nothing logged this week by Tuesday: Monday\'s workout, still to do, is offered first (r68, NEW-31)', r.late);
    // A lifter who has logged nothing yet missed nothing: the routine's first workout is offered as the first, with no such note.
    ok(r.none.h2 === r.late.h2 && r.none.note === 'Tue Oct 27 · Today' && /ANOTHER DAY Pull 6 exercises · planned Tuesday/.test(r.none.offers), '5. nothing logged ever: the same workout is offered first, as the first, nothing is said to be carried over, and the day\'s own is a tap away', r.none);
    ok(r.cycle.note === 'Tue Oct 27 · Done', '5. (a guard) a cycle still says its day is done today', r.cycle);
  }

  // ---- 6. P-S4-9: Bench swapped to Hack Squat ("Swapped to Hack Squat", Undo), then its first set ticked. The toast's Undo stayed:
  // tapped, it put Bench back and moved Hack Squat, with its set, to the end of the workout.
  if (run(6)) {
    const P = await open(FILE, { browser, clock: '2026-10-15T10:00:00' }); pages.push(P);
    const start = () => P.page.evaluate(async () => {
      const L = window.__ironlog; const LB = 0.45359237; const s = L.state; s.settings.onboarded = true; s.settings.unit = 'lb'; delete s.settings.todayStart; s.sessions = []; s.draft = null; L.state = L.normalize(s); L.invalidate();
      L.ACT.startFree(); if (L.ui.modal) L.ACT.mClose(); const d = L.state.draft;
      for (const id of ['bench', 'latPulldown', 'dbCurl']) d.ex.push(L.newBlock(id, { sets: 3, repMin: 8, repMax: 12, rir: 1, rest: 90, inc: 5 * LB }, {}));
      L.saveNow(); L.ui.tab = 'today'; L.render(); await new Promise(q => setTimeout(q, 150));
      L.applyPick({ mode: 'swapBlock', b: 0 }, 'hackSquat'); await new Promise(q => setTimeout(q, 150));
      const t = document.getElementById('toast');
      return { undo: !!(t && !t.hidden && t.querySelector('[data-act="undo"]')), shape: L.state.draft.ex.map(b => b.exId).join() };
    });
    const shape = () => P.page.evaluate(() => window.__ironlog.state.draft.ex.map(b => `${b.exId}${b.sets.some(x => x.done) ? '*' : ''}`).join(' '));
    const a = await start();
    ok(a.undo && a.shape === 'hackSquat,latPulldown,dbCurl', '6. (the case) the swap shows its toast with Undo', a);
    // Hack Squat's first set, its load and reps typed as a lifter types them, then ticked by its button.
    await P.page.fill('[data-f="w"][data-b="0"][data-s="0"]', '135').catch(() => {});
    await P.page.fill('[data-f="r"][data-b="0"][data-s="0"]', '8').catch(() => {});
    await P.page.evaluate(async () => { const L = window.__ironlog; const x = L.state.draft.ex[0].sets[0]; if (!(x.w > 0)) x.w = 135 * 0.45359237; if (!(x.r > 0)) x.r = 8; L.render(); await new Promise(q => setTimeout(q, 100)); });
    await P.page.click('[data-act="sDone"][data-b="0"][data-s="0"]');
    await until(P, () => window.__ironlog.state.draft.ex[0].sets[0].done);
    const after = await P.page.evaluate(() => { const t = document.getElementById('toast'); return { visible: !!(t && !t.hidden), undo: !!(t && !t.hidden && t.querySelector('[data-act="undo"]')), text: t ? t.textContent : '' }; });
    const s1 = await shape();
    ok(s1 === 'hackSquat* latPulldown dbCurl', '6. (the case) Hack Squat\'s first set is ticked', s1);
    ok(!after.undo, '6. once a set is ticked after the swap, the toast no longer offers the swap\'s Undo (r63: it did, and it moved Hack Squat to the end)', after);
    // A guard: the Undo offered and tapped at once still reverses the swap.
    const b = await start();
    if (b.undo) { await P.page.click('#toast [data-act="undo"]'); await until(P, () => window.__ironlog.state.draft.ex[0].exId === 'bench'); }
    ok(b.undo && (await shape()) === 'bench latPulldown dbCurl', '6. (a guard) the swap\'s Undo tapped before anything else puts Bench back in its place', await shape());
    // A guard: Settings' Undo last delete or reset still takes back a delete after other changes.
    const g = await P.page.evaluate(async () => {
      const L = window.__ironlog; const s = L.state; s.draft = null;
      s.sessions = [{ id: 'k1', date: '2026-10-10', dayIdx: 0, dayId: null, dayName: 'A', routineId: '', free: true, notes: '', ex: [{ exId: 'bench', rr: [8, 12], sets: [{ w: 60, r: 8, rir: 2, warm: false, drop: false }] }] }];
      L.state = L.normalize(s); L.invalidate(); L.saveNow();
      L.act(() => { L.state.sessions = L.state.sessions.filter(x => x.id !== 'k1'); }, { undo: true });
      L.act(() => { L.state.settings.timeBudget = 55; });
      L.ui.tab = 'settings'; L.render(); L.ACT.setOpen({ dataset: { g: 'data' } }); await new Promise(q => setTimeout(q, 150));
      const btn = [...document.querySelectorAll('#view [data-act="undo"]')][0]; if (btn) btn.click(); await new Promise(q => setTimeout(q, 200));
      return { back: L.state.sessions.some(x => x.id === 'k1'), budget: L.state.settings.timeBudget };
    });
    ok(g.back && g.budget === 55, '6. (a guard) Settings\' Undo still takes back a delete made before another change, and keeps that change', g);
  }

  // ---- 7. P-S4-5: bench last time: warm-ups 40 x 10 and 60 x 5, three sets of 8 at 100, a drop at 70 for 12. Today its
  // warm-up and drop rows showed no grey reps, and a warm-up's checkmark said "Enter reps first".
  if (run(7)) {
    const P = await open(FILE, { browser, clock: '2026-10-15T10:00:00' }); pages.push(P);
    const setup = () => P.page.evaluate(async () => {
      const L = window.__ironlog; const s = L.state; s.settings.onboarded = true; s.settings.unit = 'kg'; s.settings.autoDone = false; delete s.settings.todayStart; s.draft = null;
      const set = (w, r, k) => ({ w, r, rir: 2, warm: k === 'w', drop: k === 'd' });
      s.sessions = [{ id: 'p1', date: '2026-10-08', dayIdx: 0, dayId: null, dayName: 'A', routineId: '', free: true, notes: '', ex: [{ exId: 'bench', rr: [6, 10], sets: [set(40, 10, 'w'), set(60, 5, 'w'), set(100, 8), set(100, 8), set(100, 8), set(70, 12, 'd')] }] }];
      L.state = L.normalize(s); L.invalidate(); L.saveNow();
      L.ACT.startFree(); if (L.ui.modal) L.ACT.mClose(); await new Promise(q => setTimeout(q, 100));
      const d = L.state.draft;
      d.ex = [L.newBlock('bench', L.planFor('bench', null, null, false, d.date), {}), L.newBlock('dbCurl', { sets: 2, repMin: 8, repMax: 12, rir: 1, rest: 90, inc: 2 }, {})];
      // Each block given two warm-up rows above its sets and a drop row below, as the set number's taps make them.
      for (const b of d.ex) { b.sets = b.sets.filter(x => !x.warm); const t = b.sets[0]; const blank = k => ({ ...JSON.parse(JSON.stringify(t)), w: null, r: null, rir: null, done: false, warm: k === 'w', drop: k === 'd' }); b.sets = [blank('w'), blank('w'), ...b.sets, blank('d')]; }
      L.saveNow(); L.ui.tab = 'today'; L.render(); await new Promise(q => setTimeout(q, 150));
      // A lift after the first is folded to one line since 3.0.
      L.ACT.bOpen({ dataset: { b: '1' } }); await new Promise(q => setTimeout(q, 150));
      const ph = bi => [...document.querySelectorAll(`.sg input[data-f="r"][data-b="${bi}"]`)].map(x => x.placeholder);
      return { bench: ph(0), curl: ph(1), n: d.ex.map(b => b.sets.length) };
    });
    const a = await setup();
    const nb = a.n[0];
    ok(a.bench[0] === '10' && a.bench[1] === '5', '7. bench\'s warm-up rows show last time\'s warm-up reps in grey, 10 and 5 (r63: none)', a.bench);
    ok(a.bench[nb - 1] === '12', '7. bench\'s drop row shows last time\'s drop, 12 (r63: none)', a.bench);
    ok(a.bench.slice(2, nb - 1).every(x => x === '8'), '7. (a guard) its working rows still show last time\'s 8s', a.bench);
    ok(a.curl[0] === '12' && a.curl[1] === '12', '7. a lift done for the first time: its warm-ups show the top of its range, 12', a.curl);
    ok(a.curl[a.n[1] - 1] === a.curl[a.n[1] - 2] && a.curl[a.n[1] - 1] === '8', '7. its drop row the first time takes the set before it (in grey, 8)', a.curl);
    // The first warm-up's load typed, then its checkmark: logged at 10 reps.
    await P.page.fill('.sg input[data-f="w"][data-b="0"][data-s="0"]', '40');
    await P.page.press('.sg input[data-f="w"][data-b="0"][data-s="0"]', 'Tab').catch(() => {});
    await until(P, () => window.__ironlog.state.draft.ex[0].sets[0].w === 40);
    await P.page.click('[data-act="sDone"][data-b="0"][data-s="0"]');
    await until(P, () => window.__ironlog.state.draft.ex[0].sets[0].done);
    const t1 = await P.page.evaluate(() => { const x = window.__ironlog.state.draft.ex[0].sets[0]; const t = document.getElementById('toast'); return { done: !!x.done, r: x.r, w: x.w, toast: t && !t.hidden ? t.textContent : '' }; });
    ok(t1.done && t1.r === 10 && t1.w === 40, '7. the warm-up\'s checkmark logs it at its grey 10 reps (r63: "Enter reps first")', t1);
    // Curl's working set before the drop typed at 10: the drop's grey reps follow it.
    const last = a.n[1] - 2;
    await P.page.fill(`.sg input[data-f="r"][data-b="1"][data-s="${last}"]`, '10');
    await P.page.press(`.sg input[data-f="r"][data-b="1"][data-s="${last}"]`, 'Tab').catch(() => {});
    await until(P, n => document.querySelector(`.sg input[data-f="r"][data-b="1"][data-s="${n}"]`).placeholder === '10', a.n[1] - 1);
    const dropPh = await P.page.evaluate(n => document.querySelector(`.sg input[data-f="r"][data-b="1"][data-s="${n}"]`).placeholder, a.n[1] - 1);
    ok(dropPh === '10', '7. the first time, a drop takes the reps typed in the set before it, 10', dropPh);
    // A warm-up with no load still asks for it: a set is never saved without its load (a guard).
    await P.page.click('[data-act="sDone"][data-b="0"][data-s="1"]');
    await until(P, () => { const t = document.getElementById('toast'); return t && !t.hidden && /weight/.test(t.textContent); });
    const t2 = await P.page.evaluate(() => { const x = window.__ironlog.state.draft.ex[0].sets[1]; const t = document.getElementById('toast'); return { done: !!x.done, toast: t && !t.hidden ? t.textContent : '' }; });
    ok(!t2.done && /Add the weight first/.test(t2.toast), '7. (a guard) a warm-up with no load is not ticked: "Add the weight first"', t2);
  }

  // ---- 8. 363: bench planned 3 x 8-12 at RIR 1, done 60 kg x 10 at RIR 4 three times and a fourth set x 8 at RIR 0. The load
  // goes up because the planned sets were easy; the reason said "RIR 3", the fourth set averaged in.
  if (run(8)) {
    const P = await open(FILE, { browser, clock: '2026-10-15T10:00:00' }); pages.push(P);
    const r = await P.page.evaluate(() => {
      const L = window.__ironlog; const s = L.state; s.settings.onboarded = true; s.settings.unit = 'kg';
      const plan = { sets: 3, repMin: 8, repMax: 12, rir: 1, rest: 90, inc: 2.5 };
      const one = (sets, scale) => {
        s.settings.rirScale = scale; s.draft = null;
        s.sessions = [{ id: 'q1', date: '2026-10-08', dayIdx: 0, dayId: null, dayName: 'A', routineId: '', free: true, notes: '', ex: [{ exId: 'bench', rr: [8, 12], sets: sets.map(([r, rir]) => ({ w: 60, r, rir, warm: false, drop: false })) }] }];
        // A 2.5 kg step set on the bench (the default by equipment is 5 kg since r68, past this jump's cap from 60).
        L.state = L.normalize(s); L.state.exercises.find(e => e.id === 'bench').inc = 2.5; L.invalidate(); return L.suggest('bench', plan).text;
      };
      return { extra: one([[10, 4], [10, 4], [10, 4], [8, 0]], 'rir'), plain: one([[10, 4], [10, 4], [10, 4]], 'rir'), rpe: one([[10, 4], [10, 4], [10, 4], [8, 0]], 'rpe') };
    });
    ok(/RIR 4 at 60\skg, and your plan asks for 1\./.test(r.extra), '8. a fourth set past the plan is left out of the reason: "RIR 4 at 60 kg" (r63: "RIR 3")', r.extra);
    ok(/RIR 4 at 60\skg, and your plan asks for 1\./.test(r.plain), '8. (a guard) three planned sets at RIR 4 say RIR 4, as before', r.plain);
    ok(/RPE 6 at 60\skg, and your plan asks for RPE 9\./.test(r.rpe), '8. the same reason in RPE: RPE 6 (r63: RPE 7)', r.rpe);
  }

  // ---- 9. A-4: the caches built on Sunday were read on Monday until the log next changed. wide.js's histories, read
  // just before midnight, just after it with nothing done, and after the caches are dropped by hand: the second must be
  // the third (r63 read Sunday's weeks and gaps there).
  if (run(9)) {
    const { wide, midnightRun } = require('./wide');
    const P = await open(FILE, { browser, clock: '2026-10-11T12:00:00' }); pages.push(P);
    const LIB = await P.page.evaluate(() => window.__ironlog.libExercises());
    let same = 0, turned = 0, first = null; const N = 12;
    for (let i = 0; i < N; i++) {
      const h = wide(64000 + i, LIB);
      const o = (await midnightRun(P, h)).map(x => x[0]);
      if (o[1] === o[2]) same++;
      else if (!first) { const a = JSON.parse(o[1]), b = JSON.parse(o[2]); const k = Object.keys(b).find(q => a[q] !== b[q]); first = { seed: 64000 + i, key: k, stale: String(a[k]).slice(0, 300), fresh: String(b[k]).slice(0, 300) }; }
      if (o[0] !== o[2]) turned++;
    }
    ok(same === N, `9. a page open from Sunday into Monday reads Monday as it is, with nothing changed since (${same} of ${N}; r63 kept Sunday's readings)`, first);
    ok(turned > N / 2, `9. (the case) Monday reads differently from Sunday (${turned} of ${N})`);
    // What the lifter sees: bench last done Sep 22, Stats drawn on Oct 20 (4 weeks) and again just after midnight (past
    // 4 weeks, a break) with nothing changed.
    const v = await P.page.evaluate(async () => {
      const L = window.__ironlog; const s = L.state; s.settings.onboarded = true; s.draft = null; s.settings.hidden = [];
      const mk = (id, date, w) => ({ id, date, dayIdx: 0, dayId: null, dayName: 'A', routineId: '', free: true, notes: '', ex: [{ exId: 'bench', rr: [6, 10], sets: [0, 1, 2].map(() => ({ w, r: 8, rir: 2, warm: false, drop: false })) }] });
      s.sessions = [mk('a1', '2026-08-25', 80), mk('a2', '2026-09-01', 82.5), mk('a3', '2026-09-08', 85), mk('a4', '2026-09-15', 85), mk('a5', '2026-09-22', 87.5)];
      L.state = L.normalize(s); L.invalidate(); L.saveNow(); L.ui.tab = 'dash'; L.render();
      return true;
    });
    const read = () => P.page.evaluate(() => { const L = window.__ironlog; L.render(); return JSON.stringify([L.daysOff('bench'), L.coach(), L.IDX().exStats, L.weekStats(), L.liftRead('bench'), document.getElementById('view').innerText]); });
    await P.page.clock.setFixedTime(new Date('2026-10-20T23:59:00'));
    await P.page.evaluate(() => window.__ironlog.invalidate());
    await read();
    await P.page.clock.setFixedTime(new Date('2026-10-21T00:01:00'));
    const stale = await read();
    await P.page.evaluate(() => window.__ironlog.invalidate());
    const fresh = await read();
    ok(v && stale === fresh, '9. Stats drawn just after midnight reads the new day as Stats drawn after a change does', (() => { let i = 0; while (i < stale.length && stale[i] === fresh[i]) i++; return { stale: stale.slice(Math.max(0, i - 60), i + 200), fresh: fresh.slice(Math.max(0, i - 60), i + 200) }; })());
  }

  // ---- 10. F2: a lifter in lb pastes notes with bench in kg, a row in lb and squat with no unit. r63 read the first
  // unit named as the whole note's: kg chosen and stated as known, squat 225 saved as 225 kg (about 496 lb), no warning.
  if (run(10)) {
    const P = await open(FILE, { browser, clock: '2026-10-25T10:00:00' }); pages.push(P);
    const imp = async (text, pick) => {
      await P.page.evaluate(() => { const L = window.__ironlog; if (L.ui.modal) L.ACT.mClose(); L.ui.modal = null; const s = L.state; s.settings.onboarded = true; s.settings.unit = 'lb'; s.sessions = []; s.draft = null; L.state = L.normalize(s); L.invalidate(); L.saveNow(); L.ui.pages = []; L.ui.tab = 'settings'; L.render(); L.ACT.setOpen({ dataset: { g: 'data' } }); });
      await P.page.click('#view [data-act="impOpen"]');
      await P.page.fill('#impText', text);
      await P.page.click('#modal [data-act="impRead"]');
      await P.page.waitForSelector('#modal [data-act="impGo"]', { timeout: 5000 }).catch(() => {});
      const pv = await P.page.evaluate(() => { const m = window.__ironlog.ui.modal; return { unit: m && m.unit, unitKnown: m && m.unitKnown, text: document.getElementById('modal').innerText.replace(/\s+/g, ' ') }; });
      if (pick) { await P.page.click(`#modal [data-act="impUnit"][data-v="${pick}"]`); await until(P, v => window.__ironlog.ui.modal && window.__ironlog.ui.modal.unit === v, pick); }
      await P.page.click('#modal [data-act="impGo"]');
      await until(P, () => window.__ironlog.state.sessions.length > 0);
      const kg = await P.page.evaluate(() => { const L = window.__ironlog; const o = {}; for (const s of L.state.sessions) for (const b of s.ex) o[L.EX(b.exId).name] = b.sets.map(x => Math.round(x.w * 100) / 100); return o; });
      return { pv, kg };
    };
    const LB = 0.45359237;
    const a = await imp('Oct 20\nBench press 100kg x 5, 100kg x 5\nBarbell row 135lb x 8\nSquat 225 x 5, 225 x 5\n');
    ok(a.pv.unit === 'lb' && a.pv.unitKnown === false, '10. notes naming kg on one line, lb on another and no unit on a third start on the app\'s unit, lb, not stated as known (r63: kg, known)', a.pv);
    ok(/both kg and lb/i.test(a.pv.text), '10. the sheet says the notes name both units, so the lifter checks', a.pv.text.slice(0, 400));
    const sq = Object.keys(a.kg).find(k => /squat/i.test(k)), bp = Object.keys(a.kg).find(k => /bench/i.test(k)), rw = Object.keys(a.kg).find(k => /row/i.test(k));
    ok(rw && Math.abs(a.kg[rw][0] - Math.round(135 * LB * 100) / 100) < 0.01, '10. (a guard) the row, in lb on its line, is saved in lb', a.kg);
    ok(sq && Math.abs(a.kg[sq][0] - Math.round(225 * LB * 100) / 100) < 0.01 && bp && a.kg[bp][0] === 100, '10. saved as written: bench 100 kg, squat 225 lb (r63: squat 225 kg)', a.kg);
    // Guards: a note in kg alone still starts on kg and says so; one that names no unit asks as before.
    const k = await imp('Oct 20\nBench press 100kg x 5\nSquat 140 x 5\n');
    ok(k.pv.unit === 'kg' && k.pv.unitKnown === true && !/both kg and lb/i.test(k.pv.text), '10. (a guard) notes naming kg alone start on kg, known', k.pv);
    const n0 = await imp('Oct 20\nBench press 185 x 5\n');
    ok(n0.pv.unit === 'lb' && n0.pv.unitKnown === false && /doesn't say which/.test(n0.pv.text), '10. (a guard) notes naming no unit start on the app\'s and ask', n0.pv);
  }

  // ---- 11. 302: the ready-made routines rested most isolation lifts 45 or 60 s; Singer 2024 found a small benefit to growth
  // past 60 s and none detected past 90 s. V (2026-10-25): 90 s, easy to change.
  if (run(11)) {
    const read = async file => {
      const P = await open(file, { browser, clock: '2026-10-15T10:00:00' }); pages.push(P);
      return P.page.evaluate(() => {
        const L = window.__ironlog;
        const keys = L.TEMPLATES.filter(t => !t.hidden).map(t => t.key);
        // The minutes each routine's line says on the templates sheet.
        L.state.settings.onboarded = true; L.openModal({ kind: 'templates', from: 'plan' });
        const mins = Object.fromEntries([...document.querySelectorAll('#modal [data-k][data-act="tplPick"], #modal .tpl[data-k]')].map(b => [b.dataset.k, (((b.querySelector('.tpl-m') || b.querySelector('.tpl-w') || b.querySelector('.a > span') || {}).textContent || '').split(' · ').pop()).match(/(\d+)(?: to (\d+))?\smin/)]).map(([k, m]) => [k, m ? +(m[2] || m[1]) : null]));
        return { keys, made: keys.map(k => L.routineFromTemplate(k)), iso: Object.fromEntries(L.libExercises().map(e => [e.id, !L.isCompound(e)])), mins };
      });
    };
    const was = await read('baselines/r63.html'), now = await read(FILE);
    const items = R => R.days.flatMap(d => d.items);
    const rows = [];
    now.made.forEach((R, i) => items(R).forEach((it, j) => rows.push({ key: now.keys[i], exId: it.exId, iso: now.iso[it.exId], now: it.rest, was: items(was.made[i])[j] && items(was.made[i])[j].rest })));
    const isoShort = rows.filter(r => r.iso && r.now < 90);
    ok(rows.length > 100 && !isoShort.length, `11. every isolation lift in the ready-made routines rests 90 s or more (r63: ${rows.filter(r => r.iso && r.was < 90).length} under 90)`, isoShort.slice(0, 6));
    ok(rows.every(r => (r.iso && r.was < 90 ? r.now === 90 : r.now === r.was)), '11. each one under 90 s is raised to 90 s exactly; compound lifts and isolation lifts at 90 s or more keep their rest', rows.filter(r => !(r.iso && r.was < 90 ? r.now === 90 : r.now === r.was)).slice(0, 6));
    // The templates sheet says the longer days: no routine's minutes fall, and those whose rests rose say more in all.
    const raised = now.keys.filter(k => rows.some(r => r.key === k && r.now > r.was));
    const fell = now.keys.filter(k => !(now.mins[k] >= was.mins[k]));
    const sum = ks => ks.reduce((a, k) => a + (now.mins[k] || 0) - (was.mins[k] || 0), 0);
    ok(raised.length && !fell.length && sum(raised) > 0, `11. the templates sheet's minutes follow: none falls, and the routines whose rests rose say ${sum(raised)} minutes more in all`, { was: was.mins, now: now.mins });
    // Copies made before r64, untouched, still read as ready-made: Recently deleted leaves them out, and a first run replaces the starter.
    const P = await open(FILE, { browser, clock: '2026-10-15T10:00:00', realStarter: true }); pages.push(P);
    const c = await P.page.evaluate(old => {
      const L = window.__ironlog;
      const plain = old.map(R => L.plainTemplate(R));
      const ul4 = old[old.length - 1];
      const starter = L.starterSigs().includes(L.routineSig(ul4));
      // A phone's routine as r63 made it keeps its rests through a load (a migration never overwrites a value the lifter has).
      const s = L.state; s.routines = [JSON.parse(JSON.stringify(ul4))]; s.activeRoutineId = ul4.id; L.state = L.normalize(s);
      const kept = JSON.stringify(L.state.routines[0].days.map(d => d.items.map(it => it.rest))) === JSON.stringify(ul4.days.map(d => d.items.map(it => it.rest)));
      // One changed by the lifter is theirs, as before (a guard).
      const mine = JSON.parse(JSON.stringify(ul4)); mine.days[0].items[0].sets = 9;
      return { plain, starter, kept, mine: L.plainTemplate(mine) };
    }, [...was.made, was.made[now.keys.indexOf('ul4')]]);
    ok(c.plain.every(Boolean), '11. each ready-made routine as r63 made it, untouched, still reads as ready-made', c.plain);
    ok(c.starter, '11. r63\'s untouched starter, Upper / lower, is still the starter a first run replaces');
    ok(c.kept && !c.mine, '11. (a guard) a routine on a phone keeps its rests, and one the lifter changed is theirs', c);
  }

  // ---- 12. NEW-4: a missed set "counts toward no volume, PR, estimate, or target" (the Guide) and "no volume, PRs, or
  // targets" (the toast), while the next target reads it as a set short of the range and so never steps the load up.
  if (run(12)) {
    const P = await open(FILE, { browser, clock: '2026-10-15T10:00:00' }); pages.push(P);
    const r = await P.page.evaluate(async () => {
      const L = window.__ironlog; const s = L.state; s.settings.onboarded = true; L.saveNow();
      L.openModal({ kind: 'guide', open: '' }); document.querySelectorAll('#modal details').forEach(d => { d.open = true; });
      const guide = [...document.querySelectorAll('#modal p')].map(p => p.textContent.replace(/\s+/g, ' ')).find(t => /^A Missed Set/.test(t)) || '';
      L.ACT.mClose();
      L.ACT.startFree(); await new Promise(q => setTimeout(q, 120));
      const d = L.state.draft; d.ex = [L.newBlock('bench', L.planFor('bench', null, null, false, d.date), {})];
      Object.assign(d.ex[0].sets[0], { w: 100, r: 0 }); L.render(); await new Promise(q => setTimeout(q, 120));
      document.querySelector('[data-act="sDone"][data-b="0"][data-s="0"]').click(); await new Promise(q => setTimeout(q, 200));
      const t = document.getElementById('toast');
      return { guide, toast: t ? t.textContent : '', missed: !!d.ex[0].sets[0].done };
    });
    ok(r.guide && !/target/.test(r.guide.replace(/next target[^.]*/, '')) && /never (goes|go) up|never earns a step up|short of the range/.test(r.guide), '12. the Guide says a missed set counts toward no volume or PR and keeps the load from going up (r63: "no ... target")', r.guide);
    // Since r72 (NEW-66) "never earns a step up": under 387-B3 a step earned before a missed set still stands, so "keeps the load from going up" read false there.
    // Since 2.68 (V, 2026-11-14: no over-explaining) the toast says only what the tap did; the Guide, above, says what a missed set counts toward.
    ok(r.missed && r.toast.trim() === 'Logged as missed.', '12. the toast as a 0 is ticked says what the tap did, "Logged as missed.", and the Guide the rest (r63: "no volume, PRs, or targets"; r64 to 2.67: "never earns a step up")', r.toast);
  }

  // ---- 13. R-6: bench 200 x 3 (estimate 211.8), then 185 x 8 (229.7): the board's best estimate is 185 x 8's, the PR list
  // called it a Rep PR, since no earlier set fell in its band (6 to 10 reps to failure).
  if (run(13)) {
    const P = await open(FILE, { browser, clock: '2026-10-25T10:00:00' }); pages.push(P);
    const r = await P.page.evaluate(() => {
      const L = window.__ironlog; const s = L.state; s.settings.onboarded = true; s.settings.unit = 'lb';
      const LB = 0.45359237;
      const mk = (id, date, w, reps) => ({ id, date, dayIdx: 0, dayId: null, dayName: 'A', routineId: '', free: true, notes: '', ex: [{ exId: 'bench', rr: [3, 8], sets: reps.map(r => ({ w: w * LB, r, rir: 0, warm: false, drop: false })) }] });
      const one = sess => {
        s.sessions = sess; L.state = L.normalize(s); L.invalidate();
        const prs = L.IDX().prs.filter(p => p.exId === 'bench');
        const est = (L.allTimeBests('bench') || {}).est;
        // The toast as the second session's set is ticked, with the first session alone in the log.
        s.sessions = sess.slice(0, 1); L.state = L.normalize(s); L.invalidate();
        const liveFirst = L.livePR('bench', { w: sess[1].ex[0].sets[0].w, r: sess[1].ex[0].sets[0].r, rir: 0, warm: false, drop: false, done: true }, '2026-10-25');
        s.sessions = sess; L.state = L.normalize(s); L.invalidate();
        return { prs: prs.map(p => ({ sid: p.sid, type: p.type, value: p.value && Math.round(p.value / LB * 10) / 10, prev: p.prev && Math.round(p.prev / LB * 10) / 10, big: p.big })), board: est && Math.round(est.v / LB * 10) / 10, live: liveFirst };
      };
      return { up: one([mk('a', '2026-10-11', 200, [3]), mk('b', '2026-10-18', 185, [8])]), down: one([mk('a', '2026-10-11', 200, [3]), mk('c', '2026-10-18', 150, [10])]) };
    });
    const b = r.up.prs.find(p => p.sid === 'b');
    ok(b && b.type === 'e1RM' && Math.abs(b.value - 229.7) < 0.2 && Math.abs(b.prev - 211.8) < 0.2 && b.big && Math.abs(r.up.board - b.value) < 0.05, '13. 185 x 8 after 200 x 3 is a best-estimate PR in the list, 229.7 over 211.8, as the board shows it (r63: Rep PR)', r.up);
    ok(r.up.live === 'Best', '13. ticked live, after 200 x 3 alone, the toast calls 185 x 8 a best estimate too (r63: Rep PR)', r.up);
    const c = r.down.prs.find(p => p.sid === 'c');
    ok(!c || c.type !== 'e1RM', '13. (a guard) 150 x 10 after 200 x 3, an estimate of 200, is no best-estimate PR', r.down);
  }

  // ---- 14. R-7: bench last done Oct 20, 2025, read on Oct 25, 2026: "Last (Oct 20): ..." read as five days ago.
  if (run(14)) {
    /* The session from another year is within six months of today, so its lift is read as usual: since 2.47 a lift a
       year off starts fresh with no Last line (NEW-110), which is where this check first put it (Oct 20, 2025 read on
       Oct 25, 2026). Dec 20, 2025 read on Feb 10, 2026 is another year, seven weeks back. */
    const P = await open(FILE, { browser, clock: '2026-02-10T10:00:00' }); pages.push(P);
    const r = await P.page.evaluate(() => {
      const L = window.__ironlog; const s = L.state; s.settings.onboarded = true; s.settings.unit = 'kg';
      const plan = { sets: 3, repMin: 6, repMax: 10, rir: 1, rest: 120, inc: 2.5 };
      const one = (date, ex) => { s.draft = null; s.sessions = [{ id: 'y1', date, dayIdx: 0, dayId: null, dayName: 'A', routineId: '', free: true, notes: '', ex: [{ exId: ex, rr: [6, 10], sets: [0, 1, 2].map(() => ({ w: 60, r: 8, rir: 2, warm: false, drop: false })) }] }]; L.state = L.normalize(s); L.invalidate(); return L.suggest(ex, plan).last || L.suggest(ex, plan).text; };
      return { old: one('2025-12-20', 'bench'), now: one('2026-02-03', 'bench'), hold: one('2025-12-20', 'plank') };
    });
    ok(/^Last \(Dec 20, 2025\b/.test(r.old), '14. a session of another year says its year: "Last (Dec 20, 2025 ..." (r63: "Last (Dec 20")', r);
    ok(/^Last \(Dec 20, 2025\b/.test(r.hold), '14. and a timed hold\'s Last line too', r.hold);
    ok(/^Last \(Feb 3\b(?!, 20)/.test(r.now), '14. (a guard) one this year says the day alone, as before', r.now);
  }

  // ---- 15. A-6 and 339 o: the list judged a session as a whole and the toast a set alone, each with its own copy of the
  // rules (its bands from the lift's current stretch, a band's first set, a block of drop sets alone read otherwise).
  if (run(15)) {
    const { wide } = require('./wide');
    const P = await open(FILE, { browser, clock: '2026-10-11T12:00:00' }); pages.push(P);
    const LIB = await P.page.evaluate(() => window.__ironlog.libExercises());
    const N = +process.env.R64_N15 || 24; let n = 0, same = 0; const off = [];
    for (let i = 0; i < N; i++) {
      const h = wide(64100 + i, LIB);
      await P.page.clock.setFixedTime(new Date(h.today + 'T12:00:00'));
      // Effort read as typed, every set rated: a blank is read as the lift's usual, and Corrected RIR from the whole log,
      // both of which the list reads with the log as it is now and the toast with the log as it was (cases below hold blanks).
      const r = await P.page.evaluate(raw => {
        const L = window.__ironlog; const all = L.normalize(JSON.parse(raw)); all.draft = null; delete all.settings.rirMode;
        for (const x of all.sessions) for (const b of x.ex) for (const t of b.sets) if (t.rir == null) t.rir = 2;
        L.state = all; L.invalidate();
        const byS = {}; for (const p of L.IDX().prs) if (p.big) byS[p.sid + '|' + p.exId] = p.type === 'e1RM' ? 'Best' : p.type;
        const rank = { 'Weight PR': 3, Best: 2, 'Rep PR': 1, 'Time PR': 1 };
        const sess = [...all.sessions].sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0));
        let n = 0, same = 0; const off = [];
        for (const x of sess) {
          // Two sessions on one day are ordered by their start time in the list; the toast's log is cut by date, so they are left out.
          if (sess.some(y => y.date === x.date && y.id !== x.id)) continue;
          L.state = { ...all, sessions: all.sessions.filter(y => y.date < x.date) }; L.invalidate();
          for (const b of x.ex) {
            // A lift done twice in a session, or marked New machine or gym (which the toast reads from the workout open), is left out.
            if (x.ex.filter(c => c.exId === b.exId).length > 1 || b.nw) continue;
            // Each set as the gym says it, after the session's earlier working sets (2.75: ruling 17 with them included).
            let best = null; const before = [];
            for (const t of b.sets) { if (t.warm || t.drop || !(t.r > 0)) continue; const k = L.livePR(b.exId, { ...t, done: true }, x.date, before); before.push({ ...t, done: true }); if (k && (!best || rank[k] > rank[best])) best = k; }
            const want = byS[x.id + '|' + b.exId] || null, norm = k => (k === 'Time PR' ? 'Rep PR' : k);
            n++; if (norm(want) === norm(best)) same++; else if (off.length < 3) off.push({ date: x.date, ex: b.exId, list: want, toast: best, sets: b.sets.map(t => [t.w, t.r, t.rir, t.warm ? 'w' : t.drop ? 'd' : '']) });
          }
        }
        return { n, same, off };
      }, JSON.stringify(h.raw));
      n += r.n; same += r.same; for (const o of r.off) if (off.length < 6) off.push({ seed: 64100 + i, ...o });
    }
    ok(n > 400 && same === n, `15. every session's counted PR in the list is the biggest the toast named for its sets (${same} of ${n} across ${N} histories; r63: the list named a best estimate counted by another set's strength)`, off);
    // A block of drop sets alone, and a blank effort on the board, in the list and in the toast.
    const c = await P.page.evaluate(() => {
      const L = window.__ironlog; const s = L.state; s.settings.onboarded = true; s.settings.unit = 'kg'; delete s.settings.rirMode; s.draft = null;
      const mk = (id, date, sets) => ({ id, date, dayIdx: 0, dayId: null, dayName: 'A', routineId: '', free: true, notes: '', ex: [{ exId: 'bench', rr: [6, 10], sets }] });
      const set = (w, r, rir, drop) => ({ w, r, rir, warm: false, drop: !!drop });
      const read = sess => { s.sessions = sess; L.state = L.normalize(s); L.invalidate(); return L.IDX().prs.filter(p => p.exId === 'bench').map(p => ({ sid: p.sid, type: p.type, big: p.big, value: p.value != null ? Math.round(p.value * 10) / 10 : null })); };
      const drop = read([mk('d1', '2026-10-01', [set(80, 8, 2), set(80, 8, 2)]), mk('d2', '2026-10-05', [set(90, 8, 2, true)])]);
      const board = () => { const e = (L.allTimeBests('bench') || {}).est; return e ? { v: Math.round(e.v * 10) / 10, date: e.date } : null; };
      const dropBoard = board();
      // Rated sets of 100 x 8 (124.1 by weight and reps), then 97.5 x 10 with the effort left blank: 130 by weight and reps, a
      // best estimate past every earlier one, not a heavier load. No rating is read for a record (V, 2026-12-26).
      const base = [mk('b1', '2026-09-20', [set(100, 8, 2), set(100, 8, 2)]), mk('b2', '2026-09-27', [set(100, 8, 2), set(100, 8, 2)])];
      const blank = read([...base, mk('b3', '2026-10-04', [set(97.5, 10, null)])]);
      const blankBoard = board();
      s.sessions = base; L.state = L.normalize(s); L.invalidate();
      const toast = L.livePR('bench', { w: 97.5, r: 10, rir: null, warm: false, drop: false, done: true }, '2026-10-04');
      const beat = L.prBeat('bench', { w: 97.5, r: 10, rir: null, warm: false, drop: false, done: true }, '2026-10-04');
      return { drop, dropBoard, blank, blankBoard, toast, beat };
    });
    ok(!c.drop.some(p => p.sid === 'd2') && c.dropBoard && c.dropBoard.date === '2026-10-01', '15. a block of drop sets alone makes no PR in the list and no record on the board, as no drop set feeds one (r63: a Weight PR)', c);
    const b3 = c.blank.find(p => p.sid === 'b3');
    ok(b3 && b3.type === 'e1RM' && Math.abs(b3.value - 130) < 0.05 && b3.big && c.toast === 'Best' && c.blankBoard && c.blankBoard.date === '2026-10-04' && Math.abs(c.blankBoard.v - b3.value) < 0.05 && /Best estimate 130\skg, was 124\b/.test(c.beat), '15. 97.5 x 10 with its effort blank is read by its weight and reps alike by the board, the list and the toast, one number (130)', c);
  }

  // ---- 16. NEW-5: bench at 185 x 8 x 3 before a break; the first set back 165 x 8, the next sets moved up to 175 and 185.
  // The next target was "Beat 8 reps in one set at 185 lb" with three sets planned. V's choice: 185 for 8+ in every set.
  if (run(16)) {
    const P = await open(FILE, { browser, clock: '2026-10-26T10:00:00' }); pages.push(P);
    const r = await P.page.evaluate(() => {
      const L = window.__ironlog; const S = L.state; const LB = 0.45359237; S.settings.onboarded = true; S.settings.unit = 'lb';
      const mk = (id, date, sets) => ({ id, date, dayIdx: 0, dayId: null, dayName: 'A', routineId: '', free: true, notes: '', ex: [{ exId: 'bench', rr: [6, 10], sets: sets.map(([w, r, rir]) => ({ w: w * LB, r, rir, warm: false, drop: false })) }] });
      const plan = { sets: 3, repMin: 6, repMax: 10, rir: 1, rest: 120, inc: 5 * LB };
      const before = [mk('a', '2026-08-10', [[185, 8, 1], [185, 8, 1], [185, 7, 1]]), mk('b', '2026-08-17', [[185, 8, 1], [185, 8, 1], [185, 8, 1]]), mk('c', '2026-08-24', [[185, 8, 1], [185, 8, 1], [185, 7, 1]])];
      const one = back => { S.sessions = [...before, mk('d', '2026-10-19', back)]; S.draft = null; L.state = L.normalize(S); L.invalidate(); const g = L.suggest('bench', plan); return { lb: Math.round(g.w / LB * 10) / 10, text: g.text, target: g.target }; };
      return { climb: one([[165, 8, null], [175, 8, null], [185, 8, null]]), two: one([[165, 8, 2], [185, 9, 1], [185, 7, 1]]), full: one([[185, 8, 1], [185, 8, 1], [185, 8, 1]]) };
    });
    ok(r.climb.lb === 185 && /^185\slb for 8\+ reps in every set$/.test(r.climb.target) && !/in one set/.test(r.climb.text), '16. 165, 175 and 185 x 8 after the break: 185 lb for 8+ reps in every set next (r64 before: "Beat 8 reps in one set at 185 lb")', r.climb);
    ok(r.two.lb === 185 && /^185\slb for 7\+ reps in every set$/.test(r.two.target), '16. two sets at 185 (9 and 7) of three: 185 for 7+ in every set, the fewest done there', r.two);
    ok(r.full.lb === 185 && /over 3 sets/.test(r.full.target), '16. (a guard) every planned set at 185: the usual target over 3 sets', r.full);
  }

  // ---- 17. NEW-6: meadows row kept in kg, 22.45 kg (49.5 lb), shown in lb on a 10 lb step, every set past the top of
  // 10-15: one whole step is 60, about 7 reps at first, which two thirds of the 10 allows, and the target says so (2.97).
  // r64's R-2 fix cut it to 50, "add 0.5 lb".
  if (run(17)) {
    const P = await open(FILE, { browser, clock: '2026-10-26T10:00:00' }); pages.push(P);
    const r = await P.page.evaluate(() => {
      const L = window.__ironlog; const S = L.state; const LB = 0.45359237; S.settings.onboarded = true; S.settings.unit = 'lb'; S.draft = null;
      const mk = (id, date, w, reps) => ({ id, date, dayIdx: 0, dayId: null, dayName: 'A', routineId: '', free: true, notes: '', ex: [{ exId: 'meadowsRow', rr: [10, 15], sets: reps.map(r => ({ w, r, rir: 1, warm: false, drop: false })) }] });
      const plan = { sets: 2, repMin: 10, repMax: 15, rir: 1, rest: 90, inc: 10 * LB };
      S.sessions = [mk('a', '2026-10-12', 22.45, [15, 15]), mk('b', '2026-10-19', 22.45, [16, 16])]; L.state = L.normalize(S); L.invalidate();
      const g = L.suggest('meadowsRow', plan);
      return { lb: Math.round(g.w / LB * 10) / 10, text: g.text, target: g.target };
    });
    ok(r.lb === 60 && !/add 0\.5\slb/.test(r.text) && /^60\slb for 10-15 reps, 7 or more at first$/.test(r.target), '17. 49.5 lb at the top of the range on a 10 lb step: 60, one whole step, 7 or more at first, never "add 0.5 lb" (r64\'s R-2 fix before NEW-6 said so)', r);
  }

  const errors = pages.flatMap(P => P.errors);
  ok(!errors.length, 'no page errors', errors.slice(0, 4));
  await browser.close();
  console.log(fails.length ? `${fails.length} FAILED` : 'ALL PASS');
  process.exit(fails.length ? 1 : 0);
})().catch(e => { console.log('FAIL crash', e && e.stack || e); process.exit(1); });
