// Lifts done in any order (3.0; V, 2026-12-27: "Exercise out of order and warmup tagging are frequent features"). The lift
// you are on is open and so is each one begun; one ahead shows its next set, and that row is live: its checkmark, its
// boxes and its number work as on the lift you are on, and the row stays under the finger as its card opens. The taps it
// all takes are counted in tests/taps.js.
//   1  Which lifts are open: at the start, one done out of order, by its checkmark or "Mark All Done", two in turns, one folded or opened by hand, a superset, a past workout, an edit.
//   2  Under the finger: a later lift's set logged, its box tapped, its number tapped, from the top of the page and scrolled, on three screens: the row moves by no more than a pixel, and the box is the same one, focused, what is typed in it kept.
//   3  A second tap in the same place, at once, takes the first back; it never lands on another set.
//   4  A lift ahead with warm-ups shows them and its first working set, and a set made a warm-up stays a row.
//   5  A page of four lifts is calm: at most 56 buttons and boxes to start with.
//   6  A lift picked up by its handle stays under the finger, whatever the scroll: moved a finger's width and let go it is where it was, the page too;
//      carried past the next it takes its place, and the next tap still works.
//   7  Scrolled into an open lift its name stays at the top of the screen, and a message with Undo never covers it.
// ORDER_ONLY=1,2 runs some sections. On 2.98 (baselines/r157.html), where every lift was open, sections 1, 4 and 5 fail; on 3.0, 6 and 7.
const { open, touchDriver } = require('./h');
const fails = [];
const ok = (c, m, x) => { if (!c) { fails.push(m); console.log('FAIL', m, x !== undefined ? JSON.stringify(x).slice(0, 900) : ''); } else console.log('ok  ', m); return !!c; };
const FILE = process.argv[2] || 'index.html';
const ONLY = process.env.ORDER_ONLY ? process.env.ORDER_ONLY.split(',') : null;
const run = n => !ONLY || ONLY.includes(String(n));
const wait = ms => new Promise(r => setTimeout(r, ms));
const LB = 0.45359237, TODAY = '2026-12-16'; // A Wednesday.
const LIFTS = [['backSquat', 225, 6], ['bench', 175, 9], ['cableRow', 120, 10], ['cableLateral', 15, 14], ['latPulldown', 130, 9]];
const day = n => new Date(Date.parse(TODAY + 'T12:00:00Z') - n * 864e5).toISOString().slice(0, 10);
const session = (ago, k) => ({ id: 's' + ago, date: day(ago), t: Date.parse(day(ago) + 'T18:00:00Z'), dayName: 'Full Body', routineId: 'R', dayId: 'd2', dayIdx: 2, pw: 1, durMin: 60, notes: '',
  ex: LIFTS.map(([exId, w, r]) => ({ exId, note: '', rr: [8, 12], ps: 3, sets: [0, 1, 2].map(() => ({ w: (w + k * 5) * LB, r, u: 'lb', rir: null, warm: false, drop: false })) })) });
const S = (b, s) => `[data-b="${b}"][data-s="${s}"]`, TICK = (b, s) => `[data-act="sDone"]${S(b, s)}`, BOX = (f, b, s) => `.sg input[data-f="${f}"]${S(b, s)}`;

