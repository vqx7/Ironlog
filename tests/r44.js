// r44 (V's go, 2026-10-13): Your training, an optional profile (item 271,
// with 43 focus muscles and 44 the strength focus in Pick for me). V's answers:
// defaults and new items only, the routine in use only through Apply, typed
// targets kept and only the app's own moved, asked on Set up (skippable) and
// in Settings. Expected numbers are worked out here from the rules, not read
// back from the app's own helpers.
const { open, asDrawn } = require('./h'); const { engine } = require('./h');
const fails = []; const ok = (c, m, x) => { if (!c) { fails.push(m); console.log('FAIL', m, x === undefined ? '' : JSON.stringify(x).slice(0, 400)); } else console.log('ok  ', m); };
const CLOCK = '2026-10-13T10:00:00';
const wait = ms => new Promise(r => setTimeout(r, ms));
// The default weekly targets as shipped (src/11-data.js), copied, so a change there fails here.
const BANDS = { chest: [10, 20], serratus: [2, 8], lats: [10, 20], upperBack: [10, 20], traps: [6, 16], lowerBack: [3, 10], frontDelts: [4, 12], sideDelts: [10, 20], rearDelts: [8, 16], rotatorCuff: [2, 8], biceps: [10, 20], triceps: [10, 20], forearms: [4, 12], abs: [6, 16], obliques: [3, 10], neck: [2, 10], quads: [10, 20], hamstrings: [10, 20], glutes: [8, 16], adductors: [4, 12], abductors: [4, 12], calves: [8, 16], tibialis: [2, 8] };
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);

