// Mutation testing of the core math (item 172, V 2026-12-20): the code is broken on purpose in many small ways, one
// at a time, and each break must make a suite fail. A break no suite notices (a survivor) is a rule the tests do not
// hold; the share of breaks noticed is the score. Run weekly by .github/workflows/mutation.yml, its score published in
// that run's summary and its survivors in its report, and closed through Stack 3 (master plan, Change 2).
//
//   node scripts/mutate.js --list                       every break, by module
//   node scripts/mutate.js --run [--shard i/n] [--sample N] [--seed S] [--only file:line] [--fast] [--out f.json]
//                                                       --fast: only the suites that take seconds (usual, unit-analytics,
//                                                       unit-math), for a quick look on one machine; the weekly run
//                                                       uses every suite listed for each module
//   node scripts/mutate.js --report a.json b.json ...    one report from the shards' results
//
// A break is one change to one operator or value in a module of the core: a comparison's edge moved (< to <=), a
// comparison or a test turned round (=== to !==, && to ||), arithmetic swapped (+ to -, * to /), a number moved by
// one, a true made false, a ! taken off, Math.max made Math.min, a rounding changed. Each is made in a copy of the
// repository (the sandbox), the page built from it, and the module's suites run on it fastest first; the first that
// fails kills the break. The suites are those that check the module's rules, never a comparison with an older build
// or a stored digest of answers, which any change fails and so would prove nothing about the rules.
//
// A break that leaves the code doing the same thing (an equivalent mutant: `x * 1` as `x / 1`) survives every suite;
// a survivor is read by a person before a test is written for it.
'use strict';
const { execFileSync, spawnSync } = require('child_process');
const fs = require('fs');
const os = require('os');
const path = require('path');
const ts = require('typescript');

const ROOT = path.join(__dirname, '..');

/* The core's modules and the suites that hold their rules, fastest first (seconds on one core of a GitHub runner, to
   the nearest few: usual 1, unit-analytics 2, unit-math 10, week 30, loadrules 80, nextload 110, bests 120, progression 170). */
const TARGETS = {
  'src/app/setread.ts': ['usual', 'unit-analytics', 'unit-math', 'progression'],
  'src/app/usual.ts': ['usual', 'unit-analytics', 'progression'],
  'src/app/prs.ts': ['unit-analytics', 'bests'],
  'src/app/trend.ts': ['unit-analytics', 'progression'],
  'src/app/nextload.ts': ['nextload', 'progression'],
  'src/app/judge.ts': ['nextload', 'progression'],
  'src/app/loadsteps.ts': ['unit-math', 'nextload', 'loadrules', 'progression'],
  'src/app/askwords.ts': ['askwords', 'progression'],
  'src/app/rowask.ts': ['gray', 'one-ask'],
  'src/app/units.ts': ['unit-math', 'loadrules'],
  'src/app/engine.ts': ['usual', 'unit-analytics', 'loadrules', 'progression'],
  'src/app/weeks.ts': ['unit-analytics', 'week'],
};
// The suites that take seconds, for --fast.
const FAST = new Set(['usual', 'unit-analytics', 'unit-math']);
// A suite stopped past this many times its own time on the unbroken code is a break that loops: killed, as the
// convention counts a time-out.
const TIMEOUT_FACTOR = 3;

const SWAPS = {
  [ts.SyntaxKind.LessThanToken]: ['<='],
  [ts.SyntaxKind.LessThanEqualsToken]: ['<'],
  [ts.SyntaxKind.GreaterThanToken]: ['>='],
  [ts.SyntaxKind.GreaterThanEqualsToken]: ['>'],
  [ts.SyntaxKind.EqualsEqualsEqualsToken]: ['!=='],
  [ts.SyntaxKind.ExclamationEqualsEqualsToken]: ['==='],
  [ts.SyntaxKind.AmpersandAmpersandToken]: ['||'],
  [ts.SyntaxKind.BarBarToken]: ['&&'],
  [ts.SyntaxKind.PlusToken]: ['-'],
  [ts.SyntaxKind.MinusToken]: ['+'],
  [ts.SyntaxKind.AsteriskToken]: ['/'],
  [ts.SyntaxKind.SlashToken]: ['*'],
};
const CALLS = { 'Math.max': 'Math.min', 'Math.min': 'Math.max', 'Math.floor': 'Math.ceil', 'Math.ceil': 'Math.floor', 'Math.round': 'Math.floor' };

