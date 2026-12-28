// RC51: what a visit whose log did not open leaves on the phone for the visit after it.
// The lifter updated from 2.83 in the middle of a workout (so the old one-text save, kept a week, holds that workout
// with its first set); ticked two more sets on the update. One start, the log's database does not open: the app shows
// the old copy (the workout with one set) and says the log did not open. There the lifter taps Edit on a past session
// (which sets the open workout aside, park.ts), then Cancel Edit. Closed and reopened, the log opens: the workout with
// its three sets. The lifter finishes it. Expected: History holds the session with three sets and nothing of the
// visit that did not open comes back.
//   node tests/repro/away_park.js <page|-> [finish2: also finish what comes back]
const path = require('path');
const F = require('./fault.js');
// The page under test: the one given, or the repo's (fault.js FILE).
const FILE0 = F.FILE;
const { H, FILES, wait, ok, note, done, dbFault, sess, menuOf, closeSheets } = F;
const FILE = FILE0;
const MORE = process.argv[3] || 'finish2';
const tickedOf = pg => pg.evaluate(() => { const d = window.__ironlog.state.draft; return d ? { id: d.id, editing: d.editingId || null, ticked: d.ex[0].sets.map((x, i) => (x.done ? i + 1 : 0)).filter(Boolean) } : null; });
const lsKeys = pg => pg.evaluate(() => { const o = {}; for (let i = 0; i < localStorage.length; i++) { const k = localStorage.key(i); o[k] = (localStorage.getItem(k) || '').length; } return o; });
const undoKeys = pg => pg.evaluate(() => new Promise(res => { const r = indexedDB.open('ironlog-undo'); r.onsuccess = () => { try { const q = r.result.transaction('kv').objectStore('kv').getAllKeys(); q.onsuccess = () => { r.result.close(); res(q.result.map(String).sort()); }; } catch (e) { res('none: ' + e.message); } }; r.onerror = () => res('err'); }));
const histOf = pg => pg.evaluate(() => window.__ironlog.state.sessions.filter(s => !/^m\d$/.test(s.id)).map(s => ({ id: s.id, sets: s.ex.reduce((a, b) => a + b.sets.filter(x => x.done !== false).length, 0) })));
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
  await wait(500);
  const tick = async (pg, i) => {
    await pg.fill(`#view input[data-f="w"][data-b="0"][data-s="${i}"]`, '100');
    await pg.fill(`#view input[data-f="r"][data-b="0"][data-s="${i}"]`, '8');
    await pg.click(`#view [data-act="sDone"][data-b="0"][data-s="${i}"]`);
    await wait(700);
    await closeSheets(pg);
  };
  // On 2.83: the workout started, its first set ticked.
  await page.click('#tabs [data-tab="today"]'); await wait(200);
  await page.click('#view .hero [data-act="startSession"]:not([data-light])'); await wait(300);
  await closeSheets(page);
  await tick(page, 0);
  await wait(800);
  await page.close();
  // The update, mid-workout: two more sets ticked.
  page = (await H.tab(P, FILE)).page;
  await wait(900);
  await closeSheets(page);
  await page.evaluate(() => { const L = window.__ironlog; L.ui.tab = 'today'; L.render(); });
  await wait(300);
  await tick(page, 1); await tick(page, 2);
  await wait(1200);
  const D = await tickedOf(page);
  ok(!!D && JSON.stringify(D.ticked) === '[1,2,3]' && await page.evaluate(() => !!window.__ironlog.logKept.db && localStorage.getItem(window.__ironlog.KEY) != null), '(setup) updated mid-workout: three sets ticked, the log in the database, the old save (one set) kept beside it', D);
  const ls0 = await lsKeys(page), u0 = await undoKeys(page);
  // The start whose database does not open.
  await page.evaluate(() => localStorage.setItem('rc50.logdb', 'fail'));
  await page.close();
  page = (await H.tab(P, FILE)).page;
  await page.waitForFunction(() => !!window.__ironlog || !!document.getElementById('lost'), null, { timeout: 20000 }).catch(() => {});
  await wait(900);
  // A build that stops where its log cannot be reached shows one line over the page and starts no app: nothing to tap.
  if (!(await page.evaluate(() => !!window.__ironlog))) {
    const lost = await page.evaluate(() => { const el = document.getElementById('lost'); return el ? el.innerText.replace(/\s+/g, ' ').trim() : ''; });
    note('the visit whose log did not open shows only:', JSON.stringify(lost));
    ok(/did not open/.test(lost), 'the visit whose log did not open says so over its page, and nothing can be tapped there', lost);
  } else {
  await closeSheets(page);
  note('the visit whose log did not open:', JSON.stringify({ menu: await menuOf(page), workout: await tickedOf(page) }));
  // History > m1 > Edit: the open workout is set aside; then Cancel Edit.
  await page.click('#tabs [data-tab="history"]').catch(() => {}); await wait(400);
  const viaTap = await page.click('#view [data-act="histEdit"][data-id="m1"]', { timeout: 3000 }).then(() => true, () => false);
  if (!viaTap) await page.evaluate(() => window.__ironlog.ACT.histEdit({ dataset: { id: 'm1' } }));
  await wait(600);
  note('Edit tapped on m1' + (viaTap ? '' : ' (by its action)') + ':', JSON.stringify({ open: await tickedOf(page), parked: await page.evaluate(() => { const t = localStorage.getItem(window.__ironlog.KEY + '.parked'); return t ? JSON.parse(t).draft.ex[0].sets.filter(x => x.done).length + ' set(s) ticked, id ' + JSON.parse(t).draft.id : null; }) }));
  await page.evaluate(() => window.__ironlog.ACT.discard());
  await wait(600);
  await closeSheets(page);
  note('Cancel Edit:', JSON.stringify({ open: await tickedOf(page) }));
  }
  const ls1 = await lsKeys(page), u1 = await undoKeys(page);
  const changed = Object.keys({ ...ls0, ...ls1 }).filter(k => ls0[k] !== ls1[k] && k !== 'rc50.logdb');
  note('localStorage keys the visit wrote or removed:', JSON.stringify(changed));
  note('Undo steps stored before and after the visit:', JSON.stringify({ before: u0, after: u1 }));
  await page.evaluate(() => localStorage.removeItem('rc50.logdb'));
  await page.close();
  // Closed and reopened: the log opens.
  page = (await H.tab(P, FILE)).page;
  await wait(1200);
  await closeSheets(page);
  const R = await tickedOf(page);
  note('reopened:', JSON.stringify({ workout: R, parked: await page.evaluate(() => localStorage.getItem(window.__ironlog.KEY + '.parked') != null), menu: await menuOf(page) }));
  ok(!!R && JSON.stringify(R.ticked) === '[1,2,3]', 'reopened: the workout holds its three sets', R);
  // The lifter finishes the workout.
  await page.evaluate(() => { const L = window.__ironlog; L.ui.tab = 'today'; L.render(); });
  await wait(300);
  await page.click('#view [data-act="finish"]').catch(() => {});
  await wait(500);
  await closeSheets(page);
  await wait(1200);
  const h1 = await histOf(page), o1 = await tickedOf(page);
  const said1 = await page.evaluate(() => { const t = document.getElementById('toast'); return t && !t.hidden ? t.innerText.replace(/\s+/g, ' ').trim() : ''; });
  note('finished:', JSON.stringify({ history: h1, open: o1, said: said1 }));
  ok(JSON.stringify(h1.map(x => x.sets)) === '[3]', 'History holds the session with its three sets', h1);
  ok(o1 === null, 'and no workout of the visit that did not open comes back open', o1);
  if (o1 && MORE === 'finish2') {
    await page.evaluate(() => { const L = window.__ironlog; if (L.ui.modal) L.ACT.mClose(); L.ui.tab = 'today'; L.render(); });
    await wait(300);
    // Today's card offers the workout back: Resume, then Finish.
    const resumed = await page.click('#view [data-act="wkResume"]', { timeout: 3000 }).then(() => true, () => false);
    await wait(500);
    await closeSheets(page);
    const clicked = await page.click('#view [data-act="finish"]', { timeout: 3000 }).then(() => (resumed ? 'Resume, then Finish' : 'Finish'), e => 'no finish button: ' + e.message.split('\n')[0]);
    await wait(500);
    const sheets = [];
    for (let k = 0; k < 6; k++) {
      const m = await page.evaluate(() => { const u = window.__ironlog.ui.modal; return u ? { kind: u.kind, title: u.title || '', ok: (document.querySelector('#modal [data-act="mOk"]') || {}).innerText || '' } : null; });
      if (!m) break;
      sheets.push(m);
      if (m.kind === 'confirm') await page.click('#modal [data-act="mOk"]'); else if (m.kind === 'finish') await page.click('#modal [data-act="finSave"]'); else await page.evaluate(() => window.__ironlog.ACT.mClose());
      await wait(400);
    }
    note('the second Finish:', JSON.stringify({ clicked, sheets, tab: await page.evaluate(() => window.__ironlog.ui.tab) }));
    await wait(1200);
    const h2 = await histOf(page);
    note('the lifter finishes the workout that came back:', JSON.stringify({ history: h2, open: await tickedOf(page) }));
    ok(JSON.stringify(h2.map(x => x.sets)) === '[3]', 'History\'s session still holds its three sets', h2);
  }
  await page.reload(); await wait(900);
  note('after a reload:', JSON.stringify({ history: await histOf(page), open: await tickedOf(page) }));
  await done(browser);
})().catch(e => { console.log('FAIL script error', e); process.exit(1); });
