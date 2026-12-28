// A stand-in account for the suites that drive the page: its rows, kept by the account's own SQL on a real Postgres
// engine (tests/rowsdb.js), so no suite holds a copy of the account's rules in JavaScript. It plugs in where the
// app's account script does (window.ironlogCloud) and stands in its place, on the built app too, with no sign-in of its
// own (window.ironlogAuth): `window.__uid` says who is signed in, kept across a reload once signIn() changed it, or a page
// that signs itself out wrote it in sessionStorage's `t.uid`. The account service itself is stood in for by
// tests/fake-supabase.js.
//
// What it holds is read back the way a phone splits its log (docOfRow): `core`, `draft`, `photo`, a half month of
// workouts and cardio (`s-2026-11-1`) and a year of weigh-ins (`b-2026`), made from the rows after each write. The
// same names say which requests to fail or hold, and what a phone sent.
const { rowsDb } = require('./rowsdb');

let shared = null, accounts = 0;
/** The document a phone keeps a record of this kind and date in. */
const docOfRow = (kind, day) => {
  if (kind === 'session' || kind === 'cardio') return `s-${day.slice(0, 7)}-${+day.slice(8, 10) < 16 ? 1 : 2}`;
  if (kind === 'bodyweight' || kind === 'measurement') return `b-${day.slice(0, 4)}`;
  return kind === 'draft' || kind === 'photo' ? kind : 'core';
};
const LISTS = { session: 'sessions', cardio: 'cardio', bodyweight: 'bodyweights', measurement: 'measurements', routine: 'routines', exercise: 'exercises', injury: 'injuries', break: 'breaks', weekplan: 'weekPlans' };
const bodyOf = r => (r.body == null ? null : JSON.parse(r.body));
/** Whether a row's record is deleted as it stands: its deletion was made on the copy the row holds. */
const isGone = r => r.gone_saw !== null && r.gone_saw === r.t && r.gone_saw_dev === r.dev;
/** An account's rows as the documents a phone keeps them in: { core: { settings, routines, trash… }, draft: { draft }, … }. */
function docsOfRows(rows) {
  const docs = {}, at = id => (docs[id] = docs[id] || {});
  const add = (id, list, x) => { const d = at(id); (d[list] = d[list] || []).push(x); };
  for (const r of rows) {
    const x = bodyOf(r);
    // No workout open, or a photo removed: its row stays, empty.
    if (r.kind === 'draft') { at('draft').draft = isGone(r) ? null : x; continue; }
    if (r.kind === 'photo') { if (r.body != null) docs.photo = x; continue; }
    if (x == null) continue;
    if (isGone(r)) { if (!r.gone_good) add('core', 'trash', { id: r.id, kind: r.kind, date: r.gone_day, data: x }); }
    else if (r.kind === 'setting') { const d = at('core'); d.settings = { ...d.settings, [r.id]: x }; }
    else if (LISTS[r.kind]) add(docOfRow(r.kind, String(x.date || '')), LISTS[r.kind], x);
  }
  return docs;
}

