// What else "Type Sets" and a calibration set write over (PENDING.md, beside typesets_over_done.js): reps typed in a row
// and not ticked yet, and a drop set waiting to be done. A made-up lifter.
//   node tests/repro/typesets_over_rows.js [build]      on this build, or on baselines/r149.html (2.95.5)
const { open } = require(require('path').join(__dirname, '..', 'h.js'));
const FILE = process.argv[2] || 'index.html';
const wait = ms => new Promise(r => setTimeout(r, ms));
(async () => {
  const { browser, page } = await open(FILE, { w: 390, h: 844, touch: true, clock: '2026-11-08T10:00:00' });
  // rows: each [reps, done, drop]; then what is typed, or a calibration set.
  const go = async (name, rows, kept, act) => {
    await page.evaluate(rows => {
      const L = window.__ironlog, LB = 0.45359237, S = L.state; S.settings.onboarded = true; S.settings.unit = 'lb'; S.settings.autoDone = false; S.draft = null;
      const items = [{ uid: 'i0', exId: 'bench', sets: 3, repMin: 8, repMax: 12, rir: 2, rest: 90, ss: null }];
      S.routines = [{ id: 'R1', name: 'Mine', schedule: 'cycle', days: [{ id: 'A', name: 'Push', rest: false, items }] }]; S.activeRoutineId = 'R1'; S.sessions = [];
      L.state = L.normalize(S); localStorage.setItem(L.KEY + '.installLater', '1'); localStorage.setItem(L.KEY + '.tipWake', '1');
      L.invalidate(); L.saveNow(); L.ui.tab = 'today'; L.ACT.startSession({ dataset: { day: '0' } });
      L.act(() => { const b = L.state.draft.ex[0]; rows.forEach(([r, done, drop], i) => { const x = b.sets[i]; x.w = (drop ? 100 : 135) * LB; x.u = 'lb'; x.r = r; x.done = done; x.drop = !!drop; }); }, { inProgress: true }); L.render();
    }, rows);
    await wait(200);
    const sets = () => page.evaluate(() => window.__ironlog.state.draft.ex[0].sets.map(s => `${Math.round((s.w || 0) / 0.45359237)}x${s.r ?? '-'}${s.drop ? ' drop' : ''}${s.done ? ' done' : ''}${s.cal ? ' check' : ''}`));
    const before = await sets(); await act(); await wait(400); const after = await sets();
    console.log(`${name}\n  before: ${before.join(' | ')}\n  after:  ${after.join(' | ')}\n  ${after.includes(before[kept]) ? 'kept' : `FAULT: "${before[kept]}" is gone`}`);
    await page.evaluate(() => { const L = window.__ironlog; if (L.ui.modal) L.ACT.mClose(); });
  };
  const type = t => async () => { await page.evaluate(() => window.__ironlog.ACT.bQuick({ dataset: { b: '0' } })); await wait(150); await page.fill('#qTxt', t); await page.tap('#modal [data-act="qFill"]'); };
  const cal = async () => { await page.evaluate(() => window.__ironlog.ACT.bCal({ dataset: { b: '0' } })); await wait(150); await page.fill('#calW', '135'); await page.fill('#calAt', '8'); await page.selectOption('#calPred', '2'); await page.fill('#calTot', '10'); await page.tap('#modal [data-act="calSave"]'); };
  await go('Type Sets, reps typed in set 2 and not ticked', [[10, true], [9, false], [null, false]], 1, type('135x8'));
  await go('Type Sets, a drop set waiting under set 1', [[10, true], [null, false, true], [null, false]], 1, type('135x8'));
  await go('Calibration Set, a drop set waiting under set 1', [[10, true], [null, false, true], [null, false]], 1, cal);
  await go('Calibration Set, reps typed in the last set and not ticked', [[10, true], [10, true], [9, false]], 2, cal);
  await browser.close();
})();
