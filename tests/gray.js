// What a set's row shows in gray (2.97; rowask.ts): the load and the reps one tap saves always belong together. Through the
// page, as a lifter meets it, then on many made-up logs (wide.js) with the rule worked out here by its own arithmetic:
//   1  a top set and a lighter one last time (205 x 5, 175 x 10): a load typed is met with reps for that load, never the
//      reps of the other; back at last time's load, last time's reps; what the checkmark saves is what was shown;
//   2  a plan that names one number (5 x 5) shows that number in every row, whatever last time's were (V, 2026-12-25);
//   3  a hold on a lighter day or a deload shows about two thirds of last time's seconds, as its words say;
//   4  what the app asked of a set is what it last moved the sets to, after an untick and a set added (NEW-442);
//   5  on every made-up log: a row at last time's load shows last time's reps, a row at another load shows neither more
//      than a lighter load's reps nor fewer than a heavier one's, and a new load's target shows the reps expected there.
//   GRAY_LOGS=200 node tests/gray.js     more logs (default 40)
const { open } = require('./h');
const { wide } = require('./wide');
const FILE = process.argv[2] || 'index.html', N = Number(process.env.GRAY_LOGS || 40);
const fails = [];
const ok = (c, m, x) => { if (!c) fails.push(m); console.log((c ? 'ok   ' : 'FAIL ') + m + (c || x === undefined ? '' : ' ' + JSON.stringify(x).slice(0, 900))); };

/** Opens a workout of one lift on a log whose last session did it as given, its load field and its rows on screen. */
const start = (P, how) => P.page.evaluate(({ id, plan, last, opts, date }) => {
  const L = window.__ironlog, LB = 0.45359237, s = JSON.parse(JSON.stringify(L.normalize(null)));
  Object.assign(s.settings, { unit: 'lb' });
  s.sessions = [{ id: 'g1', date: '2026-10-05', dayName: 'Push', notes: '', ex: [{ exId: id, rr: [plan.repMin, plan.repMax], sets: last.map(([w, r]) => ({ w: w * LB, r, u: 'lb' })) }] }];
  L.state = L.normalize(s); L.invalidate();
  const b = L.newBlock(id, { rir: 2, rest: 90, inc: 5 * LB, ss: null, ...plan }, { ...opts, before: date });
  L.state.draft = { id: 'gd', date, dayName: 'Push', dayIdx: 0, startedAt: Date.now(), routineId: L.state.routines[0].id, notes: '', ex: [b], cardio: [], ...opts };
  L.ui.tab = 'today'; L.saveNow(); L.render();
}, { opts: {}, date: '2026-10-11', ...how });
const rows = P => P.page.evaluate(() => [...document.querySelectorAll('#blk-0 .sg:not(.head)')].map(r => { const w = r.querySelector('[data-f="w"]'), x = r.querySelector('[data-f="r"]'); return `${w.value || w.placeholder}x${x.value || x.placeholder}`; }));
const typeLoad = async (P, s, v) => { const q = `.sg input[data-f="w"][data-b="0"][data-s="${s}"]`; await P.page.fill(q, String(v)); await P.page.dispatchEvent(q, 'change'); await P.page.evaluate(() => document.activeElement && document.activeElement.blur()); await P.page.waitForTimeout(60); };
const tick = async (P, s) => { await P.page.click(`#view [data-act="sDone"][data-b="0"][data-s="${s}"]`); await P.page.waitForTimeout(80); };
const saved = P => P.page.evaluate(() => window.__ironlog.state.draft.ex[0].sets.map(x => (x.done ? `${Math.round(x.w / 0.45359237 * 10) / 10}x${x.r}` : '-')));

