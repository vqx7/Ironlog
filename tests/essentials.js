// r20 essentials: accent colour (blue by default, three choices, remembered),
// no name asked and no greeting (r69; the optional name greeting until then), ready-made routines (first run and Plan), the
// − Set safeguard for rows with reps typed, auto-mark accepting the grey
// suggestion on Next, prefilled targets still in place, RIR blanks.
const { open } = require('./h');
const fails = []; const ok = (c, m, x) => { if (!c) { fails.push(m); console.log('FAIL', m, x !== undefined ? JSON.stringify(x) : ''); } else console.log('ok  ', m); };
(async () => {
  // ---- Accent.
  const A = await open('index.html', { touch: true, w: 390, h: 844, clock: '2026-09-24T18:00:00' });
  let ev = (f, a) => A.page.evaluate(f, a);
  // This suite turns auto-mark on and off itself; it starts off, as before r28 made on the new-install default (tests/r28.js).
  await ev(() => { const L = window.__ironlog; L.state.settings.onboarded = true; L.state.settings.autoDone = false; L.makeDemo(); L.ui.tab = 'today'; L.render(); });
  const acc = () => ev(() => ({ a: document.documentElement.dataset.accent, v: getComputedStyle(document.documentElement).getPropertyValue('--volt').trim().toLowerCase(), btn: getComputedStyle(document.querySelector('.hero .btn.primary')).backgroundColor }));
  let x = await acc();
  ok(x.a === 'ember' && x.v === '#ff6a2b' && x.btn === 'rgb(255, 106, 43)', 'Ember is the default accent since r37, on the Start button too', x);
  await ev(() => { const L = window.__ironlog; L.ui.tab = 'settings'; L.ui.folds['settings:general'] = true; L.ui.folds['settings:look'] = true; L.render(); });
  ok(await ev(() => [...document.querySelectorAll('[data-act="accent"]')].map(b => b.dataset.v).join() === 'ember,blue,volt,pink,violet,cyan,red' && document.querySelector('[data-act="accent"][data-v="ember"]').classList.contains('on')), 'Settings > General offers Ember, Blue, Volt, Pink, Violet, Cyan and Red (r65.2), Ember selected');
  await A.page.click('[data-act="accent"][data-v="pink"]'); await A.page.waitForTimeout(100);
  ok(await ev(() => document.documentElement.dataset.accent === 'pink' && getComputedStyle(document.documentElement).getPropertyValue('--volt').trim().toLowerCase() === '#ec4899' && window.__ironlog.state.settings.accent === 'pink'), 'Pink switches the accent and is kept (r37)');
  await A.page.reload(); await A.page.waitForFunction(() => window.__ironlog);
  ok((await ev(() => document.documentElement.dataset.accent)) === 'pink' && (await ev(() => window.__ironlog.state.settings.accent)) === 'pink', 'the choice is kept (and synced with the rest of Settings)');
  await ev(() => { const L = window.__ironlog; L.ui.tab = 'settings'; L.ui.folds['settings:general'] = true; L.ui.folds['settings:look'] = true; L.render(); });
  await A.page.click('[data-act="accent"][data-v="ember"]'); await A.page.waitForTimeout(100);
  ok((await ev(() => document.documentElement.dataset.accent)) === 'ember' && (await ev(() => getComputedStyle(document.documentElement).getPropertyValue('--volt').trim().toLowerCase())) === '#ff6a2b' && (await ev(() => window.__ironlog.state.settings.accent)) === undefined, 'back to Ember switches at once and stores nothing extra (the default)');
  await ev(() => { const L = window.__ironlog; L.ui.tab = 'settings'; L.ui.folds['settings:general'] = true; L.ui.folds['settings:look'] = true; L.render(); });
  await A.page.click('[data-act="accent"][data-v="blue"]'); await A.page.waitForTimeout(100);
  ok(await ev(() => window.__ironlog.state.settings.accent === 'blue' && document.documentElement.dataset.accent === 'blue'), 'Blue is stored as chosen (Ember is the default since r37)');
  // Blue accent: "above target" turns violet so it never looks like "done".
  ok(await ev(() => getComputedStyle(document.documentElement).getPropertyValue('--blue').trim().toLowerCase() === '#b69cff'), 'with blue, the above-target colour is violet');

  // ---- Style (2.77.1, V 2026-11-21): Sunset Coast, a whole palette beside Standard. It brings its own colours, so the
  // accent swatches step aside while it is on and the accent picked comes back, as it was, with Standard.
  const look = () => ev(() => { const cs = getComputedStyle(document.documentElement); const v = n => cs.getPropertyValue(n).trim().toLowerCase(); const sel = document.querySelector('#view select[data-bind="style"]'); const hero = document.querySelector('.hero');
    return { style: document.documentElement.dataset.style || null, stored: window.__ironlog.state.settings.style, has: 'style' in window.__ironlog.state.settings, accent: window.__ironlog.state.settings.accent, bg: v('--bg'), volt: v('--volt'), sel: sel ? sel.value : null, opts: sel ? [...sel.options].map(o => o.value + '=' + o.textContent).join() : null, swatches: document.querySelectorAll('#view [data-act="accent"]').length, sum: (document.querySelector('[data-sk="settings:look"] .sec-s') || {}).textContent || null, heroArt: hero ? (a => !!a && getComputedStyle(a).display !== 'none' && a.getBoundingClientRect().height > 0)(hero.querySelector('.sunart')) : null }; });
  const toSettings = () => ev(() => { const L = window.__ironlog; L.ui.tab = 'settings'; L.ui.folds['settings:look'] = true; L.render(); });
  // The art painted, not only placed: a patch at the top of the sun, inside the card, drawn with the art and with it hidden
  // must differ (an art box behind the card's own background, or a check of the box alone, would not).
  const artPaints = async () => { const r = await ev(() => { const c = document.querySelector('#view .hero .sunart .sun'); if (!c) return null; const b = c.getBoundingClientRect(); return { x: b.left + b.width / 2 - 8, y: b.top + 4, width: 16, height: 8 }; }); if (!r) return false; const sa = await A.page.screenshot({ clip: r }); await ev(() => { document.querySelector('#view .hero .sunart').style.visibility = 'hidden'; }); const sb = await A.page.screenshot({ clip: r }); await ev(() => { document.querySelector('#view .hero .sunart').style.visibility = ''; }); return !sa.equals(sb); };
  await toSettings();
  x = await look();
  ok(x.style === null && !x.has && x.sel === '' && x.opts === '=Standard,sunset=Sunset Coast' && x.swatches === 7 && x.bg === '#08090b', 'Appearance offers a Style, Standard by default and stored as nothing, with the accent swatches shown', x);
  await A.page.selectOption('#view select[data-bind="style"]', 'sunset'); await A.page.waitForTimeout(150);
  x = await look();
  ok(x.style === 'sunset' && x.stored === 'sunset' && x.bg === '#0b0614' && x.volt === '#ff2e88' && x.sel === 'sunset', 'Sunset Coast is stored and turns the whole page to its night palette, pink taking the accent\'s place', x);
  ok(x.swatches === 0 && x.accent === 'blue' && /sunset coast/i.test(x.sum || ''), 'while it is on, the accent swatches step aside, the accent picked stays stored, and the section says Sunset Coast', x);
  await ev(() => { const L = window.__ironlog; L.ui.tab = 'today'; L.render(); });
  ok((await look()).heroArt === true && (await artPaints()), 'Today\'s card carries the sun and palms, painted');
  await ev(() => { const L = window.__ironlog; L.state.settings.theme = 'light'; L.render(); });
  x = await look();
  ok(x.style === 'sunset' && x.bg === '#fdf6f1' && x.volt === '#d6246e' && x.heroArt === true && (await artPaints()), 'in Light it is the daytime palette, sun and palms included, painted', x);
  await ev(() => { const L = window.__ironlog; L.state.settings.theme = 'dark'; L.saveNow(); });
  /* Colours and art only: every box on Today, the start card's included, and on a workout's screen sits where it does in
     Standard (the art itself, and a page title, which the gradient fits to its text, aside). */
  const boxes = () => ev(() => [...document.querySelectorAll('#view *')].filter(e => !e.closest('.sunart') && !e.matches('.ph h2')).map(e => { const r = e.getBoundingClientRect(); return [e.tagName, Math.round(r.x), Math.round(r.y), Math.round(r.width), Math.round(r.height)].join(); }));
  const both = async () => { const out = []; for (const st of ['sunset', null]) { await ev(st => { const L = window.__ironlog; if (st) L.state.settings.style = st; else delete L.state.settings.style; L.render(); (document.getElementById('page')||document.documentElement).scrollTo(0, 0); }, st); await A.page.waitForTimeout(120); out.push(await boxes()); } return out; };
  await ev(() => { const L = window.__ironlog; L.ui.tab = 'today'; L.render(); });
  let [bs, bn] = await both();
  ok(bs.length > 50 && bs.join('|') === bn.join('|'), 'Today lays out exactly as in Standard', { n: bs.length, diff: bs.filter((b, i) => b !== bn[i]).slice(0, 4) });
  await A.page.click('.hero [data-act="startSession"]:not([data-light])'); await A.page.waitForTimeout(200);
  [bs, bn] = await both();
  ok(bs.length > 50 && bs.join('|') === bn.join('|'), 'a workout\'s screen lays out exactly as in Standard', { n: bs.length, diff: bs.filter((b, i) => b !== bn[i]).slice(0, 4) });
  await ev(() => { const L = window.__ironlog; L.state.draft = null; L.state.settings.style = 'sunset'; L.saveNow(); L.render(); });
  await A.page.reload(); await A.page.waitForFunction(() => window.__ironlog); await A.page.waitForTimeout(300);
  x = await look();
  ok(x.style === 'sunset' && x.stored === 'sunset' && x.bg === '#0b0614', 'the style is kept after a reload (two phones on one account: tests/mixed.js)', x);
  await toSettings();
  await A.page.selectOption('#view select[data-bind="style"]', ''); await A.page.waitForTimeout(150);
  x = await look();
  ok(x.style === null && !x.has && x.accent === 'blue' && x.volt === '#2a63f5' && x.bg === '#08090b' && x.swatches === 7, 'Standard again stores nothing and brings the Blue accent back as it was, swatches and all', x);
  ok(await ev(() => document.querySelector('#view [data-act="accent"][data-v="blue"]').classList.contains('on')), 'with Blue still the one selected');
  // A style this build has is read; one a newer build added is kept as it is, so a phone not yet updated never takes it off
  // the others, with Standard drawn and picked here; what no build writes is dropped, and none stays absent.
  const nst = await ev(() => { const L = window.__ironlog; const base = JSON.parse(JSON.stringify(L.state)); const n = v => { const o = JSON.parse(JSON.stringify(base)); if (v === undefined) delete o.settings.style; else o.settings.style = v; return L.normalize(o).settings; }; return { sunset: n('sunset').style, newer: n('neon').style, bad: ['Neon <b>', 7, 'x'.repeat(60)].some(v => 'style' in n(v)), none: 'style' in n(undefined) }; });
  ok(nst.sunset === 'sunset' && nst.newer === 'neon' && !nst.bad && !nst.none, 'a log with Sunset Coast reads it, a newer build\'s style is kept, what is no style\'s name is dropped, and a log without one stays without', nst);
  await ev(() => { const L = window.__ironlog; L.state.settings.style = 'neon'; L.saveNow(); L.render(); });
  x = await look();
  ok(x.style === null && x.stored === 'neon' && x.sel === '' && x.bg === '#08090b' && x.swatches === 7, 'a newer build\'s style: Standard is drawn and shown as picked, and the name stays stored', x);
  await A.page.selectOption('#view select[data-bind="style"]', 'sunset'); await A.page.selectOption('#view select[data-bind="style"]', ''); await A.page.waitForTimeout(150);

  // ---- Name. Since r69 (V, 2026-11-03) no name is asked and Today has no greeting; a name an earlier build stored stays in the log.
  ok(await ev(() => !document.querySelector('#view [data-bind="userName"]')), 'Settings, General asks no name');
  await ev(() => { const L = window.__ironlog; L.state.settings.userName = 'Vee'; L.saveNow(); L.ui.tab = 'today'; L.render(); });
  ok(await ev(() => !document.querySelector('.hero .hello') && !/Vee/.test(document.querySelector('.hero').innerText)), 'Today has no greeting, a name stored or not');
  ok(await ev(() => JSON.parse(__stored()).settings.userName === 'Vee' && window.__ironlog.normalize(JSON.parse(__stored())).settings.userName === 'Vee'), 'a name stored by an earlier build is kept in the log');
  await ev(() => { const L = window.__ironlog; delete L.state.settings.userName; L.saveNow(); });

  // ---- − Set: a row with reps typed goes with Undo; an empty row goes quietly.
  await ev(() => { const L = window.__ironlog; L.ui.tab = 'today'; L.ui.todayDay = 0; L.render(); localStorage.setItem('ironlog.v1.tipWake', '1'); (document.getElementById('page')||document.documentElement).scrollTo(0, 0); });
  await A.page.click('.hero [data-act="startSession"]:not([data-light])'); await A.page.waitForTimeout(200);
  const n = await ev(() => window.__ironlog.state.draft.ex[0].sets.length);
  const lastIdx = n - 1;
  await A.page.fill(`[data-f="r"][data-b="0"][data-s="${lastIdx}"]`, '9'); await A.page.dispatchEvent(`[data-f="r"][data-b="0"][data-s="${lastIdx}"]`, 'change'); await A.page.waitForTimeout(100);
  const minus = () => ev(() => document.querySelector('[data-act="sDel"][data-b="0"]').click());
  await minus(); await A.page.waitForTimeout(150);
  // r25: − Set takes an empty row first, so the typed set stays.
  ok(await ev(([n]) => { const s = window.__ironlog.state.draft.ex[0].sets; return s.length === n - 1 && +s[n - 2].r === 9 && !window.__ironlog.ui.modal; }, [n]), 'a row with reps typed is kept: − Set takes an empty row above it, without asking');
  // Fill every row: now − Set asks, names the set, and Cancel keeps it.
  await ev(() => { const L = window.__ironlog; L.state.draft.ex[0].sets.forEach(x => { x.r = x.r || 8; x.w = x.w == null ? 50 : x.w; }); L.saveNow(); L.render(); });
  const n0 = await ev(() => window.__ironlog.state.draft.ex[0].sets.length);
  await minus(); await A.page.waitForTimeout(150);
  const ask = await ev(() => { const m = window.__ironlog.ui.modal; return m && m.kind === 'confirm' ? document.getElementById('modal').innerText : ''; });
  ok(new RegExp('Remove set ' + n0 + '\\?').test(ask) && /typed, not ticked/.test(ask), 'with every row filled, − Set asks first and names the set', ask);
  await ev(() => document.querySelector('#modal [data-act="mCancel"]').click()); await A.page.waitForTimeout(100);
  ok((await ev(() => window.__ironlog.state.draft.ex[0].sets.length)) === n0, 'Cancel keeps the set');
  await minus(); await A.page.waitForTimeout(150); await ev(() => document.querySelector('#modal [data-act="mOk"]').click()); await A.page.waitForTimeout(150);
  ok((await ev(() => window.__ironlog.state.draft.ex[0].sets.length)) === n0 - 1 && /Set removed/.test(await ev(() => document.getElementById('toast').innerText)) && !!(await ev(() => document.querySelector('#toast button'))), 'confirmed: removed, with an Undo');
  await ev(() => document.querySelector('#toast button').click()); await A.page.waitForTimeout(150);
  ok(await ev(([n]) => { const s = window.__ironlog.state.draft.ex[0].sets; return s.length === n && +s[n - 1].r > 0; }, [n0]), 'Undo brings the row back with its reps');
  // Back to untouched rows; a row added and taken away again goes quietly.
  await ev(() => { const L = window.__ironlog; L.state.draft.ex[0].sets.forEach(x => { x.r = null; x.w = null; x.rir = null; x.done = false; }); L.saveNow(); L.render(); });
  const n5 = await ev(() => { window.__ironlog.ACT.sAdd({ dataset: { b: '0' } }); return window.__ironlog.state.draft.ex[0].sets.length; });
  await minus(); await A.page.waitForTimeout(150);
  ok((await ev(() => window.__ironlog.state.draft.ex[0].sets.length)) === n5 - 1 && !(await ev(() => window.__ironlog.ui.modal)), 'an empty row (only the grey suggestion) is removed straight away');

  // ---- Prefilled fields are still there: loads from the target, reps shown grey from last time.
  const pre = await ev(() => { const b = window.__ironlog.state.draft.ex[0]; const w = document.querySelector('[data-f="w"][data-b="0"][data-s="1"]'); const r = document.querySelector('[data-f="r"][data-b="0"][data-s="1"]'); return { w: w.value, rph: r.placeholder, rv: r.value, last: b.lastR, load: !!(b.tgt && b.tgt.kind === 'load'), repMin: +b.plan.repMin }; });
  const preW = await ev(() => document.querySelector('[data-f="w"][data-b="0"][data-s="1"]').placeholder);
  // Grey reps: last time's, or the bottom of the range when a new load is due (r27; the r30 demo can end on one).
  const greyExp = pre.load ? pre.repMin : pre.last[1];
  ok(pre.w === '' && +preW > 0 && pre.rv === '' && +pre.rph === greyExp, 'loads show the target in grey (r25 default); reps show last time\'s number in grey, or the range\'s bottom after a new load', { ...pre, preW });

  // ---- Auto-mark: Next on an empty reps field takes the grey number and marks the set done.
  await ev(() => { window.__ironlog.state.settings.autoDone = true; });
  await A.page.focus('[data-f="r"][data-b="0"][data-s="1"]'); await A.page.keyboard.press('Enter'); await A.page.waitForTimeout(200);
  const ad = await ev(() => { const s = window.__ironlog.state.draft.ex[0].sets[1]; return { done: s.done, r: s.r }; });
  ok(ad.done && ad.r === greyExp, 'auto-mark on: Next on the grey reps logs them and ticks the set', ad);
  await ev(() => { window.__ironlog.state.settings.autoDone = false; });
  await A.page.focus('[data-f="r"][data-b="0"][data-s="2"]'); await A.page.keyboard.press('Enter'); await A.page.waitForTimeout(200);
  ok(!(await ev(() => window.__ironlog.state.draft.ex[0].sets[2].done)), 'auto-mark off: Next only moves on');
  // Typed reps still auto-mark as before.
  await ev(() => { window.__ironlog.state.settings.autoDone = true; });
  await A.page.fill('[data-f="r"][data-b="0"][data-s="2"]', '7'); await A.page.dispatchEvent('[data-f="r"][data-b="0"][data-s="2"]', 'change'); await A.page.waitForTimeout(150);
  ok(await ev(() => window.__ironlog.state.draft.ex[0].sets[2].done), 'auto-mark on: typing reps and leaving still ticks the set');
  // A screen rebuild while the lifter is still typing (a sync, a timer) is not "leaving the field".
  await A.page.fill('[data-f="r"][data-b="1"][data-s="0"]', '8');
  await ev(() => window.__ironlog.render()); await A.page.waitForTimeout(150);
  ok(await ev(() => { const s = window.__ironlog.state.draft.ex[1].sets[0]; return +s.r === 8 && !s.done; }), 'a rebuild mid-typing keeps the reps and does not tick the set');
  await A.page.fill('[data-f="r"][data-b="1"][data-s="0"]', '8'); await A.page.dispatchEvent('[data-f="r"][data-b="1"][data-s="0"]', 'change'); await A.page.waitForTimeout(150);
  ok(await ev(() => window.__ironlog.state.draft.ex[1].sets[0].done), 'leaving the field afterwards ticks it');
  // Leaving an empty reps field accepts the grey number (the iPhone number pad has no Next key).
  const row = (b, s) => ev(([b, s]) => { const x = window.__ironlog.state.draft.ex[b].sets[s]; return { done: !!x.done, r: x.r, last: window.__ironlog.lastRFor(window.__ironlog.state.draft.ex[b], s) }; }, [b, s]);
  const rs = (b, s) => `.sg input[data-f="r"][data-b="${b}"][data-s="${s}"]`;
  /* Blank space is a point with nothing a finger could mean within 30 px:
     WebKit, as on an iPhone, moves a tap to a button or handle near the
     finger (on 2026-10-14 WebKit was given text beside an exercise's handle, and
     the tap went to the handle). */
  const blank = async () => { const p = await ev(() => { const hot = 'button,a,select,label,input,textarea,[data-act],summary,[role="button"],[tabindex]'; const clear = (x, y) => { for (let dx = -30; dx <= 30; dx += 10) for (let dy = -30; dy <= 30; dy += 10) { const e = document.elementFromPoint(x + dx, y + dy); if (!e || !e.closest('#view') || e.closest(hot)) return false; } return true; };
    for (const el of document.querySelectorAll('#view p, #view h2, #view h3, #view .muted, #view .small')) { if (el.closest(hot)) continue; const r = el.getBoundingClientRect(); if (r.top <= 60 || r.bottom >= innerHeight - 90 || r.width <= 20) continue;
      for (let x = r.left + 4; x < r.right - 4; x += 12) { const y = r.top + r.height / 2; if (clear(x, y)) return { x, y }; } }
    return null; }); if (p) await A.page.touchscreen.tap(p.x, p.y); return !!p; };
  await ev(() => { window.__ironlog.state.settings.autoDone = true; });
  await A.page.locator(rs(1, 1)).scrollIntoViewIfNeeded(); await A.page.tap(rs(1, 1)); await A.page.waitForTimeout(80);
  await ev(() => document.activeElement.blur()); await A.page.waitForTimeout(150);
  let g = await row(1, 1);
  ok(g.done && g.r === g.last && g.last > 0, 'auto-mark on: keyboard Done on the grey reps logs them and ticks the set', g);
  await A.page.tap(rs(1, 2)); await A.page.waitForTimeout(80);
  await A.page.tap(`.sg input[data-f="w"][data-b="1"][data-s="2"]`); await A.page.waitForTimeout(150);
  ok(!(await row(1, 2)).done, 'moving from reps to the same row\'s load does not tick it');
  const tapped = await blank(); await A.page.waitForTimeout(150);
  ok(tapped && !(await row(1, 2)).done, 'leaving the load field does not tick it either (only reps confirm a set)');
  await A.page.tap(rs(1, 2)); await A.page.waitForTimeout(80);
  // What the tap reached and where focus went, so a failure here says why.
  await ev(() => { const d = e => e ? e.tagName.toLowerCase() + (e.className && typeof e.className === 'string' ? '.' + e.className.trim().split(/\s+/).join('.') : '') + (e.dataset && e.dataset.f ? `[${e.dataset.f}${e.dataset.b},${e.dataset.s}]` : '') : null; window.__tapLog = [['before', d(document.activeElement), document.hasFocus()]]; for (const t of ['pointerdown', 'touchstart', 'mousedown', 'focusout', 'focusin', 'click']) document.addEventListener(t, e => window.__tapLog.push([t, d(e.target), d(e.relatedTarget)]), true); window.__tapD = d; });
  await blank(); await A.page.waitForTimeout(150);
  const tapLog = await ev(() => [...window.__tapLog, ['after', window.__tapD(document.activeElement), document.hasFocus()]]);
  g = await row(1, 2);
  ok(g.done && g.r === g.last, 'a tap on blank space after the grey reps ticks the set', { ...g, tapLog });
  await A.page.tap(rs(1, 3)).catch(() => {}); await A.page.waitForTimeout(80);
  const has3 = await ev(() => !!document.querySelector('.sg input[data-f="r"][data-b="1"][data-s="3"]'));
  if (has3) {
    await A.page.tap('[data-act="sDone"][data-b="1"][data-s="3"]'); await A.page.waitForTimeout(250);
    g = await row(1, 3);
    ok(g.done && g.r === g.last, 'tapping the row\'s own checkmark from the reps field ticks it once, not on and off', g);
  }
  // A button tap does that button's job and leaves the set alone.
  await ev(() => { const L = window.__ironlog; L.state.draft.ex[2].sets.forEach(x => { x.done = false; x.r = null; }); L.render(); });
  await A.page.locator(rs(2, 0)).scrollIntoViewIfNeeded(); await A.page.tap(rs(2, 0)); await A.page.waitForTimeout(80);
  const n2 = await ev(() => window.__ironlog.state.draft.ex[2].sets.length);
  await A.page.tap('[data-act="sAdd"][data-b="2"]'); await A.page.waitForTimeout(200);
  ok(!(await row(2, 0)).done && (await ev(() => window.__ironlog.state.draft.ex[2].sets.length)) === n2 + 1, 'tapping + Set from an empty reps field adds a set and ticks nothing');
  await ev(() => { window.__ironlog.state.settings.autoDone = false; });
  await A.page.tap(rs(2, 0)); await A.page.waitForTimeout(80); await ev(() => document.activeElement.blur()); await A.page.waitForTimeout(150);
  ok(!(await row(2, 0)).done, 'auto-mark off: leaving the field never ticks');
  // Cardio inside a session: a filled entry goes with an Undo, an empty one quietly.
  await ev(() => { const L = window.__ironlog; L.state.draft.cardio = [{ id: 'c1', kind: 'walk', when: 'after', min: 12, hr: null, note: '' }, { id: 'c2', kind: 'walk', when: 'after', min: null, hr: null, note: '' }]; L.ui.folds['today:scardio'] = true; L.render(); document.querySelectorAll('#view details').forEach(d => d.open = true); });
  await ev(() => document.querySelector('[data-act="cDraftDel"][data-c="1"]').click()); await A.page.waitForTimeout(120);
  ok(await ev(() => window.__ironlog.state.draft.cardio.length === 1 && !document.querySelector('#toast button')), 'an empty cardio entry is removed without a prompt');
  await ev(() => document.querySelector('[data-act="cDraftDel"][data-c="0"]').click()); await A.page.waitForTimeout(120);
  ok(await ev(() => window.__ironlog.state.draft.cardio.length === 1 && window.__ironlog.ui.modal && window.__ironlog.ui.modal.kind === 'confirm' && /12\smin/.test(document.getElementById('modal').innerText)), 'a filled cardio entry asks first (r25)');
  await ev(() => document.querySelector('#modal [data-act="mOk"]').click()); await A.page.waitForTimeout(120);
  ok(await ev(() => window.__ironlog.state.draft.cardio.length === 0 && /removed/.test(document.getElementById('toast').innerText) && !!document.querySelector('#toast button')), 'confirmed, it is removed with an Undo');
  await ev(() => document.querySelector('#toast button').click()); await A.page.waitForTimeout(150);
  ok(await ev(() => { const c = window.__ironlog.state.draft.cardio; return c.length === 1 && c[0].min === 12; }), 'Undo brings the cardio entry back with its minutes');
  await ev(() => { window.__ironlog.state.draft.cardio = []; window.__ironlog.render(); });
  // A blank RIR is fine: the set still counts as hard (assumed).
  ok(await ev(() => { const L = window.__ironlog; const s = L.state.draft.ex[0].sets[1]; return s.rir == null && L.isHard(s, L.EX ? L.EX(L.state.draft.ex[0].exId) : undefined, L.state.draft); }), 'a set with RIR left blank still counts as a hard set');
  ok(A.errors.length === 0, 'no console errors', A.errors);
  await A.browser.close();

  // ---- Ready-made routines on the first run.
  const F = await open('index.html', { touch: true, w: 390, h: 844 });
  ev = (f, a) => F.page.evaluate(f, a);
  await F.page.waitForTimeout(400);
  // The installed build opens on the account page first; Not now leads to Set up, as for a real person.
  if (await ev(() => (document.getElementById('obPage') || {}).dataset.step === 'acct')) { await F.page.click('#obPage [data-act="obAcctLater"]'); await F.page.waitForTimeout(200); }
  await F.page.click('.welcome [data-act="obSample"]'); await F.page.waitForTimeout(200);
  const list = await ev(() => [...document.querySelectorAll('#modal .tpl')].map(b => b.innerText.replace(/\s+/g, ' ')));
  ok(list.length === 9 && /Full body, 3 days/.test(list[0]) && list.some(t => /Full body, 3 days, trained/.test(t)) && list.some(t => /Full body, 2 days/.test(t)) && list.some(t => /Strength, 5 x 5/.test(t)) && list.every(t => /(~\d+\smin|\d+ to \d+\smin)/.test(t)), 'first run: nine ready-made routines (r30 adds 2 days and 5 x 5, r45 the trained 3 days), each with days and minutes (a range since r28)', list.map(t => t.slice(0, 60)));
  await F.page.click('#modal [data-act="tplPick"][data-k="ul4"]'); await F.page.click('#modal [data-act="whenAny"]'); await F.page.waitForTimeout(250);
  const r = await ev(() => { const s = window.__ironlog.state; const R = s.routines.find(x => x.id === s.activeRoutineId); return { name: R.name, n: s.routines.length, days: R.days.map(d => d.name), onb: s.settings.onboarded, tab: window.__ironlog.ui.tab, hero: (document.querySelector('.hero h2') || {}).textContent }; });
  ok(r.name === 'Upper / lower, 4 days' && r.n === 1 && r.onb && r.tab === 'today' && /UPPER A/i.test(r.hero), 'picking one makes it the only, active routine and Today is ready', r);
  // In Plan: add another; the same one twice is not duplicated.
  await ev(() => { const L = window.__ironlog; L.ui.tab = 'program'; L.ui.planView = 'routine'; L.ui.folds['program:routine'] = true; L.render(); document.querySelectorAll('#view details').forEach(d => d.open = true); });
  await ev(() => document.querySelector('[data-act="rTemplate"]').click()); await F.page.waitForTimeout(150);
  await F.page.click('#modal [data-act="tplPick"][data-k="ppl6"]'); await F.page.click('#modal [data-act="whenAny"]'); await F.page.waitForTimeout(200);
  ok(await ev(() => { const s = window.__ironlog.state; return s.routines.length === 2 && s.routines[s.routines.length - 1].name === 'Push / pull / legs, 6 days' && s.routines.find(x => x.id === s.activeRoutineId).name === 'Upper / lower, 4 days'; }), 'Plan: a template is added without replacing the active routine');
  await ev(() => document.querySelector('[data-act="rTemplate"]').click()); await F.page.waitForTimeout(150);
  await F.page.click('#modal [data-act="tplPick"][data-k="ppl6"]'); await F.page.click('#modal [data-act="whenAny"]'); await F.page.waitForTimeout(200);
  ok(await ev(() => window.__ironlog.state.routines.length === 2) && /already have this routine/.test(await ev(() => document.getElementById('toast').innerText)), 'the same template twice opens the existing one instead');
  // Every template uses only library exercises and, apart from the two lighter ones, meets the default weekly targets.
  const chk = await ev(() => { const L = window.__ironlog; const ids = new Set(L.state.exercises.map(e => e.id)); const b = L.state.settings.bands; const minor = ['serratus', 'rotatorCuff', 'neck', 'tibialis', 'forearms', 'abductors', 'adductors', 'obliques', 'lowerBack', 'traps'];
    return L.TEMPLATES.filter(t => !t.hidden).map(t => { const r = L.routineFromTemplate(t.key); const miss = []; for (const d of r.days) for (const it of d.items) if (!ids.has(it.exId)) miss.push(it.exId); const ps = L.plannedSets(r); const low = Object.keys(ps).filter(m => !minor.includes(m) && ps[m] < b[m][0]); return { k: t.key, miss, low }; }); });
  ok(chk.every(c => !c.miss.length), 'every template exercise exists in the library', chk.filter(c => c.miss.length));
  // r45: the trained 3-day full body (full3t) is lighter by design too: the defaults take about 4 days of an hour.
  ok(chk.filter(c => !['full3', 'full3t', 'full2', 'str5', 'db3'].includes(c.k)).every(c => !c.low.length), 'upper/lower, PPL, split and high volume meet the default weekly targets (the beginner, 3-day trained, 2-day, strength and dumbbell ones are lighter by design)', chk);
  const capHit = await ev(() => { const L = window.__ironlog; const out = []; for (const t of L.TEMPLATES.filter(t => !t.hidden)) { const r = L.routineFromTemplate(t.key); for (const d of r.days) { if (d.rest) continue; const ms = L.sessionMuscleSets(d); const o = Object.entries(ms).filter(([, v]) => v > 11); if (o.length) out.push(t.key + ' ' + d.name); } } return out; });
  ok(!capHit.length, 'no ready-made day passes 11 sets for one muscle, the high-volume one included since r30', capHit);
  // r28: said in plain words instead of the 11-set figure.
  // 2.78.2 (V: "trim the paragraphs"): the name says the volume and the line under it who it suits and how often it trains.
  ok(await ev(() => { const t = window.__ironlog.TEMPLATES.find(t => t.key === 'onemuscle'); return /high volume/.test(t.name) && /Experienced/.test(t.who) && /6 days a week/.test(t.who); }), 'the high-volume template says it is for experienced lifters, 6 days a week, its name saying the volume');
  // A new routine has no history: the load typed on set 1 shows in grey on the empty rows below.
  await ev(() => { const L = window.__ironlog; L.ui.tab = 'today'; L.render(); localStorage.setItem('ironlog.v1.tipWake', '1'); (document.getElementById('page')||document.documentElement).scrollTo(0, 0); });
  await F.page.click('.hero [data-act="startSession"]:not([data-light])'); await F.page.waitForTimeout(200);
  const W = (s) => `.sg input[data-f="w"][data-b="0"][data-s="${s}"]`;
  const loads = () => ev(() => [...document.querySelectorAll('.sg input[data-f="w"][data-b="0"]')].map(i => i.value || i.placeholder));
  ok((await loads()).every(v => v === ''), 'no history: the load fields start empty');
  await F.page.fill(W(0), '10'); await F.page.dispatchEvent(W(0), 'change'); await F.page.waitForTimeout(80);
  // 10 on a barbell lift is under its 45 lb bar, a load the tick asks about, so it stays in its own row until fixed or logged (NEW-263).
  ok((await loads()).join() === '10,,,', 'a load under the bar typed on set 1 stays in its own row: the tick would ask about it', await loads());
  await F.page.fill(W(0), '100'); await F.page.dispatchEvent(W(0), 'change'); await F.page.waitForTimeout(80);
  ok((await loads()).every(v => v === '100'), 'corrected to 100, set 1 shows on the empty rows below', await loads());
  await F.page.fill(W(2), '95'); await F.page.dispatchEvent(W(2), 'change'); await F.page.waitForTimeout(80);
  await F.page.fill(W(1), '8'); await F.page.dispatchEvent(W(1), 'change'); await F.page.fill(W(1), '8'); await F.page.waitForTimeout(40);
  await F.page.fill(`.sg input[data-f="r"][data-b="0"][data-s="1"]`, '8'); await F.page.dispatchEvent(`.sg input[data-f="r"][data-b="0"][data-s="1"]`, 'change');
  // 8 is under the empty bar of the day's first lift, a barbell lift, so since r60 its tick (auto-mark, as the reps are left) asks first (353): the lifter means it, Log it.
  await F.page.waitForTimeout(80);
  if (await F.page.$('#modal [data-act="mOk"]')) { await F.page.click('#modal [data-act="mOk"]'); await F.page.waitForTimeout(120); }
  await F.page.click('[data-act="sDone"][data-b="0"][data-s="1"]'); await F.page.waitForTimeout(120);
  await F.page.fill(W(0), '105'); await F.page.dispatchEvent(W(0), 'change'); await F.page.waitForTimeout(80);
  const L3 = await loads();
  /* The last row takes what it shows in grey: the nearest load above that a tick takes with no question. 95, typed after
     the 8 logged, is more than three times it, so the tick would ask about it, and the row follows the 8 (NEW-263). */
  ok(L3.join() === '105,8,95,8', 'a row the lifter changed or a done row is never overwritten, and the last row follows the nearest load above a tick takes with no question', L3);
  ok(await ev(() => { const L = window.__ironlog; return L.state.draft.ex[0].sets.every((x, i) => document.querySelector(`.sg input[data-f="w"][data-b="0"][data-s="${i}"]`).value === (x.w == null ? '' : L.fmtW(x.w))); }), 'what the fields show is what is stored');
  ok(F.errors.length === 0, 'no console errors on first run', F.errors);
  await F.browser.close();
  console.log(fails.length ? `FAILURES ${fails.length}` : 'ALL PASS');
  process.exit(fails.length ? 1 : 0);
})().catch(e => { console.log('FAIL crashed', e && e.stack || e); process.exit(1); });
