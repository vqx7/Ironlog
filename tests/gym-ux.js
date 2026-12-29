// Gym usability fixes from the r14 review: toast placement, removing sets,
// rest timer stability and persistence, Back closing sheets, typed sheets
// surviving a stray tap, set entry order, labels and touch targets.
const { open } = require('./h');
const fails = []; const ok = (c, m) => { if (!c) { fails.push(m); console.log('FAIL', m); } else console.log('ok  ', m); };
(async () => {
  const { browser, ctx, page, errors } = await open('index.html', { touch: true, w: 390, h: 844, clock: '2026-09-20T10:00:00' });
  const ev = (f, a) => page.evaluate(f, a);
  await ev(() => { const L = window.__ironlog; L.state.settings.onboarded = true; L.state.settings.wakeLock = false; L.makeDemo(); L.ui.tab = 'today'; L.render(); });
  await page.click('.hero [data-act="startSession"]:not([data-light])'); await page.waitForTimeout(150);

  // 1. Toast never blocks the set rows.
  await ev(() => { try { localStorage.removeItem('ironlog.v1.tipWake'); } catch (e) {} });
  await ev(() => { const L = window.__ironlog; const b = L.state.draft.ex[0]; b.sets[0].w = 50; b.sets[0].r = 8; L.render(); });
  await page.click('[data-act="sDone"][data-b="0"][data-s="0"]'); await page.waitForTimeout(800);
  const tb = await ev(() => { const t = document.getElementById('toast'); const r = t.getBoundingClientRect(); return { shown: !t.hidden, top: r.top, pe: getComputedStyle(t).pointerEvents }; });
  ok(tb.shown && tb.top < 200 && tb.pe === 'none', 'toast shows near the top and lets taps through (' + JSON.stringify(tb) + ')');
  const hit = await ev(() => { const i = document.querySelector('.sg input[data-f="r"][data-b="0"][data-s="1"]'); i.scrollIntoView({ block: 'center' }); const r = i.getBoundingClientRect(); const e = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2); return e === i; });
  ok(hit, 'reps field of the next set is tappable while a toast shows');

  // 2. Rest timer: built once, buttons stay the same nodes across ticks.
  const same = await ev(async () => { const a = document.querySelector('#timer [data-act="tStop"]'); await new Promise(r => setTimeout(r, 700)); return !!a && a === document.querySelector('#timer [data-act="tStop"]') && document.contains(a); });
  ok(same, 'timer buttons are not rebuilt every tick');
  // On the narrowest phone with its text at the largest, the next set's numbers are whole: the ring gives way (NEW-570).
  const size = page.viewportSize(); await page.setViewportSize({ width: 320, height: 640 });
  const cut = await ev(async () => { const l = document.querySelector('#timer [data-t="l"]'), was = l.textContent, out = []; document.documentElement.style.fontSize = '21.6px';
    for (const t of ['Next 165×10', 'Next 187.5×10', 'Next BW+45×12']) { l.textContent = t; const r = document.createRange(); r.selectNodeContents(l); const box = l.getBoundingClientRect(), end = Math.max(...[...r.getClientRects()].map(x => x.right)), low = Math.max(...[...r.getClientRects()].map(x => x.bottom)), bar = document.getElementById('timer'); out.push([t, Math.round(end - box.right), Math.round(low - box.bottom), bar.scrollWidth - bar.clientWidth]); }
    document.documentElement.style.fontSize = ''; l.textContent = was; return out; });
  ok(cut.every(x => x[1] <= 0 && x[2] <= 1 && x[3] <= 0), 'a 320 px phone at its largest text shows the next set whole in the rest bar (' + JSON.stringify(cut) + ')');
  await page.setViewportSize(size);
  // Persisted across reload.
  ok(await ev(() => +localStorage.getItem('ironlog.v1.timer') > Date.now()), 'rest end time saved on this device');
  await page.reload(); await page.waitForFunction(() => window.__ironlog); await page.waitForTimeout(300);
  const resumed = await ev(() => !document.getElementById('timer').hidden && /\d:\d\d/.test(document.getElementById('timer').textContent));
  ok(resumed, 'rest timer comes back after a reload');
  // +15 after the rest ended counts from now and re-arms the alert.
  await ev(() => { const L = window.__ironlog; L.timer.end = Date.now() - 20000; L.timer.fired = true; });
  await page.waitForTimeout(400);
  await page.click('#timer [data-act="tAdd"]'); await page.waitForTimeout(300);
  const t15 = await ev(() => { const L = window.__ironlog; return { left: Math.round((L.timer.end - Date.now()) / 1000), fired: L.timer.fired }; });
  ok(t15.left >= 13 && t15.left <= 15 && !t15.fired, '+15 after the rest ended gives 15 s and a new alert (' + JSON.stringify(t15) + ')');
  await page.click('#timer [data-act="tStop"]'); await page.waitForTimeout(100);
  ok(await ev(() => document.getElementById('timer').hidden && !localStorage.getItem('ironlog.v1.timer')), 'dismiss hides the timer and forgets the end time');

  // 3. − Set removes a set not yet done; a logged set only with Undo.
  const r1 = await ev(() => { const L = window.__ironlog; const b = L.state.draft.ex[0]; const n = b.sets.length; const doneBefore = b.sets.filter(s => s.done).length;
    document.querySelector('[data-act="sDel"][data-b="0"]').click(); const b2 = L.state.draft.ex[0]; return { n, n2: b2.sets.length, doneBefore, doneAfter: b2.sets.filter(s => s.done).length }; });
  ok(r1.n2 === r1.n - 1 && r1.doneAfter === r1.doneBefore, '− Set removed a set that was not done (' + JSON.stringify(r1) + ')');
  const r2 = await ev(() => { const L = window.__ironlog; const b = L.state.draft.ex[0]; L.ui.blkOpen.add(L.state.draft.id + ':0:' + b.exId); b.sets.forEach(s => { s.w = 50; s.r = 8; s.done = true; }); L.saveNow(); L.render();
    const n = b.sets.length; document.querySelector('[data-act="sDel"][data-b="0"]').click();
    // 3.0: − Set asks nothing; a logged set goes with its message and Undo (r25: it asked first).
    const asked = !!L.ui.modal, n2 = L.state.draft.ex[0].sets.length, toast = document.getElementById('toast');
    const said = toast.hidden ? '' : toast.innerText.replace(/\s+/g, ' ').trim(), undo = !!toast.querySelector('[data-act="undo"]'); toast.querySelector('[data-act="undo"]')?.click();
    return { n, asked, n2, said, undo, back: L.state.draft.ex[0].sets.map(s => [s.w, s.r, s.done].join()) }; });
  ok(!r2.asked && r2.n2 === r2.n - 1 && r2.said === 'Logged set removed Undo' && r2.undo && r2.back.length === r2.n && r2.back.every(x => x === '50,8,true'), 'a logged set removed is said, with Undo, and Undo brings it back as it was (' + JSON.stringify(r2) + ')');

  // 4. + Set after a drop set takes the working load, in grey (r25).
  const r3 = await ev(() => { const L = window.__ironlog; const b = L.state.draft.ex[0]; b.sets.push({ w: 37.5, r: 10, rir: 0, warm: false, drop: true, done: true }); L.render();
    document.querySelector('[data-act="sAdd"][data-b="0"]').click(); const s = L.state.draft.ex[0].sets; return { w: s[s.length - 1].w, grey: L.effW(L.state.draft.ex[0], s.length - 1), drop: s[s.length - 1].drop }; });
  ok(r3.w === null && r3.grey === 50 && !r3.drop, '+ Set after a drop set shows the working load in grey (' + JSON.stringify(r3) + ')');

  // 5. Grammar and Enter order.
  // The count is the bar's since r69 (the header said "1 set done" until then): one set, said as one of the sets.
  const word = await ev(() => { const L = window.__ironlog; L.state.draft.ex.forEach((b, i) => b.sets.forEach((s, j) => { s.done = i === 0 && j === 0; })); L.render(); const n = L.state.draft.ex.reduce((a, b) => a + b.sets.filter(s => !s.warm).length, 0); return { meta: document.querySelector('.ph .meta').textContent, of: document.getElementById('sessOf').textContent, vt: document.querySelector('.sprog .band').getAttribute('aria-valuetext'), n }; });
  ok(!/sets? done/.test(word.meta) && word.of === `1 of ${word.n}` && word.vt === `1 of ${word.n} sets done`, 'one set done: the bar reads 1 of the sets, to a screen reader "1 of N sets done": ' + JSON.stringify(word));
  const order = await ev(() => { const a = document.querySelector('.sg input[data-f="w"][data-b="0"][data-s="0"]'); a.focus();
    const key = () => document.activeElement.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true }));
    const seq = []; for (let k = 0; k < 3; k++) { key(); const e = document.activeElement; seq.push(e.dataset.f + e.dataset.s); } return seq.join(','); });
  ok(order === 'r0,w1,r1', 'Enter moves load, reps, next load (' + order + ')');
  const lbl = await ev(() => document.querySelector('.sg input[data-f="w"][data-b="0"][data-s="1"]').getAttribute('aria-label'));
  ok(/set 2 load/.test(lbl), 'set fields are named with exercise and set: ' + lbl);

  // 6. Back closes a sheet and stays in the app; typed sheets survive a stray tap.
  const url0 = page.url();
  await ev(() => (document.getElementById('page')||document.documentElement).scrollTo(0, (document.getElementById('page')||document.documentElement).scrollHeight));
  await page.click('[data-act="pickSession"]'); await page.waitForTimeout(150);
  await page.goBack(); await page.waitForTimeout(250);
  ok(await ev(() => document.getElementById('modal').hidden) && page.url() === url0, 'Back closes the sheet and stays in the app');
  await page.click('[data-act="pickSession"]'); await page.waitForTimeout(150);
  await page.fill('#pickQ', 'curl'); await page.waitForTimeout(80);
  await page.mouse.click(195, 12); await page.waitForTimeout(150);
  ok(await ev(() => document.getElementById('modal').hidden), 'a picker with a search typed still closes on an outside tap');
  // The same with a finger, as on a phone (NEW-144): in WebKit, as on an iPhone, a finger's tap is a click only on an
  // element that listens for clicks itself, and the layer around a sheet heard nothing there, so a finger on the dimmed
  // area closed nothing (GitHub's WebKit run of 2.63: History's Calendar left open). A sheet you type in opens tall,
  // with no room above it for a finger, so this is the picker, as it opens.
  await page.click('[data-act="pickSession"]'); await page.waitForTimeout(150);
  await page.touchscreen.tap(195, 12); await page.waitForTimeout(150);
  ok(await ev(() => document.getElementById('modal').hidden), 'a finger on the dimmed area outside a sheet closes it, as a click there does (NEW-144)');
  await page.click('[data-act="pickSession"]'); await page.waitForTimeout(150);
  await page.fill('#pickQ', 'Zercher Carry'); await page.waitForTimeout(60);
  await page.click('#pickList [data-act="exNewFromPicker"]'); await page.waitForTimeout(150);
  await page.fill('[data-ebind="name"]', 'Zercher Carry 2'); await page.waitForTimeout(60);
  // Above the sheet: a sheet you type in opens tall, its top 12 px down here, so a tap at 12 px was on the sheet's own
  // edge and never outside it (NEW-144).
  await page.mouse.click(195, 5); await page.waitForTimeout(150);
  ok(await ev(() => !document.getElementById('modal').hidden && document.querySelector('[data-ebind="name"]').value === 'Zercher Carry 2'), 'a half-filled new exercise is kept after an outside tap');
  await ev(() => window.__ironlog.ACT.mCancel());
  await ev(() => { if (!document.getElementById('modal').hidden) document.querySelector('#modal [data-act="mClose"]').click(); });

  // 7. Program: move buttons disabled at the ends; touch targets.
  await ev(() => { const L = window.__ironlog; L.ui.tab = 'program'; L.render(); });
  // 3.0: the arrows are in "Reorder Exercises", a row of a day's "Day Options"; every workout day's is read.
  const mv = await ev(() => { const L = window.__ironlog, first = [], rest = [];
    for (const d of L.activeRoutine().days.filter(x => !x.rest && x.items.length > 1)) { L.ACT.dayOpts({ dataset: { id: d.id } }); document.querySelector('#modal [data-act="dayOrder"]').click();
      const ups = [...document.querySelectorAll('#modal [data-act="iMove"][data-by="-1"]')]; first.push(ups.find(b => b.dataset.i === '0')); rest.push(...ups.filter(b => b.dataset.i !== '0')); }
    L.ACT.mClose(); if (L.ui.modal) L.ACT.mClose();
    return { firstUp: first.length > 0 && first.every(b => b && b.disabled), someEnabled: rest.length > 0 && rest.every(b => !b.disabled) }; });
  ok(mv.firstUp && mv.someEnabled, 'first item cannot move up; others can');
  await ev(() => { const L = window.__ironlog; L.ui.tab = 'today'; L.render(); });
  const small = await ev(() => { const out = []; for (const el of document.querySelectorAll('button,select,input:not([type=hidden])')) { if (!el.offsetParent) continue; const r = el.getBoundingClientRect();
      const b = getComputedStyle(el, '::before'); const bw = b.content !== 'none' && b.position === 'absolute' ? parseFloat(b.width) : 0; const bh = b.content !== 'none' && b.position === 'absolute' ? parseFloat(b.height) : 0;
      const w = Math.max(r.width, bw), h = Math.max(r.height, bh); if (h < 43.5 && !el.closest('.wkbar') && !el.closest('.map') && !el.classList.contains('wkpull')) out.push(el.outerHTML.slice(0, 70) + ' ' + Math.round(w) + 'x' + Math.round(h)); } return out; });
  // The handle under the week bar (r25) is a full-width strip and a second way in: the pull and History's Calendar button are the main ones.
  ok(small.length === 0, 'logger controls are at least 44 px tall to the touch' + (small.length ? ': ' + small.slice(0, 5).join(' | ') : ''));

  // 8. Back steps back through tabs, sheets first, and a sheet closed with its button costs no extra Back.
  {
    const T = await open('index.html', { touch: true, w: 390, h: 844, clock: '2026-09-20T10:00:00' });
    const tp = T.page; const tev = (f, a) => tp.evaluate(f, a);
    await tev(() => { const L = window.__ironlog; L.state.settings.onboarded = true; L.makeDemo(); L.ui.tab = 'today'; L.render(); });
    const tab = () => tev(() => window.__ironlog.ui.tab);
    const url0 = tp.url();
    await tp.click('#tabs [data-tab="program"]'); await tp.click('#tabs [data-tab="dash"]'); await tp.click('#tabs [data-tab="history"]'); await tp.waitForTimeout(100);
    await tp.goBack(); await tp.waitForTimeout(150);
    ok((await tab()) === 'dash', 'Back from History returns to Stats');
    await tp.click('#tabs [data-tab="settings"]'); await tp.waitForTimeout(80);
    // 3.0: "Show Backup as Text" is on the page "Your Data" of Settings.
    await tp.click('#setTab [data-act="setOpen"][data-g="data"]'); await tp.waitForTimeout(80);
    await tev(() => document.querySelector('[data-act="showBackup"]').click()); await tp.waitForTimeout(150);
    ok(!(await tev(() => document.getElementById('modal').hidden)), 'a sheet is open on Settings');
    await tp.goBack(); await tp.waitForTimeout(150);
    ok((await tev(() => document.getElementById('modal').hidden)) && (await tab()) === 'settings', 'Back closes the sheet first and stays on Settings');
    await tev(() => document.querySelector('[data-act="showBackup"]').click()); await tp.waitForTimeout(150);
    await tev(() => document.querySelector('#modal [data-act="mClose"]').click()); await tp.waitForTimeout(100);
    await tp.click('#view [data-act="pageUp"]'); await tp.waitForTimeout(80);
    await tp.click('#tabs [data-tab="today"]'); await tp.waitForTimeout(80);
    await tp.goBack(); await tp.waitForTimeout(150);
    ok((await tab()) === 'settings', 'after a sheet closed with its button, one Back still returns to the previous tab (' + (await tab()) + ')');
    await tp.goBack(); await tp.waitForTimeout(150);
    ok((await tab()) === 'dash', 'and the next Back goes on to Stats');
    await tev(() => { const L = window.__ironlog; const b = document.createElement('button'); b.dataset.sec = 'volume'; L.ACT.goDash(b); }); await tp.waitForTimeout(100);
    await tev(() => { const L = window.__ironlog; L.ui.tab = 'today'; L.render(); }); await tp.waitForTimeout(80);
    await tp.goBack(); await tp.waitForTimeout(150);
    ok((await tab()) === 'dash', 'tabs changed from inside the app count too');
    ok(tp.url().split('#')[0] === url0.split('#')[0], 'still inside the app');
    ok(T.errors.length === 0, 'no console errors while going back', T.errors);
    await T.browser.close();
  }

  // NEW-108 (V, 2026-11-10: "drop it from the timer's button label"): the rest timer's button is its icon, its rest said to
  // a screen reader. Since 2.81 the line under the name does not say the rest either (V, 2026-12-02, UAT-15): the timer
  // says it as it starts (session L-14, L-52), over what comes after it (3.0: "Next 185×8"). A rest is written "3:00" in 3.0.
  {
    const R = await open(process.env.IRONLOG_FILE || 'index.html', { touch: true, w: 390, h: 844, clock: '2026-09-20T10:00:00' });
    const r = await R.page.evaluate(async () => {
      const L = window.__ironlog; L.state.settings.onboarded = true; L.state.settings.timerMode = 'manual';
      L.ACT.startFree(); if (L.ui.modal) L.ACT.mClose();
      L.state.draft.ex.push(L.newBlock('bench', { sets: 3, repMin: 6, repMax: 10, rir: 1, rest: 180, inc: 2.5 }, {}));
      L.saveNow(); L.ui.tab = 'today'; L.render(); await new Promise(q => setTimeout(q, 150));
      const b = document.querySelector('[data-act="tStart"]');
      const card = b && b.closest('.blk, .ex, [data-bi], section, .card');
      return { btn: b ? b.innerText.trim() : null, aria: b ? b.getAttribute('aria-label') : null, line: card ? (card.innerText.match(/180s|3:00/g) || []).length : -1 };
    });
    ok(r.btn === '⏱' && r.aria === 'Start a 180 second rest', 'NEW-108: the rest timer button is its icon, its rest said to a screen reader: ' + JSON.stringify(r));
    await R.page.click('[data-act="tStart"]'); await new Promise(q => setTimeout(q, 300));
    const t = await R.page.evaluate(() => { const el = document.getElementById('timer'); return el.hidden ? '' : el.innerText.replace(/\s+/g, ' ').trim(); });
    ok(r.line === 0 && /^3:00 Next\b/.test(t), 'UAT-15: the card does not say its rest in its text; the timer says it as it starts (3:00): ' + JSON.stringify({ ...r, timer: t }));
    await R.browser.close();
  }

  ok(errors.length === 0, 'no console errors' + (errors.length ? ': ' + errors.join(' | ') : ''));
  console.log(fails.length ? `FAILURES ${fails.length}` : 'ALL PASS');
  await browser.close(); process.exit(fails.length ? 1 : 0);
})();
