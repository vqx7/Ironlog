// Tests that can be trusted (item 172, V 2026-12-20): a pull request may not delete a suite, delete a check, change
// what a check asserts, take a suite out of the run, or leave one out of WebKit, unless PENDING.md's table "Checks
// changed or removed" names it with the reason. A check is a call `ok(condition, name, ...)`, the one form every
// suite's checks take; it is keyed by its suite and its name, and compared by its condition's source text.
//
//   node scripts/testtrust.js <base> [<head>]   compares two git revisions (head: the working tree when left out)
//   node scripts/testtrust.js --history <from>  every first-parent step of HEAD since <from>, each against the one
//                                               before it, listed whether or not the table names it (the audit)
//   node scripts/testtrust.js --self-test       proves the comparison on a planted deletion, change and removal
//
// What it does not see: a check whose condition reads the same text but means less because something it calls
// changed (a helper in tests/h.js, a fixture), a suite that returns before its checks, or a check made weaker by
// changing the code under test. Mutation testing (scripts/mutate.js) and the end review read those.
'use strict';
const { execFileSync } = require('child_process');
const fs = require('fs');
const path = require('path');
const acorn = require('acorn');

const ROOT = path.join(__dirname, '..');
const TESTS = /^tests\/.+\.js$/;

const git = (...a) => execFileSync('git', a, { cwd: ROOT, encoding: 'utf8', maxBuffer: 256 * 1024 * 1024 });

/** Every test file at a revision (null: the working tree), as path to text. */
function filesAt(rev) {
  const out = new Map();
  if (rev == null) {
    const walk = dir => {
      for (const f of fs.readdirSync(path.join(ROOT, dir), { withFileTypes: true })) {
        const p = `${dir}/${f.name}`;
        if (f.isDirectory()) walk(p);
        else if (TESTS.test(p)) out.set(p, fs.readFileSync(path.join(ROOT, p), 'utf8'));
      }
    };
    walk('tests');
    return out;
  }
  for (const p of git('ls-tree', '-r', '--name-only', rev, '--', 'tests').split('\n').filter(x => TESTS.test(x))) {
    out.set(p, git('show', `${rev}:${p}`));
  }
  return out;
}

/** The text of a revision's file, or null where it has none. */
function textAt(rev, file) {
  if (rev == null) return fs.existsSync(path.join(ROOT, file)) ? fs.readFileSync(path.join(ROOT, file), 'utf8') : null;
  try {
    return git('show', `${rev}:${file}`);
  } catch (e) {
    // A revision without the file: none to compare (git says so on stderr, which is expected here).
    return null;
  }
}

const squash = s => s.replace(/\s+/g, ' ').trim();

/* A check's name as written: a string as its text, a template or a sum with each part that is not text kept as its
   source in ${...}, so a name built from a loop's variable is one name for every pass of the loop. */
function nameOf(node, src) {
  if (!node) return '';
  if (node.type === 'Literal' && typeof node.value === 'string') return node.value;
  if (node.type === 'TemplateLiteral')
    return node.quasis.map((q, i) => q.value.cooked + (i < node.expressions.length ? '${' + squash(src.slice(node.expressions[i].start, node.expressions[i].end)) + '}' : '')).join('');
  if (node.type === 'BinaryExpression' && node.operator === '+') return nameOf(node.left, src) + nameOf(node.right, src);
  return '${' + squash(src.slice(node.start, node.end)) + '}';
}

/* A suite may make its checks through a helper of its own: `const ok62 = okAs('L-62')`, where okAs puts the rule before
   each name; `const okP = (c, m, x) => ok(c, 'P-13 ' + m, x)`; or a function whose check takes its name from its
   arguments (`run(db, sql, 'the table is made')`, `signedIn(ok, email)`). Each call to such a helper is a check, named
   as the helper names it, its condition the argument the helper checks, or the whole call where the helper works the
   condition out itself. Until 2.95.2 the comparison read calls to `ok` alone, and about 210 checks made through
   helpers could change or go unseen (PENDING.md NEW-374). A helper whose checks have fixed names is not one: its own
   calls to ok are read where they are. */
/** A spot in a helper's name template where the call's argument at that place goes. */
const HOLE = '\u0000';
const hole = i => HOLE + i + HOLE;
/** The suite's helpers that make a check, by name: { tpl, cond } the name template (holes for the call's arguments)
    and the argument the check's condition is (-1: the whole call). */
