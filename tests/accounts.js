// Accounts and cloud sync in the standalone app, end to end: the real build
// (supabase-js plus scripts/cloud-supabase.js) against a stand-in Supabase
// server (tests/fake-supabase.js) that keeps the real table rule, each user
// sees only their own rows. Covers sign-up, the confirmation step, wrong
// password, sign-in merging the phone's existing log, a second device, a
// second person, sign-out (keep or remove), emailed links opened in a
// browser (confirm and password reset), an expired token, and the privacy line.
const fs = require('fs');
const os = require('os');
const path = require('path');
const { engine } = require('./h');
const { start, quietHibp } = require('./fake-supabase');
const fails = []; const ok = (c, m, x) => { if (!c) { fails.push(m); console.log('FAIL', m, x !== undefined ? JSON.stringify(x) : ''); } else console.log('ok  ', m); };
const wait = ms => new Promise(r => setTimeout(r, ms));
require('./h').build();
const DIST = path.join(__dirname, '..', 'dist');
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'ironlog-acct-'));
fs.cpSync(DIST, tmp, { recursive: true });

(async () => {
  const fake = await start(tmp);
  // Point the build at the stand-in server instead of the real project.
  const ip = path.join(tmp, 'index.html');
  const html = fs.readFileSync(ip, 'utf8');
  ok(/window\.IRONLOG_SUPABASE=\{"url":"https:\/\/[a-z0-9]+\.supabase\.co","key":"sb_publishable_/.test(html), 'the build carries the project URL and the publishable key');
  ok(!/service_role|sb_secret_/.test(html + fs.readFileSync(path.join(tmp, 'cloud.js'), 'utf8')), 'no secret key anywhere in the build');
  fs.writeFileSync(ip, require('./h').cspFix(html.replace(/"url":"https:\/\/[a-z0-9]+\.supabase\.co"/, `"url":"${fake.base}"`), fake.base));
  const APP = fake.base + '/ironlog/';
  const browser = await engine.launch();
  const devices = [];
  async function device(url, sw, fresh) {
    const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, serviceWorkers: sw ? 'allow' : 'block' });
    await quietHibp(ctx);
    // Every promise rejection the page itself does not handle, kept across reloads in this tab.
    await ctx.addInitScript(() => { addEventListener('unhandledrejection', e => { try { const k = '__ilRej', a = JSON.parse(sessionStorage.getItem(k) || '[]'); a.push(location.pathname + ': ' + String(e.reason && e.reason.message || e.reason)); sessionStorage.setItem(k, JSON.stringify(a)); } catch (x) { /* storage off */ } }); });
    const page = await ctx.newPage();
    const errors = [];
    const st = { offline: false };
    page.on('pageerror', e => { if (st.offline && require('./h').offlineLoad(e.message)) return; errors.push('page error: ' + e.message); });
    // A refused sign-in shows up as a failed request in the console; that is expected here.
    page.on('console', m => { if (m.type() === 'error' && !/Failed to load resource|status of 4\d\d/.test(m.text())) errors.push(`console: ${JSON.stringify(m.text())} at ${m.location().url || '?'}`); });
    await page.goto(url || APP); await page.waitForFunction(() => window.__ironlog && window.__libs && window.__libs.chart, null, { timeout: 15000 });
    // The install offer has its own suite (tests/install.js); here it is dismissed so the account line shows.
    await page.evaluate(() => { localStorage.setItem('ironlog.v1.installLater', '1'); });
    if (!fresh) await page.evaluate(() => { const L = window.__ironlog; L.state.settings.onboarded = true; L.saveNow(); L.render(); localStorage.setItem('ironlog.v1.tipWake', '1'); });
    const d = { ctx, page, errors, st, ev: (f, a) => page.evaluate(f, a) };
    devices.push(d); return d;
  }
  const logOn = (D, id, w) => D.ev(([id, w]) => { const L = window.__ironlog; const R = L.state.routines[0]; L.state.sessions.push({ id, date: '2026-09-25', dayIdx: 0, dayId: R.days[0].id, dayName: 'Chest', routineId: R.id, notes: '', ex: [{ exId: 'bench', sets: [{ w, r: 8, rir: 2 }] }] }); L.invalidate(); L.saveNow(); L.render(); }, [id, w]);
  const openData = D => D.ev(() => { const L = window.__ironlog; L.ui.tab = 'settings'; L.ui.folds['settings:data'] = true; L.render(); document.querySelectorAll('#view details').forEach(d => d.open = true); });
  const text = (D, sel) => D.ev(s => { const e = document.querySelector(s); return e ? e.innerText.replace(/\s+/g, ' ').trim() : null; }, sel);
  // A note in Your data and its i: since r69 the note is one short line and every word it said is in the i (V, 2026-11-03).
  const note = (D, sel) => D.ev(s => { const e = document.querySelector(s); if (!e) return null; const c = e.cloneNode(true); c.querySelectorAll('.tipi').forEach(x => x.remove()); const i = e.querySelector('.tipi'); return { line: c.textContent.replace(/\s+/g, ' ').trim(), tip: i ? i.getAttribute('data-tip') : '' }; }, sel);
  const synced = D => D.page.waitForFunction(() => { const c = window.__ironlog.cloudState(); return c.on && c.status === 'synced'; }, null, { timeout: 15000 }).then(() => true, () => false);
  async function fill(D, mode, email, pw) {
    if (email != null) await D.page.fill('#modal [data-abind="email"]', email);
    if (pw != null) await D.page.fill('#modal [data-abind="pw"]', pw);
    await D.page.click('#modal [data-act="acctSubmit"]');
    await D.page.waitForFunction(() => { const m = window.__ironlog.ui.modal; return !m || !m.busy; }, null, { timeout: 10000 });
    await wait(150);
  }
  const sheet = D => D.ev(() => { const m = window.__ironlog.ui.modal; return m && m.kind === 'account' ? { mode: m.mode, err: m.err || '', text: document.getElementById('modal').innerText.replace(/\s+/g, ' ') } : null; });
  const rowsOf = email => { const u = fake.users.get(email); return u ? fake.saved().filter(r => r.user_id === u.id) : []; };
  const sessIn = rows => { const out = []; for (const r of rows) if (/\/s-\d/.test(r.path)) { try { for (const s of JSON.parse(r.data.json).sessions || []) out.push(s.id); } catch (e) { /* not a session chunk */ } } return out.sort(); };

  // ---- 0. First run (r22): its own pages. Page 1 is the account; Continue without an account leads to Set up.
  const W = await device(null, false, true); await wait(600);
  const pg = D => D.ev(() => { const p = document.getElementById('obPage'); return p ? p.dataset.step : null; });
  ok((await pg(W)) === 'acct', 'first run opens on the account page, not Today');
  ok(await W.ev(() => { const c = document.querySelector('#obPage [data-act="acctOpen"][data-mode="signup"]'), s = document.querySelector('#obPage [data-act="acctOpen"][data-mode="signin"]'); return !!c && !!s && c.classList.contains('primary') && c.getBoundingClientRect().height >= 44 && s.getBoundingClientRect().height >= 44; }), 'Create Account is the main button, with I Have an Account under it');
  // r31.2 (V, 2026-10-06), r33: the first page shows what the app does (since r33 a swipeable tour, tested in
  // tests/r33.js), then the account with one short line on what it is for, and Continue without an account as a plain link, not a
  // button like the others. No tagline under the wordmark (r29.4 still holds).
  const obCopy = await W.ev(() => { const t = document.querySelector('#obPage .ob-top'), c = document.querySelector('#obPage .ob-card'), f = [...document.querySelectorAll('#obPage .ob-slide')], n = document.querySelector('#obPage [data-act="obAcctLater"]');
    return { top: t ? [...t.children].map(e => e.tagName).join(',') : null, feats: f.map(li => li.querySelector('h2').innerText.trim()), shown: f.every(li => !!li.querySelector('.obv')), ps: c ? [...c.querySelectorAll('p')].map(p => p.innerText) : [], h: c && c.querySelector('h2') ? c.querySelector('h2').textContent : null,
      notNow: n ? { btn: n.classList.contains('btn'), link: n.classList.contains('linkbtn'), h: Math.round(n.getBoundingClientRect().height), text: n.innerText.trim() } : null, fits: (document.getElementById('page')||document.documentElement).scrollHeight <= window.innerHeight + 2 }; });
  ok(obCopy.top === 'H1' && obCopy.feats.length === 5 && obCopy.shown, 'the first page shows the wordmark, then the tour of what the app does, each slide with its picture', obCopy);
  ok(obCopy.h === 'Save Your Log' && obCopy.ps.length === 1 && obCopy.ps[0] === 'Backed up, on every device', 'Save your log says in one short line what the account is for', obCopy.ps);
  ok(obCopy.notNow && !obCopy.notNow.btn && obCopy.notNow.link && obCopy.notNow.h >= 44 && obCopy.notNow.text === 'Continue Without an Account', 'Continue Without an Account is a plain link, worded for what it does, not a third button', obCopy.notNow);
  ok(obCopy.fits, 'the whole first page fits a 390 x 844 screen without scrolling');
  ok(await W.ev(() => getComputedStyle(document.querySelector('.tabs')).display === 'none' && getComputedStyle(document.querySelector('header.top')).display === 'none' && !document.getElementById('acctBar') && !document.querySelector('.hero')), 'the setup pages stand alone: no tabs, header, second prompt or session card');
  await W.page.click('#obPage [data-act="obAcctLater"]'); await wait(150);
  ok((await pg(W)) === 'start' && await W.ev(() => !document.querySelector('#obPage [data-bind="userName"]') && document.querySelectorAll('#obPage [data-act="obUnit"]').length === 2 && ['obSample', 'obFree', 'obOwn'].every(a => document.querySelector(`#obPage [data-act="${a}"]`)) && !!document.querySelector('#obPage [data-act="impOpen"]')), 'Continue Without an Account: Set up asks the units (no name since r69), then how to start (routine, log now, build, import)');
  await W.page.reload(); await W.page.waitForFunction(() => window.__ironlog && document.getElementById('obPage') && document.getElementById('obPage').dataset.step !== undefined, null, { timeout: 15000 }); await wait(600);
  ok((await pg(W)) === 'start', 'Continue Without an Account is remembered on this device after a relaunch');
  await W.page.click('#obPage [data-act="obAcctBack"]'); await wait(150);
  ok((await pg(W)) === 'acct', '‹ Account goes back to the account page');
  // A new person signs up from page 1: once the email is confirmed, Set up follows by itself.
  await W.page.click('#obPage [data-act="acctOpen"][data-mode="signup"]'); await wait(100);
  await fill(W, 'signup', 'newbie@example.com', 'first pass 1');
  ok((await sheet(W) || {}).mode === 'wait', 'Create Account on page 1 goes to Check Your Email');
  fake.confirm('newbie@example.com');
  await W.page.click('#modal [data-act="acctWaitNow"]').catch(() => {}); await wait(1500);
  ok(await synced(W) && !(await sheet(W)) && (await pg(W)) === 'start' && !(await W.ev(() => document.querySelector('#obPage [data-act="obAcctBack"]'))), 'confirmed: signed in and on Set up, with no way back to the account page', await pg(W));
  await W.page.click('#obPage [data-act="obUnit"][data-v="kg"]'); await wait(100);
  await W.page.click('#obPage [data-act="obSample"]'); await wait(150);
  await W.page.click('#modal [data-act="tplPick"][data-k="ul4"]'); await W.page.click('#modal [data-act="whenAny"]'); await wait(300);
  ok(await W.ev(() => { const L = window.__ironlog; return !document.getElementById('obPage') && L.state.settings.onboarded && L.state.settings.unit === 'kg' && L.ui.tab === 'today' && !!document.querySelector('.hero') && getComputedStyle(document.querySelector('.tabs')).display !== 'none'; }), 'kg and a routine picked: Today opens with the tabs back');
  // r32: after Continue without an account, the first Today does not ask again; the line comes back after a session.
  {
    const W4 = await device(null, false, true); await wait(600);
    await W4.page.click('#obPage [data-act="obAcctLater"]'); await wait(150);
    await W4.page.click('#obPage [data-act="obSample"]'); await wait(150);
    await W4.page.click('#modal [data-act="tplPick"][data-k="ul4"]'); await W4.page.click('#modal [data-act="whenAny"]'); await wait(300);
    const first = await W4.ev(() => ({ today: !!document.querySelector('.hero'), bar: !!document.getElementById('acctBar') }));
    ok(first.today && !first.bar, 'r32: right after Continue Without an Account, Today does not offer the account again', first);
    const after = await W4.ev(() => { const L = window.__ironlog; L.state.sessions.push({ id: 'w4', date: L.today(), dayIdx: 0, dayId: null, dayName: 'A', routineId: '', notes: '', ex: [{ exId: 'bench', sets: [{ w: 60, r: 8, rir: null, warm: false, drop: false }] }] }); L.invalidate(); L.saveNow(); L.render(); return !!document.getElementById('acctBar'); });
    ok(after, 'r32: once a session is saved, the slim account line is back');
    await W4.ctx.close();
  }
  // An existing account signed in on page 1 brings its log: straight to Today, no setup.
  const W3 = await device(null, false, true); await wait(600);
  await W3.page.click('#obPage [data-act="acctOpen"][data-mode="signin"]'); await wait(100);
  await fill(W3, 'signin', 'newbie@example.com', 'first pass 1');
  await synced(W3); await wait(600);
  ok(await W3.ev(() => !document.getElementById('obPage') && window.__ironlog.state.settings.onboarded && window.__ironlog.state.settings.unit === 'kg'), 'a second phone signing in on page 1 gets the settings (kg, set on the first; the name until r69) and goes to Today');
  await W3.ctx.close(); await W.ctx.close();
  // The checks below start from an empty server, as before this section existed.
  fake.log.length = 0; fake.users.clear(); fake.rows.clear();

  // ---- 1. Signed out: the phone works as before, and Settings offers an account.
  const A = await device();
  await logOn(A, 'sA1', 100);
  await A.ev(() => { const L = window.__ironlog; L.ui.tab = 'today'; L.render(); }); await wait(200);
  ok(/Only on this phone/.test((await text(A, '#acctBar')) || ''), 'Today: signed out, a slim line offers to set up sync');
  ok(await A.ev(() => { const b = document.getElementById('acctBar'), h = document.querySelector('.hero'); return !!b && !!h && b.getBoundingClientRect().bottom <= h.getBoundingClientRect().top + 1 && b.getBoundingClientRect().height < 70; }), 'Today: the line sits above the session card and stays slim');
  await A.page.click('#acctBar [data-act="acctLater"]'); await wait(150);
  ok(!(await A.ev(() => document.getElementById('acctBar'))), 'Not now hides it');
  // NEW-140 (V, 2026-11-12): it says what it hid and where that stays, and the menu at the top right has both.
  const said = await A.ev(() => document.getElementById('toast').innerText.replace(/\s+/g, ' ').trim());
  ok(said.startsWith('Hidden. Sign In and Create Account stay in the menu at the top right.'), 'Not now says what it hid and where it stays (NEW-140)', said);
  await A.page.click('#saveState'); await wait(250);
  ok(await A.ev(() => !!document.querySelector('#modal #menuAcct [data-act="acctOpen"][data-mode="signin"]') && !!document.querySelector('#modal #menuAcct [data-act="acctOpen"][data-mode="signup"]')), 'and the menu at the top right has Sign in and Create Account');
  await A.ev(() => { const L = window.__ironlog; if (L.ui.modal) L.ACT.mClose(); }); await wait(150);
  await A.page.reload(); await A.page.waitForFunction(() => window.__ironlog, null, { timeout: 15000 }); await wait(800);
  ok(!(await A.ev(() => document.getElementById('acctBar'))), 'and it stays hidden after a relaunch');
  await openData(A);
  // r34.2: signed out, the account panel is the one line on where the log is (no second storage line).
  ok(await A.ev(() => { const p = document.getElementById('acctPanel'), i = document.getElementById('syncInfo'), d = document.getElementById('dataSec'); return !!p && !i && d.querySelector('.panel') === p && /Saved on this (phone|device) only/.test(p.innerText); }), 'Your data: the account panel is at the top, and says once where the log is');
  ok(/Create Account/.test(await text(A, '#acctPanel')) && /Sign In/.test(await text(A, '#acctPanel')), 'signed out: Your data offers Create Account and Sign in');
  const pOut = await note(A, '#privacy');
  ok(/nothing sent without an account/.test(pOut.line) && pOut.tip.startsWith('No ads, no tracking, and nothing sent without an account. Reports you send go to the app owner. Opening or updating the app downloads it'), 'signed out: the privacy line says nothing leaves the phone, its i every word it said before r69 and the rest', pOut);
  ok(!(await A.ev(() => window.__ironlog.cloudState().on)) && fake.log.filter(l => l.startsWith('GET /rest') || l.startsWith('POST /rest')).length === 0, 'signed out: no requests to the database');

  // ---- 2. Create an account.
  await A.page.click('#acctPanel [data-act="acctOpen"][data-mode="signup"]'); await wait(100);
  ok((await sheet(A)).mode === 'signup', 'Create Account opens the sign-up sheet');
  const ac = await A.ev(() => [...document.querySelectorAll('#modal input')].map(i => i.type + ':' + i.autocomplete).join(' '));
  ok(ac === 'email:email password:new-password', 'fields let the phone fill and save the password (' + ac + ')');
  await fill(A, 'signup', 'v@example.com', 'short');
  ok(/8 or more/.test((await sheet(A)).err) && !fake.users.size, 'a short password is refused before anything is sent');
  await fill(A, 'signup', 'not-an-email', 'longenough1');
  ok(/email address/.test((await sheet(A)).err), 'a bad email is refused');
  // A server whose password rule is stricter than the app's: its refusal is said in the app's words, never the server's
  // own sentence (the full review's P-1).
  fake.setMinPassword(20);
  await fill(A, 'signup', 'strict@example.com', 'twelve chars 1');
  const strict = (await sheet(A)).err || '';
  fake.setMinPassword(6);
  ok(strict && !/should be at least|20 characters/i.test(strict) && /password/i.test(strict) && !fake.users.has('strict@example.com'), 'a password the server finds too weak: the app says so in its own words, not the server\'s sentence', strict);
  await fill(A, 'signup', 'V@Example.com ', 'correct horse 1');
  let sh = await sheet(A);
  ok(sh && sh.mode === 'wait' && /confirmation email to v@example\.com/.test(sh.text) && /signs you in by itself/.test(sh.text), 'sign-up asks to confirm the email, and says the app signs in by itself', sh);
  // 2.94 (V, walkthrough item 90): a screen that sends a code or a link says how long it lasts.
  ok(sh && /last 1 hour/.test(sh.text), 'the confirmation screen says how long its code and link last: 1 hour', sh && sh.text);
  ok(fake.users.has('v@example.com') && !fake.users.get('v@example.com').confirmed, 'the account exists, unconfirmed (email stored lowercase)');
  // Item 61a: "I have confirmed" before the link was opened says so, and nothing is signed in.
  await A.page.click('#modal [data-act="acctWaitNow"]'); await A.page.waitForFunction(() => { const m = window.__ironlog.ui.modal; return m && !m.busy && m.err; }, null, { timeout: 10000 });
  sh = await sheet(A);
  ok(sh && sh.mode === 'wait' && /Not confirmed yet/.test(sh.err) && !(await A.ev(() => window.__ironlog.acctUser())), 'before the link is opened, "I Have Confirmed" says not yet', sh);
  ok(await A.ev(() => window.__ironlog.acctWaiting() && !Object.keys(localStorage).some(k => (localStorage.getItem(k) || '').includes('correct horse 1'))), 'while waiting, the password is held in memory only, never stored');
  await A.page.click('#modal [data-act="mClose"]');
  ok(!(await A.ev(() => window.__ironlog.acctWaiting())) && !(await A.ev(() => localStorage.getItem('ironlog.v1.acctWait'))), 'closing the sheet stops waiting and forgets the password');

  // ---- 3. Sign in before confirming, then with a wrong password.
  await A.page.click('#acctPanel [data-act="acctOpen"][data-mode="signin"]'); await wait(100);
  await fill(A, 'signin', 'v@example.com', 'correct horse 1');
  ok(/Confirm your email first/.test((await sheet(A)).err), 'before confirming: told to open the link first');
  fake.confirm('v@example.com');
  await fill(A, 'signin', 'v@example.com', 'wrong password');
  ok(/Wrong email or password/.test((await sheet(A)).err), 'wrong password: plain message');
  ok(!(await A.ev(() => window.__ironlog.cloudState().on)), 'still not syncing after failed sign-ins');

  // ---- 4. Sign in: the log on this phone goes up to the account.
  await fill(A, 'signin', null, 'correct horse 1');
  ok(!(await sheet(A)), 'the sheet closes on success');
  ok(await synced(A), 'signed in: sync runs and finishes');
  ok(sessIn(rowsOf('v@example.com')).join() === 'sA1', 'the phone\'s existing session is now in the account', sessIn(rowsOf('v@example.com')));
  ok(rowsOf('v@example.com').some(r => /\/core$/.test(r.path)), 'routines and settings (core) are in the account too');
  await openData(A);
  ok(/Signed in as v@example\.com/.test(await text(A, '#acctPanel')), 'Your data shows who is signed in');
  const pIn = await note(A, '#privacy');
  ok(pIn.line === 'Privacy: your log is saved to your Ironlog account.' && pIn.tip.startsWith("No ads, no tracking. Your log is saved to your Ironlog account. Only you and the app's owner can see it. Reports you send and app errors go to the app owner. It is stored in a Supabase database.") && pIn.tip.includes("An app error sends its version, the screen, the error's own words and the browser, never your log; errors are deleted after 90 days."), 'the privacy line says where the log goes, and its i who can see it and what an app error sends (the line\'s words before r69, "syncs to" since 2.78.2 "is saved to", app errors since 2.79)', pIn);
  ok(/Saved to your account/.test(await A.ev(() => document.getElementById('saveState').getAttribute('aria-label'))), 'the header says Saved to your account (Synced before 2.78.2)');
  ok(/Saved to your account and on this device/i.test(await A.ev(() => document.getElementById('view').innerText)) && !/Claude account/i.test(await A.ev(() => document.getElementById('view').innerText)), 'Settings says "your account", never "Claude account", in the installed app');
  await A.ev(() => { const L = window.__ironlog; L.ui.tab = 'today'; L.render(); });
  ok(!(await A.ev(() => document.getElementById('acctBar'))), 'signed in: no prompt on Today');
  // 2.33 (ST-2): signed in on the built app, with its own account script, Today offers a profile photo once; Not now ends it.
  ok(/^Add a profile photo\./.test((await text(A, '#photoBar')) || ''), 'signed in: one line on Today offers a profile photo (2.33)', await text(A, '#photoBar'));
  await A.page.click('#photoBar [data-act="photoLater"]'); await wait(150);
  ok(!(await A.ev(() => document.getElementById('photoBar'))), 'and Not now hides it');

  // ---- 5. A second phone signs in and gets the log; changes flow both ways.
  const B = await device();
  await openData(B);
  await B.page.click('#acctPanel [data-act="acctOpen"][data-mode="signin"]'); await wait(100);
  await fill(B, 'signin', 'v@example.com', 'correct horse 1');
  ok(await synced(B), 'second phone: signed in and synced');
  ok((await B.ev(() => window.__ironlog.state.sessions.map(s => s.id).join())) === 'sA1', 'second phone receives the first phone\'s session');
  await logOn(B, 'sB1', 110); await B.ev(() => window.__ironlog.flush()); await wait(300);
  await A.ev(() => window.__ironlog.sync()); await wait(500);
  ok((await A.ev(() => window.__ironlog.state.sessions.map(s => s.id).sort().join())) === 'sA1,sB1', 'first phone receives the second phone\'s session');
  await A.ev(() => { const L = window.__ironlog; L.state.sessions = L.state.sessions.filter(s => s.id !== 'sA1'); L.invalidate(); L.saveNow(); }); await A.ev(() => window.__ironlog.flush()); await wait(300);
  await B.ev(() => window.__ironlog.sync()); await wait(500);
  ok((await B.ev(() => window.__ironlog.state.sessions.map(s => s.id).join())) === 'sB1', 'a delete on one phone reaches the other');

  // ---- 6. A second person: completely separate.
  const C = await device();
  await logOn(C, 'sC1', 60);
  await openData(C);
  await C.page.click('#acctPanel [data-act="acctOpen"][data-mode="signup"]'); await wait(100);
  await fill(C, 'signup', 'friend@example.com', 'another pass 2');
  fake.confirm('friend@example.com');
  // Item 61a: after opening the link, "I have confirmed" signs in with what was just typed.
  await C.page.click('#modal [data-act="acctWaitNow"]');
  ok(await synced(C), 'second person: signed in and synced');
  ok((await C.ev(() => window.__ironlog.state.sessions.map(s => s.id).join())) === 'sC1', 'second person sees only their own log');
  ok(sessIn(rowsOf('friend@example.com')).join() === 'sC1' && sessIn(rowsOf('v@example.com')).join() === 'sB1', 'the database keeps the two accounts apart');
  // The database itself refuses cross-account reads: the table's own rule, in the real SQL the stand-in runs.
  const cross = await C.ev(async ([base, key]) => {
    const t = JSON.parse(localStorage.getItem('ironlog.auth')).access_token;
    const r = await fetch(base + '/rest/v1/records?select=kind,id&seq=gt.0&limit=1000', { headers: { apikey: key, Authorization: 'Bearer ' + t } });
    return (await r.json()).filter(x => x.kind === 'session').map(x => x.id);
  }, [fake.base, 'x']);
  ok(cross.join() === 'sC1', 'a signed-in person can list only their own records', cross);

  // ---- 7. Sign out (r33, V): like any app with an account. Sign out removes the phone's copy (it is in the
  // account); keeping a copy is the quiet second choice. Either way the app opens on the first page.
  await openData(B);
  await B.page.click('#acctPanel [data-act="acctSignOut"]'); await wait(100);
  const so = await B.ev(() => { const m = document.getElementById('modal'); const ok = m.querySelector('[data-act="mOk"]'), alt = m.querySelector('[data-act="mAlt"]'); return { t: m.innerText.replace(/\s+/g, ' '), ok: ok && ok.innerText.trim(), okPrimary: ok && ok.classList.contains('primary'), alt: alt && alt.innerText.trim(), altLink: alt && alt.classList.contains('linkbtn') && !alt.classList.contains('btn'), altH: alt && Math.round(alt.getBoundingClientRect().height) }; });
  ok(so.ok === 'Sign Out' && so.okPrimary && /saved in your account/.test(so.t) && !/shared/i.test(so.t), 'Sign Out is the main button and says the log is in the account, with no shared-phone talk', so);
  ok(so.alt === 'Sign Out, Keep a Copy on This Phone' && so.altLink && so.altH >= 44, 'keeping a copy on the phone is the quiet second choice, a 44 px link', so);
  await B.page.click('#modal [data-act="mAlt"]'); await wait(800);
  ok(!(await B.ev(() => window.__ironlog.cloudState().on)) && (await B.ev(() => window.__ironlog.state.sessions.map(s => s.id).join())) === 'sB1', 'keep: signed out, the log stays on the phone');
  ok((await pg(B)) === 'acct' && await B.ev(() => document.body.classList.contains('obmode')), 'keep: the app opens on the first page');
  await B.page.reload(); await B.page.waitForFunction(() => window.__ironlog); await B.page.waitForFunction(() => document.getElementById('obPage') || document.querySelector('.tabs:not([hidden])') && !document.body.classList.contains('obmode'), null, { timeout: 8000 }).catch(() => {}); await wait(300);
  ok((await pg(B)) === 'acct', 'keep: still the first page after the app is reopened', await B.ev(() => ({ ob: document.body.classList.contains('obmode'), flag: localStorage.getItem('ironlog.v1.signedOut'), html: document.getElementById('view').innerHTML.slice(0, 200) })));
  await B.page.click('#obPage [data-act="obAcctLater"]'); await wait(200);
  ok((await pg(B)) === null && await B.ev(() => window.__ironlog.ui.tab === 'today' && !document.body.classList.contains('obmode')), 'keep: Continue Without an Account opens the log kept on the phone');
  await openData(B);
  ok(/Create Account/.test(await text(B, '#acctPanel')), 'keep: Your data offers sign-in again');
  await logOn(B, 'sB-local', 90); await wait(1500);
  ok(!sessIn(rowsOf('v@example.com')).includes('sB-local'), 'after signing out, nothing more is sent');
  await openData(C);
  await C.page.click('#acctPanel [data-act="acctSignOut"]'); await wait(100);
  await C.page.click('#modal [data-act="mOk"]'); await wait(1000);
  ok((await C.ev(() => window.__ironlog.state.sessions.length)) === 0 && !(await C.ev(() => window.__ironlog.cloudState().on)), 'remove: signed out and the log is gone from the phone');
  ok(sessIn(rowsOf('friend@example.com')).join() === 'sC1', 'remove: the account still holds the log');
  // A removed phone is a fresh start: the setup pages, account first. Signing back in there brings the log back.
  ok((await C.ev(() => (document.getElementById('obPage') || {}).dataset || {})).step === 'acct', 'remove: the phone opens on the account page, like a new install');
  await C.page.click('#obPage [data-act="acctOpen"][data-mode="signin"]'); await wait(100);
  await fill(C, 'signin', 'friend@example.com', 'another pass 2');
  ok(await synced(C) && (await C.ev(() => window.__ironlog.state.sessions.map(s => s.id).join())) === 'sC1', 'signing back in restores the log from the account');
  // A different account on a phone that held another person's log starts over as a merge, never a continuation.
  ok((await C.ev(() => window.__ironlog.cloudState().acct)) === fake.users.get('friend@example.com').id, 'sync notes are tied to the signed-in account');

  // ---- 8. A confirmation link opened in the browser (not the app) must not upload that browser's data.
  const sess = await (await fetch(fake.base + '/auth/v1/token?grant_type=password', { method: 'POST', headers: { apikey: 'x', 'Content-Type': 'application/json' }, body: JSON.stringify({ email: 'v@example.com', password: 'correct horse 1' }) })).json();
  const D = await device();
  await logOn(D, 'junk-in-safari', 20);
  const before = sessIn(rowsOf('v@example.com')).join();
  const frag = `#access_token=${sess.access_token}&expires_at=${sess.expires_at}&expires_in=3600&refresh_token=${sess.refresh_token}&token_type=bearer&type=signup`;
  await D.page.goto(fake.base + '/ironlog/index.html' + frag); await D.page.waitForFunction(() => window.__ironlog, null, { timeout: 15000 }); await wait(1500);
  sh = await sheet(D);
  // Item 61b: the confirming browser asks where Ironlog is used, and syncs nothing until answered.
  ok(sh && sh.mode === 'where' && /Email Confirmed/i.test(sh.text) && /Where do you use Ironlog\?/.test(sh.text) && /Home-Screen App/.test(sh.text) && /Here in This Browser/.test(sh.text), 'confirmation link in a browser: says it worked and asks where Ironlog is used', sh);
  ok(!(await D.ev(() => window.__ironlog.cloudState().on)), 'nothing syncs in that browser before the answer');
  await D.page.click('#modal [data-act="acctWhere"][data-v="app"]'); await wait(600);
  sh = await sheet(D);
  ok(sh && /Switch Back to the App/.test(sh.text) && /signs in by itself/.test(sh.text), '"The home-screen app": says to switch back, where it signs in by itself', sh);
  ok(!(await D.ev(() => window.__ironlog.cloudState().on)) && !(await D.ev(() => window.__ironlog.acctUser())), 'that browser is signed out again and not syncing');
  ok(sessIn(rowsOf('v@example.com')).join() === before, 'nothing that browser held was uploaded', sessIn(rowsOf('v@example.com')));
  ok(!(await D.ev(() => location.hash)), 'the tokens are cleared from the address bar');

  // ---- 8b. Item 61a: the app waiting on "Check your email" signs itself in when it comes back to the front.
  const W2 = await device();
  await logOn(W2, 'sW2', 70);
  await openData(W2);
  await W2.page.click('#acctPanel [data-act="acctOpen"][data-mode="signup"]'); await wait(100);
  await fill(W2, 'signup', 'auto@example.com', 'auto pass 12');
  ok((await sheet(W2) || {}).mode === 'wait' && await W2.ev(() => window.__ironlog.acctWaiting() && !!localStorage.getItem('ironlog.v1.acctWait')), 'after sign-up the app waits (a marker without the password is kept)');
  await W2.ev(() => document.dispatchEvent(new Event('visibilitychange'))); await wait(700);
  sh = await sheet(W2);
  ok(sh && sh.mode === 'wait' && !sh.err && !(await W2.ev(() => window.__ironlog.acctUser())), 'back to the front before the link: still waiting, quietly', sh);
  fake.confirm('auto@example.com');
  await wait(3200);
  await W2.ev(() => document.dispatchEvent(new Event('visibilitychange')));
  ok(await synced(W2), 'the link opened (elsewhere), back to the app: signed in and syncing without typing anything');
  ok(!(await sheet(W2)) && !(await W2.ev(() => window.__ironlog.acctWaiting())) && !(await W2.ev(() => localStorage.getItem('ironlog.v1.acctWait'))), 'the sheet closes, the password is forgotten and the marker removed');
  ok(sessIn(rowsOf('auto@example.com')).join() === 'sW2', 'the phone\'s log is in the new account', sessIn(rowsOf('auto@example.com')));
  ok(/Email confirmed\. You are signed in/.test(await W2.ev(() => document.getElementById('toast').innerText)), 'and it says so');

  // ---- 8c. "Here in this browser": that browser stays signed in and syncs its log.
  const tok = async email => (await (await fetch(fake.base + '/auth/v1/token?grant_type=password', { method: 'POST', headers: { apikey: 'x', 'Content-Type': 'application/json' }, body: JSON.stringify({ email, password: 'auto pass 12' }) })).json());
  const linkOf = t => `${fake.base}/ironlog/index.html#access_token=${t.access_token}&expires_at=${t.expires_at}&expires_in=3600&refresh_token=${t.refresh_token}&token_type=bearer&type=signup`;
  const D2 = await device();
  await logOn(D2, 'sD2-here', 75);
  await D2.page.goto(linkOf(await tok('auto@example.com'))); await D2.page.waitForFunction(() => window.__ironlog, null, { timeout: 15000 }); await wait(1200);
  await D2.page.click('#modal [data-act="acctWhere"][data-v="here"]');
  ok(await synced(D2) && !(await sheet(D2)), '"Here in This Browser": signed in and syncing');
  ok(sessIn(rowsOf('auto@example.com')).includes('sD2-here'), 'that browser\'s log joins the account', sessIn(rowsOf('auto@example.com')));
  // Closing the question without answering is the safe choice: signed out, nothing sent.
  const D3 = await device();
  await logOn(D3, 'sD3-closed', 76);
  await D3.page.goto(linkOf(await tok('auto@example.com'))); await D3.page.waitForFunction(() => window.__ironlog, null, { timeout: 15000 }); await wait(1200);
  await D3.page.click('#modal [data-act="mClose"]'); await wait(600);
  ok(!(await D3.ev(() => window.__ironlog.acctUser())) && !(await D3.ev(() => window.__ironlog.cloudState().on)) && !sessIn(rowsOf('auto@example.com')).includes('sD3-closed'), 'no answer: that browser is signed out and nothing is sent');
  // The link opened in the same storage the app waits in (Android shares it): no question, signed in there.
  const D4 = await device();
  await D4.ev(() => localStorage.setItem('ironlog.v1.acctWait', JSON.stringify({ t: Date.now() })));
  await D4.page.goto(linkOf(await tok('auto@example.com'))); await D4.page.waitForFunction(() => window.__ironlog, null, { timeout: 15000 }); await wait(1200);
  sh = await sheet(D4);
  ok(sh && sh.mode === 'sent' && /Signed in\. Your log is saved to your account\./.test(sh.text) && await synced(D4), 'opened where the app waits: signed in and syncing, no question', sh);

  // ---- 9. Password reset: request, then the emailed link opened in a browser.
  await openData(D);
  await D.page.click('#modal [data-act="mClose"]').catch(() => {});
  await D.page.click('#acctPanel [data-act="acctOpen"][data-mode="signin"]'); await wait(100);
  await D.page.click('#modal [data-act="acctMode"][data-mode="forgot"]'); await wait(100);
  await fill(D, 'forgot', 'v@example.com');
  sh = await sheet(D);
  ok(sh && sh.mode === 'sent' && /reset link/.test(sh.text) && fake.log.some(l => l.startsWith('POST /auth/v1/recover')), 'Forgot password sends a reset email', sh);
  ok(sh && /lasts 1 hour/.test(sh.text), 'the reset email\'s screen says how long its link lasts: 1 hour (item 90)', sh && sh.text);
  const s2 = await (await fetch(fake.base + '/auth/v1/token?grant_type=password', { method: 'POST', headers: { apikey: 'x', 'Content-Type': 'application/json' }, body: JSON.stringify({ email: 'v@example.com', password: 'correct horse 1' }) })).json();
  const E = await device();
  await E.page.goto(fake.base + '/ironlog/index.html#access_token=' + s2.access_token + '&expires_at=' + s2.expires_at + '&expires_in=3600&refresh_token=' + s2.refresh_token + '&token_type=bearer&type=recovery');
  await E.page.waitForFunction(() => window.__ironlog, null, { timeout: 15000 }); await wait(1500);
  sh = await sheet(E);
  ok(sh && sh.mode === 'newpw', 'the reset link opens "New password"', sh);
  await fill(E, 'newpw', null, 'new horse 3');
  sh = await sheet(E);
  ok(sh && /Password changed/i.test(sh.text) && fake.users.get('v@example.com').password === 'new horse 3', 'the new password is saved', sh);
  ok(!(await E.ev(() => window.__ironlog.cloudState().on)), 'the reset browser is signed out afterwards and never synced');
  // An expired link says so.
  const F = await device(fake.base + '/ironlog/index.html#error=access_denied&error_code=otp_expired&error_description=Email+link+is+invalid+or+has+expired');
  await wait(800);
  sh = await sheet(F);
  ok(sh && /expired or was already used/.test(sh.text), 'an expired link: says to ask for a new one', sh);

  // ---- 10. An expired access token refreshes by itself; sync carries on.
  fake.expireTokens();
  await logOn(A, 'sA2', 120); await A.ev(() => window.__ironlog.flush()); await wait(1500);
  ok(sessIn(rowsOf('v@example.com')).includes('sA2') && (await A.ev(() => window.__ironlog.cloudState().status)) === 'synced', 'after the token expires, the next sync refreshes it and succeeds');
  // Old password no longer works; the new one does.
  const G = await device();
  await openData(G);
  await G.page.click('#acctPanel [data-act="acctOpen"][data-mode="signin"]'); await wait(100);
  await fill(G, 'signin', 'v@example.com', 'correct horse 1');
  ok(/Wrong email or password/.test((await sheet(G)).err), 'the old password is refused after a reset');
  await fill(G, 'signin', null, 'new horse 3');
  ok(await synced(G), 'the new password signs in');

  // ---- 11. Opening the app offline while signed in, then getting signal.
  const H = await device(null, true);
  await H.page.waitForFunction(() => !!navigator.serviceWorker.controller, null, { timeout: 15000 }).catch(() => {});
  await openData(H);
  await H.page.click('#acctPanel [data-act="acctOpen"][data-mode="signin"]'); await wait(100);
  await fill(H, 'signin', 'v@example.com', 'new horse 3');
  ok(await synced(H), 'installed-app device: signed in and synced');
  await H.ctx.setOffline(true); H.st.offline = true;
  await H.page.reload(); await H.page.waitForFunction(() => window.__ironlog, null, { timeout: 15000 }); await wait(1500);
  ok((await H.ev(() => window.__ironlog.state.sessions.some(s => s.id === 'sA2'))) && !!(await H.ev(() => window.__ironlog.acctUser())), 'offline launch: the log is there and the sign-in is kept');
  await logOn(H, 'sH-offline', 130); await H.ev(() => window.__ironlog.flush()); await wait(800);
  ok(!sessIn(rowsOf('v@example.com')).includes('sH-offline'), 'offline: nothing sent, saved on the phone');
  await H.ctx.setOffline(false); H.st.offline = false;
  await H.ev(() => window.dispatchEvent(new Event('online'))); await wait(2500);
  ok(sessIn(rowsOf('v@example.com')).includes('sH-offline') && (await H.ev(() => window.__ironlog.cloudState().status)) === 'synced', 'back online: what was logged offline reaches the account by itself', sessIn(rowsOf('v@example.com')));

  // ---- 12. A table without permissions shows a message instead of quietly stopping.
  fake.setDeny(true);
  await logOn(A, 'sA-denied', 140); await A.ev(() => window.__ironlog.flush()); await wait(800);
  await openData(A);
  const st = await A.ev(() => window.__ironlog.cloudState());
  ok(st.on && /Your account refused the save/.test(st.err || '') && ((await text(A, '#syncInfo')).match(/Your account refused the save/g) || []).length === 1, 'refused by the database: says the table permissions need fixing and keeps retrying', st);
  // Refused is not offline (REV34-9): the phone is online, so nothing says to wait for the connection.
  const refusedSaid = { info: await text(A, '#syncInfo'), menu: await A.ev(() => document.getElementById('saveState').getAttribute('aria-label')) };
  ok(/Not Saving/.test(refusedSaid.info) && !/back online|Waiting to save/i.test(refusedSaid.info) && /Your account needs attention/.test(refusedSaid.menu), 'refused: Settings says Not saving and the reason, never "once back online", and the menu says the account needs attention', refusedSaid);
  fake.setDeny(false);
  await A.ev(() => window.__ironlog.flush()); await wait(800);
  ok(sessIn(rowsOf('v@example.com')).includes('sA-denied') && (await A.ev(() => window.__ironlog.cloudState().status)) === 'synced', 'once fixed, sync catches up');

  // ---- 13. Delete my account: refused clearly until the function is deployed, then deletes account and synced log, keeps the phone's copy.
  const K = await device();
  await logOn(K, 'sK1', 70);
  await openData(K);
  await K.page.click('#acctPanel [data-act="acctOpen"][data-mode="signup"]'); await wait(100);
  await fill(K, 'signup', 'leaver@example.com', 'bye bye 123'); fake.confirm('leaver@example.com');
  await K.page.click('#modal [data-act="mClose"]');
  await K.page.click('#acctPanel [data-act="acctOpen"][data-mode="signin"]'); await wait(100);
  await fill(K, 'signin', 'leaver@example.com', 'bye bye 123');
  ok(await synced(K) && sessIn(rowsOf('leaver@example.com')).join() === 'sK1', 'a third account is set up and synced');
  await openData(K);
  // The nightly backup (2.95.1) keeps the account's data, encrypted, for up to 30 days: the privacy note says so, and
  // so does Delete, whose "deleted for good" would otherwise leave it out.
  const privacy = await K.ev(() => { const e = document.querySelector('#privacy .tipi'); return e ? e.getAttribute('data-tip') : null; });
  ok(!!privacy && /Backups of the database are encrypted and kept for 30 days at most\./.test(privacy), 'signed in, the privacy note says the database\'s backups are encrypted and kept for 30 days at most', privacy);
  await K.page.click('#acctPanel [data-act="acctDelete"]'); await wait(100);
  ok(/deleted for good/.test(await text(K, '#modal')), 'Delete asks first and says it is permanent');
  ok(/Its encrypted backups are deleted within 30 days\./.test(await text(K, '#modal')), 'and that the account\'s encrypted backups are deleted within 30 days', await text(K, '#modal'));
  await K.page.click('#modal [data-act="mOk"]'); await wait(1200);
  ok(/Deleting an account is not available yet/.test(await K.ev(() => document.getElementById('toast').innerText)) && !/SUPABASE/.test(await K.ev(() => document.getElementById('toast').innerText)) && fake.users.has('leaver@example.com'), 'before the function is deployed: a clear message, nothing deleted');
  fake.deployDelete(true);
  await openData(K);
  await K.page.click('#acctPanel [data-act="acctDelete"]'); await wait(100);
  await K.page.click('#modal [data-act="mOk"]'); await wait(1500);
  ok(!fake.users.has('leaver@example.com') && fake.saved().every(r => !/sK1/.test(JSON.stringify(r.data))), 'deployed: the account and its synced log are gone from the server');
  ok(!(await K.ev(() => window.__ironlog.cloudState().on)) && !(await K.ev(() => window.__ironlog.acctUser())), 'the phone is signed out and no longer syncing');
  ok((await K.ev(() => window.__ironlog.state.sessions.map(s => s.id).join())) === 'sK1', 'the log on the phone is kept');
  ok(sessIn(rowsOf('v@example.com')).length > 0, 'other accounts are untouched');

  // ---- 13b. Problem reports (PENDING 58; signed in only since r25): only the owner reads.
  const openFb = async (D, cat) => {
    // Since r27 from the menu at the top right; the kind is picked in the sheet.
    await D.ev(() => { const L = window.__ironlog; L.ACT.mClose(); L.ui.tab = 'settings'; L.render(); });
    await D.page.click('#saveState'); await wait(60);
    await D.page.click('#modal .mnu[data-act="fbOpen"]'); await wait(80);
    if (cat && cat !== 'bug' && await D.ev(() => !!document.querySelector('#modal [data-act="fbCat"]'))) { await D.page.click(`#modal [data-act="fbCat"][data-v="${cat}"]`); await wait(60); }
  };
  const sendFb = async (D, text, cat) => {
    await openFb(D, cat);
    await D.page.fill('#modal [data-fbind="msg"]', text);
    await D.page.click('#modal [data-act="fbSend"]');
    await D.page.waitForFunction(() => { const m = window.__ironlog.ui.modal; return m && m.kind === 'feedback' && !m.busy; }, null, { timeout: 10000 });
    return D.ev(() => { const m = window.__ironlog.ui.modal; return { sent: !!m.sent, err: m.err || '', text: document.getElementById('modal').innerText.replace(/\s+/g, ' ') }; });
  };
  // Signed out: no form, a sign-in, and a way to copy the details instead.
  const Q = await device();
  await openFb(Q);
  const qs = await Q.ev(() => { const m = document.getElementById('modal'); return { t: m.innerText, box: !!m.querySelector('[data-fbind="msg"]'), signin: !!m.querySelector('[data-act="acctOpen"][data-mode="signin"]') }; });
  ok(/Sign in to send a report/.test(qs.t) && qs.signin && !qs.box && fake.feedback.length === 0, 'signed out: Report a Problem asks to sign in, and nothing can be sent', qs);
  // The server refuses a signed-out report even if the app were bypassed.
  ok(await Q.ev(async (base) => { const r = await fetch(base + '/rest/v1/feedback', { method: 'POST', headers: { apikey: 'x', 'Content-Type': 'application/json' }, body: JSON.stringify({ category: 'bug', message: 'spam spam spam spam' }) }); return r.status === 401; }, fake.base) && fake.feedback.length === 0, 'the database refuses a report without an account');
  ok(/Reports you send go to the app owner/.test(await Q.ev(() => { const L = window.__ironlog; L.ACT.mClose(); L.ui.tab = 'settings'; L.ui.folds['settings:data'] = true; L.render(); const p = document.getElementById('privacy'); return p.innerText + ' ' + p.querySelector('.tipi').getAttribute('data-tip'); })), 'the privacy line says reports go to the app owner (in its i since r69)');
  // Signed in.
  const R2 = await device();
  await openData(R2);
  await R2.page.click('#acctPanel [data-act="acctOpen"][data-mode="signin"]'); await wait(100);
  await fill(R2, 'signin', 'auto@example.com', 'auto pass 12');
  await synced(R2);
  fake.feedbackTables(false);
  let fr = await sendFb(R2, 'Tables not there yet');
  ok(!fr.sent && /not set up yet/.test(fr.err) && await R2.ev(() => document.querySelector('#modal [data-fbind="msg"]').value === 'Tables not there yet'), 'before the report table exists: a clear message, the text kept', fr);
  fake.feedbackTables(true);
  await R2.page.click('#modal [data-act="fbSend"]'); await R2.page.waitForFunction(() => { const m = window.__ironlog.ui.modal; return m && !m.busy; }, null, { timeout: 10000 });
  ok(await R2.ev(() => window.__ironlog.ui.modal.sent && /Any reply goes to auto@example\.com/.test(document.getElementById('modal').innerText)) && fake.feedback.length === 1, 'sent once the table exists, and the thanks says where a reply goes');
  const f1 = fake.feedback[0];
  ok(f1.user_id === fake.users.get('auto@example.com').id && f1.reply_to === 'auto@example.com' && f1.category === 'bug' && f1.message === 'Tables not there yet' && f1.context.build && f1.context.env === 'live' && Array.isArray(f1.context.errors) && /\d+x\d+/.test(f1.context.screen) && f1.context.signedIn === true, 'it carries the account, the reply address, the build, screen size and recent errors', f1.context);
  ok(!JSON.stringify(f1.context).includes('"ex"') && !JSON.stringify(f1.context).includes('bench'), 'no workout data is attached');
  // A question with a screenshot.
  await openFb(R2, 'question');
  const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAIAAAACCAIAAAD91JpzAAAAFklEQVR4nGP4z8DAwMDAxMDAwMDAAAANHQEDasKb6QAAAABJRU5ErkJggg==', 'base64');
  await R2.page.setInputFiles('#fbShot', { name: 's.png', mimeType: 'image/png', buffer: png }); await wait(300);
  await R2.page.fill('#modal [data-fbind="msg"]', 'How do I log a missed day?');
  await R2.page.click('#modal [data-act="fbSend"]'); await R2.page.waitForFunction(() => { const m = window.__ironlog.ui.modal; return m && !m.busy; }, null, { timeout: 10000 });
  const f2 = fake.feedback[1];
  ok(f2 && f2.category === 'question' && /^data:image\/jpeg;base64,/.test(f2.screenshot || ''), 'a question with a screenshot is sent', f2 && { ...f2, screenshot: (f2.screenshot || '').slice(0, 30) });
  // r63 (PENDING 306): each report carries a key made on the phone. A report
  // whose answer is lost on the way back (stored, the connection dropped) and
  // is sent again is kept once; a table without the key's column yet takes
  // the report without it.
  fake.loseReplies(1);
  fr = await sendFb(R2, 'An answer lost on the way');
  const lost = fake.feedback[2];
  // The answer lost, the sheet says the report did not go and Send sends it again; or the account library tries again by itself. Either way it is kept once.
  if (!fr.sent) { await R2.page.click('#modal [data-act="fbSend"]'); await R2.page.waitForFunction(() => { const m = window.__ironlog.ui.modal; return m && !m.busy; }, null, { timeout: 10000 }); }
  console.log('note r63: the lost answer was ' + (fr.sent ? 'retried by the account library' : 'said on the sheet, and Send sent it again'));
  ok(lost && lost.message === 'An answer lost on the way' && /^[a-z0-9]{6,}$/.test(lost.client_id || '') && await R2.ev(() => !!window.__ironlog.ui.modal.sent) && fake.feedback.length === 3 && fake.feedback.filter(f => f.client_id === lost.client_id).length === 1, 'r63: a report whose answer is lost on the way back, sent again, is read as sent and kept once, by its key', { fr, n: fake.feedback.length, key: lost && lost.client_id });
  fake.feedbackKey(false);
  fr = await sendFb(R2, 'A table made before r63');
  fake.feedbackKey(true);
  ok(fr.sent && fake.feedback.length === 4 && fake.feedback[3].client_id === null, 'r63: a table without the key\'s column yet takes the report without it', fr);
  // Five a day: the app stops the sixth, and so does the database.
  for (const t of ['Fifth report here']) await sendFb(R2, t);
  ok(fake.feedback.length === 5, 'five reports in a day go through', fake.feedback.length);
  fr = await sendFb(R2, 'Sixth report here');
  ok(!fr.sent && /5 reports sent today/.test(fr.err) && fake.feedback.length === 5, 'the sixth is stopped with a plain message', fr);
  await R2.ev(() => { localStorage.removeItem(window.__ironlog.KEY + '.fbSent'); });
  await R2.page.click('#modal [data-act="fbSend"]'); await R2.page.waitForFunction(() => { const m = window.__ironlog.ui.modal; return m && !m.busy; }, null, { timeout: 10000 });
  ok(await R2.ev(() => /5 reports sent today/.test(window.__ironlog.ui.modal.err || '')) && fake.feedback.length === 5, 'with the app\'s own count cleared, the database still refuses the sixth');
  ok(!(await R2.ev(() => { const L = window.__ironlog; L.ACT.mClose(); L.render(); return !!document.querySelector('[data-act="fbInbox"]'); })), 'not the owner: no inbox');
  ok((await R2.ev(async () => { const r = await window.ironlogFeedback.inbox(); return r.length; })) === 0, 'not the owner: the database returns no reports');
  // The owner reads them in the app.
  fake.addReader('auto@example.com');
  await R2.page.reload(); await R2.page.waitForFunction(() => window.__ironlog, null, { timeout: 15000 }); await wait(1200);
  await R2.page.click('#saveState'); await wait(60);
  ok(await R2.ev(() => !!document.querySelector('#modal [data-act="fbInbox"]')), 'the owner\'s account shows Reports inbox in the menu');
  await R2.page.click('#modal [data-act="fbInbox"]'); await R2.page.waitForFunction(() => { const m = window.__ironlog.ui.modal; return m && m.kind === 'fbInbox' && m.items; }, null, { timeout: 10000 });
  const inbox = await R2.ev(() => document.getElementById('modal').innerText);
  ok(/Fifth report here/.test(inbox) && /Tables not there yet/.test(inbox) && inbox.indexOf('Fifth report') < inbox.indexOf('Tables not'), 'the inbox lists every report, newest first', inbox.slice(0, 200));
  ok(await R2.ev(() => !!document.querySelector('#modal .fbthumb')), 'with the screenshot');
  await R2.ev(() => window.__ironlog.ACT.mClose());
  // A report written straight to the API with a screenshot that is not a
  // picture (a quote that would end the src and add a handler) shows as text
  // only, and nothing in it runs on the owner's page (r29 review).
  const ownerId = fake.feedback[0].user_id;
  fake.feedback.push({ id: fake.feedback.length + 1, created_at: new Date().toISOString(), user_id: ownerId, category: 'bug', message: 'Hostile row with a bad screenshot', reply_to: null, screenshot: 'data:image/jpeg;base64,AAAA" onerror="window.__pwned=1" x="', context: {}, issue_url: 'https://evil.example/' });
  await R2.page.click('#saveState'); await wait(60);
  await R2.page.click('#modal [data-act="fbInbox"]'); await R2.page.waitForFunction(() => { const m = window.__ironlog.ui.modal; return m && m.kind === 'fbInbox' && m.items && m.items.length >= 6; }, null, { timeout: 10000 }); await wait(300);
  const hostile = await R2.ev(() => ({ pwned: !!window.__pwned, handlers: document.querySelectorAll('#modal [onerror]').length, shown: /Hostile row/.test(document.getElementById('modal').innerText), thumbs: document.querySelectorAll('#modal .fbthumb').length, evil: !!document.querySelector('#modal a[href*="evil"]') }));
  ok(!hostile.pwned && hostile.handlers === 0 && hostile.shown && hostile.thumbs === 1 && !hostile.evil, 'a report whose screenshot is not a plain JPEG shows as text, with no picture, no link and nothing run', hostile);
  await R2.ev(() => window.__ironlog.ACT.mClose());

  // ---- 14. Layout: the sheet and panel fit a small phone.
  await G.page.setViewportSize({ width: 320, height: 640 });
  await openData(G);
  await G.page.click('#acctPanel [data-act="acctSignOut"]'); await wait(100); await G.page.click('#modal [data-act="mCancel"]').catch(() => {});
  await G.page.keyboard.press('Escape').catch(() => {});
  await G.ev(() => window.__ironlog.ui.modal && document.querySelector('#modal [data-act="mCancel"]') && document.querySelector('#modal [data-act="mCancel"]').click());
  const fit = await G.ev(() => (document.getElementById('page')||document.documentElement).scrollWidth <= window.innerWidth);
  ok(fit, 'no sideways scrolling at 320 px');

  for (const d of devices) ok(!d.errors.length, 'no console errors on a device', d.errors);
  // What tests/h.js offlineLoad leaves out rests on the page itself seeing no rejection; this holds it to that.
  const rej = []; for (const d of devices) { const r = await d.page.evaluate(() => JSON.parse(sessionStorage.getItem('__ilRej') || '[]')).catch(() => null); if (r) rej.push(...r); }
  ok(!rej.length, 'no promise rejection went unhandled in a page, offline or not', rej);
  console.log(fails.length ? `FAILURES ${fails.length}` : 'ALL PASS');
  await browser.close(); await fake.close(); fs.rmSync(tmp, { recursive: true, force: true });
  process.exit(fails.length ? 1 : 0);
})().catch(async e => { console.log('FAIL crashed:', e && e.stack || e); process.exit(1); });
