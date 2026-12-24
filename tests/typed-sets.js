// The row a typed set goes in (NEW-434, 2.95.7; a feature suite): Type or Dictate Sets and a calibration set put each
// set in a row that is free, one of the lift's own sets, not done, with no reps typed; with none free, a row is added at
// the end. So nothing done, typed or planned as a drop set is ever written over, and the message says how many were
// added. Driven by taps on a made-up lifter's workout, a bench of so many rows.
//   1  each row written over on the build before, kept (`node tests/typed-sets.js baselines/r150.html` fails them);
//   2  the message: filled, added, or both;
//   3  the load of reps typed alone is the one the row they go in shows, with a row to add as well;
//   4  a calibration set keeps its row's own id, so two phones see one row;
//   5  a load given in either sheet is stored as the set's own field stores it (NEW-436): the help of an assisted lift
//      below 0, never as weight added, and the calibration sheet asks for the help and shows the load its row shows;
//   6  guards, the same on both builds: a plain lift fills from the top, and after set 1 from set 2; warm-ups stay.
// TYPED_ONLY=1,2 runs some sections.
const { open } = require('./h');
const FILE = process.argv[2] || 'index.html';
const ONLY = process.env.TYPED_ONLY ? process.env.TYPED_ONLY.split(',') : null;
const run = n => !ONLY || ONLY.includes(String(n));
const fails = [];
const ok = (c, m, x) => { if (!c) { fails.push(m); console.log('FAIL', m, x !== undefined ? JSON.stringify(x).slice(0, 900) : ''); } else console.log('ok  ', m); return !!c; };
const wait = ms => new Promise(r => setTimeout(r, ms));

