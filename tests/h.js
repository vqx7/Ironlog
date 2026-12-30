// Shared harness: loads an Ironlog build in Chromium (or WebKit) with CDN libs served locally.
/* IRONLOG_BROWSER picks the engine every suite launches: chromium, the
   default, or webkit, the engine of every browser on an iPhone, Safari and
   the home-screen app included. Suites launch through `engine`, never
   playwright's chromium directly, so one setting moves the whole run. */
const ENGINE = process.env.IRONLOG_BROWSER || 'chromium';
if (!['chromium', 'webkit'].includes(ENGINE)) throw new Error(`IRONLOG_BROWSER is chromium or webkit, not ${ENGINE}`);
const engine = require('playwright')[ENGINE];
const path = require('path');
const fs = require('fs');
const CHART = fs.readFileSync(path.join(__dirname, '..', 'node_modules/chart.js/dist/chart.umd.js'), 'utf8');
const SORT = fs.readFileSync(path.join(__dirname, '..', 'node_modules/sortablejs/Sortable.min.js'), 'utf8');
const THREE = fs.readFileSync(path.join(__dirname, '..', 'node_modules/three/build/three.module.min.js'), 'utf8');
const FD = path.join(__dirname, '..', 'node_modules/@fontsource');
// The page's two faces and their weights come from src/app/config.ts, as the
// page's and the build's do (r51), each served from its @fontsource package,
// named after the face as scripts/build.js names it.
const cfg = require('../scripts/config');
const { scriptHashes } = require('../scripts/markup');
const FACES = [[cfg.FONT_DISPLAY, cfg.FONT_DISPLAY_WEIGHTS], [cfg.FONT_BODY, cfg.FONT_BODY_WEIGHTS]].map(([family, w]) => [family, family.toLowerCase().replace(/ /g, '-'), w.split(';')]);
let FCSS = '';
for (const [family, dir, weights] of FACES) for (const w of weights) FCSS += `@font-face{font-family:'${family}';font-weight:${w};src:url(https://fonts.local/${dir}-${w}.woff2) format('woff2');}`;
const FILE_TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.woff2': 'font/woff2', '.png': 'image/png', '.svg': 'image/svg+xml', '.webmanifest': 'application/manifest+json', '.json': 'application/json', '.txt': 'text/plain' };
/* What a page of the app may load: the libraries from node_modules, the fonts, its own files, nothing else. */
function serve(r) {
  const u = r.request().url();
  if (u.includes('Chart.js') || u.includes('chart.js')) return r.fulfill({ contentType: 'application/javascript', body: CHART });
  if (u.includes('Sortable')) return r.fulfill({ contentType: 'application/javascript', body: SORT });
  if (/three(@[\d.]+)?\/build\/three\.module\.min\.js/.test(u)) return r.fulfill({ contentType: 'application/javascript', headers: { 'Access-Control-Allow-Origin': '*' }, body: THREE });
  // What the page made itself (an object URL for a picked screenshot, a data URL) is its own, never another site's.
  if (u.startsWith('blob:') || u.startsWith('data:')) return r.continue();
  /* A page opened from a file has the origin null. Chromium lets it read
     the files beside it; WebKit sends the ones fetched in CORS mode (web
     fonts are) as cross-origin requests and refuses them ("Origin null is
     not allowed by Access-Control-Allow-Origin"). Only a file page meets
     this: the installed app is served from one https origin. So in WebKit
     the build's own files are served from disk with the header, as that
     origin would serve them. */
  if (u.startsWith('file:')) {
    if (ENGINE !== 'webkit' || r.request().isNavigationRequest()) return r.continue();
    let f; try { f = require('url').fileURLToPath(u); } catch (e) { return r.continue(); }
    if (!fs.existsSync(f) || !fs.statSync(f).isFile()) return r.continue();
    return r.fulfill({ contentType: FILE_TYPES[path.extname(f)] || 'application/octet-stream', headers: { 'Access-Control-Allow-Origin': '*' }, body: fs.readFileSync(f) });
  }
  if (u.startsWith(cfg.FONTS_ORIGIN + '/css')) return r.fulfill({ contentType: 'text/css', body: FCSS });
  const m = u.match(/fonts\.local\/([a-z-]+)-(\d+)\.woff2$/); if (m && FACES.some(([, d, ws]) => d === m[1] && ws.includes(m[2]))) return r.fulfill({ contentType: 'font/woff2', body: fs.readFileSync(`${FD}/${m[1]}/files/${m[1]}-latin-${m[2]}-normal.woff2`) });
  return r.abort();
}
/* From 2.85 the app starts once the log is read from the database (logstore.ts openLog), a moment after the page has
   loaded: a page opened or reloaded here is ready once the app has started (window.__ironlog), as a lifter's is once
   it draws. A build before 2.85 starts as it loads, so this waits for nothing there. */
