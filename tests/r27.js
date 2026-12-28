// r27: the menu at the top right (account, sync, Report a problem, Guide,
// your data) on every tab; Settings without the duplicate Help and Report a
// problem; the Guide; explanations reachable by a tap (an i beside a
// control's label, dotted text on a tap); every section on every tab folds
// and moves, and keeps its order after a reload; the install steps name the
// address the app is really on. The second half runs the real build against
// the stand-in Supabase: signing in and out from the menu.
// Since 3.0 (every screen drawn again): Settings is seven pages, a setting a
// row with its i and its switch; the sections that fold are Today's and
// Stats', and one is moved on the list "Edit Sections" opens, by its handle
// there (a finger drag or the arrow keys); the Guide has ten topics.
const { open } = require('./h');
const fs = require('fs'); const os = require('os'); const path = require('path');
const fails = []; const ok = (c, m, x) => { if (!c) { fails.push(m); console.log('FAIL', m, x !== undefined ? JSON.stringify(x) : ''); } else console.log('ok  ', m); };
const wait = ms => new Promise(r => setTimeout(r, ms));

(async () => {
  // ---- Part 1: the source file (no accounts).
  {
    const P = await open('index.html', { touch: true, clock: '2026-09-30T17:30:00' });
    const { page } = P; const ev = (f, a) => page.evaluate(f, a);
    await page.setViewportSize({ width: 390, height: 844 });
    // Every section shown, as in r27 (a new install hides a few since r28; tests/r28.js covers that).
    await ev(() => { const L = window.__ironlog; L.state.settings.onboarded = true; L.state.settings.hidden = []; L.makeDemo(); localStorage.setItem('ironlog.v1.installLater', '1'); L.ui.tab = 'today'; L.render(); });
    await wait(80);

    // The button on every tab.
    for (const t of ['today', 'program', 'dash', 'history', 'settings']) {
      await ev(t => { const L = window.__ironlog; L.ui.tab = t; L.render(); }, t);
      const b = await ev(() => { const el = document.getElementById('saveState'); const r = el.getBoundingClientRect(); const hit = getComputedStyle(el, '::before'); return { act: el.dataset.act, icon: !!el.querySelector('svg.mi'), label: el.getAttribute('aria-label'), w: r.width, hitW: parseFloat(hit.width), hitH: parseFloat(hit.height) }; });
      ok(b.act === 'menuOpen' && b.icon && /^Menu\. /.test(b.label) && b.hitW >= 44 && b.hitH >= 44, `the menu button is at the top right on ${t}, labelled, with a 44 px target`, b);
    }
    await ev(() => { const L = window.__ironlog; L.ui.tab = 'history'; L.render(); });
    await page.click('#saveState'); await wait(80);
    const menu = await ev(() => { const m = document.getElementById('modal'); return { kind: window.__ironlog.ui.modal && window.__ironlog.ui.modal.kind, rows: [...m.querySelectorAll('.mnu')].map(b => ({ t: b.textContent.replace('›', '').trim(), h: b.getBoundingClientRect().height })), acct: m.querySelector('#menuAcct').innerText, build: /Version \d+\.\d+\b/.test(m.innerText) && !/\d{4}\.\d{2}\.\d{2}-r\d+/.test(m.innerText) }; });
    ok(menu.kind === 'menu' && JSON.stringify(menu.rows.map(r => r.t)) === JSON.stringify(['Report a Problem', 'Guide', 'Show, Hide, or Reorder Sections', 'Your Data and Backups']) && menu.rows.every(r => r.h >= 48) && menu.build, 'the menu: Report a Problem, Guide, Show, Hide, or Reorder Sections (r28), Your Data and Backups (48 px rows), and the version (since r49 the version people see, never the build id)', menu);
    ok(/Saved/.test(menu.acct) && !/Sign in/i.test(menu.acct), 'without accounts (the source file) it says where the log is saved, and offers no sign-in', menu.acct);
    // The close button, and the phone's Back, close it.
    await page.click('#modal [data-act="mClose"]'); await wait(60);
    ok(await ev(() => !window.__ironlog.ui.modal), 'the close button closes the menu');
    await page.click('#saveState'); await wait(60); await page.goBack(); await wait(120);
    ok(await ev(() => !window.__ironlog.ui.modal && window.__ironlog.ui.tab === 'history'), 'Back closes the menu and stays on the tab');
    // Report a problem from the menu.
    await page.click('#saveState'); await wait(60); await page.click('#modal .mnu[data-act="fbOpen"]'); await wait(80);
    ok(await ev(() => { const m = window.__ironlog.ui.modal; return m && m.kind === 'feedback' && m.cat === 'bug' && m.from === 'history'; }), 'Report a Problem opens the report sheet, from the screen you were on');
    await ev(() => window.__ironlog.ACT.mClose());
    // Your data and backups.
    await page.click('#saveState'); await wait(60); await page.click('#modal .mnu[data-act="goBackup"]'); await wait(120);
    // 3.0: "Your Data" is a page of Settings, opened over the tab the lifter is on (2.98: a section of Settings' one page, opened).
    ok(await ev(() => { const L = window.__ironlog, p = L.ui.pages[L.ui.pages.length - 1]; return !L.ui.modal && !!p && p.k === 'set' && p.g === 'data' && /^your data$/i.test(((document.querySelector('#view h2') || {}).textContent || '').trim()) && !!document.querySelector('#setPage [data-act="export"]'); }), 'Your Data and Backups closes the menu and opens Settings, Your data');
    // Settings has no Help section or Report a problem of its own.
    // r27 took Help out of Settings; r28 put it back near the bottom at V's request (tests/r28.js checks its buttons).
    // Each of Settings' pages opened in turn (3.0): a report button is on "Help" and on no other.
    const fb = await ev(async () => { const L = window.__ironlog, w = ms => new Promise(r => setTimeout(r, ms)), n = {}; let old = false;
      for (const g of ['you', 'gym', 'workout', 'look', 'data', 'help', 'more']) { L.ui.pages = []; L.ui.tab = 'settings'; L.render(); await w(40); old = old || !!document.querySelector('[data-mkey="feedback"]'); [...document.querySelectorAll(`#setTab .nav[data-g="${g}"]`)].pop().click(); await w(120); old = old || !!document.querySelector('[data-mkey="feedback"]'); n[g] = document.querySelectorAll('#view [data-act="fbOpen"]').length; }
      L.ui.pages = []; L.ui.tab = 'history'; L.render(); return { old, n }; });
    ok(!fb.old && fb.n.help > 0 && Object.keys(fb.n).length === 7 && Object.keys(fb.n).every(g => g === 'help' || fb.n[g] === 0), 'Settings has no old feedback section; its report buttons are all in Help', fb);
    // The Guide.
    await page.click('#saveState'); await wait(60); await page.click('#modal .mnu[data-act="guideOpen"]'); await wait(80);
    const g = await ev(() => { const m = document.getElementById('modal'); return { kind: window.__ironlog.ui.modal.kind, topics: [...m.querySelectorAll('.gsec>summary')].map(s => s.textContent), open: m.querySelectorAll('.gsec[open]').length, text: m.innerText }; });
    ok(g.kind === 'guide' && g.topics.length === 10 && g.topics.slice(0, 8).join('|') === 'Today|Logging a Workout|How Targets Are Set|Weekly Sets and Stats|Plan and Your Own Exercises|Sections|Your Data|What the Words Mean' && /^What's New in \d+(\.\d+)+$/.test(g.topics[8]) && g.topics[9] === 'Sources' && g.open === 0, 'the Guide has ten topics, all folded (Sources since 2.34: studies are named there, not in tips, V 2026-11-08; the words and what is new, 3.0)', g.topics);
    await page.click('#modal .gsec[data-g="rules"]>summary'); await wait(60);
    const rules = await ev(() => document.querySelector('#modal .gsec[data-g="rules"]').innerText);
    // Last's labels are r54's (V's one rule): fewer sets and below usual where r27 to r53 said trimmed.
    ok(/last full workout/.test(rules) && /fewer sets, below usual, lighter, or deload/.test(rules) && /5\slb; 10 from 100\slb; 20 from 300\slb; 40 from 1,000\slb/.test(rules) && /never under the empty bar/.test(rules) && /heavy day and a light day/.test(rules), 'How targets are set states the rules: last full session, Last labelled, step sizes, deload floor, per-day ranges', rules.slice(0, 120));
    ok(!/[—]/.test(g.text) && !/!/.test(g.text.replace(/!=/g, '')), 'the Guide has no em dashes or exclamation marks');
    await ev(() => window.__ironlog.ACT.mClose());

    // Explanations by tap: labels get an i button; the label still works its control.
    // 3.0: a setting is a row on its page of Settings, its name with the i beside it and its switch at the right (2.98: a
    // label around a checkbox on Settings' one page).
    await ev(() => { const L = window.__ironlog; L.ui.pages = []; L.ui.tab = 'settings'; L.render(); document.querySelector('#setTab .nav[data-g="workout"]').click(); });
    await wait(150);
    const on = () => ev(() => document.querySelector('#set-autoDone [role="switch"]').getAttribute('aria-checked') === 'true');
    const lab = await ev(() => { const row = document.getElementById('set-autoDone'); return { i: !!row.querySelector('.tipi'), hastip: !!row.querySelector('.hastip'), checked: row.querySelector('[role="switch"]').getAttribute('aria-checked') === 'true', total: document.querySelectorAll('#setPage .hastip').length }; });
    ok(lab.i && !lab.hastip && lab.total === 0, 'every explained label in Settings has an i button instead of a hidden press and hold', lab);
    await page.click('#set-autoDone .tipi'); await wait(60);
    const tip1 = await ev(() => { const t = document.getElementById('tip'); return { shown: !t.hidden, text: t.textContent, checked: document.querySelector('#set-autoDone [role="switch"]').getAttribute('aria-checked') === 'true' }; });
    ok(tip1.shown && /mistyped/.test(tip1.text) && tip1.checked === lab.checked, 'tapping the i shows the explanation and does not toggle the setting', tip1);
    // The setting's own words, tapped beside the i: the line under its name.
    const words = async () => { const b = await page.locator('#set-autoDone .a > span').boundingBox(); await page.touchscreen.tap(b.x + 20, b.y + b.height / 2); await wait(120); };
    await words();
    ok(await on() !== lab.checked, 'tapping the label text still toggles the setting');
    await words();
    ok(await ev(() => { const t = document.getElementById('set-rirMode').innerText.replace(/\s+/g, ' '); return /^Reps in Reserve/.test(t) && /RIR: reps you could still have done/.test(t); }), 'the Effort (RIR) setting says what RIR is, on screen');
    // The controls keep their spoken names with an i beside the label (review, r27).
    // The time budget sits in Your training since r44: Settings' page "You" in 3.0.
    const names = [
      await page.getByRole('switch', { name: 'Auto-Mark Sets', exact: true }).count(),
      await page.getByRole('switch', { name: 'Keep the Screen On', exact: true }).count()];
    await ev(() => { const L = window.__ironlog; L.ui.pages = []; L.render(); document.querySelector('#setTab .nav[data-g="you"]').click(); }); await wait(150);
    names.push(await page.getByRole('textbox', { name: 'Lifting Time Budget', exact: true }).count());
    ok(names.every(n => n === 1), 'screen readers still name each control by its label alone', names);
    await ev(() => window.__ironlog.ACT.exEdit({ dataset: { ex: 'bench' } })); await wait(80);
    ok(await page.getByRole('combobox', { name: 'Movement', exact: true }).count() === 1 && await page.getByRole('combobox', { name: /^Plate Helper/ }).count() === 1, 'and in the exercise editor (Movement, Plate Helper)');
    await ev(() => window.__ironlog.ACT.mClose());
    // Dotted text shows its explanation on a tap (Pick for me's "How this is ranked").
    await ev(() => { const L = window.__ironlog; L.ui.pages = []; L.ui.tab = 'today'; L.render(); L.ACT.pickToday && L.ACT.pickToday(); });
    await wait(80);
    const hasRank = await ev(() => !!document.querySelector('#modal .hastip'));
    // Brought into view before the tap, as a lifter sees it: a tip hides when anything under it scrolls (2.78.1, the
    // frame), and Playwright's own scroll into view at the click could land after the tip showed.
    if (hasRank) { await page.locator('#modal .hastip').scrollIntoViewIfNeeded(); await wait(200); await page.click('#modal .hastip'); await wait(60); }
    const tipNow = await ev(() => { const t = document.getElementById('tip'); return { hidden: t.hidden, text: t.textContent.slice(0, 80) }; });
    ok(hasRank && !tipNow.hidden && /Ranked by/.test(tipNow.text), 'dotted text shows its explanation on a tap', { hasRank, tipNow });
    await ev(() => window.__ironlog.ACT.mClose());

    // ---- Sections: every one folds, and has a handle; moving keeps the order after a reload. In 3.0 the tabs with sections
    // that fold are Today and Stats (Plan is one page, History a list by month, Settings seven pages), and a section's
    // handle is on its row of "Edit Sections", the list the tab's foot opens, where it is moved.
    // A cardio entry and a deleted session, as before.
    await ev(() => { const L = window.__ironlog; const st = L.state; st.cardio.push({ id: 'c1', date: '2026-09-29', min: 20, kind: 'walk' }); const s0 = st.sessions[0]; st.trash.push({ id: s0.id, kind: 'session', date: '2026-09-29', data: JSON.parse(JSON.stringify(s0)) }); st.sessions = st.sessions.filter(x => x.id !== s0.id); L.state = L.normalize(st); L.invalidate(); L.saveNow(); });
    const shown = () => ev(() => [...document.querySelectorAll('#view > [data-sk]')].map(e => e.dataset.sk.split(':')[1]));
    const order = async t => { await ev(t => { const L = window.__ironlog; L.ui.pages = []; L.ui.tab = t; L.render(); (document.getElementById('page')||document.documentElement).scrollTo(0, 0); }, t); await wait(60); return shown(); };
    const list = () => ev(() => [...document.querySelectorAll('#secList > [data-mkey]')].map(e => e.dataset.mkey));
    const edit = async t => { await order(t); await page.locator('#moreLine [data-act="secEdit"]').click(); await wait(150); };
    for (const t of ['today', 'dash']) {
      await order(t);
      const keys = await ev(() => [...document.querySelectorAll('#view > details[data-mkey]')].map(e => e.dataset.mkey));
      const bad = [];
      for (const k of keys) {
        const before = await ev(k => { const d = document.querySelector(`#view > [data-mkey="${k}"]`); const s = d && d.querySelector('summary'); return d ? { open: d.open, summary: !!s } : null; }, k);
        if (!before || !before.summary) { bad.push(k + ' (no title or handle)'); continue; }
        await page.locator(`#view > [data-mkey="${k}"] > summary .sec-t`).first().click(); await wait(40);
        const after = await ev(k => document.querySelector(`#view > [data-mkey="${k}"]`).open, k);
        if (after === before.open) bad.push(k + ' (did not fold or open)');
        await ev(() => window.__ironlog.render()); await wait(20);
        const kept = await ev(k => document.querySelector(`#view > [data-mkey="${k}"]`).open, k);
        if (kept !== after) bad.push(k + ' (fold lost on a re-render)');
      }
      await edit(t);
      const grips = await ev(() => [...document.querySelectorAll('#secList > [data-mkey]')].filter(r => r.querySelector('.sgrip')).map(r => r.dataset.mkey));
      for (const k of keys) if (!grips.includes(k)) bad.push(k + ' (no title or handle)');
      ok(keys.length >= 2 && !bad.length, `${t}: all ${keys.length} sections fold and open from their title, keep it across a re-render, and have a ⠿ handle`, bad.length ? bad : keys);
    }
    // Move a section on Today and on Stats by dragging the handle, and by the keyboard: on the tab's list, the order read on the tab.
    const t0 = await order('today');
    await edit('today');
    // A finger drag on the handle, the way it is done on a phone (touch events through the browser).
    const gb = await page.locator(`#secList > [data-mkey="${t0[1]}"] .sgrip`).first().boundingBox();
    const tb = await page.locator(`#secList > [data-mkey="${t0[4]}"]`).first().boundingBox();
    const tp = await require('./h').touchDriver(page);
    const x0 = gb.x + gb.width / 2, y0 = gb.y + gb.height / 2, y1 = tb.y + tb.height - 5;
    await tp('touchStart', x0, y0); await wait(50);
    for (let k = 1; k <= 20; k++) { await tp('touchMove', x0, y0 + (y1 - y0) * k / 20); await wait(25); }
    await wait(200); await tp('touchEnd', x0, y1); await wait(300);
    const t1 = await order('today');
    ok(t1.join() !== t0.join() && t1.indexOf(t0[1]) > 1, 'Today: dragging a section by its handle with a finger moves it', { t0, t1 });
    // The arrow keys move a row one place in the list: pressed until it is past the next section the tab shows (a section
    // that shows only at times, as Injuries, has a row between them).
    const down = async (t, from, to) => { await edit(t); const l = await list(); const n = l.indexOf(to) - l.indexOf(from);
      for (let i = 0; i < n; i++) { await page.locator(`#secList > [data-mkey="${from}"] .sgrip`).first().focus(); await page.keyboard.press('ArrowDown'); await wait(120); } return n; };
    const n1 = await down('today', t1[0], t1[1]);
    const t2 = await order('today');
    ok(n1 > 0 && t2[1] === t1[0], 'and the handle moves it with the arrow keys too', { t1, t2 });
    const s0 = await order('dash');
    const n2 = await down('dash', s0[0], s0[1]);
    const s1 = await order('dash');
    ok(n2 > 0 && s1[1] === s0[0], 'Stats: a section moves down', { s0, s1 });
    // Month view in This week, then a reload: order kept, sections still fold.
    await ev(() => { const L = window.__ironlog; L.ui.tab = 'today'; L.render(); L.ACT.wkView({ dataset: { v: 'month' } }); L.saveNow(); });
    await page.reload(); await page.waitForFunction(() => window.__ironlog && window.__libs && window.__libs.chart, null, { timeout: 15000 });
    const t3 = await order('today'); const s3 = await order('dash');
    ok(t3.join() === t2.join() && s3.join() === s1.join(), 'after a reload both orders are kept', { t3, s3 });
    await ev(() => { const L = window.__ironlog; L.ui.tab = 'today'; L.render(); });
    const wk = await ev(() => { const d = document.querySelector('#view > [data-mkey="week"]'); return { month: !!d.querySelector('.cal-inline'), open: d.open }; });
    await page.locator('#view > [data-mkey="week"] > summary .sec-t').first().click({ force: true }); await wait(40);
    ok(wk.month && await ev(o => document.querySelector('#view > [data-mkey="week"]').open !== o, wk.open), 'This week in Month view still folds from its title', wk);
    await ev(() => { const L = window.__ironlog; L.ACT.layoutReset && L.ACT.layoutReset(); });

    // ---- 320 px: the menu fits.
    await page.setViewportSize({ width: 320, height: 640 });
    await ev(() => { const L = window.__ironlog; L.ui.tab = 'today'; L.render(); }); await page.click('#saveState'); await wait(80);
    ok(await ev(() => (document.getElementById('page')||document.documentElement).scrollWidth <= 320 && [...document.querySelectorAll('#modal .mnu')].every(b => b.getBoundingClientRect().right <= 320)), 'at 320 px the menu fits with no sideways scroll');
    ok(!P.errors.length, 'no page errors (' + P.errors.join(' | ') + ')');
    await P.browser.close();
  }

  // ---- Part 2: the real build with accounts, against the stand-in Supabase.
  {
    const { engine } = require('./h');
    const { start, quietHibp } = require('./fake-supabase');
    require('./h').build();
    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'ironlog-r27-'));
    fs.cpSync(path.join(__dirname, '..', 'dist'), tmp, { recursive: true });
    const fake = await start(tmp);
    const ip = path.join(tmp, 'index.html');
    fs.writeFileSync(ip, require('./h').cspFix(fs.readFileSync(ip, 'utf8').replace(/"url":"https:\/\/[a-z0-9]+\.supabase\.co"/, `"url":"${fake.base}"`), fake.base));
    const browser = await engine.launch();
    const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, serviceWorkers: 'block' });
    await quietHibp(ctx);
    const page = await ctx.newPage(); const errors = []; page.on('pageerror', e => errors.push(e.message));
    const ev = (f, a) => page.evaluate(f, a);
    await page.goto(fake.base + '/ironlog/'); await page.waitForFunction(() => window.__ironlog && window.__libs && window.__libs.chart, null, { timeout: 15000 });
    await ev(() => { const L = window.__ironlog; L.state.settings.onboarded = true; L.saveNow(); L.render(); localStorage.setItem('ironlog.v1.installLater', '1'); });
    await page.click('#saveState'); await wait(80);
    const so = await ev(() => { const m = document.getElementById('menuAcct'); return { t: m.innerText, signin: !!m.querySelector('[data-act="acctOpen"][data-mode="signin"]'), signup: !!m.querySelector('[data-act="acctOpen"][data-mode="signup"]') }; });
    ok(/Not signed in/.test(so.t) && so.signin && so.signup, 'signed out: the menu says so and offers Sign in and Create Account', so);
    // Make an account in the stand-in, then sign in from the menu.
    fake.addUser('m@example.com', 'a strong one 77');
    await page.click('#menuAcct [data-act="acctOpen"][data-mode="signin"]'); await wait(80);
    await page.fill('#modal [data-abind="email"]', 'm@example.com'); await page.fill('#modal [data-abind="pw"]', 'a strong one 77');
    await page.click('#modal [data-act="acctSubmit"]');
    await page.waitForFunction(() => { const L = window.__ironlog; return L.acctUser() && L.cloudState().on; }, null, { timeout: 15000 }).catch(() => {});
    await wait(1500);
    await page.click('#saveState'); await wait(80);
    const si = await ev(() => { const m = document.getElementById('menuAcct'); return { t: m.innerText, out: !!m.querySelector('[data-act="acctSignOut"]'), dot: document.getElementById('saveState').className }; });
    ok(/Signed in as/.test(si.t) && /m@example\.com/.test(si.t) && si.out, 'signed in from the menu: it shows the email and Sign Out', si);
    ok(/\bok\b|\bbusy\b/.test(si.dot) && /Saved to your account|Saving to your account/.test(si.t), 'the button carries the save dot, and the menu says Saved to your account (Synced before 2.78.2)', si);
    await page.click('#menuAcct [data-act="acctSignOut"]'); await wait(150);
    const outSheet = await ev(() => { const m = window.__ironlog.ui.modal; return m && (m.kind === 'confirm' || m.kind === 'signout' || /Sign Out|keep/i.test(document.getElementById('modal').innerText)); });
    ok(outSheet, 'Sign Out from the menu asks whether to keep the log on this phone');
    // ---- The install steps name the address the app is on, not GitHub's own for it.
    const inst = await ev(() => { const L = window.__ironlog; L.ACT.mClose(); return { host: location.host, a: L.installSheet({ kind: 'install', how: 'ios-other' }), b: L.installSheet({ kind: 'install', how: 'ios-safari26' }) }; });
    ok(inst.a.includes(inst.host) && inst.b.includes(inst.host) && !(inst.a + inst.b).includes(new URL(require('../scripts/config').PREVIEW_AT).host), 'the Add to Home Screen steps and picture show the address this copy is on (' + inst.host + ')', inst.host);

    ok(!errors.length, 'built app: no page errors (' + errors.join(' | ') + ')');
    await browser.close(); await fake.close();
  }
  console.log(fails.length ? `${fails.length} FAILED` : 'ALL PASS');
  process.exit(fails.length ? 1 : 0);
})().catch(e => { console.log('FAIL crash', e); process.exit(1); });