(async () => {
  const { browser, page, errors } = await open(FILE, { w: 390, h: 844, touch: true, clock: '2026-11-08T10:00:00' });

  /* A workout with one bench of these rows, in pounds: '135x10 done', '135x9' typed and not ticked, '-' blank,
     '100x- drop' a drop set waiting, 'warm' in front of a warm-up. */
  const start = async (rows, exId = 'bench') => {
    await page.evaluate(([rows, exId]) => {
      const L = window.__ironlog, LB = 0.45359237;
      if (L.ui.modal) L.ACT.mClose();
      const S = L.state;
      S.settings.onboarded = true; S.settings.unit = 'lb'; S.settings.autoDone = false; S.settings.timerMode = 'off'; S.draft = null; S.sessions = [];
      const items = [{ uid: 'i0', exId, sets: rows.length, repMin: 8, repMax: 12, rir: 2, rest: 90, ss: null }];
      S.routines = [{ id: 'R1', name: 'Mine', schedule: 'cycle', days: [{ id: 'A', name: 'Push', rest: false, items }] }]; S.activeRoutineId = 'R1';
      L.state = L.normalize(S); localStorage.setItem(L.KEY + '.installLater', '1'); localStorage.setItem(L.KEY + '.tipWake', '1');
      L.invalidate(); L.saveNow(); L.ui.tab = 'today'; L.ACT.startSession({ dataset: { day: '0' } });
      L.act(() => {
        const b = L.state.draft.ex[0];
        rows.forEach((t, i) => {
          const x = b.sets[i], g = t.match(/(\d+)x(\d+|-)/);
          x.warm = /warm/.test(t); x.drop = /drop/.test(t); x.done = /done/.test(t);
          if (g) { x.w = +g[1] * LB; x.u = 'lb'; x.r = g[2] === '-' ? null : +g[2]; }
        });
      }, { inProgress: true });
      L.render();
    }, [rows, exId]);
    await wait(150);
  };
  const sets = () => page.evaluate(() => window.__ironlog.state.draft.ex[0].sets.map(s => `${s.w == null ? '' : Math.round(s.w / 0.45359237) + 'x'}${s.r ?? '-'}${s.warm ? ' warm' : ''}${s.drop ? ' drop' : ''}${s.cal ? ' check' : ''}${s.done ? ' done' : ''}`));
  const menu = async op => {
    // A lift with every set done folds; its menu is the same.
    await page.evaluate(op => window.__ironlog.ACT.bMenuDo({ dataset: { b: '0', op } }), op); await wait(200);
  };
  const type = async t => { await menu('bQuick'); await page.fill('#qTxt', t); await page.tap('#modal [data-act="qFill"]'); await wait(300); };
  const cal = async () => {
    await menu('bCal'); await page.fill('#calW', '135'); await page.fill('#calAt', '8'); await page.selectOption('#calPred', '2'); await page.fill('#calTot', '10');
    await page.tap('#modal [data-act="calSave"]'); await wait(300);
  };
  const said = () => page.evaluate(() => { const t = document.getElementById('toast'); return t && !t.hidden ? t.textContent.replace(/\s+/g, ' ').trim() : ''; });
  const is = async (name, rows, act, want) => { await start(rows); await act(); const got = await sets(); ok(JSON.stringify(got) === JSON.stringify(want), name, { got, want }); };

  if (run(1)) {
    await is('1. set 1 skipped, sets 2 and 3 done: "135x8, 8" fills set 1 and adds a set, and set 2 keeps its 10 (NEW-434)',
      ['-', '135x10 done', '135x10 done'], () => type('135x8, 8'), ['135x8 done', '135x10 done', '135x10 done', '135x8 done']);
    await is('1. reps typed in set 2 and not ticked stay: "135x8" goes in set 3 (NEW-434)',
      ['135x10 done', '135x9', '-'], () => type('135x8'), ['135x10 done', '135x9', '135x8 done']);
    await is('1. a drop set waiting under set 1 stays a drop set, still to do: "135x8" goes in the set below it (NEW-434)',
      ['135x10 done', '100x- drop', '-'], () => type('135x8'), ['135x10 done', '100x- drop', '135x8 done']);
    await is('1. a drop set waiting between two sets typed is stepped over (NEW-434)',
      ['-', '100x- drop', '-'], () => type('135x8, 7'), ['135x8 done', '100x- drop', '135x7 done']);
    await is('1. a calibration set leaves a waiting drop set as it is (NEW-434)',
      ['135x10 done', '100x- drop', '-'], cal, ['135x10 done', '100x- drop', '135x10 check done']);
    await is('1. a calibration set with no blank set left is added, and reps typed and not ticked stay (NEW-434)',
      ['135x10 done', '135x10 done', '135x9'], cal, ['135x10 done', '135x10 done', '135x9', '135x10 check done']);
  }

  if (run(2)) {
    await start(['-', '-', '-']); await type('135x8, 8');
    ok(/^2 sets filled and marked done(?! ?,)/.test(await said()), '2. (a guard) two sets typed in two blank rows: "2 sets filled and marked done"', await said());
    await start(['-', '135x10 done']); await type('135x8, 8, 7');
    ok(/^3 sets filled and marked done, 2 of them added/.test(await said()), '2. three typed with one blank row: the message says two of them were added', await said());
    await start(['135x10 done', '135x10 done']); await type('135x8');
    ok(/^1 set added and marked done/.test(await said()), '2. one typed with every row done: "1 set added and marked done"', await said());
  }

  if (run(3)) {
    await is('3. (a guard) reps alone take the load the next blank row shows', ['135x10 done', '-', '-'], () => type('8, 7'), ['135x10 done', '135x8 done', '135x7 done']);
    await is('3. reps alone with every row done take the load an added row shows, the last set\'s', ['135x10 done', '140x9 done'], () => type('8'), ['135x10 done', '140x9 done', '140x8 done']);
    await is('3. reps alone with a set typed and not ticked last: that set stays, and the added one takes its load', ['135x10 done', '145x9'], () => type('8'), ['135x10 done', '145x9', '145x8 done']);
  }

  if (run(4)) {
    await start(['135x10 done', '-']);
    const id = () => page.evaluate(() => window.__ironlog.state.draft.ex[0].sets.map(s => s.rid || ''));
    const a = await id(); await cal(); const b = await id();
    ok(a[1] && a[1] === b[1] && a.length === b.length, '4. a calibration set in a blank row keeps the row\'s own id', { a, b });
    await start(['135x10 done']); await cal(); const c = await id();
    ok(c.length === 2 && !!c[1] && c[1] !== c[0], '4. and one added has an id of its own', c);
  }

  if (run(5)) {
    // The same help by the set's field, by Type Sets and by a calibration set, on the assisted pull-up.
    const held = async f => {
      await start(['-', '-'], 'assistPullup'); await f();
      return page.evaluate(() => { const x = window.__ironlog.state.draft.ex[0].sets[0]; return { lb: x.w == null ? null : Math.round(x.w / 0.45359237), u: x.u, shown: document.querySelector('#blk-0 input[data-f="w"][data-s="0"]')?.value }; });
    };
    const field = await held(async () => { await page.fill('#blk-0 input[data-f="w"][data-s="0"]', '30'); await page.fill('#blk-0 input[data-f="r"][data-s="0"]', '10'); await wait(100); });
    const typed = await held(() => type('30x10'));
    let label = '';
    const checked = await held(async () => { await menu('bCal'); label = await page.evaluate(() => document.querySelector('#calW').parentElement.textContent.trim()); await page.fill('#calW', '30'); await page.fill('#calAt', '8'); await page.fill('#calTot', '10'); await page.tap('#modal [data-act="calSave"]'); await wait(300); });
    ok(field.lb === -30 && field.shown === '30' && JSON.stringify(typed) === JSON.stringify(field), '5. (a guard) 30 of help on the assisted pull-up, in the field or by Type Sets: stored as 30 less than bodyweight, shown as 30', { field, typed });
    ok(JSON.stringify(checked) === JSON.stringify(field), '5. a calibration set with 30 of help is stored the same, not as 30 lb added (NEW-436)', { field, checked });
    ok(/^Assist \(lb\)/.test(label), '5. and its sheet asks for the help: "Assist (lb)" (NEW-436)', label);
    await start(['-', '-'], 'assistPullup'); await menu('bCal'); await page.fill('#calW', ''); await page.fill('#calAt', '8'); await page.fill('#calTot', '10'); await page.tap('#modal [data-act="calSave"]'); await wait(150);
    ok(await page.evaluate(() => { const m = window.__ironlog.ui.modal; return !!m && m.kind === 'cal' && /Enter the help/.test(document.querySelector('#modal').textContent); }), '5. with no help given it asks for it and saves nothing (NEW-436)');
    const calW = async rows => { await start(rows); await menu('bCal'); return page.evaluate(() => document.querySelector('#calW').value); };
    const w1 = await calW(['135x10 done', '100x- drop', '-']);
    ok(w1 === '135', '5. with a drop set waiting, the calibration sheet opens on the working load, not the drop set\'s (NEW-434)', w1);
    const w2 = await calW(['135x10 done', '-']);
    ok(w2 === '135', '5. (a guard) after a set at 135 it opens on 135', w2);
  }

  if (run(6)) {
    await is('6. (a guard) a plain lift fills from the top, the row left over blank', ['-', '-', '-'], () => type('135x10, 9'), ['135x10 done', '135x9 done', '-']);
    await is('6. (a guard) set 1 done: the next two fill sets 2 and 3', ['135x10 done', '-', '-'], () => type('135x9, 8'), ['135x10 done', '135x9 done', '135x8 done']);
    await is('6. (a guard) more typed than there are rows: the rest are added', ['-', '-'], () => type('135x10, 9, 8'), ['135x10 done', '135x9 done', '135x8 done']);
    await is('6. (a guard) a warm-up not ticked stays a warm-up', ['45x- warm', '-', '-'], () => type('135x10'), ['45x- warm', '135x10 done', '-']);
    await is('6. (a guard) a calibration set goes in the next blank set', ['135x10 done', '-', '-'], cal, ['135x10 done', '135x10 check done', '-']);
  }

  ok(!errors.length, 'no page errors', errors);
  await browser.close();
  console.log(fails.length ? `\n${fails.length} FAILED` : '\nALL PASS');
  process.exit(fails.length ? 1 : 0);
})().catch(e => { console.error('FAIL', e); process.exit(1); });