/** In the page: rows of many lifts of a log, read against the rule; the arithmetic is written out here, not the app's. */
const readRows = raw => {
  const L = window.__ironlog, seen = {}, bad = [], LB = 0.45359237;
  const s = JSON.parse(JSON.stringify(L.normalize(JSON.parse(JSON.stringify(raw))))); s.draft = null;
  L.state = L.normalize(s); L.invalidate();
  const same = (a, b) => a != null && b != null && Math.abs(a - b) < 1e-6;
  for (const id of new Set(L.state.sessions.flatMap(x => x.ex.map(e => e.exId)))) {
    const ex = L.EX(id), base = L.planFor(id);
    for (const p of [base, { ...base, repMin: 8, repMax: 12 }, { ...base, repMin: 5, repMax: 5, sets: 5 }]) for (const o of [{}, { light: true }]) {
      const mk = () => { const b = L.newBlock(id, { ...p }, o); b.sets = b.sets.filter(x => !x.warm); L.state.draft = { id: 'dd', date: L.today(), dayName: 'x', ex: [b], cardio: [], notes: '', ...o }; return b; };
      const see = (k, right, more) => { seen[k] = (seen[k] || 0) + 1; if (!right) bad.push({ k, lift: ex.name, plan: `${p.sets}x${p.repMin}-${p.repMax}`, o, ...more }); };
      let b = mk(); const t = b.tgt, w0 = L.effW(b, 0); if (w0 == null) continue;
      // The sets of the last session at the load they were most done at, as the Last column lists them ("185×10").
      const last = (b.prev || []).map(x => { const m = /^(.*)×(\d+)$/.exec(x); return m && { w: m[1], r: +m[2] }; });
      const grays = b.sets.map((_, i) => L.greyR(b, i));
      // At last time's load, reps past the plan's one number show as they were; at a new one, that number.
      const stays = t && (t.kind === 'reps' || same(t.w, b.lastW));
      if (p.repMin === p.repMax && !ex.timed) { see('one number in the plan', stays ? grays.every(r => r >= p.repMin) : grays.every(r => r === (t?.r != null && L.suggest(id, p, o).why.run ? t.r : p.repMin)), { grays, r: t?.r }); continue; }
      if (ex.timed) continue;
      if (t && t.kind === 'load' && !stays) see('a new load: the target\'s own reps', grays.every(r => r === (t.r ?? t.repMin)), { grays, want: t.r ?? t.repMin });
      if (t && t.kind === 'load' && stays) see('the same load, for the top of the plan or more: that or last time\'s more', grays.every((r, i) => r >= t.repMin && (r === t.repMin || !!b.basis || !!b.prevOff || (last[i] && last[i].r === r))), { grays, last, want: t.repMin });
      // One more where the target asks every set for one (3.0; nextload.ts, oneMore).
      if (t && t.kind === 'reps' && !b.basis && !b.prevOff) b.sets.forEach((_, i) => { const x = last[i]; if (x && x.w === L.typedLabel(ex, t.w, L.effU(b, i))) see('last time\'s load: last time\'s reps', grays[i] === x.r + (t.more && x.r < p.repMax ? 1 : 0) || (x.r < p.repMin && grays[i] === p.repMin), { i, gray: grays[i], last: x }); });
      if (!(w0 > 0) || !t || ex.assist) continue;
      // The first row at loads up and down from the one asked: more load never shows more reps, and less never fewer (a load the app would ask about, under the bar, apart).
      let was = null;
      for (const f of [0.7, 0.8, 0.9, 1, 1.05, 1.15, 1.3]) { b = mk(); b.sets[0].w = f === 1 ? w0 : Math.round(w0 * f / LB) * LB; if (L.oddLoad(b, 0, L.today())) continue; const r = L.greyR(b, 0); if (was != null && f !== 1 && !(t.kind === 'load')) see('more load, no more reps', r <= was, { f, r, was }); if (f !== 1) was = r; }
      // After a set at another load, the next row, which repeats it, shows that set's reps.
      b = mk(); if (b.sets.length > 1) { const x = b.sets[0]; x.w = Math.round(w0 * 0.85 / LB) * LB; x.r = 9; x.done = true; if (!same(x.w, w0)) see('under a set at another load: that set\'s reps', L.greyR(b, 1) === 9 || same(x.w, b.lastW), { gray: L.greyR(b, 1), w: L.effW(b, 1), at: x.w }); }
    }
  }
  L.state.draft = null; L.invalidate();
  return { seen, bad };
};

