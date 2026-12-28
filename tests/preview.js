// The preview build (r24) at an address of its own (2.95.4, NEW-389), in one browser with the live app: it can read
// nothing the live app keeps on the phone (until then the two shared one site, so an unmerged pull request's code could
// read the live app's sign-in and log), and with accounts of its own (2.95.5): the live account does not open it, and it
// asks the live project for nothing. Each app keeps its own log, undo history, sign-in slot and caches; a backup from the
// live app restores into it; signing out of it leaves the live app signed in; it offers no Delete my account and copies
// a report as text; both open offline; its missing tables are explained, not silent.
// Where the preview was, a phone that still has it gets the page that says where it went, and its worker goes.
const fs = require('fs');
const os = require('os');
const path = require('path');
const { engine } = require('./h');
const { start, quietHibp } = require('./fake-supabase');
const fails = []; const ok = (c, m, x) => { if (!c) { fails.push(m); console.log('FAIL', m, x !== undefined ? JSON.stringify(x) : ''); } else console.log('ok  ', m); };
const cfg = require('../scripts/config');
const wait = ms => new Promise(r => setTimeout(r, ms));
const ROOT = path.join(__dirname, '..');
require('./h').build();
require('./h').build(true);
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'ironlog-pv-')), tmpPv = fs.mkdtempSync(path.join(os.tmpdir(), 'ironlog-pv2-'));
fs.cpSync(path.join(ROOT, 'dist'), tmp, { recursive: true });
fs.cpSync(path.join(ROOT, 'dist-preview'), tmpPv, { recursive: true });
/** The preview's own site: another origin than the live app's, its files under its repository's name, as GitHub serves them. */
const pvSite = () => new Promise(res => {
  const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.woff2': 'font/woff2', '.png': 'image/png', '.webmanifest': 'application/manifest+json' };
  const server = require('http').createServer((req, r) => {
    const at = decodeURIComponent(req.url.split('?')[0]).replace(/^\/ironlog-preview\//, ''), f = path.join(tmpPv, at || 'index.html');
    if (!f.startsWith(tmpPv) || !fs.existsSync(f)) { r.writeHead(404); r.end(); return; }
    r.writeHead(200, { 'Content-Type': TYPES[path.extname(f)] || 'application/octet-stream' }); r.end(fs.readFileSync(f));
  });
  server.listen(0, '127.0.0.1', () => res({ base: `http://localhost:${server.address().port}`, close: () => server.close() }));
});

(async () => {
  const fake = await start(tmp);
  const own = await pvSite();
  // Two projects: the live app's, and the preview's own, whose tables sit in its `preview` schema (rowsPreview here).
  const pvCloud = await start(tmpPv);
  for (const [p, at] of [[path.join(tmp, 'index.html'), fake.base], [path.join(tmpPv, 'index.html'), pvCloud.base]]) {
    fs.writeFileSync(p, require('./h').cspFix(fs.readFileSync(p, 'utf8').replace(/"url":"https:\/\/[a-z0-9]+\.supabase\.co"/, `"url":"${at}"`), at));
  }
  const LIVE = fake.base + '/ironlog/', PV = own.base + '/ironlog-preview/';
  fake.addUser('v@example.com', 'pass word 1');
  const PVU = 'test@example.com'; pvCloud.addUser(PVU, 'pass word 2');
  const rowsOf = (map, email) => { const pv = map === pvCloud.rowsPreview, u = (pv ? pvCloud : fake).users.get(email); return u ? (pv ? pvCloud.saved(true) : fake.saved()).filter(r => r.user_id === u.id) : []; };
  const sessIn = rows => { const out = []; for (const r of rows) if (/\/s-\d/.test(r.path)) { try { for (const s of JSON.parse(r.data.json).sessions || []) out.push(s.id); } catch (e) { /* not a session chunk */ } } return out.sort(); };

  // Static files: the preview's own name, icons and scope.
  const man = (d) => JSON.parse(fs.readFileSync(path.join(d, 'manifest.webmanifest'), 'utf8'));
  ok(man(tmp).name === 'Ironlog' && man(tmpPv).name === 'Ironlog Preview' && man(tmpPv).short_name === 'Preview', 'the preview installs under its own name');
  ok(!fs.readFileSync(path.join(tmp, 'icons/icon-512.png')).equals(fs.readFileSync(path.join(tmpPv, 'icons/icon-512.png'))), 'the preview has its own icon');
  const swLive = fs.readFileSync(path.join(tmp, 'sw.js'), 'utf8'), swPv = fs.readFileSync(path.join(tmpPv, 'sw.js'), 'utf8');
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
  const seed = (id) => ev((id) => { const L = window.__ironlog; L.state.settings.onboarded = true; const R = L.state.routines[0]; L.state.sessions.push({ id, date: '2026-09-25', dayIdx: 0, dayId: R.days[0].id, dayName: 'Chest', routineId: R.id, notes: '', ex: [{ exId: 'bench', sets: [{ w: 60, r: 8, rir: 2 }] }] }); L.state = L.normalize(L.state); L.invalidate(); L.saveNow(); L.render(); localStorage.setItem(L.KEY + '.installLater', '1'); localStorage.setItem(L.KEY + '.tipWake', '1'); }, id);
  const signIn = async (email = 'v@example.com', pw = 'pass word 1') => {
    await ev(() => window.__ironlog.ACT.acctOpen({ dataset: { mode: 'signin' } })); await wait(100);
    await page.fill('#modal [data-abind="email"]', email); await page.fill('#modal [data-abind="pw"]', pw);
    await page.click('#modal [data-act="acctSubmit"]');
    await page.waitForFunction(() => { const m = window.__ironlog.ui.modal; return !m || !m.busy; }, null, { timeout: 10000 }); await wait(300);
  };
  // 3.0: Settings is seven pages; "Your Data" has the way to restore a file, "More" the privacy line.
  const openSet = g => ev(g => { const L = window.__ironlog; L.ui.tab = 'settings'; L.ui.pages = []; L.render(); L.ACT.setOpen({ dataset: { g } }); }, g);
  const openData = () => openSet('data');
  const allSettings = async () => { let t = ''; for (const g of ['you', 'gym', 'workout', 'look', 'data', 'help', 'more']) { await openSet(g); t += await ev(g => { const e = document.querySelector(`#setPage[data-g="${g}"]`); return e ? `\n[${g}] ${e.innerHTML}` : ''; }, g); } return t; };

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
  // The live app's storage from the preview's page: nothing of it, whatever the preview's code asks for (NEW-389).
  const read = await ev(async () => ({
    keys: Object.keys(localStorage).filter(k => !/^ironlog-preview/.test(k)),
    dbs: indexedDB.databases ? (await indexedDB.databases()).map(d => d.name).filter(n => !/^ironlog-preview-/.test(n)) : [],
    caches: (await caches.keys()).filter(k => !/^ilpreview-/.test(k)),
    auth: localStorage.getItem('ironlog.auth')
  }));
  ok(!read.auth && !read.dbs.length && !read.caches.length && !read.keys.some(k => /^ironlog\./.test(k)), 'the preview can read nothing the live app keeps in this browser: not its sign-in, its log or its offline copy', read);
  ok(await ev(() => !window.__ironlog.acctUser()), 'the preview is not signed in by the live app\'s sign-in');
  await page.waitForFunction(() => navigator.serviceWorker.controller && /\/ironlog-preview\/sw\.js$/.test(navigator.serviceWorker.controller.scriptURL), null, { timeout: 15000 }).catch(() => {});
  ok(await ev(() => !!navigator.serviceWorker.controller && /\/ironlog-preview\/sw\.js$/.test(navigator.serviceWorker.controller.scriptURL)), 'the preview runs under its own worker');
  ok(await ev(() => { const t = document.querySelector('.tabs'); return parseFloat(getComputedStyle(t).borderTopWidth) >= 2 && /PREVIEW/.test(getComputedStyle(t, '::before').content); }), 'the preview carries a PREVIEW tag on the tab bar');
  await seed('pv-1');
  const kick = await ev(() => { const L = window.__ironlog; L.ui.tab = 'settings'; L.render(); const k = document.querySelector('#view .ph .kick'); return k ? k.textContent : ''; });
  ok(kick === `${cfg.PREVIEW_NAME} ${cfg.VERSION_LINE}`, 'Settings names the preview and its version and build (' + kick + ')');
  await ev(() => { const L = window.__ironlog; L.ui.tab = 'today'; L.render(); });
  await ev(() => { const L = window.__ironlog; L.snapshot(); L.state.sessions[0].notes = 'undo me'; L.saveNow(); });
  await wait(300);
  // From 2.85 a log is kept in a database of its own build's name, its write-ahead copy under its own key (logstore.ts).
  ok(await ev(async () => { const L = window.__ironlog; const own = L.logKept && L.logKept.db ? L.LOG_DB === 'ironlog-preview-log' && (await indexedDB.databases()).some(d => d.name === 'ironlog-preview-log') && /pv-1/.test(localStorage.getItem('ironlog-preview.v1.wal') || '') : /pv-1/.test(localStorage.getItem('ironlog-preview.v1') || ''); return own && /pv-1/.test(L.storedText() || ''); }), 'the preview saves under its own key');
  ok(await ev(async () => { if (!indexedDB.databases) return true; const d = (await indexedDB.databases()).map(x => x.name); return d.includes('ironlog-preview-undo'); }), 'the preview keeps its own undo history');

  // Same account, own table.
  await ev(() => window.__ironlog.ACT.acctOpen({ dataset: { mode: 'signup' } })); await wait(100);
  const asksUp = await ev(() => { const e = document.getElementById('testAcct'); return e ? e.innerText : ''; });
  await ev(() => window.__ironlog.ACT.acctOpen({ dataset: { mode: 'signin' } })); await wait(100);
  const asks = await ev(() => { const e = document.getElementById('testAcct'); return e ? e.innerText : ''; });
  ok(asks === "Test version. It has accounts of its own. Yours in Ironlog isn't one of them." && asksUp === asks, 'its sign-in and its new account say its accounts are its own', { asks, asksUp });
  await ev(() => window.__ironlog.ACT.mClose()); await wait(200);
  const liveAsked = fake.log.length;
  await signIn();
  const no = await ev(() => { const m = window.__ironlog.ui.modal; return { kind: m && m.kind, err: m && m.err, on: window.__ironlog.cloudState().on }; });
  ok(no.kind === 'account' && /Wrong email or password/.test(no.err || '') && !no.on, 'the live app\'s account does not open the preview', no);
  await ev(() => window.__ironlog.ACT.mClose()); await wait(200);
  await signIn(PVU, 'pass word 2');
  ok(await synced(), 'an account of the preview\'s own signs in');
  ok(sessIn(rowsOf(pvCloud.rowsPreview, PVU)).includes('pv-1') && !sessIn(rowsOf(pvCloud.rowsPreview, PVU)).includes('live-1'), 'the preview syncs to its own project, and does not pull the live log');
  ok(pvCloud.rows.size === 0, 'its tables are the ones in its own schema, not the ones the tests use', pvCloud.rows.size);
  ok(fake.log.length === liveAsked && !sessIn(rowsOf(fake.rows, 'v@example.com')).includes('pv-1'), 'the preview asks the live project for nothing, signed in or not', fake.log.slice(liveAsked));
  ok(!!(await ev(() => localStorage.getItem('ironlog-preview.auth'))) && !(await ev(() => localStorage.getItem('ironlog.auth'))), 'the preview signs in through its own slot');
  ok(await ev(() => !window.ironlogFeedback), 'a report made in the preview is copied as text: its project has no inbox V reads');
  // To try it on a real log: a backup from the live app, restored here (2.95.4, item 84; until then a button copied the
  // live app's log from the phone they shared, or read the account's live rows).
  const liveRowsBefore = JSON.stringify(rowsOf(fake.rows, 'v@example.com').map(r => [r.path, r.data]));
  const set = await allSettings();
  ok((set.match(/\n\[\w+\] /g) || []).length === 7 && /A test version, on a test server/.test(set) && /Never type your Ironlog password here/.test(set) && !/encrypted backups|Only you and the app/i.test(set), 'its privacy note says it is a test server, and makes none of the live app\'s promises');
  await openData();
  ok(await ev(() => { const e = document.getElementById('testVersion'); return !!e && /tap Back Up to a File in Ironlog, then restore that file below/.test(e.innerText) && !!document.getElementById('importFile'); }), 'Settings > Your Data in the preview says how to try it on your own log, over the restore field', await ev(() => (document.getElementById('testVersion') || {}).innerText));
  ok(await ev(() => !document.querySelector('[data-act="previewCopy"]') && !window.ironlogLiveDocs && !window.__ironlog.liveStored), 'nothing in the preview reaches for the live app\'s log or rows any more');
  const file = path.join(tmp, 'backup.json'); fs.writeFileSync(file, JSON.stringify({ app: 'ironlog', state: JSON.parse(liveSaved) }));
  await page.setInputFiles('#importFile', file);
  await page.waitForFunction(() => { const m = window.__ironlog.ui.modal; return m && m.kind === 'confirm'; }, null, { timeout: 10000 });
  await page.click('#modal [data-act="mOk"]'); await wait(400);
  ok(await ev(() => { const L = window.__ironlog; return L.state.sessions.some(s => s.id === 'live-1') && !L.state.sessions.some(s => s.id === 'pv-1'); }), 'the live app\'s backup restored: the preview now has the real log');
  await ev(() => window.__ironlog.flush()); await wait(500);
  ok(await synced() && sessIn(rowsOf(pvCloud.rowsPreview, PVU)).includes('live-1'), 'the copy syncs to the preview table', { pv: sessIn(rowsOf(pvCloud.rowsPreview, PVU)), cs: await ev(() => window.__ironlog.cloudState()) });
  ok(JSON.stringify(rowsOf(fake.rows, 'v@example.com').map(r => [r.path, r.data])) === liveRowsBefore, 'the live table is unchanged');
  await ev(() => { const L = window.__ironlog; L.ui.tab = 'dash'; L.ui.pages = []; L.ui.folds['dash:volume'] = true; L.render(); });
  ok(await ev(() => !!document.getElementById('chRadar') && !/Nothing logged yet/.test(document.querySelector('#view [data-mkey="volume"]').innerText)), 'and the radar draws from it');
  await ev(() => window.__ironlog.ACT.undo()); await wait(400);
  ok(await ev(() => window.__ironlog.state.sessions.some(s => s.id === 'pv-1')), 'Undo puts the preview\'s own log back');
  await openData();
  ok(await ev(() => !!document.querySelector('#setPage[data-g="data"] [data-act="acctSignOut"]') && !document.querySelector('[data-act="acctDelete"]')), 'the preview has Sign Out but no Delete My Account');
  await page.click('#setPage[data-g="data"] [data-act="acctSignOut"]'); await wait(100);
  await page.click('#modal [data-act="mOk"]'); await wait(800);
  ok(await ev(() => !window.__ironlog.cloudState().on), 'the preview signs out');

  // ---- Back to the live app: its log, sign-in and sync as before.
  await page.goto(LIVE); await ready(); await wait(300);
  ok(await ev(() => window.__ironlog.storedText()) === liveSaved, 'the live log in this browser is untouched by the preview');
  ok(await ev(() => localStorage.getItem('ironlog.auth')) === liveAuth, 'signing out of the preview leaves the live app signed in');
  ok(await ev(() => window.__ironlog.ENV === 'live' && window.__ironlog.state.sessions.some(s => s.id === 'live-1') && !window.__ironlog.state.sessions.some(s => s.id === 'pv-1')), 'the live app shows its own log after the preview was used');
  ok(await synced() && await ev(() => !!window.__ironlog.acctUser()), 'the live app is still signed in and syncing');

  // ---- Both open offline.
  await ctx.setOffline(true); offline = true;
  await page.goto(PV); await ready().catch(() => {});
  ok(await ev(() => window.__ironlog && window.__ironlog.ENV === 'preview').catch(() => false), 'the preview opens offline');
  await page.goto(LIVE); await ready().catch(() => {});
  ok(await ev(() => window.__ironlog && window.__ironlog.ENV === 'live').catch(() => false), 'the live app opens offline');
  await ctx.setOffline(false); offline = false;

  // ---- The preview table not created yet: a plain message, and the phone keeps the log.
  pvCloud.previewTable(false);
  const ctx2 = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, serviceWorkers: 'block' });
  await quietHibp(ctx2);
  const p2 = await ctx2.newPage();
  await p2.goto(PV); await p2.waitForFunction(() => window.__ironlog && window.__libs && window.__libs.chart, null, { timeout: 15000 });
  await p2.evaluate(() => { const L = window.__ironlog; L.state.settings.onboarded = true; L.saveNow(); L.render(); L.ACT.acctOpen({ dataset: { mode: 'signin' } }); });
  await wait(100);
  await p2.fill('#modal [data-abind="email"]', PVU); await p2.fill('#modal [data-abind="pw"]', 'pass word 2');
  await p2.click('#modal [data-act="acctSubmit"]'); await wait(1500);
  const msg = await p2.evaluate(() => { const c = window.__ironlog.cloudState(); return String(c.err || '') + ' ' + document.body.innerText; });
  ok(/The preview's accounts are not set up yet/.test(msg), 'without its tables, the preview says its accounts are not set up yet', msg.slice(0, 300));
  await ctx2.close();

  // ---- Where the preview was until 2.95.4: a phone that has it still opens it from its own offline copy; asking for its
  // worker again, as it does on opening, takes both away and shows where it went. The live app beside it keeps its own.
  pvCloud.previewTable(true);
  const oldAt = path.join(tmp, 'preview'), moved = path.join(tmp, 'moved');
  fs.renameSync(oldAt, moved); fs.cpSync(tmpPv, oldAt, { recursive: true });
  const ctx5 = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
  await quietHibp(ctx5);
  const p5 = await ctx5.newPage();
  await p5.goto(LIVE); await p5.waitForFunction(() => !!navigator.serviceWorker.controller, null, { timeout: 15000 });
  await p5.goto(LIVE + 'preview/'); await p5.waitForFunction(() => navigator.serviceWorker.controller && /\/preview\/sw\.js$/.test(navigator.serviceWorker.controller.scriptURL), null, { timeout: 15000 });
  const had = await p5.evaluate(() => caches.keys());
  fs.rmSync(oldAt, { recursive: true }); fs.cpSync(moved, oldAt, { recursive: true });
  await p5.goto(LIVE + 'preview/');
  await p5.waitForFunction(() => /The preview has moved/.test(document.body.innerText), null, { timeout: 20000 }).catch(() => {});
  const now5 = await p5.evaluate(async () => ({ text: document.body.innerText, links: [...document.querySelectorAll('a')].map(a => a.href), keys: await caches.keys(), workers: (await navigator.serviceWorker.getRegistrations()).map(r => new URL(r.scope).pathname) }));
  ok(had.some(k => /^ilpreview-/.test(k)) && /The preview has moved/.test(now5.text) && now5.links[0] === cfg.PREVIEW_AT && now5.links[1] === LIVE, 'a phone with the preview at its old address is shown where it went, with a link there and one to the app', now5);
  ok(!now5.keys.some(k => /^ilpreview-/.test(k)) && now5.keys.some(k => /^ironlog-/.test(k)) && !now5.workers.some(w => /\/preview\/$/.test(w)) && now5.workers.length === 1, 'the old preview\'s worker and offline copies are gone, the live app\'s kept', now5);
  await p5.goto(LIVE); await p5.waitForFunction(() => window.__ironlog && window.__ironlog.ENV === 'live', null, { timeout: 15000 });
  ok(await p5.evaluate(() => /\/ironlog\/sw\.js$/.test(navigator.serviceWorker.controller.scriptURL)), 'and the live app opens beside it as before');
  await ctx5.close();

  // Signed out keeping a copy, a backup restored replaces the preview's log; signing back in then deletes nothing from the
  // preview's table (r55, the second review: the restored log was merged against the sync notes kept with the old copy,
  // so the sessions it did not hold were deleted, as a restored backup's were).
  pvCloud.addUser('w@example.com', 'pass word 1');
  const ctx4 = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, serviceWorkers: 'block' });
  await quietHibp(ctx4);
  const p4 = await ctx4.newPage();
  const ready4 = () => p4.waitForFunction(() => window.__ironlog && window.__libs && window.__libs.chart, null, { timeout: 15000 });
  await p4.goto(LIVE); await ready4();
  await p4.evaluate(() => { const L = window.__ironlog; L.state.settings.onboarded = true; L.state.sessions.push({ id: 'lv1', date: '2026-09-20', dayIdx: 0, dayId: null, dayName: 'Live day', routineId: '', free: true, notes: '', ex: [{ exId: 'bench', sets: [{ w: 100, r: 5, rir: 2, warm: false, drop: false }] }] }); L.state = L.normalize(L.state); L.saveNow(); });
  const lv = JSON.stringify({ app: 'ironlog', state: JSON.parse(await p4.evaluate(() => window.__ironlog.storedText())) });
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
  const pvBefore = sessIn(rowsOf(pvCloud.rowsPreview, 'w@example.com')).sort().join();
  await p4.evaluate(() => window.__ironlog.ACT.acctSignOut()); await wait(300);
  await p4.evaluate(() => { const b = [...document.querySelectorAll('#modal button')].find(x => /keep a copy/i.test(x.innerText)); b.click(); }); await wait(1500);
  await p4.evaluate(t => window.__ironlog.importData(t), lv); await p4.waitForFunction(() => { const m = window.__ironlog.ui.modal; return m && m.kind === 'confirm'; }, null, { timeout: 10000 });
  await p4.click('#modal [data-act="mOk"]'); await wait(800);
  const copied = await p4.evaluate(() => window.__ironlog.state.sessions.map(x => x.id).sort().join());
  await signIn4();
  await p4.evaluate(() => window.__ironlog.flush()); await wait(1200);
  const pvAfter = sessIn(rowsOf(pvCloud.rowsPreview, 'w@example.com')).sort().join();
  ok(pvBefore === 'pv1,pv2' && copied === 'lv1' && pvAfter === 'lv1,pv1,pv2', 'the preview signed out keeping a copy, a backup restored, then signed back in: the preview\'s table keeps its sessions beside the copied log (r55 before the second review deleted them)', { pvBefore, copied, pvAfter });
  await ctx4.close();

  ok(!errors.length, 'no page errors (' + errors.join(' | ') + ')');
  // What tests/h.js offlineLoad leaves out rests on the page itself seeing no rejection; this holds it to that.
  const rej = await page.evaluate(() => JSON.parse(sessionStorage.getItem('__ilRej') || '[]'));
  ok(!rej.length, 'no promise rejection went unhandled in the page, offline or not', rej);
  await browser.close(); await fake.close(); await pvCloud.close(); own.close();
  console.log(fails.length ? `${fails.length} FAILED` : 'ALL PASS');
  process.exit(fails.length ? 1 : 0);
})().catch(e => { console.log('FAIL crash', e); process.exit(1); });