async function lifter({ w = 390, h = 844, ss = false, n = 4 } = {}) {
  const P = await open(FILE, { w, h, touch: true, clock: TODAY + 'T10:00:00' });
  await P.page.evaluate(([sessions, lifts, ss]) => {
    const L = window.__ironlog, st = L.state;
    Object.assign(st.settings, { onboarded: true, unit: 'lb', rirMode: 'off', timerMode: 'auto', autoDone: true });
    const items = lifts.map(([exId], i) => ({ uid: 'u' + i, exId, sets: 3, repMin: 8, repMax: 12, rir: 2, rest: 120, ss: ss && i < 2 ? 'a' : null }));
    Object.assign(st, { routines: [{ id: 'R', name: 'Plan', schedule: 'weekly', days: [0, 1, 2, 3, 4, 5, 6].map(i => (i === 2 ? { id: 'd2', name: 'Full Body', items } : { id: 'd' + i, name: 'Rest', rest: true, items: [] })) }], activeRoutineId: 'R', sessions, cardio: [], breaks: [], bodyweights: [], measurements: [], injuries: [], draft: null, trash: [] });
    L.state = L.normalize(st); Object.assign(L.ui, { tab: 'today', modal: null }); L.invalidate(); L.saveNow(); L.render();
  }, [[21, 14, 7].map((a, i) => session(a, i)), LIFTS.slice(0, n), ss]);
  await wait(150);
  await P.page.click('[data-act="startSession"]'); await wait(200);
  const ev = (f, a) => P.page.evaluate(f, a);
  return { ...P, ev,
    // How each lift is drawn, by its id: open, ahead or done.
    cards: () => ev(() => { const L = window.__ironlog; return Object.fromEntries([...document.querySelectorAll('#view section.block')].map(b => [L.state.draft.ex[+b.dataset.bi].exId, b.classList.contains('folded') ? 'done' : b.classList.contains('ah') ? 'ahead' : 'open'])); }),
    at: exId => ev(id => window.__ironlog.state.draft.ex.findIndex(b => b.exId === id), exId) };
}
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);

