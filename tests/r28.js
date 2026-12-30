// r28 (V, 2026-10-02): the layout a new person starts with and how they find
// the rest. Every section starts folded but Workout Preview (3.1) and History's; a new
// install hides At a glance, Coach and Body on Today and Schedule and Weekly
// volume on Plan, leads Today with Workout preview, Muscle map, This week and
// Stats with Lifts, and has auto-mark on; an older save keeps what it had.
// The bottom of each tab offers what it can also show; the menu and Settings
// > Help reach the Guide and reports; no ? sits in a section header; Lifts
// lists PRs before Stalls and says how a blank RIR is read; Volume opens on
// the balance chart, from the plan until anything is logged; This week reads
// This month in Month view; the Exercise Library is on Plan; demo
// data looked at before setting up leaves no settings behind; sections still
// drag after being hidden and shown; the status bar strip; 320 px.
// Since 3.0 (every screen drawn again): a new install hides At a Glance, Coach
// and Body; every tab's foot has "Edit Sections", the list where a section is
// switched off and dragged (3.1: Plan and Settings again too); the menu's "Show, Hide, or Reorder Sections" opens Settings' page
// "Look"; Settings is seven pages, "Help" one of them; Stats ends with
// Consistency; a lift has its own page, so Strength opens on none.
const { open } = require('./h');
const fails = []; const ok = (c, m, x) => { if (!c) { fails.push(m); console.log('FAIL', m, x !== undefined ? JSON.stringify(x) : ''); } else console.log('ok  ', m); };
const wait = ms => new Promise(r => setTimeout(r, ms));
// The default order of Today, whole: a section put in it moves this line, on purpose.
const ORDER = 'injuries,session,moving,streak,map,week,tiles,coach,body';
const TABS = ['today', 'program', 'dash', 'history', 'settings'];

