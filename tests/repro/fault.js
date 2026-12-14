// The recheck's helpers for its reproductions (RC50, tests/integrity.js runs them): the phone of phone.js (the page
// given as the script's first argument), a stand-in account whose signal can be cut, and a database whose open can be
// made slow, fail or never answer for one visit (an init script; the flag is a localStorage key the script sets).
const path = require('path');
const STACK = path.join(__dirname, '..', '..');
const PH = require('./phone.js');

/* The account, as phone.js makes one (documents by path in this script's memory), with `off`: while true every request
   fails as a request with no signal does. */
function cloudOf() {
  const store = new Map();
  const writes = [];
  const C = { store, writes, off: false };
  const gate = () => { if (C.off) throw new Error('Failed to fetch'); };
  C.setup = uid => async (ctx, page) => {
    await page.exposeFunction('__dbGet', async p => { gate(); return store.has(p) ? store.get(p) : null; });
    await page.exposeFunction('__dbSet', async (p, v) => { gate(); store.set(p, v); writes.push({ p, at: Date.now(), v }); return 'ok'; });
    await page.exposeFunction('__dbList', async p => { gate(); return JSON.stringify([...store.entries()].filter(([k]) => k.startsWith(p + '/') && !k.slice(p.length + 1).includes('/')).map(([k, v]) => [k.slice(p.length + 1), v])); });
    await page.addInitScript(u => {
      if (window.__uid === undefined) window.__uid = u;
      window.claude = {
        use: async k => {
          if (k === 'user') return window.__uid ? { id: async () => window.__uid } : null;
          if (k === 'db')
            return {
              doc: p => ({
                get: async () => { const v = await window.__dbGet(p); return v == null ? { exists: false, data: () => null } : { exists: true, data: () => JSON.parse(v) }; },
                set: async o => { await window.__dbSet(p, JSON.stringify(o)); return true; }
              }),
              collection: p => ({ get: async () => { const l = JSON.parse(await window.__dbList(p)); return { docs: l.map(([id, v]) => ({ id, exists: true, data: () => JSON.parse(v) })) }; } })
            };
          return null;
        }
      };
    }, uid);
  };
  C.ids = uid => [...store.keys()].filter(k => k.startsWith(`data/users/${uid}/`)).map(k => k.slice(`data/users/${uid}/`.length)).sort();
  C.doc = (uid, id) => { const v = store.get(`data/users/${uid}/${id}`); return v ? JSON.parse(JSON.parse(v).json) : null; };
  C.sessionsIn = uid => C.ids(uid).filter(id => id.startsWith('s-')).flatMap(id => (C.doc(uid, id) || {}).sessions || []);
  return C;
}

/* The log's database made slow, failing or silent for a visit: localStorage 'rc50.logdb' = a number (the open answers
   that many ms late, and then works), 'fail' (the open throws) or 'hang' (it never answers). Every other database, and
   the log's with no flag, opens as the browser opens it. */
const dbFault = async ctx => {
  await ctx.addInitScript(() => {
    const open = IDBFactory.prototype.open;
    IDBFactory.prototype.open = function (name, v) {
      let how = null;
      try { how = localStorage.getItem('rc50.logdb'); } catch (e) { how = null; }
      if (!how || !/-log$/.test(String(name))) return v === undefined ? open.call(this, name) : open.call(this, name, v);
      if (how === 'fail') throw new DOMException('The database could not be opened.', 'UnknownError');
      if (how === 'hang') return { set onsuccess(f) {}, set onerror(f) {}, set onupgradeneeded(f) {}, set onblocked(f) {} };
      const ms = Number(how) || 0;
      const real = v === undefined ? open.call(this, name) : open.call(this, name, v);
      const h = {};
      const proxy = {
        set onsuccess(f) { h.s = f; }, set onerror(f) { h.e = f; }, set onupgradeneeded(f) { h.u = f; }, set onblocked(f) { h.b = f; },
        get result() { return real.result; }, get error() { return real.error; }
      };
      real.onupgradeneeded = ev => h.u && h.u.call(proxy, ev);
      real.onsuccess = ev => setTimeout(() => { window.__rc50OpenAnswered = Date.now(); if (h.s) h.s.call(proxy, ev); }, ms);
      real.onerror = ev => setTimeout(() => h.e && h.e.call(proxy, ev), ms);
      return proxy;
    };
  });
};
/** A past session as the scripts seed one. */
const sess = (id, date, w = 60) => ({ id, date, dayIdx: 0, dayId: null, dayName: 'Session', routineId: '', notes: '', free: true, ex: [{ exId: 'bench', note: '', rr: null, sets: [{ w, r: 8, rir: 2, warm: false, drop: false, done: true }] }] });
/** Waits until the account reads synced, a flush made, and synced again. */
const settle = async pg => { await PH.synced(pg); await pg.evaluate(() => window.__ironlog.flush()); await PH.wait(2500); await PH.synced(pg); };
/** The menu's save state as said. */
const menuOf = pg => pg.evaluate(() => ((document.getElementById('saveState') || { getAttribute: () => '' }).getAttribute('aria-label') || '').replace(/^Menu\. /, ''));
/** Closes whatever sheets are open. */
const closeSheets = async pg => {
  for (let k = 0; k < 5; k++) {
    const m = await pg.evaluate(() => (window.__ironlog.ui.modal ? window.__ironlog.ui.modal.kind : null));
    if (!m) break;
    if (m === 'confirm') await pg.click('#modal [data-act="mOk"]'); else await pg.evaluate(() => window.__ironlog.ACT.mClose());
    await PH.wait(250);
  }
};
module.exports = { ...PH, STACK, cloudOf, dbFault, sess, settle, menuOf, closeSheets };
