// Plan (3.0), as a lifter uses it.
//   1  The week: a tile a day, the lifts and weights of each workout, the same weights the workout then asks.
//   2  "Day Options": rename, move, copy, second workout, order, rest day, delete, each with Undo; a workout done this
//      week stays done when its day moves.
//   3  "Schedule": a weekday's workout picked from a list, and the days in order.
//   4  Routines: a ready-made one looked at before it is used, the one before kept, and back with one tap.
//   5  "Build Your Own": names first, then the exercises (NEW-428).
//   6  The exercise library: adds with the sheet left open, says what is in the day, opens a lift, makes a new one.
//   7  A lift left out again and again is offered to swap or remove, once; a swap to another lift for the same muscle is not
//      leaving it out.
// PLAN_ONLY=1,3 runs some sections.
const { open } = require('./h');
const fails = [];
const ok = (c, m, x) => { if (!c) { fails.push(m); console.log('FAIL', m, x !== undefined ? JSON.stringify(x).slice(0, 900) : ''); } else console.log('ok  ', m); return !!c; };
const FILE = process.argv[2] || 'index.html';
const ONLY = process.env.PLAN_ONLY ? process.env.PLAN_ONLY.split(',') : null;
const run = n => !ONLY || ONLY.includes(String(n));
const wait = ms => new Promise(r => setTimeout(r, ms));
const LB = 0.45359237, TODAY = '2026-12-16'; // A Wednesday.
const LIFTS = {
  d0: [['bench', 3, 8, 10, 180], ['cableRow', 3, 8, 12, 120]],
  d2: [['backSquat', 3, 5, 8, 180], ['rdl', 3, 8, 10, 150]],
  d4: [['latPulldown', 3, 8, 12, 120], ['cableLateral', 3, 12, 15, 60]]
};
const NAME = { d0: 'Push', d2: 'Legs', d4: 'Pull' };
const DID = { bench: [185, 10], cableRow: [140, 10], backSquat: [250, 6], rdl: [185, 9], latPulldown: [120, 12], cableLateral: [15, 13] };
const sess = (date, id, over = {}) => ({ id: 's' + date, date, t: Date.parse(date + 'T18:00:00Z'), dayName: NAME[id], routineId: 'R', dayId: id, dayIdx: Number(id[1]), pw: 3, durMin: 60, notes: '',
  ex: LIFTS[id].flatMap(([exId, n, lo, hi]) => { const as = over[exId]; if (as === null) return []; const [w, r] = DID[exId]; return [{ exId: as || exId, note: '', rr: [lo, hi], ps: n, sets: Array.from({ length: n }, () => ({ w: w * LB, r, u: 'lb', rir: null, warm: false, drop: false })) }]; }) });
const weeks = (n, over = {}) => Array.from({ length: n }, (_, k) => n - k).flatMap(k => ['d0', 'd2', 'd4'].map((id, i) => { const d = new Date(Date.parse('2026-12-14T12:00:00Z') - (k * 7 - i * 2) * 864e5).toISOString().slice(0, 10); return sess(d, id, over); }));

