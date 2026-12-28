// r22: body data on two phones of one account (item 19); Undo after a reload
// (item 20); the first-run pages;
// the PR board and the PR moment (items 27, 28).
const { open } = require('./h'); const { engine } = require('./h'); const { pageAccount } = require('./pageaccount');
const fails = []; const ok = (c, m, x) => { if (!c) { fails.push(m); console.log('FAIL', m, x !== undefined ? JSON.stringify(x) : ''); } else console.log('ok  ', m); };
const wait = ms => new Promise(r => setTimeout(r, ms));
const ids = list => (list || []).map(x => x.id).sort().join();
(async () => {
  const browser = await engine.launch();
  // ---- 19. Body data on two phones of one account, and on one that held only a measurement (it was lost before r22).
  // What a build before 2.96 kept in the account is tests/old-accounts.js's.
  {
    const cloud = pageAccount(), body = () => [...cloud.bwIn('u1').map(x => x.id)].sort().join(), clock = '2026-09-26T10:00:00';
    const weighIns = P => P.page.evaluate(() => window.__ironlog.state.bodyweights.map(x => x.id).sort().join());
    const flush = async P => { await P.page.evaluate(() => window.__ironlog.flush()); await wait(500); }, sync = async P => { await P.page.evaluate(() => window.__ironlog.sync()); await wait(700); };
    const A = await open('index.html', { browser, clock, setup: cloud.setup('u1') });
    await wait(600);
    await A.page.evaluate(() => { const L = window.__ironlog; const s = L.state; s.settings.onboarded = true;
      s.bodyweights.push({ id: 'bw1', date: '2025-12-30', kg: 80 }, { id: 'bw2', date: '2026-09-20', kg: 81 }, { id: 'bw3', date: '2026-09-25', kg: 80.5 });
      s.measurements.push({ id: 'm1', date: '2026-09-20', waist: 84 }); L.saveNow(); });
    await flush(A);
    const B = await open('index.html', { browser, clock, setup: cloud.setup('u1') });
    await wait(1200);
    ok((await weighIns(B)) === 'bw1,bw2,bw3' && (await B.page.evaluate(() => window.__ironlog.state.measurements.map(x => x.id).join())) === 'm1', 'a second phone gets the same body data, every year of it');
    await B.page.evaluate(() => { const L = window.__ironlog; L.state.bodyweights = L.state.bodyweights.filter(x => x.id !== 'bw3'); L.saveNow(); }); await flush(B);
    await A.page.evaluate(() => { const L = window.__ironlog; L.state.bodyweights.push({ id: 'bw4', date: '2026-09-26', kg: 80.2 }); L.saveNow(); }); await flush(A);
    await sync(B); await sync(A);
    const both = [await weighIns(A), await weighIns(B), body()];
    ok(both.every(x => x === 'bw1,bw2,bw4'), 'delete on one phone, add on the other: both phones and the account agree', both);
    const n0 = cloud.writes.length;
    for (let i = 0; i < 2; i++) { await sync(A); await sync(B); }
    ok(cloud.writes.length === n0, 'two phones in step: further syncs write nothing', cloud.writes.slice(n0));
    // A phone holding only tape measurements signs in to that account: both kept.
    const M = await open('index.html', { browser, clock });
    const raw = await M.page.evaluate(() => { const L = window.__ironlog; L.state.settings.onboarded = true; L.state.measurements.push({ id: 'mm1', date: '2026-09-22', waist: 83 }); L.saveNow(); return __stored(); });
    const M2 = await open('index.html', { browser, clock, setup: cloud.setup('u1'), state: JSON.parse(raw) });
    await wait(1500);
    ok(await M2.page.evaluate(() => { const s = window.__ironlog.state; return s.measurements.some(x => x.id === 'mm1') && s.bodyweights.some(x => x.id === 'bw1'); }), 'measurements-only phone signing in: its measurement and the account\'s weigh-in are both kept');
    const errors = [A, B, M, M2].flatMap(P => P.errors);
    ok(!errors.length, 'no console errors on any phone', errors);
    for (const P of [A, B, M, M2]) await P.ctx.close();
  }

  // ---- 20. Undo after a reload, and forgotten with a removed log.
  {
    const A = await open('index.html', { browser, touch: true, clock: '2026-09-27T18:00:00' });
    const ev = (f, a) => A.page.evaluate(f, a);
    await ev(() => { const L = window.__ironlog; L.state.settings.onboarded = true; L.makeDemo(); L.state.sessions.forEach(s => { s.demo = false; }); L.saveNow(); L.render(); });
    const n0 = await ev(() => window.__ironlog.state.sessions.length); const sid = await ev(() => window.__ironlog.state.sessions[5].id);
    await ev(id => window.__ironlog.ACT.histDel({ dataset: { id } }), sid); await wait(100);
    await ev(() => document.querySelector('#modal [data-act="mOk"]').click()); await wait(900);
    await A.page.reload(); await A.page.waitForFunction(() => window.__ironlog); await wait(800);
    ok(await ev(() => window.__ironlog.undoStack.length === 1), 'a delete can still be undone after the app is reopened');
    // 3.0: Undo is a row of Settings' page "Your Data", "Undo the Last Change" with the change it takes back on the line under it
    // (2.98: a button "Undo: Workout deleted" on Settings' one page, with how long a change is kept behind its i).
    await ev(() => { const L = window.__ironlog; L.ui.tab = 'settings'; L.render(); [...document.querySelectorAll('#setTab .nav[data-g="data"]')].pop().click(); }); await wait(150);
    // Since 2.30 the button names the change it takes back (RC-4; before, "1 available"), and the words come back with the step after the app is reopened.
    const un = await ev(() => { const b = document.querySelector('#view [data-act="undo"]'), row = b && (b.closest('.set') || b); return b ? { name: b.querySelector('b').textContent.trim(), what: b.querySelector('.a > span').textContent.trim(), tip: [b.dataset.tip || '', ...[...row.querySelectorAll('[data-tip]')].map(e => e.dataset.tip)].join(' ') } : null; });
    ok(!!un && un.name === 'Undo the Last Change' && un.what === 'Workout deleted' && /last 7 days/.test(un.tip), 'Settings offers it, names the delete it takes back after a reopen, and says it keeps a week', un);
    await ev(() => document.querySelector('#view [data-act="undo"]').click()); await wait(300);
    ok(await ev(([id, n]) => window.__ironlog.state.sessions.some(s => s.id === id) && window.__ironlog.state.sessions.length === n, [sid, n0]), 'Undo after the reload brings the session back');
    await ev(() => window.__ironlog.ACT.histDel({ dataset: { id: window.__ironlog.state.sessions[3].id } })); await wait(100);
    await ev(() => document.querySelector('#modal [data-act="mOk"]').click()); await wait(900);
    await ev(() => window.__ironlog.undoForget()); await wait(300);
    await A.page.reload(); await A.page.waitForFunction(() => window.__ironlog); await wait(800);
    ok(await ev(() => window.__ironlog.undoStack.length === 0), 'a removed log takes its Undo history with it (shared phone)');
    // Older than a week: gone.
    await ev(() => new Promise(r => { const q = indexedDB.open('ironlog-undo', 1); q.onsuccess = () => { const tx = q.result.transaction('kv', 'readwrite'); tx.objectStore('kv').put([{ pre: JSON.stringify(window.__ironlog.state), post: null, t: Date.now() - 8 * 864e5 }], 'stack'); tx.oncomplete = r; }; }));
    await A.page.reload(); await A.page.waitForFunction(() => window.__ironlog); await wait(800);
    ok(await ev(() => window.__ironlog.undoStack.length === 0), 'Undo history older than 7 days is dropped');
    ok(!A.errors.length, 'no console errors (Undo)', A.errors);
    await A.ctx.close();
  }

  // ---- First run in the source file: no account step, straight to Set up.
  {
    const F = await open('index.html', { browser, touch: true, w: 320, h: 700, clock: '2026-09-27T18:00:00' });
    const ev = (f, a) => F.page.evaluate(f, a);
    await wait(500);
    ok(await ev(() => { const p = document.getElementById('obPage'); return p && p.dataset.step === 'start' && !p.querySelector('[data-act="obAcctBack"]') && getComputedStyle(document.querySelector('.tabs')).display === 'none'; }), 'without accounts (source file): Set up directly, no account page, no tabs');
    ok(await ev(() => (document.getElementById('page')||document.documentElement).scrollWidth <= 320 && [...document.querySelectorAll('#obPage button, #obPage label.ob-opt, #obPage input:not([type=file])')].every(e => e.getBoundingClientRect().height >= 44)), '320 px: no sideways scroll, every control 44 px tall');
    // Import a backup straight from Set up.
    const bk = await ev(() => { const L = window.__ironlog; const s = JSON.parse(JSON.stringify(L.state)); s.settings.onboarded = true; s.sessions = [{ id: 'imp1', date: '2026-09-20', dayIdx: 0, dayId: null, dayName: 'Chest', routineId: '', notes: '', ex: [{ exId: 'bench', sets: [{ w: 100, r: 8, rir: 2, warm: false, drop: false }] }] }]; return JSON.stringify({ app: 'ironlog', state: s }); });
    // r23: the Set up option opens the import sheet; a backup file chosen there restores the log as before.
    await F.page.click('#obPage [data-act="impOpen"]'); await wait(150);
    await F.page.setInputFiles('#impFile', { name: 'backup.json', mimeType: 'application/json', buffer: Buffer.from(bk) }); await wait(400);
    await ev(() => document.querySelector('#modal [data-act="mOk"]').click()); await wait(400);
    ok(await ev(() => !document.getElementById('obPage') && window.__ironlog.state.sessions.some(s => s.id === 'imp1') && window.__ironlog.ui.tab === 'today'), 'Import a backup from Set up: the log is in and Today opens');
    // Sample data first, then back to a clean start.
    await ev(() => { const L = window.__ironlog; L.state = L.normalize(null); L.saveNow(); L.invalidate(); L.render(); });
    await F.page.click('#obPage [data-act="demoLoad"]'); await wait(150);
    await ev(() => document.querySelector('#modal [data-act="mOk"]').click()); await wait(400);
    ok(await ev(() => !document.getElementById('obPage') && window.__ironlog.state.sessions.length > 0 && getComputedStyle(document.querySelector('.tabs')).display !== 'none'), 'Look around with sample data: the whole app opens with demo data');
    await ev(() => { const L = window.__ironlog; L.ui.tab = 'today'; L.render(); });
    // 3.0: the demo's note is Today's one message, with its button in it (2.98: a note of its own over Today).
    await F.page.click('#view #notice [data-act="demoStart"]'); await wait(300);
    ok(await ev(() => { const p = document.getElementById('obPage'); return p && p.dataset.step === 'start' && window.__ironlog.state.sessions.length === 0; }), 'Clear Demo and Set Up: back on Set up with nothing left');
    ok(!F.errors.length, 'no console errors (first run)', F.errors);
    await F.ctx.close();
  }

  // ---- 27, 28. The PR moment and the all-time bests board.
  {
    const P = await open('index.html', { browser, touch: true, clock: '2026-09-27T18:00:00' });
    const ev = (f, a) => P.page.evaluate(f, a);
    await ev(() => { const L = window.__ironlog; L.state.settings.onboarded = true; L.makeDemo(); /* r30: history here, not sample data */ for (const k of ['sessions', 'bodyweights', 'measurements']) for (const x of (L.state[k] || [])) delete x.demo; L.invalidate && L.invalidate(); L.ui.tab = 'today'; L.render(); localStorage.setItem('ironlog.v1.tipWake', '1'); });
    await P.page.click('.hero [data-act="startSession"]:not([data-light])'); await wait(200);
    // At last time's load (r30: the demo can end with a load increase due, and a heavier set is a weight PR, not the rep PR checked here).
    const g = await ev(() => { const L = window.__ironlog; const b = L.state.draft.ex[0]; const ex = L.IDX().byEx[b.exId]; const last = ex[ex.length - 1]; b.sets[0].w = last.pts[0].w; L.render(); return last.pts[0].r; });
    // At least 3 past last time and past 12 reps, where no estimate is made, so the PR is a rep PR (since r68 the demo's
    // last session is a fresh step up, 190 x 8, and 190 x 11 is a new best estimate, which the toast names first).
    const n = Math.max(g + 3, 13);
    await P.page.fill('[data-f="r"][data-b="0"][data-s="0"]', String(n)); await P.page.dispatchEvent('[data-f="r"][data-b="0"][data-s="0"]', 'change');
    await P.page.click('[data-act="sDone"][data-b="0"][data-s="0"]'); await wait(250);
    const t = await ev(() => ({ text: document.getElementById('toast').innerText, pr: document.getElementById('toast').classList.contains('pr'), flash: !!document.querySelector('.sg.prflash[data-pr]') }));
    ok(t.pr && t.flash && new RegExp(`Rep PR: .*×${n} \\(was ${g} reps\\)`).test(t.text), 'a PR set: gold toast saying what it beat, and a pulse on the row', t);
    // An ordinary set does not celebrate. Set 1 went 3 reps past last time, so since r34 the sets after it are
    // adjusted up; the load is typed as last time's here, so this stays an ordinary set at a load already lifted.
    await P.page.fill('[data-f="w"][data-b="0"][data-s="1"]', await ev(() => String(window.__ironlog.loadIn(window.__ironlog.EX(window.__ironlog.state.draft.ex[0].exId), window.__ironlog.state.draft.ex[0].sets[0].w))));
    await P.page.dispatchEvent('[data-f="w"][data-b="0"][data-s="1"]', 'change');
    await P.page.fill('[data-f="r"][data-b="0"][data-s="1"]', '1'); await P.page.dispatchEvent('[data-f="r"][data-b="0"][data-s="1"]', 'change');
    await P.page.click('[data-act="sDone"][data-b="0"][data-s="1"]'); await wait(250);
    ok(await ev(() => !document.querySelector('[data-act="sDone"][data-b="0"][data-s="1"]').closest('.sg').classList.contains('prflash')), 'an ordinary set: no pulse');
    // "Complete Workout" with sets left lists them first in 3.0; "Save 2 Sets" saves the two done.
    await ev(() => { window.__ironlog.state.draft._rampAsked = true; window.__ironlog.state.draft._leftAsked = true; }); await P.page.click('[data-act="finish"]'); await wait(400);
    if (await ev(() => !!(window.__ironlog.ui.modal && window.__ironlog.ui.modal.kind === 'finish'))) { await P.page.click('#modal [data-act="finSave"]'); await wait(500); }
    const rc = await ev(() => { const m = window.__ironlog.ui.modal, b = document.getElementById('recapPR'), sh = document.querySelector('#modal .sheet'); return b && m && m.kind === 'recap' ? { text: b.innerText.replace(/\s+/g, ' '), first: !![...sh.children].find(e => e.id === 'recapPR' || e.classList.contains('rc')) && [...sh.children].find(e => e.id === 'recapPR' || e.classList.contains('rc')).id === 'recapPR' } : null; });
    // 3.0's block names the lift, then what it beat, then the PR ("was 8 reps at this load or heavier", "Rep PR, 170×13"); 2.98's said the PR first.
    ok(rc && rc.first && /^New PR /i.test(rc.text) && new RegExp(`was ${g} reps at this load or heavier Rep PR, [\\d.]+×${n}( |$)`).test(rc.text), 'the recap opens with a gold PR block and what it beat', rc);
    await P.page.click('#modal [data-act="mClose"]'); await wait(150);
    await ev(() => { const L = window.__ironlog; L.ui.pages = []; L.ui.tab = 'dash'; L.render(); document.querySelectorAll('#view details').forEach(d => { d.open = true; }); }); await wait(150);
    // 3.0: Records lists the lifts with a PR in the last 4 weeks, the newest first, the rest behind "N More Lifts", and says how
    // many there are; "All-Time Bests" opens every lift's heaviest set and best estimate, each with its date; a lift's own
    // page has its rep records, dated, under "Records". 2.98 had one board of six in Stats, with "Show All".
    const bd = await ev(async () => { const L = window.__ironlog, w = ms => new Promise(r => setTimeout(r, ms)); const id = L.state.sessions[L.state.sessions.length - 1].ex[0].exId; const d = document.querySelector('#view > [data-mkey="records"]'), more = d.querySelector('[data-act="dashMore"]');
      const rows = [...d.querySelectorAll('[data-act="liftOpen"]')].filter(r => !more || (r.compareDocumentPosition(more) & Node.DOCUMENT_POSITION_FOLLOWING)); const b = L.allTimeBests(id);
      const out = { n: rows.length, more: more ? +(more.textContent.match(/\d+/) || [0])[0] : 0, said: +((d.innerText.match(/(\d+) lifts? with a PR in the last 4 weeks/) || [])[1] || 0), lifts: Object.keys(L.IDX().byEx).length, first: rows[0] && rows[0].dataset.ex === id, front: b.front.map(f => [f.p.w, f.p.r]), comp: L.isCompound(L.EX(id)) };
      d.querySelector('[data-act="bestsOpen"]').click(); await w(250);
      const all = [...document.querySelectorAll('#modal [data-act="liftOpen"]')], mine = all.find(r => r.dataset.ex === id);
      out.kind = L.ui.modal && L.ui.modal.kind; out.all = all.length; out.showAll = !!document.querySelector('#modal [data-act="bestsAll"]'); out.rec = mine && mine.innerText.replace(/\s+/g, ' ');
      if (mine) { mine.click(); await w(300); document.querySelectorAll('#view details').forEach(x => { x.open = true; }); await w(150); const r = [...document.querySelectorAll('#view details')].find(x => /^Records/.test(x.querySelector('summary').innerText.trim())); out.page = r ? r.innerText.replace(/\s+/g, ' ') : ''; }
      return out; });
    ok(bd.n > 0 && bd.said > 0 && bd.n + bd.more === bd.said && bd.first, 'Records lists the lifts with a PR in the last 4 weeks, the newest first, as many as it says with those behind More Lifts (3.0)', bd);
    ok(bd.kind === 'bests' && bd.all === bd.lifts && !bd.showAll, 'All-Time Bests lists every lift (3.0)', bd);
    ok(bd.front.every((f, i, a) => i === 0 || (f[0] < a[i - 1][0] && f[1] > a[i - 1][1])), 'rep records: heavier loads first, and each lighter load has more reps (no dominated rows)', bd.front);
    // r30: a best estimate (1RM) only for compound lifts; every best carries its own date.
    ok((bd.comp ? /best estimate[^·]*, [A-Z][a-z]{2} \d/i.test(bd.rec) : !/best est/i.test(bd.rec)) && /Heaviest[^·]*, [A-Z][a-z]{2} \d/.test(bd.rec) && new RegExp(`Most Reps at Each Weight .*\\d lb [A-Z][a-z]{2} \\d+ ${n} reps`, 'i').test(bd.page || ''), 'each lift shows its heaviest set with its own date, a best estimate on compound lifts only, and dated rep records', bd);
    ok(!P.errors.length, 'no console errors (PRs)', P.errors);
    await P.ctx.close();
  }
  // ---- 11. Sheets and drags after a cloud refresh (fixed 2026-09-23, untested until now).
  // A pull replaces the whole state with new objects while a sheet is open; the
  // change confirmed afterwards must land in the new state and be saved.
  {
    const S = await open('index.html', { browser, touch: true, clock: '2026-09-27T18:00:00' });
    const ev = (f, a) => S.page.evaluate(f, a);
    await ev(() => { const L = window.__ironlog; L.state.settings.onboarded = true; L.makeDemo(); L.state.sessions.forEach(s => { s.demo = false; });
      L.state.routines.push(L.routineFromTemplate('ul4')); L.state.exercises.push({ id: 'c_test', name: 'Test Press', primary: 'chest', secondary: [], equip: 'cable', bw: false, rare: false, note: '', custom: true, archived: false });
      L.saveNow(); L.render();
      window.__refresh = () => { const L = window.__ironlog; L.state = L.normalize(JSON.parse(JSON.stringify(L.state))); L.invalidate(); L.render(); }; });
    const saved = () => ev(() => JSON.parse(__stored()));
    const okBtn = async () => { await ev(() => document.querySelector('#modal [data-act="mOk"]').click()); await wait(400); };
    // Remove a day with exercises in it.
    await ev(() => { const L = window.__ironlog; L.ui.tab = 'program'; L.ui.planView = 'routine'; L.ui.bRoutine = L.state.activeRoutineId; L.render(); });
    const d0 = await ev(() => { const R = window.__ironlog.state.routines.find(r => r.id === window.__ironlog.state.activeRoutineId); return { n: R.days.length, id: R.days[1].id }; });
    await ev(id => window.__ironlog.ACT.dDel({ dataset: { id } }), d0.id); await wait(100); // "Delete Day" in Day Options names its day by id in 3.0
    await ev(() => window.__refresh()); await okBtn();
    let sv = await saved(); let R = sv.routines.find(r => r.id === sv.activeRoutineId);
    ok(R.days.length === d0.n - 1 && !R.days.some(d => d.id === d0.id), 'Remove day, confirmed after a refresh: removed and saved', { was: d0.n, now: R.days.length });
    // Delete a routine.
    // A routine of the lifter's own (renamed): a ready-made one left unchanged is not kept in Recently deleted since r34.1.
    const rid = await ev(() => { const L = window.__ironlog; const r = L.state.routines.find(x => x.id !== L.state.activeRoutineId); r.name = r.name + ' (mine)'; L.saveNow(); L.ui.bRoutine = r.id; L.render(); return r.id; });
    await ev(id => window.__ironlog.ACT.rDel({ dataset: { id } }), rid); await wait(100); // the routine's own Options name it by id in 3.0
    await ev(() => window.__refresh()); await okBtn();
    sv = await saved();
    ok(!sv.routines.some(r => r.id === rid) && sv.trash.some(t => t.kind === 'routine'), 'Delete routine, confirmed after a refresh: gone, in Recently Deleted, saved');
    // Delete a custom exercise.
    await ev(() => window.__ironlog.ACT.exDel({ dataset: { ex: 'c_test' } })); await wait(100);
    await ev(() => window.__refresh()); await okBtn();
    sv = await saved();
    ok(!sv.exercises.some(e => e.id === 'c_test'), 'Delete exercise, confirmed after a refresh: removed and saved');
    // Delete a session.
    const sid = await ev(() => window.__ironlog.state.sessions[2].id);
    await ev(id => window.__ironlog.ACT.histDel({ dataset: { id } }), sid); await wait(100);
    await ev(() => window.__refresh()); await okBtn();
    sv = await saved();
    ok(!sv.sessions.some(x => x.id === sid) && sv.trash.some(t => t.kind === 'session' && t.id === sid), 'Delete session, confirmed after a refresh: removed, in Recently Deleted, saved');
    // Edit an exercise in its sheet across a refresh.
    await ev(() => window.__ironlog.ACT.exEdit({ dataset: { ex: 'bench' } })); await wait(150);
    await ev(() => window.__refresh()); await wait(100);
    await S.page.fill('#modal [data-ebind="note"]', 'Pause on the chest'); await S.page.dispatchEvent('#modal [data-ebind="note"]', 'change');
    await ev(() => document.querySelector('#modal [data-act="exSave"]').click()); await wait(400);
    sv = await saved();
    ok((sv.exercises.find(e => e.id === 'bench') || {}).note === 'Pause on the chest', 'Exercise sheet saved after a refresh: the edit is kept and saved');
    // Moves finish against the current state. In 3.0 a day is moved by "Move to Another Day" in Day Options (onto a workout,
    // the two change places) and an exercise by "Move To" on its opened row; 2.98 dragged both. Each sheet or row is
    // open across the refresh, and the pick comes after it.
    await ev(() => { const L = window.__ironlog; L.ui.modal = null; L.ui.pages = []; L.ui.tab = 'program'; L.ui.bRoutine = L.state.activeRoutineId; L.render(); });
    await wait(300);
    const before = await ev(() => window.__ironlog.state.routines.find(r => r.id === window.__ironlog.state.activeRoutineId).days.map(d => d.id));
    await ev(id => window.__ironlog.ACT.dayPlace({ dataset: { id } }), before[0]); await wait(200);
    await ev(() => window.__refresh()); await wait(100);
    await ev(() => document.querySelector('#modal [data-act="dayPlaced"][data-i="1"]').click()); await wait(400);
    sv = await saved(); R = sv.routines.find(r => r.id === sv.activeRoutineId);
    ok(R.days[0].id === before[1] && R.days[1].id === before[0], 'reordering days after a refresh: the new order is saved');
    await ev(() => { const L = window.__ironlog; L.ui.modal = null; L.render(); });
    // The first day's first exercise, its row opened, then "Move To" the second day chosen after the refresh.
    const mv = await ev(async () => { const L = window.__ironlog, w = ms => new Promise(r => setTimeout(r, ms)); const R = L.state.routines.find(r => r.id === L.state.activeRoutineId);
      if (!document.querySelector('#view ul.items[data-day="0"]')) { document.querySelectorAll('#dayList [data-act="dFold"]')[0].click(); await w(200); }
      const li = document.querySelector('#view ul.items[data-day="0"] > li'), uid = li.dataset.uid, exId = R.days[0].items[0].exId, n = [R.days[0].items.length, R.days[1].items.length];
      li.querySelector('[data-act="toggleItem"]').click(); await w(200);
      window.__refresh(); await w(100);
      const sel = document.querySelector(`#view select[data-moveto="${uid}"]`); if (!sel) return { noSelect: true };
      const opt = [...sel.options].find(o => /^1(:|$)/.test(o.value)); if (!opt) return { noDay: [...sel.options].map(o => o.value) };
      sel.value = opt.value; sel.dispatchEvent(new Event('change', { bubbles: true })); await w(400);
      return { exId, to: 1, n }; });
    sv = await saved(); R = sv.routines.find(r => r.id === sv.activeRoutineId);
    ok(!mv.noSelect && !mv.noDay && R.days[mv.to].items.filter(it => it.exId === mv.exId).length === 1 && R.days[mv.to].items.length === mv.n[1] + 1 && R.days[0].items.length === mv.n[0] - 1 && !R.days[0].items.some(it => it.exId === mv.exId), 'moving an exercise to another day after a refresh: moved and saved', mv);
    ok(!S.errors.length, 'no console errors (refresh)', S.errors);
    await S.ctx.close();
  }
  console.log(fails.length ? `FAILURES ${fails.length}` : 'ALL PASS');
  await browser.close(); process.exit(fails.length ? 1 : 0);
})().catch(e => { console.log('FAIL crashed', e && e.stack || e); process.exit(1); });