(async () => {
  const one = async () => {
    const P = await lifter();
    ok(same(await P.cards(), { backSquat: 'open', bench: 'ahead', cableRow: 'ahead', cableLateral: 'ahead' }), 'to start, the first lift is open and the rest show their next set', await P.cards());
    ok(await P.ev(() => document.querySelectorAll('.cbtn.nx').length === 1 && !!document.querySelector('.block:not(.ah) .cbtn.nx')), 'only the lift you are on has the outlined checkmark');
    await P.page.click(TICK(2, 0)); await wait(300);
    const c = await P.cards();
    ok(c.cableRow === 'open' && c.bench === 'ahead' && c.cableLateral === 'ahead', 'a set logged on the third lift opens it', c);
    ok(await P.ev(() => !document.getElementById('timer').hidden), 'and starts the rest');
    await wait(1600);
    ok(await P.at('cableRow') === 0, 'a lift started goes above the ones not started', await P.at('cableRow'));
    const sq = await P.at('backSquat');
    await P.page.click(BOX('w', sq, 0)); await wait(200);
    let d = await P.cards();
    ok(d.backSquat === 'open' && d.cableRow === 'open', 'a tap in the box of another opens that one too, the one begun staying open', d);
    await P.page.click(BOX('r', await P.at('cableLateral'), 0)); await wait(200);
    d = await P.cards();
    ok(d.backSquat === 'ahead' && d.cableLateral === 'open' && d.cableRow === 'open', 'the one left with nothing in it is ahead again', d);
    await P.page.keyboard.type('13'); await wait(100); await P.page.click(BOX('r', await P.at('bench'), 0)); await wait(400);
    d = await P.cards();
    ok(d.cableLateral === 'open' && d.bench === 'open', 'one with a number typed stays open', d);
    // By hand.
    await P.page.click(`#blk-${await P.at('bench')} [data-act="bFold"]`); await wait(250);
    ok((await P.cards()).bench === 'ahead', 'folded by hand, a lift with sets left shows its next set');
    await P.page.click(`#blk-${await P.at('cableRow')} [data-act="bFold"]`); await wait(250);
    ok(await P.ev(() => /1 of 3 sets/.test([...document.querySelectorAll('.block.ah')].map(x => x.innerText).join())), 'and one part done says what is done');
    const r = await P.at('cableRow'); await P.page.click(TICK(r, 1)); await wait(250);
    ok((await P.cards()).cableRow === 'open', 'logging its next set opens it again');
    await P.page.click(`#blk-${await P.at('backSquat')} .ahn`); await wait(250);
    const q = await P.at('backSquat'), l = await P.at('cableLateral'); await P.page.click(BOX('w', l, 1)); await wait(250);
    ok((await P.cards()).backSquat === 'open' && q >= 0, 'one opened by its name stays open as another is started');
    // All sets done: a line.
    for (const [i] of [[2]]) await P.page.click(TICK(await P.at('cableRow'), i)); await wait(2200);
    ok((await P.cards()).cableRow === 'done', 'done, it folds to a line', await P.cards());
    ok(!P.errors.length, 'no page errors', P.errors); await P.browser.close();
  };
  const oneB = async () => {
    const P = await lifter({ ss: true });
    ok(same(await P.cards(), { backSquat: 'open', bench: 'open', cableRow: 'ahead', cableLateral: 'ahead' }), 'a superset you are on is open, both lifts', await P.cards());
    ok(await P.ev(() => [0, 1].every(i => ['sAdd', 'sDel', 'markAll', 'tStart'].every(a => document.querySelector(`#blk-${i} [data-act="${a}"]`)))), 'each with buttons for its own sets');
    await P.page.click('#blk-0 [data-act="markAll"]'); await wait(200);
    ok(await P.ev(() => { const e = window.__ironlog.state.draft.ex; return e[0].sets.every(s => s.done) && !e[1].sets.some(s => s.done); }), 'Mark All Done under one leaves the other');
    await P.page.click('[data-act="finish"]'); await wait(400); await P.page.click('#modal [data-act="finSave"]'); await wait(500);
    await P.ev(() => { const L = window.__ironlog; Object.assign(L.ui, { modal: null, tab: 'history', histOpen: {} }); document.getElementById('modal').hidden = true; L.render(); });
    await P.page.click('[data-act="histToggle"]', { force: true, timeout: 4000 }); await wait(200); await P.page.click('[data-act="histEdit"]', { timeout: 4000 }); await wait(300);
    ok(Object.values(await P.cards()).every(x => x === 'open'), 'a saved workout being edited has every lift open', await P.cards());
    await P.browser.close();
  };
  const oneC = async () => {
    const P = await lifter(), done = () => P.ev(() => window.__ironlog.state.draft.ex.map(b => `${b.exId} ${b.sets.filter(s => s.done).length}`).join()), was = 'backSquat 0,bench 0,cableRow 0,cableLateral 0';
    await P.page.click('#blk-2 .ahn'); await wait(250);
    await P.page.click('#blk-2 [data-act="markAll"]'); await wait(1600);
    ok(await done() === 'cableRow 3,backSquat 0,bench 0,cableLateral 0', '"Mark All Done" on the third lift moves it up above the ones not started, as its checkmark does', await done());
    const undo = await P.page.$('#toast [data-act="toastUndo"], #toast .tact, #toast button'); if (undo) await undo.click(); await wait(400);
    ok(!!undo && await done() === was, 'and Undo takes back its sets and its place together', await done());
    await P.browser.close();
  };
  const two = async (w, h) => {
    for (const [what, sel, f] of [['its set logged', (b, s) => TICK(b, s)], ['its weight box tapped', (b, s) => BOX('w', b, s), 'w'], ['its reps box tapped', (b, s) => BOX('r', b, s), 'r'], ['its number tapped', (b, s) => `.wbtn${S(b, s)}`]]) {
      const P = await lifter({ w, h, n: 5 }), bad = [];
      for (const b of [1, 2, 3, 4]) for (const from of ['top', 'mid', 'low']) {
        await P.ev(() => { document.activeElement.blur(); }); await wait(80);
        await P.ev(() => { const L = window.__ironlog, W = L.state.draft; W.ex.forEach(x => x.sets.forEach(s => Object.assign(s, { done: false, w: null, r: null, warm: false, drop: false }))); Object.assign(L.ui, { modal: null }); L.ui.tab = 'plan'; L.ui.blkOpen.clear(); L.ui.blkShut.clear(); L.ui.tab = 'today'; L.invalidate(); L.saveNow(); L.render(); });
        // The first lift, open, is the one you are on.
        await P.page.evaluate(() => { document.getElementById('page').scrollTop = 0; }); await wait(60);
        await P.page.click(BOX('r', 0, 0)); await wait(60); await P.page.evaluate(() => { document.querySelector('input:focus').dataset.cleared = '1'; document.activeElement.blur(); }); await wait(60);
        const y = await P.ev(([sel, from]) => {
          const pg = document.getElementById('page'), r = document.querySelector(sel).getBoundingClientRect(), h = innerHeight;
          const want = from === 'top' ? 0 : pg.scrollTop + r.top - (from === 'mid' ? h * 0.45 : h * 0.72);
          pg.scrollTop = Math.max(0, want); document.querySelector(sel).__mine = true;
          return document.querySelector(sel).getBoundingClientRect().top;
        }, [sel(b, 0), from]);
        if (y > h - 150) continue; // Under the bars: the lifter scrolls first.
        await wait(260);
        const box = await P.page.locator(sel(b, 0)).boundingBox();
        await P.page.touchscreen.tap(box.x + box.width / 2, box.y + box.height / 2); await wait(120);
        const now = await P.ev(sel => { const e = document.querySelector(sel); return { top: e.getBoundingClientRect().top, mine: !!e.__mine, foc: document.activeElement === e, open: !e.closest('.ah') }; }, sel(b, 0));
        if (Math.abs(now.top - y) > 1 || !now.mine || (f && !now.foc) || (what !== 'its number tapped' && !now.open)) bad.push([b, from, Math.round(now.top - y), now]);
        if (f) {
          await P.page.keyboard.type(f === 'w' ? '95' : '7'); await wait(60);
          const v = await P.ev(sel => { const e = document.querySelector(sel); return [e.value, document.activeElement === e, Math.round(e.getBoundingClientRect().top)]; }, sel(b, 0));
          if (v[0] !== (f === 'w' ? '95' : '7') || !v[1] || Math.abs(v[2] - y) > 1.5) bad.push([b, from, 'typed', v]);
        }
      }
      ok(!bad.length, `${w} x ${h}: a later lift with ${what} opens around it: the row stays where it is${f ? ', the box focused and typed in' : ''}`, bad);
      ok(!P.errors.length, `${w} x ${h}: no page errors`, P.errors); await P.browser.close();
    }
  };
  const three = async () => {
    const P = await lifter({ w: 375, h: 667 }), bad = [];
    for (const [b, at] of [[1, 300], [2, 300], [3, 300], [1, 480], [2, 480], [3, 480]]) {
      await P.ev(([sel, at]) => { const pg = document.getElementById('page'), r = document.querySelector(sel).getBoundingClientRect(); pg.scrollTop += r.top - at; }, [TICK(b, 0), at]); await wait(300);
      const box = await P.page.locator(TICK(b, 0)).boundingBox(), id = await P.ev(b => window.__ironlog.state.draft.ex[b].exId, b), tap = () => P.page.touchscreen.tap(box.x + 22, box.y + 22);
      await tap(); await wait(90); await tap(); await wait(700);
      const done = await P.ev(() => window.__ironlog.state.draft.ex.flatMap(x => x.sets.map(s => s.done ? 1 : 0)).reduce((a, x) => a + x, 0));
      if (done) bad.push([id, done]);
    }
    ok(!bad.length, 'two quick taps on a later lift\'s checkmark log it and take it back, nothing else ticked', bad);
    await P.browser.close();
  };
  const four = async () => {
    const P = await lifter();
    // Two warm-ups as a workout opened again shows them: on one line.
    await P.ev(() => { const L = window.__ironlog; L.act(() => { const b = L.state.draft.ex[2]; b.sets.unshift(...[60, 90].map(n => ({ ...structuredClone(b.sets[0]), rid: 'w' + n, w: n * 0.45359237, ap: n * 0.45359237, u: 'lb', warm: true }))); }, { inProgress: true }); L.render(); }); await wait(150);
    const rows = b => P.ev(b => [...document.querySelectorAll(`#blk-${b} .wul,#blk-${b} .sg:not(.head)`)].map(x => (x.classList.contains('wul') ? 'warm-ups' : x.querySelector('.wbtn').textContent)), b);
    ok(same(await rows(2), ['1']), 'a lift ahead with warm-ups shows its first working set alone, no taller for them', await rows(2));
    await P.page.click('#blk-2 .ahn'); await wait(250);
    ok(same(await rows(2), ['warm-ups', '1', '2', '3']), 'opened, its warm-ups are one line over its sets', await rows(2));
    await P.page.click('#blk-2 [data-act="warmDone"]'); await wait(250);
    ok(await P.ev(() => window.__ironlog.state.draft.ex[2].sets.map(s => !!s.done).join()) === 'true,true,false,false,false' && (await P.cards()).cableRow === 'open', 'one tap on that line logs them, the lift still open');
    await P.browser.close();
    const Q = await lifter(), q = b => Q.ev(b => [...document.querySelectorAll(`#blk-${b} .sg:not(.head)`)].map(x => x.querySelector('.wbtn').textContent), b);
    await Q.page.click(`.wbtn${S(2, 0)}`); await wait(200);
    ok(same(await q(2), ['W', '1']), 'its set made a warm-up stays a row, the next working set under it', await q(2));
    await Q.page.click(`.wbtn${S(2, 0)}`); await wait(200);
    ok(same(await q(2), ['↳']) && (await Q.ev(() => window.__ironlog.state.draft.ex[2].sets[0].drop)), 'again, a drop set', await q(2));
    await Q.page.click(`.wbtn${S(2, 0)}`); await wait(200);
    ok(same(await q(2), ['1']) && !(await Q.ev(() => { const s = window.__ironlog.state.draft.ex[2].sets[0]; return s.warm || s.drop; })), 'and again, a working set', await q(2));
    ok(!await Q.ev(() => document.querySelector('#modal .sheet')), 'with no sheet opened');
    await Q.browser.close();
  };
  const five = async () => {
    const P = await lifter();
    const n = await P.ev(() => [...document.querySelectorAll('#view button,#view input,#view textarea,#view select')].filter(e => e.getClientRects().length).length);
    if (process.env.ORDER_SAY) console.log(await P.ev(() => { const c = {}; for (const e of document.querySelectorAll('#view button,#view input,#view textarea,#view select')) if (e.getClientRects().length) { const k = e.dataset.act || e.dataset.f || e.tagName; c[k] = (c[k] || 0) + 1; } return JSON.stringify(c); }));
    ok(n <= 56, `a workout of four lifts has ${n} buttons and boxes to start with (101 in 2.98)`, n);
    await P.browser.close();
  };
  const six = async () => {
    const P = await lifter({ n: 5 }), T = await touchDriver(P.page); let at = [0, 0];
    const touch = (k, x = at[0], y = at[1]) => { at = [x, y]; return T(k, x, y); }, order = () => P.ev(() => window.__ironlog.state.draft.ex.map(b => b.exId).join(' '));
    const grip = b => `#blk-${b} .bgrip`, scroll = () => P.ev(() => document.getElementById('page').scrollTop), was = await order();
    // A handle brought to a height on the screen, measured from the top of the page, where no name is held at the top.
    const bring = async (b, y) => { await P.ev(([sel, y]) => { const p = document.getElementById('page'); p.scrollTop = 0; p.scrollTop = document.querySelector(sel).getBoundingClientRect().top - y; }, [grip(b), y]); await wait(250); };
    // Every lift opened, so what is above the one picked up closes by a screen or more.
    for (const b of [1, 2, 3, 4]) { await P.page.click(`#blk-${b} .ahn`); await wait(200); }
    const off = [], jumped = [];
    for (const b of [0, 1, 2, 3, 4]) for (const y of [180, 420, 600]) {
      await bring(b, y);
      const g = await P.page.locator(grip(b)).boundingBox(), x = g.x + g.width / 2, y0 = g.y + g.height / 2, p0 = await scroll();
      if (y0 > 720) continue; // Under the bars: the lifter scrolls first.
      await touch('touchStart', x, y0); await wait(120);
      for (let i = 1; i <= 6; i++) { await touch('touchMove', x, y0 + i * 2); await wait(30); }
      await wait(250);
      const held = await P.ev(() => { const e = document.querySelector('.sortable-fallback .bgrip') || document.querySelector('.sortable-ghost .bgrip'), r = e && e.getBoundingClientRect(); return r && r.top + r.height / 2; });
      if (held == null || Math.abs(held - (y0 + 12)) > 14) off.push([b, y, held && Math.round(held - y0 - 12)]);
      await touch('touchEnd'); await wait(450);
      if (await order() !== was || Math.abs(await scroll() - p0) > 2) jumped.push([b, y, await order(), Math.round(await scroll() - p0)]);
    }
    ok(!off.length, '6. a lift picked up by its handle stays under the finger, from anywhere on the page', off);
    ok(!jumped.length, '6. let go 12 px from there, it and the page are where they were', jumped);
    // Carried down until the next lift is above it.
    await bring(1, 300);
    const g = await P.page.locator(grip(1)).boundingBox(), x = g.x + g.width / 2; let y = g.y + g.height / 2;
    const next = () => P.ev(() => { const l = [...document.querySelectorAll('#view section.block')].filter(e => !e.classList.contains('sortable-fallback')); return l.findIndex(e => e.classList.contains('sortable-ghost')); });
    await touch('touchStart', x, y); await wait(120); for (let i = 0; i < 60 && await next() !== 2; i++) { y += 5; await touch('touchMove', x, y); await wait(40); }
    await wait(300); await touch('touchEnd'); await wait(500);
    ok(await order() === 'backSquat cableRow bench cableLateral latPulldown', '6. carried past the next, it takes its place', await order());
    ok(await P.ev(() => !document.querySelector('.sortable-fallback,.sortable-ghost') && !document.body.classList.contains('blkdrag') && !document.getElementById('view').getAttribute('style')), '6. and nothing of the drag is left on the page');
    const fold = () => P.ev(() => document.querySelector('#blk-2').classList.contains('ah')); await P.page.locator('#blk-2 [data-act="bFold"]').tap(); await wait(300);
    ok(await fold(), '6. the next tap works: the arrow folds it'); ok(!P.errors.length, '6. no page errors', P.errors); await P.browser.close();
  };
  const seven = async (w, h) => {
    const P = await lifter({ w, h }), at = `7. ${w} x ${h}: `;
    const read = () => P.ev(() => { const r = e => { const b = e.getBoundingClientRect(); return [Math.round(b.top), Math.round(b.bottom)]; }, t = document.getElementById('toast'), n = document.querySelector('#blk-0 h3'), b = n.getBoundingClientRect(); return { name: r(n), seen: n.contains(document.elementFromPoint(b.left + 12, b.top + b.height / 2)), msg: t.hidden ? null : r(t), title: r(document.querySelector('#view h2,#view h1')) }; });
    const say = () => P.ev(() => window.__ironlog.toast('Swapped to Dumbbell Bench Press', true)), to = y => P.ev(y => { document.getElementById('page').scrollTop = y; }, y);
    await to(0); await say(); await wait(300); let a = await read(); ok(a.msg && a.msg[1] <= a.title[0], at + 'at the top of the page a message is above the title of the workout', a);
    const low = await P.ev(() => { const p = document.getElementById('page'), r = document.querySelector('#blk-0').getBoundingClientRect(); return p.scrollTop + r.top + r.height * 0.45; });
    await to(low); await say(); await wait(300); a = await read(); ok(a.msg && a.seen && a.name[0] >= a.msg[1], at + "scrolled into the lift, it is above the lift's name", a);
    await P.ev(() => { document.getElementById('toast').hidden = true; }); await wait(300); a = await read(); ok(a.seen && a.name[0] >= 0 && a.name[1] < 80, at + 'and with no message the name is at the top of the screen', a);
    await P.page.click('#blk-0 [data-act="bMenu"]'); await wait(250); ok(await P.ev(() => !!window.__ironlog.ui.modal), at + 'its menu opens from there'); await P.browser.close();
  };
  const jobs = [];
  if (run(1)) jobs.push(one, oneB, oneC);
  if (run(2)) jobs.push(() => two(390, 844), () => two(375, 667), () => two(430, 932));
  if (run(3)) jobs.push(three); if (run(4)) jobs.push(four); if (run(5)) jobs.push(five); if (run(6)) jobs.push(six); if (run(7)) jobs.push(() => seven(390, 844), () => seven(320, 640));
  // Three browsers at a time.
  const next = async () => { for (let j = jobs.shift(); j; j = jobs.shift()) await j().catch(e => ok(false, 'a section stopped', e.message.slice(0, 500))); };
  await Promise.all([next(), next(), next()]);
  console.log(fails.length ? `${fails.length} FAILED` : 'ALL PASS');
  process.exit(fails.length ? 1 : 0);
})();
