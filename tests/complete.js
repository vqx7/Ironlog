// "Complete Workout" and the recap (3.0), as a lifter meets them.
//   1  With every set done it saves at once. With some left its sheet lists every lift, what is done in white and what is
//      left in gray, and saves only what is done, or what is marked there.
//   2  What the gray repeats: the app's ask, last time's sets ("Same as Last Time"), or the last set done ("My Last Set").
//      What is seen is what is saved, and the target stands.
//   3  A set filled in and not marked, a set with no weight, a missed set, a past workout and an edit.
//   4  The recap: a first workout, targets, a PR, drop sets and minutes; said once, never what was missed.
//   5  A swap, an added lift and a superset are three questions, each answered alone, and an answer can be changed.
//   6  "Was this a deload week?", asked only where it may have been one.
//   7  A deload workout's title is the day's name with a "Deload" tag, in the workout and in History; never a word in brackets.
// COMPLETE_ONLY=1,3 runs some sections.
const { open } = require('./h');
const fails = [];
const ok = (c, m, x) => { if (!c) { fails.push(m); console.log('FAIL', m, x !== undefined ? JSON.stringify(x).slice(0, 900) : ''); } else console.log('ok  ', m); return !!c; };
const FILE = process.argv[2] || 'index.html';
const ONLY = process.env.COMPLETE_ONLY ? process.env.COMPLETE_ONLY.split(',') : null;
const run = n => !ONLY || ONLY.includes(String(n));
const wait = ms => new Promise(r => setTimeout(r, ms));
const LB = 0.45359237, TODAY = '2026-12-16';
const S = (w, r, x = {}) => ({ w: w == null ? 0 : w * LB, r, rir: null, warm: false, drop: false, ...(w == null ? {} : { u: 'lb' }), ...x });
const it = (exId, sets, lo, hi, x = {}) => ({ uid: 'i' + exId, exId, sets, repMin: lo, repMax: hi, rir: 2, rest: 90, ss: null, ...x });
const BASE = [it('bench', 3, 8, 10), it('cableRow', 3, 8, 12), it('cableLateral', 2, 12, 15)];
const LAST = [['bench', [[185, 8], [185, 8], [185, 8]]], ['cableRow', [[140, 12], [140, 12], [140, 12]]], ['cableLateral', [[15, 15], [15, 14]]]];
const sess = (date, lifts, x = {}) => ({ id: 's' + date, date, t: Date.parse(date + 'T18:00:00Z'), dayName: 'Upper', routineId: 'R', dayId: 'd0', durMin: 60, notes: '',
  ex: lifts.map(([exId, sets]) => { const p = BASE.find(i => i.exId === exId) || { repMin: 8, repMax: 12, sets: sets.length }; return { exId, note: '', rr: [p.repMin, p.repMax], ps: p.sets, sets: sets.map(s => S(...s)) }; }), ...x });

