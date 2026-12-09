// RC51: Undo's steps on a visit whose log did not open (it "writes nothing"). The lifter updated from 2.83
// (the old one-text save kept a week); deleted session m1 on the update (a step Undo keeps, in its own database).
// One start, the log's database does not open; there the lifter deletes m2, then taps Undo twice. Closed and
// reopened: which steps does Undo offer, and what does it do?
//   node tests/repro/away_undo.js <page|->
const path = require('path');
const F = require('./fault.js');
// The page under test: the one given, or the repo's (fault.js FILE).
const FILE0 = F.FILE;
const { H, FILES, wait, ok, note, done, dbFault, sess, menuOf, closeSheets } = F;
const FILE = FILE0;
const undoKeys = pg => pg.evaluate(() => new Promise(res => { const r = indexedDB.open('ironlog-undo'); r.onsuccess = () => { try { const q = r.result.transaction('kv').objectStore('kv').getAll(); q.onsuccess = () => { r.result.close(); res(q.result.map(v => (v && v.said) || '?')); }; } catch (e) { res('none: ' + e.message); } }; r.onerror = () => res('err'); }));
const ids = pg => pg.evaluate(() => window.__ironlog.state.sessions.map(s => s.id).join(' '));
const del = async (pg, id) => { await pg.evaluate(i => window.__ironlog.ACT.histDel({ dataset: { id: i } }), id); await wait(300); await pg.click('#modal [data-act="mOk"]'); await wait(700); };
(async () => {
  const P = await H.open(FILES.before, { clock: '2026-12-08T10:00:00', check: false, setup: async ctx => { await dbFault(ctx); } });
  const { browser } = P;
  let page = P.page;
  await page.evaluate(([list]) => {
    const L = window.__ironlog;
    localStorage.setItem(L.KEY + '.installLater', '1');
    localStorage.setItem(L.KEY + '.tipWake', '1');
    L.act(() => { L.state.settings.onboarded = true; L.state.settings.lastExport = '2026-12-07'; for (const x of list) L.state.sessions.push(x); });
    L.ui.tab = 'today'; L.render();
  }, [[sess('m1', '2026-11-20'), sess('m2', '2026-11-24'), sess('m3', '2026-12-01')]]);
  await wait(600);
  await page.close();
  page = (await H.tab(P, FILE)).page;
  await wait(900); await closeSheets(page);
  await del(page, 'm1');
  note('updated, m1 deleted:', JSON.stringify({ sessions: await ids(page), undo: await page.evaluate(() => window.__ironlog.undoNext()), steps: await undoKeys(page) }));
  await page.evaluate(() => localStorage.setItem('rc50.logdb', 'fail'));
  await page.close();
  page = (await H.tab(P, FILE)).page;
  await page.waitForFunction(() => !!window.__ironlog || !!document.getElementById('lost'), null, { timeout: 20000 }).catch(() => {});
  await wait(900);
  // A build that stops where its log cannot be reached shows one line over the page and starts no app: nothing to tap.
  if (!(await page.evaluate(() => !!window.__ironlog))) {
    const lost = await page.evaluate(() => { const el = document.getElementById('lost'); return el ? el.innerText.replace(/\s+/g, ' ').trim() : ''; });
    note('the visit whose log did not open shows only:', JSON.stringify({ lost, steps: await undoKeys(page) }));
    ok(/did not open/.test(lost), 'the visit whose log did not open says so over its page, and nothing can be tapped there', lost);
  } else {
    await closeSheets(page);
    note('the visit whose log did not open:', JSON.stringify({ menu: await menuOf(page), sessions: await ids(page), undo: await page.evaluate(() => window.__ironlog.undoNext()) }));
    await del(page, 'm2');
    note('m2 deleted there:', JSON.stringify({ sessions: await ids(page), steps: await undoKeys(page) }));
    await page.evaluate(() => window.__ironlog.ACT.undo()); await wait(500);
    await page.evaluate(() => window.__ironlog.ACT.undo()); await wait(800);
    note('Undo tapped twice there:', JSON.stringify({ sessions: await ids(page), steps: await undoKeys(page) }));
  }
  await page.evaluate(() => localStorage.removeItem('rc50.logdb'));
  await page.close();
  page = (await H.tab(P, FILE)).page;
  await wait(1200); await closeSheets(page);
  const nx = await page.evaluate(() => window.__ironlog.undoNext());
  note('reopened:', JSON.stringify({ sessions: await ids(page), undo: nx, steps: await undoKeys(page) }));
  ok(await ids(page) === 'm2 m3', 'reopened: the log is the one before that visit (m1 deleted)', await ids(page));
  ok(nx === 'Session deleted', 'Undo still offers taking back the delete of m1, made before that visit', nx);
  await page.evaluate(() => window.__ironlog.ACT.undo()); await wait(800);
  const said = await page.evaluate(() => { const t = document.getElementById('toast'); return t && !t.hidden ? t.innerText.replace(/\s+/g, ' ').trim() : ''; });
  note('Undo tapped:', JSON.stringify({ sessions: await ids(page), said }));
  ok((await ids(page)).split(' ').includes('m1'), 'and Undo brings m1 back', await ids(page));
  await done(browser);
})().catch(e => { console.log('FAIL script error', e); process.exit(1); });