const STARTED_MS = 10000;
function startsOn(page) {
  /* A change the app named as touching only some documents that changed another (logstore.ts CHECK, set by open) fails
     the suite whether or not it reads the page's errors: the runner fails a suite with a line starting FAIL. */
  page.on('pageerror', e => { if (/^a change named as touching/.test(e.message)) console.log('FAIL ' + e.message); });
  for (const k of ['goto', 'reload']) {
    const f = page[k].bind(page);
    page[k] = async (...a) => {
      const r = await f(...a);
      await page.waitForFunction(() => !!window.__ironlog || !document.getElementById('view') || !!document.getElementById('lost'), null, { timeout: STARTED_MS }).catch(() => {});
      return r;
    };
  }
  return page;
}
/** The page's reading of the log as stored (open, above), for every page of a context. */
const STORED = `window.__stored=()=>{const L=window.__ironlog;return L&&L.storedText?L.storedText():localStorage.getItem(L&&L.KEY?L.KEY:'ironlog.v1');};`;
/* What the app says of a lift, read off the lift's own page: the page is opened over the screen shown, read and closed
   again, with the screen as it was. `when` is the line under its name, `came` how far it has come and `mark` the words of its mark, `tip` what is behind
   the i beside it (how its trend was read), `next` the card of what is next with `why` behind its i, `goal` its goal
   with `goalTip`, `records` its records, both read whether folded or open, and `said` the first four in one text, for a check that asks only that a lifter is told.
   `lines(el)` is an element's text by its line breaks, each line as plain words. */
const READS = `window.__t={lift(id){const L=window.__ironlog,ui=L.ui,was={pages:(ui.pages||[]).slice(),modal:ui.modal};L.ACT.liftOpen({dataset:{ex:id}});const v=document.getElementById('view'),t=s=>{const e=v.querySelector(s);return e?e.innerText.replace(/\\s+/g,' ').trim():'';},tips=s=>[...v.querySelectorAll(s)].map(e=>e.getAttribute('data-tip')||'').join(' ');const all=s=>{const e=v.querySelector(s);return e?e.textContent.replace(/\\s+/g,' ').trim():'';};const o={when:t('.ph .meta'),came:t('.lp-n .w b'),mark:(v.querySelector('.lp-n .w .dir')||{getAttribute(){return ''}}).getAttribute('aria-label')||'',stand:t('.lp-n'),tip:tips('.lp-n .tipi'),next:t('#liftNext'),why:tips('#liftNext .tipi'),goal:all('[data-sk="lift:goal"]'),goalTip:tips('[data-sk="lift:goal"] .tipi'),records:all('#lift-records'),text:v.innerText.replace(/\\s+/g,' ').trim()};o.said=[o.when,o.came,o.tip,o.next].filter(Boolean).join(' ');ui.pages=was.pages;L.render();return o;},lines(el){const c=el.cloneNode(true);for(const b of c.querySelectorAll('br'))b.replaceWith('\\u2028');return c.textContent.split('\\u2028').map(x=>x.replace(/\\s+/g,' ').trim());}};`;
/* Each suite runs once (tests/run.js), most of them on the app as it ships, dist/index.html, which IRONLOG_FILE names. A
   section that needs the page as src/ builds it, with its stand-in account service, opens this one, or the old build named
   on the command line. */
