// Nothing a lifter does in a workout, or on most training days, takes more taps than it did in 2.98 (V, 2026-12-27).
// Each action is done by its real buttons, and done is checked in the log or on the screen. A tap is a button, or a field
// tapped to type in it; scrolling is not one. `was` is 2.98's count, proven by running this file on 2.98's page, which
// takes the ways 2.98 had: node tests/taps.js baselines/r157.html. TAPS_ONLY=drop runs the actions whose name has that word.
const { open } = require('./h');
const FILE = process.argv[2] || 'index.html', OLD = /r157/.test(FILE);
const ONLY = process.env.TAPS_ONLY, PART = (process.env.TAPS_PART || '1/1').split('/').map(Number);
const fails = [];
const ok = (c, m, x) => { if (!c) { fails.push(m); console.log('FAIL', m, x !== undefined ? JSON.stringify(x).slice(0, 600) : ''); } else console.log('ok  ', m); };
const wait = ms => new Promise(r => setTimeout(r, ms));
const LB = 0.45359237, TODAY = '2026-12-16'; // A Wednesday.
const day = n => new Date(Date.parse(TODAY + 'T12:00:00Z') - n * 864e5).toISOString().slice(0, 10);
const work = (ago, k) => ({ id: 's' + ago, date: day(ago), t: Date.parse(day(ago) + 'T18:00:00Z'), dayName: 'Full Body', routineId: 'R', dayId: 'd2', dayIdx: 2, pw: 1, durMin: 60, notes: '',
  ex: [['bench', 175, 9], ['latPulldown', 120, 10], ['backSquat', 225, 6], ['pullup', 0, 8]].map(([exId, w, r]) => ({ exId, note: '', rr: [8, 10], ps: 3, sets: [0, 1, 2].map(() => ({ w: (w + k * (w ? 5 : 0)) * LB, r, u: 'lb', rir: null, warm: false, drop: false })) })) });
const SESSIONS = [35, 28, 21, 14, 7].map((a, i) => work(a, i));

