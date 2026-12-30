// Two builds on one account (PENDING 333): phones update at different times, so for a while after a release one phone
// runs a build before and another runs this one, both synced to one account (tests/pageaccount.js). An older build
// keeps the fields it does not know (keepExtra) and never reads them. What must hold, for the build before this one
// (3.0), for 2.98, 2.97.1 and 2.96, the first whose account is its rows:
//   (1) a log made on this build reaches the older phone whole, each set's row id kept, and syncing it back and forth
//       writes nothing more (the two builds read every record the same, so they never ping-pong);
//   (2) an edit on either phone reaches the other, the row ids kept;
//   (3) one workout open on both phones, ticked on each: every set is kept, whichever build merges;
//   (4) a workout finished on the older phone while this one ticked one more: the extra set joins the saved session
//       once, last, no set counted twice;
//   (5) a workout finished on this phone while the older one ticked one more: closed on both, the session alike on
//       both, that set in it;
//   (6) a lift's unit and the scale's (2.66), and the style (2.77.1), reach the older phone, are kept there through its
//       own edits and come back, with nothing more written; Standard picked again reaches it too.
//   (8) a lift planned as more than one kind of set (2.98), or with an all-out last set: from then on, and not before, the
//       account asks for this build, so a phone on 2.97.1 stops, says to update, writes nothing and keeps its log. A phone
//       on 2.98 reads such a plan and goes on saving;
//   (9) beside a phone on 2.98: a goal set here (3.0 keeps the day it was set, which 2.98 drops): from then on, and not
//       before, the account asks for 3.0, and the phone on 2.98 stops the same way; one on 3.0 goes on saving;
//   (10) beside a phone on 3.0: Plan's sections put in another order here, which 3.0 drops: from then on, and not before,
//       the account asks for this build, the phone on 3.0 stops the same way, and the order stands.
// And on one phone with no account:
//   (7) the update from 2.69: a tab that takes it reads the log as it is and writes nothing it did not change, so a
//       delete or an Undo made on 2.69 stands, in two tabs.
// What a phone on a build before 2.96 saved in its account is tests/old-accounts.js's: the account takes nothing more
// from one once it has moved.
// `node tests/mixed.js <older page>` runs (1) to (6) against another build; this build is index.html, or IRONLOG_FILE.
const { open, tab, engine } = require('./h');
const { pageAccount } = require('./pageaccount');
const fails = []; const check = (c, m, x) => { if (!c) { fails.push(m); console.log('FAIL', m, x !== undefined ? JSON.stringify(x).slice(0, 800) : ''); } else console.log('ok  ', m); };
const wait = ms => new Promise(r => setTimeout(r, ms));
const OLDER = process.argv[2] ? [process.argv[2]] : ['baselines/r158.html', 'baselines/r157.html', 'baselines/r156.html', 'baselines/r154.html'];
// The first build that reads a plan of more than one kind of set (2.98): a phone on it goes on saving beside such a plan.
const LINES_FROM = 157;
// The first that keeps the day a goal was set (3.0).
const DATED_FROM = 158;
const CLOCK = '2026-10-21T10:00:00';