const SOURCE = path.resolve(/\.html$/.test(process.argv[2] || '') ? process.argv[2] : path.join(__dirname, '..', 'index.html'));
async function open(file, opts = {}) {
  // IRONLOG_FILE runs the same suites against another build (the standalone dist/index.html).
  if (file === 'index.html' && process.env.IRONLOG_FILE) file = process.env.IRONLOG_FILE;
  const browser = opts.browser || await engine.launch();
  // opts.tz and opts.locale set the phone's time zone and language (tests/storage-sync.js S-26 reads a log on two).
  const ctx = await browser.newContext({ viewport: { width: opts.w || 390, height: opts.h || 844 }, deviceScaleFactor: opts.dpr || 1, hasTouch: !!opts.touch, isMobile: !!opts.touch, colorScheme: opts.dark ? 'dark' : 'light', ...(opts.tz ? { timezoneId: opts.tz } : {}), ...(opts.locale ? { locale: opts.locale } : {}) });
  // Most suites were written on the six-day routine installs started with
  // before r29; they keep it. opts.realStarter runs a new install as shipped.
  if (!opts.realStarter) await ctx.addInitScript(`window.IRONLOG_STARTER='legacy';`);
  /* The log as stored on the phone, what a reload reads: from 2.85 the database's documents with the write-ahead copy on
     top (logstore.ts storedText), and on a build before it, or one with no database, its one text in localStorage. */
  await ctx.addInitScript(STORED);
  await ctx.addInitScript(READS);
  /* Every save the app names as touching only some documents (a change to the workout alone writes its document alone)
     is checked against all of them, a miss said as a page error (logstore.ts CHECK); opts.check false leaves it off, to
     time a save as a phone makes it. */
  if (opts.check !== false) await ctx.addInitScript('window.IRONLOG_CHECK=true;');
  // The clock and the log are handed to the page as values, never written into a script's text.
  if (opts.clock) await ctx.addInitScript(clock => {
    const R = Date;
    let off = new R(clock).getTime() - R.now();
    window.__setClock = t => { off = new R(t).getTime() - R.now(); };
    window.Date = class D extends R {
      constructor(...a) { if (a.length) super(...a); else super(R.now() + off); }
      static now() { return R.now() + off; }
    };
  }, opts.clock);
  if (opts.state && !opts.stateOnce) await ctx.addInitScript(log => localStorage.setItem('ironlog.v1', log), JSON.stringify(opts.state));
  const page = startsOn(await ctx.newPage());
  const errors = [];
  page.on('pageerror', e => { errors.push('pageerror: ' + e.message); if (process.env.IL_STACK) console.log(e.stack); });
  // Software WebGL in headless Chromium reports itself as warnings; that is the test machine, not the app.
  page.on('console', m => { const t = m.text(); if ((m.type() === 'error' || m.type() === 'warning') && !t.includes('Failed to load resource') && !/GroupMarkerNotSet|swiftshader|GL Driver Message|WebGL-0x/i.test(t)) errors.push(m.type() + ': ' + t); });
  await page.route('**/*', serve);
  if (opts.setup) await opts.setup(ctx, page);
  await page.goto('file://' + path.resolve(file));
  await page.waitForFunction(() => window.__libs && window.__libs.chart && window.__libs.sortable);
  await page.evaluate(() => document.fonts.ready);
  // The line under the first set a lifter ever logs by a tap on its gray reps, said once on a phone, is said already; opts.firstTap leaves it to come.
  if (!opts.firstTap) await page.evaluate(() => { try { localStorage.setItem('ironlog.v1.grayTip', '1'); } catch (e) { /* no storage */ } });
  /* Most suites were written with reps in reserve on, as every install began before 2.81 (NEW-275) and every phone
     already in use keeps it; they keep it, on the page as it opens with no log seeded (a log seeded says its own, and
     one with no setting reads it on). opts.realStarter runs a new install as shipped, with it off. opts.rir says it
     outright: 'on' for a suite on the shipped starter routine that rates effort, 'shipped' for a new install's own
     settings on the routine the suites keep. Set, not saved: the first change saves it with the rest. */
  const rirOn = opts.rir ? opts.rir === 'on' : !opts.realStarter;
  if (!opts.state && rirOn) await page.evaluate(() => { const L = window.__ironlog; if (L && L.state.settings.rirMode === 'off') { L.state.settings.rirMode = 'on'; L.render(); } });
  return { browser, ctx, page, errors };
}
/* A second tab of the same page in the same browser profile as P (open's
   result): the same storage, so a save in one is a storage event in the
   other, as two tabs of the app on one phone. */
async function tab(P, file, setup) {
  if (file === 'index.html' && process.env.IRONLOG_FILE) file = process.env.IRONLOG_FILE;
  const page = startsOn(await P.ctx.newPage());
  const errors = [];
  page.on('pageerror', e => errors.push('pageerror: ' + e.message));
  // setup(ctx, page): what the page needs before it loads (a stand-in account set up per page).
  if (setup) await setup(P.ctx, page);
  await page.route('**/*', serve);
  await page.goto('file://' + path.resolve(file));
  await page.waitForFunction(() => window.__libs && window.__libs.chart && window.__libs.sortable);
  return { page, errors };
}
/* A finger on the screen: tp('touchStart' | 'touchMove' | 'touchEnd', x, y),
   in viewport pixels. Chromium takes real touches through its DevTools
   protocol. WebKit's Playwright driver can only tap, so there the touch is
   built the way Playwright builds one for WebKit (document.createTouch, as
   iOS has it) and sent to the element under the first touch, which keeps
   every later move and the end, as a real touch does. On a WebKit page
   SortableJS listens to these touch events, since it never uses pointer
   events in Safari: the path an iPhone takes, where Chromium takes the
   pointer one. */
