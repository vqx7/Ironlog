// How the log is saved (2.96): three rules, each on whole phones (tests/sim.js) against the account's own SQL (rowsdb.js).
//   One way of saving: an account starts on its rows, or is moved to them once from its own documents, whole or not at
//     all, and nothing is written before the account has answered how it is saved (rowsmove.ts).
//   A deletion is noted when it happens, and only a noted one is sent; anything else missing here is fetched back
//     (edits.ts noteGone, rowsync.ts fetchMissing).
//   The log, its notes and the photo have one owner and move together (syncnotes.ts notesHeld, photo.ts photoHeld).
// Each case answers with what went wrong, nothing when right. The last part breaks each rule on purpose in a copy of
// the source: a case must then fail, or the suite does.
//   SAVING_PART=cases|broken|walk node tests/saving.js     one part alone
//   SAVING_CASE=<text> node tests/saving.js                the cases, or the broken rules, whose name holds the text
//   SAVING_SRC=<commit or dir> node tests/saving.js        the cases on another build (the one before, to see them fail)
const path = require('path');
const fs = require('fs');
const os = require('os');
const L = require('./repro/signlib');
const { sourceAt } = require('./sim');
const { rowsDb } = require('./rowsdb');
const { restoreSql } = require('../scripts/restore-one');
const ROOT = path.join(__dirname, '..');
/** 2.95.9, whose accounts were copied to rows beside their documents and switched after three days; and 2.76, which knew documents alone. */
const BEFORE = 'b30f55c4b23d8f5197dc610dbe8836ced615b4d4', DOCS_ONLY = '13f77cdf1d6c1d993b4a7edd9d35104dd65d69e5';
const srcOf = s => (!s ? ROOT : /^[0-9a-f]{40}$/.test(s) ? sourceAt(s) : s);
const PART = process.env.SAVING_PART || '', ONLY = process.env.SAVING_CASE || '';
const part = p => !PART || PART.split(',').includes(p);
let R, HERE = srcOf(process.env.SAVING_SRC), fails = 0, names = 0;
const ok = (c, what, extra) => { if (!c) fails++; console.log((c ? 'ok   ' : 'FAIL ') + what + (c || extra === undefined ? '' : '  -> ' + JSON.stringify(extra).slice(0, 900))); };

/* ---------- a world: one clock, its accounts and its phones ---------- */

const live = r => r.body != null && !(r.gone_saw !== null && r.gone_saw === r.t && r.gone_saw_dev === r.dev);
const list = a => [...a].sort().join(',');
class World {
  constructor() { this.clock = { t: Date.UTC(2026, 11, 8, 10) }; this.until = L.untilOf(this.clock); this.out = []; this.seed = 1; }
  bad(c, what, more) { if (!c) this.out.push(what + (more === undefined ? '' : ': ' + (typeof more === 'string' ? more : JSON.stringify(more)).slice(0, 300))); }
  account(o = {}) { const name = 'sv' + ++names; const C = L.accountOf({ rows: { R, name, ...o } }); C.name = name; return C; }
  /** A phone on the build at `dir`, its requests going to the account of whoever is signed in. */
  async phone(name, accts, { seed, ls, dir = HERE, ...o } = {}) {
    const T = await L.phoneOf(dir, { name, clock: this.clock, seed: ++this.seed, storage: ls || new Map(), ...o }).start(seed);
    const net = T.net;
    const raws = Object.fromEntries(Object.entries(accts).map(([id, C]) => [id, C.dbFor(T.name, net)]));
    T.AUTHK = L.AUTHK; T.accts = accts;
    const who = () => { const s = T.ls.get(L.AUTHK); if (!s) throw Object.assign(new Error('Signed out'), { code: 'revoked' }); return s; };
    const db = {
      rows: Object.fromEntries(['push', 'pull', 'digest', 'list', 'guarded'].map(k => [k, async (...a) => (k === 'guarded' && T.unguarded ? false : T.blank && T.blank.kind === k && T.blank.n-- > 0 ? T.blank.as : raws[who()].rows[k](...a))])),
      doc: p => ({ get: async () => raws[who()].doc(p).get(), setIf: async (d, s) => raws[who()].doc(p).setIf(d, s) }),
      collection: p => ({ get: async () => raws[who()].collection(p).get(), remove: async only => raws[who()].collection(p).remove(only) })
    };
    T.window.ironlogCloud = async () => { const s = T.ls.get(L.AUTHK); return s ? { db, userId: s } : null; };
    return T;
  }
  async signIn(P, id = 'u') { await this.until(P, L.signIn(P, id)); await this.round(P); }
  async signOut(P, remove) { await this.until(P, L.signOut(P, remove)); }
  /** `n` syncs of each phone, a minute apart. */
  async round(...a) { const n = typeof a[a.length - 1] === 'number' ? a.pop() : 2; for (let i = 0; i < n; i++) for (const P of a) { this.clock.t += 61000; await this.until(P, P.tick()); await this.until(P, P.sync()); } }
  /** The phone's page closed and opened again on what its storage holds, by the build at `dir`; `off`: with no signal. */
  async reopen(P, dir = P.dir, off = false) { await this.until(P, P.settle()); return this.opened(P, dir, off); }
  /** The phone's page killed as it stands, and opened again. */
  async opened(P, dir = P.dir, off = false) {
    P.frozen = new Promise(() => {}); // the page that was: it does nothing more
    const Q = await this.phone(P.name, P.accts, { ls: P.ls, dir });
    Q.off = off;
    if (Q.ls.get(L.AUTHK)) { Q.starting = Q.E.cloudInit(); await this.until(Q, Q.starting); }
    return Q;
  }
  /** The account on its rows: at once on this build, by the switch of the build before on an older one. */
  async onRows(P) { await this.until(P, P.settle()); if (P.E.switchNow) { if (!P.E.rowsDecideHere() && !(await this.until(P, P.E.switchNow()))) { /* read below */ } await this.round(P); } this.bad(P.E.rowsDecideHere(), P.name + "'s account is not on its rows"); }
  /** Entry `hit` of the phone's database left as a torn write leaves it. */
  async damage(P, hit) {
    await this.until(P, P.settle());
    const db = P.E.kept.db;
    const ids = await new Promise(res => { const q = db.transaction('docs').objectStore('docs').getAllKeys(); q.onsuccess = () => res(q.result); });
    const k = ids.find(x => (typeof hit === 'string' ? x === hit : hit.test(x)));
    if (k === undefined) throw new Error('no such entry: ' + hit + ' in ' + ids.join(' '));
    await new Promise(res => { const tx = db.transaction('docs', 'readwrite'); tx.objectStore('docs').put({ t: '{"sessions":[{"id"', n: 5, b: '' }, k); tx.oncomplete = res; });
    return k;
  }
}
const sess = P => list(P.state().sessions.map(s => s.id));
const bodyw = P => list(P.state().bodyweights.map(b => b.id + ':' + b.kg));
const trash = P => list(P.state().trash.map(t => t.id));
const layoutOf = async C => { const r = (await C.rows()).find(x => x.kind === 'meta' && x.id === 'layout'); return r ? JSON.parse(r.body) : null; };
const acctSess = async C => list((await C.rows()).filter(r => r.kind === 'session' && live(r)).map(r => r.id));
/** What a lifter sees of a log, as text: every list, Recently deleted, the open workout and the settings. */
const seen = P => { const S = P.state(), by = a => [...a].sort((x, y) => (x.id < y.id ? -1 : 1)); return P.E.canon({ s: by(S.sessions), c: by(S.cardio), b: by(S.bodyweights), m: by(S.measurements || []), e: by(S.exercises), r: S.routines, t: by(S.trash).map(x => ({ id: x.id, kind: x.kind, data: x.data })), d: S.draft || null, u: S.settings.userName, u2: S.settings.restSec }); };
const mk = L.mkSession;
const seedOf = (ids, extra) => S => { for (const [id, d] of ids) S.sessions.push(mk(id, d)); S.settings.onboarded = true; S.settings.userName = 'made up'; if (extra) extra(S); };
const DAYS = [['s1', '2026-11-16'], ['s2', '2026-11-03'], ['s3', '2026-10-27'], ['s4', '2026-10-20']];
const weigh = S => { S.bodyweights.push({ id: 'b1', date: '2026-11-01', kg: 80, demo: false }, { id: 'b2', date: '2026-11-08', kg: 99, demo: false }); };
const PHOTO = 'data:image/jpeg;base64,' + 'QUJD'.repeat(40);
const openWorkout = id => ({ id, date: '2026-12-08', dayIdx: 0, dayName: 'Day 1', startedAt: 1, ex: [{ exId: 'bench', sets: [{ w: 60, r: 8, rir: 2, done: true }, { w: 60, r: 8, rir: 2, done: false }] }] });
/** An account saved in documents alone, by a phone on 2.76 (`before`: on 2.95.9, its rows copied beside them): the account, that phone, and what it shows. */
async function inDocs(W, { before = false, seed = seedOf(DAYS, S => { weigh(S); S.cardio.push({ id: 'c1', date: '2026-11-05', kind: 'run', min: 20 }); }), work = true } = {}) {
  const C = W.account();
  const P = await W.phone('P', { u: C }, { seed, dir: srcOf(before ? BEFORE : DOCS_ONLY) });
  await W.signIn(P);
  if (work) {
    P.E.act(() => { const S = P.state(), s = S.sessions.find(x => x.id === 's4'); P.E.toTrash('session', s); S.sessions = S.sessions.filter(x => x !== s); });
    P.edit(S => { S.draft = P.E.normalize({ draft: openWorkout('w1') }).draft; });
    await W.round(P);
  }
  return { C, P, was: seen(P) };
}
/** The documents of an account, as text. */
const docsText = C => JSON.stringify([...C.store.entries()].filter(([k]) => k.startsWith('data/users/')).sort());

/* ---------- the cases ---------- */

