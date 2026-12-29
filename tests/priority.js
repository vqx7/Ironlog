// "Priority Muscles": one list for what Focus and Priority Muscles both said (2.97; profile.ts priorityIn): one rule, by taps.
// A feature suite (CLAUDE.md, Tests): what it expects is worked out here from the rule (docs/RULES.md), never read from the app.
// Every check fails on the build before (`node tests/priority.js baselines/r154.html`) but the guards, named so.
//   1  A lifter who had either keeps their picks, and no weekly target moves: a focus muscle alone, a priority alone, both.
//   2  One list means one answer: a muscle that was only a focus is kept longest by Short on Time, picked first by Pick for Me,
//      ranked first by the day picker, and named first by the coach and by Stats, whose bar for it comes first.
//   3  Settings: one group of chips, on "You" (2.98: in "Your Training"; 3.0 lists every muscle after "All 23"); "Raise Weekly Targets" shows only the muscles picked that can have a
//      target; raising is a tap of its own, two at most, and moves targets as it did; taking a muscle off puts them back;
//      Undo of each; 320 and 390 px, 44 px to tap on each chip.
//   4  Any picks at all (300 made up): the list is both, in muscle order, never twice, and no target moves on opening.
// SHOTS=dir keeps pictures.
const { open } = require('./h');
const fails = [];
const ok = (c, m, x) => { if (!c) { fails.push(m); console.log('FAIL', m, x !== undefined ? JSON.stringify(x).slice(0, 1200) : ''); } else console.log('ok  ', m); return !!c; };
const FILE = process.argv[2] || (process.env.IRONLOG_FILE || 'index.html');
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const TODAY = '2026-12-07';
const CLOCK = `(()=>{const R=Date;let off=new R('${TODAY}T10:00:00').getTime()-R.now();class D extends R{constructor(...a){if(a.length)super(...a);else super(R.now()+off);}static now(){return R.now()+off;}}window.Date=D;})();`;

/** A lifter five weeks into two days a week who does one set of every lift where the plan has two or three, so every muscle is short of what the plan has, with these picks.
    `level`: every week at one load. 3.0's coach doesn't call a muscle short of sets while it is getting stronger, unless the lifter put it first (docs/RULES.md, V;
    tests/stats-page.js "a muscle short of sets but getting stronger is not the change, and is named"), so the three lifters the coach is read for hold their loads:
    with nothing picked it then names a short muscle, as 2.98 did on the rising log, and the pick is what changes which. */