async function touchDriver(page) {
  if (ENGINE === 'chromium') {
    const cdp = await page.context().newCDPSession(page);
    return (type, x, y) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x, y }] });
  }
  return (type, x, y) => page.evaluate(([type, x, y]) => {
    if (type === 'touchStart') window.__ilTouch = document.elementFromPoint(x, y) || document.body;
    const target = window.__ilTouch; if (!target) return;
    const se = document.scrollingElement || document.documentElement;
    const t = document.createTouch(window, target, 1, x + se.scrollLeft, y + se.scrollTop, x, y);
    const end = type === 'touchEnd', one = document.createTouchList(t), none = document.createTouchList();
    target.dispatchEvent(new TouchEvent(type.toLowerCase(), { bubbles: true, cancelable: true, composed: true, view: window, touches: end ? none : one, targetTouches: end ? none : one, changedTouches: one }));
    if (end) window.__ilTouch = null;
  }, [type, x, y]);
}
/* A request the network refused while a suite has the browser offline, as
   WebKit reports it from the service worker: "Unhandled Promise Rejection:
   TypeError: Load failed" and "Fetch API cannot load http://...", which
   Playwright hands over as page errors cut at their first colon. The page
   itself saw no rejection (2026-10-14: every unhandledrejection it heard was
   kept and the list was empty). In these suites the stand-in Supabase shares
   the app's origin, so the worker handles its requests; the real Supabase is
   another origin, which the worker never touches. Chromium reports the same
   refused loads as "Failed to load resource", which those suites already
   leave out. Only for a page error heard while the suite has set offline. */
