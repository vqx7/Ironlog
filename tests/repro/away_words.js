// RC51: what the screens say on a visit whose log did not open (it writes nothing and never syncs): Settings'
// Your Data, the account's lines, and the menu. Signed in (`acct`) or not (`local`).
//   node tests/repro/away_words.js <page|-> [acct|local]
const path = require('path');
const F = require('./fault.js');
// The page under test: the one given, or the repo's (fault.js FILE).
const FILE0 = F.FILE;
const { H, wait, ok, note, done, dbFault, sess, menuOf, closeSheets, cloudOf, synced, settle } = F;
const FILE = FILE0;
const WHO = process.argv[3] || 'local';
(async () => {
  const C = cloudOf();
  const setup = async (ctx, page) => { await dbFault(ctx); if (WHO === 'acct') await C.setup('u1')(ctx, page); };
  const P = await H.open(FILE, { clock: '2026-12-08T10:00:00', check: false, setup });
  const { browser } = P;
  let page = P.page;
  await page.evaluate(([list]) => {
    const L = window.__ironlog;
    localStorage.setItem(L.KEY + '.installLater', '1');
    localStorage.setItem(L.KEY + '.tipWake', '1');
    L.act(() => { L.state.settings.onboarded = true; L.state.settings.lastExport = '2026-12-07'; for (const x of list) L.state.sessions.push(x); });
    L.ui.tab = 'today'; L.render();
  }, [[sess('m1', '2026-11-20'), sess('m2', '2026-11-24'), sess('m3', '2026-12-01')]]);
  if (WHO === 'acct') { await synced(page); await settle(page); }
  await wait(800);
  await page.evaluate(() => localStorage.setItem('rc50.logdb', 'fail'));
  await page.close();
  page = (await H.tab(P, FILE, setup)).page;
  await page.waitForFunction(() => !!window.__ironlog || !!document.getElementById('lost'), null, { timeout: 20000 }).catch(() => {});
  await wait(1200);
  // A build that stops where its log cannot be reached says so in one line over the page and shows no screen that could say otherwise.
  if (!(await page.evaluate(() => !!window.__ironlog))) {
    const lost = await page.evaluate(() => { const el = document.getElementById('lost'); return el ? el.innerText.replace(/\s+/g, ' ').trim() : ''; });
    note('the visit whose log did not open (' + WHO + ') shows only:', JSON.stringify(lost));
    ok(/did not open/.test(lost), 'the visit says its log did not open, over its page: no screen says it is saved, and no backup of an older copy is offered', lost);
  } else {
    await closeSheets(page);
    await page.click('#tabs [data-tab="settings"]').catch(() => {}); await wait(600);
    // Every section of Settings opened, as a lifter opening Your Data would.
    await page.evaluate(() => { for (const d of document.querySelectorAll('#view details.sec')) d.open = true; });
    await wait(300);
    const text = await page.evaluate(() => document.getElementById('view').innerText.replace(/\s+/g, ' '));
    const lines = ['blocks storage', 'unless you sign in', 'did not open', 'Saved', 'saved', 'Sign In', 'Signed in', 'account'].map(w => [w, (text.match(new RegExp('[^.]{0,80}' + w + '[^.]{0,80}', 'g')) || []).slice(0, 3)]).filter(x => x[1].length);
    note('the visit whose log did not open (' + WHO + '): menu', JSON.stringify(await menuOf(page)), '; sync', JSON.stringify(await page.evaluate(() => window.__ironlog.cloudState())));
    for (const [w, l] of lines) note('Settings, "' + w + '":', JSON.stringify(l));
    const menu = await menuOf(page);
    const head = text.slice(0, 60);
    ok(!(/did not open/.test(menu) && /Saved on this device/.test(head)), 'Settings does not say the log is saved on this device on a visit that saves nothing', { menu, settingsTop: head });
    ok(!/blocks storage: nothing is kept after a reload unless you sign in/.test(text), 'Settings does not say the browser blocks storage and to sign in, on a visit that keeps nothing signed in or not', (text.match(/[^.]*blocks storage[^.]*\./) || [''])[0]);
    // The backup this visit gives (Show Backup Text): what it holds, against the log on the phone (three sessions).
    await page.evaluate(() => window.__ironlog.ACT.showBackup());
    await wait(400);
    const bk = await page.evaluate(() => { const t = document.getElementById('mText'); try { const j = JSON.parse(t.value); return { sessions: j.state.sessions.length, exported: j.exported }; } catch (e) { return 'unreadable: ' + (t ? t.value.slice(0, 40) : 'no text'); } });
    const said = await page.evaluate(() => (document.getElementById('modal') || { innerText: '' }).innerText.replace(/\s+/g, ' ').slice(0, 160));
    note('Show Backup Text on that visit:', JSON.stringify({ backup: bk, sheet: said }));
  }
  await page.evaluate(() => localStorage.removeItem('rc50.logdb'));
  await done(browser);
})().catch(e => { console.log('FAIL script error', e); process.exit(1); });
