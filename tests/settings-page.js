// Settings (3.0), as a lifter uses it: a search, the account and seven pages, each setting changed where it stands.
//   1  The tab: the pages in their order, the search by a setting's name, the name it had before, and what it opens.
//   2  Every setting on "You", "Workout" and "Look": tapped, it is kept, and reads the same after the app is opened again.
//   3  Your Gym: the plates, one of the lifter's own, the dumbbells once their fields make a rack, a kettlebell list.
//   4  Weekly Set Targets: the plan's in gray, the lifter's own typed, and back again.
//   5  Your Data, Help and More: what each row opens; diagnostics behind a tap; the tips shown again.
//   6  The sections a tab shows: hidden, shown, back to how a new install starts, each with Undo.
//   7  The smallest phone, with everything on: nothing sideways, every target 44 px, Back returns to the row left.
//   8  Every setting the log keeps (docs/INVENTORY.md) has its place: a row on a page, or another screen, named here.
// SET_ONLY=1,3 runs some sections.
const { open } = require('./h');
const fails = [];
const ok = (c, m, x) => { if (!c) { fails.push(m); console.log('FAIL', m, x !== undefined ? JSON.stringify(x).slice(0, 900) : ''); } else console.log('ok  ', m); return !!c; };
const FILE = process.argv[2] || 'index.html';
const ONLY = process.env.SET_ONLY ? process.env.SET_ONLY.split(',') : null;
const run = n => !ONLY || ONLY.includes(String(n));
const wait = ms => new Promise(r => setTimeout(r, ms));
const PAGES = ['You', 'Your Gym', 'Workout', 'Look', 'Your Data', 'Help', 'More'];
const KEYS = ['you', 'gym', 'workout', 'look', 'data', 'help', 'more'];

