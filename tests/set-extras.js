// Partials and a set's two sides (3.0, V's items 13 and 138): kept with the set, shown where it is listed, and read only
// where they mean something. A set of partials alone is a set of the week and nothing else: read as 0 reps it took the next
// weight down. Of two sides the weaker one is the set's reps, and the weight lifted counts what each side did.
//   1  What each reading makes of them, worked out by hand.
//   2  A set's sheet, opened by its number, as a lifter uses it: its kind, partials, sides and Remove Set.
//   3  Typed or dictated.
//   4  Kept: saved, edited in History, in the spreadsheet and read back, in the backup; and what it asks of the other phones.
// EXTRAS_ONLY=1,3 runs some sections.
const { open } = require('./h');
const fs = require('fs');
const fails = [];
const ok = (c, m, x) => { if (!c) { fails.push(m); console.log('FAIL', m, x !== undefined ? JSON.stringify(x).slice(0, 900) : ''); } else console.log('ok  ', m); return !!c; };
const FILE = process.argv[2] || 'index.html';
const ONLY = process.env.EXTRAS_ONLY ? process.env.EXTRAS_ONLY.split(',') : null;
const run = n => !ONLY || ONLY.includes(String(n));
const wait = ms => new Promise(r => setTimeout(r, ms));
const LB = 0.45359237, TODAY = '2026-12-14';
const S = (w, r, x = {}) => ({ w: w * LB, r, rir: null, warm: false, drop: false, u: 'lb', ...x });
const day = (date, exId, sets, x = {}) => ({ id: 's' + date + exId, date, t: Date.parse(date + 'T18:00:00Z'), dayName: 'A', routineId: 'R', dayId: 'd0', ex: [{ exId, note: '', rr: [8, 10], ps: 3, sets }], ...x });
const PLAN = exId => ({ id: 'R', name: 'Plan', schedule: 'rotation', days: [{ id: 'd0', name: 'A', items: [{ uid: 'i0', exId, sets: 3, repMin: 8, repMax: 10, rir: 2, rest: 90, ss: null }] }] });
const ONE = 'dbRow', TWO = 'bench';
const be = (P, exId, sessions, more = {}) => P.page.evaluate(([R, sessions, more]) => {
  const L = window.__ironlog, st = L.state;
  Object.assign(st.settings, { onboarded: true, unit: 'lb', rirMode: 'off', timerMode: 'off' }, more.settings || {});
  Object.assign(st, { routines: [R], activeRoutineId: 'R', sessions, cardio: [], breaks: [], draft: null, trash: [] });
  L.state = L.normalize(st); Object.assign(L.ui, { modal: null, tab: 'today' }); L.invalidate(); L.saveNow(); L.render();
}, [PLAN(exId), sessions, more]);

