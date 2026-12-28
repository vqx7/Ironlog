// Saving and sync on the built app against the stand-in account server (tests/fake-supabase.js): the rules whose
// checks need the real account service, its sign-in sheet, its callbacks and its sign-out (the spec "Saving and sync",
// S-1 to S-33, in the project's claude/ironlog-spec-storage-sync-draft2.md; tests/storage-sync.js holds the rest, and
// tests/accounts.js the account itself). Each section is a suite moved here in 2.51 with every check kept, each
// check named with its rule; the header of each says what it was written to show and on which build it failed.
// ACCOUNT_ONLY=r55b,r80b runs some sections.
const fs = require('fs');
const os = require('os');
const path = require('path');
const { execFileSync } = require('child_process');
const H = require('./h');
const { start, quietHibp } = require('./fake-supabase');
const { NET_MS } = require('../scripts/config');
const fails = [];
const okTop = (c, m, x) => { if (!c) { fails.push(m); console.log('FAIL', m, x !== undefined ? JSON.stringify(x).slice(0, 1200) : ''); } else console.log('ok  ', m); return !!c; };
const okAs = rule => (c, m, x) => okTop(c, `${rule}: ${m}`, x);
const wait = ms => new Promise(r => setTimeout(r, ms));
const SRC = process.argv[2] || (H.build(), path.join(__dirname, '..', 'dist'));
const ONLY = process.env.ACCOUNT_ONLY ? process.env.ACCOUNT_ONLY.split(',') : null;

