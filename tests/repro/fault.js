// The recheck's helpers for its reproductions (RC50, tests/integrity.js runs them): the phone of phone.js (the page
// given as the script's first argument), and a database whose open can be
// made slow, fail or never answer for one visit (an init script; the flag is a localStorage key the script sets).
const path = require('path');
const STACK = path.join(__dirname, '..', '..');
const PH = require('./phone.js');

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
module.exports = { ...PH, STACK, dbFault, sess, settle, menuOf, closeSheets };
