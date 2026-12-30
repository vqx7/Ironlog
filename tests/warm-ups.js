// Warm-ups (V: they never push the first set down, they come back by themselves, and a set is marked one in one tap): a lift's
// own of last time, on the day of the plan they were done on, never a load the app worked out.
//   1  As a lifter uses them: one line over the open lift, its loads and reps as logged; checked off in one tap; gone once done;
//      no set of the workout, no room taken from the lifts under it; skipped, taken out or changed, and what the next time has.
//   2  Only what is lighter than today's first set: in a deload, and all of them again after it.
//   3  Whose they are: none for a lift that had none, a lift swapped in brings its own, the same lift twice has them once; in kilos.
//   4  A set marked one is not one of the plan's: as many are left to do, and "Mark All Done" does those.
//   5  Kept unlogged they are no set of the log: the week, the bests and the next weight read the same; what is broken is let go.
// WARM_ONLY=1,3 runs some sections.
const { planPage } = require('./h');
const fails = [];
const ok = (c, m, x) => { if (!c) { fails.push(m); console.log('FAIL', m, x !== undefined ? JSON.stringify(x).slice(0, 1200) : ''); } else console.log('ok  ', m); return !!c; };
const is = (got, want, m) => ok(JSON.stringify(got) === JSON.stringify(want), m, { got, want });
const FILE = process.argv[2] || 'index.html';
const ONLY = process.env.WARM_ONLY ? process.env.WARM_ONLY.split(',') : null;
const run = n => !ONLY || ONLY.includes(String(n));
const wait = ms => new Promise(r => setTimeout(r, ms));
const LB = 0.45359237, W = { warm: true };
const at = (w, ...reps) => reps.map(r => [w, r]);
/* A bench and a squat a week on day one, heavier benches on day two, rows with no warm-ups. */
const LOG = [
  ['2026-12-14', [['bench', [8, 10], [[45, 10, W], [95, 5, W], ...at(135, 10, 10, 9)]], ['dbRow', [8, 10], at(60, 10, 10, 9)], ['backSquat', [5, 8], [[45, 10, W], [135, 5, W], [185, 3, W], ...at(225, 7, 7, 6)]]]],
  ['2026-12-16', [['bench', [4, 6], [[45, 10, W], [95, 5, W], [135, 3, W], ...at(165, 6, 5, 5)]]], 1]
];
const bare = LOG.map(([d, ex, ...x]) => [d, ex.map(([id, rr, sets]) => [id, rr, sets.filter(s => !s[2])]), ...x]);
const PLAN = { items: [['bench', 3, 8, 10, 120], ['dbRow', 3, 8, 10, 90], ['backSquat', 3, 5, 8, 180]], more: [[['bench', 3, 4, 6, 180]]] };