/* ---------- S-13: a first sign-in on a phone that already holds a log (moved from tests/r55b.js in 2.51, every check kept) ----------
   r55b: a first sign-in on a phone that already holds a log, from the journey
   audit of r54 (PENDING 324): the standalone build against the stand-in
   Supabase server (tests/fake-supabase.js), as tests/accounts.js runs it. Each
   case fails on r54 (`node tests/r55b.js <a dist folder built from r54>`)
   and was the same on r53:
     - a new phone's first run (a workout finished, a workout in progress, a
       weigh-in typed on Set up), signed in to an account with a log without
       the app being reopened first: kept and merged, where r54 replaced it
       with the account's copy because the phone had held nothing when the
       app started;
     - the merge offers no Undo: undoing it put the phone's own copy back as
       the truth, and the next sync deleted the account's other sessions on
       every device;
     - demo data on the phone never goes into the account;
     - a problem report opened signed out comes back after signing in from it;
     - from the independent review of r55: demo data stays out of an empty
       account too, a routine built before a first sign-in is kept, and of two
       workouts in progress the other device's ticked sets are saved.
     - from the second review of r55 (each failing on the build it reviewed,
       `node tests/r55b.js <a dist folder built from 3825898>`): a backup
       restored or demo data loaded while signed out keeping a copy forgets the
       sync notes, so signing back in deletes nothing and uploads no demo data;
       the other device's workout kept at a first sign-in keeps its check-in,
       its start and its cardio, and is in that device's History once after it
       is finished there.
*/
async function from_r55b() {
  let ok = okAs('S-13');
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'ironlog-r55b-'));
  fs.cpSync(SRC, tmp, { recursive: true });
    const fake = await start(tmp);
    const ip = path.join(tmp, 'index.html');
    fs.writeFileSync(ip, H.cspFix(fs.readFileSync(ip, 'utf8').replace(/"url":"https:\/\/[a-z0-9]+\.supabase\.co"/, `"url":"${fake.base}"`), fake.base));
    const APP = fake.base + '/ironlog/';
    const browser = await H.engine.launch();
    const errors = [];
    async function device() {
      const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, serviceWorkers: 'block' });
      await quietHibp(ctx);
      const page = await ctx.newPage();
      page.on('pageerror', e => errors.push('page error: ' + e.message));
      page.on('console', m => { if (m.type() === 'error' && !/Failed to load resource|status of 4\d\d/.test(m.text())) errors.push('console: ' + m.text()); });
      const ready = () => page.waitForFunction(() => window.__ironlog && window.__libs && window.__libs.chart, null, { timeout: 15000 });
      await page.goto(APP); await ready();
      await page.evaluate(() => { localStorage.setItem('ironlog.v1.installLater', '1'); localStorage.setItem('ironlog.v1.tipWake', '1'); });
      const D = { ctx, page, ev: (f, a) => page.evaluate(f, a) };
      D.reload = async () => { await page.reload(); await ready(); await wait(800); };
      D.synced = () => page.waitForFunction(() => { const c = window.__ironlog.cloudState(); return c.on && c.status === 'synced'; }, null, { timeout: 15000 }).then(() => true, () => false);
      D.toast = () => page.evaluate(() => { const t = document.getElementById('toast'); return t && !t.hidden ? { text: t.innerText.replace(/\s+/g, ' '), undo: !!t.querySelector('[data-act="undo"]') } : null; });
      /* The message that matches, once it shows: since 2.48 news from sync waits for the sign-in's own message ("Signed in.
         Saving your log to your account.") to go, and is never lost (toast.ts, NEW-118), so it is read when it comes, up to 8 s. */
      D.toastWait = async re => { let t = null; for (let k = 0; k < 40; k++) { t = await D.toast(); if (t && re.test(t.text)) return t; await wait(200); } return t; };
      D.signIn = async (email) => {
        const ob = await page.evaluate(() => { const p = document.getElementById('obPage'); return p ? p.dataset.step : null; });
        if (ob) { if (await page.$('#obPage [data-act="obAcctBack"]')) { await page.click('#obPage [data-act="obAcctBack"]'); await wait(200); } await page.click('#obPage [data-act="acctOpen"][data-mode="signin"]'); }
        else { await page.click('#saveState'); await wait(200); await page.click('#modal [data-act="acctOpen"][data-mode="signin"]'); }
        await wait(200);
        await page.fill('#modal [data-abind="email"]', email); await page.fill('#modal [data-abind="pw"]', 'correct horse 9');
        await page.click('#modal [data-act="acctSubmit"]');
        await page.waitForFunction(() => { const m = window.__ironlog.ui.modal; return !m || !m.busy; }, null, { timeout: 10000 });
        await D.synced(); await wait(1500);
      };
      return D;
    }
    const docs = (email, pre) => { const u = fake.users.get(email); return u ? fake.saved().filter(r => r.user_id === u.id && new RegExp('/' + pre + '-\\d').test(r.path)) : []; };
    const sessIn = email => docs(email, 's').flatMap(r => { try { return (JSON.parse(r.data.json).sessions || []).map(s => (s.demo ? 'demo' : s.id)); } catch (e) { return []; } });
    const bwIn = email => docs(email, 'b').flatMap(r => { try { return (JSON.parse(r.data.json).bodyweights || []).map(b => (b.demo ? 'demo' : b.date)); } catch (e) { return []; } });
    const mk = (id, date, name) => ({ id, date, dayIdx: 0, dayId: null, dayName: name, routineId: '', free: true, notes: '', ex: [{ exId: 'bench', sets: [{ w: 100, r: 5, rir: 2, warm: false, drop: false }] }] });
    // An account with a log, made on another phone.
    async function account(email, sessions) {
      fake.addUser(email, 'correct horse 9');
      const O = await device();
      await O.ev(s => { const L = window.__ironlog; L.state.settings.onboarded = true; L.state.sessions = s; L.state = L.normalize(L.state); L.invalidate(); L.saveNow(); L.render(); }, sessions);
      await O.signIn(email);
      return O;
    }
    // A new phone's first run: no account yet (the first page asks for none), a ready-made routine picked.
    async function firstRun() {
      const A = await device(); await wait(600);
      return A;
    }
    // A ready-made routine picked from the first page: "Pick a Routine", every one listed, the one named, "No Set Days".
    async function pickReady(D, k) {
      await D.page.click('#obPage [data-act="obDays"]'); await wait(300); await D.page.click('#obPage [data-act="obAll"]'); await wait(300);
      await D.page.click(`#obPage [data-act="tplPick"][data-k="${k}"]`); await D.page.click('#modal [data-act="whenAny"]'); await wait(400);
    }
    // A weigh-in on a phone with nothing logged: the first page has no field for one, so it is typed on the bodyweight sheet.
    async function weighIn(D, v) {
      await D.ev(() => window.__ironlog.ACT.bwOpen({ dataset: {} })); await wait(200);
      await D.page.fill('#bwSheetVal', v); await D.page.click('#modal [data-act="addBW"]'); await wait(300);
    }

    // ---- A workout finished on a new phone's first run, then a sign-in in the same run.
    {
      const O = await account('one@example.com', [mk('old1', '2026-10-01', 'Old phone day')]); await O.ctx.close();
      const A = await firstRun();
      await pickReady(A, 'ul4');
      await A.page.click('#view [data-act="startSession"]'); await wait(400);
      await A.page.fill('#view .sg input[data-f="w"][data-b="0"][data-s="0"]', '135'); await A.page.locator('#view .sg input[data-f="w"][data-b="0"][data-s="0"]').blur(); await wait(200);
      for (let s = 0; s < 3; s++) { await A.page.click(`#view [data-act="sDone"][data-b="0"][data-s="${s}"]`); await wait(200); }
      await A.ev(() => window.__ironlog.ACT.finish()); await wait(300);
      // With sets left "Complete Workout" opens its sheet: "Save 3 Sets" keeps what is done.
      if (await A.ev(() => { const m = window.__ironlog.ui.modal; return !!m && m.kind === 'finish'; })) { await A.page.click('#modal [data-act="finSave"]'); await wait(400); }
      for (let k = 0; k < 4 && await A.ev(() => window.__ironlog.ui.modal && window.__ironlog.ui.modal.kind === 'confirm'); k++) { await A.page.click('#modal [data-act="mOk"]'); await wait(400); }
      await A.ev(() => window.__ironlog.ACT.mClose()); await wait(200);
      const mine = await A.ev(() => window.__ironlog.state.sessions.map(s => s.id));
      await A.signIn('one@example.com');
      const after = await A.ev(() => window.__ironlog.state.sessions.map(s => s.id).sort());
      const acc = sessIn('one@example.com').sort(); const t = await A.toastWait(/now holds this phone's log too/);
      ok(mine.length === 1 && after.includes('old1') && after.includes(mine[0]) && acc.includes(mine[0]) && acc.includes('old1'), 'a workout finished on a new phone\'s first run, then signed in to an account with a log, without reopening the app: both are kept, on the phone and in the account (r54 replaced the workout with the account\'s log)', { mine, after, acc });
      ok(t && /now holds this phone's log too/.test(t.text) && !t.undo, 'the phone says it merged ("Merged" before 2.78.2), and offers no Undo (r54 offered one that deleted the account\'s sessions)', t);
      await A.ctx.close();
    }
    // ---- A workout in progress and a weigh-in typed on Set up are kept the same way.
    {
      const O = await account('two@example.com', [mk('old2', '2026-10-01', 'Old phone day')]); await O.ctx.close();
      const A = await firstRun();
      await weighIn(A, '180');
      await pickReady(A, 'ul4');
      await A.page.click('#view [data-act="startSession"]'); await wait(400);
      for (let s = 0; s < 2; s++) { await A.page.fill(`#view .sg input[data-f="w"][data-b="0"][data-s="${s}"]`, '135'); await A.page.click(`#view [data-act="sDone"][data-b="0"][data-s="${s}"]`); await wait(200); }
      const bw0 = await A.ev(() => window.__ironlog.state.bodyweights.length);
      await A.signIn('two@example.com');
      const st = await A.ev(() => { const L = window.__ironlog; const d = L.state.draft; return { draft: d ? d.ex[0].sets.filter(x => x.done).length : null, bw: L.state.bodyweights.length, sessions: L.state.sessions.map(s => s.id) }; });
      ok(bw0 === 1 && st.draft === 2 && st.bw === 1 && st.sessions.includes('old2'), 'a workout in progress (2 sets ticked) and the weigh-in typed on Set up are kept through the sign-in, beside the account\'s log (r54 lost both)', { bw0, st });
      ok(bwIn('two@example.com').length === 1, 'and the weigh-in reaches the account', bwIn('two@example.com'));
      await A.ctx.close();
    }
    // ---- Undo is not offered on a merge, and the account keeps every session of every phone.
    {
      const O = await account('three@example.com', [mk('acc1', '2026-10-01', 'Account one'), mk('acc2', '2026-10-03', 'Account two')]);
      const B = await device();
      await B.ev(s => { const L = window.__ironlog; L.state.settings.onboarded = true; L.state.sessions = s; L.state = L.normalize(L.state); L.invalidate(); L.saveNow(); }, [mk('ph1', '2026-10-05', 'Phone one')]);
      await B.reload();
      await B.signIn('three@example.com');
      const t = await B.toastWait(/now holds this phone's log too/); const undo = await B.ev(() => window.__ironlog.undoStack.length);
      await B.ev(() => window.__ironlog.flush()); await wait(800);
      await O.ev(() => window.__ironlog.sync()); await wait(1000);
      const other = await O.ev(() => window.__ironlog.state.sessions.map(s => s.id).sort().join());
      ok(t && /now holds this phone's log too/.test(t.text) && !t.undo && undo === 0 && sessIn('three@example.com').sort().join() === 'acc1,acc2,ph1' && other === 'acc1,acc2,ph1', 'a phone with its own log signs in to an account with a log: merged, no Undo offered or kept in Settings, and the account and the other phone hold all three sessions (r54\'s Undo deleted acc1 and acc2 everywhere)', { t, undo, acc: sessIn('three@example.com'), other });
      await B.ctx.close(); await O.ctx.close();
    }
    // ---- Demo data on the phone never reaches the account.
    {
      const O = await account('four@example.com', [mk('real1', '2026-10-01', 'Real day')]); await O.ctx.close();
      const A = await firstRun();
      await weighIn(A, '180');
      await A.page.click('#obPage [data-act="demoLoad"]'); await wait(200); await A.page.click('#modal [data-act="mOk"]'); await wait(600);
      await A.reload();
      const demo0 = await A.ev(() => window.__ironlog.state.sessions.filter(s => s.demo).length);
      await A.signIn('four@example.com');
      const st = await A.ev(() => { const s = window.__ironlog.state; return { demo: s.sessions.filter(x => x.demo).length, demoBw: s.bodyweights.filter(b => b.demo).length, real: s.sessions.filter(x => !x.demo).map(x => x.id).join(), bw: s.bodyweights.filter(b => !b.demo).length }; });
      const acc = sessIn('four@example.com'), accBw = bwIn('four@example.com');
      ok(demo0 > 0 && st.demo === 0 && st.demoBw === 0 && st.real === 'real1' && st.bw === 1 && !acc.includes('demo') && !accBw.includes('demo') && accBw.length === 1, 'demo data loaded on a new phone with a weigh-in typed, the app reopened, then a sign-in: the demo stays out of the phone\'s log and the account, the weigh-in is kept (r54 uploaded ' + demo0 + ' demo sessions)', { demo0, st, acc: acc.filter(x => x === 'demo').length, accBw });
      await A.ctx.close();
    }

    // The independent review of r55 (each found on r55 and on r54 too).
    const draftOf = D => D.ev(() => { const d = window.__ironlog.state.draft; return d ? { id: d.id, name: d.dayName, done: d.ex.reduce((a, b) => a + b.sets.filter(x => x.done).length, 0) } : null; });
    // "Complete Workout" with sets left opens its sheet, where "Save N Sets" keeps what is done; any question after it is answered.
    const answer = async D => { if (await D.ev(() => { const m = window.__ironlog.ui.modal; return !!m && m.kind === 'finish'; })) { await D.page.click('#modal [data-act="finSave"]'); await wait(300); } for (let k = 0; k < 3 && await D.ev(() => window.__ironlog.ui.modal && window.__ironlog.ui.modal.kind === 'confirm'); k++) { await D.page.click('#modal [data-act="mOk"]'); await wait(300); } };
    // ---- Demo data on a phone, then a sign-in to a new account with nothing in it: the demo stays out of it too.
    {
      fake.addUser('six@example.com', 'correct horse 9');
      const A = await firstRun();
      await A.page.click('#obPage [data-act="demoLoad"]'); await wait(200); await A.page.click('#modal [data-act="mOk"]'); await wait(600);
      const demo0 = await A.ev(() => window.__ironlog.state.sessions.filter(s => s.demo).length);
      await A.signIn('six@example.com');
      const acc = sessIn('six@example.com'), bw = bwIn('six@example.com');
      const ph = await A.ev(() => window.__ironlog.state.sessions.filter(s => s.demo).length);
      ok(demo0 > 0 && !acc.includes('demo') && !bw.includes('demo') && ph === 0, 'demo data loaded on a new phone, then a sign-in to an empty account: none of it reaches the account, and the phone says it was cleared (r54 and the reviewed r55 uploaded the demo\'s ' + demo0 + ' sessions)', { demo0, acc: acc.length, accDemo: acc.filter(x => x === 'demo').length, phone: ph });
      await A.ctx.close();
    }
    // ---- A routine built on a new phone, nothing logged, then a sign-in to an account with a log: the routine is kept beside the account's.
    {
      const O = await account('seven@example.com', [mk('acc7', '2026-10-01', 'Old phone day')]); await O.ctx.close();
      const A = await firstRun();
      // "Build Your Own": named and made, then a lift added to its first workout from the library.
      await A.page.click('#obPage [data-act="rNew"]'); await wait(300); await A.page.fill('#modal [data-nb="name"]', 'My new plan'); await A.page.click('#modal [data-act="rNewSave"]'); await wait(400);
      await A.page.click('.pd .pb [data-act="pickDay"]'); await wait(300); await A.page.fill('#pickQ', 'bench'); await wait(200); await A.page.click('#modal .nav.lb .ib'); await wait(200); await A.page.click('#modal [data-act="mClose"]'); await wait(200);
      await A.ev(() => window.__ironlog.saveNow());
      await A.signIn('seven@example.com');
      const after = await A.ev(() => { const s = window.__ironlog.state; return { routines: s.routines.map(r => r.name), sessions: s.sessions.map(x => x.id) }; });
      await A.ev(() => window.__ironlog.flush()); await wait(800);
      const core = (() => { const u = fake.users.get('seven@example.com'); const r = fake.saved().find(x => x.user_id === u.id && /\/core$/.test(x.path)); return r ? JSON.parse(r.data.json) : null; })();
      ok(after.routines.includes('My new plan') && after.sessions.includes('acc7') && core && core.routines.some(r => r.name === 'My new plan'), 'a routine built on a new phone with nothing logged, then a sign-in to an account with a log: it is kept, beside the account\'s log, and synced (r54 replaced it with the account\'s copy)', { after, account: core && core.routines.map(r => r.name) });
      await A.ctx.close();
    }
    // ---- A workout in progress on each of two phones at a first sign-in: neither's ticked sets are lost.
    {
      const O = await account('eight@example.com', [mk('acc8', '2026-10-01', 'Old phone day')]);
      await O.ev(() => { const L = window.__ironlog; L.ui.tab = 'today'; L.ui.pages = []; L.render(); });
      await O.page.click('#view [data-act="startSession"]'); await wait(400);
      for (let s = 0; s < 2; s++) { await O.page.fill(`#view .sg input[data-f="w"][data-b="0"][data-s="${s}"]`, '225'); await O.page.click(`#view [data-act="sDone"][data-b="0"][data-s="${s}"]`); await wait(200); await answer(O); }
      await O.ev(() => window.__ironlog.flush()); await wait(1200);
      const o0 = await draftOf(O);
      const B = await firstRun();
      await pickReady(B, 'full3');
      await B.page.click('#view [data-act="startSession"]'); await wait(400);
      await B.page.fill('#view .sg input[data-f="w"][data-b="0"][data-s="0"]', '95'); await B.page.click('#view [data-act="sDone"][data-b="0"][data-s="0"]'); await wait(200); await answer(B);
      const b0 = await draftOf(B);
      await B.signIn('eight@example.com');
      const joined = await B.toastWait(/now holds this phone's log too/), t = await B.toastWait(/A workout is open on another device/);
      await B.ev(() => window.__ironlog.flush()); await wait(1000);
      await O.ev(() => window.__ironlog.sync()); await wait(1500);
      const b1 = await draftOf(B), o1 = await draftOf(O);
      ok(o0 && o0.done === 2 && b0 && b0.done === 1 && b1 && b1.id === b0.id && b1.done === 1 && o1 && o1.id === o0.id && o1.done === 2 && joined && /now holds this phone's log too/.test(joined.text) && t && /A workout is open on another device/.test(t.text),
        'a workout in progress on the account\'s phone (2 sets ticked) and on a new phone (1 set) at the new phone\'s first sign-in: each stays in progress on its own phone with its sets, and the new phone says one is open on another device (r54 lost one of the two)', { o0, b0, b1, o1, joined, toast: t });
      const setsOf = (D, id) => D.ev(id => window.__ironlog.state.sessions.filter(x => x.id === id).map(s => s.ex.reduce((a, b) => a + b.sets.length, 0)).join(), id);
      for (const D of [O, B]) { await D.ev(() => window.__ironlog.ACT.finish()); await wait(300); await answer(D); await D.ev(() => { const L = window.__ironlog; if (L.ui.modal) L.ACT.mClose(); }); await D.ev(() => window.__ironlog.flush()); await wait(1200); }
      await O.ev(() => window.__ironlog.sync()); await wait(1500);
      const both = [await setsOf(O, o0.id), await setsOf(O, b0.id), await setsOf(B, o0.id), await setsOf(B, b0.id)];
      ok(both.join('|') === '2|1|2|1' && sessIn('eight@example.com').sort().join() === ['acc8', b0.id, o0.id].sort().join(), 'each finished on its own phone: both workouts are in History once, with their 2 sets and 1 set, on both phones and in the account', { both, acc: sessIn('eight@example.com') });
      await B.ctx.close(); await O.ctx.close();
    }

    ok = okAs('S-22');
    // ---- Signed out keeping a copy, then signed back in: edits and deletions made meanwhile on another phone stand, and what
    // this phone logged while signed out is kept (the end-to-end audit of r55: the kept copy undid the edit and brought the
    // deleted session and weigh-in back on every device, since signing back in was read as a first link).
    {
      const A = await account('nine@example.com', [mk('k1', '2026-10-01', 'One'), mk('k2', '2026-10-03', 'Two')]);
      await A.ev(() => { const L = window.__ironlog; L.state.bodyweights.push({ id: 'w1', date: '2026-10-02', kg: 80, demo: false }, { id: 'w2', date: '2026-10-04', kg: 81, demo: false }); L.saveNow(); });
      await A.ev(() => window.__ironlog.flush()); await wait(1200);
      const B = await device(); await B.signIn('nine@example.com');
      await A.ev(() => window.__ironlog.ACT.acctSignOut()); await wait(300);
      await A.ev(() => { const b = [...document.querySelectorAll('#modal button')].find(x => /keep a copy/i.test(x.innerText)); b.click(); }); await wait(2000);
      await B.ev(() => { const L = window.__ironlog; const S = L.state; S.sessions = S.sessions.filter(x => x.id !== 'k1'); const k2 = S.sessions.find(x => x.id === 'k2'); k2.ex[0].sets[0].r = 4; S.bodyweights = S.bodyweights.filter(b => b.id !== 'w1'); L.saveNow(); });
      await B.ev(() => window.__ironlog.flush()); await wait(1200);
      await A.ev(s => { const L = window.__ironlog; L.state.sessions.push(s); L.saveNow(); }, mk('k3', '2026-10-05', 'Three, signed out'));
      await A.signIn('nine@example.com');
      await A.ev(() => window.__ironlog.flush()); await wait(1200); await B.ev(() => window.__ironlog.sync()); await wait(1500);
      const read = D => D.ev(() => { const S = window.__ironlog.state; return { s: S.sessions.map(x => x.id + ':' + x.ex[0].sets[0].r).sort().join(), w: S.bodyweights.map(b => b.id).sort().join() }; });
      const a = await read(A), b = await read(B), acc = sessIn('nine@example.com').sort().join(), accW = bwIn('nine@example.com').sort().join();
      ok(a.s === 'k2:4,k3:5' && b.s === a.s && a.w === 'w2' && b.w === 'w2' && acc === 'k2,k3' && accW === '2026-10-04', 'a phone signed out keeping its copy, another phone deleting a session and a weigh-in and changing a set to 4 reps, then the first phone logging a session and signing back in: the edit and the deletions stand, the new session is kept, on both phones and in the account (the reviewed r55 put the old copy back everywhere)', { a, b, acc, accW });
      await A.ctx.close(); await B.ctx.close();
    }
    // ---- Erase everything while signed out keeping a copy does not erase the account at the next sign-in.
    {
      const A = await account('ten@example.com', [mk('e1', '2026-10-01', 'One')]);
      await A.ev(() => window.__ironlog.flush()); await wait(1000);
      await A.ev(() => window.__ironlog.ACT.acctSignOut()); await wait(300);
      await A.ev(() => { const b = [...document.querySelectorAll('#modal button')].find(x => /keep a copy/i.test(x.innerText)); b.click(); }); await wait(2000);
      await A.ev(() => { const L = window.__ironlog; L.ACT.resetAll(); }); await wait(200); await A.page.click('#modal [data-act="mOk"]'); await wait(300);
      await A.signIn('ten@example.com');
      const a = await A.ev(() => window.__ironlog.state.sessions.map(x => x.id).join());
      ok(a === 'e1' && sessIn('ten@example.com').join() === 'e1', 'signed out keeping a copy, Erase Everything on this phone, then signed back in: the account keeps its log and the phone gets it back (a guard: the copy erased is this phone\'s only)', { a, acc: sessIn('ten@example.com') });
      await A.ctx.close();
    }

    // ---- Sign Out (the log removed from the phone) on a weak signal, a session logged while its own request is on its way:
    // that session has not reached the account, so the log stays on the phone with it, said, and goes into the account at
    // the next sign-in (RC57-2). Before 2.85 the empty log went with the sign-out and that session was in no place at all.
    {
      const A = await account('fourteen@example.com', [mk('q1', '2026-10-01', 'One')]);
      await A.ev(() => window.__ironlog.flush()); await wait(1200);
      let release; const held = new Promise(r => { release = r; });
      await A.page.route('**/auth/v1/logout**', async r => { await held; await r.continue().catch(() => {}); });
      await A.ev(() => window.__ironlog.ACT.acctSignOut()); await wait(300);
      await A.page.click('#modal [data-act="mOk"]'); await wait(1500);
      const asked = await A.ev(() => !!window.__ironlog.acctUser());
      await A.ev(s => { const L = window.__ironlog; L.state.sessions.push(s); L.saveNow(); }, mk('q2', '2026-10-02', 'Two, logged as the sign-out went'));
      release(); await wait(300);
      const t = await A.toastWait(/Signed out/);
      await wait(1500);
      const a = await A.ev(() => ({ out: !window.__ironlog.acctUser(), s: window.__ironlog.state.sessions.map(x => x.id).sort().join() }));
      await A.page.unroute('**/auth/v1/logout**');
      ok(asked && a.out && a.s === 'q1,q2' && t && /had not reached your account, so your log stays here/.test(t.text), 'Sign Out removing the log, a session logged while its request is on its way: signed out with the log, that session included, kept on the phone, and said', { asked, a, t });
      await A.signIn('fourteen@example.com');
      await A.ev(() => window.__ironlog.flush()); await wait(1500);
      const acc = sessIn('fourteen@example.com').sort().join(), b = await A.ev(() => window.__ironlog.state.sessions.map(x => x.id).sort().join());
      ok(acc === 'q1,q2' && b === 'q1,q2', 'signed in again, that session is in the account and on the phone, once', { acc, b });
      await A.ctx.close();
    }

    // ---- The second review of r55: a log replaced while signed out keeping a copy (a backup restored, demo data loaded) is no
    // longer that copy, so the sync notes kept with it are forgotten and the next sign-in is a first link, which removes nothing.
    // The reviewed r55 merged the restored backup against the notes, so the sessions the backup did not hold were deleted from the
    // account and every phone, and loaded demo data went into the account.
    const signOutKeep = async D => { await D.ev(() => window.__ironlog.ACT.acctSignOut()); await wait(300); await D.ev(() => { const b = [...document.querySelectorAll('#modal button')].find(x => /keep a copy/i.test(x.innerText)); b.click(); }); await wait(2000); };
    {
      const A = await account('eleven@example.com', [mk('k1', '2026-10-01', 'One'), mk('k2', '2026-10-03', 'Two'), mk('k3', '2026-10-05', 'Three')]);
      await A.ev(() => window.__ironlog.flush()); await wait(1000);
      const B = await device(); await B.signIn('eleven@example.com');
      const backup = await A.ev(() => { const L = window.__ironlog; const s = JSON.parse(JSON.stringify(L.state)); s.sessions = s.sessions.filter(x => x.id === 'k1'); s.draft = null; return JSON.stringify({ app: 'ironlog', state: s }); });
      await signOutKeep(A);
      await A.ev(t => window.__ironlog.importData(t), backup); await wait(250); await A.page.click('#modal [data-act="mOk"]'); await wait(1200);
      const restored = await A.ev(() => window.__ironlog.state.sessions.map(x => x.id).sort().join());
      await B.ev(x => { const L = window.__ironlog; L.state.sessions.push(x); L.saveNow(); }, mk('k4', '2026-10-06', 'Four, on B')); await B.ev(() => window.__ironlog.flush()); await wait(1200);
      await A.signIn('eleven@example.com');
      await A.ev(() => window.__ironlog.flush()); await wait(1200); await B.ev(() => window.__ironlog.sync()); await wait(1500);
      const ids = D => D.ev(() => window.__ironlog.state.sessions.map(x => x.id).sort().join());
      const a = await ids(A), b = await ids(B), acc = sessIn('eleven@example.com').sort().join();
      ok(restored === 'k1' && a === 'k1,k2,k3,k4' && b === a && acc === a, 'signed out keeping a copy, a backup with one of three sessions restored on that phone, a session logged on the other, then signed back in: every session stays in the account and on both phones (the reviewed r55 deleted the two the backup did not hold, everywhere)', { restored, a, b, acc });
      await A.ctx.close(); await B.ctx.close();
    }
    {
      const A = await account('twelve@example.com', [mk('d1', '2026-10-01', 'One')]);
      await A.ev(() => window.__ironlog.flush()); await wait(1000);
      await signOutKeep(A);
      await A.ev(() => window.__ironlog.ACT.demoLoad()); await wait(250); await A.page.click('#modal [data-act="mOk"]'); await wait(800);
      const demoHere = await A.ev(() => window.__ironlog.state.sessions.filter(x => x.demo).length);
      await A.signIn('twelve@example.com');
      await A.ev(() => window.__ironlog.flush()); await wait(1200);
      const acc = sessIn('twelve@example.com'), accW = bwIn('twelve@example.com');
      ok(demoHere > 10 && acc.join() === 'd1' && !accW.includes('demo'), 'signed out keeping a copy, demo data loaded, then signed back in: the account gets none of the demo sessions or weigh-ins and keeps its own (the reviewed r55 uploaded 27 demo sessions and 28 weigh-ins)', { demoHere, acc: acc.length, demoW: accW.filter(x => x === 'demo').length });
      await A.ctx.close();
    }
    // ---- The other phone's workout kept at a first sign-in is saved as Finish saves it: with its check-in, its start and its
    // cardio (the reviewed r55 dropped all three). And when that phone then ticks a set before it pulls and finishes, the
    // workout is in its History once, its cardio once (the reviewed r55 held it twice, under one id, until a reload).
    {
      const O = await account('thirteen@example.com', [mk('acc13', '2026-10-01', 'Old phone day')]);
      await O.ev(() => { const L = window.__ironlog; L.ui.tab = 'today'; L.ui.pages = []; L.render(); });
      await O.page.click('#view [data-act="startSession"]'); await wait(400);
      for (let s = 0; s < 2; s++) { await O.page.fill(`#view .sg input[data-f="w"][data-b="0"][data-s="${s}"]`, '225'); await O.page.click(`#view [data-act="sDone"][data-b="0"][data-s="${s}"]`); await wait(200); await answer(O); }
      await O.ev(() => { const L = window.__ironlog; L.ACT.cDraftAdd({ dataset: { when: 'after' } }); L.state.draft.cardio[0].min = 20; L.state.draft.chk = { sleep: 1, energy: 2, joints: 3 }; L.saveNow(); });
      await O.ev(() => window.__ironlog.flush()); await wait(1200);
      // Its start: when the lifting began (NEW-129), as Finish would save it.
      const o0 = await O.ev(() => { const d = window.__ironlog.state.draft; return { id: d.id, cardio: d.cardio[0].id, t: d.begunAt || d.startedAt }; });
      const B = await firstRun();
      await pickReady(B, 'full3');
      await B.page.click('#view [data-act="startSession"]'); await wait(400);
      await B.page.fill('#view .sg input[data-f="w"][data-b="0"][data-s="0"]', '95'); await B.page.click('#view [data-act="sDone"][data-b="0"][data-s="0"]'); await wait(200); await answer(B);
      await B.signIn('thirteen@example.com');
      await B.ev(() => window.__ironlog.flush()); await wait(1200);
      const readB = () => B.ev(([id, cid]) => { const S = window.__ironlog.state; const x = S.sessions.find(q => q.id === id); return { chk: x && x.chk ? Object.values(x.chk).join() : null, t: x ? x.t || null : null, cardio: S.cardio.filter(c => c.id === cid).map(c => c.min).join() }; }, [o0.id, o0.cardio]);
      // The account's phone ticks a third set before it pulls, then syncs and finishes.
      await O.page.fill('#view .sg input[data-f="w"][data-b="0"][data-s="2"]', '225'); await O.page.click('#view [data-act="sDone"][data-b="0"][data-s="2"]'); await wait(200); await answer(O);
      await wait(2500); await O.ev(() => window.__ironlog.sync()); await wait(1500);
      const stillO = await draftOf(O);
      await O.ev(() => window.__ironlog.ACT.finish()); await wait(300); await answer(O); await O.ev(() => { const L = window.__ironlog; if (L.ui.modal) L.ACT.mClose(); }); await wait(300);
      const fin = await O.ev(([id, cid]) => { const S = window.__ironlog.state; return { copies: S.sessions.filter(q => q.id === id).map(q => q.ex.reduce((a, b) => a + b.sets.length, 0)).join(), cardio: S.cardio.filter(c => c.id === cid).length }; }, [o0.id, o0.cardio]);
      ok(stillO && stillO.id === o0.id && stillO.done === 3 && fin.copies === '3' && fin.cardio === 1, 'a new phone with a workout of its own signs in while one is in progress on the account\'s phone, which then ticks a third set before it pulls and finishes: its History holds the workout once, with its 3 sets, and its cardio once (the reviewed r55 held it twice, 2 sets and 3, until a reload)', { stillO, fin });
      await O.ev(() => window.__ironlog.flush()); await wait(1200); await B.ev(() => window.__ironlog.sync()); await wait(1500);
      const onB = await readB(), stillB = await draftOf(B);
      const accCardio = docs('thirteen@example.com', 's').flatMap(r => (JSON.parse(r.data.json).cardio || []).filter(c => c.id === o0.cardio)).length;
      ok(onB.chk === '1,2,3' && onB.t === o0.t && onB.cardio === '20' && accCardio === 1 && stillB && stillB.done === 1, 'then on the new phone and in the account it has its check-in, its start and its cardio once, and the new phone\'s own workout is still in progress (the reviewed r55 dropped all three)', { onB, accCardio, t: o0.t, stillB });
      await B.ctx.close(); await O.ctx.close();
    }

    // ---- A problem report opened signed out: signing in from it goes back to it (the journey audit of r54, D13).
    {
      fake.addUser('five@example.com', 'correct horse 9');
      const A = await device();
      await A.ev(() => { const L = window.__ironlog; L.state.settings.onboarded = true; L.saveNow(); L.render(); });
      await A.page.click('#saveState'); await wait(200); await A.page.click('#modal [data-act="fbOpen"]'); await wait(250);
      const before = await A.ev(() => { const m = window.__ironlog.ui.modal; return m && m.kind; });
      await A.page.click('#modal [data-act="acctOpen"][data-mode="signin"]'); await wait(200);
      await A.page.fill('#modal [data-abind="email"]', 'five@example.com'); await A.page.fill('#modal [data-abind="pw"]', 'correct horse 9');
      await A.page.click('#modal [data-act="acctSubmit"]');
      await A.page.waitForFunction(() => { const m = window.__ironlog.ui.modal; return !m || !m.busy; }, null, { timeout: 10000 }); await A.synced(); await wait(800);
      const m = await A.ev(() => { const m = window.__ironlog.ui.modal; return m ? { kind: m.kind, send: !!document.querySelector('#modal [data-act="fbSend"]') } : null; });
      ok(before === 'feedback' && m && m.kind === 'feedback' && m.send, 'Report a Problem opened signed out, then Sign in from it: signed in, and the report is back, ready to write and send (r54 closed it)', { before, m });
      await A.ctx.close();
    }

    ok(!errors.length, 'no page errors', errors.slice(0, 5));
    await browser.close(); await fake.close(); fs.rmSync(tmp, { recursive: true, force: true });
}

/* ---------- S-18: an account deleted on another phone; demo data while signed in (moved from tests/r55-1b.js in 2.51, every check kept) ----------
   r55-1b: r55.1's account cases, in the standalone build against the stand-in
   Supabase server (tests/fake-supabase.js), as tests/r55b.js runs them. Each
   case fails on r55 (`node tests/r55-1b.js <a dist folder built from r55>`)
   unless it says it guards what r55 did:
     - a phone still signed in to an account deleted on another phone says the
       account no longer exists, signs out with its sync notes forgotten, and
       keeps its log, where r55 kept saying the log would sync (V 2026-10-19);
       an expired sign-in is not read as a deleted account (a guard);
     - Load Demo Data while signed in is not done, and says why, so no demo
       data reaches the account (PENDING 328 d).
*/
async function from_r55_1b() {
  let ok = okAs('S-18');
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'ironlog-r551b-'));
  fs.cpSync(SRC, tmp, { recursive: true });
    const fake = await start(tmp);
    const ip = path.join(tmp, 'index.html');
    fs.writeFileSync(ip, H.cspFix(fs.readFileSync(ip, 'utf8').replace(/"url":"https:\/\/[a-z0-9]+\.supabase\.co"/, `"url":"${fake.base}"`), fake.base));
    const APP = fake.base + '/ironlog/';
    const browser = await H.engine.launch();
    const errors = [];
    async function device() {
      const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, serviceWorkers: 'block' });
      await quietHibp(ctx);
      const page = await ctx.newPage();
      page.on('pageerror', e => errors.push('page error: ' + e.message));
      page.on('console', m => { if (m.type() === 'error' && !/Failed to load resource|status of 4\d\d/.test(m.text())) errors.push('console: ' + m.text()); });
      const ready = () => page.waitForFunction(() => window.__ironlog && window.__libs && window.__libs.chart, null, { timeout: 15000 });
      await page.goto(APP); await ready();
      await page.evaluate(() => { localStorage.setItem('ironlog.v1.installLater', '1'); localStorage.setItem('ironlog.v1.tipWake', '1'); const L = window.__ironlog; L.state.settings.onboarded = true; L.saveNow(); L.render(); });
      const D = { ctx, page, ev: (f, a) => page.evaluate(f, a) };
      D.toast = () => page.evaluate(() => { const t = document.getElementById('toast'); return t && !t.hidden ? t.innerText.replace(/\s+/g, ' ') : null; });
      D.signIn = async email => {
        await page.click('#saveState'); await wait(200); await page.click('#modal [data-act="acctOpen"][data-mode="signin"]'); await wait(200);
        await page.fill('#modal [data-abind="email"]', email); await page.fill('#modal [data-abind="pw"]', 'correct horse 9');
        await page.click('#modal [data-act="acctSubmit"]');
        await page.waitForFunction(() => { const m = window.__ironlog.ui.modal; return !m || !m.busy; }, null, { timeout: 10000 });
        await page.waitForFunction(() => { const c = window.__ironlog.cloudState(); return c.on && c.status === 'synced'; }, null, { timeout: 15000 }).catch(() => {}); await wait(1200);
      };
      return D;
    }
    const docs = (email, pre) => { const u = fake.users.get(email); return u ? fake.saved().filter(r => r.user_id === u.id && new RegExp('/' + pre + '-\\d').test(r.path)) : []; };
    const sessIn = email => docs(email, 's').flatMap(r => { try { return (JSON.parse(r.data.json).sessions || []).map(s => (s.demo ? 'demo' : s.id)); } catch (e) { return []; } });

    // ---- An account deleted on one phone, while another is still signed in to it.
    {
      fake.addUser('del@example.com', 'correct horse 9'); fake.deployDelete(true);
      const A = await device(), B = await device();
      await A.signIn('del@example.com'); await B.signIn('del@example.com');
      await A.ev(() => window.__ironlog.ACT.acctDelete()); await wait(200); await A.page.click('#modal [data-act="mOk"]'); await wait(1500);
      await B.ev(() => { const L = window.__ironlog; L.state.bodyweights.push({ id: 'w9', date: L.today(), kg: 80, demo: false }); L.saveNow(); });
      await B.ev(() => window.__ironlog.flush()).catch(() => {});
      // The account answers as one that holds nothing, then refuses the write that would begin it: heard within one retry (5 s).
      await B.page.waitForFunction(() => !window.__ironlog.cloudState().on, null, { timeout: 12000 }).catch(() => {}); await wait(300);
      const b = await B.ev(() => { const L = window.__ironlog; const c = L.cloudState(); return { on: c.on, acct: c.acct, user: !!L.acctUser(), w: L.state.bodyweights.some(x => x.id === 'w9') }; });
      const t = await B.toast();
      ok(!b.on && !b.acct && !b.user && b.w && /no longer exists/.test(t || '') && /stays on this phone/.test(t || ''), 'the other phone, on its next sync after the account was deleted: it says the account no longer exists and its log stays on the phone, is signed out with its sync notes forgotten, and keeps the weigh-in it just logged (r55 kept saying it would sync)', { b, t });
      await A.ctx.close(); await B.ctx.close();
    }
    // A guard: an expired sign-in is not a deleted account.
    {
      fake.addUser('exp@example.com', 'correct horse 9');
      const C = await device(); await C.signIn('exp@example.com');
      fake.expireTokens();
      await C.ev(() => { const L = window.__ironlog; L.state.bodyweights.push({ id: 'w8', date: L.today(), kg: 81, demo: false }); L.saveNow(); });
      await C.ev(() => window.__ironlog.flush()).catch(() => {}); await wait(2000);
      const t = await C.toast();
      ok(!/no longer exists/.test(t || ''), 'a guard: a sign-in whose token expired is never told the account no longer exists', { t });
      await C.ctx.close();
    }

    // ---- Load demo data while signed in: it asks to sign out first, and nothing of the demo reaches the account.
    {
      fake.addUser('demo@example.com', 'correct horse 9');
      const D = await device();
      await D.ev(() => { const L = window.__ironlog; L.state.sessions.push({ id: 'own1', date: '2026-10-01', dayIdx: 0, dayId: null, dayName: 'Own', routineId: '', free: true, notes: '', ex: [{ exId: 'bench', sets: [{ w: 100, r: 5, rir: 2, warm: false, drop: false }] }] }); L.state = L.normalize(L.state); L.saveNow(); });
      await D.signIn('demo@example.com');
      await D.ev(() => window.__ironlog.ACT.demoLoad()); await wait(250);
      const q = { modal: await D.ev(() => !!window.__ironlog.ui.modal), toast: await D.toast() };
      await D.ev(() => { const L = window.__ironlog; if (L.ui.modal) L.ACT.mOk(); });
      await D.ev(() => window.__ironlog.flush()); await wait(1200);
      const demoHere = await D.ev(() => window.__ironlog.state.sessions.filter(x => x.demo).length);
      const acc = sessIn('demo@example.com');
      ok(!q.modal && /stays off your account/.test(q.toast || '') && demoHere === 0 && !acc.includes('demo') && acc.includes('own1'), 'Load Demo Data while signed in: it says demo data is for before signing in and stays off the account, and no demo session is loaded or reaches the account (r55 loaded 8 weeks of demo data and uploaded it)', { q, demoHere, acc: acc.length });
      await D.ctx.close();
    }

    ok(!errors.length, 'no page errors', errors.slice(0, 5));
    await browser.close(); await fake.close(); fs.rmSync(tmp, { recursive: true, force: true });
}