// A phone: a page of the given build, signed in to the account as uid (cloud null: no account), past the first page.
async function phone(browser, cloud, file, uid, clock = CLOCK) {
  const P = await open(file, { browser, clock, realStarter: true, setup: cloud ? cloud.setup(uid) : undefined });
  P.ev = (f, a) => P.page.evaluate(f, a);
  await P.ev(() => { const L = window.__ironlog; L.state.settings.onboarded = true; L.saveNow(); });
  P.sync = async () => { await P.ev(() => window.__ironlog.sync()); await wait(150); };
  P.flush = async () => { await P.ev(() => window.__ironlog.flush()); await wait(150); };
  // Both ways, twice: what either phone still had to say has been said.
  P.settle = async () => { for (let i = 0; i < 2; i++) { await P.flush(); await P.sync(); } };
  P.rows = () => P.ev(() => { const d = window.__ironlog.state.draft; return d ? d.ex[0].sets.map(s => ({ w: s.w, r: s.r, done: !!s.done, rid: s.rid || null })) : null; });
  P.done = async () => { const r = await P.rows(); return r ? r.filter(s => s.done).map(s => `${s.w}x${s.r}`).join(',') : '-'; };
  P.session = id => P.ev(id => { const s = window.__ironlog.state.sessions.find(x => x.id === id); return s ? s.ex.flatMap(b => b.sets.map(x => ({ w: x.w, r: x.r, rid: x.rid || null }))) : null; }, id);
  P.draftId = () => P.ev(() => (window.__ironlog.state.draft || {}).id || null);
  // Ticks row i of the first exercise, as the logger saves a tick.
  P.tick = (i, w, r) => P.ev(([i, w, r]) => { const L = window.__ironlog; const s = L.state.draft.ex[0].sets[i]; s.w = w; s.r = r; s.done = true; L.saveNow(); }, [i, w, r]);
  // Starts the first day with its first exercise only, four rows, as tests/storage-sync.js's moved two-phone sections do.
  P.start = () => P.ev(() => { const L = window.__ironlog; if (L.ui.modal) L.ACT.mClose(); L.ACT.startSession({ dataset: { day: '0', light: '0' } }); const d = L.state.draft; d.ex = d.ex.slice(0, 1); d.ex[0].sets.length = 4; d._rampAsked = true; L.saveNow(); });
  // Finishes the workout in progress with any row left unticked answered, as tests/storage-sync.js's moved two-phone sections finish.
  P.finish = async () => { await P.ev(() => { const L = window.__ironlog; L.state.draft._leftAsked = true; L.ACT.finishNow(); }); await wait(300); await P.ev(() => { const L = window.__ironlog; if (L.ui.modal) L.ACT.mClose(); }); };
  P.toast = () => P.ev(() => { const el = document.getElementById('toast'); return el && !el.hidden ? el.innerText : ''; });
  return P;
}
// A second page of a phone (tests/h.js tab) given the phone's own helpers, as the same phone.
phone.dress = async (T, P) => { const Q = Object.create(P); Q.page = T.page; Q.errors = T.errors; Q.ev = (f, a) => T.page.evaluate(f, a); Q.sync = async () => { await Q.ev(() => window.__ironlog.sync()); await wait(150); }; Q.flush = async () => { await Q.ev(() => window.__ironlog.flush()); await wait(150); }; Q.settle = async () => { for (let i = 0; i < 2; i++) { await Q.flush(); await Q.sync(); } }; return Q; };
const plain = rows => (rows || []).map(s => `${s.w}x${s.r}`).join(',');