// A tap: a selector. Typing: [selector, text]. `start` begins the workout first (not counted). done() runs in the page.
const B = n => `[data-b="${n}"]`, S = (b, s) => `[data-b="${b}"][data-s="${s}"]`;
const menu = (op, b = 0) => [`[data-act="bMenu"]${B(b)}`, `#modal [data-op="${op}"]`];
const D = 'window.__ironlog.state.draft', ex = n => `${D}.ex[${n}]`;
const ACTIONS = [
  // ---- a set
  { n: "today's workout started", was: 1, start: false, go: ['[data-act="startSession"]'], done: `!!${D}` },
  { n: 'a set done as asked', was: 1, go: [`[data-act="sDone"]${S(0, 0)}`], done: `${ex(0)}.sets[0].done` },
  { n: 'a set with other reps', was: 2, go: [[`input[data-f="r"]${S(0, 0)}`, '7'], `[data-act="sDone"]${S(0, 0)}`], done: `${ex(0)}.sets[0].done && +${ex(0)}.sets[0].r === 7` },
  { n: 'a set with another weight and reps', was: 3, go: [[`input[data-f="w"]${S(0, 0)}`, '185'], [`input[data-f="r"]${S(0, 0)}`, '7'], `[data-act="sDone"]${S(0, 0)}`], done: `${ex(0)}.sets[0].done && Math.round(${ex(0)}.sets[0].w / ${LB}) === 185` },
  { n: 'a set unticked', was: 1, before: [`[data-act="sDone"]${S(0, 0)}`], go: [`[data-act="sDone"]${S(0, 0)}`], done: `!${ex(0)}.sets[0].done` },
  { n: 'the weight a step up', was: 1, go: ['[data-act="sStep"][data-sf="w"][data-d="1"]'], done: `${ex(0)}.sets[0].w != null` },
  { n: 'a set marked a warm-up', was: 1, go: [`.wbtn${S(0, 0)}`], done: `${ex(0)}.sets[0].warm && !document.querySelector('#modal .sheet')` },
  { n: 'a warm-up marked back to a working set', was: 2, before: [`.wbtn${S(0, 0)}`], go: [`.wbtn${S(0, 0)}`, `.wbtn${S(0, 0)}`], done: `!${ex(0)}.sets[0].warm && !${ex(0)}.sets[0].drop` },
  { n: 'a set marked a drop set', was: 2, go: [`.wbtn${S(0, 2)}`, `.wbtn${S(0, 2)}`], done: `${ex(0)}.sets[2].drop` },
  { n: 'a warm-up set added', was: 2, go: menu('wAdd'), done: `${ex(0)}.sets.length === 4 && ${ex(0)}.sets[0].warm` },
  { n: 'a set added', was: 1, go: ['[data-act="sAdd"]' + B(0)], done: `${ex(0)}.sets.length === 4` },
  { n: 'a set taken off', was: 1, go: ['[data-act="sDel"]' + B(0)], done: `${ex(0)}.sets.length === 2` },
  { n: 'a drop set added', was: 1, before: [0, 1, 2].map(s => `[data-act="sDone"]${S(0, s)}`), go: ['[data-act="dropAdd"]' + B(0)], done: `${ex(0)}.sets.some(s => s.drop)` },
  { n: 'every set of a lift done at once', was: 3, go98: [0, 1, 2].map(s => `[data-act="sDone"]${S(0, s)}`), go: ['[data-act="markAll"]' + B(0)], done: `${ex(0)}.sets.every(s => s.done)` },
  { n: 'the rest timer started by hand', was: 1, go: ['[data-act="tStart"]' + B(0)], done: `!!document.querySelector('#timer:not([hidden]), .timer:not([hidden])')` },
  // ---- the lifts, in any order
  { n: 'a set of a lift out of order', was: 1, go: [`[data-act="sDone"]${S(2, 0)}`], done: `${ex(2)}.sets[0].done && !${ex(0)}.sets[0].done` },
  { n: 'two lifts done in turns, a set of each', was: 2, go: [`[data-act="sDone"]${S(1, 0)}`, `[data-act="sDone"]${S(0, 0)}`], done: `${ex(0)}.sets[0].done && ${ex(1)}.sets[0].done` },
  { n: "a later lift's next set and what was done last time, read", was: 0, go: [], done: `!!document.querySelector('input[data-f="r"]${S(3, 0)}') && document.querySelector('input[data-f="r"]${S(3, 0)}').getBoundingClientRect().height > 0` },
  { n: "a later lift's warm-up marked", was: 1, go: [`.wbtn${S(2, 0)}`], done: `${ex(2)}.sets[0].warm` },
  { n: "a later lift's reps typed", was: 2, go: [[`input[data-f="r"]${S(3, 0)}`, '9'], `[data-act="sDone"]${S(3, 0)}`], done: `${ex(3)}.sets[0].done && +${ex(3)}.sets[0].r === 9` },
  { n: "a later lift's note", was: 3, go: ['[data-act="bNote"]' + B(2), ['#mNote', 'Belt'], '#modal [data-act="noteSave"]'], done: `/Belt/.test(${ex(2)}.note)` },
  { n: 'a later lift swapped', was: 3, go: [...menu('bSwap', 2), '#pickList [data-act="pickDo"]'], done: `${ex(2)}.exId !== 'backSquat'` },
  // One tap more, and only on a lift with nothing logged that isn't the one the lifter is on: the drawing's call, named to V with the preview.
  { n: "a later lift's every set read", was: 0, one: true, go98: [], go: ['[data-act="bOpen"]' + B(3)], done: `document.querySelectorAll('input[data-f="r"]${B(3)}').length === 3` },
  { n: 'a set added to a later lift', was: 1, one: true, go98: ['[data-act="sAdd"]' + B(3)], go: ['[data-act="bOpen"]' + B(3), '[data-act="sAdd"]' + B(3)], done: `${ex(3)}.sets.length === 4` },
  { n: "a later lift's muscles", was: 1, one: true, go98: ['[data-act="bMus"]' + B(3)], go: ['[data-act="bOpen"]' + B(3), '[data-act="bMus"]' + B(3)], done: `!!document.querySelector('#modal .sheet')` },
  { n: "a later lift's rest started by hand", was: 1, one: true, go98: ['[data-act="tStart"]' + B(3)], go: ['[data-act="bOpen"]' + B(3), '[data-act="tStart"]' + B(3)], done: `!!document.querySelector('#timer:not([hidden])')` },
  // As V agreed it on the drawing: the button on each lift became a row of the Workout menu, and of the lift's own menu.
  { n: "last time's sets repeated on a lift", was: 1, one: true, go98: ['[data-act="fillLast"]' + B(0)], go: menu('finSame'), done: `${ex(0)}.same || ${ex(0)}.sets.every(s => +s.r > 0)` },
  { n: 'a lift moved down', was: 2, go: menu('bDown'), done: `${ex(1)}.exId === 'bench'` },
  { n: 'a lift swapped', was: 3, go: [...menu('bSwap'), '#pickList [data-act="pickDo"]'], done: `${ex(0)}.exId !== 'bench'` },
  { n: 'a lift taken out of the workout', was: 2, go: menu('bDel'), done: `${ex(0)}.exId !== 'bench'` },
  { n: 'a lift added', was: 2, go: ['[data-act="pickSession"]', '#pickList [data-act="pickDo"]'], done: `${D}.ex.length === 5` },
  { n: 'two lifts made a superset', was: 2, go: menu('bSs'), done: `!!${ex(0)}.plan.ss && ${ex(0)}.plan.ss === ${ex(1)}.plan.ss` },
  { n: 'a note on a lift', was: 3, go: ['[data-act="bNote"]' + B(0), ['#mNote', 'Tight shoulder'], '#modal [data-act="noteSave"]'], done: `/Tight/.test(${ex(0)}.note)` },
  { n: 'the muscles a lift works', was: 1, go: ['[data-act="bMus"]' + B(0)], done: `!!document.querySelector('#modal .sheet')` },
  { n: "a lift's workouts so far, read", was: 2, go98: menu('bHist'), go: menu('liftOpen'), done: `(m => m ? m.kind === 'exhist' : /195×9/.test(document.getElementById('view').innerText))(window.__ironlog.ui.modal)` },
  { n: "a video of a lift's form found", was: 2, go98: [menu('x')[0]], more: 1, go: [menu('x')[0]], done: `!!document.querySelector('#modal a[href*="youtube"]') && document.querySelector('#modal a[href*="youtube"]').getBoundingClientRect().height > 0` },
  { n: 'a lift switched to kg', was: 2, go98: ['[data-act="unitOpen"]' + B(0), '#modal [data-v="kg"]'], go: ['.blk [data-act="equipOpen"], [data-act="equipOpen"]', '#modal [data-v="kg"]'], done: `/kg/i.test(document.querySelector('.block').innerText)` },
  { n: "a lift's load step set", was: 4, go98: [...menu('bInc'), ['#incVal', '5'], '#modal [data-act="incSave"]'], go: ['[data-act="equipOpen"]', ['#modal [data-lf="inc"]', '5']], done: `Math.round(window.__ironlog.state.exercises.find(e => e.id === 'bench').inc / ${LB}) === 5` },
  // ---- the workout
  { n: 'bodyweight logged in a workout', was: 4, go: ['[data-act="wkMenu"]', '#modal [data-op="bwOpen"]', ['#bwSheetVal', '181'], '#modal [data-act="addBW"]'], done: `window.__ironlog.state.bodyweights.some(b => b.date === '${TODAY}')` },
  { n: 'the check-in answered', was: 5, go: ['[data-act="wkMenu"]', '#modal [data-op="chkOpen"]', '#modal [data-act="chk"][data-k="sleep"][data-v="2"]', '#modal [data-act="chk"][data-k="joints"][data-v="2"]', '#modal [data-act="chk"][data-k="energy"][data-v="2"]'], done: `Object.keys(${D}.chk || {}).length === 3` },
  { n: 'a workout trimmed for a short day', was: 4, go: ['[data-act="wkMenu"]', '#modal [data-op="shortOpen"]', '#modal [data-act="shortPick"][data-v="20"]', '#modal [data-act="shortApply"]'], done: `${D}.ex.reduce((a, b) => a + b.sets.length, 0) < 12` },
  { n: 'a workout finished, every set done', was: 1, all: true, go: ['[data-act="finish"]'], done: `!${D} && window.__ironlog.state.sessions.some(s => s.date === '${TODAY}')` },
  { n: 'a workout finished with sets left', was: 2, before: [`[data-act="sDone"]${S(0, 0)}`], go98: ['[data-act="finish"]', '#modal [data-act="mOk"]'], go: ['[data-act="finish"]', '#modal [data-act="finSave"]'], done: `!${D} && window.__ironlog.state.sessions.some(s => s.date === '${TODAY}')` },
  { n: 'a workout discarded', was: 2, before: [`[data-act="sDone"]${S(0, 0)}`], go: ['#view [data-act="discard"]', '#modal [data-act="mOk"]'], done: `!${D}` },
  // ---- Today
  { n: 'bodyweight logged on Today', was: 3, start: false, shown: true, go: ['summary:has-text("Body")', ['#bwVal', '181'], '#view [data-act="addBW"]'], done: `window.__ironlog.state.bodyweights.some(b => b.date === '${TODAY}')` },
  { n: 'a weigh-in due answered on Today', was: 2, start: false, noBw: true, go: [['#bwDueVal', '181'], '#bwDue [data-act="addBW"]'], done: `window.__ironlog.state.bodyweights.some(b => b.date === '${TODAY}')` },
  { n: "what today's workout asks, read", was: 1, start: false, go98: ['summary:has-text("Workout Preview")'], go: [], done: `/Bench Press/.test(document.getElementById('view').innerText)` },
  { n: 'another workout of the plan started', was: 3, start: false, go: ['[data-act="startAltOpen"]', '#modal [data-act="dayPick"][data-i="4"]', '[data-act="altGo"][data-go="startSession"], [data-act="startSession"]'], done: `${D} && ${D}.dayId === 'd4'` },
  { n: 'the workout Pick for Me puts first, started', was: 3, start: false, go: ['[data-act="startAltOpen"]', '#modal [data-go="pickToday"], #modal [data-act="pickToday"]', '#modal [data-act="startSession"], #modal [data-go="startSession"]'], done: `!!${D}` },
  { n: 'a blank workout started', was: 2, start: false, go: ['[data-act="startAltOpen"]', '#modal [data-act="altGo"][data-go="startFree"]'], done: `${D} && !${D}.ex.length` },
  { n: "today's workout skipped", was: 2, start: false, go: ['[data-act="startAltOpen"]', '#modal [data-act="altGo"][data-go="skipIt"]'], done: `!${D} && JSON.stringify(window.__ironlog.state.routines).length > 0 && !document.querySelector('#modal .sheet')` },
  { n: 'cardio opened to log', was: 2, start: false, go: ['[data-act="startAltOpen"]', '#modal [data-act="altGo"][data-go="cardioNew"]'], done: `/Cardio/.test(document.querySelector('#modal .sheet').innerText)` },
  { n: 'a past workout opened to log', was: 2, start: false, go: ['#tabs button[data-tab="history"]', '[data-act="pastOpen"]'], done: `!!document.querySelector('#modal .sheet')` },
  { n: "a lift's chart opened from Stats", was: 3, start: false, go98: ['#tabs button[data-tab="dash"]', 'summary:has-text("Strength")', 'summary:has-text("Any Lift")'], go: ['#tabs button[data-tab="dash"]', 'summary:has-text("Strength")', '#view [data-act="liftOpen"]'], done: `[...document.querySelectorAll('canvas')].some(c => c.getBoundingClientRect().height > 0)` },
  { n: "the last workouts read in History", was: 1, start: false, go: ['#tabs button[data-tab="history"]'], done: `/Full Body/.test(document.getElementById('view').innerText)` }
];