(async () => {
  // ---- A new install: the defaults, by the screens a new person sees.
  {
    const P = await open('index.html', { touch: true, dark: true, clock: '2026-10-02T12:00:00' });
    const { page } = P; const ev = (f, a) => page.evaluate(f, a);
    const fresh = await ev(() => { const s = window.__ironlog.state.settings; return { hidden: s.hidden, order: s.secOrder, auto: s.autoDone, ob: window.__ironlog.obActive() }; });
    ok(fresh.ob && fresh.auto === true && JSON.stringify(fresh.hidden) === JSON.stringify(['today:tiles', 'today:coach', 'today:body']) /* Plan has no sections to hide since 3.0: Weekly Sets is a row of its one page */, 'a new install: auto-mark on; At a Glance, Coach and Body hidden', fresh);
    // Pick a ready-made routine the way the first-run page does.
    await ev(() => { const L = window.__ironlog; const t = L.TEMPLATES.find(x => /upper/i.test(x.name)); const r = L.routineFromTemplate(t.key); L.state.routines = [r]; L.state.activeRoutineId = r.id; L.state.settings.onboarded = true; localStorage.setItem('ironlog.v1.installLater', '1'); L.render(); });
    // 3.0: a tab's sections are the blocks it draws by their key (Workout Preview is an open block, the others fold); Plan is one
    // page, read by its buttons in the order they stand; Settings is a list of pages, read by their names; the line at a tab's
    // foot has a chip for each hidden section (adds) and "Edit Sections" (edit).
    const tabState = t => ev(t => { const L = window.__ironlog; L.ui.tab = t; (document.getElementById('page')||document.documentElement).scrollTo(0, 0); L.render(); const kids = [...document.querySelectorAll('#view > [data-sk]')], key = e => e.dataset.sk.split(':')[1], line = document.getElementById('moreLine');
      return { keys: kids.map(key), open: kids.filter(e => e.open).map(key), hb: document.querySelectorAll('#view summary .hb').length, line: !!line, adds: line ? line.querySelectorAll('[data-act="secShow"]').length : 0, edit: !!line && !!line.querySelector('[data-act="secEdit"]'),
        parts: [...document.querySelectorAll('#view button[data-act]')].map(b => b.dataset.act).filter((a, i, all) => all.indexOf(a) === i), pages: [...document.querySelectorAll('#setTab .nav b')].map(b => b.textContent.trim()), fold: [...document.querySelectorAll('#view details[data-sk]')].map(e => e.dataset.sk).filter(k => !k.startsWith(t === 'program' ? 'program:d:' : '-')).join() }; }, t);
    const st = {}; for (const t of TABS) st[t] = await tabState(t);
    ok(st.today.keys.join() === 'session,map,week', 'Today shows Workout Preview, Muscle map, This week, in that order', st.today);
    ok(st.program.parts.join() === 'routineOpen,dFold,restOpen,addDayOpen,schedOpen,pvolOpen,rTemplate,secEdit' && st.program.fold === 'program:library', 'Plan is one page: the routine with Options, its week and its days, then + Workout Day, Schedule, Weekly Sets, the Exercise Library, + Routine, and Edit Sections last (3.0, 3.1)', st.program);
    ok(st.dash.keys.join() === 'toward,exercise,records,volume,body,consistency', 'Stats has Work Toward, then Strength, Records, Muscles, Body, and Consistency last (3.0)', st.dash);
    ok(st.today.open.join() === 'session' && ['program', 'dash', 'settings'].every(t => st[t].open.length === 0), 'Today, Plan, Stats and Settings open with every section folded but Workout Preview, the day itself', TABS.map(t => [t, st[t].open]));
    ok(st.settings.pages.includes('Help') && st.settings.pages.indexOf('Help') > st.settings.pages.indexOf('Your Data') && st.settings.pages.indexOf('Your Data') > 0 && st.settings.pages.indexOf('Help') < st.settings.pages.indexOf('More'), 'Settings has Help near the bottom, after Your data', st.settings.pages);
    ok(TABS.every(t => st[t].hb === 0), 'no ? in any section header on any tab', TABS.map(t => st[t].hb));
    ok(st.today.line && st.today.adds === 3 && st.today.edit && ['program', 'dash', 'history', 'settings'].every(t => st[t].line && st[t].adds === 0 && st[t].edit), 'Today ends with what it can also show; every other tab, with nothing hidden, ends with Edit Sections alone (3.1: Plan and Settings too)', TABS.map(t => [t, st[t].line, st[t].adds, st[t].edit]));
    // Today's Start card fits its date line on one line at 390 px.
    await ev(() => { const L = window.__ironlog; L.ui.tab = 'today'; L.render(); });
    const eb = await ev(() => { const e = document.querySelector('.hero .eyebrow'); const lh = parseFloat(getComputedStyle(e).lineHeight) || 16; return { t: e.innerText, lines: Math.round(e.getBoundingClientRect().height / lh) }; });
    ok(eb.lines === 1 && /^Fri Oct 2 · /i.test(eb.t), 'the Start card date line is short and on one line at 390 px', eb);

    // The bottom line on Today: the hidden sections, one tap each.
    const line = await ev(() => [...document.querySelectorAll('#moreLine [data-act="secShow"]')].map(b => b.dataset.k + '=' + b.textContent.trim()));
    ok(line.join('|') === 'today:tiles=+ At a Glance|today:coach=+ Coach|today:body=+ Body', 'Today offers + At a Glance, + Coach, + Body (Injuries only once one is flagged)', line);
    await page.locator('#moreLine [data-k="today:coach"]').click(); await wait(150);
    const coach = await ev(() => { const d = document.querySelector('#view > [data-mkey="coach"]'); return { shown: !!d, open: d && d.open, hidden: window.__ironlog.state.settings.hidden.includes('today:coach'), toast: document.getElementById('toast').innerText, line: [...document.querySelectorAll('#moreLine [data-act="secShow"]')].map(b => b.dataset.k) }; });
    ok(coach.shown && coach.open && !coach.hidden && /Coach added/.test(coach.toast) && !coach.line.includes('today:coach'), 'tapping + Coach shows it, open, says so, and drops it from the line', coach);
    await ev(() => { const L = window.__ironlog; L.state.injuries = [{ id: 'i1', m: 'chest', note: '', date: '2026-10-01' }]; L.state.settings.hidden.push('today:injuries'); L.render(); });
    ok(await ev(() => [...document.querySelectorAll('#moreLine [data-act="secShow"]')].some(b => b.dataset.k === 'today:injuries')), 'with an injury flagged and Injuries hidden, the line offers it');
    await ev(() => { const L = window.__ironlog; L.state.injuries = []; L.state.settings.hidden = L.state.settings.hidden.filter(k => k !== 'today:injuries'); L.render(); });
    // "Show, Hide, or Reorder Sections" is the menu's row in 3.0 (a tab's foot has "Edit Sections", that tab's own list): it
    // goes to Settings' page "Look", at the sections, where every tab's list and the layout's buttons are (2.98: Settings >
    // Layout). A page of Settings opens over the tab the lifter is on, so the tab itself stays Today.
    await page.click('#saveState'); await wait(80);
    await page.locator('#modal [data-act="goLayout"]').click(); await wait(200);
    ok(await ev(() => { const L = window.__ironlog, p = L.ui.pages[L.ui.pages.length - 1]; return !L.ui.modal && !!p && p.k === 'set' && p.g === 'look' && p.at === 'sections-today' && /^look$/i.test(((document.querySelector('#view h2') || {}).textContent || '').trim()) && ['today', 'dash', 'history', 'settings'].every(t => !!document.querySelector(`#setPage [data-act="secEdit"][data-v="${t}"]`)) && !!document.querySelector('#setPage [data-act="layoutDefault"]'); }), 'Show, Hide, or Reorder Sections opens Settings with Layout open');
    // Layout: Default layout is pressed only on the default; it puts it back with Undo.
    const lay = await ev(() => { const b = document.querySelector('[data-act="layoutDefault"]'); return { pressed: b.getAttribute('aria-pressed'), simple: !!document.querySelector('[data-act="layoutSimple"]') }; });
    ok(lay.pressed === 'false' && !lay.simple, 'Default layout is not pressed once Coach was added, and Simple view is gone', lay);
    await ev(() => { const L = window.__ironlog; L.state.settings.secOrder.today = ['week', 'map', 'session']; L.render(); });
    await page.locator('[data-act="layoutDefault"]').click(); await wait(120);
    const back = await ev(() => { const s = window.__ironlog.state.settings; return { hidden: s.hidden.join(), order: s.secOrder.today.join(), pressed: document.querySelector('[data-act="layoutDefault"]').getAttribute('aria-pressed'), undo: !!document.querySelector('#toast [data-act="undo"]') }; });
    ok(back.hidden === 'today:tiles,today:coach,today:body' /* Plan has no sections to hide since 3.0 */ && back.order === ORDER /* 3.0: what to do first, Workout Preview before Lifts Moving */ && back.pressed === 'true' && back.undo, 'Default layout restores the hidden list and the order, with Undo', back);
    await ev(() => { const L = window.__ironlog; L.state.settings.secOrder.today = ['week', 'session', 'map']; L.ACT.layoutReset(); });
    ok(await ev(() => window.__ironlog.state.settings.secOrder.today.join()) === ORDER, 'Reset Section Order goes back to the default order, not the code order');

    // The menu: a tinted button, and Show, hide or reorder sections in it.
    const btn = await ev(() => { const el = document.getElementById('saveState'); const cs = getComputedStyle(el); return { bg: cs.backgroundColor, ring: cs.boxShadow, color: cs.color, surface: getComputedStyle(document.documentElement).getPropertyValue('--surface-2') }; });
    ok(btn.ring && btn.ring !== 'none' && !/rgba\(0, 0, 0, 0\)/.test(btn.bg) && btn.bg.replace(/\s/g, '') !== btn.surface.trim(), 'the menu button is tinted with the accent and ringed', btn);
    await page.click('#saveState'); await wait(80);
    const rows = await ev(() => [...document.querySelectorAll('#modal .mnu')].map(b => b.textContent.replace('›', '').trim()));
    ok(JSON.stringify(rows) === JSON.stringify(['Report a Problem', 'Guide', 'Show, Hide, or Reorder Sections', 'Your Data and Backups']), 'the menu has Show, Hide, or Reorder Sections', rows);
    await page.click('#modal [data-act="mClose"]'); await wait(60);
    // Settings > Help: a page of Settings in 3.0, each thing on it a row with its name.
    await ev(() => { const L = window.__ironlog; L.ui.pages = []; L.ui.tab = 'settings'; L.render(); });
    await page.locator('#setTab .nav[data-g="help"]').click(); await wait(150);
    const help = await ev(() => [...document.querySelectorAll('#setPage [data-act]')].filter(b => b.querySelector('b')).map(b => b.dataset.act + ':' + (b.dataset.cat || '') + ':' + b.querySelector('b').textContent.trim()));
    // Since r41 one button: the sheet it opens asks Problem, Question or Suggestion, so three buttons for it were a repeat.
    // 3.0 adds the Guide's words as a row of their own, and "Show Tips Again" once a tip was shown (tests/settings-page.js holds both).
    ok(help.filter(x => x !== 'tipsAgain::Show Tips Again').join('|') === 'guideOpen::Guide|guideOpen::What the Words Mean|demoLoad::Load Demo Data|fbOpen:bug:Report a Problem', 'Settings, Help: Guide and Report a Problem', help);
    const kinds = await ev(async () => { document.querySelector('#setPage [data-act="fbOpen"]').click(); await new Promise(r => setTimeout(r, 80)); const k = [...document.querySelectorAll('#modal .fbkind button')].map(b => b.textContent.trim()); window.__ironlog.ACT.mClose(); return k; });
    ok(kinds.join('|') === 'Problem|Question|Suggestion', 'its sheet still offers a problem, a question, or a suggestion', kinds);
    await page.locator('#setPage [data-act="guideOpen"]').first().click(); await wait(80);
    ok(await ev(() => window.__ironlog.ui.modal && window.__ironlog.ui.modal.kind === 'guide'), 'and the Guide opens from there');
    const gsec = await ev(() => { const d = document.querySelector('#modal .gsec[data-g="sections"] .gbody'); return d && d.textContent; });
    ok(/most start folded/.test(gsec) && /each one stays the way you left it on this phone/.test(gsec) && /A section you hid waits at the bottom of its tab, one tap to bring back/.test(gsec) && /Edit Sections/.test(gsec) && !/Simple view/.test(gsec), 'the Guide says sections start folded, then stay as they were left, and where to add more', gsec);
    await page.click('#modal [data-act="mClose"]'); await wait(60);

    // Stats: How this works is inside the section; a tap on the title row only folds.
    await ev(() => { const L = window.__ironlog; L.ui.pages = []; L.ui.tab = 'dash'; (document.getElementById('page')||document.documentElement).scrollTo(0, 0); L.render(); });
    // 3.0: no handle on a section (a section is moved in "Edit Sections"); the title and its line are one block.
    const sum = await ev(() => { const s = document.querySelector('#view > [data-mkey="exercise"] > summary'); return [...s.children].map(c => c.className).concat([...s.querySelector('.sec-l').children].map(c => 'in:' + c.className)); });
    ok(sum.join() === 'sec-l,chev,in:sec-t,in:sec-s' && await ev(() => !document.querySelector('#view .sgrip')), 'a Stats header holds only the title, its line and the arrow, and no handle (3.0)', sum);
    await page.locator('#view > [data-mkey="exercise"] > summary .chev').click(); await wait(60);
    const lifts = await ev(() => { const d = document.querySelector('#view > [data-mkey="exercise"]'); return { open: d.open, helpShown: !d.querySelector('.ht').hidden, link: !!d.querySelector('.sec-b > .sec-help .hlink'), subs: [...d.querySelectorAll('.subsec > summary .subsec-t')].map(e => e.textContent), grips: d.querySelectorAll('.subsec .sgrip').length }; });
    ok(lifts.open && !lifts.helpShown && lifts.link, 'tapping the arrow opens Lifts, not its explanation; How this works is the first line inside', lifts);
    ok(lifts.subs.join() === '' && lifts.grips === 0, 'inside Strength with nothing logged: no fold, as there is no lift to open (2.90)', lifts.subs);
    await page.locator('#view > [data-mkey="exercise"] .hlink').click(); await wait(60);
    const ht = await ev(() => { const d = document.querySelector('#view > [data-mkey="exercise"]'); const h = d.querySelector('.ht'); return { open: d.open, shown: !h.hidden, text: h.innerText }; });
    ok(ht.open && ht.shown && ht.text.split(/\s+/).length <= 60 && /Guide/.test(ht.text), 'How this works shows the explanation, short, and points to the Guide for how it is worked out (2.90)', ht.text.slice(0, 160));
    // Volume opens on the balance chart, from the plan while nothing is logged.
    await page.locator('#view > [data-mkey="volume"] > summary').click(); await wait(300);
    const vol = await ev(() => { const d = document.querySelector('#view > [data-mkey="volume"]'); const ch = window.Chart && window.Chart.getChart(document.getElementById('chRadar')); return { chips: d.querySelectorAll('.chips').length, canvas: !!d.querySelector('#chRadar'), empty: /Fills in after a few workouts/.test(d.innerText), plan: /routine's plan|Planned (below|above)/.test(d.innerText), label: ch && ch.data.datasets[0].label, nonzero: ch && ch.data.datasets[0].data.some(v => v > 0) }; });
    // r29 (V): the radar reads only what was logged; before anything is logged it says so instead of showing the plan.
    ok(!vol.chips && vol.canvas && !vol.nonzero && vol.empty && !vol.plan, 'Muscles opens on the radar, no switch (2.90); with nothing logged the chart still draws, empty, says so, and never shows the plan (r29)', vol);
    // After a logged session the same view reads what was done.
    await ev(() => { const L = window.__ironlog; L.makeDemo(); L.invalidate(); L.ui.folds['dash:volume'] = true; L.render(); }); await wait(300);
    const vol2 = await ev(() => { const d = document.querySelector('#view > [data-mkey="volume"]'); const ch = window.Chart && window.Chart.getChart(document.getElementById('chRadar')); return { plan: /routine's plan/.test(d.innerText), bars: d.querySelectorAll('.mrow').length, label: ch && ch.data.datasets[0].label }; });
    ok(!vol2.plan && vol2.bars > 0 && vol2.label === 'Your Sets', 'with sessions logged it reads them instead, the radar and a bar a muscle', vol2);
    // A fold inside a section: Muscles has them once there is a log (2.98 read Records', which has none in 3.0).
    const subStyle = await ev(() => { const e = document.querySelector('#view > [data-mkey="volume"] .subsec'); if (!e) return { none: true }; const cs = getComputedStyle(e); return { bg: cs.backgroundColor, r: parseFloat(cs.borderTopLeftRadius) }; });
    ok(!subStyle.none && !/rgba\(0, 0, 0, 0\)/.test(subStyle.bg) && subStyle.r >= 8, 'folds inside a section sit on their own surface, so they read as part of it', subStyle);

    // This week becomes This month in Month view, and back.
    await ev(() => { const L = window.__ironlog; L.ui.tab = 'today'; L.render(); L.ACT.wkView({ dataset: { v: 'month' } }); });
    const m = await ev(() => { const d = document.querySelector('#view > [data-mkey="week"]'); return { t: d.querySelector('.sec-t').textContent, s: d.querySelector('.sec-s').textContent }; });
    const n = await ev(() => window.__ironlog.state.sessions.filter(x => x.date.slice(0, 7) === '2026-10').length);
    ok(m.t === 'This Month' && m.s === `${n} workout${n === 1 ? '' : 's'}`, 'in Month view the title reads This month with the month\'s sessions', m);
    await ev(() => { const L = window.__ironlog; L.ui.calYm = '2026-09'; L.render(); });
    ok(/September 2026/.test(await ev(() => document.querySelector('#view > [data-mkey="week"] .sec-t').textContent)), 'an earlier month is named');
    await ev(() => { const L = window.__ironlog; L.ACT.wkView({ dataset: { v: 'week' } }); });
    ok(await ev(() => document.querySelector('#view > [data-mkey="week"] .sec-t').textContent === 'This Week'), 'and Week puts This Week back');

    // Plan: the Exercise Library, a section of its own as in 2.98 (3.1; 3.0 had a button that opened a sheet).
    await ev(() => { const L = window.__ironlog; L.ui.tab = 'program'; L.render(); });
    const lb = await ev(() => { const b = document.querySelector('#view [data-sk="program:library"] > summary'); const r = b.getBoundingClientRect(); return { w: r.width, h: r.height, vw: document.documentElement.clientWidth, text: b.innerText }; });
    ok(lb.w >= lb.vw - 66 && lb.h >= 48 && /Exercise Library/.test(lb.text) && !/\d+ exercises/.test(lb.text), 'Plan: the Exercise Library is a full-width row, its title only (r34, V: no line under it)', lb);
    await page.locator('#view [data-sk="program:library"] > summary').click(); await wait(150);
    const lib = await ev(() => { const L = window.__ironlog; return { kind: L.ui.modal && L.ui.modal.kind, tab: L.ui.tab, rows: document.querySelectorAll('#bLib .nav.lb').length }; });
    ok(!lib.kind && lib.tab === 'program' && lib.rows > 0, 'it opens in place, its exercises under it', lib);

    // The status bar strip: fixed at the top, as tall as the safe area, above the header.
    const strip = await ev(() => { const cs = getComputedStyle(document.body, '::before'); const top = getComputedStyle(document.querySelector('.top')); return { pos: cs.position, top: cs.top, z: +cs.zIndex, headZ: +top.zIndex, bg: cs.backgroundColor }; });
    ok(strip.pos === 'fixed' && strip.top === '0px' && strip.z > strip.headZ && !/rgba\(0, 0, 0, 0\)/.test(strip.bg), 'a solid strip covers the status bar area above the header', strip);

    // 320 px: no sideways scroll on any tab with the new line and button.
    await page.setViewportSize({ width: 320, height: 640 });
    const over = [];
    for (const t of TABS) { const w = await ev(t => { const L = window.__ironlog; L.ui.tab = t; L.render(); const pg = document.getElementById('page') || document.documentElement; return pg.scrollWidth - pg.clientWidth; }, t); if (w > 0) over.push(t + ':' + w); }
    ok(!over.length, 'no sideways scroll at 320 px on any tab', over);
    ok(!P.errors.length, 'no page errors (new install)', P.errors);
    await P.browser.close();
  }

  // ---- An older save keeps exactly what it had: nothing hidden, its order, auto-mark off.
  {
    const old = { version: 5, settings: { unit: 'lb', theme: 'dark', onboarded: true }, sessions: [], routines: [], exercises: [] };
    const P = await open('index.html', { state: old, clock: '2026-10-02T12:00:00' });
    const { page } = P; const ev = (f, a) => page.evaluate(f, a);
    const s = await ev(() => { const L = window.__ironlog; const st = L.state.settings; L.ui.tab = 'today'; L.render(); return { hidden: st.hidden, order: st.secOrder, auto: st.autoDone, keys: [...document.querySelectorAll('#view > [data-sk]')].map(e => e.dataset.sk.split(':')[1]) }; });
    ok(s.hidden.length === 0 && Object.keys(s.order).length === 0 && s.auto === false, 'a save from before r28 keeps nothing hidden, no saved order and auto-mark off', s);
    ok(s.keys.join() === 'session,map,week,tiles,coach,body', 'and its Today shows every section it did, At a Glance and Coach among them, in 3.0\'s order', s.keys);
    // A save with its own choices keeps them.
    await ev(() => { const L = window.__ironlog; L.state.settings.hidden = ['today:map']; L.state.settings.autoDone = true; L.state.settings.secOrder = { today: ['coach', 'week'] }; L.saveNow(); });
    // What is stored, loaded again the way a reload loads it.
    const s2 = await ev(() => { const L = window.__ironlog; const st = L.normalize(JSON.parse(__stored())).settings; return { hidden: st.hidden.join(), auto: st.autoDone, order: (st.secOrder.today || []).join() }; });
    ok(s2.hidden === 'today:map' && s2.auto === true && s2.order === 'coach,week', 'and choices already made load again unchanged', s2);
    ok(!P.errors.length, 'no page errors (older save)', P.errors);
    await P.browser.close();
  }

  // ---- Demo data before setting up leaves no settings behind; with a real log it does not touch them.
  {
    const P = await open('index.html', { clock: '2026-10-02T12:00:00' });
    const { page } = P; const ev = (f, a) => page.evaluate(f, a);
    ok(await ev(() => window.__ironlog.obActive()), 'first run');
    await page.locator('[data-act="demoLoad"]').first().click(); await wait(60);
    await page.locator('#modal [data-act="mOk"]').click(); await wait(200);
    const d1 = await ev(() => ({ demo: window.__ironlog.state.sessions.length, tab: window.__ironlog.ui.tab }));
    ok(d1.demo > 0 && d1.tab === 'dash', 'Look around with sample data loads the demo', d1);
    // Look around: show everything, reorder, turn auto-mark off, RIR off.
    await ev(() => { const L = window.__ironlog; L.ACT.layoutAll(); L.state.settings.secOrder.today = ['body', 'coach']; L.state.settings.autoDone = false; L.state.settings.rirMode = 'off'; L.saveNow(); });
    // Closing and reopening the app while looking around still remembers what to put back.
    await page.reload(); await page.waitForFunction(() => window.__ironlog && window.__libs && window.__libs.chart);
    await ev(() => { const L = window.__ironlog; L.ui.tab = 'today'; L.render(); });
    await page.locator('[data-act="demoStart"]').click(); await wait(200);
    const d2 = await ev(() => { const L = window.__ironlog; const s = L.state.settings; return { demo: L.state.sessions.length, hidden: s.hidden.join(), order: (s.secOrder.today || []).join(), auto: s.autoDone, rir: s.rirMode, ob: L.obActive(), kept: localStorage.getItem('ironlog.v1.demoSettings') }; });
    ok(d2.demo === 0 && d2.ob && d2.hidden === 'today:tiles,today:coach,today:body' /* Plan has no sections to hide since 3.0 */ && d2.order === ORDER && d2.auto === true && d2.rir === 'on' && d2.kept === null, 'Clear Demo and Set Up puts every setting back to the new-install defaults', d2);
    // Someone with their own log who loads the demo from Settings keeps their changes when clearing it.
    await ev(() => { const L = window.__ironlog; L.state.settings.onboarded = true; L.state.sessions.push({ id: 'real1', date: '2026-10-01', dayName: 'Mine', ex: [] }); L.state = L.normalize(L.state); L.saveNow(); L.ui.tab = 'settings'; L.render(); });
    await ev(() => { const L = window.__ironlog; L.makeDemo(); L.ACT.layoutAll(); L.state.settings.autoDone = false; L.ACT.demoClear(); });
    const d3 = await ev(() => { const s = window.__ironlog.state.settings; return { hidden: s.hidden.length, auto: s.autoDone }; });
    ok(d3.hidden === 0 && d3.auto === false, 'with a log of your own, clearing demo data keeps every change you made', d3);
    ok(!P.errors.length, 'no page errors (demo)', P.errors);
    await P.browser.close();
  }

  // ---- Sections still drag after being hidden and shown (V's report), by finger. Since 3.0 a section is moved and hidden in
  // "Edit Sections", the list a tab's foot opens, on Today and on Stats (2.98 dragged the section itself on its tab and
  // switched it in Settings > Layout; Settings is seven pages now and has nothing to drag): the drag is of a row of that
  // list, and the order read is the tab's own, as it is drawn.
  {
    const P = await open('index.html', { touch: true, clock: '2026-10-02T12:00:00' });
    const { page } = P; const ev = (f, a) => page.evaluate(f, a);
    await ev(() => { const L = window.__ironlog; const t = L.TEMPLATES.find(x => /upper/i.test(x.name)); const r = L.routineFromTemplate(t.key); L.state.routines = [r]; L.state.activeRoutineId = r.id; L.state.settings.onboarded = true; localStorage.setItem('ironlog.v1.installLater', '1'); L.render(); });
    const tp = await require('./h').touchDriver(page);
    const order = () => ev(() => [...document.querySelectorAll('#view > [data-sk]')].map(e => e.dataset.sk.split(':')[1]));
    const tab = t => ev(t => { const L = window.__ironlog; L.ui.pages = []; L.ui.tab = t; (document.getElementById('page')||document.documentElement).scrollTo(0, 0); L.render(); }, t);
    // A tab's list of sections, opened by "Edit Sections" at its foot.
    const openLayout = async t => { await tab(t); await page.locator('#moreLine [data-act="secEdit"]').click(); await wait(150); };
    const sw = async k => { await page.locator(`#secList [data-act="secSwitch"][data-k="${k}"]`).click(); await wait(60); };
    const top = () => ev(() => document.querySelector('#secList > [data-mkey]').dataset.mkey);
    async function drag(from, to) {
      await page.locator(`#secList > [data-mkey="${from}"] .sgrip`).first().scrollIntoViewIfNeeded();
      const gb = await page.locator(`#secList > [data-mkey="${from}"] .sgrip`).first().boundingBox();
      const tb = await page.locator(`#secList > [data-mkey="${to}"]`).first().boundingBox();
      const x0 = gb.x + gb.width / 2, y0 = gb.y + gb.height / 2, y1 = tb.y < gb.y ? tb.y + 5 : tb.y + tb.height - 5;
      await tp('touchStart', x0, y0); await wait(50);
      for (let k = 1; k <= 20; k++) { await tp('touchMove', x0, y0 + (y1 - y0) * k / 20); await wait(25); }
      await wait(200); await tp('touchEnd', x0, y1); await wait(300);
    }
    await openLayout('today');
    for (const k of ['today:coach', 'today:tiles', 'today:body', 'today:map']) await sw(k);
    await drag('coach', await top()); await tab('today'); const a = await order();
    ok(a[0] === 'coach', 'Today: a section shown in Edit Sections drags to the top of the list, and Today leads with it (3.0)', a);
    await page.locator('#moreLine [data-k="today:map"]').click(); await wait(150);
    await openLayout('today'); await drag('map', await top()); await tab('today'); const b = await order();
    ok(b[0] === 'map', 'a section added back from the bottom line drags too', b);
    await openLayout('today');
    await sw('today:week'); await sw('today:week');
    await tab('today'); const c0 = await order(); await openLayout('today'); await drag('body', await top()); await tab('today'); const c = await order();
    ok(c[0] === 'body' && c.indexOf('week') === c0.indexOf('week') + 1, 'after hiding and showing another section, dragging still works and the shown one kept its place', { c0, c });
    await page.reload(); await page.waitForFunction(() => window.__ironlog && window.__libs && window.__libs.sortable);
    await tab('today'); ok((await order()).join() === c.join(), 'the order survives a reload', await order());
    await openLayout('dash');
    await sw('dash:volume'); await sw('dash:volume');
    await drag('volume', await top()); await tab('dash');
    ok((await order())[0] === 'volume', 'Stats: Volume hidden and shown, then dragged to the top', await order());
    ok(!P.errors.length, 'no page errors (drag)', P.errors);
    await P.browser.close();
  }

  // ---- From the independent reviews of r28.
  {
    const P = await open('index.html', { touch: true, clock: '2026-10-02T12:00:00' });
    const { page } = P; const ev = (f, a) => page.evaluate(f, a);
    // Muscles before any session: no flags for a plan that is lighter than the targets, a quiet note instead.
    for (const key of ['full3', 'db3', 'ul4']) {
      const m = await ev(k => { const L = window.__ironlog; const r = L.routineFromTemplate(k); L.state.routines = [r]; L.state.activeRoutineId = r.id; L.state.settings.onboarded = true; L.invalidate(); L.ui.tab = 'dash'; L.ui.folds['dash:volume'] = true; L.render();
        const v = document.querySelector('#view > [data-mkey="volume"]');
        return { sub: v.querySelector('.sec-s').innerText, tags: v.querySelectorAll('.tag').length, note: /Your routine plans fewer hard sets/.test(v.innerText), vempty: /Fills in after a few workouts/.test(v.innerText), band: /band/i.test(v.innerText) }; }, key);
      ok(m.sub === 'Nothing logged yet' && m.tags === 0 && !m.note && !m.band && m.vempty, `${key}, before any session: Muscles says nothing is logged yet and fills in after a few workouts, no flags and no plan note (r29), no "band" jargon`, m);
    }
    // One session logged this week: still no average, so the radar keeps reading the plan, labelled.
    await ev(() => { const L = window.__ironlog; const R = L.state.routines[0]; L.state.sessions.push({ id: 's1', date: '2026-10-01', dayIdx: 0, dayId: R.days[0].id, dayName: R.days[0].name, routineId: R.id, notes: '', ex: [{ exId: R.days[0].items[0].exId, sets: [{ w: 100, r: 8, rir: 2 }] }] }); L.state = L.normalize(L.state); L.invalidate(); L.render(); });
    const r1 = await ev(() => { const v = document.querySelector('#view > [data-mkey="volume"]'); return { plan: /This week so far/.test(v.innerText) && !!v.querySelector('#chRadar'), sub: v.querySelector('.sec-s').innerText, lifts: document.querySelector('#view > [data-mkey="exercise"] .sec-s').innerText }; });
    ok(r1.plan && r1.lifts === 'Every lift and muscle', 'after one session the radar reads this week so far (r29), and Strength claims no trend: every lift and muscle (3.0)', r1);

    // Auto-mark on (new installs): type the reps, pick RIR, tap the checkmark: the set stays ticked; a second tap unticks it.
    await ev(() => { const L = window.__ironlog; L.state.sessions = []; L.state.settings.autoDone = true; L.state = L.normalize(L.state); L.invalidate(); L.ui.tab = 'today'; L.ui.todayDay = null; L.render(); });
    await page.click('.hero [data-act="startSession"]:not([data-light])'); await wait(100);
    await page.fill('[data-f="w"][data-b="0"][data-s="0"]', '100'); await page.fill('[data-f="r"][data-b="0"][data-s="0"]', '8');
    await page.tap('.rirb[data-b="0"][data-s="0"]'); await wait(1000); await page.tap('.rirstrip [data-v="2"]'); await wait(400);
    await page.tap('[data-act="sDone"][data-b="0"][data-s="0"]'); await wait(150);
    const am = await ev(() => { const x = window.__ironlog.state.draft.ex[0].sets[0]; return { done: x.done, r: x.r, rir: x.rir }; });
    ok(am.done === true && +am.r === 8 && am.rir === 2, 'auto-mark: reps, then RIR, then the checkmark leaves the set ticked', am);
    await page.tap('[data-act="sDone"][data-b="0"][data-s="0"]'); await wait(150);
    ok(await ev(() => window.__ironlog.state.draft.ex[0].sets[0].done === false), 'and a second tap unticks it');
    await ev(() => { const L = window.__ironlog; L.state.draft = null; L.render(); });

    // Workout preview: its title counts the day's exercises, never the lifts stalled or "flagged" (V, 2026-12-13: a count
    // of stuck lifts only discourages). One lift of the demo's day is made to fall week after week, so a count of such lifts would show here.
    await ev(() => { const L = window.__ironlog; L.makeDemo(); L.invalidate();
      const R = L.activeRoutine(), id = R.days[L.cycleState(R).next].items[0].exId; let k = 0; const first = L.state.sessions.find(s => s.ex.some(b => b.exId === id)); L.state.sessions.unshift(...[14, 7].map(n => ({ ...JSON.parse(JSON.stringify(first)), id: first.id + 'b' + n, date: L.addDays(first.date, -n) }))); L.state.sessions.forEach(s => s.ex.forEach(b => { if (b.exId === id) b.sets = [k++, 0, 0, 0, 0].map((_, i, a) => ({ w: 80 - 1.25 * a[0], r: 8, rir: null, warm: false, drop: false })); }));
      L.invalidate(); L.ui.tab = 'today'; L.render(); });
    // The preview is a section that starts open, its head counting the day's sets ("18 sets"; 2.98's counted its exercises), each lift a
    // row with what the workout will ask. The lift made to fall is one of its rows, and the head counts nothing but the sets.
    const pv = await ev(() => { const L = window.__ironlog; const d = document.querySelector('#view > [data-sk="today:session"]');
      const R = L.activeRoutine(), day = R.days[L.cycleState(R).next], rows = [...d.querySelectorAll('[data-act="liftOpen"]')].map(b => b.dataset.ex);
      d.open = false; const head = d.querySelector('summary').innerText.trim().replace(/\s+/g, ' '); d.open = true; return { head, was: d.querySelector('summary').innerText.trim(), rows: rows.length, items: day.items.length, sets: day.items.reduce((n, it) => n + it.sets, 0), stalled: rows.includes(day.items[0].exId) ? 1 : 0 }; });
    ok(pv.stalled > 0 && pv.rows === pv.items && pv.items > 1 && pv.sets > 1 && pv.head === `Workout Preview ${pv.items} exercises · ${pv.sets} sets` && pv.was === 'Workout Preview', 'Workout Preview folded says its exercises and sets, never the lifts going down, with one on the day; open, its name alone', pv);
    // + Workout preview is not offered on a rest day, where it cannot show.
    const rest = await ev(() => { const L = window.__ironlog; const R = L.state.routines[0]; const ri = R.days.findIndex(d => d.rest); L.state.settings.hidden = [...new Set([...L.state.settings.hidden, 'today:session'])]; L.ui.todayDay = ri; L.render(); const a = [...document.querySelectorAll('#moreLine [data-act="secShow"]')].map(b => b.dataset.k); L.ui.todayDay = R.days.findIndex(d => !d.rest && d.items.length); L.render(); const b = [...document.querySelectorAll('#moreLine [data-act="secShow"]')].map(b => b.dataset.k); L.state.settings.hidden = L.state.settings.hidden.filter(k => k !== 'today:session'); L.ui.todayDay = null; L.render(); return { ri, rest: a, train: b }; });
    ok(rest.ri >= 0 && !rest.rest.includes('today:session') && rest.train.includes('today:session'), '+ Workout Preview is offered on a training day, not on a rest day', rest);
    // Reset section order lives with the layout, Settings' page "Look" in 3.0, on no other page of Settings, and offers Undo.
    const loc = await ev(async () => { const L = window.__ironlog, w = ms => new Promise(r => setTimeout(r, ms)); L.state.settings.secOrder.today = ['week', 'map', 'session']; const has = {};
      for (const g of ['you', 'gym', 'workout', 'data', 'help', 'more', 'look']) { L.ui.pages = []; L.ui.tab = 'settings'; L.render(); await w(40); [...document.querySelectorAll(`#setTab .nav[data-g="${g}"]`)].pop().click(); await w(120); has[g] = !!document.querySelector('#setPage [data-act="layoutReset"]'); }
      return { inLayout: has.look, inGeneral: Object.keys(has).some(g => g !== 'look' && has[g]), has }; });
    await page.click('#setPage [data-act="layoutReset"]'); await wait(120);
    const ru = await ev(() => ({ order: window.__ironlog.state.settings.secOrder.today.join(), undo: !!document.querySelector('#toast [data-act="undo"]') }));
    await page.click('#toast [data-act="undo"]'); await wait(150);
    const back = await ev(() => window.__ironlog.state.settings.secOrder.today.join());
    ok(loc.inLayout && !loc.inGeneral && ru.order === ORDER && ru.undo && back === 'week,map,session', 'Reset Section Order is in Layout, resets to the defaults, and Undo brings the old order back', { loc, ru, back });

    await ev(() => { const L = window.__ironlog; L.ui.pages = []; L.ui.tab = 'program'; L.render(); });
    // The routine picker gives each routine's session length as a range, matching Today's day.
    await ev(() => window.__ironlog.ACT.rTemplate()); await wait(80);
    // Since 2.78.2 the minutes follow who it is for on one line ("New to lifting · 45 to 50 min").
    // 3.0's picker has each routine as a row, who it is for and its minutes on the line under its name.
    const pick = await ev(() => ({ m: [...document.querySelectorAll('#modal .nav .a > span')].map(e => e.innerText).filter(t => / · /.test(t)).map(t => t.split(' · ').pop()), jargon: /10-set|11 sets/.test(document.getElementById('modal').innerText) }));
    ok(pick.m.length >= 5 && pick.m.every(t => /(\d+ to \d+\smin|~\d+\smin)/.test(t)) && !pick.jargon, 'the routine picker shows minutes as a range, without set-count jargon', pick.m.slice(0, 2));
    await ev(() => window.__ironlog.ACT.mClose());

    // Light theme: the menu icon and the bottom link are readable in every accent.
    const lum = c => { const v = c.match(/\d+(\.\d+)?/g).slice(0, 3).map(Number).map(x => { x /= 255; return x <= 0.03928 ? x / 12.92 : Math.pow((x + 0.055) / 1.055, 2.4); }); return 0.2126 * v[0] + 0.7152 * v[1] + 0.0722 * v[2]; };
    const ratio = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };
    const bad = [];
    for (const theme of ['light', 'dark']) for (const acc of ['blue', 'volt', 'ember', 'pink', 'violet', 'cyan', 'red']) {
      const c = await ev(([t, a]) => { const L = window.__ironlog; L.state.settings.theme = t; L.state.settings.accent = a; L.state.settings.hidden = ['today:tiles']; L.ui.tab = 'today'; L.render(); const m = document.getElementById('saveState'); const link = document.querySelector('#moreLine .ml-c'); return { icon: getComputedStyle(m).color, iconBg: getComputedStyle(m).backgroundColor, link: getComputedStyle(link).color, bg: getComputedStyle(document.body).backgroundColor }; }, [theme, acc]);
      const ri = ratio(c.icon, c.iconBg), rl = ratio(c.link, c.bg);
      if (ri < 3 || rl < 4.5) bad.push(`${theme}/${acc}: icon ${ri.toFixed(2)} link ${rl.toFixed(2)}`);
    }
    ok(!bad.length, 'the menu icon (3:1) and the bottom link (4.5:1) are readable in light and dark, every accent', bad);
    ok(!P.errors.length, 'no page errors (review fixes)', P.errors);
    await P.browser.close();
  }

  // ---- Demo settings are put back only on a genuine first run.
  {
    const P = await open('index.html', { clock: '2026-10-02T12:00:00' });
    const { page } = P; const ev = (f, a) => page.evaluate(f, a);
    await page.locator('[data-act="demoLoad"]').first().click(); await wait(60); await page.locator('#modal [data-act="mOk"]').click(); await wait(200);
    // Start for real while the demo is still in: a routine picked and a session logged, then settings changed.
    await ev(() => { const L = window.__ironlog; L.state.settings.onboarded = true; L.state.sessions.push({ id: 'real1', date: '2026-10-01', dayName: 'Mine', ex: [] }); L.state = L.normalize(L.state); L.state.settings.unit = 'kg'; L.state.settings.priorities = ['chest']; L.state.settings.userName = 'Sam'; L.saveNow(); L.ACT.demoClear(); });
    const a = await ev(() => { const s = window.__ironlog.state.settings; return { unit: s.unit, pri: s.priorities.join(), name: s.userName, key: localStorage.getItem('ironlog.v1.demoSettings') }; });
    ok(a.unit === 'kg' && a.pri === 'chest' && a.name === 'Sam' && a.key === null, 'once a person has started for real, clearing the demo keeps their settings and drops the old snapshot', a);
    // Erase everything, then a new first-run demo: the snapshot is the new first run's, not the old one.
    await ev(() => { const L = window.__ironlog; L.state = L.normalize(null); L.saveNow(); localStorage.setItem('ironlog.v1.demoSettings', JSON.stringify({ unit: 'kg', theme: 'light', hidden: [] })); L.render(); });
    await ev(() => { const L = window.__ironlog; L.state.settings.userName = 'New'; L.saveNow(); L.ACT.demoLoad(); }); await wait(60); await page.locator('#modal [data-act="mOk"]').click(); await wait(200);
    await ev(() => { const L = window.__ironlog; L.ui.tab = 'today'; L.render(); }); await page.locator('[data-act="demoStart"]').click(); await wait(150);
    const b = await ev(() => { const s = window.__ironlog.state.settings; return { unit: s.unit, theme: s.theme, name: s.userName, hidden: s.hidden.length }; });
    ok(b.unit === 'lb' && b.theme === 'dark' && b.name === 'New' && b.hidden === 3 /* the new-install default since 3.0: Plan has no sections to hide */, 'a stale snapshot never comes back: the demo puts back the settings from when it was loaded', b);
    ok(!P.errors.length, 'no page errors (demo guard)', P.errors);
    await P.browser.close();
  }

  console.log(fails.length ? `${fails.length} FAILED` : 'ALL PASS');
  process.exit(fails.length ? 1 : 0);
})().catch(e => { console.log('FAIL crash', e.stack || e); process.exit(1); });
