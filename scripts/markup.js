// The page's own markup read in one place, by its fixed tags: the build, the join, the word list and the tests all ask
// here. It reads what this repository writes, never a stranger's page, and nothing it returns is drawn.
'use strict';

/** The parts of `text` between `open` and `close`, in order: where each one's inside starts, and the inside. */
function between(text, open, close) {
  const out = [];
  for (let i = text.indexOf(open); i >= 0; ) {
    const at = i + open.length,
      end = text.indexOf(close, at);
    if (end < 0) break;
    out.push({ at, text: text.slice(at, end) });
    i = text.indexOf(open, end + close.length);
  }
  return out;
}
/** `text` with every part between `open` and `close`, both included, replaced by `by`. */
function without(text, open, close, by = '') {
  let out = '',
    from = 0;
  for (const p of between(text, open, close)) {
    out += text.slice(from, p.at - open.length) + by;
    from = p.at + p.text.length + close.length;
  }
  return out + text.slice(from);
}
/** The page's inline scripts (a script tag with no attributes, as the page writes them), each with where it starts. */
const inlineScripts = html => between(html, '<script>', '</script>');
/** The page with its inline scripts taken out. */
const outsideScripts = html => without(html, '<script>', '</script>');
/** Markup with its comments taken out, lit-html's markers among them, `by` in place of each. */
const noComments = (html, by = '') => without(html, '<!--', '-->', by);
/** The Content Security Policy's sources for a page's inline scripts: each one's hash. */
const scriptHashes = html =>
  inlineScripts(html).map(s => `'sha256-${require('crypto').createHash('sha256').update(s.text, 'utf8').digest('base64')}'`);

module.exports = { inlineScripts, outsideScripts, noComments, scriptHashes };