function helpersOf(ast, src) {
  const out = new Map();
  /** The first call to ok inside a function's body. */
  const innerOk = n => {
    let found = null;
    const walk = x => {
      if (found || !x || typeof x.type !== 'string') return;
      if (x.type === 'CallExpression' && x.callee.type === 'Identifier' && x.callee.name === 'ok') found = x;
      for (const k of Object.keys(x)) {
        const v = x[k];
        if (Array.isArray(v)) v.forEach(walk);
        else if (v && typeof v.type === 'string') walk(v);
      }
    };
    walk(n);
    return found;
  };
  const isFn = x => !!x && (x.type === 'ArrowFunctionExpression' || x.type === 'FunctionExpression' || x.type === 'FunctionDeclaration');
  /** A function's helper entry: its first ok's name, each of its own parameters in it left as a hole. */
  const helperOf = fn => {
    const call = innerOk(fn.body);
    if (!call || call.arguments.length < 2) return null;
    let tpl = nameOf(call.arguments[1], src);
    let used = false;
    fn.params.forEach((p, i) => {
      if (p.type !== 'Identifier') return;
      const at = '${' + p.name + '}';
      if (tpl.includes(at)) {
        tpl = tpl.split(at).join(hole(i));
        used = true;
      }
    });
    if (!used) return null;
    const c = call.arguments[0];
    const cond = c.type === 'Identifier' ? fn.params.findIndex(p => p.type === 'Identifier' && p.name === c.name) : -1;
    return { tpl, cond };
  };
  // okAs itself, where a suite defines it: rule => (c, m, x) => ok(c, `${rule}: ${m}`, x).
  let okAs = null;
  const made = [];
  const visit = n => {
    if (!n || typeof n.type !== 'string') return;
    if (n.type === 'FunctionDeclaration' && n.id && n.id.name !== 'ok') {
      const h = helperOf(n);
      if (h) out.set(n.id.name, h);
    }
    if (n.type === 'VariableDeclarator' && n.id.type === 'Identifier' && n.id.name !== 'ok' && n.init) {
      const i = n.init;
      if (n.id.name === 'okAs' && isFn(i) && i.params[0] && i.params[0].type === 'Identifier' && isFn(i.body)) {
        const h = helperOf(i.body);
        if (h) okAs = { rule: i.params[0].name, h };
      } else if (isFn(i)) {
        const h = helperOf(i);
        if (h) out.set(n.id.name, h);
      } else if (i.type === 'CallExpression' && i.callee.type === 'Identifier' && i.callee.name === 'okAs') made.push([n.id.name, nameOf(i.arguments[0], src)]);
    }
    for (const k of Object.keys(n)) {
      const v = n[k];
      if (Array.isArray(v)) v.forEach(visit);
      else if (v && typeof v.type === 'string') visit(v);
    }
  };
  visit(ast);
  // A rule's own ok made by okAs: okAs's template with the rule put in.
  for (const [name, rule] of made)
    out.set(name, okAs ? { tpl: okAs.h.tpl.split('${' + okAs.rule + '}').join(rule), cond: okAs.h.cond } : { tpl: rule + ': ' + hole(1), cond: 0 });
  return out;
}

/** Every check in a suite: { name, cond } a call to `ok` or to one of the suite's own names for it, in the order written. */
function checksOf(src) {
  let ast;
  try {
    ast = acorn.parse(src, { ecmaVersion: 'latest', sourceType: 'script', allowHashBang: true, allowReturnOutsideFunction: true, allowAwaitOutsideFunction: true });
  } catch (e) {
    // A file acorn cannot read is compared whole: any change to it counts, said with the reason.
    return [{ name: `(unreadable: ${e.message})`, cond: squash(src) }];
  }
  const out = [];
  const help = helpersOf(ast, src);
  const visit = n => {
    if (!n || typeof n.type !== 'string') return;
    if (n.type === 'CallExpression' && n.callee.type === 'Identifier') {
      const h = help.get(n.callee.name);
      if (n.callee.name === 'ok' && n.arguments.length >= 1)
        out.push({ name: nameOf(n.arguments[1], src), cond: squash(src.slice(n.arguments[0].start, n.arguments[0].end)) });
      else if (h) {
        const name = h.tpl.replace(new RegExp(HOLE + '(\\d+)' + HOLE, 'g'), (_, i) => nameOf(n.arguments[+i], src));
        const c = h.cond >= 0 ? n.arguments[h.cond] : null;
        out.push({ name, cond: squash(c ? src.slice(c.start, c.end) : src.slice(n.start, n.end)) });
      }
    }
    for (const k of Object.keys(n)) {
      if (k === 'parent') continue;
      const v = n[k];
      if (Array.isArray(v)) v.forEach(visit);
      else if (v && typeof v.type === 'string') visit(v);
    }
  };
  visit(ast);
  return out;
}