/* ---------- S-14: the other account's log question through the real account service (moved from tests/r56-1b.js in 2.51, every check kept) ----------
   r56-1b: r56.1's account question (PENDING 328 b) in the standalone build
   against the stand-in Supabase server (tests/fake-supabase.js), as
   tests/r55-1b.js runs its cases: a phone signed out of one account keeping
   its log, then signed in to another, is asked before anything merges, and
   each answer does here, through the real account service (the sign-in
   sheet, the auth callbacks, signOut), what tests/storage-sync.js (S-14) shows it does on
   the mock cloud. Each case fails on a dist built from r56
   (`node tests/r56-1b.js <that folder>`): r56 merged the log into the second
   account at once, unasked. The next two cases are from the stack's review
   (PENDING 333, F2 and F3) and fail on a dist built from the stack as
   reviewed (61f6b03). The last is from the review of the fix commit and fails
   on a dist built from it (d04ec3b) and from 61f6b03: the race is older.
*/
async function from_r56_1b() {
  let ok = okAs('S-14');
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'ironlog-r561b-'));
  fs.cpSync(SRC, tmp, { recursive: true });
    const fake = await start(tmp);
    const ip = path.join(tmp, 'index.html');
    fs.writeFileSync(ip, H.cspFix(fs.readFileSync(ip, 'utf8').replace(/"url":"https:\/\/[a-z0-9]+\.supabase\.co"/, `"url":"${fake.base}"`), fake.base));
    const APP = fake.base + '/ironlog/';
    const browser = await H.engine.launch();
    const errors = [];
    async function device() {
      const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, serviceWorkers: 'block' });
      await quietHibp(ctx);
      const page = await ctx.newPage();
      page.on('pageerror', e => errors.push('page error: ' + e.message));
      page.on('console', m => { if (m.type() === 'error' && !/Failed to load resource|status of 4\d\d/.test(m.text())) errors.push('console: ' + m.text()); });
      const ready = () => page.waitForFunction(() => window.__ironlog && window.__libs && window.__libs.chart, null, { timeout: 15000 });
      await page.goto(APP); await ready();
      await page.evaluate(() => { localStorage.setItem('ironlog.v1.installLater', '1'); localStorage.setItem('ironlog.v1.tipWake', '1'); const L = window.__ironlog; L.state.settings.onboarded = true; L.saveNow(); L.render(); });
      const D = { ctx, page, ev: (f, a) => page.evaluate(f, a) };
      D.toast = () => page.evaluate(() => { const t = document.getElementById('toast'); return t && !t.hidden ? t.innerText.replace(/\s+/g, ' ') : null; });
      D.modal = () => page.evaluate(() => { const m = window.__ironlog.ui.modal; const el = document.querySelector('#modal .sheet'); return m ? { kind: m.kind, title: m.title || '', buttons: el ? [...el.querySelectorAll('button')].map(b => b.innerText.trim()) : [] } : null; });
      D.cloud = () => page.evaluate(() => { const L = window.__ironlog; const c = L.cloudState(); return { on: c.on, status: c.status, acct: c.acct, user: L.acctUser() ? L.acctUser().email : null, sessions: L.state.sessions.map(s => s.id), aside: L.asideList().map(a => a.sessions), ob: document.body.classList.contains('obmode') }; });
      // Signs in through the sheet; with ask, waits for the question instead of the sync.
      D.signIn = async (email, ask) => {
        await page.evaluate(() => { const L = window.__ironlog; if (L.ui.modal) L.ACT.mClose(); });
        await page.evaluate(() => window.__ironlog.ACT.acctOpen({ dataset: { mode: 'signin' } })); await wait(200);
        await page.fill('#modal [data-abind="email"]', email); await page.fill('#modal [data-abind="pw"]', 'correct horse 9');
        await page.click('#modal [data-act="acctSubmit"]');
        if (ask) { await page.waitForFunction(() => { const m = window.__ironlog.ui.modal; return m && m.kind === 'confirm'; }, null, { timeout: 15000 }); await wait(300); return; }
        await page.waitForFunction(() => { const m = window.__ironlog.ui.modal; return !m || !m.busy; }, null, { timeout: 10000 });
        await page.waitForFunction(() => { const c = window.__ironlog.cloudState(); return c.on && c.status === 'synced'; }, null, { timeout: 15000 }).catch(() => {}); await wait(1200);
      };
      // Sign out, keep a copy on this phone (the sheet's second button), or Sign out (its first: the log leaves the phone, the notes are forgotten).
      D.signOutKeep = async (which = 'mAlt') => {
        await page.evaluate(() => window.__ironlog.ACT.acctSignOut()); await wait(300);
        await page.click(`#modal [data-act="${which}"]`);
        await page.waitForFunction(() => !window.__ironlog.acctUser() && !window.__ironlog.cloudState().on, null, { timeout: 15000 }); await wait(400);
      };
      /* A second tab of the app on the same phone (its storage shared), as a page of this device. A slow one, as a tab in
         the background can be, hears the sign-out 400 ms late and the other tab's sync notes 1500 ms late, and until it
         hears them it reads the notes as it last wrote or heard them: a tab sees another's write only once it arrives. */
      D.tab = async slow => {
        const p2 = await ctx.newPage();
        p2.on('pageerror', e => errors.push('page error: ' + e.message));
        if (slow) await p2.addInitScript(() => {
          const K = 'ironlog.v1.notes', get = Storage.prototype.getItem, set = Storage.prototype.setItem;
          let seen;
          Storage.prototype.getItem = function (k) { return k === K && seen !== undefined ? seen : get.call(this, k); };
          Storage.prototype.setItem = function (k, v) { if (k === K) seen = String(v); return set.call(this, k, v); };
          const add = window.addEventListener.bind(window);
          window.addEventListener = (type, fn, o) => type !== 'storage' || typeof fn !== 'function' ? add(type, fn, o) : add(type, ev => { if (ev.key === K) setTimeout(() => { seen = ev.newValue == null ? undefined : ev.newValue; fn(ev); }, 1500); else fn(ev); }, o);
          let auth;
          Object.defineProperty(window, 'ironlogAuth', { configurable: true, get: () => auth, set: v => { const on = v.onChange.bind(v); v.onChange = cb => on((ev, u) => { if (ev === 'SIGNED_OUT') setTimeout(() => cb(ev, u), 400); else cb(ev, u); }); auth = v; } });
        });
        await p2.goto(APP); await p2.waitForFunction(() => window.__ironlog && window.__libs && window.__libs.chart, null, { timeout: 15000 });
        return { page: p2, ev: (f, a) => p2.evaluate(f, a), question: () => p2.evaluate(() => { const m = window.__ironlog.ui.modal; return m && m.kind === 'confirm' ? m.title : null; }), cloud: () => p2.evaluate(() => { const L = window.__ironlog; const c = L.cloudState(); return { on: c.on, acct: c.acct, sessions: L.state.sessions.map(s => s.id) }; }) };
      };
      return D;
    }
    const docs = (email, pre) => { const u = fake.users.get(email); return u ? fake.saved().filter(r => r.user_id === u.id && new RegExp('/' + pre + '-\\d').test(r.path)) : []; };
    const sessIn = email => docs(email, 's').flatMap(r => { try { return (JSON.parse(r.data.json).sessions || []).map(s => s.id); } catch (e) { return []; } });
    const own = id => ({ id, date: '2026-10-01', dayIdx: 0, dayId: null, dayName: 'Own', routineId: '', free: true, notes: '', ex: [{ exId: 'bench', sets: [{ w: 100, r: 5, rir: 2, warm: false, drop: false }] }] });

    // ---- A phone with account A's log signs in to account B: asked; Cancel; Use this account's log; back to A.
    {
      fake.addUser('a@example.com', 'correct horse 9'); fake.addUser('b@example.com', 'correct horse 9');
      const P = await device();
      await P.ev(s => { const L = window.__ironlog; L.state.sessions.push(s); L.state = L.normalize(L.state); L.saveNow(); }, own('own1'));
      await P.signIn('a@example.com');
      ok(sessIn('a@example.com').includes('own1') && (await P.cloud()).acct, 'the phone\'s session is in account A after the first sign-in', { a: sessIn('a@example.com'), cloud: await P.cloud() });
      const aId = (await P.cloud()).acct;
      await P.signOutKeep();
      ok(/copy stays on this phone/.test((await P.toast()) || '') && (await P.cloud()).sessions.includes('own1'), 'signed out of A, keeping the log on the phone', { toast: await P.toast() });
      await P.signIn('b@example.com', true);
      let m = await P.modal();
      ok(m && m.kind === 'confirm' && /another account/.test(m.title) && m.buttons.includes('Add It to This Account') && m.buttons.includes("Use This Account's Log") && m.buttons.includes('Cancel'), 'signing in to account B asks: add the log to this account, use this account\'s log, or cancel (r56 merged it into B unasked)', m);
      await P.page.click('#modal [data-act="mCancel"]');
      await P.page.waitForFunction(() => !window.__ironlog.acctUser(), null, { timeout: 15000 }).catch(() => {}); await wait(800);
      let c = await P.cloud();
      ok(!c.user && !c.on && c.acct === aId && c.sessions.includes('own1') && !sessIn('b@example.com').length, 'Cancel: signed out again through the account service, the notes still name A, the log untouched, nothing in B', { cloud: c, b: sessIn('b@example.com') });
      await P.signIn('b@example.com', true);
      await P.page.click('#modal [data-act="mAlt"]');
      await P.page.waitForFunction(() => { const c = window.__ironlog.cloudState(); return c.on && c.status === 'synced'; }, null, { timeout: 15000 }).catch(() => {}); await wait(1200);
      c = await P.cloud();
      ok(c.user === 'b@example.com' && c.on && c.acct !== aId && !c.sessions.length && c.aside.join() === '1' && !sessIn('b@example.com').includes('own1') && c.ob, 'Use this account\'s log: the phone is on B\'s own log (empty, so on the Set up page), A\'s log is kept aside on the phone, and nothing of it reaches B', { cloud: c, b: sessIn('b@example.com') });
      await P.signOutKeep();
      await P.signIn('a@example.com');
      c = await P.cloud();
      ok(c.user === 'a@example.com' && c.on && c.acct === aId && c.sessions.join() === 'own1' && !c.aside.length && sessIn('a@example.com').filter(x => x === 'own1').length === 1, 'signing in to A again: not asked (B\'s log holds nothing), A\'s log and its notes come back from aside and sync as a continuation, one copy of the session in the account', { cloud: c, a: sessIn('a@example.com') });
      await P.ctx.close();
    }

    // ---- Add it to this account: the log merges into the second account as a first link.
    {
      fake.addUser('c@example.com', 'correct horse 9'); fake.addUser('d@example.com', 'correct horse 9');
      const Q = await device();
      await Q.ev(s => { const L = window.__ironlog; L.state.sessions.push(s); L.state = L.normalize(L.state); L.saveNow(); }, own('own2'));
      await Q.signIn('c@example.com');
      await Q.signOutKeep();
      await Q.signIn('d@example.com', true);
      await Q.page.click('#modal [data-act="mOk"]');
      await Q.page.waitForFunction(() => { const c = window.__ironlog.cloudState(); return c.on && c.status === 'synced'; }, null, { timeout: 15000 }).catch(() => {}); await wait(1200);
      const c = await Q.cloud();
      ok(c.user === 'd@example.com' && c.on && c.sessions.includes('own2') && sessIn('d@example.com').includes('own2') && sessIn('c@example.com').includes('own2'), 'Add it to this account: the log is in account D as a first link, and still in C', { cloud: c, c: sessIn('c@example.com'), d: sessIn('d@example.com') });
      await Q.ctx.close();
    }

    // ---- The stack's review (PENDING 333), F2: two tabs of the app on one phone hear one sign-in. One asks; the other waits,
    // then finds the switch made and starts on it, so its answer can never keep aside, under the first account, the log the
    // first tab put in use. On the stack as reviewed both asked, and the second "Use this account's log" put B's empty log
    // aside over A's: a session logged on this phone only was gone.
    {
      fake.addUser('e@example.com', 'correct horse 9'); fake.addUser('f@example.com', 'correct horse 9');
      const P = await device();
      await P.ev(s => { const L = window.__ironlog; L.state.sessions.push(s); L.state = L.normalize(L.state); L.saveNow(); }, own('own3'));
      await P.signIn('e@example.com');
      await P.signOutKeep();
      await P.ev(s => { const L = window.__ironlog; L.state.sessions.push(s); L.state = L.normalize(L.state); L.saveNow(); }, { ...own('own4'), date: '2026-10-02' });
      const T = await P.tab(); await wait(800);
      await P.signIn('f@example.com', true); await wait(1500);
      ok((await P.modal()) && (await P.modal()).kind === 'confirm' && !(await T.question()), 'two tabs: signing in to F asks in one tab only; the other waits for it', { tab2: await T.question() });
      await P.page.click('#modal [data-act="mAlt"]');
      await P.page.waitForFunction(() => { const c = window.__ironlog.cloudState(); return c.on && c.status === 'synced'; }, null, { timeout: 15000 }).catch(() => {}); await wait(2500);
      // A question still open in the second tab is answered as the first was, as a lifter who sees it would.
      const late = await T.question();
      if (late) { await T.page.click('#modal [data-act="mAlt"]'); await wait(2500); }
      const t2 = await T.cloud(), c1 = await P.cloud();
      ok(!late && t2.acct === c1.acct && !t2.sessions.length && c1.aside.join() === '2', 'the first tab\'s "Use this account\'s log": the second tab is never asked, starts on F\'s log as the first left it, and E\'s log (2 sessions) is kept aside', { t2, c1, late });
      await T.page.close();
      await P.signOutKeep();
      await P.signIn('e@example.com');
      const c = await P.cloud();
      ok(c.sessions.slice().sort().join() === 'own3,own4' && sessIn('e@example.com').includes('own4') && !c.aside.length, 'back in E: the session logged on this phone only is back, on the phone and in the account', { cloud: c, e: sessIn('e@example.com') });
      await P.ctx.close();
    }

    // ---- F3: after "Use this account's log", the menu's Sign out (the log leaves the phone and the notes are forgotten), then
    // the first account again: its log kept aside is taken back, with its notes. On the stack as reviewed it was looked up only
    // while the notes named another account, so it stayed aside for good, and a session logged on this phone only was gone.
    {
      fake.addUser('g@example.com', 'correct horse 9'); fake.addUser('h@example.com', 'correct horse 9');
      const P = await device();
      await P.ev(s => { const L = window.__ironlog; L.state.sessions.push(s); L.state = L.normalize(L.state); L.saveNow(); }, own('own5'));
      await P.signIn('g@example.com');
      await P.signOutKeep();
      await P.ev(s => { const L = window.__ironlog; L.state.sessions.push(s); L.state = L.normalize(L.state); L.saveNow(); }, { ...own('own6'), date: '2026-10-02' });
      await P.signIn('h@example.com', true);
      await P.page.click('#modal [data-act="mAlt"]');
      await P.page.waitForFunction(() => { const c = window.__ironlog.cloudState(); return c.on && c.status === 'synced'; }, null, { timeout: 15000 }).catch(() => {}); await wait(1200);
      await P.ev(() => { const L = window.__ironlog; L.state.settings.onboarded = true; L.saveNow(); });
      await P.signOutKeep('mOk');
      ok(!(await P.cloud()).acct && (await P.cloud()).aside.join() === '2', 'set up: signed out of H with the menu\'s Sign Out, the notes forgotten, G\'s log (2 sessions) kept aside', await P.cloud());
      await P.signIn('g@example.com');
      const c = await P.cloud();
      ok(c.sessions.slice().sort().join() === 'own5,own6' && sessIn('g@example.com').includes('own6') && !c.aside.length, 'signing in to G again: its log comes back from aside, the session logged on this phone only with it, on the phone and in the account, and nothing is kept aside', { cloud: c, g: sessIn('g@example.com') });
      await P.ctx.close();
    }

    // ---- L3-3 (the full review of 2026-11-17), a log kept aside joined with the phone's: every log holds a record for every
    // library lift, so both hold bench, and the kept-aside log's whole record won, dropping the bench settings set only in
    // the phone's log. Joined field by field, as a first sign-in joins two logs: J's log, kept aside, has bench in lb with
    // its own step, heaviest load and bar; the phone's log (from K) set only bench's note. "Add it to this account" keeps
    // both on the phone and in J. Fails on 2.71 (the note lost).
    {
      fake.addUser('j@example.com', 'correct horse 9'); fake.addUser('k@example.com', 'correct horse 9');
      const P = await device();
      await P.ev(s => { const L = window.__ironlog; L.state.sessions.push(s); Object.assign(L.state.exercises.find(e => e.id === 'bench'), { unit: 'lb', inc: 1.25, maxLoad: 140, barKg: 15 }); L.state = L.normalize(L.state); L.saveNow(); }, own('own7'));
      await P.signIn('j@example.com');
      await P.signOutKeep();
      await P.signIn('k@example.com', true);
      await P.page.click('#modal [data-act="mAlt"]');
      await P.page.waitForFunction(() => { const c = window.__ironlog.cloudState(); return c.on && c.status === 'synced'; }, null, { timeout: 15000 }).catch(() => {}); await wait(1200);
      await P.ev(s => { const L = window.__ironlog; L.state.sessions.push(s); L.state.exercises.find(e => e.id === 'bench').note = 'Grip at the rings'; L.state = L.normalize(L.state); L.saveNow(); }, { ...own('own8'), date: '2026-10-02' });
      await P.signOutKeep();
      ok((await P.cloud()).aside.join() === '1', 'set up: J\'s log kept aside, the phone on a copy of K\'s log with its own session', await P.cloud());
      await P.signIn('j@example.com', true);
      await P.page.click('#modal [data-act="mOk"]');
      await P.page.waitForFunction(() => { const c = window.__ironlog.cloudState(); return c.on && c.status === 'synced'; }, null, { timeout: 15000 }).catch(() => {}); await wait(1500);
      const bench = await P.ev(() => { const e = window.__ironlog.state.exercises.find(x => x.id === 'bench'); return { unit: e.unit || null, inc: e.inc || null, maxLoad: e.maxLoad || null, barKg: e.barKg || null, note: e.note }; });
      const core = (() => { const u = fake.users.get('j@example.com'); const r = fake.saved().find(x => x.user_id === u.id && /\/core$/.test(x.path)); const e = r ? (JSON.parse(r.data.json).exercises || []).find(x => x.id === 'bench') : null; return e ? { unit: e.unit || null, inc: e.inc || null, maxLoad: e.maxLoad || null, barKg: e.barKg || null, note: e.note } : null; })();
      const want = JSON.stringify({ unit: 'lb', inc: 1.25, maxLoad: 140, barKg: 15, note: 'Grip at the rings' });
      ok(JSON.stringify(bench) === want && JSON.stringify(core) === want && (await P.cloud()).sessions.slice().sort().join() === 'own7,own8', 'Add it to this account, with J\'s log kept aside: bench keeps J\'s kg/lb, step, heaviest load and bar and the note set in the phone\'s log, on the phone and in J, and both sessions (L3-3)', { phone: bench, account: core, sessions: (await P.cloud()).sessions });
      await P.ctx.close();
    }

    // ---- The review of the fix commit (PENDING 333, its finding 1): two tabs signed in to one account, then the menu's Sign
    // out in one (the log leaves the phone, the notes are forgotten). The other tab, slow to hear it, wrote its old notes back
    // over the forgotten ones and the first tab took them from it, so the next sign-in read the empty log as every session
    // deleted and emptied the account. It also arose unforced, about one run in fifteen.
    {
      fake.addUser('i@example.com', 'correct horse 9');
      const P = await device();
      await P.ev(ss => { const L = window.__ironlog; for (const s of ss) L.state.sessions.push(s); L.state = L.normalize(L.state); L.saveNow(); }, [0, 1, 2].map(i => ({ ...own('own' + (7 + i)), date: '2026-10-0' + (i + 1) })));
      await P.signIn('i@example.com');
      const T = await P.tab(true);
      await T.page.waitForFunction(() => { const c = window.__ironlog.cloudState(); return c.on && c.status === 'synced'; }, null, { timeout: 15000 }).catch(() => {}); await wait(800);
      ok(sessIn('i@example.com').length === 3 && (await T.cloud()).on, 'set up: two tabs signed in to I, its three sessions in the account', { i: sessIn('i@example.com'), t: await T.cloud() });
      await P.signOutKeep('mOk'); await wait(3000);
      const stored = await P.ev(() => { const n = JSON.parse((localStorage.getItem('ironlog.v1.notes') ?? localStorage.getItem('ironlog.v1.sync')) || 'null'); return { acct: n ? n.acct || null : null, docs: n ? Object.keys(n.meta || {}).length : 0 }; });
      ok(!stored.acct && !stored.docs, 'the menu\'s Sign Out in one tab: the notes stay forgotten; the slow tab\'s old notes, written before it heard, do not stand (d04ec3b: the notes named I again, with 3 documents)', stored);
      await T.page.close();
      await P.signIn('i@example.com');
      const c = await P.cloud();
      ok(sessIn('i@example.com').length === 3 && c.sessions.length === 3, 'signing in to I again: its three sessions are in the account and back on the phone (d04ec3b and 61f6b03: none, everywhere)', { cloud: c, i: sessIn('i@example.com') });
      await P.ctx.close();
    }

    ok(!errors.length, 'no page errors', errors.slice(0, 5));
    await browser.close(); await fake.close(); fs.rmSync(tmp, { recursive: true, force: true });
}

