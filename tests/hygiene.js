// Source hygiene (r42, V: "clean up and optimize what we have", "don't
// hardcode"). Reads the repo, not the page, so it fails at the first sign of
// the kinds of cruft that slipped through earlier sweeps:
// 1. Every file in tests/ is a suite tests/run.js runs, or a helper one of them
//    requires. One-off debug scripts (two sat on main until r42) fail here.
// 2. No CSS selector is defined twice in the same block of src/02-style.css
//    (top level, or inside one @media). A second copy silently overrides the
//    first and hides what a rule really does; eight sat there until r42.
//    Since r65 no style attribute in src/ has fixed text: it is a class in the
//    stylesheet, each defined one used and each used one defined.
// 3. Estimated minutes are worded in one place, `estMin`. A "~N min" or an
//    "about N min" typed into any other template is how r42's first build
//    missed one spot ("About 40 min after the change").
// 4. One source for every value that names or identifies the app (r49, V:
//    "don't hardcode", asked again and again): the name, the domain and the
//    build exist only in src/app/config.ts. Everything else reads them, and a
//    copy typed anywhere in code, markup or the scripts fails here. Comments
//    may still say the name; they are prose, not values.
// 5. The module boundary (r49, ARCHITECTURE.md): src/app/ imports only
//    itself and lit-html, and the typed modules pass the TypeScript checker.
//    Since r63 the legacy script is gone: src/ holds no script outside
//    src/app/, and no module but the page's start (main.ts) runs anything
//    as it is imported.
// 6. Nothing behind the model's back (r52, ARCHITECTURE.md phase 3b): the
//    engine and the analytics read the log, the date and their caches only
//    through the model they are given, all the way down.
// 7. One name for every number (r61): in src/app/, a number past 0, 1 and 2
//    is part of a named constant declared at the top of a module.
// 8. index.html is what src/ builds to, byte for byte (moved here from
//    tests/r36.js in 2.40, CL-3, when that comparison of old builds retired):
//    every suite reads index.html, so one edited by hand, or src/ edited
//    without npm run join, would be tested in place of the source.
// 9. The records read from the code (2.92): the inventory, the module map, the rules register, the glossary, the
//    check-in briefs and CLAUDE.md.
// 10. One Undo rule (2.93): every message that says something was removed, deleted, discarded, cleared or filled
//    offers Undo, but the exceptions the rules register lists; read from the message registry since 2.94.
// 11. One message system (2.94): every message is declared in the registry (src/app/messages.ts) and raised only
//    through it; every message in it is raised somewhere.
// 17 and 18. What stays out of this public repository: V's private notes, and any mention of the people in V's life.
const fs = require('fs'); const path = require('path');
const ROOT = path.join(__dirname, '..');
// Every script file under src/: the typed modules in src/app/ (and any script beside the page parts, which section 5 refuses).
// src/app/ is read at any depth.
const appFiles = d => fs.readdirSync(path.join(ROOT, 'src', d), { withFileTypes: true }).flatMap(e => e.isDirectory() ? appFiles(d + '/' + e.name) : /\.ts$/.test(e.name) ? [d + '/' + e.name] : []);
const SRC_CODE = [...fs.readdirSync(path.join(ROOT, 'src')).filter(f => f.endsWith('.js')), ...appFiles('app')];
const cfg = require('../scripts/config');
// The top-level declarations of the legacy script in a published build: the
// function the bundle calls last, found strictly (tests/moved.js held each
// move to it until r54).
function legacyNames(file) {
  const acorn = require('acorn');
  const html = fs.readFileSync(path.join(ROOT, file), 'utf8');
  const app = [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].map(m => m[1]).reduce((a, b) => (b.length > a.length ? b : a), '');
  const top = acorn.parse(app, { ecmaVersion: 'latest' }).body.filter(st => !(st.type === 'ExpressionStatement' && st.directive));
  const call = st => st && st.type === 'ExpressionStatement' && st.expression.type === 'CallExpression' ? st.expression.callee : null;
  const outer = top.length === 1 && call(top[0]);
  const inner = outer && outer.body && outer.body.body;
  const legacy = inner && call(inner[inner.length - 1]);
  const out = new Set();
  for (const st of (legacy && legacy.body && legacy.body.body) || []) {
    if (st.type === 'FunctionDeclaration') out.add(st.id.name);
    else if (st.type === 'VariableDeclaration') for (const d of st.declarations) if (d.id.type === 'Identifier') out.add(d.id.name);
  }
  return out;
}
const fails = []; const ok = (c, m, x) => { if (!c) { fails.push(m); console.log('FAIL', m, x === undefined ? '' : JSON.stringify(x)); } else console.log('ok  ', m); };

