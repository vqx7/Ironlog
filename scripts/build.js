// Builds the standalone installable app into dist/ from index.html, the page
// scripts/join.js builds from src/.
//
// This script copies it and changes only what a self-hosted, offline app
// needs: fonts and libraries served from the same site (a gym basement has
// no signal, and a CDN outage must not break logging), a web app manifest
// and icons so it installs to the home screen, and a service worker that
// keeps every file available offline.
//
// Usage: node scripts/build.js             (writes dist/, prints the file list)
//        node scripts/build.js --preview   (writes dist-preview/, the preview build)
//        node scripts/build.js --out <dir>  (writes there instead; either build)
//
// The preview build (r24) is the same app, published to a repository and an
// address of its own (config's PREVIEW_AT, 2.95.4, NEW-389), so nothing in it
// can read the live app's sign-in or log. Until then it sat under the live
// app, sharing its storage; it keeps the storage keys (IRONLOG_ENV, read by
// index.html and cloud.js), cache names, name and icons of its own it was
// given for that, so the two are never taken for each other. The live build
// leaves a page at the old address, /preview/, that says where it went.
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');


const ROOT = path.join(__dirname, '..');
const PREVIEW = process.argv.includes('--preview');
// --out <dir> writes somewhere else (tests/hygiene.js checks the build in a
// temporary directory while the browser suites use dist/ beside it).
const OUT = process.argv.indexOf('--out') >= 0 ? process.argv[process.argv.indexOf('--out') + 1] : null;
const DIST = OUT ? path.resolve(OUT) : path.join(ROOT, PREVIEW ? 'dist-preview' : 'dist');
// The name, the build and the storage identifier come from src/app/config.ts
// (r49), the one place they are defined.
const cfg = require('./config');
// Cache names: the live worker deletes every old cache starting with the
// storage identifier and "-", so the preview's caches must never start with it.
const CACHE_PREFIX = PREVIEW ? 'ilpreview-' : `${cfg.STORAGE_ID}-`;
const NM = path.join(ROOT, 'node_modules');
const src = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');

function must(cond, msg) { if (!cond) { console.error('build: ' + msg); process.exit(1); } }
function replaceOnce(text, a, b, what) {
  const n = text.split(a).length - 1;
  must(n === 1, `expected exactly one ${what}, found ${n}`);
  return text.replace(a, b);
}

// index.html carries the build in a meta tag written from config, so a page
// left unjoined after a change to config is caught here.
must(!'ilpreview-'.startsWith(`${cfg.STORAGE_ID}-`), 'the preview\'s cache prefix starts with the live one, so the live worker would delete it');
const version = cfg.APP_VERSION;
must(version && src.includes(`<meta name="app-build" content="${version}">`), `index.html is not built from src/ for ${version}: run npm run join`);

fs.rmSync(DIST, { recursive: true, force: true });
for (const d of ['vendor', 'fonts', 'icons']) fs.mkdirSync(path.join(DIST, d), { recursive: true });

// Libraries: the versions src/app/config.ts names and package.json pins
// (tests/hygiene.js holds the two equal), the same the page loads from the CDNs.
fs.copyFileSync(path.join(NM, 'chart.js/dist/chart.umd.js'), path.join(DIST, 'vendor/chart.umd.js'));
fs.copyFileSync(path.join(NM, 'sortablejs/Sortable.min.js'), path.join(DIST, 'vendor/Sortable.min.js'));
// three.js for the 3D body; the app loads it only when 3D is first opened.
fs.copyFileSync(path.join(NM, 'three/build/three.module.min.js'), path.join(DIST, 'vendor/three.module.min.js'));

