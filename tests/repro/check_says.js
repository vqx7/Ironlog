// REV49-10 (the gate, not the app): does the suites' check of a change named as touching only some documents fail a suite?
// tests/h.js prints a FAIL line for a page error starting "a save named as touching"; the app throws
// "a change named as touching ..." (logstore.ts checkTouched). A change is made here, with the check on, that names
// the core and the workout and changes a saved session: the harness should print FAIL by itself.
const { H, FILE, which, wait, ok, note, done } = require('./phone.js');
(async () => {
  // Every line the harness itself prints is caught, to see whether it printed a FAIL of its own.
  const printed = [];
  const log0 = console.log;
  console.log = (...a) => {
    printed.push(a.join(' '));
    log0(...a);
  };
  const P = await H.open(FILE, { clock: '2026-12-08T10:00:00' });
  const { page, browser, errors } = P;
  await page.evaluate(() => {
    const L = window.__ironlog;
    L.act(() => {
      L.state.settings.onboarded = true;
      L.state.sessions.push({ id: 'k1', date: '2026-12-01', dayIdx: 0, dayId: null, dayName: 'Session', routineId: '', notes: '', free: true, ex: [{ exId: 'bench', note: '', rr: null, sets: [{ w: 60, r: 8, rir: 2, warm: false, drop: false, done: true }] }] });
    });
  });
  await wait(300);
  const supports = await page.evaluate(() => typeof window.__ironlog.storedIs === 'function');
  if (!supports) {
    note('this build names no documents (before 2.86): nothing to check');
    return done(browser);
  }
  await page.evaluate(() => {
    const L = window.__ironlog;
    L.act(
      () => {
        L.state.sessions.find(x => x.id === 'k1').notes = 'changed by a change that named only the workout';
      },
      // The workout's document alone named (2.86): the saved session the change also touched is a document it did not name.
      { inProgress: true }
    );
  });
  await wait(500);
  const thrown = errors.filter(e => /named as touching/.test(e));
  note('page errors heard:', JSON.stringify(thrown));
  ok(thrown.length === 1, 'the app says the miss as a page error (IRONLOG_CHECK)');
  const failLines = printed.filter(l => /^FAIL .*named as touching/.test(l));
  ok(failLines.length >= 1, 'the harness prints a FAIL line of its own for it (tests/h.js startsOn), so a suite that does not read page errors fails too', { printedByHarness: failLines });
  await done(browser);
})().catch(e => {
  console.log('FAIL script error', e);
  process.exit(1);
});
