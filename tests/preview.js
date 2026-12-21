// The preview build (r24), served under the live app at /preview/ on the same
// site, in one browser with both installed. The live worker lets the preview
// load; each app keeps its own log, undo history, sign-in slot, caches and
// sync table; the same account signs in to both; signing out of the preview
// leaves the live app signed in; the preview offers no Delete my account;
// both open offline; a missing preview table is explained, not silent.
const fs = require('fs');
const os = require('os');
const path = require('path');
const { engine } = require('./h');
const { start, quietHibp } = require('./fake-supabase');
const fails = []; const ok = (c, m, x) => { if (!c) { fails.push(m); console.log('FAIL', m, x !== undefined ? JSON.stringify(x) : ''); } else console.log('ok  ', m); };
const wait = ms => new Promise(r => setTimeout(r, ms));
const ROOT = path.join(__dirname, '..');
require('./h').build();
require('./h').build(true);
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'ironlog-pv-'));
fs.cpSync(path.join(ROOT, 'dist'), tmp, { recursive: true });
fs.cpSync(path.join(ROOT, 'dist-preview'), path.join(tmp, 'preview'), { recursive: true });

(async () => {
  const fake = await start(tmp);
  for (const f of ['index.html', 'preview/index.html']) {
    const p = path.join(tmp, f); fs.writeFileSync(p, require('./h').cspFix(fs.readFileSync(p, 'utf8').replace(/"url":"https:\/\/[a-z0-9]+\.supabase\.co"/, `"url":"${fake.base}"`), fake.base));
  }
  const LIVE = fake.base + '/ironlog/', PV = LIVE + 'preview/';
  fake.addUser('v@example.com', 'pass word 1');
  const rowsOf = (map, email) => { const u = fake.users.get(email); return u ? [...map.values()].filter(r => r.user_id === u.id) : []; };
  const sessIn = rows => { const out = []; for (const r of rows) if (/\/s-\d/.test(r.path)) { try { for (const s of JSON.parse(r.data.json).sessions || []) out.push(s.id); } catch (e) { /* not a session chunk */ } } return out.sort(); };

  // Static files: the preview's own name, icons and scope.
  const man = (d) => JSON.parse(fs.readFileSync(path.join(tmp, d, 'manifest.webmanifest'), 'utf8'));
  ok(man('.').name === 'Ironlog' && man('preview').name === 'Ironlog Preview' && man('preview').short_name === 'Preview', 'the preview installs under its own name');
  ok(!fs.readFileSync(path.join(tmp, 'icons/icon-512.png')).equals(fs.readFileSync(path.join(tmp, 'preview/icons/icon-512.png'))), 'the preview has its own icon');
  const swLive = fs.readFileSync(path.join(tmp, 'sw.js'), 'utf8'), swPv = fs.readFileSync(path.join(tmp, 'preview/sw.js'), 'utf8');
  ok(/const CACHE="ironlog-/.test(swLive) && /const CACHE="ilpreview-/.test(swPv) && !/startsWith\("ironlog-"\)/.test(swPv), 'the two workers name and clear only their own caches');

  const browser = await engine.launch();
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
  await quietHibp(ctx);
  // Every promise rejection the page itself does not handle, kept across reloads in this tab.
  await ctx.addInitScript(() => { addEventListener('unhandledrejection', e => { try { const k = '__ilRej', a = JSON.parse(sessionStorage.getItem(k) || '[]'); a.push(location.pathname + ': ' + String(e.reason && e.reason.message || e.reason)); sessionStorage.setItem(k, JSON.stringify(a)); } catch (x) { /* storage off */ } }); });
  const page = await ctx.newPage();
  const errors = [];
  let offline = false;
  page.on('pageerror', e => { if (offline && require('./h').offlineLoad(e.message)) return; errors.push('page error: ' + e.message); });
  page.on('console', m => { if (m.type() === 'error' && !/Failed to load resource|status of 4\d\d/.test(m.text())) errors.push(`console: ${JSON.stringify(m.text())} at ${m.location().url || '?'}`); });
  const ev = (f, a) => page.evaluate(f, a);
  const ready = () => page.waitForFunction(() => window.__ironlog && window.__libs && window.__libs.chart, null, { timeout: 15000 });
  const synced = () => page.waitForFunction(() => { const c = window.__ironlog.cloudState(); return c.on && c.status === 'synced'; }, null, { timeout: 15000 }).then(() => true, () => false);
  const seed = (id) => ev((id) => { const L = window.__ironlog; L.state.settings.onboarded = true; const R = L.state.routines[0]; L.state.sessions.push({ id, date: '2026-09-25', dayIdx: 0, dayId: R.days[0].id, dayName: 'Chest', routineId: R.id, notes: '', ex: [{ exId: 'bench', sets: [{ w: 60, r: 8, rir: 2 }] }] }); L.invalidate(); L.saveNow(); L.render(); localStorage.setItem(L.KEY + '.installLater', '1'); localStorage.setItem(L.KEY + '.tipWake', '1'); }, id);
  const signIn = async () => {
    await ev(() => window.__ironlog.ACT.acctOpen({ dataset: { mode: 'signin' } })); await wait(100);
    await page.fill('#modal [data-abind="email"]', 'v@example.com'); await page.fill('#modal [data-abind="pw"]', 'pass word 1');
    await page.click('#modal [data-act="acctSubmit"]');
    await page.waitForFunction(() => { const m = window.__ironlog.ui.modal; return !m || !m.busy; }, null, { timeout: 10000 }); await wait(300);
  };
  const openData = () => ev(() => { const L = window.__ironlog; L.ui.tab = 'settings'; L.ui.folds['settings:data'] = true; L.render(); document.querySelectorAll('#view details').forEach(d => d.open = true); });

  // ---- The live app, installed, with a log, signed in.
  await page.goto(LIVE); await ready();
  await page.waitForFunction(() => !!navigator.serviceWorker.controller, null, { timeout: 15000 });
  ok(await ev(() => window.__ironlog.ENV === 'live' && window.__ironlog.KEY === 'ironlog.v1' && !document.documentElement.dataset.env), 'the live app runs as live, on its usual storage key');
  await seed('live-1');
  await signIn();
  ok(await synced() && sessIn(rowsOf(fake.rows, 'v@example.com')).includes('live-1'), 'live: signed in and the log is in the live table');
  const liveSaved = await ev(() => window.__ironlog.storedText());
  const liveAuth = await ev(() => localStorage.getItem('ironlog.auth'));
  ok(!!liveAuth, 'live: the sign-in is kept in its own slot');

  // ---- The preview, in the same browser, while the live worker is installed.
  await page.goto(PV); await ready(); await wait(500);
  ok(await ev(() => window.__ironlog.ENV === 'preview' && window.__ironlog.KEY === 'ironlog-preview.v1' && document.documentElement.dataset.env === 'preview' && document.title === 'Ironlog Preview'), 'the preview link opens the preview, not the live app its worker would have served');
  ok(await ev(() => !window.__ironlog.state.sessions.some(s => s.id === 'live-1') && !!document.getElementById('obPage')), 'the preview starts with its own empty log and its first-run pages');
  ok(await ev(() => !!document.querySelector('#obPage [data-act="previewCopy"]')), 'its first-run page offers Copy my log from Ironlog');
  ok(await ev(() => !window.__ironlog.acctUser()), 'the preview is not signed in by the live app\'s sign-in');
  await page.waitForFunction(() => navigator.serviceWorker.controller && /\/preview\/sw\.js$/.test(navigator.serviceWorker.controller.scriptURL), null, { timeout: 15000 }).catch(() => {});
  ok(await ev(() => !!navigator.serviceWorker.controller && /\/preview\/sw\.js$/.test(navigator.serviceWorker.controller.scriptURL)), 'the preview runs under its own worker');
  ok(await ev(() => { const t = document.querySelector('.tabs'); return parseFloat(getComputedStyle(t).borderTopWidth) >= 2 && /PREVIEW/.test(getComputedStyle(t, '::before').content); }), 'the preview carries a PREVIEW tag on the tab bar');
  await seed('pv-1');
  const kick = await ev(() => { const L = window.__ironlog; L.ui.tab = 'settings'; L.render(); const k = document.querySelector('#view .ph .kick'); return k ? k.textContent : ''; });
  const cfg = require('../scripts/config');
  ok(kick === `${cfg.PREVIEW_NAME} ${cfg.VERSION_LINE}`, 'Settings names the preview and its version and build (' + kick + ')');
  await ev(() => { const L = window.__ironlog; L.ui.tab = 'today'; L.render(); });
  await ev(() => { const L = window.__ironlog; L.snapshot(); L.state.sessions[0].notes = 'undo me'; L.saveNow(); });
  await wait(300);
  // The live log read from the preview's page as the live app stores it (logstore.ts liveStored, read only).
  const liveNow = () => ev(async () => JSON.stringify(await window.__ironlog.liveStored()));
  ok(await liveNow() === liveSaved, 'the live log in this browser is untouched by the preview');
  // From 2.85 a log is kept in a database of its own build's name, its write-ahead copy under its own key (logstore.ts).
  ok(await ev(async () => { const L = window.__ironlog; const own = L.logKept && L.logKept.db ? L.LOG_DB === 'ironlog-preview-log' && (await indexedDB.databases()).some(d => d.name === 'ironlog-preview-log') && /pv-1/.test(localStorage.getItem('ironlog-preview.v1.wal') || '') : /pv-1/.test(localStorage.getItem('ironlog-preview.v1') || ''); return own && /pv-1/.test(L.storedText() || ''); }), 'the preview saves under its own key');
  ok(await ev(async () => { if (!indexedDB.databases) return true; const d = (await indexedDB.databases()).map(x => x.name); return d.includes('ironlog-preview-undo'); }), 'the preview keeps its own undo history');

  // Same account, own table.
  await signIn();
  ok(await synced(), 'the preview signs in with the same account');
  ok(sessIn(rowsOf(fake.rowsPreview, 'v@example.com')).includes('pv-1') && !sessIn(rowsOf(fake.rowsPreview, 'v@example.com')).includes('live-1'), 'the preview syncs to its own table, and does not pull the live log');
  ok(!sessIn(rowsOf(fake.rows, 'v@example.com')).includes('pv-1'), 'nothing from the preview reaches the live table');
  ok(await ev(() => localStorage.getItem('ironlog.auth')) === liveAuth && !!(await ev(() => localStorage.getItem('ironlog-preview.auth'))), 'the preview signs in through its own slot; the live slot is unchanged');
  // r29 (V): Copy my log from Ironlog. With no live copy on this phone (an
  // iPhone keeps the home-screen apps' storage apart) it reads the account's
  // live rows, read-only; the live table is not written.
  const liveRowsBefore = JSON.stringify(rowsOf(fake.rows, 'v@example.com').map(r => [r.path, r.data]));
  // No live copy on this phone: the live app's log, its write-ahead copy and its database taken away, and put back after.
  const stash = await liveNow();
  await ev(() => new Promise(res => { localStorage.removeItem('ironlog.v1'); localStorage.removeItem('ironlog.v1.wal'); const r = indexedDB.deleteDatabase('ironlog-log'); r.onsuccess = r.onerror = r.onblocked = () => res(); }));
  await openData();
  ok(await ev(() => !!document.querySelector('#view [data-act="previewCopy"]')), 'Settings > Your data in the preview offers Copy my log from Ironlog');
  // 2.94 (V's item 84): the button says what it does; "Copy My Log In" read like signing in.
  ok(await ev(() => document.querySelector('#view [data-act="previewCopy"]').textContent.trim() === 'Copy My Log from the App'), 'its button says Copy My Log from the App, not Copy My Log In', await ev(() => document.querySelector('#view [data-act="previewCopy"]').textContent));
  await ev(() => window.__ironlog.ACT.previewCopy()); await page.waitForFunction(() => { const m = window.__ironlog.ui.modal; return m && m.kind === 'confirm'; }, null, { timeout: 10000 });
  ok(await ev(() => /Replace the preview log/.test(document.getElementById('modal').innerText) && /1 session/.test(document.getElementById('modal').innerText)), 'with a preview log already there it asks first, naming what Ironlog has');
  await page.click('#modal [data-act="mOk"]'); await wait(400);
  ok(await ev(() => { const L = window.__ironlog; return L.state.sessions.some(s => s.id === 'live-1') && !L.state.sessions.some(s => s.id === 'pv-1'); }), 'from the account: the preview now has the real log');
  await page.evaluate(v => localStorage.setItem('ironlog.v1', v), stash);
  await ev(() => window.__ironlog.flush()); await wait(500);
  ok(await synced() && sessIn(rowsOf(fake.rowsPreview, 'v@example.com')).includes('live-1'), 'the copy syncs to the preview table', { pv: sessIn(rowsOf(fake.rowsPreview, 'v@example.com')), cs: await ev(() => window.__ironlog.cloudState()) });
  ok(JSON.stringify(rowsOf(fake.rows, 'v@example.com').map(r => [r.path, r.data])) === liveRowsBefore && await liveNow() === stash, 'the live table and the live log on the phone are unchanged');
  await ev(() => { const L = window.__ironlog; L.ui.tab = 'dash'; L.ui.folds['dash:volume'] = true; L.render(); });
  ok(await ev(() => !!document.getElementById('chRadar') && !/Nothing logged yet/.test(document.querySelector('#view [data-mkey="volume"]').innerText)), 'and the radar draws from it');
  await ev(() => window.__ironlog.ACT.undo()); await wait(400);
  ok(await ev(() => window.__ironlog.state.sessions.some(s => s.id === 'pv-1')), 'Undo puts the preview\'s own log back');
  await openData();
  ok(await ev(() => !!document.querySelector('#acctPanel [data-act="acctSignOut"]') && !document.querySelector('[data-act="acctDelete"]')), 'the preview has Sign Out but no Delete My Account');
  await page.click('#acctPanel [data-act="acctSignOut"]'); await wait(100);
  await page.click('#modal [data-act="mOk"]'); await wait(800);
  ok(await ev(() => !window.__ironlog.cloudState().on) && await ev(() => localStorage.getItem('ironlog.auth')) === liveAuth, 'signing out of the preview leaves the live app signed in');
  const cacheKeys = await ev(() => caches.keys());
  ok(cacheKeys.some(k => k.startsWith('ironlog-')) && cacheKeys.some(k => k.startsWith('ilpreview-')), 'both apps keep their offline copies side by side (' + cacheKeys.join(', ') + ')');

  // ---- Back to the live app: its log, sign-in and sync as before.
  await page.goto(LIVE); await ready(); await wait(300);
  ok(await ev(() => window.__ironlog.ENV === 'live' && window.__ironlog.state.sessions.some(s => s.id === 'live-1') && !window.__ironlog.state.sessions.some(s => s.id === 'pv-1')), 'the live app shows its own log after the preview was used');
  ok(await synced() && await ev(() => !!window.__ironlog.acctUser()), 'the live app is still signed in and syncing');
  ok((await ev(() => caches.keys())).some(k => k.startsWith('ilpreview-')), 'opening the live app does not remove the preview\'s offline copy');

  // ---- Both open offline.
  await ctx.setOffline(true); offline = true;
  await page.goto(PV); await ready().catch(() => {});
  ok(await ev(() => window.__ironlog && window.__ironlog.ENV === 'preview').catch(() => false), 'the preview opens offline');
  await page.goto(LIVE); await ready().catch(() => {});
  ok(await ev(() => window.__ironlog && window.__ironlog.ENV === 'live').catch(() => false), 'the live app opens offline');
  await ctx.setOffline(false); offline = false;

  // ---- The preview table not created yet: a plain message, and the phone keeps the log.
  fake.previewTable(false);
  const ctx2 = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, serviceWorkers: 'block' });
  await quietHibp(ctx2);
  const p2 = await ctx2.newPage();
  await p2.goto(PV); await p2.waitForFunction(() => window.__ironlog && window.__libs && window.__libs.chart, null, { timeout: 15000 });
  await p2.evaluate(() => { const L = window.__ironlog; L.state.settings.onboarded = true; L.saveNow(); L.render(); L.ACT.acctOpen({ dataset: { mode: 'signin' } }); });
  await wait(100);
  await p2.fill('#modal [data-abind="email"]', 'v@example.com'); await p2.fill('#modal [data-abind="pw"]', 'pass word 1');
  await p2.click('#modal [data-act="acctSubmit"]'); await wait(1500);
  const msg = await p2.evaluate(() => { const c = window.__ironlog.cloudState(); return String(c.err || '') + ' ' + document.body.innerText; });
  ok(/The preview's account table is not set up yet/.test(msg), 'without the preview table, the preview says its account table is not set up yet', msg.slice(0, 300));
  await ctx2.close();

  // Signed out, with the live log on this phone (Android, or one browser): it copies from the phone.
  fake.previewTable(true);
  const ctx3 = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, serviceWorkers: 'block' });
  const p3 = await ctx3.newPage();
  await p3.goto(LIVE); await p3.waitForFunction(() => window.__ironlog && window.__libs && window.__libs.chart, null, { timeout: 15000 });
  await p3.evaluate(() => { const L = window.__ironlog; L.state.settings.onboarded = true; L.makeDemo(); L.state.sessions.forEach(s => { delete s.demo; }); L.saveNow(); });
  const n3 = await p3.evaluate(() => window.__ironlog.state.sessions.length);
  await p3.goto(PV); await p3.waitForFunction(() => window.__ironlog && window.__libs && window.__libs.chart, null, { timeout: 15000 }); await wait(300);
  // The copy reads the live log from the phone's database: waited for until it is said done, not for a fixed time (WebKit on GitHub once took longer than 800 ms).
  await p3.click('#obPage [data-act="previewCopy"]');
  await p3.waitForFunction(() => !/Looking for your/.test(document.getElementById('toast').textContent || ''), null, { timeout: 10000 }).catch(() => {});
  await wait(300);
  const c3 = await p3.evaluate(() => ({ n: window.__ironlog.state.sessions.length, ob: !!document.getElementById('obPage'), toast: document.getElementById('toast').textContent }));
  ok(c3.n === n3 && !c3.ob && /Ironlog is unchanged/.test(c3.toast), 'signed out, it copies the live log kept on this phone, and the first-run pages end', { c3, n3 });
  await ctx3.close();

  /* The same with the live app's last writes still in its write-ahead copy alone (the app closed before its database took
     them): the preview reads the live log as the live app's own start does, the database with that copy on top. */
  const ctxW = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, serviceWorkers: 'block' });
  const pW = await ctxW.newPage();
  await pW.goto(LIVE); await pW.waitForFunction(() => window.__ironlog && window.__libs && window.__libs.chart, null, { timeout: 15000 });
  await pW.evaluate(() => { const L = window.__ironlog; L.state.settings.onboarded = true; L.makeDemo(); L.state.sessions.forEach(s => { delete s.demo; }); L.saveNow(); });
  await wait(800);
  const nW = await pW.evaluate(() => window.__ironlog.state.sessions.length);
  // The live database's documents taken out, its write-ahead copy kept: what a write cut short by the app closing leaves.
  const left = await pW.evaluate(() => new Promise(res => { const r = indexedDB.open('ironlog-log'); r.onsuccess = () => { const tx = r.result.transaction('docs', 'readwrite'); tx.objectStore('docs').clear(); tx.oncomplete = () => { r.result.close(); res(localStorage.getItem('ironlog.v1.wal') != null); }; }; r.onerror = () => res(false); }));
  await pW.goto(PV); await pW.waitForFunction(() => window.__ironlog && window.__libs && window.__libs.chart, null, { timeout: 15000 }); await wait(300);
  await pW.click('#obPage [data-act="previewCopy"]');
  await pW.waitForFunction(() => !/Looking for your/.test(document.getElementById('toast').textContent || ''), null, { timeout: 10000 }).catch(() => {});
  await wait(300);
  const cW = await pW.evaluate(() => ({ n: window.__ironlog.state.sessions.length, ob: !!document.getElementById('obPage'), toast: document.getElementById('toast').textContent }));
  ok(left && cW.n === nW && !cW.ob, 'with the live app\'s last writes in its write-ahead copy alone, the preview copies them too', { left, cW, nW });
  await ctxW.close();

  // Signed out keeping a copy, Copy my log in replaces the preview's log; signing back in then deletes nothing from the
  // preview's table (r55, the second review: the restored log was merged against the sync notes kept with the old copy,
  // so the sessions it did not hold were deleted, as a restored backup's were).
  fake.addUser('w@example.com', 'pass word 1');
  const ctx4 = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, serviceWorkers: 'block' });
  await quietHibp(ctx4);
  const p4 = await ctx4.newPage();
  const ready4 = () => p4.waitForFunction(() => window.__ironlog && window.__libs && window.__libs.chart, null, { timeout: 15000 });
  await p4.goto(LIVE); await ready4();
  await p4.evaluate(() => { const L = window.__ironlog; L.state.settings.onboarded = true; L.state.sessions.push({ id: 'lv1', date: '2026-09-20', dayIdx: 0, dayId: null, dayName: 'Live day', routineId: '', free: true, notes: '', ex: [{ exId: 'bench', sets: [{ w: 100, r: 5, rir: 2, warm: false, drop: false }] }] }); L.state = L.normalize(L.state); L.saveNow(); });
  await p4.goto(PV); await ready4(); await wait(300);
  await p4.evaluate(() => { const L = window.__ironlog; L.state.settings.onboarded = true; for (const id of ['pv1', 'pv2']) L.state.sessions.push({ id, date: '2026-09-2' + id.slice(2), dayIdx: 0, dayId: null, dayName: 'Preview day', routineId: '', free: true, notes: '', ex: [{ exId: 'bench', sets: [{ w: 100, r: 5, rir: 2, warm: false, drop: false }] }] }); L.state = L.normalize(L.state); L.saveNow(); L.render(); });
  const signIn4 = async () => {
    await p4.evaluate(() => window.__ironlog.ACT.acctOpen({ dataset: { mode: 'signin' } })); await wait(100);
    await p4.fill('#modal [data-abind="email"]', 'w@example.com'); await p4.fill('#modal [data-abind="pw"]', 'pass word 1');
    await p4.click('#modal [data-act="acctSubmit"]');
    await p4.waitForFunction(() => { const m = window.__ironlog.ui.modal; return !m || !m.busy; }, null, { timeout: 10000 });
    await p4.waitForFunction(() => { const c = window.__ironlog.cloudState(); return c.on && c.status === 'synced'; }, null, { timeout: 15000 }).catch(() => {}); await wait(1200);
  };
  await signIn4();
  const pvBefore = sessIn(rowsOf(fake.rowsPreview, 'w@example.com')).sort().join();
  await p4.evaluate(() => window.__ironlog.ACT.acctSignOut()); await wait(300);
  await p4.evaluate(() => { const b = [...document.querySelectorAll('#modal button')].find(x => /keep a copy/i.test(x.innerText)); b.click(); }); await wait(1500);
  await p4.evaluate(() => window.__ironlog.ACT.previewCopy()); await p4.waitForFunction(() => { const m = window.__ironlog.ui.modal; return m && m.kind === 'confirm'; }, null, { timeout: 10000 });
  await p4.click('#modal [data-act="mOk"]'); await wait(800);
  const copied = await p4.evaluate(() => window.__ironlog.state.sessions.map(x => x.id).sort().join());
  await signIn4();
  await p4.evaluate(() => window.__ironlog.flush()); await wait(1200);
  const pvAfter = sessIn(rowsOf(fake.rowsPreview, 'w@example.com')).sort().join();
  ok(pvBefore === 'pv1,pv2' && copied === 'lv1' && pvAfter === 'lv1,pv1,pv2', 'the preview signed out keeping a copy, Copy My Log In, then signed back in: the preview\'s table keeps its sessions beside the copied log (r55 before the second review deleted them)', { pvBefore, copied, pvAfter });
  await ctx4.close();

  ok(!errors.length, 'no page errors (' + errors.join(' | ') + ')');
  // What tests/h.js offlineLoad leaves out rests on the page itself seeing no rejection; this holds it to that.
  const rej = await page.evaluate(() => JSON.parse(sessionStorage.getItem('__ilRej') || '[]'));
  ok(!rej.length, 'no promise rejection went unhandled in the page, offline or not', rej);
  await browser.close(); await fake.close();
  console.log(fails.length ? `${fails.length} FAILED` : 'ALL PASS');
  process.exit(fails.length ? 1 : 0);
})().catch(e => { console.log('FAIL crash', e); process.exit(1); });