async function lifter({ focus = [], pri = [], w = 390, level = false } = {}) {
  const Q = await open(FILE, { w, h: 844, rir: 'off', setup: ctx => ctx.addInitScript(CLOCK) });
  Q.page.setDefaultTimeout(6000);
  await Q.page.evaluate(([focus, pri, TODAY, level]) => {
    const L = window.__ironlog, S = L.state, LB = 0.45359237;
    Object.assign(S.settings, { onboarded: true, unit: 'lb', autoDone: false, timerMode: 'off', rirMode: 'off', priorities: pri });
    if (focus.length) S.settings.profile = { focus };
    const ids = [['bench', 2], ['backSquat', 3], ['latPulldown', 3], ['dbLateral', 3], ['calfRaise', 3]].filter(([id]) => S.exercises.some(e => e.id === id));
    const item = ([id, sets], k) => ({ uid: 'u' + k, exId: id, sets, repMin: 8, repMax: 12, rir: 2, rest: 90, ss: null });
    S.routines = [{ id: 'R1', name: 'M', schedule: 'weekly', days: ['D1', 'D2'].map((id, n) => ({ id, name: n ? 'Day Two' : 'Day One', items: ids.map((x, k) => item(x, n * 10 + k)) })) }]; S.activeRoutineId = 'R1';
    const at = d => new Date(Date.parse(TODAY + 'T12:00:00Z') - d * 864e5).toISOString().slice(0, 10);
    S.sessions = [];
    for (let wk = 5; wk >= 1; wk--) for (const n of [0, 1]) S.sessions.push({ id: `h${wk}${n}`, date: at(wk * 7 - n), dayIdx: n, dayId: 'D' + (n + 1), dayName: 'x', routineId: 'R1', notes: '', ex: ids.map(([id, sets]) => ({ exId: id, rr: [8, 12], ps: sets, sets: [{ w: (level ? 70 : 100 - wk * 10) * LB, u: 'lb', r: 10, rir: null }] })) });
    L.state = L.normalize(S); L.saveNow(); L.invalidate(); L.render();
  }, [focus, pri, TODAY, level]);
  await Q.page.reload(); await Q.page.waitForFunction(() => window.__ironlog && window.__ironlog.state.sessions.length === 10);
  return { page: Q.page, ev: (fn, a) => Q.page.evaluate(fn, a), errors: Q.errors, end: () => Q.browser.close() };
}
/** Settings, "You" (3.0: Settings is seven pages; 2.98's "Your Training" was a section of one long page), by the taps a lifter makes. */
const settings = async P => { await P.ev(() => { const L = window.__ironlog; L.ui.tab = 'settings'; L.ui.pages = []; L.render(); }); await P.page.click('#view [data-act="setOpen"][data-g="you"]'); await P.page.waitForSelector('#setPage[data-g="you"] #set-priority'); };
/** The row of "You" that holds Priority Muscles and, under it, Raise Weekly Targets. */
const ROW = '#set-priority';
/** "All 23": 3.0 lists the muscles lifters train for size and the ones picked, and the rest after this tap. */
const all = async P => { if (await P.page.locator(`${ROW} [data-act="prioAll"]`).count()) { await P.page.click(`${ROW} [data-act="prioAll"]`); await P.page.waitForFunction(r => !document.querySelector(r + ' [data-act="prioAll"]'), ROW); } };
const chip = (m, act) => `${ROW} [data-act="${act}"][data-m="${m}"]`;
/** What the lifter's picks make every screen say and keep. */
const read = P => P.ev(() => {
  const L = window.__ironlog, S = L.state;
  const block = (id, sets) => ({ exId: id, uid: id, plan: { repMin: 8, repMax: 12, rir: 2, rest: 90, sets }, sets: Array.from({ length: sets }, () => ({ w: '', r: '', rir: '', done: false })) });
  // Bench first and heavier, the raise last: with neither picked, the raise is what gives way.
  const d = { ex: [block('bench', 4), block('latPulldown', 4), block('dbLateral', 4)] };
  const trims = [8, 10, 12, 14, 16, 18, 20].map(min => { const t = L.trimPlan(d, min, d.ex.map(b => b.sets.map(() => true))); return t.bl.map(x => x.keep); });
  L.ui.tab = 'dash'; for (const k of ['volume']) L.ui.folds['dash:' + k] = true; L.render();
  const sec = document.getElementById('sec-volume'); sec.open = true;
  const bars = [...sec.querySelectorAll('.mrow')].map(r => r.children[0].textContent);
  // 3.0: "Where to Focus" says what the line over the bars said. Its sentence starts with the muscle it is about, then a colon ("Side Delts: 2 weekly sets lately.").
  const said = (document.querySelector('#dashSummary .chg-s') || {}).textContent || '';
  const act = said.includes(':') ? said.split(':')[0].trim() : '';
  const c = L.coach(); const c4 = c.act && c.act.m;
  return { trims, bars, act, coach: c.text, m: c4 && L.ML[c4], targets: L.targetNow ? Object.fromEntries(Object.keys(L.BANDS).map(k => [k, L.targetNow(k)])) : null, bands: JSON.parse(JSON.stringify(S.settings.bands)), names: L.ML };
});

