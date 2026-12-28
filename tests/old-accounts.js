// Accounts written by older published builds, opened by this one (2.96, docs/RULES.md R): each build, in a real page
// signed in to a stand-in account, saves a made-up log (eight weeks of workouts, weigh-ins, tape, a note, cardio, an
// exercise and settings of the lifter's own) in its own documents; a new phone on this build signs in to that account.
// The account must be moved to its rows, its documents left byte for byte, and the log shown must hold every workout,
// set, rep, load, note, weigh-in and setting the old build held, as a phone still reading the documents shows it.
//   node tests/old-accounts.js            the builds where the shape of what is saved changed, and the last one
//   node tests/old-accounts.js all        every published build (four minutes): run whenever rowsread.ts, rowsmove.ts or
//                                         normalize.ts changes how an old account is read
const fs = require('fs');
const path = require('path');
const { open, engine } = require('./h');
const { World, seen, layoutOf, srcOf, DOCS_ONLY, useRows } = require('./saving');
const { rowsDb } = require('./rowsdb');
const DIR = path.join(__dirname, '..', 'baselines');
const at = f => { const m = f.match(/^r(\d+)(?:-(\d+))?/); return m[1] * 10 + Number(m[2] || 0); };
/* The last build that saved an account in documents: 2.98 (r157) took that way of saving out, so a build from then on
   leaves none to move, and what it and this build do beside each other on one account is tests/mixed.js's. */
const LAST_DOCS = 'r156';
const ALL = fs.readdirSync(DIR).filter(f => /^r\d.*\.html$/.test(f)).map(f => f.replace('.html', '')).filter(f => at(f) <= at(LAST_DOCS)).sort((a, b) => at(a) - at(b));
/* What each first saved: r11 the first with an account; r19 no former bests; r22 weigh-ins in documents of their own; r23
   assisted lifts; r28 the order of sections; r30 a workout's deload; r63 its length, its lighter day and drop sets; r73
   who wrote a document; r122 and r123 each record's time. */
const CHANGED = ['r11', 'r19', 'r22', 'r23', 'r28', 'r30', 'r63', 'r73', 'r122', 'r123', ALL[ALL.length - 1]];
const builds = process.argv[2] === 'all' ? ALL : process.argv[2] ? process.argv.slice(2) : CHANGED;
let fails = 0;
const ok = (c, what, extra) => { if (!c) fails++; console.log((c ? 'ok   ' : 'FAIL ') + what + (c ? '' : '  -> ' + JSON.stringify(extra).slice(0, 900))); };
const wait = ms => new Promise(r => setTimeout(r, ms));