(async () => {
  const mine = ACTIONS.filter((a, i) => (!ONLY || a.n.includes(ONLY)) && i % PART[1] === PART[0] - 1);
  const P = await open(FILE, { w: 390, h: 844, touch: true, clock: TODAY + 'T10:00:00' });
  P.page.setDefaultTimeout(2500);
  const ev = (f, a) => P.page.evaluate(f, a);
  for (const a of mine) {
    await ev(([sessions, shown, noBw]) => {
      const L = window.__ironlog, st = L.state;
      Object.assign(st.settings, { onboarded: true, unit: 'lb', rirMode: 'off', timerMode: 'auto', autoDone: false, hidden: shown ? [] : ['today:glance', 'today:coach', 'today:body'] });
      const it = (exId, sets, repMin, repMax) => ({ uid: 'u' + exId, exId, sets, repMin, repMax, rir: 2, rest: 120, ss: null });
      const items = [it('bench', 3, 8, 10), it('latPulldown', 3, 8, 12), it('backSquat', 3, 5, 8), it('pullup', 3, 6, 10)];
      const days = [0, 1, 2, 3, 4, 5, 6].map(i => (i === 2 || i === 4 ? { id: 'd' + i, name: i === 2 ? 'Full Body' : 'Other Day', rest: false, items: items.map(x => ({ ...x, uid: x.uid + i })) } : { id: 'd' + i, name: 'Rest', rest: true, items: [] }));
      st.exercises.forEach(e => { delete e.inc; delete e.unit; });
      Object.assign(st, { routines: [{ id: 'R', name: 'Two Days', schedule: 'weekly', days }], activeRoutineId: 'R', sessions, cardio: [], breaks: [], bodyweights: noBw ? [] : [{ id: 'w', date: '2026-12-10', kg: 82, demo: false }], measurements: [], injuries: [], draft: null, trash: [] });
      L.state = L.normalize(st); Object.assign(L.ui, { tab: 'today', todayDay: null, away: null, modal: null, pages: [], folds: {} }); document.getElementById('modal').hidden = true; L.invalidate(); L.saveNow(); L.render();
    }, [SESSIONS, !!a.shown, !!a.noBw]);
    await wait(120);
    const press = async x => {
      const [sel, txt] = Array.isArray(x) ? x : [x];
      const el = P.page.locator(sel).filter({ visible: true }).first();
      if (txt == null) await el.click(); else { await el.click(); await el.fill(txt); if (/data-lf/.test(sel)) await el.blur(); }
      await wait(180);
    };
    let n = 0;
    try {
      if (a.start !== false) await press('[data-act="startSession"]');
      if (a.all) { await ev(() => { const L = window.__ironlog; L.act(() => L.state.draft.ex.forEach(b => b.sets.forEach(s => { s.w = b.sw ?? 0; s.r = 8; s.done = true; })), { inProgress: true }); L.render(); }); await wait(100); }
      for (const x of a.before || []) await press(x);
      for (const x of (OLD && a.go98) || a.go) { await press(x); n++; }
      n += a.more || 0;
      await wait(250);
      const done = await ev(f => !!new Function('return ' + f)(), a.done);
      if (!done) ok(false, `${a.n}: done by its buttons`, { taps: n, modal: await ev(() => window.__ironlog.ui.modal && window.__ironlog.ui.modal.kind) });
      else if (OLD) ok(n === a.was, `${a.n}: ${n} in 2.98`, { said: a.was });
      else ok(n <= a.was + (a.one ? 1 : 0), `${a.n}: ${n}, ${a.was} in 2.98`);
    } catch (e) { ok(false, `${a.n}: its buttons`, [n, e.message.split('\n').slice(0, 4).join(' ')]); }
  }
  ok(!P.errors.length, 'no error on the page', P.errors.slice(0, 3));
  console.log(fails.length ? `${fails.length} FAILED` : 'ALL PASS');
  process.exit(fails.length ? 1 : 0);
})().catch(e => { console.log('FAIL', e.message.slice(0, 900)); process.exit(1); });
