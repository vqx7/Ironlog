// "Hold the Weight" on one lift and "Push Me to Progress" for every lift (2.97, item 148; model.ts holdsIn): one rule, by taps.
// A feature suite (CLAUDE.md, Tests), its numbers worked out here from the rule (docs/RULES.md), never read from the app.
// Every check fails on the build before (`node tests/hold-weight.js baselines/r154.html`) but the guards, named so.
//   1  A lift that would go up, held from its workout's "Load Step": last time's sets at last time's load, nothing to beat, no
//      "+1", the sheet and the menu saying so; let go, the target as it was. The load step stays as it was set.
//   2  Its next sets: far more reps than asked move nothing; held after a raise, the sets to come go back.
//   3  What comes first: a lighter day, a break, an injury (guards), and after the break the weight it was held at, no more.
//   4  Workouts in a row: a hold stays at its load, best sets still count as PRs, and it is never called stalled, falling or
//      a weak spot, on Today, Stats, or its card.
//   5  Plan: "Load", "Hold the Weight", the same hold on both days and in the workout; it stays through a save, a backup and
//      the exercise's editor.
//   6  "Push Me to Progress" off: every lift held, the coach's one line, no deload asked for, Plan and "Load Step" saying why,
//      "Adjust the Next Sets" out of use; on again, everything as it was, a lift held by itself still held.
//   7  Seen: 320 and 390 px, light and dark, nothing wider than the screen, every new control 44 px tall.
//   8  Every log without a hold is asked exactly what it was (a guard).
// HOLD_ONLY=1,6 runs some sections; SHOTS=dir keeps pictures.
const { open } = require('./h');
const fails = [];
const ok = (c, m, x) => { if (!c) { fails.push(m); console.log('FAIL', m, x !== undefined ? JSON.stringify(x).slice(0, 1200) : ''); } else console.log('ok  ', m); return !!c; };
const FILE = process.argv[2] || (process.env.IRONLOG_FILE || 'index.html');
const ONLY = process.env.HOLD_ONLY ? process.env.HOLD_ONLY.split(',') : null;
const run = n => !ONLY || ONLY.includes(String(n));
const wait = ms => new Promise(r => setTimeout(r, ms));
const TODAY = '2026-12-07';
const CLOCK = `(()=>{const R=Date;let off=new R('${TODAY}T10:00:00').getTime()-R.now();window.__setClock=t=>{off=new R(t).getTime()-R.now();};class D extends R{constructor(...a){if(a.length)super(...a);else super(R.now()+off);}static now(){return R.now()+off;}}window.Date=D;})();`;
const same = (n, w, r) => Array.from({ length: n }, () => [w, r]);
/** Weeks of workouts, a week apart, the last `ago` weeks ago: {lift: [[load in lb, reps], ...]}, all of a list on the same days. */
async function lifter({ logs, rr = [6, 10], sets = 3, two = false, w = 390, dark = false, rir = 'off', ago = 1, settings = {}, inj }) {
  const Q = await open(FILE, { w, h: 844, dark, rir, setup: ctx => ctx.addInitScript(CLOCK) });
  Q.page.setDefaultTimeout(6000);
  await Q.page.evaluate(([logs, rr, sets, two, TODAY, ago, rirMode, settings, inj]) => {
    const L = window.__ironlog, S = L.state, LB = 0.45359237, ids = Object.keys(logs);
    Object.assign(S.settings, { onboarded: true, unit: 'lb', autoDone: false, timerMode: 'off', rirMode }, settings);
    const item = (id, k, lo, hi) => ({ uid: 'u' + k, exId: id, sets, repMin: lo, repMax: hi, rir: 2, rest: 120, ss: null });
    const day = (id, name, items) => ({ id, name, items });
    // Two days of a week: the second plans the first lift again, in the same range.
    S.routines = [{ id: 'R1', name: 'M', schedule: 'weekly', days: [day('D1', 'Day One', ids.map((id, k) => item(id, k, ...rr))), ...(two ? [day('D2', 'Day Two', [item(ids[0], 9, ...rr)])] : [])] }]; S.activeRoutineId = 'R1';
    const n = Math.max(...ids.map(id => logs[id].length));
    S.sessions = Array.from({ length: n }, (_, i) => ({ id: 'h' + i, date: new Date(Date.parse(TODAY + 'T12:00:00Z') - (n - 1 - i + ago) * 7 * 864e5).toISOString().slice(0, 10), dayIdx: 0, dayId: 'D1', dayName: 'Day One', routineId: 'R1', notes: '',
      ex: ids.filter(id => logs[id][i]).map(id => ({ exId: id, rr, ps: sets, sets: logs[id][i][1].map(r => ({ w: logs[id][i][0] * LB, u: 'lb', r, rir: null })) })) }));
    S.bodyweights = [{ id: 'bw', date: TODAY, kg: 180 * LB }]; if (inj) S.injuries = [{ id: 'i1', m: inj, date: TODAY, note: '' }];
    for (const k of ['installLater', 'tipWake', 'rirTip']) localStorage.setItem(L.KEY + '.' + k, '1');
    L.state = L.normalize(S); L.invalidate(); L.saveNow(); L.ui.tab = 'today'; L.ui.folds = {}; L.render();
  }, [logs, rr, sets, two, TODAY, ago, rir, settings, inj]);
  return Q;
}
const openItem = async (Q, uid) => { const b = await Q.page.$(`#view [data-act="toggleItem"][data-uid="${uid}"]`); if (b && !(await b.isVisible())) { await Q.page.evaluate(() => { for (const d of document.querySelectorAll('#view details')) d.open = true; }); await wait(120); } await Q.page.click(`#view [data-act="toggleItem"][data-uid="${uid}"]`); await wait(150); };
const tab = async (Q, t) => { await Q.page.evaluate(t => { const L = window.__ironlog; if (L.ui.modal) L.ACT.mClose(); L.ui.tab = t; L.render(); }, t); await wait(120); };
const start = async (Q, light) => {
  await tab(Q, 'today');
  if (light) await Q.page.evaluate(() => window.__ironlog.ACT.startSession({ dataset: { day: '0', light: '1' } })); else await Q.page.click('#view .hero [data-act="startSession"]:not([data-light="1"])');
  await wait(200);
};
const card = (Q, b = 0) => Q.page.evaluate(b => {
  const one = s => { const e = document.querySelector(s); return e ? e.innerText.replace(/\s+/g, ' ').trim() : ''; }, blk = document.querySelector('#blk-' + b);
  return { target: one(`#blk-${b} .hint b`), said: one(`#blk-${b} .hint`), plus: !!(blk && blk.querySelector('.xrep')), adj: one('#adj-' + b), offer: one('#tp-' + b), toast: one('#toast'),
    w: [...document.querySelectorAll(`#blk-${b} input[data-f="w"]`)].map(i => i.value || i.placeholder).join(), r: [...document.querySelectorAll(`#blk-${b} input[data-f="r"]`)].map(i => i.value || i.placeholder).join() };
}, b);
const text = (Q, sel) => Q.page.evaluate(s => { const e = document.querySelector(s); return e ? e.innerText.replace(/\s+/g, ' ').trim() : ''; }, sel);
const doSet = async (Q, k, r, b = 0) => { await Q.page.fill(`#view input[data-f="r"][data-b="${b}"][data-s="${k}"]`, String(r)); await Q.page.evaluate(() => document.activeElement && document.activeElement.blur()); await wait(80); await Q.page.click(`#view [data-act="sDone"][data-b="${b}"][data-s="${k}"]`); await wait(140); };
const finish = async (Q, date) => {
  await Q.page.click('#view [data-act="finish"]');
  for (let k = 0; k < 6; k++) { await wait(200); if (!(await Q.page.evaluate(() => { const m = window.__ironlog.ui.modal; return !!(m && m.kind === 'confirm'); }))) break; await Q.page.click('#modal [data-act="mOk"]'); }
  const recap = await text(Q, '#modal');
  if (date) await Q.page.evaluate(d => window.__setClock(d + 'T10:00:00'), date);
  return recap;
};
/** The hold set or let go by taps, from the workout's ⋯ menu and "Load Step". */
const stepSheet = async (Q, b = 0) => { await Q.page.click(`#blk-${b} [data-act="bMenu"]`); await wait(150); const row = await text(Q, '#modal [data-op="bInc"]'); await Q.page.click('#modal [data-op="bInc"]'); await wait(150); return row; };
const holdBy = async (Q, on, b = 0) => { const row = await stepSheet(Q, b); if (!(await Q.page.$('#incHold'))) return null; const said = await text(Q, '#modal .sheet'); await Q.page.setChecked('#incHold', on); await Q.page.click('#modal [data-act="incSave"]'); await wait(200); return { row, said }; };
const stored = Q => Q.page.evaluate(async () => { const L = window.__ironlog; L.saveNow(); await new Promise(r => setTimeout(r, 250)); return JSON.parse(await window.__stored()); });
const shot = async (Q, name) => { if (process.env.SHOTS) await Q.page.screenshot({ path: `${process.env.SHOTS}/${name}.png` }); };
const shut = async Q => { ok(!Q.errors.length, 'no page error', Q.errors); await Q.ctx.close(); await Q.browser.close(); };
/** Bench at the top of 6 to 10 last time, 185 lb: it goes up 10 lb, by the bar's usual step. */
const DUE = [[175, [10, 10, 10]], [185, [8, 8, 8]], [185, [9, 9, 9]], [185, [10, 10, 10]]];
/** Ten weeks at 185 lb with nothing gained. */
const FLAT = same(10, 185, [8, 7, 7]);
/** Bench 5 lb less a week over nine weeks: going down. */
const DOWN = Array.from({ length: 9 }, (_, i) => [225 - 5 * i, [8, 8, 8]]);

