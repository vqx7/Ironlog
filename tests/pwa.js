// The standalone app (dist/): builds it, serves it over http on localhost,
// and checks what makes it an installable, offline app: nothing loads from
// other sites, the manifest and icons are valid, the service worker takes
// control, and after going offline the app still opens, logs a set and keeps
// it across a reload.
const http = require('http');
const fs = require('fs');
const path = require('path');
const { engine } = require('./h');
const cfg = require('../scripts/config');
const fails = []; const ok = (c, m) => { if (!c) { fails.push(m); console.log('FAIL', m); } else console.log('ok  ', m); };
const DIST = path.join(__dirname, '..', 'dist');
require('./h').build();
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.woff2': 'font/woff2', '.png': 'image/png', '.webmanifest': 'application/manifest+json', '.txt': 'text/plain' };
const server = http.createServer((req, res) => {
  let p = decodeURIComponent(req.url.split('?')[0]); if (p.endsWith('/')) p += 'index.html';
  const f = path.join(DIST, p.replace(/^\/ironlog\//, '/'));
  if (!f.startsWith(DIST) || !fs.existsSync(f)) { res.writeHead(404); res.end('nf'); return; }
  res.writeHead(200, { 'Content-Type': TYPES[path.extname(f)] || 'application/octet-stream' }); fs.createReadStream(f).pipe(res);
});
(async () => {
  await new Promise(r => server.listen(0, '127.0.0.1', r));
  const base = `http://127.0.0.1:${server.address().port}/ironlog/`;
  const browser = await engine.launch();
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
  const page = await ctx.newPage();
  const errors = []; page.on('pageerror', e => errors.push(e.message)); page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
  const outside = []; ctx.on('request', r => { const u = r.url(); if (!u.startsWith(base) && !u.startsWith('data:') && !u.startsWith('blob:')) outside.push(u); });
  await page.goto(base); await page.waitForFunction(() => window.__ironlog && window.__libs && window.__libs.chart && window.__libs.sortable, null, { timeout: 15000 });
  await page.evaluate(() => document.fonts.ready);
  ok(outside.length === 0, 'nothing is loaded from another site' + (outside.length ? ': ' + outside.slice(0, 3).join(', ') : ''));
  const fontsOk = await page.evaluate(([d, b]) => document.fonts.check(`800 20px '${d}'`) && document.fonts.check(`400 16px '${b}'`), [cfg.FONT_DISPLAY, cfg.FONT_BODY]);
  ok(fontsOk, 'both fonts load from this site');
  // Manifest and icons.
  const man = await page.evaluate(async () => { const l = document.querySelector('link[rel=manifest]'); const r = await fetch(l.href); const j = await r.json();
    const icons = await Promise.all(j.icons.map(async i => { const res = await fetch(new URL(i.src, l.href)); const b = await res.blob(); const bm = await createImageBitmap(b); return { sizes: i.sizes, w: bm.width, h: bm.height, purpose: i.purpose, ok: res.ok }; }));
    return { j, icons, apple: !!document.querySelector('link[rel=apple-touch-icon]'), theme: document.querySelector('meta[name=theme-color]').content }; });
  ok(man.j.display === 'standalone' && man.j.start_url === './' && man.j.scope === './' && man.j.name === 'Ironlog', 'manifest: standalone, relative start and scope');
  ok(man.icons.length === 3 && man.icons.every(i => i.ok && i.sizes === `${i.w}x${i.h}`) && man.icons.some(i => i.purpose === 'maskable') && man.icons.some(i => i.w >= 512), 'manifest icons exist and match their sizes, with a maskable one');
  // The dark page colour is config's DARK_BG, read from config rather than typed here; the bar may give it as hex or rgb.
  const DARK = require('fs').readFileSync(require('path').join(__dirname, '..', 'src/app/config.ts'), 'utf8').match(/export const DARK_BG = '#([0-9a-f]{6})'/i)[1];
  const darkRgb = `rgb(${[0, 2, 4].map(i => parseInt(DARK.slice(i, i + 2), 16)).join(', ')})`;
  ok(man.apple && (man.theme.toLowerCase() === '#' + DARK.toLowerCase() || man.theme === darkRgb), 'iOS home-screen icon and theme colour set (' + man.theme + ')');
  const lightTheme = await page.evaluate(() => { const L = window.__ironlog; L.state.settings.theme = 'light'; L.render(); const v = document.querySelector('meta[name=theme-color]').content; L.state.settings.theme = 'dark'; L.render(); return v; });
  ok(/^rgb\(242, 243, 245\)$/.test(lightTheme), 'the status bar colour follows the light theme (' + lightTheme + ')');
  // The libraries' and fonts' licenses travel with the copies this build serves (r34).
  const lic = await page.evaluate(async () => { const r = await fetch('LICENSES.txt'); const t = r.ok ? await r.text() : ''; const L = window.__ironlog; const ob = L.state.settings.onboarded; L.state.settings.onboarded = true; L.ui.tab = 'settings'; L.ui.pages = []; L.render(); L.ACT.setOpen({ dataset: { g: 'more' } }); const a = [...document.querySelectorAll('#view a')].find(x => /licenses/i.test(x.textContent)); const link = a ? a.getAttribute('href') : null; const label = a ? a.textContent.trim() : null; L.state.settings.onboarded = ob; return { ok: r.ok, t, link, label }; });
  ok(lic.ok && ['Chart.js', 'SortableJS', 'three.js', cfg.FONT_DISPLAY, cfg.FONT_BODY, 'Permission is hereby granted', 'SIL Open Font License'].every(k => lic.t.includes(k)) && lic.link === 'LICENSES.txt', 'LICENSES.txt is served with the MIT and OFL texts, linked from Settings > Diagnostics', { ok: lic.ok, n: lic.t.length, link: lic.link });
  // Every package whose code the build serves or bundles has its notice in LICENSES.txt: the page's own lit-html, the
  // account connector and each package bundled inside it (read from its package.json, so a new one cannot be missed).
  {
    const NMD = path.join(__dirname, '..', 'node_modules');
    const inside = new Set(['@supabase/supabase-js']);
    for (const name of [...inside]) for (const d of Object.keys(require(path.join(NMD, name, 'package.json')).dependencies || {})) inside.add(d);
    for (const name of [...inside]) for (const d of Object.keys(require(path.join(NMD, name, 'package.json')).dependencies || {})) inside.add(d);
    const named = ['lit-html', ...inside].map(n => n.replace('@supabase/supabase-js', 'supabase-js'));
    ok(named.every(n => lic.t.includes(`==== ${n}`)), 'LICENSES.txt carries the notice of every package bundled, the account connector and each package inside it', named.filter(n => !lic.t.includes(`==== ${n}`)));
  }
  ok(lic.label === 'Open-Source Licenses', 'the licenses link is named in title style (Open-Source Licenses)', lic.label);
  // The copyright line (2.95.1, item 94; V 2026-12-21: "VS" until he gives his full legal name), one value in config.ts:
  // in Settings under the version, and in the repository's README and CHANGELOG's home, README.md.
  {
    const shown = await page.evaluate(() => { const L = window.__ironlog; const ob = L.state.settings.onboarded; L.state.settings.onboarded = true; L.ui.tab = 'settings'; L.ui.pages = []; L.render(); L.ACT.setOpen({ dataset: { g: 'more' } });
      // 3.0: a row of "More", What's New, has the version at its right and the copyright under its name.
      const v = [...document.querySelectorAll('#view .nav .v')].find(p => /^Version /.test(p.textContent.trim())); const next = v ? [...v.closest('.nav').querySelectorAll('.a > span')].map(p => p.textContent.trim()) : []; L.state.settings.onboarded = ob; L.ui.tab = 'today'; L.ui.pages = []; L.render(); return next; });
    const readme = fs.readFileSync(path.join(__dirname, '..', 'README.md'), 'utf8');
    ok(cfg.COPYRIGHT === '© 2026 VS' && shown.includes(cfg.COPYRIGHT) && readme.includes(`${cfg.COPYRIGHT}. All rights reserved.`), `the copyright line, "${cfg.COPYRIGHT}", is in Settings beside the version and in the README`, { cr: cfg.COPYRIGHT, shown });
  }
  // The icons drawn with another set's path data carry that set's notice (2.92, item 116: tests/../assets/licenses).
  ok(/==== Lucide icons/.test(lic.t) && /Cole Bemis/.test(lic.t) && /ISC License/.test(lic.t), 'LICENSES.txt carries Lucide\'s notice, with Feather\'s, for the icons drawn with their path data');
  await page.evaluate(() => { const L = window.__ironlog; L.ui.tab = 'today'; L.render(); });
  // Crawlers (r66, PENDING 378, V: "keep AI crawlers off the site"): the site's robots.txt turns every AI crawler away
  // by name, and the page asks not to be indexed, followed, archived or have its pictures indexed. The live
  // build's robots.txt is the site's (ironapp.org/robots.txt); the preview, under /preview/, is covered by it and
  // carries the page's own tag too.
  {
    const ROBOTS = 'noindex, nofollow, noarchive, noimageindex';
    const AI = ['GPTBot', 'ChatGPT-User', 'OAI-SearchBot', 'ClaudeBot', 'Claude-Web', 'anthropic-ai', 'Google-Extended', 'CCBot', 'PerplexityBot', 'Bytespider', 'Applebot-Extended', 'meta-externalagent', 'Amazonbot'];
    // Each group a crawler reads: its User-agent lines and the rules under them.
    const groups = t => { const out = []; let g = null; for (const raw of t.split(/\r?\n/)) { const l = raw.replace(/#.*/, '').trim(); if (!l) continue; const [k, ...v] = l.split(':'); const key = k.trim().toLowerCase(), val = v.join(':').trim(); if (key === 'user-agent') { if (!g || g.rules.length) out.push(g = { agents: [], rules: [] }); g.agents.push(val); } else if (g) g.rules.push([key, val]); } return out; };
    const shut = (gs, agent) => gs.some(g => g.agents.some(a => a.toLowerCase() === agent.toLowerCase()) && g.rules.some(([k, v]) => k === 'disallow' && v === '/') && !g.rules.some(([k]) => k === 'allow'));
    const rob = await page.evaluate(async () => { const r = await fetch(new URL('robots.txt', location.href)); return { ok: r.ok, type: r.headers.get('content-type'), t: r.ok ? await r.text() : '' }; });
    const gs = groups(rob.t);
    // Item 6 (V, 2026-12-13): a search engine turned away by robots.txt never reads the page's noindex tag and can still
    // list the bare address, so every crawler but the AI ones may read the pages, and the tag keeps them out of results.
    const all = gs.find(g => g.agents.includes('*'));
    ok(rob.ok && /text\/plain/.test(rob.type || '') && all && !all.rules.some(([k, v]) => k === 'disallow' && v !== ''), 'robots.txt is served as text and lets search engines read the pages, so they obey the noindex tag (User-agent: * with nothing disallowed)', rob);
    ok(AI.every(a => shut(gs, a)), 'robots.txt names each known AI crawler and turns it away', AI.filter(a => !shut(gs, a)));
    const meta = await page.evaluate(() => [...document.querySelectorAll('meta[name="robots"]')].map(m => m.getAttribute('content')));
    ok(meta.length === 1 && meta[0] === ROBOTS, `the live page asks not to be indexed (${ROBOTS})`, meta);
    const pv = path.join(__dirname, '..', 'dist-preview');
    require('./h').build(true);
    const pvHtml = fs.readFileSync(path.join(pv, 'index.html'), 'utf8');
    ok((pvHtml.match(/<meta name="robots" content="([^"]*)">/g) || []).length === 1 && pvHtml.includes(`<meta name="robots" content="${ROBOTS}">`), 'the preview page asks the same', (pvHtml.match(/<meta name="robots"[^>]*>/g) || []));
    ok(fs.existsSync(path.join(pv, 'robots.txt')) && fs.readFileSync(path.join(pv, 'robots.txt'), 'utf8') === rob.t, 'the preview build carries the same robots.txt');
    const src = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');
    ok(src.includes(`<meta name="robots" content="${ROBOTS}">`), 'and so does the page built from src/ (index.html)');
  }
  // Service worker.
  await page.waitForFunction(() => navigator.serviceWorker && navigator.serviceWorker.controller || false, null, { timeout: 15000 }).catch(() => {});
  if (!(await page.evaluate(() => !!navigator.serviceWorker.controller))) { await page.reload(); await page.waitForFunction(() => !!navigator.serviceWorker.controller, null, { timeout: 15000 }).catch(() => {}); }
  ok(await page.evaluate(() => !!navigator.serviceWorker.controller), 'the service worker controls the page');
  const cached = await page.evaluate(async () => { const ks = await caches.keys(); const c = await caches.open(ks.find(k => k.startsWith('ironlog-'))); return (await c.keys()).length; });
  ok(cached >= 15, `all app files are cached (${cached})`);
  // A navigation to another file on the site goes to that file, not the app (r45 review: Open-source licenses opened Ironlog in the new tab).
  const nav = await ctx.newPage(); await nav.goto(page.url().replace(/[^/]*$/, '') + 'LICENSES.txt');
  const navText = await nav.evaluate(() => document.body.innerText.slice(0, 2000));
  ok(/Permission is hereby granted/.test(navText) && !/<div id="view"|Ironlog Preview|data-act=/.test(navText) && !(await nav.evaluate(() => !!document.getElementById('view'))), 'with the worker in control, opening LICENSES.txt in a tab shows the licenses, not the app');
  await nav.close();
  // Offline. A lifter who rates reps in reserve, whose rating is kept offline (a new install starts with it off).
  await page.evaluate(() => { const L = window.__ironlog; L.state.settings.onboarded = true; L.state.settings.rirMode = 'on'; L.makeDemo(); L.render(); localStorage.setItem('ironlog.v1.tipWake', '1'); });
  await ctx.setOffline(true);
  await page.reload(); await page.waitForFunction(() => window.__ironlog && window.__libs && window.__libs.chart, null, { timeout: 15000 });
  // Today with its workout, the lifts in it and its two sections (3.0), and History with every workout counted. The demo's first workout is picked, since this suite runs on the real date and the demo rests on some weekdays.
  const off = await page.evaluate(() => { const L = window.__ironlog; L.ui.todayDay = L.activeRoutine().days.findIndex(d => d.items.length); L.render(); const today = { card: !!document.querySelector('.hero [data-act="startSession"]'), lifts: document.querySelectorAll('#view .pvw [data-act="liftOpen"]').length, secs: document.querySelectorAll('#view .sec').length }; L.ui.tab = 'history'; L.render(); const n = L.state.sessions.length, said = document.querySelector('#view .ph .meta').textContent.trim(), rows = document.querySelectorAll('#view .hc').length; L.ui.tab = 'today'; L.render(); return { today, n, said, rows }; });
  ok(off.today.card && off.today.lifts > 2 && off.today.secs >= 2 && off.n > 10 && off.said.startsWith(`${off.n} workouts since `) && off.rows > 2, 'offline: the app opens with its data', off);
  await page.click('.hero [data-act="startSession"]:not([data-light])'); await page.waitForTimeout(150);
  await page.click('[data-act="sDone"][data-b="0"][data-s="0"]'); await page.waitForTimeout(150);
  await page.click('.rirb[data-b="0"][data-s="0"]'); await page.waitForTimeout(100);
  await page.click('.rirstrip [data-v="1"]'); await page.waitForTimeout(600);
  await page.reload(); await page.waitForFunction(() => window.__ironlog, null, { timeout: 15000 });
  const kept = await page.evaluate(() => { const d = window.__ironlog.state.draft; return d && d.ex[0].sets[0].done && d.ex[0].sets[0].rir === 1; });
  ok(kept, 'offline: a set logged offline survives a reload');
  ok(await page.evaluate(() => { const L = window.__ironlog; L.ui.tab = 'dash'; L.render(); return !!document.querySelector('canvas'); }), 'offline: charts still draw');
  // The 3D body loads from the app's own copy of three.js, offline.
  await page.evaluate(() => { const L = window.__ironlog; L.state.draft = null; L.saveNow(); L.ui.tab = 'today'; L.ui.folds['today:map'] = true; L.render(); document.querySelector('[data-act="mapView"][data-v="3d"]').click(); });
  await page.waitForFunction(() => ['ready', 'fail'].includes(window.__ironlog.map3d().state), null, { timeout: 20000 }).catch(() => {});
  ok(await page.evaluate(() => window.__ironlog.map3d().state === 'ready' && !!document.querySelector('#bm3d canvas')), 'offline: the 3D body loads from the app itself');
  await ctx.setOffline(false);
  ok(errors.length === 0, 'no console errors' + (errors.length ? ': ' + errors.slice(0, 3).join(' | ') : ''));
  console.log(fails.length ? `FAILURES ${fails.length}` : 'ALL PASS');
  await browser.close(); server.close(); process.exit(fails.length ? 1 : 0);
})();
