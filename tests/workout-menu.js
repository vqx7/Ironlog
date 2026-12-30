// What a workout's menus change (3.0), as a lifter uses them.
//   1  "Workout": its rows for a workout in progress, a past one and an edit; its date, reps in reserve and rest timer.
//   2  "How Do You Feel?", and the lighter workout it offers.
//   3  "Limited Equipment" in a workout: only lifts not begun change, for that workout alone, with Undo.
//   4  A lift's note: how it is set up is kept with what it is done on, the day's own with the day.
//   5  "Type or Dictate" shows what it reads before anything is logged.
//   6  Discard: nothing entered goes at once; typed reps ask first and come back with Undo; sets done go to Recently Deleted, and out of there again
//      with Undo; an edit leaves its saved workout as it was; another workout started in its place keeps its sets too.
//   7  "Swap For" is first in a lift's menu (3.1), with its three closest lifts: two taps swap it, for that workout alone, with Undo; "Another Lift"
//      opens the whole list with the same three on top. A lift with sets logged keeps them. Fails on 3.0, where a swap was four taps.
// MENU_ONLY=1,3 runs some sections.
const { open, setPlan } = require('./h');
const fails = [];
const ok = (c, m, x) => { if (!c) { fails.push(m); console.log('FAIL', m, x !== undefined ? JSON.stringify(x).slice(0, 900) : ''); } else console.log('ok  ', m); return !!c; };
const FILE = process.argv[2] || 'index.html';
const ONLY = process.env.MENU_ONLY ? process.env.MENU_ONLY.split(',') : null;
const run = n => !ONLY || ONLY.includes(String(n));
const wait = ms => new Promise(r => setTimeout(r, ms));
const LB = 0.45359237, TODAY = '2026-12-16';
const S = (w, r) => ({ w: w * LB, r, rir: null, warm: false, drop: false, u: 'lb' });
const it = (exId, sets, lo, hi, x = {}) => ({ uid: 'i' + exId, exId, sets, repMin: lo, repMax: hi, rir: 2, rest: 90, ss: null, ...x });
const BASE = [it('bench', 3, 8, 10), it('cableRow', 3, 8, 12), it('cableLateral', 2, 12, 15)];
const LAST = [['bench', [[185, 8], [185, 8], [185, 8]]], ['cableRow', [[140, 11], [140, 10], [140, 10]]], ['cableLateral', [[15, 13], [15, 13]]]];
const sess = (date, lifts) => ({ id: 's' + date, date, t: Date.parse(date + 'T18:00:00Z'), dayName: 'Upper', routineId: 'R', dayId: 'd0', durMin: 60, notes: '',
  ex: lifts.map(([exId, sets]) => { const p = BASE.find(i => i.exId === exId); return { exId, note: '', rr: [p.repMin, p.repMax], ps: p.sets, sets: sets.map(s => S(...s)) }; }) });