// Accounts and cloud sync (Supabase), only when supabase.config.json exists.
// It holds the project URL and the publishable key, both public by design:
// the database's row level security decides what each signed-in person can
// read. The secret key never goes anywhere near this repo.
// The preview's accounts are its own (2.95.5, items 23 and 84): the test project's, whose address and publishable key the
// workflow gives as it builds (PREVIEW_SUPABASE_URL, PREVIEW_SUPABASE_KEY), never the live project's. A preview built
// without them does not build, so code nobody has merged never meets a real account.
const CFG_FILE = path.join(ROOT, 'supabase.config.json');
const liveCfg = fs.existsSync(CFG_FILE) ? JSON.parse(fs.readFileSync(CFG_FILE, 'utf8')) : null;
const cloudCfg = PREVIEW ? { url: (process.env.PREVIEW_SUPABASE_URL || '').replace(/\/+$/, ''), key: process.env.PREVIEW_SUPABASE_KEY || '' } : liveCfg;
if (PREVIEW) {
  must(cloudCfg.url && cloudCfg.key, 'the preview needs its own project: PREVIEW_SUPABASE_URL and PREVIEW_SUPABASE_KEY');
  must(!liveCfg || (cloudCfg.url !== liveCfg.url && cloudCfg.key !== liveCfg.key), "the preview must never use the live app's accounts");
}
if (cloudCfg) {
  must(/^https:\/\/[a-z0-9-]+\.supabase\.co$/.test(cloudCfg.url || ''), 'the account settings: url must look like https://<project>.supabase.co');
  must(/^sb_publishable_/.test(cloudCfg.key || '') || /^eyJ/.test(cloudCfg.key || ''), 'the account settings: key must be the publishable (or legacy anon) key');
  must(!/secret|service_role/i.test(cloudCfg.key), 'the account settings: never the secret key');
  fs.copyFileSync(path.join(NM, '@supabase/supabase-js/dist/umd/supabase.js'), path.join(DIST, 'vendor/supabase.js'));
  // cloud.js gets the values it needs from src/app/config.ts written in at
  // build time (r49), not from a global set at run time: its sign-in storage
  // key must never come out as "undefined.auth". Every placeholder is filled
  // or the build stops: a name config defines, as a string that is not empty
  // or, since r64, a finite number (NET_MS, the time limit the account
  // library's requests share with the app's).
  const cloudJs = fs.readFileSync(path.join(ROOT, 'scripts/cloud-supabase.js'), 'utf8').replace(/\{\{(\w+)\}\}/g, (m, k) => {
    const v = Object.prototype.hasOwnProperty.call(cfg, k) ? cfg[k] : undefined;
    must((typeof v === 'string' && v) || (typeof v === 'number' && Number.isFinite(v)), `cloud-supabase.js: unknown placeholder ${m}`);
    return String(v);
  });
  fs.writeFileSync(path.join(DIST, 'cloud.js'), cloudJs);
}

// Fonts: the faces and weights the page asks Google Fonts for (src/app/config.ts),
// latin subset, from the @fontsource package named after each face.
const FONTS = [[cfg.FONT_DISPLAY, cfg.FONT_DISPLAY_WEIGHTS], [cfg.FONT_BODY, cfg.FONT_BODY_WEIGHTS]].map(([family, w]) => [family, family.toLowerCase().replace(/ /g, '-'), w.split(';').map(Number)]);
let css = '/* Self-hosted copies of the Google Fonts the app uses (SIL Open Font License). */\n';
for (const [family, dir, weights] of FONTS) {
  for (const w of weights) {
    const file = `${dir}-latin-${w}-normal.woff2`;
    fs.copyFileSync(path.join(NM, '@fontsource', dir, 'files', file), path.join(DIST, 'fonts', file));
    css += `@font-face{font-family:'${family}';font-style:normal;font-weight:${w};font-display:swap;src:url(${file}) format('woff2');unicode-range:U+0000-00FF,U+0131,U+0152-0153,U+02BB-02BC,U+02C6,U+02DA,U+02DC,U+0304,U+0308,U+0329,U+2000-206F,U+20AC,U+2122,U+2191,U+2193,U+2212,U+2215,U+FEFF,U+FFFD}\n`;
  }
}
fs.writeFileSync(path.join(DIST, 'fonts/fonts.css'), css);

// Icons, made by scripts/icons.py into assets/.
const ICONS = ['icon-192.png', 'icon-512.png', 'icon-maskable-512.png', 'apple-touch-icon.png', 'favicon-64.png'];
const ICON_DIR = path.join(ROOT, 'assets', PREVIEW ? 'preview' : '');
for (const f of ICONS) fs.copyFileSync(path.join(ICON_DIR, f), path.join(DIST, 'icons', f));
const NAME = PREVIEW ? cfg.PREVIEW_NAME : cfg.APP_NAME;
const SHORT = PREVIEW ? cfg.PREVIEW_LABEL : cfg.APP_NAME;

