// Phones of the app in Node, for the suites that check the sync on whole histories (tests/rows.js): the typed modules
// of a checkout (sync, storage, act, normalize, rows and what they import), bundled as the page's script is, each
// phone with a storage, a clock, timers and random numbers of its own, against one stand-in account. No browser and
// no screen: the lifter's changes go through `act` (the one way the app changes the log) and the sync's own
// steps do the rest (cloudSync; cloudPull and cloudFlush in a build before the rows were the one way of saving, which
// the suites on old accounts read). The account's rows are the SQL of SUPABASE.md itself, on PGlite (rowsdb.js); its
// documents, as those builds wrote them, are a map written only over the copy read.
// Each phone's storage has a database of its own (an in-memory IndexedDB), so a build that keeps the log in the
// database (logstore.ts, 2.85) keeps it there here too, its tabs sharing it as a phone's tabs do.
const fs = require('fs');
const path = require('path');
const esbuild = require('esbuild');
const { IDBFactory, IDBKeyRange } = require('fake-indexeddb');
const bundles = new Map();
/** The database of a phone's storage: one per storage, so a phone opened again on it (an update, a restart) finds the log the database holds, as on a phone. */
const dbs = new WeakMap();
const dbOf = ls => dbs.get(ls) || dbs.set(ls, new IDBFactory()).get(ls);
/** The modules of the checkout at `dir`, as one script that exports what a phone needs. A build before the rows (2.77 and older) has no rows module. */
function bundleOf(dir) {
  if (!bundles.has(dir)) {
    const app = path.join(dir, 'src', 'app');
    const has = f => fs.existsSync(path.join(app, f + '.ts'));
    const built = esbuild.buildSync({
      stdin: {
        contents: [
          // One step syncs since 2.98 (cloudSync): what was a pull, a send and the photo's own send in the builds before it.
          fs.readFileSync(path.join(app, 'sync.ts'), 'utf8').includes('export async function cloudSync') ? "export { cloudSync, cloudSync as cloudPull, cloudSync as cloudFlush, cloudSync as photoFlush } from './sync';" : "export { cloudPull, cloudFlush, photoFlush } from './sync';",
          "export { cq, saveNow, syncStart, cloudStop, hasUnsent } from './sync';",
          "export { photoPending, photoRemove } from './photo';",
          "export { state, setState, cloud, setFx } from './store';",
          "export { device, load, logBuf, KEY } from './storage';",
          // A build that keeps the log in the database starts as main.ts starts it.
          has('logstore') ? "export { storageStart } from './storage'; export { openLog, logWritten, kept } from './logstore'; export { takeOlder } from './sync';" : '',
          has('logstore') && fs.readFileSync(path.join(app, 'logstore.ts'), 'utf8').includes('export function unreadForget') ? "export { unreadForget } from './logstore';" : '',
          "export { act, undoStep, toTrash } from './act';",
          // The sign-in's start and Sign Out's last steps, for tests/repro/signlib.js's account service.
          "export { cloudInit } from './sync';",
          // A build with the gate (2.91) reaches the account through it, as the app does (sync.ts storeOf).
          fs.readFileSync(path.join(app, 'sync.ts'), 'utf8').includes('export function storeOf') ? "export { storeOf } from './sync';" : '',
          "export { undoForget } from './storage';",
          has('syncnotes') ? "export { notesEpNow, notesSeenNow } from './syncnotes';" : '',
          "export { normalize } from './normalize';",
          "export { chunksOf } from './chunks';",
          "export { canon } from './merge';",
          "export { draftSession } from './session';",
          "export { DISPLAY_VERSION } from './config';",
          "export * as lib from './library';",
          "export * as looks from './layout';",
          // A build with the message registry (2.94): what storage and sync say is a message's id, its words read here.
          has('messages') ? "export { wordsOf } from './messages';" : '',
          has('rows') ? "export { rowsBusy, rowsDiag, ROWS_UPDATE } from './rows';" : '',
          has('rowsswitch') ? (fs.readFileSync(path.join(app, 'rowsswitch.ts'), 'utf8').includes('export async function switchBack') ? "export { switchNow, switchBack } from './rowsswitch';" : "export { switchNow } from './rowsswitch';") : '',
          has('rowsgate') ? "export { gateNow, forgetDevice } from './rowsgate';" : '',
          has('rowsync') ? "export { rowsDecideHere } from './rowsnotes';" : '',
          has('rowsnotes') && fs.readFileSync(path.join(app, 'rowsnotes.ts'), 'utf8').includes('export const LEVEL') ? "export { LEVEL } from './rowsnotes';" : '',
          // A build with the one lock for account work (2.91): Sign Out runs under it, as account.ts runs it.
          has('gate') ? "export { accountWork } from './gate';" : '',
          // A build whose start stops where its log cannot be reached (storage.ts LOST_LINE, main.ts): the phones' start stops there too.
          fs.readFileSync(path.join(app, 'storage.ts'), 'utf8').includes('export const LOST_LINE') ? "export { LOST_LINE } from './storage';" : '',
          // A build whose sign-in asks first whether the sync may start this visit (2.85): the phones' sign-in asks it too.
          fs.readFileSync(path.join(app, 'sync.ts'), 'utf8').includes('export const syncMayStart') ? "export { syncMayStart } from './sync';" : '',
          has('rowsync') && fs.readFileSync(path.join(app, 'rowsync.ts'), 'utf8').includes('export function rowsNumbers') ? "export { rowsNumbers } from './rowsync';" : '',
          has('rowsync') && fs.readFileSync(path.join(app, 'rowsync.ts'), 'utf8').includes('export function oldCopyErased') ? "export { oldCopyErased } from './rowsync';" : ''
        ].join('\n'),
        resolveDir: app, loader: 'ts', sourcefile: 'sim-entry.ts'
      },
      // A checkout unpacked outside the repo (an older build's source) finds the packages in this repo's.
      nodePaths: [path.join(__dirname, '..', 'node_modules')],
      bundle: true, format: 'cjs', platform: 'node', write: false, logLevel: 'silent', banner: { js: '"use strict";' }
    });
    bundles.set(dir, built.outputFiles[0].text);
  }
  return bundles.get(dir);
}
/** Random numbers from a seed, the same on every run. */
function rng(seed) { let x = (seed >>> 0) || 1; return () => ((x = (Math.imul(x, 1664525) + 1013904223) >>> 0) / 4294967296); }
/** A request that got no answer, as the sync reads one. */
const dropped = () => Object.assign(new Error('offline'), { code: 'unavailable' });