(async () => {
  const P = await open(FILE, { w: 390, h: 844, touch: true, clock: '2026-12-16T10:00:00' });
  const page = P.page;
  page.setDefaultTimeout(6000);
  const ev = (f, a) => page.evaluate(f, a);
  const text = sel => ev(s => { const e = document.querySelector(s); return e ? e.innerText.replace(/\s+/g, ' ').trim() : null; }, sel);
  const texts = sel => ev(s => [...document.querySelectorAll(s)].map(e => e.innerText.replace(/\s+/g, ' ').trim()), sel);
  const tap = async (sel, ms = 120) => { await page.locator(sel).first().click(); await wait(ms); };
  const type = async (sel, v) => { await page.fill(sel, v); await page.locator(sel).blur(); await wait(120); };
  const set = () => ev(() => JSON.parse(JSON.stringify(window.__ironlog.state.settings)));
  const tab = async () => { await ev(() => { const L = window.__ironlog; L.ui.pages = []; L.ui.setQ = ''; L.ui.tab = 'settings'; L.render(); }); await wait(80); };
  const go = async g => { await tab(); await tap(`#setTab [data-act="setOpen"][data-g="${g}"]`); };
  const undo = async () => { await tap('#toast [data-act="undo"]'); };
  await ev(() => {
    const L = window.__ironlog, st = L.state;
    const it = exId => ({ uid: 'u' + exId, exId, sets: 4, repMin: 8, repMax: 10, rir: 2, rest: 120, ss: null });
    Object.assign(st, { routines: [{ id: 'R', name: 'Two Days', schedule: 'weekly', days: [0, 1, 2, 3, 4, 5, 6].map(i => ({ id: 'd' + i, name: i % 3 ? 'Rest' : 'Full', rest: !!(i % 3), items: i % 3 ? [] : ['bench', 'backSquat', 'latPulldown'].map(it) })) }], activeRoutineId: 'R' });
    Object.assign(st.settings, { onboarded: true, unit: 'lb' });
    L.state = L.normalize(st); L.invalidate(); L.saveNow(); L.render();
  });
  // Each part starts from the log as it is here, so none reads what another left.
  const START = await ev(() => JSON.stringify(window.__ironlog.state));
  const fresh = () => ev(s => { const L = window.__ironlog; L.state = L.normalize(JSON.parse(s)); Object.assign(L.ui, { pages: [], modal: null, setQ: '', folds: {} }); document.getElementById('modal').hidden = true; L.invalidate(); L.saveNow(); L.render(); }, START);

  if (run(1)) {
    await fresh();
    await tap('#tabs button[data-tab="settings"]');
    ok((await texts('#setTab [data-act="setOpen"]:not(#syncInfo) .a>b')).join('|') === PAGES.join('|'), 'the seven pages, in their order', await texts('#setTab .a>b'));
    await page.fill('[data-setq]', 'timer'); await wait(80);
    ok((await texts('#setTab .nav')).join('|') === 'Rest Timer Workout|Compact Timer Workout', 'a search names the settings and the page each is on', await texts('#setTab .nav'));
    await page.fill('[data-setq]', 'rpe'); await wait(80);
    ok((await texts('#setTab .nav')).includes('Reps in Reserve Workout'), 'a setting is found by the name it had before');
    // The words a lifter would type, not only the row's name: what it offers, and what other apps call it.
    for (const [q, row] of [['kg', 'Units'], ['pounds', 'Units'], ['dark', 'Theme'], ['vibrate', 'Sound and Vibration'], ['beep', 'Sound and Vibration'], ['password', 'Account'], ['hevy', 'Import Workouts'], ['bug', 'Report a Problem'], ['backup', 'Back Up to a File'], ['plates', 'Plates on Hand']]) {
      await page.fill('[data-setq]', q); await wait(60);
      const got = await texts('#setTab .nav .a>b');
      ok(got.includes(row), `"${q}" finds "${row}"`, got);
    }
    // No page is wider than the phone, at 390 and at 320: a hidden file box once made Your Data slide sideways.
    for (const w of [320, 390]) {
      await page.setViewportSize({ width: w, height: 844 });
      const wide = [];
      for (const g of KEYS) { await go(g); const sw = await ev(() => document.documentElement.scrollWidth); if (sw > w) wide.push([g, sw]); }
      ok(!wide.length, `at ${w} px no Settings page is wider than the phone`, wide);
    }
    await go('data'); await page.reload(); await page.waitForFunction(() => window.__ironlog && document.querySelector('#tabs button[data-tab="settings"]')); await wait(300);
    await tap('#tabs button[data-tab="today"]'); await tap('#tabs button[data-tab="settings"]');
    ok(await ev(() => window.__ironlog.ui.tab === 'settings'), 'opened again on Your Data, the tabs still take a tap');
    await tab();
    await page.fill('[data-setq]', 'zzz'); await wait(80);
    ok((await text('#setNone')) === 'No setting by that name.', 'a word on no page says so');
    await page.fill('[data-setq]', 'show targets in history'); await wait(80);
    await tap('#setTab .nav');
    const at = await ev(() => { const e = document.querySelector('#set-askedShow'), r = e.getBoundingClientRect(); return { here: e.classList.contains('here'), seen: r.top > 60 && r.bottom < innerHeight - 60 }; });
    ok((await text('#view h2')) === 'WORKOUT' || /workout/i.test(await text('#view h2')), 'what it finds opens its page', await text('#view h2'));
    ok(at.here && at.seen, 'with the setting in view and marked', at);
    await tap('.bk');
    ok((await ev(() => document.querySelector('[data-setq]').value)) === 'show targets in history', 'Back returns to the search as it was left');
  }

  if (run(2)) {
    await fresh();
    const missed = [];
    for (const g of ['you', 'workout', 'look']) {
      // Reps in reserve on, so the settings it brings are on the page too; and the timer on, so its switches are.
      await ev(() => { const s = window.__ironlog.state.settings; s.rirMode = 'on'; s.timerMode = 'auto'; delete s.style; delete s.push; });
      await go(g);
      const names = await ev(() => [...document.querySelectorAll('#setPage [data-act="setTo"], #setPage select[data-set]')].map(b => b.dataset.s || b.dataset.set).filter((x, i, a) => a.indexOf(x) === i));
      for (const k of names) {
        const kinds = await ev(k => ({ sw: !!document.querySelector(`#setPage .swt[data-s="${k}"]`), sel: !!document.querySelector(`#setPage select[data-set="${k}"]`), n: document.querySelectorAll(`#setPage [data-act="setTo"][data-s="${k}"]`).length }), k);
        const shown = () => ev(k => { const w = document.querySelector(`#setPage .swt[data-s="${k}"]`), s = document.querySelector(`#setPage select[data-set="${k}"]`); return w ? w.getAttribute('aria-checked') : s ? s.value : [...document.querySelectorAll(`#setPage [data-act="setTo"][data-s="${k}"]`)].filter(b => b.getAttribute('aria-pressed') === 'true').map(b => b.dataset.v || '').join(); }, k);
        const before = await shown();
        if (kinds.sw) await tap(`#setPage .swt[data-s="${k}"]`, 60);
        else if (kinds.sel) { const v = await ev(k => [...document.querySelector(`#setPage select[data-set="${k}"]`).options].map(o => o.value).pop(), k); await page.selectOption(`#setPage select[data-set="${k}"]`, v); await wait(60); }
        else { const v = await ev(([k, b]) => [...document.querySelectorAll(`#setPage [data-act="setTo"][data-s="${k}"]`)].map(x => x.dataset.v || '').find(x => x && x !== b), [k, before]); await tap(`#setPage [data-act="setTo"][data-s="${k}"][data-v="${v}"]`, 60); }
        const after = await shown();
        // As the log's own reader gives it back, which is what the next opening shows.
        const kept = await ev(() => { const L = window.__ironlog; L.saveNow(); L.state = L.normalize(L.state); L.invalidate(); L.render(); return true; }) && await shown();
        if (after === before || kept !== after) missed.push([k, before, after, kept]);
        // A style brings its own color, so the accent goes with it: back to Standard for the settings after it.
        if (k === 'style') await ev(() => { const L = window.__ironlog; delete L.state.settings.style; L.render(); });
        if (k === 'rirMode' || k === 'timerMode' || k === 'push') await ev(() => { const L = window.__ironlog, s = L.state.settings; s.rirMode = 'on'; s.timerMode = 'auto'; delete s.push; L.render(); });
      }
      ok(names.length > (g === 'look' ? 2 : 4), `"${g}" has its settings to tap`, names);
    }
    ok(!missed.length, 'every setting tapped is kept as it shows, also once the log is read again', missed);
    await go('you');
    await type('#setPage [data-set="timeBudget"]', '75');
    await type('#setPage [data-bind="height"]', "5'11");
    const s = await set();
    ok(s.timeBudget === 75 && Math.abs(s.heightCm - 180.34) < 0.1, 'minutes and height typed are kept', [s.timeBudget, s.heightCm]);
    await type('#setPage [data-set="timeBudget"]', '');
    ok((await set()).timeBudget == null, 'emptied, there is no budget');
    await tap('#setPage [data-act="prio"][data-m="quads"]');
    ok((await set()).priorities.join() === 'quads', 'a priority muscle takes one tap');
    await tap('#setPage [data-act="prioAll"]');
    ok((await texts('#setPage [data-act="prio"]')).length === 23, '"All 23" shows every muscle');
  }

  if (run(3)) {
    await fresh();
    await ev(() => { const L = window.__ironlog; delete L.state.settings.gym; L.state.settings.unit = 'lb'; L.invalidate(); L.render(); });
    await go('gym');
    const on = () => ev(() => [...document.querySelectorAll('#setPage [data-act="gymPlate"]')].filter(b => b.getAttribute('aria-pressed') === 'true').map(b => b.innerText.trim()).join());
    ok((await on()) === '45,35,25,10,5,2.5', 'the usual plates are on', await on());
    await tap('#setPage [data-act="gymPlate"]:has-text("35")');
    ok((await on()) === '45,25,10,5,2.5' && (await set()).gym.plates.join() === '45,25,10,5,2.5', 'a tap takes one off', await on());
    await page.fill('#setPage .addone input', '55'); await tap('#setPage .addone button');
    ok((await on()).split(',')[0] === '55', "a plate of the gym's own is added", await on());
    const db = i => `#setPage #set-dumbbells input >> nth=${i}`;
    const hasDb = await ev(() => !!document.querySelector('#set-dumbbells'));
    const row = hasDb ? '#set-dumbbells' : await ev(() => '#' + [...document.querySelectorAll('#setPage .set')].find(x => /^Dumbbells/.test(x.innerText)).id);
    const cell = i => page.locator(`${row} input`).nth(i);
    await cell(0).fill('10'); await cell(0).blur(); await wait(80);
    ok(!(await set()).gym.db, 'one field of a rack typed saves no rack');
    await cell(1).fill('100'); await cell(1).blur(); await wait(80);
    await cell(2).fill('10'); await cell(2).blur(); await wait(80);
    const g = (await set()).gym;
    ok(g.db && g.db.lo === 10 && g.db.hi === 100 && g.db.st === 10, 'from, to and step make one', g.db);
    ok(await ev(() => { const L = window.__ironlog; return L.state.settings.unit === 'lb'; }), 'the unit on screen stays');
    void db;
  }

  if (run(4)) {
    await fresh();
    await ev(() => { const L = window.__ironlog; L.state.settings.priorities = []; L.state.settings.ownTargets = []; delete L.state.settings.profile; L.state = L.normalize(L.state); L.invalidate(); L.render(); });
    await go('you');
    await tap('#setPage [data-act="bandsGo"]');
    const box = (m, i) => `#setPage [data-band="${m}"][data-bi="${i}"]`;
    const ph = await ev(s => { const e = document.querySelector(s); return [e.value, e.placeholder]; }, box('chest', 0));
    ok(ph[0] === '' && +ph[1] > 0, "a muscle's target is the plan's, in gray", ph);
    await type(box('chest', 0), '12');
    const st = await set();
    ok(st.ownTargets.join() === 'chest' && st.bands.chest[0] === 12 && st.bands.chest[1] >= 12, "a number typed is the lifter's own", [st.ownTargets, st.bands.chest]);
    ok(/Follow My Plan/.test(await text('#set-chest')), 'and its row has the way back', await text('#set-chest'));
    await tap('#set-chest [data-act="tgtOff"]');
    ok(!((await set()).ownTargets || []).length && (await ev(s => document.querySelector(s).value, box('chest', 0))) === '', '"Follow My Plan" gives it back to the plan');
    const few = (await texts('#setPage .set')).length;
    await tap('#setPage [data-act="prioAll"]');
    ok((await texts('#setPage .set')).length === 23 && few < 23, '"More Muscles" shows every muscle', few);
    await tap('.bk');
    ok(/you/i.test(await text('#view h2')), 'Back goes to the page it was opened from');
  }

  if (run(5)) {
    await fresh();
    await ev(() => { for (const k of Object.keys(localStorage)) if (/grayTip|rirTip|rirBlank/.test(k)) localStorage.removeItem(k); });
    await go('help');
    await tap('#setPage [data-act="guideOpen"][data-g="words"]');
    ok(await ev(() => { const e = document.querySelector('#modal .gsec[data-g="words"]'), r = e.getBoundingClientRect(); return e.open && r.top < innerHeight / 2; }), '"What the Words Mean" opens the Guide there, in view');
    await tap('#modal [data-act="mClose"]');
    ok(!(await texts('#setPage .nav')).some(x => /^Show Tips Again/.test(x)), 'no tips to show again before one was shown');
    await ev(() => { localStorage.setItem('ironlog.v1.grayTip', '1'); });
    await go('help');
    await tap('#setPage [data-act="tipsAgain"]');
    ok(await ev(() => !localStorage.getItem('ironlog.v1.grayTip')), '"Show Tips Again" clears the tips shown once');
    await go('more');
    ok(!(await ev(() => document.querySelector('#diag').open)) && !/Build r/.test(await text('#setPage')), 'diagnostics are behind a tap');
    await tap('#diag summary');
    ok(/Build [\d.]+-r\d+/.test(await text('#diag')) && await ev(() => !!document.querySelector('#diag [data-act="diagCopy"]')), 'opened, they say the build and can be copied');
    await tap('#setPage [data-g="new"]');
    ok(await ev(() => document.querySelector('#modal .gsec[data-g="new"]').open), '"What\'s New" says what this version changed');
    await tap('#modal [data-act="mClose"]');
    await tap('#setPage [data-act="resetAll"]');
    ok(/Erase everything\?/.test(await text('#modal')), 'erasing asks first');
    await tap('#modal [data-act="mCancel"]');
    await go('data');
    const acts = await ev(() => [...document.querySelectorAll('#setPage [data-act]')].map(b => b.dataset.act));
    ok(!['export', 'showBackup', 'pasteImport', 'impOpen', 'exportCsv', 'trashOpen'].filter(a => !acts.includes(a)).length && await ev(() => !!document.querySelector('#setPage input[type=file]')), 'the backup, its text, the way back, an import and a spreadsheet are there', acts);
  }

  if (run(6)) {
    await fresh();
    await go('look');
    await tap('#setPage [data-act="secEdit"][data-v="history"]');
    ok(await ev(() => !document.querySelector('#secList .sgrip')), "History's sections only hide: no grips");
    await tap('#view .sct .swt >> nth=0');
    ok((await set()).hidden.some(k => k.startsWith('history:')), 'switched off, a section is hidden');
    await tap('[data-act="pageUp"]');
    await tap('#setPage [data-act="layoutAll"]');
    ok(!(await set()).hidden.length, '"Show Everything" shows it');
    await undo();
    ok((await set()).hidden.some(k => k.startsWith('history:')), 'and Undo hides it again');
    await go('look');
    await tap('#setPage [data-act="secEdit"][data-v="today"]');
    ok(await ev(() => document.querySelectorAll('#secList .sgrip').length > 3), "Today's sections can be moved");
  }

  if (run(7)) {
    await fresh();
    await page.setViewportSize({ width: 320, height: 640 });
    await ev(() => { const L = window.__ironlog; L.state.settings.rirMode = 'cal'; L.state.settings.hidden = []; L.render(); });
    const small = [], wide = [];
    for (const g of [...KEYS, 'targets']) {
      if (g === 'targets') { await go('you'); await tap('#setPage [data-act="bandsGo"]'); } else await go(g);
      const r = await ev(() => ({ wide: document.documentElement.scrollWidth - innerWidth, out: [...document.querySelectorAll('#view button, #view input, #view select, #view .set')].filter(e => { const q = e.getBoundingClientRect(); return q.width && (q.right > innerWidth + 1 || q.left < -1); }).map(e => e.outerHTML.slice(0, 80)), small: [...document.querySelectorAll('#setPage button, #setPage select, #setPage input:not(.vh), #setPage a, #setPage summary')].filter(e => { const q = e.getBoundingClientRect(), b = getComputedStyle(e, '::before'); return q.width && Math.max(q.height, b.position === 'absolute' ? parseFloat(b.height) || 0 : 0) < 43.5; }).map(e => e.outerHTML.slice(0, 90)) }));
      if (r.wide > 0 || r.out.length) wide.push([g, r.wide, r.out[0]]);
      if (r.small.length) small.push([g, r.small[0]]);
    }
    ok(!wide.length, 'no page goes sideways on the smallest phone', wide);
    ok(!small.length, 'every target is 44 px high', small);
    await go('you');
    await ev(() => document.querySelector('#setPage [data-act="bandsGo"]').scrollIntoView({ block: 'center' })); await wait(60);
    const y = await ev(() => scrollY);
    await tap('#setPage [data-act="bandsGo"]'); await tap('.bk', 250);
    ok(Math.abs((await ev(() => scrollY)) - y) < 3, 'Back returns to the place left', [y, await ev(() => scrollY)]);
  }

if (run(8)) {
    // Its page and its row there; or the screen it is chosen on, or why there is nothing to choose.
    const ROW = { bands: 'you bands', bwEvery: 'you bwEvery', bwGoalPct: 'you bwGoalPct', heightCm: 'you height', priorities: 'you priority', profile: 'you goal', push: 'you push', timeBudget: 'you timeBudget', weekFrom: 'you weekFrom', ownTargets: 'you bands',
      barKg: 'gym barKg', barU: 'gym barKg', gym: 'gym plates', smallPlates: 'gym plates', unit: 'gym unit', askedShow: 'workout askedShow', autoAdj: 'workout autoAdj', autoDone: 'workout autoDone', fillFrom: 'workout fillFrom', rirAsk: 'workout rirAsk', rirHalf: 'workout rirHalf', rirMode: 'workout rirMode', rirScale: 'workout rirScale',
      timerCompact: 'workout timerCompact', timerMode: 'workout timerMode', timerSound: 'workout timerSound', todayStart: 'workout todayStart', wakeLock: 'workout wakeLock', accent: 'look accent', style: 'look style', theme: 'look theme', hidden: 'look sections-today', secOrder: 'look sections-today', lastExport: 'data export' };
    const ELSE = { blockWeeks: 'Stats, This Block vs Last', bwUnit: "the weigh-in's own lb or kg", calSnooze: "a set to failure's Not Now", dashFolded: 'a section folded', homeFolded: 'a section folded', folds: 'a section folded', lay: 'a section moved or hidden', loadFill: 'gone, kept for older builds', onboarded: 'the first page is behind', removedLib: "Plan's exercise list", tidyV: "the app's own", userName: 'gone, kept for older builds' };
    const keys = [...require('fs').readFileSync(require('path').join(__dirname, '..', 'docs', 'INVENTORY.md'), 'utf8').matchAll(/`setting:(\w+)`/g)].map(m => m[1]);
    ok(keys.length > 40 && !keys.filter(k => !(k in ROW) === !(k in ELSE)).length && ![...Object.keys(ROW), ...Object.keys(ELSE)].filter(k => !keys.includes(k)).length, 'every setting the log keeps has one place named here, and none that is gone', keys.filter(k => !(k in ROW) === !(k in ELSE)));
    await fresh(); await ev(() => { window.__ironlog.state.settings.rirMode = 'on'; window.__ironlog.render(); });
    const lost = []; for (const k in ROW) { const [g, id] = ROW[k].split(' '); await go(g); if (!await page.$(`#setPage #set-${id}`)) lost.push(k); }
    ok(!lost.length, 'and its row is on that page', lost);
  }
    ok(!P.errors.length, 'no errors', P.errors);
  await P.browser.close();
  console.log(fails.length ? `${fails.length} FAILED` : 'ALL PASS');
  process.exit(fails.length ? 1 : 0);
})().catch(e => { console.log('FAIL suite stopped', e.message.slice(0, 600)); process.exit(1); });