/** (1) to (6): this build and an older one, `OLD`, on one account; the phones it opened. */
async function beside(browser, OLD) {
  const said = OLD.match(/r\d+/)[0], ok = (c, m, x) => check(c, `${said}: ${m}`, x);
  const pages = [];
  const cloud = pageAccount();
  const N = await phone(browser, cloud, 'index.html', 'u1'); pages.push(N);
  await wait(900);

  // ---- (1) A log made on this build: a workout ticked and finished, so its sets carry row ids.
  await N.start(); await N.tick(0, 100, 8); await N.tick(1, 100, 8); await N.tick(2, 100, 7);
  const s1 = await N.draftId();
  await N.finish(); await N.settle();
  const n1 = await N.session(s1);
  ok(n1 && n1.length === 3 && n1.every(x => typeof x.rid === 'string'), 'set up: a workout finished on this build is saved with a row id on every set', n1);
  const O = await phone(browser, cloud, OLD, 'u1'); pages.push(O);
  await wait(1500); await O.settle();
  const o1 = await O.session(s1);
  ok(o1 && plain(o1) === plain(n1) && o1.map(x => x.rid).join() === n1.map(x => x.rid).join(), 'the older build holds the session whole, each set\'s row id kept', { o1, n1 });
  const before = JSON.stringify(cloud.rows('u1')), w0 = cloud.writes.length;
  await O.settle(); await N.settle(); await O.settle();
  ok(JSON.stringify(cloud.rows('u1')) === before && cloud.writes.length === w0, 'syncing back and forth writes nothing more: both builds read every record the same', cloud.writes.slice(w0));

  // ---- (2) An edit on either phone reaches the other, the row ids kept.
  await O.ev(id => { const L = window.__ironlog; const s = L.state.sessions.find(x => x.id === id); s.ex[0].sets[2].r = 6; L.invalidate(); L.saveNow(); }, s1);
  await O.settle(); await N.settle();
  const n2 = await N.session(s1);
  ok(n2 && plain(n2) === '100x8,100x8,100x6' && n2.map(x => x.rid).join() === n1.map(x => x.rid).join(), 'a set edited on the older build reaches this one, its row id kept', n2);
  await N.ev(id => { const L = window.__ironlog; const s = L.state.sessions.find(x => x.id === id); s.ex[0].sets[0].w = 102.5; L.invalidate(); L.saveNow(); }, s1);
  await N.settle(); await O.settle();
  const o2 = await O.session(s1);
  ok(o2 && plain(o2) === '102.5x8,100x8,100x6' && o2.map(x => x.rid).join() === n1.map(x => x.rid).join(), 'and one edited on this build reaches the older one', o2);

  // ---- (3) One workout open on both phones.
  await N.start(); await N.settle(); await O.settle();
  const w3 = await N.draftId();
  ok((await O.draftId()) === w3 && (await O.rows()).every(s => typeof s.rid === 'string'), 'the older build holds this build\'s workout in progress, its rows\' ids kept', await O.rows());
  // The older phone ticks and sends first; this one, not having pulled, ticks another row and merges set by set.
  await O.tick(1, 80, 10); await O.flush();
  await N.tick(0, 80, 12); await N.flush();
  await N.settle(); await O.settle();
  ok((await N.done()) === '80x12,80x10' && (await O.done()) === '80x12,80x10', 'ticked on the older phone first, then on this one: this build merges set by set and both phones hold both sets', { N: await N.done(), O: await O.done() });
  // The older build adds a row of its own (no row id) and ticks it; this one ticks another row meanwhile.
  await O.ev(() => { const L = window.__ironlog; L.ACT.sAdd({ dataset: { b: '0' } }); const b = L.state.draft.ex[0]; const s = b.sets[b.sets.length - 1]; s.w = 80; s.r = 8; s.done = true; L.saveNow(); }); await O.flush();
  await N.tick(2, 80, 9); await N.flush();
  await N.settle(); await O.settle();
  const r3 = await N.rows();
  ok((await N.done()) === (await O.done()) && (await N.done()).split(',').sort().join() === ['80x12', '80x10', '80x9', '80x8'].sort().join() && r3.length === 5, 'a row the older build added, without an id, and a row ticked here meanwhile: every set kept once', { N: await N.done(), O: await O.done(), rows: r3 });
  // The other order: this phone sends first, then the older one, not having pulled, ticks and sends.
  await N.tick(3, 80, 7); await N.flush();
  await O.ev(() => { const L = window.__ironlog; const b = L.state.draft.ex[0]; b.sets[1].rir = 1; L.saveNow(); }); await O.flush();
  await N.settle(); await O.settle();
  const rir = P => P.ev(() => window.__ironlog.state.draft.ex[0].sets[1].rir);
  ok((await N.done()) === (await O.done()) && (await N.done()).includes('80x7') && (await rir(N)) === 1 && (await rir(O)) === 1, 'the older build merges a workout set by set too: the edit here and the one made there without pulling are both kept, on both phones', { N: await N.done(), O: await O.done(), rir: [await rir(N), await rir(O)] });

  // ---- (4) Finished on the older phone while this one ticked one more: the set joins the saved session once.
  await N.settle(); await O.settle();
  const had = (await O.rows()).filter(s => s.done).length;
  await O.finish(); await O.flush();
  await N.ev(() => { const L = window.__ironlog; const b = L.state.draft.ex[0]; b.sets.push({ w: 90, r: 5, rir: null, warm: false, drop: false, done: true, rid: 'r-n-extra' }); L.saveNow(); });
  await N.flush(); await wait(1600); await N.flush(); await N.settle(); await O.settle();
  const j4 = await N.session(w3), o4 = await O.session(w3);
  ok(!(await N.draftId()) && j4 && j4.length === had + 1 && j4.filter(x => x.w === 90 && x.r === 5).length === 1, 'finished on the older phone while this one ticked one more: the set joins the session, every set once', { had, j4 });
  ok(o4 && plain(o4) === plain(j4), 'and the older phone holds the joined session', { o4, j4 });
  const at = j4 ? j4.findIndex(x => x.w === 90 && x.r === 5) : -1;
  ok(at === j4.length - 1, 'the set ticked last is the session\'s last set', { at, j4 });

  // ---- (5) Finished on this phone while the older one ticked one more: closed stays closed, the set kept.
  await N.start(); await N.tick(0, 70, 10); await N.settle(); await O.settle();
  const w5 = await N.draftId();
  ok((await O.draftId()) === w5, 'set up: the older phone holds the new workout');
  await N.finish(); await N.flush();
  await O.tick(1, 70, 9); await O.flush();
  for (let i = 0; i < 3; i++) { await N.settle(); await O.settle(); await wait(400); }
  const n5 = await N.session(w5), o5 = await O.session(w5);
  ok(!(await N.draftId()) && !(await O.draftId()), 'finished here while the older phone ticked one more: the workout is closed on both phones', { N: await N.draftId(), O: await O.draftId() });
  ok(n5 && o5 && plain(n5) === plain(o5) && plain(n5) === '70x10,70x9', 'both phones hold the session alike, the set ticked there in it, once', { n5, o5 });
  const w1 = cloud.writes.length; await N.settle(); await O.settle(); await N.settle();
  ok(cloud.writes.length === w1, 'and the two phones then write nothing more', cloud.writes.slice(w1));

  // ---- (6) A lift's unit and the scale's (2.66, 390's Release B), set on this phone: the older phone keeps them among the
  // fields it does not know (keepExtra), sends them back with its own edits, and the two then write nothing more.
  await N.ev(() => { const L = window.__ironlog; const e = L.state.exercises.find(x => x.id === 'bench'); e.unit = 'kg'; L.state.settings.bwUnit = 'kg'; L.saveNow(); });
  for (let i = 0; i < 2; i++) { await N.settle(); await O.settle(); }
  const ou = await O.ev(() => (window.__ironlog.state.exercises.find(x => x.id === 'bench') || {}).unit || null);
  const keys0 = await N.ev(() => Object.keys(window.__ironlog.state.settings).join());
  await O.ev(() => { const L = window.__ironlog; const e = L.state.exercises.find(x => x.id === 'bench'); e.note = 'older phone'; L.state.settings.theme = 'dark'; L.saveNow(); });
  for (let i = 0; i < 2; i++) { await O.settle(); await N.settle(); }
  const nu = await N.ev(() => { const e = window.__ironlog.state.exercises.find(x => x.id === 'bench'); return e ? [e.unit || null, e.note] : null; });
  ok(ou === 'kg' && nu && nu[0] === 'kg' && nu[1] === 'older phone', 'a lift\'s unit set on this build is kept by the older phone and comes back with that phone\'s edit to the lift', { ou, nu });
  const sn = await N.ev(() => ({ bw: window.__ironlog.state.settings.bwUnit || null, theme: window.__ironlog.state.settings.theme, keys: Object.keys(window.__ironlog.state.settings).join() }));
  ok(sn.bw === 'kg' && sn.theme === 'dark' && sn.keys === keys0, 'the scale\'s unit too, through the older phone\'s edit to the settings, its key where it stood', { sn, keys0 });
  const w6 = cloud.writes.length; await N.settle(); await O.settle(); await N.settle();
  ok(cloud.writes.length === w6, 'and the two phones then write nothing more', cloud.writes.slice(w6));

  // ---- (6, continued) Sunset Coast's style (2.77.1), picked on this phone: the older phone keeps it among the settings it does not
  // know, sends it back with its own edit to the settings, its key where it stood; Standard picked here then reaches it, and
  // the two write nothing more.
  await N.ev(() => { const L = window.__ironlog; L.state.settings.style = 'sunset'; L.saveNow(); });
  for (let i = 0; i < 2; i++) { await N.settle(); await O.settle(); }
  const os = await O.ev(() => window.__ironlog.state.settings.style || null);
  const keys7 = await N.ev(() => Object.keys(window.__ironlog.state.settings).join());
  await O.ev(() => { const L = window.__ironlog; L.state.settings.theme = 'light'; L.saveNow(); });
  for (let i = 0; i < 2; i++) { await O.settle(); await N.settle(); }
  const ns = await N.ev(() => ({ style: window.__ironlog.state.settings.style || null, page: document.documentElement.dataset.style || null, theme: window.__ironlog.state.settings.theme, keys: Object.keys(window.__ironlog.state.settings).join() }));
  ok(os === 'sunset' && ns.style === 'sunset' && ns.theme === 'light' && ns.keys === keys7, 'the style picked here is kept by the older phone and comes back through its edit to the settings, its key where it stood', { os, ns, keys7 });
  await N.ev(() => { const L = window.__ironlog; delete L.state.settings.style; L.saveNow(); L.render(); });
  for (let i = 0; i < 2; i++) { await N.settle(); await O.settle(); }
  const back7 = { o: await O.ev(() => 'style' in window.__ironlog.state.settings), n: await N.ev(() => 'style' in window.__ironlog.state.settings) };
  ok(!back7.o && !back7.n, 'Standard picked here reaches the older phone: neither keeps the style', back7);
  const w7 = cloud.writes.length; await N.settle(); await O.settle(); await N.settle();
  ok(cloud.writes.length === w7, 'and the two phones then write nothing more', cloud.writes.slice(w7));

  // ---- (8) The first plan with more than one kind of set, picked by taps on this phone: the account asks for this build.
  const asks = () => { const r = cloud.rows('u1').find(x => x.kind === 'meta' && x.id === 'layout'); return r ? JSON.parse(r.body).level : null; };
  const said8 = P => P.ev(() => { const c = window.__ironlog.cloudState(); return [c.status, c.err || '']; });
  const was8 = asks(), now8 = [await said8(N), await said8(O)];
  ok(was8 === 4 && now8.every(x => x[0] === 'synced'), 'while every lift has plain sets, the account asks for no newer build and both phones are saved', { was8, now8 });
  // 3.0: Plan's days are folded, so the lift's day is opened by its head first.
  const [uid, did] = await N.ev(() => { const L = window.__ironlog; const d = L.state.routines.find(r => r.id === L.state.activeRoutineId).days.find(d => d.items.length); L.ui.tab = 'program'; L.ui.pages = []; L.render(); return [d.items[0].uid, d.id]; });
  await N.page.locator(`#view .pdh[data-act="dFold"][data-id="${did}"]`).click(); await wait(200);
  await N.page.locator(`#view [data-act="toggleItem"][data-uid="${uid}"]`).first().click(); await wait(200);
  await N.page.locator(`#view [data-act="styleOpen"][data-uid="${uid}"]`).click(); await wait(250);
  await N.page.locator('#modal [data-act="stylePick"][data-k="heavy"]').click(); await wait(250);
  await N.settle();
  const reads = Number(said.slice(1)) >= LINES_FROM;
  // What the older phone says and keeps once it has synced and something is typed on it.
  const typed8 = async word => {
    const w = cloud.writes.length, log = await O.ev(() => window.__ironlog.state.sessions.length);
    await O.settle(); await O.ev(word => { const L = window.__ironlog; L.state.settings.userName = word; L.saveNow(); }, word); await O.settle();
    return { w, log, o: { said: await said8(O), log: await O.ev(() => [window.__ironlog.state.sessions.length, window.__ironlog.state.settings.userName]) } };
  };
  if (!reads) {
  const w8 = cloud.writes.length, log8 = await O.ev(() => window.__ironlog.state.sessions.length);
  await O.settle(); await O.ev(() => { const L = window.__ironlog; L.state.settings.userName = 'typed after'; L.saveNow(); }); await O.settle();
  const o8 = { said: await said8(O), log: await O.ev(() => [window.__ironlog.state.sessions.length, window.__ironlog.state.settings.userName]) };
  ok(asks() === 5 && o8.said[0] === 'offline' && /^Update the app to keep saving to your account\. Your log stays on this phone\.$/.test(o8.said[1]) && cloud.writes.length === w8 && o8.log.join() === `${log8},typed after`, 'one lift set to "Heavy, Then Lighter" here: the older phone stops, says to update, writes nothing, and keeps its log and what is typed on it', { level: asks(), o8, wrote: cloud.writes.slice(w8) });
  } else {
    // A phone on 2.98 reads such a plan: it goes on saving, and what is typed on it reaches this phone.
    const t = await typed8('typed after'); await N.settle();
    const here = await N.ev(() => window.__ironlog.state.settings.userName);
    ok(asks() === 5 && t.o.said[0] === 'synced' && cloud.writes.length > t.w && here === 'typed after', 'one lift set to "Heavy, Then Lighter" here: a phone on 2.98, which reads such a plan, goes on saving, and what is typed on it reaches this one', { level: asks(), t, here });
  }
  // Back to plain sets, the account goes on asking: a workout done on the plan is in the log.
  await N.ev(uid => { const L = window.__ironlog; L.act(() => { const it = L.state.routines.flatMap(r => r.days).flatMap(d => d.items).find(i => i.uid === uid); delete it.sp; }); }, uid); await N.settle();
  ok(asks() === 5 && (await said8(N))[0] === 'synced', 'and it is never asked to take less again', { level: asks(), said: await said8(N) });
  if (reads) {
    /* ---- (9) What 3.0 keeps that 2.98 drops (the day a goal was set): a goal set by taps on this phone, and from then
       on, not before, the account asks for this build, so the phone on 2.98 stops, says to update, writes nothing and
       keeps its log. */
    const ex9 = await N.ev(() => { const L = window.__ironlog; return L.state.routines.find(r => r.id === L.state.activeRoutineId).days.find(d => d.items.length).items[0].exId; });
    await N.ev(ex => window.__ironlog.ACT.goalOpen({ dataset: { ex } }), ex9); await wait(250);
    await N.page.fill('#goalW', '100'); await N.page.fill('#goalR', '5'); await N.page.click('#modal [data-act="goalSave"]'); await wait(250);
    await N.settle();
    const level9 = await N.ev(() => window.__ironlog.levelNeeded());
    const dated = Number(said.slice(1)) >= DATED_FROM;
    const t = await typed8('typed later');
    if (dated) ok(asks() === level9 && level9 > 5 && t.o.said[0] === 'synced' && cloud.writes.length > t.w, '(9) a goal set here: a phone on 3.0, which keeps its day, goes on saving', { level: asks(), t });
    else ok(asks() === level9 && level9 > 5 && t.o.said[0] === 'offline' && /^Update the app to keep saving to your account\. Your log stays on this phone\.$/.test(t.o.said[1]) && cloud.writes.length === t.w && t.o.log.join() === `${t.log},typed later`, '(9) a goal set here, whose day 2.98 would drop: the phone on 2.98 stops, says to update, writes nothing, and keeps its log and what is typed on it', { level: asks(), level9, t, wrote: cloud.writes.slice(t.w) });
    await N.ev(ex => { const L = window.__ironlog; L.ACT.goalOpen({ dataset: { ex } }); }, ex9); await wait(250);
    await N.page.click('#modal [data-act="goalClear"]'); await wait(250); await N.settle();
    ok(asks() === level9 && (await said8(N))[0] === 'synced', '(9) the goal removed, the account goes on asking for as much', { level: asks(), said: await said8(N) });
    if (dated) {
      // ---- (10) Plan's sections moved by taps on this phone, in "Edit Sections" at its foot: "Exercise Library" one up.
      await N.ev(() => { const L = window.__ironlog; L.ui.tab = 'program'; L.ui.pages = []; L.render(); }); await wait(200);
      await N.page.click('#moreLine [data-act="secEdit"]'); await wait(250);
      await N.page.click('#secList [data-mkey="library"] [data-by="-1"]'); await wait(250);
      await N.settle();
      const plan = () => N.ev(() => (window.__ironlog.state.settings.secOrder.program || []).join()), set = await plan(), top = await N.ev(() => window.__ironlog.rowsLevel);
      const t10 = await typed8('typed on 3.0'); await N.settle();
      ok(asks() === top && top > level9 && t10.o.said[0] === 'offline' && /^Update the app to keep saving to your account\. Your log stays on this phone\.$/.test(t10.o.said[1]) && cloud.writes.length === t10.w && t10.o.log.join() === `${t10.log},typed on 3.0`, '(10) a section of Plan moved here, whose order 3.0 would drop: the phone on 3.0 stops, says to update, writes nothing, and keeps its log', { level: asks(), t10 });
      ok(/library,pvol/.test(set) && (await plan()) === set && (await said8(N))[0] === 'synced', '(10) and the order stands here', { set, now: await plan() });
    }
  }
  return pages;
}

