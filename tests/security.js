// Security (r44, V: "make sure the code does not have security flaws, prove it").
// Everything a person can type is put through every screen and sheet as
// markup that would run if it were ever written into the page unescaped:
// names, notes, a routine, its days, a custom exercise, an injury, the
// session in progress, and an import of pasted notes. The suite fails if any
// of it runs, becomes an element, adds an event attribute, or turns into a
// link anywhere but https, mailto or the app itself. It runs on the source
// file and on the standalone build (whose Content Security Policy is a second
// wall; this proves the first one). Since 2.92 a machine's name and setup and
// the toasts that say a lift's name are scanned too, and every picture the app
// keeps (a note's and the profile photo) is shown to hold none of what its file
// hid: a location, a comment, or bytes after the picture's end.
const { open, SOURCE } = require('./h'); const { engine } = require('./h');
const fails = []; const ok = (c, m, x) => { if (!c) { fails.push(m); console.log('FAIL', m, x === undefined ? '' : JSON.stringify(x).slice(0, 400)); } else console.log('ok  ', m); };
const CLOCK = '2026-10-13T10:00:00';
const wait = ms => new Promise(r => setTimeout(r, ms));
// Each payload names itself, so a hit says which one got through.
const P = ['<img src=x id=pwn1 onerror=__xss=1>', '<b class=pwnb>b</b>', '"><svg id=pwn2 onload=window.__xss=2>', "'><a id=pwn3 href=javascript:window.__xss=3>x</a>", '</textarea><script id=pwn4>window.__xss=4</script>', '${window.__xss=5}'];
const ALL = P.join(' ');