(async () => {
  if (run(1)) {
    const Q = await lifter({ logs: { bench: DUE } }); await start(Q); const a = await card(Q);
    ok(/^(Today: )?195\slb/.test(a.target) && a.w === '195,195,195', '1. a guard: 185 lb for 10, 10, 10 on 6 to 10 goes up to 195', a);
    const h = await holdBy(Q, true); await wait(100); const b = await card(Q);
    if (ok(!!h, '1. "Load Step" has "Hold the Weight"')) {
      ok(/Hold the Weight Stays at last time's weight, on every day\./.test(h.said) && !/Held/.test(h.row), '1. with one line under it', h);
      ok(b.w === '185,185,185' && b.r === '10,10,10' && /^(Today: )?185\slb, same as last time$/.test(b.target) && !/195|Beat|\+ reps/.test(b.said) && !b.plus, '1. held: last time\'s sets at 185, nothing to beat', b);
      ok(/Bench Press: weight held/.test(b.toast), '1. and it says so', b.toast);
      const kept = await Q.page.evaluate(() => { const e = window.__ironlog.state.exercises.find(x => x.id === 'bench'); return { hold: e.hold, inc: e.inc ?? null }; });
      ok(kept.hold === true && kept.inc === null, '1. the load step not typed stays as it was', kept);
      const back = await holdBy(Q, false), c = await card(Q);
      ok(/, Weight Held$/.test(back.row) && c.w === '195,195,195' && c.target === a.target, '1. the menu says "Weight Held"; let go, the target is as it was', { row: back.row, c });
      // Cancel changes nothing, and a tick waits for Save like anything typed.
      await stepSheet(Q); await Q.page.setChecked('#incHold', true); await Q.page.click('#modal [data-act="mCancel"]'); await wait(150);
      ok((await card(Q)).w === '195,195,195', '1. ticked, then "Cancel": nothing changes');
    }
    await shut(Q);
  }
  if (run(2)) {
    const Q = await lifter({ logs: { bench: DUE } }); await start(Q);
    if (await holdBy(Q, true)) {
      await doSet(Q, 0, 16); const a = await card(Q);
      ok(a.w === '185,185,185' && !a.adj, '2. 16 reps where 10 were done last time: the next sets stay', a); await shut(Q);
      const G = await lifter({ logs: { bench: DUE } }); await start(G); await doSet(G, 0, 16); const g = await card(G);
      ok(/^Next sets: 2\d\d/.test(g.adj), '2. a guard: not held, the next sets go up', g);
      await holdBy(G, true); const k = await card(G);
      ok(k.w === '195,195,195' && !k.adj, '2. held after that: the sets to come go back to 195, where the workout began', k); await shut(G);
    } else { ok(false, '2. "Hold the Weight" is there'); await shut(Q); }
  }
  if (run(3)) {
    const hold = Q => Q.page.evaluate(() => { const L = window.__ironlog; L.state.exercises.find(e => e.id === 'bench').hold = true; L.state = L.normalize(L.state); L.invalidate(); L.saveNow(); L.render(); return !!L.state.exercises.find(e => e.id === 'bench').hold; });
    const L1 = await lifter({ logs: { bench: DUE } }); ok(await hold(L1), '3. a hold is kept by the log'); await start(L1, true); const l = await card(L1);
    ok(l.w.split(',').every(x => +x < 185 && +x > 120), '3. a lighter day is still lighter', l); await shut(L1);
    const B = await lifter({ logs: { bench: DUE }, ago: 6 }); await hold(B); await start(B); const b = await card(B);
    ok(+b.w.split(',')[0] < 185, '3. six weeks off: the way back comes first', b);
    const seen = [b.w.split(',')[0]];
    for (const [i, date] of ['2026-12-14', '2026-12-21', '2026-12-28', '2027-01-04'].entries()) { const n = (await card(B)).w.split(',').length; for (let k = 0; k < n; k++) await doSet(B, k, i ? 10 : 8); await finish(B, date); await start(B); seen.push((await card(B)).w.split(',')[0]); }
    ok(seen.every(x => +x <= 185) && seen.slice(1).join() === '185,185,185,185', '3. then 185 again and no further, with every set at the top of the range', seen); await shut(B);
    // The workout it repeats, a log at a time: [weeks ago, load, reps, how it was done]. 185 less a tenth is 165 on the bar, 45 less a tenth 40 on a stack.
    const N = await lifter({ logs: { bench: DUE } });
    const cases = [
      ['a deload last week: the weight before it, by its date', 'bench', [[3, 185, [8, 8, 7]], [2, 185, [8, 8, 8]], [1, 165, [6, 6], 'deload']], a => a.w === 185 && a.r.join() === '8,8,8' && /^185\slb, as on Nov 23$/.test(a.target)],
      ['a lighter day last week: the same', 'bench', [[3, 185, [8, 8, 7]], [2, 185, [8, 8, 8]], [1, 165, [6, 6], 'light']], a => a.w === 185 && /as on Nov 23$/.test(a.target)],
      ['two weeks held back by an injury since cleared: the weight before it', 'bench', [[4, 185, [8, 8, 8]], [3, 185, [8, 8, 8]], [2, 95, [8, 8, 8], 'inj'], [1, 95, [8, 8, 8], 'inj']], a => a.w === 185],
      ['the lifter goes down to 155 alone: 155 next, theirs', 'bench', [[4, 185, [8, 8, 8]], [3, 185, [8, 8, 8]], [2, 185, [8, 8, 8]], [1, 155, [8, 8, 8]]], a => a.w === 155 && /^155\slb, same as last time$/.test(a.target)],
      ['and up to 200: 200 next', 'bench', [[4, 185, [8, 8, 8]], [3, 185, [8, 8, 8]], [2, 185, [8, 8, 8]], [1, 200, [6, 6, 6]]], a => a.w === 200 && a.r.join() === '6,6,6'],
      ['a workout left after one set: the same weight', 'bench', [[3, 185, [8, 8, 8]], [2, 185, [8, 8, 8]], [1, 185, [8]]], a => a.w === 185],
      ['six weeks off, then 165 as asked: 185 again', 'bench', [[8, 185, [8, 8, 8]], [7, 185, [8, 8, 8]], [1, 165, [8, 8, 8]]], a => a.w === 185 && /as on Oct 19$/.test(a.target)],
      ['six weeks off, then 165 and reps missed: 165 again', 'bench', [[8, 185, [8, 8, 8]], [7, 185, [8, 8, 8]], [1, 165, [5, 4, 4]]], a => a.w === 165],
      ['six weeks off, then 135 by their own choice: 135 again', 'bench', [[8, 185, [8, 8, 8]], [7, 185, [8, 8, 8]], [1, 135, [8, 8, 8]]], a => a.w === 135],
      ['a plank eight weeks off, then held shorter as asked: as long as before', 'plank', [[10, 0, [60, 60, 60]], [9, 0, [60, 60, 60]], [1, 0, [54, 54, 54]]], a => a.r.join() === '60,60,60'],
      ['pull-ups on bodyweight, the same', 'pullup', [[8, 0, [9, 8, 8]], [7, 0, [9, 9, 8]], [1, 0, [6, 6, 6]]], a => a.w === 0 && a.r.join() === '9,9,8'],
      ['help on an assisted pull-up: the same help', 'assistPullup', [[2, -50, [8, 8, 8]], [1, -50, [10, 10, 10]]], a => a.w === -50]
    ];
    const got = await N.page.evaluate(([cases, TODAY]) => {
      const L = window.__ironlog, LB = 0.45359237, base = JSON.parse(JSON.stringify(L.state));
      return cases.map(([id, log]) => {
        const s = JSON.parse(JSON.stringify(base)), rr = id === 'plank' ? [30, 60] : [6, 10]; if (!s.exercises.some(e => e.id === id)) return { none: id };
        s.sessions = log.map(([ago, w, rs, how], i) => ({ id: 'k' + i, date: new Date(Date.parse(TODAY + 'T12:00:00Z') - ago * 7 * 864e5).toISOString().slice(0, 10), dayIdx: 0, dayId: 'D1', dayName: 'x', routineId: 'R1', notes: '', ...(how === 'deload' ? { deload: true } : {}), ...(how === 'light' ? { light: true } : {}), ex: [{ exId: id, rr, ps: 3, ...(how === 'inj' ? { inj: 'j_shoulder' } : {}), sets: rs.map(r => ({ w: w * LB, u: 'lb', r, rir: null })) }] }));
        s.exercises.find(e => e.id === id).hold = true; L.state = L.normalize(s); L.invalidate(); const q = L.suggest(id, { sets: 3, repMin: rr[0], repMax: rr[1], rir: 2, rest: 90 }, {});
        return { w: q.w == null ? null : Math.round(q.w / LB), r: q.lastR, target: q.target, k: q.why && q.why.k };
      });
    }, [cases.map(([, id, log]) => [id, log]), TODAY]);
    cases.forEach(([what, , , want], i) => ok(!got[i].none && got[i].k === 'held' && want(got[i]), '3. held, ' + what, got[i])); await shut(N);
    const I = await lifter({ logs: { bench: DUE }, inj: 'j_shoulder' }); await hold(I); await start(I);
    ok(/Injury: /.test(await text(I, '#blk-0 .bh-sub')) && +(await card(I)).w.split(',')[0] <= 185, '3. a shoulder flagged is said as on any lift', await card(I)); await shut(I);
  }
  if (run(4)) {
    const Q = await lifter({ logs: { bench: FLAT } }); await start(Q); const a = await card(Q);
    ok(/^No gain\. Back Off to 165\slb/.test(a.offer), '4. a guard: ten weeks at 185 with nothing gained says so, and offers "Back Off"', a);
    if (await holdBy(Q, true)) {
      const b = await card(Q); ok(!b.offer && b.w === '185,185,185' && b.r === '8,7,7', '4. held: no "No gain", no "Back Off", last time\'s 8, 7, 7', b);
      await doSet(Q, 0, 8); await doSet(Q, 1, 8); await doSet(Q, 2, 9); const r = await finish(Q, '2026-12-14');
      ok(/New Best|PR/.test(r) || !/No gain/i.test(r), '4. the recap says nothing of a lift with no gain', r.slice(0, 200));
      await start(Q); const c = await card(Q); ok(c.w === '185,185,185' && c.r === '8,8,9', '4. next week: the same again, 8, 8, 9 now', c);
      await doSet(Q, 0, 14); const p = await text(Q, '#toast'); ok(/PR/.test(p), '4. a best set is still a PR', p);
      await Q.page.evaluate(() => { const L = window.__ironlog; L.state.draft = null; L.invalidate(); L.render(); });
      await tab(Q, 'today'); const t = await text(Q, '#view'); ok(!/no gain/i.test(t), '4. nor does Today', (t.match(/.{40}no gain.{40}/i) || [])[0]);
    }
    await shut(Q);
    const F = await lifter({ logs: { bench: DOWN } }); const say = () => F.page.evaluate(() => { const L = window.__ironlog; return { coach: L.coach().text, falling: Object.entries(L.IDX().exStats).filter(([, s]) => s.trend.word === 'down').map(([id]) => id), weak: L.IDX().scores.filter(s => s.word === 'down').map(s => s.m) }; });
    const f0 = await say(); ok(f0.falling.join() === 'bench' && f0.weak.includes('chest'), '4. a guard: a bench going down week by week is falling, and chest a weak spot', f0);
    await start(F); if (await holdBy(F, true)) {
      const f1 = await say(); ok(!/down|sleep/i.test(f1.coach) && !f1.falling.length && !f1.weak.length, '4. held: neither, the lifter took it down', f1);
      await F.page.evaluate(() => { const L = window.__ironlog; L.state.draft = null; L.invalidate(); L.ACT.goDash({ dataset: { sec: 'lift', ex: 'bench' } }); }); await wait(250);
      const h = await text(F, '.headline'); ok(/Its weight is held, so it isn't read for progress\./.test(h) && !/down|sleep/i.test(h), '4. its card on Stats says why no word is said of it, with no advice', h);
    }
    await shut(F);
  }
  if (run(5)) {
    const Q = await lifter({ logs: { bench: DUE, backSquat: DUE }, two: true }); await tab(Q, 'program');
    await openItem(Q, 'u0'); const sel = '#view select[data-loadby="u0"]';
    if (ok(!!(await Q.page.$(sel)), '5. an exercise open in Plan has "Load"')) {
      const meta = await text(Q, '#view .day .dmeta span'); ok(/^2 exercises, 6 sets/.test(meta), '5. a guard: a day of two says "2 exercises"', meta);
      const two = await Q.page.evaluate(() => [...document.querySelectorAll('#view .day .dmeta span')].map(e => e.innerText).filter(t => /^1 /.test(t))); ok(two.length === 1 && /^1 exercise, 3 sets/.test(two[0]), '5. and a day of one, "1 exercise"', two);
      const opts = await Q.page.evaluate(s => { const e = document.querySelector(s); return { v: e.value, all: [...e.options].map(o => o.text), label: e.closest('label').firstChild.textContent.trim() }; }, sel);
      ok(opts.v === 'auto' && opts.label === 'Load' && opts.all.join() === 'Automatic,Hold the Weight', '5. "Automatic" until it is changed', opts);
      await Q.page.selectOption(sel, 'hold'); await wait(200);
      ok(/Stays at last time's weight, on every day\./.test(await text(Q, '#view .ied')), '5. "Hold the Weight": one line says what it does', await text(Q, '#view .ied')); await shot(Q, 'hold-plan-390');
      const both = await Q.page.evaluate(() => { const L = window.__ironlog, p = { sets: 3, repMin: 6, repMax: 10, rir: 2, rest: 120 }, w = (id, day) => Math.round(L.suggest(id, p, { dayId: day }).w / 0.45359237); return { d1: w('bench', 'D1'), d2: w('bench', 'D2'), squat: w('backSquat', 'D1') }; });
      ok(both.d1 === 185 && both.d2 === 185 && both.squat === 195, '5. held on both its days; the squat goes up', both);
      const s = await stored(Q); ok(s.exercises.find(e => e.id === 'bench').hold === true && !('hold' in s.exercises.find(e => e.id === 'backSquat')), '5. saved on the lift, and nothing on any other');
      await Q.page.reload(); await wait(700); ok(await Q.page.evaluate(() => { const L = window.__ironlog, f = JSON.parse(JSON.stringify(L.state)); return L.normalize(f).exercises.find(e => e.id === 'bench').hold === true; }), '5. there after the app is opened again, and in a backup read back');
      // The exercise's own editor keeps it.
      await Q.page.evaluate(() => window.__ironlog.ACT.exEdit({ dataset: { ex: 'bench', id: 'bench' } })); await wait(250);
      const has = await Q.page.$('#modal [data-act="exSave"]'); if (ok(!!has, '5. a guard: the exercise\'s editor opens')) { await Q.page.click('#modal [data-act="exSave"]'); await wait(200); ok(await Q.page.evaluate(() => window.__ironlog.state.exercises.find(e => e.id === 'bench').hold === true), '5. saved from its editor, it is still held'); }
      // A workout on the way takes it, and "Automatic" lets it go.
      await start(Q); ok((await card(Q)).w === '185,185,185', '5. the workout starts at 185', await card(Q)); await tab(Q, 'program'); if (!(await Q.page.$(sel))) { await openItem(Q, 'u0'); }
      await Q.page.selectOption(sel, 'auto'); await wait(200); await tab(Q, 'workout');
      ok((await card(Q)).w === '195,195,195' && !(await Q.page.evaluate(() => 'hold' in window.__ironlog.state.exercises.find(e => e.id === 'bench'))), '5. "Automatic" while the workout is open: 195, and nothing kept', await card(Q));
    }
    await shut(Q);
  }
  if (run(6)) {
    const WEEKS = { bench: FLAT, backSquat: FLAT, ohp: same(10, 95, [8, 7, 7]), bbRow: FLAT.map(([w, r]) => [w - 40, r]) };
    const Q = await lifter({ logs: WEEKS }); const read = () => Q.page.evaluate(() => { const L = window.__ironlog; return { coach: L.coach().text, why: L.coach().why || '', still: Object.values(L.IDX().exStats).filter(s => s.trend.word === 'flat').length, due: !!L.lighterOffer() }; });
    const a = await read(); ok(a.still >= 3 && /no gain over \d+ weeks/.test(a.coach) && !a.due, '6. a guard: four lifts with no gain over ten weeks, said by the coach; one workout a week, so no lighter week is offered', a);
    const open6 = async () => { await tab(Q, 'settings'); await Q.page.evaluate(() => { for (const d of document.querySelectorAll('#view details')) d.open = true; }); await wait(150); };
    await open6(); const box = '#view [data-bind="push"]';
    if (ok(!!(await Q.page.$(box)), '6. Settings has "Push Me to Progress"')) {
      ok(await Q.page.isChecked(box) && !(await Q.page.isDisabled('#view [data-bind="autoAdj"]')), '6. on for every lifter until it is turned off'); await Q.page.setChecked(box, false); await wait(250);
      const b = await read(); ok(b.coach === 'Every weight stays where it is.' && /Push Me to Progress.*off in.*Settings/.test(b.why) && !b.still && !b.due, '6. off: the coach says one thing, no lift is said to have no gain, no lighter week is offered', b);
      ok(await Q.page.isDisabled('#view [data-bind="autoAdj"]'), '6. and "Adjust the Next Sets" can\'t be turned on or off'); await shot(Q, 'push-settings-390');
      await tab(Q, 'today'); const t = await text(Q, '#view'); ok(!/no gain|lighter week|deload/i.test(t), '6. Today says neither "no gain" nor "lighter week"', (t.match(/.{40}(no gain|lighter week|deload).{40}/i) || [])[0]); await shot(Q, 'push-today-390');
      await tab(Q, 'dash'); ok(!(await Q.page.$('#dashSummary')), '6. Stats has no advice of the coach\'s at its head');
      await tab(Q, 'program'); await openItem(Q, 'u0');
      ok(await Q.page.isDisabled('#view select[data-loadby="u0"]') && /Push Me to Progress is off in Settings/.test(await text(Q, '#view .ied')), '6. Plan shows every lift held, and why', await text(Q, '#view .ied'));
      await start(Q); const c = await Promise.all([0, 1, 2, 3].map(k => card(Q, k))); ok(c.every((x, k) => x.w === Array(3).fill([185, 185, 95, 145][k]).join() && x.r === '8,7,7' && !x.offer && !x.plus), '6. every lift asks for last time\'s sets', c.map(x => [x.w, x.r, x.offer]));
      await doSet(Q, 0, 16); ok((await card(Q)).w === '185,185,185' && !(await card(Q)).adj, '6. and moves no set after one far easier than planned', await card(Q));
      await stepSheet(Q, 1); ok(await Q.page.isDisabled('#incHold') && await Q.page.isChecked('#incHold'), '6. "Load Step" shows it held, not to be changed there');
      await Q.page.click('#modal [data-act="mCancel"]'); await wait(100); await Q.page.evaluate(() => { const e = window.__ironlog.state.exercises.find(x => x.id === 'backSquat'); if (e.hold) throw new Error('a lift was marked held by the setting'); });
      // On again, everything is as it was; a lift held by itself stays held.
      await Q.page.evaluate(() => window.__ironlog.state.exercises.find(x => x.id === 'ohp').hold = true); await open6(); await Q.page.setChecked(box, true); await wait(250);
      const d = await read(); ok(d.still === a.still - 1, '6. on again: the three others show no gain as before, the one held by itself doesn\'t', d); const st = await stored(Q); ok(!('push' in st.settings), '6. on, nothing is kept in the log');
    }
    await shut(Q);
  }
  if (run(7)) for (const [w, dark] of [[390, true], [390, false], [320, true]]) {
    const Q = await lifter({ logs: { bench: DUE }, w, dark }), look = async () => Q.page.evaluate(() => { const p = document.getElementById('page') || document.documentElement; return { page: p.scrollWidth, screen: innerWidth }; });
    const at = `7. ${w} px, ${dark ? 'dark' : 'light'}: `;
    await tab(Q, 'program'); await openItem(Q, 'u0'); const sel = '#view select[data-loadby="u0"]'; if (!(await Q.page.$(sel))) { ok(false, at + 'Plan has "Load"'); await shut(Q); continue; }
    await Q.page.selectOption(sel, 'hold'); await wait(150); const p = await look(), box = await (await Q.page.$(sel)).boundingBox();
    const cut = await Q.page.evaluate(s => { const e = document.querySelector(s), c = document.createElement('canvas').getContext('2d'), k = getComputedStyle(e); c.font = k.font; return { text: c.measureText('Hold the Weight').width, room: e.clientWidth - parseFloat(k.paddingLeft) - parseFloat(k.paddingRight) }; }, sel);
    /* The phone's own arrow takes about 20 px of the field. */
    ok(p.page <= p.screen && box.height >= 44 && cut.text <= cut.room - 20, at + 'Plan fits, "Hold the Weight" whole in its field, 44 px tall', { p, box, cut }); await Q.page.evaluate(s => document.querySelector(s).scrollIntoView({ block: 'center' }), sel); await shot(Q, `hold-plan-${w}-${dark ? 'dark' : 'light'}`);
    await start(Q); await shot(Q, `hold-card-${w}-${dark ? 'dark' : 'light'}`); await stepSheet(Q); const s = await look(), lab = await (await Q.page.$('#modal label:has(#incHold)')).boundingBox();
    ok(s.page <= s.screen && lab.height >= 44, at + '"Load Step" fits, its tick 44 px tall', { s, lab }); await shot(Q, `hold-sheet-${w}-${dark ? 'dark' : 'light'}`); await shut(Q);
  }
  if (run(8)) {
    // Random lifters, asked by this build with nothing held and again with a hold set and let go: the same words and numbers.
    const Q = await lifter({ logs: { bench: DUE } });
    const n = await Q.page.evaluate(() => {
      const L = window.__ironlog, LB = 0.45359237, base = JSON.parse(JSON.stringify(L.state)); let seed = 7, bad = 0, held = 0; const rnd = n => (seed = (seed * 16807) % 2147483647) % n;
      for (let t = 0; t < 300; t++) {
        const s = JSON.parse(JSON.stringify(base)), id = ['bench', 'backSquat', 'dbLateral', 'cableLateral', 'pullup', 'plank'][rnd(6)], w0 = 10 + 5 * rnd(40), lo = 5 + rnd(8), rr = [lo, lo + rnd(5)];
        s.sessions.forEach(x => { x.ex = [{ exId: id, rr, ps: 3, sets: [0, 1, 2].map(() => ({ w: (w0 + 5 * rnd(3)) * LB, u: 'lb', r: Math.max(1, lo + rnd(7) - 2), rir: null })) }]; });
        const p = { sets: 3, repMin: rr[0], repMax: rr[1], rir: 2, rest: 90 }, ask = () => { L.invalidate(); return JSON.stringify(L.suggest(id, p, {})); };
        L.state = L.normalize(JSON.parse(JSON.stringify(s))); const a = ask(); const e = L.state.exercises.find(x => x.id === id); e.hold = true; const h = JSON.parse(ask()); if (h.why && h.why.k === 'held') { held++; if (h.tgt || Math.abs(h.w - h.top) > 1e-9) bad++; } delete e.hold; if (ask() !== a) bad++;
      }
      return { bad, held };
    });
    ok(n.bad === 0 && n.held >= 290, '8. 300 lifters: held, the load is last time\'s with no goal; let go, asked exactly as before', n); await shut(Q);
  }
  console.log(fails.length ? `\n${fails.length} FAILED` : '\nALL PASS');
  process.exit(fails.length ? 1 : 0);
})().catch(e => { console.error('FAIL', e); process.exit(1); });
