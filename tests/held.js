// The workout on screen is one thing for as long as it is open (2.97, NEW-467; store.ts sameWorkout). A question, an Undo
// and a fold each hold the exercise or the set they were asked on, while a save, another tab and another phone bring the
// whole log again under them. On an account saved by its rows every save did, so "Skip the Rest", "Log 2 at ...",
// "Remove Exercise", a cardio entry's "Remove" and Undo after "Short on Time" changed an exercise nobody saw, and most
// of them said they had: a lifter had to answer "Done" twice. Made-up lifters, a phone's size, the answers real taps.
// From 3.0 "Done" and its question are two buttons under a lift's sets, "Skip Remaining" and "Mark All Done", each one
// tap with Undo, and "− Set" asks nothing: what they are held to is the tap itself and the Undo after it.
//   Part 1  every question, button and Undo a workout offers, tapped after another tab of the same phone changed
//           something else in the workout: each does what it says, on the first tap;
//   Part 2  the same where the other tab changed the very thing asked about: what is done is of the workout as it is
//           now, and where that is no longer what was asked, nothing is changed and the message says so;
//   Part 3  signed in, on the built app against the stand-in account server: "Skip Remaining", "Mark All Done",
//           "Remove from Today", a cardio entry removed and "Short on Time", each with the answer or the Undo that
//           follows it while the app's own save goes out, read slowly and quickly, one phone.
//   node tests/held.js [a build]       parts 1 and 2 on another build (baselines/r154.html, 2.96: they fail there)
//   HELD_DIST=<a built app>            part 3 on another built app        HELD_PART=1,2,3   some parts alone
const fs = require('fs'), os = require('os'), path = require('path');
const H = require('./h');
const FILE = process.argv[2] || 'index.html', PART = (process.env.HELD_PART || '1,2,3').split(',');
const wait = ms => new Promise(r => setTimeout(r, ms));
let fails = 0;
const ok = (c, what, x) => { if (!c) fails++; console.log((c ? 'ok   ' : 'FAIL ') + what + (c || x === undefined ? '' : '  -> ' + JSON.stringify(x).slice(0, 600))); };
const act = (P, name, data = {}) => P.evaluate(([n, d]) => window.__ironlog.ACT[n]({ dataset: d }), [name, data]);
/** The workout as marks: each exercise with its sets, ticked (x) or open (.), warm-ups as w, and its cardio entries. */
const marks = P => P.evaluate(() => { const d = window.__ironlog.state.draft; return d ? [...d.ex.map(b => (b.vr || b.exId) + ':' + b.sets.map(s => (s.warm ? 'w' : s.done ? 'x' : '.')).join('')), 'cardio:' + (d.cardio || []).length].join(' ') : 'none'; });
const said = P => P.evaluate(() => ((document.getElementById('toast') || {}).innerText || '').replace(/\s+/g, ' ').trim());
const answer = async (P, re) => { await P.locator('#modal button').filter({ hasText: re }).first().tap(); await wait(200); };
const undo = async P => { await P.locator('#toast [data-act="undo"]').first().tap(); await wait(200); };
/** A button under a lift's sets, on the card of the lift that name says, wherever it stands: "Skip Remaining" or "Mark All Done". */
const LIFT = { bench: 'Barbell Bench Press', nordic: 'Nordic Hamstring Curl' };
const under = (P, name, ex) => P.locator(`#view [data-act="${name}"][aria-label*="${LIFT[ex]}"]`);
const press = async (P, name, ex) => { const b = under(P, name, ex); await b.evaluate(e => e.scrollIntoView({ block: 'center', behavior: 'instant' })); const x = await b.boundingBox(); await P.touchscreen.tap(x.x + x.width / 2, x.y + x.height / 2); await wait(200); };
/** A set of the other tab's: ticked, and saved there, so this tab takes the log in as it hears it. */
const elsewhere = async (P, Q, change, arg) => {
  await Q.evaluate(([src, arg]) => { const L = window.__ironlog; L.act(() => new Function('d', 'arg', src)(L.state.draft, arg), { inProgress: true }); L.render(); }, [change, arg]);
  // The workout as text, whatever order each tab holds a record's fields in.
  const workout = X => X.evaluate(() => { const c = v => (Array.isArray(v) ? v.map(c) : v && typeof v === 'object' ? Object.fromEntries(Object.keys(v).sort().filter(k => v[k] != null).map(k => [k, c(v[k])])) : v); return JSON.stringify(c(window.__ironlog.state.draft)); });
  for (let i = 0; i < 80; i++) { if ((await workout(P)) === (await workout(Q))) return; await wait(100); }
  throw new Error('the change made in the other tab never arrived: ' + (await marks(P)) + ' | ' + (await marks(Q)));
};
/** What the other tab does in part 1: a set ticked on the workout's last exercise. */
const LAST = "const s = d.ex[d.ex.length - 1].sets.find(x => !x.done); s.r = 9; s.w = 20; s.u = 'kg'; s.done = true;";
const tick = (P, b, s) => P.evaluate(([b, s]) => window.__ironlog.act(() => { const x = window.__ironlog.state.draft.ex[b].sets[s]; x.w = 60; x.u = 'kg'; x.r = 8; x.done = true; }, { inProgress: true }), [b, s]);
/** Marks `was` with exercise b's sets as `to`, or the exercise gone (null). */
const but = (was, b, to) => was.split(' ').flatMap((x, i) => (i !== b ? [x] : to == null ? [] : [x.split(':')[0] + ':' + to])).join(' ');
const lastTicked = was => { const a = was.split(' '), i = a.length - 2; a[i] = a[i].replace('.', 'x'); return a.join(' '); };