/* The stand-in account. Documents by path, written only over the copy read, each write and each whole read noted (writes, reads). `o.rows`: { R, table,
   name } gives the account rows, on the database `R` (rowsdb.js) as the account named `name`; { R, name, missing: true }
   an account whose tables the server does not find (every call answers null) until `missing` is set false; absent, a backend that
   knows no rows at all. Every request of phone `who` passes its `net`, before and after the account applies it. */
function accountOf(o = {}) {
  const store = new Map(), writes = [], calls = [], reads = [];
  const rowsFor = (who, net) => {
    if (!o.rows) return undefined;
    const call = async (name, args) => {
      await net('rows-' + name, 'before');
      calls.push({ who, name, n: name === 'push' ? args[0].length : 0, keys: name === 'push' ? args[0].map(r => r.kind + '/' + r.id) : [] });
      const r = o.rows.missing ? null : await o.rows.R.call(o.rows.name, o.rows.table || 'records', name, args);
      await net('rows-' + name, 'after');
      return r;
    };
    return { push: (rows, top) => call('push', [rows, top]), pull: (since, most) => call('pull', [since, most]), digest: () => call('digest', []), list: (since, most) => call('list', [since, most]), guarded: () => call('guarded', []) };
  };
  const dbFor = (who, net) => ({
    rows: rowsFor(who, net),
    doc: p => ({
      async get() { await net('get', 'before'); const v = store.get(p); await net('get', 'after'); return v == null ? { exists: false, data: () => null } : { exists: true, data: () => JSON.parse(v) }; },
      async setIf(doc, seen) {
        await net('set', 'before');
        const now = store.has(p) ? JSON.parse(store.get(p)) : null;
        const still = !seen ? !now : !now ? false : 'w' in seen ? now.w === seen.w : now.w === undefined && (now.at === undefined ? null : Number(now.at)) === seen.at;
        // Where the account has rows, the document goes through its table on the database too, whose guard refuses a write once the rows decide (SUPABASE.md, Part 9).
        if (still && o.rows && !o.rows.missing) await o.rows.R.call(o.rows.name, o.rows.table || 'records', 'docput', [p.slice(p.lastIndexOf('/') + 1), doc]);
        if (still) { store.set(p, JSON.stringify(doc)); writes.push({ who, p }); }
        await net('set', 'after');
        return still;
      }
    }),
    collection: p => ({ async get() { await net('list', 'before'); reads.push({ who, p }); const docs = [...store.entries()].filter(([k]) => k.startsWith(p + '/') && !k.slice(p.length + 1).includes('/')).map(([k, v]) => ({ id: k.slice(p.length + 1), exists: true, data: () => JSON.parse(v) })); await net('list', 'after'); return { docs }; }, async remove(only) { await net('remove', 'before'); for (const k of [...store.keys()]) if (only ? k === p + '/' + only : k.startsWith(p + '/')) store.delete(k); await net('remove', 'after'); } })
  });
  /** The account's documents of user `uid` as the logs they hold, by document id. */
  const all = uid => Object.fromEntries([...store.entries()].filter(([k]) => k.startsWith(`data/users/${uid}/`)).map(([k, v]) => { const d = JSON.parse(v); return [k.slice(`data/users/${uid}/`.length), typeof d.json === 'string' ? JSON.parse(d.json) : d]; }));
  /** The account's rows, as the database's owner reads them. */
  const rows = async () => (o.rows && !o.rows.missing ? o.rows.R.rows(o.rows.name, o.rows.table || 'records') : []);
  return { store, writes, calls, reads, dbFor, all, rows, has: !!o.rows };
}