/** Every break in one module: { id, file, line, col, start, end, was, now, what }. */
function mutantsOf(file) {
  const src = fs.readFileSync(path.join(ROOT, file), 'utf8');
  const sf = ts.createSourceFile(file, src, ts.ScriptTarget.Latest, true, ts.ScriptKind.TS);
  const out = [];
  const add = (node, start, end, now, what) => {
    const { line, character } = sf.getLineAndCharacterOfPosition(start);
    out.push({ file, line: line + 1, col: character + 1, start, end, was: src.slice(start, end), now, what });
  };
  const visit = node => {
    // Types say nothing at run time, and a constant's declared value is the rule's number: both are left alone
    // where they are types; numbers are broken wherever the code reads them.
    if (ts.isTypeNode(node) || ts.isImportDeclaration(node) || ts.isExportDeclaration(node) || ts.isInterfaceDeclaration(node) || ts.isTypeAliasDeclaration(node)) return;
    if (ts.isBinaryExpression(node)) {
      const k = node.operatorToken.kind;
      // A + between strings joins text a lifter reads; its break changes words, not math, and wording has its own tests.
      const textual = k === ts.SyntaxKind.PlusToken && (ts.isStringLiteralLike(node.left) || ts.isStringLiteralLike(node.right) || ts.isTemplateExpression(node.left) || ts.isTemplateExpression(node.right));
      if (SWAPS[k] && !textual) for (const now of SWAPS[k]) add(node, node.operatorToken.getStart(sf), node.operatorToken.end, now, 'operator');
    }
    if (ts.isNumericLiteral(node)) {
      const v = Number(node.text);
      if (Number.isFinite(v)) add(node, node.getStart(sf), node.end, String(v === 0 ? 1 : v === 1 ? 0 : v + 1), 'number');
    }
    if (node.kind === ts.SyntaxKind.TrueKeyword) add(node, node.getStart(sf), node.end, 'false', 'boolean');
    if (node.kind === ts.SyntaxKind.FalseKeyword) add(node, node.getStart(sf), node.end, 'true', 'boolean');
    if (ts.isPrefixUnaryExpression(node) && node.operator === ts.SyntaxKind.ExclamationToken && !ts.isPrefixUnaryExpression(node.operand)) {
      add(node, node.getStart(sf), node.operand.getStart(sf), '', 'not removed');
    }
    if (ts.isCallExpression(node) && ts.isPropertyAccessExpression(node.expression)) {
      const name = node.expression.getText(sf);
      if (CALLS[name]) add(node, node.expression.getStart(sf), node.expression.end, CALLS[name], 'call');
    }
    ts.forEachChild(node, visit);
  };
  visit(sf);
  return out.map((m, i) => ({ id: `${path.basename(file, '.ts')}#${i}`, ...m }));
}

const allMutants = () => Object.keys(TARGETS).flatMap(mutantsOf);

/** A small seeded generator (mulberry32), so a sample is the same on every machine for a seed. */
function rng(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/* The sandbox: the repository copied without the published builds and the old builds kept for the migration suite, its
   node_modules and its history linked (tests/week.js takes an old build's source from it). Every break is made and built
   there, never in the working tree. */
function sandbox() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'mutation-sandbox-'));
  for (const f of fs.readdirSync(ROOT)) {
    if (['.git', 'node_modules', 'dist', 'dist-preview', 'baselines', 'screenshots'].includes(f)) continue;
    fs.cpSync(path.join(ROOT, f), path.join(dir, f), { recursive: true });
  }
  fs.symlinkSync(path.join(ROOT, 'node_modules'), path.join(dir, 'node_modules'), 'dir');
  fs.symlinkSync(path.join(ROOT, '.git'), path.join(dir, '.git'));
  fs.mkdirSync(path.join(dir, 'baselines'));
  return dir;
}