/* ---------- S-17: a sign-in the server refuses as the phone opens (moved from tests/r65b.js in 2.51, every check kept) ----------
   r65b: the r63 audit's NEW-3, on the built app against the stand-in Supabase
   server (tests/fake-supabase.js), as tests/r64b.js runs its cases. A phone
   opened with its sign-in expired, whose refresh the server refuses: the
   account library signs the phone out itself, and before r65 nothing said so
   (the phone read "Saved on this phone only" as if never signed in). The case
   fails on r64 (`node tests/r65b.js <a dist folder built from r64>`); the
   others are guards, that only a sign-out the phone did not make says so:
     N1  opened with an expired sign-in the server refuses: "Sign in again to
         sync" once, signed out, the log kept;
     N2  Sign Out on this phone: no "Sign in again" (a guard);
     N3  Sign Out in another tab: this tab says nothing either (a guard), also
         when it hears of it over a minute later (N3b, a phone's background tab);
     N4  a sign-in refused during a sync says it once, not twice (a guard on
         r64's F10, which also signs the phone out);
     N5  opened with an expired sign-in whose refresh gets no answer: still
         signed in, nothing said (a guard);
     N6  a phone never signed in, reopened: nothing said (a guard);
     N7  signed out of one account and into another that the server then
         refuses as the phone opens: said, once (the mark is the first's).
*/
async function from_r65b() {
  let ok = okAs('S-17');
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'ironlog-r65b-'));
  fs.cpSync(SRC, tmp, { recursive: true });
  const PW = 'correct horse 9';
  const REFRESH = '**/auth/v1/token?grant_type=refresh_token*';
  const REFUSE = r => r.fulfill({ status: 400, contentType: 'application/json', body: JSON.stringify({ code: 400, error_code: 'refresh_token_not_found', msg: 'Invalid Refresh Token: Refresh Token Not Found' }) });
  const AGAIN = /Sign-in expired\. Sign in again to keep saving\./;
    const fake = await start(tmp);
    const ip = path.join(tmp, 'index.html');
    fs.writeFileSync(ip, H.cspFix(fs.readFileSync(ip, 'utf8').replace(/"url":"https:\/\/[a-z0-9]+\.supabase\.co"/, `"url":"${fake.base}"`), fake.base));
    const APP = fake.base + '/ironlog/';
    const browser = await H.engine.launch();
    // Each case collects its own lines, printed in a fixed order at the end, since the cases run side by side.
    const results = [];
    function report(name) {
      const lines = [];
      results.push({ name, lines });
      return (c, m, x) => lines.push([!!c, m + (c || x === undefined ? '' : ' ' + JSON.stringify(x))]);
    }
    // Every toast a page shows, kept across its reloads in this tab.
    const TOASTS = () => {
      window.__toasts = JSON.parse(sessionStorage.getItem('__toasts') || '[]');
      const hook = () => {
        const el = document.getElementById('toast');
        if (!el) { setTimeout(hook, 20); return; }
        const seen = () => {
          if (el.hidden) return;
          const t = el.innerText.replace(/\s+/g, ' ').trim(), last = window.__toasts[window.__toasts.length - 1];
          if (t && (!last || last.text !== t || Date.now() - last.at > 3000)) { window.__toasts.push({ at: Date.now(), text: t }); sessionStorage.setItem('__toasts', JSON.stringify(window.__toasts)); }
        };
        // A toast already up when the hook finds the element counts too.
        seen();
        new MutationObserver(seen).observe(el, { childList: true, subtree: true, attributes: true, characterData: true });
      };
      hook();
    };
    async function tabOf(ctx) {
      const page = await ctx.newPage();
      const st = { errors: [] };
      page.on('pageerror', e => st.errors.push('page error: ' + e.message));
      await page.goto(APP); await page.waitForFunction(() => window.__ironlog && window.__libs && window.__libs.chart, null, { timeout: 15000 });
      const D = { ctx, page, st, ev: (f, a) => page.evaluate(f, a) };
      D.toasts = () => page.evaluate(() => window.__toasts || []);
      D.again = since => D.toasts().then(t => t.filter(x => x.at >= since && AGAIN.test(x.text)));
      D.user = () => page.evaluate(() => { const u = window.__ironlog.acctUser(); return u ? u.email : null; });
      D.cloud = () => page.evaluate(() => window.__ironlog.cloudState());
      D.synced = (ms = 15000) => page.waitForFunction(() => { const c = window.__ironlog.cloudState(); return c.on && c.status === 'synced'; }, null, { timeout: ms }).then(() => true, () => false);
      D.signIn = async email => {
        await page.evaluate(() => window.__ironlog.ACT.acctOpen({ dataset: { mode: 'signin' } }));
        await page.waitForSelector('#modal [data-abind="email"]');
        await page.fill('#modal [data-abind="email"]', email); await page.fill('#modal [data-abind="pw"]', PW);
        await page.click('#modal [data-act="acctSubmit"]');
        await page.waitForFunction(() => { const m = window.__ironlog.ui.modal; return !m || !m.busy; }, null, { timeout: NET_MS + 10000 }).catch(() => {});
      };
      // A weigh-in typed on this phone and saved as a tap saves it.
      D.weigh = id => page.evaluate(id => { const L = window.__ironlog; L.state.bodyweights.push({ id, date: L.today(), kg: 80 }); L.saveNow(); }, id);
      D.has = id => page.evaluate(id => window.__ironlog.state.bodyweights.some(b => b.id === id) && ((window.__ironlog.storedText ? window.__ironlog.storedText() : localStorage.getItem('ironlog.v1')) || '').includes(id), id);
      // The phone's sign-in as if it had sat closed past its expiry: the server's token expired, and the phone's record of it says so too.
      D.expire = async email => { fake.expireTokens(email); await page.evaluate(() => { const k = 'ironlog.auth'; const s = JSON.parse(localStorage.getItem(k)); s.expires_at = Math.floor(Date.now() / 1000) - 10; localStorage.setItem(k, JSON.stringify(s)); }); };
      D.reload = async () => { await page.reload(); await page.waitForFunction(() => window.__ironlog, null, { timeout: 15000 }); };
      return D;
    }
    async function phone(o = {}) {
      const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, serviceWorkers: 'block' });
      await quietHibp(ctx);
      await ctx.addInitScript(TOASTS);
      const D = await tabOf(ctx);
      await D.ev(() => { localStorage.setItem('ironlog.v1.installLater', '1'); localStorage.setItem('ironlog.v1.tipWake', '1'); const L = window.__ironlog; L.state.settings.onboarded = true; L.saveNow(); L.render(); });
      D.close = () => H.settle(ctx.close(), 'a context');
      return D;
    }
    // A weigh-in's id for an account (an id keeps to letters, digits and . : - _, or normalize gives it another).
    const wid = email => 'w-' + email.replace(/[^\w]/g, '');
    // A phone signed in and synced, a weigh-in in the account.
    async function signedIn(ok, email) {
      fake.addUser(email, PW);
      const D = await phone();
      await D.signIn(email); await D.synced();
      await D.weigh(wid(email)); await D.ev(() => window.__ironlog.flush()); await D.synced();
      ok((await D.user()) === email, `${email}: signed in and synced`);
      return D;
    }
    const until = async (fn, ms, step = 250) => { const end = Date.now() + ms; for (;;) { const v = await fn(); if (v || Date.now() > end) return v; await wait(step); } };

    // ---- N1: opened with an expired sign-in the server refuses.
    const n1 = (async () => {
      const ok = report('N1: a sign-in the server refuses as the phone opens');
      const D = await signedIn(ok, 'gone@example.com');
      await D.ctx.route(REFRESH, REFUSE);
      await D.expire('gone@example.com');
      const t = Date.now();
      await D.reload();
      const said = await until(async () => (await D.again(t)).length > 0, 15000);
      await wait(3000);
      const all = await D.again(t);
      // What the phone held, for a failure's line: who it reads as signed in, the sign-in and sign-out records, the sync, and the error log's account lines.
      const held = await D.ev(() => { const L = window.__ironlog; return { user: L.acctUser(), auth: !!localStorage.getItem('ironlog.auth'), out: localStorage.getItem('ironlog.auth.out'), cloud: L.cloudState(), log: (L.logBuf || []).filter(e => /auth|sync|cloud/.test(e.a)).slice(-6).map(e => [e.a, String(e.m).slice(0, 160)]) }; });
      ok(said && all.length === 1, 'the phone opened with a sign-in the server refuses: a toast says to sign in again, once (r64: nothing)', { toasts: await D.toasts(), held });
      ok(!(await D.user()), 'and the phone reads signed out, so Sign in shows');
      ok(await D.has(wid('gone@example.com')), 'the log stays on the phone (the weigh-in, in memory and saved)');
      ok(!D.st.errors.length, 'no page errors', D.st.errors.slice(0, 3));
      await D.close();
    })();

    // ---- N2: Sign out on this phone says what it always said, nothing more.
    const n2 = (async () => {
      const ok = report('N2: Sign Out on this phone (a guard)');
      const D = await signedIn(ok, 'out@example.com');
      const t = Date.now();
      await D.ev(() => window.__ironlog.ACT.acctSignOut({ dataset: {} }));
      await D.page.waitForSelector('#modal [data-act="mOk"]', { timeout: 5000 }).then(() => D.page.click('#modal [data-act="mOk"]')).catch(() => {});
      await until(async () => !(await D.user()), 10000);
      await wait(4000);
      ok(!(await D.user()) && !(await D.again(t)).length, 'signed out here: no "Sign in again"', { toasts: await D.toasts() });
      // Reopened after it: nothing either.
      const t2 = Date.now();
      await D.reload(); await wait(4000);
      ok(!(await D.again(t2)).length, 'and reopened after it: nothing said', { toasts: await D.toasts() });
      ok(!D.st.errors.length, 'no page errors', D.st.errors.slice(0, 3));
      await D.close();
    })();

    // ---- N3: Sign out in another tab of the same app.
    const n3 = (async () => {
      const ok = report('N3: Sign Out in another tab (a guard)');
      const D = await signedIn(ok, 'twotabs@example.com');
      const B = await tabOf(D.ctx);
      await until(async () => (await B.user()) === 'twotabs@example.com', 10000);
      const t = Date.now();
      await D.ev(() => window.__ironlog.ACT.acctSignOut({ dataset: {} }));
      await D.page.waitForSelector('#modal [data-act="mOk"]', { timeout: 5000 }).then(() => D.page.click('#modal [data-act="mOk"]')).catch(() => {});
      await until(async () => !(await B.user()), 10000);
      await wait(4000);
      ok(!(await B.user()), 'the other tab reads signed out');
      ok(!(await B.again(t)).length && !(await D.again(t)).length, 'neither tab says to sign in again', { a: await D.toasts(), b: await B.toasts() });
      ok(!D.st.errors.length && !B.st.errors.length, 'no page errors', [...D.st.errors, ...B.st.errors].slice(0, 3));
      await D.close();
    })();

    // ---- N3b: Sign out in another tab, heard over a minute later (a phone's background tab, resumed).
    const n3b = (async () => {
      const ok = report('N3b: Sign Out in another tab, heard late (a guard)');
      const D = await signedIn(ok, 'late@example.com');
      // The second tab's messages from the other tabs wait while it is away, and arrive when it is back, as a suspended tab's do.
      await D.ctx.addInitScript(() => {
        window.__held = []; window.__hold = false;
        const Orig = window.BroadcastChannel;
        window.BroadcastChannel = class extends Orig {
          constructor(name) {
            super(name); this.__ls = [];
            super.addEventListener('message', ev => { if (window.__hold) window.__held.push([this, ev]); else for (const l of this.__ls) l.call(this, ev); });
          }
          addEventListener(type, fn, o) { if (type === 'message') this.__ls.push(fn); else super.addEventListener(type, fn, o); }
        };
        window.__release = () => { window.__hold = false; for (const [ch, ev] of window.__held.splice(0)) for (const l of ch.__ls) l.call(ch, ev); };
      });
      const B = await tabOf(D.ctx);
      await until(async () => (await B.user()) === 'late@example.com', 10000);
      await B.ev(() => { window.__hold = true; });
      const t = Date.now();
      await D.ev(() => window.__ironlog.ACT.acctSignOut({ dataset: {} }));
      await D.page.waitForSelector('#modal [data-act="mOk"]', { timeout: 5000 }).then(() => D.page.click('#modal [data-act="mOk"]')).catch(() => {});
      await until(async () => !(await D.user()), 10000);
      await wait(65000);
      await B.ev(() => window.__release());
      await until(async () => !(await B.user()), 10000);
      await wait(3000);
      ok(!(await B.again(t)).length, 'the other tab, hearing of the sign-out 65 s later, says nothing (a mark of the sign-out, not a minute\'s grace)', await B.toasts());
      ok(!D.st.errors.length && !B.st.errors.length, 'no page errors', [...D.st.errors, ...B.st.errors].slice(0, 3));
      await D.close();
    })();

    // ---- N4: a sign-in refused during a sync says so once.
    const n4 = (async () => {
      const ok = report('N4: a sign-in refused during a sync, once (a guard on F10)');
      const D = await signedIn(ok, 'mid@example.com');
      fake.expireTokens('mid@example.com');
      await D.ctx.route(REFRESH, REFUSE);
      const t = Date.now();
      await D.weigh('w-mid2'); await D.ev(() => window.__ironlog.flush()).catch(() => {});
      await until(async () => (await D.again(t)).length > 0, 15000);
      await wait(4000);
      ok((await D.again(t)).length === 1, 'the refusal met by a sync: "Sign in again" once, not again as the phone is signed out', { toasts: await D.toasts() });
      ok(await D.has('w-mid2'), 'the weigh-in stays on the phone');
      ok(!D.st.errors.length, 'no page errors', D.st.errors.slice(0, 3));
      await D.close();
    })();

    // ---- N7: signed out of one account, into another, and that one refused as the phone opens, all within a minute.
    const n7 = (async () => {
      const ok = report('N7: another account, refused just after a sign-out');
      const D = await signedIn(ok, 'first@example.com');
      await D.ev(() => window.__ironlog.ACT.acctSignOut({ dataset: {} }));
      await D.page.waitForSelector('#modal [data-act="mOk"]', { timeout: 5000 }).then(() => D.page.click('#modal [data-act="mOk"]')).catch(() => {});
      await until(async () => !(await D.user()), 10000);
      fake.addUser('second@example.com', PW);
      await D.signIn('second@example.com'); await D.synced();
      await D.weigh(wid('second@example.com')); await D.ev(() => window.__ironlog.flush()); await D.synced();
      await D.ctx.route(REFRESH, REFUSE);
      await D.expire('second@example.com');
      const t = Date.now();
      await D.reload();
      await until(async () => (await D.again(t)).length > 0, 15000);
      await wait(3000);
      ok((await D.again(t)).length === 1 && !(await D.user()), 'the second account refused as the phone opens: said once, though the first was signed out a moment before (the mark is the first account\'s)', { toasts: await D.toasts() });
      ok(await D.has(wid('second@example.com')), 'the log stays on the phone');
      ok(!D.st.errors.length, 'no page errors', D.st.errors.slice(0, 3));
      await D.close();
    })();

    // ---- N5: opened with an expired sign-in whose refresh gets no answer.
    const n5 = (async () => {
      const ok = report('N5: a refresh with no answer as the phone opens (a guard)');
      const D = await signedIn(ok, 'quiet@example.com');
      await D.ctx.route(REFRESH, r => r.abort('failed'));
      await D.expire('quiet@example.com');
      const t = Date.now();
      await D.reload();
      // The library's start waits out the limit for the refresh before it answers who is signed in (r64, F3).
      await until(async () => (await D.user()) === 'quiet@example.com', NET_MS + 15000);
      await wait(3000);
      ok(!(await D.again(t)).length && (await D.user()) === 'quiet@example.com', 'no answer is not a refusal: still signed in, nothing said', { user: await D.user(), toasts: await D.toasts() });
      ok(await D.has(wid('quiet@example.com')), 'the log stays on the phone');
      ok(!D.st.errors.length, 'no page errors', D.st.errors.slice(0, 3));
      await D.close();
    })();

    // ---- N6: a phone never signed in.
    const n6 = (async () => {
      const ok = report('N6: a phone never signed in, reopened (a guard)');
      const D = await phone();
      const t = Date.now();
      await D.reload(); await wait(3000);
      ok(!(await D.again(t)).length && !(await D.user()), 'nothing said', await D.toasts());
      ok(!D.st.errors.length, 'no page errors', D.st.errors.slice(0, 3));
      await D.close();
    })();

    await Promise.all([n1, n2, n3, n3b, n4, n5, n6, n7].map(p => p.catch(e => { results.push({ name: 'a case threw', lines: [[false, String(e && e.stack || e)]] }); })));
    for (const r of results) {
      console.log('# ' + r.name);
      for (const [c, m] of r.lines) ok(c, m);
    }
    await H.settle(browser.close(), 'the browser'); await fake.close(); fs.rmSync(tmp, { recursive: true, force: true });
}

