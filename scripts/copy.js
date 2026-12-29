// Every piece of text a lifter can read, listed with the module and line it comes from, for a wording pass (CA-3 in
// PENDING.md; V, 2026-11-10). The text stays beside the screen that draws it; this reads the source and changes nothing.
//   node scripts/copy.js            the list as JSON on stdout
//   node scripts/copy.js --md FILE  the list as Markdown, grouped by module
// What it reads: the page's markup (src/03-body.html), the account script (scripts/cloud-supabase.js), and in src/app/ the text and the tip, label, placeholder and title
// attributes of every lit-html template, and every other string or template of two or more words (messages, toasts,
// confirm boxes, the Guide, help and tip constants). What it leaves out: class lists, data-act names, error-log areas,
// selectors, ids, addresses and code, which no lifter reads. A string built from parts lists each part with ${...} kept.
'use strict';
const fs = require('fs');
const path = require('path');
const ts = require('typescript');
const { noComments } = require('./markup');

const ROOT = path.join(__dirname, '..');
const APP = path.join(ROOT, 'src', 'app');
const ATTRS = /\b(data-tip|aria-label|placeholder|title|data-h-label)\s*=\s*"([^"]*)"/g;

// Text of markup: tags and lit-html's markers out, entities read, spacing collapsed.
function textOf(markup) {
  return noComments(markup, ' ')
    .replace(/<[^>]*>/g, ' ')
    .replace(/&nbsp;/g, ' ')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&amp;/g, '&') // last, so "&amp;lt;" reads as "&lt;", as a browser shows it
    .replace(/\s+/g, ' ')
    .trim();
}