const CASES = {
  /* ----- one way of saving ----- */
  async 'a new account starts on its rows, and no document is written'(W) {
    const C = W.account();
    const P = await W.phone('P', { u: C }, { seed: seedOf(DAYS, weigh) });
    await W.signIn(P);
    W.bad(P.E.rowsDecideHere(), 'the rows do not decide');
    W.bad(C.writes.length === 0, 'documents written', C.writes.length);
    W.bad((await acctSess(C)) === sess(P), 'the account holds', await acctSess(C));
    const Q = await W.phone('Q', { u: C }); await W.signIn(Q);
    W.bad(seen(Q) === seen(P), 'the second phone shows another log', sess(Q));
  },
  async 'a new account takes the phone\'s log as it is: the settings of a lifter who has logged nothing yet too'(W) {
    const LOGS = {
      'set up, nothing logged': () => {},
      'set up, a routine of their own': S => { S.routines.push({ ...S.routines[0], id: 'r9', name: 'My Own Plan' }); S.activeRoutineId = 'r9'; },
      'set up, one weigh-in': S => { S.bodyweights.push({ id: 'b1', date: '2026-12-01', kg: 80, demo: false }); },
      'set up, one workout': S => { S.sessions.push(mk('s1', '2026-11-16')); },
      'set up, a workout open': S => { S.draft = openWorkout('w1'); }
    };
    const set = X => { const S = X.state(); return X.E.canon({ s: S.settings, r: S.routines, a: S.activeRoutineId, b: S.bodyweights, n: S.sessions.map(x => x.id), d: S.draft ? S.draft.id : null }); };
    for (const how in LOGS) {
      const C = W.account();
      const P = await W.phone('P', { u: C }, { seed: S => { Object.assign(S.settings, { onboarded: true, userName: 'made up', unit: 'kg', theme: 'light', profile: { goal: 'strength' } }); LOGS[how](S); } });
      const was = set(P);
      await W.signIn(P); W.bad(set(P) === was, how + ': signing in changed the log', set(P).slice(0, 300));
      const P2 = await W.reopen(P); await W.round(P2); W.bad(set(P2) === was, how + ': opened again, it changed', set(P2).slice(0, 300));
      const Q = await W.phone('Q', { u: C }); await W.signIn(Q); await W.round(Q, P2);
      W.bad(set(Q) === was && set(P2) === was, how + ': another phone shows', set(Q).slice(0, 300));
    }
  },
  async 'two phones, each with a log, start one new account at the same moment'(W) {
    const C = W.account();
    const P = await W.phone('P', { u: C }, { seed: seedOf([['p1', '2026-11-16']]) }), Q = await W.phone('Q', { u: C }, { seed: seedOf([['q1', '2026-11-10']]) });
    // Q signs in inside P's first request for how the account is saved, so both read an empty account.
    let inside = null;
    P.hook = async (kind, when) => { if (kind === 'rows-push' && when === 'before' && !inside) { P.hook = null; inside = L.signIn(Q, 'u'); await W.until(Q, inside); await W.until(Q, Q.settle()); } };
    await W.until(P, L.signIn(P, 'u')); await W.round(P, Q, 3);
    W.bad(sess(P) === 'p1,q1' && sess(Q) === 'p1,q1', 'the two logs did not join', [sess(P), sess(Q)]);
    W.bad((await acctSess(C)) === 'p1,q1', 'the account holds', await acctSess(C));
    W.bad(C.writes.length === 0, 'documents written', C.writes.length);
  },
  async 'no answer to the first questions: nothing is written, and the account opens when it answers'(W) {
    const C = W.account();
    const P = await W.phone('P', { u: C }, { seed: seedOf(DAYS) }); await W.signIn(P); await W.onRows(P);
    for (const kind of ['rows-pull', '*']) for (const when of ['before', 'after']) {
      const Q = await W.phone('Q', { u: C }, { seed: seedOf([['q-' + (kind === '*' ? 'any' : 'pull') + when, '2026-12-01']]) });
      const rowsWere = (await C.rows()).length, docsWere = docsText(C);
      Q.drop = { kind, when, n: 3 };
      await W.until(Q, L.signIn(Q, 'u')); await W.until(Q, Q.settle());
      W.bad(docsText(C) === docsWere, `${kind} ${when}: documents written`);
      if (Q.drop.n > 0) W.bad((await C.rows()).length === rowsWere, `${kind} ${when}: rows written`);
      W.bad(/q-/.test(sess(Q)), `${kind} ${when}: the phone's own log is gone`);
      W.bad(Q.E.cloud.status !== 'synced' && Q.E.cloud.status !== 'paused', `${kind} ${when}: says`, Q.E.cloud.status);
      await W.round(Q, 3);
      W.bad(sess(Q).includes('s1') && /q-/.test(sess(Q)) && Q.E.cloud.status === 'synced', `${kind} ${when}: not in step afterwards`, [sess(Q), Q.E.cloud.status]);
    }
    W.bad(C.writes.filter(w => w.who === 'Q').length === 0, 'Q wrote documents');
  },
  async 'an answer that says nothing (a table the server could not find just then) is no answer: nothing is saved another way, and the next sync goes on'(W) {
    for (const moved of [true, false]) for (const as of [null, {}, 'not found']) for (const kind of ['pull', 'push', 'digest']) {
      const how = `${moved ? 'moved from documents' : 'begun on rows'}, ${kind} answered ${JSON.stringify(as)}`;
      const C = moved ? (await inDocs(W, { work: false })).C : W.account();
      const P = await W.phone('P', { u: C }, { seed: moved ? undefined : seedOf(DAYS, weigh) });
      if (kind !== 'digest') P.blank = { kind, n: 1, as };
      await W.until(P, L.signIn(P, 'u')); await W.until(P, P.settle());
      if (kind !== 'digest') W.bad(P.E.cloud.status !== 'synced' && P.blank.n < 1, how + ', at the first sign-in: says', [P.E.cloud.status, P.blank.n]);
      const docs = docsText(C);
      await W.round(P);
      const Q = await W.phone('Q', { u: C }); await W.signIn(Q);
      P.edit(S => { S.sessions = S.sessions.filter(x => x.id !== 's2'); }); await W.round(P, Q);
      W.bad(sess(P) === 's1,s3,s4' && sess(Q) === 's1,s3,s4', how + ': the phones did not start in step', [sess(P), sess(Q)]);
      // The daily check asks once a day: the day after, it is due again.
      if (kind === 'digest') W.clock.t += 864e5;
      P.blank = { kind, n: 1, as };
      P.edit(S => { S.sessions.push(mk('s9', '2026-12-08')); }); await W.until(P, P.tick()); await W.until(P, P.sync());
      W.bad(P.blank.n < 1, how + ': the request was never made (the case tests nothing)');
      W.bad(sess(P) === 's1,s3,s4,s9', how + ': the phone shows', sess(P));
      await W.round(P, Q, 3);
      for (const X of [P, Q]) W.bad(sess(X) === 's1,s3,s4,s9' && X.E.cloud.status === 'synced', `${how}: afterwards ${X.name} shows`, [sess(X), X.E.cloud.status]);
      W.bad(docsText(C) === docs, how + ': documents written');
    }
  },
  async 'an account in documents is moved whole, and its documents stay as they were'(W) {
    for (const before of [false, true]) {
      const { C, P, was } = await inDocs(W, { before }), how = before ? 'copied beside' : 'documents alone';
      const docs = docsText(C);
      const N = await W.reopen(P, HERE); await W.round(N);
      W.bad((await layoutOf(C))?.decides === 'rows', how + ': the rows do not decide');
      W.bad(seen(N) === was, how + ': the phone that updated shows another log', [sess(N), trash(N), bodyw(N)]);
      const Q = await W.phone('Q', { u: C }); await W.signIn(Q);
      W.bad(seen(Q) === was, how + ': a new phone shows another log', [sess(Q), trash(Q), bodyw(Q), !!Q.state().draft]);
      W.bad(docsText(C) === docs, how + ': the documents changed');
      W.bad(!N.errors().length && !Q.errors().length, how + ': errors', [...N.errors(), ...Q.errors()]);
    }
  },
  async 'the profile photo moves with the account'(W) {
    const { C, P } = await inDocs(W, { before: true, work: false });
    P.localStorage.setItem(P.E.KEY + '.photo', PHOTO);
    P.localStorage.setItem(P.E.KEY + '.photoSync', JSON.stringify({ uid: 'u', et: W.clock.t, up: true }));
    await W.until(P, P.E.photoFlush()); await W.round(P);
    W.bad([...C.store.keys()].some(k => /photo/.test(k)), 'the photo is not in the documents (the case tests nothing)');
    const Q = await W.phone('Q', { u: C }); await W.signIn(Q);
    W.bad(Q.localStorage.getItem(Q.E.KEY + '.photo') === PHOTO, 'the new phone has no photo');
    W.bad(Q.E.rowsDecideHere(), 'the account was not moved');
  },
  async 'a photo picked or removed while signed in is in the account at once, with nothing else changed'(W) {
    const C = W.account();
    const P = await W.phone('P', { u: C }, { seed: seedOf(DAYS) });
    await W.signIn(P); await W.onRows(P); await W.round(P);
    const held = async () => { const r = (await C.rows()).find(x => x.kind === 'photo'); return r ? JSON.parse(r.body) : undefined; };
    // As a photo picked in the app is kept and sent (photo.ts photoSet, actsapp.ts): the copy, its note, then the send alone.
    const pick = async url => {
      W.clock.t += 60000;
      if (url) P.localStorage.setItem(P.E.KEY + '.photo', url); else P.localStorage.removeItem(P.E.KEY + '.photo');
      P.localStorage.setItem(P.E.KEY + '.photoSync', JSON.stringify({ uid: 'u', et: W.clock.t, up: true }));
      await W.until(P, P.E.cq(P.E.photoFlush));
    };
    await pick(PHOTO);
    W.bad((await held()) === PHOTO, 'the account has no photo', typeof (await held()));
    W.bad(!P.E.photoPending(), 'the phone still holds it as not sent');
    await pick(null);
    W.bad((await held()) === null, 'the photo removed is still in the account');
    W.bad(!C.writes.some(w => /photo/.test(JSON.stringify(w))), 'the photo was written as a document');
  },
  async 'a photo that reached the account with its answer lost is known to be there once the phone reads it, and Sign Out goes through'(W) {
    for (const closed of [false, true]) {
      const C = W.account(), how = closed ? 'the app closed before the answer' : 'the signal lost before the answer';
      let P = await W.phone('P', { u: C }, { seed: seedOf(DAYS) });
      await W.signIn(P); await W.onRows(P); await W.round(P);
      W.clock.t += 60000;
      P.localStorage.setItem(P.E.KEY + '.photo', PHOTO);
      P.localStorage.setItem(P.E.KEY + '.photoSync', JSON.stringify({ uid: 'u', et: W.clock.t, up: true }));
      P.edit(S => { S.sessions.push(mk('s8', '2026-12-07')); });
      P.drop = { kind: 'rows-push', when: 'after', n: 1 };
      await W.until(P, P.flush());
      W.bad(P.drop.n < 1, how + ': no answer was lost (the case tests nothing)');
      W.bad((await C.rows()).some(r => r.kind === 'photo' && JSON.parse(r.body) === PHOTO), how + ': the photo is not in the account (the case tests nothing)');
      if (closed) P = await W.opened(P);
      await W.round(P, 3);
      W.bad(P.E.cloud.status === 'synced' && !P.E.photoPending() && !P.E.hasUnsent(), how + ': the phone still says something is to be sent', [P.E.cloud.status, P.E.photoPending()]);
      await W.signOut(P, true);
      W.bad(sess(P) === '', how + ': Sign Out kept the log on the phone as not in the account', sess(P));
    }
  },
  async 'the move cut at any request, the app closed there, ends whole at the next opening'(W) {
    let cuts = 0;
    for (const before of [false, true]) for (const when of ['before', 'after']) for (let k = 1; k < 40; k++) {
      const { C, P, was } = await inDocs(W, { before, seed: seedOf(DAYS, weigh) });
      const docs = docsText(C), at = `${before ? 'copied beside' : 'documents alone'}, request ${k} cut ${when}`;
      await W.until(P, P.settle()); P.frozen = new Promise(() => {});
      const N = await W.phone('P', P.accts, { ls: P.ls });
      let n = 0, cut = false;
      N.hook = async (kind, w) => { if (w === when && ++n === k) cut = true; if (cut) throw Object.assign(new Error('offline'), { code: 'unavailable' }); };
      N.starting = N.E.cloudInit(); await W.until(N, N.starting); await W.until(N, N.settle());
      if (!cut) break;
      cuts++;
      W.bad(docsText(C) === docs, at + ': the documents changed');
      W.bad(seen(N) === was, at + ': the phone lost something');
      const M = await W.opened(N); await W.round(M, 3);
      W.bad(M.E.rowsDecideHere() && M.E.cloud.status === 'synced', at + ': not moved at the next opening', [M.E.cloud.status, M.errors().slice(-2)]);
      W.bad(seen(M) === was, at + ': the phone shows another log', sess(M));
      const Q = await W.phone('Q', { u: C }); await W.signIn(Q);
      W.bad(seen(Q) === was, at + ': a new phone shows another log', [sess(Q), trash(Q), bodyw(Q)]);
      if (W.out.length) return;
    }
    W.bad(cuts > 12, 'the move was cut only', String(cuts));
  },
  async 'two phones move one account at the same moment'(W) {
    const { C, P, was } = await inDocs(W);
    const Q = await W.phone('Q', { u: C }); // a new phone, signing in inside each of the other's writes in turn
    const N = await W.phone('P', P.accts, { ls: P.ls }); P.frozen = new Promise(() => {});
    let done = false;
    N.hook = async (kind, when) => { if (kind === 'rows-push' && when === 'before' && !done) { done = true; await W.until(Q, L.signIn(Q, 'u')); await W.until(Q, Q.settle()); } };
    N.starting = N.E.cloudInit(); await W.until(N, N.starting); await W.round(N, Q, 3);
    W.bad(done, 'the second phone never came in between');
    W.bad(seen(N) === was && seen(Q) === was, 'the phones show another log', [sess(N), sess(Q)]);
    W.bad((await layoutOf(C))?.decides === 'rows', 'the rows do not decide');
  },
  async 'a document that cannot be read: nothing is moved, the phone keeps its log and says so'(W) {
    for (const [how, spoil] of [['not JSON', d => { d.json = '{"sessions":[{"id"'; }], ['no text', d => { delete d.json; }]]) {
      const { C, P, was } = await inDocs(W);
      const key = [...C.store.keys()].find(k => /\/s-/.test(k)), good = C.store.get(key);
      const d = JSON.parse(good); spoil(d); C.store.set(key, JSON.stringify(d));
      const docs = docsText(C);
      const N = await W.reopen(P, HERE); await W.round(N);
      W.bad((await layoutOf(C))?.decides !== 'rows', how + ': the account was moved without it');
      W.bad(docsText(C) === docs, how + ': the documents changed');
      W.bad(seen(N) === was, how + ': the phone lost something', sess(N));
      W.bad(/can't be read/.test(String(N.E.cloud.err || '')), how + ': the phone says', [N.E.cloud.status, N.E.cloud.err]);
      C.store.set(key, good); await W.round(N, 3);
      W.bad((await layoutOf(C))?.decides === 'rows' && seen(N) === was, how + ': not moved once it reads', N.E.cloud.status);
    }
  },
  async 'an account the server would still let old phones write in documents is not moved until it refuses them'(W) {
    const { C, P, was } = await inDocs(W), docs = docsText(C);
    const N = await W.phone('N', { u: C }); N.unguarded = true; await W.signIn(N); await W.round(N);
    W.bad(!(await layoutOf(C)) && (await C.rows()).length === 0 && docsText(C) === docs, 'the account was changed', (await C.rows()).length);
    W.bad(sess(N) === '' && N.E.cloud.status !== 'synced', 'the phone says it is saved', [sess(N), N.E.cloud.status]);
    N.unguarded = false; await W.round(N, 3);
    W.bad((await layoutOf(C))?.decides === 'rows' && seen(N) === was, 'not moved once it is guarded', [N.E.cloud.status, sess(N)]);
  },
  async 'three years of training are moved whole, in writes of 200 rows at most'(W) {
    const day = n => new Date(Date.UTC(2023, 11, 1) + n * 86400000).toISOString().slice(0, 10), log = [];
    for (let i = 0; i < 624; i++) log.push(['y' + i, day(Math.floor(i * 1.75))]);
    const { C, P, was } = await inDocs(W, { work: false, seed: seedOf(log, S => { for (let i = 0; i < 1000; i++) S.bodyweights.push({ id: 'w' + i, date: day(i), kg: 78 + (i % 40) / 10, demo: false }); for (let i = 0; i < 150; i++) S.cardio.push({ id: 'c' + i, date: day(i * 7), kind: 'run', min: 20 + (i % 30), when: 'solo', demo: false }); }) });
    await W.round(P); const docs = docsText(C), at = C.calls.length;
    const N = await W.reopen(P, HERE); await W.round(N);
    const push = C.calls.slice(at).filter(c => c.name === 'push');
    W.bad((await layoutOf(C))?.decides === 'rows' && N.state().sessions.length === 624 && seen(N) === was && docsText(C) === docs, 'the account after the move', [N.E.cloud.status, N.state().sessions.length]);
    W.bad(push.length > 8 && push.length <= 16 && push.every(c => c.n <= 200), 'the writes', push.map(c => c.n));
    W.bad(C.calls.length - at <= 40, 'requests in all', C.calls.length - at);
  },
  async 'a row the account did not take is found before the account is moved'(W) {
    const { C, P, was } = await inDocs(W);
    await W.until(P, P.settle()); P.frozen = new Promise(() => {});
    // One row of the first write lost on the way, as no server should: the write answered, the row not there.
    const dbFor = C.dbFor; let lost = 0;
    C.dbFor = (who, net) => { const db = dbFor(who, net), push = db.rows.push; return { ...db, rows: { ...db.rows, push: (rows, top) => push(!lost && rows.some(r => r.kind === 'session') ? (lost++, rows.filter(r => r !== rows.find(x => x.kind === 'session'))) : rows, top) } }; };
    const N = await W.phone('P', P.accts, { ls: P.ls });
    N.starting = N.E.cloudInit(); await W.until(N, N.starting); await W.until(N, N.settle());
    W.bad(lost === 1, 'no row was lost (the case tests nothing)');
    W.bad((await layoutOf(C))?.decides !== 'rows', 'the account was moved without it');
    await W.round(N, 3); const Q = await W.phone('Q', { u: C }); await W.signIn(Q);
    W.bad((await layoutOf(C))?.decides === 'rows' && seen(Q) === was && seen(N) === was, 'not whole after the next syncs', [sess(N), sess(Q)]);
  },
  async 'weigh-ins an old build kept in the core document are moved with it'(W) {
    const { C, P } = await inDocs(W, { work: false });
    const key = [...C.store.keys()].find(k => /\/core$/.test(k)), d = JSON.parse(C.store.get(key)), core = JSON.parse(d.json);
    core.bodyweights = [{ id: 'old1', date: '2025-03-01', kg: 77 }]; d.json = JSON.stringify(core); C.store.set(key, JSON.stringify(d));
    P.frozen = new Promise(() => {});
    const Q = await W.phone('Q', { u: C }); await W.signIn(Q);
    W.bad(bodyw(Q) === 'b1:80,b2:99,old1:77', 'a new phone shows', bodyw(Q));
    W.bad((await layoutOf(C))?.decides === 'rows', 'the account was not moved');
  },
  async 'a record deleted from the documents since its row was copied stays deleted'(W) {
    const { C, P } = await inDocs(W, { before: true, work: false });
    // An older phone that knows no rows deletes them: the documents say so, the rows do not.
    const O = await W.phone('O', { u: C }, { dir: srcOf(DOCS_ONLY) }); await W.signIn(O);
    O.edit(S => { S.sessions = S.sessions.filter(s => s.id !== 's3'); S.bodyweights = S.bodyweights.filter(b => b.id !== 'b1'); }); await W.round(O, 1);
    W.bad((await acctSess(C)).includes('s3'), 'the rows no longer hold it (the case tests nothing)');
    P.frozen = new Promise(() => {});
    const Q = await W.phone('Q', { u: C }); await W.signIn(Q);
    W.bad(sess(Q) === 's1,s2,s4' && bodyw(Q) === 'b2:99', 'a new phone shows', [sess(Q), bodyw(Q)]);
  },
  async 'a phone that was away during the move keeps what it did, and brings nothing deleted back'(W) {
    // `first`: O comes online on its old build before it updates; else it updates first.
    for (const first of [false, true]) {
      const { C, P } = await inDocs(W, { work: false });
      const O = await W.phone('O', { u: C }, { dir: srcOf(DOCS_ONLY) }); await W.signIn(O);
      // O goes offline and works; P deletes for good, then updates and moves the account; O updates and comes back.
      O.off = true;
      O.edit(S => { S.sessions.push(mk('o1', '2026-12-07')); S.sessions.find(s => s.id === 's1').notes = 'typed on O'; S.sessions = S.sessions.filter(s => s.id !== 's2'); S.draft = O.E.normalize({ draft: openWorkout('w9') }).draft; });
      P.edit(S => { S.sessions = S.sessions.filter(s => s.id !== 's3'); S.bodyweights = S.bodyweights.filter(b => b.id !== 'b1'); S.sessions.push(mk('p9', '2026-12-06')); }); await W.round(P, 1);
      const N = await W.reopen(P, HERE); await W.round(N);
      W.bad(N.E.rowsDecideHere(), 'the account was not moved');
      // On its old build O takes p9 in from the documents, which no longer take its writes. N then deletes p9, and O updates.
      O.off = false;
      if (first) { await W.until(O, O.tick()); await W.round(O, 2); }
      if (first) W.bad(sess(O).includes('p9'), 'O never read the documents (the case tests nothing of p9)', sess(O));
      N.edit(S => { S.sessions = S.sessions.filter(s => s.id !== 'p9'); }); await W.round(N);
      const O2 = await W.reopen(O, HERE); await W.round(O2, N, 3);
      for (const X of [O2, N]) {
        W.bad(!sess(X).includes('s3') && !sess(X).includes('p9') && !bodyw(X).includes('b1'), X.name + ' shows what was deleted for good', [sess(X), bodyw(X)]);
        W.bad(sess(X).includes('o1') && X.state().sessions.find(s => s.id === 's1').notes === 'typed on O', X.name + ' lacks what was done on O', sess(X));
        W.bad(!!X.state().draft && X.state().draft.id === 'w9', X.name + ' has not the open workout');
      }
      W.bad(sess(O2) === sess(N), 'the phones differ', [sess(O2), sess(N)]);
      if (W.out.length) return;
    }
  },
  async 'a phone still on the build before reads and writes the moved account'(W) {
    const { C, P } = await inDocs(W, { before: true });
    const O = await W.phone('O', { u: C }, { dir: srcOf(BEFORE) }); await W.signIn(O);
    const N = await W.reopen(P, HERE); await W.round(N);
    W.bad(N.E.rowsDecideHere(), 'the account was not moved');
    N.edit(S => { S.sessions.push(mk('n1', '2026-12-08')); }); await W.round(N, O, 2);
    O.edit(S => { S.sessions.push(mk('o1', '2026-12-08')); S.sessions = S.sessions.filter(s => s.id !== 's3'); }); await W.round(O, N, 2);
    W.bad(sess(O) === sess(N) && sess(N) === 'n1,o1,s1,s2', 'the phones show', [sess(O), sess(N)]);
    W.bad(O.E.cloud.status === 'synced', 'the older phone says', O.E.cloud.status);
  },
  async 'an account the build before switched back is moved again, with what was done on both phones'(W) {
    const C = W.account();
    const O = await W.phone('O', { u: C }, { seed: seedOf(DAYS, weigh), dir: srcOf(BEFORE) }); await W.signIn(O);
    if (!O.E.rowsDecideHere() && !(await W.until(O, O.E.switchNow()))) { /* read by the next line */ }
    await W.round(O); W.bad(O.E.rowsDecideHere(), 'the account was not on its rows');
    const N = await W.phone('N', { u: C }); await W.signIn(N);
    N.edit(S => { S.sessions = S.sessions.filter(s => s.id !== 's4'); }); await W.round(N, O);
    let back = null; await W.until(O, (async () => { back = await O.E.switchBack(); })());
    W.bad(back === 'done', 'the older phone did not switch back (the case tests nothing)', String(back));
    N.off = true; N.edit(S => { S.sessions.push(mk('n1', '2026-12-08')); }); N.off = false;
    O.edit(S => { S.sessions.push(mk('o1', '2026-12-08')); S.bodyweights = S.bodyweights.filter(b => b.id !== 'b1'); });
    await W.round(O, N, 4);
    W.bad((await layoutOf(C))?.decides === 'rows', 'the account was not moved again');
    for (const X of [O, N]) W.bad(sess(X) === 'n1,o1,s1,s2,s3' && bodyw(X) === 'b2:99', X.name + ' shows', [sess(X), bodyw(X), X.E.cloud.status]);
  },
  async 'a document an older phone saves in the middle of the move reaches the rows'(W) {
    // After each request of the move in turn: the account's documents may still be written until the last one.
    let tried = 0;
    for (let k = 1; k < 20; k++) {
      const { C, P } = await inDocs(W, { work: false });
      const O = await W.phone('O', { u: C }, { dir: srcOf(DOCS_ONLY) }); await W.signIn(O);
      await W.until(P, P.settle()); P.frozen = new Promise(() => {});
      const N = await W.phone('P', P.accts, { ls: P.ls });
      let n = 0, done = false;
      N.hook = async (kind, when) => { if (when !== 'after' || ++n !== k) return; N.hook = null; if ((await layoutOf(C))?.decides === 'rows') return; done = true; N.hook = null; O.edit(S => { S.sessions.find(s => s.id === 's1').notes = 'typed on O'; S.sessions = S.sessions.filter(s => s.id !== 's3'); S.sessions.push(mk('o1', '2026-12-08')); S.draft = O.E.normalize({ draft: openWorkout('w1') }).draft; }); await W.until(O, O.flush()); };
      N.starting = N.E.cloudInit(); await W.until(N, N.starting); await W.until(N, N.settle());
      if (!done) break;
      tried++;
      await W.round(N, 2);
      W.bad(!!N.state().draft && N.state().draft.id === 'w1', `after request ${k}: the workout begun on O did not reach N before O updated`);
      const O2 = await W.reopen(O, HERE); await W.round(O2, N, 3);
      for (const X of [N, O2]) W.bad(sess(X) === 'o1,s1,s2,s4' && X.state().sessions.find(s => s.id === 's1').notes === 'typed on O', `after request ${k}: ${X.name} shows`, [sess(X), X.E.cloud.status]);
      W.bad(!!N.state().draft && N.state().draft.id === 'w1', `after request ${k}: the workout begun on O is not open on ${N.name}`);
      if (W.out.length) return;
    }
    W.bad(tried > 4, 'the move was met only', String(tried));
  },
  async 'a workout an older phone moves to another half-month in the middle of the move keeps its new day'(W) {
    /* Two documents are written for it, one after the other, and the account is moved between them: the documents hold the
       workout twice, on its old day and its new one, whichever is listed first. */
    for (const [id, to] of [['s1', '2026-11-03'], ['s2', '2026-11-20']]) for (const reversed of [false, true]) {
      const { C, P } = await inDocs(W, { before: true, work: false });
      const O = await W.phone('O', { u: C }, { dir: srcOf(BEFORE) }); await W.signIn(O);
      const N = await W.phone('N', { u: C }); P.frozen = new Promise(() => {});
      if (reversed) { const db = N.window.ironlogCloud; N.window.ironlogCloud = async () => { const c = await db(); return c && { ...c, db: { ...c.db, collection: q => ({ get: async () => ({ docs: [...(await c.db.collection(q).get()).docs].reverse() }) }) } }; }; }
      let between = false;
      O.hook = async (kind, when) => { if (kind !== 'set' || when !== 'after' || between) return; between = true; O.hook = null; await L.signIn(N, 'u'); await N.settle(); };
      O.edit(S => { S.sessions.find(s => s.id === id).date = to; }); await W.until(O, O.flush());
      const tag = `${id} to ${to}${reversed ? ', listed the other way' : ''}: `;
      W.bad(between && N.E.rowsDecideHere(), tag + 'the account was not moved between the two writes');
      await W.round(O, N, 3);
      const O2 = await W.reopen(O, HERE); await W.round(O2, N, 3);
      const row = (await C.rows()).find(r => r.kind === 'session' && r.id === id);
      const days = [O2, N].map(X => X.state().sessions.filter(s => s.id === id).map(s => s.date).join('+'));
      W.bad(days.every(d => d === to) && JSON.parse(row.body).date === to, tag + 'its day on each phone and in the account', [...days, row && JSON.parse(row.body).date]);
    }
  },
  async 'a workout only put back on a phone that was away never beats the other phone\'s edit of it'(W) {
    /* On 2.95.9: s3 deleted, and C goes offline. N moves the account, puts s3 back and edits it. C, still offline, puts
       s3 back too, then updates. */
    const { C: A, P } = await inDocs(W, { before: true, work: false });
    const back = X => X.E.act(() => { const S = X.state(), t = S.trash.find(x => x.id === 's3'); X.E.setState(X.E.normalize({ ...S, trash: S.trash.filter(x => x !== t), sessions: [...S.sessions, t.data] })); });
    P.E.act(() => { const S = P.state(), s = S.sessions.find(x => x.id === 's3'); P.E.toTrash('session', s); S.sessions = S.sessions.filter(x => x !== s); }); await W.round(P);
    const C = await W.phone('C', { u: A }, { dir: srcOf(BEFORE) }); await W.signIn(C); await W.round(C, P);
    W.bad(trash(C) === 's3', 'C does not hold s3 in Recently deleted', trash(C)); C.off = true;
    const N = await W.reopen(P, HERE); await W.round(N); back(N);
    N.edit(S => { S.sessions.find(s => s.id === 's3').notes = 'edited on N'; }); await W.round(N);
    back(C); await W.until(C, C.settle());
    const C2 = await W.reopen(C, HERE); C2.off = false; await W.round(C2, N, 3);
    for (const X of [N, C2]) { const s = X.state().sessions.find(q => q.id === 's3'); W.bad(!!s && s.notes === 'edited on N', `s3 on ${X.name}`, s ? s.notes : trash(X)); }
  },
  async 'an account already on its rows, at an earlier build\'s level, opens with its whole log and takes this build\'s level, on a phone whose clock runs an hour behind too'(W) {
    for (const skew of [0, -36e5]) {
      const how = skew ? 'its clock an hour behind' : 'its clock right', C = W.account();
      const P = await W.phone('P', { u: C }, { dir: srcOf(BEFORE), seed: seedOf(DAYS, weigh) }), O = await W.phone('O', { u: C }, { dir: srcOf(BEFORE) });
      await W.signIn(P); await W.onRows(P); await W.signIn(O); await W.round(P, O);
      P.edit(S => { S.draft = P.E.normalize({ draft: openWorkout('w1') }).draft; S.sessions = S.sessions.filter(s => s.id !== 's2'); }); await W.round(P, O);
      // The level the accounts in use stand at (2, from 2.82), as a write of that build's leaves it.
      const L0 = await layoutOf(C), row = (await C.rows()).find(r => r.kind === 'meta' && r.id === 'layout');
      await R.admin('set session_replication_role = replica');
      await R.admin(`update public.records set body = $2 where user_id = $1 and kind = 'meta' and id = 'layout'`, [R.uuidOf(C.name), JSON.stringify({ ...L0, level: 2 })]);
      await R.admin('set session_replication_role = origin');
      const was = seen(P), docs = docsText(C);
      await W.until(P, P.settle()); P.frozen = new Promise(() => {});
      const N = await W.phone('P', P.accts, { ls: P.ls, skew }); N.starting = N.E.cloudInit(); await W.until(N, N.starting); await W.round(N, O);
      const L1 = await layoutOf(C);
      W.bad(row && L1.level === 4 && L1.decides === 'rows' && L1.made === L0.made, how + ': the account stands at', L1);
      W.bad(seen(N) === was && seen(O) === was, how + ': the log is not as it was', [sess(N), sess(O)]);
      N.edit(S => { S.sessions.push(mk('s9', '2026-12-08')); S.draft = null; }); await W.round(N, O, 3);
      const Q = await W.phone('Q', { u: C }); await W.signIn(Q);
      for (const X of [N, O, Q]) W.bad(sess(X) === 's1,s3,s4,s9' && !X.state().draft && X.E.cloud.status === 'synced', `${how}: ${X.name} shows`, [sess(X), X.E.cloud.status]);
      W.bad(docsText(C) === docs, how + ': documents written');
    }
  },
  async 'Diagnostics counts the differences found since the account was moved, and says when there may be more'(W) {
    const { C, P } = await inDocs(W, { before: true, work: false });
    const N = await W.reopen(P, HERE); await W.round(N);
    const line = X => X.E.rowsDiag().line, day = async X => { W.clock.t += 864e5; await W.round(X, 3); };
    W.bad(/^Saving by rows since \w+ \d+, 0 differences$/.test(line(N)), 'after the move it says', line(N));
    // A row changed with no change numbered, a fault no phone can make: the day's check finds it.
    await R.admin('set session_replication_role = replica');
    await R.admin(`update public.records set dev = 'drift' where user_id = $1 and kind = 'session' and id = 's1'`, [R.uuidOf(C.name)]);
    await R.admin('set session_replication_role = origin');
    await day(N); W.bad(/, 1 difference$/.test(line(N)), 'after one fault it says', line(N));
    // One found before the move is listed and not counted; and only the newest twenty are kept, so more may have been found.
    const K = N.E.KEY + '.rownotes', put = async change => { const X = JSON.parse(N.ls.get(K)); change(X); N.ls.set(K, JSON.stringify(X)); return W.opened(N); };
    const N2 = await put(X => { X.find = [{ ...X.find[0], at: '2026-01-05T10:00:00.000Z' }, ...X.find]; X.chk.diffs++; });
    W.bad(/, 1 difference$/.test(line(N2)) && N2.E.rowsDiag().findings.length === 2, 'with one found before the move it says', [line(N2), N2.E.rowsDiag().findings.length]);
    const N3 = await put(X => { const last = X.find[X.find.length - 1]; X.find = Array.from({ length: 20 }, (_, i) => ({ ...last, why: last.why + ' ' + i })); X.chk.diffs += 20; });
    W.bad(/, 20 or more differences$/.test(line(N3)), 'with some dropped from the list it says', line(N3));
  },
  async 'rows with nothing that says how they are read are never written over'(W) {
    const C = W.account();
    const P = await W.phone('P', { u: C }, { seed: seedOf(DAYS) }); await W.signIn(P); await W.onRows(P); P.frozen = new Promise(() => {});
    await R.admin(`delete from public.records where user_id = $1 and kind = 'meta' and id = 'layout'`, [R.uuidOf(C.name)]);
    const were = JSON.stringify(await C.rows());
    const Q = await W.phone('Q', { u: C }, { seed: seedOf([['q1', '2026-12-01']]) }); await W.signIn(Q);
    W.bad(JSON.stringify(await C.rows()) === were && C.writes.filter(w => w.who === 'Q').length === 0, 'something was written over them');
    W.bad(sess(Q) === 'q1', 'the phone shows', sess(Q));
    W.bad(/This app can't read what's in your account\. Your log is safe on this phone\./.test(String(Q.E.cloud.err || '')), 'the phone says', [Q.E.cloud.status, Q.E.cloud.err]);
  },
  /* The database put back to an earlier day (a backup restored): the account is behind the phones. Neither may go on as
     if the account still held what they last read: what was done since is on the phones, and goes back from them. */
  async 'an account put back to an earlier day: what the phones did since is kept, and both go on hearing each other'(W) {
    for (const whole of [false, true]) {
      const tag = whole ? 'every row gone: ' : 'the rows of an earlier day: ';
      const C = W.account(), id = R.uuidOf(C.name);
      const A = await W.phone('A', { u: C }, { seed: seedOf(DAYS, weigh) }); await W.signIn(A); await W.onRows(A);
      const B = await W.phone('B', { u: C }); await W.signIn(B); await W.round(A, B);
      await R.admin(`create table public.earlier as select * from public.records where user_id = $1`, [id]);
      A.edit(S => { S.sessions.find(s => s.id === 's1').notes = 'typed since'; S.sessions.push(mk('n1', '2026-12-08')); }); await W.round(A, B);
      for (let i = 0; i < 6; i++) { B.edit(S => { S.sessions.find(s => s.id === 's2').notes = 'typed on B ' + i; }); await W.round(B, A, 1); }
      B.edit(S => { S.bodyweights.push({ id: 'b3', date: '2026-12-08', kg: 81, demo: false }); }); await W.round(B, A);
      await R.admin(`delete from public.records where user_id = $1`, [id]);
      const cols = 'user_id, kind, id, body, t, dev, a, gone_saw, gone_saw_dev, gone_good, gone_t, gone_dev, gone_day, gone_clash, seq';
      if (!whole) await R.admin(`insert into public.records (${cols}) select ${cols} from public.earlier`);
      await R.admin(`drop table public.earlier`);
      C.versions && C.versions.clear();
      await W.round(A, B);
      A.edit(S => { S.sessions.find(s => s.id === 's3').notes = 'typed after'; }); await W.round(A, B);
      B.edit(S => { S.sessions.push(mk('n2', '2026-12-08')); }); await W.round(B, A);
      const D = await W.phone('D', { u: C }); await W.signIn(D); await W.round(D);
      W.bad((await layoutOf(C))?.decides === 'rows' && seen(D) === seen(A), tag + 'a phone signed in afterwards does not show the log', [sess(D), D.E.cloud.status, D.E.cloud.err]);
      const notes = X => ['s1', 's2', 's3'].map(k => (X.state().sessions.find(s => s.id === k) || {}).notes).join('|');
      for (const X of [A, B]) W.bad(sess(X) === 'n1,n2,s1,s2,s3,s4' && notes(X) === 'typed since|typed on B 5|typed after' && bodyw(X) === 'b1:80,b2:99,b3:81', tag + X.name + ' shows', [sess(X), notes(X), bodyw(X), X.E.cloud.status, X.E.cloud.err]);
      W.bad((await acctSess(C)) === 'n1,n2,s1,s2,s3,s4', tag + 'the account holds', await acctSess(C));
      if (W.out.length) return;
    }
  },
  async 'a lifter given their data back from the nightly backup has it on every phone, and what came since stays'(W) {
    const NOTE = 'a tab\there, a \\ and\na line';
    const C = W.account(), P = await W.phone('P', { u: C }, { seed: seedOf(DAYS, S => { weigh(S); S.sessions[0].notes = NOTE; }) }), Q = await W.phone('Q', { u: C });
    await W.signIn(P); await W.onRows(P);
    P.edit(S => { S.sessions = S.sessions.filter(x => x.id !== 's4'); S.draft = P.E.normalize({ draft: openWorkout('w1') }).draft; });
    await W.signIn(Q); await W.round(P, Q);
    const uid = R.uuidOf(C.name), then = sess(P);
    // The night's copy, as pg_restore writes a table's rows.
    const PUT = { '\\': '\\\\', '\t': '\\t', '\n': '\\n', '\r': '\\r' };
    const field = v => (v === null ? '\\N' : String(v).replace(/[\\\t\n\r]/g, c => PUT[c]));
    const cols = ['user_id', 'kind', 'id', 'body', 't', 'dev', 'a', 'gone_saw', 'gone_saw_dev', 'gone_good'];
    const all = await R.admin(`select ${cols.join(', ')} from public.records`);
    const dump = ['SET x = 1;', `COPY public.records (${cols.join(', ')}) FROM stdin;`, ...all.map(r => cols.map(c => field(r[c])).join('\t')), '\\.', ''].join('\n');
    // Everything lost, for good; then a workout logged, and a record the account kept changed.
    P.edit(S => { S.sessions = []; S.bodyweights = S.bodyweights.filter(b => b.id !== 'b1'); S.trash = []; S.draft = null; }); await W.round(P, Q);
    P.edit(S => { S.sessions.push(mk('n1', '2026-12-08')); S.bodyweights[0].kg = 98; }); await W.round(P, Q);
    W.bad(sess(Q) === 'n1' && bodyw(Q) === 'b2:98', 'nothing was lost (the case tests nothing)', [sess(Q), bodyw(Q)]);
    const sql = restoreSql(dump, uid), first = (await R.admin(sql)).length, again = (await R.admin(sql)).length;
    W.bad(first === 4 && again === 0, 'the rows given back, and by a second run', [first, again]);
    await W.round(P, Q, 3); W.clock.t += 26 * 3600e3; await W.round(P, Q, 3);
    for (const X of [P, Q]) {
      W.bad(then === 's1,s2,s3' && sess(X) === 'n1,s1,s2,s3' && bodyw(X) === 'b1:80,b2:98' && !X.state().draft, X.name + ' shows', [then, sess(X), bodyw(X), !!X.state().draft]);
      W.bad((X.state().sessions.find(s => s.id === 's1') || {}).notes === NOTE, X.name + ' has the note as', (X.state().sessions.find(s => s.id === 's1') || {}).notes);
    }
    let said = ''; try { restoreSql(dump, R.uuidOf('nobody')); } catch (e) { said = e.message; }
    W.bad(/nothing of that account/.test(said), 'an account the backup does not hold', said);
  },
  async 'after a sync that failed and one that went through, the next failure waits the shortest time'(W) {
    const C = W.account();
    const P = await W.phone('P', { u: C }, { seed: seedOf(DAYS) }); await W.signIn(P); await W.onRows(P);
    for (let k = 0; k < 4; k++) {
      P.drop = { kind: '*', when: 'before', n: 1 }; P.edit(S => { S.sessions[0].notes = 'a' + k; }); await W.until(P, P.flush());
      const bad = P.E.cloud.retry; P.drop = null; P.edit(S => { S.sessions[0].notes = 'b' + k; }); await W.until(P, P.flush());
      W.bad(P.E.cloud.status === 'synced' && bad === 1 && P.E.cloud.retry === 0, `failure ${k + 1}: the wait is`, [bad, P.E.cloud.retry, P.E.cloud.status]);
    }
  },

  /* ----- a deletion is noted when it happens ----- */
  async 'a damaged entry of the phone\'s log comes back from the account, whichever it is'(W) {
    for (const hit of [/^s-/, /^b-/, 'core', 'draft']) {
      const C = W.account();
      const P = await W.phone('P', { u: C }, { seed: seedOf(DAYS, S => { weigh(S); S.cardio.push({ id: 'c1', date: '2026-11-05', kind: 'run', min: 20 }); S.routines[0].name = 'My Own Plan'; S.exercises.push({ ...S.exercises[0], id: 'mine1', name: 'My Own Lift' }); }) });
      await W.signIn(P); await W.onRows(P);
      P.edit(S => { S.draft = P.E.normalize({ draft: openWorkout('w1') }).draft; }); await W.round(P);
      const Q = await W.phone('Q', { u: C }); await W.signIn(Q);
      const was = seen(Q); W.bad(was === seen(P), hit + ': the phones were not in step');
      let k; try { k = await W.damage(P, hit); } catch (e) { W.bad(false, String(e.message)); continue; }
      const P2 = await W.reopen(P); await W.round(P2, Q, 3);
      W.bad(seen(P2) === was, `${k} damaged: the phone shows another log`, [sess(P2), bodyw(P2), trash(P2), P2.state().routines.map(r => r.name).join('/'), !!P2.state().draft]);
      W.bad(seen(Q) === was, `${k} damaged: the other phone lost`, [sess(Q), bodyw(Q), trash(Q), Q.state().routines.map(r => r.name).join('/'), !!Q.state().draft]);
    }
  },
  async 'a damaged entry with no account: everything else opens, and the entry is kept aside'(W) {
    for (const hit of [/^s-/, 'core']) {
      const P = await W.phone('P', {}, { seed: seedOf(DAYS, weigh) });
      const k = await W.damage(P, hit), P2 = await W.reopen(P);
      const left = P2.state().sessions.length;
      W.bad(k === 'core' ? sess(P2) === sess(P) && bodyw(P2) === bodyw(P) : left > 0 && bodyw(P2) === bodyw(P), k + ' damaged: the phone shows', [sess(P2), bodyw(P2)]);
      W.bad(P2.localStorage.getItem(P2.E.KEY + '.corrupt') !== null || [...P2.ls.keys()].some(x => /corrupt|unread|bad/.test(x)), k + ' damaged: nothing kept aside', [...P2.ls.keys()]);
    }
  },
  async 'signed out with the log removed, no damaged entry of it stays on the phone'(W) {
    const C = W.account();
    const P = await W.phone('P', { u: C }, { seed: seedOf(DAYS, weigh) }); await W.signIn(P);
    // Two entries damaged: one is kept where Settings shows it, the other in the database.
    await W.damage(P, /^s-2026-11/); await W.damage(P, /^s-2026-10/);
    const Q = await W.reopen(P); await W.round(Q);
    const aside = async X => { const keys = await new Promise(res => { const q = X.E.kept.db.transaction('meta').objectStore('meta').getAllKeys(); q.onsuccess = () => res(q.result); }); return [...X.ls.keys()].filter(k => /unreadable/.test(k)).length + keys.filter(k => /^unread:/.test(k)).length; };
    W.bad(sess(Q) === 's1,s2,s3,s4', 'the account did not bring the sessions back', sess(Q));
    W.bad((await aside(Q)) === 2, 'kept aside', await aside(Q));
    await W.signOut(Q, true); await W.until(Q, Q.settle());
    W.bad(sess(Q) === '' && (await aside(Q)) === 0, 'signed out, the phone still holds', [sess(Q), await aside(Q)]);
  },
  async 'every way a lifter deletes something reaches the other phone and stays deleted'(W) {
    const WAYS = {
      'to Recently deleted': [P => P.E.act(() => { const S = P.state(), s = S.sessions.find(x => x.id === 's1'); P.E.toTrash('session', s); S.sessions = S.sessions.filter(x => x !== s); }), X => !sess(X).includes('s1') && trash(X) === 's1'],
      'to Recently deleted, then for good': [async P => { WAYS['to Recently deleted'][0](P); await W.round(P, 1); P.edit(S => { S.trash = []; }); }, X => !sess(X).includes('s1') && trash(X) === ''],
      'a weigh-in': [P => P.edit(S => { S.bodyweights = S.bodyweights.filter(b => b.id !== 'b1'); }), X => bodyw(X) === 'b2:99'],
      'an exercise of their own': [P => P.edit(S => { S.exercises = S.exercises.filter(e => e.id !== 'mine1'); }), X => !X.state().exercises.some(e => e.id === 'mine1')],
      'a cardio entry, the log replaced whole': [P => P.E.act(() => P.E.setState(P.E.normalize({ ...P.state(), cardio: [] })), { whole: true }), X => X.state().cardio.length === 0],
      'Undo of a session added': [async P => { P.E.act(() => { P.state().sessions.push(mk('u1', '2026-12-07')); }, { undo: true }); await W.round(P, 1); P.E.undoStep(); }, X => !sess(X).includes('u1')],
      'the workout discarded': [P => P.edit(S => { S.draft = null; }), X => !X.state().draft],
      'a session moved to another month, then deleted for good': [async P => { P.edit(S => { S.sessions.find(s => s.id === 's1').date = '2026-09-02'; }); await W.round(P, 1); P.edit(S => { S.sessions = S.sessions.filter(s => s.id !== 's1'); }); }, X => sess(X) === 's2,s3,s4']
    };
    for (const how of ['open', 'killed', 'offline', 'tab']) for (const [name, [go, right]] of Object.entries(WAYS)) {
      const C = W.account(), G = how === 'tab' ? L.tabGroup() : null;
      const P = await W.phone('P', { u: C }, { group: G || undefined, seed: seedOf(DAYS, S => { weigh(S); S.cardio.push({ id: 'c1', date: '2026-11-05', kind: 'run', min: 20 }); S.exercises.push({ ...S.exercises[0], id: 'mine1', name: 'My Own Lift' }); S.draft = openWorkout('w1'); }) });
      await W.signIn(P); await W.onRows(P);
      const Q = await W.phone('Q', { u: C }); await W.signIn(Q);
      W.bad(seen(P) === seen(Q), 'the phones were not in step');
      let X = P;
      if (how === 'offline' || how === 'killed') P.off = !/then for good|Undo|another month/.test(name);
      if (how === 'tab') { const T = await W.phone('P2', { u: C }, { group: G }); T.starting = T.E.cloudInit(); await W.until(T, T.starting); await go(T); T.off = true; await W.until(T, T.settle()); await L.turns(5); }
      else await go(P);
      if (how === 'killed') { await W.until(P, P.E.logWritten ? P.E.logWritten() : Promise.resolve()); X = await W.opened(P); }
      X.off = false;
      await W.round(X, Q, 3);
      for (const Z of [X, Q]) W.bad(right(Z), `${name} (${how}): ${Z.name} shows`, [sess(Z), trash(Z), bodyw(Z), !!Z.state().draft]);
      if (W.out.length > 6) return;
    }
  },
  async 'the notes ahead of the log: a phone whose log fell back an hour deletes nothing'(W) {
    const C = W.account();
    const P = await W.phone('P', { u: C }, { seed: seedOf(DAYS) }); await W.signIn(P); await W.onRows(P);
    // The log as it was, kept; an hour's work agreed with the account; then the database gone back to the copy.
    const keep = P.E.normalize(JSON.parse(JSON.stringify(P.state())));
    P.edit(S => { S.sessions.push(mk('late1', '2026-12-08')); }); await W.round(P);
    const Q = await W.phone('Q', { u: C }); await W.signIn(Q);
    const db = P.E.kept.db; await W.until(P, P.settle());
    const ch = P.E.chunksOf(keep);
    let back = 0;
    await new Promise(res => { const tx = db.transaction('docs', 'readwrite'), o = tx.objectStore('docs'); const all = o.getAllKeys(); all.onsuccess = () => { for (const k of all.result) if (/^s-/.test(k) && !(k in ch)) { o.delete(k); back++; } }; tx.oncomplete = res; });
    P.ls.delete(P.E.KEY + '.wal'); // the copy written ahead would bring it back by itself
    const P2 = await W.reopen(P);
    W.bad(back === 1, 'the log did not fall back (the case tests nothing)');
    await W.round(P2, Q, 3);
    W.bad(sess(P2) === 'late1,s1,s2,s3,s4' && sess(Q) === sess(P2), 'the phones show', [sess(P2), sess(Q)]);
  },

  /* ----- a phone on the build before beside a newer one -----
     Anything new is a new field or a new kind of row, never a new word in a field an older build reads: the older one
     reads a word it doesn't know as its default and sends that back, and the word is gone on every phone (docs/RULES.md
     X). Every word of this build's lists is given to the build before, which must keep it as it is. */
  async 'the build before keeps every word this build stores, and every field it does not know'(W) {
    const C = W.account(), O = await W.phone('O', { u: C }, { dir: sourceAt(BEFORE), seed: seedOf(DAYS) }), N = await W.phone('N', { u: C });
    await W.signIn(O); await W.signIn(N); await W.round(O, N, 3); await W.onRows(N);
    const { lib, looks } = N.E, base = JSON.parse(JSON.stringify(N.state()));
    const words = [...lib.CARDIO.map(([k]) => ['cardio kind', k, S => { S.cardio.push({ id: 'x', date: '2026-12-01', kind: k, min: 20, when: 'solo' }); }, S => S.cardio.find(c => c.id === 'x').kind]),
      ...lib.CWHEN.map(([k]) => ['cardio when', k, S => { S.cardio.push({ id: 'x', date: '2026-12-01', kind: 'run', min: 20, when: k }); }, S => S.cardio.find(c => c.id === 'x').when]),
      ...looks.STYLES.map(([k]) => ['style', k, S => { S.settings.style = k; }, S => S.settings.style]),
      ...lib.EQUIP.map(([k]) => ['equipment', k, S => { S.draft = { ...openWorkout('w1'), equip: [k] }; }, S => (S.draft.equip || [])[0]]),
      ...lib.MK.map(k => ['muscle', k, S => { S.exercises.push({ ...S.exercises[0], id: 'mine1', name: 'My Own Lift', primary: k, custom: true }); }, S => S.exercises.find(e => e.id === 'mine1').primary]),
      ...lib.MEAS.map(([k]) => ['measurement', k, S => { S.measurements.push({ id: 'x', date: '2026-12-01', v: { [k]: 50 }, demo: false }); }, S => JSON.stringify(S.measurements.find(m => m.id === 'x'))])];
    for (const [what, k, put, get] of words) {
      const S = JSON.parse(JSON.stringify(base)); put(S);
      const here = get(N.E.normalize(JSON.parse(JSON.stringify(S)))), there = get(O.E.normalize(S));
      W.bad(here !== undefined && here === there, `${what} "${k}" is read by the build before as`, [here, there]);
      if (what !== 'measurement') W.bad(here === k, `${what} "${k}" is read here as`, here);
    }
    W.bad(words.length > 40, 'the lists were not read', words.length);
    // A field the older build doesn't know, on a record it edits and in the settings, stands on every phone.
    N.edit(S => { S.cardio.push({ id: 'c9', date: '2026-12-08', kind: 'other', when: 'solo', min: 30, demo: false, act: 'later' }); S.settings.later = 'kept'; }); await W.round(N, O, 3);
    O.edit(S => { S.cardio.find(c => c.id === 'c9').min = 45; S.settings.userName = 'made up too'; }); await W.round(O, N, 3);
    for (const P of [O, N]) { const S = P.state(), c = S.cardio.find(x => x.id === 'c9'); W.bad(c && c.min === 45 && c.act === 'later' && S.settings.later === 'kept' && S.settings.userName === 'made up too', P.name + ' holds', [c, S.settings.later]); }
  },

  /* ----- one owner ----- */
  async 'a log set aside for its account comes back with its notes: what was deleted meanwhile stays deleted'(W) {
    const C1 = W.account(), C2 = W.account();
    const P = await W.phone('P', { u: C1, v: C2 }, { seed: seedOf(DAYS, weigh) }); await W.signIn(P); await W.onRows(P);
    const V = await W.phone('V', { v: C2 }, { seed: seedOf([['v1', '2026-11-10']]) }); await W.signIn(V, 'v'); await W.onRows(V);
    const Q = await W.phone('Q', { u: C1 }); await W.signIn(Q);
    // A session made once the rows decide: no document ever held it.
    Q.edit(S => { S.sessions.push(mk('s9', '2026-12-05')); S.bodyweights.push({ id: 'b9', date: '2026-12-05', kg: 90, demo: false }); }); await W.round(Q, P);
    W.bad(sess(P).includes('s9'), 'P never had the new session');
    await W.signOut(P, false); P.ask = async () => 'alt'; await W.signIn(P, 'v');
    W.bad(sess(P) === 'v1', 'P in the second account shows', sess(P));
    Q.edit(S => { S.bodyweights = S.bodyweights.filter(b => b.id !== 'b9'); S.sessions = S.sessions.filter(x => x.id !== 's9' && x.id !== 's2'); S.bodyweights = S.bodyweights.filter(b => b.id !== 'b1'); S.bodyweights.find(b => b.id === 'b2').kg = 81; }); await W.round(Q, 3);
    await W.signOut(P, true); await W.signIn(P); await W.round(P, Q, 3);
    for (const X of [P, Q]) W.bad(sess(X) === 's1,s3,s4' && bodyw(X) === 'b2:81', X.name + ' shows', [sess(X), bodyw(X)]);
    W.bad((await acctSess(C2)) === 'v1', 'the second account holds', await acctSess(C2));
  },
  async 'a deletion not yet sent when its log is set aside is sent when it comes back, and never to the other account'(W) {
    const C1 = W.account(), C2 = W.account();
    const P = await W.phone('P', { u: C1, v: C2 }, { seed: seedOf(DAYS, weigh) }); await W.signIn(P); await W.onRows(P);
    // The other account holds records of the same ids, as a backup file opened on two accounts leaves them.
    const V = await W.phone('V', { v: C2 }, { seed: seedOf(DAYS, weigh) }); await W.signIn(V, 'v'); await W.onRows(V);
    const Q = await W.phone('Q', { u: C1 }); await W.signIn(Q);
    P.off = true; P.edit(S => { S.sessions = S.sessions.filter(x => x.id !== 's2'); }); await W.until(P, P.tick());
    await W.signOut(P, false); P.off = false; P.ask = async () => 'alt'; await W.signIn(P, 'v'); await W.round(P, V, 2);
    W.bad((await acctSess(C2)) === 's1,s2,s3,s4', 'the other account lost', await acctSess(C2));
    await W.signOut(P, true); await W.signIn(P); await W.round(P, Q, 3);
    for (const X of [P, Q]) W.bad(sess(X) === 's1,s3,s4', X.name + ' shows', sess(X));
  },
  /* ----- the copy kept from before the move ----- */
  async '"Erase Everything" takes the old copy the account kept too, and nothing else ever does'(W) {
    // As the tap does it (settings.ts resetAll).
    const erase = P => { P.E.act(() => P.E.setState(P.E.normalize(null)), { undo: true, whole: true }); P.E.photoRemove(); P.E.oldCopyErased(); };
    const kept = async C => ({ docs: JSON.parse(docsText(C)).length, rows: (await C.rows()).filter(r => r.kind === 'frozen' && r.body != null).length });
    for (const how of ['online', 'offline, the app closed before it is back', 'its answer lost', 'the account not moved yet']) {
      const { C, P } = await inDocs(W);
      const O = await W.phone('O', { u: C }, { dir: srcOf(DOCS_ONLY) }); await W.signIn(O); O.off = true;
      const all = docsText(C);
      let N = await W.reopen(P, HERE, how === 'the account not moved yet');
      if (how === 'the account not moved yet') W.bad((await layoutOf(C))?.decides !== 'rows', 'moved already (the case tests nothing)');
      else {
        await W.round(N);
        // A workout deleted, an edit, a workout begun and dropped, a sign-out and back: the copy stays.
        N.edit(S => { S.sessions.find(s => s.id === 's1').notes = 'typed'; S.bodyweights = []; S.draft = null; }); await W.round(N);
        await W.signOut(N, true); await W.signIn(N); await W.round(N);
        W.bad(docsText(C) === all && (await kept(C)).rows > 0, `${how}: the old copy went before the tap`, await kept(C));
      }
      const log = sess(N);
      if (how.startsWith('offline')) N.off = true;
      if (how === 'its answer lost') N.drop = { kind: 'remove', when: 'after', n: 1 };
      erase(N);
      if (N.off) { await W.until(N, N.settle()); W.bad(docsText(C) === all, `${how}: gone with no signal`); W.bad(N.E.hasUnsent(), `${how}: "Sign Out" would not say that something has not reached the account`); N = await W.reopen(N); N.off = false; }
      await W.round(N);
      const left = await kept(C);
      W.bad(left.docs === 0 && left.rows === 0 && (await acctSess(C)) === '', `${how}: still in the account`, [left, await acctSess(C)]);
      W.bad(!N.E.hasUnsent(), `${how}: the phone says it still has something to send`);
      // Undo brings the log back, to the phone, the account and the phone that was away on the old build.
      if (how === 'online') {
        N.E.undoStep(); await W.round(N);
        O.off = false; const O2 = await W.reopen(O, HERE); await W.round(O2, N, 3);
        for (const X of [N, O2]) W.bad(sess(X) === log, `Undo: ${X.name} shows`, [sess(X), trash(X), log]);
        W.bad((await kept(C)).docs === 0, 'Undo: documents written again', await kept(C));
      }
      if (W.out.length) return;
    }
  },
  async 'the old copy gone and the rest of the erase cut off: a phone that comes back deletes nothing, and Undo has the whole log'(W) {
    const { C, P } = await inDocs(W);
    const O = await W.phone('O', { u: C }, { dir: srcOf(DOCS_ONLY) }); await W.signIn(O); O.off = true;
    const N = await W.reopen(P, HERE); await W.round(N);
    const log = sess(N);
    // The signal goes as the documents have been deleted, before a row is sent.
    N.hook = async (kind, when) => { if (kind === 'remove' && when === 'after') { N.hook = null; N.off = true; } };
    N.E.act(() => N.E.setState(N.E.normalize(null)), { undo: true, whole: true }); N.E.photoRemove(); N.E.oldCopyErased();
    await W.round(N, 1);
    W.bad(docsText(C) === '[]' && (await acctSess(C)) === log, 'cut off elsewhere (the case tests nothing)', await acctSess(C));
    O.off = false; const O2 = await W.reopen(O, HERE); await W.round(O2);
    W.bad((await acctSess(C)) === log && sess(O2) === log, 'the phone that came back shows', [await acctSess(C), sess(O2), trash(O2)]);
    N.E.undoStep(); N.off = false; await W.round(N, O2, 3);
    for (const X of [N, O2]) W.bad(sess(X) === log, `after Undo ${X.name} shows`, [sess(X), trash(X)]);
  },
  async '"Remove Photo" takes the photo the account kept from before its move, and leaves the old copy of the log'(W) {
    for (const off of [false, true]) {
      const { C, P } = await inDocs(W);
      P.localStorage.setItem(P.E.KEY + '.photo', PHOTO);
      P.localStorage.setItem(P.E.KEY + '.photoSync', JSON.stringify({ uid: 'u', et: W.clock.t, up: true }));
      await W.until(P, P.E.photoFlush()); await W.round(P);
      const rest = () => JSON.stringify(JSON.parse(docsText(C)).filter(([k]) => !/photo$/.test(k))), was = rest();
      let N = await W.reopen(P, HERE); await W.round(N);
      W.bad([...C.store.keys()].some(k => /photo$/.test(k)) && N.localStorage.getItem(N.E.KEY + '.photo') === PHOTO, 'no photo in the old copy (the case tests nothing)');
      N.off = off; W.clock.t += 5000;
      N.E.photoRemove(); await W.until(N, N.E.cq(N.E.photoFlush));
      if (off) { N = await W.reopen(N); N.off = false; await W.round(N); }
      W.bad(![...C.store.keys()].some(k => /photo$/.test(k)), `${off ? 'offline, then back' : 'online'}: the photo is still in the account's documents`);
      W.bad(JSON.parse((await C.rows()).find(r => r.kind === 'photo').body) === null, 'the photo is still in its row');
      W.bad(rest() === was, 'the old copy of the log was touched');
      if (W.out.length) return;
    }
  },
  async 'a photo not yet sent never reaches another account'(W) {
    const C1 = W.account(), C2 = W.account();
    const P = await W.phone('P', { u: C1, v: C2 }, { seed: seedOf(DAYS) }); await W.signIn(P); await W.onRows(P);
    const V = await W.phone('V', { v: C2 }, { seed: seedOf([['v1', '2026-11-10']]) }); await W.signIn(V, 'v'); await W.onRows(V);
    P.off = true; W.clock.t += 5000;
    P.localStorage.setItem(P.E.KEY + '.photo', PHOTO);
    P.localStorage.setItem(P.E.KEY + '.photoSync', JSON.stringify({ uid: 'u', et: W.clock.t, up: true }));
    await W.signOut(P, false); P.off = false; P.ask = async () => 'alt'; await W.signIn(P, 'v'); await W.round(P, V, 2);
    W.bad(!(await C2.rows()).some(r => r.kind === 'photo' && r.body && r.body.includes('QUJD')), 'the other account holds the photo');
    W.bad(V.localStorage.getItem(V.E.KEY + '.photo') !== PHOTO, "the other account's phone shows it");
  }
};
/* Each rule taken out in a copy of the source ([module, text, in its place]), and the case that must then fail: a rule no
   case holds is a rule the next change can break unseen. */
const BROKEN = [
  ['the old copy of the log erased with it', [['rowsync', '    await oldCopyOut(N, acct);\n', '']], '"Erase Everything" takes the old copy'],
  ['the copies kept of its documents erased too', [['rowsync', " || oldCopyRow(k)) keys.add(k);", ') keys.add(k);']], '"Erase Everything" takes the old copy'],
  ['an account with no documents having nothing to look at', [['rowsync', 'if (!docs.list.length && !docs.unread.length) return false;', 'if (!frozen.size && !docs.list.length) return false;']], 'the old copy gone and the rest'],
  ['the photo in the old copy taken by its tap', [['rowsync', 'if (at === undefined && !(photoPending() && !photoHeld())) return;', 'if (at === undefined) return;']], '"Remove Photo" takes the photo'],
  ['a cardio word the build before does not know', [['library', "export const CARDIO: readonly (readonly [string, string])[] = [\n", "export const CARDIO: readonly (readonly [string, string])[] = [\n  ['hike', 'Hike'],\n"]], 'the build before keeps every word'],
  ['a look the build before does not know', [['layout', "[['sunset', 'Sunset Coast']]", "[['sunset', 'Sunset Coast'], ['event', 'Main Event']]"]], 'the build before keeps every word'],
  ['an empty account taking the phone\'s log as it is', [['rowsync', 'if (!takes.length && !order && !T) {', 'if (!takes.length && !order && T) {']], 'a new account takes the phone\'s log as it is'],
  ['an answer that says nothing taken as a failed request', [['rowsnotes', "if (!A || typeof A['top'] !== 'number') throw new Error('rows: the account gave no answer that can be read');\n  return A;", 'return A || {};']], 'an answer that says nothing'],
  ['the note that a move has begun', [['rowsmove', "    if (!L) {\n      const said", "    if (Math.random() > 2) {\n      const said"]], 'the move cut at any request'],
  ['who decides, in that note', [['rowsmove', "{ made: uid(), decides: 'docs',", '{ made: uid(),']], 'a document an older phone saves in the middle'],
  ['the documents guarded before the move', [['rowsmove', '(await soon(R.guarded())) !== true', '(await soon(R.guarded())) === null']], 'an account the server would still let'],
  ['a document that cannot be read stopping the move', [['rowsmove', 'if (docs.unread.length) {', 'if (docs.unread.length > 999) {']], 'a document that cannot be read'],
  ['the rows read back and compared', [['rowsmove', 'if (left.length) {', 'if (left.length > 999) {']], 'a row the account did not take'],
  ['rows with no layout left alone', [['rowsmove', "if (!L && got.rows.size) return 'lost';", '']], 'rows with nothing that says'],
  ['a row no document holds taken out', [['rowsmove', "if (s && s.place === 'log' && !docs.copies.has(g.k))", "if (s && s.place === 'good')"]], 'a record deleted from the documents'],
  ['weigh-ins in an old core read', [['rowsread', "if (d.id === 'core') for (const [k, c] of oldBody(", "if (d.id === 'none') for (const [k, c] of oldBody("]], 'weigh-ins an old build kept'],
  ['a document saved during the move looked at', [['rowsync', 'if (await oneLook(R, got.rows, docs)) got', 'if (docs.unread.length > 999) got']], 'a document an older phone saves in the middle'],
  ['what was deleted before the move, on a phone that was away', [['rowsync', '!docs.copies.has(k) && !docs.unread.length) {', '!docs.copies.has(k) && docs.unread.length > 999) {']], 'a phone that was away during the move'],
  ['a record the documents did not change left as its row', [['rowsrule', '  if (x.theirsAsAgreed) return KEEP;\n', '']], 'a document an older phone saves in the middle'],
  ['the workout looked at too', [['rowsync', "if (!kept) draftRow = draftCrossed(D, frozen.get('draft') ?? null, rows.get(DRAFT_KEY), at, writer);", '']], 'a document an older phone saves in the middle'],
  ['of a workout held twice, the document listed first read', [['rowsread', 'if (!was || readOver(read, was)) out.copies.set(k, read);', "if (!was || (was.place !== 'log' && read.place === 'log')) out.copies.set(k, read);"]], 'a workout an older phone moves to another half-month'],
  ['of a workout held twice, the earlier copy read', [['rowsread', ' ? false : a.t > b.t;', ' ? false : a.t < b.t;']], 'a workout an older phone moves to another half-month'],
  ['the level raised at a time later than the account\'s', [['rowsnotes', 'const t = Math.max(Date.now(), held ? held.t + 1 : 0);\n  const body = JSON.stringify({ ...L, level });', 'const t = Date.now();\n  const body = JSON.stringify({ ...L, level });']], 'an account already on its rows'],
  ['a difference found before the move not counted', [['rows', 'notes.find.filter(f => Date.parse(f.at) >= since).length', 'notes.chk.diffs']], 'Diagnostics counts the differences'],
  ['differences dropped from the list said', [['rows', 'diffs === notes.find.length && notes.chk.diffs > notes.find.length', 'diffs < 0']], 'Diagnostics counts the differences'],
  ['the account told from the one the notes describe', [['rowsync', '  if (same) return false;', '  if (same || made !== null || got.top < N.n) return false;']], 'an account put back to an earlier day'],
  ['an answer that names no layout read as none', [['rowsnotes', "layoutBody = typeof v === 'string' ? v : null", "layoutBody = typeof v === 'string' ? v : layoutBody"]], 'an account put back to an earlier day'],
  ['the wait begun again after a good sync', [['rowsync', '  cloud.retry = 0;\n', '']], 'after a sync that failed'],
  ['what is missing fetched back', [['rowsync', '  fetchMissing(N, W);\n', '']], 'a damaged entry of the phone'],
  ['a missing record told from a deleted one', [['rowsync', 'cloud.gone[k] !== undefined', 'cloud.gone[k] !== null']], 'the notes ahead of the log'],
  ['a deletion noted', [['edits', '      cloud.gone[k] = at();\n', '']], 'every way a lifter deletes'],
  ['the notes of deletions saved', [['syncnotes', 'gone: Object.keys(cloud.gone).length ? cloud.gone : undefined', 'gone: undefined']], 'every way a lifter deletes'],
  ['the rest of a log read when its core does not', [['logstore', 'if (!read && !docs.size) return null;', 'if (!read) return null;']], 'a damaged entry with no account'],
  ['an entry that does not read kept aside', [['logstore', "if (typeof text !== 'string' || !unreadableKeep(text)) w.objectStore('meta').put(v, UNREAD_PART + id);", '']], 'a damaged entry with no account'],
  ['what was kept aside going with the log', [['logstore', "    tx.objectStore('meta').delete(IDBKeyRange.bound(UNREAD_PART, UNREAD_PART + '\\uffff'));\n", '    void tx;\n']], 'signed out with the log removed'],
  ["the rows' notes set aside with the log", [['sync', '{ ...notesHeld(), rows: rowsKept(from, notesEpNow()) }', '{ ...notesHeld() }']], 'a log set aside for its account'],
  ['a photo known to be in the account where its answer was lost', [['rowsync', '      landed(W, g.k, o, () => o.copy ?? null);\n', '      if (g.k !== PHOTO_KEY) landed(W, g.k, o, () => o.copy ?? null);\n']], 'a photo that reached the account with its answer lost'],
  ['the photo sent only to its owner', [['photo', "return n && n.uid !== '' && me && n.uid !== me ? null : photoOf(", 'return n && !me ? null : photoOf(']], 'a photo not yet sent']
];
/** The broken copies made, taken away as the suite ends. */
const copies = [];
process.on('exit', () => { for (const d of copies) fs.rmSync(d, { recursive: true, force: true }); });
/** A copy of the source with `pairs` ([module, text, in its place]) replaced; a text no longer there fails the suite. */
function brokenCopy(pairs) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ironlog-saving-'));
  fs.cpSync(path.join(ROOT, 'src', 'app'), path.join(dir, 'src', 'app'), { recursive: true });
  for (const [m, a, b] of pairs) {
    const f = path.join(dir, 'src', 'app', m + '.ts'), t = fs.readFileSync(f, 'utf8');
    if (t.split(a).length !== 2) throw new Error(`${m}.ts holds the text of a broken copy ${t.split(a).length - 1} times: ${a.slice(0, 60)}`);
    fs.writeFileSync(f, t.replace(a, () => b));
  }
  copies.push(dir);
  return dir;
}
/** The histories: phones on this build; two tabs and a phone; accounts of 2.95.9 and of 2.76, each phone updating when it comes to it. */
const WALKS = {
  'two phones': () => ({ dirs: [HERE, HERE], switched: true, reopens: true }),
  'two tabs and a phone': () => ({ dirs: [HERE, HERE, HERE], tabs: { 1: 0 }, switched: true, reopens: true }),
  'from 2.95.9': () => ({ dirs: [srcOf(BEFORE), srcOf(BEFORE)], update: HERE, switchable: true, noswitch: true, updates: true, reopens: true }),
  'from 2.76': () => ({ dirs: [srcOf(DOCS_ONLY), HERE], update: HERE, switchable: true, noswitch: true, updates: true, reopens: true })
};
/** Runs the cases on the source at `dir`: what went wrong, by case. */
async function run(dir, only = Object.keys(CASES)) {
  const was = HERE; HERE = dir;
  const out = {};
  for (const k of only) {
    const W = new World();
    try { await CASES[k](W); } catch (e) { W.out.push('stopped: ' + String((e && e.stack) || e).split('\n').slice(0, 3).join(' | ')); }
    out[k] = W.out;
  }
  HERE = was;
  return out;
}