/* ---------- S-9: the profile photo is the account's (moved from tests/r80b.js in 2.51, every check kept) ----------
   2.34 (build r80; PENDING.md's tracker, R79-1): the profile photo is the account's (V, 2026-11-08: "we should be
   treating it like an account"), on the standalone build against the stand-in Supabase server
   (tests/fake-supabase.js), as tests/accounts.js runs it. Run first on 2.33 (`node tests/r80b.js <a dist folder built
   from r79>`), where each section fails unless it says it guards:
     1  A photo added while signed in is written to the account as its own document, a JPEG data address and nothing
        else, beside the log's documents and never one of them; a second phone signed in to the account shows it.
     2  Removed on one phone, it goes from the account and from the other phone at its next sync.
     3  Sign Out, either way (the log taken off the phone, or a copy kept), takes the photo off the phone with its
        note and Today's line answered; the account keeps it. Another account signed in on that phone shows its own
        photo, or none, and Today's line is offered again. Signed out, the menu offers no photo.
     4  A photo 2.33 kept on the phone, with no note of an account, goes up to the account the phone syncs with when
        the account has none; one the account has replaces a 2.33 copy that never reached it... only when the
        account's is the later change, which a 2.33 copy (no time of its own) never is (it goes up first).
     5  Of two phones' changes, the later is kept: a photo added on a phone while another phone's older one is in the
        account replaces it, and an older change waiting to be sent never replaces a newer one in the account.
     6  Delete My Account takes the photo off the phone; Erase Everything while syncing removes it from the account.
     8  (The review of 2.34, F2) A photo change not yet in the account is never lost at sign-out: Sign Out sends it
        first; one the account refuses stops Sign Out with "Not in your account yet"; "Keep on this phone and sign
        out" keeps it, and signing back in sends it. Fails on ba0eb22 (the new photo lost) as on 2.33 (phone-only).
     9  (The review of 2.34, F1) A confirmation or reset link opened from Gmail on Android, in a browser tab (referrer
        android-app://com.google.android.gm/), is a tab: it asks "Where do you use Ironlog?", and after a new
        password says to sign in from the home-screen app, leaving the tab signed out. Fails on ba0eb22; 2.33 passes.
     7  Guards: no page errors on either phone, and the log's documents are as before (the photo is never in them).
*/
async function from_r80b() {
  let ok = okAs('S-9');
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'ironlog-r80b-'));
  fs.cpSync(SRC, tmp, { recursive: true });
  const PW = 'correct horse 9';
  const JPEG = /^data:image\/jpeg;base64,[A-Za-z0-9+/]+={0,2}$/;
    const fake = await start(tmp);
    const ip = path.join(tmp, 'index.html');
    fs.writeFileSync(ip, H.cspFix(fs.readFileSync(ip, 'utf8').replace(/"url":"https:\/\/[a-z0-9]+\.supabase\.co"/, `"url":"${fake.base}"`), fake.base));
    const APP = fake.base + '/ironlog/';
    const browser = await H.engine.launch();
    const errors = [];
    /** A phone: the built app, set up, signed out. */
    async function device(init) {
      const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, serviceWorkers: 'block' });
      await quietHibp(ctx);
      if (init) await ctx.addInitScript(init);
      const page = await ctx.newPage();
      page.on('pageerror', e => errors.push('page error: ' + e.message));
      page.on('console', m => { if (m.type() === 'error' && !/Failed to load resource|status of 4\d\d/.test(m.text())) errors.push('console: ' + m.text()); });
      const ready = () => page.waitForFunction(() => window.__ironlog && window.__libs && window.__libs.chart, null, { timeout: 15000 });
      await page.goto(APP); await ready();
      await page.evaluate(() => { localStorage.setItem('ironlog.v1.installLater', '1'); localStorage.setItem('ironlog.v1.tipWake', '1'); const L = window.__ironlog; L.state.settings.onboarded = true; L.saveNow(); L.render(); });
      const D = { ctx, page, ev: (f, a) => page.evaluate(f, a) };
      D.reload = async () => { await page.reload(); await ready(); await wait(1200); };
      D.synced = () => page.waitForFunction(() => { const c = window.__ironlog.cloudState(); return c.on && c.status === 'synced'; }, null, { timeout: 15000 }).then(() => true, () => false);
      D.signIn = async email => {
        // After a sign-out that took the log off, the app opens on the first page, which has its own Sign in (as tests/r55b.js reaches it).
        const ob = await page.evaluate(() => { const p = document.getElementById('obPage'); return p ? p.dataset.step : null; });
        if (ob) { if (await page.$('#obPage [data-act="obAcctBack"]')) { await page.click('#obPage [data-act="obAcctBack"]'); await wait(200); } await page.click('#obPage [data-act="acctOpen"][data-mode="signin"]'); }
        else { await page.click('#saveState'); await wait(250); await page.click('#modal [data-act="acctOpen"][data-mode="signin"]'); }
        await wait(200);
        await page.fill('#modal [data-abind="email"]', email); await page.fill('#modal [data-abind="pw"]', PW);
        await page.click('#modal [data-act="acctSubmit"]');
        await page.waitForFunction(() => { const m = window.__ironlog.ui.modal; return !m || !m.busy; }, null, { timeout: 10000 });
        await D.synced(); await wait(1500);
        await page.evaluate(() => { if (window.__ironlog.ui.modal) document.querySelector('#modal [data-act="mClose"], #modal .sheet-h [aria-label="Close"]') && document.querySelector('#modal [data-act="mClose"], #modal .sheet-h [aria-label="Close"]').click(); });
      };
      /** Pulls from the account, as the app does when it comes back to the front. */
      D.pull = async () => { await page.evaluate(() => window.__ironlog.sync()); await wait(1500); await D.synced(); };
      /** What this phone holds and shows: its copy, the note, Today's line answered, the menu button's photo. */
      D.photo = () => page.evaluate(() => ({
        held: localStorage.getItem('ironlog.v1.photo'),
        note: localStorage.getItem('ironlog.v1.photoSync'),
        asked: localStorage.getItem('ironlog.v1.photoAsked'),
        shown: !!document.querySelector('#saveState img.ssb-ph'),
        src: (document.querySelector('#saveState img.ssb-ph') || {}).src || null
      }));
      D.pick = async (color) => {
        await page.click('#saveState'); await wait(300);
        const b64 = await page.evaluate(c => { const cv = document.createElement('canvas'); cv.width = 300; cv.height = 300; const x = cv.getContext('2d'); x.fillStyle = c; x.fillRect(0, 0, 300, 300); return cv.toDataURL('image/png').split(',')[1]; }, color);
        // With a photo already, it is changed where a lifter changes it: opened large from the menu, Change photo (2.60).
        if (await page.evaluate(() => !!document.querySelector('#modal #menuPhoto[data-act="photoView"]'))) { await page.click('#modal #menuPhoto'); await wait(250); }
        await page.setInputFiles('#modal input[data-photo]', { name: 'me.png', mimeType: 'image/png', buffer: Buffer.from(b64, 'base64') });
        await page.waitForFunction(() => !!document.querySelector('#saveState img.ssb-ph'), null, { timeout: 8000 }).catch(() => {});
        await wait(1500);
        await page.evaluate(() => { if (window.__ironlog.ui.modal) document.querySelector('#modal [data-act="mClose"], #modal .sheet-h [aria-label="Close"]') && document.querySelector('#modal [data-act="mClose"], #modal .sheet-h [aria-label="Close"]').click(); });
      };
      D.remove = async () => {
        await page.click('#saveState'); await wait(300);
        await page.click('#modal [data-act="photoDel"]'); await wait(250);
        await page.click('#modal [data-act="mOk"]'); await wait(1500);
        await page.evaluate(() => { if (window.__ironlog.ui.modal) document.querySelector('#modal [data-act="mClose"], #modal .sheet-h [aria-label="Close"]') && document.querySelector('#modal [data-act="mClose"], #modal .sheet-h [aria-label="Close"]').click(); });
      };
      D.signOut = async keep => {
        await page.click('#saveState'); await wait(250);
        await page.click('#modal [data-act="acctSignOut"]'); await wait(300);
        await page.click(keep ? '#modal [data-act="mAlt"]' : '#modal [data-act="mOk"]'); await wait(1500);
      };
      return D;
    }
    const uidOf = email => (fake.users.get(email) || {}).id;
    const photoRow = email => fake.saved().find(r => r.user_id === uidOf(email) && /\/photo$/.test(r.path)) || null;
    const photoIn = email => { const r = photoRow(email); if (!r) return undefined; try { return JSON.parse(r.data.json); } catch (e) { return 'unreadable'; } };
    const logPaths = email => fake.saved().filter(r => r.user_id === uidOf(email)).map(r => r.path.split('/').pop()).sort();

    fake.addUser('a@example.com', PW);
    fake.addUser('b@example.com', PW);

    // 1. Added on one phone, in the account, on the other phone.
    ok = okAs('S-9');
    const A = await device();
    await A.signIn('a@example.com');
    await A.pick('#c33');
    const inAcct = photoIn('a@example.com');
    ok(typeof inAcct === 'string' && JPEG.test(inAcct), '1. a photo added signed in is in the account as its own document, a JPEG data address', { has: inAcct === undefined ? 'no document' : typeof inAcct });
    ok(logPaths('a@example.com').includes('photo') && !logPaths('a@example.com').some(p => p !== 'photo' && /photo/.test(p)), '1. the account holds it as "photo", beside the log\'s documents', logPaths('a@example.com'));
    const B = await device();
    await B.signIn('a@example.com');
    let pb = await B.photo();
    ok(pb.shown && pb.held === inAcct, '1. the second phone signed in to the account shows the same photo', { shown: pb.shown, same: pb.held === inAcct });

    // 2. Removed on the second phone: gone from the account, and from the first phone at its next sync.
    ok = okAs('S-9');
    await B.remove();
    ok(photoIn('a@example.com') === null, '2. removed on one phone, the account holds no photo', photoIn('a@example.com'));
    await A.reload(); await A.synced(); await wait(800);
    let pa = await A.photo();
    ok(!pa.shown && !pa.held, '2. the first phone shows none after its next sync', pa);

    // 3. Sign out, both ways, takes the photo off the phone; the account keeps it; another account shows its own.
    ok = okAs('S-22');
    await A.pick('#3a6');
    const kept = photoIn('a@example.com');
    ok(typeof kept === 'string' && JPEG.test(kept), '3. a new photo is in the account again', typeof kept);
    await A.signOut(false);
    pa = await A.photo();
    ok(!pa.held && !pa.note && !pa.asked && !pa.shown, '3. signed out with the log taken off: no photo, note or answered line on the phone', pa);
    ok(photoIn('a@example.com') === kept, '3. the account keeps its photo', null);
    const noPick = await A.ev(async () => { document.getElementById('saveState').click(); await new Promise(r => setTimeout(r, 300)); const has = !!document.getElementById('menuPhoto'); document.querySelector('#modal [data-act="mClose"], #modal .sheet-h [aria-label="Close"]') && document.querySelector('#modal [data-act="mClose"], #modal .sheet-h [aria-label="Close"]').click(); return has; });
    ok(!noPick, '3. signed out, the menu offers no photo');
    await A.signIn('b@example.com');
    pa = await A.photo();
    ok(!pa.shown && !pa.held, '3. another account with no photo, signed in on that phone, shows none', pa);
    // An account with no log lands on Set up after a sign-out took the log off; set up, as the lifter would, then Today.
    await A.ev(() => { const L = window.__ironlog; L.state.settings.onboarded = true; L.saveNow(); L.ui.tab = 'today'; L.ui.pages = []; L.render(); });
    await wait(300);
    // Today's card carries the line: the photo's is its message of kind "photo".
    const line = await A.ev(() => !!document.querySelector('#notice[data-k="photo"]'));
    ok(line, "3. and Today's line offers a photo again");
    await A.signOut(true);
    pa = await A.photo();
    ok(!pa.held && !pa.note && !pa.asked, '3. signed out keeping a copy of the log: the photo goes too', pa);
    await A.signIn('a@example.com');
    pa = await A.photo();
    ok(pa.shown && pa.held === kept, "3. signed back in to the first account, its photo comes back", { shown: pa.shown, same: pa.held === kept });

    // 4. A photo 2.33 kept on the phone (no note) goes up to an account that has none.
    ok = okAs('S-24');
    fake.addUser('c@example.com', PW);
    const C = await device();
    const old = await C.ev(() => { const cv = document.createElement('canvas'); cv.width = 64; cv.height = 64; const x = cv.getContext('2d'); x.fillStyle = '#a63'; x.fillRect(0, 0, 64, 64); return cv.toDataURL('image/jpeg', 0.8); });
    await C.ev(u => localStorage.setItem('ironlog.v1.photo', u), old);
    await C.signIn('c@example.com');
    ok(photoIn('c@example.com') === old, "4. a photo 2.33 kept on the phone goes up to an account that has none", typeof photoIn('c@example.com'));
    const pc = await C.photo();
    ok(pc.shown && pc.held === old && /"up":false/.test(pc.note || ''), '4. and the phone notes it as the account\'s', pc.note);

    // 5. The later change is kept.
    ok = okAs('S-11');
    await A.pick('#36a'); // A writes a newer photo while B still holds none (it removed it in 2)
    const newer = photoIn('a@example.com');
    // B holds a change older than the account's, still to be sent: it must not replace the newer photo.
    await B.ev(() => { localStorage.setItem('ironlog.v1.photoSync', JSON.stringify({ uid: localStorage.getItem('ironlog.v1.photoSync') ? JSON.parse(localStorage.getItem('ironlog.v1.photoSync')).uid : '', et: 1, up: true })); localStorage.removeItem('ironlog.v1.photo'); });
    await B.reload(); await B.synced(); await wait(800);
    pb = await B.photo();
    ok(photoIn('a@example.com') === newer && pb.held === newer, '5. an older change waiting on a phone never replaces the newer photo in the account; the phone takes the newer', { acct: photoIn('a@example.com') === newer, phone: pb.held === newer });

    // 6. Erase everything while syncing removes the photo from the account; Delete my account takes it off the phone.
    ok = okAs('S-31');
    await B.ev(() => { const L = window.__ironlog; L.ui.tab = 'settings'; L.ui.pages = []; L.render(); L.ACT.setOpen({ dataset: { g: 'more' } }); });
    await B.ev(() => window.__ironlog.ui && document.querySelector('[data-act="resetAll"]') && document.querySelector('[data-act="resetAll"]').click());
    await wait(300);
    await B.page.click('#modal [data-act="mOk"]').catch(() => {});
    await wait(2500);
    ok(photoIn('a@example.com') === null, '6. Erase Everything while syncing removes the photo from the account', photoIn('a@example.com'));
    await C.ev(() => { const L = window.__ironlog; L.ui.tab = 'settings'; L.ui.pages = []; L.render(); L.ACT.setOpen({ dataset: { g: 'data' } }); });
    await wait(300);
    fake.deployDelete(true);
    const delBtn = await C.page.$('[data-act="acctDelete"]');
    if (delBtn) {
      await delBtn.evaluate(e => e.click()); await wait(300);
      await C.page.click('#modal [data-act="mOk"]').catch(() => {});
      await wait(2500);
      const pd = await C.photo();
      ok(!fake.users.has('c@example.com'), '6. (the account is deleted)');
      ok(!pd.held && !pd.note && !pd.shown, '6. Delete My Account takes the photo off the phone', pd);
    } else ok(false, '6. Delete My Account is reachable in Your data');

    // 8. A photo change not yet in the account, at sign-out (the review's F2).
    ok = okAs('S-22');
    // A step that cannot be taken (a build that signed out where it should not) is a failure of the section, not a crash, so 9 still runs.
    try {
    fake.addUser('f2@example.com', PW);
    const F = await device();
    await F.signIn('f2@example.com');
    await F.pick('#c33');
    const red = photoIn('f2@example.com');
    const refuse = async on => {
      if (!on) return F.page.unroute('**/rest/v1/rpc/records_push**');
      await F.page.route('**/rest/v1/rpc/records_push**', async r => {
        const q = r.request(), body = q.postData() || '';
        if (q.method() === 'POST' && /"kind":"photo"/.test(body)) return r.fulfill({ status: 500, contentType: 'application/json', body: '{"message":"refused"}' });
        return r.continue();
      });
    };
    await refuse(true);
    await F.pick('#36a');
    const blue = (await F.photo()).held;
    ok(blue && blue !== red && photoIn('f2@example.com') === red, '8. (setting up) a new photo the account refused stays on the phone, the account keeps the old', { phoneNew: blue !== red, acctOld: photoIn('f2@example.com') === red });
    // Still refused at sign-out: Sign out must say it has not reached the account, and remove nothing.
    await F.page.click('#saveState'); await wait(250);
    await F.page.click('#modal [data-act="acctSignOut"]'); await wait(300);
    await F.page.click('#modal [data-act="mOk"]').catch(() => {}); await wait(2500);
    const box = await F.ev(() => { const m = document.getElementById('modal'); return m && !m.hidden ? m.innerText.replace(/\s+/g, ' ') : ''; });
    const still = await F.ev(() => !!window.__ironlog.acctUser());
    ok(/Not in Your Account Yet/.test(box) && still && (await F.photo()).held === blue, '8. a photo the account still refuses stops Sign Out with "Not in your account yet", signed in, the photo kept', { box: box.slice(0, 120), signedIn: still });
    await F.ev(() => { const b = document.querySelector('#modal [data-act="mClose"], #modal .sheet-h [aria-label="Close"], #modal [data-act="mCancel"]'); if (b) b.click(); });
    await wait(300);
    // Accepted again: Sign out sends it first, so the account holds the new photo.
    await refuse(false);
    await F.signOut(false);
    ok(photoIn('f2@example.com') === blue, '8. once the account takes it, Sign Out sends the new photo before taking it off the phone', { acctIsNew: photoIn('f2@example.com') === blue, acctIsOld: photoIn('f2@example.com') === red });
    // Pieces of a damaged log, kept aside as the app keeps them: one where Settings shows it, one in the log's database.
    await F.signIn('f2@example.com');
    ok((await F.photo()).held === blue, '8. signed back in, the phone shows the new photo');
    const aside = put => F.ev(put => new Promise((res, rej) => {
      const L = window.__ironlog, q = L.logKept.db.transaction('meta', put ? 'readwrite' : 'readonly'), m = q.objectStore('meta');
      if (put) { localStorage.setItem(L.KEY + '.unreadable', '{"sessions":[{"id"'); m.put({ t: '{"cardio":[{', n: 1, b: '' }, 'unread:s-2026-11-1'); q.oncomplete = () => res(null); }
      else { const k = m.getAllKeys(); q.oncomplete = () => res({ shown: localStorage.getItem(L.KEY + '.unreadable'), kept: k.result.filter(x => String(x).startsWith('unread:')) }); }
      q.onerror = () => rej(q.error);
    }), put);
    await aside(true);
    const put = await aside(false);
    await F.signOut(false);
    const left = await aside(false);
    ok(put.shown && put.kept.length === 1 && !left.shown && left.kept.length === 0, '8. Sign Out that removes the log removes every damaged piece of it kept aside, by the button itself', { put, left });
    await F.signIn('f2@example.com');
    // Changed offline, then "Keep on this phone and sign out": kept, and sent when signed back in.
    await F.ctx.setOffline(true); await wait(300);
    await F.pick('#3a3');
    const green = (await F.photo()).held;
    await F.page.click('#saveState'); await wait(250);
    await F.page.click('#modal [data-act="acctSignOut"]'); await wait(300);
    const offBox = await F.ev(() => document.getElementById('modal').innerText.replace(/\s+/g, ' '));
    await F.page.click('#modal [data-act="mOk"]'); await wait(1500);
    ok(/Not in Your Account Yet/.test(offBox) && (await F.photo()).held === green, '8. offline, "Keep on this phone and sign out" keeps the photo changed offline', { box: offBox.slice(0, 80), kept: (await F.photo()).held === green });
    await F.ctx.setOffline(false); await wait(500);
    await F.signIn('f2@example.com');
    ok(photoIn('f2@example.com') === green && (await F.photo()).held === green, '8. signed back in online, the photo changed offline reaches the account and stays on the phone', { acct: photoIn('f2@example.com') === green, phone: (await F.photo()).held === green });
    // Another account on that phone never takes a photo kept for the first.
    await F.signOut(false);
    fake.addUser('f3@example.com', PW);
    await F.signIn('f3@example.com');
    ok(photoIn('f3@example.com') === undefined && !(await F.photo()).held, '8. guard: another account signed in on that phone gets no photo of the first', { acct: photoIn('f3@example.com'), phone: !!(await F.photo()).held });
    } catch (e) { ok(false, '8. the section ran to its end', String(e).slice(0, 200)); }

    // 9. A link from Gmail on Android opens in a browser tab (the review's F1).
    ok = okAs('S-30');
    fake.addUser('g@example.com', PW);
    const tok = async email => (await (await fetch(fake.base + '/auth/v1/token?grant_type=password', { method: 'POST', headers: { apikey: 'x', 'Content-Type': 'application/json' }, body: JSON.stringify({ email, password: PW }) })).json());
    const link = (t, type) => `${APP}index.html#access_token=${t.access_token}&expires_at=${t.expires_at}&expires_in=3600&refresh_token=${t.refresh_token}&token_type=bearer&type=${type}`;
    const fromGmail = `if (/access_token/.test(location.hash)) Object.defineProperty(Document.prototype, 'referrer', { get() { return 'android-app://com.google.android.gm/'; }, configurable: true });`;
    const sheetOf = D => D.ev(() => { const m = window.__ironlog.ui.modal; return m ? { kind: m.kind, mode: m.mode } : null; });
    const G = await device(fromGmail);
    await G.page.goto(link(await tok('g@example.com'), 'signup')); await G.page.waitForFunction(() => window.__ironlog, null, { timeout: 15000 }); await wait(2500);
    const gs = await sheetOf(G);
    ok(gs && gs.mode === 'where', '9. a confirmation link from Gmail, in a browser tab, asks "Where do you use Ironlog?"', gs);
    const Rr = await device(fromGmail);
    await Rr.page.goto(link(await tok('g@example.com'), 'recovery')); await Rr.page.waitForFunction(() => window.__ironlog, null, { timeout: 15000 }); await wait(2000);
    await Rr.page.fill('#modal [data-abind="pw"]', 'brand new horse 7').catch(() => {});
    await Rr.page.click('#modal [data-act="acctSubmit"]').catch(() => {}); await wait(2500);
    const rs = await sheetOf(Rr), rIn = await Rr.ev(() => !!window.__ironlog.acctUser());
    ok(rs && rs.mode === 'sent' && !rIn, '9. after a new password from a Gmail link, the tab says to sign in from the home-screen app and stays signed out', { sheet: rs, signedIn: rIn });

    // 7. Guards.
    ok = okAs('S-9');
    ok(!errors.length, '7. guard: no page errors on any phone', errors.slice(0, 5));
    await browser.close();
    await fake.close();
}