(async () => {
  const browser = await engine.launch(), pages = [], ok = check;
  for (const OLD of OLDER) pages.push(...(await beside(browser, OLD)));

  /* ---- (7) The update from 2.69 (baselines/r115.html), no account. A tab that takes the update reads the log as it is
     (a session names its machine when saved or picked, and a change names those it would move, normalize.ts
     keepMachines) and writes nothing it did not change, so what a tab still on 2.69 did stands: a delete (REV24-3),
     and Undo of a step 2.69 kept takes back all it did (REV24-5). */
  {
    const R115 = 'baselines/r115.html', LB = 0.45359237;
    const seedLog = P => P.ev(LB => {
      const L = window.__ironlog; const S = L.state;
      S.settings.onboarded = true; S.settings.unit = 'lb'; S.settings.lastExport = '2026-10-21';
      const mk = (id, date, exId, w, rs) => ({ id, date, dayIdx: 0, dayName: 'Day 1', notes: '', ex: [{ exId, rr: [8, 12], sets: rs.map(r => ({ w: w * LB, r, rir: 2, done: true })) }] });
      S.sessions = [mk('m1', '2026-10-03', 'machPress', 200, [11, 11, 10]), mk('f1', '2026-10-06', 'bench', 185, [8, 8, 7]), mk('m2', '2026-10-10', 'machPress', 200, [11, 11, 11]), mk('m3', '2026-10-17', 'machPress', 205, [10, 10, 9])];
      L.state = L.normalize(S); L.invalidate(); L.saveNow();
    }, LB);
    // The update: this page closed and the app opened again on this build, its storage kept.
    const update = async P => { await P.page.close(); const Q = await phone.dress(await tab(P, 'index.html'), P); await wait(600); return Q; };
    const ids = P => P.ev(() => window.__ironlog.state.sessions.map(x => x.id).sort().join(' '));
    // (a) One phone, two tabs: tab 1 takes the update, tab 2 is still the 2.69 page and deletes Oct 17's session.
    const T0 = await phone(browser, null, R115, null); pages.push(T0);
    await seedLog(T0);
    const T2 = await tab(T0, R115); T2.ev = (f, a) => T2.page.evaluate(f, a); pages.push(T2);
    const T1 = await update(T0); pages.push(T1);
    await wait(400);
    await T2.ev(() => { const L = window.__ironlog; L.ACT.histDel({ dataset: { id: 'm3' } }); });
    await wait(200); await T2.ev(() => { const L = window.__ironlog; if (L.ui.modal) L.ACT.mOk(); }); await wait(800);
    const tabs = [await ids(T1), await ids(T2), await T1.ev(() => window.__ironlog.state.trash.map(t => t.id).join())];
    ok(tabs[0] === 'f1 m1 m2' && tabs[1] === 'f1 m1 m2' && tabs[2] === 'm3', '(7) a tab still on 2.69 deletes a chest press session after the other tab updated: it stays deleted in both, in Recently Deleted (REV24-3)', tabs);
    // (b) Five sessions imported on 2.69 (three chest press), the app then updated: Settings' Undo takes back all five.
    const U0 = await phone(browser, null, R115, null); pages.push(U0);
    await U0.ev(LB => {
      const L = window.__ironlog; const S = L.state; S.settings.onboarded = true; S.settings.unit = 'lb';
      L.state = L.normalize(S); L.saveNow();
      const mk = (id, date, exId, w) => ({ id, date, dayIdx: 0, dayName: 'Imported', notes: '', ex: [{ exId, rr: [8, 12], sets: [10, 10, 9].map(r => ({ w: w * LB, r, rir: 2, done: true })) }] });
      L.act(() => { L.state.sessions.push(mk('i1', '2026-10-03', 'machPress', 200), mk('i2', '2026-10-06', 'bench', 185), mk('i3', '2026-10-10', 'machPress', 200), mk('i4', '2026-10-13', 'bench', 185), mk('i5', '2026-10-17', 'machPress', 205)); }, { undo: true });
      L.toast('Imported 5 sessions', true);
    }, LB);
    await wait(300);
    const U = await update(U0); pages.push(U);
    const before = await ids(U);
    // 3.0: Undo is on Settings' "Your Data" page.
    await U.ev(() => { const L = window.__ironlog; L.ui.tab = 'settings'; L.ui.pages = []; L.render(); L.ACT.setOpen({ dataset: { g: 'data' } }); });
    await wait(200);
    await U.page.click('#view [data-act="undo"]'); await wait(400);
    ok(before === 'i1 i2 i3 i4 i5' && (await ids(U)) === '', '(7) Undo of an import made on 2.69, after the update, takes back every session it brought in, the machine lifts\' too (REV24-5)', { before, after: await ids(U) });
    // (c) One phone, two tabs, both on this build after the update from 2.69; Erase everything in tab 2: no session
    // comes back from tab 1, which never saved since the update (REV24-3).
    const W0 = await phone(browser, null, R115, null); pages.push(W0);
    await seedLog(W0); await wait(300);
    const W1 = await update(W0); pages.push(W1);
    const W2 = await tab(W1, 'index.html'); W2.ev = (f, a) => W2.page.evaluate(f, a); pages.push(W2);
    await wait(500);
    const both = [await ids(W1), await ids(W2)];
    // 3.0: "Erase Everything" is on Settings' "More" page.
    await W2.ev(() => { const L = window.__ironlog; L.ui.tab = 'settings'; L.ui.pages = []; L.render(); L.ACT.setOpen({ dataset: { g: 'more' } }); }); await wait(200);
    await W2.page.click('#view [data-act="resetAll"]'); await wait(300); await W2.page.click('#modal [data-act="mOk"]'); await wait(1500);
    const erased = [await ids(W1), await ids(W2), await W1.ev(() => JSON.parse(__stored()).sessions.length)];
    ok(both[0] === 'f1 m1 m2 m3' && both[1] === both[0] && erased[0] === '' && erased[1] === '' && erased[2] === 0, '(7) two tabs on this build after the update: Erase Everything in one leaves no session in either, nor on the phone (REV24-3)', { both, erased });
  }

  const errors = pages.flatMap(P => P.errors);
  ok(!errors.length, 'no page errors', errors.slice(0, 4));
  await browser.close();
  console.log(fails.length ? `${fails.length} FAILED` : 'ALL PASS');
  process.exit(fails.length ? 1 : 0);
})().catch(e => { console.log('FAIL crash', e && e.stack || e); process.exit(1); });