/* Part 1. Each: what opens the question or makes the change; what is tapped after the other tab's change; and the workout
   then, from how it stood (`was`, the other tab's tick on it). */
const LIFTS = ['bench', 'incDb', 'cableFly'];
/** A set typed far off and ticked: its question open. */
const FAR = async P => { await P.evaluate(() => { const L = window.__ironlog; L.act(() => { L.state.draft.ex[0].sets[1].r = 88; }, { inProgress: true }); }); await act(P, 'sDone', { b: '0', s: '1' }); };
const MINE = {
  'Skip Remaining': [null, P => press(P, 'skipLeft', 'bench'), was => but(was, 0, 'x')],
  'Mark All Done': [null, P => press(P, 'markAll', 'bench'), was => but(was, 0, 'xxx')],
  'Skip Remaining, Undo': [P => press(P, 'skipLeft', 'bench'), undo, was => was],
  'Mark All Done, Undo': [P => press(P, 'markAll', 'bench'), undo, was => was],
  'Remove Exercise': [P => act(P, 'bDel', { b: '0' }), P => answer(P, /Remove Exercise/), was => but(was, 0, null)],
  'an exercise removed, Undo': [P => act(P, 'bDel', { b: '1' }), undo, was => was],
  '− Set, a logged one': [async P => { await tick(P, 0, 1); await tick(P, 0, 2); }, P => act(P, 'sDel', { b: '0' }), was => but(was, 0, 'xx')],
  'a set removed, Undo': [async P => { await tick(P, 0, 1); await tick(P, 0, 2); await act(P, 'sDel', { b: '0' }); }, undo, was => but(was, 0, 'xxx')],
  'a cardio entry removed': [P => act(P, 'cDraftDel', { c: '0' }), P => answer(P, /^Remove$/), was => was.replace('cardio:1', 'cardio:0')],
  'a cardio entry removed, Undo': [async P => { await act(P, 'cDraftDel', { c: '0' }); await answer(P, /^Remove$/); }, undo, was => was],
  'Short on Time, Undo': [async P => { await act(P, 'shortOpen'); await act(P, 'shortPick', { v: '20' }); await act(P, 'shortApply'); }, undo, was => was],
  'a swap, Undo': [async P => { await act(P, 'bSwap', { b: '1' }); await act(P, 'pickDo', { ex: LIFTS[2] }); }, undo, was => was],
  'a swap with a set logged, Undo': [async P => { await act(P, 'bSwap', { b: '0' }); await act(P, 'pickDo', { ex: LIFTS[2] }); }, undo, was => was],
  'a set far off, "Log It"': [FAR, P => answer(P, /^Log It$/), was => but(was, 0, 'xx.')],
  'every set logged, "Move the Sets"': [async P => { await tick(P, 0, 1); await tick(P, 0, 2); await act(P, 'bSwap', { b: '0' }); await act(P, 'pickDo', { ex: LIFTS[2] }); }, P => answer(P, /Move the Sets/), was => was.replace(/^\S+/, LIFTS[2] + ':xxx')]
};
/* Part 2. The other tab changes the thing asked about: [the question, what the other tab does, the answer, the workout
   then from how it stood after the other tab's change, what is said]. */