let html = src;
// Fonts from this site instead of Google.
html = replaceOnce(html, `<link rel="preconnect" href="${cfg.FONTS_ORIGIN}">\n`, '', 'Google Fonts preconnect');
html = replaceOnce(html, `<link rel="preconnect" href="${cfg.FONT_FILES_ORIGIN}" crossorigin>\n`, '', 'gstatic preconnect');
html = replaceOnce(html, `<link href="${cfg.FONTS_CSS}" rel="stylesheet">`, '<link rel="stylesheet" href="fonts/fonts.css">', 'Google Fonts style sheet');
// Nothing on the page still reaches Google Fonts: no tag, no @import in the
// styles, anywhere outside the inline scripts. The app script holds config's
// values as text, which fetch nothing (r51; the r51 review found a check
// limited to <link> tags passed an @import). Read as a browser would: CSS
// escapes (\67 for g, \. for .) and URL escapes (%2e) decoded, in any case.
{
  const outside = html.replace(/<script>[\s\S]*?<\/script>/g, '')
    .replace(/\\([0-9a-fA-F]{1,6})\s?/g, (m, h) => String.fromCodePoint(parseInt(h, 16)))
    .replace(/\\(.)/g, '$1')
    .replace(/%([0-9a-fA-F]{2})/g, (m, h) => String.fromCharCode(parseInt(h, 16)))
    .toLowerCase();
  must(![cfg.FONTS_ORIGIN, cfg.FONT_FILES_ORIGIN].some(o => outside.includes(o.toLowerCase().replace(/^https:/, ''))), 'Google Fonts link still present');
}
// Libraries: this build's own copy alone. Its policy (below) refuses script from anywhere else, so a CDN listed
// after the copy could never load here, and a failed copy tried two refused addresses after it (r60, PENDING 346 c;
// three.js the same since r59).
const urlList = urls => urls.map(u => `'${u}'`).join(',');
html = replaceOnce(html, `loadScript([${urlList(cfg.SORTABLE_URLS)}],`, `loadScript(['vendor/Sortable.min.js'],`, 'Sortable loader');
html = replaceOnce(html, `loadScript([${urlList(cfg.CHART_URLS)}],`, `loadScript(['vendor/chart.umd.js'],`, 'Chart.js loader');
// three.js needs no edit here since r49: src/app/config.ts lists the
// installed app's own copy, and since r59 only it, whenever IRONLOG_APP is set (head script).
/* The Claude artifact was retired on 2026-09-27 (OWNER.md), so in r46 the
   features that only ran there (debriefs, Ask Claude, suggested swaps, Claude
   reading typed sets) left the source as well, rather than being stripped out
   of every build. The checks stay: they cost nothing and would catch any of it
   coming back. */
for (const w of ['AI_STYLE', 'aiDigest', 'debriefPrompt', 'Ask Claude', 'Debrief with Claude', 'Reading with Claude', 'You are an experienced', 'window.claude.use(\'sample\')', '/*ai{', '/*}ai'])
  must(!html.includes(w), `Claude feature text in the build: ${w}`);