/* ---------- S-34 and S-35: one way of saving (2.96), on the built app, its own account code (scripts/cloud-supabase.js)
   and the SQL of SUPABASE.md, Parts 8 and 9, on a real Postgres engine behind the stand-in server. tests/saving.js and
   tests/rows.js check the rules on whole histories in Node; here the page is the one a phone opens. ---------- */
/** The stand-in server serving the built app at `SRC`, with phones to open on it. */
async function phonesOn(src, tag) {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'ironlog-' + tag + '-'));
  const PW = 'correct horse 9';
  // Without the rows' tables until a case has their SQL run: an account 2.95.9 saves there is one saved in documents.
  const fake = await start(tmp, { tables: false });
  /** Puts the built app at `dir` on the server, pointed at the stand-in account, as a release does. */
  const serve = dir => {
    for (const f of fs.readdirSync(tmp)) fs.rmSync(path.join(tmp, f), { recursive: true, force: true });
    fs.cpSync(dir, tmp, { recursive: true });
    const ip = path.join(tmp, 'index.html');
    fs.writeFileSync(ip, H.cspFix(fs.readFileSync(ip, 'utf8').replace(/"url":"https:\/\/[a-z0-9]+\.supabase\.co"/, `"url":"${fake.base}"`), fake.base));
  };
  serve(src);
  const APP = fake.base + '/ironlog/';
  const browser = await H.engine.launch();
  const errors = [];
  async function device() {
    const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, serviceWorkers: 'block' });
    await quietHibp(ctx);
    const page = await ctx.newPage();
    page.on('pageerror', e => errors.push('page error: ' + e.message));
    page.on('console', m => { if (m.type() === 'error' && !/Failed to load resource|status of 4\d\d/.test(m.text())) errors.push('console: ' + m.text()); });
    const ready = () => page.waitForFunction(() => window.__ironlog && window.__libs && window.__libs.chart, null, { timeout: 15000 });
    await page.goto(APP); await ready();
    await page.evaluate(() => { localStorage.setItem('ironlog.v1.installLater', '1'); localStorage.setItem('ironlog.v1.tipWake', '1'); const L = window.__ironlog; L.state.settings.onboarded = true; L.saveNow(); L.render(); });
    const D = { ctx, page, ev: (f, a) => page.evaluate(f, a) };
    /** Synced, and the sync's own pass over the rows ended. */
    D.settled = async () => {
      const synced = await page.waitForFunction(() => { const c = window.__ironlog.cloudState(); return c.on && c.status === 'synced'; }, null, { timeout: 15000 }).then(() => true, () => false);
      await wait(300);
      await page.waitForFunction(() => !window.__ironlog.rowsBusy(), null, { timeout: 15000 }).catch(() => {});
      return synced;
    };
    /** `synced` false: the account cannot answer yet, so nothing is waited for. */
    D.reload = async (synced = true) => { await page.reload(); await ready(); await wait(1200); if (synced) await D.settled(); };
    D.close = () => page.evaluate(() => { if (window.__ironlog.ui.modal) { const x = document.querySelector('#modal [data-act="mClose"], #modal .sheet-h [aria-label="Close"]'); if (x) x.click(); } });
    D.signIn = async (email, synced = true) => {
      await page.click('#saveState'); await wait(250); await page.click('#modal [data-act="acctOpen"][data-mode="signin"]'); await wait(200);
      await page.fill('#modal [data-abind="email"]', email); await page.fill('#modal [data-abind="pw"]', PW);
      await page.click('#modal [data-act="acctSubmit"]');
      await page.waitForFunction(() => { const m = window.__ironlog.ui.modal; return !m || !m.busy; }, null, { timeout: 10000 });
      if (synced) { await D.settled(); await wait(1500); await D.settled(); } else await wait(3000);
      await D.close();
    };
    D.pull = async () => { await page.evaluate(() => window.__ironlog.sync()); await wait(800); await D.settled(); };
    D.edit = async (f, a, synced = true) => { await page.evaluate(([src, a]) => { const L = window.__ironlog, f = new Function('return ' + src)(); L.act(() => f(L.state, a, L)); L.render(); }, [String(f), a]); await wait(1800); if (synced) await D.settled(); };
    /** Settings, then its page "More", opened: what they say of the account (`all`: the tab, whose first row says how the log is saved, and the page), and which buttons "More" has. */
    D.more = () => page.evaluate(() => { const L = window.__ironlog; L.ui.tab = 'settings'; L.ui.pages = []; L.render(); const tab = document.getElementById('view').innerText; L.ACT.setOpen({ dataset: { g: 'more' } }); document.querySelectorAll('#view details').forEach(d => { d.open = true; }); const line = document.getElementById('rowsLine'); const more = document.getElementById('view'); return { line: line ? line.textContent : null, copy: !!(more && more.querySelector('[data-act="diagCopy"]')), text: more ? more.innerText : '', all: tab + '\n' + document.getElementById('view').innerText }; });
    /** The log a lifter sees, by session: its id and note. */
    D.log = () => page.evaluate(() => window.__ironlog.state.sessions.map(s => s.id + ':' + s.notes).sort().join());
    return D;
  }
  return { fake, serve, device, errors, end: async () => { await browser.close(); await fake.close(); fs.rmSync(tmp, { recursive: true, force: true }); } };
}
const sessOf = (id, date, note) => ({ id, date, dayIdx: 0, dayId: null, dayName: 'Day', routineId: '', free: true, notes: note, ex: [{ exId: 'bench', sets: [{ w: 100, r: 5, rir: 2, warm: false, drop: false }] }] });
const put = (D, list) => D.ev(s => { const L = window.__ironlog; L.state.sessions = s; L.state = L.normalize(L.state); L.invalidate(); L.saveNow(); L.render(); }, list);
const liveRow = r => r.body !== null && !(r.gone_saw !== null && r.gone_saw === r.t && r.gone_saw_dev === r.dev);
/** The sessions the rows hold: each id, its note, and whether it is in the log. */
const rowSess = rows => rows.filter(r => r.kind === 'session').map(r => r.id + ':' + JSON.parse(r.body).notes + ':' + (liveRow(r) ? 'log' : 'deleted')).sort().join();
const layoutRow = rows => { const L = rows.find(r => r.kind === 'meta' && r.id === 'layout'); return L ? JSON.parse(L.body) : null; };
/** The documents of user `U`, as text. */
const docsOf = (fake, U) => JSON.stringify([...fake.rows.values()].filter(r => r.user_id === U.id).map(r => [r.path, r.data]).sort());
const CLEAN = /^Saving by rows since .+, 0 differences$/;
async function one_way() {
  const ok = okAs('S-34');
  const { fake, serve, device, errors, end } = await phonesOn(before(), 'rows');
  const asked = () => fake.log.filter(l => /\/rest\/v1\/(rpc\/)?records/.test(l));
  const U = fake.addUser('rows@example.com', 'correct horse 9'), V2 = fake.addUser('new@example.com', 'correct horse 9'), BAD = fake.addUser('part@example.com', 'correct horse 9');

  // ---- Two accounts saved in documents, by 2.95.9 on a project whose rows tables the server cannot find.
  const A = await device();
  await put(A, [sessOf('r1', '2026-11-03', 'one'), sessOf('r2', '2026-10-20', 'two')]);
  await A.signIn('rows@example.com');
  await A.edit(S => { S.sessions.find(s => s.id === 'r1').notes = 'edited before the tables'; });
  const BADDOCS = await device(); await put(BADDOCS, [sessOf('b1', '2026-11-03', 'one'), sessOf('b2', '2026-10-20', 'two')]); await BADDOCS.signIn('part@example.com');
  const docs = docsOf(fake, U);
  ok(/edited before the tables/.test(docs) && (await A.ev(() => window.__ironlog.cloudState().status)) === 'synced', '(set up) the account is saved in its documents');

  // ---- This build, the server still answering that it has no such table: it asks again, writes no document, and keeps what is typed on the phone.
  serve(SRC);
  const n0 = asked().length;
  await A.reload(false); await A.edit(S => { S.sessions.find(s => s.id === 'r2').notes = 'typed meanwhile'; }, null, false);
  await A.ev(() => window.__ironlog.sync()); await wait(800);
  const off = await A.ev(() => window.__ironlog.cloudState().status);
  ok(asked().length - n0 > 1 && off !== 'synced' && docsOf(fake, U) === docs && (await A.log()) === 'r1:edited before the tables,r2:typed meanwhile', 'the server answers that it has no such table: the app asks again, never says it is saved, writes no document, and the log stays on the phone', { asked: asked().length - n0, off, log: await A.log(), docs: docsOf(fake, U) === docs });

  // ---- The tables there: at the next visit the account, saved in documents until then, is moved whole, and its documents stay as they were.
  const R = await fake.recordsOn();
  const rowsOf = async (u = U) => R.rows(u.id, 'records');
  await A.reload();
  let rows = await rowsOf(), more = await A.more();
  // The highest level this build syncs at; an account none of whose lifts is planned as more than one kind of set is asked for the one before.
  const LEVEL = await A.ev(() => window.__ironlog.rowsLevel);
  // The level a log with none of the newer kinds of record asks for: every build since the rows reads it.
  const PLAIN = 4;
  ok(rowSess(rows) === 'r1:edited before the tables:log,r2:typed meanwhile:log' && layoutRow(rows).decides === 'rows' && layoutRow(rows).level === PLAIN, 'an account saved in documents is moved to its rows at the next visit, every session a row', { sess: rowSess(rows), layout: layoutRow(rows) });
  ok(docsOf(fake, U) === docs, 'and its documents stay as they were');
  ok((await A.log()) === 'r1:edited before the tables,r2:typed meanwhile', 'the phone shows the same log', await A.log());
  ok(CLEAN.test(more.line) && more.copy && !/Switch Back|Forget It|clean days/i.test(more.text), 'Settings > "More" says "Saving by rows since ..., 0 differences", with "Copy Diagnostics" and no "Switch Back" or "Forget It"', more.text);
  await A.ev(() => { document.querySelectorAll('#view details').forEach(d => { d.open = true; }); }); await A.page.click('#view [data-act="diagCopy"]');
  await wait(300);
  const sheet = await A.ev(() => { const t = document.querySelector('#modal textarea'); return t ? t.value : ''; });
  ok(/"rows": \{\s+"line": "Saving by rows since [^"]+, 0 differences"/.test(sheet), 'the "Diagnostics" sheet holds the same line', sheet.slice(0, 300));
  await A.close(); await A.ev(() => { const L = window.__ironlog; L.ui.tab = 'today'; L.ui.pages = []; L.render(); });

  // ---- An edit and a delete made in the app reach the rows, and no document.
  await A.edit(S => { S.sessions.find(s => s.id === 'r1').notes = 'edited with the tables'; });
  await A.edit(S => { const s = S.sessions.find(x => x.id === 'r2'); S.trash = [{ id: s.id, kind: 'session', date: '2026-11-23', data: JSON.parse(JSON.stringify(s)) }, ...S.trash]; S.sessions = S.sessions.filter(x => x.id !== 'r2'); });
  rows = await rowsOf();
  const r2 = rows.find(r => r.kind === 'session' && r.id === 'r2');
  ok(rowSess(rows) === 'r1:edited with the tables:log,r2:typed meanwhile:deleted' && r2.gone_day === '2026-11-23' && r2.gone_good === false && docsOf(fake, U) === docs, 'an edit and a delete made in the app: the edited copy in its row, the deleted session\'s row marked with its day and its copy kept, no document written', { sess: rowSess(rows), r2: r2 && [r2.gone_day, r2.gone_good] });

  // ---- A second phone: the same log, and nothing of the account written again.
  const had = JSON.stringify(rows);
  const B = await device();
  await B.signIn('rows@example.com');
  rows = await rowsOf();
  ok((await B.log()) === 'r1:edited with the tables' && JSON.stringify(rows) === had && CLEAN.test((await B.more()).line), 'a second phone signed in: the same log, no row written, its check clean', { log: await B.log(), line: (await B.more()).line, changed: rows.filter(r => !had.includes(JSON.stringify(r))).map(r => r.kind + '/' + r.id) });

  // ---- A new account, on a phone with a log: on its rows from the start, with no document ever written.
  const N = await device();
  await put(N, [sessOf('n1', '2026-11-03', 'mine')]);
  await N.signIn('new@example.com');
  ok(rowSess(await rowsOf(V2)) === 'n1:mine:log' && layoutRow(await rowsOf(V2)).decides === 'rows' && docsOf(fake, V2) === '[]', 'a new account is on its rows from the start, and no document is written for it', { sess: rowSess(await rowsOf(V2)), docs: docsOf(fake, V2).slice(0, 200) });

  // ---- A document of an account that cannot be read: nothing is moved or written, the phone keeps its log and says so, and the app's error log tells the owner.
  for (const r of fake.rows.values()) if (r.user_id === BAD.id && /\/s-2026-10/.test(r.path)) r.data = { ...r.data, json: '{"sessions":[{"id":"b2"' };
  const badDocs = docsOf(fake, BAD);
  const Q = await device(); await put(Q, [sessOf('q1', '2026-11-20', 'typed here')]);
  await Q.signIn('part@example.com', false);
  const q = await Q.more();
  const told = fake.errors.filter(e => e.row && e.row.area === 'rows-move');
  ok(docsOf(fake, BAD) === badDocs && (await rowsOf(BAD)).length === 0 && /q1:typed here/.test(await Q.log()) && /Part of your account could not be read\. Nothing in it was changed, and your log stays on this phone\./.test(q.all), 'a document that cannot be read: nothing of the account changes, the phone keeps its log and says so in Settings', { rows: (await rowsOf(BAD)).length, log: await Q.log(), said: q.all.match(/[^\n]*account[^\n]*/g) });
  ok(told.length >= 1 && /documents that cannot be read: s-2026-10/.test(told[0].row.message), 'and the app\'s error log says which document, so the owner sees it', fake.errors.map(e => e.row).slice(0, 3));

  // ---- The account asks for a build newer than this one: this build stops syncing and says to update; the log stays.
  const layout = layoutRow(rows);
  await R.call(U.id, 'records', 'push', [[{ kind: 'meta', id: 'layout', body: JSON.stringify({ ...layout, level: LEVEL + 1 }), t: Date.now() + 1000, dev: 'dev-new', a: 0 }]]);
  await A.ev(() => { const L = window.__ironlog; L.act(() => { L.state.sessions.find(s => s.id === 'r1').notes = 'typed after the account asked'; }); });
  await wait(2500); await A.ev(() => window.__ironlog.sync()); await wait(1500);
  const st = { c: await A.ev(() => window.__ironlog.cloudState()), more: await A.more() };
  ok(st.c.status === 'offline' && st.c.err === 'Update the app to keep saving to your account. Your log stays on this phone.' && st.more.all.includes(st.c.err) && !/Saving by rows/.test(st.more.line || ''), 'an account that asks for a newer build: the app stops syncing and Settings says "Update the app to keep saving to your account. Your log stays on this phone."', { c: st.c, line: st.more.line });
  ok(rowSess(await rowsOf()) === 'r1:edited with the tables:log,r2:typed meanwhile:deleted' && (await A.log()) === 'r1:typed after the account asked', 'nothing typed after that is written to the account, and it stays in the log on the phone', { rows: rowSess(await rowsOf()), log: await A.log() });
  ok(errors.length === 0, 'no error on any page', errors.slice(0, 3));
  await end();
}

/** The live app's own build, made from the repository at commit `at` as it was published. */
function builtAt(at) {
  const root = path.join(__dirname, '..'), dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ironlog-built-'));
  require('./sim').unpackAt(at, dir);
  fs.symlinkSync(path.join(root, 'node_modules'), path.join(dir, 'node_modules'));
  execFileSync('node', ['scripts/build.js', '--out', path.join(dir, 'built')], { cwd: dir, stdio: 'pipe' });
  return path.join(dir, 'built');
}
/** 2.95.9 as it was published, built once: the build whose accounts are saved in documents. */
let beforeDir = null;
const before = () => (beforeDir ||= builtAt('b30f55c4b23d8f5197dc610dbe8836ced615b4d4'));
process.on('exit', () => { if (beforeDir) fs.rmSync(path.dirname(beforeDir), { recursive: true, force: true }); });
/* A real update: two phones on 2.95.9 (build r153), their account saved in its documents, a workout open on one and a
   profile photo. The first updates and moves the account; the other goes on with 2.95.9's page open, then updates. */
async function real_update() {
  const ok = okAs('S-35');
  const { fake, serve, device, errors, end } = await phonesOn(before(), 'update');
  const R = await fake.recordsOn();
  const U = fake.addUser('update@example.com', 'correct horse 9');
  const rowsOf = async () => R.rows(U.id, 'records');
  const A = await device();
  await put(A, [sessOf('u1', '2026-11-03', 'one'), sessOf('u2', '2026-10-20', 'two'), sessOf('u3', '2026-10-06', 'three')]);
  await A.signIn('update@example.com');
  await A.edit(S => { S.bodyweights.push({ id: 'w1', date: '2026-11-03', kg: 80, demo: false }); S.settings.userName = 'made up'; });
  await A.edit((S, a, L) => { S.draft = L.normalize({ draft: { id: 'k1', date: '2026-11-24', dayIdx: 0, dayName: 'Day 1', startedAt: Date.now() - 600000, ex: [{ exId: 'bench', sets: [{ w: 100, r: 5, rir: 2, done: true }, { w: 100, r: 5, rir: 2, done: false }] }] } }).draft; });
  await A.page.click('#saveState'); await wait(300);
  const png = await A.ev(() => { const cv = document.createElement('canvas'); cv.width = 300; cv.height = 300; const x = cv.getContext('2d'); x.fillStyle = '#c33'; x.fillRect(0, 0, 300, 300); return cv.toDataURL('image/png').split(',')[1]; });
  await A.page.setInputFiles('#modal input[data-photo]', { name: 'me.png', mimeType: 'image/png', buffer: Buffer.from(png, 'base64') }); await wait(2000); await A.close(); await A.settled();
  const B = await device(); await B.signIn('update@example.com');
  ok(layoutRow(await rowsOf()).decides === 'docs' && (await B.log()) === 'u1:one,u2:two,u3:three', '(set up) on 2.95.9 the account is saved in its documents, on two phones', { layout: layoutRow(await rowsOf()), b: await B.log() });
  const seen = D => D.ev(() => { const L = window.__ironlog, S = L.state; const by = a => [...a].sort((x, y) => (x.id < y.id ? -1 : 1)); return L.canon ? L.canon({ s: by(S.sessions), b: S.bodyweights, d: S.draft, u: S.settings, r: S.routines, p: localStorage.getItem('ironlog.v1.photo') }) : JSON.stringify([by(S.sessions).map(s => [s.id, s.notes, s.date, s.ex]), S.bodyweights, S.draft && [S.draft.id, S.draft.ex], S.settings.userName, S.routines.map(r => r.id), localStorage.getItem('ironlog.v1.photo')]); });
  const was = await seen(A), docs = docsOf(fake, U);

  serve(SRC);
  await A.reload();
  const more = await A.more();
  ok((await seen(A)) === was, 'updated: the same sessions, weigh-in, settings, photo and open workout, its set still ticked', { was: was.slice(0, 300), now: (await seen(A)).slice(0, 300) });
  ok(layoutRow(await rowsOf()).decides === 'rows' && docsOf(fake, U) === docs && CLEAN.test(more.line), 'the account is on its rows, its documents as they were', { layout: layoutRow(await rowsOf()), line: more.line });
  await A.ev(() => { const L = window.__ironlog; L.ui.tab = 'today'; L.ui.pages = []; L.render(); });
  await A.edit(S => { S.sessions.find(s => s.id === 'u1').notes = 'typed on the new app'; S.draft.ex[0].sets[1].done = true; });
  await A.edit(S => { S.sessions = S.sessions.filter(s => s.id !== 'u3'); });
  await B.pull(); await B.pull();
  ok((await B.log()) === 'u1:typed on the new app,u2:two', 'the other phone, still on 2.95.9, takes what the updated one did', await B.log());
  await B.edit(S => { S.sessions.find(s => s.id === 'u2').notes = 'typed on 2.95.9'; }); await B.pull();
  await A.pull(); await A.pull();
  ok((await A.log()) === 'u1:typed on the new app,u2:typed on 2.95.9', 'and the updated one takes what it did', await A.log());
  await B.reload(); await B.pull(); await A.pull();
  ok((await seen(B)) === (await seen(A)) && (await A.log()) === 'u1:typed on the new app,u2:typed on 2.95.9' && (await B.ev(() => { const d = window.__ironlog.state.draft; return d && d.ex[0].sets.map(x => (x.done ? 'x' : '-')).join(''); })) === 'xx', 'both updated: one log on both, the workout open with both sets ticked', { a: await A.log(), b: await B.log() });

  // The old copy the account kept: it goes with "Remove Photo" and "Erase Everything", by the taps, and by nothing before them.
  const paths = () => [...fake.rows.values()].filter(r => r.user_id === U.id).map(r => r.path.split('/').pop()).sort();
  const n0 = paths().length;
  await A.close(); await A.page.click('#saveState'); await wait(300); await A.page.click('#modal [data-act="photoDel"]'); await wait(200); await A.page.click('#modal [data-act="mOk"]'); await wait(2500); await A.close();
  ok(docs.includes('/photo') && n0 > 3 && !paths().includes('photo') && paths().length === n0 - 1, '"Remove Photo": the photo kept in the account from before its move is gone too, the rest of that copy as it was', { n0, now: paths() });
  await A.ev(() => { const L = window.__ironlog; L.ui.tab = 'settings'; L.ui.pages = []; L.render(); L.ACT.setOpen({ dataset: { g: 'more' } }); document.querySelector('#view [data-act="resetAll"]').click(); }); await wait(200);
  await A.page.click('#modal [data-act="mOk"]'); await wait(3000);
  const texts = (await rowsOf()).map(r => r.body || '').join(' ') + docsOf(fake, U);
  ok(paths().length === 0 && !/typed on|made up|"u1"|"k1"/.test(texts), '"Erase Everything": nothing of the log is left in the account, the copy from before its move included', { now: paths(), rows: (await rowsOf()).filter(r => /typed on|made up|"u1"|"k1"/.test(r.body || '')).map(r => r.kind + '/' + r.id) });
  await A.ev(() => window.__ironlog.ACT.undo()); await wait(3000); await B.pull();
  ok((await A.log()) === 'u1:typed on the new app,u2:typed on 2.95.9' && (await B.log()) === (await A.log()) && paths().length === 0, 'and Undo still brings the log back, on both phones', { a: await A.log(), b: await B.log() });
  ok(errors.length === 0, 'no error on any page', errors.slice(0, 3));
  await end();
}

/* ---------- S-8: what Recently Deleted no longer keeps is gone, here and in the account (NEW-516) ----------
   It said 30 days, and an entry past them went only with the next deletion: 49 days on it was still on the phone and in
   the account. It goes as the app opens. A workout another phone brought back in time stays, and so does an earlier edit
   made there: letting go of old entries is no edit of the lifter's. */
async function kept_days() {
  const ok = okAs('S-8');
  const { fake, device, errors, end } = await phonesOn(SRC, 'kept');
  const R = await fake.recordsOn(), U = fake.addUser('kept@example.com', 'correct horse 9');
  const on = n => { const d = new Date(); d.setDate(d.getDate() + n); return d.toLocaleDateString('en-CA'); };
  const A = await device();
  await put(A, ['r1', 'r2', 'r3', 'r4'].map((id, i) => sessOf(id, on(-40 - i), id)));
  await A.signIn('kept@example.com');
  await A.edit((S, days) => { for (const [id, date] of days) { S.trash.push({ id, kind: 'session', date, data: JSON.parse(JSON.stringify(S.sessions.find(x => x.id === id))) }); S.sessions = S.sessions.filter(x => x.id !== id); } }, [['r2', on(-31)], ['r3', on(-30)], ['r4', on(-31)]]);
  const copies = async () => (await R.rows(U.id, 'records')).filter(r => r.kind === 'session').map(r => `${r.id}:${r.body === null ? 'no copy' : liveRow(r) ? 'log' : 'deleted'}`).sort().join();
  const B = await device(); await B.signIn('kept@example.com');
  ok((await copies()) === 'r1:log,r2:deleted,r3:deleted,r4:deleted' && (await B.log()) === 'r1:r1', '(setup) three deleted workouts in the account, 30 and 31 days old, on two phones', { rows: await copies(), b: await B.log() });
  // The second phone, with no signal, had brought one back and changed a setting before the first opens the app.
  await B.ctx.setOffline(true);
  await B.edit(S => { S.sessions.push(S.trash.find(t => t.id === 'r4').data); S.trash = S.trash.filter(t => t.id !== 'r4'); S.settings.bwEvery = 30; }, null, false);
  await A.reload();
  const kept = D => D.ev(() => window.__ironlog.state.trash.map(t => t.id).sort().join());
  ok((await kept(A)) === 'r3' && (await copies()) === 'r1:log,r2:no copy,r3:deleted,r4:no copy', 'the app opened: a workout deleted 31 days ago is gone from the phone and from the account, one 30 days ago is kept', { phone: await kept(A), rows: await copies() });
  await B.ctx.setOffline(false); await wait(300); await B.pull(); await A.pull();
  const set = D => D.ev(() => window.__ironlog.state.settings.bwEvery);
  ok((await A.log()) === 'r1:r1,r4:r4' && (await B.log()) === 'r1:r1,r4:r4' && /r4:log/.test(await copies()), 'one the other phone had brought back, with no signal, is in the log on both', { a: await A.log(), b: await B.log(), rows: await copies() });
  ok((await set(A)) === 30 && (await set(B)) === 30, 'and the setting changed there before is on both: letting go of old entries is no edit', [await set(A), await set(B)]);
  await A.reload(); await B.reload();
  ok((await kept(A)) === 'r3' && (await kept(B)) === 'r3' && (await A.log()) === (await B.log()) && CLEAN.test((await B.more()).line), 'both opened again: the same log and the same list, the account\'s check clean', { a: await kept(A), b: await kept(B), line: (await B.more()).line });
  ok(!errors.length, 'no error on any page', errors.slice(0, 3));
  await end();
}

/* ---------- S-37: what the screens say is read from the log the phone holds now, however that log came (NEW-536) ----------
   A workout done on another phone, and the account's log at a sign-in, were in History while the week's count, the
   records and the next weight stayed the old log's until the app was reopened: on 2.96 "0/4 workouts this week" and
   185 lb again, with 185 for 10, 10 and 10 done that day on the other phone. Every way a log comes or goes outside a
   tap on this screen, on the packaged app with the account's real calls. The right answers are worked out here, from
   the workouts below; and each screen must read the same as after every kept reading is dropped. */
async function from_screens() {
  const ok = okAs('S-37');
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'ironlog-screens-'));
  fs.cpSync(SRC, tmp, { recursive: true });
  const fake = await start(tmp);
  const ip = path.join(tmp, 'index.html');
  fs.writeFileSync(ip, H.cspFix(fs.readFileSync(ip, 'utf8').replace(/"url":"https:\/\/[a-z0-9]+\.supabase\.co"/, `"url":"${fake.base}"`), fake.base));
  const browser = await H.engine.launch();
  const errors = [], PW = 'correct horse 9', LB = 0.45359237;
  const on = n => { const d = new Date(); d.setDate(d.getDate() + n); return d.toLocaleDateString('en-CA'); };
  const mk = (id, date, reps, lb = 185) => ({ id, date, dayIdx: 0, dayId: null, dayName: 'Chest', routineId: '', free: true, notes: '', ex: [{ exId: 'bench', rr: [8, 10], ps: 3, sets: [0, 1, 2].map(() => ({ w: lb * LB, r: reps, rir: 2, warm: false, drop: false, done: true })) }] });
  async function tab(ctx) {
    const page = await ctx.newPage();
    page.on('pageerror', e => errors.push(e.message));
    const ready = () => page.waitForFunction(() => window.__ironlog && window.__libs && window.__libs.chart, null, { timeout: 15000 });
    await page.goto(fake.base + '/ironlog/'); await ready();
    await page.evaluate(() => { localStorage.setItem('ironlog.v1.installLater', '1'); localStorage.setItem('ironlog.v1.tipWake', '1'); });
    const D = { ctx, page, ev: (f, a) => page.evaluate(f, a) };
    D.synced = () => page.waitForFunction(() => { const c = window.__ironlog.cloudState(); return c.on && c.status === 'synced'; }, null, { timeout: 15000 }).then(() => true, () => false);
    D.answer = async () => { await page.click('#modal [data-act="mOk"]'); await wait(700); };
    D.signIn = async email => {
      if (await page.$('#obPage')) { if (await page.$('#obPage [data-act="obAcctBack"]')) { await page.click('#obPage [data-act="obAcctBack"]'); await wait(200); } await page.click('#obPage [data-act="acctOpen"][data-mode="signin"]'); }
      else { await page.click('#saveState'); await wait(250); await page.click('#modal [data-act="acctOpen"][data-mode="signin"]'); }
      await wait(200);
      await page.fill('#modal [data-abind="email"]', email); await page.fill('#modal [data-abind="pw"]', PW); await page.click('#modal [data-act="acctSubmit"]');
      await page.waitForFunction(() => { const m = window.__ironlog.ui.modal; return !m || !m.busy; }, null, { timeout: 10000 });
      await D.synced(); await wait(1200);
      if (await D.ev(() => !!window.__ironlog.ui.modal)) await D.ev(() => window.__ironlog.ACT.mClose());
    };
    // What a lifter reads: Stats, Today and History by their tabs, and what the bench asks for next. The week's workouts are on Stats' "Consistency", and how many are logged heads History.
    D.reads = async () => {
      const out = {};
      for (const t of ['dash', 'today', 'history']) { await page.click(`#tabs [data-tab="${t}"]`); await wait(250); out[t] = await D.ev(() => document.getElementById('view').innerText.replace(/\s+/g, ' ')); }
      out.bench = await D.ev(() => { const g = window.__ironlog.suggest('bench', { sets: 3, repMin: 8, repMax: 10, rir: 1, rest: 120 }); return { lb: g.w ? Math.round((g.w / 0.45359237) * 10) / 10 : 0, last: ((/^Last \(.*?\): [^.]*/.exec(g.text || '') || [''])[0]).replace(/\u00d7/g, 'x') }; });
      out.week = Number((/Consistency (\d+)(?: of \d+)? this week/.exec(out.dash) || [0, 0])[1]); out.logged = Number((/(\d+) workouts? since/.exec(out.history) || [0, 0])[1]);
      return out;
    };
    D.log = more => D.ev(ss => { const L = window.__ironlog; L.act(() => { L.state.settings.onboarded = true; L.state.sessions.push(...ss); }); L.render(); }, more);
    D.sent = async () => { await D.ev(() => window.__ironlog.flush()); await D.synced(); await wait(300); };
    // The app put away and opened again, half a minute on, as a phone is.
    D.away = async (s = 31) => { await D.ev(() => { Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => 'hidden' }); document.dispatchEvent(new Event('visibilitychange')); }); await wait(200);
      await D.ev(ms => { const n = Date.now.bind(Date); Date.now = () => n() + ms; Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => 'visible' }); document.dispatchEvent(new Event('visibilitychange')); window.dispatchEvent(new Event('focus')); }, s * 1000); await wait(1800); await D.synced(); };
    return D;
  }
  const phone = async () => { const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, serviceWorkers: 'block' }); await quietHibp(ctx); return tab(ctx); };
  /** The screens after `way`: the same as with every kept reading dropped, and what `want` says of them. */
  async function right(D, way, want) {
    const got = await D.reads();
    await D.ev(() => { const L = window.__ironlog; L.invalidate(); L.render(); });
    const fresh = await D.reads();
    const brief = r => ({ week: r.week, logged: r.logged, bench: r.bench });
    ok(JSON.stringify(got) === JSON.stringify(fresh) && want(got), `${way}: the counts, the records and the next weight are the log's as it is now`, { shown: brief(got), fresh: brief(fresh) });
  }
  // The workouts of this week by hand: the app's week starts on Monday unless the lifter picks another day (Settings), so it is asked which day it starts on.
  const A = await phone();
  const monday = await A.ev(() => { const L = window.__ironlog; return L.weekStart(L.today()); });
  const thisWeek = days => days.filter(n => on(n) >= monday).length;
  fake.addUser('one@example.com', PW); fake.addUser('new@example.com', PW);
  await A.log([mk('a1', on(-9), 9), mk('a2', on(-5), 9)]); await A.signIn('one@example.com'); await A.sent();

  const B = await phone(); await B.signIn('one@example.com');
  const b0 = await B.reads();
  ok(b0.logged === 2 && b0.bench.lb === 185 && /185x9, 185x9, 185x9/.test(b0.bench.last), '(setup) a second phone reads the account\'s two workouts, 185 lb next on the bench', { logged: b0.logged, bench: b0.bench });
  await A.log([mk('a3', on(0), 10)]); await A.sent(); await B.away();
  // 185 lb for 10, 10 and 10, the top of 8 to 10: the next weight is heavier, and the last time is today's.
  await right(B, 'a workout done on another phone, the app opened again here', r => r.logged === 3 && r.week === thisWeek([-9, -5, 0]) && r.bench.lb > 185 && /185x10, 185x10, 185x10/.test(r.bench.last));

  await B.ctx.setOffline(true); await wait(200);
  await A.ev(() => { const L = window.__ironlog; L.act(() => { const s = L.state.sessions.find(x => x.id === 'a3'); for (const x of s.ex[0].sets) x.r = 8; }); L.render(); }); await A.sent();
  await B.ctx.setOffline(false); await wait(500); await B.away();
  await right(B, 'a correction made on another phone while this one had no signal', r => r.logged === 3 && r.bench.lb === 185 && /185x8, 185x8, 185x8/.test(r.bench.last));

  await A.ev(() => window.__ironlog.ACT.histDel({ dataset: { id: 'a3' } })); await wait(300);
  if (await A.ev(() => !!window.__ironlog.ui.modal)) await A.answer();
  await A.sent(); await B.away();
  await right(B, 'a workout deleted on another phone', r => r.logged === 2 && r.week === thisWeek([-9, -5]) && /185x9, 185x9, 185x9/.test(r.bench.last));
  await A.ctx.close();

  // Another tab of the same phone.
  const B2 = await tab(B.ctx); await B2.synced(); await wait(500);
  await B2.log([mk('b1', on(-1), 10)]); await wait(1500);
  await right(B, 'a workout saved in another tab', r => r.logged === 3 && r.bench.lb > 185 && /185x10, 185x10, 185x10/.test(r.bench.last));
  await B2.page.close();

  // A phone set up first, its screens looked at, then signed in; and one with a workout of its own.
  const N = await phone(); await wait(400);
  await N.page.click('#obPage [data-act="obDays"]'); await wait(300); await N.page.click('#obPage [data-act="obAll"]'); await wait(300);
  await N.page.click('#obPage [data-act="tplPick"][data-k="ul4"]'); await N.page.click('#modal [data-act="whenAny"]'); await wait(400);
  await N.reads(); await N.signIn('one@example.com');
  await right(N, 'signed in on a phone already set up', r => r.logged === 3 && r.week === thisWeek([-9, -5, -1]) && r.bench.lb > 185);
  await N.ctx.close();
  const C = await phone(); await C.log([mk('c1', on(-2), 8, 135)]); await C.reads(); await C.signIn('one@example.com');
  await right(C, 'signed in on a phone with a workout of its own', r => r.logged === 4 && r.week === thisWeek([-9, -5, -2, -1]) && r.bench.lb > 185 && /185x10/.test(r.bench.last));

  // A backup brought in, Undo, and Erase Everything.
  await C.ev(ss => { const L = window.__ironlog; const S = JSON.parse(JSON.stringify(L.state)); S.sessions = ss; L.importData(JSON.stringify({ app: 'ironlog', state: S })); }, [mk('k1', on(-3), 8, 205)]); await wait(300);
  await C.answer(); await C.synced();
  await right(C, 'a backup brought in', r => r.logged === 1 && r.week === thisWeek([-3]) && /205x8, 205x8, 205x8/.test(r.bench.last));
  await C.ev(() => window.__ironlog.ACT.undo()); await wait(1200); await C.synced();
  await right(C, 'Undo of it', r => r.logged === 4 && /185x10/.test(r.bench.last));
  await C.ev(() => window.__ironlog.ACT.resetAll()); await wait(300); await C.answer(); await wait(2000);
  await C.ev(() => { const L = window.__ironlog; L.act(() => { L.state.settings.onboarded = true; }); L.render(); });
  await right(C, '"Erase Everything"', r => r.logged === 0 && r.week === 0 && r.bench.lb === 0);
  await C.ctx.close(); await B.ctx.close();

  // The demo looked at, then a new account made its own log of: nothing of the demo is read again.
  const M = await phone(); await M.ev(() => { const L = window.__ironlog; L.act(() => { L.state.settings.onboarded = true; }); L.makeDemo(); L.render(); }); await M.reads(); await M.signIn('new@example.com');
  await right(M, 'signed in to a new account with the demo on the phone', r => r.logged === 0 && r.week === 0 && r.bench.lb === 0);
  ok(errors.length === 0, 'no error on any page', errors.slice(0, 3));
  await browser.close(); fake.close?.();
}

(async () => {
  for (const [name, f] of [['r55b', from_r55b], ['r55-1b', from_r55_1b], ['r56-1b', from_r56_1b], ['r65b', from_r65b], ['r80b', from_r80b], ['rows', one_way], ['switch', real_update], ['kept', kept_days], ['screens', from_screens]]) {
    if (ONLY && !ONLY.includes(name)) continue;
    await f();
  }
  console.log(fails.length ? `${fails.length} FAILED` : 'ALL PASS');
  process.exit(fails.length ? 1 : 0);
})().catch(e => { console.log('FAIL the suite stopped:', (e && e.stack) || e); process.exit(1); });