/** The world, for a suite that brings accounts of its own (tests/old-accounts.js). */
module.exports = { World, seen, layoutOf, srcOf, DOCS_ONLY, useRows: r => { R = r; } };

if (require.main === module) (async () => {
  R = await rowsDb();
  if (part('cases')) for (const k of Object.keys(CASES).filter(k => k.includes(ONLY))) {
    const t0 = Date.now(), got = (await run(HERE, [k]))[k];
    ok(!got.length, k, got.slice(0, 5));
    if (process.env.SAVING_TIME) console.log('     ' + (Date.now() - t0) + ' ms');
  }
  if (part('broken')) for (const [name, pairs, held] of BROKEN.filter(b => b[0].includes(ONLY))) {
    const cases = Object.keys(CASES).filter(k => k.startsWith(held));
    if (cases.length !== 1) { ok(false, `${name}: the case that holds it`, held); continue; }
    try { const got = (await run(brokenCopy(pairs), cases))[cases[0]]; ok(got.length > 0, `with "${name}" taken out, a case fails`, held); } catch (e) { ok(false, `${name}: broken copy`, String(e.message)); }
  }
  /* Whole histories (simlib.js, whose rules say what a lifter's log must hold): the page closed and opened again, one
     entry of the log damaged in between, and phones updating from a build before, in any order with everything else. */
  if (part('walk')) {
    const { history, told } = require('./simlib');
    const from = Number(process.env.SAVING_FROM || 1), n = Number(process.env.SAVING_SEEDS || 14), cfgs = WALKS;
    for (const [name, o] of Object.entries(cfgs)) {
      if (process.env.SAVING_WALK && !process.env.SAVING_WALK.split(',').includes(name)) continue;
      const bad = []; let hurts = 0, moved = 0;
      for (let seed = from; seed < from + n; seed++) {
        let r;
        try { r = await history({ ...o(), rows: R, name: 'walk-' + name + ++names, seed, steps: 60, strict: true, midst: seed % 2 === 0 }); } catch (e) { bad.push(`seed ${seed} stopped: ${String((e && e.stack) || e).split('\n').slice(0, 3).join(' | ')}`); continue; }
        hurts += r.hurts.length; if (r.switchedAt >= 0) moved++;
        const said = [...r.fails.map(f => f.rule + ': ' + f.said), ...r.errors.filter(e => !(r.hurts.length && /^\w+: (load|rows-missing): /.test(e)))]; // what the app logs of the damage itself
        if (said.length) { bad.push(`seed ${seed}: ${said.slice(0, 2).join(' | ')}`); if (process.env.SAVING_TELL) console.log(`seed ${seed}: ${told(r.script)}`); }
      }
      ok(!bad.length && hurts > 0, `${name}: ${n} histories of 60 actions, ${hurts} entries damaged, hold every rule of a lifter's log`, bad.slice(0, 6));
      ok(moved === n, `${name}: every account ends on its rows`, moved);
    }
  }
  await R.close();
  console.log(fails ? `${fails} FAILED` : 'ALL PASS');
  process.exit(fails ? 1 : 0);
})().catch(e => { console.log('FAIL crash', e); process.exit(1); });
