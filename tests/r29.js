// r29 (V, 2026-10-02): the Volume radar reads only what was logged (your
// average, else this week so far, else "Nothing logged yet"), never the
// routine's plan; Muscles has no plan note; neck and tibialis are tracked
// only, so the default targets can be met; lists in sentences use the serial
// (Oxford) comma; a slimmer 3D body still shaded and picked per muscle; and
// exercises in a session move by dragging a handle or with its arrow keys,
// alongside the ⋯ menu's Move up and Move down.
const { open } = require('./h');
const fails = []; const ok = (c, m, x) => { if (!c) { fails.push(m); console.log('FAIL', m, x !== undefined ? JSON.stringify(x) : ''); } else console.log('ok  ', m); };
const wait = ms => new Promise(r => setTimeout(r, ms));

(async () => {
  // ---- The radar, the plan, tracked-only muscles.
  {
    const P = await open('index.html', { touch: true, clock: '2026-10-02T12:00:00' });
    const { page } = P; const ev = (f, a) => page.evaluate(f, a);
    const vol = () => ev(() => { const L = window.__ironlog; L.ui.tab = 'dash'; L.ui.folds['dash:volume'] = true; L.render(); const v = document.querySelector('#view > [data-mkey="volume"]'); const w = v; const ch = window.Chart && window.Chart.getChart(document.getElementById('chRadar')); return { text: v.innerText.replace(/\s+/g, ' '), canvas: !!v.querySelector('#chRadar'), data: ch ? ch.data.datasets[0].data : null, label: ch && ch.data.datasets[0].label, weak: w.innerText.replace(/\s+/g, ' ') }; });
    // A new person with a ready-made routine and nothing logged.
    await ev(() => { const L = window.__ironlog; const r = L.routineFromTemplate('full3'); L.state.routines = [r]; L.state.activeRoutineId = r.id; L.state.settings.onboarded = true; L.invalidate(); });
    const a = await vol();
    ok(a.canvas && a.data && a.data.every(x => x === 0) && /Nothing logged yet|Fills in after a few workouts/.test(a.text) && !/plan/i.test(a.text.replace(/Planned/g, '')) && !/Planned (below|above)/.test(a.text), 'nothing logged: the radar still draws, empty against the target ring, says so, and never shows the plan', { t: a.text.slice(0, 200), data: a.data });
    ok(!/Your routine plans fewer/.test(a.weak), 'Muscles has no note about the plan', a.weak.slice(0, 160));
    // One session this week: the chart reads it, labelled as the week so far.
    await ev(() => { const L = window.__ironlog; const R = L.state.routines[0]; const d = R.days.find(x => !x.rest); L.state.sessions.push({ id: 's1', date: '2026-10-01', dayIdx: 0, dayId: d.id, dayName: d.name, routineId: R.id, notes: '', ex: d.items.slice(0, 3).map(it => ({ exId: it.exId, sets: [{ w: 100, r: 8, rir: 2 }, { w: 100, r: 8, rir: 2 }] })) }); L.state = L.normalize(L.state); L.invalidate(); });
    const b = await vol();
    ok(b.canvas && /[Tt]his week so far/.test(b.text) && b.label === 'Your Sets' && b.data.some(x => x > 0) && /Weekly sets, this week so far\./.test(b.text) && !/Below target/.test(b.text), 'one session this week: the radar reads it, labelled as this week so far', b.text.slice(0, 220));
    ok(!/Planned (below|above)|routine's plan/.test(b.text), 'and the plan is not on it', b.text.slice(0, 220));
    // Only older training (nothing in the last 4 weeks or this week): the last trained weeks, dated, the log's first week left out as the averages leave it (r54).
    const old = await ev(() => { const L = window.__ironlog; const R = L.state.routines[0]; const d = R.days.find(x => !x.rest); L.state.sessions = ['2026-07-06', '2026-07-08', '2026-07-14', '2026-07-21'].map((date, i) => ({ id: 'o' + i, date, dayIdx: 0, dayId: d.id, dayName: d.name, routineId: R.id, notes: '', ex: d.items.slice(0, 3).map(it => ({ exId: it.exId, sets: [{ w: 100, r: 8, rir: 2 }, { w: 100, r: 8, rir: 2 }] })) })); L.state = L.normalize(L.state); L.invalidate(); const rs = L.regionSrc(); return { label: rs.label, old: rs.old }; });
    const o = await vol();
    ok(old.old && /your last 2 trained weeks, to Jul 26/.test(old.label) && o.canvas && o.data.some(x => x > 0) && /Nothing logged in the last 4 weeks: showing your last 2 trained weeks/.test(o.text), 'nothing in the last 4 weeks: the radar draws from your last trained weeks, dated, and says so', { old, t: o.text.slice(0, 260) });
    const cb = await ev(() => { const L = window.__ironlog; return L.coach().text; });
    ok(/^Set advice comes back after a full week of training\. Until then, just hit your targets\.$/.test(cb), 'back from a break, the coach says its advice comes back after a full week, not "after your first full week"', cb);
    // Weeks of data: the average.
    await ev(() => { const L = window.__ironlog; L.state.sessions = []; L.makeDemo(); L.invalidate(); });
    const c = await vol();
    ok(c.canvas && /Weekly sets, average of \d+ weeks trained/.test(c.text) && !/so far/.test(c.text), 'with full weeks logged it reads your average', c.text.slice(0, 200));
    // Neck and tibialis: tracked only, never flagged, no target in their region.
    const t = await ev(() => { const L = window.__ironlog; const reg = L.regionBalance({ abs: 6, obliques: 3, neck: 50, calves: 8, tibialis: 40 }); const core = reg.find(x => x.label === 'Core'), calves = reg.find(x => x.label === 'Calves'); const b = L.state.settings.bands; L.ui.tab = 'dash'; L.ui.folds['dash:volume'] = true; L.render(); const w = (document.getElementById('dashSummary') || {}).textContent || ''; /* Where to Focus names a muscle short of its target */ return { track: ['neck', 'tibialis', 'serratus', 'rotatorCuff'].every(m => L.TRACK_ONLY.has(m)), coreLo: core.lo, coreGot: core.got, want: b.abs[0], calvesLo: calves.lo, calvesWant: b.calves[0], calvesGot: calves.got, flagged: /\bNeck\b|\bTibialis\b/.test(w) }; });
    ok(t.track && t.coreLo === t.want && t.coreGot === 6 && t.calvesLo === t.calvesWant && t.calvesGot === 8 && !t.flagged, 'neck and tibialis are tracked only: never flagged, and left out of their region on both sides (and obliques since r58, given no target)', t);
    await ev(() => { const L = window.__ironlog; L.ACT.guideOpen(); });
    const g = await ev(() => document.querySelector('#modal .gsec[data-g="stats"] .gbody').textContent);
    ok(/every other muscle, traps[^.]*serratus, rotator cuff, neck, and tibialis, is counted and shown, with no target until you type one/.test(g) && /lifters train directly for size/.test(g), 'the Guide says which muscles are tracked only, and why', g.slice(g.indexOf('every other muscle'), g.indexOf('every other muscle') + 160));
    await ev(() => window.__ironlog.ACT.mClose());
    ok(!P.errors.length, 'no page errors (radar)', P.errors);
    await P.browser.close();
  }

  // ---- The serial comma.
  {
    const P = await open('index.html', { clock: '2026-09-24T18:00:00' });
    const { page } = P; const ev = (f, a) => page.evaluate(f, a);
    const al = await ev(() => { const f = window.__ironlog.andList; return [f(['a']), f(['a', 'b']), f(['a', 'b', 'c']), f(['a', 'b', 'c', 'd', 'e'], 3), f([])]; });
    ok(JSON.stringify(al) === JSON.stringify(['a', 'a and b', 'a, b, and c', 'a, b, c, and 2 more', '']), 'lists in sentences: "a and b", "a, b, and c", "a, b, c, and 2 more"', al);
    // Every tab with every section open, every tip, and the Guide: no series of three or more without the comma.
    const hits = await ev(() => {
      const L = window.__ironlog; L.state.settings.onboarded = true; L.state.settings.hidden = []; L.makeDemo(); L.invalidate();
      const texts = [];
      const grab = () => { document.querySelectorAll('details').forEach(d => { d.open = true; }); document.querySelectorAll('.ht[hidden]').forEach(e => { e.hidden = false; }); texts.push(document.getElementById('view').textContent); document.querySelectorAll('[data-tip]').forEach(e => texts.push(e.dataset.tip)); };
      for (const tab of ['today', 'program', 'dash', 'history', 'settings']) { L.ui.tab = tab; L.render(); grab(); }
      L.ACT.guideOpen(); texts.push(document.getElementById('modal').textContent); L.ACT.mClose();
      // Pairs inside an item and phrases that only look like a list.
      const fine = ['Epley at 11 and 12', 'counts as hard and as 0', 'errs low and never', 'Schedule and Weekly Volume', 'Rest Timer and Logging', 'W and D', 'rep range and rest', 'theme and accent', 'loads and targets', 'lighter and deload sessions', 'counting 1 and helper muscles', 'in Weight and Equipment', 'of Weight and Equipment'];
      // Nor is a clause after a comma an item of one ("on its page, so a heavy day and a light day").
      const clause = /^(so|or|and|as|that's|is|in the workout|falling|measure|those|open it)\b/;
      const re = /(?:^|[^,\w])([A-Za-z][\w'-]*(?: [\w'()-]+){0,3}), ([\w'()-]+(?: [\w'()-]+){0,4}) and ([\w'-]+)/g; const out = new Set();
      for (const t of texts) for (const m of t.matchAll(re)) { const seg = t.slice(Math.max(0, m.index - 30), m.index + m[0].length + 10).replace(/\s+/g, ' '); if (!fine.some(f => seg.includes(f)) && !clause.test(m[2])) out.add(seg); }
      return [...out];
    });
    ok(!hits.length, 'no list of three or more without the serial comma, on any tab, tip or the Guide', hits);
    // The sheets and tips not open above (the exercise editor, pickers): the source itself, outside code comments.
    const src = require('fs').readFileSync(require('path').join(__dirname, '..', 'index.html'), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '').split('\n').filter(l => !/^\s*\/\//.test(l)).join('\n');
    const srcHits = [...src.matchAll(/\b[A-Za-z]+(?:-[a-z]+)?, [a-z]+(?:-[a-z]+)?, [a-z]+(?:-[a-z]+)? (?:and|or) [a-z]+/g)].map(m => m[0]).filter(x => !/theme and accent/.test(x)); // one item ("theme and accent") in a longer list that ends ", and priority muscles"
    ok(!srcHits.length, 'no list of three or more one-word items without the serial comma in the source outside comments', srcHits);
    ok(!P.errors.length, 'no page errors (comma)', P.errors);
    await P.browser.close();
  }

  // ---- Reordering exercises in a session: drag, arrow keys, and the menu all do the same.
  {
    const P = await open('index.html', { touch: true, w: 390, h: 844, clock: '2026-09-24T18:00:00' });
    const { page } = P; const ev = (f, a) => page.evaluate(f, a);
    await ev(() => { const L = window.__ironlog; L.state.settings.onboarded = true; L.makeDemo(); localStorage.setItem('ironlog.v1.tipWake', '1'); L.ui.tab = 'today'; L.ui.todayDay = 0; L.render(); });
    await page.click('.hero [data-act="startSession"]:not([data-light])'); await wait(200);
    const n0 = await ev(() => window.__ironlog.state.draft.ex[0].sets.length);
    for (let i = 0; i < n0; i++) { const sel = `[data-act="sDone"][data-b="0"][data-s="${i}"]`; if (await page.$(sel)) { await page.tap(sel); await wait(100); } }
    await wait(2600);
    const grips = await ev(() => { const bs = [...document.querySelectorAll('#view section.block')]; return { blocks: bs.length, grips: bs.filter(b => b.querySelector(':scope .bgrip')).length, folded: !!document.querySelector('#view section.block.folded .bgrip'), h: Math.round(document.querySelector('.bgrip').getBoundingClientRect().height), label: document.querySelector('.bgrip').getAttribute('aria-label'), touch: [...document.querySelectorAll('#view .bgrip')].map(gr => { gr.scrollIntoView({ block: 'center' }); const g = gr.getBoundingClientRect(); let n = 0; for (let dx = -40; dx <= 40; dx++) if (document.elementFromPoint(g.left + g.width / 2 + dx, g.top + g.height / 2) === gr) n++; return n; }) }; });
    ok(grips.touch.every(n => n >= 44), 'every handle takes a touch 44 px wide', grips.touch);
    ok(grips.blocks > 2 && grips.grips === grips.blocks && grips.folded && grips.h >= 44 && /^Move .+: drag, or use the arrow keys$/.test(grips.label), 'every exercise in a session has a 44 px handle, a finished (folded) one too', grips);
    const ids = () => ev(() => window.__ironlog.state.draft.ex.map(b => b.exId));
    const before = await ids();
    const tp = await require('./h').touchDriver(page);
    await page.locator('.bgrip[data-b="2"]').scrollIntoViewIfNeeded();
    const gb = await page.locator('.bgrip[data-b="2"]').boundingBox();
    const x0 = gb.x + gb.width / 2, y0 = gb.y + gb.height / 2;
    await tp('touchStart', x0, y0); await wait(50);
    await tp('touchMove', x0, y0 + 3); await wait(150);
    // Where the exercise above is once the list has gone to one line each, as a finger aims at what it sees.
    const y1 = await ev(() => Math.round(document.querySelector('#view section.block[data-bi="1"]').getBoundingClientRect().top + 5));
    for (let k = 1; k <= 20; k++) { await tp('touchMove', x0, y0 + (y1 - y0) * k / 20); await wait(25); }
    await wait(200); await tp('touchEnd', x0, y1); await wait(400);
    const after = await ids();
    ok(after[1] === before[2] && after[2] === before[1] && after.length === before.length, 'a finger drag on the handle moves the exercise up one place', { before: before.slice(0, 4), after: after.slice(0, 4) });
    const kept = await ev(() => { const d = window.__ironlog.state.draft; return { done0: d.ex[0].sets.filter(s => !s.warm).every(s => s.done), folded0: !!document.querySelector('section.block[data-bi="0"].folded') }; });
    ok(kept.done0 && kept.folded0, 'the finished exercise stays done and folded', kept);
    // The arrow keys on the handle.
    await page.locator('.bgrip[data-b="1"]').focus(); await page.keyboard.press('ArrowDown'); await wait(150);
    const k1 = await ids();
    ok(k1[2] === after[1] && k1[1] === after[2], 'the down arrow on the handle moves it down one place', k1.slice(0, 4));
    // The menu's Move up still works and agrees.
    await ev(() => window.__ironlog.ACT.bUp({ dataset: { b: '2' } })); await wait(100);
    const k2 = await ids();
    ok(k2.join() === after.join(), 'Move up from the menu puts it back', k2.slice(0, 4));
    // A reload keeps the order (the draft is saved).
    await page.reload(); await page.waitForFunction(() => window.__ironlog && window.__libs && window.__libs.sortable);
    ok((await ids()).join() === after.join(), 'the new order survives a reload');
    // Sets typed before a move stay with their exercise.
    await ev(() => { const L = window.__ironlog; L.ui.tab = 'today'; L.render(); });
    await page.fill('[data-f="r"][data-b="2"][data-s="0"]', '11'); await wait(100);
    const typed = await ev(() => window.__ironlog.state.draft.ex[2].exId);
    await page.locator('.bgrip[data-b="2"]').focus(); await page.keyboard.press('ArrowUp'); await wait(150);
    const moved = await ev(() => { const d = window.__ironlog.state.draft; const b = d.ex[1]; return { id: b.exId, r: b.sets[0].r }; });
    ok(moved.id === typed && +moved.r === 11, 'reps typed on an exercise move with it', moved);
    ok(!P.errors.length, 'no page errors (session order)', P.errors);
    await P.browser.close();
  }

  // ---- The independent reviews' findings on session order (r29).
  {
    const P = await open('index.html', { touch: true, w: 390, h: 844, clock: '2026-09-24T18:00:00' });
    const { page } = P; const ev = (f, a) => page.evaluate(f, a);
    await ev(() => { const L = window.__ironlog; L.state.settings.onboarded = true; L.state.settings.autoDone = true; L.makeDemo(); localStorage.setItem('ironlog.v1.tipWake', '1'); L.ui.tab = 'today'; L.ui.todayDay = 0; L.render(); });
    await page.click('.hero [data-act="startSession"]:not([data-light])'); await wait(200);
    // An empty reps field focused, then the handle tapped: leaving for the
    // handle is not "done with this set", so nothing is ticked.
    await page.locator('[data-f="r"][data-b="1"][data-s="0"]').scrollIntoViewIfNeeded();
    await page.focus('[data-f="r"][data-b="1"][data-s="0"]'); await wait(50);
    await page.tap('.bgrip[data-b="1"]'); await wait(300);
    const t1 = await ev(() => { const s = window.__ironlog.state.draft.ex[1].sets[0]; return { done: !!s.done, r: s.r }; });
    ok(!t1.done && (t1.r === '' || t1.r == null), 'tapping a handle while an empty reps field is focused ticks nothing', t1);
    // A move that splits a superset clears the pair, so the rest timer is not left waiting for a partner.
    const ss = await ev(() => { const L = window.__ironlog; const d = L.state.draft; d.ex[1].plan.ss = 'P1'; d.ex[2].plan.ss = 'P1'; const a = d.ex[1].exId, b = d.ex[2].exId; L.moveBlock(2, d.ex.length - 1); return { n: d.ex.length, tags: d.ex.filter(x => x.exId === a || x.exId === b).map(x => x.plan.ss || null) }; });
    ok(ss.n >= 4 && ss.tags.every(x => x == null), 'a move that splits a superset clears both tags', ss);
    const ss2 = await ev(() => { const L = window.__ironlog; const d = L.state.draft; d.ex[0].plan.ss = 'P2'; d.ex[1].plan.ss = 'P2'; const ids = [d.ex[0].exId, d.ex[1].exId]; L.moveBlock(d.ex.length - 1, 2); return d.ex.filter(x => ids.includes(x.exId)).map(x => x.plan.ss); });
    ok(ss2.every(x => x === 'P2'), 'a move elsewhere leaves an intact superset alone', ss2);
    // Undo of an earlier action that did not touch the order keeps a reorder made after it, and the sets.
    const un = await ev(async () => { const L = window.__ironlog; const d = L.state.draft; d.ex[0].sets[0].done = true; d.ex[0].sets[0].r = 8; L.saveNow(); const first = d.ex[0].exId; L.state.settings.hidden = ['today:map']; L.saveNow(); L.ACT.layoutDefault(); await new Promise(r => setTimeout(r, 50)); L.moveBlock(0, 2); const moved = L.state.draft.ex.map(b => b.exId).join(); await L.ACT.undo(); await new Promise(r => setTimeout(r, 100)); const b = L.state.draft.ex.find(x => x.exId === first); return { kept: L.state.draft.ex.map(b => b.exId).join() === moved, done: !!b.sets[0].done && +b.sets[0].r === 8, undone: L.state.settings.hidden.join() === 'today:map' }; });
    ok(un.kept && un.done && un.undone, 'Undo of an earlier Settings change undoes it, and keeps the session order and the sets', un);
    // 320 px: a finished (folded) exercise with its handle fits the screen.
    for (let i = 0; i < 8; i++) { const sel = `[data-act="sDone"][data-b="0"][data-s="${i}"]`; if (await page.$(sel)) { await page.tap(sel); await wait(80); } }
    await wait(2600);
    await page.setViewportSize({ width: 320, height: 700 }); await ev(() => window.__ironlog.render()); await wait(200);
    /* On screen first: since 2.52 the next exercise glides to the top of the screen, the top bar having scrolled away
       (NEW-138), so the one just folded is above it, off the screen, where no point hits its handle. */
    const w320 = await ev(() => { const f = document.querySelector('#view section.block.folded'); if (f) f.scrollIntoView({ block: 'center' }); const r = f && f.getBoundingClientRect(); const gr = f && f.querySelector('.bgrip'); const g = gr && gr.getBoundingClientRect(); const cy = g && g.top + g.height / 2, cx = g && g.left + g.width / 2; let hit = 0; if (g) for (let dx = -40; dx <= 40; dx++) if (document.elementFromPoint(cx + dx, cy) === gr) hit++; return { folded: !!f, sw: (document.getElementById('page')||document.documentElement).scrollWidth, right: r && Math.round(r.right), grip: hit, h: g && Math.round(g.height) }; });
    ok(w320.folded && w320.sw <= 320 && w320.right <= 320 && w320.grip >= 44 && w320.h >= 44, 'at 320 px a folded exercise and its 44 px handle (touch area) fit, no sideways scroll', w320);
    ok(!P.errors.length, 'no page errors (review fixes, session)', P.errors);
    await P.browser.close();
  }

  // ---- A long drag: open exercises are taller than the screen, so during a
  // drag each shows one line, and the page scrolls at the top and bottom edges.
  {
    const P = await open('index.html', { touch: true, w: 390, h: 700, clock: '2026-09-24T18:00:00' });
    const { page } = P; const ev = (f, a) => page.evaluate(f, a);
    await ev(() => { const L = window.__ironlog; L.state.settings.onboarded = true; L.makeDemo(); localStorage.setItem('ironlog.v1.tipWake', '1'); L.ui.tab = 'today'; L.ui.todayDay = 0; L.render(); });
    await page.click('.hero [data-act="startSession"]:not([data-light])'); await wait(300);
    const tp = await require('./h').touchDriver(page);
    const ids = () => ev(() => window.__ironlog.state.draft.ex.map(b => b.exId));
    await page.locator('.bgrip[data-b="0"]').scrollIntoViewIfNeeded();
    const tall = await ev(() => Math.round(document.querySelectorAll('#view section.block')[1].getBoundingClientRect().top - window.innerHeight));
    // Down: the first exercise past the second, which starts off-screen.
    await page.locator('.bgrip[data-b="0"]').scrollIntoViewIfNeeded();
    let gb = await page.locator('.bgrip[data-b="0"]').boundingBox(); let x0 = gb.x + gb.width / 2, y0 = gb.y + gb.height / 2;
    const a0 = await ids();
    await tp('touchStart', x0, y0); await wait(60);
    for (let k = 1; k <= 15; k++) { await tp('touchMove', x0, y0 + (560 - y0) * k / 15); await wait(30); }
    const mid = await ev(() => ({ cls: document.body.classList.contains('blkdrag'), gap: (() => { const bs = [...document.querySelectorAll('#view section.block')].filter(b => !b.classList.contains('sortable-chosen')); return Math.round(bs[1].getBoundingClientRect().top - bs[0].getBoundingClientRect().top); })() }));
    /* The finger rests where it drops, as a finger does (PENDING 346 b; tests/r58.js): SortableJS reads where a touch drag is every 50 ms, so a touch lifted 30 ms after its last move races it. */ await wait(150); await tp('touchEnd', x0, 560); await wait(400);
    const a1 = await ids();
    ok(tall > 0 && mid.cls && mid.gap < 70 && a1.indexOf(a0[0]) >= 2, 'a long drag down: each exercise shows one line while dragging, so the first moves past ones that started off-screen', { belowScreen: tall, mid, to: a1.indexOf(a0[0]) });
    ok(!(await ev(() => document.body.classList.contains('blkdrag'))) && (await ev(() => !!document.querySelector('#view section.block:not(.folded) .sg'))), 'after the drop every exercise opens again', null);
    // Up, from the bottom of the list to the top: the page scrolls at the edge.
    const last = a1.length - 1;
    await page.locator(`.bgrip[data-b="${last}"]`).scrollIntoViewIfNeeded();
    gb = await page.locator(`.bgrip[data-b="${last}"]`).boundingBox(); x0 = gb.x + gb.width / 2; y0 = gb.y + gb.height / 2;
    const sy0 = await ev(() => (document.getElementById('page')||document.documentElement).scrollTop);
    /* 23 px into the band at the top of the space the exercises scroll in: under the top bar while it was pinned (75 px
       down), under the status bar since 2.52, when the bar scrolls away with the page (NEW-138). */
    const yT = await ev(() => Math.round(Math.max(parseFloat(getComputedStyle(document.documentElement).paddingTop) || 0, document.querySelector('header.top').getBoundingClientRect().bottom)) + 23);
    await tp('touchStart', x0, y0); await wait(60);
    for (let k = 1; k <= 10; k++) { await tp('touchMove', x0, y0 + (yT - y0) * k / 10); await wait(30); }
    for (let k = 0; k < 50; k++) { await tp('touchMove', x0, yT + (k % 2)); await wait(40); }
    const sy1 = await ev(() => (document.getElementById('page')||document.documentElement).scrollTop);
    await tp('touchEnd', x0, yT); await wait(400);
    const a2 = await ids();
    ok(sy0 > 200 && sy1 < sy0 - 200 && a2[0] === a1[last], 'held at the top edge, the page scrolls and the last exercise reaches the top', { sy0, sy1, yT, to: a2.indexOf(a1[last]) });
    // A drop keeps the page where it was: the exercise moved is on screen afterwards.
    await ev(() => { (document.getElementById('page')||document.documentElement).scrollTo(0, 0); });
    await page.locator('.bgrip[data-b="3"]').scrollIntoViewIfNeeded(); await ev(() => (document.getElementById('page')||document.documentElement).scrollBy(0, 200)); await wait(100);
    gb = await page.locator('.bgrip[data-b="3"]').boundingBox(); x0 = gb.x + gb.width / 2; y0 = gb.y + gb.height / 2;
    const b0 = await ids(); const sy2 = await ev(() => (document.getElementById('page')||document.documentElement).scrollTop);
    await tp('touchStart', x0, y0); await wait(60); await tp('touchMove', x0, y0 + 2); await wait(150); await tp('touchEnd', x0, y0 + 2); await wait(400);
    const jit = await ev((id) => { const i = window.__ironlog.state.draft.ex.findIndex(b => b.exId === id); const r = document.querySelector(`#view section.block[data-bi="${i}"] .bgrip`).getBoundingClientRect(); return { i, top: Math.round(r.top), sy: (document.getElementById('page')||document.documentElement).scrollTop }; }, b0[3]);
    ok(jit.i === 3 && Math.abs(jit.top - Math.round(gb.y)) < 30 && jit.sy > 0, 'a 2 px wiggle on a handle leaves the exercise in place and the page where it was', { jit, before: Math.round(gb.y), sy2 });
    await tp('touchStart', x0, y0); await wait(60); await tp('touchMove', x0, y0 + 3); await wait(150);
    const y4 = await ev(() => { const bs = [...document.querySelectorAll('#view section.block')].filter(b => !b.classList.contains('sortable-chosen')); return Math.round(bs[4].getBoundingClientRect().top + 30); });
    for (let k = 1; k <= 10; k++) { await tp('touchMove', x0, y0 + (y4 - y0) * k / 10); await wait(30); }
    /* The finger rests where it drops, as a finger does (PENDING 346 b; tests/r58.js): SortableJS reads where a touch drag is every 50 ms, so a touch lifted 30 ms after its last move races it. */ await wait(150); await tp('touchEnd', x0, y4); await wait(400);
    const drop = await ev((id) => { const i = window.__ironlog.state.draft.ex.findIndex(b => b.exId === id); const r = document.querySelector(`#view section.block[data-bi="${i}"]`).getBoundingClientRect(); return { i, top: Math.round(r.top), bottom: Math.round(r.bottom), vh: window.innerHeight }; }, b0[3]);
    ok(drop.i >= 4 && drop.top < drop.vh && drop.bottom > 52, 'after a drop the exercise moved is on screen, not back at the top of the session', drop);
    // The bottom edge sits above the rest timer when it shows.
    await ev(() => { (document.getElementById('page')||document.documentElement).scrollTo(0, 0); });
    const tk = await ev(() => { const s = document.querySelector('[data-act="sDone"][data-b="1"][data-s="0"]'); s.scrollIntoView({ block: 'center' }); return true; });
    await page.tap('[data-act="sDone"][data-b="1"][data-s="0"]'); await wait(300);
    const tm = await ev(() => { const t = document.getElementById('timer'); return t && !t.hidden ? Math.round(t.getBoundingClientRect().top) : null; });
    await ev(() => { (document.getElementById('page')||document.documentElement).scrollTo(0, 0); }); await wait(100);
    gb = await page.locator('.bgrip[data-b="0"]').boundingBox(); x0 = gb.x + gb.width / 2; y0 = gb.y + gb.height / 2;
    const sy5 = await ev(() => (document.getElementById('page')||document.documentElement).scrollTop);
    await tp('touchStart', x0, y0); await wait(60);
    for (let k = 1; k <= 10; k++) { await tp('touchMove', x0, y0 + (tm - 20 - y0) * k / 10); await wait(30); }
    for (let k = 0; k < 40; k++) { await tp('touchMove', x0, tm - 20 + (k % 2)); await wait(40); }
    const sy6 = await ev(() => (document.getElementById('page')||document.documentElement).scrollTop);
    await tp('touchEnd', x0, tm - 20); await wait(400);
    ok(tk && tm && sy6 > sy5 + 100, 'with the rest timer showing, a finger just above it scrolls the page down', { timerTop: tm, sy5, sy6 });
    ok(!(await ev(() => document.body.classList.contains('blkdrag') || !!document.getElementById('view').style.paddingBottom)), 'nothing from the drag is left on the page', null);
    ok(!P.errors.length, 'no page errors (long drag)', P.errors);
    await P.browser.close();
  }

  // ---- The reviews' findings on the numbers: first week, first-run targets, tracked-only everywhere.
  {
    const P = await open('index.html', { clock: '2026-10-07T12:00:00' });
    const { page } = P; const ev = (f, a) => page.evaluate(f, a);
    // A log that began on a Saturday: that week is not averaged as a full one.
    const fw = await ev(() => {
      const L = window.__ironlog; const R = L.state.routines[0]; const d = R.days.find(x => !x.rest);
      const mk = (id, date) => ({ id, date, dayIdx: 0, dayId: d.id, dayName: d.name, routineId: R.id, notes: '', ex: d.items.slice(0, 3).map(it => ({ exId: it.exId, sets: [{ w: 100, r: 8, rir: 2 }, { w: 100, r: 8, rir: 2 }] })) });
      L.state.settings.onboarded = true; L.state.sessions = [mk('a', '2026-09-26'), mk('b', '2026-09-30')]; L.state = L.normalize(L.state); L.invalidate();
      const one = { ff: L.firstFullWeek(), wk2: L.weekStart('2026-09-30'), weeks: L.actualAvg4()._weeks };
      L.state.sessions = [mk('c', L.weekStart('2026-09-26')), mk('b', '2026-09-30')]; L.state = L.normalize(L.state); L.invalidate();
      return { one, two: { ff: L.firstFullWeek(), wk1: L.weekStart('2026-09-26'), weeks: L.actualAvg4()._weeks } };
    });
    ok(fw.one.ff === fw.one.wk2 && fw.one.weeks === 1, 'a log started mid-week averages from the first full week only', fw.one);
    // Since r54 the weekly averages leave out a log's first week however it began (the week loads are found); adherence still counts it.
    ok(fw.two.ff === fw.two.wk1 && fw.two.weeks === 1, 'a log started on the first day of a week: adherence counts that week, and the weekly averages start the week after', fw.two);
    // Tracked-only muscles in the volume rows and the weekly trend: no target shown.
    const tr = await ev(async () => {
      const L = window.__ironlog; L.state.sessions = []; L.makeDemo();
      // Nothing that trains the neck, so one tracked-only muscle has no sets.
      L.state.sessions.forEach(x => { x.ex = x.ex.filter(b => { const e = L.EX(b.exId); return e.primary !== 'neck' && !(e.secondary || []).includes('neck'); }); }); L.invalidate();
      L.ui.tab = 'dash'; L.ui.folds['dash:volume'] = true; L.render();
      // Since 2.90 the muscles with no target wait behind Show N More: shut, none shows; opened, as a tap opens it, they do.
      const shut = [...document.querySelectorAll('#view [data-mkey="volume"] .mrow')].filter(r => /No target/.test(r.textContent)).length;
      const more = document.querySelector('#view [data-mkey="volume"] [data-act="dashMore"][data-k="tracked"]'); if (more) more.click();
      const rows = [...document.querySelectorAll('#view [data-mkey="volume"] .mrow')];
      const row = n => rows.find(r => r.children[0] && r.children[0].textContent === n);
      // Stats leaves out a muscle with no target and nothing logged (2.90): traps, tracked only, has sets in the demo.
      const neck = row('Traps'), chest = row('Chest'), idle = !L.hasTarget('neck') && !row('Neck');
      const neckTxt = neck && neck.textContent, neckZone = neck && !!neck.querySelector('.zone'), chestTxt = chest && chest.textContent.replace(/\/ /, '/'), chestZone = chest && !!chest.querySelector('.zone');
      // A muscle's weekly trend is on its own page.
      const bands = async m => {
        L.ACT.muscleOpen({ dataset: { m } }); await new Promise(r => setTimeout(r, 400));
        const c = document.getElementById('chMuscle'), ch = c && window.Chart && window.Chart.getChart(c);
        const n = ch ? ch.data.datasets.filter(x => /_band/.test(x.label)).length : -1;
        L.ACT.pageUp({ dataset: {} }); await new Promise(r => setTimeout(r, 200));
        return n;
      };
      const neckLines = await bands('neck'), chestLines = await bands('chest');
      return { shut, more: !!more, idle, neckTxt, neckZone, chestTxt, chestZone, neckLines, chestLines };
    });
    ok(tr.shut === 0 && tr.more && tr.idle && /No target/.test(tr.neckTxt) && !tr.neckZone && /\/\d+-\d+/.test(tr.chestTxt) && tr.chestZone, 'Muscles\' bars: a tracked-only muscle with sets is behind Show N More, then shows "tracked" and no target zone, one with none is left out; others keep theirs', tr);
    ok(tr.neckLines === 0 && tr.chestLines > 0, 'the weekly trend draws target lines only for muscles with a target', tr);
    // Pick for me never chases a "deficit" on a muscle with no target; one the lifter gives a target counts there too (339 e, r58).
    const px = await ev(() => { const L = window.__ironlog; const s = L.state.settings; const R = L.state.routines.find(r => r.id === L.state.activeRoutineId); const d = R.days.find(x => !x.rest); const pick = () => L.rankExercises({ ex: [], date: L.today(), dayId: d.id }).map(x => x.m);
      const none = pick(); const keep = s.bands.neck; s.bands.neck = [30, 40]; L.invalidate(); const typed = pick(); s.ownTargets = ['neck']; L.invalidate(); const given = pick();
      s.bands.neck = keep; delete s.ownTargets; L.invalidate(); return { none, typed, given }; });
    ok(Array.isArray(px.none) && !px.none.includes('neck') && Array.isArray(px.typed) && !px.typed.includes('neck'), 'Pick for Me does not chase a muscle with no target (neck), nor one whose boxes were typed before r58, which never counted for the four tracked since r29', px);
    ok(Array.isArray(px.given) && px.given.includes('neck'), 'Pick for Me chases it once the lifter gives it a target (Set a Target) of 30 to 40, which counts since r58', px.given);
    ok(!P.errors.length, 'no page errors (review fixes, numbers)', P.errors);
    await P.browser.close();
  }

  // ---- First run: with a ready-made routine picked, the weekly targets follow what it plans.
  {
    const P = await open('index.html', { w: 390, h: 844, clock: '2026-10-02T12:00:00' });
    const { page } = P; const ev = (f, a) => page.evaluate(f, a);
    await page.click('[data-act="obDays"]'); await wait(150);
    await page.click('[data-act="tplPick"][data-k="full3"]'); await page.click('#modal [data-act="whenAny"]'); await wait(200);
    const fit = await ev(() => {
      const L = window.__ironlog; const R = L.state.routines.find(r => r.id === L.state.activeRoutineId); const plan = L.plannedSets(R); const b = L.state.settings.bands;
      const T = Object.fromEntries(Object.keys(L.BANDS).map(m => [m, L.targetNow(m)])); const at = m => Math.min(L.BANDS[m][0], Math.floor(plan[m] || 0));
      const bad = Object.keys(L.BANDS).filter(m => T[m] && (T[m].lo !== at(m) || T[m].hi !== L.BANDS[m][1] || T[m].by !== 'plan'));
      const short = Object.keys(L.BANDS).filter(m => T[m] && (plan[m] || 0) < T[m].lo);
      const n = Object.values(T).filter(Boolean).length, wrote = Object.keys(L.BANDS).filter(m => b[m].join() !== L.BANDS[m].join());
      return { bad, short, n, wrote, toast: document.getElementById('toast') ? document.getElementById('toast').textContent : '' };
    });
    ok(fit.n >= 8 && !fit.bad.length && !fit.short.length && !fit.wrote.length, 'each weekly target is what the routine plans, no more than the bottom of the usual range, so following it is on target; no number is written over the lifter\'s', fit);
    // The toast in the words V approved for 2.78.2 (2026-11-25): the routine's name and "is ready". It no longer says the
    // targets were matched (until 2.78.1: "Weekly set targets now match it"); Plan and Stats show them.
    ok(/^[^.]+ is ready\.$/.test(fit.toast.trim()), 'and the toast says only that the routine is ready (2.78.2: the targets matched no longer said in it)', fit.toast);
    // Targets someone already set are never touched.
    const kept = await ev(() => { const L = window.__ironlog; const s = L.state.settings; s.bands = JSON.parse(JSON.stringify(L.BANDS)); s.bands.chest = [12, 22]; const before = JSON.stringify(s.bands); const R = L.routineFromTemplate('ppl6'); L.act(() => { L.state.routines.push(R); L.state.activeRoutineId = R.id; }); return { chest: L.targetNow('chest'), same: JSON.stringify(s.bands) === before }; });
    ok(kept.chest.by === 'own' && kept.chest.lo === 12 && kept.chest.hi === 22 && kept.same, 'a target the lifter typed is theirs on any routine', kept);
    ok(!P.errors.length, 'no page errors (first-run targets)', P.errors);
    await P.browser.close();
  }

  // ---- The 3D body: slimmer, still every muscle shaded and picked.
  {
    const P = await open('index.html', { touch: true, w: 390, h: 844, clock: '2026-09-24T18:00:00' });
    const { page } = P; const ev = (f, a) => page.evaluate(f, a);
    await ev(() => { const L = window.__ironlog; L.state.settings.onboarded = true; L.makeDemo(); L.ui.tab = 'today'; L.ui.folds['today:map'] = true; L.render(); });
    await wait(300); await page.click('[data-act="mapView"][data-v="3d"]');
    await page.waitForFunction(() => window.__ironlog.map3d().state === 'ready', null, { timeout: 20000 }).catch(() => {});
    await wait(500);
    const m = await ev(() => { const x = window.__ironlog.map3d(); return { state: x.state, meshes: x.meshes, n: Object.keys(x.colors).length }; });
    ok(m.state === 'ready' && m.meshes > 50 && m.n >= 23, 'the 3D body draws with all 23 muscle groups', m);
    // The waist is narrower than the chest and the hips: a lifter, not a barrel.
    // The neutral body's profile, the first part, read from the app itself (r49: the script is bundled, so its source text is not the code as written).
    const prof = await ev(() => { const pts = window.__ironlog.B3_PARTS[0].prof; const at = y => pts.reduce((b, p) => Math.abs(p[1] - y) < Math.abs(b[1] - y) ? p : b)[0]; return { waist: at(1.07), chest: at(1.32), hips: at(.93) }; });
    ok(prof.waist < prof.chest * 0.75 && prof.waist < prof.hips, 'the torso tapers: waist well under the chest and under the hips', prof);
    ok(!P.errors.length, 'no page errors (3D)', P.errors);
    await P.browser.close();
  }

  console.log(fails.length ? `${fails.length} FAILED` : 'ALL PASS');
  process.exit(fails.length ? 1 : 0);
})().catch(e => { console.log('FAIL crash', e.stack || e); process.exit(1); });