const MOVED = 'd.ex.push(d.ex.shift());', TICKED = 'const s = d.ex[0].sets[1]; s.w = 60; s.u = "kg"; s.r = 8; s.done = true;', GONE = 'd.ex.shift();';
const THEIRS = {
  'Skip Remaining, one of the sets left ticked in the other tab: only the one still left goes': [null, TICKED, P => press(P, 'skipLeft', 'bench'), now => but(now, 0, 'xx'), /1 set skipped/],
  'Mark All Done, one of the sets left ticked in the other tab: only the one still left is logged': [null, TICKED, P => press(P, 'markAll', 'bench'), now => but(now, 0, 'xxx'), /1 set logged/],
  'Skip Remaining, the exercise moved in the other tab: the exercise it is under': [null, MOVED, P => press(P, 'skipLeft', 'bench'), now => { const a = now.split(' '); a[a.length - 2] = a[a.length - 2].replace(/:.*/, ':x'); return a.join(' '); }, /2 sets skipped/],
  'a set far off, the exercise removed in the other tab, "Log It": nothing is done, and it says so': [FAR, GONE, P => answer(P, /^Log It$/), now => now, /That exercise changed\. Check its sets\./],
  'Remove Exercise, another of its sets logged in the other tab: it stays, and it says so': [P => act(P, 'bDel', { b: '0' }), TICKED, P => answer(P, /Remove Exercise/), now => now, /That exercise changed\. Nothing was removed\./],
  'Remove Exercise, the exercise moved in the other tab: the exercise asked about': [P => act(P, 'bDel', { b: '0' }), MOVED, P => answer(P, /Remove Exercise/), now => { const a = now.split(' '); a.splice(a.length - 2, 1); return a.join(' '); }, /Exercise removed/],
  'a set far off, the exercise moved in the other tab, "Log It": the set asked about': [FAR, MOVED, P => answer(P, /^Log It$/), now => { const a = now.split(' '); a[a.length - 2] = a[a.length - 2].replace(/:.*/, ':xx.'); return a.join(' '); }, /^/]
};
/** Runs `one(name)` for each name, `n` at a time, and says each result in the order given. */
async function sideBySide(names, n, one) {
  const out = {}, q = [...names];
  await Promise.all(Array.from({ length: n }, async () => { while (q.length) { const k = q.shift(); try { out[k] = await one(k); } catch (e) { out[k] = [false, String(e.message || e).split('\n')[0]]; } } }));
  for (const k of names) ok(out[k][0], k, out[k][1]);
}
/** A phone with a workout open: three lifts of three sets, the first's first set logged, a cardio entry; and a second tab of it. */
async function twoTabs(browser, cardio) {
  const P = await H.open(FILE, { browser, touch: true, clock: '2026-12-08T10:00:00' });
  await P.page.evaluate(([ids, cardio]) => {
    const L = window.__ironlog; for (const k of ['installLater', 'tipWake']) localStorage.setItem('ironlog.v1.' + k, '1');
    L.state.settings.onboarded = true; L.ui.tab = 'today'; L.ACT.startSession({ dataset: { day: '0' } });
    L.act(() => { const d = L.state.draft; d.ex = d.ex.slice(0, 3); d.ex.forEach((b, i) => { b.exId = ['bench', 'incDb', 'ohp'][i]; delete b.vr; b.plan.ss = null; b.sets = b.sets.filter(s => !s.warm).slice(0, 3); while (b.sets.length < 3) b.sets.push({ ...b.sets[0], rid: 'r' + i + b.sets.length }); b.sets.forEach((s, k) => { delete s.ap; delete s.u; s.w = s.r = null; s.done = false; if (!i && !k) { s.w = 60; s.u = 'kg'; s.r = 8; s.done = true; } }); }); if (cardio) d.cardio = [{ id: 'cd1', kind: 'run', min: 20, hr: null, when: 'post', note: '' }]; }, { inProgress: true });
    L.saveNow(); L.render();
  }, [LIFTS, cardio]);
  await wait(300);
  const Q = await H.tab(P, FILE);
  await Q.page.waitForFunction(() => window.__ironlog && window.__ironlog.state.draft, null, { timeout: 8000 });
  await P.page.bringToFront();
  return { P: P.page, Q: Q.page, ctx: P.ctx, errors: [P.errors, Q.errors] };
}