(async () => {
  const P = await open(FILE, { w: 390, h: 844, touch: true, clock: TODAY + 'T10:00:00' });
  P.page.setDefaultTimeout(6000);
  const ev = (f, a) => P.page.evaluate(f, a);
  const be = async (sessions, more = {}) => {
    await ev(([LIFTS, NAME, sessions, more]) => {
      const L = window.__ironlog, st = L.state;
      Object.assign(st.settings, { onboarded: true, unit: 'lb', rirMode: 'off', timerMode: 'off', autoDone: false });
      const it = ([exId, sets, repMin, repMax, rest]) => ({ uid: 'u' + exId, exId, sets, repMin, repMax, rir: 2, rest, ss: null });
      const days = [0, 1, 2, 3, 4, 5, 6].map(i => { const id = 'd' + i; return LIFTS[id] ? { id, name: NAME[id], rest: false, items: LIFTS[id].map(it) } : { id, name: 'Rest', rest: true, items: [] }; });
      Object.assign(st, { routines: [{ id: 'R', name: 'Three Days', schedule: more.schedule || 'weekly', days }], activeRoutineId: 'R', sessions, cardio: [], breaks: [], bodyweights: [], measurements: [], injuries: [], draft: null, trash: [] });
      st.exercises = st.exercises.filter(e => !e.custom);
      L.state = L.normalize(st); Object.assign(L.ui, { tab: 'program', todayDay: null, away: null, bRoutine: 'R', dayFocus: undefined, openItem: null, modal: null, pages: [] }); document.getElementById('modal').hidden = true; L.invalidate(); L.saveNow(); L.render();
    }, [LIFTS, NAME, sessions, more]);
    await wait(150);
  };
  const text = sel => ev(s => { const e = document.querySelector(s); return e ? e.innerText.replace(/\s+/g, ' ').trim() : null; }, sel);
  const texts = sel => ev(s => [...document.querySelectorAll(s)].map(e => e.innerText.replace(/\s+/g, ' ').trim()), sel);
  const tap = async (sel, ms = 250) => { await P.page.click(sel); await wait(ms); };
  const row = async (name, ms) => { const x = P.page.locator('#modal .nav, #modal .btn').filter({ hasText: name }).first(); await x.click(); await wait(ms || 250); };
  const kind = () => ev(() => window.__ironlog.ui.modal && window.__ironlog.ui.modal.kind);
  const toast = () => text('#toast');
  const undo = () => tap('#toast [data-act="undo"]');
  const days = () => ev(() => { const L = window.__ironlog, R = L.state.routines.find(r => r.id === L.ui.bRoutine) || L.state.routines[0]; return R.days.map(d => (d.rest ? '-' : d.name + ':' + d.items.map(i => i.exId + (i.pm ? '2' : '')).join('+'))).join(' '); });
  const tiles = () => texts('.w7 button');
  const openDay = async i => tap(`.w7 button:nth-child(${i + 1})`, 500);
  const opts = async i => { await openDay(i); await tap('.pd .pb [data-act="dayOpts"]'); };
  const fits = async what => { const r = await ev(() => { const m = document.getElementById('modal'), root = m.hidden ? document.getElementById('view') : m, s = m.hidden ? document.documentElement : m.querySelector('.sheet'); return { over: s.scrollWidth - s.clientWidth, small: [...root.querySelectorAll('button,select,a.nav,input')].filter(b => { const q = b.getBoundingClientRect(); return q.width && Math.max(q.height, parseFloat(getComputedStyle(b, '::before').height) || 0) < 43.5 && !/hastip|tipi/.test(b.className); }).map(b => (b.textContent || b.id).trim().slice(0, 24) + ' ' + Math.round(b.getBoundingClientRect().height)) }; }); ok(r.over <= 0 && !r.small.length, `${what}: nothing runs off its side or is too small to tap`, r); };
  const LIB = '#view [data-sk="program:library"]';
  const START = 'Push:bench+cableRow - Legs:backSquat+rdl - Pull:latPulldown+cableLateral - -';

  if (run(1)) {
    await be(weeks(4));
    ok((await tiles()).join('|').toLowerCase() === 'mo push|tu rest|we legs|th rest|fr pull|sa rest|su rest', 'a tile a day, each workout by its short name', await tiles());
    ok(await ev(() => [...document.querySelectorAll('.w7 .td')].map(e => e.getAttribute('aria-label')).join()) === 'Wed: Legs', "today's tile is the one marked");
    ok(await text('.wkp > p') === '3 workouts a week · 18 sets', 'what the week holds', await text('.wkp > p'));
    ok(!(await P.page.$('.pd .pb')), 'every workout is folded, its lifts named');
    await fits('the week');
    for (const [i, id] of [[0, 'd0'], [2, 'd2'], [4, 'd4']]) {
      await openDay(i);
      const plan = await ev(() => [...document.querySelectorAll('.pd .pl')].map(e => [e.querySelector('.a b').textContent, e.querySelector('.v').innerText]));
      await tap('.pd .pb [data-act="startSession"]');
      const w = await ev(() => { const L = window.__ironlog; return L.state.draft.ex.map((b, k) => { L.ACT.bOpen({ dataset: { b: String(k) } }); const r = document.querySelector(`.sg input[data-b="${k}"][data-f="w"]`); return [L.EX(b.exId).name, r ? r.value || r.placeholder : null]; }); });
      ok(plan.length === LIFTS[id].length && plan.every(([n, v], k) => w[k] && w[k][0] === n && v.replace(/[^\d.]/g, '') === String(w[k][1]).replace(/[^\d.]/g, '')), `${NAME[id]}: the weights Plan shows are the ones the workout asks`, [plan, w]);
      if (i === 0) { await ev(() => { window.__ironlog.ui.tab = 'program'; window.__ironlog.render(); }); await tap('.pd .pb .btn.primary'); ok(await ev(() => window.__ironlog.ui.tab) === 'today' && !(await toast() || '').includes('Discard'), 'with a workout open, its day goes back to it', await toast()); }
      await ev(() => { const L = window.__ironlog; L.state.draft = null; L.ui.tab = 'program'; L.render(); });
    }
    await openDay(0); await tap('.pd .pl'); await fits('a lift opened');
    ok(await text('.pd .ied [data-act="iSwap"]') === 'Swap' && await P.page.$('.pd .ied select[data-moveto]') && await P.page.$('.pd .ied [data-act="iDel"]'), 'an opened lift has its sets, Move To, Swap and Remove');
    await tap('.pd .ied [data-act="iDel"]');
    ok(await days() === START.replace('bench+', '') && /removed/.test(await toast()), 'Remove takes it out', [await days(), await toast()]); await undo(); ok(await days() === START, 'and Undo puts it back', await days());
    const pd = await P.page.$$('.pd'); await tap('.pdh[aria-expanded="true"]'); ok(!(await P.page.$('.pd .pb')) && pd.length === 3, 'a day folds again');
  }

  if (run(2)) {
    await be([...weeks(3), sess('2026-12-14', 'd0')]);
    const done = () => ev(() => { const L = window.__ironlog; const was = L.ui.tab; L.ui.tab = 'today'; L.render(); const t = document.querySelector('#view').innerText.replace(/\s+/g, ' '); L.ui.tab = was; L.render(); return t; });
    await opts(2); ok(await text('#modal h3') === 'Wed: Legs', 'Day Options says which day', await text('#modal h3')); await fits('Day Options');
    await row('Move to Another Day'); await fits('where it can go'); ok((await texts('#modal .nav')).join('|') === 'Monday Push goes to Wednesday|Tuesday Rest|Thursday Rest|Friday Pull goes to Wednesday|Saturday Rest|Sunday Rest', 'each day it can go, and what happens to the one there', await texts('#modal .nav'));
    await row('Thursday');
    ok(await days() === 'Push:bench+cableRow - - Legs:backSquat+rdl Pull:latPulldown+cableLateral - -' && !(await kind()) && /Legs is now Thu/.test(await toast()), 'moved to a rest day', [await days(), await toast()]);
    ok(await text('.pdh[aria-expanded="true"] .d') === 'THU' || (await text('.pdh[aria-expanded="true"] .d')).toLowerCase() === 'thu', 'and shown open there', await text('.pdh[aria-expanded="true"] .d'));
    await undo(); ok(await days() === START, 'Undo moves it back', await days());
    await opts(0); await row('Move to Another Day'); await row('Friday');
    ok(await days() === 'Pull:latPulldown+cableLateral - Legs:backSquat+rdl - Push:bench+cableRow - -', 'onto a workout, the two change places', await days());
    const t = await done(); ok(/1\/3 WEEK/.test(t) && /This Week Legs on Friday/.test(t) && !/Push/i.test(t), "Monday's Push, done, isn't asked again on Friday; Pull, now Monday's, is", t.slice(0, 500));
    await undo();
    await opts(0); await row('Copy to Another Day'); ok((await texts('#modal .nav')).every(x => /Rest$/.test(x)), 'a copy goes only where no workout is', await texts('#modal .nav')); await row('Saturday');
    ok(await days() === START.replace(/ - -$/, ' Push:bench+cableRow -') && /Push added on Sat/.test(await toast()), 'copied', [await days(), await toast()]);
    ok(await ev(() => { const d = window.__ironlog.state.routines[0].days, u = d.flatMap(x => x.items.map(i => i.uid)); return new Set(u).size === u.length && new Set(d.map(x => x.id)).size === 7; }), 'with ids of its own');
    await undo(); ok(await days() === START, 'Undo takes the copy away', await days());
    await opts(0); await P.page.fill('#modal [data-bind="dayName"]', 'Chest Day'); await P.page.press('#modal [data-bind="dayName"]', 'Tab'); await wait(250); ok(await kind() === 'dayOpts' && await text('#modal h3') === 'Mon: Chest Day', 'renamed, and back where it was', [await kind(), await text('#modal h3')]);
    await tap('#modal [data-act="mClose"]');
    await opts(0); await row('Add a Second Workout'); ok(await kind() === 'picker', 'a second workout starts with its first exercise'); await P.page.fill('#pickQ', 'face pull'); await wait(150); await tap('#modal .nav.lb .ib');
    ok(/facePull2|[a-zA-Z]+2/.test(await days()), 'it is on the day as a second workout', await days()); await tap('#modal [data-act="mClose"]');
    await undo().catch(() => {});
    await be(weeks(3));
    await opts(0); await row('Reorder Exercises'); await fits('the order'); await tap('#modal [data-by="1"][data-i="0"]'); ok((await days()).startsWith('Push:cableRow+bench'), 'an exercise a place down', await days()); await tap('#modal .btn.primary');
    ok(await kind() === 'dayOpts', 'Done goes back to Day Options'); await row('Make It a Rest Day');
    ok((await days()).startsWith('- -') && /rest day/.test(await toast()) && (await tiles())[0].toLowerCase() === 'mo rest', 'a rest day keeps its exercises', [await days(), await toast()]);
    await tap('.w7 button:nth-child(1)'); ok(/Push is set aside here, with 2 exercises/.test(await text('#modal')), 'its tile says what is set aside', await text('#modal')); await row('Train Push Again'); ok((await days()).startsWith('Push:cableRow+bench'), 'and trains it again', await days());
    await opts(0); await row('Delete Day'); ok(await kind() === 'confirm' && /2 exercises go/.test(await text('#modal')), 'a day with exercises asks before it goes', await text('#modal')); await row('Delete Day'); ok((await days()).startsWith('- -') && /removed/.test(await toast()), 'deleted', [await days(), await toast()]); await undo(); ok((await days()).startsWith('Push:'), 'Undo brings it back', await days());
  }

  if (run(3)) {
    await be(weeks(3));
    await tap('#view [data-act="schedOpen"]'); await fits('Schedule');
    const pick = async (i, v) => { await P.page.selectOption(`#modal select[data-i="${i}"]`, v); await wait(250); };
    await pick(1, 'd0'); ok(await days() === '- Push:bench+cableRow Legs:backSquat+rdl - Pull:latPulldown+cableLateral - -', 'Push picked for Tuesday moves there', await days());
    ok(await ev(() => document.querySelector('#modal select[data-i="0"]').value) === '' && await kind() === 'sched', 'Monday then reads Rest, the sheet still open');
    await undo(); ok(await days() === START, 'Undo', await days());
    await pick(2, ''); ok((await days()).startsWith('Push:bench+cableRow - - -'), 'Rest picked sets the workout aside', await days()); await undo(); ok(await days() === START, 'Undo again', await days());
    await tap('#modal .seg button:nth-child(2)'); ok(await ev(() => window.__ironlog.state.routines[0].schedule) === 'cycle' && (await texts('#modal .nav')).length === 7, 'In Order, Any Day', await texts('#modal .nav')); await fits('Schedule in order');
    await tap('#modal [aria-label="Remove Day 7, a rest day"]'); await tap('#modal [aria-label="Move Day 3 earlier"]'); ok(await days() === 'Push:bench+cableRow Legs:backSquat+rdl - - Pull:latPulldown+cableLateral -', 'a rest day out, a workout a place earlier', await days());
    await tap('#modal .btn.primary'); ok((await tiles()).join('|').toLowerCase() === '1 push|2 legs|3 rest|4 rest|5 pull|6 rest', 'the week shows its days by number', await tiles());
    ok(/3 workouts every 6 days/.test(await text('.wkp > p')), 'and says how long it is', await text('.wkp > p'));
    await tap('#view [data-act="addDayOpen"]'); await fits('Add a Workout Day'); await P.page.fill('#adName', 'Arms'); await row('Empty'); ok(/ Arms:$/.test(await days()) && !(await kind()), 'a new day, last', await days()); await undo();
    await be(weeks(3)); await tap('#view [data-act="addDayOpen"]'); await row('A Ready-Made Day'); await fits('the ready-made days'); await tap('#modal .gp .nav'); ok(/^Push:\S+ [^-]\S*( \S+)*:\w+/.test(await days()) && /added on Tue/.test(await toast()), 'a ready-made day on the first free weekday', [await days(), await toast()]);
  }

  if (run(4)) {
    await be(weeks(3));
    await tap('#view [data-act="rTemplate"]'); await fits('Choose a Routine'); const all = (await texts('#modal .gp .nav')).length;
    await tap('#modal .chip:nth-of-type(4)'); const four = await texts('#modal .gp .nav'); ok(four.length < all, 'days a week narrows them', [all, four]);
    await tap('#modal [data-act="tplPick"]'); ok(await kind() === 'whenTrain' && (await texts('#modal .gp .nav')).every(x => /:/.test(x)), 'its workouts and their lifts before it is used', await texts('#modal .gp .nav')); await fits('a ready-made routine');
    ok(await ev(() => window.__ironlog.state.routines.length) === 1, 'looking adds nothing');
    await row('Train on These Days'); ok(await ev(() => { const s = window.__ironlog.state; return s.routines.length === 2 && s.activeRoutineId !== 'R'; }) && /is your routine now/.test(await toast()), 'used, the one before kept', await toast());
    ok((await texts('.rsm button')).some(x => /^Three Days 3 days · last used/.test(x)), 'it waits under Other Routines', await texts('.rsm button'));
    await undo(); ok(await ev(() => { const s = window.__ironlog.state; return s.routines.length === 1 && s.activeRoutineId === 'R'; }), 'Undo goes back to it');
    await tap('.wkp-t [data-act="routineOpen"]'); await fits('Options'); await row('Duplicate'); ok(await ev(() => window.__ironlog.state.activeRoutineId) === 'R' && await text('.wkp h3') === 'Three Days (copy)' && !!(await P.page.$('.wkp [data-act="rActive"]')), 'a copy opens, not yet in use', await text('.wkp h3'));
    await tap('.wkp [data-act="rActive"]'); ok(await ev(() => window.__ironlog.state.activeRoutineId) !== 'R' && !(await P.page.$('.wkp [data-act="rActive"]')), 'Use This Routine');
    await tap('.wkp-t [data-act="routineOpen"]'); await row('Delete'); ok(/Three Days takes its place/.test(await text('#modal')), 'deleting the one in use says what takes its place', await text('#modal')); await row('Delete Routine'); ok(await ev(() => window.__ironlog.state.activeRoutineId) === 'R' && await text('.wkp h3') === 'Three Days', 'and it does');
    await tap('.wkp-t [data-act="routineOpen"]'); ok(await ev(() => document.querySelector('#modal [data-act="rDel"]').disabled) && /only routine/.test(await text('#modal')), 'the only routine stays');
  }

  if (run(5)) {
    await be([]);
    await tap('#view [data-act="rTemplate"]'); await row('Build Your Own'); await fits('Build Your Own');
    ok((await texts('#modal .rnf')).join('|') === 'Monday|Wednesday|Friday', 'three workouts to name, by their weekdays', await texts('#modal .rnf'));
    await P.page.fill('#modal [data-nb="0"]', 'Upper'); await tap('#modal .wd7 .chip:nth-child(3)'); await tap('#modal .wd7 .chip:nth-child(5)');
    ok((await texts('#modal .rnf')).join('|') === 'Monday' && await ev(() => document.querySelector('#modal [data-nb="0"]').value) === 'Upper', 'days taken off keep the names typed', await texts('#modal .rnf'));
    await tap('#modal .wd7 .chip:nth-child(2)'); ok((await texts('#modal .rnf')).join('|') === 'Monday|Tuesday', 'and a day put on asks for its name'); await tap('#modal .wd7 .chip:nth-child(2)');
    await tap('#modal [data-act="mClose"]'); ok(await kind() === 'routineNew', 'a tap on ✕ keeps what was typed'); await row('Create');
    ok(await days() === 'Upper: - - - - - -' && await text('.wkp h3') === 'My Routine' && !!(await P.page.$('.pd .pb [data-act="pickDay"]')), 'made, its first workout open for exercises', [await days(), await text('.wkp h3')]);
    await tap('.pd .pb [data-act="pickDay"]'); await P.page.fill('#pickQ', 'bench'); await wait(150); await tap('#modal .nav.lb .ib'); await tap('#modal [data-act="mClose"]'); await tap('.wkp [data-act="rActive"]');
    ok(await text('.wkp > p') === '1 workout a week · 3 sets', 'one workout is said as one', await text('.wkp > p'));
    const today = await ev(() => { const L = window.__ironlog; L.ui.tab = 'today'; L.render(); return document.getElementById('view').innerText; }); ok(!/\b1 (sessions|workouts)\b/.test(today), 'on Today too', today.slice(0, 400)); await ev(() => { window.__ironlog.ui.tab = 'program'; window.__ironlog.render(); });
  }

  if (run(6)) {
    await be(weeks(3));
    await openDay(0); await tap('.pd .pb [data-act="pickDay"]'); ok(await text('#modal h3') === 'Add to Push', 'the library over the day it adds to', await text('#modal h3')); await fits('the library');
    ok((await texts('#modal .gl')).join('|').toLowerCase() === 'recent|most common|all others', 'the lifts logged last first', await texts('#modal .gl'));
    const tag = await ev(() => [...document.querySelectorAll('#modal .nav.lb')].filter(x => /In This Day/.test(x.innerText)).map(x => x.querySelector('b').textContent)); ok(new Set(tag).size === 2, 'what the day has already is marked', tag);
    await tap('#modal [data-act="libPart"][data-v="Chest"]'); { const at = await ev(() => [...document.querySelectorAll('#modal .nav.lb .a b + span')].map(x => x.textContent.split(' · ')[0])); ok(at.length > 3 && at.every(x => x === 'Chest'), 'a part of the body narrows it', at); }
    await tap('#modal .nav.lb:nth-of-type(2) .ib'); ok(await kind() === 'picker' && /added to Push/.test(await toast()) && /^Push:bench\+cableRow\+\w+/.test(await days()), 'added, the sheet still open for the next', [await days(), await toast()]);
    await undo(); ok(await days() === START && await kind() === 'picker', 'Undo from there too', await days());
    await tap('#modal [data-act="libPart"][data-v="Chest"]'); await tap('#modal .nav.lb .a'); ok(await kind() === 'libOne' && /Add to Push/.test(await text('#modal')), "a lift's name opens it", await text('#modal')); await fits('one lift');
    await row('Edit Exercise'); ok(await kind() === 'exEdit', 'to change it'); await tap('#modal [data-act="mCancel"]'); ok(await kind() === 'libOne', 'Cancel comes back to it', await kind()); await tap('#modal [data-act="mClose"]'); ok(await kind() === 'picker', 'and ✕ to the library');
    await P.page.fill('#pickQ', 'Zercher March'); await wait(150); await row('Create “Zercher March”'); ok(await kind() === 'exEdit' && await ev(() => document.querySelector('#modal [data-ebind="name"]').value) === 'Zercher March', 'a name not found is made'); await P.page.selectOption('#modal [data-ebind="primary"]', 'quads'); await tap('#modal [data-act="exSave"]'); ok(await kind() === 'picker' && /c_/.test(await days()), 'made, added, and back in the library', [await kind(), await days()]);
    await P.page.fill('#pickQ', ''); await wait(150); await tap('#modal [data-act="libPart"][data-v="Yours"]'); ok((await texts('#modal .nav.lb b')).join() === 'Zercher March', 'Yours holds it', await texts('#modal .nav.lb b'));
    await tap('#modal .nav.lb .a'); await row('Delete'); ok(await kind() === 'confirm' && /Your routines and past workouts keep it/.test(await text('#modal')), 'deleting one in a routine says it stays there', await text('#modal')); await row('Delete'); ok(await kind() === 'picker' && /deleted/.test(await toast()), 'gone, and back in the library', [await kind(), await toast()]);
    await tap('#modal [data-act="mClose"]');
    await tap(LIB + '>summary'); await fits('Exercise Library'); await P.page.selectOption(LIB + ' [data-mbind="day"]', '4'); await wait(150); await P.page.fill('#libQ', 'curl'); await wait(150); await tap('#bLib .nav.lb .ib'); ok(/added to Pull/.test(await toast()), 'from Plan it adds to the day picked', await toast());
    await tap(LIB + ' [data-act="libMore"]'); await P.page.selectOption(LIB + ' [data-mbind="e"]', 'dumbbell'); await wait(150); await fits('More Filters'); ok((await texts('#bLib .nav.lb .a')).every(x => /Dumbbell/.test(x)), 'by equipment too'); await tap(LIB + ' [data-act="libMore"]'); ok(!(await P.page.$(LIB + ' [data-mbind="e"]')) && (await texts('#bLib .nav.lb .a')).some(x => !/Dumbbell/.test(x)), 'folded, they let go');
    // Names that answer the search come first, above those with the letters inside a word, and above those found by a name and a muscle together; a muscle typed lists its common lifts first.
    for (const [q, first] of [['trap bar', 'Trap Bar Deadlift'], ['chin', 'Chin-Up'], ['chest', 'Barbell Bench Press']]) { await P.page.fill('#libQ', q); await wait(200); const got = await texts('#bLib .nav.lb b'); ok(got[0] === first && got.length > 1, `"${q}" finds ${first} first`, got); }
    // Its list is in view with it, as in 3.0's sheet: as it opens, as its search is tapped at the foot of the screen, and as a part of the body is chosen; and typing never moves the search.
    const seen = () => ev(() => { const bar = document.getElementById('tabs').getBoundingClientRect().top || innerHeight, box = document.getElementById('bLib').getBoundingClientRect(); return [...document.querySelectorAll('#bLib .nav.lb')].filter(x => { const r = x.getBoundingClientRect(); return r.top >= box.top - 1 && r.bottom <= Math.min(bar, box.bottom) + 1; }).length; });
    const searchAt = () => ev(() => Math.round(document.getElementById('libQ').getBoundingClientRect().top));
    const low = async sel => { await ev(s => { const pg = document.getElementById('page'), e = document.querySelector(s); pg.scrollTop += e.getBoundingClientRect().bottom - document.getElementById('tabs').getBoundingClientRect().top + 8; }, sel); await wait(200); };
    await be(weeks(3)); await ev(s => { const d = document.querySelector(s); if (d.open) d.querySelector('summary').click(); }, LIB); await wait(400);
    await low(LIB + '>summary'); await P.page.tap(LIB + '>summary'); await wait(900); ok(await seen() >= 4, 'opened at the foot of the screen, it comes up with its list in view', [await seen(), await searchAt()]);
    await P.page.fill('#libQ', ''); await ev(() => document.activeElement.blur()); await wait(300); await low('#libQ'); { const from = await searchAt(); await P.page.tap('#libQ'); await wait(500); const at = await searchAt(); await P.page.keyboard.type('curl', { delay: 40 }); await wait(400); if (process.env.SHOT) await P.page.screenshot({ path: '/tmp/lib.png' }); ok(from > 600 && await seen() >= 4 && await searchAt() === at, 'its search tapped there too, and it stays where it is as a word is typed', [from, at, await searchAt(), await seen()]); await P.page.keyboard.type(' zz', { delay: 40 }); await wait(400); ok(await searchAt() === at && await ev(() => !document.querySelector('#bLib .nav.lb')), 'nor as nothing is left of the list', [at, await searchAt()]); }
    await P.page.fill('#libQ', ''); await wait(200); await low(LIB + ' .flt'); await P.page.tap(LIB + ' [data-act="libPart"][data-v="Chest"]'); await wait(900); ok(await seen() >= 4, 'and a part of the body chosen there', [await seen(), await searchAt()]); await P.page.tap(LIB + ' [data-act="libPart"][data-v="Chest"]'); await wait(300);
    // The library on Plan (3.1): one list with the sheet's, in place, and what it adds to is the day open above it.
    const top = () => ev(() => document.getElementById('bLib').getBoundingClientRect().top);
    await openDay(0); await P.page.evaluate(s => document.querySelector(s).scrollIntoView({ block: 'center' }), '#bLib'); await wait(200);
    ok(await ev(s => document.querySelector(s + ' [data-mbind="day"]').value, LIB) === '0', 'it adds to the day open'); const y = await top(), n = (await days()).split(' ')[0];
    await tap('#bLib .nav.lb:nth-of-type(3) .ib'); ok((await days()).split(' ')[0].startsWith(n + '+') && Math.abs(await top() - y) < 2, '"+" adds it there and leaves the library under the finger', [await days(), y, await top()]); await undo();
    await tap('#bLib .nav.lb .a'); ok(await kind() === 'libOne' && /Add to Push/.test(await text('#modal')), "a lift's name opens it", await text('#modal')); await tap('#modal [data-act="pickDo"]'); ok(!(await kind()) && /added to Push/.test(await toast()), 'added from it, back on Plan', [await kind(), await toast()]); await undo();
    await P.page.fill('#libQ', 'Sled March'); await wait(150); await tap('#bLib [data-act="exNewFromPicker"]'); await tap('#modal [data-act="mCancel"]'); ok(!(await kind()) && await ev(() => document.getElementById('libQ').value) === 'Sled March', 'a new one canceled goes back to Plan, the search as it was', await kind());
    await tap('#bLib [data-act="exNewFromPicker"]'); await P.page.selectOption('#modal [data-ebind="primary"]', 'quads'); await tap('#modal [data-act="exSave"]'); ok(!(await kind()) && /^Push:\S*\+c_/.test(await days()), 'made, it goes on the day open', [await kind(), await days()]);
  }

  if (run(7)) {
    const lat = { cableLateral: null };
    await be([...weeks(6).slice(0, -6), ...weeks(2, lat)]); await openDay(4);
    ok(/^Skipped 2 of the last 6 times Swap Remove$/.test(await text('.pd .skp') || '') && (await P.page.$$('.pd .skp')).length === 1, 'left out of 2 of the last 6 workouts', await text('.pd .skp'));
    await tap('.skp [data-act="iDel"]'); ok(!/cableLateral/.test(await days()), 'one tap takes it out', await days()); await undo();
    await tap('.skp [data-act="iSwap"]'); ok(await kind() === 'picker' && /closest matches/i.test((await texts('#modal .gl')).join()), 'or opens the closest lifts to swap in', await texts('#modal .gl')); await tap('#modal .gp .nav'); ok(!(await P.page.$('.pd .skp')) && /^Push:\S+ - Legs:\S+ - Pull:latPulldown\+(?!cableLateral)\w+/.test(await days()), 'swapped, nothing is said', await days());
    await be([...weeks(6).slice(0, -3), ...weeks(1, lat)]); await openDay(4); ok(!(await P.page.$('.pd .skp')), 'once is nothing to say');
    await be([...weeks(6).slice(0, -6), ...weeks(2, { cableLateral: 'dbLateral' })]); await openDay(4); ok(!(await P.page.$('.pd .skp')), 'a dumbbell raise done in its place is not leaving it out', await text('.pd .skp'));
  }

  if (P.errors && P.errors.length) ok(false, 'no error on the page', P.errors.slice(0, 4));
  await P.browser.close();
  console.log(fails.length ? `${fails.length} FAILED` : 'ALL PASS');
  process.exit(fails.length ? 1 : 0);
})().catch(e => { console.log('FAIL the suite stopped:', e.message.slice(0, 700)); process.exit(1); });
