// RC51: the log's database answers its open late (past the 4 s the page waits before saying so), then works.
// Does the page, once drawn, still show "Opening your log. If this stays, close and reopen the app."?
//   node tests/repro/slow_text.js <page|-> [ms late, default 6000]
const path = require("path");
const F = require('./fault.js');
// The page under test: the one given, or the repo's (fault.js FILE).
const FILE0 = F.FILE;
const { H, wait, ok, note, done, dbFault, sess } = F;
const FILE = FILE0;
const MS = process.argv[3] || '6000';
(async () => {
  const P = await H.open(FILE, { clock: '2026-12-08T10:00:00', check: false, setup: async ctx => { await dbFault(ctx); } });
  const { browser } = P;
  let page = P.page;
  await page.evaluate(([list]) => {
    const L = window.__ironlog;
    localStorage.setItem(L.KEY + '.installLater', '1');
    localStorage.setItem(L.KEY + '.tipWake', '1');
    L.act(() => { L.state.settings.onboarded = true; L.state.settings.lastExport = '2026-12-07'; for (const x of list) L.state.sessions.push(x); });
    L.ui.tab = 'today'; L.render();
  }, [[sess('m1', '2026-11-20'), sess('m2', '2026-11-24'), sess('m3', '2026-12-01')]]);
  await wait(800);
  await page.evaluate(ms => localStorage.setItem('rc50.logdb', ms), MS);
  await page.close();
  page = (await H.tab(P, FILE)).page;
  await page.waitForFunction(() => !!window.__ironlog, null, { timeout: 30000 }).catch(() => {});
  await wait(1500);
  const seen = await page.evaluate(() => {
    const v = document.getElementById('view');
    const L = window.__ironlog;
    return {
      started: !!L,
      db: !!(L && L.logKept && L.logKept.db),
      sessions: L ? L.state.sessions.length : null,
      opened: !!window.__rc50OpenAnswered,
      viewStarts: v.innerText.replace(/\s+/g, ' ').trim().slice(0, 140),
      stale: /Opening your log/.test(v.innerText),
      menu: ((document.getElementById('saveState') || { getAttribute: () => '' }).getAttribute('aria-label') || '')
    };
  });
  note('the visit once the late open answered and the page drew:', JSON.stringify(seen));
  ok(seen.started && seen.db && seen.sessions === 3, '(setup) the log opened late and the page drew it', seen);
  ok(!seen.stale, 'the page no longer says the log is opening', seen.viewStarts);
  // A tab change draws Today again: does the line stay?
  await page.click('#tabs [data-tab="dash"]').catch(() => {}); await wait(400);
  await page.click('#tabs [data-tab="today"]').catch(() => {}); await wait(400);
  const again = await page.evaluate(() => /Opening your log/.test(document.getElementById('view').innerText));
  ok(!again, 'nor after moving between tabs', again);
  await page.evaluate(() => localStorage.removeItem('rc50.logdb'));
  await done(browser);
})().catch(e => { console.log('FAIL script error', e); process.exit(1); });
