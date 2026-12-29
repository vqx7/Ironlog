// One whole gym session, end to end, the way it is used, run twice: with
// auto-mark off, then with it on. Every
// change is made on top of the ones before it, so a step that quietly undoes
// an earlier one fails here even when each feature passes on its own:
// type and tick sets, Short on time, two kinds of swap, + Set and − Set,
// move an exercise, reload mid-session, Finish, then the saved session in
// History and the calendar, an edit of it, and the next session reading it.
// Last, sessions left open by the live builds before r25 (baselines/r24.html)
// and before r26 (baselines/r25.html), each carrying on in this one.
const { open } = require('./h');
const fails = []; const ok = (c, m, x) => { if (!c) { fails.push(m); console.log('FAIL', m, x !== undefined ? JSON.stringify(x) : ''); } else console.log('ok  ', m); };
(async () => {
  for (const mode of ['auto-mark off', 'auto-mark on']) {
    const T = mode + ': ';
    const { browser, page, errors } = await open('index.html', { touch: true, w: 390, h: 844, clock: '2026-09-20T10:00:00' });
    const ev = (f, a) => page.evaluate(f, a);
    const W = (b, s) => `.sg input[data-f="w"][data-b="${b}"][data-s="${s}"]`, R = (b, s) => `.sg input[data-f="r"][data-b="${b}"][data-s="${s}"]`;
    const type = async (sel, v) => { await page.fill(sel, v); await page.dispatchEvent(sel, 'input'); await page.dispatchEvent(sel, 'change'); await page.waitForTimeout(60); };
    const blur = () => ev(() => { const a = document.activeElement; if (a && a.blur) a.blur(); });
    const D = () => ev(() => JSON.parse(JSON.stringify(window.__ironlog.state.draft)));
    const sig = d => d.ex.map(b => ({ id: b.exId, cut: !!b.cut, sets: b.sets.map(x => [x.w, x.r, !!x.done, !!x.warm, !!x.drop]) }));
    const closeModal = () => ev(() => { const L = window.__ironlog; if (L.ui.modal) L.ACT.mClose(); });

    await ev((mode) => { const L = window.__ironlog; L.state.settings.onboarded = true; L.makeDemo(); /* r30: history here, not sample data */ for (const k of ['sessions', 'bodyweights', 'measurements']) for (const x of L.state[k]) delete x.demo; L.invalidate && L.invalidate(); L.state.settings.autoDone = mode === 'auto-mark on'; L.saveNow(); L.ui.tab = 'today'; L.ui.todayDay = 0; L.render(); localStorage.setItem('ironlog.v1.tipWake', '1'); }, mode);
    await page.click('.hero [data-act="startSession"]:not([data-light])'); await page.waitForTimeout(150);
    const ex0 = await ev(() => window.__ironlog.state.draft.ex[0].exId);
    const kg = await ev(() => window.__ironlog.state.settings.unit === 'lb' ? 100 * 0.45359237 : 100);

    // 1. Type a load and reps on set 1 of the first exercise, and tick it.
    await type(W(0, 0), '100'); await type(R(0, 0), '8');
    if (mode === 'auto-mark off') await page.click('[data-act="sDone"][data-b="0"][data-s="0"]'); else { await page.focus(W(1, 0)); }
    await page.waitForTimeout(120);
    let s00 = (await D()).ex[0].sets[0];
    ok(s00.done && Math.abs(s00.w - kg) < 1e-6 && s00.r === 8, T + 'set 1 logged with the typed load and reps', s00);

    // 2. Set 2: tick without typing. It takes the grey reps, and the load shown in the field.
    await blur();
    const shown = await ev(() => { const f = document.querySelector('.sg input[data-f="w"][data-b="0"][data-s="1"]'); return f.value || f.placeholder; });
    await page.click('[data-act="sDone"][data-b="0"][data-s="1"]'); await page.waitForTimeout(120);
    const s01 = (await D()).ex[0].sets[1];
    ok(s01.done && s01.r > 0 && (await ev((w) => window.__ironlog.fmtW(w), s01.w)) === shown, T + 'set 2 ticked untyped takes the reps and the load the field showed (' + shown + ')', s01);

    // 3. On the second exercise, type reps on set 1 (ticked by auto-mark, typed only with it off).
    await type(R(1, 0), '11'); await blur(); await page.waitForTimeout(100);
    const s10 = (await D()).ex[1].sets[0];
    ok(s10.r === 11 && s10.done === (mode === 'auto-mark on'), T + 'reps typed on the second exercise ' + (mode === 'auto-mark on' ? 'tick the set (auto-mark)' : 'stay typed, not ticked'), s10);

    // 4. Short on time. Nothing typed or logged may go.
    const before4 = await D();
    const kept = d => d.ex.reduce((a, b) => a + b.sets.filter(x => x.done || x.r != null).length, 0);
    await ev(() => { const L = window.__ironlog; L.ACT.shortOpen(); L.ui.modal.mins = 20; L.ACT.shortApply(); });
    const after4 = await D();
    ok(kept(after4) === kept(before4) && after4.ex[0].sets.filter(x => x.done).length === 2 && after4.ex[1].sets[0].r === 11, T + 'Short on Time keeps every logged and typed set', { before: kept(before4), after: kept(after4) });
    const n4 = id => (before4.ex.find(b => b.exId === id) || { sets: [] }).sets.length;
    ok(after4.ex.some(b => b.sets.length < n4(b.exId)) && !after4.ex.some(b => b.cut), T + 'and trims something, marking nothing (since r54 a lift with fewer sets than usual is read so from the log)');

    // 5. Swap an untouched trimmed exercise: its count stays.
    const ti = after4.ex.findIndex(b => b.sets.length < n4(b.exId) && b.sets.every(x => !x.done && x.r == null && x.rir == null));
    const swapTo = async (bi) => { await ev(b => window.__ironlog.ACT.bSwap({ dataset: { b: String(b) } }), bi); await page.waitForTimeout(80);
      const id = await ev(() => { const inS = new Set(window.__ironlog.state.draft.ex.map(b => b.exId)); const el = [...document.querySelectorAll('#pickList [data-act="pickDo"][data-ex]')].find(p => !inS.has(p.dataset.ex)); el.click(); return el.dataset.ex; }); await page.waitForTimeout(150); return id; };
    if (ti >= 0) {
      const n5 = after4.ex[ti].sets.length; const id5 = await swapTo(ti); const b5 = (await D()).ex[ti];
      ok(b5.exId === id5 && b5.sets.length === n5 && !b5.cut, T + 'a swap on a trimmed exercise keeps its ' + n5 + ' sets, with no mark', { n: b5.sets.length, cut: b5.cut });
    } else ok(true, T + '(no untouched trimmed exercise to swap this time)');

    // 6. Swap the second exercise, which has a set typed or logged: that set stays with it.
    const n6 = (await D()).ex[1].sets.length; const id6 = await swapTo(1); const d6 = await D();
    ok(d6.ex[1].sets.length === 1 && d6.ex[1].sets[0].r === 11 && d6.ex[2].exId === id6 && d6.ex[2].sets.length === n6 - 1, T + 'a swap keeps the set already entered on the old exercise; the new one takes the rest', { old: d6.ex[1].sets, newN: d6.ex[2].sets.length, n6 });

    // 7. + Set, then − Set: the new empty row goes, quietly.
    const n7 = (await D()).ex[0].sets.length;
    await ev(() => window.__ironlog.ACT.sAdd({ dataset: { b: '0' } }));
    await ev(() => document.querySelector('[data-act="sDel"][data-b="0"]') ? document.querySelector('[data-act="sDel"][data-b="0"]').click() : window.__ironlog.ACT.sDel({ dataset: { b: '0' } }));
    await page.waitForTimeout(80);
    ok((await D()).ex[0].sets.length === n7 && !(await ev(() => window.__ironlog.ui.modal)), T + '+ Set then − Set leaves the exercise as it was, without a prompt');
    // − Set until a logged set goes: 3.0 asks nothing, says so and offers Undo, which puts it back.
    const done7 = async () => (await D()).ex[0].sets.filter(x => x.done).length;
    const said7 = () => ev(() => (document.getElementById('toast') || {}).innerText || '');
    for (let k = 0; k < 8; k++) { if ((await done7()) < 2) break; await ev(() => window.__ironlog.ACT.sDel({ dataset: { b: '0' } })); await page.waitForTimeout(60); }
    const m7 = await said7(), less = await done7();
    await page.click('#toast button'); await page.waitForTimeout(150);
    ok(less === 1 && /Logged set removed/.test(m7) && /Undo/.test(m7) && (await done7()) === 2, T + '− Set never takes a logged set without a way back: "Logged set removed", and Undo puts it back', { less, m7 });

    // 8. Move an exercise; a finished one opened again stays open.
    await ev(() => { const L = window.__ironlog; L.ACT.bOpen({ dataset: { b: '0' } }); L.ACT.bDown({ dataset: { b: '0' } }); });
    await page.waitForTimeout(60);
    ok(await ev((id) => { const d = window.__ironlog.state.draft; return d.ex[1].exId === id && !document.getElementById('blk-1').classList.contains('folded'); }, ex0), T + 'moved down, the first exercise keeps its sets and stays open');
    await ev(() => window.__ironlog.ACT.bUp({ dataset: { b: '1' } }));

    // 8b. Add an exercise after the trim and log a set on it: it is not trimmed. One never logged, so this session is its own
    // usual and a full one (since r54 every lift Short on time left with fewer sets than usual reads as short of it).
    await ev(() => window.__ironlog.ACT.pickSession()); await page.waitForTimeout(80);
    const added = await ev(() => { const L = window.__ironlog; const inS = new Set(L.state.draft.ex.map(b => b.exId)); const el = [...document.querySelectorAll('#pickList [data-act="pickDo"][data-ex]')].find(p => !inS.has(p.dataset.ex) && !(L.IDX().byEx[p.dataset.ex] || []).length); el.click(); return el.dataset.ex; });
    await page.waitForTimeout(150);
    const at = () => ev((id) => window.__ironlog.state.draft.ex.findIndex(b => b.exId === id), added);
    const a0 = await at();
    // 50, not 40 as before r60: the lift picked can be a barbell lift, and r60 asks about a load under its 45 lb bar (353).
    await type(W(a0, 0), '50'); await type(R(a0, 0), '12');
    if (mode === 'auto-mark off') await page.click(`[data-act="sDone"][data-b="${a0}"][data-s="0"]`); else await blur();
    await page.waitForTimeout(120);
    // Its first tick, below exercises not yet touched, moves it up 0.9 s later (the auto-reorder, r45), as a lifter's next
    // tap then finds it: wait for the move and find it again (on a busy machine the move landed mid-step, and the steps
    // below typed into the exercise that had taken its place).
    await page.waitForFunction(() => { const L = window.__ironlog; const d = L.state.draft; return !!d && d.ex.every(b => L.orderAt(b) < 0); }, null, { timeout: 10000 });
    const ai = await at();
    // A second set (r30), as before r54, when an exercise stopped with under half its sets done was saved as trimmed.
    await type(W(ai, 1), '50'); await type(R(ai, 1), '11');
    if (mode === 'auto-mark off') await page.click(`[data-act="sDone"][data-b="${ai}"][data-s="1"]`); else await blur();
    await page.waitForTimeout(120);
    ok(await ev((i) => { const b = window.__ironlog.state.draft.ex[i]; return b.sets[0].done && b.sets[0].r === 12 && !b.cut; }, ai), T + 'an exercise added after the trim is logged and not marked trimmed');

    // 9. Reload mid-session: everything as it was. No move of the auto-reorder still to come, so the snapshot is the
    // session as it stays (before 8b waited for its move, on a busy machine the move landed between the snapshot and the
    // reload, and the orders differed).
    await page.waitForFunction(() => { const L = window.__ironlog; const d = L.state.draft; return !!d && d.ex.every(b => L.orderAt(b) < 0); }, null, { timeout: 10000 });
    const pre = sig(await D());
    await page.reload(); await page.waitForFunction(() => window.__libs && window.__libs.chart); await page.waitForTimeout(200);
    const post = sig(await D());
    ok(JSON.stringify(pre) === JSON.stringify(post), T + 'a reload mid-session keeps every exercise, set, load and tick', { pre: pre.slice(0, 2), post: post.slice(0, 2) });

    // 10. Finish. Typed, unticked sets are offered and kept; nothing is saved at load 0 that had a load.
    // Since r54 nothing is saved marked trimmed: an exercise with fewer sets than usual is read so from the log (step 13).
    const exp = await ev(() => { const L = window.__ironlog; const d = L.state.draft; return d.ex.map(b => { const n = b.sets.filter(x => x.done || (!x.warm && +x.r > 0)).length; return { id: b.exId, n, w: b.sets.map((x, i) => (x.done || +x.r > 0) ? L.effW(b, i) : null).filter(v => v != null), cut: false }; }).filter(x => x.n); });
    const n0 = await ev(() => window.__ironlog.state.sessions.length);
    await ev(() => window.__ironlog.ACT.finish()); await page.waitForTimeout(150);
    if (await ev(() => (window.__ironlog.ui.modal || {}).kind === 'finish')) { await ev(() => document.querySelector('#modal [data-act="finSave"]').click()); await page.waitForTimeout(150); }
    for (let k = 0; k < 4; k++) { const m = await ev(() => { const m = window.__ironlog.ui.modal; return m && m.kind === 'confirm' ? document.getElementById('modal').innerText : null; }); if (!m) break; await ev(() => document.querySelector('#modal [data-act="mOk"]').click()); await page.waitForTimeout(150); }
    const saved = await ev(() => { const L = window.__ironlog; return L.state.sessions[L.state.sessions.length - 1]; });
    ok((await ev(() => window.__ironlog.state.sessions.length)) === n0 + 1 && !(await ev(() => window.__ironlog.state.draft)), T + 'Finish saves one session and closes it');
    const got = saved.ex.map(b => ({ id: b.exId, n: b.sets.length, w: b.sets.map(x => x.w), cut: !!b.cut }));
    ok(JSON.stringify(got.map(x => [x.id, x.n, x.cut])) === JSON.stringify(exp.map(x => [x.id, x.n, x.cut])), T + 'the saved session has exactly the sets entered, on the right exercises, with no trimmed marks', { got: got.map(x => [x.id, x.n, x.cut]), exp: exp.map(x => [x.id, x.n, x.cut]) });
    ok(got.every((b, i) => b.w.every((w, j) => Math.abs(w - (exp[i] ? exp[i].w[j] : w)) < 1e-6)), T + 'every saved load is the one the field showed; none fell to 0', { got: got.map(x => x.w), exp: exp.map(x => x.w) });
    await closeModal();

    // 11. History and the calendar find it.
    await ev(() => { const L = window.__ironlog; L.ui.tab = 'history'; L.render(); L.ACT.calOpen(); }); await page.waitForTimeout(80);
    await ev(() => document.querySelector('#modal [data-act="dayOpen"][data-date="2026-09-20"]').click()); await page.waitForTimeout(150);
    await ev(() => document.querySelector('#modal [data-act="wkOpen"]').click()); await page.waitForTimeout(150);
    ok(await ev((id) => { const L = window.__ironlog; const s = L.state.sessions.find(x => x.id === L.ui.histOpen); return L.ui.tab === 'history' && !!s && s.date === '2026-09-20'; }, saved.id), T + 'the calendar opens the session from today in History');

    // 12. Edit it from History: change one rep, save. Same number of sessions, the rep changed, loads kept.
    await ev((id) => window.__ironlog.ACT.histEdit({ dataset: { id } }), saved.id); await page.waitForTimeout(150);
    for (let k = 0; k < 2; k++) { if (!(await ev(() => window.__ironlog.ui.modal))) break; await ev(() => document.querySelector('#modal [data-act="mOk"]').click()); await page.waitForTimeout(120); }
    await ev(() => window.__ironlog.ACT.bOpen({ dataset: { b: '0' } })); await page.waitForTimeout(60);
    await type(R(0, 0), '9'); await blur();
    await ev(() => window.__ironlog.ACT.finish()); await page.waitForTimeout(150);
    if (await ev(() => (window.__ironlog.ui.modal || {}).kind === 'finish')) { await ev(() => document.querySelector('#modal [data-act="finSave"]').click()); await page.waitForTimeout(150); }
    for (let k = 0; k < 4; k++) { if (!(await ev(() => { const m = window.__ironlog.ui.modal; return m && m.kind === 'confirm'; }))) break; await ev(() => document.querySelector('#modal [data-act="mOk"]').click()); await page.waitForTimeout(150); }
    const ed = await ev((id) => { const L = window.__ironlog; const s = L.state.sessions.find(x => x.id === id); return { n: L.state.sessions.length, r: s && s.ex[0].sets[0].r, w: s && s.ex[0].sets.map(x => x.w) }; }, saved.id);
    ok(ed.n === n0 + 1 && ed.r === 9 && JSON.stringify(ed.w) === JSON.stringify(saved.ex[0].sets.map(x => x.w)), T + 'editing the saved session changes the rep and nothing else', ed);
    await closeModal();

    // 13. The next session reads this one (r26 rule). "Last" is always the
    // most recent session, labelled for what it was; since r54 (V's one
    // rule) that is read from the log: one short of its usual or done
    // lighter is labelled so, and its target still comes from its last
    // full session, and says so; grey reps follow today unless it was done
    // lighter or below its usual.
    const nx = await ev((sid) => { const L = window.__ironlog; const s = L.state.sessions.find(x => x.id === sid); const I = L.IDX();
      return s.ex.map(b => { const x = (I.byEx[b.exId] || []).find(q => q.sid === sid); const nb = L.newBlock(b.exId, { sets: 3, repMin: 6, repMax: 10, rir: 1, rest: 120, inc: 2.27 }, {}); return { id: b.exId, word: L.sessionWord(x), off: L.offTarget(x), under: L.lighter(x) || x.short === 'reading', last: nb.last, basis: nb.basis || null, lastR: nb.lastR, saved: b.sets.filter(x => !x.warm && !x.drop).map(x => x.r), topW: x.topW, base: (() => { if (!nb.basis) return null; const e = (I.byEx[b.exId] || []).filter(q => q.date === nb.basis && q.sid !== sid).pop(); return e ? { topW: e.topW, reps: e.pts.filter(p => Math.abs(p.w - e.topW) < 1e-6).map(p => p.r) } : null; })() }; }); }, saved.id);
    ok(nx.filter(x => x.off).every(x => x.word && new RegExp('^Last \\(Sep 20, ' + x.word + '\\)').test(x.last) && x.basis && x.basis < '2026-09-20'), T + 'an exercise short of its usual or done lighter shows today as Last, labelled so, and its target comes from an earlier full session', nx.filter(x => x.off).map(x => [x.word, x.last, x.basis]));
    ok(nx.filter(x => !x.off).every(x => /^Last \(Sep 20\):/.test(x.last) && !x.basis), T + 'an exercise done at its usual shows today as Last, with the target from today', nx.filter(x => !x.off).map(x => [x.last, x.basis]));
    // Since r55 (the journey audit's B1), a session short of its usual sets at another load than the target's session greys
    // that session's reps, at the load the target is at, not today's at a load it does not ask for.
    const atBase = x => x.base && Math.abs(x.base.topW - x.topW) > 1e-6;
    ok(nx.filter(x => !x.under).every(x => JSON.stringify(x.lastR) === JSON.stringify(atBase(x) ? x.base.reps : x.saved)),
      T + 'grey reps next time are the reps logged today, set by set, where today was not done lighter or below its usual, and at another load than its target\'s session, that session\'s reps there', nx.map(x => [x.lastR, x.saved, x.base, x.topW]));
    ok(nx.some(x => !x.off) && nx.some(x => x.off), T + '(both kinds were present, so the checks above mean something)');

    ok(!errors.length, T + 'no page errors (' + errors.join(' | ') + ')');
    await browser.close();
  }

  // ---- A session left open by the live build before r25 (r24) carries on here.
  const { engine } = require('./h');
  const browser = await engine.launch();
  const O = await open('baselines/r24.html', { browser, touch: true, clock: '2026-09-20T10:00:00' });
  await O.page.evaluate(() => { const L = window.__ironlog; L.state.settings.onboarded = true; L.makeDemo(); /* r30: history here, not sample data */ for (const k of ['sessions', 'bodyweights', 'measurements']) for (const x of L.state[k]) delete x.demo; L.invalidate && L.invalidate(); L.ui.tab = 'today'; L.ui.todayDay = 0; L.render(); });
  await O.page.click('.hero [data-act="startSession"]:not([data-light])'); await O.page.waitForTimeout(150);
  const old = await O.page.evaluate(() => { const L = window.__ironlog; const d = L.state.draft; d.ex[0].sets[0].w = 50; d.ex[0].sets[0].r = 8; d.ex[0].sets[0].done = true; d.ex[1].sets[0].r = 10; L.ACT.shortOpen(); L.ui.modal.mins = 30; L.ACT.shortApply(); L.saveNow(); return JSON.parse(__stored()); });
  await O.ctx.close();
  const N = await open('index.html', { browser, touch: true, state: old, clock: '2026-09-20T10:00:00' });
  const ev2 = (f, a) => N.page.evaluate(f, a);
  const nd = await ev2(() => JSON.parse(JSON.stringify(window.__ironlog.state.draft)));
  ok(nd && JSON.stringify(nd.ex.map(b => b.sets.map(x => [x.w, x.r, !!x.done]))) === JSON.stringify(old.draft.ex.map(b => b.sets.map(x => [x.w, x.r, !!x.done]))), 'r24 session in progress: every set, load and tick is the same after the update');
  ok(await ev2(() => [...document.querySelectorAll('.sg input[data-f="w"][data-b="0"]')].every(f => f.value !== '' || f.placeholder !== '')), 'r24 session: its filled-in loads still show');
  await ev2(() => window.__ironlog.ACT.finish()); await N.page.waitForTimeout(150);
    if (await ev2(() => (window.__ironlog.ui.modal || {}).kind === 'finish')) { await ev2(() => document.querySelector('#modal [data-act="finSave"]').click()); await N.page.waitForTimeout(150); }
  for (let k = 0; k < 4; k++) { if (!(await ev2(() => { const m = window.__ironlog.ui.modal; return m && m.kind === 'confirm'; }))) break; await ev2(() => document.querySelector('#modal [data-act="mOk"]').click()); await N.page.waitForTimeout(150); }
  const s2 = await ev2(() => { const L = window.__ironlog; return L.state.sessions[L.state.sessions.length - 1]; });
  ok(s2 && s2.date === '2026-09-20' && s2.ex[0].sets[0].w === 50 && s2.ex[0].sets[0].r === 8 && s2.ex.some(b => b.sets.some(x => x.r === 10)), 'r24 session: Finish saves the logged set and offers to keep the typed one', s2 && s2.ex.slice(0, 2));
  ok(!N.errors.length, 'r24 session: no page errors (' + N.errors.join(' | ') + ')');

  // ---- Sessions left open by r25, r26 and r27 (grey loads; r26 adds the
  // target's source date) carry on here the same way.
  for (const BV of ['r25', 'r26', 'r27', 'r28']) {
    const O5 = await open(`baselines/${BV}.html`, { browser, touch: true, clock: '2026-09-20T10:00:00' });
    await O5.page.evaluate(() => { const L = window.__ironlog; L.state.settings.onboarded = true; L.makeDemo(); /* r30: history here, not sample data */ for (const k of ['sessions', 'bodyweights', 'measurements']) for (const x of L.state[k]) delete x.demo; L.invalidate && L.invalidate(); L.ui.tab = 'today'; L.ui.todayDay = 0; L.render(); });
    await O5.page.click('.hero [data-act="startSession"]:not([data-light])'); await O5.page.waitForTimeout(150);
    const old5 = await O5.page.evaluate(() => { const L = window.__ironlog; const d = L.state.draft; d.ex[0].sets[0].r = 8; document.querySelector('.sg [data-act="sDone"][data-b="0"][data-s="0"]').click(); d.ex[1].sets[0].r = 10; L.ACT.shortOpen(); L.ui.modal.mins = 30; L.ACT.shortApply(); L.saveNow(); return JSON.parse(__stored()); }).catch(e => ({ err: String(e) }));
    await O5.ctx.close();
    ok(old5 && old5.draft && old5.draft.ex[1].sets[0].w == null && old5.draft.ex[1].sw != null, BV + ' session set up with a grey load stored empty', old5 && (old5.err || old5.draft && old5.draft.ex[1].sets[0]));
    const N5 = await open('index.html', { browser, touch: true, state: old5, clock: '2026-09-20T10:00:00' });
    const ev5 = (f, a) => N5.page.evaluate(f, a);
    const nd5 = await ev5(() => JSON.parse(JSON.stringify(window.__ironlog.state.draft)));
    ok(nd5 && JSON.stringify(nd5.ex.map(b => [b.sw, b.sets.map(x => [x.w, x.r, !!x.done])])) === JSON.stringify(old5.draft.ex.map(b => [b.sw, b.sets.map(x => [x.w, x.r, !!x.done])])), BV + ' session in progress: every set, load, tick and suggestion is the same after the update');
    ok(await ev5(() => { const f = document.querySelector('.sg input[data-f="w"][data-b="1"][data-s="0"]') || document.querySelector('.sg input[data-f="w"][data-b="1"]'); return !!f && f.value === '' && f.placeholder !== ''; }), BV + ' session: an empty load still shows its grey number');
    await ev5(() => window.__ironlog.ACT.finish()); await N5.page.waitForTimeout(150);
    if (await ev5(() => (window.__ironlog.ui.modal || {}).kind === 'finish')) { await ev5(() => document.querySelector('#modal [data-act="finSave"]').click()); await N5.page.waitForTimeout(150); }
    for (let k = 0; k < 4; k++) { if (!(await ev5(() => { const m = window.__ironlog.ui.modal; return m && m.kind === 'confirm'; }))) break; await ev5(() => document.querySelector('#modal [data-act="mOk"]').click()); await N5.page.waitForTimeout(150); }
    const s5 = await ev5(() => { const L = window.__ironlog; return L.state.sessions[L.state.sessions.length - 1]; });
    ok(s5 && s5.date === '2026-09-20' && s5.ex.every(b => b.sets.every(x => x.w != null)) && s5.ex[0].sets[0].r === 8 && s5.ex[0].sets[0].w === old5.draft.ex[0].sets[0].w, BV + ' session: Finish saves with every load written, none empty', s5 && s5.ex.slice(0, 2));
    ok(!N5.errors.length, BV + ' session: no page errors (' + N5.errors.join(' | ') + ')');
  }
  await browser.close();

  console.log(fails.length ? `${fails.length} FAILED` : 'ALL PASS');
  process.exit(fails.length ? 1 : 0);
})().catch(e => { console.log('FAIL crash', e); process.exit(1); });
