// The phone the reproductions of the one review of 2.84 to 2.88 drive (REV49, tests/integrity.js runs them): the
// build under test through the suites' harness, the build before it where a script starts on an older build, and a
// stand-in account. `node tests/repro/<script>.js [page] [variant]`: the page is index.html unless given.
const path = require('path');
const ROOT = path.join(__dirname, '..', '..');
process.chdir(ROOT);
const H = require(path.join(ROOT, 'tests', 'h.js'));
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

/* A stand-in account, as tests/storage-sync.js makes one (cloudOf): documents by path in this script's memory, shared
   by every page opened on it, each page signed in as `uid` through window.claude, which the app takes as its account
   when the page has one (sync.ts cloudProvider). */
function cloudOf() {
  const store = new Map();
  const writes = [];
  const setup = uid => async (ctx, page) => {
    await page.exposeFunction('__dbGet', async p => (store.has(p) ? store.get(p) : null));
    await page.exposeFunction('__dbSet', async (p, v) => {
      store.set(p, v);
      writes.push({ p, at: Date.now(), v });
      return 'ok';
    });
    await page.exposeFunction('__dbList', async p => JSON.stringify([...store.entries()].filter(([k]) => k.startsWith(p + '/') && !k.slice(p.length + 1).includes('/')).map(([k, v]) => [k.slice(p.length + 1), v])));
    await page.addInitScript(u => {
      if (window.__uid === undefined) window.__uid = u;
      window.claude = {
        use: async k => {
          if (k === 'user') return window.__uid ? { id: async () => window.__uid } : null;
          if (k === 'db')
            return {
              doc: p => ({
                get: async () => {
                  const v = await window.__dbGet(p);
                  return v == null ? { exists: false, data: () => null } : { exists: true, data: () => JSON.parse(v) };
                },
                set: async o => {
                  await window.__dbSet(p, JSON.stringify(o));
                  return true;
                }
              }),
              collection: p => ({
                get: async () => {
                  const l = JSON.parse(await window.__dbList(p));
                  return { docs: l.map(([id, v]) => ({ id, exists: true, data: () => JSON.parse(v) })) };
                }
              })
            };
          return null;
        }
      };
    }, uid);
  };
  const ids = uid => [...store.keys()].filter(k => k.startsWith(`data/users/${uid}/`)).map(k => k.slice(`data/users/${uid}/`.length)).sort();
  const doc = (uid, id) => {
    const v = store.get(`data/users/${uid}/${id}`);
    return v ? JSON.parse(JSON.parse(v).json) : null;
  };
  const sessionsIn = uid => ids(uid).filter(id => id.startsWith('s-')).flatMap(id => (doc(uid, id) || {}).sessions || []);
  return { store, writes, setup, ids, doc, sessionsIn };
}
/** Waits until the page's account reads synced with nothing left to send (up to `ms`); whether it did. */
const synced = (page, ms = 10000) =>
  page
    .waitForFunction(() => { const c = window.__ironlog.cloudState(); return c.on && c.status === 'synced'; }, null, { timeout: ms })
    .then(() => true, () => false);
module.exports = { H, FILE, FILES, which, wait, ok, note, done, stored, cloudOf, synced };