// Install metadata.
// IRONLOG_APP marks the installable build, so the app can offer to install
// itself. The browser's install offer (Android and desktop Chrome) can fire
// before the app's own script runs, so it is caught here, first thing, and
// kept until the lifter taps Install.
const head = `<script>window.IRONLOG_APP=true;${PREVIEW ? "window.IRONLOG_ENV='preview';" : ''}window.__installEvt=null;
window.addEventListener('beforeinstallprompt',e=>{e.preventDefault();window.__installEvt=e;if(window.ironlogInstallReady)window.ironlogInstallReady();});
window.addEventListener('appinstalled',()=>{window.__installEvt=null;if(window.ironlogInstallReady)window.ironlogInstallReady();});</script>
<meta name="theme-color" content="${cfg.DARK_BG}">
<meta name="color-scheme" content="dark light">
<meta name="apple-mobile-web-app-capable" content="yes">
<meta name="mobile-web-app-capable" content="yes">
<meta name="apple-mobile-web-app-status-bar-style" content="black-translucent">
<meta name="apple-mobile-web-app-title" content="${SHORT}">
<meta name="description" content="Log lifting sessions, track progress and plan training. Works offline.">
<link rel="manifest" href="manifest.webmanifest">
<link rel="icon" type="image/png" href="icons/favicon-64.png">
<link rel="apple-touch-icon" href="icons/apple-touch-icon.png">
`;
html = replaceOnce(html, `<title>${cfg.APP_NAME}</title>\n`, `<title>${NAME}</title>\n` + head, 'title');
// The cloud script runs before the app's own script, so cloudProvider() finds
// window.ironlogCloud on its first check.
if (cloudCfg) html = replaceOnce(html, '</head>', `<script>window.IRONLOG_SUPABASE=${JSON.stringify({ url: cloudCfg.url, key: cloudCfg.key })};</script>
<script src="vendor/supabase.js"></script>
<script src="cloud.js"></script>
</head>`, 'closing head tag');
// Offline: register the service worker. The app itself asks the browser to keep
// the site's storage, in every build, once a visit at its first save (storage.ts).
//
// Updates: a new version downloads in the background and then waits. The page
// is told (ironlogUpdateReady) and shows "Update ready"; tapping Update
// calls ironlogApplyUpdate, which lets the waiting worker take over, and the
// page reloads once it has: because Update was tapped, whatever controlled the
// page when it opened (r64, the r63 audit's F4: it reloaded only when a worker
// controlled the page at open, so on an app installed in the same visit, which
// iOS keeps open for days, Update cleared the bar and the old build stayed).
// It never reloads by itself: a first install taking over, or another window's
// update, leaves the page as it is. An update is a waiting worker other than the
// one in control: on a first install WebKit can show the new worker as both at
// once as its installed step is heard, and read as an update it showed "Update
// ready" on a phone that had just installed (NEW-145). Its errors go to the app's error log through
// window.ironlogLog (r65, the r63 audit's A-12: they were dropped), but for an
// update check that fails offline, which is expected and tried again. The check also runs whenever the app comes back
// to the foreground, because an installed iPhone app is often resumed rather
// than relaunched and would otherwise not look for updates for days.
const boot = `<script>
/* Standalone build only. */
if('serviceWorker' in navigator&&(location.protocol==='https:'||location.hostname==='localhost'||location.hostname==='127.0.0.1')){
  let tapped=false,reloading=false;
  navigator.serviceWorker.addEventListener('controllerchange',()=>{if(tapped&&!reloading){reloading=true;location.reload();}});
  window.addEventListener('load',()=>{navigator.serviceWorker.register('sw.js').then(reg=>{
    const offer=()=>{const w=reg.waiting,c=navigator.serviceWorker.controller;if(w&&c&&w!==c&&window.ironlogUpdateReady)window.ironlogUpdateReady();};
    window.ironlogApplyUpdate=()=>{tapped=true;if(reg.waiting)reg.waiting.postMessage('skipWaiting');else location.reload();};
    reg.addEventListener('updatefound',()=>{const w=reg.installing;if(w)w.addEventListener('statechange',()=>{if(w.state==='installed')offer();});});
    offer();
    document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='visible')reg.update().catch(()=>{/* Offline or the site not answering: expected, and the check runs again when the app comes back. */});});
  }).catch(e=>{if(window.ironlogLog)window.ironlogLog('sw-register',e);});});
}
</script>
`;
html = replaceOnce(html, '</body>', boot + '</body>', 'closing body tag');
/* Content Security Policy (r29, item 128): defense in depth. If a bug ever
   let someone else's text run as script (as the reports inbox could have
   before the r29 audit), the page still could not load script from anywhere
   but this site, or send data anywhere but this site, the Supabase project,
   and Have I Been Pwned's range API. Each inline script is allowed by its
   hash, computed last so it matches what ships. Styles stay 'unsafe-inline':
   the app sets style attributes throughout, and CSS cannot send data out
   without an allowed address. The CDN fallbacks in the loaders are left out
   on purpose: this build ships its own copies. A meta tag cannot set
   frame-ancestors, and GitHub Pages sends no such header, so since r66 the app
   refuses to start inside another page's frame itself (src/app/main.ts, and
   the account script; PENDING 378, tests/r66s.js): a framing page on the same
   site would share the log's storage, and any framing page could lay its own
   buttons over the app's. */