(async () => {
  const errs = [];
  const seen = P => { errs.push(...P.errors); return P.end(); };

  // ---------- 1 and 2. Either pick, one answer ----------
  const none = await lifter({ level: true }); const n0 = await read(none);
  const asFocus = await lifter({ focus: ['sideDelts'], level: true }); const f0 = await read(asFocus);
  const asPri = await lifter({ pri: ['sideDelts'], level: true }); const p0 = await read(asPri);
  const B = await none.ev(() => window.__ironlog.BANDS);
  const lateral = r => r.trims.map(t => t[2]);
  ok(same(n0.bands, B) && same(p0.bands, B) && same(n0.targets, p0.targets), 'guard: with nothing picked, or a priority muscle only, every weekly target is the plan\'s');
  ok(same(lateral(f0), lateral(p0)) && lateral(f0).some((k, i) => k > lateral(n0)[i]) && lateral(f0).every((k, i) => k >= lateral(n0)[i]),
    'Short on Time keeps the sets of a muscle that was only a focus as long as a priority muscle\'s, longer than with nothing picked', { none: lateral(n0), focus: lateral(f0), pri: lateral(p0) });
  for (const [what, r] of [['a focus', f0], ['a priority', p0]])
    ok(r.act === 'Side Delts' && r.bars[0] === 'Side Delts' && r.m === 'Side Delts' && /^Finish all your side delts sets\. Side Delts: /.test(r.coach),
      `with Side Delts ${what} before, below target: the coach names it, Stats names the same one, and its bar comes first`, { act: r.act, bars: r.bars.slice(0, 3), coach: r.coach });
  ok(n0.m && n0.act === n0.m && n0.act !== 'Side Delts', 'guard: with nothing picked, the coach and Stats name a muscle with no priority', { coach: n0.coach, act: n0.act });
  await settings(asFocus);
  const on = await asFocus.ev(R => [...document.querySelectorAll(R + ' [data-act="prio"].on')].map(c => c.textContent), ROW);
  const raised = await asFocus.ev(R => [...document.querySelectorAll(R + ' [data-act="prioRaise"]')].map(c => [c.textContent, c.classList.contains('on')]), ROW);
  ok(same(on, ['Side Delts']) && same(raised, [['Side Delts', true]]), 'a focus muscle is on in Priority Muscles, its raised target still on under it', { on, raised });
  await seen(none); await seen(asFocus); await seen(asPri);

  // ---------- 3. Settings ----------
  const P = await lifter();
  await settings(P); await all(P);
  const st = () => P.ev(R => { const s = window.__ironlog.state.settings; return { pri: s.priorities.slice(), f: (s.profile || {}).focus || [], b: Object.fromEntries(Object.keys(window.__ironlog.BANDS).map(k => [k, (t => t && [t.lo, t.hi])(window.__ironlog.targetNow ? window.__ironlog.targetNow(k) : { lo: s.bands[k][0], hi: s.bands[k][1] })])), kept: JSON.parse(JSON.stringify(s.bands)), t: document.getElementById('toast').innerText,
    row: [...document.querySelectorAll(R + ' [data-act="prioRaise"]')].map(c => c.dataset.m),
    // 3.0's page has no line that sums up a folded section: a muscle picked shows as its chip on.
    on: [...document.querySelectorAll(R + ' [data-act="prio"]')].filter(c => c.classList.contains('on') && c.getAttribute('aria-pressed') === 'true').map(c => c.textContent) }; }, ROW);
  const tap = async (m, act) => { await P.page.click(chip(m, act)); await P.page.waitForTimeout(80); return st(); };
  const undo = async () => { await P.ev(() => window.__ironlog.ACT.undo()); await P.page.waitForTimeout(80); return st(); };
  // A second list: a muscle's chip anywhere but in the one row, or more than one group of them (r154 had "Priority Muscles" as a section of its own).
  const groups = await P.ev(R => ({ alone: [...document.querySelectorAll('#view [data-act="prio"]')].some(c => !c.closest(R)) || document.querySelectorAll('#view [role="group"][aria-label="Priority muscles"]').length !== 1, words: document.querySelector('#setPage').textContent, chips: [...document.querySelectorAll(R + ' [data-act="prio"]')].length, muscles: Object.keys(window.__ironlog.BANDS).length }), ROW);
  ok(!groups.alone && !/Focus Muscles/.test(groups.words) && /Priority Muscles/.test(groups.words) && groups.chips === groups.muscles, 'Settings has one list, Priority Muscles in Your Training, every muscle in it', { ...groups, words: undefined });
  let s = await st();
  // The plan holds 4 chest sets a week, 6 for quads and lats (two days of 2, 3 and 3): their targets with nothing raised.
  const T0 = s.b;
  ok(T0.chest[0] === 4 && T0.quads[0] === 6 && T0.lats[0] === 6, 'the targets are what the plan has: 4 for chest, 6 for quads and lats', { chest: T0.chest, quads: T0.quads, lats: T0.lats });
  ok(!s.row.length && !/Raise Weekly Targets/.test(groups.words), 'guard: with none picked, nothing asks about targets', s.row);
  s = await tap('chest', 'prio');
  ok(same(s.pri, ['chest']) && same(s.row, ['chest']) && same(s.b, T0) && same(s.on, ['Chest']), 'a muscle picked moves no target, and offers its weekly target raised', { row: s.row, on: s.on });
  s = await tap('neck', 'prio');
  ok(same([...s.pri].sort(), ['chest', 'neck']) && same(s.row, ['chest']), 'a muscle that never has a target can be a priority, with nothing to raise', s.row);
  s = await tap('chest', 'prioRaise');
  ok(same(s.f, ['chest']) && same(s.b.chest, [Math.round(B.chest[0] * 1.3), Math.round(B.chest[1] * 1.3)]) && s.b.lats[0] === Math.ceil(B.lats[0] / 3) && same(s.kept, B) && s.t.replace(/\s*Undo$/, '') === `Chest target raised to ${Math.round(B.chest[0] * 1.3)} sets a week. Your other targets go down to make room. Ones you typed stay.` && /Undo/.test(s.t), 'raising it is its own tap: about 30% up, the others at maintenance, said with Undo', { c: s.b.chest, l: s.b.lats, t: s.t });
  await tap('quads', 'prio'); await tap('lats', 'prio'); await tap('quads', 'prioRaise');
  s = await tap('lats', 'prioRaise');
  ok(same([...s.f].sort(), ['chest', 'quads']) && /Two muscles at most/.test(s.t) && s.pri.includes('lats'), 'a third is refused and says so; it stays a priority', { f: s.f, t: s.t });
  s = await tap('quads', 'prioRaise');
  ok(same(s.f, ['chest']) && s.pri.includes('quads') && same(s.b.quads, [Math.ceil(B.quads[0] / 3), B.quads[1]]) && same(s.kept, B), 'a target put back leaves the muscle a priority', { f: s.f, pri: s.pri });
  const before = s;
  s = await tap('chest', 'prio');
  ok(!s.pri.includes('chest') && !s.f.length && same(s.b, T0) && !s.row.includes('chest'), 'a raised muscle taken off the list takes its raised target with it, and every target is the plan\'s again', { pri: s.pri, f: s.f, c: s.b.chest });
  s = await undo();
  ok(same(s.pri, before.pri) && same(s.f, ['chest']) && same(s.b, before.b), 'Undo puts back the pick, the raise and every target', { pri: s.pri, f: s.f });
  if (process.env.SHOTS) { await P.page.locator(ROW).screenshot({ path: `${process.env.SHOTS}/priority-390.png` }); }
  await seen(P);
  for (const w of [320, 390]) {
    const N = await lifter({ pri: ['chest', 'sideDelts', 'neck'], focus: ['quads'], w });
    await settings(N);
    // Measured twice: as the page opens (the muscles trained for size, the ones picked and "All 23", itself a chip to tap), and with every muscle listed, as 2.98 listed them.
    const measure = () => N.ev(R => ({ over: document.documentElement.scrollWidth - innerWidth, small: [...document.querySelectorAll(`${R} [data-act="prio"],${R} [data-act="prioRaise"],${R} [data-act="prioAll"]`)].filter(c => c.getBoundingClientRect().height < 44 && !(parseFloat(getComputedStyle(c, '::before').height) >= 44)).length, n: document.querySelectorAll(R + ' [data-act="prioRaise"]').length, press: [...document.querySelectorAll(`${R} [data-act="prio"],${R} [data-act="prioRaise"]`)].every(c => c.getAttribute('aria-pressed') === String(c.classList.contains('on'))) }), ROW);
    const g0 = await measure(); await all(N); const g1 = await measure();
    const g = { over: Math.max(g0.over, g1.over), small: g0.small + g1.small, n: g0.n === g1.n ? g1.n : -1, press: g0.press && g1.press, chips: [g0, g1].map(x => x.n) };
    ok(g.over <= 0 && !g.small && g.n === 3 && g.press, `${w} px: nothing wider than the screen, 44 px to tap on every chip, three to raise, each chip saying whether it is on`, g);
    if (process.env.SHOTS) await N.page.locator(ROW).screenshot({ path: `${process.env.SHOTS}/priority-${w}b.png` });
    await seen(N);
  }

  // ---------- 4. Any picks at all ----------
  const R = await lifter();
  const bad = await R.ev(() => {
    const L = window.__ironlog, MK = Object.keys(L.BANDS), T = L.TRACK_ONLY; let seed = 7; const rnd = () => (seed = (seed * 48271) % 2147483647) / 2147483647; const some = (xs, n) => Array.from({ length: Math.floor(rnd() * (n + 1)) }, () => xs[Math.floor(rnd() * xs.length)]);
    const out = []; const base = JSON.parse(JSON.stringify(L.state));
    for (let i = 0; i < 300; i++) {
      const pri = some(MK, 4), focus = [...new Set(some(MK.filter(m => !T.has(m)), 2))];
      const bands = JSON.parse(JSON.stringify(base.settings.bands)); for (const m of some(MK, 3)) bands[m] = [5, 15];
      L.state = L.normalize({ ...base, settings: { ...base.settings, bands, priorities: pri, profile: focus.length ? { focus } : undefined } }); L.invalidate();
      const got = L.priority ? L.priority() : L.state.settings.priorities;
      const want = MK.filter(m => pri.includes(m) || focus.includes(m));
      if (JSON.stringify(got) !== JSON.stringify(want) || JSON.stringify(L.state.settings.bands) !== JSON.stringify(bands)) out.push({ pri, focus, got });
    }
    return out;
  });
  ok(!bad.length, '300 made-up picks: one list of both, in muscle order, no muscle twice, no weekly target moved', bad.slice(0, 3));
  await seen(R);
  ok(!errs.length, 'guard: no page errors', errs.slice(0, 3));
  console.log(fails.length ? `${fails.length} FAILED` : 'ALL PASS'); process.exit(fails.length ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