(async () => {
  const P = await open(FILE, { w: 390, h: 844, touch: true, clock: TODAY + 'T10:00:00' });
  const ev = (f, a) => P.page.evaluate(f, a);
  const ask = exId => ev(id => { const L = window.__ironlog, q = L.suggest(id, { sets: 3, repMin: 8, repMax: 10, rir: 2, rest: 90 }, {}); return Math.round(q.w / 0.45359237 * 10) / 10; }, exId);
  if (run(1)) {
    const base = [day('2026-12-01', TWO, [S(50, 10), S(50, 10), S(50, 9)])];
    await be(P, TWO, base);
    const at = await ask(TWO);
    for (const [n, name] of [[1, 'one workout'], [2, 'two workouts in a row']]) {
      await be(P, TWO, [...base, ...['2026-12-04', '2026-12-08'].slice(0, n).map(d => day(d, TWO, [S(50, 0, { pt: 12 }), S(50, 0, { pt: 10 }), S(50, 0, { pt: 9 })]))]);
      ok(await ask(TWO) === at, `${name} of partials alone leave${n === 1 ? 's' : ''} the next weight as it was (${at} lb)`, await ask(TWO));
    }
    const wk = () => ev(() => { const L = window.__ironlog, I = L.IDX(); return Object.values(I.weekHard).reduce((a, x) => a + x, 0); });
    await be(P, TWO, [day('2026-12-08', TWO, [S(50, 0, { pt: 12 }), S(50, 0, { pt: 10 })])]);
    ok(await wk() === 2, 'each is one set of its week', await wk());
    ok(await ev(id => !(window.__ironlog.IDX().byEx[id] || []).some(x => x.best != null || x.pts.length), TWO), 'and no best estimate, load or trend is read from it');
    await be(P, TWO, [day('2026-12-01', TWO, [S(100, 8)]), day('2026-12-08', TWO, [S(100, 8, { pt: 4 })])]);
    const same = await ev(id => { const xs = window.__ironlog.IDX().byEx[id]; return [xs[0].best === xs[1].best, xs[0].vol === xs[1].vol, xs[0].pts[0].r === xs[1].pts[0].r]; }, TWO);
    ok(same.every(Boolean), 'partials after full reps change no estimate, weight lifted or reps', same);
    await be(P, ONE, [day('2026-12-08', ONE, [S(50, 8, { lr: [9, 8] })])]);
    const two = await ev(id => { const L = window.__ironlog, x = L.IDX().byEx[id][0]; return { lb: Math.round(x.vol / 0.45359237 / (L.EX(id).perSide ? 1 : 0)), r: x.pts[0].r }; }, ONE);
    ok(two.lb === 850 && two.r === 8, 'left 9 and right 8 at 50 lb lift 850 lb, and read as 8 reps', two);
    ok(await wk() === 1, 'two sides are one set of the week', await wk());
  }
  if (run(2)) {
    await be(P, ONE, [day('2026-12-08', ONE, [S(50, 9), S(50, 9), S(50, 8)])]);
    await P.page.click('#view .btn.primary'); await wait(300);
    const sets = () => ev(() => window.__ironlog.state.draft.ex[0].sets.map(x => ({ r: x.r, done: x.done, pt: x.pt, lr: x.lr, warm: x.warm, drop: x.drop })));
    const openSet = async i => { await P.page.click(`[data-act="setOpen"][data-b="0"][data-s="${i}"]`); await wait(250); };
    const type = async (k, v) => { const f = P.page.locator(`#modal [data-sf="${k}"]`); await f.fill(v); await f.blur(); await wait(200); };
    const text = sel => ev(s => (document.querySelector(s)?.textContent || '').replace(/\s+/g, ' ').trim(), sel);
    let s; await openSet(2); await P.page.click('#modal [data-act="setAs"][data-k="warm"]'); await wait(250);
    ok((await sets())[2].warm && !await ev(() => window.__ironlog.ui.modal), 'one tap makes it a warm-up and closes the sheet');
    await openSet(2);
    ok(await ev(() => document.querySelector('#modal [aria-pressed="true"]').textContent.includes('Warm-Up')), 'the sheet says what the set is');
    await P.page.click('#modal [data-act="setAs"][data-k="drop"]'); await wait(250);
    s = (await sets())[2]; ok(s.drop && !s.warm, 'and a drop set by one more', s);
    await P.page.click('[data-act="sDone"][data-b="0"][data-s="0"]'); await wait(200);
    await openSet(0);
    ok(await ev(() => !['INPUT', 'TEXTAREA'].includes(document.activeElement.tagName)), 'opening it brings no keyboard up');
    await type('pt', '4'); await type('left', '9'); await type('right', '8');
    s = (await sets())[0];
    ok(s.r === 8 && s.pt === 4 && JSON.stringify(s.lr) === '[9,8]' && s.done, 'left 9 and right 8 make a set of 8, with its 4 partials', s);
    await P.page.click('#modal .sheet-h .ib'); await wait(200);
    ok(/Left 9, right 8 · 4 partials/.test(await text('#blk-0')), 'the card says both under the set', await text('#blk-0'));
    await P.page.fill('.sg input[data-f="r"][data-b="0"][data-s="0"]', '10'); await P.page.locator('.sg input[data-f="r"][data-b="0"][data-s="0"]').blur(); await wait(250);
    ok(!/Left 9/.test(await text('#blk-0')) && /4 partials/.test(await text('#blk-0')), 'reps typed on the row since are the set\'s: the sides from before go', await text('#blk-0'));
    await openSet(1); await type('left', '9'); await type('right', '9');
    s = (await sets())[1];
    ok(s.r === 9 && !s.lr && s.done, 'both sides the same are a set of 9, marked done as reps typed are', s);
    await P.page.click('#modal .sheet-h .ib'); await wait(200);
    await openSet(0); await P.page.click('#modal [data-act="setGo"]'); await wait(300);
    ok((await sets()).length === 2 && !await ev(() => window.__ironlog.ui.modal), 'Remove Set takes a logged set out with no question');
    await P.page.click('#toast button'); await wait(300);
    s = (await sets())[0]; ok((await sets()).length === 3 && s.r === 10 && s.pt === 4, 'and Undo brings it back with its partials', s);
    // Partials alone: 0 reps typed on the row, then its partials.
    await ev(() => { const L = window.__ironlog; L.act(() => { L.state.draft.ex[0].sets.push({ w: null, r: null, rir: null, warm: false, drop: false, done: false }); }, { inProgress: true }); L.render(); });
    await openSet(3); await type('pt', '7'); await P.page.click('#modal .sheet-h .ib'); await wait(200);
    ok(!(await sets())[3].done, 'partials typed alone do not mark a set done');
    await P.page.fill('.sg input[data-f="r"][data-b="0"][data-s="3"]', '0'); await P.page.locator('.sg input[data-f="r"][data-b="0"][data-s="3"]').blur(); await wait(300);
    s = (await sets())[3];
    ok(s.done && s.r === 0 && !await ev(() => window.__ironlog.ui.modal) && !/missed/i.test(await text('#toast, .toast')), '0 full reps with partials is logged, never as missed', [s, await text('#toast, .toast')]);
    await be(P, TWO, []);
    await P.page.click('#view .btn.primary'); await wait(300); await openSet(0);
    ok(await ev(() => !document.querySelector('#modal [data-sf="left"]') && !!document.querySelector('#modal [data-sf="pt"]')), 'a lift done with both hands asks for no sides');
    await P.page.click('#modal .sheet-h .ib'); await wait(200);
  }
  if (run(3)) {
    const read = (t, bw) => ev(([t, bw]) => { const xs = window.__ironlog.parseSets(t, { bw }, null, v => v, false); return xs && xs.map(x => [x.w, x.r, x.pt || 0, x.lr || null]); }, [t, bw]);
    for (const [t, want, bw] of [
      ['100x8 plus 4 partials', [[100, 8, 4, null]]],
      ['100x8, 7 plus 3 partials, 6', [[100, 8, 0, null], [100, 7, 3, null], [100, 6, 0, null]]],
      ['100 x 12 partials', [[100, 0, 12, null]]],
      ['bw x 10 + 5 partials', [[0, 10, 5, null]], true],
      ['50 x left 9 right 8', [[50, 8, 0, [9, 8]]]],
      ['50 for 9 left, 8 right, 8', [[50, 8, 0, [9, 8]], [50, 8, 0, null]]],
      ['50 x 9 left and 9 right with 2 partials', [[50, 9, 2, null]]],
      ['100x8@1 plus 4 partials', [[100, 8, 4, null]]],
      ['100x8 partials left', null]
    ]) { const got = await read(t, bw); ok(JSON.stringify(got) === JSON.stringify(want), `"${t}" reads as ${want ? want.map(x => `${x[0]}×${x[1]}${x[2] ? ` with ${x[2]} partials` : ''}${x[3] ? ` (${x[3].join(' and ')})` : ''}`).join(', ') : 'nothing, and says so'}`, got); }
  }
  if (run(4)) {
    const both = [S(50, 8, { pt: 4, lr: [9, 8] }), S(50, 0, { pt: 6 }), S(50, 8, { lr: [12, 7] })];
    await be(P, ONE, [day('2026-12-08', ONE, both)]);
    const kept = () => ev(() => window.__ironlog.state.sessions[0].ex[0].sets.map(x => [x.r, x.pt || 0, x.lr || null]));
    const want = '[[8,4,[9,8]],[0,6,null],[8,0,null]]';
    ok(JSON.stringify(await kept()) === want, 'as read: sides that no longer make the set\'s reps are dropped, the reps standing', await kept());
    await ev(() => { window.__ironlog.ui.tab = 'history'; window.__ironlog.render(); });
    await P.page.click('[data-act="histToggle"]'); await wait(200);
    const said = await ev(() => document.querySelector('.hitem .panel').textContent.replace(/\s+/g, ' '));
    ok(/50×9 left and 8 right with 4 partials, 50×6 partials, 50×8/.test(said), 'History says them in words', said.slice(0, 200));
    await P.page.click('[data-act="histEdit"]'); await wait(300);
    await ev(() => { const L = window.__ironlog; L.act(() => { L.state.draft.ex[0].note = 'x'; }, { inProgress: true }); });
    await P.page.click('[data-act="finish"]'); await wait(500);
    const saved = await ev(() => [window.__ironlog.state.sessions[0].ex[0].note, !!window.__ironlog.state.draft]);
    ok(JSON.stringify(await kept()) === want && saved[0] === 'x' && !saved[1], 'a past workout edited keeps both on every set', [await kept(), saved]);
    const [dl] = await Promise.all([P.page.waitForEvent('download'), ev(() => window.__ironlog.exportCSV())]);
    const csv = fs.readFileSync(await dl.path(), 'utf8');
    const back = await ev(text => { const L = window.__ironlog, rows = L.impRows(text), r = L.impFromTable(rows, L.impHeader(rows[0])); return r.sessions[0].items[0].sets.map(x => [x.r, x.pt || 0, x.lr || null]); }, csv);
    ok(JSON.stringify(back) === want, 'the spreadsheet has them, and reads back as it was', back);
    const level = () => ev(() => window.__ironlog.levelNeeded());
    const hi = await level(); await be(P, ONE, [day('2026-12-08', ONE, [S(50, 8)])]); const lo = await level();
    ok(hi > lo, 'the account asks the other phones for a build that keeps them, only once a set has one', [hi, lo]);
  }
  ok(!P.errors.length, 'no page errors', P.errors);
  await P.browser.close();
  console.log(fails.length ? `${fails.length} FAILED` : 'ALL PASS');
  process.exit(fails.length ? 1 : 0);
})().catch(e => { console.log('FAIL suite stopped', e.message.slice(0, 600)); process.exit(1); });