const hashes = [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].map(m => `'sha256-${crypto.createHash('sha256').update(m[1], 'utf8').digest('base64')}'`);
must(hashes.length >= 3, 'expected the head, app and boot inline scripts');
const sbHost = cloudCfg ? cloudCfg.url.replace(/^https:\/\//, '') : null;
/* The sign-up bot check (r66, PENDING 378; src/app/captcha.ts): Cloudflare Turnstile's script, and the frame it
   draws its check in, come from its own site. Allowed only when config.ts has a site key: as shipped the key is
   empty, the app loads nothing from there, and the policy allows no other site for script or frames. */
const ts = cfg.TURNSTILE_SITE_KEY ? ` ${cfg.TURNSTILE_ORIGIN}` : '';
must(!cfg.TURNSTILE_SITE_KEY || /^[\w-]{10,100}$/.test(cfg.TURNSTILE_SITE_KEY), 'TURNSTILE_SITE_KEY must be a Turnstile site key (the public one), letters, digits, _ and -');
must(!/secret/i.test(cfg.TURNSTILE_SITE_KEY), 'TURNSTILE_SITE_KEY: never the secret key');
const csp = [
  "default-src 'self'",
  `script-src 'self' ${hashes.join(' ')}${ts}`,
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob:",
  "font-src 'self'",
  `connect-src 'self'${sbHost ? ` https://${sbHost} wss://${sbHost}` : ''} ${cfg.HIBP_ORIGIN}`,
  "worker-src 'self'",
  "manifest-src 'self'",
  "media-src 'self'",
  "object-src 'none'",
  `frame-src ${ts ? ts.trim() : "'none'"}`,
  "base-uri 'none'",
  "form-action 'none'"
].join('; ');
html = replaceOnce(html, '<meta charset="utf-8">\n', `<meta charset="utf-8">\n<meta http-equiv="Content-Security-Policy" content="${csp}">\n`, 'charset meta');
fs.writeFileSync(path.join(DIST, 'index.html'), html);

const manifest = {
  name: NAME, short_name: SHORT, description: 'Log lifting sessions, track progress and plan training. Works offline.',
  id: './', start_url: './', scope: './', display: 'standalone', orientation: 'portrait',
  background_color: cfg.DARK_BG, theme_color: cfg.DARK_BG, categories: ['health', 'fitness', 'sports'],
  icons: [
    { src: 'icons/icon-192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
    { src: 'icons/icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
    { src: 'icons/icon-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' }
  ]
};
fs.writeFileSync(path.join(DIST, 'manifest.webmanifest'), JSON.stringify(manifest, null, 2));

// Everything the app needs, precached. The cache name carries a hash of the
// contents, so any change ships as a new cache and the old one is dropped.
const files = ['./', 'index.html', 'manifest.webmanifest', 'fonts/fonts.css',
  ...fs.readdirSync(path.join(DIST, 'fonts')).filter(f => f.endsWith('.woff2')).map(f => 'fonts/' + f),
  'vendor/chart.umd.js', 'vendor/Sortable.min.js', 'vendor/three.module.min.js', ...(cloudCfg ? ['vendor/supabase.js', 'cloud.js'] : []), ...ICONS.map(f => 'icons/' + f)];
const h = crypto.createHash('sha256');
for (const f of files) if (f !== './') h.update(fs.readFileSync(path.join(DIST, f)));
const cacheName = `${CACHE_PREFIX}${version}-${h.digest('hex').slice(0, 10)}`;
const sw = `/* ${cfg.APP_NAME} service worker. Generated by scripts/build.js; do not edit. */
const CACHE=${JSON.stringify(cacheName)};
const FILES=${JSON.stringify(files)};
/* A first install takes over at once. An update installs and then waits until
   the page says the lifter tapped Update (or every window of the app has
   closed), so a version never changes under a session in progress.
   Files are fetched past the browser's HTTP cache: GitHub Pages lets a file be
   cached for 10 minutes, so a plain fetch right after a publish could store
   the previous index.html under the new version's name. */
self.addEventListener('install',e=>{e.waitUntil(caches.open(CACHE).then(c=>c.addAll(FILES.map(f=>new Request(f,{cache:'reload'})))));});
self.addEventListener('message',e=>{if(e.data==='skipWaiting')self.skipWaiting();});
self.addEventListener('activate',e=>{e.waitUntil(caches.keys().then(ks=>Promise.all(ks.filter(k=>k.startsWith(${JSON.stringify(CACHE_PREFIX)})&&k!==CACHE).map(k=>caches.delete(k)))).then(()=>self.clients.claim()));});
/* Same-site files come from this version's cache, so the app opens instantly
   and offline, and the page always matches the files cached with it. A new
   version arrives only as a new worker with its own cache (the name carries a
   hash of every file), never by rewriting this one. Other sites (the CDN
   fallbacks) go to the network untouched, and so does preview/, the page left
   where the preview was, whose own worker takes the old preview's away. */
const OWN=new URL('./',self.registration.scope).pathname;
self.addEventListener('fetch',e=>{
  const r=e.request;if(r.method!=='GET')return;
  const u=new URL(r.url);if(u.origin!==location.origin)return;
  ${PREVIEW ? '' : "if(u.pathname.startsWith(OWN+'preview/'))return;"}
  /* Only the app's own page is answered with the app (r45 review: every
     same-origin navigation was, so Open-source licenses opened the app in
     the new tab instead of LICENSES.txt). Other paths go cache, then network. */
  if(r.mode==='navigate'&&(u.pathname===OWN||u.pathname===OWN+'index.html')){
    e.respondWith(caches.open(CACHE).then(async c=>(await c.match('index.html'))||fetch(r).catch(()=>new Response('Offline',{status:503}))));
    return;
  }
  e.respondWith(caches.match(r,{ignoreSearch:true}).then(hit=>hit||fetch(r)));
});
`;
fs.writeFileSync(path.join(DIST, 'sw.js'), sw);
// The libraries and fonts copied above are MIT and SIL Open Font License
// works, and lit-html, bundled into the page, a BSD-3-Clause one; each
// license asks for its notice to travel with every copy.
// The page built from src/ loads them from their CDNs, which carry the
// notices; this build serves its own copies, so their license texts are
// served beside them.
{
  const LIC = [
    [`Chart.js ${cfg.CHART_VERSION}`, 'chart.js/LICENSE.md'],
    [`SortableJS ${cfg.SORTABLE_VERSION}`, 'sortablejs/LICENSE'],
    [`three.js ${cfg.THREE_VERSION}`, 'three/LICENSE'],
    // Bundled into the page itself (r57), so its notice travels with the page too.
    [`lit-html ${require('../package.json').devDependencies['lit-html']}`, 'lit-html/LICENSE'],
    // tslib's helpers are compiled into each of the connector's packages. Its license (0BSD) asks for no notice; it is
    // listed so the file names every package whose code the page serves.
    ...(cloudCfg ? [['supabase-js', '@supabase/supabase-js/LICENSE'], ['@supabase/auth-js', '@supabase/auth-js/LICENSE'], ['@supabase/functions-js', '@supabase/functions-js/LICENSE'], ['@supabase/postgrest-js', '@supabase/postgrest-js/LICENSE'], ['@supabase/realtime-js', '@supabase/realtime-js/LICENSE'], ['@supabase/storage-js', '@supabase/storage-js/LICENSE'], ['@supabase/phoenix', '@supabase/phoenix/LICENSE.md'], ['iceberg-js', 'iceberg-js/LICENSE'], ['tslib', 'tslib/LICENSE.txt']] : []),
    ...FONTS.map(([family, dir]) => [`${family} (font)`, `@fontsource/${dir}/LICENSE`]),
    // Six small icons drawn with Lucide's path data (2.92, item 116): its notice, kept in the repository since the app
    // copies the drawings, not the package.
    ['Lucide icons', 'repo:assets/licenses/lucide-icons.txt'],
  ];
  let txt = `${NAME} uses these open-source works, each under its own license, reproduced in full below.\n`;
  for (const [name, rel] of LIC) {
    const f = rel.startsWith('repo:') ? path.join(ROOT, rel.slice(5)) : path.join(NM, rel);
    must(fs.existsSync(f), `license file missing: ${rel}`);
    txt += `\n\n==== ${name} ====\n\n${fs.readFileSync(f, 'utf8').trim()}\n`;
  }
  fs.writeFileSync(path.join(DIST, 'LICENSES.txt'), txt);
}
fs.writeFileSync(path.join(DIST, '.nojekyll'), '');
/* Crawlers (r66, PENDING 378, V: "keep AI crawlers off the site"; item 6, V 2026-12-13): every known AI crawler is
   asked by name to stay off the whole site, since some read only a group that names them. Search engines may read the
   pages, because a crawler turned away never sees the page's own robots tag (src/01-head.html, noindex), and a search
   engine that cannot read it can still list the bare address. robots.txt is a request a well-behaved crawler honors, not a lock: what protects a
   log is that it is never on the site at all (it lives on the phone and, signed in, in the account behind its
   sign-in). The live build's file is the site's, at its root; the preview's, in a folder of its own site, changes
   nothing but is kept the same so the two builds match. Not precached: the app never reads it. */
{
  const AI_CRAWLERS = ['GPTBot', 'ChatGPT-User', 'OAI-SearchBot', 'ClaudeBot', 'Claude-Web', 'Claude-User', 'Claude-SearchBot', 'anthropic-ai', 'Google-Extended', 'CCBot', 'PerplexityBot', 'Perplexity-User', 'Bytespider', 'Applebot-Extended', 'meta-externalagent', 'meta-externalfetcher', 'FacebookBot', 'Amazonbot', 'cohere-ai', 'Diffbot', 'ImagesiftBot', 'omgili', 'Timpibot', 'YouBot', 'DuckAssistBot', 'MistralAI-User'];
  const robots = `# ${cfg.APP_NAME}: nothing here to index. Every AI crawler stays off; search engines may read the pages, which ask not to be indexed.\n` +
    AI_CRAWLERS.map(a => `User-agent: ${a}\nDisallow: /\n`).join('\n') + '\nUser-agent: *\nDisallow:\n';
  fs.writeFileSync(path.join(DIST, 'robots.txt'), robots);
}
fs.writeFileSync(path.join(DIST, '404.html'), `<!doctype html><meta charset="utf-8"><meta http-equiv="refresh" content="0; url=./"><title>${NAME}</title>`);
/* Where the preview was until 2.95.4 (NEW-389): a page that says where it went, and a worker in the place of the old
   preview's. A phone with the old preview still opens it from that worker's offline copy, asks for the worker again as
   it opens, and gets this one: it clears the old preview's offline copies (never the live app's), takes itself away
   and loads the page anew, from the site. The old preview's own log stays on the phone, read by nothing. */
if (!PREVIEW) {
  const old = path.join(DIST, 'preview');
  fs.mkdirSync(old);
  fs.writeFileSync(
    path.join(old, 'index.html'),
    `<!doctype html>
<html lang="en">
<meta charset="utf-8">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; base-uri 'none'; form-action 'none'">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex">
<meta name="color-scheme" content="dark">
<title>${cfg.PREVIEW_NAME} has moved</title>
<style>body{margin:0;min-height:100vh;display:grid;place-content:center;gap:16px;padding:24px;box-sizing:border-box;background:${cfg.DARK_BG};color:#fff;font:16px/1.5 system-ui,sans-serif}h1{margin:0;font-size:24px}p{margin:0;max-width:36ch}a{color:inherit;display:block;padding:14px 16px;border:1px solid;border-radius:12px;text-align:center;font-weight:600;text-decoration:none}</style>
<h1>The preview has moved</h1>
<p>Open it at its new address and add it to your Home Screen from there. You can remove this one.</p>
<a href="${cfg.PREVIEW_AT}">Open the Preview</a>
<a href="../">Open ${cfg.APP_NAME}</a>
</html>
`
  );
  fs.writeFileSync(
    path.join(old, 'sw.js'),
    `/* ${cfg.APP_NAME}: takes the old preview's worker away. Generated by scripts/build.js; do not edit. */
self.addEventListener('install',()=>self.skipWaiting());
self.addEventListener('activate',e=>{e.waitUntil(caches.keys()
  .then(ks=>Promise.all(ks.filter(k=>k.startsWith('ilpreview-')).map(k=>caches.delete(k))))
  .then(()=>self.registration.unregister())
  .then(()=>self.clients.matchAll({type:'window'}))
  .then(cs=>Promise.all(cs.map(c=>c.navigate(c.url)))));});
`
  );
}

console.log(`built ${path.basename(DIST)}/ for ${version} (${cacheName})`);
for (const f of ['index.html', 'sw.js', 'manifest.webmanifest', ...files.filter(f => f !== './' && f !== 'index.html' && f !== 'manifest.webmanifest')]) {
  console.log('  ' + f.padEnd(52) + fs.statSync(path.join(DIST, f)).size.toLocaleString() + ' B');
}
