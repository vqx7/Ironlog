// REV49-9 (diagnostics only): an error recorded while the start waits for the database (the database failing to
// open, or the installed app's start script reporting the service worker's error through window.ironlogLog, which
// 2.85 sets before the log is read) is written to the stored error log before that log has been read in, so the
// errors kept from earlier visits are written over.
// The phone holds three earlier errors in its error log; at the next start one error is recorded before the log is
// read (here through window.ironlogLog, as the start script calls it). Settings > More should still list the three.
const { H, FILE, which, wait, ok, note, done } = require('./phone.js');
(async () => {
  const P = await H.open(FILE, { clock: '2026-12-08T10:00:00' });
  const { page, browser, ctx } = P;
  await page.evaluate(() => {
    const L = window.__ironlog;
    L.act(() => { L.state.settings.onboarded = true; });
    for (const m of ['first earlier error', 'second earlier error', 'third earlier error']) L.log('sync-pull', new Error(m));
  });
  await wait(300);
  ok((await page.evaluate(() => window.__ironlog.logBuf.filter(e => /earlier error/.test(e.m)).length)) === 3, '(setup) three errors in the error log');
  await page.close();
  // The next start: the start script reports an error of its own as soon as the app has given it the way to.
  await ctx.addInitScript(() => {
    let f;
    Object.defineProperty(window, 'ironlogLog', {
      configurable: true,
      get: () => f,
      set: v => { f = v; if (v && !window.__told) { window.__told = true; v('sw', new Error('the service worker could not start')); } }
    });
  });
  const N = await H.tab(P, FILE);
  await wait(800);
  const log = await N.page.evaluate(() => window.__ironlog.logBuf.map(e => e.a + ': ' + e.m));
  note('the error log after that start:', JSON.stringify(log));
  ok(log.filter(m => /earlier error/.test(m)).length === 3, 'the three earlier errors are still in the error log', log);
  ok(log.filter(m => /service worker/.test(m)).length === 1, 'and the new one is there once', log);
  await done(browser);
})().catch(e => {
  console.log('FAIL script error', e);
  process.exit(1);
});