function build(dir) {
  const r = spawnSync(process.execPath, ['scripts/join.js'], { cwd: dir, encoding: 'utf8' });
  return r.status === 0 ? null : (r.stderr || r.stdout || '').slice(0, 400);
}

/** Runs one suite in the sandbox: its exit status and seconds, or 'timeout'. */
function runSuite(dir, suite, limitS) {
  const t = Date.now();
  const r = spawnSync(process.execPath, [`tests/${suite}.js`], { cwd: dir, encoding: 'utf8', timeout: limitS * 1000, env: { ...process.env, IRONLOG_JOBS: '1' } });
  const s = (Date.now() - t) / 1000;
  if (r.error && r.error.code === 'ETIMEDOUT') return { status: 'timeout', s };
  // Passed as tests/run.js reads a suite: it says ALL PASS (the fuzz suite, fuzz clean) and no line starts with FAIL.
  // Several suites print their failures and end with status 0, so the status alone is not the answer.
  const out = r.stdout || '';
  const pass = r.status === 0 && /ALL PASS|fuzz clean/.test(out) && !/^FAIL/m.test(out);
  return { status: pass ? 0 : r.status || 1, s, tail: out.split('\n').filter(l => /^FAIL/.test(l)).slice(0, 2).join(' | ').slice(0, 200) };
}

function run(opts) {
  let list = allMutants();
  if (opts.only) list = list.filter(m => `${m.file}:${m.line}` === opts.only || m.id === opts.only);
  if (opts.sample) {
    // Sampled within each module in proportion to its breaks, so every module is in every run.
    const r = rng(opts.seed);
    const byFile = Object.keys(TARGETS).map(f => list.filter(m => m.file === f));
    const total = list.length;
    list = byFile.flatMap(ms => {
      const n = Math.max(1, Math.round((opts.sample * ms.length) / total));
      const pick = ms.map(m => [r(), m]).sort((a, b) => a[0] - b[0]).slice(0, n).map(x => x[1]);
      return pick.sort((a, b) => a.start - b.start);
    });
  }
  const [si, sn] = opts.shard;
  list = list.filter((m, i) => i % sn === si - 1);
  const dir = sandbox();
  console.log(`sandbox ${dir}; ${list.length} breaks in shard ${si}/${sn}`);
  const err = build(dir);
  if (err) throw new Error(`the unbroken code does not build: ${err}`);
  // Each suite on the unbroken code: it must pass, and its time sets its limit.
  const suitesOf = f => TARGETS[f].filter(s => !opts.fast || FAST.has(s));
  const suites = [...new Set(list.flatMap(m => suitesOf(m.file)))];
  const limit = {};
  for (const s of suites) {
    const r = runSuite(dir, s, 1800);
    if (r.status !== 0) throw new Error(`tests/${s}.js fails on the unbroken code (${r.status}): ${r.tail || ''}`);
    limit[s] = Math.max(60, Math.ceil(r.s * TIMEOUT_FACTOR));
    console.log(`  ${s}: passes unbroken in ${r.s.toFixed(1)} s, limit ${limit[s]} s`);
  }
  const results = [];
  for (const m of list) {
    const abs = path.join(dir, m.file);
    const orig = fs.readFileSync(abs, 'utf8');
    fs.writeFileSync(abs, orig.slice(0, m.start) + m.now + orig.slice(m.end));
    const r = { ...m, status: 'survived', by: null, s: 0 };
    const berr = build(dir);
    if (berr) {
      r.status = 'no build';
      r.by = berr.split('\n')[0];
    } else {
      for (const s of suitesOf(m.file)) {
        const x = runSuite(dir, s, limit[s]);
        r.s += x.s;
        if (x.status !== 0) {
          r.status = x.status === 'timeout' ? 'timed out' : 'killed';
          r.by = `${s}${x.tail ? `: ${x.tail}` : ''}`;
          break;
        }
      }
    }
    fs.writeFileSync(abs, orig);
    results.push(r);
    console.log(`${r.status.padEnd(9)} ${m.id.padEnd(16)} ${m.file}:${m.line}:${m.col} ${JSON.stringify(m.was)} -> ${JSON.stringify(m.now)}${r.by ? `  [${r.by.slice(0, 90)}]` : ''}`);
  }
  build(dir);
  fs.rmSync(dir, { recursive: true, force: true });
  if (opts.out) fs.writeFileSync(opts.out, JSON.stringify({ shard: opts.shard, sample: opts.sample || null, seed: opts.seed, fast: !!opts.fast, results }, null, 1));
  return results;
}