(async () => {
  const P = await open(FILE, { w: 390, h: 844, touch: true, clock: TODAY + 'T10:00:00' });
  P.page.setDefaultTimeout(6000);
  const ev = (f, a) => P.page.evaluate(f, a);
  const be = async (sessions, more = {}) => {
    await ev(([items, sessions, more]) => {
      const L = window.__ironlog, st = L.state;
      Object.assign(st.settings, { onboarded: true, unit: 'lb', rirMode: 'off', timerMode: 'off', autoDone: false }, more.settings || {});
      for (const e of st.exercises) for (const k of ['machines', 'machineSet']) delete e[k];
      const day = (id, name, items) => ({ id, name, items, ...(items.length ? {} : { rest: true }) });
      Object.assign(st, { routines: [{ id: 'R', name: 'Plan', schedule: 'rotation', days: [day('d0', 'Upper', more.items || items), day('d1', 'Rest', []), day('d2', 'Lower', [{ ...items[0], uid: 'x1', exId: 'legPress' }])] }], activeRoutineId: 'R', sessions, cardio: [], breaks: [], bodyweights: [], measurements: [], injuries: [], draft: null, trash: [] });
      L.ACT.altGo({ dataset: {} }); L.state = L.normalize(st); Object.assign(L.ui, { tab: 'today', todayDay: null, eqLast: null, away: null }); L.invalidate(); L.saveNow(); L.render();
    }, [BASE, sessions, more]);
  };
  const base = () => [sess('2026-12-02', LAST), sess('2026-12-09', LAST)];
  const start = async (more, s = base()) => { await be(s, more); await ev(() => window.__ironlog.ACT.startSession({ dataset: { day: '0' } })); await wait(300); };
  const text = sel => ev(s => { const e = document.querySelector(s); return e ? e.innerText.replace(/\s+/g, ' ').trim() : null; }, sel);
  const tap = async (sel, ms = 300) => { await P.page.click(sel); await wait(ms); };
  const kind = () => ev(() => window.__ironlog.ui.modal && window.__ironlog.ui.modal.kind);
  const menu = () => tap('#view [data-act="wkMenu"]');
  const rows = () => ev(() => [...document.querySelectorAll('#modal .nav b, #modal .stk b, #modal .mg .btn')].map(x => x.textContent.trim()));
  const draft = f => ev(f);
  const tick = async (b, s) => { if (!await P.page.$(`.sg [data-act="sDone"][data-b="${b}"][data-s="${s}"]`)) await ev(b => window.__ironlog.ACT.bOpen({ dataset: { b: String(b) } }), b); await tap(`.sg [data-act="sDone"][data-b="${b}"][data-s="${s}"]`, 150); };
  const lifts = () => draft(() => window.__ironlog.state.draft.ex.map(b => b.exId).join(' '));
  const toast = () => text('#toast');
  const undo = () => tap('#toast button');

  if (run(1)) {
    await start(); await menu(); let r = await rows();
    ok(r.join() === "Short on Time,Limited Equipment,How Do You Feel?,Same as Last Time,Date,Bodyweight,Reps in Reserve,Rest Timer,Save for Later,Discard", 'a workout in progress: what changes today, then the workout', r);
    const small = await ev(() => [...document.querySelectorAll('#modal button.nav, #modal label.nav, #modal .btn, #modal .seg button')].filter(x => x.getBoundingClientRect().height < 44).map(x => x.textContent.trim() + ' ' + x.getBoundingClientRect().height)), sh = await ev(() => { const s = document.querySelector('#modal .sheet'); return [s.scrollWidth, s.clientWidth]; });
    ok(!small.length && sh[0] <= sh[1], 'nothing on it is too small to tap or runs off its side', [small, sh]);
    await tap('#modal .swt'); ok(await draft(() => window.__ironlog.state.settings.rirMode) === 'on' && await kind() === 'wkmenu' && await ev(() => document.querySelector('#modal .swt').getAttribute('aria-checked') === 'true'), 'Reps in Reserve turns on in place');
    await tap('#modal .swt'); await ev(() => { window.__ironlog.state.settings.rirMode = 'cal'; window.__ironlog.render(); }); await tap('#modal .swt'); await tap('#modal .swt');
    ok(await draft(() => window.__ironlog.state.settings.rirMode) === 'cal', 'off and on again keeps how they were used');
    await tap('#modal .seg button:nth-child(1)'); ok(await draft(() => window.__ironlog.state.settings.timerMode) === 'auto' && await kind() === 'wkmenu', 'the rest timer is set there too');
    await P.page.fill('#modal [data-bind="draftDate"]', '2026-12-14'); await wait(300);
    ok(await draft(() => window.__ironlog.state.draft.date) === '2026-12-14', 'so is the date');
    await start(); await menu(); await tap('#modal [data-op="wkSame"]');
    ok(await kind() === null && /Filled in from Dec 9/.test(await toast()) && !await P.page.$('.xrep'), '"Same as Last Time" fills in and asks for nothing more', await toast());
    await undo(); ok(await draft(() => !window.__ironlog.state.draft.ex.some(b => b.same)), 'Undo takes it back');
    await ev(() => { const L = window.__ironlog; L.act(() => { L.state.draft.past = true; }, { inProgress: true }); L.render(); }); await menu(); r = await rows();
    ok(r.join() === 'Same as Last Time,Bodyweight,Reps in Reserve,Save for Later,Discard', 'a past workout has none of what only a workout in progress can use', r);
    await be(base()); await ev(() => window.__ironlog.ACT.histEdit({ dataset: { id: 's2026-12-09' } })); await wait(300); await menu(); r = await rows();
    ok(r.join() === 'Bodyweight,Reps in Reserve,Save for Later,Cancel Edit', 'nor an edit, whose last button leaves it', r);
  }
  if (run(2)) {
    await start(); await menu(); await tap('#modal [data-op="chkOpen"]');
    ok(await text('#chkH') === 'How Do You Feel?' && await ev(() => [...document.querySelectorAll('#modal .stk')].map(x => x.innerText.replace(/\s+/g, ' ').trim()).join('|')) === 'Sleep Low OK Good|Soreness Sore OK Fresh|Energy Low OK Good', 'three questions, each one tap', await text('#modal .sheet'));
    const pick = (k, v) => tap(`#modal [data-k="${k}"][data-v="${v}"]`, 150);
    await pick('sleep', 1); await pick('sleep', 1); ok(await draft(() => window.__ironlog.state.draft.chk === undefined), 'a second tap takes an answer back');
    await pick('sleep', 1); await pick('joints', 1); await pick('energy', 3); ok(await kind() === 'checkin', 'it stays open until Done'); await tap('#modal .btn.primary');
    ok(await kind() === null && /Sounds like a rough day/.test(await text('#readyCard')), 'two low answers offer a lighter workout', await text('#readyCard'));
    await menu(); ok((await text('#modal .sheet')).includes('sleep low, soreness sore, energy good'), 'the menu says what was answered'); await tap('#modal .sheet-h button');
    await tick(0, 0); await tap('#readyCard [data-act="makeLight"]');
    ok(await draft(() => window.__ironlog.state.draft.ex.map(b => !!b.light).join()) === 'false,true,true', 'and it changes only the lifts not begun');
  }
  if (run(3)) {
    await start(); await tick(0, 0); const was = await lifts(); await menu(); await tap('#modal [data-op="eqNow"]');
    for (const k of ['barbell', 'cable']) await tap(`#modal [data-act="eqToggle"][data-k="${k}"]`, 120);
    const said = await text('#modal .sheet'); ok(!/Bench Press →/.test(said) && /Seated Cable Row →/.test(said) && /Change 2 Exercises/.test(said) && /for this workout only/.test(said), 'a lift begun stays; the ones not begun show what they become', said);
    await tap('#modal [data-act="eqUse"]'); const now = await lifts();
    ok(now.split(' ')[0] === 'bench' && now.split(' ').length === 3 && !/cableRow|cableLateral/.test(now), 'and they change', now);
    ok(await draft(() => { const d = window.__ironlog.state.draft; return d.ex[1].swappedFrom === 'cableRow' && !d.equip.includes('cable') && d.ex[1].sets.length === 3 && d.ex.every(b => window.__ironlog.EX(b.exId).equip !== 'cable'); }), 'same sets, on equipment the gym has, which "Swap" and "Pick for Me" then keep to');
    ok(await draft(() => window.__ironlog.state.routines[0].days[0].items.map(i => i.exId).join(' ')) === was, 'the plan is untouched');
    await undo(); ok(await lifts() === was && await draft(() => !window.__ironlog.state.draft.equip), 'Undo puts them back');
    await menu(); await tap('#modal [data-op="eqNow"]'); await tap('#modal [data-act="eqToggle"][data-k="cable"]'); await tap('#modal [data-act="eqUse"]');
    await ev(() => { const L = window.__ironlog; L.act(() => { for (const b of L.state.draft.ex) for (const s of b.sets) { s.w = 20; s.r = 9; s.done = true; } L.state.draft._rampAsked = true; }, { inProgress: true }); L.render(); });
    await tap('[data-act="finish"]', 600); ok(await kind() === 'recap' && !await P.page.$('#modal .ask3'), 'so the recap does not ask to keep the swaps', await text('#modal .sheet'));
  }
  if (run(4)) {
    await start(); await tap('[data-act="bNote"][data-b="0"]'); ok(await text('#ntH') === 'Note' && /Every Time.*Only Today.*\+ Picture/.test(await text('#modal .sheet')), 'two notes and a picture', await text('#modal .sheet'));
    await P.page.fill('#mcSet', 'Rack at 12,  wide grip'); await P.page.fill('#mNote', 'Left shoulder tight'); await tap('[data-act="noteSave"]');
    let v = await text('#blk-0'); ok(/Setup: Rack at 12, wide grip/.test(v) && /Left shoulder tight/.test(v) && /Setup saved/.test(await toast()), 'both on the card', v);
    await undo(); v = await text('#blk-0'); ok(!/Rack at 12/.test(v) && !/Left shoulder/.test(v), 'Undo takes back what that tap saved', v);
    await tap('[data-act="bNote"][data-b="0"]'); await P.page.fill('#mcSet', 'Rack at 12'); await P.page.fill('#mNote', 'Left shoulder tight'); await tap('[data-act="noteSave"]');
    await tick(0, 0); await ev(() => { window.__ironlog.state.draft._rampAsked = true; }); await tap('[data-act="finish"]'); await tap('#modal [data-act="finSave"]', 500);
    const next = async () => { await ev(() => { const L = window.__ironlog; L.ACT.altGo({ dataset: {} }); L.ACT.startSession({ dataset: { day: '0' } }); }); await wait(300); return text('#blk-0'); };
    v = await next(); ok(/Setup: Rack at 12/.test(v) && /Your note from Dec 16: Left shoulder tight/.test(v), 'next time: the setup, and that day\'s note', v);
    await tap('[data-act="bNote"][data-b="0"]'); await P.page.fill('#mNote', 'Shoulder fine'); await tap('[data-act="noteSave"]');
    v = await text('#blk-0'); ok(/Setup: Rack at 12/.test(v) && /Shoulder fine/.test(v) && !/Left shoulder/.test(v), 'until another is written', v);
    await tap('[data-act="bNote"][data-b="0"]'); await P.page.fill('#mcSet', ''); await tap('[data-act="noteSave"]'); ok(!/Setup:/.test(await text('#blk-0')), 'cleared, it is gone');
  }
  if (run(5)) {
    const quick = async b => { await tap(`[data-act="bMenu"][data-b="${b}"]`); await tap('#modal [data-op="bQuick"]'); };
    const sets = b => ev(b => window.__ironlog.state.draft.ex[b].sets.map(s => [s.w == null ? null : Math.round(s.w / 0.45359237), s.r, !!s.done, s.pt || 0].join('/')).join(' '), b);
    await start(); await quick(0); ok(await text('#qRead') === null && /Nothing saves until you tap/.test(await text('#modal .sheet')), 'nothing read before anything is typed');
    const was = await sets(0); await P.page.locator('#qTxt').pressSequentially('205'); await wait(100); ok(await text('#qRead') === null, 'a load typed so far is no set yet');
    await P.page.locator('#qTxt').pressSequentially(' x 5, 175 x 10, 10, 9'); await wait(150);
    ok(await text('#qRead') === '4 sets: 205×5, 175×10, 175×10, 175×9' && await sets(0) === was, 'it says what it reads, and nothing is logged', [await text('#qRead'), await sets(0)]);
    await tap('[data-act="qFill"]'); ok(await sets(0) === '205/5/true/0 175/10/true/0 175/10/true/0 175/9/true/0', '"Fill In" logs them as they were read', await sets(0));
    await undo(); ok(await sets(0) === was, 'and Undo takes them back', await sets(0));
    await quick(0); await P.page.fill('#qTxt', '175 x 8 plus 4 partials\n165 x 9'); await wait(150); ok(/^2 sets: 175×8 .*4.*165×9$/.test(await text('#qRead')), 'a line to a set, half reps too', await text('#qRead'));
    await P.page.fill('#qTxt', 'hello'); await wait(100); await tap('[data-act="qFill"]'); ok(/can't be read/.test(await text('#modal [role="alert"]')) && await sets(0) === was, 'what can\'t be read says so, with an example', await text('#modal .sheet'));
    await P.page.locator('#qTxt').pressSequentially('!'); await wait(100); ok(!await P.page.$('#modal [role="alert"]'), 'until it is typed in again');
    await start({ items: [it('bench', 4, 8, 10, { sp: setPlan('1x5 top, 3x8-10') })] }); await quick(0); await P.page.fill('#qTxt', '5, 9, 9'); await wait(150);
    const read = await text('#qRead'); await tap('[data-act="qFill"]'); const got = `${await sets(0)} ${await sets(1)}`;
    const w = got.split(' ').map(x => x.split('/')); ok(/^3 sets:/.test(read) && read.replace('3 sets: ', '').split(', ').every((x, i) => x === `${w[i][0]}×${w[i][1]}`) && w[0][0] !== w[1][0], 'reps alone on a plan of several kinds of sets each take their own load, shown first', [read, got]);
  }
  if (run(6)) {
    const D = '#view [data-act="discard"]', gone = () => draft(() => window.__ironlog.state.draft === null), trash = () => draft(() => window.__ironlog.state.trash.map(t => t.kind + ' ' + (t.kind === 'session' ? t.data.ex.map(b => b.exId + ' ' + b.sets.length).join(' ') : t.data.min)));
    await start(); await tap(D); ok(await gone() && await toast() === 'Workout discarded' && !(await trash()).length, 'nothing entered: it goes at once', await toast());
    await start(); await P.page.fill('.sg input[data-b="0"][data-s="0"][data-f="r"]', '7'); await wait(100); await tap(D);
    ok(!await gone() && await text('#modal h3') === 'Discard This Workout?', 'typed and not done: it asks first, since a tap never loses what the lifter put in', await text('#modal .sheet'));
    await tap('#modal [data-act="mOk"]'); ok(await gone() && /Undo/.test(await toast()) && !(await trash()).length, 'then it goes, with Undo', await toast()); await undo(); ok(await draft(() => window.__ironlog.state.draft && window.__ironlog.state.draft.ex[0].sets[0].r === 7), 'which brings it back as it was');
    await start(); await tick(0, 0); await tick(0, 1); await tap(D); ok(await text('#modal h3') === 'Discard This Workout?' && /^Discard This Workout\? 2 sets go with it\. It stays in Recently Deleted for 30 days\./.test(await text('#modal .sheet')), 'with sets done it asks, and says where they go', await text('#modal .sheet'));
    await tap('#modal [data-act="mAlt"]'); ok(!await gone() && await kind() === null, '"Keep Going" goes back');
    await tap(D); await tap('#modal [data-act="mOk"]'); ok(await gone() && (await trash()).join() === 'session bench 2', 'discarded, its two sets are in Recently Deleted', await trash());
    ok(await draft(() => !window.__ironlog.state.sessions.some(s => s.date === '2026-12-16')), 'and count for nothing');
    await undo(); ok(await draft(() => window.__ironlog.state.draft && window.__ironlog.state.draft.ex[0].sets.filter(s => s.done).length === 2) && !(await trash()).length, 'Undo opens it again and takes them out of there', await trash());
    await tap(D); await tap('#modal [data-act="mOk"]'); const id = await draft(() => window.__ironlog.state.trash[0].id); await ev(id => window.__ironlog.ACT.restore({ dataset: { id, k: 'session' } }), id); await wait(200);
    ok(await draft(() => { const s = window.__ironlog.state.sessions.find(s => s.date === '2026-12-16'); return s && s.ex[0].exId === 'bench' && s.ex[0].sets.length === 2 && s.ex[0].ps === 3 && s.dayId === 'd0'; }) && !(await trash()).length, 'restored from there it is a workout of that day', await draft(() => window.__ironlog.state.sessions.slice(-1)));
    await start(); await ev(() => { const L = window.__ironlog; L.act(() => { L.state.draft.cardio = [{ id: 'c1', kind: 'run', min: 20 }]; }, { inProgress: true }); L.render(); }); await tap(D); ok(/Its cardio goes with it/.test(await text('#modal .sheet')), 'cardio alone is asked about'); await tap('#modal [data-act="mOk"]'); ok((await trash()).join() === 'cardio 20', 'and kept there', await trash());
    await start(); await tick(0, 0); await ev(() => window.__ironlog.ACT.startSession({ dataset: { day: '2' } })); await wait(300); const q = await text('#modal .sheet');
    if (await kind() === 'confirm') { ok(/Recently Deleted for 30 days/.test(q), 'started over by another workout, it says the same', q); await tap('#modal [data-act="mOk"]'); ok((await trash()).join() === 'session bench 1' && await lifts() === 'legPress', 'and its set is kept', await trash()); }
    else ok(/Your workout is open/.test(await toast()) && await lifts() === 'bench cableRow cableLateral', 'with a workout open, starting another opens that one', await toast());
    await be(base()); await ev(() => window.__ironlog.ACT.histEdit({ dataset: { id: 's2026-12-09' } })); await wait(300); await tap(D); ok(await gone() && /No changes/i.test(await toast()), 'an edit with nothing changed closes', await toast());
    await ev(() => window.__ironlog.ACT.histEdit({ dataset: { id: 's2026-12-09' } })); await wait(300); await P.page.fill('.sg input[data-b="0"][data-s="0"][data-f="r"]', '3'); await wait(100); await tap(D);
    ok(await text('#modal h3') === 'Discard Your Changes?', 'one with changes asks'); await tap('#modal [data-act="mOk"]'); ok(await gone() && await draft(() => window.__ironlog.state.sessions.find(s => s.id === 's2026-12-09').ex[0].sets[0].r === 8) && !(await trash()).length, 'and its saved workout is as it was');
  }
  if (run(7)) {
    const near = () => ev(() => [...document.querySelectorAll('#modal [data-op="bSwapTo"]')].map(b => b.innerText.trim())), first = () => ev(() => { const h = document.querySelector('#modal h4'); return h ? h.innerText.toUpperCase() : null; });
    const lift = () => ev(() => { const b = window.__ironlog.state.draft.ex[0]; return { id: b.exId, name: document.querySelector('#blk-0 h3 .nm').innerText.toUpperCase(), planned: b.sets.length, from: b.swappedFrom || null }; }), plan = () => ev(() => window.__ironlog.state.routines[0].days[0].items.map(i => i.exId).join(' '));
    await start(); await tap('#blk-0 [data-act="bMenu"]'); const three = await near();
    ok(await first() === 'SWAP FOR' && three.length === 3 && new Set(three).size === 3 && !three.some(n => /^Barbell Bench Press$/i.test(n)), '7. "Swap For" comes first in a lift\'s menu, with three other lifts by name', [await first(), three]);
    const works = await ev(() => { const L = window.__ironlog; return [...document.querySelectorAll('#modal [data-op="bSwapTo"]')].map(b => L.EX(b.dataset.ex).primary); }); ok(works.every(m => m === 'chest'), '7. each for the same muscle', works);
    const small = await ev(() => [...document.querySelectorAll('#modal [data-op="bSwapTo"],#modal [data-op="bSwap"]')].filter(b => b.getBoundingClientRect().height < 44).length); ok(!small, '7. each big enough to tap', small);
    await tap('#modal [data-op="bSwapTo"]'); let now = await lift(); ok(now.name === three[0].toUpperCase() && now.from === 'bench' && now.planned === 3 && await kind() === null, '7. one tap there swaps it, its 3 sets kept: two taps in all', now);
    ok(await plan() === 'bench cableRow cableLateral', '7. the plan keeps its own lift', await plan()); ok(/Undo/.test(await toast()), '7. with Undo', await toast()); await undo(); now = await lift(); ok(now.id === 'bench' && !now.from, '7. which puts it back', now);
    await tap('#blk-0 [data-act="bMenu"]'); await tap('#modal [data-op="bSwap"]'); const top = await ev(() => { const g = document.querySelector('#modal #pickList .gp'); return g ? [...g.querySelectorAll('b')].map(b => b.innerText.trim()) : null; });
    ok(JSON.stringify(top) === JSON.stringify(three), '7. "Another Lift" opens the list, the same three on top', top); await ev(() => window.__ironlog.ACT.mClose()); await wait(150);
    await tick(0, 0); await tap('#blk-0 [data-act="bMenu"]'); await tap('#modal [data-op="bSwapTo"]'); const both = await ev(() => window.__ironlog.state.draft.ex.map(b => b.exId + ' ' + b.sets.filter(s => s.done).length + '/' + b.sets.length)); 
    ok(both[0] === 'bench 1/1' && /^\w+ 0\/2$/.test(both[1]) && both.length === 4 && /added for your sets left\. The ones you did stay on Barbell Bench Press\./.test(await toast()), '7. with a set logged, the lift swapped in takes the 2 left and the one done stays', [both, await toast()]);
    // Swapped after its warm-up alone: what was done stays with it, with nothing left to mark there and nothing said of it at the end.
    await start(); await tap('#blk-0 [data-act="bMenu"]'); await tap('#modal [data-op="wAdd"]'); await P.page.fill('#blk-0 [data-f="w"][data-s="0"]', '45'); await wait(150);
    await tap('#blk-0 [data-act="bMenu"]'); await tap('#modal [data-op="equipOpen"]'); const step = await ev(() => { const L = window.__ironlog, b = L.state.draft.ex[0], w = document.querySelector('#blk-0 [data-f="w"][data-s="1"]'); return [document.getElementById('modal').innerText.match(/Next step up from (\S+)/)?.[1], w.value || w.placeholder, b.sets[0].warm]; });
    ok(step[0] === step[1] && step[2], '7. "Next step up" in Weight and Equipment is from the working weight, on the warm-up too', step); await ev(() => window.__ironlog.ACT.mClose()); await wait(150); await tick(0, 0);
    await tap('#blk-0 [data-act="bMenu"]'); await tap('#modal [data-op="bSwapTo"]'); await ev(() => window.__ironlog.ACT.bOpen({ dataset: { b: '0' } })); await wait(200);
    ok(await ev(() => !!document.querySelector('#blk-0 [data-act="sDone"]') && !document.querySelector('#blk-0 [data-act="markAll"]')), '7. a lift swapped after its warm-up has nothing left to mark done', await text('#blk-0'));
    await ev(() => window.__ironlog.ACT.bOpen({ dataset: { b: '1' } })); await wait(200); await tap('#blk-1 [data-act="markAll"]'); await tap('#view [data-act="finish"]'); if (await kind() === 'finish') await tap('#modal [data-act="finSave"]', 500);
    ok(await kind() === 'recap' && !/^Barbell Bench Press$/m.test(await ev(() => document.querySelector('#modal').innerText.split(/changed today/i)[0])), '7. and is no blank line in the recap', await text('#modal')); await ev(() => window.__ironlog.ACT.mClose()); await wait(200);
    // A lift swapped far down the page is in sight afterward, its name included.
    await P.page.setViewportSize({ width: 390, height: 667 });
    for (const [foot, why] of [[true, 'from the foot of its card'], [false, 'at the foot of the screen']]) {
      await start(); await ev(() => window.__ironlog.ACT.bOpen({ dataset: { b: '1' } })); await wait(300);
      await ev(foot => { const e = document.querySelector('#blk-1'), y = foot ? e.querySelector('.foot').getBoundingClientRect().top - 150 : e.getBoundingClientRect().top - 560; document.getElementById('page').scrollTop += y; }, foot); await wait(200);
      await ev(() => document.querySelector('#blk-1 [data-act="bMenu"]').click()); await wait(200); await tap('#modal [data-op="bSwapTo"]', 1200);
      const seen = await ev(() => { const n = document.querySelector('#blk-1 .bh, #blk-1 .ahh').getBoundingClientRect(), t = document.getElementById('tabs').getBoundingClientRect().top; return [window.__ironlog.state.draft.ex[1].swappedFrom, Math.round(n.top), Math.round(n.bottom), Math.round(t)]; });
      ok(seen[0] === 'cableRow' && seen[1] >= 0 && seen[2] <= seen[3], `7. a lift swapped with the page scrolled is in sight after: ${why}`, seen);
    }
    await P.page.setViewportSize({ width: 390, height: 844 });
  }
  ok(!P.errors.length, 'no page errors', P.errors);
  await P.browser.close();
  console.log(fails.length ? `FAILED ${fails.length}` : 'ALL PASS');
  process.exit(fails.length ? 1 : 0);
})().catch(e => { console.log('FAIL', e.stack.split('\n').slice(0, 12).join('\n')); process.exit(1); });