/* ---------- part 3: signed in, the app's own save ---------- */
async function signedIn(browser) {
  const { start, quietHibp } = require('./fake-supabase');
  const SRC = process.env.HELD_DIST || (H.build(), path.join(__dirname, '..', 'dist'));
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'ironlog-held-')); fs.cpSync(SRC, tmp, { recursive: true });
  const fake = await start(tmp), ip = path.join(tmp, 'index.html');
  fs.writeFileSync(ip, H.cspFix(fs.readFileSync(ip, 'utf8').replace(/"url":"https:\/\/[a-z0-9]+\.supabase\.co"/, `"url":"${fake.base}"`), fake.base));
  const PW = 'correct horse 1'; let n = 0;
  /* Each as it is used: a set ticked, the button tapped `gap` ms after, and its answer or its Undo `read` ms after that
     (the save goes out about a second after the tick). One tap each. [gap, read, the tap, the workout then or null where
     it asks, the answer or the Undo, the workout then], from how it stood (`was`); the lift is a bodyweight one, met for the
     first time, three sets. */
  const CASES = {}, set1 = async P => { const r = P.locator('#view input[data-f="r"][data-b="0"][data-s="0"]'); await r.tap(); await P.keyboard.type('3'); await P.locator('#view [data-act="sDone"][data-b="0"][data-s="0"]').tap(); };
  for (const [gap, read] of [[100, 300], [100, 1500], [900, 600], [2500, 1500]])
    CASES[`signed in, "Skip Remaining" ${gap} ms after a set, Undo ${read} ms after it: one tap each`] = [gap, read, P => press(P, 'skipLeft', 'nordic'), was => but(was, 0, 'x'), undo, was => was, /2 sets skipped/];
  Object.assign(CASES, {
    'signed in, "Mark All Done" right after a set, Undo once the save has gone out: one tap each': [100, 2500, P => press(P, 'markAll', 'nordic'), was => but(was, 0, 'xxx'), undo, was => was, /2 sets logged/],
    'signed in, "Remove Exercise" right after a set, its question read while the save goes out: one tap and one answer': [100, 2500, P => act(P, 'bDel', { b: '0' }), null, P => answer(P, /Remove Exercise/), was => but(was, 0, null), /Exercise removed/],
    'signed in, a cardio entry removed right after a set, its question read while the save goes out: one tap and one answer': [100, 2500, P => act(P, 'cDraftDel', { c: '0' }), null, P => answer(P, /^Remove$/), was => was.replace('cardio:1', 'cardio:0'), /removed/],
    'signed in, "Short on Time" right after a set, Undo once the save has gone out: every set back': [100, 2500, async P => { await act(P, 'shortOpen'); await act(P, 'shortPick', { v: '20' }); await act(P, 'shortApply'); }, false, undo, was => was, /./]
  });
  const one = async name => {
    const [gap, read, first, then, last, want, words] = CASES[name], mail = `held${++n}@example.com`; fake.addUser(mail, PW);
    // The size of an iPhone 17 Pro, the app installed.
    const ctx = await browser.newContext({ viewport: { width: 402, height: 874 }, hasTouch: true, isMobile: true, serviceWorkers: 'block' });
    await quietHibp(ctx); const P = await ctx.newPage(); P.setDefaultTimeout(15000);
    await P.goto(fake.base + '/ironlog/'); await P.waitForFunction(() => window.__ironlog && window.__libs && window.__libs.chart, null, { timeout: 30000 });
    await P.evaluate(() => { for (const k of ['installLater', 'tipWake']) localStorage.setItem('ironlog.v1.' + k, '1'); const L = window.__ironlog; L.state.settings.onboarded = true; L.saveNow(); L.ui.tab = 'settings'; L.render(); L.ACT.setOpen({ dataset: { g: 'data' } }); });
    await P.click('#view [data-act="acctOpen"][data-mode="signin"]'); await wait(100); await P.fill('#modal [data-abind="email"]', mail); await P.fill('#modal [data-abind="pw"]', PW); await P.click('#modal [data-act="acctSubmit"]');
    const synced = () => P.waitForFunction(() => { const c = window.__ironlog.cloudState(); return c.on && c.status === 'synced'; }, null, { timeout: 30000 });
    await synced();
    await P.evaluate(cardio => { const L = window.__ironlog; L.ui.pages = []; L.ui.tab = 'today'; L.ACT.startSession({ dataset: { day: '0' } }); L.act(() => { const d = L.state.draft, b = d.ex[0]; b.exId = 'nordic'; delete b.vr; b.sets = b.sets.filter(s => !s.warm); b.sets.length = 3; if (cardio) d.cardio = [{ id: 'cd1', kind: 'run', min: 20, hr: null, when: 'post', note: '' }]; }, { inProgress: true }); L.render(); }, /cardio/.test(name));
    await synced(); await wait(1200);
    await set1(P); await wait(gap);
    const was = await marks(P);
    await first(P); const at = Date.now();
    // What the tap does is there at once; a question changes nothing until it is answered; a trim takes sets out.
    const got = await marks(P), told = await said(P);
    let right = then === false ? got !== was : got === (then ? then(was) : was);
    await wait(Math.max(0, read - (Date.now() - at)));
    // The save gone out meanwhile left the workout as the tap made it.
    const held = await marks(P); right = right && held === got;
    await last(P); const end = await marks(P), after = await said(P);
    // What the account then holds is what the screen shows, once saved.
    await wait(1500); await synced(); const kept = await marks(P);
    await ctx.close();
    return [right && end === want(was) && kept === end && words.test(then === null ? after : told), { was, got, told, held, end, after, kept }];
  };
  await sideBySide(Object.keys(CASES), 4, one);
  if (fake.close) await fake.close();
}