(async () => {
  const P = await open(FILE, { setup: async (ctx, page) => { await page.clock.setFixedTime(new Date('2026-10-11T12:00:00')); } });

  // ---- 1. A top set, then a lighter one.
  await start(P, { id: 'bench', plan: { sets: 2, repMin: 5, repMax: 8 }, last: [[205, 5], [205, 5], [175, 10]] });
  ok((await rows(P)).join() === '205x5,205x5', '1. last time 205x5, 205x5, 175x10: the rows ask 205 for 5', await rows(P));
  await typeLoad(P, 0, 185);
  let r = await rows(P), reps = +r[0].split('x')[1];
  ok(/^185x/.test(r[0]) && reps >= 7 && reps <= 9, '1. 185 typed in place of 205: the reps are what 185 allows (7 to 9), not the 5 done at 205', r);
  await tick(P, 0);
  ok((await saved(P))[0] === `185x${reps}`, '1. the checkmark saves the load and the reps the row showed', await saved(P));
  ok((await rows(P))[1] === `185x${reps}`, '1. the next row repeats that set: its load and its reps', await rows(P));
  await typeLoad(P, 1, 205);
  ok((await rows(P))[1] === '205x5', '1. 205 typed in the next row: last time\'s 5 reps at 205, not the reps just done at 185', await rows(P));
  await start(P, { id: 'bench', plan: { sets: 2, repMin: 8, repMax: 12 }, last: [[175, 10], [175, 10]] });
  await typeLoad(P, 0, 205);
  r = await rows(P); reps = +r[0].split('x')[1];
  ok(/^205x/.test(r[0]) && reps >= 2 && reps <= 6, '1. last time 175x10, 205 typed: 2 to 6 reps, never "205x10"', r);

  // ---- 2. A plan that names one number.
  await start(P, { id: 'squat', plan: { sets: 5, repMin: 5, repMax: 5 }, last: [[225, 5], [225, 5], [225, 4], [225, 4], [225, 4]] });
  ok((await rows(P)).join() === Array(5).fill('225x5').join(), '2. 5 x 5 after 5, 5, 4, 4, 4: every row shows 5', await rows(P));
  await tick(P, 0); await typeLoad(P, 1, 205);
  ok((await rows(P)).slice(1).every(x => /x5$/.test(x)), '2. and at a load the lifter types, 5', await rows(P));

  // ---- 3. A hold on an easier day.
  for (const [day, opts] of [['a lighter day', { light: true }], ['a deload', { deload: true }]]) {
    await start(P, { id: 'plank', plan: { sets: 3, repMin: 30, repMax: 60 }, last: [[0, 45], [0, 45], [0, 45]], opts });
    ok((await rows(P)).every(x => /x30$/.test(x)), `3. a plank held 45 s, on ${day}: 30 s, about two thirds`, await rows(P));
  }

  // ---- 4. What the app asked, after the sets moved, an untick and a set added.
  await start(P, { id: 'squat', plan: { sets: 3, repMin: 5, repMax: 8 }, last: [[245, 6], [245, 6], [245, 6]] });
  await P.page.evaluate(() => {
    const L = window.__ironlog, LB = 0.45359237, b = L.state.draft.ex[0];
    const done = (i, w, r) => Object.assign(b.sets[i], { w: w * LB, r, done: true, u: 'lb', sg: [w * LB, r] });
    done(0, 245, 5); done(1, 225, 6); delete b.adj; L.saveNow(); L.render();
  });
  const third = (await rows(P))[2]; await tick(P, 2);
  const asked = await P.page.evaluate(() => { const g = window.__ironlog.state.draft.ex[0].sets[2].sg; return g && Math.round(g[0] / 0.45359237); });
  ok(/^225x/.test(third) && asked === 225, '4. the app moved the sets from 245 to 225: the next one shows 225, and 225 is what it was asked', { third, asked });

  // ---- 5. Every row of many logs.
  const LIB = await P.page.evaluate(() => window.__ironlog.libExercises()), seen = {}, bad = [];
  for (let i = 0; i < N; i++) {
    const h = wide(71000 + i, LIB);
    await P.page.clock.setFixedTime(new Date(h.today + 'T12:00:00'));
    const x = await P.page.evaluate(readRows, h.raw);
    for (const k of Object.keys(x.seen)) seen[k] = (seen[k] || 0) + x.seen[k];
    bad.push(...x.bad.map(b => ({ log: i, ...b })));
  }
  for (const [k, least] of [['one number in the plan', 100], ['a new load: the target\'s own reps', 30], ['the same load, for the top of the plan or more: that or last time\'s more', 10], ['last time\'s load: last time\'s reps', 100], ['more load, no more reps', 200], ['under a set at another load: that set\'s reps', 100]]) {
    const off = bad.filter(b => b.k === k);
    ok((seen[k] || 0) >= least && !off.length, `5. ${k}: ${seen[k] || 0} read on ${N} logs`, { wrong: off.length, some: off.slice(0, 3) });
  }
  ok(!P.errors.length, 'no page errors', P.errors.slice(0, 3));
  await P.browser.close();
  console.log(fails.length ? `${fails.length} FAILED` : 'ALL PASS');
  process.exit(fails.length ? 1 : 0);
})().catch(e => { console.log('FAIL crash', e); process.exit(1); });