/* The run's lists in tests/run.js: the suites run, the suites run again on the standalone build, and those left out
   of WebKit. A name read from an array literal or an object's keys. */
function runListsOf(src) {
  const lists = { suites: [], distSuites: [], WEBKIT_SKIP: [] };
  if (!src) return lists;
  let ast;
  try {
    ast = acorn.parse(src, { ecmaVersion: 'latest', sourceType: 'script', allowHashBang: true });
  } catch (e) {
    // An unreadable runner leaves its lists empty, which the comparison reports as every suite taken out.
    return lists;
  }
  for (const st of ast.body) {
    if (st.type !== 'VariableDeclaration') continue;
    for (const d of st.declarations) {
      if (!d.id || d.id.type !== 'Identifier' || !(d.id.name in lists) || !d.init) continue;
      if (d.init.type === 'ArrayExpression') lists[d.id.name] = d.init.elements.filter(e => e && e.type === 'Literal').map(e => e.value);
      else if (d.init.type === 'ObjectExpression')
        lists[d.id.name] = d.init.properties.map(p => (p.key.type === 'Identifier' ? p.key.name : p.key.value));
    }
  }
  return lists;
}

/** The changes PENDING.md's table names: `file|check` keys, a whole file as `file|(the whole file)`. */
function namedIn(pending) {
  const out = new Set();
  if (!pending) return out;
  const at = pending.indexOf('\n## Checks changed or removed');
  if (at < 0) return out;
  const end = pending.indexOf('\n## ', at + 5);
  for (const line of pending.slice(at, end < 0 ? undefined : end).split('\n')) {
    const m = /^\| `?(tests\/[^|`]+?\.js|tests\/run\.js)`? \| (.+?) \| .+ \| .+ \|\s*$/.exec(line);
    if (m) out.add(`${m[1]}|${m[2].replace(/^"|"$/g, '').replace(/\\\|/g, '|')}`);
  }
  return out;
}

/* Compares two sets of files. Each finding: { kind, file, name, was, now }. A check found in another suite with the
   same condition moved, and one renamed in its suite with its condition unchanged, are listed as moves: neither
   asserts less. */
function compare(before, after, runBefore, runAfter) {
  const findings = [];
  const all = new Map();
  for (const [f, t] of after) all.set(f, checksOf(t));
  const condsAfter = new Map();
  for (const [f, cs] of all) for (const c of cs) condsAfter.set(c.cond, (condsAfter.get(c.cond) || new Set()).add(f));
  for (const [f, t] of before) {
    const was = checksOf(t);
    if (!after.has(f)) {
      const lost = was.filter(c => !condsAfter.has(c.cond));
      findings.push({ kind: lost.length || !was.length ? 'suite deleted' : 'suite deleted, its checks moved', file: f, name: '(the whole file)', was: `${was.length} checks, ${lost.length} not found elsewhere` });
      continue;
    }
    const now = all.get(f);
    const byName = cs => cs.reduce((m, c) => m.set(c.name, [...(m.get(c.name) || []), c.cond]), new Map());
    const bw = byName(was),
      bn = byName(now);
    const condNow = new Set(now.map(c => c.cond));
    for (const [name, conds] of bw) {
      const nc = bn.get(name);
      if (!nc) {
        for (const cond of conds) {
          if (condNow.has(cond)) findings.push({ kind: 'renamed, condition kept', file: f, name, was: cond });
          else if (condsAfter.has(cond)) findings.push({ kind: 'moved', file: f, name, now: [...condsAfter.get(cond)].join(', ') });
          else findings.push({ kind: 'check removed', file: f, name, was: cond });
        }
        continue;
      }
      const lost = conds.filter(c => !nc.includes(c));
      const gained = nc.filter(c => !conds.includes(c));
      if (lost.length === 1 && gained.length === 1 && tightened(lost[0], gained[0])) findings.push({ kind: 'tightened', file: f, name, was: lost[0], now: gained[0] });
      else if (lost.length && gained.length) findings.push({ kind: 'condition changed', file: f, name, was: lost.join(' ‖ '), now: gained.join(' ‖ ') });
      else if (lost.length) findings.push({ kind: 'check removed', file: f, name, was: lost.join(' ‖ ') });
    }
  }
  for (const key of ['suites', 'distSuites']) {
    for (const s of runBefore[key]) if (!runAfter[key].includes(s)) findings.push({ kind: 'taken out of the run', file: 'tests/run.js', name: `${key}: ${s}` });
  }
  for (const s of runAfter.WEBKIT_SKIP) if (!runBefore.WEBKIT_SKIP.includes(s)) findings.push({ kind: 'left out of WebKit', file: 'tests/run.js', name: `WEBKIT_SKIP: ${s}` });
  return findings;
}

/* A condition whose only change is a ceiling lowered (n <= 258 to n <= 200) or a floor raised (n >= 3 to n >= 4) asserts
   more, not less: a count of breaks that may only fall is tightened this way as text is rewritten. */
function tightened(was, now) {
  const tok = s => s.split(/(\d+(?:\.\d+)?)/);
  const a = tok(was),
    b = tok(now);
  if (a.length !== b.length) return false;
  let changed = false;
  for (let i = 0; i < a.length; i++) {
    if (i % 2 === 0) {
      if (a[i] !== b[i]) return false;
      continue;
    }
    if (a[i] === b[i]) continue;
    changed = true;
    const op = (/(<=|<|>=|>)\s*$/.exec(a[i - 1]) || [])[1];
    const x = Number(a[i]),
      y = Number(b[i]);
    if (!((op === '<=' || op === '<') && y < x) && !((op === '>=' || op === '>') && y > x)) return false;
  }
  return changed;
}

const MOVES = new Set(['moved', 'renamed, condition kept', 'suite deleted, its checks moved', 'tightened']);
const needsReason = f => !MOVES.has(f.kind);

function report(findings, named, label) {
  const open = findings.filter(f => needsReason(f) && !named.has(`${f.file}|${f.name}`));
  const told = findings.filter(f => needsReason(f) && named.has(`${f.file}|${f.name}`));
  const moves = findings.filter(f => !needsReason(f));
  console.log(`${label}: ${findings.length} change${findings.length === 1 ? '' : 's'} to checks; ${told.length} named in PENDING.md, ${moves.length} moves, ${open.length} not named`);
  for (const f of open) console.log(`  NOT NAMED  ${f.kind}: ${f.file}: "${f.name}"${f.was ? `\n             was: ${f.was.slice(0, 300)}` : ''}${f.now ? `\n             now: ${f.now.slice(0, 300)}` : ''}`);
  for (const f of told) console.log(`  named      ${f.kind}: ${f.file}: "${f.name}"`);
  for (const f of moves) console.log(`  move       ${f.kind}: ${f.file}: "${f.name}"${f.now ? ` (now in ${f.now})` : ''}`);
  return open;
}

function selfTest() {
  const base = new Map([
    ['tests/a.js', "const ok=(c,m)=>{};\nok(x === 1, 'one');\nok(y > 2, `two ${n}`);\nok(z, 'three');\n"],
    ['tests/b.js', "ok(q, 'kept');\nok(n.length <= 258, 'ceiling');\nok(m <= 9, 'raised');\n"],
    ['tests/c.js', "ok(w, 'whole');\n"],
    ['tests/d.js', "const okAs = r => (c, m) => ok(c, `${r}: ${m}`);\nconst ok9 = okAs('L-9');\nok9(v === 3, 'wrapped');\n"],
    ['tests/e.js', "async function run(db, sql, label) { try { await db.exec(sql); ok(true, label); } catch (e) { ok(false, label + ': ' + e.message); } }\nrun(db, 'create table t', 'the table is made');\nrun(db, 'insert', 'a row goes in');\n"],
  ]);
  const head = new Map([
    ['tests/d.js', "const okAs = r => (c, m) => ok(c, `${r}: ${m}`);\nconst ok9 = okAs('L-9');\nok9(v >= 3, 'wrapped');\n"],
    ['tests/e.js', "async function run(db, sql, label) { try { await db.exec(sql); ok(true, label); } catch (e) { ok(false, label + ': ' + e.message); } }\nrun(db, 'create table t', 'the table is made');\n"],
    ['tests/a.js', "const ok=(c,m)=>{};\nok(x >= 0, 'one');\nok(y > 2, `two ${n}`);\n"],
    ['tests/b.js', "ok(q, 'kept, said better');\nok(z, 'three');\nok(n.length <= 200, 'ceiling');\nok(m <= 12, 'raised');\n"],
  ]);
  const runB = { suites: ['a', 'b', 'c', 'd', 'e'], distSuites: ['a'], WEBKIT_SKIP: [] };
  const runA = { suites: ['a', 'b', 'd', 'e'], distSuites: ['a'], WEBKIT_SKIP: ['b'] };
  const f = compare(base, head, runB, runA);
  const has = (kind, name) => f.some(x => x.kind === kind && x.name === name);
  const want = [
    ['condition changed', 'one'],
    ['moved', 'three'],
    ['renamed, condition kept', 'kept'],
    ['suite deleted', '(the whole file)'],
    ['taken out of the run', 'suites: c'],
    ['left out of WebKit', 'WEBKIT_SKIP: b'],
    ['tightened', 'ceiling'],
    ['condition changed', 'raised'],
    ['condition changed', 'L-9: wrapped'],
    ['check removed', 'a row goes in'],
  ];
  const missing = want.filter(([k, n]) => !has(k, n));
  const named = namedIn('x\n## Checks changed or removed\n\n| Suite | Check | Why | Row |\n|---|---|---|---|\n| tests/a.js | one | a reason | R-1 |\n\n## Next\n');
  const open = f.filter(x => needsReason(x) && !named.has(`${x.file}|${x.name}`));
  const ok1 = !missing.length && f.length === want.length;
  const ok2 = open.length === 6 && !open.some(x => x.name === 'one' || x.name === 'ceiling');
  console.log(ok1 ? 'ok   the comparison finds a changed condition, a move, a rename, a deleted suite, one taken out of the run, one left out of WebKit, a ceiling lowered (tightened), one raised (changed), a changed check made through a rule\'s own ok, and one removed that a helper function made' : `FAIL the comparison missed ${JSON.stringify(missing)} (found ${JSON.stringify(f)})`);
  console.log(ok2 ? 'ok   a change PENDING.md names is let through; the rest are not' : `FAIL named: ${JSON.stringify([...named])}, open: ${JSON.stringify(open)}`);
  // The real suites read as checks: every suite the run lists that defines ok has at least one, so a parse that found
  // none would show. (Libraries under tests/repro/ define an ok for the scripts that call them.)
  const real = filesAt(null);
  const listed = new Set(runListsOf(textAt(null, 'tests/run.js')).suites.map(s => `tests/${s}.js`));
  const empty = [...real].filter(([p, t]) => listed.has(p) && /\bok\s*=\s*\(|function ok\s*\(/.test(t) && !checksOf(t).length).map(([p]) => p);
  console.log(!empty.length ? `ok   every suite that defines its checks reads as checks (${[...real].reduce((n, [, t]) => n + checksOf(t).length, 0)} in all)` : `FAIL these suites read as having no checks: ${empty.join(', ')}`);
  return ok1 && ok2 && !empty.length;
}

function main() {
  const args = process.argv.slice(2);
  if (args[0] === '--self-test') process.exit(selfTest() ? 0 : 1);
  if (args[0] === '--history') {
    const from = args[1];
    const steps = git('rev-list', '--first-parent', '--reverse', `${from}..HEAD`).split('\n').filter(Boolean);
    let prev = from,
      total = 0;
    for (const rev of steps) {
      const f = compare(filesAt(prev), filesAt(rev), runListsOf(textAt(prev, 'tests/run.js')), runListsOf(textAt(rev, 'tests/run.js')));
      const relevant = f.filter(needsReason);
      if (relevant.length) {
        total += relevant.length;
        console.log(`\n== ${rev.slice(0, 7)} ${git('log', '-1', '--format=%cs %s', rev).trim().slice(0, 140)}`);
        report(f, namedIn(textAt(rev, 'PENDING.md')), rev.slice(0, 7));
      }
      prev = rev;
    }
    console.log(`\n${steps.length} steps, ${total} changes to checks that needed a reason`);
    return;
  }
  const [base, head] = args;
  if (!base) {
    console.error('usage: node scripts/testtrust.js <base> [<head>] | --history <from> | --self-test');
    process.exit(2);
  }
  const hd = head || null;
  const findings = compare(filesAt(base), filesAt(hd), runListsOf(textAt(base, 'tests/run.js')), runListsOf(textAt(hd, 'tests/run.js')));
  const open = report(findings, namedIn(textAt(hd, 'PENDING.md')), `${base}..${head || 'working tree'}`);
  if (open.length) {
    console.log(`\n${open.length} change${open.length === 1 ? '' : 's'} to checks with no reason. Add each to PENDING.md's table "Checks changed or removed" (suite, the check's name as it was, why, its row), or put the check back.`);
    process.exit(1);
  }
}

main();