(async () => {
  const P = await open(FILE, { w: 390, h: 844, touch: true, clock: TODAY + 'T10:00:00' });
  const ev = (f, a) => P.page.evaluate(f, a);
  const be = async (sessions, more = {}) => {
    await ev(([items, sessions, more]) => {
      const L = window.__ironlog, st = L.state;
      for (const k of ['fillFrom', 'gym']) delete st.settings[k];
      Object.assign(st.settings, { onboarded: true, unit: 'lb', rirMode: 'off', timerMode: 'off', autoDone: false }, more.settings || {});
      const day = (id, name, items) => ({ id, name, items, ...(items.length ? {} : { rest: true }) });
      Object.assign(st, { routines: [{ id: 'R', name: 'Plan', schedule: 'rotation', days: [day('d0', 'Upper', more.items || items), day('d1', 'Rest', []), day('d2', 'Lower', [{ ...items[0], uid: 'x1', exId: 'legPress' }])] }], activeRoutineId: 'R', sessions, cardio: [], breaks: more.breaks || [], bodyweights: [{ id: 'b1', date: '2026-12-01', kg: 80 }], measurements: [], injuries: more.injuries || [], draft: null, trash: [] });
      for (const k of ['lightNo', 'deloadAsk']) localStorage.removeItem(L.KEY + '.' + k);
      L.state = L.normalize(st); L.ACT.altGo({ dataset: {} }); Object.assign(L.ui, { tab: 'today', todayDay: null }); L.invalidate(); L.saveNow(); L.render();
    }, [BASE, sessions, more]);
  };
  const start = async (sessions, more) => { await be(sessions, more); await ev(() => window.__ironlog.ACT.startSession({ dataset: { day: '0' } })); await wait(300); };
  const text = sel => ev(s => { const e = document.querySelector(s); return e ? e.innerText.replace(/\s+/g, ' ').trim() : null; }, sel);
  const rows = () => ev(() => [...document.querySelectorAll('#modal .rv li')].map(li => { const white = [], gray = []; const s = li.querySelector('.s'); s.childNodes.forEach(n => { if (n.nodeType === 3) white.push(n.textContent); else if (n.classList && n.classList.contains('g')) gray.push(n.textContent); }); return { name: li.querySelector('.t b').textContent.trim(), white: white.join('').replace(/,\s*$/, '').trim(), gray: gray.join('').replace(/,\s*$/, '').trim(), rest: [...li.querySelectorAll('.m,.up,.lk,.bf-pr')].map(x => x.textContent.replace(/\s+/g, ' ').trim()), on: !!li.querySelector('.cbtn.on') }; }));
  const tap = async sel => { await P.page.click(sel); await wait(350); };
  const tick = async (b, s, v = {}) => {
    if (!await P.page.$(`.sg [data-act="sDone"][data-b="${b}"][data-s="${s}"]`)) await ev(b => { window.__ironlog.ACT.bOpen({ dataset: { b: String(b) } }); }, b);
    for (const f of ['w', 'r']) if (v[f] != null) { const el = P.page.locator(`.sg input[data-b="${b}"][data-s="${s}"][data-f="${f}"]`); await el.fill(String(v[f])); await el.blur(); await wait(60); }
    if (!v.no) await P.page.click(`.sg [data-act="sDone"][data-b="${b}"][data-s="${s}"]`);
    await wait(120);
  };
  const kind = () => ev(() => window.__ironlog.ui.modal && window.__ironlog.ui.modal.kind);
  const saved = () => ev(() => { const L = window.__ironlog; const s = L.state.sessions.find(x => x.date === '2026-12-16') || L.state.sessions[L.state.sessions.length - 1]; return s && L.state.draft === null ? s.ex.map(b => b.exId + ' ' + b.sets.map(x => Math.round(x.w / 0.45359237) + 'x' + x.r).join(' ')) : null; });
  const finish = () => tap('[data-act="finish"]');
  const base = () => [sess('2026-12-02', LAST), sess('2026-12-09', LAST)];

  if (run(1)) {
    await start(base()); await finish();
    let r = await rows();
    ok(await kind() === 'finish' && await text('#finH') === 'Complete Workout' && await text('#finN') === '0 of 8 sets done' && r.length === 3 && r.every(x => !x.white && x.gray && !x.on), 'nothing done: the sheet lists every lift, all in gray', r);
    ok(await ev(() => document.querySelector('#modal [data-act="finSave"]').disabled && document.querySelector('#modal .rv-top .btn').classList.contains('primary')), 'there is nothing to save yet, and "Mark All Done" is the one orange button');
    await tap('#modal .rv li:nth-child(2) [data-act="finAll"]'); r = await rows();
    ok(r[1].on && r[1].white === '150×9, 150×9, 150×9' | r[1].white.split(',').length === 3 && !r[0].white && await text('#finN') === '3 of 8 sets done' && await text('#modal [data-act="finSave"]') === 'Save 3 Sets', "a lift's check logs its sets as they show", r[1]);
    await tap('#toast button'); r = await rows();
    ok(!r[1].on && !r[1].white && await kind() === 'finish', 'Undo takes them back, the sheet still open', r[1]);
    await tap('#modal .rv li:nth-child(1) [data-act="finAll"]'); await tap('#modal [data-act="finSave"]');
    let s = await saved();
    ok(s && s.length === 1 && s[0].startsWith('bench ') && s[0].split(' ').length === 4 && await kind() === 'recap', '"Save 3 Sets" saves those three and nothing else', s);

    await start(base()); for (const [b, n] of [[0, 3], [1, 3], [2, 2]]) for (let i = 0; i < n; i++) await tick(b, i);
    await finish(); s = await saved();
    ok(await kind() === 'recap' && s && s.length === 3, 'with every set done it saves at once, with no question', [await kind(), s]);

    await start(base()); await tick(0, 0); await finish(); await tap('#modal .rv-top [data-act="finAll"]'); r = await rows();
    ok(r.every(x => x.on && !x.gray) && await text('#finN') === '8 of 8 sets done' && !await P.page.$('#modal .rv-top [data-act="finAll"]'), '"Mark All Done" logs every set left, on every lift', r);
    await tap('#modal [data-act="finSave"]'); s = await saved();
    ok(s && s.reduce((n, x) => n + x.split(' ').length - 1, 0) === 8, 'and they are saved', s);

    await start(base()); await tick(0, 0, { r: 9 }); await tick(0, 1, { r: 9 }); await finish(); r = await rows();
    ok(r[0].white.split(', ').length === 2 && r[0].gray.split(', ').length === 1 && r[0].rest.some(x => /^2 of 3 sets done\./.test(x)), 'two of three done: two in white, one in gray, and it says how many are', r[0]);
    await tap('#modal .sheet-h button'); ok(await kind() === null && await ev(() => !!window.__ironlog.state.draft), 'its ✕ goes back to the workout, nothing saved');
  }
  if (run(2)) {
    // Every set of the row reached the top of its range, so it asks the next weight.
    await start(base());
    const gray = b => ev(b => { const L = window.__ironlog, d = L.state.draft; return d.ex[b].sets.map((_, i) => Math.round(L.greyW(d.ex[b], i) / 0.45359237) + 'x' + L.greyR(d.ex[b], i)); }, b);
    const tgt = () => ev(() => { const t = window.__ironlog.state.draft.ex[1].tgt; return t && [t.kind, Math.round(t.w / 0.45359237)]; });
    const asked = await gray(1), t0 = await tgt();
    ok(asked.every(x => +x.split('x')[0] > 140) && t0 && t0[1] > 140, 'the row is asked for more than its 140 lb', [asked, t0]);
    await finish(); let r = await rows();
    ok(r[1].rest.includes('up from 140 lb') && r[1].rest.includes('Same as Last Time') && !r[0].rest.includes('Same as Last Time'), 'a lift asked for more than last time says so, with a way to last time\'s', r);
    await tap('#modal [data-act="finSame"]'); r = await rows();
    ok(r[1].gray === '140×12, 140×12, 140×12' && !r[1].rest.length, '"Same as Last Time" shows last time\'s sets, still in gray', r[1]);
    ok(JSON.stringify(await tgt()) === JSON.stringify(t0), 'the target stands');
    await tap('#modal .rv li:nth-child(2) [data-act="finAll"]');
    const kept = await ev(() => { const b = window.__ironlog.state.draft.ex[1]; return { s: b.sets.map(x => [Math.round(x.w / 0.45359237), x.r, x.done, x.u]), sg: b.sets.map(x => x.sg && Math.round(x.sg[0] / 0.45359237)) }; });
    ok(kept.s.every(x => x[0] === 140 && x[1] === 12 && x[2] && x[3] === 'lb') && kept.sg.every(x => x > 140), 'its check logs what was seen, and what the app had asked is kept beside it', kept);
    await tap('#modal .sheet-h button');

    await start(base(), { settings: { fillFrom: 'mine' } });
    ok(JSON.stringify(await gray(0)) === JSON.stringify(['185x8', '185x8', '185x8']) || /^185x/.test((await gray(0))[0]), 'My Last Set: before a first set, the app\'s suggestion', await gray(0));
    await tick(0, 0, { w: 175, r: 6 });
    ok(JSON.stringify((await gray(0)).slice(1)) === JSON.stringify(['175x6', '175x6']), 'then the set just done, load and reps', await gray(0));
    await tick(0, 1, { r: 0 }); ok((await gray(0))[2] === '175x6', 'a missed set is not repeated', await gray(0));
    ok((await gray(1))[0] === asked[0], 'another lift is not touched by it', await gray(1));
    ok(await ev(() => !window.__ironlog.state.draft.ex[0].adj), 'and the app moves none of its next sets');
    // A heavy set and lighter ones after it are two kinds of set, so the heavy one never fills in the lighter.
    await start([sess('2026-12-09', LAST)], { settings: { fillFrom: 'mine' }, items: [{ ...it('bench', 4, 8, 10), sp: { weeks: [{ lines: [{ n: 1, lo: 3, hi: 5 }, { n: 3, lo: 8, hi: 10 }] }] } }] });
    const two = await ev(() => window.__ironlog.state.draft.ex.map(b => b.sets.length));
    if (two.length === 2) { const g = await gray(1); await tick(0, 0, { w: 225, r: 4 }); ok(!(await gray(1)).some(x => x === '225x4'), 'a heavy set never fills in the lighter sets after it', [g, await gray(1)]); }
    else ok(false, 'a plan of a heavy set and lighter ones is two kinds of set', two);
    await start(base()); await tick(1, 0, { w: 140, r: 5 }); const adj = await ev(() => !!window.__ironlog.state.draft.ex[1].adj);
    await tap('#tabs button[data-tab="settings"]'); await tap('#setTab [data-act="setOpen"][data-g="workout"]'); await tap('#setPage [data-act="setTo"][data-s="fillFrom"][data-v="mine"]');
    // The lift begun out of turn has taken its place by now, so it is found by its name.
    const row = await ev(() => window.__ironlog.state.draft.ex.findIndex(b => b.exId === 'cableRow'));
    ok(adj && await ev(i => !window.__ironlog.state.draft.ex[i].adj, row) && (await gray(row))[1] === '140x5', 'turned on mid-workout, a move the app had made is taken back', [adj, row, await gray(row)]);
  }
  if (run(3)) {
    await start(base()); await tick(0, 0); await tick(0, 1, { r: 7, no: true }); await finish(); let r = await rows();
    ok(r[0].rest.includes('1 set filled in but not marked done') && await text('#modal [data-act="finSave"]') === 'Save 2 Sets' && await text('#modal [data-act="finDone"]') === "Save Only What's Done", 'a set filled in and not marked is counted, and can be left out', [r[0], await text('#modal [data-act="finSave"]')]);
    await tap('#modal [data-act="finDone"]'); let s = await saved(); ok(s && s[0].split(' ').length === 2, '"Save Only What\'s Done" leaves it out', s);
    await start(base()); await tick(0, 0); await tick(0, 1, { r: 7, no: true }); await finish(); await tap('#modal [data-act="finSave"]'); s = await saved();
    ok(s && s[0].split(' ').length === 3 && /x7$/.test(s[0]), '"Save 2 Sets" saves both', s);
    // A number far off is asked about before it is saved.
    await start(base()); await tick(0, 0); await tick(0, 1, { w: 1850, r: 8, no: true }); await finish(); await tap('#modal [data-act="finSave"]');
    ok(await kind() === 'confirm' && await saved() === null, 'a load far off is asked about first', await text('#modal h3'));
    await tap('#modal [data-act="mAlt"]'); ok(await kind() === null && await ev(() => !!window.__ironlog.state.draft), 'and "Fix It" goes back to the workout');
    // Never done, on no equipment with a load to guess from: it has no weight.
    await start([], { items: [it('bench', 2, 8, 10)] }); await ev(() => { const L = window.__ironlog; L.act(() => { const b = L.state.draft.ex[0]; b.sw = null; b.sets.forEach(x => { x.w = null; }); b.sets[0].r = 8; b.sets[0].done = true; b.sets[1].r = 0; b.sets[1].done = true; }, { inProgress: true }); L.render(); });
    await finish(); r = await rows();
    ok(r[0].white === '8 reps, missed' && r[0].rest.includes("No weight on 1 set, so it can't be a PR") && r[0].rest.includes('Add Weight'), 'a set with no weight says what it can\'t be, and a missed one is missed', r[0]);
    await tap('#modal [data-act="finWeight"]');
    ok(await kind() === null && await ev(() => { const a = document.activeElement; return a && a.dataset.f === 'w' && a.dataset.s === '0'; }), '"Add Weight" goes to its field');
    await finish(); await tap('#modal [data-act="finSave"]'); ok((await saved() || []).length === 1, 'or it is saved as it is');
    // A past workout and an edit were done before they were typed in: what is left untouched is no question.
    await be(base()); await ev(() => window.__ironlog.ACT.pastGo ? null : null);
    await start(base()); await ev(() => { const L = window.__ironlog; L.act(() => { L.state.draft.past = true; L.state.draft.date = '2026-12-14'; }, { inProgress: true }); L.render(); });
    await tick(0, 0); await finish(); ok(await kind() === 'recap', 'a past workout with sets left untouched saves without asking', await kind());
    ok(/^Saved under Mon Dec 14/.test(await text('#rcMeta')), 'and says the day it is saved under', await text('#rcMeta'));
    await start(base()); await ev(() => { const L = window.__ironlog; L.act(() => { L.state.draft.past = true; L.state.draft.date = '2026-12-14'; }, { inProgress: true }); L.render(); });
    await finish(); ok(await text('#finH') === 'Save Workout' && await ev(() => document.querySelector('#modal [data-act="finSave"]').disabled), 'with nothing marked it opens the sheet', await text('#finH'));
    await tap('#modal .rv-top [data-act="finAll"]'); await tap('#modal [data-act="finSave"]'); ok(await kind() === 'recap', '"Mark All Done", then saved');
  }
  if (run(4)) {
    await start([], { items: [it('bench', 2, 8, 10), it('cableRow', 1, 8, 12)] }); await tick(0, 0, { w: 95, r: 8 }); await tick(0, 1, { w: 95, r: 8 }); await tick(1, 0, { w: 80, r: 10 }); await finish(); await ev(() => {});
    let t = await text('#modal .sheet');
    ok(/^First Workout Saved/.test(t) && /\b3 sets\b/.test(t) && !/\bhard\b/.test(t) && /Barbell Bench Press First time 95×8, 95×8 Seated Cable Row First time 80×10/i.test(t) && /First week \d more workouts this week to start your streak/.test(t) && !/No PRs|New PR/i.test(t), 'a first workout has its own words: each lift, done for the first time, with its sets', t);
    await start(base()); await tick(0, 0, { w: 185, r: 10 }); await tick(0, 1, { w: 185, r: 10 }); await tick(0, 2, { w: 185, r: 10 });
    await ev(() => { const L = window.__ironlog; L.ACT.dropAdd({ dataset: { b: '0' } }); }); await wait(200); await tick(0, 3, { w: 135, r: 8 });
    await finish(); if (await kind() === 'finish') await tap('#modal [data-act="finSave"]'); t = await text('#modal .sheet');
    ok(/3 sets, 1 drop set/.test(t) && !/\bhard\b/.test(await text('#rcMeta')), 'the first line: the sets, a drop set not counted among them, and nothing said of effort nobody rated', await text('#rcMeta'));
    ok(/NEW PR Barbell Bench Press was 2\d\d lb Best Estimate 2\d\d lb 185×10, 185×10, 185×10, \(D\) 135×8/i.test(t), 'a PR: the lift, what it was, what it is, and its sets', t);
    ok(!/185×10 185×10/.test(t) && (t.match(/Barbell Bench Press/g) || []).length === 1 && !/No PRs/.test(t), 'a lift with a PR is said once, with every set it did, and no set twice', t);
    // One count on every screen (NEW-575): Today, History's card and a repeat of the workout hold its three sets, the drop set beside them.
    const said = await ev(async () => { const L = window.__ironlog, id = L.state.sessions.at(-1).id, see = async tab => { L.ui.modal = null; L.ui.tab = tab; L.render(); await new Promise(r => setTimeout(r, 200)); return document.querySelector('#view').innerText.replace(/\s+/g, ' '); }, today = await see('today'), hist = (await see('history'), document.querySelector(`#h-${id}`).innerText.replace(/\s+/g, ' ')); return { today, hist }; });
    ok(/\b3 sets\b/.test(said.today) && !/\b4 sets\b/.test(said.today) && /\b3 sets\b/.test(said.hist) && !/\b4 sets\b/.test(said.hist), 'Today and History count the sets the recap does', { today: said.today.slice(0, 160), hist: said.hist });
    // Sets at two weights: which one made the estimate is said, since the list alone does not show it.
    await start(base()); await tick(0, 0, { w: 185, r: 12 }); await tick(0, 1, { w: 165, r: 12 });
    await finish(); if (await kind() === 'finish') await tap('#modal [data-act="finSave"]'); t = await text('#recapPR');
    ok(/Best Estimate 2\d\d lb 185×12 185×12, 165×12/.test(t || ''), 'at two weights the set that made the estimate is named before the list', t);
    // The first line (V, 2026-12-25): the sets, how many were hard, one missed; "toward the week" only while a set far from failure counts as half.
    for (const [half, want] of [[false, /3 sets, 2 hard, 1 missed/], [true, /3 sets, 2\.5 toward the week, 1 missed/]]) {
      await start(base(), { settings: { rirMode: 'on', rirHalf: half } }); for (const i of [0, 1, 2]) await tick(0, i, { w: 185, r: 8 });
      await tap('.sg [data-act="rirOpen"][data-b="0"][data-s="2"]'); await tap('[data-act="rirPick"][data-b="0"][data-s="2"][data-v="5"]'); await tick(1, 0, { w: 150, r: 0 });
      await finish(); if (await kind() === 'finish') await tap('#modal [data-act="finSave"]'); t = await text('#rcMeta');
      ok(want.test(t || ''), half ? 'with a set far from failure counted as half, the first line says how many count toward the week' : 'the first line says how many sets were hard, and one missed', t);
    }
    // Every set rated, and each of them hard: it says so. One left unrated, and it is the count alone again.
    for (const [n, want, what] of [[3, /^3 sets, all hard$/, 'with every set rated and each one hard, the first line says all hard'], [2, /^3 sets$/, 'with one set never rated, it says nothing of hard']]) {
      await start(base(), { settings: { rirMode: 'on' } }); for (const i of [0, 1, 2]) await tick(0, i, { w: 185, r: 8 });
      for (let i = 0; i < n; i++) { await tap(`.sg [data-act="rirOpen"][data-b="0"][data-s="${i}"]`); await tap(`[data-act="rirPick"][data-b="0"][data-s="${i}"][data-v="1"]`); }
      await finish(); if (await kind() === 'finish') await tap('#modal [data-act="finSave"]'); t = (await text('#rcMeta') || '').trim();
      ok(want.test(t), what, t);
    }
    // What was done (V, 2026-12-27): every lift with its sets as History writes them, and the most it won; never what it missed.
    await start(base()); await tick(0, 0, { w: 185, r: 8 }); await tick(0, 1, { w: 185, r: 8 }); await tick(0, 2, { w: 185, r: 7 }); await tick(2, 0, { w: 15, r: 15 }); await tick(2, 1, { w: 15, r: 15 });
    await finish(); if (await kind() === 'finish') await tap('#modal [data-act="finSave"]'); t = await text('#modal .sheet');
    ok(/Barbell Bench Press 185×8, 185×8, 185×7 Cable Lateral Raise Target beaten 15×15, 15×15/.test(t) && !/New PR|No PRs/i.test(t), 'a lift that beat its target says so beside its sets; one that did not says its sets alone', t);
    ok(!/missed|short|below|under/i.test((await text('#modal .rcd')) || ''), 'and nothing says what was missed', await text('#modal .rcd'));
    ok(await ev(() => { const a = document.querySelector('#modal .rcd'), b = document.querySelector('#modal .rc'), c = document.querySelector('#modal [data-act="rewardsOpen"]'); return a && b && c && a.getBoundingClientRect().bottom <= b.getBoundingClientRect().top && b.getBoundingClientRect().bottom + 8 <= c.getBoundingClientRect().top; }), 'what was done comes before the week and the streak, then Rewards, clear of the card above');
    await start(base()); await tick(0, 0, { w: 185, r: 8 }); await tick(0, 1, { w: 185, r: 8 }); await tick(0, 2, { w: 185, r: 7 });
    await finish(); if (await kind() === 'finish') await tap('#modal [data-act="finSave"]'); t = await text('#modal .sheet');
    ok(/Barbell Bench Press 185×8, 185×8, 185×7/.test(t) && !/PR\b|beaten/i.test(t) && !/tag green/.test(await ev(() => document.querySelector('#modal .rcd').innerHTML)), 'with nothing won: the sets, and nothing made of it', t);
    // A heavier single under the plan's 8 to 10.
    await start(base()); await tick(0, 0, { w: 245, r: 4 }); await finish(); if (await kind() === 'finish') await tap('#modal [data-act="finSave"]'); t = await text('#recapPR');
    ok(/4 reps, under your 8-10 range\. Next time: \d+\slb/.test(t || ''), 'a PR for fewer reps than the plan says so, with what is asked next', t);
    const next = await ev(() => { const L = window.__ironlog; const p = L.planFor('bench'); return Math.round(L.suggest('bench', p, {}).w / 0.45359237); });
    ok(new RegExp(`Next time: ${next}\\slb`).test(t || ''), "the engine's own next weight", [next, t]);
    // On a lift held for an injury, what is asked next is its weight alone: the reason stands on its own row in the workout.
    await start(base(), { injuries: [{ id: 'i1', m: 'j_shoulder', note: '', date: '2026-12-10' }] }); await tick(0, 0, { w: 245, r: 4 }); await finish(); if (await kind() === 'finish') await tap('#modal [data-act="finSave"]'); t = await text('#recapPR');
    ok(/under your 8-10 range\. Next time: \d+\slb 245×4$/.test((t || '').trim()) && !/Shoulder|last time/i.test(t || ''), 'with an injury open, the PR says the next weight and nothing after it', t);
    // A PR on a lift that did not beat its target is still a PR: nothing beside it says there was none.
    await start(base()); await tick(0, 0, { w: 185, r: 9 }); await finish(); if (await kind() === 'finish') await tap('#modal [data-act="finSave"]'); t = await text('#modal .sheet');
    ok(/NEW PR Barbell Bench Press was 2\d\d lb Best Estimate 2\d\d lb 185×9/i.test(t) && !/No PRs|Target beaten/.test(t), 'a PR with no target beaten: the PR alone', t);
    await start(base()); await tick(0, 0, { r: 8 }); await finish(); if (await kind() === 'finish') await tap('#modal [data-act="finSave"]'); t = await text('#modal .sheet');
    ok(/^Workout Saved/.test(t) && !/No PRs|missed/.test(t), 'an ordinary workout with nothing beaten', t);
    ok(!/missed 0|undefined|null|NaN/.test(t), 'with no empty words in it', t);
  }
  if (run(5)) {
    await start(base());
    await ev(() => { const L = window.__ironlog; L.act(() => { const d = L.state.draft; d.ex[1].swappedFrom = d.ex[1].exId; d.ex[1].exId = 'chestSuppRow'; const c = structuredClone(d.ex[2]); c.exId = 'curlDb'; delete c.bid; c.plan = { ...c.plan, sets: 2, repMin: 10, repMax: 12 }; d.ex.push(c); d.ex[1].plan.ss = 'q'; d.ex[2].plan.ss = 'q'; for (const b of d.ex) for (const s of b.sets) { s.w = 20; s.r = 10; s.done = true; } d._rampAsked = true; }, { inProgress: true }); L.render(); });
    const day = () => ev(() => { const d = window.__ironlog.state.routines[0].days[0]; return d.items.map(i => i.exId + (i.ss ? '*' : '')).join(' ') + (d.items.some(i => i.exId === 'curlDb') ? ' ' + d.items.find(i => i.exId === 'curlDb').sets : ''); });
    const was = await ev(() => JSON.stringify(window.__ironlog.state.routines[0].days[0]));
    const names = await ev(() => { const L = window.__ironlog; return ['cableRow', 'chestSuppRow', 'curlDb', 'cableLateral'].map(x => L.EX(x).name); });
    await finish(); if (await kind() === 'finish') await tap('#modal [data-act="finSave"]');
    const asks = () => ev(() => [...document.querySelectorAll('#modal .ask3')].map(x => ({ q: x.querySelector('p').textContent, on: x.querySelector('[aria-pressed="true"]')?.textContent, b: [...x.querySelectorAll('button')].map(y => y.textContent) })));
    const press = async (q, i) => { const n = (await asks()).findIndex(x => x.q.startsWith(q)); await ev(([n, i]) => document.querySelectorAll('#modal .ask3')[n].querySelectorAll('button')[i].click(), [n, i]); await wait(250); };
    let a = await asks();
    ok(a.length === 2 && a[0].q === `Swapped ${names[0]} for ${names[1]}` && a[1].q === `Added ${names[2]}, 2 × 10-12` && a.every(x => x.on === 'Only Today'), 'a swap and an added lift are two questions, the plan as it is until answered', a);
    ok(await ev(w => JSON.stringify(window.__ironlog.state.routines[0].days[0]) === w, was), 'the plan is untouched');
    await press('Swapped', 0); a = await asks();
    ok(await day() === 'bench chestSuppRow cableLateral' && a[0].on === 'Swap in Plan', 'the swap goes in alone', await day());
    ok(a.length === 3 && /^Supersetted /.test(a.find(x => /Superset/.test(x.q))?.q || ''), 'and the superset can be asked once both its lifts are in the plan', a);
    
    await press('Supersetted', 0); ok(await day() === 'bench chestSuppRow* cableLateral*', 'kept, they are a pair', await day());
    await press('Added', 0); ok(await day() === 'bench chestSuppRow* cableLateral* curlDb 2', 'the added lift goes in with its sets', await day());
    await press('Swapped', 1); ok(!/chestSuppRow/.test(await day()) && /curlDb 2/.test(await day()), 'the swap taken back leaves the rest', await day());
    await press('Added', 1); await press('Supersetted', 1).catch(() => null);
    ok(await ev(w => JSON.stringify(window.__ironlog.state.routines[0].days[0]) === w, was), 'every answer taken back, the day is exactly as it was', [was, await ev(() => JSON.stringify(window.__ironlog.state.routines[0].days[0]))]);
  }
  if (run(6)) {
    const light = [['bench', [[140, 8], [140, 8], [140, 8]]], ['cableRow', [[100, 10], [100, 10], [100, 10]]], ['cableLateral', [[10, 12], [10, 12]]]];
    const hard = ['2026-11-25', '2026-11-28', '2026-12-02', '2026-12-05'].map(d => sess(d, LAST));
    const did = async (before, note) => { await start(before); if (note) await ev(n => { const L = window.__ironlog; L.act(() => { L.state.draft.notes = n; }, { inProgress: true }); }, note);
      for (const [b, x] of [[0, 140], [1, 100], [2, 10]]) for (let i = 0; i < (b < 2 ? 3 : 2); i++) await tick(b, i, { w: x, r: b === 1 ? 10 : b ? 12 : 8 });
      await ev(() => { window.__ironlog.state.draft._rampAsked = true; }); await finish(); if (await kind() === 'finish') await tap('#modal [data-act="finSave"]'); };
    const asks = async () => /Was this a deload week\?/.test(await text('#modal .sheet') || '');
    await did([...hard, sess('2026-12-12', light)]); ok(await asks(), 'two workouts in a row done lighter, nothing set: it asks');
    await tap('#modal [data-act="recapLight"][data-v="1"]');
    ok(await ev(() => JSON.stringify((window.__ironlog.state.breaks || []).map(b => [b.k, b.from, b.to]))) === JSON.stringify([['deload', '2026-12-12', '2026-12-16']]) && !await asks(), 'Yes sets those days', await ev(() => window.__ironlog.state.breaks));
    await did(hard); ok(!await asks(), 'one lighter workout is no lighter week');
    await did(hard, 'Deload today'); ok(await asks(), 'a note that calls it a deload is asked about');
    await tap('#modal [data-act="recapLight"][data-v="0"]'); ok(!await asks() && await ev(() => !(window.__ironlog.state.breaks || []).length), 'No sets nothing');
  }
  if (run(7)) {
    const week = [{ id: 'k1', k: 'deload', from: '2026-12-14', to: '2026-12-20' }];
    await start(base(), { breaks: week });
    const head = await ev(() => { const h = document.querySelector('#view .ph h2'); return { name: [...h.childNodes].filter(n => n.nodeType === 3).map(n => n.textContent).join('').trim(), tag: (h.querySelector('.tag') || {}).textContent || '', stored: window.__ironlog.state.draft.dayName, deload: window.__ironlog.state.draft.deload }; });
    ok(head.name === 'Upper' && head.tag === 'Deload' && head.stored === 'Upper' && head.deload === true, 'a deload workout is titled by its day, with a "Deload" tag', head);
    await tick(0, 0, { w: 165, r: 8 }); await finish(); if (await kind() === 'finish') await tap('#modal [data-act="finSave"]');
    // A deload's sets are not meant to be hard: its first line counts them and says no more, rated or not.
    ok(/\b1 set\b/.test(await text('#rcMeta')) && !/hard|toward/.test(await text('#rcMeta')), "a deload's recap counts its sets and says nothing of hard", await text('#rcMeta'));
    await start(base(), { breaks: week, settings: { rirMode: 'on' } }); await tick(0, 0, { w: 165, r: 8 }); await tick(0, 1, { w: 165, r: 8 });
    await tap('.sg [data-act="rirOpen"][data-b="0"][data-s="1"]'); await tap('[data-act="rirPick"][data-b="0"][data-s="1"][data-v="5"]');
    await finish(); if (await kind() === 'finish') await tap('#modal [data-act="finSave"]');
    ok(/\b2 sets\b/.test(await text('#rcMeta')) && !/hard|toward/.test(await text('#rcMeta')), 'nor with its sets rated far from failure', await text('#rcMeta'));
    await ev(() => { const L = window.__ironlog; L.ui.modal = null; document.getElementById('modal').hidden = true; L.state.sessions[0].dayName = 'Upper (deload)'; L.state.sessions[0].deload = true; L.invalidate(); Object.assign(L.ui, { tab: 'history' }); L.render(); }); await wait(300);
    const hist = await ev(() => [...document.querySelectorAll('#view .hc .hch')].map(h => h.innerText.replace(/\s+/g, ' ').trim()));
    ok(hist.length >= 2 && hist.filter(h => /Upper Deload/.test(h)).length === 2 && !hist.some(h => /\(|\)/.test(h)), 'History says the same, also of a workout an older build named "(deload)"', hist);
  }
  ok(!P.errors.length, 'no page errors', P.errors);
  await P.browser.close();
  console.log(fails.length ? `FAILED ${fails.length}` : 'ALL PASS');
  process.exit(fails.length ? 1 : 0);
})().catch(e => { console.log('FAIL', e.stack); process.exit(1); });