(async () => {
  const browser = await engine.launch();
  const S = await open('index.html', { browser, clock: CLOCK });
  await S.page.evaluate(p => {
    const L = window.__ironlog; const all = p.join(' '); L.state.settings.onboarded = true; L.makeDemo();
    const s = L.state; s.settings.userName = p[0];
    s.exercises.push({ id: 'xsx', name: p[1], primary: 'chest', secondary: ['triceps'], equip: 'other', bw: false, rare: false, perSide: false, note: all, custom: true });
    const R = L.activeRoutine(); R.name = p[2]; R.days.forEach((d, i) => { if (!d.rest) d.name = p[i % p.length]; });
    const day = R.days.find(d => !d.rest); day.items.unshift({ uid: 'xi1', exId: 'xsx', sets: 3, repMin: 8, repMax: 12, rir: 1, rest: 90, inc: 2.26796185 });
    const ss = s.sessions.filter(x => !x.free).slice(-3);
    for (const x of ss) { x.notes = all; x.dayName = p[3]; x.ex.unshift({ exId: 'xsx', note: all, rr: [8, 12], sets: [{ w: 50, r: 10, rir: 2 }, { w: 50, r: 9, rir: 1 }] }); }
    s.injuries = [{ id: 'xj', m: 'chest', note: all, date: '2026-10-01' }];
    s.cardio.push({ id: 'xc', date: '2026-10-12', kind: 'other', min: 20, note: all });
    s.bodyweights.push({ id: 'xb', date: '2026-10-12', kg: 80, note: all });
    L.state = L.normalize(JSON.parse(JSON.stringify(s))); L.invalidate(); L.saveNow();
  }, P);
  const state = JSON.parse(await S.page.evaluate(() => __stored()));
  await S.ctx.close();
  ok(JSON.stringify(state).includes('pwn1') && state.settings.userName === P[0], 'the hostile text is stored as typed (nothing to find if it were dropped)');

  for (const file of ['index.html']) {
    const B = await open(file, { browser, clock: CLOCK, state });
    const ev = (f, a) => B.page.evaluate(f, a);
    // Everything wrong on the page now, as a list: an element or attribute from a payload, a link off the app, the flag set.
    const scan = where => ev(w => {
      const out = [];
      if (window.__xss !== undefined) out.push(`${w}: payload ${window.__xss} ran`);
      for (const id of ['pwn1', 'pwn2', 'pwn3', 'pwn4']) if (document.getElementById(id)) out.push(`${w}: element ${id}`);
      if (document.querySelector('.pwnb')) out.push(`${w}: element from <b class=pwnb>`);
      for (const el of document.querySelectorAll('*')) {
        for (const a of el.attributes) {
          if (/^on/i.test(a.name)) out.push(`${w}: ${el.tagName.toLowerCase()} ${a.name}`);
          // Any URL-bearing attribute, on any element (an svg <a> too), never javascript: (the r44 review).
          if (/^(href|src|action|formaction|xlink:href|data|srcdoc)$/i.test(a.name) && /^\s*javascript:/i.test(a.value)) out.push(`${w}: ${a.name} ${a.value.slice(0, 40)}`);
          if (/^srcdoc$/i.test(a.name)) out.push(`${w}: srcdoc`);
        }
        if (el.tagName.toLowerCase() === 'a' && el.hasAttribute('href')) { const h = el.getAttribute('href'); if (!/^(https:|mailto:|#|LICENSES\.txt$|\.\/|\/)/i.test(h) && h !== '') out.push(`${w}: link ${h.slice(0, 60)}`); }
        if (el.tagName === 'SCRIPT' && el.closest('#view,#modal,#toast')) out.push(`${w}: script in the page`);
      }
      // Anything added or changed since the last scan, caught as it happened (a timer, a chart mounted later).
      for (const x of (window.__mut || []).splice(0)) out.push(`${w}: ${x}`);
      return out;
    }, where);
    // A watcher for the whole run: any element or attribute from a payload, whenever it appears.
    await ev(() => { window.__mut = []; new MutationObserver(ms => { for (const m of ms) { const els = m.type === 'attributes' ? [m.target] : [...m.addedNodes].filter(n => n.nodeType === 1).flatMap(n => [n, ...n.querySelectorAll('*')]);
      for (const el of els) { if (/^pwn/.test(el.id || '') || (el.classList && el.classList.contains('pwnb'))) window.__mut.push(`added ${el.tagName.toLowerCase()} ${el.id || el.className}`); for (const a of el.attributes || []) if (/^on/i.test(a.name)) window.__mut.push(`added ${a.name}`); } } }).observe(document.documentElement, { subtree: true, childList: true, attributes: true }); });
    const bad = [];
    // The detector itself works: a planted element, attribute and link are each caught.
    await ev(() => document.getElementById('view').insertAdjacentHTML('beforeend', '<span id="pwn1" onpwn="1"></span><a id="plant" href="javascript:void 0">x</a>'));
    const caught = await scan('planted');
    await ev(() => { document.getElementById('pwn1').remove(); document.getElementById('plant').remove(); });
    await ev(() => document.getElementById('view').insertAdjacentHTML('beforeend', '<b class="pwnb">b</b><svg id="plant2"><a href="javascript:void 0"><text>x</text></a></svg>'));
    const caught2 = await scan('planted again');
    await ev(() => { document.querySelector('.pwnb').remove(); document.getElementById('plant2').remove(); window.__mut.length = 0; });
    ok(caught.some(x => /element pwn1/.test(x)) && caught.some(x => /onpwn/.test(x)) && caught.some(x => /link javascript/.test(x)) && caught.some(x => /added span pwn1/.test(x)) && caught2.some(x => /pwnb/.test(x)) && caught2.some(x => /href javascript/.test(x)), 'the scan catches a planted element, event attribute, javascript link, an element with no id, an svg link, and the watcher sees them added', [caught, caught2]);
    const notOpen = [];
    const openAll = () => ev(() => { document.querySelectorAll('details').forEach(d => d.open = true); });
    // Every tab with every section open.
    for (const t of ['today', 'program', 'dash', 'history', 'settings']) {
      await ev(t => { const L = window.__ironlog; L.ui.tab = t; L.ui.pages = []; for (const k of Object.keys(L.ui.folds)) delete L.ui.folds[k]; L.ui.histOpen = (L.state.sessions[L.state.sessions.length - 1] || {}).id; L.render(); }, t);
      await openAll(); await ev(() => window.__ironlog.render()); await openAll(); await wait(60);
      bad.push(...await scan(t));
    }
    // 3.0's pages, each over its tab: a lift's and a muscle's, Rewards, Settings' seven, and the lists of sections.
    const pages = [
      ['the lift\'s page', 'dash', () => { window.__ironlog.ACT.liftOpen({ dataset: { ex: 'xsx' } }); }],
      ['a muscle\'s page', 'dash', () => { window.__ironlog.ACT.muscleOpen({ dataset: { m: 'chest' } }); }],
      ['Rewards', 'dash', () => { window.__ironlog.ACT.rewardsOpen({ dataset: {} }); }],
      ['Today\'s sections', 'today', () => { window.__ironlog.ACT.secEdit({ dataset: { v: 'today' } }); }],
      ['Stats\' sections', 'dash', () => { window.__ironlog.ACT.secEdit({ dataset: { v: 'dash' } }); }],
      ...['you', 'gym', 'workout', 'look', 'data', 'help', 'more'].map(g => [`Settings, ${g}`, 'settings', g])
    ];
    for (const [name, tab, f] of pages) {
      await ev(t => { const L = window.__ironlog; L.ui.tab = t; L.ui.pages = []; L.render(); }, tab);
      if (typeof f === 'string') await ev(g => window.__ironlog.ACT.setOpen({ dataset: { g } }), f); else await ev(f);
      await openAll(); await wait(60); if (await ev(() => !window.__ironlog.ui.pages.length)) notOpen.push(name); bad.push(...await scan(name));
    }
    await ev(() => { const L = window.__ironlog; L.ui.tab = 'today'; L.ui.pages = []; L.render(); });
    // Sheets that show what was typed.
    const sheets = [
      ['menu', () => { window.__ironlog.ACT.menuOpen(); }],
      ['guide', () => { window.__ironlog.ACT.guideOpen({ dataset: {} }); document.querySelectorAll('#modal details').forEach(d => d.open = true); }],
      ['exercise editor', () => { window.__ironlog.ACT.exEdit({ dataset: { ex: 'xsx' } }); }],
      ['the lift\'s notes', () => { window.__ironlog.ACT.liftNotes({ dataset: { ex: 'xsx' } }); }],
      ['what a lift\'s chart shows', () => { window.__ironlog.ACT.liftWhatOpen({ dataset: { ex: 'xsx' } }); }],
      ['a lift\'s weight and equipment', () => { window.__ironlog.ACT.equipOpen({ dataset: { ex: 'xsx' } }); }],
      ['a lift in the library', () => { window.__ironlog.ACT.libOne({ dataset: { ex: 'xsx' } }); }],
      ['a lift\'s sets, reps and rest', () => { window.__ironlog.ACT.setsOpen({ dataset: { uid: 'xi1' } }); }],
      ['a lift\'s set style', () => { window.__ironlog.ACT.styleOpen({ dataset: { uid: 'xi1' } }); }],
      ['all-time bests', () => { window.__ironlog.ACT.bestsOpen({ dataset: {} }); }],
      ['week by week', () => { window.__ironlog.ACT.weekSetsOpen({ dataset: {} }); }],
      ['the routine', () => { const L = window.__ironlog; L.ACT.routineOpen({ dataset: { id: L.activeRoutine().id } }); }],
      ['rename the routine', () => { const L = window.__ironlog; L.ACT.renameOpen({ dataset: { of: 'routine', id: L.activeRoutine().id } }); }],
      ['rename a day', () => { const L = window.__ironlog; L.ACT.renameOpen({ dataset: { of: 'day', id: L.activeRoutine().days.find(d => !d.rest).id } }); }],
      ['day options', () => { const L = window.__ironlog; L.ACT.dayOpts({ dataset: { id: L.activeRoutine().days.find(d => !d.rest).id } }); }],
      ['move a day', () => { const L = window.__ironlog; L.ACT.dayPlace({ dataset: { id: L.activeRoutine().days.find(d => !d.rest).id } }); }],
      ['a day\'s order', () => { const L = window.__ironlog; L.ACT.dayOrder({ dataset: { id: L.activeRoutine().days.find(d => !d.rest).id } }); }],
      ['a new day, from another', () => { window.__ironlog.openModal({ kind: 'dayFrom', v: 'copy', at: -1, name: '' }); }],
      ['goal', () => { window.__ironlog.openModal({ kind: 'goal', exId: 'bench' }); }],
      ['routine picker', () => { window.__ironlog.openModal({ kind: 'templates', from: 'plan' }); }],
      ['take a break, an injury', () => { window.__ironlog.ACT.brkOpen({ dataset: { k: 'injury' } }); }],
      ['take a break', () => { window.__ironlog.ACT.brkOpen({ dataset: {} }); }],
      ['change day', () => { window.__ironlog.ACT.startAltOpen({ dataset: {} }); }],
      ['change day, blank-session mode', () => { const L = window.__ironlog; L.state.settings.todayStart = 'free'; L.ACT.startAltOpen({ dataset: { free: '1' } }); }],
      ['calendar', () => { window.__ironlog.ACT.calOpen({ dataset: {} }); }],
      ['past workout', () => { const L = window.__ironlog; L.ACT.pastOpen({ dataset: { date: L.addDays(L.today(), -1) } }); }],
      ['limited equipment', () => { const L = window.__ironlog; const R = L.activeRoutine(); L.ACT.eqOpen({ dataset: { day: String(R.days.findIndex(d => !d.rest)) } }); }],
      ['delete routine', () => { const L = window.__ironlog; L.state.routines.push(L.routineFromTemplate('ul4')); L.ui.bRoutine = L.state.activeRoutineId; L.ui.tab = 'program'; L.ui.pages = []; L.render(); L.ACT.rDel({ dataset: { id: L.state.activeRoutineId } }); }]
    ];
    for (const [name, f] of sheets) {
      await ev(f); await wait(80); if (await ev(() => document.getElementById('modal').hidden)) notOpen.push(name); bad.push(...await scan(name)); await ev(() => { if (window.__ironlog.ui.modal) window.__ironlog.ACT.mClose(); });
    }
    await ev(() => { const L = window.__ironlog; delete L.state.settings.todayStart; L.state.routines = L.state.routines.filter(r => r.id === L.state.activeRoutineId || L.state.sessions.some(s => s.routineId === r.id)); });
    // Plan with the custom exercise open, the library, and Add exercises, with the payload typed into each search.
    await ev(() => { const L = window.__ironlog; L.ui.tab = 'program'; L.ui.pages = []; const R = L.activeRoutine(); const d = R.days.find(d => d.items.some(i => i.exId === 'xsx')), it = d.items.find(i => i.exId === 'xsx'); L.ui.dayFocus = d.id; L.ui.openItem = it.uid; L.ui.setsOpen = { uid: it.uid, more: true }; L.render(); });
    await openAll(); await wait(60); bad.push(...await scan('plan, item open'));
    // The library, over the day it adds to (its search #pickQ), and as Plan's own section (#libQ).
    for (const [name, Q, f] of [['plan, add exercises search', '#pickQ', () => { const L = window.__ironlog; L.ACT.pickDay({ dataset: { day: String(L.activeRoutine().days.findIndex(d => !d.rest)) } }); }], ['exercise library search', '#libQ', () => { const L = window.__ironlog; L.ui.folds['program:library'] = true; L.render(); }]]) {
      await ev(f); await wait(80);
      if (await B.page.$(Q)) { await B.page.fill(Q, P[0]); await wait(80); bad.push(...await scan(name)); await B.page.fill(Q, P[2].slice(0, 30)); await wait(80); bad.push(...await scan(name + ' 2')); await B.page.fill(Q, P[1]); await wait(80); bad.push(...await scan(name + ' 3')); } else notOpen.push(name);
      await ev(() => { if (window.__ironlog.ui.modal) window.__ironlog.ACT.mClose(); });
    }
    // The session in progress, its exercise menu, and Pick for me.
    await ev(p => { const L = window.__ironlog; L.ui.tab = 'today'; L.ui.pages = []; L.render(); const R = L.activeRoutine(); const day = R.days.find(d => d.items.some(i => i.exId === 'xsx'));
      L.state.draft = { id: 'dx', date: L.today(), dayIdx: R.days.indexOf(day), dayId: day.id, dayName: day.name, routineId: R.id, notes: p.join(' '), startedAt: Date.now(), ex: day.items.slice(0, 3).map(i => ({ ...L.newBlock(i.exId, { ...i }, {}), note: p.join(' ') })), cardio: [] };
      L.saveNow(); L.render(); }, P);
    await openAll(); await wait(60); bad.push(...await scan('session'));
    for (const [name, f] of [['exercise menu', () => window.__ironlog.ACT.bMenu({ dataset: { b: '0' } })], ['muscles worked', () => window.__ironlog.ACT.bMus({ dataset: { b: '0' } })], ['pick for me', () => window.__ironlog.ACT.pickEx()], ['exercise note', () => window.__ironlog.ACT.bNote({ dataset: { b: '0' } })], ['swap', () => window.__ironlog.ACT.bSwap({ dataset: { b: '0' } })], ['weight and equipment', () => window.__ironlog.ACT.equipOpen({ dataset: { b: '0' } })], ['the workout\'s menu', () => window.__ironlog.ACT.wkMenu({ dataset: {} })], ['Complete Workout, sets left', () => window.__ironlog.ACT.finish({ dataset: {} })], ['add exercise', () => window.__ironlog.ACT.pickSession()]]) {
      await ev(f); await wait(80); if (await ev(() => document.getElementById('modal').hidden)) notOpen.push(name); bad.push(...await scan(name)); await ev(() => { if (window.__ironlog.ui.modal) window.__ironlog.ACT.mClose(); });
    }
    // The picker's search with the payload typed (its list redraws on every key).
    await ev(() => window.__ironlog.ACT.pickSession()); await wait(80);
    if (await B.page.$('#pickQ')) { await B.page.fill('#pickQ', P[3]); await wait(100); bad.push(...await scan('picker search')); await B.page.fill('#pickQ', P[0]); await wait(100); bad.push(...await scan('picker search 2')); } else notOpen.push('picker search');
    await ev(() => { if (window.__ironlog.ui.modal) window.__ironlog.ACT.mClose(); });
    // The recap after Finish, with the session's notes and names in it.
    await ev(() => { const L = window.__ironlog; const d = L.state.draft; d.ex.forEach(b => b.sets.forEach(s => { s.r = 8; s.done = true; })); L.saveNow(); L.ACT.finishNow(); }); await wait(150);
    if (await ev(() => document.getElementById('modal').hidden)) notOpen.push('recap'); bad.push(...await scan('recap')); await ev(() => { if (window.__ironlog.ui.modal) window.__ironlog.ACT.mClose(); });
    // That workout deleted: Recently Deleted lists it under its name.
    await ev(() => { const L = window.__ironlog; L.ACT.histDel({ dataset: { id: 'dx' } }); L.ACT.mOk({ dataset: {} }); }); await wait(100);
    await ev(() => window.__ironlog.ACT.trashOpen({ dataset: {} })); await wait(80);
    if (await ev(p => !p.some(x => document.getElementById('modal').textContent.includes(x)), P)) notOpen.push('Recently Deleted with the typed name'); bad.push(...await scan('Recently Deleted')); await ev(() => { if (window.__ironlog.ui.modal) window.__ironlog.ACT.mClose(); });
    // A machine named and set up with a payload (2.92, item 106): the Machine sheet, the name sheet with the names given
    // on other lifts offered as chips, the toast that says the name, and the session card that shows the machine in use.
    await ev(() => { const L = window.__ironlog; const R = L.activeRoutine(); const day = R.days.find(d => !d.rest);
      L.state.draft = { id: 'dm', date: L.today(), dayIdx: R.days.indexOf(day), dayId: day.id, dayName: day.name, routineId: R.id, notes: '', startedAt: Date.now(), ex: [L.newBlock('machPress', { exId: 'machPress', sets: 3, repMin: 8, repMax: 12, rir: 1, rest: 90, inc: 2.26796185 }, {})], cardio: [] };
      L.saveNow(); L.ui.tab = 'today'; L.render(); L.ACT.machineOpen({ dataset: { b: '0' } }); });
    await wait(80);
    if (await B.page.$('#modal [data-act="machineNaming"]')) {
      await B.page.click('#modal [data-act="machineNaming"]:last-of-type'); await wait(80);
      if (await B.page.$('#mcName')) {
        await B.page.fill('#mcName', P[0]); await B.page.fill('#mcSet', P[2].slice(0, 40)); await B.page.click('#modal [data-act="machineNameSave"]'); await wait(150);
        bad.push(...await scan('machine sheet, named'));
        if (!(await ev(() => /pwn1/.test(document.getElementById('modal').innerText)))) notOpen.push('machine sheet with its typed name');
        await ev(() => { if (window.__ironlog.ui.modal) window.__ironlog.ACT.mClose(); }); await wait(60);
        await ev(() => { const L = window.__ironlog; L.state.draft.ex.push(L.newBlock('xsx', { exId: 'xsx', sets: 2, repMin: 8, repMax: 12, rir: 1, rest: 90, inc: 2.26796185 }, {})); L.saveNow(); L.render(); });
        await openAll(); await wait(60); bad.push(...await scan('session with a named machine'));
        // The toast that says a lift's name as its unit is switched: the lifter's own custom exercise, its name a payload.
        await ev(() => { const L = window.__ironlog; const b = L.state.draft.ex.findIndex(x => x.exId === 'xsx'); const u = L.state.exercises.find(x => x.id === 'xsx').unit === 'kg' ? 'lb' : 'kg'; L.ACT.liftUnit({ dataset: { b: String(b), ex: 'xsx', v: u } }); });
        await wait(80); bad.push(...await scan('a toast naming the lift'));
        if (!(await ev(() => /pwnb/.test(document.getElementById('toast').innerText)))) notOpen.push('toast with the typed lift name');
      } else notOpen.push('machine name sheet');
    } else notOpen.push('machine sheet');
    await ev(() => { if (window.__ironlog.ui.modal) window.__ironlog.ACT.mClose(); const L = window.__ironlog; L.state.draft = null; L.saveNow(); L.render(); });
    // An import of pasted notes whose exercise names are payloads: the preview lists names it does not know.
    await ev(p => window.__ironlog.impStart({ text: `2026-10-01\n${p[0]} 3x10 @ 60\n${p[1]}\n${p[2]} 5x5 100` }), P); await wait(200);
    if (await ev(() => !/pwn/.test(document.getElementById('modal').innerText))) notOpen.push('import preview');
    bad.push(...await scan('import preview'));
    ok(!notOpen.length, 'every sheet listed opened and was scanned, the import preview with the typed names in it', notOpen); await ev(() => { if (window.__ironlog.ui.modal) window.__ironlog.ACT.mClose(); });
    await wait(300);
    ok(!bad.length, `${process.env.IRONLOG_FILE ? 'standalone build' : 'source file'}: on every tab, sheet, the session and an import, typed text never runs, never becomes an element or an event attribute, and no link leads off https`, bad.slice(0, 12));
    // Read as text (textContent, before the page's capitals), any of the typed payloads where it shows.
    const shown = await ev(p => { const t = document.getElementById('view').textContent; return p.some(x => t.includes(x)) || t.slice(0, 300); }, P);
    ok(shown === true, 'the text shows as typed, as text', shown);
    // The planted attribute is onpwn, an event no browser fires, so the plant itself never runs into the build's policy.
    // A policy error is printed without the policy's long list of hashes, so the annotation shows where it came from.
    const errs = B.errors.filter(e => !/net::|Failed to load/.test(e)).map(e => e.replace(/'script-src[^"]*?'(?= |\.|$)/, "'script-src ...'").slice(0, 300));
    ok(!errs.length, 'no page errors', errs);
    await B.ctx.close();
  }
  // Pictures carry nothing hidden (2.92, items 106 and 158): a photo whose file holds a camera's location (Exif), a
  // comment and bytes after the picture's end (a file that is a picture and something else at once) is kept, as a note's
  // picture and as the profile photo, as a new JPEG holding none of them and ending where the picture ends.
  {
    const SECRET = 'HIDDEN-37.7749N-122.4194W';
    const SIGNED_IN = "window.ironlogAuth={onChange(){},user(){return Promise.resolve({id:'usec',email:'v@example.com'});},signOut(){return Promise.resolve();}};";
    const H = await open('index.html', { browser, clock: CLOCK, setup: ctx => ctx.addInitScript(SIGNED_IN) });
    const ev = (f, a) => H.page.evaluate(f, a);
    await ev(() => { const L = window.__ironlog; L.state.settings.onboarded = true; localStorage.setItem(L.KEY + '.installLater', '1'); localStorage.setItem(L.KEY + '.tipWake', '1'); L.makeDemo(); L.saveNow(); L.ui.tab = 'today'; L.render(); });
    await H.page.waitForFunction(() => !!window.__ironlog.acctUser(), null, { timeout: 5000 }).catch(() => {});
    const bytes = await ev(async secret => {
      const c = document.createElement('canvas'); c.width = 1200; c.height = 900;
      const x = c.getContext('2d'); x.fillStyle = '#36c'; x.fillRect(0, 0, 1200, 900); x.fillStyle = '#fc3'; x.fillRect(100, 100, 400, 300);
      const u = new Uint8Array(await (await new Promise(r => c.toBlob(r, 'image/jpeg', 0.9))).arrayBuffer());
      const enc = new TextEncoder();
      const seg = (marker, payload) => { const len = payload.length + 2; return [0xff, marker, len >> 8, len & 255, ...payload]; };
      const exif = seg(0xe1, [...enc.encode('Exif\0\0'), ...enc.encode(secret)]), com = seg(0xfe, [...enc.encode(secret)]);
      const tail = [...enc.encode('PK\x03\x04<script>' + secret + '</script>')];
      return [...u.slice(0, 2), ...exif, ...com, ...u.slice(2), ...tail];
    }, SECRET);
    ok(Buffer.from(bytes).includes(Buffer.from(SECRET)) && Buffer.from(bytes).lastIndexOf(Buffer.from([0xff, 0xd9])) < bytes.length - 2, 'pictures: (the test photo carries the marker in its Exif, a comment, and after its end)');
    // What a kept JPEG holds: the marker anywhere, an Exif or comment segment, and anything after its end.
    const audit = b => { const u = Buffer.from(b); let i = 2, app1 = false, com = false; while (i < u.length - 1 && u[i] === 0xff) { const m = u[i + 1]; if (m === 0xda) break; const len = (u[i + 2] << 8) | u[i + 3]; if (m === 0xe1) app1 = true; if (m === 0xfe) com = true; i += 2 + len; } return { secret: u.includes(Buffer.from(SECRET)), app1, com, soi: u[0] === 0xff && u[1] === 0xd8, endsAtEoi: u[u.length - 2] === 0xff && u[u.length - 1] === 0xd9 }; };
    const clean = a => a && !a.secret && !a.app1 && !a.com && a.soi && a.endsAtEoi;
    // A note's picture.
    await H.page.click('#view .hero [data-act="startSession"]:not([data-light="1"])').catch(() => {});
    await H.page.waitForFunction(() => !!window.__ironlog.state.draft, null, { timeout: 5000 }).catch(() => {});
    await ev(() => window.__ironlog.ACT.bNote({ dataset: { b: '0' } })); await wait(100);
    const sel = '#modal input[type="file"][data-pic="0"]';
    let kept = null;
    if (await H.page.$(sel)) {
      await H.page.setInputFiles(sel, { name: 'IMG_0001.jpg', mimeType: 'image/jpeg', buffer: Buffer.from(bytes) });
      await H.page.waitForFunction(() => ((window.__ironlog.state.draft.ex[0] || {}).pics || []).length > 0, null, { timeout: 8000 }).catch(() => {});
      kept = await ev(async () => {
        const name = (await indexedDB.databases()).map(d => d.name).find(n => /-pics$/.test(n || ''));
        if (!name) return null;
        const db = await new Promise((res, rej) => { const r = indexedDB.open(name); r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); });
        const rows = await new Promise(res => { const q = db.transaction('pics').objectStore('pics').getAll(); q.onsuccess = () => res(q.result); q.onerror = () => res([]); });
        db.close();
        return Promise.all(rows.map(async r => [...new Uint8Array(r.blob ? await r.blob.arrayBuffer() : r.bytes)]));
      });
    }
    const notes = (kept || []).map(audit);
    ok(notes.length === 1 && clean(notes[0]), 'pictures: a note\'s picture is kept as a new JPEG with no location, no comment and nothing after its end', notes);
    await ev(() => { if (window.__ironlog.ui.modal) window.__ironlog.ACT.mClose(); });
    // The profile photo, picked in the menu, which offers it only signed in: on the source page, with the stand-in account.
    const S = await open(SOURCE, { browser, clock: CLOCK, setup: ctx => ctx.addInitScript(SIGNED_IN) });
    await S.page.evaluate(() => { const L = window.__ironlog; L.state.settings.onboarded = true; localStorage.setItem(L.KEY + '.installLater', '1'); localStorage.setItem(L.KEY + '.tipWake', '1'); L.saveNow(); L.render(); });
    await S.page.waitForFunction(() => !!window.__ironlog.acctUser(), null, { timeout: 5000 }).catch(() => {});
    await S.page.click('#saveState'); await wait(200);
    const psel = '#modal #menuPhoto input[data-photo]';
    let photo = null;
    if (await S.page.$(psel)) {
      await S.page.setInputFiles(psel, { name: 'me.jpg', mimeType: 'image/jpeg', buffer: Buffer.from(bytes) });
      await S.page.waitForFunction(() => !!localStorage.getItem(window.__ironlog.KEY + '.photo'), null, { timeout: 8000 }).catch(() => {});
      const url = await S.page.evaluate(() => localStorage.getItem(window.__ironlog.KEY + '.photo') || '');
      const m = /^data:image\/jpeg;base64,(.+)$/.exec(url);
      photo = m ? audit([...Buffer.from(m[1], 'base64')]) : { url: url.slice(0, 40) };
    }
    ok(clean(photo), 'pictures: the profile photo is kept as a new JPEG with no location, no comment and nothing after its end', photo);
    ok(!S.errors.length, 'pictures: no page errors with the profile photo', S.errors);
    await S.ctx.close();
    ok(!H.errors.length, 'pictures: no page errors', H.errors);
    await H.ctx.close();
  }
  await browser.close();
  console.log(fails.length ? `${fails.length} FAILED` : 'ALL PASS'); process.exit(fails.length ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
