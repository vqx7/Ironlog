// r46: the r45 quality check. One 4-week window for sessions and PRs on
// every screen, the 4 weeks before only when the log covers them, adherence
// counting sessions as the ring and streak do, a rest week with no ring, the
// draft synced after the sessions, an edit replaced from another device said
// so, and two speed-ups that must not change a thing (dates, week counts).
const { open } = require('./h');
const fails = []; const ok = (c, m, x) => { if (!c) { fails.push(m); console.log('FAIL', m, x !== undefined ? JSON.stringify(x).slice(0, 600) : ''); } else console.log('ok  ', m); };
const wait = ms => new Promise(r => setTimeout(r, ms));
const CLOCK = '2026-10-14T10:00:00';

(async () => {
  const { engine } = require('./h');
  const browser = await engine.launch();

  // ---- 1. Counts: Today's PR tile, the Stats tiles and Recent PRs read one window.
  {
    const P = await open('index.html', { browser, clock: CLOCK });
    const r = await P.page.evaluate(() => { const L = window.__ironlog; L.state.settings.onboarded = true; L.makeDemo(); L.state.settings.hidden = []; L.saveNow();
      L.ui.tab = 'today'; L.render(); const tile = [...document.querySelectorAll('.tile')].find(t => /with a PR/.test(t.textContent));
      const today = tile && { n: tile.querySelector('.tv').textContent, l: tile.querySelector('.tl').textContent };
      L.ui.tab = 'dash'; L.render(); const kp = [...document.querySelectorAll('.stile')].map(k => ({ v: k.querySelector('.stv').textContent, l: k.querySelector('.stl').textContent + (k.querySelector('.sts') ? ' ' + k.querySelector('.sts').textContent : '') }));
      const head = [...document.querySelectorAll('#sec-records .sgrp')].map(g => g.textContent).find(t => /^Last \d+ Weeks/.test(t)) || '';
      const prsSub = (document.querySelector('[data-sk="dash:prs"] .sec-s, [data-sk="dash:prs"] summary') || {}).textContent || document.getElementById('view').textContent.match(/Recent PRs\s*([^A-Z]*?in 4 weeks)/)?.[1];
      const R4 = L.recent4w(); const first = L.sortedSessions()[0].date;
      return { today, kp, prsSub, head, R4: { sess: R4.sess, prs: R4.prs.length, lifts: new Set(R4.prs.map(p => p.exId)).size, back: R4.back }, first, view: document.getElementById('view').textContent.replace(/\s+/g, ' ') }; });
    const prT = r.kp.find(k => /with a PR/.test(k.l));
    // Since 2.90 (NEW-317) both count the lifts with a PR, each lift once, over the same 4 weeks.
    const prT2 = r.kp.find(k => /with a PR/.test(k.l));
    ok(r.today && /with a PR, 4\u00a0wk$/.test(r.today.l) && prT2 && r.today.n === prT2.v && +prT2.v === r.R4.lifts && r.R4.lifts < r.R4.prs, 'Today\'s PR tile and the Stats tile: the same 4 weeks, the same number of lifts', { today: r.today, prT2, R4: r.R4 });
    ok(r.head === `Last 4 Weeks, ${r.R4.lifts} Lifts`, 'Records counts the same 4 weeks, the same lifts', r.head);
    // The demo log starts 51 days back: under 8 weeks, so no "4 weeks before".
    ok(r.first > '2026-08-20' && !r.R4.back && prT && !/before/.test(prT.l), 'a log under 8 weeks old gives no 4 weeks before (it would compare against a part of a month)', { first: r.first, prT });
    const r2 = await P.page.evaluate(() => { const L = window.__ironlog; const s = L.state.sessions; const o = JSON.parse(JSON.stringify(s[0])); o.id = 'old1'; o.date = '2026-08-19'; s.push(o); L.state = L.normalize(L.state); L.invalidate(); L.ui.tab = 'dash'; L.render();
      const R = L.recent4w(); const d56 = L.addDays(L.today(), -55), d28 = L.addDays(L.today(), -27);
      const was = new Set(L.IDX().prs.filter(p => p.big && p.date >= d56 && p.date < d28).map(p => p.exId)).size;
      const t = [...document.querySelectorAll('.stile')].find(k => /with a PR/.test(k.textContent));
      return { back: R.back, was, l: t && t.querySelector('.sts') ? t.querySelector('.sts').textContent : null, aria: t && t.getAttribute('aria-label') }; });
    ok(r2.back && r2.l === `${r2.was} the 4\u00a0wk before` && new RegExp(`, ${r2.was} in the 4 weeks before\\.`).test(r2.aria), 'a log reaching back 8 weeks gives the 4 weeks before on the PR tile: the lifts with a PR then', r2);
    ok(!P.errors.length, 'no page errors (counts)', P.errors);
    await P.ctx.close();
  }

  // ---- 2. Adherence counts sessions (a two-a-day is two), as the ring, This week and the streak do; week counts unchanged by the cache.
  {
    const P = await open('index.html', { browser, clock: CLOCK });
    const r = await P.page.evaluate(() => { const L = window.__ironlog; const s = L.state; s.settings.onboarded = true;
      const R = L.activeRoutine(); const days = R.days.filter(d => !d.rest); const per = L.plannedPerWeek(R);
      const mk = (id, date, t) => ({ id, date, t, dayIdx: R.days.indexOf(days[0]), dayId: days[0].id, dayName: days[0].name, routineId: R.id, notes: '', ex: [{ exId: 'bench', sets: [{ w: 60, r: 8, rir: 1, done: true }] }] });
      // Four full weeks before this one, each with per-1 days of which one is a two-a-day: per sessions a week.
      s.sessions = []; let n = 0;
      for (let k = 1; k <= 5; k++) { const ws = L.addDays(L.weekStart(L.today()), -7 * k); for (let d = 0; d < per - 1; d++) s.sessions.push(mk('a' + n++, L.addDays(ws, d))); s.sessions.push(mk('a' + n++, L.addDays(ws, 0), '18:00')); }
      L.state = L.normalize(s); L.invalidate(); L.ui.tab = 'dash'; L.ui.folds['dash:consistency'] = true; L.render();
      const brute = ws => { const e = L.addDays(ws, 6); return L.state.sessions.filter(x => x.date >= ws && x.date <= e).length; };
      const wks = [0, 1, 2, 3, 4, 5].map(k => L.addDays(L.weekStart(L.today()), -7 * k));
      return { per, adh: ((document.querySelector('#adhLine .tipi') || { getAttribute: () => '' }).getAttribute('data-tip') || ''), /* the sentence in full, in the line's i since r69 */ same: wks.every(w => L.weekSessions(w) === brute(w)), streak: L.weekStreak().weeks }; });
    ok(/: 100% of planned sessions/.test(r.adh) && r.streak >= 4, 'a two-a-day counts as two sessions in adherence, as in the streak (100%, not short a day)', r);
    ok(r.same, 'week session counts read from the cache equal a count of every session', r);
    // Random logs: the cached counts equal a count of every session, every week of two years.
    const rnd = await P.page.evaluate(() => { const L = window.__ironlog; let seed = 11; const q = () => { seed = (seed * 48271) % 2147483647; return seed / 2147483647; }; let bad = 0;
      for (let t = 0; t < 20; t++) { L.state.sessions = Array.from({ length: Math.floor(q() * 300) }, (_, i) => ({ id: 'r' + t + '_' + i, date: L.addDays(L.today(), -Math.floor(q() * 730)), dayName: 'A', notes: '', ex: [{ exId: 'bench', sets: [{ w: 50, r: 5, done: true }] }] })); L.invalidate();
        for (let k = 0; k < 105; k++) { const ws = L.addDays(L.weekStart(L.today()), -7 * k); const e = L.addDays(ws, 6); if (L.weekSessions(ws) !== L.state.sessions.filter(x => x.date >= ws && x.date <= e).length) bad++; } }
      return bad; });
    ok(rnd === 0, 'on 20 random logs, every week of two years counts the same', rnd);
    // Dates read the same through the kept formatters.
    const dt = await P.page.evaluate(() => { const L = window.__ironlog; let bad = [];
      for (let i = 0; i < 800; i += 7) { const d = L.addDays('2025-01-01', i); const p = new Date(d + 'T12:00:00'); const a = L.fmtDate(d), b = L.fmtDateLong(d);
        const ea = new Date(+d.slice(0, 4), +d.slice(5, 7) - 1, +d.slice(8)).toLocaleDateString(undefined, { month: 'short', day: 'numeric', ...(d.slice(0, 4) === L.today().slice(0, 4) ? {} : { year: 'numeric' }) }); const eb = new Date(+d.slice(0, 4), +d.slice(5, 7) - 1, +d.slice(8)).toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric' });
        if (a !== ea || b !== eb) bad.push([d, a, ea, b, eb]); }
      return bad; });
    ok(dt.length === 0, 'fmtDate and fmtDateLong read as the locale writes them for 115 dates over two years, fmtDate with its year when not this one (2.48, NEW-112)', dt.slice(0, 3));
    ok(!P.errors.length, 'no page errors (adherence)', P.errors);
    await P.ctx.close();
  }

  // ---- 3. A rest week: no ring, and This week says Rest week.
  {
    const P = await open('index.html', { browser, clock: CLOCK });
    const r = await P.page.evaluate(() => { const L = window.__ironlog; L.state.settings.onboarded = true; L.state.settings.hidden = []; L.makeDemo();
      L.ui.tab = 'today'; L.render(); const before = { ring: !!document.querySelector('.hero .ring'), wk: document.querySelector('[data-mkey="week"] .sec-s').textContent };
      L.state.breaks = L.withSpan(L.state.breaks || [], { k: 'rest', from: L.weekStart(L.today()), to: L.addDays(L.weekStart(L.today()), 6) }); L.invalidate(); L.render();
      return { before, ring: !!document.querySelector('.hero .ring'), wk: document.querySelector('[data-mkey="week"] .sec-s').textContent }; });
    ok(r.before.ring && /of/.test(r.before.wk) && !r.ring && /^Rest week/.test(r.wk), 'a rest week shows no ring and This week says Rest week (not 0 of 4)', r);
    ok(!P.errors.length, 'no page errors (rest week)', P.errors);
    await P.ctx.close();
  }

  // ---- 4. The confirm window and the pending fold hold the exercise, not its place in the list.
  // On r45 a move cleared them, so the checkmark tapped right after an auto-marked set unticked it.
  {
    const P = await open('index.html', { browser, clock: CLOCK });
    const r = await P.page.evaluate(async () => { const L = window.__ironlog; const w = ms => new Promise(r => setTimeout(r, ms));
      L.state.settings.onboarded = true; L.state.settings.autoDone = true; L.makeDemo(); L.saveNow(); L.render();
      document.querySelector('[data-act="startSession"]').click(); await w(100);
      const d = L.state.draft; d.ex.forEach(b => { if (b.plan) delete b.plan.ss; }); L.saveNow(); L.render();
      const blk = d.ex[2]; const ids = () => d.ex.map(b => b.exId);
      // Auto-mark set 1 of the third exercise by typing reps and leaving.
      const inp = document.querySelector('[data-f="r"][data-b="2"][data-s="0"]'); inp.value = '8';
      inp.dispatchEvent(new Event('input', { bubbles: true })); inp.dispatchEvent(new Event('change', { bubbles: true }));
      await w(2400); // the automatic reorder also runs here
      const movedTo = d.ex.indexOf(blk); const after = ids();
      // Now move it again by hand, then tap its checkmark: it must confirm, not untick.
      L.ACT.bDown({ dataset: { b: String(movedTo) } }); await w(150);
      const at = d.ex.indexOf(blk);
      document.querySelector(`[data-act="sDone"][data-b="${at}"][data-s="0"]`).click(); await w(150);
      return { ticked: blk.sets[0].done, reps: blk.sets[0].r, movedTo, at, after: after.slice(0, 3) }; });
    ok(r.ticked && r.reps === 8, 'after an automatic reorder and a manual move, the checkmark still confirms the auto-marked set instead of unticking it', r);
    ok(!P.errors.length, 'no page errors (identity)', P.errors);
    await P.ctx.close();
  }

  // ---- 5. The confirm window and the pending auto-mark survive both a move and a rebuild.
  // A position survives a rebuild but not a move (r45's bug, section 4); the exercise object survives a
  // move but not a rebuild, since normalize() replaces every one of them on each sync, Undo, cross-tab
  // write and restore. The id each exercise now carries survives both, which is what these check.
  {
    const P = await open('index.html', { browser, clock: CLOCK });
    const r = await P.page.evaluate(async () => { const L = window.__ironlog; const w = ms => new Promise(r => setTimeout(r, ms));
      L.state.settings.onboarded = true; L.state.settings.autoDone = true; L.makeDemo(); L.saveNow(); L.render();
      document.querySelector('[data-act="startSession"]').click(); await w(150);
      const d0 = L.state.draft; d0.ex.forEach(b => { if (b.plan) delete b.plan.ss; }); L.saveNow(); L.render();
      const ids = d0.ex.map(b => b.bid);
      // a. Auto-mark a set, rebuild the session (what Undo and a sync both do), then tap its checkmark.
      const inp = document.querySelector('[data-f="r"][data-b="0"][data-s="0"]'); inp.value = '8';
      inp.dispatchEvent(new Event('input', { bubbles: true })); inp.dispatchEvent(new Event('change', { bubbles: true }));
      await w(300);
      L.ACT.bDel({ dataset: { b: '3' } }); await w(150); L.ACT.undo(); await w(250);
      const i = L.state.draft.ex.findIndex(b => b.sets[0] && b.sets[0].done);
      document.querySelector(`[data-act="sDone"][data-b="${i}"][data-s="0"]`).click(); await w(150);
      const confirmKept = L.state.draft.ex[i].sets[0].done;
      // b. A pending auto-mark waiting on the effort strip, with a rebuild in between: the set must still tick.
      L.state.draft = null; L.saveNow(); L.ui.tab = 'today'; L.render(); document.querySelector('[data-act="startSession"]').click(); await w(150);
      const d = L.state.draft; d.ex.forEach(b => { if (b.plan) delete b.plan.ss; }); L.saveNow(); L.render();
      // Found again by its id: ticked ahead of the untouched first exercise, it moves up once the screen is calm.
      const bid1 = d.ex[1].bid;
      const r2 = document.querySelector('[data-f="r"][data-b="1"][data-s="0"]'); r2.value = '9';
      r2.dispatchEvent(new Event('input', { bubbles: true }));
      const box = document.querySelector('.rirb[data-b="1"][data-s="0"]');
      box.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true })); box.click(); await w(120);
      r2.dispatchEvent(new Event('change', { bubbles: true })); await w(120);
      L.state = L.normalize(L.state); L.invalidate();   // a sync lands while the strip is open
      const pick = document.querySelector('[data-act="rirPick"][data-v="1"]'); if (pick) pick.click(); await w(400);
      const b1 = L.state.draft.ex.find(b => b.bid === bid1);
      return { ids: ids.every(x => typeof x === 'string' && x), confirmKept, pendDone: b1.sets[0].done, pendReps: b1.sets[0].r };
    });
    ok(r.ids, 'every exercise in a session carries an id of its own');
    ok(r.confirmKept, 'the checkmark still confirms an auto-marked set after the session was rebuilt (an Undo, a sync)', r);
    ok(r.pendDone && r.pendReps === 9, 'a set waiting on the effort strip is still ticked when a sync rebuilds the session first', r);
    ok(!P.errors.length, 'no page errors (identity through a rebuild)', P.errors);
    await P.ctx.close();
  }

  // ---- 6. Sync: Finish sends the session before the emptied draft; an edit replaced from another device says so.
  {
    const store = new Map(); const writes = []; let hold = false;
    const cloudSetup = async (ctx, page) => {
      await page.exposeFunction('__dbGet', p => store.has(p) ? store.get(p) : null);
      await page.exposeFunction('__dbSet', (p, v) => { const id = p.split('/').pop(); writes.push(id); if (hold && /^s-/.test(id)) return true; store.set(p, v); return true; });
      await page.exposeFunction('__dbList', p => JSON.stringify([...store.entries()].filter(([k]) => k.startsWith(p + '/') && !k.slice(p.length + 1).includes('/')).map(([k, v]) => [k.slice(p.length + 1), v])));
      await page.addInitScript(() => {
        window.claude = { use: async k => {
          if (k === 'user') return { id: async () => 'u1' };
          if (k === 'db') return { doc: p => ({ get: async () => { const v = await window.__dbGet(p); return v == null ? { exists: false, data: () => null } : { exists: true, data: () => JSON.parse(v) }; }, set: async o => { await window.__dbSet(p, JSON.stringify(o)); } }),
            collection: p => ({ get: async () => { const l = JSON.parse(await window.__dbList(p)); return { docs: l.map(([id, v]) => ({ id, exists: true, data: () => JSON.parse(v) })) }; } }) };
          return null; } };
      });
    };
    const A = await open('index.html', { browser, clock: CLOCK, setup: cloudSetup });
    const B = await open('index.html', { browser, clock: CLOCK, setup: cloudSetup });
    await wait(800);
    await A.page.evaluate(() => { const L = window.__ironlog; L.state.settings.onboarded = true; L.ui.tab = 'today'; L.render(); document.querySelector('[data-act="startSession"]').click(); }); await wait(100);
    await A.page.evaluate(() => window.__ironlog.flush()); await wait(300);
    writes.length = 0;
    await A.page.evaluate(() => { const L = window.__ironlog; const d = L.state.draft; d.ex[0].sets[0].r = 8; d.ex[0].sets[0].w = 50; d.ex[0].sets[0].done = true; d._rampAsked = true; d._leftAsked = true; L.ACT.finishNow(); }); await wait(200);
    await A.page.evaluate(() => window.__ironlog.flush()); await wait(400);
    const iS = writes.findIndex(w => /^s-/.test(w)), iD = writes.indexOf('draft');
    ok(iS >= 0 && iD > iS, 'Finish: the session document goes up before the emptied draft', writes);
    // What A said since a step began, every message in turn: news about the log never shows over a sheet, and a
    // message raised while earlier news is unread is said after it (2.78.1), so each is read wherever it falls. The
    // recap Finish opened on A is closed, as a lifter closes it.
    await A.page.evaluate(() => { const L = window.__ironlog; if (L.ui.modal) L.ACT.mClose(); const t = document.getElementById('toast'); window.__said = []; new MutationObserver(() => { const x = t.hidden ? '' : t.innerText; if (x && window.__said[window.__said.length - 1] !== x) window.__said.push(x); }).observe(t, { childList: true, subtree: true, attributes: true, characterData: true }); });
    const mark = P => P.page.evaluate(() => window.__said.length);
    const saidSince = async (P, n) => { await wait(3500); return (await P.page.evaluate(() => window.__said)).slice(n).join(' | '); };
    // An edit from History on A, replaced by a workout started on B.
    let m0 = await mark(A);
    await B.page.evaluate(() => window.__ironlog.sync()); await wait(500);
    await A.page.evaluate(() => { const L = window.__ironlog; L.ui.tab = 'history'; L.render(); L.ACT.histEdit({ dataset: { id: L.state.sessions[L.state.sessions.length - 1].id } }); }); await wait(100);
    await A.page.evaluate(() => window.__ironlog.flush()); await wait(300); await B.page.evaluate(() => window.__ironlog.sync()); await wait(500);
    await B.page.evaluate(() => { const L = window.__ironlog; L.state.draft = null; L.saveNow(); L.ui.tab = 'today'; L.render(); document.querySelector('[data-act="startSession"]').click(); }); await wait(100);
    await B.page.evaluate(() => window.__ironlog.flush()); await wait(300);
    await A.page.evaluate(() => window.__ironlog.sync()); await wait(500);
    const t = { toast: await saidSince(A, m0), ed: await A.page.evaluate(() => !!(window.__ironlog.state.draft && window.__ironlog.state.draft.editingId)) };
    ok(/edit in progress was replaced by the workout on another device/.test(t.toast) && !t.ed, 'an edit replaced by a workout started on the other phone says so', t);
    // A finished workout whose session document never arrives (a failed write): never called discarded.
    m0 = await mark(A);
    await A.page.evaluate(() => { const L = window.__ironlog; L.state.draft = null; L.saveNow(); L.ui.tab = 'today'; L.render(); document.querySelector('[data-act="startSession"]').click(); }); await wait(100);
    await A.page.evaluate(() => window.__ironlog.flush()); await wait(300); await B.page.evaluate(() => window.__ironlog.sync()); await wait(500);
    hold = true;
    await B.page.evaluate(() => { const L = window.__ironlog; const d = L.state.draft; d.ex[0].sets[0].r = 8; d.ex[0].sets[0].w = 50; d.ex[0].sets[0].done = true; d._rampAsked = true; d._leftAsked = true; L.ACT.finishNow(); }); await wait(200);
    await B.page.evaluate(() => window.__ironlog.flush()); await wait(400);
    await A.page.evaluate(() => window.__ironlog.sync()); await wait(500);
    const t2 = { toast: await saidSince(A, m0), n: await A.page.evaluate(() => window.__ironlog.state.sessions.length) };
    ok(/closed on another device/.test(t2.toast) && !/discarded|saved/.test(t2.toast), 'a workout finished on the other phone whose session document never arrived is called closed, never discarded or saved', t2);
    hold = false;
    ok(!A.errors.length && !B.errors.length, 'no page errors (two phones)', [...A.errors, ...B.errors]);
    await A.ctx.close(); await B.ctx.close();
  }

  await browser.close();
  console.log(fails.length ? `${fails.length} FAILED` : 'ALL PASS'); process.exit(fails.length ? 1 : 0);
})().catch(e => { console.log('FAIL crashed:', e && e.stack || e); process.exit(1); });