const offlineLoad = msg => ENGINE === 'webkit' && (msg === 'TypeError: Load failed' || /^\/[\d.]+:\d+\//.test(msg));
/* The installed build carries a Content Security Policy that allows each
   inline script by its hash and network calls only to the Supabase project
   (r29). A suite that points a copy of the build at the stand-in Supabase, or
   edits an inline script (a version number), runs this on the edited page so
   the policy matches it, the way scripts/build.js makes it match what ships. */
function cspFix(html, fakeBase) {
  if (fakeBase) html = html.replace(/https:\/\/[a-z0-9]+\.supabase\.co wss:\/\/[a-z0-9]+\.supabase\.co/, `${fakeBase} ${fakeBase.replace(/^http/, 'ws')}`);
  return html.replace(/script-src 'self'( 'sha256-[^']+')+/, `script-src 'self' ${scriptHashes(html).join(' ')}`);
}
/* The standalone and preview builds. tests/run.js builds both once before
   running suites side by side (r44) and sets IRONLOG_BUILT for its children,
   since scripts/build.js starts by deleting dist/ and a rebuild in one suite
   would pull it from under another. A suite run on its own still builds. */
/** The project a preview built for the suites names: no real one, and never the live app's. */
const PREVIEW_PROJECT = { PREVIEW_SUPABASE_URL: 'https://previewproject.supabase.co', PREVIEW_SUPABASE_KEY: 'sb_publishable_preview' };
function build(preview) {
  if (process.env.IRONLOG_BUILT === '1') return;
  require('child_process').execFileSync('node', [path.join(__dirname, '..', 'scripts', 'build.js'), ...(preview ? ['--preview'] : [])], { stdio: 'ignore', env: { ...process.env, ...PREVIEW_PROJECT } });
}
/* Teardown that cannot hold a suite to the runner's 15 minutes: closing a
   context, the browser or a server goes on after `ms` either way, with a line
   saying what did not finish. It is not a check; every check has run by then. */
function settle(p, what, ms = 30000) {
  let t; const late = new Promise(r => { t = setTimeout(() => { console.log(`note ${what} did not finish in ${ms / 1000} s; went on without it`); r(); }, ms); });
  return Promise.race([Promise.resolve(p).catch(() => {}), late]).finally(() => clearTimeout(t));
}
/* Waits, up to 5 s, until no exercise in the workout in progress is due to move up; false if one still is. An
   exercise ticked ahead of untouched ones moves up once the screen is calm (orderAt and orderRun in
   src/app/worksets.ts), as a lifter resting between sets sees it. Suites tap a row by its exercise's place (data-b),
   so a suite that taps on before that move passes only while it taps faster than the calm comes, and on a slow
   machine types into and ticks another exercise. After such a tick a suite waits here, then taps where it is. */
async function settled(page) {
  for (let k = 0; k < 50; k++) {
    const due = await page.evaluate(() => { const L = window.__ironlog, d = L.state.draft; return !!d && d.ex.some(b => L.orderAt(b) >= 0); });
    if (!due) return true;
    await new Promise(r => setTimeout(r, 100));
  }
  return false;
}
// The place of exercise `id` in the workout in progress (-1 if it is not there), once none is due to move up.
async function placeOf(page, id) {
  await settled(page);
  return page.evaluate(id => { const d = window.__ironlog.state.draft; return d ? d.ex.findIndex(b => b.exId === id) : -1; }, id);
}
/* The source files as written (r49): the page parts and the typed modules in
   src/app/, at any depth. The page's script is bundled and carries no
   comments, so a check that must see comments reads these. */
function sourceFiles() {
  const root = path.join(__dirname, '..'); const out = [];
  const walk = d => { for (const e of fs.readdirSync(path.join(root, d), { withFileTypes: true })) { const r = d + '/' + e.name; if (e.isDirectory()) walk(r); else if (/\.(js|ts|html|css)$/.test(e.name)) out.push(r); } };
  walk('src'); return out.sort();
}
function sourceTexts() { return sourceFiles().map(f => fs.readFileSync(path.join(__dirname, '..', f), 'utf8')); }
/* A screen as a lifter sees it, to compare two builds (phase 5, r57 on: a
   screen that moves into src/app/ must look exactly as it did). `seed` is a
   script given the page's window.__ironlog as L (the same text on both
   builds, so both read the same log); `prep`, run after the tab is drawn,
   may open or pick things on it (a day, an item, a mode). Every section and
   fold is opened, then the screen is read as a tree: each element with its
   attributes (a class as its set of names; a record id as its place in the
   order first met, since demo data makes ids at random; a field's state,
   which is a property, as p- attributes; a label's id by the text it names;
   a chart's canvas without the size Chart.js gives it), and the text in it,
   lit-html's markers merged away; and the visible text. The build's own
   version line is left out, as it differs by design. Each run of text has
   its spaces collapsed to one and is trimmed, so a space at either end of
   it, as between a date and a tag after it, is not read; `spaces` (r59)
   keeps that one space at an end beside an element laid out inline, and a
   run of spaces alone between two of them, which is where a browser draws
   a space, so a space lost or added between a date and a tag reads as a
   difference (text set to keep its spaces, as pre does, is read the same
   way). */
async function screenOf(file, { browser, seed, tab, env, prep, clock, root, init, spaces }) {
  const Q = await open(file, { browser, clock: clock || '2026-10-24T10:00:00' });
  // A preview build (env), or a script run before the page's own (init, r59: an account service), takes a reload.
  if (env || init) { await Q.page.context().addInitScript(`${env ? `window.IRONLOG_ENV=${JSON.stringify(env)};` : ''}${init || ''}`); await Q.page.reload(); await Q.page.waitForTimeout(300); }
  const out = await Q.page.evaluate(async ([seed, tab, prep, rootId, spaces]) => {
    const L = window.__ironlog; const wait = ms => new Promise(r => setTimeout(r, ms));
    (new Function('L', seed))(L);
    L.ui.tab = tab; L.render(); await wait(120);
    if (prep) { await (new Function('L', 'return (async()=>{' + prep + '})()'))(L); await wait(150); }
    document.querySelectorAll('#view details').forEach(d => { d.open = true; });
    await wait(150);
    // The part of the page read: the tab (#view) unless another is named (r59: the week bar, a sheet).
    const view = document.getElementById(rootId || 'view');
    for (const el of view.querySelectorAll('input,select,textarea,option,details')) {
      if ('value' in el && el.tagName !== 'DETAILS' && el.tagName !== 'OPTION' && el.type !== 'file') el.setAttribute('p-value', el.value);
      if (el.type === 'checkbox') el.setAttribute('p-checked', String(el.checked));
      if (el.tagName === 'OPTION') el.setAttribute('p-selected', String(el.selected));
      if (el.tagName === 'DETAILS') el.setAttribute('p-open', String(el.open));
      if ('disabled' in el) el.setAttribute('p-disabled', String(el.disabled));
    }
    const byId = id => { const e = document.getElementById(id); return e ? e.textContent.trim() : '?'; };
    const ids = new Map(); const idOf = v => { if (!ids.has(v)) ids.set(v, '#' + ids.size); return ids.get(v); };
    const RID = new Set(['data-id', 'data-uid', 'data-did', 'data-sid', 'data-moveto']);
    // An element beside which a space shows: one laid out inline (a space beside a block, or at a block's edge, is not drawn; at an inline element's edge it is).
    const inl = e => !!e && getComputedStyle(e).display.startsWith('inline');
    const kidsOf = n => { const out = []; let txt = '', prev = null;
      const flush = next => {
        let t = txt.replace(/\s+/g, ' ');
        if (!spaces) t = t.trim();
        else { const lead = t.startsWith(' ') && (prev ? inl(prev) : inl(n)), trail = t.endsWith(' ') && (next ? inl(next) : inl(n)); t = t.trim(); t = t ? (lead ? ' ' : '') + t + (trail ? ' ' : '') : lead && trail ? ' ' : ''; }
        if (t) out.push(JSON.stringify(t)); txt = ''; };
      for (const c of n.childNodes) { if (c.nodeType === 3) txt += c.textContent; else if (c.nodeType === 1) { flush(c); out.push(walk(c)); prev = c; } }
      flush(null); return out; };
    /* Since r65 (the r63 audit's A-9) a fixed style is a u- class whose rule
       holds what the attribute held, in the same order (tests/r65.js section
       4 holds that it wins and loses where the attribute did). A screen is
       read with each such class put back as the style attribute it was, so a
       build before r65 and one after compare element by element and any
       other change still shows. */
    const UTIL = new Map();
    for (const st of document.querySelectorAll('style')) for (const m of st.textContent.matchAll(/\.(u-[\w-]+)\{([^}]*)\}/g)) UTIL.set(m[1], m[2].split(';').map(d => d.replace(/!important\s*$/, '').trim()).filter(Boolean).join(';'));
    const attrsOf = n => {
      const util = [...n.classList].filter(c => UTIL.has(c));
      if (!util.length) return [...n.attributes];
      const rest = [...n.classList].filter(c => !UTIL.has(c)).join(' ');
      const list = [...n.attributes].filter(a => a.name !== 'class').map(a => ({ name: a.name, value: a.value }));
      if (rest) list.push({ name: 'class', value: rest });
      list.push({ name: 'style', value: util.map(c => UTIL.get(c)).join(';') });
      return list;
    };
    const walk = n => {
      const canvas = n.tagName === 'CANVAS';
      const at = attrsOf(n).filter(a => !['value', 'checked', 'selected', 'open', 'disabled'].includes(a.name) && !(a.name === 'class' && !a.value.trim()) && !(a.name === 'id' && /^lt/.test(a.value)) && !(canvas && ['width', 'height', 'style'].includes(a.name)))
        .map(a => a.name === 'aria-labelledby' ? `${a.name}=>${byId(a.value)}` : a.name === 'class' ? `class=${JSON.stringify(a.value.trim().split(/\s+/).sort().join(' '))}` : RID.has(a.name) ? `${a.name}=${idOf(a.value)}` : `${a.name}=${JSON.stringify(a.value)}`).sort();
      return `<${n.tagName.toLowerCase()}${at.length ? ' ' + at.join(' ') : ''}>${canvas ? '' : kidsOf(n).join('')}</${n.tagName.toLowerCase()}>`;
    };
    // The version with its build (Settings, Diagnostics), and the menu's own line, "Version 2.16" (r62's sheets are compared with r61's).
    const ver = t => t.replace(/\d+\.\d+ \(build \d{4}\.\d{2}\.\d{2}-r[\d.]+\)/gi, 'VERSION').replace(/\bVersion \d+\.\d+\b/g, 'Version VERSION');
    return { tree: kidsOf(view).map(ver), text: ver(view.innerText.replace(/[ \t]+/g, ' ').replace(/\s*\n\s*/g, '\n').trim()) };
  }, [seed, tab, prep || '', root || '', !!spaces]);
  out.errors = Q.errors.slice();
  await Q.page.context().close();
  return out;
}
/* The first place two screens read by screenOf differ, with the text around
   it on each side, or null when they are the same. */
function screenDiff(a, b) {
  const n = Math.max(a.tree.length, b.tree.length);
  for (let i = 0; i < n; i++) if (a.tree[i] !== b.tree[i]) { const x = a.tree[i] || '', y = b.tree[i] || ''; let j = 0; while (j < x.length && x[j] === y[j]) j++; return { at: i, before: x.slice(Math.max(0, j - 160), j + 200), now: y.slice(Math.max(0, j - 160), j + 200) }; }
  return a.text === b.text ? null : { text: true, before: a.text.slice(0, 400), now: b.text.slice(0, 400) };
}
/* What a screen drawn on the current build must never show (CL-3, 2.40: the screen comparisons with old builds became
   this check on every state they drew): a value that leaked from code into the page as text or an attribute, read
   from screenOf's reading. Returns each place found, with some text around it. */
function screenLeaks(shot) {
  const bad = /\bundefined\b|\bNaN\b|\[object Object\]|\bInfinity\b|\bnull\b(?=["<\s])/;
  const out = [];
  // An error's own message, which the crash screen and the error log show on purpose, is not a leak.
  const shown = t => t.replace(/\b\w*Error: [^"\n<]*/g, '');
  for (const t0 of [...shot.tree, shot.text]) { const t = shown(t0); const m = bad.exec(t); if (m) out.push(t.slice(Math.max(0, m.index - 80), m.index + 80)); }
  return out;
}
/* The workout's Workout sheet (2.81, V 2026-12-02): the date, Check-in, Short on time, Bodyweight, Save for later
   and Discard live there, opened from the button beside the workout's name. wkOp taps one of them as a lifter does;
   wkDate sets the workout's date in the sheet's field (or the field on the screen, a past workout's or an edit's). */
async function wkOp(page, op) {
  await page.click('#view [data-act="wkMenu"]');
  await new Promise(r => setTimeout(r, 200));
  await page.click(`#modal [data-op="${op}"]`);
  await new Promise(r => setTimeout(r, 250));
}
async function wkDate(page, v) {
  await page.evaluate(v => {
    const L = window.__ironlog;
    if (!document.querySelector('input[data-bind="draftDate"]')) L.ACT.wkMenu();
    const el = document.querySelector('input[data-bind="draftDate"]');
    el.value = v;
    el.dispatchEvent(new Event('change', { bubbles: true }));
    if (L.ui.modal && L.ui.modal.kind === 'wkmenu') L.ACT.mClose();
  }, v);
  await new Promise(r => setTimeout(r, 150));
}
/* The page joins a number to its unit with a no-break space where text is drawn (keepUnits, view.ts), so a line built
   from the engine's or a format's words, with a plain space, is compared with the screen as the page draws it. */
const asDrawn = s => String(s).replace(/(\d)\x20(lb|kg|km|mi|cm|min|sec)\b/g, '$1\u00a0$2');
/* Everything a lifter can read of their log: Today, Plan, History and Stats with every section open, and for each lift
   in it its own page with what is behind its i's, its records, and what the next workout asks. Two logs that should read alike are compared by this, so a
   number on any screen that differs is found (importing.js, whole-log.js). What is Recently Deleted is left out: it is
   a list of what isn't in the log. */
async function everyScreen(page) {
  return page.evaluate(async () => {
    const L = window.__ironlog,
      out = {};
    const was = { tab: L.ui.tab, folds: { ...L.ui.folds } };
    const plain = el => (el ? el.innerText.replace(/\s+/g, ' ').trim() : '');
    const settle = () => new Promise(r => setTimeout(r, 30));
    L.ui.modal = null;
    L.invalidate();
    for (const tab of ['today', 'program', 'history', 'dash']) {
      L.ui.tab = tab;
      L.ui.todayDay = null;
      for (const k of Object.keys(L.ui.folds)) delete L.ui.folds[k];
      L.render();
      for (const d of document.querySelectorAll('#view details')) d.open = true;
      await settle();
      out[tab] = plain(document.getElementById('view')).replace(/ Recently Deleted \d+(?= Import Workouts\b)/, '');
    }
    const lifts = [...new Set(L.state.sessions.flatMap(s => s.ex.map(b => b.exId)))].sort();
    for (const id of lifts) {
      const x = window.__t.lift(id);
      out[`${id}'s page`] = [x.text, x.tip, x.why, x.records].join(' ');
      // What it asks next, with its reason: numbers, so rounded past where kilograms and pounds differ by the last bit.
      out[`${id}'s next target`] = JSON.stringify(L.askLines(id, L.planFor(id)).lines.map(a => a.sg), (k, v) =>
        typeof v === 'number' ? Math.round(v * 1e4) / 1e4 : v
      ).replace(/[,{}"]+/g, ' ').trim();
    }
    L.ui.tab = was.tab;
    Object.assign(L.ui.folds, was.folds);
    L.render();
    return out;
  });
}
/** Where two readings of everyScreen differ: the screen and the words around the first difference on it. */
function screensApart(a, b) {
  const out = [];
  for (const k of new Set([...Object.keys(a), ...Object.keys(b)])) {
    const x = a[k] ?? '(none)',
      y = b[k] ?? '(none)';
    if (x === y) continue;
    let i = 0;
    while (i < x.length && x[i] === y[i]) i++;
    out.push({ where: k, one: x.slice(Math.max(0, i - 60), i + 90), other: y.slice(Math.max(0, i - 60), i + 90) });
  }
  return out;
}
/** The CSV of the log as the app saves it: exported from page `page`, read from the download its link starts, and the question after it closed. */
async function savedCsv(page) {
  const [d] = await Promise.all([page.waitForEvent('download'), page.evaluate(() => window.__ironlog.exportCSV())]);
  const text = require('fs').readFileSync(await d.path(), 'utf8');
  await page.evaluate(() => window.__ironlog.ACT.mClose());
  return text;
}
/** A line of a plan as written: "3x8-10", "1x5+" all-out, "1x5 top" marked the heaviest, "3x5 -10%" lighter, "1x5 85%" of the max. */
const setLine = t => {
  const m = t.trim().match(/^(\d+)x(\d+)(?:-(\d+))?(\+)?(?: (top)| -([\d.]+)%| ([\d.]+)%)?$/),
    o = { n: +m[1], lo: +m[2], hi: +(m[3] || m[2]) };
  if (m[4]) o.out = true;
  if (m[5]) o.top = true;
  if (m[6]) o.off = +m[6] / 100;
  if (m[7]) o.pc = +m[7] / 100;
  return o;
};
/** A plan as written: weeks between slashes, "~20%" a week that much lighter, and after "//" the sets of every week; `by`, the style that filled it in. */
const setPlan = (t, by) => {
  const lines = x => x.split(',').map(setLine),
    [w, every] = t.split(' // ');
  const weeks = w.split(' / ').map(x => {
    const m = x.match(/^(.*?)(?: ~(\d+)%)?$/);
    return { lines: lines(m[1]), ...(m[2] ? { off: +m[2] / 100 } : {}) };
  });
  return { weeks, ...(every ? { every: lines(every) } : {}), ...(by ? { by } : {}) };
};
/** Wendler's three weeks, as his 5/3/1 has them. */
const P531 = '1x5 65%, 1x5 75%, 1x5+ 85% / 1x3 70%, 1x3 80%, 1x3+ 90% / 1x5 75%, 1x3 85%, 1x1+ 95%';
/** A page of a made-up lifter on one day: `items`, [lift, sets, lowest reps, highest, rest, what else its plan has]; `sessions`, [date, [[lift, range, [[load, reps], ...], what else]]]; `max`, {lift: [load, the day typed]}. */
async function planPage(file, { items, more = [], sessions = [], max = {}, unit = 'lb', settings = {}, clock = '2026-12-23T18:32:00', bw = 180, ...o }) {
  const P = await open(file, { w: 390, h: 844, clock, rir: 'shipped', ...o });
  P.page.setDefaultTimeout(6000);
  await P.page.evaluate(
    ([items, more, sessions, max, unit, settings, bw]) => {
      const L = window.__ironlog,
        S = L.state,
        K = unit === 'kg' ? 1 : 0.45359237;
      Object.assign(S.settings, { onboarded: true, unit, timerMode: 'off', rirMode: 'off' }, settings);
      const item = ([exId, sets, repMin, repMax, rest, has], i) => ({ uid: 'u' + i, exId, sets, repMin, repMax, rir: 2, rest, ss: null, ...has });
      S.routines = [{ id: 'R1', name: 'Made Up', schedule: 'cycle', days: [{ id: 'D1', name: 'Day One', items: items.map(item) }, ...more.map((its, k) => ({ id: 'D' + (k + 2), name: 'Day ' + (k + 2), items: its.map((x, i) => item(x, `${k + 2}-${i}`)) }))] }];
      S.activeRoutineId = 'R1';
      for (const [id, [w, on]] of Object.entries(max)) Object.assign(S.exercises.find(e => e.id === id), { pmax: w * K, pmaxU: unit, pmaxOn: on });
      const saved = ([exId, rr, sets, more]) => ({ exId, rr, ...more, sets: sets.map(([w, r, x]) => ({ w: w * K, r, u: unit, ...x })) });
      S.sessions = sessions.map(([date, ex, di = 0]) => ({ id: 's' + date, date, dayIdx: di, dayId: 'D' + (di + 1), dayName: di ? 'Day ' + (di + 1) : 'Day One', routineId: 'R1', notes: '', durMin: 55, pw: 3, ex: ex.map(saved) }));
      if (bw) S.bodyweights = [{ id: 'b1', date: '2026-11-01', kg: bw * K }];
      for (const k of ['.installLater', '.tipWake', '.rirTip', '.iconSeen']) localStorage.setItem(L.KEY + k, '1');
      L.state = L.normalize(S);
      L.invalidate();
      L.saveNow();
      L.ui.tab = 'today';
      L.render();
    },
    [items, more, sessions, max, unit, settings, bw]
  );
  return P;
}
module.exports = { SOURCE, setLine, setPlan, P531, planPage, savedCsv, open, everyScreen, screensApart, tab, asDrawn, cspFix, build, PREVIEW_PROJECT, engine, ENGINE, touchDriver, offlineLoad, settle, settled, placeOf, sourceFiles, sourceTexts, screenOf, screenDiff, screenLeaks, wkOp, wkDate };