(async () => {
  const browser = await engine.launch();
  const P = await open('index.html', { browser, clock: CLOCK });
  const ev = (f, a) => P.page.evaluate(f, a);
  await ev(() => { const L = window.__ironlog; L.state.settings.onboarded = true; L.render(); });

  // ---------- 1. The stored profile ----------
  const cl = await ev(() => { const c = window.__ironlog.profClean; return [c(null), c({}), c([1]), c({ goal: 'x', exp: 'new', days: 7, focus: ['chest', 'chest', 'neck', 'lats', 'quads'], zz: 1 }), c({ focus: [], days: 4, goal: 'both' }), c({ days: '4', exp: 'adv' })]; });
  ok(same(cl, [null, null, null, { exp: 'new', focus: ['chest', 'lats'] }, { goal: 'both', days: 4 }, { exp: 'adv' }]),
    'the profile keeps only known choices, in one key order, at most two focus muscles and no tracked-only one', cl);
  const nz = await ev(() => { const L = window.__ironlog; const s = JSON.parse(JSON.stringify(L.state));
    const a = L.normalize({ ...s, settings: { ...s.settings, profile: { goal: 'nope' } } }); const b = L.normalize({ ...s, settings: { ...s.settings, profile: { days: 3, goal: 'strength' } } });
    return { gone: 'profile' in a.settings, kept: b.settings.profile, fresh: 'profile' in L.normalize(null).settings }; });
  ok(!nz.gone && !nz.fresh && same(nz.kept, { goal: 'strength', days: 3 }), 'nothing valid stores no profile key at all; a valid one is kept, rebuilt in order', nz);

  // ---------- 2. Defaults by profile ----------
  // With no profile the defaults are r43's exactly, for every exercise not in the routine.
  const O = await open('baselines/r43.html', { browser, clock: CLOCK });
  const plansOf = Pg => Pg.evaluate(() => { const L = window.__ironlog; const R = L.activeRoutine(); const inR = new Set(R.days.flatMap(d => d.items.map(i => i.exId)));
    return L.state.exercises.filter(e => !inR.has(e.id)).map(e => [e.id, JSON.stringify(L.planFor(e.id, R))]); });
  const pNew = await plansOf(P.page), pOld = await plansOf(O.page);
  ok(pNew.length > 50 && same(pNew, pOld), 'with no profile every default plan is what r43 gives', [pNew.length, pOld.length]);
  // A profile saved here is kept by r43 (settings keep keys they do not know), so an older phone never drops it.
  const kept = await O.page.evaluate(() => { const L = window.__ironlog; const s = JSON.parse(JSON.stringify(L.state)); s.settings.profile = { goal: 'strength', exp: 'mid', days: 4, focus: ['chest'] }; return L.normalize(JSON.parse(JSON.stringify(L.normalize(s)))).settings.profile; });
  ok(same(kept, { goal: 'strength', exp: 'mid', days: 4, focus: ['chest'] }), 'r43 keeps the profile through two loads', kept);
  await O.ctx.close();

  const byProfile = p => ev(p => { const L = window.__ironlog; if (p) L.state.settings.profile = p; else delete L.state.settings.profile; L.invalidate();
    return L.state.exercises.map(e => ({ id: e.id, timed: !!e.timed, comp: L.isCompound(e), est: !e.timed && !e.bw && L.isCompound(e) && !L.noE1(e) && ['barbell', 'smith', 'machine'].includes(e.equip) && !['reverseHyper', 'goodMorning', 'gluteBridge'].includes(e.id), plan: L.defPlan(e.id) })); }, p);
  const none = await byProfile(null); const size = await byProfile({ goal: 'size', exp: 'adv', days: 5 });
  ok(same(none.map(x => x.plan), size.map(x => x.plan)), 'Size keeps every default exactly as with no profile');
  const cls = Object.fromEntries(none.map(x => [x.id, x.est]));
  ok(cls.bench && cls.backSquat && cls.deadlift && cls.machPress && cls.machRow && cls.smithSquat && !cls.reverseHyper && !cls.goblet && !cls.dbRow && !cls.kbSwing && !cls.latPulldown && !cls.dbCurl && !cls.pullup && !cls.legExt, 'heavy compounds are barbell, Smith, and machine compounds (machine presses and rows in; goblet squats, dumbbell rows, swings, cables, curls, pull-ups, and leg extensions out)', cls);
  const D = none[0].plan.inc; const DEF = { sets: 3, repMin: 8, repMax: 12, rir: 1, rest: 90, inc: D };
  const chk = (list, f) => list.filter(x => !same(x.plan, f(x)));
  const str = await byProfile({ goal: 'strength', exp: 'mid' });
  const strBad = chk(str, x => x.timed ? { ...DEF, repMin: 30, repMax: 60, rest: 60 } : x.est ? { ...DEF, repMin: 3, repMax: 6, rir: 2, rest: 180 } : DEF);
  ok(!strBad.length && str.filter(x => x.est).length > 5, 'Strength: heavy compounds start at 3 to 6, 2 in reserve, 3 minutes; everything else as before', strBad.slice(0, 3));
  const both = await byProfile({ goal: 'both', exp: 'adv' });
  const bothBad = chk(both, x => x.timed ? { ...DEF, repMin: 30, repMax: 60, rest: 60 } : x.est ? { ...DEF, repMin: 5, repMax: 8, rir: 2, rest: 180 } : DEF);
  ok(!bothBad.length, 'Both: heavy compounds at 5 to 8, 2 in reserve, 3 minutes', bothBad.slice(0, 3));
  const nw = await byProfile({ goal: 'strength', exp: 'new' });
  const nwBad = chk(nw, x => x.timed ? { ...DEF, repMin: 30, repMax: 60, rest: 60 } : { ...DEF, repMin: 8, repMax: 12, rir: x.comp ? 3 : 2 });
  ok(!nwBad.length, 'under a year: 8 to 12 for every exercise, 3 in reserve on compounds and 2 on isolation, whatever the goal', nwBad.slice(0, 3));
  await byProfile(null);

  // ---------- 3. Settings: Your training ----------
  // Settings is seven pages since 3.0: "You" holds the training choices, "Weekly Set Targets" opens from it.
  const goPage = g => ev(g => { const L = window.__ironlog; if (L.ui.modal) L.ACT.mClose(); L.ui.pages = []; L.ui.tab = 'settings'; L.render(); if (g) L.ACT.setOpen({ dataset: { g: 'you' } }); if (g === 'targets') L.ACT.bandsGo({ dataset: {} }); }, g);
  const openSet = () => goPage('you');
  await goPage('');
  const first = await ev(() => document.querySelector('#view [data-act="setOpen"][data-g]:not(#syncInfo)').dataset.g);
  await goPage('workout'); await ev(() => window.__ironlog.ACT.setOpen({ dataset: { g: 'workout' } }));
  const inTimer = await ev(() => !!document.querySelector('#view [data-set="timeBudget"]'));
  await openSet();
  const lay = await ev(([first, inTimer]) => ({ first, inTimer, inProf: !!document.querySelector('#view [data-set="timeBudget"]'), on: document.querySelectorAll('#view .chip.on').length }), [first, inTimer]);
  ok(lay.first === 'you' && lay.inProf && !lay.inTimer && lay.on === 0, 'Your Training is the first group in Settings, with the time budget moved into it, saying not set while empty (2.88)', lay);
  await P.page.click('#view [data-act="setTo"][data-s="goal"][data-v="strength"]');
  await P.page.click('#view [data-act="setTo"][data-s="days"][data-v="4"]');
  await P.page.fill('#view [data-set="timeBudget"]', '70'); await P.page.locator('#view [data-set="timeBudget"]').blur(); await wait(100);
  const s1 = await ev(() => { const L = window.__ironlog; L.render(); return { p: L.state.settings.profile, tb: L.state.settings.timeBudget, field: document.querySelector('#view [data-set="timeBudget"]').value, on: [...document.querySelectorAll('#view .chip.on')].map(c => c.textContent) }; });
  ok(same(s1.p, { goal: 'strength', days: 4 }) && s1.tb === 70 && s1.field === '70' && same(s1.on, ['Strength', '4']), 'a tap sets the goal and the days; the minutes are the time budget; the line under the title says them', s1);
  await P.page.click('#view [data-act="setTo"][data-s="goal"][data-v="strength"]');
  ok(same(await ev(() => window.__ironlog.state.settings.profile), { days: 4 }), 'a second tap on the goal clears it');

  // ---------- 4. A raised priority muscle: its target goes up, the app's others to maintenance, the lifter's own stay ----------
  // Since 2.97 a target is worked out as it is read, from the routine in use, so nothing is stored to go stale: what each muscle should read is worked out here.
  const raise = async m => {
    await openSet();
    if (!(await ev(m => window.__ironlog.priority().includes(m), m))) await P.page.click(`#view [data-act="prio"][data-m="${m}"]`);
    await P.page.click(`#view [data-act="prioRaise"][data-m="${m}"]`);
  };
  const TARGETED = new Set(['chest', 'lats', 'upperBack', 'sideDelts', 'rearDelts', 'biceps', 'triceps', 'quads', 'hamstrings', 'glutes', 'calves', 'abs']);
  // The planned sets a week, from the routine's own days and the library's muscles: 1 for a main muscle, a half for a helper, over the length of the cycle.
  const planOf = () => ev(() => { const L = window.__ironlog; const R = L.activeRoutine(); const o = {};
    for (const d of R.days) if (!d.rest) for (const it of d.items) { const e = L.EX(it.exId); if (e.mobility) continue; const n = +it.sets || 0; o[e.primary] = (o[e.primary] || 0) + n; for (const m of e.secondary) o[m] = (o[m] || 0) + n / 2; }
    const per = 7 / R.days.length; for (const m in o) o[m] *= per; return o; });
  const want = (plan, f, own = {}) => { const o = {};
    for (const m in BANDS) {
      if (own[m]) { o[m] = [...own[m], 'own']; continue; }
      if (f.includes(m)) { o[m] = [Math.round(BANDS[m][0] * 1.3), Math.round(BANDS[m][1] * 1.3), 'raised']; continue; }
      const most = f.length ? Math.ceil(BANDS[m][0] / 3) : BANDS[m][0]; const lo = TARGETED.has(m) ? Math.min(most, Math.floor((plan[m] || 0) + 1e-9)) : 0;
      o[m] = lo > 0 ? [lo, BANDS[m][1], 'plan'] : null;
    } return o; };
  const targets = () => ev(() => { const L = window.__ironlog; const o = {}; for (const m in L.BANDS) { const t = L.targetNow(m); o[m] = t ? [t.lo, t.hi, t.by] : null; } return o; });
  const diff = (got, exp) => Object.keys(BANDS).filter(m => !same(got[m], exp[m])).map(m => [m, got[m], exp[m]]);
  const typeOwn = async (m, lo, hi) => { await goPage('targets');
    for (const [bi, v] of [[0, lo], [1, hi]]) { const f = P.page.locator(`[data-band="${m}"][data-bi="${bi}"]`); await f.fill(String(v)); await f.blur(); await wait(60); } };
  const plain = p => ev(p => { const L = window.__ironlog; L.state.settings.profile = p; L.state.settings.priorities = []; for (const m in L.BANDS) L.state.settings.bands[m] = L.BANDS[m].slice(); delete L.state.settings.ownTargets; L.saveNow(); L.invalidate(); L.render(); }, p);
  const toastNow = () => ev(() => document.getElementById('toast').innerText);

  const plan = await planOf();
  let t = await targets();
  ok(!diff(t, want(plan, [])).length && t.chest[0] > 0 && t.neck === null, 'with no priority raised, each muscle\'s target is what the routine holds for it, up to the usual range; the ones lifters rarely train directly have none', diff(t, want(plan, [])));
  await typeOwn('biceps', 12, 18);
  t = await targets(); const before4 = t;
  ok(!diff(t, want(plan, [], { biceps: [12, 18] })).length, 'a biceps target typed in Weekly Set Targets is the lifter\'s own', diff(t, want(plan, [], { biceps: [12, 18] })));
  await raise('chest');
  t = await targets(); let toastTxt = await toastNow();
  ok(!diff(t, want(plan, ['chest'], { biceps: [12, 18] })).length && same(t.chest, [13, 26, 'raised']) && t.lats[0] <= 4, 'chest raised: 13 to 26 (30% up), the others at a third of their minimum, the typed target and the muscles with none unchanged', diff(t, want(plan, ['chest'], { biceps: [12, 18] })));
  const moved = Object.keys(BANDS).filter(m => !same(t[m], before4[m])).length;
  ok(moved > 3 && /^Chest target raised to 13 sets a week\. Your other targets go down to make room\. Ones you typed stay\./.test(toastTxt) && /Undo/.test(toastTxt), 'it says how many moved (' + moved + '), that typed ones stay, with Undo', toastTxt);
  await raise('quads');
  t = await targets();
  ok(!diff(t, want(plan, ['chest', 'quads'], { biceps: [12, 18] })).length, 'quads raised as well', diff(t, want(plan, ['chest', 'quads'], { biceps: [12, 18] })));
  await raise('lats');
  const third = await ev(() => ({ f: window.__ironlog.state.settings.profile.focus, t: document.getElementById('toast').innerText }));
  ok(same(third.f, ['chest', 'quads']) && /Two muscles at most/.test(third.t), 'a third is refused and says why', third);
  // A target typed while muscles are raised stays when they no longer are.
  await typeOwn('glutes', 9, 15);
  await raise('chest');
  await raise('quads');
  t = await targets();
  ok(!diff(t, want(plan, [], { biceps: [12, 18], glutes: [9, 15] })).length, 'with none raised, the app\'s targets follow the plan again and both typed ones stay', diff(t, want(plan, [], { biceps: [12, 18], glutes: [9, 15] })));
  await ev(() => window.__ironlog.ACT.undo()); await wait(100);
  t = await targets();
  ok(!diff(t, want(plan, ['quads'], { biceps: [12, 18], glutes: [9, 15] })).length, 'Undo brings the last one back, raised, with the others\' targets', diff(t, want(plan, ['quads'], { biceps: [12, 18], glutes: [9, 15] })));

  // A target typed at the usual numbers while a muscle is raised was typed, and stays (the r44 review).
  await plain({ days: 4 });
  await raise('chest');
  await typeOwn('lats', 10, 20);
  await raise('quads');
  t = await targets();
  ok(same(t.lats, [10, 20, 'own']) && same(t.quads, [13, 26, 'raised']) && t.hamstrings[0] <= 4, 'a target typed at the usual numbers while a muscle is raised stays typed', [t.lats, t.quads, t.hamstrings]);
  // Undo is exact even with a target typed in between.
  await typeOwn('biceps', 12, 18);
  await ev(() => window.__ironlog.ACT.undo()); await wait(100);
  t = await targets();
  ok(!diff(t, want(plan, ['chest'], { biceps: [12, 18], lats: [10, 20] })).length, 'Undo after a typed target takes the second one down again and keeps what was typed', diff(t, want(plan, ['chest'], { biceps: [12, 18], lats: [10, 20] })));
  // Picking a priority muscle and raising it are two taps, so two steps.
  for (let i = 0; i < 2; i++) { await ev(() => window.__ironlog.ACT.undo()); await wait(100); }
  t = await targets();
  ok(!diff(t, want(plan, [], { biceps: [12, 18], lats: [10, 20] })).length, 'and Undo on takes the first down too, the typed ones still kept', diff(t, want(plan, [], { biceps: [12, 18], lats: [10, 20] })));

  // Another routine in use, whatever is raised: the targets are that routine's the same day, and come back with the first.
  await plain({ days: 4 });
  for (const tpl of ['full3', 'ul4', 'ppl6']) {
    const was = await ev(k => { const L = window.__ironlog; const R = L.routineFromTemplate(k); L.state.routines.push(R); const was = L.state.activeRoutineId; L.state.activeRoutineId = R.id; L.invalidate(); L.render(); return was; }, tpl);
    const p2 = await planOf(); const a = await targets();
    await ev(() => { const L = window.__ironlog; L.state.settings.profile = { days: 4, focus: ['biceps'] }; L.state.settings.priorities = ['biceps']; L.invalidate(); }); const b2 = await targets();
    ok(!diff(a, want(p2, [])).length && !diff(b2, want(p2, ['biceps'])).length, tpl + ': the targets are this routine\'s, and with biceps raised its own again', [diff(a, want(p2, [])), diff(b2, want(p2, ['biceps']))]);
    // Plan's note names only muscles the plan holds under what is asked of them, so not one left at maintenance on purpose.
    const note = await ev(() => { const L = window.__ironlog; const R = L.activeRoutine(); L.state.settings.profile = { days: 4 }; L.invalidate(); const none = L.planEvidenceNote(L.plannedSets(R)); L.state.settings.profile = { days: 4, focus: ['biceps'] }; L.invalidate(); return [none, L.planEvidenceNote(L.plannedSets(R))].map(x => (x.split('in this plan: ')[1] || '').split('. <')[0]); });
    const under = f => Object.keys(BANDS).filter(m => TARGETED.has(m) && !f.includes(m) && BANDS[m][0] >= 8 && Math.round((p2[m] || 0) * 10) / 10 < (f.length ? Math.ceil(BANDS[m][0] / 3) : BANDS[m][0]));
    ok(note.every((x, i) => (x.match(/ of /g) || []).length === under([[], ['biceps']][i]).length) && under([]).length >= under(['biceps']).length, tpl + ': Plan\'s usual-range note counts the muscles under what is asked, not ones a raised muscle put at maintenance', [note, under([]), under(['biceps'])]);
    await ev(was => { const L = window.__ironlog; L.state.routines.pop(); L.state.activeRoutineId = was; L.state.settings.profile = { days: 4 }; L.state.settings.priorities = []; L.invalidate(); L.saveNow(); L.render(); }, was);
  }
  ok(!diff(await targets(), want(plan, [])).length, 'and back on the first routine, its targets are back exactly');
  // A set added to the plan moves the target that day.
  const added = await ev(() => { const L = window.__ironlog; const it = L.activeRoutine().days.flatMap(d => d.items).find(i => L.EX(i.exId).primary === 'hamstrings'); const m = L.EX(it.exId).primary; const a = L.targetNow(m), n = it.sets; it.sets = 1; L.invalidate(); const less = L.targetNow(m); it.sets = n; L.invalidate(); return { m, a, less }; });
  ok(!added.less || added.less.lo < added.a.lo || added.a.lo === BANDS[added.m][0], 'fewer sets of ' + added.m + ' in the plan ask for fewer a week', added);

  // Default Targets takes every typed number off, whatever is raised; Undo puts them back and keeps one typed since.
  await raise('chest');
  await typeOwn('lats', 7, 20); await typeOwn('glutes', 9, 15);
  t = await targets();
  await goPage('targets');
  await P.page.click('[data-act="bandsDefault"]'); await wait(80);
  const dt = { t: await targets(), said: await toastNow(), dis: await ev(() => document.querySelector('[data-act="bandsDefault"]').disabled) };
  ok(!diff(dt.t, want(plan, ['chest'])).length && /Undo/.test(dt.said) && dt.dis, 'Default Targets: every target the app\'s again with chest still raised, Undo offered, then the button off', diff(dt.t, want(plan, ['chest'])));
  await typeOwn('biceps', 12, 20);
  await ev(() => window.__ironlog.ACT.undo()); await wait(80);
  ok(!diff(await targets(), want(plan, ['chest'], { lats: [7, 20], glutes: [9, 15], biceps: [12, 20] })).length, 'Undo of Default Targets puts back what was typed, and keeps one typed since', diff(await targets(), want(plan, ['chest'], { lats: [7, 20], glutes: [9, 15], biceps: [12, 20] })));
  // Raising a muscle with a typed target leaves it and says so.
  await plain({ days: 4 });
  await typeOwn('chest', 6, 20);
  await raise('chest');
  const kt = { t: await targets(), said: await toastNow() };
  ok(same(kt.t.chest, [6, 20, 'own']) && /You set your own Chest target, so it stays\. Default Targets clears it\./.test(kt.said) && /Undo/.test(kt.said), 'raising a muscle with a typed target leaves it and says why, with Undo for the rest', kt.said);

  // A log from a build that wrote the app's own numbers over the lifter's (a first pick's minimums, a raised muscle's others) reads as if it never had; a typed one is kept.
  const old = await ev(BANDS => { const L = window.__ironlog; const s = JSON.parse(JSON.stringify(L.state)); const read = (bands, more) => { const n = L.normalize({ ...s, settings: { ...s.settings, ownTargets: undefined, profile: undefined, bandsFit: undefined, bands: { ...BANDS, ...bands }, ...more } }); return { b: n.settings.bands, fit: 'bandsFit' in n.settings }; };
    return { fit: read({ chest: [7, 20], lats: [8, 20], biceps: [12, 18] }, { bandsFit: { chest: 7, lats: 8 } }), focus: read({ chest: [13, 26], lats: [4, 20], quads: [9, 20] }, { profile: { focus: ['chest'] } }), odd: read({ chest: [9, 20] }, {}) }; }, BANDS);
  ok(same([old.fit.b.chest, old.fit.b.lats, old.fit.b.biceps, old.fit.fit], [[10, 20], [10, 20], [12, 18], false]), 'an older log\'s minimums brought down to a routine are the app\'s again; its typed biceps target stays', old.fit.b);
  ok(same([old.focus.b.chest, old.focus.b.lats, old.focus.b.quads], [[10, 20], [10, 20], [9, 20]]) && same(old.odd.b.chest, [9, 20]), 'an older log with a raised muscle: the numbers it wrote are the app\'s again, and a number the app never writes was typed', [old.focus.b, old.odd.b.chest]);
  await plain({ days: 4 });

  // ---------- 5. Apply: the routine in use changes only here ----------
  const before = await ev(() => JSON.parse(JSON.stringify(window.__ironlog.activeRoutine())));
  await ev(() => { const L = window.__ironlog; L.state.settings.profile = { goal: 'strength', days: 4 }; L.saveNow(); L.render(); });
  ok(same(await ev(() => JSON.parse(JSON.stringify(window.__ironlog.activeRoutine()))), before), 'setting a goal leaves the routine in use exactly as it was');
  const est = Object.fromEntries(none.map(x => [x.id, x.est]));
  // One heavy compound on no timer (rest 0, on purpose): Apply leaves its rest alone.
  const zero = await ev(est => { const L = window.__ironlog; const R = L.activeRoutine(); for (const d of R.days) for (const it of d.items) if (est[it.exId]) { it.rest = 0; L.saveNow(); return it.uid; } }, est);
  before.days.forEach(d => d.items.forEach(it => { if (it.uid === zero) it.rest = 0; }));
  const expect = JSON.parse(JSON.stringify(before)); let n = 0;
  for (const d of expect.days) for (const it of d.items) if (est[it.exId]) { const ch = it.repMin !== 3 || it.repMax !== 6 || it.rir !== 2 || (+it.rest !== 0 && !(+it.rest >= 180)); if (ch) n++; it.repMin = 3; it.repMax = 6; it.rir = 2; if (+it.rest !== 0 && !(+it.rest >= 180)) it.rest = 180; }
  // A session in progress on a day with a heavy compound not started takes the change; a started one keeps its plan.
  const dr = await ev(() => { const L = window.__ironlog; const R = L.activeRoutine(); const di = R.days.findIndex(d => d.items.filter(i => L.profHeavy(L.EX(i.exId))).length >= 2); const day = R.days[di];
    const its = day.items.filter(i => L.profHeavy(L.EX(i.exId)));
    L.state.draft = { id: 'dX', date: L.today(), dayIdx: di, dayId: day.id, dayName: day.name, routineId: R.id, notes: '', startedAt: Date.now(), ex: its.slice(0, 2).map(i => L.newBlock(i.exId, { ...i }, {})), cardio: [] };
    L.state.draft.ex[1].sets[0].done = true; L.state.draft.ex[1].sets[0].r = 8; L.state.draft.ex[1].sets[0].w = 50; L.saveNow(); L.ui.pages = []; L.ui.tab = 'settings'; L.render(); L.ACT.setOpen({ dataset: { g: 'you' } });
    return { a: its[0].exId, b: its[1].exId, bPlan: JSON.parse(JSON.stringify(L.state.draft.ex[1].plan)) }; });
  const panel = await ev(() => (document.getElementById('profApply') || {}).innerText || '');
  ok(n > 3 && new RegExp(`^${n} exercises in`).test(panel.trim()), `the Apply line counts the ${n} exercises that differ`, panel);
  await P.page.click('[data-act="profApply"]'); await wait(80);
  const cf = await ev(() => document.querySelector('.sheet').innerText);
  ok(/Apply to /.test(cf) && /Heavy compounds go to 3 to 6 reps, 2 in reserve, and at least 3 minutes' rest\./.test(cf) && /Sets and exercises stay as they are/.test(cf), 'Apply asks first, says what changes and what stays', cf);
  await P.page.click('.sheet [data-act="mOk"]'); await wait(100);
  const after = await ev(() => JSON.parse(JSON.stringify(window.__ironlog.activeRoutine())));
  ok(same(after, expect), 'Apply sets heavy compounds to 3 to 6, 2 in reserve, rest raised to 3 minutes, never lowered and never on a rest of 0; nothing else in the routine changes');
  const dr2 = await ev(k => { const d = window.__ironlog.state.draft; return { a: d.ex[0].plan, b: d.ex[1].plan }; }, dr);
  ok(dr2.a.repMin === 3 && dr2.a.repMax === 6 && dr2.a.rir === 2 && same(dr2.b, dr.bPlan), 'the session in progress: an exercise not started takes it, a started one keeps its plan', dr2);
  ok(await ev(() => !document.getElementById('profApply')), 'nothing left to apply: the line is gone');
  await ev(() => window.__ironlog.ACT.undo()); await wait(100);
  ok(same(await ev(() => JSON.parse(JSON.stringify(window.__ironlog.activeRoutine()))), before), 'Undo puts the routine back exactly');
  await ev(() => { const L = window.__ironlog; L.state.draft = null; L.saveNow(); });
  // Under 1 year, Apply only raises reps in reserve and keeps the ranges (the r44 review: a 5 x 5 became 8 to 12).
  const nwA = await ev(() => { const L = window.__ironlog; const R = L.routineFromTemplate('str5'); L.state.routines.push(R); const was = L.state.activeRoutineId; L.state.activeRoutineId = R.id;
    L.state.settings.profile = { goal: 'size', exp: 'new' }; const pre = JSON.parse(JSON.stringify(R)); const list = L.profApplyList(R).map(x => x.ch);
    L.state.routines.pop(); L.state.activeRoutineId = was; L.state.settings.profile = { days: 4 }; L.saveNow(); return { pre, list }; });
  const nwWant = []; for (const d of nwA.pre.days) for (const it of d.items) if (!(it.rir >= 3)) nwWant.push({ rir: 3 });
  ok(nwWant.length > 0 && same(nwA.list, nwWant), 'under 1 year, Apply on a 5 x 5 raises reps in reserve to 3 and keeps every range', nwA.list);
  // How long a logged session took is read the same with or without a goal (the r44 review: a goal moved ~90 min to ~65).
  const pc = await ev(() => { const L = window.__ironlog; const T = L.today(); const keep = L.state.sessions; L.state.settings.profile = undefined; delete L.state.settings.profile;
    L.state.sessions = [3, 5, 8].map(a => ({ id: 'pf' + a, date: L.addDays(T, -a), notes: '', free: true, durMin: 60, ex: ['backSquat', 'deadlift'].map(id => ({ exId: id, sets: [0, 1, 2, 3].map(() => ({ w: 100, r: 5, rir: 2 })) })) })); L.invalidate();
    const a = L.pace(); L.state.settings.profile = { goal: 'strength' }; L.invalidate(); const b = L.pace(); L.state.sessions = keep; L.state.settings.profile = { days: 4 }; L.invalidate(); L.saveNow(); return [a, b]; });
  ok(pc[0] !== 1 && pc[0] === pc[1], 'your pace reads the same with Strength as without', pc);

  // ---------- 6. Strength focus in Pick for me ----------
  const pk = await ev(() => { const L = window.__ironlog; const T = L.today(); const R = L.activeRoutine();
    const mk = (ago, w) => ({ id: 'sb' + ago, date: L.addDays(T, -ago), dayIdx: 0, dayId: R.days[0].id, dayName: 'Chest', routineId: R.id, notes: '', ex: [{ exId: 'bench', rr: [6, 10], sets: [0, 1, 2].map(() => ({ w, r: 8, rir: 2 })) }] });
    L.state.sessions = [mk(27, 60), mk(20, 62.5), mk(13, 65), mk(6, 67.5)]; L.invalidate();
    const at = (p, ago) => { if (p) L.state.settings.profile = p; else delete L.state.settings.profile; L.invalidate(); const st = L.IDX().exStats.bench; return L.strengthPick(L.EX('bench'), st, L.recovery('chest', T), T); };
    const rank = p => { if (p) L.state.settings.profile = p; else delete L.state.settings.profile; L.invalidate(); return L.rankExercises({ ex: [], date: T }).map(x => ({ id: x.e.id, s: Math.round(x.s * 1000) / 1000, sp: x.sp || null, sets: x.plan.sets })); };
    const out = { str: at({ goal: 'strength' }), size: at({ goal: 'size' }), none: at(null), rNone: rank(null), rSize: rank({ goal: 'size', days: 3, focus: [] }), rStr: rank({ goal: 'strength' }) };
    L.state.sessions.push({ ...mk(2, 67.5), id: 'sb2' }); L.invalidate(); out.recent = at({ goal: 'strength' });
    L.state.sessions = []; delete L.state.settings.profile; L.invalidate(); return out; });
  ok(pk.str === 'near' && pk.size === null && pk.none === null, 'Strength: bench at its best, 6 days since and recovered, is favoured; Size or no profile, not', pk);
  ok(pk.recent === null, 'not once it was done 2 days ago', pk.recent);
  ok(same(pk.rNone, pk.rSize), 'Pick for Me ranks exactly the same with Size as with no profile', [pk.rNone, pk.rSize]);
  const bN = pk.rNone.find(x => x.id === 'bench'), bS = pk.rStr.find(x => x.id === 'bench');
  ok(bS && bS.sp === 'near' && (!bN || Math.abs(bS.s - bN.s - 1.2) < 1e-6), 'with Strength, bench ranks 1.2 higher and is in the three picks', [bN, bS]);

  // ---------- 7. Days a week marks the routines that fit ----------
  const tp = await ev(() => { const L = window.__ironlog; const fit = () => { L.openModal({ kind: 'templates', from: 'plan' }); const o = [...document.querySelectorAll('#modal [data-act="tplPick"]')].map(b => b.dataset.k); L.ACT.mClose(); return o; };
    L.state.settings.profile = { days: 4 }; const four = fit(); L.state.settings.profile = { days: 6 }; const six = fit(); delete L.state.settings.profile; const none = fit(); return { four, six, none }; });
  ok(same(tp.four, ['ul4', 'str5']) && same(tp.six, ['ppl6', 'onemuscle']) && same(tp.none, ['full3', 'full3t', 'full2', 'ul4', 'ppl6', 'split5', 'str5', 'db3', 'onemuscle']), 'the routine picker marks the ones that fit the days (every other day fits 3 or 4); nothing without days', tp);

  // ---------- 8. Copy ----------
  const cp = await ev(() => { const L = window.__ironlog; L.ACT.guideOpen({ dataset: {} }); const g = document.querySelector('.sheet').textContent; L.ACT.mClose(); L.ui.pages = []; L.ui.tab = 'settings'; L.render(); L.ACT.setOpen({ dataset: { g: 'you' } });
    // A tip's words as it shows them: a name in it is marked bold (**Guide**), the marks gone on screen.
    const tips = [...document.querySelectorAll('#view [data-tip]')].map(e => e.dataset.tip.replace(/\*\*/g, '')).join(' '); return { g, tips }; });
  ok(/Settings, You/.test(cp.g) && /Size keeps the defaults\./.test(cp.g) && /Schoenfeld 2017/.test(cp.g) && /Bickel 2011/.test(cp.g) && !/—/.test(cp.g + cp.tips), 'the Guide says what the profile does and where each number comes from; no em dashes', cp.g.length);
  // Since 2.34 (99, V 2026-11-08) the tips point to the Guide for sources (held above: the Guide names them) and say rule of thumb.
  ok(/The Guide has the sources\./.test(cp.tips) && /Schoenfeld 2016/.test(cp.g) && /Spiering 2021/.test(cp.g) && /rules? of thumb/.test(cp.tips), 'the tips in Your Training say rule of thumb and point to the Guide, which names the sources', cp.tips.length);
  ok(!P.errors.length, 'no page errors', P.errors);
  await P.ctx.close();

  // ---------- 8b. Targets fitted before r44, with no record of it: the app's again at the start, only when every target matches ----------
  const Q = await open('index.html', { browser, clock: CLOCK });
  const fitted = await Q.page.evaluate(() => { const L = window.__ironlog; const s = L.normalize(JSON.parse(JSON.stringify(L.state))); delete s.settings.profile; delete s.settings.bandsFit; s.draft = null;
    const R = L.routineFromTemplate('full3'); s.routines.push(R); s.activeRoutineId = R.id; const p = L.plannedSets(R); const fit = {};
    for (const m in L.BANDS) { const lo = L.TRACK_ONLY.has(m) ? L.BANDS[m][0] : Math.min(L.BANDS[m][0], Math.floor(p[m] || 0)); s.settings.bands[m] = [lo, L.BANDS[m][1]]; if (lo < L.BANDS[m][0]) fit[m] = lo; }
    const typed = JSON.parse(JSON.stringify(s)); typed.settings.bands.biceps = [12, 20]; return { s, typed, fit }; });
  await Q.ctx.close();
  for (const [st, bands, by, name] of [[fitted.s, BANDS, 'plan', 'a save fitted to its routine follows its plan from the start, nothing of it kept as typed'], [fitted.typed, fitted.typed.settings.bands, 'own', 'one typed target and every number is left as it stands']]) {
    const B = await open('index.html', { browser, clock: CLOCK, state: st });
    const got = await B.page.evaluate(() => { const L = window.__ironlog; const r = JSON.parse(__stored()); return { mem: L.state.settings.bands, saved: r.settings.bands, fit: 'bandsFit' in r.settings, chest: L.targetNow('chest') }; });
    ok(same(got.mem, bands) && same(got.saved, bands) && !got.fit && got.chest.by === by && got.chest.lo === fitted.fit.chest, name, got);
    await B.ctx.close();
  }

  // ---------- 8c. The Last column: last time's set beside this time's (V, 2026-10-13) ----------
  for (const [w, dark] of [[390, false], [320, true]]) {
    const tag = `${w} px${dark ? ' dark' : ''}`;
    const G = await open('index.html', { browser, clock: CLOCK, w, h: 900, dark });
    const ge = (f, a) => G.page.evaluate(f, a);
    await ge(() => { const L = window.__ironlog; L.state.settings.onboarded = true; L.makeDemo(); L.saveNow(); L.render(); });
    await G.page.click('[data-act="startSession"]'); await wait(300);
    // A lift after the first is folded to one line since 3.0: each is opened to be read; the line over its sets is the strip.
    const nEx = await ge(() => window.__ironlog.state.draft.ex.length);
    const lc = [];
    for (let bi = 0; bi < nEx; bi++) {
      lc.push(await ge(bi => { const L = window.__ironlog; if (!document.querySelector(`#strip-${bi}`)) L.ACT.bOpen({ dataset: { b: String(bi) } }); const b = L.state.draft.ex[bi];
        const rows = [...document.querySelectorAll(`.sg:not(.head) [data-act="sWarm"][data-b="${bi}"]`)].map(n => n.closest('.sg'));
        const cells = rows.map(r => r.querySelector('.ls').textContent);
        const list = (b.last.match(/\): (.*)\.$/) || [, ''])[1].split(', ').filter(Boolean);
        const t = (document.getElementById('strip-' + bi) || {}).innerText || '';
        return { id: b.exId, cells, list, n: b.sets.filter(x => !x.warm && !x.drop).length, hint: (t.match(/Last, [^\n]+/) || [''])[0], last: b.last };
      }, bi));
    }
    await ge(() => window.__ironlog.ACT.bOpen({ dataset: { b: '0' } }));
    const want = lc.filter(x => x.list.length).map(x => ({ id: x.id, ok: x.cells.every((c, i) => c === (x.list[i] || '–')), hint: x.hint === 'Last, ' + x.last.slice(x.last.indexOf('(') + 1, x.last.indexOf('):')) }));
    ok(want.length >= 3 && want.every(x => x.ok && x.hint), `${tag}: each row's Last cell is set n of the session named Last, in order (a dash past it), and the line above names only the session`, [lc[0], want.filter(x => !x.ok || !x.hint)]);
    const lay = await ge(() => { const row = document.querySelector('.sg:not(.head)'); const c = [...row.children].map(x => x.getBoundingClientRect()); const n = row.querySelector('button.n').getBoundingClientRect();
      return { over: (document.getElementById('page')||document.documentElement).scrollWidth > innerWidth, load: Math.round(c[2].width), reps: Math.round(c[3].width), nh: Math.round(n.height), head: [...document.querySelector('.sg.head').children].map(x => x.textContent).join('|') }; });
    const minLoad = w === 320 ? 47 : 76, minReps = w === 320 ? 36 : 58;
    ok(!lay.over && lay.load >= minLoad && lay.reps >= minReps && lay.nh >= 44 && /^#\|Last\|/.test(lay.head) && !/W\/D/.test(lay.head), `${tag}: no sideways scroll, the load and reps fields within 1 px of r43's width, the set number a 44 px button, no W/D column`, lay);
    // The set number marks a warm-up and a drop, as the W/D button did; the Last cell is blank on them.
    await G.page.click('[data-act="sWarm"][data-b="0"][data-s="0"]');
    const wm = await ge(() => ({ warm: window.__ironlog.state.draft.ex[0].sets[0].warm, t: document.querySelector('[data-act="sWarm"][data-b="0"][data-s="0"]').textContent, c: document.querySelector('[data-act="sWarm"][data-b="0"][data-s="0"]').closest('.sg').querySelector('.ls').textContent }));
    ok(wm.warm === true && wm.t === 'W' && wm.c === 'Warm', `${tag}: a tap on the set number makes it a warm-up (W), with no Last set beside it`, wm);
    await G.page.click('[data-act="sWarm"][data-b="0"][data-s="0"]'); await G.page.click('[data-act="sWarm"][data-b="0"][data-s="0"]');
    ok(await ge(() => { const s = window.__ironlog.state.draft.ex[0].sets[0]; return !s.warm && !s.drop; }), `${tag}: tapping on goes through the same cycle back to a working set`);
    if (w === 390) {
      // A draft from before r44 (no prev) keeps its whole Last line; Finish saves no copy of the column.
      const old = await ge(() => { const L = window.__ironlog; const d = L.state.draft; const bi = d.ex.findIndex(b => b.last && b.prev && b.prev.length); delete d.ex[bi].prev; L.saveNow(); L.render();
        if (!document.querySelector(`#strip-${bi}`)) L.ACT.bOpen({ dataset: { b: String(bi) } });
        return { bi, hint: (document.getElementById(`strip-${bi}`).innerText.match(/Last, [^\n]+/) || [''])[0], last: d.ex[bi].last, cell: document.querySelector(`#blk-${bi} .sg:not(.head) .ls`).textContent }; });
      ok(old.bi >= 0 && old.last && old.hint === 'Last, ' + old.last.slice(old.last.indexOf('(') + 1, old.last.indexOf('):')) && old.cell === '–', 'a draft from before r44 keeps its whole Last line and shows dashes in the column', old);
      const pv = await ge(() => { const L = window.__ironlog; const s = JSON.parse(JSON.stringify(L.state)); s.draft.ex[0].prev = ['185×8', 5, 'x'.repeat(60), null, ...Array(40).fill('1×1')]; const n = L.normalize(s).draft.ex[0].prev; s.draft.ex[0].prev = 'no'; return { n, bad: L.normalize(s).draft.ex[0].prev }; });
      ok(pv.n.length === 30 && pv.n[0] === '185×8' && pv.n[1].length === 40 && pv.bad === undefined, 'a stored Last column keeps strings only, 40 characters each, 30 at most; anything else is dropped', pv);
      const fin = await ge(() => { const L = window.__ironlog; const d = L.state.draft; d.ex[0].sets.forEach(s => { s.r = 8; s.done = true; }); L.saveNow(); L.ACT.finishNow(); L.ACT.mClose && L.ACT.mClose(); const ss = L.state.sessions[L.state.sessions.length - 1]; return JSON.stringify(ss).includes('"prev"'); });
      ok(fin === false, 'Finish saves no Last column data with the session');
      // Every path out of the engine carries the sets: a normal day, a lighter day, a deload, back after a break, and a timed hold.
      const paths = await ge(() => { const L = window.__ironlog; const T = L.today(); const R = L.activeRoutine(); const it = R.days.flatMap(d => d.items).find(i => !L.EX(i.exId).timed && (L.IDX().byEx[i.exId] || []).length);
        const o = { n: L.suggest(it.exId, it, {}).prev, l: L.suggest(it.exId, it, { light: true }).prev, d: L.suggest(it.exId, it, { deload: true }).prev };
        L.state.sessions.push({ id: 'pk', date: L.addDays(T, -40), notes: '', free: true, ex: [{ exId: 'plank', sets: [{ w: 0, r: 45 }, { w: 0, r: 50 }] }] });
        L.state.sessions.push({ id: 'pb', date: L.addDays(T, -60), notes: '', free: true, ex: [{ exId: 'hammer', sets: [{ w: 15, r: 10 }, { w: 15, r: 9 }] }] }); L.invalidate();
        o.t = L.suggest('plank', { sets: 2, repMin: 30, repMax: 60, rir: 1, rest: 60 }, {}).prev; o.b = L.suggest('hammer', { sets: 2, repMin: 8, repMax: 12, rir: 1, rest: 60, inc: 2.26796185 }, {}).prev; o.bBack = L.suggest('hammer', { sets: 2, repMin: 8, repMax: 12, rir: 1, rest: 60, inc: 2.26796185 }, {}).back; return o; });
      // From the review: a top single and a pyramid. The column shows the sets at the working load, the ones the grey reps repeat, row for row.
      const al = await ge(() => { const L = window.__ironlog; const T = L.today(); const kg = x => x * 0.45359237; const mk = (id, ex, sets) => ({ id, date: L.addDays(T, -3), notes: '', free: true, ex: [{ exId: ex, rr: [6, 10], sets: sets.map(([w, r]) => ({ w, r, rir: 2 })) }] });
        L.state.sessions = L.state.sessions.filter(x => !x.ex.some(e => e.exId === 'bench' || e.exId === 'backSquat'));
        // Typed in lb, the app's unit: a set typed in kg is quoted as typed (tests/session.js L-37).
        L.state.sessions.push(mk('ts', 'bench', [[kg(225), 1], [kg(200), 8], [kg(200), 8], [kg(200), 7]]), mk('py', 'backSquat', [[kg(225), 10], [kg(245), 8], [kg(265), 6]])); L.invalidate();
        const plan = { sets: 3, repMin: 6, repMax: 10, rir: 1, rest: 120, inc: 2.26796185 };
        const one = L.newBlock('bench', plan, {}), py = L.newBlock('backSquat', plan, {});
        const lbl = w => L.fmtW(w);
        return { one: { prev: one.prev, off: one.prevOff, lastR: one.lastR, want: [200, 200, 200].map((w, i) => `${lbl(kg(w))}×${[8, 8, 7][i]}`) }, py: { prev: py.prev, off: py.prevOff, lastR: py.lastR, want: [`${lbl(kg(265))}×6`] } }; });
      ok(same(al.one.prev, al.one.want) && al.one.off === true && same(al.one.lastR, [8, 8, 7]), 'after a top single, the column shows the three working sets beside the rows that repeat them (8, 8, 7), and the line above keeps the single', al.one);
      ok(same(al.py.prev, al.py.want) && al.py.off === true && same(al.py.lastR, [6]), 'after a pyramid, the column shows the set at the working load, the one the grey reps repeat', al.py);
      ok(['n', 'l', 'd'].every(k => Array.isArray(paths[k]) && paths[k].length) && same(paths.n, paths.l) && same(paths.n, paths.d) && same(paths.t, ['BW for 45s', 'BW for 50s']) && paths.bBack > 0 && Array.isArray(paths.b) && paths.b.length === 2, 'a normal day, a lighter day, a deload, a hold and a lift back after weeks off all carry last time\'s sets', paths);
    }
    ok(!G.errors.length, `${tag}: no page errors`, G.errors);
    await G.ctx.close();
  }

  // ---------- 9. On a first run: the days are asked after "Pick a Routine"; the first page stays as short ----------
  for (const [w, dark] of [[390, false], [320, false], [320, true]]) {
    const tag = `${w} px${dark ? ' dark' : ''}`;
    const F = await open('index.html', { browser, clock: CLOCK, realStarter: true, w, h: 700, dark });
    const fe = (f, a) => F.page.evaluate(f, a);
    await F.page.waitForSelector('#obPage[data-step="start"]');
    ok(await fe(() => !document.querySelector('#obPage #obProf') && !document.querySelector('#obPage [data-act="obN"]')), `${tag}: nothing added to the Set up page itself`);
    await F.page.click('[data-act="obDays"]'); await F.page.waitForSelector('#obPage[data-step="days"]');
    const c0 = await fe(() => window.__ironlog.state.settings.profile);
    await F.page.click('#obPage [data-act="obN"][data-n="4"]');
    await F.page.click('#obPage [data-act="obN"][data-n="3"]');
    const c1 = await fe(() => { const r = [...document.querySelectorAll('#obPage [data-act="obN"]')].map(c => c.getBoundingClientRect()); return { open: !!document.querySelector('#obPage[data-step="days"] [data-act="obN"]'), p: window.__ironlog.state.settings.profile, over: (document.getElementById('page')||document.documentElement).scrollWidth > window.innerWidth || [...document.querySelectorAll('#obPage *')].some(e => e.getBoundingClientRect().right > window.innerWidth + 0.5), h: Math.min(...r.map(x => x.height)), wid: Math.min(...r.map(x => x.width)), n: r.length, focus: !!document.querySelector('#obPage [data-k="focus"]'), title: document.getElementById('obPage').innerText, fits: [...document.querySelectorAll('#obPage [data-act="tplPick"]')].map(b => b.dataset.k) }; });
    ok(c0 === undefined && c1.open && same(c1.p, { days: 3 }) && !c1.over && c1.n > 0 && c1.h >= 44 && c1.wid >= 44 && !c1.focus, `${tag}: it stays open after each tap, saves the choices, 44 px targets, no sideways scroll, no focus muscles here`, { c0, c1 });
    ok(/Fits 3 Days/i.test(c1.title) && same([...c1.fits].sort(), ['db3', 'full3', 'full3t', 'str5']), // r45 adds the trained 3-day full body
       `${tag}: the routines that fit 3 days are marked right there`, c1.fits);
    ok(!F.errors.length, `${tag}: no page errors`, F.errors);
    await F.ctx.close();
  }

  await browser.close();
  console.log(fails.length ? `${fails.length} FAILED` : 'ALL PASS'); process.exit(fails.length ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