(async () => {
  const browser = await H.engine.launch();
  if (PART.includes('1')) await sideBySide(Object.keys(MINE), 4, async name => {
    const [first, then, want] = MINE[name], T = await twoTabs(browser, /cardio/.test(name)), { P, Q } = T;
    const undone = /Undo$/.test(name), start = await marks(P);
    if (first) await first(P);
    await wait(150);
    const open = await marks(P);
    await elsewhere(P, Q, LAST);
    await then(P);
    const got = await marks(P), wanted = want(lastTicked(undone ? start : /Move/.test(name) ? open : start));
    const r = [got === wanted && !T.errors.flat().length, { got, wanted, said: await said(P), errors: T.errors.flat() }]; await T.ctx.close(); return r;
  });
  if (PART.includes('2')) await sideBySide(Object.keys(THEIRS), 4, async name => {
    const [first, theirs, then, want, words] = THEIRS[name], T = await twoTabs(browser, false), { P, Q } = T;
    if (first) await first(P);
    await wait(150);
    await elsewhere(P, Q, theirs);
    const now = await marks(P); await then(P);
    const got = await marks(P), wanted = want(now), told = await said(P);
    const r = [got === wanted && words.test(told) && !T.errors.flat().length, { got, wanted, told, errors: T.errors.flat() }]; await T.ctx.close(); return r;
  });
  if (PART.includes('3')) await signedIn(browser);
  await browser.close();
  console.log(fails ? `${fails} FAILED` : 'ALL PASS');
  process.exit(fails ? 1 : 0);
})().catch(e => { console.log('FAIL crash', e); process.exit(1); });