// 1. Orphaned test files.
{
  const run = fs.readFileSync(path.join(__dirname, 'run.js'), 'utf8');
  const listed = new Set(); for (const m of run.matchAll(/const (?:suites|distSuites)=\[([^\]]*)\]/g)) for (const n of m[1].matchAll(/'([^']+)'/g)) listed.add(n[1]);
  const files = fs.readdirSync(__dirname).filter(f => f.endsWith('.js')).map(f => f.slice(0, -3));
  const required = new Set(['run']);
  for (const f of files) { const src = fs.readFileSync(path.join(__dirname, f + '.js'), 'utf8'); for (const m of src.matchAll(/require\('\.\/([^'.]+)(?:\.js)?'\)/g)) required.add(m[1]); }
  const orphans = files.filter(f => !listed.has(f) && !required.has(f));
  ok(orphans.length === 0, 'every file in tests/ is a suite run.js runs or a helper a suite requires', orphans);
  /* A new check goes in the suite of the feature it checks, never in a suite named for a release (V, 2026-11-10, CA-1 in
     PENDING.md): the suites named for a release as of 2.45 are listed here, to move into feature suites over time, and the
     list only shrinks. */
  const RELEASE_NAMED = new Set(['r21', 'r22', 'r23', 'r25', 'r27', 'r28', 'r29', 'r29b', 'r29c', 'r30', 'r31', 'r32', 'r33', 'r34', 'r34b', 'r35', 'r38', 'r39', 'r40', 'r41', 'r42', 'r43', 'r44', 'r45', 'r46', 'r47', 'r49', 'r53', 'r54', 'r54b', 'r55-1', 'r55', 'r56-2', 'r56', 'r57', 'r58', 'r59', 'r60', 'r61', 'r62', 'r63', 'r64', 'r64a', 'r64b', 'r65-2', 'r65', 'r66b', 'r66s', 'r67', 'r68', 'r68b', 'r69', 'r70', 'r71', 'r72', 'r73', 'r74', 'r76', 'r77', 'r78', 'r79', 'r80', 'r81', 'r81b', 'r82', 'r83', 'r84', 'r87', 'r88', 'r89']);
  const newRelease = files.filter(f => /^r\d/.test(f) && !RELEASE_NAMED.has(f));
  ok(newRelease.length === 0, 'no new suite is named for a release: a new check goes in the suite of the feature it checks', newRelease);
  ok([...RELEASE_NAMED].every(f => files.includes(f)), 'when a release-named suite moves into feature suites, its name leaves that list, so the list only shrinks', [...RELEASE_NAMED].filter(f => !files.includes(f)));
  // 2.95.7: on GitHub each run is in exactly one shard, a suite with no time kept yet included, and the longest shard is near its even share.
  const { share } = require('./shards');
  const namesOf = k => (run.match(new RegExp(`const ${k}=\\[([^\\]]*)\\]`)) || ['', ''])[1].match(/[^',]+/g) || [];
  const onDist = namesOf('distSuites'), runs = [...namesOf('suites').map(s => ({ s, env: onDist.includes(s) ? { IRONLOG_FILE: 'dist/index.html' } : {} })), { s: 'a-new-suite', env: {} }];
  for (const browser of ['chromium', 'webkit']) {
    const { shards, load } = share(runs, 8, browser), dealt = shards.flat(), even = load.reduce((a, b) => a + b, 0) / 8;
    ok(runs.length > 150 && onDist.length > 70 && onDist.every(s => namesOf('suites').includes(s)) && dealt.length === runs.length && runs.every(x => dealt.includes(x)) && Math.max(...load) <= even * 1.15, `every run is in exactly one of GitHub's eight shards, the longest near an even share (${browser}: ${Math.round(Math.max(...load) / 60)} min of ${Math.round(even / 60)})`, { runs: runs.length, dealt: dealt.length, load });
  }
  const missing = [...listed].filter(n => !files.includes(n));
  ok(missing.length === 0, 'every suite run.js names exists', missing);
  // r44: the suite table moved to tests/SUITES.md; it keeps a row for every suite.
  const md = fs.readFileSync(path.join(__dirname, 'SUITES.md'), 'utf8'); const rows = new Set([...md.matchAll(/^\| ([\w-]+) \|/gm)].map(m => m[1]));
  const noRow = [...listed].filter(n => !rows.has(n));
  ok(noRow.length === 0, 'every suite has a row in tests/SUITES.md', noRow);
  // r44: suites run side by side, so none runs scripts/build.js into dist/ itself (it deletes dist/ first); h.js build() does, only when a suite runs alone. Since r51 a suite may run it with --out into a directory of its own.
  const direct = files.filter(f => f !== 'h' && f !== 'run' && /scripts', 'build\.js'|build\.js'\]/.test(fs.readFileSync(path.join(__dirname, f + '.js'), 'utf8')) && !fs.readFileSync(path.join(__dirname, f + '.js'), 'utf8').includes("'--out'"));
  ok(direct.length === 0, 'no suite runs the build into dist/ itself; they call build() from tests/h.js, or build with --out into their own directory', direct);
  /* The page keeps a number and its unit on one line with a no-break space (keepUnits, view.ts). A plain space between them
     in a suite's pattern never matches a screen, and a pattern that must not match holds nothing: so a suite writes \s,
     which matches either. Patterns are read from the source's regular expressions, skipping comments and strings. */
  const UNIT_GAP = /(?:^\/|[^A-Za-z\s\\]) (?:\((?:\?:)?)?(?:min|kg|lb|sec|km|mi|cm)(?![A-Za-z])/;
  const patterns = src => {
    const out = []; let i = 0;
    const regexStart = j => { let k = j - 1; while (k >= 0 && (src[k] === ' ' || src[k] === '\t')) k--; return k < 0 || '(,=!&|?:[{;}\n+>'.includes(src[k]) || /(return|typeof)$/.test(src.slice(Math.max(0, k - 6), k + 1)); };
    while (i < src.length) {
      const c = src[i];
      if (c === '/' && src[i + 1] === '/') { const e = src.indexOf('\n', i); i = e < 0 ? src.length : e; continue; }
      if (c === '/' && src[i + 1] === '*') { i = src.indexOf('*/', i + 2) + 2; continue; }
      if (c === "'" || c === '"' || c === '`') { let j = i + 1; while (j < src.length && src[j] !== c) { if (src[j] === '\\') j++; j++; } i = j + 1; continue; }
      if (c === '/' && regexStart(i)) {
        let j = i + 1, cls = false;
        while (j < src.length && src[j] !== '\n') { if (src[j] === '\\') { j += 2; continue; } if (src[j] === '[') cls = true; else if (src[j] === ']') cls = false; else if (src[j] === '/' && !cls) break; j++; }
        if (src[j] === '/') { out.push(src.slice(i, j + 1)); i = j + 1; continue; }
      }
      i++;
    }
    return out;
  };
  // A pattern built from text (new RegExp('...')) is read the same way, its words up to the call's close on that line.
  const argOf = (src, i) => { let d = 1, k = i; while (k < src.length && d && src[k] !== '\n') { if (src[k] === '(') d++; else if (src[k] === ')') d--; k++; } return src.slice(i, k); };
  const built = src => [...src.matchAll(/new RegExp\(/g)].map(m => argOf(src, m.index + m[0].length)).filter(x => /(\}|\d|\)|\+|\])\x20(?:min|kg|lb|sec|km|mi|cm)(?![A-Za-z])/.test(x));
  const gaps = files.flatMap(f => { const t = fs.readFileSync(path.join(__dirname, f + '.js'), 'utf8'); return [...patterns(t).filter(r => UNIT_GAP.test(r)), ...built(t)].map(r => f + ': ' + r.slice(0, 80)); });
  ok(gaps.length === 0, 'no suite looks for a plain space between a number and its unit, which the page never draws (\\s matches its no-break space)', gaps);
}

// 2. Duplicated selectors, per block.
{
  // As the page holds it: its {{NAME}} placeholders filled (r51, the font names).
  const css = require('../scripts/join').fill(fs.readFileSync(path.join(ROOT, 'src/02-style.css'), 'utf8')).replace(/\/\*[\s\S]*?\*\//g, '');
  const stack = [{ name: 'top', sels: new Map() }]; let buf = ''; const dups = [];
  for (const ch of css) {
    if (ch === '{') {
      const head = buf.trim().replace(/\s+/g, ' '); buf = '';
      if (head.startsWith('@')) { stack.push({ name: head, sels: new Map(), at: true }); continue; }
      const blk = stack[stack.length - 1];
      if (blk.sels.has(head)) dups.push(`${blk.name} > ${head}`); else blk.sels.set(head, 1);
      stack.push({ name: head, rule: true });
    } else if (ch === '}') { buf = ''; stack.pop(); }
    else if (ch === ';' && !stack[stack.length - 1].rule) buf = '';
    else buf += ch;
  }
  ok(stack.length === 1, 'the stylesheet\'s braces balance');
  ok(dups.length === 0, 'no selector is defined twice in the same block of the stylesheet', dups);
  // Style lives in the stylesheet (r65, the r63 audit's A-9): a style attribute in the screens' markup carries only a
  // value worked out as the page is drawn (a bar's width, a colour); one with fixed text is a class in the stylesheet.
  const fixed = [];
  for (const f of SRC_CODE) fs.readFileSync(path.join(ROOT, 'src', f), 'utf8').split('\n').forEach((line, i) => { for (const m of line.matchAll(/\bstyle="([^"]*)"/g)) if (!m[1].includes('${')) fixed.push(`${f}:${i + 1} style="${m[1]}"`); });
  ok(fixed.length === 0, 'no style attribute with fixed text in src/: each is a class in the stylesheet', fixed);
  // Each of those classes (u-...) is used, and each used is defined, so none is left behind or missing.
  const defined = new Set([...css.matchAll(/\.(u-[\w-]+)\{/g)].map(m => m[1]));
  const used = new Set(SRC_CODE.flatMap(f => [...fs.readFileSync(path.join(ROOT, 'src', f), 'utf8').matchAll(/(?<![\w-])(u-[a-z0-9][\w-]*)/g)].map(m => m[1])));
  ok(defined.size > 0 && [...defined].every(c => used.has(c)) && [...used].every(c => defined.has(c)), `every one-off class in the stylesheet is used in src/, and every one used is defined (${defined.size})`, { unused: [...defined].filter(c => !used.has(c)), undefined: [...used].filter(c => !defined.has(c)) });
  /* The dark theme is two blocks the browser needs, one for a phone set to dark (the media query) and one for Settings'
     Dark, and so is each accent's dark pair: one set of values in two places, so a change to one that misses the other
     is refused here (the full review's P-3 a). Each accent's colour itself is written once (--acc-*), read by the
     accent in every theme and by its swatch (P-3 b). */
  const decls = body => body.split(';').map(x => x.trim()).filter(Boolean).sort().join(';');
  const blockOf = re => { const m = re.exec(css); return m ? decls(m[1]) : null; };
  const darkMedia = blockOf(/@media \(prefers-color-scheme:dark\)\{\s*:root:not\(\[data-theme="light"\]\)\{([^}]*)\}/);
  const darkSet = blockOf(/\n:root\[data-theme="dark"\]\{([^}]*)\}/);
  const pairs = ['blue', 'ember', 'pink', 'violet', 'cyan', 'red'].map(a => [a, blockOf(new RegExp(`:root\\[data-accent="${a}"\\]:not\\(\\[data-theme="light"\\]\\)\\{([^}]*)\\}`)), blockOf(new RegExp(`:root\\[data-accent="${a}"\\]\\[data-theme="dark"\\]\\{([^}]*)\\}`))]);
  ok(darkMedia && darkMedia === darkSet, 'the dark theme for a phone set to dark and for Settings\' Dark is one set of values', { darkMedia: (darkMedia || '').slice(0, 120), darkSet: (darkSet || '').slice(0, 120) });
  ok(pairs.every(([, a, b]) => a && a === b), 'each accent\'s dark values are one set, for a phone set to dark and for Settings\' Dark', pairs.filter(([, a, b]) => !a || a !== b).map(([n]) => n));
  /* Sunset Coast (2.77.1) is the same: its night palette one set in two places. Its day palette is the rule the night
     one overrides on a dark phone, so both name the same tokens, or a token only the day sets would show at night. */
  const sunDay = blockOf(/\n:root\[data-style="sunset"\]\{([^}]*)\}/);
  const sunMedia = blockOf(/:root\[data-style="sunset"\]:not\(\[data-theme="light"\]\)\{([^}]*)\}/);
  const sunSet = blockOf(/\n:root\[data-style="sunset"\]\[data-theme="dark"\]\{([^}]*)\}/);
  const names = b => (b || '').split(';').map(d => d.split(':')[0]).filter(n => n.startsWith('--')).sort().join();
  ok(sunMedia && sunMedia === sunSet, 'Sunset Coast\'s night palette is one set of values, for a phone set to dark and for Settings\' Dark', { sunMedia: (sunMedia || '').slice(0, 120), sunSet: (sunSet || '').slice(0, 120) });
  ok(sunDay && names(sunDay) === names(sunMedia), 'Sunset Coast\'s day and night palettes set the same tokens', { day: names(sunDay), night: names(sunMedia) });
  const swatchLiteral = [...css.matchAll(/\.sw-[\w-]+\{background:(#[0-9a-f]{3,8})/gi)].map(m => m[0]);
  ok(swatchLiteral.length === 0 && /--acc-volt:/.test(css), 'each accent\'s colour is written once (--acc-*), its Settings swatch reading it', swatchLiteral);
  // Every custom property the code sets on an element is read by a rule the page can show (the full review's P-4: the
  // rest timer wrote one for a bar every mode hid).
  const setProps = new Set(SRC_CODE.filter(f => f.endsWith('.ts')).flatMap(f => [...fs.readFileSync(path.join(ROOT, 'src', f), 'utf8').matchAll(/setProperty\(\s*'(--[\w-]+)'/g)].map(m => m[1])));
  const unread = [...setProps].filter(v => !new RegExp(`var\\(${v}[,)]`).test(css));
  ok(unread.length === 0, `every custom property the code sets is read by the stylesheet (${setProps.size})`, unread);
}

// 3. Minutes wording only from estMin.
{
  const hits = [];
  for (const f of SRC_CODE) {
    fs.readFileSync(path.join(ROOT, 'src', f), 'utf8').split('\n').forEach((line, i) => {
      // The definition itself (r51: in src/app/format.ts, laid out with spaces).
      if (/const estMin\s*=/.test(line)) return;
      // "about" before a number that ends the text or is followed by min or minutes;
      // "about ${load} for", "about ${n} reps" and the like are not minutes.
      if (/~\$\{/.test(line) || /[Aa]bout \$\{[^}]*\}\)?(\s*min\b|\s*minutes\b|`)/.test(line)) hits.push(`${f}:${i + 1}`);
    });
  }
  ok(hits.length === 0, 'estimated minutes are worded only by estMin ("~N min"), nowhere by hand', hits);
  const defs = SRC_CODE.filter(f => /const estMin\s*=/.test(fs.readFileSync(path.join(ROOT, 'src', f), 'utf8')));
  ok(defs.length === 1, 'estMin is defined once', defs);
}

// 4. One source for the name, the domain, the build and the storage id (r49).
{
  const acorn = require('acorn');
  const CONFIG = 'app/config.ts';
  const esc = t => t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  // Values that must exist only in config.ts, searched for in code and markup, never in comments.
  const banned = [
    ['the app name', new RegExp(esc(cfg.APP_NAME))],
    ['the site address', new RegExp(esc(cfg.SITE_HOST))],
    ['a build id', /\b\d{4}\.\d{1,2}\.\d{1,2}-r\d+(?:\.\d+)?\b/],
  ];
  // The storage id is also the start of identifiers (window.ironlogAuth,
  // IRONLOG_ENV), so it is looked for inside string, template and pattern
  // tokens only, where storage keys, backup marks and file names live, and
  // only where no letter follows it ("ironlog.v1", "ironlog-backup", "ironlog").
  const idInStrings = new RegExp(esc(cfg.STORAGE_ID) + '(?![A-Za-z_])');
  // A script's code with its comments removed, by the parser, so a URL's //
  // inside a string is never taken for a comment; and its literal tokens.
  const read = (txt, ts) => {
    if (ts) txt = require('esbuild').transformSync(txt, { loader: 'ts' }).code;
    const comments = [];
    const ast = acorn.parse(txt, { ecmaVersion: 'latest', sourceType: 'module', allowReturnOutsideFunction: true, allowImportExportEverywhere: true, onComment: (b, t, a, z) => comments.push([a, z]) });
    const keep = []; let last = 0; for (const [a, z] of comments) { keep.push(txt.slice(last, a)); last = z; } keep.push(txt.slice(last));
    const lits = []; for (const t of acorn.tokenizer(txt, { ecmaVersion: 'latest', sourceType: 'module', allowReturnOutsideFunction: true, allowImportExportEverywhere: true })) if (t.type === acorn.tokTypes.string || t.type === acorn.tokTypes.template || t.type === acorn.tokTypes.regexp) lits.push(txt.slice(t.start, t.end));
    return { code: keep.join(' '), lits, ast };
  };
  const files = [
    ...SRC_CODE.filter(f => f !== CONFIG).map(f => ['src/' + f, f.endsWith('.ts') ? 'ts' : 'js']),
    ...fs.readdirSync(path.join(ROOT, 'src')).filter(f => /\.(html|css)$/.test(f)).map(f => ['src/' + f, 'page']),
    // Every script, not a list of them (the r51 review added one the list never read).
    ...fs.readdirSync(path.join(ROOT, 'scripts')).filter(f => f.endsWith('.js')).map(f => ['scripts/' + f, 'js']),
  ];
  const texts = [];
  for (const [f, k] of files) {
    const raw = fs.readFileSync(path.join(ROOT, f), 'utf8');
    if (k === 'page') { const t = raw.replace(/<!--[\s\S]*?-->/g, '').replace(/\/\*[\s\S]*?\*\//g, ''); texts.push([f, { code: t, lits: [t] }]); }
    else texts.push([f, read(raw, k === 'ts')]);
  }
  const near = (t, re) => (t.match(new RegExp('.{0,30}' + re.source + '.{0,30}', re.flags.replace('g', ''))) || [''])[0].trim();
  for (const [what, re] of banned) {
    const hits = texts.filter(([, t]) => re.test(t.code)).map(([f, t]) => `${f}: ${near(t.code, re)}`);
    ok(hits.length === 0, `${what} is typed only in src/app/config.ts, nowhere else in code or markup`, hits);
  }
  const idHits = []; for (const [f, t] of texts) for (const l of t.lits) if (idInStrings.test(l)) idHits.push(`${f}: ${near(l, idInStrings)}`);
  ok(idHits.length === 0, 'the storage id ("ironlog" in keys, caches, backup marks and file names) is typed only in src/app/config.ts', idHits);
  // Nothing config.ts exports is bound again anywhere: declarations, parameters, destructuring, catch, functions, classes.
  const names = new Set(Object.keys(cfg)); const rebound = [];
  const bind = (p, f) => { if (!p) return; if (p.type === 'Identifier') { if (names.has(p.name)) rebound.push(`${f}: ${p.name}`); } else if (p.type === 'ObjectPattern') p.properties.forEach(q => bind(q.type === 'RestElement' ? q.argument : q.value, f)); else if (p.type === 'ArrayPattern') p.elements.forEach(q => bind(q, f)); else if (p.type === 'RestElement') bind(p.argument, f); else if (p.type === 'AssignmentPattern') bind(p.left, f); };
  const walk = (n, f) => { if (!n || typeof n.type !== 'string') return;
    if (n.type === 'VariableDeclarator') bind(n.id, f);
    if (/Function/.test(n.type)) { if (n.id) bind(n.id, f); n.params.forEach(q => bind(q, f)); }
    if (n.type === 'ClassDeclaration' && n.id) bind(n.id, f);
    if (n.type === 'CatchClause') bind(n.param, f);
    for (const k in n) { const v = n[k]; if (Array.isArray(v)) v.forEach(x => walk(x, f)); else if (v && typeof v.type === 'string' && k !== 'type') walk(v, f); } };
  for (const [f, t] of texts) if (t.ast) walk(t.ast, f);
  ok(rebound.length === 0, 'nothing config.ts defines is declared or bound a second time (a local of the same name would hide it)', rebound);
  // Outside addresses, library versions and the font faces (r51, the outside
  // review V brought; ARCHITECTURE.md): config.ts defines each once, and the
  // markup, the style sheet, the build, the account script and the test
  // fixtures read them. Each version is the one package.json pins. Every
  // outside address in src/ and scripts/ (https, http, wss or written from
  // //) is config's (until r63 one could wait in the legacy script for its
  // phase, on ARCHITECTURE.md's list; the list is empty). Searched for
  // as typed: an address or version assembled from pieces at run time is
  // beyond a search of the text, and is review's to catch.
  {
    const pkg = require('../package.json').devDependencies;
    const pins = { CHART_VERSION: 'chart.js', SORTABLE_VERSION: 'sortablejs', THREE_VERSION: 'three' };
    const off = Object.entries(pins).filter(([k, p]) => typeof cfg[k] !== 'string' || cfg[k] !== pkg[p]).map(([k, p]) => `${k} ${cfg[k]}, package.json ${p} ${pkg[p]}`);
    ok(off.length === 0, 'each library version in config.ts is the exact one package.json pins', off);
    const HOST = /(?:(?:https?|wss?):)?\/\/([a-z0-9-]+(?:\.[a-z0-9-]+)*\.[a-z]{2,})(?![a-z0-9-])/gi;
    const strs = Object.values(cfg).flatMap(v => (typeof v === 'string' ? [v] : Array.isArray(v) ? v.filter(x => typeof x === 'string') : []));
    const owned = new Set(strs.flatMap(s => [...s.matchAll(HOST)].map(m => m[1].toLowerCase())));
    ok(['cdnjs.cloudflare.com', 'cdn.jsdelivr.net', 'unpkg.com', 'fonts.googleapis.com', 'fonts.gstatic.com', 'api.pwnedpasswords.com'].every(h => owned.has(h)), 'config.ts defines the CDNs, the fonts\' two origins and the password check\'s origin', [...owned]);
    const arch = fs.readFileSync(path.join(ROOT, 'ARCHITECTURE.md'), 'utf8');
    const line = (arch.match(/^Addresses waiting for their phase: (.+)$/m) || [])[1];
    ok(line === 'none', 'ARCHITECTURE.md lists no outside address waiting for its phase (they waited in the legacy script, gone since r63)', line);
    // The values config owns that are not addresses: the versions, the faces and their weights, the style sheet's address whole, and a library's name with the first two parts of its version ("three.js 0.159").
    const short = v => v.split('.').slice(0, 2).join('\\.');
    const named = [['chart\\.js', cfg.CHART_VERSION], ['sortable(?:js)?', cfg.SORTABLE_VERSION], ['three(?:\\.js)?', cfg.THREE_VERSION]].map(([n, v]) => new RegExp(`${n}[\\s@/v-]*${short(v)}(?![\\d])`, 'i'));
    const values = [cfg.CHART_VERSION, cfg.SORTABLE_VERSION, cfg.THREE_VERSION, cfg.FONT_DISPLAY, cfg.FONT_BODY, cfg.FONTS_CSS].map(v => v.toLowerCase());
    // The weights in any spelling of the list: "600;700;800", [600, 700, 800].
    const weights = [cfg.FONT_DISPLAY_WEIGHTS, cfg.FONT_BODY_WEIGHTS].map(w => new RegExp(`(?<![\\d])${w.split(';').join('[\\s\'"]*[,;][\\s\'"]*')}(?![\\d])`));
    // Read as written and with a pattern's escapes undone ("https:\/\/api\.pwned..." is the address), in any case.
    const owns = s0 => { const s = s0.replace(/\\([./])/g, '$1'), low = s.toLowerCase(); return [...[...owned].filter(h => low.includes(h)), ...values.filter(v => low.includes(v)), ...named.filter(re => re.test(s)).map(re => re.source), ...weights.filter(re => re.test(s)).map(re => re.source)]; };
    const hosts = [], copies = [];
    for (const [f, t] of texts) {
      for (const m of t.code.replace(/\\([./])/g, '$1').matchAll(HOST)) {
        const h = m[1].toLowerCase();
        if (!owned.has(h)) hosts.push(`${f}: ${h}`);
      }
      for (const l of [t.code, ...t.lits]) for (const v of owns(l)) copies.push(`${f}: ${v}`);
    }
    // The test fixtures too: a font or address changed in config would otherwise leave them serving the old one. This suite, which states what config must define, excepted.
    for (const f of fs.readdirSync(__dirname).filter(x => x.endsWith('.js') && x !== 'hygiene.js')) {
      const r = read(fs.readFileSync(path.join(__dirname, f), 'utf8'), false);
      for (const l of [r.code, ...r.lits]) for (const v of owns(l)) copies.push(`tests/${f}: ${v}`);
    }
    ok(copies.length === 0, 'the outside addresses, library versions, font faces and weights config.ts defines are typed nowhere else in src/, scripts/ or tests/', [...new Set(copies)]);
    ok(hosts.length === 0, 'every outside address in src/ or scripts/ is one config.ts defines', hosts);
    // Whether this copy runs as the installed app is one rule (the full review's P-2): the display modes are config.ts's
    // INSTALLED_MODES, read by the app (env.ts) and by the account script through the build; neither names a mode itself.
    const modes = String(cfg.INSTALLED_MODES || '').split(' ').filter(Boolean);
    const typedModes = [];
    // The code only: the style sheet's display-mode rules lay out the page (a home-screen copy's height), not this reading.
    for (const [f, t] of texts) if (/\.(ts|js)$/.test(f)) for (const l of t.lits) for (const m of modes) if (new RegExp(`display-mode:\\s*${m}`).test(l)) typedModes.push(`${f}: ${m}`);
    ok(modes.length === 3 && typedModes.length === 0, 'the installed app\'s display modes are config.ts\'s alone (INSTALLED_MODES): the app and the account script name none themselves', typedModes);
  }
  ok((cfg.WORDMARK.mark + cfg.WORDMARK.strong + cfg.WORDMARK.light).toLowerCase() === cfg.APP_NAME.toLowerCase(), 'the logo\'s wordmark spells the app name (a new name needs a new wordmark)', cfg.WORDMARK);
  ok(/^\d+\.\d+(\.\d+)?$/.test(cfg.DISPLAY_VERSION), 'the version people see is major.minor, or major.minor.patch for a small release before the next minor one', cfg.DISPLAY_VERSION);
}

// 5. The module boundary, the ratchet and the type checker (r49).
{
  // Every import, export-from, dynamic import and require in src/app/, at any
  // depth, must resolve inside src/app/.
  const APP = path.join(ROOT, 'src', 'app');
  const ts = require('typescript');
  // The modules by id: the path from src/app/ without `.ts`, at any depth.
  const MODS = SRC_CODE.filter(f => f.startsWith('app/')).map(f => f.slice(4, -3));
  // The package screens draw with (r57): lit-html itself or one of its own
  // modules by file, nothing else from node_modules. It is pinned to one exact
  // version in package.json, so the page built is the same on every machine,
  // and it reaches the page only through the bundle: no address loads it.
  const LIT = /^lit-html(\/(directive|directive-helpers|directives\/[a-z-]+)\.js)?$/;
  {
    const pin = require('../package.json').devDependencies['lit-html'];
    ok(typeof pin === 'string' && /^\d+\.\d+\.\d+$/.test(pin), 'lit-html is pinned to one exact version in package.json', pin);
    const page = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
    ok(!/<script[^>]+src=[^>]*lit/i.test(page) && !/['"`]https?:\/\/[^'"`]*lit-html/.test(page), 'lit-html is bundled into the page, never loaded from an address');
  }
  // Every place a module names another file, read from the syntax tree, so a
  // comment that mentions an import is not one (the r51 mutation test found
  // the text scan over-broad): import and export-from statements, type-only
  // ones included, `import x = require()`, `import()` and `require()` calls
  // at any depth. Each must resolve to a `.ts` file inside src/app/.
  const edgesOf = id => {
    const txt = fs.readFileSync(path.join(APP, id + '.ts'), 'utf8');
    const sf = ts.createSourceFile(id, txt, ts.ScriptTarget.Latest, true);
    const out = [];
    const spec = n => (ts.isStringLiteral(n) ? n.text : '(computed)');
    (function walk(n) {
      if ((ts.isImportDeclaration(n) || ts.isExportDeclaration(n)) && n.moduleSpecifier) out.push({ spec: spec(n.moduleSpecifier), typeOnly: !!(n.importClause && n.importClause.isTypeOnly) || !!n.isTypeOnly });
      else if (ts.isImportEqualsDeclaration(n) && ts.isExternalModuleReference(n.moduleReference)) out.push({ spec: spec(n.moduleReference.expression), typeOnly: false });
      else if (ts.isCallExpression(n) && (n.expression.kind === ts.SyntaxKind.ImportKeyword || (ts.isIdentifier(n.expression) && /^(require|__require)$/.test(n.expression.text))) && n.arguments.length) out.push({ spec: spec(n.arguments[0]), typeOnly: false });
      ts.forEachChild(n, walk);
    })(sf);
    return out.map(e => {
      // lit-html (r57, ARCHITECTURE.md Phase 5 design): the one package a module may import, bundled into the page by scripts/join.js.
      if (LIT.test(e.spec)) return { ...e, to: null, inside: true, pkg: true };
      const abs = path.resolve(path.dirname(path.join(APP, id + '.ts')), e.spec); const rel = path.relative(APP, abs).split(path.sep).join('/'); return { ...e, to: rel, inside: e.spec.startsWith('.') && !rel.startsWith('..') && fs.existsSync(abs + '.ts') };
    });
  };
  const EDGES = new Map(MODS.map(id => [id, edgesOf(id)]));
  const out = [];
  // The one exception (r59, ARCHITECTURE.md): outside.ts loads a library at run time by the addresses config.ts lists (three.js, for the 3D body), with import() of a computed address, and nothing else.
  const runtime = (id, e) => id === 'outside' && e.spec === '(computed)';
  for (const [id, es] of EDGES) for (const e of es) if (!e.inside && !runtime(id, e)) out.push(`${id}: ${e.spec}`);
  ok(out.length === 0, 'the modules in src/app/ import only each other and lit-html, never the legacy parts or anything else outside (outside.ts alone loads a library by address at run time)', out);
  // Since the r59 review it also imports storage.ts, for the error log each failed address is written to (log), and nothing else.
  { const E = EDGES.get('outside') || []; const R = E.filter(e => runtime('outside', e)), I = E.filter(e => !runtime('outside', e));
    ok(R.length === 1 && I.length === 1 && I[0].to === 'storage' && !I[0].typeOnly, 'outside.ts loads by address in one place and imports only storage.ts (its error log)', E); }
  // The legacy script is gone (r63): the page's script is the bundle of src/app/main.ts (scripts/join.js), and a
  // script part put back beside the page parts would be code no check here reads.
  const stray = fs.readdirSync(path.join(ROOT, 'src')).filter(f => /\.(js|ts|mjs|cjs)$/.test(f));
  ok(stray.length === 0, 'src/ holds no script outside src/app/ (the legacy script is gone since r63)', stray);
  // Every module runs nothing as it is imported, but the page's start: storage, sync, the listeners and the first
  // draw each wait for main.ts to start them, in the page's order (a module that ran something on import would run
  // it wherever the bundle placed the module, before or after what it needs).
  {
    const ts = require('typescript'); const runs = [];
    for (const f of SRC_CODE.filter(f => f.startsWith('app/') && f !== 'app/main.ts')) {
      const sf = ts.createSourceFile(f, fs.readFileSync(path.join(ROOT, 'src', f), 'utf8'), ts.ScriptTarget.Latest, true);
      // A value set on one of the module's own functions (normalize's count of what it dropped) runs nothing.
      const own = new Set(sf.statements.flatMap(st => (ts.isFunctionDeclaration(st) && st.name ? [st.name.text] : [])));
      const setsOwn = st => ts.isBinaryExpression(st.expression) && st.expression.operatorToken.kind === ts.SyntaxKind.EqualsToken && ts.isPropertyAccessExpression(st.expression.left) && ts.isIdentifier(st.expression.left.expression) && own.has(st.expression.left.expression.text) && (ts.isLiteralExpression(st.expression.right) || st.expression.right.kind === ts.SyntaxKind.NullKeyword);
      for (const st of sf.statements) if (ts.isExpressionStatement(st) && !setsOwn(st)) runs.push(`${f}:${sf.getLineAndCharacterOfPosition(st.getStart(sf)).line + 1}: ${st.getText(sf).slice(0, 80)}`);
    }
    ok(runs.length === 0, 'no module but main.ts runs a statement as it is imported', runs);
  }
  // Every export is read (304, r63): imported by another module, or named by a suite or a script (the suites reach
  // the page's parts through window.__ironlog, which main.ts fills from imports, and a module's own functions through
  // tests/engine.js's bundle of every module). An exported table is read by tests/engine.js, which freezes every one so
  // a write to it throws; config.ts's values are read by the build and the markup through scripts/config.js. A
  // statement that exports several names, a set of constants under one comment, is read when one of them is.
  {
    const ts = require('typescript');
    /* The suites and scripts without their comments (r64, the r63 audit's A-10: a name in a comment, or a suite's own
       helper of the same name, counted as a use, so util.ts's esc, read by nothing, passed): a name counts when it is
       read off the page's hook or a bundle (L.esc, E.esc, window.__ironlog.esc), destructured from one, or named as a
       string, as tests/engine.js's lists name the functions it calls. */
    const printer = ts.createPrinter({ removeComments: true });
    const T = ['tests', 'scripts'].flatMap(d => fs.readdirSync(path.join(ROOT, d)).filter(f => f.endsWith('.js')).map(f => printer.printFile(ts.createSourceFile(f, fs.readFileSync(path.join(ROOT, d, f), 'utf8'), ts.ScriptTarget.Latest, true)))).join('\n');
    const named = n => { const x = n.replace(/\$/g, '\\$'); return new RegExp('\\.' + x + '\\b|[\'"`]' + x + '[\'"`]|\\{[^}]*\\b' + x + '\\b[^}]*\\}\\s*=\\s*(window\\.__ironlog|L|E|require)\\b').test(T); };
    const table = e0 => { let e = e0; while (e && (ts.isAsExpression(e) || ts.isSatisfiesExpression(e) || ts.isParenthesizedExpression(e))) e = e.expression; return !!e && (ts.isObjectLiteralExpression(e) || ts.isArrayLiteralExpression(e) || ts.isNewExpression(e)); };
    const imported = new Set(), stmts = [];
    for (const f of SRC_CODE.filter(f => f.startsWith('app/'))) {
      const id = path.basename(f, '.ts');
      const sf = ts.createSourceFile(f, fs.readFileSync(path.join(ROOT, 'src', f), 'utf8'), ts.ScriptTarget.Latest, true);
      for (const st of sf.statements) {
        if (ts.isImportDeclaration(st)) {
          const from = st.moduleSpecifier.text, b = st.importClause && st.importClause.namedBindings;
          if (from.startsWith('./') && b && ts.isNamedImports(b)) for (const e of b.elements) imported.add(from.slice(2) + ':' + (e.propertyName || e.name).text);
          continue;
        }
        if (id === 'config' || !(ts.canHaveModifiers(st) && (ts.getModifiers(st) || []).some(m => m.kind === ts.SyntaxKind.ExportKeyword))) continue;
        if (ts.isVariableStatement(st)) { const ds = st.declarationList.declarations; if (!(ds.length === 1 && table(ds[0].initializer))) stmts.push({ id, names: ds.map(d => d.name.getText(sf)) }); }
        else if (st.name) stmts.push({ id, names: [st.name.text] });
      }
    }
    const unread = stmts.filter(x => !x.names.some(n => imported.has(x.id + ':' + n) || named(n))).map(x => `${x.id}: ${x.names.join(', ')}`);
    ok(stmts.length > 300 && unread.length === 0, `every export in src/app/ is read by another module, a suite or a script (${stmts.length} exports, tables and config.ts aside)`, unread);
  }
  // One-way dependencies (ARCHITECTURE.md): config and the record types at
  // the bottom, then data, then the engine and analytics, then storage and
  // sync, then the screens. A module imports only from its own layer or
  // below, and no import goes round in a circle. The bundle turns a module's
  // const into var, so in a circle a value read before its module has run is
  // undefined, not an error (the second r51 review made the store read
  // HIST_PAGE from layout, which read the store, and History's page size came
  // out undefined with every other check green). Type-only imports leave no
  // code and do not count. The layers are written once, in ARCHITECTURE.md
  // ("Layer N, what: module, module"), and read from there.
  {
    const LAYER = {}, PART = {}, twice = [];
    for (const m of fs.readFileSync(path.join(ROOT, 'ARCHITECTURE.md'), 'utf8').matchAll(/^Layer (\d+)([a-z]?), [^:]+: (.+)$/gm)) for (const name of m[3].split(',').map(x => x.trim())) { if (name in LAYER) twice.push(name); LAYER[name] = +m[1]; PART[name] = m[2]; }
    ok(twice.length === 0, 'ARCHITECTURE.md gives each module one layer', twice);
    const mods = MODS;
    ok(Object.keys(LAYER).length > 20 && mods.every(m => m in LAYER), 'every module in src/app/ has its layer in ARCHITECTURE.md', mods.filter(m => !(m in LAYER)));
    ok(Object.keys(LAYER).every(m => mods.includes(m)), 'every module ARCHITECTURE.md gives a layer exists', Object.keys(LAYER).filter(m => !mods.includes(m)));
    // Every import at any depth and in any form counts (edgesOf), the ones
    // that leave no code too, since a layer is about what a module may know.
    const deps = new Map(), up = [], across = [];
    for (const m of mods) {
      // outside.ts's address is no module of the app (above): no layer to be under.
      const to = EDGES.get(m).filter(e => !e.pkg && !runtime(m, e)).map(e => e.to);
      deps.set(m, to);
      for (const t of to) if (!(LAYER[t] <= LAYER[m])) up.push(`${m} (layer ${LAYER[m]}) imports ${t} (layer ${LAYER[t]})`);
      // Within layer 2: the core (a) reads neither the engine (b) nor the analytics (c), they never read one another, and nothing below reads the advice (d) made of both.
      for (const t of to) if (LAYER[t] === LAYER[m] && (PART[t] > PART[m] || (PART[m] === 'c' && PART[t] === 'b'))) across.push(`${m} (layer ${LAYER[m]}${PART[m]}) imports ${t} (layer ${LAYER[t]}${PART[t]})`);
    }
    ok(['a', 'b', 'c', 'd'].every(p => mods.some(m => LAYER[m] === 2 && PART[m] === p)) && across.length === 0, 'the engine and the analytics each read the core and never one another (item 54)', across);
    ok(up.length === 0, 'each module imports only from its own layer or below', up);
    const cycles = [], state = new Map();
    const visit = (m, trail) => {
      if (state.get(m) === 2) return; if (state.get(m) === 1) { cycles.push([...trail.slice(trail.indexOf(m)), m].join(' > ')); return; }
      state.set(m, 1); for (const t of deps.get(m) || []) visit(t, [...trail, m]); state.set(m, 2);
    };
    for (const m of mods) visit(m, []);
    ok(cycles.length === 0, 'no import in src/app/ goes round in a circle', cycles);
    // One way to change the log (r57, ARCHITECTURE.md Phase 5 design, item 2):
    // a moved screen (History, Settings, Plan and Stats, and every screen module that
    // imports act) writes to the log only inside a function it hands to act,
    // as the change or as its Undo, and never saves, keeps an Undo step or
    // replaces the log by itself. Read from the syntax tree: an assignment,
    // delete, ++ or --, a mutating array call or setState whose target starts
    // at `state`. A write through a name that holds part of the log (const b =
    // state.settings.bands) is beyond a reading of the code, and review's.
    {
      const MOVED = ['history', 'settings', 'plan', 'stats'];
      const screens = mods.filter(m => LAYER[m] === 4 && (MOVED.includes(m) || EDGES.get(m).some(e => e.to === 'act')));
      ok(MOVED.every(m => screens.includes(m)), 'History and Settings (r57), Plan and Stats (r58) are screen modules in src/app/', screens);
      /* The page's start too (r65, the r63 audit's A-5: it wrote two settings and saved them by hand), but for the
         suites' hook (window.__ironlog), which hands the suites the log and the functions that save it: main.ts may
         import them for the hook, and calls none of them itself. */
      screens.push('main');
      const MUT = new Set(['push', 'pop', 'shift', 'unshift', 'splice', 'sort', 'reverse', 'fill', 'copyWithin']);
      const NO = new Set(['saveNow', 'saveSoon', 'commit', 'snapshot', 'capturePost']);
      const bad = [];
      const rootOf = n => { while (n && (ts.isPropertyAccessExpression(n) || ts.isElementAccessExpression(n) || ts.isNonNullExpression(n) || ts.isParenthesizedExpression(n))) n = n.expression; return n && ts.isIdentifier(n) ? n.text : null; };
      const inAct = n => {
        for (let p = n.parent, c = n; p; c = p, p = p.parent) {
          if ((ts.isArrowFunction(c) || ts.isFunctionExpression(c)) && ts.isCallExpression(p) && ts.isIdentifier(p.expression) && p.expression.text === 'act' && p.arguments.includes(c)) return true;
          if ((ts.isArrowFunction(c) || ts.isFunctionExpression(c)) && ts.isPropertyAssignment(p) && ts.isIdentifier(p.name) && p.name.text === 'undo' && ts.isObjectLiteralExpression(p.parent) && ts.isCallExpression(p.parent.parent) && ts.isIdentifier(p.parent.parent.expression) && p.parent.parent.expression.text === 'act') return true;
        }
        return false;
      };
      for (const m of screens) {
        const txt = fs.readFileSync(path.join(APP, m + '.ts'), 'utf8');
        const sf = ts.createSourceFile(m, txt, ts.ScriptTarget.Latest, true);
        const at = n => `${m}.ts:${sf.getLineAndCharacterOfPosition(n.getStart(sf)).line + 1}`;
        (function walk(n) {
          const hook = m === 'main' && ts.isBinaryExpression(n) && ts.isPropertyAccessExpression(n.left) && n.left.name.text === '__ironlog';
          if (hook) return;
          if (m !== 'main' && ts.isImportDeclaration(n) && n.importClause && n.importClause.namedBindings && ts.isNamedImports(n.importClause.namedBindings))
            for (const el of n.importClause.namedBindings.elements) if (NO.has((el.propertyName || el.name).text)) bad.push(`${at(n)} imports ${(el.propertyName || el.name).text}`);
          if (m === 'main' && ts.isCallExpression(n) && ts.isIdentifier(n.expression) && NO.has(n.expression.text)) bad.push(`${at(n)} calls ${n.expression.text}`);
          let w = null;
          if (ts.isBinaryExpression(n) && n.operatorToken.kind >= ts.SyntaxKind.FirstAssignment && n.operatorToken.kind <= ts.SyntaxKind.LastAssignment && rootOf(n.left) === 'state' && n.left !== null && !ts.isIdentifier(n.left)) w = n;
          else if (ts.isDeleteExpression(n) && rootOf(n.expression) === 'state') w = n;
          else if ((ts.isPrefixUnaryExpression(n) || ts.isPostfixUnaryExpression(n)) && (n.operator === ts.SyntaxKind.PlusPlusToken || n.operator === ts.SyntaxKind.MinusMinusToken) && rootOf(n.operand) === 'state') w = n;
          else if (ts.isCallExpression(n) && ts.isPropertyAccessExpression(n.expression) && MUT.has(n.expression.name.text) && rootOf(n.expression.expression) === 'state') w = n;
          else if (ts.isCallExpression(n) && ts.isIdentifier(n.expression) && n.expression.text === 'setState') w = n;
          if (w && !inAct(w)) bad.push(`${at(w)} ${w.getText(sf).slice(0, 60)}`);
          ts.forEachChild(n, walk);
        })(sf);
      }
      ok(bad.length === 0, 'a moved screen, and the page\'s start, changes the log only inside act, and never saves or keeps an Undo step by itself', bad);
    }
    /* A machine's name (mc) and the mark of one the app kept (kp) are made, changed and taken off only in machines.ts,
       so a name the app kept is never written as the lifter's, never taken for an edit, and never lost (V, 2026-11-16).
       Read from the syntax tree: an assignment to, or delete of, a property of either name, or an object literal
       giving one, anywhere else in src/app/. */
    {
      const NAMES = new Set(['mc', 'kp']);
      const prop = n => (ts.isPropertyAccessExpression(n) ? n.name.text : ts.isElementAccessExpression(n) && ts.isStringLiteralLike(n.argumentExpression) ? n.argumentExpression.text : null);
      const bad = [];
      for (const m of mods.filter(x => x !== 'machines')) {
        const txt = fs.readFileSync(path.join(APP, m + '.ts'), 'utf8');
        const sf = ts.createSourceFile(m, txt, ts.ScriptTarget.Latest, true);
        const at = n => `${m}.ts:${sf.getLineAndCharacterOfPosition(n.getStart(sf)).line + 1}`;
        (function walk(n) {
          let w = null;
          if (ts.isBinaryExpression(n) && n.operatorToken.kind >= ts.SyntaxKind.FirstAssignment && n.operatorToken.kind <= ts.SyntaxKind.LastAssignment && NAMES.has(prop(n.left))) w = n;
          else if (ts.isDeleteExpression(n) && NAMES.has(prop(n.expression))) w = n;
          else if ((ts.isPropertyAssignment(n) || ts.isShorthandPropertyAssignment(n)) && ts.isObjectLiteralExpression(n.parent) && n.name && NAMES.has(n.name.text)) w = n;
          if (w) bad.push(`${at(w)} ${w.getText(sf).slice(0, 60)}`);
          ts.forEachChild(n, walk);
        })(sf);
      }
      ok(mods.includes('machines') && bad.length === 0, 'a machine\'s name and the mark of one the app kept are written only in machines.ts', bad);
    }
    /* Which copy of a record stands, wherever two copies meet once the rows decide, is decided only by rowsrule.ts:
       no other module makes a verdict (an object giving `v` as same, take, keep or join), so no path keeps a copy of
       the rule that could drift from it. Read from the syntax tree. */
    {
      const VERDICTS = new Set(['same', 'take', 'keep', 'join']);
      const bad = [];
      for (const m of mods.filter(x => x !== 'rowsrule')) {
        const txt = fs.readFileSync(path.join(APP, m + '.ts'), 'utf8');
        const sf = ts.createSourceFile(m, txt, ts.ScriptTarget.Latest, true);
        (function walk(n) {
          if (ts.isPropertyAssignment(n) && ts.isObjectLiteralExpression(n.parent) && n.name && n.name.getText(sf) === 'v' && ts.isStringLiteralLike(n.initializer) && VERDICTS.has(n.initializer.text))
            bad.push(`${m}.ts:${sf.getLineAndCharacterOfPosition(n.getStart(sf)).line + 1} ${n.parent.getText(sf).slice(0, 60)}`);
          ts.forEachChild(n, walk);
        })(sf);
      }
      ok(mods.includes('rowsrule') && bad.length === 0, 'which copy of a record stands is decided only in rowsrule.ts', bad);
    }
  }
  // The checker is never switched off: no @ts-nocheck or @ts-ignore, and an
  // expected error only where listed with its reason (the second r51 review
  // hid a copy of the legacy script in config.ts behind @ts-nocheck).
  {
    // None listed since r65 (PENDING 304): the one there was, the import table's 'assisted dip' key written twice, is written once.
    const EXPECT = {};
    const bad = [];
    // A directive is a comment that opens with it (`// @ts-ignore`); prose that mentions one is not (the r51 mutation test).
    for (const id of MODS) {
      const f = id + '.ts', txt = fs.readFileSync(path.join(APP, f), 'utf8');
      if (/(\/\/|\/\*)\s*@ts-(nocheck|ignore)\b/.test(txt)) bad.push(`${f}: @ts-nocheck or @ts-ignore`);
      const n = (txt.match(/(\/\/|\/\*)\s*@ts-expect-error\b/g) || []).length;
      if (n !== (EXPECT[f] || 0)) bad.push(`${f}: ${n} @ts-expect-error, ${EXPECT[f] || 0} listed`);
    }
    ok(bad.length === 0, 'the type checker is switched off nowhere in src/app/: no @ts-nocheck, @ts-ignore or @ts-expect-error', bad);
  }
  // Every name a module exports says what it is for, in a comment of its own
  // directly above it, or shares the comment of the group it sits in (related
  // exports with no blank line between them under one comment). A section
  // heading such as `/* ---------- loads ---------- */` is not an explanation.
  // From r51 (V: the code explains itself in plain words).
  {
    const bare = [];
    for (const id of MODS) {
      const f = id + '.ts', txt = fs.readFileSync(path.join(APP, f), 'utf8');
      const sf = ts.createSourceFile(f, txt, ts.ScriptTarget.Latest, true);
      let prevEnd = -1;
      for (const st of sf.statements) {
        const exported = (ts.canHaveModifiers(st) && ts.getModifiers(st) || []).some(m => m.kind === ts.SyntaxKind.ExportKeyword);
        if (!exported) { prevEnd = -1; continue; }
        const said = (ts.getLeadingCommentRanges(txt, st.pos) || []).some(c => !/^\/\*\s*-{3,}[\s\S]*-{3,}\s*\*\/$/.test(txt.slice(c.pos, c.end)));
        const grouped = prevEnd >= 0 && !/\n[ \t]*\n/.test(txt.slice(prevEnd, st.getStart(sf)));
        if (!said && !grouped) bare.push(`${f}: ${st.name ? st.name.text : st.declarationList ? st.declarationList.declarations.map(d => d.name.getText(sf)).join(', ') : '?'}`);
        prevEnd = st.end;
      }
    }
    ok(bare.length === 0, 'every name src/app/ exports has a comment saying what it is for', bare);
  }
  // Types say only what is true (r51, the outside review V brought;
  // ARCHITECTURE.md). Read with the type checker, so an `any` is found
  // wherever it is, not only where the word is written: no name (a
  // parameter, a variable, a destructured binding, any identifier read), call,
  // await or property read in src/app/ has the type any, except an expression
  // wrapped directly in a cast, which makes it explicit (JSON.parse is typed
  // any). The other ways to tell TypeScript a type it cannot check count as
  // casts: `as` (other than `as const`), a type predicate (`x is T`), and a
  // parameter annotated where its contextual type is any (a
  // String.replace callback's groups); overloads are refused, since their
  // signatures are not checked against the implementation. Every cast and
  // every `!` (a non-null assertion, or a definite assignment such as
  // `let x!: T`) has a comment naming it ("cast", or a ! standing alone): on
  // its line, alone on the line above, or leading a statement, declaration or
  // property that holds it. A cast whose type is or holds a type parameter is
  // refused, however it is spelled (an alias too), since one generic helper
  // would turn any number of casts into calls the count never sees. Casts, `!` and open
  // types (an index signature, or a Record keyed by string, whose values are
  // unknown or any) are counted against ARCHITECTURE.md's numbers, which only
  // fall: higher fails, and lower fails until the numbers are lowered. What a
  // comment says is review's to judge, and one comment on a declaration may
  // cover several casts in it; the count shows a new one in the diff.
  const appComments = new Map(); // module -> [pos, end] of every comment, from the syntax tree
  // No var in src/app/ (r53, the second review): a var declared inside a
  // block belongs to the whole function, and the scope reading this suite's
  // rules use (scripts/depmap.js, freeNames) takes only a body's own
  // statements as hoisted, so a var could change what a name means and pass.
  // const and let mean what they say where they are.
  {
    const vars = [];
    for (const f of SRC_CODE.filter(f => f.startsWith('app/') && f.endsWith('.ts'))) {
      const sf = ts.createSourceFile(f, fs.readFileSync(path.join(ROOT, 'src', f), 'utf8'), ts.ScriptTarget.Latest, true);
      const walk = n => { if (ts.isVariableDeclarationList(n) && !(n.flags & (ts.NodeFlags.Let | ts.NodeFlags.Const))) vars.push(`${f}:${sf.getLineAndCharacterOfPosition(n.getStart(sf)).line + 1}`); ts.forEachChild(n, walk); };
      walk(sf);
    }
    ok(vars.length === 0, 'no var in src/app/: every variable is const or let, so a name means what its block says', vars);
  }
  {
    const CAST = /\bcasts?\b/i, BANG = /(^|[\s(`])!([\s`),.;:]|$)/;
    const conf = ts.parseJsonConfigFileContent(ts.readConfigFile(path.join(ROOT, 'tsconfig.json'), ts.sys.readFile).config, ts.sys, ROOT);
    const prog = ts.createProgram(conf.fileNames, conf.options), ch = prog.getTypeChecker();
    const anys = [], unexplained = [], generic = []; let casts = 0, bangs = 0, open = 0;
    // A type that is any, or holds any as a union member or a type argument (any[] from Array.isArray, Map<any, any> from new Map()).
    const holdsAny = (ty, d = 0) => !!ty && d < 6 && (!!(ty.flags & ts.TypeFlags.Any) || (ty.types || []).some(x => holdsAny(x, d + 1)) || (ty.objectFlags & ts.ObjectFlags.Reference ? ch.getTypeArguments(ty) : []).some(x => holdsAny(x, d + 1)));
    const isAny = n => { try { return holdsAny(ch.getTypeAtLocation(n)); } catch (e) { return false; } };
    // A written type that names a type parameter of a declaration around the cast, anywhere in it: in an
    // object, a function, keyof, a conditional or a type argument, and through any alias, interface or
    // typeof it names (an alias's own parameters, such as Record's, are not the cast's).
    const aroundCast = (s, cast) => (s.declarations || []).some(d => d.getSourceFile() === cast.getSourceFile() && d.parent.pos <= cast.pos && cast.end <= d.parent.end);
    const typeParamIn = (ty, cast, d = 0) => !!ty && d < 6 && ((!!(ty.flags & ts.TypeFlags.TypeParameter) && !!ty.symbol && aroundCast(ty.symbol, cast)) || (ty.types || []).some(x => typeParamIn(x, cast, d + 1)) || (ty.objectFlags & ts.ObjectFlags.Reference ? ch.getTypeArguments(ty) : []).some(x => typeParamIn(x, cast, d + 1)));
    const holdsParam = (node, cast, seen = new Set()) => {
      if (!node) return false;
      if (ts.isTypeReferenceNode(node) || ts.isExpressionWithTypeArguments(node)) {
        const s = ch.getSymbolAtLocation(ts.isTypeReferenceNode(node) ? node.typeName : node.expression);
        if (s && s.flags & ts.SymbolFlags.TypeParameter && aroundCast(s, cast)) return true;
        if (s && s.flags & (ts.SymbolFlags.TypeAlias | ts.SymbolFlags.Interface) && !seen.has(s)) { seen.add(s); for (const dcl of s.declarations || []) if ((ts.isTypeAliasDeclaration(dcl) && holdsParam(dcl.type, cast, seen)) || (ts.isInterfaceDeclaration(dcl) && dcl.getSourceFile() === cast.getSourceFile() && [...(dcl.heritageClauses || []), ...dcl.members].some(m => holdsParam(m, cast, seen)))) return true; }
      }
      // typeof x, where x's type is or holds a type parameter around the cast.
      if (ts.isTypeQueryNode(node)) { try { if (typeParamIn(ch.getTypeAtLocation(node.exprName), cast)) return true; } catch (e) { /* a name the checker cannot type is no type parameter */ } }
      return !!ts.forEachChild(node, k => holdsParam(k, cast, seen) || undefined);
    };
    // A parameter written with a type where the function's contextual type gives it any: an annotation nothing checks.
    const unchecked = p => {
      const fn = p.parent;
      // Typing a parameter unknown where it would be any hides nothing, so it is not counted.
      if (!p.type || p.type.kind === ts.SyntaxKind.UnknownKeyword || !(ts.isArrowFunction(fn) || ts.isFunctionExpression(fn))) return false;
      const ct = ch.getContextualType(fn), sig = ct && ch.getSignaturesOfType(ct, ts.SignatureKind.Call)[0];
      if (!sig) return false;
      const i = fn.parameters.indexOf(p), ps = sig.parameters, last = ps[ps.length - 1];
      const rest = !!(last && last.valueDeclaration && ts.isParameter(last.valueDeclaration) && last.valueDeclaration.dotDotDotToken);
      let ty;
      if (rest && i >= ps.length - 1) { const r = ch.getTypeOfSymbolAtLocation(last, fn); ty = ch.getIndexTypeOfType(r, ts.IndexKind.Number) || r; }
      else if (i < ps.length) ty = ch.getTypeOfSymbolAtLocation(ps[i], fn);
      return !!(ty && ty.flags & ts.TypeFlags.Any);
    };
    const overloads = [];
    const loose = n => n && (n.kind === ts.SyntaxKind.UnknownKeyword || n.kind === ts.SyntaxKind.AnyKeyword);
    // Marks in moved code (phase 3b, ARCHITECTURE.md): strict TypeScript
    // needs a ! or a cast wherever moved code relies on a fact established in
    // another statement, and a move may not change the code to show it. Such
    // a mark records an assumption the code already made, so it counts
    // against its move's own number, recorded when the move is made and only
    // falling after; every other mark counts against the numbers above. A
    // mark belongs to a move when the top-level declaration holding it has a
    // name (less the In of a function taking the model, M) that was a
    // declaration of the legacy script in the build the move started from:
    // read from that build itself, so a mark in new or changed code can never
    // ride on a move (until r54 tests/moved.js held what a move could change,
    // and fixed each adapter's TypeScript text, so no mark could sit in one).
    const MOVE_MARKS = [...fs.readFileSync(path.join(ROOT, 'ARCHITECTURE.md'), 'utf8').matchAll(/^Marks in (r\d+)'s moved code \(from (baselines\/[\w.-]+\.html)\): (\d+) casts, (\d+) non-null assertions$/gm)].map(m => ({ release: m[1], baseline: m[2], casts: +m[3], bangs: +m[4], legacy: legacyNames(m[2]), nowCasts: 0, nowBangs: 0 }));
    const markMove = (sf, n) => {
      const st = sf.statements.find(x => x.pos <= n.pos && n.end <= x.end);
      if (!st) return null;
      // The declarator holding the mark, never a neighbour in its statement (the second r52 review).
      const fns = ts.isFunctionDeclaration(st) && st.name ? [[st.name.text, st]] : ts.isVariableStatement(st) ? st.declarationList.declarations.filter(d => ts.isIdentifier(d.name) && d.pos <= n.pos && n.end <= d.end).map(d => [d.name.text, d.initializer && (ts.isArrowFunction(d.initializer) || ts.isFunctionExpression(d.initializer)) ? d.initializer : null]) : [];
      const names = fns.map(([name, f]) => (f && f.parameters.length && ts.isIdentifier(f.parameters[0].name) && f.parameters[0].name.text === 'M' && name.endsWith('In') ? name.slice(0, -2) : name));
      for (const mv of [...MOVE_MARKS].reverse()) if (names.some(x => mv.legacy.has(x))) return mv;
      return null;
    };
    for (const id of MODS) {
      const f = id + '.ts', sf = prog.getSourceFile(path.join(APP, f)), txt = sf.text;
      const at = n => `${f}:${sf.getLineAndCharacterOfPosition(n.getStart(sf)).line + 1}`;
      const lead = n => (ts.getLeadingCommentRanges(txt, n.pos) || []).map(c => txt.slice(c.pos, c.end)).join('\n');
      // Which lines hold a comment and which hold code, from the tokens and
      // the comments around them, so a // inside a string or a regular
      // expression is never taken for one.
      const commentLines = new Set(), codeLines = new Set(), ranges = new Map();
      const mark = (set, a, z) => { for (let l = sf.getLineAndCharacterOfPosition(a).line, e = sf.getLineAndCharacterOfPosition(z).line; l <= e; l++) set.add(l); };
      const tokens = n => {
        for (const c of [...(ts.getLeadingCommentRanges(txt, n.pos) || []), ...(ts.getTrailingCommentRanges(txt, n.end) || [])]) { mark(commentLines, c.pos, c.end); ranges.set(c.pos, [c.pos, c.end]); }
        const kids = n.getChildren(sf);
        if (!kids.length && n.kind !== ts.SyntaxKind.EndOfFileToken) mark(codeLines, n.getStart(sf), n.end);
        kids.forEach(tokens);
      };
      tokens(sf);
      appComments.set(id, [...ranges.values()]);
      const lineComments = l => [...ranges.values()].filter(([a, z]) => sf.getLineAndCharacterOfPosition(a).line <= l && sf.getLineAndCharacterOfPosition(z).line >= l).map(([a, z]) => txt.slice(a, z)).join('\n');
      const named = (n, re, held) => {
        const l = sf.getLineAndCharacterOfPosition(n.getStart(sf)).line;
        const above = l > 0 && commentLines.has(l - 1) && !codeLines.has(l - 1) ? lineComments(l - 1) : '';
        return re.test(lineComments(l)) || re.test(above) || held.some(c => re.test(c));
      };
      const visit = (n, held) => {
        if (n.kind === ts.SyntaxKind.AnyKeyword) anys.push(`${at(n)} the word any`);
        const reads = ts.isIdentifier(n) || ts.isCallExpression(n) || ts.isAwaitExpression(n) || ts.isPropertyAccessExpression(n) || ts.isElementAccessExpression(n);
        const inType = x => { if (x.parent && ts.isModuleDeclaration(x.parent) && x.parent.name === x) return true; for (let u = x.parent; u; u = u.parent) { if (ts.isTypeNode(u)) return true; if (ts.isStatement(u) || ts.isExpression(u)) return false; } return false; };
        // The property a destructuring takes (`uid` in `const { uid: _u } = it`)
        // names a property, not a value: the checker gives such a name any, and
        // the binding beside it (`_u`) is the value, read here like any other
        // (found in r52, on planFor's `{ uid: _u, ss: _s, ...p }`).
        const propName = x => !!x.parent && ts.isBindingElement(x.parent) && x.parent.propertyName === x;
        const wrapped = x => { let u = x.parent; while (u && (ts.isParenthesizedExpression(u) || (ts.isPropertyAccessExpression(u) && u.name === x))) { x = u; u = u.parent; } return !!u && (ts.isAsExpression(u) || ts.isTypeAssertionExpression(u)); };
        if (reads && !inType(n) && !propName(n) && !wrapped(n) && isAny(n)) anys.push(`${at(n)} ${n.getText(sf).slice(0, 50).replace(/\s+/g, ' ')}`);
        if ((ts.isFunctionDeclaration(n) || ts.isMethodDeclaration(n) || ts.isConstructorDeclaration(n)) && !n.body) overloads.push(at(n));
        if (ts.isIndexSignatureDeclaration(n) && loose(n.type)) open++;
        if (ts.isTypeReferenceNode(n) && n.typeName.getText(sf) === 'Record' && n.typeArguments && n.typeArguments.length === 2 && n.typeArguments[0].kind === ts.SyntaxKind.StringKeyword && loose(n.typeArguments[1])) open++;
        const isCast = ((ts.isAsExpression(n) || ts.isTypeAssertionExpression(n)) && n.type.getText(sf) !== 'const') || ts.isTypePredicateNode(n) || (ts.isParameter(n) && unchecked(n));
        const isBang = ts.isNonNullExpression(n) || ((ts.isVariableDeclaration(n) || ts.isPropertyDeclaration(n)) && !!n.exclamationToken);
        const mv = isCast || isBang ? markMove(sf, n) : null;
        if (isCast) {
          if (mv) mv.nowCasts++; else casts++;
          if (!named(n, CAST, held)) unexplained.push(`${at(n)} ${n.getText(sf).slice(0, 50).replace(/\s+/g, ' ')}`);
          if (n.type && holdsParam(n.type, n)) generic.push(`${at(n)} ${n.getText(sf).slice(0, 50)}`);
        }
        if (isBang) {
          if (mv) mv.nowBangs++; else bangs++;
          if (!named(n, BANG, held)) unexplained.push(`${at(n)} ${n.getText(sf).slice(0, 50).replace(/\s+/g, ' ')}`);
        }
        const own = ts.isStatement(n) || ts.isVariableDeclaration(n) || ts.isPropertyAssignment(n) || ts.isClassElement(n) ? [...held, lead(n)] : held;
        ts.forEachChild(n, k => visit(k, own));
      };
      visit(sf, []);
    }
    ok(anys.length === 0, 'no value in src/app/ has the type any, found by the type checker (an expression wrapped in a cast excepted, as the cast makes it explicit)', anys);
    ok(unexplained.length === 0, `every cast and every ! in src/app/ has a comment naming it (${casts} casts, ${bangs} !)`, unexplained);
    ok(generic.length === 0, 'no cast in src/app/ is to a type that is or holds a type parameter (a generic helper would hide casts from the count)', generic);
    ok(overloads.length === 0, 'no function, method or constructor in src/app/ is declared without a body: no overloads (their signatures are not checked against the implementation) and no `declare function`', overloads);
    const arch = fs.readFileSync(path.join(ROOT, 'ARCHITECTURE.md'), 'utf8');
    const cap = re => +((arch.match(re) || [])[1]);
    const cc = cap(/^Casts: (\d+)$/m), cb = cap(/^Non-null assertions: (\d+)$/m), co = cap(/^Open types: (\d+)$/m);
    ok(cc >= 0 && cb >= 0 && co >= 0 && casts <= cc && bangs <= cb && open <= co, `src/app/ has no more casts, ! or open types than ARCHITECTURE.md records (${casts} of ${cc}, ${bangs} of ${cb}, ${open} of ${co})`);
    ok(casts >= cc && bangs >= cb && open >= co, 'when a cast, a ! or an open type goes, the number in ARCHITECTURE.md is lowered to match, so it stays gone', { casts, cc, bangs, cb, open, co });
    for (const mv of MOVE_MARKS) {
      ok(mv.legacy.size > 300, `${mv.release}'s marks are told apart by the legacy declarations of ${mv.baseline} (${mv.legacy.size})`);
      ok(mv.nowCasts <= mv.casts && mv.nowBangs <= mv.bangs, `the code ${mv.release} moved has no more casts or ! than ARCHITECTURE.md records for it (${mv.nowCasts} of ${mv.casts}, ${mv.nowBangs} of ${mv.bangs})`);
      ok(mv.nowCasts >= mv.casts && mv.nowBangs >= mv.bangs, `when a cast or a ! in the code ${mv.release} moved goes, its number in ARCHITECTURE.md is lowered to match`, { casts: mv.nowCasts, recorded: mv.casts, bangs: mv.nowBangs, recordedBangs: mv.bangs });
    }
  }
  // An error handled in a module carries a comment (r51, the outside review):
  // every `catch` block in src/app/, and every handler given to a promise
  // (`.catch(fn)`, `["catch"](fn)`, the second function of `.then`), ends in
  // a throw, logs the error (a statement of its own calling `log`, the
  // error log in src/app/storage.ts, since r56, when `log` moved) or holds a
  // comment, read from the syntax tree, saying why the error is expected and
  // what the fallback is; a handler must be written in place, so it can be
  // read. A `finally` may not return, which would swallow an error silently.
  // Whether a comment says why is review's to judge.
  {
    const silent = [];
    for (const id of MODS) {
      const f = id + '.ts', txt = fs.readFileSync(path.join(APP, f), 'utf8');
      const sf = ts.createSourceFile(f, txt, ts.ScriptTarget.Latest, true);
      const comments = appComments.get(id) || [];
      const where = n => `${f}:${sf.getLineAndCharacterOfPosition(n.getStart(sf)).line + 1}`;
      // A comment in the block itself, not in a function nested inside it.
      const nested = []; const fns = x => { if (x !== undefined && ts.isFunctionLike(x)) nested.push([x.getStart(sf), x.end]); ts.forEachChild(x, fns); };
      fns(sf);
      const hasComment = b => comments.some(([a, z]) => a >= b.getStart(sf) && z <= b.end && !nested.some(([p, q]) => p > b.getStart(sf) && a >= p && z <= q));
      // Ends in a throw: the block's own last statement, so a throw that only sometimes runs, or one in a nested function, does not count.
      const endsInThrow = b => ts.isBlock(b) && b.statements.length > 0 && ts.isThrowStatement(b.statements[b.statements.length - 1]);
      // Logs it: a statement of the block's own that is a call to `log` (r56), so a log in a nested function, or one that only sometimes runs, does not count.
      const logsIt = b => ts.isBlock(b) && b.statements.some(st => ts.isExpressionStatement(st) && ts.isCallExpression(st.expression) && ts.isIdentifier(st.expression.expression) && st.expression.expression.text === 'log');
      const handler = (fn, at) => {
        if (!fn || !ts.isFunctionLike(fn) || !fn.body) { silent.push(`${where(at)} (a handler not written in place)`); return; }
        if (!hasComment(fn.body) && !endsInThrow(fn.body) && !logsIt(fn.body)) silent.push(where(at));
      };
      // A return, break or continue in a finally ends it early and drops an error in flight.
      const returnsIn = x => ts.isReturnStatement(x) || ts.isBreakStatement(x) || ts.isContinueStatement(x) || (!ts.isFunctionLike(x) && !!ts.forEachChild(x, c => returnsIn(c) || undefined));
      const visit = n => {
        if (ts.isCatchClause(n) && !hasComment(n.block) && !endsInThrow(n.block) && !logsIt(n.block)) silent.push(where(n));
        if (ts.isTryStatement(n) && n.finallyBlock && returnsIn(n.finallyBlock)) silent.push(`${where(n.finallyBlock)} (a return, break or continue in finally)`);
        if (ts.isCallExpression(n)) {
          const e = n.expression;
          const name = ts.isPropertyAccessExpression(e) ? e.name.text : ts.isElementAccessExpression(e) && ts.isStringLiteralLike(e.argumentExpression) ? e.argumentExpression.text : '';
          if (name === 'catch') handler(n.arguments[0], n);
          if (name === 'then' && n.arguments.length > 1) handler(n.arguments[1], n);
        }
        ts.forEachChild(n, visit);
      };
      visit(sf);
    }
    ok(silent.length === 0, 'every catch and promise handler in src/app/ ends in a throw, logs the error or carries a comment saying why the error is expected, and no finally returns, breaks or continues', silent);
  }
  // The history of the code is docs/ARCHIVE.md's, not the comments' (CA-4, from V's audit of 2026-11-10): a comment
  // says the rule and its reason, which stand on their own, so it names no tracker row in any form the tracker's IDs
  // take (NEW-110, REV13-2, PENDING 338, 387-B3, W-1, F5, 2.27-S1 and the rest below; the specs' rule IDs, such as
  // S-6 or L-41, are not rows and stay), and a build (r54, 2.57) only where the code still reads what that build saved or
  // does. Those build names are counted against ARCHITECTURE.md's number, which only falls, as the casts' does. A
  // suite's file name (tests/r36.js) is a path to it, not history, and is not counted.
  {
    const TRACKER = /\b(?:NEW-\d+|UAT-\d+|REV\d+(?:-\w+)?|R\d{2}-\d+|R-S?\d+|PENDING \d+|CA-\d+|CL-\d+|ST-\d+|RC-\d+|P-S\d-\d+|P-r\d+b?|U-\d+|W-\d+|A-S?\d+|N-\d+|F\d+|AUD-\d+|HK-r\d+|\d{3}-[A-Z]\d*|\d\.\d{2}-[A-Z]\d+)\b/g;
    const BUILD = /\b(?:r\d{2,3}(?:\.\d)?|2\.\d{2})\b/g;
    const rows = []; let builds = 0;
    for (const id of MODS) {
      const txt = fs.readFileSync(path.join(APP, id + '.ts'), 'utf8');
      for (const [a, z] of appComments.get(id) || []) {
        const c = txt.slice(a, z).replace(/tests\/[\w.-]+\.js/g, '');
        for (const m of c.match(TRACKER) || []) rows.push(`${id}.ts: ${m}`);
        builds += (c.match(BUILD) || []).length;
      }
    }
    ok(rows.length === 0, 'no comment in src/app/ names a tracker row: the reason it gives stands on its own, and the history is docs/ARCHIVE.md\'s', rows);
    const cb = +((fs.readFileSync(path.join(ROOT, 'ARCHITECTURE.md'), 'utf8').match(/^Builds named in comments: (\d+)$/m) || [])[1]);
    ok(cb >= 0 && builds <= cb, `src/app/'s comments name no more builds than ARCHITECTURE.md records (${builds} of ${cb}): a build is named only where the code reads what it saved or does`);
    ok(builds >= cb, 'when a comment stops naming a build, the number in ARCHITECTURE.md is lowered to match', { builds, cb });
  }
  // Every stored value is read in one place (r56.1, PENDING 305): localStorage
  // and IndexedDB are named only in storage.ts, logstore.ts (where the log is kept, 2.85) and the sync's own modules (sync.ts and the save and notes
  // split out of it, save.ts and syncnotes.ts), and JSON text is
  // parsed only by records.ts's parseJson, so every raw value comes through
  // the readers that check it. The legacy parts keep their account and
  // screen keys until phase 5. Read from the syntax tree's identifiers, so a
  // mention in a comment is not one.
  {
    const hits = [];
    const ALLOWED = { localStorage: ['storage', 'logstore', 'sync', 'save', 'syncnotes'], indexedDB: ['storage', 'logstore'], sessionStorage: [] };
    for (const id of MODS) {
      const f = id + '.ts', txt = fs.readFileSync(path.join(APP, f), 'utf8');
      const sf = ts.createSourceFile(f, txt, ts.ScriptTarget.Latest, true);
      const walk = n => {
        if (ts.isIdentifier(n) && Object.prototype.hasOwnProperty.call(ALLOWED, n.text) && !ALLOWED[n.text].includes(id) && !(n.parent && ts.isPropertyAccessExpression(n.parent) && n.parent.name === n)) hits.push(`${f}:${sf.getLineAndCharacterOfPosition(n.getStart(sf)).line + 1} ${n.text}`);
        if (ts.isPropertyAccessExpression(n) && ts.isIdentifier(n.expression) && n.expression.text === 'JSON' && n.name.text === 'parse' && id !== 'records') hits.push(`${f}:${sf.getLineAndCharacterOfPosition(n.getStart(sf)).line + 1} JSON.parse`);
        ts.forEachChild(n, walk);
      };
      walk(sf);
    }
    ok(hits.length === 0, 'localStorage and IndexedDB are named only in storage.ts, logstore.ts and the sync\'s own modules (sync.ts, save.ts, syncnotes.ts), and JSON is parsed only by records.ts (every stored value comes through one reader)', hits);
  }
  // The screen frame (2.78.1, NEW-218): the page scrolls inside #page and the document never does, so nothing outside
  // frame.ts scrolls or reads the document's scroll, by any of its names (the page itself is scrolled by frame.ts, or
  // by an element's scrollIntoView, which scrolls the frame). And every message goes through toast.ts's rules
  // (NEW-217): no other module looks at the toast to time a message of its own. Read from the syntax tree, so a
  // mention in a comment is not one.
  {
    const hits = [];
    const SCROLL = new Set(['scroll', 'scrollTo', 'scrollBy', 'scrollY', 'scrollX', 'pageYOffset', 'pageXOffset', 'scrollingElement']);
    // The document's own scroll by its elements: document.documentElement.scrollTop, document.body.scrollLeft.
    const DOC_EL = new Set(['document.documentElement', 'document.body', 'document.scrollingElement']);
    const TOAST_ID = new Set(["'toast'", '"toast"', "'#toast'", '"#toast"']);
    for (const id of MODS) {
      if (id === 'frame') continue;
      const f = id + '.ts', txt = fs.readFileSync(path.join(APP, f), 'utf8');
      const sf = ts.createSourceFile(f, txt, ts.ScriptTarget.Latest, true);
      const at = n => `${f}:${sf.getLineAndCharacterOfPosition(n.getStart()).line + 1}`;
      const walk = n => {
        // window.scrollTo and the like, or document.scrollingElement.
        if (ts.isPropertyAccessExpression(n) && SCROLL.has(n.name.text) && ts.isIdentifier(n.expression) && ['window', 'document', 'self', 'globalThis'].includes(n.expression.text)) hits.push(at(n) + ' ' + n.getText());
        if (ts.isPropertyAccessExpression(n) && ['scrollTop', 'scrollLeft'].includes(n.name.text) && DOC_EL.has(n.expression.getText().replace(/\s+/g, ''))) hits.push(at(n) + ' ' + n.getText());
        // A bare scrollY read off the global, or a bare scrollTo() or scrollBy() called on it.
        const bare = n.parent && ts.isPropertyAccessExpression(n.parent) && n.parent.name === n;
        if (ts.isIdentifier(n) && ['scrollY', 'pageYOffset', 'scrollX', 'pageXOffset'].includes(n.text) && !bare) hits.push(at(n) + ' ' + n.text);
        if (ts.isCallExpression(n) && ts.isIdentifier(n.expression) && ['scroll', 'scrollTo', 'scrollBy'].includes(n.expression.text)) hits.push(at(n) + ' ' + n.expression.text + '()');
        // The toast found by its id or selector, however it is written.
        if (id !== 'toast' && ts.isCallExpression(n) && ts.isPropertyAccessExpression(n.expression) && ['getElementById', 'querySelector', 'querySelectorAll'].includes(n.expression.name.text) && n.arguments.length && TOAST_ID.has(n.arguments[0].getText())) hits.push(at(n) + ' ' + n.getText());
        ts.forEachChild(n, walk);
      };
      walk(sf);
    }
    ok(hits.length === 0, 'the page is scrolled only through frame.ts, and only toast.ts looks at the toast (one frame, one set of message rules)', hits);
  }
  // The unit a load was entered in is stored with it (2.73, the full review's L01-1): no module reads it back from
  // the number. A load's unit is read from its number (`unitOnGrid`) only where that is the rule: a load the app made
  // is in the unit its equipment's steps are in (session.ts, oddloads.ts for a row's grey load, worktaps.ts,
  // worksets.ts, loadsteps.ts, and history.ts for the load the app asked), a plan item's step has no unit field (units.ts), a save from before units were stored
  // takes its units once at load (normalize.ts), a comparison of two copies reads that unit as absent (merge.ts canon),
  // and the suites' hook quotes a number the way the app quotes a load it made (main.ts). The guess every reader used before, `typedUnit`, and the readers built on it are gone. Read from the
  // syntax tree's identifiers, so a mention in a comment is not one.
  {
    const hits = [];
    const GRID = ['units', 'session', 'oddloads', 'worktaps', 'worksets', 'loadsteps', 'history', 'normalize', 'merge', 'main'];
    const GONE = new Set(['typedUnit', 'typedOtherIn', 'typedOther', 'typedIn']);
    for (const id of MODS) {
      const f = id + '.ts', txt = fs.readFileSync(path.join(APP, f), 'utf8');
      const sf = ts.createSourceFile(f, txt, ts.ScriptTarget.Latest, true);
      const walk = n => {
        if (ts.isIdentifier(n) && ((n.text === 'unitOnGrid' && !GRID.includes(id)) || GONE.has(n.text))) hits.push(`${f}:${sf.getLineAndCharacterOfPosition(n.getStart(sf)).line + 1} ${n.text}`);
        ts.forEachChild(n, walk);
      };
      walk(sf);
    }
    ok(hits.length === 0, 'no module reads the unit a load was entered in back from its number: unitOnGrid is named only where a load the app made, a plan step or a save from before units were stored is read, and typedUnit is gone', hits);
  }
  // Every module is laid out by Prettier from the committed .prettierrc.json,
  // so layout is never a matter of taste or of hand (layout never changes
  // code). A data table may keep its rows on
  // their own lines behind `// prettier-ignore`, only at a module's top
  // level and only with a comment directly above saying why; the check
  // prints each so a review sees them. Until r51 the r49 and r50 modules
  // were exempt, which was an exception, not a standard.
  {
    const files = MODS.map(id => path.join(APP, id + '.ts'));
    const { spawnSync } = require('child_process');
    const pr = spawnSync(process.execPath, [require.resolve('prettier/bin/prettier.cjs'), '--check', ...files], { encoding: 'utf8', cwd: ROOT });
    ok(files.length > 20 && pr.status === 0, `every module in src/app/ is formatted by Prettier (${files.length} files)`, (pr.stdout + pr.stderr).trim().split('\n').filter(l => /\[warn\]|error/i.test(l)).slice(0, 10));
    const bad = [], tables = [];
    for (const id of MODS) {
      const f = id + '.ts', txt = fs.readFileSync(path.join(APP, f), 'utf8');
      const sf = ts.createSourceFile(f, txt, ts.ScriptTarget.Latest, true);
      const topRanges = sf.statements.flatMap(st => (ts.getLeadingCommentRanges(txt, st.pos) || []).map(c => ({ ...c, st })));
      for (const m of txt.matchAll(/prettier-ignore/g)) {
        const at = topRanges.find(c => c.pos <= m.index && m.index < c.end);
        if (!at) { bad.push(`${f}: a prettier-ignore inside a declaration, or not a comment of its own`); continue; }
        const before = topRanges.filter(c => c.st === at.st && c.end <= at.pos);
        if (!before.length) { bad.push(`${f}: the prettier-ignore on ${at.st.name ? at.st.name.text : 'a declaration'} has no comment above it saying why`); continue; }
        tables.push(`${f}: ${txt.slice(before[before.length - 1].pos, before[before.length - 1].end).replace(/^\/[/*]\s*|\s*\*\/$/g, '').slice(0, 90)}`);
      }
    }
    ok(bad.length === 0, `a prettier-ignore sits only on a top-level declaration, under a comment saying why (${tables.length}: ${tables.join('; ')})`, bad);
  }
  // The checker's settings are the ones ARCHITECTURE.md relies on, and it
  // reads every module: a tsconfig that covered one file passed everything
  // (the r51 mutation test).
  {
    const read = ts.readConfigFile(path.join(ROOT, 'tsconfig.json'), ts.sys.readFile);
    const conf = read.error ? null : ts.parseJsonConfigFileContent(read.config, ts.sys, ROOT);
    const o = conf ? conf.options : {};
    const need = { strict: true, noUnusedLocals: true, noUnusedParameters: true, noImplicitReturns: true, noFallthroughCasesInSwitch: true, exactOptionalPropertyTypes: true, isolatedModules: true, noEmit: true };
    const off = Object.entries(need).filter(([k, v]) => o[k] !== v).map(([k]) => k);
    const unread = conf ? MODS.filter(id => !conf.fileNames.map(f => path.resolve(f)).includes(path.join(APP, id + '.ts'))) : MODS;
    ok(conf && off.length === 0 && unread.length === 0, 'tsconfig.json keeps the strict settings on and reads every module', { off, unread: unread.slice(0, 5), error: read.error && read.error.messageText });
  }
  const { spawnSync } = require('child_process');
  const tsc = spawnSync(process.execPath, [require.resolve('typescript/bin/tsc'), '--noEmit', '-p', path.join(ROOT, 'tsconfig.json')], { encoding: 'utf8' });
  ok(tsc.status === 0, 'the typed modules pass the TypeScript checker (strict)', (tsc.stdout + tsc.stderr).trim().split('\n').slice(0, 10));
  // The bundler resolves a module by its path and nothing else: a `browser`
  // or `exports` map in package.json would hand it another file in place of
  // a module (the r51 mutation test), and scripts/join.js pins the
  // extensions it may try.
  {
    const pkg = JSON.parse(fs.readFileSync(path.join(ROOT, 'package.json'), 'utf8'));
    const maps = ['browser', 'exports', 'imports', 'module', 'main'].filter(k => k in pkg);
    ok(maps.length === 0, 'package.json has no field that maps a module to another file', maps);
    ok(/resolveExtensions:\s*\['\.ts',\s*'\.js'\]/.test(fs.readFileSync(path.join(ROOT, 'scripts', 'join.js'), 'utf8')), 'scripts/join.js resolves imports to .ts and .js files only');
  }
  // scripts/config.js, which the build and the tests read, gives exactly the
  // values src/app/config.ts defines: a loader that changed one passed, with
  // the page saying one build and its meta tag another (the r51 mutation test).
  {
    const esbuild = require('esbuild');
    const out = esbuild.buildSync({ entryPoints: [path.join(APP, 'config.ts')], bundle: true, format: 'cjs', platform: 'neutral', write: false, logLevel: 'silent' }).outputFiles[0].text;
    const file = path.join(require('os').tmpdir(), `ironlog-config-${process.pid}.cjs`); fs.writeFileSync(file, out);
    let direct; try { direct = require(file); } finally { fs.unlinkSync(file); }
    const keys = [...new Set([...Object.keys(direct), ...Object.keys(cfg)])];
    const differ = keys.filter(k => JSON.stringify(direct[k]) !== JSON.stringify(cfg[k]));
    ok(keys.length > 10 && differ.length === 0, 'scripts/config.js gives the values src/app/config.ts defines, no more and no less', differ);
  }
  // The shipped build (dist/, and the preview) is index.html with what
  // scripts/build.js adds: the head script, the account settings, the
  // loader's local copies, the boot script and the install metadata. The
  // app script is index.html's byte for byte, the account settings are
  // supabase.config.json's, the Content Security Policy's hashes are the
  // inline scripts', and everything else build.js writes is pinned by hash
  // in tests/dist-page.json, which changes only when build.js does, on
  // purpose and in review (the r51 review: a timer that wiped the log,
  // put in the boot script, reached dist/ with every check green).
  {
    const crypto = require('crypto'), { spawnSync } = require('child_process');
    const sha = t => crypto.createHash('sha256').update(t, 'utf8').digest('hex');
    const scripts = h => [...h.matchAll(/<script>([\s\S]*?)<\/script>/g)].map(m => m[1]);
    const pageApp = scripts(fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8')).sort((a, b) => b.length - a.length)[0];
    const pinned = JSON.parse(fs.readFileSync(path.join(__dirname, 'dist-page.json'), 'utf8'));
    const cloud = JSON.parse(fs.readFileSync(path.join(ROOT, 'supabase.config.json'), 'utf8'));
    const tmp = fs.mkdtempSync(path.join(require('os').tmpdir(), 'ironlog-dist-'));
    for (const [kind, args] of [['live', []], ['preview', ['--preview']]]) {
      const dir = path.join(tmp, kind);
      const own = require('./h').PREVIEW_PROJECT;
      const b = spawnSync(process.execPath, [path.join(ROOT, 'scripts', 'build.js'), ...args, '--out', dir], { encoding: 'utf8', cwd: ROOT, env: { ...process.env, ...own } });
      if (b.status !== 0) { ok(false, `scripts/build.js builds the ${kind} app`, (b.stdout + b.stderr).trim().split('\n').slice(-3)); continue; }
      const html = fs.readFileSync(path.join(dir, 'index.html'), 'utf8');
      const all = scripts(html), app = [...all].sort((a, b) => b.length - a.length)[0];
      ok(app === pageApp, `the ${kind} build's app script is index.html's, byte for byte`);
      // The live app's are the repository's; the preview's are the project its build was given, never the live one (2.95.5).
      const acct = `window.IRONLOG_SUPABASE=${JSON.stringify(kind === 'live' ? { url: cloud.url, key: cloud.key } : { url: own.PREVIEW_SUPABASE_URL, key: own.PREVIEW_SUPABASE_KEY })};`;
      ok(all.includes(acct), `the ${kind} build's account settings are ${kind === 'live' ? "supabase.config.json's" : 'those of the project it was given'}`);
      if (kind === 'preview') {
        const host = new URL(cloud.url).host;
        const text = fs.readdirSync(dir).filter(f => /\.(html|js|webmanifest)$/.test(f)).map(f => fs.readFileSync(path.join(dir, f), 'utf8')).join('');
        ok(!text.includes(host) && !text.includes(cloud.key), "nothing in the preview names the live app's project");
        const tried = [['given nothing', { PREVIEW_SUPABASE_URL: '', PREVIEW_SUPABASE_KEY: '' }], ["given the live app's", { PREVIEW_SUPABASE_URL: cloud.url, PREVIEW_SUPABASE_KEY: cloud.key }], ["given the live app's address alone", { PREVIEW_SUPABASE_URL: cloud.url + '/', PREVIEW_SUPABASE_KEY: 'sb_publishable_other' }]]
          .filter(([, env]) => spawnSync(process.execPath, [path.join(ROOT, 'scripts', 'build.js'), '--preview', '--out', path.join(tmp, 'no')], { cwd: ROOT, env: { ...process.env, ...env } }).status === 0).map(([w]) => w);
        ok(!tried.length, "a preview does not build with no project of its own, or with the live app's", tried);
      }
      const csp = (html.match(/<meta http-equiv="Content-Security-Policy" content="([^"]*)"/) || [])[1] || '';
      const want = all.map(t => `'sha256-${crypto.createHash('sha256').update(t, 'utf8').digest('base64')}'`);
      ok(want.every(h => csp.includes(h)) && (csp.match(/'sha256-/g) || []).length === want.length, `the ${kind} build's Content Security Policy allows exactly its ${all.length} inline scripts`);
      const rest = html.replace(app, '{{APP}}').replace(acct, '{{ACCT}}').replace(/(<meta http-equiv="Content-Security-Policy" content=")[^"]*/, '$1{{CSP}}').split(cfg.APP_VERSION).join('{{APP_VERSION}}');
      ok(sha(rest) === pinned[kind], `everything else in the ${kind} build's page is what tests/dist-page.json pins (change it on purpose when scripts/build.js changes)`, { now: sha(rest), pinned: pinned[kind] });
    }
    fs.rmSync(tmp, { recursive: true, force: true });
  }
}

// 6. Nothing behind the model's back (phase 3b, r52; ARCHITECTURE.md). The
// engine and the analytics are functions of a model: the log, the date and
// the caches come in through M and nowhere else. So every function taking
// the model, and every declaration it reaches through any reference (a call,
// or a function passed as a value, such as .filter(isWork) or .sort(sessCmp)),
// in any module and through any import, reads no clock (util's today,
// Date.now, a new Date() with no arguments), nothing random (Math.random,
// util's uid), nothing from the store or the live model, no global but
// JavaScript's own listed below (window, document, storage, timers, fetch,
// performance and crypto are not on it), and no value a module keeps and
// changes at its top level (a let or var, a constant written through by name
// anywhere in src/app/ or by Object's own writers, or a value made at load by
// running a function, whose closure could keep state), other than the one
// listed. Intl is listed: the engine's sentences word dates in the phone's
// language, as they did in r51. The code is read as written, so a value that
// is undefined only when it runs, a write through a local alias, and a read
// built by reflection are beyond it: tests/engine.js freezes every module
// table and watches the log for writes while the engine runs, and review
// reads the rest.
{
  const acorn = require('acorn'), esbuild = require('esbuild');
  const { freeNames, scanWrites } = require('../scripts/scope');
  const APP = path.join(ROOT, 'src', 'app');
  const ids = SRC_CODE.filter(f => f.startsWith('app/')).map(f => f.slice(4, -3));
  // JavaScript's own names that read nothing outside the code: no clock, no randomness, no page.
  const PURE_GLOBALS = new Set(['Array', 'Boolean', 'Date', 'Error', 'Infinity', 'Intl', 'JSON', 'Map', 'Math', 'NaN', 'Number', 'Object', 'RangeError', 'RegExp', 'Set', 'String', 'Symbol', 'TypeError', 'WeakMap', 'WeakSet', 'isFinite', 'isNaN', 'parseFloat', 'parseInt', 'undefined']);
  // Module values that change after load, allowed where reading them changes no result (each with its reason).
  const STATE_OK = { 'format.DTF': 'a store of date formatters, one per format, made once: the same words with or without it (r46)' };
  // Declarations that read the clock or randomness, by module and name.
  const BANNED = { 'util.today': 'the clock', 'util.uid': 'randomness', 'store.*': 'the store', 'live.*': 'the live model' };
  const mods = new Map();
  for (const id of ids) {
    const js = esbuild.transformSync(fs.readFileSync(path.join(APP, id + '.ts'), 'utf8'), { loader: 'ts', format: 'esm' }).code;
    const ast = acorn.parse(js, { ecmaVersion: 'latest', sourceType: 'module' });
    const decl = new Map(), kind = new Map(), imp = new Map();
    for (const st of ast.body) {
      const s2 = st.type === 'ExportNamedDeclaration' ? st.declaration : st;
      if (st.type === 'ImportDeclaration') { for (const sp of st.specifiers) imp.set(sp.local.name, { from: path.relative(APP, path.resolve(path.dirname(path.join(APP, id)), st.source.value)).split(path.sep).join('/'), name: sp.imported ? sp.imported.name : '*' }); continue; }
      if (!s2) continue;
      if (s2.type === 'FunctionDeclaration') { decl.set(s2.id.name, s2); kind.set(s2.id.name, 'function'); }
      else if (s2.type === 'VariableDeclaration') for (const d of s2.declarations) if (d.id.type === 'Identifier') { decl.set(d.id.name, d); kind.set(d.id.name, s2.kind); }
    }
    mods.set(id, { js, ast, decl, kind, imp });
  }
  // Every module value written after load: a let or var, or anything a declaration in any module writes through.
  const written = new Set();
  for (const [id, m] of mods) {
    for (const [n, k] of m.kind) if (k !== 'const' && k !== 'function') written.add(`${id}.${n}`);
    for (const [, d] of m.decl) for (const w of scanWrites(d)) { const i = m.imp.get(w); written.add(i ? `${i.from}.${i.name}` : `${id}.${w}`); }
    // And what Object's own writers change: Object.assign, defineProperty,
    // defineProperties and setPrototypeOf on a module's value (the second
    // r52 review wrote one with Object.assign). A write through a local
    // alias is beyond a reading of the code; tests/engine.js freezes every
    // module value, so such a write throws there.
    for (const [, d] of m.decl) (function walk(n) {
      if (!n || typeof n.type !== 'string') return;
      if (n.type === 'CallExpression' && n.callee.type === 'MemberExpression' && !n.callee.computed && n.callee.object.type === 'Identifier' && n.callee.object.name === 'Object' && ['assign', 'defineProperty', 'defineProperties', 'setPrototypeOf'].includes(n.callee.property.name) && n.arguments[0]) {
        let t = n.arguments[0]; while (t.type === 'MemberExpression') t = t.object;
        if (t.type === 'Identifier') { const i = m.imp.get(t.name); if (i) written.add(`${i.from}.${i.name}`); else if (m.decl.has(t.name)) written.add(`${id}.${t.name}`); }
      }
      for (const k in n) { if (k === 'type') continue; const v = n[k]; if (Array.isArray(v)) v.forEach(walk); else if (v && typeof v.type === 'string') walk(v); }
    })(d);
  }
  const starts = [];
  for (const [id, m] of mods) for (const [n, d] of m.decl) { const f = d.type === 'FunctionDeclaration' ? d : d.init && /Function/.test(d.init.type) ? d.init : null; if (f && f.params.length && f.params[0].type === 'Identifier' && f.params[0].name === 'M') starts.push(`${id}.${n}`); }
  const problems = [], seen = new Set();
  // Within one declaration, the clock and randomness in any form the code can
  // be read to name them (the r52 review planted Math['random'](), Date(),
  // new Date(...[]) and a date formatter given no date, and the first rule
  // passed each): Date only as new Date(...) with arguments and none spread,
  // or Date.UTC and Date.parse; Math only as Math.<name>, never random; a
  // global never read through a computed name; and no format() or
  // formatToParts() called without a value, which formats now. A read
  // assembled by reflection (Object.getOwnPropertyDescriptor and the like) is
  // beyond a reading of the code and is review's to catch.
  const inCode = (id, d) => {
    // A global is a name the declaration leaves free that its module neither imports nor declares.
    const out = [], m = mods.get(id), free = new Set([...freeNames(d)].filter(x => !m.imp.has(x) && !m.decl.has(x)));
    (function walk(n, up) {
      if (!n || typeof n.type !== 'string') return;
      const p = up[up.length - 1];
      if (n.type === 'Identifier' && free.has(n.name) && !(p && p.type === 'MemberExpression' && p.property === n && !p.computed) && !(p && p.type === 'Property' && p.key === n && !p.computed && !p.shorthand)) {
        if (n.name === 'Date') {
          const asNew = p && p.type === 'NewExpression' && p.callee === n && p.arguments.length > 0 && p.arguments.every(a => a.type !== 'SpreadElement');
          const asPure = p && p.type === 'MemberExpression' && p.object === n && !p.computed && ['UTC', 'parse'].includes(p.property.name);
          if (!asNew && !asPure) out.push('Date other than new Date(a date) (the clock)');
        }
        if (n.name === 'Math' && !(p && p.type === 'MemberExpression' && p.object === n && !p.computed && p.property.name !== 'random')) out.push('Math.random or Math as a value');
        if (p && p.type === 'MemberExpression' && p.object === n && p.computed) out.push(`a computed read of the global ${n.name}`);
      }
      // A formatter's format reads now when given no date: refused with no
      // argument or with undefined, null or void written in its place, and
      // taken as a value (the second r52 review called a bound one). An
      // argument that is undefined only when the code runs is beyond a
      // reading of the code.
      if (n.type === 'MemberExpression' && !n.computed && ['format', 'formatToParts'].includes(n.property.name)) {
        const call = p && p.type === 'CallExpression' && p.callee === n ? p : null;
        const a = call && call.arguments[0];
        if (!call) out.push(`${n.property.name} taken as a value (it reads now when called with no date)`);
        else if (!a || (a.type === 'Identifier' && a.name === 'undefined') || (a.type === 'Literal' && a.value === null) || (a.type === 'UnaryExpression' && a.operator === 'void') || a.type === 'SpreadElement') out.push(`${n.property.name}() with no date (the clock)`);
      }
      const next = [...up, n];
      for (const k in n) { if (k === 'type') continue; const v = n[k]; if (Array.isArray(v)) v.forEach(x => walk(x, next)); else if (v && typeof v.type === 'string') walk(v, next); }
    })(d, []);
    return out;
  };
  const visit = (key, trail) => {
    if (seen.has(key)) return; seen.add(key);
    const [id, n] = [key.slice(0, key.indexOf('.')), key.slice(key.indexOf('.') + 1)];
    const ban = BANNED[key] || BANNED[`${id}.*`];
    if (ban) { problems.push(`${trail.join(' > ')} reads ${ban} (${key})`); return; }
    const m = mods.get(id), d = m && m.decl.get(n);
    if (!d) { problems.push(`${trail.join(' > ')}: ${key} is not a declaration of src/app/`); return; }
    if (written.has(key) && !STATE_OK[key]) problems.push(`${trail.join(' > ')} reads ${key}, a value kept and changed at a module's top level`);
    // A value made at load by running a function written in src/app/ (an
    // immediately called function, or one of the modules' own): its closure
    // can keep state no write above shows (the second r52 review kept a
    // counter so).
    if (d.type === 'VariableDeclarator' && d.init && !STATE_OK[key]) (function walk(x) {
      if (!x || typeof x.type !== 'string' || /Function/.test(x.type)) return;
      if (x.type === 'CallExpression' || x.type === 'NewExpression') {
        const c = x.callee;
        if (/Function/.test(c.type) || (c.type === 'Identifier' && (m.decl.has(c.name) || (m.imp.has(c.name) && m.imp.get(c.name).from)))) problems.push(`${[...trail, key].join(' > ')} is made at load by running ${c.type === 'Identifier' ? c.name : 'a function written in place'}, whose closure can keep state`);
      }
      for (const k in x) { if (k === 'type') continue; const v = x[k]; if (Array.isArray(v)) v.forEach(walk); else if (v && typeof v.type === 'string') walk(v); }
    })(d.init);
    for (const x of inCode(id, d)) problems.push(`${[...trail, key].join(' > ')} uses ${x}`);
    for (const u of freeNames(d)) {
      if (u === n) continue;
      const i = m.imp.get(u);
      if (i) visit(`${i.from}.${i.name}`, [...trail, key]);
      else if (m.decl.has(u)) visit(`${id}.${u}`, [...trail, key]);
      else if (!PURE_GLOBALS.has(u)) problems.push(`${[...trail, key].join(' > ')} reads the global ${u}`);
    }
  };
  for (const s0 of starts) visit(s0, []);
  ok(problems.length === 0 && starts.length >= 97 && seen.size > starts.length, `every function taking the model (${starts.length}) and all it reaches (${seen.size - starts.length} more declarations) read the log, the date and the caches only through the model: no clock, randomness, store, live model, page or module state but the listed`, problems.slice(0, 8));
}

// 7. One name for every number (r61, PENDING 350; V, 2026-10-25: "why do we
// have hardcode?", "nothing should be" hardcoded). In src/app/, a number
// written in code is 0, 1 or 2, a literal type, or part of a named constant:
// an UPPER_CASE const declared at the top of a module, its value or a table
// it holds (built by a function called in its initialiser included, not a
// function merely stored in it). Any other number is a rule's number with no
// name, which is how a rule and the words that state it drifted apart (the
// Guide's numbers are now built from the same constants). A constant declared
// inside a function is not one: it is made again on every call, and cannot be
// read by the Guide or a test.
{
  const ts = require('typescript');
  const APP = path.join(ROOT, 'src', 'app');
  const SMALL = new Set(['0', '1', '2']);
  const NAMED = /^[A-Z][A-Z0-9_]*$/;
  const topNamed = d => ts.isVariableDeclaration(d) && ts.isIdentifier(d.name) && NAMED.test(d.name.text) && ts.isVariableDeclarationList(d.parent) && (d.parent.flags & ts.NodeFlags.Const) !== 0 && ts.isVariableStatement(d.parent.parent) && ts.isSourceFile(d.parent.parent.parent);
  // A function run where it is written: the callee of a call, through parentheses (an IIFE).
  const called = fn => { let c = fn; while (ts.isParenthesizedExpression(c.parent)) c = c.parent; return ts.isCallExpression(c.parent) && c.parent.expression === c; };
  const inNamed = n => { for (let p = n.parent; p; p = p.parent) { if (topNamed(p)) return true; if ((ts.isFunctionLike(p) && !called(p)) || ts.isSourceFile(p)) return false; } return false; };
  const typePos = n => ts.isLiteralTypeNode(n.parent) || (ts.isPrefixUnaryExpression(n.parent) && ts.isLiteralTypeNode(n.parent.parent));
  const bare = []; let named = 0;
  for (const f of SRC_CODE.filter(f => f.startsWith('app/'))) {
    const txt = fs.readFileSync(path.join(ROOT, 'src', f), 'utf8');
    const sf = ts.createSourceFile(f, txt, ts.ScriptTarget.Latest, true);
    const walk = n => {
      if (ts.isNumericLiteral(n) && !SMALL.has(n.text) && !typePos(n)) {
        if (inNamed(n)) named++;
        else bare.push(`${f}:${sf.getLineAndCharacterOfPosition(n.getStart(sf)).line + 1} ${n.text}`);
      }
      ts.forEachChild(n, walk);
    };
    walk(sf);
  }
  ok(bare.length === 0 && named > 500, `every number in src/app/ past 0, 1 and 2 is part of a named constant (${named} of them)`, bare.slice(0, 12));
}

// The build this one replaces is kept as a baseline and read by the
// migration and seams suites (r45: CLAUDE.md asked for it, nothing checked).
{
  const ver = (cfg.APP_VERSION.match(/-r(\d+)(?:\.(\d+))?$/) || []).slice(1).map(Number);
  const base = fs.readdirSync(path.join(ROOT, 'baselines')).filter(f => /^r\d+(-\d+)?\.html$/.test(f));
  const num = f => f.replace('.html', '').slice(1).split('-').map(Number);
  const older = base.filter(f => { const [a, b] = num(f); return a < ver[0] || (a === ver[0] && (b || 0) < (ver[1] || 0)); });
  const newest = older.sort((a, b) => { const x = num(a), y = num(b); return x[0] - y[0] || (x[1] || 0) - (y[1] || 0); }).pop();
  ok(ver.length && newest && num(newest)[0] >= ver[0] - 1, `the build before r${ver[0]} is in baselines/ (${newest})`);
  const mig = fs.readFileSync(path.join(__dirname, 'migration.js'), 'utf8');
  const unread = base.filter(f => !mig.includes(`'baselines/${f}'`));
  ok(unread.length === 0, 'every baseline is loaded by tests/migration.js', unread);
  // A baseline is a published build and never changes: each is pinned by
  // hash in baselines/SHA256SUMS, so an edit to one (the r51 review made the
  // same change in a baseline and in the source, and the move check saw no
  // difference) shows as a change to that file in review. A new baseline is
  // added to the list with `sha256sum baselines/<file> >> baselines/SHA256SUMS`.
  {
    const crypto = require('crypto');
    const sums = Object.fromEntries(fs.readFileSync(path.join(ROOT, 'baselines', 'SHA256SUMS'), 'utf8').trim().split('\n').map(l => { const [h, f] = l.trim().split(/\s+\*?/); return [path.basename(f), h]; }));
    const bad = base.filter(f => sums[f] !== crypto.createHash('sha256').update(fs.readFileSync(path.join(ROOT, 'baselines', f))).digest('hex')).map(f => `${f}: ${sums[f] ? 'changed' : 'not listed'}`);
    const gone = Object.keys(sums).filter(f => !base.includes(f));
    ok(base.length > 30 && bad.length === 0 && gone.length === 0, 'every baseline is the published build its hash in baselines/SHA256SUMS says', [...bad, ...gone.map(f => `${f}: listed, missing`)]);
  }
}

// The documents against the repository (r46). CLAUDE.md called the Claude
// artifact a shipping channel for 17 days after OWNER.md recorded it retired,
// and 147 lines of its code stayed in src/ because of it. Prose cannot be
// checked by a machine, but the things prose names can be.
{
  const docs = ['CLAUDE.md', 'tests/SUITES.md', 'OWNER.md', 'FEEDBACK.md', 'SUPABASE.md'].filter(f => fs.existsSync(path.join(ROOT, f)));
  const pathish = /`([A-Za-z0-9_.\-]+\/[A-Za-z0-9_.\-\/]+\.[a-z]{2,4})`/g;
  const missing = [];
  for (const d of docs) {
    const txt = fs.readFileSync(path.join(ROOT, d), 'utf8');
    for (const m of txt.matchAll(pathish)) {
      const rel = m[1];
      if (/^(https?|node_modules|data\/)/.test(rel)) continue;
      // V's private notes are on his computer alone (section 17): there each one named must exist, elsewhere none does.
      if (rel.startsWith('private/') && !fs.existsSync(path.join(ROOT, 'private'))) continue;
      if (!fs.existsSync(path.join(ROOT, rel))) missing.push(`${d}: ${rel}`);
    }
  }
  ok(missing.length === 0, 'every repo file the documents name exists', missing);

  // What GitHub runs, too (r54): tests/moved.js was deleted in r54 and the workflow still ran it, so every Chromium shard of
  // pull request #47 failed before a suite ran, while every suite passed here, where nothing runs the workflow file.
  const wf = path.join(ROOT, '.github', 'workflows');
  const runs = [];
  for (const f of fs.readdirSync(wf).filter(f => /\.ya?ml$/.test(f)))
    for (const m of fs.readFileSync(path.join(wf, f), 'utf8').matchAll(/\bnode\s+((?:tests|scripts)\/[A-Za-z0-9_.\-\/]+\.js)\b/g)) runs.push([f, m[1]]);
  const gone = runs.filter(([, rel]) => !fs.existsSync(path.join(ROOT, rel))).map(([f, rel]) => `${f}: ${rel}`);
  ok(runs.length >= 3 && gone.length === 0, 'every script a GitHub workflow runs exists (' + runs.length + ')', gone);

  // The source parts, not index.html: since r49 the page's script is bundled
  // and its comments are gone, and the /*ai{ markers were comments.
  const src = fs.readdirSync(path.join(ROOT, 'src')).filter(f => /\.(js|html|css)$/.test(f)).map(f => fs.readFileSync(path.join(ROOT, 'src', f), 'utf8')).join('\n') + SRC_CODE.filter(f => f.startsWith('app/')).map(f => fs.readFileSync(path.join(ROOT, 'src', f), 'utf8')).join('\n');
  const back = ['/*ai{', '/*}ai', 'debriefPrompt', 'aiDigest', 'AI_STYLE', 'exProjection', 'loadAskCard', 'SIMPLE_HIDE'].filter(w => src.includes(w));
  ok(back.length === 0, 'nothing the documents record as removed is back in the source', back);

  const cm = fs.readFileSync(path.join(ROOT, 'CLAUDE.md'), 'utf8');
  ok(!/ships two ways|as a Claude artifact \(a hosted/.test(cm), 'CLAUDE.md does not call the retired artifact a shipping channel');
  const ver = (cfg.APP_VERSION.match(/-r([0-9.]+)$/) || [])[1];
  ok(ver && cm.includes(`Build r${ver},`), `CLAUDE.md says the build it is (r${ver})`, (cm.match(/Build r[0-9.]+/) || [])[0]);
}

// 8. index.html is what src/ builds to (CL-3, from tests/r36.js).
{
  const { execFileSync } = require('child_process');
  const joined = execFileSync('node', [path.join(ROOT, 'scripts', 'join.js'), '--stdout'], { encoding: 'utf8', maxBuffer: 64 << 20 });
  const html = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
  ok(joined === html, 'index.html is what src/ builds to, byte for byte (edit src/, then npm run join)', joined.length + ' vs ' + html.length);
}

// 9. The records read from the code (2.92, master plan Change 1): the inventory and the module map match the code; every
// suite the rules register names exists, and every check it quotes is in that suite; every name the glossary gives as
// the code behind a word is still in src/app/; the check-in briefs are in the repository; CLAUDE.md names the register.
{
  const { spawnSync } = require('child_process');
  const inv = spawnSync(process.execPath, [path.join(ROOT, 'scripts', 'inventory.js'), '--check'], { encoding: 'utf8' });
  ok(inv.status === 0, 'the inventory and the module map match the code, every feature rated (node scripts/inventory.js --check)', (inv.stdout || '').trim().split('\n').slice(0, 6));
  const rules = fs.readFileSync(path.join(ROOT, 'docs', 'RULES.md'), 'utf8');
  const entries = rules.split(/\n(?=## [A-Z]\. )/).slice(1);
  const noTests = entries.filter(e => !/\n\*\*Tests:\*\* /.test(e) || !/\n\*\*Sources:\*\* /.test(e)).map(e => e.split('\n')[0]);
  ok(entries.length >= 18 && !noTests.length, `every entry of the rules register has its sources and its tests (${entries.length})`, noTests);
  const named = [], quoted = [];
  for (const line of rules.match(/^\*\*Tests:\*\* .*$/gm) || []) {
    for (const m of line.matchAll(/`(tests\/[A-Za-z0-9_.\-\/]+\.js)`(?: "([^"]+)")?/g)) {
      if (!fs.existsSync(path.join(ROOT, m[1]))) named.push(m[1]);
      else if (m[2] && !fs.readFileSync(path.join(ROOT, m[1]), 'utf8').includes(m[2])) quoted.push(`${m[1]}: "${m[2]}"`);
    }
  }
  ok(!named.length && !quoted.length, 'every suite the rules register names exists, and each check it quotes is in that suite', [...named, ...quoted]);
  const gloss = fs.readFileSync(path.join(ROOT, 'docs', 'GLOSSARY.md'), 'utf8');
  const appText = fs.readdirSync(path.join(ROOT, 'src', 'app')).filter(f => f.endsWith('.ts')).map(f => fs.readFileSync(path.join(ROOT, 'src', 'app', f), 'utf8')).join('\n');
  const codeNames = [];
  for (const row of gloss.match(/^\| .* \|$/gm) || []) {
    const cells = row.split(' | ');
    for (const m of (cells[cells.length - 1] || '').matchAll(/`([A-Za-z_][A-Za-z0-9_]*)`/g)) codeNames.push(m[1]);
  }
  const gone = codeNames.filter(n => !new RegExp(`\\b${n}\\b`).test(appText));
  ok(codeNames.length >= 25 && !gone.length, `every name the glossary gives as the code behind a word is in src/app/ (${codeNames.length})`, gone);
  const briefs = ['claims-check', 'design-lead', 'lifter-test', 'security-privacy', 'housekeeper'];
  const badBrief = briefs.filter(b => { const f = path.join(ROOT, '.claude', 'agents', b + '.md'); return !fs.existsSync(f) || !new RegExp(`^---\\nname: ${b}\\ndescription: .+\\n---\\n`).test(fs.readFileSync(f, 'utf8')); });
  ok(!badBrief.length, 'the five check-in briefs are in .claude/agents/, each named and described', badBrief);
  const cm9 = fs.readFileSync(path.join(ROOT, 'CLAUDE.md'), 'utf8');
  ok(cm9.includes('`docs/RULES.md`') && cm9.includes('## Check-ins') && cm9.includes('`docs/VISION.md`') && !/a tracker for one lifter|a handful of users/i.test(cm9), 'CLAUDE.md opens on the vision, names the rules register and the check-ins, and no longer says one lifter or a handful of users');
}

// The message registry (src/app/messages.ts, 2.94), read as the page reads it: built on its own and run, each message's
// words drawn from its example values, so the checks below read what a lifter is shown.
const MSGS = (() => {
  const out = require('esbuild').buildSync({ entryPoints: [path.join(ROOT, 'src', 'app', 'messages.ts')], bundle: true, format: 'cjs', platform: 'node', write: false });
  const mod = { exports: {} };
  new Function('module', 'exports', 'require', out.outputFiles[0].text)(mod, mod.exports, require);
  return Object.entries(mod.exports.MSG).map(([id, m]) => ({ id, by: m.by, undo: !!m.undo, words: m.words(m.eg) }));
})();

// 10. One Undo rule (2.93, item 132; docs/RULES.md U): every message that says something was removed, deleted,
// discarded, cleared, erased, filled, loaded, skipped, trimmed or forgotten offers Undo, read from the message registry
// (2.94; until then from each toast call's syntax tree). The exceptions are the ones the register lists, each by its id
// and its words; one that offers Undo now, or is gone, fails too, so the list stays true. A change that deletes and says
// nothing is outside what this reads (the register says how those were audited).
{
  const DONE = /\b(removed|deleted|discarded|cleared|erased|filled|loaded|skipped|trimmed|forgotten)\b|Recently Deleted\*\*$/i;
  // Not an action: the change was not made.
  const NONE = /\bNothing (was|to)\b/;
  const EXCEPT = [
    ['photoRemoved', 'Photo removed'],
    ['forgotten', 'Forgotten'],
    ['logCleared', 'Log cleared'],
    ['accountDeleted', 'Account deleted'],
    ['demoNeverSaved', 'Demo data cleared. It never goes into an account.'],
    ['parkedRemoved', 'The workout set aside was removed'],
    ['discardedEmpty', 'Workout discarded'],
    ['editsDiscarded', 'Edits discarded']
  ];
  const missing = [], used = new Set();
  let read = 0;
  for (const m of MSGS) {
    if (!DONE.test(m.words) || NONE.test(m.words)) continue;
    read++;
    if (m.undo) continue;
    const ex = EXCEPT.find(([id, w]) => id === m.id && m.words.startsWith(w));
    if (ex) used.add(ex.join(': '));
    else missing.push(`${m.id}: "${m.words}"`);
  }
  const stale = EXCEPT.map(e => e.join(': ')).filter(e => !used.has(e));
  ok(read > 20 && !missing.length, `every message that says something was removed, deleted, discarded, cleared or filled offers Undo, or is an exception the rules register lists (${read} read)`, missing);
  ok(!stale.length, 'every exception to the Undo rule is still a message without Undo (none offers it now, none is gone)', stale);
  const reg = fs.readFileSync(path.join(ROOT, 'docs', 'RULES.md'), 'utf8');
  const u = (reg.split(/\n(?=## [A-Z]\. )/).find(e => e.startsWith('## U. ')) || '');
  const unlisted = EXCEPT.filter(([, w]) => !u.includes(`"${w}`)).map(e => e.join(': '));
  ok(u && !unlisted.length, 'the rules register lists each exception to the Undo rule by its words (docs/RULES.md U)', unlisted);
}

// 11. One message system (2.94; master plan, Change 7; V's items 2, 9, 22, 77): every message the app raises is
// declared in the registry and raised through it, so its words, whose it is, its Undo and its time are in one place.
// Read from the syntax tree of src/app/: no call of toast or noteOnce outside toast.ts, which raises them for the
// registry's say, sayWith and sayOnce, and no fx.toast in storage or sync; every message of the registry is raised
// somewhere, so none is left behind when its use goes; and each is of a known kind, with words.
{
  const ts = require('typescript');
  const outside = [], ids = new Set();
  for (const f of fs.readdirSync(path.join(ROOT, 'src', 'app')).filter(x => x.endsWith('.ts'))) {
    const sf = ts.createSourceFile(f, fs.readFileSync(path.join(ROOT, 'src', 'app', f), 'utf8'), ts.ScriptTarget.Latest, true);
    (function walk(n) {
      if (ts.isCallExpression(n)) {
        const e = n.expression;
        const name = ts.isIdentifier(e) ? e.text : ts.isPropertyAccessExpression(e) ? e.name.text : '';
        if (f !== 'toast.ts' && ['toast', 'noteOnce'].includes(name)) outside.push(`${f}:${sf.getLineAndCharacterOfPosition(n.getStart()).line + 1} ${e.getText(sf)}(…)`);
        if (['say', 'sayWith', 'sayOnce'].includes(name)) for (const a of n.arguments.slice(0, 1)) (function lit(x) { if (ts.isStringLiteral(x)) ids.add(x.text); else ts.forEachChild(x, lit); })(a);
        // An id handed on to a helper that says it (syncAndSay, exportFile): a string argument naming a message.
        for (const a of n.arguments) if (ts.isStringLiteral(a) && MSGS.some(m => m.id === a.text)) ids.add(a.text);
      }
      ts.forEachChild(n, walk);
    })(sf);
  }
  ok(MSGS.length > 150 && !outside.length, `every message is raised through the registry: no toast or noteOnce called outside toast.ts (${MSGS.length} messages)`, outside);
  const unsaid = MSGS.filter(m => !ids.has(m.id)).map(m => m.id);
  ok(!unsaid.length, 'every message in the registry is raised somewhere', unsaid);
  const odd = MSGS.filter(m => !['tap', 'news', 'note', 'pr'].includes(m.by) || !m.words.trim()).map(m => m.id);
  ok(!odd.length, 'every message says whose it is (a tap, news, a note, a PR) and has words', odd);
}

// 12. The whole-project check (V, 2026-12-21): docs/OPERATIONS.md, read before any task every session and rechecked at
// every release, is never older than 14 days (read against today's real date, on purpose: a check left undone stops the
// next merge), and every line that is not OK names a row PENDING.md holds with a release.
{
  const ops = fs.readFileSync(path.join(ROOT, 'docs', 'OPERATIONS.md'), 'utf8');
  const pend = fs.readFileSync(path.join(ROOT, 'PENDING.md'), 'utf8');
  const when = (ops.match(/^Last checked: (\d{4}-\d{2}-\d{2})/m) || [])[1];
  const age = when ? Math.floor((Date.now() - Date.parse(when + 'T00:00:00Z')) / 864e5) : null;
  ok(when && age >= -1 && age <= 14, `docs/OPERATIONS.md was rechecked in the last 14 days (${when || 'no date'}${age != null ? `, ${age} days ago` : ''})`);
  const rows = ops.split('\n').filter(l => /^\| [A-Z][\w ]+ \| /.test(l) && !/^\| Area \|/.test(l)).map(l => l.split(' | ').map(c => c.replace(/^\| |\s*\|$/g, '').trim()));
  const bad = [], placed = [];
  for (const [area, what, status, , row] of rows) {
    if (!['OK', 'GAP', 'DECISION', 'GATE'].includes(status)) { bad.push(`${area}: ${what.slice(0, 50)}: status "${status}"`); continue; }
    if (status === 'OK') continue;
    const line = pend.split('\n').find(l => row && l.startsWith(`| ${row} |`));
    const cells = line ? line.split(' | ') : [];
    if (!line || !(cells[3] || '').trim()) bad.push(`${area}: ${what.slice(0, 50)}: ${row || 'no row'}${line ? ' has no release' : ' is not in PENDING.md'}`);
    else placed.push(row);
  }
  ok(rows.length >= 30 && !bad.length, `every line of docs/OPERATIONS.md has a status, and each that is not OK names a PENDING.md row with a release (${rows.length} lines, ${placed.length} placed)`, bad);
  // Each release says what it changed (2.95.1): CHANGELOG.md has an entry for the version config.ts carries, which main
  // tags when it publishes it.
  const log = fs.readFileSync(path.join(ROOT, 'CHANGELOG.md'), 'utf8');
  const ver = (fs.readFileSync(path.join(ROOT, 'src', 'app', 'config.ts'), 'utf8').match(/DISPLAY_VERSION = '([^']+)'/) || [])[1];
  ok(!!ver && log.split('\n').includes(`## ${ver}`), `CHANGELOG.md says what ${ver} changed`);
}

// 13. A modifier is never a layout class by accident (2.95.1, NEW-357): the menu button's mark for a photo was "ph",
// also the page headings' class, so the button took their margins and bottom alignment and sat out of line on every
// wide screen. A class that modifies another (".ssb.ph") and is also a rule of its own that lays a box out (".ph", with
// display, margin, padding, position, alignment, flex, size, grid or gap) brings that layout with it. What does it on
// purpose, extending the layout it names, is listed with why; any other fails. One is listed since 3.0: the other was
// the meta line of a day's card in Plan, which the new Plan doesn't have.
{
  const css = require('../scripts/join').fill(fs.readFileSync(path.join(ROOT, 'src/02-style.css'), 'utf8')).replace(/\/\*[\s\S]*?\*\//g, '');
  const rules = [...css.matchAll(/([^{}]+)\{([^{}]*)\}/g)];
  const LAYOUT = /\b(display|margin|padding|position|align|justify|flex|width|height|float|grid|gap|top|left|right|bottom)\b/;
  const own = new Set();
  for (const [, sel, body] of rules) for (const one of sel.split(',')) if (/^\s*\.[\w-]+\s*$/.test(one) && LAYOUT.test(body)) own.add(one.trim().slice(1));
  const MEANT = new Map([
    ['btn.dd', 'the "Change" button on Today is a dropdown button, and .dd is that component\'s own class']
  ]);
  const found = new Set();
  for (const [, sel] of rules) for (const m of sel.matchAll(/\.([\w-]+)((?:\.[\w-]+)+)/g)) for (const mod of m[2].split('.').filter(Boolean)) if (own.has(mod)) found.add(`${m[1]}.${mod}`);
  const odd = [...found].filter(k => !MEANT.has(k));
  ok(!odd.length && [...MEANT.keys()].every(k => found.has(k)), `no class modifies another while laying a box out on its own, but the ${MEANT.size} that extend the layout they name on purpose`, { odd, listedButGone: [...MEANT.keys()].filter(k => !found.has(k)) });
}

// 14. A GitHub job installs the packages before it runs a script that needs one (2.95.1): the backup job's first run
// stopped on "Cannot find module 'esbuild'", which scripts/config.js loads, because it ran tests/backup.js with nothing
// installed. Each `node scripts/x.js` or `node tests/x.js` a workflow runs is followed through its own requires; one
// that reaches a package (not Node's own, not a file of this repository) needs `npm install` or `npm ci` earlier in
// the same job.
{
  const { builtinModules } = require('module');
  const own = new Set([...builtinModules, ...builtinModules.map(m => 'node:' + m)]);
  const needs = new Map();
  /** Whether a file of this repository, or anything it requires, requires a package. */
  const needsPkg = (file, seen = new Set()) => {
    if (needs.has(file)) return needs.get(file);
    if (seen.has(file) || !fs.existsSync(file)) return false;
    seen.add(file);
    const text = fs.readFileSync(file, 'utf8');
    let r = false;
    for (const m of text.matchAll(/require\(\s*['"]([^'"]+)['"]\s*\)/g)) {
      const id = m[1];
      if (id.startsWith('.')) { const p = require.resolve(path.resolve(path.dirname(file), id)); if (needsPkg(p, seen)) r = true; }
      else if (!own.has(id)) r = true;
    }
    needs.set(file, r);
    return r;
  };
  const bad = [];
  const dir = path.join(ROOT, '.github', 'workflows');
  for (const f of fs.readdirSync(dir).filter(x => /\.ya?ml$/.test(x))) {
    let inJobs = false, job = null, installed = false;
    for (const l of fs.readFileSync(path.join(dir, f), 'utf8').split('\n')) {
      if (/^jobs:\s*$/.test(l)) { inJobs = true; continue; }
      if (!inJobs) continue;
      if (/^\S/.test(l)) { inJobs = false; continue; }
      const j = l.match(/^  ([\w-]+):\s*$/);
      if (j) { job = j[1]; installed = false; continue; }
      if (/^\s*#/.test(l)) continue;
      if (/\bnpm (install|ci)\b/.test(l)) installed = true;
      for (const m of l.matchAll(/\bnode ((?:scripts|tests)\/[\w.-]+\.js)/g)) if (!installed && needsPkg(path.join(ROOT, m[1]))) bad.push(`${f} ${job}: ${m[1]}`);
    }
  }
  ok(!bad.length, 'every GitHub job installs the packages before it runs a script that needs one', bad);
}

// 15. An exercise of a workout or a plan is named as it is done (NEW-377): a variation that counts with another lift is
// held as that lift (exId) named by the variation (vr), so a line that reads the name from the item's exId says the
// wrong one, as 2.95 to 2.95.2 did in many places. The item's name is itemName's or shownEx's; what is about the lift
// itself, across workouts, is named by the lift: the places listed here, and the sheets of a lift's own settings, which
// hold its id and no item (`m.exId`). Since 3.0 the PRs' rows are in statsrecords.ts, and a reward is a third.
{
  const LIFTS = new Map([
    ['statsrecords.ts', 'a row of Recent PRs and the latest one in the section\'s line, a record the lift holds'],
    ['today.ts', 'the latest PR on Today, a record the lift holds'],
    ['rewardspage.ts', 'a reward of a lift (plates a side, up from its start, a goal reached), earned across its workouts']
  ]);
  const bad = [], used = new Set();
  const dir = path.join(ROOT, 'src', 'app');
  for (const f of fs.readdirSync(dir).filter(x => x.endsWith('.ts') && x !== 'model.ts')) {
    const src = fs.readFileSync(path.join(dir, f), 'utf8'), at = i => src.slice(0, i).split('\n').length;
    const hits = [...src.matchAll(/\bexName(?:In)?\((?:M, )?(?!m\.)[\w.[\]]+\.exId\b|\bEX(?:In)?\((?:M, )?(?!m\.)[\w.[\]]+\.exId\)\.name\b/g)].map(m => m.index);
    // The lift read from an item into a variable, then the variable's name said before the function ends.
    for (const m of src.matchAll(/\b(\w+) = EX(?:In)?\((?:M, )?(?!m\.)[\w.[\]]+\.exId\)[,;]/g)) {
      const end = src.slice(m.index).search(/\n(?:\}|  \},?)(?:\n|$)/), body = src.slice(m.index, end < 0 ? undefined : m.index + end);
      const say = body.search(new RegExp('\\$\\{' + m[1] + '\\.name\\b|: ' + m[1] + '\\.name\\b'));
      if (say >= 0) hits.push(m.index + say);
    }
    for (const i of hits) if (LIFTS.has(f)) used.add(f); else bad.push(`${f}:${at(i)}`);
  }
  ok(!bad.length && used.size === LIFTS.size, `an exercise of a workout or a plan is named as it is done, never by the lift it counts with (the ${LIFTS.size} places that name a lift's own record listed)`, { bad, gone: [...LIFTS.keys()].filter(f => !used.has(f)) });
}

// 16. A workflow's secret reaches only the step that uses it (NEW-382 to NEW-384, NEW-387; the laptop security review V
// relayed on 2026-12-21). The nightly backup gave the live database's password and the passphrase to its whole job,
// `npm install` included, where any package's install script could have read them (never set, so never exposed). The
// rules: no secret in a workflow's or a job's own env, only in a step's; no step that installs anything holds one; a job
// whose token may write to the repository installs nothing and runs no script that needs a package (the one that
// publishes the site did); and the two secrets that open the live database are named by no workflow here at all. The
// backup runs in V's private repository, from scripts/private-backup.yml, which he pastes there: the same rules hold
// for it, no pull request starts it, it installs no npm package, and the script it runs is the one here, by one exact
// commit and its fingerprint. Since 2.95.4 (NEW-389) the live site is published by one job, on main alone, through the
// github-pages environment; no workflow writes to gh-pages; and the preview's token sits beside no code of a pull request.
{
  const LIVE = /secrets\.(SUPA_DB_URL|BACKUP_PASSPHRASE)\b/;
  const INSTALLS = /\b(npm (install|ci|i)|npx|pnpm|yarn|pip3? install|apt(-get)? |apt\.postgresql\.org|curl [^\n|]*\|)/;
  /** What a workflow's text breaks of the rules, by line; `privately`, one that runs in the private repository. */
  const broken = (name, text, needsPkg, privately = false) => {
    const out = [], lines = text.split('\n');
    let inJobs = false, job = null, inSteps = false, step = null;
    const jobs = [];
    lines.forEach((raw, i) => {
      const l = raw.replace(/(^|\s)#.*$/, '');
      if (/^jobs:\s*$/.test(l)) { inJobs = true; return; }
      if (/^\S/.test(l)) inJobs = false;
      const j = inJobs && l.match(/^  ([\w-]+):\s*$/);
      if (j) { job = { name: j[1], steps: [], text: '' }; jobs.push(job); inSteps = false; step = null; }
      if (job && inJobs) {
        job.text += l + '\n';
        if (/^    steps:\s*$/.test(l)) { inSteps = true; return; }
        if (inSteps && /^    \S/.test(l)) inSteps = false;
        if (inSteps && /^      - /.test(l)) { step = { at: i + 1, text: '' }; job.steps.push(step); }
        if (inSteps && step) step.text += l + '\n';
      }
      if (/\bsecrets\./.test(l) && !(inJobs && inSteps)) out.push(`${name}:${i + 1} a secret given to a whole ${inJobs ? 'job' : 'workflow'}`);
    });
    // A write given to a whole workflow, or every one at once, reaches jobs the rules below read one at a time.
    const top = text.split(/^jobs:\s*$/m)[0].replace(/(^|\s)#.*$/gm, '');
    if (/^permissions:\s*write-all\s*$/m.test(top) || /^  [\w-]+: write\s*$/m.test(top)) out.push(`${name}: a write given to the whole workflow`);
    for (const x of jobs) {
      if (/^    permissions:\s*write-all\s*$/m.test(x.text)) out.push(`${name} ${x.name}: every write given to one job`);
      for (const s of x.steps) if (/\bsecrets\./.test(s.text) && INSTALLS.test(s.text)) out.push(`${name}:${s.at} a step that installs holds a secret`);
      if (/^      (contents|packages|actions|pull-requests|issues|id-token|deployments|pages): write\s*$/m.test(x.text)) {
        if (x.steps.some(s => INSTALLS.test(s.text))) out.push(`${name} ${x.name}: a job that may write to the repository installs packages`);
        for (const m of x.text.matchAll(/\bnode ((?:scripts|tests)\/[\w.-]+\.js)/g)) if (needsPkg(m[1])) out.push(`${name} ${x.name}: a job that may write to the repository runs ${m[1]}, which needs a package`);
      }
      // The live site (2.95.4, NEW-389): published by GitHub Pages from one job, on main, through the environment that
      // lets only main in and waits for V; no workflow writes to a branch it could be served from.
      if (/^      pages: write\s*$/m.test(x.text) && !(/^    environment:\s*\n      name: github-pages\s*$/m.test(x.text) && /github\.ref == 'refs\/heads\/main'/.test(x.text) && /github\.event_name != 'pull_request'/.test(x.text)))
        out.push(`${name} ${x.name}: may publish the live site from elsewhere than main, or past V's approval`);
      if (/\bgh-pages\b/.test(x.steps.map(s => s.text).join(''))) out.push(`${name} ${x.name}: writes to gh-pages`);
      // The preview's token can change what the preview shows: the job that holds it runs nothing a pull request wrote.
      if (/secrets\.PREVIEW_TOKEN\b/.test(x.text) && /actions\/checkout|\b(node|npm|npx|bash|sh) \S+/.test(x.steps.map(s => s.text).join(''))) out.push(`${name} ${x.name}: the preview's token beside code of a pull request`);
      if (!LIVE.test(x.text)) continue;
      if (!privately) out.push(`${name} ${x.name}: the live database's secrets in a workflow of this public repository`);
      if (/^\s*pull_request(_target)?:/m.test(text)) out.push(`${name} ${x.name}: the live database's secrets in a workflow a pull request starts`);
      if (/\b(npm|npx|pnpm|yarn)\b/.test(x.steps.map(s => s.text).join(''))) out.push(`${name} ${x.name}: npm in the job that holds the live database's secrets`);
      for (const m of x.text.matchAll(/\bnode ((?:scripts|tests)\/[\w.-]+\.js)/g)) if (needsPkg(m[1])) out.push(`${name} ${x.name}: ${m[1]} needs a package`);
    }
    return out;
  };
  const own = new Set(require('module').builtinModules.flatMap(m => [m, 'node:' + m]));
  /** Whether a script, or anything of this repository it requires, requires a package. */
  const needs = (file, seen = new Set()) => {
    const f = path.resolve(ROOT, file);
    if (seen.has(f)) return false;
    seen.add(f);
    return [...fs.readFileSync(f, 'utf8').matchAll(/require\(\s*['"]([^'"]+)['"]\s*\)/g)].some(m =>
      m[1].startsWith('.') ? needs(path.relative(ROOT, require.resolve(path.resolve(path.dirname(f), m[1]))), seen) : !own.has(m[1])
    );
  };
  const dir = path.join(ROOT, '.github', 'workflows');
  const bad = fs.readdirSync(dir).filter(x => /\.ya?ml$/.test(x)).flatMap(f => broken(f, fs.readFileSync(path.join(dir, f), 'utf8'), needs));
  ok(!bad.length, "a workflow's secret reaches only the step that uses it, the live database's two no workflow here, nothing outside runs where a token can write, and the live site is published from main alone", bad);
  const priv = fs.readFileSync(path.join(ROOT, 'scripts', 'private-backup.yml'), 'utf8'), script = fs.readFileSync(path.join(ROOT, 'scripts', 'backup.js'));
  const print = require('crypto').createHash('sha256').update(script).digest('hex');
  const off = broken('private-backup.yml', priv, needs, true);
  if (needs('scripts/backup.js')) off.push('scripts/backup.js needs a package');
  if (!/git fetch -q --depth 1 https:\/\/github\.com\/[\w/]+\.git [0-9a-f]{40}\n/.test(priv)) off.push('the script is not taken from one exact commit');
  if (!priv.includes(`echo "${print}  scripts/backup.js" | sha256sum --check`)) off.push('its fingerprint is not that of scripts/backup.js: name the commit that changed it, and V pastes the job again');
  if (!/private=\$\(gh api "repos\/\$GITHUB_REPOSITORY" --jq \.private \|\| true\)\n\s+if \[ "\$private" != "true" \]; then .*exit 1; fi/.test(priv)) off.push('it does not refuse to run where anyone can see its files');
  ok(!off.length, 'the backup V runs in his private repository keeps the same rules, and runs the script here by one exact commit and its fingerprint', off);
  // The rules find what they name: the backup as it was, planted here.
  const was = "on:\n  schedule:\n    - cron: '1 1 * * *'\njobs:\n  backup:\n    permissions:\n      contents: write\n    runs-on: ubuntu-latest\n    env:\n      SRC_URL: ${{ secrets.SUPA_DB_URL }}\n    steps:\n      - name: Install\n        run: npm install\n        env:\n          T: ${{ secrets.OTHER }}\n      - run: node scripts/backup.js\n";
  const found = broken('was.yml', was, () => true);
  ok(['whole job', 'installs holds', 'may write to the repository installs', 'of this public repository', 'npm in the job', 'needs a package'].every(w => found.some(x => x.includes(w))), 'and the check finds each of those faults in the backup as it was', found);
  // The preview's publish step is run as written, on a pull request's files that try to turn it: a git folder, a link or a
  // CNAME stops it before it calls git, which is the first thing to be given the token.
  const sh = (fs.readFileSync(path.join(dir, 'publish.yml'), 'utf8').split('- name: Publish the preview\n')[1].match(/^ {8}run: \|\n((?: {10}.*\n|\n)+)/m) || ['', ''])[1].replace(/^ {10}/gm, '');
  const tryWith = (plant, token = 'planted') => {
    const d = fs.mkdtempSync(path.join(require('os').tmpdir(), 'ironlog-preview-')), site = path.join(d, 'site'), bin = path.join(d, 'bin');
    fs.mkdirSync(site); fs.mkdirSync(bin); fs.writeFileSync(path.join(site, 'index.html'), 'x'); plant(site);
    fs.writeFileSync(path.join(bin, 'git'), `#!/bin/sh\ntouch "${d}/called"\nexit 1\n`, { mode: 0o755 });
    const r = require('child_process').spawnSync('bash', ['-e', '-c', sh], { cwd: d, encoding: 'utf8', timeout: 20000, env: { PATH: `${bin}:${process.env.PATH}`, PREVIEW_TOKEN: token, REPO: 'a/b', SAID: 's', GITHUB_REPOSITORY_OWNER: 'a', GITHUB_STEP_SUMMARY: path.join(d, 'sum') } });
    const called = fs.existsSync(path.join(d, 'called'));
    fs.rmSync(d, { recursive: true, force: true });
    return { status: r.status, called, said: (r.stdout.match(/::error::.*/) || [''])[0] };
  };
  const tricks = {
    'a git folder': d => { fs.mkdirSync(path.join(d, '.git')); fs.writeFileSync(path.join(d, '.git', 'config'), '[core]\n'); },
    'a git folder deeper': d => fs.mkdirSync(path.join(d, 'a', '.git'), { recursive: true }),
    'a git file': d => fs.writeFileSync(path.join(d, '.git'), 'gitdir: ../x\n'),
    'a link': d => fs.symlinkSync('/etc/hostname', path.join(d, 'l')),
    'a CNAME': d => fs.writeFileSync(path.join(d, 'CNAME'), 'ironapp.org\n')
  };
  const through = Object.entries(tricks).map(([k, f]) => [k, tryWith(f)]).filter(([, r]) => r.status !== 1 || r.called || !/may not/.test(r.said));
  const clean = tryWith(() => {}), none = tryWith(() => {}, '');
  ok(!through.length && clean.called && none.status === 1 && !none.called && /PREVIEW_TOKEN is not set/.test(none.said), "a pull request's files can't turn the preview's token: a git folder, a link or a CNAME stops the publish before git is called, clean files reach it, and with no token it says so", { through, clean, none });
  // And the publishing as it was until 2.95.4, with the live site's and the preview's jobs done wrong.
  const wasPub = "on:\n  push:\njobs:\n  publish:\n    permissions:\n      contents: write\n    steps:\n      - run: git push origin HEAD:gh-pages\n  live:\n    permissions:\n      pages: write\n    environment:\n      name: github-pages\n    steps:\n      - uses: actions/deploy-pages@x\n  preview:\n    steps:\n      - uses: actions/checkout@x\n      - run: node scripts/push.js\n        env:\n          T: ${{ secrets.PREVIEW_TOKEN }}\n";
  const foundPub = broken('was.yml', wasPub, () => false);
  const wide = [broken('w.yml', 'on: push\npermissions: write-all\njobs:\n  a:\n    steps:\n      - run: x\n', () => false), broken('w.yml', 'on: push\npermissions:\n  pages: write\njobs:\n  a:\n    steps:\n      - run: x\n', () => false), broken('w.yml', 'on: push\njobs:\n  a:\n    permissions: write-all\n    steps:\n      - run: x\n', () => false)];
  ok(wide.every(x => x.some(l => /write given/.test(l))), 'and a write given to a whole workflow, or every one to a job', wide);
  ok(['publish: writes to gh-pages', 'live: may publish the live site from elsewhere', "preview: the preview's token beside code"].every(w => foundPub.some(x => x.includes(w))), 'and the publishing as it was: a push to a branch the site is served from, a publish from any branch, a token beside a pull request\'s code', foundPub);
}

// 17. V's private notes stay private (V, 2026-12-22): this repository is public, so nothing under private/ and no package
// of the notes is ever tracked, git ignores both, and no tracked file copies the notes' own first lines. A decision has
// one home, so Claude Code's own memory stays off in this project, and a session starts from the notes when they are here.
{
  const git = (...a) => require('child_process').spawnSync('git', a, { cwd: ROOT, encoding: 'utf8' });
  const isPrivate = f => /(^|\/)private\//.test(f) || /ironlog-private-notes/.test(f);
  const ls = git('ls-files');
  if (ls.status === 0) {
    const kept = ls.stdout.split('\n').filter(isPrivate);
    ok(!kept.length, "none of V's private notes is tracked", kept);
    const open = ['private/DECISIONS.md', 'private/archive/docs/a.md', 'ironlog-private-notes.zip'].filter(f => git('check-ignore', '-q', f).status !== 0);
    ok(!open.length, 'and git ignores the folder and its package', open);
  }
  ok(['private/README.md', 'a/private/x.md', 'ironlog-private-notes-2.zip'].every(isPrivate) && !['scripts/private-backup.yml', 'docs/private.md'].some(isPrivate), 'and the check knows them from the files that only have the word in their name');
  const FIRST = ["# V's decisions, preferences, rejected ideas and criticisms", "# V's Apple Notes backlog: verbatim transcription", '# Ironlog plan from 2.91: every decision mapped', '# Ironlog: laptop cutover and security plan'];
  const copied = (ls.status === 0 ? ls.stdout.split('\n') : []).filter(f => /\.(md|txt|html|json)$/.test(f) && !f.startsWith('baselines/') && fs.existsSync(path.join(ROOT, f)) && FIRST.some(t => fs.readFileSync(path.join(ROOT, f), 'utf8').includes(t)));
  ok(!copied.length, 'and none is copied into a file that is', copied);
  const set = JSON.parse(fs.readFileSync(path.join(ROOT, '.claude', 'settings.json'), 'utf8')), cm = fs.readFileSync(path.join(ROOT, 'CLAUDE.md'), 'utf8');
  ok(set.autoMemoryEnabled === false && /^@private\/README\.md$/m.test(cm) && cm.includes('`private/DECISIONS.md`'), "a session reads V's notes when they are here, and Claude Code keeps no second memory");
}

// 18. Nobody in V's life is mentioned, even without a name (V, 2026-12-23; docs/STANDING.md, Real lifters' data): not in a
// file git tracks or would add, nor in a commit message not yet on GitHub; nor is a person named by how V
// knows them. Words are read across line breaks and comment marks. General words stay ("before friends sign up", "a few
// friends", "a gym friend"). baselines/ holds published builds, kept as they were. A pull request's own text isn't read
// here: whoever writes it keeps the rule.
{
  const WHO = "(?:V[\u2019']s|his|her|my|our|your|their)";
  const PEOPLE = new RegExp([
    `\\b(?:${WHO}|an?|the|one|another|same|this|that)(?: (?!gym |few )[\\w-]+){0,2} fri[e]nd\\b`, `\\b${WHO}(?: [\\w-]+)? fri[e]nds\\b`,
    '\\b(?:girl|boy)fri[e]nds?\\b', '\\b(?:wi[f]e|husb[a]nd|spo[u]se|fianc[\u00e9e]e?|bro[t]hers?|sis[t]ers?|sib[l]ings?|cou[s]ins?|room[m]ates?|co-?wor[k]ers?)\\b',
    `\\b${WHO} (?:mo[t]her|fa[t]her|mo[m]|da[d]|par[e]nts?|fam[i]ly|part[n]er|so[n]|daug[h]ter|un[c]le|au[n]t|neph[e]w|nie[c]e|bo[s]s)\\b`,
    '\\bv[i]a V\\b', '\\bV pas[s]ed on\\b', '\\b(?:lifters?|users?|people|someone|testers?) (?:he|V) (?:as[k]ed|kno[w]s|kne[w])\\b'
  ].join('|'), 'gi');
  const flat = t => t.replace(/\s*\n[\s/*#>|]*/g, ' ');
  const named = t => [...flat(t).matchAll(PEOPLE)].map(m => flat(t).slice(Math.max(0, m.index - 30), m.index + m[0].length + 30));
  const git = (...a) => require('child_process').spawnSync('git', a, { cwd: ROOT, encoding: 'utf8', maxBuffer: 1 << 28 });
  const ls = git('ls-files', '--cached', '--others', '--exclude-standard');
  if (ls.status === 0) {
    const found = ls.stdout.split('\n').filter(f => f && !f.startsWith('baselines/') && f !== 'package-lock.json' && fs.existsSync(path.join(ROOT, f)) && fs.statSync(path.join(ROOT, f)).isFile()).flatMap(f => {
      const t = fs.readFileSync(path.join(ROOT, f), 'utf8');
      return t.includes('\0') ? [] : named(t).map(x => `${f}: ${x}`);
    });
    ok(!found.length, "no file mentions the people in V's life, even without a name: say a lifter or a tester", found);
    const log = git('log', '--format=%h %B', 'HEAD', '--not', '--remotes');
    ok(log.status === 0 && !named(log.stdout).length, 'nor does a commit message not yet on GitHub', named(log.stdout));
  }
  // Made-up wording, a ~ in each so that this file passes its own check.
  const caught = ["V's fri~end, 2026-01-01", "(V's\n   // fri~end: a note)", "a fri~end's phone", 'the tall fri~end', "V's fri~ends", "his bro~thers", 'a girl~friend', "V's wi~fe", 'your co~usin', 'my mo~m', 'a user v~ia V', 'a lifter V pas~sed on', 'the people he as~ked'].filter(t => !named(t.replace('~', '')).length);
  const wrong = ['before friends sign up', 'V and a few friends', 'as a gym friend would', 'new-user friendliness', "every row, friends' included", 'a partner exercise in a superset', 'a tester on Android', 'the font family'].filter(t => named(t).length);
  ok(!caught.length && !wrong.length, 'and the check catches such wording, broken over two lines too, and lets general wording through', { caught, wrong });
}

// 19. A tracker row can be followed (V, 2026-12-23): what PENDING.md's open table names is here to be opened, so a fault can
// be shown again once the chat that found it is gone. A row fails when it names a file git doesn't track, or a place only
// that chat had. What the rows named before the rule is listed in tests/tracker-refs.json, row by row, and only shrinks:
// a new mention fails in an old row too, and one gone leaves the list. A row added since, while it is open, says how to
// show its fault: a script in tests/repro, or a part headed "Steps:"; whether the steps are enough stays a reader's
// judgment. One of V's private files is named private/<file>, looked for only where that folder is.
{
  const FIRST_WITH_STEPS = 436, REFS_MOST = 270;
  const NAMED = /(?<![\w/.-])(?:tests|src|scripts|docs|baselines|supabase|claude|private|\.github|\.claude)\/[\w./-]*\.\w+|\/(?:home\/claude|tmp)\b[\w./-]*|\bscratchpad\b|\bin the (?:session|project)\b/g;
  const rowsOf = t => { const at = t.indexOf('\n## Open'), to = t.indexOf('\n## ', at + 5); return t.slice(at, to < 0 ? undefined : to).split('\n').filter(l => /^\| /.test(l) && !/^\| ID \|/.test(l)).map(l => ({ id: l.split(' | ')[0].slice(2).trim(), status: (l.split(' | ')[2] || '').trim(), text: l })); };
  // The mentions of a row that lead nowhere, each once.
  const lost = (r, has) => [...new Set([...r.text.matchAll(NAMED)].map(m => m[0].replace(/[./]+$/, '')))].filter(m => !has(m)).sort();
  const unshown = r => { const n = +((r.id.match(/^NEW-(\d+)$/) || [])[1] || 0); return n >= FIRST_WITH_STEPS && /^(?:OPEN|NEW)\b/.test(r.status) && !/tests\/repro\/[\w-]+\.js|\bSteps:/.test(r.text); };
  const judge = (rows, has, old) => {
    const bad = [];
    for (const r of rows) { const l = lost(r, has), o = old[r.id] || []; for (const m of l) if (!o.includes(m)) bad.push(`${r.id}: ${m} can't be opened from here`); for (const m of o) if (!l.includes(m)) bad.push(`${r.id}: ${m} is gone from the row: take it off the list`); if (unshown(r)) bad.push(`${r.id}: no script in tests/repro and no "Steps:"`); }
    for (const id of Object.keys(old)) if (!rows.some(r => r.id === id)) bad.push(`${id}: the row is gone: take it off the list`);
    return bad;
  };
  const ls = require('child_process').spawnSync('git', ['ls-files', '--cached', '--others', '--exclude-standard'], { cwd: ROOT, encoding: 'utf8', maxBuffer: 1 << 26 });
  if (ls.status === 0) {
    const files = new Set(ls.stdout.split('\n')), notes = fs.existsSync(path.join(ROOT, 'private'));
    const has = m => files.has(m) || (m.startsWith('private/') && (!notes || fs.existsSync(path.join(ROOT, m))));
    const rows = rowsOf(fs.readFileSync(path.join(ROOT, 'PENDING.md'), 'utf8')), old = JSON.parse(fs.readFileSync(path.join(__dirname, 'tracker-refs.json'), 'utf8'));
    if (process.env.TRACKER_REFS) console.log(JSON.stringify(Object.fromEntries(rows.map(r => [r.id, lost(r, has)]).filter(x => x[1].length))));
    const bad = judge(rows, has, old), count = Object.values(old).flat().length;
    ok(rows.length > 300 && !bad.length, `what a tracker row names can be opened from this repository, or was named before the rule (${rows.length} rows)`, bad.slice(0, 20));
    ok(count <= REFS_MOST, `and the list of those only shrinks (${count})`, count);
  }
  const made = (id, status, text) => ({ id, status, text: `| ${id} | x | ${status} | ${text} |` }), yes = m => m === 'tests/week.js' || m === 'tests/repro/a.js';
  const says = (r, old = {}) => judge([r], yes, old).length;
  ok(says(made('NEW-9', 'FIXED', '`tests/week.js` section 2')) === 0 && says(made('NEW-9', 'FIXED', '`tests/nope.js`')) === 1 && says(made('NEW-9', 'OPEN', 'shown by /tmp/x/probe.js')) === 1 && says(made('NEW-9', 'OPEN', 'its script is in the session')) === 1 && says(made('NEW-9', 'OPEN', 'claude/ironlog-a.md')) === 1,
    'and the check catches a file that is not here, and a place only a chat had, in a made-up row');
  ok(says(made('NEW-9', 'OPEN', '`tests/nope.js`'), { 'NEW-9': ['tests/nope.js'] }) === 0 && says(made('NEW-9', 'OPEN', 'nothing named'), { 'NEW-9': ['tests/nope.js'] }) === 1 && says(made('NEW-9', 'OPEN', 'nothing named'), { 'NEW-8': ['tests/nope.js'] }) === 1,
    'and lets one named before the rule stand, until it is gone from its row');
  ok(says(made('NEW-900', 'OPEN', 'it goes wrong')) === 1 && says(made('NEW-900', 'OPEN', 'Steps: tap Finish')) === 0 && says(made('NEW-900', 'OPEN', '`node tests/repro/a.js`')) === 0 && says(made('NEW-900', 'DECISION PENDING', 'which one?')) === 0,
    'and asks a new open row for its script or its steps');
}

console.log(fails.length ? `${fails.length} FAILED` : 'ALL PASS'); process.exit(fails.length ? 1 : 0);
