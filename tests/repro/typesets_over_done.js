// Type Sets writes over a set already done (PENDING.md): with set 1 skipped and sets 2 and 3 done, two sets typed go in
// set 1 and then set 2, whose reps are replaced. A made-up lifter; every step a tap or typing.
//   node tests/repro/typesets_over_done.js [build]      on this build, or on baselines/r149.html (2.95.5)
const { open } = require(require('path').join(__dirname, '..', 'h.js'));
const FILE = process.argv[2] || 'index.html';
const wait = ms => new Promise(r => setTimeout(r, ms));
(async () => {
  const { browser, page } = await open(FILE, { w: 390, h: 844, touch: true, clock: '2026-11-08T10:00:00' });
  await page.evaluate(() => {
    const L = window.__ironlog, LB = 0.45359237, S = L.state; S.settings.onboarded = true; S.settings.unit = 'lb';
    const items = [{ uid: 'i0', exId: 'bench', sets: 3, repMin: 8, repMax: 12, rir: 2, rest: 90, ss: null }];
    S.routines = [{ id: 'R1', name: 'Mine', schedule: 'cycle', days: [{ id: 'A', name: 'Push', rest: false, items }] }]; S.activeRoutineId = 'R1';
    const row = { w: 135 * LB, r: 10, rir: 2, done: true, u: 'lb' };
    S.sessions = [{ id: 's1', date: '2026-11-04', dayIdx: 0, dayId: 'A', dayName: 'Push', routineId: 'R1', notes: '', ex: [{ exId: 'bench', rr: [8, 12], sets: [{ ...row }, { ...row }, { ...row }] }] }];
    L.state = L.normalize(S); localStorage.setItem(L.KEY + '.installLater', '1'); localStorage.setItem(L.KEY + '.tipWake', '1');
    L.invalidate(); L.saveNow(); L.ui.tab = 'today'; L.render();
  });
  await wait(200);
  await page.tap('#view .hero [data-act="startSession"]:not([data-light])'); await wait(400);
  const sets = () => page.evaluate(() => window.__ironlog.state.draft.ex[0].sets.map(s => `${s.w == null ? '-' : Math.round(s.w / 0.45359237)}x${s.r ?? '-'}${s.done ? ' done' : ''}`));
  for (const [si, r] of [[1, '10'], [2, '9']]) {
    await page.tap(`#view input[data-f="r"][data-b="0"][data-s="${si}"]`); await page.keyboard.type(r); await wait(80);
    await page.evaluate(() => document.activeElement.blur()); await wait(500);
  }
  const before = await sets();
  await page.evaluate(() => window.__ironlog.ACT.bQuick({ dataset: { b: '0' } })); await wait(300);
  await page.fill('#qTxt', '135x8, 8'); await page.tap('#modal [data-act="qFill"]'); await wait(500);
  const after = await sets();
  console.log('before:', before.join(' | ')); console.log('after: ', after.join(' | '));
  console.log(after[1] === before[1] ? 'set 2 kept' : `FAULT: set 2 was ${before[1]} and is ${after[1]}`);
  await browser.close();
})();