// Words a lifter reads: at least one run of three letters, not a bare identifier, class list, selector, address or code.
function readable(s) {
  const t = s.trim();
  // Read with each ${...} as one letter: a template's own words, not the code it calls.
  const bare = t.replace(/\$\{[^{}]*(\{[^{}]*\}[^{}]*)*\}/g, 'x');
  if (!/[A-Za-z]{3}/.test(bare)) return false;
  if (/^(https?:|mailto:|\.\/|\/|#|data:|blob:)/.test(t)) return false;
  if (/^[a-z][A-Za-z0-9]*$/.test(t)) return false; // an identifier: a key, an id, a data-act name
  if (/^[a-z0-9_\-:.#\[\]= ]+$/.test(t) && !/ [a-z]+ [a-z]+ /.test(' ' + t + ' ')) return false; // class lists and selectors
  if (/^[\w-]+\s*[:;{}][\s\w:;{}-]*$/.test(t)) return false; // CSS
  // Code: a braced, semicoloned or assigning text, read without its placeholders, since a sentence can end in one
  // that calls a function ("Last backup file ${fmtDate(d)}").
  if (/[{};]\s*$/.test(bare) && /[=(]/.test(bare)) return false;
  return true;
}

// In the message registry (src/app/messages.ts), whether a string is a message's words (true), another argument of its
// entry, when it is raised or an example value (false), or neither (null): the words are the second argument of
// fixed(...) and valued(...), a string or the text a valued message's function gives.
function wordsArg(node) {
  for (let p = node, up = node.parent; up; p = up, up = up.parent) {
    if (ts.isCallExpression(up) && /^(fixed|valued)$/.test(up.expression.getText())) return up.arguments.indexOf(p) === 1;
  }
  return null;
}

// Whether a string is a message's words whole: the argument itself, or the text its function gives.
function wordsTop(node) {
  const p = node.parent;
  return (ts.isCallExpression(p) && /^(fixed|valued)$/.test(p.expression.getText())) || ts.isArrowFunction(p);
}

// The call or attribute a string is handed to, to leave out what is not shown.
function context(node) {
  const p = node.parent;
  if (!p) return '';
  if (ts.isCallExpression(p)) return p.expression.getText();
  if (ts.isPropertyAssignment(p) && p.initializer === node) return 'prop:' + p.name.getText();
  if (ts.isBinaryExpression(p)) return context(p);
  if (ts.isConditionalExpression(p)) return context(p);
  return '';
}
const SKIP_CALLS =
  /^(log|console\.\w+|document\.\w+|\w+\.(querySelector|querySelectorAll|getElementById|closest|getAttribute|setAttribute|matches|classList\.\w+|startsWith|endsWith|includes|split|replace|test|match|padStart|join)|require|new RegExp|RegExp|parseJson|prefGet|prefSet|keyOf|storeKey|fetch|withTimeout|Symbol)$/;
const SKIP_PROPS = /^prop:(id|key|kind|act|cls|class|className|sk|k|type|mode|code|area|tab|sec|unit|icon|name)$/;

function fromSource(file) {
  const text = fs.readFileSync(file, 'utf8');
  const sf = ts.createSourceFile(file, text, ts.ScriptTarget.ES2022, true);
  const out = [];
  const at = n => sf.getLineAndCharacterOfPosition(n.getStart(sf)).line + 1;
  const fnOf = n => {
    for (let p = n.parent; p; p = p.parent) {
      if ((ts.isFunctionDeclaration(p) || ts.isMethodDeclaration(p)) && p.name) return p.name.getText();
      if (ts.isVariableDeclaration(p) && ts.isIdentifier(p.name) && !p.parent.parent.parent.parent) return p.name.text;
      if (ts.isVariableDeclaration(p) && ts.isIdentifier(p.name) && ts.isSourceFile(p.parent.parent.parent))
        return p.name.text;
    }
    return '';
  };
  const add = (n, kind, s) => {
    // A blank line is a paragraph break (the question sheet draws one), kept as one; other white space is one space.
    const t = s
      .split(/\n\s*\n/)
      .map(p => p.replace(/\s+/g, ' ').trim())
      .filter(Boolean)
      .join('\n\n');
    if (t && readable(t)) out.push({ file: path.relative(ROOT, file), line: at(n), in: fnOf(n), kind, text: t });
  };
  const visit = n => {
    if (ts.isImportDeclaration(n) || ts.isExportDeclaration(n)) return;
    // lit-html templates: the markup between the values, read for its text and its readable attributes.
    if (ts.isTaggedTemplateExpression(n) && n.tag.getText() === 'html') {
      const t = n.template;
      const parts = ts.isNoSubstitutionTemplateLiteral(t)
        ? [t.text]
        : [t.head.text, ...t.templateSpans.map(s => s.literal.text)];
      const joined = parts.join('${…}');
      for (const m of joined.matchAll(ATTRS))
        if (m[2]) add(n, m[1] === 'placeholder' ? 'placeholder' : m[1] === 'data-tip' ? 'tip' : 'label', m[2]);
      // Attribute values set by a value (${…}) are found where that value is written.
      const body = textOf(
        joined
          .replace(ATTRS, ' ')
          .replace(/\s[\w-]+=\$\{…\}/g, ' ')
          .replace(/[.?@]?[\w-]+=\$\{…\}/g, ' ')
      );
      if (body.replace(/\$\{…\}/g, '').trim()) add(n, 'screen', body);
      if (!ts.isNoSubstitutionTemplateLiteral(t)) for (const s of t.templateSpans) visit(s.expression);
      return;
    }
    if (ts.isStringLiteral(n) || ts.isNoSubstitutionTemplateLiteral(n) || ts.isTemplateExpression(n)) {
      // The message registry: a message's words are its own kind; when it is raised and its example values are the
      // code's notes, not text a lifter reads.
      if (path.basename(file) === 'messages.ts') {
        const w = wordsArg(n);
        if (w === false) return;
        if (w) {
          const s = ts.isTemplateExpression(n)
            ? n.head.text + n.templateSpans.map(x => '${' + x.expression.getText() + '}' + x.literal.text).join('')
            : n.text;
          // A part inside the words (a template's choice of word) counts as text does elsewhere: two words or a sentence.
          if (wordsTop(n) || /\s/.test(s.trim()) || /[.!?]$/.test(s.trim())) add(n, 'message', s);
          if (ts.isTemplateExpression(n)) for (const x of n.templateSpans) visit(x.expression);
          return;
        }
      }
      const c = context(n);
      if (SKIP_CALLS.test(c) || SKIP_PROPS.test(c)) return;
      const s = ts.isTemplateExpression(n)
        ? n.head.text + n.templateSpans.map(x => '${' + x.expression.getText() + '}' + x.literal.text).join('')
        : n.text;
      if (/\s/.test(s.trim()) || /[.!?]$/.test(s.trim())) add(n, c ? `text (${c.replace(/^prop:/, '')})` : 'text', s);
      if (ts.isTemplateExpression(n)) for (const x of n.templateSpans) visit(x.expression);
      return;
    }
    ts.forEachChild(n, visit);
  };
  visit(sf);
  return out;
}

function fromMarkup(file) {
  const text = fs.readFileSync(file, 'utf8');
  const out = [];
  const lines = text.split('\n');
  lines.forEach((l, i) => {
    for (const m of l.matchAll(ATTRS))
      if (readable(m[2]))
        out.push({
          file: path.relative(ROOT, file),
          line: i + 1,
          in: '',
          kind: m[1] === 'placeholder' ? 'placeholder' : m[1] === 'data-tip' ? 'tip' : 'label',
          text: m[2]
        });
    const t = textOf(l.replace(ATTRS, ' '));
    if (t && readable(t)) out.push({ file: path.relative(ROOT, file), line: i + 1, in: '', kind: 'screen', text: t });
  });
  return out;
}

const all = [
  ...fromMarkup(path.join(ROOT, 'src', '03-body.html')),
  ...fs
    .readdirSync(APP)
    .filter(f => f.endsWith('.ts'))
    .sort()
    .flatMap(f => fromSource(path.join(APP, f))),
  // The account script's own words, which reach Settings and the account sheets as the account's messages.
  ...fromSource(path.join(ROOT, 'scripts', 'cloud-supabase.js'))
];

const i = process.argv.indexOf('--md');
if (i > 0) {
  const by = new Map();
  for (const x of all) (by.get(x.file) || by.set(x.file, []).get(x.file)).push(x);
  const md = [
    `# The app's text`,
    '',
    `Every piece of text a lifter can read, by module and line (\`node scripts/copy.js --md\`). ${all.length} entries. ${'${…}'} marks a value filled in as the screen is drawn.`,
    ''
  ];
  for (const [f, xs] of by) {
    md.push(`## ${f}`, '');
    for (const x of xs) md.push(`- ${f.split('/').pop()}:${x.line}${x.in ? ` (${x.in})` : ''}, ${x.kind}: ${x.text}`);
    md.push('');
  }
  fs.writeFileSync(process.argv[i + 1], md.join('\n'));
  console.log(`${all.length} entries written to ${process.argv[i + 1]}`);
} else process.stdout.write(JSON.stringify(all, null, 1));