(async () => {
  const phone = async (o = {}) => {
    const P = await planPage(FILE, { ...PLAN, sessions: LOG, clock: '2026-12-21T17:00:00', touch: true, ...o }), ev = (f, a) => P.page.evaluate(f, a);
    P.page.setDefaultTimeout(4000);
    const X = {
      ev, page: P.page,
      tap: async s => { await P.page.locator(s).first().tap(); await wait(220); },
      start: async () => { await ev(() => { const L = window.__ironlog; if (L.ui.modal) L.ACT.mClose(); L.ui.tab = 'today'; L.render(); }); await wait(120); await X.tap('#view [data-act="startSession"]'); },
      // The warm-ups' line of lift b as it reads, or null where there is none.
      line: (b = 0) => ev(b => { const e = document.querySelector(`#blk-${b} .wul .wt span:last-child`); return e ? e.innerText.replace(/\s+/g, ' ').trim() : null; }, b),
      // The numbers on a lift's sets, and how many of the workout's are done.
      nums: (b = 0) => ev(b => [...document.querySelectorAll(`#blk-${b} .sg [data-act="sWarm"]`)].map(x => x.innerText.trim()).join(), b),
      done: () => ev(() => (document.getElementById('view').innerText.match(/\d+ of \d+/) || [])[0]),
      toast: () => ev(() => document.getElementById('toast').innerText.replace(/\s+/g, ' ')),
      open: async b => { if (await P.page.locator(`#blk-${b} [data-act="bOpen"][aria-expanded="false"]`).count()) await X.tap(`#blk-${b} [data-act="bOpen"]`); },
      // Every set left of lift b done on its gray numbers.
      all: async b => { await X.open(b); for (let k = 0; k < 9; k++) { const q = P.page.locator(`#blk-${b} .sg [data-act="sDone"][aria-pressed="false"]`).first(); if (!(await q.count())) return; await q.tap(); await wait(180); } },
      finish: async () => { await X.tap('#view [data-act="finish"]'); await wait(200); const asked = await ev(() => window.__ironlog.ui.modal?.kind === 'finish'); if (asked) await X.tap('#modal [data-act="finSave"]'); await wait(300); return asked; },
      // The next time day `day` of the plan comes, on `date`; the days between it done as they were asked.
      next: async (date, day = 0) => { await ev(([date, day]) => { const L = window.__ironlog; window.__setClock(date + 'T17:00:00'); if (L.ui.modal) L.ACT.mClose(); const S = L.state, id = L.activeRoutine().days[day].id, last = S.sessions.at(-1); const other = S.sessions.filter(s => s.dayId !== id).at(-1); if (other && last.dayId === id) { const o = JSON.parse(JSON.stringify(other)), d = new Date(Date.parse(date + 'T12:00Z') - 864e5).toISOString().slice(0, 10); o.id += date; o.date = d; delete o.t; S.sessions.push(o); } L.state = L.normalize(S); L.invalidate(); L.saveNow(); L.render(); }, [date, day]); await wait(100); await X.start(); },
      lift: (id, n = -1) => ev(([id, n]) => window.__ironlog.state.sessions.filter(s => s.ex.some(e => e.exId === id) && s.dayId === 'D1').at(n).ex.find(e => e.exId === id), [id, n]),
      first: b => ev(b => { const r = [...document.querySelectorAll(`#blk-${b} .sg:not(.head)`)].find(e => /^\d/.test(e.innerText.trim())); return Math.round(r.getBoundingClientRect().top + window.__ironlog.pageY()); }, b),
      tops: () => ev(() => [...document.querySelectorAll('#view section.block')].map(e => Math.round(e.getBoundingClientRect().height))),
      end: async () => { ok(!P.errors.length, 'no page errors', P.errors.slice(0, 3)); await P.browser.close(); }
    };
    return X;
  };

  if (run(1)) {
    const none = await phone({ sessions: bare }); await none.start(); const top = await none.first(0), sizes = await none.tops(); is(await none.line(), null, 'a lifter who logs no warm-ups sees nothing of them'); await none.end();
    const X = await phone(); await X.start();
    is(await X.line(), '45×10, 95×5', "last time's warm-ups are one line over the sets, on the day of the plan they were done on");
    is([await X.nums(), await X.done()], ['1,2,3', '0 of 9'], 'and no set of the workout: the bench has its 3 sets, the workout 9');
    ok((await X.first(0)) - top <= 56, 'the first set is one line lower for them', [await X.first(0), top]);
    is((await X.tops()).slice(1), sizes.slice(1), 'the lifts under it take the same room as without any');
    is([await X.line(1), await X.line(2)], [null, null], 'and show no warm-ups before their turn');
    await X.tap('#blk-0 [data-act="warmDone"]');
    is(await X.ev(() => window.__ironlog.state.draft.ex[0].sets.filter(s => s.warm && s.done).map(s => [Math.round(s.w / 0.45359237), s.r])), [[45, 10], [95, 5]], 'one tap logs both as they read');
    is([await X.line(), await X.first(0), await X.done()], [null, top, '0 of 9'], 'then their line is gone, the first set is where it is without them, and no set is counted');
    await X.tap('#blk-0 [data-act="markAll"]'); ok(/^3 sets logged/.test(await X.toast()), '"Mark All Done" says 3 sets', await X.toast()); is(await X.done(), '3 of 9', '3 of 9 are done');
    await X.all(1); await X.open(2); is(await X.line(2), '45×10, 135×5, 185×3', 'the squat, once open, has its own');
    await X.tap('#blk-2 .sg [data-act="sDone"][aria-pressed="false"]'); is(await X.line(2), null, 'passed over for the first set, their line is gone'); await X.all(2);
    is(await X.done(), '9 of 9', 'every set done with the squat\'s warm-ups skipped: 9 of 9');
    ok(!(await X.finish()), '"Complete Workout" asks nothing about them');
    const sq = await X.lift('backSquat'); is([sq.sets.length, (sq.wu || []).map(x => [Math.round(x.w / LB), x.r])], [3, [[45, 10], [135, 5], [185, 3]]], 'the skipped ones are kept with the lift, not logged as done');
    await X.next('2026-12-28'); is([await X.line(), (await X.open(2), await X.line(2))], ['45×10, 95×5', '45×10, 135×5, 185×3'], 'the next time both lifts have theirs again, logged or skipped');
    // One taken out, one changed.
    await X.open(0); await X.tap('#blk-0 [data-act="bMenu"]'); await X.tap('#modal [data-op="wOut"]'); is(await X.line(), '45×10', '"− Warm-Up Set" takes the last one out'); ok(/Undo/.test(await X.toast()), 'with Undo', await X.toast());
    await X.tap('#toast [data-act="undo"]'); is(await X.line(), '45×10, 95×5', 'which brings it back'); await X.tap('#blk-0 [data-act="bMenu"]'); await X.tap('#modal [data-op="wOut"]');
    await X.tap('#blk-0 [data-act="warmOpen"]'); await X.page.locator('#blk-0 input[data-f="w"]').first().fill('55'); await X.page.locator('#blk-0 input[data-f="r"]').first().fill('8'); await X.page.locator('#blk-0 input[data-f="r"]').first().press('Tab');
    await X.all(0); await X.finish();
    await X.next('2027-01-04'); is(await X.line(), '55×8', 'the time after: the changed one as changed, the one taken out gone');
    await X.finish().catch(() => {}); await X.end();
    const Y = await phone({ sessions: LOG.slice(0, 1).concat([['2026-12-16', LOG[1][1], 1], ['2026-12-21', LOG[0][1]]]), clock: '2026-12-23T17:00:00' }); await Y.start(); is(await Y.line(), '45×10, 95×5, 135×3', "the heavier day's bench has the heavier day's warm-ups"); await Y.end();
  }

  if (run(2)) {
    const X = await phone({ sessions: [[LOG[0][0], [['bench', [8, 10], [[45, 10, W], [95, 5, W], [125, 3, W], ...at(135, 10, 10, 9)]]]]], items: PLAN.items.slice(0, 1), more: [] });
    await X.ev(() => { const L = window.__ironlog; L.state.breaks = [{ id: '2026-12-21', k: 'deload', from: '2026-12-21', to: '2026-12-27' }]; L.invalidate(); L.render(); });
    await X.start(); const w = +(await X.ev(() => document.querySelector('#blk-0 .sg input[data-f="w"]').placeholder)), l = await X.line();
    ok(w > 95 && w < 125 && l === '45×10, 95×5', `a deload asks ${w} for 135: only the warm-ups lighter than that`, [w, l]);
    await X.all(0); await X.finish(); await X.next('2026-12-28'); is(await X.line(), '45×10, 95×5, 125×3', 'back at the usual weight all of them are there again');
    is(await X.ev(() => document.querySelector('#blk-0 .sg input[data-f="w"]').placeholder), '135', 'and the deload lowered no weight'); await X.end();
  }

  if (run(3)) {
    const X = await phone({ items: PLAN.items.slice(0, 2), more: [], sessions: [['2026-12-07', [['bbRow', [8, 10], [[45, 10, W], [95, 5, W], ...at(115, 10, 10, 9)]]]], ...LOG] }); await X.start(); await X.open(1); is(await X.line(1), null, 'a lift done without any has none');
    // The rows swapped for a barbell's, which had warm-ups; and a second bench in the same workout.
    const pick = async id => { await X.page.locator('#modal #pickQ').fill(await X.ev(id => window.__ironlog.state.exercises.find(e => e.id === id).name, id)); await wait(350); await X.tap(`#modal [data-act="pickDo"][data-ex="${id}"]`); await wait(300); };
    await X.tap('#blk-1 [data-act="bMenu"]'); await X.tap('#modal [data-op="bSwap"]'); await pick('bbRow'); await X.open(1); is(await X.line(1), '45×10, 95×5', 'a lift swapped in brings its own');
    await X.tap('#view [data-act="pickSession"]'); await pick('bench'); is(await X.ev(() => window.__ironlog.state.draft.ex.filter(b => b.exId === 'bench').map(b => b.sets.filter(x => x.warm).length)), [2, 0], 'the same lift a second time in a workout has none');
    await X.end();
    const K = await phone({ unit: 'kg', bw: 80, sessions: [['2026-12-14', [['bench', [8, 10], [[20, 10, W], [40, 5, W], ...at(60, 10, 10, 9)]]]]], items: PLAN.items.slice(0, 1), more: [] }); await K.start(); is(await K.line(), '20×10, 40×5', 'in kilos they are the kilos logged'); await K.end();
  }

  if (run(4)) {
    const X = await phone({ sessions: bare }); await X.start(); await X.page.locator('#blk-0 input[data-f="w"]').first().fill('95'); await X.page.locator('#blk-0 input[data-f="r"]').first().fill('5');
    await X.tap('#blk-0 [data-act="sWarm"]'); is([await X.nums(), await X.done()], ['W,1,2,3', '0 of 9'], 'the first set marked a warm-up in one tap: the 3 planned are still to do');
    await X.tap('#blk-0 [data-act="markAll"]'); is(await X.done(), '3 of 9', '"Mark All Done" does those 3'); await X.finish(); is((await X.lift('bench')).sets.map(s => !!s.warm), [true, false, false, false], 'saved as a warm-up and 3 sets');
    await X.next('2026-12-28'); is(await X.line(), '95×5', 'and it is there the next time'); await X.end();
  }

  if (run(5)) {
    const X = await phone();
    const r = await X.ev(() => {
      const L = window.__ironlog, S = JSON.stringify(L.state), read = () => JSON.stringify([L.weekStats('2026-12-14'), ['bench', 'backSquat', 'dbRow'].map(id => { const b = L.allTimeBests(id), q = L.suggest(id, L.planFor(id), {}); return [b?.top?.w, b?.top?.r, q.w, q.r]; })]).replace(/"(si|i|n)":\d+,?/g, '');
      const logged = read(), T = JSON.parse(S);
      for (const s of T.sessions) for (const e of s.ex) { const w = e.sets.filter(x => x.warm); if (w.length) { e.wu = w.map(x => ({ w: x.w, r: x.r, u: x.u })); e.sets = e.sets.filter(x => !x.warm); } }
      L.state = L.normalize(T); L.invalidate(); const kept = read(), n = L.state.sessions.flatMap(s => s.ex).filter(e => e.wu).length;
      const bad = JSON.parse(S), e = bad.sessions[0].ex; e[0].wu = 'x'; e[1].wu = [{ w: 'heavy' }, null, { r: 3 }]; e[2].wu = [{ w: 60 * 0.45359237, r: 5, u: 'lb', note: 'x' }, { r: 5 }]; const b = L.normalize(bad).sessions[0].ex.map(x => x.wu ?? null);
      return { same: logged === kept, n, long: logged.length > 300, logged: logged.slice(0, 500), kept: kept.slice(0, 500), b };
    });
    ok(r.same && r.long && r.n === 3, 'the week, the bests and the next weights read the same with the warm-ups kept as with them logged', r);
    is(r.b, [null, null, [{ w: 60 * LB, r: 5, u: 'lb' }]], 'kept ones that are broken in a file are let go, the good ones stay');
    await X.end();
  }
  console.log(fails.length ? `${fails.length} FAILED` : 'ALL PASS'); process.exit(fails.length ? 1 : 0);
})().catch(e => { console.log('FAIL', e.message.split('\n')[0], e.stack.split('\n').filter(l => /warm-ups/.test(l)).slice(0, 3).join(' ')); process.exit(1); });
