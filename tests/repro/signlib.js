// RC57: two tabs of one phone with the account's sign-in modelled as the app meets it (scripts/cloud-supabase.js and
// account.ts), on the simulated phones of tests/sim.js (which export cloudInit, let a script answer the app's questions
// and hear the sign-in's own messages).
//  - The sign-in is one record in the phone's storage, shared by its tabs (the library's session). A sign-in or sign-out
//    in one tab is heard by the other as the library's own message, in order with the storage events, and missed like
//    them by a tab frozen deaf (the RC55/RC56 model).
//  - Every request first reads the sign-in from storage, as the glue's authed()/uid() does: none, and it fails as
//    'revoked' (Signed out); another user's, and it is made as that user (paths of another user read empty and are not
//    written, as the table's own-rows rule and its key (user_id, path) give).
//  - Sign In: the sign-in stored (other tabs hear SIGNED_IN, and with no sync on start it: account.ts), then cloudInit.
//  - Sign Out: account.ts acctSignOut's out(remove): the log sent first, the box "Not in Your Account Yet" answered
//    Keep on This Phone, the sign-out's request, then the sign-in removed from storage, cloudStop, and with remove the
//    empty log saved (act, whole, Undo forgotten), unless a change came in while the request was on its way (RC57-2).
//  - A tab shown: sync.ts's own listener (in the bundle), then account.ts's (`if (AUTH() && !cloud.on) cloudInit()`),
//    and the library's recovery, which says SIGNED_IN when storage holds a sign-in (auth-js _recoverAndRefresh) and
//    nothing when it holds none.
const path = require('path');
const fs = require('fs');
const os = require('os');
const { phoneOf, accountOf, tabGroup, rng } = require(path.join(__dirname, '..', 'sim'));
const { rowsDb } = require(path.join(__dirname, '..', 'rowsdb'));
const { docsOfRows } = require(path.join(__dirname, '..', 'pageaccount'));
const AUTHK = 'sb-auth-token';
const turn = () => new Promise(r => setImmediate(r));
const turns = async n => { for (let k = 0; k < n; k++) await turn(); };
const mkSession = (id, date, note = 'start') => ({ id, date, dayIdx: 0, dayName: 'Day 1', notes: note, ex: [{ exId: 'bench', sets: [{ w: 60, r: 8, rir: 2 }, { w: 60, r: 7, rir: 2 }] }] });
/** The source at `src0` copied with WAL_CAP as `cap`, and each [file, from, to] patched in. */
function sourceOf(src0, cap = 262144, patch = []) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'rc57-src-'));
  fs.cpSync(path.join(src0, 'src', 'app'), path.join(dir, 'src', 'app'), { recursive: true });
  const f = path.join(dir, 'src', 'app', 'logstore.ts');
  if (fs.existsSync(f)) {
    const t = fs.readFileSync(f, 'utf8');
    if (!/const WAL_CAP = 262_144;/.test(t)) throw new Error('no WAL_CAP');
    fs.writeFileSync(f, t.replace('const WAL_CAP = 262_144;', `const WAL_CAP = ${cap};`));
  }
  for (const [file, from, to] of patch) {
    const p = path.join(dir, 'src', 'app', file);
    const s = fs.readFileSync(p, 'utf8');
    if (!s.includes(from)) throw new Error('patch: no such text in ' + file + ': ' + from.slice(0, 60));
    fs.writeFileSync(p, s.replace(from, to));
  }
  process.on('exit', () => fs.rmSync(dir, { recursive: true, force: true }));
  return dir;
}
let fails = 0;
const ok = (c, what, extra) => { if (!c) fails++; console.log((c ? 'ok   ' : 'FAIL ') + what + (c || extra === undefined ? '' : '  -> ' + JSON.stringify(extra))); return !!c; };
const note = (...a) => console.log('note', ...a);
const failed = () => fails;
/** A step that may wait for a lock or a timer: the clock moved on and the tab's due timers run until it ends. */
const untilOf = (clock, lat = 0) => async (Q, p, n = 900 + 60 * lat) => {
  let done = false, err = null; p.then(() => { done = true; }, e => { done = true; err = e; });
  const every = 30 + 8 * lat;
  for (let i = 0; i < n && !done; i++) { await turn(); if (i % every === every - 1 && !done) { clock.t += 11000; Q.fire(); } }
  if (!done) throw new Error('a step of ' + Q.name + ' never ended');
  if (err) throw err;
};
/** The sign-in as the glue reads it: the user id stored, or null. */
const sessionIn = ls => (ls.has(AUTHK) ? ls.get(AUTHK) : null);
/** Gives tab T the account `C` through the sign-in stored on its phone (above). `gone`: user ids whose account was deleted on the server. */
function wire(T, C, gone = new Set()) {
  T.AUTHK = AUTHK;
  const raw = C.dbFor(T.name, T.net);
  const who = async () => {
    const s = sessionIn(T.ls);
    if (!s) throw Object.assign(new Error('Signed out'), { code: 'revoked' });
    if (gone.has(s)) throw Object.assign(new Error('This account no longer exists. Your log stays on this phone.'), { code: 'gone' });
    return s;
  };
  const mine = (p, s) => p.startsWith(`data/users/${s}/`) || p === `data/users/${s}`;
  const R0 = raw.rows;
  const db = {
    rows: R0 && Object.fromEntries(Object.keys(R0).map(k => [k, async (...a) => { await who(); return R0[k](...a); }])),
    doc: p => {
      const d = raw.doc(p);
      return {
        async get() { const s = await who(); if (!mine(p, s)) { await T.net('get', 'before'); await T.net('get', 'after'); return { exists: false, data: () => null }; } return d.get(); },
        async setIf(doc, seen) { const s = await who(); if (!mine(p, s)) { await T.net('set', 'before'); await T.net('set', 'after'); return false; } return d.setIf(doc, seen); }
      };
    },
    collection: p => {
      const c = raw.collection(p);
      return { async get() { const s = await who(); if (!mine(p, s)) { await T.net('list', 'before'); await T.net('list', 'after'); return { docs: [] }; } return c.get(); }, async remove(only) { const s = await who(); if (mine(p, s)) await c.remove(only); } };
    }
  };
  T.window.ironlogCloud = async () => { const s = sessionIn(T.ls); return s && !gone.has(s) ? { db, userId: s } : null; };
  // The library's own message in this tab (account.ts acctInit's onChange): SIGNED_OUT stops the sync; SIGNED_IN starts it.
  T.onAuth = ev => {
    if (ev.newValue == null) { if (T.E.cloud.on) T.E.cloudStop(); }
    else if (!T.E.cloud.on) T.starting = T.E.cloudInit();
  };
  /* Shown: sync.ts's listener (in the bundle), then account.ts's and the library's recovery: with a sign-in stored and
     no sync on, the sync starts (cloudInit). */
  T.show = () => {
    T.vis('visible');
    if (sessionIn(T.ls) && !T.E.cloud.on) T.starting = T.E.cloudInit();
  };
  return T;
}
/** Sign In in tab T as user `id`: stored (other tabs hear it), then the sync started (account.ts acctSubmit awaits cloudInit). */
async function signIn(T, id) {
  T.localStorage.setItem(AUTHK, id);
  T.starting = T.E.cloudInit();
  return T.starting;
}
/** Sign Out in tab T (account.ts out(remove)); `mid` runs while the sign-out's own request is on its way. */
async function signOut(T, remove, mid) {
  const E = T.E;
  if (E.cloud.on && !T.off) { try { await E.cq(E.cloudFlush); } catch (e) { /* the app logs it */ } }
  if (remove && (!E.cloud.on || E.hasUnsent())) remove = false; // the box, answered Keep on This Phone and Sign Out
  const asSent = remove ? E.canon(E.state) : '';
  // From 2.91 the sign-out is account work, under the one lock (account.ts out(), gate.ts); a build before it runs it at once.
  const work = E.accountWork || (fn => fn());
  const gone = await work(async () => {
    try { await T.net('auth', 'before'); if (mid) await mid(); await T.net('auth', 'after'); } catch (e) { /* no answer: signed out all the same */ }
    T.localStorage.removeItem(AUTHK);
    // A change made while the request was on its way keeps the log on the phone (account.ts out(), RC57-2).
    const g = remove && E.canon(E.state) === asSent;
    E.cloudStop(g);
    return g;
  });
  if (gone) E.act(() => { E.undoForget(); if (E.unreadForget) E.unreadForget(); E.setState(E.normalize(null)); }, { whole: true });
  return gone;
}
/** The account's sessions (documents) of user `uid`, by id, sorted. */
/** An account, empty, on its rows (tests/rowsdb.js). */
const accountNew = async name => accountOf({ rows: { R: await rowsDb(), name } });
/** What the account holds, as the documents a phone splits its log into. */
const held = async C => docsOfRows(await C.rows());
const ids = T => T.state().sessions.map(s => s.id).sort();
/** The account's sessions in its rows: live ones, by id, sorted. */
const rowIds = async C => (await C.rows()).filter(r => r.kind === 'session' && r.body != null && !(r.gone_saw !== null && r.gone_saw === r.t && r.gone_saw_dev === r.dev)).map(r => r.id).sort();
module.exports = { phoneOf, accountOf, tabGroup, rng, AUTHK, turn, turns, mkSession, sourceOf, ok, note, failed, untilOf, sessionIn, wire, signIn, signOut, accountNew, held, ids, rowIds };