/* A phone: `dir` its build, `o.clock` { t } its clock in ms (shared between phones for one clock), `o.skew` what its
   own clock is off by, `o.storage` a Map kept across an update (the same storage opened by another build), `o.seed`
   its random numbers. `o.group`: the tabs of one phone (tabGroup), this phone one of them: one storage, each write
   heard by the other tabs as a browser's storage event, a turn of the event loop later, and Web Locks between them.
   `o.noDb`: a phone with no database, whose build then keeps the log in localStorage as one text (a browser without
   IndexedDB, and every build before 2.85). */
function phoneOf(dir, o = {}) {
  const G = o.group || null;
  const ls = G ? G.ls : o.storage || new Map();
  const clock = o.clock || { t: Date.UTC(2026, 10, 11, 10) };
  const P = { name: o.name || 'phone', dir, ls, clock, skew: o.skew || 0, toasts: [], off: false, drop: null, hook: null, frozen: null, heard: [] };
  // The phone's database, shared by its tabs and kept with its storage across a restart or an update.
  // SIM_NODB=1: every phone without one, as the simulations ran before 2.89 (a failure found here read both ways).
  // `o.dbLost`: the phone's database gone and its localStorage kept (the browser dropped the one and not the other).
  if (o.dbLost) dbs.set(ls, new IDBFactory());
  const idb0 = o.noDb || process.env.SIM_NODB ? undefined : dbOf(ls);
  /* `o.dbFails`: the database there but refusing to open this visit (iOS's "connection to Indexed Database server lost",
     a full disk): its open answers with an error, as the browser's does; the database itself keeps what it holds. */
  const idb = idb0 && o.dbFails ? Object.assign(Object.create(idb0), { open: () => { const r = { error: Object.assign(new Error('Connection to Indexed Database server lost'), { name: 'UnknownError' }) }; setImmediate(() => r.onerror && r.onerror()); return r; } }) : idb0;
  const now = () => clock.t + P.skew;
  const timers = new Map(); let tid = 0;
  const listeners = { storage: [], visibilitychange: [], pagehide: [], online: [], offline: [] };
  /** A write heard by the other tabs of the phone, as the browser tells them: after this turn, never in the tab that wrote. */
  const told = (key, oldValue, newValue) => {
    if (!G) return;
    for (const T of G.tabs) if (T !== P) { T.heard.push({ key, oldValue, newValue }); setImmediate(() => T.hear()); }
  };
  /* localStorage, shared by the tabs of one phone. `P.full`: true refuses every write of this tab, a number every value
     longer than it (a write larger than the storage keeps). */
  const localStorage = {
    getItem: k => (ls.has(k) ? ls.get(k) : null),
    setItem: (k, v) => { if (P.full === true || (typeof P.full === 'number' && String(v).length > P.full)) throw new Error('QuotaExceededError'); const was = ls.has(k) ? ls.get(k) : null; ls.set(k, String(v)); if (was !== String(v)) told(k, was, String(v)); },
    removeItem: k => { const was = ls.has(k) ? ls.get(k) : null; ls.delete(k); if (was !== null) told(k, was, null); },
    key: i => [...ls.keys()][i] ?? null, get length() { return ls.size; }
  };
  class D extends Date { constructor(...a) { if (a.length) super(...a); else super(now()); } static now() { return now(); } }
  const noop = () => {};
  const listen = (type, fn) => { if (listeners[type]) listeners[type].push(fn); };
  // o.env 'preview': the preview's build, as its page's head says (storage.ts ENV).
  const window = { IRONLOG_STARTER: 'legacy', ...(o.env ? { IRONLOG_ENV: o.env } : {}), addEventListener: listen, removeEventListener: noop, scrollTo: noop, matchMedia: () => ({ matches: false }) };
  const document = { addEventListener: listen, removeEventListener: noop, visibilityState: 'visible', getElementById: () => null, querySelector: () => null, querySelectorAll: () => [], documentElement: { dataset: {} } };
  /* Web Locks, for the tabs of one phone: a lock is held by one tab at a time; `ifAvailable` answers at once with no
     lock when another tab holds it; a request with a `signal` waits and gives up when it is aborted. A tab frozen
     with a lock (P.freeze) holds it until thawed, as iOS holds a lock of a tab it froze in the background. */
  const locks = G ? G.locks : null;
  const lockApi = locks && {
    request(name, opts, cb) {
      if (typeof opts === 'function') { cb = opts; opts = {}; }
      const L = locks.get(name) || locks.set(name, { held: null, queue: [] }).get(name);
      const run = async () => {
        L.held = P;
        try { if (P.frozen) await P.frozen; return await cb({ name }); } finally { L.held = null; const nx = L.queue.shift(); if (nx) nx(); }
      };
      if (!L.held) return run();
      if (opts && opts.ifAvailable) return Promise.resolve().then(() => cb(null));
      return new Promise((res, rej) => {
        const go = () => run().then(res, rej);
        L.queue.push(go);
        if (opts && opts.signal) opts.signal.addEventListener('abort', () => { const i = L.queue.indexOf(go); if (i >= 0) { L.queue.splice(i, 1); rej(Object.assign(new Error('The request was aborted'), { name: 'AbortError' })); } });
      });
    }
  };
  const navigator = { get onLine() { return !P.off; }, ...(lockApi ? { locks: lockApi } : {}) };
  // A timer of no delay is a turn of the event loop, not a wait: it runs at Node's next turn, whatever the phone's clock says.
  const st = (fn, ms) => { if (!ms) { setImmediate(fn); return 0; } timers.set(++tid, { fn, at: now() + ms }); return tid; };
  const ct = id => { timers.delete(id); };
  const rnd = rng(o.seed || 1);
  const M = Object.create(Math); M.random = rnd;
  const mod = { exports: {} };
  new Function('module', 'exports', 'require', 'localStorage', 'window', 'document', 'navigator', 'setTimeout', 'clearTimeout', 'Date', 'Math', 'indexedDB', 'IDBKeyRange', bundleOf(dir))(mod, mod.exports, require, localStorage, window, document, navigator, st, ct, D, M, idb, idb && IDBKeyRange);
  /* The switch runs as the app runs it, inside the rows' pass, one step of account work (rows.ts gatePass): a script that
     makes it at a moment of its own makes it so too, on a build with the one lock (2.91, gate.ts). */
  let E = (P.E = mod.exports.accountWork && mod.exports.switchNow ? Object.create(mod.exports, { switchNow: { value: () => mod.exports.accountWork(() => mod.exports.switchNow()) } }) : mod.exports);
  // From 2.96 an account is on its rows from its first sync and nothing switches it: a script written for the switch asks here whether it is.
  if (!E.switchNow && mod.exports.rowsDecideHere && !fs.existsSync(path.join(dir, 'src', 'app', 'rowsswitch.ts'))) E = P.E = Object.create(mod.exports, { switchNow: { value: async () => { await P.settle(); return mod.exports.rowsDecideHere(); } } });
  // A question the app asks is answered Cancel, or by `P.ask` where a script gives one.
  E.setFx({ render: noop, rerenderKeepScroll: noop, toast: m => { P.toasts.push(String(m)); }, say: id => { P.toasts.push(E.wordsOf(id)); }, sayWith: (id, v) => { P.toasts.push(E.wordsOf(id, v)); }, undoToastHide: noop, setSaveState: noop, syncLine: noop, obGate: () => false, ask: async (...a) => (P.ask ? P.ask(...a) : 'cancel'), closeModal: noop, draftBack: noop });
  P.window = window; P.localStorage = localStorage; P.document = document;
  /* The network of this phone. Off: every request fails before it reaches the account. `P.drop` = { kind, when, n }:
     the next `n` requests of that kind ('set', 'rows-push', ... or '*') get no answer, before the account applies
     them or after. `P.hook(kind, when)` runs inside every request, while it is in flight: what another phone does
     at that very moment. */
  const net = async (kind, when) => {
    if (P.frozen) await P.frozen;
    if (P.hook) await P.hook(kind, when);
    if (P.off) throw dropped();
    const d = P.drop;
    if (d && d.n > 0 && (d.kind === '*' || d.kind === kind) && d.when === when) { d.n--; throw dropped(); }
  };
  // The network of this phone, for a script's own requests on it (tests/repro/signlib.js: the sign-in's).
  P.net = net;
  /** The writes of the other tabs heard so far, delivered as storage events; a frozen tab hears them once thawed. */
  P.hear = () => {
    if (P.frozen) return;
    // The sign-in's own message (the library's, in order with the storage events): heard by `P.onAuth` where a script listens.
    while (P.heard.length) { const ev = P.heard.shift(); if (P.onAuth && ev.key === P.AUTHK) P.onAuth(ev); for (const fn of listeners.storage) fn({ ...ev, storageArea: localStorage }); }
  };
  /** Freezes the tab, as iOS does in the background: its timers, its requests and its locks wait until thawed. */
  P.freeze = () => { if (!P.frozen) P.frozen = new Promise(r => { P.thawIt = r; }); return P; };
  P.thaw = () => { const t = P.thawIt; P.frozen = null; P.thawIt = null; if (t) t(); setImmediate(() => P.hear()); return P; };
  /** The signal comes back, met as account.ts's 'online' listener meets it (not in this bundle): a sync that says it is offline goes now, with a pull (`resume`). */
  P.online = async () => { P.off = false; if (E.cloud.on && E.cloud.status === 'offline') { E.cloud.retry = 0; await E.cq(E.cloudPull); } await P.settle(); };
  /** The app's start, as main.ts makes it: the log read from the database (moved in from localStorage at a build's first start there), or from localStorage on a build or phone with none (a new log when there is none), then the sync's notes; what an older build saved meanwhile joined in. `seed` writes a first log as an older build would have saved it. */
  P.start = async seed => {
    if (seed && !ls.has(E.KEY) && !ls.has(E.KEY + '.wal')) { const s = E.normalize(null); seed(s); ls.set(E.KEY, JSON.stringify(E.normalize(s))); }
    if (E.openLog) {
      const fromDb = await E.openLog();
      /* A build that stops where the log cannot be reached shows one line and takes no taps (main.ts): the phone does
         nothing more this visit (`lost`; its edits, sign-in and syncs do nothing). */
      if (E.LOST_LINE && E.device.away) { P.lost = true; return P; }
      E.storageStart(fromDb);
      E.syncStart();
      if (fromDb && fromDb.older) E.takeOlder(fromDb.older.text, fromDb.older.base);
    } else {
      E.setState(E.load());
      E.syncStart();
    }
    return P;
  };
  /** Whether this phone's build keeps the log in a database here. */
  P.inDb = () => !!(E.kept && E.kept.db);
  /** Signed in to the account: the sync on, its first pull still to come (as cloudInit leaves it), unless the build's cloudInit would not turn it on this visit (syncMayStart: a visit whose log's database did not open, 2.85). */
  P.signIn = (acct, uid = 'u') => {
    if (P.lost || (E.syncMayStart && !E.syncMayStart())) return P;
    const db = acct.dbFor(P.name, net);
    E.cloud.db = E.storeOf ? E.storeOf(db) : db; E.cloud.uid = uid; E.cloud.acct = uid; E.cloud.on = true; return P;
  };
  /** Waits for the rows' pass, which runs outside the sync's queue, to end. */
  P.settle = async () => {
    await E.cloud.chain;
    for (let i = 0; i < 20000 && E.rowsBusy && E.rowsBusy(); i++) await new Promise(r => setImmediate(r));
    await E.cloud.chain;
    if (E.logWritten) await E.logWritten();
  };
  /** Timers due by the phone's clock run in order (the edit notes after 800 ms, a flush after 1200 ms, retries). */
  P.tick = async () => {
    if (P.frozen) return;
    for (let guard = 0; guard < 50; guard++) {
      const due = [...timers.entries()].filter(([, x]) => x.at <= now()).sort((a, b) => a[1].at - b[1].at)[0];
      if (!due) break;
      timers.delete(due[0]);
      due[1].fn();
      await E.cloud.chain; await null;
    }
    await P.settle();
  };
  P.edit = change => { if (!P.lost) E.act(() => change(E.state)); };
  /** The page shown or hidden, as the browser says it: visibilityState set and the page's listeners told (a tab coming back to the front, RC52). */
  P.vis = state => { document.visibilityState = state; for (const fn of listeners.visibilitychange) fn(); if (state === 'hidden') for (const fn of listeners.pagehide) fn(); };
  /** The timers due by the phone's clock run now, without waiting for the sync's queue: a wait the queue itself is in (a lock's) gives up as its timer says. */
  P.fire = () => { for (const [id, x] of [...timers.entries()].filter(([, x]) => x.at <= now()).sort((a, b) => a[1].at - b[1].at)) { timers.delete(id); x.fn(); } };
  P.flush = async () => { await E.cq(E.cloudFlush); await P.settle(); };
  P.pull = async () => { await E.cq(E.cloudPull); await P.settle(); };
  P.sync = async () => { await P.flush(); await P.pull(); };
  // A phone that stopped at its start (`lost`) shows no log: read as an empty one.
  P.state = () => (P.lost ? E.normalize(null) : E.state);
  // The notes under their own keys from 2.85 (syncnotes.ts, rowsnotes.ts), where builds before kept them before.
  P.notes = () => JSON.parse(ls.get(E.KEY + '.notes') ?? ls.get(E.KEY + '.sync') ?? 'null');
  P.rowNotes = () => JSON.parse(ls.get(E.KEY + '.rownotes') ?? ls.get(E.KEY + '.rows') ?? 'null');
  /** The rows' small key's name as this phone's build keeps it (rowsnotes.ts nowKey), and the small key as stored. */
  P.nowKey = () => (ls.has(E.KEY + '.rownow') || !ls.has(E.KEY + '.rows.now') ? E.KEY + '.rownow' : E.KEY + '.rows.now');
  P.rowNow = () => JSON.parse(ls.get(P.nowKey()) ?? 'null');
  P.errors = () => E.logBuf.filter(x => !/^sync-(race|conflict)$/.test(x.a)).map(x => `${x.a}: ${x.m}`);
  if (G) G.tabs.push(P);
  return P;
}
/** The tabs of one phone: one storage and one set of locks (phoneOf's `o.group`). */
const tabGroup = (ls = new Map()) => ({ ls, tabs: [], locks: new Map() });
const ROOT = path.join(__dirname, '..');
/** The repository at commit `sha` (or only `paths` of it) unpacked into `dir`; fetched when this clone does not hold the commit. */
function unpackAt(sha, dir, ...paths) {
  const { execFileSync } = require('child_process');
  // GitHub's WebKit and Chromium jobs run in a container as another user than the checkout's owner, and git then refuses the repository unless told it is safe.
  const git = a => execFileSync('git', ['-c', 'safe.directory=' + ROOT, '-c', 'safe.directory=*', ...a], { cwd: ROOT, stdio: ['ignore', 'pipe', 'pipe'], maxBuffer: 256 * 1024 * 1024 });
  try { git(['cat-file', '-e', sha + '^{commit}']); } catch (e) { git(['fetch', '--quiet', '--depth', '1', 'origin', sha]); }
  fs.mkdirSync(dir, { recursive: true });
  execFileSync('tar', ['-x', '-C', dir], { input: git(['archive', sha, ...paths]) });
  return dir;
}
/** The app's source at commit `sha`, unpacked once into the temporary directory, for a phone on an older build. */
function sourceAt(sha) {
  const dir = path.join(require('os').tmpdir(), 'ironlog-src-' + sha.slice(0, 10));
  return fs.existsSync(path.join(dir, 'src', 'app', 'sync.ts')) ? dir : unpackAt(sha, dir, 'src/app');
}
module.exports = { phoneOf, accountOf, bundleOf, rng, tabGroup, sourceAt, unpackAt };