/** One stand-in account service, shared by every phone opened on it. */
function pageAccount() {
  const service = 'page' + ++accounts + '-';
  const held = new Map(); // uid -> its rows, as after its last write
  const old = new Map(); // `uid id` -> a document of an account not yet moved to its rows (put)
  const writes = [], reads = [];
  let failing = null, holding = null, holdingReads = null, holdingRead = null, waiting = [], waitingReads = [];
  const say = v => JSON.stringify(v === undefined ? null : v);
  /* One request of a phone, as { ok } or { fail, msg }. `docs`: the documents it is about, '' for the whole account. */
  const request = async (uid, who, name, args, pageAt) => {
    const R = await (shared = shared || rowsDb()), write = name === 'push';
    const docs = write ? [...new Set(args[0].map(r => docOfRow(r.kind, String(r.gone_day || (bodyOf(r) || {}).date || ''))))] : name === 'doc' ? [args[0]] : ['', 'core'];
    const about = re => docs.some(d => re.test(d));
    const run = async () => {
      if (name === 'doc') return old.get(`${uid} ${args[0]}`) || null;
      if (name === 'docs') return [...old].filter(([k]) => k.startsWith(uid + ' ')).map(([k, v]) => [k.slice(uid.length + 1), v]);
      if (name === 'docsout') { for (const k of [...old.keys()]) if (k === `${uid} ${args[0]}` || (!args[0] && k.startsWith(uid + ' '))) old.delete(k); return true; }
      return R.call(service + uid, 'records', name, args);
    };
    if (!write) {
      reads.push({ uid, who, name, at: Date.now() });
      if (holdingReads && about(holdingReads)) await new Promise(r => waitingReads.push(r));
      if (holdingRead && holdingRead.who === who && name !== 'guarded') { const h = holdingRead; holdingRead = null; const was = await run(); h.reached(); await h.gate; return { ok: was }; }
    }
    // A write held is answered once released, and fails then where fail() was called meanwhile.
    const refused = () => { if (!failing || !about(failing.re)) return null; const { code, msg, keep } = failing; if (!keep) failing = null; return { fail: code, msg }; };
    let no = refused();
    if (!no && write && holding && about(holding)) { await new Promise(r => waiting.push(r)); no = refused(); }
    if (no) return no;
    try {
      const out = await run();
      if (write && args[0].length) {
        held.set(uid, await R.rows(service + uid));
        for (const id of docs) writes.push({ uid, who, id, at: Date.now(), pageAt, keys: args[0].map(r => r.kind + '/' + r.id) });
      }
      return { ok: out };
    } catch (e) { return { fail: e.code, msg: String(e.message) }; }
  };
  /** Opens a page of phone `who` signed in to account `uid` (null: signed out), for h.js open's `setup`. */
  const setup = (uid, who = uid) => async (ctx, page) => {
    await page.exposeFunction('__account', async (as, name, args, pageAt) => say(await request(as, who, name, args, pageAt)));
    await page.addInitScript(uid0 => {
      const kept = sessionStorage.getItem('t.uid');
      if (window.__uid === undefined) window.__uid = kept === null ? uid0 : kept || null;
      const ask = async (name, ...args) => {
        // A page set offline (window.__offline) refuses every request; window.__dbFail refuses the next one alone.
        if (window.__offline) throw { code: 'unavailable', message: 'offline' };
        if (window.__dbFail) { window.__dbFail = null; throw new Error('read failed'); }
        const a = JSON.parse(await window.__account(window.__uid, name, args, Date.now()));
        if (!a.fail) return a.ok;
        const words = a.fail === 'gone' ? 'This account no longer exists. Your log stays on this phone.' : 'The account refused: ' + a.fail;
        throw Object.assign(new Error(a.msg || words), { code: a.fail });
      };
      const name = p => p.split('/').pop();
      const db = {
        rows: Object.fromEntries(['push', 'pull', 'list', 'digest', 'guarded'].map(n => [n, (...a) => ask(n, ...a)])),
        doc: p => ({ get: async () => { const d = await ask('doc', name(p)); return { exists: !!d, data: () => d }; } }),
        collection: () => ({
          get: async () => ({ docs: (await ask('docs')).map(([id, d]) => ({ id, exists: true, data: () => d })) }),
          remove: only => ask('docsout', only)
        })
      };
      // Held on the window so the built app's own account script, which runs after this one, doesn't take its place.
      const keep = (k, v) => Object.defineProperty(window, k, { configurable: true, get: () => v, set: () => {} });
      keep('ironlogCloud', async () => (window.__uid ? { db, userId: window.__uid } : null));
      if (!window.ironlogAuth) keep('ironlogAuth', undefined);
    }, uid);
  };
  const docs = uid => docsOfRows(held.get(uid) || []);
  const across = (uid, list) => Object.values(docs(uid)).flatMap(d => d[list] || []);
  return {
    setup, writes, reads,
    /** The account's rows, as after its last write. */
    rows: uid => held.get(uid) || [],
    ids: uid => Object.keys(docs(uid)).sort(),
    doc: (uid, id) => docs(uid)[id] || null,
    sessionsIn: uid => across(uid, 'sessions'), cardioIn: uid => across(uid, 'cardio'), bwIn: uid => across(uid, 'bodyweights'),
    /** The documents phone `who` (its account's id unless named) wrote for an account since a time on its clock, each with when it sent it. */
    written: (uid, since = 0, who = uid) => writes.filter(w => w.uid === uid && w.who === who && w.pageAt >= since).map(w => ({ id: w.id, at: w.pageAt })),
    /** A document an account not yet moved to its rows holds, as builds before 2.96 wrote it. */
    put: (uid, id, doc) => old.set(`${uid} ${id}`, doc),
    /** Signs a phone in to another account (null: out) from its next request on, a reload after it included: by a script of its own, since a page's first move to another file can leave sessionStorage behind. */
    signIn: async (P, uid) => { const now = u => { window.__uid = u; }; await P.page.addInitScript(now, uid); await P.page.evaluate(now, uid); },
    /** Rows another phone writes, as its build sends them. */
    send: async (uid, rows) => { const a = await request(uid, 'other', 'push', [rows], 0); if (a.fail) throw new Error(a.msg || a.fail); return a.ok; },
    /** The next request about a matching document (every one, with `keep`, until clear()) fails with `code`, as the account's errors carry one. */
    fail: (code, re = /./, keep = false, msg) => { failing = { code, re, keep, msg }; },
    clear: () => { failing = null; },
    /** Writes of a matching document wait until release(), reads until releaseReads(). */
    hold: re => { holding = re; },
    release: () => { holding = null; const w = waiting; waiting = []; w.forEach(r => r()); },
    holdReads: (re = /^/) => { holdingReads = re; },
    releaseReads: () => { holdingReads = null; const w = waitingReads; waitingReads = []; w.forEach(r => r()); },
    /** The next read by phone `who` answers with the account as it was when the phone asked, once `gate` resolves; the promise returned resolves when the phone has asked. */
    holdRead: (who, gate) => new Promise(r => { holdingRead = { who, gate, reached: r }; })
  };
}
module.exports = { pageAccount, docsOfRows, docOfRow };
