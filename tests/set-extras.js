// Partials and a set's two sides (3.0, V's items 13 and 138): kept with the set, shown where it is listed, and read only
// where they mean something. A set of partials alone is a set of the week and nothing else: read as 0 reps it took the next
// weight down. Of two sides the weaker one is the set's reps, and the weight lifted counts what each side did.
//   1  What each reading makes of them, worked out by hand.
//   2  As a lifter uses them: from the bar over the keypad while reps are typed, from the lift's menu, taken out again, and a set of partials alone.
//   3  Typed or dictated.
//   4  Kept: saved, edited in History, in the spreadsheet and read back, in the backup; and what it asks of the other phones.
//   5  A number corrected: a tap on one typed already selects it, reps, sides and partials as loads, and one far off is asked about.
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
  P.page.setDefaultTimeout(6000);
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
    const text = sel => ev(s => (document.querySelector(s)?.textContent || '').replace(/\s+/g, ' ').trim(), sel);
    const reps = i => `.sg input[data-f="r"][data-b="0"][data-s="${i}"]`, tick = i => `[data-act="sDone"][data-b="0"][data-s="${i}"]`, xf = (k, i) => `.xs input[data-xf="${k}"][data-s="${i}"]`;
    // The keypad: 336 px of the screen, told by the visible area as a phone does; up while a field has focus.
    const KB = 336, keys = up => ev(h => { const vv = window.visualViewport; if (h) Object.defineProperty(vv, 'height', { configurable: true, get: () => innerHeight - h }); else delete vv.height; vv.dispatchEvent(new Event('resize')); }, up ? KB : 0);
    const bar = () => ev(() => { const k = document.getElementById('kbar'), r = k.getBoundingClientRect(); return k.hidden ? null : { says: [...k.querySelectorAll('button')].map(x => x.textContent), top: Math.round(r.top), bottom: Math.round(r.bottom), page: Math.round(document.getElementById('page').getBoundingClientRect().bottom), low: Math.min(...[...k.querySelectorAll('button')].map(x => Math.round(x.getBoundingClientRect().height))) }; });
    let s;
    ok(!await bar() && !await ev(() => document.querySelector('.xs')), 'nothing of either shows before it is asked for');
    await P.page.click(reps(0)); await keys(true); await P.page.keyboard.type('8'); await wait(150);
    let k = await bar();
    ok(k && k.says.join() === 'Left and Right,+ Partials', 'reps being typed on a lift done one side at a time, a bar offers both', k);
    ok(k && k.bottom <= 844 - KB && k.page <= k.top && k.low >= 44, 'above the keypad, the page ending over it, its buttons big enough to tap', k);
    ok(await ev(sel => { const r = document.querySelector(sel).getBoundingClientRect(), t = document.getElementById('kbar').getBoundingClientRect(); return r.bottom <= t.top; }, reps(0)), 'and the box typed in is seen');
    await P.page.click('#kbar [data-k="pt"]'); await wait(150);
    s = (await sets())[0];
    ok(await ev(sel => document.activeElement === document.querySelector(sel), xf('pt', 0)) && !s.done && +s.r === 8, 'one tap goes on to the partials, the reps typed kept and the set not yet done', s);
    await P.page.keyboard.type('4'); await wait(120);
    ok((await bar())?.says.join() === 'Left and Right', 'the bar still offers the other', await bar());
    await P.page.click('#kbar [data-k="lr"]'); await wait(150);
    ok(await ev(sel => { const e = document.querySelector(sel); return document.activeElement === e && e.value === '8'; }, xf('left', 0)), 'left and right start from the reps typed');
    await P.page.keyboard.type('9'); await wait(150);
    s = (await sets())[0];
    ok(s.r === 8 && s.pt === 4 && JSON.stringify(s.lr) === '[9,8]' && !s.done, 'left 9 and right 8 make a set of 8, with its 4 partials', s);
    // On to the next set: its checkmark is where it was as the finger lands.
    await ev(sel => { document.getElementById('page').scrollTop += document.querySelector(sel).getBoundingClientRect().top - 260; }, reps(1)); await wait(350);
    const at = await ev(sel => { const r = document.querySelector(sel).getBoundingClientRect(); return [r.left + 20, r.top + 20]; }, reps(1));
    await P.page.touchscreen.tap(...at); await wait(900);
    s = await sets();
    ok(s[0].done && !s[1].done && await ev(sel => document.activeElement === document.querySelector(sel), reps(1)), 'leaving it for the next set marks it done, and the tap lands on the box it was on', s);
    ok(!await ev(() => document.querySelector('.xs')) && /Left 9, right 8, 4 partials/.test(await text('#blk-0')), 'its fields go, and the card says both under the set', await text('#blk-0'));
    ok(/\b1 set\b|1 of 3/.test(await text('#view')) && s.length === 3, 'one set logged');
    // From the menu: the last set done, which the second is once its box is left as it shows.
    await ev(() => document.activeElement.blur()); await keys(false); await wait(200);
    await P.page.click('[data-act="bMenu"][data-b="0"]'); await wait(250);
    await P.page.click('#modal [data-op="xOpen"][data-k="pt"]'); await wait(300);
    ok(await ev(sel => { const e = document.querySelector(sel); return !!e && e.value === '' && document.activeElement === e; }, xf('pt', 1)) && (await sets())[1].done && !await ev(() => window.__ironlog.ui.modal), 'the menu\'s "+ Partials" opens them for the last set done');
    await P.page.click(reps(0)); await wait(400); await P.page.click('#kbar [data-k="pt"]'); await wait(200);
    ok(await ev(sel => { const e = document.querySelector(sel); return !!e && e.value === '4'; }, xf('pt', 0)) && !await ev(() => document.querySelector('.xs input[data-s="1"]')), 'on another set the bar opens its own, as they are');
    await P.page.click('.xs [data-act="xOff"][data-k="pt"]'); await wait(400);
    s = (await sets())[0];
    ok(!s.pt && JSON.stringify(s.lr) === '[9,8]' && s.done && !await ev(() => document.querySelector('.xs')), 'its ✕ takes them out, the sides left', s);
    await P.page.fill(reps(0), '10'); await P.page.locator(reps(0)).blur(); await wait(300);
    ok(!/Left 9/.test(await text('#blk-0')) && (await sets())[0].r === 10, 'reps typed on the row since are the set\'s: the sides from before go', await text('#blk-0'));
    // Both sides the same.
    await ev(() => { const L = window.__ironlog; L.act(() => { Object.assign(L.state.draft.ex[0].sets[1], { done: false, r: null }); }, { inProgress: true }); L.render(); });
    await P.page.click(reps(1)); await wait(60); await P.page.click('#kbar [data-k="lr"]'); await wait(120);
    ok(await ev(sel => document.querySelector(sel).value === '' && +document.querySelector(sel).placeholder > 0, xf('left', 1)), 'with no reps typed yet the sides show the set\'s gray number');
    await P.page.keyboard.type('9'); await P.page.keyboard.press('Tab'); await wait(60); await P.page.fill(xf('right', 1), '9'); await wait(60);
    await P.page.click(tick(1)); await wait(900);
    s = (await sets())[1];
    ok(s.r === 9 && !s.lr && s.done, 'both sides the same are a set of 9, done by its checkmark', s);
    // Partials alone: 0 full reps, then its partials.
    await P.page.click(reps(2)); await P.page.keyboard.type('0'); await P.page.click('#kbar [data-k="pt"]'); await wait(120); await P.page.keyboard.type('7'); await wait(80);
    await P.page.click('#view .bh h3'); await wait(900);
    s = (await sets())[2];
    ok(s.done && s.r === 0 && s.pt === 7 && !await ev(() => window.__ironlog.ui.modal) && !/missed/i.test(await text('#toast, .toast')), '0 full reps with partials is logged, never as missed', [s, await text('#toast, .toast')]);
    // A warm-up, a lift done with both hands, and a hold.
    await be(P, TWO, []); await P.page.click('#view .btn.primary'); await wait(300);
    await P.page.click(reps(0)); await wait(100);
    ok((await bar())?.says.join() === '+ Partials', 'a lift done with both hands asks for no sides', await bar());
    await ev(() => document.activeElement.blur()); await P.page.click('.wbtn[data-b="0"][data-s="0"]'); await wait(200); await P.page.click(reps(0)); await wait(100);
    ok(!await bar(), 'and a warm-up for neither', await bar());
    await ev(() => document.activeElement.blur()); await wait(100);
    ok(!await bar(), 'with nothing typed the bar is gone');
    await be(P, 'plank', []); await P.page.click('#view .btn.primary'); await wait(300); await P.page.click(reps(0)); await wait(100);
    ok(!await bar(), 'a hold has none', await bar());
    await ev(() => document.activeElement.blur());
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
  if (run(5)) {
    // Each field is tapped with a finger and typed in as it is found: nothing is cleared first, as nobody does (NEW-572).
    const at = (f, i = 0) => (f === 'left' || f === 'right' || f === 'pt' ? `.xs input[data-xf="${f}"]` : `.sg input[data-f="${f}"]`) + `[data-b="0"][data-s="${i}"]`;
    const type = async (f, t, i) => { await P.page.tap(at(f, i)); await wait(80); await P.page.keyboard.type(t, { delay: 20 }); await wait(120); };
    // Tapped beside the field, then the keyboard's own Done: an iPhone's engine leaves the field on nothing that isn't a button.
    const away = async () => { await P.page.tap('#view h2'); await ev(() => document.activeElement.blur()); await wait(400); };
    const sets = () => ev(() => window.__ironlog.state.draft.ex[0].sets.map(x => ({ r: x.r, done: x.done, pt: x.pt, lr: x.lr })));
    const asks = () => ev(() => { const m = document.getElementById('modal'); return m.hidden ? null : m.innerText.replace(/\s+/g, ' ').trim(); });
    const begin = async exId => { await be(P, exId, [day('2026-12-08', exId, [S(50, 9), S(50, 9), S(50, 8)])], { settings: { autoDone: false } }); await P.page.tap('#view .btn.primary'); await wait(300); };
    await begin(TWO);
    await type('r', '11'); await P.page.tap('[data-act="sDone"][data-b="0"][data-s="0"]'); await wait(250);
    await type('r', '13'); await away();
    let s = (await sets())[0];
    ok(+s.r === 13 && s.done && !await asks(), 'reps typed over the reps of a set done: 11, then 13, is 13', { s, asks: await asks() });
    // Put right at once, the keyboard still up: the field tapped again and the right number typed (NEW-582: 1113, kept as 1000).
    for (const [f, a, b] of [['r', '11', '13'], ['w', '165', '170'], ['w', '1', '2']]) {
      // Slower than a double tap, which selects the number by itself.
      await type(f, a, 1); await wait(700); await type(f, b, 1); await away();
      const got = await ev(k => { const L = window.__ironlog, x = L.state.draft.ex[0].sets[1][k]; return k === 'w' ? Math.round(x / 0.45359237 * 100) / 100 : +x; }, f), said = await asks();
      ok(got === +b, `${f === 'r' ? 'reps' : 'a weight'}: ${a} typed, the field tapped again and ${b} typed, is ${b}`, { got, said });
      if (said) { await P.page.tap('#modal .btn:has-text("Fix It")'); await wait(250); await P.page.keyboard.type('50'); await away(); }
    }
    await type('r', '113'); await away();
    s = (await sets())[0]; let q = await asks();
    ok(/113 reps is way past/.test(q || '') && !s.done, 'a slip in the reps of a set done is asked about, as when it is checked off', { s, q });
    await P.page.tap('#modal [data-act="mAlt"], #modal .btn:has-text("Fix It")'); await wait(250); await P.page.keyboard.type('12'); await away();
    s = (await sets())[0]; ok(+s.r === 12, '"Fix It" goes back to the number, selected', s);
    await begin(ONE);
    const sides = async () => { await P.page.tap('#view [data-act="bMenu"][data-b="0"]'); await wait(200); await P.page.tap('#modal [data-op="xOpen"][data-k="lr"]'); await wait(300); };
    await sides();
    await P.page.keyboard.type('12', { delay: 20 }); await wait(120); await type('right', '10'); await away();
    s = (await sets())[0];
    ok(s.lr?.join() === '12,10' && +s.r === 10, 'left 12, then right tapped and 10 typed: 12 and 10', s);
    await sides(); await type('right', '11'); await wait(700); await type('right', '9'); await away();
    s = (await sets())[0];
    ok(s.lr?.join() === '12,9' && +s.r === 9, 'a side tapped again before it is left: 11, then 9, is 9', s);
    await sides();
    await type('right', '110'); await P.page.tap('[data-act="sDone"][data-b="0"][data-s="0"]'); await wait(300);
    s = (await sets())[0]; q = await asks();
    ok(/110 reps is way past/.test(q || '') && !s.done, 'a slip on one side is asked about too, though the set counts the weaker one', { s, q });
    await P.page.tap('#modal .btn:has-text("Fix It")'); await wait(300);
    ok(await ev(sel => document.activeElement === document.querySelector(sel), at('right')), 'and "Fix It" goes to that side');
    await P.page.keyboard.type('11'); await away();
    s = (await sets())[0]; ok(s.lr?.join() === '12,11', 'typed over, it is right', s);
  }
  if (run(4)) {
    const both = [S(50, 8, { pt: 4, lr: [9, 8] }), S(50, 0, { pt: 6 }), S(50, 8, { lr: [12, 7] })];
    await be(P, ONE, [day('2026-12-08', ONE, both)]);
    const kept = () => ev(() => window.__ironlog.state.sessions[0].ex[0].sets.map(x => [x.r, x.pt || 0, x.lr || null]));
    const want = '[[8,4,[9,8]],[0,6,null],[8,0,null]]';
    ok(JSON.stringify(await kept()) === want, 'as read: sides that no longer make the set\'s reps are dropped, the reps standing', await kept());
    await ev(() => { window.__ironlog.ui.tab = 'history'; window.__ironlog.render(); });
    await P.page.click('[data-act="histToggle"]'); await wait(200);
    const said = await ev(() => document.querySelector('[data-act="histToggle"]').closest('li,article,section,.hcard,.hc').textContent.replace(/\s+/g, ' '));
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
