// The phone the reproductions of the one review of 2.84 to 2.88 drive (REV49, tests/integrity.js runs them): the
// build under test through the suites' harness, the build before it where a script starts on an older build, and a
// stand-in account. `node tests/repro/<script>.js [page] [variant]`: the page is index.html unless given.
const path = require('path');
const ROOT = path.join(__dirname, '..', '..');
process.chdir(ROOT);
const H = require(path.join(ROOT, 'tests', 'h.js'));
const { pageAccount } = require('../pageaccount');
const given = process.argv[2] && process.argv[2] !== '-' ? path.resolve(process.argv[2]) : null;
const FILE = given || path.join(ROOT, 'index.html');
// 2.83's page: the build a phone runs before it updates to the database's (2.85).
const FILES = { before: path.join(ROOT, 'baselines', 'r132.html') };
const which = given ? path.basename(given) : 'index.html';
const wait = ms => new Promise(r => setTimeout(r, ms));
let fails = 0;
const ok = (cond, what, extra) => {
  if (cond) console.log('ok   ' + what);
  else {
    fails++;
    console.log('FAIL ' + what + (extra !== undefined ? '  -> ' + (typeof extra === 'string' ? extra : JSON.stringify(extra)) : ''));
  }
  return !!cond;
};
const note = (...a) => console.log('note', ...a);
const done = async browser => {
  if (browser) await H.settle(browser.close(), 'closing the browser', 15000);
  console.log(fails ? `${fails} FAILED on ${which}` : `ALL PASS on ${which}`);
  process.exit(fails ? 1 : 0);
};
/** The log as stored on the phone, parsed (what a reload reads). */
const stored = page => page.evaluate(() => JSON.parse(window.__stored() || 'null'));

/** A stand-in account (tests/pageaccount.js: its rows), shared by every page opened on it, with `off`: while true every request fails as one with no signal does. */
function cloudOf() {
  let off = false;
  return Object.defineProperty(pageAccount(), 'off', { get: () => off, set(v) { off = v; if (v) this.fail('unavailable', /./, true); else this.clear(); } });
}
/** Waits until the page's account reads synced with nothing left to send (up to `ms`); whether it did. */
const synced = (page, ms = 10000) =>
  page
    .waitForFunction(() => { const c = window.__ironlog.cloudState(); return c.on && c.status === 'synced'; }, null, { timeout: ms })
    .then(() => true, () => false);
module.exports = { H, FILE, FILES, which, wait, ok, note, done, stored, cloudOf, synced };