/** The documents build `b` leaves in an account, and the log its page held. */
async function written(browser, b) {
  const store = new Map();
  const P = await open(path.join('baselines', b + '.html'), {
    browser, clock: '2026-10-21T10:00:00', realStarter: true,
    setup: async (ctx, page) => {
      await page.exposeFunction('__dbGet', p => (store.has(p) ? store.get(p) : null));
      await page.exposeFunction('__dbSet', (p, v) => { store.set(p, v); return true; });
      await page.exposeFunction('__dbList', p => JSON.stringify([...store].filter(([k]) => k.startsWith(p + '/') && !k.slice(p.length + 1).includes('/')).map(([k, v]) => [k.slice(p.length + 1), v])));
      await page.addInitScript(() => {
        const read = v => (v == null ? { exists: false, data: () => null } : { exists: true, data: () => JSON.parse(v) });
        const db = {
          doc: p => ({ get: async () => read(await window.__dbGet(p)), set: async o => { await window.__dbSet(p, JSON.stringify(o)); }, setIf: async o => window.__dbSet(p, JSON.stringify(o)) }),
          collection: p => ({ get: async () => ({ docs: JSON.parse(await window.__dbList(p)).map(([id, v]) => ({ id, ...read(v) })) }) })
        };
        window.claude = { use: async k => (k === 'user' ? { id: async () => 'u' } : k === 'db' ? db : null) };
      });
    }
  });
  await wait(200);
  await P.page.evaluate(() => {
    const L = window.__ironlog, S = L.state;
    Object.assign(S.settings, { onboarded: true, userName: 'made up', unit: 'kg', heightCm: 178, priorities: ['chest', 'biceps'] });
    L.makeDemo(); // eight weeks as a lifter logs them, theirs and not a demo's from here
    for (const k of ['sessions', 'bodyweights', 'measurements', 'cardio']) for (const x of S[k] || []) x.demo = false;
    S.exercises.push({ id: 'c_x', name: 'My Curl', primary: 'biceps', secondary: ['forearms'], equip: 'dumbbell', bw: false, custom: true, archived: false, note: 'x' });
    S.injuries = [{ id: 'j', m: 'triceps', note: '', date: '2026-10-20' }];
    S.cardio.push({ id: 'cc1', date: '2026-10-05', kind: 'run', min: 20 });
    S.sessions[0].notes = 'felt good, 2 plates é ✓';
    S.draft = null;
    if (L.saveNow) L.saveNow();
  });
  for (let i = 0; i < 3; i++) { await P.page.evaluate(async () => { await window.__ironlog.flush(); await window.__ironlog.sync(); }); await wait(200); }
  const state = await P.page.evaluate(() => JSON.parse(JSON.stringify(window.__ironlog.state)));
  await P.ctx.close();
  return { store, state };
}
/** What a lifter would miss, as one build's log holds it. */
const held = S => {
  const sets = S.sessions.flatMap(s => s.ex.flatMap(b => b.sets.map(q => `${s.id} ${b.exId} ${Number(q.w) || 0}x${Number(q.r) || 0}`)));
  return {
    workouts: S.sessions.map(s => s.id + s.date + (s.notes || '')).sort(), sets, weighIns: S.bodyweights.map(b => b.date + '=' + b.kg).sort(), tape: (S.measurements || []).map(m => m.date).sort(),
    cardio: S.cardio.map(c => c.id + c.date + c.min).sort(), custom: S.exercises.filter(e => e.custom).map(e => e.name), routines: S.routines.map(r => r.id + r.name).sort(), injuries: S.injuries.map(j => j.m),
    settings: ['userName', 'unit', 'heightCm', 'priorities'].map(k => S.settings[k])
  };
};

(async () => {
  const browser = await engine.launch(), R = await rowsDb(), left = [...builds];
  useRows(R);
  const one = async b => {
    const { store, state } = await written(browser, b), bad = [];
    const W = new World(), A = W.account(), B = W.account();
    for (const C of [A, B]) for (const [k, v] of store) C.store.set(k, v);
    const docs = JSON.stringify([...A.store]);
    const N = await W.phone('N', { u: A }); await W.signIn(N); await W.round(N);
    const O = await W.phone('O', { u: B }, { dir: srcOf(DOCS_ONLY) }); await W.signIn(O);
    if (!(store.size >= 7 && state.sessions.length >= 25)) bad.push(`the old build saved ${store.size} documents, ${state.sessions.length} workouts`);
    const layout = await layoutOf(A);
    if (!layout || layout.decides !== 'rows') bad.push('not moved');
    if (JSON.stringify([...A.store]) !== docs) bad.push('its documents were written');
    const want = held(state), got = held(N.state());
    for (const k in want) if (JSON.stringify(want[k]) !== JSON.stringify(got[k])) bad.push(`${k}: ${JSON.stringify(want[k]).slice(0, 80)} is now ${JSON.stringify(got[k]).slice(0, 80)}`);
    if (seen(N) !== seen(O)) bad.push('shown otherwise than its documents are');
    const Z = await W.phone('Z', { u: A }); await W.signIn(Z);
    if (seen(Z) !== seen(N)) bad.push('a second phone shows another log');
    ok(!bad.length, `an account ${b} saved is moved whole: ${state.sessions.length} workouts, ${want.sets.length} sets, ${want.weighIns.length} weigh-ins`, bad);
  };
  await Promise.all([1, 2, 3, 4].map(async () => { while (left.length) { const b = left.shift(); await one(b).catch(e => ok(false, `an account ${b} saved: stopped`, String((e && e.stack) || e).slice(0, 300))); } }));
  await browser.close();
  await R.close();
  console.log(fails ? `${fails} FAILED` : 'ALL PASS');
  process.exit(fails ? 1 : 0);
})().catch(e => { console.log('FAIL crash', e); process.exit(1); });