/** The score by module, and every survivor, as Markdown. */
function report(results, header) {
  const files = Object.keys(TARGETS);
  const lines = [header, '', '| Module | Breaks | Killed | Survived | Did not build | Score |', '|---|---|---|---|---|---|'];
  let K = 0,
    N = 0;
  for (const f of files) {
    const rs = results.filter(r => r.file === f);
    if (!rs.length) continue;
    const killed = rs.filter(r => r.status === 'killed' || r.status === 'timed out').length;
    const nb = rs.filter(r => r.status === 'no build').length;
    const live = rs.length - nb;
    K += killed;
    N += live;
    lines.push(`| ${f.replace('src/app/', '')} | ${live} | ${killed} | ${live - killed} | ${nb} | ${live ? Math.round((100 * killed) / live) : 0}% |`);
  }
  lines.push(`| **All** | ${N} | ${K} | ${N - K} | | **${N ? Math.round((100 * K) / N) : 0}%** |`, '');
  const surv = results.filter(r => r.status === 'survived');
  if (surv.length) {
    lines.push('Survivors, each a rule no suite holds or a break that changes nothing (read before writing its test):', '');
    for (const r of surv.sort((a, b) => (a.file + a.start).localeCompare(b.file + b.start)))
      lines.push(`- \`${r.file}:${r.line}\` \`${r.was}\` → \`${r.now || '(removed)'}\``);
  }
  return lines.join('\n');
}

function main() {
  const a = process.argv.slice(2);
  const val = k => {
    const i = a.indexOf(k);
    return i >= 0 ? a[i + 1] : null;
  };
  if (a[0] === '--list') {
    const ms = allMutants();
    for (const f of Object.keys(TARGETS)) console.log(`${f}: ${ms.filter(m => m.file === f).length} breaks`);
    console.log(`all: ${ms.length}`);
    if (a.includes('--verbose')) for (const m of ms) console.log(`${m.id} ${m.file}:${m.line}:${m.col} ${m.what} ${JSON.stringify(m.was)} -> ${JSON.stringify(m.now)}`);
    return;
  }
  if (a[0] === '--report') {
    const all = a.slice(1).flatMap(f => JSON.parse(fs.readFileSync(f, 'utf8')).results);
    const first = a[1] ? JSON.parse(fs.readFileSync(a[1], 'utf8')) : {};
    console.log(report(all, `## Mutation score of the core math${first.sample ? ` (a sample of ${first.sample} breaks, seed ${first.seed})` : ''}`));
    return;
  }
  if (a[0] === '--run') {
    const shard = (val('--shard') || '1/1').split('/').map(Number);
    const results = run({ shard, sample: val('--sample') ? Number(val('--sample')) : 0, seed: Number(val('--seed') || 1), only: val('--only'), fast: a.includes('--fast'), out: val('--out') });
    console.log('\n' + report(results, `## Mutation score, shard ${shard.join('/')}`));
    return;
  }
  console.error('usage: node scripts/mutate.js --list | --run [--shard i/n] [--sample N] [--seed S] [--only file:line] [--out f.json] | --report files...');
  process.exit(2);
}

main();
